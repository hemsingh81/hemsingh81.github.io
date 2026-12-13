---
title: Ch 4 · EF Core 10 data access and performance
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath's tracking page went from 120 SQL round trips per lookup and a 40,000-row cartesian explosion to three statements from one compiled, projected query, covering DbContext lifetime and pooling, tracking vs no-tracking, projections, Include vs split queries, compiled queries and compiled models, ExecuteUpdate and ExecuteDelete, safe raw SQL, rowversion concurrency tokens, execution strategies and why user transactions conflict with them, connection resiliency and Entra authentication against Azure SQL, migration bundles and scripts in Azure Pipelines, what EF Core 10 changed, and when to drop to Dapper.
---

## In short

**EF Core** is an object-relational mapper (ORM): you write LINQ against C# classes, and it writes the SQL, runs it, and turns rows back into objects. It's productive and, used well, fast. Used carelessly, it hides the two things that decide database performance: **how many round trips** a request makes and **how many rows** each one returns.

This chapter is about keeping both small. The pieces, in the order you meet them:

1. **The `DbContext`** is a unit of work: one per request, never shared between threads. **Context pooling** (`AddDbContextPool`) reuses context objects; **connection pooling** in SqlClient reuses database connections. They are different pools.
2. **The change tracker** keeps a snapshot of every entity a tracking query returns, so `SaveChanges` can work out what changed. Read-only endpoints don't need it: use **`AsNoTracking`**, or better, a **projection** into a DTO.
3. **Loading related data** has four styles: **lazy** (a hidden query when you touch a navigation property), **eager** (`Include`), **explicit** (`Entry(...).Collection(...).LoadAsync()`) and **projection** (`Select` the shape you need). Lazy loading is how one tracking lookup became **120 queries**.
4. **`Include` over sibling collections** produces one SQL statement whose row count is the *product* of the collection sizes: a **cartesian explosion**. **Split queries** (`AsSplitQuery`) send one statement per collection instead, trading consistency and round trips for row count.
5. **Compiled queries** (`EF.CompileAsyncQuery`) skip the query-cache lookup on hot paths; **compiled models** (`dotnet ef dbcontext optimize`) cut start-up time for very large models.
6. **`ExecuteUpdate` and `ExecuteDelete`** run set-based SQL without loading entities, and without the change tracker, concurrency checks or an implicit transaction.
7. **Raw SQL** is safe through `FromSql`, `SqlQuery` and `ExecuteSql`, which turn interpolated values into parameters. Concatenation into `FromSqlRaw` is injection; EF Core 10 adds an analyser that warns about it.
8. **Concurrency tokens** (`rowversion` on SQL Server) make a lost update throw `DbUpdateConcurrencyException` instead of silently winning.
9. **Execution strategies** retry transient Azure SQL errors. They retry *one operation at a time*, so a user-started transaction must be wrapped in `CreateExecutionStrategy().ExecuteAsync`. `UseAzureSql` turns retries on for you.
10. **Migrations** ship as a **bundle** (automated) or an **idempotent SQL script** (reviewed), run once by a deployment identity, never by every replica at start-up.

Key facts to anchor on:

- **EF Core 10** shipped in November 2025 as an **LTS** release, supported until November 2028. It **requires .NET 10** and won't run on earlier .NET or .NET Framework. **EF Core 11** shipped with .NET 11 (an STS release, generally available on 10 November 2026) and requires .NET 11.
- `EnableRetryOnFailure()` defaults to **6 retries** and a **30-second** maximum delay, and makes EF **buffer** result sets.
- `AddDbContextPool` keeps up to **1,024** contexts by default. SqlClient's `Max Pool Size` defaults to **100** per pool, per process.
- ParcelPath's result after this chapter: **3 SQL statements per tracking lookup** (on a cache miss), down from 120, and the retailer detail call down from **40,000 rows to 82**.

