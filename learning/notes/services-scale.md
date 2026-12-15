---
title: Chapter 11 · Scale, reliability and cost
track: Services
date: 2026-12-01
summary: On cricket-final night SwiftBite's traffic jumps fifteenfold and then a region goes down, so the team learns capacity maths, caching, load levelling, multi-region design, SLOs, load and chaos testing, graceful degradation and FinOps.
---

## In short

Microservices don't scale on their own. They give you **pieces you can scale separately**, and then you still have to do the maths, cache the right things, protect your databases, plan for a whole region going dark, and keep the bill under control. In this final chapter SwiftBite reaches 10 million users and survives its biggest night: 15 times normal traffic, then a regional outage. You'll leave with napkin capacity maths, a caching strategy, a two-region Azure design, SLOs with error budgets, load and chaos testing in CI, a degradation plan and **cost per order** as the number the whole company watches.

> **Related tracks:** [Observability and SRE: Ch 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos); [Azure Infrastructure: Ch 8 · Cloud economics and cost optimisation architecture](#az-cost); [Kubernetes and AKS: Ch 9 · Autoscaling pods, nodes and events](#k8s-autoscaling).

## The crisis

### 18:30: "It's just a cricket match"

It's the final of the Lakeview Premier League: the **Lakeview Lions** against the **Harbour City Hawks**. Half the city is watching. Marketing has a plan: "Order during the innings break and get free delivery." Nobody tells engineering until 17:45.

At 17:45 the email lands in Sanjana's inbox with the subject line "Small promo tonight". She reads it twice, then opens the capacity dashboard and finds what every SRE dreads before a big night: nothing. No forecast, no load test, no plan, just a calm green screen and three hours until the first ball. She walks over to the marketing desk.

> **Sanjana:** "How much extra traffic are we expecting?"
>
> **Marketing lead:** "Hard to say. Maybe double?"
>
> **Sanjana:** "Maybe double. Okay."

SwiftBite now has **10 million registered users**. The architecture is unrecognisable from Chapter 1: separate services, events on Service Bus, a gateway, Container Apps, private networking. Everyone feels confident. Too confident.

### 20:42: the innings break

The first innings ends. In 90 seconds, order attempts go from 60 per second to **900 per second**. That's not double. That's **fifteen times**.

- **20:43.** Catalog is fine. Menus are cached. Sanjana exhales.
- **20:44.** Ordering's Container App scales from 6 replicas to 40 in about two minutes. Good. Except...
- **20:45.** ...40 replicas × a connection pool of 100 = up to **4,000 connections** to the Ordering database. The Azure SQL tier allows far fewer concurrent workers. Requests start queueing *inside the database*. Checkout latency goes from 400 ms to 9 seconds.
- **20:46.** The mobile app times out after 10 seconds and retries. Each retry is a brand-new checkout. (Thankfully, Chapter 5's idempotency keys stop double charges. But the extra load is real.)
- **20:48.** Delivery's dispatch consumer falls behind: 18,000 orders waiting to be assigned to riders. Riders are standing outside restaurants, staring at empty screens.
- **20:51.** Somebody flushes the Redis cache "to fix stale promo prices". Every menu request now hits Cosmos DB at once. Catalog starts returning 429s.
- **21:05.** The innings break ends. Traffic drops. The team breathes.

### 21:20: then the region goes down

At 21:20, the Azure region hosting SwiftBite's production environment has a networking incident. It isn't SwiftBite's fault, and it isn't Azure's fault that SwiftBite has **no second region**. Everything sits in one place.

- **21:20 to 22:07.** SwiftBite is completely down for **47 minutes**. Orders in progress are stuck. Riders don't know where to go. Restaurants are cooking food nobody can track.

The next morning, Maya stands in front of the whole engineering team.

> **Maya:** "We spent two years building microservices so we could scale. Last night we scaled the wrong thing, overloaded the right thing, flushed our own cache, and then lost the only region we had. Nobody did anything stupid. We just never did the maths, and we never practised failing."

Lakshmi Iyer writes three questions on the board:

1. **How much load can we actually take, and where does it break first?**
2. **What happens when a whole region disappears?**
3. **How do we know we're good enough, and what does it cost us?**

This chapter answers all three.

## The concept in plain English

### Four words everyone mixes up

| Word | Plain English | Question it answers | SwiftBite example |
|---|---|---|---|
| **Scalability** | Handle more load by adding resources | "Can we take 15x traffic?" | Ordering goes from 6 to 40 replicas |
| **Elasticity** | Add *and remove* resources automatically as load changes | "Do we shrink back after the match?" | Back to 6 replicas by 23:00, so we don't pay for 40 all night |
| **Availability** | The share of time the system works for users | "Is checkout up right now?" | 99.9% of checkout attempts succeed this month |
| **Reliability** | The system does the right thing, consistently, over time | "Does it keep working correctly?" | Orders don't get lost, duplicated or stuck |
| **Resilience** | Absorbing failures and recovering quickly | "When something breaks, do we bend or snap?" | When Notifications is down, checkout still works (Chapter 6) |
| **Durability** | Data isn't lost once it's committed | "Is Ananya's paid order still there after a crash?" | Order is in SQL with a geo-replica |

> **Aha!** Cricket night was a **scalability** failure (the database couldn't keep up) followed by an **availability** failure (one region). Resilience patterns from Chapters 5 and 6 actually worked: no double charges, no lost orders. That's why it was bad, not catastrophic.

**The everyday analogy:** think of a wedding caterer. *Scalability* is feeding 600 guests instead of 60. *Elasticity* is sending the extra cooks home when the dancing starts, so you don't pay them until dawn. *Availability* is the buffet being open; *reliability* is every plate holding the right dish; *resilience* is serving cold starters when an oven dies. Where the analogy breaks: a caterer knows the guest count a week ahead. SwiftBite learned its guest count at 20:42.

> **Boundary check:** these words aren't a ladder where one implies the next. A system can be available and unreliable (always up, occasionally charging twice), or durable and unavailable (every order safe in SQL, nobody able to place a new one). Name the property you mean.

### Capacity planning on a napkin

You don't need a PhD to plan capacity. You need a napkin and honest numbers. Here's SwiftBite's napkin after the incident.

**Step 1: from users to orders.**
- 10 million registered users. About 1.5 million use the app on a normal day.
- About **600,000 orders** on a normal day.
- Dinner peak: about 35% of orders land between 19:00 and 21:00. That's 210,000 orders in 7,200 seconds ≈ **29 orders per second**.
- The busiest minute is about twice the peak average: **≈ 60 orders per second**. That's the "normal peak".

**Step 2: from orders to requests.**
- Each order comes with browsing: search, menus, cart updates, then order tracking. Roughly **50 API requests per order**.
- Normal peak at the edge: 60 × 50 ≈ **3,000 requests per second**.

**Step 3: the special event.**
- Cricket final, innings break: **15 × normal peak** ≈ 900 orders/second and ≈ 45,000 requests/second, for about 20 minutes.

**Step 4: the riders.**
- About 80,000 riders online at peak, each sending a GPS ping every 5 seconds: 80,000 ÷ 5 = **16,000 location events per second** into Event Hubs. That number decides how many partitions Delivery needs (check the current per-partition throughput limits).

> **Try this yourself:** do the same napkin for your system. Daily active users → transactions per day → peak-hour share → busiest minute → requests per transaction. Most teams have never written these five numbers down. Writing them down is half of capacity planning.

**The everyday analogy:** a station manager before a festival weekend doesn't count every passenger. She asks how many people usually travel, what share leave on Friday evening, and how many fit in a coach. Then she adds coaches **before** Friday, not during it. The napkin is the same three questions: how many people, how much work each causes, and how bunched up they arrive.

> **Boundary check:** napkin maths gives you the right order of magnitude, not the right number. It answers "6 replicas or 60?", never "38 or 41?".

### Little's Law: the most useful equation you'll ever learn

**Little's Law** says:

> **L = λ × W**
> Things in the system = arrival rate × time each thing spends in the system.

Picture a coffee shop. If 2 customers arrive per minute and each spends 5 minutes inside, there are on average 2 × 5 = **10 customers** in the shop. Want fewer people inside? Serve them faster (lower W) or turn some away (lower λ).

Now SwiftBite:
- Arrival rate at the innings break: λ = 900 checkouts per second.
- Time per checkout on the server: W = 1.5 seconds (it calls Payments, writes the order, publishes an event).
- Checkouts in flight at once: L = 900 × 1.5 = **1,350**.

If one Ordering replica comfortably handles about 100 concurrent requests, you need **at least 14 replicas** for checkout alone, plus headroom. Easy.

But here's what the napkin also shows: **each in-flight checkout holds a database connection for part of that time.** 40 replicas with a pool of 100 means up to 4,000 possible connections. The database is the real limit. Little's Law tells you where the queue will form: **at whatever has the smallest capacity**.

> **Aha!** When latency goes up, W goes up, so L goes up, so more connections are held, so latency goes up more. That's the death spiral SwiftBite hit at 20:45. Little's Law explains why "the system was fine, then suddenly it wasn't".

Here's the spiral as a loop. Every arrow makes the next box worse:

```mermaid
flowchart TB
  arr["Innings break<br/>900 checkouts a second"] --> inflight["More checkouts in flight<br/>L = λ × W"]
  inflight --> scale["Ordering scales out<br/>6 to 40 replicas"]
  scale --> conns["Up to 4,000 database connections<br/>40 replicas × pool of 100"]
  conns --> dbq["Requests queue inside the database"]
  dbq --> slow["Checkout latency W rises<br/>400 ms to 9 seconds"]
  slow -->|"W up, so L up"| inflight
  slow -->|"app times out at 10 seconds"| retry["Retries arrive as new checkouts"]
  retry -->|"λ up, so L up"| inflight
```

Where the coffee-shop analogy breaks: a full shop turns people away at the door. Software has no visible door, so requests queue silently in thread and connection pools until timeouts fire.

> **Boundary check:** Little's Law holds for averages over a stable period. It tells you how many requests are in flight on average, not in the worst second, and it doesn't tell you which resource they're waiting for. Size with it, then prove it with a load test.

**Edge cases and exceptions:**

- **An overloaded system has no steady state.** If arrivals exceed capacity for long, L grows without limit, and the formula just tells you "more". That was 20:45. The answer isn't a bigger pool; it's queueing or shedding work.
- **Every resource has its own L.** A checkout holds a replica slot for 1.5 seconds but a database connection for, say, 0.3 seconds: 900 × 0.3 = 270 connections, which is comfortable. When the database slows and W for that connection grows to 4 seconds, the same formula says 3,600.

> **Mini-challenge:** After the fixes, checkout's server time drops from 1.5 seconds to 0.6 seconds, and marketing promises the next final will bring 1,200 checkouts per second. At 100 concurrent requests per replica, do you need more or fewer replicas than on match night?
>
> <details><summary>Answer</summary>
>
> L = 1,200 × 0.6 = **720** checkouts in flight, so at least **8 replicas** plus headroom. That's fewer than the 14 needed at 900 per second and 1.5 seconds.
>
> </details>

### Scale up vs scale out, and why stateless matters

| | Scale up (vertical) | Scale out (horizontal) |
|---|---|---|
| **What** | Bigger machine: more CPU and memory | More machines or replicas |
| **Limit** | The biggest size available | Mostly how well your app shares work |
| **Downtime** | Often a restart | Usually none |
| **Failure** | One big thing to fail | Many small things; one can fail safely |
| **Best for** | Databases, some stateful systems | Stateless web APIs and workers |

Scaling out only works if any replica can serve any request. That means **stateless services**:
- **No user session in memory.** If Ananya's cart lives in replica 3's memory, and her next request lands on replica 7, her cart is gone. Keep carts in **Redis** or the database, or carry state in the token.
- **No local files** that other replicas need. Use Blob Storage.
- **No sticky sessions** (session affinity) as a design crutch. They break even load distribution and make scale-in and failover painful.

**The everyday analogy:** a busy dhaba with one master cook can buy a bigger tandoor (scale up) until there's no bigger tandoor to buy. Hiring four more cooks (scale out) has no such ceiling, but only if every cook works from the order slips on the rail, not from memory. A cook who privately remembers "table 7 wants extra chilli" is a sticky session waiting to fail.

> **Boundary check:** scale-out helps only the tier you scale. Forty Ordering replicas still share one database, one Redis and one payment provider, so the bottleneck moves rather than disappears. Scale-up isn't obsolete either: for the Ordering database it was the quickest lever on the night.

**Edge cases and exceptions:**

- **Scale-in cuts work short.** When autoscale removes a replica, in-flight requests and background tasks on it stop. Handle the shutdown signal, drain requests, and keep jobs idempotent.
- **Hidden state hides in helpers.** An in-memory rate limiter or a local "last notified" timestamp behaves differently across 40 replicas than across 6. Move anything that must be shared into Redis or the database.

### Caching at every layer

The fastest request is the one that never reaches your service. Caching works like **layers of an onion**: each layer catches what it can, and only the misses go deeper.

```mermaid
flowchart TB
  A["Browser and mobile app cache<br/>restaurant logos, static menus"] --> B["Front Door edge cache<br/>images, public menu JSON"]
  B --> C["API Management cache<br/>popular GET responses"]
  C --> D["In-memory cache in the service<br/>hot keys, seconds"]
  D --> E["Distributed cache: Azure Managed Redis<br/>shared across replicas, minutes"]
  E --> F["Database<br/>Cosmos DB, Azure SQL"]
```

What to cache in a food-delivery app is a business question, not a technical one:

| Data | Cache it? | How long | Why |
|---|---|---|---|
| Restaurant photos, logos | Yes, at the edge | Days | Rarely change, huge volume |
| Menus | Yes | Minutes | Read constantly; a menu edit can wait 2 minutes |
| Restaurant open/closed | Carefully | Seconds | Ordering from a closed restaurant is a bad experience |
| Prices and promotions | Carefully | Short, and **validate at checkout** | Show cached prices, but compute the final price from the source of truth |
| Cart | Not a cache: it's **state** | Until checkout | Store in Redis with persistence or the database; losing it loses money |
| Order status | No, or very short | Seconds | Users expect live status |
| Rider location | No | n/a | It's a stream (Event Hubs), not a cache |
| Search results for popular queries | Yes | Short | "pizza near me" is asked thousands of times |

**A worked example.** Ten thousand menu views for Spice Route Kitchen at the innings break, with illustrative hit rates at each layer:

| Layer | Requests arriving | Hit rate (illustrative) | Passed deeper |
|---|---|---|---|
| App cache | 10,000 | 40% | 6,000 |
| Front Door edge | 6,000 | 70% | 1,800 |
| APIM cache | 1,800 | 50% | 900 |
| In-memory in Catalog | 900 | 60% | 360 |
| Redis | 360 | 95% | 18 |
| Cosmos DB | 18 | | |

No single layer is heroic, yet 10,000 views become 18 database reads.

> **Boundary check:** caching helps read-heavy, shareable data. It does little for writes, for responses that differ per user, or for values that must be exact at the moment of use, like price and stock at checkout.

**Edge cases and exceptions:**

- **Personal data in a shared layer.** If an edge or gateway cache ignores who is asking, Ananya's order history can be served to Rohit. Cache only public responses at shared layers; vary by user, or don't cache, for anything personal.
- **Lookups that always miss.** A request for a restaurant that doesn't exist misses every layer every time, and a bot can use that to hammer the database ([cache penetration](#sd-caching/h-7-failure-mode-2-cache-penetration)). Cache "not found" briefly too.

#### The cache stampede (and how to stop it)

At 20:51, someone flushed Redis. Every popular menu key expired at the same moment, and thousands of requests rushed to Cosmos DB at once to rebuild the same entries. That's a **cache stampede** (also called a thundering herd or dog-piling).

Three defences:
1. **Request coalescing:** when 1,000 requests miss the same key, only **one** goes to the database; the other 999 wait for its result.
2. **Jittered expiry:** don't give every key exactly 300 seconds. Use 270 to 330, so keys don't all expire together.
3. **Early refresh:** refresh popular keys a little *before* they expire, in the background.

> **Watch out!** "Flush the whole cache" is a production change, not a quick fix. Invalidate the specific keys that are wrong. A full flush at peak is a self-inflicted outage.

Here's request coalescing on one Catalog replica, the moment after a popular key expires:

```mermaid
sequenceDiagram
  participant R1 as First request
  participant RN as Requests 2 to 1000
  participant HC as HybridCache on one replica
  participant DB as Cosmos DB
  R1->>HC: Get the Spice Route Kitchen menu
  HC->>DB: One read to rebuild the key
  RN->>HC: Same key, same moment
  Note over RN,HC: They wait for the read already in flight
  DB-->>HC: Menu document
  HC-->>R1: Menu
  HC-->>RN: The same menu, no extra reads
```

> **Boundary check:** request coalescing works **per process**. HybridCache makes sure one replica sends one rebuild per key, but 20 replicas can still send 20 rebuilds at the same moment. That's usually fine (20 isn't 20,000), but for very expensive keys add early refresh or a short distributed lock. The deeper treatment is in [System Design: the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd).

> **Mini-challenge:** Rerun 20:51 with the new setup: 20 Catalog replicas, HybridCache with a 30-second local expiry, and Redis flushed by mistake. Roughly how many Cosmos DB reads does the Spice Route Kitchen menu key cause in the next minute?
>
> <details><summary>Answer</summary>
>
> For up to 30 seconds, almost none: each replica still serves its in-process copy. As those copies expire, each replica misses Redis once and coalesces its own callers into one read, so about **20 reads**, fewer if early replicas have already put the menu back into Redis. Without protection it was thousands.
>
> </details>

### Queue-based load levelling: the restaurant ticket rail

A busy restaurant kitchen doesn't let 200 waiters shout orders at the chef at once. Orders go on a **ticket rail**, and the chef works through them at a steady pace. The rail absorbs the rush.

That's **queue-based load levelling** (Chapter 6 built the queues; here's why they matter for scale):
- Checkout accepts the order, writes it, and puts an `OrderPlaced` message on a queue. It returns **202 Accepted** with a tracking link.
- Dispatch reads from the queue as fast as it can, and **scales out based on queue length**.
- A spike becomes a **longer queue for a few minutes**, not a crashed service.

Two related ideas:
- **Throttling and admission control:** when you truly can't keep up, say "not now" early with **429 Too Many Requests** and a `Retry-After` header, instead of accepting work you'll fail later.
- **Prioritisation:** if you must shed load, shed **browsing** before **checkout**. A slow menu costs a little. A failed payment costs a customer.

**A worked example.** If orders arrive 150 per second faster than workers can process them for one minute, the queue grows by 9,000 messages. Once workers scale out and process, say, 40 per second more than arrive, those 9,000 drain in 9,000 ÷ 40 = 225 seconds, just under four minutes. That's the replayed final's queue curve, and nobody saw an error.

> **Boundary check:** a queue levels **bursts**, not a permanent shortfall. If work arrives faster than you can process it for hours, the queue just grows until messages expire or customers give up. It also changes the promise: the customer hears "accepted", not "done", so the app must show progress and handle a failure that arrives later.

**Edge cases and exceptions:**

- **Old messages can be worse than lost ones.** A dinner order dispatched 50 minutes late is a cold dinner and a refund. Set a time-to-live, alert on the age of the oldest message as well as the count, and decide what happens to expired orders.
- **Scaling consumers can overload the next tier.** Thirty workers draining fast hit the database as hard as checkout did. Cap the workers' `maxReplicas` from the database budget too. See [load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) for the deeper theory.

### Scaling the data tier: where the real limits live

Stateless services scale out easily. **Databases don't.** That's why the database almost always breaks first.

| Technique | What it does | Azure | SwiftBite use |
|---|---|---|---|
| **Scale up** | Bigger database tier | Azure SQL vCores, Cosmos DB RU/s | Quick win, but has a ceiling |
| **Read replicas** | Send reads to copies | Azure SQL read scale-out (`ApplicationIntent=ReadOnly`), Hyperscale named replicas, geo-replicas | Order history and Partner Portal reports read from replicas |
| **Hyperscale** | Storage and compute scale separately; fast scale-up; many replicas | Azure SQL Hyperscale | Ordering's write database |
| **CQRS read models** | Separate store shaped for reads (Chapter 3) | Cosmos DB, Redis | Menus and order tracking |
| **Sharding** | Split data across databases by a key | Elastic database tools, or app-level routing | If one city outgrows a database, shard Ordering by city |
| **Partitioning** | The database spreads data by a partition key | Cosmos DB | Catalog by `/restaurantId`, tracking by `/orderId` |
| **Connection pooling discipline** | Limit total connections across replicas | Pool size × max replicas ≤ what the database can take | Pool of 20, max 60 replicas, plus a queue in front |
| **Autoscale throughput** | Throughput grows and shrinks with load | Cosmos DB autoscale RU/s | Catalog scales up for match night, down after |

**The everyday analogy:** a bank branch on salary day. You can add greeters at the door (app replicas) all day, but only four counters can touch the vault. Read replicas are counters that show balances but take no deposits; sharding is a second branch for surnames M to Z.

> **Boundary check:** read replicas and read models only help reads, and they trail the primary by some lag. Sharding helps writes but turns every cross-shard query, report and transaction into a project.

**Edge cases and exceptions:**

- **Replica lag breaks read-your-writes.** Ananya pays, the app opens "My orders", and the list comes from a named replica a second behind. Her order is missing, and she taps "pay" again. Read a customer's own recent writes from the primary (or render the order from the checkout response) and use replicas for older history.
- **Connection budgets are shared.** Add up `maxReplicas × Max Pool Size` for **every** app that connects to the database, the checkout API, the order-intake worker and the reporting job included, and compare the total with the database's limit.

#### Hot partitions: the busiest-shelf problem

A Cosmos DB container is split into physical partitions. Each partition can only do so much work. If you choose a partition key that sends most traffic to **one** value, that one partition runs hot while the rest sit idle. It's like a supermarket where every customer wants the same shelf.

SwiftBite's first tracking design used `/city` as the partition key. Lakeview is 70% of orders. On match night, the Lakeview partition hit its limit and returned 429s while other cities' partitions were nearly idle.

| Partition key choice | Good? | Why |
|---|---|---|
| `/city` | No | Most traffic in one city: hot partition |
| `/status` | No | Only a handful of values; "Delivering" is always hot |
| `/orderId` | Yes, for tracking | Millions of values, evenly spread, and reads are per order |
| `/restaurantId` | Yes, for menus | Many values; reads are per restaurant |
| `/customerId` | Yes, for order history | Reads are "my orders" |

> **Aha!** A good partition key has **lots of distinct values**, spreads **writes** evenly, and matches your **most common query**. If your most important query has to ask every partition, it will be slow and expensive at scale.

> **Boundary check:** a key with many values spreads load across partitions, but it can't split one hot **item** or one hot logical partition. If a single restaurant's menu document gets thousands of reads a second, `/restaurantId` still sends all of them to one place; the fix there is caching, not a different key. Physical partitions also have throughput and storage ceilings, so check the current Cosmos DB limits. Deeper: [partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests).

> **Mini-challenge:** Delivery wants a dashboard of "all active orders in Lakeview right now", and the tracking container is partitioned by `/orderId`. Karthik suggests switching back to `/city`. What do you do?
>
> <details><summary>Answer</summary>
>
> Keep `/orderId`: it serves the hot path, millions of per-order tracking writes and reads. The dashboard is a different query shape, so give it its own read model: the change feed fills a small container or a Redis view keyed for the dashboard. For a low-traffic internal screen, an occasional cross-partition query may even be acceptable.
>
> </details>

### Availability zones vs regions

| | Availability zones | Regions |
|---|---|---|
| **What** | Separate datacentres (power, cooling, network) within one region | Separate geographic areas, far apart |
| **Protects against** | A datacentre failure | A whole-region problem (like 21:20 on match night), regional disasters |
| **Latency between them** | Very low | Higher, depends on distance |
| **Data replication** | Usually synchronous, so no data loss | Usually **asynchronous**, so a little data loss is possible |
| **Effort** | Often a setting ("zone redundant") | A whole architecture: routing, data, failover, testing |
| **Cost** | Modest | Roughly double the infrastructure, plus replication traffic |

**Rule of thumb:** use availability zones for everything that supports them; that's the cheap insurance. Add a second region when the business cost of a regional outage is bigger than the cost of running and testing two regions. After 47 minutes of darkness on its biggest night, SwiftBite's answer is clear.

**The everyday analogy:** a hospital with three buildings on one campus, each with its own generator, versus a sister hospital in another city. A fire in one building? Patients are wheeled across the car park. A city-wide flood? You need ambulances, transferred records and staff who've practised the drive.

> **Boundary check:** zone redundancy protects only what's configured for it: a zone-redundant app talking to a single-zone cache is a single-zone system. Zones share a region's control plane and some regional services, so a region-wide incident like 21:20 takes all of them down together. Data transfer between zones has been free since May 2024; between regions it's still billed.

**Edge cases and exceptions:**

- **"Zonal" isn't "zone-redundant".** A zonal resource is pinned to one zone; a zone-redundant one is spread across zones. Check each resource, because mixed estates are common.
- **A lost zone needs spare capacity elsewhere.** If you run three zones at 70% and one fails, the other two must carry its share. Size `minReplicas` so two zones can serve the peak.

### Multi-region patterns, RTO and RPO

Two acronyms first:
- **RTO (recovery time objective):** how long you can be down. "Back within 15 minutes."
- **RPO (recovery point objective):** how much data you can lose. "At most the last 60 seconds of changes."

| Pattern | How it works | RTO | RPO | Cost | Complexity |
|---|---|---|---|---|---|
| **Backup and restore** | Restore from backups into another region | Hours | Since the last backup | Lowest | Low |
| **Pilot light** | Data replicated; minimal compute in region B, scaled up during failover | Tens of minutes to hours | Minutes or less | Low | Medium |
| **Warm standby** | A smaller but working copy runs in region B | Minutes | Seconds to minutes | Medium | Medium |
| **Active-passive (hot)** | Full copy in region B, ready, but not taking traffic | Minutes | Seconds | High | Medium-high |
| **Active-active** | Both regions serve real traffic all the time | Near zero for stateless paths | Depends on data design | Highest | Highest |

The same five patterns on two axes. The placements are judgement calls read from the table, not measurements:

```mermaid
quadrantChart
  title Multi-region patterns, cost vs recovery speed
  x-axis Low cost --> High cost
  y-axis Slow recovery --> Fast recovery
  quadrant-1 Fast but expensive
  quadrant-2 Fast and cheap
  quadrant-3 Cheap but slow
  quadrant-4 Slow and expensive
  Backup and restore: [0.1, 0.1]
  Pilot light: [0.3, 0.35]
  Warm standby: [0.5, 0.6]
  Active-passive: [0.75, 0.75]
  Active-active: [0.92, 0.92]
```

> **Watch out!** Active-active for stateless services is easy. Active-active for **writes** is hard: two regions can change the same data at the same time. Decide per data type, not per system.

**The everyday analogy:** getting back into your house. Backup and restore is a locksmith's number on the fridge. Pilot light is a spare key with a neighbour. Warm standby is a furnished flat across town you check on monthly. Active-active is two homes you actually live in. The more you pay, the faster you're back inside.

**A worked example: SwiftBite decides per data type.**

| Data | RTO | RPO | Pattern chosen |
|---|---|---|---|
| Menus and tracking | Near zero | Seconds | Active-active, Cosmos DB in both regions |
| Orders and payments | 15 minutes | Under 1 minute | One writer, SQL failover group, hot standby |

> **Boundary check:** with asynchronous replication, RPO isn't a guarantee; it's the typical lag, and lag can grow during the very failure you're recovering from. RTO is only real once you've measured it in a drill. The full ladder is in [System Design · Ch 11](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof).

**Edge cases and exceptions:**

- **Split brain.** If region A is unreachable but not dead, and both regions accept writes for the same orders, you get two truths. Single-writer designs avoid it, and failover runbooks must stop the old primary taking writes ([who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button)).
- **Hidden single-region dependencies.** A pipeline agent pool, a DNS zone, a Key Vault, the status page: any of them may live only in region A. List them before a drill finds them for you.

### SLIs, SLOs, SLAs and error budgets

After match night, Lakshmi asks a simple question: "How reliable do we **need** to be?" The answer needs three terms:

| Term | Plain English | SwiftBite example |
|---|---|---|
| **SLI** (indicator) | A measurement of what users experience | % of checkout requests that succeed in under 2 seconds |
| **SLO** (objective) | Your internal target for that measurement | 99.9% of checkouts succeed in under 2 s, over 30 days |
| **SLA** (agreement) | A promise to customers or partners, usually with penalties | Partner Portal: 99.5% monthly availability for restaurant partners |

Your SLO should be **stricter** than any SLA you sign, so you notice trouble before you owe anyone money.

**In plain English:** an SLI is what you measure, an SLO is the score you aim for, and an SLA is the score you've promised someone with money on the line.

**The everyday analogy:** a railway's punctuality. The SLI is "share of trains arriving within five minutes of the timetable". The SLO is the operator's own target. The SLA is the refund scheme printed on your ticket. No railway aims for every train on time; it decides how late is acceptable and tracks it honestly.

#### The maths of nines

| Availability | Downtime per year | Downtime per average month |
|---|---|---|
| 99% | 3.65 days | 7.3 hours |
| 99.9% | 8.76 hours | 43.8 minutes |
| 99.95% | 4.38 hours | 21.9 minutes |
| 99.99% | 52.6 minutes | 4.4 minutes |
| 99.999% | 5.3 minutes | 26 seconds |

Match night's 47 minutes of total downtime blew through an entire month of a 99.9% budget in one evening.

#### Composite availability: chains are weaker than their links

If checkout needs Front Door, APIM, Ordering, SQL and Service Bus, and **all** must work, the availability of the chain is roughly the **product** of each part:

> A(chain) = A1 × A2 × A3 × …

Illustrative numbers (not Azure's; look up the current SLA for each service you use): three dependencies at 99.9%, 99.9% and 99.95% give 0.999 × 0.999 × 0.9995 ≈ **99.75%**. Every dependency you add in series makes the whole thing *less* available.

Parallel paths work the other way. If two independent regions can each serve checkout, the chance both are down at once is small:

> A(parallel) = 1 − (1 − A_regionA) × (1 − A_regionB)

With two regions at an illustrative 99.75% each: 1 − 0.0025 × 0.0025 ≈ 99.9994%. In reality failover isn't instant and failures aren't fully independent, so you get less than that. But the direction is right: **redundancy multiplies the nines; dependencies divide them.**

Here are both calculations side by side, with the same illustrative numbers:

```mermaid
flowchart LR
  subgraph series["In series: every link must work"]
    s1["Dependency 1<br/>99.9%"] --> s2["Dependency 2<br/>99.9%"]
    s2 --> s3["Dependency 3<br/>99.95%"]
  end
  s3 --> sres["Whole chain<br/>about 99.75%"]
  subgraph parallel["In parallel: either region will do"]
    ra["Region A<br/>99.75%"]
    rb["Region B<br/>99.75%"]
  end
  ra --> pres["Both down at once is rare<br/>about 99.9994% on paper"]
  rb --> pres
```

> **Aha!** This is why Chapter 6 moved Notifications **off** the checkout path. Every synchronous dependency you remove from a critical flow raises its availability.

> **Mini-challenge:** Payments wants to add a synchronous fraud-scoring call, at an illustrative 99.9%, to the checkout chain above (about 99.75%). What is checkout's ceiling afterwards, and how could you avoid paying for it?
>
> <details><summary>Answer</summary>
>
> 0.9975 × 0.999 ≈ **0.9965**, about 99.65%: roughly 40% more allowed downtime than before.
>
> Ways out: score low-risk baskets asynchronously and cancel before dispatch if the score is bad; give the call a tight timeout with a fallback ("allow baskets under a threshold if the scorer is down"); or run it in parallel with the payment call instead of in series. Each takes it partly or fully off the series chain. The maths behind it is in [composite SLAs](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).
>
> </details>

#### Error budgets: permission to take risks

If the SLO is 99.9%, then 0.1% of checkouts are **allowed** to fail. That's the **error budget**.

SwiftBite processes about 18 million checkouts a month (600,000 × 30). The budget is **18,000 failed checkouts per month**.

- **Budget left?** Ship features, run experiments, do risky migrations.
- **Budget burned?** Freeze risky releases. Spend the next sprint on reliability.

> **Aha!** Error budgets end the eternal fight between "move fast" and "don't break things". The data decides. Product and engineering agree on the SLO once, and the budget tells everyone which mode they're in.

> **Boundary check:** an SLO only covers what its SLI measures. Checkout's SLI is measured at the Ordering API, so a gateway misconfiguration that blocks requests before they arrive doesn't burn a single unit of budget. More depth: [Observability and SRE: error budgets](#sre-slos/h-error-budgets-a-spending-allowance).

**Edge cases and exceptions:**

- **Low traffic makes ratios jumpy.** At 04:00, five failed checkouts out of 200 is 2.5%. Use longer windows or a minimum request count for quiet hours.
- **Retries blur the picture.** If the app retries and succeeds, the server records a failure and a success while the customer saw one slow success. Decide whether the SLI counts attempts or customer outcomes, and write it down.

### Incidents: who does what when it's on fire

On match night, eight people were in the call and nobody was in charge. Now SwiftBite uses clear roles:

| Severity | Meaning | Response |
|---|---|---|
| **Sev 1** | Checkout or delivery down for many users | Page on-call immediately, incident commander, status page, exec update every 30 minutes |
| **Sev 2** | Major feature degraded, workaround exists | Page on-call, update every hour |
| **Sev 3** | Minor issue, few users affected | Fix in business hours |
| **Sev 4** | Cosmetic or internal | Backlog |

| Role | Job |
|---|---|
| **Incident commander** | Runs the incident, makes decisions, doesn't fix things personally |
| **Operations lead** | Leads the hands-on fixing |
| **Communications lead** | Status page, support team, partners, executives |
| **Scribe** | Writes the timeline as it happens |

Afterwards: a **blameless postmortem** within five working days: timeline, impact, root causes (plural), what went well, what went badly, and action items with owners and dates. The question is never "who messed up?" but "what made this mistake easy to make?"

**The everyday analogy:** a fire scene. The incident commander is the officer by the engine with the radio, not the firefighter on the hose. If the officer picks up a hose, nobody is watching the roof.

> **Boundary check:** roles and severities don't fix anything on their own; they stop eight people fixing eight things at once. For a small Sev 3, one engineer can hold every role. The structure earns its keep once more than two or three people join. More: [the four roles](#sre-incident-command/h-the-four-roles).

## Monolith vs microservices

| Concern | Monolith | Microservices |
|---|---|---|
| **Unit of scaling** | The whole app; scale everything to scale anything | Each service separately; scale Ordering without scaling Partner Portal |
| **Cost of scaling** | Pay for capacity you don't need in quiet modules | Pay only where load is, *if* you tune each service |
| **Database pressure** | One database takes all load; scaling it is the main lever | Load is spread across stores, but each one can still be the bottleneck |
| **Caching** | One in-process cache; simple | Distributed cache needed; invalidation across services is harder |
| **Load spikes** | One overload slows everything | Can isolate: browsing slows, checkout survives, if you designed for it |
| **Blast radius of failure** | One bug or overload can take down everything | Can be contained, *if* you avoid synchronous chains |
| **Multi-region** | Simpler: replicate one app and one database | Harder: every service, data store and broker needs a regional story |
| **Capacity planning** | One number to plan | Per-service plans and the interactions between them |
| **Testing at scale** | One app to load test | Needs end-to-end load tests; a bottleneck can hide anywhere |
| **Cost visibility** | One bill line, hard to attribute | Can attribute cost per service and per order, *if* you tag everything |

**The honest summary:** microservices give you **finer-grained scaling and smaller failure domains**, but only if you avoid synchronous chains, protect shared bottlenecks like databases, and invest in multi-region thinking for every piece. Cricket night proved that Ordering could scale out beautifully and still fall over, because the database behind it couldn't.

> **Boundary check:** "scale each service separately" only pays off when services have **different** load shapes. Catalog spikes 15 times at the innings break; Partner Portal barely notices. If every service rises and falls together, you pay the coordination cost of microservices for the scaling flexibility of a monolith.

## The Azure solution

Here's what SwiftBite built in the eight weeks after match night.

### 1. Autoscale every compute tier, with limits that protect the database

Each compute option scales differently (Chapter 8 compares them in depth):

| Compute | How it scales | Pre-warming for known events |
|---|---|---|
| **App Service** | Autoscale rules on CPU, memory, HTTP queue, or custom metrics; or automatic scaling | Schedule-based autoscale profiles |
| **Azure Functions (Flex Consumption)** | Event-driven scale per function; "always ready" instances to avoid cold starts | Raise always-ready instances before the event |
| **Container Apps** | KEDA rules: HTTP concurrency, Service Bus queue length, Event Hubs lag, CPU, custom | KEDA cron rule, or raise `minReplicas` in a deployment |
| **AKS** | Horizontal Pod Autoscaler and KEDA for pods; cluster autoscaler or node auto-provisioning for nodes | KEDA cron scaler, pre-provisioned node pools |

SwiftBite's Ordering checkout API on Container Apps scales on HTTP concurrency, and its order-intake worker scales on queue length. Shape only; check the property names for your API version:

```bicep
resource orderingWorker 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ordering-worker'
  location: location
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${orderingIdentity.id}': {} }
  }
  properties: {
    environmentId: acaEnvironment.id
    template: {
      containers: [
        {
          name: 'worker'
          image: 'swiftbite.azurecr.io/ordering-worker:2.8.0'
          resources: { cpu: json('0.5'), memory: '1Gi' }
        }
      ]
      scale: {
        minReplicas: 2
        maxReplicas: 30 // protects the database: 30 replicas x pool of 20 = 600 connections max
        rules: [
          {
            name: 'order-intake-queue'
            custom: {
              type: 'azure-servicebus'
              metadata: {
                namespace: 'swiftbite-prod'
                queueName: 'order-intake'
                messageCount: '50' // target messages per replica
              }
              identity: orderingIdentity.id // managed identity for the scaler (check support)
            }
          }
          {
            name: 'match-night-prewarm'
            custom: {
              type: 'cron'
              metadata: {
                timezone: 'Asia/Kolkata'
                start: '30 18 * * *'
                end: '30 23 * * *'
                desiredReplicas: '12'
              }
            }
          }
        ]
      }
    }
  }
}
```

> **Aha!** `maxReplicas` isn't just a cost cap. It's a **database protection limit**. Work out `maxReplicas × pool size` and make sure it's below what the database can handle. Above that number, more replicas make things *worse*, not better.

Connection pool size in .NET is part of the connection string:

```text
Server=tcp:swiftbite-ordering-fog.database.windows.net;
Database=ordering;
Authentication=Active Directory Managed Identity;
User Id=<client-id>;
Max Pool Size=20;
Encrypt=True;
```

That's one line in real configuration; it's split here so each setting is readable.

**The everyday analogy:** a supermarket opening extra tills when queues pass five people. Sensible, until the manager opens 40 tills and only ten people are refilling shelves. `maxReplicas` is the rule that says "never more tills than the stockroom can feed".

> **Boundary check:** autoscale reacts; it doesn't predict. Rules are evaluated on an interval, and new replicas need time to pull images, start and warm up, so a 90-second spike can peak before the first new replica is ready. That's why known events get a pre-warm, and why `minReplicas` is a business decision, not just a cost setting.

**Edge cases and exceptions:**

- **That cron rule runs every day.** `30 18 * * *` lifts the worker to 12 every evening, match or not. Fine if every dinner peak needs it; if you meant "match nights only", put the dates in the cron expression or raise `minReplicas` from a pipeline before the event.
- **Scale-in can be too eager.** If the queue empties during the innings, replicas may be removed just before the second wave. Use the cool-down settings (check the current Container Apps defaults) so scale-in is slower than scale-out.

> **Mini-challenge:** At 18:45 the cron rule asks for 12 replicas while the queue rule, with 1,500 messages waiting, asks for 30. What does the worker run?
>
> <details><summary>Answer</summary>
>
> **30.** KEDA hands its metrics to the Kubernetes autoscaler, which takes the highest replica count any rule asks for, then clamps it between `minReplicas` and `maxReplicas`. The cron rule behaves like a temporary floor, not a cap.
>
> If you ever want a ceiling during an event, change `maxReplicas`; adding another rule can only push the count up.
>
> </details>

### 2. A caching stack that survives match night

**Edge:** Front Door caching rules for menu images and the public, non-personalised menu JSON, with sensible `Cache-Control` headers from Catalog.

**Gateway:** an APIM cache for hot, public GET endpoints:

```xml
<!-- APIM policy on GET /catalog/cities/{city}/popular (shape only) -->
<inbound>
  <base />
  <cache-lookup vary-by-developer="false" vary-by-developer-groups="false" downstream-caching-type="none">
    <vary-by-query-parameter>page</vary-by-query-parameter>
  </cache-lookup>
</inbound>
<outbound>
  <base />
  <cache-store duration="60" />
</outbound>
```

**Service:** .NET's **HybridCache** combines a small in-memory cache with a distributed cache (Azure Managed Redis), and includes **stampede protection**: concurrent misses for the same key share one database call.

```csharp
// Catalog service (shape only; check package versions)
builder.Services.AddStackExchangeRedisCache(o =>
{
    o.Configuration = builder.Configuration["Redis:Endpoint"];
    // Configure Entra ID auth for Azure Managed Redis per the current docs (Chapter 10: no access keys)
});

builder.Services.AddHybridCache(o =>
{
    o.DefaultEntryOptions = new HybridCacheEntryOptions
    {
        Expiration = TimeSpan.FromMinutes(5),           // Redis
        LocalCacheExpiration = TimeSpan.FromSeconds(30) // in-process
    };
});

app.MapGet("/restaurants/{restaurantId}/menu",
    async (string restaurantId, HybridCache cache, MenuReader reader, CancellationToken ct) =>
    {
        var menu = await cache.GetOrCreateAsync(
            $"menu:{restaurantId}",
            async token => await reader.GetMenuAsync(restaurantId, token),
            tags: [$"restaurant:{restaurantId}"],
            cancellationToken: ct);

        return Results.Ok(menu);
    });

// When Spice Route Kitchen edits its menu, invalidate only that restaurant:
// await cache.RemoveByTagAsync("restaurant:spice-route-kitchen");
```

> **Try this yourself:** load test a cached endpoint, then expire the key while the test runs. Watch your database metrics with and without stampede protection. The difference is usually dramatic.

**Rules SwiftBite wrote on the wall:**
1. Invalidate **specific keys or tags**, never "flush all" in production.
2. Add **jitter** to expiry times.
3. Price and availability are **re-checked at checkout** from the source of truth.
4. Redis is sized and monitored like a database: memory, CPU, connections, evictions.

> **Boundary check:** the APIM policy above varies only by the `page` query parameter. That's right for a public list and wrong for anything personalised. HybridCache tag invalidation clears the shared Redis entry, but other replicas' in-process copies can live until their own `LocalCacheExpiration` (30 seconds here); check the current docs for how your version propagates tag removals.

### 3. Level the load with queues and protect checkout

```mermaid
flowchart TB
  APP["Mobile and web apps"] --> GW["Front Door and APIM<br/>rate limits per user and per IP"]
  GW --> CHK["Ordering checkout API<br/>validates, charges, writes order"]
  CHK -->|"202 Accepted + tracking link"| APP
  CHK --> Q["Service Bus queue<br/>order-intake"]
  Q --> W["Ordering worker<br/>scales on queue length"]
  W --> T["Service Bus topic<br/>order-events"]
  T --> DSP["Delivery dispatch<br/>scales on its subscription backlog"]
  T --> NOT["Notifications"]
```

- Checkout does the **minimum** synchronously: validate, charge (idempotently, Chapter 5), write the order, enqueue. Everything else happens behind the queue.
- APIM applies **rate limits** per user and per IP (Chapter 7), so one buggy app version or one bot can't eat the capacity.
- When Ordering is near its limits, it returns **429 with `Retry-After`** for browsing-type requests first, and keeps checkout capacity reserved.
- The mobile app **backs off with jitter** instead of hammering retries every 10 seconds.

> **Boundary check:** returning 202 moves failure later in time; it doesn't remove it. If the worker can't process an accepted order, someone must tell Ananya and refund her, so accepted orders need a compensation path (Chapter 5's sagas) and an alert on the dead-letter queue.

### 4. A data tier built for peaks

| Data | Store | Scaling decision |
|---|---|---|
| Orders, payments | Azure SQL **Hyperscale** | Fast scale-up for big events; reads (order history, reports) go to **named replicas** |
| Menus (read model) | Cosmos DB, partitioned by `/restaurantId`, **autoscale RU/s** | Multi-region (see below) |
| Order tracking | Cosmos DB, partitioned by `/orderId` | Fixes the `/city` hot partition |
| Rider locations | **Event Hubs** → stream processor → latest position in Redis or Cosmos DB | Partitions sized for 16,000 events/second at peak plus headroom |
| Carts | Azure Managed Redis (as state, with persistence) | Sized for match-night concurrency |
| Partner reports | Analytics store fed from events (Chapter 3) | Never runs on the Ordering database again |

### 5. Two regions: SwiftBite's multi-region design

After match night, the decision is **active-active for stateless and read-heavy paths**, with a **single writer** for orders and payments that can fail over quickly.

```mermaid
flowchart TB
  USERS["Customers, riders, restaurants"] --> FD["Azure Front Door<br/>health probes, latency routing, WAF"]
  subgraph RA["Region A: primary"]
    APIMA["APIM gateway"]
    ACAA["Container Apps<br/>zone redundant"]
    REDA["Managed Redis"]
  end
  subgraph RB["Region B: secondary"]
    APIMB["APIM gateway"]
    ACAB["Container Apps<br/>zone redundant"]
    REDB["Managed Redis"]
  end
  FD --> APIMA
  FD --> APIMB
  APIMA --> ACAA
  APIMB --> ACAB
  ACAA --> REDA
  ACAB --> REDB
  COSMOS["Cosmos DB<br/>menus, tracking<br/>multi-region"]
  SQLFOG["Azure SQL failover group<br/>orders, payments<br/>one writer"]
  ACAA --> COSMOS
  ACAB --> COSMOS
  ACAA --> SQLFOG
  ACAB --> SQLFOG
```

How each piece behaves:

| Piece | Multi-region design | What happens when Region A fails |
|---|---|---|
| **Front Door** | Origin group with both regions; health probes on `/health/ready`; latency-based routing | Probes fail for A; traffic moves to B automatically |
| **APIM** | A gateway per region (APIM Premium supports multi-region gateways; or two instances) | B's gateway keeps serving |
| **Container Apps** | Same apps deployed to both regions by the same pipeline, zone redundant | B scales out on load |
| **Cosmos DB** (menus, tracking) | Replicated to both regions; multi-region writes where needed | B keeps reading and writing |
| **Azure SQL** (orders, payments) | **Failover group**; apps connect to the failover group's listener name, not a server name | Failover promotes B to primary; the listener name follows the new primary |
| **Service Bus** | Premium namespaces with geo-disaster recovery or geo-replication (check which fits your needs and their current status) | Producers and consumers switch to the alias |
| **Redis** | One cache per region (warm it up; or use geo-replication where the tier supports it) | B's cache serves; some misses at first |
| **Key Vault, App Configuration** | Replicas or one instance per region | Config is available in B |

**Cosmos DB conflict resolution.** With multi-region writes, two regions can update the same item at nearly the same time. Cosmos DB resolves conflicts with **last-writer-wins** (by default on the `_ts` timestamp, or on a property you choose) or a **custom** resolution procedure. SwiftBite only uses multi-region writes where last-writer-wins is acceptable, like tracking updates, where the newest position should win anyway.

**Azure SQL failover policy.** Decide **who** pulls the trigger. A failover group can fail over automatically or wait for a human. Many teams prefer a **customer-managed** failover (a person or a runbook decides), because an automatic failover during a short blip can cause more disruption than the blip itself. SwiftBite's runbook: if Region A's health checks fail for 5 minutes, the incident commander triggers failover. Target: **RTO 15 minutes, RPO under 1 minute** for orders.

> **Watch out!** Apps must connect to the failover group **listener** (like `swiftbite-ordering-fog.database.windows.net`), never to a specific server name. Otherwise failover succeeds in the database and the apps keep knocking on the dead region's door.

**Data residency trade-off.** A second region must also be an **allowed** region for your users' data. Pick a region pair that keeps data inside the required geography, and remember that backups, logs and replicas count as copies.

> **Boundary check:** this design gives near-zero RTO for browsing and tracking, and about 15 minutes for checkout writes. It doesn't protect you from a bad deploy or a corrupted table: those replicate faithfully to region B within seconds. Point-in-time restore and Chapter 9's progressive delivery cover that.

**Edge cases and exceptions:**

- **Service Bus geo-disaster recovery pairs metadata, not messages.** The alias fails over queues, topics and subscriptions, but messages sitting in region A stay there until A returns. Geo-replication is the option that also copies messages; check its current status and limits.
- **Region B needs the capacity on the night.** In a regional event many customers fail over to the same neighbouring regions. Keep warm `minReplicas` and confirm quotas in B; don't plan on scaling from zero there.

### 6. SLOs you can see, and alerts that mean something

Checkout's SLI comes straight from Application Insights request telemetry (Chapter 4). A KQL sketch for the success rate over the last hour (classic `requests` schema; workspace-based tables use `AppRequests` with slightly different column names):

```kusto
requests
| where timestamp > ago(1h)
| where name == "POST /orders/checkout"
| summarize total = count(),
            good = countif(success == true and duration < 2000) // duration is in milliseconds
| extend sli = 100.0 * good / total
```

**Alert on burn rate, not on single errors.** A burn rate is how fast you're spending the error budget compared to "evenly over the month". The Google SRE workbook suggests multi-window alerts, for example:
- **Page now:** burning the budget at about 14× the sustainable rate over both the last hour and the last 5 minutes.
- **Page, less urgently:** burning at about 6× over the last 6 hours (with a 30-minute short window).
- **Ticket for tomorrow:** burning at about 1× over the last 3 days.

This catches real trouble fast and ignores small blips.

**A worked example.** A 99.9% SLO allows 0.1% failures, so a burn rate of 14.4 means 1.44% of checkouts failing. Sustained for an hour, that spends 2% of the month's budget: about 360 of SwiftBite's 18,000 allowed failed checkouts. Worth waking someone for. The full table and its maths are in [multiple burn rates](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak).

> **Boundary check:** a burn-rate alert is only as good as the SLI under it. If the query counts only requests that reached Ordering, a gateway that rejects everyone looks like perfect health. Pair SLO alerts with a synthetic check from outside: a test order through Front Door every minute.

### 7. Load testing with Azure Load Testing

Cricket night was SwiftBite's first real load test, run by customers. Never again. **Azure Load Testing** runs large-scale tests from Azure using **JMeter** scripts or **Locust** scripts (check current support for your test type).

A Locust script that mimics match-night behaviour (8 browses for each checkout):

```python
# locustfile.py (shape only)
import uuid
from locust import HttpUser, task, between

class HungryFan(HttpUser):
    wait_time = between(1, 3)

    @task(8)
    def browse_menu(self):
        self.client.get("/api/catalog/restaurants/spice-route-kitchen/menu",
                        name="GET menu")

    @task(1)
    def checkout(self):
        self.client.post(
            "/api/orders/checkout",
            json={"restaurantId": "spice-route-kitchen", "items": [{"sku": "paneer-tikka", "qty": 2}]},
            headers={"Idempotency-Key": str(uuid.uuid4())},  # Chapter 5
            name="POST checkout")
```

The test configuration, with pass/fail criteria so CI can **fail the build** if performance regresses:

```yaml
# load-test.yaml (shape only)
version: v0.1
testId: match-night-checkout
testName: match-night-checkout
testType: Locust
testPlan: locustfile.py
engineInstances: 10
failureCriteria:
  - p95(response_time_ms) > 2000
  - percentage(error) > 1
```

And in GitHub Actions, after deploying to the staging environment:

```yaml
- uses: azure/load-testing@v1
  with:
    loadTestConfigFile: load-test.yaml
    loadTestResource: lt-swiftbite
    resourceGroup: rg-swiftbite-perf
```

**What SwiftBite tests, and when:**

| Test | Question | When |
|---|---|---|
| **Baseline** | What's normal latency and throughput? | Every release, in CI, small scale |
| **Peak** | Can we handle 2× our normal peak? | Weekly, in a production-like environment |
| **Spike** | What happens when traffic jumps 15× in 90 seconds? | Before every big event |
| **Soak** | Do we leak memory or connections over 8 hours? | Monthly |
| **Breakpoint** | Where exactly do we break, and what breaks first? | Quarterly; this is how you find the database limit *before* match night |

> **Watch out!** Load test against a **production-like** environment with production-like data volumes. A test against an empty database with a tiny cache tells you almost nothing about match night.

> **Boundary check:** a load test proves what it simulates and nothing more. It can't reproduce PayFlow's real behaviour under load (use their sandbox or a stub), the real mix of phones, or a cache warmed by a whole city.

> **Mini-challenge:** Spot the flaw in the `HungryFan` script above. Why would match-night results from it look better than reality?
>
> <details><summary>Answer</summary>
>
> Every simulated fan browses the **same** restaurant. After the first request, the menu is cached at every layer, so the test measures a near-100% hit rate and never exercises cache misses, Cosmos DB reads or partition spread.
>
> Real fans browse hundreds of restaurants with a skewed popularity curve. Sample restaurant IDs from production's real distribution, include some cold ones, and the test starts telling the truth.
>
> </details>

### 8. Chaos engineering with Azure Chaos Studio

Load testing asks "can we handle the load?" **Chaos engineering** asks "can we handle **failure**?" You deliberately break things, in a controlled way, to prove your resilience works before reality tests it for you.

**Azure Chaos Studio** runs experiments that inject faults into Azure resources. Examples of what SwiftBite tests (check the current fault library for exact names and support):

| Fault | What it simulates | What SwiftBite expects |
|---|---|---|
| Shut down instances in one availability zone | A datacentre failure | Zone-redundant apps keep serving; no errors visible to users |
| Pod failures and network delay in AKS (via Chaos Mesh faults) | Crashing or slow pods | Retries and circuit breakers contain it (Chapter 5) |
| Add latency to a dependency | Payments provider slow | Circuit breaker opens; checkout shows "payment pending" instead of hanging |
| CPU or memory pressure | A noisy neighbour or runaway loop | Autoscale adds replicas; latency stays within SLO |
| Block access to Key Vault (deny) | Secrets store unreachable | Services keep running on cached secrets (Chapter 10) |
| NSG rule changes | Network partition between tiers | Health checks fail clearly; alerts fire |
| Cosmos DB region failover | Database region loss | Reads and writes move to the other region |

A classic experiment, in sketch form (shape only). Experiments (classic) is now Chaos Studio's legacy model, with critical fixes only. New features ship in **Workspaces**, where you choose a Scenario such as Compute Zone Down for a scope instead of writing selectors and steps by hand (Learn, November 2026). Classic is still where the full fault library lives, including the Chaos Mesh pod faults below.

```json
{
  "identity": { "type": "SystemAssigned" },
  "properties": {
    "selectors": [
      { "type": "List", "id": "orderingPods", "targets": [ { "type": "ChaosTarget", "id": "<aks-cluster-target-id>" } ] }
    ],
    "steps": [
      {
        "name": "Step 1: kill Ordering pods for 5 minutes",
        "branches": [
          {
            "name": "pods",
            "actions": [
              {
                "type": "continuous",
                "name": "urn:csci:microsoft:azureKubernetesServiceChaosMesh:podChaos/2.2",
                "duration": "PT5M",
                "selectorId": "orderingPods",
                "parameters": [ { "key": "jsonSpec", "value": "{\"action\":\"pod-failure\",\"mode\":\"one\",\"selector\":{\"namespaces\":[\"ordering\"]}}" } ]
              }
            ]
          }
        ]
      }
    ]
  }
}
```

**Game days.** Once a month, Sanjana runs a **game day**: a planned chaos experiment with the on-call team watching, a hypothesis written in advance ("if Region A's Container Apps stop, Front Door moves traffic to B within 2 minutes and checkout success stays above 99%"), and a stop button. Start in staging. Move to production only when the team trusts the process and the blast radius is limited.

> **Aha!** A failover you've never tested is a **hope**, not a plan. The first time SwiftBite ran a region failover game day, it found three services with the primary SQL server name hard-coded. Better to find that on a Tuesday afternoon than on match night.

**The everyday analogy:** a vaccine. A small, controlled dose of the problem trains the body, and here the team, to cope with the real thing. Where the analogy breaks: a vaccine comes with a tested dose. Your first experiment doesn't, so start with the smallest blast radius you can.

> **Boundary check:** chaos experiments test the failures you thought of. They won't reveal the one nobody imagined, and a pass in staging says little about production's data and traffic. Also check maturity: the Chaos Studio extension for AKS is in preview at the time of writing, so confirm the current status before you lean on it for production game days.

### 9. Graceful degradation: bend, don't break

When load is extreme, it's better to offer a **simpler** SwiftBite than **no** SwiftBite. The team defines a **degradation ladder**, each step controlled by a feature flag in Azure App Configuration (Chapter 9):

| Level | Trigger | What switches off or changes | User impact |
|---|---|---|---|
| **0: Normal** | | Everything on | Full experience |
| **1: Lighten** | Checkout p95 > 1.5 s | Personalised recommendations, "people also ordered", live promo banners | Barely noticed |
| **2: Simplify** | Catalog or Cosmos DB throttling | Menus served from edge and Redis only (static snapshots); search falls back to popular results | Slightly stale menus |
| **3: Queue** | Ordering near database limits | Orders accepted into the queue with a longer ETA message: "Busy night! Your order is confirmed; we'll assign a rider shortly" | Slower, but orders are safe |
| **4: Protect** | Still overloaded | Pause new sign-ups and non-urgent features; partner report exports disabled | New users wait |

The ladder as states. Each step down is a flag flip, and so is each step back up:

```mermaid
stateDiagram-v2
  state "Level 0 Normal" as Normal
  state "Level 1 Lighten" as Lighten
  state "Level 2 Simplify" as Simplify
  state "Level 3 Queue" as Queue
  state "Level 4 Protect" as Protect
  [*] --> Normal
  Normal --> Lighten: checkout p95 over 1.5 s
  Lighten --> Simplify: Catalog or Cosmos DB throttling
  Simplify --> Queue: Ordering near database limits
  Queue --> Protect: still overloaded
  Protect --> Queue: load eases
  Queue --> Simplify: load eases
  Simplify --> Lighten: load eases
  Lighten --> Normal: load eases
```

```csharp
// Recommendations: off at degradation level 1 and above (shape only)
app.MapGet("/home/feed", async (IFeatureManager features, FeedBuilder feed, ClaimsPrincipal user) =>
{
    var includeRecommendations = await features.IsEnabledAsync("Recommendations");
    return Results.Ok(await feed.BuildAsync(user, includeRecommendations));
});
```

Flags can be flipped by the incident commander in seconds, or automatically by an alert that calls a small automation.

**The everyday analogy:** a restaurant on a packed night prints a shorter menu. No tasting menu, no flambé at the table, but every table gets fed, and nobody is told "kitchen closed".

> **Boundary check:** degradation only works for features that can switch off independently. If the basket page calls recommendations synchronously and never checks the flag, flipping it changes nothing.

**Edge cases and exceptions:**

- **Flags take time to arrive.** Apps refresh App Configuration on an interval you set, so a flip at 20:46 reaches every replica a little later. Keep the refresh interval short for degradation flags (check the provider's defaults).
- **Flapping.** If level 1 switches on above 1.5 seconds and off below 1.5 seconds, it can toggle every minute. Step back up at a lower threshold, say 1.0 seconds, and only after it's held for a while.

> **Mini-challenge:** write your own degradation ladder. What are the three features in your product that users would miss least? Those are your level 1 switches.
>
> <details><summary>Answer</summary>
>
> There's no single right answer, but SwiftBite's first three were recommendations, "people also ordered" and live promo banners: none of them affects whether an order is placed and paid.
>
> A good level-1 switch passes two tests. Users barely notice it's gone, and it removes real load: a recommendation call on every home-screen view is a lot of Cosmos DB throughput on a night with 15 times the visitors.
>
> </details>

### 10. FinOps: cost per order is the number that matters

Match night's other surprise came at the end of the month. To survive future peaks, the team had set everything to "big". The Azure bill jumped, and nobody could say which service cost what.

FinOps is the practice of making cloud cost **visible, owned and optimised**, together with engineering and finance. SwiftBite picks one **unit metric** for everyone:

> **Cost per order = total platform cost for the month ÷ orders delivered in the month**

If the platform costs C per month and SwiftBite delivers 18 million orders, cost per order is C ÷ 18,000,000. The absolute bill will grow as SwiftBite grows; that's fine. **Cost per order should go down** as the platform matures. If it goes up, something is wasteful.

The levers:

| Lever | What it does | SwiftBite example |
|---|---|---|
| **Tagging** | Every resource gets `service`, `team`, `env`, `costCenter` (enforced by Azure Policy, Chapter 10) | Cost per service, per team, per environment |
| **Budgets and alerts** | Azure Cost Management budgets with alerts at 50%, 80%, 100%, and anomaly alerts | Teams hear about cost spikes the same week, not next quarter |
| **Showback** | Each team sees its own cost dashboard | Ordering learns its replicas idle at 5% CPU at 4 a.m. |
| **Right-sizing** | Match size to actual use (Azure Advisor recommendations) | Partner Portal's oversized App Service plan cut down two sizes |
| **Scale to zero** | Container Apps and Functions can run zero replicas when idle | Dev and test environments, back-office jobs |
| **Autoscale schedules** | Fewer minimum replicas at night | Minimum 2 at night, 6 at dinner, 12 for big events |
| **Reservations** | Commit to a specific resource type and region for 1 or 3 years for a discount | Baseline SQL vCores and Cosmos DB throughput that run 24/7 |
| **Savings plan for compute** | Commit to an hourly compute spend across services, more flexible than reservations | Baseline compute that may move between services |
| **Dev/test pricing** | Discounted rates for non-production through eligible subscriptions | Staging and test environments |
| **Turn off what's unused** | Delete orphaned disks, old snapshots, idle environments | Monthly clean-up job driven by tags |
| **Watch egress** | Data leaving Azure, and replication between regions, have bandwidth charges (check the bandwidth pricing page) | Images served from the Front Door cache, not re-fetched from origin |
| **Architecture choices** | The biggest savings are design choices | Caching menus cut Cosmos DB RU/s more than any discount could |

Reservations vs savings plans, side by side:

| | Reservations | Savings plan for compute |
|---|---|---|
| **Commitment** | Specific resource type (and often region and size) | An hourly amount of compute spend |
| **Flexibility** | Lower | Higher: applies across eligible compute services and regions |
| **Discount** | Usually deeper for a stable, predictable resource | Usually a bit smaller, in exchange for flexibility |
| **Best for** | Databases and resources you know will run for years | Compute that may change shape (VMs, App Service, Container Apps, Functions Premium; check eligibility) |

> **Watch out!** Don't commit to 3-year reservations for something you'll re-architect next year. Buy commitments for the **baseline** you're sure of, and leave the peaks to autoscale.

**The everyday analogy:** a rider's fuel. Total fuel spend rises in a busy month and nobody minds. Fuel **per delivery** rising is the warning: a longer route, a soft tyre, or a scooter left idling outside the restaurant.

**A worked example.** Illustratively, suppose an ordinary day's platform cost is mostly fixed (baseline replicas, reserved databases) at C, and match night adds 20% for scale-out while tripling orders. Cost per order falls to 1.2C ÷ 3, which is 0.4 of an ordinary day's.

> **Boundary check:** cost per order is a ratio, so it can improve for the wrong reasons (a promo that loses money spikes orders) or worsen for the right ones (a second region doubles fixed cost before traffic grows into it). Read it alongside the bill, never instead of it. And commitments are rigid: reservations apply first, a savings plan covers eligible compute left over, and neither covers licence costs.

### 11. The Well-Architected review

SwiftBite now reviews every major service against the five pillars of the **Azure Well-Architected Framework** twice a year. Here's the checklist they use:

| Pillar | Questions SwiftBite asks |
|---|---|
| **Reliability** | Does it have an SLO? Is it zone redundant? What's its multi-region story? Has failover been tested in a game day? Are synchronous dependencies minimised? |
| **Security** | Managed identity only? Private endpoints? Least privilege? Passes the Chapter 10 checklist? |
| **Cost Optimization** | Tagged? Right-sized? Scales in at night? Does its cost per order trend down? |
| **Operational Excellence** | IaC for everything? Safe deployments with rollback (Chapter 9)? Runbooks? Dashboards and alerts? |
| **Performance Efficiency** | Load tested to 2× peak? Caching in place? Known bottleneck and its limit? Partition keys reviewed? |

Azure's Well-Architected Review assessment and Azure Advisor give you a starting point. The real value is the conversation the questions force.

> **Boundary check:** a Well-Architected review is a conversation, not a certificate. A service that scores well on the checklist can still fall over on match night; a game day and a load test are the evidence. Use the review to decide which tests to run next. The deeper AZ-305 view is in [Zones, BCDR and composite SLAs](#az-bcdr/h-dr-drills-and-runbooks).

## The cricket final, replayed

Six months later, the Lakeview Lions are in the final again. This time, Marketing books the promo with engineering **three weeks** ahead.

- **Two weeks before:** a spike load test at 20× normal peak finds that Partner Portal's dashboard queries still hit the Ordering replica too hard. Fixed by moving them to the analytics store.
- **One week before:** a game day fails Region A over to Region B in staging. Checkout success stays at 99.7% during the switch. One alert was too noisy; tuned.
- **18:30 on the night:** the KEDA cron rule pre-warms Ordering to 12 replicas and Dispatch to 20. Cosmos DB autoscale has a raised maximum. Redis is warm.
- **20:42, innings break:** order attempts jump to 950 per second.
  - The cache hit rate on menus is **97%**. Cosmos DB barely notices.
  - Checkout scales to 28 replicas and stops there, below the database limit. p95 latency: 1.1 seconds.
  - The order-intake queue grows to 9,000 messages, then drains in four minutes as workers scale out.
  - At 20:46, checkout p95 crosses 1.5 s. Degradation **level 1** turns on automatically: recommendations switch off, latency drops back to 0.9 s.
- **21:20:** Region A has a problem again. (Some nights, lightning does strike twice.) Front Door health probes fail for Region A at 21:21. Traffic moves to Region B within about two minutes. At 21:24, the incident commander triggers the SQL failover group. Checkout is fully back at **21:31**. Orders placed in the gap were held safely in the queue and processed after failover.
- **23:00:** autoscale shrinks everything back down. The next day's dashboard shows match night's **cost per order was lower than an ordinary Tuesday**, because the fixed costs were spread over three times as many orders.

Total checkout downtime: **about 11 minutes** of degraded service, inside the RTO target, with no lost orders. Error budget used: about 30% of the month's budget. Nobody panics. The postmortem is two pages long, and most of it is "what went well".

The replayed final as a timeline, from the first test to the morning dashboard:

```mermaid
timeline
  title The cricket final, replayed
  Two weeks before : Spike test at 20× normal peak : Partner Portal queries moved to the analytics store
  One week before : Region failover game day in staging : Checkout success stays at 99.7%
  Evening : KEDA cron pre-warms Ordering to 12 and Dispatch to 20 : Redis warm, Cosmos DB maximum raised
  Innings break : 950 orders a second : 97% menu cache hit rate : Checkout stops at 28 replicas : Level 1 degradation turns on
  Region A fails : Front Door moves traffic to B in about two minutes : SQL failover group triggered : Checkout fully back after about 11 minutes
  Late night : Autoscale shrinks everything back : Cost per order below an ordinary Tuesday
```

## Production war stories

> **Production war story: the autoscale that scaled the bottleneck.** That was match night's 20:45 moment. More app replicas meant more database connections, which meant more contention, which meant slower queries, which meant more replicas. **Lesson:** autoscale protects the tier it scales and can hurt the tier behind it. Set `maxReplicas` from the database's limits, cap pool sizes, and put a queue in front of the expensive work.

> **Production war story: the failover that wasn't.** During the first region failover drill, the SQL failover group switched cleanly in under a minute. Three services kept failing for 20 more minutes. Their connection strings pointed at `swiftbite-sql-prod-a.database.windows.net`, the old primary server's own name, instead of the failover group listener. **Lesson:** connection strings use the listener, and failover drills are the only way to find out what you forgot.

> **Production war story: the cache that lived forever.** A well-meaning engineer set menu cache expiry to 24 hours "to save RU/s". Spice Route Kitchen ran out of paneer at 19:00 and marked paneer dishes unavailable. Customers kept ordering them until midnight, and the restaurant had to cancel 140 orders. **Lesson:** cache duration is a **business decision**. Use tag-based invalidation on menu changes, and keep availability data short-lived.

## Interview corner

**1. Your service scales out but latency still goes up under load. Where do you look?**
At the shared bottleneck behind it, usually the database: connection counts, worker limits, locks, hot partitions. Use Little's Law: concurrency = arrival rate × latency, so rising latency multiplies held resources. Cap replicas and pool sizes to the database's limits, add caching and read replicas, and queue the expensive work.

**2. Explain RTO and RPO and how they shape a multi-region design.**
RTO is how long you can be down; RPO is how much data you can lose. Tight RTO pushes you toward warm standby or active-active; tight RPO pushes you toward synchronous or fast asynchronous replication, and toward single-writer designs with quick failover for critical data.

**3. What's an error budget, and how does it change team behaviour?**
It's the share of failures the SLO allows (for 99.9%, 0.1%). While budget remains, teams ship and experiment; when it's spent, they focus on reliability. It turns "speed vs stability" from an argument into a data-driven policy.

**4. How do you prevent a cache stampede?**
Request coalescing (one rebuild per key), jittered expiry, early background refresh, and never flushing the whole cache in production. In .NET, HybridCache gives you coalescing out of the box.

**5. How would you prove a system can survive a region failure?**
Run a game day: write a hypothesis, fail the region in a controlled way (Chaos Studio, failover drills), measure against RTO and RPO, fix what you find, and repeat regularly. Untested failover is hope.

More scale, reliability and cost questions, with follow-ups, are in the [Junior and mid-level](#services-interview-junior), [Senior](#services-interview-senior) and [Principal](#services-interview-principal) interview banks.

## Epilogue: SwiftBite at 10 million

On the night of SwiftBite's 10-millionth customer, Maya walks through the office, now three floors, and stops at a whiteboard nobody has erased since launch day. On it is the very first architecture diagram: one box labelled **SwiftBite.Web**, one cylinder labelled **SQL**.

> **Maya:** "You know what? That was the right design. For 100 users."
>
> **Dev:** "And this?" (He points at the wall-sized diagram next to it: two regions, eight services, a gateway, queues, topics, caches.)
>
> **Maya:** "This is the right design for 10 million. Each box is here because something broke without it."

Here's the whole journey in one table:

| Chapter | The crisis | The lesson |
|---|---|---|
| [1](#services-monolith) | A report query locked the Orders table | Start with a monolith, but know its tipping points |
| [2](#services-breaking-monolith) | 40 engineers, one codebase, one bug took down checkout | Find bounded contexts; modular monolith first; strangle, don't rewrite |
| [3](#services-data) | A renamed column broke another team's service | Each service owns its data; share through APIs and events |
| [4](#services-observability) | 12 services logged errors and nobody could connect them | Correlation IDs and distributed tracing from day one |
| [5](#services-resilience) | Ananya was charged twice | Idempotency, smart retries, circuit breakers, sagas and the outbox |
| [6](#services-messaging) | Notifications being down blocked checkout | Prefer events over synchronous chains |
| [7](#services-gateways) | Chatty apps, scrapers and nine copies of auth | One front door: gateway, BFFs, rate limits, central auth |
| [8](#services-compute) | A hosting zoo and a growing bill | Pick compute per workload with clear rules |
| [9](#services-deployments) | A Friday deploy broke Android payments | Progressive delivery, feature flags, fast rollback |
| [10](#services-security) | A leaked password and a public storage account | No secrets, private networks, guardrails |
| 11 | 15× traffic, then a regional outage | Do the maths, cache wisely, level load, go multi-region, test failure, watch cost per order |

> **Aha!** Notice the pattern: **no chapter's solution came before its problem.** That's the real lesson of service-based architecture. Microservices aren't a goal. They're a set of answers, and you should only adopt each answer when you actually have its question.

You've now walked the whole road from monolith to microservices on Azure. Time to prove it. Head to the interview bank and test yourself: start with [Junior and mid-level](#services-interview-junior), work through [Senior](#services-interview-senior), and finish with the scenario-heavy [Principal and architect](#services-interview-principal) round.

## Check your understanding

1. At the innings break, 900 checkouts per second each spend 1.5 seconds on the server. How many are in flight, and what happens to that number if latency climbs to 4 seconds?

<details><summary>Answer</summary>

900 × 1.5 = **1,350**. At 4 seconds it's **3,600**: nearly three times as many threads and connections held, which is the death spiral.

</details>

2. Why is `maxReplicas` described as a database protection limit, not just a cost cap?

<details><summary>Answer</summary>

Each replica brings its own connection pool. `maxReplicas × Max Pool Size`, added up across every app sharing the database, must stay below what the database can serve. Above it, more replicas mean slower queries, not more throughput.

</details>

3. During a peak, someone proposes flushing Redis to fix stale promo prices. What do you do instead?

<details><summary>Answer</summary>

Invalidate only the affected keys or tags (for example by restaurant), and rely on checkout re-pricing from the source of truth. A full flush at peak triggers a stampede, as at 20:51.

</details>

4. Menus and orders both need to survive a regional outage. Which pattern would you choose for each, and why?

<details><summary>Answer</summary>

Menus: active-active, because they're read-heavy and last-writer-wins is acceptable. Orders and payments: a single writer with a SQL failover group, because two regions writing the same order risks split brain and double charges.

</details>

5. Checkout's SLO is 99.9% over 30 days with about 18 million checkouts. By day 20, 17,500 checkouts have failed. What should happen next?

<details><summary>Answer</summary>

The budget of 18,000 is almost spent with ten days left. Under the error-budget policy, risky releases freeze and the team spends its time on reliability until the budget recovers.

</details>

## Key takeaways

- **Do the napkin maths:** users → orders → peak minute → requests. Then use **Little's Law** (L = λ × W) to find where queues will form.
- **The database breaks first.** Cap replicas and connection pools to its limits; use read replicas, Hyperscale, read models and good partition keys.
- **Cache in layers**, decide cache durations as business rules, and protect against stampedes; never flush everything at peak.
- **Level load with queues**, shed browsing before checkout, and return 429 with `Retry-After` when you must say no.
- **Zones are cheap insurance; regions are an architecture.** Choose a multi-region pattern per data type, from RTO and RPO.
- **SLOs and error budgets** turn reliability into a shared, measurable agreement; alert on burn rate.
- **Test load and failure before reality does:** Azure Load Testing in CI, Chaos Studio and game days for failover.
- **Degrade gracefully** with a feature-flag ladder.
- **Cost per order** is the north-star cost metric; tags, budgets, right-sizing, scale-to-zero and commitments keep it falling.

## Sources

- Microsoft Learn: Azure Well-Architected Framework (all five pillars). https://learn.microsoft.com/en-us/azure/well-architected/
- Microsoft Learn: Reliability, design for multi-region and availability zones. https://learn.microsoft.com/en-us/azure/reliability/
- Azure Architecture Center: Queue-Based Load Leveling, Throttling and Cache-Aside patterns. https://learn.microsoft.com/en-us/azure/architecture/patterns/
- Azure Architecture Center: Mission-critical baseline architecture. https://learn.microsoft.com/en-us/azure/well-architected/mission-critical/
- Microsoft Learn: Scaling in Azure Container Apps (KEDA scale rules). https://learn.microsoft.com/en-us/azure/container-apps/scale-app
- Microsoft Learn: HybridCache library in ASP.NET Core. https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid
- Microsoft Learn: Azure SQL Database Hyperscale; failover groups overview. https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db
- Microsoft Learn: Partitioning and horizontal scaling in Azure Cosmos DB; conflict resolution with multi-region writes. https://learn.microsoft.com/en-us/azure/cosmos-db/partitioning-overview
- Microsoft Learn: Azure Front Door routing methods and health probes. https://learn.microsoft.com/en-us/azure/frontdoor/routing-methods
- Microsoft Learn: Azure Load Testing documentation. https://learn.microsoft.com/en-us/azure/load-testing/
- Microsoft Learn: Azure Chaos Studio fault and action library. https://learn.microsoft.com/en-us/azure/chaos-studio/chaos-studio-fault-library
- Microsoft Learn: Feature management in Azure App Configuration. https://learn.microsoft.com/en-us/azure/azure-app-configuration/concept-feature-management
- Microsoft Learn: Cost Management + Billing; Azure Reservations; Azure savings plan for compute. https://learn.microsoft.com/en-us/azure/cost-management-billing/
- FinOps Foundation: FinOps framework and unit economics. https://www.finops.org/framework/
- Google, *Site Reliability Engineering* and *The Site Reliability Workbook*: SLOs, error budgets, burn-rate alerting, postmortems. https://sre.google/books/
- John D. C. Little, "A Proof for the Queuing Formula: L = λW" (1961).
- Sam Newman, *Building Microservices* (2nd edition), chapters on scaling and resiliency.
