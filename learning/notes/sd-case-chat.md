---
title: Case study 4 · Chat and presence
track: System Design
date: 2026-12-01
summary: Design PulseStream's direct messages and creator group chats for 100 million daily users, covering WebSocket gateways, per-conversation ordering, delivery and read receipts, offline sync, presence, typing indicators, media, storage tiering, end-to-end encryption trade-offs and the Azure blueprint.
---

## In short

Chat looks simple: a box, a send button, a bubble. Underneath, it's one of the hardest products in system design: **millions of long-lived connections**, messages that must arrive **once, in order, on every device**, receipts that move in real time, presence for friends who come and go every second, and history that never gets lost. This case study designs PulseStream's DMs and creator chats at 100M DAU: a fleet of **WebSocket gateways** with a connection registry, **per-conversation sequence numbers** assigned atomically, **client message IDs** for idempotency, **per-device cursors** for offline sync, cheap **presence** that survives a gateway crash, and a clear choice between Azure Web PubSub and self-managed gateways.

## The story

21:40 on a Tuesday, on a crowded local train out of Pune. Kunal types "Yes, I'll take it" to a seller and presses send as the train dives into a cutting. The bubble shows a clock, then a red "!". He taps retry. Twice. The next morning three identical parcels sit on his doorstep, and a refund dispute sits in Ira's inbox with the subject line "Your chat sold me three sneakers".

Year 5. PulseStream launched DMs as a "small feature" in year 2. Sid Nair built it in a sprint: messages were HTTP POSTs into SQL, and the app polled every 3 seconds for new ones. It worked for 50,000 people. Now 40 million people use chat every day, and creators want group chats with their fans.

The last month was rough:

- **Polling melted the API.** 10 million open apps × one poll every 3 seconds = **3.3 million requests per second**, nearly all of them returning "nothing new".
- **Messages arrived out of order.** Kunal in Pune sent "Can you ship to Pune?" and then "Never mind, I'll collect it." The seller saw them in reverse order and replied "Sure, shipping today!" The two messages had hit different servers whose clocks disagreed by 400 ms, and the app sorted by server timestamp.
- **Duplicates.** On a flaky train connection, Kunal's app retried a send that had actually succeeded. The seller got "Yes, I'll take it" **three times** and shipped three units.
- **"Online" lied.** A gateway node crashed. For 10 minutes, 80,000 users showed as online who weren't, then all of them flipped offline and back online at once when they reconnected, sending a **presence storm** of 160,000 status changes to their friends.

Ira Deshpande, the CTO, gives you the brief:

"Chat is now how creators sell. Ishaan wants creator group chats live before the next Drop season. I want a chat system we can trust: in order, no duplicates, works offline, and doesn't fall over when a server dies. Gauri will help with the connection layer."

Gauri Patil, the network and edge engineer, is already sketching load balancers on the whiteboard.

