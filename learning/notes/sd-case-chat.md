---
title: Case study 4 · Chat and presence
track: System Design
date: 2026-12-01
summary: Design PulseStream's direct messages and creator group chats for 100 million daily users, covering WebSocket gateways, per-conversation ordering, delivery and read receipts, offline sync, presence, typing indicators, media, storage tiering, end-to-end encryption trade-offs and the Azure blueprint.
---

It is morning in Pune, and three identical parcels stand at one door. Nobody ordered three. After this page, you can design a chat that shows every message once and in the right order, to millions of people.

## Learning objectives

After reading this page, you'll be able to:

- Turn a chat idea into clear requirements and a size estimate.
- Design messaging with client IDs, sequence numbers and safe retries.
- Handle offline users, group chats, presence and receipts.
- Explain the trade-offs behind each main choice.

## In short

Chat looks simple: a box, a send button, a message bubble. But inside, it is one of the hardest products in system design. It needs:

- **millions of connections that stay open** for a long time;
- messages that arrive **once, in order, on every device**;
- receipts (delivered and read marks) that change live;
- presence (who is online) for friends who come and go every second;
- history that is never lost.

This case study designs PulseStream's DMs (direct messages) and creator chats for 100M DAU (daily active users):

- many **WebSocket gateways** (servers that hold the open connections), with a connection registry (a list of who is connected where);
- **sequence numbers per conversation**, given out atomically (in one step that cannot be split);
- **client message IDs** for idempotency (safe to repeat);
- **cursors per device** (bookmarks) for offline sync;
- cheap **presence** that still works after a gateway crash;
- a clear choice between Azure Web PubSub and gateways you run yourself.

## Words you need

- **WebSocket:** a connection that stays open, so both sides can send at any time.
- **Gateway:** a server that holds those connections.
- **Polling:** the app asks "anything new?" again and again.
- **ack (acknowledgement):** a reply that says "I got it".
- **Sequence number (`seq`):** 1, 2, 3 ... the order of messages in one chat.
- **Dedup:** finding and removing duplicates.
- **Cursor:** a bookmark: "I have everything up to here".
- **Presence:** online, offline or "last seen".
- **Heartbeat:** a tiny "I am still here" signal.
- **Fan-out:** copying one message to many receivers.
- **Pub/sub:** one side publishes a message, and subscribers receive it.
- **TTL (time to live):** data is deleted automatically after this time.
- **E2EE (end-to-end encryption):** only the two users can read the messages.

## The story

It is 21:40 on a Tuesday, on a crowded local train leaving Pune. Raju types "Yes, I'll take it" to a seller and presses send. Just then the train goes through a deep cut in the hills, and the signal drops.

The message shows a clock, then a red "!". He taps retry. Twice.

The next morning, three identical parcels are at his door. Meera also gets a refund complaint with the subject "Your chat sold me three sneakers".

It is year 5. PulseStream launched DMs as a "small feature" in year 2. Amit built it in one sprint.

Messages were HTTP POSTs into SQL, and the app asked for new ones every 3 seconds. It worked for 50,000 people. Now 40 million people use chat every day, and creators want group chats with their fans.

The last month was difficult:

- **Polling overloaded the API.** 10 million open apps × one request every 3 seconds = **3.3 million requests per second**. Almost all got the answer "nothing new".
- **Messages arrived in the wrong order.** Raju in Pune sent "Can you ship to Pune?" and then "Never mind, I'll collect it." The seller saw them in the opposite order. The seller replied "Sure, shipping today!".

  The two messages went to different servers. Their clocks were 400 ms apart, and the app sorted by server time.
- **Duplicates.** On a bad train connection, Raju's app sent again a message that had already worked. The seller got "Yes, I'll take it" **three times** and shipped three items.
- **"Online" was wrong.** A gateway server crashed. For 10 minutes, 80,000 users showed as online when they were not. Then they all changed to offline and back online at once when they reconnected. This caused a **presence storm**: 160,000 status changes sent to their friends.

Meera, the CTO, tells you what she wants:

"Creators now sell through chat. Rajesh wants creator group chats live before the next Drop season. I want a chat system we can trust: in order, no duplicates, works offline, and keeps working when a server dies. Ritu will help with the connection layer."

Ritu, the network and edge engineer, is already drawing load balancers on the whiteboard.

