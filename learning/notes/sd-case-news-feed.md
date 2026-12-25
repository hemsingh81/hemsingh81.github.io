---
title: Case study 3 · Notifications and news feed
track: System Design
date: 2026-12-01
summary: Design PulseStream's home feed and notification system for 100 million daily users, from fan-out on write vs read and the celebrity problem to ranking, cursors, deletes, multi-channel delivery, digests, quiet hours and the Azure blueprint.
---

A creator posted 38 minutes ago. 40 million people follow her, and her own mother can't see the post. After this page, you can design a feed that stays fast even for the biggest creators. You can also design notifications that reach people once, and not in the middle of the night.

## Learning objectives

After reading this page, you'll be able to:

- Compare fan-out on write, fan-out on read and a mix of both.
- Solve the celebrity problem.
- Page through a changing feed without duplicates or skips.
- Design notifications that are never repeated and respect quiet hours.

## In short

The home feed (the list of posts on the first screen) and the notification system look like one feature. They are two different systems.

- The **feed** answers "what should Raju see when he opens the app?". It must answer in under 200 ms, a billion times a day.
- The **notification system** answers "should we disturb Raju now? On which channel (push, email, SMS)? How?". It does this millions of times a minute.

If the feed is wrong, the app feels dead. If notifications are wrong, users turn them off forever.

This case study builds both for 100M DAU (daily active users):

- a **hybrid fan-out feed** (a mix of two ways to deliver posts) that works even for Priya's 40 million followers;
- a **notification pipeline** (a chain of processing steps) on Azure. It has user settings, duplicate removal, digests (summaries), rate limits (a cap on how often), quiet hours and delivery per channel.

