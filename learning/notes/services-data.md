---
title: Chapter 3 · Who owns the data
track: Services
date: 2026-12-01
summary: If you split the code but not the data, you get a distributed monolith. This chapter shows how SwiftBite gave every service its own data on Azure, with a database per service, different database types, CQRS read models, caching and data sync through events.
---

One column in a table has an ugly name. Somebody gives it a better one, runs the tests, and all of them pass. A few minutes later, a hungry stranger pays for it. After this chapter, you can give each service its own data, and still answer questions that need data from several services.

## Learning objectives

After reading this page, you'll be able to:

- Explain why a shared database ties services together
- Choose a data store for each service
- Read data from several services with read models and caching
- Keep copies of data in step using events

## In short

A service that shares its database with other services is not independent. It is only a monolith with extra network steps. Each service must **own its data**. Others reach it only through **its API or its events** (messages that say what happened).

On Azure this means:

- choose the right data store for each service (Azure SQL, Cosmos DB, Azure Managed Redis, Blob, PostgreSQL);
- answer questions that need several services with **read models** (copies shaped for reading) built from events;
- cache with care;
- accept **eventual consistency** (data agrees a little later) where the business can live with it.

> **Related tracks:** [Databases in Depth: The ShopScale story and cross-link map](#db-story);
> [Databases in Depth: Ch 4 · Concurrency, isolation levels, locking and deadlocks](#db-concurrency);
> [Databases in Depth: Ch 7 · Thinking in NoSQL: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning).

## Words you need

| Word | Simple meaning |
|---|---|
| Schema | A named group of tables, or the shape of the data |
| Coupling | How much one part depends on another part |
| Elastic pool | Several Azure SQL databases that share one amount of compute |
| Read model | A copy of data shaped for fast reading |
| Projection | Code that builds a read model from events |
| CQRS | One model to change data, another to read it |
| Event sourcing | Save every change as an event, not only the latest state |
| Cache | A fast, temporary copy of data |
| TTL | Time to live: how long a copy is kept |
| Stale | Old; not the latest value |
| Partition key | The field that decides which partition holds a row |
| Outbox | A table of messages that are saved now and sent later |
| Idempotent | Safe to repeat. Doing it twice gives the same result |
| Backfill | A one-time copy of old data into a new store |

## The crisis

It is **year 2**. SwiftBite has more than **1 million users**. Notifications and Delivery Tracking run as separate services ([Chapter 2](#services-breaking-monolith)). The team is moving Catalog and Promotions out. The dashboards look healthy. Everyone feels very modern.

There is one small fact that nobody wants to talk about: **every service still connects to the same Azure SQL database**, `swiftbite-prod`.

**Thursday, 16:05.** The Promotions team releases a small clean-up. They rename the column `promotions.Coupons.DiscountPct` to `DiscountPercent`, because they did not like the old name. They update their service. Their tests pass. Their deployment succeeds.

**Thursday, 16:06.** The Ordering service starts to throw errors. It reads `promotions.Coupons` directly, through a SQL view (a saved query), to check coupons at checkout. Nobody remembered this.

```text
Microsoft.Data.SqlClient.SqlException:
  Invalid column name 'DiscountPct'.
```

Every order with a coupon fails. It is Thursday evening, during a "30% off" offer, so that is **almost every order**.

At 16:09 a support agent posts the first customer screenshot in the incident channel: "Code SPICE30 not valid. Is the sale fake?" In ten minutes there are forty more. In the Promotions channel, someone is still happy about the clean-up.

**Thursday, 16:31.** Amit finds the view. The Promotions team did not know it existed. The Ordering team did not know that Promotions was renaming anything. Coupon checkouts failed for **25 minutes**.

**Thursday, 19:20.** Meera sees a second, quieter problem. The database is at **94% CPU**. She opens Query Store (a tool that shows which queries use the database most).

About **90% of the load is menu reads**, because millions of customers look at restaurants and menus every evening. The same database also saves checkouts. When menus are busy, checkout slows down, and a slow checkout loses orders.

At the Friday review, Anita says what everyone is thinking: "We split the **code**. We did not split the **data**. We built a distributed monolith."

You agree. "The database is the last shared thing. It is also the most dangerous one, because nobody can see who depends on what."

## The concept in plain English

The rule of this chapter fits in two short sentences:

> [!IMPORTANT]
> Each service owns its data. Others must use its API or its events, not its tables.

### The shared-database trap

> **Aha!** A database that services share is like a **shared fridge** in an office. Anyone can take anything. Nobody knows who owns the milk. Someone "cleans up" and throws away your lunch. And when the fridge breaks, nobody eats.

But at a fridge you can at least see who takes what. A database does not show this. Promotions could not see Ordering's hidden view until it broke.

**In plain English:** if two services read the same tables, neither can change those tables alone. They are one system that looks like two.

A shared database creates **hidden coupling**:
- **Schema coupling:** any team can break another team by changing a table.
- **Load coupling:** one service's heavy queries slow down everyone.
- **Deployment coupling:** teams must plan database changes together. For example, Promotions would need a meeting with Ordering before it renames one column.
- **Technology coupling:** everyone must use one database engine, even when another would be better.
- **Unclear ownership:** if three services write to `Orders`, who is responsible for its rules?

Here is Thursday's database as a diagram, with the schema coupling and load coupling that hurt SwiftBite:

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

The rule that fixes this is easy to say and hard to do:

> **Each service owns its data. Other services may get it only through that service's API or its published events. No hidden ways in. No shared tables. No "just this one view".**

> **Boundary check:** the rule is about **who owns** the data, not about servers. Databases of several services can be on one server or in one elastic pool. Modules of a modular monolith can share one database, if nobody reads another owner's tables. The rule also allows copies. It does not allow copies that the owner does not know about.

**Edge cases and exceptions:**

- **"Harmless" read-only access.** A reporting tool that only reads still breaks when a column is renamed, just like Ordering's view. A reader is still a user of the data.
- **Stored procedures and views as an API.** A team can publish a view on purpose, as a contract with versions. This is fine when the owner knows about it, documents it and tests it. Thursday's view was not like that.

### Database per service vs schema per service vs shared database

There is more than one way to give services their own data. The difference is how strongly the separation is **enforced**.

| Option | How it works | Isolation | Cost and ops | Good for | Watch out |
|---|---|---|---|---|---|
| **Shared database, shared tables** | Everyone reads and writes the same tables | None | Cheapest | A monolith, not services | The distributed monolith trap |
| **Shared server, schema per service** | One database; each service has its own schema and a SQL user with rights only on that schema | Logical (permissions enforce it) | Cheap; one thing to back up | Modular monolith; first steps of moving out | Load is still shared; one engine for all |
| **Database per service, same server or elastic pool** | Each service has its own database, maybe all in one Azure SQL elastic pool | Strong for schema; load partly shared in the pool | Medium; pools share compute cost | Many small services on SQL | The pool is still shared; a busy neighbour can slow you |
| **Database per service, own server or own engine** | Each service has its own store, maybe another technology | Strongest | Highest | Services with very different load or data shapes | More things to protect, back up and monitor |

> **Aha!** **Schema per service** is a very good **first step**, not the final goal. It stops the column rename problem, because each service's SQL user sees only its own schema. It does not stop the CPU problem, because menu reads still share the same compute.

**SwiftBite's steps, checked against Thursday's two problems:**

| Step | Stops the column rename? | Stops the 94% CPU? |
|---|---|---|
| Schema per service, one SQL user each | Yes: Ordering cannot see `promotions.*` | No |
| Database per service in an elastic pool | Yes | Partly: a limit for each database holds back a busy neighbour |
| Catalog's menus in their own Cosmos DB | Yes | Yes: menu reads leave the SQL compute completely |

Meera points at the last row. "Then let's do that for everybody. One database and one engine each."

"And who learns, updates and watches all those engines?" Anita asks.

"Hm. So which service really hurts today?"

"Catalog. Its menu reads are most of the load."

**The everyday example:** first, labelled shelves in one shared kitchen. Then separate kitchens in one building. Then a separate restaurant. Each step costs more rent and gives more independence.

> **Boundary check:** stronger separation costs more to run. There are more databases to back up, update, protect and monitor, and you cannot join across databases. Choose the weakest option that stops the pain you really have. For example, Promotions has medium-sized data, so its own database in the elastic pool is enough.

### Data ownership: the API is the only door

When Promotions owns its data, Ordering cannot read `promotions.Coupons` any more. So how does checkout check a coupon? There are three choices. Each one is right in some situations:

1. **Ask and wait (synchronously):** Ordering calls `GET /promotions/coupons/{code}` on the Promotions API. It is simple and always up to date. But now checkout needs Promotions to be working (we protect that call in [Chapter 5](#services-resilience)).
2. **Keep a local copy:** Promotions publishes `CouponCreated`, `CouponUpdated` and `CouponExpired` events. Ordering keeps a small table of active coupons and updates it from these events. It is fast and independent, but a little old.
3. **Move the job:** maybe checking a coupon belongs **inside** Promotions. Ordering only asks "price this cart" and gets the final discount back. This is often the best answer: **put the behaviour where the data is.**

> **Aha!** When you want to "just read their table", ask: **is this logic in the wrong service?** Very often, when you need to share data, a job is in the wrong place.

**The three choices when Promotions is down at 19:30 on a Friday:**

| Option | Geeta's coupon checkout | What she might see |
|---|---|---|
| Ask and wait, no fallback | Fails | An error, or an order without the discount |
| Local copy of active coupons | Works | A coupon that ended a few seconds ago may still be accepted |
| "Price this cart" in Promotions | Fails unless Promotions has a fallback | The same as the first row |

No choice is free. The local copy keeps working but the data can be old. The other two give fresh data but need another service at run time.

**Edge case: old data when money is involved.** A coupon with limited uses could cost money if the data is a few seconds old. Then use the local copy to show and check it. Let Promotions **confirm the use** later, asynchronously. In the rare case that it refuses, correct the order.

> **Mini-challenge:** Delivery needs each restaurant's latitude and longitude (map position) for every arrival time it calculates, thousands of times a minute. The position changes about once a year. Which of the three choices fits, and why not the others?

<details><summary>Answer</summary>

A local copy, updated by Catalog's `RestaurantMoved` (or `RestaurantUpdated`) events. Delivery reads it all the time and it rarely changes, so old data is almost no risk. A call that waits would add a network step and a dependency to every arrival time.

Moving the behaviour into Catalog would make Catalog do delivery maths, which is not its job.

</details>

### Polyglot persistence: the right store for each job

When each service owns its data, it can also choose **the right type of database**. This is called **polyglot persistence**.

> **Aha!** A restaurant kitchen does not keep everything in one cupboard. Ice cream goes in the freezer, bread on a shelf, spices next to the stove. Different needs need different storage. Your services are the same.

But a kitchen does not need another engineer, backup plan and security review for the freezer. Every new database engine does.

SwiftBite's services have very different kinds of data:

| Service | Data shape | Main need | Natural fit |
|---|---|---|---|
| **Ordering** | Orders, lines, status changes; strict rules | Transactions, consistency, table queries | **Azure SQL Database** |
| **Payments** | Payment tries, refunds, ledger (money record) | Strict ACID, a clear record for auditors | **Azure SQL Database** (separate from Ordering) |
| **Catalog** (read side) | Restaurant and menu documents, read millions of times | Very fast reads, flexible shape, worldwide scale | **Azure Cosmos DB for NoSQL** |
| **Delivery** tracking | Rider positions every few seconds; only recent ones | Very many writes, split by rider or city | **Cosmos DB** (+ Redis for "latest position") |
| **Customer Accounts** | Profiles, addresses, preferences | Simple lookups by key, consistent | Azure SQL or Cosmos DB |
| **Notifications** | Message texts, record of what was sent | A log that only grows, TTL (automatic delete after a time) | Cosmos DB with TTL, or Table storage |
| **Promotions** | Offers, coupon rules | Medium size, rules that link tables | Azure SQL or PostgreSQL |
| **Everyone** | Login session data, request-limit counters, busy cache | Reads in microseconds, automatic expiry | **Azure Managed Redis** |
| **Catalog** images | Food photos, restaurant logos | Cheap, safe file storage, sent through a CDN | **Azure Blob Storage** + Front Door |

> **Why Cosmos DB for the menus, and not Azure SQL?** Menu reads are 90% of the load, and each one asks for one restaurant. One document has the whole menu, so no join is needed. And the reads can no longer slow down a checkout. Be fair: a separate SQL database with a replica would also protect the orders. **I'd change when** the team is new to Cosmos DB and time is short. [Duel in detail](#why-cosmos/h-cosmos-db-or-azure-sql)

> **Boundary check:** "the right store for each job" has a cost for every engine: skills, backups, monitoring, security settings and on-call knowledge. SwiftBite uses two databases (Azure SQL and Cosmos DB), plus Redis and Blob. It does not use a different engine for each service. Add an engine only when the shape or size of the data clearly needs it. For example, Sonu's position arrives every few seconds and fits Cosmos DB better. The coupon rules are fine in SQL.

**Edge case: the cache that became a database.** Redis is listed for everyone, but only for data that you can build again. If losing Redis would lose something the business needs (an unpaid basket, a coupon use), put that data in a real store first.

### Querying across services: three patterns

The hardest question about data in microservices is: **"How do I answer a question that needs data from several services?"**

The Partner Portal needs a screen. It shows "Today's orders for Spice Route Kitchen, with the rider name and the customer's rating." This data comes from **Ordering**, **Delivery** and **Customer Accounts**.

| Pattern | How it works | Freshness | Coupling | Best for |
|---|---|---|---|---|
| **API composition** | One piece (BFF or service) calls each service and joins the results in memory | Live | At run time: needs all services up | Few results, few services, little traffic |
| **CQRS read model** | A separate view store is built from events of several services; queries read only the view | A few seconds behind | Low: queries do not touch the source services | Busy screens, complex joins, search, dashboards |
| **Copying data through events** | A service keeps its own copy of only the fields it needs from another service | A few seconds behind | Low | A service often needs a few reference fields |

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

Events go out with the **transactional outbox** pattern (explained in [Chapter 5](#services-resilience)) or the **Cosmos DB change feed** (a list of changes). They travel through **Service Bus** ([Chapter 6](#services-messaging)). A small projection worker builds the read model.

**API composition done in a simple way (illustrative):** Spice Route Kitchen has 40 orders today. The composer gets them from Ordering. Then it calls Delivery once per order for the rider name, and Accounts once per order for the rating.

That is 81 calls for one screen, and the screen is as slow as the slowest call. Batch endpoints (`GET /riders?orderIds=...`), which take many IDs at once, reduce this to 3 calls. But the screen still fails when any one service is down.

**Edge cases and exceptions:**

- **Sorting and pages across services.** You cannot make pages of "top 20 orders by customer rating" in Ordering, because Ordering does not know the ratings. The composer must get everything first. That is the time to build a read model.
- **Missing parts.** If Accounts is down, should the screen show orders without ratings, or nothing? Decide for each screen, and say clearly what is missing ("ratings unavailable").

> **Boundary check:** read models also have a cost. They need a projection to run, a check for delay, and a way to **build them again**. Building again needs events that you can replay. Service Bus deletes messages after they are used. So keep the history somewhere that you can replay (the outbox table, the change feed or an event stream) before you depend on this.

### CQRS, explained simply

**CQRS** stands for **Command Query Responsibility Segregation**. The name is long, but the idea is simple:

> **Aha!** Use **one model to change data** (commands) and **another model to read data** (queries). Think of a library. The **back office** records and repairs books with strict rules (writes). The **front desk** has a fast search list made only for visitors (reads). The front desk list is built again from the back office records.

Why do this?
- Reads and writes need **different shapes**. Writes care about rules ("an order cannot be cancelled after pickup"). Reads want easy views with copied data ("one document with everything the menu screen needs").
- Reads and writes have **different amounts**. SwiftBite has \~200 menu reads for every order.
- Reads and writes can use **different stores** and scale separately. For example, the menu store can grow for a busy Friday, and the order database stays as it is.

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

> **Watch out!** CQRS is **not** a design for the whole system. Use it **only where reads and writes are really different**: the menu, the partner dashboard, order tracking. A simple screen for "edit my address" does not need it.

**A worked example: the order that disappeared for a second.** Geeta places ORD-7781. The command side saves it and returns `201 Created`. The app opens the summary screen at once. That screen reads the Cosmos DB view. The projection has not updated it yet, so the screen says "order not found". She taps "order" again.

Fixes, from the simplest:

- return the summary in the answer to the command;
- or read from the write side for a few seconds after a write ("read your own writes");
- or show "confirming..." and check again.

Never "fix" it by making the projection synchronous (the save waits for it). That removes the reason why you split them.

**Edge case:** a projection bug wrote wrong data for a week. You must **build the view again**: empty it and replay the events from the start. Plan for this from the first day, with events that you can replay and an idempotent projection.

### Event sourcing: storing the story, not just the ending

People often mix up CQRS and **event sourcing**. They are different.

- **Normal storage** saves the **current state**: "Order ORD-7781, status: Delivered."
- **Event sourcing** saves **every change as an event**. You get the current state by replaying them: "Placed → Paid → Accepted by restaurant → Rider assigned → Picked up → Delivered."

> **Aha!** Normal storage is a **bank balance**. Event sourcing is the **bank statement** (the list of all payments). You can always calculate the balance from the statement, but you cannot make the statement from the balance.

Here is ORD-7781 stored in both ways:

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
| **Audit** | Regulators need every change, forever (payments ledger) | A simple log table is enough |
| **Business value of history** | You will study "how did orders move between statuses" | Nobody will ever look at history |
| **Questions about the past** | "What was in the cart at 19:42?" | Only the current state matters |
| **Team experience** | The team has done it before | First time; it is hard to learn |
| **Schema changes** | You are ready to version events forever | Events will change often, and you will hate upcasting (changing old events to the new shape as you read them) |

SwiftBite's decision: use **event sourcing only for the Payments ledger**. There, a history that you only add to is needed by law and for money. Everywhere else, use normal state storage plus published events. This is the common, sensible choice.

**What the ledger gives SwiftBite:** a restaurant says its payout is wrong. With current-state storage, Finance sees only "balance: 0, paid out". With the event-sourced ledger, they replay every charge, refund and payout for that restaurant up to any minute. They find a refund that was applied twice.

> **Boundary check:** events stay forever, so their shape stays forever too. Every version you ever wrote must stay readable, or be upcast when you read it. If your team is not ready to version events for years, event sourcing is a trap.

**Edge cases and exceptions:**

- **Deleting data from a log that only grows.** You cannot edit history to delete Geeta's address. Keep personal data out of events. Or encrypt it with a key for each customer, and delete the key when she asks (crypto-shredding).
- **Long event lists.** An account with a million events is slow to replay. Save **snapshots** (saved states) from time to time, and replay only the events after the newest one.

### Caching: the cheapest speed-up, and the easiest way to show wrong data

> **Aha!** Phil Karlton said: "There are only two hard things in computer science: cache invalidation and naming things." (Cache invalidation means knowing when to remove old copies.)
> A cache is like a **printed menu** at the door, so customers do not need to ask the chef. It is fast. But when the chef changes a price, someone must print the menu again.

But the menu at the door is one copy. In-memory caches have one copy on each server, and each copy must be updated.

| Pattern | How it works | Pros | Cons | SwiftBite use |
|---|---|---|---|---|
| **Cache-aside** (load when needed) | The app looks in the cache; if the item is missing, it reads the DB and fills the cache | Simple; the cache holds only what is used | The first request is slow; data is old until TTL or removal | Menu documents, restaurant details |
| **Read-through** | A cache library loads from the DB for you when the item is missing | Cleaner app code | Needs a library or provider that supports it | With libraries like HybridCache |
| **Write-through** | The app writes to the cache and the DB together | Cache is always fresh | Every write is slower; caches data that nobody reads | Rider's latest position |
| **Write-behind** (write-back) | The app writes to the cache; the cache saves to the DB later | Very fast writes | You can lose data if the cache fails | Rarely; only counters for analytics |
| **Refresh-ahead** | The cache reloads popular items before they expire | No slow first reads for popular items | Extra load; reloads things that may not be needed | Top 1% of restaurants on busy nights |

Plan for three problems:
- **TTL (time to live):** how long is old data acceptable? Menu: 5 minutes is fine. Rider position: 10 seconds. Price at checkout: **zero**; always check the main data before you charge.
- **Cache stampede:** a popular key expires and 5,000 requests hit the database at once. Fix it with request coalescing (one request reloads and the others wait), TTLs with a small random extra time (jitter), or refresh-ahead.
- **Invalidation:** when Catalog changes a menu, it publishes `MenuUpdated`. A listener deletes or reloads the cache key. Removing by event is better than a short TTL.

**The stampede with numbers (illustrative):** the menu of the busiest restaurant expires at 19:30:00. With no protection, the 5,000 requests in that second all find nothing and all read Cosmos DB. With coalescing on each of 10 Catalog replicas (copies), there are at most 10 reads, one per replica.

With jitter on the TTL, the popular keys do not all expire in the same second at all ([System Design · Caching — Stampede fixes](#sd-caching/h-stampede-fixes)).

**Edge cases and exceptions:**

- **Caching "not found".** A request for a restaurant that does not exist yet finds nothing every time and hits the database every time. Cache the "not found" answer for a short time too. Without that, one wrong link can put heavy load on you.
- **Removal before the new data can be read.** Say `MenuUpdated` is published before the new menu is readable everywhere. A reload can then fill the cache with the old version again. Publish after the save is committed (the outbox). Include a version number, so you can find old reloads.

> **Boundary check:** a cache makes reads cheaper, not correct. Never charge money, check permissions or limit stock from a cached value without checking with the owner.

Cache-aside for one menu, from the first missing read to removal by an event:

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

When data is in several places, you must choose **how fresh** each copy must be.

- **Strong consistency:** every reader sees the newest write at once. It is easy to think about. It costs speed and availability, especially across regions.
- **Eventual consistency:** copies become equal "soon" (usually in milliseconds to seconds). It is faster and more available. Readers may see old data for a short time. For example, Geeta sees Sonu on the map where he was a few seconds ago.

> **Aha!** The **real world** often works with eventual consistency. When you pay at a restaurant, the restaurant's bank does not get the money at once. It arrives later. Nobody worries. You must know **which data can wait** and which cannot.

The late bank does no harm, because nobody acts on the missing money. In software, a service that reads old data may **act** on it. For example, it may send a rider to a cancelled order.

| Data | Can it be a few seconds stale? | Choice |
|---|---|---|
| Order total at payment time | No | Strong: read from Ordering's own SQL |
| Coupon still valid | No, at the time of charging | Check the owner (Promotions) at checkout; use the cached copy only for display |
| Menu shown to customers who are browsing | Yes | Eventual: cached read model |
| Rider position on the map | Yes (seconds) | Eventual: Redis + Cosmos DB |
| Partner dashboard "orders today" | Yes | Eventual: CQRS view |
| Customer's own new address just after saving | Better not | "Read your own writes": read from the owner service just after a change |

Cosmos DB lets you choose this, with **five consistency levels**:

| Level | What readers get | Latency and availability | Use when |
|---|---|---|---|
| **Strong** | Always the newest committed write | Slowest; limited when several regions accept writes | Rare; must never read old data |
| **Bounded staleness** | At most K versions or T seconds behind | High | You need a promised maximum delay |
| **Session** (default) | Within one session: you read your own writes, in order | Fast, good availability | Most apps; consistency for each user |
| **Consistent prefix** | Never out of order, but maybe behind | Low | Event-like data where order matters |
| **Eventual** | Becomes equal later, with no promise of order | Fastest, most available | Counters, likes, views that are not critical |

SwiftBite uses **Session** consistency for almost everything in Cosmos DB. Each user can "read your own writes", and SwiftBite does not pay for strong consistency worldwide.

**Edge case: whose session?** In Cosmos DB, the client holds a session token that identifies its session. Geeta's save may go through one Catalog replica. Her next read may go to another replica with a different client. Then the read may not see her write. Send the session token along (for example in a response header that the app sends back). Or send her reads to the owner's write side for a short time.

> **Boundary check:** consistency levels work only inside one Cosmos DB account. They do not make **two services** agree with each other. Between services, data always agrees later. For example, Spice Route Kitchen's dashboard may still show an order as open just after it was delivered. Sagas and reconciliation (checking that records match) cover the gap ([Chapter 5](#services-resilience)).

### Give every kind of data a maximum age

A cache holds a copy, and a copy gets old. So ask of each kind of data: how old may this be before it does harm?

**The everyday analogy:** yesterday's weather report is still mildly useful. Yesterday's "the bridge is open" can be dangerous.

The table shows example limits, for illustration.

| Data | Maximum age | How it's refreshed |
|---|---|---|
| Menu photo | One day | Expiry time (TTL) |
| Menu price | One minute | Event on change, TTL as a backup |
| Blocked payment card | Almost none | Check the source, or push at once |

A **safety fact** is one that says "stop": a blocked card, a removed user or a recalled item. A 15-minute cache means 15 minutes in which the stop doesn't work.

For these, push the change to every place that decides, as soon as it happens. Then check that it arrived. You can also skip the cache for this one check. Keep a short TTL too, because messages can be lost. Decide what happens if you can't get a fresh answer: refuse, allow a small amount or queue.

Write the limit down with a business owner. Then test it: block something and time how long until every part refuses it.

**The mistake:** one default TTL for everything, chosen to make the hit rate look good.

### Two people change the same data offline

A device without a network can't ask before it writes. Later, two changes meet, both made from the same old copy.

**The everyday analogy:** two people edit a printed rota at home. On Monday you can't just keep whichever sheet lands on top.

Send with each change the **version** it was based on. The server compares it with the current version.

1. Sarah and Rohan both start from version 7.
2. Rohan saves first. The server now has version 8.
3. Sarah uploads "my change, based on 7".
4. The server sees that 7 is old, and doesn't overwrite.

This is **optimistic concurrency** (assume no clash, but check). In HTTP you can use an `ETag` with `If-Match`.

Then choose what to do with the clash:

- For files you don't understand, keep both, and name the second clearly.
- For records with separate fields, merge changes to different fields.
- For the same field, show both values and let a person choose.

Join automatically only when you really know the format. A price list joined line by line can produce prices that nobody approved.

Don't order changes by the clocks of laptops, because they can be wrong.

**The mistake:** "last write wins". Somebody's work disappears without a message, and they find out weeks later.

## Monolith vs microservices

"I miss my `JOIN`," Amit says. "One query, and I had the order, the rider and the rating."

"And who else was using those tables?" you ask.

Amit thinks of Thursday. "No idea. And nobody could tell me."

So read each row twice: what got harder, and what can you see now?

| Concern | In the monolith | In microservices |
|---|---|---|
| **Getting related data** | One SQL `JOIN` across tables | API composition, read models or copied data |
| **Changing two things together** | One ACID transaction | One transaction per service + events + sagas ([Chapter 5](#services-resilience)) |
| **Schema changes** | One migration, one deploy | Each service changes its own store; contracts are versioned separately |
| **Reporting** | Query the live DB (and slow everyone down) | A separate analytics store, fed by events or copying |
| **Consistency** | Strong by default | Strong inside a service, eventual between services |
| **Technology choice** | One engine for everything | The best store for each service (polyglot) |
| **Scaling reads** | Scale the whole database | Scale each service's store separately; cache and read models for busy paths |
| **Deleting data (privacy)** | `DELETE` in a few tables | Every service with a copy must delete its part |
| **Seeing who uses the data** | Hard (any query can use any table) | Clear: only the owner uses its store |

> **Aha!** In a monolith, **joins are free and ownership is hidden**. In microservices, **ownership is clear and joins are expensive**. You exchange one problem for another, on purpose.

> **Mini-challenge:** Finance wants a report every night that joins every order with its payment and its restaurant payout. A developer suggests a composer that calls Ordering and Payments for every order of the day. What do you advise?

<details><summary>Answer</summary>

Not composition. It would mean hundreds of thousands of calls to live services, at night, when other batch jobs run too. Instead, fill an analytics store from Ordering and Payments, with mirroring (automatic copying) or events, and do the join there.

The report is then a few minutes behind, not live. That is fine for a nightly report.

</details>

## The Azure solution

The rule is clear. Now each service needs a real place for its data.

### SwiftBite's data architecture after the split

Follow the arrows: each database has exactly one, and only Redis has more.

"Everyone uses the same Redis," Amit says. "Isn't that the shared fridge again?"

"It would be, if somebody kept the only copy of something in it," you say. "Everything in there, we must be able to build again."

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

> **Boundary check:** the elastic pool shares compute between the databases of the smaller services. Set a minimum and maximum for each database. If you do not, one busy Promotions offer can still leave Accounts with nothing. Ordering and Payments handle money, so they are outside any pool that others can fill.

#### Choosing a store: a quick rule

| If the service needs… | Choose |
|---|---|
| Transactions over many rows, complex rules between tables, report joins inside the service | **Azure SQL** (or PostgreSQL) |
| Very large read and write scale, simple access by key, flexible documents, worldwide copies | **Cosmos DB** |
| Reads of busy data in microseconds, counters, keys that expire | **Azure Managed Redis** (as a cache, not the main data) |
| Files, images, large objects | **Blob Storage** |
| You prefer open source, rich SQL plus JSON, extensions | **PostgreSQL** |

### Designing the Cosmos DB partition key (the decision you can't easily undo)

Cosmos DB spreads data over **physical partitions** (separate storage units). It uses the **partition key** that you choose. A good key spreads data **evenly** and keeps **common queries inside one partition**.

> **Watch out!** You cannot simply change the partition key of a container (like a table) later. To change it, you create a new container and move the data. Spend an hour on this now, and save a month later.

**The everyday example:** a post office that sorts letters by postcode keeps every worker busy. If it sorts by city, then on Friday night the worker for Lakeview has far too much and the others do nothing.

| Container | Candidate key | Verdict |
|---|---|---|
| `menus` | `/restaurantId` | **Good.** The menu screen reads one restaurant at a time; thousands of restaurants spread the load |
| `menus` | `/city` | Bad: Lakeview becomes one very large hot (very busy) partition on Friday night |
| `riderPings` | `/riderId` | **Good.** Each rider writes their own stream; queries ask for "this rider's recent positions" |
| `riderPings` | `/timestamp` hour | Bad: all writes of the current hour go to one partition |
| `partnerOrdersView` | `/restaurantId` | **Good.** The partner dashboard always filters by restaurant |

Sometimes one key value is very large (a restaurant chain with millions of items). Cosmos DB also supports **hierarchical partition keys** (keys in levels, for example `/restaurantId` then `/menuSection`).

**Edge cases and exceptions:**

- **One logical partition has a size limit.** All data for one key value must fit in one logical partition (check the current limit in the docs). A very large chain under one `restaurantId` is where hierarchical keys help ([Databases in Depth · Ch 7 — Hierarchical partition keys](#db-cosmos-partitioning/h-hierarchical-partition-keys)).
- **Queries without the key.** A query may not filter on the partition key. It then goes to every partition and costs more request units (the Cosmos DB cost measure). "All orders for Geeta" on a container keyed by `restaurantId` is like this. Give it its own view.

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

A background **outbox relay** reads unsent rows from `OutboxMessages` and publishes them to Service Bus. Why not publish directly in the handler? Because "save to SQL" and "publish to Service Bus" cannot be one transaction.

If the app crashes between them, you either lose the event, or you publish an event for an order that was never saved. The outbox fixes this. [Chapter 5](#services-resilience) explains it fully.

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
- **Upserts (insert or update) and patches are idempotent:** handling the same event twice gives the same result. Service Bus delivers **at least once**, so repeats will happen.
- **Events in the wrong order:** `RiderAssigned` could arrive before `OrderPlaced`. Real projections keep a version or time on each document and ignore older updates. Or they create an empty placeholder document that later events fill.

> **Mini-challenge:** in the code above, `RiderAssigned` for a new order arrives two seconds before its `OrderPlaced`. What happens, step by step?

<details><summary>Answer</summary>

`PatchItemAsync` finds no document and throws "not found". The handler never reaches `CompleteMessageAsync`, so the message is given up and Service Bus sends it again. If `OrderPlaced` arrives before the delivery limit, a later try succeeds.

If it is later than that, the message goes to the dead-letter queue (a place for failed messages) and the rider name never appears. That is why real projections create a placeholder on "not found", or keep a version on each document.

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

One partition, one query, and no calls to Ordering, Delivery or Accounts. If any of them is down, the partner dashboard still works.

**Edge case: whose "today"?** The query uses the UTC date (world standard time). For a restaurant that is open until 1 a.m., orders after midnight UTC disappear from "today". Save the restaurant's local business date in the document and query by that.

#### The Cosmos DB change feed: an alternative event source

Sometimes the **owner service stores its data in Cosmos DB** (like Catalog). Then you do not need an outbox. The **change feed** is a built-in list of every insert and update, in order within each partition.

A change feed processor (or an Azure Function with a Cosmos DB trigger) can publish `MenuUpdated` events or update other views.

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

> **Watch out!** In its default "latest version" mode, the change feed shows **inserts and updates, not deletes**. Use **soft deletes** (mark it `isDeleted: true` and add a TTL), so that deletes also appear in the feed. Cosmos DB also has an "all versions and deletes" change feed mode. Check its current status on Microsoft Learn.

**Edge cases and exceptions:**

- **Some middle versions can be skipped.** In latest-version mode, two quick updates to one menu may arrive as only the last version. That is fine for "menu changed". It is not fine if every step matters.
- **A whole batch is tried again.** If publishing fails half-way through a batch, the whole batch is delivered again. So some `MenuUpdated` events are sent twice. Readers must be idempotent.

### Code: caching with Azure Managed Redis

Look for two moments in the code: a menu is missing and gets loaded, and an event removes a menu that has changed:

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

> **Watch out!** With a first-level (L1) cache inside each of **many instances**, removing a key in Redis does not remove the memory copies on other instances. Keep the L1 time short (30 seconds here), or send the removal message to all instances. Check how your caching library does this.

**Edge case: coalescing works per instance.** With `HybridCache`, requests that miss at the same moment share one database call **inside one process**.

"So for one menu, the database gets one question," Amit says.

"One from each replica," you say. "We have ten replicas, so it can be ten."

That is usually fine. If it is not, add refresh-ahead for the busiest keys.

The latest rider position uses Redis directly, with a short expiry time:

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

> **Try this yourself:** Run a local Redis (or start one with Aspire, earlier called .NET Aspire). Add a 2-second delay in your repository method (the code that reads data). Then send 200 requests at the same time. Without stampede protection, you will see 200 repository calls on the first miss. With `HybridCache`, you should see one.

### Reporting and analytics without hurting checkout

"My report only reads," says the marketing lead. "It can't hurt anybody."

"On that Thursday, the menus only read too," Meera says. "And checkout became slow."

So **reporting needs its own place**. And once the data is split, one database no longer has all the numbers for a report.

| Option | How it works | Freshness | Best for | Watch out |
|---|---|---|---|---|
| **Readable secondary / read replica** | Point reports at a read-only copy of one service's DB (Azure SQL Business Critical/Premium readable secondary; geo-replicas; PostgreSQL read replicas) | Almost live | Reports about one service's data | Still one service only; no joins across services |
| **Azure SQL Hyperscale named replicas** | Separate read-only compute on the same storage, with its own size | Almost live | Heavy reporting on a large Hyperscale DB | Needs the Hyperscale tier |
| **Analytics store fed by events** | Projections write events into a data warehouse or lakehouse (stores for analysis) | Seconds to minutes | Analytics across services, finance reports | You must design the warehouse |
| **Microsoft Fabric with database mirroring** | Copies operational databases (such as Azure SQL and Cosmos DB) almost live into OneLake for analytics | Almost live | Analytics across many services without building pipelines | Check on Microsoft Learn which sources are supported and generally available |

SwiftBite's way: **reports for one service** use readable replicas. **Analytics across services** (finance, growth, restaurant results) is in an analytics platform, filled by mirroring and events. **No report ever runs on a primary transaction (OLTP) database again.** This alone ended the Friday-night slowness from [Chapter 1](#services-monolith).

> **Boundary check:** a readable replica protects the primary from report load, but it still has only one service's data. As soon as a report needs another service's data, it belongs in the analytics store, not in a replica with a join across services.

### Reference data: the data everybody needs

Some data is needed everywhere: **cities, cuisines (food types), currencies, tax rates, opening-hour rules**. The rules for reference data:
- **One owner** (often Catalog, or a small "Reference Data" service).
- **Published as events** or as a full file with a version number; users keep a **local read-only copy**.
- **Changes are rare and only add things**: never give an old ID a new meaning. For example, if an ID meant "noodles" last year, it must not mean "pizza" this year.
- Users **cache it for a long time** (hours), because it rarely changes.

**A worked example: a tax rate changes.** The tax rate for delivered food changes on the first of next month (illustrative). The owner publishes the new rate a week early, with an **effective date** (the day it starts).

Every service saves both rows. On the first, orders use the new rate automatically. Nobody deploys at midnight, and services do not switch at slightly different times.

**Edge case:** a service was down for a week and missed the event. Publish reference data as a full versioned copy as well as change events. Then a late service can catch up with one read.

### Migrating data out of the monolith safely

Moving the Catalog data from `swiftbite-prod` into Cosmos DB took SwiftBite six weeks. Here are the steps that worked, and the trap they avoided.

> **Watch out!** The tempting way is **dual writes**: in one request, the app writes to the old SQL table **and** to the new Cosmos DB. It looks simple but fails without any sign. If the second write fails, or the app crashes between the two, the two stores differ forever. Nobody notices for weeks. Do not do dual writes from application code.

**The everyday example:** moving house while you still live in it. First you set up mail forwarding (the change stream). Then you move the old boxes (the backfill) and check that nothing is missing (verify).

Then you sleep in the new house (switch reads). Then you give your new address everywhere (switch writes). Only then do you give back the old keys.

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
| **Stream changes** | The monolith saves an outbox event (`MenuItemChanged`) in the same transaction as the table change; or use **change data capture (CDC)** on Azure SQL, which reads changes from the database log. |
| **Backfill** | A one-time job copies the existing rows. Run it **after** the stream starts, and make it idempotent (upserts with versions), so that changes during the copy are not lost. |
| **Verify** | Every day, compare row counts per restaurant, checksums (summary values) of key fields, and a random sample of full records, until the difference is zero for a week. |
| **Switch reads** | Behind a feature flag. First compare answers from the old and new paths in shadow mode. |
| **Switch writes** | The new service becomes the **only writer**. The monolith's menu screens now call the Catalog API. |
| **Clean up** | Keep the old tables read-only for a safety time, then delete them. First remove the monolith's permissions, so anything that still uses them fails clearly in testing. |

> **Boundary check:** these steps assume that the new store can hold the old data. If the shape changes (rows become documents, IDs change), the translation must be in both the stream and the backfill, and tested on real data. Also, between "switch reads" and "switch writes", the new store is behind the old one by the delay of the stream.

### Deleting a customer across services (privacy requests)

A customer asks SwiftBite to delete their account. In the monolith, this was a few `DELETE` statements. Now Geeta's data is in **Accounts, Ordering, Delivery, Notifications, Promotions, the read models, the caches and the analytics store**.

This pattern works:
1. **Customer Accounts** owns the request. It records `ErasureRequested` and publishes **`CustomerErasureRequested`** (with only the customer ID).
2. **Every service that keeps personal data listens** and deletes or anonymises (removes identity from) its part. For example, it keeps order totals for accounting but replaces the name and address with "erased".
3. Each service publishes **`CustomerErasureCompleted { service, customerId }`**.
4. Accounts counts the completions. If a service has not confirmed before the deadline, it **raises an alert**.
5. Caches expire by themselves or are cleared by the same event. Read models are built again or changed.
6. **Logs and traces** must not contain personal data at all (see [Chapter 4](#services-observability)), so you do not need to clean them.

Here is the flow for Geeta's request from start to end:

```mermaid
sequenceDiagram
  participant ACC as Customer Accounts
  participant SB as Service Bus
  participant ORD as Ordering
  participant DEL as Delivery
  participant NOT as Notifications
  Note over ACC: Geeta asks to delete her account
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

> **Aha!** Keep a **data inventory** (a list of data): a simple table of "which service stores which personal fields, and how it deletes them". You will need it for every privacy request, every audit and every security review ([Chapter 10](#services-security)).

**Edge cases and exceptions:**

- **Backups.** Last week's backup still has Geeta's address. Write down how long backups are kept. After you restore data, delete again: replay the erasure requests after any restore.
- **Messages on the way.** An `OrderPlaced` with her address may be in a queue or a dead-letter queue. Keep personal data out of events where you can. Send IDs, and let readers ask the owner for details.
- **Legal holds (a law says you must keep it).** Payments may have to keep transaction records for years. Anonymise what you can, keep what the law requires, and write down why.

### Pros, cons and trade-offs

"Which one is the best?" Meera asks.

"For which service?" Anita asks back. "The payments ledger needs its whole history. The menu only needs to be fast."

That's why the last column is the important one. Read it first.

| Decision | Pros | Cons | Choose when |
|---|---|---|---|
| **Database per service** | Real independence; schema and load are separate; the right store for each service | More databases to run; no joins or transactions across services | Services are really independent and owned by different teams |
| **Schema per service** (first step) | Cheap; stops access to other tables by mistake | Load and engine are still shared | Early in the move |
| **API composition** | Simple; always fresh | Services must be up at run time; slow with many services | Few services, small results, little traffic |
| **CQRS read models** | Fast queries; separate from source services | Data agrees later; more parts to run | Busy screens that mostly read and use several services |
| **Event sourcing** | Full history; audit; replay | Hard to learn; changing event shapes is painful | Ledgers and real audit needs only |
| **Caching** | Much faster, lower DB cost | Old data; bugs in removing old copies | Data that is read a lot and can be seconds or minutes old |
| **Polyglot persistence** | The best tool for each job | More skills, tools and backups | Clear differences in data shape or size |

### Restoring one tenant in a shared database

A tenant is one customer whose rows live beside other customers' rows. Imagine that SwiftBite keeps all restaurants' menus in one database. One restaurant runs a bad bulk edit and wipes its own menu.

A normal restore brings back the whole database as it was. That would undo today's work for every other restaurant. So don't restore over the live database.

Work beside it instead:

1. Stop writes for that one tenant, so the damage can't grow.
2. Restore a copy of the database, to a time just before the mistake.
3. Copy only that tenant's rows from the copy. Parent rows go first, then child rows.
4. Ask the customer what to do with correct changes made after the mistake.
5. Repair things outside the database, such as the search index, caches and files.

This is much easier when every table carries the tenant ID. Without it, you have to trace ownership through chains of joins under pressure.

Write the copy step as a tool before you need it, and practise it on test data. You know it works when the rehearsal restores one tenant, and row counts for all other tenants don't change. Note how long it took, so you can promise a realistic time.

### Sending prices early so they start on time

An effective-dated record carries the time from which it's true. A price row says "this price applies from Friday at 18:00", and it can arrive days earlier.

Think of SwiftBite copying menu prices to a distant region every few hours. A change that should start at 18:00 may arrive at 21:00. Copying more often helps a little, but a slow or broken link still makes prices late.

Separate the two moments. When someone approves a price, publish it at once as an event, with its start time and a version number. Each region stores it. When an order is priced, the service picks the newest version whose start time has passed, using the local clock.

The link now has days to deliver, not seconds. Store times in UTC, so regions agree on the moment. Treat urgent changes, such as withdrawing a wrong price, as a separate fast path. Make the handler safe to run twice, because events can be delivered again.

To check it, measure how long before its start time each price reached each region. Alert when an approved price hasn't arrived well before it's due.

## Production war stories

Look for one thing in each story: how did somebody notice, and how late?

> **Production war story: the cache that showed yesterday's prices.** After menu caching started, a restaurant raised its prices at 18:00. The menu cache had a 24-hour TTL "for speed". Customers saw old prices, but checkout charged the new prices (correctly, from the main data). Support got 600 angry chats. **Lesson:** use short TTLs plus **removal by event** (`MenuUpdated` clears the key), and always get the checkout price from the owner service.

> **Production war story: the hot partition on cricket night.** An early version of the delivery read model used `/city` as its Cosmos DB partition key. On a big cricket night, every order in Lakeview went to one logical partition. Requests were refused with **429 (request rate too large)**, and the partner dashboard was 20 minutes behind. **Lesson:** design the partition key for the **busiest real queries and writes**, and test with load like production (Azure Load Testing, [Chapter 11](#services-scale)). Remember that a new key means a new container and a data move.

> **Production war story: the projection that stopped without any sign.** A bug made the partner-view projection crash on one badly formed event. Service Bus tried it again and again until it went to the **dead-letter queue**, which nobody watched. The dashboard stopped updating for one restaurant for three days, and nobody knew. **Lesson:** set alerts on the number of messages in the dead-letter queue and on **projection lag** (time between event and view update). More in [Chapter 4](#services-observability) and [Chapter 5](#services-resilience).

## Interview corner

Anita plays the interviewer, and Amit answers. "Why is a shared database a bad pattern?"

"Because one new column name stopped our coupons for 25 minutes."

"I'll remember that story. Now give me the rule behind it."

Try each answer in this way: first the rule, then one case from this chapter.

1. **Why is a shared database a bad pattern in microservices?** It creates hidden coupling in schema, load and deployment, so teams cannot change or scale alone. See [Interview bank · Junior and mid-level](#services-interview-junior).
2. **How do you query data that is in three services?** API composition for small, live results. CQRS read models built from events for busy or complex views. Local copies for a few reference fields.
3. **What is the difference between CQRS and event sourcing?** CQRS separates the read model and the write model. Event sourcing saves changes as a list of events that you only add to. You can use either one without the other. More in [Interview bank · Senior](#services-interview-senior).
4. **How would you choose a Cosmos DB partition key?** Many different values, storage and load spread evenly, and the most common queries inside one partition. Test it with realistic load.
5. **How do you move data out of a monolith without downtime?** Stream the changes out (outbox or CDC), backfill in an idempotent way and verify. Then switch reads, switch writes to one owner, and clean up. Do not do dual writes from application code. See [Interview bank · Principal and architect](#services-interview-principal).

## Check your understanding

1. Schema per service stopped Thursday's column rename outage. Why did it not stop the 94% CPU?

<details><summary>Answer</summary>

Permissions control who can see which tables, not who uses the CPU. Menu reads still ran on the same compute as checkout until Catalog moved to its own store.

</details>

2. A projection worker reads from a Service Bus subscription. Later you need to build the read model again from nothing. What happens?

<details><summary>Answer</summary>

Service Bus has already deleted the used messages, so there is nothing to replay. If you plan to build again, keep a history that you can replay (the outbox table, the change feed or an event stream).

</details>

3. Geeta saves a new address and at once sees the old one. Name the problem and one fix.

<details><summary>Answer</summary>

It is a "read your own writes" gap: the read reached a copy that was behind, or another Cosmos DB session. Read from the owner just after a write, or send the session token along.

</details>

4. A busy partner dashboard shows "orders today with rider names". Would you choose API composition or a CQRS read model?

<details><summary>Answer</summary>

A read model. The screen is busy, joins three services, and must keep working when one of them is down. Composition fits small, live views with little traffic.

</details>

5. Why is `/city` a bad partition key for SwiftBite's delivery view?

<details><summary>Answer</summary>

At the busiest time the load goes to one city. This makes a hot partition that is refused with 429 errors, as on cricket night. Use a key with many different values that matches the busiest query, such as `/restaurantId`.

</details>

6. During a data move, the app writes to both the old SQL table and the new Cosmos DB container. What is wrong with this?

<details><summary>Answer</summary>

With dual writes, the two stores slowly differ, without any sign, each time one write fails or the app crashes between them. Stream changes from one source (outbox or CDC), backfill in an idempotent way and verify.

</details>

## Key takeaways

- If you split the code but not the data, you get a **distributed monolith**. The database is the last and most dangerous shared thing.
- **Each service owns its data**; others use its **API or events**. Often the real fix is to move the behaviour to where the data is.
- **Schema per service** is a first step. **Database per service** is the goal for really independent services.
- Choose stores by need (**polyglot persistence**): Azure SQL for transactions, Cosmos DB for scale and documents, Azure Managed Redis for busy data, Blob for files.
- Answer questions across services with **API composition**, **CQRS read models** or **local copies**, and make projections **idempotent**.
- Use **event sourcing** only where history is really valuable (at SwiftBite: the Payments ledger).
- Cache with clear **TTLs**, **stampede protection** and **removal by event**. Never charge money from a cache.
- Choose **strong or eventual consistency** for each piece of data, not for the whole system.
- Move data with **streams, backfills and checks**, never with dual writes.
- Keep a **data inventory**, so that privacy requests and audits are possible.

## Next steps

- [Chapter 4 · Observability and correlation IDs](#services-observability)
- [Chapter 5 · Idempotency, retries and sagas](#services-resilience)
- [Chapter 6 · Messaging and events](#services-messaging)

## Sources

- Microsoft Learn, Azure Architecture Center: "Data considerations for microservices", "Database-per-microservice", "CQRS pattern", "Event Sourcing pattern", "Cache-Aside pattern", "Materialized View pattern", "Transactional Outbox pattern with Azure Cosmos DB".
- Microsoft Learn: "Partitioning and horizontal scaling in Azure Cosmos DB", "Hierarchical partition keys" and "Consistency levels in Azure Cosmos DB".
  Also "Change feed in Azure Cosmos DB" and "Time to Live in Azure Cosmos DB".
- Microsoft Learn: "Azure SQL Database Hyperscale named replicas", "Elastic pools", "Change data capture in Azure SQL Database".
- Microsoft Learn: "What is Azure Managed Redis?" and the Azure Cache for Redis retirement guidance.
- Microsoft Learn: "HybridCache library in ASP.NET Core".
- Microsoft Learn: "Mirroring in Microsoft Fabric".
- Chris Richardson, microservices.io: "Database per service", "API Composition", "CQRS", "Event sourcing", "Transactional outbox".
- Martin Fowler, "CQRS" and "Event Sourcing", martinfowler.com.
- Sam Newman, *Monolith to Microservices* (2019), chapter 4: "Decomposing the Database".
- Martin Kleppmann, *Designing Data-Intensive Applications* (2017).
