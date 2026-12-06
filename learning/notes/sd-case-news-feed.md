---
title: Case study 3 · Notifications and news feed
track: System Design
date: 2026-12-01
summary: Design PulseStream's home feed and notification system for 100 million daily users, from fan-out on write vs read and the celebrity problem to ranking, cursors, deletes, multi-channel delivery, digests, quiet hours and the Azure blueprint.
---

## In short

The home feed and the notification system are two different machines that look like one feature. The **feed** answers "what should Kunal see when he opens the app?" in under 200 ms, a billion times a day. The **notification system** answers "should we interrupt Kunal right now, on which channel, and how?" millions of times a minute. Get the feed wrong and the app feels dead. Get notifications wrong and users mute you forever. This case study builds both at 100M DAU: a **hybrid fan-out feed** that survives Anushka's 40 million followers, and a **notification pipeline** with preferences, deduplication, digests, rate limits, quiet hours and per-channel delivery on Azure.

> **Related tracks:** [Databases in Depth: Ch 8 · Advanced Cosmos DB modelling and consistency levels](#db-cosmos-modeling).

## The story

It's year 5. PulseStream has just reached **100 million daily active users**. The home feed was built in month 6 by Sid Nair as a single SQL query:

```sql
SELECT TOP 20 p.* FROM Posts p
JOIN Follows f ON f.CreatorId = p.AuthorId
WHERE f.FollowerId = @userId
ORDER BY p.CreatedAt DESC;
```

At 10,000 users it was instant. At 100 million it is a crime scene. The query is now served from a pile of caches, materialised views and a "temporary" Redis layer that nobody fully understands. Three things happened in one week:

- **Monday, 19:00.** Anushka Rathore, with 40 million followers, posted a teaser for her Saturday Drop. The fan-out workers started writing her post into 40 million timelines. Thirty-eight minutes later, followers in Mumbai were still opening the app and not seeing it. Her manager messaged Ishaan Kapoor directly: "Is the app broken?"
- **Wednesday, 23:30.** A marketing push for the Drop went out to everyone, including users in Pune at 11:30 p.m. Kunal got **three** identical "Drop starts Saturday!" pushes in a minute because a retry resent the batch. He turned notifications off. So did 400,000 other people that night.
- **Friday, 08:00.** A creator deleted a post with a wrong price. It kept showing in feeds for nine hours because the deleted ID was cached in 2 million timelines.

Ira Deshpande, the CTO, pulls you into a room with Sid and Nikhil Bose, the SRE lead.

"The feed and notifications were built as afterthoughts," Ira says. "They're now the two features that decide whether people come back. Design them properly. You have the whiteboard until Thursday."

> **Aha!** A feed is a **read-heavy** system with a nasty **write amplification** problem hidden inside it: one post can mean millions of writes. Notifications are a **write-heavy, side-effect** system where every duplicate is visible to a human. They need different designs, and they should be different services.

## Step 1 · Requirements

### Functional requirements

**Home feed**
1. A user sees a feed of posts from creators they follow, plus some recommended posts (ranked, not purely chronological).
2. The feed loads the first page fast and supports infinite scroll with stable pagination (no duplicates, no skipped posts).
3. New posts from followed creators appear within seconds for most creators, and within about a minute even for the biggest celebrities.
4. Deleted or edited posts disappear or update quickly everywhere.
5. Blocks, privacy settings (followers-only, close friends) and muted creators are always respected.
6. Online users see a "New posts" pill without refreshing.

**Notifications**
1. Events (likes, comments, follows, mentions, new posts from favourite creators, Drop reminders, order updates, security alerts) can trigger notifications.
2. Channels: mobile push (iOS and Android), in-app (bell icon and live toast), email, SMS (only for security and payment events).
3. Users control preferences per category and per channel.
4. Similar notifications are grouped ("Anushka and 2,341 others liked your video").
5. Quiet hours and time zones are respected, except for critical messages (security, payments).
6. Every notification is delivered **at most once per device** from the user's point of view, and the system records sent, delivered and opened.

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
| Durability | no lost critical notifications; social ones may be dropped under extreme load, never duplicated |

### Out of scope

- The video upload and transcoding pipeline ([Case study 5](#sd-case-video)).
- The details of the ranking model's training (we design the serving pipeline only).
- Direct messages ([Case study 4](#sd-case-chat)).
- Ads auction and billing.

## Step 2 · Back-of-the-envelope

We'll keep every assumption visible so you can change it in an interview. See [Numbers every engineer should know](#sd-numbers) for the method.

### Feed reads

- 100M DAU, each opens the feed about **10 times a day**, and reads about 2 pages each time.
- Feed page requests per day = 100M × 10 × 2 = **2 billion**.
- Average QPS = 2,000,000,000 ÷ 86,400 ≈ **23,000 QPS**.
- Peak (evening plus a Drop) ≈ 3× average ≈ **70,000 QPS**.

### Posts written

- About 5% of DAU post something each day: 5M posts, plus creators who post several times: **10M posts a day**.
- Average write QPS = 10,000,000 ÷ 86,400 ≈ **116 posts per second**; peak ≈ **600 per second**.

### Fan-out amplification

This is where feeds get expensive.

- Follower counts are wildly skewed. The **median** user has 150 followers. The **mean** is pulled up by creators.
- Assume pure push (write every post into every follower's timeline). Average fan-out per post ≈ 300.
- Timeline inserts per day = 10M × 300 = **3 billion**, about **35,000 inserts per second** on average and **150,000+ per second** at peak.
- **Anushka alone:** one post × 40M followers = **40 million inserts**. At 50,000 inserts per second for her share of the worker pool, that's 40,000,000 ÷ 50,000 = **800 seconds ≈ 13 minutes**. With real-world contention it was 38 minutes on Monday.

> **Aha!** The average fan-out is fine. The **tail** kills you. A design that's sized for the average creator collapses on the 0.01% of creators who drive 30% of engagement.

### Timeline cache memory

- Keep a cached timeline only for users active in the last 30 days: say **200M users**.
- Each timeline keeps the newest **300 entries** as post ID (8 bytes) + score (8 bytes).
- Raw = 200M × 300 × 16 bytes = **960 GB**.
- A Redis sorted set has overhead per element (skip list plus hash). A safe planning number is **3–4×** raw, so about **3–4 TB** of Redis memory. That's a sharded cluster, not one box.

### Post metadata storage

- 10M posts a day × 1 KB of metadata = **10 GB a day**.
- Five years = 10 GB × 365 × 5 ≈ **18 TB**, before replicas and indexes. Video files are separate (Blob Storage, [Case study 5](#sd-case-video)).

### Feed bandwidth

- One page = 20 items × ~1 KB JSON = **20 KB** (images and video come from the CDN, not the API).
- Peak egress = 70,000 × 20 KB = 1.4 GB/s ≈ **11 Gbps** from the feed API. That's significant but fine across many instances.

### Notifications

- Candidate events per day (likes, comments, follows, new posts from favourites, Drop reminders): about **3 billion**.
- After preferences, grouping and rate limits: about **600 million notifications sent a day**. That's an average of 600,000,000 ÷ 86,400 ≈ **7,000 per second**.
- Channel mix: push 75%, in-app 20%, email 4.9%, SMS 0.1%.
- **The Drop reminder blast:** Anushka's Saturday Drop reminder goes to 40M followers. If you want it to land within 5 minutes: 40,000,000 ÷ 300 s ≈ **133,000 pushes per second** for one campaign. That's 20× the average rate. It needs scheduling and staggering, not a bigger hammer.
- Notification log for the bell icon: 600M a day × ~500 bytes = **300 GB a day**. Keep 90 days hot ≈ **27 TB**, with TTL.

The notification numbers as a funnel: most candidates are never sent, and most of what is sent is push.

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

## Step 3 · API design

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
- The cursor is **opaque**. Clients never build it. That lets you change the paging scheme later (Deep dive 4).
- `reason` tells the client why an item is shown ("Because you follow Anushka", "Popular in Pune"). It's essential for trust and for debugging ranking.
- `newSince` lets the client ask "anything newer than this?" for the **New posts** pill without reloading the page.

### Internal events (the contract between services)

```json
{ "type": "PostCreated", "postId": "p_8812", "authorId": "u_anushka",
  "visibility": "public", "createdAt": "…", "eventId": "e_51c…" }

{ "type": "PostDeleted", "postId": "p_8812", "authorId": "u_anushka", "eventId": "e_51d…" }

{ "type": "Liked", "actorId": "u_kunal", "targetType": "video", "targetId": "p_8812",
  "targetOwnerId": "u_anushka", "eventId": "e_9a0…", "occurredAt": "…" }

{ "type": "DropScheduled", "dropId": "d_77", "creatorId": "u_anushka", "startsAt": "…" }
```

Every event has an `eventId` so consumers can be idempotent (see [Messaging Chapter 2](#messaging-delivery)).

## Step 4 · Data model

| Store | Data | Partition / key | Why |
|---|---|---|---|
| Cosmos DB `posts` | Post metadata, status (active, deleted), visibility, counters | `/authorId` | All of a creator's posts together; "recent posts by author" is one partition query |
| Cosmos DB `follows-by-creator` | Who follows creator X | `/creatorId` (hierarchical `/creatorId` + `/bucket` for huge creators) | Fan-out reads followers of one creator; buckets keep a celebrity's follower list from growing past the logical partition limit (check current limits) |
| Cosmos DB `follows-by-user` | Who user Y follows, plus "favourite" flag | `/userId` | Read path needs "which celebrities do I follow?" |
| Azure Managed Redis `tl:{userId}` | Sorted set: member = postId, score = rank key | Hash-sharded by key | The hot timeline, capped at ~300 entries |
| Azure Managed Redis `celeb:{authorId}` | Sorted set of a celebrity's recent posts | By key | Pulled and merged at read time |
| Cosmos DB `timelines` | Durable copy of timeline entries for rebuilds | `/userId`, TTL 30 days | Cold start without recomputing from scratch |
| Cosmos DB `notification-log` | The bell-icon inbox | `/userId`, TTL 90 days | One partition read for the bell |
| Cosmos DB `notification-prefs` | Settings, quiet hours, time zone | `/userId` | One point read per decision (cached) |
| Notification Hubs installations | Device push tokens, tags | Managed by the service | Platform-specific push handled for you |
| Event Hubs `delivery-events` | sent / delivered / opened / failed | By `userId` | Analytics and feedback to ranking |

Two modelling choices matter most:

1. **Followers are stored twice**, once per access pattern. That's denormalisation on purpose ([Chapter 5](#sd-storage-engines)). The change feed on one container keeps the other in sync.
2. **The timeline stores IDs, not posts.** If the timeline stored whole posts, an edit would have to rewrite millions of copies. Storing IDs means you **hydrate** at read time from the post store (and its cache), so edits and deletes take effect on the next read.

> **Watch out!** A celebrity's follower list in a single logical partition is a hot partition **and** a size problem. Bucket it: `/creatorId` + `/bucket` where bucket = hash(followerId) mod 64. Fan-out workers then read 64 buckets in parallel. See [Chapter 4](#sd-replication-sharding).

Here's how the main entities relate:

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

**The write path:** the Post service saves the post in Cosmos DB and publishes `PostCreated` (via a transactional outbox, see [Messaging Chapter 3](#messaging-outbox)). Fan-out workers consume the event and, for normal creators, push the post ID into followers' timelines. For celebrities, they add it to `celeb:{authorId}` only.

**The read path:** the Feed service reads the user's Redis timeline, pulls recent posts from the celebrities that user follows, merges them, filters out deleted, blocked or private posts, asks the Ranking service to order the candidates, hydrates post details from cache, and returns a page with an opaque cursor.

**The notification system** listens to the same event stream but is a **separate service with its own storage and its own scaling**. Notification spikes (Drop reminders) must never slow the feed, and feed spikes must never delay a security alert.

## Step 6 · Deep dives

### Deep dive 1 · Fan-out on write vs fan-out on read vs hybrid

There are only three ways to build a feed. Think of a newspaper.

- **Fan-out on write (push):** the newspaper prints a copy for every subscriber and delivers it to their door the moment it's written. Reading is instant: open the door. Writing is expensive: one article, millions of copies.
- **Fan-out on read (pull):** nobody gets a copy. When you want the news, you walk to every journalist you follow and ask, "Anything new?" Writing is free. Reading is slow: you visit 300 journalists every morning.
- **Hybrid:** most writers deliver to your door, but a few superstar columnists just pin their piece on a public board in the town square. When you open your door, you also glance at the board for the superstars you follow.

**Fan-out on write, step by step:**
1. A creator posts. The Post service publishes `PostCreated`.
2. A fan-out worker reads the creator's follower list in pages of a few thousand.
3. For each follower who has been **active recently**, it adds the post ID to their timeline sorted set and trims the set to its cap.
4. Followers who haven't opened the app for 30 days are skipped. If they come back, their timeline is rebuilt on demand (pull).

**Fan-out on read, step by step:**
1. Kunal opens the app.
2. The Feed service fetches the list of creators Kunal follows.
3. It fetches the latest posts from each (from per-author caches).
4. It merges them by time or rank and returns the top 20.

**Hybrid, step by step:**
1. Classify authors: if follower count is above a threshold (say **500,000**), or their fan-out cost is above budget, they are **celebrities**. Everyone else is **normal**.
2. Normal authors: fan-out on write, to active followers only.
3. Celebrities: no fan-out. Their posts go to `celeb:{authorId}`, a small sorted set of their last ~100 posts.
4. On read: take the user's timeline (normal authors), plus the recent posts of the few celebrities they follow (a user follows maybe 5–50 celebrities, not 40 million), merge, rank and filter.

The hybrid as one picture, writes on top and the read-time merge below:

```mermaid
flowchart TB
  post["Creator posts<br/>PostCreated"] --> chk{"Fan-out cost<br/>over budget?"}
  chk -->|"no, normal author"| push["Push the post ID into<br/>active followers' timelines"]
  chk -->|"yes, celebrity"| celeb["One write to the<br/>celebrity list, last 100 posts"]
  push --> tl[("Timeline per user<br/>Redis sorted set")]
  celeb --> cl[("Celebrity list per author<br/>Redis sorted set")]
  open["Kunal opens the feed"] --> merge["Merge by score"]
  tl -->|"read one list"| merge
  cl -->|"the 5 to 50 celebrities he follows"| merge
  merge --> rank["Filter and rank<br/>top 20"]
```

| Approach | Read cost | Write cost | Freshness | Best for | Breaks when |
|---|---|---|---|---|---|
| **Fan-out on write** | O(1): read one list | O(followers) per post | Instant for normal authors | Most users, most creators | One author has millions of followers |
| **Fan-out on read** | O(following) lookups and a merge per read | O(1) | Always fresh | Small apps; users who follow few accounts | Users follow hundreds of active accounts at 70k QPS |
| **Hybrid** | O(1) timeline + O(celebrities followed) | O(followers) for normal authors only | Seconds for both | Real social apps at scale | The threshold is wrong, or a "normal" author goes viral mid-fan-out |

> **Aha!** The hybrid works because the two distributions are opposite. **Most authors have few followers** (push is cheap for them), and **most users follow few celebrities** (pull is cheap for them). You put each cost where it's small.

**How to choose the threshold:** don't pick a magic follower count and forget it. Compute **fan-out cost** = active followers × expected posts per day. When an author's cost exceeds a budget (say 2% of daily fan-out capacity), flip them to celebrity mode. Recompute nightly, and immediately when an author's follower count jumps (a viral moment).

> **Watch out!** When a creator flips from normal to celebrity, their older posts are already in millions of timelines. That's fine; leave them. When a creator flips **back** (they lost followers), their next posts go through fan-out again. Make the flip idempotent and logged so you can debug "why didn't I see this post?"

### Deep dive 2 · The celebrity problem, solved for Anushka

Back to Monday's crisis. Here's what happens now when Anushka posts:

1. The Post service saves the post and publishes `PostCreated`.
2. The fan-out worker checks the author registry: Anushka is a celebrity. It does **one** write: `ZADD celeb:u_anushka <score> p_8812`, trimmed to 100.
3. A Web PubSub message goes to the group `creator:u_anushka:online-followers` (only followers who are **online right now** and subscribed). Their app shows **New posts** within seconds.
4. When any follower refreshes, the Feed service merges `celeb:u_anushka` into their page.

Anushka's post now costs **one Redis write plus one broadcast**, instead of 40 million writes. Her followers see it in **seconds**, not 38 minutes.

**The read-time merge, in plain English:**
1. Read the top N entries from `tl:{userId}` (normal authors), starting from the cursor.
2. Read the list of celebrities this user follows (cached, from `follows-by-user` where `isCelebrity = true`).
3. For each celebrity, read the top few entries from `celeb:{authorId}` newer than the cursor. Use a Redis pipeline so it's one round trip.
4. Do a **k-way merge** by score.
5. Hand the merged candidates to filtering and ranking.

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

> **Try this yourself:** In a whiteboard interview, draw two boxes, "timeline (push)" and "celebrity lists (pull)", with an arrow from each into a "merge" box. That one picture answers the most common follow-up about feeds.

**Mid-tier creators** are the subtle case. A creator with 300,000 followers isn't a celebrity, but pushing to all 300,000 is still a lot. Two refinements:
- **Push only to active followers** (opened the app in the last 7–30 days). Typically 30–60% of followers. Inactive users get a pull-based rebuild when they return.
- **Prioritise close followers:** push first to followers who engage often with this creator; push the long tail with lower priority. Users who care most see it first.

### Deep dive 3 · Timeline storage in Redis, and rebuilding it

Each timeline is a Redis **sorted set** `tl:{userId}`:
- **Member** = post ID.
- **Score** = a sortable key. For a chronological feed, the creation time in milliseconds. For a ranked feed, see Deep dive 5: the timeline holds **candidates**, so a time-based score is still the right choice.
- **Cap** = 300 entries. After each insert: `ZREMRANGEBYRANK tl:{userId} 0 -301` removes everything but the newest 300.

**The fan-out worker, in plain English:**
1. Receive `PostCreated` from Event Hubs (partitioned by `authorId`, so one author's posts are processed in order).
2. If the author is a celebrity, write to `celeb:{authorId}` and stop.
3. Page through active followers, 1,000 at a time.
4. For each page, send a Redis **pipeline** of `ZADD` + `ZREMRANGEBYRANK` for every follower. Redis Cluster routes each key to its shard.
5. Write the same entries to the Cosmos DB `timelines` container in the background (bulk mode), for rebuilds.
6. Checkpoint progress (page token) so a crash resumes instead of starting over.
7. Make it **idempotent**: `ZADD` of the same member and score is a no-op, so re-processing a page after a crash is harmless.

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

**Rebuilding a timeline** (a cache miss, a new device, or a user returning after 60 days):
1. Try the Cosmos DB `timelines` container for this user (one partition read). If recent, load it into Redis.
2. If it's empty or stale, **pull**: fetch recent posts from the top ~200 creators the user follows (from per-author caches), merge, and write the result into Redis.
3. Use a **lock or single-flight** per user so ten parallel requests don't rebuild the same timeline ten times ([Chapter 6](#sd-caching) covers stampede protection).

| Timeline store option | Pros | Cons | Verdict |
|---|---|---|---|
| Redis sorted sets only | Fastest; perfect data structure | Memory cost; rebuild storm if a shard is lost | Hot path |
| Cosmos DB only | Durable; no memory limit | 5–10 ms per read; RU cost at 70k QPS | Backing store |
| **Redis + Cosmos DB** | Fast reads, cheap rebuilds | Two writes per insert | **PulseStream's choice** |
| Precomputed whole pages | Fastest possible read | Can't rank per request; edits are painful | Only for logged-out or trending pages |

> **Production war story:** A Redis shard holding 3% of timelines failed over during an evening peak. 6 million users got cache misses at once, and every one tried to rebuild by pulling from 200 creators. The pull path melted the post store. **Lesson:** rebuilds must be **rate-limited and degraded**. Under pressure, serve a "trending in your city plus your top 20 creators" page from cache, and rebuild in the background.

### Deep dive 4 · Pagination with cursors

Why not `?page=3`? Because the feed moves while you scroll. If 5 new posts arrive while Kunal is on page 1, **offset paging** shifts everything down by 5. Page 2 now starts with 5 items he already saw, and he sees duplicates. Worse, deleted items shift things up, and he silently **skips** posts.

**Cursor paging** says "give me items older than the last one I saw", which is stable no matter what happens at the top.

**The cursor, in plain English:**
1. Each page ends at some item with a score and a post ID.
2. The cursor encodes `(score, postId)` of the last item, plus a **feed session ID** if ranking is involved.
3. The next request asks for items with score less than the cursor score, or equal score and a smaller post ID (the tiebreaker).
4. The cursor is **opaque** (base64 of a small signed JSON) so clients can't forge or depend on its structure.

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

**Ranked feeds make cursors harder.** If the ranking changes between page 1 and page 2 (a post got popular), items can move across the page boundary. The standard fix: when the session starts, rank a **window of candidates** (say 500), store the ranked list against the `SessionId` in Redis for 30 minutes, and page through that **snapshot**. New posts during the session show up through the **New posts** pill, not by reshuffling what Kunal is scrolling.

Here's a ranked session from the first page to the second:

```mermaid
sequenceDiagram
  participant K as Kunal's app
  participant F as Feed service
  participant R as Redis
  K->>F: GET feed, no cursor
  F->>F: rank a window of 500 candidates
  F->>R: store the ranked list under the session ID for 30 min
  F-->>K: page 1 and a signed cursor
  Note over K,F: New posts arrive meanwhile. They reach Kunal as a pill, not inside the snapshot
  K->>F: GET feed with the cursor
  F->>F: check the cursor signature
  F->>R: read the next 20 from the snapshot
  F-->>K: page 2, no duplicates and no skips
```

| Paging approach | Duplicates or skips? | Works with ranking? | Cost |
|---|---|---|---|
| Offset (`page=3`) | Yes, whenever data changes | Badly | Cheap but wrong |
| Cursor on (time, id) | No | Only for chronological feeds | Cheap |
| **Ranked snapshot + cursor into it** | No | Yes | One small Redis list per active session |

### Deep dive 5 · The ranking pipeline (serving side)

Chronological feeds are easy to reason about. Ranked feeds are what keep people scrolling. You don't need to build the model in an interview, but you must show the **serving pipeline** and its latency budget.

**The four stages, in plain English:**
1. **Candidate generation** (target: 1,000 candidates in under 30 ms). Sources: the user's timeline (followed creators), celebrity lists, "popular in your city" lists, "similar to what you liked" lists (vector search over embeddings, see [Embeddings in depth](#azure-embeddings)), and fresh posts from favourite creators.
2. **Feature fetch** (under 40 ms). For each candidate: post age, author affinity (how often Kunal engages with this creator), post engagement rate so far, media type, Kunal's recent watch time per category. Features come from a **feature store**: precomputed in a stream job and cached in Redis.
3. **Scoring** (under 50 ms). A model predicts the probability of engagement (watch, like, comment, share, buy). A cheap model scores all 1,000; an expensive model re-scores the top 200 (a **cascade**).
4. **Re-ranking and policy** (under 10 ms). Diversity rules (no more than 2 posts in a row from one creator, mix video lengths), freshness boosts, "you're all caught up" markers, sponsored slots, and hard filters (Deep dive 6).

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

**Fallbacks are part of the design.** If the ranking service is slow or down, the Feed service times out at 80 ms and falls back to **chronological order with a light popularity boost**. Users barely notice. A feed that waits 2 seconds for a perfect ranking is worse than a decent feed now. Wrap the call in a timeout and circuit breaker ([Chapter 8](#sd-resilience)).

| Ranking choice | Pros | Cons |
|---|---|---|
| Pure chronological | Simple, explainable, cheap | Big creators drown small ones; users miss the best posts |
| Ranked, single model | Better engagement | Latency; harder to debug |
| **Ranked cascade with fallback** | Good engagement within budget; degrades gracefully | More moving parts; needs a feature store |
| User-selectable ("Following" vs "For you" tabs) | User trust and control | Two pipelines to run |

PulseStream ships **two tabs**: "Following" (chronological from followed creators, cheap and trusted) and "For you" (ranked). Many apps end up there, because users want both.

> **Watch out!** Log the **features and scores at serving time** with each impression. If you recompute features later for training, you'll train on data the model never saw at decision time, and offline metrics will lie to you.

### Deep dive 6 · Deletes, edits, privacy and blocks

Friday's crisis, the deleted post that lived for nine hours, came from treating the timeline as the truth. **The timeline is only a list of candidates. Truth is checked at read time.**

**The read-time filter, in plain English:**
1. After merging candidates, **hydrate** each post ID from the post cache (Redis, falling back to Cosmos DB).
2. Drop any post whose status is `deleted`, `hidden` or `under-review`.
3. Drop posts from authors the user has **blocked** or **muted**, or who have blocked the user. Keep a per-user block set in Redis (`blocks:{userId}`), checked with one `SMISMEMBER` call per page.
4. Drop posts whose visibility the user no longer satisfies (followers-only after an unfollow, close-friends lists).
5. If fewer than 20 remain, fetch more candidates (that's why we over-fetch 3×).

**Deletes:**
- On `PostDeleted`, update the post status to `deleted` in Cosmos DB and **invalidate the post cache key** immediately. Every timeline that still holds the ID now filters it out on the next read.
- A background job lazily removes the ID from timelines (`ZREM`) for active users, so dead entries don't waste page slots. It's cleanup, not correctness.
- For the **right to be forgotten** (account deletion), the same pattern applies at scale: mark the author as deleted, filter at read, then purge in the background within the legal deadline.

**Edits:** because timelines hold IDs and posts are hydrated at read time, an edited caption shows up on the next read automatically. Only the post cache key needs invalidating.

| Approach to deletes | Speed of disappearance | Cost |
|---|---|---|
| Remove from every timeline synchronously | As fast as fan-out (minutes for big creators) | Huge, and fails partially |
| **Filter at read + lazy cleanup** | Seconds (one cache invalidation) | One hydrate per item, which you do anyway |
| TTL only | Hours | Unacceptable for safety issues |

> **Aha!** "Write to many, check on read" is a pattern you'll see everywhere at scale. Fan-out copies are **hints**, not facts. The single source of truth is checked when it matters.

### Deep dive 7 · Freshness and the "New posts" pill

Users who keep the app open want to know about new posts without pulling to refresh.

**Options:**

| Option | How | Pros | Cons |
|---|---|---|---|
| Client polling `?newSince=` every 30 s | Cheap GET that returns a count | Simple, works everywhere | 100M users × 2 polls a minute = wasted requests; slow |
| **Server push over WebSockets** | Web PubSub groups; send "3 new posts" hints | Instant, efficient | Connection infrastructure ([Chapter 1](#sd-networking)) |
| Server-Sent Events | One-way stream | Simpler than WebSockets | Still a long-lived connection per user |

PulseStream uses **Azure Web PubSub** for in-app real-time hints (feed pills and in-app notification toasts). It sends **hints, not data**: "you have new posts" triggers a normal `GET /v1/feed?newSince=…`. If a hint is lost, nothing breaks; the user sees new posts on the next refresh.

**Who gets the hint?** For a normal author, the fan-out worker already knows the followers; it publishes to each **online** follower's user channel. For a celebrity, it publishes once to a group of online followers. Group membership is managed when the app connects (join groups for the user's top followed creators, capped at a few hundred groups per connection; check current Web PubSub limits).

### Deep dive 8 · The notification pipeline

Now the second machine. Notifications fail in very visible ways: duplicates, spam, 3 a.m. buzzes, and the critical one (a login alert) arriving after the marketing one.

**The pipeline, in plain English:**
1. **Intake.** Domain events (`Liked`, `Commented`, `Followed`, `PostCreated`, `DropScheduled`, `PaymentFailed`, `NewLogin`) arrive on Event Hubs (high-volume social events) or Service Bus (critical, transactional ones).
2. **Candidate building.** A rules service maps each event to zero or more candidate notifications: "Kunal liked your video" goes to Anushka; "Anushka posted" goes to followers who marked her as a favourite.
3. **Deduplication.** Compute a deterministic `notificationKey` and drop duplicates (Deep dive 10).
4. **Preferences.** Look up the recipient's settings (cached). Drop channels they've disabled. Drop the whole notification if the category is off.
5. **Aggregation.** Social notifications go into a short **grouping window** instead of being sent at once (Deep dive 10).
6. **Rate limits and budgets.** Per user per channel: for example, at most 1 push per 2 minutes for social, 8 per day in total, 1 marketing push per day. Critical messages skip social budgets but have their own abuse limits ([Chapter 8](#sd-resilience) covers token buckets).
7. **Scheduling.** Apply quiet hours and time zones (Deep dive 11). Delay or downgrade to in-app only.
8. **Rendering.** Fill a localised template with the user's language and the actors' names.
9. **Priority routing.** Put the message on the right queue: `critical`, `social`, `bulk` (Deep dive 9).
10. **Channel senders.** Push via **Notification Hubs**, email and SMS via **Azure Communication Services**, in-app via the bell inbox (Cosmos DB) plus a **Web PubSub** live toast.
11. **Tracking.** Every attempt emits `sent`, `delivered`, `opened` or `failed` to Event Hubs for analytics and for tuning budgets.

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

> **Aha!** Notice that **sending** is the last 10% of the pipeline. 90% of a good notification system is deciding **not** to send, or to send later, or to send one message instead of forty.

### Deep dive 9 · Priority queues, retries and the DLQ

**Why separate queues?** On Saturday at 18:00, the Drop reminder puts 40 million messages in front of the senders. If Kunal logs in from a new phone at 18:01, his "New login" security alert must not wait behind 40 million marketing pushes.

| Queue | Contents | Senders | Retry policy | If it backs up |
|---|---|---|---|---|
| `critical` | Security alerts, payment failures, OTPs, order updates | Dedicated, always-on, over-provisioned | Fast retries (1 s, 5 s, 30 s), then DLQ and page someone | Page on-call immediately |
| `social` | Likes, comments, follows, favourite-creator posts | Autoscaled (KEDA on queue length) | Backoff up to 15 minutes; then drop (stale social notifications are worse than none) | Degrade: aggregate harder, skip low-value types |
| `bulk` | Drop reminders, marketing, digests | Separate pool, rate-limited to stay under provider limits | Long backoff; reschedule | Spread over a longer window |

Use **Service Bus queues** with dead-lettering and `MaxDeliveryCount` for `critical` (you want per-message settlement and a DLQ, see [Messaging Chapter 4](#messaging-service-bus)). `social` and `bulk` can use Service Bus too, or Event Hubs partitions if volume and replay matter more than per-message settlement.

**Retries done right:**
- Retry only **transient** failures: provider throttling (429), timeouts, 5xx.
- **Don't retry** permanent failures: an invalid or expired push token (remove the device registration), an unsubscribed email, a hard-bounced address. Feed those back into the device and preference stores.
- Exponential backoff with jitter ([Chapter 8](#sd-resilience)).
- After the last attempt: DLQ for `critical` (a human looks), drop with a metric for `social`.

> **Watch out!** Push providers (APNs and FCM) and Notification Hubs have their own throughput limits and throttling. A blast that ignores them doesn't go faster; it goes nowhere, and may get your app throttled for real traffic too. Check the current Notification Hubs tier limits and size your bulk sender **below** them.

### Deep dive 10 · Deduplication, idempotency and grouping

Wednesday's triple push happened because a sender crashed after calling the push provider and before marking the batch as done. On restart, it sent the batch again. You can't make "call an external provider" and "mark done" atomic. You **can** make the decision idempotent.

**Dedup, in plain English:**
1. Every candidate gets a deterministic key: `notificationKey = hash(recipientId, type, targetId, timeBucket)`. For "Anushka posted p_8812" to Kunal, the bucket is just the post ID. For "X liked your video", the bucket is the aggregation window.
2. Before sending to a channel, the sender does `SET dedup:{notificationKey}:{channel} 1 NX EX 86400` in Redis.
3. If the `SET` fails because the key exists, this notification was already sent on this channel: **skip it**.
4. If the send then fails permanently, delete the key so a later legitimate retry can go through.

Here's Wednesday's crash replayed with the dedup key in place:

```mermaid
sequenceDiagram
  participant S as Push sender
  participant R as Redis
  participant NH as Notification Hubs
  S->>R: SET the dedup key for push, NX, 24 h
  R-->>S: OK, first time
  S->>NH: send to Kunal
  NH-->>S: success
  Note over S: Crash before the batch is marked done
  S->>R: after restart, SET the same dedup key, NX
  R-->>S: key already exists
  Note over S: Skip it. Kunal's phone buzzes once
```

This turns "the queue delivered it twice" and "the sender retried a batch" into no-ops. It's the same idea as the idempotent consumer in [Messaging Chapter 2](#messaging-delivery).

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
    catch (PermanentDeliveryException)
    {
        await db.KeyDeleteAsync(key);    // allow a future, different attempt
        throw;
    }
}
```

**Grouping ("Anushka and 2,341 others liked your video"):**
1. Social events for the same `(recipient, type, target)` go into a Redis hash `agg:{recipient}:{type}:{target}` with a TTL.
2. The first event starts a **window** (say 2 minutes for push, 15 minutes for email) by scheduling a "flush" message.
3. Later events in the window just increment a counter and update the "top actors" list (people the recipient knows rank first).
4. When the flush fires, one notification is built: "Anushka and 2,341 others liked your video."
5. The bell inbox shows the grouped item and updates it as more likes arrive, instead of adding 2,342 rows.

> **Aha!** Grouping is both a **user experience** feature and a **cost** feature. One grouped push instead of 2,342 is a 2,342× saving on that notification, and Anushka keeps notifications turned on.

**Digests** take grouping further: low-priority categories (likes on old posts, "creators you may like") skip push entirely and go into a **daily digest email** or a weekly summary, built by a scheduled batch job from the notification log.

### Deep dive 11 · Quiet hours, time zones and the Drop blast

**Quiet hours, in plain English:**
1. Store each user's time zone (from the device, editable) and quiet hours (default 22:00 to 08:00 local).
2. At the scheduling step, convert "now" to the user's local time.
3. If it's quiet hours and the notification is **not critical**: social notifications are downgraded to **in-app only** (they wait in the bell); marketing is **rescheduled** to 09:00 local plus a small random jitter.
4. Critical notifications (security, payment) always go through.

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

Rescheduling uses **Service Bus scheduled messages** for individual items, or, at scale, a **time-bucketed schedule** in Cosmos DB (`/bucket` = minute, `/userId`) that a scheduler drains minute by minute.

**The Drop reminder blast (40M followers in "a few minutes"):**
1. When `DropScheduled` arrives (days ahead), a batch job **precomputes the audience**: followers who opted in to Drop reminders, with their devices, language and time zone. This is the slow part, done long before it's needed.
2. The audience is split into **shards of 50,000** and written to the bulk schedule, staggered across a 10-minute window ending at the Drop's start time, so the load is flat instead of a spike.
3. Within each shard, sends use **tag-based broadcast** where possible: Notification Hubs can target a tag (for example `drop:d_77:hi-IN`), so one API call reaches many devices with the same localised payload (check current tag expression limits).
4. The senders track progress per shard. A crashed shard resumes from its checkpoint; dedup keys stop repeats.
5. Users who open the app in the last minutes get the in-app banner instead (no push needed).

> **Production war story:** A well-known pattern in mobile apps is the **"thundering herd from your own push"**: you send 40 million pushes in 60 seconds, 10% of people tap within a minute, and your own API gets 4 million app launches in a minute. The blast took down the feed it was advertising. **Lesson:** stagger the blast, pre-warm caches for the Drop page, and scale the read path **before** you press send. PulseStream now pre-scales the feed and Drop services 15 minutes ahead of any blast over 1M recipients.

### Deep dive 12 · Delivery tracking and analytics

"Did it arrive?" is surprisingly hard to answer.

| Signal | Where it comes from | Reliability |
|---|---|---|
| `sent` | Our sender got a success from Notification Hubs or Communication Services | High |
| `delivered` | The app reports receipt in the background, or the provider's delivery report (email, SMS) | Medium; platforms limit background reporting |
| `opened` | The app reports a tap with the notification ID | High, but only for taps |
| `failed` | Provider errors, invalid tokens, bounces | High |

All signals go to Event Hubs and land in an analytics store (Microsoft Fabric or Azure Data Explorer; see [Chapter 10](#sd-data-pipelines)). Three uses:
1. **Health:** alert when the `critical` queue's end-to-end latency p99 exceeds 5 seconds, or failure rate spikes for one platform.
2. **Budgets:** if a user never opens social pushes, lower their social budget automatically. Fewer, better notifications keep people from disabling them.
3. **Ranking feedback:** what people open tells the feed and notification rankers what they value.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

| Failure or bottleneck | What happens | Mitigation |
|---|---|---|
| A new celebrity goes viral mid-fan-out | A "normal" author suddenly has 3M followers; fan-out lags | Re-check celebrity status per page of fan-out; switch modes mid-flight |
| Redis shard failover | Millions of timeline misses; rebuild storm | Rate-limited rebuilds, degraded "trending + top creators" page, replicas per shard |
| Ranking service slow | Feed latency blows the budget | 80 ms timeout, circuit breaker, chronological fallback |
| Event Hubs consumer lag on fan-out | New posts appear late | Autoscale fan-out workers on lag (KEDA); prioritise favourites; alert on seconds-behind |
| Post store hot partition | A viral post's counters hammer one partition | Counters sharded in Redis, flushed periodically ([Chapter 4](#sd-replication-sharding)) |
| Notification provider throttling | Pushes fail with 429 | Bulk pool stays under limits; backoff; critical queue isolated |
| Duplicate events | Duplicate notifications | Dedup keys per channel; idempotent fan-out |
| Region outage | Feed and notifications down in that region | Active-active reads, region-local Redis, events replicated ([Chapter 11](#sd-multi-region)) |
| A bug sends the wrong push to millions | Brand damage, uninstalls | Kill switch per campaign; canary blasts to 1% first; two-person approval for blasts over 1M |

### Scaling to 10× (1 billion DAU)

- **Feed reads (700k QPS):** more Feed service replicas is easy. The constraint is Redis memory (30–40 TB of timelines). Reduce: cap timelines at 200, keep them only for 7-day actives, store compact 8-byte IDs, and lean more on pull for light users.
- **Fan-out (1.5M inserts/s):** lower the celebrity threshold so more authors are pulled; push only to engaged followers; batch inserts per Redis shard.
- **Ranking:** move the light model to run inside the Feed service (no network hop); cache scores per (user, post) for a few minutes.
- **Notifications (70k/s average):** shard the pipeline by `recipientId` across regions; more aggressive grouping and digests; tag-based broadcasts for campaigns.
- **Organisation:** at this size, "feed" becomes several teams: candidate sources, ranking, feed serving, notifications platform. Clear event contracts between them matter more than any single technology.

## The Azure blueprint

| Need | Azure service | Why |
|---|---|---|
| Global entry, WAF, caching of static assets | **Azure Front Door Premium** | Anycast edge, WAF, Private Link to origins ([Chapter 1](#sd-networking)) |
| API gateway, auth, per-user rate limits | **API Management** | JWT validation, `rate-limit-by-key`, routing to services ([Services Chapter 7](#services-gateways)) |
| Feed, post, fan-out, notification services | **Azure Container Apps** (or AKS at very large scale) | KEDA autoscaling on Event Hubs lag and Service Bus queue length |
| Post and social event stream | **Event Hubs** (partitioned by author or recipient) | High throughput, replay for rebuilding projections |
| Critical and transactional notifications | **Service Bus** queues | Per-message settlement, DLQ, scheduled messages |
| Timelines, celebrity lists, dedup keys, budgets, features | **Azure Managed Redis** (clustered, zone-redundant) | Sorted sets, `SET NX EX`, sub-millisecond reads |
| Posts, follows, timeline archive, bell inbox, preferences | **Azure Cosmos DB for NoSQL** | Partitioned scale, change feed to sync denormalised copies, TTL |
| Mobile push | **Azure Notification Hubs** | One API over APNs and FCM; tags and templates |
| Email and SMS | **Azure Communication Services** | Email and SMS APIs with delivery reports |
| In-app live hints and toasts | **Azure Web PubSub** | Managed WebSockets, groups, user channels |
| Ranking models | **Azure Machine Learning** managed online endpoints (optional) | Hosted inference; or embed a light model in the Feed service |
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

**KEDA scale rules** (Container Apps): fan-out workers scale on Event Hubs consumer lag; social senders on Service Bus queue length; the critical sender keeps a **minimum of several replicas** and never scales to zero.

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

**Notification Hubs targeting:** register each installation with tags like `user:{userId}`, `lang:hi-IN`, `drop:{dropId}`. Send personal notifications to `user:{userId}` and campaigns to tag expressions. Keep payloads small: send the notification ID and a short text; the app fetches details.

**Cosmos DB:** autoscale throughput on `posts` and `notification-log`; TTL on `timelines` (30 days) and `notification-log` (90 days); change feed processor to keep `follows-by-user` in sync with `follows-by-creator`.

### Production guardrails

- [ ] Celebrity mode is computed from fan-out cost and re-checked during fan-out.
- [ ] Timelines store IDs only; posts are hydrated and filtered at read time.
- [ ] Rebuilds are single-flight per user and rate-limited globally, with a degraded page.
- [ ] Ranking has a hard timeout and a chronological fallback.
- [ ] Cursors are opaque and signed; ranked sessions page through a snapshot.
- [ ] Every notification has a deterministic key and per-channel dedup.
- [ ] Critical, social and bulk notifications use separate queues and sender pools.
- [ ] Quiet hours and time zones are applied before sending; critical bypass is explicit.
- [ ] Blasts over 1M recipients are staggered, canaried at 1%, need two approvals, and pre-scale the read path.
- [ ] Invalid tokens and hard bounces remove devices and addresses automatically.
- [ ] No notification content or personal data in logs; IDs and counts only.

## Trade-offs we chose

| Decision | Chosen | Rejected | Why |
|---|---|---|---|
| Feed generation | Hybrid push/pull with a cost-based celebrity threshold | Pure push; pure pull | Bounded write cost for celebrities, fast reads for everyone |
| Timeline contents | Post IDs + scores | Full post copies | Edits and deletes take effect at read time |
| Timeline store | Redis (hot) + Cosmos DB (rebuild) | Redis only; Cosmos DB only | Speed plus cheap recovery |
| Pagination | Ranked snapshot + signed cursor | Offset paging | No duplicates or skips while the feed moves |
| Ranking | Cascade with 80 ms budget and fallback | Single heavy model, no fallback | Good enough, always fast |
| Real-time hints | Web PubSub "new posts" hints | Client polling every 30 s | Instant and cheaper at 100M users |
| Notification architecture | Separate service, separate queues per priority | Sending from the feature services | Isolation: a Drop blast never delays a security alert |
| Duplicates | Per-channel dedup keys in Redis | Trusting exactly-once delivery | Exactly-once doesn't exist across a push provider |
| Social notifications | Grouping windows + daily budgets + digests | Send every event | Users keep notifications on |

## Interviewer follow-ups

**Follow-up 1: "Anushka gets 10 million more followers overnight after a viral moment. What breaks, and what do you do?"**
Nothing structural breaks if celebrity mode is cost-based and rechecked during fan-out. In the first minutes, a fan-out for her post may be partway through when her cost crosses the threshold; the worker checks the author registry every page and switches to celebrity mode, leaving already-pushed followers as they are. Her follower list gets more buckets so reads stay parallel. Her `celeb:` list is tiny regardless of follower count. The real risk is **read-side**: millions of new followers opening her profile and the Drop page, so pre-warm her post caches and keep counters sharded.

**Follow-up 2: "A user follows 2,000 celebrities. Your merge reads 2,000 Redis keys per page."**
Cap the number of celebrity sources per request (for example the 100 the user engages with most, based on affinity), and fold the rest into a periodic background job that precomputes a **"celebrities you follow" list** per heavy user every few minutes. Heavy users are rare; give them a precomputed path instead of slowing the common path.

**Follow-up 3: "How do you make sure a deleted post with a safety problem disappears in seconds, not minutes?"**
Read-time filtering. The post's status flips to `deleted` (or `blocked-by-trust-and-safety`) in Cosmos DB, the post cache key is invalidated, and every feed read hydrates and checks status. Timelines still contain the ID, but it's never shown. For extra safety, the hydration cache has a short TTL, and a "blocked IDs" bloom filter in each Feed instance catches the first seconds before invalidation propagates.

**Follow-up 4: "Your push provider has an outage for 20 minutes. What happens to notifications?"**
Critical notifications retry with backoff and fall back to another channel: SMS for a login alert, email for a payment issue. Social pushes back up in the `social` queue; once their age exceeds the freshness limit (say 15 minutes), they're **dropped from push** but remain in the in-app bell. When the provider recovers, the backlog drains under rate limits so you don't re-trigger throttling. Users don't get 20 minutes of stale "X liked your post" pushes all at once.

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
Exactly-once inside Kafka covers Kafka-to-Kafka processing. The push provider, the email service and the user's phone are outside that transaction. A sender can call the provider and crash before recording success, and no broker setting can undo a push that already buzzed a phone. Idempotency at the **effect** (dedup key per channel) is the only real protection. See [Messaging Chapter 2](#messaging-delivery).

**Follow-up 6: "How would you A/B test a new ranking model without hurting the feed?"**
Shadow first: run the new model on a copy of traffic and log its rankings without serving them. Then serve it to 1% of users with guardrail metrics (latency, crash rate, session length, negative feedback) and automatic rollback. Assignment is sticky per user. Log serving-time features for both arms so the comparison is fair.

**Follow-up 7: "How do you keep the follower lists consistent when someone unfollows during a fan-out?"**
You don't need to. Unfollow updates both follow containers; the fan-out may still push one post to the person who just unfollowed. The **read-time visibility filter** checks the follow relationship for followers-only posts, and for public posts a stray item is harmless. Consistency is enforced where it matters (at read), not during fan-out.

**Follow-up 8: "The bell icon shows an unread count. How do you keep it right at this scale?"**
Store the user's **last-read notification ID** and compute "unread" as notifications newer than it, capped at "99+". Increment a Redis counter on new notifications for a cheap badge, and **reset** it to the true count on each bell open (self-healing). Never try to keep an exact count with distributed increments and decrements forever; it drifts.

## Key takeaways

1. **The feed is two problems:** cheap reads and bounded writes. The hybrid fan-out puts each cost where it's small.
2. **Celebrity mode is a cost decision**, recomputed often and checked mid-flight, not a fixed follower count.
3. **Timelines are hints; truth is checked at read time.** That's how deletes, edits, blocks and privacy work at scale.
4. **Cursor pagination over a ranked snapshot** stops duplicates and skips.
5. **Ranking needs a latency budget and a fallback.** A fast decent feed beats a slow perfect one.
6. **Notifications are mostly about not sending:** preferences, grouping, budgets, quiet hours and digests.
7. **Isolate priorities** with separate queues and sender pools. A blast must never delay a security alert.
8. **Idempotency at the effect** (dedup per channel) is the only real defence against duplicate pushes.
9. **Stagger blasts and pre-scale the read path**, or your own notification takes down your app.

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