> **Related tracks:** [Databases in Depth: Ch 8 · Advanced Cosmos DB modelling and consistency levels](#db-cosmos-modeling).

## Words you need

- **Feed / timeline:** the list of posts a user sees.
- **Fan-out:** copying one post to many followers' lists.
- **Fan-out on write (push):** make the copies when the post is created.
- **Fan-out on read (pull):** collect the posts when the user opens the app.
- **DAU:** daily active users.
- **QPS:** queries (requests) per second.
- **p99:** 99 out of 100 requests are at least this fast.
- **Cache:** a fast, temporary copy of data. Redis is a popular one.
- **Cursor:** a bookmark that says where the next page starts.
- **Idempotent:** safe to repeat. Doing it twice has the same result as once.
- **Queue / topic:** a waiting line of messages. Workers take messages from it.
- **Outbox:** a table where you save "messages to send" together with your data.
- **Digest:** one summary message instead of many small ones.
- **Change feed:** a live list of changes that a database gives you.

## The story

It is 19:38 on a Monday. Rajesh holds his phone across the table so you can read it. It is a message from Priya's manager: "She posted 38 minutes ago. Her own mother can't see it. Is the app broken?"

Behind him, a graph shows the fan-out lag (how far behind delivery is). It keeps going up. Amit does not look up. "It's not broken. It's still delivering. Forty million timelines, and it's about a third of the way through." Nobody likes to hear "still delivering".

It is year 5. PulseStream has just reached **100 million daily active users**. In month 6, Amit built the home feed as one SQL query:

```sql
SELECT TOP 20 p.* FROM Posts p
JOIN Follows f ON f.CreatorId = p.AuthorId
WHERE f.FollowerId = @userId
ORDER BY p.CreatedAt DESC;
```

At 10,000 users it was instant. At 100 million it fails badly. Today the query runs behind many caches, materialised views (saved query results) and a "temporary" Redis layer. Nobody fully understands it. Three things happened in one week:

- **Monday, 19:00.** Priya, with 40 million followers, posted a preview of her Saturday Drop. The fan-out workers started to write her post into 40 million timelines. Thirty-eight minutes later, followers in Mumbai opened the app and still did not see it. Her manager messaged Rajesh directly: "Is the app broken?"
- **Wednesday, 23:30.** A marketing push for the Drop went to everyone. Users in Pune got it at 11:30 p.m. A retry sent the batch again, so Raju got **three** identical "Drop starts Saturday!" pushes in one minute. He turned notifications off. So did 400,000 other people that night.
- **Friday, 08:00.** A creator deleted a post that had a wrong price. It stayed visible in feeds for nine hours. The reason: the deleted ID was cached in 2 million timelines.

Meera, the CTO, calls you into a room with Amit and Suresh, the SRE lead. (SRE means site reliability engineering: keeping the system running.)

"We added the feed and notifications later, without much thought," Meera says. "Now they are the two features that decide if people come back. Design them properly. You have the whiteboard until Thursday."

> **Aha!** A feed is a **read-heavy** system (many more reads than writes). It also hides a **write amplification** problem: one post can mean millions of writes. Notifications are a **write-heavy, side-effect** system (each send affects a real person), so users see every duplicate. They need different designs, and they should be different services.

## Step 1 · Requirements

"Can't we just write 'fast'?" asks Rajesh.

"Fast for what?" you ask. "A post from Priya may be a minute late. A login alert may not."

**In plain English:** requirements are the promises the system makes. You write them before you draw any box. Here they are about three things:

- **time:** how fresh is the data?
- **truth:** deleted means gone.
- **restraint:** never twice, and never at 3 a.m.

**The everyday analogy:** a wedding caterer asks questions before ordering rice. How many guests? How many vegetarians? When do the speeches end? But wedding guests arrive once. PulseStream's guests arrive a billion times a day.

### Functional requirements

**Home feed**
1. A user sees a feed of posts from creators they follow, plus some recommended posts. The order is ranked (best first), not only newest first.
2. The first page loads fast. The user can scroll forever, with no repeated posts and no skipped posts.
3. New posts from followed creators appear within seconds for most creators. Even for the biggest celebrities, they appear within about a minute.
4. Deleted or edited posts quickly disappear or update everywhere.
5. The system always respects blocks, privacy settings (followers-only, close friends) and muted creators.
6. Online users see a small "New posts" button without refreshing.

**Notifications**
1. These events can cause notifications: likes, comments, follows, mentions, new posts from favourite creators, Drop reminders, order updates and security alerts.
2. Channels: mobile push (iOS and Android), in-app (bell icon and live pop-up), email, and SMS (only for security and payment events).
3. Users choose their settings for each category and each channel.
4. Similar notifications are grouped ("Raju and 2,341 others liked your video").
5. The system respects quiet hours and time zones. Critical messages (security, payments) are the exception.
6. The user sees each notification **at most once per device**. The system records sent, delivered and opened.

### Non-functional requirements

| Requirement | Target |
|---|---|
| Feed first page latency | p99 under 200 ms server-side |
| Feed availability | 99.95% (a degraded feed beats no feed) |
| Freshness for normal creators | under 5 seconds |
| Freshness for celebrities | under 60 seconds |
| Notification latency, critical | under 5 seconds end to end |
| Notification latency, social | under 60 seconds |
| Notification latency, marketing | scheduled, can be staggered over minutes |
| Duplicate notifications | effectively zero visible to users |
| Durability (not losing data) | never lose a critical notification; under extreme load, social ones may be dropped, but never duplicated |

"Can we really drop a like?" asks Amit.

"Under extreme load, yes," says Suresh. "Nobody calls me at night about a missing like. A missing login alert is different."

### Out of scope

- The video upload and transcoding (format conversion) pipeline ([Case study 5](#sd-case-video)).
- How the ranking model is trained. We only design how it is used live.
- Direct messages ([Case study 4](#sd-case-chat)).
- Ads auction and billing.

#### Turning a wish into a number

"Within seconds" is a wish, not a number. If a friend's post is five minutes late, nobody notices. When a Drop preview was 38 minutes late, the CEO heard about it. So we split the promise:

- under 5 seconds for normal creators (push);
- under 60 seconds for celebrities (pull plus a hint).

These two numbers decide the design in Deep dive 1.

> **Boundary check:** "at most once per device" is about what the user **sees**. You cannot stop every rare duplicate inside a provider. Instead, you make your own sends idempotent (safe to repeat), and the app ignores an ID it has already shown. Also, 99.95% still allows about 22 minutes of downtime a month. That is why we say "a degraded feed beats no feed": a weaker feed is better than none.

**Edge cases and exceptions:**

- **Critical meets quiet hours.** Critical wins. So the list of critical types must be short, and someone must own it. If not, every team will call its promotion critical.
- **Durability versus duplicates.** For a login alert, sending twice is better than losing it. For a like, it is the opposite. Write this difference down. It drives Deep dives 9 and 10.

> **Mini-challenge:** Rajesh asks for "every notification within one second, always". Which row do you say no to, and what do you offer instead?

<details><summary>Answer</summary>

The marketing row. Sending a 40-million-follower reminder in one second means tens of millions of pushes in one second. That is far more than push providers accept. It also creates your own traffic flood when people tap and come back (Deep dive 11). Offer three promises:

- critical under 5 seconds;
- social under 60 seconds;
- campaigns (planned mass messages) within a 10-minute window before the Drop.

</details>

## Step 2 · Back-of-the-envelope

Watch the delivery work in this estimate. It grows much faster than the other numbers.

We show every assumption, so you can change it in an interview. See [Numbers every engineer should know](#sd-numbers) for the method.

**The everyday analogy:** before a Diwali party, you do not count grains of rice. You count guests, guess plates for each, then check the fridge. The fridge is usually the surprise. Here, reads are the food and Redis memory is the fridge.

### Feed reads

- 100M DAU. Each user opens the feed about **10 times a day**, and reads about 2 pages each time.
- Feed page requests per day = 100M × 10 × 2 = **2 billion**.
- Average QPS = 2,000,000,000 ÷ 86,400 (seconds in a day) ≈ **23,000 QPS**.
- Peak (evening plus a Drop) ≈ 3× average ≈ **70,000 QPS**.

### Posts written

- About 5% of DAU post something each day. That is 5M posts. Some creators post several times, so we use **10M posts a day**.
- Average write QPS = 10,000,000 ÷ 86,400 ≈ **116 posts per second**. Peak ≈ **600 per second**.

### Fan-out amplification

Here feeds become expensive.

- Follower counts are very uneven. The **median** (middle) user has 150 followers. Creators pull the **mean** (average) up.
- Assume pure push (write every post into every follower's timeline). Average fan-out per post ≈ 300.
- Timeline inserts per day = 10M × 300 = **3 billion**.
  - That is about **35,000 inserts per second** on average.
  - At peak it is **150,000+ per second**.
- **Priya alone:** one post × 40M followers = **40 million inserts**.
  - Her share of the worker pool does 50,000 inserts per second.
  - 40,000,000 ÷ 50,000 = **800 seconds ≈ 13 minutes**.
  - In real life, workers also competed for resources. So on Monday, only about a third was done after 38 minutes.

"300 inserts for an average post," says Amit. "The workers can do that."

"Yes, but nobody calls me about the average post," says Suresh. "They call me about Priya's."

> **Aha!** The **tail** (the few extreme cases) is the real problem. A design sized for the average creator fails on 0.01% of creators. Those creators drive 30% of engagement (likes, views and comments).

### Timeline cache memory

- Keep a cached timeline only for users active in the last 30 days: say **200M users**.
- Each timeline keeps the newest **300 entries**, as post ID (8 bytes) + score (8 bytes).
- Raw size = 200M × 300 × 16 bytes = **960 GB**.
- A Redis sorted set uses extra memory for each element (skip list plus hash). A safe planning number is **3–4×** the raw size. So we need about **3–4 TB** of Redis memory. That is a sharded cluster (data split over many servers), not one machine.

"The data is less than one terabyte," says Meera. "Why do you ask for four?"

"Because Redis must also keep every list sorted," says Nisha. "That costs more memory than the data itself."

### Post metadata storage

- 10M posts a day × 1 KB of metadata = **10 GB a day**.
- Five years = 10 GB × 365 × 5 ≈ **18 TB**. This is before replicas (copies) and indexes. Video files are separate (Blob Storage, [Case study 5](#sd-case-video)).

### Feed bandwidth

- One page = 20 items × ~1 KB JSON = **20 KB**. Images and video come from the CDN (servers close to the user), not the API.
- Peak egress (data going out) = 70,000 × 20 KB = 1.4 GB/s ≈ **11 Gbps** from the feed API. That is a lot, but fine when spread over many instances.

### Notifications

- Candidate events per day (likes, comments, follows, new posts from favourites, Drop reminders): about **3 billion**.
- After user settings, grouping and rate limits, about **600 million notifications are sent a day**.
  - Average = 600,000,000 ÷ 86,400 ≈ **7,000 per second**.
- Channel mix: push 75%, in-app 20%, email 4.9%, SMS 0.1%.
- **The Drop reminder blast:** Priya's Saturday Drop reminder goes to 40M followers.
  - To deliver it within 10 minutes: 40,000,000 ÷ 600 s ≈ **67,000 pushes per second** for one campaign.
  - That is almost 10× the average rate.
  - It needs scheduling and spreading out over time, not just more power.
- Notification log for the bell icon: 600M a day × ~500 bytes = **300 GB a day**. Keep 90 days hot (ready for fast reads) ≈ **27 TB**, with TTL (automatic expiry).

The notification numbers as a funnel: most candidates are never sent. Most of what is sent is push.

```mermaid
flowchart LR
  ev["About 3 billion<br/>candidate events a day"] -->|"preferences, grouping,<br/>rate limits"| sent["About 600 million<br/>sent a day"]
  sent -->|"75%"| push["Push"]
  sent -->|"20%"| inapp["In-app"]
  sent -->|"4.9%"| email["Email"]
  sent -->|"0.1%"| sms["SMS"]
```

| Quantity | Estimate |
|---|---|
| Feed reads | 23k QPS average, 70k peak |
| Post writes | 116/s average, 600/s peak |
| Timeline inserts (pure push) | 35k/s average, 150k+/s peak |
| Timeline cache | 3–4 TB Redis |
| Post metadata | ~18 TB over 5 years |
| Notifications sent | ~7k/s average, 133k/s campaign bursts |
| Notification log | ~27 TB hot (90 days) |

#### Stress-testing the assumptions

Change one guess at a time and see what changes (illustrative):

| Change | New result | Consequence |
|---|---|---|
| Feed opens a day: 10 → 20 | About 140k QPS peak | Add more replicas: easy |
| Timeline cap: 300 → 200 | About 2–2.6 TB of Redis | Users who scroll far fall back to pull |
| Cache 7-day actives (say 120M) instead of 200M | About 1.7–2.3 TB | Returning users must wait for a rebuild |

More reads are handled with more replicas. That costs money. Memory depends on **who you cache and how much**. That is a design decision.

> **Boundary check:** a mean fan-out of 300 hides a tail of 40 million, so size workers for the tail. "Peak is 3× average" is only a common rule of thumb. When most users are in one time zone, like at PulseStream, the peak can be higher. Measure it.

**Edge cases and exceptions:**

- **DAU is not the number of cached users.** The cache covers users active in the last 30 days (200M), which is twice the DAU. If you size from DAU, you get only half of what you need.
- **Campaign bursts are not daily peaks.** 67,000 pushes a second is a spike that you schedule. You do not size every day for it.

> **Mini-challenge:** Amit wants 500 entries per timeline "so nobody hits a rebuild". What does it cost, and what do you ask first?

<details><summary>Answer</summary>

200M × 500 × 16 bytes = 1.6 TB raw. With overhead that is roughly 5–6.5 TB, compared with 3–4 TB today. First ask how many sessions scroll past entry 300. If it is 2%, the pull path can serve them much more cheaply.

</details>

## Step 3 · API design

**In plain English:** the API is a promise that apps depend on for years. Clients (the apps) never see how paging works inside. Every internal event has an ID, so it can safely be processed twice.

**The everyday analogy:** a menu says "chicken biryani, 25 minutes". It does not say which pot or which cook. You can change the kitchen freely, but never change what "biryani" means. The opaque cursor (a bookmark the client cannot read) is that menu line. But your old menus never disappear. Old app versions keep calling your API for years, so every new field must be optional.

### Public API (client-facing)

```http
GET  /v1/feed?cursor={opaque}&limit=20
     → 200 { items: [ { postId, author, media, caption, counts, reason } ],
             nextCursor: "eyJzIjoxNzM...", newSince: "..." }

POST /v1/posts                       { caption, mediaIds, visibility }
     → 201 { postId }
PATCH  /v1/posts/{postId}            { caption }
DELETE /v1/posts/{postId}            → 204

GET  /v1/notifications?cursor={opaque}&limit=30
     → 200 { items: [ { id, type, actors, target, text, createdAt, read } ],
             nextCursor, unreadCount }
POST /v1/notifications/read          { upToId }

GET  /v1/notification-settings
PUT  /v1/notification-settings       { categories: { likes: { push: true, email: false }, ... },
                                       quietHours: { start: "22:00", end: "08:00", timeZone: "Asia/Kolkata" } }

POST /v1/devices                     { platform: "fcm" | "apns", pushToken, appVersion, locale }
DELETE /v1/devices/{deviceId}
```

Design notes:
- The cursor is **opaque**. Clients never build it. So you can change how paging works later (Deep dive 4).
- `reason` tells the app why an item is shown ("Because you follow Priya", "Popular in Pune"). Users need it to trust the feed, and you need it to debug the ranking.
- `newSince` lets the app ask "is there anything newer than this?" to show the **New posts** button without reloading the page.

### Internal events (the contract between services)

Find the field that makes a repeated event harmless:

```json
{ "type": "PostCreated", "postId": "p_8812", "authorId": "u_priya",
  "visibility": "public", "createdAt": "…", "eventId": "e_51c…" }

{ "type": "PostDeleted", "postId": "p_8812", "authorId": "u_priya", "eventId": "e_51d…" }

{ "type": "Liked", "actorId": "u_raju", "targetType": "video", "targetId": "p_8812",
  "targetOwnerId": "u_priya", "eventId": "e_9a0…", "occurredAt": "…" }

{ "type": "DropScheduled", "dropId": "d_77", "creatorId": "u_priya", "startsAt": "…",
  "eventId": "e_a17…" }
```

Every event has an `eventId`, so consumers (services that read events) can be idempotent (see [Messaging Chapter 2](#messaging-delivery)).

> **Boundary check:** a signed cursor is encoded, not encrypted. Never put anything private in it, for example a user's phone number.

"So with an `eventId`, nothing happens twice?" asks Amit.

"Only if you remember which IDs you have already handled," says Nisha. "The ID alone does nothing."

**Edge cases and exceptions:**

- **A bad network retries `POST /v1/posts`.** Raju's video is posted twice. Accept an `Idempotency-Key` header (an ID for this one request) and return the first `postId` on a repeat.
- **Push tokens change, and phones change owners.** Make `POST /v1/devices` an upsert (update or insert) by app installation that **replaces** the owner's tags. If not, Raju's old phone, now his brother's, keeps getting his security alerts.

## Step 4 · Data model

**In plain English:** design the data around the questions you ask most, even if you store a fact twice. "Who follows this creator?" (every fan-out) and "whom does Raju follow?" (every read) need different partition keys (the field used to split data across servers).

**The everyday analogy:** a library has two card catalogues, one by author and one by subject. Same books, two drawers. The librarian files both cards at once. PulseStream writes one, and the change feed files the other a moment later.

| Store | Data | Partition / key | Why |
|---|---|---|---|
| Cosmos DB `posts` | Post metadata, status (active, deleted), visibility, counters | `/authorId` | All posts of one creator stay together. "Recent posts by author" reads one partition |
| Cosmos DB `follows-by-creator` | Who follows creator X | `/creatorId` (hierarchical `/creatorId` + `/bucket` for huge creators) | Fan-out reads one creator's followers. Buckets (smaller groups) stop a celebrity's list from going over the logical partition limit (check current limits) |
| Cosmos DB `follows-by-user` | Who user Y follows, plus "favourite" flag | `/userId` | The read path needs "which celebrities do I follow?" |
| Azure Managed Redis `tl:{userId}` | Sorted set: member = postId, score = rank key | Hash-sharded by key | The fast ("hot") timeline, limited to ~300 entries |
| Azure Managed Redis `celeb:{authorId}` | Sorted set of a celebrity's recent posts | By key | Fetched and merged when the user reads |
| Cosmos DB `timelines` | A saved copy of timeline entries, for rebuilds | `/userId`, TTL 30 days | A cold start (empty cache) does not need to calculate everything again |
| Cosmos DB `notification-log` | The bell-icon inbox | `/userId`, TTL 90 days | The bell reads one partition |
| Cosmos DB `notification-prefs` | Settings, quiet hours, time zone | `/userId` | One point read (one item by ID) per decision, cached |
| Notification Hubs installations | Device push tokens, tags | Managed by the service | It handles push for each platform for you |
| Event Hubs `delivery-events` | sent / delivered / opened / failed | By `userId` | Analytics, and feedback to ranking |

> **Why Cosmos DB for followers, and not Azure SQL?** "Who follows X?" and "whom does Y follow?" each use one key, so nobody needs a join. With 100 million daily users, one SQL primary would take every follow and unfollow. Cosmos DB spreads them. The price is a second copy of each follow, and it arrives a moment later. **I'd change when** one server is enough. Then one table with two indexes is simpler. [Duel in detail](#why-sql/h-sql-or-nosql)

Two data design choices matter most:

1. **Followers are stored twice**, once for each way of reading them. This is denormalisation (storing copies) on purpose ([Chapter 5](#sd-storage-engines)). The change feed on one container keeps the other one updated.
2. **The timeline stores IDs, not posts.** If it stored whole posts, one edit would have to rewrite millions of copies. With IDs, you **hydrate** (fetch the full post) from the post store and its cache when the user reads. So edits and deletes show on the next read.

> **Watch out!** If a celebrity's follower list sits in one logical partition, you have two problems: a hot (overloaded) partition and a size limit. Split it into buckets: `/creatorId` + `/bucket`, where bucket = hash(followerId) mod 64. Fan-out workers then read 64 buckets in parallel. See [Chapter 4](#sd-replication-sharding).

**Worked example:** Raju follows Priya.

- The main record is written to `follows-by-creator`, in bucket `hash(u_raju) mod 64`.
- The change feed copies it into `follows-by-user` with `isCelebrity: true`, usually within a second or two (illustrative).
- His cached celebrity list is cleared.
- No fan-out happens. Her posts reach him through the merge on his next refresh.

> **Boundary check:** the copy is eventually consistent (it catches up after a short delay). That is fine for a feed, but not for privacy. Visibility checks at read time (Deep dive 6) should read the main record. For example, somebody who lost access a second ago must not see the next close-friends post.

**Edge cases and exceptions:**

- **Follow, unfollow, follow within two seconds.** In its default mode, the change feed may show only an item's latest version. It never shows deletes (check the current docs). So do not delete the item. Keep `active: true/false` on it.
- **A bucket count with no room to grow.** Changing the buckets means rewriting a creator's whole list. Choose a count with space for growth.

> **Mini-challenge:** why not use one `follows` container by `/userId`, and a cross-partition query for "who follows this creator?"

<details><summary>Answer</summary>

That query would run for every normal creator's fan-out, about 116 times a second. It would hit every physical partition, so its cost grows with the total number of users. A second container costs only one extra write per follow, and follows are much rarer than posts.

</details>

This is how the main items are connected:

```mermaid
erDiagram
  USER ||--o{ FOLLOW : "follows through"
  CREATOR ||--o{ FOLLOW : "is followed through"
  CREATOR ||--o{ POST : "publishes"
  CREATOR ||--o| CELEB_LIST : "has one if a celebrity"
  USER ||--|| TIMELINE : "has a cached"
  TIMELINE }o--o{ POST : "holds IDs of"
  CELEB_LIST }o--o{ POST : "holds IDs of"
  USER ||--o{ NOTIFICATION : "receives in the bell"
  USER ||--|| PREFERENCES : "sets"
  USER ||--o{ DEVICE : "registers for push"
  POST {
    string postId PK
    string authorId "partition key"
    string status "active or deleted"
    string visibility
  }
  FOLLOW {
    string creatorId "stored by creator and by user"
    string userId
    bool favourite
  }
  TIMELINE {
    string userId "one sorted set per user"
    string postId "member"
    double score "rank key, newest 300 kept"
  }
  NOTIFICATION {
    string id PK
    string userId "partition key, TTL 90 days"
    string type
    bool read
  }
```

## Step 5 · High-level design

**In plain English:** two paths share one stream of events.

- The write path turns posts into timeline entries.
- The read path turns entries into a ranked page.
- The notification system listens to the same events and decides whom to notify.

**The everyday analogy:** think of a railway station. Arrivals are the write path. The departure board is the read path. The woman making announcements is notifications. All use one signal feed, but she has her own microphone. If the board stops working, she can still announce "platform change".

```mermaid
flowchart TB
  subgraph Clients
    APP["Mobile and web apps"]
  end
  subgraph Edge
    FD["Front Door + WAF"]
    APIM["API Management"]
  end
  subgraph Write["Write path"]
    POST["Post service"]
    BUS["Event Hubs<br/>post and social events"]
    FAN["Fan-out workers"]
  end
  subgraph Read["Read path"]
    FEED["Feed service<br/>merge, filter, rank"]
    RANK["Ranking service"]
    TL[("Redis timelines<br/>and celebrity lists")]
    PS[("Cosmos DB posts<br/>and follows")]
  end
  subgraph Notify["Notification system"]
    NP["Notification pipeline"]
    CH["Channel senders"]
  end
  APP --> FD --> APIM
  APIM --> POST --> PS
  POST --> BUS --> FAN --> TL
  APIM --> FEED --> TL
  FEED --> PS
  FEED --> RANK
  BUS --> NP --> CH
  CH -.->|"push, email, SMS, in-app"| APP
```

**The write path:**

1. The Post service saves the post in Cosmos DB.
2. It publishes `PostCreated` through a transactional outbox (see [Messaging Chapter 3](#messaging-outbox)).
3. Fan-out workers read the event.
4. For normal creators, they push the post ID into followers' timelines.
5. For celebrities, they only add it to `celeb:{authorId}`.

**The read path:** the Feed service does these steps:

1. Read the user's Redis timeline.
2. Fetch recent posts from the celebrities the user follows, and merge them.
3. Remove deleted, blocked or private posts.
4. Ask the Ranking service to put the candidates in order.
5. Hydrate the post details from cache.
6. Return a page with an opaque cursor.

**The notification system** listens to the same event stream. But it is a **separate service, with its own storage and its own scaling**. Notification spikes (Drop reminders) must never slow the feed. Feed spikes must never delay a security alert.

**Worked example:** a home baker in Pune with 2,000 followers posts at 18:00 (illustrative).

- A worker pushes the ID into the timelines of her ~1,100 active followers, using two Redis pipelines (many commands sent together).
- Raju sees the cake within 5 seconds.
- Separately, the notification pipeline sees that he marked her as a favourite, and sends one push.
- If a Drop blast blocked the notifications, the feed steps would not be affected.

> **Boundary check:** separate services do not separate the shared stream. Give each service its own consumer group (its own reading position). Keep critical events (logins, payments) on Service Bus, away from the social stream.

> **Why Event Hubs for the social stream, and not Service Bus?** Do the sum: 3 billion events a day are about 35,000 a second. Service Bus sends, locks and completes each message. With two readers, that's about 175,000 operations a second. Event Hubs stores each event once for all readers, and a replay is possible. **I'd change when** each event has its own result, such as the critical messages. [Duel in detail](#why-events/h-event-hubs-or-service-bus)

**Edge cases and exceptions:**

- **The outbox stops.** The author sees her post on her profile, but no follower sees it. Raise an alert on the age of the oldest unsent outbox record.
- **A replay from an old checkpoint (saved reading position).** Both systems see the events again. `ZADD` (add to a sorted set) is idempotent by nature. Notifications depend on dedup keys (IDs used to spot duplicates).

> **Mini-challenge:** someone suggests that the Post service calls the notification service over HTTP "to save a hop". What happens on Drop night?

<details><summary>Answer</summary>

The blast makes notifications slow. So every `POST /v1/posts` waits for them, and posting fails exactly when creators are busiest. After a timeout, you also do not know if notifications were sent, so you may send them twice. With an event, the post succeeds as soon as it is safely saved.

</details>

## Step 6 · Deep dives

The first seven deep dives are about the feed. The last five are about notifications.

> [!IMPORTANT]
> A timeline entry is only a hint. Check deletes, blocks and privacy again when the user reads.

### Deep dive 1 · Fan-out on write vs fan-out on read vs hybrid

There are only three ways to build a feed. Think of a newspaper.

- **Fan-out on write (push):** the newspaper prints a copy for every subscriber and delivers it to their door as soon as it is written. Reading is instant: just open the door. Writing is expensive: one article, millions of copies.
- **Fan-out on read (pull):** nobody gets a copy. When you want news, you visit every journalist you follow and ask "Anything new?". Writing is free. Reading is slow: you visit 300 journalists every morning.
- **Hybrid:** most writers deliver to your door. A few very famous writers only pin their article on a public board in the town square. When you open your door, you also look at the board for the famous writers you follow.

But no newspaper keeps delivering to houses that have been empty for years. Fan-out workers will fill 15 million unused timelines unless you tell them not to.

**Fan-out on write, step by step:**
1. A creator posts. The Post service publishes `PostCreated`.
2. A fan-out worker reads the creator's follower list, a few thousand at a time.
3. For each follower who was **active recently**, it adds the post ID to their timeline sorted set. Then it trims (cuts) the set to its size limit.
4. It skips followers who have not opened the app for 30 days. If they return, their timeline is rebuilt when needed (pull).

**Fan-out on read, step by step:**
1. Raju opens the app.
2. The Feed service gets the list of creators Raju follows.
3. It gets the latest posts from each one (from per-author caches).
4. It merges them by time or rank and returns the top 20.

**Hybrid, step by step:**
1. Sort authors into two groups. An author is a **celebrity** if the follower count is above a limit (say **500,000**), or if their fan-out cost is above budget. Everyone else is **normal**.
2. Normal authors: fan-out on write, only to active followers.
3. Celebrities: no fan-out. Their posts go to `celeb:{authorId}`, a small sorted set of their last ~100 posts.
4. On read: take the user's timeline (normal authors). Add recent posts of the few celebrities they follow. A user follows maybe 5–50 celebrities, not 40 million. Then merge, rank and filter.

The hybrid as one picture. Writes are on top, and the merge at read time is below:

```mermaid
flowchart TB
  post["Creator posts<br/>PostCreated"] --> chk{"Fan-out cost<br/>over budget?"}
  chk -->|"no, normal author"| push["Push the post ID into<br/>active followers' timelines"]
  chk -->|"yes, celebrity"| celeb["One write to the<br/>celebrity list, last 100 posts"]
  push --> tl[("Timeline per user<br/>Redis sorted set")]
  celeb --> cl[("Celebrity list per author<br/>Redis sorted set")]
  open["Raju opens the feed"] --> merge["Merge by score"]
  tl -->|"read one list"| merge
  cl -->|"the 5 to 50 celebrities he follows"| merge
  merge --> rank["Filter and rank<br/>top 20"]
```

| Approach | Read cost | Write cost | Freshness | Best for | Breaks when |
|---|---|---|---|---|---|
| **Fan-out on write** | O(1): read one list | O(followers) per post | Instant for normal authors | Most users, most creators | One author has millions of followers |
| **Fan-out on read** | O(following) lookups and a merge per read | O(1) | Always fresh | Small apps; users who follow few accounts | Users follow hundreds of active accounts at 70k QPS |
| **Hybrid** | O(1) timeline + O(celebrities followed) | O(followers) for normal authors only | Seconds for both | Real social apps at large scale | The limit is wrong, or a "normal" author goes viral (suddenly very popular) during fan-out |

> **Aha!** The hybrid works because of two opposite facts. **Most authors have few followers**, so push is cheap for them. **Most users follow few celebrities**, so pull is cheap for them. You put each cost where it is small.

**How to choose the limit:** do not pick a fixed follower count and forget it.

- Calculate **fan-out cost** = active followers × expected posts per day.
- When an author's cost goes over a budget (say 2% of daily fan-out capacity), switch them to celebrity mode.
- Calculate again every night. Also do it at once when an author's follower count jumps (a viral moment).

> **Watch out!** When a creator changes from normal to celebrity, their older posts are already in millions of timelines. That is fine; leave them. When a creator changes **back** (they lost followers), their next posts use fan-out again. Make the switch idempotent and log it. Then you can find out "why didn't I see this post?"

#### Worked example: who becomes a celebrity?

Use Step 2's ~3 billion inserts a day as capacity. Give each author a budget of 2%: 60 million a day (illustrative).

| Creator | Active followers | Posts a day | Cost a day | Mode |
|---|---|---|---|---|
| Home baker | 1,100 | 2 | 2,200 | Push |
| News-style creator | 400,000 | 160 | 64 million | **Celebrity**, under 500k followers |
| Priya | 24 million | 3 | 72 million | **Celebrity** |

"400,000 followers is not a celebrity," says Rajesh.

"With 160 posts a day, it is," you say. "It costs almost as much as Priya. That is why the rule uses cost, not followers."

> **Boundary check:** the hybrid moves the celebrity cost from writes to **reads**. Every read merges up to 50 extra lists. This works only while users follow few celebrities (Follow-up 2).

**Edge cases and exceptions:**

- **Switching back and forth at the limit.** Add **hysteresis** (two different limits): become a celebrity at 100% of budget, and return to push only below, say, 70%.
- **Restricted posts.** A close-friends post must never sit in a public celebrity list. Push it to the allowed list in any mode.

> **Mini-challenge:** a cricket commentator with 300,000 followers posts 200 clips during one evening match. What does a 500,000-follower limit do, and what does the cost rule do?

<details><summary>Answer</summary>

The follower rule keeps him "normal". That means up to 60 million inserts during the evening peak, and the delay grows for everyone. The cost rule is checked again when his posting rate jumps. It switches him during the match, so each clip is one write to `celeb:`.

</details>

### Deep dive 2 · The celebrity problem, solved for Priya

**In plain English:** do not deliver a celebrity's post to 40 million doors. Put it in one place. Followers collect it when they look.

**The everyday analogy:** a stadium does not send 40,000 letters to say the match starts late. It makes one announcement. Fans at home check the online scoreboard later. The announcement is the Web PubSub (a live message service) hint. The scoreboard is `celeb:u_priya`.

Back to Monday's problem. This is what happens now when Priya posts:

1. The Post service saves the post and publishes `PostCreated`.
2. The fan-out worker checks the author list: Priya is a celebrity. It does **one** write: `ZADD celeb:u_priya <score> p_8812`, trimmed to 100.
3. A Web PubSub message goes to the group `creator:u_priya:online-followers`. It reaches only followers who are **online right now** and subscribed. Their app shows **New posts** within seconds.
4. When any follower refreshes, the Feed service merges `celeb:u_priya` into their page.

Priya's post now costs **one Redis write plus one broadcast**, not 40 million writes. Her followers see it in **seconds**, not 38 minutes.

**The read-time merge, in plain English:**
1. Read the top N entries from `tl:{userId}` (normal authors), starting from the cursor.
2. Read the list of celebrities this user follows (cached, from `follows-by-user` where `isCelebrity = true`).
3. For each celebrity, read the top few entries from `celeb:{authorId}` after the cursor position. Use a Redis pipeline, so it takes one round trip (one request and reply).
4. Do a **k-way merge** by score (combine several sorted lists into one).
5. Send the merged candidates to filtering and ranking.

```csharp
// Shape only — check names against the StackExchange.Redis version you install.
public async Task<IReadOnlyList<Candidate>> GetCandidatesAsync(
    string userId, FeedCursor cursor, int want, CancellationToken ct)
{
    IDatabase redis = _redis.GetDatabase();
    double maxScore = cursor?.Score ?? double.PositiveInfinity;

    // 1. The user's own timeline (normal authors).
    var batch = redis.CreateBatch();
    var timelineTask = batch.SortedSetRangeByScoreWithScoresAsync(
        $"tl:{userId}", start: double.NegativeInfinity, stop: maxScore,
        exclude: cursor is null ? Exclude.None : Exclude.Stop,
        order: Order.Descending, take: want * 3);

    // 2. Celebrities this user follows (cached list, usually 5–50 ids).
    IReadOnlyList<string> celebs = await _followCache.GetFollowedCelebritiesAsync(userId, ct);

    // 3. Recent posts from each celebrity, in the same round trip.
    var celebTasks = celebs.Select(c => batch.SortedSetRangeByScoreWithScoresAsync(
        $"celeb:{c}", double.NegativeInfinity, maxScore,
        cursor is null ? Exclude.None : Exclude.Stop, Order.Descending, take: 10)).ToList();

    batch.Execute();
    await Task.WhenAll(celebTasks.Append(timelineTask));

    // 4. k-way merge by score, newest first; drop duplicates by postId.
    return timelineTask.Result
        .Concat(celebTasks.SelectMany(t => t.Result))
        .DistinctBy(e => (string)e.Element!)
        .OrderByDescending(e => e.Score)
        .Take(want * 3)                      // over-fetch: filtering will drop some
        .Select(e => new Candidate((string)e.Element!, e.Score))
        .ToList();
}
```

> **Try this yourself:** in a whiteboard interview, draw two boxes, "timeline (push)" and "celebrity lists (pull)". Draw an arrow from each into a "merge" box. This one picture answers the most common follow-up question about feeds.

**Mid-size creators** are the tricky case. A creator with 300,000 followers is not a celebrity, but pushing to all 300,000 is still a lot. Two improvements:
- **Push only to active followers** (opened the app in the last 7–30 days). This is usually 30–60% of followers. For example, 30% means 90,000 timelines instead of 300,000. Inactive users get a pull-based rebuild when they return.
- **Put close followers first:** push first to followers who often interact with this creator. Push the rest later, with lower priority. The users who care most see it first.

"40 million writes became one," says Amit. "So the problem is gone."

"It has moved," says Nisha. "Now up to 40 million people **read** the same key."

> **Boundary check:** in the minute after she posts, `celeb:u_priya` becomes a **hot key** (one key with too much traffic) on one shard (server). Pull is cheap for each read, but not free in total.

**Edge cases and exceptions:**

- **The hot key.** Cache celebrity lists inside each Feed instance for a second or two. See [Distributed caching: hot keys](#sd-caching/h-9-failure-mode-4-hot-keys).
- **Hints reach only online followers.** Offline followers still meet the 60-second target, but only because the merge happens at read time.

> **Mini-challenge:** six million followers are online and 30% refresh in the first minute. How many reads per second hit `celeb:u_priya`, and what does a one-second cache on 400 Feed instances cut that to?

<details><summary>Answer</summary>

1.8 million reads in 60 seconds is about 30,000 reads a second on one shard. With the cache, each instance reads once a second: about 400 reads. Followers see her post up to one second later.

</details>

### Deep dive 3 · Timeline storage in Redis, and rebuilding it

**In plain English:** each active user gets a short list of post IDs in memory, newest first, with at most 300 entries. It is a cache of candidates. If it is lost, we rebuild it.

**The everyday analogy:** think of hotel message boxes, one per guest. When a box is full, the oldest note is thrown away. If the whole rack falls, you rebuild it from the message log, guest by guest. But here a box holds only an ID. The post itself is fetched when you read it.

Each timeline is a Redis **sorted set** `tl:{userId}`:
- **Member** = post ID.
- **Score** = a value used for sorting. For a time-ordered feed, it is the creation time in milliseconds. For a ranked feed (see Deep dive 5), the timeline holds only **candidates**, so a time-based score is still correct.
- **Cap** (size limit) = 300 entries. After each insert, `ZREMRANGEBYRANK tl:{userId} 0 -301` removes everything except the newest 300.

**The fan-out worker, in plain English:**
1. Receive `PostCreated` from Event Hubs. Events are partitioned by `authorId`, so one author's posts are processed in order.
2. If the author is a celebrity, write to `celeb:{authorId}` and stop.
3. Read active followers in pages of 1,000.
4. For each page, send a Redis **pipeline** with `ZADD` + `ZREMRANGEBYRANK` for every follower. Redis Cluster sends each key to its shard.
5. In the background, write the same entries to the Cosmos DB `timelines` container (bulk mode), for rebuilds.
6. Save the progress (page token) as a checkpoint. After a crash, the worker continues instead of starting again.
7. Make it **idempotent**: a `ZADD` of the same member and score changes nothing. So processing a page again after a crash is harmless.

```csharp
// Shape only.
public async Task FanOutAsync(PostCreated evt, CancellationToken ct)
{
    if (await _authors.IsCelebrityAsync(evt.AuthorId, ct))
    {
        var db = _redis.GetDatabase();
        await db.SortedSetAddAsync($"celeb:{evt.AuthorId}", evt.PostId, evt.ScoreMs);
        await db.SortedSetRemoveRangeByRankAsync($"celeb:{evt.AuthorId}", 0, -101);
        await _realtime.NotifyOnlineFollowersAsync(evt.AuthorId, evt.PostId, ct);
        return;
    }

    string? pageToken = await _checkpoints.GetAsync(evt.EventId, ct);
    do
    {
        var page = await _follows.GetActiveFollowersPageAsync(evt.AuthorId, pageToken, 1_000, ct);
        var batch = _redis.GetDatabase().CreateBatch();
        var tasks = new List<Task>(page.Items.Count * 2);
        foreach (var followerId in page.Items)
        {
            tasks.Add(batch.SortedSetAddAsync($"tl:{followerId}", evt.PostId, evt.ScoreMs));
            tasks.Add(batch.SortedSetRemoveRangeByRankAsync($"tl:{followerId}", 0, -301));
        }
        batch.Execute();
        await Task.WhenAll(tasks);

        await _timelineArchive.BulkUpsertAsync(page.Items, evt, ct); // Cosmos DB, for rebuilds
        pageToken = page.NextToken;
        await _checkpoints.SaveAsync(evt.EventId, pageToken, ct);
    } while (pageToken is not null);
}
```

**Rebuilding a timeline** (after a cache miss, on a new device, or when a user returns after 60 days):
1. First try the Cosmos DB `timelines` container for this user (one partition read). If the data is recent, load it into Redis.
2. If it is empty or old, **pull**: get recent posts from the top ~200 creators the user follows (from per-author caches). Merge them and write the result into Redis.
3. Use a **lock or single-flight** (only one request does the work) per user. Then ten parallel requests do not rebuild the same timeline ten times. [Chapter 6](#sd-caching) explains stampede protection (stopping many requests from doing the same work at once).

| Timeline store option | Pros | Cons | Verdict |
|---|---|---|---|
| Redis sorted sets only | Fastest; perfect data structure | Memory cost; many rebuilds at once if a shard is lost | Fast, busy path |
| Cosmos DB only | Durable; no memory limit | 5–10 ms per read; RU (request unit) cost at 70k QPS | Backup store |
| **Redis + Cosmos DB** | Fast reads, cheap rebuilds | Two writes per insert | **PulseStream's choice** |
| Precomputed whole pages | Fastest possible read | Cannot rank per request; edits are hard | Only for logged-out or trending pages |

> **Production war story:** a Redis shard holding 3% of timelines failed over (switched to a standby) during an evening peak. 6 million users got cache misses at the same moment. Every one tried to rebuild by pulling from 200 creators. The pull path overloaded the post store. **Lesson:** rebuilds must be **rate-limited and degraded** (made simpler). Under pressure, serve a cached page of "trending in your city plus your top 20 creators", and rebuild in the background.

**Worked example:** Raju's timeline holds 300 entries. A new post makes it 301. `ZREMRANGEBYRANK tl:u_raju 0 -301` removes rank 0, the oldest. The timeline is about 4.8 KB raw, and 15–20 KB in Redis.

> **Boundary check:** the cap only gives "the newest 300". Past that, Raju moves to the slower pull path. So show "You're all caught up" first. The Redis copy is never the main record. Losing a shard costs a rebuild, but never loses data.

**Edge cases and exceptions:**

- **A late, old post** that is older than the 300th entry is added and removed at once. This is correct.
- **Checkpoint order.** The worker saves the checkpoint **after** its writes. If it saved first, a crash would skip up to 1,000 followers for ever. Saving after means a crash only repeats idempotent writes.

### Deep dive 4 · Pagination with cursors

**The everyday analogy:** a noticeboard where new notices are added at the top all day. "I was on the fifth notice" becomes wrong when someone adds another. "I was on the lost-cat notice" still works. But somebody may take the cat notice down. So the cursor also holds a score, to continue from where the notice **would** have been.

Why not use `?page=3`? Because the feed changes while you scroll. Suppose 5 new posts arrive while Raju is on page 1.

With **offset paging** (skip N items), everything moves down by 5. Page 2 now starts with 5 items he has already seen, so he sees duplicates. Worse, deleted items move things up, and he **misses** posts without knowing.

**Cursor paging** says "give me items older than the last one I saw". This stays correct whatever happens at the top.

**The cursor, in plain English:**
1. Each page ends at an item with a score and a post ID.
2. The cursor stores `(score, postId)` of the last item. If ranking is used, it also stores a **feed session ID**.
3. The next request asks for items with a score lower than the cursor score. Or items with the same score and a smaller post ID (the tie-breaker).
4. The cursor is **opaque**: a small signed JSON, encoded in base64 (a text form). So clients cannot fake it or depend on its format.

```csharp
// Shape only.
public sealed record FeedCursor(double Score, string PostId, string SessionId);

public static class CursorCodec
{
    public static string Encode(FeedCursor c, byte[] key)
    {
        var json = JsonSerializer.SerializeToUtf8Bytes(c);
        var mac = HMACSHA256.HashData(key, json)[..8];           // tamper check, not secrecy
        return Base64Url.EncodeToString([.. json, .. mac]);
    }

    public static FeedCursor? Decode(string? token, byte[] key)
    {
        if (string.IsNullOrEmpty(token)) return null;
        var bytes = Base64Url.DecodeFromChars(token);
        var json = bytes[..^8];
        if (!CryptographicOperations.FixedTimeEquals(HMACSHA256.HashData(key, json)[..8], bytes[^8..]))
            throw new BadRequestException("Invalid cursor");
        return JsonSerializer.Deserialize<FeedCursor>(json);
    }
}
```

**Ranked feeds make cursors harder.** The ranking may change between page 1 and page 2 (a post became popular). Then items can move from one page to another. The usual fix:

1. When the session starts, rank a **window of candidates** (say 500).
2. Store the ranked list in Redis under the `SessionId` for 30 minutes.
3. Page through that **snapshot** (a frozen copy).

New posts during the session appear through the **New posts** button. They do not reorder what Raju is scrolling.

This is a ranked session, from the first page to the second:

```mermaid
sequenceDiagram
  participant K as Raju's app
  participant F as Feed service
  participant R as Redis
  K->>F: GET feed, no cursor
  F->>F: rank a window of 500 candidates
  F->>R: store the ranked list under the session ID for 30 min
  F-->>K: page 1 and a signed cursor
  Note over K,F: New posts arrive meanwhile. They reach Raju as a pill, not inside the snapshot
  K->>F: GET feed with the cursor
  F->>F: check the cursor signature
  F->>R: read the next 20 from the snapshot
  F-->>K: page 2, no duplicates and no skips
```

| Paging approach | Duplicates or skips? | Works with ranking? | Cost |
|---|---|---|---|
| Offset (`page=3`) | Yes, whenever data changes | Badly | Cheap but wrong |
| Cursor on (time, id) | No | Only for time-ordered feeds | Cheap |
| **Ranked snapshot + cursor into it** | No | Yes | One small Redis list per active session |

> **Boundary check:** snapshots live for 30 minutes. A cursor from an expired session must recover without an error. Rebuild from candidates older than the last post seen. A rare repeat is better than an error. Signing stops fake cursors, but not reuse, so a cursor must never give access to anything.

**Edge cases and exceptions:**

- **Changing the signing key.** Every open cursor fails at once. Put a key ID in the cursor, and accept the old key for one day.

### Deep dive 5 · The ranking pipeline (serving side)

**In plain English:** pick the best 20 from about 1,000 candidates, quickly. Each stage looks at fewer posts, more carefully. There is also a plan for when ranking is too slow.

**The everyday analogy:** a newspaper's night editor. Junior staff quickly read 1,000 stories and keep 200. The editor picks the front page. The layout team makes sure it is not all cricket. If the editor is sick, the paper is still printed, in date order.

Time-ordered feeds are easy to understand. Ranked feeds keep people scrolling. In an interview you do not need to build the model. But you must show the **serving pipeline** (the live steps) and its latency budget (time allowed for each step).

**The four stages, in plain English:**
1. **Candidate generation** (target: 1,000 candidates in under 30 ms). The sources are:
   - the user's timeline (followed creators);
   - celebrity lists;
   - "popular in your city" lists;
   - "similar to what you liked" lists (vector search over embeddings, see [Embeddings in depth](#azure-embeddings));
   - new posts from favourite creators.
2. **Feature fetch** (under 40 ms). A feature is a fact the model uses. For each candidate we get these: post age, author affinity (how often Raju interacts with this creator) and engagement rate so far. We also get media type, and Raju's recent watch time per category. They come from a **feature store**: values calculated by a stream job and cached in Redis.
3. **Scoring** (under 50 ms). A model predicts how likely the user is to engage (watch, like, comment, share, buy). A cheap model scores all 1,000. An expensive model scores the top 200 again. This is called a **cascade**.
4. **Re-ranking and policy** (under 10 ms). This stage applies:
   - variety rules (no more than 2 posts in a row from one creator, mix video lengths);
   - boosts for fresh posts;
   - "you're all caught up" markers;
   - sponsored (paid) slots;
   - hard filters (Deep dive 6).

```mermaid
flowchart TB
  C1["Followed creators<br/>timeline"] --> M["Candidate pool<br/>~1,000 posts"]
  C2["Celebrity lists"] --> M
  C3["Popular nearby"] --> M
  C4["Similar to your likes<br/>vector search"] --> M
  M --> F["Feature fetch<br/>Redis feature store"]
  F --> S1["Light model<br/>scores all 1,000"]
  S1 --> S2["Heavy model<br/>re-scores top 200"]
  S2 --> R["Re-rank<br/>diversity, freshness, policy"]
  R --> OUT["Ranked snapshot<br/>stored for the session"]
```

**Fallbacks (backup plans) are part of the design.** If the ranking service is slow or down, the Feed service stops waiting at 80 ms. It then uses **time order with a small popularity boost**. Users hardly notice.

A good-enough feed now is better than a perfect feed after 2 seconds. Wrap the call in a timeout and a circuit breaker (it stops calls to a failing service) ([Chapter 8](#sd-resilience)).

| Ranking choice | Pros | Cons |
|---|---|---|
| Pure time order | Simple, easy to explain, cheap | Big creators hide small ones; users miss the best posts |
| Ranked, single model | Better engagement | Slower; harder to debug |
| **Ranked cascade with fallback** | Good engagement within the time budget; still works when parts fail | More parts to run; needs a feature store |
| User can choose ("Following" or "For you" tabs) | User trust and control | Two pipelines to run |

PulseStream offers **two tabs**: "Following" (followed creators in time order, cheap and trusted) and "For you" (ranked). Many apps end up with both, because users want both.

> **Watch out!** Log the **features and scores used at serving time**, for each post shown. If you calculate features again later for training, you train on data the model never saw when it decided. Then your offline test results will mislead you.

**Worked example:**

- The stage limits add up to 130 ms.
- Add about 30 ms to hydrate, filter and convert to JSON (illustrative).
- That leaves 40 ms of the 200 ms p99 for the network and pauses.

The ranking call has an 80 ms timeout. So the scoring stages usually must finish well within their limits. When they do not, the fallback answers on time.

> **Boundary check:** the fallback keeps the feed **fast**, but not **good**. So raise an alert on the fallback rate. Also, a cascade is only as good as its light model. Posts it drops never reach the heavy model. For example, if it dislikes a home baker's cake video, no better model ever sees the cake.

**Edge cases and exceptions:**

- **Cold-start users** (new users with no history) have no affinity features. Fill the pool from "popular in your city" and the choices they made when joining.
- **Feedback loops.** The model learns that you like what it showed you. Keep a few slots for trying new things, and log them as such.

> **Mini-challenge:** after a model update, the ranking p99 slowly rises from 60 ms to 95 ms. No alert fires. What do users notice?

<details><summary>Answer</summary>

More than 1% of requests now time out and get the time-ordered fallback. Users get a worse feed, while the latency graphs look perfect. Raise an alert on the fallback rate.

</details>

### Deep dive 6 · Deletes, edits, privacy and blocks

**The everyday analogy:** a food recall. Nobody collects jars from every kitchen. Instead, the shop tills are told "batch 4417 will not scan". Timelines are the kitchen cupboards, and hydration is the till. Only a post that is already on Raju's screen stays there, until his app refreshes.

On Friday, a deleted post stayed visible for nine hours. The cause: the system treated the timeline as the truth. **The timeline is only a list of candidates. The truth is checked at read time.**

**The read-time filter, in plain English:**
1. After merging candidates, **hydrate** each post ID from the post cache (Redis, then Cosmos DB if it is not there).
2. Remove any post with status `deleted`, `hidden` or `under-review`.
3. Remove posts from authors the user has **blocked** or **muted**, or who have blocked the user. Keep a block set per user in Redis (`blocks:{userId}`). Check it with one `SMISMEMBER` call per page.
4. Remove posts the user is no longer allowed to see (followers-only after an unfollow, close-friends lists).
5. If fewer than 20 remain, fetch more candidates. That is why we fetch 3× more than we need.

**Deletes:**
- On `PostDeleted`, set the post status to `deleted` in Cosmos DB and **remove its cache key** at once. Every timeline that still holds the ID now removes it on the next read.
- Later, a background job removes the ID from active users' timelines (`ZREM`), so dead entries do not waste space on a page. This is only cleanup. Correct results do not depend on it.
- For the **right to be forgotten** (deleting an account), use the same pattern at large scale. Mark the author as deleted, filter at read time, then delete the data in the background within the legal deadline.

**Edits:** timelines hold IDs, and posts are hydrated at read time. So an edited caption appears on the next read automatically. You only need to remove the post cache key.

| Approach to deletes | Speed of disappearance | Cost |
|---|---|---|
| Remove from every timeline at once, while the request waits | As fast as fan-out (minutes for big creators) | Very high, and some removals fail |
| **Filter at read + lazy cleanup** | Seconds (remove one cache entry) | One hydrate per item, which you do anyway |
| TTL only | Hours | Not acceptable for safety problems |

> **Aha!** "Write to many, check on read" is a pattern you see everywhere at large scale. Fan-out copies are **hints**, not facts. The single source of truth is checked when it matters.

**Worked example:** Friday again, with the new design (illustrative).

- 08:00:00: the post is deleted. Within a few hundred milliseconds, its status changes and its cache key is removed.
- 08:00:01: Raju refreshes. Hydration sees `deleted` and fetches extra posts to fill the page.

Nine hours became about one second.

> **Boundary check:** filtering at read time is only as fast as cache removal. Every region's cache must receive `PostDeleted`. So keep the post cache TTL short.

**Edge cases and exceptions:**

- **The block race** (a block and a read happen at almost the same time). Update `blocks:{userId}` before the block call returns, so the next page follows it.
- **A page with mostly deleted posts.** After removing lots of spam, try fetching more a fixed, small number of times. Then return a short page with a valid cursor.

### Deep dive 7 · Freshness and the "New posts" pill

Users who keep the app open want to know about new posts without pulling down to refresh.

**The everyday analogy:** a doorbell, not the parcel. If you miss the bell, the parcel is still on the step. The hint is the bell. `GET /v1/feed?newSince=` opens the door.

**Options:**

| Option | How | Pros | Cons |
|---|---|---|---|
| Client polling `?newSince=` every 30 s (the app asks again and again) | Cheap GET that returns a count | Simple, works everywhere | 100M users × 2 polls a minute = wasted requests; slow |
| **Server push over WebSockets** (an open two-way connection) | Web PubSub groups; send "3 new posts" hints | Instant, efficient | You must run the connection system ([Chapter 1](#sd-networking)) |
| Server-Sent Events | A stream from server to app only | Simpler than WebSockets | Still one open connection per user |

PulseStream uses **Azure Web PubSub** for live hints in the app (feed buttons and in-app pop-ups). It sends **hints, not data**. "You have new posts" makes the app call `GET /v1/feed?newSince=…`. If a hint is lost, nothing breaks. The user sees new posts on the next refresh.

**Who gets the hint?**

- For a normal author, the fan-out worker already knows the followers. It publishes to the user channel of each **online** follower.
- For a celebrity, it publishes once to a group of online followers.
- The app joins groups when it connects: the user's top followed creators, up to a few hundred groups per connection (check current Web PubSub limits).

**Worked example:** 10 million apps are open at peak (illustrative). Polling every 30 seconds is about **333,000 requests a second**. That is nearly five times the feed's own peak, and most answers are "nothing new".

> **Boundary check:** WebSockets help only while the app is open on screen. An app in the background usually loses its connection, so hints never replace push. The app must handle hints that are missing, repeated or late.

**Edge cases and exceptions:**

- **The reconnect stampede.** A short network problem drops millions of connections at once. Reconnect with random, increasing delays (backoff).

### Deep dive 8 · The notification pipeline

Now the second system. Users clearly see when notifications fail: duplicates, spam, buzzes at 3 a.m., and an important one (a login alert) arriving after a marketing one.

**In plain English:** a notification starts as an event. It passes a series of "should we send it?" checks before a phone buzzes. Most candidates are stopped, combined or delayed.

**The everyday analogy:** a surgeon's assistant. She hears every call. She keeps "your parcel shipped" until the operation ends. She puts five supplier calls into one note. She interrupts at once only for the patient's family. She also remembers what she already passed on. The pipeline remembers only what you build it to remember (Deep dive 10).

**The pipeline, in plain English:**
1. **Intake.** Domain events (business events: `Liked`, `Commented`, `Followed`, `PostCreated`, `DropScheduled`, `PaymentFailed`, `NewLogin`) arrive on Event Hubs (many social events) or Service Bus (critical events and transactions).
2. **Candidate building.** A rules service turns each event into zero or more possible notifications. "Raju liked your video" goes to Priya. "Priya posted" goes to followers who marked her as a favourite.
3. **Deduplication.** Calculate a `notificationKey` that is always the same for the same input, and drop duplicates (Deep dive 10).
4. **Preferences.** Look up the receiver's settings (cached). Remove channels they turned off. If the category is off, drop the whole notification.
5. **Aggregation.** Social notifications are not sent at once. They wait in a short **grouping window** (Deep dive 10).
6. **Rate limits and budgets.** Limits per user and per channel. For example: at most 1 social push per 2 minutes, 8 pushes a day in total, and 1 marketing push a day. Critical messages ignore social budgets, but have their own limits against abuse ([Chapter 8](#sd-resilience) covers token buckets, a way to count limits).
7. **Scheduling.** Apply quiet hours and time zones (Deep dive 11). Delay the message, or show it in the app only.
8. **Rendering.** Fill a message template in the user's language, with the names of the people.
9. **Priority routing.** Put the message on the right queue: `critical`, `social` or `bulk` (Deep dive 9).
10. **Channel senders.** Push through **Notification Hubs**. Email and SMS through a provider behind your own small interface. In-app through the bell inbox (Cosmos DB) plus a live **Web PubSub** pop-up.
11. **Tracking.** Every attempt sends `sent`, `delivered`, `opened` or `failed` to Event Hubs, for analytics and for adjusting budgets.

```mermaid
flowchart TB
  EV["Domain events<br/>Event Hubs and Service Bus"] --> RU["Rules<br/>build candidates"]
  RU --> DD["Dedup<br/>Redis SET NX"]
  DD --> PR["Preferences<br/>and categories"]
  PR --> AG["Aggregation window<br/>grouping"]
  AG --> RL["Rate limits<br/>and daily budgets"]
  RL --> SC["Quiet hours<br/>and scheduling"]
  SC --> TP["Templates<br/>localisation"]
  TP --> Q1["Queue: critical"]
  TP --> Q2["Queue: social"]
  TP --> Q3["Queue: bulk"]
  Q1 --> SND["Channel senders<br/>push, email, SMS, in-app"]
  Q2 --> SND
  Q3 --> SND
  SND -.->|"sent, delivered, opened"| TR["Tracking<br/>Event Hubs"]
```

> **Aha!** **Sending** is only the last 10% of the pipeline. 90% of a good notification system is deciding **not** to send, or to send later, or to send one message instead of forty.

**Worked example:** Priya's video gets 2,342 likes from 18:00 to 18:02 (illustrative).

- The first like opens a 2-minute window.
- The later likes update its counter.
- At the end of the window, her budget allows one push.

The result is one buzz, "Raju and 2,341 others liked your video", and one bell entry that is updated.

> **Boundary check:** the whole pipeline is at-least-once (a message may be processed more than once). Only the dedup key at the sender makes it arrive "once" on the phone. Also, an early check is not a check at send time: marketing consent can change while a message waits.

**Edge cases and exceptions:**

- **A user opts out while the message is waiting.** Check marketing consent again at the sender.
- **Replays make counts too high.** Store a set of actor IDs (or a HyperLogLog, an estimate of unique items, for huge counts). Then a repeat changes nothing.

### Deep dive 9 · Priority queues, retries and the DLQ

**The everyday analogy:** a hospital emergency department has an ambulance entrance, a walk-in queue and next week's check-ups. A heart attack never waits behind a hurt ankle. But if PulseStream's three queues share one limit further down the line, separate queues alone will not protect the critical one.

**Why separate queues?** On Saturday at 18:00, the Drop reminder gives the senders 40 million messages. At 18:01 Raju logs in from a new phone. His "New login" security alert must not wait behind 40 million marketing pushes.

| Queue | Contents | Senders | Retry policy | If it backs up |
|---|---|---|---|---|
| `critical` | Security alerts, payment failures, OTPs (one-time codes), order updates | Separate, always running, with spare capacity | Fast retries (1 s, 5 s, 30 s), then DLQ (dead-letter queue, for failed messages) and call someone | Call the on-call engineer at once |
| `social` | Likes, comments, follows, favourite-creator posts | Scale automatically (KEDA, which scales on queue length) | Wait longer between retries, up to 15 minutes; then drop (an old social notification is worse than none) | Reduce: group more, skip less useful types |
| `bulk` | Drop reminders, marketing, digests | Separate pool, limited to stay under provider limits | Long waits; schedule again | Spread over a longer time |

Use **Service Bus queues** with dead-lettering and `MaxDeliveryCount` for `critical`. You want to confirm each message one by one, and you want a DLQ (see [Messaging Chapter 4](#messaging-service-bus)). `social` and `bulk` can also use Service Bus. Or use Event Hubs partitions, if high volume and replay matter more than confirming each message.

**Retries done right:**
- Retry only **transient** (short-lived) failures: provider throttling (429, "too many requests"), timeouts, 5xx (server errors).
- **Do not retry** permanent failures: a wrong or expired push token (remove the device), an unsubscribed email, an address that always bounces. Update the device and preference stores with this information.
- Wait longer after each try, and add a little randomness (exponential backoff with jitter, [Chapter 8](#sd-resilience)).
- After the last try: send `critical` to the DLQ (a person checks it). Drop `social` and count it in a metric.

> **Watch out!** Push providers (APNs for Apple and FCM for Google) and Notification Hubs have their own speed limits and throttling. A blast that ignores them does not go faster. It goes nowhere, and your app may also be throttled for real traffic. Check the current Notification Hubs tier limits, and keep your bulk sender **below** them.

> **Boundary check:** separate queues separate the **waiting**, not the **capacity further down**. If a blast fills the push hub that critical sends also use, critical ones are slowed too. Keep bulk well below the limit, or give critical traffic its own hub (check the current Notification Hubs limits).

**Edge cases and exceptions:**

- **Everything becomes critical.** Keep a list of allowed critical types in the code. Security and payments teams own it.
- **An OTP timeout.** A retry may send a second text. Send the **same** code again. Never send a new one, which would cancel the first while the user is typing it.

### Deep dive 10 · Deduplication, idempotency and grouping

On Wednesday, users got three pushes. A sender crashed after it called the push provider, but before it marked the batch as done. After restarting, it sent the batch again. You cannot make "call an outside provider" and "mark done" happen as one step. You **can** make the decision idempotent.

**The everyday analogy:** a coat check. The ticket is torn **before** the coat is given back, so a crash afterwards cannot give it out twice. The cost: if the worker tears it and then falls, the coat is never given back. That is the rare lost notification you accept. When sending surely failed, you restore the ticket (delete the key).

**Dedup, in plain English:**
1. Every candidate gets a key that is always the same for the same input: `notificationKey = hash(recipientId, type, targetId, timeBucket)`. For "Priya posted p_8812" sent to Raju, the bucket is just the post ID. For "X liked your video", the bucket is the grouping window.
2. Before sending on a channel, the sender runs `SET dedup:{notificationKey}:{channel} 1 NX EX 86400` in Redis.
3. If the `SET` fails because the key exists, this notification was already sent on this channel: **skip it**.
4. What if sending fails?
   - The provider surely did not deliver it (throttled before accepting, or a permanent error): delete the key, so a later valid retry can send it.
   - The result is unknown (a timeout): keep the key for social messages. Delete it only for critical ones, where a rare duplicate is better than a lost alert.

This is Wednesday's crash again, now with the dedup key:

```mermaid
sequenceDiagram
  participant S as Push sender
  participant R as Redis
  participant NH as Notification Hubs
  S->>R: SET the dedup key for push, NX, 24 h
  R-->>S: OK, first time
  S->>NH: send to Raju
  NH-->>S: success
  Note over S: Crash before the batch is marked done
  S->>R: after restart, SET the same dedup key, NX
  R-->>S: key already exists
  Note over S: Skip it. Raju's phone buzzes once
```

This makes "the queue delivered it twice" and "the sender retried a batch" do nothing. It is the same idea as the idempotent consumer in [Messaging Chapter 2](#messaging-delivery).

```csharp
// Shape only.
public async Task<SendResult> SendOnceAsync(Notification n, Channel channel, CancellationToken ct)
{
    var db = _redis.GetDatabase();
    string key = $"dedup:{n.Key}:{channel}";

    bool firstTime = await db.StringSetAsync(key, "1", TimeSpan.FromHours(24), When.NotExists);
    if (!firstTime)
    {
        _metrics.Duplicates.Add(1, new("channel", channel.ToString()));
        return SendResult.SkippedDuplicate;
    }

    try
    {
        return channel switch
        {
            Channel.Push  => await _push.SendAsync(n, ct),     // Notification Hubs, by user tag
            Channel.Email => await _email.SendAsync(n, ct),    // Azure Communication Services Email
            Channel.Sms   => await _sms.SendAsync(n, ct),      // Azure Communication Services SMS
            Channel.InApp => await _inApp.SendAsync(n, ct),    // Cosmos DB bell inbox + Web PubSub toast
            _ => throw new ArgumentOutOfRangeException(nameof(channel))
        };
    }
    catch (Exception ex) when (ex is PermanentDeliveryException or DeliveryRejectedException
                               || (ex is TimeoutException && n.IsCritical))
    {
        // Not delivered (bad token, or 429/503 before acceptance), or a critical send
        // with an unknown outcome: free the key so the retry can go through.
        // A social timeout keeps the key: lose one push rather than send two.
        await db.KeyDeleteAsync(key);
        throw;
    }
}
```

**Grouping ("Raju and 2,341 others liked your video"):**
1. Social events with the same `(recipient, type, target)` go into a Redis hash `agg:{recipient}:{type}:{target}` with a TTL.
2. The first event starts a **window** (say 2 minutes for push, 15 minutes for email). It schedules a "flush" (send now) message.
3. Later events in the window only increase a counter and update the "top actors" list. People the receiver knows come first.
4. When the flush runs, one notification is built: "Raju and 2,341 others liked your video."
5. The bell inbox shows the grouped item and updates it as more likes arrive. It does not add 2,342 rows.

> **Aha!** Grouping helps both **user experience** and **cost**. One grouped push instead of 2,342 is a 2,342× saving for that notification, and Priya keeps notifications on.

**Digests** go further than grouping. Low-priority categories (likes on old posts, "creators you may like") send no push at all. They go into a **daily digest email** or a weekly summary. A scheduled batch job builds it from the notification log.

> **Boundary check:** Redis copies data to its replica with a delay. So a failover (switch to the replica) can lose a key and allow one rare duplicate. Also, because the TTL is 24 hours, retries must stop well before one day.

**Edge cases and exceptions:**

- **Several devices.** One push to the `user:` tag reaches each of Raju's phones once.
- **The window edge.** Likes at 18:01:59 and 18:02:01 can fall into two windows. Adjust the window and the push cool-down (waiting time between pushes). Do not try to remove the edge itself.

> **Mini-challenge:** the bulk sender crashes at 18:04 in the middle of a shard. It restarts at 18:06 from its checkpoint. Who gets the reminder twice?

<details><summary>Answer</summary>

Nobody. Users who already got it have dedup keys, so the replay skips them. Very rarely, a user whose key was saved just before the crash never gets it.

The real risk is time. If the restart is slow, drop the rest or show it in the app only. Do not remind people after the Drop has started.

</details>

### Deep dive 11 · Quiet hours, time zones and the Drop blast

**In plain English:** respect each user's night in their own time zone, unless the message cannot wait. Never send 40 million messages at once, because the taps also come back all at once.

**The everyday analogy:** a hotel "Do not disturb" sign. Reception keeps messages until morning, but the fire alarm still rings. Also, at a wedding with 4,000 guests, tables are called one by one, so the food counter can cope.

**Quiet hours, in plain English:**
1. Store each user's time zone (from the device, user can change it) and quiet hours (default 22:00 to 08:00 local time).
2. At the scheduling step, change "now" into the user's local time.
3. If it is quiet hours and the notification is **not critical**: social ones are shown **in the app only** (they wait in the bell). Marketing is **scheduled again** for 09:00 local time, plus a small random delay (jitter).
4. Critical notifications (security, payment) are always sent.

The scheduling decision for one notification:

```mermaid
flowchart TB
  n["Notification ready to schedule"] --> crit{"Critical?<br/>security or payment"}
  crit -->|"yes"| now["Send now"]
  crit -->|"no"| local["Convert now to<br/>the user's local time"]
  local --> quiet{"Inside quiet hours?<br/>default 22:00 to 08:00"}
  quiet -->|"no"| now
  quiet -->|"yes, social"| bell["In-app only<br/>waits in the bell"]
  quiet -->|"yes, marketing"| later["Reschedule to 09:00 local<br/>plus a small random jitter"]
```

To schedule again, use **Service Bus scheduled messages** for single items. At large scale, use a **schedule split into time slots** in Cosmos DB (`/bucket` = minute, `/userId`). A scheduler empties it minute by minute.

**The Drop reminder blast (40M followers in "a few minutes"):**
1. `DropScheduled` arrives days before. A batch job **calculates the audience** in advance: followers who agreed to Drop reminders, with their devices, language and time zone. This is the slow part, so it is done long before.
2. The audience is split into **shards (groups) of 50,000** and written to the bulk schedule. The shards are spread across a 10-minute window that ends when the Drop starts. So the load is even, not one big spike.
3. Inside each shard, use **tag-based broadcast** where possible. Notification Hubs can send to a tag (for example `drop:d_77:hi-IN`). One API call then reaches many devices with the same translated message (check current tag expression limits).
4. The senders record progress for each shard. A crashed shard continues from its checkpoint, and dedup keys stop repeats.
5. Users who open the app in the last minutes see an in-app banner instead. No push is needed.

> **Production war story:** a well-known problem in mobile apps is that **your own push creates a flood of traffic** (a "thundering herd"). You send 40 million pushes in 60 seconds. 10% of people tap within a minute, so your API gets 4 million app launches in a minute. The blast took down the feed it was advertising. **Lesson:** spread out the blast, fill the caches for the Drop page in advance, and scale up the read path **before** you press send. PulseStream now scales up the feed and Drop services 15 minutes before any blast to more than 1M people.

#### Worked example: one Drop, three time zones

The reminder for a Saturday Drop at 18:00 IST (Indian time) in December is sent at 17:55 IST:

| Follower | Local time | Quiet hours? | Outcome |
|---|---|---|---|
| Raju, Pune (UTC+5:30) | 17:55 | No | Sent |
| A fan in London (UTC+0) | 12:25 | No | Sent |
| A fan in Toronto (UTC−5) | 07:25 | Yes | Scheduled again for 09:00, **after** the Drop starts |

A reminder is useless after the event. Give marketing notifications an **expiry time**. If the new time is after it, show it in the app only, or drop it.

> **Boundary check:** quiet hours are only as correct as the saved time zone. Travellers change zones before they change settings. For example, a fan who flies from London to Toronto still has London's night in the settings. So update the zone from the device each time the app opens.

**Edge cases and exceptions:**

- **Daylight saving (clocks moving by an hour).** Some local times do not exist, and others happen twice. Store IANA zone names (standard names like `Europe/London`), never fixed offsets.
- **The 09:00 flood.** If everyone is moved to exactly 09:00, you create the blast again in every zone. The random delay (jitter) is essential.

> **Mini-challenge:** a developer writes `bool quiet = t >= start && t < end;` with `start = 22:00`, `end = 08:00`, and `t` in local time. Raju gets a push at 23:30. Why?

<details><summary>Answer</summary>

The window goes past midnight, so `start > end`. No time can satisfy both conditions, so `quiet` is always false. Use `start <= end ? (t >= start && t < end) : (t >= start || t < end)`.

</details>

### Deep dive 12 · Delivery tracking and analytics

"Did it arrive?" is surprisingly hard to answer.

"40 million sent," says Rajesh. "So 40 million people have read it!"

"No, the push service has taken 40 million messages," you say. "What happened on the phones is another question."

**The everyday analogy:** registered post. "Sent" is the receipt from the post office counter. "Delivered" is the signature at your door, which the postman sometimes forgets. "Opened" is the thank-you phone call. A missing signature does not prove the letter was lost.

| Signal | Where it comes from | Reliability |
|---|---|---|
| `sent` | Our sender got a success from Notification Hubs or Communication Services | High |
| `delivered` | The app reports receiving it in the background, or the provider's delivery report (email, SMS) | Medium; phone platforms limit background reporting |
| `opened` | The app reports a tap with the notification ID | High, but only for taps |
| `failed` | Provider errors, invalid tokens, bounces | High |

All signals go to Event Hubs and are saved in an analytics store (Microsoft Fabric or Azure Data Explorer; see [Chapter 10](#sd-data-pipelines)). They are used for three things:
1. **Health:** alert when the end-to-end latency p99 of the `critical` queue is above 5 seconds, or when failures jump for one platform.
2. **Budgets:** if a user never opens social pushes, lower their social budget automatically. Fewer and better notifications stop people from turning them off.
3. **Ranking feedback:** what people open shows the feed and notification rankers what they value.

> **Boundary check:** `delivered` is only partial data. It is good for trends, not for checking one user's message. `opened` counts only taps. An alert read on the lock screen looks unopened. So use several signals together before you lower anyone's budget.

### A shared notification service: what stays with teams

When many teams send their own messages, customers get duplicates and their choices are ignored. A shared service helps. But it mustn't grow into the place where everybody's business rules live.

Think of the post office. It carries, stamps and returns letters. It doesn't decide what you should write.

This table shows a good split:

| The shared service owns | Each team owns |
|---|---|
| Channels: push, SMS, email, in-app | Deciding that something happened |
| Customer choices, consent and quiet hours | What the message is about and why |
| Limits, duplicate checks, priority | The words in its templates |
| Retries, provider failures, delivery history | The data that goes into them |

A team sends meaning and data, not a finished SMS. For example, it sends `PaymentFailed` with the order number, amount and an event ID. The service chooses the channel by the customer's settings and fills the team's template.

Watch for the warning sign. A request like "only send if the balance is low and the account is new" belongs to the team. Otherwise every rule change waits for one busy central team.

A shared service is also a shared risk. If it stops, every team is silent. So give it what an important system needs: an owner on call, a queue that keeps messages safe, separate lanes so marketing can't delay a security alert, and limits per team.

Move teams one at a time, starting with a simple message type. Turn off each old sender after you compare the results.

### Precompute friend-of-friend suggestions before anyone asks

A "people you may know" or "creators you may like" list walks the follow graph: you, then the accounts you follow, then the accounts they follow. The work grows very fast with each step. With 150 connections each (for illustration), two steps touch about 22,500 links and three steps about 3.4 million. A few very connected accounts make some users far worse than the average.

If you run this walk during a request, on the main database, two things go wrong. Slow users time out. The huge temporary results also push busy data out of the memory cache, so unrelated writes get slower.

So move the work off the request path. A background job reads a copy of the follow data, from a replica or an export. It counts the accounts that appear often at two steps, removes blocked and already followed ones, and saves the best 50 for each user in a key-value store. The request then does one quick read and a small last filter. Refresh the list on a schedule, and sooner after big changes such as a new follow or block.

Limit the walk too. Stop at two steps, and sample from very connected accounts instead of reading them all. The result can be a few hours old, which is fine for a suggestion. It isn't fine for a block, so check blocks again at read time.

To see that it works, look at the main database: memory cache hit rate and write latency should stay flat when more people open the list. Also record the age of each list, so a stopped job doesn't go unnoticed.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

**The everyday analogy:** a fire drill. You do not look for the exits during a fire. Each row below is a drill: the problem, what to do, and how you stay safe.

| Failure or bottleneck | What happens | Mitigation |
|---|---|---|
| A new celebrity goes viral during fan-out | A "normal" author suddenly has 3M followers; fan-out falls behind | Check celebrity status again for each page of fan-out; change mode while running |
| Redis shard failover | Millions of timeline misses; many rebuilds at once | Rate-limited rebuilds, a simpler "trending + top creators" page, replicas for each shard |
| Ranking service slow | Feed takes longer than allowed | 80 ms timeout, circuit breaker, time-order fallback |
| Event Hubs consumer lag on fan-out (workers fall behind) | New posts appear late | Add fan-out workers automatically based on lag (KEDA); favourites first; alert on seconds-behind |
| Post store hot partition | A viral post's counters overload one partition | Split counters across Redis shards and save them from time to time ([Chapter 4](#sd-replication-sharding)) |
| Notification provider throttling | Pushes fail with 429 | Bulk pool stays under limits; backoff; critical queue kept separate |
| Duplicate events | Duplicate notifications | Dedup keys per channel; idempotent fan-out |
| Region outage | Feed and notifications are down in that region | Active-active reads (all regions serve), Redis in each region, events copied ([Chapter 11](#sd-multi-region)) |
| A bug sends the wrong push to millions | Brand damage, people delete the app | Kill switch (off button) per campaign; canary blasts (send to 1% first); two people approve blasts over 1M |

### Scaling to 10× (1 billion DAU)

"What does it cost when we are ten times bigger?" asks Meera. "Ten times more of everything?"

"For some parts, yes," says Suresh. "But read the list below before you order ten times more Redis."

- **Feed reads (700k QPS):** adding more Feed service replicas is easy. The limit is Redis memory (30–40 TB of timelines). To reduce it: limit timelines to 200, keep them only for 7-day actives, store compact 8-byte IDs, and use pull more for light users.
- **Fan-out (1.5M inserts/s):** lower the celebrity limit, so more authors are pulled. Push only to engaged followers. Group inserts by Redis shard.
- **Ranking:** run the light model inside the Feed service (no network call). Cache scores per (user, post) for a few minutes.
- **Notifications (70k/s average):** split the pipeline by `recipientId` across regions. Group more and use more digests. Use tag-based broadcasts for campaigns.
- **Organisation:** at this size, "feed" becomes several teams: candidate sources, ranking, feed serving and the notifications platform. Clear event contracts between teams matter more than any single technology.

**Worked example:** 30–40 TB of timelines must be reduced by design. Limit timelines to 200 and cache only 7-day actives (say 1.2 billion, illustrative):

- 1.2B × 200 × 16 bytes ≈ 3.8 TB raw.
- With overhead, roughly 12–15 TB.

That is less than half of the simple estimate.

> **Boundary check:** this assumes traffic keeps the same pattern. Growth in a new country moves the peak time. So estimate again for each region.

> **Mini-challenge:** at 10×, what runs out first: Feed CPU, Redis memory or Event Hubs throughput?

<details><summary>Answer</summary>

Redis memory. The others can be increased with settings and money. Tens of terabytes of sorted sets mean huge clusters and slow rebuilds. That is why every 10× change reduces what a timeline holds, or who gets one.

</details>

## The Azure blueprint

"Event Hubs and Service Bus?" asks Amit. "Why do we need two services for messages?"

"Event Hubs takes the flood of posts and likes," says Nisha. "Service Bus confirms every login alert, one by one."

> [!CAUTION]
> Keep urgent notifications in their own queue. A large marketing send must not delay a security alert.

| Need | Azure service | Why |
|---|---|---|
| Global entry, WAF (web application firewall), caching of static files | **Azure Front Door Premium** | Global edge (DNS sends each user to a nearby point of presence), WAF, Private Link to origins ([Chapter 1](#sd-networking)) |
| API gateway, sign-in checks, per-user rate limits | **API Management** | JWT (sign-in token) validation, `rate-limit-by-key`, routing to services ([Services Chapter 7](#services-gateways)) |
| Feed, post, fan-out, notification services | **Azure Container Apps** (or AKS at very large scale) | KEDA autoscaling on Event Hubs lag and Service Bus queue length |
| Post and social event stream | **Event Hubs** (partitioned by author or recipient) | High throughput; replay to rebuild projections (read copies) |
| Critical and transaction notifications | **Service Bus** queues | Confirms each message, DLQ, scheduled messages |
| Timelines, celebrity lists, dedup keys, budgets, features | **Azure Managed Redis** (clustered, zone-redundant) | Sorted sets, `SET NX EX`, sub-millisecond reads |
| Posts, follows, timeline archive, bell inbox, preferences | **Azure Cosmos DB for NoSQL** | Partitioned scale, change feed to sync denormalised copies, TTL |
| Mobile push | **Azure Notification Hubs** | One API over APNs and FCM; tags and templates |
| Email and SMS | **Third-party provider** | Email and SMS APIs with delivery reports. Azure Communication Services does this too, but Microsoft ends its email and SMS on 30 September 2028 |
| In-app live hints and toasts | **Azure Web PubSub** | Managed WebSockets, groups, user channels |
| Ranking models | **Azure Machine Learning** managed online endpoints (optional) | Hosted model serving; or put a light model inside the Feed service |
| Delivery analytics | **Event Hubs → Microsoft Fabric / Azure Data Explorer** | Fast analytics over billions of events |
| Secrets and identity | **Managed identities + Key Vault** | No connection strings anywhere |

```mermaid
flowchart TB
  subgraph Edge
    FD["Front Door Premium<br/>WAF"] --> APIM["API Management"]
  end
  subgraph Apps["Container Apps environment"]
    POST["Post service"]
    FEED["Feed service"]
    FAN["Fan-out workers<br/>KEDA on lag"]
    NOTI["Notification pipeline<br/>KEDA on queues"]
  end
  subgraph Data
    COS[("Cosmos DB<br/>posts, follows, inbox")]
    RED[("Azure Managed Redis<br/>timelines, dedup")]
  end
  subgraph Messaging
    EH["Event Hubs<br/>social events"]
    SB["Service Bus<br/>critical, social, bulk"]
  end
  subgraph Delivery
    NH["Notification Hubs"]
    ACS["Communication Services<br/>email, SMS"]
    WPS["Web PubSub"]
  end
  APIM --> POST
  APIM --> FEED
  POST --> COS
  COS -.->|"change feed / outbox"| EH
  EH --> FAN --> RED
  FEED --> RED
  FEED --> COS
  EH --> NOTI --> SB
  SB --> NH
  SB --> ACS
  SB --> WPS
```

### Key configuration

**KEDA scale rules** (Container Apps): fan-out workers scale on Event Hubs consumer lag. Social senders scale on Service Bus queue length. The critical sender always keeps **several replicas** and never scales to zero.

```bicep
// Shape only — check the API version and scaler metadata names.
resource fanout 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-feed-fanout'
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${fanoutIdentity.id}': {} } }
  properties: {
    environmentId: env.id
    template: {
      containers: [ { name: 'fanout', image: '${acr}/feed-fanout:${tag}' } ]
      scale: {
        minReplicas: 4
        maxReplicas: 200          // bounded by Redis and Cosmos DB capacity, not just CPU
        rules: [ {
          name: 'eventhub-lag'
          custom: {
            type: 'azure-eventhub'
            metadata: {
              eventHubName: 'post-events'
              consumerGroup: 'fanout'
              unprocessedEventThreshold: '5000'
              blobContainer: 'checkpoints'
            }
            identity: fanoutIdentity.id
          }
        } ]
      }
    }
  }
}
```

"Why does the critical sender never sleep?" asks Meera. "At 3 a.m. it has almost nothing to do."

"Until somebody logs in from a new phone at 3 a.m.," says Suresh. "That alert can't wait for a cold start."

**Notification Hubs targeting:** register each app installation with tags like `user:{userId}`, `lang:hi-IN`, `drop:{dropId}`. Send personal notifications to `user:{userId}`, and campaigns to tag expressions. Keep payloads (message contents) small: send the notification ID and a short text. The app fetches the details.

**Cosmos DB:**

- autoscale throughput on `posts` and `notification-log`;
- TTL on `timelines` (30 days) and `notification-log` (90 days);
- a change feed processor keeps `follows-by-user` in step with `follows-by-creator`.

> **Boundary check:** every service here has quotas and tier limits that change, so check the current docs before you choose sizes. `maxReplicas: 200` tells you something: Redis and Cosmos DB, not the number of containers, set the fan-out limit.

**Edge cases and exceptions:**

- **Scaling to zero on the critical path** means a cold start (slow first start) before the first login alert. Keep a minimum number running.
- **A stuck partition.** A poison event (one that always fails) makes lag grow. KEDA adds replicas, but they cannot help. Alert on lag per partition, and move the bad event aside.

> **Mini-challenge:** `post-events` has 32 partitions (illustrative), and KEDA scales fan-out to 200 replicas. What do replicas 33 to 200 do?

<details><summary>Answer</summary>

Almost nothing. In each consumer group, one processor owns each partition, so at most 32 can read. Plan more partitions at the start (check if your tier lets you change the count later). Or let each owner put follower pages on a work queue that many workers empty.

</details>

### Production guardrails

"Which boxes would have saved our Wednesday?" asks Rajesh.

"Two of them," says Suresh. "The dedup key and the quiet hours. Raju would have got one push, after nine the next morning."

- [ ] Celebrity mode is calculated from fan-out cost and checked again during fan-out.
- [ ] Timelines store only IDs. Posts are hydrated and filtered at read time.
- [ ] Rebuilds are single-flight per user and rate-limited overall, with a simpler backup page.
- [ ] Ranking has a hard timeout and a time-order fallback.
- [ ] Cursors are opaque and signed. Ranked sessions page through a snapshot.
- [ ] Every notification has a repeatable key, and dedup per channel.
- [ ] Critical, social and bulk notifications use separate queues and sender pools.
- [ ] Quiet hours and time zones are applied before sending. The critical exception is clearly stated.
- [ ] Blasts over 1M people are staggered, canaried at 1%, need two approvals, and scale up the read path first.
- [ ] Invalid tokens and hard bounces remove devices and addresses automatically.
- [ ] No notification text or personal data in logs; only IDs and counts.

## Trade-offs we chose

"Pure pull is one path. The hybrid is two," says Amit. "I have to keep both alive."

"Yes, that is the price," you say. "Pure push gave us Monday. Pure pull makes every read slow."

The other rows have a price too. Look for it in the **Rejected** column.

| Decision | Chosen | Rejected | Why |
|---|---|---|---|
| Feed generation | Hybrid push/pull with a cost-based celebrity limit | Pure push; pure pull | Celebrity write cost stays limited; fast reads for everyone |
| Timeline contents | Post IDs + scores | Full post copies | Edits and deletes apply at read time |
| Timeline store | Redis (fast) + Cosmos DB (rebuild) | Redis only; Cosmos DB only | Speed plus cheap recovery |
| Pagination | Ranked snapshot + signed cursor | Offset paging | No duplicates or skips while the feed changes |
| Ranking | Cascade with 80 ms budget and fallback | One heavy model, no fallback | Good enough and always fast |
| Live hints | Web PubSub "new posts" hints | Client polling every 30 s | Instant and cheaper with 100M users |
| Notification design | Separate service, separate queue for each priority | Sending from the feature services | Isolation: a Drop blast never delays a security alert |
| Duplicates | Per-channel dedup keys in Redis | Trusting exactly-once delivery | Exactly-once delivery does not exist through a push provider |
| Social notifications | Grouping windows + daily budgets + digests | Send every event | Users keep notifications on |

## Interviewer follow-ups

These questions test how the design behaves under change. Answer aloud first.

**Follow-up 1: "Priya gets 10 million more followers overnight after a viral moment. What breaks, and what do you do?"**

No main part breaks, if celebrity mode is based on cost and checked during fan-out.

- In the first minutes, a fan-out for her post may be half done when her cost goes over the limit.
- The worker checks the author list on every page and switches to celebrity mode. Followers who already got the post are left as they are.
- Her follower list gets more buckets, so reads stay parallel.
- Her `celeb:` list stays tiny, however many followers she has.

The real risk is on the **read side**. Millions of new followers open her profile and the Drop page. So fill her post caches in advance, and keep counters sharded.

**Follow-up 2: "A user follows 2,000 celebrities. Your merge reads 2,000 Redis keys per page."**

Limit the number of celebrity sources per request. For example, take the 100 the user interacts with most. For the rest, a background job builds a ready **"celebrities you follow" list** for each heavy user every few minutes. Heavy users are rare. Give them a prepared path, so the normal path does not become slow.

**Follow-up 3: "How do you make sure a deleted post with a safety problem disappears in seconds, not minutes?"**

Filter at read time:

- The post status changes to `deleted` (or `blocked-by-trust-and-safety`) in Cosmos DB.
- The post cache key is removed.
- Every feed read hydrates the post and checks the status.

Timelines still hold the ID, but the post is never shown. For extra safety, the hydration cache has a short TTL. Also, each Feed instance has a bloom filter (a small, fast "might be in the list" check) of blocked IDs. It covers the first seconds before the cache removal reaches everywhere.

**Follow-up 4: "Your push provider has an outage for 20 minutes. What happens to notifications?"**

- Critical notifications retry with backoff, then use another channel: SMS for a login alert, email for a payment problem.
- Social pushes wait in the `social` queue. When they become older than the freshness limit (say 15 minutes), they are **not pushed**, but stay in the in-app bell.
- When the provider recovers, the waiting messages are sent within rate limits, so you do not cause throttling again.

Users do not get 20 minutes of old "X liked your post" pushes all at once.

The outage, path by path:

```mermaid
flowchart TB
  out["Push provider down<br/>for 20 minutes"] --> crit["Critical queue"]
  out --> soc["Social queue"]
  crit -->|"retries with backoff fail"| fb["Fall back to another channel<br/>SMS for login, email for payment"]
  soc --> age{"Older than<br/>15 minutes?"}
  age -->|"yes"| drop["Dropped from push<br/>still in the in-app bell"]
  age -->|"no"| wait["Waits in the queue"]
  wait --> rec["Provider recovers<br/>backlog drains under rate limits"]
```

**Follow-up 5: "Why not just use Kafka exactly-once and skip the dedup keys?"**

Exactly-once in Kafka covers only processing from Kafka to Kafka. The push provider, the email service and the user's phone are outside that transaction. A sender can call the provider and crash before it records success.

No Kafka setting can undo a push that already buzzed a phone. The only real protection is idempotency at the **effect** (a dedup key per channel). See [Messaging Chapter 2](#messaging-delivery).

**Follow-up 6: "How would you A/B test a new ranking model without hurting the feed?"**

1. First "shadow" it: run the new model on a copy of traffic and log its results, but do not show them.
2. Then show it to 1% of users. Watch safety measures (latency, crash rate, session length, negative feedback), with automatic rollback.
3. Each user stays in the same group. Log the features used at serving time for both groups, so the comparison is fair.

**Follow-up 7: "How do you keep the follower lists consistent when someone unfollows during a fan-out?"**

You do not need to. Unfollow updates both follow containers. The fan-out may still push one post to the person who just unfollowed.

For followers-only posts, the **visibility filter at read time** checks the follow link. For public posts, one extra item does no harm. Consistency is checked where it matters (at read), not during fan-out.

**Follow-up 8: "The bell icon shows an unread count. How do you keep it right at this scale?"**

- Store the ID of the **last read notification**. "Unread" means notifications newer than it, shown up to "99+".
- For a cheap badge, add to a Redis counter on each new notification.
- Each time the bell is opened, **reset** the counter to the true count. So it corrects itself.

Do not try to keep an exact count for ever with adding and subtracting across servers. It slowly becomes wrong.

## Check your understanding

**1. In one sentence, why does hybrid fan-out work?**

<details><summary>Answer</summary>

Most authors have few followers (so push is cheap) and most users follow few celebrities (so pull is cheap). So each cost goes where it is small.

</details>

**2. Which action makes a deleted post disappear in seconds, although 2 million timelines still hold its ID?**

<details><summary>Answer</summary>

Change its status to `deleted` and remove its cache key. Hydration at read time filters it out. Removing the ID from timelines is only later cleanup.

</details>

**3. A sender crashes after Notification Hubs accepted a push, but before it marked it as done. What stops a second buzz?**

<details><summary>Answer</summary>

The dedup key for that channel, set with `SET NX` before sending. After restart, the `SET` fails, so the send is skipped.

</details>

**4. A login alert and 40 million Drop reminders wait at the same time. What keeps the alert moving, and where does that protection end?**

<details><summary>Answer</summary>

Separate priority queues and sender pools. The protection ends at any shared limit further down, such as one push hub filled by the blast.

</details>

**5. A 50,000-person company app, where everyone follows the chief executive: push, pull or hybrid?**

<details><summary>Answer</summary>

Pure pull. Read traffic is tiny, merging is cheap, data is always fresh, and there is nothing to fan out. A cost-based hybrid with ranking is more than you need here.

</details>

## Key takeaways

1. **The feed is two problems:** cheap reads and limited writes. The hybrid fan-out puts each cost where it is small.
2. **Celebrity mode is a cost decision.** Calculate it often and check it during fan-out. It is not a fixed follower count.
3. **Timelines are only hints; the truth is checked at read time.** That is how deletes, edits, blocks and privacy work at large scale.
4. **Cursor pagination over a ranked snapshot** stops duplicates and skips.
5. **Ranking needs a time limit and a fallback.** A fast, good-enough feed is better than a slow, perfect one.
6. **Notifications are mostly about not sending:** settings, grouping, budgets, quiet hours and digests.
7. **Keep priorities apart** with separate queues and sender pools. A blast must never delay a security alert.
8. **Idempotency at the effect** (dedup per channel) is the only real protection against duplicate pushes.
9. **Spread out blasts and scale up the read path first.** If not, your own notification can take down your app.

## Next steps

- [Case study 4 · Chat and presence](#sd-case-chat)
- [Chapter 6 · Distributed caching](#sd-caching)

## Sources

- Alex Xu, *System Design Interview: An Insider's Guide*, Volume 1: "Design a news feed system" and "Design a notification system".
- Martin Kleppmann, *Designing Data-Intensive Applications*, Chapter 1 (the Twitter home timeline example of fan-out on write vs read).
- Raffi Krikorian, "Timelines at Scale" (talk on Twitter's timeline architecture, InfoQ).
- Microsoft Learn: [What is Azure Notification Hubs?](https://learn.microsoft.com/en-us/azure/notification-hubs/notification-hubs-push-notification-overview), Notification Hubs routing and tag expressions.
- Microsoft Learn: [Azure Communication Services overview](https://learn.microsoft.com/en-us/azure/communication-services/overview) (Email and SMS).
- Microsoft Learn: [What is Azure Web PubSub?](https://learn.microsoft.com/en-us/azure/azure-web-pubsub/overview)
- Microsoft Learn: [Change feed in Azure Cosmos DB](https://learn.microsoft.com/en-us/azure/cosmos-db/change-feed) and hierarchical partition keys.
- Microsoft Learn: Azure Managed Redis overview; Redis documentation on sorted sets (`ZADD`, `ZRANGE`, `ZREMRANGEBYRANK`).
- Microsoft Learn: Service Bus scheduled messages and dead-letter queues; Azure Container Apps scale rules (KEDA).
- Related chapters: [Chapter 4 · Replication and sharding](#sd-replication-sharding), [Chapter 6 · Distributed caching](#sd-caching), [Chapter 8 · Rate limiting and fault tolerance](#sd-resilience), [Case study 4 · Chat and presence](#sd-case-chat), [Interview bank · Tier 2](#sd-interview-tier2).