> **Aha!** The first lesson of chat: **polling is the wrong shape**. Chat is a server-to-client push problem. The second lesson: **time is not an order**. Order comes from a sequence the server assigns, not from clocks ([Chapter 9](#sd-coordination)).

## Step 1 · Requirements

### Functional requirements

1. **1:1 direct messages** between users (including buyer–seller chats from a Drop).
2. **Small group chats** (up to 256 members), e.g. friends planning a purchase.
3. **Creator channels**: large one-to-many chats where a creator and moderators post, and up to \~100,000 fans can reply in a slower, moderated stream.
4. Text, emoji reactions, images and short videos, links with previews.
5. **Sent, delivered and read receipts** for 1:1 and small groups.
6. **Presence**: online now, or "last seen 5 minutes ago", visible only to people allowed to see it.
7. **Typing indicators** in 1:1 and small groups.
8. **Multi-device**: phone, tablet and web stay in sync; history loads on a new device.
9. **Offline delivery**: messages sent while you're offline arrive when you reconnect, plus a push notification.
10. Search your own chat history (basic).
11. Block, report, message requests from strangers, and spam controls.

**In plain English:** requirements are promises. Each line above quietly decides a piece of the design, so write them down before drawing a single box.

**The everyday analogy:** a wedding planner asks for the guest count, the menu and the venue size before booking anything. A dinner for eight and a reception for 800 are different events, even if both are "a meal". Small groups and creator channels are the same trap.

**Worked example: what three requirements force.**

| Requirement | What it forces in the design |
|---|---|
| Multi-device (8) | Per-**device** cursors, not per-user; every send also syncs to the sender's other devices |
| Groups up to 256 (2) | Write fan-out is affordable; past that you need a second model |
| Offline delivery (9) | Storage, not the socket, is the source of truth |

> **Boundary check:** nothing here promises delivery **to a phone that's switched off**, or that a recipient **reads** a message. "Delivered" is a device acknowledgement, never a human one.

**Edge cases and exceptions:**

- **Someone is removed from a group.** Their devices keep the history they already synced; the server stops sending new messages. Say so in the product, not just the code.
- **A blocked user is in the same group.** Blocking usually applies to 1:1 messages; in a group, hide their messages for the blocker, but don't promise they can't see yours.

### Non-functional requirements

| Requirement | Target |
|---|---|
| Message delivery latency (both online) | p99 under 300 ms in-region, under 600 ms cross-region |
| Ordering | Total order **within a conversation**; no global order needed |
| Delivery guarantee | At-least-once on the wire, **exactly-once as seen by the user** (dedup by client message ID) |
| Durability | A message acknowledged as "sent" is never lost |
| Availability | 99.99% for sending; presence and typing may degrade first |
| Concurrent connections | \~10 million at peak, \~100 million at 10× |
| History | Kept indefinitely for 1:1 and groups (user can delete); creator channels per policy |

**The everyday analogy:** "exactly-once as seen by the user" is a deli counter ticket. If you accidentally pull two tickets, the server still calls your number once, because it recognises you. The machine (the network) may duplicate; the counter (the service) deduplicates.

**Worked example: spending the 300 ms budget** (illustrative):

| Hop | Budget |
|---|---|
| Sender's phone to gateway | \~60 ms on mobile |
| Gateway to Message service, dedup, sequence, Cosmos DB write | \~30 ms |
| Delivery router, registry lookup, Redis pub/sub | \~10 ms |
| Recipient's gateway to recipient's phone | \~60–150 ms on mobile |

The mobile hops eat most of it. The server side has about 50 ms, which is why heartbeats and receipts must never share the send path's database.

> **Boundary check:** 99.99% for sending allows about 4.3 minutes of failure in a 30-day month. That's only achievable because presence and typing are allowed to degrade **first**: shed them, and keep sends flowing.

### Out of scope

- Voice and video calls (a different real-time media stack).
- The ranking of chat suggestions or "people you may know".
- Payments inside chat (the Drop checkout is [Case study 2](#sd-case-flash-sale)).

## Step 2 · Back-of-the-envelope

Assumptions first, then maths. Method in [Numbers every engineer should know](#sd-numbers).

**The everyday analogy:** a caterer counting for a wedding. Plates are obvious; it's the cups, the napkins and the trips to the bin that overflow. In chat, messages are the plates. Connections, heartbeats and receipts are the napkins.

### Users and connections

- 100M DAU; **40% use chat** daily = **40M chat DAU**.
- Peak concurrency: about **25%** of chat DAU are connected at the busiest hour = **10M concurrent WebSocket connections**.
- Each user has on average **1.5 connected devices** when online, so device connections ≈ **15M** at peak. We'll plan for 15M.

> **Boundary check:** the dangerous number is the **connection rate**, not the connection count. If one region blips and 5 million devices reconnect within 60 seconds, that's about **83,000 new connections a second**, each with a TLS handshake, a token check and a catch-up sync. Size the gateways and the auth path for that, not for the steady state.

### Messages

- Each chat user sends about **40 messages a day**.
- Messages per day = 40M × 40 = **1.6 billion**.
- Average send rate = 1,600,000,000 ÷ 86,400 ≈ **18,500 messages per second**.
- Peak ≈ 3× = **55,000 messages per second**.
- **Edge case: New Year's Eve.** A 3× peak factor is an assumption. At midnight, message rates can spike far higher for a few minutes. Plan a shed order (typing, then presence, then receipts) for the moments the assumption breaks.
- **Deliveries** (fan-out to recipients' devices): 1:1 messages go to \~2 devices for the recipient plus the sender's other devices for sync. Groups multiply. Assume an average of **4 deliveries per message** → **220,000 deliveries per second** at peak.

### Receipts, presence and typing (the hidden load)

- Every delivered message in 1:1 and small groups produces a **delivered** receipt and later a **read** receipt. That's \~2 extra small events per delivery: another **\~400,000 events per second** at peak if done naively. We'll batch receipts ("read up to sequence 182") to cut this by 10× or more.
- **Heartbeats:** if 15M device connections each ping every 30 seconds, that's 15,000,000 ÷ 30 = **500,000 pings per second**. Those must stay **on the gateway** and never touch a database.
- **Typing indicators:** ephemeral, throttled to one event per 3 seconds per typer, never stored.

### Storage

- Average text message with metadata ≈ **200 bytes** (stored, before indexes).
- Per day: 1.6B × 200 B = **320 GB a day**.
- Per year ≈ 320 GB × 365 ≈ **117 TB**; five years ≈ **584 TB**, before replicas and indexes.
- Keep the **last 90 days hot** in Cosmos DB ≈ 320 GB × 90 ≈ **29 TB** (plus indexes); older history is moved to compressed Blob Storage and fetched on demand.
- **Media:** 5% of messages carry an image or short video, averaging 300 KB after compression: 80M × 300 KB = **24 TB a day** into Blob Storage, served through the CDN with lifecycle tiering. Media dominates storage cost, not text.
- **Edge case: forwarded media.** A viral meme forwarded a million times needn't be stored a million times. Deduplicate by content hash when the server can see the bytes (not with E2EE, where each copy is encrypted differently).

### Gateways

- If one gateway instance comfortably holds **50,000 connections** (a planning number that leaves headroom for bursts and reconnect storms; measure your own), 15M connections ÷ 50,000 = **300 gateway instances** at peak, spread across regions and availability zones.
- Memory per connection (buffers, TLS state, user context) of \~20–50 KB → 50,000 × 50 KB = **2.5 GB** per instance just for connections.

### Bandwidth

- 220,000 deliveries per second × \~1 KB per frame (JSON envelope, compressed) ≈ **220 MB/s ≈ 1.8 Gbps** of outbound chat traffic at peak, excluding media (which goes through the CDN).

| Quantity | Estimate |
|---|---|
| Concurrent device connections | \~15M at peak |
| Messages | 18.5k/s average, 55k/s peak |
| Deliveries | \~220k/s peak |
| Heartbeats | \~500k/s (kept on gateways) |
| Text storage | \~320 GB/day, \~29 TB hot (90 days) |
| Media | \~24 TB/day (Blob + CDN) |
| Gateway instances | \~300 at peak |

> **Aha!** The message rate (55k/s) is not the scary number. The scary numbers are **connections** (15M) and **heartbeats** (500k/s). Chat systems are connection systems first and message systems second.

> **Mini-challenge:** Ishaan wants the heartbeat every 10 seconds instead of 30, "so presence is snappier". What happens to the numbers, and what would you offer instead?

<details><summary>Answer</summary>

Heartbeats triple to 15,000,000 ÷ 10 = **1.5 million a second**, and every phone's radio wakes three times as often, draining batteries. Presence doesn't need it: node liveness and the grace period (Deep dive 6) already flip a crashed gateway's users within 30 seconds. Offer a shorter grace period instead, which costs nothing.

</details>

## Step 3 · API design

Chat uses **two interfaces**: a WebSocket for real-time traffic, and plain HTTPS for history, setup and media.

**The everyday analogy:** a phone line you keep open with a friend for small, quick remarks, and the post for parcels and old letters. You wouldn't read your friend a 300-page book down the phone, and you wouldn't post "lol".

### WebSocket (real-time)

```text
wss://chat.pulsestream.app/v1/connect?deviceId=d_42
Authorization: Bearer <access token>
  (validated once at connect, refreshed in-band)

Client -> server frames
  { "t": "send", "clientMsgId": "c_7f3a...",
    "conv": "dm_kunal_seller", "body": {...} }
  { "t": "ack", "conv": "dm_kunal_seller",
    "deliveredUpTo": 182 }        // delivered receipt
  { "t": "read", "conv": "dm_kunal_seller",
    "readUpTo": 182 }             // read receipt
  { "t": "typing", "conv": "dm_kunal_seller",
    "state": "start" }
  { "t": "ping" }

Server -> client frames
  { "t": "sent", "clientMsgId": "c_7f3a...",
    "conv": "...", "seq": 183,
    "ts": "..." }                 // server accepted
  { "t": "msg", "conv": "...", "seq": 184,
    "from": "u_seller", "body": {...}, "ts": "..." }
  { "t": "receipt", "conv": "...", "user": "u_seller",
    "deliveredUpTo": 183, "readUpTo": 183 }
  { "t": "typing", "conv": "...", "user": "u_seller",
    "state": "start" }
  { "t": "presence", "user": "u_friend",
    "status": "online" | "away" | "offline",
    "lastSeen": "..." }
  { "t": "pong" }
```

### HTTPS (history, setup, media)

```http
GET  /v1/conversations?cursor=…                       → list with last message, unread count
POST /v1/conversations                                 { type: "group", members: [...], name }
GET  /v1/conversations/{conv}/messages?beforeSeq=…&limit=50     → older history
GET  /v1/conversations/{conv}/messages?afterSeq=…&limit=200     → catch-up sync
POST /v1/media/upload-url                              { conv, contentType, size } → { blobUrl, sasUrl, mediaId }
POST /v1/conversations/{conv}/members                  (group admin)
POST /v1/blocks/{userId} ; POST /v1/reports            { conv, seq, reason }
```

Design notes:
- **`clientMsgId`** is generated by the client (a ULID, see [Chapter 9](#sd-coordination)) before the first send attempt and reused on every retry. It's the idempotency key.
- **`seq`** is assigned by the server, per conversation, strictly increasing. Clients **sort by `seq`**, never by timestamp.
- Receipts are **cumulative** ("read up to 183"), so one frame covers many messages.
- Catch-up sync uses `afterSeq`, the same cursor idea as the feed ([Case study 3](#sd-case-news-feed)).

> **Boundary check:** the token is validated **once**, at connect. A user banned at 14:00 stays connected until the token is refreshed or the socket closes. Keep a server-side "kill this user's connections" command that every gateway listens for.

**Edge cases and exceptions:**

- **A client reuses someone else's `clientMsgId`** in the same conversation. If the dedup key is only `clientMsgId`, the server answers "already stored" and silently drops the attacker's message, or worse, leaks the victim's `seq`. Scope the key by sender: `{senderId}:{clientMsgId}`.
- **Frames are ordered on one socket, not across reconnects.** A `sent` frame lost in a reconnect is recovered by resending the same `clientMsgId`, never by guessing.
- **A huge `body`** (a 2 MB pasted text) blocks the socket for everyone behind it. Cap the frame size and send long content as media.

> **Mini-challenge:** spot the bug. A new web client generates `clientMsgId` inside its retry loop, "so each attempt is traceable".

<details><summary>Answer</summary>

Every retry now carries a **new** idempotency key, so the server can't tell a retry from a new message. That's exactly the triple "Yes, I'll take it". Generate the ID once, before the first attempt, and store it with the pending bubble.

</details>

## Step 4 · Data model

**The everyday analogy:** a filing cabinet with one drawer per conversation and one folder per month in each drawer. Reading the latest page means opening one drawer and the front folder, never searching the whole cabinet.

| Store | Data | Partition / key | Notes |
|---|---|---|---|
| Cosmos DB `messages` | Message documents: `conv`, `seq`, `from`, `clientMsgId`, `body` or `mediaId`, `ts`, `deleted` | Hierarchical: `/conv` then `/bucket` (month) | All messages of a conversation in order; buckets stop a busy channel's partition from exceeding the logical partition size limit (check current limits). TTL moves old buckets out. |
| Cosmos DB `messages` (counter doc) | One small `type: "counter"` document per conversation and bucket, holding `lastSeq` | Same keys as the messages, `/conv` then `/bucket` | Lives beside the messages so one transactional batch can write the message and bump `lastSeq` together (Deep dive 2). The first message of a new month seeds the new bucket's counter from the old one. |
| Cosmos DB `conversations` | Conversation doc: type, members (small groups), settings | `/conv` | Read on open and on membership changes; not on the send path |
| Cosmos DB `inbox` | Per-user conversation list: last message preview, `lastSeq`, unread hint, muted, pinned | `/userId` | One partition read draws the chat list |
| Cosmos DB `cursors` | Per-device read and delivered cursors per conversation | `/userId` | Drives sync and receipts |
| Cosmos DB `members` | Large channel membership (creator channels) | `/conv` + `/bucket` | Hundreds of thousands of members, bucketed |
| Azure Managed Redis `conn:{userId}` | Set of `{gatewayNodeId}:{connectionId}` for the user's live devices | By key, TTL | The connection registry (Deep dive 1) |
| Azure Managed Redis `node:{gatewayNodeId}` | Gateway liveness key | By key, short TTL | Presence correctness after a crash (Deep dive 6) |
| Azure Managed Redis `presence:{userId}` | Status and last-seen | By key, TTL | Presence (Deep dive 6) |
| Blob Storage | Media files, cold message archives (compressed, per conversation per month) | Container per tier | Lifecycle to cool/cold/archive tiers |

> **Watch out!** Don't put "all messages of all chats" in one container partitioned by `messageId`. Every conversation read would become a cross-partition query. **Partition by the thing you read together**: the conversation. Then add time buckets so no single conversation partition grows without bound ([Chapter 4](#sd-replication-sharding)).

**Worked example: how big does one bucket get?** A busy group of 256 sends an illustrative 5,000 messages a day: 5,000 × 200 B × 30 ≈ **30 MB a month**. Anushka's creator channel at 2 million replies a month: about **400 MB**. Both are far below the 20 GB logical partition cap documented in [Databases · Cosmos DB partitioning — Logical partitions](#db-cosmos-partitioning/h-logical-partitions) (check the current docs). Buckets are there for the channel that runs for years, and to keep the hot month small.

> **Boundary check:** hierarchical keys make "all months of this conversation" a query across several partitions. That's fine for rare deep scrolls, and wrong for anything on the hot path. The hot path reads one bucket.

**Edge cases and exceptions:**

- **Inbox write amplification.** Every message in a 256-member group updates up to 256 `inbox` documents. That's the hidden cost of small-group write fan-out; channels skip it.
- **Cursor sprawl.** 300 conversations × 3 devices is 900 cursors per user. Store them per user per device in one document, not one document each.

Here's how the Cosmos DB containers relate:

```mermaid
erDiagram
  CONVERSATION ||--o{ MESSAGE : "holds, ordered by seq"
  CONVERSATION ||--o{ MEMBER : "lists, for creator channels"
  USER ||--o{ INBOX_ENTRY : "sees in the chat list"
  CONVERSATION ||--o{ INBOX_ENTRY : "appears as"
  USER ||--o{ DEVICE : "connects from"
  DEVICE ||--o{ CURSOR : "keeps one per conversation"
  CONVERSATION ||--o{ CURSOR : "is tracked by"
  CONVERSATION {
    string conv PK "partition key"
    string type "dm, group or channel"
    long lastSeq "the sequence counter"
  }
  MESSAGE {
    string conv "partition key, then month bucket"
    long seq "order inside the conversation"
    string clientMsgId "idempotency key"
    string mediaId
    bool deleted
  }
  INBOX_ENTRY {
    string userId "partition key"
    string conv
    long lastSeq
    bool muted
  }
  CURSOR {
    string userId "partition key"
    string deviceId
    string conv
    long deliveredUpTo
    long readUpTo
  }
```

## Step 5 · High-level design

```mermaid
flowchart TB
  subgraph Clients
    DEV["Phones, tablets, web"]
  end
  subgraph Edge
    GLB["Global routing<br/>nearest region"]
    LB["L4 load balancer<br/>per region"]
  end
  subgraph Realtime["Real-time tier"]
    GW["WebSocket gateways<br/>~300 instances"]
    REG[("Connection registry<br/>and presence<br/>Azure Managed Redis")]
  end
  subgraph Core["Chat services"]
    MSG["Message service<br/>seq, dedup, persist"]
    FAN["Delivery router<br/>fan-out to devices"]
    PUSH["Offline push<br/>Notification Hubs"]
  end
  subgraph Storage
    COS[("Cosmos DB<br/>messages, inbox, cursors")]
    BLOB[("Blob Storage<br/>media and archive")]
  end
  DEV --> GLB --> LB --> GW
  GW --> MSG --> COS
  MSG --> FAN
  FAN --> REG
  FAN -.->|"to the right gateway"| GW
  FAN -.->|"no live device"| PUSH
  DEV -.->|"SAS upload"| BLOB
```

**The everyday analogy:** a telephone exchange with a records office. The gateways are switchboard operators holding open lines. The Message service is the records office that stamps each letter with the next number and files it. The Delivery router is the runner who knows which operator holds which line.

**The send path, end to end:**
1. Kunal's phone sends `{ t: "send", clientMsgId, conv, body }` over its WebSocket to the gateway it's connected to.
2. The gateway authenticates the frame against the connection's user, applies **per-sender rate limits**, and forwards it to the **Message service**.
3. The Message service checks Kunal is a member of the conversation, deduplicates by `clientMsgId`, assigns the next `seq` atomically, persists the message, and returns `{ seq }`.
4. The gateway sends `{ t: "sent", clientMsgId, seq }` back to Kunal's phone. The single tick appears.
5. The **Delivery router** looks up the recipients' live connections in the registry and sends `{ t: "msg", … }` to each gateway that holds one. Each gateway writes the frame to the device's socket.
6. Recipients' apps reply `{ t: "ack", deliveredUpTo }`. Receipts are batched back to the sender (double tick).
7. If a recipient has **no live device**, the router asks the push service to send a notification. When the device reconnects, it syncs with `afterSeq`.

**Worked example: one send, on the clock** (illustrative): Kunal sends at 0 ms; the gateway receives it at 60 ms; the Message service stores seq 183 at 90 ms; the single tick appears on Kunal's phone at about 150 ms; the seller's phone shows the message at about 220 ms and acks; the double tick reaches Kunal a second or two later, because receipts are coalesced.

> **Boundary check:** the single tick means **stored**, not delivered. Everything after step 3 may fail and be repaired by sync. Everything up to step 3 must succeed or be retried with the same `clientMsgId`.

> **Mini-challenge:** step 3 succeeds (seq 183 is stored), then Kunal's gateway crashes before step 4. What does Kunal see, and what happens next?

<details><summary>Answer</summary>

A clock on the bubble. His app reconnects to another gateway and resends the **same** `clientMsgId`. The Message service finds the message already stored and returns seq 183. One message, one tick, no duplicate. The seller may already have it, because delivery doesn't wait for the `sent` frame.

</details>

## Step 6 · Deep dives

### Deep dive 1 · Connection management at 15 million sockets

A WebSocket is a phone call that stays open. HTTP is a letter: send, reply, done. Chat needs the phone call, so the server can speak first ([Chapter 1](#sd-networking) compares WebSockets, SSE and long polling).
Where the analogy breaks: a dropped phone call is obvious to both people. A dropped WebSocket can look open to the server for minutes, which is why heartbeats exist.

**What a gateway does, in plain English:**
1. Terminates the WebSocket (after TLS at the load balancer or on the gateway).
2. Validates the access token once at connect, then keeps the user ID on the connection object.
3. Registers the connection: `SADD conn:{userId} {nodeId}:{connId}` with an expiry refreshed periodically.
4. Answers heartbeats **locally** (no database work).
5. Forwards client frames (`send`, `ack`, `read`, `typing`) to the right services.
6. Receives frames for its connections from the Delivery router and writes them to sockets.
7. On disconnect, removes the registry entry and reports presence (debounced, Deep dive 6).

**Routing a message to the right gateway.** The Delivery router knows Kunal has two devices: `gw-17:c_88` and `gw-203:c_12`. How does it reach gateway 17?

| Option | How | Pros | Cons |
|---|---|---|---|
| **Pub/sub channel per gateway** | Router publishes to Redis channel `gw:17`; each gateway subscribes to its own channel | Simple, fast, no direct addressing | Redis pub/sub is fire-and-forget: if the gateway is restarting, the frame is lost (sync repairs it) |
| Direct gRPC to the gateway | Registry stores gateway IP; router calls it | Lowest latency, backpressure visible | Service discovery for 300 changing instances; connection fan-in |
| Message broker topic per gateway | Service Bus or Event Hubs partition per gateway | Durable | Adds latency; durability is redundant because the message is already persisted |

PulseStream uses **Redis pub/sub per gateway** for live delivery. Losing a live frame is fine, because the message is already durable in Cosmos DB and the device catches up with `afterSeq` on its next sync or reconnect. Live delivery is an **optimisation**; storage is the **truth**.

> **Aha!** This is the single most important idea in chat design: **persist first, then push**. Push can be lossy because sync is exact. If you instead treat the socket as the only delivery path, every dropped connection becomes a lost message.

**Heartbeats and dead connections:**
- Mobile networks silently drop connections (a phone enters a lift). TCP may not notice for minutes.
- The client sends `ping` every 30 seconds (with jitter); the gateway replies `pong`. If the gateway hears nothing for 75 seconds, it closes the connection and cleans up.
- Use WebSocket-level ping frames or app-level frames; app-level frames are easier to observe and work through every proxy.

**Load balancing long-lived connections** ([Chapter 2](#sd-load-balancing)):
- Use an **L4 load balancer** (Azure Load Balancer) or an L7 one that supports WebSockets with long idle timeouts (Application Gateway; check current timeout settings).
- Balancing is decided **at connect time** and lasts for hours. Round robin at connect is fine, but **new** gateways get no traffic until people reconnect. Use **least connections**, and when you scale out, deliberately migrate a small percentage of connections (ask clients to reconnect) to rebalance.

**Deploys and drains (the reconnect storm):**
1. Mark a gateway as draining; the load balancer stops sending new connections.
2. Send `{ t: "reconnect", after: random(0–60 s) }` to its clients.
3. Clients reconnect to other gateways at **jittered** times, not all at once.
4. After a timeout, close the remaining connections.

> **Watch out!** If 50,000 clients all reconnect in the same second, each doing token validation and a catch-up sync, you've created a self-inflicted DDoS. **Jittered reconnect backoff** in the client (with exponential backoff on repeated failures) is not optional. See [Chapter 8](#sd-resilience).

**Worked example: Kunal's train enters a tunnel.** His phone loses signal at 21:40:00. The socket on `gw-17` still looks open. At 21:40:20 the seller replies; the router publishes to `gw:17`, which writes to a dead socket. At 21:41:15, 75 seconds after the last ping, `gw-17` closes the connection and cleans up the registry. At 21:41:30 the train leaves the tunnel, the app reconnects to `gw-88`, sends cursor 182, and fetches seq 183. The live frame was lost; the message wasn't.

> **Boundary check:** least connections balances only **at connect time**. Draining relies on clients obeying the reconnect hint; an old app version that ignores it stays until the hard close. Keep the hard timeout, and track how many connections still run old app versions. More in [Load balancers · The long-lived connection problem](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8).

**Edge cases and exceptions:**

- **An idle timeout shorter than the ping interval.** If any proxy, NAT or load balancer in the path closes idle connections sooner than every 30 seconds, sockets die silently. Check every hop's idle timeout (check the current docs) and keep the ping well inside the shortest.
- **Networks that block WebSockets.** Some corporate proxies strip the upgrade. Fall back to long polling or SSE for those clients ([Chapter 1](#sd-networking/h-real-time-polling-long-polling-sse-websockets-and-webtransport)).
- **A user with 40 devices.** An unbounded `conn:{userId}` set makes every delivery fan out 40 ways. Cap devices per user and expire stale entries.

> **Mini-challenge:** Gauri deploys the 300 gateways 10% at a time, each wave telling its clients to reconnect at a random moment within 60 seconds. What connection rate do the other gateways absorb?

<details><summary>Answer</summary>

30 gateways × 50,000 connections = 1.5 million connections spread over 60 seconds: **25,000 new connections a second**, each with a token check and a sync. Spread over 270 remaining gateways, that's about 93 a second each: fine. Without the jitter, it's 1.5 million in one second.

</details>

```csharp
// Shape only — an ASP.NET Core WebSocket gateway loop.
app.Map("/v1/connect", async (HttpContext ctx, IGatewayHub hub, CancellationToken ct) =>
{
    if (!ctx.WebSockets.IsWebSocketRequest) return Results.BadRequest();
    var user = ctx.User.GetUserId();                       // token validated by auth middleware
    var deviceId = ctx.Request.Query["deviceId"].ToString();

    using var socket = await ctx.WebSockets.AcceptWebSocketAsync();
    var conn = await hub.RegisterAsync(user, deviceId, socket, ct);   // SADD conn:{user} + local map
    try
    {
        await foreach (var frame in conn.ReadFramesAsync(ct))
        {
            switch (frame.Type)
            {
                case "ping":   await conn.SendAsync(Frames.Pong, ct); break;           // never leaves the node
                case "send":   await hub.ForwardSendAsync(conn, frame, ct); break;     // → Message service
                case "ack":
                case "read":   hub.QueueReceipt(conn, frame); break;                   // batched, Deep dive 3
                case "typing": await hub.ForwardTypingAsync(conn, frame, ct); break;   // ephemeral, Deep dive 7
            }
        }
    }
    finally
    {
        await hub.UnregisterAsync(conn);                   // SREM + debounced presence update
    }
    return Results.Empty;
});
```

### Deep dive 2 · Message flow, sequence numbers and exactly-once as the user sees it

Remember the triple "Yes, I'll take it". The network is unreliable, so the client **must** retry. Retries mean duplicates. Duplicates must be invisible.

**The everyday analogy:** the ticket machine at a deli counter. Each customer takes the next number, and the number, not the wall clock, decides who's served first. If someone pulls two tickets by accident, the assistant recognises the face and serves them once. `seq` is the ticket number; `clientMsgId` is the face.

**Two IDs, two jobs:**
- **`clientMsgId`** (made by the client, reused on every retry): answers "have I seen this send before?" It's the idempotency key.
- **`seq`** (assigned by the server, per conversation): answers "where does this message go in the conversation?" It's the order.

**Assigning `seq` atomically, in plain English:**
1. Read the conversation document: it holds `lastSeq` and an ETag (its version).
2. Prepare the new message with `seq = lastSeq + 1` and a document ID derived from `clientMsgId`.
3. In **one atomic batch inside the conversation's partition**: create the message document, and replace the conversation document with `lastSeq + 1` **only if** its ETag hasn't changed.
4. If the batch fails because the ETag changed (another message won the race), go back to step 1.
5. If it fails because the message document already exists (same `clientMsgId`), this is a **retry of a message that was already stored**: read it and return its existing `seq`.

Because Cosmos DB transactional batches are atomic within one logical partition, and both documents share the partition key `/conv`, you get **gap-free, duplicate-free sequences** without a separate lock service.

Here's a race and a retry in the same conversation, starting from `lastSeq = 182`:

```mermaid
sequenceDiagram
  participant K as Kunal's send
  participant S as Seller's send
  participant M as Message service
  participant C as Cosmos DB conv partition
  K->>M: send with clientMsgId c1
  S->>M: send with clientMsgId c2
  M->>C: batch for c1, seq 183 if the ETag matches
  M->>C: batch for c2, seq 183 if the ETag matches
  C-->>M: c1 stored as seq 183
  C-->>M: c2 precondition failed, ETag changed
  M->>C: re-read lastSeq, batch for c2 as seq 184
  C-->>M: c2 stored as seq 184
  Note over K,M: Kunal's app times out and resends c1
  K->>M: send with clientMsgId c1 again
  M->>C: batch for c1 again
  C-->>M: conflict, the c1 message already exists
  M-->>K: sent, the original seq 183
```

```csharp
// Shape only — check names against the Microsoft.Azure.Cosmos version you install.
public async Task<SendResult> AppendAsync(string conv, string clientMsgId, MessageBody body,
                                          string senderId, CancellationToken ct)
{
    var pk = new PartitionKeyBuilder().Add(conv).Add(CurrentBucket()).Build();
    string msgDocId = $"m_{clientMsgId}";

    for (int attempt = 0; attempt < 5; attempt++)
    {
        // The counter doc lives in the messages container, in this bucket's partition:
        // a transactional batch can't span containers or logical partitions.
        var convDoc = await _container.ReadItemAsync<ConversationDoc>(conv, pk, cancellationToken: ct);
        long seq = convDoc.Resource.LastSeq + 1;

        var message = new MessageDoc(msgDocId, conv, seq, senderId, clientMsgId, body, DateTimeOffset.UtcNow);
        var updated = convDoc.Resource with { LastSeq = seq };

        TransactionalBatchResponse result = await _container.CreateTransactionalBatch(pk)
            .CreateItem(message)                                                     // fails if a retry already stored it
            .ReplaceItem(conv, updated, new TransactionalBatchItemRequestOptions { IfMatchEtag = convDoc.ETag })
            .ExecuteAsync(ct);

        if (result.IsSuccessStatusCode) return SendResult.Stored(seq, message.Ts);

        if (result[0].StatusCode == HttpStatusCode.Conflict)                         // duplicate clientMsgId
        {
            var existing = await _container.ReadItemAsync<MessageDoc>(msgDocId, pk, cancellationToken: ct);
            return SendResult.AlreadyStored(existing.Resource.Seq, existing.Resource.Ts);
        }

        if (result[1].StatusCode == HttpStatusCode.PreconditionFailed) continue;     // lost the race: retry
        throw new ChatStoreException(result.StatusCode);
    }
    throw new ContentionException(conv);    // a very hot conversation: see large channels, Deep dive 5
}
```

> **Watch out!** This sketch keeps the conversation document and the current month's messages in the same partition so the batch is atomic. When the month bucket rolls over, the conversation document needs to live with the new bucket (or you keep the counter document per bucket and carry `lastSeq` across). Design the rollover explicitly; it's the kind of edge case interviewers love.

**Alternatives for sequencing:**

| Option | How | Pros | Cons |
|---|---|---|---|
| **Optimistic batch in the conversation partition** (above) | ETag on a counter doc + message create, atomic | No extra infrastructure; gap-free | Contention on very busy conversations |
| Redis `INCR seq:{conv}` then write | Fast counter outside the database | Very fast | A crash between `INCR` and the write leaves **gaps**; clients must tolerate gaps |
| Single writer per conversation | Route all sends for a conversation to one actor or partition (consistent hashing, [Chapter 4](#sd-replication-sharding)) | No contention, natural order | Rebalancing and failover of the owner |
| Timestamps | Sort by server time | Trivial | Wrong: clock skew reorders messages (the Pune bug) |

For 1:1 and small groups, contention is rare (two people rarely send in the same millisecond), so the optimistic batch is ideal. Large creator channels use a different path (Deep dive 5).

**What the client does:**
1. Generate `clientMsgId` and show the bubble immediately as **pending** (clock icon).
2. Send; on timeout, resend the **same** `clientMsgId` with exponential backoff.
3. On `sent` with a `seq`, mark the bubble as sent and place it by `seq`.
4. Persist pending messages locally, so a sent-but-unconfirmed message survives an app kill and is retried on restart.

This is **at-least-once on the wire** and **exactly-once as the user sees it**. It's the same pattern as idempotent consumers in [Messaging Chapter 2](#messaging-delivery).

> **Boundary check:** `seq` orders messages **within one conversation** only. A reply in a group and a DM sent a second later have no defined order between them, and they don't need one. And a transactional batch works only inside **one container and one logical partition**, which is why the counter document sits with the current month's messages rather than in `conversations`.

**Edge cases and exceptions:**

- **Five lost races in a row** throw `ContentionException`. The client still shows "pending" and retries with the same `clientMsgId`, so nothing is lost. If it happens often, the conversation belongs on the single-writer path.
- **Gaps with a Redis counter.** If you choose `INCR`, a crash between the increment and the write leaves seq 191 forever missing. Clients that fetch gaps must give up after one empty fetch, or they wait forever.
- **A message edit** is not a new position. Store edits as events with their own `seq` that reference the original, so every device applies them in the same order.

> **Mini-challenge:** the Message service stores message 183, but the response times out. Kunal's app retries with the same `clientMsgId` 40 seconds later, after the month bucket rolled over at midnight. What could go wrong?

<details><summary>Answer</summary>

The retry builds its document ID in the **new** month's partition, where `m_{clientMsgId}` doesn't exist yet, so the dedup check passes and the message is stored again as seq 184. Dedup must look where the original was written: check the previous bucket for retries near a rollover, or keep a short-lived dedup record keyed by `{senderId}:{clientMsgId}` that spans buckets.

</details>

### Deep dive 3 · Receipts: sent, delivered, read

| Tick | Meaning | Who produces it |
|---|---|---|
| Clock | Pending on the device | Client |
| One tick: **sent** | The server stored it with a `seq` | Message service |
| Two ticks: **delivered** | At least one recipient device has it | Recipient's device ack |
| Two blue ticks: **read** | The recipient opened the conversation past that `seq` | Recipient's device |

**The everyday analogy:** a bookmark. You don't write "read page 181", "read page 182", "read page 183" on separate notes; the bookmark at page 183 says it all.

**Cumulative receipts, in plain English:**
1. A device doesn't ack each message. It sends `deliveredUpTo: 183` meaning "I have everything up to 183".
2. When the user views the conversation, the device sends `readUpTo: 183`.
3. The service stores the cursor per device in `cursors`, and computes per-user "delivered" as the **max** over that user's devices.
4. Receipt updates to the sender are **coalesced** over 1–2 seconds and sent as one `receipt` frame.

Cumulative receipts work **because** of per-conversation sequence numbers. Without a total order in the conversation, "up to" has no meaning.

**Groups:** in a group of 50, per-member read receipts for every message would be 50× the traffic. PulseStream shows "Read by 12" with a details view on tap, computed on demand from cursors. In creator channels (Deep dive 5), receipts are **disabled** entirely.

> **Aha!** Batching receipts turns \~400,000 receipt events per second into \~30,000. Same user experience, 90% less traffic, because "read up to N" carries the same information as N separate "read" events.

**Worked example: a group of 50, ten messages.** Per-message, per-member read receipts: 10 × 49 = **490 events**, each pushed to the sender. Cumulative and coalesced: each member sends one `readUpTo` when they open the chat, at most 49 events, and the sender gets one batched "Read by 12" update every couple of seconds.

> **Boundary check:** "delivered" means **one** of the recipient's devices has it, not all of them. And cursors only move forward: store `max(current, incoming)`, or a slow tablet that reports `readUpTo: 180` after the phone said 183 makes the blue ticks go grey again.

**Edge cases and exceptions:**

- **Users who turn read receipts off.** Store the cursor anyway (sync needs it), but don't send `receipt` frames to others. Many products make it reciprocal: you don't see theirs either.
- **Receipts leak metadata** even under E2EE: they reveal when someone reads. That's a product choice to state openly.

### Deep dive 4 · Offline delivery and multi-device sync

Kunal's tablet has been off for two days. He opens it. What happens?

**The everyday analogy:** coming home from holiday to a post office that held your mail. You show the slip with your last collected number, and they hand over everything after it, newest bundles first.

**Sync, in plain English:**
1. The app connects and sends its **per-device cursors**: for each conversation it knows, the highest `seq` it has.
2. The server compares them to each conversation's `lastSeq` (from the user's `inbox` partition, one read).
3. For conversations with a gap, the app fetches `GET …/messages?afterSeq={cursor}&limit=200`, newest conversations first.
4. Conversations with huge gaps (thousands of messages) fetch only the **latest page**, and older messages load when the user scrolls (`beforeSeq`).
5. Live messages arriving during the sync are buffered by the client and merged by `seq`, so nothing is shown twice or out of order.

Here's Kunal's tablet coming back after two days:

```mermaid
sequenceDiagram
  participant T as Kunal's tablet
  participant G as Gateway
  participant S as Chat services
  participant C as Cosmos DB
  T->>G: connect, then send per-device cursors
  G->>S: compare the cursors with lastSeq
  S->>C: read Kunal's inbox partition
  C-->>S: lastSeq per conversation
  S-->>T: conversations with gaps, newest first
  loop each conversation with a gap
    T->>S: GET messages afterSeq the cursor, limit 200
    S-->>T: the missing messages in seq order
  end
  G-)T: a live message arrives during the sync
  Note over T: Buffer live frames and merge by seq, so nothing shows twice
  T->>G: ack deliveredUpTo per conversation
```

**Detecting gaps live:** if a device receives `seq 190` while its cursor is `186`, it knows it missed 187–189 (a lost live frame) and fetches them with `afterSeq=186`. Sequence numbers make missing messages **visible**, which is why lossy live delivery is acceptable.

**Worked example: the numbers behind the tablet's return.** 40 conversations have gaps. 39 are small and need one `afterSeq` page each. One busy group has 3,000 new messages: the app fetches only the newest 200 and loads older pages as Kunal scrolls. Total: about 41 requests and a few hundred KB, instead of 3,000+ messages downloaded at once.

> **Boundary check:** push notifications are **best effort**. Platforms may delay, collapse or drop them, and users can turn them off. Never use a push as the delivery path; it's only a nudge to open the app and sync.

**Edge cases and exceptions:**

- **The app is killed mid-sync.** Advance the device's cursor only **after** the messages are saved in the local database. Ack first and crash, and those messages are skipped forever on that device.
- **A brand-new device under E2EE** has no keys for old messages. History needs an encrypted backup or a transfer from an existing device (Deep dive 11).

**Push notifications when offline:**
1. The Delivery router finds no live connection for a recipient (or none that acked within a few seconds).
2. It sends a push via **Notification Hubs** with a small payload: sender name, a preview (unless the user hides previews), and `conv` and `seq`.
3. Mute settings, quiet hours and grouping apply (reuse the notification pipeline from [Case study 3](#sd-case-news-feed)).
4. Tapping the push opens the app, which connects and syncs.

> **Watch out!** Don't send a push for every message in an active conversation. If 30 messages arrive in a minute, send one push ("Seller: 30 new messages") and update it. The notification pipeline's grouping and dedup apply here too.

### Deep dive 5 · Group chats and large creator channels

A group of 8 friends and Anushka's fan channel with 100,000 members are different systems wearing the same UI.

**The everyday analogy:** a dinner party and a stadium concert. At dinner, you pass every dish to every guest. At the concert, the band plays once and whoever is in the stadium hears it; nobody posts the setlist to 100,000 homes.

| Type | Size | Delivery model | Receipts | Typing | Who can post |
|---|---|---|---|---|---|
| 1:1 | 2 | Fan-out on write to both users' devices | Full | Yes | Both |
| Small group | up to 256 | Fan-out on write to every member's live devices; inbox update per member | "Read by N" | Yes (throttled) | All members |
| **Creator channel** | up to \~100,000 | **Fan-out on read**: members subscribe to a channel topic while viewing it; inbox shows only an unread hint | None | No | Creator and moderators post; fans reply in a slowed, moderated thread |

**Why small groups fan out on write:** 256 members × a few devices is cheap, and it gives instant delivery and accurate unread counts.

**Why creator channels fan out on read:** if Anushka posts in a channel with 100,000 members, fan-out on write means 100,000 inbox updates and up to 250,000 device deliveries **per message**. If 2,000 fans each reply, it's billions. That's the [celebrity problem](#sd-case-news-feed) again, so we use the same answer:

1. Messages are stored once in the channel's conversation (bucketed partitions).
2. Members **currently viewing** the channel join a **pub/sub group** for it on their gateway. Only they get live frames.
3. Everyone else sees a channel badge computed from `lastSeq` vs their cursor when they open the app, and an optional push for **creator** posts only (not every fan reply).
4. Fan replies go through **slow mode** (one reply per member per 30 seconds), **rate limits**, and **automated moderation** before being stored.
5. Sequencing for the hot channel uses a **single writer per channel** (all sends for the channel route to one Message service partition, by consistent hashing on `conv`), because optimistic concurrency would fight constantly at hundreds of replies per second.

> **Boundary check:** fan-out on read makes unread counts **approximate** for channels ("new posts" rather than "1,284 unread"), and a single writer caps one channel's write rate at what one partition owner can do. Slow mode exists to keep fans under that cap.

**Edge cases and exceptions:**

- **A group that grows past the threshold.** Migrate it to the channel model as an explicit, one-way change, with a system message, not silently mid-conversation.
- **A fan in 500 channels.** Computing 500 badges on app open is expensive. Compute badges only for channels the user opened recently, and show the rest on demand.

> **Mini-challenge:** At what group size would you switch a group from fan-out on write to fan-out on read? Write down the cost formula: members × average devices × messages per minute, and compare it to your delivery budget. (Many real products put the line somewhere in the hundreds to low thousands.)

<details><summary>Answer</summary>

Worked through with illustrative numbers: a 256-member group × 2 devices × 20 messages a minute = 10,240 deliveries a minute, about **170 a second**: cheap. A 5,000-member group at the same pace is about **3,300 a second** for one chat, plus 5,000 inbox updates per message. If your delivery budget per conversation is, say, 1,000 a second, the line sits between those two. Pick it from your own numbers, and switch at creation time or at a member-count threshold, never mid-burst.

</details>

### Deep dive 6 · Presence without storms

Presence looks trivial ("is she online?") and causes more outages than messages do.

**The everyday analogy:** a fire warden on each floor of an office. Instead of every employee shouting "still here!" every 30 seconds to reception, each warden confirms "my floor is in" every 10 seconds. If a warden goes silent, the whole floor is treated as out. Where the analogy breaks: real employees don't instantly reappear on another floor. Users do, within seconds, on another gateway.

**Naive presence:** write `presence:{user} = online` on every heartbeat, and broadcast every change to all friends. With 15M connections pinging every 30 s, that's 500,000 writes per second, and a gateway crash produces a storm of offline and online broadcasts.

**PulseStream presence, in plain English:**
1. **Heartbeats stay on the gateway.** The gateway knows which of its connections are alive.
2. Each gateway refreshes one key, `node:{gatewayId}`, every 10 seconds with a 30-second TTL. That's 300 writes every 10 seconds for the whole fleet, not 500,000 per second.
3. When a user connects, the gateway writes `presence:{user} = { status: online, node: gw-17, since }` **once**.
4. When asked "is this user online?", the service checks `presence:{user}` **and** that its `node:` key is still alive. If gateway 17 crashed, its node key expires within 30 seconds and all its users read as offline automatically, with **no mass writes**.
5. On disconnect, the gateway waits a **grace period** (say 20 seconds) before marking the user offline. A phone switching from Wi-Fi to 4G reconnects within that window, and no "offline, online" flicker is ever broadcast.
6. **Last seen** is written on disconnect (after the grace period), at minute precision.

One user's presence, as the server sees it:

```mermaid
stateDiagram-v2
  state "Grace period" as Grace
  [*] --> Offline
  Offline --> Online: connects, presence written once
  Online --> Grace: socket closes
  Grace --> Online: reconnects within 20 s, nothing broadcast
  Grace --> Offline: 20 s pass, last seen written
  Online --> Offline: gateway crashed, its node key expires within 30 s
```

**Who receives presence updates?**
- Not all friends: only friends **currently looking** at a screen that shows presence (the chat list or a conversation). The app subscribes to presence for the \~20–50 people visible, and unsubscribes when they scroll away.
- Users who hide their status, or who blocked the viewer, are filtered out server-side.
- Updates are **coalesced** per viewer: at most one presence batch frame every few seconds.

```csharp
// Shape only — presence read that tolerates a dead gateway.
public async Task<PresenceStatus> GetPresenceAsync(string userId)
{
    var db = _redis.GetDatabase();
    HashEntry[] p = await db.HashGetAllAsync($"presence:{userId}");
    if (p.Length == 0) return PresenceStatus.Offline(lastSeen: await GetLastSeenAsync(userId));

    string node = p.First(e => e.Name == "node").Value!;
    bool nodeAlive = await db.KeyExistsAsync($"node:{node}");        // gateway heartbeat key with TTL
    return nodeAlive
        ? PresenceStatus.Online(since: DateTimeOffset.Parse(p.First(e => e.Name == "since").Value!))
        : PresenceStatus.Offline(lastSeen: await GetLastSeenAsync(userId));
}
```

| Presence design | Writes per second at 15M connections | Gateway crash behaviour | Accuracy |
|---|---|---|---|
| Write on every heartbeat | \~500,000 | Users look online until their TTL expires; storm on reconnect | High but expensive |
| Write on connect/disconnect only | \~Connection churn rate | Crashed gateway's users look online forever | Wrong after crashes |
| **Connect/disconnect + node liveness + grace period** | Churn rate + \~30 node refreshes/s | Users flip offline within \~30 s, without a write storm | Good, cheap |

> **Production war story:** A second presence storm, separate from the gateway crash in the opening, was caused by a perfectly reasonable "mark everyone offline when the gateway disconnects them" handler. A rolling deploy of 30 gateways produced 30 waves of 50,000 offline-then-online events. **Lesson:** presence changes must be **debounced**, and liveness should hang off the **gateway**, not off every user.

**Worked example: `gw-17` crashes with 50,000 users.** Naive design: 50,000 "offline" broadcasts, then 50,000 "online" ones as users reconnect, each to every watching friend. PulseStream's design: zero writes at the crash. Within 30 seconds the `node:gw-17` key expires; most users have already reconnected elsewhere and written a fresh `presence:` entry, so friends looking at the chat list see no flicker at all.

> **Boundary check:** presence can be wrong for up to the node TTL (30 seconds) after a crash, and "offline" shows up 20 seconds late after a normal disconnect. That's the price of no storms, and it's the right price for a status dot.

**Edge cases and exceptions:**

- **A user on two gateways.** `presence:{user}` stores one node. If that node dies while the user's tablet is still connected to another gateway, the read says "offline" wrongly. Check `conn:{userId}` for **any** live node before answering "offline".
- **Hidden status changes mid-session.** When a user hides their presence, push an "offline" to current viewers at once; don't wait for their next batch.

### Deep dive 7 · Typing indicators

Typing indicators are pure ephemera, so treat them that way:
1. The client sends `typing: start` at most once every 3 seconds while the user types, and `typing: stop` on send or pause.
2. The gateway forwards to the Delivery router, which sends to the other participants' **live** connections only.
3. Nothing is stored. Nothing is retried. Nothing is pushed to offline devices.
4. Receivers auto-expire the indicator after 6 seconds if no new event arrives (in case `stop` was lost).
5. In groups, show "Kunal and 2 others are typing"; in creator channels, there are no typing indicators.

> **Aha!** Knowing what **not** to make reliable is part of the design. Spending durability, retries and storage on typing indicators would cost real money for zero user value.

> **Boundary check:** a typing indicator can lie for up to 6 seconds (a lost `stop`) and can arrive **after** the message it announced. Clients should clear it as soon as a message from that user arrives.

### Deep dive 8 · Media messages

Media never travels through the WebSocket or the Message service.

**The everyday analogy:** you don't hand a sofa to the postman. You send it by courier straight to a depot, then post a note: "your sofa is at depot 7, collect with this slip".

1. The client asks `POST /v1/media/upload-url` with the content type and size.
2. The Media service checks limits (size, type, sender's rate), creates a `mediaId`, and returns a **short-lived, write-only user delegation SAS URL** for a new blob ([Chapter 10](#sd-data-pipelines)).
3. The client uploads directly to **Blob Storage** (in chunks for videos, with resume).
4. A Blob-created event (Event Grid) triggers processing: malware scan, content safety check, thumbnail and low-resolution preview generation, metadata stripping (GPS location in photos).
5. The client sends the chat message with `mediaId` (not the bytes). Recipients fetch media through **Front Door / CDN** using short-lived signed URLs that check conversation membership.
6. Lifecycle rules move old media to cool and cold tiers; deleted messages delete their media.

The bytes and the message take different roads:

```mermaid
flowchart LR
  app["Kunal's app"] -->|"1 ask for an upload URL"| media["Media service<br/>limits, mediaId"]
  media -->|"2 write-only SAS URL"| app
  app -->|"3 upload directly, resumable"| blob[("Blob Storage")]
  blob -->|"4 blob created"| eg["Event Grid"]
  eg --> proc["Processing<br/>malware scan, safety check,<br/>thumbnail, strip GPS"]
  app -->|"5 chat message with mediaId only"| msg["Message service"]
  rcpt["Recipient's app"] -->|"6 fetch media"| fd["Azure Front Door<br/>signed URL, membership check"]
  fd --> blob
```

| Option | Pros | Cons |
|---|---|---|
| Upload through the chat API | Simple | Gateways and APIs carry gigabytes; terrible for scale |
| **Direct-to-Blob with SAS + async processing** | API stays small; uploads resumable; CDN delivery | More steps; must check membership on download |

**Edge cases and exceptions:**

- **Upload succeeds, message never sent** (the app crashed). The blob is an orphan. Mark uploads "unattached" and delete them with a lifecycle rule after a day.
- **Message arrives before processing finishes.** Show a "processing" placeholder and push the thumbnail when the scan passes. Never show unscanned media.
- **A leaked SAS URL.** It's write-only, for one blob, and expires in minutes. Keep it that way: never hand out a container-wide or read-write SAS.

### Deep dive 9 · Message storage and tiering

**Hot storage:** Cosmos DB `messages`, hierarchical partition key `/conv` + `/bucket` (month). Reads are almost always "latest page of one conversation", which is one partition and an index range on `seq`.

**Why time buckets?** A long-running group chat or creator channel accumulates millions of messages. A logical partition has a size limit (check current Cosmos DB limits), and a hot single partition limits throughput. Monthly buckets keep partitions bounded and naturally separate hot (this month) from warm (older months).

**Tiering, in plain English:**
1. Messages older than 90 days are copied by a background job (driven by the change feed or a scheduled scan) to **compressed archive files in Blob Storage**: one file per conversation per month (Parquet or compressed JSON lines).
2. After the copy is verified, the hot documents expire via TTL.
3. When a user scrolls past the hot window, the History service fetches and caches the archive file for that month.
4. Deletions ("delete for everyone") are recorded as **tombstones** in a small hot index so archived copies are filtered on read and rewritten lazily.

| Storage choice | Pros | Cons | Verdict |
|---|---|---|---|
| **Cosmos DB, partitioned by conversation** | Predictable low latency; global distribution; TTL; change feed | RU cost at high write rates; partition sizing work | Hot tier |
| Wide-column store (Cassandra-style: Cosmos DB for Apache Cassandra or Managed Instance for Apache Cassandra) | Excellent for append-heavy, time-ordered data; proven for chat at very large scale | Operational complexity; query flexibility is lower | Strong alternative at extreme scale |
| Azure SQL | Familiar; transactions | Sharding at this scale is hard work | Fine for small products only |
| **Blob archive** | Cheapest per GB | Slow first read | Cold tier |

> **Real-world note:** large chat products have publicly described moving message storage between wide-column databases as they grew from billions to trillions of messages. The pattern is the same everywhere: **partition by conversation, order by a sequence or time-sortable ID, keep hot data small**.

**Worked example: Kunal scrolls back a year.** The first 90 days come from Cosmos DB in tens of milliseconds per page. Then the History service fetches the archive file for that month from Blob Storage, perhaps a few hundred KB compressed, decompresses it and caches it. The first older page takes noticeably longer; the rest of that month is instant.

> **Boundary check:** archiving changes **where** data lives, not who may see it. Deletes, blocks and legal holds must apply to the archive too, which is why the tombstone index exists.

### Deep dive 10 · Search in chat (brief)

- **Server-side search** (when messages are not end-to-end encrypted): stream new messages through the change feed into a **per-user** search index in Azure AI Search, with security filters on conversation membership ([Semantic search and vector stores](#azure-semantic-search)). Index only text, never media.
- **On-device search** (when they are encrypted): the app indexes messages locally. The server can't search what it can't read.
- Either way, search is **eventually consistent**: a just-sent message may take a few seconds to become searchable. That's acceptable.

> **Boundary check:** a per-user index duplicates a group message once per member. For a 256-member group that's 256 index entries per message, so many teams index per **conversation** and filter by membership at query time instead.

### Deep dive 11 · End-to-end encryption, and what it costs

**The everyday analogy:** a locked box that only the recipient's key opens. The post office carries it, stores it and knows who sent it to whom, but can't open it.

With **end-to-end encryption (E2EE)**, only the participants' devices can read messages. The server stores and forwards ciphertext. The widely used **Signal protocol** works roughly like this:

1. Each device generates long-term identity keys and a batch of one-time **prekeys**, and uploads the **public** halves to the server.
2. To start a conversation, the sender fetches the recipient device's public keys and performs a key agreement (X3DH) to derive a shared secret, even if the recipient is offline.
3. Every message advances a **double ratchet**: keys change with each message, so a stolen key can't decrypt past messages (forward secrecy) and the session heals after a compromise.
4. Each of a user's devices is a separate recipient, so multi-device means encrypting per device (or using a sender-key scheme in groups).

**What E2EE breaks or complicates:**

| Capability | Without E2EE | With E2EE |
|---|---|---|
| Server-side search | Easy | Not possible; on-device only |
| Spam and abuse detection on content | Possible | Only on metadata, plus user reports that include the decrypted messages |
| New device sees old history | Server sends it | Needs encrypted backups or device-to-device transfer |
| Moderation of large public channels | Possible | Very hard |
| Legal and trust posture | Provider can read messages | Provider can't read messages |
| Complexity | Low | High (key management, device verification, groups) |

**PulseStream's decision:** E2EE for **1:1 DMs and small groups**, where privacy matters most. **Creator channels are not E2EE**, because they're semi-public, need moderation, and nobody expects a 100,000-member channel to be private. Users see a clear label for each. Abuse reports from E2EE chats include the reported messages, decrypted by the reporter's device, with their consent.

> **Watch out!** Even with E2EE, the server sees **metadata**: who talks to whom, when, how often. Minimise what you log and how long you keep it. Privacy isn't only about content.

**Edge cases and exceptions:**

- **Lost phone, no backup.** The history is gone, by design. Offer encrypted backups and make the trade-off clear at setup.
- **Someone leaves a group.** Group keys must be rotated so the leaver can't read future messages. In big groups, that rotation is real work on every membership change.

### Deep dive 12 · Abuse and spam controls

Buyer–seller chats around Drops are a magnet for scams. Controls, cheapest first:
1. **Message requests:** messages from people you don't follow land in a "Requests" folder, without receipts or presence, until accepted.
2. **Rate limits:** per sender per minute, stricter for new accounts and for messages to non-followers (token buckets in Redis, [Chapter 8](#sd-resilience)).
3. **Link controls:** URLs are checked against reputation lists; risky links get a warning interstitial; new accounts can't send links at all.
4. **Behavioural signals:** many first messages to strangers in a short time, identical text to many users, or high block rates trigger throttling and review.
5. **Content checks** (non-E2EE channels): automated text and image safety classification before storage in creator channels.
6. **Block and report:** a block is enforced server-side in the Message service (the blocked user's sends to you are dropped silently).

**The everyday analogy:** a good nightclub door. Regulars walk in, newcomers get a look, troublemakers are turned away quietly, and the bouncer never needs to read anyone's diary.

> **Boundary check:** behavioural signals catch honest sellers too. During a Drop, a real seller sends many first messages to buyers in minutes, which looks exactly like a scammer. Give verified sellers higher limits rather than loosening the rules for everyone.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

| Failure or bottleneck | What happens | Mitigation |
|---|---|---|
| A gateway crashes | 50,000 users disconnected; live frames lost | Persist-first design; clients reconnect with jitter and sync by `afterSeq`; presence via node TTL |
| Reconnect storm after a regional blip | Token validation and sync overload | Jittered exponential backoff; token caching; sync limited to latest page per conversation |
| Redis registry shard down | Router can't find connections | Replicas with fast failover; fall back to push notification; sync repairs |
| Hot conversation (viral creator channel) | Sequence contention; partition throttling | Single writer per channel; slow mode; buckets; reply sampling in UI |
| Cosmos DB throttling (429) on a partition | Send latency spikes | Retry with backoff in the Message service (client sees "pending"); partition design; autoscale RU |
| Push provider outage | Offline users not notified | Messages are safe; users see them on next open; retries with backoff |
| Cross-region conversation | Higher latency | Home region per conversation; gateways forward to the home region ([Chapter 11](#sd-multi-region)) |
| Clock skew | Out-of-order display (the Pune bug) | Order by `seq`; timestamps are display-only |

> **Mini-challenge:** the Redis shard holding the connection registry fails over and is unavailable for 20 seconds. Do sends fail? What does Kunal notice?

<details><summary>Answer</summary>

Sends still succeed: the send path writes to Cosmos DB, not the registry. The Delivery router can't find live connections, so it falls back to push (or holds and retries briefly). Kunal sees messages arrive a little late, or via a notification, and sync fills any gaps. That's persist-first paying off.

</details>

### Multi-region

Each conversation has a **home region** (where its sequence is assigned), usually the region of the person who created it. Gateways in every region accept connections; a send from Kunal in India to a conversation homed in Europe is forwarded to the European Message service. Reads are served locally from Cosmos DB replicas. This keeps ordering simple (one writer region per conversation) while users still connect to the nearest gateway. Moving a conversation's home region is an explicit, rare migration. See [Chapter 11](#sd-multi-region) for why multi-region writes with last-writer-wins would be wrong for a message sequence.

### Scaling to 10× (150M concurrent connections, 550k messages/s)

- **Gateways:** \~3,000 instances. Connection density per instance becomes a cost lever: tune buffers, use efficient frame formats (binary instead of JSON), and measure.
- **Registry:** shard the connection registry by `userId` across multiple Redis clusters; keep gateway-local caches for users with many devices.
- **Message service:** partition by `conv` with consistent hashing; most conversations stay cold.
- **Storage:** shorten the hot window to 30 days for inactive conversations; aggressive compression in the archive.
- **Receipts and presence:** coalesce more; show presence only for close friends by default.

## The Azure blueprint

### Managed vs self-managed WebSockets

| | **Azure Web PubSub** | **Azure SignalR Service** | **Self-managed gateways on AKS** |
|---|---|---|---|
| What it is | Managed WebSocket service with a simple pub/sub API, groups and user channels; any client protocol | Managed scale-out for ASP.NET Core SignalR apps | Your own ASP.NET Core / Kestrel WebSocket servers |
| Protocol control | Raw WebSockets or its subprotocols | SignalR protocol (hubs) | Total |
| Connection scale | Scales by units; very large numbers need multiple resources (check current per-unit and per-resource limits) | Scales by units (check limits) | As many nodes as you run |
| Ops effort | Low | Low | High: deploys, drains, kernel tuning, capacity |
| Cost at very high connection counts | Per unit; can get expensive at tens of millions | Per unit | Compute cost only, but people cost is real |
| Best for | In-app notifications, live hints, moderate chat | Existing SignalR apps, dashboards | Very large chat with custom protocol and routing |

**PulseStream's choice:**
- **Chat (DMs, groups, channels): self-managed gateways on AKS.** At \~15M device connections with a custom binary protocol, custom routing and presence logic, owning the gateway is worth the operational cost. Gauri's team runs it as a platform with drains, autoscaling and load tests.
- **In-app notifications and feed hints: Azure Web PubSub** ([Case study 3](#sd-case-news-feed)), where a managed service is simpler and the scale per resource is manageable.

A smaller company (under a few million concurrent connections) should usually **start with Web PubSub or SignalR Service** and move only if cost, protocol or routing needs force it.

> **Boundary check:** "self-managed" isn't only servers. It's on-call for drains, kernel limits, load tests and reconnect storms, forever. PulseStream pays that because Gauri's team already exists for the edge. A team of five shouldn't.

| Need | Azure service | Why |
|---|---|---|
| Nearest-region routing | **Azure Traffic Manager** (DNS) or **Front Door** with WebSocket support (check current WebSocket support and idle timeouts on your tier) | Send each device to the closest healthy region |
| Regional connection entry | **Azure Load Balancer** (L4, Standard) | Long-lived TCP; cheap; least-connections-like behaviour via health probes and scaling |
| WebSocket gateways | **AKS** node pools (or Container Apps for smaller scale) | Long-lived processes, drains, custom tuning |
| Message, delivery, media, history services | **AKS** or **Container Apps** | Stateless, autoscaled |
| Connection registry, presence, node liveness, rate limits, pub/sub routing | **Azure Managed Redis** (clustered, zone-redundant) | Sets, hashes, TTLs, pub/sub |
| Messages, conversations, inbox, cursors | **Azure Cosmos DB for NoSQL** (hierarchical partition keys, autoscale, multi-region reads) | Per-conversation partitions, transactional batch, TTL, change feed |
| Media and archive | **Blob Storage** + **Event Grid** + **Front Door** | SAS uploads, async processing, CDN delivery, lifecycle tiers |
| Async side work (search indexing, moderation, analytics) | **Event Hubs** (from the change feed) or **Service Bus** | Decouple non-critical work from the send path |
| Offline push | **Azure Notification Hubs** | APNs and FCM through one API |
| Search | **Azure AI Search** (non-E2EE content only) | Per-user filtered indexes |
| Identity and secrets | **Microsoft Entra External ID** for customers, **managed identities**, **Key Vault** | No secrets in code; token validation at connect |

```mermaid
flowchart TB
  subgraph Global
    TM["Traffic Manager<br/>or Front Door"]
  end
  subgraph Region["Each region"]
    ALB["Azure Load Balancer<br/>L4"]
    subgraph AKS["AKS cluster"]
      GW["Gateway pods<br/>WebSockets"]
      SVC["Message, delivery,<br/>media, history services"]
    end
    RED[("Azure Managed Redis<br/>registry, presence, pub/sub")]
    COS[("Cosmos DB<br/>messages, inbox, cursors")]
    EH["Event Hubs<br/>change feed consumers"]
  end
  subgraph Shared
    BLOB[("Blob Storage<br/>+ Front Door CDN")]
    NH["Notification Hubs"]
    AIS["Azure AI Search"]
  end
  TM --> ALB --> GW
  GW --> SVC
  GW --> RED
  SVC --> RED
  SVC --> COS
  COS -.->|"change feed"| EH
  EH --> AIS
  SVC --> NH
  SVC --> BLOB
```

### Key configuration

- **AKS gateway pool:** a dedicated node pool for gateways; pod disruption budgets so deploys never take down more than a few percent of connections at once; a `preStop` hook that triggers the drain-and-reconnect sequence; HPA on **connections per pod** (a custom metric), not CPU.
- **Kernel and runtime tuning:** raise file-descriptor limits; tune Kestrel limits for WebSocket keep-alive and buffer sizes; load-test connection density before trusting the "50,000 per instance" planning number.
- **Cosmos DB:** `messages` with hierarchical partition key `/conv` + `/bucket`; autoscale RU; TTL for the hot window; the change feed processor feeds archive, search and moderation. Use the **regional** endpoint closest to the conversation's home region for writes.
- **Redis:** keys with TTLs everywhere (`conn:`, `presence:`, `node:`); no unbounded sets; pub/sub channel per gateway for live routing.

### Production guardrails

- [ ] Persist first, then push. Live delivery may be lossy; sync must be exact.
- [ ] Every send carries a `clientMsgId`; duplicate sends return the original `seq`.
- [ ] Clients order by `seq`, never by timestamp, and fetch gaps automatically.
- [ ] Receipts are cumulative and coalesced; disabled in large channels.
- [ ] Heartbeats never leave the gateway; presence uses node liveness and a grace period.
- [ ] Clients reconnect with jittered exponential backoff; gateways drain gradually.
- [ ] Large channels use fan-out on read, a single writer, slow mode and moderation.
- [ ] Media goes direct to Blob with short-lived SAS; downloads check membership.
- [ ] Rate limits per sender, stricter for new accounts and strangers.
- [ ] No message content in logs; metadata retention is minimised.

## Trade-offs we chose

| Decision | Chosen | Rejected | Why |
|---|---|---|---|
| Transport | WebSockets | Polling; long polling | Push-shaped problem; polling cost 3.3M requests per second for nothing |
| Ordering | Per-conversation `seq` assigned atomically | Timestamps; global order | Correct order without clocks; no global bottleneck |
| Duplicates | Client message IDs as idempotency keys | Trusting the network | Retries are mandatory on mobile |
| Live delivery | Redis pub/sub per gateway (lossy) + exact sync | Durable broker for every frame | Message is already durable; sync repairs gaps cheaply |
| Receipts | Cumulative, coalesced | Per-message receipts | \~90% less traffic, same UX |
| Presence | Connect/disconnect + node TTL + grace period | Write on every heartbeat | No storms; correct after crashes |
| Groups | Write fan-out for small groups, read fan-out for creator channels | One model for all | Same celebrity maths as the feed |
| Storage | Cosmos DB by conversation + monthly buckets + Blob archive | One giant table | Bounded partitions; cheap history |
| Encryption | E2EE for 1:1 and small groups; not for creator channels | All or nothing | Privacy where expected; moderation where needed |
| Gateways | Self-managed on AKS for chat; Web PubSub for in-app hints | Managed everywhere; self-managed everywhere | Control at extreme scale; simplicity elsewhere |

## Interviewer follow-ups

**Follow-up 1: "A gateway node dies with 50,000 users on it. Walk me through the next 60 seconds."**
Their sockets close. Clients start reconnecting with jittered backoff, spreading over roughly 0–30 seconds, landing on other gateways via the load balancer. Any messages sent to them during the gap were already persisted; live frames published to the dead gateway's Redis channel are lost, which is fine. On reconnect, each device sends its cursors and fetches anything with `seq` above them. The dead gateway's `node:` key expires within 30 seconds, so presence reads show those users offline (unless they've already reconnected, in which case their new `presence:` entry points to a live node). No presence storm is broadcast because of the grace period. HPA adds capacity if remaining gateways are now too full.

The same 60 seconds as a timeline:

```mermaid
timeline
  title A gateway dies with 50,000 users on it
  At once : Sockets close : Frames on its Redis channel are lost, but every message is already stored
  0 to 30 s : Clients reconnect with jittered backoff : The load balancer spreads them over other gateways
  On reconnect : Each device sends its cursors : It fetches everything above them by seq
  Within 30 s : The dead gateway's node key expires : Presence reads show offline unless the user is back
  Afterwards : HPA adds capacity if the remaining gateways are too full
```

**Follow-up 2: "Why not use a message broker like Kafka between the Message service and the gateways for guaranteed delivery?"**
Because delivery to a **device** is the unreliable hop, not delivery to a gateway. A durable broker can guarantee a gateway receives the frame, but the gateway's socket to a phone in a tunnel can still drop it. You still need device-level acks and cursor-based sync. Once you have those, the broker adds latency and cost for no extra guarantee. Brokers do belong in the side flows (search indexing, moderation, analytics) where replay and decoupling help.

**Follow-up 3: "Two people send a message in the same 1:1 chat at the same millisecond. What happens?"**
Both Message service calls read `lastSeq = 182`. Both try a transactional batch with `IfMatchEtag`. One succeeds and gets 183; the other gets a precondition failure, re-reads `lastSeq = 183`, and succeeds with 184. Both clients receive their `sent` frames and both messages, ordered 183 then 184 everywhere. The UI may place them in a different order than each sender typed them, which is unavoidable and fine: everyone sees the **same** order.

**Follow-up 4: "How do you show an unread badge across 300 conversations quickly when the app opens?"**
From the user's `inbox` partition: each conversation entry carries `lastSeq`, and the device's cursor tells you how many are unread (`lastSeq` minus `readUpTo`), capped at "99+". One partition query returns the list, sorted by last activity. The inbox entry is updated by the Message service (for small conversations) or computed lazily from the channel's `lastSeq` (for large channels).

**Follow-up 5: "A user deletes a message 'for everyone' after it was delivered. How does that work, including offline devices and E2EE?"**
The sender sends a **delete event** as a new message with its own `seq` that references the target `seq`. All devices process events in order, so offline devices apply the delete during sync. The stored message is marked deleted (and its media deleted); archives are filtered by a tombstone index. With E2EE, the delete event itself is an encrypted control message; the server can't verify content was removed from devices, only that the instruction was delivered, and products usually say so honestly ("This message was deleted").

**Follow-up 6: "How would you add message reactions without exploding writes in large channels?"**
In 1:1 and small groups, reactions are small events with their own `seq` (so they sync like messages). In creator channels, reactions are **aggregated counters** per message (sharded counters in Redis, flushed periodically to Cosmos DB), with only the counts pushed to viewers every few seconds. You never send each individual reaction to 100,000 viewers.

**Follow-up 7: "Kunal is in India and the seller is in Germany. Where is the conversation stored, and what latency does each see?"**
The conversation's home region is where it was created (say Central India). Kunal's sends go to the India Message service: fast. The seller's sends from Germany land on a West Europe gateway, which forwards to the India Message service (one cross-region round trip, roughly 100–150 ms more). Both read from local Cosmos DB replicas. If most of a conversation's traffic comes from Europe, a background job can propose moving its home region during a quiet period.

**Follow-up 8: "What would you change if the requirement were 'chat inside a live stream with 2 million viewers'?"**
That's a broadcast problem, not a chat problem. Use read fan-out to a pub/sub group per stream, **sample** which messages are shown (you can't display 50,000 messages a second to a human), heavy rate limits and slow mode, aggregate reactions, no receipts, no presence, short retention, and aggressive automated moderation. Store messages for moderation and replay, but don't promise every viewer sees every message.

## Check your understanding

**1. Why can live delivery through Redis pub/sub be lossy?**

<details><summary>Answer</summary>

Because every message is persisted before it's pushed, and devices sync by `seq`. A lost live frame shows up as a gap and is fetched.

</details>

**2. What do `clientMsgId` and `seq` each do?**

<details><summary>Answer</summary>

`clientMsgId` is the idempotency key, made by the client and reused on retries. `seq` is the order, assigned by the server per conversation.

</details>

**3. A gateway crashes. Why is there no presence storm?**

<details><summary>Answer</summary>

Nothing is written at the crash. The gateway's `node:` key expires, presence reads check it, and the grace period hides users who reconnect quickly.

</details>

**4. Creator channel with 100,000 members: fan-out on write or on read?**

<details><summary>Answer</summary>

On read. Write fan-out would mean up to 250,000 device deliveries per message.

</details>

**5. Two users send in the same millisecond. Who gets 183?**

<details><summary>Answer</summary>

Whichever batch commits first. The other fails its ETag check, re-reads and gets 184. Everyone sees the same order.

</details>

**6. 200,000 concurrent connections, a team of six. Web PubSub or self-managed gateways?**

<details><summary>Answer</summary>

Web PubSub (or SignalR Service). Move only when cost, protocol or routing forces it.

</details>

## Key takeaways

1. **Chat is a connection problem first.** Plan for millions of sockets, heartbeats and reconnect storms before you think about messages.
2. **Persist first, then push.** Live delivery can be lossy because sync by sequence number is exact.
3. **Two IDs:** `clientMsgId` for idempotency, per-conversation `seq` for order. Never order by timestamp.
4. **Atomic sequencing inside the conversation's partition** gives gap-free order without a lock service.
5. **Cumulative, coalesced receipts** carry the same information at a fraction of the traffic.
6. **Presence hangs off gateway liveness with a grace period**, not off every heartbeat.
7. **Small groups and creator channels are different systems**: write fan-out vs read fan-out, the celebrity problem again.
8. **E2EE is a product decision with real costs** to search, moderation and multi-device history.
9. **Managed vs self-managed gateways** is a scale and control trade-off. Start managed; move when the numbers force you.

## Sources

- Alex Xu, *System Design Interview: An Insider's Guide*, Volume 1: "Design a chat system".
- Martin Kleppmann, *Designing Data-Intensive Applications*: partitioning, ordering and logical clocks.
- WhatsApp Engineering blog, "1 million is so 2011" (connection density on a single server).
- Discord engineering blog posts on storing billions and later trillions of messages (wide-column storage partitioned by channel and time bucket).
- The Signal Protocol documentation: "The X3DH Key Agreement Protocol" and "The Double Ratchet Algorithm" (Marlinspike and Perrin).
- Microsoft Learn: [What is Azure Web PubSub?](https://learn.microsoft.com/en-us/azure/azure-web-pubsub/overview) and [What is Azure SignalR Service?](https://learn.microsoft.com/en-us/azure/azure-signalr/signalr-overview)
- Microsoft Learn: Transactional batch operations in Azure Cosmos DB; hierarchical partition keys; time to live; change feed.
- Microsoft Learn: WebSockets support in ASP.NET Core; Azure Load Balancer overview; AKS node pools and pod disruption budgets.
- Microsoft Learn: Azure Managed Redis overview; Notification Hubs overview; Blob Storage user delegation SAS.
- Related chapters: [Chapter 1 · Networking and the edge](#sd-networking), [Chapter 9 · IDs, locks, consensus and clocks](#sd-coordination), [Chapter 11 · Multi-region](#sd-multi-region), [Case study 3 · Notifications and news feed](#sd-case-news-feed), [Interview bank · Tier 3](#sd-interview-tier3).
