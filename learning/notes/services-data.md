---
title: Chapter 3 · Who owns the data
track: Services
date: 2026-12-01
summary: Why splitting code without splitting data gives you a distributed monolith, and how SwiftBite gave every service its own data on Azure with database-per-service, polyglot persistence, CQRS read models, caching and event-driven data sync.
---

## In short

A service that shares its database with other services isn't independent; it's just a monolith with extra network hops. Each service must **own its data** and expose it only through **its API or its events**. On Azure that means picking the right store per service (Azure SQL, Cosmos DB, Azure Managed Redis, Blob, PostgreSQL), answering cross-service questions with **read models** built from events, caching wisely, and accepting **eventual consistency** where the business can live with it.

> **Related tracks:** [Databases in Depth: The ShopScale story and cross-link map](#db-story); [Databases in Depth: Ch 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency); [Databases in Depth: Ch 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning).

## The crisis

It's **year 2**. SwiftBite has crossed **1 million users**. Notifications and Delivery Tracking are running as separate services ([Chapter 2](#services-breaking-monolith)), and the team is extracting Catalog and Promotions. The dashboards look healthy. Everyone feels very modern.

There's one small detail nobody wants to talk about: **every service still connects to the same Azure SQL database**, `swiftbite-prod`.

**Thursday, 16:05.** The Promotions team ships a tidy-up. They rename the column `promotions.Coupons.DiscountPct` to `DiscountPercent`, because the old name annoyed them. Their service is updated. Their tests pass. Their deployment is green.

**Thursday, 16:06.** The Ordering service, which (nobody remembered) reads `promotions.Coupons` directly in a SQL view to validate coupons at checkout, starts throwing:

```text
Microsoft.Data.SqlClient.SqlException:
  Invalid column name 'DiscountPct'.
```

Every order with a coupon fails. On a Thursday evening, during a "30% off" campaign, that's **almost every order**.

At 16:09 a support agent pastes the first customer screenshot into the incident channel: "Code SPICE30 not valid. Is the sale fake?" Within ten minutes there are forty more. In the Promotions channel, someone is still celebrating the tidy-up.

**Thursday, 16:31.** Dev Sharma finds the view. The Promotions team didn't know it existed. The Ordering team didn't know Promotions was renaming anything. **25 minutes** of failed coupon checkouts.

**Thursday, 19:20.** A second, quieter problem shows up on Maya's screen. The database is at **94% CPU**. She opens Query Store. About **90% of the load is menu reads**: millions of customers browsing restaurants and menus every evening. The same database serves checkout writes. When menus are busy, checkout slows down, and a slow checkout loses orders.

At the Friday review, Lakshmi says what everybody's thinking: "We split the **code**. We didn't split the **data**. We built a distributed monolith."

You nod. "The database is the last shared thing. And it's the most dangerous one, because nobody can see who depends on what."

## The concept in plain English

### The shared-database trap

> **Aha!** A database shared between services is like a **shared kitchen fridge** in an office. Everyone can take anything. Nobody knows who owns the milk. Somebody "tidies up" and throws away your lunch. And when the fridge breaks, nobody eats.

Where the analogy breaks: a fridge at least shows you who's taking what. A database doesn't. Ordering's hidden view was invisible to Promotions until it broke.

**In plain English:** if two services read the same tables, neither can change those tables alone. They're one system pretending to be two.

A shared database creates **invisible coupling**:
- **Schema coupling:** any team can break any other team by changing a table.
- **Load coupling:** one service's heavy queries slow down everyone.
- **Deployment coupling:** schema migrations must be coordinated across teams.
- **Technology coupling:** everyone is stuck with one database engine, even when another would fit better.
- **Ownership confusion:** if three services write to `Orders`, who is responsible for its rules?

Here's Thursday's database drawn out, with the schema coupling and the load coupling that both hit SwiftBite:

```mermaid
flowchart TB
  subgraph CALLERS["Callers, split in code only"]
    pro["Promotions service"]
    ord["Ordering service"]
    menu["Menu browsing<br/>millions of customers"]
  end
  subgraph DB["One Azure SQL database · swiftbite-prod at 94% CPU"]
    coupons[("promotions.Coupons<br/>DiscountPct renamed<br/>to DiscountPercent")]
    view["SQL view<br/>reads promotions.Coupons"]
    orders[("Order tables<br/>checkout writes")]
    menus[("Menu tables<br/>about 90% of the load")]
  end
  pro -->|"renames a column"| coupons
  ord -->|"validates coupons"| view
  view -.->|"hidden read"| coupons
  ord -->|"slowed by the load"| orders
  menu -->|"evening reads"| menus
```

The rule that fixes it is simple to say and hard to do:

> **Each service owns its data. Other services may only get it through that service's API or its published events. No back doors. No shared tables. No "just this one view".**

> **Boundary check:** the rule is about **ownership**, not hardware. Several services' databases can share one server or elastic pool, and a modular monolith's modules can share one database, as long as nobody reads another owner's tables. The rule also doesn't forbid copies; it forbids copies that the owner doesn't know about.

**Edge cases and exceptions:**

- **Read-only "harmless" access.** A reporting tool that only reads still breaks on a rename, exactly like Ordering's view. Read-only consumers are consumers.
- **Stored procedures and views as an API.** A team can publish a view as a deliberate, versioned contract. That's legitimate when it's owned, documented and tested by the owner, which Thursday's view was not.

### Database per service vs schema per service vs shared database

There's more than one way to give services their own data. They differ in how strongly the separation is **enforced**.

| Option | How it works | Isolation | Cost and ops | Good for | Watch out |
|---|---|---|---|---|---|
| **Shared database, shared tables** | Everyone reads and writes the same tables | None | Cheapest | A monolith, not services | The distributed-monolith trap |
| **Shared server, schema per service** | One database, each service has its own schema and SQL user with rights only on its schema | Logical (permissions enforce it) | Cheap; one thing to back up | Modular monolith; early extraction steps | Load still shared; one engine for all |
| **Database per service, same server or elastic pool** | Each service gets its own database, possibly in one Azure SQL elastic pool | Strong for schema; load partly shared in the pool | Moderate; pools share compute cost | Many small services on SQL | Pool is still a shared resource; noisy neighbours |
| **Database per service, own server or own engine** | Each service has a dedicated store, maybe a different technology | Strongest | Highest | Services with very different load or data shapes | More things to secure, back up and monitor |

> **Aha!** **Schema per service** is a great **stepping stone**, not a destination. It stops the column-rename disaster (each service's SQL user can only see its own schema), but not the CPU disaster (menu reads still share the same compute).

**SwiftBite's path, step by step, against Thursday's two incidents:**

| Step | Stops the column rename? | Stops the 94% CPU? |
|---|---|---|
| Schema per service, one SQL user each | Yes: Ordering can't see `promotions.*` | No |
| Database per service in an elastic pool | Yes | Partly: per-database limits cap a noisy neighbour |
| Catalog's menus in their own Cosmos DB | Yes | Yes: menu reads leave the SQL compute entirely |

**The everyday analogy:** labelled shelves in a shared kitchen, then separate kitchens in one building, then a separate restaurant. Each step costs more rent and buys more independence.

> **Boundary check:** stronger isolation costs more to run: more databases to back up, patch, secure and monitor, and no cross-database joins. Pick the weakest option that stops the pain you actually have.

### Data ownership: the API is the only door

Once Promotions owns its data, Ordering can't read `promotions.Coupons` any more. So how does checkout validate a coupon? Three choices, and each is valid in different situations:

1. **Ask synchronously:** Ordering calls `GET /promotions/coupons/{code}` on the Promotions API. Simple, always fresh. But now checkout depends on Promotions being up (we'll protect that call in [Chapter 5](#services-resilience)).
2. **Keep a local copy:** Promotions publishes `CouponCreated`, `CouponUpdated`, `CouponExpired` events. Ordering keeps a small local table of active coupons, updated from those events. Fast and independent. Slightly stale.
3. **Move the responsibility:** Maybe coupon **validation** belongs inside Promotions, and Ordering simply asks "price this cart" and gets back a final discount. That's often the best answer: **put the behaviour where the data lives.**

> **Aha!** When you feel the urge to "just read their table", ask: **is this logic in the wrong service?** Very often, the need to share data is really a sign that a behaviour sits in the wrong place.

**The three options when Promotions is down at 19:30 on a Friday:**

| Option | Ananya's coupon checkout | What she might see |
|---|---|---|
| Ask synchronously, no fallback | Fails | An error, or an order without the discount |
| Local copy of active coupons | Works | A coupon that expired a few seconds ago may still be accepted |
| "Price this cart" in Promotions | Fails unless Promotions has a fallback | The same as the first row |

No option is free. The local copy buys availability with staleness; the other two buy freshness with a runtime dependency.

**Edge case: the stale copy at the money moment.** If a few seconds of staleness could cost money (a limited-use coupon), use the local copy for display and validation, then let Promotions **confirm the redemption** asynchronously and compensate in the rare case it refuses.

> **Mini-challenge:** Delivery needs each restaurant's latitude and longitude for every ETA it calculates, thousands of times a minute. The coordinates change perhaps once a year. Which of the three options fits, and why not the others?

<details><summary>Answer</summary>

A local copy, updated from Catalog's `RestaurantMoved` (or `RestaurantUpdated`) events. It's read constantly and changes rarely, so staleness is almost free. A synchronous call would add a network hop and a dependency to every ETA. Moving the behaviour into Catalog would make Catalog responsible for delivery maths, which isn't its job.

</details>

### Polyglot persistence: the right store for each job

When each service owns its data, it can also choose **the right kind of database**. That's **polyglot persistence**.

> **Aha!** A restaurant kitchen doesn't keep everything in one cupboard. Ice cream goes in the freezer, bread on a shelf, spices in a rack by the stove. Different storage for different needs. Your services are the same.

Where the analogy breaks: a kitchen doesn't need a different engineer, backup plan and security review for the freezer. Every new database engine does.

SwiftBite's services have very different data shapes:

| Service | Data shape | Main need | Natural fit |
|---|---|---|---|
| **Ordering** | Orders, lines, status changes; strong rules | Transactions, consistency, relational queries | **Azure SQL Database** |
| **Payments** | Payment attempts, refunds, ledger | Strict ACID, auditability | **Azure SQL Database** (separate from Ordering) |
| **Catalog** (read side) | Restaurant + menu documents, read millions of times | Very fast reads, flexible shape, global scale | **Azure Cosmos DB for NoSQL** |
| **Delivery** tracking | Rider locations every few seconds; recent only | High write rate, partitioned by rider/city | **Cosmos DB** (+ Redis for "latest position") |
| **Customer Accounts** | Profiles, addresses, preferences | Simple key lookups, consistent | Azure SQL or Cosmos DB |
| **Notifications** | Templates, send log | Append-only log, TTL | Cosmos DB with TTL, or Table storage |
| **Promotions** | Campaigns, coupon rules | Moderate, relational rules | Azure SQL or PostgreSQL |
| **Everyone** | Session data, rate-limit counters, hot cache | Microsecond reads, expiry | **Azure Managed Redis** |
| **Catalog** images | Food photos, restaurant logos | Cheap, durable blobs served via CDN | **Azure Blob Storage** + Front Door |

> **Boundary check:** "right store per job" has a running cost per engine: skills, backups, monitoring, security baselines and on-call knowledge. SwiftBite uses two databases (Azure SQL and Cosmos DB) plus Redis and Blob, not a different engine per service. Add an engine only when the data's shape or scale clearly demands it.

**Edge case: the cache that became a database.** Redis is listed for everyone, but only for data you can rebuild. If losing Redis would lose something the business needs (an unpaid basket, a coupon redemption), that data belongs in a real store first.

### Querying across services: three patterns

The hardest question in microservices data: **"How do I answer a question that needs data from several services?"**

The Partner Portal wants a screen: "Today's orders for Spice Route Kitchen, with the rider name and the customer's rating." That's data from **Ordering**, **Delivery**, and **Customer Accounts**.

| Pattern | How it works | Freshness | Coupling | Best for |
|---|---|---|---|---|
| **API composition** | A composer (BFF or service) calls each service and joins results in memory | Live | Runtime: needs all services up | Small result sets, few services, low traffic |
| **CQRS read model** | A dedicated view store is built from events of several services; queries read only the view | Seconds behind | Low: queries don't touch source services | Busy screens, complex joins, search, dashboards |
| **Data replication by events** | A service keeps a local copy of just the fields it needs from another service | Seconds behind | Low | A service needs a few reference fields often |

```mermaid
flowchart TB
  subgraph WRITE["Owning services, write side"]
    ORD["Ordering<br/>Azure SQL"]
    DEL["Delivery<br/>Cosmos DB"]
    ACC["Customer Accounts<br/>Azure SQL"]
  end
  BUS["Azure Service Bus topics<br/>OrderPlaced, RiderAssigned,<br/>OrderDelivered, CustomerRated"]
  PROJ["Projection worker<br/>Container App or Function"]
  VIEW["Partner orders read model<br/>Cosmos DB, partition by restaurantId"]
  PP["Partner Portal API<br/>reads only the view"]
  ORD -- "outbox publishes" --> BUS
  DEL -- "publishes" --> BUS
  ACC -- "publishes" --> BUS
  BUS --> PROJ --> VIEW
  PP --> VIEW
```

The events flow out using the **transactional outbox** pattern (covered properly in [Chapter 5](#services-resilience)) or the **Cosmos DB change feed**, travel through **Service Bus** ([Chapter 6](#services-messaging)), and a small projection worker builds the read model.

**API composition, done naively (illustrative):** Spice Route Kitchen has 40 orders today. The composer fetches them from Ordering, then calls Delivery once per order for the rider name and Accounts once per order for the rating: 81 calls for one screen, and the screen is as slow as the slowest of them. Batch endpoints (`GET /riders?orderIds=...`) cut that to 3 calls, but the screen still fails when any one service is down.

**Edge cases and exceptions:**

- **Sorting and paging across services.** "Top 20 orders by customer rating" can't be paged in Ordering, because Ordering doesn't know the ratings. Composition has to fetch everything first. That's the moment to build a read model.
- **Partial results.** If Accounts is down, should the screen show orders without ratings, or nothing? Decide per screen, and show the gap honestly ("ratings unavailable").

> **Boundary check:** read models aren't free either. They need a projection to run, monitoring for lag, and a way to **rebuild** them, which needs events you can replay. Service Bus deletes messages once they're consumed, so keep the history somewhere replayable (the outbox table, the change feed or an event stream) before you depend on rebuilding.

### CQRS, explained simply

**CQRS** stands for **Command Query Responsibility Segregation**. Big name, simple idea:

> **Aha!** Use **one model to change data** (commands) and **a different model to read data** (queries). Like a library: the **back office** catalogues and repairs books with strict rules (writes); the **front desk** has a fast, searchable index built just for visitors (reads). The front desk index is rebuilt from the back office's records.

Why bother?
- Reads and writes have **different shapes**. Writes care about rules ("an order can't be cancelled after pickup"). Reads care about convenient, denormalised views ("one document with everything the menu screen needs").
- Reads and writes have **different volumes**. SwiftBite has \~200 menu reads for every order placed.
- Reads and writes can use **different stores** and scale independently.

```mermaid
flowchart TB
  C["Client"]
  subgraph CMD["Command side"]
    API1["POST /orders<br/>PlaceOrder command"]
    H["Command handler<br/>validates rules"]
    SQL["Azure SQL<br/>normalised tables<br/>plus outbox table"]
  end
  subgraph QRY["Query side"]
    API2["GET /orders/:id/summary"]
    RM["Cosmos DB<br/>denormalised read model"]
  end
  RELAY["Outbox relay<br/>publishes OrderPlaced"]
  P["Projection<br/>updates read model"]
  C --> API1 --> H --> SQL
  SQL --> RELAY --> P --> RM
  C --> API2 --> RM
```

> **Watch out!** CQRS is **not** a whole-system architecture. Use it **where reads and writes really differ**: the menu, the partner dashboard, order tracking. A plain CRUD screen for "edit my address" doesn't need it.

**A worked example: the order that vanished for a second.** Ananya places ORD-7781. The command side saves it and returns `201 Created`. The app immediately opens the summary screen, which reads the Cosmos DB view. The projection hasn't caught up yet, so the summary says "order not found". She taps "order" again.

Fixes, from simplest: return the summary in the command's response; or read from the write side for the few seconds after a write ("read your own writes"); or show "confirming..." and poll. Never "fix" it by making the projection synchronous, which throws away the reason you split them.

**Edge case:** a projection bug that wrote wrong data for a week needs a **rebuild**: clear the view and replay events from the start. Design for that on day one, with replayable events and an idempotent projection.

### Event sourcing: storing the story, not just the ending

CQRS often gets mixed up with **event sourcing**. They're different.

- **Normal storage** saves the **current state**: "Order ORD-7781, status: Delivered."
- **Event sourcing** saves **every change as an event**, and computes current state by replaying them: "Placed → Paid → Accepted by restaurant → Rider assigned → Picked up → Delivered."

> **Aha!** Normal storage is a **bank balance**. Event sourcing is the **bank statement**. You can always compute the balance from the statement, but not the other way round.

Here's ORD-7781 stored both ways:

```mermaid
flowchart LR
  subgraph ES["Event sourcing · the statement"]
    direction TB
    e1["1 · Placed"] --> e2["2 · Paid"] --> e3["3 · Accepted by restaurant"]
    e3 --> e4["4 · Rider assigned"] --> e5["5 · Picked up"] --> e6["6 · Delivered"]
  end
  replay["Replay every event<br/>in order"]
  cur["Current state<br/>ORD-7781 · Delivered"]
  subgraph NORMAL["Normal storage · the balance"]
    row["One row<br/>ORD-7781 · Delivered"]
  end
  ES --> replay --> cur
```

| | Event sourcing worth it | Event sourcing not worth it |
|---|---|---|
| **Audit** | Regulators need every change, forever (payments ledger) | A simple log table would do |
| **Business value of history** | You'll analyse "how did orders move through statuses" | Nobody will ever look at history |
| **Temporal queries** | "What did the cart look like at 19:42?" | Only the current state matters |
| **Team experience** | Team has done it before | First time; learning curve is steep |
| **Schema evolution** | You're ready to version events forever | Events will change often and you'll hate upcasting |

SwiftBite's decision: **event sourcing only for the Payments ledger**, where an append-only history is a legal and financial necessity. Everywhere else: normal state storage plus published events. That's the common, sensible choice.

**What the ledger buys SwiftBite:** a restaurant disputes a payout. With current-state storage, Finance sees "balance: 0, paid out". With the event-sourced ledger, they replay every charge, refund and payout for that restaurant up to any minute, and find the refund that was applied twice.

> **Boundary check:** events are forever, so their schema is forever. Every version you ever wrote must stay readable, or be upcast when read. If your team isn't ready to version events for years, event sourcing is a trap.

**Edge cases and exceptions:**

- **Erasure in an append-only log.** You can't edit history to delete Ananya's address. Keep personal data out of events, or encrypt it with a per-customer key and delete the key when she asks (crypto-shredding).
- **Long streams.** An account with a million events is slow to replay. Store periodic **snapshots** and replay only the events after the latest one.

### Caching: the cheapest speed-up, and the easiest way to show wrong data

> **Aha!** "There are only two hard things in computer science: cache invalidation and naming things." (Phil Karlton). Caching is like keeping a **printed menu** at the front door so customers don't have to ask the chef. Fast, but when the chef changes a price, someone has to reprint the menu.

Where the analogy breaks: a printed menu at the door is one copy. A real cache has many copies, one per server for in-memory caches, and each must be reprinted.

| Pattern | How it works | Pros | Cons | SwiftBite use |
|---|---|---|---|---|
| **Cache-aside** (lazy loading) | App checks cache; on miss reads DB and fills cache | Simple; cache only holds what's used | First request is slow; stale until TTL or invalidation | Menu documents, restaurant details |
| **Read-through** | Cache library loads from DB on miss for you | Cleaner app code | Needs a library/provider that supports it | Via HybridCache-style libraries |
| **Write-through** | App writes cache and DB together | Cache always fresh | Every write slower; caches data nobody reads | Rider's latest position |
| **Write-behind** (write-back) | App writes cache; cache flushes to DB later | Very fast writes | Risk of losing data if cache dies | Rarely; analytics counters only |
| **Refresh-ahead** | Cache refreshes popular items before they expire | No slow misses on hot items | Extra load; refreshes things that may not be needed | Top 1% restaurants on busy nights |

Three problems to design for:
- **TTL (time to live):** how long is stale acceptable? Menu: 5 minutes is fine. Rider location: 10 seconds. Price at checkout: **zero**; always check the source of truth before charging.
- **Cache stampede:** a hot key expires and 5,000 requests hit the database at once. Fix with request coalescing (one request reloads, the others wait), jittered TTLs, or refresh-ahead.
- **Invalidation:** when Catalog changes a menu, it publishes `MenuUpdated`; a subscriber deletes or refreshes the cache key. Event-driven invalidation beats short TTLs.

**The stampede, with numbers (illustrative):** the menu of the busiest restaurant expires at 19:30:00. Without protection, the 5,000 requests in that second all miss and all read Cosmos DB. With per-instance coalescing on 10 Catalog replicas, it's at most 10 reads, one per replica. With a jittered TTL, the hot keys don't all expire in the same second in the first place ([System Design · Caching — Stampede fixes](#sd-caching/h-stampede-fixes)).

**Edge cases and exceptions:**

- **Caching "not found".** A request for a restaurant that doesn't exist yet misses every time and hits the database every time. Cache the "not found" briefly too, or a mistyped link becomes a free load test.
- **Invalidation that arrives before the write is visible.** If `MenuUpdated` is published before the new menu is readable everywhere, a reload can refill the cache with the old version. Publish after commit (the outbox), and include a version so stale refills can be spotted.

> **Boundary check:** a cache makes reads cheaper, not correct. Never charge money, check permissions or enforce stock from a cached value without a check against the owner.

Cache-aside for one menu, from the first miss to an event-driven invalidation:

```mermaid
sequenceDiagram
  participant C as Customer
  participant API as Catalog API
  participant R as Managed Redis
  participant DB as Cosmos DB
  participant INV as Invalidator
  C->>API: GET menu
  API->>R: Get menu key
  R-->>API: Miss
  API->>DB: Read the menu once
  Note over API,DB: Other requests wait, no stampede
  API->>R: Set with a 5-minute TTL
  API-->>C: Menu
  C->>API: GET menu again
  API->>R: Get menu key
  R-->>API: Hit
  API-->>C: Menu, no database read
  Note over API,DB: The restaurant changes a price
  API->>DB: Save the new price
  API->>INV: MenuUpdated via Service Bus
  INV->>R: Remove the menu key
```

### Consistency: strong vs eventual

When data lives in several places, you must choose **how fresh** each copy must be.

- **Strong consistency:** every reader sees the latest write immediately. Easy to reason about. Costs latency and availability, especially across regions.
- **Eventual consistency:** copies converge "soon" (usually milliseconds to seconds). Faster and more available. Readers may briefly see old data.

> **Aha!** Eventual consistency is how the **real world** works. When you pay at a restaurant, the restaurant's bank doesn't see the money instantly; it settles later. Nobody panics. The trick is to know **which data can wait** and which can't.

Where the analogy breaks: the restaurant's bank settling late is harmless because nobody acts on the missing money. In software, a service that reads stale data may **act** on it, such as dispatching a rider to a cancelled order.

| Data | Can it be a few seconds stale? | Choice |
|---|---|---|
| Order total at payment time | No | Strong: read from Ordering's own SQL |
| Coupon still valid | No, at charge time | Check the source (Promotions) at checkout; cached copy only for display |
| Menu shown to browsing customers | Yes | Eventual: cached read model |
| Rider position on the map | Yes (seconds) | Eventual: Redis + Cosmos DB |
| Partner dashboard "orders today" | Yes | Eventual: CQRS view |
| Customer's own new address right after saving | Ideally no | "Read your own writes": read from the owning service right after a change |

Cosmos DB makes this choice explicit with **five consistency levels**:

| Level | What readers get | Latency and availability | Use when |
|---|---|---|---|
| **Strong** | Always the latest committed write | Highest latency; limited with multi-region writes | Rare; must never read stale data |
| **Bounded staleness** | At most K versions or T seconds behind | High | Need a guaranteed maximum lag |
| **Session** (default) | Within one session: read your own writes, in order | Low latency, good availability | Most apps; per-user consistency |
| **Consistent prefix** | Never out of order, maybe behind | Low | Event-like data where order matters |
| **Eventual** | Will converge, no ordering guarantee | Lowest latency, highest availability | Counters, likes, non-critical views |

SwiftBite uses **Session** consistency for almost everything in Cosmos DB, which gives each user "read your own writes" without paying for global strong consistency.

**Edge case: whose session?** In Cosmos DB, a session is identified by a session token held by the client. If Ananya's save goes through one Catalog replica and her next read lands on another with a different client, the read may not see her write. Pass the session token along (for example in a response header the app sends back), or route her reads to the owner's write side for a moment.

> **Boundary check:** consistency levels describe one Cosmos DB account. Nothing in them makes **two services** consistent with each other; across services you're always eventual, and sagas and reconciliation ([Chapter 5](#services-resilience)) cover the gap.

## Monolith vs microservices

| Concern | In the monolith | In microservices |
|---|---|---|
| **Getting related data** | One SQL `JOIN` across tables | API composition, read models or replicated data |
| **Changing two things together** | One ACID transaction | One service per transaction + events + sagas ([Chapter 5](#services-resilience)) |
| **Schema changes** | One migration, one deploy | Each service migrates its own store; contracts versioned separately |
| **Reporting** | Query the production DB (and slow everyone down) | A separate analytics store fed by events or replication |
| **Consistency** | Strong by default | Strong inside a service, eventual across services |
| **Technology choice** | One engine for everything | Best store per service (polyglot) |
| **Scaling reads** | Scale the whole database | Scale each service's store separately; cache and read models for hot paths |
| **Data deletion (privacy)** | `DELETE` in a few tables | Every service that holds a copy must delete its part |
| **Seeing who uses the data** | Hard (any query can touch any table) | Clear: only the owner touches its store |

> **Aha!** In a monolith, **joins are free and ownership is invisible**. In microservices, **ownership is visible and joins are expensive**. You're trading one problem for another, on purpose.

> **Mini-challenge:** Finance wants a nightly report joining every order with its payment and its restaurant payout. A developer suggests a composer that calls Ordering and Payments for every order of the day. What do you recommend?

<details><summary>Answer</summary>

Not composition: it means hundreds of thousands of calls against live services, at night, when the batch jobs run too. Feed an analytics store instead, with mirroring or events from Ordering and Payments, and run the join there. The report becomes minutes behind rather than live, which is fine for a nightly report.

</details>

## The Azure solution

### SwiftBite's data architecture after the split

```mermaid
flowchart TB
  subgraph SVC["Services, each owns its store"]
    ORD["Ordering"]
    PAY["Payments"]
    CAT["Catalog"]
    DEL["Delivery"]
    PRO["Promotions"]
  end
  subgraph STORES["Azure data stores"]
    S1["Azure SQL · ordering-db<br/>plus outbox"]
    S2["Azure SQL · payments-db<br/>event-sourced ledger"]
    S3["Cosmos DB · catalog<br/>menu documents"]
    S4["Cosmos DB · delivery<br/>rider pings with TTL"]
    S5["Azure SQL · promotions-db"]
    R["Azure Managed Redis<br/>cache, sessions, counters"]
  end
  ORD --> S1
  PAY --> S2
  CAT --> S3
  DEL --> S4
  PRO --> S5
  CAT --> R
  DEL --> R
```

| Azure resource | Used by | Why this one |
|---|---|---|
| **Azure SQL Database** (General Purpose or Hyperscale), one database per service in an **elastic pool** for smaller services | Ordering, Payments, Promotions, Accounts | Mature ACID transactions, EF Core support, familiar to the team; pools share cost for small DBs |
| **Azure Cosmos DB for NoSQL** | Catalog read model, Delivery tracking, Notifications log, CQRS views | Single-digit-millisecond reads at scale, flexible JSON, change feed, TTL, multi-region |
| **Azure Managed Redis** (the recommended Redis offering; Azure Cache for Redis is being retired, check the dates) | Everyone | Hot cache, sessions, rate-limit counters, latest rider position |
| **Azure Blob Storage** | Catalog images, exports | Cheap durable storage, served via Front Door |
| **Azure Database for PostgreSQL flexible server** | Option for teams that prefer Postgres (JSONB, extensions) | Open-source engine, strong relational features |

> **Boundary check:** the elastic pool shares compute between the smaller services' databases. Set per-database minimum and maximum limits, or one busy Promotions campaign can still starve Accounts. Ordering and Payments, the money path, sit outside any pool the others can crowd.

#### Choosing a store: a quick rule

| If the service needs… | Choose |
|---|---|
| Multi-row transactions, complex relational rules, reporting joins inside the service | **Azure SQL** (or PostgreSQL) |
| Massive read/write scale, simple access by key, flexible documents, global distribution | **Cosmos DB** |
| Microsecond reads of hot data, counters, expiring keys | **Azure Managed Redis** (as a cache, not the source of truth) |
| Files, images, large objects | **Blob Storage** |
| Open-source preference, rich SQL plus JSON, extensions | **PostgreSQL** |

### Designing the Cosmos DB partition key (the decision you can't easily undo)

Cosmos DB spreads data across **physical partitions** using the **partition key** you choose. A good key gives **even spread** and keeps **common queries inside one partition**.

> **Watch out!** You can't simply change a container's partition key later. Changing it means creating a new container and migrating the data. Spend an hour here; save a month later.

**The everyday analogy:** a sorting office that splits mail by postcode keeps every sorter busy. Split it by city, and on Friday night the Lakeview sorter drowns while the rest stand idle.

| Container | Candidate key | Verdict |
|---|---|---|
| `menus` | `/restaurantId` | **Good.** Menu screen reads one restaurant at a time; thousands of restaurants spread load |
| `menus` | `/city` | Bad: Lakeview city becomes one giant hot partition on Friday night |
| `riderPings` | `/riderId` | **Good.** Each rider writes their own stream; queries are "this rider's recent pings" |
| `riderPings` | `/timestamp` hour | Bad: all writes for the current hour hit one partition |
| `partnerOrdersView` | `/restaurantId` | **Good.** The partner dashboard always filters by restaurant |

For very large single keys (a mega-restaurant chain with millions of items), Cosmos DB also supports **hierarchical partition keys** (for example `/restaurantId` then `/menuSection`).

**Edge cases and exceptions:**

- **One logical partition has a size limit.** Everything for one key value must fit in one logical partition (check the current limit in the docs). A mega-chain under one `restaurantId` is exactly where hierarchical keys help ([Databases in Depth · Ch 7 — Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys)).
- **Queries without the key.** A query that doesn't filter on the partition key fans out to every partition and costs more request units. "All orders for Ananya" on a container keyed by `restaurantId` is one of those; give it its own view.

### Code: CQRS on Azure, end to end

#### 1. The command side writes to Azure SQL, with an outbox

```csharp
// Ordering service · PlaceOrder command handler (shape only — check names against the package version you install)
public sealed record PlaceOrder(Guid CustomerId, Guid RestaurantId, IReadOnlyList<CartLine> Lines, string? CouponCode);

internal sealed class PlaceOrderHandler(OrderingDbContext db, IPricingClient pricing, TimeProvider clock)
{
    public async Task<Guid> HandleAsync(PlaceOrder cmd, CancellationToken ct)
    {
        // Price comes from the source of truth, never from a cache
        var priced = await pricing.PriceCartAsync(cmd.RestaurantId, cmd.Lines, cmd.CouponCode, ct);

        var order = Order.Place(cmd.CustomerId, cmd.RestaurantId, priced, clock.GetUtcNow());

        db.Orders.Add(order);
        db.OutboxMessages.Add(OutboxMessage.From(new OrderPlaced(
            order.Id, order.CustomerId, order.RestaurantId, order.Total, order.PlacedAtUtc)));

        // ONE local transaction: the order and its event are saved together, or not at all
        await db.SaveChangesAsync(ct);
        return order.Id;
    }
}
```

A background **outbox relay** reads unsent rows from `OutboxMessages` and publishes them to Service Bus. Why not publish directly inside the handler? Because "save to SQL" and "publish to Service Bus" can't be one transaction: if the app crashes between them, you either lose the event or publish an event for an order that was never saved. The outbox fixes this. It gets its full treatment in [Chapter 5](#services-resilience).

#### 2. The projection builds a Cosmos DB read model

```csharp
// Partner view projection · a worker subscribed to the order-events topic (shape only)
public sealed class PartnerOrdersProjection(CosmosClient cosmos, ServiceBusClient bus) : BackgroundService
{
    private readonly Container _view = cosmos.GetContainer("partner", "partnerOrdersView");

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        await using var processor = bus.CreateProcessor("order-events", "partner-view",
            new ServiceBusProcessorOptions { AutoCompleteMessages = false, MaxConcurrentCalls = 16 });

        processor.ProcessMessageAsync += async args =>
        {
            var evt = IntegrationEvent.Parse(args.Message);   // OrderPlaced, RiderAssigned, OrderDelivered...
            await (evt switch
            {
                OrderPlaced e => _view.UpsertItemAsync(PartnerOrderDoc.FromPlaced(e),
                                    new PartitionKey(e.RestaurantId.ToString()), cancellationToken: ct),
                RiderAssigned e => PatchAsync(e.RestaurantId, e.OrderId,
                                    PatchOperation.Set("/riderName", e.RiderDisplayName), ct),
                OrderDelivered e => PatchAsync(e.RestaurantId, e.OrderId,
                                    PatchOperation.Set("/status", "Delivered"), ct),
                _ => Task.CompletedTask
            });
            await args.CompleteMessageAsync(args.Message, ct);
        };
        processor.ProcessErrorAsync += _ => Task.CompletedTask;   // log it; Service Bus will redeliver

        await processor.StartProcessingAsync(ct);
        await Task.Delay(Timeout.Infinite, ct);
    }

    private Task PatchAsync(Guid restaurantId, Guid orderId, PatchOperation op, CancellationToken ct) =>
        _view.PatchItemAsync<PartnerOrderDoc>(orderId.ToString(),
            new PartitionKey(restaurantId.ToString()), [op], cancellationToken: ct);
}
```

Notice two things:
- **Upserts and patches are idempotent:** processing the same event twice gives the same result. Service Bus delivers **at least once**, so duplicates will happen.
- **Out-of-order events:** `RiderAssigned` could arrive before `OrderPlaced`. Production projections store a version or timestamp per document and ignore older updates, or create a placeholder document that later events fill in.

> **Mini-challenge:** in the code above, `RiderAssigned` for a new order arrives two seconds before its `OrderPlaced`. Trace what happens.

<details><summary>Answer</summary>

`PatchItemAsync` finds no document and throws "not found". The handler never reaches `CompleteMessageAsync`, so the message is abandoned and Service Bus redelivers it. If `OrderPlaced` lands before the delivery limit, a later retry succeeds. If it's delayed longer, the message is dead-lettered and the rider name never appears. That's why production projections create a placeholder on "not found" or keep a version per document.

</details>

#### 3. The query side is a single, cheap read

```csharp
app.MapGet("/partner/{restaurantId:guid}/orders/today", async (Guid restaurantId, CosmosClient cosmos) =>
{
    var view = cosmos.GetContainer("partner", "partnerOrdersView");
    var query = new QueryDefinition("SELECT * FROM c WHERE c.placedDate = @today ORDER BY c.placedAtUtc DESC")
        .WithParameter("@today", DateOnly.FromDateTime(DateTime.UtcNow).ToString("yyyy-MM-dd"));

    var results = new List<PartnerOrderDoc>();
    using var it = view.GetItemQueryIterator<PartnerOrderDoc>(query,
        requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKey(restaurantId.ToString()) });
    while (it.HasMoreResults) results.AddRange(await it.ReadNextAsync());
    return Results.Ok(results);
});
```

One partition, one query, no calls to Ordering, Delivery or Accounts. If any of them is down, the partner dashboard still works.

**Edge case: whose "today"?** The query uses the UTC date. For a restaurant open until 1 a.m., orders after midnight UTC drop off "today's" list. Store the restaurant's local business date in the document and query by that.

#### The Cosmos DB change feed: an alternative event source

When the **owning service itself stores data in Cosmos DB** (like Catalog), you don't need an outbox. The **change feed** is a built-in, ordered (per partition) log of every insert and update. A change feed processor (or an Azure Function with a Cosmos DB trigger) can publish `MenuUpdated` events or update other views.

```csharp
// Catalog · publish MenuUpdated from the Cosmos DB change feed (shape only)
var processor = cosmos.GetContainer("catalog", "menus")
    .GetChangeFeedProcessorBuilder<MenuDoc>("menu-publisher", async (changes, ct) =>
    {
        foreach (var menu in changes)
            await publisher.PublishAsync(new MenuUpdated(menu.RestaurantId, menu.Version), ct);
    })
    .WithInstanceName(Environment.MachineName)
    .WithLeaseContainer(cosmos.GetContainer("catalog", "leases"))
    .Build();
await processor.StartAsync();
```

> **Watch out!** The change feed (in its default "latest version" mode) shows **inserts and updates, not deletes**. Use **soft deletes** (`isDeleted: true` with a TTL) so that deletions also appear in the feed. Cosmos DB also has an "all versions and deletes" change feed mode; check its current status on Microsoft Learn.

**Edge cases and exceptions:**

- **Intermediate versions can be skipped.** In latest-version mode, two quick updates to one menu may arrive as only the final version. Fine for "menu changed"; not fine if every step matters.
- **Batches are retried whole.** If publishing fails halfway through a batch, the whole batch is delivered again, so some `MenuUpdated` events go out twice. Consumers must be idempotent.

### Code: caching with Azure Managed Redis

Cache-aside for menus, with stampede protection and event-driven invalidation:

```csharp
// Catalog API · cache-aside with request coalescing (shape only)
// HybridCache (Microsoft.Extensions.Caching.Hybrid) combines an in-memory L1 cache, a Redis L2 cache,
// and stampede protection: concurrent misses for the same key trigger only ONE factory call.
builder.Services.AddStackExchangeRedisCache(o =>
    o.Configuration = builder.Configuration["Redis:Endpoint"]);   // prefer Entra ID auth over keys (Chapter 10)
builder.Services.AddHybridCache(o =>
{
    o.DefaultEntryOptions = new HybridCacheEntryOptions
    {
        Expiration = TimeSpan.FromMinutes(5),            // Redis copy
        LocalCacheExpiration = TimeSpan.FromSeconds(30)  // in-process copy
    };
});

app.MapGet("/menus/{restaurantId:guid}", async (Guid restaurantId, HybridCache cache, IMenuRepository repo, CancellationToken ct) =>
{
    var menu = await cache.GetOrCreateAsync(
        $"menu:{restaurantId}",
        async token => await repo.GetMenuAsync(restaurantId, token),   // runs once even under a stampede
        tags: [$"restaurant:{restaurantId}"],
        cancellationToken: ct);
    return menu is null ? Results.NotFound() : Results.Ok(menu);
});

// Invalidation: when Catalog publishes MenuUpdated, a subscriber removes the cache entry
public sealed class MenuCacheInvalidator(HybridCache cache)
{
    public Task HandleAsync(MenuUpdated e, CancellationToken ct) =>
        cache.RemoveByTagAsync($"restaurant:{e.RestaurantId}", ct).AsTask();
}
```

> **Watch out!** With an in-process L1 cache on **many instances**, removing a key in Redis doesn't clear the in-memory copies on other instances. Keep the L1 lifetime short (30 seconds here), or broadcast invalidations to all instances. Check how your caching library handles distributed invalidation.

**Edge case: coalescing is per instance.** `HybridCache` makes concurrent misses share one factory call **within one process**. Ten replicas can still make ten calls for the same key, which is usually fine; if it isn't, add refresh-ahead for the hottest keys.

The latest rider position uses Redis directly, with a short expiry:

```csharp
// Delivery · write-through of the latest position (shape only)
public async Task OnPingAsync(RiderPing ping, IDatabase redis, Container pings, CancellationToken ct)
{
    // Hot path: latest position, expires if the rider goes silent
    await redis.StringSetAsync($"rider:{ping.RiderId}:pos",
        JsonSerializer.Serialize(new { ping.Lat, ping.Lng, ping.AtUtc }),
        expiry: TimeSpan.FromSeconds(30));

    // History: Cosmos DB with TTL so old pings delete themselves (for example after 7 days)
    await pings.CreateItemAsync(ping with { Ttl = 7 * 24 * 3600 },
        new PartitionKey(ping.RiderId.ToString()), cancellationToken: ct);
}
```

> **Try this yourself:** Run a local Redis (or use Aspire, formerly .NET Aspire, to spin one up), put a 2-second artificial delay in your repository method, then hammer the endpoint with 200 concurrent requests. Without stampede protection, you'll see 200 repository calls on the first miss. With `HybridCache`, you should see one.

### Reporting and analytics without hurting checkout

Remember the 16:05 incident's quieter twin: reports competing with checkout. With data split across services, **reporting needs its own home**.

| Option | How it works | Freshness | Best for | Watch out |
|---|---|---|---|---|
| **Readable secondary / read replica** | Point reports at a read-only replica of one service's DB (Azure SQL Business Critical/Premium readable secondary; geo-replicas; PostgreSQL read replicas) | Near real time | Reports about one service's data | Still one service only; no cross-service joins |
| **Azure SQL Hyperscale named replicas** | Separate read-only compute on the same storage, sized independently | Near real time | Heavy reporting on a big Hyperscale DB | Hyperscale tier needed |
| **Analytics store fed by events** | Projections write events into a warehouse or lakehouse | Seconds to minutes | Cross-service analytics, finance reports | Need to model the warehouse |
| **Microsoft Fabric with database mirroring** | Near-real-time replication of operational databases (such as Azure SQL and Cosmos DB) into OneLake for analytics | Near real time | Analytics across many services without building pipelines | Check which sources are supported and generally available on Microsoft Learn |

SwiftBite's approach: **per-service reports** use readable replicas; **cross-service analytics** (finance, growth, restaurant performance) live in an analytics platform fed by mirroring and events. **No report ever runs on a primary OLTP database again.** That alone ended the Friday-night slowdowns from [Chapter 1](#services-monolith).

> **Boundary check:** a readable replica protects the primary from report load, but it's still one service's schema. The moment a report needs another service's data, it belongs in the analytics store, not in a replica plus a cross-service join.

### Reference data: the data everybody needs

Some data is needed everywhere: **cities, cuisines, currencies, tax rates, opening hours rules**. Rules for reference data:
- **One owner** (often Catalog, or a small "Reference Data" service).
- **Published as events** or as a versioned snapshot file; consumers keep a **local read-only copy**.
- **Changes are rare and additive**: never repurpose an ID.
- Consumers **cache it aggressively** (hours) because it rarely changes.

**A worked example: a tax rate changes.** The rate for delivered food changes on the first of next month (illustrative). The owner publishes the new rate a week early with an **effective date**. Every consumer stores both rows, and on the first, orders automatically use the new one. No midnight deploy, no race between services switching at slightly different moments.

**Edge case:** a consumer that was down for a week has missed the event. Publish reference data as a full versioned snapshot as well as change events, so a lagging consumer can catch up in one read.

### Migrating data out of the monolith safely

Extracting the Catalog data from `swiftbite-prod` into Cosmos DB took SwiftBite six weeks. Here's the sequence that worked, and the trap they avoided.

> **Watch out!** The tempting approach is **dual writes**: the app writes to the old SQL table **and** the new Cosmos DB in the same request. It looks simple and fails quietly: if the second write fails or the app crashes between the two, the stores drift apart forever and nobody notices for weeks. Avoid dual writes from application code.

**The everyday analogy:** moving house while still living in it. You set up mail forwarding first (the change stream), move the old boxes (the backfill), check nothing's missing (verify), sleep in the new house (switch reads), change your address everywhere (switch writes), and only then hand back the keys.

```mermaid
flowchart TB
  S1["1 · Owner decided<br/>Catalog service owns menus"]
  S2["2 · Stream changes out<br/>outbox or CDC from the monolith"]
  S3["3 · Backfill history<br/>bulk copy old rows into Cosmos DB"]
  S4["4 · Verify<br/>counts, checksums, sampled comparisons"]
  S5["5 · Switch reads<br/>new service reads its own store"]
  S6["6 · Switch writes<br/>new service becomes the only writer"]
  S7["7 · Stop the stream<br/>drop old tables after a safety period"]
  S1 --> S2 --> S3 --> S4 --> S5 --> S6 --> S7
```

| Step | Detail |
|---|---|
| **Stream changes** | The monolith writes an outbox event (`MenuItemChanged`) in the same transaction as the table change; or use **change data capture (CDC)** on Azure SQL to read changes from the log. |
| **Backfill** | A one-off job copies existing rows. Run it **after** the stream starts, and make it idempotent (upserts with versions), so changes during the backfill are not lost. |
| **Verify** | Compare row counts per restaurant, checksums of key fields, and a random sample of full records, daily, until the difference is zero for a week. |
| **Switch reads** | Behind a feature flag. Compare responses from old and new paths in shadow mode first. |
| **Switch writes** | The new service becomes the **single writer**. The monolith's menu screens now call the Catalog API. |
| **Clean up** | Keep old tables read-only for a safety period, then drop them. Revoke the monolith's permissions first so anything still using them fails loudly in testing. |

> **Boundary check:** this sequence assumes the new store can represent the old data. If the shape changes (rows become documents, IDs change), the translation belongs in the stream and the backfill, tested on real data. And during the window between "switch reads" and "switch writes", the new store lags the old one by the stream's delay.

### Deleting a customer across services (privacy requests)

A customer asks SwiftBite to delete their account. In the monolith, that was a few `DELETE` statements. Now Ananya's data lives in **Accounts, Ordering, Delivery, Notifications, Promotions, the read models, the caches and the analytics store**.

The pattern that works:
1. **Customer Accounts** owns the request. It records `ErasureRequested` and publishes **`CustomerErasureRequested`** (with only the customer ID).
2. **Every service that holds personal data subscribes** and deletes or anonymises its part (for example, keeps order totals for accounting but replaces name and address with "erased").
3. Each service publishes **`CustomerErasureCompleted { service, customerId }`**.
4. Accounts tracks completions and **escalates** if a service hasn't confirmed within the deadline.
5. Caches expire naturally or are cleared by the same event; read models are rebuilt or patched.
6. **Logs and traces** must not contain personal data in the first place (see [Chapter 4](#services-observability)), so they don't need scrubbing.

Here's the flow for Ananya's request, end to end:

```mermaid
sequenceDiagram
  participant ACC as Customer Accounts
  participant SB as Service Bus
  participant ORD as Ordering
  participant DEL as Delivery
  participant NOT as Notifications
  Note over ACC: Ananya asks to delete her account
  ACC->>ACC: Record ErasureRequested
  ACC->>SB: CustomerErasureRequested
  par Ordering
    SB->>ORD: Erasure requested
    ORD->>ORD: Anonymise, keep totals
    ORD->>SB: Erasure completed
  and Delivery
    SB->>DEL: Erasure requested
    DEL->>DEL: Delete or anonymise
    DEL->>SB: Erasure completed
  and Notifications
    SB->>NOT: Erasure requested
    NOT->>NOT: Delete or anonymise
    NOT->>SB: Erasure completed
  end
  SB->>ACC: CustomerErasureCompleted events
  opt No confirmation by the deadline
    ACC->>ACC: Escalate
  end
```

> **Aha!** Keep a **data inventory**: a simple table of "which service stores which personal fields, and how it handles erasure". It's the map you'll need for every privacy request, every audit and every security review ([Chapter 10](#services-security)).

**Edge cases and exceptions:**

- **Backups.** Last week's backup still holds Ananya's address. Document how long backups live and make sure restored data is re-erased (replay the erasure requests after any restore).
- **Messages in flight.** An `OrderPlaced` with her address may sit in a queue or dead-letter queue. Keep personal data out of events where you can; send IDs, and let consumers fetch details from the owner.
- **Legal holds.** Payments may be required to keep transaction records for years. Anonymise what you can, keep what the law demands, and record why.

### Pros, cons and trade-offs

| Decision | Pros | Cons | Choose when |
|---|---|---|---|
| **Database per service** | True independence; schema and load isolation; right store per service | More databases to run; no cross-service joins or transactions | Services are truly independent and owned by different teams |
| **Schema per service** (stepping stone) | Cheap; stops accidental cross-table access | Load and engine still shared | Early in the extraction journey |
| **API composition** | Simple; always fresh | Runtime coupling; slow with many services | Few services, small results, low traffic |
| **CQRS read models** | Fast queries; isolation from source services | Eventual consistency; more moving parts | Busy, read-heavy, multi-service screens |
| **Event sourcing** | Full history; audit; replays | Steep learning; schema evolution pain | Ledgers and true audit needs only |
| **Caching** | Huge speed-up, lower DB cost | Staleness; invalidation bugs | Read-heavy data that tolerates seconds or minutes of staleness |
| **Polyglot persistence** | Best tool per job | More skills, tools and backups | Clear differences in data shape or scale |

## Production war stories

> **Production war story: the cache that served yesterday's prices.** After launching menu caching, a restaurant raised its prices at 18:00. The menu cache had a 24-hour TTL "for speed". Customers saw old prices, checkout charged new prices (correctly, from the source of truth), and support got 600 angry chats. **Lesson:** short TTLs plus **event-driven invalidation** (`MenuUpdated` clears the key), and always price checkout from the owning service.

> **Production war story: the hot partition on cricket night.** An early version of the delivery read model used `/city` as its Cosmos DB partition key. On a big cricket night, every order in Lakeview hit one logical partition, requests were throttled with **429 (request rate too large)**, and the partner dashboard lagged by 20 minutes. **Lesson:** model the partition key on the **busiest real query and write pattern**, test with production-like load (Azure Load Testing, [Chapter 11](#services-scale)), and remember that changing the key means a new container and a migration.

> **Production war story: the projection that fell behind silently.** A bug made the partner-view projection crash on one malformed event. Service Bus retried it until it went to the **dead-letter queue**, which nobody watched. The dashboard quietly stopped updating for one restaurant for three days. **Lesson:** alert on dead-letter queue depth and on **projection lag** (time between event and view update). More in [Chapter 4](#services-observability) and [Chapter 5](#services-resilience).

## Interview corner

1. **Why is a shared database an anti-pattern in microservices?** It creates hidden schema, load and deployment coupling, so teams can't change or scale independently. See [Interview bank · Junior and mid-level](#services-interview-junior).
2. **How do you query data that lives in three services?** API composition for small, live results; CQRS read models built from events for busy or complex views; local replicated copies for a few reference fields.
3. **What's the difference between CQRS and event sourcing?** CQRS separates read and write models. Event sourcing stores changes as an append-only sequence of events. You can use either without the other. More in [Interview bank · Senior](#services-interview-senior).
4. **How would you pick a Cosmos DB partition key?** High cardinality, even distribution of storage and throughput, and keeping the most common queries within one partition; validated under realistic load.
5. **How do you migrate data out of a monolith without downtime?** Stream changes out (outbox or CDC), backfill idempotently, verify, switch reads, switch writes to a single owner, then clean up. Avoid dual writes from application code. See [Interview bank · Principal and architect](#services-interview-principal).

## Check your understanding

1. Schema per service stopped Thursday's column-rename outage. Why didn't it stop the 94% CPU?

<details><summary>Answer</summary>

Permissions separate who can see which tables, not who uses the CPU. Menu reads still ran on the same compute as checkout until Catalog moved to its own store.

</details>

2. What happens if a projection worker reads from a Service Bus subscription and you later need to rebuild the read model from scratch?

<details><summary>Answer</summary>

Service Bus has already deleted the consumed messages, so there's nothing to replay. Keep a replayable history (the outbox table, the change feed or an event stream) if you plan to rebuild.

</details>

3. Ananya saves a new address and immediately sees the old one. Name the problem and one fix.

<details><summary>Answer</summary>

A read-your-own-writes gap: the read hit a lagging copy or another Cosmos DB session. Read from the owner right after a write, or pass the session token along.

</details>

4. Which would you choose for "orders today with rider names" on a busy partner dashboard: API composition or a CQRS read model?

<details><summary>Answer</summary>

A read model. It's busy, joins three services and must keep working when one of them is down. Composition suits small, low-traffic, live views.

</details>

5. Why is `/city` a bad partition key for SwiftBite's delivery view?

<details><summary>Answer</summary>

Load concentrates on one city at peak, creating a hot partition that is throttled with 429s, as on cricket night. Use a high-cardinality key that matches the busiest query, such as `/restaurantId`.

</details>

6. What's wrong with the app writing to both the old SQL table and the new Cosmos DB container during a migration?

<details><summary>Answer</summary>

Dual writes drift silently whenever one write fails or the app crashes between them. Stream changes from one source (outbox or CDC), backfill idempotently and verify.

</details>

## Key takeaways

- Splitting code without splitting data gives you a **distributed monolith**. The database is the last and most dangerous shared thing.
- **Each service owns its data**; others use its **API or events**. Often the real fix is to move behaviour to where the data lives.
- **Schema per service** is a stepping stone; **database per service** is the goal for truly independent services.
- Choose stores per need (**polyglot persistence**): Azure SQL for transactions, Cosmos DB for scale and documents, Azure Managed Redis for hot data, Blob for files.
- Answer cross-service questions with **API composition**, **CQRS read models**, or **replicated copies**, and make projections **idempotent**.
- Use **event sourcing** only where history is truly valuable (SwiftBite: the Payments ledger).
- Cache with clear **TTLs**, **stampede protection** and **event-driven invalidation**; never charge money from a cache.
- Decide **strong vs eventual consistency** per piece of data, not per system.
- Migrate data with **streams, backfills and verification**, never with dual writes.
- Keep a **data inventory** so privacy requests and audits are possible.

## Sources

- Microsoft Learn, Azure Architecture Center: "Data considerations for microservices", "Database-per-microservice", "CQRS pattern", "Event Sourcing pattern", "Cache-Aside pattern", "Materialized View pattern", "Transactional Outbox pattern with Azure Cosmos DB".
- Microsoft Learn: "Partitioning and horizontal scaling in Azure Cosmos DB", "Hierarchical partition keys", "Consistency levels in Azure Cosmos DB", "Change feed in Azure Cosmos DB", "Time to Live in Azure Cosmos DB".
- Microsoft Learn: "Azure SQL Database Hyperscale named replicas", "Elastic pools", "Change data capture in Azure SQL Database".
- Microsoft Learn: "What is Azure Managed Redis?" and the Azure Cache for Redis retirement guidance.
- Microsoft Learn: "HybridCache library in ASP.NET Core".
- Microsoft Learn: "Mirroring in Microsoft Fabric".
- Chris Richardson, microservices.io: "Database per service", "API Composition", "CQRS", "Event sourcing", "Transactional outbox".
- Martin Fowler, "CQRS" and "Event Sourcing", martinfowler.com.
- Sam Newman, *Monolith to Microservices* (2019), chapter 4: "Decomposing the Database".
- Martin Kleppmann, *Designing Data-Intensive Applications* (2017).
