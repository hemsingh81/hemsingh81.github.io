---
title: The 45-minute system design interview
track: System Design
date: 2026-12-01
summary: A time-boxed framework for system design interviews, from clarifying requirements to deep dives, with a scoring rubric by level, a full mock interview on PulseStream's trending hashtags, the anti-patterns to avoid and a three-week prep plan.
---

## In short

A system design interview is not a quiz with one right answer. It's **45 minutes of watching how you think**: do you ask the right questions, size the problem with real numbers, sketch a sensible design, go deep where it matters, and talk honestly about trade-offs and failure? This page gives you a time-boxed framework, a scoring rubric for each level, a complete mock interview using PulseStream's "trending hashtags", the mistakes that sink strong engineers, and a three-week plan that uses every page in this section.

## What interviewers actually assess

Picture the interviewer with a scorecard and six boxes. They aren't checking whether you named the same database they would have. They're checking **signals**.

| Signal | What they look for | The question in their head |
|---|---|---|
| **Requirements clarity** | You pin down what to build, for whom, at what scale, before drawing anything | "Would this person build the right thing?" |
| **Estimation** | Quick, reasonable numbers that drive real decisions | "Can they tell 100 QPS from 100,000 QPS, and does it change their design?" |
| **Design** | A clean, working high-level architecture with clear data flow | "Does this actually work end to end?" |
| **Trade-offs** | You name alternatives and explain why you chose one | "Do they understand *why*, or are they reciting?" |
| **Depth** | You can go deep on 2–3 hard parts (storage, consistency, hot keys, failure) | "Where's the ceiling of their knowledge?" |
| **Communication** | You drive the conversation, think out loud, check in, adapt to hints | "Would I enjoy designing with this person?" |

### The rubric by level

The same question is scored differently depending on the level you're interviewing for.

| Signal | Mid-level (SDE II) | Senior | Staff / Principal |
|---|---|---|---|
| **Requirements** | Asks about core features and rough scale | Separates functional from non-functional; names the hardest requirement | Questions the requirement itself; finds what the business really needs; scopes ruthlessly |
| **Estimation** | Gets QPS and storage roughly right with help | Estimates unprompted and uses numbers to pick components | Estimates the **cost drivers** and the bottleneck; knows where the numbers are fragile |
| **Design** | A working design with standard components | A sound design with caching, partitioning and async processing where needed | A design that evolves: v1 now, v2 at 10×, with migration paths |
| **Trade-offs** | Names one alternative when asked | Compares 2–3 options with clear criteria | Weighs trade-offs across cost, team, operations, risk and time |
| **Depth** | Solid on one area | Deep on 2–3 areas: storage, consistency, scaling | Deep anywhere the interviewer pushes; spots second-order effects |
| **Failure thinking** | Mentions replicas and retries | Designs for partial failure: timeouts, idempotency, backpressure | Designs for regional failure, bad deploys, abuse and recovery; talks about SLOs |
| **Communication** | Clear when guided | Drives the interview with light guidance | Drives completely; teaches the interviewer something; manages time |

> **Aha!** At senior and above, **the interviewer's hints are a test too**. "Have you thought about what happens if that cache goes down?" isn't small talk. It means "go deep here now". Strong candidates hear the hint, acknowledge it, and pivot: "Good point, let me look at that failure mode."

## The time-boxed framework

Forty-five minutes disappears fast. Give each phase a budget and keep an eye on the clock.

```mermaid
flowchart TB
  S1["1 · Clarify requirements<br/>~5 min"] --> S2["2 · Estimate<br/>~4 min"]
  S2 --> S3["3 · API design<br/>~3 min"]
  S3 --> S4["4 · Data model<br/>~4 min"]
  S4 --> S5["5 · High-level design<br/>~8 min"]
  S5 --> S6["6 · Deep dives, pick 2 or 3<br/>~15 min"]
  S6 --> S7["7 · Bottlenecks, failures, trade-offs<br/>~4 min"]
  S7 --> S8["8 · Wrap-up<br/>~2 min"]
```

