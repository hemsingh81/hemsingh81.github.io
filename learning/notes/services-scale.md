---
title: Chapter 11 · Scale, reliability and cost
track: Services
date: 2026-12-01
summary: On the night of the cricket final, SwiftBite's traffic jumps fifteen times and then a whole region stops working. The team learns capacity maths, caching, queues, two-region design, SLOs, load and chaos testing, reduced modes and FinOps (managing cloud cost).
---

The players leave the field for a break. Half a city stands up, takes out its phone and wants a pizza, all in the same minute. After this page, you can calculate such a minute on a napkin and find the part that breaks first. You can also decide what may switch off, so that dinner still arrives.

## Learning objectives

After reading this page, you'll be able to:

- Estimate peak load with simple maths
- Protect databases with caching and queues
- Plan for the loss of a whole Azure region
- Set reliability goals and test them
- Keep cloud cost under control

## In short

Microservices do not scale (handle more load) by themselves. They give you **pieces you can scale separately**. Then you still have to:

- do the maths;
- cache (keep copies of) the right things;
- protect your databases;
- plan for a whole region going down;
- keep the bill under control.

In this last chapter SwiftBite reaches 10 million users and survives its biggest night. Traffic is 15 times normal, and then a region fails.

You will leave with:

- quick capacity maths;
- a caching plan;
- a two-region Azure design;
- SLOs (reliability targets) with error budgets;
- load and chaos testing in CI (automatic build checks);
- a plan for running in a reduced mode;
- **cost per order**, the number the whole company watches.

