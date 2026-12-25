---
title: Case study 1 · URL shortener and distributed rate limiter
track: System Design
date: 2026-12-01
summary: Designing PulseStream's pls.to share links for 100 million daily users, from start to finish, and the distributed rate limiter that protects them, and every other PulseStream API, from floods of requests.
---

Priya posts a preview of her next Drop. The link under it fills four lines, and where its end should be, there are three dots. After this page, you can design short links for 100 million daily users. You can also design the rate limiter that stops one caller from flooding them.

## Learning objectives

After reading this page, you'll be able to:

- Estimate traffic and storage before you design.
- Create short codes that don't clash and can't be guessed.
- Serve very busy links with layers of cache.
- Count clicks without slowing down redirects.
- Design a rate limiter that works across many servers.

## In short

A URL shortener looks like a small weekend project. You take a long URL and give back a short code. When someone clicks, you redirect them (send them to the long URL).

At 100 million daily users it teaches you much more:

- **key generation** (how to create the short codes);
- **read-heavy caching** (saving copies of data that is read very often);
- **hot keys** (one item that gets a huge share of the traffic);
- **analytics** (click reports) at a billion events a day;
- **abuse** (people misusing the service).

Anyone on the internet can flood a public endpoint (a public web address of your service) with requests. So this case study has a second part: a **distributed rate limiter** (a limit on requests, shared by many servers).

It answers "is this caller allowed?" in about a millisecond. It does this in every region, even when part of it is broken.

## Words you need

| Word | Simple meaning |
|---|---|
| Redirect | A reply that says "go to this other address" |
| Cache | A fast, temporary copy of data |
| Edge / POP | Servers close to the user (POP means point of presence) |
| Origin | Your own servers, behind the edge |
| p99 | 99 out of 100 requests are faster than this time |
| QPS | Queries (requests) per second |
| Partition key | The field the database uses to decide where to store an item |
| Point read | Reading one item directly by its key |
| TTL | Time to live: how long data stays before it is deleted |
| Rate limiter | A part that says "too many requests, please wait" |
| Token bucket | A limit method: each request spends a token, and tokens refill over time |
| Atomic | Happens completely as one step. Nothing can get in between. |
| Fail open / fail closed | When broken, allow everything / refuse everything |
| Idempotency key | An ID that lets the server spot a retried request |

## The story

It is year 5. PulseStream has just reached **100 million daily active users**. Every video, every Drop and every creator profile has a **Share** button. Until now, that button made URLs like this:

```plaintext
https://www.pulsestream.app/v/7f3c9e2a-41b8-4d0e-9a61-2b7c1e5d8f04?ref=share&src=android&cr=priya&utm_campaign=drop-autumn
```

Rajesh, the CEO, holds his phone up in the Monday product meeting.

The screen shows a screenshot from last night. It is Priya's preview post. PulseStream's link is spread over four lines of the caption box. The end of the link is cut off and shows "...".

"Priya shared her new Drop preview on three other platforms last night. **Two of them cut the link off** at the question mark. One of them showed it as a long block of nonsense. We lost maybe a third of the clicks. I want short links. `pls.to/something`. By the autumn Drop."

Meera, the CTO, turns to you. "Short links are easy. But we need short links for a hundred million people. Creators must see click reports. The links must never break. Spammers must not be able to misuse them. That needs a real design. Can you have one on the whiteboard by Thursday?"

Amit leads Core Platform. He adds the part that nobody wanted to say. "Also, last week a botnet (a network of hijacked computers) attacked our comment API. In one hour it sent **2.3 million** junk calls from fake accounts. We need a proper rate limiter. Today each pod (one running copy of the app) keeps its own count in memory. That is not enough. If we build a public short-link service, it will need a rate limiter first."

So this case study has two parts:

1. **pls.to**, the URL shortener.
2. **The PulseStream rate limiter**. It is a shared platform service. pls.to uses it first. Every other API uses it next.

> **Aha!** These two problems belong together.
>
> - A URL shortener is the best example of a **read-heavy, public, abusable** endpoint. It is mostly read, anyone can reach it, and people can misuse it.
> - The rate limiter is the best example of a **write-heavy, latency-critical, shared-state** service. It writes a lot, it must be very fast, and many servers share its data.
>
> Designing both teaches you most of Part II and Part III of this track.

## Step 1 · Requirements