The times are a guide, not a law. If the interviewer wants to spend 25 minutes on one deep dive, follow them. That's where the score is.

### Step 1: Clarify requirements (~5 minutes)

Never start drawing. Start asking. You're looking for the **two or three requirements that decide the architecture**.

**Functional requirements** (what it does):
- Who are the users? What are the 3 most important actions?
- What's in scope for this interview, and what can we skip? (Login, payments, admin tools are usually out.)
- Read-heavy or write-heavy?
- Any real-time needs (live updates, notifications)?

**Non-functional requirements** (how well it does it):
- **Scale:** daily active users, requests per second, data size, growth.
- **Latency:** what must feel instant? (p99 under 200 ms? under 1 second?)
- **Availability:** can it be down for a minute? Which parts are critical?
- **Consistency:** is stale data acceptable? For how long? Which data must never be wrong?
- **Durability:** can we ever lose data? Which data?
- **Geography and compliance:** global users? Data residency rules?
- **Cost:** any budget constraints?

Then **say back** the requirements in one breath, and **write them down** where the interviewer can see them: "So: 100M DAU, read-heavy 100:1, p99 reads under 200 ms, feed can be a few seconds stale, posts must never be lost. Did I miss anything?"

> **Watch out!** Don't ask twenty questions in a row like a form. Ask the questions whose answers **change your design**. "Should the trending list be per country?" changes the design. "What colour is the button?" doesn't.

### Step 2: Back-of-the-envelope estimates (~4 minutes)

