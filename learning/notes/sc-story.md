---
title: The Scale Chronicles · Series map
track: The Scale Chronicles
date: 2026-12-15
summary: Five made-up companies and thirty chapters. Each company grows from a small first version at 10 requests a second to millions of requests a second. The stories are told through live incidents, wrong clues and two-step fixes.
---

This page is your map to The Scale Chronicles, a series that teaches system design through stories of failure. Use it to choose where to start and to find the chapter for an idea.

## Learning objectives

After reading this page, you'll be able to:

- Describe what each of the five seasons builds.
- Explain how the six chapters of a season grow in size.
- Find your way around the sections of a chapter page.
- Choose a reading path that matches your goal.

## In short

**System design** is planning how the parts of a system work together. This section gives you the whole series at a glance.

**The Scale Chronicles** teaches system design the way people really learn it: through outages (times when a system fails). There are five seasons. Each follows one made-up company. It starts as one simple app on Day 0 and grows to a very large global system. Every chapter breaks something real:

- a lost update (one change silently overwrites another);
- a cache key that never matches;
- a post by a famous person;
- a garbage-collection pause (the program stops to clean memory);
- three seconds of missing money.

Then the team fixes it twice. The quick fix stops the damage. The redesign stops it from happening again.

You do not need to read the seasons in order. Each one stands alone. Each chapter links to the reference tracks that teach the basic parts in detail.