A good design starts with questions, not with drawing boxes. (For an interview, see [the 45-minute framework](#sd-interview-framework).)

**In plain English:** pls.to swaps a long address for a short one. It sends anyone who clicks to the right place, quickly, for years. The limiter decides, in about a millisecond, whether a caller has already used their fair share.

**The everyday analogy:** a cloakroom ticket. You hand over a big coat and get a small numbered tag. You show the tag and get the same coat back, even years later. The rate limiter is the doorman who stops one person from collecting forty coats a minute.

But a cloakroom has one counter. pls.to answers 58,000 tags a second from every continent.

### Functional requirements: pls.to

Functional requirements are the things the system must do.

"Create a link, follow a link," says Amit. "That's two lines. Why does the table have six?"

"Look at F6," you say. "One day a link turns out to be harmful. Then we have to switch it off everywhere, within a minute."

| # | Requirement | Notes |
|---|---|---|
| F1 | Create a short link for any PulseStream URL (verified creators can also use external URLs) | Returns `https://pls.to/<code>` |
| F2 | Redirect `pls.to/<code>` to the long URL | The busiest path |
| F3 | Optional **custom alias** (a name the creator chooses) for verified creators | `pls.to/priya-drop` |
| F4 | Optional **expiry** (end) date | Default: content links never expire. Campaign links expire after 30 days. |
| F5 | **Click analytics** for the link owner | Clicks per day, country, platform, referrer (where the click came from), unique visitors (an estimate is fine) |
| F6 | Owners and Trust & Safety (the team that stops abuse) can **disable** a link | Must work everywhere within a minute |

### Functional requirements: rate limiter

| # | Requirement |
|---|---|
| R1 | Limit by **user**, **IP**, **API key**, **device** and **endpoint**, in any combination |
| R2 | Different limits per **tier** (user level: free user, verified creator, partner API key) |
| R3 | Rules change **without a deploy**. They can run in **shadow mode** (count but do not block). |
| R4 | Tell callers their limit in standard **response headers**. When blocked, return **429 Too Many Requests** with `Retry-After` (how long to wait). |

### Non-functional requirements

These say how well the system must work.

"A link *never* points somewhere else?" asks Rajesh. "Never is a big word."

"Priya prints a link on a poster," you say. "Nobody can change the poster afterwards. So the link has to stay right."

| Property | Target | Why |
|---|---|---|
| Redirect latency (delay) | p99 under **50 ms** at origin. Most redirects come from the edge in a few ms. | A slow redirect feels like a broken link |
| Availability (time it works) | Redirects **99.99%** (about 52 minutes down a year). Link creation 99.9%. | If a share link is dead, you lose that viewer for good |
| Durability | A created link **never** points somewhere else | Links are printed on posters and placed in old posts |
| Limiter overhead (extra time) | p99 under **2 ms** added to each request | It runs on every API call |
| Limiter accuracy | Within about **5%** of the set limit | Being exact costs too much (see below) |
| Scale | 100M DAU (daily active users). One viral link can spike to 10×. | Priya has 40 million followers |

### Out of scope

We will not build these:

- A public URL shortener for the whole internet. It is only for PulseStream content and verified creators.
- Changing where an existing short link points. This is a design choice (see Deep dive 3).
- Billing partners for API use. The rate limiter produces the counts. Another system does the billing.

> **Boundary check:**
>
> - 99.99% is for **redirects** only. Creation gets 99.9%, because a creator can try again. A viewer who clicks a dead link just leaves.
> - "Within about 5%" means the limiter may allow 31 comments a minute when the limit is 30.
> - Some rules must be exact, such as a cap on OTPs (one-time passwords). Those need a different, slower design.

> **Mini-challenge:** Rajesh asks to let creators "fix a typo" in where a link points. What do you offer instead?

<details><summary>Answer</summary>

Make a new link. Disable the old one with a friendly page that points to the new one.

If links could be repointed, a link that passed every safety check could later become a scam. Also, every cache layer would need a refresh. Today we only need to remove disabled links from the caches.

</details>

> **Watch out!** "Can a link's destination change after it is created?" sounds like a small product question. It decides your **caching strategy**, your **HTTP status code** and your **abuse model** (how people could misuse it). Always ask it early.

## Step 2 · Back-of-the-envelope

For every new link, there are about 100 clicks. That one fact shapes the whole design.

For the method and the speed numbers, see [Numbers every engineer should know](#sd-numbers).

**The everyday analogy:** a library with 18 billion books, where almost everyone asks for this week's bestsellers. You do not make the whole building faster. You put a bestseller shelf by the door. The 10 GB hot set (the data used most) is that shelf.

### Assumptions

"One in ten users shares something each day?" asks Meera. "Where do you get that from?"

"It's a guess," you say. "But it stands in the table, so everybody can argue with it. If two in ten share, all the write numbers double."

| Assumption | Value | Reasoning |
|---|---|---|
| Daily active users | 100 million | Given |
| New short links per user per day | 0.1 | One in ten users shares something each day |
| Read : write ratio | 100 : 1 | Each shared link is clicked about 100 times on average |
| Peak-to-average ratio | 5× | Busy evenings. 10× on one viral link. |
| Retention | 5 years | Links live forever, but we plan storage for 5 years |
| Average record size | 500 bytes | Code, long URL (about 200 bytes), owner, timestamps, flags, other details |

### Write load (link creation)

```text
new links per day = 100,000,000 x 0.1 = 10,000,000
average write QPS = 10,000,000 / 86,400 s
                  ~ 116 writes/s
peak write QPS    = 116 x 5 ~ 580 writes/s
                    (plan for ~1,200/s on Drop days)
```

### Read load (redirects)

```text
redirects per day = 10,000,000 x 100 = 1,000,000,000
average read QPS  = 1,000,000,000 / 86,400
                  ~ 11,600 redirects/s
peak read QPS     = 11,600 x 5 ~ 58,000 redirects/s
single viral link = could be 50,000+/s on ONE code
                    when Priya posts
```

### Storage over 5 years

```text
links in 5 years = 10,000,000 x 365 x 5
                 ~ 18.25 billion links
raw storage      = 18.25e9 x 500 bytes ~ 9.1 TB
with indexes/overhead (~2x) and 3 replicas
                 ~ 55 TB physical
                   (the managed service handles replicas)
```

### Key space

The key space is the number of possible codes. How long must a code be? With base62 (`0–9`, `a–z`, `A–Z`, which is 62 characters):

```text
62^6 = 56,800,235,584 ~ 56.8 billion
       -> 18.25B links would use 32% of it. Too tight.
62^7 = 3,521,614,606,208 ~ 3.5 trillion
       -> 18.25B links use 0.5%. Comfortable.
62^8 = 218,340,105,584,896 ~ 218 trillion
       -> plenty, but one extra character on every link.
```

**Seven characters.** `pls.to/` plus 7 characters is 14 characters. That is short enough for any platform, poster or text message.

### Bandwidth

Bandwidth is the amount of data sent per second.

```text
redirect response ~ 500 bytes (status line,
                    Location header, cache headers)
average egress    = 11,600 x 500 B ~ 5.8 MB/s
peak egress       = 58,000 x 500 B ~ 29 MB/s
                    (trivial; the edge absorbs most of it)
```

### Cache memory

This uses the classic 80/20 rule: a small share of the links gets most of the clicks.

```text
distinct links clicked per day ~ 100,000,000
  (an assumption: 1B clicks spread over ~100M links)
cache the hottest 20% = 20,000,000 links x 500 B
                      ~ 10 GB
```

10 GB fits easily in one Redis node (server) per region. **The total data is 9 TB, but the data in active use is small.** This is why the system is cheap.

### Analytics events

```text
click events per day = 1,000,000,000 x ~200 bytes each
                     ~ 200 GB/day raw
average event rate   = 11,600 events/s ~ 2.3 MB/s
peak                 ~ 58,000 events/s ~ 12 MB/s
```

### Rate limiter load

```text
API requests per user per day ~ 50
  (feed, comments, likes, links, search...)
API requests per day   = 100M x 50 = 5 billion
average limiter checks = 5e9 / 86,400 ~ 58,000/s
peak (5x)              ~ 290,000 checks/s,
                         across all regions
```

"So the limiter is the small part of this job," says Rajesh.

"Look at the last line," you say. "It's five times the peak of the redirects. And each check reads shared data, changes it and writes it back. So the limiter needs as much care as the shortener."

> **Aha!** Compare the two side by side.
>
> - pls.to has **100× more reads than writes**, and only a small part of the data is busy. This is a caching problem.
> - The rate limiter does **one write for each read**, 290,000 times a second, with only 2 ms allowed. This is a shared-state problem.
>
> They are on the same platform, but they behave in opposite ways.

> **Boundary check:** the 80/20 split is an assumption. Share links are even more uneven. A Drop preview can get millions of clicks, while most links get only a few. That helps the cache. But the many one-click links still reach Cosmos DB. So load on the origin grows with the number of **different** links, not with total clicks.

**Edge cases and exceptions:**

- **Crawlers and link previews.** A crawler is a program that visits links. Each platform that shows a preview opens the link once per post, often before any person clicks. Count these as bots in analytics (Deep dive 6). They are still real load.
- **Peaks on one code.** "58,000 a second" is spread over many links. "50,000 a second on one code" is a different problem. The edge solves it (Deep dive 2).

> **Mini-challenge:** at 10× (1 billion DAU), do seven characters still work?

<details><summary>Answer</summary>

- Five years of links becomes 182.5 billion.
- That is about 5.2% of 62^7.
- So first-try collisions (the code is already taken) get close to 5%.
- The 1% alert fires around the end of year 1.

Creation still works, because it retries. But it is time to give new links 8-character codes, as Step 7 plans. Old links keep working.

</details>

## Step 3 · API design

**In plain English:** two public calls matter: create a link, and follow a link. All other calls are for owners and admins.

**The everyday analogy:** a coat counter has two windows, "leave a coat" and "collect a coat". On a busy night, only the collect window has a queue. That is why `GET /{code}` is built for speed, and `POST /v1/links` is built for care.

### pls.to

```http
POST /v1/links
Authorization: Bearer <token>
Idempotency-Key: 6c1f0e4e-...                ← retries must not create two links
Content-Type: application/json

{
  "longUrl": "https://www.pulsestream.app/v/7f3c9e2a-...",
  "alias": "priya-drop",                       ← optional, verified creators only
  "expiresAt": "…",                            ← optional
  "campaign": "drop-autumn"                    ← optional analytics tag
}

201 Created
{
  "code": "aZ81kQw",
  "shortUrl": "https://pls.to/aZ81kQw",
  "longUrl": "https://www.pulsestream.app/v/7f3c9e2a-...",
  "expiresAt": null
}
```

```http
GET /aZ81kQw                 (on the pls.to host)

302 Found
Location: https://www.pulsestream.app/v/7f3c9e2a-...
Cache-Control: public, max-age=60            ← short edge caching; see Deep dive 2
```

| Endpoint | Purpose |
|---|---|
| `POST /v1/links` | Create a link (rate-limited per user and per IP) |
| `GET /{code}` | Redirect (rate-limited per IP at the edge only) |
| `GET /v1/links/{code}` | Link details for the owner |
| `DELETE /v1/links/{code}` | Owner disables a link (after this it returns `410 Gone`) |
| `GET /v1/links/{code}/stats?from=&to=&groupBy=day,country` | Analytics for the owner |

### Rate limiter

The limiter is a **library plus a shared store**, not a separate service called over the network (see Deep dive 7). It does have an admin API:

| Endpoint | Purpose |
|---|---|
| `PUT /v1/rules/{ruleId}` | Create or update a rule (each change gets a version) |
| `POST /v1/rules/{ruleId}/shadow` | Run a rule in shadow mode |
| `GET /v1/usage?key=user:123&rule=comments-per-min` | Current usage, for support and debugging |

Every rate-limited API response has these headers (Deep dive 10):

```http
RateLimit-Limit: 30
RateLimit-Remaining: 12
RateLimit-Reset: 41
```

A blocked call returns:

```http
429 Too Many Requests
Retry-After: 41
RateLimit-Limit: 30
RateLimit-Remaining: 0
RateLimit-Reset: 41
```

> **Boundary check:**
>
> - `Idempotency-Key` protects one client's retries only. Two people who share the same video get two links, on purpose.
> - The rate-limit headers describe **this** rule for **this** caller. They do not describe every other limit on the way. A block at the edge can arrive with no headers at all.

**Edge cases and exceptions:**

- **The same key, a different body.** A buggy client uses one `Idempotency-Key` again for a different URL. Return an error, not the first link. Otherwise the client shares the wrong video without knowing.
- **A deleted link at the edge.** `DELETE` must also purge (remove the cached copy from) Front Door. If not, the POPs keep sending the old `302` until `max-age` (cache lifetime) ends.

> **Mini-challenge:** a mobile app gets a timeout on `POST /v1/links` and tries again without an `Idempotency-Key`. What does the creator get?

<details><summary>Answer</summary>

Two links to the same video. The creator never sees the first one.

This is mostly harmless. But the click reports are split between the two links, and the creation limit is counted twice. With the key, the retry returns the first link instead.

</details>

## Step 4 · Data model

### Links (Cosmos DB for NoSQL, container `links`)

**In plain English:** there is one document (record) per link, stored under its own code. So every redirect is one direct lookup. All other data is a copy, arranged to answer a different question.

**The everyday analogy:** a coat rail where the hanger number **is** the ticket number. You need no index and no search. You walk straight to hanger 4417. But you cannot find an owner's coats by hanger number. So "list my links" needs a second rail, sorted by owner.

```json
{
  "id": "aZ81kQw",                    // the short code; also the partition key
  "code": "aZ81kQw",
  "longUrl": "https://www.pulsestream.app/v/7f3c9e2a-...",
  "ownerId": "user_88213",
  "kind": "random",                   // random | alias
  "campaign": "drop-autumn",
  "createdAt": "…",
  "status": "active",                 // active | disabled | quarantined
  "ttl": -1                           // per-item TTL in seconds; -1 = never expires
}
```

| Choice | Value | Why |
|---|---|---|
| Partition key | `/code` | Every redirect is a **point read** by code. This is the cheapest and fastest operation in Cosmos DB (about 1 RU, the database's cost unit, for a 1 KB item). Codes are random, so writes spread evenly across partitions. |
| Secondary access (a second way to find data) | "List my links" | A separate container `links_by_owner` with partition key `/ownerId`. The change feed (a stream of database changes) fills it. **Never** search across all partitions on the busy container. |
| Expiry | Cosmos DB **per-item TTL** | The database deletes expired links for you. No cleanup job is needed. |
| Uniqueness | `id` is unique within a partition, and partition = code | A **conditional create** (create only if it does not exist) fails with `409 Conflict` if the code is taken. No locks and no separate unique index. |

> **Why Cosmos DB for the links, and not Table Storage?** Table Storage can also find one row by its key, and it's simpler. But nobody promises its response time, and one partition gives about 2,000 entities a second. A redirect has only 50 ms at the origin. Cosmos DB promises under 10 ms for the read. **I'd change when** the links are for internal use and a slow answer is fine. [Duel in detail](#why-cosmos/h-cosmos-db-or-table-storage)

### Click analytics (aggregates)

Aggregates are totals. For example, one small document says how many clicks one link got from India on one day.

```json
{
  "id": "aZ81kQw|2026-…-14|IN",       // code | day | country
  "code": "aZ81kQw",                   // partition key: all stats for one link together
  "day": "…",
  "country": "IN",
  "clicks": 48211,
  "uniquesHll": "base64…"             // a HyperLogLog sketch, see Deep dive 6
}
```

Raw click events go to **Event Hubs**. Its Capture feature saves them in the data lake (large, cheap storage). Owners see totals. Analysts search the raw data.

### Rate limiter state (Azure Managed Redis)

```text
key:   rl:comments-per-min:user:88213
       (no hash tag: each script touches one key,
        so buckets spread across cluster shards)
type:  hash  { tokens: "17.4", ts: "1764..." }
TTL:   2 x the time to refill a full bucket
       (idle keys disappear on their own)
```

### Rate limiter rules (Azure App Configuration)

```json
{
  "ruleId": "comments-per-min",
  "match": { "endpoint": "POST /v1/comments" },
  "key": ["user"],
  "algorithm": "token-bucket",
  "tiers": {
    "free":    { "capacity": 10, "refillPerSecond": 0.5 },
    "creator": { "capacity": 60, "refillPerSecond": 2 }
  },
  "mode": "enforce",                  // enforce | shadow
  "failMode": "open",                 // open | closed, see Deep dive 9
  "version": 14
}
```

> **Boundary check:** storing by code makes redirects perfect. It makes every other question expensive. "Top links this week" or "all links to this video" cannot come from `links`. They need their own copies or the analytics store.

**Edge cases and exceptions:**

- **TTL must be switched on for the container.** A `ttl` on an item does nothing unless TTL is on for the container. The bicep below sets `defaultTtl: -1` for this reason. If you forget it, campaign links never expire.
- **Codes are case-sensitive.** `aZ81kQw` and `az81kqw` are different documents. Never change random codes to lower case anywhere.

> **Mini-challenge:** why is the limiter state in Redis, and not in Cosmos DB next to the links?

<details><summary>Answer</summary>

Every limiter check reads, changes and writes data. At peak that is 290,000 a second, with only 2 ms allowed. The data is useless after a minute.

Saving each check safely to disk, with copies, would cost far more. It would also be too slow. If we lose a bucket, one caller simply gets a new allowance.

</details>

Start at `LINK`. `LINK_BY_OWNER` is only a copy, so that nobody has to search all links:

```mermaid
erDiagram
  OWNER ||--o{ LINK : "creates"
  LINK ||--|| LINK_BY_OWNER : "copied by the change feed"
  LINK ||--o{ DAILY_STATS : "clicks roll up into"
  RULE ||--o{ BUCKET : "one bucket per subject"
  LINK {
    string code PK "also the partition key"
    string longUrl
    string ownerId
    string kind "random or alias"
    string status "active, disabled or quarantined"
    int ttl "-1 means never expires"
  }
  LINK_BY_OWNER {
    string ownerId "partition key"
    string code
  }
  DAILY_STATS {
    string id PK "code, day and country"
    string code "partition key"
    int clicks
    string uniquesHll
  }
  RULE {
    string ruleId PK
    string algorithm
    string mode "enforce or shadow"
    string failMode "open or closed"
    int version
  }
  BUCKET {
    string key PK "rule plus subject, in Redis"
    float tokens
    int ts
  }
```

- Links, the owner index and stats live in Cosmos DB.
- Rules live in App Configuration.
- Buckets live in Redis and disappear when not used.

## Step 5 · High-level design

**In plain English:** clicks and link creations take different paths. A click passes through layers of caches and never waits for anything slow. A creation passes through the limiter and safety checks, then writes to the database.

**The everyday analogy:** a toll gate on a motorway, with a FASTag lane and a cash lane. Most cars pass quickly through the tag lane (the edge cache). The cash lane is slower but rarely used (Cosmos DB). Creating a link is like the office where you apply for a new tag: first checks, then paperwork.

```mermaid
flowchart TB
  U["Viewer clicks pls.to/aZ81kQw"] --> FD["Azure Front Door<br/>edge cache + WAF rate rules"]
  C["Creator taps Share"] --> FD
  FD -->|"cache miss"| R["Redirect service<br/>Container Apps"]
  FD --> API["Link API<br/>Container Apps"]
  R --> L1["In-process LRU<br/>top hot links"]
  R --> RC["Azure Managed Redis<br/>link cache"]
  R --> DB["Cosmos DB<br/>links container"]
  API --> RL["Rate limiter library"]
  RL --> RLS["Azure Managed Redis<br/>limiter state"]
  API --> DB
  API --> SCAN["URL safety scanner"]
  R -.->|"click event"| EH["Event Hubs"]
  EH --> SA["Stream Analytics<br/>windowed counts"]
  SA --> AGG["Cosmos DB<br/>stats container"]
```

How one click moves through the system:

1. The viewer's browser looks up `pls.to`. DNS (the internet's address book) sends it to a nearby Front Door point of presence (see [Chapter 1](#sd-networking)).
2. If the edge has a fresh saved redirect for that code, it answers in a few milliseconds. Done.
3. If not (a miss), Front Door calls the **redirect service** in the nearest healthy region.
4. The service checks an in-process LRU (a small cache in the app's own memory, for the busiest few thousand links). Then it checks Redis, then Cosmos DB.
5. It returns `302` with the long URL. It sends a click event to Event Hubs **in the background**. The redirect never waits for analytics.

How one creation moves through the system:

1. The app calls `POST /v1/links` through Front Door.
2. The link API asks the **rate limiter**: "may user 88213 create a link?" This is one trip to Redis and back.
3. It checks the URL with the **safety scanner**. PulseStream URLs on the allowed list skip this.
4. It creates a code and does a **conditional create** in Cosmos DB. If the code is taken (rare), it tries again.
5. It also writes the link to Redis and returns `201`.

> **Boundary check:** "the nearest healthy region" assumes the link already exists there. Say a link is created in Central India and clicked in West Europe a moment later. Cosmos DB must first copy it between regions. This is usually quick, but never instant.

**Edge cases and exceptions:**

- **A click that is faster than the copy.** The read in Europe finds nothing. The negative cache (a saved "not found" answer) then remembers this for 60 seconds. The creator's first share looks broken. So on a miss, read again from the write region before you save "not found".
- **Analytics down, redirects fine.** The sender keeps events in a buffer (a waiting area). When it is full, it drops events. This is on purpose: losing a click count is better than losing a click.

> **Mini-challenge:** the edge, the in-process LRU and Redis all hold a link. Trust & Safety disables it. Which layer can keep sending it the longest, and for how long?

<details><summary>Answer</summary>

Without a purge, the edge can serve it for up to 60 seconds, and the in-process LRU for up to 30. Redis is deleted at once.

That is why disabling also purges Front Door, and why the LRU TTL is short. The worst case is about 30 seconds after the purge.

</details>

## Step 6 · Deep dives

> [!IMPORTANT]
> Never let click counting slow down a redirect. Send the event in the background.

### Deep dive 1: generating the short code

Interviewers ask this first. There are five good answers.

**The everyday analogy:** a raffle with 3.5 trillion tickets in a drum. You pull a ticket at random. If someone already has that number, you put it back and pull again. Only half a percent of tickets are taken, so you almost never pull twice.

**Option A: hash the long URL.** A hash turns any text into a fixed-looking number. Use SHA-256 on the URL. Take the first 42 bits (62^7 needs about 41.7 bits). Write them in base62.

1. Hash the URL. Add the owner ID if two users with the same URL should get different links.
2. Take the first 7 base62 characters.
3. Try to insert. If the code already exists **for a different URL**, add a counter to the input and hash again.

**Option B: a global counter, written in base62.** Link number 1 is `0000001`. Link number 3,521,614,606,207 is `ZZZZZZZ`.

1. Add one to a counter, as one atomic step.
2. Write the number in base62.
3. Insert. There are never collisions.

**Option C: range allocation.** This is like B. But each app instance (copy of the app) **takes a block** of numbers, say a million, from a small shared table. Then it hands them out itself, with no network call.

**Option D: a key service that makes codes in advance.** A background job creates random unique codes and puts them in a "free keys" table. The API takes one for each link.

**Option E: random code plus conditional create.** Make 7 random base62 characters with a cryptographic random number generator (one that cannot be predicted). Insert only if the code does not exist. If it exists (rare), make a new one.

| Option | Collisions | Coordination (servers must agree) | Guessable? | Hot spot risk | Complexity |
|---|---|---|---|---|---|
| A. Hash of URL | Possible. Must check and hash again. | None | No | None | Medium |
| B. Global counter | Never | **Every** write uses one counter | **Yes**: `aZ81kQw` + 1 is the next link | The counter itself | Low, but it slows everything |
| C. Range allocation | Never | Once per million links | Yes, unless you mix up the numbers | None | Medium |
| D. Key service | Never | A separate service with its own storage and ways to fail | No | The free-key table | High |
| E. Random + conditional create | Rare (about 0.5% at 18B links), then retry | None | No | None | **Low** |
| Snowflake ID → base62 (a time-based unique ID) | Never | Each worker needs a clock and ID ([Chapter 9](#sd-coordination)) | Partly (in time order) | None | Medium, and codes become **11 characters** |

"A counter never collides," says Amit. "And I can write it in two minutes. Why not take that?"

"Priya sends an unlisted video to her manager as `pls.to/aZ81kQw`," you say. "What does the next link look like?"

Amit changes one letter in his head and stops smiling.

> **Aha!** Guessable codes are a bigger problem than people think. With a counter, anyone can try `pls.to/aZ81kQw`, `pls.to/aZ81kQx`, `pls.to/aZ81kQy` and so on. They can collect every unlisted video ever shared. Numbers in order are a **privacy bug** in a public URL. If you choose B or C, you must first scramble the number with a secret key (for example a small Feistel network).

**PulseStream chooses Option E.** At our size, the chance that a new random code is already taken is about the share of codes in use:

```text
probability of a collision on one attempt
  ~ links_used / key_space
  year 1:  3.65e9 / 3.52e12 ~ 0.10%
  year 5: 18.25e9 / 3.52e12 ~ 0.52%
probability of two collisions in a row (year 5)
  ~ 0.0052^2 ~ 0.003%
```

So we try up to 5 times. We send an alert if retries ever go above 1%. That would mean the key space is filling up, or the random generator is broken.

This needs no coordination, no counter and no extra service. The codes cannot be guessed.

```csharp
// Shape only: check names against the package versions you install.
using System.Security.Cryptography;
using Microsoft.Azure.Cosmos;

public static class Base62
{
    private const string Alphabet =
        "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";

    // 7 characters, each chosen uniformly from 62 symbols, using a CSPRNG.
    public static string RandomCode(int length = 7)
    {
        Span<char> chars = stackalloc char[length];
        for (int i = 0; i < length; i++)
            chars[i] = Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)];
        return new string(chars);
    }

    // Used for counters and Snowflake IDs, if you ever switch strategy.
    public static string Encode(ulong value)
    {
        if (value == 0) return "0";
        var sb = new System.Text.StringBuilder();
        while (value > 0) { sb.Insert(0, Alphabet[(int)(value % 62)]); value /= 62; }
        return sb.ToString();
    }
}

public sealed class LinkWriter(Container links, ILogger<LinkWriter> log)
{
    public async Task<LinkDoc> CreateAsync(string longUrl, string ownerId, CancellationToken ct)
    {
        for (int attempt = 1; attempt <= 5; attempt++)
        {
            var code = Base62.RandomCode();
            var doc = new LinkDoc(code, code, longUrl, ownerId, "random", DateTimeOffset.UtcNow, "active", -1);
            try
            {
                // CreateItemAsync fails with 409 Conflict if the id already exists in this partition.
                await links.CreateItemAsync(doc, new PartitionKey(code), cancellationToken: ct);
                return doc;
            }
            catch (CosmosException ex) when (ex.StatusCode == System.Net.HttpStatusCode.Conflict)
            {
                log.LogWarning("Short-code collision on attempt {Attempt}", attempt);  // metric + alert if frequent
            }
        }
        throw new InvalidOperationException("Could not allocate a short code after 5 attempts.");
    }
}

public sealed record LinkDoc(string id, string code, string longUrl, string ownerId,
                             string kind, DateTimeOffset createdAt, string status, int ttl);
```

> **Watch out!** Do not use `System.Random` for codes. Its output can be predicted, so the codes are as guessable as a counter. `RandomNumberGenerator` is the secure (cryptographic) one.

> **Boundary check:** random codes are cheap only while most codes are still free. The retry cost grows as more are used. That is why the alert watches retries, not errors. You see the space filling months before any share fails.

**Edge cases and exceptions:**

- **Rude codes.** One day a random 7-character code will spell an insult. Check new codes against a small block list. If one matches, make another. This rarely costs one more retry.
- **Characters that look alike.** `0`/`O` and `l`/`1` confuse people who type a code from a poster. Base62 keeps them to get more codes. For codes that people will type, use a custom alias.

> **Mini-challenge:** a bug makes `RandomCode` use only lowercase letters and digits (36 symbols). What happens at year 5?

<details><summary>Answer</summary>

- 36^7 is about 78 billion.
- So 18.25 billion links fill 23% of it.
- About 23% of first tries collide.
- Five failures in a row happen about 0.06% of the time.
- So a few creations in every 10,000 fail completely.

The 1% retry alert fires when 1% of the codes are used. At 10 million new links a day, that is after about 78 days, years before a creation fails. That is why the alert exists.

</details>

**Same URL, same code?** Option A removes duplicates for free: everyone who shares the same video gets the same code. That sounds efficient. But it has two problems:

- It **mixes analytics** (whose clicks are they?).
- It **leaks behaviour** (you can test whether a private URL was ever shortened).

PulseStream gives each owner their own link. For example, Priya and her manager share the same video. Each of them sees only their own clicks. Storage is cheap.

### Deep dive 2: 301, 302, or something in between?

| Status | Meaning to browsers | Effect on us |
|---|---|---|
| **301 Moved Permanently** | "Remember this forever." Browsers and proxies may cache it with no time limit. | Repeat clicks never reach us. **We lose analytics**, and we **cannot disable** a link that later becomes harmful. Cheapest. |
| **302 Found** / **307 Temporary Redirect** | "Ask me again next time." | Every click reaches *some* part of our system. Analytics stay correct, and disabling works. |
| **308 Permanent Redirect** | Like 301, but keeps the HTTP method (GET, POST and so on) | Same good and bad points as 301 |

PulseStream uses a mix of the two.

**The everyday analogy:** a 301 is like moving house and telling the post office "forward my mail forever". A 302 is like a note on the door: "back in a minute, ask again". With the first, the post office never asks again, so you cannot change your mind. With the second, you can.

1. Return **302** to browsers, with `Cache-Control: public, max-age=60`.
2. **Front Door caches** the redirect at the edge for up to 60 seconds.
3. Browsers do not keep it for long. So disabling a link works within about a minute (F6).
4. Analytics come from **two places**. The redirect service sends events when the edge does not have the link. Front Door's access logs (sent through diagnostic settings) cover the clicks the edge answers.

> **Aha!** For a very busy link, the edge handles almost everything. Say Priya's link gets 50,000 clicks a second, and each edge POP asks for it at most once a minute. Then the origin sees **one request per minute per POP** for that link. The CDN (content delivery network, the edge servers) *is* the hot-key solution.

> **Watch out!** You may be tempted to set a long `max-age` on redirects to save money. Then your 302 acts like a 301. Disabling a harmful link then takes as long as the cache lifetime. Keep it short. **Purge** the edge when Trust & Safety disables a link (Front Door can purge cached paths).

**Worked example:**

1. Priya's preview gets 50,000 clicks a second. That is 3 million a minute.
2. Say 100 Front Door points of presence serve it (illustrative).
3. Each one asks the origin once a minute.
4. So the origin sees about 100 requests a minute. That is under 2 a second.

Cosmos DB does not even notice.

> **Boundary check:** browsers may still cache a `302` with `max-age=60` themselves. A viewer who clicks twice in a minute is counted once at the edge and not at all at the origin. So analytics count "clicks that reached us", not "clicks made".

### Deep dive 3: custom aliases, expiry and immutability

**Custom aliases** (`pls.to/priya-drop`) are stored in the same container and share the same set of codes as random ones.

**The everyday analogy:** a personal number plate. It is yours. It must pass a rude-words check. And the office never gives the same plate to someone else while old photos still show it.

1. Make the text standard: lower case, only `a–z`, `0–9` and `-`, length 4 to 30.
2. Reject **reserved words** (`login`, `api`, `admin`, `help`...), other companies' brand names, and anything on the rude-word or fake-identity lists.
3. Require at least one `-`, or a length of 8 or more. Then an alias can never match a 7-character random code. (Random codes never contain `-`.)
4. Do a conditional create, as for random codes. First come, first served.

**Expiry** uses Cosmos DB's per-item TTL. There are two details to watch:

- An expired link should return **410 Gone** with a friendly page ("This Drop has ended"), not a 404. To know that it *existed*, keep a small tombstone record (a "this was deleted" marker) for 90 days after expiry.
- Cache entries must expire **no later than** the link. Redis TTL = the smaller of the cache TTL and the time left before the link expires.

> **Boundary check:** "first come, first served" means someone can register `pls.to/some-brand-drop` before the real creator does. The reserved list and fake-identity checks reduce this. A complaint process handles the rest.

**Edge cases and exceptions:**

- **An expired alias, registered again.** Say `priya-drop` expires and a stranger registers it. Now every old poster points at the stranger's page. That is repointing by another route. Never give an alias to a different owner.
- **Capital letters.** Someone types `pls.to/Priya-Drop`. Aliases are stored in lower case. So the redirect must lower-case alias lookups (codes with a `-`, or not 7 characters long). It must never lower-case random codes.

**Immutability** means a link cannot be changed. pls.to links can be disabled, but they **can never be repointed**. Why so strict?

- A common short-link trick: a link is printed on a poster, and later someone points it to a scam page.
- Because links never change, every cache layer can trust its copy. The only change is "active → disabled", and the purge handles that.

So a link has only a few states in its whole life. None of them changes where it points:

```mermaid
stateDiagram-v2
  state "Expired, tombstone kept" as Expired
  [*] --> Active: conditional create succeeds
  Active --> Quarantined: bad scan verdict or three reports
  Quarantined --> Active: review clears it
  Quarantined --> Disabled: review confirms abuse
  Active --> Disabled: owner or Trust and Safety disables
  Active --> Expired: per-item TTL runs out
  Expired --> [*]: tombstone removed after 90 days
  note right of Quarantined: shows an interstitial warning page
  note right of Disabled: answers 410 Gone and the edge is purged
```

### Deep dive 4: the read path and hot links

"Four places to look for one link?" asks Nisha. "The database needs only a few milliseconds."

"For one link, yes," says Ritu. "At peak, 58,000 clicks a second would all stand at your door. My edge answers most of them before they reach us."

Each layer catches what the layer above did not have.

**The everyday analogy:** a busy pharmacy. The most common medicines are on the counter. The next group is on the shelves behind. The rest is in the stockroom. Only rare orders go to the supplier. Most customers never wait for the stockroom.

| Layer | Holds | Cost when found | How old data is removed |
|---|---|---|---|
| Front Door edge | Recently clicked links, per POP | About 1–10 ms, no call to origin | `max-age=60`, purge on disable |
| In-process LRU | The top few thousand links, per instance | Microseconds | 30-second TTL. A disable takes at most 30 s. |
| Azure Managed Redis | The busiest 20% (about 10 GB), per region | About 1 ms | Written on create, deleted on disable |
| Cosmos DB point read | Everything (9 TB) | A few ms, about 1 RU | Source of truth (the master copy) |

Here is one click for a link that no cache holds yet:

```mermaid
sequenceDiagram
  participant V as Viewer
  participant FD as Front Door edge
  participant RS as Redirect service
  participant RC as Azure Managed Redis
  participant DB as Cosmos DB
  participant EH as Event Hubs
  V->>FD: GET pls.to/aZ81kQw
  alt edge has a fresh copy
    FD-->>V: 302 from the POP in a few ms
  else edge miss
    FD->>RS: forward to the nearest healthy region
    Note over RS: in-process LRU first, then join any in-flight lookup for this code
    RS->>RC: read the cached link
    alt Redis hit
      RC-->>RS: long URL
    else Redis miss
      RS->>DB: point read by code, about 1 RU
      DB-->>RS: link document
      RS->>RC: write through for 6 hours
    end
    RS-->>FD: 302 with max-age=60
    FD-->>V: 302, now cached at this POP
    RS-)EH: click event, fire and forget
  end
```

**Request coalescing** (joining identical requests) protects Redis and Cosmos DB from a sudden rush. Say 500 requests for the same uncached code arrive at the same instant on one instance. Only **one** goes to the store. The others wait for its result. ([Chapter 6](#sd-caching) covers this rush, called a stampede, in detail.)

**Negative caching** helps against bots that try random codes (called cache penetration). A "not found" result is also saved for 60 seconds, under a separate key prefix. For example, a bot asks for the same wrong code a hundred times in one minute. Only the first question goes to the database.

```csharp
// Shape only. One in-flight lookup per code per instance; everyone else awaits the same task.
public sealed class RedirectResolver(IConnectionMultiplexer redis, Container links, IMemoryCache lru)
{
    private readonly ConcurrentDictionary<string, Lazy<Task<string?>>> _inflight = new();

    public async Task<string?> ResolveAsync(string code)
    {
        if (lru.TryGetValue(code, out string? hit)) return Empty(hit!);          // "" means not found or disabled

        var lazy = _inflight.GetOrAdd(code, c => new Lazy<Task<string?>>(() => LoadAsync(c)));
        try { return await lazy.Value; }
        finally { _inflight.TryRemove(code, out _); }
    }

    private async Task<string?> LoadAsync(string code)
    {
        var db = redis.GetDatabase();
        var cached = await db.StringGetAsync($"link:{code}");
        if (cached.HasValue) { Remember(code, cached!); return Empty(cached!); }

        try
        {
            var resp = await links.ReadItemAsync<LinkDoc>(code, new PartitionKey(code));
            var target = resp.Resource.status == "active" ? resp.Resource.longUrl : "";
            await db.StringSetAsync($"link:{code}", target, TimeSpan.FromHours(6));
            Remember(code, target);
            return Empty(target);
        }
        catch (CosmosException ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            await db.StringSetAsync($"link:{code}", "", TimeSpan.FromSeconds(60));   // negative cache
            Remember(code, "");
            return null;
        }
    }

    private void Remember(string code, string target) =>
        lru.Set(code, target, TimeSpan.FromSeconds(30));
    private static string? Empty(string s) => s.Length == 0 ? null : s;
}
```

> **Boundary check:** coalescing works **per instance**. With 200 redirect instances, a new busy link can still cause 200 loads at once. Redis handles that easily, and the edge absorbs almost everything first.

> **Try this yourself:** work out the Cosmos DB cost with and without the caches.
>
> - Say the edge and Redis together answer 90% of requests.
> - Then the database sees about 1,160 point reads a second on average (about 1,200 RU/s).
> - At peak it sees maybe 6,000 RU/s.
> - Without caches, it would be 58,000 RU/s at peak.
>
> **The caches are what make the database cheap.**

### Deep dive 5: link safety and abuse

Spammers love a public shortener, because it hides where a link really goes.

"We check every external link before it is created," says Suresh. "Why check it again a week later?"

"Because the page behind it can change," you say. "On Monday it sells shoes. A week later it asks for passwords."

**In plain English:** check who may create links, how fast, and where the links point. Keep checking after links are shared.

**The everyday analogy:** airport security. You show ID at check-in. Your bag is scanned. There are random checks at the gate. And there is a no-fly list that can change while you are in the air.

1. **Who may create:** signed-in users only. Only verified creators can link to sites outside PulseStream.
2. **How fast:** the rate limiter caps link creation per user, per device and per IP (for example 30 links an hour for free users). This alone stops most mass abuse.
3. **Where to:** each external URL is checked with a URL reputation service (a list of known bad sites) before the link is created. It is **scanned again in the background** a day later and a week later. Harmful sites often turn bad after the link is shared.
4. **If the result is bad:** the link becomes `quarantined` (locked for review). Instead of redirecting, it shows a **warning page**. The edge cache is purged.
5. **Reports:** a "Report link" button sends reports to Trust & Safety. Three reports from different accounts lock the link until a review.

```mermaid
flowchart TB
  A["Create request"] --> B{"Rate limit OK?"}
  B -->|"no"| X["429"]
  B -->|"yes"| C{"PulseStream URL?"}
  C -->|"yes"| E["Create link"]
  C -->|"no"| D{"Reputation check"}
  D -->|"bad"| Y["Reject"]
  D -->|"clean"| E
  E --> F["Schedule re-scans<br/>day 1 and day 7"]
  F -->|"turns bad"| G["Quarantine + purge edge<br/>interstitial page"]
```

**Worked example:**

1. The free-tier limit is 30 links an hour.
2. So one account can make at most 720 a day.
3. A spammer with 1,000 new accounts could make 720,000.

That is why new accounts get a much lower limit that **fails closed** (refuses if the limiter is broken; Deep dive 9). And for external URLs, the real protection is the reputation check, not the limit.

> **Boundary check:** reputation services only know what has been reported. A brand-new phishing page (a page that steals logins) passes the scan. That is why we scan again on day 1 and day 7, and have a report button.

**Edge cases and exceptions:**

- **Redirect chains.** A page that looks clean can itself redirect to a bad one. The scanner must follow all redirects to the final page.
- **Cloaking.** A site can show a harmless page to the scanner and a scam to real users. Scan from different networks and user agents (browser types). Treat user reports as strong signs.

### Deep dive 6: click analytics at a billion events a day

What we need:

- clicks per link by day, country, platform and referrer;
- an **estimate of unique visitors**;
- owner dashboards no more than a minute or two behind.

**The everyday analogy:** a cricket ground counts the crowd at the entry gates in batches and announces the total each over. Nobody stops a fan at the gate to update the scoreboard first. The redirect is the gate. Stream Analytics is the scorer.

1. The redirect service builds a small event. It has the code, time, country (from an edge header), platform (from the user agent), referrer and a hashed (scrambled) visitor ID. It gives the event to an **Event Hubs buffered producer**. The producer collects events in memory and sends them in the background, so the redirect never waits.
2. **Event Hubs** groups events by `code`. So all clicks for one link go, in order, to one partition.
3. **Stream Analytics** counts in one-minute blocks (a tumbling window), by code, country and platform. It **upserts** (inserts or updates) the counts into the Cosmos DB `stats` container.
4. **Capture** writes the raw events to the data lake every few minutes, for analysts and for running the work again.
5. Unique visitors use **HyperLogLog**, a method that estimates a count using very little memory. About 12 KB can estimate millions of different visitors, with about 1% error. These summaries can be **merged**, so daily numbers combine into weekly ones without reading raw data again. (Redis has `PFADD` and `PFCOUNT` built in. This is handy for a live "viewers now" counter.)

```sql
-- Stream Analytics (shape only): clicks per link, country and platform, per minute
SELECT
    code,
    country,
    platform,
    System.Timestamp() AS windowEnd,
    COUNT(*) AS clicks
INTO statsOutput
FROM clicks TIMESTAMP BY eventTime
GROUP BY code, country, platform, TumblingWindow(minute, 1)
```

"About 1% wrong?" asks Meera. "Can we show Priya a number that isn't exact?"

"An exact one needs a full list of visitors, per link and per day," says Nisha. "This one needs 12 KB. And Priya wants to know if it was ten thousand people or a million."

| Choice | Alternative | Why we chose it |
|---|---|---|
| Send events in the background, never block the redirect | Update a counter during the request | The redirect has very little time. Analytics can be a minute late. |
| Event Hubs | Service Bus | A very large stream of facts that can be replayed, with Capture ([Messaging Chapter 5](#messaging-kafka)) |
| Totals worked out each minute | Search the raw events when asked | Owners open dashboards all the time. Searching billions of rows is slow and costly. |
| HyperLogLog for unique visitors | Exact distinct counts | Exact counts need a full list per link per day. HLL needs 12 KB, with about 1% error. |

> **Boundary check:** a full HyperLogLog summary is about 12 KB. Keeping one per link, per day, per country, for 100 million links clicked a day, would be over a terabyte a day. So use the smaller "sparse" form for small counts (Redis switches by itself). Or count unique visitors only for links above a set number of clicks.

**Edge cases and exceptions:**

- **One busy link, one busy partition.** Grouping by `code` sends all clicks of a viral link to one Event Hubs partition. The fix in follow-up 3 (adding a random part to the key) solves it.
- **Late events.** Clicks held on a restarting instance can arrive after their minute has closed. Let the job accept slightly late events. Accept that dashboards change a little afterwards.

> **Watch out!** Bots click links too. In the stream job, filter known bot user agents and data-centre IP ranges. **Label** suspicious traffic instead of deleting it, so you can change your mind later.

### Deep dive 7: the distributed rate limiter: where it lives

Rate limiting can happen at four layers. PulseStream uses three of them, each for a different job.

**In plain English:** the cheapest place to stop a flood is as far from your servers as possible. But only your own code knows who the caller is and what they are allowed to do.

| Layer | Example | Good at | Bad at |
|---|---|---|---|
| **Edge** (Front Door WAF custom rate rules; WAF is a web firewall) | 1,000 requests per minute per IP to pls.to | Stopping floods **before** they reach your servers. Cheap. | It sees only IPs, paths and headers. It does not know the user or their tier. |
| **Gateway** (API Management `rate-limit-by-key`, `quota-by-key`) | 10,000 calls a day per partner API key | Partner keys, products and quotas, with no code | Not very detailed. In some setups each gateway unit counts separately (check the current docs). |
| **Service** (library + shared Redis) | 10 comments per minute per user, by tier | Keys and rules that know the business. Exact error messages. | Needs shared state and careful engineering. This deep dive covers it. |
| Client | The SDK (app code) slows itself down | Being polite | Being trusted. Never depend on it. |

> **Aha!** The edge limit protects **the whole system**. The service limit is a **rule about what one user may do**. You need both. The edge stops the botnet. The service stops one very active user from filling comments with spam. It does not punish others who share the same mobile network IP.

> **Boundary check:** with a library, every team must upgrade to get a fix. So keep the logic in the Lua script and the rules, which you change in one place.

**Edge cases and exceptions:**

- **Carrier-grade NAT.** A mobile company can put thousands of Indian users behind one public IP. So the edge limit per IP must be generous, and the strict limits must be per user.
- **Endpoints without sign-in.** Login and sign-up have no user ID yet. Limit by IP, device and target account (tries on one username), not by caller only.

**Why a library, not a separate limiter service?** Calling a "limiter service", which then calls Redis, doubles the delay. It also adds one more thing that can fail. So the service limiter is a **NuGet package** (a shared .NET library).

Every PulseStream API uses it and talks directly to Redis in its region. The only "service" parts are the rule settings and the admin API.

### Deep dive 8: the algorithm, and a Lua script that makes it atomic

Which method? [Chapter 8](#sd-resilience) compares token bucket, leaky bucket, fixed window, sliding log and sliding window counter. For PulseStream's API limits:

- **Token bucket** for most rules. It allows short **bursts** (a user opens the app and it makes five calls at once) but still keeps an average rate.
- **Sliding window counter** for long periods like "30 links per hour", where memory per key matters and bursts do not.

**The everyday analogy:** a shared jar of biscuits that is refilled at a steady rate. If the jar is full, you can take a few at once. But over the afternoon you cannot eat faster than it is refilled. The Lua script is the rule that only one hand may be in the jar at a time.

The trap: the app reads the counter, decides, then writes the counter. That is **three trips to Redis, plus a race** (the result depends on who gets there first). Two API instances both read "1 token left". Both allow the request. The user gets 2.

The fix is to do the whole decision **inside Redis** with a Lua script (a small program that Redis runs). Redis runs it atomically.

Here is the race, and how the script stops it:

```mermaid
sequenceDiagram
  participant A as API instance A
  participant B as API instance B
  participant R as Redis
  Note over A,R: Read, decide, write from app code, with 1 token left
  A->>R: read bucket
  B->>R: read bucket
  R-->>A: 1 token
  R-->>B: 1 token
  A->>R: write 0 tokens and allow
  B->>R: write 0 tokens and allow
  Note over A,R: Two requests got through on one token
  A->>R: run the token bucket script
  R-->>A: allowed, 0 tokens left
  B->>R: run the token bucket script
  R-->>B: denied, plus the wait until the next token
  Note over A,R: Redis runs each script whole, so the second call sees the first
```

The token bucket method, step by step:

1. Read the bucket: how many tokens it had, and when we last looked.
2. Add tokens for the time that has passed (rate × time passed). Never go above the capacity (the maximum).
3. If there are enough tokens for this request, take them and allow it. If not, refuse it.
4. Save the bucket. Set an expiry time, so unused buckets disappear.
5. Return: allowed or not, tokens left, and how long until the next token.

```lua
-- KEYS[1] = bucket key, e.g. rl:comments-per-min:user:88213
-- ARGV[1] = capacity, ARGV[2] = refill tokens per second, ARGV[3] = tokens requested
local capacity = tonumber(ARGV[1])
local rate     = tonumber(ARGV[2])
local want     = tonumber(ARGV[3])

-- Use Redis's own clock, so app servers with skewed clocks can't cheat (see Chapter 9).
local t   = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)   -- milliseconds

local b = redis.call('HMGET', KEYS[1], 'tokens', 'ts')
local tokens = tonumber(b[1]) or capacity
local ts     = tonumber(b[2]) or now

tokens = math.min(capacity, tokens + math.max(0, now - ts) / 1000 * rate)   -- clamp: clocks can step back

local allowed = 0
if tokens >= want then
  tokens = tokens - want
  allowed = 1
end

redis.call('HSET', KEYS[1], 'tokens', tokens, 'ts', now)
redis.call('PEXPIRE', KEYS[1], math.ceil(capacity / rate * 1000) * 2)

local waitMs = 0
if allowed == 0 then waitMs = math.ceil((want - tokens) / rate * 1000) end
return { allowed, math.floor(tokens), waitMs }
```

```csharp
// Shape only: check names against the StackExchange.Redis version you install.
public sealed class TokenBucketLimiter(IConnectionMultiplexer redis, ILogger<TokenBucketLimiter> log)
{
    private static readonly LuaScript Script = LuaScript.Prepare(TokenBucketLua.Source);   // the Lua above
    private LoadedLuaScript? _loaded;                                                        // EVALSHA after first load

    public async Task<LimitDecision> TryAcquireAsync(RateRule rule, string subject, CancellationToken ct)
    {
        var key = $"rl:{rule.Id}:{subject}";              // no hash tag: one key per script, so buckets spread across shards
        var tier = rule.TierFor(subject);
        try
        {
            var db = redis.GetDatabase();
            var r = (RedisResult[])(await db.ScriptEvaluateAsync(
                        TokenBucketLua.Source,
                        new RedisKey[] { key },
                        new RedisValue[] { tier.Capacity, tier.RefillPerSecond, 1 }))!;

            return new LimitDecision((int)r[0] == 1, tier.Capacity, (int)r[1],
                                     TimeSpan.FromMilliseconds((int)r[2]), Degraded: false);
        }
        catch (Exception ex) when (ex is RedisConnectionException or RedisTimeoutException)
        {
            log.LogWarning(ex, "Limiter store unavailable for rule {Rule}", rule.Id);
            return FallbackDecision(rule, subject);       // Deep dive 9
        }
    }
}

public sealed record LimitDecision(bool Allowed, int Limit, int Remaining, TimeSpan RetryAfter, bool Degraded);
```

**Worked example:** Raju is on the free tier for comments. His bucket holds 10 tokens and refills 0.5 a second. During Priya's live stream he sends 12 comments in 6 seconds.

1. He spends 12 tokens.
2. He earns 3 back during those 6 seconds.
3. So all 12 pass, and he has about 1 left.

From then on he can send one comment every 2 seconds. A refused call gets `Retry-After: 2` at most.

> **Boundary check:** the script makes **one** bucket exact. It does not help when the same user hits buckets in two regions. It does not help when two rules should share one limit. Deep dive 9 covers those problems.

**Edge cases and exceptions:**

- **A clock that goes backwards.** After a failover (switch to a backup server), the new main server's clock may be a little behind. Then `now - ts` is negative. The script treats negative time as zero, so a bucket never loses tokens because of the clock.
- **Requests that cost more.** An expensive search can ask for 5 tokens instead of 1. Make sure `want` is never more than `capacity`. Otherwise the request can never pass.
> **Watch out!** Scripts used to be limited in using `redis.call('TIME')`. This was because Redis copied to replicas (backup servers) by running the script again there. Modern Redis copies the script's **results** instead, so it is safe. Your Redis version or managed tier may behave differently. In that case, send the time in from the caller and accept a small time difference. Check before you depend on it.

### Deep dive 9: scaling the limiter: shards, hot keys, regions and failure

**Sharding** means splitting data across servers. Azure Managed Redis runs in clustered mode: keys are spread across shards by hash slot (a number worked out from the key). Every limiter key contains a user or API key, so load spreads evenly by itself.

A few shards can easily handle 290,000 checks a second, as long as each check is **one** script call.

**The everyday analogy:** a festival with three gates and one daily ticket limit. You can phone the main gate for every visitor (slow). You can let each gate sell freely (you sell too many). Or you can give each gate a share and adjust the shares every few minutes (regional budgets).

**Hot keys.** One key can still be very busy. For example, a partner API key with 20,000 calls a second, or one rule like "500 link creations per second for the whole platform". One key lives on one shard, so that shard gets overloaded. There are two fixes:

| Technique | How it works | Cost |
|---|---|---|
| **Split the bucket** | Divide the capacity into N smaller keys (`rl:partner-x:0` ... `:7`, with no hash tag, so they go to different shards). Each request picks one at random. | Slightly unfair: one small bucket can be empty while others still have tokens |
| **Local token leases** | Each API instance takes a **lease** (a batch) of, say, 50 tokens from Redis at once, and spends them from memory | It can allow up to (instances × lease size) too many at the edges of a time window. Far fewer Redis calls. |

**Multiple regions.** PulseStream runs in three regions. If each region has its own Redis, a user who moves between regions could get **3×** their limit. The options:

| Option | Accuracy | Latency | What happens in a failure |
|---|---|---|---|
| One global Redis | Exact | A trip between regions (tens to 100+ ms) on every call | Everyone depends on it. One region failing breaks everyone's limits. |
| Redis **active geo-replication** (regions copy each other; Azure Managed Redis supports it; counters end up matching) | Matches after the copy delay. May briefly allow too many. | Local | Each region keeps working on its own |
| **Regional budgets**: each region enforces its share of the global limit. A controller adjusts the shares every 10 s, based on real traffic. | Within a few % | Local | Regions keep working. At worst, each uses its last known share. |
| Separate regional limits, no syncing | Up to N× too many | Local | Simplest |

PulseStream chooses **a Redis in each region, with regional budgets**. Front Door almost always sends a user to their home region, so per-user limits are regional anyway. Only global rules (limits for the whole platform, partner keys) use budgets. The requirement was accuracy within about 5%. This meets it without depending on one global server.

**When Redis is down.** The limiter must choose: **fail open** (allow everything) or **fail closed** (refuse everything). Neither is always right:

| Rule type | Fail mode | Reason |
|---|---|---|
| Normal API use (feed, likes, comments) | **Open**, with a local backup limit | Blocking all users because the limiter is down would be an outage we caused ourselves |
| Security rules (login tries, sending OTPs, password resets, link creation by new accounts) | **Closed** | It is worse to let attackers try many passwords while Redis is down |

**Worked example:** a partner key has a global limit of 20,000 calls a second (illustrative split).

1. Traffic is 60% Central India, 30% West Europe and 10% the third region.
2. So the controller gives them 12,000, 6,000 and 2,000.
3. A European launch moves traffic. Europe briefly blocks at 6,000, while India still has spare room.
4. Within 10 seconds the controller moves the shares.

> **Boundary check:** budgets give up some accuracy to gain independence. During those 10 seconds, one region blocks too much while another does not use its full share. So the combined limit is never passed, but it is not fully used either.

"Open with a local backup" means each instance switches to a limiter **in its own memory**, with a careful limit. That limit is the global limit divided by the number of instances, times a safety factor. For example, a limit of 10,000 a second on 100 instances gives 100 each, and the safety factor makes it a little less. It is not accurate, but it still protects each instance from a flood.

A **circuit breaker** (a switch that stops calls to a failing service) sits around Redis. It uses a 5 ms timeout and opens after many failures. So requests do not all wait on a dead store.

**Edge cases and exceptions:**

- **Fail-closed rules during a long outage.** If OTPs are refused for 20 minutes, users cannot get in. Fail closed for a short time only. Then switch to a strict local limit and page (urgently alert) someone.
- **The number of instances changes.** The local backup divides by `_instanceCount`. During autoscaling that number is out of date, so the backup limit is careful on purpose.

> **Mini-challenge:** someone "fixes" the busy partner key by splitting it into `rl:{partner-x}:0` to `rl:{partner-x}:7`. The shard's CPU load does not change. Why?

<details><summary>Answer</summary>

The braces are a hash tag. So Redis hashes only `partner-x`, and all eight keys go to the same slot, on the same shard. Remove the hash tag (`rl:partner-x:0` to `:7`), so the keys spread across shards.

</details>

What if the store gives no answer? Then the rule decides, and there are two very different ends:

```mermaid
flowchart TB
  req["Request matches a rule"] --> brk{"Circuit breaker<br/>on the store open?"}
  brk -->|"no"| lua["Run the Lua script<br/>5 ms timeout"]
  lua -->|"answer"| dec["Allow or 429<br/>from the shared bucket"]
  lua -->|"timeout or error"| mode{"Rule fail mode?"}
  brk -->|"yes"| mode
  mode -->|"closed: login, OTP,<br/>new-account links"| deny["Deny the request"]
  mode -->|"open: feed, likes,<br/>comments"| local["In-memory token bucket<br/>limit divided by instances"]
  deny --> met["Count it as<br/>limiter degraded"]
  local --> met
```

```csharp
private LimitDecision FallbackDecision(RateRule rule, string subject)
{
    if (rule.FailMode == FailMode.Closed)
        return new LimitDecision(false, 0, 0, TimeSpan.FromSeconds(30), Degraded: true);

    // .NET's built-in in-memory limiter, partitioned by subject, as a crude local stand-in.
    var local = _localLimiters.GetOrAdd(rule.Id, _ => PartitionedRateLimiter.Create<string, string>(s =>
        RateLimitPartition.GetTokenBucketLimiter(s, _ => new TokenBucketRateLimiterOptions
        {
            TokenLimit = Math.Max(1, rule.DefaultTier.Capacity / _instanceCount),
            TokensPerPeriod = Math.Max(1, (int)(rule.DefaultTier.RefillPerSecond / _instanceCount)),
            ReplenishmentPeriod = TimeSpan.FromSeconds(1),
            QueueLimit = 0
        })));
    using var lease = local.AttemptAcquire(subject);
    return new LimitDecision(lease.IsAcquired, rule.DefaultTier.Capacity, -1, TimeSpan.FromSeconds(1), Degraded: true);
}
```

> **Production war story:** this is at an earlier company (an illustrative example built from several cases).
>
> - The rate limiter's Redis had a 50 ms client timeout and no circuit breaker.
> - Redis failed over to a backup.
> - **Every API request waited 50 ms and then failed open.**
> - The limiter blocked nobody. It only made everything slower.
> - p99 went from 80 ms to 400 ms. Clients then retried, which doubled the traffic.
>
> The fix was a 5 ms timeout, a circuit breaker, and a separate alert for "limiter degraded" (not working fully).

### Deep dive 10: rules, shadow mode and response headers

**Rules as configuration (settings).** Rules live in **Azure App Configuration**. Every instance watches one special "sentinel" key that signals a change. A change reaches all instances within about 30 seconds, with no deploy. Each rule has a version, an owner team and a `mode`.

**The everyday analogy:** a new speed limit gets cameras that only warn before they fine. Shadow mode is the warning month. You see who would have been caught before anyone is fined.

**Shadow mode** protects you when you add a new rule. The limiter checks the rule and records "would have blocked", but allows the request. A team runs a new rule in shadow for a week, sees who it would have hurt, then switches it on. For example, 5 comments a minute sounds fair in the office. In shadow mode, the team sees that the rule would stop Raju and many other fans in every live stream.

**Headers.** PulseStream returns the fields from the IETF draft "RateLimit header fields for HTTP". IETF sets internet standards; check the draft's current status and exact header names before you adopt them. It also returns `Retry-After`, which has been an HTTP standard for a long time:

```csharp
// ASP.NET Core middleware (shape only)
app.Use(async (ctx, next) =>
{
    var rule = rules.Match(ctx.Request);
    if (rule is null) { await next(); return; }

    var subject = rule.SubjectFor(ctx);                          // e.g. "user:88213" or "ip:203.0.113.7"
    var d = await limiter.TryAcquireAsync(rule, subject, ctx.RequestAborted);

    ctx.Response.Headers["RateLimit-Limit"] = d.Limit.ToString();
    if (d.Remaining >= 0) ctx.Response.Headers["RateLimit-Remaining"] = d.Remaining.ToString();

    if (!d.Allowed && rule.Mode == RuleMode.Enforce)
    {
        ctx.Response.StatusCode = StatusCodes.Status429TooManyRequests;
        ctx.Response.Headers.RetryAfter = Math.Ceiling(d.RetryAfter.TotalSeconds).ToString();
        await ctx.Response.WriteAsJsonAsync(new { error = "rate_limited", rule = rule.Id });
        metrics.Blocked(rule.Id);
        return;
    }
    if (!d.Allowed) metrics.WouldHaveBlocked(rule.Id);           // shadow mode
    if (d.Degraded) metrics.Degraded(rule.Id);
    await next();
});
```

> **Boundary check:** shadow mode shows who a rule **would** block with today's traffic. It cannot show how apps will behave once blocked. Some slow down. Some retry even more.

> **Try this yourself:** run Redis on your own computer in Docker and load the Lua script. From a small C# console app, send 100 requests at the same time to a bucket of capacity 10. Count how many are allowed. With the script, you always get exactly 10 in the first instant. Then rewrite it in C# as read, decide, write. Watch the number go above 10.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

**The everyday analogy:** a stadium writes its exit plan before match day, gate by gate. Each row below is one gate: what gets blocked, what people see, and what the staff do.

| What breaks | What you see | What we do about it |
|---|---|---|
| One viral link | One code at 50,000+/s | Front Door edge cache, in-process LRU, request coalescing |
| An empty region after failover | Redis is empty, so every redirect goes to Cosmos DB | Cosmos DB is in many regions anyway. On failover, load the top 100,000 links from the stats container in advance. Raise the RU/s autoscale limit for a while. |
| Cosmos DB region outage | Reads fail in one region | A multi-region account with automatic failover. The SDK tries the next preferred region. |
| Event Hubs slows us down (throttling) | Click events are lost | A buffered producer with limited memory. **Drop analytics, never redirects.** Alert on the drop rate. |
| Limiter Redis outage | Limits work only partly | Normal rules fail open with a local backup. Security rules fail closed. Circuit breaker. |
| A wave of abuse | Millions of junk links | Edge WAF rate rules, creation limits per user, reputation checks, limits for new accounts |
| Code space filling up | More collision retries | Alert at 1% retries. Give new links 8 characters (old links keep working). |

**At 10× (1 billion DAU, 580,000 peak redirects a second):**

- Redirects grow almost for free. The edge handles busy links. Origin load grows with the **long tail** (the many rarely clicked links), not with clicks.
- Storage grows to about 90 TB in 5 years. That is still a normal size for Cosmos DB, split by code.
- The limiter grows to about 3 million checks a second. Add Redis shards in each region. Move the busiest internal services to **local token leases**, to cut Redis calls by 10–50×.
- Analytics reaches 10 billion events a day. Use Event Hubs Premium or Dedicated capacity. If the counting logic grows, move it from Stream Analytics to a streaming job in Spark or Fabric.

**Worked example:**

1. At 10×, peak redirects reach 580,000 a second.
2. The edge absorbs the busy links, so the origin sees mostly the long tail.
3. Say that, as today, about 10% of clicks reach Cosmos DB.
4. That is about 58,000 point reads a second at peak, or about 58,000 RU/s.

That is a big number. So the cache hit rate (share of requests the cache answers) is the number to protect.

> **Boundary check:** "redirects grow almost for free" is true only if the hit rate stays high. A wave of links clicked once each (a spam campaign, a bulk export) is all long tail and reaches the database. Watch the hit rate as well as traffic.

> **Mini-challenge:** at 10×, which fails first: the redirect origin, the limiter's Redis or the analytics pipeline?

<details><summary>Answer</summary>

Most likely the limiter. It does about 3 million checks a second, each one a write, with no edge to absorb them. That is why the plan adds shards and moves busy services to local token leases.

Redirects have the edge. Analytics can be late or lose events without users noticing.

</details>

## The Azure blueprint

**In plain English:** the edge, a full set of services in each region, and a shared data layer. Each part is chosen for one job.

"We limit in API Management *and* in our own library?" asks Amit. "That's the same work twice."

"The callers are different," you say. "A partner comes with an API key. Raju comes with a user ID and a tier, and only our own code knows those."

| Need | Azure service | Why this one |
|---|---|---|
| Global entry, TLS (encryption), edge cache, IP floods | **Azure Front Door Premium + WAF** | One global entry point (DNS sends each user to a nearby point of presence), cached redirects, custom rate-limit rules, bot protection, Private Link (private connection) to origins |
| Redirect service, link API | **Azure Container Apps** (3 regions) | Containers that keep no state, KEDA scaling (adds copies when busy), no cluster to manage |
| Link store | **Azure Cosmos DB for NoSQL**, multi-region | Point reads by partition key, per-item TTL, conditional create, change feed |
| Link cache and limiter state | **Azure Managed Redis** (one per region) | Reads in under a millisecond, Lua scripts, clustering, HyperLogLog |
| Rules | **Azure App Configuration** | Settings that change live, with change notices and labels per environment |
| Click events | **Azure Event Hubs** + Capture | Handles a very large stream, split by code, saves raw data to the lake |
| Aggregation (totals) | **Azure Stream Analytics** | SQL over time windows, upserts into Cosmos DB |
| Partner API keys and quotas | **Azure API Management** | `rate-limit-by-key`, `quota-by-key`, products |
| Secrets, identity | **Key Vault**, **managed identities** | No connection strings (passwords to databases) in code ([Services Chapter 10](#services-security)) |
| Monitoring | **Application Insights**, Azure Monitor | Redirect latency, how often the limiter is degraded, collision retries |

```mermaid
flowchart TB
  subgraph EDGE["Global edge"]
    FD["Front Door Premium<br/>WAF rate rules + cache"]
  end
  subgraph R1["Region: Central India"]
    CA1["Container Apps<br/>redirect + link API"]
    RD1["Azure Managed Redis"]
  end
  subgraph R2["Region: West Europe"]
    CA2["Container Apps<br/>redirect + link API"]
    RD2["Azure Managed Redis"]
  end
  subgraph DATA["Shared data"]
    COS["Cosmos DB<br/>multi-region"]
    EH["Event Hubs"]
    ASA["Stream Analytics"]
    APPC["App Configuration<br/>limiter rules"]
  end
  FD --> CA1
  FD --> CA2
  CA1 --> RD1
  CA2 --> RD2
  CA1 --> COS
  CA2 --> COS
  CA1 -.->|"clicks"| EH
  CA2 -.->|"clicks"| EH
  EH --> ASA
  ASA --> COS
  APPC -.->|"rules"| CA1
  APPC -.->|"rules"| CA2
```

A custom rate-limit rule in the Front Door WAF, as the first layer of protection:

```bicep
// Shape only: check the API version and property names against current docs.
resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: 'wafPlsTo'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: { enabledState: 'Enabled', mode: 'Prevention' }
    customRules: {
      rules: [
        {
          name: 'RedirectFloodPerIp'
          priority: 10
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          rateLimitThreshold: 1000          // per client IP per minute (check how your tier counts across POPs)
          matchConditions: [
            {
              // The documented "match every client" trick: IP is NOT 255.255.255.255/32.
              // The policy is attached only to the pls.to endpoint, so no host match is needed.
              matchVariable: 'RemoteAddr'
              operator: 'IPMatch'
              negateCondition: true
              matchValue: [ '255.255.255.255/32' ]
            }
          ]
          action: 'Block'
        }
      ]
    }
  }
}
```

The Cosmos DB container, set up for point reads and TTL:

```bicep
resource links 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = {
  name: '${cosmos.name}/pls/links'
  properties: {
    resource: {
      id: 'links'
      partitionKey: { paths: [ '/code' ], kind: 'Hash' }
      defaultTtl: -1                     // TTL enabled; items without a ttl never expire
      indexingPolicy: {
        indexingMode: 'consistent'
        includedPaths: [ { path: '/status/?' } ]
        excludedPaths: [ { path: '/*' } ]   // point reads don't need indexes: cheaper writes
      }
    }
    options: { autoscaleSettings: { maxThroughput: 20000 } }
  }
}
```

> **Aha!** An easy way to save money in Cosmos DB: index only the fields you search on. This container is only read by `id`. Indexing every field would just make every write cost more RUs.

> **Boundary check:** the limit per IP (1,000 a minute) is counted per point of presence or per policy. This depends on the tier and setup (check the current docs). So it only slows a flood. It is not an exact limit. Exact limits belong in the service limiter.

> **Mini-challenge:** 5,000 students on one campus network click Priya's link within a minute. What does the WAF rule do?

<details><summary>Answer</summary>

The students share only a few public IPs. So after about 1,000 requests from one IP, the rule blocks the rest for that minute. A few thousand fans are blocked.

- Raise the limit for the redirect path.
- Keep strict limits on link creation.
- Protect the origin from popular links with the edge cache, not the WAF.

</details>

### Production guardrails

Suresh reads this list aloud before every big Drop. At the last point, the room gets quiet. Nobody likes to break Redis on purpose.

- [ ] Codes come from a CSPRNG (secure random generator). The collision retry rate is tracked, with an alert at 1%.
- [ ] Redirects return 302 with a short edge `max-age`. Disabling a link purges the edge.
- [ ] Analytics are sent in the background and never waited for. A full analytics pipeline can never slow a redirect.
- [ ] Negative caching for unknown codes. Request coalescing for busy codes.
- [ ] Every limiter rule has an owner, a fail mode, and a week in shadow before it blocks.
- [ ] Limiter calls have a 5 ms timeout and a circuit breaker. There is an alert on "limiter degraded".
- [ ] Security rules fail closed. All other rules fail open with a local backup.
- [ ] Before each big Drop, load test 10× peak on one code, and a Redis failover, with [Azure Load Testing](#services-scale) and Chaos Studio.
## Trade-offs we chose

"I read the third column first," says Meera. "It tells me what we pay."

"Then look at the second row," you say. "With a 301, the origin has almost nothing to do. We gave that up, so that we can still switch off a bad link."

> [!CAUTION]
> A permanent redirect (301) can be saved by browsers. Then you lose click counts and can't easily disable a bad link.

| Decision | We chose | We gave up | Why it is right for PulseStream |
|---|---|---|---|
| Code generation | Random + conditional create | One shared code for identical URLs | No coordination, cannot be guessed, simple |
| Redirect status | 302 + 60 s edge cache | The almost zero origin load of 301 | We keep analytics and can disable links |
| Changing links | Disable only, never repoint | Freedom for creators | Safety and simple caching |
| Analytics | Background sending, totals per minute, HLL for unique visitors | Exact live counts | Fast redirects and low cost |
| Where the limiter lives | Library + Redis in each region | One central limiter service | One less network step and one less thing that can fail |
| Limiter accuracy | About 5%, regional budgets | Exact global limits | No call between regions on the busy path |
| Redis down | Fail open (local backup) for most rules, closed for security | The same behaviour everywhere | Users can keep working, and safety is kept where it matters |

## Interviewer follow-ups

These questions test edge cases. Answer each one aloud first.

**1. "Two users shorten the same URL at the same instant. What happens?"**
With random codes, they just get two different codes. There is no conflict.

With hash-based codes that remove duplicates, both work out the same code. One conditional create succeeds. The other gets a `409`, reads the existing record, sees that the URL matches, and returns the same code.

Both ways are safe because of the conditional create (or a unique constraint), not because of luck.

This is the hash version of that race, step by step:

```mermaid
sequenceDiagram
  participant P as Request 1
  participant Q as Request 2
  participant DB as Cosmos DB links
  Note over P,Q: Same URL, so both hash to the same code
  P->>DB: create only if absent
  Q->>DB: create only if absent
  DB-->>P: 201 Created
  DB-->>Q: 409 Conflict
  Q->>DB: point read by that code
  DB-->>Q: existing record, same long URL
  Note over Q: URL matches, so return the same code
```

**2. "Your Redis link cache is lost in a failover. How bad is it?"**
Only speed and cost get worse. Redis is a cache. Cosmos DB holds the master copy.

- The edge still holds busy links for up to a minute.
- Request coalescing stops a rush on each instance.
- Cosmos DB autoscale handles the extra load.

To shorten this period, a warm-up job loads the top links (from yesterday's stats) into the new Redis.

**3. "A creator's link goes viral at 200,000 clicks a second. Walk me through it."**
Each Front Door POP caches the redirect for 60 seconds. So the origin sees about one request per POP per minute for that code.

Click events still arrive (from edge logs and origin misses). They are grouped by code, so they all go to one Event Hubs partition, which could be overloaded. The fix, for analytics only: for very busy links, use the partition key `code + random suffix (0–7)`.

Then add up the parts when you make the totals.

**4. "How do you stop someone from finding unlisted videos by guessing pls.to codes?"**
Random 7-character codes give 3.5 trillion options. Only 0.5% are used after 5 years. So blind guesses mostly find nothing.

Per-IP limits at the edge and negative caching make guessing slow, and cheap for us to handle. For truly private content, the long URL itself asks for permission. The short link only takes you to a login page.

**5. "Why not use a token bucket in API Management for everything?"**
APIM is very good for **partner API keys** and products, and partner calls already pass through it.

But PulseStream's own mobile traffic goes through BFFs (a backend built for each app type). A rule like "10 comments per minute per user, by tier" needs the user ID and tier. The service knows these best.

Also, sending every call through one more gateway adds delay at 290,000 requests a second. Use each layer for what it can see best.

**6. "Your limiter allowed 3× the limit for a user who travels between regions. Is that a bug?"**
No, it is a known trade-off that we wrote down. Per-user rules are regional, because Front Door almost always keeps a user in their home region.

The worst case has a ceiling (N regions × limit). It lasts a short time and affects only users who really move. Some rules must be global, for example an expensive AI feature with a strict daily cap.

Those use regional budgets with a controller, or a strongly consistent store (always up to date everywhere), and accept the extra delay.

**7. "What if the clock on an API server is 30 seconds fast?"**
The Lua script uses Redis's clock (`TIME`), not the caller's. So a wrong server clock cannot create extra tokens.

If callers send the time instead, a fast clock refills buckets early. That is why [Chapter 9](#sd-coordination) says to choose **one** clock for any shared decision based on time.

**8. "How would you test the rate limiter before it blocks anyone among 100 million users?"**

- Unit-test the Lua script's maths with a fake clock.
- Test many calls at once against a real Redis. With 100 callers on one bucket, the number allowed must be exactly the capacity.
- Run every new rule in **shadow mode** for a week. Check "would have blocked" by tier and endpoint.
- Force a Redis failover in staging (the test environment). Check that the "degraded" metric fires and delay does not rise.

## Check your understanding

**1. Why seven base62 characters, not six?**

<details><summary>Answer</summary>

62^6 is about 56.8 billion. Five years of links would use 32% of it, so collisions would happen often. 62^7 is about 3.5 trillion, with only 0.5% used.

</details>

**2. Why a 302 with a 60-second edge cache, and not a 301?**

<details><summary>Answer</summary>

A 301 may be cached forever. Then you lose analytics and cannot disable a bad link. The short edge cache still handles viral traffic.

</details>

**3. Two API instances each read "1 token left" and both allow. What stops this?**

<details><summary>Answer</summary>

Run the whole read, decide and write as one Lua script. Redis runs it atomically, so the second call sees the first call's result.

</details>

**4. Redis is down. Should login tries and feed reads fail the same way?**

<details><summary>Answer</summary>

No. Feed reads fail open with a local backup. Login and OTP rules fail closed. Password guessing during an outage is worse than a short lockout.

</details>

**5. A link created in India is clicked in Europe a second later and shows "not found". What went wrong?**

<details><summary>Answer</summary>

The read in Europe came before the data was copied there, and the "not found" answer was cached. Read again from the write region before you cache "not found".

</details>

## Key takeaways

- **Work out the size first.** 116 writes a second but 58,000 redirects at peak. 9 TB of data but a 10 GB hot set. The numbers show this is a caching problem.
- **Seven base62 characters** give 3.5 trillion codes. Random codes with a conditional create are simple, handle collisions and cannot be guessed. Counters need scrambling.
- **302 plus a short edge cache** keeps analytics and lets you disable links. The CDN takes the load of viral links.
- **Never let analytics slow the busy path.** Events go to Event Hubs in the background. Owners read ready-made totals. Unique visitors use HyperLogLog.
- **Rate limit in layers:** the edge for floods, the gateway for partner keys, the service library for business rules.
- **Make the limiter atomic** with a Lua script. Keep it in the local region. Split hot keys. Decide **fail open or closed for each rule**.

## Next steps

- [Case study 2 · Global flash-sale checkout](#sd-case-flash-sale)
- [Chapter 8 · Rate limiting and fault tolerance](#sd-resilience)
- [Chapter 6 · Distributed caching](#sd-caching)

## Sources

- Alex Xu, *System Design Interview: An Insider's Guide*, Volume 1: chapters on designing a rate limiter and a URL shortener.
- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly): partitioning, replication and stream processing.
- Stripe Engineering, "Scaling your API with rate limiters" (2017).
- IETF HTTPAPI working group, "RateLimit header fields for HTTP" (Internet-Draft; check the current version and status).
- RFC 9110, *HTTP Semantics*: 301, 302, 307, 308 and `Retry-After`; RFC 6585: 429 Too Many Requests.
- Philippe Flajolet and others, "HyperLogLog: the analysis of a near-optimal cardinality estimation algorithm" (2007).
- Microsoft Learn: Azure Front Door caching and purge; WAF custom rate-limit rules on Azure Front Door.
- Microsoft Learn: Azure Cosmos DB time to live; partitioning and point reads; indexing policies.
- Microsoft Learn: Azure Managed Redis overview and active geo-replication.
- Microsoft Learn: Azure Event Hubs buffered producer and Capture; Azure Stream Analytics windowing functions.
- Microsoft Learn: API Management `rate-limit-by-key` and `quota-by-key` policies.
- Azure Architecture Center: Rate Limiting pattern; Throttling pattern; Cache-Aside pattern.
- Redis documentation: scripting with Lua, `EVALSHA`, and HyperLogLog (`PFADD`, `PFCOUNT`).