Use round numbers and say your assumptions aloud. The goal is **orders of magnitude**, not precision. See [Numbers every engineer should know](#sd-numbers) for the latency table and the conversions.

The four estimates you'll do in almost every interview:
1. **QPS:** `DAU × actions per user per day ÷ 86,400`, then × 2–10 for peak.
2. **Storage:** `items per day × size × retention`.
3. **Bandwidth:** `QPS × response size`.
4. **Memory for cache:** the hot fraction × size (often "20% of data gets 80% of reads").

Then **use the numbers**: "That's ~50,000 reads per second at peak, too many for one database, so we'll need caching and replicas." An estimate that doesn't change any decision was wasted time.

### Step 3: API design (~3 minutes)

Define the 3–5 core operations. Pick a style and say why (REST for public CRUD, gRPC between services, WebSockets/SSE for live updates).

```text
POST /v1/posts                  { text, mediaIds[] }           → { postId }
GET  /v1/feed?cursor=…&limit=20                                 → { items[], nextCursor }
GET  /v1/trending?region=IN&window=1h                           → { hashtags[] }
```

Mention **pagination** (cursor, not offset), **idempotency keys** for writes that matter, and **rate limits**. One sentence each is enough.

### Step 4: Data model (~4 minutes)

List the main entities, their key fields, the **access patterns**, and a storage choice per entity. Pick the **partition key** out loud, because that's where scale and hotspots live.

| Entity | Key fields | Main access pattern | Store | Partition key |
|---|---|---|---|---|
| Post | postId, authorId, text, createdAt | By id; by author newest first | Document DB | authorId (or postId) |
| Hashtag count | tag, window, count | Top-K per region per window | In-memory sorted sets | region + window |

### Step 5: High-level design (~8 minutes)

Draw the boxes and arrows for the **main read path and the main write path**. Keep it simple first: client → edge → gateway → services → data, plus async processing where needed. Walk one request through it end to end.

Say what's **deliberately simple** for now: "I'll start with one region and add multi-region if we have time."

### Step 6: Deep dives (~15 minutes)

This is where most of the score is. Pick the **2–3 hardest parts**, or follow the interviewer's lead. Typical deep dives:
- The **hot path**: the operation that runs 100,000 times a second.
- **Storage and partitioning**: shard key, hotspots, rebalancing.
- **Consistency**: what can be stale, what can't, and how you guarantee it.
- **Fan-out or aggregation**: feeds, counters, top-K.
- **Failure**: what happens when X dies.

For each: state the problem, give 2 options, pick one with a reason, and name the cost of your choice.

### Step 7: Bottlenecks, failure modes and trade-offs (~4 minutes)

Walk the design looking for:
- **Single points of failure.** What has no replica?
- **Hotspots.** One celebrity, one hashtag, one shard.
- **Overload.** Retry storms, thundering herds, slow dependencies (see [Chapter 8](#sd-resilience)).
- **Data loss windows.** Async replication, caches as sources of truth.
- **Cost.** The one component that dominates the bill.

### Step 8: Wrap-up (~2 minutes)

Summarise in 30 seconds: "Here's the design, here's why, here's what I'd do next with more time: multi-region, abuse detection, and an evaluation of exact vs approximate counting." Ending with **what you'd improve** shows judgement.

## A full mock interview: PulseStream's trending hashtags

Here's a complete 45-minute interview, condensed. **I** is the interviewer; **C** is the candidate. Notice how the candidate drives, uses numbers and adapts to hints.

### Minutes 0–5: requirements

> **I:** Design the "Trending hashtags" feature for PulseStream. Users see the top trending hashtags.
>
> **C:** Let me make sure I build the right thing. Is trending global, or per country or region?
>
> **I:** Per country, plus a global list.
>
> **C:** Over what time window? "Most used in the last hour" behaves very differently from "today".
>
> **I:** Last hour, and last 24 hours.
>
> **C:** How fresh must the list be? Updated every second, or every minute or two?
>
> **I:** Within about a minute is fine.
>
> **C:** Do we count every use equally, or should one user posting the same tag 500 times count once? And do we need spam protection?
>
> **I:** Good question. One user should count once per tag per window. Assume a basic bot filter exists upstream.
>
> **C:** How many items in the list? Top 10?
>
> **I:** Top 10, maybe top 50 later.
>
> **C:** And exact counts, or is "approximately the top 10" OK? It changes the design a lot.
>
> **I:** The ranking should be right for clearly trending tags. Small errors near the bottom are fine.
>
> **C:** Let me play it back. Top 10 hashtags per country and globally, over 1-hour and 24-hour windows, refreshed within a minute, one count per user per tag per window, approximate counting acceptable for the long tail. Reads must be fast: this is on the home screen. Right?
>
> **I:** Yes.

**Why this scores well:** the candidate found the three requirements that decide the architecture: **windows**, **freshness** and **exact vs approximate**. They asked about deduplication, which most candidates miss.

### Minutes 5–9: estimates

> **C:** Let me size it. 100M DAU. Say 20M posts a day and 500M comments a day. If \~30% of posts and \~5% of comments contain hashtags, averaging 2 tags each: (6M + 25M) × 2 ≈ **60M hashtag events a day**. That's 60M ÷ 86,400 ≈ **700 events a second** on average. Peaks around big Drops could be 10×, so I'll design for **\~10,000 events a second**.
>
> Reads: the trending widget loads with the home screen. Say 100M DAU × 10 home-screen loads a day = 1 billion reads a day ≈ **12,000 reads a second**, peaking around **50,000–100,000**. But it's the **same small list** for everyone in a country, so it's perfectly cacheable.
>
> Distinct hashtags: maybe 5–10 million distinct tags a day, mostly used once or twice. The long tail is huge.
>
> **C:** So writes are modest, reads are high but trivially cacheable, and the hard part is **counting top-K over sliding windows across millions of distinct keys**, plus deduplication per user.

**Why this scores well:** the numbers immediately told the candidate where the difficulty is, and where it isn't.

The candidate's three numbers, and the decision each one drove:

```mermaid
flowchart TB
  w["About 60M hashtag events a day<br/>700 a second, design for 10,000"] -->|"modest writes"| d1["One event stream<br/>partitioned by tag"]
  r["About 1 billion reads a day<br/>peaks of 50,000 to 100,000 a second"] -->|"same list per country"| d2["Edge cache absorbs reads<br/>the API sees a few hundred a second"]
  t["5 to 10 million distinct tags a day<br/>mostly used once or twice"] -->|"huge long tail"| d3["The real problem<br/>top-K over sliding windows"]
```

### Minutes 9–12: API

> **C:** One read API for clients:
> `GET /v1/trending?scope=IN&window=1h` → `{ generatedAt, items: [{ tag, score, rank }] }`
> And the write side is internal: services publish a `HashtagUsed` event `{ tag, userId, postId, country, timestamp }` when posts and comments are created. No new client write API.

### Minutes 12–16: data model

> **C:**
> - **Event stream:** `HashtagUsed` events, partitioned by **tag**, so one tag's counts are computed in one place.
> - **Dedup state:** per (tag, window, user), "seen" markers with a TTL equal to the window.
> - **Counts:** per (scope, window, tag) → count.
> - **Result:** per (scope, window) → the top-50 list, precomputed. That's tiny: 250 scopes × 2 windows × 50 entries.

### Minutes 16–24: high-level design

```mermaid
flowchart TB
  PS["Post and comment services"] -->|"HashtagUsed events"| EH["Event stream<br/>partitioned by tag"]
  EH --> SP["Stream processor<br/>dedup, windowed counts"]
  SP --> TK["Top-K aggregator<br/>per country and global"]
  TK --> RS["Results store<br/>top-50 per scope and window"]
  C["Mobile app"] --> CDN["Edge cache<br/>TTL 30 s"]
  CDN --> API["Trending API"]
  API --> RS
```

> **C:** Write path: services publish events to a stream (on Azure, Event Hubs). A stream processor (Azure Stream Analytics or Spark Structured Streaming on Databricks, or our own consumers) does three things: drops duplicate (user, tag, window) events, maintains windowed counts per tag per country, and every 30 seconds emits the top candidates. An aggregator merges the per-partition candidates into the true top-50 per scope and writes them to a results store, say Redis sorted sets.
>
> Read path: the app calls the Trending API, which is behind the edge cache with a 30-second TTL. Since everyone in India sees the same list, the CDN absorbs nearly all of the 100,000 reads a second. The API itself might see only a few hundred requests a second.

### Minutes 24–39: deep dives

> **I:** Let's go deeper on the counting. You said "windowed counts". How do you do a sliding 1-hour window over millions of tags?
>
> **C:** Two options. **Exact sliding windows**: keep every event for an hour and count. Accurate, but memory-heavy with millions of distinct tags. **Hopping windows with buckets**: split the hour into 60 one-minute buckets per tag. Each minute, add the newest bucket and subtract the bucket that fell out of the window. That's 60 small counters per active tag, which is much cheaper, and "within a minute" freshness matches our requirement exactly. I'd choose buckets.
>
> For 24 hours: 24 one-hour buckets per tag, built from the minute buckets.
>
> **I:** Millions of distinct tags, most used once. Do you keep counters for all of them?
>
> **C:** That's the long-tail problem. Two techniques. First, a **Count-Min Sketch**: a fixed-size table of counters with several hash functions, which estimates any tag's count in constant memory. It can over-count, never under-count, and the error is bounded by the sketch size. Second, a **heavy-hitters heap**: keep exact counters only for tags whose sketch estimate passes a threshold, plus a min-heap of the current top-K. A tag used twice never gets an exact counter. Since the interviewer said small errors at the bottom are fine, this fits perfectly.

What happens to each event in that answer:

```mermaid
flowchart TB
  ev["HashtagUsed event"] --> cms["Add to the Count-Min Sketch<br/>fixed memory, may over-count"]
  cms --> est{"Estimate above<br/>the threshold?"}
  est -->|"no, long tail"| skip["No exact counter<br/>a tag used twice stays here"]
  est -->|"yes"| exact["Exact counter for the tag"]
  exact --> heap["Min-heap of the current top-K"]
  heap -->|"every 30 s"| out["Top candidates<br/>to the aggregator"]
```

> **I:** Partitioning by tag. What happens when one hashtag explodes? Say #AnushkaDrop gets 40% of all events.
>
> **C:** Then one stream partition gets 40% of the load: a classic hot key. Fix: **two-stage aggregation**. Partition the first stage by a **salted key**, (tag + random 0–15), so #AnushkaDrop spreads across 16 partitions. Each partial counter emits every few seconds; a second stage, partitioned by the real tag, sums 16 partial counts. That's cheap because it's 16 numbers, not millions of events.

The two stages, drawn out:

```mermaid
flowchart LR
  ev["AnushkaDrop events<br/>40% of all traffic"] --> salt["Salt the key<br/>tag + random 0 to 15"]
  salt --> p1["Partition 0<br/>partial count"]
  salt --> p2["Partitions 1 to 14<br/>partial counts"]
  salt --> p3["Partition 15<br/>partial count"]
  p1 --> sum["Stage 2, keyed by the real tag<br/>sums 16 numbers"]
  p2 --> sum
  p3 --> sum
  sum --> topk["Top-K per scope"]
```

> **I:** And the deduplication per user?
>
> **C:** Exact dedup means remembering every (user, tag) pair for the window. For the hot tags, that's tens of millions of pairs. Options: a set per tag with a TTL (exact, heavy), or a **probabilistic structure**: a HyperLogLog per (tag, bucket) gives an approximate count of **distinct users**, which is literally what we want to rank by. HyperLogLog uses about 12 KB per counter regardless of how many users, with roughly 1% error. Redis supports it natively. So the score becomes "distinct users per tag per window", deduplication included.
>
> **I:** Nice. Last one: the stream processor crashes. What happens?
>
> **C:** The stream keeps the events (retention of at least a day), and the processor **checkpoints** its offsets and state. On restart it resumes from the last checkpoint and replays a few seconds of events. Replay could double-count those seconds. HyperLogLog is idempotent for re-adds of the same user, so dedup protects us. For plain counters I'd make the checkpoint and the state update atomic, or accept a tiny over-count. Meanwhile, readers keep seeing the last published list, a little stale, which is far better than an empty widget. I'd alert if `generatedAt` is older than 3 minutes.

### Minutes 39–43: bottlenecks and trade-offs

> **C:** Things I'd watch:
> - **Freshness vs cost:** a 30-second refresh is cheap; per-second refresh would multiply aggregation cost for little user value.
> - **Abuse:** coordinated campaigns can game trends; the dedup by distinct users helps, and we'd add a trust score per account later.
> - **Accuracy:** sketches can over-count rare tags, which matters only near the cut-off; we could verify the top-50 candidates with exact counters.
> - **Single region:** if the stream's region fails, trending goes stale but doesn't break the app. That's acceptable degradation for a non-critical feature.

### Minutes 43–45: wrap-up

> **C:** Summary: events flow into a stream partitioned by tag with salting for hot tags, a two-stage processor maintains per-minute buckets using HyperLogLog for distinct users, an aggregator publishes top-50 lists every 30 seconds to Redis, and the edge cache serves reads. With more time I'd add velocity scoring (trending means *rising*, not just *big*), per-region processing for residency, and abuse defences.

### The scorecard

| Signal | Rating | Why |
|---|---|---|
| Requirements | Strong | Found windows, freshness, approximate vs exact and dedup |
| Estimation | Strong | Numbers drove the design (cache absorbs reads; long tail is the hard part) |
| Design | Strong | Clean write and read paths; precomputed results |
| Trade-offs | Strong | Exact vs buckets; sketches; freshness vs cost |
| Depth | Strong | Count-Min Sketch, heavy hitters, salting, HyperLogLog, checkpoints |
| Failure | Good | Crash recovery and stale-but-available; could add multi-region |
| Communication | Strong | Drove the interview, played requirements back, followed every hint |

**Result: hire at senior; strong signal toward staff.** For a clear staff signal, the candidate could have raised the "velocity, not volume" product question earlier, and discussed the cost of the pipeline vs a simpler batch job.

## Driving vs being driven

A strong candidate **drives**: they set the agenda, announce transitions ("Now that the high-level design is clear, I'd like to go deep on the counting. Does that work for you?"), and keep track of time.

But driving isn't ignoring the interviewer. The best pattern:

1. **Propose:** "I suggest we look at X next."
2. **Check:** "Or is there an area you'd like to focus on?"
3. **Follow:** if they redirect, go with them immediately and gracefully.

If you're stuck, **think out loud**. "I'm weighing two options here: A, which is simpler but has this problem, and B…" Silence scores zero; visible reasoning scores even when you don't reach the answer.

## Handling "what if…" follow-ups

Follow-ups are where the level is decided. The pattern that works every time:

1. **Restate the scenario** in one sentence, so you're both clear.
2. **Name the impact:** what breaks, and for whom?
3. **Give two options**, with their costs.
4. **Pick one**, and say what you'd monitor.

Example: "What if the cache cluster goes down?"

> "So all reads would hit the API and the results store directly. At 100,000 requests a second, that would overload the store, so it's an outage, not a slowdown. Option one: serve a static fallback list from the edge, a few minutes stale. Option two: request coalescing in the API, so one request per scope refreshes while others wait. I'd do both: the edge fallback for availability, coalescing to protect the store. And I'd alert on edge cache hit ratio dropping below 95%."

## Anti-patterns that sink strong engineers

| Anti-pattern | What it looks like | Why it hurts | Do this instead |
|---|---|---|---|
| **Jumping to boxes** | Drawing Kafka and Redis in minute one | You design before you know the problem | Spend 5 minutes on requirements first |
| **Buzzword soup** | "We'll use microservices, Kubernetes, Kafka, GraphQL and a service mesh" | Signals memorisation, not judgement | Introduce each component only to solve a stated problem |
| **No numbers** | "It needs to scale" | You can't justify any choice | Estimate QPS, storage and the hot path; use them |
| **Ignoring failure** | A design where nothing ever breaks | Real systems fail constantly | Walk the design asking "what if this dies?" |
| **Over-engineering** | Multi-region active-active for a 1,000-user internal tool | Shows poor cost judgement | Design for the stated scale, explain how it would evolve |
| **One true answer** | Defending a choice as "obviously right" | Interviewers want trade-offs | "I'd pick X because…, at the cost of…" |
| **Monologue** | 20 minutes without checking in | Misses hints, runs out of time | Check in at every transition |
| **Deep dive too early** | 15 minutes on the database index before any design exists | No complete picture | High level first, then depth |
| **Ignoring the hint** | Interviewer asks about hot keys; candidate continues with auth | Missed the most important signal | Pivot immediately to what they asked |

## Talking about Azure without sounding vendor-locked

You'll often interview at companies on other clouds, or with interviewers who care about concepts, not products. The trick: **concept first, product second, alternatives third.**

> "I need a durable, partitioned event log with replay. On Azure that's **Event Hubs**, which also speaks the Kafka protocol; elsewhere it's Kafka itself or Kinesis. The design only assumes 'partitioned log with consumer offsets'."

| Concept | Azure | Common equivalents |
|---|---|---|
| Global anycast HTTP entry, CDN, WAF | Front Door | CloudFront + WAF, Cloud CDN + Cloud Armor, Cloudflare |
| L4 load balancer | Azure Load Balancer | NLB, Cloud Load Balancing (TCP) |
| L7 load balancer | Application Gateway | ALB, HTTP(S) Load Balancing |
| API gateway | API Management | API Gateway, Apigee, Kong |
| Partitioned event log | Event Hubs (Kafka endpoint) | Kafka, Kinesis, Pub/Sub |
| Message queue with DLQ | Service Bus | SQS, RabbitMQ, Pub/Sub |
| Globally distributed NoSQL | Cosmos DB | DynamoDB global tables, Spanner (relational), Cassandra |
| Managed relational at scale | Azure SQL Hyperscale | Aurora, AlloyDB, Cloud SQL |
| In-memory cache | Azure Managed Redis | ElastiCache, Memorystore |
| Object storage | Blob Storage | S3, GCS |
| Search | Azure AI Search | OpenSearch/Elasticsearch |
| Stream processing | Stream Analytics, Databricks | Kinesis Analytics/Flink, Dataflow |

> **Aha!** Naming the managed service you'd actually use, with a reason, scores better than abstract boxes. "Cosmos DB, because we need multi-region writes with tunable consistency" shows real-world judgement, as long as you can also explain what it does underneath.

## Every classic question has one "make-or-break" deep dive

Most interview problems look different on the surface but hinge on **one core difficulty**. Spot it early and spend your deep-dive time there.

| Classic question | The make-or-break deep dive | The trap most candidates fall into | Read |
|---|---|---|---|
| URL shortener | Generating short, unique IDs at scale without a single counter bottleneck | Hashing long URLs and ignoring collisions | [Case study 1](#sd-case-url-shortener), [Ch 9](#sd-coordination) |
| Rate limiter | The algorithm, and keeping counts consistent across many gateway nodes | Per-node counters that let users multiply their limit | [Case study 1](#sd-case-url-shortener), [Ch 8](#sd-resilience) |
| Flash sale | Inventory contention: never overselling under a stampede | Decrementing a shared counter in a relational row with 1M concurrent buyers | [Case study 2](#sd-case-flash-sale) |
| News feed | Fan-out on write vs read, and the celebrity problem | Pushing a celebrity's post into 40M feeds synchronously | [Case study 3](#sd-case-news-feed) |
| Chat | Ordering, delivery receipts and connection management | Treating chat as request/response polling | [Case study 4](#sd-case-chat) |
| Video platform | The upload and transcoding pipeline, and CDN delivery cost | Streaming uploads through the API servers | [Case study 5](#sd-case-video) |
| Nearby search | Geo-indexing: geohash, quadtree or a database geo-index | Scanning every store and computing distances | [Case study 6](#sd-case-proximity) |
| Key-value store | Partitioning, replication and consistency (quorums) | Hand-waving "it's replicated" | [Ch 4](#sd-replication-sharding), [Ch 7](#sd-consistency) |
| Distributed cache | Eviction, stampedes and invalidation | "Just add Redis" with no failure plan | [Ch 6](#sd-caching) |
| Search / typeahead | Inverted indexes, ranking and prefix structures | `LIKE '%term%'` on the primary database | [Ch 10](#sd-data-pipelines) |
| Global system of any kind | RPO/RTO per feature and conflict handling | "Active-active, so zero data loss" | [Ch 11](#sd-multi-region) |

> **Mini-challenge:** cover the middle column. For each question, say the make-or-break deep dive out loud before you look. If you can do all eleven, your preparation is in good shape.

## A reusable answer template

Copy this into your notes and practise filling it in for any problem.

```text
1. REQUIREMENTS
   Functional (top 3):      ...
   Out of scope:            ...
   Scale:                   DAU ..., read:write ..., data size ..., growth ...
   Latency:                 p99 ... for ...
   Availability:            ... (critical paths: ...)
   Consistency:             strong for ..., eventual (≤ ... s) for ...
   Durability:              never lose ...
   Geography / compliance:  ...

2. ESTIMATES
   Write QPS: ... avg, ... peak     Read QPS: ... avg, ... peak
   Storage: ... per day × ... retention = ...
   Bandwidth: ...                   Cache memory: ...
   → So the design needs: ...

3. API
   ...

4. DATA MODEL
   Entity | key fields | access pattern | store | partition key

5. HIGH-LEVEL DESIGN
   Write path: ...
   Read path:  ...

6. DEEP DIVES (2–3)
   Problem → option A vs B → choice → cost of the choice

7. BOTTLENECKS & FAILURES
   SPOFs: ...   Hotspots: ...   Overload: ...   Data-loss windows: ...   Cost driver: ...

8. WRAP-UP
   Summary in 3 sentences. Next steps: ...
```

## A three-week preparation plan

Fifteen to thirty minutes on weekdays, longer at weekends. Each week ends with a mock interview, out loud, timed.

**Week 1: the building blocks**

| Day | Read | Practise |
|---|---|---|
| 1 | [The PulseStream story](#sd-story), [Numbers every engineer should know](#sd-numbers) | Estimate QPS and storage for three apps you use daily |
| 2 | [Ch 1 · Networking, DNS, CDNs and the edge](#sd-networking) | Explain "what happens when you type a URL" in 3 minutes |
| 3 | [Ch 2 · Load balancers, proxies and gateways](#sd-load-balancing) | Compare L4 vs L7 out loud |
| 4 | [Ch 3 · Scaling out and statelessness](#sd-scaling) | Find the state in a design and move it out |
| 5 | [Ch 4 · Replication, partitioning and sharding](#sd-replication-sharding) | Choose shard keys for 3 data models |
| 6 | [Ch 5 · SQL vs NoSQL and storage engines](#sd-storage-engines), [Ch 6 · Distributed caching](#sd-caching) | Explain B-tree vs LSM-tree with a drawing |
| 7 | [Interview Tier 1](#sd-interview-tier1) | **Mock 1:** [URL shortener](#sd-case-url-shortener), timed |

**Week 2: distributed systems**

| Day | Read | Practise |
|---|---|---|
| 8 | [Ch 7 · CAP, PACELC and consistency models](#sd-consistency) | Pick a consistency level for 5 features and justify each |
| 9 | [Ch 8 · Rate limiting and fault tolerance](#sd-resilience) | Code a token bucket from memory |
| 10 | [Ch 9 · IDs, locks, consensus and clocks](#sd-coordination) | Explain Raft leader election in 2 minutes |
| 11 | [Ch 10 · Blobs, search and data pipelines](#sd-data-pipelines) | Design a chunked upload flow |
| 12 | [Ch 11 · Multi-region and disaster recovery](#sd-multi-region) | Write RPO/RTO for 5 features |
| 13 | [Interview Tier 2](#sd-interview-tier2) | Answer 5 questions out loud, with follow-ups |
| 14 | [Case study 2 · Global flash-sale checkout](#sd-case-flash-sale) | **Mock 2:** flash sale, timed |

**Week 3: full designs and the staff bar**

| Day | Read | Practise |
|---|---|---|
| 15 | [Case study 3 · Notifications and news feed](#sd-case-news-feed) | Fan-out on write vs read, with a celebrity |
| 16 | [Case study 4 · Chat and presence](#sd-case-chat) | Delivery receipts and ordering |
| 17 | [Case study 5 · Video upload and streaming](#sd-case-video) | Transcoding pipeline and costs |
| 18 | [Case study 6 · Proximity search](#sd-case-proximity) | Geohash vs quadtree |
| 19 | [Interview Tier 3](#sd-interview-tier3) | 3 staff-level questions, with every follow-up |
| 20 | This page, again | Fill the template for a problem you've never seen |
| 21 | Rest, then one final mock | **Mock 3:** a random case study, with a friend playing interviewer |

> **Try this yourself:** record your mock interviews (audio is enough). Listen back once. You'll hear the long silences, the skipped requirements and the "um, so basically" habits that you'd never notice in the moment. One listen is worth five more practice runs.

## Sources

- Alex Xu, *System Design Interview: An Insider's Guide* (volume 1) and Alex Xu & Sahn Lam (volume 2): the four-step interview framework and case studies.
- Martin Kleppmann, *Designing Data-Intensive Applications*: the foundations behind every deep dive.
- Jeff Dean, "Numbers Everyone Should Know" (latency numbers, popularised from his talks).
- Graham Cormode and S. Muthukrishnan, "An Improved Data Stream Summary: The Count-Min Sketch and its Applications" (2005).
- Philippe Flajolet et al., "HyperLogLog: the analysis of a near-optimal cardinality estimation algorithm" (2007).
- Microsoft Learn: Azure Event Hubs, Azure Stream Analytics windowing functions (tumbling, hopping, sliding, session), Azure Managed Redis data types (sorted sets, HyperLogLog).
- Microsoft Learn: Azure Architecture Center, "Architecture styles" and the Well-Architected Framework (for naming trade-offs consistently).
