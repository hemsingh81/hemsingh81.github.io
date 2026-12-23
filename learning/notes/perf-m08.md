---
title: Module 8 answers · Real-time, multi-tenant and security-path performance (Q360–Q406)
track: Performance Engineering Interview
date: 2026-12-15
summary: Full architectural answers to the Module 8 performance engineering scenarios at Solution Architect and Enterprise Architect level. Topics are WebSockets and long-lived connections, live video and real-time chat, low-latency trading paths, multi-tenant noisy neighbours, security checks on the busy request path, and login storms. Each answer has the root cause, the production fix, the trade-offs, where the fix stops working, and a harder follow-up question.
---

This page answers 47 questions about systems that stay connected, shared or protected. You'll cover live connections, streaming, trading paths, shared platforms, security checks and sign-in. In each one, something extra sits on the busy path, and you learn what it costs.

## Learning objectives

After reading this page, you'll be able to:

- Run long-lived connections and push alerts without wasted load.
- Explain delay in live video, chat and market data.
- Keep one customer in a shared platform from slowing the others.
- Keep security checks and sign-in fast under peak load.

## In short

This page has the full answers to Module 8 of the performance engineering interview bank. The scenarios come from banking, online shopping and social networks. They cover:

- WebSockets and long-lived connections (connections that stay open for a long time)
- live video and real-time chat
- low-latency trading paths (where very small delays matter)
- multi-tenant noisy neighbours (one customer on a shared system slows the others)
- security checks on the hot path (the busy route that every request takes)
- login storms (very many sign-ins at once).