> **Aha!** The first lesson of chat: **polling is the wrong method**. In chat, the server must push messages to the app. The second lesson: **time does not give you order**. Order comes from a sequence number that the server gives, not from clocks ([Chapter 9](#sd-coordination)).

## Step 1 · Requirements

"Chat is a text box and a send button," says Rajesh. "What is there to write down?"

"Eleven promises," you say. "And some of them need completely different systems."

### Functional requirements

1. **1:1 direct messages** between users (including buyer–seller chats from a Drop).
2. **Small group chats** (up to 256 members), for example friends planning a purchase.
3. **Creator channels**: large one-to-many chats. A creator and moderators (people who control the chat) post. Up to \~100,000 fans can reply, in a slower, checked stream.
4. Text, emoji reactions, images and short videos, links with previews.
5. **Sent, delivered and read receipts** for 1:1 and small groups.
6. **Presence**: online now, or "last seen 5 minutes ago", visible only to people allowed to see it.
7. **Typing indicators** ("is typing...") in 1:1 and small groups.
8. **Multi-device**: phone, tablet and web stay the same. History loads on a new device.
9. **Offline delivery**: messages sent while you are offline arrive when you reconnect. You also get a push notification.
10. Search your own chat history (basic).
11. Block, report, message requests from strangers, and spam controls.

**In plain English:** each line above decides part of the design. So write them down before you draw any box.

**The everyday analogy:** a wedding planner asks for the number of guests, the menu and the hall size before booking anything. A dinner for eight and a party for 800 are very different, even if both are "a meal". Small groups and creator channels are the same kind of trap.

**Worked example: what three requirements force.**

| Requirement | What it forces in the design |
|---|---|
| Multi-device (8) | Cursors per **device**, not per user. Every send also syncs to the sender's other devices |
| Groups up to 256 (2) | Copying each message to every member (write fan-out) is affordable. Above that you need a second method |
| Offline delivery (9) | Storage is the source of truth, not the live connection |

> **Boundary check:** nothing here promises delivery **to a phone that is switched off**, or that a person **reads** a message. "Delivered" means a device confirmed it, never a human.

**Edge cases and exceptions:**

- **Someone is removed from a group.** Their devices keep the history they already have. The server stops sending new messages. Say this in the product, not only in the code.
- **A blocked user is in the same group.** Blocking usually applies to 1:1 messages. In a group, hide the blocked person's messages from the one who blocked. But do not promise that the blocked person cannot see yours.

### Non-functional requirements

| Requirement | Target |
|---|---|
| Message delivery latency (both online) | p99 under 300 ms in-region, under 600 ms cross-region |
| Ordering | Total order **within a conversation**; no global order needed |
| Delivery guarantee | At-least-once on the network (may arrive twice), **exactly-once as the user sees it** (dedup by client message ID) |
| Durability | A message acknowledged as "sent" is never lost |
| Availability | 99.99% for sending; presence and typing may become weaker first |
| Concurrent connections | \~15 million devices at peak, \~150 million at 10× |
| History | Kept indefinitely for 1:1 and groups (user can delete); creator channels per policy |

**The everyday analogy:** "exactly-once as the user sees it" is like a ticket counter at a shop. If you take two tickets by mistake, the worker still serves you only once, because they know you. The network may make copies. The service removes them.

**Worked example: how the 300 ms is used** (illustrative):

| Hop | Budget |
|---|---|
| Sender's phone to gateway | \~60 ms on mobile |
| Gateway to Message service, dedup, sequence, Cosmos DB write | \~30 ms |
| Delivery router, registry lookup, Redis pub/sub | \~10 ms |
| Recipient's gateway to recipient's phone | \~60–150 ms on mobile |

The two mobile network steps take most of the time. The server side has about 50 ms. That is why heartbeats and receipts must never use the same database as sending.

> **Boundary check:** 99.99% for sending allows about 4.3 minutes of failure in a 30-day month. This is only possible because presence and typing may fail **first**. Turn them off under pressure, and keep messages flowing. For example, on New Year's Eve the word "typing" may disappear for a few minutes, and nobody loses a message.

### Out of scope

- Voice and video calls (these need different live media technology).
- The ranking of chat suggestions or "people you may know".
- Payments inside chat (the Drop checkout is [Case study 2](#sd-case-flash-sale)).

## Step 2 · Back-of-the-envelope

The messages are the easy part of this estimate. The hidden load from receipts and presence is often larger than you expect.

First the assumptions, then the maths. The method is in [Numbers every engineer should know](#sd-numbers).

**The everyday analogy:** a caterer counting for a wedding. Plates are easy to count. The cups, napkins and trips to the bin are what overflow. In chat, messages are the plates. Connections, heartbeats and receipts are the napkins.

### Users and connections

- 100M DAU; **40% use chat** daily = **40M chat DAU**.
- Peak concurrency (connected at the same time): about **25%** of chat DAU at the busiest hour = **10M people online at the same time**.
- Each online user has on average **1.5 connected devices**. So device connections ≈ **15M** at peak. We plan for 15M.

"Fifteen million open connections," says Meera. "Is that the number that breaks us first?"

"Not on a normal day," says Ritu. "Ask me what happens when one region fails for a moment, and everybody comes back at once."

> **Boundary check:** the dangerous number is the **connection rate** (new connections per second), not the total number. If one region fails for a moment, 5 million devices may reconnect within 60 seconds. That is about **83,000 new connections a second**. Each needs a TLS handshake (setting up encryption), a token check and a catch-up sync. Size the gateways and sign-in checks for that, not for a normal day.

### Messages

- Each chat user sends about **40 messages a day**.
- Messages per day = 40M × 40 = **1.6 billion**.
- Average send rate = 1,600,000,000 ÷ 86,400 ≈ **18,500 messages per second**.
- Peak ≈ 3× = **55,000 messages per second**.
- **Edge case: New Year's Eve.** "Peak is 3× average" is only an assumption. At midnight, message rates can jump much higher for a few minutes. Plan what to turn off first (typing, then presence, then receipts).
- **Deliveries** (copies sent to receivers' devices): a 1:1 message goes to \~2 devices of the receiver, plus the sender's other devices for sync. Groups multiply this. Assume an average of **4 deliveries per message** → **220,000 deliveries per second** at peak.

### Receipts, presence and typing (the hidden load)

- Every delivered message in 1:1 and small groups creates a **delivered** receipt and later a **read** receipt. That is \~2 extra small events per delivery. Without care, this is another **\~400,000 events per second** at peak. We send receipts in batches ("read up to sequence 182"), which makes it at least 10× smaller.
- **Heartbeats:** if 15M device connections each send a ping every 30 seconds, that is 15,000,000 ÷ 30 = **500,000 pings per second**. They must stay **on the gateway** and never reach a database.
- **Typing indicators:** short-lived, at most one event per 3 seconds per person typing, never saved.

### Storage

- Average text message with metadata ≈ **200 bytes** (stored, before indexes).
- Per day: 1.6B × 200 B = **320 GB a day**.
- Per year ≈ 320 GB × 365 ≈ **117 TB**; five years ≈ **584 TB**, before replicas and indexes.
- Keep the **last 90 days hot** (fast to read) in Cosmos DB ≈ 320 GB × 90 ≈ **29 TB** (plus indexes). Older history moves to compressed Blob Storage (cheap file storage) and is fetched only when needed.
- **Media:** 5% of messages have an image or short video, on average 300 KB after compression. 80M × 300 KB = **24 TB a day** into Blob Storage. It is served through the CDN (servers close to users), with lifecycle tiering (old files move to cheaper storage).
- **Edge case: forwarded media.** A popular meme forwarded a million times does not need a million copies. Deduplicate by content hash (a fingerprint of the file) when the server can see the file. This is not possible with E2EE, because each copy is encrypted differently.

"320 GB of text every day," says Meera. "Should we compress the messages first?"

"The media is 24 TB, 75 times more," says Nisha. "Most of the storage cost is there, not in the words."

### Gateways

- Assume one gateway instance can safely hold **50,000 connections**. This is a planning number with room for bursts and reconnect storms; measure your own. Then 15M connections ÷ 50,000 = **300 gateway instances** at peak, spread across regions and availability zones (separate data centres).
- Each connection uses \~20–50 KB of memory (buffers, TLS state, user details). 50,000 × 50 KB = **2.5 GB** per instance, only for connections.

### Bandwidth

- 220,000 deliveries per second × \~1 KB per frame (one message packet, JSON, compressed) ≈ **220 MB/s ≈ 1.8 Gbps** of outgoing chat traffic at peak. This does not include media, which goes through the CDN.

| Quantity | Estimate |
|---|---|
| Concurrent device connections | \~15M at peak |
| Messages | 18.5k/s average, 55k/s peak |
| Deliveries | \~220k/s peak |
| Heartbeats | \~500k/s (kept on gateways) |
| Text storage | \~320 GB/day, \~29 TB hot (90 days) |
| Media | \~24 TB/day (Blob + CDN) |
| Gateway instances | \~300 at peak |

> **Aha!** The message rate (55k/s) is not the scary number. The scary numbers are **connections** (15M) and **heartbeats** (500k/s). A chat system is first a system for connections, and second a system for messages.

> **Mini-challenge:** Rajesh wants a heartbeat every 10 seconds instead of 30, "so presence updates faster". What happens to the numbers, and what would you suggest instead?

<details><summary>Answer</summary>

Heartbeats become three times more: 15,000,000 ÷ 10 = **1.5 million a second**. Every phone's radio also wakes three times as often, which drains the battery. Presence does not need this.

Node liveness and the grace period (Deep dive 6) already mark a crashed gateway's users offline within 30 seconds. Suggest a shorter grace period instead, which costs nothing.

</details>

## Step 3 · API design

Chat uses **two interfaces**: a WebSocket (an open two-way connection) for live traffic, and normal HTTPS for history, setup and media.

**The everyday analogy:** you keep a phone line open with a friend for quick, small remarks. You use the post for parcels and old letters. You would not read a 300-page book on the phone, and you would not post a letter that says "lol".

### WebSocket (real-time)

```text
wss://chat.pulsestream.app/v1/connect?deviceId=d_42
Authorization: Bearer <access token>
  (validated once at connect, refreshed in-band)

Client -> server frames
  { "t": "send", "clientMsgId": "c_7f3a...",
    "conv": "dm_raju_seller", "body": {...} }
  { "t": "ack", "conv": "dm_raju_seller",
    "deliveredUpTo": 182 }        // delivered receipt
  { "t": "read", "conv": "dm_raju_seller",
    "readUpTo": 182 }             // read receipt
  { "t": "typing", "conv": "dm_raju_seller",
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
- The client creates **`clientMsgId`** (a ULID, a sortable unique ID, see [Chapter 9](#sd-coordination)) before the first send. It uses the same ID on every retry. It is the idempotency key (the key that makes retries safe).
- The server gives each message a **`seq`**, per conversation, always increasing. Clients **sort by `seq`**, never by time.
- Receipts are **cumulative** ("read up to 183"), so one packet covers many messages.
- Catch-up sync uses `afterSeq`. It is the same cursor idea as in the feed ([Case study 3](#sd-case-news-feed)).

> **Boundary check:** the token is checked **once**, at connect. A user banned at 14:00 stays connected until the token is refreshed or the connection closes. So keep a server command to "close all of this user's connections", and make every gateway listen for it.

**Edge cases and exceptions:**

- **A client uses another person's `clientMsgId`** in the same conversation. If the dedup key is only `clientMsgId`, the server answers "already stored" and silently drops the attacker's message. Or worse, it shows the victim's `seq`. So include the sender in the key: `{senderId}:{clientMsgId}`.
- **Packets keep their order on one connection, but not across reconnects.** If a `sent` packet is lost during a reconnect, the client sends the same `clientMsgId` again. It never guesses.
- **A very large `body`** (2 MB of pasted text) blocks the connection for everything behind it. Limit the packet size, and send long content as media.

> **Mini-challenge:** find the bug. A new web client creates `clientMsgId` inside its retry loop, "so each attempt can be traced".

<details><summary>Answer</summary>

Now every retry has a **new** idempotency key. So the server cannot tell a retry from a new message. That causes the three "Yes, I'll take it" messages. Create the ID once, before the first try, and save it with the waiting message.

</details>

## Step 4 · Data model

One question decides this whole step: what do people read together? In chat, it is one conversation.

**The everyday analogy:** a filing cabinet with one drawer per conversation, and one folder per month inside each drawer. To read the newest page, you open one drawer and the front folder. You never search the whole cabinet.

| Store | Data | Partition / key | Notes |
|---|---|---|---|
| Cosmos DB `messages` | Message documents: `conv`, `seq`, `from`, `clientMsgId`, `body` or `mediaId`, `ts`, `deleted` | Hierarchical: `/conv` then `/bucket` (month) | All messages of a conversation stay in order. Buckets stop a busy channel's partition from going over the logical partition size limit (check current limits). TTL moves old buckets out. |
| Cosmos DB `messages` (counter doc) | One small `type: "counter"` document per conversation and bucket, holding `lastSeq` | Same keys as the messages, `/conv` then `/bucket` | It sits next to the messages, so one transactional batch (all or nothing) can write the message and increase `lastSeq` together (Deep dive 2). The first message of a new month copies the starting number from the old bucket's counter. |
| Cosmos DB `conversations` | Conversation doc: type, members (small groups), settings | `/conv` | Read when the chat opens and when members change; not used when sending |
| Cosmos DB `inbox` | Each user's chat list: last message preview, `lastSeq`, unread hint, muted, pinned | `/userId` | Reading one partition shows the chat list |
| Cosmos DB `cursors` | Read and delivered cursors, per device and conversation | `/userId` | Used for sync and receipts |
| Cosmos DB `members` | Members of large channels (creator channels) | `/conv` + `/bucket` | Hundreds of thousands of members, split into buckets |
| Azure Managed Redis `conn:{userId}` | Set of `{gatewayNodeId}:{connectionId}` for the user's live devices | By key, TTL | The connection registry (Deep dive 1) |
| Azure Managed Redis `node:{gatewayNodeId}` | Gateway liveness key | By key, short TTL | Presence correctness after a crash (Deep dive 6) |
| Azure Managed Redis `presence:{userId}` | Status and last-seen | By key, TTL | Presence (Deep dive 6) |
| Blob Storage | Media files, old message archives (compressed, per conversation per month) | Container per tier | Moves automatically to cheaper cool, cold and archive tiers |

> **Why Cosmos DB for messages, and not Azure SQL?** At peak, 55,000 messages a second arrive, and people read them by conversation. In Azure SQL, one primary takes all these writes, until you build shards yourself. Cosmos DB spreads them by `/conv` and month. A transaction ends at one key value, but message and counter have the same key. **I'd change when** the chat is small and the team knows only SQL. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

> **Watch out!** Do not put "all messages of all chats" in one container partitioned by `messageId`. Then every conversation read would query many partitions. **Partition by the thing you read together**: the conversation. Then add time buckets, so no conversation partition grows without limit ([Chapter 4](#sd-replication-sharding)).

**Worked example: how big is one bucket?**

- A busy group of 256 sends, say, 5,000 messages a day (illustrative): 5,000 × 200 B × 30 ≈ **30 MB a month**.
- Priya's creator channel with 2 million replies a month: about **400 MB**.

Both are far below the 20 GB logical partition limit in [Databases · Cosmos DB partitioning — Logical partitions](#db-cosmos-partitioning/h-logical-partitions) (check the current docs). Buckets are for a channel that runs for years, and to keep the current month small.

> **Boundary check:** with hierarchical keys, "all months of this conversation" is a query over several partitions. That is fine for someone scrolling far back, which is rare. It is wrong for anything on the hot path (the busy main path). The hot path reads one bucket.

**Edge cases and exceptions:**

- **Inbox write amplification.** Every message in a 256-member group updates up to 256 `inbox` documents. This is the hidden cost of copying to each member in small groups. Channels do not do it.
- **Too many cursors.** 300 conversations × 3 devices is 900 cursors per user. Store them in one document per user per device, not one document each.

This is how the Cosmos DB containers are connected:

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

Follow one message through the picture, from the sender to the receiver.

> [!IMPORTANT]
> Save the message first, then push it. Live delivery may lose packets, so the device must be able to fetch what it missed.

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

**The everyday analogy:** a telephone exchange with a records office. The gateways are phone operators holding open lines. The Message service is the records office. It puts the next number on each letter and files it. The Delivery router is the runner who knows which operator holds which line.

**The send path, from start to end:**
1. Raju's phone sends `{ t: "send", clientMsgId, conv, body }` over its WebSocket to its gateway.
2. The gateway checks the packet against the signed-in user of this connection, applies **rate limits per sender**, and passes it to the **Message service**.
3. The Message service checks that Raju is a member of the conversation. It removes duplicates by `clientMsgId`, gives the next `seq` atomically, saves the message, and returns `{ seq }`.
4. The gateway sends `{ t: "sent", clientMsgId, seq }` back to Raju's phone. The single tick appears.
5. The **Delivery router** looks in the registry for the receivers' live connections. It sends `{ t: "msg", … }` to each gateway that holds one. Each gateway writes the packet to the device's connection.
6. The receivers' apps reply `{ t: "ack", deliveredUpTo }`. Receipts are sent back to the sender in batches (double tick).
7. If a receiver has **no live device**, the router asks the push service to send a notification. When the device reconnects, it syncs with `afterSeq`.

**Worked example: one send, with times** (illustrative):

| Time | What happens |
|---|---|
| 0 ms | Raju sends |
| 60 ms | The gateway receives it |
| 90 ms | The Message service saves seq 183 |
| About 150 ms | The single tick appears on Raju's phone |
| About 220 ms | The seller's phone shows the message and sends an ack |
| A second or two later | The double tick reaches Raju, because receipts are combined |

"One tick," says Rajesh. "So the seller has it."

"No, **we** have it," you say. "One tick means **saved**, not delivered. The second tick comes from the seller's phone."

> **Boundary check:** anything after step 3 may fail, and sync will repair it. Everything up to step 3 must succeed, or be tried again with the same `clientMsgId`.

> **Mini-challenge:** step 3 works (seq 183 is saved), then Raju's gateway crashes before step 4. What does Raju see, and what happens next?

<details><summary>Answer</summary>

A clock on the message. His app reconnects to another gateway and sends the **same** `clientMsgId` again. The Message service sees the message is already saved and returns seq 183. One message, one tick, no duplicate. The seller may already have it, because delivery does not wait for the `sent` packet.

</details>

## Step 6 · Deep dives

The big picture above looks calm. Twelve places in it are not, and each of them gets a deep dive.

### Deep dive 1 · Connection management at 15 million sockets

A WebSocket is like a phone call that stays open. HTTP is like a letter: send, get a reply, finished. Chat needs the phone call, so the server can speak first ([Chapter 1](#sd-networking) compares WebSockets, SSE and long polling).

"When a phone call drops, both people notice," says Amit. "Doesn't our server notice too?"

"Not always," says Ritu. "A dropped WebSocket can look open to the server for minutes. That is why heartbeats exist."

**What a gateway does, in plain English:**
1. Ends the WebSocket (TLS decryption happens at the load balancer or on the gateway).
2. Checks the access token once at connect, then keeps the user ID with the connection.
3. Records the connection: `SADD conn:{userId} {nodeId}:{connId}`, with an expiry time that it keeps renewing.
4. Answers heartbeats **itself** (no database work).
5. Passes client packets (`send`, `ack`, `read`, `typing`) to the right services.
6. Gets packets for its connections from the Delivery router and writes them to the connections.
7. On disconnect, removes the registry entry and reports presence (with a short wait first, Deep dive 6).

**Sending a message to the right gateway.** The Delivery router knows Raju has two devices: `gw-17:c_88` and `gw-203:c_12`. How does it reach gateway 17?

| Option | How | Pros | Cons |
|---|---|---|---|
| **Pub/sub channel per gateway** | Router publishes to Redis channel `gw:17`; each gateway listens to its own channel | Simple, fast, no direct addresses needed | Redis pub/sub does not confirm or retry: if the gateway is restarting, the packet is lost (sync repairs it) |
| Direct gRPC (a fast service call) to the gateway | Registry stores the gateway IP; router calls it | Lowest delay; you can see when a gateway is overloaded | You must find 300 changing servers; many callers connect to each one |
| Message broker topic per gateway | Service Bus or Event Hubs partition per gateway | Durable (not lost) | Adds delay; durability is not needed because the message is already saved |

PulseStream uses **Redis pub/sub per gateway** for live delivery.

"Redis pub/sub never confirms anything," says Suresh. "So a packet can get lost, and nobody calls me?"

"The packet, yes. The message, no," you say. "It is already saved in Cosmos DB. The device gets it with `afterSeq` on its next sync or reconnect."

Live delivery only makes things **faster**; storage is the **truth**.

> **Aha!** This is the most important idea in chat design: **save first, then push**. Push may lose messages, because sync is exact. If the live connection is your only delivery path, every dropped connection becomes a lost message.

**Heartbeats and dead connections:**
- Mobile networks drop connections without telling anyone (a phone enters a lift). TCP may not notice for minutes.
- The client sends `ping` every 30 seconds (with a little randomness); the gateway replies `pong`. If the gateway hears nothing for 75 seconds, it closes the connection and cleans up.
- You can use WebSocket ping packets or your own app packets. App packets are easier to monitor and pass through every proxy.

**Balancing long-lived connections** ([Chapter 2](#sd-load-balancing)):
- Use an **L4 load balancer** (works at network level; Azure Load Balancer). Or use an L7 one (works at HTTP level) that supports WebSockets with long idle timeouts (Application Gateway; check current timeout settings).
- The load balancer chooses a server **only at connect time**, and the connection lasts for hours. Round robin (take turns) at connect is fine, but **new** gateways get no traffic until people reconnect. Use **least connections**. When you add gateways, move a small share of connections on purpose (ask those clients to reconnect).

**Deploys and drains (emptying a server, and the reconnect storm):**
1. Mark a gateway as draining. The load balancer stops sending it new connections.
2. Send `{ t: "reconnect", after: random(0–60 s) }` to its clients.
3. Clients reconnect to other gateways at **random** times, not all at once.
4. After a timeout, close the remaining connections.

> **Watch out!** If 50,000 clients reconnect in the same second, each one checks its token and does a catch-up sync. You have attacked your own system (a self-made DDoS). Clients **must** wait a random time before reconnecting, and wait longer after repeated failures (exponential backoff). See [Chapter 8](#sd-resilience).

**Worked example: Raju's train enters a tunnel.**

| Time | What happens |
|---|---|
| 21:40:00 | His phone loses signal. The connection on `gw-17` still looks open |
| 21:40:20 | The seller replies. The router publishes to `gw:17`, which writes to a dead connection |
| 21:41:15 | 75 seconds after the last ping, `gw-17` closes the connection and cleans the registry |
| 21:41:30 | The train leaves the tunnel. The app reconnects to `gw-88`, sends cursor 182, and gets seq 183 |

The live packet was lost. The message was not.

> **Boundary check:** least connections balances only **at connect time**. Draining works only if clients follow the reconnect message. An old app version that ignores it stays until the forced close. So keep the hard timeout, and count how many connections still use old app versions. More in [Load balancers · The long-lived connection problem](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8).

**Edge cases and exceptions:**

- **An idle timeout shorter than the ping interval.** A proxy, NAT or load balancer on the way may close quiet connections in under 30 seconds. Then they die without any error. Check the idle timeout at every step (check the current docs), and keep the ping well below the shortest one.
- **Networks that block WebSockets.** Some company proxies remove the upgrade request (the step that turns HTTP into a WebSocket). For those clients, use long polling or SSE instead ([Chapter 1](#sd-networking/h-real-time-polling-long-polling-sse-websockets-and-webtransport)).
- **A user with 40 devices.** If `conn:{userId}` has no limit, every delivery is copied 40 times. Limit devices per user, and remove old entries.

> **Mini-challenge:** Ritu deploys the 300 gateways 10% at a time. In each step, the gateways tell their clients to reconnect at a random moment within 60 seconds. What connection rate do the other gateways receive?

<details><summary>Answer</summary>

30 gateways × 50,000 connections = 1.5 million connections, spread over 60 seconds. That is **25,000 new connections a second**, each with a token check and a sync. Spread over the 270 other gateways, that is about 93 a second each: fine. Without the random delay, all 1.5 million arrive in one second.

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

Remember the three "Yes, I'll take it" messages. The network is not reliable, so the client **must** retry. Retries create duplicates. Users must never see duplicates.

**The everyday analogy:** the ticket machine at a shop counter. Each customer takes the next number. The number, not the clock, decides who is served first. If someone takes two tickets by mistake, the worker knows their face and serves them once. `seq` is the ticket number; `clientMsgId` is the face.

**Two IDs, two jobs:**
- **`clientMsgId`** (made by the client, the same on every retry) answers: "have I seen this send before?" It is the idempotency key.
- **`seq`** (given by the server, per conversation) answers: "where does this message go in the conversation?" It is the order.

**Assigning `seq` atomically, in plain English:**
1. Read the counter document: it holds `lastSeq` and an ETag (its version number).
2. Prepare the new message with `seq = lastSeq + 1`, and a document ID made from `clientMsgId`.
3. In **one atomic batch inside the conversation's partition**: create the message document, and replace the counter document with `lastSeq + 1` **only if** its ETag has not changed.
4. If the batch fails because the ETag changed (another message got there first), go back to step 1.
5. If it fails because the message document already exists (same `clientMsgId`), this is a **retry of a message that is already saved**. Read it and return its existing `seq`.

A Cosmos DB transactional batch is atomic (all or nothing) within one logical partition. Both documents have the same partition key `/conv`. So you get **sequences with no gaps and no duplicates**, without a separate locking service.

Raju and the seller send at the same time (a race), and then Raju's app retries. The conversation starts at `lastSeq = 182`. Watch who has to read the counter again:

```mermaid
sequenceDiagram
  participant K as Raju's send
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
  Note over K,M: Raju's app times out and resends c1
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

> **Watch out!** This sketch keeps the counter document and the current month's messages in the same partition, so the batch is atomic. When a new month starts (rollover), you need a counter document in the new bucket, and you carry `lastSeq` across. Design this rollover clearly. Interviewers love this kind of edge case.

**Other ways to give sequence numbers:**

| Option | How | Pros | Cons |
|---|---|---|---|
| **Optimistic batch in the conversation partition** (above) | ETag on a counter doc + create message, atomic. "Optimistic" means: try, and retry if someone else was first | No extra systems; no gaps | Many retries on very busy conversations |
| Redis `INCR seq:{conv}` then write | A fast counter outside the database | Very fast | A crash between `INCR` and the write leaves **gaps**; clients must accept gaps |
| Single writer per conversation | Send all messages of one conversation to one actor or partition (consistent hashing, [Chapter 4](#sd-replication-sharding)) | No conflicts, natural order | You must handle moving and failover of the owner |
| Timestamps | Sort by server time | Very easy | Wrong: clocks differ, so messages change order (the Pune bug) |

In 1:1 and small groups, two people rarely send in the same millisecond. So the optimistic batch is the best choice. Large creator channels use a different path (Deep dive 5).

**What the client does:**
1. Create `clientMsgId` and show the message at once as **pending** (clock icon).
2. Send it. On timeout, send the **same** `clientMsgId` again, waiting longer each time (exponential backoff).
3. When `sent` arrives with a `seq`, mark the message as sent and place it by `seq`.
4. Save pending messages on the device. Then a message that was not confirmed survives an app close, and is retried on restart.

This is **at-least-once on the network** and **exactly-once as the user sees it**. It is the same pattern as idempotent consumers in [Messaging Chapter 2](#messaging-delivery).

> **Boundary check:** `seq` orders messages **inside one conversation** only. A reply in a group and a DM sent one second later have no defined order between them, and they do not need one. Also, a transactional batch works only inside **one container and one logical partition**. That is why the counter document sits with the current month's messages, not in `conversations`.

**Edge cases and exceptions:**

- **Losing five races in a row** throws `ContentionException`. The client still shows "pending" and retries with the same `clientMsgId`, so nothing is lost. If this happens often, move the conversation to the single-writer path.
- **Gaps with a Redis counter.** If you use `INCR`, a crash between the increase and the write means seq 191 is missing for ever. A client that tries to fetch a gap must stop after one empty result, or it waits for ever.
- **A message edit** does not move the message. Save each edit as an event with its own `seq` that points to the original. Then every device applies edits in the same order.

> **Mini-challenge:** the Message service saves message 183, but the response times out. Raju's app retries with the same `clientMsgId` 40 seconds later, after a new month bucket started at midnight. What could go wrong?

<details><summary>Answer</summary>

The retry builds its document ID in the **new** month's partition, where `m_{clientMsgId}` does not exist yet. So the dedup check passes and the message is saved again as seq 184. Dedup must look where the first copy was written.

Either check the previous bucket for retries near a new month, or keep a short-lived dedup record with key `{senderId}:{clientMsgId}` that works across buckets.

</details>

### Deep dive 3 · Receipts: sent, delivered, read

| Tick | Meaning | Who produces it |
|---|---|---|
| Clock | Waiting on the device | Client |
| One tick: **sent** | The server saved it with a `seq` | Message service |
| Two ticks: **delivered** | At least one device of the receiver has it | Ack from the receiver's device |
| Two blue ticks: **read** | The receiver opened the conversation past that `seq` | Receiver's device |

**The everyday analogy:** a bookmark. You do not write "read page 181", "read page 182", "read page 183" on separate notes. A bookmark at page 183 says it all.

**Cumulative receipts, in plain English:**
1. A device does not confirm each message. It sends `deliveredUpTo: 183`, which means "I have everything up to 183".
2. When the user opens the conversation, the device sends `readUpTo: 183`.
3. The service saves the cursor per device in `cursors`. A user's "delivered" value is the **highest** one among that user's devices.
4. Receipt updates to the sender are combined over 1–2 seconds and sent as one `receipt` packet.

Cumulative receipts work **because** each conversation has sequence numbers. Without a clear order in the conversation, "up to" has no meaning.

**Groups:** in a group of 50, read receipts from each member for every message would be 50× the traffic. PulseStream shows "Read by 12", with details when you tap. It is calculated from cursors only when asked. In creator channels (Deep dive 5), receipts are **turned off** completely.

> **Aha!** Batching receipts turns \~400,000 receipt events per second into \~30,000. Users see the same thing, with 90% less traffic. "Read up to N" carries the same information as N separate "read" events.

**Worked example: a group of 50, ten messages.**

- A read receipt per message and per member: 10 × 49 = **490 events**, each sent to the sender.
- Cumulative and combined: each member sends one `readUpTo` when they open the chat, at most 49 events. The sender gets one "Read by 12" update every few seconds.

> **Boundary check:** "delivered" means **one** of the receiver's devices has it, not all of them. Cursors only move forward. Store `max(current, incoming)`. If not, a slow tablet that reports `readUpTo: 180` after the phone said 183 turns the blue ticks grey again.

**Edge cases and exceptions:**

- **Users who turn read receipts off.** Save the cursor anyway (sync needs it), but do not send `receipt` packets to others. Many apps make it two-way: you do not see their receipts either.
- **Receipts show information about people** even with E2EE: they show when someone reads. This is a product choice, so say it openly.

### Deep dive 4 · Offline delivery and multi-device sync

Raju's tablet has been off for two days. He turns it on. What happens?

**The everyday analogy:** you come home from a holiday, and the post office has kept your post. You show the number of the last letter you got. They give you everything after it, newest first.

**Sync, in plain English:**
1. The app connects and sends its **cursors for this device**: for each conversation it knows, the highest `seq` it has.
2. The server compares them with each conversation's `lastSeq` (from the user's `inbox` partition, one read).
3. For conversations with missing messages, the app calls `GET …/messages?afterSeq={cursor}&limit=200`, newest conversations first.
4. If thousands of messages are missing, the app gets only the **newest page**. Older messages load when the user scrolls (`beforeSeq`).
5. Live messages that arrive during the sync are held by the app and merged by `seq`. So nothing shows twice or in the wrong order.

This is Raju's tablet coming back after two days:

```mermaid
sequenceDiagram
  participant T as Raju's tablet
  participant G as Gateway
  participant S as Chat services
  participant C as Cosmos DB
  T->>G: connect, then send per-device cursors
  G->>S: compare the cursors with lastSeq
  S->>C: read Raju's inbox partition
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

**Finding gaps during live use:** a device has cursor `186` and receives `seq 190`. So it knows it missed 187–189 (a lost live packet), and it fetches them with `afterSeq=186`. Sequence numbers make missing messages **visible**. That is why losing a live packet is acceptable.

**Worked example: the numbers when the tablet returns.** 40 conversations have missing messages. 39 are small and need one `afterSeq` page each. One busy group has 3,000 new messages. The app gets only the newest 200, and loads older pages as Raju scrolls.

In total about 41 requests and a few hundred KB, instead of 3,000+ messages at once.

> **Boundary check:** push notifications are **best effort** (not guaranteed). Phone platforms may delay, combine or drop them, and users can turn them off. Never use a push to deliver messages. It is only a signal to open the app and sync.

**Edge cases and exceptions:**

- **The app is closed during a sync.** Move the device's cursor forward only **after** the messages are saved in the local database. If you confirm first and then crash, that device misses those messages for ever.
- **A new device with E2EE** has no keys for old messages. To see history, you need an encrypted backup or a transfer from an old device (Deep dive 11).

**Push notifications when offline:**
1. The Delivery router finds no live connection for a receiver (or none that sent an ack within a few seconds).
2. It sends a push through **Notification Hubs** with a small payload: sender name, a short preview (unless the user hides previews), and `conv` and `seq`.
3. Mute settings, quiet hours and grouping apply (reuse the notification pipeline from [Case study 3](#sd-case-news-feed)).
4. Tapping the push opens the app, which connects and syncs.

> **Watch out!** Do not send a push for every message in a busy chat. If 30 messages arrive in a minute, send one push ("Seller: 30 new messages") and update it. The grouping and dedup of the notification pipeline apply here too.

### Deep dive 5 · Group chats and large creator channels

A group of 8 friends and Priya's fan channel with 100,000 members look the same on screen. But they are different systems.

**The everyday analogy:** a dinner party and a big concert. At dinner, you pass every dish to every guest. At the concert, the band plays once and everyone in the stadium hears it. Nobody sends the song list to 100,000 homes.

| Type | Size | Delivery model | Receipts | Typing | Who can post |
|---|---|---|---|---|---|
| 1:1 | 2 | Fan-out on write to both users' devices | Full | Yes | Both |
| Small group | up to 256 | Fan-out on write to every member's live devices; inbox update for each member | "Read by N" | Yes (limited) | All members |
| **Creator channel** | up to \~100,000 | **Fan-out on read**: members subscribe to a channel topic while they view it; the inbox shows only an unread hint | None | No | Creator and moderators post; fans reply in a slowed, checked thread |

**Why small groups use fan-out on write:** 256 members × a few devices is cheap. It gives instant delivery and correct unread counts.

**Why creator channels use fan-out on read:** suppose Priya posts in a channel with 100,000 members. Fan-out on write means 100,000 inbox updates and up to 250,000 device deliveries **for one message**. If 2,000 fans each reply, it is about 700 million. This is the [celebrity problem](#sd-case-news-feed) again, so we use the same answer:

1. Messages are saved once, in the channel's conversation (partitions split into buckets).
2. Members who are **viewing the channel now** join a **pub/sub group** for it on their gateway. Only they get live packets.
3. Everyone else sees a channel badge when they open the app, calculated from `lastSeq` compared with their cursor. They may get a push for **creator** posts only (not every fan reply).
4. Fan replies pass through **slow mode** (one reply per member every 30 seconds), **rate limits** and **automatic moderation** (content checks) before they are saved.
5. A busy channel uses a **single writer per channel** for sequence numbers. All its messages go to one Message service partition, chosen by consistent hashing on `conv`. With hundreds of replies a second, optimistic concurrency would fail and retry all the time.

> **Boundary check:** with fan-out on read, unread counts in channels are only **rough** ("new posts", not "1,284 unread"). A single writer also limits one channel's write speed to what one partition owner can do. Slow mode keeps fans under that limit.

**Edge cases and exceptions:**

- **A group that grows past the limit.** Move it to the channel model as a clear, one-way change, with a system message. Do not do it silently in the middle of a chat. For example, when member 257 wants to join, everybody first sees a message about the change.
- **A fan in 500 channels.** Calculating 500 badges when the app opens is expensive. Calculate badges only for recently opened channels, and show the others when needed.

> **Mini-challenge:** at what group size would you change from fan-out on write to fan-out on read? Write the cost formula: members × average devices × messages per minute. Compare it with your delivery budget. (Many real products draw the line somewhere between hundreds and a few thousand members.)

<details><summary>Answer</summary>

With illustrative numbers:

- A 256-member group × 2 devices × 20 messages a minute = 10,240 deliveries a minute, about **170 a second**: cheap.
- A 5,000-member group at the same speed is about **3,300 a second** for one chat, plus 5,000 inbox updates per message.

If your delivery budget per conversation is, say, 1,000 a second, the limit is between these two. Choose it from your own numbers. Switch when the group is created or at a member count, never in the middle of a busy moment.

</details>

### Deep dive 6 · Presence without storms

Presence looks very simple ("is she online?"), but it causes more outages than messages do.

"It is one small dot," says Rajesh. "How can a dot bring us down?"

"15 million devices report it every 30 seconds," says Suresh. "And their friends want to know at once."

**The everyday analogy:** fire wardens in an office, one per floor. Employees do not all shout "still here!" to reception every 30 seconds. Instead, each warden reports "my floor is here" every 10 seconds. If a warden goes silent, the whole floor is treated as gone. But users move faster than employees. Within seconds, they appear on another floor, which means on another gateway.

**Simple (naive) presence:** write `presence:{user} = online` on every heartbeat, and tell all friends about every change. With 15M connections that ping every 30 s, this is 500,000 writes per second. A gateway crash then creates a storm of offline and online messages.

**PulseStream presence, in plain English:**
1. **Heartbeats stay on the gateway.** The gateway knows which of its connections are alive.
2. Each gateway renews one key, `node:{gatewayId}`, every 10 seconds, with a 30-second TTL. For all gateways, that is 300 writes every 10 seconds, not 500,000 per second.
3. When a user connects, the gateway writes `presence:{user} = { status: online, node: gw-17, since }` **once**.
4. To answer "is this user online?", the service checks `presence:{user}` **and** that its `node:` key still exists. If gateway 17 crashed, its node key expires within 30 seconds. Then all its users show as offline automatically, with **no mass writes**.
5. On disconnect, the gateway waits a **grace period** (say 20 seconds) before it marks the user offline. A phone that changes from Wi-Fi to 4G reconnects in that time, so nobody sees "offline, online".
6. **Last seen** is written on disconnect (after the grace period), to the minute.

This is one user's presence, as the server sees it:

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
- Not all friends. Only friends who are **looking now** at a screen that shows presence (the chat list or a conversation). The app subscribes to presence for the \~20–50 people on screen, and stops when they scroll away.
- The server removes users who hide their status, or who blocked the viewer.
- Updates are **combined** for each viewer: at most one presence batch every few seconds.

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
| Write on every heartbeat | \~500,000 | Users look online until their TTL ends; storm on reconnect | High but expensive |
| Write on connect/disconnect only | \~Rate of connects and disconnects | Users of a crashed gateway look online for ever | Wrong after crashes |
| **Connect/disconnect + node liveness + grace period** | Connect/disconnect rate + \~30 node renewals/s | Users change to offline within \~30 s, without a write storm | Good, cheap |

> **Production war story:** there was a second presence storm, not the gateway crash in the opening story. The cause was a reasonable-looking handler: "mark everyone offline when the gateway disconnects them". A rolling deploy (updating servers in steps) of 30 gateways created 30 waves of 50,000 offline-then-online events. **Lesson:** presence changes must be **debounced** (wait a short time before reporting), and liveness should depend on the **gateway**, not on each user.

**Worked example: `gw-17` crashes with 50,000 users.**

- Simple design: 50,000 "offline" messages, then 50,000 "online" ones as users reconnect, each sent to every watching friend.
- PulseStream's design: no writes at the crash. Within 30 seconds the `node:gw-17` key expires. By then most users have reconnected elsewhere and written a new `presence:` entry. Friends looking at the chat list see no change at all.

> **Boundary check:** after a crash, presence can be wrong for up to the node TTL (30 seconds). After a normal disconnect, "offline" appears 20 seconds late. That is the cost of avoiding storms, and it is a fair cost for a small status dot.

**Edge cases and exceptions:**

- **A user on two gateways.** `presence:{user}` stores only one node. If that node dies while the user's tablet is still connected to another gateway, the answer is wrongly "offline". So check `conn:{userId}` for **any** live node before answering "offline".
- **A user hides their status while connected.** Send "offline" to current viewers at once. Do not wait for their next batch.

### Deep dive 7 · Typing indicators

Typing indicators are completely temporary, so treat them that way:
1. The client sends `typing: start` at most once every 3 seconds while the user types. It sends `typing: stop` when the message is sent or typing pauses.
2. The gateway passes it to the Delivery router, which sends it only to the **live** connections of the other people.
3. Nothing is saved. Nothing is retried. Nothing is pushed to offline devices.
4. Receivers remove the indicator after 6 seconds if nothing new arrives (in case `stop` was lost).
5. In groups, show "Raju and 2 others are typing". Creator channels have no typing indicators.

> **Aha!** Knowing what **not** to make reliable is part of design. Saving, retrying and storing typing indicators would cost real money and give users nothing.

> **Boundary check:** a typing indicator can be wrong for up to 6 seconds (a lost `stop`), and can arrive **after** the message itself. The app should remove it as soon as a message from that user arrives.

### Deep dive 8 · Media messages

Media never goes through the WebSocket or the Message service.

**The everyday analogy:** you do not give a sofa to the postman. A courier takes it straight to a store room. Then you post a note: "your sofa is at store room 7, collect it with this slip".

1. The client calls `POST /v1/media/upload-url` with the content type and size.
2. The Media service checks limits (size, type, sender's rate) and creates a `mediaId`. It returns a **user delegation SAS URL** for a new blob: a short-lived link that can only write ([Chapter 10](#sd-data-pipelines)).
3. The client uploads straight to **Blob Storage** (videos in chunks, so an upload can continue after a break).
4. A "blob created" event (Event Grid) starts processing: malware (virus) scan, content safety check, thumbnail and small preview, removal of metadata (such as GPS location in photos).
5. The client sends the chat message with `mediaId` (not the file). Receivers get media through **Front Door / CDN**, using short-lived signed URLs that check they are in the conversation.
6. Lifecycle rules move old media to cool and cold (cheaper) tiers. Deleted messages delete their media.

The file and the message take different routes:

```mermaid
flowchart LR
  app["Raju's app"] -->|"1 ask for an upload URL"| media["Media service<br/>limits, mediaId"]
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
| Upload through the chat API | Simple | Gateways and APIs carry gigabytes; very bad at large scale |
| **Direct-to-Blob with SAS + async processing** | API stays small; uploads can continue after a break; CDN delivery | More steps; must check membership on download |

**Edge cases and exceptions:**

- **The upload works, but the message is never sent** (the app crashed). The file belongs to nothing (an orphan). Mark uploads as "unattached", and delete them after a day with a lifecycle rule.
- **The message arrives before processing ends.** Show a "processing" box, and send the thumbnail when the scan passes. Never show files that were not scanned.
- **A leaked SAS URL.** It can only write, to one blob, and expires in minutes. Keep it that way. Never give out a SAS for a whole container, or one that can read and write.

### Deep dive 9 · Message storage and tiering

**Hot storage:** Cosmos DB `messages`, hierarchical partition key `/conv` + `/bucket` (month). Reads are almost always "the newest page of one conversation". That is one partition and an index range on `seq`.

**Why time buckets?** A long-running group chat or creator channel collects millions of messages. A logical partition has a size limit (check current Cosmos DB limits), and one hot partition limits speed. Monthly buckets keep partitions small. They also separate hot data (this month) from warm data (older months).

**Tiering, in plain English:**
1. A background job (using the change feed or a scheduled scan) copies messages older than 90 days to **compressed archive files in Blob Storage**. There is one file per conversation per month (Parquet or compressed JSON lines).
2. After the copy is checked, the hot documents expire through TTL.
3. When a user scrolls past the hot period, the History service fetches the archive file for that month and caches it.
4. Deletes ("delete for everyone") are saved as **tombstones** (delete markers) in a small fast index. Archived copies are filtered when read, and rewritten later.

| Storage choice | Pros | Cons | Verdict |
|---|---|---|---|
| **Cosmos DB, partitioned by conversation** | Steady low delay; global distribution; TTL; change feed | RU cost at high write rates; you must plan partition sizes | Hot tier |
| Wide-column store (Cassandra style: Cosmos DB for Apache Cassandra or Managed Instance for Apache Cassandra) | Very good for data that is mostly added, in time order; proven for very large chat systems | Harder to operate; fewer query options | Strong choice at extreme scale |
| Azure SQL | Well known; transactions | Sharding at this scale is hard work | Fine only for small products |
| **Blob archive** | Cheapest per GB | First read is slow | Cold tier |

> **Real-world note:** large chat companies have written publicly about moving message storage between wide-column databases, as they grew from billions to trillions of messages. The pattern is always the same: **partition by conversation, order by a sequence or time-sortable ID, keep hot data small**.

**Worked example: Raju scrolls back a year.** The first 90 days come from Cosmos DB, in tens of milliseconds per page. Then the History service gets the archive file for that month from Blob Storage, maybe a few hundred KB compressed.

It decompresses it and caches it. The first older page takes clearly longer. The rest of that month is instant.

> **Boundary check:** archiving changes **where** data is stored, not who may see it. Deletes, blocks and legal holds (data you must keep by law) must apply to the archive too. For example, a message that Raju deleted for everyone must not come back when the seller scrolls to last year. That is why the tombstone index exists.

### Deep dive 10 · Search in chat (brief)

"Raju wants to find a pickup address in an old chat," says Rajesh. "Can he just search for it?"

"Yes, but who does the searching?" you ask. "The server cannot search what it cannot read."

- **Search on the server** (when messages are not end-to-end encrypted): send new messages through the change feed into Azure AI Search. Keep a search index **per user**, with security filters on conversation membership ([Semantic search and vector stores](#azure-semantic-search)). Index only text, never media.
- **Search on the device** (when they are encrypted): the app indexes messages on the phone.
- In both cases search is **eventually consistent**: a new message may take a few seconds to show in search. That is fine.

> **Boundary check:** an index per user stores a group message once for each member. For a 256-member group that is 256 index entries per message. So many teams index per **conversation**, and filter by membership when someone searches.

### Deep dive 11 · End-to-end encryption, and what it costs

**The everyday analogy:** a locked box that only the receiver's key can open. The post office carries it, keeps it, and knows who sent it to whom. But it cannot open it.

With **end-to-end encryption (E2EE)**, only the devices of the people in the chat can read messages. The server saves and passes on ciphertext (the encrypted text). The widely used **Signal protocol** works roughly like this:

1. Each device creates long-term identity keys and a set of one-time **prekeys**. It uploads the **public** halves to the server.
2. To start a conversation, the sender gets the receiver device's public keys. It runs a key agreement (X3DH) to create a shared secret, even if the receiver is offline.
3. Every message moves a **double ratchet** forward: the keys change with each message. So a stolen key cannot open past messages (forward secrecy), and the chat becomes safe again after a key was stolen.
4. Each device of a user counts as a separate receiver. So with several devices you encrypt once per device (or use a sender-key method in groups).

**What E2EE stops or makes harder:**

| Capability | Without E2EE | With E2EE |
|---|---|---|
| Server-side search | Easy | Not possible; on-device only |
| Finding spam and abuse in message content | Possible | Only from metadata (data about the message), plus user reports that include the decrypted messages |
| New device sees old history | Server sends it | Needs encrypted backups or device-to-device transfer |
| Moderation (content checking) of large public channels | Possible | Very hard |
| Legal and trust position | Provider can read messages | Provider cannot read messages |
| Complexity | Low | High (key management, device verification, groups) |

"Then encrypt everything," says Rajesh. "Who can be against privacy?"

"I'm not against it," says Amit. "But who finds the scammer in a channel with 100,000 fans, if nobody can read it?"

**PulseStream's decision:**

- E2EE for **1:1 DMs and small groups**, where privacy matters most.
- **Creator channels have no E2EE.** They are partly public and need moderation. Nobody expects a 100,000-member channel to be private.

Users see a clear label for each type. An abuse report from an E2EE chat includes the reported messages, decrypted by the reporter's device, with their consent.

> **Watch out!** Even with E2EE, the server sees **metadata**: who talks to whom, when and how often. For example, it knows that Raju wrote to one seller at 21:40, but not what he wrote. Log as little as possible, and keep it for a short time. Privacy is not only about content.

**Edge cases and exceptions:**

- **Lost phone, no backup.** The history is gone. The design works this way on purpose. Offer encrypted backups, and explain the choice clearly during setup.
- **Someone leaves a group.** The group keys must be changed (rotated), so the person who left cannot read new messages. In big groups, this is real work at every membership change.

### Deep dive 12 · Abuse and spam controls

Buyer–seller chats around Drops attract many scams. Controls, cheapest first:
1. **Message requests:** messages from people you do not follow go to a "Requests" folder, with no receipts or presence, until you accept.
2. **Rate limits:** per sender per minute. Stricter for new accounts and for messages to people who do not follow them (token buckets in Redis, [Chapter 8](#sd-resilience)).
3. **Link controls:** URLs are checked against lists of bad sites. Risky links get a warning page first. New accounts cannot send links at all.
4. **Behaviour signals:** many first messages to strangers in a short time, the same text to many users, or many blocks against someone lead to limits and review.
5. **Content checks** (channels without E2EE): automatic safety checks of text and images before they are saved in creator channels.
6. **Block and report:** the Message service enforces a block on the server. Messages from the blocked user to you are silently dropped.

**The everyday analogy:** a good doorman at a club. Regular guests walk in, new guests are checked, troublemakers are quietly turned away. The doorman never needs to read anyone's diary.

"Look at this account," says Suresh. "200 first messages to strangers in five minutes. Do I block it?"

"Please don't," says Rajesh. "That is Priya. She is writing to her buyers after a Drop."

> **Boundary check:** behaviour signals also catch honest sellers. For a few minutes, a good seller looks exactly like a scammer. Give verified sellers higher limits, instead of relaxing the rules for everyone.

### Live comments: drop early and group close to viewers

In a huge live stream, comments arrive faster than anyone can read them. If 40,000 arrive each second and a viewer can read about 10, sending all of them is waste. The numbers are for illustration.

A radio host with a thousand calls doesn't play them all. She picks a few, so listeners can follow.

So decide what to drop, on purpose, and do it early:

1. Block spam and repeats when they arrive.
2. For each stream, pick only as many comments as a screen can show.
3. Always keep important ones: the creator's, moderators', and the viewer's own.
4. Send them in small groups, for example once or twice a second, not one packet each.
5. Show totals, such as reactions, as one number.

Distance and queues matter too. With millions of viewers, don't let one region hold every connection. End connections near the viewers. Send each group once to each region, and let gateways there copy it to their own viewers.

```mermaid
flowchart LR
  C["Comments"] --> P["Picker for the stream"]
  P -->|"one copy per region"| R["Regional gateway"]
  R --> V["Viewers nearby"]
```

Dropping is fine for live comments. It is not fine for private messages or payments. Store comments separately if moderators or replays need them all.

The common mistake is a queue that grows until comments arrive a minute late. Old live comments should be thrown away.

### Prove the whole path with one load test

Fixing gateways, storage and push one by one doesn't prove that they work together. A chat message passes through all of them, and the slowest one sets the limit.

A relay team doesn't practise only alone. The handover is where the baton falls.

Test like this:

1. Write the target from the expected event: connected users, messages per second, the busiest minute.
2. Write what "good" means, such as time from send to screen, and no lost saved messages.
3. Simulate real behaviour: connect, send, read, go offline, come back.
4. Include one very busy group, not only even traffic.
5. Raise the load step by step, hold the peak, then cause one failure, such as a lost gateway.
6. Watch the reconnect wave and the time until queues are empty again.

Run it early enough to fix what you find and test again. Watch every step, not only the total. Put one ID on each test message, so you can see where it waits or gets lost. At the end, compare the messages sent with the messages received. A fast test that loses some has failed.

Use a test environment sized like the real one, or say clearly what differs. Warn the owners of shared services, such as push providers, and replace them with a stand-in that is just as slow.

The common mistake is a load generator that only sends and never receives, so fan-out is never tested.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

"What breaks first?" asks Meera. She means the **bottleneck**, the part that limits the whole system.

"Read the last column," says Suresh. "In many rows the messages are safe, because we saved them before we pushed them."

| Failure or bottleneck | What happens | Mitigation |
|---|---|---|
| A gateway crashes | 50,000 users disconnected; live packets lost | Save-first design; clients reconnect with random delay and sync by `afterSeq`; presence through node TTL |
| Reconnect storm after a short regional failure | Token checks and sync overload | Random, growing delays (jittered exponential backoff); cache tokens; sync only the newest page per conversation |
| Redis registry shard down | Router cannot find connections | Replicas with fast failover; use push notification instead; sync repairs |
| Hot conversation (viral creator channel) | Fights over sequence numbers; partition throttling | Single writer per channel; slow mode; buckets; show only some replies in the app |
| Cosmos DB throttling (429) on a partition | Sending suddenly becomes slow | Retry with backoff in the Message service (client sees "pending"); good partition design; autoscale RU |
| Push provider outage | Offline users are not notified | Messages are safe; users see them when they next open the app; retries with backoff |
| Conversation across regions | Higher delay | A home region per conversation; gateways forward to it ([Chapter 11](#sd-multi-region)) |
| Clock skew (server clocks differ) | Messages shown in wrong order (the Pune bug) | Order by `seq`; time is only for display |

> **Mini-challenge:** the Redis shard with the connection registry fails over and is not available for 20 seconds. Do sends fail? What does Raju notice?

<details><summary>Answer</summary>

Sends still work, because the send path writes to Cosmos DB, not to the registry. The Delivery router cannot find live connections, so it uses push instead (or waits and retries briefly). Raju sees messages arrive a little late, or through a notification, and sync fills any missing ones. This is where "save first" helps.

</details>

### Multi-region

Each conversation has a **home region**, where its sequence numbers are given. Usually it is the region of the person who created it.

"Why can't every region give numbers?" asks Meera. "Raju is in India, and the seller is in Europe."

"Then both regions could give out number 183," says Nisha. "One conversation needs one place that counts."

- Gateways in every region accept connections.
- If Raju in India sends to a conversation whose home is Europe, the send is forwarded to the European Message service.
- Reads come from local Cosmos DB replicas.

So ordering stays simple (one region writes each conversation), and users still connect to the nearest gateway. Moving a conversation's home region is a rare, planned migration. [Chapter 11](#sd-multi-region) explains why multi-region writes with last-writer-wins (the latest write replaces others) would be wrong for a message sequence.

### Scaling to 10× (150M concurrent connections, 550k messages/s)

- **Gateways:** \~3,000 instances. The number of connections per instance now affects cost a lot. Tune buffers, use a compact message format (binary instead of JSON), and measure.
- **Registry:** split the connection registry by `userId` across several Redis clusters. Keep caches on each gateway for users with many devices.
- **Message service:** split by `conv` with consistent hashing. Most conversations are quiet.
- **Storage:** for inactive conversations, shorten the hot period to 30 days. Compress the archive strongly.
- **Receipts and presence:** combine more. By default, show presence only for close friends.

## The Azure blueprint

One choice here is bigger than all others: rent the WebSocket servers, or run them yourself.

### Managed vs self-managed WebSockets

| | **Azure Web PubSub** | **Azure SignalR Service** | **Self-managed gateways on AKS** |
|---|---|---|---|
| What it is | A managed WebSocket service with a simple pub/sub API, groups and user channels; any client protocol | Managed scaling for ASP.NET Core SignalR apps | Your own ASP.NET Core / Kestrel WebSocket servers |
| Protocol control | Raw WebSockets or its subprotocols | SignalR protocol (hubs) | Total |
| Connection scale | Grows by units; very large numbers need several resources (check current per-unit and per-resource limits) | Grows by units (check limits) | As many servers as you run |
| Operations work | Low | Low | High: deploys, drains, operating system tuning, capacity |
| Cost with very many connections | Per unit; can become expensive at tens of millions | Per unit | Only compute cost, but staff cost is real |
| Best for | In-app notifications, live hints, medium-size chat | Existing SignalR apps, dashboards | Very large chat with its own protocol and routing |

**PulseStream's choice:**
- **Chat (DMs, groups, channels): gateways they run themselves on AKS** (Azure Kubernetes Service). There are \~15M device connections, our own message protocol, and custom routing and presence logic. So owning the gateway is worth the extra work. Ritu's team runs it as a platform, with drains, autoscaling and load tests.
- **In-app notifications and feed hints: Azure Web PubSub** ([Case study 3](#sd-case-news-feed)). Here a managed service is simpler, and the scale per resource is fine.

A smaller company (under a few million connections at the same time) should usually **start with Web PubSub or SignalR Service**. Move only if cost, protocol or routing needs force you.

> **Boundary check:** "self-managed" is more than servers. It means being on call for drains, operating system limits, load tests and reconnect storms, for ever. PulseStream accepts this because Ritu's team already runs the edge. A team of five should not.

> **Why AKS for the gateways, and not Container Apps?** A gateway holds about 50,000 connections, so Ritu's team tunes the operating system and chooses the nodes. Container Apps gives no access to nodes or to the Kubernetes API. For a normal API, that's a relief. Here it's a wall. **I'd change when** the gateways need no special node settings, or nobody has time for cluster upgrades. [Duel in detail](#why-container-apps/h-container-apps-or-aks)

| Need | Azure service | Why |
|---|---|---|
| Routing to the nearest region | **Azure Traffic Manager** (DNS) or **Front Door** with WebSocket support (check current WebSocket support and idle timeouts on your tier) | Sends each device to the closest healthy region |
| Entry point in each region | **Azure Load Balancer** (L4, Standard) | Long-lived TCP connections; cheap; spreads load like least connections using health probes and scaling |
| WebSocket gateways | **AKS** node pools (or Container Apps at smaller scale) | Long-running processes, drains, custom tuning |
| Message, delivery, media, history services | **AKS** or **Container Apps** | Stateless (keep no user data), autoscaled |
| Connection registry, presence, node liveness, rate limits, pub/sub routing | **Azure Managed Redis** (clustered, zone-redundant) | Sets, hashes, TTLs, pub/sub |
| Messages, conversations, inbox, cursors | **Azure Cosmos DB for NoSQL** (hierarchical partition keys, autoscale, multi-region reads) | Per-conversation partitions, transactional batch, TTL, change feed |
| Media and archive | **Blob Storage** + **Event Grid** + **Front Door** | SAS uploads, async processing, CDN delivery, lifecycle tiers |
| Background work (search indexing, moderation, analytics) | **Event Hubs** (from the change feed) or **Service Bus** | Keeps less important work away from the send path |
| Offline push | **Azure Notification Hubs** | APNs and FCM through one API |
| Search | **Azure AI Search** (non-E2EE content only) | Per-user filtered indexes |
| Sign-in and secrets | **Microsoft Entra External ID** for customers, **managed identities**, **Key Vault** | No secrets in code; token check at connect |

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

- **AKS gateway pool:**
  - a separate node pool (group of servers) for gateways;
  - pod disruption budgets, so a deploy never takes down more than a few percent of connections at once;
  - a `preStop` hook (a step that runs before shutdown) that starts drain and reconnect;
  - HPA (automatic pod scaling) on **connections per pod** (a custom metric), not CPU.
- **Operating system and runtime tuning:** raise the limit of open files (file descriptors). Tune Kestrel limits for WebSocket keep-alive and buffer sizes. Load-test connections per server before you trust the "50,000 per instance" planning number.
- **Cosmos DB:** `messages` with hierarchical partition key `/conv` + `/bucket`; autoscale RU; TTL for the hot period. The change feed processor feeds archive, search and moderation. For writes, use the **regional** endpoint closest to the conversation's home region.
- **Redis:** every key has a TTL (`conn:`, `presence:`, `node:`); no sets that grow without limit; a pub/sub channel per gateway for live routing.

### Production guardrails

"Which of these boxes would have stopped the three parcels?" asks Rajesh.

"The second one," says Suresh. "A duplicate send returns the original `seq`. The seller sees one message and packs one parcel."

- [ ] Save first, then push. Live delivery may lose packets; sync must be exact.
- [ ] Every send has a `clientMsgId`; a duplicate send returns the original `seq`.
- [ ] Clients order by `seq`, never by time, and fetch missing messages automatically.
- [ ] Receipts are cumulative and combined; turned off in large channels.
- [ ] Heartbeats never leave the gateway; presence uses node liveness and a grace period.
- [ ] Clients reconnect with random, growing delays; gateways drain slowly.
- [ ] Large channels use fan-out on read, a single writer, slow mode and moderation.
- [ ] Media goes straight to Blob with a short-lived SAS; downloads check membership.
- [ ] Rate limits per sender, stricter for new accounts and strangers.
- [ ] No message content in logs; keep as little metadata as possible.

## Trade-offs we chose

"We run our own gateways for chat, but we rent Web PubSub for the in-app hints," says Amit. "One system would be simpler."

"Simpler, yes," says Ritu. "But chat has 15 million connections and its own protocol. The hints don't."

Read the **Rejected** column too. For example, polling worked for 50,000 people.

| Decision | Chosen | Rejected | Why |
|---|---|---|---|
| Transport | WebSockets | Polling; long polling | The server needs to push; polling cost 3.3M requests per second for nothing |
| Ordering | `seq` per conversation, given atomically | Timestamps; global order | Correct order without clocks; no single bottleneck for everything |
| Duplicates | Client message IDs as idempotency keys | Trusting the network | On mobile, you must retry |
| Live delivery | Redis pub/sub per gateway (may lose) + exact sync | Durable broker for every packet | The message is already saved; sync fills gaps cheaply |
| Receipts | Cumulative, combined | One receipt per message | \~90% less traffic, same user experience |
| Presence | Connect/disconnect + node TTL + grace period | Write on every heartbeat | No storms; correct after crashes |
| Groups | Write fan-out for small groups, read fan-out for creator channels | One method for all | Same celebrity maths as the feed |
| Storage | Cosmos DB by conversation + monthly buckets + Blob archive | One giant table | Partitions stay small; cheap history |
| Encryption | E2EE for 1:1 and small groups; not for creator channels | All or nothing | Privacy where people expect it; moderation where it is needed |
| Gateways | Run our own on AKS for chat; Web PubSub for in-app hints | Managed everywhere; own everywhere | Control at extreme scale; simple elsewhere |

## Interviewer follow-ups

These questions test your design. Answer each one aloud before you read on.

> [!TIP]
> Never order messages by time. Use the sequence number that each conversation gives.

**Follow-up 1: "A gateway node dies with 50,000 users on it. Walk me through the next 60 seconds."**

- Their connections close.
- Clients reconnect with random delays, spread over about 0–30 seconds. The load balancer sends them to other gateways.
- Messages sent to them in this gap are already saved. Live packets published to the dead gateway's Redis channel are lost, which is fine.
- On reconnect, each device sends its cursors and fetches everything with a higher `seq`.
- The dead gateway's `node:` key expires within 30 seconds. So presence shows those users offline, unless they have already reconnected. Then their new `presence:` entry points to a live node.
- There is no presence storm, because of the grace period.
- HPA adds capacity if the other gateways are now too full.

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

Because the unreliable step is delivery to a **device**, not to a gateway. A durable broker can make sure a gateway gets the packet. But the gateway's connection to a phone in a tunnel can still drop it.

You still need acks from devices and sync with cursors. Once you have them, the broker only adds delay and cost, with no extra guarantee. Brokers do belong in the side work (search indexing, moderation, analytics), where replay and separation help.

**Follow-up 3: "Two people send a message in the same 1:1 chat at the same millisecond. What happens?"**

1. Both Message service calls read `lastSeq = 182`.
2. Both try a transactional batch with `IfMatchEtag`.
3. One succeeds and gets 183.
4. The other fails the precondition, reads `lastSeq = 183` again, and succeeds with 184.

Both clients get their `sent` packets. Both messages are ordered 183 then 184 everywhere. The screen may show a different order from the order each person typed. This cannot be avoided and is fine: everyone sees the **same** order.

**Follow-up 4: "How do you show an unread badge across 300 conversations quickly when the app opens?"**

Read the user's `inbox` partition. Each conversation entry has `lastSeq`, and the device's cursor tells how many are unread (`lastSeq` minus `readUpTo`), shown up to "99+". One partition query returns the list, sorted by latest activity.

For small conversations, the Message service updates the inbox entry. For large channels, it is calculated only when needed, from the channel's `lastSeq`.

**Follow-up 5: "A user deletes a message 'for everyone' after it was delivered. How does that work, including offline devices and E2EE?"**

- The sender sends a **delete event** as a new message, with its own `seq`, that points to the target `seq`.
- All devices process events in order. So offline devices apply the delete during sync.
- The saved message is marked deleted (and its media is deleted). Archives are filtered with a tombstone index.
- With E2EE, the delete event is itself an encrypted control message. The server cannot check that devices removed the content, only that the instruction was delivered. Products usually say this honestly ("This message was deleted").

**Follow-up 6: "How would you add message reactions without exploding writes in large channels?"**

In 1:1 and small groups, reactions are small events with their own `seq` (so they sync like messages). In creator channels, reactions are **counted together** per message (sharded counters in Redis, saved to Cosmos DB from time to time).

Only the counts are pushed to viewers every few seconds. You never send each single reaction to 100,000 viewers.

**Follow-up 7: "Raju is in India and the seller is in Germany. Where is the conversation stored, and what latency does each see?"**

- The conversation's home region is where it was created (say Central India).
- Raju's sends go to the India Message service: fast.
- The seller's sends from Germany reach a West Europe gateway, which forwards them to the India Message service. This adds one round trip between regions, roughly 100–150 ms more.
- Both read from local Cosmos DB replicas.

If most messages of a conversation come from Europe, a background job can suggest moving its home region at a quiet time.

**Follow-up 8: "What would you change if the requirement were 'chat inside a live stream with 2 million viewers'?"**

That is a broadcast problem, not a chat problem.

- Use read fan-out to one pub/sub group per stream.
- Show only a **sample** of messages (a person cannot read 50,000 messages a second).
- Use strict rate limits and slow mode.
- Count reactions together.
- No receipts, no presence, short retention.
- Use strong automatic moderation.

Save messages for moderation and replay, but do not promise that every viewer sees every message.

## Check your understanding

**1. Why can live delivery through Redis pub/sub be lossy?**

<details><summary>Answer</summary>

Because every message is saved before it is pushed, and devices sync by `seq`. A lost live packet shows as a gap, and the device fetches it.

</details>

**2. What do `clientMsgId` and `seq` each do?**

<details><summary>Answer</summary>

`clientMsgId` is the idempotency key, made by the client and used again on retries. `seq` is the order, given by the server per conversation.

</details>

**3. A gateway crashes. Why is there no presence storm?**

<details><summary>Answer</summary>

Nothing is written at the moment of the crash. The gateway's `node:` key expires, presence reads check it, and the grace period hides users who reconnect quickly.

</details>

**4. Creator channel with 100,000 members: fan-out on write or on read?**

<details><summary>Answer</summary>

On read. Fan-out on write would mean up to 250,000 device deliveries for each message.

</details>

**5. Two users send in the same millisecond. Who gets 183?**

<details><summary>Answer</summary>

The batch that commits (saves) first. The other fails its ETag check, reads again and gets 184. Everyone sees the same order.

</details>

**6. 200,000 concurrent connections, a team of six. Web PubSub or self-managed gateways?**

<details><summary>Answer</summary>

Web PubSub (or SignalR Service). Move only when cost, protocol or routing forces you.

</details>

## Key takeaways

1. **Chat is first a connection problem.** Plan for millions of connections, heartbeats and reconnect storms before you think about messages.
2. **Save first, then push.** Live delivery may lose packets, because sync by sequence number is exact.
3. **Two IDs:** `clientMsgId` for idempotency, `seq` per conversation for order. Never order by time.
4. **Giving numbers atomically inside the conversation's partition** gives an order with no gaps, without a locking service.
5. **Cumulative, combined receipts** carry the same information with much less traffic.
6. **Presence depends on gateway liveness with a grace period**, not on every heartbeat.
7. **Small groups and creator channels are different systems**: fan-out on write or on read. It is the celebrity problem again.
8. **E2EE is a product decision with real costs** for search, moderation and history on several devices.
9. **Managed or self-managed gateways** is a choice between scale and control. Start managed; move when the numbers force you.

## Next steps

- [Case study 5 · Video upload and streaming](#sd-case-video)
- [Chapter 9 · IDs, locks, consensus and clocks](#sd-coordination)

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