> **Related tracks:** [Observability and SRE: Ch 4 · SLIs, SLOs, SLAs and error budgets](#sre-slos);
> [Azure Infrastructure: Ch 8 · Cloud economics and cost optimisation architecture](#az-cost);
> [Kubernetes and AKS: Ch 9 · Autoscaling pods, nodes and events](#k8s-autoscaling).

## Words you need

| Word | Simple meaning |
|---|---|
| Scale out | Add more copies of a service |
| Replica | One running copy of a service or database |
| Latency | How long one request takes |
| Cache | A fast store of copies, so you do not ask the database again |
| Connection pool | A set of open database connections that requests share |
| Queue | A waiting line of messages |
| Region | A group of Azure data centres in one area |
| Availability zone | A separate data centre inside one region |
| Failover | Switching to the backup when the main one fails |
| RTO | How long you are allowed to be down |
| RPO | How much recent data you are allowed to lose |
| SLO | A reliability target, such as 99.9% success |
| Error budget | How much failure the target still allows |
| Load test | Sending fake traffic to see what breaks |
| Chaos test | Breaking something on purpose to see what happens |

## The crisis

### 18:30: "It's just a cricket match"

It is the final of the Lakeview Premier League: the **Lakeview Lions** against the **Harbour City Hawks**. Half the city is watching. Marketing has a plan: "Order during the innings break and get free delivery." Nobody tells engineering until 17:45.

At 17:45 the email arrives for Ritu with the subject line "Small promo tonight". She reads it twice. Then she opens the capacity dashboard.

She finds what every SRE (site reliability engineer) fears before a big night: nothing. There is no forecast, no load test and no plan. There is only a calm green screen, and three hours until the innings break. She walks to the marketing desk.

> **Ritu:** "How much extra traffic are we expecting?"
>
> **Marketing lead:** "Hard to say. Maybe double?"
>
> **Ritu:** "Maybe double. Okay."

SwiftBite now has **10 million registered users**. The design looks nothing like Chapter 1. It has separate services, events on Service Bus, a gateway, Container Apps and private networking. Everyone feels confident. Too confident.

### 20:42: the innings break

The first innings ends. In 90 seconds, order attempts go from 60 per second to **900 per second**. That is not double. That is **fifteen times**.

- **20:43.** Catalog is fine. Menus come from the cache. Ritu relaxes.
- **20:44.** Ordering's Container App grows from 6 replicas to 40 in about two minutes. Good. But...
- **20:45.** ...40 replicas × a connection pool of 100 = up to **4,000 connections** to the Ordering database. The Azure SQL tier allows far fewer workers at the same time. Requests start to wait in a queue *inside the database*. Checkout latency goes from 400 ms to 9 seconds.
- **20:46.** The mobile app gives up after 10 seconds and tries again. Each retry is a new checkout. (Chapter 5's idempotency keys, which make repeats safe, stop double charges. But the extra load is real.)
- **20:48.** Delivery's dispatch consumer (the program that reads orders from the queue) falls behind. 18,000 orders wait for a rider. Riders stand outside restaurants and look at empty screens.
- **20:51.** Somebody empties the Redis cache "to fix old promo prices". Every menu request now goes to Cosmos DB at once. Catalog starts to return 429 (too many requests) errors.
- **21:05.** The innings break ends. Traffic drops. The team can breathe again.

### 21:20: then the region goes down

At 21:20, the Azure region that runs SwiftBite's production system has a network problem. It is not SwiftBite's fault. And it is not Azure's fault that SwiftBite has **no second region**. Everything is in one place.

- **21:20 to 22:07.** SwiftBite is completely down for **47 minutes**. Orders in progress are stuck. Riders do not know where to go. Restaurants cook food that nobody can follow.

The next morning, Meera stands in front of the whole engineering team.

> **Meera:** "We spent two years building microservices so we could scale. Last night we scaled the wrong thing and overloaded another. We emptied our own cache. Then we lost the only region we had. Nobody did anything stupid. We just never did the maths, and we never practised failing."

Anita writes three questions on the board:

1. **How much load can we actually take, and where does it break first?**
2. **What happens when a whole region disappears?**
3. **How do we know we're good enough, and what does it cost us?**

This chapter answers all three.

## The concept in plain English

### Four words everyone mixes up

| Word | Plain English | Question it answers | SwiftBite example |
|---|---|---|---|
| **Scalability** | Handle more load by adding resources | "Can we take 15x traffic?" | Ordering goes from 6 to 40 replicas |
| **Elasticity** | Add *and remove* resources automatically as load changes | "Do we shrink back after the match?" | Back to 6 replicas by 23:00, so we do not pay for 40 all night |
| **Availability** | The share of time the system works for users | "Is checkout up right now?" | 99.9% of checkout attempts succeed this month |
| **Reliability** | The system does the right thing, every time, over a long time | "Does it keep working correctly?" | Orders do not get lost, copied or stuck |
| **Resilience** | Living through failures and recovering quickly | "When something breaks, do we bend or break?" | When Notifications is down, checkout still works (Chapter 6) |
| **Durability** | Saved data is not lost | "Is Geeta's paid order still there after a crash?" | The order is in SQL with a geo-replica (copy in another region) |

> **Aha!** Cricket night had two failures. First a **scalability** failure: the database could not keep up. Then an **availability** failure: there was only one region. The resilience patterns from Chapters 5 and 6 did work: no double charges, no lost orders. That is why the night was bad, but not a disaster.

**The everyday analogy:** think of a wedding caterer (a food supplier).

- *Scalability* is feeding 600 guests instead of 60.
- *Elasticity* is sending the extra cooks home when the dancing starts, so you do not pay them until morning.
- *Availability* is the food table being open.
- *Reliability* is every plate holding the right dish.
- *Resilience* is serving cold starters when an oven breaks.

But a caterer knows the number of guests a week before. SwiftBite learned its number at 20:42.

> **Boundary check:** one of these words does not give you the next one. A system can be available but not reliable (always up, but sometimes charging twice). It can be durable but not available (every order safe in SQL, but nobody can place a new one). Say which property you mean.

### Capacity planning on a napkin

You do not need advanced study to plan capacity. You need a napkin (quick rough maths) and honest numbers. Here is SwiftBite's napkin after the incident.

**Step 1: from users to orders.**
- 10 million registered users. About 1.5 million use the app on a normal day.
- About **600,000 orders** on a normal day.
- Dinner peak: about 35% of orders come between 19:00 and 21:00. That is 210,000 orders in 7,200 seconds ≈ **29 orders per second**.
- The busiest minute is about twice the peak average: **≈ 60 orders per second**. That is the "normal peak".

**Step 2: from orders to requests.**
- Each order comes with other actions: search, menus, cart updates, then order tracking. About **50 API requests per order**.
- Normal peak at the edge (the front entry point): 60 × 50 ≈ **3,000 requests per second**.

**Step 3: the special event.**
- Cricket final, innings break: **15 × normal peak** ≈ 900 orders/second and ≈ 45,000 requests/second, for about 20 minutes.

**Step 4: the riders.**
- About 80,000 riders are online at peak. Each sends a GPS location every 5 seconds: 80,000 ÷ 5 = **16,000 location events per second** into Event Hubs. That number decides how many partitions (parallel lanes) Delivery needs. Check the current limits for one partition.

> **Try this yourself:** do the same quick maths for your system:
>
> daily active users → transactions per day → share in the peak hour → busiest minute → requests per transaction.
>
> Most teams have never written these five numbers down. Writing them down is half of capacity planning.

**The everyday analogy:** a station manager before a festival weekend does not count every passenger. She asks how many people usually travel, what share leave on Friday evening, and how many fit in one carriage. Then she adds carriages **before** Friday, not during it. The quick maths asks the same three questions: how many people, how much work each one causes, and how close together they arrive.

> **Boundary check:** quick maths gives you the rough size, not the exact number. It answers "6 replicas or 60?", never "38 or 41?".

### Little's Law: the most useful equation you'll ever learn

**Little's Law** says:

> **L = λ × W**
> Things in the system = arrival rate × time each thing spends in the system.

Think of a coffee shop. 2 customers arrive each minute, and each stays 5 minutes. On average there are 2 × 5 = **10 customers** in the shop. Do you want fewer people inside? Serve them faster (lower W) or turn some away (lower λ).

Now SwiftBite:
- Arrival rate (λ) at the innings break: 900 checkouts per second.
- Time per checkout on the server (W): 1.5 seconds. It calls Payments, saves the order and publishes an event.
- Checkouts in progress at the same time (L): 900 × 1.5 = **1,350**.

Say one Ordering replica can easily handle about 100 requests at the same time. Then you need **at least 14 replicas** just for checkout, plus some spare (headroom). Easy.

But the maths also shows this: **each checkout in progress holds a database connection for part of that time.** 40 replicas with a pool of 100 means up to 4,000 possible connections. The database is the real limit. Little's Law shows where the waiting line will form: **at the part with the smallest capacity**.

> **Aha!** When latency goes up, W goes up. So L goes up. So more connections are held, and latency goes up even more. SwiftBite was caught in this circle at 20:45. Little's Law explains why "the system was fine, then suddenly it was not".

Here is the circle as a picture. Every arrow makes the next box worse:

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

A full coffee shop turns people away at the door. But software has no door you can see. So requests wait silently in thread pools and connection pools until they time out.

> **Boundary check:** Little's Law is true for averages over a calm, stable period. It tells you how many requests are in progress on average, not in the worst second. It also does not tell you what they are waiting for. Use it to choose sizes, then prove it with a load test.

**Edge cases and exceptions:**

- **An overloaded system never settles.** If requests arrive faster than you can handle them for a long time, L keeps growing. The formula just says "more". That was 20:45. A bigger pool is not the answer. The answer is to put work in a queue or to refuse some work (shedding).
- **Every resource has its own L.** A checkout holds a place on a replica for 1.5 seconds, but a database connection for maybe only 0.3 seconds. 900 × 0.3 = 270 connections, which is fine. But if the database slows and W for that connection grows to 4 seconds, the same formula says 3,600.

> **Mini-challenge:** After the fixes, checkout takes 0.6 seconds on the server instead of 1.5. Marketing promises that the next final will bring 1,200 checkouts per second. Each replica handles 100 requests at the same time. Do you need more or fewer replicas than on match night?
>
> <details><summary>Answer</summary>
>
> L = 1,200 × 0.6 = **720** checkouts in progress. So you need at least **8 replicas**, plus spare. That is fewer than the 14 needed at 900 per second and 1.5 seconds.
>
> </details>

### Add up the demand on shared parts

A shared dependency is something many services use, such as a database, a login service, a network link or a supplier. Each team can size its own service well, while the shared part is far too small.

Say three SwiftBite services each plan 400 calls a second to one payment database service. The numbers are for illustration. Together that's 1,200 calls a second. If it can finish 900, then 300 more wait every second. After ten minutes, 180,000 calls are queued. Retries make it worse.

Make one table of shared parts. For each, list its measured limit, its owner, and every caller's peak demand. Add the calls made per user action, not just the number of users. Include suppliers and fixed quotas, which you can't raise on the day.

Then decide in advance: raise the limit, cache, queue the less urgent work, or give each caller a budget.

To check it, load test all the big callers at the same time. Watch waiting time at the shared part, because each caller's own dashboard can look healthy.

### Scale up vs scale out, and why stateless matters

| | Scale up (vertical) | Scale out (horizontal) |
|---|---|---|
| **What** | Bigger machine: more CPU and memory | More machines or replicas |
| **Limit** | The biggest size available | Mostly how well your app shares the work |
| **Downtime** | Often needs a restart | Usually none |
| **Failure** | One big thing that can fail | Many small things; one can fail safely |
| **Best for** | Databases, some systems that keep data | Web APIs and workers that keep no data of their own |

Scaling out only works if any replica can serve any request. So services must be **stateless** (they keep no user data in their own memory):
- **No user session in memory.** Say Geeta's cart is in replica 3's memory. Her next request goes to replica 7, and her cart is gone. Keep carts in **Redis** or the database, or carry the data in the token.
- **No local files** that other replicas need. Use Blob Storage.
- **Do not depend on sticky sessions** (always sending a user to the same replica). They spread load unevenly. They also make scaling in and failover difficult.

**The everyday analogy:** a busy roadside restaurant with one head cook can buy a bigger oven (scale up). Soon there is no bigger oven to buy. Hiring four more cooks (scale out) has no such limit. But it only works if every cook reads the order slips on the rail, not memory. A cook who privately remembers "table 7 wants extra chilli" is like a sticky session that will fail one day.

> **Boundary check:** scaling out helps only the layer you scale. Forty Ordering replicas still share one database, one Redis and one payment provider. So the slowest point moves, but does not go away. Scaling up is still useful too: for the Ordering database it was the quickest fix that night.

**Edge cases and exceptions:**

- **Scaling in cuts work off.** When autoscale removes a replica, the requests and background tasks on it stop. Handle the shutdown signal, finish the current requests, and make jobs safe to repeat (idempotent).
- **Hidden data lives in small helpers.** A rate limiter kept in memory, or a local "last notified" time, behaves differently with 40 replicas than with 6. Move anything that must be shared into Redis or the database.

### Caching at every layer

The fastest request is the one that never reaches your service. Caching works like the **layers of an onion**. Each layer answers what it can, and only the rest go deeper.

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
| Restaurant photos, logos | Yes, at the edge | Days | They rarely change, and there are very many requests |
| Menus | Yes | Minutes | Read all the time; a menu edit can wait 2 minutes |
| Restaurant open/closed | Carefully | Seconds | Ordering from a closed restaurant is a bad experience |
| Prices and promotions | Carefully | Short, and **validate at checkout** | Show cached prices, but calculate the final price from the source of truth (the main data) |
| Cart | Not a cache: it is **state** (real data) | Until checkout | Store it in Redis with persistence (saved to disk) or in the database; losing it loses money |
| Order status | No, or very short | Seconds | Users expect live status |
| Rider location | No | n/a | It is a flow of events (Event Hubs), not a cache |
| Search results for popular queries | Yes | Short | "pizza near me" is asked thousands of times |

> **Why Redis for carts, and not Cosmos DB?** Both find a cart by one key in a few milliseconds. The difference is the promise. Cosmos DB says yes when several copies are on disk. Redis says yes first and copies later, so a crash can lose the last changes, even with persistence. A cart for one hungry evening can carry that. **I'd change when** people fill a cart for days, or a lost cart costs a customer. [Duel in detail](#why-redis/h-redis-or-cosmos-db)

**A worked example.** At the innings break, there are ten thousand menu views for Spice Route Kitchen. The hit rates (share answered by that layer) are illustrative:

| Layer | Requests arriving | Hit rate (illustrative) | Passed deeper |
|---|---|---|---|
| App cache | 10,000 | 40% | 6,000 |
| Front Door edge | 6,000 | 70% | 1,800 |
| APIM cache | 1,800 | 50% | 900 |
| In-memory in Catalog | 900 | 60% | 360 |
| Redis | 360 | 95% | 18 |
| Cosmos DB | 18 | | |

No layer does the whole job alone. But 10,000 views become only 18 database reads.

> **Boundary check:** caching helps data that is read often and can be shared. It does little for writes, for answers that differ for each user. It also does little for values that must be exact at the moment of use, such as price and stock at checkout.

**Edge cases and exceptions:**

- **Personal data in a shared layer.** An edge or gateway cache might not check who is asking. Then it can show Geeta's order history to Raju. Cache only public answers in shared layers. For anything personal, keep a separate copy for each user, or do not cache it.
- **Lookups that always miss.** A request for a restaurant that does not exist misses every layer, every time. A bot can use this to overload the database ([cache penetration](#sd-caching/h-7-failure-mode-2-cache-penetration)). Cache "not found" answers for a short time too.

#### The cache stampede (and how to stop it)

At 20:51, someone emptied Redis. Every popular menu key disappeared at the same moment. Thousands of requests then ran to Cosmos DB together to rebuild the same entries. That is a **cache stampede** (also called a thundering herd or dog-piling).

There are three defences:
1. **Request coalescing** (joining requests): when 1,000 requests miss the same key, only **one** goes to the database. The other 999 wait for its result.
2. **Jittered expiry** (random lifetime): do not give every key exactly 300 seconds. Use 270 to 330, so keys do not all expire together.
3. **Early refresh:** update popular keys in the background, a little *before* they expire.

> **Watch out!** "Empty the whole cache" is a production change, not a quick fix. Remove only the keys that are wrong. Emptying everything at peak time causes your own outage.

Here is request coalescing on one Catalog replica, just after a popular key expires:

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

> **Boundary check:** request coalescing works **inside one process** only. HybridCache makes sure one replica sends one rebuild for each key. But 20 replicas can still send 20 rebuilds at the same moment. That is usually fine (20 is not 20,000). For keys that are very costly to build, add early refresh or a short distributed lock (a lock shared by all replicas). More detail: [System Design: the cache stampede](#sd-caching/h-6-failure-mode-1-the-cache-stampede-thundering-herd).

> **Mini-challenge:** Run 20:51 again with the new setup. There are 20 Catalog replicas, HybridCache keeps a local copy for 30 seconds, and someone empties Redis by mistake. About how many Cosmos DB reads does the Spice Route Kitchen menu key cause in the next minute?
>
> <details><summary>Answer</summary>
>
> For up to 30 seconds, almost none, because each replica still serves its own local copy. When those copies expire, each replica misses Redis once. It joins its own callers into one read. So there are about **20 reads**, or fewer if the first replicas have already put the menu back into Redis. Without protection, it was thousands.
>
> </details>

### Queue-based load levelling: the restaurant ticket rail

A busy restaurant kitchen does not let 200 waiters shout orders at the cook at the same time. Orders go on a **ticket rail** (a line of paper slips). The cook works through them at a steady speed. The rail holds the rush.

That is **queue-based load levelling** (using a queue to smooth sudden traffic). Chapter 6 built the queues. Here is why they matter for scale:
- Checkout accepts the order, saves it, and puts an `OrderPlaced` message on a queue. It returns **202 Accepted** with a tracking link.
- Dispatch reads from the queue as fast as it can, and **adds replicas based on queue length**.
- A sudden rush becomes a **longer queue for a few minutes**, not a crashed service.

There are two related ideas:
- **Throttling and admission control** (limiting what you let in). Sometimes you really cannot keep up. Then say "not now" early with **429 Too Many Requests** and a `Retry-After` header. Do not accept work that will fail later. For example, Raju reads "Busy, please try again in a moment", and does not wait at a dead screen.
- **Prioritisation:** if you must drop some load, drop **browsing** before **checkout**. A slow menu costs a little. A failed payment costs a customer.

**A worked example.** For one minute, orders arrive 150 per second faster than workers can process them. The queue grows by 9,000 messages. Then more workers start and process, say, 40 per second more than arrive.

"9,000 orders in a queue?" Amit asks. "That sounds like a disaster."

"9,000 ÷ 40 = 225 seconds," Ritu says. "That's just under four minutes. And nobody sees an error."

You will meet this queue again when the final is played a second time.

> **Boundary check:** a queue smooths **short rushes**, not a lasting shortage. If work arrives faster than you can handle it for hours, the queue just grows until messages expire or customers give up. It also changes your promise. The customer hears "accepted", not "done". So the app must show progress and handle a failure that happens later.

**Edge cases and exceptions:**

- **Very old messages can be worse than lost ones.** A dinner order sent out 50 minutes late means cold food and a refund. Set a time-to-live (expiry time). Alert on the age of the oldest message as well as the count. Decide what happens to expired orders.
- **More consumers can overload the next layer.** Thirty workers reading fast hit the database as hard as checkout did. Limit the workers' `maxReplicas` from the database budget too. For the deeper theory, see [load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control).

### Scaling the data tier: where the real limits live

Stateless services scale out easily. **Databases do not.** That is why the database almost always breaks first.

| Technique | What it does | Azure | SwiftBite use |
|---|---|---|---|
| **Scale up** | Bigger database tier | Azure SQL vCores, Cosmos DB RU/s | A quick win, but it has a limit |
| **Read replicas** | Send reads to copies | Azure SQL read scale-out (`ApplicationIntent=ReadOnly`), Hyperscale named replicas, geo-replicas | Order history and Partner Portal reports read from replicas |
| **Hyperscale** | Storage and compute grow separately; fast scale-up; many replicas | Azure SQL Hyperscale | Ordering's write database |
| **CQRS read models** | A separate store built for reading (Chapter 3) | Cosmos DB, Redis | Menus and order tracking |
| **Sharding** | Split data across several databases by a key | Elastic database tools, or routing in the app | If one city grows too big for one database, shard Ordering by city |
| **Partitioning** | The database spreads data by a partition key | Cosmos DB | Catalog by `/restaurantId`, tracking by `/orderId` |
| **Connection pooling discipline** | Limit the total connections of all replicas | Pool size × max replicas ≤ what the database can take | Pool of 20, max 60 replicas, plus a queue in front |
| **Autoscale throughput** | Capacity grows and shrinks with load | Cosmos DB autoscale RU/s | Catalog scales up for match night, down after |

> **Why Hyperscale for Ordering, and not sharding?** One order changes several tables together, and that's easy in one database. Hyperscale grows to 128 TB, and named replicas take the reads away. After sharding, each question over all restaurants must ask every part. One limit stays: a single primary takes all writes. **I'd change when** the largest size can't take the writes, and faster queries no longer help. [Duel in detail](#why-sql/h-read-replica-or-sharding)

**The everyday analogy:** a bank branch on salary day. You can add greeters at the door (app replicas) all day. But only four counters can touch the safe. Read replicas are counters that show balances but take no money in. Sharding is a second branch for surnames M to Z.

> **Boundary check:** read replicas and read models help only reads, and they are a little behind the main database (lag). Sharding helps writes. But every query, report or transaction across shards then becomes a big job.

**Edge cases and exceptions:**

- **Replica lag breaks "read your own writes".** Geeta pays and the app opens "My orders". The list comes from a replica that is one second behind. Her order is missing, so she taps "pay" again. Read a customer's own new writes from the main database (or show the order from the checkout response). Use replicas for older history.
- **Connections are shared.** Add up `maxReplicas × Max Pool Size` for **every** app that connects to the database. This includes the checkout API, the order-intake worker and the report job. Compare the total with the database's limit.

#### Hot partitions: the busiest-shelf problem

A Cosmos DB container is split into physical partitions. Each partition can only do a certain amount of work. You may choose a partition key (the field used to split the data) that sends most traffic to **one** value.

Then that one partition is overloaded ("hot") while the others do nothing. It is like a supermarket where every customer wants the same shelf.

SwiftBite's first tracking design used `/city` as the partition key. Lakeview has 70% of orders. On match night, the Lakeview partition reached its limit and returned 429s, while other cities' partitions were almost idle.

| Partition key choice | Good? | Why |
|---|---|---|
| `/city` | No | Most traffic is in one city: hot partition |
| `/status` | No | Only a few values; "Delivering" is always hot |
| `/orderId` | Yes, for tracking | Millions of values, evenly spread, and reads are per order |
| `/restaurantId` | Yes, for menus | Many values; reads are per restaurant |
| `/customerId` | Yes, for order history | Reads are "my orders" |

> **Aha!** A good partition key has **many different values**, spreads **writes** evenly, and matches your **most common query**. If your most important query must ask every partition, it will be slow and costly at scale.

> **Boundary check:** a key with many values spreads load across partitions. But it cannot split one hot **item** or one hot logical partition. Suppose one restaurant's menu gets thousands of reads a second. `/restaurantId` still sends all of them to one place. The fix there is caching, not a different key. Physical partitions also have speed and storage limits, so check the current Cosmos DB limits. More detail: [partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests).

> **Mini-challenge:** Delivery wants a dashboard of "all active orders in Lakeview right now". The tracking container is partitioned by `/orderId`. Vivek suggests going back to `/city`. What do you do?
>
> <details><summary>Answer</summary>
>
> Keep `/orderId`. It serves the busiest path: millions of tracking writes and reads, each for one order. The dashboard asks a different kind of question, so give it its own read model. The change feed (a list of data changes) fills a small container or a Redis view built for the dashboard. For a quiet internal screen, a query across all partitions now and then may even be fine.
>
> </details>

### Availability zones vs regions

| | Availability zones | Regions |
|---|---|---|
| **What** | Separate data centres (power, cooling, network) inside one region | Separate areas of the world, far apart |
| **Protects against** | A data centre failure | A problem in a whole region (like 21:20 on match night), regional disasters |
| **Latency between them** | Very low | Higher, depends on distance |
| **Data replication** (copying) | Usually synchronous (the write waits for the copy), so no data loss | Usually **asynchronous** (copied later), so a little data loss is possible |
| **Effort** | Often one setting ("zone redundant") | A whole design: routing, data, failover, testing |
| **Cost** | Modest | About double the infrastructure, plus replication traffic |

**Simple rule:** use availability zones for everything that supports them. That is cheap protection. Add a second region when a regional outage would cost the business more than running and testing two regions. For example, 47 minutes on a quiet Tuesday morning would hurt SwiftBite a little. It lost 47 minutes on its biggest night, so its answer is clear.

**The everyday analogy:** one hospital with three buildings on one site, each with its own generator. Compare that with a second hospital in another city. A fire in one building? Patients are moved across the car park. A flood across the whole city? You need ambulances, copied records and staff who have practised the drive.

> **Boundary check:** zone redundancy protects only what you set up for it. A zone-redundant app that uses a single-zone cache is a single-zone system. Zones share the region's control plane (the management layer) and some regional services. So a problem across the region, like 21:20, takes all zones down together. Data moving between zones has been free since May 2024; between regions you still pay.

**Edge cases and exceptions:**

- **"Zonal" is not "zone-redundant".** A zonal resource is fixed to one zone. A zone-redundant one is spread across zones. Check each resource, because a mix of both is common.
- **A lost zone needs spare capacity in the others.** Say you run three zones at 70% and one fails. The other two must take its share. Choose `minReplicas` so that two zones can serve the peak.

### Multi-region patterns, RTO and RPO

Two acronyms first:
- **RTO (recovery time objective):** how long you are allowed to be down. "Back within 15 minutes."
- **RPO (recovery point objective):** how much data you are allowed to lose. "At most the last 60 seconds of changes."

| Pattern | How it works | RTO | RPO | Cost | Complexity |
|---|---|---|---|---|---|
| **Backup and restore** | Restore from backups into another region | Hours | Since the last backup | Lowest | Low |
| **Pilot light** | Data is copied; very few servers in region B, made bigger during failover | Tens of minutes to hours | Minutes or less | Low | Medium |
| **Warm standby** | A smaller but working copy runs in region B | Minutes | Seconds to minutes | Medium | Medium |
| **Active-passive (hot)** | A full copy in region B, ready, but not taking traffic | Minutes | Seconds | High | Medium-high |
| **Active-active** | Both regions serve real traffic all the time | Near zero for stateless paths | Depends on data design | Highest | Highest |

Here are the same five patterns on two scales (cost and speed). Their positions are estimates read from the table, not measurements:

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

> **Watch out!** Active-active for stateless services is easy. Active-active for **writes** is hard, because two regions can change the same data at the same time. Decide for each type of data, not for the whole system.

**The everyday analogy:** how to get back into your house. Backup and restore is a locksmith's phone number on the fridge. Pilot light is a spare key with a neighbour. Warm standby is a furnished flat across town that you check every month. Active-active is two homes that you really live in. The more you pay, the faster you are back inside.

**A worked example: SwiftBite decides for each type of data.**

| Data | RTO | RPO | Pattern chosen |
|---|---|---|---|
| Menus and tracking | Near zero | Seconds | Active-active, Cosmos DB in both regions |
| Orders and payments | 15 minutes | Under 1 minute | One writer, SQL failover group (a standby that can take over), hot standby |

> **Boundary check:** with asynchronous replication, RPO is not a promise. It is the usual lag, and lag can grow during the very failure you are recovering from. RTO is only real after you have measured it in a drill (a practice run). The full list of options is in [System Design · Ch 11](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof).

**Edge cases and exceptions:**

- **Split brain.** Region A cannot be reached but is not dead. Both regions accept writes for the same orders, so you get two different truths. Designs with one writer avoid this. The failover runbook (step-by-step guide) must stop the old main database from taking writes ([who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button)).
- **Hidden single-region dependencies.** A pipeline agent pool, a DNS zone, a Key Vault or the status page: any of them may exist only in region A. List them before a drill finds them for you.

### SLIs, SLOs, SLAs and error budgets

After match night, Anita asks a simple question: "How reliable do we **need** to be?" The answer needs three terms:

| Term | Plain English | SwiftBite example |
|---|---|---|
| **SLI** (indicator) | A measurement of what users experience | % of checkout requests that succeed in under 2 seconds |
| **SLO** (objective) | Your own target for that measurement | 99.9% of checkouts succeed in under 2 s, over 30 days |
| **SLA** (agreement) | A promise to customers or partners, usually with a penalty | Partner Portal: 99.5% monthly availability for restaurant partners |

Your SLO should be **stricter** than any SLA you sign. Then you notice trouble before you owe anyone money. For example, SwiftBite promises its partners 99.5%, so its own target for the portal must be higher.

**In plain English:** an SLI is what you measure. An SLO is the score you aim for. An SLA is the score you promised someone, with money at risk.

**The everyday analogy:** how punctual a railway is. The SLI is "share of trains that arrive within five minutes of the timetable". The SLO is the railway's own target. The SLA is the refund rule printed on your ticket. No railway tries to have every train on time. It decides how late is acceptable and records it honestly.

#### The maths of nines

| Availability | Downtime per year | Downtime per average month |
|---|---|---|
| 99% | 3.65 days | 7.3 hours |
| 99.9% | 8.76 hours | 43.8 minutes |
| 99.95% | 4.38 hours | 21.9 minutes |
| 99.99% | 52.6 minutes | 4.4 minutes |
| 99.999% | 5.3 minutes | 26 seconds |

Match night had 47 minutes of total downtime. That used more than a whole month of a 99.9% budget in one evening.

#### Composite availability: chains are weaker than their links

Checkout needs Front Door, APIM, Ordering, SQL and Service Bus, and **all** must work. Then the availability of the whole chain is about the **product** (multiplication) of each part:

> A(chain) = A1 × A2 × A3 × …

These numbers are illustrative, not Azure's (look up the current SLA for each service you use). Take three dependencies at 99.9%, 99.9% and 99.95%:

0.999 × 0.999 × 0.9995 ≈ **99.75%**.

Every dependency you add in series (one after another) makes the whole thing *less* available. For example, if checkout also waited for a service that counts bonus points, then no points service would mean no dinner.

Parallel paths (side by side) work the other way. If two independent regions can each serve checkout, the chance that both are down at the same time is small:

> A(parallel) = 1 − (1 − A_regionA) × (1 − A_regionB)

Take two regions at an illustrative 99.75% each:

1 − 0.0025 × 0.0025 ≈ 99.9994%.

In real life failover is not instant, and failures are not fully independent. So you get less than that. But the direction is right: **extra copies multiply the nines; dependencies divide them.**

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

> **Aha!** This is why Chapter 6 moved Notifications **off** the checkout path. Every synchronous call (one that waits for an answer) that you remove from an important flow raises its availability.

> **Mini-challenge:** Payments wants to add a synchronous fraud-scoring call to the checkout chain above. The call has an illustrative 99.9%, and the chain is about 99.75%. What is the best availability checkout can have after that, and how can you avoid this cost?
>
> <details><summary>Answer</summary>
>
> 0.9975 × 0.999 ≈ **0.9965**, about 99.65%. That is roughly 40% more allowed downtime than before.
>
> Ways to avoid it:
>
> - score low-risk baskets later (asynchronously), and cancel before dispatch if the score is bad;
> - give the call a short timeout with a fallback ("allow baskets under a limit if the scorer is down");
> - or run it in parallel with the payment call, not one after the other.
>
> Each way takes it partly or fully off the series chain. The maths is explained in [composite SLAs](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).
>
> </details>

#### Error budgets: permission to take risks

If the SLO is 99.9%, then 0.1% of checkouts are **allowed** to fail. That is the **error budget**.

SwiftBite handles about 18 million checkouts a month (600,000 × 30). So the budget is **18,000 failed checkouts per month**.

- **Budget left?** Release features, run experiments, do risky data moves.
- **Budget used up?** Stop risky releases. Spend the next sprint (short work period) on reliability. For example, a new payment screen waits.

> **Aha!** Error budgets end the old fight between "move fast" and "do not break things". The data decides. Product and engineering teams agree on the SLO once. After that, the budget tells everyone which mode they are in.

> **Boundary check:** an SLO only covers what its SLI measures. Checkout's SLI is measured at the Ordering API. So a wrong gateway setting that blocks requests before they arrive does not use any of the budget. More detail: [Observability and SRE: error budgets](#sre-slos/h-error-budgets-a-spending-allowance).

**Edge cases and exceptions:**

- **Low traffic makes percentages jump.** At 04:00, five failed checkouts out of 200 is 2.5%. Use longer time windows, or a minimum number of requests, for quiet hours.
- **Retries make the picture unclear.** The app retries and succeeds. The server records one failure and one success, but the customer saw one slow success. Decide whether the SLI counts attempts or customer results, and write it down.

### Incidents: who does what when it's on fire

On match night, eight people were on the call and nobody was in charge. Now SwiftBite uses clear roles:

| Severity | Meaning | Response |
|---|---|---|
| **Sev 1** | Checkout or delivery is down for many users | Call the on-call person immediately, name an incident commander, update the status page, tell executives every 30 minutes |
| **Sev 2** | A big feature works badly, but there is another way | Call the on-call person, update every hour |
| **Sev 3** | A small problem, few users affected | Fix during office hours |
| **Sev 4** | Only looks wrong, or affects staff only | Backlog (to-do list) |

| Role | Job |
|---|---|
| **Incident commander** (leader) | Runs the incident and makes decisions; does not fix things personally |
| **Operations lead** | Leads the hands-on fixing |
| **Communications lead** | Status page, support team, partners, executives |
| **Scribe** (note-taker) | Writes the timeline while it happens |

Afterwards there is a **blameless postmortem** within five working days. It covers the timeline, impact, root causes (more than one), what went well, what went badly, and action items with owners and dates. The question is never "who made the mistake?" but "what made this mistake easy to make?"

**The everyday analogy:** a fire. The incident commander is the officer by the fire engine with the radio, not the firefighter holding the hose. If the officer picks up a hose, nobody is watching the roof.

> **Boundary check:** roles and severity levels fix nothing by themselves. They stop eight people fixing eight things at the same time. For a small Sev 3, one engineer can hold every role. The structure is useful once more than two or three people join. More: [the four roles](#sre-incident-command/h-the-four-roles).

### Find the step that sets your speed

A chain of steps is only as fast as its slowest step. That step is the **bottleneck**. Making any other step faster changes almost nothing.

**The everyday analogy:** a shop with ten shelf fillers and one till. More fillers don't shorten the queue.

For each step, compare how fast work arrives with how fast it leaves. If 1,000 messages arrive each second and one converter handles 800, the backlog grows by 200 each second (numbers for illustration). After ten minutes, 120,000 messages wait. A central converter, gateway or single writer is often this narrow point.

Then ask where the time goes inside the step:

- **Working:** the CPU is busy. Faster code, more instances or less work will help.
- **Waiting:** the CPU is idle while a database or another service answers. Faster code barely helps.

This matters before a rewrite. Say a feed request takes 200 ms: 180 ms of waiting and 20 ms of code (for illustration). A language that runs the code twice as fast saves 10 ms, or 5 per cent. Calling the two slow services at the same time, or caching one, saves far more.

Do this in order:

1. Measure each step with traces (timed records of one request).
2. Find the step with the growing queue or the longest time.
3. Fix that one: split the work so copies can share it, or remove calls.
4. Measure again, because the bottleneck moves.

**The mistake:** you pick the fix before you measure, often the one that's most fun to build.

### Customers don't load your system equally

Two customers can pay the same price per user and cost you very different amounts. A few heavy ones often make most of the load.

**The everyday analogy:** an all-you-can-eat place charges one price. A few very hungry tables eat much of the food.

So measure load **for each customer** (tenant), not only the total. Count what costs you money: requests, open connections, messages sent, storage and CPU time. Put the customer's ID on your metrics or logs, and group by it.

The table shows made-up numbers for one month.

| Customer | Users | Share of messages |
|---|---|---|
| A | 200 | 30% |
| B | 2,000 | 8% |

Customer A has a tenth of the users of B, but sends almost four times as much. Plans based on seat count would miss this.

With these numbers you can act in the right order:

1. Set fair limits for each customer, so one can't slow the others.
2. Size for the heavy ones, or move them to their own capacity.
3. Only then design price levels or quotas, with the business team.

**The mistake:** you set limits from the average customer. The average hides exactly the customers who matter.

## Monolith vs microservices

You can scale services one by one, but that brings new limits.

| Concern | Monolith | Microservices |
|---|---|---|
| **Unit of scaling** | The whole app; you must scale everything to scale anything | Each service separately; scale Ordering without scaling Partner Portal |
| **Cost of scaling** | You pay for capacity that quiet modules do not need | You pay only where the load is, *if* you tune each service |
| **Database pressure** | One database takes all the load; making it bigger is the main tool | Load is spread across stores, but each one can still be the slow point |
| **Caching** | One cache inside the process; simple | You need a shared (distributed) cache; removing old entries across services is harder |
| **Load spikes** | One overload slows everything | You can keep problems apart: browsing slows and checkout survives, if you designed for it |
| **Blast radius of failure** | One bug or overload can bring everything down | Can be limited, *if* you avoid chains of calls that wait for each other |
| **Multi-region** | Simpler: copy one app and one database | Harder: every service, data store and broker needs its own regional plan |
| **Capacity planning** | One number to plan | A plan for each service, plus how they affect each other |
| **Testing at scale** | One app to load test | Needs end-to-end load tests; a slow point can hide anywhere |
| **Cost visibility** | One line on the bill, hard to divide | You can see cost per service and per order, *if* you tag everything |

**The honest summary:** microservices let you **scale in smaller pieces and keep failures smaller**. But only if you avoid chains of waiting calls, protect shared slow points such as databases, and plan many regions for every piece.

Cricket night proved this. Ordering could scale out very well and still fail, because the database behind it could not.

> **Boundary check:** "scale each service separately" only helps when services have **different** load patterns. Catalog jumps 15 times at the innings break, while Partner Portal hardly notices. If every service goes up and down together, you pay the extra work of microservices and get only the scaling of a monolith.

## The Azure solution

> [!CAUTION]
> More app copies can mean more database connections. Check the database limit before you add copies.

Here is what SwiftBite built in the eight weeks after match night.

### 1. Autoscale every compute tier, with limits that protect the database

Each compute option scales in a different way (Chapter 8 compares them in detail):

| Compute | How it scales | Pre-warming for known events |
|---|---|---|
| **App Service** | Autoscale rules on CPU, memory, HTTP queue, or custom metrics; or automatic scaling | Schedule-based autoscale profiles |
| **Azure Functions (Flex Consumption)** | Event-driven scale per function; "always ready" instances to avoid cold starts | Raise always-ready instances before the event |
| **Container Apps** | KEDA rules: HTTP concurrency, Service Bus queue length, Event Hubs lag, CPU, custom | KEDA cron rule, or raise `minReplicas` in a deployment |
| **AKS** | Horizontal Pod Autoscaler and KEDA for pods; cluster autoscaler or node auto-provisioning for nodes | KEDA cron scaler, pre-provisioned node pools |

SwiftBite's Ordering checkout API on Container Apps scales with the number of requests at the same time (HTTP concurrency). Its order-intake worker scales with queue length. This is the basic form only; check the property names for your API version:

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

> **Aha!** `maxReplicas` is not only a cost limit. It is a **limit that protects the database**. Calculate `maxReplicas × pool size` and keep it below what the database can handle. Above that number, more replicas make things *worse*, not better.

In .NET, the connection pool size is part of the connection string:

```text
Server=tcp:swiftbite-ordering-fog.database.windows.net;
Database=ordering;
Authentication=Active Directory Managed Identity;
User Id=<client-id>;
Max Pool Size=20;
Encrypt=True;
```

In the real settings this is one line. It is split here so you can read each setting.

**The everyday analogy:** a supermarket opens more checkout desks when a queue has more than five people. That is sensible. But if the manager opens 40 desks and only ten people fill the shelves, it fails. `maxReplicas` is the rule that says "never more desks than the store room can supply".

> **Boundary check:** autoscale reacts; it does not predict. Rules are checked at set times, and new replicas need time to download images, start and warm up. So a 90-second spike can reach its top before the first new replica is ready. That is why known events get a "pre-warm" (start extra copies early). And it is why `minReplicas` is a business decision, not only a cost setting.

**Edge cases and exceptions:**

- **That cron rule runs every day.** A cron rule is a timed schedule. `30 18 * * *` raises the worker to 12 every evening, with or without a match. That is fine if every dinner rush needs it. If you meant "match nights only", put the dates in the cron expression, or raise `minReplicas` from a pipeline before the event.
- **Scaling in can be too quick.** If the queue empties during the innings, replicas may be removed just before the second wave. Use the cool-down settings (check the current Container Apps defaults) so that scaling in is slower than scaling out.

> **Mini-challenge:** At 18:45 the cron rule asks for 12 replicas. The queue rule, with 1,500 messages waiting, asks for 30. How many does the worker run?
>
> <details><summary>Answer</summary>
>
> **30.** KEDA gives its measurements to the Kubernetes autoscaler. The autoscaler takes the highest replica count that any rule asks for. Then it keeps it between `minReplicas` and `maxReplicas`. The cron rule works like a temporary minimum, not a maximum.
>
> If you want an upper limit during an event, change `maxReplicas`. Adding another rule can only push the count up.
>
> </details>

### 2. A caching stack that survives match night

**Edge:** Front Door caching rules for menu images and the public menu JSON (the same for every user), with sensible `Cache-Control` headers from Catalog.

**Gateway:** an APIM cache for busy, public GET endpoints:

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

**Service:** .NET's **HybridCache** joins a small in-memory cache with a distributed cache (Azure Managed Redis). It has **stampede protection**: when many requests miss the same key at once, they share one database call.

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

> **Try this yourself:** load test a cached endpoint, and remove the key while the test runs. Watch your database numbers with and without stampede protection. The difference is usually very large.

"And if an old promo price stays in the cache for some minutes?" the marketing lead asks.

"Then the menu shows it for some minutes," Ritu says. "But checkout calculates the price again. So nobody pays the wrong one, and nobody has to empty the cache."

**Rules SwiftBite wrote on the wall:**
1. Remove **specific keys or tags**, never "flush all" in production.
2. Add **jitter** (a small random amount) to expiry times.
3. Price and availability are **checked again at checkout** from the source of truth.
4. Choose the size of Redis and watch it like a database: memory, CPU, connections, evictions (items pushed out).

> **Boundary check:** the APIM policy above keeps separate copies only by the `page` query parameter. That is right for a public list and wrong for anything personal. HybridCache tag removal clears the shared Redis entry. But other replicas' local copies can live until their own `LocalCacheExpiration` (30 seconds here). Check the current docs for how your version passes tag removals to other copies.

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

- Checkout does the **least possible** work while the customer waits: check, charge (safe to repeat, Chapter 5), save the order, put it on the queue. Everything else happens behind the queue.
- APIM applies **rate limits** per user and per IP (Chapter 7). So one faulty app version or one bot cannot use up all the capacity.
- When Ordering is near its limits, it returns **429 with `Retry-After`** for browsing requests first. It keeps some capacity for checkout.
- The mobile app **waits longer between retries, with random delays** (backoff with jitter), instead of retrying every 10 seconds.

"So we send hungry people away?" Meera asks.

"Only those who are still looking around, and only for a moment," Amit says. "If you want to pay, you get through."

> **Boundary check:** returning 202 only moves a failure to a later time. It does not remove it. If the worker cannot process an accepted order, someone must tell Geeta and refund her. So accepted orders need a way to undo (Chapter 5's sagas) and an alert on the dead-letter queue (where failed messages go).

### 4. A data tier built for peaks

Read the last row first. It is the oldest problem: in Chapter 1, one report locked the Orders table.

| Data | Store | Scaling decision |
|---|---|---|
| Orders, payments | Azure SQL **Hyperscale** | Can grow quickly for big events; reads (order history, reports) go to **named replicas** |
| Menus (read model) | Cosmos DB, partitioned by `/restaurantId`, **autoscale RU/s** | Many regions (see below) |
| Order tracking | Cosmos DB, partitioned by `/orderId` | Fixes the `/city` hot partition |
| Rider locations | **Event Hubs** → stream processor → latest position in Redis or Cosmos DB | Partitions sized for 16,000 events/second at peak, plus spare |
| Carts | Azure Managed Redis (as state, saved to disk) | Sized for the number of users on match night |
| Partner reports | A separate reporting store filled from events (Chapter 3) | Never runs on the Ordering database again |

> **Why Event Hubs for rider locations, and not our own Kafka?** 16,000 events a second need about 16 throughput units, and a Standard namespace goes up to 40. So the size is no reason for own servers. Kafka clients can connect to Event Hubs too. Own Kafka means disks, upgrades and somebody who wakes up at night. **I'd change when** the team needs Kafka Streams in full, or runs in three clouds. [Duel in detail](#why-events/h-event-hubs-or-your-own-kafka)

### 5. Two regions: SwiftBite's multi-region design

After match night, the decision is **active-active for stateless and read-heavy paths**. Orders and payments have a **single writer** (one place that accepts changes) that can fail over quickly.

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

How each part behaves:

| Piece | Multi-region design | What happens when Region A fails |
|---|---|---|
| **Front Door** | A group of origins with both regions; health checks on `/health/ready`; routing by lowest latency | Checks fail for A; traffic moves to B automatically |
| **APIM** | A gateway per region (APIM Premium supports multi-region gateways; or two instances) | B's gateway keeps serving |
| **Container Apps** | Same apps deployed to both regions by the same pipeline, zone redundant | B scales out on load |
| **Cosmos DB** (menus, tracking) | Replicated to both regions; multi-region writes where needed | B keeps reading and writing |
| **Azure SQL** (orders, payments) | **Failover group**; apps connect to the group's listener name (one stable address), not to a server name | Failover makes B the main database; the listener name points to the new one |
| **Service Bus** | Premium namespaces with geo-disaster recovery or geo-replication (check which fits your needs and their current status) | Producers and consumers switch to the alias |
| **Redis** | One cache per region (warm it up; or use geo-replication where the tier supports it) | B's cache serves; some misses at first |
| **Key Vault, App Configuration** | Replicas or one instance per region | Config is available in B |

**Cosmos DB conflict resolution** (choosing a winner). With writes in many regions, two regions can change the same item at almost the same time. Cosmos DB solves this with **last-writer-wins** (by default using the `_ts` time stamp, or a property you choose) or a **custom** procedure.

SwiftBite uses writes in many regions only where last-writer-wins is acceptable. An example is tracking updates, where the newest position should win anyway.

**Azure SQL failover policy.** Decide **who** starts the failover. A failover group can switch automatically or wait for a person.

"Automatic, please," says Vivek. "At night, a machine is faster than me."

"Too fast," says Ritu. "Say the network has a short glitch. The switch can then cause more trouble than the glitch."

So many teams choose a **customer-managed** failover (a person or a runbook decides).

SwiftBite's rule: if Region A's health checks fail for 5 minutes, the incident commander starts the failover. Target: **RTO 15 minutes, RPO under 1 minute** for orders.

> **Watch out!** Apps must connect to the failover group **listener** (such as `swiftbite-ordering-fog.database.windows.net`), never to a specific server name. If not, the database fails over, but the apps keep calling the dead region.

**The data location trade-off.** A second region must also be an **allowed** region for your users' data. Choose a pair of regions that keeps data inside the required area. Remember that backups, logs and replicas count as copies.

> **Boundary check:** this design gives almost zero RTO for browsing and tracking, and about 15 minutes for checkout writes. It does not protect you from a bad release or a damaged table. Those are copied to region B within seconds. Point-in-time restore and Chapter 9's gradual rollout cover that.

**Edge cases and exceptions:**

- **Service Bus geo-disaster recovery copies the setup, not the messages.** The alias moves queues, topics and subscriptions, but messages in region A stay there until A returns. Geo-replication is the option that also copies messages; check its current status and limits.
- **Region B needs capacity on the night.** When a region fails, many customers move to the same nearby regions. Keep some `minReplicas` running and check your quotas (limits) in B. Do not plan to start from zero there.

### 6. SLOs you can see, and alerts that mean something

Checkout's SLI comes directly from Application Insights request data (Chapter 4). Here is a KQL (Azure's query language) example for the success rate over the last hour. It uses the classic `requests` schema; workspace-based tables use `AppRequests` with slightly different column names:

```kusto
requests
| where timestamp > ago(1h)
| where name == "POST /orders/checkout"
| summarize total = count(),
            good = countif(success == true and duration < 2000) // duration is in milliseconds
| extend sli = 100.0 * good / total
```

**Alert on burn rate, not on single errors.** A burn rate shows how fast you are using up the error budget. It compares this with using it "evenly over the month". The Google SRE workbook suggests alerts that look at more than one time window, for example:
- **Call someone now:** the budget is used at about 14× the safe rate over both the last hour and the last 5 minutes.
- **Call, less urgently:** used at about 6× over the last 6 hours (with a short window of 30 minutes).
- **Ticket for tomorrow:** used at about 1× over the last 3 days.

This catches real trouble quickly and ignores small blips.

**A worked example.** A 99.9% SLO allows 0.1% failures. So a burn rate of 14.4 means 1.44% of checkouts are failing. If that lasts one hour, it uses 2% of the month's budget.

That is about 360 of SwiftBite's 18,000 allowed failed checkouts, so it is worth waking someone. The full table and maths are in [multiple burn rates](#sre-burn-rate/h-multiple-burn-rates-page-fast-page-slow-ticket-the-leak).

> **Boundary check:** a burn-rate alert is only as good as the SLI under it. Say the query counts only requests that reached Ordering. Then a gateway that rejects everyone looks perfectly healthy. Pair SLO alerts with a synthetic check (a fake user test) from outside: a test order through Front Door every minute.

### 7. Load testing with Azure Load Testing

Cricket night was SwiftBite's first real load test, and customers ran it. Never again. **Azure Load Testing** runs very large tests from Azure using **JMeter** scripts or **Locust** scripts (check current support for your test type).

Here is a Locust script that behaves like match night (8 browses for each checkout):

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

This is the test settings file. It has pass/fail rules, so CI can **fail the build** if speed gets worse:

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

And in GitHub Actions, after deploying to the staging (test copy) environment:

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
| **Baseline** | What are normal latency and throughput (work per second)? | Every release, in CI, small scale |
| **Peak** | Can we handle 2× our normal peak? | Every week, in an environment like production |
| **Spike** | What happens when traffic jumps 15× in 90 seconds? | Before every big event |
| **Soak** | Do we leak memory or connections over 8 hours? | Every month |
| **Breakpoint** | Where exactly do we break, and what breaks first? | Every three months; this is how you find the database limit *before* match night |

Meera stops at the last row. "You break it on purpose? Every three months?"

"Somebody will find the limit," Ritu says. "I want it to be us, on a boring Wednesday."

> **Watch out!** Load test an environment that is **like production**, with production-like amounts of data. A test against an empty database with a tiny cache tells you almost nothing about match night.

> **Boundary check:** a load test proves only what it imitates. It cannot copy how PayFlow really behaves under load (use their test system or a fake). It also cannot copy the real mix of phones, or a cache filled by a whole city.

> **Mini-challenge:** Find the mistake in the `HungryFan` script above. Why would match-night results from it look better than real life?
>
> <details><summary>Answer</summary>
>
> Every pretend fan browses the **same** restaurant. After the first request, the menu is cached in every layer. So the test measures a hit rate near 100%. It never tests cache misses, Cosmos DB reads or how data spreads over partitions.
>
> Real fans browse hundreds of restaurants, and some are much more popular than others. Pick restaurant IDs from the real spread in production, include some rarely used ones, and the test starts to tell the truth.
>
> </details>

### Load tests that hide stalls: open and closed models

A load tool can create work in two ways. In a closed model, a fixed set of virtual users each sends a request, waits for the reply, then sends the next. In an open model, requests start at a set rate, whether or not earlier ones have finished.

**Choosing the model.** When SwiftBite's checkout slows, closed-model users send less. The test eases the pressure just when real customers would keep arriving. Use an open, arrival-rate model for public traffic. Use a closed model when a fixed number of workers really do wait, such as a batch tool. Check that the tool reached the rate you asked for.

**Coordinated omission.** This is the measurement error that follows. Suppose the system freezes for 5 seconds. A waiting user records one slow request. The requests it should have sent during the freeze are never sent or measured. The percentiles look far better than what customers would feel.

The fix is to plan each request's start time, and measure from that planned time. Some tools, such as wrk2 and k6 with an arrival-rate executor, send at a fixed rate. Check how your tool records time and dropped requests.

To check your test, pause the service for a few seconds during a run. Many requests should show the delay, not just one per virtual user.

### When the load generator is the bottleneck

The machine that creates the load has limits too. If it hits them first, your graph flattens, and you blame the service.

The signs are a service that isn't busy while test response times rise, or a request rate that won't go up. Common limits are the generator's CPU, memory, threads and network bandwidth. Another is ports. Connections from one address to one server address and port can use only a limited range of source ports, roughly tens of thousands. A shared outbound address can cap this too.

Spread the test over more engines and more source addresses. Reuse connections only if real clients do. When each user needs a lasting connection, work out how many engines that takes before you start.

Watch the generators as closely as the service: CPU, memory, network, errors and the rate actually sent. Then double the engines while keeping the target the same. If the result changes, you were measuring the test tool.

Record the generator figures with every test report. Then a reader can trust that the flat line came from your service, and not from the machines pushing it.

### 8. Chaos engineering with Azure Chaos Studio

Load testing asks "can we handle the load?" **Chaos engineering** asks "can we handle **failure**?" You break things on purpose, in a controlled way. This proves your protection works before real life tests it for you.

**Azure Chaos Studio** runs experiments that add faults to Azure resources. Here are examples of what SwiftBite tests (check the current fault library for exact names and support):

| Fault | What it simulates | What SwiftBite expects |
|---|---|---|
| Shut down instances in one availability zone | A data centre failure | Zone-redundant apps keep working; users see no errors |
| Pod failures and network delay in AKS (via Chaos Mesh faults) | Crashing or slow pods | Retries and circuit breakers limit the damage (Chapter 5) |
| Add delay to a dependency | A slow payments provider | The circuit breaker opens (stops calling); checkout shows "payment pending" instead of hanging |
| CPU or memory pressure | A busy neighbour or a loop that never ends | Autoscale adds replicas; latency stays within the SLO |
| Block access to Key Vault (deny) | The secrets store cannot be reached | Services keep running on secrets kept in memory (Chapter 10) |
| NSG rule changes | The network is cut between layers | Health checks fail clearly; alerts fire |
| Cosmos DB region failover | Database region loss | Reads and writes move to the other region |

Here is a classic experiment in outline (basic form only). "Experiments (classic)" is now Chaos Studio's old model and gets only critical fixes. New features come in **Workspaces**.

There you choose a Scenario, such as Compute Zone Down, for a scope, instead of writing selectors and steps by hand (Learn, November 2026). Classic is still where the full fault library is, including the Chaos Mesh pod faults below.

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

**Game days.** Once a month, Ritu runs a **game day**. It is a planned chaos experiment with:

- the on-call team watching;
- a guess written in advance ("if Region A's Container Apps stop, Front Door moves traffic to B within 2 minutes and checkout success stays above 99%");
- a stop button.

Start in staging. Move to production only when the team trusts the process and the possible damage is limited.

> **Aha!** A failover you have never tested is a **hope**, not a plan. The first time SwiftBite ran a region failover game day, it found three services with the main SQL server name written into the code. It is better to find that on a Tuesday afternoon than on match night.

**The everyday analogy:** a vaccine. A small, controlled amount of the problem trains the body, and here the team, to deal with the real thing. But a vaccine has a tested amount. Your first experiment does not, so start with the smallest possible damage area.

> **Boundary check:** chaos experiments test the failures you thought of. They will not show the one nobody imagined. A pass in staging says little about production's data and traffic. Also check how mature each tool is. The Chaos Studio extension for AKS is in preview at the time of writing. So check its current status before you depend on it for production game days.

### 9. Graceful degradation: bend, don't break

When load is extreme, a **simpler** SwiftBite is better than **no** SwiftBite. "Graceful degradation" means switching off less important features to protect the important ones. For example, nobody misses "people also ordered" while their own dinner is on its way. The team defines a **degradation ladder** (a list of levels). Each level is controlled by a feature flag (an on/off switch) in Azure App Configuration (Chapter 9):

| Level | Trigger | What switches off or changes | User impact |
|---|---|---|---|
| **0: Normal** | | Everything on | Full experience |
| **1: Lighten** | Checkout p95 > 1.5 s | Personal suggestions, "people also ordered", live promo banners | Hardly noticed |
| **2: Simplify** | Catalog or Cosmos DB throttling (slowing requests) | Menus come only from the edge and Redis (saved copies); search shows popular results instead | Menus a little old |
| **3: Queue** | Ordering near database limits | Orders are taken into the queue with a longer wait message: "Busy night! Your order is confirmed; we'll assign a rider shortly" | Slower, but orders are safe |
| **4: Protect** | Still overloaded | Pause new sign-ups and features that are not urgent; partner report exports turned off | New users wait |

Here is the ladder as states. Each step down is one flag change, and so is each step back up:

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

The incident commander can change flags in seconds. An alert can also change them automatically by calling a small script.

**The everyday analogy:** a restaurant on a very busy night prints a shorter menu. No long special meal, no cooking with flames at the table. But every table gets food, and nobody hears "kitchen closed".

> **Boundary check:** degradation only works for features that can be switched off on their own. If the basket page calls suggestions and waits for the answer, and never checks the flag, changing the flag does nothing.

**Edge cases and exceptions:**

- **Flags take time to arrive.** Apps reload App Configuration at a time interval you set. So a change at 20:46 reaches every replica a little later. Keep the reload interval short for degradation flags (check the provider's defaults).
- **Flapping** (switching on and off again and again). Say level 1 switches on above 1.5 seconds and off below 1.5 seconds. Then it can change every minute. Go back up at a lower value, say 1.0 seconds, and only after it has stayed there for a while.

> **Mini-challenge:** write your own degradation ladder. Which three features in your product would users miss least? Those are your level 1 switches.
>
> <details><summary>Answer</summary>
>
> There is no single right answer. SwiftBite's first three were suggestions, "people also ordered" and live promo banners. None of them changes whether an order is placed and paid.
>
> A good level 1 switch passes two tests. Users hardly notice it is gone. And it removes real load: a suggestion call on every home screen view uses a lot of Cosmos DB capacity on a night with 15 times more visitors.
>
> </details>

### 10. FinOps: cost per order is the number that matters

Match night had another surprise at the end of the month. To survive future peaks, the team had set everything to "big". The Azure bill jumped, and nobody could say which service cost what.

FinOps is a way of working that makes cloud cost **visible, owned and improved**, with engineers and finance working together. SwiftBite chooses one **unit metric** (one number per unit of business) for everyone:

> **Cost per order = total platform cost for the month ÷ orders delivered in the month**

If the platform costs C per month and SwiftBite delivers 18 million orders, cost per order is C ÷ 18,000,000.

"The bill is higher than last month," Meera says. "Is that bad?"

"How many orders did we deliver?" Anita asks.

Meera looks it up. There were many more orders, too. A total bill that grows with SwiftBite is fine. **Cost per order should go down** as the platform gets better. If it goes up, something is wasting money.

The tools to change it (levers):

| Lever | What it does | SwiftBite example |
|---|---|---|
| **Tagging** (labels) | Every resource gets `service`, `team`, `env`, `costCenter` (required by Azure Policy, Chapter 10) | Cost for each service, team and environment |
| **Budgets and alerts** | Azure Cost Management budgets with alerts at 50%, 80%, 100%, and alerts for unusual spending | Teams hear about cost jumps the same week, not next quarter |
| **Showback** | Each team sees its own cost dashboard | Ordering learns that its replicas use only 5% CPU at 4 a.m. |
| **Right-sizing** | Make the size fit the real use (Azure Advisor gives advice) | Partner Portal's too-big App Service plan was made two sizes smaller |
| **Scale to zero** | Container Apps and Functions can run zero replicas when idle | Dev and test environments, back-office jobs |
| **Autoscale schedules** | Fewer minimum replicas at night | Minimum 2 at night, 6 at dinner, 12 for big events |
| **Reservations** | Promise to use one resource type in one region for 1 or 3 years, and get a discount | Base SQL vCores and Cosmos DB capacity that run all day, every day |
| **Savings plan for compute** | Promise an hourly compute spend across services; more flexible than reservations | Base compute that may move between services |
| **Dev/test pricing** | Lower prices for non-production through eligible subscriptions | Staging and test environments |
| **Turn off what is not used** | Delete disks with no owner, old snapshots, idle environments | A monthly clean-up job that uses tags |
| **Watch egress** | Data leaving Azure, and copying between regions, cost bandwidth money (check the bandwidth pricing page) | Images come from the Front Door cache, not fetched again from the origin |
| **Architecture choices** | The biggest savings come from design choices | Caching menus cut Cosmos DB RU/s more than any discount could |

Here are reservations and savings plans side by side:

| | Reservations | Savings plan for compute |
|---|---|---|
| **Commitment** (promise) | A certain resource type (and often region and size) | An hourly amount of compute spend |
| **Flexibility** | Lower | Higher: works across eligible compute services and regions |
| **Discount** | Usually bigger for a steady resource that you can predict | Usually a bit smaller, in return for flexibility |
| **Best for** | Databases and resources you know will run for years | Compute that may change shape (VMs, App Service, Container Apps, Functions Premium; check eligibility) |

> **Watch out!** Do not buy 3-year reservations for something you will redesign next year. Make promises only for the **base** amount you are sure of, and let autoscale handle the peaks.

**The everyday analogy:** a rider's fuel. Total fuel cost goes up in a busy month, and nobody minds. Fuel **for each delivery** going up is the warning. Maybe the route is longer, a tyre is soft, or the scooter is left running outside the restaurant.

**A worked example.** These numbers are illustrative. Say a normal day's platform cost, C, is mostly fixed (base replicas, reserved databases). Match night adds 20% for scaling out, and triples the orders. Cost per order becomes 1.2C ÷ 3, which is 0.4 of a normal day's.

> **Boundary check:** cost per order is one number divided by another. It can get better for bad reasons (a promo that loses money creates many orders). It can get worse for good reasons (a second region doubles the fixed cost before traffic grows). Read it together with the bill, never instead of the bill. Also, commitments are hard to change. Reservations are applied first. A savings plan covers eligible compute that is left over. Neither covers licence costs.

### 11. The Well-Architected review

SwiftBite now reviews every major service twice a year against the five pillars (main areas) of the **Azure Well-Architected Framework**. Here is their checklist:

| Pillar | Questions SwiftBite asks |
|---|---|
| **Reliability** | Does it have an SLO? Is it zone redundant? What is its multi-region plan? Has failover been tested in a game day? Are calls that wait for other services kept few? |
| **Security** | Managed identity only? Private endpoints? Least privilege? Does it pass the Chapter 10 checklist? |
| **Cost Optimization** | Tagged? Right size? Scales in at night? Does its cost per order go down over time? |
| **Operational Excellence** | IaC (setup written as code) for everything? Safe releases with rollback (Chapter 9)? Runbooks? Dashboards and alerts? |
| **Performance Efficiency** | Load tested to 2× peak? Caching in place? Is the slowest point and its limit known? Partition keys reviewed? |

Azure's Well-Architected Review assessment and Azure Advisor give you a place to start. But the real value is the conversation.

"And if every answer is yes?" Amit asks. "Are we finished?"

"Then I ask who has tried it," Anita says.

> **Boundary check:** a Well-Architected review is a conversation, not a certificate. A service that scores well can still fail on match night. A game day and a load test are the proof. Use the review to decide which tests to run next. The deeper AZ-305 view is in [Zones, BCDR and composite SLAs](#az-bcdr/h-dr-drills-and-runbooks).

## The cricket final, replayed

This time, nobody says "maybe double".

Six months later, the Lakeview Lions are in the final again. This time, Marketing plans the promo with engineering **three weeks** before.

- **Two weeks before:** a spike load test at 20× normal peak finds that Partner Portal's dashboard queries still use the Ordering replica too much. The fix is to move them to the reporting store.
- **One week before:** a game day fails Region A over to Region B in staging. Checkout success stays at 99.7% during the switch. One alert was too noisy, so it was adjusted.
- **18:30 on the night:** the KEDA cron rule starts Ordering early at 12 replicas and Dispatch at 20. Cosmos DB autoscale has a higher maximum. Redis already holds data.
- **20:42, innings break:** order attempts jump to 950 per second.
  - The cache hit rate on menus is **97%**. Cosmos DB hardly notices.
  - Checkout grows to 28 replicas and stops there, below the database limit. p95 latency: 1.1 seconds.
  - The order-intake queue grows to 9,000 messages, then empties in four minutes as workers scale out.
  - At 20:46, checkout p95 goes above 1.5 s. Degradation **level 1** turns on automatically. Suggestions switch off, and latency falls back to 0.9 s.
- **21:20:** Region A has a problem again. (Some nights, bad luck comes twice.) Front Door health checks fail for Region A at 21:21. Traffic moves to Region B within about two minutes. At 21:24, the incident commander starts the SQL failover group. Checkout works fully again at **21:31**. Orders placed in the gap were kept safely in the queue and processed after failover.
- **23:00:** autoscale makes everything small again. The next day's dashboard shows that match night's **cost per order was lower than on a normal Tuesday**. This is because the fixed costs were shared by three times as many orders.

Total checkout problem time: **about 11 minutes** of reduced service, inside the RTO target, with no lost orders. Error budget used: about 30% of the month's budget. Nobody panics. The postmortem is two pages long, and most of it is "what went well".

Here is the second final as a timeline, from the first test to the morning dashboard:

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

Each of these three stories began with a good idea.

> **Production war story: the autoscale that scaled the bottleneck.** That was match night at 20:45. More app replicas meant more database connections. That meant more fighting for the same resources, then slower queries, then even more replicas.
>
> **Lesson:** autoscale protects the layer it scales and can hurt the layer behind it. Set `maxReplicas` from the database's limits, limit pool sizes, and put a queue before the costly work.

> **Production war story: the failover that wasn't.** In the first region failover drill, the SQL failover group switched cleanly in under a minute. Three services kept failing for 20 more minutes. Their connection strings used `swiftbite-sql-prod-a.database.windows.net`, the old main server's own name, not the failover group listener.
>
> **Lesson:** connection strings use the listener. Failover drills are the only way to find out what you forgot.

> **Production war story: the cache that lived forever.** An engineer meant well and set the menu cache time to 24 hours "to save RU/s". Spice Route Kitchen ran out of paneer at 19:00 and marked its paneer dishes as not available. Customers kept ordering them until midnight, and the restaurant had to cancel 140 orders.
>
> **Lesson:** cache time is a **business decision**. Remove cache entries by tag when menus change, and keep availability data only for a short time.

## Interview corner

Practise reasoning about slow systems and capacity.

**1. Your service scales out but latency still goes up under load. Where do you look?**
At the shared slow point behind it, usually the database: connection counts, worker limits, locks, hot partitions. Use Little's Law: requests in progress = arrival rate × latency. So when latency rises, much more is held at once. Limit replicas and pool sizes to what the database can take, add caching and read replicas, and put costly work in a queue.

**2. Explain RTO and RPO and how they shape a multi-region design.**
RTO is how long you can be down. RPO is how much data you can lose. A short RTO pushes you towards warm standby or active-active. A small RPO pushes you towards synchronous or fast asynchronous copying, and towards one writer with quick failover for important data.

**3. What's an error budget, and how does it change team behaviour?**
It is the share of failures the SLO allows (for 99.9%, that is 0.1%). While budget is left, teams release and experiment. When it is used up, they work on reliability. It changes "speed or safety" from an argument into a rule based on data.

**4. How do you prevent a cache stampede?**
Join requests so there is one rebuild for each key. Add random time to expiry and refresh early in the background. Never empty the whole cache in production. In .NET, HybridCache joins the requests for you.

**5. How would you prove a system can survive a region failure?**
Run a game day. Write down what you expect. Fail the region in a controlled way (Chaos Studio, failover drills). Measure against RTO and RPO, fix what you find, and repeat regularly. An untested failover is only a hope.

More scale, reliability and cost questions, with follow-ups, are in the [Junior and mid-level](#services-interview-junior), [Senior](#services-interview-senior) and [Principal](#services-interview-principal) interview banks.

## Epilogue: SwiftBite at 10 million

It is the night of SwiftBite's 10-millionth customer. Meera walks through the office, which is now three floors. She stops at a whiteboard that nobody has cleaned since launch day. On it is the very first design drawing: one box labelled **SwiftBite.Web** and one database symbol labelled **SQL**.

> **Meera:** "You know what? That was the right design. For 100 users."
>
> **Amit:** "And this?" (He points at the very large drawing next to it: two regions, eight services, a gateway, queues, topics, caches.)
>
> **Meera:** "This is the right design for 10 million. Each box is here because something broke without it."

Here is the whole journey in one table:

| Chapter | The crisis | The lesson |
|---|---|---|
| [1](#services-monolith) | A report query locked the Orders table | Start with a monolith, but know its tipping points |
| [2](#services-breaking-monolith) | 40 engineers, one codebase, one bug took down checkout | Find bounded contexts; modular monolith first; strangle, don't rewrite |
| [3](#services-data) | A renamed column broke another team's service | Each service owns its data; share through APIs and events |
| [4](#services-observability) | 12 services logged errors and nobody could connect them | Correlation IDs and distributed tracing from day one |
| [5](#services-resilience) | Geeta was charged twice | Idempotency, smart retries, circuit breakers, sagas and the outbox |
| [6](#services-messaging) | Notifications being down blocked checkout | Prefer events over synchronous chains |
| [7](#services-gateways) | Chatty apps, scrapers and nine copies of auth | One front door: gateway, BFFs, rate limits, central auth |
| [8](#services-compute) | A hosting zoo and a growing bill | Pick compute per workload with clear rules |
| [9](#services-deployments) | A Friday deploy broke Android payments | Progressive delivery, feature flags, fast rollback |
| [10](#services-security) | A leaked password and a public storage account | No secrets, private networks, guardrails |
| 11 | 15× traffic, then a regional outage | Do the maths, cache wisely, level load, go multi-region, test failure, watch cost per order |

> **Aha!** Notice the pattern: **no chapter's solution came before its problem.** That is the real lesson of service-based architecture. Microservices are not a goal. They are a set of answers. Use each answer only when you really have its question.

You have now walked the whole road from monolith to microservices on Azure. It is time to prove it. Go to the interview bank and test yourself. Start with [Junior and mid-level](#services-interview-junior), continue with [Senior](#services-interview-senior), and finish with the [Principal and architect](#services-interview-principal) round, which is full of scenarios.

## Check your understanding

1. At the innings break, 900 checkouts per second each take 1.5 seconds on the server. How many are in progress? What happens to that number if latency rises to 4 seconds?

<details><summary>Answer</summary>

900 × 1.5 = **1,350**. At 4 seconds it is **3,600**. That is nearly three times as many threads and connections in use, which is the death spiral (each problem makes the next one worse).

</details>

2. Why is `maxReplicas` called a database protection limit, not only a cost limit?

<details><summary>Answer</summary>

Each replica has its own connection pool. Add up `maxReplicas × Max Pool Size` for every app that shares the database. It must stay below what the database can handle. Above that, more replicas mean slower queries, not more work done.

</details>

3. During a peak, someone suggests emptying Redis to fix old promo prices. What do you do instead?

<details><summary>Answer</summary>

Remove only the affected keys or tags (for example for one restaurant). Trust checkout to calculate the price again from the source of truth. Emptying everything at peak causes a stampede, as at 20:51.

</details>

4. Menus and orders both need to survive a regional outage. Which pattern would you choose for each, and why?

<details><summary>Answer</summary>

Menus: active-active, because they are mostly read, and last-writer-wins is acceptable. Orders and payments: one writer with a SQL failover group, because two regions writing the same order can cause split brain and double charges.

</details>

5. Checkout's SLO is 99.9% over 30 days with about 18 million checkouts. By day 20, 17,500 checkouts have failed. What should happen next?

<details><summary>Answer</summary>

The budget of 18,000 is almost used up with ten days left. Under the error budget rule, risky releases stop. The team spends its time on reliability until the budget recovers.

</details>

## Key takeaways

- **Do the quick maths:** users → orders → peak minute → requests. Then use **Little's Law** (L = λ × W) to find where queues will form.
- **The database breaks first.** Keep replicas and connection pools within its limits. Use read replicas, Hyperscale, read models and good partition keys.
- **Cache in layers.** Decide cache times as business rules, protect against stampedes, and never empty everything at peak.
- **Smooth load with queues.** Drop browsing before checkout, and return 429 with `Retry-After` when you must say no.
- **Zones are cheap protection; regions are a whole design.** Choose a multi-region pattern for each type of data, using RTO and RPO.
- **SLOs and error budgets** make reliability a shared agreement you can measure. Alert on burn rate.
- **Test load and failure before real life does:** Azure Load Testing in CI, Chaos Studio and game days for failover.
- **Reduce features calmly** with a ladder of feature flags.
- **Cost per order** is the main cost number. Tags, budgets, right-sizing, scale-to-zero and commitments keep it going down.

## Next steps

- [Chapter 10 · Security, secrets and governance](#services-security)
- [Chapter 8 · Where do services live](#services-compute)
- [Interview bank · Senior](#services-interview-senior)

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
