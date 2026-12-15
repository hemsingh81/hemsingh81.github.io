---
title: The Scale Chronicles · Series map
track: The Scale Chronicles
date: 2026-12-15
summary: Five fictional companies, thirty chapters, one ladder from a 10-request-per-second MVP to millions of requests per second, told as war rooms, red herrings and two-phase fixes.
---

## In short

**The Scale Chronicles** is system design taught the way you actually learn it: through outages. Each of the five seasons follows one fictional company from a scrappy Day-0 monolith to global hyperscale. Every chapter breaks something real:

- a lost update;
- a cache key that never hits;
- a celebrity post;
- a garbage-collection pause;
- three seconds of missing money.

Then it fixes it twice. The quick fix stops the bleeding, and the redesign stops it ever happening again.

You don't need to read the seasons in order. Each one is self-contained, and each chapter links back to the reference tracks that teach the building blocks in depth.

| | |
|---|---|
| **Seasons** | 5: commerce, video, social, trading, banking |
| **Chapters** | 30, six per season, each about 8,000 words |
| **Scale** | 100 users and 10 RPS up to 100M+ users and 1M–5M+ RPS |
| **Every chapter has** | 7 story sections, a step-by-step maths section, 3 mini-challenges, an 8-question quiz and an interview guide |
| **Level** | Intermediate to advanced. New to the vocabulary? Read [Numbers every engineer should know](#sd-numbers) first. |

> **Related tracks:** [System Design: the PulseStream story](#sd-story) teaches each building block once, in order. The Scale Chronicles shows the same blocks *failing under pressure*. The [Performance Engineering Interview](#perf-index) track is the question bank that pairs with it.

## Why tell it as a story?

Reference chapters teach you *what* a read replica is. They rarely teach the moment, at 19:04 on a sale day, when the replica is 1.8 seconds behind and 600 people decide their order failed and buy again.

Production engineering is mostly that: a reasonable decision made at one scale that turns into a hazard at the next.

So every chapter is built like a real incident:

1. **A decision that was right at the time.** Nobody in these stories is stupid. The monolith, the single database and the synchronous call were all correct at 30 orders a day.
2. **A trigger.** A creator's post, a festival, a cricket final, a meme stock, salary day.
3. **A war room.** Alerts, a Slack channel, a CEO who wants an ETA, and a junior engineer who asks the question everyone else skipped.
4. **A red herring.** Real investigations waste time on plausible wrong answers. You'll learn to rule them out with evidence.
5. **Two fixes.** Phase A buys time and always creates a debt. Phase B removes the whole class of failure, and usually creates the next chapter's problem.

The post-mortems are **blameless**. When someone's click triggers an outage, the story always asks why the system let one click do that.

## The five seasons

| Season | Company (fictional) | What it builds | The disaster it's heading for |
|---|---|---|---|
| **1** | **Haat**: a marketplace for limited-run handmade goods from Indian craft cooperatives | Catalog, search, cart, inventory locking, payments | A celebrity drop, a Diwali sale, then a global mega-sale at 100× normal traffic |
| **2** | **Chitra**: a creator video platform | Upload ingestion, distributed transcoding, HLS/DASH adaptive bitrate, CDN and origin shield, recommendations, live chat | A live-streamed league final with about 25 million concurrent viewers |
| **3** | **Sangam**: a photo-and-text social network | Feeds with fan-out on write and on read, the social graph, notifications, trending | A 90-million-follower film star posts on election night |
| **4** | **Tvara Exchange**: a stock and crypto venue | Matching engine, limit order book, market-data broadcast, pre-trade risk, post-trade | A meme-stock frenzy, a 24/7 crypto rush and a failover with two live matchers |
| **5** | **Kosh**: core banking and a global payments ledger | Double-entry ledger, isolation levels, idempotency, sagas, fraud scoring, reconciliation | Salary day, cross-border sagas and a regional failover that must lose nothing |

```mermaid
flowchart LR
  S1["Season 1 · Haat<br/>flash-sale commerce"] --> S2["Season 2 · Chitra<br/>video streaming"]
  S2 --> S3["Season 3 · Sangam<br/>social network"]
  S3 --> S4["Season 4 · Tvara Exchange<br/>trading venue"]
  S4 --> S5["Season 5 · Kosh<br/>banking ledger"]
  S1 -.- C["Same six-step ladder<br/>in every season"]
  S3 -.- C
  S5 -.- C
```

The order runs roughly from "a wrong answer costs you a refund" to "a wrong answer costs you a licence". Commerce forgives a little. A ledger forgives nothing.

## The ladder: six chapters, six orders of magnitude

Every season climbs the same six rungs. The numbers are deliberately similar across seasons, so you can compare how a video platform and a bank respond to the same pressure.

| Chapter | Milestone | Users | Peak traffic | What usually breaks |
|---|---|---|---|---|
| **1** | Day 0: the scrappy MVP | 100–5,000 | under 50 RPS | Shortcuts: a check-then-act race, work inside a request, a missing constraint |
| **2** | First viral wave | 50K–250K | 1K–5K RPS | The single box: database CPU, the NIC, replica lag, cache keys, synchronous side jobs |
| **3** | Growing pains and the first major outage | about 1M | 25K–50K RPS | Shared pools and hot rows: connection exhaustion, stampedes, lock contention |
| **4** | Hyper-growth and distributed chaos | 10M+ | 250K+ RPS | Partitions: hot keys, retry storms, ordering, eventual-consistency surprises |
| **5** | A million hits per second | 100M+ | 1M–5M+ RPS | Regions and herds: split-brain, reconnect storms, failover data loss, migrations |
| **6** | Post-mortem and master blueprint | the whole journey | — | A chaos game day finds the path nobody owned |

```mermaid
timeline
  title One season, six rungs
  Chapter 1 : Day 0 MVP : under 50 RPS
  Chapter 2 : First viral wave : 1K to 5K RPS
  Chapter 3 : First major outage : 25K to 50K RPS
  Chapter 4 : Distributed chaos : 250K RPS and up
  Chapter 5 : Hyperscale : 1M to 5M RPS
  Chapter 6 : Post-mortem : the master blueprint
```

> **Aha!** "Users" and "RPS" hide very different shapes. For Haat, 98% of requests are page views and only a sliver are checkouts. For Tvara Exchange, RPS splits into orders per second and market-data messages per second, which can differ by 100×. For Kosh, money journals per second are a tiny fraction of the traffic, yet they're the only part that must never be wrong. Every chapter splits its traffic so you can see which part is hard.

## How every chapter works

Every chapter page uses the same headings, so you always know where to look.

```mermaid
flowchart TB
  A["1 · Scene and scale numbers"] --> B["2 · Architecture before it breaks"]
  B --> C["3 · Mistake and war room"]
  C --> D["4 · Live debugging<br/>with a red herring"]
  D --> E["5 · Two-phase fix<br/>Phase A, then Phase B"]
  E --> F["6 · Wait, why this?<br/>rapid-fire questions"]
  F --> G["7 · Cliffhanger"]
  G --> H["Learning extras<br/>maths, analogy, edge cases,<br/>interview guide, challenges, quiz"]
```

| Section | What you get |
|---|---|
| **In short** | The whole chapter in plain English, a scale card and what you'll learn |
| **1 · The scene and the scale numbers** | Users, RPS by type, read/write ratio, data size, bandwidth, latency targets, team size and an illustrative monthly cost |
| **2 · The architecture before it breaks** | A diagram of the exact request and data flow, and the naive code that's about to hurt |
| **3 · The mistake and the war room** | The earlier decision, a second-by-second incident timeline, and the Slack and pager transcript |
| **4 · Live debugging** | The real commands and outputs: `EXPLAIN ANALYZE`, `pg_stat_activity`, thread dumps, GC logs, Redis hot keys, consumer lag, CDN hit ratios. Then at least one red herring, ruled out with evidence, and the root-cause proof. |
| **5 · The two-phase fix** | Phase A (minutes to an hour) with the debt it creates; Phase B (a sprint or a quarter) with schemas, code, the new diagram and rehearsal numbers |
| **6 · Wait, why this?** | Six sceptical questions in total: two embedded where decisions happen, four in a rapid-fire block. Each ends with *when the alternative would win*. |
| **7 · The cliffhanger** | A warning sign on a dashboard and the business news that sets up the next disaster |
| **The maths, step by step** | Every key number re-derived: Little's law, utilisation, bandwidth, storage growth, fan-out and cost |
| **In plain English** | An everyday analogy, and where it breaks |
| **Edge cases and exceptions** | What the fix doesn't cover |
| **How to use this in an interview** | What to say, red flags against strong answers, and a bar-raiser follow-up |
| **Mini-challenges and Check your understanding** | 3 puzzles and 8 questions, answers hidden until you open them |
| **What next?** | The next chapter, deep-dive links, two challenges to argue about, and jumps to the other seasons |

> **Try this yourself:** before you open section 4 of any chapter, stop and write down your own top three hypotheses. Then see whether you'd have fallen for the red herring. That habit is most of incident response.

## Meet the casts

Every season has its own team, and every name has one fixed role. The roles rhyme across seasons on purpose:

- a founder who adds pressure;
- a CTO who built the first version;
- a staff engineer who has seen it before;
- a junior engineer who asks "but why?";
- an on-call SRE who runs the room.

### Season 1 · Haat

| Name | Role |
|---|---|
| **Shyam Kulkarni** | CEO and co-founder; has admin access he shouldn't |
| **Janaki Iyer** | CTO and co-founder; wrote most of the first code at 2 a.m. |
| **Prabhu Rao** | Staff Engineer; fifteen years at a large retailer |
| **Ajay Nair** | Junior Developer; asks "but why?" until it's uncomfortable |
| **Bhavani Menon** | On-call SRE; runs on filter coffee and spite |
| Supporting | Kanchana Reddy, weavers' cooperative lead · Yamini Bhat, craft creator · Yuvan Malhotra, cricketer |

### Season 2 · Chitra

| Name | Role |
|---|---|
| **Gokul Sharma** | CEO |
| **Sharada Pillai** | CTO |
| **Raghunath Subramanian** | Staff Engineer; ex-broadcast engineering |
| **Pavitra Joshi** | Junior Developer |
| **Murali Gowda** | On-call SRE |
| Supporting | Vasanth Hegde, cooking creator · Damini Kapoor, Head of Live Events and Partnerships |

### Season 3 · Sangam

| Name | Role |
|---|---|
| **Kalyani Verma** | CEO |
| **Ramesh Bose** | CTO |
| **Lalita Krishnan** | Staff Engineer |
| **Kishore Das** | Junior Developer |
| **Keerthi Shetty** | On-call SRE |
| Supporting | Sharan Ahuja, film star with 90M followers · Gauravi Saxena, Head of Trust and Safety |

### Season 4 · Tvara Exchange

| Name | Role |
|---|---|
| **Shankar Agarwal** | CEO; ex-floor trader |
| **Sahana Sundaram** | CTO |
| **Hari Iyengar** | Staff Engineer; ex-low-latency trading systems |
| **Kumud Patil** | Junior Developer |
| **Naveen Naidu** | On-call SRE |
| Supporting | Nirmala Chawla, Chief Compliance Officer · Bhavesh Mehta, head of a market-making client |

### Season 5 · Kosh

| Name | Role |
|---|---|
| **Padma Chatterjee** | CEO |
| **Arvind Kamath** | CTO |
| **Vimala Ranganathan** | Staff Engineer; ex-core-banking |
| **Subhash Mishra** | Junior Developer |
| **Mallika Deshpande** | On-call SRE |
| Supporting | Ketan Sinha, Head of Fraud and Risk · Jaya Pandit, Head of Finance Operations |

## The master table of contents

### Season 1 · Haat, flash-sale commerce

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | Two hundred pairs | A lost update and a payment call inside a transaction sell 263 pairs of 200 | [Chapter 1](#sc-s1-c1) |
| 2 | The replica remembers | A celebrity drop at about 4,000 RPS: replica lag, a page that runs 41 queries, a disk-bound image server | [Chapter 2](#sc-s1-c2) |
| 3 | Midnight diyas | The Diwali sale: a cache stampede, pool exhaustion and a hot inventory row | [Chapter 3](#sc-s1-c3) |
| 4 | Twenty-seven times | Black Friday scale: a hot key and a retry storm that multiplies load 27 times | [Chapter 4](#sc-s1-c4) |
| 5 | Two leaders, one warehouse | A global mega-sale: split-brain in regional stock allocation | [Chapter 5](#sc-s1-c5) |
| 6 | The back door | A game day finds a forgotten path that still writes stock; the master blueprint | [Chapter 6](#sc-s1-c6) |

### Season 2 · Chitra, video streaming

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | Fish curry in 4K | Transcoding inside the web worker; one 4 GB upload takes the site down | [Chapter 1](#sc-s2-c1) |
| 2 | The token that ate the cache | Per-viewer tokens in the cache key collapse the CDN hit ratio | [Chapter 2](#sc-s2-c2) |
| 3 | Utsav, three times over | Redelivered transcode jobs triple the fleet's load; a view counter becomes a hot row | [Chapter 3](#sc-s2-c3) |
| 4 | The partition that went viral | One mega-viral video makes one partition hot | [Chapter 4](#sc-s2-c4) |
| 5 | Twenty-five million and one pause | A GC pause in the chat gateway triggers a reconnect storm during the live final | [Chapter 5](#sc-s2-c5) |
| 6 | The path nobody owned | The post-mortem, the game day and the master blueprint | [Chapter 6](#sc-s2-c6) |

### Season 3 · Sangam, social network

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | The feed that read everything | A feed query without the right index, OFFSET pagination and synchronous notifications | [Chapter 1](#sc-s3-c1) |
| 2 | My post disappeared | Replica lag makes posts vanish, so people post twice | [Chapter 2](#sc-s3-c2) |
| 3 | Five million doorbells | A celebrity fan-out exhausts the shared database pool | [Chapter 3](#sc-s3-c3) |
| 4 | The block that didn't | An eventually consistent block list meets trust and safety | [Chapter 4](#sc-s3-c4) |
| 5 | Ninety million | A 90-million-follower post, a notification herd and cold caches | [Chapter 5](#sc-s3-c5) |
| 6 | The confluence | The post-mortem, the game day and the master blueprint | [Chapter 6](#sc-s3-c6) |

### Season 4 · Tvara Exchange, trading

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | The double fill | Two threads fill the same resting order | [Chapter 1](#sc-s4-c1) |
| 2 | The slow reader | One slow market-data client exhausts the gateway's memory | [Chapter 2](#sc-s4-c2) |
| 3 | Stop the world | GC pauses during a meme-stock frenzy | [Chapter 3](#sc-s4-c3) |
| 4 | The hot core | One meme coin carries most of the flow; the cancel-versus-fill race | [Chapter 4](#sc-s4-c4) |
| 5 | Two kings | Failover split-brain: two matchers live at once | [Chapter 5](#sc-s4-c5) |
| 6 | The replay | The post-mortem, the game day and the master blueprint | [Chapter 6](#sc-s4-c6) |

### Season 5 · Kosh, banking ledger

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | Money from nowhere | Two updates with no transaction, and a retry with no idempotency key | [Chapter 1](#sc-s5-c1) |
| 2 | The replica said yes | Balance checks on a lagging replica allow overdrafts | [Chapter 2](#sc-s5-c2) |
| 3 | Payday gridlock | Hot house accounts lock up salary day | [Chapter 3](#sc-s5-c3) |
| 4 | Two wallets, one limit | Write skew on a shared overdraft limit, and a double payout | [Chapter 4](#sc-s5-c4) |
| 5 | Three seconds of money | An asynchronous failover loses committed transfers | [Chapter 5](#sc-s5-c5) |
| 6 | The books close | The series finale: game day, post-mortem and master blueprint | [Chapter 6](#sc-s5-c6) |

## Where each idea appears

Use this map to find every chapter that exercises one idea, then read them across seasons. Seeing the same pattern in a shop, a video platform and a bank is how it sticks.

| Idea | Where it bites |
|---|---|
| Race conditions and lost updates | [Haat 1](#sc-s1-c1), [Tvara 1](#sc-s4-c1), [Kosh 1](#sc-s5-c1) |
| Replica lag and read-your-writes | [Haat 2](#sc-s1-c2), [Sangam 2](#sc-s3-c2), [Kosh 2](#sc-s5-c2) |
| CDN and cache keys | [Haat 2](#sc-s1-c2), [Chitra 2](#sc-s2-c2) |
| Cache stampede | [Haat 3](#sc-s1-c3), [Sangam 5](#sc-s3-c5) |
| Connection-pool exhaustion | [Haat 3](#sc-s1-c3), [Sangam 3](#sc-s3-c3), [Kosh 3](#sc-s5-c3) |
| Hot rows and hot keys | [Haat 3](#sc-s1-c3), [Haat 4](#sc-s1-c4), [Chitra 3](#sc-s2-c3), [Tvara 4](#sc-s4-c4), [Kosh 3](#sc-s5-c3) |
| Queues, visibility timeouts and poison messages | [Chitra 1](#sc-s2-c1), [Chitra 3](#sc-s2-c3) |
| Partitioning and sharding | [Haat 4](#sc-s1-c4), [Chitra 4](#sc-s2-c4), [Sangam 4](#sc-s3-c4), [Tvara 4](#sc-s4-c4) |
| Retry storms and backoff | [Haat 4](#sc-s1-c4), [Chitra 5](#sc-s2-c5) |
| Fan-out on write versus read | [Sangam 2](#sc-s3-c2), [Sangam 3](#sc-s3-c3), [Sangam 5](#sc-s3-c5) |
| Slow consumers and backpressure | [Tvara 2](#sc-s4-c2), [Chitra 5](#sc-s2-c5) |
| Garbage-collection pauses | [Tvara 3](#sc-s4-c3), [Chitra 5](#sc-s2-c5) |
| Strong versus eventual consistency | [Haat 4](#sc-s1-c4), [Sangam 4](#sc-s3-c4), [Kosh 4](#sc-s5-c4) |
| Isolation levels and write skew | [Haat 1](#sc-s1-c1), [Kosh 4](#sc-s5-c4) |
| Idempotency | [Haat 1](#sc-s1-c1), [Kosh 1](#sc-s5-c1), [Kosh 4](#sc-s5-c4) |
| Sagas and the outbox | [Haat 4](#sc-s1-c4), [Kosh 4](#sc-s5-c4) |
| Split-brain and fencing | [Haat 5](#sc-s1-c5), [Tvara 5](#sc-s4-c5) |
| Multi-region and RPO 0 | [Haat 5](#sc-s1-c5), [Sangam 5](#sc-s3-c5), [Kosh 5](#sc-s5-c5) |
| Zero-downtime migrations | [Haat 5](#sc-s1-c5), [Chitra 5](#sc-s2-c5), [Sangam 5](#sc-s3-c5), [Kosh 5](#sc-s5-c5) |
| Game days and chaos engineering | every Chapter 6 |

```mermaid
mindmap
  root((Scale Chronicles))
    Correctness
      Lost updates
      Write skew
      Idempotency
      Fencing tokens
    Capacity
      Little's law
      Connection pools
      Hot keys
      Fan-out
    Resilience
      Retry budgets
      Load shedding
      Backpressure
      Game days
    Geography
      CDN and edge
      Multi-region
      RPO and RTO
      Migrations
```

## Reading paths

| If you want… | Read this |
|---|---|
| **The full experience** | One season end to end. Start with Season 1; it's the gentlest. |
| **Interview prep in a week** | Every Chapter 3 (the first big outage) and every Chapter 6 (the blueprint and the 45-minute outline) |
| **Databases and correctness** | [Haat 1](#sc-s1-c1), [Kosh 1](#sc-s5-c1), [Kosh 2](#sc-s5-c2), [Kosh 4](#sc-s5-c4), [Kosh 5](#sc-s5-c5) |
| **Real-time systems** | [Chitra 5](#sc-s2-c5), [Sangam 5](#sc-s3-c5), [Tvara 2](#sc-s4-c2), [Tvara 3](#sc-s4-c3), [Tvara 5](#sc-s4-c5) |
| **Caching and the edge** | [Haat 2](#sc-s1-c2), [Haat 3](#sc-s1-c3), [Chitra 2](#sc-s2-c2), [Sangam 5](#sc-s3-c5) |
| **Running incidents** | Section 3 and section 4 of every chapter, then [Incident command](#sre-incident-command) |

## How this track fits with the others

The Scale Chronicles teaches by consequence, so it doesn't re-teach every building block from scratch. When a chapter needs a building block, it gives a short recap and links to the page that teaches it properly:

- **[System Design](#sd-story)** teaches each building block once, with Azure blueprints. Its case studies ([flash sale](#sd-case-flash-sale), [video](#sd-case-video), [news feed](#sd-case-news-feed), [chat](#sd-case-chat)) design the *finished* system in one sitting. Here you watch it being earned, one scar at a time.
- **[Databases in Depth](#db-story)** goes deep on isolation, locking, indexing and replication.
- **[Messaging](#messaging-story)** covers delivery guarantees, the outbox and poison messages.
- **[Finance Domain](#fin-story)** explains the business of trading and ledgers that Seasons 4 and 5 run on.
- **[Observability and SRE](#sre-story)** turns the war rooms into practice: SLOs, burn-rate alerts, incident command and post-mortems.
- **[Performance Engineering Interview](#perf-index)** has 500 questions to test yourself on afterwards.

## Glossary: thirty words you'll meet

| Term | Meaning |
|---|---|
| **RPS / QPS** | Requests (or queries) per second. Always ask "of what kind?" |
| **p50 / p95 / p99** | Latency percentiles: the time under which 50%, 95% or 99% of requests finish |
| **Little's law** | Requests in the system = arrival rate × time in the system. It sizes every pool. |
| **Utilisation** | Busy time ÷ total time. Queues explode as it nears 100%. |
| **Lost update** | Two writers read the same value, and the second write silently overwrites the first |
| **Write skew** | Two transactions each read a shared condition, write different rows and together break it |
| **Isolation level** | How much concurrent transactions can see of each other (READ COMMITTED, REPEATABLE READ, SERIALIZABLE) |
| **Idempotency key** | A client-chosen ID that makes a retried request safe to process again |
| **Connection pool** | A fixed set of open database connections shared by request threads |
| **Read replica** | A copy of the database that serves reads, usually a little behind the primary |
| **Replica lag** | How far behind the primary a replica is, in seconds or bytes |
| **Read-your-writes** | A guarantee that you see your own change immediately, even if others don't yet |
| **Cache-aside** | The application reads the cache first and fills it from the database on a miss |
| **Cache stampede** | Many requests miss the same expired key at once and all hit the database |
| **CDN / origin shield** | Edge caches near users, plus one mid-tier cache that protects the origin |
| **Cache key** | The parts of a request the cache uses to decide whether two requests are "the same" |
| **Hot key / hot partition** | One key or partition receiving a disproportionate share of traffic |
| **Sharding** | Splitting data across many databases by a key |
| **Fan-out** | One event turning into many writes or messages, such as a post going into a million timelines |
| **Outbox** | A table written in the same transaction as the business change, then relayed to a broker |
| **Saga** | A multi-step business transaction made of local steps plus compensations |
| **Backpressure** | A slow consumer telling a fast producer to slow down, instead of buffering forever |
| **Load shedding** | Rejecting low-priority work on purpose so high-priority work survives |
| **Retry storm** | Layers of retries multiplying load on a system that is already struggling |
| **Split-brain** | Two nodes both believing they are the leader |
| **Fencing token** | An increasing number that lets storage reject writes from a deposed leader |
| **RPO / RTO** | How much data you can lose, and how long you can be down, after a failure |
| **Active-active** | Several regions serving writes at the same time |
| **Game day** | A planned exercise that injects failure to test systems and people |
| **Blameless post-mortem** | An incident review that asks how the system allowed the failure, not who to blame |

## Before you begin

Three promises the series keeps:

1. **Every number is derived.** Scenario numbers are invented but consistent and physically plausible, and the maths section in each chapter shows the working. Real-world figures come with a source. Costs are illustrative, so check current pricing before you use them.
2. **Every product claim is hedged or sourced.** Defaults and limits change. Where a chapter relies on one, check the current docs.
3. **Nobody is the villain.** The engineer whose deploy, click or config triggered the outage is never the root cause. The system that allowed it is.

> **Interview tip:** in a system design interview, telling the evolution story wins: "at this scale I'd start with X; when Y happens, I'd move to Z because…". It shows judgement, not memorisation. Every Chapter 6 ends with a 45-minute outline built on exactly that structure.

**→ Start: [Season 1, Chapter 1 · Two hundred pairs](#sc-s1-c1)**

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly): replication, partitioning, transactions and consistency. https://dataintensive.net/
- Gene Kim, Kevin Behr and George Spafford, *The Phoenix Project* (IT Revolution): the storytelling style. https://itrevolution.com/product/the-phoenix-project/
- Google, *Site Reliability Engineering*: blameless post-mortem culture. https://sre.google/sre-book/postmortem-culture/
- Google, *Site Reliability Engineering*: handling overload and cascading failures. https://sre.google/sre-book/handling-overload/
- Each chapter lists its own sources, checked for that chapter's claims.
