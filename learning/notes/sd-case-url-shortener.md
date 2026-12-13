---
title: Case study 1 · URL shortener and distributed rate limiter
track: System Design
date: 2026-12-01
summary: Designing PulseStream's pls.to share links for 100 million daily users, end to end, and the distributed rate limiter that keeps them, and every other PulseStream API, safe from floods.
---

## In short

A URL shortener looks like a weekend project: take a long URL, give back a short code, redirect when someone clicks. At 100 million daily users it becomes a lesson in **key generation, read-heavy caching, hot keys, analytics at a billion events a day, and abuse**. And once you're defending a public endpoint that anyone can hammer, you need the second half of this case study: a **distributed rate limiter** that answers "is this caller allowed?" in about a millisecond, in every region, even when part of it is broken.

## The story

It's year 5. PulseStream has just reached **100 million daily active users**. Every video, every Drop, every creator profile has a **Share** button, and until now that button produced URLs like:

```plaintext
https://www.pulsestream.app/v/7f3c9e2a-41b8-4d0e-9a61-2b7c1e5d8f04?ref=share&src=android&cr=anushka.rathore&utm_campaign=drop-autumn
```

Ishaan Kapoor, the CEO, holds his phone up in the Monday product meeting.

On the screen is last night's screenshot: Anushka's teaser post, PulseStream's link wrapped across four lines of a caption box and ending in a sad little ellipsis.

"Anushka shared her new Drop teaser on three other platforms last night. **Two of them cut the link off** at the question mark. One of them showed it as a wall of gibberish. We lost maybe a third of the clicks. I want short links. `pls.to/something`. By the autumn Drop."

Ira Deshpande, the CTO, turns to you. "Short links are easy. Short links for a hundred million people, with click analytics creators can see, that never break, and that spammers can't abuse... that's a design. Can you have one on the whiteboard by Thursday?"

Sid Nair, who leads Core Platform, adds the part nobody wanted to say. "And while you're there: last week a botnet created **2.3 million** fake accounts' worth of junk calls against our comment API in an hour. We need a proper rate limiter, not the in-memory counters each pod keeps today. If we're building a public short-link service, that's the first thing it'll need."

So this case study has two halves:

1. **pls.to**, the URL shortener.
2. **The PulseStream rate limiter**, a shared platform service that pls.to uses first, and every other API uses next.

> **Aha!** These two problems belong together. A URL shortener is the purest example of a **read-heavy, public, abusable** endpoint. The rate limiter is the purest example of a **write-heavy, latency-critical, shared-state** service. Designing both teaches you most of Part II and Part III of this track.

## Step 1 · Requirements

