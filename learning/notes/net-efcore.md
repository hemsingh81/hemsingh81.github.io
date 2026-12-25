---
title: Ch 4 · EF Core 10 data access and performance
track: .NET & Azure
date: 2026-12-12
summary: ParcelPath's tracking page made 120 SQL round trips per lookup, and another page had a 40,000-row cartesian explosion. This page shows how it got to three statements from one compiled, projected query. Topics: DbContext lifetime and pooling; tracking vs no-tracking; projections; Include vs split queries; compiled queries and compiled models; ExecuteUpdate and ExecuteDelete; safe raw SQL; rowversion concurrency tokens; execution strategies and why user transactions conflict with them; connection resiliency and Entra authentication against Azure SQL; migration bundles and scripts in Azure Pipelines; what EF Core 10 changed; and when to drop to Dapper.
---

How many times do you walk to the shop for one dinner? Once, if you have a list. One page at ParcelPath walked 120 times, and nobody had noticed. After this chapter, you can count the trips and the rows behind any page, and make both numbers small with EF Core 10.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a `DbContext` and the change tracker do
- Choose how to load related data
- Find queries that make too many round trips or rows
- Fix lost updates and retry problems safely
- Ship database migrations without running them at start-up

## In short

**EF Core** is an object-relational mapper (ORM). You write LINQ (C# queries) against C# classes. It writes the SQL, runs it, and turns rows back into objects.

It saves you work, and used well it is fast. Used carelessly, it hides the two things that decide database speed. These are **how many round trips** (calls to the database and back) a request makes, and **how many rows** each one returns.

This chapter is about keeping both small. Here are the parts, in the order you meet them:

1. **The `DbContext`** is a unit of work: one per request, never shared between threads. **Context pooling** (`AddDbContextPool`) reuses context objects. **Connection pooling** in SqlClient reuses database connections. These are two different pools.
2. **The change tracker** keeps a snapshot (copy of original values) of every entity a tracking query returns. This is how `SaveChanges` knows what changed. Read-only endpoints do not need it. Use **`AsNoTracking`**, or better, a **projection** (select only what you need) into a DTO (a plain object for sending data).
3. **Loading related data** has four styles: **lazy** (a hidden query when you touch a navigation property), **eager** (`Include`), **explicit** (`Entry(...).Collection(...).LoadAsync()`) and **projection** (`Select` the shape you need). Lazy loading is how one tracking lookup became **120 queries**.
4. **`Include` over sibling collections** (two or more lists on the same parent) makes one SQL statement. Its row count is the list sizes *multiplied*. This is a **cartesian explosion**. **Split queries** (`AsSplitQuery`) send one statement per list instead. You get fewer rows, but more round trips and weaker consistency.
5. **Compiled queries** (`EF.CompileAsyncQuery`) skip the query-cache lookup on busy paths. **Compiled models** (`dotnet ef dbcontext optimize`) make start-up faster for very large models.
6. **`ExecuteUpdate` and `ExecuteDelete`** run SQL on many rows without loading entities. They also skip the change tracker, concurrency checks and the automatic transaction.
7. **Raw SQL** is safe through `FromSql`, `SqlQuery` and `ExecuteSql`. These turn interpolated values into parameters. Joining strings into `FromSqlRaw` allows SQL injection (an attacker adds their own SQL). EF Core 10 adds an analyser (a build-time check) that warns about it.
8. **Concurrency tokens** (`rowversion` on SQL Server) stop a lost update. The second writer gets `DbUpdateConcurrencyException` and does not silently win.
9. **Execution strategies** retry temporary Azure SQL errors. They retry *one operation at a time*. So a transaction you start yourself must be wrapped in `CreateExecutionStrategy().ExecuteAsync`. `UseAzureSql` turns retries on for you.
10. **Migrations** (database schema changes) ship as a **bundle** (automated) or an **idempotent SQL script** (safe to run again, and reviewed). A deployment identity runs them once. Replicas never run them at start-up.

Key facts to remember:

- **EF Core 10** came out in November 2025 as an **LTS** (long-term support) release, supported until November 2028. It **requires .NET 10** and will not run on earlier .NET or .NET Framework. **EF Core 11** shipped with .NET 11 (an STS release, generally available on 10 November 2026) and requires .NET 11.
- `EnableRetryOnFailure()` defaults to **6 retries** and a **30-second** maximum delay. It also makes EF **buffer** result sets (hold all rows in memory).
- `AddDbContextPool` keeps up to **1,024** contexts by default. SqlClient's `Max Pool Size` defaults to **100** per pool, per process.
- ParcelPath's result after this chapter: **3 SQL statements per tracking lookup** (when the answer is not cached), down from 120. The retailer detail call went down from **40,000 rows to 82**.

> 🔗 **Deep dive:** the Solution Architect encyclopedia has more than twenty scenario answers on exactly this topic. Start with [Q451. Lazy-loading proxies turn a statement into 900 queries](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries) and [Q452. Five Includes and a cartesian explosion](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion). Use this chapter as the map that connects them.

## Words you need

| Word | Simple meaning |
|---|---|
| ORM | A library that turns C# objects into database rows and back |
| DbContext | EF Core's short-lived database session |
| Entity | A C# object that matches a database row |
| Round trip | One call to the database and its answer |
| Query | A request to read data |
| Change tracker | EF's memory of what each loaded entity looked like |
| Navigation property | A property that points to related data |
| N+1 | One query for a list, then one more for every item |
| Cartesian explosion | Rows multiply because lists are joined together |
| Projection | Selecting only the fields you need |
| Connection pool | A set of open database connections that are reused |
| Transaction | A group of changes that all succeed or all fail |
| Migration | A step that changes the database structure |
| p99 | 99 out of 100 requests are faster than this time |

## The tracking page that asked 120 questions

The code in this story is short and clean, and it passed its review. Look for the place where the work hides.

### Tuesday 1 December: the data layer nobody owned

You join ParcelPath on Tuesday 1 December 2026. Peak week starts two weeks later, on Tuesday 15 December. **Vikram**, the CTO, gives you the [story page](#net-story) version of the job.

There are 40 services and 9 million tracking lookups an hour at the top of peak (illustrative). The tracking API has to answer at a p99 of **300 ms**.

**Kavita** owns the tracking API and its speed. On your first afternoon she shows you `tracking-api`. **Divya**'s retailer integrations team builds on its retailer endpoints for about 1,200 retailers. Around it are other services: `scan-ingest-worker`, which turns depot and van scans into status changes, `booking-api` and `retailer-config-api`.

All of them get their data access from the shared library `ParcelPath.Common`. It holds one `DbContext` registration and about 30 entity types: shipments, parcels, scan events, depots, reason codes, retailers, delivery attempts, notifications and documents.

You notice three things in that project:

- **`UseLazyLoadingProxies()`** is on in the shared registration. A contractor added it two years ago, so an internal admin screen could "just walk the object graph". Every navigation property in the model is `virtual`. So every service that uses the shared registration has lazy loading, wanted or not.
- **Every query is a tracking query.** Nobody had thought about it, because tracking is EF Core's default.
- **`Database.Migrate()` runs at start-up** in four services, under an identity that is `db_owner` (full control) on the tracking database.

None of these looks wrong on a whiteboard. Together, at peak, they will create a long queue of round trips.

### Wednesday 2 December, 11:30: one request, 120 round trips

Tuesday went on the thread-pool stall ([Ch 2](#net-async-memory)). Wednesday morning went on a lifetime bug in `retailer-config-api` ([Ch 3](#net-aspnetcore)). At 11:30 on Wednesday, lunchtime traffic is growing.

Kavita opens one slow `GET /track/{trackingNumber}` in Application Insights and opens the list of dependencies (outside calls). She has to scroll. She counts **120 SQL calls** for one lookup of a normal parcel, one after another. "That's not a request," she says. "That's a conversation."

```mermaid
timeline
  title Week one at ParcelPath, the data layer
  section Tuesday 1 December
    09.00 : You start as principal engineer
  section Wednesday 2 December
    11.30 : One tracking lookup shows 120 SQL calls
    14.10 : Replay at 40 per cent of peak rate begins
    14.30 : Pool timeouts in the tracking-api logs
    15.20 : Retailer detail call returns 40 thousand rows
    15.40 : Replay stopped at 6.8 seconds p99
  section Friday 4 December
    09.00 : Vikram's list and the data-access plan
  section Wednesday 9 December
    All day : Twice-peak load test with the fixes in
```

```mermaid
sequenceDiagram
  participant B as Retailer tracking page
  participant API as tracking-api
  participant EF as EF Core with lazy proxies
  participant SQL as Azure SQL Database
  B->>API: GET /track/PP123456789GB
  API->>EF: Shipments.Single by tracking number
  EF->>SQL: query 1, the shipment
  API->>EF: read shipment.Events
  EF->>SQL: query 2, 40 scan events
  loop for each of the 40 events
    API->>EF: read event.Depot and event.Reason
    EF->>SQL: one query each, one at a time
  end
  API->>EF: read Parcels, Retailer, Attempts, Notifications
  EF->>SQL: 38 more small queries
  API-->>B: 200 OK after 120 serial round trips
```

The breakdown for that parcel:

| What the code touched | Queries |
|---|---|
| The shipment, by tracking number | 1 |
| `shipment.Events` | 1 |
| `event.Depot` for 40 scan events | 40 |
| `event.Reason` (the scan reason code) for 40 events | 40 |
| `shipment.Parcels`, then `Label`, `Service` and `Window` on 3 parcels | 1 + 9 |
| `shipment.Retailer` and `retailer.Branding` | 2 |
| `shipment.DeliveryAttempts`, then `Driver` on 2 attempts | 1 + 2 |
| `shipment.Notifications`, then `Template` on 22 notifications | 1 + 22 |
| **Total** | **120** |

Nobody wrote 120 queries. The month before, a developer on the tracking team built a new "delivery timeline" response for Divya's retailers. The mapping code walked from object to object to build the JSON.

Each read of a `virtual` navigation property became a hidden `SELECT`. In tests, with a local database and one user, it took 40 ms. The code review saw a clean mapping function. The system allowed it, and nothing measured it.

Two details make it worse than "many small queries":

- **Lazy loading is synchronous I/O** (the thread waits and does nothing else). You cannot read a property asynchronously. So each of the 120 waits blocks a thread-pool thread. That causes the same thread starvation as Tuesday's stall. It is the subject of [Ch 2](#net-async-memory) and of [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool).
- **Each round trip borrows a connection from the pool.** At lunchtime traffic the pool copes. At peak it will not.

### 14:10: what 120 queries do at peak

You want proof, not a guess. **Manoj**, the platform lead, points a load generator at a full-size copy of the tracking system. It replays tracking lookups at **40% of peak rate**: about **1,000 lookups a second** (9 million an hour is 2,500 a second).

By 14:22 the p99 is over 2 seconds. The Azure SQL Database behind it shows CPU at 92% and more and more worker threads, although each query is tiny. By 14:30 the API logs fill with SqlClient's pool timeout:

```text
Timeout expired. The timeout period elapsed prior
to obtaining a connection from the pool.
```

At 15:40 Manoj stops the replay with the p99 at **6.8 seconds** (all numbers in this story are illustrative). The maths explains it:

```text
Load:   1,000 lookups/s x 120 queries
      = 120,000 SQL calls/s at 40% of peak
Hold:   120 queries x ~4 ms = ~0.48 s per lookup
Pool:   1,000/s x 0.48 s = ~480 connections in use
Limit:  4 replicas x Max Pool Size 100 = 400
Result: queueing, pool timeouts, p99 6.8 s
```

### 15:20: the endpoint that returned 40,000 rows

While Kavita watches the replay, Divya passes on a complaint from two large retailers. Their customer-service tools call `tracking-api`'s retailer shipment-detail endpoint about 30 times a second, and the calls are timing out. The screen they show has about 30 lines. The endpoint looks harmless:

```csharp
var shipment = await db.Shipments
    .Include(s => s.Events)
    .Include(s => s.Notifications)
    .Include(s => s.Parcels).ThenInclude(p => p.Label)
    .Include(s => s.DeliveryAttempts)
    .Include(s => s.Documents)
    .SingleAsync(s => s.Id == id, ct);
```

It loads five lists at the same level in one SQL statement. A relational database returns every combination of them (a cross product):

```mermaid
flowchart LR
  S["1 shipment"] --> J["One SQL statement<br/>five sibling LEFT JOINs"]
  E["50 scan events"] --> J
  N["20 notifications"] --> J
  P["2 parcels"] --> J
  A["4 delivery attempts"] --> J
  D["5 documents"] --> J
  J --> R["50 x 20 x 2 x 4 x 5<br/>is 40,000 rows"]
  R --> W["About 16 MB on the wire<br/>to build 82 real rows"]
```

Azure SQL spends its time sorting and sending. Its wait statistics fill with `ASYNC_NETWORK_IO`: the server is waiting for the client to read rows it should never have asked for. "The screen has about 30 lines," says Divya. "What are the other 39,970?" "Copies," says Kavita. "The same 82 rows, mixed in every possible way." EF Core had even logged a warning (a query loading several collections with no splitting behaviour set). But nobody was watching that log level.

### Friday 4 December: the data-access plan

At 09:00 on Friday, **Vikram** goes through his list of the week's incidents ([the story page](#net-story) has all of them). The data-access review is blameless (it looks for system causes, not guilty people) and short. You write the findings on one page:

1. **Lazy loading turned property reads into queries.** There were 120 round trips in a row per lookup, each holding a thread and a connection.
2. **Sibling `Include`s turned 82 rows into 40,000.**
3. **Every read was tracked.** So EF saved copies of thousands of entities per second that nobody would ever save back.
4. **Status updates loaded whole entities** to change two columns. A late depot scan could overwrite a "Delivered" status (a lost update; more below).
5. **Retries were off** in the tracking services. The one service that had them, `booking-api`, would throw on its explicit transactions as soon as they were turned on.
6. **Migrations ran at start-up** as `db_owner`, in four services, during scale-out.

And one plan, with an owner for each line:

| # | Fix | Owner | By |
|---|---|---|---|
| 1 | Remove lazy-loading proxies from the shared registration in `ParcelPath.Common`. Rewrite the tracking read as one compiled projection that runs as three statements. | Kavita | Mon 7 Dec |
| 2 | Retailer detail: a projection for the summary, separate calls for tabs. Use a split query where an object graph is really needed. | Divya's team | Tue 8 Dec |
| 3 | No-tracking by default in read services; query-count budget tests in CI | Deepak | Tue 8 Dec |
| 4 | `scan-ingest-worker` status updates via `ExecuteUpdate` with a forward-only time guard and a `rowversion` | Kavita | Thu 10 Dec |
| 5 | `UseAzureSql` everywhere; every explicit transaction wrapped in the execution strategy | Kavita and you | Thu 10 Dec |
| 6 | Migrations out of start-up: bundle plus reviewed script in Azure Pipelines, separate identity | Manoj | Fri 11 Dec |

### Why "rewrite it in Dapper" was the wrong first move

Vikram asks the question every CTO asks after an ORM incident: "Should we rip out EF and use Dapper before peak?"

You say no, for three reasons.

- The problem was **query shape**, not ORM cost. Dapper would have run the same 120 queries if the code asked for them one at a time. That exact failure is [Q469. Dapper rewrite that ignored round trips](#sa-m10/h-q469-dapper-rewrite-that-ignored-round-trips).
- Rewriting the data access of 40 services two weeks before peak swaps a known, fixable problem for unknown new bugs.
- EF Core 10 can build this page with three well-shaped SQL statements. You will measure whether EF's own cost matters before trying anything else.

It did not matter. The rest of this chapter explains why. The Dapper section at the end of the mechanics shows where Dapper is worth using.

Fixes 1 to 3 are live by Tuesday 8 December. On Wednesday 9 December there is a load test at twice the peak. Tracking lookups make **three** SQL calls on a cache miss instead of 120.

The tracking p99 stays under the 300 ms target. Database CPU is about a third of what the replay showed. The retailer detail call returns **82 rows in two statements**, not 40,000 rows in one.

At normal lunchtime load the p99 settles at about **120 ms**.

## How it works under the hood

Every section below answers one of two questions: how do I make fewer trips, or how do I carry fewer rows? The last ones, about retries and migrations, keep the data safe on the way.

> [!TIP]
> For each endpoint, count the round trips and the rows. Set limits for both in tests.

### What a DbContext is, and why it lives for one request

**In plain English:** a `DbContext` is a short-lived workspace for one piece of work. It fetches rows, remembers how they looked, and saves only what you changed.

**The everyday comparison:** think of a `DbContext` as a clerk with a notepad. You ask the clerk for records. The clerk fetches them, writes down how they looked (the **snapshot**) and gives you copies.

When you say "save", the clerk compares your copies with the notepad and files only the differences. One clerk for each customer, one customer at a time. Where this comparison fails: a real clerk tears off the page when you leave.

A `DbContext` that lives too long never forgets, so its notepad and its memory use keep growing.

That is why a `DbContext` is:

- **Short-lived.** One per HTTP request or unit of work. `AddDbContext` registers it as **scoped** for exactly this reason.
- **Not thread-safe.** Two operations on one context at the same time are a bug. EF spots many such cases and throws.
- **Cheap to create**, but not free, because each one sets up internal services. **Context pooling** removes that cost.

The most common lifetime bug is a singleton (a cache, a background service, a static field) holding a scoped context. Then one clerk serves every customer, and the notepad grows for ever. That is the crisis of [Ch 3](#net-aspnetcore). The scenario answer is [Q463. Singleton rules cache captures a DbContext](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext). For background work, inject `IDbContextFactory<T>` and create a context for each unit of work.

> **Boundary check:** "one per request" is a default, not a law. A worker that handles 10,000 Service Bus messages should create a context per message or per small batch, not one for the whole run. A long-lived scope (such as a Blazor Server circuit) needs `IDbContextFactory<T>` for the same reason.

**Edge cases and exceptions:**

- **`Task.WhenAll` over two queries on one context** throws "a second operation was started on this context". Run them one after the other. Or give each its own context from the factory, knowing each one takes a connection.
- **A context that has thrown an error can be left in a confusing state.** After a failed `SaveChanges`, you have two choices. Fix the entries and retry on purpose, or throw the context away. Do not carry on as if nothing happened.

### DbContext pooling vs connection pooling

**In plain English:** EF can reuse context *objects* to save memory work. SqlClient reuses database *connections* to save logins. These are separate, and fixing one never fixes the other.

**The everyday comparison:** a hotel's help desk and its taxi stand. Borrowing a helper (a pooled context) is quick, but it does not give you a taxi. The helper only queues at the taxi stand (the connection pool) when you need to go somewhere. On Wednesday the stand was empty.

"We have 1,024 contexts in the pool," says Neha. "So how can the pool be empty?" "Wrong pool," says Manoj. "You have 1,024 helpers and 100 taxis."

```mermaid
flowchart LR
  subgraph APP["tracking-api replica"]
    REQ["HTTP request scope"] --> CTX["DbContext rented<br/>from the context pool"]
    CTX --> CP["SqlClient connection pool<br/>Max Pool Size 100 per key"]
  end
  CP --> SQL["Azure SQL Database"]
  MI["Managed identity"] --> ENTRA["Microsoft Entra ID"]
  CP -.->|"access token at login"| ENTRA
```

- **Context pooling** (`AddDbContextPool<T>` or `AddPooledDbContextFactory<T>`) keeps disposed `DbContext` objects, resets their state and hands them out again. `poolSize` defaults to **1,024**. Beyond that, EF just creates contexts when needed. In Learn's single-threaded benchmark, pooling about halves the time and cuts memory allocations by about 90% for a one-row query. Test your own workload before you quote that.
- **Connection pooling** belongs to SqlClient and is on by default. EF opens a connection just before each operation and closes it right after, which returns it to the pool. A transaction or `OpenConnectionAsync` keeps it open. The pool key is the **exact connection string text plus the identity**, and `Max Pool Size` defaults to **100**.

Pooled contexts have one trap. The same object serves many requests, so **`OnConfiguring` runs only once**. Anything that belongs to one request (such as a retailer ID used by a query filter) must be set each time the context is borrowed.

Learn's pattern: a scoped factory borrows from the pooled factory and sets the state (see section 1 of the implementation). If you get this wrong, one tenant's data leaks into the next request: [Q464. Pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant).

EF resets its own state. It does not reset ADO.NET state you changed yourself, such as a connection you opened by hand.

> **Watch out!** A bigger `Max Pool Size` is rarely the fix for pool timeouts. In Wednesday's replay, the pool ran out because each lookup held connections for 120 round trips. First hold connections for less time. Then choose the pool size. Remember the server side too. Connections can reach `Max Pool Size` × pools per process × instances, and each one counts against your Azure SQL tier's session and worker limits. A connection string per tenant splits the pool even more ([Q461](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)).

#### Worked example: the same peak, after the fix

Wednesday's replay held about 480 connections, because each lookup kept one busy for 120 round trips. Now take full peak after the fix, with illustrative numbers:

- 2,500 lookups a second, with a 20% cache miss rate.
- So 500 lookups a second reach SQL.
- Each makes 3 round trips of about 4 ms. So it holds a connection for about 12 ms.
- Little's law: 500 x 0.012 s = **about 6 connections in use** across all replicas, against a limit of 400.

Nothing about the pool changed. The time each connection was held changed.

> **Boundary check:** context pooling saves .NET memory work, not database work. If the database is the slow part, pooling contexts changes nothing you can measure.

**Edge cases and exceptions:**

- **Server limits are hit before client limits.** 30 replicas x `Max Pool Size` 100 is 3,000 possible sessions. That can be more than your Azure SQL tier's session or worker limit (check the current limits for your tier). Lower `Max Pool Size`, do not raise it.
- **Different connection strings mean different pools.** One extra space or a different `Application Name` splits the pool. Build connection strings in one place.

### Forgotten connections and the pool that runs dry

A connection pool keeps a small set of open database connections and lends them out. You give one back by disposing it. If code forgets, the connection stays out on loan.

The object may become garbage, but nobody knows until the garbage collector runs. Only after that can the SQL client take the connection back. So the fault behaves strangely. On a busy day, many allocations make the collector run often, and it quietly cleans up your mistake. On a quiet night, it may not run for a long time. A leaking job then takes one connection every few minutes until the pool is empty. You see timeouts while waiting for a connection, with plenty of memory free.

A `DbContext` that the DI container creates is disposed for you. The risk is in what you create yourself: a context from a factory, a `SqlConnection` for raw SQL, or a data reader. Write `using` or `await using` on each one, so it goes back even after an error:

```csharp
await using var db = await factory.CreateDbContextAsync(ct);
await using var connection = new SqlConnection(connectionString);
await connection.OpenAsync(ct);
```

Don't make the pool bigger as your repair. It only delays the failure. Search for every place that opens a connection, and turn on the analyser rule CA2000 to help find missed disposals. SqlClient also has a counter for reclaimed connections, the ones the collector had to rescue. It should stay at zero.

### The change tracker: tracking vs no-tracking

**In plain English:** the change tracker remembers every entity a query returned, so `SaveChanges` can work out what you changed. If you only read, that memory is wasted.

**The everyday comparison:** you only want to read the first chapter. But the library photocopies every page before lending the book, in case you write in it.

A **tracking query** gives each entity to the change tracker. The tracker keeps an **identity map** (one object per primary key per context) and a **snapshot** of the original values. That is how `SaveChanges` can write an `UPDATE` with only the changed columns.

```mermaid
stateDiagram-v2
  [*] --> Detached
  Detached --> Added: Add
  Detached --> Unchanged: tracking query or Attach
  Unchanged --> Modified: property changed, then DetectChanges
  Unchanged --> Deleted: Remove
  Added --> Unchanged: SaveChanges
  Modified --> Unchanged: SaveChanges
  Deleted --> Detached: SaveChanges
  Unchanged --> Detached: ChangeTracker.Clear or dispose
```

"But who changes a shipment on the tracking page?" asks Neha. Nobody. So for a read-only endpoint all of that is wasted: memory for snapshots, CPU for matching identities, and a context that grows if it lives too long. Your options, from cheapest to most features:

| Style | What you get | Use for |
|---|---|---|
| Projection with `Select` into a DTO | Only the columns you asked for; nothing tracked | Almost every API read |
| `AsNoTracking()` | Whole entities, no snapshots, a new object per row (duplicates are separate objects) | Read-only entity graphs |
| `AsNoTrackingWithIdentityResolution()` | No snapshots, but one object per key within the query | Read-only graphs with shared references |
| Tracking (the default) | Snapshots, identity map, fix-up | Read-modify-write in one unit of work |

You can change the default for a whole context with `UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking)`, and turn tracking on again with `AsTracking()` where you write. ParcelPath does this in `tracking-api`, which is almost all reads. The large-scale version is [Q454. Fifty thousand tracked entities to build DTOs](#sa-m10/h-q454-fifty-thousand-tracked-entities-to-build-dtos).

> **Boundary check:** no-tracking makes reads cheaper. It does not make them correct for writing. If you load an entity without tracking and then change it, `SaveChanges` does not see the change. You can attach it, but attaching marks either everything or nothing as changed.

**Edge cases and exceptions:**

- **Changing the default silently breaks old writes.** After `UseQueryTrackingBehavior(NoTracking)`, code that loads, edits and calls `SaveChanges` saves nothing and returns 0. Before you flip the switch, search for `SaveChanges` in read services and add `AsTracking()` where needed.
- **No-tracking copies shared objects.** Forty scans at the same depot become forty `Depot` objects. Projections avoid this. `AsNoTrackingWithIdentityResolution()` fixes it when you need entities.

### Loading related data: lazy, eager, explicit and projection

**In plain English:** related data (a shipment's scans, a scan's depot) has to be fetched somehow. You can fetch it when first touched, all at once, when you ask, or as part of a tailored answer.

**The everyday comparison:** lazy loading is a waiter who walks to the kitchen for each thing you ask for. He brings the salt, then the bread, then the water, then the salt for the next person. Eager loading is one full tray. A projection is ordering exactly the plate you will eat.

| Style | How | Round trips | When |
|---|---|---|---|
| **Lazy** | `UseLazyLoadingProxies()` plus `virtual` navigations; touching a navigation runs a query | One per navigation per entity: **N+1** | Almost never in a web API |
| **Eager** | `Include` and `ThenInclude` | One (single query) or one per collection (split query) | You need the entity graph, e.g. to modify it |
| **Explicit** | `db.Entry(s).Collection(x => x.Events).LoadAsync()` | One per call, under your control | Conditional loading in a unit of work |
| **Projection** | `Select(s => new Dto(...))` across navigations | One, with joins EF writes | API responses |

> **Aha!** Lazy loading does not remove queries. It lets whoever reads a property decide when they run. A serialiser (the code that writes JSON) that walks your entities is "whoever" ([Q455. Entities on the wire and a serialiser that queries](#sa-m10/h-q455-entities-on-the-wire-and-a-serialiser-that-queries)). Never return entities from an API. Return DTOs built by a projection.

Neha looks at the mapping code again. "I can't see any query in it." "That's the problem," says Kavita. "You read `event.Depot.Name`, and it looks like reading a variable. For 40 scans, it's 40 trips."

To find N+1 problems already in the code, log `CoreEventId.NavigationLazyLoading` at Debug level in a test environment. It fires on every lazy load and names the entity and navigation. Also count SQL calls per operation in Application Insights (the KQL query is in the templates section).

To stop new ones, remove the proxies package from services that do not need it. Give busy endpoints a **query-count budget test** (the test fails if there are too many queries).

> **Mini-challenge:** lazy-loading proxies are still on. An old admin endpoint returns `Ok(shipment)`, the entity itself, and System.Text.Json turns it into JSON. Name two things that go wrong.
>
> <details><summary>Answer</summary>
>
> First, the serialiser reads every navigation, and each read is a synchronous lazy query. The JSON writer causes an N+1. Second, `Shipment.Events[i].Shipment` points back to the shipment. The serialiser finds a loop and throws an error. If someone has turned on reference handling, the response becomes very large instead. A projection into a DTO removes both problems.
>
> </details>

> **Boundary check:** explicit loading lets you control *when*, not *how many*. `LoadAsync` inside a loop over 40 scans is still 40 round trips. It is only more honest about it.

### Deferred queries and rows lost to filters

**Deferred execution.** Writing a LINQ query only describes the work. It runs when you read the results, with `ToListAsync`, `CountAsync` or `foreach`. Each read runs it again. An `IQueryable` query is a description that EF Core turns into SQL. An `IEnumerable` query runs in your app's memory. So the type decides where the filtering happens. Suppose a repository returns `IEnumerable<Shipment>`, and the caller adds `Where(s => s.Status == "Delayed")`. The database sends every shipment, and your app throws most of them away. Keep the type as `IQueryable` until all filters are added, or pass the filter into the repository. Values captured from variables are read when the query runs, not when you write it. Check the SQL in the log: your `Where` must appear in it, and only once.

**A filter can remove the parent row.** A global query filter hides rows, such as closed retailers, from every query. Now load shipments with `Include(s => s.Retailer)`, where each shipment must have a retailer. EF Core can use an inner join, which returns only rows that have a partner. Shipments of a hidden retailer vanish from the report. A plain count of shipments, with no join, still includes them. That difference is your clue.

Print the SQL with `ToQueryString()` and look for the join and the filter condition. Then choose what the report means. If closed retailers' shipments still count, use `IgnoreQueryFilters` on that query, and add back any tenant condition by hand. Or make the relationship optional, so EF Core uses a left join. Or give both entities matching filters, if both should be hidden. Write a test with one shipment of a closed retailer.

### Projections: ask for the shape you need

**In plain English:** a projection asks the database for exactly the fields the response needs, in the shape it needs them, and nothing else.

**The everyday comparison:** ordering three dishes from the menu, not buying the whole buffet to eat three dishes. For example, a tracking page shows the depot's name. It doesn't need the depot's address, phone number and opening hours.

A projection tells EF the exact shape of the answer. So EF can write a small, fixed number of statements with exactly those columns. Single-item links (`e.Depot.Name`) become joins. One list (`s.Events.Select(...)`) becomes a join sorted by key. Calculated values become SQL expressions.

The tracking rewrite, in a small form:

```csharp
var view = await db.Shipments
    .Where(s => s.TrackingNumber == trackingNumber)
    .Select(s => new TrackingView(
        s.TrackingNumber, s.Status, s.WindowFrom, s.WindowTo,
        s.Retailer.Name, s.Retailer.LogoUrl,
        s.Events.OrderByDescending(e => e.At).Take(50)
            .Select(e => new ScanView(e.At, e.Code, e.Reason.Description, e.Depot.Name))
            .ToList(),
        s.Parcels.Select(p => new ParcelView(p.Id, p.Label.Barcode, p.Service.Name))
            .ToList()))
    .AsSplitQuery()
    .FirstOrDefaultAsync(ct);
```

There are three statements:

1. The shipment with its retailer.
2. The newest 50 scans, joined to depot and reason.
3. The parcels, joined to label and service.

The scans and parcels are sibling lists. So one single query would return 50 × 3 = 150 rows for 53 real ones. Split, it returns 1 + 50 + 3.

The multiplication here is small, and some teams would accept it to save two round trips. Measure both with your own latency. A projection that contains only DTOs is never tracked, so the change tracker has nothing to do.

Call `ToQueryString()` on the query in a test to read the SQL before you release it.

> **Boundary check:** projections are for reading. A DTO is not tracked, so you cannot edit it and call `SaveChanges`. Writes go through entities, `ExecuteUpdate` or both.

**Edge cases and exceptions:**

- **A C# method in the final `Select` runs in .NET** after the columns arrive, which is fine. The same method in a `Where` or `OrderBy` cannot be turned into SQL. EF then throws. It does not quietly filter in memory.
- **Lists inside a projection need `.ToList()`** (or an array). Each one is a join or, with `AsSplitQuery`, its own statement. Count them like `Include`s.

### Include and the cartesian explosion

**In plain English:** if one SQL statement loads several lists that belong to one parent, the database returns every combination of them, not each list once.

**The everyday comparison:** you ask a caterer for one table's menu choices. They send back every possible combination of starter, main and dessert, not three short lists.

Use `Include` when you want the **entity graph** (the linked objects), usually to change it. By default EF loads it in a **single query** with `LEFT JOIN`s. That is fine for one list, or for a chain (`Parcels` then `ThenInclude(p => p.Items)`).

Each result row is one item at the end of the chain. It is very bad for **sibling** lists, because the database must return every combination.

```text
Rows for one parent, single query:
  one collection        n1
  a chain of them       n_leaf  (one row per leaf)
  sibling collections   n1 x n2 x ... x nk
Rows with split queries:
  1 + n1 + n2 + ... + nk
```

There is a second, smaller cost: **repeated data**. Every child row repeats the parent's columns. If the parent has a large column (a document, a JSON block), leave it out with a projection. For example, a shipment with 40 scans and one stored document sends that document 40 times.

EF logs `RelationalEventId.MultipleCollectionIncludeWarning` when a query loads several lists and you have not said whether to split. Learn says the warning only fires when you have not set splitting globally. So ParcelPath leaves the global setting alone and makes that warning **throw** an error in Development and in tests.

Every query with several lists must then say `AsSplitQuery()` or `AsSingleQuery()` on purpose.

> **Mini-challenge:** a shipment has 3 parcels with 4 items each, loaded with `Include(s => s.Parcels).ThenInclude(p => p.Items)`, plus `Include(s => s.Events)` with 40 events. How many rows does a single query return, and how many with `AsSplitQuery()`?
>
> <details><summary>Answer</summary>
>
> The chain gives one row for each item at the end: 12 item rows. `Events` is a sibling of `Parcels`. So the single query returns 12 x 40 = **480 rows** for 56 real entities. Split, it is 1 + 3 + 12 + 40 = **56 rows** in four statements.
>
> </details>

> **Boundary check:** a single query is the right choice for one list or a chain, and it gives you one consistent read. The explosion only happens with **sibling** lists.

### Split queries and their consistency trade

**In plain English:** a split query fetches each list in its own statement. This keeps the row count small. But the lists are read at slightly different moments.

**The everyday comparison:** you photograph a moving queue in three shots. Each shot is sharp. But someone who moves forward between shots appears twice or not at all.

`AsSplitQuery()` sends one `SELECT` for the parents and one more for each included list, each joined back to the parents. For the retailer detail call, that is six statements and 82 rows, not one statement and 40,000 rows. You can make split the default with `UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery)`, and go back with `AsSingleQuery()`.

Learn clearly states the costs:

- **No consistency between statements.** Most databases promise a consistent result for one query, but "no such guarantees exist for multiple queries". A write can commit between reading the parents and reading the children. Then a header from one moment is shown with lines from another. Read committed snapshot (on by default in Azure SQL Database) works per statement, so it does not help. A snapshot or serializable transaction does help, but it has a cost ([Q453. Split queries tear order totals during an on-sale](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale)).
- **More round trips.** These hurt most when the delay per call is high, as it is with a cloud database.
- **Buffering.** Without MARS (several open result sets on one connection), each result must be read fully into memory before the next statement runs.
- **Joins to single items are repeated** in each split statement (EF Core 11 removes these).
- **Ordering with `Skip`/`Take`.** Before EF Core 10, if the sort order was not unique, the split statements could disagree about which parents they were loading. EF Core 10 makes the order consistent. On older versions, always sort by something unique.

EF Core 11 goes further. If a split query finds rows changed between its statements, it now throws `DbQueryConcurrencyException`. It no longer silently returns empty lists. ParcelPath is on EF Core 10. So the retailer team treats split queries as "fine for showing, never for deciding".

#### Worked example: what splitting bought the retailer detail call

With a single query: one round trip, 40,000 rows, about 16 MB sent over the network. With split: six round trips of about 4 ms each (illustrative), about 24 ms in total, and 82 rows.

Spending twenty extra milliseconds to avoid sending 16 MB is an easy choice. The answer can change. With three small lists over a 40 ms link between regions, the single query might win. Always calculate both.

**Edge cases and exceptions:**

- **A parent deleted between statements** leaves its children with no match, so they just do not appear. On EF Core 10 you get an entity with empty lists and no error. Do not make decisions from it.
- **Split queries inside a snapshot transaction** are consistent. But the transaction holds one connection for every statement, and keeps old row versions until it ends. Use it for the few reads that need it, not as the default.

> **Interview tip:** if asked "single or split?", do not just pick one. Say this. First use a projection. If I really need the object graph, use a single query for one list or a chain. Use a split query for sibling lists on pages that only display. Use separate calls built for the job when lists have different lifetimes, filters or page sizes, such as the tabs of a detail page.

### Query compilation, the query cache and compiled queries

**In plain English:** turning LINQ into SQL costs a lot, so EF does it once for each query *shape* and reuses the result. A compiled query goes one step further and skips even the lookup.

**The everyday comparison:** a translator with a phrase book. The first time a sentence pattern appears, they work it out and write it down. After that, they just swap in the names. A compiled query is a sentence they know by heart.

Every LINQ query is an **expression tree** (the query held as data). Before EF can run it, it must turn the tree into SQL and build a **shaper** (code that turns rows into objects). That costs a lot. So EF stores the result by tree **shape**. The same query with different values reuses it.

```mermaid
flowchart TD
  L["LINQ expression tree"] --> K{"Same tree shape<br/>already cached?"}
  K -->|"no"| C["Translate to SQL<br/>and build the shaper"]
  C --> Q["Store in the query cache"]
  K -->|"yes"| Q
  Q --> X["Execute on a pooled connection"]
  CQ["Compiled query delegate"] --> X
  X --> M["Materialise rows"]
  M --> T{"Tracking query?"}
  T -->|"yes"| CT["Identity map<br/>and snapshots"]
  T -->|"no"| R["Return objects"]
  CT --> R
```

This has two results:

- **Constants break the cache.** A variable from your code (`p.Title == title`) becomes a parameter. A fixed literal, or a tree built with `Expression.Constant`, makes a new shape every time. So EF compiles again, and SQL Server stores another query plan. Learn's benchmark shows the constant version takes about twice as long and uses twice the memory. That does not count the harm to other cached entries ([Q457. Literal constants defeat the query cache](#sa-m10/h-q457-literal-constants-defeat-the-query-cache)). EF's metrics report a **query cache hit rate** that should reach 100% soon after start-up. If it stays lower, something keeps making new shapes.
- **Compiled queries skip even the cache lookup.** `EF.CompileAsyncQuery` turns a query into a thread-safe delegate that you keep in a `static readonly` field. Learn's benchmark shows a small gain (about 564 µs instead of 672 µs for one row), larger for complex trees. There are limits: one EF model per delegate, and parameters must be simple values, not properties of objects.

**Edge cases and exceptions:**

- **A compiled query belongs to its context type and model.** Keep it in a `static readonly` field next to the context. A compiled query built for `TrackingDb` cannot run against `BookingDb`.
- **Queries whose shape changes cannot be compiled.** The search with optional filters above builds a different tree per request. So it stays a normal query and uses the cache.

For ParcelPath, the compiled query was a small extra. Going from 120 queries to 1 was worth about a hundred times more than compiling. First fix the shape of your busiest queries. Then compile them. Do not compile them instead of fixing them ([Q456. Compiled queries for six hot search queries](#sa-m10/h-q456-compiled-queries-for-six-hot-search-queries)).

> **Watch out!** Learn still marks **precompiled queries and Native AOT support in EF Core as highly experimental** and "not yet suited for production use". Do not plan a Native AOT data service on them. [Ch 7](#net-hosting-aot) covers where AOT does fit.

#### Worked example: optional filters and the cache

A retailer search screen has five optional filters. The code adds a `Where` for each one the user fills in. That makes up to 2 x 2 x 2 x 2 x 2 = **32 query shapes**, each compiled once and then cached.

That is fine. But suppose you put the user's search *text* into the tree as a constant. Then every search is a new shape, compiled and planned from the start.

A limited number of shapes is cheap. An unlimited number fills both EF's cache and SQL Server's plan cache.

> **Boundary check:** compiled queries make a good query a little faster. They do nothing for a bad one. A compiled N+1 is still 120 round trips.

### Compiled models and start-up

**In plain English:** EF must work out your whole data model before the first query. For very large models, you can do that work at build time, not on every new replica.

**The everyday comparison:** printing the wedding seating plan beforehand, not working it out at the door as each guest arrives.

The first operation on a context type builds the **model**: every entity, property, key, relationship and convention. "Compiled sounds faster. Why don't we take it?" asks Vikram. Because of the size: for 30 entities, the work takes milliseconds. For hundreds or thousands of entity types it can take seconds on every new replica. That hurts exactly when you add replicas at peak ([Q458. Fourteen-second model build on every new replica](#sa-m10/h-q458-fourteen-second-model-build-on-every-new-replica)).

`dotnet ef dbcontext optimize` creates a **compiled model** as C# source code. Since EF Core 9 it is found automatically when it is in the same assembly as the context. Learn lists these limits:

- **Global query filters are not supported.** ParcelPath's `retailer-config-api` uses named filters for retailer isolation and soft delete. (Soft delete means marking rows as deleted and not removing them.) So it cannot use this.
- Value converters that call private methods are not supported.
- You must **create it again** whenever the model or its settings change. Add a CI step that runs `optimize` and fails if `git diff` shows changes.
- Custom `IModelCacheKeyFactory` implementations are not supported.

Learn's advice: use compiled models only if start-up is too slow. Compiling small models is usually not worth it. ParcelPath's 30-entity model builds in well under a second, so ParcelPath does not use it.

> **Boundary check:** a compiled model removes model-building time and nothing else. If a new replica is slow for other reasons (credentials, settings, image size), measure those first. That was the story of [Ch 6](#net-azure-sdk-identity).

### ExecuteUpdate and ExecuteDelete

**In plain English:** `ExecuteUpdate` and `ExecuteDelete` send one `UPDATE` or `DELETE` straight to the database. They load nothing into memory first.

**The everyday comparison:** you tell the warehouse "move every parcel on shelf 4 to shelf 9". You do not carry them over one by one and tick each off on a clipboard. It is fast, but the clipboard (the change tracker) never hears about it.

With `ExecuteUpdateAsync` and `ExecuteDeleteAsync` (EF Core 7 and later), you write an `UPDATE` or `DELETE` for many rows in LINQ, and it runs at once. No entities are loaded and no snapshots are taken. One statement can change a million rows.

They behave very differently from `SaveChanges`, and each difference has caused real problems:

- **They skip the change tracker completely.** Tracked entities are not updated. Say you `ExecuteUpdate` a row and then `SaveChanges` a tracked copy of it. The tracked copy's values win, and your update is overwritten. Do not mix the two on the same rows in one context.
- **No automatic transaction across calls.** Each call is its own statement and its own transaction. Two calls that must succeed together need an explicit transaction, wrapped in the execution strategy (see below).
- **No automatic concurrency check.** They return the **number of rows affected**. So put the check in the `WHERE` and test for zero.
- **No batching.** Each call is one round trip. They work only with relational databases, and usually one table per statement. `ExecuteUpdate` cannot use navigation properties inside `SetProperty` (project first, then update).

#### Worked example: the overnight clean-up

`scan-ingest-worker` keeps 90 days of scan events (illustrative). At about 2 million scans a day in December (illustrative), the nightly clean-up deletes one day of data. That is one `DELETE` of about 2 million rows. It loads no entities, takes no snapshots and uses no change tracker.

The `SaveChanges` way would load 2 million entities, mark each one as deleted and send batches of `DELETE`s by key. That is minutes of memory pressure for the same result. If the backlog grew to a week, the loop in section 4 runs seven slices with a pause between them. So no single transaction holds locks for long.

EF Core 10 lets `ExecuteUpdateAsync` take a normal lambda, not an expression tree. So conditional setters are plain `if` statements. This is listed as a breaking change. Code that built setter expression trees by hand no longer compiles, and becomes much simpler.

> **Boundary check:** these statements skip everything `SaveChanges` does for you. That is change tracking, concurrency tokens, and `SaveChanges` interceptors (code that runs on every save). It is also anything they set, such as audit columns. If a rule lives in `SaveChanges`, write it into the statement, or do not use one.

**Edge cases and exceptions:**

- **Query filters still apply.** The `WHERE` comes from a LINQ query, so global filters such as soft delete are part of it. An `ExecuteDelete` meant to remove soft-deleted rows needs `IgnoreQueryFilters(["SoftDelete"])`, and nothing more.
- **One huge statement is one huge transaction.** Deleting a year of scans in one call grows the log and holds locks. Cut it into slices, as section 4 does.

### Raw SQL without injection

**In plain English:** you can give EF your own SQL. If values travel as parameters and are not pasted into the text, the database can never treat data as commands.

**The everyday comparison:** a form with boxes against a free letter. A clerk fills each box with whatever the customer wrote and never acts on it. A letter that says "and also refund everyone" gets read as an instruction.

Sometimes LINQ is not the right tool: a window function, a query hint, a table-valued function, a report. EF gives you three safe ways:

| API | Returns | Safety |
|---|---|---|
| `FromSql($"...")` | Entities of a mapped type; composable with LINQ if the SQL is a plain `SELECT` | Interpolated values become `DbParameter`s |
| `Database.SqlQuery<T>($"...")` | Scalars or unmapped types (EF Core 8 and later) | Same |
| `Database.ExecuteSqlAsync($"...")` | Rows affected | Same |

The `...Raw` versions (`FromSqlRaw`, `ExecuteSqlRawAsync`) take a plain string. They exist for SQL you must build from pieces. Anything you join into them runs as SQL. EF Core 10 adds an **analyser that warns when you join strings inside a raw SQL call**. Treat that warning as an error.

Parameters cannot carry names (column names, sort direction, table names). When a user picks the sort column, match their choice against an **allow-list** (a fixed list of accepted names). Never put their text into SQL ([Q459. Injected ORDER BY in a grants portal](#sa-m10/h-q459-injected-order-by-in-a-grants-portal)).

**Sanjay**, ParcelPath's security engineer, adds both rules to the secure-coding checklist. The wider OWASP background is in [Ch 7 · OWASP Top 10 for web and APIs](#sec-owasp-web-api).

Logs are the other leak. EF does not log parameter values unless you call `EnableSensitiveDataLogging`. **EF Core 10 also hides constants written into the SQL** in its logs by default (they appear as `?`). Turning sensitive data logging on in production removes both protections ([Q475. Sensitive data logging leaks patient data](#sa-m10/h-q475-sensitive-data-logging-leaks-patient-data)).

> **Mini-challenge:** find the bug.
> `var sql = $"SELECT * FROM dbo.Shipments WHERE TrackingNumber = '{tn}'"; var s = await db.Shipments.FromSqlRaw(sql).SingleAsync(ct);`
> Then a colleague "fixes" it by changing `FromSqlRaw` to `FromSql` and passing `sql`. Is it safe now?
>
> <details><summary>Answer</summary>
>
> No. The value was already pasted in when `sql` was assigned to a `string`. So the tracking number was in the text before EF saw it. `FromSql` only makes parameters from a `FormattableString` passed directly. The safe version is `db.Shipments.FromSql($"SELECT * FROM dbo.Shipments WHERE TrackingNumber = {tn}")`, with no quotes and no string in between. A LINQ `Where` is better still.
>
> </details>

> **Boundary check:** parameters protect *values*. They cannot carry table names, column names or `ASC`/`DESC`. They also do not stop a stored procedure from building SQL text inside the database from those values.

**Edge cases and exceptions:**

- **`FromSql` can only add to a plain `SELECT`.** Over a stored procedure call, EF cannot add `Where` or `OrderBy` on the server. Call `AsAsyncEnumerable()` and do the rest in .NET, or write the filter into the procedure.
- **Column names must match.** `FromSql` into an entity type needs every mapped column in the result, with the same names. A missing column throws an error when the code runs, not when it compiles.

### What a log line copies, and for how long

A database row has one home, with access rules. A **log line** is a copy. It goes to a log store, often to dashboards, exports and backups, and many more people can read it.

Think of a doctor's note that's photocopied into every department's folder. Locking the first cabinet no longer protects it.

So a debugging switch such as `EnableSensitiveDataLogging` does more than "show a bit more". It writes real parameter values into every SQL log line while it's on.

A safe way to get the detail you need:

1. First use the query shape, the timing and an internal ID. This often answers the question.
2. If you need real values, reproduce the fault with test data outside production.
3. If it truly must be production, turn it on for one service, for a short time, with an end time that someone owns.
4. Check the log afterwards, and delete what shouldn't be there.

**Stop it from being left on.** Allow the option only in the development environment, and add a test that fails if it's on elsewhere.

```csharp
if (env.IsDevelopment())
    options.EnableSensitiveDataLogging();
```

**If values have already leaked,** turning the switch off isn't enough. Find every place the logs went, limit who can read them, remove the data where you can, and tell the privacy team. Ask them what the law requires. Don't decide that yourself.

### Optimistic concurrency with rowversion

**In plain English:** optimistic concurrency lets two writers work without locks. If the row changed, the second writer fails. It does not quietly overwrite.

**The everyday comparison:** a shared document that says "this file has changed since you opened it" when you press save. It does not decide whose edit is right. It only stops you overwriting without looking.

Here is ParcelPath's lost update. A van driver's app marks a shipment **Delivered** at 11:02. A depot scanner that lost its connection at 10:40 reconnects at 11:03 and sends its waiting scans, including an **Out for delivery** scan.

`scan-ingest-worker` loads the shipment, sets the status and saves. The customer's tracking page now says "Out for delivery" for a parcel already on their doormat.

**Optimistic concurrency** makes the second writer fail and not silently win. Mark a property as a **concurrency token**. EF adds it to the `WHERE` of every `UPDATE` and `DELETE`. If no rows match, `SaveChanges` throws `DbUpdateConcurrencyException`.

- On SQL Server, the easy token is a **`rowversion`** column, set with `[Timestamp]` or `.IsRowVersion()`. The database changes it on every update, so it protects the whole row.
- A **token managed by your app** (`[ConcurrencyCheck]` or `.IsConcurrencyToken()`, often a `Guid`) lets you choose which changes count as conflicts. You must set a new value on every save.
- To fix a conflict: catch the exception, read `entry.GetDatabaseValuesAsync()`, decide (merge, retry or tell the user), refresh `OriginalValues` and save again.

A token only *detects* the conflict. The business rule decides who wins. For scan status, the right rule is **event time**: a status may only move forward in time. ParcelPath writes that rule directly in the update's `WHERE` (`s.StatusAt < at`). So the late scan changes zero rows. It is still recorded in the event history, but the current status stays. Cosmos DB does the same idea with ETags ([Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates)). The locking alternatives are in [Ch 4 · Concurrency, locking and deadlocks](#db-concurrency).

> **Mini-challenge:** the status update uses `ExecuteUpdateAsync` with `WHERE Id = @id AND StatusAt < @at`. Does the `rowversion` column still change when this statement updates the row, and does EF check it?
>
> <details><summary>Answer</summary>
>
> The database changes the `rowversion` on every update, whatever sent it. So any client with the old value gets a conflict on its next tracked save. But `ExecuteUpdate` does not apply concurrency tokens by itself. If you want it to check the version too, add `s.Version == expectedVersion` to the `Where` yourself, and treat zero rows as a conflict.
>
> </details>

> **Boundary check:** a token protects the time between *reading* the row and *saving* it, for as long as something carries the token. Load, edit and save inside one request, and you are protected for milliseconds. A support agent who edits an address for five minutes needs more. The `rowversion` must travel to the browser and back (for example as an `ETag` with `If-Match`). Set it as the original value before saving.

**Edge cases and exceptions:**

- **`rowversion` is eight bytes of binary.** In JSON it becomes base64 text. Compare the bytes. Never read it as a number in client code.
- **The token is per row.** Two writers who change different shipments never conflict. Two writers who change the same shipment conflict even if they changed different columns. If that is too strict, use a token managed by your app on the columns that matter.
- **A device clock decides the forward-only rule.** A scanner with a clock one hour fast writes `StatusAt` in the future. Then every honest update in that hour matches no rows. Before calling `ApplyScanAsync`, limit `At` to the time `scan-ingest-worker` received the scan, plus a small margin.

### Execution strategies: retries the EF way

**In plain English:** Azure SQL sometimes drops connections for a few seconds while it moves your database. An execution strategy recognises those known temporary errors and runs the operation again.

**The everyday comparison:** a cash machine that says "temporarily unavailable, please try again". You wait a minute and try again. If it says "insufficient funds", trying again will not help. A good strategy knows the difference.

Azure SQL Database moves your database between servers for patching, failover (switching to a standby) and load balancing. Each move is a **reconfiguration**. Clients see a short burst of **transient (temporary) errors** and dropped connections. Error numbers such as 40613 and 40197 are the classic ones. Your application is expected to retry.

EF Core's answer is an **execution strategy**. The SQL Server provider's retry strategy knows the temporary error numbers. It retries with exponential backoff (each wait is longer than the last):

- **`UseAzureSql(...)`** (EF Core 9 and later) sets up connection retries automatically, with values chosen for Azure SQL (check the current docs for the values).
- **`UseSqlServer(..., o => o.EnableRetryOnFailure())`** turns it on yourself. With no arguments it uses **6 retries** and a **30-second** maximum delay. Other versions let you set the retry count, maximum delay and extra error numbers.
- If code you do not control calls `UseSqlServer`, EF 9 and later let you call `ConfigureSqlEngine(c => c.EnableRetryOnFailureByDefault())` first.

There are two costs. First, retries make EF **buffer** each result set in memory, so a retry can replay it cleanly. That matters for very large queries.

Second, retries add load during an outage. For example, 500 waiting requests that all try again are 500 more calls for a database that just came back. So the database retry limit must fit inside the HTTP retry limit. [Ch 5](#net-http-resilience) and [Pattern: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter) explain this.

> **Boundary check:** retries get you through *seconds* of reconfiguration. They do not get you through a regional outage or a database that is truly overloaded. If the database is overloaded, six more tries per request make it worse. The HTTP-level retry limit and circuit breakers (stop calling a failing service for a while) in [Ch 5](#net-http-resilience) are for that.

**Edge cases and exceptions:**

- **Retry time can be longer than your limit.** Take six retries, with delays growing towards 30 seconds. One operation can take far longer than a 300 ms tracking lookup can afford. On the tracking path, the request's `CancellationToken` and the 5-second command timeout limit it. A cancelled token stops the retries.
- **Only known error numbers are retried.** Add your own with `errorNumbersToAdd` only when you are sure they are temporary. If you add a constraint violation, one failure becomes seven.

### Why user transactions conflict with retries

**In plain English:** EF can safely repeat one statement. It cannot repeat a transaction full of your own logic. So you must hand over the whole transaction as a function that it can run again from the start.

**The everyday comparison:** a cake collapses at step 4. You cannot restart at step 4, because only the baker knows what happened in steps 1 to 3. Hand over the whole recipe, and the cake can start again from the top.

With retries on, each query and each `SaveChangesAsync()` is retried **as one unit**. When your code calls `BeginTransactionAsync()`, you create a bigger unit. EF cannot replay it, because EF never saw the code between your statements: the reads, the `if`s, the calls to other services.

"So turning on a safety feature breaks `booking-api`?" asks Neha. Yes, and it's honest: EF refuses, because it can't promise a safe repeat. Every endpoint with an explicit transaction fails on its first call:

> InvalidOperationException: The configured execution strategy 'SqlServerRetryingExecutionStrategy' does not support user-initiated transactions. Use the execution strategy returned by 'DbContext.Database.CreateExecutionStrategy()' to execute all the operations in the transaction as a retriable unit.

The fix is to give EF the whole unit as a delegate (a function). After a temporary failure, the strategy runs the delegate again from the top.

```mermaid
sequenceDiagram
  participant H as Booking handler
  participant ES as Execution strategy
  participant DB as Azure SQL Database
  H->>ES: ExecuteAsync with the whole unit as a delegate
  ES->>DB: BEGIN TRAN, read slot, INSERT booking
  DB--xES: error 40613 during reconfiguration
  ES->>ES: back off, fresh context state
  ES->>DB: replay the whole delegate
  DB-->>ES: COMMIT succeeds
  ES-->>H: done
  Note over ES,DB: If the connection drops during COMMIT the outcome is unknown, so verify before replaying
```

Three rules make the delegate safe to run again:

1. **Everything inside can be repeated.** No HTTP calls, emails or Service Bus sends inside the delegate. For example, a confirmation email inside it could reach the customer twice. Use the outbox, where messages are saved in the database and sent later ([Ch 3 · The dual-write trap and the outbox](#messaging-outbox)).
2. **State starts fresh.** Create the context inside the delegate from a factory, or clear the change tracker at its start. Then a half-done attempt does not leak into the next one.
3. **Commit failures are handled.** If the connection drops *during* `COMMIT`, the transaction may or may not have committed. By default the strategy retries as if it rolled back. For an insert with a key made by the database, this can create a **duplicate**.

Learn gives these options:

- Use keys made by the client, so a repeated insert fails loudly.
- Rebuild the state and tell the user.
- Use **`ExecuteInTransactionAsync`** with a `verifySucceeded` delegate. It checks if the row exists before trying again.

The full story, including ambient `TransactionScope`, is in [Q462. Retrying strategy rejects explicit transactions](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions). Also keep transactions short. A transaction holds one connection until it ends. So waiting for a slow HTTP call inside one empties the pool ([Q460. Anti-cheat call inside a transaction drains the pool](#sa-m10/h-q460-anti-cheat-call-inside-a-transaction-drains-the-pool)).

> **Boundary check:** the execution strategy repeats *database* work. It cannot take back an email or a call to a carrier API. That is why rule 1 keeps those outside the delegate, and the outbox carries messages.

### Connection resiliency against Azure SQL

**In plain English:** getting through a short database problem takes several layers. Each handles a different kind of failure, from a broken idle connection to a slow statement.

**The everyday comparison:** a car's seat belt, airbag and crumple zone. Each handles a different part of a crash, and none of them is a reason to drive faster.

The execution strategy is one layer. A strong connection to Azure SQL has four:

| Layer | What it does | ParcelPath setting |
|---|---|---|
| SqlClient idle connection resiliency | Silently reconnects a pooled connection that broke while idle (`ConnectRetryCount`, `ConnectRetryInterval`) | Defaults (check the current connection options page for the values) |
| `Connect Timeout` | How long to wait for a new connection or a free pooled one | 30 seconds, as Azure SQL guidance says for logins during reconfiguration (check the current docs) |
| EF execution strategy | Retries whole operations on transient errors | `UseAzureSql` defaults |
| Command timeout and cancellation | Limits one statement; the request's `CancellationToken` stops work nobody wants | 5 seconds for tracking reads; tokens passed down from the endpoint |

Plus three settings that are not about retries but matter at peak:

- **`Application Name`**: set one fixed name per workload. It appears in `APP_NAME()` and Query Store. EF Core 10 adds its own `Application Name` if you do not set one. Setting yours keeps EF and any Dapper or ADO.NET code in the same service on **one** pool. More in the EF Core 10 section.
- **`Encrypt=Strict`**: TDS 8.0, encryption before login, and certificate checking that is always on. Azure SQL Database supports it.
- **Read scale-out**: some tiers offer a readable replica (copy of the database). `ApplicationIntent=ReadOnly` sends read-only traffic there. Replicas are slightly behind. That is fine for a tracking page and wrong for "did my booking save?" ([Azure SQL: replicas for reads, failover for safety](#sd-replication-sharding/h-azure-sql-replicas-for-reads-failover-for-safety)).

> **Why a read replica, and not sharding, for more lookups?** Tracking is mostly reading. A replica is a full copy that takes reads away from the main database, and one connection setting sends them there. It doesn't help writes, because every copy must repeat every write. Sharding helps writes, but each query must then find the right database. **I'd change when** the carrier scans are the limit and a bigger server isn't enough. [Duel in detail](#why-sql/h-read-replica-or-sharding)

> **Boundary check:** these layers keep one database reachable during reconfiguration. Surviving the loss of a region needs failover groups and an application that can accept the replica's delay. That is a design decision, not a connection string setting.

**Edge cases and exceptions:**

- **`ApplicationIntent=ReadOnly` on a tier with no readable replica** connects to the primary with no warning. So a "read scale-out" setting can do nothing at all. Check from the app with `DATABASEPROPERTYEX(DB_NAME(), 'Updateability')`.
- **`Connect Timeout` is a wait, not a time budget.** Thirty seconds is right for logins during reconfiguration. A tracking request cannot wait that long, so its own token and timeout must still cut it short.

### Entra authentication to Azure SQL, briefly

**In plain English:** the service signs in to Azure SQL with its own Azure identity. There is no password anywhere. The database gives that identity only the rights it needs.

A short summary:

- Give each service a **managed identity** (an identity that Azure manages for you).
- Create a contained database user for it `FROM EXTERNAL PROVIDER`.
- Grant only the roles it needs.
- Turn on **Microsoft Entra-only authentication** on the server, so passwords stop working completely.

The connection string then holds no secret. In production it is `Authentication=Active Directory Managed Identity` (with `User Id=<client-id>` for a user-assigned identity). On a developer's machine it is `Active Directory Default`. The full details are in [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings). The T-SQL is in [2. Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity). The .NET credential choices are in [Ch 6](#net-azure-sdk-identity).

Three more data-access details:

- **Use SqlClient's `Authentication` keyword** (or one reused `AccessTokenCallback`), not a new `AccessToken` for each connection. Each different access token value gets its **own pool**.
- **Two identities per database.** The app's identity has data rights (`db_datareader`, `db_datawriter`, `EXECUTE` on a schema). A separate **migration identity** has DDL rights (rights to change the structure). Only the pipeline uses it.
- **Package change in Microsoft.Data.SqlClient 7.** EF Core 10 uses SqlClient 6.x, which includes what Entra authentication needs. From **SqlClient 7.0**, used by EF Core 11, those parts moved out. Entra authentication provided by the driver then needs the **`Microsoft.Data.SqlClient.Extensions.Azure`** package, in the matching version. Some teams reference SqlClient 7 or later directly from an EF Core 10 service, for the newest fixes. If you do, add this package, or managed-identity logins fail at start-up.

> **Boundary check:** Entra-only authentication stops passwords, not too many rights. An app identity in `db_owner` can still drop tables. Keep data rights and DDL rights on separate identities, as above.

During the review, **Sanjay** finds that the two older App Service services still use SQL passwords. "Who knows this password?" he asks. Nobody can give him a complete list, and that is his answer. They move to managed identity in the same week. Entra-only authentication is turned on after peak.

### Migrations: bundles and scripts, not Migrate() at start-up

**In plain English:** apply each schema change once, in a deployment step with its own rights, before the new code goes out. Never let every copy of the app do it as it starts.

**The everyday comparison:** a shop is refitted once, before opening, by the builders who hold the keys. You do not ask every shop assistant to knock down the same wall when they arrive for work.

The general method (expand and contract, lock timeouts, online index builds, filling data in batches) is in [Ch 9 · Zero-downtime schema changes](#db-schema-migrations). Start with [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases) and the EF-specific [9. EF Core 10: safe migrations](#db-schema-migrations/h-9-ef-core-10-safe-migrations). This section covers delivery in .NET.

Learn now gives a clear choice: **for automated deployment, use a migration bundle** (a single program that applies the migrations). Use a **SQL script** when people must review or keep the SQL, or hand it to a database administrator (DBA).

| Strategy | Review SQL first | Needs SDK and source to run | EF migration lock | Use |
|---|---|---|---|---|
| Idempotent SQL script (`migrations script --idempotent`) | Yes | No | No | Review gate, DBA hand-off, archive |
| Bundle (`migrations bundle`) | No | No | Yes | The automated deploy step |
| `dotnet ef database update` | No | Yes | Yes | Local development |
| `Migrate()` at runtime | No | No | Yes | Small apps that accept the trade-offs |

What ParcelPath changes, led by Manoj:

- **Build both outputs in CI** from the same commit. One is the idempotent script, attached to the pull request for review. The other is a self-contained `linux-x64` bundle, which is what runs.
- **Fail the build on drift** (model and migrations do not match) with `dotnet ef migrations has-pending-model-changes`. Since EF Core 9, `Migrate()` itself throws if the model has changes with no migration.
- **Run the bundle once**, as a deployment step or a one-shot Container Apps job, with the migration identity. Do this **before** the new app revision goes out. Learn says not to make every replica run migrations when it starts, and not to restart a migration container that finished successfully.
- **Set the environment clearly** when building and running the bundle (`ASPNETCORE_ENVIRONMENT=Production`). Then it does not load development settings or user secrets. Pass the connection with `--connection` from the pipeline, not from a file in the output.
- **Know where each transaction ends.** EF Core 10 runs each migration in its own transaction. This reverses an EF 9 change that used one for all of them. So a failure leaves earlier migrations committed. Small migrations, and expand and contract, make that safe.
- **Bundles cannot show their SQL yet.** That is why the script is still created for review.

EF Core 9 added a **migration lock** for the whole database, so two `Migrate()` calls at once no longer damage the schema. Start-up migrations are still a bad idea at scale. With 40 replicas, they all wait in line for the lock and fail their start-up probes.

The app identity also still needs DDL rights ([Q473. Start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)).

```mermaid
flowchart LR
  PR["Pull request<br/>migration plus reviewed SQL"] --> CI["Build stage<br/>drift check, script, bundle"]
  CI --> ART["Pipeline artifact<br/>efbundle and tracking.sql"]
  ART --> GATE["Environment approvals<br/>and checks"]
  GATE --> JOB["Bundle runs once<br/>as the migration identity"]
  ID["Microsoft Entra ID"] -.-> JOB
  JOB --> SQL["Azure SQL Database"]
  JOB --> APP["Then the new revision rolls out<br/>to Azure Container Apps"]
```

The pipeline details are in [Ch 9](#net-azure-devops). It covers multi-stage YAML, environments, approvals and workload identity federation. It also covers Managed DevOps Pools inside the VNet (private network), so the agent can reach a private SQL endpoint. The YAML for this step is in section 8 of the implementation.

> **Boundary check:** if the bundle runs before the rollout, the **old** code runs against the **new** schema for a while. After a rollback, it runs for longer. So every migration must work with the version still running. Expand and contract gives you exactly that.

**Edge cases and exceptions:**

- **Fixes made by hand cause drift.** A DBA adds an index by hand at 02:00. It is not in the migrations. The next migration that creates "the same" index with another name fails. Turn emergency changes into migrations the next morning.
- **The idempotent script and the bundle must come from one commit.** Say you review the script from build 512 and run the bundle from build 513. Then you reviewed something else. So section 8 builds both in one job.

### What's new in EF Core 10

**In plain English:** EF Core 10 adds useful features and changes some defaults. The changes to SQL text and column types need planning, more than the features.

ParcelPath standardises on EF Core 10 (November 2025, LTS, supported until November 2028, .NET 10 only). The 11 services still on .NET 8 ([Ch 1](#net-modern-dotnet)) jump from EF Core 8 straight to 10. So the breaking changes of both EF 9 and EF 10 apply to them.

These points matter, checked against Learn's "What's new" and "Breaking changes" pages for EF Core 10.

**Azure SQL and SQL Server**

- **`vector` type**: `SqlVector<float>` properties and `EF.Functions.VectorDistance()` give **exact** similarity search (finding the closest matches) on Azure SQL Database and SQL Server 2025. Approximate search over a vector index came in EF Core 11 ([Q474](#sa-m10/h-q474-vector-search-in-azure-sql-or-a-search-service)).
- **`json` type by default** when you set `UseAzureSql` or a compatibility level of 170 or higher. JSON already stored in `nvarchar(max)` is **changed to `json` by the next migration**. On big tables, that is a long change that blocks others ([Q472. Native json migration blocks writes for hours](#sa-m10/h-q472-native-json-migration-blocks-writes-for-hours)). To avoid it, use `UseCompatibilityLevel(160)` or set the column type to `nvarchar(max)`.
- **Named default constraints** with `HasDefaultValueSql(sql, name)` or `UseNamedDefaultConstraints()`. The second one renames every default constraint in the next migration.

**Modelling**

- **Complex types can do more**: optional complex types, complex types stored in a **JSON column** (with lists inside), and **struct** complex types. Learn now advises moving JSON and table-splitting mappings from owned types to complex types. Note two breaking changes: complex-type column names are made unique, and nested complex-type columns use the full path.
- **Named query filters**: `HasQueryFilter("SoftDelete", ...)` and `HasQueryFilter("Retailer", ...)` can both be on one entity. `IgnoreQueryFilters(["SoftDelete"])` turns off only the one you name. Before EF 10, a second `HasQueryFilter` call replaced the first. And `IgnoreQueryFilters` removed everything, including tenant isolation ([Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers)).

**Queries**

- **Lists passed as parameters** (`ids.Contains(x.Id)`) now become **several single-value parameters** by default. They are padded so there are fewer different SQL texts, and the query planner can see how many values there are. EF 8 and 9 used one JSON array parameter with `OPENJSON`. Change it everywhere with `UseParameterizedCollectionMode(ParameterTranslationMode.Constant | Parameter | MultipleParameters)`. Or change it per query with `EF.Constant`, `EF.Parameter` and `EF.MultipleParameters`. Learn warns that some queries may get slower after upgrading.
- **`LeftJoin` and `RightJoin`**, the new .NET 10 LINQ operators, become SQL joins (method syntax only).
- **A consistent sort order for split queries** with `Skip`/`Take`.
- **Simpler parameter names** (`@city` instead of `@__city_0`). Results do not change, but the SQL text does. So Learn warns that almost all stored query plans are compiled again after deployment. Plan for a **burst of compilation**, and do not ship this upgrade into peak.

**Saving**

- `ExecuteUpdateAsync` takes a **normal lambda**. It can also update **properties inside JSON complex types** (using the `json` type's `modify` method on SQL Server 2025 and Azure SQL).

**Security**

- **Constants written into SQL are hidden** in logs unless sensitive data logging is on.
- **An analyser warns about joining strings** inside raw SQL APIs.

**Behaviour changes to check before upgrading**

- **`Application Name` is added** to connection strings that do not set one. A service that also uses Dapper or ADO.NET on the same database now has **two pools**. Inside a `TransactionScope`, that can **turn into a distributed transaction** (one spread over several connections). Set your own `Application Name` and EF leaves the string alone.
- **Migrations**: one transaction per migration again. EF tools need `--framework` for projects that target several frameworks.
- **SqlClient**: the version EF 10 uses adds a dependency on the MSAL broker package. This can make the published app much bigger. Learn's fix is for apps that do not use Entra authentication, and ParcelPath does use it.

> **Try this yourself:** take one service still on EF Core 8 and upgrade it on a branch. Run `dotnet ef migrations has-pending-model-changes` and `dotnet ef migrations add Ef10Upgrade`, and read the new migration. You may see `AlterColumn` to `json`, or every default constraint renamed. If so, that work must go through expand and contract, not a Friday deploy.

> **Boundary check:** an LTS upgrade is a good reason to *plan* changes, not to push them into peak. The parameter names and list translation alone can recompile almost every stored plan. So release the upgrade in a quiet week, with Query Store watching.

**What EF Core 11 adds**, for when ParcelPath next upgrades. It needs .NET 11, which is an STS release. The LTS-first policy in [Ch 1](#net-modern-dotnet) keeps ParcelPath on 10 for now. EF Core 11 adds:

- approximate vector search (`VectorSearch()`, `HasVectorIndex()`, marked experimental);
- SQL Server JSON indexes, full-text catalogs in migrations, `FullJoin`, `MaxBy`/`MinBy`;
- removal of repeated single-item joins in split queries;
- split queries that throw `DbQueryConcurrencyException` when data changes mid-read;
- `UseSqlServer` with compatibility level 160 by default;
- SqlClient 7 with the separate Entra package.

### Slow filters on values inside a JSON column

A JSON column holds many changing fields in one value, such as extra parcel details that differ by retailer. It's handy to store, but filtering on it can be slow. With no suitable index, the database reads every row and parses its JSON to test one field. A page that also counts matches for several fields repeats that work again and again.

The repair depends on how many fields you filter on:

| Situation | What to do |
|---|---|
| A few known fields, such as `serviceLevel` | A computed column with an index on it, or a real column |
| Many fields that differ by item | A separate table with one row per item, name and value, with an index |
| Full documents that you only display | Keep them as JSON and don't filter on them |

For a known field in SQL Server, the computed column looks like this:

```sql
ALTER TABLE Shipments
  ADD ServiceLevel AS CAST(JSON_VALUE(Extras, '$.serviceLevel') AS nvarchar(20));
CREATE INDEX IX_Shipments_ServiceLevel ON Shipments (ServiceLevel);
```

EF Core 10 can map complex types to the built-in `json` type on Azure SQL, which saves parsing time. It doesn't create JSON indexes for you, and it needs a fixed class shape. So changing the column type alone doesn't stop the scan.

To see that the repair works, compare the query plan and the logical reads (pages read) before and after. You want a seek on your index, not a scan of the table. Check the SQL that EF Core writes too, because the expression must match what you indexed.

### When to drop to Dapper

**In plain English:** Dapper runs SQL that you write and turns the rows into objects. It is fast because it does almost nothing else.

**The everyday comparison:** a car with manual gears. A skilled driver on the right road goes faster and has more control. It does not make a bad route shorter. It also stalls if you forget what the automatic did for you (query filters, tenant conditions, concurrency).

**Dapper** is a micro-ORM (a very small mapping library). You write the SQL, and it turns rows into objects quickly, with almost nothing in between. It is an excellent tool with a narrow job.

```mermaid
flowchart TD
  A{"Is the slow part query shape<br/>or round trips?"} -->|"yes"| B["Fix it in EF Core:<br/>projection, split, set-based update"]
  A -->|"no, EF overhead measured"| C{"Hot read path<br/>with fixed SQL?"}
  C -->|"yes"| D["Compiled query first,<br/>Dapper for that path if still hot"]
  C -->|"no"| E{"Hand-tuned reporting SQL<br/>or multiple result sets?"}
  E -->|"yes"| F["Dapper, or SqlQuery in EF"]
  E -->|"no"| G["Stay on EF Core"]
```

Good reasons to use Dapper next to EF Core:

- **A busy path you have measured**. The query shape is right and compiled, but EF turning rows into objects still shows in a CPU profile. That is rarer than people think. At ParcelPath, EF's cost in the compiled projection was a small part of the round-trip time.
- **Handwritten SQL that LINQ cannot express well**: window functions, query hints, `CROSS APPLY` over a table-valued function, reports with several result sets (`QueryMultipleAsync`). EF's `SqlQuery<T>` covers many of these without a second library.
- **A team that thinks in SQL** and owns a reporting service that never writes.

Bad reasons are "EF is slow" with no profile, and "we will avoid N+1 by writing SQL". You will not avoid it if the loop is still there. For bulk inserts, neither tool is right: use `SqlBulkCopy`.

If both live in one service, **share the connection and transaction** (`db.Database.GetDbConnection()` and `GetDbTransaction()`). Set a clear `Application Name` so they share a pool. Remember that Dapper skips EF's query filters, so you must write tenant conditions by hand ([Q468. EF Core, Dapper or both for procurement](#sa-m10/h-q468-ef-core-dapper-or-both-for-procurement) and [Q470. Sharing one connection between EF Core and Dapper](#sa-m10/h-q470-sharing-one-connection-between-ef-core-and-dapper)).

> **Boundary check:** Dapper removes EF's cost, not the database's. If a profile shows the time is spent waiting on SQL, not building objects in .NET, Dapper will make no difference you can measure.

## Boundaries, trade-offs and anti-patterns

EF Core is not the best tool for every query. For example, nobody should load 2 million old scans only to delete them.

### When to use it

"Give me one sentence for my team," says Divya. Kavita thinks. "Reads get a projection. Writes get a check." Most of this list is one of the two.

- **EF Core for services with transactions** and a real business model: writes, rules that must always hold, migrations, query filters for tenants.
- **Projections into DTOs** for every API read; `AsNoTracking` when you need entities without saving them.
- **`Include` with a single query** for one list or a chain. Use **split queries** for sibling lists on pages that only display.
- **Compiled queries** for the few busiest queries with a fixed shape, after the shape is right.
- **`ExecuteUpdate`/`ExecuteDelete`** for changes to many rows, with the concurrency or business check in the `WHERE`.
- **`rowversion`** on any entity that two writers can change. Use a forward-only rule where the order of time or states decides the winner.
- **`UseAzureSql`** for Azure SQL Database, with every explicit transaction inside `CreateExecutionStrategy().ExecuteAsync`.
- **Bundles plus reviewed idempotent scripts** for migrations, run by a separate identity before the rollout.

### When NOT to use it

- **Lazy-loading proxies in a web API.** They make serialisers and mapping code create queries, and every property read becomes synchronous I/O.
- **Tracking queries for read-only endpoints.** Nobody will ever compare those snapshots.
- **Five sibling `Include`s in one query.** Multiply the list sizes before you ship it.
- **Split queries for decisions** (balances, totals, stock) without a snapshot transaction. On EF Core 10, a mixed read gives no error.
- **A global split-query default "to make the warning go away".** You lose the warning that shows which queries need thought.
- **`EnableRetryOnFailure` without checking your transactions**, or with HTTP calls or message sends inside the retried delegate.
- **`Database.Migrate()` at start-up** in a service with several copies, or under an identity with DDL rights.
- **`FromSqlRaw` with joined input**, and `EnableSensitiveDataLogging` anywhere except a developer's machine.
- **A compiled model on a context with global query filters**, or one that nobody rebuilds in CI.
- **Rewriting to Dapper as a reaction to an incident.** Fix the shape first, then measure, then decide path by path.

### Hard boundaries and costs

Neha has an idea: "Three statements? Then I run them at the same time." The first point says why that fails on one context. The others are limits that a test on your laptop doesn't show.

- **A `DbContext` is single-threaded.** Parallel queries need separate contexts, and each takes a connection.
- **Every split statement is a round trip**, and results are held in memory between them.
- **Retries hold results in memory** and add load during an outage. Plan them together with HTTP retries and timeouts.
- **If the connection drops at commit time, you do not know the result.** Design inserts so you can check them or safely repeat them.
- **`ExecuteUpdate`/`ExecuteDelete` skip the change tracker, concurrency tokens and `SaveChanges` interceptors**, and each call is its own transaction.
- **Compiled models must be rebuilt** on every model change, and do not support global query filters.
- **Precompiled queries and EF's Native AOT support are experimental.**
- **The EF Core 10 upgrade changes SQL text** (parameter names, list translation). Expect plans to be compiled again, and some may change. Query Store is your safety net ([Parameter sniffing fixes, ranked](#db-execution-plans/h-parameter-sniffing-fixes-ranked)).
- **Each access token value, each per-tenant connection string and each `Application Name` gets its own SqlClient pool.**

> **Mini-challenge:** Divya's team needs a nightly export of every shipment delivered yesterday for one large retailer, about 200,000 rows, written to a CSV file in Storage. Tracking or no-tracking? `Include` or projection? Buffered or streamed? Does the execution strategy help?
>
> <details><summary>Answer</summary>
>
> Use a no-tracking **projection** of only the columns you export. **Stream** it with `AsAsyncEnumerable()` straight into the CSV writer, so memory stays flat. But retries make EF hold results in memory. So with `UseAzureSql` on, 200,000 rows would sit in memory first. You have two options. Read the export in pages by key (`WHERE Id > @last ORDER BY Id`, a few thousand rows each), with each page retried by itself. Or give the export a context without the retry strategy and make the whole job restartable. Paging by key is the usual answer: each page is small, can be retried and can resume.
>
> </details>

> **How to choose:** use a projection into a DTO for every read. Keep `Include` for object graphs you will change. Split sibling lists, or better, make separate calls built for the job. Compile only the busiest queries with a fixed shape. Update many rows in one statement, with the check in the `WHERE`. Protect shared rows with `rowversion`. Let `UseAzureSql` retry, and wrap every transaction of your own in the execution strategy. Ship migrations as a bundle with a reviewed script. Use Dapper only for a measured busy path or SQL that LINQ cannot express.

## Templates, checklists and commands

Use these before a query reaches production. If you take only one, take Template 3: it counts, so nobody has to remember.

### Template 1: the query-shape review card

Deepak, the test and quality lead, adds this card to the pull request template for any change under a `Data` or `Endpoints` folder. A developer writes "a few" in the second row. Deepak sends it back: "A few is not a number."

| Question | Answer required |
|---|---|
| Which endpoint and which queries does this change? | Names, and `ToQueryString()` output for each new query |
| How many SQL round trips per request, best and worst case? | A number, with the query-count test that proves it |
| Rows returned per request, worst case? | A number; show the multiplication for any sibling collections |
| Tracking or no-tracking? Why? | Tracking only if this unit saves |
| Single or split? Why? | Required when more than one list is loaded |
| Any raw SQL? Parameterised how? | `FromSql`/`SqlQuery` with interpolation, or an allow-list for identifiers |
| Any writes to rows another writer can touch? | Concurrency token or `WHERE` guard, and the conflict behaviour |
| Any explicit transaction? | Wrapped in the execution strategy; nothing inside that cannot be repeated |
| Any migration? | Expand/contract phase; reviewed idempotent script attached |

### Template 2: the data-access decision record

Use one for each service, and store it next to the code.

```text
Service:            tracking-api
Context:            TrackingDb, 30 entities, pooled
Provider:           UseAzureSql, compat level 160
Default tracking:   NoTracking (AsTracking for writes)
Splitting:          not set globally; warning throws
                    in Development and tests
Hot queries:        GetTracking (compiled), budget 3
Writes:             ExecuteUpdate + StatusAt guard
Concurrency:        rowversion on Shipment
Retries:            UseAzureSql defaults; all
                    transactions in the strategy
Auth:               managed identity, Entra-only
Application Name:   tracking-api
Migrations:         bundle + idempotent script,
                    migration identity, pre-rollout
Dapper:             none (re-evaluate with profile)
Review date:        after peak, January 2027
```

### Template 3: the query-count budget test

A budget test fails the build when an endpoint makes more round trips than allowed. It counts commands with an interceptor, and runs the real endpoint against a real SQL Server in a container. The test setup (`WebApplicationFactory` and Testcontainers) is in [Ch 10](#net-testing).

```csharp
public sealed class CommandCounter : DbCommandInterceptor
{
    private int _count;
    public int Count => Volatile.Read(ref _count);
    public void Reset() => Interlocked.Exchange(ref _count, 0);

    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(
        DbCommand command, CommandEventData eventData,
        InterceptionResult<DbDataReader> result, CancellationToken cancellationToken = default)
    {
        Interlocked.Increment(ref _count);
        return ValueTask.FromResult(result);
    }
}

[Fact]
public async Task Tracking_lookup_uses_three_queries()
{
    await using var app = new TrackingApiFactory(sqlContainer.GetConnectionString());
    var counter = app.Services.GetRequiredService<CommandCounter>();
    var client = app.CreateClient();
    await client.GetAsync("/track/PP000000001GB");   // warm-up
    counter.Reset();

    var response = await client.GetAsync("/track/PP000000001GB");

    response.EnsureSuccessStatusCode();
    Assert.Equal(3, counter.Count);
}
```

Register the counter as a singleton in the test host and add it with `AddInterceptors`. The factory and container setup is shape only. Check [Ch 10](#net-testing) for the current xUnit v3 and Testcontainers APIs.

### Formulas

- **Sibling-collection rows (single query)** per parent ≈ n1 × n2 × … × nk; **split** ≈ 1 + n1 + … + nk.
- **Smallest time for round trips one after another** per request ≈ queries × round-trip time. 120 × 4 ms ≈ 480 ms before the database does any work.
- **Connections in use** ≈ requests per second × time each request holds a connection (Little's law). Compare it with replicas × `Max Pool Size`, and with the database's session limit.
- **SQL calls per second at peak** = lookups per second × queries per lookup × cache miss rate. Before: 2,500 × 120 × 1 = 300,000. After: 2,500 × 3 × miss rate (the cache is [Ch 5](#net-http-resilience)).

### Commands and queries

**KQL: SQL calls per operation, from Application Insights.** If an operation's count grows with the data size, it has an N+1. (Workspace-based tables use `AppDependencies` with `Type`, `OperationId` and `OperationName`. The SQL `type` value can differ between the classic SDK and the OpenTelemetry distro, so check yours. KQL itself is in [Ch 7 · KQL for production forensics](#sre-kql).)

```kusto
dependencies
| where timestamp > ago(1h) and type == "SQL"
| summarize sqlCalls = count() by operation_Id, operation_Name
| summarize p50 = percentile(sqlCalls, 50),
            p95 = percentile(sqlCalls, 95),
            worst = max(sqlCalls) by operation_Name
| order by p95 desc
```

**T-SQL: which queries return the most rows, from Query Store.** A cartesian explosion stands out on `avg_rowcount`.

```sql
SELECT TOP (10)
    q.query_id,
    SUM(rs.count_executions)      AS executions,
    AVG(rs.avg_rowcount)          AS avg_rows,
    AVG(rs.avg_logical_io_reads)  AS avg_logical_reads,
    MAX(qt.query_sql_text)        AS sample_text
FROM sys.query_store_runtime_stats AS rs
JOIN sys.query_store_plan        AS p  ON p.plan_id = rs.plan_id
JOIN sys.query_store_query       AS q  ON q.query_id = p.query_id
JOIN sys.query_store_query_text  AS qt ON qt.query_text_id = q.query_text_id
GROUP BY q.query_id
ORDER BY avg_rows DESC;
```

Tag your EF queries so they are easy to find here: `.TagWith("tracking:get")` adds a SQL comment that appears in `query_sql_text`. More DMVs (database views about performance) and wait types are in the [diagnostics quick reference](#db-cheatsheet/h-sql-server-and-azure-sql-dmvs-and-query-store).

**CLI: EF Core's own counters on a running process.**

```bash
dotnet-counters monitor --process-id <pid> --counters Microsoft.EntityFrameworkCore
dotnet ef dbcontext optimize --output-dir CompiledModel --namespace ParcelPath.Common.CompiledModel
dotnet ef migrations has-pending-model-changes
dotnet ef migrations script --idempotent --output artifacts/tracking.sql
dotnet ef migrations bundle --self-contained --target-runtime linux-x64 --output artifacts/efbundle
```

Watch the query cache hit rate and the number of active contexts. Counter and meter names have changed between EF versions, so check the current docs for the list.

## Azure and code implementation

Here are the ideas as code. Section 2 is the one that ended the 120 trips.

> [!CAUTION]
> `ExecuteUpdate` and `ExecuteDelete` skip the change tracker and concurrency checks. Put your checks in the `WHERE`.

### 1. Registration: pooled contexts, UseAzureSql and managed identity

`tracking-api` mostly reads and has no per-request state, so it uses `AddDbContextPool`. `retailer-config-api` holds webhooks, branding and notification settings for each of about 1,200 retailers. It needs a retailer ID per request for its query filters, so it uses Learn's pooled-factory pattern.

```csharp
// tracking-api, Program.cs
// "Tracking" connection string (configuration, not a secret):
// Server=tcp:sql-parcelpath-trk.database.windows.net,1433;Database=tracking;
// Authentication=Active Directory Managed Identity;User Id=<client-id>;
// Encrypt=Strict;Connect Timeout=30;Application Name=tracking-api
var cs = builder.Configuration.GetConnectionString("Tracking")
    ?? throw new InvalidOperationException("Missing Tracking connection string.");

builder.Services.AddDbContextPool<TrackingDb>(o =>
{
    o.UseAzureSql(cs, sql =>
    {
        sql.UseCompatibilityLevel(160);   // no json-type migration until it's planned
        sql.CommandTimeout(5);
    });
    o.UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking);
    if (builder.Environment.IsDevelopment())
        o.ConfigureWarnings(w => w.Throw(RelationalEventId.MultipleCollectionIncludeWarning));
}, poolSize: 256);

public sealed class TrackingDb(DbContextOptions<TrackingDb> options) : DbContext(options)
{
    public DbSet<Shipment> Shipments => Set<Shipment>();
    public DbSet<ScanEvent> ScanEvents => Set<ScanEvent>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<Shipment>().Property(s => s.Version).IsRowVersion();
        b.Entity<Shipment>().HasIndex(s => s.TrackingNumber).IsUnique();
    }
}
```

`retailer-config-api`, with named filters and a per-request retailer:

```csharp
// retailer-config-api, Program.cs
builder.Services.AddPooledDbContextFactory<ConfigDb>(o => o.UseAzureSql(configCs));
builder.Services.AddScoped<ConfigDbFactory>();
builder.Services.AddScoped(sp => sp.GetRequiredService<ConfigDbFactory>().CreateDbContext());

public sealed class ConfigDbFactory(
    IDbContextFactory<ConfigDb> pooled, IRetailerContext retailer)   // from the validated token
    : IDbContextFactory<ConfigDb>
{
    public ConfigDb CreateDbContext()
    {
        var db = pooled.CreateDbContext();
        db.RetailerId = retailer.RetailerId;   // set on every rental: pooled instances are reused
        return db;
    }
}

public sealed class ConfigDb(DbContextOptions<ConfigDb> options) : DbContext(options)
{
    public Guid RetailerId { get; set; }
    public DbSet<WebhookSubscription> Webhooks => Set<WebhookSubscription>();

    protected override void OnModelCreating(ModelBuilder b) =>
        b.Entity<WebhookSubscription>()
            .HasQueryFilter("Retailer", w => w.RetailerId == RetailerId)
            .HasQueryFilter("SoftDelete", w => !w.IsDeleted);
}
```

The retailer ID comes from claims in the checked token, never from a header or query string that the caller controls ([Q484. Spoofed tenant header drains a rival quota](#sa-m10/h-q484-spoofed-tenant-header-drains-a-rival-quota) shows why). An admin screen that must show deleted webhook subscriptions calls `IgnoreQueryFilters(["SoftDelete"])` and keeps the retailer filter.

### 2. The tracking read: one projection, compiled, three statements

```csharp
public sealed record ScanView(DateTimeOffset At, string Code, string Description, string Depot);

public sealed record ParcelView(Guid Id, string Barcode, string Service);

public sealed record TrackingView(
    string TrackingNumber, string Status,
    DateTimeOffset? WindowFrom, DateTimeOffset? WindowTo,
    string Retailer, string? LogoUrl,
    List<ScanView> Scans, List<ParcelView> Parcels);

public static class TrackingQueries
{
    // Shape only for the CancellationToken overload: check the current EF.CompileAsyncQuery docs.
    public static readonly Func<TrackingDb, string, CancellationToken, Task<TrackingView?>> Get =
        EF.CompileAsyncQuery((TrackingDb db, string trackingNumber, CancellationToken ct) =>
            db.Shipments
                .TagWith("tracking:get")
                .Where(s => s.TrackingNumber == trackingNumber)
                .Select(s => new TrackingView(
                    s.TrackingNumber, s.Status, s.WindowFrom, s.WindowTo,
                    s.Retailer.Name, s.Retailer.LogoUrl,
                    s.Events
                        .OrderByDescending(e => e.At)
                        .Take(50)
                        .Select(e => new ScanView(e.At, e.Code, e.Reason.Description, e.Depot.Name))
                        .ToList(),
                    s.Parcels
                        .Select(p => new ParcelView(p.Id, p.Label.Barcode, p.Service.Name))
                        .ToList()))
                .AsSplitQuery()
                .FirstOrDefault());
}

app.MapGet("/track/{trackingNumber}", async Task<Results<Ok<TrackingView>, NotFound>> (
        string trackingNumber, TrackingDb db, CancellationToken ct) =>
        await TrackingQueries.Get(db, trackingNumber, ct) is { } view
            ? TypedResults.Ok(view)
            : TypedResults.NotFound());
```

What changed: no proxies, no tracking, and three statements instead of 120:

1. The shipment joined to its retailer.
2. The scans joined to `Reason` and `Depot`.
3. The parcels joined to `Label` and `Service`.

The query-count budget test fixes that number at 3. Add a hard limit of 50 scans, and a cancellation token so a dropped request stops its query. The tracking cache from [Ch 5](#net-http-resilience) sits in front, so most lookups never reach SQL at all.

**Edge cases and exceptions:**

- **An unknown tracking number is the costly case.** It misses the cache and the database every time. Cache "not found" answers for a short time. If not, a program trying random numbers becomes a load test.
- **The limit of 50 scans is a product decision.** A parcel stuck in a loop at a depot can collect hundreds of scans. The newest 50 tell the story, and the retailer tools get the full history from a paged endpoint.

### 3. The retailer detail page: summary plus tabs

```csharp
// Summary: one projection, the counts instead of the collections.
var summary = await db.Shipments
    .Where(s => s.Id == id)
    .Select(s => new ShipmentSummary(
        s.Id, s.TrackingNumber, s.Status, s.StatusAt,
        s.Parcels.Select(p => new ParcelView(p.Id, p.Label.Barcode, p.WeightGrams)).ToList(),
        s.Events.Count(), s.Notifications.Count(), s.Documents.Count()))
    .SingleOrDefaultAsync(ct);

// A tab, loaded when the user opens it, paged on its own.
var notifications = await db.Notifications
    .Where(n => n.ShipmentId == id)
    .OrderByDescending(n => n.SentAt).ThenBy(n => n.Id)
    .Skip(page * 20).Take(20)
    .Select(n => new NotificationView(n.SentAt, n.Channel, n.Template.Name))
    .ToListAsync(ct);

// Where a caller truly needs the graph at once: split, untracked, filtered.
var full = await db.Shipments
    .Where(s => s.Id == id)
    .Include(s => s.Parcels).ThenInclude(p => p.Label)
    .Include(s => s.Events.OrderByDescending(e => e.At).Take(100))
    .Include(s => s.DeliveryAttempts)
    .AsSplitQuery()
    .AsNoTracking()
    .SingleOrDefaultAsync(ct);
```

Divya's team publishes the summary-plus-tabs shape as the version 2 (v2) detail contract for retailers. The split-query version stays for one internal tool, labelled "display only".

**Edge cases and exceptions:**

- **Deep pages get slow.** `Skip(page * 20)` makes SQL read and throw away every earlier row. So page 500 of a busy shipment's notifications costs far more than page 1. For tabs that scroll a long way, page by key (`WHERE SentAt < @lastSeen`) instead.
- **Counts can disagree with tabs.** The summary's `Events.Count()` and a tab loaded a minute later are separate reads. A new scan in between makes them differ by one. That is fine for display. It is another reason not to make decisions from this screen.

### 4. Status updates in scan-ingest-worker: set-based, forward-only and concurrency-safe

```csharp
public static async Task<StatusResult> ApplyScanAsync(
    TrackingDb db, ScanCommand cmd, CancellationToken ct)
{
    // Always record the event: history is append-only.
    db.ScanEvents.Add(new ScanEvent
    {
        Id = cmd.EventId,                 // client-generated, so a replay is detectable
        ShipmentId = cmd.ShipmentId, At = cmd.At, Code = cmd.Code,
        DepotId = cmd.DepotId, ReasonId = cmd.ReasonId
    });
    await db.SaveChangesAsync(ct);

    // Only move the current status forward in time. A late replay matches no rows.
    var updated = await db.Shipments
        .Where(s => s.Id == cmd.ShipmentId && s.StatusAt < cmd.At)
        .ExecuteUpdateAsync(set =>
        {
            set.SetProperty(s => s.Status, cmd.NewStatus);
            set.SetProperty(s => s.StatusAt, cmd.At);
            if (cmd.ProofOfDeliveryUrl is not null)
                set.SetProperty(s => s.ProofOfDeliveryUrl, cmd.ProofOfDeliveryUrl);
        }, ct);

    return updated == 1 ? StatusResult.Applied : StatusResult.HistoryOnly;
}
```

The two statements are separate on purpose: the event is recorded even if the status does not move. A screen may edit a shipment the user loaded earlier (an address correction, say). Then use the tracked path with `rowversion`, and turn a `DbUpdateConcurrencyException` into a 409 with the current values.

The nightly clean-up of old scan events uses `ExecuteDeleteAsync` in one-day slices, with a pause between them. So it never holds a long transaction or floods the log ([Backfilling in batches with throttling](#db-schema-migrations/h-backfilling-in-batches-with-throttling) explains why):

```csharp
for (var day = oldest; day < cutoff; day = day.AddDays(1))
{
    var next = day.AddDays(1);
    await db.ScanEvents.Where(e => e.At >= day && e.At < next).ExecuteDeleteAsync(ct);
    await Task.Delay(TimeSpan.FromMilliseconds(200), ct);
}
```

### 5. A retriable unit of work in booking-api

```csharp
public sealed class BookingService(IDbContextFactory<BookingDb> factory)
{
    public async Task<Guid> BookSlotAsync(BookSlot cmd, CancellationToken ct)
    {
        var bookingId = Guid.CreateVersion7();            // client-generated key
        await using var probe = await factory.CreateDbContextAsync(ct);
        var strategy = probe.Database.CreateExecutionStrategy();

        await strategy.ExecuteAsync(async () =>
        {
            // Fresh context per attempt: nothing from a failed attempt leaks into the next.
            await using var db = await factory.CreateDbContextAsync(ct);
            await using var tx = await db.Database.BeginTransactionAsync(ct);

            // Verify on replay: if an earlier attempt committed before its connection dropped,
            // the booking exists and the slot was decremented in that same transaction.
            if (await db.Bookings.AnyAsync(b => b.Id == bookingId, ct))
                return;

            var taken = await db.Slots
                .Where(s => s.Id == cmd.SlotId && s.Remaining > 0)
                .ExecuteUpdateAsync(set => set.SetProperty(s => s.Remaining, s => s.Remaining - 1), ct);
            if (taken == 0) throw new SlotFullException(cmd.SlotId);

            db.Bookings.Add(new Booking { Id = bookingId, SlotId = cmd.SlotId, ShipmentId = cmd.ShipmentId });
            db.Outbox.Add(OutboxMessage.For(new SlotBooked(bookingId, cmd.SlotId)));
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
        });

        return bookingId;
    }
}
```

The "verify on replay" check comes first, and the order matters. A replay only happens after the earlier attempt's transaction either rolled back or committed. If it committed, the booking row exists, and the slot was already reduced in that same transaction.

So the replay returns without changing anything. Checking after the reduction would take a second place from the slot.

This is shape only. Adapt the check to your own rules, or use `ExecuteInTransactionAsync` with `verifySucceeded`, as Learn shows. The `SlotBooked` message goes through the outbox, never straight to Service Bus from inside the delegate.

### 6. Raw SQL, safely

```csharp
// Safe: every interpolated value becomes a parameter.
var load = await db.Database.SqlQuery<DepotLoad>($"""
    SELECT d.Code, COUNT_BIG(*) AS Scans
    FROM dbo.ScanEvents AS e
    JOIN dbo.Depots AS d ON d.Id = e.DepotId
    WHERE e.At >= {since} AND d.Region = {region}
    GROUP BY d.Code
    """).ToListAsync(ct);

// Identifiers can't be parameters: map user input through an allow-list.
static readonly Dictionary<string, string> SortColumns = new(StringComparer.OrdinalIgnoreCase)
{
    ["date"] = "e.At", ["depot"] = "d.Code", ["code"] = "e.Code"
};

var column = SortColumns.GetValueOrDefault(request.Sort ?? "date") ?? "e.At";
var direction = request.Descending ? "DESC" : "ASC";
// Only trusted fragments are concatenated; values still go in as parameters.
var sql = $"SELECT e.* FROM dbo.ScanEvents AS e JOIN dbo.Depots AS d ON d.Id = e.DepotId " +
          $"WHERE e.ShipmentId = @id ORDER BY {column} {direction}";
var rows = await db.ScanEvents
    .FromSqlRaw(sql, new SqlParameter("@id", shipmentId))
    .ToListAsync(ct);
```

EF Core 10's analyser will still warn about the string joining in the second query. Turn off the warning on that line with a comment that points to the allow-list, so a reviewer sees why it is safe.

### 7. Dapper next to EF Core, on one connection

ParcelPath does not need this today. If a profile ever shows that EF building objects takes most of the time on a busy read, this is the shape:

```csharp
var conn = db.Database.GetDbConnection();                    // same pool, same Application Name
var tx = db.Database.CurrentTransaction?.GetDbTransaction();

var scans = await conn.QueryAsync<ScanView>(new CommandDefinition(
    """
    SELECT e.At, e.Code, r.Description, d.Name AS Depot
    FROM dbo.ScanEvents AS e
    JOIN dbo.Reasons AS r ON r.Id = e.ReasonId
    JOIN dbo.Depots  AS d ON d.Id = e.DepotId
    WHERE e.ShipmentId = @shipmentId AND e.RetailerId = @retailerId   -- no EF filters here
    ORDER BY e.At DESC
    """,
    new { shipmentId, retailerId },
    transaction: tx,
    cancellationToken: ct));
```

### 8. Migrations in Azure Pipelines: script for review, bundle to run

This is Manoj's template for every service with a database. Shape only: check task versions and inputs against the current Azure Pipelines docs. See [Ch 9](#net-azure-devops) for environments, approvals and the workload identity federation service connection.

```yaml
stages:
- stage: build_db
  jobs:
  - job: migrations
    pool:
      name: mdp-parcelpath-linux            # Managed DevOps Pool inside the VNet
    steps:
    - task: UseDotNet@2
      inputs:
        packageType: sdk
        version: 10.0.x
    - script: dotnet tool restore
    - script: >
        dotnet ef migrations has-pending-model-changes
        --project src/Tracking.Data --startup-project src/Tracking.Api
      displayName: Fail if the model changed without a migration
    - script: >
        dotnet ef migrations script --idempotent
        --project src/Tracking.Data --startup-project src/Tracking.Api
        --output $(Build.ArtifactStagingDirectory)/db/tracking.sql
      displayName: Idempotent script for review and archive
    - script: >
        dotnet ef migrations bundle --self-contained --target-runtime linux-x64
        --project src/Tracking.Data --startup-project src/Tracking.Api
        --output $(Build.ArtifactStagingDirectory)/db/efbundle
      displayName: Self-contained bundle
      env:
        ASPNETCORE_ENVIRONMENT: Production
    - publish: $(Build.ArtifactStagingDirectory)/db
      artifact: db

- stage: migrate_db
  dependsOn: build_db
  jobs:
  - deployment: apply
    environment: tracking-db-live           # approvals and an exclusive lock live here
    pool:
      name: mdp-parcelpath-linux
    strategy:
      runOnce:
        deploy:
          steps:
          - download: current
            artifact: db
          - task: AzureCLI@2
            displayName: Run the bundle as the migration identity
            inputs:
              azureSubscription: sc-tracking-db-migrate   # WIF connection, DDL-only identity
              scriptType: bash
              scriptLocation: inlineScript
              inlineScript: |
                chmod +x "$(Pipeline.Workspace)/db/efbundle"
                ASPNETCORE_ENVIRONMENT=Production "$(Pipeline.Workspace)/db/efbundle" \
                  --connection "Server=tcp:sql-parcelpath-trk.database.windows.net,1433;Database=tracking;Authentication=Active Directory Default;Encrypt=Strict;Application Name=efbundle-tracking"

- stage: deploy_app
  dependsOn: migrate_db
  # ... roll out the new Container Apps revision (Ch 9)
```

`Active Directory Default` uses the Azure CLI sign-in that the `AzureCLI@2` task creates through the service connection. So no password or secret appears anywhere. Some services have network rules that do not allow pipeline agents.

For those, Manoj puts the bundle in a small image and starts it as a **Container Apps job** with the migration identity attached. The pipeline waits for it to succeed before the app stage.

**Edge cases and exceptions:**

- **The agent must reach the database.** Say public access is off. Then only a Managed DevOps Pool inside the virtual network (or the Container Apps job) can connect to the private endpoint. A Microsoft-hosted agent times out at `Connect Timeout`. It looks like an authentication problem, but it is not.
- **A failed bundle leaves earlier migrations applied.** The `deploy_app` stage never runs. So the old revision keeps serving on a partly migrated schema that still works with it. Expand and contract allows exactly this. Fix it with a new migration. Do not edit the one that failed.

### 9. Pinning the upgrade risks

Each service that moves to EF Core 10 before peak has this checklist in its upgrade pull request. If any answer is "yes", the deployment waits until after peak week:

- [ ] Does the next migration alter JSON columns to `json`, or rename default constraints?
- [ ] On the staging copy, did the plan change in Query Store for any query that uses `Contains` over a large list?
- [ ] Does the service use EF Core with Dapper or ADO.NET inside a `TransactionScope` without a clear `Application Name`?
- [ ] Do any snapshot tests or interceptors read parameter names in SQL text?
- [ ] Has the burst of plan recompilation been measured on a full-size copy?

### Production checklist

- [ ] No `UseLazyLoadingProxies` in any web API. Where old code still has it, `CoreEventId.NavigationLazyLoading` is logged.
- [ ] Read endpoints project into DTOs. Contexts that mostly read default to `NoTracking`.
- [ ] `MultipleCollectionIncludeWarning` throws in Development and tests. Every query with several lists says single or split.
- [ ] Busy endpoints have query-count budget tests in CI.
- [ ] The busiest fixed-shape queries are compiled. No expression trees are built with constants.
- [ ] Changes to many rows use `ExecuteUpdate`/`ExecuteDelete` with checks in the `WHERE`, never mixed with tracked saves on the same rows.
- [ ] Entities with two writers have a `rowversion`. Conflicts return 409 or follow a written business rule.
- [ ] `UseAzureSql` (or `EnableRetryOnFailure`) is used everywhere. Every explicit transaction is inside the execution strategy, with nothing that cannot be repeated.
- [ ] Inserts that can be repeated have keys made by the client, or a check step.
- [ ] Connection strings hold no secrets, and set `Application Name`, `Encrypt=Strict` and a 30-second `Connect Timeout`.
- [ ] App identities have data roles only. A separate migration identity has DDL rights.
- [ ] Migrations ship as a bundle plus a reviewed idempotent script, run once before the rollout. No `Migrate()` at start-up.
- [ ] `EnableSensitiveDataLogging` is off except on developer machines. Raw SQL uses `FromSql`/`SqlQuery` or an allow-list.
- [ ] The EF Core 10 upgrade checklist is complete for every service that moved from .NET 8.

## War stories

In each of these stories, the code did exactly what it was told. Try to find the surprise before you read the lesson.

> **War story:** *The tracking page that asked 120 questions.* This is ParcelPath's own week one. Lazy-loading proxies, turned on years earlier for an admin screen, turned a mapping function into 120 queries in a row per lookup. At 40% of peak rate the pool ran out, and the p99 reached 6.8 seconds. One projection, compiled and split, made it three statements. In the load test at twice the peak a week later, the p99 stayed under 300 ms. **Lesson:** the number of round trips per request is a design choice. Measure it for each endpoint, set a limit in tests, and never let reading a property become I/O.

> **War story:** *The double booking after a failover.* A delivery-booking team (not ParcelPath's) turned on retries. They wrapped their transaction in the execution strategy, exactly as the docs say. Weeks later, a failover dropped a connection during `COMMIT`. In fact the commit had succeeded. The strategy ran the delegate again. The insert with a database-made key created a second booking for the same slot. Nobody noticed until a driver arrived twice. **Lesson:** retries make "we do not know the result" a normal event. Use keys made by the client, a unique constraint on the business key, or a `verifySucceeded` check. Then a replay can tell that the first try worked.

> **War story:** *The distributed transaction that appeared after an upgrade.* A service used EF Core for writes and Dapper for one report, both inside a `TransactionScope`. The connection string had no `Application Name`. After the upgrade to EF Core 10, EF added its own `Application Name`. Now EF and Dapper used two connection strings and two pools. As far as SqlClient could tell, they were two databases. The scope became a distributed transaction, which the platform did not support, and every report request failed. **Lesson:** read the low-impact breaking changes too. Set a clear `Application Name` in every connection string, and share one connection between EF and Dapper.

> **War story:** *The bulk update that undid itself.* A job ran `ExecuteUpdateAsync` to add loyalty points to every active account. Then, in the same context, it took one account (loaded earlier in the job), changed its points and called `SaveChanges`. The tracked copy still had the old value plus the change. So `SaveChanges` wrote it back and erased the bulk update for that account. Learn documents exactly this order of steps. **Lesson:** `ExecuteUpdate` and `ExecuteDelete` know nothing about the change tracker. Keep bulk writes and tracked writes to the same rows in separate units of work.

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. What's the N+1 problem in EF Core, and how do you find and fix it?**

N+1 is one query for a list plus one more for each item. It usually happens because code reads a navigation property inside a loop, and lazy loading quietly runs a query each time.

The queries run one after another, so the time grows with the data. Lazy loads are synchronous, so they also block threads. I find it by counting SQL calls per operation in Application Insights and looking for counts that grow with data. I also log `CoreEventId.NavigationLazyLoading` in a test environment.

I fix it with a projection into a DTO, which EF turns into a small fixed number of statements with joins. I remove lazy-loading proxies from APIs, and add a query-count budget test so the problem cannot come back. At ParcelPath, that took a tracking lookup from 120 queries to three.

**Q2. `Include`, split query or projection: how do you choose?**

For reads, I use a projection by default. It returns only the columns I need, and nothing is tracked. I use `Include` when I need the object graph, usually to change it.

A single query is fine for one list or a chain. Sibling lists multiply, so five lists of 50, 20, 2, 4 and 5 rows return 40,000 rows. For sibling lists on pages that only display, I use `AsSplitQuery`.

I accept the extra round trips, and no consistency between statements. Only a snapshot transaction would fix that.

Often the best answer is separate calls built for the job, like the tabs of a detail page. I leave the global splitting setting unset and make `MultipleCollectionIncludeWarning` throw in tests, so each such query is a choice made on purpose.

**Q3. You turn on `EnableRetryOnFailure` and every endpoint with `BeginTransaction` starts throwing. Why, and what's the fix?**

The retry strategy retries one operation at a time. A transaction that I start groups several operations, with my own code between them. EF cannot replay that, so it refuses with an `InvalidOperationException`.

The fix is `Database.CreateExecutionStrategy().ExecuteAsync(...)` with the whole unit (begin, reads, writes, commit) inside the delegate. I create the context inside it, so each try starts clean. Nothing that cannot be repeated goes inside, such as HTTP calls or message sends.

Then I handle failures at commit time, where the result is unknown: keys made by the client, a unique business key, or `ExecuteInTransactionAsync` with `verifySucceeded`. `UseAzureSql` turns retries on by default, so changing the provider method can cause the same error.

**Q4. Explain `DbContext` lifetime and pooling. What goes wrong?**

A context is a short-lived, single-threaded unit of work. It is scoped per request, or created from `IDbContextFactory` for background work. If a singleton holds it, one change tracker is shared by all requests and threads, which leaks data and memory.

Context pooling reuses context objects to save setup cost. It is separate from SqlClient's connection pool, which defaults to 100 connections per pool key. With pooling, `OnConfiguring` runs once per object.

So state for one request, such as a tenant ID, must be set every time a context is borrowed, through a scoped factory. If not, one tenant's filter leaks into the next request.

Pool timeouts usually mean connections are held too long (N+1, or transactions that include HTTP calls), not that the pool is too small.

**Q5. How do you get EF Core migrations to production safely?**

I build two outputs in CI from the same commit: an idempotent SQL script for review and records, and a self-contained migration bundle to run. CI also runs `migrations has-pending-model-changes` to catch model drift.

The bundle runs once, in a pipeline stage with a gate or a one-shot Container Apps job. It uses a separate migration identity with DDL rights, before the new app revision goes out. The app's identity has data rights only.

I never call `Migrate()` at start-up in a service with several copies. Even with EF 9's migration lock, replicas wait in line and fail probes. Each migration follows expand and contract, so old and new code both work during the rollout. EF 10 commits each migration separately, so a failure leaves a consistent middle state.

**Q6. When would you use Dapper instead of EF Core?**

Not as a reaction to an incident. Most EF speed problems come from query shape, and Dapper runs a bad shape just as faithfully.

I would use it for a busy read path that I have measured. I first fix the shape and compile the query. If EF building objects still takes most of the time, Dapper helps. I would also use it for hand-tuned SQL with hints, window functions or several result sets, although EF's `SqlQuery<T>` covers much of that. And for read-only reporting services owned by people who think in SQL.

If both live in one service, I share EF's connection and transaction and set a clear `Application Name`. I remember that Dapper skips EF's query filters, so tenant conditions are written and tested by hand.

**Q7. What would you check before upgrading a service from EF Core 8 to EF Core 10?**

Both EF 9's and EF 10's breaking changes. For Azure SQL in particular:

- `UseAzureSql` or compatibility level 170 makes the next migration change JSON `nvarchar(max)` columns to the `json` type.
- Simpler parameter names change the SQL text, so expect a burst of plan recompilation.
- Lists passed as parameters now become several parameters, which can change plans.
- EF adds an `Application Name` if I have not set one. That separates pools from Dapper and can turn a `TransactionScope` into a distributed transaction.
- Since EF 9, `Migrate()` throws if there are pending model changes.

I would also use the good new things. These are named query filters, complex types for JSON and `ExecuteUpdate` with a normal lambda. They are also hidden constants in logs, and the analyser for raw SQL string joining. And I would not ship the upgrade into a peak week.

## Check your understanding

1. Why did one tracking lookup make 120 queries, when nobody wrote 120 queries?

<details><summary>Answer</summary>

Lazy-loading proxies turned every read of a `virtual` navigation into its own `SELECT`. The mapping code walked the objects, so each of 40 events loaded a depot and a reason, and so on. The fix was one projection that runs as three statements.

</details>

2. Five sibling collections of sizes 50, 20, 2, 4 and 5 are loaded with `Include` in one query. How many rows come back, and what are the two better options?

<details><summary>Answer</summary>

50 x 20 x 2 x 4 x 5 = 40,000 rows for 82 entities. Use `AsSplitQuery()` (1 + 50 + 20 + 2 + 4 + 5 = 82 rows in six statements). Better still, use a summary projection with a separate, paged call for each tab.

</details>

3. A service flips its default to `NoTracking`. Which existing code breaks, and how does it fail?

<details><summary>Answer</summary>

Code that loads an entity, changes it and calls `SaveChanges`. No error is thrown: `SaveChanges` finds nothing tracked and saves nothing. Add `AsTracking()` to those queries before you change the default.

</details>

4. You turn on `UseAzureSql` and every endpoint with `BeginTransactionAsync` starts throwing. Why, and what is the fix?

<details><summary>Answer</summary>

The retry strategy can replay one operation but not a transaction you defined, so it refuses. Wrap the whole unit in `CreateExecutionStrategy().ExecuteAsync`. Create the context inside the delegate, keep work that cannot be repeated outside, and check on replay.

</details>

5. Does `ExecuteUpdateAsync` check the `rowversion` for you?

<details><summary>Answer</summary>

No. It skips the change tracker and concurrency tokens. Put the check (or a business rule such as `StatusAt < @at`) in the `Where`. Treat zero rows affected as a conflict or as nothing to do.

</details>

6. Which would you choose to apply migrations at peak scale: `Migrate()` at start-up, `database update`, a bundle or an idempotent script?

<details><summary>Answer</summary>

A bundle, run once by a migration identity before the rollout, with the idempotent script from the same commit attached for review. `Migrate()` at start-up makes every replica wait on the lock and needs DDL rights in the app. `database update` is for developers' laptops.

</details>

## Key takeaways

1. **Round trips and rows decide data speed.** Count both for each endpoint, and set limits in tests.
2. **Never lazy-load in a web API.** Project into DTOs. ParcelPath went from 120 queries per lookup to three.
3. **Multiply the sizes before you `Include` sibling lists**: 50 × 20 × 2 × 4 × 5 is 40,000 rows. Split them, or make separate calls.
4. **Track only what you will save.** Use `NoTracking` by default for read services.
5. **A `DbContext` is one unit of work.** Pool contexts for speed. Set per-request state each time you borrow one. Do not confuse the context pool with SqlClient's connection pool.
6. **First fix the shape of your busiest queries, then compile them.** Use compiled models only for very large models without global filters.
7. **`ExecuteUpdate` and `ExecuteDelete` are fast, but they see nothing**: no tracker, no tokens, no automatic transaction. Put the check in the `WHERE`.
8. **`rowversion` detects lost updates. Business rules decide who wins.**
9. **Retries need work that can be repeated**: wrap your own transactions in the execution strategy, and make commit failures checkable.
10. **Ship migrations as a bundle plus a reviewed script.** Run them once with a separate identity, never at start-up.
11. **EF Core 10 is the LTS version to build on.** Read its breaking changes before you upgrade from .NET 8, especially `json`, parameter names and `Application Name`.
12. **Dapper is a small, precise tool, not a rescue plan.**

## Next steps

- [Ch 5 · HttpClient, resilience and caching](#net-http-resilience)
- [Ch 10 · Testing and quality gates for .NET services](#net-testing)

## Sources

- Microsoft Learn: [What's new in EF Core 10](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/whatsnew) and [Breaking changes in EF Core 10](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/breaking-changes)
- Microsoft Learn: [What's new in EF Core 11](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-11.0/whatsnew) and [Breaking changes in EF Core 11](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-11.0/breaking-changes)
- Microsoft Learn: [Advanced performance topics](https://learn.microsoft.com/en-us/ef/core/performance/advanced-performance-topics) (context pooling, compiled queries, query caching, compiled models)
- Microsoft Learn: [Efficient querying](https://learn.microsoft.com/en-us/ef/core/performance/efficient-querying) and [Single vs. split queries](https://learn.microsoft.com/en-us/ef/core/querying/single-split-queries)
- Microsoft Learn: [Tracking vs. no-tracking queries](https://learn.microsoft.com/en-us/ef/core/querying/tracking) and [Loading related data](https://learn.microsoft.com/en-us/ef/core/querying/related-data/)
- Microsoft Learn: [ExecuteUpdate and ExecuteDelete](https://learn.microsoft.com/en-us/ef/core/saving/execute-insert-update-delete) and [Handling concurrency conflicts](https://learn.microsoft.com/en-us/ef/core/saving/concurrency)
- Microsoft Learn: [SQL queries](https://learn.microsoft.com/en-us/ef/core/querying/sql-queries)
- Microsoft Learn: [Connection resiliency](https://learn.microsoft.com/en-us/ef/core/miscellaneous/connection-resiliency) and the [EnableRetryOnFailure API reference](https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.infrastructure.sqlserverdbcontextoptionsbuilder.enableretryonfailure?view=efcore-10.0)
- Microsoft Learn: [SQL Server database provider](https://learn.microsoft.com/en-us/ef/core/providers/sql-server/) (UseAzureSql, compatibility level, connection resiliency)
- Microsoft Learn: [NativeAOT support and precompiled queries (experimental)](https://learn.microsoft.com/en-us/ef/core/performance/nativeaot-and-precompiled-queries)
- Microsoft Learn: [Applying migrations](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying) (bundles, scripts, migration locking, containers and deployment jobs)
- Microsoft Learn: [Connection strings for Microsoft.Data.SqlClient](https://learn.microsoft.com/en-us/sql/connect/ado-net/connection-string-syntax) and [SQL Server connection pooling](https://learn.microsoft.com/en-us/sql/connect/ado-net/sql-server-connection-pooling)
- Microsoft Learn: [Troubleshoot transient connection errors in Azure SQL Database](https://learn.microsoft.com/en-us/azure/azure-sql/database/troubleshoot-common-connectivity-issues)
- Microsoft: [.NET and .NET Core support policy](https://dotnet.microsoft.com/en-us/platform/support/policy/dotnet-core)
- NuGet: [Microsoft.EntityFrameworkCore](https://www.nuget.org/packages/Microsoft.EntityFrameworkCore/), [Microsoft.Data.SqlClient](https://www.nuget.org/packages/Microsoft.Data.SqlClient/) and [Dapper](https://www.nuget.org/packages/Dapper/) version histories
- Dapper: [project repository and documentation](https://github.com/DapperLib/Dapper)
- Microsoft Learn: [Event counters in SqlClient](https://learn.microsoft.com/en-us/sql/connect/ado-net/event-counters)