> 🔗 **Deep dive:** the Solution Architect encyclopedia has twenty-odd scenario answers on exactly this ground. Start with [Q451. Lazy-loading proxies turn a statement into 900 queries](#sa-m10/h-q451-lazy-loading-proxies-turn-a-statement-into-900-queries) and [Q452. Five Includes and a cartesian explosion](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion), and use this chapter as the map that ties them together.

## The tracking page that asked 120 questions

### Tuesday 1 December: the data layer nobody owned

You join ParcelPath on Tuesday 1 December 2026, two weeks before peak week starts on Tuesday 15 December. **Shirish Kamble**, the CTO, gives you the [story page](#net-story) version of the brief: 40 services, 9 million tracking lookups an hour at the top of peak (illustrative), and a tracking API that has to answer at a p99 of **300 ms**.

**Sumedha Bhosle** owns the tracking API and its performance. On your first afternoon she walks you through `tracking-api`, whose retailer-facing endpoints **Devika Menon**'s retailer integrations team builds on for about 1,200 retailers, and the services around it: `scan-ingest-worker`, which turns depot and van scans into status changes, `booking-api` and `retailer-config-api`. All of them pull their data access from the shared library `ParcelPath.Common`, which holds one `DbContext` registration and about 30 entity types: shipments, parcels, scan events, depots, reason codes, retailers, delivery attempts, notifications and documents.

Three things in that project catch your eye:

- **`UseLazyLoadingProxies()`** is switched on in the shared registration. A contractor added it two years ago so an internal admin screen could "just walk the object graph". Every navigation property in the model is `virtual`, so every service that uses the shared registration has lazy loading, whether it wants it or not.
- **Every query is a tracking query.** Nobody had thought about it, because tracking is EF Core's default.
- **`Database.Migrate()` runs at start-up** in four services, under an identity that is `db_owner` on the tracking database.

None of these is wrong on a whiteboard. Together, at peak, they are a queue of round trips waiting to happen.

### Wednesday 2 December, 11:30: one request, 120 round trips

Tuesday belonged to the thread-pool stall ([Ch 2](#net-async-memory)), and Wednesday morning to a lifetime bug in `retailer-config-api` ([Ch 3](#net-aspnetcore)). At 11:30 on Wednesday, with lunchtime traffic building, Sumedha opens one slow `GET /track/{trackingNumber}` in Application Insights and expands the dependency list. It scrolls. She counts **120 SQL dependency calls** for one lookup of a typical parcel, every one of them sequential. "That's not a request," she says. "That's a conversation."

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
    09.00 : Shirish's list and the data-access plan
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

Nobody wrote 120 queries. A developer on the tracking team had built a new "delivery timeline" response for Devika's retailers the month before. The mapping code walked the object graph to build the JSON, and each property read on a `virtual` navigation became a hidden `SELECT`. In tests, with a local database and one user, it took 40 ms. The code review saw a clean mapping function. The system allowed it, and nothing measured it.

Two details make it worse than "many small queries":

- **Lazy loading is synchronous I/O.** There's no way to read a property asynchronously, so every one of the 120 waits blocks a thread-pool thread. That's the same starvation recipe as Tuesday's stall, the subject of [Ch 2](#net-async-memory) and of [Q401. Sync-over-async starves the checkout thread pool](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool).
- **Each round trip borrows a pooled connection.** At lunchtime volumes the pool copes. At peak it won't.

### 14:10: what 120 queries do at peak

You want evidence, not a hunch. **Tushar Jadhav**, the platform lead, points a load generator at a production-sized copy of the tracking estate and replays tracking lookups at **40% of peak rate**: about **1,000 lookups a second** (9 million an hour is 2,500 a second).

By 14:22 the p99 is past 2 seconds. The Azure SQL Database behind it shows CPU at 92% and worker threads climbing, yet each individual query is tiny. By 14:30 the API logs fill with SqlClient's pool timeout:

```text
Timeout expired. The timeout period elapsed prior
to obtaining a connection from the pool.
```

At 15:40 Tushar stops the replay with the p99 at **6.8 seconds** (all numbers in this story are illustrative). The arithmetic explains it:

```text
Load:   1,000 lookups/s x 120 queries
      = 120,000 SQL calls/s at 40% of peak
Hold:   120 queries x ~4 ms = ~0.48 s per lookup
Pool:   1,000/s x 0.48 s = ~480 connections in use
Limit:  4 replicas x Max Pool Size 100 = 400
Result: queueing, pool timeouts, p99 6.8 s
```

### 15:20: the endpoint that returned 40,000 rows

While Sumedha watches the replay, Devika forwards a complaint from two large retailers: their customer-service tools, which call `tracking-api`'s retailer shipment-detail endpoint about 30 times a second, are timing out. The screen they render has about 30 lines on it. The endpoint looks innocent:

```csharp
var shipment = await db.Shipments
    .Include(s => s.Events)
    .Include(s => s.Notifications)
    .Include(s => s.Parcels).ThenInclude(p => p.Label)
    .Include(s => s.DeliveryAttempts)
    .Include(s => s.Documents)
    .SingleAsync(s => s.Id == id, ct);
```

Five collections at the same level, loaded in one SQL statement. Relational databases return them as a cross product:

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

Azure SQL spends its time sorting and sending, and its wait statistics fill with `ASYNC_NETWORK_IO`: the server is waiting for the client to read rows it should never have been asked for. EF Core had even logged a warning (a query loading multiple collections without a configured splitting behaviour), but at the default level nobody was watching for it.

### Friday 4 December: the data-access plan

At 09:00 on Friday, **Shirish Kamble** walks through his list of the week's incidents ([the story page](#net-story) has all of them). The data-access review is blameless and short. You write the findings on one page:

1. **Lazy loading turned property reads into queries.** 120 serial round trips per lookup, each holding a thread and a connection.
2. **Sibling `Include`s turned 82 rows into 40,000.**
3. **Every read was tracked**, so EF snapshotted thousands of entities per second that nobody would ever save.
4. **Status updates loaded whole entities** to change two columns, and a late depot scan could overwrite a "Delivered" status (a lost update; more below).
5. **Retries were off** in the tracking services, and the one service that had them, `booking-api`, would throw on its explicit transactions the moment they were turned on.
6. **Migrations ran at start-up** as `db_owner`, in four services, during scale-out.

And one plan, with an owner for each line:

| # | Fix | Owner | By |
|---|---|---|---|
| 1 | Remove lazy-loading proxies from the shared registration in `ParcelPath.Common`; rewrite the tracking read as one compiled projection that runs as three statements | Sumedha | Mon 7 Dec |
| 2 | Retailer detail: projection for the summary, separate calls for tabs; split query where a graph is really needed | Devika's team | Tue 8 Dec |
| 3 | No-tracking by default in read services; query-count budget tests in CI | Yatin Shirodkar | Tue 8 Dec |
| 4 | `scan-ingest-worker` status updates via `ExecuteUpdate` with a forward-only time guard and a `rowversion` | Sumedha | Thu 10 Dec |
| 5 | `UseAzureSql` everywhere; every explicit transaction wrapped in the execution strategy | Sumedha and you | Thu 10 Dec |
| 6 | Migrations out of start-up: bundle plus reviewed script in Azure Pipelines, separate identity | Tushar | Fri 11 Dec |

### Why "rewrite it in Dapper" was the wrong first move

Shirish asks the question every CTO asks after an ORM incident: "Should we rip out EF and use Dapper before peak?"

You say no, for three reasons. First, the problem was **query shape**, not ORM overhead: Dapper would have run the same 120 queries if the code asked for them one at a time (that exact failure is [Q469. Dapper rewrite that ignored round trips](#sa-m10/h-q469-dapper-rewrite-that-ignored-round-trips)). Second, rewriting 40 services' data access two weeks before peak trades a known, fixable problem for an unknown set of new bugs. Third, EF Core 10 can answer this page with three well-shaped SQL statements, and you'll measure whether their EF overhead matters before reaching for anything else. It didn't: the rest of this chapter explains why, and the Dapper section at the end of the mechanics shows where Dapper does earn its place.

Fixes 1 to 3 are live by Tuesday 8 December. In the twice-peak load test on Wednesday 9 December, tracking lookups make **three** SQL calls on a cache miss instead of 120, the tracking p99 stays under the 300 ms target, database CPU sits at about a third of what the replay saw, and the retailer detail call returns **82 rows in two statements** instead of 40,000 rows in one. At normal lunchtime load the p99 settles at about **120 ms**.

## How it works under the hood

### What a DbContext is, and why it lives for one request

**In plain English:** a `DbContext` is a short-lived workspace for one piece of work: it fetches rows, remembers what they looked like, and saves only what you changed.

**The everyday analogy:** think of a `DbContext` as a clerk with a notepad. You ask the clerk for records; the clerk fetches them, writes down what they looked like (the **snapshot**), hands you copies, and when you say "save", compares your copies with the notepad and files only the differences. One clerk per customer, one customer at a time. Where the analogy breaks: a real clerk tears off the page when you leave; a `DbContext` that lives too long never forgets, so its notepad, and its memory use, keeps growing.

That's why a `DbContext` is:

- **Short-lived.** One per HTTP request or unit of work. `AddDbContext` registers it as **scoped** for exactly this reason.
- **Not thread-safe.** Two concurrent operations on one context are a bug. EF detects many such cases and throws.
- **Cheap to create**, but not free: each one sets up internal services. That cost is what **context pooling** removes.

The commonest lifetime bug is capturing a scoped context in a singleton (a cache, a background service, a static), so one clerk serves every customer and their notepad grows for ever. That's the crisis of [Ch 3](#net-aspnetcore), and the scenario answer is [Q463. Singleton rules cache captures a DbContext](#sa-m10/h-q463-singleton-rules-cache-captures-a-dbcontext). For background work, inject `IDbContextFactory<T>` and create a context per unit of work.

> **Boundary check:** "one per request" is a default, not a law. A worker that handles 10,000 Service Bus messages should create a context per message or per small batch, not one for the whole run, and a long-lived scope (a Blazor Server circuit, say) needs `IDbContextFactory<T>` for the same reason.

**Edge cases and exceptions:**

- **`Task.WhenAll` over two queries on one context** throws "a second operation was started on this context". Run them one after the other, or give each its own context from the factory, accepting that each takes a connection.
- **A context that has thrown can be left in a confusing state.** After a failed `SaveChanges`, either fix the entries and retry deliberately or discard the context; don't carry on as if nothing happened.

### DbContext pooling vs connection pooling

**In plain English:** EF can reuse context *objects* to save allocations, and SqlClient reuses database *connections* to save logins. They are separate, and fixing one never fixes the other.

**The everyday analogy:** a hotel's concierge desk and its taxi rank. Renting a concierge (a pooled context) is quick, but it doesn't get you a taxi; the concierge queues at the rank (the connection pool) only when you need to go somewhere, and on Wednesday the rank was empty.

There are two pools in play, and people mix them up constantly.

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

- **Context pooling** (`AddDbContextPool<T>` or `AddPooledDbContextFactory<T>`) keeps disposed `DbContext` objects, resets their state, and hands them out again. `poolSize` defaults to **1,024**; beyond that EF just creates contexts on demand. In Learn's single-threaded benchmark, pooling roughly halves the time and cuts allocations by about 90% for a one-row query; benchmark your own workload before you quote that.
- **Connection pooling** is SqlClient's, and it's on by default. EF opens a connection just before each operation and closes it straight after, returning it to the pool, unless you hold it open with a transaction or `OpenConnectionAsync`. The pool key is the **exact connection string text plus the identity**, and `Max Pool Size` defaults to **100**.

Pooled contexts carry one trap: the same instance serves many requests, so **`OnConfiguring` runs only once**, and anything per-request (a retailer ID used by a query filter) must be set each time it's rented. Learn's pattern is a scoped factory that rents from the pooled factory and sets the state; the code is in section 1 of the implementation. Getting this wrong leaks one tenant's data to the next request: [Q464. Pooled DbContext keeps the previous tenant](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant). EF resets its own state, but not ADO.NET state you changed yourself, such as a connection you opened manually.

> **Watch out!** A bigger `Max Pool Size` is rarely the fix for pool timeouts. In Wednesday's replay, the pool ran dry because each lookup held connections for 120 round trips. Shorten the hold time first; then size the pool. Remember the server side too: connections can reach `Max Pool Size` × pools per process × instances, and every one counts against your Azure SQL tier's session and worker limits. Per-tenant connection strings fragment the pool further ([Q461](#sa-m10/h-q461-per-tenant-connection-strings-fragment-the-pool)).

#### Worked example: the same peak, after the fix

Wednesday's replay held about 480 connections because each lookup kept one busy for 120 round trips. At full peak after the fix, say 2,500 lookups a second with a 20% cache miss rate (illustrative), 500 lookups a second reach SQL. Each makes 3 round trips of about 4 ms, so holds a connection for about 12 ms. Little's law: 500 x 0.012 s = **about 6 connections in use** across all replicas, against a limit of 400. Nothing about the pool changed; the hold time did.

> **Boundary check:** context pooling saves .NET allocations, not database work. If the database is the bottleneck, pooling contexts changes nothing you can measure.

**Edge cases and exceptions:**

- **Server-side limits bite before client-side ones.** 30 replicas x `Max Pool Size` 100 is 3,000 possible sessions, which can exceed your Azure SQL tier's session or worker limit (check the current limits for your tier). Size `Max Pool Size` down rather than up.
- **Different connection strings are different pools.** One extra space or a different `Application Name` splits the pool; build connection strings in one place.

### The change tracker: tracking vs no-tracking

**In plain English:** the change tracker remembers every entity a query returned so `SaveChanges` can work out what you changed. If you're only reading, that memory is wasted.

**The everyday analogy:** a library photocopying every page before handing you a book, in case you scribble in it, when all you wanted was to read the opening chapter.

A **tracking query** gives each entity to the change tracker, which keeps an **identity map** (one object per primary key per context) and a **snapshot** of original values. That's what lets `SaveChanges` generate an `UPDATE` with only the changed columns.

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

For a read-only endpoint all of that is wasted work: memory for snapshots, CPU for identity resolution, and a context that grows if it lives too long. Your options, from cheapest to most featureful:

| Style | What you get | Use for |
|---|---|---|
| Projection with `Select` into a DTO | Only the columns you asked for; nothing tracked | Almost every API read |
| `AsNoTracking()` | Whole entities, no snapshots, a new object per row (duplicates are separate objects) | Read-only entity graphs |
| `AsNoTrackingWithIdentityResolution()` | No snapshots, but one object per key within the query | Read-only graphs with shared references |
| Tracking (the default) | Snapshots, identity map, fix-up | Read-modify-write in one unit of work |

You can flip the default for a whole context with `UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking)` and opt back in with `AsTracking()` where you write. ParcelPath does this in `tracking-api`, which is almost entirely reads. The scenario at scale is [Q454. Fifty thousand tracked entities to build DTOs](#sa-m10/h-q454-fifty-thousand-tracked-entities-to-build-dtos).

> **Boundary check:** no-tracking makes reads cheaper; it doesn't make them correct for writing. An entity loaded without tracking and then modified is invisible to `SaveChanges`, unless you attach it, and attaching marks either everything or nothing as changed.

**Edge cases and exceptions:**

- **Flipping the default silently breaks old writes.** After `UseQueryTrackingBehavior(NoTracking)`, code that loads, edits and calls `SaveChanges` saves nothing and returns 0. Search for `SaveChanges` in read services and add `AsTracking()` where it's needed, before you flip the switch.
- **No-tracking duplicates shared objects.** Forty scans at the same depot become forty `Depot` objects. Projections avoid it; `AsNoTrackingWithIdentityResolution()` fixes it when you need entities.

### Loading related data: lazy, eager, explicit and projection

**In plain English:** related data (a shipment's scans, a scan's depot) has to be fetched somehow. You can fetch it when first touched, all at once, on demand, or as part of a tailored answer.

**The everyday analogy:** lazy loading is a waiter who goes back to the kitchen for each thing you ask for: the salt, then the bread, then the water, then the salt for the next diner. Eager loading is a full tray. A projection is ordering exactly the plate you'll eat.

| Style | How | Round trips | When |
|---|---|---|---|
| **Lazy** | `UseLazyLoadingProxies()` plus `virtual` navigations; touching a navigation runs a query | One per navigation per entity: **N+1** | Almost never in a web API |
| **Eager** | `Include` and `ThenInclude` | One (single query) or one per collection (split query) | You need the entity graph, e.g. to modify it |
| **Explicit** | `db.Entry(s).Collection(x => x.Events).LoadAsync()` | One per call, under your control | Conditional loading in a unit of work |
| **Projection** | `Select(s => new Dto(...))` across navigations | One, with joins EF writes | API responses |

> **Aha!** Lazy loading doesn't remove queries; it moves the decision about when to run them from the query to whoever reads a property. A serialiser that walks your entities is "whoever" ([Q455. Entities on the wire and a serialiser that queries](#sa-m10/h-q455-entities-on-the-wire-and-a-serialiser-that-queries)). Never return entities from an API; return DTOs built by a projection.

To find N+1s already in the code, log `CoreEventId.NavigationLazyLoading` at Debug in a test environment (it fires on every lazy load, with the entity and navigation), and count SQL dependencies per operation in Application Insights (the KQL is in the templates section). To stop new ones, remove the proxies package from services that don't need it, and give hot endpoints a **query-count budget test**.

> **Mini-challenge:** with lazy-loading proxies still on, an old admin endpoint returns `Ok(shipment)`, the entity itself, and System.Text.Json serialises it. Name two things that go wrong.
>
> <details><summary>Answer</summary>
>
> First, the serialiser reads every navigation, and each read is a synchronous lazy query: an N+1 driven by the JSON writer. Second, `Shipment.Events[i].Shipment` points back to the shipment, so the serialiser meets a cycle and throws, unless someone has turned on reference handling, in which case the response balloons instead. Both disappear with a projection into a DTO.
>
> </details>

> **Boundary check:** explicit loading puts you in control of *when*, not *how many*. `LoadAsync` inside a loop over 40 scans is still 40 round trips; it's just honest about it.

### Projections: ask for the shape you need

**In plain English:** a projection asks the database for exactly the fields the response needs, in the shape it needs them, and nothing else.

**The everyday analogy:** ordering three dishes à la carte instead of buying the whole buffet to eat three dishes from it.

A projection tells EF the exact shape of the answer, so it can write a small, fixed number of statements with exactly those columns. Reference navigations (`e.Depot.Name`) become joins; one collection (`s.Events.Select(...)`) becomes a join ordered by key; computed values become SQL expressions.

The tracking rewrite, in miniature:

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

Three statements: the shipment with its retailer, the newest 50 scans joined to depot and reason, and the parcels joined to label and service. The scans and parcels are sibling collections, so a single query would return 50 × 3 = 150 rows for 53 real ones; split, it returns 1 + 50 + 3. That's still a small multiplication, and some teams would accept it to save two round trips: measure both on your own latency. A projection containing only DTOs is never tracked, so the change tracker has nothing to do. Call `ToQueryString()` on the query in a test to read the SQL before it ships.

> **Boundary check:** projections are for reading. A DTO isn't tracked, so you can't edit it and call `SaveChanges`; writes go through entities, `ExecuteUpdate` or both.

**Edge cases and exceptions:**

- **A C# method in the final `Select` runs in .NET** after the columns arrive, which is fine. The same method in a `Where` or `OrderBy` can't be translated, and EF throws rather than quietly filtering in memory.
- **Collections inside a projection need `.ToList()`** (or an array), and each one is a join or, with `AsSplitQuery`, its own statement. Count them like `Include`s.

### Include and the cartesian explosion

**In plain English:** loading several lists that hang off one parent in a single SQL statement makes the database return every combination of them, not each list once.

**The everyday analogy:** a wedding caterer asked for the menu choices of one table who sends back every combination of starter, main and dessert, instead of three short lists.

`Include` is for when you want the **entity graph**, usually to modify it. By default EF loads it in a **single query** with `LEFT JOIN`s. That's fine for one collection, or for a chain (`Parcels` then `ThenInclude(p => p.Items)`), because each row of the result is one leaf. It's a disaster for **sibling** collections, because the database must return every combination.

```text
Rows for one parent, single query:
  one collection        n1
  a chain of them       n_leaf  (one row per leaf)
  sibling collections   n1 x n2 x ... x nk
Rows with split queries:
  1 + n1 + n2 + ... + nk
```

A second, milder cost is **data duplication**: every child row repeats the parent's columns. If the parent has a large column (a document, a JSON blob), project it out.

EF logs `RelationalEventId.MultipleCollectionIncludeWarning` when a query loads several collections and you haven't said whether to split. Learn says the warning fires only when you haven't configured splitting globally, so ParcelPath leaves the global setting alone and makes that warning **throw** in Development and in tests. Every multi-collection query must then say `AsSplitQuery()` or `AsSingleQuery()` on purpose.

> **Mini-challenge:** a shipment has 3 parcels with 4 items each, loaded with `Include(s => s.Parcels).ThenInclude(p => p.Items)`, plus `Include(s => s.Events)` with 40 events. How many rows does a single query return, and how many with `AsSplitQuery()`?
>
> <details><summary>Answer</summary>
>
> The chain contributes one row per leaf: 12 item rows. `Events` is a sibling of `Parcels`, so the single query returns 12 x 40 = **480 rows** for 56 real entities. Split, it's 1 + 3 + 12 + 40 = **56 rows** in four statements.
>
> </details>

> **Boundary check:** a single query is the right choice for one collection or a chain, and it gives you one consistent read. The explosion is specifically about **siblings**.

### Split queries and their consistency trade

**In plain English:** a split query fetches each list in its own statement, which keeps rows small but means the lists are read at slightly different moments.

**The everyday analogy:** photographing a moving queue in three shots. Each shot is sharp, but someone who stepped forward between shots appears twice or not at all.

`AsSplitQuery()` sends one `SELECT` for the parents and one more per included collection, each joined back to the parents. For the retailer detail call that's six statements and 82 rows instead of one statement and 40,000 rows. You can make split the default with `UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery)` and opt back with `AsSingleQuery()`.

Learn is explicit about the costs:

- **No consistency across statements.** Most databases guarantee a consistent result for one query, but "no such guarantees exist for multiple queries". A write that commits between the parents and the children can pair a header from one moment with lines from another. Read committed snapshot (on by default in Azure SQL Database) is per statement, so it doesn't help; a snapshot or serializable transaction does, at a cost ([Q453. Split queries tear order totals during an on-sale](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale)).
- **More round trips**, which hurt most where latency is high, as it is to a cloud database.
- **Buffering.** Without MARS, earlier results must be read fully into memory before the next statement runs.
- **Reference joins are repeated** in each split statement (EF Core 11 prunes these).
- **Ordering with `Skip`/`Take`.** Before EF Core 10, a non-unique ordering could make the split statements disagree about which parents they were loading. EF Core 10 makes the ordering consistent; on older versions, always order by something unique.

EF Core 11 goes further: a split query that detects rows modified between its statements now throws `DbQueryConcurrencyException` instead of silently returning empty collections. ParcelPath is on EF Core 10, so the retailer team treats split queries as "fine for display, never for a decision".

#### Worked example: what splitting bought the retailer detail call

Single query: one round trip, 40,000 rows, about 16 MB on the wire. Split: six round trips of about 4 ms each (illustrative), roughly 24 ms of latency, and 82 rows. Twenty extra milliseconds to avoid sending 16 MB is an easy trade. Reverse the numbers, three small collections over a 40 ms cross-region link, and the single query might win: always do the multiplication for both.

**Edge cases and exceptions:**

- **A parent deleted between statements** leaves its children unmatched, so they simply don't appear; on EF Core 10 you get an entity with empty collections and no error. Don't make decisions from it.
- **Split queries inside a snapshot transaction** are consistent, but the transaction holds one connection across every statement and keeps old row versions alive until it ends. Use it for the few reads that need it, not as a default.

> **Interview tip:** when asked "single or split?", don't pick one. Say: projection first; if I truly need the graph, single query for one collection or a chain, split query for sibling collections on display paths, and separate, purpose-built calls when the collections have different lifetimes, filters or page sizes, such as the tabs of a detail page.

### Query compilation, the query cache and compiled queries

**In plain English:** turning LINQ into SQL is expensive, so EF does it once per query *shape* and reuses the result; a compiled query goes one step further and skips even the lookup.

**The everyday analogy:** a translator with a phrasebook. The first time a sentence pattern comes up, they work it out and write it down; after that, they just swap in the names. A compiled query is a sentence they've learned by heart.

Every LINQ query is an **expression tree**. Before EF can run it, it must translate the tree to SQL and build a **shaper** that turns rows into objects. That's expensive, so EF caches the result by tree **shape**: the same query with different parameter values hits the cache.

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

Two consequences:

- **Constants defeat the cache.** A closure variable (`p.Title == title`) becomes a parameter. A literal, or an expression tree built with `Expression.Constant`, makes a new shape every time, so EF recompiles and SQL Server caches another plan. Learn's benchmark shows the constant version taking about twice as long and allocating twice as much, before counting the damage to everyone else's cache entries ([Q457. Literal constants defeat the query cache](#sa-m10/h-q457-literal-constants-defeat-the-query-cache)). EF's metrics report a **query cache hit rate** that should reach 100% soon after start-up; a stable value below that means something is generating new shapes.
- **Compiled queries skip even the cache lookup.** `EF.CompileAsyncQuery` turns a query into a thread-safe delegate you store in a `static readonly` field. Learn's benchmark shows a modest gain (about 564 µs vs 672 µs for one row), bigger for complex trees. Limits: one EF model per delegate, and parameters must be simple scalars, not member accesses on objects.

**Edge cases and exceptions:**

- **A compiled query is tied to its context type and model.** Store it in a `static readonly` field next to the context; a compiled query built for `TrackingDb` can't run against `BookingDb`.
- **Dynamic shapes can't be compiled.** The optional-filter search above produces different trees per request, so it stays an ordinary query and relies on the cache.

For ParcelPath the compiled query was a nice-to-have. The 120-to-1 change was worth roughly a hundred times more than compilation. Compile the handful of hottest queries after fixing their shape, not instead ([Q456. Compiled queries for six hot search queries](#sa-m10/h-q456-compiled-queries-for-six-hot-search-queries)).

> **Watch out!** **Precompiled queries and Native AOT support in EF Core are still marked highly experimental** on Learn and "not yet suited for production use". Don't plan a Native AOT data service on them; [Ch 7](#net-hosting-aot) covers where AOT does fit.

#### Worked example: optional filters and the cache

A retailer search screen has five optional filters, and the code adds a `Where` for each one the user fills in. That's up to 2 x 2 x 2 x 2 x 2 = **32 query shapes**, each compiled once and then cached: fine. Put the user's search *text* into the tree as a constant, and every search is a new shape, compiled and planned from scratch. Bounded variety is cheap; unbounded variety eats the cache and SQL Server's plan cache together.

> **Boundary check:** compiled queries make a good query slightly faster. They do nothing for a bad one: a compiled N+1 is still 120 round trips.

### Compiled models and start-up

**In plain English:** EF has to work out your whole data model before the first query; for very large models, you can do that work at build time instead of on every new replica.

**The everyday analogy:** printing the seating plan before the wedding, rather than working it out at the door as each guest arrives.

The first operation on a context type builds the **model**: every entity, property, key, relationship and convention. For 30 entities that's milliseconds. For hundreds to thousands of entity types it can take seconds on every new replica, which hurts exactly when you scale out at peak ([Q458. Fourteen-second model build on every new replica](#sa-m10/h-q458-fourteen-second-model-build-on-every-new-replica)).

`dotnet ef dbcontext optimize` generates a **compiled model** as C# source. Since EF Core 9 it's discovered automatically when it sits in the context's assembly. Learn lists the limits:

- **Global query filters aren't supported.** That rules it out for ParcelPath's `retailer-config-api`, which uses named filters for retailer isolation and soft delete.
- Value converters that reference private methods aren't supported.
- You must **regenerate** it whenever the model or its configuration changes. Add a CI step that runs `optimize` and fails on `git diff`.
- Custom `IModelCacheKeyFactory` implementations aren't supported.

Learn's own advice: use compiled models only if start-up is too slow; compiling small models usually isn't worth it. ParcelPath's 30-entity model builds in well under a second, so it doesn't bother.

> **Boundary check:** a compiled model removes model-building time and nothing else. If a new replica is slow for other reasons (credentials, configuration, image size), measure those first: that was the story of [Ch 6](#net-azure-sdk-identity).

### ExecuteUpdate and ExecuteDelete

**In plain English:** `ExecuteUpdate` and `ExecuteDelete` send one `UPDATE` or `DELETE` straight to the database, without loading anything into memory first.

**The everyday analogy:** telling the warehouse "move every parcel on shelf 4 to shelf 9" instead of carrying them over one by one, ticking each off on a clipboard. Fast, but the clipboard (the change tracker) never hears about it.

`ExecuteUpdateAsync` and `ExecuteDeleteAsync` (EF Core 7 and later) express a set-based `UPDATE` or `DELETE` in LINQ and run it immediately. No entities are loaded, no snapshots are taken, and one statement can change a million rows.

They behave very differently from `SaveChanges`, and every difference has bitten someone:

- **They bypass the change tracker entirely.** Tracked entities aren't updated. If you `ExecuteUpdate` a row and then `SaveChanges` a tracked copy of it, the tracked copy's values win and your update is overwritten. Don't mix the two on the same rows in one context.
- **No implicit transaction across calls.** Each call is its own statement and its own transaction. Two calls that must succeed together need an explicit transaction (wrapped in the execution strategy; see below).
- **No automatic concurrency check.** They return the **number of rows affected**, so you build the check into the `WHERE` and test for zero.
- **No batching**: each call is a round trip. Only relational providers; usually one table per statement; and `ExecuteUpdate` can't reference navigations inside `SetProperty` (project first, then update).

#### Worked example: the overnight clean-up

`scan-ingest-worker` keeps 90 days of scan events (illustrative). At about 2 million scans a day in December (illustrative), the nightly clean-up deletes one day's slice: one `DELETE` of about 2 million rows, with no entities loaded, no snapshots and no change tracker. The `SaveChanges` way would load 2 million entities, mark each one deleted and send batched `DELETE`s by key: minutes of memory pressure for the same result. If the backlog grew to a week, the loop in section 4 runs seven slices with a pause between them, so no single transaction holds locks for long.

EF Core 10 makes `ExecuteUpdateAsync` take a plain lambda instead of an expression tree, so conditional setters are ordinary `if` statements. It's listed as a breaking change: code that built setter expression trees by hand no longer compiles, and gets much simpler.

> **Boundary check:** set-based statements skip everything `SaveChanges` does for you: change tracking, concurrency tokens, `SaveChanges` interceptors and anything those interceptors set, such as audit columns. If a rule lives in `SaveChanges`, write it into the statement or don't use one.

**Edge cases and exceptions:**

- **Query filters still apply.** The `WHERE` comes from a LINQ query, so global filters such as soft delete are part of it. An `ExecuteDelete` meant to purge soft-deleted rows needs `IgnoreQueryFilters(["SoftDelete"])`, and nothing more.
- **One huge statement is one huge transaction.** Deleting a year of scans in one call grows the log and holds locks. Slice it, as section 4 does.

### Raw SQL without injection

**In plain English:** you can hand EF your own SQL, and as long as values travel as parameters rather than as pasted text, the database can never mistake data for commands.

**The everyday analogy:** a form with boxes versus a free-text letter. A clerk fills each box with whatever the customer wrote and never acts on it; a letter that says "and also refund everyone" gets read as an instruction.

Sometimes LINQ isn't the right tool: a window function, a query hint, a table-valued function, a report. EF gives you three safe doors:

| API | Returns | Safety |
|---|---|---|
| `FromSql($"...")` | Entities of a mapped type; composable with LINQ if the SQL is a plain `SELECT` | Interpolated values become `DbParameter`s |
| `Database.SqlQuery<T>($"...")` | Scalars or unmapped types (EF Core 8 and later) | Same |
| `Database.ExecuteSqlAsync($"...")` | Rows affected | Same |

The `...Raw` variants (`FromSqlRaw`, `ExecuteSqlRawAsync`) take a plain string, and they exist for SQL you must assemble from fragments. Anything concatenated into them is executed as SQL. EF Core 10 adds an **analyser that warns when you concatenate inside a raw SQL call**; treat that warning as an error.

Parameters can't carry identifiers (column names, sort direction, table names). When a user picks the sort column, map their choice through an **allow-list** of known column names and never echo their text into SQL ([Q459. Injected ORDER BY in a grants portal](#sa-m10/h-q459-injected-order-by-in-a-grants-portal)). **Harshad Vyas**, ParcelPath's security engineer, adds both rules to the secure-coding checklist, and the broader OWASP context is in [Ch 7 · OWASP Top 10 for web and APIs](#sec-owasp-web-api).

Logging is the other leak. EF doesn't log parameter values unless you call `EnableSensitiveDataLogging`, and **EF Core 10 also redacts inlined constants** from logged SQL by default (they appear as `?`). Turning sensitive data logging on in production undoes both ([Q475. Sensitive data logging leaks patient data](#sa-m10/h-q475-sensitive-data-logging-leaks-patient-data)).

> **Mini-challenge:** spot the bug. `var sql = $"SELECT * FROM dbo.Shipments WHERE TrackingNumber = '{tn}'"; var s = await db.Shipments.FromSqlRaw(sql).SingleAsync(ct);` Then a colleague "fixes" it by changing `FromSqlRaw` to `FromSql` and passing `sql`. Is it safe now?
>
> <details><summary>Answer</summary>
>
> No. The interpolation already happened when `sql` was assigned to a `string`, so the tracking number was pasted into the text before EF saw it; `FromSql` only parameterises a `FormattableString` passed directly. The safe version is `db.Shipments.FromSql($"SELECT * FROM dbo.Shipments WHERE TrackingNumber = {tn}")`, with no quotes and no intermediate string. Better still, a LINQ `Where`.
>
> </details>

> **Boundary check:** parameters protect *values*. They can't carry table names, column names or `ASC`/`DESC`, and they don't stop a stored procedure from building dynamic SQL inside the database out of those values.

**Edge cases and exceptions:**

- **`FromSql` composes only over a plain `SELECT`.** Over a stored procedure call, EF can't add `Where` or `OrderBy` on the server; call `AsAsyncEnumerable()` and accept client-side composition, or write the filter into the procedure.
- **Column names must match.** `FromSql` into an entity type needs every mapped column in the result set, with matching names; a missing column throws at run time, not at compile time.

### Optimistic concurrency with rowversion

**In plain English:** optimistic concurrency lets two writers proceed without locks, and makes the second one fail if the row changed under it, instead of quietly overwriting.

**The everyday analogy:** a shared document that says "this file has changed since you opened it" when you press save. It doesn't decide whose edit is right; it just refuses to let you overwrite blindly.

Here is ParcelPath's lost update. A van driver's app marks a shipment **Delivered** at 11:02. A depot scanner that lost connectivity at 10:40 reconnects at 11:03 and replays its queue, including an **Out for delivery** scan. `scan-ingest-worker` loads the shipment, sets the status, saves. The customer's tracking page now says "Out for delivery" for a parcel on their doormat.

**Optimistic concurrency** makes the second writer fail instead of silently winning. Mark a property as a **concurrency token**; EF adds it to the `WHERE` of every `UPDATE` and `DELETE`, and if zero rows match, `SaveChanges` throws `DbUpdateConcurrencyException`.

- On SQL Server, the low-effort token is a **`rowversion`** column, mapped with `[Timestamp]` or `.IsRowVersion()`. The database changes it on every update, so it protects the whole row.
- An **application-managed token** (`[ConcurrencyCheck]` or `.IsConcurrencyToken()`, often a `Guid`) lets you choose which changes count as conflicts; you must set a new value on every save.
- To resolve a conflict, catch the exception, read `entry.GetDatabaseValuesAsync()`, decide (merge, retry, or tell the user), refresh `OriginalValues`, and save again.

But a token only *detects* the conflict; the business rule decides who wins. For scan status, the right rule is **event time**: a status may only move forward in time. ParcelPath encodes that directly in the update's `WHERE` (`s.StatusAt < at`), so the late replay affects zero rows and is recorded in the event history without touching the current status. The same idea in Cosmos DB uses ETags ([Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates)), and the locking alternatives are in [Ch 4 · Concurrency, locking and deadlocks](#db-concurrency).

> **Mini-challenge:** the status update uses `ExecuteUpdateAsync` with `WHERE Id = @id AND StatusAt < @at`. Does the `rowversion` column still change when this statement updates the row, and does EF check it?
>
> <details><summary>Answer</summary>
>
> The database changes the `rowversion` on every update, whatever issued it, so any client holding the old value will get a conflict on its next tracked save. But `ExecuteUpdate` doesn't apply concurrency tokens automatically: if you want it to check the version too, put `s.Version == expectedVersion` in the `Where` yourself and treat a result of zero rows as a conflict.
>
> </details>

> **Boundary check:** a token protects the gap between *reading* the row and *saving* it, within whatever carries the token. Load, edit and save inside one request and you're protected for milliseconds. A support agent who edits an address for five minutes is protected only if the `rowversion` travels to the browser and back (for example as an `ETag` with `If-Match`) and is set as the original value before saving.

**Edge cases and exceptions:**

- **`rowversion` is eight bytes of binary.** It serialises as base64 in JSON; compare bytes, never parse it as a number in client code.
- **The token is per row.** Two writers changing different shipments never conflict, and two writers changing the same shipment conflict even when they touched different columns. If that's too strict, use an application-managed token on the columns that matter.
- **A device clock decides the forward-only rule.** A scanner whose clock runs an hour fast stamps `StatusAt` in the future, and every honest update for that hour then matches no rows. Clamp `At` to the time `scan-ingest-worker` received the scan, plus a small tolerance, before calling `ApplyScanAsync`.

### Execution strategies: retries the EF way

**In plain English:** Azure SQL occasionally drops connections for a few seconds while it moves your database. An execution strategy notices those specific, known-temporary errors and runs the operation again.

**The everyday analogy:** a cash machine that says "temporarily unavailable, please try again". You wait a minute and retry. If it says "insufficient funds", retrying won't help, and a good strategy knows the difference.

Azure SQL Database moves your database between nodes for patching, failover and load balancing. Each move is a **reconfiguration**, and clients see a short burst of **transient errors** (error numbers such as 40613 and 40197 are the classic ones) and dropped connections. Applications are expected to retry.

EF Core's answer is an **execution strategy**. The SQL Server provider's retrying strategy knows the transient error numbers and retries with exponential backoff:

- **`UseAzureSql(...)`** (EF Core 9 and later) sets up connection resiliency automatically, with settings chosen for Azure SQL (check the current docs for the values).
- **`UseSqlServer(..., o => o.EnableRetryOnFailure())`** turns it on explicitly. The parameterless overload uses **6 retries** and a **30-second** maximum delay; overloads take a retry count, a maximum delay and extra error numbers.
- If `UseSqlServer` is called in code you don't control, EF 9 and later let you call `ConfigureSqlEngine(c => c.EnableRetryOnFailureByDefault())` first.

Two costs come with it. Retries make EF **buffer** each result set in memory (so a retry can replay it cleanly), which matters for very large queries; and retries multiply load during an outage, so the database-level retry budget must fit inside the HTTP-level one, as [Ch 5](#net-http-resilience) and [Pattern: Retry with exponential backoff and jitter](#dp-resilience/h-pattern-retry-with-exponential-backoff-and-jitter) explain.

> **Boundary check:** retries ride out *seconds* of reconfiguration, not a regional outage or a database that's genuinely overloaded. If the database is drowning, six polite retries per request make it worse; that's what the HTTP-level budget and circuit breakers in [Ch 5](#net-http-resilience) are for.

**Edge cases and exceptions:**

- **Retry time can exceed your budget.** With six retries and delays growing towards 30 seconds, a single operation can spend far longer than a 300 ms tracking lookup can afford. On the tracking path, the request's `CancellationToken` and the 5-second command timeout bound it; a cancelled token stops the retries.
- **Only known error numbers are retried.** Add your own with the `errorNumbersToAdd` overload only when you're sure they're transient; adding a constraint violation turns one failure into seven.

### Why user transactions conflict with retries

**In plain English:** EF can safely replay one statement, but not a transaction full of your own logic, so it makes you hand over the whole transaction as a function it can run again from the start.

**The everyday analogy:** if a cake collapses at step 4, the baker can't resume from step 4, because only the baker knows what happened in steps 1 to 3. Hand over the whole recipe, and the cake can be started again from the top.

With retries on, each query and each `SaveChangesAsync()` is retried **as a unit**. When your code calls `BeginTransactionAsync()`, you've defined a bigger unit that EF can't replay, because EF never saw the code between your statements: the reads, the `if`s, the calls to other services. So EF refuses, and every endpoint with an explicit transaction fails on its first call:

> InvalidOperationException: The configured execution strategy 'SqlServerRetryingExecutionStrategy' does not support user-initiated transactions. Use the execution strategy returned by 'DbContext.Database.CreateExecutionStrategy()' to execute all the operations in the transaction as a retriable unit.

The fix is to give EF the whole unit as a delegate. On a transient failure the strategy runs the delegate again from the top.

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

Three rules make the delegate safe to replay:

1. **Everything inside is replayable.** No HTTP calls, emails or Service Bus sends inside the delegate; use the outbox ([Ch 3 · The dual-write trap and the outbox](#messaging-outbox)).
2. **State starts fresh.** Create the context inside the delegate from a factory, or clear the change tracker at its start, so a half-applied attempt doesn't leak into the next.
3. **Commit failures are handled.** If the connection drops *during* `COMMIT`, the transaction may or may not have committed. By default the strategy retries as if it rolled back, which, for an insert with a database-generated key, can create a **duplicate**. Learn's options: use client-generated keys so a replayed insert fails loudly; rebuild state and tell the user; or use **`ExecuteInTransactionAsync`** with a `verifySucceeded` delegate that checks whether the row exists before replaying.

The whole story, including ambient `TransactionScope`, is [Q462. Retrying strategy rejects explicit transactions](#sa-m10/h-q462-retrying-strategy-rejects-explicit-transactions). And keep transactions short: a transaction pins one connection until it ends, so awaiting a slow HTTP call inside one drains the pool ([Q460. Anti-cheat call inside a transaction drains the pool](#sa-m10/h-q460-anti-cheat-call-inside-a-transaction-drains-the-pool)).

> **Boundary check:** the execution strategy replays *database* work. It can't unsend an email or un-call a carrier API, which is why rule 1 keeps those outside the delegate and the outbox carries messages.

### Connection resiliency against Azure SQL

**In plain English:** surviving a brief database hiccup takes several layers, each handling a different kind of failure, from a broken idle connection to a slow statement.

**The everyday analogy:** a car's seat belt, airbag and crumple zone. Each handles a different part of a crash, and none of them is a reason to drive faster.

The execution strategy is one layer. A resilient connection to Azure SQL has four:

| Layer | What it does | ParcelPath setting |
|---|---|---|
| SqlClient idle connection resiliency | Transparently reconnects a pooled connection that broke while idle (`ConnectRetryCount`, `ConnectRetryInterval`) | Defaults (check the current connection options page for the values) |
| `Connect Timeout` | How long to wait for a new connection or a free pooled one | 30 seconds, in line with Azure SQL guidance for logins during reconfiguration (check the current docs) |
| EF execution strategy | Retries whole operations on transient errors | `UseAzureSql` defaults |
| Command timeout and cancellation | Bounds one statement; the request's `CancellationToken` stops abandoned work | 5 seconds for tracking reads; tokens flowed from the endpoint |

Plus three settings that aren't about retries but matter at peak:

- **`Application Name`**: set one stable name per workload. It shows up in `APP_NAME()` and Query Store, and, since EF Core 10 injects its own `Application Name` when you don't, setting yours keeps EF and any Dapper or ADO.NET code in the same service on **one** pool key. More in the EF Core 10 section.
- **`Encrypt=Strict`**: TDS 8.0, encryption before login, and always-on certificate validation. Azure SQL Database supports it.
- **Read scale-out**: on tiers that offer a readable replica, `ApplicationIntent=ReadOnly` sends read-only traffic there. Replicas lag slightly, which is fine for a tracking page and wrong for "did my booking save?" ([Azure SQL: replicas for reads, failover for safety](#sd-replication-sharding/h-azure-sql-replicas-for-reads-failover-for-safety)).

> **Boundary check:** these layers keep one database reachable through reconfiguration. Surviving the loss of a region needs failover groups and an application that can tolerate the replica's lag, which is a design decision, not a connection-string setting.

**Edge cases and exceptions:**

- **`ApplicationIntent=ReadOnly` on a tier without a readable replica** connects to the primary without complaint, so a "read scale-out" setting can do nothing at all. Check with `DATABASEPROPERTYEX(DB_NAME(), 'Updateability')` from the app.
- **`Connect Timeout` is a wait, not a budget.** Thirty seconds is right for logins during reconfiguration, but a tracking request can't wait that long; the request's own token and timeout must still cut it short.

### Entra authentication to Azure SQL, briefly

**In plain English:** the service signs in to Azure SQL as its own Azure identity, with no password anywhere, and the database grants that identity only what it needs.

Recap: give each service a **managed identity**, create a contained database user for it `FROM EXTERNAL PROVIDER`, grant only the roles it needs, and turn on **Microsoft Entra-only authentication** on the server so passwords stop working altogether. The connection string then holds no secret: `Authentication=Active Directory Managed Identity` (with `User Id=<client-id>` for a user-assigned identity) in production, `Active Directory Default` on a developer workstation. The full mechanism is [Entra auth to data services: no connection strings](#sec-managed-identity/h-entra-auth-to-data-services-no-connection-strings), the T-SQL is in [2. Azure SQL: contained users for each identity](#sec-managed-identity/h-2-azure-sql-contained-users-for-each-identity), and the .NET credential choices are in [Ch 6](#net-azure-sdk-identity).

Three data-access details on top of that:

- **Use SqlClient's `Authentication` keyword** (or one reused `AccessTokenCallback`), not a fresh `AccessToken` per connection. Each distinct access token value gets its **own pool**.
- **Two identities per database**: the app's identity has data rights (`db_datareader`, `db_datawriter`, `EXECUTE` on a schema); a separate **migration identity** has DDL rights and is used only by the pipeline.
- **Package change in Microsoft.Data.SqlClient 7.** EF Core 10 uses SqlClient 6.x, which bundles the Entra authentication dependencies. From **SqlClient 7.0**, used by EF Core 11, those moved out: driver-provided Entra authentication needs the version-matched **`Microsoft.Data.SqlClient.Extensions.Azure`** package. If you reference SqlClient 7 or later directly from an EF Core 10 service (some teams do, for the latest fixes), add it, or managed-identity logins fail at start-up.

> **Boundary check:** Entra-only authentication stops passwords, not over-privilege. An app identity in `db_owner` can still drop tables; keep data rights and DDL rights on separate identities, as above.

**Harshad** finds the two older App Service services still on SQL passwords during the review; they move to managed identity in the same week, and Entra-only authentication goes on after peak.

### Migrations: bundles and scripts, not Migrate() at start-up

**In plain English:** schema changes should be applied once, by a deployment step with its own rights, before the new code rolls out, never by every copy of the app as it starts.

**The everyday analogy:** a shop refit is done once, before opening, by the builders who hold the keys. You don't ask every shop assistant to knock down the same wall as they arrive for their shift.

The general discipline (expand and contract, lock timeouts, online index builds, batched backfills) belongs to [Ch 9 · Zero-downtime schema changes](#db-schema-migrations); start with [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases) and the EF-specific [9. EF Core 10: safe migrations](#db-schema-migrations/h-9-ef-core-10-safe-migrations). Here is the .NET delivery side.

Learn now states the choice plainly: **for automated deployment, use a migration bundle**; use a **SQL script** when the SQL must be reviewed, archived or handed to a DBA.

| Strategy | Review SQL first | Needs SDK and source to run | EF migration lock | Use |
|---|---|---|---|---|
| Idempotent SQL script (`migrations script --idempotent`) | Yes | No | No | Review gate, DBA hand-off, archive |
| Bundle (`migrations bundle`) | No | No | Yes | The automated deploy step |
| `dotnet ef database update` | No | Yes | Yes | Local development |
| `Migrate()` at runtime | No | No | Yes | Small apps that accept the trade-offs |

What ParcelPath changes, under Tushar:

- **Build both artefacts in CI** from the same commit: the idempotent script (attached to the pull request for review) and a self-contained `linux-x64` bundle (the thing that runs).
- **Fail the build on drift** with `dotnet ef migrations has-pending-model-changes`. Since EF Core 9, `Migrate()` itself throws if the model has changes with no migration.
- **Run the bundle once**, as a deployment step or a one-shot Container Apps job, under the migration identity, **before** the new app revision rolls out. Learn says not to make every replica run migrations from its entrypoint, and not to restart a migration container that exited successfully.
- **Set the environment explicitly** when building and running the bundle (`ASPNETCORE_ENVIRONMENT=Production`), so it doesn't load development settings or user secrets, and pass the connection with `--connection` from the pipeline, not from a file in the artefact.
- **Know the transaction boundary.** EF Core 10 runs each migration in its own transaction (it reverts an EF 9 change that spanned all of them), so a failure leaves earlier migrations committed. Small migrations, and expand-and-contract, make that safe.
- **Bundles can't yet show their SQL**, which is why the script is still generated for review.

EF Core 9 added a database-wide **migration lock**, so concurrent `Migrate()` calls no longer corrupt the schema. That doesn't make start-up migrations a good idea at scale: 40 replicas still queue on the lock and fail their start-up probes, and the app identity still needs DDL rights ([Q473. Start-up migrations crash-loop 24 replicas](#sa-m10/h-q473-start-up-migrations-crash-loop-24-replicas)).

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

The pipeline mechanics (multi-stage YAML, environments, approvals, workload identity federation, Managed DevOps Pools inside the VNet so the agent can reach a private SQL endpoint) are [Ch 9](#net-azure-devops); the YAML for this step is in section 8 of the implementation.

> **Boundary check:** running the bundle before the rollout means the **old** code runs against the **new** schema for a while, and after a rollback, for longer. Every migration has to be backwards compatible with the version still running, which is exactly what expand and contract gives you.

**Edge cases and exceptions:**

- **Hand-applied hotfixes cause drift.** An index a DBA added by hand at 02:00 isn't in the migrations, and the next migration that creates "the same" index under a different name fails. Capture emergency changes as migrations the next morning.
- **The idempotent script and the bundle must come from one commit.** Review the script from build 512 and run the bundle from build 513, and you've reviewed something else. Section 8 builds both in one job for this reason.

### What's new in EF Core 10

**In plain English:** EF Core 10 adds useful features and changes some defaults; the changes to SQL text and column types are what need planning, not the features.

EF Core 10 (November 2025, LTS, supported until November 2028, .NET 10 only) is the version ParcelPath standardises on. The 11 services still on .NET 8 ([Ch 1](#net-modern-dotnet)) jump from EF Core 8 straight to 10, so both EF 9's and EF 10's breaking changes apply to them. Here's what matters, verified against Learn's "What's new" and "Breaking changes" pages for EF Core 10.

**Azure SQL and SQL Server**

- **`vector` type**: `SqlVector<float>` properties and `EF.Functions.VectorDistance()` for **exact** similarity search on Azure SQL Database and SQL Server 2025. Approximate search over a vector index arrived in EF Core 11 ([Q474](#sa-m10/h-q474-vector-search-in-azure-sql-or-a-search-service)).
- **`json` type by default** when you configure `UseAzureSql` or a compatibility level of 170 or higher. Existing JSON stored in `nvarchar(max)` is **altered to `json` by the next migration**, which on big tables is a long, blocking change ([Q472. Native json migration blocks writes for hours](#sa-m10/h-q472-native-json-migration-blocks-writes-for-hours)). Opt out with `UseCompatibilityLevel(160)` or an explicit `nvarchar(max)` column type.
- **Named default constraints** via `HasDefaultValueSql(sql, name)` or `UseNamedDefaultConstraints()` (which renames every default constraint in the next migration).

**Modelling**

- **Complex types grow up**: optional complex types, complex types mapped to a **JSON column** (with collections inside), and **struct** complex types. Learn now advises moving JSON and table-splitting mappings from owned types to complex types. Note two breaking changes: complex-type column names are uniquified, and nested complex-type columns use the full path.
- **Named query filters**: `HasQueryFilter("SoftDelete", ...)` and `HasQueryFilter("Retailer", ...)` on one entity, with `IgnoreQueryFilters(["SoftDelete"])` switching off only the one you name. Before EF 10, a second `HasQueryFilter` call replaced the first, and `IgnoreQueryFilters` dropped everything, including tenant isolation ([Q476](#sa-m10/h-q476-one-query-filter-for-tenant-and-soft-delete-leaks-leavers)).

**Queries**

- **Parameterised collections** (`ids.Contains(x.Id)`) now translate to **multiple scalar parameters** by default, padded to reduce the number of distinct SQL texts, so the optimiser sees the cardinality. EF 8 and 9 used one JSON array parameter with `OPENJSON`. Control it globally with `UseParameterizedCollectionMode(ParameterTranslationMode.Constant | Parameter | MultipleParameters)` or per query with `EF.Constant`, `EF.Parameter` and `EF.MultipleParameters`. Learn warns some queries may regress after upgrading.
- **`LeftJoin` and `RightJoin`**, the new .NET 10 LINQ operators, translate to SQL joins (method syntax only).
- **Consistent ordering for split queries** with `Skip`/`Take`.
- **Simplified parameter names** (`@city` instead of `@__city_0`). Harmless to results, but the SQL text changes, so Learn warns that almost all cached plans recompile after deployment: plan for a **compilation spike**, and don't ship this upgrade into peak.

**Saving**

- `ExecuteUpdateAsync` takes a **regular lambda**, and can update **properties inside JSON complex types** (using the `json` type's `modify` method on SQL Server 2025 and Azure SQL).

**Security**

- **Inlined constants are redacted** from logged SQL unless sensitive data logging is on.
- **An analyser warns on string concatenation** inside raw SQL APIs.

**Behaviour changes to check before upgrading**

- **`Application Name` is injected** into connection strings that don't set one. A service that also uses Dapper or ADO.NET on the same database now has **two pools**, and inside a `TransactionScope` that can **escalate to a distributed transaction**. Set your own `Application Name` and EF leaves the string alone.
- **Migrations**: one transaction per migration again; EF tools need `--framework` for multi-targeted projects.
- **SqlClient**: the version EF 10 references adds a dependency on the MSAL broker package, which can grow published size noticeably; Learn's mitigation is for apps that don't use Entra authentication, which ParcelPath does.

> **Try this yourself:** take one service still on EF Core 8, upgrade it on a branch, run `dotnet ef migrations has-pending-model-changes` and `dotnet ef migrations add Ef10Upgrade`, and read the generated migration. If it contains `AlterColumn` to `json` or a rename of every default constraint, you've found work that must go through expand and contract, not through a Friday deploy.

> **Boundary check:** an LTS upgrade is a good reason to *plan* changes, not to ship them into peak. The parameter-name and collection-translation changes alone can recompile almost every cached plan, so the upgrade goes out in a quiet week with Query Store watching.

**What EF Core 11 adds**, for when ParcelPath next moves (it requires .NET 11, an STS release, so the LTS-first policy in [Ch 1](#net-modern-dotnet) keeps ParcelPath on 10 for now): approximate vector search (`VectorSearch()`, `HasVectorIndex()`, marked experimental), SQL Server JSON indexes, full-text catalogs in migrations, `FullJoin`, `MaxBy`/`MinBy`, pruned reference joins in split queries, split queries that throw `DbQueryConcurrencyException` on torn reads, `UseSqlServer` defaulting to compatibility level 160, and SqlClient 7 with the separate Entra package.

### When to drop to Dapper

**In plain English:** Dapper runs SQL you write and turns the rows into objects. It's fast because it does almost nothing else.

**The everyday analogy:** a manual gearbox. In skilled hands on the right road it's quicker and gives you more control; it doesn't make a bad route shorter, and it stalls if you forget the clutch (query filters, tenant predicates, concurrency) that the automatic handled for you.

**Dapper** is a micro-ORM: you write the SQL, it maps rows to objects, fast, with almost no abstraction. It's an excellent tool with a narrow job.

```mermaid
flowchart TD
  A{"Is the slow part query shape<br/>or round trips?"} -->|"yes"| B["Fix it in EF Core:<br/>projection, split, set-based update"]
  A -->|"no, EF overhead measured"| C{"Hot read path<br/>with fixed SQL?"}
  C -->|"yes"| D["Compiled query first,<br/>Dapper for that path if still hot"]
  C -->|"no"| E{"Hand-tuned reporting SQL<br/>or multiple result sets?"}
  E -->|"yes"| F["Dapper, or SqlQuery in EF"]
  E -->|"no"| G["Stay on EF Core"]
```

Good reasons to use Dapper alongside EF Core:

- **A measured hot path** where, after the shape is right and the query compiled, EF's materialisation still shows up in a CPU profile. That's rarer than people think; at ParcelPath the compiled projection's EF overhead was a small fraction of the round-trip time.
- **Hand-written SQL that LINQ can't express well**: window functions, query hints, `CROSS APPLY` over a table-valued function, reports with several result sets (`QueryMultipleAsync`). EF's `SqlQuery<T>` covers many of these without a second library.
- **A team that thinks in SQL** owning a reporting service with no writes.

Bad reasons: "EF is slow" without a profile, and "we'll avoid N+1 by writing SQL" (you won't, if the loop is still there). For bulk inserts, neither is the right tool: use `SqlBulkCopy`.

If both live in one service, **share the connection and transaction** (`db.Database.GetDbConnection()` and `GetDbTransaction()`), set an explicit `Application Name` so they share a pool, and remember that Dapper bypasses EF's query filters, so tenant predicates must be written by hand ([Q468. EF Core, Dapper or both for procurement](#sa-m10/h-q468-ef-core-dapper-or-both-for-procurement) and [Q470. Sharing one connection between EF Core and Dapper](#sa-m10/h-q470-sharing-one-connection-between-ef-core-and-dapper)).

> **Boundary check:** Dapper removes EF's overhead, not the database's. If a profile shows time spent waiting on SQL rather than materialising objects in .NET, Dapper will make no measurable difference.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **EF Core for transactional services** with a real domain model: writes, invariants, migrations, query filters for tenancy.
- **Projections into DTOs** for every API read; `AsNoTracking` when you need entities without saving them.
- **`Include` with a single query** for one collection or a chain; **split queries** for sibling collections on display paths.
- **Compiled queries** for the few hottest, fixed-shape queries, after their shape is right.
- **`ExecuteUpdate`/`ExecuteDelete`** for set-based changes, with the concurrency or business guard in the `WHERE`.
- **`rowversion`** on any entity that two writers can touch; a forward-only rule where time or state order defines the winner.
- **`UseAzureSql`** for Azure SQL Database, with every explicit transaction inside `CreateExecutionStrategy().ExecuteAsync`.
- **Bundles plus reviewed idempotent scripts** for migrations, run by a separate identity before the rollout.

### When NOT to use it

- **Lazy-loading proxies in a web API.** They turn serialisers and mapping code into query generators and make every navigation read synchronous I/O.
- **Tracking queries for read-only endpoints.** Snapshots nobody will compare.
- **Five sibling `Include`s in one query.** Multiply the collection sizes before you ship it.
- **Split queries for decisions** (balances, totals, stock) without a snapshot transaction; on EF Core 10 a torn read is silent.
- **Global split-query default "to make the warning go away".** You lose the warning that tells you which queries need thought.
- **`EnableRetryOnFailure` without auditing transactions**, or with HTTP calls or message sends inside the retried delegate.
- **`Database.Migrate()` at start-up** in a horizontally scaled service, or under an identity with DDL rights.
- **`FromSqlRaw` with concatenated input**, and `EnableSensitiveDataLogging` outside a developer's machine.
- **A compiled model on a context with global query filters**, or one that nobody regenerates in CI.
- **Rewriting to Dapper as an incident response.** Fix the shape first; measure; then decide per path.

### Hard boundaries and costs

- **A `DbContext` is single-threaded.** Parallel queries need separate contexts, and each takes a connection.
- **Every split statement is a round trip**, and results are buffered between them.
- **Retries buffer results** and multiply load during an outage; budget them against HTTP retries and timeouts.
- **A commit-time disconnect has an unknown outcome**; design inserts to be verifiable or idempotent.
- **`ExecuteUpdate`/`ExecuteDelete` ignore the change tracker, concurrency tokens and `SaveChanges` interceptors**, and each call is its own transaction.
- **Compiled models must be regenerated** on every model change, and don't support global query filters.
- **Precompiled queries and EF's Native AOT support are experimental.**
- **EF Core 10's upgrade changes SQL text** (parameter names, collection translation): expect plan recompilation and possible plan changes. Query Store is your safety net ([Parameter sniffing fixes, ranked](#db-execution-plans/h-parameter-sniffing-fixes-ranked)).
- **Each access token value, each per-tenant connection string and each `Application Name` is a separate SqlClient pool.**

> **Mini-challenge:** Devika's team needs a nightly export of every shipment delivered yesterday for one large retailer, about 200,000 rows, written to a CSV in Storage. Tracking or no-tracking, `Include` or projection, buffered or streamed, and does the execution strategy help?
>
> <details><summary>Answer</summary>
>
> A no-tracking **projection** of just the export columns, **streamed** with `AsAsyncEnumerable()` straight into the CSV writer, so memory stays flat. But retries make EF buffer results, so with `UseAzureSql` on, 200,000 rows would sit in memory first. Either accept that and page the export in keyed chunks (`WHERE Id > @last ORDER BY Id`, a few thousand rows each, each chunk retried on its own), or give the export a context without the retrying strategy and make the whole job restartable. Paging by key is the usual answer: each chunk is small, retriable and resumable.
>
> </details>

> **How to choose:** project every read into a DTO; keep `Include` for graphs you will modify; split sibling collections, or better, make separate purpose-built calls; compile only the hottest fixed-shape queries; update in sets with the guard in the `WHERE`; protect shared rows with `rowversion`; let `UseAzureSql` retry, and wrap every user transaction in the execution strategy; ship migrations as a bundle with a reviewed script; reach for Dapper only for a measured hot path or SQL that LINQ can't express.

## Templates, checklists and commands

### Template 1: the query-shape review card

Yatin Shirodkar, the test and quality lead, adds this card to the pull-request template for any change under a `Data` or `Endpoints` folder.

| Question | Answer required |
|---|---|
| Which endpoint and which queries does this change? | Names, and `ToQueryString()` output for each new query |
| How many SQL round trips per request, best and worst case? | A number, with the query-count test that proves it |
| Rows returned per request, worst case? | A number; show the multiplication for any sibling collections |
| Tracking or no-tracking? Why? | Tracking only if this unit saves |
| Single or split? Why? | Required when more than one collection is loaded |
| Any raw SQL? Parameterised how? | `FromSql`/`SqlQuery` with interpolation, or an allow-list for identifiers |
| Any writes to rows another writer can touch? | Concurrency token or `WHERE` guard, and the conflict behaviour |
| Any explicit transaction? | Wrapped in the execution strategy; nothing non-replayable inside |
| Any migration? | Expand/contract phase; reviewed idempotent script attached |

### Template 2: the data-access decision record

Use one per service, stored next to the code.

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

A budget test fails the build when an endpoint's round trips grow. It counts commands with an interceptor and runs the real endpoint against a real SQL Server in a container (the test infrastructure, `WebApplicationFactory` and Testcontainers, is [Ch 10](#net-testing)).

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

Register the counter as a singleton in the test host and add it with `AddInterceptors`. Shape only for the factory and container wiring; check [Ch 10](#net-testing) for the current xUnit v3 and Testcontainers APIs.

### Formulas

- **Sibling-collection rows (single query)** per parent ≈ n1 × n2 × … × nk; **split** ≈ 1 + n1 + … + nk.
- **Serial round-trip floor** per request ≈ queries × round-trip time. 120 × 4 ms ≈ 480 ms before the database does any work.
- **Connections in use** ≈ requests per second × connection hold time per request (Little's law). Compare with replicas × `Max Pool Size`, and with the database's session limit.
- **SQL calls per second at peak** = lookups per second × queries per lookup × cache miss rate. Before: 2,500 × 120 × 1 = 300,000. After: 2,500 × 3 × miss rate (the cache is [Ch 5](#net-http-resilience)).

### Commands and queries

**KQL: SQL calls per operation, from Application Insights.** Any operation whose count grows with data size has an N+1. (Workspace-based tables use `AppDependencies` with `Type`, `OperationId` and `OperationName`; the SQL `type` value can differ between the classic SDK and the OpenTelemetry distro, so check yours. KQL itself is [Ch 7 · KQL for production forensics](#sre-kql).)

```kusto
dependencies
| where timestamp > ago(1h) and type == "SQL"
| summarize sqlCalls = count() by operation_Id, operation_Name
| summarize p50 = percentile(sqlCalls, 50),
            p95 = percentile(sqlCalls, 95),
            worst = max(sqlCalls) by operation_Name
| order by p95 desc
```

**T-SQL: which queries return the most rows, from Query Store.** The cartesian explosion stands out on `avg_rowcount`.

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

Tag your EF queries so they're easy to find here: `.TagWith("tracking:get")` adds a SQL comment that appears in `query_sql_text`. More DMVs and wait types are in the [diagnostics quick reference](#db-cheatsheet/h-sql-server-and-azure-sql-dmvs-and-query-store).

**CLI: EF Core's own counters on a running process.**

```bash
dotnet-counters monitor --process-id <pid> --counters Microsoft.EntityFrameworkCore
dotnet ef dbcontext optimize --output-dir CompiledModel --namespace ParcelPath.Common.CompiledModel
dotnet ef migrations has-pending-model-changes
dotnet ef migrations script --idempotent --output artifacts/tracking.sql
dotnet ef migrations bundle --self-contained --target-runtime linux-x64 --output artifacts/efbundle
```

Watch the query cache hit rate and active contexts. Counter and meter names have changed across EF versions, so check the current docs for the instrument list.

## Azure and code implementation

### 1. Registration: pooled contexts, UseAzureSql and managed identity

`tracking-api` is read-heavy and has no per-request state, so it uses `AddDbContextPool`. `retailer-config-api`, which holds each of the 1,200 or so retailers' webhooks, branding and notification settings, needs a per-request retailer ID for its query filters, so it uses Learn's pooled-factory pattern.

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

The retailer ID comes from the authenticated token's claims, never from a header or query string the caller controls ([Q484. Spoofed tenant header drains a rival quota](#sa-m10/h-q484-spoofed-tenant-header-drains-a-rival-quota) shows why). An admin screen that must show deleted webhook subscriptions calls `IgnoreQueryFilters(["SoftDelete"])` and keeps the retailer filter.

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

What changed: no proxies, no tracking, and three statements instead of 120: the shipment joined to its retailer, the scans joined to `Reason` and `Depot`, and the parcels joined to `Label` and `Service`. The query-count budget test pins that number at 3. Add a hard cap of 50 scans, and a cancellation token so an abandoned request stops its query. In front of it sits the tracking cache from [Ch 5](#net-http-resilience), so most lookups never reach SQL at all.

**Edge cases and exceptions:**

- **An unknown tracking number is the expensive case.** It misses the cache and the database every time. Cache negative answers briefly, or a scraper trying random numbers becomes a load test.
- **The cap of 50 scans is a product decision.** A parcel stuck in a depot loop can collect hundreds of scans; the newest 50 tell the story, and the retailer tools get the full history from a paged endpoint.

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

Devika's team publishes the summary-plus-tabs shape as the v2 detail contract for retailers. The split-query version stays for one internal tool, labelled "display only".

**Edge cases and exceptions:**

- **Deep pages get slow.** `Skip(page * 20)` makes SQL read and discard every earlier row, so page 500 of a busy shipment's notifications costs far more than page 1. For tabs that scroll a long way, page by key (`WHERE SentAt < @lastSeen`) instead.
- **Counts can disagree with tabs.** The summary's `Events.Count()` and a tab loaded a minute later are separate reads; a new scan in between makes them differ by one. That's fine for display, and it's another reason not to make decisions from this screen.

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

The two statements are deliberately separate: the event is recorded even if the status doesn't move. Where a screen edits a shipment the user loaded earlier (an address correction, say), the tracked path with the `rowversion` applies instead, and a `DbUpdateConcurrencyException` becomes a 409 with the current values.

The overnight clean-up of old scan events uses `ExecuteDeleteAsync` in day-sized slices with a pause between them, so it never holds a long transaction or floods the log ([Backfilling in batches with throttling](#db-schema-migrations/h-backfilling-in-batches-with-throttling) gives the reasoning):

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

The "verify on replay" check comes first, and that order matters. A replay only happens after the previous attempt's transaction either rolled back or committed. If it committed, the booking row exists and the slot was already decremented in that same transaction, so the replay returns without touching anything; checking after the decrement would take a second place from the slot. Shape only: adapt the verification to your invariants, or use `ExecuteInTransactionAsync` with `verifySucceeded` as Learn shows. The `SlotBooked` message goes through the outbox, never straight to Service Bus from inside the delegate.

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

EF Core 10's analyser will still flag the concatenation in the second query. Suppress it on that line with a comment pointing at the allow-list, so a reviewer sees why it's safe.

### 7. Dapper next to EF Core, on one connection

ParcelPath doesn't need this today. If a profile ever shows EF materialisation dominating a hot read, this is the shape:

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

Tushar's template for every service with a database. Shape only: check task versions and inputs against the current Azure Pipelines docs, and [Ch 9](#net-azure-devops) for environments, approvals and the workload identity federation service connection.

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

`Active Directory Default` picks up the Azure CLI sign-in that the `AzureCLI@2` task makes through the service connection, so no password or secret appears anywhere. The alternative Tushar keeps for services whose network rules don't allow pipeline agents: push the bundle into a small image and start it as a **Container Apps job** with the migration identity attached, then wait for it to succeed before the app stage.

**Edge cases and exceptions:**

- **The agent must reach the database.** With public access off, only a Managed DevOps Pool inside the virtual network (or the Container Apps job) can connect to the private endpoint; a Microsoft-hosted agent times out at `Connect Timeout`, which looks like an authentication problem but isn't.
- **A failed bundle leaves earlier migrations applied.** The `deploy_app` stage never runs, so the old revision keeps serving against a partly migrated, still compatible schema, which is exactly what expand and contract allows. Fix forward with a new migration rather than editing the one that failed.

### 9. Pinning the upgrade risks

For each service moving to EF Core 10 before peak, the upgrade pull request carries this checklist, and the deploy waits until after peak week if any line is "yes":

- [ ] Does the next migration alter JSON columns to `json`, or rename default constraints?
- [ ] Does any query use `Contains` over a large list whose plan changed in Query Store on the staging copy?
- [ ] Does the service mix EF Core with Dapper or ADO.NET inside a `TransactionScope` without an explicit `Application Name`?
- [ ] Do snapshot tests or interceptors parse parameter names in SQL text?
- [ ] Has the plan-recompilation spike been measured on a production-sized copy?

### Production checklist

- [ ] No `UseLazyLoadingProxies` in any web API; `CoreEventId.NavigationLazyLoading` logged where legacy code still has it.
- [ ] Read endpoints project into DTOs; read-heavy contexts default to `NoTracking`.
- [ ] `MultipleCollectionIncludeWarning` throws in Development and tests; every multi-collection query says single or split.
- [ ] Hot endpoints have query-count budget tests in CI.
- [ ] The hottest fixed-shape queries are compiled; no expression trees built with constants.
- [ ] Set-based changes use `ExecuteUpdate`/`ExecuteDelete` with guards in the `WHERE`, never mixed with tracked saves on the same rows.
- [ ] Entities with two writers have a `rowversion`; conflicts return 409 or follow a documented business rule.
- [ ] `UseAzureSql` (or `EnableRetryOnFailure`) everywhere; every explicit transaction inside the execution strategy; no non-replayable work inside.
- [ ] Inserts that can be replayed have client-generated keys or a verification step.
- [ ] Connection strings carry no secrets, set `Application Name`, `Encrypt=Strict` and a 30-second `Connect Timeout`.
- [ ] App identities have data roles only; a separate migration identity has DDL rights.
- [ ] Migrations ship as a bundle plus a reviewed idempotent script, run once before the rollout; no `Migrate()` at start-up.
- [ ] `EnableSensitiveDataLogging` is off outside developer machines; raw SQL uses `FromSql`/`SqlQuery` or an allow-list.
- [ ] The EF Core 10 upgrade checklist is complete for every service that moved from .NET 8.

## War stories

> **War story:** *The tracking page that asked 120 questions.* ParcelPath's own week one. Lazy-loading proxies, switched on for an admin screen years earlier, turned a mapping function into 120 serial queries per lookup; at 40% of peak rate the pool ran dry and the p99 reached 6.8 seconds. One projection, compiled and split, made it three statements, and the twice-peak load test a week later held the p99 under 300 ms. **Lesson:** the number of round trips per request is a design property. Measure it per endpoint, budget it in tests, and never let a property read become I/O.

> **War story:** *The double booking after a failover.* A delivery-booking team (not ParcelPath's) turned on retries and wrapped their transaction in the execution strategy, exactly as the docs say. Weeks later, a failover dropped a connection during `COMMIT`. The commit had in fact succeeded; the strategy replayed the delegate, and the identity-keyed insert created a second booking for the same slot. Nobody noticed until a driver arrived twice. **Lesson:** retries make "unknown outcome" a normal event. Use client-generated keys, a unique constraint on the business key, or a `verifySucceeded` check, so a replay can tell that the first attempt worked.

> **War story:** *The distributed transaction that appeared after an upgrade.* A service used EF Core for writes and Dapper for one report, both inside a `TransactionScope`, with a connection string that had no `Application Name`. After upgrading to EF Core 10, EF injected its own `Application Name`, so EF and Dapper now used two connection strings, two pools and, as far as SqlClient could tell, two databases. The scope escalated to a distributed transaction, which the platform didn't support, and every report request failed. **Lesson:** read the low-impact breaking changes too. Set an explicit `Application Name` in every connection string, and share one connection between EF and Dapper.

> **War story:** *The bulk update that undid itself.* A job ran `ExecuteUpdateAsync` to add loyalty points to every active account, then, in the same context, loaded one account (tracked earlier in the job), adjusted its points and called `SaveChanges`. The tracked copy still held the old value plus the adjustment, so `SaveChanges` wrote it back and erased the bulk update for that account. Learn documents exactly this sequence. **Lesson:** `ExecuteUpdate` and `ExecuteDelete` don't know about the change tracker. Keep set-based and tracked writes to the same rows in separate units of work.

## Interview corner

**Q1. What's the N+1 problem in EF Core, and how do you find and fix it?**

N+1 is one query for a list plus one more for each item, usually because code reads a navigation property inside a loop and lazy loading quietly runs a query each time. It's serial, so latency grows with data size, and lazy loads are synchronous, so it also blocks threads. I find it by counting SQL dependencies per operation in Application Insights and looking for counts that grow with data, and by logging `CoreEventId.NavigationLazyLoading` in a test environment. I fix it with a projection into a DTO that EF turns into a fixed, small number of statements with joins, remove lazy-loading proxies from APIs, and add a query-count budget test so it can't come back. At ParcelPath that took a tracking lookup from 120 queries to three.

**Q2. `Include`, split query or projection: how do you choose?**

Projection by default for reads: it returns only the columns I need and nothing is tracked. `Include` when I need the entity graph, usually to modify it; a single query is fine for one collection or a chain, but sibling collections multiply, so five collections of 50, 20, 2, 4 and 5 rows return 40,000 rows. For sibling collections on display paths I use `AsSplitQuery`, accepting extra round trips and no cross-statement consistency, which I'd only fix with a snapshot transaction. Often the best answer is separate purpose-built calls, like the tabs of a detail page. I keep the global splitting behaviour unset and make `MultipleCollectionIncludeWarning` throw in tests so every such query is a conscious choice.

**Q3. You turn on `EnableRetryOnFailure` and every endpoint with `BeginTransaction` starts throwing. Why, and what's the fix?**

The retrying strategy retries one operation at a time. A user-started transaction groups several operations plus my own code in between, which EF can't replay, so it refuses with an `InvalidOperationException`. The fix is `Database.CreateExecutionStrategy().ExecuteAsync(...)` with the whole unit (begin, reads, writes, commit) inside the delegate, creating the context inside it so each attempt starts clean, and with nothing non-replayable such as HTTP calls or message sends inside. Then I deal with commit-time failures, where the outcome is unknown: client-generated keys, a unique business key, or `ExecuteInTransactionAsync` with `verifySucceeded`. `UseAzureSql` turns retries on by default, so switching provider methods can trigger the same breakage.

**Q4. Explain `DbContext` lifetime and pooling. What goes wrong?**

A context is a short-lived, single-threaded unit of work: scoped per request, or created from `IDbContextFactory` for background work. Capturing it in a singleton shares one change tracker across requests and threads, which leaks data and memory. Context pooling reuses context objects to save setup cost; it's separate from SqlClient's connection pool, which defaults to 100 connections per pool key. With pooling, `OnConfiguring` runs once per instance, so per-request state like a tenant ID must be set every time a context is rented, through a scoped factory, or one tenant's filter leaks into the next request. Pool timeouts usually mean connections are held too long (N+1, transactions spanning HTTP calls), not that the pool is too small.

**Q5. How do you get EF Core migrations to production safely?**

I build two artefacts in CI from the same commit: an idempotent SQL script for review and archive, and a self-contained migration bundle to execute. CI also runs `migrations has-pending-model-changes` to catch model drift. The bundle runs once, in a gated pipeline stage or a one-shot Container Apps job, under a dedicated migration identity with DDL rights, before the new app revision rolls out; the app's identity has data rights only. I never call `Migrate()` at start-up in a scaled service: even with EF 9's migration lock, replicas queue and fail probes. Each migration follows expand and contract, so old and new code both work during the rollout, and EF 10 commits each migration separately, so failures leave a consistent intermediate state.

**Q6. When would you use Dapper instead of EF Core?**

Not as a reaction to an incident: most EF performance problems are query shape, and Dapper runs bad shapes just as faithfully. I'd use it for a measured hot read path where, after fixing the shape and compiling the query, EF's materialisation still dominates a profile; for hand-tuned SQL with hints, window functions or multiple result sets, although EF's `SqlQuery<T>` covers much of that; and for read-only reporting services owned by people who think in SQL. If both live in one service, I share EF's connection and transaction, set an explicit `Application Name`, and remember Dapper skips EF's query filters, so tenant predicates are hand-written and tested.

**Q7. What would you check before upgrading a service from EF Core 8 to EF Core 10?**

Both EF 9's and EF 10's breaking changes. For Azure SQL specifically: `UseAzureSql` or compatibility level 170 makes the next migration convert JSON `nvarchar(max)` columns to the `json` type; simplified parameter names change the SQL text, so expect a plan-recompilation spike; parameterised collections now become multiple parameters, which can change plans; EF injects an `Application Name` if I haven't set one, which separates pools from Dapper and can escalate a `TransactionScope`; `Migrate()` throws on pending model changes since EF 9. I'd also take the wins: named query filters, complex types for JSON, `ExecuteUpdate` with a plain lambda, redaction of inlined constants in logs, and the raw-SQL concatenation analyser. And I wouldn't ship the upgrade into a peak week.

## Check your understanding

1. Why did one tracking lookup make 120 queries, when nobody wrote 120 queries?

<details><summary>Answer</summary>

Lazy-loading proxies turned every read of a `virtual` navigation into its own `SELECT`. The mapping code walked the graph, so 40 events each loaded a depot and a reason, and so on. The fix was one projection that runs as three statements.

</details>

2. Five sibling collections of sizes 50, 20, 2, 4 and 5 are loaded with `Include` in one query. How many rows come back, and what are the two better options?

<details><summary>Answer</summary>

50 x 20 x 2 x 4 x 5 = 40,000 rows for 82 entities. Use `AsSplitQuery()` (1 + 50 + 20 + 2 + 4 + 5 = 82 rows in six statements), or better, a summary projection with separate, paged calls for each tab.

</details>

3. A service flips its default to `NoTracking`. Which existing code breaks, and how does it fail?

<details><summary>Answer</summary>

Code that loads an entity, changes it and calls `SaveChanges`. It doesn't throw: `SaveChanges` finds nothing tracked and saves nothing. Add `AsTracking()` to those queries before flipping the default.

</details>

4. You turn on `UseAzureSql` and every endpoint with `BeginTransactionAsync` starts throwing. Why, and what's the fix?

<details><summary>Answer</summary>

The retrying execution strategy can replay one operation but not a user-defined transaction, so it refuses. Wrap the whole unit in `CreateExecutionStrategy().ExecuteAsync`, create the context inside the delegate, keep non-replayable work out, and verify on replay.

</details>

5. Does `ExecuteUpdateAsync` check the `rowversion` for you?

<details><summary>Answer</summary>

No. It bypasses the change tracker and concurrency tokens. Put the check (or a business guard such as `StatusAt < @at`) in the `Where`, and treat zero rows affected as a conflict or a no-op.

</details>

6. Which would you choose to apply migrations at peak scale: `Migrate()` at start-up, `database update`, a bundle or an idempotent script?

<details><summary>Answer</summary>

A bundle, run once by a migration identity before the rollout, with the idempotent script from the same commit attached for review. `Migrate()` at start-up makes every replica queue on the lock and needs DDL rights in the app; `database update` is for laptops.

</details>

## Key takeaways

1. **Round trips and rows decide data-access performance.** Count both per endpoint, and budget them in tests.
2. **Never lazy-load in a web API.** Project into DTOs; ParcelPath went from 120 queries per lookup to three.
3. **Multiply before you `Include` sibling collections**: 50 × 20 × 2 × 4 × 5 is 40,000 rows. Split, or make separate calls.
4. **Track only what you'll save.** `NoTracking` by default for read services.
5. **A `DbContext` is one unit of work.** Pool contexts for speed, set per-request state on every rental, and don't confuse the context pool with SqlClient's connection pool.
6. **Compile the hottest fixed-shape queries after fixing their shape**; use compiled models only for very large models without global filters.
7. **`ExecuteUpdate` and `ExecuteDelete` are fast and blind**: no tracker, no tokens, no implicit transaction. Put the guard in the `WHERE`.
8. **`rowversion` detects lost updates; business rules decide the winner.**
9. **Retries need replayable units**: wrap user transactions in the execution strategy, and make commit-time failures verifiable.
10. **Ship migrations as a bundle plus a reviewed script**, run once by a separate identity, never at start-up.
11. **EF Core 10 is the LTS to stand on**; read its breaking changes, especially `json`, parameter names and `Application Name`, before upgrading from .NET 8.
12. **Dapper is a scalpel, not a rescue plan.**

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