| | |
|---|---|
| **Seasons** | 5: commerce, video, social, trading, banking |
| **Chapters** | 30, six per season, each about 8,000 words |
| **Scale** | from 100 users and 10 RPS (requests per second) up to 100M+ users and 1M–5M+ RPS |
| **Every chapter has** | 7 story sections, a step-by-step maths section, 3 mini-challenges, an 8-question quiz and an interview guide |
| **Level** | Middle to advanced. New to these words? Read [Numbers every engineer should know](#sd-numbers) first. |

> **Related tracks:** [System Design: the PulseStream story](#sd-story) teaches each basic part once, in order. The Scale Chronicles shows the same parts *failing under load*. The [Performance Engineering Interview](#perf-index) track is the set of questions that goes with it.

## Why tell it as a story?

Here you see why each idea is taught inside an incident, and the five steps every story follows.

Reference chapters teach you *what* a read replica (a read-only copy of the database) is. They rarely show the real moment. It is 19:04 on a sale day. The replica is 1.8 seconds behind. 600 people think their order failed and buy again.

Work on live systems is mostly like that. A sensible choice at one size becomes a danger at the next size.

So every chapter is built like a real incident:

1. **A choice that was right at the time.** Nobody in these stories is stupid. One app, one database and a direct call that waits were all correct at 30 orders a day.
2. **A trigger.** A creator's post, a festival, a cricket final, a meme stock (a share made popular online), salary day.
3. **A war room.** This is an emergency meeting. There are alerts, a Slack channel, a CEO who asks when it will be fixed, and a junior engineer who asks the question others skipped.
4. **A red herring** (a clue that looks right but is wrong). Real investigations lose time on answers that only look correct. You will learn to remove them with proof.
5. **Two fixes.** Phase A buys time and always leaves some cleanup work behind. Phase B removes the whole type of failure, and often creates the next chapter's problem.

The incident reviews are **blameless** (they blame no person). When one person's click causes an outage, the story always asks why the system let one click do that.

## The five seasons

This table shows the five companies, what each one builds and the trouble ahead for each.

| Season | Company (fictional) | What it builds | The disaster it's heading for |
|---|---|---|---|
| **1** | **Haat**: an online shop for limited handmade goods from Indian craft cooperatives (worker groups) | Product list, search, cart, stock locking, payments | A sale with a famous person, a Diwali sale, then a world sale with 100× normal traffic |
| **2** | **Chitra**: a video platform for creators | Video upload, converting video on many machines, HLS/DASH streaming that changes quality, CDN (cache servers near users) and origin shield, suggestions, live chat | A live league final with about 25 million viewers at the same time |
| **3** | **Sangam**: a social network for photos and text | Feeds built when posting and when reading, the friend graph, notifications, trending topics | A film star with 90 million followers posts on election night |
| **4** | **Tvara Exchange**: a market for shares and crypto | The program that matches buyers and sellers, the order list, live price broadcast, risk checks before a trade, work after a trade | A rush on a meme stock, a 24/7 (all day, every day) crypto rush, and a switch to backup where two matchers run at once |
| **5** | **Kosh**: the core banking system and a global payments ledger (money record) | Two-sided bookkeeping, isolation levels, safe repeats, multi-step payments, fraud scoring, matching records | Salary day, payments across countries, and a region switch that must lose nothing |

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

The order goes roughly from "a wrong answer costs you a refund" to "a wrong answer costs you your licence". A shop can forgive a little. A money ledger forgives nothing.

## The ladder: six chapters, six orders of magnitude

Every season grows through the same six steps. This lets you compare how different businesses react to the same pressure.

**Think of it like this:** it's like climbing five different staircases that all have six steps of a similar height.

Six orders of magnitude means the numbers grow about a million times. Every season climbs the same six steps. The numbers are similar across seasons on purpose. So you can compare how a video platform and a bank react to the same pressure.

| Chapter | Milestone | Users | Peak traffic | What usually breaks |
|---|---|---|---|---|
| **1** | Day 0: the first simple version | 100–5,000 | under 50 RPS | Shortcuts: two requests racing between check and change, slow work inside a request, a missing database rule |
| **2** | First viral wave (sudden rush) | 50K–250K | 1K–5K RPS | The single server: database CPU, the network card, late copies, cache keys, extra jobs the user waits for |
| **3** | Growing pains and the first major outage | about 1M | 25K–50K RPS | Shared pools and very busy rows: no free connections, many requests rushing at once, waiting for locks |
| **4** | Very fast growth and problems across many machines | 10M+ | 250K+ RPS | Splits: busy keys, retry storms, message order, surprises from data that updates late |
| **5** | A million hits per second | 100M+ | 1M–5M+ RPS | Regions and crowds: two leaders, everyone reconnecting at once, data lost in a switch, data moves |
| **6** | Incident review and main design plan | the whole journey | — | A chaos game day (breaking things on purpose) finds the path nobody owned |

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

> **Aha!** "Users" and "RPS" hide very different things. For Haat, 98% of requests are page views and only a very small part are checkouts. For Tvara Exchange, RPS splits into orders per second and price messages per second, which can differ by 100×. For Kosh, money records per second are a very small part of the traffic. But they are the only part that must never be wrong. Every chapter splits its traffic so you can see which part is hard.

## How every chapter works

All chapter pages share the same headings. Once you learn them, you can jump straight to what you need.

> [!TIP]
> Before you read a chapter's debugging section, write down your own three guesses. Then compare them with the real cause.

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
| **In short** | The whole chapter in plain English, a card of key numbers and what you will learn |
| **1 · The scene and the scale numbers** | Users, requests by type, read/write ratio, data size, bandwidth, speed targets, team size and an example monthly cost |
| **2 · The architecture before it breaks** | A diagram of how requests and data move, and the simple code that will soon cause trouble |
| **3 · The mistake and the war room** | The earlier choice, a second-by-second incident timeline, and the Slack and pager messages |
| **4 · Live debugging** | The real commands and outputs: `EXPLAIN ANALYZE`, `pg_stat_activity`, thread dumps, GC logs, Redis busy keys, consumer lag, CDN hit ratios. Then at least one red herring, removed with proof, and proof of the root cause. |
| **5 · The two-phase fix** | Phase A (minutes to an hour) with the cleanup it creates. Phase B (two weeks or three months) with database design, code, the new diagram and numbers from practice runs |
| **6 · Wait, why this?** | Six doubting questions in total: two are placed where decisions happen, four in a quick-fire block. Each ends with *when the other choice would be better*. |
| **7 · The cliffhanger** | A warning sign on a dashboard and business news that starts the next disaster |
| **The maths, step by step** | Every key number worked out again: Little's law, how busy things are, bandwidth, storage growth, fan-out and cost |
| **In plain English** | An everyday example, and where the example fails |
| **Edge cases and exceptions** | What the fix does not cover |
| **How to use this in an interview** | What to say, weak answers next to strong answers, and a harder follow-up question |
| **Mini-challenges and Check your understanding** | 3 puzzles and 8 questions, with answers hidden until you open them |
| **What next?** | The next chapter, links to more detail, two questions to discuss, and links to other seasons |

> **Try this yourself:** before you open section 4 of any chapter, stop. Write down your own top three guesses about the cause. Then see if the red herring would have fooled you. This habit is most of incident response.

## Meet the casts

Each season has its own team. The same kinds of roles appear every time, so you'll know who is who.

Every season has its own team, and every name has one fixed role. The roles repeat across seasons on purpose:

- a founder who adds pressure;
- a CTO who built the first version;
- a staff engineer (very senior engineer) who has seen it before;
- a junior engineer who asks "but why?";
- an on-call SRE (the person who keeps the site running) who leads the war room.

### Season 1 · Haat

| Name | Role |
|---|---|
| **Shyam Kulkarni** | CEO and co-founder; has admin access he should not have |
| **Janaki Iyer** | CTO and co-founder; wrote most of the first code at 2 a.m. |
| **Prabhu Rao** | Staff Engineer; fifteen years at a large retailer |
| **Ajay Nair** | Junior Developer; keeps asking "but why?" until people feel uncomfortable |
| **Bhavani Menon** | On-call SRE; drinks a lot of filter coffee and works with strong will |
| Supporting | Kanchana Reddy, weavers' cooperative lead · Yamini Bhat, craft creator · Yuvan Malhotra, cricketer |

### Season 2 · Chitra

| Name | Role |
|---|---|
| **Gokul Sharma** | CEO |
| **Sharada Pillai** | CTO |
| **Raghunath Subramanian** | Staff Engineer; used to work in TV broadcast engineering |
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
| **Shankar Agarwal** | CEO; used to trade on the exchange floor |
| **Sahana Sundaram** | CTO |
| **Hari Iyengar** | Staff Engineer; used to build very fast trading systems |
| **Kumud Patil** | Junior Developer |
| **Naveen Naidu** | On-call SRE |
| Supporting | Nirmala Chawla, Chief Compliance Officer (checks that rules are followed) · Bhavesh Mehta, head of a client that always offers to buy and sell |

### Season 5 · Kosh

| Name | Role |
|---|---|
| **Padma Chatterjee** | CEO |
| **Arvind Kamath** | CTO |
| **Vimala Ranganathan** | Staff Engineer; used to work on core banking |
| **Subhash Mishra** | Junior Developer |
| **Mallika Deshpande** | On-call SRE |
| Supporting | Ketan Sinha, Head of Fraud and Risk · Jaya Pandit, Head of Finance Operations |

## The master table of contents

Use these tables to open any of the thirty chapters. Each row names the problem in that chapter.

> [!NOTE]
> The problem column gives away each chapter's cause. Skip it if you want to solve the mystery yourself.

### Season 1 · Haat, flash-sale commerce

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | Two hundred pairs | A lost update and a payment call inside a transaction sell 263 pairs of 200 | [Chapter 1](#sc-s1-c1) |
| 2 | The replica remembers | A famous person's sale at about 4,000 RPS: a late database copy, a page that runs 41 queries, an image server limited by its disk | [Chapter 2](#sc-s1-c2) |
| 3 | Midnight diyas | The Diwali sale: many requests miss the cache at once, database connections run out, and one stock row is very busy | [Chapter 3](#sc-s1-c3) |
| 4 | Twenty-seven times | Black Friday scale: a busy key and a retry storm that makes the load 27 times bigger | [Chapter 4](#sc-s1-c4) |
| 5 | Two leaders, one warehouse | A world sale: two leaders share out regional stock at once | [Chapter 5](#sc-s1-c5) |
| 6 | The back door | A game day finds a forgotten path that still writes stock; the main design plan | [Chapter 6](#sc-s1-c6) |

### Season 2 · Chitra, video streaming

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | Fish curry in 4K | Video converting runs inside the web server; one 4 GB upload takes the site down | [Chapter 1](#sc-s2-c1) |
| 2 | The token that ate the cache | A different token per viewer in the cache key makes the CDN almost never find a match | [Chapter 2](#sc-s2-c2) |
| 3 | Utsav, three times over | Video jobs sent again triple the servers' work; a view counter becomes a very busy row | [Chapter 3](#sc-s2-c3) |
| 4 | The partition that went viral | One hugely popular video makes one partition (data slice) very busy | [Chapter 4](#sc-s2-c4) |
| 5 | Twenty-five million and one pause | A memory-cleaning pause in the chat server makes everyone reconnect at once during the live final | [Chapter 5](#sc-s2-c5) |
| 6 | The path nobody owned | The incident review, the game day and the main design plan | [Chapter 6](#sc-s2-c6) |

### Season 3 · Sangam, social network

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | The feed that read everything | A feed query without the right index, OFFSET paging and notifications the user waits for | [Chapter 1](#sc-s3-c1) |
| 2 | My post disappeared | A late database copy makes posts seem to vanish, so people post twice | [Chapter 2](#sc-s3-c2) |
| 3 | Five million doorbells | Sending a famous person's post to all followers uses up the shared database pool | [Chapter 3](#sc-s3-c3) |
| 4 | The block that didn't | A block list that updates late causes a user safety problem | [Chapter 4](#sc-s3-c4) |
| 5 | Ninety million | A post to 90 million followers, a rush of notifications and empty caches | [Chapter 5](#sc-s3-c5) |
| 6 | The confluence | The incident review, the game day and the main design plan | [Chapter 6](#sc-s3-c6) |

### Season 4 · Tvara Exchange, trading

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | The double fill | Two threads complete the same waiting order | [Chapter 1](#sc-s4-c1) |
| 2 | The slow reader | One slow price-feed client uses up the gateway's memory | [Chapter 2](#sc-s4-c2) |
| 3 | Stop the world | Memory-cleaning pauses during a meme-stock rush | [Chapter 3](#sc-s4-c3) |
| 4 | The hot core | One meme coin gets most of the traffic; a race between cancel and fill | [Chapter 4](#sc-s4-c4) |
| 5 | Two kings | A switch to backup leaves two matchers running at once | [Chapter 5](#sc-s4-c5) |
| 6 | The replay | The incident review, the game day and the main design plan | [Chapter 6](#sc-s4-c6) |

### Season 5 · Kosh, banking ledger

| Ch | Episode | The disaster | Read |
|---|---|---|---|
| 1 | Money from nowhere | Two updates with no transaction, and a retry with no idempotency key (a safe-repeat ID) | [Chapter 1](#sc-s5-c1) |
| 2 | The replica said yes | Balance checks on a late copy allow overdrafts (spending more than you have) | [Chapter 2](#sc-s5-c2) |
| 3 | Payday gridlock | A few very busy bank accounts block salary day | [Chapter 3](#sc-s5-c3) |
| 4 | Two wallets, one limit | Two changes at once break a shared overdraft limit, and money is paid twice | [Chapter 4](#sc-s5-c4) |
| 5 | Three seconds of money | A switch to a copy that was behind loses saved transfers | [Chapter 5](#sc-s5-c5) |
| 6 | The books close | The last chapter of the series: game day, incident review and main design plan | [Chapter 6](#sc-s5-c6) |

## Where each idea appears

Pick an idea and see every chapter that practises it.

Use this table to find every chapter that practises one idea. Then read them across seasons. You remember a pattern better when you see it in a shop, a video platform and a bank.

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

You don't have to read everything. Choose the row that matches what you want to learn.

| If you want… | Read this |
|---|---|
| **The full experience** | One season from start to end. Begin with Season 1; it is the easiest. |
| **Interview prep in a week** | Every Chapter 3 (the first big outage) and every Chapter 6 (the main design plan and the 45-minute outline) |
| **Databases and correctness** | [Haat 1](#sc-s1-c1), [Kosh 1](#sc-s5-c1), [Kosh 2](#sc-s5-c2), [Kosh 4](#sc-s5-c4), [Kosh 5](#sc-s5-c5) |
| **Real-time systems** | [Chitra 5](#sc-s2-c5), [Sangam 5](#sc-s3-c5), [Tvara 2](#sc-s4-c2), [Tvara 3](#sc-s4-c3), [Tvara 5](#sc-s4-c5) |
| **Caching and the edge** | [Haat 2](#sc-s1-c2), [Haat 3](#sc-s1-c3), [Chitra 2](#sc-s2-c2), [Sangam 5](#sc-s3-c5) |
| **Running incidents** | Section 3 and section 4 of every chapter, then [Incident command](#sre-incident-command) |

## How this track fits with the others

This series shows ideas in action. The other tracks teach the basic parts in more detail.

The Scale Chronicles teaches by showing what happens. So it does not teach every basic part again from the start. When a chapter needs one, it gives a short summary and links to the page that teaches it fully:

- **[System Design](#sd-story)** teaches each basic part once, with Azure design plans. Its case studies ([flash sale](#sd-case-flash-sale), [video](#sd-case-video), [news feed](#sd-case-news-feed), [chat](#sd-case-chat)) design the *finished* system in one go. Here you watch it being built step by step, after each painful failure.
- **[Databases in Depth](#db-story)** explains isolation, locking, indexing and copying data in detail.
- **[Messaging](#messaging-story)** covers delivery promises, the outbox and poison messages (messages that always fail).
- **[Finance Domain](#fin-story)** explains the business of trading and money ledgers used in Seasons 4 and 5.
- **[Observability and SRE](#sre-story)** turns the war rooms into daily practice: SLOs (service targets), burn-rate alerts, incident command and incident reviews.
- **[Performance Engineering Interview](#perf-index)** has 500 questions to test yourself on afterwards.
- **[The AI Chronicles](#aic-story)** is the younger sister of this series. It tells the same kind of stories about AI projects.

## Glossary: thirty words you'll meet

| Term | Meaning |
|---|---|
| **RPS / QPS** | Requests (or queries) per second. Always ask "of what kind?" |
| **p50 / p95 / p99** | Speed measures: 50%, 95% or 99% of requests finish within this time |
| **Little's law** | Requests in the system = arrival rate × time in the system. Use it to size every pool. |
| **Utilisation** | Busy time ÷ total time. Near 100%, queues grow extremely fast. |
| **Lost update** | Two writers read the same value. The second write silently overwrites the first. |
| **Write skew** | Two transactions check the same condition, change different rows, and together break it |
| **Isolation level** | How much transactions running together can see of each other (READ COMMITTED, REPEATABLE READ, SERIALIZABLE) |
| **Idempotency key** | An ID chosen by the client, so a repeated request is safe |
| **Connection pool** | A fixed set of open database connections that request threads share |
| **Read replica** | A copy of the database for reading, usually a little behind the main one |
| **Replica lag** | How far a copy is behind the main database, in seconds or bytes |
| **Read-your-writes** | A promise that you see your own change at once, even if others do not yet |
| **Cache-aside** | The app reads the cache first. If it is missing, it reads the database and fills the cache. |
| **Cache stampede** | Many requests miss the same expired key at once and all go to the database |
| **CDN / origin shield** | Cache servers near users, plus one middle cache that protects the main server |
| **Cache key** | The parts of a request the cache uses to decide if two requests are "the same" |
| **Hot key / hot partition** | One key or data slice that gets far more traffic than others |
| **Sharding** | Splitting data across many databases using a key |
| **Fan-out** | One event that becomes many writes or messages, such as a post going to a million timelines |
| **Outbox** | A table written in the same transaction as the main change, then sent on to a message broker |
| **Saga** | A business action in many local steps, with undo steps if something fails |
| **Backpressure** | A slow receiver tells a fast sender to slow down, instead of storing forever |
| **Load shedding** | Refusing less important work on purpose so important work survives |
| **Retry storm** | Retries at many layers that multiply load on a system already in trouble |
| **Split-brain** | Two servers both believe they are the leader |
| **Fencing token** | A rising number that lets storage refuse writes from an old leader |
| **RPO / RTO** | How much data you can lose, and how long you can be down, after a failure |
| **Active-active** | Several regions accept writes at the same time |
| **Game day** | A planned test that creates failures to test systems and people |
| **Blameless post-mortem** | An incident review that asks how the system allowed the failure, not who to blame |

## Before you begin

These are the three promises about numbers, product claims and blame.

The series keeps three promises:

1. **Every number is worked out.** The story numbers are made up, but they agree with each other and are realistic. The maths section in each chapter shows the steps. Real-world numbers have a source. Costs are illustrative, so check current prices before you use them.
2. **Every claim about a product is careful or has a source.** Default settings and limits change. Where a chapter depends on one, check the current docs.
3. **Nobody is the bad person.** The engineer whose release, click or setting started the outage is never the root cause. The system that allowed it is.

> **Interview tip:** in a system design interview, it works well to tell how the system grows. Say: "at this scale I'd start with X; when Y happens, I'd move to Z because…". It shows good judgement, not memorised answers. Every Chapter 6 ends with a 45-minute outline built this way.

**→ Start: [Season 1, Chapter 1 · Two hundred pairs](#sc-s1-c1)**

## Check your knowledge

**1. How is each season organised?**

<details><summary>Show answer</summary>

Each season follows one made-up company through six chapters. It starts as a simple first version and grows to a very large global system.

</details>

**2. What is the difference between Phase A and Phase B?**

<details><summary>Show answer</summary>

Phase A is the quick fix that stops the damage and leaves some cleanup work. Phase B is the redesign that removes that whole type of failure.

</details>

**3. What is a red herring, and why do the stories include one?**

<details><summary>Show answer</summary>

It's a clue that looks right but is wrong. Real investigations lose time on such clues, so you learn to remove them with proof.

</details>

## Summary

- There are five seasons: commerce, video, social, trading and banking.
- Each season has six chapters, and traffic grows from under 50 to millions of requests a second.
- Every chapter is told as an incident with a war room, a false clue and two fixes.
- The seasons stand alone, so you can read them in any order.
- The incident reviews blame no person. They ask what the system allowed.

## Next steps

- [Haat · Ch 1 · Two hundred pairs](#sc-s1-c1)
- [Numbers every engineer should know](#sd-numbers)
- [The PulseStream story](#sd-story)

## Sources

- Martin Kleppmann, *Designing Data-Intensive Applications* (O'Reilly): replication, partitioning, transactions and consistency. https://dataintensive.net/
- Gene Kim, Kevin Behr and George Spafford, *The Phoenix Project* (IT Revolution): the storytelling style. https://itrevolution.com/product/the-phoenix-project/
- Google, *Site Reliability Engineering*: blameless post-mortem culture. https://sre.google/sre-book/postmortem-culture/
- Google, *Site Reliability Engineering*: handling overload and cascading failures. https://sre.google/sre-book/handling-overload/
- Each chapter lists its own sources, checked for that chapter's claims.