**All 47 answers are here: Q360–Q406.** 27 are at Solution Architect level and 20 are at Enterprise Architect level. Each answer says which level it is. The previous module is [Module 7 answers](#perf-m07). The next module is [Module 9 answers](#perf-m09). The titles are also in the [master index](#perf-index/h-module-8-real-time-multi-tenant-and-security-path-performance-q360-q406).

We checked product behaviour, defaults, limits, versions and dates in December 2026. We used Microsoft Learn and other official documentation. The pages we used are listed under Sources.

- Sometimes a scenario assumes something that the documentation does not confirm. The answer says so.
- Anything we could not confirm is marked "check the current docs".
- Snippets marked "shape only" show the idea. They are not tested scripts.
- Timings, volumes and ratios that are not in a scenario are illustrative.
- We give no prices, except the figures in the scenarios.
- All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production problem, in the same words as the index. |
| **Level and domain** | Solution Architect or Enterprise Architect, and the industry. |
| **In plain English and analogy** | The problem with no technical words. Then an everyday scene that works the same way, and where the comparison fails. |
| **1. Root cause / core challenge** | The resource that fills up first, and the hidden limit or link. How to prove it with a metric, trace, query or load test. |
| **2. Production architectural fix** | First reduce the harm, then the lasting fix, then the guardrail (a check that stops it coming back). Enterprise Architect answers add the standard, funding or rules that make teams keep it. |
| **3. Key trade-offs** | What the fix costs. It ends with where the fix stops working. |
| **Edge cases and exceptions** | Unusual inputs, race conditions and platform exceptions that change the answer. What to do about each one. |
| **Follow-up** | The next, harder question from the interviewer, with a 2–3 sentence answer. |

Some root-cause sections end with a **worked example**. It puts the scenario's numbers through the maths. Each section ends with a **mini-challenge**. The page ends with an eight-question quiz.

> **Interview tip:** Answer out loud before you read.
> - Spend 30 seconds. Name the resource that fills up first, and put a number on it.
> - Spend two minutes on the fix, in order.
> - Spend 30 seconds on trade-offs.
>
> Interviewers notice if you ask for a bigger server size before you name the real limit.

## WebSockets, push notifications and long-lived connections (Q360–Q367)

### Q360. Heartbeats burn 40 percent of gateway CPU

> **Scenario.** A mobile bank keeps a WebSocket open for each of 5 million active app sessions, to send balance and card alerts. Mobile networks' NAT devices drop quiet connections, so clients send a heartbeat (a small "still here" message) every 15 seconds. That is about 330,000 heartbeat messages a second, against only 2,000 real alerts. Heartbeats now use 40% of gateway CPU and drain phone batteries. How do you choose the heartbeat time, which side should send it, and when would you move alerts to the phone platform's push notifications instead?

> **The idea:** Many connected devices sending small "still here" messages add up to a large load. Choose the gap between them from measurements.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** the bank keeps a line open to every phone. It can then say "you just spent money" at once. The phone network might silently cut a quiet line. So every phone says "still here" four times a minute. There are about 165 of these messages for every real alert. The bank pays for servers, and customers pay with battery power. Almost all of the traffic says nothing.

**The everyday analogy:** think of a car park with many floors. The attendant tows away any car that has not moved for a few minutes. Nobody knows the exact rule. So five million drivers each move their car a little every 15 seconds, all day. They burn fuel just to stay parked. The comparison fails in one place. You can measure the real limit in each car park. For the barriers you own (your load balancer and gateway), you can change the rule yourself.

#### Architectural answer

**1. Root cause / core challenge**

Somebody guessed the interval. Nobody measured it.

- 5,000,000 ÷ 15 s = 333,333 frames (single messages) a second.
- There are only 2,000 alerts a second.
- So there are **about 167 heartbeats for each alert**.

Fifteen seconds is also the default `KeepAliveInterval` in ASP.NET Core SignalR. The default `ClientTimeoutInterval` is 30 seconds.

Three things make it worse:

- **The app handles heartbeats like normal messages.** The server may read each one, check who sent it and write to a presence store (who is online). Then each heartbeat costs as much as a real alert. A protocol-level WebSocket ping is different. The client's network software answers it with a pong (RFC 6455). Your application does no work.
- **Each frame wakes the phone's radio.** The radio stays in a high-power state for some time after every packet. With a 15-second cycle, it is almost always awake.
- **Most of the 5 million connections may be doing nothing useful.** iOS suspends an app soon after it moves to the background (Apple's background-execution docs). Android has Doze, a sleep mode that delays background network use. Google recommends FCM (its push service) instead of your own open connection. So a background app cannot depend on its socket for alerts anyway.

**Alert rate per user:** 2,000 ÷ 5,000,000 means one alert per user about every 2,500 seconds. That is 42 minutes. Each socket is idle more than 99% of the time.

**How to prove it:** profile the gateway (measure CPU for each frame type). Also split sessions into foreground and background. The client sends a flag when it connects.

**2. Production architectural fix**

1. **Move heartbeats into the protocol layer now.** Use WebSocket ping and pong frames, or SignalR's own keep-alive. No application code runs, nothing is written to presence, and nothing is logged for each frame. The cost was the handling code, not the bytes.
2. **Choose the interval by measuring, not by habit:**
   - **Mobile network side:** a NAT device (it shares one public address between many phones) drops idle connections. RFC 5382 asks NATs to keep open TCP connections for at least 2 hours 4 minutes. But mobile network companies often use much shorter timers, so measure. Build a client that adapts. It starts at 60 seconds. It makes the interval longer while connections stay alive. It then stays a safe distance below the longest interval that worked, for each network type (illustrative values).
   - **Your side:** every network step that you own must wait longer than the interval. An Azure Standard Load Balancer rule has a 4-minute idle timeout by default. You can set it up to 100. Front Door closes idle WebSockets after five minutes. It never keeps one longer than two hours.
   - **The maths:** at 120 seconds, 5,000,000 ÷ 120 = about 41,700 frames a second. That is an eighth of today's load. At 240 seconds it is about 20,800 a second.
3. **Decide which side sends:**
   - The **server sends pings** to check that the client is alive. You can change the interval in one place, with no app release. You also free dead sockets. Set `KeepAliveTimeout` in ASP.NET Core, so that a missing pong closes the socket. It is off by default.
   - The **client** sends only when it has its own reason. For example: the app comes back, the network changes, or the app's timer notices silence while a screen is open.
   - **Skip the ping** if real data went through recently. Add jitter (a small random delay), so that clients that reconnected together do not ping at the same moment.
4. **Send alerts by platform push.** Send card and balance alerts through APNs and FCM (the Apple and Google push services). Use Notification Hubs or your own sender. Keep the WebSocket only while the app is on screen showing live data. Close it a short time after the app leaves the foreground.
5. **Put very little data in the push.** Send only a meaningless alert ID and general text. The app gets the details from your API, after it signs in.
6. **Guardrail.** Show two numbers on the real-time dashboard: heartbeat frames per alert, and gateway CPU per 1,000 connections. Set an alert threshold.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Protocol-level pings | Get most CPU back. No app change. | You need ping and pong metrics to see which connections are alive. |
| Longer interval that adapts | Far fewer frames. Longer battery life. | You notice dead connections more slowly. |
| Push for background alerts | Only foreground users need sockets. | Delivery is not guaranteed. Another company is in the path. Message size is limited. |

**Where this stops working:** some products need guaranteed, ordered delivery in under a second to a background phone. Push cannot do that. When a device is offline, APNs stores only one undelivered notification for each app.

Then you need a lasting alert inbox. The app reads it when it opens. Push is only a small signal to open it.

**Edge cases and exceptions:**

- **A socket dies silently when the network changes.** After a move from Wi-Fi to mobile data, the socket looks alive until a ping fails. Instead, reconnect when the operating system reports a network change.
- **Heartbeats line up after a mass reconnect.** A deploy may reconnect a million clients in the same second. Their pings then stay in step and arrive in big bursts. Make the first interval after each connect a random length.
- **Normal-priority push during Doze.** FCM may delay normal-priority messages on a sleeping Android device. Card-fraud alerts need high priority, and the user must see them. If not, FCM may lower their priority.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team asks "was this you?" and wants an answer within 30 seconds. Can push do that?
>
> **Quick answer:** Usually, but there is no guarantee. Send a high-priority push that the user sees, with an expiry time. If the app has not confirmed it within, say, 20 seconds (illustrative), also send an SMS or an in-app fallback. Measure the time from sending to confirmation on each platform, not just the time to send.

> 🔗 **Go deeper:** [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service) · [Q159. Award show needs connections not requests modelled](#perf-m04/h-q159-award-show-needs-connections-not-requests-modelled) · [Q70. Breaking-news pushes that arrive 40 minutes late](#perf-m02/h-q70-breaking-news-pushes-that-arrive-40-minutes-late)

### Q361. New gateway pods sit idle beside overloaded ones

> **Scenario.** During a celebrity livestream, a social app's WebSocket gateway grew from 40 to 80 pods. The first 40 pods stayed at 90% CPU, and the new ones stayed at 5%. Connections last for hours, so the load balancer sends only new connections to new pods, and existing users never move. Message delivery p99 on busy pods reached 4 seconds. How do you balance long-lived connections after scaling out, and what does it cost to force some clients to reconnect?

> **The idea:** A load balancer chooses a server only when a connection opens. New servers get no share of the connections that are already open.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** a big livestream started, and the app added 40 new servers. Almost nobody moved to them. People who were already connected stayed on the old, overloaded servers. Their messages arrived seconds late. The new servers cost money and did nothing.

**The everyday analogy:** a post office opens ten extra counters at Diwali. But people who already hold a ticket for the old counters stay in their queue. Only people who arrive later use the new counters, and few arrive later. The comparison fails in one place. A clerk can ask tickets 40 to 80 to move to counter 12. But each person who moves must show their ID again. If everyone moves at once, a new queue forms at the ID desk.

#### Architectural answer

**1. Root cause / core challenge**

A load balancer shares out **connections when they open**. It does not share out work later. Connections last for hours, but new servers are added in minutes. So the new pods (server copies) get only the few new connections.

**The maths, with illustrative inputs.**

- Say the 40 old pods hold 1.6 million connections. That is 40,000 each.
- Each hour, new connections equal 2% of the total.
- Suppose every new connection went to the new pods.
- They would still need about 25 hours to hold half the load.

Meanwhile, each old pod runs at 90% CPU. Waiting time grows as ρ ÷ (1 − ρ), where ρ is how busy the server is. At 0.9 the result is 9.

At 0.5 it is 1. So requests on the old pods queue nine times as much as at half load. The 4-second p99 (99% of messages are faster) comes from full send queues, not slow code.

Two finer points:

- **Scaling on average CPU hides the problem.** The average across 80 pods is (40 × 90 + 40 × 5) ÷ 80 = 47.5%. The autoscaler thinks its job is done. It may even remove pods.
- **Fan-out makes the imbalance worse.** Fan-out means one message is sent to many people. In a livestream, one comment goes to every viewer's socket. The pod with the most viewers of that stream does the most sending, whatever its connection count.

**How to prove it:** compare connections, send-queue length and delivery p99 for each pod. You may see two separate groups, half busy and half idle. That confirms the cause.

**2. Production architectural fix**

1. **Move the extra clients off, slowly.** Each busy pod works out how far it is above the target. For example, 40,000 − 20,000 = 20,000. It then asks clients to reconnect at a controlled speed. It sends an application "reconnect" message and does not just cut the socket:
   - The message includes a random delay, such as 0 to 120 seconds (illustrative).
   - The pod accepts no new connections while it is above target.
   - Set the speed by what the **reconnect path** (sign-in and state loading) can handle. Say 400 reconnects a second across all pods (illustrative). Then 800,000 moves take about 33 minutes. Start with the clients that cost the most, such as viewers of the popular stream.
2. **Make reconnects cheap.** Then rebalancing is a normal task, not a crisis:
   - A **resume token** lets the new pod restore subscriptions without a full sign-in. It is signed and short-lived. It holds the user, the subscriptions and the last message number seen.
   - The client **replays from that number** using the stream's buffer (recent messages kept in memory). So it misses nothing.
   - **TLS session resumption** on the gateway reduces the cost of setting up the secure connection again.
3. **Send new connections to the least busy pod.** At the gateway, pick the pod with the fewest connections. Or use a connection broker that chooses a pod when the client first asks to connect. Random or round-robin (in turn) choice leaves new pods under-filled.
4. **Scale on what fills up.** Scale on connections per pod and send-queue length, not average CPU. Add pods earlier, before a planned event, because moving connections later is expensive.
5. **Think about a managed service.** With Azure SignalR Service or Web PubSub, client sockets end at the service. Your app servers only process messages. Adding your own pods then does not leave client sockets stuck on old ones. Check the current docs for how the service balances across its own units.

**3. Key trade-offs**

| Approach | Gain | Cost |
|---|---|---|
| Wait for clients to leave naturally | Clients are not disturbed | Hours of imbalance and 4-second p99s |
| Force reconnects at a controlled speed | Balance in tens of minutes | Load on sign-in and state. A short gap for each client. |
| Resume tokens and replay | Cheap moves with nothing lost | You must sign tokens and keep a replay buffer for each stream |
| Managed real-time service | Your pods no longer hold the sockets | Cost per unit. Less control over where clients go. |

**Where this stops working:** the reconnect path (token checks and state loading) may already be near its limit. Then forced moves only move the 4-second p99 to sign-in. Instead, add pods before planned events. Move clients only as fast as the spare capacity of the slowest dependency allows.

**Edge cases and exceptions:**

- **Clients that ignore the reconnect message.** Old app versions may not understand it. Wait for a while, then close their sockets with a normal close code. Their own retry with back-off (waiting longer each time) then controls the speed. So check that it has jitter.
- **The problem is the popular stream, not the number of connections.** One pod may hold 70% of the celebrity's viewers. Then equal connection counts still leave it busy. Deliberately spread viewers of large streams across pods. Send each message once to each pod, not once per socket from one place.
- **Removing pods causes the opposite problem.** When the event ends, scaling in removes pods that hold connections. Drain them first (move clients off slowly). If you do not, you cause a reconnect storm on the way down.

#### Follow-up question and quick answer

> **Follow-up:** Why not have the load balancer close connections after a set age, so they rebalance by themselves?
>
> **Quick answer:** A maximum connection age is a good background rule, and Front Door already limits WebSockets to two hours. But it acts on age, not on imbalance, so it also moves healthy clients on idle pods. Use it for slow background turnover with jitter, and move clients off busy pods yourself during events.

> 🔗 **Go deeper:** [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [The long-lived connection problem](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8) · [Q246. Conntrack table fills on WebSocket gateway nodes](#perf-m05/h-q246-conntrack-table-fills-on-websocket-gateway-nodes)

### Q362. Every gateway deploy triggers a reconnect storm

> **Scenario.** A live-auction marketplace holds 1.2 million WebSocket connections across 30 gateway pods and releases twice a day. A rolling update closes all 40,000 connections of a pod at once. Clients reconnect at once, sign in again and reload auction data. So each release pushes login and state-service p99 above 2 seconds for three minutes, and bids made during reconnect are lost. How do you drain connections, spread reconnects and restore data cheaply so bidders never notice a release?

> **The idea:** Closing a server drops all its connections at once, and they all return together. Move clients off slowly instead.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the auction site updates its software twice a day. Each update disconnects 40,000 bidders at once. They all rush to sign in again and reload their auctions at the same moment. Sign-ins become slow. Some bids made during the rush are lost. On an auction site, that means lost money and angry sellers.

**The everyday analogy:** a loudspeaker announces a change of railway platform. All 40,000 passengers run over the same footbridge at once. The bridge jams, and some drop their luggage. Instead, announce it one coach at a time and keep the luggage on the train. Then the move is calm. The comparison fails in one place. At the station, passengers move only once. Here, each pod in the rolling update makes its own announcement. So the "platform change" happens 30 times in each deploy.

#### Architectural answer

**1. Root cause / core challenge**

Three design gaps meet in one deploy:

1. **Sudden close.** The pod exits when it gets SIGTERM (the stop signal). It drops 40,000 connections in the same second. Kubernetes gives a pod 30 seconds by default to stop. That is not enough to move off hours-long connections, even if the code tried.
2. **Costly reconnects at the same moment.** Every client retries at once, with no jitter (random delay). Each one does a full sign-in and a full load of auction state.
3. **No delivery guarantee for bids on the way.** A bid sent on a dying socket gets no confirmation. It has no idempotency key (an ID that makes a repeat send safe). So the client cannot know if it is safe to send it again.

**The maths.** 40,000 clients reconnect in about a second. Each does one sign-in and one state load. That is 40,000 requests a second on sign-in and on state.

Say those services are built for a normal 1,000 a second (illustrative). Then they see 40 times their load in the first seconds. The queues take minutes to empty.

So p99 stays above 2 seconds for three minutes. This repeats for each of the 30 pods.

**How to prove it:** put the pod shutdown times on the same graph as sign-in and state-service request rates. Also count bids that the client sent but the server never received.

**2. Production architectural fix**

1. **Drain (move clients off slowly). Do not just drop them.**
   - A `preStop` hook (a step that runs before shutdown) marks the pod as not ready. So it gets no new connections. The hook then waits for the endpoint list to update.
   - The pod then sends each client an application "reconnect" message with a **random delay**. The delays spread over a time window, for example 0 to 120 seconds (illustrative). 40,000 ÷ 120 is about 333 reconnects a second, not 40,000.
   - Increase `terminationGracePeriodSeconds` to cover the window plus some spare time. Set `maxUnavailable` so only one pod updates at a time.
2. **Make reconnects cheap.**
   - **Resume token.** When a client connects, give it a short-lived signed token. It holds the user, the auctions they follow and the last event number. On reconnect, the gateway checks the token itself. It does not call the sign-in service.
   - **Send only the changes.** The client asks for "events since number N". The state service answers from a ring buffer (recent events kept in Redis) for each auction. So the reply is a few events, not the full auction.
   - **SignalR stateful reconnect** (.NET 8 and later) stores and resends messages on both sides after a short network break. By default the buffer is 100,000 bytes per connection. It helps with short drops more than deploys, because it resumes on the same server process.
3. **Make bids safe to send again.** The client creates an idempotency key for each bid. The server confirms each bid. If no confirmation arrives, the client sends it again after reconnecting. The server uses the key to remove duplicates.
4. **Or move the sockets off your pods.** With Azure SignalR Service in default mode, client connections end at the service. During a graceful shutdown it can **move** clients to another app server. The setting is `GracefulShutdownMode.MigrateClients`, with a 30-second default timeout. Then a deploy of your app servers does not disconnect bidders at all. Test it against what your hub keeps in memory.
5. **Guardrail.** The deploy pipeline waits before it updates the next pod. It waits until the reconnect wave from the last pod is over. You know this when sign-in p99 is back to normal.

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
| Drain with random delays | Steady reconnect rate | Each deploy takes longer: 30 pods × drain window |
| Resume tokens | No sign-in call on reconnect | You must sign tokens. A cancelled user stays valid until the token expires. |
| Replay only the changes | Very small reloads | A ring buffer for each auction, and a full load as backup |
| Managed service moves clients | Clients stay connected during app deploys | Cost per unit. The service's own maintenance still disconnects. |

**Where this stops working:** a popular auction may be about to close. Even with a 120-second window, some bidders are away at the worst moment. Do not deploy the gateway for auctions that close within the drain window. Or put those bidders on pods that are not being updated.

**Edge cases and exceptions:**

- **A blocked user with a valid resume token.** The token still works after sign-out until it expires. Keep its life to a few minutes. On reconnect, check a block list before allowing bids.
- **The replay buffer is not long enough.** A bidder who was away too long misses some events. The event numbers show the gap. Load the full auction state for that client only.
- **Node pool upgrades.** Upgrading the machines also removes pods, with its own timeout. Use a pod disruption budget (a limit on how many pods can go at once) and the same drain hook. If not, the platform upgrade causes the reconnect storm.

#### Follow-up question and quick answer

> **Follow-up:** Why not use blue-green for the whole gateway fleet (build a second copy, then switch everyone over)?
>
> **Quick answer:** A switch moves all 1.2 million connections at once, so it is the biggest possible reconnect storm. Blue-green helps only if old connections stay on the old copy until they end, or are moved slowly. Then it is just a slower form of the same drain.

> 🔗 **Go deeper:** [Q220. Reconnect storm after failover pins database CPU](#perf-m05/h-q220-reconnect-storm-after-failover-pins-database-cpu) · [Q229. Chat gateway in Go OOMKilled at reconnect peaks](#perf-m05/h-q229-chat-gateway-in-go-oomkilled-at-reconnect-peaks) · [Scaling WebSockets](#sd-scaling/h-scaling-websockets)

### Q363. Presence updates outnumber messages fifty to one

> **Scenario.** A messaging app with 60 million daily users shows each contact's online status live. The average user has 250 contacts, and status changes about 40 times a day as the phone sleeps and wakes. So presence (online status) creates 50 times more fan-out traffic than chat messages, and it is now the biggest cost in the real-time layer. Which status changes do you push, which do you fetch only when a screen is open, and how old can "online" safely be?

> **The idea:** Sending every status change to every contact costs far more than the messages. Send it only to people who are looking.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every time a phone wakes or sleeps, the app tells all of that person's contacts. Most contacts are not even looking at that name at that moment. So the app spends more on "online" and "offline" notices than on the messages people send.

**The everyday analogy:** an office has an in-and-out board at reception. Here, when someone steps out for tea, reception also phones all 250 colleagues to tell them. It phones them all again when the person returns. Nobody asked, and most were busy. A board that people check when they need someone would be enough. The comparison fails in one place. In an office, "out for tea" is a real fact. On a phone, "offline" often means only that the screen slept for 30 seconds. So many notices are already wrong when they arrive.

#### Architectural answer

**1. Root cause / core challenge**

Presence (who is online) uses **fan-out on write to everyone**. That means each change is sent to all contacts at once. But few people read it.

**The maths:**

- 60,000,000 users × 40 changes = 2.4 billion changes a day.
- × 250 contacts = **600 billion fan-out events a day**.
- 600,000,000,000 ÷ 86,400 seconds = about 6.9 million deliveries a second on average. Peaks are higher.

Most of that is wasted:

- **People who are not online.** Contacts who are not connected get nothing useful, or the event waits in a queue for them.
- **People who are online but not looking.** Only someone on the chat list or in that conversation sees the green dot. At any moment that is a small part of the 250 contacts.
- **Flaps** (quick off-and-on changes). Sleep and wake often reverse within seconds. So the pair "offline, online" is pure noise.

**How to prove it:** take a sample of presence events. For each delivery, record whether that contact was visible on the receiver's screen. This share is the "rendered ratio". It is the useful part of the cost.

**2. Production architectural fix**

1. **Debounce at the source** (wait before reporting a change). Do not publish "offline" until the connection has been gone for a waiting time, for example 30 to 60 seconds (illustrative). A sleep and wake inside that time publishes nothing. "Online" can be published at once. This removes most flaps before any fan-out.
2. **Send only to subscribers, not to all contacts.** Send presence only to people who are interested now:
   - A screen with contacts opens (the chat list or a conversation). The client **subscribes** to the presence of the visible contacts. It unsubscribes when the screen closes or the app goes to the background.
   - When it subscribes, the client **fetches** the current state in one combined call. Then it gets updates only while it is subscribed.
   - Each change now goes to the current subscribers, usually a few, not to 250.
3. **Choose what to push, by level:**
   - **Push at once:** online and offline changes for contacts in the open conversation, and "is typing" signs there.
   - **Fetch on open, then push while visible:** the chat list.
   - **Never push:** "last seen" for contacts not on screen. Fetch it when the profile opens.
4. **Store presence cheaply.** Keep one key per user in Redis with a TTL (expiry time). The gateway refreshes it when the connection is active, not from client heartbeats. When it expires, the user is offline after the waiting time.
5. **Agree how old the status may be.** "Online" may be up to about 60 seconds old (illustrative). "Last seen" may be minutes old. Show "online" only when you are confident. If not, show "recently".
6. **Guardrail:** track presence events per chat message, and the rendered ratio. Alert if either one moves away from normal.

**The effect, with illustrative inputs:**

- Suppose debouncing removes 60% of changes.
- Suppose subscriptions cut receivers from 250 to an average of 3.
- Deliveries become 2.4 billion × 0.4 × 3 = 2.9 billion a day.
- That is about 33,000 a second, down from 6.9 million. It is about 200 times less.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Delay "offline" | Removes flaps | People still show "online" for a short time after leaving |
| Subscribe only while viewing | Traffic follows what people look at | Subscribe and unsubscribe traffic when screens change, and a fetch on open |
| Fetch "last seen" only when asked | No push at all | One read per profile view, and it may be old |
| Rough states ("recently") | Honest when you are not sure | The product team must accept less detail |

**Where this stops working:** a large group or community screen may show "17,000 online". Subscribing to each member causes the same fan-out problem the other way round. Instead, keep one counter per group. It is approximate and refreshed every few seconds.

**Edge cases and exceptions:**

- **Privacy settings.** A user who hides their presence must also be left out of subscription replies and counts. Enforce this in the presence service, not in the client. If not, a changed client can still read it.
- **Users with several devices.** A user is online if any device is connected. Store presence for each device and combine them with "any". If not, a sleeping phone marks a desktop user as offline.
- **Subscriptions left behind.** A client that crashes without unsubscribing leaves old subscriptions. Link each subscription to the connection, so it ends when the socket closes.

#### Follow-up question and quick answer

> **Follow-up:** The product team says the green dot keeps users active. They want it correct to the second. What do you say?
>
> **Quick answer:** Show them the cost. Second-level accuracy for every contact costs millions of deliveries a second, but for the open conversation it costs almost nothing. Offer the second, A/B test the chat list with a short delay, and let real usage data decide.

> 🔗 **Go deeper:** [Deep dive 6 · Presence without storms](#sd-case-chat/h-deep-dive-6-presence-without-storms) · [Receipts, presence and typing (the hidden load)](#sd-case-chat/h-receipts-presence-and-typing-the-hidden-load)

### Q364. Five idle timeouts silently drop adviser price streams

> **Scenario.** A wealth manager streams live share prices to 9,000 advisers' desktops. Each stream passes through five timeouts. A branch proxy closes quiet connections after 60 seconds, and two firewall layers are set to 5 and 30 minutes. Then there is a cloud load balancer and the app's own 10-minute timeout. The shortest one drops the connection silently, and clients notice only when no price arrives. On a quiet day, 6% of advisers trade on prices more than a minute old. What company standard do you set for timeouts, keepalives (small messages to keep a connection open) and detecting old data?

> **The idea:** Silence can mean nothing changed or the connection is dead. A regular heartbeat shows which one it is.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** advisers' screens show live prices. The connection from the data centre to the desk passes five devices. Each one disconnects if the line is quiet for too long. On a calm day, one device disconnects without saying so. The screen still shows the last price as if it were current. Advisers then trade on old prices. This harms clients and breaks rules. It is not only a technical problem.

**The everyday analogy:** in an old hotel, a room-service tray passes through five corridor doors. Each door locks after its own quiet time. Nobody tells the kitchen when a door locks. The guest just thinks the kitchen has no order. The comparison fails in one place. A hungry guest will phone down in the end. A price screen never gets hungry. It shows the last price with full confidence, until someone builds a way for it to notice silence.

#### Architectural answer

**1. Root cause / core challenge**

**The problem is that "no tick" (no price update) has two meanings.** It can mean the price has not changed. Or it can mean the connection is dead. Without a heartbeat (a regular "still here" message), the client cannot tell which.

On a quiet day, many instruments do not change for over a minute. So the 60-second branch proxy closes quiet streams. It drops them silently, with no TCP reset and no close message.

The client keeps a dead connection that shows frozen prices.

Five teams set five timeouts, and nobody owns the **whole path**. Cloud defaults add to it:

- An Azure Standard Load Balancer rule has a **4-minute** idle timeout by default. You can set it from 4 to 100. It drops idle connections silently unless you turn on TCP reset on idle.
- Azure Firewall's TCP idle timeout is **4 minutes**, and you cannot change it yourself. Support can raise it to 15 minutes for inbound and outbound traffic. They cannot do this for east-west traffic (between your own networks). If either "firewall tier" is Azure Firewall, its real value is not the 5 or 30 minutes on the diagram.

**The maths:** 6% of 9,000 is 540 advisers who trade on prices more than a minute old. A heartbeat that keeps every stream alive costs almost nothing. 9,000 ÷ 20 seconds = 450 small frames a second for all advisers together.

**How to prove it:** run a test stream from each branch. Keep it silent for 55, 65 and 300 seconds. Record which streams survive.

**2. Production architectural fix**

**At once (days):** release a client watchdog (a timer that checks for messages). Suppose no price or heartbeat arrives for two heartbeat intervals. Then the client turns the prices grey, shows their age and blocks one-click trading. It stays like this until it reconnects and reloads. This stops the harm before any network change.

**The standard (owned by the architecture board, and also signed by network engineering and trading risk):**

1. **Application heartbeats from server to client, along the whole path.** Every streaming service sends a heartbeat. The interval is at most half the shortest idle timeout on any supported path. With a 60-second proxy, that means 25 seconds or less. TCP keepalives are not enough, because a proxy ends the TCP connection. Microsoft's Load Balancer guidance says the same. Use application-level keepalives when a proxy is in the path.
2. **Every message has a sequence number and a time from the source.** The client looks for gaps. A missed number means it must reload. The screen shows how old the price is, not only its value.
3. **"Too old" is a business rule, not a network rule.** For each type of asset, decide how old a price may be before it is marked stale. Also decide when trading is blocked. The compliance team approves these limits.
4. **A timeout ladder.** Write down the idle timeouts for each path. They must get longer from the client inwards. Devices should fail openly where they can. Turn on TCP reset on idle on load balancer rules. Prefer devices that send a reset to devices that drop silently.
5. **A list of paths.** Every streaming path is recorded with each step and its timeout. If any timeout changes, a test runs for the streams that use that step.

**Guardrail:** a test runs every night from each branch. It keeps a stream quiet for longer than each recorded timeout. It checks that heartbeats keep the stream alive, and that the watchdog acts when they stop.

**How to measure success:**

- The share of trades made on prices older than the stale limit. It is 6% today. The target is below 0.1% (illustrative).
- The 99th-percentile age of the price when an order is entered.
- The number of reconnects started by the watchdog, per adviser per day.

**Rollout:**

1. Client watchdog first (weeks).
2. Then server heartbeats in each streaming service.
3. Then the list of paths and matching timeouts, branch by branch.
4. Last, make the standard a required design review check for any new streaming service.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Client watchdog and "stale" screen | Harm goes down at once | Advisers see grey prices, so the screen must explain it clearly |
| Application heartbeats | Work through any proxy | Every service must add them. Very little traffic. |
| Make every timeout longer | Fewer drops | Firewalls hold connections longer. Silent drops still happen. |
| Timeout ladder and path list | Failures are predictable | Teams must work together to manage it |

**Where this stops working:** some branch proxies hold streamed data and send it in groups. Then heartbeats arrive late, all together, and the watchdog raises false alarms. The stream must then avoid the proxy. For example, use a direct route or a separate streaming address. Changing timers will not fix it.

**Edge cases and exceptions:**

- **Trading halts and closed markets.** A halted instrument correctly has no updates for hours. The heartbeat must carry the instrument's status. Then the screen shows "halted", not "stale".
- **Laptop sleep and VPN reconnects.** After waking, the socket may look open but be dead. Force a heartbeat check and a reload after every wake or network change.
- **Wrong desktop clocks.** Comparing the server's time with a wrong desktop clock can give a negative or huge price age. Work out the age from the time since the last message arrived. Use the server times only for display.

#### Follow-up question and quick answer

> **Follow-up:** The network team asks why they should not just raise the branch proxy timeout to 30 minutes.
>
> **Quick answer:** It helps on quiet days, but silent failure is still possible. Another device, a failover or a sleeping laptop can still leave frozen prices with no warning. What protects clients is detecting old prices on the screen. Timeouts only change how often that happens.

> 🔗 **Go deeper:** [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling) · [Order books and matching engines](#fin-matching-engine)

### Q365. Order tracking polls 600,000 times a second

> **Scenario.** At dinner peak, a food-delivery marketplace's app asks for order status every five seconds for 3 million active orders. That is 600,000 requests a second, and 97% of answers say nothing changed. So this polling now costs more than checkout. Product wants courier locations updated every second, which would make load five times higher. Should you move to Server-Sent Events, WebSockets or platform push? How many open connections does each need, and what happens when the app goes to the background?

> **The idea:** Asking again and again mostly returns "no change". Send an update only when something happens.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** three million hungry customers' phones ask "is my food coming?" every five seconds. 97 times in 100, the answer is "no change". All this asking now costs more than taking the orders. The product team wants the courier's dot to move every second. Done the same way, that would mean asking five times as often.

**The everyday analogy:** children in the back of a car ask "are we there yet?" every five seconds. The driver says "no" almost every time and gets more tired. It is easier if the driver calls out the places as they pass. The comparison fails in one place. A child may fall asleep, like an app that goes to the background. The driver cannot keep calling out places then. Instead, the driver leaves a note (a push notification) for when the child wakes.

#### Architectural answer

**1. Root cause / core challenge**

With polling (asking again and again), every request is a check for changes. 3,000,000 ÷ 5 seconds = 600,000 requests a second. 97% of them (582,000 a second) return nothing new. At a 1-second interval, it would be 3,000,000 requests a second.

The real information is small. An order changes status only a few times. A courier's position matters only while the customer is looking at the map. So both costs should depend on **who is looking**, not on the number of orders.

**Connections needed for each choice:**

- **Polling:** no connections stay open. But the request rate is active orders ÷ interval, even if nobody is looking (when the app polls in the background).
- **SSE** (Server-Sent Events, a one-way stream from the server) **or WebSockets:** one open connection for each **tracking screen on view**, not for each order. Say 20% of active orders have the screen open at peak (illustrative). That is 600,000 connections.
- **Platform push:** you keep no connections. The phone's operating system keeps one connection per device to APNs (Apple) or FCM (Google).

**What happens in the background:** iOS suspends an app soon after it leaves the screen. Android's Doze (sleep mode) delays background network use. So an SSE or WebSocket connection stops working in the background. Background status updates **must** use push, whichever streaming choice you make.

**2. Production architectural fix**

1. **Quick win: make "no change" cheap.** Give each order a version number. The app sends it back with each request (`If-None-Match`). The API checks the version in Redis and replies 304 (not changed). It does not touch the order database. This lowers the cost of each poll while you build the stream.
2. **While the app is on screen: stream over WebSockets.**
   - **Why not SSE:** SSE is simpler and one-way, which fits. But Azure Front Door does not support Server-Sent Events. If Front Door is your edge (entry point), SSE needs a separate path.
   - **Front Door limits:** it supports WebSockets. It has a 5-minute idle timeout, a 2-hour maximum connection life and up to 1,000,000 open connections per profile. 600,000 fits, with a little room.
   - **Managed option:** Azure Web PubSub. 600,000 connections at 1,000 per unit is 600 units. That needs Premium_P2 (P2 instances go up to 1,000 units). Check the current tiers.
3. **Courier location: send less than the product team asked for, and show more.**
   - The courier app sends its position every 3 seconds (illustrative) to a topic (channel) for that order.
   - The customer app moves the dot smoothly along the route between updates. So it moves every second on screen.
   - Outgoing traffic: 600,000 viewers ÷ 3 seconds = 200,000 tiny frames a second. Compare that with 3,000,000 polls a second, each a full HTTP request.
4. **Background: push only when the status changes.** "Courier picked up" and "arriving" go through APNs and FCM. On iOS, a Live Activity (a live card) can show the order on the Lock Screen. It is updated by ActivityKit pushes, and the system limits how many you get per hour. Priority-5 updates do not count towards that limit. So send positions at priority 5 and key stages at priority 10.
5. **Resume:** when the app comes back to the screen, it fetches the current state once. Then it opens the stream again.
6. **Guardrail:** put these on a dashboard: connections per active order, frames per connection, and the share of polls still coming from old app versions.

**3. Key trade-offs**

| Choice | Connections at peak | Strength | Weakness |
|---|---|---|---|
| Polling with 304s | 0 | Simple. Works everywhere. | Load grows with orders × frequency |
| SSE | About 600,000 (illustrative) | One-way, simple, plain HTTP | Does not work through Front Door |
| WebSockets | About 600,000 (illustrative) | Two-way. The edge supports it. | You must track connections and handle reconnects |
| Platform push | 0 of yours | Works in the background | No delivery guarantee. Limits per hour. No 1-second updates. |

**Where this stops working:** maybe most customers wait with the app in the background, watching the Lock Screen. Then the on-screen stream carries little traffic, and the cost moves to push limits. In that case, design the Lock Screen view first (Live Activities or an ongoing notification). Streaming comes second.

**Edge cases and exceptions:**

- **Old app versions keep polling.** Some installed apps will poll every 5 seconds for months. Give them the cheap 304 reply. At peak, send them a "poll interval" hint from the server to slow them down.
- **Jumpy courier GPS.** Moving smoothly between noisy points makes the dot jump backwards. On the server, fit each position to the route before sending it.
- **Several devices for one order.** A family may watch one order on three phones. Send each update to all subscribers of the order's topic. Do not store only one connection for each order.

#### Follow-up question and quick answer

> **Follow-up:** Why not use long polling (the server holds each request until there is news)? It needs no new infrastructure.
>
> **Quick answer:** Long polling reduces empty replies, but every update still needs a new HTTP request. Each waiting request also holds a connection. It is a good backup for clients that cannot keep a WebSocket, but it is not cheaper for 1-second courier updates.

> 🔗 **Go deeper:** [Real-time: polling, long polling, SSE, WebSockets and WebTransport](#sd-networking/h-real-time-polling-long-polling-sse-websockets-and-webtransport) · [Q297. Aggregator polling is 70 percent of open-banking traffic](#perf-m06/h-q297-aggregator-polling-is-70-percent-of-open-banking-traffic)

### Q366. Nine apps run nine real-time gateways

> **Scenario.** A social media group has nine apps, each with its own real-time system. Three use a managed WebSocket service, four run their own gateways on AKS and two use a supplier's platform. Together they hold 40 million connections at peak. Cost per million connection-hours differs six times. Two apps failed during the same global event, because each was sized only for its own peak. The CTO wants one platform. How do you compare managed and self-run options on connections per server, sending delay and cost at peak? How do you move without a reconnect rush?

> **The idea:** A shared platform saves spare room only when peaks happen at different times. Size it for the events that hit every app together.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** nine related apps each built their own system for live updates, at very different costs. During one worldwide event, all nine got busy at once. Two failed, because each had planned only for its own busy times. The CTO wants one shared system. But moving 40 million live connections is risky too.

**The everyday analogy:** nine homes in one housing society each run their own diesel generator. Each is sized for that home's busiest evening. On the night of a cricket final, every home is busy at once, and two generators trip. One shared generator is cheaper per home, if it is big enough for the night everyone watches the final. The comparison fails in one place. Electricity is all the same, but a live connection holds state (information about the session). So moving a home to the shared supply means a short power cut that you must plan.

#### Architectural answer

**1. Root cause / core challenge**

The problem was not small gateways. It was **peaks at the same time**. Sharing capacity saves spare room only when peaks happen at different times.

In a global event they happen together. So the shared platform must be sized for the **combined** event peak. You cannot add up normal peaks and assume they will not overlap.

The sixfold cost difference is probably three different things measured in three ways. Compare all options with one benchmark (the same test):

- **Connection density:** connections per unit of money, with the same idle heartbeat. Managed services measure this directly.
  - Azure Web PubSub and SignalR Service give 1,000 connections per unit.
  - A Standard or Premium_P1 instance has up to 100 units.
  - A Premium_P2 instance has up to 1,000 units (1 million connections).
  - **40 million connections means at least 40 P2 instances at full size.** So you must also split users across instances.
- **Fan-out latency at peak:** the p99 time from publishing a message to writing it to the socket. Measure broadcast (everyone), group and one-to-one sends.
  - Web PubSub's published benchmark defines throughput as the rate at which 99% of messages arrive within 1 second.
  - The cost of routing differs a lot by pattern. At 1,000 units, broadcast reaches 3 million outgoing messages a second. One-to-one sends through the REST API reach 180,000 a second.
- **Cost at peak:** cost per million connection-hours **and** cost per million delivered messages. Include people, on-call work and the edge. Front Door holds up to 1,000,000 open WebSocket connections per profile. So a self-hosted system behind Front Door also needs many profiles.

**How to prove it:** build one load-test tool. Use one mix of messages, taken from a replay of the global event. Run it against each option at 1x and 3x of the combined peak. Report the three numbers above.

**2. Production architectural fix**

1. **Measure the nine systems as they are (four to six weeks).** Run the test tool on all nine. The result is a table of density, p99 fan-out for each pattern, and full cost.
2. **Set the platform standard.** The platform team owns:
   - one client SDK (library for apps) with reconnect, jitter, resume tokens and replay by sequence number
   - one server-side publish API, so apps do not care what is behind it
   - **capacity sized for the combined global-event peak plus spare room**, planned with a shared event calendar.
3. **Choose by workload, not by habit.** A likely result is a managed service for most apps. Its density and operations are good enough, and someone else patches it. Self-hosted on AKS, behind the same SDK, is better only for the largest broadcast-heavy app. Choose it only if the benchmark shows a clear cost advantage at its size.
4. **Move when clients reconnect anyway, never by one switch.**
   - A new app version includes the shared SDK. It gets its server address from remote settings when it connects.
   - Move groups of users when they would reconnect anyway: when they open the app, when the network changes, or when a connection reaches its age limit. Start with 1%, then 5%, 25% and 100%.
   - Limit moves per minute to what the new platform's connect path (sign-in checks and restoring subscriptions) can handle.
   - Keep both platforms running until few users are on old app versions. Stop moving users before planned global events.
5. **Funding and rules.** The CTO's architecture forum decides the standard. Each app pays a charge per million connection-hours and per million messages. So the platform's unit costs can be seen and compared with the old systems.

**How to measure success:**

- cost per million connection-hours (target: close to the best of today's nine)
- p99 fan-out at the next global event
- the share of successful connections during the move
- no real-time incidents at the next shared peak.

**3. Key trade-offs**

| Option | Strength | Risk |
|---|---|---|
| All managed | No gateway operations. Fast scaling by adding units. | Users must be split across instance limits. Cost per unit at 40 million. |
| All self-hosted | Lowest unit cost at very large size, if run well | Needs a strong team. Edge limits. Every failure is yours. |
| Managed plus one self-hosted, with one SDK | Fits each workload | Two back ends to run and test |
| Keep nine | No migration | The shared-peak failure will happen again |

**Where this stops working:** the apps may treat messages very differently. One keeps ordered chat history. Another sends reactions that may be lost. Then one SDK can offer only what all apps have in common. In that case, share the infrastructure and the reconnect rules, but let each app keep its own protocol on top.

**Edge cases and exceptions:**

- **The vendor contract.** The two vendor-hosted apps may have a minimum contract term that lasts longer than the move. Put contract end dates in the plan. If not, you pay for two platforms for a year.
- **Region and data location.** A shared platform in one region may break one app's promise about where data stays. Split instances by region from the first day.
- **Slow SDK adoption.** The move goes only as fast as users update their apps. So plan to run the old systems, made smaller, for months.

#### Follow-up question and quick answer

> **Follow-up:** The finance team asks why the shared platform needs more capacity than any single app ever used.
>
> **Quick answer:** Because the failure happens when all nine apps peak together. Show the replay of the global event: the combined peak sets the size. The saving comes from one team, one edge and one pool of spare capacity, not from smaller capacity.

> 🔗 **Go deeper:** [Managed vs self-managed WebSockets](#sd-case-chat/h-managed-vs-self-managed-websockets) · [Geode, deployment stamps and active-active](#dp-geode-stamps) · [Q159. Award show needs connections not requests modelled](#perf-m04/h-q159-award-show-needs-connections-not-requests-modelled)

### Q367. Stale device tokens waste 40 percent of push sends

> **Scenario.** A retail group's 22 brands each run their own push-notification system, together sending 400 million offer and order alerts a week. An audit finds that 40% of device tokens belong to removed apps or old devices, so two alerts in five are wasted. The brands with the most old tokens are throttled the most, and order-sending alerts wait behind marketing campaigns. How do you build a shared push platform that cleans tokens, has priority lanes and limits per brand? How do you measure delivery time from start to end?

> **The idea:** Old device addresses waste sends and capacity. Clean them using the provider's replies, and give urgent messages their own lane.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group's brands send hundreds of millions of phone notifications a week. Two in five go to phones that no longer have the app. Worse, "your parcel is out for delivery" messages wait behind sale adverts. Customers miss the important messages. The group also pays to send messages that nobody can receive.

**The everyday analogy:** a festival greeting-card mailing where 40% of the addresses are for people who moved years ago. The post office slows down a sender whose cards keep coming back. Urgent parcel notes sit in the same sack as the adverts. The comparison fails in one place. The post office never tells you who moved, but push providers do. They answer each failed send with a "this token is gone" code. The waste exists only because nobody acted on these replies.

#### Architectural answer

**1. Root cause / core challenge**

Three problems share one pipeline:

1. **Nobody acts on the providers' replies.** A device token is the address of one app install for push messages.
   - APNs replies 410 with the reason `Unregistered` when a token is no longer active for the app. It also sends the time when it confirmed this.
   - FCM replies `UNREGISTERED` (or `INVALID_ARGUMENT` when the message itself is valid) for a registration that will never work again.
   - Senders that ignore these replies keep sending for ever.
2. **No rule for old tokens.** By default, FCM treats a registration as stale if the app has not connected for a month. On Android, it expires registrations that have been inactive for 270 days. Neither rule cleans **your** database.
3. **No separation by priority.** Order alerts use the same queues, sender capacity and provider connections as campaigns. So a campaign to 50 million devices blocks a dispatch alert.

**The maths:** 40% of 400 million is **160 million wasted sends a week**. That is about 265 a second on average, and far more during campaign bursts. Is the throttling (provider slowing you down) caused by invalid sends or by campaign bursts?

Measure it for each brand, and do not guess. Either way, removing dead tokens makes the bursts 40% smaller.

**2. Production architectural fix**

1. **One token registry for the whole group,** with one record per app install:
   - brand, platform, token, consent state, last app open, last successful send and last provider error.
   - Notification Hubs installations can hold the delivery side of the registry. Registrations do not expire by default, so set an expiry. The hub also cleans up a record when a provider reports on a send that the token has expired.
2. **Token cleaning rules (a group standard):**
   - Delete on `Unregistered` or `UNREGISTERED`, but only if the token was not refreshed after the provider's time.
   - Leave out of **marketing** any install with no app open in N days. Each brand chooses N within a group range. Still send it **transactional** messages (about an order or payment) until a permanent failure.
   - The app registers its token again at every start, so working installs fix themselves.
3. **Separate priority lanes:**
   - **Transactional lane** (dispatch, delivery, payment): its own queue, workers, provider connections and reserved capacity. Use APNs priority 10 and FCM high priority, only for messages the user sees.
   - **Marketing lane:** APNs priority 5 and FCM normal priority, sent at a controlled rate. Apple notes that priority 5 and 1 notifications may be grouped, slowed or not delivered. That is acceptable for an offer, but not for an order.
   - A marketing campaign can never use transactional capacity, even when the transactional lane is idle.
4. **A quota for each brand.** Each brand gets a limit per minute in the marketing lane (a token bucket, which refills at a fixed rate). Size it from the number of valid users, not the raw token count. A campaign over the limit is spread over time, not rejected.
5. **Measure the delay at each stage, from start to end:**
   - event created, then queued, then accepted by the provider, then **received on the device**, then opened. For a sample of transactional messages, the app sends back a receipt.
   - APNs gives no delivery receipt. So a receipt from the device is the only true end point.
   - Report p95 (95% are faster) from event to device, for each lane and brand.
6. **Rules and funding.** The group digital platform team owns the platform. Brands pay per thousand valid sends, so a brand that keeps old tokens pays for them. The marketing council owns the quota rules. Privacy officers own consent.

**How to measure success:**

- the share of valid tokens (from 60% to above 90%, illustrative)
- p95 time from event to device for transactional messages (target in seconds)
- the share of order alerts delayed by campaigns (target zero)
- cost per thousand delivered pushes.

**Rollout:** start the registry and cleaning with the three biggest brands. Then add the lanes. Each other brand joins with one SDK release. Turn quotas on last.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Strict deleting of old tokens | Fewer wasted sends | You might drop a valid install that is rarely used |
| Separate lanes | Order alerts never wait | Reserved capacity sits idle at quiet times |
| Quotas for each brand | Fair sharing and predictable load | Brands cannot send everything at once |
| Receipts from the device | True start-to-end delay | App work, sampling and battery use |

**Where this stops working:** a campaign and an order alert may reach the same device within seconds. Separate lanes then still meet at the device, where the provider applies per-device rules. Then you must coordinate the lanes for each device. For example, send no marketing to anyone with an order on the way.

**Edge cases and exceptions:**

- **A new token after reinstall.** A reinstalled app may get a new token while the old one is still in your registry. Use the install ID as the key, and replace the token. Do not add a second one, or each reinstall doubles the sends.
- **One device with many brands.** One phone may have six brands' apps. Token cleaning is per app. Never delete another brand's token because one brand got an error.
- **Joining order updates.** Use `apns-collapse-id` (and the FCM equivalent) for status updates that follow each other. Then an offline phone wakes to the latest status, not five old ones.

#### Follow-up question and quick answer

> **Follow-up:** The marketing team says deleting tokens will shrink their reach numbers. How do you handle that?
>
> **Quick answer:** Report reach as the devices that can actually receive, together with the open rate. The dead 40% never had any reach, and removing it raises every rate and lowers the cost per open. Agree the new measure with the marketing council before you delete.

> 🔗 **Go deeper:** [Deep dive 8 · The notification pipeline](#sd-case-news-feed/h-deep-dive-8-the-notification-pipeline) · [Q223. Unbounded fan-out opens 40,000 sockets to a push provider](#perf-m05/h-q223-unbounded-fan-out-opens-40-000-sockets-to-a-push-provider)

> **Mini-challenge:** A social app holds 3 million WebSockets across 60 gateway pods. They sit behind an Azure Standard Load Balancer rule with default settings. Clients send a heartbeat every 20 seconds. Each one runs the full message handler, including the presence write. To save CPU, the team wants to make the interval 300 seconds and add 20 new pods. Say what happens to heartbeat load, to quiet connections and to the new pods. Then fix the plan.

<details><summary>Answer</summary>

First, heartbeat load:

- Today: 3,000,000 ÷ 20 = 150,000 frames a second.
- New interval: 3,000,000 ÷ 300 = 10,000 frames a second.

That looks good, but there is a problem. The load balancer rule's idle timeout is 4 minutes (240 seconds) by default. It drops idle connections silently unless TCP reset on idle is on ([Q364](#perf-m08/h-q364-five-idle-timeouts-silently-drop-adviser-price-streams)).

- Any connection that is quiet for 240 seconds dies without any message.
- The client keeps it until a heartbeat fails.
- Clients that connected together reconnect together.

Also, the 20 new pods get only new connections, because balancing happens when a connection opens ([Q361](#perf-m08/h-q361-new-gateway-pods-sit-idle-beside-overloaded-ones)).

The fix:

- Make heartbeats protocol-level pings with no handler. The cost was the handler, not the bytes ([Q360](#perf-m08/h-q360-heartbeats-burn-40-percent-of-gateway-cpu)).
- Choose an interval safely below the shortest idle timer on the path, say 120 seconds. That is 25,000 frames a second, a sixth of today.
- Add jitter to the first ping after each connect.
- Fill the new pods by sending reconnect messages slowly, with random delays.

</details>

## Live video, streaming media and real-time chat (Q368–Q375)

### Q368. Thirty-second live delay kills audience Q&A

> **Scenario.** A social app's live streams use six-second segments (video pieces), and players hold three of them before playing. With encoding and packaging too, viewers see the host about 30 seconds late, and chat questions arrive long after the moment. Creators want delay under three seconds for live Q&A. The streams reach 2 million viewers through a CDN. Do you move to low-latency HLS with partial segments or to WebRTC (live two-way video)? What does each cost per viewer and in buffering, and can one stream serve both?

> **The idea:** Most live video delay is video stored on purpose before playing. Shorter delay means less buffer and new trade-offs.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** viewers see the host half a minute late. When they type a question, the host has already moved on. The answer comes a minute after the moment. Creators want a real conversation. That means making the delay ten times shorter, without breaking the stream for two million viewers who only watch.

**The everyday analogy:** you watch a cricket final on a streaming app. Your neighbour has cable and cheers a six 30 seconds before you see it. The comparison fails in one place. The neighbour is earlier because cable is a different pipe. Here you can give the same viewer a faster pipe. But you can only do it by keeping less video saved ahead. So a weak connection stops to load more often.

#### Architectural answer

**1. Root cause / core challenge**

Most of the delay is **video saved on purpose** (buffer), not slow systems. A rough time budget:

| Stage | Today | Why |
|---|---|---|
| Capture, encode, upload | About 2 to 3 s | The encoder looks ahead, and the first network step |
| Segment completion | About 6 s | A segment (short video piece) is published only when it is complete |
| Playlist and CDN fetch | About 1 to 3 s | The player checks the playlist (list of segments) and fetches from the edge |
| Player buffer | 3 × 6 = 18 s | Spare video to avoid stalls (stops to load) |
| **Total** | **About 27 to 30 s** | |

To get under 3 seconds, both the segment wait and the 18-second buffer must almost disappear. The price is more **rebuffering** (stopping to load). With less video in hand, there is less time to get through a network problem.

**The two options:**

- **Low-Latency HLS (LL-HLS)** keeps normal HTTP and the CDN (servers near users that cache content).
  - It publishes **partial segments** (Apple's example is 200 ms parts inside 6-second segments).
  - The player makes a **blocking playlist request**. The server holds it until the next part exists.
  - **Preload hints** tell the player which parts are coming.
  - Apple says it brings the delay "into the range of standard television broadcasts". In practice, measure about 2 to 5 seconds on your own CDN and devices. Under 3 seconds is possible on good networks, but not guaranteed.
- **WebRTC** (live video technology built for calls) delivers in under a second over UDP. It uses SFUs (selective forwarding units, servers that pass video on to viewers). But each viewer keeps a live session on an SFU. Nothing can be cached. You pay for SFU computing and outgoing data for each viewer. 2 million WebRTC viewers means building and running an SFU fleet as big as a CDN.

**Cost per viewer:**

- LL-HLS uses about the same bytes as HLS, but more requests. A part every few hundred milliseconds means a few requests a second for each viewer. All come from the cache.
- WebRTC costs SFU capacity and uncached outgoing data for each viewer. So a typical estimate is several times the cost of the CDN path (check your vendor's pricing).

**How to prove it:** put a clock into the source video. On real devices, measure glass-to-glass delay (camera to screen) and rebuffering.

**2. Production architectural fix**

1. **One input, two outputs.** The host sends one stream, by WebRTC ingest or SRT (two ways to send live video in). A transcoder (converter) produces CMAF chunks (a common video format). These feed both:
   - **LL-HLS through the CDN** for the 2 million viewers, aiming at 2 to 5 seconds
   - **WebRTC through an SFU** for a small interactive group: the host, guests brought on stage and maybe a limited "front row".

   So yes, one stream serves both modes.
2. **Fix the question-and-answer loop, not only the video.** Add to every chat message the sender's **playback position** (the point in the video they are watching). The player knows it from `EXT-X-PROGRAM-DATE-TIME`. Show the host each question with its context ("asked 2 seconds after you said X"). This helps even at 5 seconds.
3. **Let players choose the delay.** Viewers who only watch on weak networks can use a standard playlist from the same segments. It has a larger buffer and fewer stalls. People asking questions get low-delay mode.
4. **Check that the delivery chain supports LL-HLS.** Your CDN and origin (the source server) must handle blocking requests and preload hints. They must also send the `Age` header through caches, as Apple requires. Azure Media Services closed on 30 June 2024. So on Azure, the packager and origin come from a partner service, or you host them yourself.
5. **Guardrail:** on a dashboard, show glass-to-glass p50 and p95, and the rebuffering ratio, for each mode and network type. Roll out only if rebuffering does not rise by more than an agreed amount.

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
| HLS as today | About 30 s | Lowest, from cache | Lowest |
| LL-HLS | About 2 to 5 s | Same bytes, more requests | Higher on poor networks |
| WebRTC for all | Under 1 s | Highest: SFU and uncached outgoing data | Drops frames instead of stopping |
| Hybrid | Both | Mostly CDN | Choice for each group |

**Where this stops working:** creators may need everyone, not just a stage group, to interact in under a second. Examples are live auctions or quizzes with prizes. LL-HLS cannot do that.

Then the server must time the interactive moment, such as the answer window, by each viewer's playback position. It must not use the time the answer arrived.

**Edge cases and exceptions:**

- **Huge request numbers at the edge.** 2 million viewers each fetch a part several times a second. That is millions of requests a second. Make sure the CDN combines identical requests to the origin. If not, the newest part overloads the origin.
- **Players falling behind.** After a stall, a viewer stays further behind live, unless the player catches up by playing a little faster. Turn on playback-rate catch-up, with a limit.
- **Adding adverts or overlays.** Server-side advert insertion built for 6-second segments may not handle parts. Test it before you switch.

#### Follow-up question and quick answer

> **Follow-up:** Would three-second segments with a two-segment buffer be enough, without LL-HLS?
>
> **Quick answer:** It about halves the delay to 12 to 15 seconds, which helps but is far from three. The segment wait and the buffer are still most of it, and shorter full segments compress less well. Partial segments are what remove the wait for a segment to finish.

> 🔗 **Go deeper:** [Deep dive 4 · How adaptive bitrate playback actually works](#sd-case-video/h-deep-dive-4-how-adaptive-bitrate-playback-actually-works) · [Q105. Long-tail video misses drag APAC first frame](#perf-m03/h-q105-long-tail-video-misses-drag-apac-first-frame)

### Q369. Transcoding every stream for viewers who never come

> **Scenario.** A live-streaming platform converts each of its 40,000 live streams into five quality levels, using 6,000 GPU servers at peak. Data shows that 70% of streams have fewer than ten viewers, and most of those have good connections. Finance wants conversion cost halved without hurting popular streams. Do you send the original stream for small audiences and add quality levels as the audience grows? If so, how fast must all levels appear when a stream suddenly becomes popular?

> **The idea:** Preparing many quality levels costs money even with few viewers. Add them as the audience grows.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** for every live stream, the platform makes five copies at different quality levels. Then any viewer on any connection can watch smoothly. But most streams have only a few viewers on good connections, who only watch the top quality. Most of that costly copying is never watched.

**The everyday analogy:** a print shop prints every leaflet in five languages before anyone asks. But 70% of leaflets reach only ten readers, who all read English. Print English first, and translate when a leaflet starts to spread. The comparison fails in one place. A leaflet can wait on a shelf for its translation, but a live stream cannot wait. The translation must start within seconds of the crowd arriving, or new viewers on weak connections will stall.

#### Architectural answer

**1. Root cause / core challenge**

The quality ladder (the set of quality levels, or renditions) is sized for the worst case on **every** stream. 40,000 streams ÷ 6,000 instances is about 6.7 streams per instance, or about 33 renditions each.

**The maths, with an illustrative cost model.** Say a full ladder costs 1 unit of GPU per stream. A single low rendition costs 0.15 (illustrative; measure yours):

| Policy | Calculation | GPU units |
|---|---|---|
| Today | 40,000 × 1 | 40,000 |
| Small streams pass through only | 12,000 × 1 + 28,000 × 0 | 12,000 |
| Small streams pass through plus one low rendition | 12,000 × 1 + 28,000 × 0.15 | 16,200 |

So 6,000 instances become about 2,430 (16,200 ÷ 6.67). That is about a 60% cut, which more than meets "halve".

Pass-through means sending the creator's video on without converting it. It still needs **packaging** (a remux, which re-wraps the video into HLS or CMAF without re-encoding). That runs on cheap CPU.

**The catch is the quality of the source.** Pass-through works only if every player can play the creator's stream. It needs a common codec (video format), a sensible bitrate (data per second) and **regular keyframes** (full pictures) that line up with segment edges. Phones and home encoders differ.

**How to prove it:** for small streams, record which renditions viewers really fetched. Suppose 90% or more of their segment requests already go to the top rendition. Then pass-through loses almost nothing.

**2. Production architectural fix**

1. **Sort streams when they arrive.** Define a "playable" profile: codec, maximum bitrate, and a keyframe every 2 seconds (illustrative). If the source meets it, start with **pass-through plus one low rendition**. The low rendition protects the few viewers on weak connections. If the source fails the profile, convert it into a standard form.
2. **Start the full ladder early, based on growth, not size.** Triggers can be:
   - viewers passing a limit (for example 25)
   - fast growth (doubling within a minute)
   - signals such as being featured, or a share from a large account.

   All values are illustrative. Add a delay before going back down. Keep the ladder for, say, 10 minutes after viewers fall. Then a stream near the limit does not switch back and forth.
3. **How fast must the ladder appear?** Within about one to two segment lengths of the trigger. That is under 10 seconds with 4-second segments. So:
   - keep a **warm pool** (ready, idle GPU encoders) for upgrades. Size it from how many streams go viral per minute, times the upgrade time, plus some spare.
   - new renditions start at the **next source keyframe**, with timestamps matching the source, so players can switch cleanly.
   - publish the updated multivariant playlist (the list of all renditions). Players that load it only once will not see the new ones. So either the player fetches it again now and then, or on a hint, or it uses the low rendition until it does.
4. **Always protect popular streams.** Streams above the limit, and verified big creators, always start with the full ladder.
5. **Guardrail.** Alert on three things: rebuffering for pass-through streams, p95 ladder upgrade time, and how full the warm pool is. If the pool runs out, upgrades wait in a queue, and viral streams suffer first.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Pass-through plus low rendition | About 60% fewer GPUs (illustrative) | Viewers on weak networks get only one other option |
| Trigger based on growth | Catches viral streams early | Some streams get upgraded and never take off |
| Warm pool | Upgrade in seconds | You pay for idle GPUs |
| Convert bad sources | Playable everywhere | Small streams with bad sources still use GPU |

**Where this stops working:** many small-stream viewers may be on weak mobile networks. Then one low rendition is not enough, and rebuffering rises. Keep two levels for small streams and accept a smaller saving. Decide from your own audience's networks, not from the 70% in this answer.

**Edge cases and exceptions:**

- **Raids and hosting.** A big creator sends their audience to a small stream. Viewers jump from 8 to 50,000 in seconds. Treat these events as upgrade triggers before the viewers arrive.
- **Irregular keyframes.** Some mobile encoders send keyframes at uneven times. Pass-through segments then have different lengths, which breaks low-delay players. Send these streams to conversion.
- **Recording for later viewing.** If streams later become on-demand videos, make the full ladder afterwards from the recording, on cheaper machines, not live.

#### Follow-up question and quick answer

> **Follow-up:** Why not send the source to all viewers of small streams and let the player handle it?
>
> **Quick answer:** Most viewers will be fine, but one on a weak connection will stall with no lower quality to use. And small creators are the ones you want to grow. One cheap low rendition gives most of the protection for a small part of the GPU cost.

> 🔗 **Go deeper:** [Deep dive 3 · The ABR ladder, codecs and packaging](#sd-case-video/h-deep-dive-3-the-abr-ladder-codecs-and-packaging) · [Q117. Celebrity post needs 400 workers from zero](#perf-m03/h-q117-celebrity-post-needs-400-workers-from-zero)

### Q370. Live-shopping offer lands before viewers see it

> **Scenario.** A marketplace's live shopping show announces limited offers on air. Viewers' video delay ranges from 4 to 25 seconds, depending on device and network. The offer opens in the app as soon as the host announces it. Viewers with low-delay players take most of the 5,000 units within eight seconds. Others see "sold out" before the product even appears on their screen. Stock holds also jump 60 times. How do you match the offer to each viewer's video time, and handle the jump in holds?

> **The idea:** Viewers see the video at different times. Tie the offer to the video, not to the server's clock.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** the app opens the deal the moment the host says it. But most viewers see the video some seconds late. People with fast video buy nearly everything. Others see "sold out" for a product they have not yet been shown. That feels unfair. The sudden rush also overloads the stock system.

**The everyday analogy:** in a stadium, the big screen at the far end runs 20 seconds behind the game. Free T-shirts go to whoever reaches the stall first after the announcement. People near the pitch always win. The comparison fails in one place. In a stadium you cannot delay the announcement for each seat. In an app you can. Each player can show the offer at the moment its own video shows it.

#### Architectural answer

**1. Root cause / core challenge**

The offer uses **server time**, but each viewer lives on **their own video time**. Delays run from 4 to 25 seconds. So a 4-second viewer starts 21 seconds ahead of a 25-second viewer. All 5,000 units went in 8 seconds. The slowest viewers saw the product after it had sold out.

The sudden rush has the same cause. Everyone who wants to buy acts within a few seconds of the opening. If it opens for everyone at once on server time, all the demand arrives in one burst.

**The maths, with illustrative inputs.**

- Normal reservations run at 400 a second, so 60x is 24,000 a second.
- If 200,000 viewers try within the 8 seconds, that is 25,000 a second.
- There are only 5,000 units, so 97.5% of attempts must fail.
- The goal is to make them fail **cheaply and fairly**.

**How to prove it:** for each reservation attempt, log the delay the player reports. If low delay strongly predicts success, you have measured the unfairness.

**2. Production architectural fix**

1. **Put the offer on the video's timeline.**
   - The producer's control screen adds a **timed cue** (hidden marker) to the stream at the reveal: `EXT-X-DATERANGE` in HLS, or an event message in CMAF.
   - Each player shows the offer when its playback reaches the cue. So every viewer sees it with the host's words.
   - Players report their playback position, which they know from `EXT-X-PROGRAM-DATE-TIME`.
2. **Make buying fair, not only the display.** A client can lie about its delay, so the server enforces one of these:
   - **Same opening time for all:** the offer opens for everyone at the reveal plus the longest supported delay (25 seconds). Each player counts down from its own cue, so everyone has the same chance.
   - **Entry period and draw** (best for very popular sales): the period starts at the reveal plus 25 and lasts 30 seconds. In it, viewers **register** for the deal. Registering is just a cheap write to a list. Then 5,000 winners are drawn at random, or by a published rule, and a back-end job makes their reservations.
3. **Absorb the rush before it reaches stock.**
   - **Admission token bucket** at the API (a limit that refills at a fixed rate): let in only as many as the stock system can handle. Give others a place in the queue, not an error.
   - **Split the stock in advance:** 5,000 units in 50 buckets of 100, each with its own key. Then the atomic decrements (safe minus-one operations) spread across Redis shards or Cosmos DB partitions, not one busy counter.
   - **Fast "sold out" path:** when the last bucket is empty, send a sold-out flag to the app and the edge. Every later tap is answered on the phone or from cache.
   - **Reserve, then pay:** a reservation holds a unit for a few minutes. Unpaid units go back to the buckets.
4. **Guardrail:** for each show, report the success rate for each delay group (target: the same for all). Also report reservation p99, and the share of attempts rejected after sell-out without touching stock.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Offer shown by cue | The offer appears in step with the host | Players must support timed cues |
| Same opening time | Fair and simple | Low-delay viewers wait up to 21 s |
| Entry period and draw | Fairest. The rush becomes simple writes. | No instant result. Needs clear rules. |
| Stock in buckets | Removes the busy counter | Small leftovers in buckets must be collected |

**Where this stops working:** the fun of the show may be the race to be first, and the business may accept that it is unfair. A draw would end that format. Then at least make the race fair on the video's timeline. Also limit the share that any one delay group can win.

**Edge cases and exceptions:**

- **Viewers who rewind or join late.** A viewer 10 minutes behind live reaches the cue after the offer has closed. Show "this offer has ended" at the cue, not a buy button.
- **Bots that claim a long delay.** With the same opening time for all, claiming a 25-second delay gains nothing. That is why the server, not the player, controls the opening.
- **Several shows at once.** Two shows at the same time share the stock services. Give each show its own admission bucket. Then one show's rush does not make the other show's buyers wait.

#### Follow-up question and quick answer

> **Follow-up:** Why not just cut video delay to 4 seconds for everyone?
>
> **Quick answer:** You cannot fully control it, because the device, network and player buffer set each viewer's delay, and lower delay causes more stops to load. Even at 2 to 5 seconds, a 3-second gap still decides a race for 5,000 units. The server must enforce fairness, using the video's timeline.

> 🔗 **Go deeper:** [Deep dive 9 · Live shopping streams (a short tour)](#sd-case-video/h-deep-dive-9-live-shopping-streams-a-short-tour) · [Q18. Consensus store caps flash-sale reservations](#perf-m01/h-q18-consensus-store-caps-flash-sale-reservations)

### Q371. Writing each message into 200,000 inboxes

> **Scenario.** A messaging app delivers group messages by writing a copy into every member's inbox. That worked for family groups, but communities now have up to 200,000 members. One message causes 200,000 writes. So a busy community sending 50 messages a minute creates 10 million writes a minute, and delivery falls minutes behind. Do you move large groups to one shared group log that members read? At what size do you switch, and what happens to unread counts, order and push alerts?

> **The idea:** Copying each message into every inbox costs members multiplied by messages. Large groups can share one log that members read.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** for every message in a group, the app puts a copy in each member's own inbox. In a family group of eight, that is nothing. In a community of 200,000 members, one busy hour of chat means hundreds of millions of copies. Messages then arrive minutes late for everyone.

**The everyday analogy:** a township has 200,000 flats. The residents' association copies every notice and puts one through each letterbox. For a small building, that is kind. For the township, the copier never stops, and notices arrive days late. Instead, put the notice on a board and let people read it as they pass. The comparison fails in one place. Residents also want to know how many notices they have not read. A board cannot tell them. So you must keep a small bookmark for each resident.

#### Architectural answer

**1. Root cause / core challenge**

Fan-out on write (copy each message to every reader when it is sent) costs **members × messages**. 200,000 × 50 = 10,000,000 saved writes a minute, about 167,000 a second, for **one** community. The writers fall behind. Most members are offline or not looking, so most of those copies are not read soon.

**The threshold** (the group size where you change method) comes from comparing two costs per message:

- **Write fan-out:** M inbox writes, where M is the number of members.
- **Read fan-out:** one append (add to the end) to a shared log, plus reads by members who open the group. A user's chat list must also collect the newest item of every large group they belong to.

Inbox writes are better for small groups. Catching up after being offline is simple, and the chat list is one query. The shared log is better when M is large and few members read each message.

A practical switch point is in the hundreds to low thousands of members (illustrative). Choose it by measuring writes per message against reads per member.

**How to prove it:** for large groups, compare inbox writes with inbox reads for each message. If most copies are read hours later or never, the writes are waste.

**2. Production architectural fix**

1. **Two delivery methods, chosen for each group.** Groups above the threshold (say 1,000 members, illustrative) use a **group log**. It takes one append per message and is partitioned (split into parts) by group ID. To stop groups switching back and forth, switch back only below, say, 500.
2. **Order: one number sequence per group.** The server that owns the group's partition gives each message a number that only goes up. Every client sorts by this number. So all members and devices see the same order. You do not need order across different groups.
3. **Online delivery: send to gateways, not to inboxes.** Publish each message once to the gateway servers that hold members of that group. Each server writes to its own sockets. These are sends from memory to online members only, with no saved write per member.
4. **Unread counts: a cursor (bookmark) per member.** Store each member's last-read number for each group. Unread = the group's newest number − the cursor. Cap the display ("99+"). The chat list gets the newest numbers of the user's large groups in one combined read from a cache. Updating a cursor is one small write per member per read. The client waits a moment before sending it.
5. **Push notifications: never 200,000 for one message.**
   - By default, large communities send **no push for each message**. Notify on mentions and replies. At most, send a regular summary ("23 new messages") to each member.
   - Use a collapse key (`apns-collapse-id`, or the FCM equivalent), so a new summary replaces the old one.
   - Send them through the low-priority push lane.
6. **Very popular reads:** 200,000 members who open the same group read the same recent messages. Serve them from a cache of the last few hundred messages per group, not from the log store.
7. **Guardrail:** track delivery delay for each group method, writes per message and push sends per message.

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
| Group log for large groups | One write per message | The chat list must combine group newest items. Two code paths. |
| Numbering per group | Same order for everyone | One partition owner per group. Take care during failover. |
| Cursor-based unread counts | Cheap and exact | Counts depend on cursor writes |
| Summary push | A limited number of notifications | Members learn about new messages less quickly |

**Where this stops working:** a user in hundreds of large communities makes the chat list costly. Every opening combines the newest items of hundreds of groups. Then prepare a summary of each user's large groups in advance and update it when convenient.

This is a little fan-out on write again, but per user, not per message.

**Edge cases and exceptions:**

- **The moment of switching.** When a group passes the threshold, older messages are in inboxes and newer ones are in the log. Record the message number at the switch. Clients read inboxes below it and the log above it.
- **Members who join late or leave.** A new member's cursor starts at the number when they joined. So they do not see thousands of old "unread" messages. A removed member must lose access to the log at once. Check this on the server at read time, not in the client.
- **Deleted and edited messages.** In a shared log, an edit is one update, not 200,000. That is easier than with inboxes. But clients with cached messages need an "edited" event to refresh them.

#### Follow-up question and quick answer

> **Follow-up:** What about read receipts in a 200,000-member group?
>
> **Quick answer:** Above the threshold, stop receipts for each member and show totals ("seen by 12,400"). Count them from cursor updates, using a sample or a background count. Receipts per member would bring back the same fan-out you just removed.

> 🔗 **Go deeper:** [Deep dive 5 · Group chats and large creator channels](#sd-case-chat/h-deep-dive-5-group-chats-and-large-creator-channels) · [Deep dive 1 · Fan-out on write vs fan-out on read vs hybrid](#sd-case-news-feed/h-deep-dive-1-fan-out-on-write-vs-fan-out-on-read-vs-hybrid)
> · [Q100. One group chat crashes every message worker](#perf-m02/h-q100-one-group-chat-crashes-every-message-worker)

### Q372. TURN relays carry a third of video KYC

> **Scenario.** A digital bank signs up customers with live video identity checks over WebRTC. After a campaign, sessions at the same time rose from 800 to 8,000. About 35% of sessions cannot connect directly through company and mobile networks, so they pass through TURN servers (relays) in one region. Relay bandwidth runs out, video freezes, and 22% of checks fail and must be booked again. How do you size and place relays, and which video settings do you change to protect the identity check rather than picture quality?

> **The idea:** A relay carries all the video for people who can't connect directly. Its size and location set the quality of the call.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** new customers prove who they are on a live video call (KYC means "know your customer"). A third of them are on networks that block a direct call. So their video goes through a few relay servers in one place. A campaign made ten times more callers. The relays ran out of bandwidth, and more than one check in five had to be booked again.

**The everyday analogy:** climbers in deep valleys cannot see base camp. So their radio calls go through one repeater on a ridge. On a busy weekend, the repeater can carry only a few calls, and every call through it crackles. The comparison fails in one place. You can add more repeaters on more ridges in an afternoon. You can also ask climbers to send a photo instead of talking for ten minutes.

#### Architectural answer

**1. Root cause / core challenge**

TURN (Traversal Using Relays around NAT, RFC 8656) is the backup when no direct path exists. ICE (the method that finds a connection path) chooses it. The relay receives every media packet and sends it on. So relay capacity grows with **relayed sessions × bitrate** (data per second), in both directions.

| | Before | After |
|---|---|---|
| Concurrent sessions | 800 | 8,000 |
| Relayed (35%) | 280 | 2,800 |
| Relay egress at 2 Mbps a session (illustrative: 1.5 up, 0.5 down) | 0.56 Gbps | 5.6 Gbps |

The servers were sized for about 0.6 Gbps of egress (outgoing data) and got ten times that. Three things make it worse:

- **Azure limits VM bandwidth on egress**, by VM size. A relay sends out about as much as it receives. Microsoft Learn also tells forwarding servers to plan for **half** the recommended connection limits, because forwarding uses twice as many flows.
- **One region** means far-away customers travel the long path twice (to the relay and back). So packet loss and jitter (uneven arrival) go up.
- **Company networks often force TURN to use TCP or TLS on port 443.** When a TCP packet is lost, everything after it waits. So video freezes instead of slowly losing quality.

**How to prove it:** WebRTC `getStats()` shows a `relay` candidate pair for relayed sessions. It shows `qualityLimitationReason` of `bandwidth` on outgoing video. Combine this with relay egress and failed checks for each server. Expect failures to be mostly relayed, TCP, far-away sessions.

**2. Production architectural fix**

1. **Today: stop the harm.** Add relay servers so peak egress use is about 60%: 5.6 ÷ 0.6 is about 9.3 Gbps of capacity. Spread it so losing one VM is not a crisis. Limit sessions on each server. Offer extra callers a "call back in 10 minutes" time instead of a call that fails.
2. **Put relays near customers, not near the bank.** Run TURN server groups in several regions. The signalling service (which sets up calls) returns the two or three nearest healthy groups, so ICE can choose. Offer UDP first, then TCP, then TLS on 443. Then only locked-down networks suffer the TCP delay.
3. **Choose the platform honestly.** Microsoft announced in March 2024 that the Azure Communication Services TURN preview would be closed. So on Azure, this usually means running coturn yourself on VM scale sets, or buying a managed TURN service (check current offers). Scale on egress and allocations (active relay slots), not CPU.
4. **Protect the identity check, not the picture quality.** The check needs a sharp document, a clear face and the conversation. It does not need 30 frames a second.
   - Limit video with `maxBitrate` and `maxFramerate` (15 fps is plenty). Set `degradationPreference` to `maintain-resolution`, so a busy network drops frames, not detail.
   - Set the track's `contentHint` to `detail` while the customer holds up a document.
   - Take **high-resolution photos** of the document and face on the device. Upload them over HTTPS, not through the relay. The check scores the photos. The video proves a live person is there.
   - Lose audio last. If bandwidth falls below a minimum, use audio plus photos instead of ending the call.
5. **Let failed calls continue.** Restart ICE when the network changes, and keep session state on the server. A dropped call then continues at the same step instead of being booked again.
6. **Guardrail.** Alert on relay egress per server, the share of relayed sessions and `qualityLimitationReason = bandwidth`. Marketing campaigns must give the platform team a forecast of concurrent callers.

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

- **More regions:** less loss and delay, but more relay groups to patch, watch and secure. You pay egress in each region.
- **Lower bitrate:** cuts relay cost by the same share, but agents see a softer picture. The photos, sent by a second upload path, make up for it.
- **TLS on 443 as a backup:** works on locked-down networks, but freezes when packets are lost. Keep it last in the list of options.
- **Capacity at 60% egress use:** money is wasted most of the day. Autoscale on allocations, with a minimum already warm before known campaigns.

**Where this stops working:** most relayed users may sit behind one company proxy that allows only TLS on 443, with deep inspection. Then placing relays cannot fix the freezes. For that group, a delayed check is better than live video. The customer records a selfie video and uploads documents, and someone reviews them later.

**Edge cases and exceptions:**

- **Both ends relayed.** If agents also work on a locked-down network, each session crosses the relay twice and costs double. Give agent desks a direct path that allows UDP.
- **Cheap phones.** When `qualityLimitationReason` says `cpu`, not `bandwidth`, lower the resolution on that phone, not the frame rate.
- **TURN passwords.** Fixed passwords leak, and then strangers use your relay for free. Give each session its own short-lived password.

#### Follow-up question and quick answer

> **Follow-up:** The fraud team says separately uploaded photos could be swapped for fakes. How do you keep them trustworthy?
>
> **Quick answer:** Tie each photo to the live session. The server gives a one-time number (nonce), and the app uploads the photo with the session ID and nonce while the agent watches. The liveness model compares the face with video frames, and photos sent outside the session time are rejected.

> 🔗 **Go deeper:** [Q333. Physics floor for Sydney to London live audio](#perf-m07/h-q333-physics-floor-for-sydney-to-london-live-audio) · [Q362. Every gateway deploy triggers a reconnect storm](#perf-m08/h-q362-every-gateway-deploy-triggers-a-reconnect-storm)

### Q373. Three video vendors across twelve live-shopping brands

> **Scenario.** A retail group's 12 brands run live shopping on three different video platforms. Delay from camera to screen ranges from 8 to 40 seconds, and each supplier charges differently for traffic and viewers. The brand with the slowest stream sells to viewers at a third of the others' rate. The group wants one platform before next season. How do you compare suppliers under a realistic peak on delay, start time, buffering and cost per viewer-hour, and which contract terms protect performance?

> **The idea:** Suppliers can only be compared with the same test and clear definitions. Decide what you measure before they join.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** twelve shops in one group sell on live video, using three different suppliers. Some shows reach viewers 8 seconds after the host speaks, others 40 seconds after. The slowest one sells much less per viewer. The group wants one supplier. So it needs a fair test, and a contract that makes the winner keep its promises.

**The everyday analogy:** twelve schools choose one bus company. You do not judge companies on an empty Sunday road. You try each one on the Monday 8 am route. You count late arrivals and breakdowns, and you put lateness penalties in the contract. The comparison fails in one place. A bus does not get cheaper per child as more children ride. Video price per viewer-hour can change sharply at different volume levels. So the peak test must also test the price.

#### Architectural answer

**1. Root cause / core challenge**

Four numbers decide which live-shopping platform is best. Define each one exactly before any vendor sees the test:

- **Glass-to-glass delay:** from the host's camera to the viewer's screen. Measure it by putting a clock into the video and reading it on real devices.
- **Start-up time:** from tap to the first picture, p50 and p95.
- **Rebuffering ratio:** seconds stopped to load divided by seconds watched.
- **Cost per viewer-hour:** all charges (egress, concurrent viewers, transcoding, storage) divided by viewer-hours delivered. A viewer-hour is one person watching for one hour.

Delay depends mostly on the **choice of protocol**, not on vendor quality:

- Classic HLS with 6-second segments and a three-segment buffer is about 20 to 40 seconds.
- Low-latency HLS or DASH usually reaches a few seconds.
- WebRTC reaches under a second. It costs more per viewer, because each viewer holds a live session.

So the 40-second brand may simply be using the vendor's default settings.

Do not assume that delay causes all of the low sales. That brand may also have weaker products or a different audience. Prove the link with an A/B test inside one brand: two delay settings, the same show and the same offers.

**Worked example (illustrative bitrate):**

- At 3 Mbps, one viewer-hour is 3 × 3,600 ÷ 8 = 1,350 MB, about 1.35 GB.
- Take 100,000 concurrent viewers for a two-hour show.
- That is 200,000 viewer-hours and about 270 TB of egress (outgoing data).

One vendor may charge for concurrent viewers and another for egress. You can compare them only with this shared unit.

**2. Production architectural fix**

1. **Write the test plan before you invite vendors.** Each vendor runs the same two shows from the same video source. Use the group's realistic peak (last season's biggest show × 1.5, illustrative). Use real devices on real networks in each market. Load-test tools add volume, and real players give the user numbers.
2. **Measure with your own data, not the vendor's.** Make the players report start-up, stalls, quality changes and delay. Ask for Common Media Client Data (CTA-5004) support. Then the CDN logs include player state that you can join to your own reports.
3. **Score each vendor on a weighted score card:**
   - p95 delay at the brand's target setting
   - p95 start-up
   - rebuffering ratio
   - cost per viewer-hour at three volume levels
   - an offer-sync feature (cue points that open an offer when the viewer sees it, not when the host says it).
4. **Treat "build it ourselves" as a fourth bidder.** Packaging plus a CDN on your own cloud is possible for a group this size. Azure Media Services closed in June 2024. So building on Azure means another company's packager plus Front Door or another CDN. Include the cost of the team you would need, not only the egress.
5. **Contract terms that protect performance:**
   - SLOs (agreed targets) for delay, start-up and rebuffering, **measured by your own player data**, with money back that hurts at peak hours.
   - A promised limit of concurrent viewers, with notice for bursts, and no slowing below that limit.
   - Price levels for egress and concurrent viewers fixed for the contract, with the unit defined as the viewer-hour.
   - The right to run load tests and a yearly peak practice.
   - Access to raw logs, the right to take your data, and a tested way to leave: streams must play through a second CDN.
6. **Rules.** The group digital platform board decides. Each brand's commercial lead has a vote on the offer-sync feature. Move two brands first, including the slowest. Measure sales per viewer for a season. Then move the others.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One vendor | Volume discounts and one set of skills | All risk in one company. Harder to leave. |
| Low-latency HLS or DASH | A few seconds' delay at CDN cost | More requests per viewer. Player support differs. |
| WebRTC delivery | Under a second, good for auctions | Higher cost per viewer-hour. Sessions must be tracked at scale. |
| Build on your own CDN | Control and data | You must hire a video team |

**Where this stops working:** one brand may need under-a-second interaction, such as live auctions where bids race the video. A single low-latency HLS platform will not serve it. That brand needs WebRTC. Then "one platform" means one contract with two delivery settings.

**Edge cases and exceptions:**

- **Tests run by the vendor.** A vendor's own load test runs from its cloud to its CDN. Insist on your devices and networks.
- **Low delay hurts weak networks.** A shorter buffer means more stalls on poor mobile links. Measure rebuffering for each network type, and let the player choose a delay setting.
- **Concurrent-viewer pricing with short spikes.** A show with a huge five-minute peak can cost more with concurrent-viewer pricing than with egress pricing. Model your real viewer curve, not the average.

#### Follow-up question and quick answer

> **Follow-up:** A vendor offers a lower price if you use their player SDK and stop your own measurements. Do you accept?
>
> **Quick answer:** No. Without your own measurements, the SLOs are only the vendor's word. Accept their SDK only if it sends the same events into your own system. Keep CMCD logging so you can check their dashboards against yours.

> 🔗 **Go deeper:** [Q107. Three CDNs and fourteen sites with uneven hits](#perf-m03/h-q107-three-cdns-and-fourteen-sites-with-uneven-hits) · [How adaptive bitrate playback actually works](#sd-case-video/h-deep-dive-4-how-adaptive-bitrate-playback-actually-works) · [Q190. Testing the latency-costs-conversion claim](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim)

### Q374. Town-hall video saturates 600 branch links

> **Scenario.** A bank streams its quarterly company meeting to 60,000 staff, including 600 branches that each have a 100 Mbps link. When 80 people in one branch each pull a 2 Mbps stream, they need 160 Mbps, so the link is full. For the whole hour, card terminals and teller systems in that branch time out. Security will not allow peer-to-peer traffic without a review. How do you deliver internal video without starving branch payments, with local caching, peer help, traffic priority or lower quality, and who owns the decision?

> **The idea:** Many viewers in one office fetch the same video over one link. Protect payments, and bring the video in fewer times.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** once a quarter, every branch watches the chief executive on video. Each person loads their own copy over the branch's one internet line. The line fills up, and card machines and teller systems stop working for an hour. Customers cannot pay. So the bank causes its own outage four times a year.

**The everyday analogy:** a village has one narrow road. When the festival procession uses it, the milk van and the doctor's car cannot get through. You can put one big screen in the square, so the procession does not need to move. You can make the procession smaller. Or you can keep a lane free for emergency vehicles. The comparison fails in one place. A free lane for the doctor stays free even when unused. Network priority protects payments only if the router knows which packets are payments.

#### Architectural answer

**1. Root cause / core challenge**

The maths is in the scenario: 80 × 2 Mbps = 160 Mbps on a 100 Mbps link. When a link is full, the router's queue grows, and every packet waits behind video. Payment terminals send small messages that cannot wait and have short timeouts. So they fail first, although they need almost no bandwidth.

There are two problems:

- **Capacity:** with unicast (a separate copy for each viewer), the same data is sent once for every viewer at a site.
- **Priority:** the branch router treats a card payment check and a piece of video the same way. Even 120% load would be survivable if payments went to the front of the queue.

A lower video quality alone does not fix it. 80 × 0.8 Mbps = 64 Mbps is still 64% of the link, before teller and office traffic.

**How to prove it:** look at branch router use and dropped packets during the last town hall. Join this with terminal timeout logs by branch and minute. Expect timeouts to start when use passes about 90%.

**2. Production architectural fix**

1. **Protect payments first, whatever else you choose.** Set a QoS (quality of service, meaning traffic priority) standard for branches. Put payment and teller traffic in a priority queue with a guaranteed share. Limit streaming video to a maximum (for example 40 Mbps, illustrative). This is router settings, owned by network engineering. It also protects you from the next surprise video.
2. **Cut the data into each branch with peer-assisted delivery** (viewers share video with each other). If the bank uses Teams, it already has the tool. Microsoft eCDN is on by default for Town Halls.
   - Viewers on the same site fetch a few chunks over HTTP and get the rest from each other over WebRTC.
   - If sharing fails, they fall back to HTTP.
   - The FAQ example: a 2 Mbps stream to 1,000 viewers at 90% peer efficiency needs about 200 Mbps, not 2 Gbps.
   - For one branch of 80, that is about 16 Mbps on the link.
3. **Take the security review seriously and give it facts.**
   - eCDN shares only between signed-in users of your tenant (your organisation).
   - It keeps sharing inside a site.
   - It supports subnet mapping. For example, you can turn sharing off for VPN subnets, or let Wi-Fi viewers only receive.
   - It needs UDP ports 1025 to 65535 inside the local network (LAN).
   - Viewers in browsers may need mDNS turned off.

   The security team decides using these facts. Ideally, first run a silent test (eCDN's dry run) on ten branches.
4. **Check licensing.** E3 and E5 organisers can run view-only Town Halls with up to 10,000 attendees. 60,000 needs an attendee pack. Check current licensing.
5. **Cheaper changes in how people watch:**
   - Group viewing: one screen in each branch meeting room means one stream instead of 80.
   - Make an audio-only or 0.5 Mbps version the branch default.
   - Make a recording available the same evening for counter staff.
6. **If sharing is refused,** use a local cache in each branch. It is reliable, but it means a device or VM in 600 branches to patch and watch.
7. **Rules.** The infrastructure architecture board owns the standard for protecting critical traffic. Payment operations must review it. Internal communications owns the event, not the network. Success measures: no terminal timeouts during events, peer efficiency for each branch, and viewers' rebuffering ratio.

**3. Key trade-offs**

| Option | Bytes into the branch (80 viewers) | Cost and risk |
|---|---|---|
| Today | 160 Mbps | Payment outages |
| Lower bitrate only | 64 Mbps | Still easy to break |
| eCDN at 90% peering | about 16 Mbps | Security review. LAN UDP ports. |
| Branch cache | about 2 to 6 Mbps per rendition set | 600 boxes to run |
| Group viewing | 2 Mbps | People must change habits. Fewer watch live. |

**Where this stops working:** branches with only a few viewers gain little from sharing, because few people can share chunks. eCDN's own testing notes say two users give at most 50% offload (saving). For small sites, traffic priority and a low-quality default is the whole answer.

**Edge cases and exceptions:**

- **Branch links over SD-WAN** (software-managed wide network). SD-WAN may send video straight to the internet but send payments through a central hub. Then set priority on both paths. Test with a real terminal, not just a ping.
- **Viewers on VPN.** Remote staff on a full-tunnel VPN (all traffic goes through head office) load video through the head-office link. Send Teams media outside the tunnel (split tunnel), or turn sharing off for VPN subnets.
- **Too many priorities.** If every team asks to be "critical", the priority queue fills. Limit its share, and accept traffic types by standard, not by request.

#### Follow-up question and quick answer

> **Follow-up:** The finance chief (CFO) asks why the bank should not just upgrade all 600 links to 200 Mbps.
>
> **Quick answer:** Because 160 Mbps grows with more staff and higher quality, and next year it is 1080p. Bigger links only move the breaking point, but priority removes it for payments, and sharing removes most of the video data. Upgrade only branches that need it for everyday traffic, not for the town hall.

> 🔗 **Go deeper:** [Q461. Influencer video saturates the group ERP link](#perf-m10/h-q461-influencer-video-saturates-the-group-erp-link)

### Q375. Reopening the app syncs 300 conversations at once

> **Scenario.** A chat app's users are in about 300 conversations each. When someone opens the app after a few hours, it asks every conversation for missed messages, so each launch makes 300 requests. The 8 am wave of 9 million launches pushes the history service to 95% CPU and time to first screen to 6 seconds. How do you redesign syncing around one change cursor (a position marker) per user, what do you load first? What does the user see while syncing continues?

> **The idea:** Asking each conversation for news wastes most calls. One position marker per user can fetch only what changed.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** every morning, millions of people open the chat app at the same time. For each person, the app asks 300 separate chats "anything new?". Most chats have nothing new. The servers are flooded with questions, and people look at an empty screen for 6 seconds.

**The everyday analogy:** you come home from holiday. You could phone all 300 friends to ask if they sent you anything. Or you could visit the neighbour who kept your post and collect one bundle marked "everything since 3 August". The comparison fails in one place. The neighbour can hold only so much. After a long holiday, you get a note saying "too much, here is a summary". You fetch the rest when you open each letter.

#### Architectural answer

**1. Root cause / core challenge**

The cost depends on **conversations per user**, not on new messages. Most of the 300 calls return "nothing new". But each one still pays for sign-in checks, routing, a database read and a reply.

| | Sync each conversation | One cursor (bookmark) per user |
|---|---|---|
| Requests per app opening | 300 | 1 to 3 (in pages) |
| 9 million openings | 2.7 billion | about 9 to 27 million |
| If the wave peaks at 5,000 openings a second (illustrative) | 1.5 million requests/s | 5,000 to 15,000 requests/s |

The first screen takes 6 seconds because the app waits for many of these calls before it draws anything. The mobile network also limits how many run at once. The history service at 95% CPU then makes every call wait.

**How to prove it:** count requests per app opening from client data. Split them into "empty" and "has changes". Most will be empty.

**2. Production architectural fix**

1. **Give every user a change log with sequence numbers.** Something changes for the user: a new message in one of their chats, a read receipt, membership or mute. Then add a small event to that user's log: chat ID, new latest number, change in unread count, and a preview. The app stores the last number it saw.
2. **Sync is one call:** "give me events after cursor N". Send them in pages (for example 500 events a page, illustrative). The server reads from one partition keyed by user ID. Join the events for each chat. So a chat with 40 new messages gives one summary, not 40 entries.
3. **Large groups do not copy into every log.** Some communities have a shared group log. For them, write only a small note into the user's log: "this chat moved to number S". Write it only when the user's view changes, and not too often. The app reads messages from the group log when the chat is opened.
4. **Load in this order:**
   - The top 20 rows of the chat list: names, previews and unread counts, from the summary page.
   - The latest messages of the chat the user taps, or of the chat opened from a notification.
   - Everything else in the background, newest first, with a data limit on mobile networks.
5. **What the user sees:** the saved list from the last session at once. So the first screen comes from the phone's storage, not the network. A small "Updating" line shows at the top. Badges update as pages arrive. Never block the screen while syncing.
6. **Cursor too old?** The log keeps events for a limited time (for example 14 days, illustrative). If the cursor is older, return a snapshot: the top chats with summaries and a new cursor. The app fills in the rest as needed.
7. **Spread the wave.** A push notification can trigger a small sync in the background before the user opens the app. This spreads the 8 am spike.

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

- **The extra writes move, they do not disappear:** each message now writes one small event into each member's log. Joining events and the large-group note keep this limited.
- **Two sources of data that must agree:** the user log and the chat store. Numbers must only go up for each user. The app must cope with receiving the same event twice (applying it again changes nothing).
- **Storage:** a log per user with a keep time costs space, but it replaces billions of reads.
- **Showing saved data first** may show old previews for a second. Do not mark anything as "read" until sync confirms it.

**Where this stops working:** some users are in thousands of very active chats, such as moderators and support agents. For them, even joined events become large at each opening. Give these accounts a server-side "important chats" filter, and fetch the rest when asked.

**Edge cases and exceptions:**

- **Several devices.** Each device keeps its own cursor. A read on the phone must reach the tablet as an event. If not, unread counts differ between devices.
- **An event for a chat the user just left.** In each page, apply membership events before message events. If not, the app briefly shows a preview from a chat it can no longer open.
- **Cursors based on time.** With a time cursor, you miss events that another server wrote with a slightly earlier clock. Use a number per user, not clock time.

#### Follow-up question and quick answer

> **Follow-up:** How do unread counts stay correct if the app misses a page or crashes during sync?
>
> **Quick answer:** Each summary event carries the full unread count and latest number for that chat, not the change. Then applying the same page twice does no harm. The cursor moves forward only after the page is saved on the device.

> 🔗 **Go deeper:** [Offline delivery and multi-device sync](#sd-case-chat/h-deep-dive-4-offline-delivery-and-multi-device-sync) · [Q371. Writing each message into 200,000 inboxes](#perf-m08/h-q371-writing-each-message-into-200-000-inboxes)

> **Mini-challenge:** A retail group runs live shopping for eight brands on classic HLS. It has 6-second segments, a three-segment player buffer, and about 28 seconds glass-to-glass delay. Flash offers open on server time, and the slowest viewers keep missing them. A typical show has 150,000 concurrent viewers for 90 minutes at 2.5 Mbps. The digital director wants to move every brand to WebRTC "so the offers become fair". You are the enterprise architect. Would you approve it?

<details><summary>Answer</summary>

Not as written. The plan uses one costly change to fix two different problems: delay and fairness.

The amount of data hardly changes:

- One viewer-hour at 2.5 Mbps is 2.5 × 3,600 ÷ 8 = 1,125 MB.
- A show is 150,000 × 1.5 = 225,000 viewer-hours.
- So it is about 253 TB either way.

What changes is who carries the data. Low-latency HLS sends cached parts from the CDN. WebRTC needs a live SFU session for each viewer and uncached outgoing data. So 150,000 viewers means an SFU fleet as big as a CDN ([Q368](#perf-m08/h-q368-thirty-second-live-delay-kills-audience-q-a)).

Fairness does not need under-a-second video either. Even at 3 seconds, an offer opened on server time still helps the fastest players. So:

- Put the offer on the video's timeline with a timed cue. Then open buying at one shared time, or use entry and a draw ([Q370](#perf-m08/h-q370-live-shopping-offer-lands-before-viewers-see-it)).
- Make low-latency HLS at 2 to 5 seconds the standard.
- Add WebRTC as a second delivery setting only for a brand that runs live auctions ([Q373](#perf-m08/h-q373-three-video-vendors-across-twelve-live-shopping-brands)).

</details>

## Low-latency trading and market-data paths (Q376–Q383)

### Q376. Market data fan-out without multicast in the cloud

> **Scenario.** A trading firm is moving 40 strategy programs to Azure. Its market price feeds arrive on-premises as multicast (one message sent to many), and Azure virtual networks do not support multicast. Sending 300,000 messages a second separately to every program means 40 copies of each. That fills the feed handler's network and adds 300 microseconds of p99 for the last programs in the list. How do you design distribution, with relays, a messaging layer or splitting programs by instrument, and what delay does each add?

> **The idea:** Without multicast, your software must send every copy itself. Reduce what each receiver needs, and share the sending work.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** exchanges broadcast prices once, and every listener hears them at the same moment. The cloud has no such broadcast. So one server must send a separate copy to each of 40 trading programs, one after another. The last programs get every price late. In trading, late means losing money.

**The everyday analogy:** a town crier has news for 40 streets. He must walk to each street in turn, so the last one hears it long after the first. Put a helper crier on each of four corners, and the news reaches every street in two short steps. Even better, tell each street only the news it cares about. The comparison fails in one place. Waiting for a helper costs nothing here. In the system, every extra step adds microseconds and a new place where things can stall.

#### Architectural answer

**1. Root cause / core challenge**

The Virtual Network FAQ on Microsoft Learn says it clearly: multicast (one send that reaches many) and broadcast are not supported. GRE and IP-in-IP packets are blocked too. So you cannot tunnel multicast through the virtual network. Your application must do the distribution.

The loop that sends one at a time is the problem:

- **Volume:** 300,000 × 40 = 12 million sends a second. At 100 bytes a message (illustrative), that is 1.2 GB/s, about 9.6 Gbps of outgoing data before headers. It leaves one VM, and the VM size limits outgoing data.
- **Position in the loop:** 300 µs extra for the last engine, after 39 earlier sends, is about 7.7 µs a send. Engine 1 sees each tick (price update) almost at once. Engine 40 is always last. The unfairness is built in.
- **Microbursts** (very short bursts): at market opening, ticks arrive in bursts far above the 300,000 average. The send loop queues, and p99 grows with the queue length.

**How to prove it:** record the time each message is received by the feed handler (the program that reads the exchange feed) and by each engine. Use clocks you trust (see Q381). Plot delay by engine number. A straight slope by number means the send loop. A jump during bursts means queuing.

**2. Production architectural fix**

1. **Cross ExpressRoute once.** ExpressRoute is the private link to Azure. Run the feed handler in your own data centre. It puts messages in one format and sends **one** unicast stream (one sender to one receiver) per feed channel over ExpressRoute to a cloud distributor. Never send 40 copies across the link.
2. **Split by instrument first: it is the only option that removes work.** Exchange feeds are usually already split into channels by instrument range. Each engine subscribes only to the channels and symbols it trades. Say 4 engines need an average symbol (illustrative). Then sends fall from 12 million to 1.2 million a second, with **no extra step**.
3. **Add one level of relays for what is left.** The distributor sends to 4 relays, and each serves 10 engines. The worst position goes from 40th to about 4th plus 10th. The cost is one extra VM-to-VM step. Measure it. Inside one proximity placement group (VMs placed close together) with accelerated networking, it is typically tens of microseconds (illustrative).
4. **Group updates into packets.** Put several updates into one packet during each burst. This cuts packets per second, which is usually the real limit, not bytes.
5. **Use a message broker only for slower readers.** A durable messaging layer (for example Event Hubs with the Kafka protocol) adds milliseconds, not microseconds. It suits risk checks, reports and replay, not engines that quote prices.
6. **Place servers close together.** Put the distributor, relays and engines in one proximity placement group in one availability zone (a separate data centre building group), with accelerated networking. Microsoft Learn notes that a placement group cannot cross zones. So build a second, standby set in another zone.
7. **Guardrail.** Alert on the spread of receive delay between engines (p99 of engine 40 minus engine 1), and on the distributor's outgoing bandwidth use.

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
| Split by instrument | None. Removes sends. | Engines that need the whole market still get everything |
| One level of relays | One step, tens of µs (illustrative) | More VMs. Each relay can fail, so it needs a standby. |
| Group updates into packets | A few µs of waiting | The first update in each group arrives a little later |
| Durable broker | Milliseconds | Good for replay and separation, wrong for quoting |
| Send one by one (today) | Up to 300 µs at p99 | Outgoing bandwidth limit. Unfair by position. |

**Where this stops working:** strategies may compete on reaction times of a few microseconds. Then no cloud design beats the exchange's own multicast in a co-located rack (your servers next to the exchange). Those engines stay co-located, and only slower strategies move.

**Edge cases and exceptions:**

- **Recovering lost messages.** Exchange feeds use sequence numbers and a resend or snapshot channel. With unicast relays you must keep this for each channel. If not, an engine that loses one packet trades on an order book that is silently wrong.
- **Relay failure.** If a relay dies, its engines must switch to the standby and reload from a snapshot. Practise this at market opening, not on a Sunday.
- **Changing the send order.** Taking turns at who gets each message first shares the delay fairly, but raises everyone's p50. Use it only if fairness between your own strategies is a goal.

#### Follow-up question and quick answer

> **Follow-up:** Could you run software multicast on top of the virtual network to get one-to-many delivery back?
>
> **Quick answer:** Not with GRE or IP-in-IP, which Microsoft Learn says are blocked. Any such layer must use unicast, which is what a relay tree is. A publish-subscribe library can hide it, but the copies and steps are still there, and you must measure them.

> 🔗 **Go deeper:** [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills) · [Market data: the prices everyone reads](#fin-trading-anatomy/h-market-data-the-prices-everyone-reads)

### Q377. Slow desktops back up the price server

> **Scenario.** A broker's price server sends updates for 8,000 instruments to 30,000 client desktops. A few hundred clients on slow networks cannot keep up, and their send queues grow to hundreds of megabytes. Then the server's garbage collection delays prices for everyone, and p99 rises from 5 to 400 ms. Do you conflate updates (keep only the latest price per instrument), disconnect slow clients or send them updates less often? What must a client be told when its data has been conflated?

> **The idea:** A slow reader makes messages pile up in the server's memory. For prices, keep only the latest one and limit each queue.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a broker streams live prices to 30,000 traders' screens. A few hundred traders on bad connections cannot receive them fast enough. So the server stores a huge pile of unsent prices for them. Managing this pile slows the server. Now everyone sees prices late, including traders on good connections.

**The everyday analogy:** a harbour officer writes the wind forecast on a board every few minutes for sailing boats. One sailor is out of earshot for an hour. Nobody saves an hour of old forecasts for him. When he returns, he reads the latest one, with the time written beside it. The comparison fails in one place. A sailor does not trade on the forecast. A client might place an order on a price they think is live. So the time stamp is not just a courtesy. It is a safety control.

#### Architectural answer

**1. Root cause / core challenge**

A queue with no limit for each connection turns a slow reader into **used server memory**. Each individual update is queued for a client that cannot keep up, so the queue grows without limit. In .NET, those buffers live a long time and move into the older GC (garbage collection, automatic memory clean-up) generations.

A full clean-up then pauses the whole program. So 29,700 healthy clients pay for a few hundred slow ones. That is why p99 went from 5 to 400 ms for everyone.

The limit is clear when you ask what the client needs: **the latest price for each instrument**, not every price.

**Worked example (illustrative message size):**

- Updates are 200 bytes.
- A conflated client (one that gets only the latest value) needs at most 8,000 × 200 B = 1.6 MB of waiting data. That is because each instrument holds one latest value.
- Today's queues hold hundreds of megabytes.
- 300 slow clients at 300 MB each is about 90 GB of constantly changing memory. With conflation it is under 0.5 GB.

**How to prove it:** measure waiting bytes and the age of the oldest unsent message for each connection. Measure GC pause times with `dotnet-counters`. Plot fast clients' p99 against total waiting bytes.

**2. Production architectural fix**

1. **Conflate for every client, by design.** Conflate means replace older unsent prices with the newest one. Keep one shared "latest price" table for all instruments. Each connection holds only a **dirty set**: the IDs of instruments that changed. When the socket can accept data, the writer goes through the set and sends the current value of each. A fast client sees every tick (price change). A slow one sees fewer, newer ones. Memory per client depends on the number of instruments, not on time.
2. **Put slow clients in a slower group.** If a client stays behind for more than a few seconds, send it updates on a timer. For example, send a snapshot of its subscribed instruments every 500 ms (illustrative). If it cannot manage even that, disconnect it with a reason code. It then reconnects with a smaller watchlist.
3. **Tell the client the truth in every message:**
   - A number or version for each instrument, so the client knows updates were skipped.
   - The server's time from the source, so the screen can show how old the price is.
   - A "conflated" or "slowed" flag on the stream, shown on screen (for example a "delayed" label when the age passes 1 second).
4. **Never trust the client's price for an order.** The order path checks again against the live price, with a small allowed difference. It rejects the order, or offers a new price, if the client's price is too old.
5. **Protect the busy path from GC pauses.** Reuse buffers from a pool and keep per-connection objects small. Think about a separate process for each group of connections. Then one group's memory pressure cannot pause another.
6. **Guardrail.** Alert on the number of clients in the slowed group. Alert on any connection with more waiting bytes than conflation allows, because that means a bug.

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

A `Channel` (a .NET queue) with `BoundedChannelFullMode.DropOldest` also limits memory. But it drops the oldest item across all instruments. So a quiet instrument's only update can disappear. A dirty set per instrument never loses the latest value.

**3. Key trade-offs**

- **Conflation:** memory is limited and delay is fair, but slow clients miss some ticks. It is wrong for clients that need every trade record, such as audit or tick-database feeds. Give those a separate, durable stream.
- **Slowed group:** the cost is predictable, but some traders get a worse service. Show them which group they are in.
- **Disconnecting:** protects the server, but a trader may lose prices at a busy moment. Always send a reason and a reconnect hint.

**Where this stops working:** at market opening, most clients, not just a few hundred, may fail to keep up. Then conflation hides a lack of capacity. Send fewer updates from the source, or move to regional edge servers closer to the clients.

**Edge cases and exceptions:**

- **Calculated values.** The client may calculate a spread or index from two conflated prices. It could mix a new price with an old one. Calculate these on the server and send them with their own time.
- **Company proxies that store data.** Some proxies hold WebSocket frames. The server then sees a fast reader that is really a full proxy buffer. Track confirmations from the application, not only writes to the socket.
- **Reconnect storms.** If you disconnect 300 slow clients at once, they return at once. Add a random delay to the reconnect hint.

#### Follow-up question and quick answer

> **Follow-up:** A regulator asks whether clients with conflated data were shown a misleading price. What proof do you keep?
>
> **Quick answer:** For each session, log when the client changed group and the conflation flag sent. For every order, log the client's quoted price, its age and the live price at the check. This shows the client was told the price's age and orders were checked against live data.

> 🔗 **Go deeper:** [Market data: the prices everyone reads](#fin-trading-anatomy/h-market-data-the-prices-everyone-reads) · [Q227. G1 pauses break a market-making quote budget](#perf-m05/h-q227-g1-pauses-break-a-market-making-quote-budget)

### Q378. Pre-trade risk service eats the order budget

> **Scenario.** An electronic broker's order gateway calls a separate risk service over the network for every order, to check limits and typing errors such as huge amounts. At p99 the call takes 180 microseconds of a 250-microsecond internal budget, and at market open 60,000 orders a second wait behind it. Do you put the checks inside the gateway with limits held locally, keep a central service that gives out slices of limits in advance, or split by client? How do you keep the emergency stop (kill switch) working in each case?

> **The idea:** A network call adds far more time than a small check does. Move checks closer, and share limits in advance.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** before an order goes to the exchange, the broker must check it. It must not be too big or beyond the client's limits. Today every order waits for a call to a separate risk service. That call uses most of the allowed time. At market opening, orders queue for it.

**The everyday analogy:** a market stall assistant must run to the owner's office to approve every sale. Instead, give each assistant a small allowance to sell against, refilled by the office. Then sales stop waiting. The owner keeps a whistle. One blast and every stall stops selling at once. The comparison fails in one place. A whistle is heard at once. A stop message to many gateways takes time to arrive, so you must limit and test that time.

#### Architectural answer

**1. Root cause / core challenge**

Two effects add up:

- **Fixed cost:** a network round trip plus serialisation (turning data into bytes) takes tens of microseconds, even in a good data centre. The check itself takes well under a microsecond in memory. It compares quantity, price range and remaining credit.
- **Queueing:** by Little's law (in flight = arrival rate × time), 60,000 orders a second × 180 µs = 10.8 calls in progress on average. The gateway may run fewer than 11 calls at once. Or the risk service may handle a shared limit one at a time. Then orders queue. At market opening, queueing turns 180 µs into a broken time budget.

The design problem is **shared data**. A client's credit limit must be used exactly once across all gateways. That is why the check became one central service.

The rules:

- In the US, SEC Rule 15c3-5 requires pre-trade controls under the broker's **direct and exclusive control**.
- In the EU (MiFID II), RTS 6 Article 12 requires a kill function. According to ESMA's Q&A, it can immediately withdraw any or all open orders from any or all venues (exchanges).

A library inside the broker's own process is still under the broker's control. The kill switch is the harder part.

**How to prove it:** put traces around the risk call, split into network, queue and check time. Make a chart of calls in progress at market opening.

**2. Production architectural fix**

1. **Move the checks with no shared data into the gateway now.** These are fat-finger rules (catching typing mistakes), price ranges, symbol restrictions and maximum order size. Run them inside the gateway as a versioned library. The central service sends the rules. This removes the call for checks that need no coordination.
2. **Give out shared limits in slices.** The central risk service owns each client's credit. It gives each gateway a **slice** (for example 10% of remaining credit, illustrative). The gateway subtracts from its slice locally, in nanoseconds. It asks for more when the slice falls below a level, away from the order path. Fills and cancels are reported back to the centre.
3. **Split by client where possible.** Send each client to one home gateway that owns the whole limit. This is the simplest and exact. But a very active client can overload its gateway, and failover must move the limit too.
4. **Make the kill switch fail closed in every design** (when in doubt, stop trading):
   - A separate control channel from the risk service to every gateway, not shared with orders.
   - Each gateway holds a **lease** (a time-limited permission). If it hears no heartbeat from the risk controller for, say, 50 ms (illustrative), it stops accepting new orders.
   - Kill means: set slices to zero, reject new orders, send "cancel all" to venues, and confirm.
   - Each month, practise and measure two times: kill to last accepted order, and kill to all open orders cancelled.
5. **Guardrail.** A release check rejects any gateway version whose built-in checks differ from the central rule version. The risk service reports how much of each client's slices is used.

**3. Key trade-offs**

| Option | Order-path cost | Kill switch | Risk |
|---|---|---|---|
| Central call (today) | 180 µs at p99 | One place | Queueing at market opening |
| Checks with no shared data, inside the gateway | Under a microsecond | Rules sent out. Versions may differ. | Rules must be rolled out carefully |
| Limit slices | Under a microsecond, local | Set slices to zero, plus lease | Credit stuck in unused slices |
| Split by client | Under a microsecond | Per gateway | Very active clients. Failover moves limits. |

**Where this stops working:** slices fail for limits that must be exact across the whole company in real time. An example is a very small remaining credit spread over many gateways. When remaining credit is below the total of the slices, use central checks for that client only.

**Edge cases and exceptions:**

- **Stuck credit.** A client with a slice on each of 10 gateways may be rejected on one while others have unused credit. Rebalance slices when a rejection happens, not on a timer.
- **Leases and clock pauses.** A gateway may be paused by GC or machine maintenance. It may wake with an expired lease it has not noticed. Check the lease against a monotonic clock (one that only moves forward) before every order, not on a timer.
- **Cancel-on-disconnect.** A venue's cancel-on-disconnect removes only orders sent on that session. Orders on other sessions still need an explicit "cancel all".

#### Follow-up question and quick answer

> **Follow-up:** The compliance team asks how you know every gateway ran the same fat-finger rules at 09:30:00.
>
> **Quick answer:** Each order records the rule version that approved it, and each gateway reports its loaded version in every heartbeat. The risk service does not renew the lease of a gateway on the wrong version. So a mismatch stops trading, instead of trading on old rules.

> 🔗 **Go deeper:** [Kill switch and market-access controls](#fin-interview-tier3/h-q54-design-apexwealth-s-kill-switch-and-market-access-controls-last-quarter-someone-typed-1-000-000-shares-instead-of-1-000) · [Determinism: why one thread beats many](#fin-matching-engine/h-determinism-why-one-thread-beats-many)

### Q379. Kernel network stack is half of tick-to-trade

> **Scenario.** On cloud virtual machines with accelerated networking, a market maker's time from price update to order is 60 microseconds at the median and 400 at p99.9. Profiling shows that about half of the median is in the operating system's network layer, and most slow cases come from interrupts and task switching. The team is thinking about kernel bypass, reserved CPUs and busy polling. What do you expect each to gain, what does each cost in CPU and operations? When do you stop and keep this work in a shared data centre near the market?

> **The idea:** On very fast paths, the operating system itself takes a large share of the time. Measure that split before you replace it.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** a trading program sees a price and responds in 60 millionths of a second for a typical tick (price update). One tick in a thousand takes 400. Half the typical time is spent in the operating system passing packets around. The slow ticks happen because something interrupts the program. The team has three tools to speed it up, and each has a price.

**The everyday analogy:** a hotel helper waits in a back room until the door bell rings, then walks out. A doorman who stands at the door all day reacts at once, but you pay a whole person to stand there. A private door straight to the guest's room is even faster, but now you must guard it yourself. The comparison fails in one place. In a hotel you own the building. In the cloud, the owner can still pause the whole building for maintenance, whatever your doorman does.

#### Architectural answer

**1. Root cause / core challenge**

First split the time:

- **Median 60 µs, about 30 µs in the kernel network stack** (the operating system's networking code). This includes the interrupt, softirq (follow-up work), socket buffers, the copy into the program's memory and waking the waiting thread.
- **p99.9 400 µs:** the thread was taken off its core, an interrupt arrived on that core, or a timer or another program took the CPU. These are **scheduling** problems, not network problems.

What each tool targets:

| Tool | Targets | Expected effect (illustrative, measure) |
|---|---|---|
| CPU isolation and IRQ affinity | Tail (the slowest cases) | Removes most interrupt and context-switch spikes on trading cores |
| Busy polling (`SO_BUSY_POLL`) | Wake-up cost and tail | Removes the sleep and wake-up. Keeps the kernel stack. |
| Kernel bypass (DPDK) | Median | Removes most of the 30 µs kernel path |

- CPU isolation keeps some cores only for your threads. IRQ affinity chooses which cores handle interrupts.
- Busy polling means the program keeps checking for data and never sleeps.
- Kernel bypass means the program talks to the network card without the operating system.

Microsoft Learn's DPDK page says DPDK bypasses the VM's kernel network stack using poll-mode drivers, and needs accelerated networking. The kernel documentation says busy polling spends CPU to get lower delay, and can keep a core at 100%.

**How to prove it:** record times at each stage (network card receive, program receive, decision, send) in an HDR histogram (a precise latency chart). Use `perf sched` or ftrace to see context switches on the trading cores during the slowest ticks.

**2. Production architectural fix**

1. **Isolate first: it is cheapest and targets the tail.** Reserve cores for the trading threads (`isolcpus`, `nohz_full`) and pin the threads to them. Move interrupts and background tasks to other cores (IRQ affinity). Keep the network card queues on the same NUMA node (the same group of CPU and memory). This often cuts p99.9 sharply, with no code change.
2. **Add busy polling on the market-data and order sockets.** Turn it on for each socket, not for the whole system. The kernel documentation warns that the global setting affects every epoll application. The cost is one core spinning for each group of polled sockets.
3. **Use kernel bypass only if the median still matters.** DPDK with the NetVSC poll-mode driver (Microsoft Learn's recommended main driver on Azure) removes the kernel path. But then you own a network stack inside your program, plus hugepages (large memory pages) and tools. `tcpdump` and normal socket metrics no longer see the traffic. Microsoft Learn also notes that the VF (virtual network card) can be taken away during host maintenance. Traffic then uses the slower path.
4. **Place servers well.** Use a proximity placement group with accelerated networking for the feed handler, strategy and order gateway.
5. **Know the cloud's limit.** Microsoft Learn's time-sync page says memory-preserving maintenance can pause a VM for up to 30 seconds. No setting inside your VM removes that. Your p99.99 includes the cloud provider's actions.
6. **Decide when to stop.** Light in fibre takes about 5 µs per kilometre one way. Say the nearest Azure region is 50 km from the exchange's matching engine (illustrative). Then the round trip alone is about 500 µs, more than eight times today's median. A market maker competing on speed to the exchange loses that race in the cloud, whatever the software does. Keep it co-located. Move only strategies that do not depend on raw speed.

**3. Key trade-offs**

- **Isolation:** reserved cores sit idle between ticks, and you need a bigger VM. Low risk to operate.
- **Busy polling:** uses a whole core for each polled group and more power, but normal tools still work.
- **DPDK:** improves the median the most, at the highest engineering and operating cost. Your team now owns a network stack.
- **All three together** on a 16-core VM can leave fewer than half the cores for the real strategy work.

**Where this stops working:** at some point, the time inside the VM is a small part of the round trip to the exchange. Then more tuning gains nothing, because network distance is most of it. Stop there, and keep the speed-critical strategy in a co-located rack with hardware timestamps.

**Edge cases and exceptions:**

- **Hyperthreads.** A core's two hyperthreads share the same processing units. If another program runs on the twin of an isolated thread, the slow tail returns. Isolate whole physical cores where the VM shows them.
- **Heavy logging.** Writing logs directly from the trading thread brings back system calls. Instead, write to a lock-free ring buffer that another core empties.
- **Settings that drift.** A new VM image or kernel update can silently reset IRQ affinity. Check the settings at start-up, and refuse to trade if they are wrong.

#### Follow-up question and quick answer

> **Follow-up:** The team wants to run the strategy on bigger VMs instead. Will it help?
>
> **Quick answer:** Only if the bigger size gives more isolated cores or more network bandwidth that you lack. A bigger size does not remove the kernel path, interrupts or maintenance pauses. Measure the tail on the new size before you pay for it.

> 🔗 **Go deeper:** [Q227. G1 pauses break a market-making quote budget](#perf-m05/h-q227-g1-pauses-break-a-market-making-quote-budget) · [Cloud or colocation next to the exchanges](#fin-interview-tier3/h-q56-should-apexwealth-s-trading-platform-run-in-the-cloud-or-in-colocation-next-to-the-exchanges)

### Q380. Which trading systems belong in co-location

> **Scenario.** An investment bank runs 40 trading apps in two data centres near the exchanges, and the leases end in three years. Engineering wants to move everything to Azure, while the trading teams say every system is delay-critical. Measured order delay ranges from 20 microseconds for market making to 900 milliseconds for client-website orders. How do you sort apps into speed levels with evidence, decide which stay near the markets, and build the cost case for each level?

> **The idea:** Not every trading system needs the same speed. Measure what delay costs each one before you choose where it runs.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank keeps 40 trading systems in rented server rooms next to the exchanges, and the leases end in three years. Engineers want everything in the cloud. Traders say every system must be next to the exchange. The measured speeds differ 45,000 times, so both cannot be right.

**The everyday analogy:** an airport fire team must reach the runway in a few minutes, so its station is beside the runway. The fire brigade's pay office does not need a runway view and can be in the city. Ask each department to show what a minute's delay costs. Then only the truly time-critical ones stay at the runway. The comparison fails in one place. A law sets fire response time. Competition sets most trading speed needs, and they change as rivals get faster or slower.

#### Architectural answer

**1. Root cause / core challenge**

"Latency-critical" means **money is lost for each unit of delay**, and nobody has measured it. The order-path figures show four very different groups:

| Tier | Order path | Typical systems | Natural home |
|---|---|---|---|
| T0 | under 100 µs | Market making, latency arbitrage | Co-location beside the venue |
| T1 | 100 µs to 10 ms | Algo execution, smart order routing, client DMA | Co-location or a nearby facility. Test cloud. |
| T2 | 10 to 100 ms | OMS, pre-trade compliance, RFQ | Azure region near the venues, ExpressRoute |
| T3 | over 100 ms | Client portal (900 ms), post-trade, reporting | Azure |

The limits are illustrative. The evidence decides where each app goes. A useful physical fact: light in fibre travels about 1 km in 5 µs. A system with a whole path of 20 µs cannot afford even a few kilometres. A 900 ms portal will not notice 50 km.

**2. Production architectural fix**

1. **Measure the true path for all 40 apps,** with clocks you trust (see Q381). Measure from order arrival to the exchange's confirmation, p50 and p99.9.
2. **Measure the effect of delay, not just the speed.** For each T0 to T2 app, run a **delay-adding test**. Add a fixed delay (for example 100 µs, then 1 ms, illustrative) to a small share of orders. Compare with normal orders:
   - fill rate (share of orders filled)
   - slippage (worse price than expected)
   - adverse selection (being traded against just before the price moves against you).

   If a 1 ms delay changes nothing you can measure, the app is not latency-critical, whatever the desk believes.
3. **Ask each desk for the revenue at risk,** with the test as proof. Apps with a measurable loss stay co-located. Apps without one move.
4. **Build the cost case for each tier, as a cost per unit:**
   - Co-location: racks, power, cross-connects (direct cables to the exchange), exchange market-data lines, hardware replacement and staff. Divide by orders or by revenue.
   - Azure: compute, ExpressRoute, egress and the rebuilding work. Divide the same way.
   - Add the cost of a slower path, taken from the test. Then a move that loses trades shows its true price.
5. **Make the co-location space smaller, do not close it.** Renew the lease for T0 and T1 apps only. This is usually a few racks, not two halls. Connect them to Azure over ExpressRoute for everything else.
6. **Do the regulatory work at the same time.** Putting trading systems in the cloud needs notifications and exit plans. The regulators' rules on outsourcing and technology suppliers require them. Clock-sync duties follow each system wherever it runs.
7. **Rules and rollout.** A latency tier board owns the list of tiers. Its members are the CTO, head of electronic trading, CRO (chief risk officer) and head of architecture. Each app's tier needs evidence and is reviewed every year. Move T3 first (low risk, proves the platform), then T2. Decide T1 in year two, after the tests have run through a volatile market period.

**3. Key trade-offs**

- **Evidence takes time:** delay tests must run in busy and quiet markets, and they cost a little real profit. That cost is small compared with a wrong three-year decision.
- **Two places:** co-location plus cloud means two ways of working, two security models and a link between them that becomes critical.
- **Moving T2 apps** to the cloud adds a network step for the co-located T0 and T1 systems that call them. Keep systems that wait on each other in the same tier.
- **Room to grow:** a smaller lease is cheaper but harder to expand if a new strategy needs space.

**Where this stops working:** the business may plan to grow T0 strategies a lot. Then making co-location smaller locks it into space it will outgrow. Sign for the expected T0 growth and move only T2 and T3.

**Edge cases and exceptions:**

- **Hidden calls that wait for a reply.** A "T3" reference-data service called on every order is really T1. Classify each service by its most critical caller. Find it in traces, not in the owner's description.
- **Market-data needs.** An app may accept slow orders but need full-speed market data, which is costly to bring into the cloud. Include the data feed in its tier cost.
- **Exchange moves.** Exchanges sometimes move their matching engines. Link the lease to a review when a main exchange moves.

#### Follow-up question and quick answer

> **Follow-up:** A desk head refuses the delay test on their orders. What now?
>
> **Quick answer:** Offer it on a very small, limited share of orders with a stop-loss, or replay old orders through a simulator with added delay. If they still refuse, the app stays in its tier, and the desk pays the full co-location cost per order in its profit and loss. That usually changes the discussion.

> 🔗 **Go deeper:** [Cloud or colocation next to the exchanges](#fin-interview-tier3/h-q56-should-apexwealth-s-trading-platform-run-in-the-cloud-or-in-colocation-next-to-the-exchanges) · [Q186. Latency SLOs versus regulatory impact tolerances](#perf-m04/h-q186-latency-slos-versus-regulatory-impact-tolerances)

### Q381. Clock drift makes hop latencies negative

> **Scenario.** A brokerage's order path crosses its own gateways, an ExpressRoute link and services on Azure. Its delay dashboards subtract times recorded on different machines. Those clocks differ by up to 2 milliseconds, so some steps show negative delay and the reported p99 changes from day to day. Regulators also expect correct timestamps on orders. How do you set a clock-sync standard across both sites and measure one-way delay you can trust? Which systems need microsecond accuracy?

> **The idea:** Two computers' clocks never agree exactly. A time difference smaller than that error can't be trusted.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the firm measures each step of an order by comparing clocks on different computers. Those clocks differ by up to 2 thousandths of a second. Some steps seem to finish before they start. The dashboards cannot be trusted. Regulators also expect order times to be accurate.

**The everyday analogy:** in a relay race, a different official times each handover, each with a stopwatch that nobody set together. One part of the race shows a runner finishing before starting. The fix is one starting signal that all watches are set by. A time counts only if both watches are known to agree. The comparison fails in one place. Stopwatches drift slowly and steadily. Computer clocks can jump when a time service corrects them, which creates negative times at once.

#### Architectural answer

**1. Root cause / core challenge**

A delay between two computers is `t_receive(host B) - t_send(host A)`. Its error is **both clocks' errors combined**. With errors up to 2 ms, any step shorter than about 2 ms can come out negative.

**Worked example:**

- A true step takes 0.8 ms.
- Computer B's clock is 1.5 ms behind computer A's.
- Measured: 0.8 - 1.5 = -0.7 ms.
- Tomorrow B is 0.5 ms ahead. Measured: 1.3 ms.

So the p99 changes come from clock movement, not from how the service behaves.

The rules give numbers:

- **EU MiFID II, RTS 25 (Delegated Regulation 2017/574):**
  - High-frequency automated trading needs clocks within **100 µs of UTC** (world standard time), recorded to **1 µs**.
  - Other automated and general trading needs 1 ms.
  - Voice trading, and requests for quotes that need a person, need 1 second.
- **US, FINRA Rule 6820 (CAT):**
  - Business clocks within **50 ms** of NIST time (the US standard).
  - Clocks used only for manual order events within 1 second.

On Azure:

- Host machines sync to Microsoft Stratum 1 devices (top-level time servers) with GPS antennas.
- Linux VMs show the host's clock as a PTP hardware clock (`/dev/ptp_hyperv`). PTP is a precise time protocol. The chrony time program can use this clock.
- Microsoft Learn publishes no accuracy figure. So you must **measure and prove** your own clock error.
- Learn also notes that memory-preserving maintenance can pause a VM for up to 30 seconds. The clock is corrected after that.

**2. Production architectural fix**

1. **Set a time standard with levels,** owned by enterprise architecture and compliance:
   - **Tier A (µs):** gateways facing the exchange for high-frequency trading. Use PTP in your own data centre from a grandmaster (master clock) set by GPS. Use network cards with hardware timestamps. Aim well inside 100 µs.
   - **Tier B (under a millisecond):** automated order handling, including Azure services. Use chrony with `/dev/ptp_hyperv`, and monitor the clock error all the time.
   - **Tier C (milliseconds to seconds):** portals, back office, manual events. Use standard NTP (the common time protocol) or the host's time.
2. **Record clock quality with every time stamp.** Each service reports chrony's current error and spread as an error limit. So every span (timed step) says "time ± limit".
3. **Measure one-way delay only when the result means something:**
   - On one computer, use the monotonic clock (one that only moves forward) for durations. Never subtract clock-of-day times.
   - Between computers, report the delay with both error limits added. If the error is bigger than the step, show the step as "cannot be measured at this level".
   - For the ExpressRoute step, use round-trip time divided by two. This assumes both directions are equal, so label it. Or use a network tap (a device that copies traffic) that times both directions on one clock.
4. **Mark clock events.** Record chrony clock jumps and VM pauses in the trace store. Leave spans that cross one out of the percentiles.
5. **Proof for regulators.** Keep clock error logs for each computer. Show how each tier traces back to UTC. Alert when a computer goes over its tier's limit. Mark any order timed by a computer outside its limit.

```bash
# chrony.conf on Azure Linux VMs (from Learn)
refclock PHC /dev/ptp_hyperv poll 3 dpoll -2 offset 0 stratum 2
makestep 1.0 -1
```

**3. Key trade-offs**

- **Hardware PTP in your own data centre:** grandmasters, GPS antennas and suitable switches cost money and need special skills. So keep Tier A small.
- **Azure host time:** simple and good. But with no published accuracy, you must do the measuring. If a Tier A system must run in Azure, prove its clock error first.
- **Error limits on dashboards** look less tidy, and some steps become "cannot be measured". But they stop people tuning the wrong service.
- **Leaving out spans** near clock jumps loses data. Keep the raw spans for audit.

**Where this stops working:** a strategy's steps may take a few microseconds. No software clock sync on a VM can measure that. Then measure inside one computer, or with one capture device that sees both ends of the step.

**Edge cases and exceptions:**

- **Leap seconds and smearing.** An extra second is sometimes added to world time. One time source may spread it over hours (smearing), and another may jump. Then clocks differ by up to a second for hours. Choose one rule for all systems.
- **Two PTP devices on a VM.** With accelerated networking, the network driver can create a second `/dev/ptp` device. Use the `/dev/ptp_hyperv` link, as Microsoft Learn advises. If not, chrony may follow the wrong clock.
- **Where you stamp the time.** An app may stamp an order when it builds the message, not when it sends it. Then it hides queueing time. Stamp at the moment of sending on the socket.

#### Follow-up question and quick answer

> **Follow-up:** Can you report true one-way delay over ExpressRoute at all?
>
> **Quick answer:** Only as accurately as the two ends' combined clock error. With PTP on-premises and a well-measured Azure clock, that may be enough for millisecond steps. If not, report round trip over two, labelled as an estimate. Alert on changes in round trip time, which needs no agreement between clocks.

> 🔗 **Go deeper:** [Clocks you can't trust](#sd-coordination/h-part-e-clocks-you-can-t-trust) · [Q185. Market data p99.99 jitter costs members fills](#perf-m04/h-q185-market-data-p99-99-jitter-costs-members-fills)

### Q382. Copy trading fans one order out to 400,000

> **Scenario.** A social trading app lets users copy popular traders automatically. When a star trader with 400,000 copiers buys a share, the app sends 400,000 separate orders through its broker, who accepts 5,000 a second. The last copiers' orders fill 80 seconds later at worse prices, and they complain it is unfair. Do you join the copies into large block orders and share out the results afterwards? How do you keep the sharing fair and checkable while staying within the broker's limits?

> **The idea:** A broker with a fixed rate fills thousands of small orders one after another. One combined order gives followers a fairer price.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** when a famous trader buys a share, the app buys the same share for 400,000 followers, one order at a time. The broker accepts only 5,000 orders a second. So the last followers buy more than a minute later, usually at a higher price. They feel cheated, and they are right: their place in the queue decided their price.

**The everyday analogy:** a tour guide with 400 people buys museum tickets at the window one at a time. The last group gets in near closing time. One group ticket, bought once and shared out, lets everyone in together at the same price. The comparison fails in one place. Museum tickets do not get dearer as you buy more. A very large share order can push the price up, so you must carry it out carefully.

#### Architectural answer

**1. Root cause / core challenge**

The maths is in the scenario: 400,000 ÷ 5,000 = **80 seconds** to send all orders. In a moving market, copier number 400,000 pays the price 80 seconds later. All the followers are buying the same share, so that price is usually worse. The unfairness is built in: place in a queue decides price.

A block order (one large order for many clients) changes the question. It is no longer "who goes first" but "how do we share one trade". With one parent order, every copier gets the **same average price** for the same fill. So the design itself makes it fair.

Two new problems appear:

- **Market impact** (your order moves the price): 400,000 copies × 5 shares (illustrative) is a 2-million-share order. Sent all at once, it moves the price. An execution algorithm (software that trades a large order in pieces) must work it over time.
- **Rules:** under MiFID II's delegated rules (Article 68 of Regulation 2017/565), a firm may combine client orders only on certain conditions. These include a written order allocation policy. Partly filled orders must be shared under that policy. Check the rules in each country you serve.

**2. Production architectural fix**

1. **Build the block only from copiers who qualify.** When the star's order arrives, take a snapshot of each copier's settings, cash, limits and suitability. Remove anyone who fails, before combining. Each copier's wanted quantity is fixed at that moment.
2. **Send one parent order for each instrument and side (buy or sell),** or a few if the broker limits order size. Let the broker's algorithm work it, for example volume-weighted or percentage-of-volume. The broker limit of 5,000 orders a second no longer matters, because it is one order.
3. **Share out fills pro rata** (in proportion to wanted quantity), at the average price. Use fractions of a share if the broker allows. If not, round down. Give out the left-over whole shares by a fixed, logged rule. For example, largest remainder first, with ties broken by a seeded random order.
4. **Handle partial fills by policy.** If only 60% fills before the time limit, every copier gets 60% of their quantity. Never "first come, first filled".
5. **Handle the star's own order.** The star must not trade ahead of the block using knowledge of the followers' orders. Either include the star's order in the same block, or run it first under a published rule.
6. **Make it auditable.** Store a record for each block: copier snapshot, who qualified, fills, average price, rounding rule, algorithm version and a hash (digital fingerprint). Then anyone can recalculate any copier's share.
7. **Guardrail.** Alert when a block takes too long, or when its slippage against the price at arrival is too large. Show each copier their allocation result on their statement.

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
| Block plus allocation | Same price for all, one order | An allocation system, a regulatory policy and telling clients |
| Worked by algorithm | Less effect on the price | Fills take minutes. The star's and copiers' prices may differ. |
| Fractions of shares | Exact proportion | The broker must support it. More records. |
| Separate orders (today) | Simple | An 80-second queue decides price |

**Where this stops working:** a copier may set their own limit price or stop price that differs from the star's. Then they cannot share one block. Put copiers with the same instructions into blocks. Send the special ones as separate orders, within a rate allowance.

**Edge cases and exceptions:**

- **A copier cancels during the trade.** A copier who stops copying while the block is running still owns their share of fills so far. Write this in the terms and in the allocation code.
- **Company event or trading halt.** If the share stops trading during the block, cancel the unfilled part for everyone in proportion. Never send only some copiers another way.
- **The star sells soon after buying.** A sell block may arrive while the buy block is still running. Offset them by policy, or run them in order, but never leave copiers holding a negative number of shares.

#### Follow-up question and quick answer

> **Follow-up:** A copier says the block gave them a worse price than they would have got alone. How do you answer?
>
> **Quick answer:** Show their record: wanted quantity, block average price and the price when the star traded. Then show the other case: the price when position N in an 80-second queue would have traded. Publish both measures every month for all copiers, so fairness is shown with data.

> 🔗 **Go deeper:** [OMS, EMS, SOR, brokers and venues](#fin-trading-anatomy/h-oms-ems-sor-brokers-and-venues) · [Q1. Celebrity go-live melts one follower partition](#perf-m01/h-q1-celebrity-go-live-melts-one-follower-partition)

### Q383. Ad auctions add 120 ms to product listings

> **Scenario.** A retail group runs its own shop advertising network on 18 brand sites. On every search and category page, it runs a live auction for sponsored places among bids from up to 25 advertisers. The page waits for the auction, which adds 120 ms at p50 and 450 ms at p99 to product lists, and sales fall on the slowest pages. Ad money is now a large source of profit. How do you set the auction timeout and show pages without waiting for ads, and how do you compare ad money with lost sales?

> **The idea:** A page that waits for many bidders waits for the slowest one. Set a time limit and don't block the page.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the group's shops now earn real money from showing paid (sponsored) products. To choose which to show, every search page runs a quick auction, and the page waits for it. Shoppers wait longer and some leave. The group may lose more in sales than it earns from ads.

**The everyday analogy:** a newsagent will not open the shutters until the poster man has put today's adverts in the window. On a quiet morning he is on time. On a busy one, customers walk to the next shop. Open the shutters on time and let him put up posters while customers look around. The comparison fails in one place. A late poster still earns its fee. A sponsored slot filled after the shopper has scrolled past earns little. So "late" must still mean "soon".

#### Architectural answer

**1. Root cause / core challenge**

The auction is a **fan-out with a slow one** (it asks many bidders and waits for all). The slowest of up to 25 bidders decides when it ends. So the p99 (450 ms) belongs to whichever bidder was slow that time. The page draws only after the auction, so every product list waits for it.

A retail media auction (ads sold by a shop on its own site) mostly uses the shop's own data. Advertisers' campaigns, budgets and bids for sponsored products are in the retailer's systems. The "bidders" may be internal services that call remote advertiser systems for every page.

Then the design pays network delay for decisions it could make from data it already has.

**Worked example (illustrative figures):**

- A listing page earns 4 units of ad revenue per 1,000 views.
- 3% of listing views become orders worth 2 units of profit margin each. That is 60 units per 1,000 views.
- Say the 120 ms costs 2% of sales (measure this with your own test). That is 1.2 units of margin lost per 1,000 views. So ads still win by 2.8.
- At p99, say 450 ms costs 8%. Then the loss is 4.8, and those pages lose money.

The answer depends on your own measured results, not a general rule.

**2. Production architectural fix**

1. **Do not make the page wait for the auction.** The server draws the normal (organic) product list at once. It keeps space of a fixed size for sponsored slots, so nothing jumps. Run the auction at the same time and fill the slots when ready.
2. **Set a strict time limit.** Give the auction a deadline (for example 80 ms on the server, illustrative). Pass it to outside bidders as `tmax` in OpenRTB (the ad-bidding standard). It means "maximum time in milliseconds the exchange allows for bids to be received". At the deadline, close the auction with the bids that arrived. Late bidders lose that ad view.
3. **Run bidding inside your own process where you can.** Load campaigns, budgets, targeting and bids into an in-memory index for each site, refreshed every few seconds. An auction over 25 campaigns inside the program takes milliseconds. Call outside only for partners who really bid in real time.
4. **Give bidders a target they must meet.** Publish each bidder's timeout rate and p99. Bidders that often time out get only a share of requests. Put this in the contract.
5. **Have a backup.** If the auction misses the deadline, show the shop's own offer or the best saved bid for that category, not an empty space.
6. **Compare ad money with sales by experiment.** Keep a holdout: a small share of traffic with no sponsored slots. Also test groups with different deadlines. For each group, measure ad revenue and margin from orders per 1,000 views. The CFO, the retail media director and the head of online shopping agree the decision rule first: choose the deadline that earns the most in total per view.
7. **A group standard across 18 sites.** The architecture board publishes a rule: "third-party and ad content never blocks first render" (the first drawing of the page). Measure it with real users' Largest Contentful Paint (when the main content appears) and ad delay per site. Start with the three largest sites, then the rest.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Fill ad slots after the page draws | Product lists at full speed | Some ads are seen later, so fewer may be seen at all |
| Strict deadline | p99 has a limit | Some money lost from slow bidders |
| Auction inside the process | Milliseconds, no fan-out | Campaign data must be copied. Partners have less freedom to bid live. |
| Holdout experiment | A real answer | You give up a little ad money during the test |

**Where this stops working:** most ad money may come from outside automated buyers who must bid in real time. An auction inside your process cannot replace that. Then the only tools are the deadline and filling slots late, and the deadline becomes a business negotiation.

**Edge cases and exceptions:**

- **Sponsored products mixed into the normal results.** If they are inside the grid, not in separate slots, drawing without them reorders the grid when ads arrive. Mix them on the server within the deadline, or keep fixed positions for them.
- **Saved bids.** A saved bid may spend from a campaign whose budget ran out a second ago. Check the budget when you show the ad, not when you save the bid.
- **Bots.** Crawlers (automated visitors) start auctions and raise costs. Skip the auction for known bots and show them only normal listings.

#### Follow-up question and quick answer

> **Follow-up:** The retail media team says a shorter deadline will cut their revenue by 10%. How do you settle it?
>
> **Quick answer:** Use the numbers from the holdout experiment, not opinions: total earnings per 1,000 views for each deadline. A shorter deadline may lose 10% of ad revenue but gain more in order margin. Then it wins, and the team's target becomes total earnings, not ad revenue alone.

> 🔗 **Go deeper:** [Q190. Testing the latency-costs-conversion claim](#perf-m04/h-q190-testing-the-latency-costs-conversion-claim) · [Q478. Tax-calculation vendor slows every checkout to 30 seconds](#perf-m10/h-q478-tax-calculation-vendor-slows-every-checkout-to-30-seconds)

> **Mini-challenge:** At market opening, a broker's order gateway sends 80,000 orders a second to a central pre-trade risk service. Each call takes 150 µs. The gateway has a pool of 8 connections, and each handles one call at a time. A dashboard compares time stamps from the two computers, whose clocks can differ by up to 1 ms. It shows the risk step moving between minus 0.3 ms and 1.7 ms. The team wants to double the risk service's CPU. What is really wrong?

<details><summary>Answer</summary>

First use Little's law:

- 80,000 × 0.000150 s = 12 calls in progress on average.
- But the pool has only 8.
- So its limit is 8 ÷ 0.000150 s, about 53,300 calls a second.

At market opening, orders arrive faster than they are handled. Delay grows with the backlog. Doubling the risk service's CPU barely helps, because the check itself takes well under a microsecond in memory. The 150 µs is mostly round trip and turning data into bytes ([Q378](#perf-m08/h-q378-pre-trade-risk-service-eats-the-order-budget)).

The dashboard cannot help either. A step shorter than the combined clock error can come out negative. So those changes are clock movement, not service behaviour ([Q381](#perf-m08/h-q381-clock-drift-makes-hop-latencies-negative)).

The fix:

- Measure with spans in the gateway, on one clock, split into network, queue and check time.
- As a short-term fix, run many more than 12 calls at once, say 20 (illustrative).
- The lasting fix is a check inside the gateway with credit slices per gateway. Use the central service only for clients whose remaining credit is too small to slice.

</details>

## Multi-tenant SaaS and noisy neighbours (Q384–Q391)

### Q384. One merchant drop slows 300 stores in a pool

> **Scenario.** A commerce platform hosts 8,000 merchant shops, with about 300 databases in each Azure SQL elastic pool (shared resources). When one merchant ran a celebrity product launch, its database took most of the pool's vCores. Checkout p99 for the other 299 shops in that pool rose from 150 ms to 1.1 seconds. Do you limit vCores per database, move big merchants to their own pools or databases, or move tenants (customers) while live? How do you spot the next big merchant before its launch?

> **The idea:** Databases in a shared pool can take each other's resources. Limit each one, and move the heavy ones out at a quiet time.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** three hundred small shops share one database computer, hoping they will not all be busy at once. One shop ran a much-advertised product launch and took most of the computer's power. So checkout for the other 299 shops became seven times slower. You need a limit today, and a way to see the next big launch coming.

**The everyday analogy:** a street laundry has 30 machines. It works because homes wash on different days. Then the hotel next door arrives on a Saturday with 400 sheets and fills every free machine. A family with one school uniform waits all afternoon. A "four machines per customer" sign fixes Saturday. Knowing the hotel has a wedding booked fixes next month. The comparison fails in one place. The pool's limit is one number for every database in it. You cannot give the hotel more without giving the same to all 300 shops.

#### Architectural answer

**1. Root cause / core challenge**

An elastic pool (databases sharing one set of resources) assumes their busy times do not happen together. Microsoft Learn says they share CPU, memory, worker threads, `tempdb` (temporary database) and log throughput. It assumes only some databases are busy at any time.

A product drop (a timed launch) breaks this in the worst way. One database goes from idle to filling the pool in minutes.

- **Nothing stopped one database taking the whole pool.** The pool has a **max vCores per database** setting. A vCore is a virtual CPU core. Microsoft Learn says it applies to every database in the pool; you cannot set it for just one. It also sets the limits on data IO, log IO, buffer pool memory and workers. If left at the pool's full size, one database can use all of it.
- **The jump is from queueing, not from a slow query.** Checkout p99 went from 150 ms to 1.1 s, about 7.3 times longer.
  - In a simple queue, response time grows with 1 ÷ (1 − utilisation). Utilisation means how busy the server is.
  - At 50% busy, that factor is 2.
  - A factor 7.3 times higher, about 14.6, needs about 93% busy (1 − 1 ÷ 14.6).

  So the 299 stores were squeezed into the few vCores the drop did not take.

**How to prove it:** in the `master` database, `sys.elastic_pool_resource_stats` shows the pool's CPU and worker percentages during the drop. Microsoft Learn suggests keeping CPU below 70% and workers below 80%. `sys.dm_db_resource_stats` in each database shows the drop database at the top.

**2. Production architectural fix**

1. **Reduce harm now: add a limit, and do not move the busy database.** Set max vCores per database to a part of the pool, for example a quarter (illustrative). This limits the drop shop's share of CPU, IO, log and workers together. Make the pool bigger if you need room. Microsoft Learn clearly advises **against moving a busy database while there is contention**. The move itself uses resources and slows the whole pool. Move quiet or moderately busy databases out instead, or wait until the peak passes.

```bash
# shape only - check the current docs
az sql elastic-pool update -g rg-commerce -s sql-eu-07 \
  -n pool-112 --db-max-capacity 4
```

2. **Group shops by size.** Use three levels:
   - pools for the many small shops, fairly full, with the per-database limit
   - pools for large shops, with fewer databases and a higher limit
   - single databases (or their own pool) for the top few, sized for their drops.

   Also add the **quarantine pool** that Microsoft Learn recommends. New shops start in a pool with plenty of spare room. They move after one business cycle, when their pattern is known.
3. **Spot the next big shop early.** Signals, from the earliest warning:
   - **A drop calendar.** Make planned launches a product feature that gives the shop a waiting room. Then shops tell you 48 hours before.
   - **Early demand.** "Notify me" sign-ups, marketing email volume and social media traffic for each store.
   - **Resource trend.** `sys.resource_stats` keeps 5-minute records for two weeks. Track each database's p95 share of its pool, week by week.

   Give each shop a score: predicted peak vCores ÷ pool vCores. Move anyone above about 15% (illustrative) while they are still quiet.
4. **Rebalance all the time, never during a peak.** A nightly job moves databases by score. Moving between pools is designed to keep the database online, with a short disconnect at the end (check the current docs). So do it at quiet hours, with clients that can safely retry.
5. **Guardrail.** Alert on Microsoft Learn's pool and database metrics. Also set a checkout p99 SLO (target) for each pool, with burn-rate alerts (alerts when the error budget is being used too fast).

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Limit per database | Takes minutes. Protects 299 stores. | Also limits the drop shop. One value for the whole pool. |
| Pools by size and single databases | Real separation, sized by group | Fewer databases per pool, higher cost per large shop, placement rules to own |
| Moving databases live | Keeps pools well used | Moves use resources. A wrong forecast means moving at the worst time. |

**Where this stops working:** one shop's drop may be more than any single database can serve. Then limits and placement only protect the others. That shop needs a waiting room, read replicas (copies for reading) and cached product pages in front of checkout.

**Edge cases and exceptions:**

- **Min vCores per database looks like a guarantee but limits how many databases fit.** Here is Microsoft Learn's example. A minimum of 2 vCores in a 20-vCore pool allows only 10 databases. With 300 databases, you cannot afford a minimum. Use the maximum instead.
- **`tempdb` is still shared.** A long transaction in one database can fill the shared `tempdb` log and fail queries in others, despite the limit. Alert on `tempdb_log_used_percent` (Microsoft Learn suggests below 50%).
- **Drops nobody announced.** A celebrity mention gives no calendar warning. The only defence is the limit, plus a traffic spike detector per shop that turns on its waiting room.

#### Follow-up question and quick answer

> **Follow-up:** The drop shop complains that your new limit made its launch slower. What do you say?
>
> **Quick answer:** The limit protects the pool it shares. Launches that are registered move to their own capacity 48 hours before. As a product, offer a "launch" level: the shop pays for its own database during the drop, instead of 299 neighbours paying with delay.

> 🔗 **Go deeper:** [Q434. Elastic pool savings assume peaks never coincide](#perf-m09/h-q434-elastic-pool-savings-assume-peaks-never-coincide) · [Q42. Merchant 40017 runs a flash sale and degrades checkout](#db-interview-tier3/h-q42-merchant-40017-runs-a-flash-sale-and-degrades-checkout-for-every-other-merchant-on-its-shard-and-in-the-shared-services-design-hot-tenant-isolation)

### Q385. One catalogue import empties a shared tenant cache

> **Scenario.** A shared shop platform uses one Redis cache for 3,000 merchants. When a large merchant reloads its catalogue of 4 million products, the new keys push other merchants' busy product pages out of the cache. The platform hit ratio falls from 94% to 61%, and database load rises six times for two hours. How do you stop one tenant pushing out the others, with memory limits per tenant, separate caches for large tenants or slower imports? What does each cost?

> **The idea:** A shared cache has no walls between tenants. One large load can push everyone else's busy data out.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** one big seller reloads its 4 million products. The import pushes every new product page into the shared cache (fast memory store). That pushes out pages that other sellers' shoppers keep asking for. So the cache misses far more often, and the database does six times the work for two hours. Every store slows down because one store reorganised its stock.

**The everyday analogy:** an office shares one fridge. One team fills it with trays for a 200-person party. To make room, the cleaner throws out whatever was put in longest ago, including everyone's daily milk. The trays are the newest, so they stay, although most will never be touched. The comparison fails in one place. Redis has no shelves with names on them. It cannot keep a team to its own shelf. It can only choose what to throw away by age or by how often it is used.

#### Architectural answer

**1. Root cause / core challenge**

First check the maths on the hit ratio (share of reads found in the cache). Misses went from 6% to 39% of reads, which is 6.5 times as many misses. So a **sixfold** rise in database load is exactly what the hit ratio predicts.

The database depends on the cache, and one tenant's (customer's) writing pattern broke it.

Three things combine:

- **The import writes into the cache.** Every reimported product is written as a new key, so 4 million entries arrive in a burst. At an illustrative 6 KB per saved product piece, that is about 24 GB. Microsoft Learn also mentions 50 to 100 bytes of extra memory per key, another 200 to 400 MB. Most of these products will not be viewed for days.
- **Removing the oldest favours the burst.** Under an LRU (least recently used) eviction policy (the rule for what to remove), the import's keys are the newest used. So other shops' pages, read a few minutes ago, go first.
- **There is no boundary between tenants.** Azure Managed Redis supports one database per instance, and Redis has one memory limit for all keys. It has no built-in memory quota per tenant.

One important detail: Microsoft Learn says the default policy on Azure Managed Redis is `volatile-lru`. Only keys with a TTL (expiry time) can be removed. If the import writes keys **without** a TTL, they can never be removed. Then the only victims are the well-behaved shops whose keys have TTLs.

**How to prove it:** the evicted-keys and cache-miss metrics jump when the import starts. Hit counts in the app for each tenant prefix show the big shop's ratio flat and everyone else's falling. Check the `TTL` and `MEMORY USAGE` of a sample of the import's keys, to see their size and whether they expire.

**2. Production architectural fix**

1. **Stop imports from filling the cache.** Change the import to **invalidate, not write** (delete the old entry instead of writing a new one). Delete the keys of changed products in batches. Normal cache-aside reads (load into cache only when asked) then refill only what shoppers request. This one change removes most of the 24 GB burst. Use `UNLINK` (background delete) in batches, so the deletes do not themselves overload the shard.
2. **Limit the import's cache work.** Cap deletions per second per tenant, and run large imports at quiet times. A token bucket (a limit that refills at a fixed rate) in the import worker is enough.
3. **Choose an eviction policy that resists bulk loads.** The policy is a setting on the instance (Advanced settings in the portal). An `allkeys-lfu` policy removes the least *frequently* used keys. So a page read a thousand times an hour beats a page read once. Check in the current docs which policies your tier offers. Set a TTL on every key anyway.
4. **Give the largest tenants their own cache, using a shard map.** Take the top 20 or so shops by catalogue size and read volume. Put them on their own "large tenant" caches. Keep the many small ones shared. A lookup table maps each tenant to a cache address.
5. **Add soft per-tenant budgets only if you still need them.** In the app, track roughly how many bytes each tenant uses (add on each write, estimate removal by TTL). Stop caching new entries for a tenant over budget, and read those from the database. This is rough and needs code, so make it the last option.
6. **Guardrail.** Alert on hit ratio per tenant group and on evicted keys. Make "effect on the cache" part of the import job's acceptance test.

**3. Key trade-offs**

| Option | What it protects | What it costs |
|---|---|---|
| Delete instead of write | Removes the burst at the source | The first views after an import miss the cache for that shop |
| Limited import speed | Spreads the pressure | Imports take longer. Old pages live longer. |
| LFU eviction | Popular pages survive one-off bulk loads | Slow to react when a new product suddenly becomes popular |
| Separate caches for large tenants | Hard memory separation | More instances, each with a minimum size and its own monitoring |
| Budgets per tenant in the app | Fairness inside one cache | Rough counting, and code in every write path |

**Where this stops working:** a large tenant's real **hot set** (the data it reads all the time), not its import, may outgrow a fair share of the cache. Budgets then just move its misses to the database. A cache of its own, sized for that tenant, is cheaper.

**Edge cases and exceptions:**

- **No TTLs means no removal.** Under `volatile-lru`, if nothing has a TTL, nothing is removed, and writes fail when memory is full. Check for TTLs in code review, and alert on keys with no expiry.
- **Memory figures count twice.** With high availability on, Microsoft Learn says Used Memory includes replica memory, about twice the data. Alert on Used Memory Percentage, as Microsoft Learn recommends, not on raw bytes.
- **A storm of deletes.** Deleting 4 million keys at once is a load spike itself. Batch and pace deletes just as you would writes.

#### Follow-up question and quick answer

> **Follow-up:** Why not just buy a cache twice the size?
>
> **Quick answer:** A 24 GB burst fills a bigger cache too, and size only changes how many imports it takes. Doubling memory doubles the cost for every shop, to absorb one shop's writing pattern. Deleting instead of writing fixes it for free.

> 🔗 **Go deeper:** [10. Eviction: what to throw away when memory is full](#sd-caching/h-10-eviction-what-to-throw-away-when-memory-is-full) · [Q419. Post-deploy cache warming evicts the hot set](#perf-m09/h-q419-post-deploy-cache-warming-evicts-the-hot-set)

### Q386. Bulk payment file delays all instant payments

> **Scenario.** A banking-as-a-service platform processes payments for 400 fintech clients through one shared queue and worker group. One payroll client sent a file of 2 million payments. Every other client's instant payments waited behind it for 20 minutes and missed their 10-second scheme deadline. How do you build fair queuing per tenant with priority for instant payments, how do you size each share? How do you make sure bulk files can never block real-time traffic again?

> **The idea:** In one first-come queue, your wait depends on other people's work. Give urgent payments their own path and share bulk work fairly.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** every client's payments go into one line, handled in order of arrival. A payroll client put two million salary payments in the line at once. So another client's instant payment from a shopper waited behind them all for 20 minutes. The payment network allows 10 seconds. Salaries can wait an hour. An instant payment cannot wait 11 seconds.

**The everyday analogy:** a one-lane bridge lets vehicles cross in the order they arrive. A convoy of 2,000 lorries arrives, and the ambulance behind waits until the last lorry has crossed. The fix is an ambulance lane that lorries can never use, plus a guard who lets one lorry from each company cross in turn. The comparison fails in one place. On a real bridge, the ambulance lane sits empty most of the day. In software, the reserved lane can lend spare capacity to bulk work, if it can take it back within seconds.

#### Architectural answer

**1. Root cause / core challenge**

FIFO (first in, first out) across all clients and payment types means **your waiting time depends on the biggest arrival, not on your own payment**.

- The 2 million payments cleared in about 20 minutes. So the workers handled about 2,000,000 ÷ 1,200 s ≈ **1,670 payments a second**. An instant payment that arrived just after the file waited for the whole file: 20 minutes against a 10-second deadline.
- More workers would not fix it. Twice the workers cuts the wait to 10 minutes, still 60 times the deadline. The problem is order, not capacity.
- There is a second, hidden shared queue: the connection to the payment scheme (the network) and the ledger. Even with separate queues, bulk workers can use all the connections and block instant payments there.

Service Bus does not reorder a queue by priority. The Priority Queue pattern in Microsoft's Architecture Center uses **separate queues** (or a topic with filtered subscriptions). It suggests separate worker groups when payment types have strict, separate speed needs.

**How to prove it:** plot the age of the oldest instant message against when the file was queued. It rises in a straight line. Queue counts per client show one client at 2 million, while the other 399 add a few hundred each.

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

1. **Reduce harm now.** Stop taking messages from the payroll file. Move its unprocessed messages to a holding queue and let instant payments clear. Then release the file in parts.
2. **Separate by type at the entry point.** The API decides what is "instant" from the product and scheme, not from a client's flag. Then nobody can jump the queue by calling bulk work instant. Instant payments go to their own queue with their own **reserved** workers.
3. **Size the instant workers with Little's law.** Say the peak is 800 instant payments a second at 150 ms each (illustrative). Work in progress is 800 × 0.15 = 120. At 70% use you need about 170 slots at once, which keeps waiting to milliseconds. Autoscale on the age of the oldest message, never on the number of messages.
4. **Share bulk work fairly between clients.** Files arrive in a holding store for each client. A scheduler releases work in turns by weight (weighted round robin). In each round, client *i* gets up to *wᵢ* payments into the bulk queue. Weights come from the contract level (for example 1, 2 or 4). The scheduler is **work-conserving** (it never leaves capacity idle if work waits). So when only the payroll client has work, it gets all the bulk workers. One client's 2 million payments then delay another client's 500 by one round, not by 20 minutes.

   Another option is Service Bus sessions (ordered groups) keyed by client. But one receiver handles one session at a time. So one big client gets one slot, unless you split its session ID into shards. A scheduler of your own is easier to understand.
5. **Protect the shared systems behind.** Put a token bucket (a rate limit that refills over time) before the scheme connection and ledger. Give instant payments a **reserved share** (say 40%, illustrative). Bulk may borrow it only when instant is idle. This is the bulkhead (a wall that stops one part's trouble spreading) that the old design lacked.
6. **Guardrails.** Alert if the oldest instant message is older than 2 seconds. Send a test instant payment every few seconds during every bulk run. Before release, run a load test of "2 million-payment file plus instant peak", and block the release if it fails.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Separate instant queue and workers | Bulk cannot affect instant speed | Reserved capacity sits idle at quiet times |
| Fair scheduler for bulk | Each client progresses in a predictable way | A part to build, run and fail over |
| Sessions per client instead | Uses a built-in feature of the message broker | One receiver per session. Big clients need split session IDs. |
| Reserved share behind | Protects the real bottleneck | Bulk runs more slowly when instant is busy |

**Where this stops working:** instant traffic alone may be more than the payment scheme connection can handle. Priority cannot create capacity. Then you need more connections or a second gateway. You also need to reject early, instead of queueing past the deadline.

**Edge cases and exceptions:**

- **Retries can change type.** A failed bulk payment retried through a general path can land in the instant queue. Retries must keep their first type.
- **Cut-off times reverse priority.** Near the scheme's batch deadline, a bulk file can become urgent. Increase the weight of a client's bulk work as its deadline gets close. Do not let it wait for ever.
- **One client floods instant payments.** A broken job at a client can flood the instant queue too. Set a rate limit per client for instant payments at the API, sized from the contract.

#### Follow-up question and quick answer

> **Follow-up:** How do you set each client's weight, and who agrees it?
>
> **Quick answer:** Weights come from the contract: bulk volume and time to finish for each level, turned into payments per round. The product and risk teams approve them, and you check them every quarter against measured speed per client. A weight nobody can explain becomes an argument in the next incident.

> 🔗 **Go deeper:** [Deep dive 9 · Priority queues, retries and the DLQ](#sd-case-news-feed/h-deep-dive-9-priority-queues-retries-and-the-dlq) · [Q326. Video jobs stall photo processing in one queue](#perf-m07/h-q326-video-jobs-stall-photo-processing-in-one-queue)

### Q387. Viral community outgrows its Cosmos DB partition

> **Scenario.** A platform that other brands use under their own names hosts 20,000 online communities in one Azure Cosmos DB container, partitioned by community ID. One community became very popular. Its posts are now near the 20 GB limit of a logical partition, and its writes are throttled at peak while most others are quiet. How would hierarchical partition keys (keys with levels) change the design? What does moving data to a new container involve, and how do queries for one community behave afterwards?

> **The idea:** One partition key value has limits on storage and writes. A key with levels can spread a large community.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** each community's posts live in one labelled box, and a box has a fixed size limit. One community is about to fill its box. A box can sit on only one shelf, so its writing speed is also limited by that shelf. Buying more shelf space for the whole warehouse does not help one box.

**The everyday analogy:** a school keeps lost property in one drawer for each class. One class starts swapping jackets, and its drawer jams, while 199 drawers are half empty. Small drawers labelled "class, then week" let that class use several drawers. A teacher who asks for "everything from class 4B" still opens only 4B's drawers. The comparison fails in one place. You cannot relabel the drawers where they are. Cosmos DB makes you build a new cabinet and move everything into it.

#### Architectural answer

**1. Root cause / core challenge**

Two limits apply to one partition key value. A partition key is the field that decides where data is stored.

- **Storage.** A logical partition (all items with the same key value) holds at most 20 GB. When it is full, writes to that key fail. Microsoft Learn's container copy page shows the error: "Partition key reached maximum size of 20 GB".
- **Speed.** A logical partition lives on one physical partition (a real server share). Microsoft Learn gives about 10,000 RU/s per physical partition. RU (request unit) is how Cosmos DB measures work. Adding RU/s to the container adds partitions for others, but cannot give one key value more than one physical partition. At an illustrative 6 RU per post write, the community stops near 10,000 ÷ 6 ≈ 1,650 writes a second, whatever you buy.

At an illustrative 2 KB per post, 20 GB is about 10 million posts. The other 19,999 communities are fine. That is why total RU use looks low while this key is throttled (slowed or refused).

**How to prove it:** Azure Monitor's normalised RU consumption by partition key range shows one range at 100%. Diagnostic logs for partition key statistics show the largest keys, with this community near 20 GB.

**2. Production architectural fix**

1. **Win some time now.** Move the viral community's oldest posts to an archive container. Keep a pointer so old links still work. Less data in the busy key delays the hard stop while you move.
2. **Design the new key: `/communityId`, then `/threadId`, then `/id`.** This is a hierarchical (multi-level) key. Microsoft Learn says it allows up to three levels. It also says **a key prefix can then be larger than 20 GB and use more than 10,000 RU/s**. With the item ID as the last level, no single full key path can fill up. The first level has many different values (20,000 communities), which Learn says matters for writes.
3. **Create a new container.** You can set hierarchical keys only when you create a container. So this is a migration, not a setting. Use SDK versions at or above those Learn lists (for example .NET v3 3.33.0). The JavaScript SDK is still a preview there.
4. **Copy and switch over.** Two ways:
   - **Online container copy job.** It needs continuous backup and the "all versions and deletes" change feed mode on the old container, plus the online copy feature. The change feed is a list of changes in order. Learn warns that replace and delete actions on the old container then cost 50 to 100% more RU. The page is marked preview, and the job has no promised finish time. Set the new container's speed to at least twice the old one's, as Learn suggests.
   - **Your own copy program using the change feed,** if you need to control data changes or timing.

   To switch: stop writes for a short time, wait for the copy to catch up, mark the job complete, then point the app at the new container.
5. **Change the read path.** A community feed sorted by time now reads several physical partitions and combines the results. Keep one "latest 200 posts" document per community for the busy home page. Build it from the change feed.

```csharp
// shape only - check the current docs
var props = new ContainerProperties("posts-v2",
    new List<string> { "/communityId", "/threadId", "/id" });
await db.CreateContainerIfNotExistsAsync(props, throughput: 40000);
```

**How queries behave afterwards** (from Learn's routing table):

| Filter | Routing |
|---|---|
| `communityId` only | Goes only to the physical partitions that hold that community: one for a small community, several for the viral one |
| `communityId` and `threadId` | A narrower targeted query |
| All three levels | One logical and one physical partition |
| `threadId` without `communityId` | Sent to every physical partition (fan-out) |

Learn also notes that the first key values must be in the `WHERE` clause for efficient routing.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hierarchical key with item ID last | No 20 GB limit. Writes are spread. | Queries on big communities read several partitions: more RU and slower worst cases |
| Made-up key like `communityId-bucket` | Works with any SDK | Every community query must read all buckets in your code |
| Separate container for very large communities | Full separation | Routing logic, and a second migration when the next one goes viral |

**Where this stops working:** most traffic may become "latest posts in one huge community" sorted by time. Then every read combines several partitions. A prepared feed for each community, not the partition key, must handle the reads.

**Edge cases and exceptions:**

- **Changed IDs make copies.** Learn notes that if an item's `id` changes during an online copy, the new container keeps two documents. Do not change IDs during the migration.
- **Merge partitions blocks the tools.** Container copy and the "change partition key" feature do not work on accounts with merge partitions turned on. Check before you plan the weekend.
- **Permissions on part of a key.** The users and permissions feature cannot give access to part of a key. If you give each community its own token today, you will need a check in your app instead.

#### Follow-up question and quick answer

> **Follow-up:** Why not use only `/id` as the partition key and avoid levels?
>
> **Quick answer:** Every "posts in this community" query would go to all physical partitions, which raises RU cost and slow cases for 20,000 communities to fix one. Hierarchical keys keep small communities on one partition and let only the big one spread.

> 🔗 **Go deeper:** [Q52. A carts container moves to hierarchical keys, live](#db-interview-tier3/h-q52-jyoti-s-carts-container-is-partitioned-on-merchantid-and-has-a-hot-partition-it-needs-to-become-hierarchical-tenantid-then-userid-live-with-300-million-carts) · [Logical partitions](#db-cosmos-partitioning/h-logical-partitions)

### Q388. Pool or silo for 120 banks on one platform

> **Scenario.** A core-banking SaaS vendor serves 120 banks. Small banks share databases and compute. Large banks get dedicated stamps (their own full copy) at about three times the cost per account. Two regulators now ask for proof that no bank can slow another's payments. The shared level had two noisy-neighbour incidents last year. How do you choose the tenancy model (shared or separate) for each level? How do you size cells so no bank can take over one, and show regulators that separation holds under load?

> **The idea:** Sharing is safe only if each customer has a hard limit. Prove the separation with tests you repeat.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** big banks get their own copy of the platform, which is safe but costly. Small banks share, which is cheap. But twice, sharing let one bank slow the others. Regulators now want proof, not promises, that sharing cannot harm anyone's payments. You must give that proof without making it too costly for small banks.

**The everyday analogy:** a shared office building rents private offices to big firms and shared desks to start-ups. Shared desks are cheap until one start-up holds a 60-person event and nobody else can find a chair. The fix is floors with a limit on how many desks any one firm may book. Then run a fire drill while the building is full to prove the exits still work. The comparison fails in one place. A building inspector can watch the drill. A regulator only sees your test reports. So the proof must be designed, repeatable and approved like any other control.

#### Architectural answer

**1. Root cause / core challenge**

The shared (pooled) level had **no hard limit per bank on every shared resource**, and no repeatable test to prove banks were separated. With shared capacity and no admission control (limits on what gets in), two incidents a year is what you should expect.

Cost is the other half. Dedicated stamps (a full separate copy of the platform) cost about three times as much per account. So giving everyone their own would roughly triple the cost of the shared banks. A regulator's question about separation becomes a money decision.

**Worked example (illustrative numbers):**

- A pooled cell (one shared copy of the system for a group of banks) serves 12 banks. Normal peak load uses 60% of its capacity.
- The largest bank uses 15% of the cell at its own peak, and spikes 3×. So it asks for 45%.
- Without a quota, total demand is 60 − 15 + 45 = 90%. That is where queues grow very fast, so every bank's p99 jumps.
- With a per-bank quota of 20% of the cell, the spiking bank is limited to 20%. Total load is 65%, and only that bank is slowed.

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

1. **Set the sharing standard by measurable rules, not only by size.** The architecture board publishes one rule:
   - **Pooled cell:** a bank's contracted peak stays under about 10% of cell capacity (illustrative).
   - **Premium cell:** 10 to 30% of a smaller cell, with fewer neighbours.
   - **Dedicated stamp:** above that, or where the regulator or contract requires its own keys, region or change times.

   Check every bank's placement each quarter, using measured peaks.
2. **Enforce limits per bank at every shared bottleneck.** Rate limits per bank at the API gateway. Fair shares per bank in queues. A database per bank with limited computing power, where the database engine supports it. A connection limit per bank. A missing limit in any layer is where the next incident starts.
3. **Size cells so no bank can dominate.** One rule must always hold. All banks' normal peaks, plus the largest bank's quota spike, stay under about 70% of cell capacity. Cells are deployment stamps of a fixed, tested size. When a cell is full, open a new one instead of growing one for ever.
4. **Keep proving the separation.** In a cell like production, run a **hostile-tenant test** (one bank behaves badly on purpose) every release and every quarter:
   - push one test bank to five times its quota while the others run their recorded peak
   - cause a server or zone failure at the same time
   - to pass, every other bank's payment p99 stays within its SLO (agreed target), and the hostile bank is limited with clear errors.

   Keep the results as signed evidence, with per-bank SLO dashboards from production.
5. **Use the regulators' words.** Link each bank's payment SLO to its impact tolerance (the longest disruption it can accept). Show the quota settings as code. List the two past incidents, with the control that now prevents each.
6. **Fund it with a unit-cost model.** Report the cost per account for each level (pooled, premium, dedicated), and the cost of spare room in cells. The architecture board decides, with the chief risk officer. Success means no incidents between banks, and a 100% pass rate on the hostile-tenant test over four quarters.

**Rollout in phases:**

1. First, measurements and quotas per bank in today's pool (weeks).
2. Then split the pool into cells of fixed size (one quarter).
3. Then make the hostile-tenant test a release check.
4. Then prepare the evidence pack for regulators.

**3. Key trade-offs**

| Model | Isolation | Cost per account | Operations |
|---|---|---|---|
| Pooled cell with quotas | Good, and provable by test | Lowest | Quotas to tune, and a placement list |
| Premium cell | Better: fewer, larger neighbours | Middle | More cells to run |
| Dedicated stamp | Full | About 3× | Upgrades and capacity per bank |

**Where this stops working:** a regulator may require physical or operational separation (own keys, region or change times), not only separate performance. No quota meets that. The bank then moves to a dedicated stamp, whatever its size.

**Edge cases and exceptions:**

- **Shared platform services.** Identity, key management and the scheme connection often sit outside the cells. Each needs per-bank limits too. If not, a perfect cell design still has one shared bottleneck.
- **Month-end peaks at the same time.** Banks' peaks happen together (salary days, month end). So measure "normal peak" on the worst shared day, not as an average per bank.
- **Moving a bank between levels.** A move adds load itself. Move at the bank's quietest time, with a way back, and treat it as a change under the bank's own approval process.

#### Follow-up question and quick answer

> **Follow-up:** A small bank asks for a dedicated stamp "for compliance". Do you agree?
>
> **Quick answer:** Ask which control it needs. If it is performance separation, the hostile-tenant test results answer it at the pooled price. If it needs its own keys or region, offer that as a paid option. A full stamp at three times the cost is the last choice.

> 🔗 **Go deeper:** [Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps) · [Q110. Instant payments choose active-active or cells](#perf-m03/h-q110-instant-payments-choose-active-active-or-cells) · [Q198. Noisy neighbours on a shared platform](#perf-m04/h-q198-noisy-neighbours-on-a-shared-platform)

### Q389. Fifty customers drive 45 percent of collaboration load

> **Scenario.** A company social and collaboration SaaS serves 4,000 business customers on shared stamps. The 50 biggest create 45% of the load, and their company-wide announcements cause 30x bursts. But they pay the same price per seat as small customers. On those days, small customers' p99 gets worse. How do you measure cost and speed per tenant and decide when a tenant needs its own stamp? How do you turn that into price levels and per-tenant targets (SLOs)?

> **The idea:** The same price per user doesn't mean the same load. Measure cost per customer before you set levels and limits.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** a few very large customers use far more of the platform than their number of users suggests. When one sends a message to the whole company, everyone else on the same servers slows down. They pay the same per seat (per user) as a 50-person company. You need to know what each customer really costs, protect the small ones, and charge for the big ones' behaviour.

**The everyday analogy:** a gym charges everyone the same monthly fee. Most members come twice a week. One company team books every bike for a 6 a.m. class each Monday, and regular members cannot get on. The gym can limit class bookings or add a premium level with a private room. Or it can keep pretending the fee covers it. The comparison fails in one place. Gym classes are booked ahead. A company-wide announcement arrives without warning, unless the platform asks for it or schedules it.

#### Architectural answer

**1. Root cause / core challenge**

Pricing per seat assumes each seat causes about the same load. It does not, and fan-out (one message sent to many people) makes the gap bigger.

- **Share of load.** The top 50 customers are 1.25% of customers and 45% of load. So each averages 0.9% of platform load. The other 3,950 share 55%, about 0.014% each. A large customer is about **65 times** a small one.
- **The burst.** A 30× announcement burst from one large customer is 0.9% × 30 = 27% of the **whole platform's** normal load.
  - Say the load is spread over 10 stamps (copies of the platform, illustrative).
  - That customer sits on one stamp, where its normal share is about 9%.
  - At 30×, it asks for about 270% of that stamp's normal load.

  No sensible spare capacity can take that, so everyone on the stamp queues.
- **Why fan-out matters.** One announcement to 100,000 employees becomes 100,000 notifications, feed writes and push sends. Cost grows with the number of receivers, not with seats or requests.

**How to prove it:** mark every unit of work with the tenant (customer) ID: requests, fan-out jobs and notifications. Then compare small tenants' p99 on each stamp with the times of large tenants' announcements.

**2. Production architectural fix**

1. **Measure cost per tenant with a few signal numbers.** Microsoft's Architecture Center guidance on measuring use suggests indicator or transaction metrics, not exact accounting. Use:
   - fan-out deliveries per tenant (the biggest cost here)
   - CPU seconds per tenant, from request traces
   - storage per tenant.

   Give each a unit price from the stamp's monthly bill. Microsoft Learn warns that Application Insights keeps only a sample. So per-tenant counting for pricing must use your own reliable counters, not sampled data.
2. **Control the burst first.** Make company-wide announcements a scheduled job with a speed limit. Deliver to 100,000 people over 5 to 10 minutes (illustrative), with a fan-out allowance per tenant. The burst then becomes a flat, steady load. Readers fetch when they open the app, so most do not notice.
3. **Set the dedicated-stamp rule.** A tenant gets, or is moved to, its own stamp when either:
   - its peak demand after speed limits is more than about 20% of a stamp's capacity (illustrative), or
   - its measured cost to serve is more than its revenue for two quarters in a row on the shared level.

   Below that, it stays shared, but on a "large tenant" stamp with fewer, bigger neighbours.
4. **Turn it into pricing levels.**
   - **Standard:** shared stamps, announcements delivered within a stated time, a p99 target for the whole platform.
   - **Enterprise:** large-tenant stamps, a bigger fan-out allowance, a p99 target per tenant.
   - **Dedicated:** its own stamp and maintenance times, priced from cost to serve plus profit.

   Charge per seat with an included fan-out allowance. Above it, charge extra or move to the next level.
5. **Per-tenant targets you can afford to measure.** Calculate p99 per tenant only for enterprise and dedicated tenants (a few hundred data series). Report everyone else in groups.
6. **Rules.** The pricing committee (product and finance) owns the levels. The architecture board owns the placement rules. Success means small tenants' p99 stays within target on announcement days, and gross profit per level is visible every month.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Scheduled, speed-limited announcements | Removes the 30× spike cheaply | Delivery takes minutes, not seconds. You must tell customers. |
| Large-tenant stamps | Separates very large from small | More stamps. Large tenants can still hurt each other. |
| Dedicated stamps | Full separation | Highest cost. Worth it only above the threshold. |
| Pricing by use | Income follows cost | Harder to sell. Customers dislike bills they cannot predict. |

**Where this stops working:** most customers may start sending company-wide announcements. Then fan-out is the main work, not an exception. The delivery system itself then needs redesign (feeds that readers pull, cheaper fan-out), not pricing levels.

**Edge cases and exceptions:**

- **Mergers.** A mid-size customer buys another and doubles overnight. Check placement again when seats or tenants change by more than a set amount, not only each quarter.
- **Urgent announcements.** A security incident message must go out fast. Give enterprise tenants a small "urgent" allowance that skips the speed limit but counts against a monthly budget.
- **Price shock.** Moving a large customer to pricing by use in the middle of a contract breaks trust. Wait until renewal, and show the data that supports the change.

#### Follow-up question and quick answer

> **Follow-up:** The top customer says it will leave if announcements are slowed. What now?
>
> **Quick answer:** Offer the Enterprise or Dedicated level, where its announcements run on capacity it pays for, and show the delay data from announcement days. If it says no, the slower delivery stays, because otherwise 3,950 customers pay with delay for one.

> 🔗 **Go deeper:** [Chargeback per tenant or team](#azure-tokens-cost/h-chargeback-per-tenant-or-team) · [Q112. How many regional stamps a social network needs](#perf-m03/h-q112-how-many-regional-stamps-a-social-network-needs)

### Q390. Index per merchant or one shared index

> **Scenario.** A commerce platform runs one Azure AI Search index for each of its 6,000 merchants. Each service keeps reaching its tier's index limit, so there are now 14 search services, mostly almost idle. The platform team suggests one shared index filtered by merchant. The largest merchants fear slower queries and ranking tuned for others. How do you choose a search layout for all merchants, and which speed, relevance and cost tests decide it?

> **The idea:** Many small indexes waste capacity, and one shared index mixes customers. Test speed, ranking and cost before you choose.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every shop has its own search catalogue. Each search service can hold only so many, so the platform keeps buying new services that are mostly idle. One catalogue for all shops would be cheaper. But big shops worry that their searches will be slower, and that other shops' data will affect their result order. You need a decision based on tests, not opinions.

**The everyday analogy:** a shopping centre gives every shop its own printed list board, so it keeps building new corridors to hang them. Most boards are rarely read. One giant board with a filter by shop is cheap. But then the "popular this week" order would be driven by the biggest shops. The comparison fails in one place. Search ranking depends on word counts across everything in the index. So sharing changes the ranking itself, not just where the board hangs.

#### Architectural answer

**1. Root cause / core challenge**

First note: Microsoft Learn now calls the service **Foundry IQ (Azure AI Search)**. The limits below come from its current limits page. An index is one searchable catalogue.

**Check which limit you are really close to.**

- 6,000 indexes ÷ 14 services is about 430 indexes per service.
- The S1 tier allows 50 indexes, and S2 and S3 allow 200.
- So 430 per service means **S3 HD**, which allows 1,000 indexes per partition and 3,000 per service.

At 430, the index count is not the limit on a one-partition S3 HD. Learn says a service stops at its storage limit or its index limit, **whichever comes first**. So storage per partition is probably the limit. That matters, because adding a partition to a current service may fix it without a new service.

The deeper issue: one index per merchant on Dedicated tiers buys whole services for many small shops that need very little. Learn's guidance on multiple tenants describes four models:

- one index per tenant
- one service per tenant
- a mix of the two
- one shared index with a tenant filter.

It also states the risk the big shops noticed. In a shared index, **ranking statistics are not separated by tenant**, so other tenants' documents change relevance (how good the result order is).

A newer option changes the numbers. The **Serverless** pricing model, billed since 13 September 2026, allows 10,000 indexes per service. But it limits search queries to 50 a second per index, limits an index to 10 GB, and cannot move to or from other tiers.

**2. Production architectural fix**

1. **Group merchants by what search does for them.** From query logs, take peak queries per second, catalogue size, and whether they tune relevance (synonyms, scoring profiles).
2. **Choose a mix, which Learn's guidance also describes:**
   - **Top merchants** (say the top 100 by query volume, illustrative): an index each on shared S2/S3 services, or an own service for the very largest. They keep their own statistics, scoring profiles (ranking rules) and synonym maps (word lists).
   - **The many small ones:** shared indexes per group (language, business type), filtered by `merchantId`. Or an index each on Serverless, where each stays well under 50 queries a second and 10 GB.
   - A **tenant placement list** maps each merchant to a service and index, as Learn recommends.
3. **Add the filter in a trusted layer.** The app takes `merchantId` from the signed-in identity and adds the filter to every query. Clients never choose an index or filter. Learn clearly says index names are not a security boundary.
4. **Run three tests before you decide.**
   - **Speed:** replay a peak hour of real queries for each group against each model. Compare p50, p99 and throttling at the same cost.
   - **Relevance:** for the top merchants, use query sets judged by people. Measure NDCG at 10 (a score for how good the top 10 results are) and the zero-result rate. Compare own index with shared index. Then run a live A/B test on click rate and add-to-basket.
   - **Cost:** cost per 1,000 queries and per merchant per month for each model, including idle capacity.
5. **Decide in the platform architecture forum,** with the merchant success team present. Success measures: services per 1,000 merchants, query p99 per group, and no relevance loss above an agreed limit for top merchants.

| Model | Best for | Watch out for |
|---|---|---|
| Index per merchant, Dedicated | Large merchants who tune search | Index and service limits, and idle cost |
| Shared index with filter | Small, similar merchants | Shared ranking statistics, and one data structure (schema) |
| Serverless, index per merchant | Many small ones with few queries | 50 queries a second and 10 GB per index, and no tier moves |
| Service per merchant | The very largest | Highest cost |

**3. Key trade-offs**

- **Shared index:** fewest services and simplest to run. But relevance and data structure are shared by all, and one big merchant's reindex (rebuild) adds write load to everyone's index.
- **Mix:** two models to run and a placement list to keep correct. In return, you protect the merchants who bring most of the money.
- **Serverless:** pay only for use for the small ones. But there are no private outbound indexer connections, and no way back to Dedicated without rebuilding the index.

**Where this stops working:** small merchants may start needing their own relevance tuning (own synonyms or scoring). A shared index cannot do that. They move to the index-per-merchant level, and the cost gap gets smaller.

**Edge cases and exceptions:**

- **Synonym maps run out.** S3 HD allows 20 synonym maps per service. So own synonyms for each merchant were never possible with 430 merchants per S3 HD service. Count this before you promise tuning.
- **Moving a merchant means rebuilding the index.** Learn notes an index cannot be moved between services. You must copy or rebuild it. Plan moves as rebuild jobs, reading from both before you switch.
- **Very large filters.** A query that filters by many merchants (a marketplace view) can hit filter size limits. Learn limits `search.in` to 65,536 values.

#### Follow-up question and quick answer

> **Follow-up:** A top merchant's relevance drops 3% in the shared-index test. Do you move it?
>
> **Quick answer:** Yes, if the 3% shows as fewer add-to-baskets in the live test, because its revenue is worth more than one index's cost. If only the offline score changed and the A/B test showed no business change, keep it shared and check again next quarter.

> 🔗 **Go deeper:** [Foundry IQ (Azure AI Search)](#azs-ai-data/h-foundry-iq-azure-ai-search) · [Q253. Search units for an eightfold sale query peak](#perf-m05/h-q253-search-units-for-an-eightfold-sale-query-peak)

### Q391. Green fleet p99 hides 140 suffering merchants

> **Scenario.** A commerce platform promises merchants a p99 of 300 ms for shop pages. The whole-system p99 is steady at 210 ms. But support tickets show that 140 merchants with large catalogues and custom page designs are always above 900 ms, and the total figure hides them. Collecting measures for each of the 8,000 merchants would multiply monitoring cost. How do you measure per-tenant targets cheaply, decide which tenants trigger alerts, and limit what tenants customise for speed?

> **The idea:** A total across all customers can hide the small ones that suffer. Measure each tenant, and alert at different levels.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** the platform's overall speed figure looks great. But 140 shops are slow for nearly every shopper. The overall figure cannot show them, because they get little traffic. Watching every shop separately sounds costly. You need cheap measurement per shop, sensible alerts, and limits on the custom designs that cause the slowness.

**The everyday analogy:** a school says 99% of exam papers passed, so it looks excellent. But one small class failed every paper, and the class is too small to change the school's figure. Tracking each pupil every day is costly. A check of each class every term is not, with weekly checks for classes already in trouble. The comparison fails in one place. A school cannot stop a class choosing a harder course. But the platform can refuse to publish a theme (shop design) that breaks its speed limit.

#### Architectural answer

**1. Root cause / core challenge**

A fleet p99 (p99 across all shops together) is measured over **requests**, not over merchants. So small merchants barely count.

**The maths proves they are small.**

- Suppose those 140 merchants' pages were 1% or more of all requests, and nearly all took over 900 ms.
- Then the fleet p99 would be at least 900 ms.
- It is 210 ms.
- So their traffic together must be **under about 1%** of requests.
- Yet they are 140 ÷ 8,000 = 1.75% of merchants.

The promise is made for each merchant, but the measurement is per request. That mismatch is the bug.

The cost worry is real but aimed at the wrong thing:

- Microsoft Learn's custom metrics guidance says to keep a dimension (a label on a metric) to fewer than about 100 values. 300 is doubtful.
- It limits active time series to 50,000 per subscription per region.
- So 8,000 merchants as a metric label is the wrong tool.
- Learn also notes that custom metrics are a preview that will never be fully released. It points to Application Insights with OpenTelemetry instead.

But per-merchant targets do not need a **metric** for each merchant. They need a **summary** for each merchant, calculated from data you already have.

**2. Production architectural fix**

1. **Calculate per-merchant figures from logs, not often.** The request data already carries a merchant ID. A scheduled query writes each merchant's daily p99 and request count into a small table: 8,000 rows a day, not 8,000 time series. If you keep only a sample, weight by `itemCount` and require a minimum number of samples per merchant.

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

2. **Alert at different levels.**
   - **Live alerts** only for a few hundred merchants: the top group by revenue, plus any merchant on a "watch list". Those get their own burn-rate alerts (warnings when the error budget is used too fast).
   - **A daily report** for everyone else. Merchants who break 300 ms on enough requests go on the watch list automatically, and their account team is told.
   - **Group metrics** for all shops, with labels that have few values: catalogue size band, theme type, plan. About 30 series show "large catalogue plus custom theme" as a group within minutes.
3. **Fix the cause: a theme speed limit.** When a theme is published, render it against a large test catalogue. Refuse publication if it goes over the limits: server render time, catalogue queries per page, page size and third-party scripts. Learn's guidance does not cover this. It is your platform's own rule.
4. **Enforce it while running too.** Give each page render a time budget. Sections that take too long show a saved or default version. Limit collection page sizes for large catalogues, and split them into pages on the server.
5. **Put it in the contract.** The 300 ms target applies to themes that pass the limit. Merchants over the limit see a dashboard of what to fix. Their target is openly paused, not silently broken.
6. **Rules.** The platform product owner sets the limit. A monthly review tracks merchants over target (goal: under 0.5% of merchants, illustrative) and monitoring cost per merchant.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Daily summaries per merchant from logs | All 8,000 measured cheaply | A day's delay for small merchants |
| Live alerts for a few hundred | Fast action where the money is | Small merchants wait for the daily report |
| Theme limits at publishing | Stops new slow themes | Extra work for theme developers. Old themes need time to fix. |
| Render time limits while running | Protects shoppers at once | Some page sections are reduced. Merchants ask support questions. |

**Where this stops working:** a merchant with only a few hundred page views a day cannot give a stable p99. Below a minimum count, measure p90 over a week or use synthetic tests (automated test visits). Do not pretend a daily p99 means something.

**Edge cases and exceptions:**

- **Sampling bias.** Sampling with a rate limit can drop most of a small merchant's requests at busy times. Use a fixed percentage for storefront requests, or count times in your own histogram before sampling.
- **Cache hits hide slowness.** A merchant with 95% CDN hits can look fast while uncached pages take seconds. Report p99 for cache misses separately.
- **Bot traffic.** Crawlers that open deep catalogue pages raise a merchant's p99. Leave known bots out of the target, or report them separately.

#### Follow-up question and quick answer

> **Follow-up:** Why not just change the platform target to "p99 per merchant" everywhere?
>
> **Quick answer:** Thousands of merchants do not have enough traffic for a stable p99, so alerts would go on and off from noise. Use per-merchant targets where traffic allows, group targets for the rest, and synthetic checks for the quietest shops.

> 🔗 **Go deeper:** [Q316. Monthly p95 SLA hides the payroll-hour peak](#perf-m07/h-q316-monthly-p95-sla-hides-the-payroll-hour-peak) · [Q428. Fast API calls but four percent slow journeys](#perf-m09/h-q428-fast-api-calls-but-four-percent-slow-journeys)

> **Mini-challenge:** A commerce SaaS (software service) runs merchants in pooled cells. Normal peak uses 55% of a cell. Its largest merchant is 10% of its cell and spikes 4× on drop days. The fleet p99 stays green, yet small merchants in that cell complain after every drop. The board wants to move the top 20 merchants to dedicated stamps at three times the cost per account. What would you suggest instead?

<details><summary>Answer</summary>

Without a limit:

- The spiking merchant asks for 40% of the cell.
- So the cell runs at 55 − 10 + 40 = 85%.
- In a simple queue, response time grows with 1 ÷ (1 − utilisation).
- That is about 2.2 at 55%, and about 6.7 at 85%.

So every merchant in the cell gets about three times slower. The fleet p99 stays green because it is measured over requests, and small merchants send few of them ([Q391](#perf-m08/h-q391-green-fleet-p99-hides-140-suffering-merchants)).

Instead:

- First, set a quota per merchant, say 15% of the cell. Load then peaks at 55 − 10 + 15 = 60%, a factor of 2.5. Only the spiking merchant is slowed ([Q388](#perf-m08/h-q388-pool-or-silo-for-120-banks-on-one-platform)).
- On an elastic pool, that quota is the max vCores per database setting ([Q384](#perf-m08/h-q384-one-merchant-drop-slows-300-stores-in-a-pool)).
- For oversight, report p99 per merchant, and sell guaranteed spare capacity as a price level.
- Give a merchant its own copy only when a regulator or contract requires separation, or when its real hot data outgrows a fair share.

</details>

## Security controls on the hot path: TLS, WAF, tokens and encryption (Q392–Q399)

### Q392. Scalper bots take 65 percent of on-sale capacity

> **Scenario.** A ticket marketplace's sale for a stadium tour got 900,000 requests a second, and later study showed 65% came from resellers' bots. The bots used most of the server capacity. Real fans waited 40 minutes in the queue, and the servers refused requests that fans then retried. How do you move bot detection and rate limits to the edge, where do you put human checks so real fans are not slowed? How do you measure the capacity you got back?

> **The idea:** A bot request costs your servers as much as a real one. Stop it at the edge, before it reaches them.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** most of the traffic at the big ticket sale came from bots (automated programs) run by resellers. The ticket servers spent most of their effort on them. Real fans waited 40 minutes, got errors and pressed refresh, which made it worse. You want to stop bots far from the servers, without making real fans do extra steps at the worst moment.

**The everyday analogy:** a stadium ticket office opens at 9 a.m. Scalpers (people who buy to resell) have paid many people to queue in turns, so they fill most of the line. Instead, the stadium checks tickets and ID at the outer gate the evening before. Each checked person gets a numbered wristband, and only wristbands join the inner queue. The comparison fails in one place. A scalper cannot copy a wristband, but a good bot can run a real browser. Edge checks thin the crowd. Only purchase rules (one account, a few tickets) stop the patient bots.

#### Architectural answer

**1. Root cause / core challenge**

The origin (your own servers) filtered bots by failing under load. Every bot request used the same server capacity as a fan's.

- **The split.** 65% of 900,000 requests a second is **585,000 bot requests a second**. Fans sent about **315,000**.
- **What fans got.** Suppose the servers handled requests in proportion to how many arrived. Then fans got about 35% of the capacity. Remove bots before the origin and fans can have all of it: about 1 ÷ 0.35 ≈ **2.9 times** the speed of handling. As a rough illustrative estimate, a 40-minute wait falls towards 40 × 0.35 ≈ 14 minutes. That is before counting the retries that also disappear.
- **Retries made it worse.** Every rejection caused a retry. So rejections created more load just when the servers were overloaded.

**How to prove it:** split origin request logs into "passed a challenge" and not, and by account age. This shows the bot share. WAF (web application firewall) logs from a rehearsal in Detection mode (log only, no blocking) show which rules would have acted.

**2. Production architectural fix**

```mermaid
flowchart LR
  U["Fans and bots"] --> FD["Azure Front Door<br/>Premium WAF"]
  FD -->|"bad bots"| BL["Blocked at edge"]
  FD -->|"queue page,<br/>JS challenge once"| WR["Waiting room<br/>issues signed token"]
  WR -->|"token holders only"| O["Checkout origin<br/>verifies token"]
  O --> L["Purchase rules<br/>per account limits"]
```

1. **Block known bots at the edge** (Azure's servers near the user). On Front Door Premium, the Bot Manager rule set sorts traffic into Bad, Good and Unknown bots. By default, bad bots are blocked and unknown bots are logged. Set Unknown to **JS challenge** on HTML pages. A JS challenge is a small JavaScript test the browser solves without the user doing anything.
2. **Limit request speed per client at the edge.** Front Door's rate limit rules count per socket IP address (generally available) over one or five minutes. Microsoft Learn stresses that **each edge location counts separately**. So set limits from the traffic per edge location, not the total. On Premium, you can group by JA4 TLS fingerprint (the shape of the client's secure-connection setup) or ASN (the network owner), which is in preview. This catches bots that change between many IPs. Keep a per-IP rule too, as Learn advises.
3. **Challenge early, once, on an HTML page.** Learn lists the limits:
   - The JavaScript challenge does not work on AJAX (background browser calls), API calls or non-HTML files.
   - The first challenged request is blocked if its POST body is over 64 KB.

   So challenge **on the page where fans join the waiting room**, which opens 30 minutes before the sale. Do not challenge on the purchase API at 10:00:00. The challenge cookie lasts 5 to 1,440 minutes (default 30). Set it to cover the whole sale, so fans are never challenged again during a purchase.
4. **Use CAPTCHA (a "prove you are human" puzzle) rarely.** Front Door Premium's CAPTCHA action suits suspicious traffic, such as an IP or fingerprint over a speed limit. Learn notes it does not support mobile apps or API calls, and costs extra. App users need app attestation instead (proof the request comes from your real app; check your mobile platform's current docs).
5. **Let only token holders reach the origin.** The waiting room gives a short-lived, signed token tied to the session. It lets fans in only as fast as the origin can serve. The checkout gateway checks the signature itself (a few microseconds) and cheaply rejects calls with no token. Fans see their place and estimated time, so they stop refreshing.
6. **Stop patient bots with purchase rules.** Limit tickets per account and per card. Run presales for verified fans. Check account age. Bots with real browsers pass the edge, but not these rules.
7. **Measure the capacity you won back.**
   - origin requests a second by type (valid token, no token, rejected), and WAF blocks and challenges by rule
   - origin CPU per completed purchase
   - fans' queue wait at p50 and p95, and tickets bought by accounts later marked as resellers.

   Capacity won back = origin requests a second no longer spent on bots ÷ origin capacity.

**3. Key trade-offs**

| Control | Gain | Cost |
|---|---|---|
| Bot Manager and edge rate limits | Removes most mass bot traffic before the origin | Blocks real users who share an IP (universities, mobile networks) |
| JS challenge on the queue page | Most fans do not see it, and it happens once per session | Does not cover API-only clients or old browsers |
| Signed queue tokens | The origin serves only admitted users | A waiting-room service to build and grow |
| Purchase rules | Stops bots helped by people, and browser bots | Harder for families who buy together |

**Where this stops working:** scalpers may use real people or device farms (many real phones). Then every edge signal looks human. Fairness then comes from identity and from how you share out tickets (verified fans, lottery), not from detecting bots.

**Edge cases and exceptions:**

- **Shared IPs.** Thousands of fans behind one mobile network or university NAT (one shared address) can hit a per-IP limit. Set generous per-IP limits, and let the challenge, not blocking, handle unclear cases.
- **Cookie life too short.** A 30-minute default can run out during the sale and challenge fans again at checkout. Set it longer than the queue plus purchase time.
- **Bots that queue early.** Bots join the waiting room too. Choose randomly among those who joined before the sale, not first come, first served. Then speed gains nothing.

#### Follow-up question and quick answer

> **Follow-up:** Why not challenge every request, every time, to be safe?
>
> **Quick answer:** Because the challenge does not work on API and AJAX calls, which are most of a checkout, and repeated challenges add seconds for every fan. Challenge once at the entrance, carry the proof in a token, and put the strictness into purchase rules.

> 🔗 **Go deeper:** [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness) · [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) · [Q406. Credential stuffing outnumbers real logins forty to one](#perf-m08/h-q406-credential-stuffing-outnumbers-real-logins-forty-to-one)

### Q393. Session resumption fails across 40 TLS terminators

> **Scenario.** A payments API ends TLS (does the encryption) on 40 gateway instances. After a mobile app release, new TLS handshakes reached 30,000 a second, and gateway CPU reached 85%, mostly on RSA 4096 signatures. Each instance has its own session-ticket keys. So a returning client that reaches another instance needs a full handshake, and resuming works only 4% of the time. How do you share session resume safely between instances, would you change the certificate key type? How do you change ticket keys without a CPU jump?

> **The idea:** A full TLS handshake costs much more CPU than resuming one. Every server must be able to read the resume ticket.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** each time the banking app connects, the gateway does a costly security introduction (the TLS handshake). A returning app carries a "we have met before" pass (a session ticket) that would skip most of that work. But each of the 40 gateways recognises only its own passes, so almost nobody gets the short way. A new app version also connects far more often, and the gateways are almost out of CPU.

**The everyday analogy:** a nightclub with 40 doors stamps your hand when you enter. But each door uses its own stamp. If you step out and return by another door, the guard checks your ID from the start. Give every door the same stamp. Change the stamp each night, but accept yesterday's for an hour. Then the queues disappear. The comparison fails in one place. A stolen stamp lets in only one person. A stolen ticket key can, for TLS 1.2 sessions, let a spy read recorded traffic. So you must protect the stamp like a key.

#### Architectural answer

**1. Root cause / core challenge**

Two separate problems multiply each other.

- **Too many handshakes.** 30,000 a second ÷ 40 instances = **750 per instance per second**. A jump after an app release usually means the new app opens new connections too often. Examples are a new HTTP client for every call, keep-alive (reusing connections) turned off, or HTTP/2 turned off. Fixing the app helps the most.
- **Almost every handshake is a full one.** Each instance has its own ticket key. So a returning client can resume (skip most of the handshake) only if it reaches the same instance. With even spreading, that is 1 in 40 = **2.5%**. A little stickiness (returning to the same instance) explains the measured 4%. So about 96% of handshakes, about 720 per instance per second, pay for a certificate signature.
- **The signature is the costly part.** An RSA private-key operation grows roughly with the cube of the key length. So RSA 4096 costs about eight times RSA 2048 per signature, and ECDSA P-256 (a newer key type) is far cheaper again. A resumed TLS 1.3 handshake skips the certificate signature completely. It still does a key exchange when the server uses `psk_dhe_ke`. That is why resumption saves so much.

**How to prove it:** gateway CPU profiles show time in RSA signing. Handshake counters split into full and resumed. Comparing connections per session in the old and new app versions shows the reconnect pattern. Measure your own hardware with `openssl speed rsa4096 rsa2048 ecdsap256`.

**2. Production architectural fix**

1. **Reduce harm now.** Go back to the old app version or release a quick fix for its connection handling. Add gateway capacity for a while. Both work within hours.
2. **Share ticket keys across all 40 instances.** NGINX supports this directly. `ssl_session_ticket_key` takes a file of 80 random bytes. When several keys are listed, **only the first encrypts new tickets**, and all of them can decrypt. Send the key files from Key Vault. Fetch the secrets with a managed identity and hold them in memory or tmpfs (a memory-based disk). Never write them into images.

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

3. **Switch to ECDSA P-256, and keep RSA as a backup.** NGINX can load both certificate types and choose for each client. Modern mobile TLS software accepts ECDSA. The CPU for each full handshake's signature falls sharply, and RSA stays for old clients.
4. **Change keys without a spike.** A spike comes when you replace all keys at once. All existing tickets fail together, and every client does a full handshake. Instead, change in three steps on a timer (for example hourly, illustrative):
   - send the **next** key to every instance, for decrypting only
   - when all 40 confirm, make it the encrypting key
   - delete the oldest key only after the ticket lifetime has passed.

   Tickets then expire slowly, and the resumption rate stays flat during the change.
5. **Keep ticket lifetimes short and avoid 0-RTT** (sending data before the handshake is done). Match the ticket lifetime to the key change period. Leave TLS 1.3 early data off for payments. NGINX's documentation notes that early data can be replayed by an attacker.
6. **Guardrail.** Alert if the resumption rate falls below about 60% (illustrative), and on full handshakes per instance. Add "handshakes per session" as a release check for mobile builds.

**Worked target (illustrative):**

- Fix the app, so handshakes return to 15,000 a second.
- Reach 80% resumption.
- Full handshakes fall to 3,000 a second, which is 75 per instance.
- Each one now signs with ECDSA.

That is about a tenth of today's number of full handshakes, before the saving per signature.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Shared ticket keys | Resumption works across all instances | You must send and change keys. One key covers many sessions. |
| ECDSA P-256 as main | Much cheaper signatures | Two certificates to manage. Check HSM (key hardware) and client support. |
| Short key periods | Limits harm from a leaked key | Keys must be sent more often, and gradually |
| Fix client reconnects | Removes handshakes completely | Needs an app release and users updating |

**Where this stops working:** the TLS terminator (where the secure connection ends) may be a managed service such as Application Gateway or Front Door. Then you do not control ticket keys at all. Your tools are then connection reuse in the app, and the certificate key type where the service lets you choose.

**Edge cases and exceptions:**

- **TLS 1.2 tickets have no forward secrecy** (old traffic stays safe if a key leaks later). A leaked ticket key can decrypt recorded TLS 1.2 sessions that resumed with it. Prefer TLS 1.3, and change keys often for any 1.2 clients.
- **A key rollout that is out of step.** One instance may miss the "next" key while others start encrypting with it. Then it cannot read those tickets. Make it the encrypting key only after every instance confirms.
- **Pinning.** Apps that pin (accept only) the RSA public key will break if you switch to ECDSA alone. Check pins before the change. Serve both certificates during the change.

#### Follow-up question and quick answer

> **Follow-up:** Why not use a shared session cache in Redis instead of tickets?
>
> **Quick answer:** It works, but it adds a network round trip and a shared dependency to every resumption, and a Redis outage becomes a handshake storm. Tickets keep the data with the client and need only a shared key, which is simpler and faster at 40 instances.

> 🔗 **Go deeper:** [TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake) · [Q90. Six cold TLS connections per mobile checkout](#perf-m02/h-q90-six-cold-tls-connections-per-mobile-checkout) · [Q396. Post-quantum key exchange enlarges every handshake](#perf-m08/h-q396-post-quantum-key-exchange-enlarges-every-handshake)

### Q394. One WAF policy for 40 apps slows posting

> **Scenario.** A social media group's security team requires one web application firewall (WAF) policy, set to block, for all 40 apps. On the community app, posts with code pieces and long text set off costly rule checks. Post creation p99 has risen from 40 to 310 ms, and 0.8% of real posts are blocked. App teams want exceptions, and security wants one rule. How do you control tuning per app, measure the WAF's delay and wrong blocks, and keep all apps equally protected?

> **The idea:** One firewall policy can't fit every kind of content. Keep one baseline, and tune it per app with proof.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** the security team put one set of firewall rules in front of all 40 apps. A WAF (web application firewall) checks web requests for attacks. On the community app, people post code and long text, which looks like attacks to the rules. So posting became eight times slower, and almost one real post in a hundred is refused. The apps want exceptions. Security wants everyone treated the same. Both are partly right.

**The everyday analogy:** a port uses one customs rulebook for every ship. A ship full of laboratory chemicals is stopped again and again, because its cargo looks like illegal goods on paper. Letting that ship skip all checks is reckless. A written, checked exception for named chemicals, approved by customs and reviewed every year, keeps the port safe and moving. The comparison fails in one place. A ship waits once per trip. A WAF checks every request, so a slow rule costs time on every post, all day.

#### Architectural answer

**1. Root cause / core challenge**

"Consistency" was done as "one configuration". What security really needs is **one baseline and equal results**.

- **Why posts are slow.** Managed rules (based on the OWASP Core Rule Set, a public list of attack patterns) search request bodies for patterns. Since DRS 2.0 (the Default Rule Set), they also search JSON values. Long bodies with code-like text mean more to scan and more near matches. So cost grows with body size. A 270 ms p99 increase on one route points to body inspection, not the network.
- **Why real posts are blocked.** Code samples contain text that looks like SQL or scripts, on purpose. 0.8% of posts is a large number. At an illustrative 1 million posts a day, 8,000 people a day lose their post.
- **Why exclusions (skipping a rule for some input) worry security.** Learn's tuning guide notes that exclusions apply to the whole policy. So an exclusion affects all traffic through that policy, not just one app. With one policy for 40 apps, every exception for the community app weakens the other 39. Security is right about **this structure**.

**How to prove it:** for each route, compare `timeTaken` in the Front Door access log with the origin's own server time. The difference is edge time, mostly WAF on a route with large bodies. Group by body size to show the trend.

For false positives (real requests wrongly blocked), take a sample of blocked post requests from the WAF log and sort them by hand.

```kusto
// shape only - check the current docs
AzureDiagnostics
| where Category == "FrontDoorWebApplicationFirewallLog"
| where requestUri_s has "/api/posts" and action_s == "Block"
| summarize blocks = count() by ruleName_s, bin(TimeGenerated, 1h)
| order by blocks desc
```

**2. Production architectural fix**

1. **Use the levels that Front Door already has.** Learn describes WAF policies attached at **profile, domain or route** level. The most specific one wins. Keep a **profile-level baseline** for all 40 apps. Give the community app a **route-level policy** for its posting route only.
2. **Write the baseline policy as code.** A versioned template sets prevention mode (block, not just log) and the current Default Rule Set. DRS 2.2 is GA (fully released) on Front Door. The template also sets Bot Manager, rate limits and logging. Azure Policy checks every WAF policy for prevention mode and rule set version.
3. **Tune narrowly, with proof.** For the posting route only:
   - add exclusions per rule, on the JSON field that holds the post text (`post.body`, say), for the exact rule IDs that fire. Learn calls this the narrowest option.
   - never turn off whole rule groups, and never add a custom Allow rule, which skips all managed rules.

   The app's own controls protect that field instead: store it as text, encode it on output, and show it in a sandboxed code block.
4. **Run an exception process with a time limit.** App teams send log samples, rule IDs and the replacement control. Security reviews within an agreed time (two working days, illustrative). Every exception has an owner and an end date.
5. **Measure "equally strong" by results, not identical settings.** For each app, report:
   - **coverage:** prevention mode, current rule set, number of exclusions and how far they reach
   - **false positive rate:** real requests blocked, from reviewed samples (target under 0.1%, illustrative)
   - **WAF delay:** edge time minus origin time at p99 per route (target under 20 ms, illustrative)
   - **detection tests:** a monthly set of standard attack requests against every app, which must be blocked.
6. **Rules.** A security architecture forum owns the baseline and approves exceptions. App teams own their route policies and replacement controls. Roll out in stages: the baseline template first, then move the five busiest apps to their own route policies, then the rest.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One policy for all | Easy to audit | Every exception affects 39 apps. The slowest app sets the rules. |
| Baseline plus route policies | Exceptions stay local | More policies to manage. Needs strict policy-as-code habits. |
| Exclusions per rule | All other rules stay on | The excluded field depends on app-side controls |

**Where this stops working:** most of an app's traffic may be free, code-like text (a code-hosting app, say). Then body rules will cause trouble everywhere. Inspect headers and parameters at the WAF, and move content safety into the app, as a planned design, not as exceptions.

**Edge cases and exceptions:**

- **Rule set upgrades remove your tuning.** Learn warns that assigning a new managed rule set resets your per-rule changes, including exclusions. Apply them again from code, and run the attack tests after every upgrade.
- **Matches on the raw body cannot be excluded.** Some rules match `InitialBodyContents`, which Learn says cannot be excluded. If those fire on posts, the fix is a rule override at route level, not an exclusion.
- **Score-based blocking hides the real rule.** The WAF adds points for each match. A block by rule 949110 is the total score. Tune the rules that added the points, found by the same tracking reference.

#### Follow-up question and quick answer

> **Follow-up:** Security asks why the community app gets exclusions when the banking-like apps do not. What do you answer?
>
> **Quick answer:** Because protection is judged by results. Output encoding and sandboxed display protect the excluded field. The monthly attack tests prove it, and every other rule still applies. Identical settings for different apps would only mean blocked users on one app and false comfort on the others.

> 🔗 **Go deeper:** [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score) · [Q28. How do you design WAF on Azure, and what goes wrong with it?](#az-interview-tier2/h-q28-how-do-you-design-waf-on-azure-and-what-goes-wrong-with-it)

### Q395. Per-record key calls throttle a customer data service

> **Scenario.** A bank encrypts customers' personal data field by field. Its customer service calls Azure Key Vault to unlock a data key for every record it reads. During a marketing campaign, at 6,000 reads a second, Key Vault returns 429 throttling replies. Read p99 rises from 12 ms to 2.4 seconds, and retries make it worse. How do you redesign key use with envelope encryption (a master key protects data keys) and cached data keys? How long may a key stay in memory, and what will security need before approving?

> **The idea:** Calling a key service for every record hits its limit quickly. Unlock a data key once and reuse it for a short time.

**Level:** Solution Architect · **Domain:** Finance and banking

**In plain English:** each customer record is locked with its own small key. That small key is itself locked by a master key kept in a secure vault (a protected key store). The service asks the vault to unlock the small key on every read. At campaign volume, the vault says "too many requests". Reads go from 12 milliseconds to over two seconds, and retrying makes the queue longer.

**The everyday analogy:** a hotel keeps every room key in the manager's safe. The front desk worker walks to the safe for each guest who wants to go upstairs. On a conference day, the corridor to the safe jams. Instead, the manager opens the safe each morning and gives the desk the keys for the floors in use. They are returned at the end of the shift. The comparison fails in one place. You can watch a worker's pocket. An unlocked key in server memory can be copied without anyone seeing. So "how long it stays in the pocket" is a security decision that needs proof, not a matter of ease.

#### Architectural answer

**1. Root cause / core challenge**

The service used Key Vault to decrypt on every request. Microsoft Learn's throttling guidance says Key Vault's limits **are not designed** for this kind of constant, database-like use.

- **The limit.** Learn's service limits are per vault per region, for "all other" transactions per 10 seconds:
  - 4,000 for RSA 2,048-bit software keys
  - 2,000 for HSM keys (keys held in special secure hardware)
  - only 250 for RSA 4,096-bit HSM keys.

  That is **400 or 200 unwraps a second**. An unwrap means unlocking a small key with the master key.
- **The demand.** 6,000 reads a second is 60,000 unwraps per 10 seconds. That is **15 times** the software-key limit and **30 times** the HSM-key limit. No retry rule can close a gap of 15 times.
- **Retries.** Learn notes that 429 ("too many requests") replies do not count towards the limit. But each retry still adds waiting. Its recommended back-off (growing wait) is 1, 2, 4, 8, 16 seconds. That is how p99 reaches 2.4 s.

**How to prove it:** Key Vault metrics show API calls and 429 results by operation. The service's traces of outside calls show unwrap time is most of each read.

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

1. **Reduce harm now.** Limit unwraps running at once in each pod. Fail fast on 429 for fields that are not essential (show them hidden). Then retries stop making things worse.
2. **Change the key structure, not just add a cache.** With one data key per record, a cache rarely helps, because every record is different. Add a middle layer:
   - the **key-encryption key** (the master key) stays in Key Vault, protected by HSM (Premium or Managed HSM)
   - it locks a small set of **domain keys** (for example one per customer group per month, illustrative)
   - the domain keys, kept in memory, lock the **per-record** data keys stored beside each record.

   Reads then unlock the per-record keys inside the service. Key Vault calls fall to (domain keys × pods) ÷ cache lifetime. With 50 domain keys, 40 pods and a one-hour lifetime, that is 2,000 unwraps an hour, under one a second.
3. **Lock locally on writes.** Learn's guidance says public-key actions such as wrapping (locking a key) can be done in your service if you cache the public key. Only unwrap needs Key Vault.
4. **Set the memory lifetime from the revocation requirement** (how fast access must be cut off). The bank may need to make data unreadable within 15 minutes of turning off a key. Then the cache lifetime cannot be more than 15 minutes, minus the time for the change to spread. A common starting range is 15 to 60 minutes. The security team chooses, and you show the Key Vault call rate that results.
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

   Never log or save keys as text, and turn off crash dumps (memory copies made on a crash) that would contain them.

6. **Guardrail.** Alert on any 429. Load test the campaign rate with an empty cache and after many restarts at once.

**What the security team needs before approving:**

- a threat model (who could attack and how): who can read the program's memory, and how much harm one domain key can do
- the key structure and a plan to change keys at each layer
- proof that crypto-shredding a customer still works (deleting their key makes their data unreadable)
- the cache lifetime linked to the revocation requirement, with a test that proves it
- a log of access to each record in the service, because Key Vault logs now show only one unwrap per domain key
- a master key protected by HSM that only the service's managed identity can use.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Domain-key layer plus cache | Key Vault calls fall by hundreds of times or more | Keys stay in memory. More key layers to change. |
| Short cache lifetime | Access is cut off fast | More unwraps, and spikes from empty caches after deploys |
| Spread across more vaults | Raises the limit in step with the number of vaults | Learn limits a subscription to five times one vault's limit |

**Where this stops working:** company policy may forbid any unlocked key in application memory. Then caching is not possible. Decryption must move to a special encryption service or HSM built for 6,000 operations a second. That service then becomes your capacity plan.

**Edge cases and exceptions:**

- **Cold-start stampede** (everyone asking at once with empty caches). After a deployment, 40 pods each unwrap 50 domain keys at once. That is 2,000 calls in seconds, above the 10-second limit for some key types. Stagger start-up and load keys early with random delays.
- **Key change while running.** When a domain key changes, records locked with the old one still need it. Keep both in memory until all records are re-locked, and store the key version with each record.
- **Copies made by memory clean-up.** In .NET, the runtime may copy byte arrays before you wipe them. Pin (fix in place) the buffers where it matters. Accept that wiping reduces but does not remove the risk, and say so in the threat model.

#### Follow-up question and quick answer

> **Follow-up:** Why not just ask for a higher Key Vault limit?
>
> **Quick answer:** The published limits are per vault per region. Learn's own advice is to cache, and to keep customer keys in a database, encrypted under one Key Vault key. Even 15 times more would leave a network call on every read in a 12 ms path. The key structure removes both the throttling and the delay.

> 🔗 **Go deeper:** [Azure Key Vault and Managed HSM](#azs-security/h-azure-key-vault-and-managed-hsm) · [Q483. Scale-out pods trip Key Vault throttling at kick-off](#perf-m10/h-q483-scale-out-pods-trip-key-vault-throttling-at-kick-off) · [Q203. Tokenisation vault calls inflate checkout p99](#perf-m04/h-q203-tokenisation-vault-calls-inflate-checkout-p99)

### Q396. Post-quantum key exchange enlarges every handshake

> **Scenario.** A banking group plans to turn on hybrid post-quantum key exchange (protection against future quantum computers) on 1,200 internet and partner endpoints. Tests show the larger keys add more than a kilobyte to each side of the handshake. Some first client messages then need a second packet, and a few old network devices and partner gateways fail or retry. Mobile customers on weak networks are most at risk. How do you measure the effect on delay and failures, order the rollout by endpoint, and report readiness to the risk committee?

> **The idea:** New protection against future computers uses bigger keys. Measure how old devices and weak networks cope with them.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** the bank wants to protect today's encrypted traffic against future computers that may break it. The new "lock" is bigger. So the first message of every secure connection no longer fits in one network packet. Most networks cope, but some old devices in the middle fail, and phones on weak signal lose more connections. The bank needs to know how many customers that affects, in what order to switch, and how to explain it to the board.

**The everyday analogy:** a courier changes to a stronger envelope that shows if it was opened. It no longer fits some old letterboxes, so the parcel goes in two pieces. A few strict porters refuse anything that arrives in two pieces. The comparison fails in one place. The bigger envelope is optional for each conversation. A door that cannot take it just gets the old envelope, if both sides still offer it.

#### Architectural answer

**1. Root cause / core challenge**

A post-quantum method is one that future quantum computers should not break. A hybrid group uses the old and new methods together.

RFC 10024 (Proposed Standard, August 2026) defines the hybrid groups. For `X25519MLKEM768`:

- the client key share (its part of the key exchange) is **1,216 bytes** (1,184 for ML-KEM-768 plus 32 for X25519)
- the server share is **1,120 bytes**
- plain X25519 uses 32 bytes each.

A client hello (the first message) of a few hundred bytes becomes about 1,700 bytes. That is more than one 1,500-byte packet. So it travels as two TCP segments (or two QUIC Initial packets).

Three different things then cause harm, and you must measure each separately:

- **Failures in middle devices.** Some old firewalls, load balancers and partner TLS software expect the hello to arrive in one read. Apple's guidance for iOS 26 names exactly this: servers with "an incorrect TLS implementation" that cannot read large hellos. These fail completely: a reset, a timeout, or the client retries with a hello that uses only the old method.
- **Loss on weak networks.** With two packets at the start, the chance of losing one doubles. A lost first packet waits for the first resend timer, 1 second under RFC 6298.
- **Extra round trips.** Suppose a client sends only an old-style key share and the server insists on a hybrid one (or the reverse). The server sends a HelloRetryRequest ("try again"), and the handshake costs one more round trip.

**Worked example:**

| Weak-network group (illustrative 0.8% packet loss) | One-packet hello | Two-packet hello |
|---|---|---|
| Chance the first message loses a packet | 0.8% | 1 − 0.992² ≈ 1.6% |
| Handshake p99 | Clean, no timeout | Includes a 1 s resend |

The median hardly changes, but that group's p99 rises by about a second. So averages will say "no impact" while mobile complaints grow.

**2. Production architectural fix**

1. **Find out what is already on.** Part of the risk is here today.
   - iOS 26 devices already send `X25519MLKEM768` by default through URLSession. So your mobile hellos are already large.
   - Azure Front Door's default **Standard** key exchange policy, on new and existing profiles, already includes `X25519MLKEM768` and `SecP256r1MLKEM768` on the client-to-edge part.

   List all 1,200 endpoints: where TLS ends, the TLS software, the types of client and how sensitive the data is.
2. **Measure with a comparison group, not a lab.** Turn hybrid on per domain and send a random share of app traffic to each. Front Door supports a policy per custom domain. Use **Custom** to remove hybrid groups on the comparison domain.
   - Client SDK data: connect, TLS and first-byte times, split by chosen group, operating system version and network type (Wi-Fi, 4G, weak 4G).
   - Failure signs: handshake failures, resets after the client hello, client fallback retries, HelloRetryRequest rate.
   - Partner endpoints: test together with a client that supports hybrid, such as `nscurl --tls-diagnostics` on macOS Tahoe 26, before any change.
3. **Order the rollout by value and control.**
   - **Wave 1:** customer web and mobile behind Front Door, where you own the edge and the app.
   - **Wave 2:** partner and bank-to-bank endpoints that carry data which stays secret for years. The "record now, decrypt later" risk is highest there. Do one partner at a time with a dated test plan.
   - **Wave 3:** the connections to the origin (your own servers). Front Door's key exchange policy does not control the Front Door-to-origin connection, so it needs its own plan.
   - Keep an old-style group in every policy while TLS 1.2 clients remain. Front Door's documentation warns that a hybrid-only policy cannot serve them.
4. **Stop rules.** Set an agreed limit for the handshake failure rate, for example a rise of 0.05 percentage points (illustrative). Set one for weak-network p99 too. Undo a wave that goes over either limit.
5. **Report readiness.** Give the risk committee one page each quarter. It shows:
   - hybrid-capable endpoints by tier
   - share of handshakes using hybrid
   - failure and p99 changes by client group
   - blocked partners with fix dates
   - exceptions accepted by the CISO (security chief), with end dates.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Hybrid on by default at the edge | Recorded traffic is protected now | Bigger first message, and slower p99 on weak networks |
| Keep old-style backup | Old clients are not locked out | Those clients can still be pushed to the weaker method |
| Roll out partner by partner | Failures are small and have an owner | Slow, and needs partner change times |

**Where this stops working:** this plan covers only key exchange (how the two sides agree a secret). Later, certificates will move to post-quantum signatures. Then the server's certificate messages grow by several kilobytes.

They will go over the initial congestion window (how much can be sent before waiting). That adds round trips to every new connection. The fix is reusing connections and shortening the certificate chain, not tuning packets.

**Edge cases and exceptions:**

- **Partner proxies that inspect TLS.** A partner may end TLS at an inspection proxy. Then your hybrid exchange protects only the step to that proxy. Record it as a gap on the partner's side in the readiness report. Do not count the endpoint as done.
- **Retries hide failures.** A client that silently retries with an old-style hello reports success. Count fallback retries in the SDK. If not, the dashboard shows 100% success while users wait twice.

#### Follow-up question and quick answer

> **Follow-up:** The risk committee asks why not wait for post-quantum signatures and do everything at once.
>
> **Quick answer:** Key exchange protects the secrecy of traffic recorded today; signatures matter only once a forger exists, at handshake time. An attacker can record now and decrypt later, so key exchange is urgent and signatures can follow later.

> 🔗 **Go deeper:** [TLS 1.3: the secure handshake](#sd-networking/h-tls-1-3-the-secure-handshake) · [Q90. Six cold TLS connections per mobile checkout](#perf-m02/h-q90-six-cold-tls-connections-per-mobile-checkout)

### Q397. Five security layers re-inspect every checkout

> **Scenario.** A shop's checkout request passes through five security layers. These are a CDN firewall, a bot-detection service and token checking at the API gateway. The other two are mutual TLS in the service mesh, and a protection agent inside the app. Different teams added each after an incident. Together they use 70 ms of a 200 ms p99 budget, and some check the same thing twice. How do you match each control to its threat and remove repeats without weakening protection? What company time budget do you set for security on the busy path?

> **The idea:** Layers added one at a time may check the same thing twice. Match each control to a threat.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** every checkout passes five security checks, each added by a different team after a different scare. Together they use over a third of the time a checkout may take, and some check the same thing. The retailer wants to remove waste without leaving a gap. It also wants a rule so the pile does not grow back.

**The everyday analogy:** at an airport you show your boarding pass at the door and again at security. Then you show it at the lounge, the gate and the plane steps. Some of these checks find different problems (a wrong gate, a fake pass). Some only repeat. The comparison fails in one place. In software you can often keep a check and make it almost free by doing it outside the queue. An airport cannot do that with a person.

#### Architectural answer

**1. Root cause / core challenge**

Each layer was sized on its own, for its own incident, by a team that owns only that layer. Nobody owns the total. A typical checkout trace follows (an illustrative split of the 70 ms). Set budgets using the whole journey's trace, because p99s of separate layers cannot be added.

| Layer | Share of the 70 ms | What it really checks |
|---|---|---|
| CDN WAF | 10 ms | Injection, protocol abuse, bad IP addresses |
| Bot management | 22 ms | Automated programs, often by a call to the supplier that the request waits for |
| Gateway token validation | 14 ms | Whether the token is valid, by asking the identity server |
| Mesh mTLS, 5 hops | 8 ms | Service identity, encryption between services |
| Runtime protection agent | 16 ms | Injection again, plus unsafe data loading (deserialisation) and SSRF |

- Injection means attack code hidden in input.
- Mesh mTLS means services in a service mesh prove their identity to each other and encrypt.
- A runtime protection agent is a security tool inside the running application.
- SSRF means tricking your server into calling addresses for the attacker.

Two kinds of waste appear:

- **True duplication:** the WAF and the runtime agent both run injection rules on the same input.
- **Costly placement:** bot scoring and token introspection (asking the identity server about each token) are remote calls that the request waits for. A saved result or a local signature check would do.

There is one test that separates duplication from defence in depth (several layers that back each other up). **Do the two layers fail independently?** A WAF sees raw HTTP from outside. A runtime agent sees the real SQL the code builds.

They catch different failures, so keeping both is depth. Two layers that check IP addresses against the same list fail together. So one of them is waste.

**How to prove it:** add an OpenTelemetry span (timed step) for each control on the checkout trace. Then run an ablation test before production: turn off one layer at a time while replaying a set of attacks and the data from past incidents.

Then the speed gain and the lost detection of each layer are measured, not argued.

**2. Production architectural fix**

1. **Build the control map.** One row per threat (from the threat model, matched to OWASP API Top 10 groups), one column per layer. Each cell records: covered or not, proof that it works (real blocks in the last 90 days), delay at p50 and p99, and owner. This is the first time anyone sees the whole picture.
2. **Remove waste that loses no coverage.**
   - Runtime agent: block only the attack types the WAF cannot see (deserialisation, SSRF, query building). Run its HTTP pattern rules in monitor mode (log only).
   - Token validation: check the JWT (signed token) locally with saved signing keys, instead of calling the identity server. Handle cancelled tokens with short lifetimes and revocation events (see Q405).
   - Mesh: reuse long-lived HTTP/2 connections, so mTLS costs one handshake per connection, not per call.
3. **Move work off the waiting path.** Score bots while the shopper browses. Carry the result in a short-lived signed token or cookie. When the shopper clicks pay, the gateway checks the result locally. It calls the bot service only if the result is missing or old.
4. **Set the company standard.**
   - Security controls on a journey that earns money get a fixed share of its p99 time budget. For example 15% (illustrative: 30 ms of 200 ms), shared between layers by the security architecture forum.
   - Every control publishes its own delay target and is measured on the journey trace.
   - A new control needs a control-map entry: the threat, a test that it works and a time budget. If the budget is full, something else must first move off the path.
5. **Prove nothing got weaker at every release.** The incident replay and attack set run in the build pipeline (CI) against the whole chain. Lower detection blocks the release, just like slower speed.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Saved bot result | Removes a remote call | The result can be reused by an attacker until it expires. Tie it to the session and device. |
| Local JWT checking | Removes the identity server call | Cancelling a token is no longer instant |
| Agent in monitor mode for repeated rules | Lower cost inside the app | Depends on the WAF being in the path. Exposed if traffic skips the CDN. |
| Fixed security budget | Stops silent growth | Forces choices that the security team must own |

**Where this stops working:** traffic may be able to reach the origin without passing the CDN (a forgotten public address, a partner path). Then the "duplicate" check inside the app is the only one on that path. First lock the origin to the edge, or keep the agent blocking.

**Edge cases and exceptions:**

- **No ablation tests in production.** Turning off a control to measure it creates a real gap. Do these tests only before production with replayed traffic. In production, compare test releases that differ in where checks run, not in what they protect.
- **Supplier timeouts decide your security choice.** When the bot service times out, the gateway must choose to fail open (let it through) or fail closed (block). Write the choice into the control map for each journey. Checkout might let it through and review later, while sign-in shows a challenge.

#### Follow-up question and quick answer

> **Follow-up:** The team that owns the runtime agent says monitor mode will fail their audit. What do you do?
>
> **Quick answer:** Show the auditor the control map: the WAF still blocks the threat, with proof, and the agent still blocks what only it can see. Auditors check that the threat is controlled, not that every tool blocks, so get the control owner to approve the map before you switch.

> 🔗 **Go deeper:** [Q184. Per-service p99 targets miss checkout budget](#perf-m04/h-q184-per-service-p99-targets-miss-checkout-budget) · [Q394. One WAF policy for 40 apps slows posting](#perf-m08/h-q394-one-waf-policy-for-40-apps-slows-posting)

### Q398. Central policy engine on every internal call

> **Scenario.** A social network's security design requires a central policy service to approve every internal service call. It handles 1.8 million calls a second and adds 6 ms at p99 to each step. A feed request has nine steps, and when the service failed last month, the whole product stopped. How do you move decisions closer to callers with local policy agents or cached decisions, how old may a cached decision be? Who owns sending out policies?

> **The idea:** Rules can be managed in one place but decided close to the caller. Then one service isn't on every request.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** before one internal service may talk to another, it calls one central service to ask "is this allowed?". That happens almost two million times a second and slows every step of building a feed. When the central service went down last month, nothing worked at all. The fix is to let each service answer the question itself, using rules it receives in advance.

**The everyday analogy:** in an office block every inside door is locked, and each guard must phone head office before opening it. Head office is busy, so queues form at every door. When its phone line dies, nobody moves. Instead, give each guard a printed, signed rule book, updated every morning, and use the phone only for unusual requests. The comparison fails in one place. A rule book cannot know someone was fired an hour ago. So urgent changes still need a fast way to reach every guard.

#### Architectural answer

**1. Root cause / core challenge**

The design mixes up **where rules are decided** with **where rules are managed**. Managing rules centrally is right. Deciding centrally on the hot path (the busy request route) ties every request to one service.

The maths:

- **Delay.** Nine hops (service-to-service steps), nine decisions one after another. Say each decision is independent. A feed request meets at least one 6 ms p99 decision with probability 1 − 0.99⁹, about 8.6%. So the feed's p99 includes at least one slow decision plus eight typical ones. When the policy service is busy, all nine calls are slow together. Then the worst case (9 × 6 = 54 ms) becomes the common case.
- **Availability.** Nine dependencies in a row on one service. Say it is 99.95% available and calls fail closed (refuse when unsure). Then the feed cannot do better than that. A full outage of the service is a full outage of the product. Last month proved it.
- **Load.** There are 1.8 million decisions a second. Most repeat one question: "may service A call operation B on service C?" The answer changes only when someone edits the policy.

**How to prove it:** group the decision logs by caller, callee, operation and policy version. You will see that a few thousand different questions make almost all of the 1.8 million calls. Answers almost never change between policy releases.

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
   - **Fixed service-to-service rules** (which service may call which API) depend only on policy. Decide them locally. Use a library inside the service or an agent on the same server, such as Open Policy Agent. Load it with a signed policy bundle (a package of rules). A decision then takes microseconds and needs no network.
   - **User rules that depend on data** (may this viewer see this post) depend on relationships that change all the time. Keep them in the service that owns that data. Decide once at the start of the feed request, not nine times.
2. **Pass on the decision, not the question.** The feed's entry service makes the user-level decision once. It passes the result on inside the signed internal token or request data. Later steps check the service's identity and the carried decision locally.
3. **Keep the central service off the busy path.** Use it for writing and testing rules, logging decisions and rare complex questions.
4. **Set how old a rule may be by risk, not with one expiry time.**

| Decision class | Allowed age (illustrative) | How |
|---|---|---|
| Service-to-service allow rules | Up to 5 minutes | Check for new versioned bundles regularly |
| Urgent block of a hacked service | Under 30 seconds | A revocation (cancel) event pushed out |
| User blocks and privacy changes | Seconds, measured | Event to the owning service's cache |
| Admin and high-risk actions | None | Check while the request waits |

5. **If in doubt, keep the last known good rules.** Never blindly allow or block everything. Agents keep using the last good signed bundle when delivery fails. OPA can save bundles to disk, so a restarted agent starts from the last one it used. Alert when an agent's bundle is older than its allowed age.
6. **Ownership.** The platform security team runs the delivery system as a product. This means signing bundles and rolling them out in stages. It means a target for how fast changes spread, and a dashboard of each agent's policy age. Product teams own their policies as code, with tests. The security architecture forum owns the standard and the age table.

**3. Key trade-offs**

| Option | Delay | Risk |
|---|---|---|
| Central decision on every call | 6 ms p99 per hop | One outage stops everything |
| Local agent with bundles | Microseconds | A bad bundle reaches every server, so roll out in stages |
| Saved central decisions | Low after the cache fills | Old or corrupted cache entries, and storms when caches are empty |

**Where this stops working:** most decisions may depend on fast-changing relationship data (who blocked whom). A policy bundle cannot carry that. The answer is then a relationship service in the product area, split and cached by its owner, not local policy agents.

**Edge cases and exceptions:**

- **A policy release is now a deployment.** A wrong "deny" in a bundle breaks everything as fast as the outage did. Roll bundles out in stages (1% of agents, then 10%, then all), with an automatic stop if "deny" decisions jump.
- **Different versions on different agents.** During rollout, step 3 may allow what step 5 denies. Carry the policy version with the request. Alert if one trace keeps seeing two versions.
- **New agents after a server restart.** An agent with no bundle must not answer "allow". Do not mark the pod ready until the agent has a bundle that is new enough.

#### Follow-up question and quick answer

> **Follow-up:** Security says that with many agents they cannot prove which policy applied to a given call during an investigation. What do you answer?
>
> **Quick answer:** Every decision log records the bundle version and a fingerprint (hash) of the input, and bundles are signed and never changed. So you can replay any decision exactly. Log a sample of allow decisions and every deny. That proof is stronger than a central log nobody could replay.

> 🔗 **Go deeper:** [Q101. A shared token service takes down 300 applications](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications) · [Q92. Nine sidecar hops eat half a payments budget](#perf-m02/h-q92-nine-sidecar-hops-eat-half-a-payments-budget)

### Q399. End-to-end encrypted groups re-key on every leave

> **Scenario.** A messaging app is adding end-to-end encryption for groups using sender keys. In the current design, when a member leaves, every remaining member sends a new sender key to every other member. In a group of 5,000, that is about 25 million one-to-one key messages per departure. With 50 departures an hour, real messages are minutes late. How do you group or limit key changes, set size limits for encrypted groups, and keep the forward secrecy (old keys cannot read new messages) that security requires?

> **The idea:** If every member sends a new key to every other member, cost grows with the square of the group. Change keys only when needed.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** in an encrypted group chat, each member has a secret key for the messages they send. They share it privately with every other member. When someone leaves, the app makes everyone change their key and give the new one to everyone else, one by one. In a group of 5,000, that is millions of hand-overs for each leaver. Real messages wait behind them.

**The everyday analogy:** in a housing society of 5,000 flats, each flat has its own padlock on a notice board. Every resident holds a copy of every padlock key. When one family moves out, every resident changes their padlock and takes a new key to every other door, the same evening. Most residents never pin a notice anyway. The comparison fails in one place. In the app, phones and servers do the walking. So the cost is battery, bandwidth and queue delay, not tired legs.

#### Architectural answer

**1. Root cause / core challenge**

The cost grows with the square of the group size, and it is paid at once:

- One leaver: 4,999 remaining members × 4,998 receivers ≈ **25 million** key messages, each encrypted for one person.
- 50 leavers an hour: about **1.25 billion** an hour, roughly 347,000 a second, for one group.
- Per phone: 50 × 4,998 ≈ 250,000 one-person encryptions an hour to send, and 50 × 4,998 new keys to receive. Messages under new keys cannot be read until those keys arrive. So real messages wait behind key traffic.

There is also a wording point worth correcting politely:

- **Forward secrecy** means a key stolen today cannot open yesterday's messages. It comes from the hash ratchet (a key that moves forward with each message) inside each sender's key chain. It does not need new keys when someone leaves.
- New keys on leave give something else: **a member who left cannot read future messages**. That is a promise about membership, and it is the requirement to design for.

Agree this wording with the security team first, because it changes what you may batch.

**How to prove it:** count key messages per group per hour in the server's delivery queue. Also measure the time from sending a message to the first delivery that can be decrypted, by group size.

**2. Production architectural fix**

1. **Change keys only when needed, for each sender.** When someone leaves, mark every member's sender key as old. A member changes their key **only when they next send**, and gives it to the members present then. Large groups have few active senders. Say 200 members post in an hour (illustrative). The cost is about 200 × 4,999 ≈ 1 million key messages an hour, not 1.25 billion. The leaver still cannot read anything new, because nobody sends with an old key after they leave.
2. **Combine departures.** Several people leaving before a member's next message cost one key change, not several. A waiting window adds no risk if nobody sends a message with an old key.
3. **Deliver from the server.** The sender uploads one bundle of 4,998 small encrypted key copies, one per receiver. The server delivers each with that receiver's next sync. The key and the first message under it arrive together, so nobody waits.
4. **Limit group size for sender keys, and use MLS above it.** Messaging Layer Security (MLS, RFC 9420) uses a ratchet tree (keys arranged as a tree). Its cost grows with the log of the group size, which is very slowly. Removing a member is one commit (change message) sent to the group: about log₂(5,000) ≈ 13 path updates, not 25 million messages. Set the sender-key limit from measurement, for example 1,000 members (illustrative), and move larger groups to MLS.
5. **Be honest about very large groups.** A 5,000-member group that anyone can join is nearly a public channel. Any member can forward the content. Agree with the security and product teams what a "large community" really promises, and show it in the app. Do not pay a huge cost for privacy the group cannot have.
6. **Guardrail.** Alert on key messages per real message for each group. Load-test key changes at the size limit with 50 departures an hour.

**3. Key trade-offs**

| Option | Cost per departure | Trade-off |
|---|---|---|
| Change all keys at once (today) | About 25 million messages | Simple, but unusable at 5,000 |
| Change when next sending | Grows with the number of active senders | The code must never send with an old key |
| MLS | One commit, about log n work | New protocol and app code, and tree data that must stay in step |
| Size limit | Limited | The product limits community size |

**Where this stops working:** changing when needed helps only while few members send. If most members post every hour, the cost returns to square growth. Only a tree-based protocol such as MLS can keep up.

**Edge cases and exceptions:**

- **A member offline for weeks.** They return to dozens of changed keys. Send only each sender's current key, plus keys needed for undelivered messages. If not, the first sync is a flood of useless keys.
- **Leave and rejoin inside the window.** A combining window must treat the returning member as new. They get only keys created after they rejoined. If not, they could read messages from the time they were away.
- **Members with several devices.** Each device is a separate receiver. So 5,000 members with three devices each mean about 15,000 one-to-one sessions. Size every formula by devices, not people.

#### Follow-up question and quick answer

> **Follow-up:** If MLS is better, why not use it for every group, even two-person chats?
>
> **Quick answer:** For small groups, one-to-one sessions and sender keys are already cheap, and current apps support them. MLS adds tree data that every device must keep in step, plus a delivery service that orders the changes. Run both, choose by group size, and move at the limit.

> 🔗 **Go deeper:** [Deep dive 11 · End-to-end encryption, and what it costs](#sd-case-chat/h-deep-dive-11-end-to-end-encryption-and-what-it-costs)

> **Mini-challenge:** A bank's customer API runs behind 24 NGINX TLS terminators. Each has its own session ticket keys and an RSA 4096 certificate. Every request then unwraps a per-record data key in Key Vault, using an RSA 2,048-bit software key, at 1,500 reads a second. A new app release is about to double connections. Predict the TLS resumption rate and the spare room in Key Vault, and say which of the two is already failing.

<details><summary>Answer</summary>

With separate ticket keys, a returning client resumes only if it reaches the same terminator: 1 in 24, about 4.2%. So about 96% of handshakes pay for a full RSA 4096 signature. That costs about eight times an RSA 2048 one ([Q393](#perf-m08/h-q393-session-resumption-fails-across-40-tls-terminators)). The release doubles that cost.

Key Vault is the one already failing:

- 1,500 unwraps a second is 15,000 per 10 seconds.
- The limit for that key type is 4,000.
- So it is 3.75 times over, before the release even ships ([Q395](#perf-m08/h-q395-per-record-key-calls-throttle-a-customer-data-service)).

Each 429 adds a back-off wait to p99, and no retry rule closes a gap of 3.75 times.

The fix, in order:

- **Key Vault:** a layered key structure, so saved domain keys unlock the per-record keys inside the service. Vault calls then fall well under one a second.
- **Terminators:** shared ticket keys, changed in three steps.
- **Certificates:** ECDSA P-256, with RSA as a backup.
- **The app:** reuse connections again, so the release does not double handshakes at all.

</details>

## Identity, login storms and session performance (Q400–Q406)

### Q400. Password hashing caps sale-morning logins

> **Scenario.** A fashion shop's sale opens at 08:00, and 300,000 customers try to sign in within five minutes. Passwords are checked with a memory-hard hashing method that costs 250 ms of CPU each. At peak, hashing alone needs about 250 cores, but there are 64. Login p99 reaches 30 seconds, and baskets expire. Making hashing cheaper is not allowed. How do you plan capacity, move sign-ins earlier with longer sessions or refresh tokens, and separate login from browsing?

> **The idea:** Safe password checking is slow on purpose. Plan servers for the peak, or move sign-ins earlier.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** checking a password is slow on purpose, so stolen password databases are hard to crack. On a normal morning that is fine. But when 300,000 people sign in at 08:00, the servers can check only a quarter as fast as people arrive. The others wait, and the sale items drop out of their baskets.

**The everyday analogy:** a bank's safe-deposit room has 64 clerks. Each box needs a slow, two-key turn by a clerk. On a normal day nobody queues. On the one morning everyone comes for jewellery before the wedding season, the queue goes out of the door. People with appointments miss them. The comparison fails in one place. Most of these customers already proved who they were last week. In software you can let them keep their pass, instead of turning the slow key again.

#### Architectural answer

**1. Root cause / core challenge**

This is a capacity problem where each check takes a fixed time, so the maths is exact. Password hashing means turning a password into a scrambled value, slowly on purpose.

- Arrival rate: 300,000 ÷ 300 s = **1,000 sign-ins a second**.
- Work: 1,000 × 0.25 CPU-seconds = **250 cores** busy, as the scenario says.
- Capacity: 64 cores ÷ 0.25 s = **256 sign-ins a second**.
- Backlog after five minutes: (1,000 − 256) × 300 ≈ **223,000** waiting.
- Clearing them at 256 a second takes about **14.5 minutes** more.

So a 30-second p99 is really the hopeful view, because it counts only those who got through. With unlimited queues, client timeouts and retries, many checks run for users who already gave up. That wastes the scarcest resource. Also, more people arrive in the first minute than on average.

The slow hash is correct policy. OWASP's minimum for Argon2id (a password hashing method) is 19 MiB of memory, 2 iterations and parallelism 1. It advises that a hash take less than a second. 250 ms is a fair choice.

So the thing to change is **how many full password checks you do at 08:00**, not how costly each one is.

**How to prove it:** chart the queue wait before hashing against the hashing time. Count hashes completed for requests whose client had already disconnected.

**2. Production architectural fix**

1. **Limit the queue now.** Allow only as many hashes at once as there are cores, plus a short queue. When the queue is full, show a "you are in line" page with a waiting time. Do not accept work you cannot finish before the client gives up.

```csharp
// shape only - check the current docs
var hashGate = new ConcurrencyLimiter(new ConcurrencyLimiterOptions {
    PermitLimit = Environment.ProcessorCount,
    QueueLimit = 2_000,
    QueueProcessingOrder = QueueProcessingOrder.OldestFirst });
using var lease = await hashGate.AcquireAsync(1, ct);
if (!lease.IsAcquired) return Results.StatusCode(503);
```

2. **Give hashing its own servers and add them before the peak.** Run password checks on a separate node pool (server group) with fast CPUs, apart from session, catalogue and cart. For the peak, plan about 70% use: 250 ÷ 0.7 ≈ **360 cores**. Add them on a schedule at 07:30, and remove them at 09:00. Memory use is the hashing setting times the number running at once, so check it too.
3. **Move sign-ins to before the peak.**
   - Give returning customers long-lived refresh tokens (which change on each use) or saved sessions. Renewing a session is a token lookup that takes milliseconds, not a 250 ms hash.
   - Make sure sessions given out in the 48 hours before the sale cannot expire between 07:00 and 10:00.
   - Invite people to sign in the day before ("sign in to save your wishlist for the sale"). Send the reminder push to signed-in devices.
   - Promote passkeys (sign-in with a device key instead of a password). Checking a passkey is a signature check, far cheaper than a memory-heavy hash, and it cannot be phished (stolen by a fake site).
4. **Separate sign-in from browsing.** Shoppers browse and fill a guest cart linked to their device without signing in. Ask for sign-in only at checkout, and merge the guest cart then. Sign-ins then spread over the morning, not all at 08:00:00.
5. **Protect the cart.** While a user waits in the sign-in queue, hold their cart longer. Expire carts when users are inactive, not because sign-in is slow.
6. **Guardrail.** Put a capacity rule in the event plan: hashing cores needed = expected full sign-ins per second × hash seconds ÷ 0.7. Load-test it a week before every sale.

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Hashing servers added early | Handles the true peak | Cores paid for an hour, and you need quota |
| Longer sessions and refresh tokens | Removes most 08:00 hashes | A stolen session works longer, so change tokens and tie them to the device |
| Guest browsing and carts | Spreads sign-ins | Cart-merge code, and fraud checks move to checkout |
| Passkeys | Cheap and safe against phishing | Users take months to adopt them |

**Where this stops working:** most 08:00 sign-ins may be new or long-absent customers with no session to renew. Then signing in early helps little. Raw hashing capacity, from the formula above, is the only answer.

**Edge cases and exceptions:**

- **Credential stuffing at the same minute.** Attackers try stolen password lists on sale mornings, and each bad try costs a full hash. Filter automated attempts before the hashing step (see Q406). If not, your new 360 cores serve the attackers.
- **Rehash on sign-in.** If you raise the hashing settings and rehash each password at its next successful sign-in, the sale morning pays two hashes per user. Turn rehashing off during peak times.
- **Refresh-token reuse detection.** With changing refresh tokens, a retry after a timeout can look like reuse and end the session. Accept the previous token for a short time.

#### Follow-up question and quick answer

> **Follow-up:** Why not run hashing on a separate auto-scaling serverless function and let it grow to the peak?
>
> **Quick answer:** It grows when it sees load, so at 08:00:00 it is still adding copies while the queue builds. New copies are also slowest just when demand is highest. You know the sale time, so adding capacity on a schedule is better. Keep the function only for overflow.

> 🔗 **Go deeper:** [Q454. Salary-arrived pushes trigger a self-made login surge](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge) · [Deep dive 5: bots, scalpers and fairness](#sd-case-flash-sale/h-deep-dive-5-bots-scalpers-and-fairness)

### Q401. Token refreshes synchronise into hourly spikes

> **Scenario.** After a two-hour outage, a social app's 20 million active clients all signed in again within ten minutes and got one-hour access tokens. Since then, token refreshes arrive all in the same minute of every hour, 20 times the average. The identity service throttles requests and signs some users out. A week later it still happens. Why does it not even out by itself, and how do you use jitter (random spread), early refresh and token lifetimes to spread the load?

> **The idea:** Tokens with the same lifetime expire together again and again. Random lifetimes spread the refreshes.

**Level:** Solution Architect · **Domain:** Social networks

**In plain English:** after an outage, everyone signed in again at once. So everyone's one-hour pass now expires at the same time, every hour, for ever. The identity service gets a rush each hour, refuses some people and signs them out. Nothing in the system spreads people out, so the rush keeps coming back.

**The everyday analogy:** after a train strike, everyone checked into a hostel in the same ten minutes. Every guest's alarm is set for "exactly one hour after my last shower". The bathrooms jam at the same minute every hour. Anyone turned away tries again a minute later, still with the crowd. The comparison fails in one place. A hostel manager cannot change guests' alarms. You issue the tokens, so you can quietly give each one a different length.

#### Architectural answer

**1. Root cause / core challenge**

A token is a signed pass with an expiry time. Refreshing gets a new one. Each client's refresh time is its last refresh plus a **fixed** lifetime.

A fixed period keeps the timing the same. A client that refreshed at minute 07 refreshes at minute 07 next hour, and the hour after. Nothing adds randomness, so the crowd (herd) never spreads out.

Worse, the system's reactions push clients **into** the spike:

- A throttled client retries after a fixed delay and lands back in the same busy minute.
- A signed-out client signs in again at once and gets a new one-hour token that starts at the spike.
- Clients that refresh exactly at expiry, not before, cannot handle any delay without a failed request.

**Worked example:**

- Average refresh rate: 20,000,000 ÷ 3,600 s ≈ **5,600 a second**.
- Spike: 20 × average ≈ **111,000 a second**. That is 20 million clients squeezed into about 3 minutes.
- Spread refresh lifetimes evenly over a 30-minute range instead. In the first round, the same clients arrive at about 20 million ÷ 1,800 s ≈ 11,000 a second at worst. After a few rounds, it is close to the average of 5,600.

**How to prove it:** plot refreshes per second against the minute of the hour for a week. A herd shows a fixed spike that stays in place. Then check that most spike traffic comes from tokens issued in the last spike.

**2. Production architectural fix**

1. **Give random lifetimes when you issue tokens.** Choose each access token's lifetime from a range, for example 60 to 90 minutes. Microsoft Entra ID does this by default. Microsoft Learn says an access token's default lifetime is a random value between 60 and 90 minutes, 75 on average. Each refresh chooses a new value, so clients spread further each round.
2. **Refresh early, in the background.** Clients refresh at a random point in the second half of the lifetime, while the current token still works. MSAL.NET (Microsoft's sign-in library) uses the same idea with `refresh_in`. Entra sets it to about half the lifetime for long-lived tokens. The library refreshes in the background and keeps the saved token if the refresh fails.
3. **Never sign a user out because of throttling.** The token endpoint returns 429 with `Retry-After` (how long to wait). The client keeps using its valid token and retries with exponential backoff and full jitter (growing, random waits). Users see nothing.
4. **Break the current herd now.** In the next round, give refreshed tokens lifetimes spread from 30 to 90 minutes. One round spreads the herd out.
5. **Give cheap work its own space.** At the identity service, give refresh requests their own pool of workers, separate from interactive sign-in. Then a refresh spike cannot block sign-ins, and the reverse.
6. **Guardrail.** Alert when the hourly peak-to-average ratio of refreshes is over 3 (illustrative). Add a test of everyone starting at once to the outage recovery practice.

```csharp
// shape only - check the current docs
var lifetime = TimeSpan.FromMinutes(60 + Random.Shared.Next(0, 31));
var refreshAt = issuedAt + lifetime * (0.5 + Random.Shared.NextDouble() * 0.3);
```

**3. Key trade-offs**

| Lever | Gain | Cost |
|---|---|---|
| Random lifetime | The herd breaks up by itself | Average lifetime, and the time to cut off access, grow slightly |
| Early background refresh | Users do not notice throttling | More refreshes per hour for each client |
| Shorter lifetimes | Access can be cut off faster | More refresh load, and worse herds without jitter |

**Where this stops working:** jitter spreads load across the hour but cannot reduce the total. The identity service may not handle even the average refresh rate with spare room. Then you need longer lifetimes with revocation events (see Q405), or more capacity.

**Edge cases and exceptions:**

- **Clients waking for the same event.** The app may refresh when it comes to the foreground. A push sent to all users at 20:00 then creates a new herd, even with jitter. Refresh on opening only when the token is inside its refresh period.
- **Wrong device clocks.** A device clock several minutes fast refreshes "early", or thinks valid tokens have expired. Work out refresh times from the token's `iat` (issued-at time) and the server's `Date` header, not only the local clock.
- **Changing refresh tokens with several tabs.** Two browser tabs that refresh with the same changing refresh token can trigger reuse detection. Share one refresh per client, for example with a lock across tabs.

#### Follow-up question and quick answer

> **Follow-up:** Could you just make the token endpoint big enough for the spike?
>
> **Quick answer:** You could, with about 20 times the average capacity, idle for 57 minutes of every hour. Jitter costs one line of code and fixes it for good. Use the spare capacity budget for real recovery storms instead.

> 🔗 **Go deeper:** [Access tokens, ID tokens and refresh tokens](#sec-tokens/h-access-tokens-id-tokens-and-refresh-tokens) · [Q454. Salary-arrived pushes trigger a self-made login surge](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge)

### Q402. Card challenge flow adds 20 seconds to checkout

> **Scenario.** An electronics shop selling across Europe must use strong customer authentication for card payments. About 38% of payments go through a 3-D Secure check, which adds a median of 20 seconds and makes 11% give up, while the rest go through smoothly. The shop could ask for exemptions for low-risk payments. But its payments team will only if the fraud score comes back within 100 ms in checkout. How do you design a fast, checkable risk score and exemption decision that does not raise fraud?

> **The idea:** Extra card checks add time and lose buyers. A fast risk score can let safe payments skip them.

**Level:** Solution Architect · **Domain:** E-commerce

**In plain English:** European rules make shoppers prove who they are for many card payments, usually by approving in their banking app. For more than a third of payments, that adds 20 seconds, and one in nine of those shoppers gives up. The law lets low-risk payments skip this step. But the retailer must judge risk quickly and prove the judgement was sound.

**The everyday analogy:** a nightclub doorman asks some guests for a second ID and phones a friend to check. Regulars with last week's stamp walk straight in, and the doorman has only seconds for each guest. The comparison fails in one place. The club decides alone. Here, the exemption (permission to skip) goes through the payment company, and the bank that issued the card can still insist on the check.

#### Architectural answer

**1. Root cause / core challenge**

The cost of the extra step, from the scenario's numbers:

- 38% challenged × 11% abandonment (giving up) = **4.2% of all card payments lost** at the challenge.
- Say exemptions cut the challenge rate to 15% (illustrative). Losses fall to 15% × 11% ≈ 1.7%. That wins back about 2.5 percentage points of payment volume.

The rules set hard limits. PSD2 is the EU payments law. Its technical standards (Delegated Regulation 2018/389) include the **transaction risk analysis** exemption in Article 18.

The payment service provider applies it. Here that is usually the acquirer (the retailer's card payment bank), at the retailer's request. It may use the exemption only while its fraud rate for remote card payments stays under set rates:

- **0.13% for payments up to EUR 100**
- **0.06% up to EUR 250**
- **0.01% up to EUR 500**.

Article 19 calculates these over a rolling 90 days (check the current text and your acquirer's terms). Above EUR 500, this exemption does not apply. The issuer (the card's bank) can still refuse and require a challenge.

So the design problem has two parts. You need a risk score fast enough for checkout, and a control loop on the fraud rate that keeps the exemption legal. You can meet the 100 ms budget only if almost nothing is calculated when the shopper clicks pay.

**How to prove it:** make a funnel by amount band and risk band. Show the share exempted and the issuer soft-decline rate (refused but may retry with a check). Also show challenge abandonment and 90-day fraud rate, against the set rates.

**2. Production architectural fix**

1. **Score early, finish late.** Most inputs are known before the pay click: account age, device history, address match, basket contents, past disputes. When checkout opens, calculate an early score in the background. At the click, calculate only the changes: final amount, card token and counts of recent activity. Use a feature store (a fast store of prepared inputs) in memory. Aim for 30 ms at p99 for the model, with 100 ms as a hard deadline.
2. **Fail safe on timeout.** If the score misses the deadline, do not ask for an exemption. Send the payment through the normal 3-D Secure flow (the bank's check step). A slow scorer then costs sales, never fraud.
3. **Decide with clear bands.** Ask for an exemption only when the score is below a limit **and** the amount band is safe. A safe band has a fraud rate well under its set rate. Keep the limits in versioned settings, not in code.
4. **Make every decision auditable.** Write a record for each payment. Include model version, limit version, a fingerprint of the inputs, score, amount band and decision. Include the issuer result and any later chargeback (money taken back by the bank). Store it so records can only be added. Then any decision can be replayed and explained to an auditor or the acquirer.
5. **Run a control loop on the fraud rate.** Each day, calculate the 90-day fraud rate for each band.
   - At 70% of a band's set rate (illustrative), tighten its limit automatically.
   - At 90%, stop exemptions for that band and alert the payments team.

   The exemption turns itself off before it breaks the rules.
6. **Handle soft declines fast.** When the issuer says "authentication required", send the same payment straight into the challenge, without asking the shopper to type details again.
7. **Reduce challenges without exemptions too.** Send the full 3-D Secure 2 data set (device, account and delivery data). Then the issuer's own risk system can approve more payments with no challenge.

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
| Very relaxed limit | Fewer challenges, more sales | Fraud rate gets close to the set rate, and the exemption may be lost |
| Fail safe on timeout | Slowness never raises fraud | Fewer sales when the scorer is slow |
| Early scoring | Meets 100 ms | A feature store to run. The early score may be old if the basket changes. |
| Full 3-D Secure data | The issuer approves more without challenge | Needs review of data sharing and privacy |

**Where this stops working:** the shop's fraud may push the acquirer's total rate above 0.13%. Then this exemption is not available even for small payments, however fast the score is. Then the project is reducing fraud, not reducing delay.

**Edge cases and exceptions:**

- **The basket changes after early scoring.** A shopper swaps a cheap cable for a laptop at the last second. Check the amount band again at the click, and drop the early score if the band changes.
- **Who pays for fraud changes.** When the acquirer applies the exemption, fraud liability (who pays) usually moves away from the issuer under card network rules. Confirm with the acquirer and include it in your limit.
- **Model updates in the middle of a quarter.** A new model changes the fraud rate that the 90-day window will show weeks later. Run it silently alongside for two weeks, then roll out band by band. Watch early fraud signals, not only chargebacks.

#### Follow-up question and quick answer

> **Follow-up:** The issuer ignores your exemption request and challenges anyway in 30% of cases. Is the design failing?
>
> **Quick answer:** No, issuers have the final say, and refusal rates differ by issuer. Track the rate for each issuer and send the retry straight into the challenge. Share data with the issuers that refuse most; the extra sales come from those that accept.

> 🔗 **Go deeper:** [Q58. Fraud model overruns a 40 ms authorisation slice](#perf-m02/h-q58-fraud-model-overruns-a-40-ms-authorisation-slice)

### Q403. Nine banking brands share one identity tenant

> **Scenario.** A banking group is moving sign-in for its nine brands onto one customer identity platform. On salary day, 1.2 million customers sign in within an hour. That is four times the peak of the busiest single brand. The platform's documented request limits would be passed in the busiest minute. A failure would lock out every brand at once. How do you model peak sign-in demand across brands and plan for throttling and region failure? Is one shared tenant acceptable at all?

> **The idea:** Brands that share a platform also share its limits and failures. Add up their peaks together.

**Level:** Enterprise Architect · **Domain:** Finance and banking

**In plain English:** nine banks in one group want to share one sign-in system. On payday, everyone checks their balance in the same hour, and the shared system would hit its published speed limit. If it fails, customers of all nine banks are locked out together. The group must decide if sharing is worth that risk, and how to survive it.

**The everyday analogy:** a stadium with nine stands wants to replace nine ticket windows with one big gate. That is cheaper and simpler on a quiet day. But on big match day, every stand's crowd arrives in the same half-hour. If the gate jams, nobody gets in anywhere. The comparison fails in one place. Most fans here already have a season pass. So the real question is how many of them need the gate at all.

#### Architectural answer

**1. Root cause / core challenge**

Two things are true together:

- The banks' peaks **happen at the same time**. Salary day is the same day for all of them, so the peak of the total is close to the total of the peaks.
- The platform's limits are per tenant (one customer account on the platform).

Take Microsoft Entra External ID (sign-in service for customers) as the example. Microsoft Learn states **200 requests a second per external tenant** and **20 per IP**. A sign-in user flow uses 4 requests at the authorise endpoint plus 1 at the token endpoint, so about 5 per sign-in. One-time email passcodes add 2.

| Demand | Sign-ins a second | Requests a second |
|---|---|---|
| Hourly average: 1,200,000 ÷ 3,600 | 333 | about 1,670 |
| Busiest minute at 2× the average (illustrative) | 667 | about 3,330 |
| Tenant limit: 200 ÷ 5 | 40 | 200 |

On these published numbers, even the **hourly average is eight times the limit**. The busiest single bank (about 300,000 an hour, 83 a second) is over it on its own. So splitting into nine tenants does not fix it by itself.

Also, the default limit of 300,000 directory objects per tenant needs a support request to raise it, for a group with millions of customers.

So step one is to get the provider to confirm in writing what limit they will promise for your tenant. Do not design on a guess.

**2. Production architectural fix**

1. **Model demand properly.** Build a per-minute curve for each bank from the last 12 salary days. Add them together, because the peaks line up. Include silent token refreshes, which also use requests. Show the result as requests a second in the busiest minute. Then require 2× spare room above it.
2. **Move most salary-day sign-ins off the identity platform.** Most are "open the app, check the balance". At setup, tie a secret key to the device. Later, the app proves it holds that key and checks the customer's fingerprint or face. The bank's own sign-in service checks this and creates a session. Check with the compliance team that this meets strong customer authentication (the legal two-factor rule) for your flows. The customer identity platform then handles only setup, web sign-in and account recovery: a small share of the traffic.
3. **Control what is left.** Give web sign-in a waiting room. Treat HTTP 429 as "try again later with a random delay", never as a failed sign-in.
4. **Plan for the whole platform failing, not just one region.** You do not control a SaaS identity platform's failover between regions. So plan for it being completely unavailable. Existing sessions and tokens are checked locally and keep working. Balance viewing drops to read-only on existing sessions. New sign-ins queue. Practise this.
5. **Choose the tenant model by clear rules.**
   - **One shared tenant** is acceptable only if all these are true:
     - the promised limit covers the modelled peak with 2× spare room
     - existing sessions survive a platform outage
     - the boards of all nine banks accept that new sign-ins can fail for all of them at once.
   - Otherwise use **two or three cells** (separate tenants for groups of banks). Group the banks so each cell's peak is below half its limit. Single sign-on across banks becomes harder. But a cell failure locks out a third of customers, not all.
6. **Rules.** "Customer access to accounts" is an important business service. The group's operational resilience rules give it an impact tolerance (longest acceptable disruption). The shared platform is a concentration risk (too much depending on one supplier) under EU DORA, a resilience law, for the EU banks. The group CIO and CISO decide. The operational resilience forum approves the impact tolerance. Success means a high sign-in success rate on salary day, good p99 sign-in time, and a passed outage practice.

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
| One shared tenant | One set of settings, easy sign-on across banks | One failure locks out every bank, and the limit applies to all |
| Cells of banks | Smaller damage area, more total capacity | Settings are copied, sign-on across cells is harder, more licences to manage |
| App sessions tied to the device | Removes most peak traffic from the platform | The bank owns a sign-in service and must audit it |

**Where this stops working:** most salary-day traffic may be web sign-in by customers with no set-up device. Then reducing demand cannot close an eight-times gap. The platform choice is then wrong for this size. A platform whose capacity you can buy and test is the right answer.

**Edge cases and exceptions:**

- **Carrier-grade NAT** (mobile networks share one address among many users). The per-IP limit treats thousands of mobile customers as one client. Keep app sign-in on your own service (step 2). Ask the provider how per-IP limits treat shared addresses for web traffic.
- **Load tests on a shared SaaS.** Testing at full peak may break the provider's terms or set off its protection. Agree a test plan with the provider first. Or test the bank's side and the provider's promised rate separately.

#### Follow-up question and quick answer

> **Follow-up:** The provider offers to raise the limit for your tenant. Does that settle the shared-tenant question?
>
> **Quick answer:** It settles capacity, not how far a failure spreads. A settings error or incident in one tenant still locks out all nine banks. You still need sessions that survive an outage, and a board decision on shared failure.

> 🔗 **Go deeper:** [Q454. Salary-arrived pushes trigger a self-made login surge](#perf-m10/h-q454-salary-arrived-pushes-trigger-a-self-made-login-surge) · [Sessions and cookies vs stateless tokens](#sec-tokens/h-sessions-and-cookies-vs-stateless-tokens)

### Q404. Group claims grow tokens to 9 KB

> **Scenario.** A social media group's internal tokens carry every group, role and permission, and for staff and service accounts they have grown to 9 KB. Every internal call passes the token in a header. So tokens are 30% of traffic between services, some proxies reject the large headers, and reading tokens shows up in CPU profiles. How do you shrink tokens with limited audiences, token exchange or reference tokens swapped at the edge? What company standard stops them growing again?

> **The idea:** A token is sent with every request. Everything you put in it is paid for on every call.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every internal request carries an identity pass (a token) that lists everything the caller may do anywhere in the company. The pass has become so big that it is almost a third of all internal traffic. Some network devices refuse it, and every service wastes time reading it. Each service needs only a few lines of it.

**The everyday analogy:** a visitor takes a thick file of every permit they hold to every desk in a government building. Each clerk reads the whole file to find one page. A short slip from reception, made for that desk, would be enough. The comparison fails in one place. A clerk can phone reception to check a slip. A service that calls back on every request would bring back the delay you want to remove. So the slip must be able to prove itself.

#### Architectural answer

**1. Root cause / core challenge**

Tokens grew because claims (facts about the user in the token) were added for one reader and sent to all of them. The JWT format (a signed token in JSON) makes it worse. The JSON data is base64url-encoded, which makes it about 4/3 larger.

A 9 KB token carries about 6.7 KB of JSON. That is roughly 170 group GUIDs (long unique IDs) of about 39 bytes each, with quotes and commas.

Three costs follow, and you can prove each one:

- **Rejected requests.** nginx's default `large_client_header_buffers` is `4 8k`. A single header field larger than one 8 KB buffer gets **400 Bad Request**. A 9 KB `Authorization` header fails on any default nginx. That is exactly the "some proxies reject" sign.
- **Bytes that are never compressed.** HTTP/2 header compression (HPACK, RFC 7541) keeps a table of headers it has seen, 4,096 bytes by default. An entry bigger than the table cannot be stored; adding it empties the table instead. So a 9 KB token is sent in full on every request, even on a reused connection. It also pushes out other headers that would have been compressed.
- **CPU at every step.** Each step decodes and reads 9 KB of JSON and builds objects from it, before checking the signature. Multiply by every step of every request.

Microsoft Entra ID applies the same idea to its own tokens. Above **200 groups in a JWT**, it drops the `groups` claim. It adds a note (an overage indicator) telling the app to ask Microsoft Graph instead.

**How to prove it:** chart token sizes from gateway logs by identity type and audience (which service the token is for). Count 400 errors on proxies by header size. Compare the CPU profile of one service with a 9 KB token and a 1 KB token.

**2. Production architectural fix**

1. **Limit each token to one audience.** A token for service C carries only the claims on C's claims contract (the agreed list). These are user, tenant, a few app roles and the permissions (scopes) it accepts. Give app roles for each application instead of raw groups. In Entra, send roles, or only "groups assigned to the application" (`ApplicationGroup`). Microsoft Learn recommends this for large organisations.
2. **Swap tokens at boundaries.** At the edge, and at each trust boundary, swap the caller's token for a small one made for that service. Use OAuth 2.0 Token Exchange (RFC 8693). It also records the original caller in an `act` (actor) claim. Save swapped tokens per user and audience for their lifetime. Then a swap costs one call per session per audience, not per request.
3. **Reference tokens outside, small JWTs inside.** A reference token is a random ID with no data in it. Clients outside your trusted network hold these. The edge looks each one up once (with a short cache) and turns it into a small signed internal token. Both outside and inside traffic shrink, and only the edge knows the full list of permissions.
4. **Look up detailed permissions where they are used.** Services that need them fetch them from a permissions service by user, with a short cache. They do not receive them in every token.
5. **Raise proxy limits only for a short time.** Make header buffers bigger on the failing proxies during the change, with an end date.
6. **Set the company standard.**
   - Internal tokens: at most 2 KB (illustrative), measured at the gateway. Log larger tokens at once, and reject them after a set date.
   - A claims register: every claim has an owner, a purpose and a list of who receives it. Adding a claim for everyone needs security architecture approval.
   - Automated checks (CI) on token settings fail a change that adds an unregistered claim.
   - Success measures: token bytes as a share of traffic between services (east-west), p99 token size by identity type, and no rejections for large headers.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| One audience per token | Small tokens, only the rights needed | More token types, and clients ask for each audience |
| Token exchange | Small tokens without changing clients | The exchange service is on the main path and must always be up |
| Reference tokens at the edge | Smallest outside token, and instant cancel at the edge | Lookup cost and cache at the edge |
| Permission lookups | Tokens stay tiny | An extra call or cache for each service |

**Where this stops working:** most internal calls may be first calls from short-lived callers (batch jobs or functions that live for seconds). Then saved swapped tokens are rarely reused, and swapping costs as much as the bytes saved. Give these jobs their limited tokens when they start.

**Edge cases and exceptions:**

- **Tokens inside queued messages.** A message that carries a token to a later worker has the same size problem, and may outlive the token. Carry the user ID and a signed note instead, and let the worker sign in as itself.
- **Staff with hundreds of roles.** Administrators and support staff hit the size limit first. Give them extra rights only when a task needs them, not permanent claims in every token.
- **The overage note breaks simple code.** When a token switches to the note, a service that reads `groups` sees "no groups". It may refuse access, or worse, treat an empty list as "no limits". Test this case on purpose.

#### Follow-up question and quick answer

> **Follow-up:** Why not compress the token, or change to a binary format?
>
> **Quick answer:** Compression inside a signed token saves perhaps half the bytes, but still sends permissions nobody needs and still needs reading at every step. It is also not standard, so every proxy and library needs special code. Removing claims fixes size, extra rights and CPU together.

> 🔗 **Go deeper:** [JWT anatomy: header, payload, signature](#sec-tokens/h-jwt-anatomy-header-payload-signature) · [Template 4: the claims contract for a new API](#sec-tokens/h-template-4-the-claims-contract-for-a-new-api)

### Q405. Token introspection on 1.5 million calls a second

> **Scenario.** A social network gives out opaque access tokens (random strings with no data inside). Every API checks each one with the sign-in server's introspection (ask if valid) endpoint, about 1.5 million calls a second. The identity layer is now the company's largest cluster, and it adds 8 ms to every request. Security prefers opaque tokens because they can be cancelled at once. How do you compare this with signed tokens checked locally, short lifetimes and cancellation events? How much delay in cancelling will the business accept for the time saved?

> **The idea:** Asking the server about every token adds a call to every request. Signed tokens can be checked locally, but cancelling is harder.

**Level:** Enterprise Architect · **Domain:** Social networks

**In plain English:** every time the app calls an API, the API asks the identity service "is this pass still valid?". That happens one and a half million times a second and adds delay to everything. It has made the identity service the biggest system in the company. Security likes it because a pass can be cancelled at once. The question is how much "at once" is really worth.

**The everyday analogy:** a shopkeeper phones the bank before accepting every banknote, instead of checking the watermark and security mark at the till. The call catches a note reported stolen a minute ago, and the watermark cannot. The comparison fails in one place. A token can carry an expiry time, and a list of cancelled tokens can be sent to every till. So you get most of the phone call's protection without making the call.

#### Architectural answer

**1. Root cause / core challenge**

Introspection (RFC 7662, asking the identity server about each token) makes **every** request pay for something that matters on very few. The cost is built into the design:

- **Delay:** 8 ms on every request, on top of the API's own work.
- **Scale:** 1.5 million calls a second to one tier, sized for the peak of all API traffic together.
- **Dependency:** if introspection is slow or down, every API is slow or down. The product can be no more available than the identity tier.

Signed tokens (JWT, using the RFC 9068 format) can be checked inside each API. The API checks the signature with saved public keys, then the expiry, audience and issuer. That takes microseconds and no network call.

The price is revocation (cancelling): a signed token stays valid until it expires, unless you add a way to cancel it.

**Worked example (illustrative active-session count):**

| Design | Identity-tier load | Longest wait to cancel access |
|---|---|---|
| Introspection on every call | 1,500,000 a second | About 0 |
| Local checks, 10-minute tokens | 30 million sessions ÷ 600 s = **50,000 refreshes a second** | Up to 10 minutes |
| Local checks, 10-minute tokens, plus revocation events | 50,000 a second plus a small event stream | Time to spread events, seconds |

The identity tier's load falls about thirty times, and every API loses 8 ms. The block list is small. Say 100,000 sessions are cancelled an hour (illustrative). You only need to hold those cancelled in the last 10-minute token lifetime: about 17,000 entries, a few megabytes in memory.

**2. Production architectural fix**

1. **Group APIs by how slow cancelling may be.** This is the business decision the scenario asks for. So decide it for each use, not as one number:

| Tier | Examples | Accepted delay (illustrative) | How |
|---|---|---|---|
| A | Payments, account recovery, admin actions | None | Introspection, or an extra check per request |
| B | Posting, messaging, profile changes | Under 30 seconds | Local check plus revocation events |
| C | Feed reads, media, search | Up to token lifetime | Local check only |

2. **Issue signed tokens with short lifetimes** (5 to 15 minutes, with random variation so refreshes do not bunch up). Put a session ID claim (`sid`) on every token.
3. **Push cancellations out.** A session may be cancelled for sign-out, password change, account suspension or a hack. Publish its `sid` to an event stream. Each API gateway or service keeps a block list of cancelled sessions in memory until their tokens expire. It checks the list after the signature. Measure how fast events spread as an SLO (target). A test probe cancels a test session every minute and records when each region starts refusing it.
4. **Keep introspection only for tier A.** Its cost is worth it there, and it is a small share of the 1.5 million.
5. **Use a known example.** Microsoft Entra's continuous access evaluation (CAE) works the same way from the other side. Clients that support CAE get long-lived tokens (up to 28 hours). Resources reject them after important events, such as a disabled account or a password change. The event can take up to 15 minutes to arrive. So the industry accepts minutes for most events.
6. **Make a stolen token less useful.** Sender-constrained tokens (DPoP, RFC 9449) tie a token to a key that the client holds. A copied token cannot be used elsewhere.
7. **Rules.** The CISO and the head of product risk approve the tier table. The identity platform team owns the event stream and its speed target. Success means a smaller identity cluster, API p99 without the 8 ms, and measured cancel delay for each tier.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Introspection everywhere | Instant cancel | 8 ms per call, the largest cluster, and one outage hits all |
| Local checks only | Fast and independent | Cancelling waits for expiry |
| Local checks plus revocation events | Seconds of delay, microsecond checks | An event stream to run, and it must fail safely if events stop |
| Short lifetimes | Limited exposure | More refresh load and risk of bunching |

**Where this stops working:** if the event stream stops, gateways silently fall back to "valid until expiry". Treat event delay beyond the tier B limit as an incident. Switch tier B APIs to introspection until it recovers. If this happens often, the event platform is the problem, not the token design.

**Edge cases and exceptions:**

- **Changing signing keys.** Thousands of API instances that save public keys must get a new key before it is used. Publish new keys well before signing with them. When an API sees an unknown key ID, it reloads the keys, with a rate limit.
- **Tokens issued just before the event.** A token made milliseconds before a password change must also stop working. Cancel by session and issue time (`sid` plus "issued before T"), not by token ID alone.

#### Follow-up question and quick answer

> **Follow-up:** Could you just save introspection results for 30 seconds and keep opaque tokens (random IDs with no data)?
>
> **Quick answer:** Yes, and it is a good first step: it cuts calls a lot and accepts a 30-second delay, like tier B. But the identity tier stays on the request path for cache misses and cold starts, so its outages are still yours. Local checks remove that dependency completely.

> 🔗 **Go deeper:** [Opaque tokens and introspection](#sec-tokens/h-opaque-tokens-and-introspection) · [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [Q101. A shared token service takes down 300 applications](#perf-m02/h-q101-a-shared-token-service-takes-down-300-applications)

### Q406. Credential stuffing outnumbers real logins forty to one

> **Scenario.** A retail group's 20 brands share one customer login service. During sales, attackers trying stolen passwords (credential stuffing) make 40 times more sign-in attempts than real customers. They use up identity capacity and raise the per-login bill, while real customers wait or are asked to prove who they are again and again. How do you block automated attempts before password checks, and use risk-based checks that keep real sign-in fast? What group standard do you set for login capacity and defence?

> **The idea:** Every login attempt reaches an expensive password check. Filter automated ones before that step.

**Level:** Enterprise Architect · **Domain:** E-commerce

**In plain English:** criminals take usernames and passwords stolen from other websites and try them on the group's sign-in page, by machine, in huge numbers. This is called credential stuffing. On sale days they make forty attempts for every real customer. The sign-in system spends its effort and money checking stolen passwords. Real shoppers wait, or get puzzle after puzzle. The group needs to stop the machines early and let regular customers straight through.

**The everyday analogy:** at a wedding hall, uninvited people outnumber guests forty to one. Each one queues while the family slowly checks their name against the guest list, and real guests wait outside in the heat. A good host puts a quick check at the gate (no invitation card, no queue) and lets known family walk straight in. The comparison fails in one place. Here the uninvited can copy invitation cards perfectly and arrive from a million addresses. So no single filter is enough. You need several cheap ones in order.

#### Architectural answer

**1. Root cause / core challenge**

The costly check runs first. Every attempt, real or automated, reaches the slow, memory-heavy password check and the identity provider's paid sign-in check.

**Worked example (illustrative real peak):**

- Real sign-ins at peak: 1,000 a second. Attack attempts: 40 × 1,000 = **40,000 a second**, so 41,000 in total.
- At 100 ms of CPU per password check (illustrative), that is 4,100 cores. About **97.6% of them serve attackers**.
- Say you want password checks at most twice the real load. Then the filters in front must stop at least 39,000 of the 40,000 automated attempts a second, about 97.5%.

No single control stops 97.5% of an attack that comes from many places. The design is a **funnel of cheap filters, cheapest first**, with a fast lane for customers you already trust.

**How to prove it:** for each layer, count attempts in and attempts out. Also measure the share of password checks that fail. Credential stuffing has a very high failure rate and many unknown usernames.

**2. Production architectural fix**

1. **Edge filters (cheapest).** On Azure Front Door's WAF (web application firewall):
   - a speed limit per IP address (socket IP) on the sign-in page (generally available)
   - on Premium, speed limits grouped by JA4 TLS fingerprint (the shape of the client's connection setup) or AS number (the network owner). These catch attacks that change between many IP addresses (preview).
   - a JavaScript challenge (a silent browser test) on the browser sign-in page for suspect traffic.

   Two warnings from Microsoft Learn. Speed limit counts are kept **per edge location**, not for the whole world, so set limits from one edge's traffic. And the JavaScript challenge does not work on AJAX and API calls. So mobile apps need app attestation (proof of the real app) from the phone platform instead.
2. **Fast lane for trusted devices.** After a successful sign-in, give the device a signed, long-lived token. Attempts with a valid device token for the same account skip challenges and use reserved capacity. Real regular customers, most of the sale-day crowd, never see a puzzle.
3. **Cheap risk checks before the password check.**
   - Count attempts per username across IPs, and per IP across usernames.
   - Check for known proxy and hosting-company networks.
   - Unknown usernames still need a fake check that takes the same time, so attackers cannot learn which accounts exist. So send them to the challenge first, not straight to the hash.
4. **Challenge by risk.**
   - Low risk: go straight to the password check.
   - Medium: a hidden challenge, or proof-of-work (the browser must do some calculation).
   - High: an extra one-time passcode or passkey, or block.

   Measure how many real customers pass each level.
5. **Remove the target.** Promote passkeys (sign-in with a device key instead of a password). At sign-up and password change, check new passwords against lists of leaked passwords. A passkey cannot be stuffed.
6. **Split the capacity (bulkhead).** Give trusted devices a guaranteed share of password-check capacity (for example 60%, illustrative). Give unknown traffic a limited share. An attack then fills only the unknown pool.
7. **A group-wide standard.**
   - Capacity: sign-in sized for the real peak with spare room, plus a stated attack ratio (for example 50:1) stopped **before** the password check.
   - SLOs (targets): p99 for real sign-ins, challenge rate for trusted devices (under 1%, illustrative), and password checks per successful sign-in.
   - Unit cost: cost per successful sign-in, reported per brand, with the defence paid for centrally.
   - Brands cannot turn off the baseline; they adjust limits inside it. Security operations tunes during events. The group CISO and the digital platform lead own the standard.

**3. Key trade-offs**

| Control | Gain | Cost or risk |
|---|---|---|
| Edge speed limit per IP | Cheap, generally available | Weak when attackers change IPs, and hits shared addresses |
| Grouping by JA4 or AS number | Catches changing proxies | Preview. Common browser fingerprints are shared with real users. |
| Fast lane for trusted devices | Real regulars stay fast | A stolen device token skips challenges, so tie it to the account and change it regularly |
| Challenges | Stop scripts | Extra effort, and real users wrongly challenged may give up |

**Where this stops working:** attackers who use real browsers through home internet proxies pass edge filters and challenges at almost the same cost as people. Then only removing passwords (passkeys) and per-account signals stop them. So the passkey programme is the long-term defence, not an optional extra.

**Edge cases and exceptions:**

- **Company and mobile network NAT.** Thousands of real shoppers can share one address on sale day. Set per-IP limits from measured peaks per edge, and use challenges, not blocks. Then shared addresses are only slowed a little.
- **Successful stuffing is quiet.** An attacker with working details signs in once, normally. Alert when a sign-in from a new device is followed by a change of address or payment method, and require an extra check there.
- **One edge gets the whole rush.** One edge location may serve most of a country's sale traffic. A limit sized for an average edge then blocks real users there. Size from the busiest edge's normal peak.

#### Follow-up question and quick answer

> **Follow-up:** A brand's marketing team says challenges lose them sales and wants them off for the sale. What do you say?
>
> **Quick answer:** Show the funnel: trusted-device customers already skip challenges, and their challenge rate is a target you report. Turning the baseline off would send 40,000 attempts a second to the password check. Every real customer would be slower, which loses more sales than challenges do.

> 🔗 **Go deeper:** [Bot defence basics](#sd-resilience/h-bot-defence-basics) · [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) · [Q392. Scalper bots take 65 percent of on-sale capacity](#perf-m08/h-q392-scalper-bots-take-65-percent-of-on-sale-capacity)

> **Mini-challenge:** A ticket marketplace expects 180,000 real sign-ins between 10:00 and 10:03 on sale day. Its Argon2id password check costs 200 ms of CPU and runs on 48 cores. Last time, stolen-password attempts outnumbered real ones twenty to one. The platform team wants to halve the hash cost to 100 ms "just for the day". As the enterprise architect, what do you say, and what do you propose instead?

<details><summary>Answer</summary>

Say no, and show the maths:

- Real arrivals are 180,000 ÷ 180 s = 1,000 a second.
- Capacity today is 48 ÷ 0.2 = 240 a second.
- At the halved cost it is 48 ÷ 0.1 = 480.
- That is still under half the real load, before any attacker.
- Add 20,000 attack attempts a second, and even the halved hash would need 21,000 × 0.1 = 2,100 cores.

Also, existing password hashes store their own settings. Checking them costs the same until each password is hashed again. So the change weakens protection and gains almost nothing.

The thing to change is how many full password checks you run at 10:00 ([Q400](#perf-m08/h-q400-password-hashing-caps-sale-morning-logins)):

- **Filter cheaply first:** edge speed limits, attempt counting and challenges by risk, cheapest first ([Q406](#perf-m08/h-q406-credential-stuffing-outnumbers-real-logins-forty-to-one)).
- **Give trusted devices a fast lane** with their own share of capacity, and extend existing sessions.
- **Size a separate server pool** at 70% use: 1,000 × 0.2 ÷ 0.7 ≈ 286 cores.

Make it a group standard, paid for centrally, with passkeys as the long-term defence.

</details>

## Check your understanding

1. **A gateway deploy drops 40,000 connections in the same second. What fills up first, and why is it not the gateway?**

<details><summary>Answer</summary>

The sign-in and state services fill up first. Every client reconnects at once, with a full sign-in and a full state load. A service sized for 1,000 requests a second (illustrative) suddenly sees 40,000.

Its queues take minutes to empty. The fix is to drain, not drop. Send reconnect messages with random delays over 0 to 120 seconds.

That brings the rate down to about 333 a second. Resume tokens checked locally, and replaying only the changes, make each reconnect cheap ([Q362](#perf-m08/h-q362-every-gateway-deploy-triggers-a-reconnect-storm)).

</details>

2. **Nine banking brands share one Microsoft Entra External ID tenant. On salary day, which limit is hit first?**

<details><summary>Answer</summary>

The request rate per tenant. Microsoft Learn states 200 requests a second per external tenant (and 20 per IP). A sign-in user flow takes about 5 requests.

So the tenant can handle about 40 sign-ins a second, while the hourly average alone is 333. All nine brands share one salary day, so their peaks happen together. Even the busiest single brand is over the limit, so splitting tenants does not fix it by itself. First get the promised limit in writing ([Q403](#perf-m08/h-q403-nine-banking-brands-share-one-identity-tenant)).

</details>

3. **What happens if a catalogue import writes 4 million new keys, with no TTL, into an Azure Managed Redis cache with its default eviction policy?**

<details><summary>Answer</summary>

The default `volatile-lru` policy removes only keys that have a TTL (expiry time). So the import's keys can never be removed. The only victims are other merchants' well-behaved keys. In the scenario, misses rose from 6% to 39% of reads, 6.5 times as many, and database load rose with them. The fix:

- make imports delete old entries instead of writing new ones
- set a TTL on every key
- think about a policy based on how often keys are used
- give the largest tenants their own cache ([Q385](#perf-m08/h-q385-one-catalogue-import-empties-a-shared-tenant-cache)).

</details>

4. **What happens if a 9 KB bearer token reaches a proxy running nginx with default settings? And what does it cost on HTTP/2 where it is accepted?**

<details><summary>Answer</summary>

nginx's default `large_client_header_buffers` is `4 8k`. So a single header larger than 8 KB gets 400 Bad Request. Where it is accepted, HTTP/2's HPACK compression has a default table of 4,096 bytes.

An entry larger than the table cannot be stored, and adding it empties the table. So the token is sent in full on every request, and it pushes out headers that would have been compressed.

Cut the claims for each audience instead. Entra itself drops the `groups` claim above 200 groups ([Q404](#perf-m08/h-q404-group-claims-grow-tokens-to-9-kb)).

</details>

5. **Instant payments must finish within 10 seconds. They share one FIFO Service Bus queue with bulk payment files. Would you add workers or split the queues, and why?**

<details><summary>Answer</summary>

Split the queues. In the scenario, a file of 2 million payments cleared in about 20 minutes, roughly 1,670 payments a second. An instant payment queued behind it waited the full 20 minutes.

Twice the workers only halves that to 10 minutes, still 60 times the deadline. The problem is order, not capacity. Service Bus does not reorder a queue by priority.

So use separate queues with separate workers. Protect the connections to the payment scheme too ([Q386](#perf-m08/h-q386-bulk-payment-file-delays-all-instant-payments)).

</details>

6. **For 1.5 million API calls a second, would you ask the identity server about every token, or check short-lived signed tokens locally?**

<details><summary>Answer</summary>

Check locally for most APIs, and choose by tier. With 30 million sessions and 10-minute tokens, the identity tier handles 30,000,000 ÷ 600 = 50,000 refreshes a second instead of 1.5 million introspections. That is about thirty times less load, and every API also saves 8 ms.

Revocation events, keyed by session ID, bring the cancel delay down to seconds for posting and messaging. Keep introspection only for payments, account recovery and admin actions ([Q405](#perf-m08/h-q405-token-introspection-on-1-5-million-calls-a-second)).

</details>

7. **A feed request makes 12 calls one after another, and each needs a central policy decision whose p99 is 6 ms. If the decisions are independent, what share of feed requests meets at least one slow decision? What is the worst case?**

<details><summary>Answer</summary>

The chance that all 12 decisions are fast is 0.99¹², about 0.886. So 1 − 0.886, about **11.4%** of feed requests meet at least one p99-slow decision. With nine calls it was about 8.6%.

The worst case is 12 × 6 = **72 ms**. It becomes the common case when the policy service itself is busy, because every call is slow together. The fix is local policy agents loaded with signed bundles ([Q398](#perf-m08/h-q398-central-policy-engine-on-every-internal-call)).

</details>

8. **A viral community's posts cost 9 RU per write and are 4 KB on average. With a plain `/communityId` key in Cosmos DB, what is its write limit, and how many posts fill its logical partition?**

<details><summary>Answer</summary>

One logical partition lives on one physical partition, which gives about 10,000 RU/s. So 10,000 ÷ 9 is about **1,110 writes a second**, however many RU/s you buy for the container. Storage stops at 20 GB: 20,000,000 KB ÷ 4 KB = **5 million posts**.

The fix is a new container with a multi-level key, `/communityId`, `/threadId`, `/id`. Its first levels can then go over both limits. Also keep a prepared "latest posts" document for the feed ([Q387](#perf-m08/h-q387-viral-community-outgrows-its-cosmos-db-partition)).

</details>

> **Module 8 is complete.** The answers continue in [Module 9 answers](#perf-m09).

## Summary

- Long-lived connections need planned heartbeats, draining and reconnect limits.
- Send only what someone needs: the latest price, the changed conversation, the visible status.
- In shared platforms, give each tenant hard limits and measure each one.
- Count what security checks cost on the busy path, and keep the protection equal.
- Plan sign-in peaks and token expiry so clients don't arrive together.

## Next steps

- [Module 9 · Tricky and counter-intuitive questions](#perf-m09)
- [Module 7 · Performance fundamentals](#perf-m07)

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