You start where every good design starts: by asking questions instead of drawing boxes. (If you're doing this in an interview, see [the 45-minute framework](#sd-interview-framework).)

**In plain English:** pls.to swaps a long address for a short one and sends anyone who clicks it to the right place, quickly, for years. The limiter decides, in about a millisecond, whether a caller has had their fair share.

**The everyday analogy:** a cloakroom ticket. You hand over a bulky coat and get a small numbered tag; show the tag, get the same coat back, every time, even years later. The rate limiter is the doorman who stops one person collecting forty coats a minute. Where the analogy breaks: a cloakroom has one counter, while pls.to answers 58,000 tags a second from every continent.

### Functional requirements: pls.to

| # | Requirement | Notes |
|---|---|---|
| F1 | Create a short link for any PulseStream URL (and, for verified creators, external URLs) | Returns `https://pls.to/<code>` |
| F2 | Redirect `pls.to/<code>` to the long URL | The hot path |
| F3 | Optional **custom alias** for verified creators | `pls.to/anushka-drop` |
| F4 | Optional **expiry** date | Default: never for content links; 30 days for campaign links |
| F5 | **Click analytics** for the link owner | Clicks per day, country, platform, referrer, unique visitors (approximate is fine) |
| F6 | Owners and Trust & Safety can **disable** a link | Must take effect within a minute, everywhere |

### Functional requirements: rate limiter

| # | Requirement |
|---|---|
| R1 | Limit by **user**, **IP**, **API key**, **device**, and **endpoint**, in any combination |
| R2 | Different limits per **tier** (free user, verified creator, partner API key) |
| R3 | Rules change **without a deploy**, and can run in **shadow mode** (count but don't block) |
| R4 | Tell callers their limit through standard **response headers**, and return **429 Too Many Requests** with `Retry-After` when blocked |

### Non-functional requirements

| Property | Target | Why |
|---|---|---|
| Redirect latency | p99 under **50 ms** at origin; most redirects served from the edge in a few ms | A slow redirect feels like a broken link |
| Availability | Redirects **99.99%** (about 52 minutes a year); link creation 99.9% | A dead share link is a lost viewer, forever |
| Durability | A created link **never** points somewhere else | Links are printed on posters and embedded in old posts |
| Limiter overhead | p99 under **2 ms** added per request | It runs on every API call |
| Limiter accuracy | Within about **5%** of the configured limit | Exactness costs too much; see below |
| Scale | 100M DAU, viral spikes of 10× on a single link | Anushka has 40 million followers |

### Out of scope

- A general public URL shortener for the whole internet (only PulseStream content and verified creators).
- Editing where an existing short link points (a design choice explained in Deep dive 3).
- Billing for partner API usage (the rate limiter produces the counts; billing is another system).

> **Boundary check:** 99.99% is for **redirects** only; creation gets 99.9% because a creator can retry a failed share, but a viewer clicking a dead link just leaves. And "within about 5%" means the limiter may admit 31 comments a minute against a limit of 30. If a rule must be exact, such as an OTP cap, it needs a different, slower design.

> **Mini-challenge:** Ishaan asks to let creators "fix a typo" in where a link points. What do you offer instead?

<details><summary>Answer</summary>

A new link, plus disabling the old one with a friendly page that links to the new one. Repointing would let a link that passed every safety check become a scam later, and every cache layer would need invalidating, not just purging a disabled state.

</details>

> **Watch out!** "Can a link's destination change after creation?" sounds like a small product question. It decides your **caching strategy**, your **HTTP status code** and your **abuse model**. Always ask it early.

## Step 2 · Back-of-the-envelope

Numbers first, so the design is sized for reality, not vibes. (Method and latency numbers: [Numbers every engineer should know](#sd-numbers).)

**The everyday analogy:** a library with 18 billion books where nearly everyone asks for this week's bestsellers. You don't make the whole building faster; you put a bestseller shelf by the door. The 10 GB hot set is that shelf.

### Assumptions

| Assumption | Value | Reasoning |
|---|---|---|
| Daily active users | 100 million | Given |
| New short links per user per day | 0.1 | One in ten users shares something each day |
| Read : write ratio | 100 : 1 | Each shared link is clicked about 100 times on average |
| Peak-to-average ratio | 5× | Evening peaks; 10× on a single viral link |
| Retention | 5 years | Links live forever, but we size storage for 5 years |
| Average record size | 500 bytes | Code, long URL (about 200 bytes), owner, timestamps, flags, metadata |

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
                    when Anushka posts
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

How long must a code be? With base62 (`0–9`, `a–z`, `A–Z`):

```text
62^6 = 56,800,235,584 ~ 56.8 billion
       -> 18.25B links would use 32% of it. Too tight.
62^7 = 3,521,614,606,208 ~ 3.5 trillion
       -> 18.25B links use 0.5%. Comfortable.
62^8 = 218,340,105,584,896 ~ 218 trillion
       -> plenty, but one extra character on every link.
```

**Seven characters.** `pls.to/` plus 7 characters is 14 characters: short enough for any platform, any poster, any SMS.

### Bandwidth

```text
redirect response ~ 500 bytes (status line,
                    Location header, cache headers)
average egress    = 11,600 x 500 B ~ 5.8 MB/s
peak egress       = 58,000 x 500 B ~ 29 MB/s
                    (trivial; the edge absorbs most of it)
```

### Cache memory

The classic 80/20 rule: a small fraction of links gets most of the clicks.

```text
distinct links clicked per day ~ 100,000,000
  (an assumption: 1B clicks spread over ~100M links)
cache the hottest 20% = 20,000,000 links x 500 B
                      ~ 10 GB
```

10 GB fits comfortably in one Redis node per region. **The working set is small even though the total data set is 9 TB.** That's the shape that makes this system cheap.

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

Every one of those checks is a read-modify-write on shared state. That's why the limiter needs as much care as the shortener.

> **Aha!** Look at the two shapes side by side. pls.to is **100× more reads than writes**, with a tiny hot working set: a caching problem. The rate limiter is **one write per read**, at 290,000 per second, with a 2 ms budget: a shared-state problem. Same platform, opposite physics.

> **Boundary check:** the 80/20 split is an assumption, and share links are more skewed than that: a Drop teaser can take millions of clicks while most links get a handful. That helps the cache, but the long tail of one-click links still lands on Cosmos DB, so origin load grows with **distinct** links, not total clicks.

**Edge cases and exceptions:**

- **Crawlers and link previews.** Every platform that shows a preview fetches the link once per post, often before any human clicks. Count them as bots in analytics (Deep dive 6), but they're real load.
- **Peaks concentrate on one code.** "58,000 a second" is spread over many links; "50,000 a second on one code" is a different problem, solved at the edge (Deep dive 2).

> **Mini-challenge:** at 10× (1 billion DAU), do seven characters still work?

<details><summary>Answer</summary>

Five years of links becomes 182.5 billion, about 5.2% of 62^7, so first-attempt collisions approach 5% and the 1% alert fires around the end of year 1. Creation still works with retries, but it's time to issue 8-character codes for new links, exactly as Step 7 plans; old links keep working.

</details>

## Step 3 · API design

**In plain English:** two public calls matter: create a link and follow one. Everything else is for owners and admins.

**The everyday analogy:** a coat-check counter has two windows, "leave a coat" and "collect a coat", and only collecting has a queue on a busy night. That's why `GET /{code}` is built for speed and `POST /v1/links` for care.

### pls.to

```http
POST /v1/links
Authorization: Bearer <token>
Idempotency-Key: 6c1f0e4e-...                ← retries must not create two links
Content-Type: application/json

{
  "longUrl": "https://www.pulsestream.app/v/7f3c9e2a-...",
  "alias": "anushka-drop",                     ← optional, verified creators only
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
| `DELETE /v1/links/{code}` | Owner disables a link (returns `410 Gone` afterwards) |
| `GET /v1/links/{code}/stats?from=&to=&groupBy=day,country` | Analytics for the owner |

### Rate limiter

The limiter is a **library plus a shared store**, not a network hop (see Deep dive 7), but it has an admin API:

| Endpoint | Purpose |
|---|---|
| `PUT /v1/rules/{ruleId}` | Create or update a rule (versioned) |
| `POST /v1/rules/{ruleId}/shadow` | Run a rule in shadow mode |
| `GET /v1/usage?key=user:123&rule=comments-per-min` | Current usage, for support and debugging |

Every rate-limited API response carries headers (Deep dive 10):

```http
RateLimit-Limit: 30
RateLimit-Remaining: 12
RateLimit-Reset: 41
```

And a blocked call returns:

```http
429 Too Many Requests
Retry-After: 41
RateLimit-Limit: 30
RateLimit-Remaining: 0
RateLimit-Reset: 41
```

> **Boundary check:** `Idempotency-Key` protects one client's retries, not two people sharing the same video; they get two links by design. And the rate-limit headers describe **this** rule for **this** caller, not every limit in front of them; an edge block can arrive with no headers at all.

**Edge cases and exceptions:**

- **The same key, a different body.** A buggy client reuses an `Idempotency-Key` for a different URL. Return an error, not the first link, or the client silently shares the wrong video.
- **A deleted link at the edge.** `DELETE` must also purge Front Door, or the POPs keep serving the old `302` until `max-age` runs out.

> **Mini-challenge:** a mobile client times out on `POST /v1/links` and retries without an `Idempotency-Key`. What does the creator end up with?

<details><summary>Answer</summary>

Two links to the same video, the first unseen. Mostly harmless, but analytics split across both, and the creation limit is charged twice. The key makes the retry return the first link instead.

</details>

## Step 4 · Data model

### Links (Cosmos DB for NoSQL, container `links`)

**In plain English:** one document per link, filed under its own code, so every redirect is a single direct lookup. Everything else is a copy shaped for another question.

**The everyday analogy:** a coat-check rail where the hanger number **is** the ticket number. No index card, no search: walk to hanger 4417. Where the analogy breaks: the rail never runs out of space, but the owner can't find their coats by hanger, so "list my links" needs a second rail sorted by owner.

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
| Partition key | `/code` | Every redirect is a **point read** by code: the cheapest, fastest operation Cosmos DB has (about 1 RU for a 1 KB item). Codes are random, so writes spread evenly across partitions. |
| Secondary access | "List my links" | A separate container `links_by_owner` with partition key `/ownerId`, filled from the change feed. **Never** fan out a cross-partition query on the hot container. |
| Expiry | Cosmos DB **per-item TTL** | The database deletes expired links for you; no cleanup job. |
| Uniqueness | `id` is unique within a partition, and partition = code | A **conditional create** fails with `409 Conflict` if the code already exists. No locks, no separate uniqueness index. |

### Click analytics (aggregates)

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

Raw click events go to **Event Hubs** and land in the data lake through Capture. Owners see aggregates; analysts query the raw data.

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

> **Boundary check:** partitioning by code makes redirects perfect and every other question expensive. "Top links this week" or "all links to this video" can't come from `links`; they need their own copies or the analytics store.

**Edge cases and exceptions:**

- **TTL needs the container switch.** A per-item `ttl` is ignored unless the container has TTL enabled. The bicep below sets `defaultTtl: -1` for exactly this reason; forget it and campaign links never expire.
- **Codes are case-sensitive.** `aZ81kQw` and `az81kqw` are different documents. Never lowercase random codes anywhere in the path.

> **Mini-challenge:** why is the limiter state in Redis rather than in Cosmos DB next to the links?

<details><summary>Answer</summary>

Every limiter check is a read-modify-write: 290,000 a second at peak, inside a 2 ms budget, for data worthless after a minute. A durable, replicated write per check would cost far more and break the latency budget. Losing a bucket just gives one caller a fresh allowance.

</details>

Here's how the pieces of the data model relate, at a glance:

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

Links, the owner index and stats live in Cosmos DB; rules live in App Configuration; buckets live in Redis and vanish when idle.

## Step 5 · High-level design

**In plain English:** clicks and creations take different roads. Clicks go through layers of caches and never wait for anything slow; creations go through the limiter and the safety checks, then write to the database.

**The everyday analogy:** a motorway toll plaza with a FASTag lane and a cash lane. Most cars glide through the tag lane (the edge cache); the cash lane is slower but rarely used (Cosmos DB). Creation is the office where you apply for a new tag: checks first, then paperwork.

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

How one click flows:

1. The viewer's browser resolves `pls.to`, and DNS steers it to a nearby Front Door point of presence (see [Chapter 1](#sd-networking)).
2. If the edge has a fresh cached redirect for that code, it answers in a few milliseconds. Done.
3. On a miss, Front Door calls the **redirect service** in the nearest healthy region.
4. The service checks an in-process LRU (for the hottest few thousand links), then Redis, then Cosmos DB.
5. It returns `302` with the long URL, and **asynchronously** emits a click event to Event Hubs. The redirect never waits for analytics.

How one creation flows:

1. The app calls `POST /v1/links` through Front Door.
2. The link API asks the **rate limiter** "may user 88213 create a link?" (one Redis round trip).
3. It checks the URL with the **safety scanner** (allow-listed PulseStream URLs skip it).
4. It generates a code and does a **conditional create** in Cosmos DB, retrying on the rare collision.
5. It writes through to Redis and returns `201`.

> **Boundary check:** "the nearest healthy region" assumes the link already exists there. A link created in Central India and clicked in West Europe a moment later depends on Cosmos DB replication between regions, which is usually quick but never instant.

**Edge cases and exceptions:**

- **A click that beats replication.** The European read misses, and the negative cache then remembers "not found" for 60 seconds: the creator's first share looks broken. On a miss, re-read from the write region before caching "not found".
- **Analytics down, redirects fine.** The buffered producer drops events when full. That's the design: a lost click count beats a lost click.

> **Mini-challenge:** the edge, the in-process LRU and Redis all hold a link. Trust & Safety disables it. Which layer can keep serving it longest, and how long?

<details><summary>Answer</summary>

Without a purge, the edge for up to 60 seconds and the in-process LRU for up to 30. Redis is deleted at once. That's why disabling purges Front Door, and why the LRU TTL is short: the worst case is about 30 seconds after the purge.

</details>

## Step 6 · Deep dives

### Deep dive 1: generating the short code

This is the question every interviewer asks first, and there are five serious answers.

**The everyday analogy:** a raffle with 3.5 trillion tickets in the drum. Pull a ticket at random; if someone already holds that number, put it back and pull again. With only half a percent of tickets taken, you almost never pull twice.

**Option A: hash the long URL.** Compute SHA-256 of the URL, take the first 42 bits (62^7 needs about 41.7 bits), encode as base62.

1. Hash the URL (plus the owner ID, if two users sharing the same URL should get different links).
2. Take the first 7 base62 characters.
3. Try to insert. If the code exists **for a different URL**, append a counter to the input and hash again.

**Option B: a global counter, base62-encoded.** Link number 1 is `0000001`, link number 3,521,614,606,207 is `ZZZZZZZ`.

1. Atomically increment a counter.
2. Encode the number in base62.
3. Insert. No collisions, ever.

**Option C: range allocation.** Like B, but each app instance **leases a block** of numbers (say a million) from a small coordination table, then hands them out locally with no network call.

**Option D: a pre-generated key service.** A background job generates random unique codes into a "free keys" table; the API pops one per link.

**Option E: random code plus conditional create.** Generate 7 random base62 characters from a cryptographic random number generator. Insert with "create only if absent". On the rare conflict, generate again.

| Option | Collisions | Coordination | Guessable? | Hot spot risk | Complexity |
|---|---|---|---|---|---|
| A. Hash of URL | Possible; must check and rehash | None | No | None | Medium |
| B. Global counter | Never | **Every** write hits one counter | **Yes**: `aZ81kQw` + 1 is the next link | The counter itself | Low, but a bottleneck |
| C. Range allocation | Never | Once per million links | Yes, unless scrambled | None | Medium |
| D. Key service | Never | A separate service with its own storage and failure modes | No | The free-key table | High |
| E. Random + conditional create | Rare (about 0.5% at 18B links), retried | None | No | None | **Low** |
| Snowflake ID → base62 | Never | Per-worker clock and ID ([Chapter 9](#sd-coordination)) | Partly (time-ordered) | None | Medium, and codes become **11 characters** |

> **Aha!** Guessability matters more than people think. With a counter, anyone can enumerate `pls.to/aZ81kQw`, `pls.to/aZ81kQx`, `pls.to/aZ81kQy`... and scrape every unlisted video ever shared. Sequential IDs are a **privacy bug** in a public URL. If you choose B or C, you must scramble the number with a keyed permutation (for example a small Feistel network) before encoding.

**PulseStream chooses Option E.** At our scale, the chance that a fresh random code already exists is about the fraction of the space in use:

```text
probability of a collision on one attempt
  ~ links_used / key_space
  year 1:  3.65e9 / 3.52e12 ~ 0.10%
  year 5: 18.25e9 / 3.52e12 ~ 0.52%
probability of two collisions in a row (year 5)
  ~ 0.0052^2 ~ 0.003%
```

So we retry up to 5 times, and alert if retries ever exceed 1% (it would mean the space is filling, or the random generator is broken). No coordination, no counter, no extra service, not guessable.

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

> **Watch out!** Don't use `System.Random` for codes. It's predictable, and a predictable code generator is as guessable as a counter. `RandomNumberGenerator` is the cryptographic one.

> **Boundary check:** random codes are cheap only while the space is mostly empty. The retry cost grows with the fraction used, which is why the alert watches retries, not errors: you see the space filling months before anyone gets a failed share.

**Edge cases and exceptions:**

- **Offensive codes.** A random 7-character code will one day spell a slur. Run new codes past a small block list and regenerate on a match; it costs one more retry, rarely.
- **Look-alike characters.** `0`/`O` and `l`/`1` confuse people typing a code from a poster. Base62 keeps them for density; for codes meant to be typed, use a custom alias.

> **Mini-challenge:** a bug makes `RandomCode` use only lowercase letters and digits (36 symbols). At year 5, what happens?

<details><summary>Answer</summary>

36^7 is about 78 billion, so 18.25 billion links fill 23% of it. About 23% of first attempts collide, and five failures in a row happen about 0.06% of the time, so a few creations in every 10,000 fail outright. The 1% retry alert fires on day one of the bug, which is the point of the alert.

</details>

**Same URL, same code?** Option A gives deduplication for free: everyone sharing the same video gets the same code. That sounds efficient, but it **mixes analytics** (whose clicks are they?) and **leaks behaviour** (you can test whether a private URL was ever shortened). PulseStream gives each owner their own link; storage is cheap.

### Deep dive 2: 301, 302, or something in between?

| Status | Meaning to browsers | Effect on us |
|---|---|---|
| **301 Moved Permanently** | "Remember this forever." Browsers and proxies may cache it indefinitely. | Repeat clicks never reach us: **we lose analytics**, and we **can't disable** a link that later turns malicious. Cheapest. |
| **302 Found** / **307 Temporary Redirect** | "Ask me again next time." | Every click reaches *some* part of our system: analytics stay accurate, and disabling works. |
| **308 Permanent Redirect** | Like 301, but keeps the HTTP method | Same trade-off as 301 |

The interesting answer is the hybrid PulseStream uses:

**The everyday analogy:** a 301 is moving house and telling the post office "forward my mail forever". A 302 is a note on the door, "back in a minute, ask again". The post office never checks back on the first, so you can't change your mind; with the second, you can.

1. Return **302** to browsers, with `Cache-Control: public, max-age=60`.
2. **Front Door caches** the redirect at the edge for up to 60 seconds.
3. Browsers don't keep it long, so disabling a link takes effect within about a minute (F6).
4. Analytics come from **two sources**: the redirect service emits events on edge misses, and Front Door's access logs (sent through diagnostic settings) cover edge hits.

> **Aha!** For a hot link, the edge absorbs almost everything. If Anushka's link gets 50,000 clicks a second and each edge POP fetches it at most once a minute, the origin sees **one request per minute per POP** for that link. The CDN *is* the hot-key solution.

> **Watch out!** If you put a long `max-age` on redirects to save money, you've quietly turned a 302 into a 301. Disabling a malicious link then takes as long as the cache lifetime. Keep it short, and **purge** the edge (Front Door supports purging cached paths) when Trust & Safety disables a link.

**Worked example:** Anushka's teaser takes 50,000 clicks a second: 3 million a minute. If 100 Front Door points of presence are serving it (illustrative), each fetches it once a minute, so the origin sees about 100 requests a minute, under 2 a second, and Cosmos DB never notices.

> **Boundary check:** browsers may still cache a `302` with `max-age=60` themselves, so a viewer who clicks twice in a minute is counted once at the edge and not at all at the origin. Analytics are "clicks that reached us", not "clicks made".

### Deep dive 3: custom aliases, expiry and immutability

**Custom aliases** (`pls.to/anushka-drop`) live in the same container and the same key space, so they compete with random codes.

**The everyday analogy:** a personalised number plate. It's yours, it must pass a rude-words check, and the authority never reissues a plate that still appears on old photos of crashes.

1. Normalise: lowercase, allow only `a–z`, `0–9` and `-`, length 4 to 30.
2. Reject **reserved words** (`login`, `api`, `admin`, `help`...), brand names of other companies, and anything on the profanity and impersonation lists.
3. Require at least one `-` or a length of 8+, so aliases can't collide with 7-character random codes. (Random codes never contain `-`.)
4. Conditional create, exactly like random codes. First come, first served.

**Expiry** uses Cosmos DB's per-item TTL. Two subtleties:

- An expired link should return **410 Gone** with a friendly page ("This Drop has ended"), not a 404. To know it *existed*, keep a small tombstone record for 90 days after expiry.
- Cache entries must expire **no later than** the link: Redis TTL = min(cache TTL, time until link expiry).

> **Boundary check:** first come, first served means a squatter can register `pls.to/some-brand-drop` before the creator does. The reserved list and impersonation checks reduce it; a dispute process handles the rest.

**Edge cases and exceptions:**

- **An expired alias, re-registered.** If `anushka-drop` expires and a stranger registers it, every old poster now points at their page: repointing by the back door. Never release an alias to a different owner.
- **Upper-case clicks.** Someone types `pls.to/Anushka-Drop`. Aliases are stored lower-case, so the redirect must lower-case alias lookups (codes with a `-`, or not 7 characters long), but never random codes.

**Immutability.** pls.to links can be disabled, but they **can never be repointed**. Why so strict?

- A link printed on a poster that later points to a scam page is the classic short-link abuse.
- Immutable links let every cache layer trust what it holds: the only state change is "active → disabled", and the purge handles it.

So a link's whole life fits in a handful of states, and none of them changes where it points:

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

The redirect service is a stack of caches, each catching what the one above misses:

**The everyday analogy:** a busy pharmacy. The commonest medicines sit on the counter, the next tier on the shelves behind, the rest in the stockroom, and only rare orders go to the wholesaler. Most customers never wait for the stockroom.

| Layer | Holds | Hit cost | Invalidation |
|---|---|---|---|
| Front Door edge | Recently clicked links per POP | About 1–10 ms, no origin call | `max-age=60`, purge on disable |
| In-process LRU | The top few thousand links per instance | Microseconds | 30-second TTL; disables wait at most 30 s |
| Azure Managed Redis | The hot 20% (about 10 GB) per region | About 1 ms | Written on create; deleted on disable |
| Cosmos DB point read | Everything (9 TB) | A few ms, about 1 RU | Source of truth |

Here's one cold click falling through every layer:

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

**Request coalescing** stops a cold hot link from stampeding Redis or Cosmos DB: if 500 requests for the same uncached code arrive in the same instant on one instance, only **one** goes to the store; the rest wait for its result. ([Chapter 6](#sd-caching) covers stampedes in depth.)

**Negative caching** stops bots from probing random codes (cache penetration): a "not found" result is cached for 60 seconds too, under a separate key prefix.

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

> **Boundary check:** coalescing works **per instance**. With 200 redirect instances, a cold hot link can still cause 200 simultaneous loads; Redis absorbs that easily, and the edge absorbs almost everything before it.

> **Try this yourself:** compute the Cosmos DB cost with and without the cache layers. With a 90% combined hit rate at the edge and Redis, the database sees about 1,160 point reads per second on average (about 1,200 RU/s) and maybe 6,000 RU/s at peak. Without caches, 58,000 RU/s at peak. **The caches are what make the database cheap.**

### Deep dive 5: link safety and abuse

A public shortener is a gift to spammers: it hides where a link really goes. PulseStream defends in layers.

**In plain English:** check who may create links, how fast, and where they point, and keep checking after they're shared, because a safe page today can be a scam next week.

**The everyday analogy:** airport security. ID at check-in, a bag scan, random checks at the gate, and a no-fly list that can change while you're in the air.

1. **Who may create:** signed-in users only; external (non-PulseStream) destinations only for verified creators.
2. **How fast:** the rate limiter caps creation per user, per device and per IP (for example 30 links per hour for free users). This alone stops most bulk abuse.
3. **Where to:** every external URL is checked against a URL reputation service before the link is created, and **re-scanned asynchronously** a day later and a week later (malicious sites often turn bad after the link is shared).
4. **What happens on a bad verdict:** the link becomes `quarantined`. The redirect shows an **interstitial warning page** instead of redirecting. The edge cache is purged.
5. **Reports:** a "Report link" button feeds Trust & Safety; three reports from distinct accounts auto-quarantine pending review.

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

**Worked example:** the free-tier creation limit is 30 links an hour, so one account can make at most 720 a day. A spammer with 1,000 fresh accounts could make 720,000, which is why new accounts get a much lower limit that **fails closed** (Deep dive 9), and why the reputation check, not the limit, is the real gate for external URLs.

> **Boundary check:** reputation services only know what has been reported. A brand-new phishing page scans clean, which is why the day-1 and day-7 re-scans and the report button exist.

**Edge cases and exceptions:**

- **Redirect chains.** A clean-looking destination can itself redirect to a bad one. The scanner must follow redirects to the final page.
- **Cloaking.** A site can show the scanner a harmless page and real users a scam. Scan from varied networks and user agents, and treat reports as strong signals.

### Deep dive 6: click analytics at a billion events a day

Requirements: per-link clicks by day, country, platform and referrer; **approximate unique visitors**; owner dashboards no more than a minute or two behind.

**The everyday analogy:** a cricket ground counts the crowd at the turnstiles in batches and posts the total each over; nobody stops a fan at the gate to update the scoreboard first. The redirect is the turnstile; Stream Analytics is the scorer.

1. The redirect service builds a small event (code, time, country from the edge header, platform from the user agent, referrer, a hashed visitor ID) and hands it to an **Event Hubs buffered producer**. The producer batches in memory and sends in the background, so the redirect never waits.
2. **Event Hubs** partitions events by `code`, so all clicks for one link land in order on one partition.
3. **Stream Analytics** runs a tumbling one-minute window, grouped by code, country and platform, and **upserts** counts into the Cosmos DB `stats` container.
4. **Capture** writes the raw stream to the data lake every few minutes for analysts and for re-processing.
5. Unique visitors use **HyperLogLog**: a sketch of about 12 KB estimates millions of distinct visitors within about 1% error, and sketches **merge**, so daily uniques combine into weekly ones without re-reading raw data. (Redis has `PFADD` and `PFCOUNT` built in, which is handy for a real-time "live viewers" counter.)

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

| Choice | Alternative | Why we chose it |
|---|---|---|
| Async events, never block the redirect | Write a counter in the request path | The redirect's latency budget is tiny; analytics can be a minute late |
| Event Hubs | Service Bus | A firehose of facts, replayable, with Capture ([Messaging Chapter 5](#messaging-kafka)) |
| Pre-aggregated per minute | Query raw events on demand | Owners open dashboards constantly; raw queries over billions of rows are slow and costly |
| HyperLogLog for uniques | Exact distinct counts | Exact uniques need a set per link per day; HLL needs 12 KB with about 1% error |

> **Boundary check:** a dense HyperLogLog sketch is about 12 KB. One per link per day per country, for 100 million links clicked a day, would be over a terabyte a day. Small counts need sparse sketches (Redis switches automatically), or keep uniques only for links above a click threshold.

**Edge cases and exceptions:**

- **One hot link, one hot partition.** Partitioning by `code` sends a viral link's whole stream to one Event Hubs partition. Follow-up 3's salted key fixes it.
- **Late events.** Clicks buffered on a restarting instance arrive after their minute has closed. Give the job a small late-arrival tolerance and accept that dashboards are revised slightly.

> **Watch out!** Bots click links too. Filter known bot user agents and data-centre IP ranges in the stream job, and **label** rather than drop suspicious traffic, so you can change your mind later.

### Deep dive 7: the distributed rate limiter: where it lives

Rate limiting can happen at four layers. PulseStream uses three of them, each for a different job:

**In plain English:** the cheapest place to stop a flood is the furthest from your servers, but only your own code knows who the caller is and what they're allowed.

| Layer | Example | Good at | Bad at |
|---|---|---|---|
| **Edge** (Front Door WAF custom rate rules) | 1,000 requests per minute per IP to pls.to | Absorbing floods **before** they reach your compute; cheap | Only sees IPs, paths and headers; no idea who the user is or what tier they pay for |
| **Gateway** (API Management `rate-limit-by-key`, `quota-by-key`) | 10,000 calls a day per partner API key | Partner keys, products, quotas; no code | Coarse; per-gateway-unit counters in some configurations (check the current docs) |
| **Service** (library + shared Redis) | 10 comments per minute per user, by tier | Business-aware keys and rules, exact error messages | Requires shared state and careful engineering: this deep dive |
| Client | SDK throttles itself | Being nice | Being trusted: never rely on it |

> **Aha!** The edge limit is a **seatbelt for the whole building**; the service limit is a **rule about how this specific user may behave**. You need both. The edge stops the botnet; the service stops one over-enthusiastic user from spamming comments without punishing everyone else on their mobile carrier's shared IP.

> **Boundary check:** a library means every team must upgrade to get a fix, so keep the logic in the Lua script and rules, which change centrally.

**Edge cases and exceptions:**

- **Carrier-grade NAT.** Thousands of Indian mobile users can share one public IP, so the edge's per-IP limit must be generous and the strict limits per user.
- **Unauthenticated endpoints.** Login and sign-up have no user ID yet. Limit by IP, device and the target account (attempts against one username), not by caller alone.

**Why a library, not a separate limiter service?** A network hop to a "limiter service" that then talks to Redis doubles the latency and adds another thing that can fail. The service-side limiter is a **NuGet package** every PulseStream API uses, talking directly to a regional Redis. The "service" part is just the rules configuration and the admin API.

### Deep dive 8: the algorithm, and a Lua script that makes it atomic

Which algorithm? [Chapter 8](#sd-resilience) compares token bucket, leaky bucket, fixed window, sliding log and sliding window counter. For PulseStream's API limits:

- **Token bucket** for most rules: it allows short **bursts** (a user who opens the app fires five calls at once), while enforcing an average rate.
- **Sliding window counter** for long windows like "30 links per hour", where memory per key matters and bursts don't.

**The everyday analogy:** a bucket of tokens is a shared jar of biscuits refilled at a steady rate: grab a few at once if the jar is full, but over the afternoon you can't eat faster than it's refilled. The Lua script is the rule that only one hand may be in the jar at a time.

The trap: "read the counter, decide, write the counter" from application code is **three round trips and a race**. Two API instances read 1 token left, both allow, the user gets 2. The fix is to run the whole decision **inside Redis** as a Lua script, which Redis executes atomically.

Here's the race, and how the script closes it:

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

The token bucket algorithm, in plain English:

1. Read the bucket: how many tokens it had, and when we last looked.
2. Add tokens for the time that has passed (rate × elapsed), but never more than capacity.
3. If there are enough tokens for this request, take them and allow; otherwise deny.
4. Save the bucket, and set an expiry so idle buckets vanish.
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

**Worked example:** Kunal is on the free tier for comments (capacity 10, refill 0.5 a second). During Anushka's live stream he fires 12 comments in 6 seconds. He spends 12 tokens and earns 3 back, so all 12 pass and he's left with about 1. From then on he's held to one comment every 2 seconds, and a denied call gets `Retry-After: 2` at most.

> **Boundary check:** the script makes **one** bucket exact. It does nothing about the same user hitting two regions' buckets, or about two rules that should share one budget; those are Deep dive 9's problems.

**Edge cases and exceptions:**

- **A clock that steps backwards.** After a failover, the new primary's clock may be slightly behind the old one's, so `now - ts` goes negative. The script clamps elapsed time at zero, so a bucket never loses tokens to a clock step.
- **Requests that cost more.** An expensive search can ask for 5 tokens instead of 1. Make sure `want` never exceeds `capacity`, or the request can never pass.

> **Watch out!** Using `redis.call('TIME')` inside a script used to be restricted because scripts were replicated by re-running them on replicas. Modern Redis replicates the script's **effects**, which makes it safe. If your Redis version or managed tier behaves differently, pass the time in from the caller and accept a little skew. Check before you rely on it.

### Deep dive 9: scaling the limiter: shards, hot keys, regions and failure

**Sharding.** Azure Managed Redis runs in clustered mode: keys are spread across shards by hash slot. Because every limiter key contains a user or API key, load spreads naturally. 290,000 checks per second across a handful of shards is well within what Redis handles, as long as each check is **one** script call.

**The everyday analogy:** a festival with three entrances and one daily ticket allowance. You can phone the main gate for every visitor (slow), let each gate sell freely (overselling), or give each gate a share and rebalance every few minutes (regional budgets).

**Hot keys.** One key, though, can be hot: a partner API key doing 20,000 calls a second, or a global rule like "500 link creations per second for the whole platform". One key lives on one shard, so one shard melts. Two fixes:

| Technique | How it works | Cost |
|---|---|---|
| **Split the bucket** | Divide capacity across N sub-keys (`rl:partner-x:0` ... `:7`, with no hash tag so they land on different shards); each request picks one at random | Slight unfairness: one sub-bucket can run dry while others have tokens |
| **Local token leases** | Each API instance takes a **lease** of, say, 50 tokens at once from Redis, and spends them from memory | Up to (instances × lease size) of over-admission at the edges of a window; far fewer Redis calls |

**Multiple regions.** PulseStream runs in three regions. If each region has its own Redis, a user bouncing between regions could get **3×** their limit. The options:

| Option | Accuracy | Latency | Failure behaviour |
|---|---|---|---|
| One global Redis | Exact | Cross-region round trip (tens to 100+ ms) on every call | Global dependency: one region's outage breaks everyone's limits |
| Redis **active geo-replication** (Azure Managed Redis supports it; conflict-free counters converge) | Converges within replication lag; brief over-admission | Local | Regions keep working independently |
| **Regional budgets**: each region enforces a share of the global limit, and a controller rebalances shares every 10 s from observed traffic | Within a few % | Local | Regions keep working; worst case each region enforces its last known share |
| Pure regional limits, no sync | Up to N× over | Local | Simplest |

PulseStream's choice: **regional Redis, regional budgets**. Users are routed to their home region by Front Door almost all the time, so per-user limits are naturally regional. Only global rules (platform-wide caps, partner keys) use budgets. Accuracy within about 5% was the requirement; this meets it without a global dependency.

**When Redis is down.** The limiter must decide whether to **fail open** (allow everything) or **fail closed** (deny everything). Neither is always right:

| Rule type | Fail mode | Reason |
|---|---|---|
| Normal API usage (feed, likes, comments) | **Open**, with a local fallback | Blocking all users because the limiter is down is a self-inflicted outage |
| Security-sensitive (login attempts, OTP sends, password resets, link creation by new accounts) | **Closed** | Letting attackers brute-force passwords during a Redis outage is worse |

**Worked example:** a partner key has a global limit of 20,000 calls a second. Traffic is 60% Central India, 30% West Europe and 10% the third region, so the controller gives them 12,000, 6,000 and 2,000. When a European launch shifts traffic, Europe briefly blocks at 6,000 while India has room; within 10 seconds the controller moves the shares (illustrative split).

> **Boundary check:** budgets trade accuracy for independence. During those 10 seconds one region over-blocks while another under-uses its share, so the combined limit is never exceeded but isn't fully used either.

"Open with a local fallback" means each instance switches to an **in-memory limiter** with a conservative per-instance limit (the global limit divided by the number of instances, times a safety factor). It's inaccurate, but it still stops an individual instance from being flooded. A **circuit breaker** around Redis (5 ms timeout, open after a burst of failures) stops every request from waiting on a dead store.

**Edge cases and exceptions:**

- **Fail-closed rules during a long outage.** OTP sends denied for 20 minutes lock users out. Fail closed for a short time, then fall back to a strict local limit, and page someone.
- **Instance counts change.** The local fallback divides by `_instanceCount`; during autoscaling that number is stale, so the fallback is conservative on purpose.

> **Mini-challenge:** someone "fixes" the hot partner key by splitting it into `rl:{partner-x}:0` to `rl:{partner-x}:7`. Shard CPU doesn't move. Why?

<details><summary>Answer</summary>

The braces are a hash tag, so Redis hashes only `partner-x` and all eight sub-keys land in the same slot, on the same shard. Drop the hash tag (`rl:partner-x:0` to `:7`) so the sub-keys spread across shards.

</details>

The whole decision for one check, as a flowchart:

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

> **Production war story:** at a previous company (an illustrative composite), the rate limiter's Redis had a 50 ms client timeout and no circuit breaker. When Redis failed over, **every API request waited 50 ms and then failed open**. The limiter didn't block anyone; it just added latency to everything and took the p99 from 80 ms to 400 ms, which triggered client retries, which doubled traffic. The fix was a 5 ms timeout, a breaker, and alerting on "limiter degraded" as its own signal.

### Deep dive 10: rules, shadow mode and response headers

**Rules as configuration.** Rules live in **Azure App Configuration**, with a sentinel key that every instance watches. A change propagates to all instances within about 30 seconds, with no deploy. Each rule has a version, an owner team and a `mode`.

**The everyday analogy:** a new speed limit gets cameras that warn before they fine. Shadow mode is the warning month: you see who would have been caught before anyone is.

**Shadow mode** is the safety net for new rules: the limiter evaluates the rule, records "would have blocked" metrics, and allows the request anyway. Teams run a new rule in shadow for a week, look at who it would have hurt, then switch to enforce.

**Headers.** PulseStream returns the fields from the IETF "RateLimit header fields for HTTP" draft (check its current status and exact header names before you standardise on them), plus `Retry-After`, which is a long-standing HTTP standard:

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

> **Boundary check:** shadow mode shows who a rule **would** block under today's traffic. It can't show how clients will behave once blocked: some back off, some retry harder.

> **Try this yourself:** run a local Redis in Docker, load the Lua script, and fire 100 concurrent requests at a bucket of capacity 10 from a small C# console app. Count the allows. With the script, you'll always get exactly 10 in the first instant. Then rewrite it as GET-decide-SET from C# and watch the number drift above 10.

## Step 7 · Bottlenecks, failure modes and scaling to 10×

**The everyday analogy:** a stadium's evacuation plan is written before match day, gate by gate. Each row below is one gate: what jams, what people see, what the stewards do.

| What breaks | Symptom | Mitigation |
|---|---|---|
| A single viral link | One code at 50,000+/s | Front Door edge cache; in-process LRU; request coalescing |
| A cold region after failover | Redis empty, every redirect hits Cosmos DB | Cosmos DB is multi-region anyway; pre-warm the top 100,000 links from the stats container on failover; temporarily higher RU/s autoscale ceiling |
| Cosmos DB region outage | Reads fail in one region | Multi-region account with automatic failover; the SDK retries the next preferred region |
| Event Hubs throttling | Click events dropped | Buffered producer with bounded memory; **drop analytics, never redirects**; alert on drop rate |
| Redis limiter outage | Limits degraded | Fail open with local fallback for normal rules; fail closed for security rules; breaker |
| Abuse wave | Millions of junk links | Edge WAF rate rules + per-user creation limits + reputation checks + new-account limits |
| Code space filling | Collision retries rising | Alert at 1% retries; move new links to 8 characters (old links keep working) |

**At 10× (1 billion DAU, 580,000 peak redirects a second):**

- Redirects scale almost free: the edge handles hot links, and the origin load grows with the **long tail** of distinct links, not with clicks.
- Storage grows to about 90 TB in 5 years: still a routine size for Cosmos DB, partitioned by code.
- The limiter grows to about 3 million checks a second: add Redis shards per region, and move the busiest internal services to **local token leases** to cut Redis calls by 10–50×.
- Analytics at 10 billion events a day: Event Hubs Premium or Dedicated capacity, and aggregation moves from Stream Analytics to a Spark or Fabric streaming job if the windowing logic grows.

**Worked example:** at 10×, peak redirects reach 580,000 a second, but with the edge absorbing hot links the origin sees roughly the long tail. If, as today, about 10% of clicks reach Cosmos DB, that's about 58,000 point reads a second at peak, or roughly 58,000 RU/s: a big number, which is why the cache hit rate is the metric to defend.

> **Boundary check:** "redirects scale almost free" assumes the hit rate holds. A wave of one-click links (a spam campaign, a mass export) is all long tail and lands on the database. Watch hit rate alongside raw traffic.

> **Mini-challenge:** at 10×, which fails first: the redirect origin, the limiter's Redis or the analytics pipeline?

<details><summary>Answer</summary>

Most likely the limiter: about 3 million checks a second, each a write, with no edge to absorb them. That's why the plan adds shards and moves busy services to local token leases. Redirects have the edge, and analytics can lag or drop without users noticing.

</details>

## The Azure blueprint

**In plain English:** the edge, a pair of regional stacks and a shared data layer, each picked for one job.

| Need | Azure service | Why this one |
|---|---|---|
| Global entry, TLS, edge cache, IP floods | **Azure Front Door Premium + WAF** | Global edge entry (DNS steers each user to a nearby point of presence), cached redirects, custom rate-limit rules, bot protection, Private Link to origins |
| Redirect service, link API | **Azure Container Apps** (3 regions) | Stateless containers, KEDA scaling, no cluster to run |
| Link store | **Azure Cosmos DB for NoSQL**, multi-region | Point reads by partition key, per-item TTL, conditional create, change feed |
| Link cache and limiter state | **Azure Managed Redis** (one per region) | Sub-millisecond reads, Lua scripts, clustering, HyperLogLog |
| Rules | **Azure App Configuration** | Dynamic config with change notification, labels per environment |
| Click events | **Azure Event Hubs** + Capture | Firehose, partitioned by code, raw archive to the lake |
| Aggregation | **Azure Stream Analytics** | Windowed SQL, upserts into Cosmos DB |
| Partner API keys and quotas | **Azure API Management** | `rate-limit-by-key`, `quota-by-key`, products |
| Secrets, identity | **Key Vault**, **managed identities** | No connection strings in code ([Services Chapter 10](#services-security)) |
| Monitoring | **Application Insights**, Azure Monitor | Redirect latency, limiter degraded rate, collision retries |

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

A Front Door WAF custom rate-limit rule, as the outermost seatbelt:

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

The Cosmos DB container, sized for point reads and TTL:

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

> **Aha!** Excluding everything from the index except what you query is one of the cheapest Cosmos DB wins. This container is only ever read by `id`, so indexing every property just makes every write cost more RUs.

> **Boundary check:** the per-IP threshold (1,000 a minute) is counted per point of presence or per policy depending on the tier and setup (check the current docs), so it's a flood brake, not an exact quota. Exact quotas belong in the service limiter.

> **Mini-challenge:** 5,000 students on one campus network click Anushka's link within a minute. What does the WAF rule do?

<details><summary>Answer</summary>

They share a handful of public IPs, so after about 1,000 requests from one IP the rule blocks the rest of the minute: a few thousand blocked fans. Raise the threshold for the redirect path, keep strict limits on creation, and rely on the edge cache, not the WAF, to protect the origin from popular links.

</details>

### Production guardrails

- [ ] Codes from a CSPRNG; collision retry rate is a metric with an alert at 1%.
- [ ] Redirects return 302 with a short edge `max-age`; disabling a link purges the edge.
- [ ] Analytics are fire-and-forget; a full analytics pipeline can never slow a redirect.
- [ ] Negative caching for unknown codes; request coalescing for hot codes.
- [ ] Every limiter rule has an owner, a fail mode, and a week in shadow before enforcing.
- [ ] Limiter calls have a 5 ms timeout and a circuit breaker; "limiter degraded" is alerted on.
- [ ] Security-sensitive rules fail closed; all others fail open with a local fallback.
- [ ] Load test 10× peak on one code, and a Redis failover, with [Azure Load Testing](#services-scale) and Chaos Studio before each big Drop.

## Trade-offs we chose

| Decision | We chose | We gave up | Why it's right for PulseStream |
|---|---|---|---|
| Code generation | Random + conditional create | Deterministic dedup of identical URLs | No coordination, not guessable, simple |
| Redirect status | 302 + 60 s edge cache | The near-zero origin load of 301 | Analytics and the ability to disable links |
| Link mutability | Disable only, never repoint | Flexibility for creators | Safety and cache simplicity |
| Analytics | Async, per-minute aggregates, HLL uniques | Exact real-time counts | Redirect latency and cost |
| Limiter placement | Library + regional Redis | A central limiter service | One fewer hop and one fewer failure mode |
| Limiter accuracy | About 5%, regional budgets | Exact global limits | No cross-region call on the hot path |
| Redis down | Fail open (local fallback) for most, closed for security | Uniform behaviour | Availability for users, safety where it counts |

## Interviewer follow-ups

**1. "Two users shorten the same URL at the same instant. What happens?"**
With random codes, they simply get two different codes: no conflict at all. If you'd chosen hash-based codes with dedup, both would compute the same code, one conditional create would win, and the other would catch the `409`, read the existing record, see the URL matches, and return the same code. Either way, conditional create (or a unique constraint) is what makes it safe, not luck.

The hash-and-dedup version of that race, step by step:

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

**2. "Your Redis link cache is lost in a failover. What's the blast radius?"**
Only latency and cost. Redis is a cache; Cosmos DB is the source of truth. The edge still holds hot links for up to a minute, request coalescing prevents a stampede per instance, and Cosmos DB autoscale absorbs the burst. To shorten the cold period, a warm-up job loads the top links (from yesterday's stats) into the new Redis.

**3. "A creator's link goes viral at 200,000 clicks a second. Walk me through it."**
Front Door POPs each cache the redirect for 60 seconds, so the origin sees roughly one request per POP per minute for that code. The click events still flow (from edge logs plus origin misses), partitioned by code into one Event Hubs partition, which could become hot. Mitigation: for the analytics path, use a partition key of `code + random suffix (0–7)` for links above a threshold, and sum the sub-counts in the aggregation.

**4. "How do you stop someone enumerating unlisted videos through pls.to?"**
Random 7-character codes give 3.5 trillion possibilities, with only 0.5% used after 5 years, so blind guessing mostly hits nothing. Per-IP edge rate limits and negative caching make guessing slow and cheap for us. For truly private content, the long URL itself requires authorisation: knowing the short link only gets you to a login wall.

**5. "Why not use a token bucket in API Management for everything?"**
APIM is excellent for **partner API keys** and products, and it's in the path anyway for those. But PulseStream's first-party mobile traffic goes through BFFs, and rules like "10 comments per minute per user, by tier" need the user ID and tier, which the service knows best. Also, putting every first-party call through an extra gateway hop costs latency at 290,000 requests a second. Use each layer for what it sees best.

**6. "Your limiter allowed 3× the limit for a user who travels between regions. Is that a bug?"**
It's a documented trade-off. Per-user rules are regional because Front Door keeps a user on their home region almost always. The worst case is bounded (N regions × limit), short-lived, and only for users who actually move. If a rule truly needs to be global (for example an expensive AI feature with a hard daily cap), it uses regional budgets with a controller, or a strongly consistent store, and pays the latency.

**7. "What if the clock on an API server is 30 seconds fast?"**
The Lua script uses Redis's clock (`TIME`), not the caller's, so server skew can't mint extra tokens. If you pass time in from callers instead, a fast clock refills buckets early. That's exactly why [Chapter 9](#sd-coordination) says to pick **one** clock authority for any shared time-based decision.

**8. "How would you test the rate limiter before it enforces on 100 million users?"**
Unit-test the Lua script's maths with a fake clock. Integration-test concurrency against a real Redis (100 parallel callers on one bucket must get exactly capacity allows). Run every new rule in **shadow mode** for a week and review "would have blocked" by tier and endpoint. Chaos-test a Redis failover in staging and confirm the degraded metric fires and latency stays flat.

## Check your understanding

**1. Why seven base62 characters, not six?**

<details><summary>Answer</summary>

62^6 is about 56.8 billion, and five years of links would use 32% of it, so collisions would be frequent. 62^7 is about 3.5 trillion: 0.5% used.

</details>

**2. Why a 302 with a 60-second edge cache rather than a 301?**

<details><summary>Answer</summary>

A 301 may be cached forever, so you lose analytics and can't disable a bad link. The short edge cache still absorbs viral traffic.

</details>

**3. Two API instances each read "1 token left" and both allow. What prevents it?**

<details><summary>Answer</summary>

Running the whole read-decide-write as one Lua script, which Redis executes atomically, so the second call sees the first's result.

</details>

**4. Redis is down. Should login attempts and feed reads fail the same way?**

<details><summary>Answer</summary>

No. Feed reads fail open with a local fallback; login and OTP rules fail closed, because brute force during an outage is worse than a brief lockout.

</details>

**5. A link created in India is clicked in Europe a second later and shows "not found". What went wrong?**

<details><summary>Answer</summary>

The European read beat replication, and the miss was negative-cached. Re-read from the write region before caching "not found".

</details>

## Key takeaways

- **Size it first.** 116 writes a second but 58,000 redirects at peak, 9 TB of data but a 10 GB hot set: the numbers tell you this is a caching problem.
- **Seven base62 characters** cover 3.5 trillion codes. Random codes with a conditional create are simple, collision-tolerant and not guessable; counters need scrambling.
- **302 plus a short edge cache** keeps analytics and the ability to disable links, while the CDN absorbs viral hot keys.
- **Never let analytics slow the hot path.** Events go to Event Hubs asynchronously; owners read pre-aggregated counts; uniques use HyperLogLog.
- **Rate limit in layers:** edge for floods, gateway for partner keys, service library for business rules.
- **Make the limiter atomic** with a Lua script, keep it local to the region, split hot keys, and decide **fail open or closed per rule**.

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
