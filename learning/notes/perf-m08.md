---
title: Module 8 answers · Real-time, multi-tenant and security-path performance (Q360–Q406)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 8 performance engineering scenarios at Solution Architect and Enterprise Architect level, covering WebSockets and long-lived connections, live video and real-time chat, low-latency trading paths, multi-tenant noisy neighbours, security controls on the hot path, and login storms, each with the root cause, the production fix, the trade-offs and where the fix stops working, and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 8 of the performance engineering interview bank. The scenarios cover WebSockets and long-lived connections, live video and real-time chat, low-latency trading paths, multi-tenant noisy neighbours, security controls on the hot path, and login storms, drawn from banking, e-commerce and social networks.

**All 47 answers are here: Q360–Q406.** 27 are pitched at Solution Architect level and 20 at Enterprise Architect level; each answer says which. The previous module is [Module 7 answers](#perf-m07). The next module continues in [Module 9 answers](#perf-m09). The titles are also listed in the [master index](#perf-index/h-module-8-real-time-multi-tenant-and-security-path-performance-q360-q406).

Product behaviour, defaults, limits, versions and dates were checked against Microsoft Learn and other official documentation in December 2026, and the pages relied on are listed under Sources. Where a scenario assumes something the documentation does not confirm, the answer says so. Anything that could not be confirmed is marked "check the current docs", and snippets marked "shape only" show the idea rather than a tested script. Timings, volumes and ratios not in a scenario are illustrative. No prices are given apart from the scenarios' own figures. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no jargon, then an everyday scene that works the same way, and where that comparison breaks. |
| **1. Root cause / core challenge** | The resource that saturates first, the hidden limit or coupling, and how to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail. Enterprise Architect answers add the standard, funding model or governance that makes it stick across teams. |
| **3. Key trade-offs** | What the fix costs, ending with where it stops working. |
| **Edge cases and exceptions** | The odd inputs, races and platform exceptions that bend the answer, and what to do about each. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example** that puts the scenario's numbers through the sums. Each section ends with a **mini-challenge**, and the page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read. Spend 30 seconds naming the resource that saturates first and putting a number on it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## WebSockets, push notifications and long-lived connections (Q360–Q367)

### Q360. Heartbeats burn 40 percent of gateway CPU

> **Scenario.** A mobile bank keeps a WebSocket open for each of 5 million active app sessions so that it can push balance and card alerts. To stop mobile carriers' NAT devices dropping idle connections, clients send a heartbeat every 15 seconds. That makes about 330,000 heartbeat frames a second, against only 2,000 real alerts. Heartbeat handling now uses 40% of gateway CPU, and it drains phone batteries. How do you choose the heartbeat interval, which side should send it, and when would you move alerts to platform push notifications instead?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the bank keeps a line open to every phone so it can say "you just spent money" instantly. To stop the phone network from quietly hanging up, every phone says "still here" four times a minute. Those "still here" messages outnumber real alerts by about 165 to 1, so the bank pays for servers and customers pay in battery for a conversation that is almost all silence.

**The everyday analogy:** a multistorey car park whose attendant tows any car that hasn't moved for a few minutes. Nobody knows the exact rule, so five million drivers each nudge their car forward every 15 seconds, all day, burning fuel to stay parked. Where the analogy breaks: you can measure the attendant's real limit per car park, and for the barriers you own (your load balancer and gateway) you can change the rule yourself.

#### Architectural answer

**1. Root cause / core challenge**

The interval was guessed, not measured. 5,000,000 ÷ 15 s = 333,333 frames a second, against 2,000 alerts a second: **about 167 heartbeats per alert**. Fifteen seconds is also ASP.NET Core SignalR's default `KeepAliveInterval`, with a 30-second `ClientTimeoutInterval`.

Three things compound:

- **Heartbeats are handled as application messages.** If each one is parsed, authenticated and written to a presence store, it costs as much as a real alert. A protocol-level WebSocket ping is answered by the client's stack with a pong (RFC 6455) and needs no application work.
- **Each frame wakes the phone's radio,** which stays in a high-power state for a while after every packet, so a 15-second cycle keeps it almost always awake.
- **Most of the 5 million sockets may not be doing anything useful.** iOS suspends an app shortly after it moves to the background (Apple's background-execution docs). Android's Doze defers background network access, and Google recommends FCM over keeping your own persistent connection. So a backgrounded app can't rely on its socket for alerts anyway.

**Alert rate per user:** 2,000 ÷ 5,000,000 is one alert per user about every 2,500 seconds, or 42 minutes. Each socket is idle more than 99% of the time.

**How to prove it:** profile the gateway (CPU per frame type), and split sessions by foreground and background state from a client flag sent on connect.

**2. Production architectural fix**

1. **Move heartbeats into the protocol layer now.** Use WebSocket ping and pong frames, or SignalR's own keep-alive, with no application handler, no presence write and no logging per frame. The cost was the handler, not the bytes.
2. **Choose the interval from measurement, not habit:**
   - **Carrier side:** RFC 5382 asks NATs to keep established TCP flows for at least 2 hours 4 minutes, but mobile carriers often use much shorter timers, so measure. Ship an adaptive client: start at 60 seconds, step up while connections survive, and settle a safety margin below the longest interval that worked, per network type (illustrative values).
   - **Your side:** every hop you own must outlast the interval. An Azure Standard Load Balancer rule defaults to a 4-minute idle timeout (configurable to 100). Front Door closes idle WebSockets after five minutes and holds none beyond two hours.
   - **The arithmetic:** at 120 seconds, 5,000,000 ÷ 120 = about 41,700 frames a second, an eighth of today's load. At 240 seconds it is about 20,800 a second.
3. **Decide which side sends:**
   - The **server pings** for liveness. You can change the interval centrally without an app release, and you free dead sockets. Set ASP.NET Core's `KeepAliveTimeout` (disabled by default) so that a missing pong closes the socket.
   - The **client** only sends when it has its own reason: on resume, after a network change, or when the app's own timer notices silence while a screen is open.
   - **Skip any ping** if a data frame went through recently, and add jitter so reconnect cohorts don't ping in lockstep.
4. **Move alerts to platform push.** Send card and balance alerts through APNs and FCM, through Notification Hubs or your own sender. Keep the WebSocket only while the app is in the foreground on a live screen, and close it a short grace period after the app leaves the foreground.
5. **Keep push payloads minimal.** The payload is an opaque alert ID and generic text. The app fetches the details over its authenticated API.
6. **Guardrail.** Put heartbeat frames per alert and gateway CPU per 1,000 connections on the real-time dashboard, with an alert threshold.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Protocol-level pings | Most CPU back, no app change | Need ping and pong metrics to see liveness |
| Longer adaptive interval | Far fewer frames, longer battery life | Dead connections are detected more slowly |
| Push for background alerts | Sockets only for foreground users | Best-effort delivery; a third-party path; payload limits |

**Where this stops working:** if the product needs guaranteed, ordered, sub-second delivery to a backgrounded phone, push can't give it. APNs stores only one undelivered notification per app while a device is offline. Then you need a durable alert inbox that the app syncs on open, with push used only as a nudge.

**Edge cases and exceptions:**

- **Silent socket death on a network change.** After a move from Wi-Fi to cellular the socket looks alive until a ping fails. Reconnect from the operating system's network-change callback instead.
- **Aligned heartbeats after a mass reconnect.** If a deploy reconnects a million clients in the same second, their pings stay in step and arrive as spikes. Randomise the first interval after each connect.
- **Normal-priority push in Doze.** FCM may delay normal-priority messages on a sleeping Android device. Card-fraud alerts need high priority and must be user-visible, or FCM may lower their priority.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team wants a "was this you?" prompt answered within 30 seconds. Does push meet that?
>
> **Quick answer:** Usually, but not guaranteed. Send it as a high-priority, user-visible push with an expiry, and also send an SMS or in-app fallback if the app hasn't acknowledged within, say, 20 seconds (illustrative). Measure the time from send to acknowledgement per platform, not the time to send.

> 🔗 **Go deeper:** [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service) · [Q159. Award show needs connections not requests modelled](#perf-m04/h-q159-award-show-needs-connections-not-requests-modelled) · [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late)

### Q361. New gateway pods sit idle beside overloaded ones

> **Scenario.** During a celebrity livestream, a social app's WebSocket gateway autoscaled from 40 to 80 pods. The original 40 pods stayed at 90% CPU, and the new ones sat at 5%. Connections last for hours, so the load balancer sends only new connections to the new pods, and existing users never move. Message-delivery p99 on the busy pods reached 4 seconds. How do you balance long-lived connections after a scale-out, and what does it cost to force some clients to reconnect?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** the app added 40 fresh servers when a big livestream started, but almost nobody moved onto them. Everyone who was already connected stayed glued to the old, overloaded servers, and their messages arrived seconds late. The new servers cost money and did nothing.

**The everyday analogy:** a post office opens ten extra counters at Diwali, but everyone already holding a token for the old counters stays in their queue. Only people who walk in after the new counters open use them, and few arrive late. Where the analogy breaks: a clerk can call "token 40 to 80, please move to counter 12", but each customer who moves has to show their ID again, so moving everyone at once creates a new queue at the ID desk.

#### Architectural answer

**1. Root cause / core challenge**

A load balancer balances **connections when they open**, not load over time. With connections that last hours and a scale-out that happens in minutes, the new pods get only the trickle of new connections.

**The arithmetic, with illustrative inputs.** Say the 40 old pods hold 1.6 million connections (40,000 each), and new connections arrive at 2% an hour of the total. Even if every new connection went to the new pods, it would take about 25 hours for them to hold half the load.

Meanwhile, each old pod runs at 90% CPU. Queueing grows as ρ ÷ (1 − ρ): at 0.9 that is 9, against 1 at 0.5. So the old pods queue nine times as much as they would at half load. A 4-second p99 is send queues backing up, not slow code.

Two subtleties:

- **Autoscaling on average CPU hides this.** The average across 80 pods is (40 × 90 + 40 × 5) ÷ 80 = 47.5%. The autoscaler thinks it is done, and may even scale in.
- **Fan-out amplifies the imbalance.** During a livestream, one comment goes to every viewer's socket. The pod holding the most viewers of that stream does the most sends, whatever its connection count.

**How to prove it:** compare connections per pod, send-queue depth and delivery p99 per pod. A bimodal distribution, with half the pods hot and half idle, confirms the cause.

**2. Production architectural fix**

1. **Shed the excess, slowly.** Each hot pod computes its surplus over the fleet's target, for example 40,000 − 20,000 = 20,000. It then asks clients to reconnect at a paced rate, using an application "reconnect" message rather than a dropped socket:
   - The message carries a random delay, such as 0 to 120 seconds (illustrative).
   - The pod stops accepting new connections while it is above target.
   - Pace by what the **reconnect path** can take. At 400 reconnects a second across the fleet (illustrative), 800,000 moves take about 33 minutes. Start with the clients that cost the most, such as viewers of the hot stream.
2. **Make reconnects cheap,** so that rebalancing is a routine operation, not a crisis:
   - A **resume token** lets the new pod restore subscriptions without a full sign-in. It is short-lived and signed, and carries the user, the subscriptions and the last sequence number seen.
   - The client **replays from that sequence** out of the stream's buffer, so it misses nothing.
   - **TLS session resumption** on the gateway cuts the handshake cost.
3. **Route new connections to the least-loaded pod.** Use least-connections balancing at the gateway tier, or a connection broker that hands out a target pod at negotiate time. Plain random or round-robin spreading leaves new pods underfilled.
4. **Scale on what saturates.** Scale on connections per pod and send-queue depth, not average CPU. Scale out earlier, before a scheduled event, because moving connections later is expensive.
5. **Consider a managed service.** With Azure SignalR Service or Web PubSub, the client sockets terminate on the service, and your app servers only process messages. Your scale-out then doesn't strand client sockets on old app pods. Check the current docs for how the service balances across its own units.

**3. Key trade-offs**

| Approach | Gain | Cost |
|---|---|---|
| Wait for natural churn | No client disruption | Hours of imbalance and 4-second p99s |
| Paced forced reconnect | Balance in tens of minutes | Load on login and state; brief gaps per client |
| Resume tokens and replay | Cheap, lossless moves | Token signing; replay buffers per stream |
| Managed real-time service | Stranding moves off your pods | Unit cost; less control over placement |

**Where this stops working:** if the reconnect path, meaning token validation and state reload, is itself near capacity, forced moves just shift the 4-second p99 onto sign-in. Pre-scale before scheduled events instead, and pace moves to the spare capacity of the slowest dependency.

**Edge cases and exceptions:**

- **Clients that ignore the reconnect hint.** Old app versions may not understand the message. After a grace period, close their sockets with a normal close code. Their own retry with back-off then becomes your pacing, so check that it has jitter.
- **The hot stream is the hotspot, not the connection count.** If one pod holds 70% of the celebrity's viewers, equal connection counts still leave it hot. Shard large streams' viewers across pods on purpose, and fan out to pods, not to sockets.
- **Scale-in strands the other way.** When the event ends, scale-in kills pods that hold connections. Drain them before removal, or you trigger a reconnect storm on the way down.

#### Follow-up question and quick answer

> **Follow-up:** Why not have the load balancer close connections when they reach an age limit, so they rebalance by themselves?
>
> **Quick answer:** A maximum connection age is a good background policy (Front Door already caps WebSockets at two hours). But it fires on age, not on imbalance, so it moves healthy clients on idle pods too. Use it as a slow, jittered background churn, and use targeted shedding from hot pods for events.

> 🔗 **Go deeper:** [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [The long-lived connection problem](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8) · [Q246. Conntrack table fills on WebSocket gateway nodes](#perf-m05/h-q246-conntrack-table-fills-on-websocket-gateway-nodes)

### Q362. Every gateway deploy triggers a reconnect storm

> **Scenario.** A live-auction marketplace holds 1.2 million WebSocket connections across 30 gateway pods and deploys twice a day. A rolling update closes all 40,000 of a pod's connections at once. Clients reconnect immediately, sign in again and reload auction state, so each deploy pushes login and state-service p99 above 2 seconds for three minutes, and bids placed during the reconnect are lost. How do you drain connections, pace reconnects and restore state cheaply so that bidders never notice a deploy?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** twice a day the auction site updates its software. Each update kicks 40,000 bidders off at once, and they all rush to log back in and reload their auctions at the same moment. Logins slow down, and some bids typed during the rush simply vanish, which on an auction site means lost money and angry sellers.

**The everyday analogy:** a railway platform change announced over the tannoy. All 40,000 passengers sprint over the same footbridge at once, the bridge jams, and some drop their luggage on the way. Announce it coach by coach, keep the luggage on the train, and the move is calm. Where the analogy breaks: on the railway the passengers move once; here every pod in the rolling update makes its own announcement, so the "platform change" happens 30 times per deploy.

#### Architectural answer

**1. Root cause / core challenge**

Three design gaps meet in one deploy:

1. **Abrupt close.** The pod exits on SIGTERM and drops 40,000 sockets in the same second. Kubernetes gives a pod 30 seconds by default to terminate, which is not enough to drain hours-long connections even if the code tried.
2. **Synchronised, expensive reconnect.** Every client retries at once, with no jitter. Each one does a full sign-in plus a full auction-state load.
3. **No delivery guarantee for bids in flight.** A bid sent on a dying socket has no acknowledgement or idempotency key, so the client can't know to resend it safely.

**The arithmetic.** 40,000 reconnects in about a second, each doing one sign-in and one state load, is 40,000 requests a second each on login and state. If those services are sized for a normal 1,000 a second (illustrative), they see 40 times their load for the first seconds. Queues then take minutes to drain: hence p99 above 2 seconds for three minutes. It repeats for each of the 30 pods.

**How to prove it:** overlay pod termination timestamps on login and state-service request rates, and count bids that have a client-side send but no server-side receipt.

**2. Production architectural fix**

1. **Drain, don't drop.**
   - A `preStop` hook marks the pod not ready, so it gets no new connections, and waits for endpoints to update.
   - The pod then sends each client an application "reconnect" message with a **random delay** across a window, for example 0 to 120 seconds (illustrative). 40,000 ÷ 120 is about 333 reconnects a second instead of 40,000.
   - Raise `terminationGracePeriodSeconds` to cover the window plus margin, and set `maxUnavailable` to one pod at a time.
2. **Make reconnects cheap.**
   - **Resume token.** On connect, issue a short-lived signed token holding the user, the subscribed auctions and the last event sequence number. On reconnect, the gateway validates it locally, with no call to the login service.
   - **Delta, not reload.** The client asks "events since sequence N". The state service serves this from a per-auction ring buffer in Redis, so the reply is a few events, not a full auction snapshot.
   - **SignalR stateful reconnect** (.NET 8 and later) buffers and replays messages on both sides over a short network interruption, with a 100,000-byte buffer per connection by default. It suits blips more than deploys, because it resumes on the same server process.
3. **Make bids safe to resend.** Each bid carries a client-generated idempotency key and gets an explicit acknowledgement. If no acknowledgement arrives, the client resends after reconnecting, and the server deduplicates by key.
4. **Or take sockets off your pods.** With Azure SignalR Service in default mode, client sockets terminate on the service. Its graceful shutdown can **migrate** clients to another app server (`GracefulShutdownMode.MigrateClients`, 30-second default timeout), so a deploy of your app tier doesn't disconnect bidders at all. Test it against your hub's state assumptions.
5. **Guardrail.** Make the deploy pipeline wait until the previous pod's reconnect wave has settled, measured as login p99 back to baseline, before rolling the next pod.

```mermaid
sequenceDiagram
    participant K as Kubernetes
    participant G as Old pod
    participant C as Bidder app
    participant N as New pod
    participant S as State service
    K->>G: preStop, mark not ready
    G->>C: reconnect in 0 to 120 s, random
    C->>N: connect with resume token
    N->>N: validate token locally
    N->>S: events since sequence N
    S-->>N: few deltas
    N-->>C: subscribed, bids resume
    C->>N: resend unacked bid with key
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Jittered drain | Flat reconnect rate | Each deploy takes longer: 30 pods × drain window |
| Resume tokens | No login call on reconnect | Token signing, revocation lag of the token lifetime |
| Delta replay | Tiny reloads | Ring buffers per auction; a fallback full load |
| Managed service migration | No client disconnect for app deploys | Unit cost; the service's own maintenance still disconnects |

**Where this stops working:** near the close of a hot auction, even a 120-second jitter window means some bidders are briefly away at the worst moment. Freeze gateway deploys for auctions closing within the drain window, or route those auctions' bidders to pods that aren't rolling.

**Edge cases and exceptions:**

- **A revoked user with a valid resume token.** A resume token outlives a sign-out for its lifetime. Keep it to minutes, and check a revocation list on reconnect for bidding rights.
- **Replay buffer overrun.** A bidder away longer than the ring buffer covers gets a gap. Detect it by sequence number and fall back to a full snapshot for that client only.
- **Gateway node pool upgrades.** Node upgrades evict pods too, with their own timeout. Use a pod disruption budget and the same drain hook, or the platform upgrade becomes the reconnect storm.

#### Follow-up question and quick answer

> **Follow-up:** Why not blue-green the whole gateway fleet and move everyone in one switch?
>
> **Quick answer:** A switch moves all 1.2 million connections at once, so it is the biggest possible reconnect storm. Blue-green helps only if old connections stay on blue until they end naturally or are drained at a paced rate. Then it is a slower version of the same drain.

> 🔗 **Go deeper:** [Q220. Reconnect storm after failover pins database CPU](#perf-m05/h-q220-reconnect-storm-after-failover-pins-database-cpu) · [Q229. Chat gateway in Go OOMKilled at reconnect peaks](#perf-m05/h-q229-chat-gateway-in-go-oomkilled-at-reconnect-peaks) · [Scaling WebSockets](#sd-scaling/h-scaling-websockets)

### Q363. Presence updates outnumber messages fifty to one

> **Scenario.** A messaging app with 60 million daily users shows each contact's online status in real time. The average user has 250 contacts and changes status about 40 times a day as the phone sleeps and wakes. As a result, presence creates 50 times more fan-out traffic than chat messages, and the presence service is now the biggest cost in the real-time tier. Which presence changes do you push, which do you fetch only when a screen is open, and how stale can "online" safely be?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every time someone's phone wakes or sleeps, the app tells all their contacts. Most of those contacts aren't even looking at that person's name at the time. So the app spends more on announcing "online" and "offline" than on delivering the messages people actually send.

**The everyday analogy:** an office in-and-out board at reception. Here, every time someone steps out for tea, reception also phones all 250 of their colleagues to say so, and phones them again on the way back. Nobody asked; most were busy. A board people glance at when they need someone would do. Where the analogy breaks: in an office "out for tea" is a fact; on a phone, "offline" is often just the screen sleeping for 30 seconds, so many of the announcements aren't even true by the time they land.

#### Architectural answer

**1. Root cause / core challenge**

Presence is **fan-out on write to everyone, for a fact few people read**.

**The arithmetic:**

- 60,000,000 users × 40 changes = 2.4 billion changes a day.
- × 250 contacts = **600 billion fan-out events a day**.
- 600,000,000,000 ÷ 86,400 seconds = about 6.9 million deliveries a second on average, with peaks higher.

Most of that is wasted:

- **Recipients not online.** Contacts who aren't connected get nothing useful, or the event is queued for them.
- **Recipients online but not looking.** Only someone on the chat list or in that conversation sees the dot. That is a small fraction of 250 contacts at any moment.
- **Flaps.** Sleep and wake changes often reverse within seconds, so the pair "offline, online" is pure noise.

**How to prove it:** sample presence events and record, for each delivery, whether the recipient's client had that contact visible on screen. That "rendered ratio" is the share of the bill that was useful.

**2. Production architectural fix**

1. **Debounce at the source.** Don't publish "offline" until the connection has been gone for a grace period, for example 30 to 60 seconds (illustrative). A sleep and wake inside the window publishes nothing. "Online" can publish at once. This removes most flaps before any fan-out happens.
2. **Push only to subscribers, not to contacts.** Presence becomes interest-based:
   - When a screen showing contacts opens (the chat list or a conversation), the client **subscribes** to those visible contacts' presence. It unsubscribes when the screen closes or the app goes to the background.
   - On subscribe, the client **fetches** the current state in one batched call, then gets pushes only while subscribed.
   - Fan-out per change becomes "current subscribers", typically a few, instead of 250.
3. **Tier what you push:**
   - **Push in real time:** online and offline changes for contacts in the open conversation, and typing indicators there.
   - **Fetch on open, then push while visible:** the chat list.
   - **Never push:** "last seen" for contacts not on screen; fetch it when the profile opens.
4. **Store presence cheaply.** Keep a TTL key per user in Redis, refreshed by the gateway on connection activity, not by client heartbeats. Expiry means offline after the grace period.
5. **Define staleness as a budget.** "Online" may be up to about 60 seconds stale (illustrative). "Last seen" may be minutes stale. Show "online" only when you're confident, and fall back to "recently" otherwise.
6. **Guardrail:** track presence events per chat message and the rendered ratio, with an alert if either drifts.

**The effect, with illustrative inputs:** suppose debounce removes 60% of changes and subscriptions cut recipients from 250 to an average of 3. Deliveries become 2.4 billion × 0.4 × 3 = 2.9 billion a day, about 33,000 a second, down from 6.9 million: a reduction of about 200 times.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Debounce offline | Removes flaps | "Online" lingers for the grace period after leaving |
| Subscribe-on-view | Fan-out follows attention | Subscribe and unsubscribe traffic on screen changes; a fetch on open |
| Fetch "last seen" on demand | No push at all | A read per profile view; possibly stale |
| Coarse states ("recently") | Honest under uncertainty | Product must accept less precision |

**Where this stops working:** for a large group or community screen, showing "17,000 online" by subscribing to each member is the same fan-out problem in reverse. Use a per-group counter, approximate and refreshed every few seconds, instead of per-member presence.

**Edge cases and exceptions:**

- **Privacy settings.** A user who hides presence must also be excluded from subscription responses and counts. Enforce it in the presence service, not the client, or a modified client can still read it.
- **Multi-device users.** A user is online if any device is connected. Keep presence per device and combine with "any", or the phone sleeping marks a desktop user offline.
- **Subscription leaks.** A client that crashes without unsubscribing leaves stale subscriptions. Tie subscriptions to the connection, so they die when the socket closes.

#### Follow-up question and quick answer

> **Follow-up:** Product says the green dot drives engagement and wants it accurate to the second. What do you say?
>
> **Quick answer:** Put a price on it. Second-level accuracy for every contact costs millions of deliveries a second. Second-level accuracy for the open conversation costs almost nothing. Offer the second, A/B test the chat list with a short delay, and let engagement data, not intuition, decide.

> 🔗 **Go deeper:** [Deep dive 6 · Presence without storms](#sd-case-chat/h-deep-dive-6-presence-without-storms) · [Receipts, presence and typing (the hidden load)](#sd-case-chat/h-receipts-presence-and-typing-the-hidden-load)

### Q364. Five idle timeouts silently drop adviser price streams

> **Scenario.** A wealth manager streams live portfolio prices to 9,000 advisers' desktops. On the way, each stream passes through five timeouts: a branch proxy that closes idle connections after 60 seconds, two firewall tiers set to 5 and 30 minutes, a cloud load balancer, and the application's own 10-minute timeout. The shortest one drops the connection silently, and clients notice only when no tick arrives. On a quiet day, 6% of advisers trade on prices more than a minute old. What enterprise standard do you set for timeouts, keepalives and stale-data detection?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** advisers' screens show live prices, but on the way from the data centre to the desk the connection passes five devices that each hang up if the line goes quiet. On a calm day one device hangs up without saying so, and the screen keeps showing the last price as if it were current. Advisers then trade on old prices: a client-outcome and regulatory problem, not just a technical one.

**The everyday analogy:** a heritage hotel where a room-service tray passes through five corridor doors, each on its own timer that locks it after a different quiet period. Nobody tells the kitchen when a door locks; the guest just assumes nothing has been ordered. Where the analogy breaks: a hungry guest eventually phones down, but a price screen never gets hungry. It shows the last price with total confidence until someone builds a way for it to notice silence.

#### Architectural answer

**1. Root cause / core challenge**

**The trap is that "no tick" means two different things.** It can mean "the price hasn't changed" or "the connection is dead". Without a heartbeat, the client can't tell them apart. On a quiet day many instruments don't tick for over a minute. So the 60-second branch proxy closes idle streams, and because it drops them silently (no TCP reset, no close frame), the client sits on a dead socket showing frozen prices.

Five teams set five timeouts, and nobody owns the **end-to-end path**. Cloud defaults add to the mix:

- An Azure Standard Load Balancer rule's idle timeout defaults to **4 minutes** (configurable from 4 to 100), and it drops idle flows silently unless TCP reset on idle is enabled.
- Azure Firewall's TCP idle timeout is **4 minutes**, and you can't set it yourself. Support can raise it to 15 minutes for inbound and outbound traffic, but not east-west. If either "firewall tier" is Azure Firewall, its real value isn't the 5 or 30 minutes on the diagram.

**The arithmetic:** 6% of 9,000 is 540 advisers trading on prices more than a minute old. A heartbeat that keeps every stream alive costs almost nothing: 9,000 ÷ 20 seconds = 450 small frames a second across the estate.

**How to prove it:** run a synthetic stream from each branch that goes silent for 55, 65 and 300 seconds, and record which survive.

**2. Production architectural fix**

**Immediate (days):** ship a client watchdog. If no message (tick or heartbeat) arrives for two heartbeat intervals, the client greys out prices, shows their age and blocks one-click trading until it reconnects and resyncs. This stops the harm before any network change.

**The standard (owned by the architecture board, co-signed by network engineering and trading risk):**

1. **Application heartbeats, server to client, end to end.** Every streaming service sends a heartbeat at an interval no more than half the shortest idle timeout on any supported path. With a 60-second proxy that means 25 seconds or less. TCP keepalives aren't enough, because a proxy terminates TCP, and Microsoft's Load Balancer guidance says the same: use application-layer keepalives when a proxy is in the path.
2. **Every message carries a sequence number and a source timestamp.** The client checks for gaps (a missed sequence means resync) and displays the price's age, not just its value.
3. **Staleness is a product rule, not a network rule.** Define per asset class how old a price may be before it is marked stale and before trading is blocked. Compliance signs off the thresholds.
4. **A timeout ladder.** Idle timeouts must be documented per path and must increase from the client inwards. Infrastructure should fail loudly where it can: enable TCP reset on idle on load balancer rules, and prefer devices that send a reset over silent drops.
5. **A path inventory.** Every streaming path is registered with each hop and its timeout. A change to any hop's timeout triggers a conformance test for the streams that cross it.

**Guardrail:** a nightly conformance test per branch holds a stream idle beyond each registered timeout and checks that heartbeats keep it alive and the watchdog fires when they stop.

**How success is measured:** the percentage of trades executed on prices older than the stale threshold (6% today, target below 0.1%, illustrative). Also the 99th-percentile price age at order entry, and the number of watchdog-triggered reconnects per adviser-day.

**Rollout:** client watchdog first (weeks). Then server heartbeats per streaming service, then the path inventory and timeout alignment, branch by branch. Finally make the standard a design-review gate for any new streaming service.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Client watchdog and stale UI | Immediate harm reduction | Advisers see grey prices; needs clear UX |
| App-level heartbeats | Work through any proxy | Every service must implement them; tiny traffic |
| Raising every timeout | Fewer drops | Longer-held state on firewalls; doesn't fix silent drops |
| Timeout ladder and inventory | Predictable failures | Cross-team governance effort |

**Where this stops working:** if a branch proxy buffers or coalesces streamed responses, heartbeats arrive late in bursts, and the watchdog fires falsely. Then the stream must bypass the proxy, for example through a direct route or a dedicated streaming endpoint, rather than tuning timers.

**Edge cases and exceptions:**

- **Market halts and closed markets.** A halted instrument legitimately has no ticks for hours. The heartbeat must carry instrument status, so the screen shows "halted", not "stale".
- **Laptop sleep and VPN reconnects.** After a resume, the socket may look open but be dead. Force a heartbeat check and a resync on every resume or network-change event.
- **Clock skew.** Price age computed from the server timestamp against a skewed desktop clock can look negative or huge. Compute age from the time since the last message received, and use timestamps for display.

#### Follow-up question and quick answer

> **Follow-up:** The network team asks why they shouldn't just raise the branch proxy timeout to 30 minutes.
>
> **Quick answer:** It helps quiet days, but silent failure stays: the next device, a failover or a laptop sleep still leaves frozen prices with no warning. The control that protects clients is detecting staleness at the screen. Timeouts only change how often it fires.

> 🔗 **Go deeper:** [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling) · [Order books and matching engines](#fin-matching-engine)

### Q365. Order tracking polls 600,000 times a second

> **Scenario.** At dinner peak, a food-delivery marketplace's app polls order status every five seconds for 3 million active orders. That comes to 600,000 requests a second, and 97% of the answers say nothing has changed, so the polling tier now costs more than checkout. Product wants courier locations to update every second, which would make the load five times higher. Should you move to Server-Sent Events, WebSockets or platform push? How many open connections does each choice need, and what happens when the app goes into the background?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** three million hungry customers' phones ask "is my food coming?" every five seconds, and 97 times in 100 the answer is "no change". That questioning now costs more than taking the orders. Product wants the courier's dot to move every second, which, done the same way, would mean asking five times as often.

**The everyday analogy:** children in the back seat asking "are we there yet?" every five seconds. The driver answers "no" almost every time, and gets more tired with each answer. It is cheaper for the driver to call out the landmarks as they pass. Where the analogy breaks: when a child falls asleep (the app goes into the background), the driver can't keep calling out landmarks, and has to leave a note instead (a push notification) for when they wake.

#### Architectural answer

**1. Root cause / core challenge**

Polling makes the client pay for **change detection**: 3,000,000 ÷ 5 seconds = 600,000 requests a second, and 97% (582,000 a second) return nothing new. At a 1-second interval it would be 3,000,000 requests a second.

The real signal is small. An order changes status a handful of times in its life, and a courier's position matters only while that customer is looking at the map. So both costs should follow **attention**, not orders.

**Connections needed for each choice:**

- **Polling:** none held open, but request rate = active orders ÷ interval, whether or not anyone is looking (if the app polls in the background).
- **SSE or WebSockets:** one open connection per **foreground tracking screen**, not per order. If 20% of active orders have the screen open at peak (illustrative), that is 600,000 connections.
- **Platform push:** no connections of yours; the operating system keeps one connection per device to APNs or FCM.

**What happens in the background:** iOS suspends an app shortly after it leaves the foreground, and Android's Doze defers background network access. An SSE or WebSocket connection therefore stops being serviced in the background. Background status updates **must** be push, whichever streaming choice you make.

**2. Production architectural fix**

1. **Quick win: make "no change" cheap.** Return an order version, and have the app send it back (`If-None-Match`). The API checks the version in Redis and replies 304 without touching the order database. This cuts the cost per poll while you build the stream.
2. **Foreground: stream over WebSockets.**
   - **Why not SSE:** SSE is simpler and one-way, which fits. But Azure Front Door doesn't support Server-Sent Events. If Front Door is your edge, SSE needs a separate path.
   - **Front Door limits:** it supports WebSockets with a 5-minute idle timeout, a 2-hour maximum connection lifetime and up to 1,000,000 concurrent connections per profile. 600,000 fits, with modest headroom.
   - **Managed option:** Azure Web PubSub. 600,000 connections at 1,000 per unit is 600 units, which needs Premium_P2 (P2 instances go up to 1,000 units). Check the current tiers.
3. **Courier location: send less than product asked for, and show more.**
   - The courier app publishes position every 3 seconds (illustrative) to a per-order topic.
   - The customer app animates the dot along the route between updates, so it moves every second on screen.
   - Outbound: 600,000 viewers ÷ 3 seconds = 200,000 tiny frames a second. Compare 3,000,000 polls a second, each a full HTTP request.
4. **Background: push only on status changes.** "Courier picked up" and "arriving" go through APNs and FCM. On iOS, a Live Activity can show the order on the Lock Screen. Updates use ActivityKit pushes, which the system budgets per hour. Priority-5 updates don't count toward the budget, so send position at priority 5 and milestones at priority 10.
5. **Resume:** on return to the foreground, the app fetches the current state once, then reopens the stream.
6. **Guardrail:** dashboard connections per active order, frames per connection and the share of polls still arriving from old app versions.

**3. Key trade-offs**

| Choice | Connections at peak | Strength | Weakness |
|---|---|---|---|
| Polling with 304s | 0 | Simple; works everywhere | Load scales with orders × frequency |
| SSE | About 600,000 (illustrative) | One-way, simple, HTTP-native | Not supported through Front Door |
| WebSockets | About 600,000 (illustrative) | Bidirectional; edge support | Connection state; reconnect handling |
| Platform push | 0 of yours | Works in the background | Best-effort; budgets; no 1-second updates |

**Where this stops working:** if most tracking time is spent with the app in the background, for example customers waiting on the Lock Screen, the foreground stream carries little traffic and the cost moves to push budgets. Then the Lock Screen experience (Live Activities or an ongoing notification) is the main design, and streaming is secondary.

**Edge cases and exceptions:**

- **Old app versions keep polling.** A long tail of installs still polls at 5 seconds for months. Serve them the cheap 304 path, and use a server-sent "poll interval" hint to slow them down at peak.
- **Courier GPS jitter.** Animating between noisy points makes the dot jump backwards. Snap positions to the route on the server before publishing.
- **Multiple devices per order.** A family may watch one order on three phones. Fan out per order topic to all subscribers; don't key connections by order alone.

#### Follow-up question and quick answer

> **Follow-up:** Why not long polling? It needs no new infrastructure.
>
> **Quick answer:** Long polling cuts empty responses, but every update still costs a new HTTP request and each waiting request holds a connection anyway. It is a fine fallback for clients that can't hold a WebSocket. It isn't cheaper at 1-second courier updates.

> 🔗 **Go deeper:** [Real-time: polling, long polling, SSE, WebSockets and WebTransport](#sd-networking/h-real-time-polling-long-polling-sse-websockets-and-webtransport) · [Q297. Aggregator polling is 70 percent of open-banking traffic](#perf-m06/h-q297-aggregator-polling-is-70-percent-of-open-banking-traffic)

### Q366. Nine apps run nine real-time gateways

> **Scenario.** Each of a social media group's nine apps runs its own real-time layer: three use a managed WebSocket service, four use self-hosted gateways on AKS and two use a vendor's platform. Together they hold 40 million connections at peak. Cost per million connection-hours differs sixfold, and two apps failed during the same global event because each had been sized only for its own peak. The CTO wants one platform. How do you compare managed and self-hosted options on connection density, fan-out latency and cost at peak, and how do you migrate without a reconnect storm?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** nine sister apps each built their own system for live updates, at very different costs. During one worldwide event, all nine got busy at once, and two collapsed because each had planned only for its own busy moments. The CTO wants one shared system, but moving 40 million live connections is itself risky.

**The everyday analogy:** nine households in one housing society each run their own diesel generator, sized for their own busiest evening. On the night of a cricket final every household peaks at once, and two generators trip. A shared society generator is cheaper per house, if it is sized for the night everyone watches the final. Where the analogy breaks: electricity is interchangeable, but a live connection carries state, so moving a household to the shared supply means a brief blackout you have to schedule.

#### Architectural answer

**1. Root cause / core challenge**

The failure wasn't small gateways; it was **correlated peaks**. Pooling capacity only saves headroom when peaks don't coincide. For a global event they do, so the shared platform must be sized for the **combined** event peak, not the sum of normal peaks with a diversity discount.

The sixfold cost gap is probably three different things measured three ways. Compare on a single benchmark:

- **Connection density:** connections per unit of spend at a fixed idle heartbeat. Managed services meter it directly. Azure Web PubSub and SignalR Service give 1,000 connections per unit, 100 units per Standard or Premium_P1 instance, and up to 1,000 units (1 million connections) per Premium_P2 instance. **40 million connections means at least 40 P2 instances at full size**, so you also take on sharding users across instances.
- **Fan-out latency at peak:** p99 time from publish to socket write for broadcast, group and one-to-one sends. Web PubSub's published benchmark treats throughput as the rate at which 99% of messages arrive within 1 second. Routing cost differs a lot by pattern: at 1,000 units, broadcast reaches 3 million outbound messages a second, while one-to-one sends through the REST API reach 180,000 a second.
- **Cost at peak:** cost per million connection-hours **and** cost per million delivered messages, including people, on-call and the edge. Front Door holds up to 1,000,000 concurrent WebSocket connections per profile, so a self-hosted estate behind Front Door also needs many profiles.

**How to prove it:** one load-test harness, one message mix taken from the global-event replay, run against each candidate at 1x and 3x of the combined peak, reporting the three numbers above.

**2. Production architectural fix**

1. **Measure the nine as they are (four to six weeks).** Run the harness against all nine stacks. The output is a table of density, p99 fan-out by pattern and fully loaded cost.
2. **Set the platform standard.** The platform team owns:
   - one client SDK with reconnect, jitter, resume tokens and sequence-based replay;
   - one server-side publish API, so apps don't care what is behind it;
   - **capacity sized for the combined global-event peak plus headroom**, planned with a shared event calendar.
3. **Choose by workload, not by dogma.** A likely outcome is managed for most apps, because density and operations are good enough and someone else patches it. Self-hosted on AKS, behind the same SDK, wins only for the largest broadcast-heavy app if the benchmark shows a clear cost lead at its scale.
4. **Migrate on natural reconnects, never by switch.**
   - A new app version embeds the shared SDK and gets its endpoint from a remote config at connect time.
   - Cohorts move when they would reconnect anyway: on app open, after a network change or at connection age limits. Start with 1%, then 5%, 25% and 100%.
   - Cap the migration rate per minute to what the new platform's connect path, meaning auth and the subscription restore, can absorb.
   - Keep both platforms live until the old app versions' share falls below a threshold, and freeze moves before scheduled global events.
5. **Funding and governance.** The CTO's architecture forum decides the standard. Each app pays a chargeback per million connection-hours and per million messages, so the platform's unit costs are visible and comparable with the old stacks.

**How success is measured:** cost per million connection-hours (target within the best of today's nine), p99 fan-out at the next global event, connection success rate during migration, and zero real-time incidents at the next correlated peak.

**3. Key trade-offs**

| Option | Strength | Risk |
|---|---|---|
| All managed | No gateway operations; fast scaling by units | Sharding across instance limits; per-unit cost at 40 million |
| All self-hosted | Lowest unit cost at very large scale, if well run | Needs a strong team; edge limits; you own every failure |
| Managed plus one self-hosted, one SDK | Fits each workload | Two back ends to run and test |
| Keep nine | No migration | The correlated-peak failure repeats |

**Where this stops working:** if the apps' message semantics differ deeply (ordered chat history in one, best-effort reactions in another), one SDK becomes a lowest-common-denominator API. Then share the infrastructure and the reconnect discipline, but let each app keep its own protocol on top.

**Edge cases and exceptions:**

- **The vendor platform's contract.** The two vendor-hosted apps may have minimum terms that outlast the migration. Put contract end dates into the plan, or you pay for two platforms for a year.
- **Region and residency.** A shared platform in one region may break a residency promise one app made. Shard instances by region from day one.
- **SDK adoption lag.** Migration moves at app-update speed, so plan for the old stacks to run, shrunk, for months.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks why the shared platform needs more capacity than the largest single app ever used.
>
> **Quick answer:** Because the failure case is all nine apps peaking together. Show the global-event replay: the combined peak is the sizing input, and the saving comes from one team, one edge and one headroom pool, not from shrinking capacity.

> 🔗 **Go deeper:** [Managed vs self-managed WebSockets](#sd-case-chat/h-managed-vs-self-managed-websockets) · [Geode, deployment stamps and active-active](#dp-geode-stamps) · [Q159. Award show needs connections not requests modelled](#perf-m04/h-q159-award-show-needs-connections-not-requests-modelled)

### Q367. Stale device tokens waste 40 percent of push sends

> **Scenario.** Each of a retail group's 22 brands runs its own push-notification pipeline, and together they send 400 million promotional and order pushes a week. An audit finds that 40% of device tokens belong to uninstalled apps or old devices, so two pushes in five are wasted. The brands with the most stale tokens see the most throttling, and order-dispatch alerts wait behind marketing campaigns. How do you build a shared push platform with token hygiene, priority lanes and per-brand quotas, and how do you measure delivery latency end to end?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group's brands send hundreds of millions of phone notifications a week, but two in five go to phones that no longer have the app. Worse, "your parcel is out for delivery" messages queue behind sale announcements. Customers miss the messages that matter, and the group pays to send messages nobody can receive.

**The everyday analogy:** a festival greeting-card mailing in which 40% of the addresses are people who moved years ago. The post office slows down a sender whose cards keep coming back, and the parcel-dispatch notes sit in the same sack as the flyers. Where the analogy breaks: the post office never tells you who moved, but push providers do. They answer each failed send with a "this token is gone" code, and the waste exists only because nobody acted on those replies.

#### Architectural answer

**1. Root cause / core challenge**

Three problems share one pipe:

1. **Nobody acts on the providers' answers.** APNs answers 410 with reason `Unregistered` when a token is no longer active for the app, with a timestamp of when it confirmed this. FCM answers `UNREGISTERED` (or `INVALID_ARGUMENT` when the payload is valid) for a registration that will never be valid again. Senders that ignore these keep sending forever.
2. **No staleness policy.** FCM treats a registration as stale by default if the app instance hasn't connected for a month. On Android it expires registrations inactive for 270 days. Neither rule cleans **your** database.
3. **No priority isolation.** Order alerts share queues, sender concurrency and provider connections with campaigns, so a 50-million-device campaign blocks a dispatch alert.

**The arithmetic:** 40% of 400 million is **160 million wasted sends a week**, about 265 a second on average and far more during campaign bursts. Is the throttling caused by invalid sends or by campaign bursts? Measure it per brand rather than assume it. Either way, removing dead tokens cuts the bursts by 40%.

**2. Production architectural fix**

1. **One token registry for the group,** keyed by installation:
   - brand, platform, token, consent state, last app open, last successful send and last provider error;
   - Notification Hubs installations can be the registry's delivery side. Registrations don't expire by default, so set an expiry, and the hub cleans up a record when a provider reports the handle expired on a send.
2. **Token hygiene rules (group standard):**
   - Delete on `Unregistered` or `UNREGISTERED`, but only if the token wasn't refreshed after the provider's timestamp.
   - Exclude from **marketing** any installation with no app open in N days (each brand chooses N within a group range), and still send it **transactional** messages until a hard failure.
   - The app re-registers its token on every launch, so live installs heal themselves.
3. **Priority lanes, physically separate:**
   - **Transactional lane** (dispatch, delivery, payment): its own queue, workers, provider connections and reserved throughput. APNs priority 10 and FCM high priority, user-visible only.
   - **Marketing lane:** APNs priority 5 and FCM normal priority, paced. Apple notes that priority 5 and 1 notifications may be grouped, throttled or not delivered, which is acceptable for a promotion but not for an order.
   - A marketing campaign can never consume transactional capacity, even when the transactional lane is idle.
4. **Per-brand quotas.** Each brand gets a token-bucket quota per minute in the marketing lane, sized from its valid audience, not its raw token count. A campaign beyond quota is spread over time, not rejected.
5. **End-to-end latency, measured at each stage:**
   - event created, then enqueued, then accepted by the provider, then **received on the device** (the app posts a sampled receipt for transactional messages), then opened;
   - APNs gives no delivery receipt, so device-side receipts are the only true end;
   - report p95 event-to-device per lane and brand.
6. **Governance and funding.** The group digital platform team owns the platform. The brands pay per thousand valid sends, so stale tokens cost the brand that keeps them. The marketing council owns quota rules, and privacy officers own consent.

**How success is measured:** valid-token ratio (from 60% to above 90%, illustrative), transactional p95 event-to-device (target in seconds), the share of order alerts delayed by campaigns (target zero), and cost per thousand delivered pushes.

**Rollout:** start the registry and hygiene with the three biggest brands, then add lanes. The remaining brands onboard through one SDK release each, with quotas switched on last.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Aggressive pruning | Fewer wasted sends | Might drop a rarely used but valid install |
| Separate lanes | Order alerts never wait | Reserved capacity idles at quiet times |
| Per-brand quotas | Fairness; predictable load | Brands lose "blast now" campaigns |
| Device receipts | True end-to-end latency | App work; sampling; battery |

**Where this stops working:** if campaigns target the same devices as order alerts within seconds, separate lanes still meet at the device and the provider's per-device behaviour. Then coordinate across lanes per device, for example by suppressing marketing to anyone with an order in flight.

**Edge cases and exceptions:**

- **Token reuse after reinstall.** A reinstalled app may get a new token while the old one still sits in your registry. Key on installation ID, and replace the token, don't add one, or each reinstall doubles sends.
- **Shared devices across brands.** One phone may hold six brands' apps. Hygiene is per app, so never delete another brand's token because one brand got an error.
- **Collapsing order updates.** Use `apns-collapse-id` (and the FCM equivalent) for successive status updates, so an offline phone wakes to the latest status, not five old ones.

#### Follow-up question and quick answer

> **Follow-up:** Marketing says pruning will shrink their reach numbers. How do you handle that?
>
> **Quick answer:** Report reach as devices that can actually receive, alongside open rate. The dead 40% never had reach, and removing it raises every rate and lowers cost per open. Agree the new metric with the marketing council before you prune.

> 🔗 **Go deeper:** [Deep dive 8 · The notification pipeline](#sd-case-news-feed/h-deep-dive-8-the-notification-pipeline) · [Q223. Unbounded fan-out opens 40,000 sockets to a push provider](#perf-m05/h-q223-unbounded-fan-out-opens-40-000-sockets-to-a-push-provider)

> **Mini-challenge:** A social app holds 3 million WebSockets across 60 gateway pods, behind an Azure Standard Load Balancer rule left at its defaults. Clients send a heartbeat every 20 seconds, and each one runs the full message handler, presence write included. To cut CPU, the team proposes stretching the interval to 300 seconds and adding 20 fresh pods. Predict what happens to heartbeat load, to quiet connections and to the new pods, then fix the plan.

<details><summary>Answer</summary>

Heartbeat load first: 3,000,000 ÷ 20 = 150,000 frames a second today, and 3,000,000 ÷ 300 = 10,000 at the new interval. Lovely, until the twist. The load balancer rule's idle timeout defaults to 4 minutes (240 seconds), and it drops idle flows silently unless TCP reset on idle is on ([Q364](#perf-m08/h-q364-five-idle-timeouts-silently-drop-adviser-price-streams)). Any socket quiet for 240 seconds dies without a word, the client sits on it until a heartbeat fails, and clients that connected together reconnect together. Meanwhile the 20 new pods get only new connections, because balancing happens when a connection opens ([Q361](#perf-m08/h-q361-new-gateway-pods-sit-idle-beside-overloaded-ones)).

The fix: make heartbeats protocol-level pings with no handler, because the cost was the handler, not the bytes ([Q360](#perf-m08/h-q360-heartbeats-burn-40-percent-of-gateway-cpu)). Pick an interval safely under the shortest idle timer on the path, say 120 seconds: 25,000 frames a second, a sixth of today. Jitter the first ping after each connect, and fill the new pods with paced, randomised reconnect messages.

</details>

## Live video, streaming media and real-time chat (Q368–Q375)

### Q368. Thirty-second live delay kills audience Q&A

> **Scenario.** A social app's live streams use six-second segments, and its players buffer three of them. With encoding and packaging on top, viewers see the host about 30 seconds late, and chat questions arrive long after the moment has passed. Creators want the delay under three seconds for live Q&A. The streams reach 2 million viewers through a CDN. Do you move to low-latency HLS with partial segments or to WebRTC? What does each cost per viewer and in rebuffering, and can one stream serve both modes?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** viewers see the host half a minute late, so when they type a question, the host has already moved on and answers a minute after it was relevant. Creators want a real conversation, which means cutting the delay by a factor of ten, without breaking the stream for two million passive viewers.

**The everyday analogy:** watching a cricket final on a streaming app while your neighbour, on cable, cheers a six 30 seconds before you see it. Where the analogy breaks: the cable neighbour is early because of a different pipe; here you can give the same viewer a faster pipe, but only by holding less in reserve, so a wobbly connection stalls more often.

#### Architectural answer

**1. Root cause / core challenge**

The delay is mostly **buffer by design**, not slowness. A rough budget:

| Stage | Today | Why |
|---|---|---|
| Capture, encode, upload | About 2 to 3 s | Encoder look-ahead, first mile |
| Segment completion | About 6 s | A segment is published only when complete |
| Playlist and CDN fetch | About 1 to 3 s | Polling the playlist, edge fetch |
| Player buffer | 3 × 6 = 18 s | Safety margin against stalls |
| **Total** | **About 27 to 30 s** | |

To get under 3 seconds, both the segment wait and the 18-second buffer must almost disappear. That trades directly against **rebuffering**: less media in hand means less time to absorb a network wobble.

**The two options:**

- **Low-Latency HLS** keeps HTTP and the CDN. It publishes **partial segments** (Apple's example is 200 ms parts inside 6-second segments), lets players hold a **blocking playlist request** until the next part exists, and announces upcoming parts with **preload hints**. Apple says it brings latency "into the range of standard television broadcasts". In practice, measure about 2 to 5 seconds on your own CDN and devices. Under 3 seconds is possible on good networks, not guaranteed.
- **WebRTC** gives sub-second delivery over UDP through selective forwarding units (SFUs). But each viewer holds a stateful session on an SFU, nothing is cacheable, and you pay for SFU compute and egress per viewer. 2 million WebRTC viewers means building and running a CDN-sized SFU fleet.

**Per viewer:** LL-HLS costs about the same bytes as HLS, plus more requests: a part every few hundred milliseconds means a few requests a second per viewer, all served from cache. WebRTC costs SFU capacity and non-cached egress per viewer, so on a typical estimate it costs a multiple of the CDN path (check your vendor's pricing).

**How to prove it:** burn a clock into the source video and measure glass-to-glass and rebuffering on real devices.

**2. Production architectural fix**

1. **One ingest, two outputs.** The host sends one stream, through WebRTC ingest or SRT. A transcoder produces CMAF chunks, which feed both:
   - **LL-HLS through the CDN** for the 2 million viewers, at a 2 to 5 second target;
   - **WebRTC through an SFU** for the small interactive tier: the host, guests brought on stage and perhaps a capped "front row".
   So yes, one stream serves both modes.
2. **Fix the interaction loop, not only the video.** Timestamp every chat message with the sender's **playback position**, which the player knows from `EXT-X-PROGRAM-DATE-TIME`. Show the host questions in context ("asked 2 seconds after you said X"). This helps even at 5 seconds.
3. **Let players choose latency.** Passive viewers on weak networks may fall back to a standard playlist from the same segments, with a larger buffer and fewer stalls. Q&A participants get low-latency mode.
4. **Check the delivery chain supports LL-HLS.** Your CDN and origin must handle blocking requests and preload hints and send the `Age` header that Apple requires through caches. Azure Media Services retired on 30 June 2024, so on Azure the packager and origin are a partner service or self-hosted.
5. **Guardrail:** dashboard glass-to-glass p50 and p95 and the rebuffering ratio per mode and per network type, and gate rollout on rebuffering not rising by more than an agreed margin.

```mermaid
flowchart LR
    host["Host camera"] --> ingest["Ingest: WebRTC or SRT"]
    ingest --> enc["Transcoder<br/>CMAF chunks"]
    enc --> pack["LL-HLS packager<br/>parts and hints"]
    pack --> cdn["CDN edge"]
    cdn --> mass["2 million viewers<br/>2 to 5 s"]
    enc --> sfu["WebRTC SFU"]
    sfu --> stage["Guests on stage<br/>under 1 s"]
    mass --> chat["Chat tagged with<br/>playback position"]
    chat --> host
```

**3. Key trade-offs**

| Choice | Latency | Cost per viewer | Rebuffering |
|---|---|---|---|
| HLS as today | About 30 s | Lowest, cached | Lowest |
| LL-HLS | About 2 to 5 s | Same bytes, more requests | Higher on poor networks |
| WebRTC for all | Under 1 s | Highest: SFU and uncached egress | Frames dropped rather than stalls |
| Hybrid | Both | Mostly CDN | Per-tier choice |

**Where this stops working:** if creators need everyone, not a stage, to interact in under a second (live auctions or quizzes with prizes), LL-HLS can't deliver. Then the interactive moment, such as the answer window, must be server-timed against each viewer's playback position, not their arrival time.

**Edge cases and exceptions:**

- **Request explosion at the edge.** 2 million viewers each fetching a part several times a second is millions of requests a second. Make sure the CDN collapses identical requests to the origin, or the origin melts at the live edge.
- **Players drifting behind.** A stall leaves a viewer further behind the live edge for good unless the player catches up by playing slightly faster. Enable playback-rate catch-up with a cap.
- **Ad or overlay insertion.** Server-side ad insertion built for 6-second segments may not handle parts. Test it before switching.

#### Follow-up question and quick answer

> **Follow-up:** Would three-second segments with a two-segment buffer get you there without LL-HLS?
>
> **Quick answer:** It roughly halves the delay to about 12 to 15 seconds, which helps but misses three. Segment wait plus buffer still dominate, and shorter whole segments hurt compression efficiency. Partial segments are what remove the segment-completion wait.

> 🔗 **Go deeper:** [Deep dive 4 · How adaptive bitrate playback actually works](#sd-case-video/h-deep-dive-4-how-adaptive-bitrate-playback-actually-works) · [Q105. Long-tail video misses drag APAC first frame](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame)

### Q369. Transcoding every stream for viewers who never come

> **Scenario.** A live-streaming platform transcodes every one of its 40,000 concurrent live streams into five renditions, using 6,000 GPU-backed instances at peak. Analytics show that 70% of streams have fewer than ten viewers, and most of those viewers are on good connections. Finance wants transcoding cost halved without hurting popular streams. Do you pass the source through for small streams and add renditions as the audience grows? If you do, how quickly must the full set of renditions appear when a stream suddenly goes viral?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** for every live stream, the platform makes five copies at different qualities, so any viewer on any connection can watch smoothly. But most streams have a handful of viewers on good connections who only ever watch the top quality. Most of that expensive copying is never watched.

**The everyday analogy:** a printing press that prints every pamphlet in five languages before anyone asks, though 70% of pamphlets reach ten readers who all read English. Print English first, and translate when a pamphlet starts travelling. Where the analogy breaks: a pamphlet waits on a shelf until the translation is ready, but a live stream can't wait; the translation has to start within seconds of the crowd arriving, or the newcomers on weak connections stall.

#### Architectural answer

**1. Root cause / core challenge**

The ladder is sized for the worst case on **every** stream. 40,000 streams ÷ 6,000 instances is about 6.7 streams per instance, or about 33 renditions each.

**The arithmetic, with an illustrative cost model.** Say a full ladder costs 1 unit of GPU per stream, and a single low rendition costs 0.15 (illustrative; measure yours):

| Policy | Calculation | GPU units |
|---|---|---|
| Today | 40,000 × 1 | 40,000 |
| Small streams pass through only | 12,000 × 1 + 28,000 × 0 | 12,000 |
| Small streams pass through plus one low rendition | 12,000 × 1 + 28,000 × 0.15 | 16,200 |

So 6,000 instances becomes about 2,430 (16,200 ÷ 6.67), roughly a 60% cut, which meets "halve" with margin. Passing the source through still needs **packaging**, a remux into HLS or CMAF, but that runs on cheap CPU.

**The catch is source quality.** Passthrough works only if the creator's stream is something every player can play: a common codec, a sane bitrate and **regular keyframes** aligned to segment boundaries. Phones and consumer encoders vary.

**How to prove it:** for small streams, record which renditions viewers actually fetched. If 90% or more of their segment requests already go to the top rendition, passthrough loses almost nothing.

**2. Production architectural fix**

1. **Classify at ingest.** If the source meets a playability profile (codec, bitrate cap, keyframe every 2 seconds, illustrative), start in **passthrough plus one low rendition**. The low rendition protects the minority of viewers on weak connections. If the source fails the profile, it gets a normalising transcode.
2. **Trigger the full ladder early, on growth, not size.** Use viewers crossing a threshold (for example 25), a growth rate (doubling within a minute), or signals such as being featured or a share from a large account. All values are illustrative. Hysteresis: keep the ladder for, say, 10 minutes after viewers fall back, so a stream hovering at the threshold doesn't flap.
3. **How fast must the ladder appear?** Within about one to two segment durations of the trigger, so under 10 seconds with 4-second segments. That means:
   - a **warm pool** of GPU encoder capacity kept free for upgrades. Size it from the observed rate of viral transitions per minute times the upgrade time, plus a margin;
   - new renditions start on the **next source keyframe**, with timestamps aligned to the source so players can switch cleanly;
   - publish the updated multivariant playlist. Players that load it only once won't see the new renditions, so either have the player re-fetch it periodically or on a hint, or rely on the low rendition until it does.
4. **Protect popular streams absolutely.** Streams above the threshold, and verified big creators, always start with the full ladder.
5. **Guardrail.** Alert on rebuffering for passthrough streams, ladder upgrade time p95 and warm-pool utilisation. If the pool runs dry, upgrades queue and viral streams suffer first.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Passthrough plus low rendition | About 60% fewer GPUs (illustrative) | Weak-network viewers get only one fallback |
| Growth-based trigger | Catches virality early | Some streams upgraded that never take off |
| Warm pool | Seconds to upgrade | Idle GPUs you pay for |
| Normalising transcode for bad sources | Playable everywhere | Small streams with bad sources still cost GPU |

**Where this stops working:** if a large share of small-stream viewers are on weak mobile networks, one low rendition isn't enough and rebuffering rises. Then keep a two-rung ladder for small streams and accept a smaller saving. The decision follows your audience's network mix, not this answer's 70%.

**Edge cases and exceptions:**

- **Raids and hosting.** A big creator sending their audience to a small stream causes a step from 8 to 50,000 viewers in seconds. Treat these events as upgrade triggers before the viewers arrive.
- **Variable-keyframe sources.** Some mobile encoders send keyframes irregularly. Passthrough segments then vary in length and break low-latency players. Route these to a normalising transcode.
- **Recording for later viewing.** If streams become on-demand videos afterwards, generate the full ladder offline from the recording, on cheaper capacity, rather than live.

#### Follow-up question and quick answer

> **Follow-up:** Why not send all small streams' viewers the source and let the player cope?
>
> **Quick answer:** Most will, but a viewer on a weak connection then stalls with no lower rung to fall to, and creators with small audiences are the ones you're trying to grow. One cheap low rendition buys most of the protection for a fraction of the GPU.

> 🔗 **Go deeper:** [Deep dive 3 · The ABR ladder, codecs and packaging](#sd-case-video/h-deep-dive-3-the-abr-ladder-codecs-and-packaging) · [Q117. Celebrity post needs 400 workers from zero](#perf-m03/h-q117-celebrity-post-needs-400-workers-from-zero)

### Q370. Live-shopping offer lands before viewers see it

> **Scenario.** A marketplace's live-shopping show reveals limited deals on air, and viewers' video delay ranges from 4 to 25 seconds depending on device and network. The offer opens in the app as soon as the host announces it. Viewers on low-delay players take most of the 5,000 units within eight seconds, while others see a sold-out banner before the product even appears on screen. Inventory reservation also takes a 60x burst. How do you line the offer up with each viewer's video timeline, and how do you absorb the reservation spike?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the app opens the deal the moment the host says it, but most viewers' video is seconds behind. People with fast video grab nearly everything; everyone else sees "sold out" for a product they haven't even been shown. That feels rigged, and the sudden rush also hammers the stock system.

**The everyday analogy:** a stadium where the big screen at the far end runs 20 seconds behind the pitch. If free T-shirts are thrown to whoever reaches the stall first after the announcement, the people near the pitch always win. Where the analogy breaks: in a stadium you can't delay the announcement for each seat, but in an app you can: each viewer's player can reveal the offer at the moment their own video shows it.

#### Architectural answer

**1. Root cause / core challenge**

The offer runs on **server time** while each viewer lives on **their own video time**. With delays from 4 to 25 seconds, a 4-second viewer has a 21-second head start on a 25-second viewer. 5,000 units went in 8 seconds, so the slowest viewers saw the product after it had sold out.

The surge has the same cause. Everybody who reacts does so within a few seconds of the unlock. If the unlock fires for everyone at once on server time, the whole audience's demand lands in one burst.

**The arithmetic, with illustrative inputs.** Normal reservations run at 400 a second, so 60x is 24,000 a second. If 200,000 viewers try within the 8 seconds, that is 25,000 a second, for 5,000 units, so 97.5% of attempts must fail. The goal is to fail them **cheaply and fairly**.

**How to prove it:** log each reservation attempt with the player's reported playback latency. A strong correlation between low latency and success is the fairness bug, in numbers.

**2. Production architectural fix**

1. **Put the offer on the video timeline.**
   - The producer's console inserts a **timed metadata cue** into the stream at the reveal: `EXT-X-DATERANGE` in HLS, or an event message in CMAF.
   - Each player shows the offer when its playback reaches the cue, so every viewer sees it with the host's words.
   - Players report their playback position, which they know from `EXT-X-PROGRAM-DATE-TIME`.
2. **Make the purchase window fair, not just the display.** A client can lie about its latency, so the server enforces one of these:
   - **Common opening time:** the offer opens for everyone at the reveal plus the maximum supported delay (25 seconds). Players count down from their own cue, so everyone has the same chance.
   - **Entry window and allocation** (best for hyped drops): for 30 seconds after the reveal plus 25, viewers **register** for the deal. Registration is a cheap append. Then 5,000 winners are drawn at random, or by a published priority rule, and their reservations are made by a back-end job.
3. **Absorb the spike in front of inventory.**
   - **Admission token bucket** at the API: admit at the rate inventory can sustain, and give others a queue position, not an error.
   - **Pre-split stock:** 5,000 units in 50 buckets of 100, each its own key, so atomic decrements spread across Redis shards or Cosmos DB partitions instead of one hot counter.
   - **Sold-out fast path:** when the last bucket empties, publish a sold-out flag to the app and the edge. Every later tap is answered locally or from cache.
   - **Reserve, then pay:** a reservation holds a unit for a few minutes; unpaid holds return to the buckets.
4. **Guardrail:** for each show, report success rate by latency band (target: flat), reservation p99 and the share of attempts rejected after sell-out without touching inventory.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Cue-timed display | The offer appears in sync with the host | Player support for timed metadata |
| Common opening time | Fair, simple | Low-delay viewers wait up to 21 s |
| Entry window and draw | Fairest; turns a spike into appends | No instant gratification; needs clear rules |
| Bucketed stock | Removes the hot counter | Small leftovers across buckets to sweep |

**Where this stops working:** if the show's appeal is the frantic first-come race and the business accepts its unfairness, a draw kills the format. Then make the race fair on the video timeline at least, and cap the share any latency band can win.

**Edge cases and exceptions:**

- **Viewers who rewind or join late.** A viewer watching 10 minutes behind live reaches the cue after the window closed. Show "this offer has ended" from the cue, not a live buy button.
- **Bots claiming high latency.** A client that reports a 25-second delay gains nothing under a common opening time, which is why the server, not the player, enforces opening.
- **Multiple shows at once.** Two concurrent shows share inventory services. Give each show its own admission bucket so one show's surge doesn't queue the other's buyers.

#### Follow-up question and quick answer

> **Follow-up:** Why not just cut video delay to 4 seconds for everyone?
>
> **Quick answer:** You can't fully control it. Device, network and player buffers set each viewer's delay, and a lower delay costs rebuffering. Even at 2 to 5 seconds, a 3-second spread still decides a race for 5,000 units. Fairness has to be enforced at the server, on the video timeline.

> 🔗 **Go deeper:** [Deep dive 9 · Live shopping streams (a short tour)](#sd-case-video/h-deep-dive-9-live-shopping-streams-a-short-tour) · [Q18. Consensus store caps flash-sale reservations](#perf-m01/h-q18-consensus-store-caps-flash-sale-reservations)

### Q371. Writing each message into 200,000 inboxes

> **Scenario.** A messaging app delivers group messages by writing a copy into every member's inbox. That worked for family groups, but communities now reach 200,000 members. One message causes 200,000 writes, so a busy community sending 50 messages a minute creates 10 million writes a minute, and delivery falls minutes behind. Do you switch large groups to a shared group log that members read from? Where is the size threshold, and what happens to unread counts, ordering and push notifications?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** for every message in a group, the app puts a copy in every member's personal inbox. In a family group of eight that is nothing. In a 200,000-member community, one busy hour of chat means hundreds of millions of copies, and messages arrive minutes late for everyone.

**The everyday analogy:** a township of 200,000 flats where the residents' association photocopies every notice and pushes one through each letterbox. For a small building that's thoughtful; for the township, the photocopier never stops and notices arrive days late. Pin it on the notice board and let residents read it when they pass. Where the analogy breaks: residents also want to know how many notices they haven't read yet, and a notice board can't tell them, so you must keep a small bookmark per resident.

#### Architectural answer

**1. Root cause / core challenge**

Fan-out on write costs **members × messages**: 200,000 × 50 = 10,000,000 durable writes a minute, about 167,000 a second, for **one** community. The writers fall behind, and since most members are offline or not looking, most of those writes are never read promptly.

**The threshold** comes from comparing two costs per message:

- **Write fan-out:** M inbox writes, where M is the member count.
- **Read fan-out:** a shared log costs one append, plus reads by members who open the group. A user's chat list must also merge in the heads of every large group they belong to.

Inbox writes win for small groups. Offline sync is simple, and a user's chat list is one query. The shared log wins once M is large and the share of members reading each message is small. A practical cut-over is in the hundreds to low thousands of members (illustrative). Choose it from your own measurements of writes per message against reads per member.

**How to prove it:** for large groups, measure the ratio of inbox writes to inbox reads per message. If most copies are read hours later or never, the writes are waste.

**2. Production architectural fix**

1. **Two delivery modes, chosen per group.** Groups above the threshold (say 1,000 members, illustrative) switch to a **group log**: one append per message, partitioned by group ID. Hysteresis stops flapping: switch back only below, say, 500.
2. **Ordering: one sequence per group.** The group's partition owner assigns a monotonically increasing sequence number at append. Every client orders by sequence, so all members and devices see the same order. Cross-group ordering isn't needed.
3. **Online delivery: fan out to gateways, not to inboxes.** Publish each message once to the gateway nodes that host members of that group, and let each node write to its local sockets. These are in-memory sends to online members only, with no durable write per member.
4. **Unread counts: a cursor per member.** Store each member's last-read sequence per group. Unread = the group's head sequence − cursor, capped for display ("99+"). The chat list fetches the heads of the user's large groups in one batched read from a cache. Updating a cursor is one small write per member per read, debounced on the client.
5. **Push notifications: never 200,000 per message.**
   - Default large communities to **no per-message push**. Notify on mentions and replies, and send at most a periodic digest ("23 new messages") per member.
   - Use a collapse key (`apns-collapse-id`, or FCM's equivalent) so a digest replaces the previous one.
   - Send through the low-priority push lane.
6. **Hot reads:** 200,000 members opening the same group read the same recent tail. Serve it from a cache of the last few hundred messages per group, not from the log store.
7. **Guardrail:** track delivery lag per group mode, writes per message and push sends per message.

```mermaid
flowchart LR
    sender["Sender"] --> svc["Group service<br/>assigns sequence"]
    svc --> log["Group log<br/>one append"]
    svc --> bus["Publish once<br/>per group"]
    bus --> gw["Gateway nodes<br/>local sockets"]
    gw --> online["Online members"]
    log --> tail["Tail cache"]
    tail --> offline["Members opening<br/>the group later"]
    svc --> push["Digest push<br/>mentions only"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Group log for large groups | One write per message | Chat list must merge group heads; two code paths |
| Per-group sequence | Same order for everyone | One partition owner per group; failover care |
| Cursor-based unread | Cheap, exact | Counts depend on cursor writes |
| Digest push | Bounded notifications | Members learn of new messages less instantly |

**Where this stops working:** a user who belongs to hundreds of large communities makes the chat list expensive, because every open merges hundreds of group heads. Then precompute a per-user summary of their large groups, updated lazily, which is a little fan-out on write again, but per user, not per message.

**Edge cases and exceptions:**

- **The switch-over moment.** When a group crosses the threshold, messages before the switch live in inboxes and later ones in the log. Record the switch-over sequence, and have clients read inboxes below it and the log above it.
- **Members who join late or leave.** A new member's cursor starts at the join sequence, so they don't see thousands of old "unread" messages. A removed member must lose log access at once; enforce it on read, not in the client.
- **Deleted and edited messages.** In a shared log an edit is one update, not 200,000. That is easier than with inboxes, but clients holding cached tails need an edit event to refresh them.

#### Follow-up question and quick answer

> **Follow-up:** What about read receipts in a 200,000-member group?
>
> **Quick answer:** Drop per-member receipts above the threshold and show aggregates ("seen by 12,400"), computed from cursor updates sampled or counted asynchronously. Per-member receipts would bring back exactly the fan-out you just removed.

> 🔗 **Go deeper:** [Deep dive 5 · Group chats and large creator channels](#sd-case-chat/h-deep-dive-5-group-chats-and-large-creator-channels) · [Deep dive 1 · Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid) · [Q100. One group chat crashes every message worker](#perf-m02/h-q100-one-group-chat-crashes-every-message-worker)

### Q372. TURN relays carry a third of video KYC

> **Scenario.** A digital bank onboards customers through live video identity checks over WebRTC. After a campaign, concurrent sessions rose from 800 to 8,000. About 35% of sessions cannot connect directly through corporate and mobile networks, so they are relayed through TURN servers in a single region. Relay bandwidth runs out, video freezes, and 22% of checks fail and have to be rebooked. How do you size and place relay capacity, and which video settings do you change to protect the identity check rather than the picture quality?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** new customers prove who they are on a live video call. A third of them sit behind networks that block a direct call, so their video detours through a few relay servers in one place. A campaign multiplied callers by ten, the relays ran out of bandwidth, and more than one check in five had to be rebooked.

**The everyday analogy:** climbers in deep valleys can't see base camp, so their radio calls go through one repeater on a ridge. On a busy weekend the repeater can carry only so many conversations, and every call through it crackles. Where the analogy breaks: you can build more repeaters on more ridges in an afternoon, and you can also tell climbers to send a photo instead of talking for ten minutes.

#### Architectural answer

**1. Root cause / core challenge**

TURN (Traversal Using Relays around NAT, RFC 8656) is the fallback that ICE uses when no direct path exists. The relay receives every media packet and sends it on, so relay capacity scales with **relayed sessions × bitrate**, in both directions.

| | Before | After |
|---|---|---|
| Concurrent sessions | 800 | 8,000 |
| Relayed (35%) | 280 | 2,800 |
| Relay egress at 2 Mbps a session (illustrative: 1.5 up, 0.5 down) | 0.56 Gbps | 5.6 Gbps |

A fleet sized for about 0.6 Gbps received ten times that, and three things make it worse:

- **Azure caps VM bandwidth on egress**, per VM size, and a relay's egress roughly equals its ingress. Learn also tells forwarders to plan for **half** the recommended connection limits, because forwarding uses twice the flows.
- **One region** means distant customers pay the long path twice (to the relay and back out), so loss and jitter rise.
- **Corporate networks often force TURN over TCP or TLS on port 443.** When a TCP packet is lost, everything behind it waits, so video freezes rather than degrading gently.

**How to prove it:** WebRTC `getStats()` shows a `relay` candidate pair for relayed sessions and `qualityLimitationReason` of `bandwidth` on outbound video. Join that with relay egress and failed checks per node; expect failures clustered on relayed, TCP, far-away sessions.

**2. Production architectural fix**

1. **Today: stop the bleeding.** Scale the relay fleet to about 60% egress utilisation at peak: 5.6 ÷ 0.6 is about 9.3 Gbps, spread so that losing one VM isn't a crisis. Cap sessions per node and offer overflow a "call back in 10 minutes" slot instead of a failing call.
2. **Place relays near customers, not near the bank.** Run TURN pools in several regions; signalling returns the two or three nearest healthy pools so ICE can pick. Offer UDP first, then TCP, then TLS on 443, so only locked-down networks pay the TCP penalty.
3. **Choose the platform honestly.** The Azure Communication Services TURN preview was announced for retirement in March 2024, so on Azure this is usually self-run coturn on VM scale sets or a managed TURN vendor (check current offerings). Scale on egress and allocations, not CPU.
4. **Protect the identity check, not the picture.** The check needs a sharp document, a clear face and the conversation, not 30 frames a second.
   - Cap video with `maxBitrate` and `maxFramerate` (15 fps is plenty), and set `degradationPreference` to `maintain-resolution`, so congestion drops frames rather than detail.
   - Set the track's `contentHint` to `detail` while the customer holds up a document.
   - Capture **high-resolution stills** of the document and face on the device and upload them over HTTPS, outside the relay. The check scores the stills; the video proves liveness.
   - Treat audio as the last thing to lose. If bandwidth falls below a floor, drop to audio plus stills rather than failing the call.
5. **Make failures resumable.** ICE restart on network change, with session state server-side, so a dropped call resumes at the same step instead of being rebooked.
6. **Guardrail.** Alert on relay egress per node, relayed-session share and `qualityLimitationReason = bandwidth`. Campaigns must file an expected-concurrency forecast with the platform team.

```javascript
// shape only - check the current docs
const p = sender.getParameters();
p.degradationPreference = "maintain-resolution";
p.encodings[0].maxBitrate = 900_000;
p.encodings[0].maxFramerate = 15;
await sender.setParameters(p);
videoTrack.contentHint = "detail";
```

**3. Key trade-offs**

- **More regions:** lower loss and latency, but more relay fleets to patch, monitor and secure, and egress paid per region.
- **Lower bitrate:** cuts relay cost in proportion, but agents see a softer image; stills fill the gap via a second upload path.
- **TLS on 443 as a fallback:** reaches locked-down networks, but freezes under loss. Keep it last in the candidate order.
- **Capacity at 60% egress:** wastes money most of the day. Autoscale on allocations with a warm floor before known campaigns.

**Where this stops working:** if most relayed users sit behind one corporate proxy that allows only TLS on 443 through deep inspection, relay placement can't fix the freezes. Then an asynchronous check (recorded selfie video plus document upload, reviewed later) wins over live video for that segment.

**Edge cases and exceptions:**

- **Both ends relayed.** If agents work from a locked-down network too, each session crosses the relay twice and costs double. Give agent desks a direct, UDP-friendly path.
- **Low-end phones.** When `qualityLimitationReason` reads `cpu`, not `bandwidth`, lower the resolution there, not the frame rate.
- **TURN credentials.** Static credentials leak and turn your relay into a free one for strangers. Issue short-lived credentials per session.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team says stills uploaded separately could be swapped for a fake. How do you keep them trustworthy?
>
> **Quick answer:** Bind each still to the live session: the server issues a one-time nonce, the app uploads the still with the session ID and nonce while the agent watches, and the liveness model compares its face with frames from the stream. Stills outside the session window are rejected.

> 🔗 **Go deeper:** [Q333. Physics floor for Sydney to London live audio](#perf-m07/h-q333-physics-floor-for-sydney-to-london-live-audio) · [Q362. Every gateway deploy triggers a reconnect storm](#perf-m08/h-q362-every-gateway-deploy-triggers-a-reconnect-storm)

### Q373. Three video vendors across twelve live-shopping brands

> **Scenario.** A retail group's 12 brands run live shopping on three different video platforms. Glass-to-glass delay ranges from 8 to 40 seconds, and each vendor charges differently for egress and concurrent viewers. The brand with the slowest stream converts each viewer at a third of the others' rate. The group wants one platform before next season. How do you compare vendors under a realistic peak on delay, start-up time, rebuffering and cost per viewer-hour, and which contract terms protect performance?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** twelve shops in one group sell live on video, using three different suppliers. Some shows reach viewers 8 seconds after the host speaks, others 40 seconds after, and the slowest one sells far less per viewer. The group wants to choose one supplier, so it needs a fair test and a contract that holds the winner to what it promised.

**The everyday analogy:** twelve schools choose one coach company. You don't judge them on an empty Sunday road; you put each company on the Monday 8 am run, count late arrivals and breakdowns, and write lateness penalties into the contract. Where the analogy breaks: coaches don't get cheaper per child as more children ride, but video pricing per viewer-hour can bend sharply at volume tiers, so the peak test must also be a pricing test.

#### Architectural answer

**1. Root cause / core challenge**

Four numbers decide a live-shopping platform, and each needs a precise definition before any vendor sees the test:

- **Glass-to-glass delay:** from the host's camera to the viewer's screen, measured by burning a clock into the video and reading it on real devices.
- **Start-up time:** tap to first frame, p50 and p95.
- **Rebuffering ratio:** stalled seconds divided by watched seconds.
- **Cost per viewer-hour:** all charges (egress, concurrency, transcoding, storage) divided by viewer-hours delivered.

Delay is mostly a **protocol choice**, not vendor quality. Classic HLS with 6-second segments and a three-segment buffer sits around 20 to 40 seconds. Low-latency HLS or DASH typically reaches a few seconds. WebRTC delivery reaches under a second but costs more per viewer, because each viewer holds a stateful session. So the 40-second brand may simply run the vendor's default profile.

Don't assume the one-third conversion is all delay. That brand may also have a weaker catalogue or audience. Prove the link with an A/B test inside one brand: two delay profiles, same show, same offers.

**Worked example (illustrative bitrate):** at 3 Mbps, one viewer-hour is 3 × 3,600 ÷ 8 = 1,350 MB, about 1.35 GB. With 100,000 concurrent viewers for a two-hour show, that is 200,000 viewer-hours and about 270 TB of egress. A vendor that charges for concurrency and another that charges for egress can only be compared on this common unit.

**2. Production architectural fix**

1. **Write the test plan before inviting vendors.** Each vendor runs the same two shows on the same encoder feed, at the group's realistic peak (the biggest show of last season × 1.5, illustrative), from real devices on real networks in each market. Synthetic load generators add volume; real players give the user numbers.
2. **Measure with your own telemetry, not the vendor's.** Instrument the players to send start-up, stalls, bitrate switches and delay. Ask for Common Media Client Data (CTA-5004) support, so the CDN logs carry player state you can join to your own beacons.
3. **Score on a weighted card:** p95 delay at the brand's target profile, p95 start-up, rebuffering ratio, cost per viewer-hour at three volume tiers, and an offer-sync feature (cue points that open an offer when the viewer sees it, not when the host says it).
4. **Treat build as a fourth bidder.** Packaging plus a CDN on your own cloud is viable for a group of this size. Azure Media Services was retired in June 2024, so "build" on Azure means a third-party packager plus Front Door or another CDN. Price the team you'd need, not just the egress.
5. **Contract terms that protect performance:**
   - Delay, start-up and rebuffering **SLOs measured by your player telemetry**, with service credits that bite at peak hours.
   - A committed concurrency ceiling with burst notice, and no throttling below it.
   - Egress and concurrency price bands fixed for the term, with the unit defined as viewer-hour.
   - The right to run load tests and an annual peak rehearsal.
   - Raw log access, data portability and a tested exit: streams must be playable through a second CDN.
6. **Governance.** The group digital platform board decides, with each brand's commercial lead holding a vote on the offer-sync feature. Migrate two brands first, including the slowest one, measure conversion per viewer for a season, then move the rest.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One vendor | Volume pricing, one skill set | Concentration risk; harder exit |
| Low-latency HLS or DASH | A few seconds' delay at CDN cost | More requests per viewer; player support varies |
| WebRTC delivery | Sub-second, good for auctions | Higher cost per viewer-hour; stateful scale |
| Build on own CDN | Control and data | A media team you must staff |

**Where this stops working:** if one brand needs sub-second interaction, such as live auctions where bids race the stream, a single low-latency HLS platform won't serve it. That brand needs WebRTC delivery, and "one platform" becomes one contract with two delivery profiles.

**Edge cases and exceptions:**

- **Vendor-run tests.** A vendor's own load test runs from its cloud to its CDN. Insist on your devices and networks.
- **Low delay hurts weak networks.** A shorter buffer means more stalls on poor mobile links. Measure rebuffering per network type and let the player choose a delay profile.
- **Concurrency billing with long tails.** A show with a huge peak for five minutes can cost more on concurrency pricing than on egress. Model your real viewer curve, not the average.

#### Follow-up question and quick answer

> **Follow-up:** A vendor offers a lower price if you accept their player SDK and drop your own telemetry. Do you take it?
>
> **Quick answer:** No. Without your own measurements the SLOs become the vendor's word. Accept their SDK only if it emits the same events into your pipeline, and keep CMCD logging so you can check their dashboards against yours.

> 🔗 **Go deeper:** [Q107. Three CDNs and fourteen sites with uneven hits](#perf-m03/h-q107-three-cdns-and-fourteen-sites-with-uneven-hits) · [How adaptive bitrate playback actually works](#sd-case-video/h-deep-dive-4-how-adaptive-bitrate-playback-actually-works) · [Q190. Testing the latency-costs-conversion claim](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim)

### Q374. Town-hall video saturates 600 branch links

> **Scenario.** A bank streams its quarterly town hall to 60,000 staff, including 600 branches that each have a 100 Mbps link. When 80 people in one branch each pull a 2 Mbps stream, they need 160 Mbps, so the link is full. For the whole hour, card terminals and teller systems in that branch time out. Security will not allow peer-to-peer traffic without a review. How do you deliver internal video without starving branch payment traffic, whether by local caching, peer-assisted delivery, traffic priority or lower bitrates, and who owns the decision?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** once a quarter, every branch watches the chief executive on video. Each person pulls their own copy over the branch's one internet line, the line fills, and card machines and teller systems stop working for an hour. Customers can't pay, and the bank has scheduled its own outage four times a year.

**The everyday analogy:** a village has one narrow lane. When the festival procession uses it, the milk van and the doctor's car can't get through. You can put one big screen in the square so the procession stays home, shrink the procession, or keep a lane clear for emergency vehicles. Where the analogy breaks: a lane clear for the doctor stays clear even if nobody uses it, but network priority only protects payments if the router actually knows which packets are payments.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic is in the scenario: 80 × 2 Mbps = 160 Mbps against a 100 Mbps link. Once a link is full, the router's queue grows, and every packet waits behind video. Payment terminals send small, latency-sensitive messages with short timeouts, so they fail first, even though they need almost no bandwidth.

Two problems are layered here:

- **Capacity:** unicast video multiplies the same bytes by the number of viewers at a site.
- **Priority:** the branch router treats a card authorisation and a video chunk the same. Even 120% load would be survivable if payments jumped the queue.

Lower bitrate alone doesn't fix it: 80 × 0.8 Mbps = 64 Mbps is still 64% of the link, before teller and back-office traffic.

**How to prove it:** branch router interface utilisation and queue drops during the last town hall, joined with terminal timeout logs by branch and minute. Expect the timeouts to start when utilisation passes about 90%.

**2. Production architectural fix**

1. **Protect payments first, whatever else you choose.** Set a branch QoS standard: classify payment and teller traffic into a priority queue with a guaranteed share, and police streaming video to a ceiling (for example 40 Mbps, illustrative). This is router configuration, owned by network engineering, and it also protects you from the next surprise video.
2. **Cut the bytes into each branch with peer-assisted delivery.** The bank already has the tool if it uses Teams: Microsoft eCDN is enabled by default for Town Halls. Viewers on the same site fetch a few chunks over HTTP and the rest from each other over WebRTC, with HTTP fallback if peering fails. Its FAQ example: a 2 Mbps stream to 1,000 viewers at 90% peer efficiency needs about 200 Mbps instead of 2 Gbps. For one branch of 80, that is about 16 Mbps on the link.
3. **Take the security review seriously and give it facts.** eCDN only peers authenticated tenant users, keeps peering inside a site, and supports subnet mapping (for example, turning peering off for VPN subnets or making Wi-Fi viewers receive-only). It needs UDP 1025 to 65535 inside the LAN, and browser viewers may need mDNS disabled. Security decides on those terms, ideally with a silent test (eCDN's dry run) on ten branches first.
4. **Licensing check.** E3 and E5 organisers can run view-only Town Halls up to 10,000 attendees; 60,000 needs an attendee pack. Check current licensing.
5. **Cheaper behavioural levers:**
   - Group viewing: one screen in each branch meeting room means one stream instead of 80.
   - An audio-only or 0.5 Mbps rendition as the branch default.
   - A recording available the same evening for staff on the counter.
6. **If peering is refused,** a local cache per branch is the fallback. It is reliable but means hardware or a VM in 600 branches to patch and monitor.
7. **Governance.** The infrastructure architecture board owns the "critical traffic protection" standard, with payment operations as a mandatory reviewer. Internal communications owns the event but not the network. Success measures: zero terminal timeouts during events, peer efficiency per branch, and viewers' rebuffering ratio.

**3. Key trade-offs**

| Option | Bytes into the branch (80 viewers) | Cost and risk |
|---|---|---|
| Today | 160 Mbps | Payment outages |
| Lower bitrate only | 64 Mbps | Still fragile |
| eCDN at 90% peering | about 16 Mbps | Security review; LAN UDP ports |
| Branch cache | about 2 to 6 Mbps per rendition set | 600 boxes to run |
| Group viewing | 2 Mbps | Behaviour change; fewer watch live |

**Where this stops working:** branches with a handful of viewers get little from peering, because few peers share chunks (eCDN's own testing notes say two users give at most 50% offload). For small sites, QoS plus a low-bitrate default is the whole answer.

**Edge cases and exceptions:**

- **Branch links over SD-WAN.** If the SD-WAN breaks out video locally but steers payments through a hub, QoS must be set on both paths. Test with a real terminal, not just a ping.
- **Viewers on VPN.** Remote staff on full-tunnel VPN pull video through the head-office link instead. Split-tunnel Teams media or turn peering off for VPN subnets.
- **Over-prioritising.** If every team asks to be "critical", the priority queue fills. Cap its share and admit traffic classes by standard, not by request.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why the bank shouldn't just upgrade all 600 links to 200 Mbps.
>
> **Quick answer:** Because 160 Mbps grows with headcount and bitrate, and next year it's 1080p. Bigger links move the cliff; QoS removes the cliff for payments, and peering removes most of the video bytes. Upgrade only branches whose everyday traffic, not the town hall, needs it.

> 🔗 **Go deeper:** [Q461. Influencer video saturates the group ERP link](#perf-m10/h-q461-influencer-video-saturates-the-group-erp-link)

### Q375. Reopening the app syncs 300 conversations at once

> **Scenario.** A chat app's users belong to about 300 conversations each. When someone reopens the app after a few hours, it asks every conversation for missed messages, so each launch makes 300 requests. The 8 am wave of 9 million launches drives the history service to 95% CPU and pushes time to first screen to 6 seconds. How do you redesign sync around a single change cursor per user, what do you load first, and what does the user see while sync is still running?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every morning, millions of people open the chat app at once. For each of them, the app asks 300 separate chats "anything new?", even though most chats have nothing new. The servers drown in questions, and people stare at a blank screen for 6 seconds.

**The everyday analogy:** back from holiday, you could ring all 300 friends to ask whether they sent you anything. Or you could knock on the neighbour who kept your post and collect one bundle labelled "everything since 3 August". Where the analogy breaks: the neighbour can hold only so much. After a long holiday you get a note saying "too much, here's a summary", and you fetch the rest when you open each letter.

#### Architectural answer

**1. Root cause / core challenge**

The cost is driven by **conversations per user**, not by new messages. Most of the 300 calls return "nothing new", but each still pays authentication, routing, a database read and a response.

| | Per-conversation sync | One cursor per user |
|---|---|---|
| Requests per launch | 300 | 1 to 3 (paged) |
| 9 million launches | 2.7 billion | about 9 to 27 million |
| If the wave peaks at 5,000 launches a second (illustrative) | 1.5 million requests/s | 5,000 to 15,000 requests/s |

Time to first screen is 6 seconds because the client waits for many of those calls before it renders, and the mobile network limits how many run in parallel. The history service at 95% CPU then adds queueing to every call.

**How to prove it:** count requests per launch from client telemetry and split them by "empty" versus "has changes". The empty share will be the large majority.

**2. Production architectural fix**

1. **Give every user a change log with a sequence number.** When anything relevant to the user changes (a new message in one of their conversations, a read receipt, membership, a mute), append a small event to that user's log: conversation ID, new latest sequence, unread delta, and a preview. The client stores the last sequence it saw.
2. **Sync is one call:** "give me events after cursor N", paged (for example 500 events a page, illustrative). The server answers from one partition keyed by user ID. Collapse events per conversation, so a chat with 40 new messages produces one summary entry, not 40.
3. **Large groups don't fan into every log.** For communities using a shared group log, write a "conversation advanced to sequence S" pointer into the user's log only when the user's view changes (throttled), and let the client fetch messages from the group log when it opens the chat.
4. **Load in this order:**
   - The conversation list's top 20 rows: names, previews, unread counts, from the summary page.
   - The latest messages of the chat the user taps, or of the chat a notification opened.
   - Everything else in the background, newest first, with a byte budget on mobile data.
5. **What the user sees:** the cached list from the last session at once (time to first screen comes from local storage, not the network), a quiet "Updating" line at the top, and badges that update as pages arrive. Never block the screen on sync.
6. **Cursor too old?** If the cursor is older than the log's retention (for example 14 days, illustrative), return a snapshot: top conversations with summaries and a fresh cursor. The client rebuilds lazily.
7. **Smooth the wave.** Push notifications prefetch a little sync in the background before the user opens the app, which spreads the 8 am spike.

```mermaid
sequenceDiagram
  participant App
  participant Sync as Sync service
  participant Log as User change log
  App->>App: Render cached list now
  App->>Sync: Changes after cursor 8812
  Sync->>Log: Read user partition from 8812
  Log-->>Sync: Events, collapsed per chat
  Sync-->>App: Page 1 and next cursor 9120
  App->>App: Update rows and badges
  App->>Sync: Messages for opened chat only
```

**3. Key trade-offs**

- **Write amplification moves, not vanishes:** each message now writes one small event per member's log. Collapsing and the large-group pointer keep that bounded.
- **Two sources of truth to reconcile:** the user log and the conversation store. Sequences must be monotonic per user, and the client must tolerate replays (idempotent apply).
- **Storage:** a per-user log with retention costs space, but it replaces billions of reads.
- **Cached-first UI** can show stale previews for a second. Label nothing as "read" until sync confirms it.

**Where this stops working:** for users in thousands of very active conversations (moderators, support agents), even collapsed events per launch become large. Give those accounts a server-side "important conversations" filter and fetch the rest on demand.

**Edge cases and exceptions:**

- **Multiple devices.** Each device keeps its own cursor. A read on the phone must reach the tablet as an event, or unread counts disagree between devices.
- **Event for a conversation the user just left.** Apply membership events before message events in each page, or the client briefly shows a preview from a chat it can no longer open.
- **Clock-based cursors.** A timestamp cursor loses events written with a slightly earlier clock on another server. Use a per-user sequence, not wall-clock time.

#### Follow-up question and quick answer

> **Follow-up:** How do unread counts stay correct if the client misses a page or crashes mid-sync?
>
> **Quick answer:** Make each summary event carry the absolute unread count and latest sequence for that conversation, not a delta. Applying the same page twice is then harmless, and the cursor only advances after the page is stored on the device.

> 🔗 **Go deeper:** [Offline delivery and multi-device sync](#sd-case-chat/h-deep-dive-4-offline-delivery-and-multi-device-sync) · [Q371. Writing each message into 200,000 inboxes](#perf-m08/h-q371-writing-each-message-into-200-000-inboxes)

> **Mini-challenge:** A retail group runs live shopping for eight brands on classic HLS: 6-second segments, a three-segment player buffer, about 28 seconds glass-to-glass. Flash offers unlock on server time, and the slowest viewers keep missing them. A typical show has 150,000 concurrent viewers for 90 minutes at 2.5 Mbps. The digital director proposes moving every brand to WebRTC "so the offers become fair". As the enterprise architect, would you sign it off?

<details><summary>Answer</summary>

Not as written. The proposal pulls one expensive lever to fix two separate problems, delay and fairness.

The bytes barely change. One viewer-hour at 2.5 Mbps is 2.5 × 3,600 ÷ 8 = 1,125 MB. A show is 150,000 × 1.5 = 225,000 viewer-hours, so about 253 TB either way. What changes is who carries them. Low-latency HLS serves cached parts from the CDN, while WebRTC needs a stateful SFU session per viewer and non-cached egress, so 150,000 viewers means a CDN-sized SFU fleet ([Q368](#perf-m08/h-q368-thirty-second-live-delay-kills-audience-q-a)).

Fairness doesn't need sub-second video either. Even at 3 seconds, an offer unlocked on server time still favours the fastest players. Put the offer on the video timeline with a timed metadata cue, then open the purchase window at a common time, or by entry and draw ([Q370](#perf-m08/h-q370-live-shopping-offer-lands-before-viewers-see-it)). Standardise on low-latency HLS at 2 to 5 seconds. Add WebRTC as a second delivery profile only for a brand that runs live auctions ([Q373](#perf-m08/h-q373-three-video-vendors-across-twelve-live-shopping-brands)).

</details>

## Low-latency trading and market-data paths (Q376–Q383)

### Q376. Market data fan-out without multicast in the cloud

> **Scenario.** A trading firm is moving 40 strategy engines to Azure, but its venue feeds arrive on-premises as multicast, and Azure virtual networks do not support multicast. Re-sending 300,000 messages a second by unicast to every engine means 40 copies of each message. That saturates the feed handler's network and adds 300 microseconds of p99 for the last engines in the loop. How do you design the distribution tier, whether through relays, a messaging layer or splitting engines by instrument, and what latency does each option add?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** exchanges broadcast prices once and every listener hears them at the same moment. In the cloud, that broadcast doesn't exist, so one server must send a separate copy to each of 40 trading programs, one after another. The programs at the end of the line hear every price late, and in trading, late means losing money.

**The everyday analogy:** a town crier with news for 40 streets must walk to each one in turn, so the last street hears it long after the first. Put a deputy crier on each of four corners, and the news reaches every street in two short steps. Better still, tell each street only the news it cares about. Where the analogy breaks: a deputy crier costs nothing to wait for, but every relay hop adds microseconds and a new place for a stall.

#### Architectural answer

**1. Root cause / core challenge**

Learn's Virtual Network FAQ is plain: multicast and broadcast are not supported, and GRE and IP-in-IP packets are blocked too, so you can't tunnel multicast through the VNet either. Distribution must happen at the application layer.

The serial loop is the problem:

- **Volume:** 300,000 × 40 = 12 million sends a second. At 100 bytes a message (illustrative), that is 1.2 GB/s, about 9.6 Gbps of egress before headers, on one VM whose egress is capped by its size.
- **Position in the loop:** 300 µs extra for the last engine over 39 earlier sends is about 7.7 µs a send. Engine 1 sees each tick almost at once; engine 40 always last. The unfairness is built in.
- **Microbursts:** at the open, ticks arrive in bursts far above the 300,000 average, so the send loop queues, and p99 grows with queue depth.

**How to prove it:** timestamp each message at feed-handler receive and at each engine's receive (on clocks you trust, see Q381), and plot latency by engine index. A straight slope by index is the serial loop; a step at bursts is queueing.

**2. Production architectural fix**

1. **Cross ExpressRoute once.** Run the feed handler on-premises, normalise and send **one** unicast stream per feed channel over ExpressRoute to a cloud distributor. Never send 40 copies across the circuit.
2. **Split by instrument first: it is the only option that removes work.** Venue feeds are usually already split into channels by instrument range. Each engine subscribes only to the channels and symbols it trades. If an average symbol is needed by 4 engines (illustrative), sends fall from 12 million to 1.2 million a second, with **no added hop**.
3. **Add a one-level relay tree for what remains.** The distributor sends to 4 relays, each serving 10 engines. The worst-case position falls from 40th to about 4th plus 10th, at the cost of one extra VM-to-VM hop (measure it; within one proximity placement group with accelerated networking it is typically tens of microseconds, illustrative).
4. **Batch per packet.** Pack several updates into one datagram per burst. This cuts packets per second, which is usually the real limit, not bytes.
5. **Use a broker only for slower consumers.** A durable messaging layer (Kafka-compatible Event Hubs, for example) adds milliseconds, not microseconds. It suits risk, analytics and replay, not quoting engines.
6. **Place for latency.** Put the distributor, relays and engines in one proximity placement group in one availability zone, with accelerated networking. Learn notes a placement group can't span zones, so build a second, standby stack in another zone.
7. **Guardrail.** Alert on per-engine receive latency spread (p99 of engine 40 minus engine 1) and on distributor egress utilisation.

```mermaid
flowchart LR
  V["Venue multicast"] --> FH["On-prem feed handler"]
  FH --> ER["ExpressRoute: one copy per channel"]
  ER --> D["Cloud distributor"]
  D --> R1["Relay A: symbols A to F"]
  D --> R2["Relay B: symbols G to M"]
  R1 --> E1["Engines that trade A to F"]
  R2 --> E2["Engines that trade G to M"]
```

**3. Key trade-offs**

| Option | Added latency | Cost and risk |
|---|---|---|
| Split by instrument | None; removes sends | Engines needing the whole market still get full fan-out |
| One-level relay tree | One hop, tens of µs (illustrative) | More VMs; each relay is a failure point; needs a standby |
| Packet batching | A few µs of hold time | Slightly later first update in each batch |
| Durable broker | Milliseconds | Replay and decoupling, wrong for quoting |
| Serial unicast (today) | Up to 300 µs at p99 | Egress cap; unfair by position |

**Where this stops working:** if strategies compete on reaction time measured in single-digit microseconds, no cloud fan-out tier beats the venue's own multicast in a co-located rack. Those engines stay co-located, and only the slower strategies move.

**Edge cases and exceptions:**

- **Gap recovery.** Venue feeds use sequence numbers and a retransmission or snapshot channel. Over unicast relays you must keep that per channel, or an engine that drops one packet trades on a book that silently diverged.
- **Relay failover.** If a relay dies, its engines must switch to the standby and resynchronise from a snapshot. Rehearse it at the open, not on a Sunday.
- **Rotating send order.** Rotating which engine gets each message first spreads the delay fairly but raises everyone's p50. Use it only if fairness between internal strategies is a policy goal.

#### Follow-up question and quick answer

> **Follow-up:** Could you run a software multicast overlay inside the VNet to get one-to-many delivery back?
>
> **Quick answer:** Not with GRE or IP-in-IP, which Learn says are blocked. Any overlay must be built on unicast, which is what a relay tree is. You can hide it behind a pub-sub library, but the copies and hops still exist and must be measured.

> 🔗 **Go deeper:** [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills) · [Market data: the prices everyone reads](#fin-trading-anatomy/h-market-data-the-prices-everyone-reads)

### Q377. Slow desktops back up the price server

> **Scenario.** A broker's price server pushes updates for 8,000 instruments to 30,000 client desktops. A few hundred clients on slow networks cannot keep up, and their per-connection send queues grow to hundreds of megabytes. The server's garbage collection then delays prices for everyone, and p99 rises from 5 to 400 ms. Do you conflate updates to the latest price per instrument, disconnect slow clients or give them a lower update rate? What must a client be told when the data it receives has been conflated?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a broker streams live prices to 30,000 traders' screens. A few hundred traders on bad connections can't receive them fast enough, so the server stores up a mountain of unsent prices for them. Managing that mountain slows the server, and now everyone sees prices late, including the traders on perfect connections.

**The everyday analogy:** a harbourmaster chalks the wind forecast on a board every few minutes for the sailing boats. One sailor is out of earshot for an hour. Nobody keeps an hour of old forecasts for him; when he returns he reads the latest one, with the time written next to it. Where the analogy breaks: a sailor doesn't trade on the forecast, but a client might place an order on a price it believes is live, so the time stamp is not a courtesy, it's a control.

#### Architectural answer

**1. Root cause / core challenge**

An unbounded per-connection queue turns a slow reader into **server memory**. A queue of individual updates for a client that can't keep up grows without limit, and in .NET those buffers become long-lived objects that survive into older GC generations. Full collections then pause the whole process, so 29,700 healthy clients pay for a few hundred slow ones. That is why p99 went from 5 to 400 ms for everyone.

The bound is obvious once you look at what the client needs: **the latest price per instrument**, not every price.

**Worked example (illustrative message size):** with 200-byte updates, a conflated client never needs more than 8,000 × 200 B = 1.6 MB of pending state, because each instrument holds one latest value. Today's queues hold hundreds of megabytes. Across 300 slow clients at 300 MB each, that is about 90 GB of churning heap, against under 0.5 GB conflated.

**How to prove it:** per-connection pending bytes and oldest-unsent age, GC pause times from `dotnet-counters`, and fast-client p99 plotted against total pending bytes.

**2. Production architectural fix**

1. **Conflate by design for every client.** Keep one shared "latest price" table per instrument. Each connection holds only a **dirty set** of instrument IDs. When the socket is writable, the writer drains the dirty set and sends the current value of each. A fast client sees every tick; a slow one sees fewer, newer ones, and memory per client is bounded by instruments, not by time.
2. **Tier the slow clients.** If a client stays behind for longer than a few seconds, move it to a timed rate (for example a snapshot of its subscribed instruments every 500 ms, illustrative). If it can't keep up with even that, disconnect it with a reason code and let it reconnect with a smaller watchlist.
3. **Tell the client the truth on every message:**
   - A per-instrument sequence or version, so the client knows updates were skipped.
   - The server's source timestamp, so the screen can show the price's age.
   - A conflated or throttled flag on the stream, shown in the UI (for example a "delayed" badge when age passes 1 second).
4. **Never trust the client's price for an order.** The order path re-checks against the live price with a tolerance, and rejects or requotes if the client's price is too old.
5. **Isolate the hot path from GC.** Use pooled buffers, keep per-connection objects small, and consider a separate process per group of connections so one group's pressure can't pause another's.
6. **Guardrail.** Alert on the count of clients in the throttled tier and on any connection whose pending bytes exceed the conflation bound, which would mean a bug.

```csharp
// shape only - check the current docs
sealed class ConflatingWriter
{
    readonly HashSet<int> _dirty = new();
    readonly object _gate = new();
    public void MarkDirty(int instrumentId)
    { lock (_gate) _dirty.Add(instrumentId); }
    public int[] Drain()
    { lock (_gate) { var a = _dirty.ToArray(); _dirty.Clear(); return a; } }
}
// Writer loop: when the socket is writable, Drain(), then
// send latest[id] with its sequence and source timestamp.
```

A `Channel` with `BoundedChannelFullMode.DropOldest` bounds memory too, but it drops by age across all instruments, so a quiet instrument's only update can vanish. A per-instrument dirty set never loses the latest value.

**3. Key trade-offs**

- **Conflation:** bounded memory and fair latency, but slow clients lose intermediate ticks. Wrong for clients that need every trade print, such as audit or tick-database feeds; give those a separate, durable stream.
- **Throttled tier:** predictable cost, but a worse experience for some traders. Make the tier visible to them.
- **Disconnection:** protects the server, but a trader may lose prices at a busy moment. Always send a reason and a reconnect hint.

**Where this stops working:** if most clients, not a few hundred, can't keep up at the open, conflation hides a capacity problem. Then you reduce the update rate at source, or move to regional edge servers nearer the clients.

**Edge cases and exceptions:**

- **Derived values.** A spread or index computed on the client from two conflated prices can mix a fresh price with a stale one. Send derived values from the server, with their own timestamp.
- **Corporate proxies that buffer.** Some proxies hold WebSocket frames, so the server sees a fast reader that is really a full proxy buffer. Track application-level acknowledgements, not just socket writes.
- **Reconnect storms.** Disconnecting 300 slow clients at once brings them back at once. Jitter the reconnect hint.

#### Follow-up question and quick answer

> **Follow-up:** A regulator asks whether conflated clients were shown a misleading price. What evidence do you keep?
>
> **Quick answer:** Log, per session, when the client moved between tiers, the conflation flag sent, and for every order the client's quoted price, its age and the live price at the check. That shows the client was told the price's age and that orders were validated against live data.

> 🔗 **Go deeper:** [Market data: the prices everyone reads](#fin-trading-anatomy/h-market-data-the-prices-everyone-reads) · [Q227. G1 pauses break a market-making quote budget](#perf-m05/h-q227-g1-pauses-break-a-market-making-quote-budget)

### Q378. Pre-trade risk service eats the order budget

> **Scenario.** An electronic broker's order gateway calls a separate risk microservice over the network for every order, to check limits and fat-finger rules. At p99 the call takes 180 microseconds of a 250-microsecond internal budget, and at the market open 60,000 orders a second queue behind it. Do you embed the risk checks as an in-process library that holds limits locally, keep a central service that hands out pre-allocated limit slices, or partition by client? How do you keep the kill switch effective in each case?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before an order goes to the exchange, the broker must check it isn't too big or beyond the client's limits. Today every order waits for a phone call to a separate risk service, and that call uses most of the time allowed. At the opening bell, orders queue for the phone.

**The everyday analogy:** a market stall where the assistant must run to the owner's office for approval of every sale. Give each assistant a float to sell against, topped up by the office, and sales stop waiting. The owner keeps a whistle: one blast and every stall stops selling at once. Where the analogy breaks: a whistle is heard instantly; a kill message to many gateways takes time to arrive, so you must bound and test that time.

#### Architectural answer

**1. Root cause / core challenge**

Two effects stack:

- **Fixed cost:** a network round trip plus serialisation is tens of microseconds even in a good data centre. The check itself (compare quantity, price band, remaining credit) is well under a microsecond in memory.
- **Queueing:** by Little's law, 60,000 orders a second × 180 µs = 10.8 calls in flight on average. If the gateway makes the call on fewer than 11 concurrent paths, or the risk service serialises on a shared limit, orders queue, and queueing is what turns 180 µs into a blown budget at the open.

The design problem is **shared state**: a client's credit limit must be consumed exactly once across every gateway. That is why the check became a central service.

The rules: in the US, SEC Rule 15c3-5 requires pre-trade controls under the broker's **direct and exclusive control**. Under MiFID II, RTS 6 Article 12 requires a kill functionality that, per ESMA's Q&A, can immediately pull any or all outstanding orders from any or all venues. An in-process library the broker owns is still the broker's control; the kill switch is the harder part.

**How to prove it:** spans around the risk call split into network, queue and check time, and a histogram of in-flight calls at the open.

**2. Production architectural fix**

1. **Embed the stateless checks now.** Fat-finger rules, price bands, symbol restrictions and maximum order size need no shared state. Run them in-process in the gateway as a versioned library, with rules pushed from the central service. That removes the call for the checks that need no coordination.
2. **Allocate shared limits as slices.** The central risk service owns each client's credit and hands each gateway a **slice** (for example 10% of remaining credit, illustrative). The gateway decrements locally in nanoseconds and asks for more when the slice falls below a threshold, off the order path. Fills and cancels flow back to the centre.
3. **Partition where clients allow.** Route each client to a home gateway that owns the whole limit. Simplest and exact, but a hot client can saturate its gateway, and failover must move the limit with it.
4. **Make the kill switch fail-closed in every design:**
   - A separate control channel from the risk service to every gateway, not shared with order flow.
   - Each gateway holds a **lease**: if it hears no heartbeat from the risk controller for, say, 50 ms (illustrative), it stops accepting new orders.
   - Kill means: set slices to zero, reject new orders, send mass-cancel to venues, and confirm.
   - Measure kill-to-last-accepted-order and kill-to-all-resting-cancelled in a drill each month.
5. **Guardrail.** A release gate rejects any gateway build whose in-process checks differ from the central rule version, and the risk service reports slice utilisation per client.

**3. Key trade-offs**

| Option | Order-path cost | Kill switch | Risk |
|---|---|---|---|
| Central call (today) | 180 µs at p99 | One place | Queueing at the open |
| In-process stateless checks | Sub-microsecond | Rules pushed; version drift | Rule rollout discipline |
| Limit slices | Sub-microsecond, local | Zero the slices plus lease | Credit stranded in idle slices |
| Partition by client | Sub-microsecond | Per-gateway | Hot clients; failover moves limits |

**Where this stops working:** slices fail for limits that must be exact across the whole firm in real time, such as a tiny remaining credit spread over many gateways. When remaining credit is below the sum of slices, fall back to central checks for that client only.

**Edge cases and exceptions:**

- **Stranded credit.** A client with a slice on each of 10 gateways may be rejected on one while credit idles on others. Rebalance slices on rejection, not on a timer.
- **Lease and clock pauses.** A gateway paused by GC or host maintenance may wake with an expired lease it hasn't noticed. Check the lease against a monotonic clock before every order, not on a timer.
- **Cancel-on-disconnect.** Venue cancel-on-disconnect only removes orders sent on that session. Orders on other sessions still need explicit mass-cancel.

#### Follow-up question and quick answer

> **Follow-up:** Compliance asks how you know every gateway ran the same fat-finger rules at 09:30:00.
>
> **Quick answer:** Each order carries the rule-set version that approved it, and each gateway reports its loaded version on every heartbeat. The risk service refuses to renew the lease of a gateway on the wrong version, so a mismatch stops trading rather than trading on old rules.

> 🔗 **Go deeper:** [Kill switch and market-access controls](#fin-interview-tier3/h-q54-design-apexwealth-s-kill-switch-and-market-access-controls-last-quarter-someone-typed-1-000-000-shares-instead-of-1-000) · [Determinism: why one thread beats many](#fin-matching-engine/h-determinism-why-one-thread-beats-many)

### Q379. Kernel network stack is half of tick-to-trade

> **Scenario.** On cloud virtual machines with accelerated networking, a market maker's tick-to-trade latency is 60 microseconds at the median and 400 at p99.9. Profiling shows that about half of the median is spent in the operating system's network stack, and most of the tail comes from interrupts and context switches. The team is considering kernel bypass, CPU isolation and busy polling. What do you expect each to buy, what does each cost in CPU and operations, and when do you stop and keep the workload in a co-located data centre?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a trading program sees a price and responds in 60 millionths of a second on a typical tick, but one tick in a thousand takes 400. Half the typical time goes to the operating system passing packets around, and the slow ticks come from the program being interrupted. The team has three tools to make it faster, each with a price.

**The everyday analogy:** a hotel concierge waits in the back office until the door bell rings, then walks out. A doorman who stands at the door all day reacts instantly, but you pay for a whole person to stand there. A private entrance straight to the guest's room is faster still, but now you run your own security on it. Where the analogy breaks: in a hotel you own the building; in the cloud, the landlord can still pause the whole building for maintenance, whatever your doorman does.

#### Architectural answer

**1. Root cause / core challenge**

Split the budget first:

- **Median 60 µs, about 30 µs in the kernel network stack:** interrupt, softirq, socket buffers, the copy into user space and the wake-up of the waiting thread.
- **p99.9 400 µs:** the thread was descheduled, an interrupt landed on its core, or a timer tick or another process took the CPU. These are **scheduling** problems, not protocol problems.

What each tool targets:

| Tool | Targets | Expected effect (illustrative, measure) |
|---|---|---|
| CPU isolation and IRQ affinity | Tail | Removes most context-switch and interrupt spikes on trading cores |
| Busy polling (`SO_BUSY_POLL`) | Wake-up cost and tail | Removes the sleep and wake-up; keeps the kernel stack |
| Kernel bypass (DPDK) | Median | Removes most of the 30 µs kernel path |

Learn's DPDK page says it bypasses the VM's kernel network stack using poll-mode drivers, and needs accelerated networking. The kernel docs say busy polling trades CPU cycles for lower latency and can hold a core at 100%.

**How to prove it:** per-stage timestamps (NIC receive, user receive, decision, send) in an HDR histogram, plus `perf sched` or ftrace for context switches on the trading cores during the slowest ticks.

**2. Production architectural fix**

1. **Isolate first: cheapest, and it targets the tail.** Reserve cores for the trading threads (`isolcpus`, `nohz_full`), pin threads to them, move interrupts and housekeeping to other cores (IRQ affinity), and keep the NIC queues on the same NUMA node. This often cuts the p99.9 sharply with no code change.
2. **Add busy polling on the market-data and order sockets.** Enable it per socket rather than system-wide; the kernel docs warn the global setting affects every epoll application. Cost: one core spinning per polled socket group.
3. **Kernel bypass only if the median still matters.** DPDK with the NetVSC poll-mode driver (Learn's recommended master PMD on Azure) removes the kernel path but means you own a user-space network stack, hugepages, and tooling: `tcpdump` and normal socket metrics no longer see the traffic. Learn also notes the VF can be revoked while the host is serviced, so traffic falls back to the slower synthetic path.
4. **Place it well.** Use a proximity placement group with accelerated networking for the feed handler, strategy and order gateway.
5. **Know the cloud's floor.** Learn's time-sync page says memory-preserving maintenance can pause a VM for up to 30 seconds. No tuning inside the guest removes that. Your p99.99 includes the landlord.
6. **Decide when to stop.** Light in fibre travels about 5 µs per kilometre one way. If the nearest Azure region is 50 km from the venue's matching engine (illustrative), the round trip alone is about 500 µs, more than eight times today's median. A market maker competing on venue latency loses that race in the cloud whatever the stack does. Keep it co-located; move only strategies whose edge is not raw speed.

**3. Key trade-offs**

- **Isolation:** costs reserved cores that sit idle between ticks, and a larger VM. Low operational risk.
- **Busy polling:** costs a full core per polled group and more power, but keeps standard tooling.
- **DPDK:** buys the most median, at the highest cost in engineering and operations; your team now owns a network stack.
- **All three together** on a 16-core VM can leave fewer than half the cores for actual strategy work.

**Where this stops working:** once tick-to-trade inside the VM is a small fraction of the round trip to the venue, further tuning buys nothing; the network distance dominates. That is the point to stop and keep the latency-critical strategy in a co-located rack with hardware timestamping.

**Edge cases and exceptions:**

- **Hyperthreads.** An isolated core's sibling hyperthread shares execution units. If another process runs on the sibling, the tail returns. Isolate whole physical cores where the VM exposes them.
- **Noisy logging.** Synchronous logging on the trading thread reintroduces system calls. Log to a lock-free ring buffer drained by a housekeeping core.
- **Tuning drift.** A new VM image or kernel update can silently reset IRQ affinity. Check the tuning at start-up and refuse to trade if it's wrong.

#### Follow-up question and quick answer

> **Follow-up:** The team proposes running the strategy on bigger VMs instead. Will it help?
>
> **Quick answer:** Only if the bigger size brings more isolated cores or more network bandwidth that you're short of. Size doesn't remove the kernel path, interrupts or host maintenance pauses, so measure the tail on the new size before paying for it.

> 🔗 **Go deeper:** [Q227. G1 pauses break a market-making quote budget](#perf-m05/h-q227-g1-pauses-break-a-market-making-quote-budget) · [Cloud or colocation next to the exchanges](#fin-interview-tier3/h-q56-should-apexwealth-s-trading-platform-run-in-the-cloud-or-in-colocation-next-to-the-exchanges)

### Q380. Which trading systems belong in co-location

> **Scenario.** An investment bank runs 40 trading applications across two co-located data centres, and their leases end in three years. Engineering wants to move everything to Azure, while the trading desks insist that every system is latency-critical. Measured order-path latency ranges from 20 microseconds for market making to 900 milliseconds for client-portal orders. How do you sort the applications into latency tiers with evidence, decide which stay co-located near the venues, and build the cost case for each tier?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank keeps 40 trading systems in rented server rooms next to the exchanges, and the leases run out in three years. Engineers want everything in the cloud; traders say every system needs to be next to the exchange. The measured speeds differ by a factor of 45,000, so they can't all be right.

**The everyday analogy:** an airport fire service must reach the runway within a few minutes, so its station sits beside the runway. The fire brigade's payroll office doesn't need a runway view; it can sit in the city. Ask each department for evidence of what a minute's delay costs, and only the truly time-critical ones stay at the runway. Where the analogy breaks: fire response time is set by regulation, while most trading latency needs are set by competition, and those change as rivals get faster or slower.

#### Architectural answer

**1. Root cause / core challenge**

"Latency-critical" is a claim about **money lost per unit of delay**, and nobody has measured it. The order-path figures show four very different worlds:

| Tier | Order path | Typical systems | Natural home |
|---|---|---|---|
| T0 | under 100 µs | Market making, latency arbitrage | Co-location beside the venue |
| T1 | 100 µs to 10 ms | Algo execution, smart order routing, client DMA | Co-location or a nearby facility; test cloud |
| T2 | 10 to 100 ms | OMS, pre-trade compliance, RFQ | Azure region near the venues, ExpressRoute |
| T3 | over 100 ms | Client portal (900 ms), post-trade, reporting | Azure |

The thresholds are illustrative; the evidence decides where each app falls. A useful physical anchor: light in fibre covers about 1 km in 5 µs. A system whose whole path is 20 µs can't afford even a few kilometres; a 900 ms portal won't notice 50 km.

**2. Production architectural fix**

1. **Measure the true path for all 40,** on trusted clocks (see Q381): order arrival to venue acknowledgement, p50 and p99.9.
2. **Measure sensitivity, not just speed.** For each T0 to T2 candidate, run a **latency-injection experiment**: add a fixed delay (for example 100 µs, then 1 ms, illustrative) to a small share of flow and compare fill rate, slippage and adverse selection with the control. If a 1 ms delay changes nothing measurable, the app isn't latency-critical, whatever the desk believes.
3. **Ask each desk for the revenue at risk,** with the experiment as evidence. Apps with measurable loss stay co-located; apps without move.
4. **Build the cost case per tier, as a unit cost:**
   - Co-location: racks, power, cross-connects, venue market-data lines, hardware refresh and the staff to run them, divided by orders or by revenue.
   - Azure: compute, ExpressRoute, egress and the re-engineering, divided the same way.
   - Add the cost of a slower path from the experiment, so a move that loses fills shows its true price.
5. **Shrink the co-location footprint, don't close it.** Renegotiate for the T0 and T1 apps only, typically a handful of racks instead of two halls. Connect them to Azure over ExpressRoute for everything else.
6. **Regulatory work runs in parallel.** Cloud outsourcing of trading systems needs notifications and exit plans under the bank's regulators' outsourcing and ICT third-party rules, and clock-sync obligations follow each system wherever it runs.
7. **Governance and rollout.** A latency tiering board (CTO, head of electronic trading, CRO and the head of architecture) owns the tier register; each app's tier needs evidence and is reviewed yearly. Move T3 first (low risk, proves the platform), then T2, and leave T1 decisions for year two, when the experiments have run through a volatile period.

**3. Key trade-offs**

- **Evidence takes time:** latency-injection tests must run through busy and quiet markets, and they cost a little real P&L. That cost is small next to a wrong three-year decision.
- **Splitting estates:** co-location plus cloud means two operating models, two security models and a link between them that becomes critical.
- **Moving T2 apps** into the cloud adds a hop to the co-located T0 and T1 systems that call them. Keep their synchronous dependencies in the same tier.
- **Leaving room to grow:** a smaller lease is cheaper but harder to expand if a new strategy needs space.

**Where this stops working:** if the business plans to grow T0 strategies sharply, shrinking co-location locks it into a footprint it will outgrow. Then sign for the expected T0 growth and move only T2 and T3.

**Edge cases and exceptions:**

- **Hidden synchronous calls.** A "T3" reference-data service called on every order is really T1. Classify by the most critical caller, found from traces, not by the owner's description.
- **Market-data dependence.** An app may tolerate slow orders but need full-rate market data, which is costly to bring into the cloud. Price the data feed into its tier.
- **Venue moves.** Venues sometimes relocate matching engines. Tie the lease to a review when a primary venue moves.

#### Follow-up question and quick answer

> **Follow-up:** A desk head refuses the latency-injection test on their flow. What now?
>
> **Quick answer:** Offer it on a tiny, capped share of flow with a stop-loss, or replay historical orders through a simulator with added delay. If they still refuse, the app stays in its current tier but bears the full co-location cost per order in the desk's P&L, which usually changes the conversation.

> 🔗 **Go deeper:** [Cloud or colocation next to the exchanges](#fin-interview-tier3/h-q56-should-apexwealth-s-trading-platform-run-in-the-cloud-or-in-colocation-next-to-the-exchanges) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q381. Clock drift makes hop latencies negative

> **Scenario.** A brokerage's order path crosses on-premises gateways, an ExpressRoute link and services on Azure. Its latency dashboards subtract timestamps taken on different hosts, and because those clocks drift apart by up to 2 milliseconds, some hops show negative latency and the reported p99 swings from day to day. Regulators also expect accurate timestamps on orders. How do you set a clock-synchronisation standard across the hybrid estate and measure one-way latency you can trust? Which systems need microsecond accuracy?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the firm measures how long each step of an order takes by comparing clocks on different computers, and those clocks disagree by up to 2 thousandths of a second. Some steps look as if they finished before they started. The dashboards can't be trusted, and regulators expect order timestamps to be accurate.

**The everyday analogy:** a relay race timed by a different official at each baton change, each with a stopwatch nobody synchronised. One leg shows a runner finishing before starting. The fix is a starting gun everyone's watch is set by, and a rule that a leg's time counts only if both watches are known to agree. Where the analogy breaks: stopwatches drift slowly and steadily, while computer clocks can jump when a sync service corrects them, which creates negative times in an instant.

#### Architectural answer

**1. Root cause / core challenge**

A cross-host latency is `t_receive(host B) - t_send(host A)`. Its error is **the two clocks' offsets combined**. With offsets up to 2 ms, any hop shorter than about 2 ms can come out negative.

**Worked example:** a true hop of 0.8 ms; host B's clock runs 1.5 ms behind host A's. Measured: 0.8 - 1.5 = -0.7 ms. Tomorrow B is 0.5 ms ahead: measured 1.3 ms. The p99 "swings" are clock movement, not service behaviour.

The regulatory side has numbers:

- **EU MiFID II, RTS 25 (Delegated Regulation 2017/574):** members using high-frequency algorithmic trading need clocks within **100 µs of UTC** with **1 µs** granularity; other algorithmic and general trading activity 1 ms; voice trading and request-for-quote needing human intervention 1 second.
- **US, FINRA Rule 6820 (CAT):** business clocks within **50 ms** of NIST time; clocks used only for manual order events within 1 second.

On Azure, hosts sync to Microsoft Stratum 1 devices with GPS antennas, and Linux VMs expose the host's clock as a PTP hardware clock (`/dev/ptp_hyperv`) that chrony can use. Learn publishes no accuracy figure, so you must **measure and evidence** your own offset. Learn also notes memory-preserving maintenance can pause a VM for up to 30 seconds, after which the clock is corrected.

**2. Production architectural fix**

1. **Set a tiered time standard,** owned by enterprise architecture and compliance:
   - **Tier A (µs):** venue-facing gateways for high-frequency activity. On-premises PTP from a GPS-disciplined grandmaster, NICs with hardware timestamping. Target well inside 100 µs.
   - **Tier B (sub-ms):** algorithmic order handling, including Azure services. chrony against `/dev/ptp_hyperv`, offset monitored continuously.
   - **Tier C (ms to s):** portals, back office, manual events. Standard NTP or host time.
2. **Record clock quality with every timestamp.** Each service reports chrony's current offset and dispersion as an error bound, so every span carries "time ± bound".
3. **Measure one-way latency only when it's meaningful:**
   - Within one host, use the monotonic clock for durations; never subtract wall-clock times.
   - Across hosts, report latency with an error bar of both bounds added. If the bar is wider than the hop, show the hop as "unmeasurable at this tier".
   - For the ExpressRoute hop, use round-trip time divided by two, assuming symmetry, and label it as such, or use a network tap that timestamps both directions on one clock.
4. **Flag clock events.** Steps by chrony and VM pauses go into the trace store; spans that straddle one are excluded from percentiles.
5. **Evidence for regulators.** Keep offset logs per host, traceability of each tier to UTC, and alerts when a host exceeds its tier's bound. An order stamped by a host out of tolerance is flagged in the record.

```bash
# chrony.conf on Azure Linux VMs (from Learn)
refclock PHC /dev/ptp_hyperv poll 3 dpoll -2 offset 0 stratum 2
makestep 1.0 -1
```

**3. Key trade-offs**

- **Hardware PTP on-premises:** grandmasters, GPS antennas and compatible switches cost money and specialist skills, so keep Tier A small.
- **Azure host time:** simple and good, but without a published accuracy you carry the measurement burden. If a Tier A system must run in Azure, prove its offset first.
- **Error bars on dashboards** look less tidy and some hops become "unmeasurable", but they stop people tuning the wrong service.
- **Excluding spans** near clock steps loses data; keep the raw spans for audit.

**Where this stops working:** if a strategy's hop latencies are a few microseconds, no software clock sync on a VM will measure them. Then measure inside one host, or with a single capture device that sees both sides of the hop.

**Edge cases and exceptions:**

- **Leap seconds and smearing.** If one source smears a leap second and another steps it, clocks disagree by up to a second for hours. Choose one policy for the whole estate.
- **Two PTP devices on a VM.** With accelerated networking, the NIC driver can create a second `/dev/ptp` device. Use the `/dev/ptp_hyperv` symlink, as Learn advises, or chrony may follow the wrong clock.
- **Timestamp source.** An app that stamps orders when it builds the message, not when it sends it, under-reports queueing. Stamp at the socket send.

#### Follow-up question and quick answer

> **Follow-up:** Can you report true one-way latency over ExpressRoute at all?
>
> **Quick answer:** Only to within the two ends' combined clock error. With PTP on-premises and a well-measured Azure host clock that may be tight enough for millisecond hops; otherwise report round trip over two, labelled as an estimate, and alert on changes in round trip, which need no clock agreement.

> 🔗 **Go deeper:** [Clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) · [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills)

### Q382. Copy trading fans one order out to 400,000

> **Scenario.** A social trading app lets users copy popular traders automatically. When a star trader with 400,000 copiers buys a stock, the app places 400,000 separate orders through its broker connection, which accepts 5,000 orders a second. The last copiers are filled 80 seconds later at worse prices, and they complain of unfair execution. Do you combine the copies into block orders and allocate the fills afterwards? How do you keep allocation fair and auditable while staying within the broker's limits?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when a famous trader buys a share, the app buys the same share for 400,000 followers, one order at a time. The broker accepts only 5,000 orders a second, so the last followers buy more than a minute later, usually at a higher price. They feel cheated, and they're right that the order of the queue decided their price.

**The everyday analogy:** a tour guide with 400 people at a museum queues at the ticket window and buys tickets one at a time, so the last group enters near closing. A group ticket, bought once and handed out, lets everyone in together at the same price. Where the analogy breaks: museum tickets don't get dearer as you buy more, but a very large share order can push the price up, so the block must be executed carefully.

#### Architectural answer

**1. Root cause / core challenge**

The arithmetic is in the scenario: 400,000 ÷ 5,000 = **80 seconds** to submit. In a moving market, copier number 400,000 pays the price 80 seconds later, and in a stock the star's followers are all buying, that price is usually worse. The unfairness is structural: position in a queue decides price.

A block order changes the problem from "who goes first" to "how do we share one execution". With one parent order, every copier receives the **same average price** for the same fill, so fairness comes from the design.

Two new problems appear:

- **Market impact:** 400,000 copies × 5 shares (illustrative) is a 2-million-share order. Sent at once, it moves the price. It must be worked by an execution algorithm over time.
- **Rules:** under MiFID II's delegated rules (Article 68 of Regulation 2017/565), a firm may aggregate client orders only on conditions that include an established order allocation policy, and partial fills must be allocated under that policy. Check the rules for each jurisdiction you serve.

**2. Production architectural fix**

1. **Build the block from eligible copiers only.** When the star's order arrives, snapshot each copier's copy settings, available cash, limits and suitability, and drop any who fail, before aggregation. Each copier's intended quantity is fixed at that moment.
2. **Send one parent order per instrument and side,** or a few if the broker caps order size. Let the broker's algorithm (for example volume-weighted or percentage-of-volume) work it. The broker limit of 5,000 orders a second no longer matters: it's one order.
3. **Allocate fills pro rata by intended quantity, at the average price.** Use fractional shares if the broker supports them. Otherwise round down and hand out the leftover whole shares by a deterministic, logged rule (for example largest remainder, ties broken by a seeded random order).
4. **Treat partial fills by policy.** If only 60% fills before the time limit, every copier gets 60% of their quantity, never "first come, first filled".
5. **Handle the star's own order.** The star's trade must not execute ahead of the block on information the followers' orders reveal. Either include it in the same block or execute it first under a disclosed rule.
6. **Make it auditable.** Store an allocation record per block: copier snapshot, eligibility results, fills, average price, rounding rule, algorithm version and a hash, so any copier's allocation can be recomputed.
7. **Guardrail.** Alert when a block's execution time or slippage against the arrival price exceeds a threshold, and report allocation results per copier on their statement.

```mermaid
flowchart LR
  S["Star trader order"] --> E["Eligibility snapshot per copier"]
  E --> B["One block order per stock and side"]
  B --> BR["Broker execution algorithm"]
  BR --> F["Fills at average price"]
  F --> A["Pro rata allocation, logged"]
  A --> C["Copier accounts and statements"]
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Block plus allocation | Same price for all; one order | Allocation engine; regulatory policy and disclosure |
| Worked by algorithm | Less market impact | Fills take minutes; star and copiers may differ in price |
| Fractional shares | Exact pro rata | Broker support; more booking records |
| Separate orders (today) | Simple | 80-second queue decides price |

**Where this stops working:** if a copier sets a personal limit price or stop that differs from the star's, they can't share one block. Group copiers with identical instructions into blocks, and send the custom ones as separate orders within a rate budget.

**Edge cases and exceptions:**

- **Copier cancels mid-execution.** A copier who stops copying while the block is working still owns their share of fills so far. Define this in the terms and the allocation code.
- **Corporate action or halt.** If the stock halts mid-block, unfilled quantity is cancelled for everyone pro rata. Never re-route only some copiers.
- **Star sells soon after buying.** A sell block may arrive while the buy block is still working. Net them by policy, or sequence them, but never let copiers end up short.

#### Follow-up question and quick answer

> **Follow-up:** A copier claims the block gave them a worse price than they'd have got alone. How do you answer?
>
> **Quick answer:** Show the allocation record: their intended quantity, the block's average price and the arrival price when the star traded. Then show the alternative: at position N in an 80-second queue, the price at that moment. Publish both measures monthly across all copiers, so fairness is shown with data, not asserted.

> 🔗 **Go deeper:** [OMS, EMS, SOR, brokers and venues](#fin-trading-anatomy/h-oms-ems-sor-brokers-and-venues) · [Q1. Celebrity go-live melts one follower partition](#perf-m01/h-q1-celebrity-go-live-melts-one-follower-partition)

### Q383. Ad auctions add 120 ms to product listings

> **Scenario.** A retail group runs its own retail media network across 18 brand sites. On every search and category page, it holds a real-time auction for sponsored slots among bidders for up to 25 advertisers. The page waits for the auction, which adds 120 ms at p50 and 450 ms at p99 to listings, and conversion falls on the slowest pages. Ad revenue is now a significant source of profit. How do you set the auction timeout and render pages without waiting for ads, and how do you weigh ad revenue against lost sales?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group's shops now earn real money from showing sponsored products. To choose which ones to show, every search page runs a quick auction, and the page waits for it. Shoppers wait longer, some leave, and the group may be losing more in sales than it earns from ads.

**The everyday analogy:** a newsagent won't open the shutters until the poster company's man has pasted today's adverts in the window. On a slow morning he arrives on time; on a busy one, customers walk off to the next shop. Open the shutters on time and let him paste the posters while customers browse. Where the analogy breaks: a late poster still earns its fee, but a sponsored slot filled after the shopper has scrolled past earns little, so "late" must still mean "soon".

#### Architectural answer

**1. Root cause / core challenge**

The auction is a **fan-out with a straggler**: the slowest of up to 25 bidders decides when it ends, so the p99 (450 ms) belongs to whichever bidder was slow that time. And the page renders only after it, so the auction sits on the critical path of every listing.

A retail media auction is usually mostly first-party: advertisers' campaigns, budgets and bids for sponsored products live in the retailer's own systems. If "bidders" are internal services calling out to remote advertiser systems for every page, the design pays network latency for decisions that could be made from data already held.

**Worked example (illustrative figures):** suppose a listing page earns 4 units of ad revenue per 1,000 views and the site converts 3% of listing views into orders worth 2 units of margin each, 60 units per 1,000 views. If the 120 ms costs 2% of conversions (measure this with your own test), that is 1.2 units of margin lost per 1,000 views, so ads still win by 2.8. At p99, if 450 ms costs 8%, the loss is 4.8 and those pages lose money. The answer depends on your measured curve, not on a rule of thumb.

**2. Production architectural fix**

1. **Take the auction off the critical path.** Render organic listings server-side straight away, with sponsored slots reserved at fixed size so nothing jumps. Run the auction in parallel and stream or hydrate the slots when ready.
2. **Set a hard timeout with a budget.** Give the auction a deadline (for example 80 ms server-side, illustrative), pass it to external bidders as OpenRTB's `tmax` ("maximum time in milliseconds the exchange allows for bids to be received"), and close the auction at the deadline with whichever bids arrived. Late bidders lose that impression.
3. **Move bidding in-process where you can.** Pre-load campaigns, budgets, targeting and bids into an in-memory index per site, refreshed every few seconds. An in-process auction over 25 campaigns takes milliseconds. Keep external calls only for partners who truly bid in real time.
4. **Hold bidders to an SLO.** Publish per-bidder timeout rates and p99. Bidders that time out often are throttled to a share of requests, which is a contract term, not a favour.
5. **Fill on a fallback.** If the auction misses the deadline, show a house promotion or the best cached bid for that category, rather than an empty slot.
6. **Weigh revenue against sales with an experiment.** Run a holdout: a small share of traffic with no sponsored slots, and arms with different deadlines. Measure ad revenue and margin from orders per 1,000 views per arm. The CFO, the retail media director and the head of e-commerce agree the decision rule in advance: the deadline that maximises total contribution per view.
7. **Group standard across 18 sites.** The architecture board publishes a "third-party and ad content never blocks first render" standard, measured by real-user Largest Contentful Paint and by ad latency per site. Roll out to the three largest sites first, then the rest.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Async slots after render | Listings at full speed | Some impressions seen later; viewability may fall |
| Hard deadline | Bounded p99 | Some revenue lost from slow bidders |
| In-process auction | Milliseconds, no fan-out | Campaign data sync; less real-time bid freedom for partners |
| Holdout experiment | Real answer | A small share of ad revenue forgone during the test |

**Where this stops working:** if most ad revenue comes from external programmatic demand that must bid in real time, an in-process auction can't replace it. Then the deadline and async rendering are the only levers, and the deadline becomes a commercial negotiation.

**Edge cases and exceptions:**

- **Sponsored results inside organic ranking.** If sponsored products are blended into the results grid, not in separate slots, rendering without them reorders the grid when ads arrive. Blend server-side within the deadline, or keep sponsored positions fixed.
- **Caching bids.** A cached bid may spend from a campaign whose budget ran out a second ago. Check the budget at serve time, not at cache time.
- **Bots.** Crawlers trigger auctions and inflate costs. Skip the auction for known bots and serve them organic listings only.

#### Follow-up question and quick answer

> **Follow-up:** The retail media team says a shorter deadline will cut their revenue by 10%. How do you settle it?
>
> **Quick answer:** With the holdout experiment's numbers, not opinions: total contribution per 1,000 views for each deadline. If the shorter deadline loses 10% of ad revenue but gains more in order margin, it wins, and the retail media team's target is restated as contribution, not ad revenue alone.

> 🔗 **Go deeper:** [Q190. Testing the latency-costs-conversion claim](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim) · [Q478. Tax-calculation vendor slows every checkout to 30 seconds](#perf-m10/h-q478-tax-calculation-vendor-slows-every-checkout-to-30-seconds)

> **Mini-challenge:** At the open, a broker's order gateway sends 80,000 orders a second to a central pre-trade risk service. Each call takes 150 µs, and the gateway uses a pool of 8 connections, each carrying one call at a time. A dashboard built from timestamps on the two hosts, whose clocks can be up to 1 ms apart, shows the risk hop swinging between minus 0.3 ms and 1.7 ms. The team wants to double the risk service's CPU. What's really wrong?

<details><summary>Answer</summary>

Little's law first: 80,000 × 0.000150 s = 12 calls in flight on average, but the pool holds only 8. Its ceiling is 8 ÷ 0.000150 s, about 53,300 calls a second. At the open, orders arrive faster than they drain, and latency climbs with the backlog. Doubling the risk service's CPU barely helps, because the check itself is well under a microsecond in memory. The 150 µs is mostly round trip and serialisation ([Q378](#perf-m08/h-q378-pre-trade-risk-service-eats-the-order-budget)).

The dashboard can't settle it either: a hop shorter than the clocks' combined offset can come out negative, so those swings are clock movement, not service behaviour ([Q381](#perf-m08/h-q381-clock-drift-makes-hop-latencies-negative)).

The fix: measure with gateway-side spans on one clock, split into network, queue and check time. As a stop-gap, raise concurrent paths well above 12, say 20 (illustrative). The durable fix is an in-process check with per-gateway credit slices, falling back to the central service only for clients whose remaining credit is too small to slice.

</details>

## Multi-tenant SaaS and noisy neighbours (Q384–Q391)

### Q384. One merchant drop slows 300 stores in a pool

> **Scenario.** A commerce platform hosts 8,000 merchant stores, with about 300 databases in each Azure SQL elastic pool. When one merchant ran a celebrity product drop, its database took most of the pool's vCores. Checkout p99 for the other 299 stores in that pool rose from 150 ms to 1.1 seconds. Do you cap per-database vCores in the pool, move large merchants to their own pools or databases, or rebalance tenants live? How do you spot the next big merchant before its drop?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** three hundred small shops share one database engine room, on the bet that they won't all be busy at the same moment. One shop ran a hyped launch and grabbed most of the room's power, so checkout for the other 299 shops became seven times slower. You need a cap today and a way to see the next big launch coming.

**The everyday analogy:** a street's launderette has 30 machines and works because households wash on different days. Then the hotel next door arrives on a Saturday with 400 sheets and fills every free machine, and the family with one school uniform waits all afternoon. A "four machines per customer" sign fixes Saturday; knowing the hotel has a wedding booked fixes next month. Where the analogy breaks: the pool's cap is one number for every database in it, so you can't give the hotel a bigger allowance without giving the same allowance to all 300 shops.

#### Architectural answer

**1. Root cause / core challenge**

An elastic pool is a bet that peaks don't coincide. Learn describes it as CPU, memory, worker threads, `tempdb` and log throughput shared on the assumption that only a subset of databases is busy at any time. A drop breaks that bet in the worst way: one database goes from cold to saturating the pool in minutes.

- **Nothing stopped one database taking the pool.** The pool has a **max vCores per database** setting. Learn says it applies to every database in the pool (you can't set it for one database) and that it also scales the limits on data IO, log IO, buffer pool memory and workers. Left at the pool's full size, one database can use all of it.
- **The jump is a queueing effect, not a slow query.** Checkout p99 went from 150 ms to 1.1 s, a factor of about 7.3. A simple queue's response time scales with 1 ÷ (1 − utilisation). At 50% utilisation that factor is 2; a factor 7.3 times higher, about 14.6, needs utilisation of about 93% (1 − 1 ÷ 14.6). The 299 stores were left squeezed into the few vCores the drop didn't take.

**How to prove it:** in `master`, `sys.elastic_pool_resource_stats` shows instance CPU and worker percentage for the pool during the drop window (Learn's guidance is below 70% CPU and below 80% workers). `sys.dm_db_resource_stats` in each database shows the drop database at the top.

**2. Production architectural fix**

1. **Mitigate now: cap, and don't move the hot database.** Set max vCores per database to a fraction of the pool, for example a quarter (illustrative). That caps the drop merchant's share of CPU, IO, log and workers together. Scale the pool up if you need headroom. Learn explicitly advises **against moving a hot database during contention**, because the move itself consumes resources and degrades the whole pool. Move cold or moderately busy databases out instead, or wait for the peak to pass.

```bash
# shape only - check the current docs
az sql elastic-pool update -g rg-commerce -s sql-eu-07 \
  -n pool-112 --db-max-capacity 4
```

2. **Place merchants by size class.** Run three tiers:
   - long-tail pools at moderate density, with the per-database cap;
   - large-merchant pools with fewer databases and a higher cap;
   - single databases (or a pool of their own) for the top few, sized for their drops.
   Add the **quarantine pool** that Learn recommends: new merchants start in a pool with ample headroom and move after one business cycle, once their pattern is known.
3. **Spot the next big merchant.** Use signals in order of lead time:
   - **A drop calendar.** Make scheduled launches a product feature that unlocks a waiting room, so merchants tell you 48 hours ahead.
   - **Leading demand.** "Notify me" sign-ups, marketing email volume and social referral traffic per store.
   - **Resource trend.** `sys.resource_stats` keeps 5-minute rows for two weeks. Track each database's p95 share of its pool week on week.
   Score each merchant as predicted peak vCores ÷ pool vCores. Anyone above about 15% (illustrative) is moved while still cold.
4. **Rebalance continuously, never under fire.** A nightly job moves databases by score. Moving between pools is designed to be online, with a brief disconnect at the end (check the current docs), so run it at quiet hours with retry-safe clients.
5. **Guardrail.** Alert on Learn's pool and database metrics, plus a checkout p99 SLO per pool with burn-rate alerts.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Per-database cap | Minutes to apply; protects 299 stores | Also caps the drop merchant; one value for the whole pool |
| Size-class pools and single databases | Real isolation; sized per class | Lower density, higher cost per large merchant; placement logic to own |
| Live rebalancing | Keeps density high | Moves cost resources; a wrong forecast means moving at the worst time |

**Where this stops working:** when one merchant's drop exceeds what any single database can serve, caps and placement only protect the neighbours. That merchant then needs a waiting room, read scale-out and cached product pages in front of checkout.

**Edge cases and exceptions:**

- **Min vCores per database looks like a guarantee but limits density.** Learn's example: a minimum of 2 vCores in a 20-vCore pool caps the pool at 10 databases. With 300 databases, a floor is unaffordable; use the cap instead.
- **`tempdb` is still shared.** A long-running transaction from one database can fill the shared `tempdb` log and fail queries elsewhere despite the cap. Alert on `tempdb_log_used_percent` (Learn suggests below 50%).
- **Unannounced drops.** A celebrity mention gives no calendar signal. The cap plus a per-merchant traffic spike detector that switches on that store's waiting room is the only defence.

#### Follow-up question and quick answer

> **Follow-up:** The drop merchant complains that your new cap made its launch slower. What do you tell it?
>
> **Quick answer:** The cap protects the pool it shares; registered launches move to dedicated capacity 48 hours ahead. Commercially, offer a "launch" tier: the merchant pays for its own database during the drop instead of 299 neighbours paying in latency.

> 🔗 **Go deeper:** [Q434. Elastic pool savings assume peaks never coincide](#perf-m09/h-q434-elastic-pool-savings-assume-peaks-never-coincide) · [Q42. Merchant 40017 runs a flash sale and degrades checkout](#db-interview-tier3/h-q42-merchant-40017-runs-a-flash-sale-and-degrades-checkout-for-every-other-merchant-on-its-shard-and-in-the-shared-services-design-hot-tenant-isolation)

### Q385. One catalogue import empties a shared tenant cache

> **Scenario.** A multi-tenant storefront platform shares one Redis cache across 3,000 merchants. When a large merchant reimports its 4-million-product catalogue, the new keys evict other merchants' hot product pages. The platform-wide hit ratio falls from 94% to 61%, and database load rises sixfold for two hours. How do you stop one tenant evicting the others, whether through per-tenant memory budgets, separate caches for large tenants or throttled imports, and what does each option cost?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** one big seller reloads its 4 million products, and the import pushes every new product page into the shared cache. That shoves out the pages other sellers' shoppers actually keep asking for, so the cache misses far more often and the database does six times the work for two hours. Every store slows down because one store reorganised its stockroom.

**The everyday analogy:** an office shares one fridge. One team stocks it with trays for a 200-person party, and to make room the cleaner bins whatever was put in longest ago, which includes everyone's daily milk. The trays look the "freshest", so they survive, even though most will never be touched. Where the analogy breaks: Redis has no shelves with names on them. It can't keep one team to its shelf; it can only decide what to throw away by age or by how often things are used.

#### Architectural answer

**1. Root cause / core challenge**

Do the arithmetic on the hit ratio first. Misses went from 6% to 39% of reads, which is 6.5 times as many misses, so a **sixfold** rise in database load is exactly what the hit ratio predicts. The cache is load-bearing, and one tenant's write pattern broke it.

Three mechanisms combine:

- **The import writes through the cache.** Every reimported product is written as a fresh key, so 4 million entries arrive in a burst. At an illustrative 6 KB per rendered product fragment, that's about 24 GB, plus the 50 to 100 bytes of per-key overhead Learn cites, another 200 to 400 MB. Most of those products won't be viewed for days.
- **Recency-based eviction favours the burst.** Under an LRU policy the import's keys are the most recently used, so other merchants' pages, read a few minutes ago, go first.
- **There is no tenant boundary to enforce.** Azure Managed Redis supports a single database per instance, and Redis has one memory limit for the whole keyspace. There is no native per-tenant memory quota.

One sharp detail: Learn says the default policy on Azure Managed Redis is `volatile-lru`, where only keys with a TTL can be evicted. If the import writes keys **without** a TTL, they can never be evicted, and the only victims are the well-behaved merchants whose keys do have TTLs.

**How to prove it:** the evicted keys and cache misses metrics jump at import start. App-side hit ratio counters per tenant prefix show the big merchant's ratio flat and everyone else's falling. A sample of `TTL` and `MEMORY USAGE` on the import's keys shows their size and whether they expire.

**2. Production architectural fix**

1. **Stop imports from populating the cache.** Change the import to **invalidate, not write**: delete the keys of changed products in batches and let normal cache-aside reads refill only what shoppers request. This one change removes most of the 24 GB burst. Use `UNLINK` in batches so the deletes don't themselves spike the shard.
2. **Throttle the import's cache work.** Cap invalidations per second per tenant and run large imports off-peak. A token bucket in the import worker is enough.
3. **Choose an eviction policy that resists scans.** The policy is a setting on the instance (Advanced settings in the portal). An `allkeys-lfu` policy evicts the least *frequently* used keys, so a page read a thousand times an hour beats a page read once. Check which policies your tier offers in the current docs, and set a TTL on every key regardless.
4. **Give the largest tenants their own cache, by shard map.** Put the top 20 or so merchants by catalogue size and read volume on dedicated or "large tenant" caches; keep the long tail shared. A lookup table maps tenant to cache endpoint.
5. **Add soft per-tenant budgets only if you still need them.** Track approximate bytes per tenant in the app (increment on set, estimate decay by TTL) and stop caching new entries for a tenant over budget, serving those reads from the database. It is approximate and costs code, so treat it as the last option.
6. **Guardrail.** Alert on hit ratio per tenant cohort and on evicted keys, and make "cache impact" part of the import job's acceptance test.

**3. Key trade-offs**

| Option | What it protects | What it costs |
|---|---|---|
| Invalidate instead of write | Removes the burst at source | First views after import are misses for that merchant |
| Throttled imports | Spreads eviction pressure | Imports take longer; stale pages live longer |
| LFU eviction | Hot pages survive one-off scans | Slow to adapt when a new product suddenly trends |
| Separate caches for large tenants | Hard memory isolation | More instances, each with a minimum size and its own monitoring |
| App-level per-tenant budgets | Fairness inside one cache | Approximate accounting; code in every write path |

**Where this stops working:** when a large tenant's genuine **hot set**, not its import, outgrows a fair share of the shared cache. Budgets then just move its misses onto the database, and a dedicated cache sized for that tenant is the cheaper answer.

**Edge cases and exceptions:**

- **No TTLs, no eviction.** Under `volatile-lru`, if nothing has a TTL, nothing is evicted and writes start failing when memory is full. Lint for TTLs in code review and alert on keys without expiry.
- **Memory metrics double count.** With high availability on, Learn says Used Memory includes replica memory, about twice the dataset. Alert on Used Memory Percentage, which Learn recommends, not on raw bytes.
- **The invalidation storm.** Deleting 4 million keys in one go is its own load spike. Batch and pace deletes exactly as you would writes.

#### Follow-up question and quick answer

> **Follow-up:** Why not just buy a cache twice the size?
>
> **Quick answer:** A 24 GB burst fills a bigger cache too; size only changes how many imports it takes. Doubling memory doubles cost for every merchant to absorb one merchant's write pattern, while invalidate-not-write fixes it for free.

> 🔗 **Go deeper:** [10. Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Q419. Post-deploy cache warming evicts the hot set](#perf-m09/h-q419-post-deploy-cache-warming-evicts-the-hot-set)

### Q386. Bulk payment file delays all instant payments

> **Scenario.** A banking-as-a-service platform processes payments for 400 fintech clients through one shared queue and worker pool. When one payroll client submitted a file of 2 million payments, every other client's instant payments queued behind it for 20 minutes and missed their 10-second scheme deadline. How do you build fair queuing per tenant, with priority for instant payments, and how do you size each tenant's share? How do you make sure that bulk files can never block real-time traffic again?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every client's payments go into one line, served in order of arrival. A payroll client dropped two million salary payments into the line at once, so a shopper's instant payment from another client sat behind all of them for 20 minutes, when the payment network allows 10 seconds. Salaries can wait an hour; an instant payment can't wait 11 seconds.

**The everyday analogy:** a single-lane bridge lets vehicles across in the order they arrive. A 2,000-lorry convoy turns up, and the ambulance behind it waits until the last lorry has crossed. The fix is an ambulance lane that lorries can never use, plus a marshal who lets one lorry from each haulier across in turn. Where the analogy breaks: on the real bridge the ambulance lane would sit empty most of the day; in software the reserved lane can lend idle capacity to bulk work, as long as it can take it back within seconds.

#### Architectural answer

**1. Root cause / core challenge**

FIFO across tenants and payment classes means **the queue's wait time is set by the biggest arrival, not by your own payment**.

- The 2 million payments drained in about 20 minutes, so the pool's throughput was about 2,000,000 ÷ 1,200 s ≈ **1,670 payments a second**. Any instant payment that arrived just after the file waited for the whole file: 20 minutes against a 10-second deadline.
- More workers wouldn't have fixed it. Doubling the pool halves the wait to 10 minutes, which is still 60 times the deadline. The problem is ordering, not capacity.
- There's a second, hidden shared queue: the downstream scheme gateway and ledger. Even with separate queues, bulk workers can saturate the gateway's connections and starve instant traffic there.

Service Bus doesn't reorder a queue by priority. The Architecture Center's Priority Queue pattern uses **separate queues** (or a topic with filtered subscriptions), and recommends separate consumer pools when classes have strict, independent performance requirements.

**How to prove it:** plot the age of the oldest instant message against the file's enqueue time; it climbs in a straight line. Per-tenant enqueue counts show one client at 2 million while the other 399 add a few hundred each.

**2. Production architectural fix**

```mermaid
flowchart LR
  API["Payment API<br/>classifies by product"] -->|"instant"| IQ["Service Bus<br/>instant queue"]
  API -->|"bulk file"| STG["Staging store<br/>per tenant"]
  STG --> SCH["Fair scheduler<br/>weighted round robin"]
  SCH --> BQ["Service Bus<br/>bulk queue"]
  IQ --> IW["Instant workers<br/>reserved pool"]
  BQ --> BW["Bulk workers<br/>capped pool"]
  IW --> GW["Scheme gateway<br/>reserved token share"]
  BW --> GW
```

1. **Mitigate now.** Pause dequeuing of the payroll file, move its unprocessed messages to a holding queue and let instant payments drain. Then release the file in chunks.
2. **Split by class at the edge.** The API decides "instant" from the product and scheme, not from a client flag, so nobody can jump the queue by labelling bulk as instant. Instant goes to its own queue with its own **reserved** worker pool.
3. **Size the instant pool with Little's law.** For an illustrative peak of 800 instant payments a second at 150 ms each, in-flight work is 800 × 0.15 = 120. At 70% utilisation you need about 170 concurrent slots, which keeps queueing to milliseconds. Autoscale on the oldest message's age, never on depth.
4. **Make bulk fair across tenants.** Files land in a staging store per tenant. A scheduler releases work in weighted round robin: each round, tenant *i* gets up to *wᵢ* payments into the bulk queue. Weights come from contract tier (for example 1, 2 or 4), and the scheduler is **work-conserving**: when only the payroll client has work, it gets the whole bulk pool. One tenant's 2 million payments then delay another tenant's 500 by one round, not by 20 minutes.
   Service Bus sessions keyed by tenant are an alternative, but one session is processed by one receiver at a time, so a lone big tenant gets one slot unless you split its session ID into shards. The explicit scheduler is easier to reason about.
5. **Protect the shared downstream.** Put a token bucket in front of the scheme gateway and ledger with a **reserved share** for instant (say 40%, illustrative) that bulk can borrow only when instant is idle. This is the bulkhead the old design lacked.
6. **Guardrails.** Alert on oldest instant message age above 2 seconds. Run a synthetic instant payment every few seconds during every bulk run. Make "2 million-payment file plus instant peak" a pre-production load test that gates each release.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Separate instant queue and pool | Bulk can't touch instant latency | Reserved capacity idles off-peak |
| Weighted fair scheduler for bulk | Predictable per-tenant progress | A component to build, run and fail over |
| Sessions by tenant instead | Uses broker features | One receiver per session; big tenants need sharded session IDs |
| Reserved downstream share | Protects the real bottleneck | Bulk runs slower when instant is busy |

**Where this stops working:** when instant traffic alone exceeds the downstream scheme gateway's capacity, priority can't create throughput. Then you need more gateway connections or a second gateway, and admission control that rejects early rather than queueing past the deadline.

**Edge cases and exceptions:**

- **Retries jump classes.** A failed bulk payment retried through a generic path can land in the instant queue. Retries must keep their original class.
- **Cut-off times invert priority.** Near a scheme's batch cut-off, a bulk file can become urgent. Raise the weight of a tenant's bulk work as its deadline approaches (ageing), rather than letting it starve.
- **One tenant's instant flood.** A client's runaway job can flood the instant queue too. Apply a per-tenant instant rate limit at the API, sized from its contract.

#### Follow-up question and quick answer

> **Follow-up:** How do you set each tenant's weight, and who agrees it?
>
> **Quick answer:** Weights come from the contract: bulk volume and completion window per tier, converted to payments per round. Product and risk sign them off, and you review them quarterly against measured throughput per tenant, because a weight nobody can explain becomes a negotiation in the next incident.

> 🔗 **Go deeper:** [Deep dive 9 · Priority queues, retries and the DLQ](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) · [Q326. Video jobs stall photo processing in one queue](#perf-m07/h-q326-video-jobs-stall-photo-processing-in-one-queue)

### Q387. Viral community outgrows its Cosmos DB partition

> **Scenario.** A white-label community platform hosts 20,000 online communities in one Azure Cosmos DB container partitioned by community ID. One community went viral. Its posts are now approaching the 20 GB limit for a logical partition, and its writes are throttled at peak while most other communities are quiet. How would hierarchical partition keys change the design, what does moving the data to a new container involve, and how do queries for one community behave afterwards?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every community's posts live in one labelled box, and a box has a hard size limit. One community is about to fill its box, and because a box can only sit on one shelf, its writes are also capped at that shelf's speed. Buying more shelf space for the whole warehouse doesn't help one box.

**The everyday analogy:** a school keeps lost property in one drawer per class. One class has a craze for swapping jackets and its drawer jams, while 199 drawers sit half empty. Labelling sub-drawers "class, then week" lets that class spill across several drawers, and a teacher who asks for "everything from class 4B" still only opens 4B's drawers. Where the analogy breaks: you can't relabel the drawers in place; Cosmos DB makes you build a new cabinet and move everything into it.

#### Architectural answer

**1. Root cause / core challenge**

Two limits meet on one partition key value.

- **Storage.** A logical partition holds at most 20 GB. When it's full, writes to that key fail; Learn's container copy page shows the error, "Partition key reached maximum size of 20 GB".
- **Throughput.** A logical partition lives on one physical partition, and Learn gives about 10,000 RU/s per physical partition. Raising the container's RU/s adds partitions for everyone else; it can't give one key value more than its physical partition. At an illustrative 6 RU per post write, the community tops out near 10,000 ÷ 6 ≈ 1,650 writes a second, whatever you provision.

At an illustrative 2 KB per post, 20 GB is about 10 million posts. The other 19,999 communities are fine, which is why total RU use looks low while this key throttles.

**How to prove it:** Azure Monitor's normalised RU consumption by partition key range shows one range at 100%. Diagnostic logs for partition key statistics show the top keys by storage, with this community near 20 GB.

**2. Production architectural fix**

1. **Buy time now.** Move the viral community's oldest posts to an archive container (keep a pointer for deep links). Fewer gigabytes in the hot key delays the hard stop while you migrate.
2. **Design the new key: `/communityId`, then `/threadId`, then `/id`.** Learn says hierarchical keys allow up to three levels, and that **a key prefix can then exceed 20 GB and 10,000 RU/s**. Using the item ID as the last level guarantees no single full key path can fill up. The first level keeps high cardinality (20,000 communities), which Learn says matters for writes.
3. **Create a new container.** Hierarchical keys can only be set at creation, so this is a migration, not a setting. Use SDKs at or above the versions Learn lists (for example .NET v3 3.33.0); the JavaScript SDK is still a preview there.
4. **Copy and cut over.** Two routes:
   - **Container copy job, online.** It needs continuous backup and the all versions and deletes change feed mode on the source, plus the online copy capability. Learn warns that replace and delete operations on the source then cost 50 to 100% more RU. The page is labelled preview and the job is best effort with no completion SLA. Set the target's throughput to at least twice the source's, as Learn suggests.
   - **Your own change-feed copier,** if you need control over transforms or timing.
   For cutover: stop writes for a short window, wait for the copy to catch up, mark the job complete, then point the app at the new container.
5. **Adjust the read path.** A community feed that sorts by time across several physical partitions now merges results. Keep a "latest 200 posts" document per community, built from the change feed, for the hot home page.

```csharp
// shape only - check the current docs
var props = new ContainerProperties("posts-v2",
    new List<string> { "/communityId", "/threadId", "/id" });
await db.CreateContainerIfNotExistsAsync(props, throughput: 40000);
```

**How queries behave afterwards** (from Learn's routing table):

| Filter | Routing |
|---|---|
| `communityId` only | Targeted to the physical partitions holding that community; one for a small community, several for the viral one |
| `communityId` and `threadId` | Narrower targeted query |
| All three levels | Single logical and physical partition |
| `threadId` without `communityId` | Fan-out to every physical partition |

Learn also notes the prefix values must appear in the `WHERE` clause for efficient routing.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hierarchical key with item ID last | No 20 GB ceiling; writes spread | Community queries on big communities touch several partitions: more RU and a longer tail |
| Synthetic key like `communityId-bucket` | Works on any SDK | Every community query fans out to all buckets in code |
| Separate container for whales | Full isolation | Routing logic and a second migration when the next one goes viral |

**Where this stops working:** if most traffic becomes "latest posts across one huge community" sorted by time, every read merges several partitions. Then a precomputed feed per community, not the partition key, carries the read path.

**Edge cases and exceptions:**

- **Changed IDs duplicate.** Learn notes that if an item's `id` changes during an online copy, the destination keeps two documents. Freeze ID changes during migration.
- **Merge partitions blocks the tools.** Container copy and the change partition key feature don't work on accounts with merge partitions enabled. Check before you plan the weekend.
- **Permissions on a prefix.** The users and permissions feature can't grant access to a partial key prefix. If you scope tokens per community today, you'll need an app-tier check instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not make `/id` the only partition key and avoid hierarchy?
>
> **Quick answer:** Every "posts in this community" query would fan out to all physical partitions, which multiplies RU cost and tail latency for 20,000 communities to fix one. Hierarchical keys keep small communities on one partition and let only the big one spread.

> 🔗 **Go deeper:** [Q52. A carts container moves to hierarchical keys, live](#db-interview-tier3/h-q52-jyoti-s-carts-container-is-partitioned-on-merchantid-and-has-a-hot-partition-it-needs-to-become-hierarchical-tenantid-then-userid-live-with-300-million-carts) · [Logical partitions](#db-cosmos-partitioning/h-logical-partitions)

### Q388. Pool or silo for 120 banks on one platform

> **Scenario.** A core-banking SaaS vendor serves 120 banks. Small banks share pooled databases and compute, while large banks get dedicated stamps at about three times the cost per account. Two regulators now ask for evidence that no other bank can degrade a client's payment processing, and the pooled tier had two noisy-neighbour incidents last year. How do you choose the tenancy model for each tier, size cells so that no single bank can dominate one, and show regulators that isolation holds under load?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** big banks get their own copy of the platform, which is safe but expensive. Small banks share, which is cheap but has twice let one bank slow the others. Regulators now want proof, not promises, that sharing can't hurt anyone's payments, and you have to deliver that proof without pricing small banks out.

**The everyday analogy:** a co-working building rents private offices to big firms and hot desks to start-ups. Hot desks are cheap until one start-up holds a 60-person hackathon and nobody else can find a chair. The fix is floors with a cap on how many desks any one firm may book, and a fire drill run while the building is full to prove the exits still work. Where the analogy breaks: the building inspector can watch the drill; a regulator only sees your test reports, so the evidence has to be designed, repeatable and signed off like any other control.

#### Architectural answer

**1. Root cause / core challenge**

The pooled tier had **no hard per-bank limit at every shared resource**, and no repeatable test that proves isolation. Two incidents a year in that tier is the expected outcome of shared capacity without admission control.

The economics are the other half. Dedicated stamps cost about three times as much per account, so "silo everyone" roughly triples the run cost of the pooled banks. A regulator's question about isolation becomes a funding decision.

**Worked example (illustrative numbers):** suppose a pooled cell serves 12 banks and is sized so normal peak load uses 60% of its capacity. If the largest bank is 15% of the cell's capacity at its own peak and spikes 3×, it asks for 45%. Without a quota, total demand reaches 60 − 15 + 45 = 90%, deep in the queueing knee, so every bank's p99 jumps. With a per-bank quota at 20% of the cell, the spiking bank is throttled at 20% and total load is 65%: only that bank sees backpressure.

**2. Production architectural fix**

```mermaid
flowchart TB
  R["Bank routing<br/>placement catalogue"] --> C1["Pooled cell A<br/>small banks"]
  R --> C2["Pooled cell B<br/>small banks"]
  R --> C3["Premium cell<br/>few mid banks"]
  R --> D1["Dedicated stamp<br/>large bank"]
  subgraph cell["Inside every pooled cell"]
    Q["Per-bank quotas<br/>API, queue, DB"] --> P["Payments services"]
    P --> DB["Database per bank<br/>capped share"]
  end
  C1 --> Q
```

1. **Set the tenancy standard by measurable criteria, not by size alone.** The architecture board publishes one rule:
   - **Pooled cell:** a bank's contracted peak stays under about 10% of cell capacity (illustrative).
   - **Premium cell:** 10 to 30% of a smaller cell, with fewer neighbours.
   - **Dedicated stamp:** above that, or where the regulator or contract demands dedicated keys, region or change windows.
   Reassess placement quarterly from measured peaks.
2. **Enforce per-bank limits at every shared choke point.** API gateway rate limits per bank, per-bank fair shares in queues, a database per bank with capped compute where the database engine supports it, and per-bank connection pool limits. A limit missing at any one layer is where the next incident starts.
3. **Size cells so no bank can dominate.** The invariant is: the sum of all banks' normal peaks, plus the largest bank's quota spike, stays under about 70% of cell capacity. Cells are deployment stamps of a fixed, tested size; when a cell fills, open a new one instead of scaling one forever.
4. **Prove isolation continuously.** Run a **hostile-tenant test** in a production-like cell every release and every quarter:
   - drive one synthetic bank to five times its quota while the others run their recorded peak;
   - inject a node or zone failure at the same time;
   - pass criteria: every other bank's payment p99 stays inside its SLO and the hostile bank is throttled with clean errors.
   Store the results as signed evidence, alongside per-bank SLO dashboards from production.
5. **Map it to the regulators' language.** Tie each bank's payment SLO to its impact tolerance, show the quota configuration as code, and list the two past incidents with the control that now prevents each.
6. **Fund it with a unit-cost model.** Report cost per account per tier (pooled, premium, dedicated) and the cell overhead of headroom. The decision forum is the architecture board with the chief risk officer; success is zero cross-bank incidents and a hostile-tenant pass rate of 100% over four quarters.

**Phased rollout:** first per-bank telemetry and quotas in today's pool (weeks), then split the pool into fixed-size cells (one quarter), then the hostile-tenant test as a release gate, then the regulator evidence pack.

**3. Key trade-offs**

| Model | Isolation | Cost per account | Operations |
|---|---|---|---|
| Pooled cell with quotas | Good, provable by test | Lowest | Quotas to tune; placement catalogue |
| Premium cell | Better: fewer, bigger neighbours | Middle | More cells to run |
| Dedicated stamp | Full | About 3× | Per-bank upgrades and capacity |

**Where this stops working:** when a regulator requires physical or operational separation (dedicated keys, region or change windows) rather than performance isolation. No quota satisfies that; the bank moves to a dedicated stamp regardless of size.

**Edge cases and exceptions:**

- **Shared platform services.** Identity, key management and the scheme gateway often sit outside the cells. Each needs per-bank limits too, or a cell-perfect design still has one shared choke point.
- **Month-end coincidence.** Banks' peaks are correlated (salary days, month end), so "normal peak" must be measured on the worst shared day, not averaged per bank.
- **Moving a bank between tiers.** A migration is itself a load event. Move during the bank's quietest window, with a rollback route, and count it as a change under the bank's own approval process.

#### Follow-up question and quick answer

> **Follow-up:** A small bank asks for a dedicated stamp "for compliance". Do you agree?
>
> **Quick answer:** Ask which control it needs. If it's performance isolation, the hostile-tenant evidence answers it at pooled price. If it's dedicated keys or region, offer that as a priced option; a full stamp at three times the cost is the last resort, not the default.

> 🔗 **Go deeper:** [Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps) · [Q110. Instant payments choose active-active or cells](#perf-m03/h-q110-instant-payments-choose-active-active-or-cells) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

### Q389. Fifty customers drive 45 percent of collaboration load

> **Scenario.** An enterprise social and collaboration SaaS serves 4,000 corporate customers on shared stamps. The 50 largest customers generate 45% of the load, and their company-wide announcements cause 30x bursts, yet they pay the same price per seat as small customers. On announcement days, small customers' p99 suffers. How do you measure cost and performance for each tenant and decide when a tenant earns a dedicated stamp? How do you turn that into pricing tiers and SLOs for each tenant?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** a few huge customers use far more of the platform than their seat count suggests, and when one of them sends a message to the whole company, everyone else on the same servers slows down. They pay the same per seat as a 50-person firm. You need to know what each customer really costs, protect the small ones, and price the big ones' behaviour.

**The everyday analogy:** a gym charges everyone the same monthly fee. Most members come twice a week; one corporate team books every bike for a 6 a.m. class each Monday, and regulars can't get on. The gym can cap class bookings, add a premium tier with a private studio, or keep pretending the fee covers it. Where the analogy breaks: gym classes are booked in advance, while a company-wide announcement lands without warning unless the platform asks for, or schedules, it.

#### Architectural answer

**1. Root cause / core challenge**

Seat-based pricing assumes load per seat is roughly equal. It isn't, and the fan-out makes the gap worse.

- **Share of load.** The top 50 customers are 1.25% of customers and 45% of load, so each averages 0.9% of platform load. The other 3,950 share 55%, about 0.014% each. A large customer is roughly **65 times** a small one.
- **The burst.** A 30× announcement burst from one large customer is 0.9% × 30 = 27% of the **whole platform's** baseline load. Spread across, say, 10 stamps (illustrative), that customer sits on one stamp, where its baseline share is about 9%; at 30× it asks for about 270% of that stamp's baseline. No reasonable headroom absorbs that, so everyone on the stamp queues.
- **Why it's fan-out.** One announcement to 100,000 employees becomes 100,000 notifications, feed writes and push sends. Cost follows recipients, not seats or requests.

**How to prove it:** tag every unit of work with the tenant ID (requests, fan-out jobs, notifications) and correlate small tenants' p99 by stamp with large tenants' announcement events.

**2. Production architectural fix**

1. **Measure cost per tenant with a few indicative metrics.** The Architecture Center's guidance on measuring consumption suggests indicative or transaction metrics rather than exact accounting. Use:
   - fan-out deliveries per tenant (the dominant cost driver here);
   - CPU seconds per tenant from request spans;
   - storage per tenant.
   Price each with a unit cost from the stamp's monthly bill. Learn warns that Application Insights samples, so per-tenant metering for pricing must come from your own reliable counters, not sampled telemetry.
2. **Contain the burst first.** Make company-wide announcements a scheduled, rate-limited job: deliver to 100,000 recipients over 5 to 10 minutes (illustrative) with a per-tenant fan-out budget, so the burst becomes a plateau. Readers fetch on open, so most users don't notice.
3. **Set the dedicated-stamp rule.** A tenant earns, or is moved to, a dedicated stamp when either:
   - its peak demand after rate limiting exceeds about 20% of a stamp's capacity (illustrative); or
   - its measured cost to serve exceeds its revenue for two consecutive quarters at the shared tier.
   Below that, it stays shared but in a "large tenant" stamp with fewer, bigger neighbours.
4. **Turn it into pricing tiers.**
   - **Standard:** shared stamps, announcements delivered within a stated window, a fleet-level p99 SLO.
   - **Enterprise:** large-tenant stamps, higher fan-out budget, a per-tenant p99 SLO.
   - **Dedicated:** own stamp, own maintenance windows, priced from cost to serve plus margin.
   Price on seats plus an included fan-out allowance, with overage or the next tier above it.
5. **Per-tenant SLOs that you can afford to measure.** Compute per-tenant p99 for enterprise and dedicated tenants only (a few hundred series); report everyone else by cohort.
6. **Governance.** The pricing committee (product, finance) owns tiers; the architecture board owns placement rules; success is small-tenant p99 on announcement days within SLO and gross margin per tier visible every month.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Scheduled, rate-limited announcements | Removes the 30× spike cheaply | Delivery takes minutes, not seconds; needs customer comms |
| Large-tenant stamps | Separates whales from minnows | More stamps; whales can still hurt each other |
| Dedicated stamps | Full isolation | Highest cost; worth it only above the threshold |
| Usage-based pricing | Aligns revenue with cost | Sales friction; customers dislike unpredictable bills |

**Where this stops working:** if most customers start sending company-wide announcements, fan-out becomes the main workload rather than an outlier. Then the delivery pipeline itself needs re-architecture (pull-based feeds, cheaper fan-out), not tiering.

**Edge cases and exceptions:**

- **Mergers.** A mid-size customer acquires another and doubles overnight. Re-run placement on seat or tenant changes above a threshold, not only quarterly.
- **Urgent announcements.** A security incident message must go out fast. Give enterprise tenants a small "urgent" allowance that bypasses pacing but counts against a monthly budget.
- **Price shock.** Moving a large customer to usage-based pricing mid-contract breaks trust. Grandfather the change to renewal and show the data that justifies it.

#### Follow-up question and quick answer

> **Follow-up:** The top customer says it will leave if announcements are paced. What now?
>
> **Quick answer:** Offer the Enterprise or Dedicated tier, where its announcements run on capacity it pays for, and show the latency data from announcement days. If it declines, the paced delivery stays, because the alternative is 3,950 customers subsidising one in latency.

> 🔗 **Go deeper:** [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team) · [Q112. How many regional stamps a social network needs](#perf-m03/h-q112-how-many-regional-stamps-a-social-network-needs)

### Q390. Index per merchant or one shared index

> **Scenario.** A commerce platform runs one Azure AI Search index for each of its 6,000 merchants. Because each service keeps nearing its tier's index limit, the platform now runs 14 search services, most of them nearly idle. The platform team proposes one shared index filtered by merchant, but the largest merchants fear slower queries and relevance tuned for other merchants. How do you choose a search tenancy model for all merchants, and which latency, relevance and cost tests decide it?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every shop has its own search catalogue, and each search service can only hold so many, so the platform keeps buying new services that sit mostly idle. Putting all shops in one catalogue would be cheaper, but big shops worry their searches get slower and their results get ranked by other shops' data. You need a decision backed by tests, not opinions.

**The everyday analogy:** a shopping centre gives every shop its own printed directory board, so it keeps building new corridors to hang them, and most boards are rarely read. One giant board with a filter by shop is cheap, but the "popular this week" ranking would then be driven by the biggest shops. Where the analogy breaks: unlike a board, search relevance depends on word statistics across everything in the index, so sharing changes the ranking itself, not just where the board hangs.

#### Architectural answer

**1. Root cause / core challenge**

Note first that Learn now titles the service **Foundry IQ (Azure AI Search)**; the limits below come from its current limits page.

**Check which limit you are really near.** 6,000 indexes ÷ 14 services is about 430 indexes per service. S1 allows 50 indexes and S2 and S3 allow 200, so 430 per service implies **S3 HD**, which allows 1,000 indexes per partition and 3,000 per service. At 430, the index count isn't the binding limit on a one-partition S3 HD; Learn says a service hits its storage limit or its index limit, **whichever comes first**, so storage per partition is the likely ceiling. That matters, because adding a partition to an existing service may solve it without a new service.

The deeper issue is that index-per-merchant on Dedicated tiers buys whole services for a long tail that needs very little. Learn's multitenancy guidance describes four models: index per tenant, service per tenant, a hybrid of the two, and one shared index with a tenant filter. It also states the catch the big merchants sensed: in a shared index, **scoring statistics aren't tenant-scoped**, so other tenants' documents affect relevance.

A newer option changes the maths: the **Serverless** pricing model, billed since 13 September 2026, allows 10,000 indexes per service. But it throttles search queries at 50 a second per index, caps an index at 10 GB, and can't migrate to or from other tiers.

**2. Production architectural fix**

1. **Segment merchants by what search does for them.** From query logs: queries per second at peak, catalogue size and whether they tune relevance (synonyms, scoring profiles).
2. **Choose a hybrid, which Learn's guidance also describes:**
   - **Top merchants** (say the top 100 by query volume, illustrative): index per merchant on shared S2/S3 services, or a dedicated service for the very largest. They keep their own statistics, scoring profiles and synonym maps.
   - **Long tail:** shared indexes per cohort (language, vertical), filtered by `merchantId`, or index per merchant on Serverless where each stays well under 50 queries a second and 10 GB.
   - A **tenant placement catalogue** maps merchant to service and index, as Learn recommends.
3. **Enforce the filter in a trusted tier.** The app derives `merchantId` from the authenticated context and adds the filter to every query; clients never choose an index or a filter. Learn is explicit that index names aren't an authorisation boundary.
4. **Run three tests before you commit.**
   - **Latency:** replay a peak hour of real queries per cohort against each candidate model; compare p50, p99 and throttling at the same cost.
   - **Relevance:** for the top merchants, judged query sets (NDCG at 10, zero-result rate) on own-index versus shared-index; then an online A/B on click-through and add-to-basket.
   - **Cost:** cost per 1,000 queries and per merchant per month for each model, including idle capacity.
5. **Decide in the platform architecture forum** with merchant success present. Success measures: services per 1,000 merchants, query p99 per cohort, and no relevance loss above an agreed threshold for top merchants.

| Model | Best for | Watch out for |
|---|---|---|
| Index per merchant, Dedicated | Large, tuned merchants | Index and service limits; idle cost |
| Shared index with filter | Small, similar merchants | Shared scoring statistics; one schema |
| Serverless, index per merchant | Long tail with low query rates | 50 queries a second and 10 GB per index; no tier migration |
| Service per merchant | The very largest | Highest cost |

**3. Key trade-offs**

- **Shared index:** fewest services and simplest operations, but relevance and schema become everyone's, and one big merchant's reindex is a write burst on everyone's index.
- **Hybrid:** two models to run and a placement catalogue to keep honest, in exchange for protecting the merchants who generate most of the revenue.
- **Serverless:** pay per use for the long tail, but no private outbound indexer connections and no route back to Dedicated without a reindex.

**Where this stops working:** if the long tail's merchants start needing their own relevance tuning (per-merchant synonyms or scoring), a shared index can't give it. They move into the index-per-merchant tier, and the cost gap narrows.

**Edge cases and exceptions:**

- **Synonym maps run out.** S3 HD allows 20 synonym maps per service, so per-merchant synonyms on a dense S3 HD service were never possible at 430 merchants. Count this before promising tuning.
- **Moving a merchant means a reindex.** Learn notes an index can't be moved between services; it must be copied or rebuilt. Plan migrations as reindex jobs with a dual-read cutover.
- **Huge filters.** A query filtering by many merchants (a marketplace view) can hit filter size limits; Learn caps `search.in` at 65,536 values.

#### Follow-up question and quick answer

> **Follow-up:** A top merchant's relevance drops 3% in the shared-index test. Do you move it?
>
> **Quick answer:** Yes, if that 3% shows up as fewer add-to-baskets in the online test, because its revenue outweighs one index's cost. If only the offline score moved and the A/B showed no business change, keep it shared and recheck next quarter.

> 🔗 **Go deeper:** [Foundry IQ (Azure AI Search)](#azs-ai-data/h-foundry-iq-azure-ai-search) · [Q253. Search units for an eightfold sale query peak](#perf-m05/h-q253-search-units-for-an-eightfold-sale-query-peak)

### Q391. Green fleet p99 hides 140 suffering merchants

> **Scenario.** A commerce platform promises merchants a p99 of 300 ms for storefront pages. The fleet-wide p99 holds steady at 210 ms. However, support tickets show that 140 merchants with large catalogues and custom themes are consistently above 900 ms, and the overall figure hides them. Collecting metrics for each of the 8,000 merchants would multiply telemetry cost. How do you measure per-tenant SLOs affordably and decide which tenants trigger alerts? How do you enforce performance limits on what tenants customise?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the platform's overall speed number looks great, but 140 shops are slow for nearly every shopper, and the overall number can't see them because those shops get little traffic. Watching every shop separately sounds expensive. You need cheap per-shop measurement, sensible alerts, and limits on the custom designs that cause the slowness.

**The everyday analogy:** a school reports that 99% of exam papers scored above the pass mark, so the school looks excellent, but one small class failed every paper and the class is too small to move the school's figure. Tracking each pupil daily is costly; a termly check per class, with weekly checks for the classes already struggling, isn't. Where the analogy breaks: a school can't stop a class choosing a harder syllabus, but the platform can refuse to publish a theme that breaks its performance budget.

#### Architectural answer

**1. Root cause / core challenge**

A fleet p99 is a percentile over **requests**, not over merchants, so small merchants barely count.

**The arithmetic proves they're small.** If those 140 merchants' pages were 1% or more of all requests and nearly all were above 900 ms, the fleet p99 would be at least 900 ms. It's 210 ms, so their combined traffic must be **under about 1%** of requests, even though they are 140 ÷ 8,000 = 1.75% of merchants. The promise is made per merchant; the measurement is per request. That mismatch is the bug.

The cost worry is real but misplaced. Learn's custom metrics guidance says to keep a dimension to fewer than about 100 values (300 is a grey area) and caps active time series at 50,000 per subscription per region; 8,000 merchants as a metric dimension is the wrong tool. Learn also notes custom metrics are a preview that won't go GA, pointing to Application Insights with OpenTelemetry instead. But per-tenant SLOs don't need per-tenant **metrics**; they need per-tenant **aggregates**, computed from data you already have.

**2. Production architectural fix**

1. **Compute per-merchant SLIs from logs, at low frequency.** Request telemetry already carries a merchant ID as a custom dimension. A scheduled query summarises daily p99 and request count per merchant into a small table: 8,000 rows a day, not 8,000 time series. If you sample, weight by `itemCount` and require a minimum sample per merchant.

```kusto
// shape only - check the current docs
requests
| where timestamp > ago(1d) and name startswith "GET /store"
| extend m = tostring(customDimensions.merchantId)
| summarize n = sum(itemCount),
    p99 = percentile(duration, 99) by m
| where n >= 1000 and p99 > 300
| order by p99 desc
```

2. **Tier the alerting.**
   - **Real-time alerts** only for a few hundred merchants: the top tier by revenue, plus any merchant currently on a "watch list". Those get per-merchant burn-rate alerts.
   - **Daily SLO report** for everyone else: merchants breaching 300 ms on enough requests go on the watch list automatically and their account team is told.
   - **Cohort metrics** for the fleet with low-cardinality dimensions (catalogue size band, theme type, plan): about 30 series that show "large catalogue plus custom theme" as a cohort in minutes.
3. **Fix the cause: a theme performance budget.** In the theme publishing pipeline, render each theme against a large synthetic catalogue and fail publication above budget: server render time, number of catalogue queries per page, page weight and third-party scripts. Learn's guidance doesn't cover this; it's your platform's own contract.
4. **Enforce at runtime too.** Give each storefront render a time budget; sections that exceed it fall back to a cached or default version. Cap collection page sizes for large catalogues and paginate on the server.
5. **Put it in the contract.** The 300 ms SLO applies to themes that pass the budget. Merchants over budget see a dashboard of what to fix; their SLO is suspended, not silently broken.
6. **Governance.** The platform product owner sets the budget; a monthly review tracks merchants above SLO (target: under 0.5% of merchants, illustrative) and telemetry cost per merchant.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Daily per-merchant aggregates from logs | All 8,000 measured cheaply | A day's delay for the long tail |
| Real-time alerts for a few hundred | Fast response where revenue is | Small merchants wait for the daily report |
| Theme budgets at publish | Stops new slow themes | Friction for theme developers; existing themes need a grace period |
| Runtime render budgets | Protects shoppers immediately | Degraded sections; merchant support questions |

**Where this stops working:** a merchant with only a few hundred page views a day can't produce a stable p99. Below a minimum count, measure p90 over a week or use synthetic tests instead of pretending a daily p99 means something.

**Edge cases and exceptions:**

- **Sampling bias.** Rate-limited sampling can drop most of a small merchant's requests at busy times. Use fixed-percentage sampling for storefront requests, or count durations in your own histogram before sampling.
- **Cache-hit dilution.** A merchant whose pages are 95% CDN hits can look fast while its uncached pages take seconds. Report cache-miss p99 separately.
- **Bot traffic.** Crawlers hitting deep catalogue pages inflate a merchant's p99. Exclude known bots from the SLO, or report them separately.

#### Follow-up question and quick answer

> **Follow-up:** Why not just change the fleet SLO to "p99 per merchant" everywhere?
>
> **Quick answer:** Because thousands of merchants lack the traffic for a stable p99, so the alert would flap on noise. Use per-merchant SLOs where traffic supports them, cohort SLOs for the rest, and synthetic checks for the quietest stores.

> 🔗 **Go deeper:** [Q316. Monthly p95 SLA hides the payroll-hour peak](#perf-m07/h-q316-monthly-p95-sla-hides-the-payroll-hour-peak) · [Q428. Fast API calls but four percent slow journeys](#perf-m09/h-q428-fast-api-calls-but-four-percent-slow-journeys)

> **Mini-challenge:** A commerce SaaS runs merchants in pooled cells sized so that normal peak uses 55% of a cell. Its largest merchant is 10% of its cell and spikes 4× on drop days. The fleet p99 stays green, yet small merchants in that cell complain after every drop. The board proposes moving the top 20 merchants to dedicated stamps at three times the cost per account. What would you put to the board instead?

<details><summary>Answer</summary>

Without a cap, the spiking merchant asks for 40% of the cell, so the cell runs at 55 − 10 + 40 = 85%. A simple queue's response time scales with 1 ÷ (1 − utilisation): about 2.2 at 55%, and about 6.7 at 85%. So every merchant in that cell gets about three times slower. The fleet p99 stays green because it is a percentile over requests, and small merchants send few of them ([Q391](#perf-m08/h-q391-green-fleet-p99-hides-140-suffering-merchants)).

Put a per-merchant quota in first, say 15% of the cell. Load then peaks at 55 − 10 + 15 = 60%, a factor of 2.5, and only the spiking merchant feels backpressure ([Q388](#perf-m08/h-q388-pool-or-silo-for-120-banks-on-one-platform)). On an elastic pool, that quota is the max vCores per database setting ([Q384](#perf-m08/h-q384-one-merchant-drop-slows-300-stores-in-a-pool)). For governance, report per-merchant p99 and price guaranteed headroom as a tier. Silo a merchant only when a regulator or a contract demands separation, or when its genuine hot set outgrows a fair share.

</details>

## Security controls on the hot path: TLS, WAF, tokens and encryption (Q392–Q399)

### Q392. Scalper bots take 65 percent of on-sale capacity

> **Scenario.** A ticketing marketplace's on-sale for a stadium tour drew 900,000 requests a second, and analysis afterwards showed that 65% came from scalper bots. The bots used most of the origin's capacity. Real fans waited 40 minutes in the queue, and the origin rejected requests that fans then retried. How do you move bot detection and rate limits to the edge, and where do you place challenges so that they do not slow genuine fans? How do you measure the capacity you won back?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** most of the traffic at the big ticket sale came from automated programs run by resellers, and the ticket servers spent most of their effort serving them. Real fans waited 40 minutes, got errors, and pressed refresh, which made it worse. You want to stop the bots far from the servers, without making real fans jump through hoops at the worst moment.

**The everyday analogy:** a stadium box office opens at 9 a.m., and touts have paid dozens of people to queue in relays, so they fill most of the line. The stadium checks tickets and IDs at the outer gate the evening before, hands each verified person a numbered wristband, and lets only wristbands into the inner queue. Where the analogy breaks: a tout can't clone a wristband, but a well-built bot can run a real browser; edge checks thin the crowd, and only purchase rules (one account, a few tickets) stop the patient ones.

#### Architectural answer

**1. Root cause / core challenge**

The origin was doing the bot filtering, by failing under load. Every bot request cost the same origin capacity as a fan's.

- **The split.** 65% of 900,000 requests a second is **585,000 bot requests a second**; fans sent about **315,000**.
- **What fans got.** If the origin served requests roughly in proportion to arrival, fans received about 35% of its capacity. Remove bots before the origin and fans can have all of it, about 1 ÷ 0.35 ≈ **2.9 times** the throughput. As an illustrative first-order estimate, a 40-minute wait shrinks towards 40 × 0.35 ≈ 14 minutes, before counting the retries that also disappear.
- **Retries amplified it.** Each rejection produced a retry, so origin rejections created more load at the moment of overload.

**How to prove it:** origin request logs split by "passed a challenge" versus not, and by account age, show the bot share. WAF logs in Detection mode from a rehearsal show which rules would have fired.

**2. Production architectural fix**

```mermaid
flowchart LR
  U["Fans and bots"] --> FD["Azure Front Door<br/>Premium WAF"]
  FD -->|"bad bots"| BL["Blocked at edge"]
  FD -->|"queue page,<br/>JS challenge once"| WR["Waiting room<br/>issues signed token"]
  WR -->|"token holders only"| O["Checkout origin<br/>verifies token"]
  O --> L["Purchase rules<br/>per account limits"]
```

1. **Block known bots at the edge.** On Front Door Premium, the Bot Manager rule set sorts traffic into Bad, Good and Unknown bots; by default bad bots are blocked and unknown bots logged. Set Unknown to **JS challenge** on HTML pages.
2. **Rate limit per client at the edge.** Front Door's rate limit rules count per socket IP address (generally available) over one or five minutes. Learn stresses that **each edge location counts separately**, so size thresholds from per-edge traffic, not totals. On Premium, grouping by JA4 TLS fingerprint or ASN (preview) catches bots rotating through many IPs; keep a per-IP rule alongside, as Learn advises.
3. **Place the challenge early, once, on an HTML page.** Learn lists the limits: the JavaScript challenge doesn't apply to AJAX and API calls or to non-HTML resources, and the first challenged request is blocked if its POST body exceeds 64 KB. So challenge **on the waiting-room join page**, opened 30 minutes before on-sale, not on the purchase API at 10:00:00. Set the challenge cookie's lifetime (5 to 1,440 minutes; default 30) to cover the whole on-sale window, so fans are never re-challenged mid-purchase.
4. **Use CAPTCHA sparingly.** Front Door Premium's CAPTCHA action suits suspicious traffic, such as an IP or fingerprint over a rate threshold. Learn notes it doesn't support mobile apps or API calls, and that it carries extra charges. App users need app attestation instead (check your mobile platform's current docs).
5. **Let only token holders reach the origin.** The waiting room issues a short-lived, signed token bound to the session, admitted at the rate the origin can serve. The checkout gateway verifies the signature locally (a few microseconds) and rejects tokenless calls cheaply. Fans see a position and an estimated time, so they stop refreshing.
6. **Stop the patient bots with purchase rules.** Per-account and per-card ticket caps, verified-fan presales and account-age checks. Bots that run real browsers pass the edge; they don't pass these.
7. **Measure the capacity you won back.**
   - origin requests a second by class (token-valid, tokenless, rejected), and WAF blocks and challenges by rule;
   - origin CPU per completed purchase;
   - fans' queue wait at p50 and p95, and tickets bought by accounts later flagged as resellers.
   Capacity won back = origin requests a second no longer spent on bots ÷ origin capacity.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Bot Manager and edge rate limits | Removes most bulk bot traffic before the origin | False positives behind shared IPs (campuses, mobile carriers) |
| JS challenge on the queue page | Invisible to most fans; once per session | Doesn't cover API-only clients or old browsers |
| Signed queue tokens | Origin serves only admitted users | A waiting-room service to build and scale |
| Purchase rules | Stops human-assisted and headless bots | Friction for families buying together |

**Where this stops working:** when scalpers use real people or device farms, every edge signal looks human. Then fairness comes from identity and allocation (verified fans, lottery-style allocation), not from detection.

**Edge cases and exceptions:**

- **Shared IPs.** Thousands of fans behind one mobile carrier or university NAT can trip a per-IP limit. Use generous per-IP thresholds and let the challenge, not the block, handle the grey zone.
- **Cookie lifetime too short.** A 30-minute default can expire mid-sale, re-challenging fans at checkout. Set it longer than the queue plus purchase time.
- **Bots that queue early.** Bots join the waiting room too. Randomise admission among those who joined before on-sale rather than first-come, first-served, so speed buys nothing.

#### Follow-up question and quick answer

> **Follow-up:** Why not challenge every request, every time, to be safe?
>
> **Quick answer:** Because the challenge doesn't work on API and AJAX calls, which is most of a checkout, and repeated challenges add seconds for every fan. Challenge once at the entrance, carry the proof in a token, and spend the strictness on purchase rules.

> 🔗 **Go deeper:** [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness) · [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) · [Q406. Credential stuffing outnumbers real logins forty to one](#perf-m08/h-q406-credential-stuffing-outnumbers-real-logins-forty-to-one)

### Q393. Session resumption fails across 40 TLS terminators

> **Scenario.** A payments API terminates TLS on 40 gateway instances. After a mobile app release, new TLS handshakes reached 30,000 a second, and gateway CPU hit 85%, most of it spent on RSA 4096 signatures. Each instance uses its own session-ticket keys, so a returning client that lands on a different instance needs a full handshake, and resumption succeeds only 4% of the time. How do you share session resumption across instances safely, and would you change the certificate key type? How do you rotate ticket keys without a CPU spike?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every time the banking app connects, the gateway does an expensive security introduction. Returning apps carry a "we've met before" pass that would skip most of that work, but each of the 40 gateways only recognises its own passes, so almost nobody gets the shortcut. A new app version also connects far more often, and the gateways are nearly out of CPU.

**The everyday analogy:** a nightclub with 40 doors stamps your hand on entry, but each door uses its own stamp, so if you pop out and come back through a different door, the bouncer checks your ID from scratch. Give every door the same stamp, change the stamp design each night but accept yesterday's for an hour, and the queues vanish. Where the analogy breaks: a stolen stamp only lets one person in, but a stolen ticket key can, for TLS 1.2 sessions, let an eavesdropper decrypt recorded traffic, so the stamp must be guarded like a key.

#### Architectural answer

**1. Root cause / core challenge**

Two separate problems multiply.

- **Too many handshakes.** 30,000 a second ÷ 40 instances = **750 per instance per second**. A jump after an app release usually means the new client opens new connections too often (a fresh HTTP client per call, keep-alive disabled, or HTTP/2 off). Fixing the app is the biggest lever.
- **Almost every handshake is full.** With independent ticket keys, a returning client resumes only if it lands on the same instance, which with even spreading is 1 in 40 = **2.5%**; a little connection stickiness explains the measured 4%. So about 96% of handshakes, roughly 720 per instance per second, pay for a certificate signature.
- **The signature is the expensive part.** An RSA private-key operation grows roughly with the cube of the key length, so RSA 4096 costs about eight times RSA 2048 per signature, and ECDSA P-256 is far cheaper again. A resumed TLS 1.3 handshake skips the certificate signature entirely (it still does a key exchange when the server uses `psk_dhe_ke`), which is why resumption saves so much.

**How to prove it:** gateway CPU profiles show time in RSA signing. Handshake counters split into full versus resumed. A comparison of connections per session in the old and new app versions shows the reconnect pattern. Measure your own hardware with `openssl speed rsa4096 rsa2048 ecdsap256`.

**2. Production architectural fix**

1. **Mitigate now.** Roll back or hotfix the app's connection handling, and add gateway capacity temporarily. Both act within hours.
2. **Share ticket keys across all 40 instances.** NGINX supports this directly: `ssl_session_ticket_key` takes a file of 80 random bytes, and when several keys are listed, **only the first encrypts new tickets** while all decrypt. Distribute the key files from Key Vault (secrets fetched by managed identity, held in memory or tmpfs, never written to images).

```nginx
# shape only - check the current docs
ssl_session_tickets on;
ssl_session_ticket_key /run/tls/ticket.next.key;   # encrypts
ssl_session_ticket_key /run/tls/ticket.cur.key;    # decrypts
ssl_session_ticket_key /run/tls/ticket.prev.key;   # decrypts
ssl_certificate     /run/tls/api.ecdsa.crt;
ssl_certificate_key /run/tls/api.ecdsa.key;
ssl_certificate     /run/tls/api.rsa.crt;
ssl_certificate_key /run/tls/api.rsa.key;
```

3. **Switch to ECDSA P-256, keep RSA as a fallback.** NGINX can load both certificate types and pick per client; modern mobile TLS stacks negotiate ECDSA. Signature CPU per full handshake drops sharply, and RSA stays for any old client.
4. **Rotate keys without a spike.** The spike comes from replacing every key at once: all outstanding tickets fail together and every client does a full handshake. Instead, rotate in three steps on a timer (for example hourly, illustrative):
   - distribute the **next** key to every instance as decrypt-only;
   - once all 40 confirm, promote it to the encrypting key;
   - drop the oldest key only after the ticket lifetime has passed.
   Tickets then expire gradually, and resumption rate stays flat through rotation.
5. **Keep tickets short-lived and avoid 0-RTT.** Match the ticket lifetime to the rotation window. Leave TLS 1.3 early data off for payments: NGINX's docs note early data is open to replay attacks.
6. **Guardrail.** Alert on resumption rate below about 60% (illustrative) and on full handshakes per instance; add "handshakes per session" as a release check for mobile builds.

**Worked target (illustrative):** with the app fixed back to 15,000 handshakes a second and 80% resumption, full handshakes fall to 3,000 a second, 75 per instance, and each one now signs with ECDSA. That's about a tenth of today's full-handshake count, before the per-signature saving.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Shared ticket keys | Resumption works across all instances | Key distribution and rotation to run; one key exposes many sessions |
| ECDSA P-256 primary | Much cheaper signatures | Dual certificates to manage; check HSM and client support |
| Short rotation | Limits exposure from a leaked key | More frequent distribution; must be gradual |
| Fix client reconnects | Removes handshakes entirely | Needs an app release and adoption |

**Where this stops working:** if the TLS terminator is a managed service such as Application Gateway or Front Door, you don't control ticket keys at all. Then the levers are connection reuse in the client and certificate key type, where the service allows a choice.

**Edge cases and exceptions:**

- **TLS 1.2 tickets lack forward secrecy.** A leaked ticket key can decrypt recorded TLS 1.2 sessions resumed with it. Prefer TLS 1.3, and keep rotation short for any 1.2 clients.
- **Clock-skewed rollout.** If one instance misses the "next" key and starts encrypting with it, other instances can't read those tickets. Promote only after every instance acknowledges.
- **Pinning.** Apps that pin the RSA public key break if you switch to ECDSA alone. Check pins before the change; serve both certificates during the transition.

#### Follow-up question and quick answer

> **Follow-up:** Why not just use a shared session cache in Redis instead of tickets?
>
> **Quick answer:** It works, but it puts a network round trip and a shared dependency on every resumption, and a Redis outage turns into a handshake storm. Tickets keep the state with the client and need only a shared key, which is simpler and faster at 40 instances.

> 🔗 **Go deeper:** [TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake) · [Q90. Six cold TLS connections per mobile checkout](#perf-m02/h-q90-six-cold-tls-connections-per-mobile-checkout) · [Q396. Post-quantum key exchange enlarges every handshake](#perf-m08/h-q396-post-quantum-key-exchange-enlarges-every-handshake)

### Q394. One WAF policy for 40 apps slows posting

> **Scenario.** A social media group's security team requires one web application firewall policy, in prevention mode, for all 40 of its apps. On the community app, posts that contain code snippets and long text trigger expensive rule matching. Post-creation p99 has risen from 40 to 310 ms, and 0.8% of genuine posts are blocked. App teams want exclusions, and security wants consistency. How do you govern tuning for each app, measure the WAF's latency and false positives, and keep protection equally strong across apps?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the security team put one set of firewall rules in front of all 40 apps. On the community app, people post code and long text, which looks a lot like attacks to the rules, so posting got eight times slower and nearly one genuine post in a hundred is refused. The apps want exceptions; security wants everyone treated the same. Both are right about something.

**The everyday analogy:** a port applies one customs rulebook to every ship. A ship full of laboratory chemicals keeps being held because its cargo looks like contraband on paper. Exempting that ship entirely is reckless; a documented, inspected exception for named chemicals, signed off by customs and reviewed yearly, keeps the port both safe and moving. Where the analogy breaks: a ship waits once per voyage, but a WAF inspects every request, so a slow rule costs time on every post, all day.

#### Architectural answer

**1. Root cause / core challenge**

"Consistency" was implemented as "one configuration", when what security needs is **one baseline and equal outcomes**.

- **Why posts are slow.** Managed rules (based on the OWASP Core Rule Set) match patterns against request bodies, and since DRS 2.0 against JSON arguments. Long bodies full of code-like text mean more input to scan and more partial matches, so cost grows with body size. A 270 ms p99 increase on one route is the signature of body inspection, not network.
- **Why genuine posts are blocked.** Code snippets contain SQL-like and script-like strings by design. 0.8% of posts is a large absolute number: at an illustrative 1 million posts a day, that's 8,000 people a day losing their post.
- **Why exclusions feel dangerous to security.** Learn's tuning guide notes that exclusions are a policy-wide setting: an exclusion applies to all traffic through that policy, not just one app. With one policy for 40 apps, every exception for the community app weakens the other 39. Security's instinct is correct for **this structure**.

**How to prove it:** compare Front Door access log `timeTaken` with the origin's own server time per route; the difference is edge time, mostly WAF on a body-heavy route. Bucket by body size to show the slope. For false positives, sample blocked post requests from the WAF log and classify them by hand.

```kusto
// shape only - check the current docs
AzureDiagnostics
| where Category == "FrontDoorWebApplicationFirewallLog"
| where requestUri_s has "/api/posts" and action_s == "Block"
| summarize blocks = count() by ruleName_s, bin(TimeGenerated, 1h)
| order by blocks desc
```

**2. Production architectural fix**

1. **Use the scope model Front Door already has.** Learn describes WAF policies attached at **profile, domain or route** level, with the most specific winning. Keep a **profile-level baseline** for all 40 apps, and give the community app a **route-level policy** for its posting route only.
2. **Make the baseline policy as code.** A versioned template sets: prevention mode, the current Default Rule Set (DRS 2.2 is GA on Front Door), Bot Manager, rate limits and logging. Azure Policy audits every WAF policy for prevention mode and rule set version.
3. **Tune narrowly, with evidence.** For the posting route only:
   - per-rule exclusions on the JSON argument that holds the post body (`post.body`, say), for the specific rule IDs that fire, which Learn lists as the narrowest option;
   - never disable whole rule groups, and never add a custom Allow, which skips all managed rules.
   The app's own controls take over for that field: stored as text, encoded on output, rendered in a sandboxed code block.
4. **Run an exception process with a clock.** App teams submit log samples, rule IDs and the compensating control; security reviews within an agreed time (two working days, illustrative). Every exception has an owner and an expiry date.
5. **Measure "equally strong" as outcomes, not identical config.** Per app, report:
   - **coverage:** prevention mode, current rule set, number of exclusions and their scope;
   - **false positive rate:** blocked genuine requests from sampled review (target under 0.1%, illustrative);
   - **WAF latency:** edge time minus origin time at p99 per route (target under 20 ms, illustrative);
   - **detection tests:** a monthly run of a standard attack-payload suite against every app, which must be blocked.
6. **Governance.** A security architecture forum owns the baseline and approves exceptions; app teams own their route policies and their compensating controls. Roll out in phases: baseline template first, then move the five busiest apps to scoped policies, then the rest.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One policy for all | Simple to audit | Every exception leaks to 39 apps; slowest app sets the rules |
| Baseline plus route policies | Exceptions stay local | More policies to manage; needs policy-as-code discipline |
| Per-rule exclusions | Keeps all other rules active | The excluded field relies on app-side controls |

**Where this stops working:** if most of an app's traffic is free-form, code-like content (a code-hosting app, say), body rules will fight it everywhere. Then you inspect headers and parameters at the WAF and move content safety into the app, by design rather than by exception.

**Edge cases and exceptions:**

- **Rule set upgrades reset tuning.** Learn warns that assigning a new managed rule set resets rule-level customisations, including exclusions. Re-apply them from code and re-run the attack suite after every upgrade.
- **Raw body matches can't be excluded.** Some rules match `InitialBodyContents`, which Learn says can't be excluded. If those fire on posts, the fix is a rule override at route scope, not an exclusion.
- **Anomaly scoring hides the real rule.** A block by rule 949110 is the total score; tune the contributing rules found by the same tracking reference.

#### Follow-up question and quick answer

> **Follow-up:** Security asks why the community app should get exclusions the banking-like apps don't. What's your answer?
>
> **Quick answer:** Because protection is about outcomes: the excluded field is protected by output encoding and sandboxed rendering, which the monthly attack suite proves, while every other rule still applies. Identical configuration across different apps would just mean blocked users on one and false comfort on the rest.

> 🔗 **Go deeper:** [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score) · [Q28. How do you design WAF on Azure, and what goes wrong with it?](#az-interview-tier2/h-q28-how-do-you-design-waf-on-azure-and-what-goes-wrong-with-it)

### Q395. Per-record key calls throttle a customer data service

> **Scenario.** A bank encrypts customer personal data field by field, and its customer service calls Azure Key Vault to unwrap a data key for every record it reads. During a marketing campaign, at 6,000 reads a second, Key Vault returns 429 throttling responses. Read p99 climbs from 12 ms to 2.4 seconds, and retries make it worse. How do you redesign key use around envelope encryption with cached data keys, and how long may a key stay in memory? What will the security team need before it approves the design?

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** each customer record is locked with its own small key, and that small key is itself locked by a master key held in a secure vault. The service asks the vault to unlock the small key on every single read. At campaign volume the vault says "too many requests", reads slow from 12 milliseconds to over two seconds, and retrying makes the queue longer.

**The everyday analogy:** a hotel keeps every room key in the manager's safe, and the receptionist walks to the safe for each guest who wants to go upstairs. On a conference day the corridor to the safe jams. Instead, the manager opens the safe each morning and hands the receptionist the keys for the floors in use, to be returned at shift end. Where the analogy breaks: a receptionist's pocket can be watched; an unwrapped key in server memory can be copied invisibly, so "how long in the pocket" becomes a security decision with evidence, not a convenience.

#### Architectural answer

**1. Root cause / core challenge**

The service used Key Vault as a per-request decryption engine. Learn's throttling guidance says Key Vault's limits **are not designed** for that kind of runtime, database-like use.

- **The limit.** Learn's service limits allow, per vault per region, 4,000 "all other" transactions per 10 seconds for RSA 2,048-bit software keys and 2,000 for HSM keys; RSA 4,096-bit HSM keys allow only 250. That's **400 or 200 unwraps a second**.
- **The demand.** 6,000 reads a second is 60,000 unwraps per 10 seconds: **15 times** the software-key limit and **30 times** the HSM-key limit. No retry policy can close a 15× gap.
- **Retries.** Learn notes that 429 responses don't count towards the limit, but each retry still adds a wait (its recommended back-off goes 1, 2, 4, 8, 16 seconds), which is how p99 reaches 2.4 s.

**How to prove it:** Key Vault metrics show service API hits and 429 results by operation; the service's dependency spans show unwrap time dominating each read.

**2. Production architectural fix**

```mermaid
sequenceDiagram
  participant S as Customer service
  participant C as In-memory key cache
  participant K as Key Vault
  participant D as Database
  S->>D: read record, wrapped data key ID
  S->>C: get data key by ID
  alt cache miss
    C->>K: unwrap data key once
    K-->>C: plaintext data key
  end
  C-->>S: data key
  S->>S: decrypt fields locally
```

1. **Mitigate now.** Cap concurrent unwraps per pod and fail fast on 429 for non-essential fields (show them masked), so retries stop amplifying.
2. **Change the key hierarchy, not just add a cache.** With one data key per record, a cache hit rate is poor because every record is different. Introduce a middle layer:
   - the **key-encryption key** stays in Key Vault (HSM-backed, Premium or Managed HSM);
   - it wraps a small set of **domain keys** (for example per customer segment per month, illustrative);
   - domain keys, cached in memory, wrap the **per-record** data keys stored beside each record.
   Reads then unwrap per-record keys locally. Key Vault calls fall to (domain keys × pods) ÷ cache lifetime: with 50 domain keys, 40 pods and a one-hour lifetime, that's 2,000 unwraps an hour, under one a second.
3. **Wrap locally on writes.** Learn's guidance says public-key operations such as wrapping can be done locally by caching the public key. Only unwrap needs Key Vault.
4. **Set the in-memory lifetime from the revocation requirement.** If the bank must be able to make data unreadable within 15 minutes of disabling a key, the cache lifetime can't exceed 15 minutes, minus propagation time. A common starting range is 15 to 60 minutes; the security team picks it, and you show the Key Vault call rate it implies.
5. **Protect keys in memory.**

```csharp
// shape only - check the current docs
var dek = await cache.GetOrCreateAsync(keyId, async e => {
    e.AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(15);
    e.RegisterPostEvictionCallback((_, v, _, _) =>
        CryptographicOperations.ZeroMemory((byte[])v!));
    var r = await crypto.UnwrapKeyAsync(
        KeyWrapAlgorithm.RsaOaep256, wrapped);
    return r.Key;
});
```

   Never log or serialise keys, and disable crash dumps that would capture them.
6. **Guardrail.** Alert on any 429; load test the campaign rate with a cold cache and after a restart wave.

**What the security team will need before approving:**

- a threat model: who can read process memory, and the blast radius of one domain key;
- the key hierarchy, a rotation plan per layer and proof that crypto-shredding a customer still works;
- the cache lifetime tied to the revocation requirement, with a test proving it;
- per-record access logging in the service, because Key Vault logs now show one unwrap per domain key;
- an HSM-backed key-encryption key reachable only by the service's managed identity.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Domain-key layer plus cache | Key Vault calls fall by orders of magnitude | Keys live in memory; more key layers to rotate |
| Short cache lifetime | Fast revocation | More unwraps; cold-start spikes after deploys |
| Spread across more vaults | Raises the ceiling linearly | Learn caps a subscription at five times one vault's limit |

**Where this stops working:** if policy forbids any plaintext key in application memory, caching is off the table. Then decryption has to move into a dedicated cryptographic service or HSM sized for 6,000 operations a second, and that service becomes the capacity plan.

**Edge cases and exceptions:**

- **Cold-start stampede.** After a deployment, 40 pods each unwrap 50 domain keys at once: 2,000 calls in seconds, above the per-10-second limit for some key types. Stagger start-up and pre-warm with jitter.
- **Rotation mid-flight.** When a domain key rotates, records wrapped with the old one still need it. Keep both cached until re-wrapping finishes, and index records by key version.
- **Garbage-collected copies.** In .NET, the runtime may copy byte arrays before you zero them. Pin buffers where it matters and accept that zeroing reduces, not removes, exposure; say so in the threat model.

#### Follow-up question and quick answer

> **Follow-up:** Why not just request a higher Key Vault limit?
>
> **Quick answer:** The published limits are per vault per region, and Learn's own guidance is to cache and to keep customer keys in a database encrypted under one Key Vault key. Even a 15× increase would leave a per-read network call in a 12 ms read path; the hierarchy removes both the throttling and the latency.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Q483. Scale-out pods trip Key Vault throttling at kick-off](#perf-m10/h-q483-scale-out-pods-trip-key-vault-throttling-at-kick-off) · [Q203. Tokenisation vault calls inflate checkout p99](#perf-m04/h-q203-tokenisation-vault-calls-inflate-checkout-p99)

### Q396. Post-quantum key exchange enlarges every handshake

> **Scenario.** A banking group's cryptography programme plans to enable hybrid post-quantum key exchange on 1,200 internet and partner endpoints. Tests show that the larger key shares add more than a kilobyte to each side of the handshake. That pushes some client hellos into a second packet, and a few older middleboxes and partner gateways fail or retry. Mobile customers on weak networks are most exposed. How do you measure the latency and failure impact, order the rollout by endpoint, and report readiness to the risk committee?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank wants to protect today's encrypted traffic against computers that may break it in future. The new "lock" is bigger, so the first message of every secure connection no longer fits in one network packet. Most networks cope, but some old boxes in the middle choke, and phones on weak signal lose more connections. The bank needs to know how many customers that hurts, in what order to switch, and how to explain it to the board.

**The everyday analogy:** a courier switches to a sturdier tamper-proof envelope. It no longer fits through some old letterboxes, so the parcel goes in two pieces, and a few fussy porters refuse anything that arrives in two pieces. Where the analogy breaks: the bigger envelope is optional per conversation, so a door that can't take it simply gets the old envelope, provided both sides still offer it.

#### Architectural answer

**1. Root cause / core challenge**

RFC 10024 (Proposed Standard, August 2026) defines the hybrid groups. For `X25519MLKEM768` the client key share is **1,216 bytes** (1,184 for ML-KEM-768 plus 32 for X25519) and the server share is **1,120 bytes**, against 32 bytes each for plain X25519. A client hello of a few hundred bytes becomes about 1,700 bytes, more than one 1,500-byte packet, so it travels as two TCP segments (or two QUIC Initial packets).

Three different things then hurt, and you must measure them separately:

- **Middlebox failures.** Some old firewalls, load balancers and partner TLS stacks assume the hello arrives in one read. Apple's guidance for iOS 26 names exactly this: servers with "an incorrect TLS implementation" that can't read large hellos. These fail hard: reset, timeout, or a client retry on a classical-only hello.
- **Loss on weak networks.** Two packets in the first flight double the chance that the handshake loses a packet, and a lost first-flight packet waits for the initial retransmission timeout, 1 second under RFC 6298.
- **Extra round trips.** If a client sends only a classical key share and the server insists on a hybrid group (or the reverse), the server sends a HelloRetryRequest and the handshake costs one more round trip.

**Worked example:**

| Weak-network cohort (illustrative 0.8% packet loss) | One-packet hello | Two-packet hello |
|---|---|---|
| Chance the first flight loses a packet | 0.8% | 1 − 0.992² ≈ 1.6% |
| Handshake p99 | Clean, no timeout | Includes a 1 s retransmission |

The median barely moves, but that cohort's p99 jumps by about a second, so averages will say "no impact" while mobile complaints rise.

**2. Production architectural fix**

1. **Find out what is already live.** The risk is partly here today. iOS 26 devices already send `X25519MLKEM768` by default through URLSession, so your mobile hellos are already large. And Azure Front Door's default **Standard** key exchange policy, applied to new and existing profiles, already includes `X25519MLKEM768` and `SecP256r1MLKEM768` on the client-to-edge leg. Inventory all 1,200 endpoints: terminator, TLS stack, client population and data sensitivity.
2. **Measure with a control group, not a lab.** Turn hybrid on per domain (Front Door supports a per-custom-domain policy; use **Custom** to exclude hybrid groups on the control domain) and route a random slice of app traffic to each:
   - client SDK telemetry: connect, TLS and first-byte times split by negotiated group, OS version and network type (Wi-Fi, 4G, weak 4G);
   - failure signals: handshake failures, resets after the client hello, client fallback retries, HelloRetryRequest rate;
   - partner endpoints: bilateral tests with a hybrid-capable client such as `nscurl --tls-diagnostics` on macOS Tahoe 26, before any change.
3. **Order the rollout by value and control.**
   - **Wave 1:** customer web and mobile behind Front Door, where you own the edge and the app.
   - **Wave 2:** partner and interbank endpoints carrying long-lived confidential data (the harvest-now-decrypt-later risk is highest there), one partner at a time with a dated test plan.
   - **Wave 3:** the origin legs. Front Door's key exchange policy doesn't configure the Front Door-to-origin connection, so it needs its own plan.
   - Keep a classical group in every policy while TLS 1.2 clients remain; Front Door's docs warn that a hybrid-only policy can't serve them.
4. **Stop rules.** Roll back a wave if handshake failure rate rises more than an agreed delta (for example 0.05 percentage points, illustrative) or weak-network p99 rises more than an agreed amount.
5. **Report readiness.** One quarterly page for the risk committee: endpoints hybrid-capable by tier, share of handshakes negotiating hybrid, failure and p99 deltas by cohort, blocked partners with remediation dates, and CISO-accepted exceptions with expiry dates.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hybrid on by default at the edge | Recorded traffic protected now | Larger first flight; weak-network p99 tail |
| Classical fallback kept | No lockouts for old clients | Downgrade remains possible for those clients |
| Partner-by-partner rollout | Failures contained and owned | Slow; needs partner change windows |

**Where this stops working:** this playbook covers key exchange only. When certificates move to post-quantum signatures, the server's certificate flight grows by several kilobytes and starts to exceed the initial congestion window, which costs extra round trips on every new connection; that needs connection reuse and chain trimming, not packet-level tuning.

**Edge cases and exceptions:**

- **TLS-inspecting partner proxies.** If a partner terminates TLS at an inspection proxy, your hybrid exchange protects only the hop to that proxy. Record it as a partner-side gap in the readiness report rather than counting the endpoint as done.
- **Retries hide failures.** A client that silently retries with a classical hello reports success. Count fallback retries in the SDK, or the dashboard shows 100% success while users wait twice.

#### Follow-up question and quick answer

> **Follow-up:** The risk committee asks why not wait until post-quantum signatures are ready and do everything at once.
>
> **Quick answer:** Key exchange protects the confidentiality of traffic recorded today; signatures only matter once a forger exists, at handshake time. An adversary can record now and decrypt later, so key exchange is urgent and signatures can follow on their own timeline.

> 🔗 **Go deeper:** [TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake) · [Q90. Six cold TLS connections per mobile checkout](#perf-m02/h-q90-six-cold-tls-connections-per-mobile-checkout)

### Q397. Five security layers re-inspect every checkout

> **Scenario.** A retailer's checkout request passes through five security layers: a CDN WAF, a bot-management service, token validation at the API gateway, service-mesh mutual TLS, and an in-process runtime protection agent. Different teams added each one after an incident. Together they take 70 ms of a 200 ms p99 budget, and some check the same thing twice. How do you map each control to the threat it covers and remove duplication without weakening protection? What enterprise latency budget do you set for security controls on the hot path?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every checkout passes five security checks, each added by a different team after a different scare. Together they use over a third of the time a checkout is allowed to take, and some check the same thing. The retailer wants to remove waste without leaving a gap, and to set a rule so the pile doesn't grow back.

**The everyday analogy:** an airport where you show your boarding pass at the terminal door, again at security, again at the lounge, again at the gate and once more on the aircraft steps. Some of those checks catch different things (a wrong gate, a fake pass); some just repeat. Where the analogy breaks: in software you can often keep a check and make it nearly free by moving it off the queue, which an airport can't do with a person.

#### Architectural answer

**1. Root cause / core challenge**

Each layer was sized alone, against its own incident, by a team that owns only that layer. Nobody owns the sum. A typical trace of a checkout (illustrative split of the 70 ms; budget on the journey trace, because per-layer p99s don't add):

| Layer | Share of the 70 ms | What it really checks |
|---|---|---|
| CDN WAF | 10 ms | Injection, protocol abuse, IP reputation |
| Bot management | 22 ms | Automation; often a synchronous call to the vendor |
| Gateway token validation | 14 ms | Token validity, via an introspection call |
| Mesh mTLS, 5 hops | 8 ms | Workload identity, encryption in transit |
| Runtime protection agent | 16 ms | Injection again, plus deserialisation and SSRF |

Two kinds of waste appear. **True duplication:** the WAF and the runtime agent both run injection signatures on the same input. **Expensive placement:** bot scoring and token introspection are remote calls on the synchronous path when a cached verdict or local signature check would do.

The test that separates duplication from defence in depth: **do the two layers fail independently?** A WAF sees raw HTTP from outside; a runtime agent sees the actual SQL the code builds. They catch different failures, so keeping both is depth. Two layers checking IP reputation from the same feed fail together, so one is waste.

**How to prove it:** an OpenTelemetry span per control on the checkout trace, then an ablation run in pre-production that disables one layer at a time while replaying an attack corpus and the original incident payloads. The latency drop and the detection loss of each layer are then measured, not argued.

**2. Production architectural fix**

1. **Build the control map.** One row per threat (from the threat model, mapped to OWASP API Top 10 categories), one column per layer. Each cell records: covered or not, evidence of efficacy (true blocks in the last 90 days), latency at p50 and p99, owner. This is the first time anyone sees the whole picture.
2. **Remove waste that loses no coverage.**
   - Runtime agent: keep it blocking only for classes the WAF can't see (deserialisation, SSRF, query construction); run its HTTP signature rules in monitor mode.
   - Token validation: validate the JWT locally with cached signing keys instead of calling introspection; revocation is handled by short lifetimes and revocation events (see Q405).
   - Mesh: reuse long-lived HTTP/2 connections so mTLS costs one handshake per connection, not per call.
3. **Move work off the synchronous path.** Score bots while the shopper browses, and carry the verdict in a short-lived signed token or cookie. At the pay click, the gateway checks the verdict locally and calls the bot service only for missing or stale verdicts.
4. **Set the enterprise standard.**
   - Security controls on a revenue-critical journey get a fixed share of its p99 budget, for example 15% (illustrative: 30 ms of 200 ms), allocated across layers by the security architecture forum.
   - Every control publishes its own latency SLO and is measured on the journey trace.
   - A new control needs a control-map entry naming the threat, an efficacy test and a budget allocation. If the budget is full, something else moves off the path first.
5. **Prove no weakening on every release.** The incident replay and attack corpus run in CI against the whole chain; a drop in detection blocks the release, just like a latency regression.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Cached bot verdict | Removes a remote call | Verdict can be replayed until it expires; bind it to session and device |
| Local JWT validation | Removes introspection latency | Revocation is no longer instant |
| Agent in monitor mode for duplicated rules | Lower in-process cost | Relies on the WAF being in path; exposed if traffic bypasses the CDN |
| Fixed security budget | Stops silent growth | Forces trade-offs the security team must own |

**Where this stops working:** if traffic can reach the origin without passing the CDN (a forgotten public endpoint, a partner path), the "duplicate" in-process check is the only one on that path. Lock the origin to the edge first, or keep the agent blocking.

**Edge cases and exceptions:**

- **Ablation in production is not allowed.** Disabling a control to measure it creates a real gap. Run ablations only in pre-production with replayed traffic, and in production compare canaries that differ in placement, not in protection.
- **Vendor timeouts decide security posture.** When the bot service times out, the gateway must choose fail open or fail closed. Write the choice into the control map per journey: checkout might fail open with a later review, while sign-in fails to a challenge.

#### Follow-up question and quick answer

> **Follow-up:** The team that owns the runtime agent says monitor mode will fail their audit. What do you do?
>
> **Quick answer:** Show the control map to the auditor: the threat is still blocked by the WAF, with evidence, and the agent still blocks what only it can see. Auditors assess whether the threat is controlled, not whether every tool blocks; get the mapping signed off by the control owner before switching.

> 🔗 **Go deeper:** [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget) · [Q394. One WAF policy for 40 apps slows posting](#perf-m08/h-q394-one-waf-policy-for-40-apps-slows-posting)

### Q398. Central policy engine on every internal call

> **Scenario.** A social network's security architecture requires a central policy decision service to authorise every internal service call. That service handles 1.8 million calls a second and adds 6 ms at p99 to each hop. A feed request crosses nine hops, and when the service failed last month, the whole product stopped. How do you move decisions closer to the callers with local policy agents or cached decisions, and how stale may a cached decision be? Who owns the distribution of policies?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** before any internal service may talk to another, it phones one central service to ask "is this allowed?". That call happens almost two million times a second, slows every step of building a feed, and when the central service went down last month, nothing worked at all. The fix is to let each service answer the question itself, using rules it receives in advance.

**The everyday analogy:** an office block where every internal door is locked and each guard must phone head office before opening it. Head office is busy, so queues form at every door, and when its phone line dies nobody moves. Give each guard a printed, signed rule book updated every morning, and keep the phone only for unusual requests. Where the analogy breaks: a rule book can't know that someone was fired an hour ago, so the urgent changes still need a fast way to reach every guard.

#### Architectural answer

**1. Root cause / core challenge**

The architecture confuses **where policy is decided** with **where policy is governed**. Central governance is right; a central decision on the hot path couples every request to one service.

The arithmetic:

- **Latency.** Nine hops, nine decisions in sequence. If each decision were independent, a feed request meets at least one 6 ms p99 decision with probability 1 − 0.99⁹, about 8.6%, so the feed's p99 carries at least one slow decision plus eight median ones. When the policy service itself is busy, its slowness is shared by all nine calls at once, and the worst case (9 × 6 = 54 ms) becomes the common case.
- **Availability.** Nine sequential dependencies on one service: if it is 99.95% available and calls fail closed, the feed can't beat that, and a full outage of the service is a full outage of the product. Last month proved it.
- **Load.** Most of the 1.8 million decisions a second repeat one question, "may service A call operation B on service C?", whose answer changes only when policy is edited.

**How to prove it:** decision logs grouped by (caller, callee, operation, policy version) will show that a few thousand distinct questions produce almost all of the 1.8 million calls, and that answers almost never change between policy releases.

```mermaid
flowchart LR
    repo["Policy repo per domain"] --> ci["CI tests and review"]
    ci --> sign["Signed bundle, versioned"]
    sign --> dist["Bundle distribution, rings"]
    dist --> a1["Local agent, feed pods"]
    dist --> a2["Local agent, graph pods"]
    ev["Revocation events"] --> a1
    ev --> a2
    a1 --> logs["Decision logs, sampled"]
    a2 --> logs
```

**2. Production architectural fix**

1. **Split decisions by what they depend on.**
   - **Static service-to-service rules** (which workload may call which API) depend only on policy. Evaluate them locally: an in-process library or a node-local agent such as Open Policy Agent, loaded with a signed policy bundle. Decision cost drops to microseconds and needs no network.
   - **Data-dependent user rules** (may this viewer see this post) depend on relationships that change all the time. Keep them in the owning domain service, which already holds the data, and decide once at the edge of the feed request, not nine times.
2. **Propagate the decision, not the question.** The feed edge makes the user-level decision once and passes the result downstream inside the signed internal token or request context. Downstream hops check workload identity and the carried decision locally.
3. **Keep the central service for authoring, testing, decision logging and rare complex queries,** off the hot path.
4. **Set staleness by risk, not one TTL.**

| Decision class | Allowed staleness (illustrative) | Mechanism |
|---|---|---|
| Service-to-service allow rules | Up to 5 minutes | Bundle polling, versioned |
| Emergency deny of a compromised workload | Under 30 seconds | Pushed revocation event |
| User blocks and privacy changes | Seconds, measured | Event to the owning service's cache |
| Admin and high-risk operations | None | Synchronous check |

5. **Fail static, never fail open or closed blindly.** Agents keep serving the last good signed bundle when distribution fails; OPA can persist bundles so a restarted agent starts from the last activated one. Alert when an agent's bundle version is older than its staleness budget.
6. **Ownership.** The platform security team owns the distribution plane as a product: bundle signing, ringed rollout, a propagation SLO and an "age of policy on each agent" dashboard. Domain teams own their policies as code with tests. The security architecture forum owns the standard and the staleness table.

**3. Key trade-offs**

| Option | Latency | Risk |
|---|---|---|
| Central decision per call | 6 ms p99 per hop | One outage stops everything |
| Local agent with bundles | Microseconds | A bad bundle is a fleet-wide deploy; needs rings |
| Cached central decisions | Low after warm-up | Stale or poisoned cache entries; cold-start storms |

**Where this stops working:** if most decisions depend on fast-changing relationship data (who blocked whom), a policy bundle can't carry it. Then the answer is a relationship-graph service in the domain, sharded and cached by the owner, not local policy agents.

**Edge cases and exceptions:**

- **A policy release is now a deployment.** A wrong deny in a bundle breaks the fleet as fast as the outage did. Roll bundles through rings (1% of agents, then 10%, then all) with an automatic stop on a spike in deny decisions.
- **Version skew between agents.** During rollout, hop 3 may allow what hop 5 denies. Carry the policy version in the request context and alert when a single trace sees two versions for long.
- **Cold agents after a node restart.** An agent with no bundle must not answer "allow". Gate pod readiness on the agent holding a bundle within its staleness budget.

#### Follow-up question and quick answer

> **Follow-up:** Security says distributed agents mean they can't prove what policy was in force for a given call during an investigation. How do you answer?
>
> **Quick answer:** Every decision log carries the bundle version and the input hash, and bundles are immutable and signed, so you can replay any decision exactly. Sample allow decisions but log every deny, and that evidence is stronger than a central log nobody could replay.

> 🔗 **Go deeper:** [Q101. A shared token service takes down 300 applications](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications) · [Q92. Nine sidecar hops eat half a payments budget](#perf-m02/h-q92-nine-sidecar-hops-eat-half-a-payments-budget)

### Q399. End-to-end encrypted groups re-key on every leave

> **Scenario.** A messaging app is rolling out end-to-end encryption for groups based on sender keys. In the current design, whenever a member leaves, every remaining member sends a fresh sender key to every other member. In a 5,000-member group that is about 25 million pairwise key messages for each departure, and with 50 departures an hour, real messages are delayed by minutes. How do you batch or limit re-keying, set size limits for encrypted groups, and keep the forward secrecy the security team requires?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** in an encrypted group chat, each member has a secret key for the messages they send, shared privately with every other member. When someone leaves, the app makes everyone change their key and hand the new one to everyone else, one by one. In a group of 5,000 that is millions of hand-overs per departure, and the real messages wait behind them.

**The everyday analogy:** a housing society where each of 5,000 flats has its own notice-board padlock, and every resident holds a copy of every padlock's key. When one family moves out, every resident changes their padlock and walks a new key to every other door, the same evening. Most residents never pin a notice anyway. Where the analogy breaks: in the app the walking is done by phones and servers, so the cost lands as battery, bandwidth and queue delay rather than tired legs.

#### Architectural answer

**1. Root cause / core challenge**

The cost is quadratic in group size, paid eagerly:

- One departure: 4,999 remaining members × 4,998 recipients ≈ **25 million** pairwise-encrypted key messages.
- 50 departures an hour: about **1.25 billion** an hour, roughly 347,000 a second, for one group.
- Per phone: 50 × 4,998 ≈ 250,000 pairwise encryptions an hour to send, and 50 × 4,998 new keys to receive. Messages encrypted under new keys can't be read until those keys arrive, so real messages queue behind key traffic.

There is also a terminology point worth correcting politely. **Forward secrecy** (a key stolen today can't decrypt yesterday's messages) comes from the hash ratchet inside each sender key chain; it doesn't need a re-key on leave. What the re-key on leave buys is that **a member who left can't read future messages**. That is a membership guarantee, and it is the requirement to design against. Agree that wording with the security team first, because it changes what "batching" is allowed to do.

**How to prove it:** count key-distribution messages per group per hour on the server's fan-out queue, and the time from a message's send to its first decryptable delivery, split by group size.

**2. Production architectural fix**

1. **Rotate lazily, per sender.** On a departure, mark every member's sender key as stale. A member rotates only **when they next send**, and distributes the new key to the members present at that moment. Large groups have few active senders: if 200 members post in an hour (illustrative), cost is about 200 × 4,999 ≈ 1 million key messages an hour instead of 1.25 billion. The departed member still can't read anything new, because no one sends under an old key after the departure.
2. **Coalesce departures.** Several departures before a member's next send cost one rotation, not several. A batching window adds no exposure as long as no message is sent under a stale key.
3. **Fan out on the server.** The sender uploads one bundle of 4,998 small pairwise-encrypted key blobs; the server delivers them with each recipient's next sync. Delivery of the key and the first message under it travel together, so recipients don't block.
4. **Cap sender-key groups; use MLS above the cap.** Messaging Layer Security (RFC 9420) uses a ratchet tree, and its costs scale with the log of the group size. Removing a member is one commit broadcast to the group: roughly log₂(5,000) ≈ 13 path updates, not 25 million pairwise messages. Set the sender-key cap from measurement, for example 1,000 members (illustrative), and move larger groups to MLS.
5. **Be honest about very large groups.** A 5,000-member group with open joins is close to a broadcast channel; any member can forward content. Agree with the security and product teams what guarantees a "large community" offers and show it in the product, rather than paying quadratic cost for privacy the group can't really have.
6. **Guardrail.** Alert on key messages per real message per group; load-test re-keying at the cap with 50 departures an hour.

**3. Key trade-offs**

| Option | Cost per departure | Trade-off |
|---|---|---|
| Eager rotation (today) | About 25 million messages | Simple; unusable at 5,000 |
| Lazy per-sender rotation | Proportional to active senders | Rotation logic must never send under a stale key |
| MLS | One commit, about log n work | New protocol, new client code, tree state to keep consistent |
| Size cap | Bounded | Product limit on community size |

**Where this stops working:** lazy rotation helps only while active senders are a small fraction of members. In a group where most members post every hour, cost returns to quadratic, and only a tree-based protocol such as MLS keeps up.

**Edge cases and exceptions:**

- **A member offline for weeks.** They return to dozens of rotated keys. Deliver only the current key of each sender plus the keys needed for undelivered messages, or the first sync becomes a storm of obsolete keys.
- **Leave and rejoin within the window.** A coalescing window must treat the rejoined member as new: they get only keys rotated after the rejoin, or they could read messages from their absence.
- **Multi-device members.** Each device is a separate recipient, so 5,000 members with three devices each mean about 15,000 pairwise sessions. Size every formula by devices, not people.

#### Follow-up question and quick answer

> **Follow-up:** If MLS is better, why not use it for every group, including two-person chats?
>
> **Quick answer:** For small groups pairwise sessions and sender keys are already cheap, and existing clients support them. MLS adds tree state that every device must keep consistent and a delivery service that orders commits. Run both, pick by group size, and migrate at the cap.

> 🔗 **Go deeper:** [Deep dive 11 · End-to-end encryption, and what it costs](#sd-case-chat/h-deep-dive-11-end-to-end-encryption-and-what-it-costs)

> **Mini-challenge:** A bank's customer API runs behind 24 NGINX TLS terminators, each with its own session-ticket keys and an RSA 4096 certificate. Every request then unwraps a per-record data key in Key Vault, using an RSA 2,048-bit software key, at 1,500 reads a second. A new app release is about to double connections. Predict the TLS resumption rate and the Key Vault headroom, and say which of the two is already failing.

<details><summary>Answer</summary>

With independent ticket keys, a returning client resumes only if it lands on the same terminator: 1 in 24, about 4.2%. So roughly 96% of handshakes pay for a full RSA 4096 signature, which costs about eight times an RSA 2048 one ([Q393](#perf-m08/h-q393-session-resumption-fails-across-40-tls-terminators)). The release doubles that bill.

Key Vault is the one already failing. 1,500 unwraps a second is 15,000 per 10 seconds, against 4,000 allowed for that key type: 3.75 times over before the release ships ([Q395](#perf-m08/h-q395-per-record-key-calls-throttle-a-customer-data-service)). Each 429 adds a back-off wait to p99, and no retry policy closes a 3.75× gap.

The fix, in order:

- **Key Vault:** a key hierarchy, so cached domain keys unwrap the per-record keys locally. Vault calls then fall to well under one a second.
- **Terminators:** shared ticket keys, rotated in three steps.
- **Certificates:** ECDSA P-256, with RSA as a fallback.
- **The app:** restore connection reuse, so the release doesn't double handshakes at all.

</details>

## Identity, login storms and session performance (Q400–Q406)

### Q400. Password hashing caps sale-morning logins

> **Scenario.** A fashion retailer's sale opens at 08:00, and 300,000 customers try to sign in within five minutes. Passwords are hashed with a memory-hard algorithm that costs 250 ms of CPU per check. At peak, the login service needs about 250 cores for hashing alone, but it has 64. Login p99 reaches 30 seconds, and carts expire. Lowering the hashing cost is not allowed. How do you plan capacity, move sign-ins ahead of the peak through longer sessions or refresh tokens, and separate login from browsing?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** checking a password is deliberately slow, so stolen password databases are hard to crack. That is fine on a normal morning, but when 300,000 people sign in at 08:00, the servers can check only a quarter of them as fast as they arrive. Everyone else waits, and their sale items fall out of their baskets.

**The everyday analogy:** a bank's safe-deposit vault where each box needs a slow, two-key turn by a clerk, and there are 64 clerks. On a normal day nobody queues. On the one morning everybody comes to collect jewellery for a wedding season, the queue runs out of the door, and people with appointments miss them. Where the analogy breaks: most of these customers already proved who they were last week; in software you can let them keep their pass instead of turning the slow key again.

#### Architectural answer

**1. Root cause / core challenge**

This is a capacity problem with a fixed service time, and the arithmetic is exact:

- Arrival rate: 300,000 ÷ 300 s = **1,000 sign-ins a second**.
- Work: 1,000 × 0.25 CPU-seconds = **250 cores** busy, as the scenario says.
- Capacity: 64 cores ÷ 0.25 s = **256 sign-ins a second**.
- Backlog after five minutes: (1,000 − 256) × 300 ≈ **223,000** waiting. Draining them at 256 a second takes about **14.5 minutes** more.

So a 30-second p99 is actually the optimistic view: it measures those who got through. Unbounded queues, client timeouts and retries mean many attempts are hashed for users who already gave up, which wastes the scarcest resource. Arrivals are also front-loaded: the first minute is heavier than the average.

The hashing cost itself is correct policy. OWASP's minimum for Argon2id is 19 MiB of memory, 2 iterations and parallelism 1, and it advises that a hash take less than a second. 250 ms is a legitimate choice, so the lever is **how many full password checks you do at 08:00**, not how expensive each one is.

**How to prove it:** a histogram of queue wait before hashing versus hash time, and a count of hashes completed for requests whose client had already disconnected.

**2. Production architectural fix**

1. **Bound the queue now.** Put a concurrency limiter in front of hashing equal to the cores, and a short queue. When the queue is full, return a "you're in line" page with an estimated wait instead of accepting work you can't finish before the client times out.

```csharp
// shape only - check the current docs
var hashGate = new ConcurrencyLimiter(new ConcurrencyLimiterOptions {
    PermitLimit = Environment.ProcessorCount,
    QueueLimit = 2_000,
    QueueProcessingOrder = QueueProcessingOrder.OldestFirst });
using var lease = await hashGate.AcquireAsync(1, ct);
if (!lease.IsAcquired) return Results.StatusCode(503);
```

2. **Give hashing its own pool and pre-scale it.** Run password checks on a dedicated, compute-optimised node pool, separate from session, catalogue and cart. For the peak, size at about 70% utilisation: 250 ÷ 0.7 ≈ **360 cores**, scaled out on a schedule at 07:30, scaled back at 09:00. Memory follows the algorithm's setting times concurrency, so check it too.
3. **Move sign-ins before the peak.**
   - Issue long-lived, rotating refresh tokens or persistent sessions to returning customers. Renewing a session is a token lookup, a millisecond-class operation, not a 250 ms hash.
   - Make sure sessions issued in the 48 hours before the sale can't expire between 07:00 and 10:00.
   - Invite sign-in the day before ("sign in to save your wishlist for the sale"), and send the reminder push to signed-in devices.
   - Promote passkeys: verifying a passkey is a public-key signature check, far cheaper than a memory-hard hash, and it can't be phished.
4. **Separate login from browsing.** Shoppers browse and fill a guest cart keyed to the device without signing in. Require sign-in only at checkout, and merge the guest cart then. Sign-ins then spread across the morning instead of landing at 08:00:00.
5. **Protect the cart.** While a user is in the sign-in queue, extend their cart hold; expire carts on inactivity, not on login delay.
6. **Guardrail.** A capacity rule in the event runbook: required hashing cores = expected full sign-ins per second × hash seconds ÷ 0.7. Load-test it a week before every sale.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Pre-scaled hashing pool | Absorbs the true peak | Cores paid for an hour; needs quota |
| Longer sessions and refresh tokens | Removes most 08:00 hashes | Stolen-session window grows; needs rotation and device binding |
| Guest browsing and carts | Spreads sign-ins | Cart-merge logic; fraud checks move to checkout |
| Passkeys | Cheap, phishing-resistant | Adoption takes months |

**Where this stops working:** if most 08:00 sign-ins are new or long-dormant customers with no session to extend, pre-sign-in levers do little. Then raw hashing capacity, sized from the formula above, is the only answer.

**Edge cases and exceptions:**

- **Credential stuffing at the same minute.** Attackers love sale mornings, and each bad attempt costs a full hash. Filter automated attempts before the hashing gate (see Q406), or your new 360 cores serve the attackers.
- **Rehash on login.** If the policy is upgraded and passwords are rehashed on the next successful sign-in, the sale morning pays two hashes per user. Freeze rehash-on-login during peak windows.
- **Refresh-token reuse detection.** With rotating refresh tokens, a retry after a timeout can look like reuse and revoke the session. Allow a short grace period for the previous token.

#### Follow-up question and quick answer

> **Follow-up:** Why not run hashing on a separate auto-scaled serverless function and let it scale to the peak?
>
> **Quick answer:** It scales on observed load, so at 08:00:00 it is still adding instances while the queue builds, and cold instances are slowest exactly when demand is highest. The sale time is known, so scheduled pre-scaling beats reactive scaling; keep the function only as overflow.

> 🔗 **Go deeper:** [Q454. Salary-arrived pushes trigger a self-made login surge](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge) · [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness)

### Q401. Token refreshes synchronise into hourly spikes

> **Scenario.** After a two-hour outage, a social app's 20 million active clients all signed in again within ten minutes and received one-hour access tokens. Since then, refresh traffic arrives as a spike in the same minute of every hour, 20 times the average, and the identity service throttles requests and logs some users out. A week later the pattern is still there. Why does it not smooth out by itself, and how do you use jitter, early refresh and token lifetimes to spread the load?

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** after an outage, everyone logged back in at once, so everyone's one-hour pass expires at the same time, every hour, for ever. The identity service gets a stampede each hour, turns some people away, and logs them out. Nothing in the system nudges people apart, so the stampede keeps coming back.

**The everyday analogy:** a hostel where everyone checked in during the same ten minutes after a train strike, and every guest's alarm is set for "exactly one hour after my last shower". The bathrooms jam at the same minute every hour, and anyone turned away simply tries again a minute later, still with the crowd. Where the analogy breaks: a hostel manager can't change guests' alarms, but you issue the tokens, so you can quietly give each one a different length.

#### Architectural answer

**1. Root cause / core challenge**

Each client's refresh time is its last refresh plus a **fixed** lifetime. A fixed period preserves phase: a client that refreshed at minute 07 refreshes at minute 07 next hour, and the one after. Nothing adds randomness, so the herd never spreads.

Worse, the feedback pushes clients **into** the spike:

- A throttled client retries after a fixed delay and lands back inside the same busy minute.
- A client that is logged out signs in again at once, receiving a fresh one-hour token that starts at the spike.
- Clients that refresh at the moment of expiry, rather than before it, can't tolerate any delay without failing a request.

**Worked example:**

- Average refresh rate: 20,000,000 ÷ 3,600 s ≈ **5,600 a second**.
- Spike: 20 × average ≈ **111,000 a second**, which is 20 million clients compressed into about 3 minutes.
- If refresh lifetimes were spread uniformly over a 30-minute range, the same clients would arrive at about 20 million ÷ 1,800 s ≈ 11,000 a second at worst during the first cycle, and close to the 5,600 average within a few cycles.

**How to prove it:** plot refreshes per second against minute-of-hour for a week. A herd shows a fixed spike that keeps its position; then check that most spike traffic comes from tokens issued in the previous spike.

**2. Production architectural fix**

1. **Randomise lifetime at issue.** Give each access token a lifetime drawn from a range, for example 60 to 90 minutes. Microsoft Entra ID does exactly this by default: Learn says an access token's default lifetime is a random value between 60 and 90 minutes, 75 on average. Each refresh draws a new value, so phases spread further every cycle.
2. **Refresh early, in the background.** Clients refresh at a random point in the second half of the lifetime while the current token is still valid. MSAL.NET follows the same idea with `refresh_in`, which Entra sets to about half the lifetime for long-lived tokens, refreshing in the background and keeping the cached token if the refresh fails.
3. **Never log a user out for being throttled.** The token endpoint returns 429 with `Retry-After`; the client keeps using its valid token and retries with exponential backoff and full jitter. Users see nothing.
4. **Break the existing herd now.** For the next cycle, issue refreshed tokens with a lifetime spread across 30 to 90 minutes. One cycle redistributes the herd.
5. **Prioritise cheap work.** At the identity service, give refresh-token grants their own concurrency pool, separate from interactive sign-in, so a refresh spike can't starve sign-ins and the reverse.
6. **Guardrail.** Alert when the hourly peak-to-mean ratio of refreshes exceeds 3 (illustrative), and include a synchronised-start test in the outage recovery drill.

```csharp
// shape only - check the current docs
var lifetime = TimeSpan.FromMinutes(60 + Random.Shared.Next(0, 31));
var refreshAt = issuedAt + lifetime * (0.5 + Random.Shared.NextDouble() * 0.3);
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Random lifetime | Herd dissolves on its own | Average lifetime and revocation window grow slightly |
| Early background refresh | Throttling becomes invisible | More refreshes per hour per client |
| Shorter lifetimes | Faster revocation | More refresh load; worse herding if not jittered |

**Where this stops working:** jitter spreads load across the hour but can't reduce the total. If the identity tier can't sustain the average refresh rate plus headroom, you need longer lifetimes with revocation events (see Q405) or more capacity.

**Edge cases and exceptions:**

- **Clients waking on the same event.** If the app refreshes on foreground, a push sent to all users at 20:00 re-creates a herd regardless of jitter. Refresh on foreground only when the token is within its refresh window.
- **Clock skew on devices.** A device clock several minutes fast refreshes "early" or thinks valid tokens have expired. Compute refresh times from the token's `iat` and the server's `Date` header, not the local clock alone.
- **Refresh token rotation with concurrent tabs.** Two tabs refreshing with the same rotating refresh token can trigger reuse detection. Share one refresh per client, for example with a cross-tab lock.

#### Follow-up question and quick answer

> **Follow-up:** Could you simply make the token endpoint big enough for the spike?
>
> **Quick answer:** You could, at roughly 20 times the average capacity, idle for 57 minutes of every hour. Jitter costs a line of code and fixes it for ever; spend the capacity on headroom for genuine recovery storms instead.

> 🔗 **Go deeper:** [Access tokens, ID tokens and refresh tokens](#sec-tokens/h-access-tokens-id-tokens-and-refresh-tokens) · [Q454. Salary-arrived pushes trigger a self-made login surge](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge)

### Q402. Card challenge flow adds 20 seconds to checkout

> **Scenario.** An electronics retailer that sells across Europe must apply strong customer authentication to card payments. About 38% of payments go through a 3-D Secure challenge, which adds a median of 20 seconds and causes 11% abandonment, while the rest pass without friction. The retailer could request exemptions for low-risk payments, but its payments team will do so only if the fraud score returns within 100 ms on the checkout path. How do you design a risk-scoring and exemption decision that is fast and auditable and does not raise fraud?

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** European rules make shoppers prove it's really them for many card payments, usually by approving the purchase in their banking app. For more than a third of payments that adds 20 seconds, and one in nine of those shoppers gives up. The law allows low-risk payments to skip the step, but only if the retailer can judge risk quickly and prove its judgement was sound.

**The everyday analogy:** a nightclub door where the bouncer asks some guests for a second ID and phones a friend to confirm. Regulars with a stamp from last week walk straight in, and the bouncer has seconds per guest. Where the analogy breaks: the club decides alone, but here the exemption is granted through the payment provider and the card's issuing bank can still insist on the check.

#### Architectural answer

**1. Root cause / core challenge**

The cost of friction, from the scenario's numbers:

- 38% challenged × 11% abandonment = **4.2% of all card payments lost** at the challenge.
- If exemptions cut the challenge rate to 15% (illustrative), losses fall to 15% × 11% ≈ 1.7%, recovering about 2.5 percentage points of payment volume.

The regulatory frame sets the hard limits. Under the PSD2 regulatory technical standards (Delegated Regulation 2018/389), the **transaction risk analysis** exemption in Article 18 is available to the payment service provider applying it (here, usually the acquirer, at the retailer's request) only while its fraud rate for remote card payments stays under reference rates: **0.13% for payments up to EUR 100, 0.06% up to EUR 250 and 0.01% up to EUR 500**, calculated on a rolling 90-day basis under Article 19 (check the current text and your acquirer's terms). Above EUR 500 this exemption doesn't apply. The issuer can still refuse the exemption and require a challenge.

So the design problem has two parts: a score fast enough for the checkout path, and a fraud-rate control loop that keeps the exemption legal. The 100 ms budget is achievable only if almost nothing is computed at the pay click.

**How to prove it:** a funnel by amount band and risk band: share exempted, issuer soft-decline rate, challenge abandonment, and 90-day fraud rate, against the reference rates.

**2. Production architectural fix**

1. **Score early, finalise late.** Most features are known before the pay click: account age, device history, address match, basket composition, past disputes. Compute a pre-score asynchronously when checkout opens. At the pay click, compute only the delta (final amount, payment card token, velocity counters) against an in-memory feature store. Target 30 ms at p99 for the model, with the 100 ms as a hard deadline.
2. **Fail safe on time-out.** If the score misses its deadline, don't request an exemption: send the payment through the normal 3-D Secure flow. A slow scorer then costs conversion, never fraud.
3. **Decide with explicit bands.** Request an exemption only when the score is below a threshold **and** the amount is within the band whose fraud rate is safely under its reference rate. Thresholds live in versioned configuration, not code.
4. **Make every decision auditable.** Write a decision record for each payment: model version, threshold version, feature snapshot hash, score, amount band, decision, issuer outcome and any later chargeback. Store it append-only so any decision can be replayed and explained to an auditor or the acquirer.
5. **Run the fraud-rate control loop.** Compute the 90-day fraud rate per band daily. When a band reaches 70% of its reference rate (illustrative), tighten its threshold automatically; at 90%, stop exemptions for that band and alert the payments team. The exemption switches itself off before it becomes non-compliant.
6. **Handle soft declines fast.** When an issuer returns "authentication required", retry the same payment straight into the challenge without making the shopper re-enter details.
7. **Reduce challenges without exemptions too.** Send the full 3-D Secure 2 data set (device, account and shipping data) so issuers' own risk engines can approve more payments frictionlessly.

```mermaid
flowchart LR
    open["Checkout opens"] --> pre["Pre-score, async"]
    payclick["Pay click"] --> delta["Delta score, 100 ms deadline"]
    pre --> delta
    delta --> d{"Low risk and band allowed"}
    d -- "Yes" --> ex["Request exemption via acquirer"]
    d -- "No or timeout" --> sca["Normal 3-D Secure flow"]
    ex --> rec["Append-only decision record"]
    sca --> rec
    rec --> loop["Daily 90-day fraud rate per band"]
    loop --> d
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Aggressive threshold | Fewer challenges, more conversion | Fraud rate nears the reference; exemption may be lost |
| Fail safe on time-out | Fraud never rises from latency | Conversion drops when the scorer is slow |
| Pre-scoring | Meets 100 ms | Feature store to run; pre-score may go stale if the basket changes |
| Full 3-D Secure data | Issuer approves more frictionlessly | Data-sharing and privacy review |

**Where this stops working:** if the merchant's fraud mix pushes the acquirer's overall rate above 0.13%, transaction risk analysis isn't available even for small payments, however fast the score is. Then fraud reduction, not latency, is the project.

**Edge cases and exceptions:**

- **Basket changes after pre-scoring.** A shopper swaps a cheap cable for a laptop at the last second. Recompute the amount band at the click and discard the pre-score if the band changes.
- **Liability moves with the exemption.** When the acquirer applies the exemption, fraud liability usually moves away from the issuer under card scheme rules; confirm with the acquirer and price that into the threshold.
- **Model updates mid-quarter.** A new model changes the fraud rate the rolling window will see weeks later. Shadow-score for two weeks and ramp by band, watching early fraud signals, not just chargebacks.

#### Follow-up question and quick answer

> **Follow-up:** The issuer ignores your exemption request and challenges anyway in 30% of cases. Is the design failing?
>
> **Quick answer:** No: issuers keep the final say, and soft-decline rates vary by issuer. Track it per issuer, route the retry straight into the challenge, and share data with the issuers that decline most; the conversion gain comes from those who accept.

> 🔗 **Go deeper:** [Q58. Fraud model overruns a 40 ms authorisation slice](#perf-m02/h-q58-fraud-model-overruns-a-40-ms-authorisation-slice)

### Q403. Nine banking brands share one identity tenant

> **Scenario.** A banking group is moving customer sign-in for its nine brands onto one customer identity platform. On salary day, 1.2 million customers sign in within an hour, a peak four times that of the busiest single brand, and the platform's documented request limits would be exceeded in the busiest minute. A failure would lock out every brand at once. How do you model peak sign-in demand across the brands, design for throttling and regional failure, and decide whether one shared tenant is acceptable at all?

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** nine banks in one group want to share one sign-in system. On payday, everyone checks their balance in the same hour, and the shared system would hit its published speed limit. If it fails, customers of all nine banks are locked out together. The group must decide whether sharing is worth that risk, and how to make it survivable.

**The everyday analogy:** a stadium with nine stands that decides to replace nine ticket windows with one big gate. It is cheaper and simpler on a quiet day, but on derby day every stand's crowd arrives in the same half-hour, and if the gate jams, nobody gets in anywhere. Where the analogy breaks: most fans here already hold a season pass, so the real question is how many of them need the gate at all.

#### Architectural answer

**1. Root cause / core challenge**

Two things are true at once: the brands' peaks **coincide** (salary day is the same day for all of them, so the peak of the sum is close to the sum of the peaks), and the platform's limits are per tenant.

Take Microsoft Entra External ID as the worked case. Learn documents **200 requests a second per external tenant** and **20 per IP**. A sign-in user flow consumes 4 requests at the authorise endpoint plus 1 at the token endpoint, so about 5 per sign-in; email one-time passcodes add 2.

| Demand | Sign-ins a second | Requests a second |
|---|---|---|
| Hourly average: 1,200,000 ÷ 3,600 | 333 | about 1,670 |
| Busiest minute at 2× the average (illustrative) | 667 | about 3,330 |
| Tenant ceiling: 200 ÷ 5 | 40 | 200 |

On these published numbers even the **hourly average is eight times the ceiling**, and the busiest single brand (about 300,000 an hour, 83 a second) is over it alone. Splitting into nine tenants therefore doesn't fix it on its own. Also, the 300,000-object default per tenant needs a support increase for a group with millions of customers.

So step one is to confirm, in writing, what limit the provider will commit to for your tenant. Don't design on an assumption.

**2. Production architectural fix**

1. **Model demand properly.** Build per-brand, per-minute curves from the last 12 salary days, add them (peaks align), and include silent token refreshes, which also consume requests. Express the result as requests a second at the busiest minute, then require 2× headroom over it.
2. **Take most salary-day sign-ins off the identity platform.** Most are "open the app, check the balance". Bind a key to the device at enrolment; on later opens the app proves possession of that key and the customer's biometric, verified by the bank's own authentication service, and receives a session (check with compliance that this meets strong customer authentication for your flows). The customer identity platform then serves enrolment, web sign-in and recovery: a fraction of the volume.
3. **Shape what remains.** Give web sign-in a waiting room, and treat HTTP 429 as "retry later with jitter", never as a failed sign-in.
4. **Design for the platform's outage, not just its region.** You don't control a SaaS identity platform's regional failover, so plan for its total unavailability: existing sessions and tokens validate locally and keep working; balance viewing degrades to read-only on existing sessions; new sign-ins queue. Rehearse it.
5. **Decide the tenancy model with explicit criteria.**
   - **One shared tenant** is acceptable only if the committed limit covers the modelled peak with 2× headroom, existing sessions survive a platform outage, and the boards of all nine brands accept a shared failure for new sign-ins.
   - Otherwise use **two or three cells**, grouping brands so that each cell's peak sits below half its limit. Cross-brand single sign-on becomes harder, but a cell failure locks out a third of customers, not all.
6. **Governance.** "Customer access to accounts" is an important business service with an impact tolerance under the group's operational-resilience framework, and the shared platform is a concentration risk under EU DORA for the EU brands. The group CIO and CISO decide, the operational resilience forum signs off the impact tolerance, and success is measured as salary-day sign-in success rate, p99 sign-in time and a passed outage rehearsal.

```mermaid
flowchart LR
    app["Banking apps, nine brands"] --> dev["Device key and biometric"]
    dev --> bank["Bank authentication service"]
    web["Web sign-in"] --> wait["Waiting room and jittered retry"]
    wait --> cellA["Identity cell A, brands 1 to 3"]
    wait --> cellB["Identity cell B, brands 4 to 6"]
    wait --> cellC["Identity cell C, brands 7 to 9"]
    enrol["Enrolment and recovery"] --> cellA
    bank --> sess["Sessions validated locally"]
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| One shared tenant | One configuration, easy cross-brand SSO | One failure locks out every brand; limit applies to all |
| Cells of brands | Smaller blast radius, more total headroom | Duplicate configuration; cross-cell SSO; more licensing to manage |
| Device-bound app sessions | Removes most peak traffic from the platform | Bank owns an authentication service and its audit |

**Where this stops working:** if most salary-day traffic is web sign-in by customers without an enrolled device, demand shaping can't close an eightfold gap. Then the platform choice itself is wrong for this scale, and a platform whose capacity you can buy and test is the right answer.

**Edge cases and exceptions:**

- **Carrier-grade NAT.** The per-IP limit treats thousands of mobile customers as one client. Keep app sign-in on your own authentication service (step 2), and confirm with the provider how per-IP limits treat shared addresses for web traffic.
- **Load tests against a shared SaaS.** Testing at full peak against the provider may breach its terms or trigger protection. Agree a test plan with the provider first, or test the bank-side path and the provider's committed rate separately.

#### Follow-up question and quick answer

> **Follow-up:** The provider offers to raise the limit for your tenant. Does that settle the shared-tenant question?
>
> **Quick answer:** It settles capacity, not blast radius. A configuration error or an incident in one tenant still locks out all nine brands, so you still need sessions that survive an outage and a board decision on shared failure.

> 🔗 **Go deeper:** [Q454. Salary-arrived pushes trigger a self-made login surge](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge) · [Sessions and cookies vs stateless tokens](#sec-tokens/h-sessions-and-cookies-vs-stateless-tokens)

### Q404. Group claims grow tokens to 9 KB

> **Scenario.** A social media group's internal tokens carry every group, role and entitlement claim, and for staff and service identities they have grown to 9 KB. Every internal call forwards the token in a header. As a result, tokens make up 30% of east-west bytes, some proxies reject the oversized headers, and token parsing shows up in CPU profiles. How do you slim tokens with scoped audiences, token exchange, or reference tokens that are resolved at the edge? What enterprise standard stops them growing again?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every internal request carries an identity pass that lists everything the caller is allowed to do anywhere in the company. The pass has grown so big that it is almost a third of all internal traffic, some network devices refuse it, and every service wastes time reading it. Each service only needs a few lines of it.

**The everyday analogy:** a visitor who carries a thick dossier of every permit they hold to every desk in a government building, and each clerk reads the whole file to find the one page they need. A slim, desk-specific slip from reception would do. Where the analogy breaks: a clerk can phone reception to check a slip, but a service calling back for every request would recreate the latency you are trying to remove, so the slip must be self-checking.

#### Architectural answer

**1. Root cause / core challenge**

Tokens grew because claims were added for one consumer and sent to all of them. The JWT format makes it worse: the JSON payload is base64url-encoded, about 4/3 larger. A 9 KB token carries about 6.7 KB of JSON, roughly 170 group GUIDs of about 39 bytes each with quotes and commas.

Three costs follow, each provable:

- **Rejected requests.** nginx's default `large_client_header_buffers` is `4 8k`, and a single header field larger than one 8 KB buffer gets **400 Bad Request**. A 9 KB `Authorization` header fails on any default nginx, exactly the "some proxies reject" symptom.
- **Bytes that never compress.** HTTP/2 header compression (HPACK, RFC 7541) has a default dynamic table of 4,096 bytes, and an entry larger than the table can't be indexed: adding it empties the table instead. A 9 KB token is therefore sent in full on every request, even on a reused connection, and evicts other headers that would have compressed.
- **CPU per hop.** Each hop base64-decodes and parses 9 KB of JSON and builds claim objects before verifying a signature. Multiply by every hop of every request.

Microsoft Entra ID applies the same logic to its own tokens: above **200 groups in a JWT** it drops the `groups` claim and emits an overage indicator, telling the app to query Microsoft Graph instead.

**How to prove it:** a token-size histogram from gateway logs by identity type and audience; the 400 count on proxies by header size; and a CPU profile comparing a 9 KB and a 1 KB token on one service.

**2. Production architectural fix**

1. **Scope tokens to an audience.** A token for service C carries only the claims C's claims contract lists: subject, tenant, a few app roles, the scopes it accepts. Issue app roles per application instead of raw groups; in Entra, emit roles or only "groups assigned to the application" (`ApplicationGroup`), which Learn recommends for large organisations.
2. **Exchange at boundaries.** At the edge, and at each trust boundary, exchange the caller's token for a small audience-specific one using OAuth 2.0 Token Exchange (RFC 8693), which also records the original caller in an `act` (actor) claim. Cache exchanged tokens per subject and audience for their lifetime, so exchange costs one call per session per audience, not per request.
3. **Reference tokens outside, small JWTs inside.** Clients outside the trust boundary hold opaque reference tokens; the edge resolves each one once (with a short cache) into a small signed internal JWT. External bytes and internal bytes both shrink, and the edge is the only place that knows the full entitlement set.
4. **Resolve fine-grained entitlements where they are used.** Services that need detailed entitlements fetch them from an entitlement service by subject, with a short-TTL cache, instead of receiving them in every token.
5. **Raise proxy limits only as a stopgap.** Increase header buffers on the failing proxies for the migration window, with an expiry date.
6. **Set the enterprise standard.**
   - Internal tokens: at most 2 KB (illustrative), measured at the gateway; tokens over the limit are logged at once and rejected after a dated cut-over.
   - A claims registry: every claim has an owner, a purpose and the audiences that receive it. Adding a claim to all audiences needs security architecture approval.
   - CI checks on token-issuance configuration fail a change that adds an unregistered claim.
   - Success measures: token bytes as a share of east-west traffic, p99 token size by identity type, zero oversized-header rejections.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Scoped audiences | Small tokens, least privilege | More token types; clients request per audience |
| Token exchange | Small tokens without changing clients | Exchange service on the critical path; must be highly available |
| Reference tokens at the edge | Smallest external token; instant revocation at edge | Edge resolution cost and cache |
| Entitlement lookups | Tokens stay tiny | Extra call or cache per service |

**Where this stops working:** if most internal calls are first calls from short-lived callers (batch jobs or functions that live seconds), cached token exchanges rarely hit, and exchange cost rivals the bytes saved. There, pre-issue scoped tokens to the job at start-up instead.

**Edge cases and exceptions:**

- **Tokens inside queued messages.** Messages that carry a token to an asynchronous consumer inherit the size problem and may outlive the token. Carry the subject and a signed context instead, and have the consumer authenticate as itself.
- **Staff with hundreds of roles.** Administrators and support staff are the long tail that hits the size cap first. Give them just-in-time elevation for a task rather than standing claims in every token.
- **Overage indicators break naive code.** When a token switches to an overage indicator, a service that reads `groups` sees "no groups" and may deny or, worse, treat an empty list as unrestricted. Test the overage path explicitly.

#### Follow-up question and quick answer

> **Follow-up:** Why not compress the token, or switch to a binary format?
>
> **Quick answer:** Compressing inside a signed token saves perhaps half the bytes but still forwards permissions nobody needs, keeps parsing on every hop, and is non-standard, so every proxy and library needs custom code. Removing claims fixes size, privilege and CPU together.

> 🔗 **Go deeper:** [JWT anatomy: header, payload, signature](#sec-tokens/h-jwt-anatomy-header-payload-signature) · [Template 4: the claims contract for a new API](#sec-tokens/h-template-4-the-claims-contract-for-a-new-api)

### Q405. Token introspection on 1.5 million calls a second

> **Scenario.** A social network issues opaque access tokens, and every API checks each one with the authorisation server's introspection endpoint, about 1.5 million calls a second. The identity tier is now the largest cluster the company runs, and it adds 8 ms to every request. Security prefers opaque tokens because they can be revoked instantly. How do you compare introspection with signed tokens validated locally, short lifetimes and revocation events? How much revocation delay will the business accept for the latency it saves?

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every time the app calls an API, the API phones the identity service to ask "is this pass still valid?". That happens a million and a half times a second, adds delay to everything, and has made the identity service the biggest system in the company. Security likes it because a pass can be cancelled instantly. The question is how much "instant" is really worth.

**The everyday analogy:** a shopkeeper who phones the issuing bank before accepting every banknote, rather than checking the watermark and the hologram at the till. The phone call catches a note reported stolen a minute ago; the watermark can't. Where the analogy breaks: tokens can carry an expiry time and a revocation list can be pushed to every till, so you can get most of the phone call's protection without making it.

#### Architectural answer

**1. Root cause / core challenge**

Introspection (RFC 7662) makes **every** request pay for a property that matters on very few of them. The cost is structural:

- **Latency:** 8 ms on every request, on top of the API's own work.
- **Scale:** 1.5 million calls a second to one tier, sized for the peak of all API traffic combined.
- **Coupling:** if introspection is slow or down, every API is slow or down. The identity tier's availability caps the product's.

Signed tokens (JWT, RFC 9068 profile) validated locally move the check into the API: verify the signature with cached public keys, then check expiry, audience and issuer. That costs microseconds and no network. The price is revocation: a signed token stays valid until it expires unless you add a revocation mechanism.

**Worked example (illustrative active-session count):**

| Design | Identity-tier load | Worst-case revocation delay |
|---|---|---|
| Introspection on every call | 1,500,000 a second | About 0 |
| Local validation, 10-minute tokens | 30 million sessions ÷ 600 s = **50,000 refreshes a second** | Up to 10 minutes |
| Local validation, 10-minute tokens, plus revocation events | 50,000 a second plus a small event stream | Event propagation, seconds |

The identity tier's load falls about thirtyfold, and every API loses 8 ms. The deny list is small: at 100,000 session revocations an hour (illustrative), only those revoked within the last 10-minute token lifetime need to be held, about 17,000 entries, a few megabytes in memory.

**2. Production architectural fix**

1. **Classify APIs by the revocation delay they can tolerate.** This is the business decision the scenario asks for, so frame it per use case, not as one number:

| Tier | Examples | Accepted delay (illustrative) | Mechanism |
|---|---|---|---|
| A | Payments, account recovery, admin actions | None | Introspection, or step-up per request |
| B | Posting, messaging, profile changes | Under 30 seconds | Local validation plus revocation events |
| C | Feed reads, media, search | Up to token lifetime | Local validation only |

2. **Issue signed tokens with short lifetimes** (5 to 15 minutes, jittered so refreshes don't herd), with a session ID claim (`sid`) on every token.
3. **Push revocations.** When a session is revoked (logout, password change, account suspension, compromise), publish the `sid` to an event stream. Each API gateway or service keeps an in-memory deny set of revoked sessions until their tokens expire, and checks it after the signature. Measure propagation as an SLO: a synthetic probe revokes a canary session every minute and records when each region starts rejecting it.
4. **Keep introspection only for tier A,** where its cost is justified and its volume is a small share of the 1.5 million.
5. **Use the precedent.** Microsoft Entra's continuous access evaluation takes the same shape from the other side: CAE-capable clients get long-lived tokens (up to 28 hours) and resources reject them on critical events such as account disablement or password change, with event propagation of up to 15 minutes. So minutes are an accepted industry trade for most events.
6. **Reduce the value of a stolen token.** Sender-constrained tokens (DPoP, RFC 9449) bind a token to a client key, so a copied token can't be replayed elsewhere.
7. **Governance.** The CISO and the head of product risk sign the tier table; the identity platform team owns the event stream and its propagation SLO; success is measured as identity cluster size, API p99 with the 8 ms removed, and probe-measured revocation delay per tier.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Introspection everywhere | Instant revocation | 8 ms per call; largest cluster; shared outage |
| Local validation only | Fast and independent | Revocation waits for expiry |
| Local plus revocation events | Seconds of delay, microsecond checks | Event stream to run; must fail safe if events stall |
| Short lifetimes | Bounded exposure | Refresh load and herding risk |

**Where this stops working:** if the event stream stalls, gateways silently fall back to "valid until expiry". Treat event lag beyond the tier B budget as an incident and switch tier B APIs to introspection until it recovers; if that happens often, the event platform, not the token design, is the problem.

**Edge cases and exceptions:**

- **Signing key rotation.** Thousands of API instances caching public keys must pick up a new key before it is used. Publish new keys well before signing with them, and refresh the key cache on an unknown key ID, rate-limited.
- **Revocation of tokens issued just before the event.** A token minted milliseconds before a password change must also die. Revoke by session and issue time (`sid` plus "issued before T"), not by token ID alone.

#### Follow-up question and quick answer

> **Follow-up:** Couldn't you just cache introspection results for 30 seconds and keep opaque tokens?
>
> **Quick answer:** Yes, and it is a valid first step: it cuts calls sharply and accepts a 30-second delay, the same trade as tier B. But the identity tier stays on the request path for cache misses and cold starts, so its outages still become yours. Local validation removes that coupling entirely.

> 🔗 **Go deeper:** [Opaque tokens and introspection](#sec-tokens/h-opaque-tokens-and-introspection) · [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [Q101. A shared token service takes down 300 applications](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications)

### Q406. Credential stuffing outnumbers real logins forty to one

> **Scenario.** A retail group's 20 brands share one customer login service. During sale events, credential-stuffing attacks make 40 times more sign-in attempts than real customers do. They use up identity capacity and raise the per-authentication bill, while genuine customers wait or are asked to prove themselves again and again. How do you filter automated attempts before they reach password checks, and apply risk-based challenges that keep genuine sign-in fast? What group-wide standard do you set for login capacity and defence?

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** criminals take usernames and passwords leaked from other websites and try them on the group's sign-in page, by machine, at huge volume. On sale days they make forty attempts for every real customer. The login system spends its effort and money checking stolen passwords, and real shoppers either wait or get puzzle after puzzle. The group needs to stop the machines early and wave regulars through.

**The everyday analogy:** a wedding hall where gatecrashers outnumber invited guests forty to one, and each one queues to have their name slowly checked against the guest list by the family elder. Real guests wait outside in the heat. A good host puts a quick filter at the gate (no invitation card, no queue) and lets known family walk straight in. Where the analogy breaks: gatecrashers here can copy invitation cards perfectly and arrive from a million addresses, so no single filter is enough; you need several cheap ones in order.

#### Architectural answer

**1. Root cause / core challenge**

The expensive check runs first. Every attempt, real or automated, reaches the memory-hard password check and the identity provider's billed authentication.

**Worked example (illustrative genuine peak):**

- Genuine sign-ins at peak: 1,000 a second. Attempts: 40 × 1,000 = **40,000 a second**, 41,000 in total.
- At 100 ms of CPU per password check (illustrative), that is 4,100 cores, of which about **97.6% serve attackers**.
- To bring password checks back to at most twice the genuine load, the filters in front must stop at least 39,000 of the 40,000 automated attempts a second, about 97.5%.

No single control stops 97.5% of a distributed attack. The design is a **funnel of cheap filters in order of cost**, with a fast lane for customers you already trust.

**How to prove it:** for each layer, attempts in and attempts out, and the share of password checks that fail (credential stuffing has a very high failure rate and many unknown usernames).

**2. Production architectural fix**

1. **Edge filters (cheapest).** On Azure Front Door's WAF:
   - a rate-limit rule per socket IP on the sign-in path (generally available);
   - on Premium, grouped rate limits by JA4 TLS fingerprint or AS number, which catch attacks rotating through many IP addresses (preview);
   - a JavaScript challenge on the browser sign-in page for suspect traffic.
   Two cautions from Learn: rate-limit counts are kept **per edge location**, not globally, so size thresholds from one edge's traffic; and the JavaScript challenge doesn't apply to AJAX and API calls, so mobile apps need app attestation from the platform instead.
2. **Trusted-device fast lane.** After a successful sign-in, set a signed, long-lived device token. Attempts that present a valid device token for the same account skip challenges and go to a reserved capacity pool. Genuine regulars, most of the sale-day crowd, never see a puzzle.
3. **Cheap risk checks before the password check.**
   - Velocity per username across IPs, and per IP across usernames.
   - Known proxy and hosting-provider networks.
   - Unknown usernames: they still need a constant-time dummy check to avoid revealing which accounts exist, so put them behind the challenge rather than letting them reach the hash directly.
4. **Risk-based challenge.** Low risk: straight to the password check. Medium: invisible challenge or proof-of-work. High: step-up with a one-time passcode or passkey, or block. Measure each band's genuine-customer pass rate.
5. **Remove the target.** Promote passkeys and check new passwords against known-breached password lists at registration and change. A passkey can't be stuffed.
6. **Bulkhead the capacity.** Split password-check capacity: a guaranteed share (for example 60%, illustrative) for trusted devices and a capped share for unknown traffic. An attack then saturates only the unknown pool.
7. **Group-wide standard.**
   - Capacity: login sized for genuine peak with headroom, plus a stated attack ratio (for example 50:1) absorbed **before** the password check.
   - SLOs: genuine sign-in p99, challenge rate for trusted devices (target under 1%, illustrative), and password checks per successful sign-in.
   - Unit cost: cost per successful sign-in, reported per brand, with the defence funded centrally.
   - The baseline can't be switched off by a brand; brands tune thresholds within it. Security operations owns tuning during events; the group CISO and digital platform lead own the standard.

**3. Key trade-offs**

| Control | Gain | Cost or risk |
|---|---|---|
| Per-IP edge rate limit | Cheap, generally available | Weak against IP rotation; shared NAT addresses hit |
| JA4 or AS number grouping | Catches rotating proxies | Preview; common browser fingerprints shared with real users |
| Trusted-device fast lane | Genuine regulars stay fast | Stolen device token bypasses challenges; bind it to the account and rotate it |
| Challenges | Stop scripts | Friction and abandonment for false positives |

**Where this stops working:** attackers using real browsers on residential proxies pass edge filters and challenges at almost human cost. At that point only removing passwords (passkeys) and per-account signals stop them, so the passkey programme is the long-term control, not a nice-to-have.

**Edge cases and exceptions:**

- **Corporate and carrier NAT.** Thousands of genuine shoppers can share one address on sale day. Set per-IP thresholds from measured per-edge peaks and use challenge actions, not block, so shared addresses degrade gracefully.
- **Successful stuffing is quiet.** An attacker who finds valid credentials signs in once, normally. Alert on successful sign-ins from new devices followed by address or payment-method changes, and force step-up there.
- **Per-edge counts during a regional surge.** If one edge location serves most of a country's sale traffic, a threshold sized for an average edge blocks genuine users there. Size from the busiest edge's normal peak.

#### Follow-up question and quick answer

> **Follow-up:** A brand's marketing team says challenges cost them conversion and wants them off for the sale. What do you say?
>
> **Quick answer:** Show the funnel: trusted-device customers already skip challenges, and the challenge rate for them is an SLO you report. Turning the baseline off would send 40,000 attempts a second to the password check and make every genuine customer slower, which costs more conversion than the challenges do.

> 🔗 **Go deeper:** [Bot defence basics](#sd-resilience/h-bot-defence-basics) · [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) · [Q392. Scalper bots take 65 percent of on-sale capacity](#perf-m08/h-q392-scalper-bots-take-65-percent-of-on-sale-capacity)

> **Mini-challenge:** A ticketing marketplace expects 180,000 genuine sign-ins between 10:00 and 10:03 on on-sale day. Its Argon2id check costs 200 ms of CPU and runs on 48 cores. Last time, credential-stuffing attempts outnumbered genuine ones twenty to one. The platform team proposes halving the hash cost to 100 ms "just for the day". As the enterprise architect, what do you say, and what do you put in its place?

<details><summary>Answer</summary>

Say no, with the sums. Genuine arrivals are 180,000 ÷ 180 s = 1,000 a second. Capacity is 48 ÷ 0.2 = 240 a second today, and 48 ÷ 0.1 = 480 at the halved cost. Still under half the genuine load, before any attacker. Add 20,000 stuffing attempts a second, and the halved hash would need 21,000 × 0.1 = 2,100 cores. The twist: existing hashes carry their own parameters, so verifying them costs the same until each password is rehashed. It weakens protection and buys almost nothing.

The lever is how many full password checks you run at 10:00 ([Q400](#perf-m08/h-q400-password-hashing-caps-sale-morning-logins)):

- **Filter cheaply first:** edge rate limits, velocity checks and risk-based challenges, in order of cost ([Q406](#perf-m08/h-q406-credential-stuffing-outnumbers-real-logins-forty-to-one)).
- **Fast-lane trusted devices** into their own capacity share, and extend existing sessions.
- **Size a dedicated pool** at 70%: 1,000 × 0.2 ÷ 0.7 ≈ 286 cores.

Make it a group standard, funded centrally, with passkeys as the long-term control.

</details>

## Check your understanding

1. **A gateway deploy drops 40,000 sockets in the same second. What saturates first, and why isn't it the gateway?**

<details><summary>Answer</summary>

The login and state services saturate first. Each client reconnects at once, with a full sign-in and a full state load. A service sized for 1,000 requests a second (illustrative) suddenly sees 40,000, and its queues take minutes to drain. The fix is to drain rather than drop: randomised reconnect messages over 0 to 120 seconds bring that down to about 333 a second. Resume tokens validated locally and delta replay make each reconnect cheap ([Q362](#perf-m08/h-q362-every-gateway-deploy-triggers-a-reconnect-storm)).

</details>

2. **Nine banking brands share one Microsoft Entra External ID tenant. On salary day, what limit bites first?**

<details><summary>Answer</summary>

The per-tenant request rate. Learn documents 200 requests a second per external tenant (and 20 per IP), and a sign-in user flow takes about 5 requests. That caps the tenant at about 40 sign-ins a second, while the hourly average alone is 333. Because all nine brands share one salary day, their peaks coincide. Even the busiest single brand is over the ceiling, so splitting tenants doesn't fix it on its own. Get the committed limit in writing first ([Q403](#perf-m08/h-q403-nine-banking-brands-share-one-identity-tenant)).

</details>

3. **What happens if a catalogue import writes 4 million fresh keys, with no TTL, into an Azure Managed Redis cache on its default eviction policy?**

<details><summary>Answer</summary>

The default `volatile-lru` policy evicts only keys that have a TTL. The import's keys can never be evicted, so the only victims are other merchants' well-behaved keys. In the scenario, misses rose from 6% to 39% of reads, 6.5 times as many misses, and database load rose with them. The fix: make imports invalidate rather than write, set a TTL on every key, consider a frequency-based policy, and give the largest tenants their own cache ([Q385](#perf-m08/h-q385-one-catalogue-import-empties-a-shared-tenant-cache)).

</details>

4. **What happens if a 9 KB bearer token reaches a proxy running nginx on its defaults? And what does it cost on HTTP/2 where it is accepted?**

<details><summary>Answer</summary>

nginx's default `large_client_header_buffers` is `4 8k`, so a single header larger than 8 KB gets 400 Bad Request. Where it is accepted, HTTP/2's HPACK has a 4,096-byte default dynamic table. An entry larger than the table can't be indexed, and adding it empties the table. The token is therefore sent in full on every request, and it pushes out headers that would have compressed. Trim claims per audience instead; Entra itself drops the `groups` claim above 200 groups ([Q404](#perf-m08/h-q404-group-claims-grow-tokens-to-9-kb)).

</details>

5. **Instant payments with a 10-second deadline share one FIFO Service Bus queue with bulk payment files. Would you add workers or split the queues, and why?**

<details><summary>Answer</summary>

Split the queues. In the scenario, a 2-million-payment file drained in about 20 minutes, roughly 1,670 payments a second, and an instant payment queued behind it waited the full 20 minutes. Doubling workers only halves that to 10 minutes, still 60 times the deadline: the problem is ordering, not capacity. Service Bus doesn't reorder a queue by priority, so use separate queues with separate consumer pools. Protect the downstream scheme gateway's connections too ([Q386](#perf-m08/h-q386-bulk-payment-file-delays-all-instant-payments)).

</details>

6. **For 1.5 million API calls a second, would you introspect every token or validate short-lived signed tokens locally?**

<details><summary>Answer</summary>

Validate locally for most APIs, and choose per tier. With 30 million sessions and 10-minute tokens, the identity tier handles 30,000,000 ÷ 600 = 50,000 refreshes a second instead of 1.5 million introspections. That is about thirty times less load, and every API also drops 8 ms. Revocation events, keyed by session ID, bring the revocation delay down to seconds for posting and messaging. Keep introspection only for payments, account recovery and admin actions ([Q405](#perf-m08/h-q405-token-introspection-on-1-5-million-calls-a-second)).

</details>

7. **A feed request makes 12 sequential calls, and each needs a central policy decision whose p99 is 6 ms. If the decisions are independent, what share of feed requests meets at least one slow decision? What is the worst case?**

<details><summary>Answer</summary>

The chance that all 12 decisions are fast is 0.99¹², about 0.886. So 1 − 0.886, about **11.4%** of feed requests meet at least one p99-slow decision; with nine calls it was about 8.6%. The worst case is 12 × 6 = **72 ms**, and it becomes the common case when the policy service itself is busy, because every call shares its slowness. The fix is local policy agents loaded with signed bundles ([Q398](#perf-m08/h-q398-central-policy-engine-on-every-internal-call)).

</details>

8. **A viral community's posts cost 9 RU per write and average 4 KB. On a plain `/communityId` key in Cosmos DB, what is its write ceiling, and how many posts fill its logical partition?**

<details><summary>Answer</summary>

One logical partition lives on one physical partition, which gives about 10,000 RU/s. So 10,000 ÷ 9 is about **1,110 writes a second**, however many RU/s you provision on the container. Storage stops at 20 GB: 20,000,000 KB ÷ 4 KB = **5 million posts**. The fix is a new container with a hierarchical key, `/communityId`, `/threadId`, `/id`, whose prefix can exceed both limits, plus a precomputed "latest posts" document for the feed ([Q387](#perf-m08/h-q387-viral-community-outgrows-its-cosmos-db-partition)).

</details>

> **Module 8 is complete.** The answers continue in [Module 9 answers](#perf-m09).

## Sources

- [Load Balancer TCP reset and idle timeout](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-tcp-reset)
- [Azure Firewall FAQ: TCP idle timeout and connection draining](https://learn.microsoft.com/en-us/azure/firewall/firewall-faq)
- [NAT Gateway resource: TCP idle timeout](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-gateway-resource)
- [WebSocket on Azure Front Door](https://learn.microsoft.com/en-us/azure/frontdoor/standard-premium/websocket)
- [WebSocket support in Application Gateway](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-websocket)
- [ASP.NET Core SignalR configuration: keep-alive, timeouts, stateful reconnect](https://learn.microsoft.com/en-us/aspnet/core/signalr/configuration)
- [WebSockets support in ASP.NET Core: KeepAliveInterval and KeepAliveTimeout](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/websockets)
- [Azure SignalR Service: stop your app server gracefully](https://learn.microsoft.com/en-us/azure/azure-signalr/server-graceful-shutdown)
- [Azure subscription and service limits: SignalR Service and Web PubSub](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Performance guide for Azure Web PubSub](https://learn.microsoft.com/en-us/azure/azure-web-pubsub/concept-performance)
- [Notification Hubs registration management](https://learn.microsoft.com/en-us/azure/notification-hubs/notification-hubs-push-notification-registration-management)
- [Azure Media Services retirement guide](https://learn.microsoft.com/en-us/previous-versions/azure/media-services/latest/azure-media-services-retirement)
- [FCM: best practices for registration token management](https://firebase.google.com/docs/cloud-messaging/manage-tokens)
- [FCM: Android message priority](https://firebase.google.com/docs/cloud-messaging/android-message-priority)
- [Android: optimise for Doze and App Standby](https://developer.android.com/training/monitoring-device-state/doze-standby)
- [APNs: sending notification requests (priority, collapse ID, expiration)](https://developer.apple.com/documentation/usernotifications/sending-notification-requests-to-apns)
- [APNs: handling notification responses (410 Unregistered)](https://developer.apple.com/documentation/usernotifications/handling-notification-responses-from-apns)
- [ActivityKit push notifications: update budget](https://developer.apple.com/documentation/activitykit/starting-and-updating-live-activities-with-activitykit-push-notifications)
- [Extending your app's background execution time (iOS suspension)](https://developer.apple.com/documentation/uikit/extending-your-app-s-background-execution-time)
- [Enabling Low-Latency HLS](https://developer.apple.com/documentation/http-live-streaming/enabling-low-latency-http-live-streaming-hls)
- [RFC 8216: HTTP Live Streaming](https://www.rfc-editor.org/rfc/rfc8216)
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455)
- [RFC 5382: NAT behavioural requirements for TCP](https://www.rfc-editor.org/rfc/rfc5382)
- [Kubernetes pod lifecycle: termination grace period](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)
- [Azure Virtual Network FAQ: multicast, broadcast, GRE and IP-in-IP blocked](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-faq)
- [Azure VM network throughput: egress limits and flow limits](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-machine-network-throughput)
- [Proximity placement groups](https://learn.microsoft.com/en-us/azure/virtual-machines/co-location)
- [DPDK in an Azure Linux VM](https://learn.microsoft.com/en-us/azure/virtual-network/setup-dpdk)
- [Time sync for Linux VMs in Azure](https://learn.microsoft.com/en-us/azure/virtual-machines/linux/time-sync)
- [Linux kernel docs: NAPI and busy polling](https://docs.kernel.org/networking/napi.html)
- [ACS Network Traversal (TURN) preview retirement notice](https://mc.merill.net/message/AZ-retirement-notice-azure-communication-services-network-traversal-turn-public-preview-is-retiring)
- [RFC 8656: TURN](https://www.rfc-editor.org/rfc/rfc8656)
- [MDN: RTCRtpSender.setParameters (degradationPreference, maxBitrate, maxFramerate)](https://developer.mozilla.org/en-US/docs/Web/API/RTCRtpSender/setParameters)
- [MDN: MediaStreamTrack.contentHint](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/contentHint)
- [MDN: RTCOutboundRtpStreamStats (qualityLimitationReason)](https://developer.mozilla.org/en-US/docs/Web/API/RTCOutboundRtpStreamStats)
- [Microsoft eCDN overview](https://learn.microsoft.com/en-us/ecdn/intro)
- [Microsoft eCDN FAQ: peering scope, ports, licensing, fallback](https://learn.microsoft.com/en-us/ecdn/troubleshooting/faq)
- [Azure Media Services retirement guide](https://learn.microsoft.com/azure/media-services/latest/azure-media-services-retirement)
- [CTA WAVE: Common Media Client Data (CTA-5004)](https://www.cta.tech/standards/wave-common-media-client-data/)
- [.NET BoundedChannelFullMode enum](https://learn.microsoft.com/en-us/dotnet/api/system.threading.channels.boundedchannelfullmode)
- [SEC Rule 15c3-5 (eCFR)](https://www.ecfr.gov/current/title-17/chapter-II/part-240/subject-group-ECFRc8401dcba174f73/section-240.15c3-5)
- [SEC FAQ on Rule 15c3-5](https://www.sec.gov/files/faq-15c-5-risk-management-controls-bd.htm)
- [ESMA Q&A on market structure issues (RTS 6 kill functionality)](https://www.esma.europa.eu/sites/default/files/library/sma70-872942901-38_qas_markets_structures_issues.pdf)
- [Delegated Regulation (EU) 2017/574 (RTS 25 clock synchronisation)](https://www.legislation.gov.uk/eur/2017/574)
- [FINRA Rule 6820: clock synchronisation](https://www.finra.org/rules-guidance/rulebooks/finra-rules/6820)
- [Delegated Regulation (EU) 2017/565 Article 68: aggregation and allocation of orders](https://www.legislation.gov.uk/eur/2017/565/article/68/data.html)
- [IAB OpenRTB 2.6 specification (tmax)](https://github.com/InteractiveAdvertisingBureau/openrtb2.x/blob/main/2.6.md)
- [Azure SQL elastic pool vCore resource limits (per-database min/max vCores, max DBs per pool)](https://learn.microsoft.com/en-us/azure/azure-sql/database/resource-limits-vcore-elastic-pools)
- [Resource management in dense elastic pools (metrics, do not move hot databases, quarantine pool)](https://learn.microsoft.com/en-us/azure/azure-sql/database/elastic-pool-resource-management)
- [Azure Managed Redis: configure (single database per instance, eviction policy setting)](https://learn.microsoft.com/en-us/azure/redis/configure)
- [Azure Managed Redis: memory management best practices (default volatile-lru, per-key overhead)](https://learn.microsoft.com/en-us/azure/redis/best-practices-memory-management)
- [Priority Queue pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/priority-queue)
- [Architectural approaches for messaging in multitenant solutions](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/approaches/messaging)
- [Azure Cosmos DB hierarchical partition keys](https://learn.microsoft.com/en-us/azure/cosmos-db/hierarchical-partition-keys)
- [Azure Cosmos DB change partition key](https://learn.microsoft.com/en-us/azure/cosmos-db/change-partition-key)
- [Azure Cosmos DB container copy jobs](https://learn.microsoft.com/en-us/azure/cosmos-db/container-copy)
- [Measure consumption of each tenant (Architecture Center)](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/considerations/measure-consumption)
- [Azure Monitor custom metrics: quotas and cardinality guidance](https://learn.microsoft.com/en-us/azure/azure-monitor/metrics/metrics-custom-overview)
- [Foundry IQ (Azure AI Search) service limits](https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity)
- [Foundry IQ (Azure AI Search) pricing models and tiers (Serverless, S3 HD)](https://learn.microsoft.com/en-us/azure/search/search-sku-tier)
- [Multitenancy and Foundry IQ (Azure AI Search)](https://learn.microsoft.com/en-us/azure/search/search-modeling-multitenant-saas-applications)
- [Azure WAF on Front Door overview (policy scopes, Bot Manager)](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/afds-overview)
- [Azure WAF rate limiting on Front Door](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-rate-limit)
- [Azure WAF JavaScript challenge](https://learn.microsoft.com/en-us/azure/web-application-firewall/waf-javascript-challenge)
- [Azure WAF CAPTCHA challenge on Front Door](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/captcha-challenge)
- [Azure WAF exclusion lists on Front Door](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-exclusion)
- [Tune Azure WAF for Front Door](https://learn.microsoft.com/en-us/azure/web-application-firewall/afds/waf-front-door-tuning)
- [Application Gateway WAF request size limits and body inspection](https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/application-gateway-waf-request-size-limits)
- [NGINX ssl module (session tickets, key rotation, multiple certificates)](https://nginx.org/en/docs/http/ngx_http_ssl_module.html)
- [Azure Key Vault service limits](https://learn.microsoft.com/en-us/azure/key-vault/general/service-limits)
- [Azure Key Vault throttling guidance](https://learn.microsoft.com/en-us/azure/key-vault/general/overview-throttling)
- [RFC 10024: PQ/T hybrid key exchange for TLS 1.3 (X25519MLKEM768 key share sizes)](https://datatracker.ietf.org/doc/rfc10024/)
- [Azure Front Door: TLS key exchange policy (hybrid post-quantum groups)](https://learn.microsoft.com/en-us/azure/frontdoor/tls-key-exchange-policy)
- [Apple: Prepare your network for quantum-secure encryption in TLS](https://support.apple.com/en-gb/122756)
- [RFC 9420: The Messaging Layer Security (MLS) Protocol](https://www.rfc-editor.org/info/rfc9420)
- [OWASP Password Storage Cheat Sheet (Argon2id parameters)](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- [Microsoft identity platform: configurable token lifetimes](https://learn.microsoft.com/en-us/entra/identity-platform/configurable-token-lifetimes)
- [MSAL.NET: high availability and refresh_in](https://learn.microsoft.com/entra/msal/dotnet/advanced/high-availability)
- [EBA Q&A 2018_4043: transaction risk analysis exemption and reference fraud rates](https://www.eba.europa.eu/single-rule-book-qa/qna/view/publicId/2018_4043)
- [Commission Delegated Regulation (EU) 2018/389, Article 19 (fraud rate calculation)](https://www.legislation.gov.uk/eur/2018/389/article/19/data.htm)
- [Microsoft Entra External ID: service limits and restrictions](https://learn.microsoft.com/en-us/entra/external-id/customers/reference-service-limits)
- [Microsoft Entra ID token claims reference: groups overage claim](https://learn.microsoft.com/en-us/entra/identity-platform/id-token-claims-reference)
- [nginx core module: large_client_header_buffers](https://nginx.org/en/docs/http/ngx_http_core_module.html)
- [RFC 8693: OAuth 2.0 Token Exchange](https://www.rfc-editor.org/rfc/rfc8693)
- [RFC 7662: OAuth 2.0 Token Introspection](https://www.rfc-editor.org/rfc/rfc7662)
- [Open Policy Agent: bundles](https://www.openpolicyagent.org/docs/management-bundles)
- [Microsoft Entra: configure group claims for applications (groups assigned to the application)](https://learn.microsoft.com/en-us/entra/identity/hybrid/connect/how-to-connect-fed-group-claims)
- [RFC 7541: HPACK header compression for HTTP/2](https://www.rfc-editor.org/rfc/rfc7541)
- [RFC 6298: Computing TCP's retransmission timer](https://www.rfc-editor.org/rfc/rfc6298)
- [Microsoft Entra: continuous access evaluation](https://learn.microsoft.com/en-us/entra/identity/conditional-access/concept-continuous-access-evaluation)
- [RFC 9449: OAuth 2.0 Demonstrating Proof of Possession (DPoP)](https://www.rfc-editor.org/rfc/rfc9449)
