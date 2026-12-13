---
title: Numbers every engineer should know
track: System Design
date: 2026-12-01
summary: Latency numbers, powers of two, availability nines, Little's Law and a step-by-step back-of-the-envelope method, with four fully worked PulseStream estimates and an Azure capacity-planning toolkit.
---

## In short

System design decisions are arguments about **numbers**: how many requests, how much data, how long each step takes, how much downtime is acceptable. You don't need exact numbers. You need the **right order of magnitude**, fast, on a whiteboard. This page gives you the reference numbers to memorise, a repeatable estimation method, and four fully worked PulseStream estimates you can copy in any interview or design review.

> **Related tracks:** [Databases in Depth: Database internals and latency cheat sheet](#db-cheatsheet); [Observability and SRE: SRE and KQL cheat sheet](#sre-cheatsheet).

## The hook: Ira's napkin

It's two days after the launch-week meltdown (see [the PulseStream story](#sd-story)). Anushka has agreed to go live again on Saturday. Ishaan has already told 40,000 sneaker collectors.

Sid has a plan: "Let's move to Kubernetes, put the database on its own cluster, add Kafka for comments and a Redis cluster for everything."

Ira doesn't say no. She takes a paper napkin and a pen. "Before we buy anything, tell me the numbers. How many viewers on Saturday?"

"Maybe 20,000?" says Ishaan.

"How often does each browser ask for new comments?"

"Every second," says Sid. "That's what killed us."

Ira writes: **20,000 viewers × 1 request per second = 20,000 requests per second.**

"And how many comments do people actually *write*?"

You check the logs from Thursday. "About one comment per hundred viewers per minute."

Ira writes: **20,000 ÷ 100 = 200 comments per minute ≈ 3–4 comments per second.**

She circles the two numbers. "So we're doing 20,000 reads per second to deliver **4 new things per second**. That's not a scaling problem. That's a design problem. If the server *pushed* new comments instead of being asked 20,000 times a second, we'd need roughly one message per second per viewer, in batches. One decent server can hold that many open connections."

Sid stares at the napkin. "So we don't need Kubernetes on Saturday."

"Not on Saturday," says Ira. "We need **push instead of poll**, the database on its own machine, and the videos off the database disk. Three changes. Two days."

Saturday's stream hit 23,000 viewers. Nothing fell over.

Here's Ira's napkin as a picture:

```mermaid
flowchart TB
  V["20,000 viewers on Saturday"] --> POLL["Each browser polls every second<br/>20,000 reads per second"]
  V --> W["About 1 comment per 100 viewers per minute<br/>3 to 4 new comments per second"]
  POLL --> R{"20,000 reads a second<br/>to deliver 4 new things?"}
  W --> R
  R -->|"a design problem, not a scaling problem"| FIX["Push instead of poll<br/>database on its own machine<br/>videos off the database disk"]
  FIX --> SAT["Saturday: 23,000 viewers<br/>nothing fell over"]
```

> **Aha!** Ten minutes of arithmetic replaced a month of infrastructure work. **Estimation is not about being exact. It's about finding the one number that changes the decision.** Here, it was the ratio: 20,000 reads per second for 4 writes per second. That ratio *screamed* "wrong pattern", not "need more servers".

## Latency numbers every engineer should know

These numbers come from a famous list popularised by **Jeff Dean** at Google and **Peter Norvig**, updated here for modern hardware. Treat them as **approximate orders of magnitude**, not specifications. Real values depend on hardware, load and distance, so **measure your own** before you rely on them. What matters is the **ratios**: memory is about 100× slower than an L1 cache hit, a network round trip inside a datacentre is thousands of times slower than memory, and crossing an ocean is hundreds of times slower again.

| Operation | Approximate time | Order of magnitude | Notes |
|---|---|---|---|
| L1 cache reference | ~1 ns | 10⁰ ns | On-chip, tiny |
| Branch mispredict | ~3–5 ns | 10⁰ ns | |
| L2 cache reference | ~4 ns | 10⁰ ns | |
| L3 cache reference | ~10–40 ns | 10¹ ns | Shared across cores |
| Main memory (RAM) reference | ~100 ns | 10² ns | About 100× L1 |
| Send 1 KB over a 10 Gbps network | ~1 µs | 10³ ns | Just the bits on the wire |
| Read 4 KB at random from an NVMe SSD | ~20–100 µs | 10⁴–10⁵ ns | Older SATA SSDs: ~100–150 µs |
| Read 1 MB sequentially from memory | ~tens of µs | 10⁴ ns | Bound by memory bandwidth |
| Read 1 MB sequentially from NVMe SSD | ~0.2–1 ms | 10⁵–10⁶ ns | A few GB/s |
| Round trip within one datacentre | ~0.5 ms | 10⁵ ns | Same building, same network |
| Round trip between availability zones in one Azure region | under ~2 ms | 10⁶ ns | Microsoft designs zones for a round trip of less than about 2 ms |
| Disk (HDD) seek | ~2–10 ms | 10⁶–10⁷ ns | Spinning disks: avoid for random reads |
| Read 1 MB sequentially from an HDD | ~5–10 ms | 10⁷ ns | Plus the seek |
| DNS lookup, not cached | ~20–120 ms | 10⁷–10⁸ ns | Cached: near zero |
| Round trip between Azure regions on the same continent | ~10–70 ms | 10⁷ ns | Depends on distance |
| Round trip between continents | ~80–300 ms | 10⁸ ns | Speed of light in fibre, plus routing |
| TLS + TCP connection setup to a far server | 1–3 round trips | | Why connection reuse and edge termination matter ([Ch 1](#sd-networking)) |

> **Watch out!** Microsoft publishes measured **round-trip latency between Azure regions** on Microsoft Learn ("Azure network round-trip latency statistics"). When your design depends on cross-region latency, look up the actual pair of regions you're using. "Same continent" can mean 15 ms (two regions in Western Europe) or 70 ms (east and west coasts of the US).

### Four rules hiding in that table

1. **Memory is fast, disk is slow, network is slower, and oceans are slowest.** Design so the common path touches memory, the occasional path touches disk, and almost nothing crosses an ocean synchronously.
2. **Sequential beats random.** Reading 1 MB in one go from an SSD is much faster per byte than 256 random 4 KB reads. This is *why* LSM-trees and logs exist ([Ch 5](#sd-storage-engines)).
3. **Round trips dominate.** A request that makes 10 sequential calls to a database 1 ms away spends at least 10 ms waiting on the network, however fast the database is. Batch, parallelise, or cache.
4. **Distance is physics.** Light in optical fibre travels roughly 200,000 km per second. Mumbai to New York is about 12,500 km in a straight line, so even a perfect fibre round trip takes about 125 ms. Real routes are longer. No amount of money fixes physics; only **moving the data closer** does ([Ch 1](#sd-networking), [Ch 11](#sd-multi-region)).

### The humanised version

Nanoseconds are hard to feel. Multiply everything by a billion, so an L1 cache hit takes **one second**:

| Operation | Real time | If an L1 hit took 1 second… |
|---|---|---|
| L1 cache hit | ~1 ns | 1 second: a heartbeat |
| Main memory | ~100 ns | ~1.7 minutes: make a cup of tea |
| NVMe SSD random read | ~20–100 µs | ~5.5 hours to ~1.2 days: a long working day |
| Datacentre round trip | ~0.5 ms | ~5.8 days: a week's holiday |
| Cross-zone round trip | ~2 ms | ~23 days: most of a month |
| HDD seek | ~10 ms | ~4 months: a whole season |
| Cross-continent round trip | ~150 ms | ~4.75 years: a university degree |

> **Aha!** Now look at PulseStream's launch-week bug again. Every comment write waited behind video file writes on the **same disk**. In human terms, each comment was standing in a four-month queue behind "copy this 200 MB file". Putting the database on its own disk wasn't an optimisation; it was a rescue.

## Powers of two and data sizes

Storage and memory are measured in powers of two. For estimation, **round them to powers of ten**. The error is small and the maths gets easy.

| Power | Exact value | Approximately | Name |
|---|---|---|---|
| 2¹⁰ | 1,024 | 1 thousand (10³) | 1 KB |
| 2²⁰ | 1,048,576 | 1 million (10⁶) | 1 MB |
| 2³⁰ | 1,073,741,824 | 1 billion (10⁹) | 1 GB |
| 2⁴⁰ | ~1.1 × 10¹² | 1 trillion (10¹²) | 1 TB |
| 2⁵⁰ | ~1.13 × 10¹⁵ | 1 quadrillion (10¹⁵) | 1 PB |

Typical sizes to keep in your head (assumptions for estimation, not standards):

| Thing | Rough size |
|---|---|
| ASCII character | 1 byte (UTF-8 non-Latin characters: 2–4 bytes) |
| Integer / long | 4 / 8 bytes |
| GUID / UUID | 16 bytes (36 as a string) |
| Timestamp | 8 bytes |
| A short post or comment with metadata | ~0.5–1 KB |
| A user profile row | ~1–2 KB |
| A JSON API response for one screen | ~5–50 KB |
| A thumbnail image | ~20–50 KB |
| A phone photo | ~1–4 MB |
| One minute of 1080p phone video as uploaded | ~50–150 MB |
| One minute of streamed 720p video | ~10–20 MB (about 1.5–3 Mbps) |

> **Watch out!** People often confuse **bits** and **bytes**. Network speeds are in **bits** per second (Mbps, Gbps); storage is in **bytes**. Divide bits by 8 to get bytes. A "1 Gbps" link moves at most about 125 MB per second.

## Time conversions

| Period | Seconds | Estimation shortcut |
|---|---|---|
| One minute | 60 | |
| One hour | 3,600 | |
| One day | 86,400 | **≈ 10⁵** (about 16% high: a safe overestimate) |
| One month (30 days) | ~2.6 million | ≈ 2.5 × 10⁶ |
| One year | ~31.5 million | ≈ 3 × 10⁷ ("π × 10⁷" is a famous approximation) |

The most useful conversion in system design:

```text
1 million requests per day   ≈ 12 requests per second
1 billion requests per day   ≈ 12,000 requests per second
```

Memorise those two lines and you can convert any "per day" number to "per second" in your head.

## Availability: what the nines really mean

**Availability** is the fraction of time a system works. Each extra "nine" cuts allowed downtime by 10×.

| Availability | Downtime per year | Per month (~30.4 days) | Per week |
|---|---|---|---|
| 99% ("two nines") | ~3.65 days | ~7.3 hours | ~1.68 hours |
| 99.9% ("three nines") | ~8.77 hours | ~43.8 minutes | ~10.1 minutes |
| 99.95% | ~4.38 hours | ~21.9 minutes | ~5.0 minutes |
| 99.99% ("four nines") | ~52.6 minutes | ~4.4 minutes | ~1.0 minute |
| 99.999% ("five nines") | ~5.26 minutes | ~26 seconds | ~6 seconds |

> **Aha!** At four nines, you can be down for about **four minutes a month**. That's less time than it takes a human to wake up, find a laptop and read an alert. **Anything above three nines requires automation**: automatic failover, automatic rollback, automatic scaling. Humans are simply too slow.

### Composite availability: chains and pairs

Real systems are made of components. Their availabilities combine in two ways.

**In series** (a request needs *all* of them): multiply.

```text
A_total = A1 × A2 × A3 × …

Example: Front Door 99.99% → API 99.95% → Database 99.99%
A_total ≈ 0.9999 × 0.9995 × 0.9999 ≈ 0.9993  →  about 99.93%
```

Every component you add **in the request path** lowers the total. A chain is always weaker than its weakest link.

**In parallel** (a request needs *any one* of them): multiply the *failure* probabilities.

```text
A_total = 1 − (1 − A1) × (1 − A2)

Example: two independent regions, each 99.9%
A_total = 1 − (0.001 × 0.001) = 0.999999  →  "six nines" on paper
```

Both shapes side by side, with the catch that the next callout explains:

```mermaid
flowchart TB
  subgraph SER["In series: multiply, about 99.93%"]
    direction LR
    FD["Front Door<br/>99.99%"] --> API["API<br/>99.95%"] --> DB["Database<br/>99.99%"]
  end
  subgraph PAR["In parallel: six nines on paper"]
    direction LR
    R1["Region 1<br/>99.9%"]
    R2["Region 2<br/>99.9%"]
    SH["Shared cause: same bad deploy,<br/>certificate or DNS"]
    SH -.->|"fails both at once"| R1
    SH -.->|"fails both at once"| R2
  end
```

> **Watch out!** The parallel formula assumes failures are **independent**. They rarely are. Two regions running the same buggy deployment, the same expired certificate or the same misconfigured DNS fail *together*. Real multi-region availability is far below the paper maths. That's why [Ch 11](#sd-multi-region) obsesses over staggered deployments and independent failure domains.

> **Try this yourself:** Find the published SLA for three Azure services you use (each service has an SLA page on Microsoft's site). Multiply them for your request path. Then add your own code at a realistic 99.9%. The result is the best availability your users can see, before you've had a single bad deploy.

## Little's Law: the one formula you'll use every week

**Little's Law** (John D. C. Little, 1961) connects three things in any stable system:

```text
L = λ × W

L = average number of items in the system (concurrency)
λ = average arrival rate (requests per second)
W = average time each item spends in the system (seconds)
```

It works for requests in a server, people in a coffee queue, messages in a broker and connections in a database pool.

**Example 1: how many requests are in flight?**
PulseStream's API receives 100,000 requests per second, and each takes 50 ms on average.
L = 100,000 × 0.05 = **5,000 requests in flight at any moment**. If each server can safely handle 200 at once, you need at least 25 servers, plus headroom.

**Example 2: how big must the database connection pool be?**
The feed service runs 2,000 database queries per second, each holding a connection for 20 ms.
L = 2,000 × 0.02 = **40 connections busy on average**. Size the pool with headroom (say 60–80), and check the database's maximum connection limit across *all* instances.

**Example 3: why slow things are dangerous.**
The payments provider slows from 200 ms to 5 seconds per call (W × 25). At the same arrival rate, the number of requests waiting on payments grows **25×**. Threads, connections and memory fill up, and everything else stalls. That's a cascading failure, explained by one formula. The fixes, timeouts, circuit breakers and bulkheads, are in [Ch 8](#sd-resilience).

> **Aha!** Little's Law explains why **latency is a capacity problem**. Doubling the time each request takes doubles the resources you need, even if traffic doesn't change at all.

## The back-of-the-envelope method, step by step

Use the same eight steps every time. Write each assumption down; the interviewer (or Ira) will grade your **reasoning**, not your final number.

1. **Users.** Start from daily active users (DAU) or monthly active users (MAU). If you're given MAU, a typical DAU/MAU ratio for an engaging app is ~20–50%. State your choice.
2. **Actions per user per day.** How many times does each user do the thing you're designing (open the feed, upload, send a message)?
3. **Requests per day → average QPS.** Requests/day ÷ 10⁵ ≈ average requests per second.
4. **Peak QPS.** Multiply average by a **peak factor**: ~2–3× for normal daily peaks, ~10× or more for events (a Drop, a match final, New Year's Eve). Systems are sized for the peak, not the average.
5. **Read/write split.** Most consumer systems are read-heavy (often 10:1 to 100:1). Writes and reads scale differently, so estimate both.
6. **Storage.** Size per item × new items per day × retention days × (1 + index and metadata overhead) × replication factor (if you pay for copies yourself).
7. **Bandwidth.** Ingress = write QPS × request size. Egress = read QPS × response size. Convert bytes/s to bits/s (×8) when talking about network links.
8. **Memory for cache and servers.** Cache: apply the **80/20 rule** (about 20% of items get about 80% of reads), so cache \~20% of a day's or week's hot data. Servers: peak QPS ÷ QPS per server (from a load test) ÷ target utilisation (\~0.6–0.7), plus spare capacity for failures.

Then **sanity-check**: does the answer make sense? If you've calculated that a chat app needs 40 PB of RAM, something is off by a factor of 1,000.

```mermaid
flowchart TB
  U["1 · Users<br/>DAU or MAU"] --> A["2 · Actions per user per day"]
  A --> Q["3 · Average QPS<br/>requests per day ÷ 10^5"]
  Q --> P["4 · Peak QPS<br/>× peak factor"]
  P --> RW["5 · Read and write split"]
  RW --> S["6 · Storage<br/>size × count × retention × copies"]
  RW --> B["7 · Bandwidth<br/>QPS × payload size"]
  RW --> M["8 · Memory and servers<br/>80/20 cache, QPS per server"]
  S --> C["Sanity check<br/>does the order of magnitude make sense?"]
  B --> C
  M --> C
```

## Worked estimate 1: the home feed at 100M DAU

**The question:** How much traffic does PulseStream's home feed get, and how much cache does it need? (Full design: [Case 3](#sd-case-news-feed).)

**Assumptions (say them out loud):**
- 100 million DAU.
- Each user opens the app about 10 times a day, and each session loads the first feed page plus about 2 more pages while scrolling: **~30 feed-page requests per user per day**.
- Each page has 20 posts. The API returns post metadata only (~1 KB per post); thumbnails and videos come from the CDN, not the API.
- About 10% of DAU post something each day: **10 million new posts per day**.

**Traffic:**

```text
Feed reads/day   = 100M × 30          = 3 × 10^9 requests/day
Average QPS      = 3 × 10^9 ÷ 10^5    = 30,000 QPS     (exact: ~34,700)
Peak QPS (× 3)   ≈ 100,000 QPS
Post writes/day  = 10M                ≈ 100 writes/s average, ~300/s peak
Read:write ratio ≈ 300 : 1            → aggressively read-optimised design
```

**Bandwidth (API only):**

```text
Response size    = 20 posts × 1 KB    = ~20 KB
Peak egress      = 100,000 × 20 KB    = 2 GB/s ≈ 16 Gbps
```

That's a lot for one region, but fine spread across regions and compressed (JSON compresses well, often 3–5×).

**Cache for precomputed feeds:**
If PulseStream precomputes each active user's feed as a list of post IDs (fan-out on write, [Case 3](#sd-case-news-feed)):

```text
Feed cache = 100M users × 500 post IDs × 8 bytes = 4 × 10^11 bytes = 400 GB
With one replica for availability                 = 800 GB
```

**Cache for post bodies:**

```text
New post data/day = 10M × 1 KB = 10 GB/day
Hot set (last ~3 days, most reads hit recent posts) ≈ 30 GB
```

**What the numbers tell you:**
- Feed **reads** dominate: design for reads first.
- 800 GB of feed cache won't fit in one Redis node. You'll **shard the cache** ([Ch 6](#sd-caching)).
- Post bodies are small; a 30 GB hot set is easy.
- Writes are tiny (~300/s), *except* when one post must be copied into **40 million** follower feeds. That's the celebrity problem, and it's why Anushka's posts need a different path ([Case 3](#sd-case-news-feed)).

## Worked estimate 2: video uploads, storage and egress

**The question:** How much storage and bandwidth does PulseStream's video platform need? (Full design: [Case 5](#sd-case-video).)

**Assumptions:**
- 1% of DAU upload one video per day: **1 million uploads per day**.
- Average upload: a 60-second phone video, **~50 MB**.
- PulseStream transcodes each upload into 4 renditions (1080p, 720p, 480p, 240p) totalling about **60% of the original** (~30 MB), and keeps the original.
- Each DAU watches ~30 videos a day, for ~15 seconds each on average, at ~2 Mbps (mostly 720p on mobile).

**Upload (ingress):**

```text
Ingress/day     = 1M × 50 MB              = 50 TB/day
Average ingress = 50 × 10^12 ÷ 86,400     ≈ 580 MB/s ≈ 4.6 Gbps
Peak (× 3)      ≈ 14 Gbps
```

**Storage:**

```text
Stored per video = 50 MB original + 30 MB renditions = 80 MB
New storage/day  = 1M × 80 MB  = 80 TB/day
Per year         ≈ 80 TB × 365 ≈ 29 PB/year (logical size, before redundancy)
```

Azure Blob Storage handles the copies for you according to the redundancy option you pick (LRS, ZRS, GRS and so on), and the price per GB reflects that choice. You don't multiply by 3 yourself, but you **do** pay more per GB for more redundancy.

**Viewing (egress):**

```text
Per user/day = 30 videos × 15 s × 2 Mbps = 900 Mb ≈ 112 MB
Total/day    = 100M × 112 MB            ≈ 11 PB/day
Average      = 11 × 10^15 ÷ 86,400      ≈ 130 GB/s ≈ 1 Tbps
Peak (× 2–3) ≈ 2–3 Tbps
```

**What the numbers tell you:**
- **Never** route uploads or video bytes through your API servers. 14 Gbps of uploads would need a fleet of servers doing nothing but copying bytes. Clients upload **directly to Blob Storage** with a short-lived SAS token ([Ch 10](#sd-data-pipelines)).
- Egress is measured in **terabits per second**. Only a CDN can serve that, and **egress becomes one of your biggest cost lines**. Efficient codecs and smart default qualities save real money.
- 29 PB a year means **lifecycle policies** matter: move originals to cooler tiers after 30 days, or delete them once transcoding is verified.

## Worked estimate 3: live comments and WebSocket connections

**The question:** How many real-time connections must PulseStream hold, and how do live comments fan out? (Patterns: [Ch 1](#sd-networking); full design: [Case 4](#sd-case-chat).)

**Assumptions:**
- 100M DAU, each spending **~30 minutes a day** with the app open.
- Usage peaks in the evening at about **2.5×** the daily average.
- Anushka's biggest live stream: **2 million** simultaneous viewers.
- About 2% of viewers comment once a minute during a stream.

**Concurrent connections, using Little's Law:**

```text
Average concurrency = DAU × (minutes online per day ÷ 1,440)
                    = 100M × (30 ÷ 1,440)  ≈ 2.1 million connections
Peak (× 2.5)        ≈ 5 million connections
```

**Live comments in Anushka's stream:**

```text
Comments in = 2M × 2% per minute = 40,000 comments/min ≈ 670 comments/s
Naive fan-out = 670 × 2M viewers  ≈ 1.3 billion deliveries/s   ← impossible, and unreadable
```

No human can read 670 comments per second anyway. So the design **samples and batches**: each viewer receives one batch per second containing at most ~10 highlighted comments.

```text
Batched fan-out = 2M viewers × 1 batch/s = 2 million messages/s
```

The two fan-out designs side by side:

```mermaid
flowchart TB
  IN["2 million viewers<br/>2% comment once a minute"] --> C["About 670 comments per second"]
  C -->|"naive: every comment to every viewer"| N["About 1.3 billion deliveries per second<br/>impossible, and unreadable"]
  C -->|"sample and batch"| S["One batch per viewer per second<br/>at most about 10 highlighted comments"]
  S --> B["2 million messages per second<br/>a sizing problem, not physics"]
```

Still big, but now it's a sizing problem for a real-time service, not physics.

**Servers or service units:**

```text
If one well-tuned server holds ~50,000 mostly idle WebSockets (measure this!):
5M peak connections ÷ 50,000 ≈ 100 servers, plus headroom and spread across zones
```

With a managed service such as **Azure Web PubSub**, capacity is bought in **units**, each supporting a fixed number of concurrent connections and messages. Divide your peak connections by the per-unit connection limit (**check the current limits on Microsoft Learn**), and check the message quota against your fan-out.

**What the numbers tell you:**
- **Connection count**, not request rate, is the main sizing dimension for real-time features.
- The comments feature is designed by the **fan-out maths**: sampling and batching aren't nice-to-haves, they're the only way the feature can exist at this size.

## Worked estimate 4: a Drop's checkout peak

**The question:** Anushka announces a Drop of **10,000 pairs** of limited sneakers. How hard is checkout hit? (Full design: [Case 2](#sd-case-flash-sale).)

**Assumptions:**
- **5 million** users are waiting when the Drop opens.
- Almost all of them tap "Buy" within the first **10 seconds**.
- Impatient users tap or retry about **3 times** each.
- The payment provider allows ~**500 payment authorisations per second** for PulseStream.

**The burst:**

```text
Requests at the edge = 5M users × 3 taps ÷ 10 s = 1.5 million requests/s
Successful orders possible = 10,000
Success rate = 10,000 ÷ 5,000,000 = 0.2%
```

**The bottleneck:**

```text
Time to authorise 10,000 payments at 500/s = 20 seconds
```

Here's the funnel those numbers force on the design:

```mermaid
flowchart TB
  U["5 million users<br/>about 3 taps each in 10 seconds"] --> E["1.5 million requests per second<br/>at the edge"]
  E -->|"99.8%"| NO["Sold out, or you're in the queue<br/>a cheap, fair no before any database"]
  E -->|"admitted"| Q["Waiting room, rate limits<br/>and a queue in front of checkout"]
  Q --> INV["Atomic stock counter<br/>10,000 units"]
  INV --> PAY["Payment provider<br/>about 500 authorisations per second"]
  PAY --> DONE["10,000 orders<br/>about 20 seconds of payments"]
```

**What the numbers tell you:**
- **99.8% of requests will be told "sold out" or "you're in the queue".** The design's main job is to say "no" cheaply and fairly, at the edge, *before* the request touches a database.
- Inventory is only **10,000 units**. That's small enough for a single, fast, atomic counter (for example, a Redis `DECR`), so the hard part isn't storage. It's **admission control**: a waiting room, rate limits and a queue in front of checkout ([Ch 8](#sd-resilience), [Case 2](#sd-case-flash-sale)).
- The payment provider (500/s) is the **true bottleneck**. Everything upstream should be shaped to feed it at a steady 500/s, not to hit it with 1.5 million/s.

> **Aha!** Notice that the biggest number in this estimate (1.5 million requests/s) is mostly **requests you deliberately reject**. Estimation often shows that the right design doesn't serve the peak; it **refuses most of it gracefully**.

## Capacity planning on Azure: methods, not magic numbers

Azure services each have their own unit of capacity. Here's how to think about the main ones. Limits change, so **always check the current numbers on Microsoft Learn** before you write them into a design.

### Cosmos DB: request units (RU/s)

Cosmos DB bills and throttles in **request units (RUs)**. Microsoft defines one RU as roughly the cost of a **point read of a 1 KB item** by ID and partition key. Writes, queries and larger items cost more.

**Method:**
1. Measure each operation's RU charge in a test (the response headers tell you the RU charge per request).
2. Multiply by its peak rate and sum: `total RU/s = Σ (operations/s × RU per operation)`.
3. Add headroom (~20–30%) and consider **autoscale** throughput for spiky workloads.
4. Check the per-partition limits. Each **physical partition** has a maximum throughput and storage, and each **logical partition** (all items with one partition key value) has a maximum size. Commonly cited figures are about 10,000 RU/s and 50 GB per physical partition and 20 GB per logical partition; check the current numbers. These limits are why **partition key choice** matters so much ([Ch 4](#sd-replication-sharding)).

```text
Example: 20,000 feed-item point reads/s × 1 RU   =  20,000 RU/s
         2,000 post writes/s × ~10 RU (indexed)   =  20,000 RU/s
         Total ≈ 40,000 RU/s → with 25% headroom ≈ 50,000 RU/s
```

### Event Hubs: throughput and partitions

In the Standard tier, capacity is bought in **throughput units**. Each has long been documented as allowing about 1 MB/s or 1,000 events/s of ingress, and about 2 MB/s of egress (check current figures; Premium and Dedicated tiers use different units). **Partitions** decide how many consumers can read in parallel.

**Method:**
1. Peak ingress MB/s and events/s → required throughput units (take the higher of the two).
2. Peak consumer parallelism → partition count (one consumer per partition per consumer group). Partitions are hard or impossible to change later on some tiers, so plan for growth.
3. Egress = ingress × number of consumer groups reading it.

### Azure Managed Redis: memory first, then throughput

**Method:**
1. Memory = number of keys × (key size + value size + per-key overhead of roughly 50–100 bytes).
2. Add ~25% for fragmentation and growth, and double it if you need a replica.
3. Check operations per second against the SKU's throughput **by load testing**; for large caches, use a clustered SKU and spread keys across shards.

```text
Example: 100M session keys × (40 B key + 200 B value + 80 B overhead)
       = 100M × 320 B = 32 GB → + 25% ≈ 40 GB → with a replica ≈ 80 GB
```

### App Service, Container Apps and VMs: requests per instance

**Method:**
1. **Load-test** one instance to find the requests per second it handles at your target p95 latency. Don't guess this number.
2. `instances = peak RPS ÷ (RPS per instance × target utilisation of ~0.6–0.7)`.
3. Add **N+1** (or more) so losing one instance, or a whole availability zone, doesn't overload the rest. Zone-redundant plans spread instances across zones and have minimum instance counts (check current rules).
4. Set autoscale **minimum** to your normal peak need, not to 1, so the first minute of a spike doesn't hit a cold, tiny fleet ([Ch 3](#sd-scaling)).

```text
Example: 100,000 peak RPS, one instance handles 2,000 RPS at p95 < 100 ms
instances = 100,000 ÷ (2,000 × 0.65) ≈ 77 → round up, spread across 3 zones → ~81–90
```

## Common estimation mistakes

| Mistake | Why it hurts | Fix |
|---|---|---|
| Sizing for the **average** | The system falls over at the daily peak or the first big event | Always apply a peak factor and say which one |
| Confusing **bits and bytes** | Bandwidth off by 8× | Network in bits/s, storage in bytes; divide by 8 |
| Forgetting **replication and indexes** | Storage off by 2–5× | Add index overhead and replica copies explicitly |
| Ignoring the **read/write split** | You optimise writes in a 300:1 read system | Estimate reads and writes separately |
| **False precision** ("34,722 QPS") | Wastes time and suggests you don't know what matters | Round to one significant figure: "about 35K" |
| Forgetting **fan-out** | One write becomes 40 million writes | Ask "who receives this?" for every write |
| Forgetting **retries** | Real load during an incident is 2–3× the "real" demand | Include retry amplification in peak estimates |
| Assuming **independent failures** | Paper availability far above reality | Look for shared dependencies: DNS, identity, deployments, certificates |
| Treating **latency** as separate from capacity | Slow dependencies exhaust threads and pools | Use Little's Law: concurrency = rate × time |
| Never **sanity-checking** | 40 PB of RAM for a chat app | Compare with something you know: "Is that more than a big company's whole datacentre?" |

## The one-page cheat sheet

Print this, or copy it into your notes.

```text
LATENCY (orders of magnitude; measure your own)
  L1 ~1 ns | RAM ~100 ns | SSD random ~20-100 µs | DC round trip ~0.5 ms
  Cross-zone < ~2 ms | HDD seek ~10 ms | Same-continent regions ~10-70 ms
  Cross-continent ~80-300 ms

SIZES
  2^10 ≈ 10^3 (KB) | 2^20 ≈ 10^6 (MB) | 2^30 ≈ 10^9 (GB) | 2^40 ≈ 10^12 (TB) | 2^50 ≈ 10^15 (PB)
  1 Gbps ≈ 125 MB/s

TIME
  1 day ≈ 10^5 s | 1 month ≈ 2.5 × 10^6 s | 1 year ≈ 3 × 10^7 s
  1M/day ≈ 12/s | 1B/day ≈ 12K/s

AVAILABILITY (downtime per month)
  99.9% ≈ 44 min | 99.95% ≈ 22 min | 99.99% ≈ 4.4 min | 99.999% ≈ 26 s
  Serial: multiply | Parallel: 1 − product of failure rates (if independent!)

LITTLE'S LAW
  concurrency = arrival rate × time in system

METHOD
  DAU → actions/day → avg QPS (÷10^5) → peak (×2-3, events ×10+)
  → read/write split → storage (size × count × retention × copies)
  → bandwidth (QPS × payload) → cache (80/20) → servers (÷ RPS/instance ÷ 0.65, + N+1)
  → sanity check
```

## Mini-challenges

> **Mini-challenge 1:** PulseStream has 100M DAU. Each user sends 20 direct messages a day, each about 200 bytes, kept for 5 years. Ignoring replication, how much storage do messages need?

**Answer:** 100M × 20 = 2 × 10⁹ messages/day × 200 B = 4 × 10¹¹ B = **400 GB/day**. × 365 × 5 ≈ **730 TB**, before indexes and replicas. Write QPS: 2 × 10⁹ ÷ 10⁵ = **20,000 messages/s on average**, ~60,000/s at peak.

> **Mini-challenge 2:** A request path goes Front Door → API Management → your API → Redis → Cosmos DB. Suppose each component is 99.95% available (an illustrative number, not a real SLA). What's the best availability you can promise?

**Answer:** 0.9995⁵ ≈ **0.9975**, about **99.75%**: roughly 1.8 hours of downtime a month. Every extra hop in the critical path costs you.

> **Mini-challenge 3:** The search service handles 5,000 requests per second with an average latency of 80 ms. During an incident, latency rises to 2 seconds. How many requests are in flight before and during?

**Answer:** Before: 5,000 × 0.08 = **400**. During: 5,000 × 2 = **10,000**, a 25× jump. If each server has 200 worker threads and there are 10 servers (2,000 total), the system is saturated, and requests start queuing and timing out. Timeouts and load shedding ([Ch 8](#sd-resilience)) exist for exactly this.

> **Mini-challenge 4:** Anushka has 40 million followers. If PulseStream copied each of her posts into every follower's precomputed feed, and each insert took 0.1 ms of one worker's time, how long would one post take with 100 workers?

**Answer:** 40M × 0.1 ms = 4,000 seconds of work ÷ 100 workers = **40 seconds per post**, and she posts several times a day while other celebrities do the same. That's why celebrity posts are **pulled at read time** instead of pushed ([Case 3](#sd-case-news-feed)).

> **Mini-challenge 5:** You need a Redis cache for 50 million user profiles at ~1 KB each, and only the most active 20% need to be cached. How much memory, with one replica?

**Answer:** 50M × 20% = 10M profiles × (1 KB + ~100 B overhead) ≈ **11 GB**, + 25% headroom ≈ 14 GB, × 2 for the replica ≈ **28 GB**.

## Key takeaways

- **Orders of magnitude beat precision.** Know that memory is ~100 ns, a datacentre round trip is ~0.5 ms and crossing an ocean is ~100+ ms. The ratios drive designs.
- **1 day ≈ 10⁵ seconds.** 1 million per day ≈ 12 per second.
- **Size for the peak**, and say which peak factor you used.
- **Estimate reads and writes separately**, and always ask about **fan-out**.
- **Little's Law** (concurrency = rate × time) turns latency into capacity.
- **Each nine costs 10×**, and serial dependencies multiply.
- On Azure, translate demand into each service's capacity unit (**RU/s, throughput units, memory, instances**), and check current limits before you commit.

## Sources

- Jeff Dean, "Designs, Lessons and Advice from Building Large Distributed Systems" (LADIS 2009) and "Numbers Everyone Should Know" (talks, 2009–2010).
- Peter Norvig, "Teach Yourself Programming in Ten Years" (norvig.com): the original approximate timing table.
- Colin Scott, "Latency Numbers Every Programmer Should Know" (interactive, github.com/colin-scott): how the numbers have shifted over time.
- John D. C. Little, "A Proof for the Queuing Formula: L = λW", *Operations Research* (1961).
- Betsy Beyer et al. (eds.), *Site Reliability Engineering* (Google, O'Reilly, 2016): availability targets and error budgets.
- Alex Xu, *System Design Interview: An Insider's Guide*, volume 1, "Back-of-the-envelope estimation".
- Microsoft Learn, "Azure network round-trip latency statistics".
- Microsoft Learn, "What are availability zones?": the low-latency connection between zones.
- Microsoft Learn, "Request Units in Azure Cosmos DB" and "Partitioning and horizontal scaling in Azure Cosmos DB".
- Microsoft Learn, "Scaling with Event Hubs" and "Event Hubs quotas and limits".
- Microsoft Learn, "Azure Web PubSub service limits".
- Microsoft Learn, Azure Managed Redis documentation: choosing a SKU.
