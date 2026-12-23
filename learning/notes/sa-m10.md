---
title: Module 10 answers · .NET Web APIs, Data Access & High-Throughput Services (Q451–Q500)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full answers to the Module 10 questions on .NET web APIs and data access under heavy load. They cover EF Core queries and tracking, connection pooling, DbContext lifetimes, outbound HttpClient, Dapper and migrations, minimal APIs, Native AOT, versioning, caching, rate limiting, gRPC, serialisation, SignalR and long-running work. Each answer has the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about .NET web APIs, data access and busy services. Many slow or unsafe APIs come from hidden work between your code, the database and the network.

## Learning objectives

After reading this page, you'll be able to:

- Find slow database access caused by query shape, tracking and round trips
- Manage connection pools, context lifetimes and outgoing HTTP safely
- Design APIs with safe access rules, versions, caching and rate limits
- Choose how to send, stream and process large or live data

## In short

This page has the full answers to Module 10 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions test one skill. Can you keep a .NET 10 API fast and correct under real load? They cover these topics:

- How EF Core (the .NET database library) turns LINQ (C# query code) into database round trips (one request and its reply).
- How database connections, `DbContext` objects (an EF Core database session) and sockets (network connections) are pooled (reused).
- How to choose and change the data layer with Dapper (a small, fast data library), EF Core 10 and migrations (database changes).
- Minimal APIs, Native AOT (compiled ahead of time), versioning, output caching (saving whole responses) and rate limiting (capping request numbers).
- gRPC (a fast binary call protocol), REST and serialisation (turning objects into bytes).
- SignalR (live messages to browsers and apps), sending one update to many users, and long-running requests.

**All 50 answers are here: Q451–Q500.** The next module is in [Module 11 answers](#sa-m11). [Index Part 2](#sa-index-2/h-module-10-net-web-apis-data-access-high-throughput-services-q451-q500) also lists the titles. Earlier modules are [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers) and [Module 3 answers](#sa-m03) (cloud networking and hybrid).

Also [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns) and [Module 6 answers](#sa-m06) (messaging and event streaming). And [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI) and [Module 9 answers](#sa-m09) (.NET runtime and concurrency).

We checked framework behaviour, default values and API names against Microsoft Learn and official .NET documentation in December 2026. The Sources section lists the pages we used. Default values change between EF Core and ASP.NET Core versions.

If we could not confirm something, we marked it "check the current docs". Code samples marked "shape only" show the idea, not a tested API call. All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production problem, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then make the lasting fix, then add a safety rule. It gives the exact Azure settings, and a short code sample where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The interviewer's next, harder question, with a 2–3 sentence answer. |

> **Interview tip:** Say your answer aloud before you read ours. Spend 30 seconds on the root cause and how you would prove it. Then spend two minutes on the fix, step by step, and 30 seconds on trade-offs. Interviewers notice if you pick a bigger SKU (product size) before you name the real limit.

## EF Core query shape, change tracking and compiled queries (Q451–Q459)

**EF Core** turns your .NET code into database queries. These cases show how the query's shape and tracking affect speed and safety.

### Q451. Lazy-loading proxies turn a statement into 900 queries

> **Scenario.** A UK retail bank's statement API p95 jumps from 120 ms to 6 s for customers with many accounts. This began after a change turned on lazy loading. Application Insights shows about 900 SQL calls per request. Explain how you find every N+1 (one extra query per row) and fix it without loading too much.

> **The idea:** With **lazy loading**, reading a related property runs a query. In a loop, that becomes one extra query per row, the **N+1** problem.

#### Architectural answer

**1. Root cause / core challenge**

The code change moved an important decision. Before, the query decided *when* to call the database. Now, any code that touches a navigation property (a link to related data) decides it.

With `UseLazyLoadingProxies`, every `virtual` navigation runs a hidden query the first time you read it. A loop over accounts reads `account.Product`, `account.Transactions` and `transaction.Merchant`. It runs one query per account for each navigation. This is the N+1 problem (one extra query per row). Learn warns that lazy loading is "particularly prone" to it.

Two details make it worse than "many small queries":

- **The calls run one after another.** Rough maths:
  - 6 s ÷ 900 calls is about 6.7 ms per round trip.
  - You pay each one in turn.
- **Lazy loading blocks the thread.** The EF Core 8 release notes say you cannot read a property asynchronously (without blocking). So each request holds a thread for all 900 waits. Under load, the app runs out of free threads, as in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool).

The number of queries grows with the number of accounts. So only customers with many accounts suffer.

How to prove it and find every case:

- **Application Insights.** Count the SQL dependencies (calls out) for each `operation_Id`. Then work out the p95 (the value that 95% are below) number of calls for each `operation_Name`. If an endpoint makes more calls when there is more data, it has an N+1. The `type` label for SQL can differ between the classic SDK and the OpenTelemetry distro, so check yours.
- **EF Core events.** `CoreEventId.NavigationLazyLoading` fires every time a navigation is lazy-loaded. Log it at Debug level in a test environment. You get the entity and navigation name for each one.
- **`TagWith`** on the main queries. Then the logged SQL shows which LINQ made it.
- **`ToQueryString()`** shows the SQL of the new query before you release it.

**2. Production architectural fix**

1. **Reduce the harm by rolling back the release, not by changing the setting.** If you only remove `UseLazyLoadingProxies`, unloaded navigations come back null or empty. A statement that silently leaves out transactions is worse than a slow one.
2. **Make every lazy load fail clearly in tests.** Set `ConfigureWarnings(w => w.Throw(CoreEventId.NavigationLazyLoading))` in the integration-test host. Learn says `Throw` raises an exception every time the event happens. Each failure gives you a stack trace (the call path) to one N+1.
3. **Rewrite each read path as a clear projection (select only what you need).**
   - Select only the columns the statement prints.
   - Filter transactions to the statement period inside the query.
   - Nest the collections as Account, then Transactions. Learn notes that nested collections at different levels do not create a cartesian product (every row joined with every row).
   - If an endpoint needs two collections at the same level, read [Q452](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion) before you add a second `Include`.
4. **Do not swing to loading too much.** Do not replace lazy loading with `Include` on everything. That turns 900 small queries into one huge query. Return only what the statement needs. Split long histories into pages. Never select BLOB (large binary) or notes columns that you do not show.
5. **Remove proxies when the tests pass.** Turn lazy loading off for the whole app. A few back-office paths may still need it. EF Core 8 and later let you turn it off for single navigations with `EnableLazyLoading(false)`.
6. **Safety rules.** Add a `DbCommandInterceptor` (code that sees every database command) that counts commands per request. Add a test that sets a query limit for each endpoint. Alert in Application Insights when an operation's p95 SQL calls per request goes above its limit.

```csharp
// Shape only: check the current docs
var statement = await db.Customers
    .Where(c => c.Id == customerId)
    .Select(c => new StatementDto(
        c.DisplayName,
        c.Accounts.Select(a => new AccountDto(
            a.SortCode, a.Number, a.ClosingBalance,
            a.Transactions
                .Where(t => t.PostedOn >= from && t.PostedOn < to)
                .OrderBy(t => t.PostedOn)
                .Select(t => new TxDto(t.PostedOn, t.Narrative, t.Amount))
                .ToList()))
        .ToList()))
    .TagWith("Statement.Get")
    .SingleAsync(ct);

// Test host only: every lazy load becomes a failing test
options.ConfigureWarnings(w => w.Throw(CoreEventId.NavigationLazyLoading));
```

**3. Key trade-offs**

- **Projections need DTOs** (simple data objects) for every kind of read. EF does not track them, so writes need their own path. This split is the goal, but it is more code.
- **One projected query or several.** One query is one round trip. But a busy customer's history can be large. Limit the period and use pages, or the fix creates its own memory problem.
- **The test that throws on lazy load** will find paths that nobody owns. Plan a sprint to sort them. Do not just hide the event.

#### Follow-up question and quick answer

> **Follow-up:** Can you keep lazy loading and only make the database faster? For example, with a bigger Azure SQL tier?
>
> **Quick answer:** No. Each of the 900 calls is a separate round trip that blocks a thread, so most of the delay is network and waiting, not database CPU. A bigger tier makes each query a little faster, but the number of round trips and the blocked threads stay the same. You have to remove round trips.

> 🔗 **Go deeper:** [Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room) · [Reading execution plans](#db-execution-plans)

### Q452. Five Includes and a cartesian explosion

> **Scenario.** A delivery company fixed an N+1 by chaining five `Include` calls on its shipment query. Now 400 shipments return as 2.1 million rows, and API memory and database outgoing data both jump. What is the cartesian explosion (rows multiplying)? When do you use split queries, projection or separate trips?

> **The idea:** Joining several lists at the same level returns every combination of them. Rows multiply, which is called a **cartesian explosion**.

#### Architectural answer

**1. Root cause / core challenge**

In single-query mode, EF Core loads related data with JOINs. Sometimes two or more collections sit at the **same level**. Then the database returns every combination of them. Learn's example is a blog with 10 posts and 10 contributors. It comes back as 100 rows. Learn calls this cartesian explosion.

The maths here:

- 2.1 million ÷ 400 = 5,250 rows per shipment.
- That is a multiplication, not an addition. For example (illustrative), 7 legs × 5 parcels × 5 documents × 6 tracking events × 5 charges = 5,250.
- The child data that really exists is 7 + 5 + 5 + 6 + 5 = 28 rows per shipment.

So the query sends about 190 times more rows than there is data. Every row also repeats the shipment's own columns. Learn warns about this repeated data when the parent row has large columns.

You pay in three places:

- **Database outgoing data and TempDB** (temporary database space) to sort the huge result.
- **API memory**, because every row is read and duplicates are removed while objects are built.
- **Latency** (delay). It grows with the collection sizes multiplied together, so a few large shipments take most of the time.

EF Core warns you. It logs `MultipleCollectionIncludeWarning` when a query loads several collections and no splitting setting is chosen. Look for it in the logs from the release that fixed the N+1. Check with `ToQueryString()`. You will see four LEFT JOINs at the same level and an `ORDER BY` on every key.

**2. Production architectural fix**

1. **Ask what the screen needs.** A shipment list rarely needs every tracking event and every charge. It needs a status, a count, the latest event and a total. Select those as single values. Then the collections never leave the database:

```csharp
// Shape only: check the current docs
var page = await db.Shipments
    .Where(s => s.CustomerId == customerId && s.Id > afterId)
    .OrderBy(s => s.Id)
    .Take(50)
    .Select(s => new ShipmentRow(
        s.Id, s.Reference, s.Status,
        s.Parcels.Count(),
        s.Charges.Sum(c => c.Amount),
        s.TrackingEvents.OrderByDescending(e => e.At)
            .Select(e => e.Description).FirstOrDefault()))
    .ToListAsync(ct);

// All environments: an unconfigured multi-collection query is a bug
options.ConfigureWarnings(w => w.Throw(RelationalEventId.MultipleCollectionIncludeWarning));
```

2. **Use split queries for detail screens that really need several collections.** `AsSplitQuery()` sends one SELECT for the shipments, then one for each collection. That is 6 queries and about 400 + 400 × 28 = 11,600 rows, not 2.1 million. Set it on each query, not for the whole app (see the follow-up).
3. **Use separate round trips when the collections change at different times or have different filters.** Examples:
   - charges from a billing cache;
   - documents loaded only when a tab opens;
   - tracking events with their own pages.

   Load the page of shipment IDs. Then query each collection with `WHERE ShipmentId IN (...)`. EF Core 10 turns a list parameter into separate single parameters. It pads the list, so the database does not keep too many different query plans.
4. **Make pages before you join.** `Take(50)` with keyset paging (continue after the last key) limits the parent rows. Without it, every method still has no limit.
5. **Safety rule.** Make the warning throw, as in the code. Then the next unconfigured query with several collections fails in CI (the automatic build and test). Track rows read per request and response size in Application Insights.

**3. Key trade-offs**

| Strategy | Wins when | Costs |
| --- | --- | --- |
| Single query | There is one collection, or only single-item links, or the database is far away | Rows multiply with collections at the same level. Wide parent columns repeat. |
| Split query | A detail screen needs several collections at the same level | One round trip per collection. Results are held in memory unless MARS (several result sets on one connection) is on. The queries may see different data. |
| Projection | List and read endpoints | You must maintain DTOs. EF does not track the results. |
| Separate round trips | Collections have their own filters, pages or cache | More code. You control the order and consistency. |

#### Follow-up question and quick answer

> **Follow-up:** Why not make split queries the default for the whole context, and stop thinking about it?
>
> **Quick answer:** A global default turns every read with several collections into several statements. Learn says these may not agree with each other unless you wrap them in a serializable or snapshot transaction (strict isolation levels). That turns a speed fix into a correctness risk for every group of records with rules, as in [Q453](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale), so choose per query and make the warning throw.

> 🔗 **Go deeper:** [Scaling the data tier: where the real limits live](#services-scale/h-scaling-the-data-tier-where-the-real-limits-live) · [Reading execution plans](#db-execution-plans)

### Q453. Split queries tear order totals during an on-sale

> **Scenario.** A ticket site turned on split queries everywhere to stop cartesian explosions. During a ticket sale, about 1 in 5,000 order screens shows lines that do not add up to the order total. What consistency risk did split queries add? How do you limit it without going back?

> **The idea:** A **split query** is several statements. Data can change between them, so the parts may not agree.

#### Architectural answer

**1. Root cause / core challenge**

A split query is several SQL statements, not one. The header SELECT runs and EF holds its results. Then the lines SELECT runs on the next round trip.

Learn is clear. Most databases keep one query consistent, but "no such guarantees exist for multiple queries". If data changes between them, the result can disagree with itself. A serializable or snapshot transaction reduces this.

During a ticket sale, orders change all the time. Seat holds expire, fees are worked out again, and lines are added or removed. Suppose one of those writes commits between the two statements. Then the screen shows a header from one moment and lines from another.

Each write is atomic (all or nothing), so the data in the database is correct. Only the read is mixed. The gap is one round trip plus the time to hold the first result. The gap grows under load, so the error rate rises during sales.

**Read committed snapshot does not save you.** RCSI (read committed snapshot isolation) is on by default in Azure SQL Database. But it is consistent only for **each statement**. Each SELECT sees data as it was when that SELECT started. Only `SNAPSHOT` isolation gives one moment in time for the whole transaction.

EF Core 10 fixed a different split-query bug (wrong ordering with `Skip`/`Take`), not this one.

```mermaid
sequenceDiagram
    participant API as Order API
    participant DB as Azure SQL Database
    participant W as Checkout writer
    API->>DB: SELECT order header, total as of T1
    DB-->>API: header buffered
    W->>DB: release seat, update lines and total, commit
    API->>DB: SELECT order lines, as of T2
    DB-->>API: lines after the change
    Note over API: header and lines from different moments
```

To prove it:

- Log the header's `rowversion` (a number that changes on each update) with both reads. On wrong screens, it changes between the two dependency times in Application Insights.
- Repeat the bug in an integration test. Commit a line change from a second connection between the two statements.

**2. Production architectural fix**

1. **Protect the order paths now with `AsSingleQuery()`.** Header plus lines is only one collection, so the rows cannot multiply. Learn confirms that a setting on one query overrides the global default. If the screen also shows payments, select the payment totals as single values. Do not add a second collection.
2. **If a split read with several collections must stay, run it in a snapshot transaction.** Wrap it in the execution strategy (EF's retry handler). Otherwise a retrying strategy rejects your own transactions. Snapshot needs `ALLOW_SNAPSHOT_ISOLATION ON`. Check `snapshot_isolation_state_desc` in `sys.databases`. Do not just assume it is on. A read-only snapshot transaction has no update conflicts (error 3960 is for writes). But it keeps old row versions while it runs, so keep it short.

```csharp
// Shape only: check the current docs
var strategy = db.Database.CreateExecutionStrategy();
var order = await strategy.ExecuteAsync(async () =>
{
    await using var tx = await db.Database
        .BeginTransactionAsync(IsolationLevel.Snapshot, ct);
    var o = await db.Orders.AsNoTracking()
        .Where(x => x.Id == orderId)
        .Include(x => x.Lines)
        .Include(x => x.Payments)
        .AsSplitQuery()
        .SingleAsync(ct);
    await tx.CommitAsync(ct);
    return o;
});
```

3. **Make the rule easy to check.** Every write to lines must also update the header's `rowversion` in the same transaction. On read, check the version again, or add up the lines again. If they disagree, retry the read once.
4. **Keep the global split default** for catalogue and reporting paths, where a mixed read does no harm. Some data has rules that must always hold (orders, invoices, refunds). Give each one a reviewed helper that reads consistently.
5. **Safety rules.**
   - Send an `order_total_mismatch` metric from the API when lines do not add up to the total. Alert on any value above zero.
   - Keep the test with a second writer in CI.
   - Confirm that nothing was charged from a wrong screen. Take the price from the order on the server, never from the screen.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| `AsSingleQuery` on order paths | One statement, so it is consistent by design | Rows multiply again if someone adds a second collection |
| Snapshot transaction | Keeps split queries, with one moment in time | The version store (saved old rows) grows. Needs the database option and execution-strategy code. |
| Serializable | Consistent | It locks ranges of rows, which blocks checkout writes during the sale. Wrong here. |
| Version check and retry | Finds any mixed read | An extra read and more code. You still need a fallback. |

#### Follow-up question and quick answer

> **Follow-up:** RCSI is already on in Azure SQL Database. Is that not a snapshot already?
>
> **Quick answer:** It is a snapshot for each statement, not for each transaction. Under RCSI, each SELECT sees committed data as it was when it started, so two SELECTs can see two different moments. Only `SNAPSHOT` isolation, which needs `ALLOW_SNAPSHOT_ISOLATION`, fixes every statement in the transaction to the moment it began.

> 🔗 **Go deeper:** [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) · [.NET: explicit isolation and safe retries](#db-concurrency/h-8-net-explicit-isolation-and-safe-retries) · [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models)

### Q454. Fifty thousand tracked entities to build DTOs

> **Scenario.** A telecom's customer search endpoint loads 50,000 tracked entities per request, only to copy them into DTOs (simple data objects). The API uses 1.8 GB of memory a minute and runs at 85% CPU, while Azure SQL is at 20%. Where is the real cost, and which tracking and projection changes do you make?

> **The idea:** A **tracked** entity is watched for changes, which costs memory and CPU. If you only read, select just the fields you need.

#### Architectural answer

**1. Root cause / core challenge**

The database has finished its work. The API is doing all the rest. Azure SQL is at 20% and the API is at 85% CPU. So the cost is in building objects, change tracking (watching them for edits), mapping and serialisation. Learn lists what a tracking query does for every row:

- **A lookup and insert in the identity map.** EF keeps a dictionary of tracked objects and checks it for every row.
- **A saved copy of every entity.** `SaveChanges` compares against it later. This roughly doubles the memory per row, and making it costs CPU.
- **Linking (fix-up)** between the loaded entities.

Then the code throws all of this away to build DTOs. It also read every column, not only the ones the DTOs use.

Learn's own tests show the same direction:

- For 10 blogs with 20 posts each, no-tracking used about 233 KB of memory. Tracking used 380 KB.
- In a second test, selecting one column used about 252 KB. Loading full tracked entities used roughly 1.3 MB.

Now scale that to 50,000 rows (illustrative):

- 1.8 GB a minute is 30 MB a second.
- At two searches a second, that is about 15 MB per request.
- That is about 300 bytes per row.

That is believable for an entity, its saved copy and its tracking entry. Large arrays add more. A `List<T>` of 50,000 references is about 400 KB. That is above the 85,000-byte large object heap (LOH, memory for big objects) limit. So it adds LOH churn too, as in [Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads).

The bigger question is why a search returns 50,000 rows at all. No user reads 50,000 customers.

To prove it:

- Run `dotnet-counters monitor --counters System.Runtime,Microsoft.EntityFrameworkCore -p <PID>` under load. Watch how fast `dotnet.gc.heap.total_allocated` grows, `dotnet.gc.collections` for each generation, and queries per second.
- Run `dotnet-trace` with a memory allocation sampling profile. The types using most memory will be EF tracking entries and your entities, not SQL client buffers.
- In Application Insights, SQL dependency time is a small part of request time.

**2. Production architectural fix**

1. **Limit the result in the database.** Add `Take(pageSize)` with keyset paging and a maximum page size. Return a "more results" token, not 50,000 rows. This step alone cuts memory use hugely.
2. **Select the DTO directly inside the query.** Learn says EF does not track a projection that contains no entities. The SQL selects only the columns you ask for. This removes tracking, saved copies and the mapping step together.
3. **If you still need entities only for reading, use `AsNoTracking()`.** Sometimes many rows point to the same parent (thousands of customers on one tariff). If you want one shared object, use `AsNoTrackingWithIdentityResolution()`. Learn says it uses a separate change tracker and throws it away after reading the results. So it removes duplicates without tracking. It costs more than plain no-tracking, so use it only where duplicates matter.
4. **Make no-tracking the default for reads.** Register a query context with `UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking)`. Add `AsTracking()` on the few paths that update data.
5. **If someone really needs a full export, stream it.** Move it to a background export job. The job uses `AsAsyncEnumerable()` and writes to Blob Storage, not through the search endpoint.
6. **Safety rules.** Add a BenchmarkDotNet test with `MemoryDiagnoser` on the search query. Fail the build if bytes per call get worse. Run a load test that records memory use per request. Alert on the rate of Gen2 collections (the most costly clean-up).

```csharp
// Before: 50,000 tracked entities, every column, then mapped in memory
var dtos = (await db.Customers.Where(filter).ToListAsync(ct))
    .Select(c => new CustomerHit(c.Id, c.Name, c.Msisdn, c.Plan.Name))
    .ToList();

// After (shape only): bounded, projected, untracked by construction
var hits = await db.Customers
    .Where(filter).Where(c => c.Id > afterId)
    .OrderBy(c => c.Id)
    .Take(50)
    .Select(c => new CustomerHit(c.Id, c.Name, c.Msisdn, c.Plan.Name))
    .ToListAsync(ct);
```

**3. Key trade-offs**

- **Pages change the API contract.** Clients that expected "all results" need a token, and maybe a separate export path.
- **Projections are for reading only.** You cannot save them back. Keep writes on tracked entities, loaded by key.
- **Plain `AsNoTracking()`** creates copies of repeated parents. That costs memory. If code compares object references, it can also give wrong results. Identity resolution fixes that for a little more CPU.
- **Keyset paging** needs a stable, indexed sort key. Free user sorting needs a matching index or a search service.

#### Follow-up question and quick answer

> **Follow-up:** Would compiled queries lower the CPU use?
>
> **Quick answer:** Hardly. Learn says compiled queries skip the query cache lookup. That lookup is tiny compared with building and tracking 50,000 rows. Check the EF Core `compiled_query_cache_hits` and `compiled_query_cache_misses` metrics. If the hit rate is already close to 100%, compiling is not your cost. The query shape and row count are.

> 🔗 **Go deeper:** [Scaling the data tier: where the real limits live](#services-scale/h-scaling-the-data-tier-where-the-real-limits-live) · [The four signals at a glance](#sre-pillars/h-the-four-signals-at-a-glance)

### Q455. Entities on the wire and a serialiser that queries

> **Scenario.** An online learning platform returns EF Core entities directly from its endpoints. While building JSON, System.Text.Json follows lazy-loaded links. This runs 3,000 queries per course page and sometimes fails on a loop of references. What is the root cause? What contract do you put between the data model and the response?

> **The idea:** Returning database entities lets the serialiser decide which queries run. Return your own simple response objects instead.

#### Architectural answer

**1. Root cause / core challenge**

There is no contract (agreed response format). The response is whatever the entity objects happen to contain. So the serialiser now decides which queries run.

- **The serialiser starts the queries.** System.Text.Json reads every public property. On a lazy-loading proxy, it reads `Course.Modules`, then `Module.Lessons`, then `Lesson.Author.Courses`. Each read runs a query. The `DbContext` is still alive while the response is written, so nothing stops it. Each load blocks the thread, and EF Core 8 notes say lazy loading has no async form. So a 3,000-query page also blocks a thread for 3,000 round trips. This is the pattern in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool).
- **Linking creates loops.** EF Core links both ends of a relationship. A lesson points back to its module, and the module points to its lessons. Learn shows System.Text.Json throwing "A possible object cycle was detected" for exactly this. It happens only sometimes, because the loop appears only when both ends are loaded.
- **The response exposes the database design.** Any new navigation or column is sent to clients automatically. That includes internal fields such as instructor emails or marking keys. This is excessive data exposure (showing more than needed). Also, renaming a column breaks the API.

To prove it, count SQL dependencies per request for the course endpoint in Application Insights. Then log `CoreEventId.NavigationLazyLoading`. The navigations it names will match the JSON property path the serialiser was following.

**2. Production architectural fix**

1. **Reduce the harm.** On the affected endpoints, set `db.ChangeTracker.LazyLoadingEnabled = false` before returning. Learn says it is `true` by default and controls whether navigations load on first use. Then the serialiser writes only what was already loaded. Add `ReferenceHandler.IgnoreCycles` as a short-term fix. But know that Learn says it loses data silently.
2. **Define response contracts.** Create versioned records for each endpoint, such as `CourseView`, `ModuleSummary` and `LessonLink`. Keep them flat or shallow, with no links back, so loops cannot exist. Learn's minimal API guide gives these reasons for a DTO:
   - stop over-posting (clients setting fields they should not);
   - hide properties clients should not see;
   - make the response smaller;
   - flatten nested objects.
3. **Fill the contracts with a `Select` projection in the query,** not by mapping loaded entities. Learn says projections with no entities are not tracked and fetch only the needed columns. One or two statements replace 3,000.
4. **Use separate input models too.** Bind requests to command DTOs, never to entities. Then a client cannot set `IsPublished` or `InstructorId` by adding a field.
5. **Turn off lazy loading for the whole app** when the endpoints return contracts. You can generate the JSON code for the contracts with a System.Text.Json source-generated context. This helps with trimming (removing unused code) and start-up time (shape only — check the current docs).
6. **Safety rules.**
   - Add an architecture test. It fails if any endpoint's declared response type is in the EF model's entity namespace.
   - Make `NavigationLazyLoading` throw in the integration-test host.
   - Add a contract snapshot test. Then any change to a response shows up as a reviewed difference.

```mermaid
flowchart LR
  A["EF Core entities<br/>persistence model"] -->|"Select projection<br/>in the query"| B["Response contracts<br/>versioned records"]
  B -->|"System.Text.Json<br/>no navigation walk"| C["HTTP response"]
  D["Request DTOs"] -->|"explicit mapping"| A
  A -.->|"blocked by<br/>architecture test"| C
```

**3. Key trade-offs**

- **More types.** Each endpoint has contracts and projections to maintain. That cost buys you separation: the database can change without breaking clients.
- **`ReferenceHandler.Preserve`** keeps loops but writes `$id` and `$ref` fields that most clients do not understand. **`IgnoreCycles`** writes `null` and loses data silently. Both only treat the symptom, and the 3,000 queries stay.
- **`[JsonIgnore]` on navigations** puts response rules on the database model. It breaks the next time someone adds a navigation.
- **Shallow contracts** may need a second call for deeper data. Offer clear sub-resources (separate URLs), not one giant response.

#### Follow-up question and quick answer

> **Follow-up:** A team lead says DTOs are just extra code. Why not keep entities and set `ReferenceHandler.IgnoreCycles` for the whole app?
>
> **Quick answer:** It stops the exception, but the serialiser still follows lazy links, so the 3,000 queries and blocked threads stay. Learn also says it silently drops data, and your database design stays your public API, including any column you add later. The DTO is the contract that you version and review.

> 🔗 **Go deeper:** [Mass assignment and property-level authorisation](#sec-owasp-web-api/h-3-mass-assignment-and-property-level-authorisation) · [Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones)

### Q456. Compiled queries for six hot search queries

> **Scenario.** A travel search API runs at 4,000 RPS. It spends 30% of its CPU building queries inside EF Core, not waiting on SQL, mostly in six busy queries. When do compiled queries pay off? What can they not express? How would you prove the gain before rollout?

> **The idea:** A **compiled query** saves only part of EF's work per call. Measure where the time goes before you use it.

#### Architectural answer

**1. Root cause / core challenge**

"30% inside EF" is not one cost. It is several costs, and compiled queries remove only one. On every run, EF does three things:

- **Find the cached query.** EF caches translated queries by the shape of the expression tree (the query held as data). Learn says EF must still compare your tree, part by part, with the cached trees before it can reuse one. A compiled query skips that lookup and the step that pulls out the parameters.
- **Translate the tree to SQL.** This happens only when the cache has no match (a cache miss). If the hit rate (share of matches) is below 100%, you have a different problem: repeated translation, as in [Q457](#sa-m10/h-q457-literal-constants-defeat-the-query-cache).
- **Build objects and track them.** EF builds objects from rows. For tracked queries, it also saves a copy of each. Compiled queries do not change this at all.

Learn's own test shows the size of the saving:

- One row: about 564 µs compiled against 672 µs normal.
- Ten rows: 645 µs against 710 µs.

The gain is real but small. It shrinks as more rows come back, and grows when the query is more complex.

How to prove where the CPU goes:

- Run `dotnet counters monitor --counters Microsoft.EntityFrameworkCore`. The older Query Cache Hit Rate should be 100% under steady load. On EF Core 9 and later, the `Microsoft.EntityFrameworkCore` meter also shows `compiled_query_cache_hits` and `compiled_query_cache_misses`.
- Take a CPU profile with `dotnet-trace` at peak load. Put the EF method calls into three groups: cache lookup and reading parameters, building objects, and change tracking. Compiled queries help only if the first group is large.

**2. Production architectural fix**

1. **Take the cheaper gains first.**
   - Use `AsNoTracking` or DTO projections on search queries that only read.
   - Turn on `AddDbContextPool` (reuse context objects). Learn says pooling can matter a lot for fast, low-delay apps. Set `poolSize` (default 1024) to match the number of requests at the same time.
   - Profile again before you compile anything.
2. **Compile only the six, if the lookup group is still large.** Keep each delegate (saved method) in a `static readonly` field. Learn says the delegate is thread-safe and can run at the same time on different context objects.
3. **Know what compiled queries cannot do.**
   - **One model only.** You cannot use them where objects of the same context type use different models.
   - **Simple single-value parameters only.** Learn says you cannot read members or call methods on an object. So pass `route` and `day`, not a `search` object.
   - **No building at run time.** The shape is fixed when you compile it. Optional filters need either a few fixed versions or no compiling.
   - **No adding afterwards.** The delegate returns results. Any `Where` or `OrderBy` you add after the call runs in memory.
   - **They are not precompiled queries.** The precompiled queries in EF 9 and 10, generated as C# interceptors, are a different feature. Learn calls them highly experimental and not ready for production.
4. **Prove the gain in three steps.**
   - **Small test:** compare each query with BenchmarkDotNet on data like production. Learn notes it measures one thread only, so it cannot replace a load test.
   - **Large test:** run Azure Load Testing at 4,000 RPS (requests per second), before and after. Compare CPU per 1,000 requests, p99 (the delay that 99% are below) and the profile groups.
   - **Canary (small trial release):** turn it on with a feature flag on one replica (running copy). Compare its CPU per request with the other replicas.
5. **Safety rule.** Test that each compiled query returns the same rows as the normal LINQ version. Track CPU per request as an SLO (target level of service).

```csharp
// Shape only: pattern from Learn's compiled-queries sample
private static readonly Func<SearchContext, string, DateOnly, int, IAsyncEnumerable<FareDto>>
    FaresByRoute = EF.CompileAsyncQuery(
        (SearchContext db, string route, DateOnly day, int take) =>
            db.Fares
              .Where(f => f.RouteCode == route && f.Day == day)
              .OrderBy(f => f.Price)
              .Take(take)
              .Select(f => new FareDto(f.Id, f.Carrier, f.Price)));

await foreach (var fare in FaresByRoute(db, route, day, 50).WithCancellation(ct))
    results.Add(fare);
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| No-tracking and projection | Removes saved copies and identity work | Must not be used where you save changes later |
| Context pooling | Context setup is paid only once | State must be reset, and `OnConfiguring` runs only once |
| Compiled queries | Skips the cache lookup | A second query style to maintain, fixed shapes and single-value parameters only |
| Precompiled queries | No translation at start-up | Experimental: not for production today |

#### Follow-up question and quick answer

> **Follow-up:** The profile shows that building objects, not the cache lookup, takes the most time. Do you move the six queries to Dapper?
>
> **Quick answer:** Maybe, but measure it the same way first. Return small DTOs with no tracking and profile again, because most object-building cost comes from wide entities. If plain mapping is still the biggest cost, move only those six read paths to Dapper. Keep EF for writes, and prove the gain with the same three tests.

> 🔗 **Go deeper:** [Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing)

### Q457. Literal constants defeat the query cache

> **Scenario.** A property website builds its search filter from 30 optional fields, with fixed values written into expression trees. EF Core's query cache almost never hits, translation runs on almost every request, and CPU is at 75%. The team proposes compiled queries everywhere. Why will that not help? How do you restructure the query building?

> **The idea:** EF reuses a translation when the query has the same shape. Fixed values built into the query make each one look new.

#### Architectural answer

**1. Root cause / core challenge**

EF caches translated queries by the shape of the expression tree. A fixed value (constant node) is part of that shape. With `Expression.Constant(minPrice)`, every price makes a new tree. That means a cache miss and a full translation. Learn calls this "a frequent mistake when dynamically building expression trees".

The harm spreads in two directions:

- **Inside EF.** EF's internal `IMemoryCache` has a default size limit of 10240. Each compiled query counts as 10, so it holds about 1,000 entries. Learn warns that queries with constants "continuously pollute" it. They push out good queries too.
- **In Azure SQL.** The fixed values go into the SQL text. So the server will likely make a new plan for most statements. The plan cache fills with plans used only once.

Compiled queries will not help. Learn says you cannot use them with queries built at run time. A compiled delegate has one shape, fixed when it is compiled. And 30 optional filters give up to 2^30 shapes. Also, compiled queries only remove the cost of a cache **hit**. This app's problem is that it misses.

To prove it:

- Watch the EF Core metrics (`microsoft.entityframeworkcore.compiled_query_cache_hits` and `..._misses` on EF Core 9 and later). The hit rate should reach 100% soon after start-up. Here it stays near zero.
- Query Store (SQL's query history) shows thousands of `sys.query_store_query` rows with the same `query_hash`.
- A CPU profile shows that translation, not waiting for SQL, takes the most time.

```mermaid
flowchart LR
    A["Filter value 450000"] --> B{"How is it put<br/>in the tree?"}
    B -->|"Expression.Constant"| C["New tree shape"]
    C --> D["Cache miss:<br/>translate again"]
    D --> E["New SQL text:<br/>new server plan"]
    B -->|"Captured variable"| F["Same tree shape"]
    F --> G["Cache hit:<br/>reuse SQL"]
    G --> H["Same parameterised SQL:<br/>plan reused"]
```

**2. Production architectural fix**

1. **Use closures (captured variables), not constants.** Apply each filter with a normal `Where` that uses a local variable. EF turns captured variables into parameters. So the value changes but the shape does not. If you really need the Expression API, use Learn's pattern. Take the body of `() => value` instead of a constant node. Or, on EF 9 and later, wrap the value in `EF.Parameter(...)`. Check either one with the hit-rate metric.
2. **Apply filters in one fixed order.** Then the same set of active filters always gives the same tree. The number of shapes is just the number of filter combinations users really choose.
3. **Let EF 10 handle multi-selects.** On EF 10, `types.Contains(l.Type)` uses one single parameter per value by default. It pads the list to reduce the number of different SQL texts. The SQL changes only when the list moves to a new size group. Do not wrap lists from users in `EF.Constant`.
4. **Do not merge everything into one catch-all condition.** You could write `(@p IS NULL OR col = @p)` for all 30 filters. That gives one EF shape. But it gives Azure SQL a single plan that is good for nobody. A few hundred well-planned shapes are better than one bad one.
5. **Make the cache bigger only as the last step.** If the real shapes are still more than about 1,000, raise the limit with `UseMemoryCache`.
6. **Safety rules.**
   - Add a unit test that runs the query builder with two different values. It checks that `ToQueryString()` returns the same SQL.
   - Alert if the hit rate stays below 99% for 15 minutes after warm-up.

```csharp
IQueryable<Listing> q = db.Listings.AsNoTracking();
if (f.MinPrice is decimal min)  q = q.Where(l => l.Price >= min);     // parameter
if (f.MaxPrice is decimal max)  q = q.Where(l => l.Price <= max);
if (f.MinBeds is int beds)      q = q.Where(l => l.Bedrooms >= beds);
if (f.Types is { Length: > 0 } types)
                                q = q.Where(l => types.Contains(l.Type));
// ...the remaining filters, always in this order
return await q.OrderBy(l => l.Price).ThenBy(l => l.Id)
              .Select(l => new ListingCard(l.Id, l.Title, l.Price))
              .Take(50).ToListAsync(ct);
```

**3. Key trade-offs**

- **Parameterised shapes** fix both caches. But one plan per shape can be wrong for uneven data (parameter sniffing: a plan built for one value is reused for others). Watch Query Store.
- **A constant on purpose** (`EF.Constant`) can give a better plan for a filter with few values, such as yes/no. The cost is a second shape.
- **A catch-all condition** gives the fewest shapes and the worst plans. Use `OPTION (RECOMPILE)` only for rare, costly searches.
- **A bigger EF cache** uses memory on every replica. It is a last step, not a fix.

#### Follow-up question and quick answer

> **Follow-up:** CPU drops to 30%. But Query Store now shows one search plan that is fast for most users and very slow for "any price in London". What do you do now?
>
> **Quick answer:** That is parameter sniffing on a parameterised shape. Give the unusual case its own shape, for example a separate branch when no price filter is set, or add `OPTION (RECOMPILE)` to only that rare shape. Force a known good plan in Query Store while you fix the index.

> 🔗 **Go deeper:** [From SQL text to a cached plan](#db-execution-plans/h-from-sql-text-to-a-cached-plan) · [Parameter sniffing fixes, ranked](#db-execution-plans/h-parameter-sniffing-fixes-ranked)

### Q458. Fourteen-second model build on every new replica

> **Scenario.** A pensions provider's EF Core model has 900 entities. After every scale-out on Azure Container Apps, the first request takes 14 s to build it. So first users on each new copy time out. Do you use a compiled model, precompiled queries or a warm-up check? What discipline does each need in the build?

> **The idea:** EF builds its model when first needed, so the first user waits. Do that work at build time or before taking traffic.

#### Architectural answer

**1. Root cause / core challenge**

Two facts combine badly.

- **EF builds the model only when it is first needed.** Learn says creating a `DbContext` does not build the model. The first query or `Add` does. So the first customer request pays the 14 seconds. Each query shape also pays its own translation cost the first time.
- **The replica says it is ready too early.** You may enable ingress (incoming traffic) without defining probes (health checks). Then Container Apps adds default startup, liveness and readiness probes. All three are **TCP** checks (can a connection open?) on the ingress port. A TCP check passes as soon as Kestrel (the .NET web server) listens. So traffic arrives before the model is built. A burst of first requests all wait for the build.

This is an availability bug. The ready signal does not mean the app is ready. The model size explains why the build takes 14 seconds. It does not explain why customers wait for it.

To prove it:

- Log the time of "Now listening". Then turn on EF's model-building log and compare the two times.
- In Application Insights, filter for requests in each replica's first 30 seconds. Their p99 jumps by about 14 seconds.
- Check the app's probe settings in the portal. The probes are TCP.

**2. Production architectural fix**

1. **Now: a warm-up check and real probes.** These need no build change.
   - Add an `IHostedService` (code that runs at start) that opens a scope and runs one cheap query for each context. That builds the model. It can also run each busy query once, which fills the query cache.
   - Learn says the `StartAsync` method of hosted services runs before the server starts. So Kestrel does not listen until warm-up finishes. [Q447](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10) explains why this belongs in `StartAsync`, not in a `BackgroundService`.
   - Replace the TCP probes with HTTP probes. Point the readiness probe at `/healthz/ready`. It returns 503 until the warm-up flag is set.
   - Make the startup probe's `periodSeconds` times `failureThreshold` much more than 14 seconds. Then a slow start does not get the replica restarted.
2. **Then: a compiled model (model code made at build time).** Learn recommends it for models with hundreds to thousands of entity types. 900 fits.
   - Run `dotnet ef dbcontext optimize`. From EF 9, EF finds the compiled model automatically when it is in the same assembly (compiled file) as the context.
   - Measure start-up before and after on the same SKU.
3. **Precompiled queries: not yet.** Learn calls NativeAOT and query precompilation highly experimental. It advises against using them in production.
4. **Scale-out rules.** Even a warmed replica takes seconds to join. Set a minimum number of replicas and scale limits so new replicas arrive before the current ones are full.

```csharp
// Shape only — check the current docs
public sealed class EfWarmup(IServiceScopeFactory scopes, WarmupState state) : IHostedService
{
    public async Task StartAsync(CancellationToken ct)
    {
        await using var scope = scopes.CreateAsyncScope();
        var db = scope.ServiceProvider.GetRequiredService<PensionsContext>();
        await db.Members.AsNoTracking().AnyAsync(ct);   // forces the model build
        // run each hot query once with harmless parameters
        state.Ready = true;                             // /healthz/ready -> 200
    }
    public Task StopAsync(CancellationToken ct) => Task.CompletedTask;
}
```

**3. Key trade-offs: the discipline each option imposes**

| Option | What it buys | Build discipline |
| --- | --- | --- |
| Warm-up and HTTP probes | No customer waits for the build | No build change. Keep the warm-up list and probe time limit up to date. Adding capacity is about 14 s slower |
| Compiled model | Faster model start-up | Learn says you must generate it again whenever the model or its settings change. So add a CI step that runs `optimize` and fails on `git diff`. Learn lists these as not supported: global query filters, value converters that use private methods, and custom `IModelCacheKeyFactory`. Check soft-delete and tenant (customer) filters first |
| MSBuild auto-generation | No manual step | Learn marks it experimental. `EFOptimizeContext` is for EF 9 and 10 only and is removed in EF 11 |
| Precompiled queries | No translation at start-up | Experimental. Any source change makes the interceptors invalid, and queries built at run time are not supported |

#### Follow-up question and quick answer

> **Follow-up:** The model uses a global soft-delete filter on 200 entities. Does that stop you using the compiled model?
>
> **Quick answer:** Learn's list of limits says compiled models do not support global query filters, and the EF issue to generate them is still open. So test it on a branch before you promise anything. If it does not work, keep the warm-up check, which already protects customers, and treat the compiled model as a later improvement, not something you depend on.

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q459. Injected ORDER BY in a grants portal

> **Scenario.** A government grants website lets users sort by any column. It builds ORDER BY by inserting text into `FromSqlRaw`. A security tester pulls out other applicants' records. Why did the team's parameterised filters not protect them? How do you support changing sort order safely?

> **The idea:** Parameters protect **values**, not column names or sort direction. Text pasted into SQL can change the query itself.

#### Architectural answer

**1. Root cause / core challenge**

Parameters protect **values** only. They cannot replace names or keywords. Learn says databases do not allow column names, or any other part of the schema (database design), to be parameters.

So the team correctly used parameters for the `WHERE` values. Then they built the sort column and direction with C# string interpolation (putting values into text).

`FromSqlRaw` takes a plain `string`. The text is built before EF sees it. So whatever the user sends becomes part of the SQL. `FromSql` and `FromSqlInterpolated` take a `FormattableString` and turn each gap into a `DbParameter`. Even they cannot make a column name safe, because a parameter in that place is not valid SQL.

The `ORDER BY` part accepts expressions, not only column names. An attacker who controls it can make the sort order depend on hidden data. Then they read that data back a little at a time. With some drivers and permissions, they may do worse.

The second fault was where customer separation lived. "Only my applications" existed only in the query text. The database login could read every applicant's rows.

To find how far it went:

- Find `sort` values in App Service or Application Gateway logs that are not real column keys.
- Check Azure SQL auditing for unusual statements.
- Check whether Microsoft Defender for SQL raised SQL injection alerts.
- Work out which records were exposed. The data protection response needs this.

**2. Production architectural fix**

1. **Contain it within hours.**
   - Hotfix the endpoint. Reject any sort key outside the known list with 400.
   - Keep the logs and involve the data protection officer. Exposed applicant data is a personal data breach. The UK GDPR 72-hour deadline for reporting may apply.
2. **Remove raw SQL from sorting.** Use LINQ with an allow-list (a list of permitted values). It maps public sort keys to expressions. Make the direction an enum (a fixed set of values), not a string. Always add `Id` as a second sort key, so pages stay stable.
3. **If raw SQL must stay,** for example a table-valued function (a function that returns rows), use `FromSql` with `{value}` gaps for values. Then add `OrderBy` in LINQ on top. Learn shows that EF wraps your SQL as a subquery. If a name must appear in the SQL text, take it from your allow-list. Never copy the user's text.
4. **A second layer of defence in Azure SQL.**
   - Add row-level security (the database filters rows) on applicant rows, based on `SESSION_CONTEXT`. The app sets it with `sp_set_session_context` and `@read_only = 1`, so later SQL on that connection cannot change it. Then an injected query sees only the caller's rows.
   - Give the app login least privilege (only the rights it needs). No DDL (changes to database design), and access to only the objects it needs.
5. **Safety rules.**
   - EF 10 includes an analyser (a build-time code check) that warns about joining strings inside raw SQL methods. Treat the warning as an error. Check whether it also catches your interpolation pattern.
   - Ban `FromSqlRaw` and `ExecuteSqlRaw` with a banned-API analyser. Allow only reviewed exceptions.
   - Add a test that sends unknown sort keys and expects 400.

```csharp
// Shape only — check the current docs
static readonly Dictionary<string, Expression<Func<Application, object>>> Sorts =
    new(StringComparer.OrdinalIgnoreCase)
    {
        ["submitted"] = a => a.SubmittedOn,
        ["amount"]    = a => a.AmountRequested,
        ["status"]    = a => a.Status,
    };

if (!Sorts.TryGetValue(req.Sort, out var key)) return Results.BadRequest();

var mine    = db.Applications.Where(a => a.ApplicantId == userId);   // parameterised
var ordered = req.Dir == SortDir.Desc ? mine.OrderByDescending(key) : mine.OrderBy(key);
var page    = await ordered.ThenBy(a => a.Id)
                           .Skip(req.Skip).Take(req.Take)
                           .Select(a => new ApplicationRow(a.Id, a.Title, a.Status))
                           .ToListAsync(ct);
```

**3. Key trade-offs**

- **An allow-list** means the product team must decide which columns users can sort. That is good. Learn warns that letting users pick any column can expose data or hit columns with no index.
- **`EF.Property<object>(a, name)`** with a name from the allow-list is shorter. But the compiler checks less. Keep the allow-list either way.
- **Row-level security** adds a condition to every query, and you must test its effect on query plans. But it is the control that still works when the app fails.
- **A WAF** (web application firewall) can spot probing. It cannot be the fix, because to a WAF a sort key is just normal text.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep `FromSqlRaw` and put the column name inside `QUOTENAME`?
>
> **Quick answer:** Quoting stops a user breaking out of the name. But they can still sort by any column, including ones they should not see or that have no index. An allow-list states what the product intends and can be tested. Quoting is at most a second layer behind it.

> 🔗 **Go deeper:** [Injection: when data becomes code](#sec-owasp-web-api/h-4-injection-when-data-becomes-code)

## Connection pooling, DbContext lifetimes and outbound HTTP (Q460–Q467)

A **connection pool** keeps database connections open for reuse. A **DbContext** is EF Core's short-lived working session.

### Q460. Anti-cheat call inside a transaction drains the pool

> **Scenario.** A game company's leaderboard API gets connection pool timeouts at 1,500 RPS while Azure SQL shows 40% CPU and few active requests. Each request opens a transaction, then waits 300 ms for an anti-cheat API before committing. Why is the pool, not the database, the limit, and what do you change?

> **The idea:** A transaction holds one connection until it ends. Waiting on another service inside it keeps that connection unused but taken.

#### Architectural answer

**1. Root cause / core challenge**

A transaction stays on one physical connection. That connection cannot go back to the pool until you commit or roll back. Normally EF opens a connection just before each operation and closes it right after, to hold it as briefly as possible (Learn).

Your own transaction stops that. The request holds a pooled connection, and its locks, for the whole 300 ms in which the database does nothing.

Little's law (items in progress = arrival rate × time each takes) gives the size of the problem:

- 1,500 requests a second × about 0.31 s of holding time.
- That is about 465 connections in use at the same time, across all instances.

In SqlClient, `Max Pool Size` defaults to 100 per pool, per process. With four replicas (illustrative), the most you can have is 400. Requests wait inside `OpenAsync`. After `Connect Timeout` (15 s by default) they fail with pool timeouts.

Azure SQL looks healthy because the sessions are idle. They are sleeping with an open transaction. They use no CPU and do not count as active requests. But their locks still block other writes to the same leaderboard rows. Slow anti-cheat calls make all of this worse.

To prove it:

- `dotnet-counters` on `Microsoft.Data.SqlClient.EventSource` shows `number-of-free-connections` at 0. It shows `active-soft-connects` stuck at about 100 per replica.
- `sys.dm_exec_sessions` shows hundreds of sessions with status `sleeping` and `open_transaction_count > 0`.
- Traces show the anti-cheat HTTP call inside the transaction.

```mermaid
sequenceDiagram
    participant API as Leaderboard API
    participant Pool as SqlClient pool
    participant DB as Azure SQL
    participant AC as Anti-cheat API
    API->>Pool: OpenAsync, take connection
    API->>DB: BEGIN TRAN and write score
    API->>AC: Check submission
    Note over Pool,DB: 300 ms idle, connection and locks held
    AC-->>API: Verdict
    API->>DB: COMMIT
    API->>Pool: Return connection
```

**2. Production architectural fix**

1. **Reduce the harm.**
   - Call anti-cheat through `IHttpClientFactory` with `AddStandardResilienceHandler` (timeouts and retries), and make it stricter. Its defaults are a 10 s limit per try and a 30 s total limit, with retries on all methods. That is far too loose for a 300 ms call on a busy path.
   - Add replicas as a short-term fix (each has its own pool). Stay within your Azure SQL tier's limits for sessions and workers.
   - Do not raise `Max Pool Size` first. Learn's pooling checklist says to check first that transactions finish quickly. A bigger pool means more idle sessions holding more locks.
2. **Move the outside call out of the transaction.** Call anti-cheat first, while holding no connection. Then write the score in one short step. A single `SaveChangesAsync` is already atomic, so you need no explicit transaction. Holding time falls from about 310 ms to a few milliseconds. So about 465 connections becomes only a few (illustrative).
3. **If the result can arrive later, make it asynchronous (done in the background).**
   - In one short transaction, write the score as `Pending`, plus an outbox row (a table of messages to send).
   - A worker reads the outbox and calls anti-cheat. It marks the score `Verified` or `Rejected` in a second short transaction.
   - The leaderboard shows only verified scores. The API returns 202 (accepted).
4. **Safety rules.**
   - Add a code review and analyser rule: no calls to other services while a `DbTransaction` or `TransactionScope` is open.
   - Record a histogram (spread of values) of transaction time and alert on its p99.
   - Alert when free connections stay at 0 for a minute.

```csharp
// Before: a pooled connection and row locks held across an HTTP call
await using var tx = await db.Database.BeginTransactionAsync(ct);
db.Scores.Add(score);
await db.SaveChangesAsync(ct);
var verdict = await antiCheat.CheckAsync(score, ct);  // 300 ms, pool slot held
if (verdict.Allowed) await tx.CommitAsync(ct);

// After: decide first, then one short write
var verdict = await antiCheat.CheckAsync(score, ct);  // no connection held
if (!verdict.Allowed) return Results.UnprocessableEntity();
db.Scores.Add(score with { Verdict = verdict.Id });
await db.SaveChangesAsync(ct);                        // implicit transaction, ms
```

**3. Key trade-offs**

- **Check first, then write** allows a race (two things changing at once) if the player's state changes between the check and the write. This is fine for a score that stands alone. If not, use an optimistic concurrency token (a version check at save time).
- **Pending plus outbox** keeps working when anti-cheat is down. But scores appear later, so players need a "checking" state.
- **A bigger pool or more replicas** only treats the symptom. It still fails when anti-cheat slows down.
- **Serializable isolation to cover the gap** would bring the lock problem back. Do not use it.

#### Follow-up question and quick answer

> **Follow-up:** The product team says the score and the anti-cheat result must appear together. No score may be visible without a result. Does that not force the transaction to stay open around the call?
>
> **Quick answer:** No. What users see is a rule about state, not about locks. Store the score as `Pending`, show only `Verified` rows on the leaderboard, and change the state in a second short transaction when the result arrives. No reader ever sees an unchecked score, and no connection waits on the network; the relay traps are in [Q212](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table).

> 🔗 **Go deeper:** [Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Blocking vs deadlock](#db-concurrency/h-blocking-vs-deadlock)

### Q461. Per-tenant connection strings fragment the pool

> **Scenario.** A software analytics product gives each of 3,000 customers its own database and builds a connection string per customer. Every API instance holds thousands of idle connections. Each release causes a rush of logins across 12 elastic pools. Explain pool fragmentation (many small pools) and redesign connections.

> **The idea:** Each different connection string gets its own pool. Thousands of strings mean thousands of small pools that rarely reuse connections.

#### Architectural answer

**1. Root cause / core challenge**

Microsoft.Data.SqlClient keeps one pool for each pool key. The key is the exact connection string text plus the identity (who signs in). Learn calls the result **pool fragmentation**: many small pools instead of a few reused ones. It lists "one connection string per customer, user, request, or database" as a cause.

With 3,000 databases, each API process can hold up to 3,000 pools. Each pool keeps what it opened in its last busy period until clean-up removes it. With the defaults, that takes about four to eight minutes (Learn calls this implementation behaviour).

Someone may have set `Min Pool Size` above 0 to "warm up" customers. Then those connections never close.

An example (illustrative):

- 20 instances × 3,000 pools × 2 connections = 120,000 sessions.
- They are spread over 12 elastic pools (databases that share resources).
- Almost all are idle.

Pools belong to a process, so a new instance starts empty. A rolling deploy (replace instances one by one) replaces every instance. Each new one signs in again for every tenant (customer) it serves.

If start-up warms all 3,000 tenants, the sign-ins arrive together in one wave. Learn also notes that `Pool Blocking Period=Auto` turns off the blocking period for Azure SQL endpoints. So failed sign-ins are retried at once, unless your code limits them.

You cannot merge the pools with `USE`. Azure SQL Database does not support switching databases that way (error 40508), and Learn warns against it anyway.

To prove it:

- Check the SqlClient counters `number-of-active-connection-pools` and `hard-connects` for each instance, before and after a deploy.
- `sys.dm_exec_sessions` for each database, grouped by host name, shows mostly sleeping sessions.
- Each elastic pool's session metric jumps at every release.

**2. Production architectural fix**

1. **Stop the harm you cause yourself.** Set `Min Pool Size=0` and remove the warm-up at start. Build every connection string with `SqlConnectionStringBuilder` in one place, so a different keyword order cannot add pools. Use managed identity (an Azure sign-in with no password) through a SqlClient authentication mode, or through one stable `AccessTokenCallback`. Changing `AccessToken` strings are part of the pool key, so they create even more pools.
2. **Give each instance fewer tenants, using cells (separate groups of instances).** Route each tenant to a cell of API instances that matches its elastic pool. Do this at the ingress or in API Management, using a list that maps tenant to cell. 3,000 / 12 is about 250 databases per cell. So each instance holds about 250 pools, not 3,000: 12× fewer.
3. **Put the small tenants together.** Learn describes a hybrid sharded multitenant model. Large tenants keep their own databases. Small ones share databases, with a tenant ID column and row-level security (the database filters rows). Then the number of pools grows with databases, not tenants. For example (illustrative), 2,700 small tenants in 30 shared databases leaves 330 databases in total.
4. **Close idle connections sooner.** On Microsoft.Data.SqlClient 7.1 or later, you can turn on `Connection Idle Timeout`. It defaults to 300 seconds, and works only when the `UseLegacyIdleTimeoutBehavior` switch is `false`. Check the current docs before you rely on it.
5. **Prevent the sign-in rush.** Open connections only when needed. Keep readiness probes away from the tenant databases. Release one cell at a time, adding only a few extra instances. Limit connection retries and wait a random, growing time between them, as Learn's cloud guidance asks.
6. **Safety rule.** Set a budget:
   - instances × pools per instance × average connections
   - This must stay below each elastic pool's session limit (check your tier's resource limits page).

   Alert on the number of pools per instance, and on new connections per minute after a deploy.

```mermaid
flowchart LR
  subgraph today["Today"]
    R1["Ingress"] --> I1["Any API instance<br/>3,000 pools"]
    I1 --> E0["12 elastic pools<br/>3,000 databases"]
  end
  subgraph target["Target"]
    R2["Ingress routes tenant to cell"] --> C1["Cell 1 instances<br/>about 250 pools"]
    R2 --> C12["Cell 12 instances<br/>about 250 pools"]
    C1 --> E1["Elastic pool 1"]
    C1 --> S1["Shared tenant databases<br/>row-level security"]
    C12 --> E12["Elastic pool 12"]
  end
```

**3. Key trade-offs**

- **Cells** need a routing list, and load may be uneven between cells. To rebalance, you must move tenants between pools as well as cells.
- **Shared databases** lose restore and isolation (separation) per tenant. Row-level security and keys that start with the tenant ID become required. So offer a dedicated database as a paid level.
- **`Min Pool Size=0`** means each tenant's first request after a quiet time pays for a sign-in. That is fine for analytics. If needed, you can warm up the top 50 tenants at random times.
- **Shorter idle timeouts** cause more new connections. Tune them against the sign-in rate, not only the session count.

#### Follow-up question and quick answer

> **Follow-up:** Does the data-dependent routing in the Elastic Database client library not solve this?
>
> **Quick answer:** It solves finding the right database: `OpenConnectionForKey` looks up the shard map (which database holds which key) and opens a connection there. Learn says those connections still use normal pooling, so each database still has its own pool. It helps you build cells and move tenants, but it does not remove fragmentation.

> 🔗 **Go deeper:** [Retries done right](#services-resilience/h-retries-done-right) · [Multi-tenancy pattern choice](#services-interview-principal/h-q52-swiftbite-wants-to-offer-a-white-label-ordering-platform-to-restaurant-chains-which-multi-tenancy-pattern-would-you-choose)

### Q462. Retrying strategy rejects explicit transactions

> **Scenario.** A payments team turns on EF Core's retry strategy to survive Azure SQL failovers. Every endpoint that opens its own transaction starts failing at once. Why do retry strategies and your own transactions clash? How do you make a multi-step write retry safely as one unit?

> **The idea:** A retry strategy can only repeat work it can run again. With your own transaction, you must give it the whole unit.

#### Architectural answer

**1. Root cause / core challenge**

A retrying strategy retries one operation at a time. Learn says that with retries on, each query and each `SaveChangesAsync()` "will be retried as a unit". `BeginTransactionAsync()` creates your own, larger unit.

EF cannot run it again, because it never saw your code between the statements: the reads, the choices and the balance check. So EF refuses to start. Every such endpoint fails on its first call with:

> InvalidOperationException: The configured execution strategy 'SqlServerRetryingExecutionStrategy' does not support user-initiated transactions. Use the execution strategy returned by 'DbContext.Database.CreateExecutionStrategy()' to execute all the operations in the transaction as a retriable unit.

Everything broke at once because the strategy is set in the context options, for every endpoint. Changing from `UseSqlServer` to `UseAzureSql` (EF Core 9 and later) has the same effect. Learn says that provider turns on connection resiliency (retries) automatically.

`EnableRetryOnFailure()` with no parameters defaults to 6 retries and a maximum delay of 30 seconds. Learn also notes that retries make EF hold the whole result in memory, which is costly for large queries.

A second danger appears only after you fix the first. If the connection drops **during commit**, you do not know whether it saved. By default, Learn says, the strategy retries "as if the transaction was rolled back". For a payment insert with a database-made key, that means charging twice.

To prove it, search the code for `BeginTransaction` and `TransactionScope`. Every match is an endpoint that appears in the error logs since the change.

**2. Production architectural fix**

1. **Wrap each unit in the strategy.** Call `db.Database.CreateExecutionStrategy()`. Pass everything (begin, reads, writes, commit) as one delegate (block of code) to `ExecuteAsync`. Learn shows this for both `BeginTransactionAsync` and `TransactionScope`.
2. **Make the delegate safe to run again.** Create a new context inside it, as Learn's sample does. Then no tracked data from a failed try remains. Read everything again inside it. Never call the payment provider or send messages from inside it.
3. **Make it idempotent (safe to repeat), even when the commit result is unknown.** Give each payment an ID made by the client. Also give it an idempotency key (a repeat-check ID) with a unique index ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)). The first step in the delegate checks whether an earlier try already saved. Learn's other options are `ExecuteInTransactionAsync` with a `verifySucceeded` check, or a table that tracks transactions.
4. **Move side effects to an outbox** (a table of messages to send later). Write the outbox row in the same transaction. Send the message after commit.
5. **Retry in one layer only.** Do not stack SqlClient's configurable retry, EF retries and Polly (a .NET retry library) on the same call ([Q239](#sa-m05/h-q239-retry-amplification-across-five-layers)).
6. **Safety rules.** Put one `ExecuteUnitAsync` helper in the data layer. Add an architecture test that bans `BeginTransaction` anywhere else. In a test environment, practise a failover (switch to a standby server) while a load test sends payments (check the current docs for the failover command). Then compare the records: no duplicates and no missing rows.

```csharp
// Shape only: check overloads in the EF Core connection-resiliency docs
var strategy = db.Database.CreateExecutionStrategy();
await strategy.ExecuteAsync(async ct =>
{
    await using var ctx = await factory.CreateDbContextAsync(ct); // clean state per attempt
    if (await ctx.Payments.AnyAsync(p => p.IdempotencyKey == cmd.Key, ct))
        return;                                   // a previous attempt committed
    await using var tx = await ctx.Database.BeginTransactionAsync(ct);
    var account = await ctx.Accounts.SingleAsync(a => a.Id == cmd.AccountId, ct);
    account.Debit(cmd.Amount);                    // rowversion guards concurrent debits
    ctx.Payments.Add(Payment.From(cmd));          // unique index on IdempotencyKey
    ctx.Outbox.Add(OutboxMessage.PaymentAccepted(cmd));
    await ctx.SaveChangesAsync(ct);
    await tx.CommitAsync(ct);
}, ct);
```

**3. Key trade-offs**

- **Running the whole unit again** repeats every read and write. Keep units short. Otherwise a retry during a failover holds locks longer.
- **The repeat check** costs one indexed read per payment. That is cheap protection against an unknown commit.
- **`verifySucceeded`** suits single inserts. A key check at the start of the delegate also covers units with several steps.
- **Turning retries off** for these endpoints is simpler. But then each failover shows as errors, and clients must retry with the same idempotency key.

#### Follow-up question and quick answer

> **Follow-up:** Why not just catch the exception and let the client retry the whole HTTP request?
>
> **Quick answer:** That also works, but only if the request carries an idempotency key that the server enforces, or an unknown commit still charges twice. Retrying in the server hides failovers from callers. The client retry stays as the outer safety net, with the same key.

> 🔗 **Go deeper:** [.NET: explicit isolation and safe retries](#db-concurrency/h-8-net-explicit-isolation-and-safe-retries) · [The transactional outbox](#services-resilience/h-the-transactional-outbox-the-dual-write-trap)

### Q463. Singleton rules cache captures a DbContext

> **Scenario.** A software price API injects its `DbContext` into a shared (singleton) rules cache. Under load it throws "a second operation was started on this context", serves prices hours old and grows 300 MB an hour. What is wrong with the lifetimes? How do you scope contexts for APIs and long-running services?

> **The idea:** A `DbContext` is made for one short piece of work. A singleton that holds one keeps it for ever and shares it between requests.

#### Architectural answer

**1. Root cause / core challenge**

There is one mistake with three symptoms. It is a captive dependency (a long-lived object holds a short-lived one). `AddDbContext` registers the context as scoped (one per request).

A singleton (one for the whole app) that takes it in its constructor keeps one context for the life of the process. Scope validation (a check for this) would reject it. But it is normally on only in Development, the same gap as in [Q449](#sa-m09/h-q449-captive-scoped-tariff-rules-in-a-hosted-service).

The ASP.NET Core dependency injection docs say services "shouldn't use a database context with a lifetime that's shorter than the service's lifetime."

- **The exception.** Learn says a `DbContext` is not thread-safe, and EF does not support parallel operations on one context. Every request now uses the same context. So EF's thread-safety check throws. When the check misses a clash, Learn warns of unpredictable behaviour and damaged data.
- **Old prices.** A tracking query may find an entity that is already tracked. Then EF returns the same object. Learn says EF "doesn't overwrite current and original values" with database values. So asking again for a price loaded this morning returns this morning's price. The SQL runs, but the results are thrown away.
- **300 MB an hour.** The change tracker keeps every entity it has ever loaded. A context made for one unit of work has become a cache with no limit that is never disposed.

To prove it, take two `dotnet-gcdump` memory snapshots an hour apart. The growth is in EF's state manager and entity entries, held by the singleton. A test that changes a price in SQL and reads it again through the cache shows the old value.

**2. Production architectural fix**

1. **Stop holding contexts.** Register `IDbContextFactory<PricingDb>` with `AddDbContextFactory`. Use `AddPooledDbContextFactory` only if you measure a gain. Any singleton or long-lived service creates one context per unit of work and disposes it.
2. **Separate the cache from data access.** The rules cache holds a snapshot that never changes: plain records in a dictionary. To update it, swap in a whole new one in one step. Readers never use EF, so many can read at once. A background refresher loads data with `AsNoTracking` projections, on a timer or on a change signal. The snapshot stores its load time, so you can see how fresh it is.
3. **Request path.** Keep the scoped context for endpoints: one per request. For parallel work inside a request, use one context per task, from the factory.
4. **Long-running workers.** Use one scope or context per loop or message, never one per process. Batch jobs dispose the context or call `ChangeTracker.Clear()` between batches.
5. **Safety rules.** Turn on `ValidateScopes` and `ValidateOnBuild` in every environment with `UseDefaultServiceProvider`. Keep EF's thread-safety checks on. Alert when memory use keeps rising, and when the snapshot is older than the pricing team allows.

```csharp
// Shape only: check names in the EF Core DbContext configuration docs
builder.Services.AddDbContextFactory<PricingDb>(o => o.UseAzureSql(cs));
builder.Services.AddSingleton<RulesCache>();
builder.Services.AddHostedService<RulesRefresher>();

public sealed class RulesCache
{
    private volatile RuleSet _current = RuleSet.Empty;
    public RuleSet Current => _current;             // lock-free, never touches EF
    public void Publish(RuleSet next) => _current = next;
}

public sealed class RulesRefresher(IDbContextFactory<PricingDb> f, RulesCache cache) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));
        do
        {   // add try/catch and logging so one failed refresh keeps the last snapshot
            await using var db = await f.CreateDbContextAsync(ct);  // one per refresh
            var rows = await db.PriceRules.AsNoTracking()
                .Select(r => new PriceRule(r.Sku, r.Price, r.ValidFrom)).ToListAsync(ct);
            cache.Publish(RuleSet.From(rows, DateTimeOffset.UtcNow));
        } while (await timer.WaitForNextTickAsync(ct));
    }
}
```

**3. Key trade-offs**

- **Refreshing a snapshot** limits how old prices can be to the refresh interval (30 seconds here, illustrative), not to zero. If price changes must apply at once, trigger a refresh from the write path or from a change-feed message.
- **A full reload** costs one query per interval. For very large rule sets, load only changes, by `ModifiedAt`.
- **Validation in production** adds start-up time. But it turns a bug that hid for four months into a failed deployment.
- **Pooled factories** save memory, but bring the state rules of [Q464](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant). Use them only if you measure a gain.

#### Follow-up question and quick answer

> **Follow-up:** Could you keep the singleton, just call `AsNoTracking()` and add a lock?
>
> **Quick answer:** That fixes old data and memory, but the lock makes every pricing call wait in line for one context and one connection. A broken connection, or an `InvalidOperationException` that leaves the context unusable, would also stop pricing for the whole process. Contexts are cheap to create, so create one per unit of work.

> 🔗 **Go deeper:** [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default)

### Q464. Pooled DbContext keeps the previous tenant

> **Scenario.** A field service software shared by many companies switches to `AddDbContextPool` to save 8% CPU. Days later, a support engineer sees another company's work orders in a customer's dashboard. What state stayed in the reused context? How do you make pooling safe when the customer changes per request?

> **The idea:** A pooled context is reused. EF resets its own state, but not fields you added, such as the customer ID.

#### Architectural answer

**1. Root cause / core challenge**

Pooling means the context object is used again. Learn says the pooled context is "effectively registered as a Singleton". When a context returns to the pool, EF resets its own state, such as the change tracker.

It does not reset your fields. The tenant (customer) filter reads a `TenantId` member on the context, and that member survived. It leaks in one of three ways:

- **Set in the constructor from a scoped service.** The `AddDbContextPool` docs cover pooling. They say that "scoped services injected into the context will only be resolved once from the initial scope". Each pooled object keeps its first tenant for ever.
- **Set in `OnConfiguring`.** Learn says it runs only once, when the object is first created, and the pooling methods do not call it at all.
- **Set by middleware (code every request passes through) as a property.** This works on the main path. But some paths skip the setter and keep the previous request's tenant. Examples are a SignalR hub, a webhook, a job that opens its own scope, or a request whose tenant lookup failed. This is the usual "days later, one dashboard" pattern.

There is a fourth trap. EF does not reset the database driver's state either. If code opens the `DbConnection` itself and sets `SESSION_CONTEXT`, that value can stay after the request.

Pooling showed that the tenant identity was stored in the wrong place, as in [Q416](#sa-m09/h-q416-threadstatic-tenant-leaks-across-awaits) and [Q411](#sa-m09/h-q411-cached-pooled-valuetask-leaks-tenant-flags).

To prove it, for every query, log the signed-in tenant and the context's `TenantId` side by side. Then find the differences by endpoint. Repeat the bug with `poolSize: 1`, so every request uses the same object.

```mermaid
sequenceDiagram
  participant A as Request A tenant 7
  participant P as Context pool
  participant B as Request B tenant 9
  participant DB as Azure SQL
  A->>P: rent context, TenantId set to 7
  A->>DB: query filtered by tenant 7
  A->>P: return, EF resets its own state only
  B->>P: rent same instance on a path that skips the setter
  Note over B,P: TenantId field still holds 7
  B->>DB: query filtered by tenant 7
  DB-->>B: tenant 7 work orders on a tenant 9 screen
```

**2. Production architectural fix**

1. **Reduce the harm.** Go back to `AddDbContext` and release again. You lose the 8% CPU saving and nothing else. Use the logs of differences to find how much data was exposed. Follow your process for checking a data breach.
2. **If you keep pooling, use Learn's pattern.** Register `AddPooledDbContextFactory` (a singleton). Add a scoped factory that takes the request's tenant and sets `TenantId` on **every** `CreateDbContext`. Register the scoped context through that factory. Take the tenant from the claims in a checked token, never from a query string, as Learn's own sample warns.
3. **Fail closed (show nothing when unsure).** Default `TenantId` to a special value that matches no rows. Override `SaveChanges` to write the tenant on new entities, and to reject changed entities from another tenant.
4. **A second layer in the database.** Use Azure SQL row-level security based on `SESSION_CONTEXT`. Set it with `sp_set_session_context ... @read_only = 1` from a connection interceptor. The interceptor must read the tenant from the context object in the event data, not from its own state (shape only — check the current docs). SqlClient resets session state when it reuses a pooled connection, so each open sets it again.
5. **Safety rules.**
   - Add an integration test with `poolSize: 1`. It sends a request for tenant 7, then one for tenant 9 through every entry point. It checks that no rows from tenant 7 come back.
   - Add an architecture test that bans constructor parameters on the context, except its options.

```csharp
// Shape follows "Managing state in pooled contexts" (EF Core docs)
builder.Services.AddPooledDbContextFactory<FieldDb>(o => o.UseAzureSql(cs));
builder.Services.AddScoped<FieldDbScopedFactory>();
builder.Services.AddScoped(sp => sp.GetRequiredService<FieldDbScopedFactory>().CreateDbContext());

public sealed class FieldDbScopedFactory(IDbContextFactory<FieldDb> pool, ITenant tenant)
    : IDbContextFactory<FieldDb>
{
    public FieldDb CreateDbContext()
    {
        var db = pool.CreateDbContext();
        db.TenantId = tenant.Id;      // set on every rent, from validated claims
        return db;
    }
}
```

**3. Key trade-offs**

- **8% CPU against a data breach.** The API docs say the gain is "very small" for most applications. Use pooling only when a benchmark on your workload proves it matters.
- **The scoped factory pattern** is safe only if every entry point gets the context through it. The `poolSize: 1` test makes sure of that.
- **Row-level security** adds a condition to every query and needs the session context set on each connection open. It is worth it as the last defence, but not as the only one.
- **A special tenant value** turns a leak into an empty screen. That is a support ticket, not an incident.

#### Follow-up question and quick answer

> **Follow-up:** The global query filter runs on every query. Why did it not protect you?
>
> **Quick answer:** It is, but it reads the value from the context object, and that value was old, so the filter correctly applied the wrong tenant. Filters enforce whatever identity you give them. So you must set the identity every time you take a context from the pool, and back it with row-level security.

> 🔗 **Go deeper:** [Tenant isolation end to end](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants)

### Q465. HttpClient per call exhausts sockets on AKS

> **Scenario.** A travel search company's fare service on AKS creates and disposes an `HttpClient` for every call to 15 suppliers. At 900 RPS, each pod has about 28,000 sockets in TIME_WAIT and some `SocketException` errors at 20% CPU. Before anyone touches NAT Gateway, what in the code wastes sockets, and what is the fix?

> **The idea:** A new `HttpClient` for each call opens a new connection each time. Closed connections linger and use up sockets.

#### Architectural answer

**1. Root cause / core challenge**

Each `new HttpClient()` creates its own `SocketsHttpHandler`, and Learn says each one "uses its own connection pool". Disposing the client disposes that handler and closes its connection. So every supplier call:

1. opens a TCP connection and does a full TLS (encryption) handshake;
2. sends one request;
3. closes.

The side that closes first keeps the socket in TIME_WAIT (a waiting state after close). Here that side is the pod. Learn's HttpClient guidelines say ports "aren't released immediately after connection closure". At a high request rate, the operating system's port limit "might be exhausted".

Rough maths:

- Linux keeps TIME_WAIT for about 60 seconds.
- So 28,000 waiting sockets means each pod closes about 470 connections a second.
- About 28,000 is also close to the size of the default Linux ephemeral port range (ports used for outgoing calls).

For a busy supplier, the port range fills with TIME_WAIT sockets. Then `connect` fails, and you get the occasional `SocketException` at low CPU. Each of those connections also used a SNAT port (a port for outbound address translation) on the cluster's way out.

So adding NAT Gateway would only add ports to a leak. Fix the leak first. Then decide whether you still have a SNAT problem ([Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls), [Q141](#sa-m03/h-q141-snat-ports-shrink-as-the-scale-set-grows)).

To prove it:

- `ss -tan state time-wait` in a pod, grouped by destination, shows the suppliers.
- The .NET metric `http.client.connection.duration` shows connections that live about as long as one request.
- `http.client.open_connections` keeps changing instead of staying level.
- A code search for `new HttpClient(` finds the places.

**2. Production architectural fix**

1. **One pool per supplier, reused.** Register 15 named clients from configuration. Learn says the number of named clients must stay limited, so never make names from user input. `IHttpClientFactory` pools the handlers. Learn says disposing a client made by the factory does not dispose the handler. So creating a client per call through the factory is safe.
2. **Control the handler settings.** Use `UseSocketsHttpHandler` with `PooledConnectionLifetime`, so DNS (name to address) changes are picked up. Turn off the factory's rotation with `SetHandlerLifetime(Timeout.InfiniteTimeSpan)`, as Learn shows. Set `PooledConnectionIdleTimeout` (default 1 minute on .NET 6 and later) below any NAT idle timeout on the path ([Q138](#sa-m03/h-q138-nat-idle-timeout-resets-pooled-partner-connections)). Limit `MaxConnectionsPerServer`, so one slow supplier cannot open thousands of sockets.
3. **Do not keep typed clients inside singletons.** Learn warns that this stops them reacting to DNS changes. The other good choice is a long-lived `static` client with `PooledConnectionLifetime`, which Learn also recommends.
4. **Add resilience (handling failures) in the same pipeline.** Use a standard resilience handler with timeouts per supplier and a circuit breaker (stop calling a failing service for a while). Then a failing supplier sheds load instead of piling up connections.
5. **Use HTTP/2 where a supplier supports it,** so many requests share one connection.
6. **Then measure outbound traffic again.** TIME_WAIT should fall to almost zero. Open connections should stay near the peak number of requests at once. Change the NAT Gateway size only if the steady number of connections is still more than your outbound SNAT allowance.
7. **Safety rules.** Add a banned-API analyser rule against the `HttpClient` constructor outside setup code (shape only). Alert when the median (middle) connection duration falls below a few seconds.

```csharp
// Shape only: check names in the IHttpClientFactory docs
foreach (var s in builder.Configuration.GetSection("Suppliers").Get<SupplierOptions[]>()!)
{
    builder.Services.AddHttpClient(s.Name, c => { c.BaseAddress = s.BaseUri; c.Timeout = s.Timeout; })
        .UseSocketsHttpHandler((h, _) =>
        {
            h.PooledConnectionLifetime = TimeSpan.FromMinutes(5);    // DNS refresh, illustrative
            h.PooledConnectionIdleTimeout = TimeSpan.FromSeconds(60);
            h.MaxConnectionsPerServer = s.MaxConnections;            // per-supplier bulkhead
        })
        .SetHandlerLifetime(Timeout.InfiniteTimeSpan)                // rotation done by the handler
        .AddStandardResilienceHandler();
}
// In the fare service: var client = factory.CreateClient(supplier.Name);  // cheap, pooled
```

**3. Key trade-offs**

- **Long-lived connections** can keep traffic on old supplier IP addresses. `PooledConnectionLifetime` limits that, but you reconnect after each period.
- **`MaxConnectionsPerServer`** makes requests wait in bursts. Watch `http.client.request.time_in_queue` and set the limit for each supplier.
- **Handlers pooled by the factory share cookies.** If a supplier needs cookies per session, Learn advises against `IHttpClientFactory`. Use dedicated long-lived clients instead.
- **NAT Gateway** is still right if the steady connections across the cluster need more SNAT ports than the load balancer has. It is the second step, not the first.

#### Follow-up question and quick answer

> **Follow-up:** Can you not just turn on `tcp_tw_reuse`, or make the ephemeral port range bigger?
>
> **Quick answer:** That hides the symptom on the pod. But every call still pays for a TCP and TLS handshake, and still uses a new SNAT port on the way out. Reusing connections removes all three costs at once. Only after reuse is working should you tune the operating system, if you ever need to.

> 🔗 **Go deeper:** [HttpClient pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Egress: NAT Gateway and SNAT](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)

### Q466. Static HttpClient pinned to a drained primary

> **Scenario.** A bank fixed socket run-out by making its partner `HttpClient` one static object. Then the partner moved to its disaster recovery region by DNS. The API kept calling the old region for six hours, until a restart. What do `PooledConnectionLifetime` and `IHttpClientFactory` handler rotation each solve, and which do you choose?

> **The idea:** DNS is looked up only when a connection opens. A connection kept for ever never learns the new address.

#### Architectural answer

**1. Root cause / core challenge**

The static client was the right fix for running out of sockets, as in [Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls). But one setting was missing.

- **DNS is asked only when a connection opens.** Learn's HttpClient guidelines say the client looks up DNS only when it creates a connection. It does not follow the record's TTL (how long the answer is valid).
- **The connections never closed.** `SocketsHttpHandler.PooledConnectionLifetime` defaults to `InfiniteTimeSpan` (forever). With steady traffic, a connection is never idle long enough to be closed. No new connection meant no new DNS lookup.
- **The old region did not hang up.** "Drained" meant the DNS record now pointed at disaster recovery. But the old region's listeners still held the bank's open TLS connections. They kept failing or timing out on them. Nothing forced a reconnect until the restart created a new pool.

How to prove it:

- From a pod, `nslookup` returns the DR (disaster recovery) address. But `ss -tn` shows open connections to the old region's IP addresses.
- In Application Insights, the partner call's failure rate stays high from the failover until the restart, then drops at once.
- No new connections to the partner were opened in those six hours.

```mermaid
sequenceDiagram
    participant API as Bank API pod
    participant DNS as Partner DNS
    participant P as Primary region
    participant DR as DR region
    API->>DNS: Resolve the partner host at first connect
    DNS-->>API: Primary IP
    API->>P: Every request reuses pooled connections
    Note over DNS,DR: Partner fails over and DNS now returns the DR IP
    API->>P: Old connections live on for six hours
    Note over API: With a lifetime set, the connection retires
    API->>DNS: New connection, new lookup
    DNS-->>API: DR IP
    API->>DR: Traffic follows the failover
```

**2. Production architectural fix**

1. **Reduce the harm.** Do a rolling restart. Then hotfix `PooledConnectionLifetime`, so the next failover needs no person.
2. **Know what each setting solves.**
   - **`PooledConnectionLifetime`** limits the age of a connection from when it was created, whether idle or busy. Learn says connections are not closed while serving a request. The new connection does a new DNS lookup. So one long-lived client solves both port exhaustion and old DNS answers.
   - **Handler rotation in `IHttpClientFactory`** pools the main handlers for each named client. It replaces them after `HandlerLifetime`, which defaults to 2 minutes. A new `HttpClient` gets the new handler and its new pool. This works only if callers keep asking the factory for clients. Learn says a typed client held in a singleton may stop reacting to DNS changes.
3. **Choose.** In an ASP.NET Core API, use the factory for configuration, logging and resilience handlers. Set `SocketsHttpHandler` as the primary handler with `PooledConnectionLifetime`, and turn rotation off. Learn documents this combination. Then fresh DNS no longer depends on how callers hold the client. So a singleton holding a client cannot bring the bug back. In code without dependency injection, a static client with the lifetime set is just as correct.
4. **Set the lifetime from the partner's RTO (recovery time target).** The longest time on an old address is about:
   - connection lifetime + DNS TTL + the longest running request.

   For example (illustrative), 2 minutes plus a 60-second TTL is about 3 minutes, against six hours. The cost is one extra TCP and TLS handshake per connection per lifetime.
5. **Ask the partner to drain properly.** If they close connections during a drain (`Connection: close`, or GOAWAY on HTTP/2), clients move within seconds.
6. **Safety rules.**
   - An architecture test that bans `new HttpClient(` outside the setup code.
   - A practice day that changes a test partner's DNS and measures the time to switch.
   - An alert on the partner call's failure rate.

```csharp
// Shape only: method names as in the IHttpClientFactory docs
builder.Services.AddHttpClient<PartnerClient>(c =>
        c.BaseAddress = new Uri("https://api.partner.example/"))
    .UseSocketsHttpHandler((handler, _) =>
        handler.PooledConnectionLifetime = TimeSpan.FromMinutes(2)) // re-resolve at least this often
    .SetHandlerLifetime(Timeout.InfiniteTimeSpan); // rotation no longer needed
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Static client plus lifetime | Simplest. No factory overhead. | No handlers, logging or named configuration from dependency injection |
| Factory rotation only | Works with no setup | Breaks when something holds on to a client. The handler pool is replaced every 2 minutes |
| Factory plus `SocketsHttpHandler` lifetime | Configurable, and safe even when a client is held | Two settings to understand and document |
| Very short lifetime | Fast failover | More handshakes, and more CPU on both sides |

#### Follow-up question and quick answer

> **Follow-up:** Would it have fixed this if the partner had lowered its DNS TTL?
>
> **Quick answer:** No. A TTL matters only when someone asks DNS again, and a pooled connection never asks. A lower TTL shortens the delay only after a lifetime forces reconnects. [Q178](#sa-m04/h-q178-clients-ignore-a-30-second-ttl-during-failover) shows the same trap from the client side.

> 🔗 **Go deeper:** [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [DNS TTL choices](#sd-networking/h-dns-ttl-choices)

### Q467. Pooled handler leaks quote session cookies

> **Scenario.** An insurance broker's website calls an old quote engine that uses cookie sessions. After moving to `IHttpClientFactory`, brokers sometimes get quotes priced under another broker's session. What does the shared handler share between requests? How do you fix it and keep reusing connections?

> **The idea:** A pooled handler is shared by many requests. Anything it stores, such as cookies, is shared too.

#### Architectural answer

**1. Root cause / core challenge**

The handler's cookie jar (cookie store) became shared by everyone.

- **The factory pools one main handler for each named client.** It reuses it for every `HttpClient` it creates during `HandlerLifetime` (2 minutes by default).
- **That handler owns a `CookieContainer`,** and automatic cookie handling is on unless you turn it off.
- **Learn warns about exactly this.** Pooling handlers shares `CookieContainer` objects. It can leak cookies between unrelated parts of the application.

So the engine answers broker A with `Set-Cookie: SESSION=…`, and the handler stores it for that server. Broker B's next call from the same pod carries A's session. The engine then prices it with A's price list.

The old code probably gave each broker its own handler. That kept cookies apart, but used too many sockets.

It happens only sometimes, because it needs two brokers on the same pod within one handler lifetime. Each rotation empties the cookie jar, which Learn also notes. That probably caused unexplained "session expired" sign-ins that nobody linked to this.

Treat it as a privacy and price-correctness incident, not only a bug. Find every quote that was priced under the wrong session.

How to prove it:

- For each call, log the broker ID and a salted hash (a one-way code) of the outgoing `Cookie` header. Never log the real value. Look for one session hash used by two broker IDs.
- Repeat it with an integration test. Two brokers take turns against a fake engine that sends back the session it received.

**2. Production architectural fix**

1. **Reduce the harm.** The engine sends back a broker reference in each quote. Compare it with the broker who asked, and reject any mismatch. This stops wrong prices reaching brokers today.
2. **Turn off automatic cookies on the pooled handler.** Learn's "Work with cookies" section lists this as an option. The handler then does not store or send cookies, but it still pools connections.
3. **Manage a session for each broker yourself.** Keep each broker's engine session in its own entry in a store. Use a distributed (shared) cache, keyed by tenant and broker ID, encrypted, with a TTL shorter than the engine's session timeout. Add the `Cookie` header to each `HttpRequestMessage`, and read any new `Set-Cookie` from the response. Allow one sign-in at a time per broker, so two parallel calls do not both create sessions.
4. **Keep per-request identity out of handlers.** Learn says handler dependency injection scopes live longer than request scopes. So do not cache `HttpContext` data in a `DelegatingHandler`. Set the header in the typed client's method, or pass it in `HttpRequestMessage.Options`.
5. **Reject the tempting options.**
   - **One client or handler per broker** separates the cookie jars. But the number of pools grows without limit, and the socket problem returns. Learn also warns never to make client names from input with no limit.
   - **"Avoid the factory"** is Learn's advice when the whole app needs one cookie jar. A static client still has one shared jar, so it fixes nothing here.
6. **Safety rules.** Keep the two-broker test in CI. Alert when a mismatch is rejected. Add a review rule: every client for a session-based backend sets `UseCookies = false`.

```csharp
// Shape only: check the IHttpClientFactory cookie guidance
builder.Services.AddHttpClient<QuoteEngineClient>()
    .UseSocketsHttpHandler((h, _) =>
    {
        h.UseCookies = false;                              // no shared cookie jar
        h.PooledConnectionLifetime = TimeSpan.FromMinutes(2);
    })
    .SetHandlerLifetime(Timeout.InfiniteTimeSpan);

public async Task<Quote> PriceAsync(BrokerId broker, QuoteRequest body, CancellationToken ct)
{
    var session = await _sessions.GetOrLoginAsync(broker, ct);   // per-broker store
    using var req = new HttpRequestMessage(HttpMethod.Post, "quotes")
        { Content = JsonContent.Create(body) };
    req.Headers.Add("Cookie", session.CookieHeader);
    using var res = await _http.SendAsync(req, ct);
    if (res.Headers.TryGetValues("Set-Cookie", out var rotated))
        await _sessions.UpdateAsync(broker, rotated, ct);
    var quote = await res.Content.ReadFromJsonAsync<Quote>(ct);
    return quote!.BrokerRef == broker.Value ? quote : throw new QuoteMismatchException(broker);
}
```

**3. Key trade-offs**

- **Managing cookies yourself** is more code: you handle expiry, renewal and sign-ins at the same time. In return, the separation is clear and you can test it.
- **A shared session store** survives pod restarts and adding pods. But it adds a network step and holds a secret that works like a password. Encrypt it and keep its TTL short.
- **The reference check** costs nothing and catches any future return of the bug. Keep it after the fix.
- **If the engine can be changed,** a token for each call is better than any cookie workaround.

#### Follow-up question and quick answer

> **Follow-up:** What would you ask the owners of the quote engine to change?
>
> **Quick answer:** Replace cookie sessions with a token sent on each request that carries the broker's identity, for example client credentials plus a signed broker claim. Then each call proves who it is for, and nothing on the server or in a shared jar can mix them up. Until then, the per-broker store and the reference check protect you.

> 🔗 **Go deeper:** [BOLA and IDOR: "is this object yours?"](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours) · [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling)

## Choosing and evolving the data layer: Dapper, EF Core 10 and migrations (Q468–Q476)

These cases cover choosing data libraries, changing database schemas safely and keeping customers' data apart.

### Q468. EF Core, Dapper or both for procurement

> **Scenario.** A new purchasing platform has 20 engineers, 400 tables and heavy reporting. You are asked to choose EF Core, Dapper or both. What decides it? How do you stop two libraries giving two versions of the truth for mapping, transactions and customer filtering?

> **The idea:** The real question is which library owns what. Share one set of rules for mapping, transactions and customer filtering.

#### Architectural answer

**1. Root cause / core challenge**

The real question is who owns what, not which is faster. Four things decide it.

- **How complex the writes are.** Purchase requests, approvals, orders and invoices have rules, concurrency (several users at once) and deep object trees. At 400 tables and 20 engineers, EF Core is worth it: change tracking, migrations, version checks and type-checked LINQ. With Dapper for writes, you must write and maintain insert and update SQL for every table by hand.
- **The shape of the reads.** Heavy reports with window functions, CTEs (named subqueries) and pivots read better as SQL. But EF can run SQL too. `FromSql` lets you add LINQ on top. Since EF Core 8, `SqlQuery` maps results to types that are not entities. So Dapper is convenient, not necessary.
- **Team skills and review.** Can reviewers read SQL in a pull request as easily as LINQ?
- **Measured speed.** No-tracking projections close most of the gap. Choose only after you have tested your five heaviest reports both ways.

The real risk of using both is three silent splits:

- **Mapping.** Column names in SQL text stop matching the EF model.
- **Transactions.** Dapper opens its own connection, as in [Q470](#sa-m10/h-q470-sharing-one-connection-between-ef-core-and-dapper).
- **Tenant (customer) filtering.** Global query filters apply to EF queries, not to SQL that Dapper sends. One forgotten `WHERE TenantId = @t` in a report shows another customer's spending data.

**2. Production architectural fix**

1. **Decide the default.** EF Core for all writes and for reads inside transactions. One limited, read-only reporting module may use Dapper. Dapper never writes.
2. **One owner for the database design.** EF migrations own all DDL (design changes), including reporting views. CI runs every reporting SQL statement against a database built from those migrations. So a renamed column breaks the build, not production.
3. **One mapping source for read models.** Report DTOs live only in the reporting module and are never EF entities. If you do not need Dapper's multi-mapping or `QueryMultiple`, use EF's `SqlQuery` instead and keep one library.
4. **One unit of work.** Give Dapper `Database.GetDbConnection()` and the current `GetDbTransaction()` from the scoped `DbContext`. It never opens its own connection.
5. **Filter by tenant in layers.**
   - **EF Core 10 named query filters** (`HasQueryFilter("Tenant", …)`) cover LINQ. You can turn named filters off one at a time. So you can ignore soft delete (marked deleted) without losing the tenant filter.
   - **Azure SQL row-level security (RLS) is the last defence.** It uses a filter rule plus an `AFTER INSERT` block rule that read `SESSION_CONTEXT(N'TenantId')`. Learn says the database applies RLS to every access from any layer. So Dapper and a forgotten filter both stay inside the tenant.
   - **Set the tenant every time a connection opens,** with `@read_only = 1`. Learn notes that the value stays until the connection is closed and returned to the pool.
   - **An architecture test** bans Dapper outside the reporting namespace.
6. **Move heavy reports away.** Run them on a readable secondary (read-only copy) with `ApplicationIntent=ReadOnly`, if your Azure SQL tier supports read scale-out (check the current docs). Never use it where users must read their own write at once.

```csharp
// Shape only: check the EF Core interceptor and sp_set_session_context docs
public sealed class TenantSessionInterceptor(ITenantContext tenant) : DbConnectionInterceptor
{
    public override async Task ConnectionOpenedAsync(DbConnection conn,
        ConnectionEndEventData data, CancellationToken ct = default)
    {
        await using var cmd = conn.CreateCommand();
        cmd.CommandText =
            "EXEC sp_set_session_context @key = N'TenantId', @value = @t, @read_only = 1;";
        var p = cmd.CreateParameter();
        p.ParameterName = "@t";
        p.Value = tenant.Id;
        cmd.Parameters.Add(p);
        await cmd.ExecuteNonQueryAsync(ct);
    }
}
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| EF Core only | One model, one filter path, migrations | Complex reports go through `SqlQuery` or views |
| Dapper only | Full control of SQL and a light runtime | Writes by hand for 400 tables. Code and database drift apart. No query filters |
| Both, with the rules above | The right tool for each side | You must run architecture tests, SQL checks in CI and RLS |

RLS rules run on every query, so start your indexes with `TenantId` and check the query plans. Learn advises keeping the rule functions free of heavy joins.

#### Follow-up question and quick answer

> **Follow-up:** RLS already keeps tenants separate. Why keep EF's query filters at all?
>
> **Quick answer:** They fail in different ways. RLS catches a missing EF filter. The EF filter catches a wrong session context, such as a connection opened without the interceptor, and gives clear errors in tests. Two layers matter most where a failure is a data breach.

> 🔗 **Go deeper:** [Zero-downtime schema changes](#db-schema-migrations) · [Reading execution plans](#db-execution-plans)

### Q469. Dapper rewrite that ignored round trips

> **Scenario.** A media company spent three months rewriting its 30 slowest EF Core endpoints in Dapper and gained only 9%. Each endpoint still makes 15 to 40 database trips, and last year the API moved away from its database's region. What did they get wrong, and how should they have measured where time went?

> **The idea:** Request time includes every trip to the database. If time goes on the network, a faster library barely helps.

#### Architectural answer

**1. Root cause / core challenge**

They made the data library use less CPU per row. But the requests were spending their time waiting on the network.

Request time is roughly:

- number of round trips × network round-trip time,
- plus SQL running time,
- plus mapping (turning rows into objects).

Since the region move, every round trip crosses regions.

- **The numbers (illustrative).** 30 round trips at 25 ms each is 750 ms of pure waiting, before SQL does any work.
- **Why Dapper barely helped.** Dapper sends the same 15 to 40 commands as EF did. It only shortens object building, which costs microseconds per row. A 9% gain is what you expect if mapping was about 9% of the total time.

The Architecture Center calls this the Chatty I/O antipattern (a common bad design). Many small requests, whose extra costs add up. [Q228](#sa-m05/h-q228-chatty-course-and-enrolment-services) is the same mistake between services.

The wrong diagnosis was "EF is slow". The right one is "this design makes too many calls, and the database is now far away".

**2. Production architectural fix**

**First, measure. They should have done this before writing any code.**

1. **Break down each request's time.** In Application Insights, for each `operation_Id`, compare the request time with the number and total time of SQL calls.
2. **Count commands.** Turn on EF command logging at `Information` level for a short time. Learn says it shows the time of each command and reveals "multiple commands where only one is expected". Add `TagWith`, so each SQL statement points back to its LINQ.
3. **Separate server time from network time.** Query Store gives the time on the server for each run. If the server reports 2 ms and the call reports 27 ms, then 25 ms is network and client.
4. **Measure the basic round-trip time.** Time `SELECT 1` on an open pooled connection from the API's region.
5. **Profile CPU last.** Use `dotnet-trace` only if application CPU explains the rest.

```kusto
// Shape only: the SQL dependency type value depends on your exporter
let reqs = requests | where timestamp > ago(1h)
    | project operation_Id, name, reqMs = duration;
dependencies
| where timestamp > ago(1h) and type in ("SQL", "mssql")
| summarize calls = count(), sqlMs = sum(duration) by operation_Id
| join kind=inner reqs on operation_Id
| summarize p95Calls = percentile(calls, 95), sqlShare = avg(sqlMs / reqMs) by name
| order by p95Calls desc
```

**Then fix, biggest gain first.**

1. **Put them in the same region.** Move the API back to the database's region, or the database to the API's region. That one change shortens every round trip at once. If users need the API elsewhere, a readable geo-secondary (copy in another region) near it can serve reads only. Writes still cross regions (check the replica delay).
2. **Make fewer round trips.**
   - Replace loops over items with set-based queries (handle many rows at once). Use one query with a projection instead of N lookups.
   - Let `SaveChanges` batch. By default, EF sends up to 42 statements per round trip on SQL Server.
   - Use `ExecuteUpdate` and `ExecuteDelete` to change many rows at once.
   - If a screen really needs several result sets, use Dapper's `QueryMultiple` or a stored procedure.
   - Remember that split queries cost one round trip each (Learn). So use a single query where rows will not multiply.
3. **Check the connection policy.** Learn recommends `Redirect` over `Proxy` wherever the network allows it, because Proxy keeps an extra gateway in the path.
4. **Run in parallel only as a last step.** Independent reads can run at the same time, but only on separate contexts. That uses more pool connections.
5. **Safety rules.**
   - Set a round-trip limit for each endpoint (illustrative: five).
   - Enforce it with an integration test that counts commands through a `DbCommandInterceptor`.
   - Keep the KQL above on a dashboard.
   - Add "data and compute in the same region" to the design review checklist.

**3. Key trade-offs**

- **Same-region placement** may clash with data residency (where data must be stored) or user delay. Then you pay for replicas, caching or a read copy in the region.
- **Fewer, bigger queries** can fetch too much. The Chatty I/O guide warns you to balance it against the Extraneous Fetching antipattern (loading data you do not need).
- **Keep or remove the Dapper code?** Keeping it is fine if it is tested. Removing it costs another three months for 9%. Stop more rewrites until measurements support them.
- **Parallel reads** shorten total time but hold more connections. Use them only where it helps.

#### Follow-up question and quick answer

> **Follow-up:** When would rewriting in Dapper have been the right choice?
>
> **Quick answer:** When a profile shows that application CPU, not waiting, takes most of the time. Think of very high request rates with queries under a millisecond in the same region, where EF translation and object building are the busiest code. Even then, try no-tracking, projection and compiled queries first, and rewrite only the endpoints the profile names.

> 🔗 **Go deeper:** [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know) · [KQL for production forensics](#sre-kql)

### Q470. Sharing one connection between EF Core and Dapper

> **Scenario.** A digital wallet's ledger writes entries with EF Core and reads balances with Dapper on a second connection. Balances sometimes miss the entry just made. Wrapping both in `TransactionScope` throws errors in Linux containers. Why? How do you share one connection and transaction between both libraries?

> **The idea:** Two connections are two database sessions. One can't see the other's uncommitted work, so share one connection and transaction.

#### Architectural answer

**1. Root cause / core challenge**

There are two separate faults. Both come from having two connections.

**Missing entries.** Dapper's second connection is a separate database session. The balance may be read while EF's transaction is still open. Then that session cannot see the entry that is not yet committed.

- With `READ_COMMITTED_SNAPSHOT` on, the read does not wait. It returns the last committed version, so the balance silently leaves out the entry. RCSI is generally reported as on by default in Azure SQL Database. Confirm with `is_read_committed_snapshot_on` in `sys.databases`.
- Without RCSI, the read would wait for the entry's locks instead.
- It happens only sometimes, because only some code paths read before the commit. Reads sent to a read replica would add delay on top.

**The `TransactionScope` error.** Learn's SqlClient page says this. Opening a second connection inside a `TransactionScope` turns the light transaction into a full distributed transaction (across several resources). That happens even when both connections point to the same database.

EF Core's docs say .NET 7 added distributed transaction support for Windows only, and it fails on other systems. So Linux containers throw errors. Even on Windows, it would use two-phase commit (two agreement steps) for a single database, which is the wrong tool.

How to prove it:

- Log `@@SPID` (the session ID) from both calls. You see two session IDs per request.
- For each missing entry, compare its commit time with the time its balance was read.

```mermaid
sequenceDiagram
    participant EF as EF Core connection A
    participant DP as Dapper connection B
    participant SQL as Azure SQL
    EF->>SQL: BEGIN TRAN and INSERT posting
    DP->>SQL: SELECT SUM of postings on a second session
    SQL-->>DP: Last committed version, posting missing
    EF->>SQL: COMMIT
    Note over EF,DP: TransactionScope over A and B promotes to a distributed transaction
    Note over EF,DP: On Linux the promotion throws
```

**2. Production architectural fix**

1. **One connection and one transaction, owned by the `DbContext`.** Begin the transaction through EF. Give Dapper `Database.GetDbConnection()` and `GetDbTransaction()`. Pass the transaction to every Dapper call. SqlClient rejects a command that does not carry the connection's open transaction.
2. **When Dapper starts the work instead,** build the context over the same `SqlConnection` and call `Database.UseTransaction(dbTransaction)`. Learn's section "Using external DbTransactions" shows this.
3. **Remove `TransactionScope` from this path.** Besides becoming distributed, Learn notes other problems. It defaults to `Serializable` isolation (the strictest level). It needs `TransactionScopeAsyncFlowOption.Enabled` for async code. It cannot commit asynchronously.
4. **Make the unit safe to retry.** With `EnableRetryOnFailure`, Learn says your own transactions do not work with the automatic retrying strategy. Wrap the whole unit in `CreateExecutionStrategy().ExecuteAsync`.
5. **Fix the ledger's correctness, not just what reads can see.** Two entries at the same time can still clash on a balance worked out by adding up entries. Keep a balance row that is updated in the same transaction, with a `rowversion` check. Or work out the balance only from committed entries.
6. **Safety rules.**
   - A unit-of-work type that is the only way to get a connection.
   - An analyser rule that bans `new SqlConnection` and `new TransactionScope` in the service.
   - A CI test in a Linux container: "write an entry, then read in the same unit, and see the entry".
   - Reads that must see your own write never use `ApplicationIntent=ReadOnly`.

```csharp
// Shape only: EF Core transactions docs plus Dapper's CommandDefinition
var strategy = db.Database.CreateExecutionStrategy();
return await strategy.ExecuteAsync(async ct =>
{
    await using var tx = await db.Database.BeginTransactionAsync(ct);
    db.Postings.Add(posting);
    await db.SaveChangesAsync(ct);

    var conn = db.Database.GetDbConnection();        // same session as EF
    var balance = await conn.QuerySingleAsync<decimal>(new CommandDefinition(
        "SELECT SUM(Amount) FROM ledger.Postings WHERE AccountId = @id",
        new { id = posting.AccountId },
        transaction: tx.GetDbTransaction(),           // same transaction
        cancellationToken: ct));

    await tx.CommitAsync(ct);
    return balance;
}, ct);
```

**3. Key trade-offs**

- **A shared connection** makes EF and Dapper work one after another inside the unit. You cannot run parallel queries on it. That is right for a ledger.
- **Coupling.** Dapper code now depends on the life of the `DbContext`. Hide that behind the unit-of-work type, not in every repository (data access class).
- **Retrying the whole unit** writes the entry again. Give entries an idempotency key, so a retry after an unclear commit cannot write twice.
- **Choose differently** only when the work really covers two resources, such as a database and a message broker. Then use an outbox, not a distributed transaction.

#### Follow-up question and quick answer

> **Follow-up:** Can you keep `TransactionScope` if both libraries use one connection?
>
> **Quick answer:** Yes. Learn says a scope with only one connection opened commits as a light local transaction, so nothing becomes distributed. But it stays fragile. The first person who opens a second connection brings back the Linux failure. You also keep `Serializable` as the default and a commit that blocks the thread. An explicit `DbTransaction` does the same job more safely.

> 🔗 **Go deeper:** [Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you) · [Concurrency, locking and deadlocks](#db-concurrency) · [Two-phase commit across Azure SQL and Cosmos DB](#sa-m05/h-q204-two-phase-commit-across-azure-sql-and-cosmos-db)

### Q471. Variable product attributes and slow facets

> **Scenario.** A clothing shop stores 200 changing product attributes as JSON text and filters them with `JSON_VALUE`. Filtered searches take 4 s. EF Core 10 can now map complex types to built-in json columns on Azure SQL. Do you use json columns, separate tables or Azure Cosmos DB, and why?

> **The idea:** A filter on a value inside JSON text may read and parse every row. Without a suitable index, column type alone won't help.

#### Architectural answer

**1. Root cause / core challenge**

The 4 s comes from reading and parsing every row, not from the column type. A `JSON_VALUE` condition on an `nvarchar(max)` column has no index behind it. So Azure SQL reads every product in the category and parses each JSON document to test it.

A facet page (filters with counts) makes this worse. It needs a count for each value of several attributes at once ("size: 12 (340), 14 (280)"). So each request runs several grouped scans, and each one parses the same documents again.

The team's idea is half right. EF Core 10 does map complex types to the built-in `json` type when you use `UseAzureSql` or compatibility level 170. Learn says the type gives "more efficient reads, as the document is already parsed".

But a complex type needs a fixed .NET class shape. 200 attributes that change by category do not have one. EF Core 10 also creates no JSON indexes; EF Core 11 adds that. So changing the type alone saves parsing time but still reads every row.

How to prove it:

- In Query Store, rank the facet queries by CPU and logical reads (pages read).
- The actual query plan shows a Clustered Index Scan followed by a Compute Scalar for each `JSON_VALUE`.
- Count the queries per facet page in the Application Insights dependencies.

**2. Production architectural fix**

1. **Index the few attributes that people really filter on.** Usage logs usually show that a few (illustrative: brand, size, colour, fit) get most filter clicks. Make each one a computed column (worked out from the JSON) using `JSON_VALUE`, converted to a small type. Add a normal B-tree index that starts with category. Learn documents this pattern for JSON stored as text. It needs no type change and supports ranges and sorting. The computed column is not persisted (stored), so it adds no row storage.
2. **Move the column to `json` on purpose.** Do it as an expand-and-contract change (add the new, then remove the old), not with the migration that EF generates ([Q472](#sa-m10/h-q472-native-json-migration-blocks-writes-for-hours)). Then add one JSON index for the rarely used attributes. JSON indexes are GA (generally available) in Azure SQL Database. They work with `JSON_VALUE` equality, `JSON_PATH_EXISTS` and `JSON_CONTAINS`. They have strict limits:
   - only one per `json` column;
   - the table needs a clustered primary key;
   - they can only be built offline, under a Sch-M lock (blocks all access), so build them in a maintenance window.
3. **Give the counting to a search engine.** Azure AI Search does facet counts as a built-in feature. One query returns the matching products and a count per value for every facetable field. Feed it from Azure SQL through change tracking or an outbox. Map the top attributes to their own facetable fields. Complex collections cannot be facetable. So put the rest in one `Collection(Edm.String)` field holding "name=value" text items. Azure SQL stays the main record for price and stock.
4. **Keep the data itself in EF Core.** Use a JSON column for showing and editing. Map the indexed computed columns as read-only properties, so LINQ can filter on them.

```sql
-- Shape only: check the current docs
ALTER TABLE dbo.Products
  ADD AttrSize AS CAST(JSON_VALUE(Attributes, '$.size') AS nvarchar(20));
CREATE INDEX IX_Products_Cat_Size
  ON dbo.Products (CategoryId, AttrSize) INCLUDE (Price, InStock)
  WITH (ONLINE = ON);

-- After Attributes is json: one JSON index for the long tail (offline build)
CREATE JSON INDEX IX_Products_Attributes ON dbo.Products (Attributes);
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Computed columns and B-tree indexes | Fast filters and ranges, works today | One column per attribute, so only for the few busy ones |
| `json` type and a JSON index | Covers the rarely used attributes, can change part of a document with `modify` | Offline build, one index per column, documented support is for equality |
| EAV table (one row per attribute value) | Fully flexible | Each facet joins a very long table to itself, and values lose their types |
| Azure Cosmos DB | Indexes every path by default | Facet counts run across partitions and are paid in RUs (request units), and you move the main data store |
| Azure AI Search | Facets, ranking and spelling tolerance built in | A second store to keep in step and pay for, and results lag by seconds |

Choose Cosmos DB only if the whole catalogue moves for other reasons.

#### Follow-up question and quick answer

> **Follow-up:** Facet counts from Azure AI Search sometimes differ from what Azure SQL says. Is the index broken?
>
> **Quick answer:** Probably not. Each shard (part of the index) returns its top N values and the service merges them. So counts can be too low when there are more different values than `count` asks for. Raise `count` for that facet (Learn notes `count:0` means unlimited), at some cost in speed. Tell users that the indexer (the sync job) may lag.

> 🔗 **Go deeper:** [Non-SARGable predicates](#db-execution-plans/h-non-sargable-predicates) · [Search, and the inverted index](#sd-data-pipelines/h-part-b-search-and-the-inverted-index) · [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail)

### Q472. Native json migration blocks writes for hours

> **Scenario.** A software team upgrades to EF Core 10 and switches to `UseAzureSql`. The next generated migration converts 40 JSON text columns, some on 2 TB tables, to the built-in json type. The release runs three hours and blocks writes. What happened? How do you control database library upgrades from now on?

> **The idea:** A library upgrade can change default column types, and so generate a large schema change. Review every migration before release.

#### Architectural answer

**1. Root cause / core challenge**

This is documented behaviour, not a bug. The EF Core 10 breaking changes page says this. With `UseAzureSql`, or compatibility level 170 or higher, JSON mappings now use the `json` data type by default.

It also says upgrading "will cause a migration to be generated which alters all existing `nvarchar(max)` JSON columns to `json`". Microsoft rates the change as low impact and calls the alter "non-trivial". At 2 TB, that is a big understatement.

Three effects added up:

- **Work grows with data size.** Text becomes binary JSON. So every value in every row is read, converted and written again. That creates transaction log as large as the table, roughly. Azure SQL limits log writing speed for each service tier.
- **Sch-M locks.** `ALTER COLUMN` holds a schema modification lock for the whole rewrite. Sch-M blocks everything, including snapshot reads. Every query on those tables waited behind it.
- **One transaction.** EF Core 10 wraps each migration in its own transaction. All 40 `AlterColumn` operations were in one migration. So the locks on the first tables were held until the last 2 TB table finished.

Nobody chose this. Changing the provider method changed the model, and `migrations add` wrote down the difference.

How to prove it:

- The migration's `Up` method lists 40 `AlterColumn` calls with `type: "json"`.
- During the release, `sys.dm_exec_requests` shows the ALTER session at the head of the blocking chain, with hundreds of sessions waiting on LCK_M_SCH_S.
- `sys.dm_db_resource_stats` shows `avg_log_write_percent` stuck near 100.

**2. Production architectural fix**

1. **Contain it.** If it is still running, cancel it. Azure SQL Database always runs with accelerated database recovery, so the rollback is quick and leaves no row in the migrations history table. Then keep the old mapping and replace the generated migration, so the model snapshot matches the database again:

```csharp
// Option A: stay on nvarchar JSON everywhere until you migrate on purpose
options.UseAzureSql(cs, o => o.UseCompatibilityLevel(160));

// Option B: pin specific mappings while you convert table by table
// (shape only: check the current docs for your mapping type)
modelBuilder.Entity<Tenant>().PrimitiveCollection(t => t.Tags)
    .HasColumnType("nvarchar(max)");
modelBuilder.Entity<Tenant>().OwnsMany(t => t.Rules,
    b => b.ToJson().HasColumnType("nvarchar(max)"));
```

   Option A also turns off other level-170 translations. So choose Option B once you know the columns.

2. **Move to `json` on purpose, one table per release.** Small tables can use a plain `ALTER` in a quiet period, in their own migration, with `SET LOCK_TIMEOUT`. For the 2 TB tables, use expand and contract:
   - add a `json` column that allows empty values (changes only the table description);
   - write to both columns from the application;
   - copy old data in small batches by key, slowed down while you watch the log write percent;
   - switch reads with a feature flag (on/off setting);
   - drop the old column in a later release.
3. **Check every upgrade of the data library.**
   - Make the upgrade its own pull request with no feature changes.
   - Use the breaking changes page as its checklist. EF Core 10 has three more changes that matter at scale. Simpler parameter names cause a burst of new query plans after release. An added Application Name gives EF a separate connection pool from Dapper, which can turn a `TransactionScope` into a distributed one. And `Contains` over list parameters is translated differently.
   - In CI, run `dotnet ef migrations has-pending-model-changes`. Then an upgrade that silently changes the model fails the build.
   - Generate `migrations script --idempotent` and compare it with the last release.
   - Fail the build on `ALTER COLUMN`, drops or renames on tables in a "large tables" list, unless an approved label is present.
4. **Practise on data of production size.** Run the script on a restored copy. Record the time and the highest log rate.

**3. Key trade-offs**

- **Keeping `nvarchar(max)`** delays the benefits of the `json` type (already parsed reads, `modify` in place, JSON indexes). It also leaves a special setting that you must remember to remove.
- **Expand and contract** costs two or three releases per table, plus code to write both columns and monitoring of the copy. It is the only way to keep a 2 TB table writable.
- **Migration policy checks** sometimes raise false alarms. So keep the large-table list clear, with a named owner.
- **One maintenance window** is cheaper if the business accepts a few hours of read-only. Practise it and announce it.

#### Follow-up question and quick answer

> **Follow-up:** Can you not just run the ALTER with `ONLINE = ON` and avoid all of this?
>
> **Quick answer:** Do not assume an online alter covers a type change to `json` on a `max` column. Test it on the restored copy before you rely on it. An online alter may be accepted. It still rewrites 2 TB and creates the same amount of log. So you swap blocking for hours of slowed log writes. Expand and contract lets you control the speed.

> 🔗 **Go deeper:** [SQL Server and Azure SQL: metadata-only or size-of-data?](#db-schema-migrations/h-sql-server-and-azure-sql-metadata-only-or-size-of-data) · [Backfilling in batches with throttling](#db-schema-migrations/h-backfilling-in-batches-with-throttling) · [EF Core 10: safe migrations](#db-schema-migrations/h-9-ef-core-10-safe-migrations)

### Q473. Start-up migrations crash-loop 24 replicas

> **Scenario.** A clinic scheduling software runs EF Core migrations (database changes) from `Database.Migrate()` at start-up. A rolling release starts 24 copies that all try to migrate. Health checks kill the pod holding the migration lock halfway, and the app keeps crashing on a half-changed database. How should production run migrations?

> **The idea:** Changing the database when an app starts ties a long task to health checks. Run migrations as their own release step.

#### Architectural answer

**1. Root cause / core challenge**

The design tied a database change to the start of a pod. Since EF Core 9, `Migrate()` takes a lock on the whole database. So one replica migrated and 23 waited.

But all 24 waited during start-up, so none answered `/healthz`. The liveness probes (is the app alive?) were set for a two-second start, so they failed. The kubelet (Kubernetes agent) killed the waiting pods and the one doing the work.

When the pod holding the lock died, its connection dropped and SQL Server rolled back the running migration. EF Core 10 runs each migration in its own transaction. So the earlier migrations in the batch stayed saved. The database was now at a middle version that no released build expects.

Some migration steps may run outside a transaction (`suppressTransaction: true`). If one was interrupted, those steps stayed, with no history row. Every new pod retried, then failed on "already exists" or was killed again. They went into CrashLoopBackOff (repeated restarts). Meanwhile, the old pods ran against a database that had changed under them.

How to prove it:

- `kubectl describe pod` shows "Liveness probe failed" and rising restart counts.
- `__EFMigrationsHistory` stops one or more migrations before the build's latest.
- The live database contains objects from the next, unrecorded migration.

**2. Production architectural fix**

1. **Recover.** Pause the release and scale the new ReplicaSet (set of pods) to zero. Compare the history table with the database. Fix the half-done steps by hand. Then apply the remaining migrations once, from one process.
2. **Remove `Migrate()` from the app.** Learn recommends a migration bundle (a runnable migration program) for automated release, or a SQL script where the SQL must be reviewed. It also says not to make every replica run migrations when it starts. In CI, build both:
   - `dotnet ef migrations script --idempotent`, which goes to the pull request for review;
   - `dotnet ef migrations bundle --self-contained -r linux-x64`, which is what you deploy.
3. **Run the bundle as a single Job before the release.** Use a Kubernetes Job (or a Container Apps job) with no restarts and a time limit. Run it under a deployment identity with DDL rights. The application identity keeps data rights only. The Deployment rolls out only after the Job succeeds.
4. **Make the old and new versions work together.** Release N+1 includes only changes that add things and do not break old code (expand). Drops and renames go in a later release (contract). Then a failed migration or a rollback never leaves the running version stuck.
5. **Fix the probes.** Liveness must not depend on the database or on start-up work ([Q171](#sa-m04/h-q171-database-coupled-probe-drops-new-connections) is this trap for load balancers). Use a startup probe for slow starts. Add a readiness check that the database version is at least what the build expects. Then a pod stays "not ready" instead of migrating.
6. **Safety rules.**
   - Run `has-pending-model-changes` in CI.
   - Make every step that runs outside a transaction safe to repeat (`IF NOT EXISTS`).
   - Set `SET LOCK_TIMEOUT` on DDL. Add an architecture test that fails if the API project calls `Migrate`.

```yaml
# Shape only: check the current docs
apiVersion: batch/v1
kind: Job
metadata: { name: schema-migrate-r142 }
spec:
  backoffLimit: 0
  activeDeadlineSeconds: 1800
  template:
    spec:
      restartPolicy: Never
      serviceAccountName: schema-deployer   # workload identity with DDL rights
      containers:
        - name: efbundle
          image: myacr.azurecr.io/scheduling-migrations:r142
          args: ["--connection", "$(DEPLOY_CONNECTION)"]
```

```mermaid
flowchart LR
  ci["CI builds image,<br/>bundle and idempotent script"] --> review["SQL script reviewed<br/>in the pull request"]
  review --> job["Kubernetes Job runs<br/>the bundle once"]
  job --> ok{"Job succeeded?"}
  ok -->|"yes"| roll["Rolling update of<br/>24 replicas"]
  ok -->|"no"| stop["Stop: old version keeps<br/>running on expanded schema"]
  roll --> ready["Readiness checks<br/>schema version"]
  db["Azure SQL Database"] --- job
```

*The database changes once, from one process, before any new pod starts. A failure stops the release, not the service.*

**3. Key trade-offs**

- **A separate migration stage** adds a pipeline step, a second identity and an extra build output. That is cheap compared with a crash loop.
- **Expand and contract** doubles the number of releases for a breaking database change.
- **A bundle cannot show its SQL.** Learn says you cannot yet inspect bundles, so keep generating the script for review.
- **Migrating at start-up is still fine** for an internal tool with one instance. Learn says the lock makes it acceptable where simple deployment matters more than review, least privilege and high availability. This SaaS (software service) needs all three.

#### Follow-up question and quick answer

> **Follow-up:** Why not run the bundle in an init container? It still runs before the app starts.
>
> **Quick answer:** An init container (runs before the app in each pod) runs once per pod. So 24 replicas still mean 24 attempts, each open to pod restarts and using the app's identity. A Job runs once per release, with its own identity, time limit and success signal. The release can wait for that signal.

> 🔗 **Go deeper:** [Migrations as a Job, not an init container](#k8s-pod-lifecycle/h-4-migrations-as-a-job-not-an-init-container) · [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)

### Q474. Vector search in Azure SQL or a search service

> **Scenario.** A legal publishing software company wants meaning-based search over 8 million clause embeddings and already runs Azure SQL. The team proposes EF Core 10's `SqlVector` and `VectorDistance()`, not a separate search service. Which questions decide it, and what breaks first at 50 queries per second?

> **The idea:** **Exact** vector search compares the query with every row. That cost grows with the data, so test it at your real load.

#### Architectural answer

**1. Root cause / core challenge**

The proposal mixes up two features. EF Core 10's `SqlVector<float>` and `EF.Functions.VectorDistance()` give **exact** search. A vector (embedding) is a list of numbers that stands for the meaning of a text.

The EF Core provider docs say this "computes the distance between the query vector and every row in the table". They also say it "can be slow for large datasets because SQL Server must scan all rows".

Approximate search (close enough, much faster) is a different feature. It uses a DiskANN vector index, queried with `VECTOR_SEARCH` and `TOP (N) WITH APPROXIMATE`. It is GA in Azure SQL Database.

EF Core gets LINQ for it (`VectorSearch()`, `HasVectorIndex()`) only in EF Core 11, and the EF docs still mark that API experimental. On EF Core 10 you call it with raw SQL.

The maths shows what breaks first (illustrative, 1,536 numbers per vector in float32):

- **Data per query:** 8 million × 1,536 × 4 bytes is about 49 GB of vectors.
- **Work per query:** about 12 billion multiply-and-add steps.
- **At 50 queries a second:** about 2.5 TB of vector data read a second.

The CPU fills up first. Disk reads fill up with it if the vectors do not fit in the buffer pool (database memory). Connection pools fail later, as queries pile up behind the scans.

Prove it with one exact query on a copy (`SET STATISTICS IO, TIME ON`). Then run a 50-QPS (queries per second) load test and watch CPU and `avg_data_io_percent`.

**2. Production architectural fix**

First answer the questions that decide it:

1. **Recall (share of true best matches found).** What recall in the top 10 is acceptable? Build a golden set (test questions with correct answers). Compare approximate results with exact nearest-neighbour results.
2. **Latency.** What p95 is the target at 50 QPS, and at next year's volume?
3. **Filters.** Searches will filter by legal area, tenant and date. The latest version of vector indexes applies `WHERE` conditions during the search (iterative filtering). Add B-tree indexes on the filter columns.
4. **Hybrid (keyword plus meaning).** Lawyers search for exact clause numbers and law names, which needs BM25 (a keyword ranking method). Azure AI Search runs keyword and vector search at the same time. It merges them with Reciprocal Rank Fusion (RRF, combining two ranked lists), with an optional semantic ranker (a model that re-sorts results). In Azure SQL you combine full-text search and vector search yourself.
5. **Operations.** Learn lists the current vector index limits:
   - no partitioning;
   - no TRUNCATE;
   - no DacPac deployment;
   - at least 100 rows before creation;
   - a drop and rebuild after you create new embeddings for most rows.
6. **Cost.** Compare two things. One is extra vCores (and maybe a read replica for search). The other is a search service plus a sync pipeline and security trimming (hiding results a user may not see).

If the answers are "filters yes, only a little hybrid", stay in Azure SQL:

- Create a DiskANN index.
- Query it with raw SQL.
- Consider float16 vectors. They are GA in Azure SQL Database and use half the storage.
- Run search on a read replica if your tier offers one, after checking that the replica can use the vector index.

If the answers include strong hybrid ranking, semantic reranking or facets, use Azure AI Search and keep Azure SQL as the source of truth.

```csharp
// Shape only: EF Core 10 has no LINQ for VECTOR_SEARCH, so use raw SQL
var qv = new SqlVector<float>(embedding);
var hits = await db.Database.SqlQuery<ClauseHit>($"""
    SELECT TOP (10) WITH APPROXIMATE c.Id, c.DocumentId, r.distance AS Distance
    FROM VECTOR_SEARCH(TABLE = dbo.Clauses AS c, COLUMN = Embedding,
                       SIMILAR_TO = {qv}, METRIC = 'cosine') AS r
    WHERE c.Jurisdiction = {jurisdiction}
    ORDER BY r.distance
    """).ToListAsync(ct);
```

```mermaid
flowchart TD
  q1{"Strong keyword or<br/>semantic ranking needed?"} -->|"yes"| ais["Azure AI Search,<br/>hybrid with RRF"]
  q1 -->|"no"| q2{"Recall and p95 met by<br/>DiskANN on a copy?"}
  q2 -->|"no"| ais
  q2 -->|"yes"| sql["Azure SQL Database<br/>vector index via raw SQL"]
  ais --> src["Azure SQL Database<br/>stays source of truth"]
  sql --> exact["Exact VectorDistance only<br/>for small filtered sets"]
```

*Use exact distance only to re-rank small sets of candidates, never for 8 million rows at 50 QPS.*

**3. Key trade-offs**

- **Staying in Azure SQL** means one store and no sync delay. But vector search competes with normal transactions for CPU, and you must write the hybrid ranking yourself.
- **Azure AI Search** gives HNSW (a fast approximate index), hybrid RRF, semantic ranking and facets. It costs a second service, an indexing pipeline, indexing delay, and permission filters that you must copy correctly.
- **Approximate search** loses a little recall, which you measure, for far less work. Measure recall again when the model or filters change.
- **The experimental EF Core 11 API** is tempting. Raw SQL on EF Core 10 LTS (long-term support) is the stable way.

#### Follow-up question and quick answer

> **Follow-up:** Recall looks fine in tests. But lawyers complain that results miss clauses with the exact phrase they typed. What is wrong?
>
> **Quick answer:** Embeddings capture meaning, not exact words, so a rare law number can rank below text that only means something similar. Add a keyword search (full-text in SQL, or hybrid in Azure AI Search) and combine the two rankings. Add exact-phrase queries to the golden set, so tests show the problem.

> 🔗 **Go deeper:** [Azure SQL: a DiskANN index over existing rows](#rag-embeddings-indexes/h-9-azure-sql-a-diskann-index-over-existing-rows-t-sql) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live) · [Hybrid search and reranking](#rag-hybrid-rerank)

### Q475. Sensitive data logging leaks patient data

> **Scenario.** A video health appointment platform turned on `EnableSensitiveDataLogging` to debug a live incident and never turned it off. Three months later, an audit finds patient names and birth dates in 40 GB of Application Insights traces. How do you clean up, and which safety rules stop it happening again?

> **The idea:** **Sensitive data logging** writes real values into logs. Logs are copied and kept, so the data spreads.

#### Architectural answer

**1. Root cause / core challenge**

By default, EF Core logs SQL without the parameter values. EF Core 10 also hides fixed values written into the SQL by default. `EnableSensitiveDataLogging` turns off both protections. Then every "Executed DbCommand" log line, and every EF exception message, contains the real values.

Those lines go through `ILogger` into OpenTelemetry. They end up in the workspace's `AppTraces` table, with exception messages in `AppExceptions`. For three months, every booking query wrote patient names and birth dates into a store.

The people who can read it were chosen for debugging, not for patient data. Under UK GDPR, health data is special category (extra protected) data. So this may be a personal data breach, not just messy logs.

The developer did what the incident needed. But the system had no expiry date on the switch, no check by environment and no scanning of telemetry (logs and metrics).

How to find how far it went:

- Query `AppTraces` for EF command messages that contain parameter values. Group by day to find the first and last time and the amount.
- Do the same for `AppExceptions` and `AppDependencies`.
- List every copy of the data: exports to storage, Sentinel, saved query results, alert emails and dashboards.

**2. Production architectural fix**

1. **Stop the leak.** Remove the flag and release again. In production settings, raise `Microsoft.EntityFrameworkCore.Database.Command` to `Warning`. Confirm that matching log entries drop to zero.
2. **Limit access.** Restrict who can read the affected tables, using table-level access or a separate workspace. If query auditing is on, use it to find who read the data.
3. **Treat it as a possible breach, now.** Bring in the DPO (data protection officer) and the legal team. Under UK GDPR, you must report a notifiable breach to the ICO (the UK data regulator). Do this within 72 hours of learning about it, unless it is unlikely to cause a risk. If the risk is likely to be high, you must tell the patients. Write down the decision either way. Keep counts and proof of how far it went, not copies of the data.
4. **Remove the data the right way.** Learn offers two APIs, and neither can be undone:
   - **Delete Data API:** marks matching rows as deleted, usually within minutes, up to 10 requests an hour per workspace.
   - **Purge API:** for removal that GDPR requires. 50 requests an hour, a promise to finish within 30 days, and you need the Data Purger role. Microsoft recommends the Delete Data API and allows purges only for GDPR compliance.

   Let the DPO choose. Basic and Auxiliary tables cannot be purged. Data copied to the Sentinel data lake is not purged with the workspace. Then clean every exported copy.
5. **Keep data for less time.** Set retention (how long data is kept) on `AppTraces` to the shortest time that investigations need (illustrative: 30 days). Learn notes that deleting data does not change the bill; retention does.
6. **Safety rules.**
   - Allow the flag only in Development in code. Fail start-up if it is set anywhere else.
   - Allow use in production only through an emergency flag with a time limit. It expires automatically and alerts the owner while it is on.
   - Add a span processor (`BaseProcessor<Activity>`) that removes database statement attributes.
   - Add a transformation at ingestion (when data arrives) that drops matching patterns, on tables that support it.
   - Run a scheduled KQL alert that searches telemetry for birth date patterns.

```csharp
// Shape only: check the current docs
builder.Services.AddDbContextPool<ClinicDb>((sp, o) =>
{
    o.UseAzureSql(cs);
    var env = sp.GetRequiredService<IHostEnvironment>();
    if (env.IsDevelopment())
        o.EnableSensitiveDataLogging().EnableDetailedErrors();
});

// Fail fast if someone wires it up elsewhere
if (!app.Environment.IsDevelopment() &&
    app.Configuration.GetValue<bool>("Ef:SensitiveLogging"))
    throw new InvalidOperationException("Sensitive EF logging is Development-only.");
```

**3. Key trade-offs**

- **Delete Data API against Purge:** delete is fast, but it only marks the data. Purge meets GDPR erasure rules but takes up to 30 days and has request limits. Neither can be undone, so check every filter with a KQL query first.
- **Short retention** limits the harm of the next leak, but you cannot look back as far. If you need longer, keep investigation data in a separate table with limited access.
- **Ingestion transformations and processors** cost engineering time and add a little delay. But Learn ranks them highest: data you never store never needs deleting.
- **Emergency flags** still allow sensitive logging in production. The expiry and the alert make it a deliberate, recorded choice.

#### Follow-up question and quick answer

> **Follow-up:** The on-call engineer says they really need parameter values to debug a live problem next week. What do you allow?
>
> **Quick answer:** First, repeat the problem on a masked copy of the data (sensitive values hidden). If you must use production, use the time-limited flag on one replica only, logging to a separate restricted table with short retention. Record the decision, and make the switch turn itself off.

> 🔗 **Go deeper:** [Transformations: the cheapest byte is the one you never store](#sre-azure-monitor/h-transformations-the-cheapest-byte-is-the-one-you-never-store) · [Retention: interactive and long-term](#sre-azure-monitor/h-retention-interactive-and-long-term) · [Privacy by design](#ea-data-ai/h-privacy-by-design-lawful-basis-dpias-and-the-right-questions)

### Q476. One query filter for tenant and soft delete leaks leavers

> **Scenario.** An HR software service uses one global query filter for both soft delete (marked deleted) and customer separation. A developer adds `IgnoreQueryFilters` so an admin screen can show deleted staff. It now lists leavers from every customer. How do EF Core 10 named query filters change the design? Which tests catch this kind of bug?

> **The idea:** Hiding deleted rows is a display choice; separating customers is a security limit. Keep the two filters apart.

#### Architectural answer

**1. Root cause / core challenge**

Two different kinds of rule were joined into one expression: `!s.IsDeleted && s.TenantId == _tenantId`.

- **Soft delete (marked deleted) is a business view.** Some screens have a good reason to skip it.
- **Tenant (customer) separation is a security limit.** Code that serves tenants should never skip it.

Before EF Core 10, the team had little choice. Learn says calling `HasQueryFilter` again replaces the earlier filter. So the documented method was to join conditions with `&&`, which "does not allow to selectively disable a single filter".

`IgnoreQueryFilters()` then removes every filter on the query. The developer asked to "include deleted" and also got "include every tenant". The developer was not careless. The API had only one switch, and skipping for convenience was the same switch as skipping security.

How to prove it:

- Take the SQL for the admin endpoint from the Application Insights dependency data. It has no `TenantId` condition.
- Count the different `TenantId` values in the endpoint's result for one caller.
- Use request logs to list who opened the screen since the release. This is HR personal data, so bring in the data protection officer early. This may be a breach you must report.

**2. Production architectural fix**

1. **Contain it.** Turn off the admin screen, or hotfix it with a clear tenant `Where`. Then work out the exposure from the request logs.
2. **Split the filter with EF Core 10 named filters.** Each filter gets a name. A query can turn off only the filters it names. Apply both filters automatically to every entity that implements `ITenantOwned`. Then a new entity cannot ship without the tenant filter.
3. **Let the admin screen ignore only soft delete.** Use `IgnoreQueryFilters([Filters.SoftDelete])`. The tenant filter stays on.
4. **Ban the version with no parameters.** Ban `IgnoreQueryFilters` with no arguments using the banned-API analyser (RS0030). Offer an `IncludeDeleted()` method instead. Some work really does cross tenants, such as platform support. It goes through a separate, audited context with its own identity and role. It is never a flag in tenant code.
5. **A last defence in the database.** Add Azure SQL row-level security (the database filters rows). A `DbConnectionInterceptor` calls `sp_set_session_context` with the tenant ID every time a connection opens. Learn says `@read_only = 1` stops the value changing until the connection returns to the pool. Add a filter rule for reads and a block rule (`AFTER INSERT`) for writes. Then a future EF mistake returns nothing instead of everything.
6. **Tests that catch this kind of bug.**
   - **Two-tenant integration test** on real SQL. Create test data for tenants A and B, each with active and deleted staff. Call every endpoint as A, and check that no B identifier appears in any response.
   - **Model test.** Go through the model's entity types. Check that every `ITenantOwned` type has a filter named `Tenant` (shape only — check the current metadata API).
   - **Database test.** With RLS on and the session context set to A, `SELECT COUNT(*) ... WHERE TenantId <> A` returns 0.

```csharp
// Shape only: API names checked on Learn, conventions are illustrative
modelBuilder.Entity<Staff>()
    .HasQueryFilter(Filters.Tenant, s => s.TenantId == _tenantId)
    .HasQueryFilter(Filters.SoftDelete, s => !s.IsDeleted);

// Admin screen: leavers, still inside the caller's tenant
var leavers = await db.Staff
    .IgnoreQueryFilters([Filters.SoftDelete])
    .Where(s => s.IsDeleted)
    .ToListAsync(ct);

public static class Filters
{
    public const string Tenant = "Tenant";
    public const string SoftDelete = "SoftDelete";
}
// BannedSymbols.txt (RS0030):
// M:Microsoft.EntityFrameworkCore.EntityFrameworkQueryableExtensions.IgnoreQueryFilters``1(System.Linq.IQueryable{``0})
```

**3. Key trade-offs**

- **Named filters need EF Core 10.** EF Core 10 needs .NET 10, so the fix may force an upgrade sooner. Until then, use two separate code paths, not one joined filter.
- **RLS adds a condition to every query.** Start indexes with `TenantId`, check query plans for slowdowns, and test the session context setup with connection pooling.
- **The two-tenant tests are slower** than unit tests. Run them on every pull request that touches data access, and run all of them each night.
- **A separate platform context** is more code. But it makes cross-tenant access a visible, recorded decision.
- **One database per tenant** removes the shared-table risk completely. Choose it for tenants whose contracts require physical separation.

#### Follow-up question and quick answer

> **Follow-up:** RLS is in place. Why keep the EF tenant filter at all?
>
> **Quick answer:** The EF filter is the main control. It shapes every query, so indexes and joins are planned with the tenant condition. RLS is the last safety net for when code is wrong. It does nothing for caches, exports or logs. So you want both layers, with tests on each.

> 🔗 **Go deeper:** [BOLA and IDOR: "is this object yours?"](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours) · [Tenant isolation end to end](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants)

## API surface: minimal APIs, Native AOT, versioning, output caching and rate limiting (Q477–Q485)

These cases are about what your API exposes: endpoints, access checks, versions, caching and limits.

### Q477. Moving 600 controller actions to minimal APIs for speed

> **Scenario.** A software company has 600 MVC controller actions, many action filters and custom model binding rules. It wants to move to minimal APIs "for speed" at a steady 2,000 RPS. What would it really gain and lose? How would you move step by step, if at all?

> **The idea:** "For speed" needs a measurement. If the framework is a small part of each request, changing it gains little.

#### Architectural answer

**1. Root cause / core challenge**

The request is based on a guess that nobody has measured. Learn does say minimal APIs have "reduced overhead compared to controllers" (less extra work) and recommends them for new projects. But at a steady 2,000 RPS, the question is this.

What share of each request does the MVC pipeline (the controller processing steps) take? That means choosing the action, model binding (filling parameters from the request), filters and building the result.

In a typical business API, most of the delay is I/O: database calls, calls to other services and serialisation. Removing framework overhead then saves CPU, not milliseconds that users notice.

How to prove it before anyone rewrites anything:

- **Profile a load like production** with `dotnet-trace` or the Application Insights profiler. Add up all the CPU under the MVC pipeline calls. Compare it with the total CPU per request.
- **Build a small A/B trial.** Move two typical endpoints to minimal APIs in the same app, one with many filters and one plain. Run the same load with Azure Load Testing. Compare CPU per request and p99.
- **Work out the money.** Suppose the saving is 5% of CPU (illustrative). Check whether that removes an instance from the plan. If it does not, there is no business case.

What they would lose, from Learn's "consider controllers if you need" list:

- extending model binding (`IModelBinderProvider`, `IModelBinder`);
- advanced validation (`IModelValidator`);
- application parts and the application model, where custom conventions live;
- OData (a standard for querying over URLs).

Their "heavy action filters" map to endpoint filters (`IEndpointFilter`), but the contract is different. There is no `ActionExecutingContext` and no `ModelState`. So you rewrite each filter; you cannot just rename it. .NET 10 closes one gap: minimal APIs now have built-in validation through `AddValidation()`.

**2. Production architectural fix**

1. **Decide with data.** If the profile shows the MVC pipeline uses a small share of CPU, stop. Spend the three months on the I/O that the profile does show, such as round trips and N+1 queries.
2. **If there is a real reason, name it.** Good reasons are Native AOT (MVC is not supported; minimal APIs are) and start-up time for scale-to-zero (no instances when idle). A cleaner new API is another. Move for that reason, and only where it applies.
3. **Run both styles in one app.** `AddControllers()` and `MapControllers()` work beside `MapGroup`. Write **new** endpoints as minimal APIs. Leave the 600 actions alone unless a profile names them.
4. **Move shared behaviour first.**
   - Action filters become endpoint filters attached to a group, or middleware if they do not need endpoint arguments.
   - Custom model binding becomes static `BindAsync` or `TryParse` methods on parameter types, or `[AsParameters]`.
   - Validation uses `AddValidation()`.
5. **Move busy endpoints one route at a time (the strangler pattern: replace piece by piece).** For each route, delete the controller action in the same commit that adds the new mapping. Use contract tests to prove they behave the same. Check the same OpenAPI document, status codes, `ProblemDetails` (standard error format) shape and headers.
6. **Safety rule.** Run a load test in CI that tracks CPU per request for the moved routes. If the gain does not appear, stop moving them.

```csharp
// Shape only: check names in the minimal APIs docs
builder.Services.AddControllers();       // the existing 600 actions stay
builder.Services.AddValidation();        // .NET 10 minimal API validation
var app = builder.Build();

app.MapControllers();
var quotes = app.MapGroup("/api/v2/quotes")
    .RequireAuthorization()
    .AddEndpointFilter<AuditFilter>();   // replaces the [Audit] action filter
quotes.MapGet("/{id:int}", GetQuote);
```

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Full rewrite | One style, and AOT becomes possible | Months of risk of different behaviour, for a saving that may be hidden by I/O time |
| New endpoints only | No risk to existing behaviour, team learns slowly | Two styles in one codebase, so write down the rules |
| Busy routes only | The gain is where the profile says | Tests per route, and shared code exists twice for a while |
| Stay on controllers | Keeps conventions, filters and binders | No AOT, and a little more CPU per request |

Choose the full move only for a service that needs Native AOT, or is small enough to rewrite in one sprint.

#### Follow-up question and quick answer

> **Follow-up:** The CTO says Microsoft recommends minimal APIs. So is staying on controllers not technical debt?
>
> **Quick answer:** The recommendation is for new projects. Learn still lists controllers for large apps that need MVC features such as binders and the application model, and this app does. Technical debt is code that blocks a goal you have, so unless AOT or a measured CPU cost is that goal, 600 working actions are not debt.

> 🔗 **Go deeper:** [Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) · [Stalled strangler at 70 percent](#sa-m05/h-q235-stalled-strangler-at-70-percent)

### Q478. Six endpoints outside the group ship anonymous

> **Scenario.** A finance company groups its minimal APIs with `MapGroup` and puts `RequireAuthorization` on each group. A code change moved six endpoints into a new file mapped straight onto the app. A security test finds them open without sign-in. How do you make access checks secure by default and prove it in CI?

> **The idea:** A rule on a group covers only that group. A default **fallback** rule protects endpoints that someone forgot.

#### Architectural answer

**1. Root cause / core challenge**

`RequireAuthorization` on a route group is a convention. It adds authorisation (access permission) data to the endpoints mapped **on that group**, and nothing else. The six endpoints were mapped on `app`, so they had no authorisation data.

So the authorisation middleware had nothing to enforce. Learn says the fallback policy (the rule used when nothing else is set) "is selected when the authorization middleware can't build a policy from authorization metadata". The app never set one.

With no fallback, the request is allowed. Authentication (checking who you are) still ran and read any token, but nothing required one.

This is opt-in security: every group, and every future file, must remember to turn it on. The code change was reasonable. The design made forgetting silent.

How to prove it and measure the exposure:

- **List the endpoints.** Get `EndpointDataSource` in a test host and list each route's metadata. The six show neither `IAuthorizeData` nor `IAllowAnonymous`.
- **Query request data.** In Application Insights, find requests to those routes since the release that returned 2xx (success) with no signed-in user. That shows whether anyone found them before the security tester did.

```mermaid
flowchart TD
    A["Request matched to an endpoint"] --> B{"AllowAnonymous metadata?"}
    B -->|"Yes"| C["Allowed without a user"]
    B -->|"No"| D{"Authorize metadata from group or endpoint?"}
    D -->|"Yes"| E["Evaluate the combined policy"]
    D -->|"No"| F{"FallbackPolicy set?"}
    F -->|"Yes"| G["Authenticated user required"]
    F -->|"No"| H["Allowed anonymously: the six endpoints"]
```

**2. Production architectural fix**

1. **Contain it.** Map the six endpoints inside the protected group and deploy. Treat any anonymous success you find as a security incident.
2. **Deny by default.** Set `AuthorizationOptions.FallbackPolicy` to `RequireAuthenticatedUser()`, as Learn shows. Now every endpoint with no metadata needs a signed-in user. Consider making the fallback also require your API scope (permission), not just any valid token.
3. **Mark public endpoints clearly.** Use `AllowAnonymous()` only on health probes, signed webhooks and `.well-known` routes. Take care: `AllowAnonymous` wins over any `RequireAuthorization` on the same endpoint. On a group, it opens every endpoint in the group.
4. **Keep the order right.** `UseAuthentication` and `UseAuthorization` must run before the endpoints. Learn notes that the fallback applies only to requests that the authorisation middleware handles. For example, static files served earlier in the pipeline are not covered.
5. **Write the code so the mistake is hard to make.** Create one root `api` group in `Program.cs` with the base policy. Feature modules receive a `RouteGroupBuilder`, not `WebApplication`. Then the easy way is the safe way.
6. **Prove it in CI:**
   - **Metadata test.** Every endpoint must declare either authorise or anonymous. The list of anonymous ones must match a reviewed allow-list, owned by the security team through CODEOWNERS (a file that names required reviewers).
   - **Behaviour test.** Call every route not on the list without a token, using sample route values, and expect 401 (not signed in).
   - **Function-level test.** Call admin routes with a low-rights token and expect 403 (not allowed).
   - Optionally, run a DAST scan (tests the running app from outside) without sign-in against the staging slot.

```csharp
// Shape only: check names in the authorization and routing docs
builder.Services.AddAuthorization(o => o.FallbackPolicy =
    new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());

[Fact]
public void Every_endpoint_declares_its_authorisation()
{
    using var factory = new WebApplicationFactory<Program>();
    var eps = factory.Services.GetRequiredService<EndpointDataSource>()
        .Endpoints.OfType<RouteEndpoint>().ToList();
    Assert.Empty(eps.Where(e => e.Metadata.GetMetadata<IAuthorizeData>() is null
                             && e.Metadata.GetMetadata<IAllowAnonymous>() is null)
                    .Select(e => e.RoutePattern.RawText));
    Assert.Equal(ApprovedAnonymous.Routes, eps
        .Where(e => e.Metadata.GetMetadata<IAllowAnonymous>() is not null)
        .Select(e => e.RoutePattern.RawText).Order());
}
```

**3. Key trade-offs**

- **The fallback policy can break probes and monitoring tools** that never sent a token. List them before you turn it on, and test the Kubernetes or Container Apps probes in staging.
- **The fallback only requires sign-in.** A signed-in customer can still reach an admin route unless that route has a role or scope policy. The function-level tests cover this gap.
- **The allow-list needs an owner.** If anyone can edit it, the test only records a public endpoint. It does not approve it.
- **Behaviour tests need sample route values** for hundreds of routes. Generate them from the OpenAPI document instead of writing them by hand.

#### Follow-up question and quick answer

> **Follow-up:** The metadata test passes. Could a new endpoint still be protected too weakly?
>
> **Quick answer:** Yes. `RequireAuthorization()` with no policy passes the test but only asks for a signed-in user. Add a snapshot test that lists each route and verb with its policy names, so any change shows in review, and add negative tests that use low-rights tokens.

> 🔗 **Go deeper:** [BFLA: "may you call this function at all?"](#sec-owasp-web-api/h-2-bfla-may-you-call-this-function-at-all) · [Fail-open authorisation fallback exposes bookings](#sa-m05/h-q238-fail-open-authorisation-fallback-exposes-bookings)

### Q479. Native AOT returns empty JSON that JIT tests missed

> **Scenario.** A parcel tracking minimal API moves to Native AOT (compiled ahead of time) on a chiseled .NET 10 image. Start-up falls from 3 s to 200 ms. Some replies now come back as empty JSON objects and one endpoint throws, though every test passed under JIT. Why, and how do you make AOT safe?

> **The idea:** **Native AOT** builds everything ahead of time and can remove code that reflection needs. Test the published build, not only the normal one.

#### Architectural answer

**1. Root cause / core challenge**

The tests and production ran different programs.

- **The tests ran the JIT build** (compiled while running). Learn says a `PublishAot` project still uses JIT when run locally. Full AOT checks happen only at publish. So `WebApplicationFactory` tested a runtime with full reflection (code that reads type details at run time).
- **Production ran a closed binary.** Unused code was removed (trimming). It could not create new code at run time. It kept type details only for code the compiler could see.

System.Text.Json is where this difference shows first:

- **Endpoints that throw.** Since .NET 8, trimmed and AOT apps turn off reflection-based serialisation by default. A type not registered on a `JsonSerializerContext` throws `InvalidOperationException` ("Reflection-based serialization has been disabled"). The usual causes are anonymous types and types returned as `object`.
- **Empty objects.** These usually have one of two causes:
  - Someone set `JsonSerializerIsReflectionEnabledByDefault=true` to hide that error. Learn's breaking change note says reflection over trimmed code "might or might not output the correct serialization data". Property details that the compiler never saw are gone.
  - A member is declared as a base type or `object`, and its real type is not registered. So only the declared shape is written.
- **The image is a second possible cause of the error.** Learn says the chiseled (very small) `-aot` `runtime-deps` images have no ICU (language and culture data) or tzdata (time zone data). So converting a parcel arrival time to a depot's local time with `TimeZoneInfo` fails there. But it passed on the test image.

How to prove which cause it is:

- Read the publish log. The trim and AOT warnings (IL2026, IL3050) and the Request Delegate Generator (RDG) messages name the problem places. Learn says RDG messages are warnings that do not fail the build.
- Check the `.csproj` for the reflection setting.
- Read the exception type that the endpoint throws.
- Run the published program in the chiseled image and compare its responses with the JIT build.

**2. Production architectural fix**

1. **Contain it.** Roll back to the earlier JIT image. Keep one replica warm to cover slow start-up (see [Q64](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost)). Wrong tracking data is worse than a slow first request.
2. **Make JIT behave like AOT for JSON.** Set `JsonSerializerIsReflectionEnabledByDefault` to `false` yourself. Learn says the behaviour is the same on CoreCLR (the normal runtime) and Native AOT. So your existing JIT tests now fail on any unregistered type.
3. **Register every type that is sent or received.** Put them all in one source-generated context (code made at build time). Insert it at the front of `TypeInfoResolverChain`, as the `webapiaot` template does:
   - return real named types or `TypedResults`, never anonymous types;
   - mark type families (base and child types) with `[JsonDerivedType]`;
   - use the generic `JsonStringEnumConverter<T>`, because Learn says the non-generic one is not supported under Native AOT.
4. **Fail the build on warnings.** Learn's promise has a condition: with no AOT warnings at publish, the app should behave like the JIT build. So make IL2xxx, IL3xxx and RDG warnings errors in the publish job. Check that your setting reaches the AOT compiler (shape only — check the current docs).
5. **Test what you ship, not the source.** CI publishes the AOT image, starts it as a container, and runs the API contract tests over HTTP against it. The tests compare responses with the OpenAPI schema (description of the data shape), so an empty `{}` fails. Measure start-up in the same job.
6. **Choose the image on purpose.** Either set `InvariantGlobalization` and use UTC with IANA time zone data that you ship. Or use the `-extra` image, which Learn says includes tzdata and ICU.

```xml
<!-- Shape only: property names checked on Learn -->
<PropertyGroup>
  <PublishAot>true</PublishAot>
  <JsonSerializerIsReflectionEnabledByDefault>false</JsonSerializerIsReflectionEnabledByDefault>
  <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
</PropertyGroup>
```

```csharp
builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.TypeInfoResolverChain.Insert(0, TrackingJson.Default));

[JsonSerializable(typeof(ParcelStatus))]
[JsonSerializable(typeof(TrackingEvent[]))]
internal partial class TrackingJson : JsonSerializerContext { }
```

**3. Key trade-offs**

- **Source-generated contexts are a list you must maintain.** Setting reflection to `false` in tests keeps that list correct.
- **AOT publishing is slower and specific to each platform.** You publish for each runtime identifier (operating system and CPU type). Learn says a Linux binary runs only on the same or a newer version of the distribution.
- **Fewer diagnostic tools.** Keep the separate symbol files, so crash dumps stay readable.
- **The `-extra` image is larger** but removes a group of language and time zone surprises. Choose invariant mode only if no code needs culture or time zone data.
- **Expression trees are interpreted (run step by step) under AOT.** Any library that relies heavily on LINQ expressions gets slower, not faster.

#### Follow-up question and quick answer

> **Follow-up:** Could you have got most of the faster start-up without Native AOT?
>
> **Quick answer:** Partly. ReadyToRun (partly compiled ahead) cuts JIT work at start-up and keeps full reflection, and `CreateSlimBuilder` removes some start-up services. Measure both against the 200 ms target. If neither comes close, keep one warm replica: it is the cheapest sure cure for slow starts from zero.

> 🔗 **Go deeper:** [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum) · [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in)

### Q480. Native AOT as a mandate versus service by service

> **Scenario.** A national rail company's architecture board wants every new .NET 10 microservice built with Native AOT for more pods per node and faster start. But the systems rely on EF Core, reflection-based mappers and a plug-in loader. Where does AOT pay off, where does it block you, and how do you decide per service?

> **The idea:** Native AOT needs all code to be known when you publish. Decide service by service, based on its libraries and its start-up needs.

#### Architectural answer

**1. Root cause / core challenge**

The board treats Native AOT as a compiler setting. It is really a promise: everything the program needs must be known at publish time. Learn lists what that rules out:

- no loading code at run time, such as `Assembly.LoadFile`;
- no `Reflection.Emit` (creating code at run time);
- trimming is required;
- `System.Linq.Expressions` runs only in interpreted form.

Each of the three parts of these systems breaks that promise:

- **EF Core.** EF's NativeAOT support relies on precompiled queries. The EF docs call both "highly experimental" and "not yet suited for production use". LINQ queries built at run time cannot be precompiled at all. Check whether a later EF release has changed this before you decide.
- **Reflection-based mappers** (copy one object to another). They read members that the trimmer cannot see. Compiled expression trees fall back to the interpreter, so they get slower.
- **The plug-in loader.** Learn says trimming "relies on seeing all assemblies at build time". A loader built on `LoadFrom` cannot work, by design.

The benefit is also not the same everywhere. Learn says AOT matters most "for workloads with a high number of deployed instances". So the value depends on the number of replicas, how often a service scales from zero, and memory per replica. It does not depend on the service being new.

How to measure it:

- **Trial-publish each candidate** with `PublishAot` and count the warnings per package.
- **Compare start-up time and memory use** for JIT, ReadyToRun and AOT builds of one typical service.
- **Put a price on the gain.** For example (illustrative): replicas × memory saved × hours. Then add scale-outs per day × the start-up time difference during traffic jumps after disruption.

```mermaid
flowchart TD
    A["New service proposal"] --> B{"Plug-ins or MVC or OData?"}
    B -->|"Yes"| J["JIT, consider ReadyToRun"]
    B -->|"No"| C{"EF Core LINQ on the hot path?"}
    C -->|"Yes"| J
    C -->|"No"| D{"Many replicas or scale from zero?"}
    D -->|"No"| J
    D -->|"Yes"| E{"Warning-free AOT publish?"}
    E -->|"No"| F["Fix dependencies, then retry"]
    E -->|"Yes"| G["Native AOT, tested as the published binary"]
```

**2. Production architectural fix**

1. **Replace the order with a standard.** Make every shared library AOT-*compatible*. Make AOT-*published* services the default only where the rules above say so. Record each JIT exception with its reason.
2. **Prepare the libraries now.** Set `IsAotCompatible` on internal packages, so the trim and AOT analysers run on every build. Use `VerifyReferenceAotCompatibility` to flag dependencies without that marking (warning IL3058). Learn says that marking is new in .NET 10, so older packages show many warnings.
3. **Pick the clear winners.** These are stateless (keep no data between requests) minimal API, gRPC and worker services with few dependencies and uneven or high replica counts. Examples: live departure board feeds, sending disruption notices to many users, and KEDA-scaled event consumers (KEDA adds pods based on queue length). Learn lists minimal APIs, gRPC and worker services as the supported ASP.NET Core app types.
4. **Replace the blockers that you can replace.**
   - Move to mappers generated at build time, or simple mapping written by hand.
   - Replace the plug-in loader. Include plug-ins at build time, as packages that a source generator registers. Or run plug-ins in a separate process behind a gRPC contract.
5. **Keep the data-heavy services on JIT.** Use ReadyToRun to cut JIT work at start-up, and an EF compiled model to cut model-building time. Learn says tiered compilation later replaces busy ReadyToRun code with fully optimised JIT code. So speed under steady load stays the same.
6. **Check each move.** A service ships as AOT only when it meets three tests. It has a publish with no warnings. Contract tests run against the published container. A measured gain is written into its decision record.

```xml
<!-- Shared libraries: shape only, names checked on Learn -->
<PropertyGroup>
  <IsAotCompatible>true</IsAotCompatible>
  <VerifyReferenceAotCompatibility>true</VerifyReferenceAotCompatibility>
</PropertyGroup>
```

**3. Key trade-offs**

| Model | Wins | Costs |
| --- | --- | --- |
| Native AOT | Fastest start-up, smallest images, less memory per replica | Nothing can load at run time, slower builds for each platform, experimental EF support, interpreted expressions |
| ReadyToRun | Faster start-up, keeps full reflection, EF and plug-ins | Compiled files two to three times larger (Learn), and a smaller start-up gain than AOT |
| Plain JIT | Simplest, and best for long-running, data-heavy services | Slowest cold start |

Choose differently when a service never drops below a few replicas that are always on. Then start-up time hardly matters and JIT is fine.

#### Follow-up question and quick answer

> **Follow-up:** Does having two build styles across all the systems not cost more than it saves?
>
> **Quick answer:** Only if they grow apart. Every library is AOT-compatible anyway, so the difference is one property, one publish job in the shared pipeline template and one base image family. Limit it to two profiles, and review the AOT list every three months against measured density and start-up time.

> 🔗 **Go deeper:** [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) · [Architecture fitness functions](#ea-interview-tier1/h-q18-what-are-architecture-fitness-functions-and-how-would-you-measure-architecture-health)

### Q481. Retiring v1 when 70 percent of partners stay

> **Scenario.** A vehicle data platform releases breaking changes as new URL versions for 300 fleet partners. Two years later, 70% of traffic still uses v1 and three copies of the business logic are kept. How do you design versions, end-of-life warnings and forced shutdown dates so old versions really retire?

> **The idea:** Adding versions is easy; ending them needs a plan. Without warnings and dates, old versions live on.

#### Architectural answer

**1. Root cause / core challenge**

The team built a way to *add* versions but no way to *end* one. Four gaps add up:

- **Versions made by copying.** Each breaking change copied the code. So every fix ships three times, and partners on v1 pay nothing for that.
- **No warning.** Nothing in a v1 response tells a partner that it is deprecated (due to be removed). No date says when it stops.
- **No measurement.** Nobody can say which partners and which operations make up the 70%. "Partners won't move" is a guess.
- **No enforcement.** v1 still works. So moving costs a partner effort and gives them nothing. Staying makes sense for them.

How to prove it:

- Group gateway or Application Insights requests by partner client ID, API version and operation. Usually a few large partners make most v1 traffic, and most partners use only a few v1 operations.
- Compare the OpenAPI specs of v1, v2 and v3 with a tool that finds breaking changes. List what really broke. Often it is a few renamed fields and one changed enum.

**2. Production architectural fix**

1. **First, merge the three copies.** Keep one core domain model (business objects), the latest one. v1 and v2 become thin adapters at the edge that convert requests and responses to and from the core. Protect each adapter with contract tests replayed from recorded partner traffic. Then an old version costs a mapping layer, not a whole codebase.
2. **Change the rules for changes.**
   - Changes that only add things never get a new version: new optional fields, new endpoints, new enum values.
   - Publish a tolerant reader rule in the contract: clients must ignore unknown fields and handle unknown enum values.
   - An OpenAPI comparison in CI fails any breaking change that does not raise the version.
   - Support only the current version and the one before it at most, with a published overlap period.
3. **Warn in the protocol and in people's email.**
   - The `Asp.Versioning` library (10.0 targets .NET 10) sends `api-supported-versions` and `api-deprecated-versions` headers when `ReportApiVersions` is on.
   - Its version policies also send the `Deprecation` header from RFC 9745 (published in March 2025), as a structured date such as `@1688169599`. They send the `Sunset` header (shutdown date) from RFC 8594. `Link` entries with `rel="deprecation"` and `rel="sunset"` point to the migration guide. RFC 9745 says the sunset date must not be earlier than the deprecation date.
   - Headers alone retire nothing, because no partner's code reads them. Send each partner its own usage report: "your integration made these v1 calls on these four operations last week; here is the v3 mapping."

```csharp
// Shape only — check the Asp.Versioning version-policies docs
builder.Services.AddApiVersioning(o =>
{
    o.ReportApiVersions = true;
    o.Policies.Deprecate(1.0)
        .Effective(2027, 1, 31)
        .Link("https://developer.example.com/migrate/v1-to-v3");
    o.Policies.Sunset(1.0)
        .Effective(2027, 7, 31)
        .Link("https://developer.example.com/migrate/v1-to-v3");
});
```

4. **Enforce the shutdown in stages.**
   - Stop new partners using v1: remove it from the API Management product that new partners subscribe to.
   - Stop adding features to v1. New features ship only in v3, which gives partners a reason to move.
   - Run announced brownouts (short planned outages). Return the final shutdown response (410 Gone, with a link to the guide) for an hour, then a day, then a week. This finds integrations that nobody owns while there is still time to fix them.
   - On the shutdown date, remove v1 and keep a simple 410 response for a few months.
   - Give exceptions per partner, by client ID, with an end date. Never move the date for everyone.
5. **Use the gateway.** API Management version sets choose versions by path, header or query string. Learn uses versions for breaking changes and revisions for non-breaking ones ([Q200](#sa-m04/h-q200-revision-made-current-breaks-older-mobile-clients)). A `set-header` policy can add `Deprecation` and `Sunset` where an old backend cannot.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One core plus adapters | Fixes ship once, and old versions become cheap | A mapping layer to test, and some v1 meanings may not map cleanly |
| Add-only rules first | Far fewer versions | Partners must be tolerant readers. Strict readers break on a new field |
| Brownouts | Find integrations with no owner, safely | Planned errors that partners see. Needs senior management support |
| Exceptions per partner | Keeps key customers working | They must expire, or v1 never ends |

#### Follow-up question and quick answer

> **Follow-up:** A top-five partner says its in-cab devices have v1 fixed in their code. They cannot be updated before the shutdown date. What do you do now?
>
> **Quick answer:** Keep the v1 adapter only for that partner's client ID, under a paid extended support agreement with an end date. Because v1 is now a thin adapter over the current core, the cost stays small. Everyone else still loses v1 on the published date.

> 🔗 **Go deeper:** [API versioning in ASP.NET Core](#services-gateways/h-api-versioning-in-asp-net-core) · [Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones)

### Q482. Price evictions reach only one instance

> **Scenario.** An online grocer adds ASP.NET Core output caching to its price API on 12 instances. After a price change, evict-by-tag clears only the instance that got the call. Shoppers see old and new prices for 10 minutes. Why, and how do you design the cache store and clearing?

> **The idea:** By default, each instance has its own output cache. Clearing one doesn't clear the others, so share the store.

#### Architectural answer

**1. Root cause / core challenge**

The cache was never shared. Learn says that by default `IOutputCacheStore` uses `MemoryCache`: "each server has a separate cache that is lost whenever the server process restarts". `EvictByTagAsync` (remove entries with a label) acts only on the store where you call it.

The clear request reached one instance, so only one instance cleared. The other 11 kept the old price until their 10-minute expiry.

The load balancer then made it look worse than simple old data. The same shopper's requests go to different instances. So the price switches between old and new on each refresh. Shoppers think this is a wrong price, not a slow cache.

```mermaid
sequenceDiagram
    participant PS as Price service
    participant I3 as Instance 3
    participant LB as Load balancer
    participant I7 as Instance 7
    PS->>I3: POST purge, tag prices
    I3->>I3: EvictByTagAsync on its own MemoryCache
    LB->>I3: Shopper request 1
    I3-->>LB: New price, cache miss then refill
    LB->>I7: Shopper request 2
    I7-->>LB: Old price, still cached for up to 10 minutes
```

How to prove it:

- Add an instance ID to a response header (on App Service, `WEBSITE_INSTANCE_ID`).
- Change the price of a test SKU (product). Request it 100 times and count the prices for each instance.
- The clear endpoint's logs show one call, on one instance.

**2. Production architectural fix**

1. **Reduce the harm.** Cut the price cache expiry to the oldest price the business can accept (illustrative: 30 to 60 seconds). Output caching defaults to 60 seconds when no expiry is set. So 10 minutes was a deliberate choice that nobody linked to pricing.
2. **Share the store.** Install `Microsoft.AspNetCore.OutputCaching.StackExchangeRedis` (added in .NET 8). Call `AddStackExchangeRedisOutputCache`, not `AddStackExchangeRedisCache`. Tags are kept in Redis (a shared in-memory store). So one `EvictByTagAsync` call from any instance clears the entry for all 12. Learn advises against building the store on `IDistributedCache`, because it lacks the atomic (all-in-one-step) features that tags need. Point it at Azure Managed Redis.

```csharp
builder.Services.AddStackExchangeRedisOutputCache(o =>
{
    o.Configuration = builder.Configuration.GetConnectionString("OutputCacheRedis");
    o.InstanceName = "price-api";
});
builder.Services.AddOutputCache(o =>
    o.AddPolicy("prices", p => p.Expire(TimeSpan.FromSeconds(60)).Tag("prices")));

app.MapGet("/prices/{sku}", GetPrice).CacheOutput("prices");

// In the PriceChanged handler, on any one instance:
await outputCacheStore.EvictByTagAsync("prices", ct);
```

3. **Clear the cache from the change event, not from an HTTP call.**
   - The price service writes the change and an outbox row in one transaction.
   - It publishes `PriceChanged` to a Service Bus topic, and a subscriber clears the cache.
   - Tag by category route group, so one change does not empty the whole catalogue. Tags per SKU need a custom `IOutputCachePolicy` that adds tags to the context (shape only — check the current docs).
4. **Close the timing gap.** The API may read prices from a replica that is behind. Then a request just after the clear can cache the old price again. Read prices from the primary. Or clear a second time after the replica delay. Or send a price list version in the response.
5. **Keep the cache away from money.** Basket and checkout always get the price again from the price service. Send the price version with each cached price. Then the basket can flag a difference instead of charging it.
6. **Safety rules.** A test probe changes a test SKU every few minutes and keeps asking until every response agrees. Alert when that takes longer than the allowed delay. Test what happens when Redis cannot be reached before you depend on it.

If you must stay in memory, send clear messages to every instance with Redis pub/sub (publish and subscribe). A message is delivered at most once, so keep a short TTL as a safety net.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Redis output cache store | One clear applies everywhere, and the cache survives restarts | A network step on each hit, and Redis must be sized and monitored |
| Short TTL only | No new infrastructure | Database load rises, and old data is shorter but never gone |
| Pub/sub messages to in-memory caches | Fastest hits | A lost message means old data with no sign, and every new instance starts empty |
| Price version in responses | Checkout can never charge an old price | Clients must change their contract |

#### Follow-up question and quick answer

> **Follow-up:** The store is now in Redis. Why not cache prices for an hour and rely on clearing?
>
> **Quick answer:** Because a clear is one message, and messages get lost or arrive before the replica catches up. A long TTL turns every missed clear into an hour of wrong prices. Keep the TTL as the limit on how wrong you can be, and use clearing so it rarely matters.

> 🔗 **Go deeper:** [ASP.NET Core output caching](#sd-caching/h-asp-net-core-output-caching) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database)

### Q483. Random query parameters bust the output cache

> **Scenario.** A news site's output cache keeps a separate entry for every query string value. During a big story, bots add random values, the hit rate falls from 95% to 10% and every request reaches the content database. How do you design cache keys and rules that resist this traffic?

> **The idea:** If any query value becomes part of the cache key, the caller controls the cache. Vary only by values you use.

#### Architectural answer

**1. Root cause / core challenge**

The client controlled the cache key (the name used to find a cached entry). Learn says the default output cache key includes "every part of the URL", including the query string. The team also varied by `*` (everything).

So `?x=a1` and `?x=a2` are different entries. Every random parameter is a sure miss that reaches the database.

Two further effects made it worse:

- **The store fills with junk.** `SizeLimit` defaults to 100 MB. Learn says that once the limit is reached, no new responses are cached until older entries are removed. Entries made once by bots push out the article that everyone is really reading.
- **Resource locking cannot help.** Output caching locks by default, so many misses for the *same* key wait for one fill. Here every key is different, so every request fills its own entry.

The edge (CDN locations near users) probably did the same. A Front Door route set to **Use Query String** treats each different URL as a separate item. Every PoP (edge location) keeps its own cache.

How to prove it:

- Count the different query parameter names per path in `FrontDoorAccessLog` or Application Insights `requests`. Real traffic uses two or three names. The attack uses thousands.
- On the timeline of the story, chart different cache keys against requests per minute, and database calls per page view.

**2. Production architectural fix**

1. **Contain it at the edge.**
   - On article routes, switch Front Door to **Include Specified Query Strings**, with an allow-list such as `page,edition`. Then the noise becomes one key before it leaves the PoP ([Q153](#sa-m04/h-q153-utm-tags-and-a-consent-cookie-collapse-the-hit-ratio) covers the edge detail).
   - Add a WAF rate limit rule for the abusive clients.
2. **Make one standard form before the cache.** Add middleware before `UseOutputCache` that rebuilds the query string. It keeps only allowed keys, sorts them, puts values in one form (`page=0001` becomes `page=1`) and drops anything out of range. The cache never sees the noise.

```csharp
// Shape only — check the current docs
string[] allowed = ["edition", "page"];
app.Use(async (ctx, next) =>
{
    var q = ctx.Request.Query;
    var kept = allowed
        .Where(q.ContainsKey)
        .Select(k => KeyValuePair.Create(k, Normalise(k, q[k].ToString())))
        .Where(kv => kv.Value is not null);           // invalid value: drop it
    ctx.Request.QueryString = QueryString.Create(kept);
    await next();
});
app.UseOutputCache();
```

3. **Make the cache policy agree.** Use `SetVaryByQuery("page", "edition")`, never `*`. Then even a path that misses the rebuild cannot split the cache. Analytics loses nothing, because UTM (campaign tracking) values are read in the browser.
4. **Cache data by ID, not only by URL.** Under the output cache, cache the article object by article ID with `HybridCache`. It protects against stampedes (many requests rebuilding the same item at once). Then a request that misses the page cache for any reason costs a memory lookup, not a query.
5. **Limit the database path.** Put a concurrency limiter (a bulkhead: a cap that protects one part) on the content database call. Then a future attack of a type you did not expect slows responses but does not break the database.
6. **Safety rules.**
   - Alert on hit rate and on different keys per path.
   - Load-test with random parameters before big news days.
   - Add a contract test that fails when an endpoint reads a query parameter that is not on the allow-list. Otherwise a real content parameter is silently ignored and readers get the wrong page.

**3. Key trade-offs**

- **Allow-listed keys** stop every new trick. But they need care: someone must add each new parameter that changes content, or it is ignored.
- **Rewriting or redirecting.** Rewriting the query is invisible and cheap. A 301 (permanent redirect) to the standard URL is better for search engines. But it costs an extra round trip for people who arrive from campaign links.
- **The data cache under the page cache** uses more memory per instance and needs its own clearing. It is worth it for busy content that is mostly read.
- **Edge settings** fix the most traffic with the least code. But they do not protect paths that reach the origin (your server) without going through Front Door. Lock the origin to your Front Door profile.

#### Follow-up question and quick answer

> **Follow-up:** The bots change to random article slugs (URL names) instead. What do you do now?
>
> **Quick answer:** Unknown slugs return 404, and output caching stores only 200 responses by default. So every one reaches the database. Answer them from an in-memory list or Bloom filter of valid slugs. (A Bloom filter is a small structure that says "definitely not here".) Also cache "not found" briefly, and rate-limit the clients at the WAF. This is called cache penetration defence.

> 🔗 **Go deeper:** [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q484. Spoofed tenant header drains a rival quota

> **Scenario.** A B2B energy data API splits ASP.NET Core rate limits by an `X-Tenant-Id` header, and the limiter runs before sign-in checks. A competitor sends a rival's ID and uses up the rival's quota. What went wrong? How do you choose and order the keys for limits?

> **The idea:** A rate limit key must be something you've verified. A header the caller types can be anyone's.

#### Architectural answer

**1. Root cause / core challenge**

The limit was split by a value that nobody checked. The partition key (which bucket a request counts against) came from a header. Any caller can type any header, and the limiter ran before anything checked who the caller was.

So the competitor's requests used up the victim's permits, even with a junk or missing token. Authentication rejected them with 401 *after* the permit was already used. The victim's real calls were then rejected.

This is a targeted denial of service (blocking someone's access), built from the API's own fairness control.

Two related faults:

- **Order.** `HttpContext.User` is filled only after `UseAuthentication` has run. A limiter placed earlier *cannot* split by identity. That is probably why someone used a header.
- **Keys with no limit.** Each different key creates and stores its own limiter. Learn warns that splitting by unlimited input from users can use up memory. So random tenant IDs are also a memory attack.

How to prove it:

- Join the victim's rejected requests with sign-in results. You will see many requests with the victim's header whose tokens failed checks or belonged to another client.
- The `aspnetcore.rate_limiting.requests` metric separates accepted and rejected requests by policy.

**2. Production architectural fix**

1. **Contain it.** At the gateway, block traffic from the attacking client and remove `X-Tenant-Id` from incoming requests. Tell the affected tenant what happened.
2. **Split only by checked identity.** Take the tenant from the validated (checked) token. Map the client application's ID (`azp` in v2.0 Entra tokens) to a tenant in your own list. Never take the tenant from a header, even after sign-in, unless you compare it with the token's claims.
3. **Put the pipeline in the right order.** Run `UseAuthentication`, then `UseAuthorization`, then `UseRateLimiter` (after `UseRouting` when you use endpoint policies, as Learn requires). Then requests without valid sign-in fail at authorisation and never touch a tenant's bucket.

```csharp
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests; // default is 503
    o.AddPolicy("per-tenant", ctx =>
    {
        var tenant = TenantRegistry.FromClientId(ctx.User.FindFirst("azp")?.Value);
        return tenant is null
            ? RateLimitPartition.GetFixedWindowLimiter("unknown",
                _ => new() { PermitLimit = 20, Window = TimeSpan.FromSeconds(1) })
            : RateLimitPartition.GetTokenBucketLimiter(tenant, _ => new()
                { TokenLimit = 200, TokensPerPeriod = 100,
                  ReplenishmentPeriod = TimeSpan.FromSeconds(1), QueueLimit = 0 });
    });
});
app.UseRouting();
app.UseAuthentication();
app.UseAuthorization();
app.UseRateLimiter();
app.MapGroup("/v1").RequireAuthorization().RequireRateLimiting("per-tenant");
```

   The limits are illustrative, and `TenantRegistry` is your own code.

4. **Protect sign-in itself, at the edge.** Checking tokens costs CPU, so floods of bad tokens need a limit before sign-in. Put a rate limit per client IP in the Front Door WAF. In API Management, run `validate-jwt`, then `rate-limit-by-key` with the counter key taken from the *checked* claim. Learn notes that API Management counts are kept per gateway, not added up across regions ([Q196](#sa-m04/h-q196-three-regional-gateways-triple-a-partner-s-limit)). IP keys are weak behind carrier-grade NAT (many users sharing one IP, [Q197](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)). If the app splits by IP itself, set forwarded headers to trust only your own proxy.
5. **Keep protection separate from billing.** The middleware keeps counts in memory on each instance. So the real limit is the set limit times the number of instances. Use it to protect the service. Enforce tenant quotas from contracts at the gateway or in a shared store.
6. **Safety rule.** Add a CI test that sends a fake header with an invalid token. It checks that the named tenant's remaining permits do not change.

```mermaid
flowchart LR
    C["Partner client"] --> FD["Azure Front Door<br/>WAF per-IP rate limit"]
    FD --> APIM["API Management<br/>validate-jwt, then rate-limit-by-key<br/>on the verified client ID"]
    subgraph app["ASP.NET Core pipeline"]
        AU["UseAuthentication"] --> AZ["UseAuthorization"]
        AZ --> RL["UseRateLimiter<br/>partition = tenant from claims"]
        RL --> EP["Endpoint"]
    end
    APIM --> AU
```

**3. Key trade-offs**

- **Limiting after sign-in** means anonymous floods still cost token checking. That is why the cheap limit per IP sits at the edge.
- **Keys from claims are limited** by your number of registered clients. One "unknown" bucket for everything else keeps the number of buckets fixed.
- **Gateway quotas are closer to accurate** across instances, but they add a network step and count each region separately. The limiter inside the app is fast but approximate.
- **Keys per IP** punish many users who share one outgoing address. Use them only as a rough flood guard.

#### Follow-up question and quick answer

> **Follow-up:** One tenant has a good reason to run 40 integrations, each with its own client ID. Do you split the limit by tenant or by client?
>
> **Quick answer:** Use both, one after the other. Give each client ID a small bucket, so one runaway integration cannot starve the others, and give the tenant a total bucket that matches the contract. `PartitionedRateLimiter.CreateChained` runs global limiters in order, and `RateLimiter.CreateChained` does the same inside a named policy.

> 🔗 **Go deeper:** [Rate limiting, resource consumption and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows) · [Rate limiting inside a service](#services-gateways/h-rate-limiting-inside-a-service)

### Q485. Deep limiter queue does abandoned upload work

> **Scenario.** A media upload API uses a concurrency limiter with a queue of 5,000. During a spike, requests wait 90 s in the queue, while clients give up at 30 s and retry. So the server keeps doing work nobody wants. How do you size limits and queues, and when should the API refuse early?

> **The idea:** A long queue holds requests that the client has given up on. Size queues by waiting time, and refuse early.

#### Architectural answer

**1. Root cause / core challenge**

The queue size was set in number of requests, but it should have been set in seconds. Little's law says the wait in a queue is about queue length ÷ throughput (requests finished per second).

Illustrative numbers:

- 200 permits (requests allowed at once), with uploads averaging 3.6 s.
- That is about 55 finished per second.
- So a full queue of 5,000 waits about 90 s.

The client gives up at 30 s. So any request deeper than about 30 × 55 ≈ 1,650 places was lost before it started. The other 3,350 places held work that nobody would collect. Every timeout became a retry. Retries raised the arrival rate and filled the queue again. The overload kept itself going.

Abandoned work happens in two ways:

- **In the queue.** The middleware passes `HttpContext.RequestAborted` (the "client gave up" signal) into the queue wait. When it fires, the request leaves without calling `OnRejected`. But the app learns of an abort only if the disconnect reaches it. Behind Application Gateway, Front Door or an ingress, the connection from proxy to app can stay open until the *proxy's* timeout.
- **After leaving the queue.** A handler may not pass that signal into the Blob upload or the database call. Then it finishes work for a client that left long ago.

Two more defaults hurt:

- `ConcurrencyLimiterOptions` has no time limit for waiting in the queue. A request leaves only when it gets a permit or is cancelled.
- `RejectionStatusCode` defaults to 503 with no `Retry-After`, so clients retry at once.

How to prove it:

- `aspnetcore.rate_limiting.request.time_in_queue` is well above 30 s, and `aspnetcore.rate_limiting.queued_requests` is near 5,000.
- At the end of the handler, log `RequestAborted.IsCancellationRequested` to count uploads that finished after the client left.
- Count duplicate upload hashes (file fingerprints) per client in the spike period.

**2. Production architectural fix**

1. **Set the queue size from the deadline.** Choose a queue wait limit well inside the client timeout (illustrative: 10 s). The queue limit is that time × measured throughput: 10 × 55 ≈ 550. Find the permit limit by load testing. It is the number at once where throughput stops rising and delay starts to climb.
2. **Reject early and clearly.** When the queue is full, return 503 (or 429 if the limit is per client) with a `Retry-After` that has some random spread. The concurrency limiter cannot estimate one, so set it yourself.
3. **Serve fresh requests first during overload.** `QueueProcessingOrder.NewestFirst` serves the requests whose clients are most likely still waiting. The oldest clients are probably gone anyway.

```csharp
builder.Services.AddRateLimiter(o =>
{
    o.AddConcurrencyLimiter("uploads", l =>
    {
        l.PermitLimit = 200;   // illustrative: from load test
        l.QueueLimit = 550;    // about 10 s of drain at about 55 per second
        l.QueueProcessingOrder = QueueProcessingOrder.NewestFirst;
    });
    o.OnRejected = (ctx, ct) =>
    {
        ctx.HttpContext.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        ctx.HttpContext.Response.Headers.RetryAfter = Random.Shared.Next(5, 20).ToString();
        return ValueTask.CompletedTask;
    };
});
```

4. **Drop work that is already too late.** Record the arrival time in middleware before the limiter. When a request leaves the queue after its time limit, return 503 without touching storage. Pass `RequestAborted` into every call the handler makes.
5. **Fix the clients.** Use exponential back-off with jitter (longer, random waits between retries). Obey `Retry-After` and limit retries with a retry budget (a cap on total retries). Send an idempotency key, so a retried upload does not create a duplicate ([Q239](#sa-m05/h-q239-retry-amplification-across-five-layers)).
6. **Keep the file data away from the API.** Use the Valet Key pattern (give the client a limited pass to storage). The API checks the request and returns a short-lived, create-only user delegation SAS (a signed link) for one blob. The client uploads straight to Blob Storage. A `BlobCreated` event then queues the processing for workers that scale on queue length. The API's scarce resource becomes cheap link creation, not minutes of open connections. A SAS cannot limit upload size, so check size and content after upload ([Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads) covers the buffering cost that this removes).
7. **Autoscale on queue time, not CPU.** Upload handling mostly waits on I/O, so CPU stays low while the queue grows.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Short queue, early 503 | No abandoned work, and fast feedback | More rejections that users can see in a spike, so clients must retry well |
| NewestFirst | Serves clients who are still waiting during overload | Unfair to older requests in a short burst |
| Direct to Blob with SAS | API capacity no longer depends on file bytes | Client changes, CORS (browser cross-site rules), checks after upload and managing SAS links |
| Deadline check from arrival time | Removes dead work cheaply | Needs an agreed timeout that clients respect |

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the client timeout to 120 s, so no work is abandoned?
>
> **Quick answer:** That hides the overload instead of shedding it. The wait still grows with the backlog, open connections and memory grow with it, and users wait two minutes for a failure. Keep the wait short enough to be useful, and say no quickly.

> 🔗 **Go deeper:** [Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)

## gRPC vs REST and serialisation (Q486–Q493)

**gRPC** and **REST** are two ways for services to talk. **Serialisation** turns objects into data that can be sent.

### Q486. Where gRPC pays across 40 JSON services

> **Scenario.** An online travel agency's 40 internal .NET services exchange JSON over REST. Converting data takes 30% of CPU at 25,000 RPS. The team proposes gRPC everywhere. Where does gRPC win? What does it cost in tools, debugging, load balancing and browser access, and how do you move?

> **The idea:** gRPC can cut the cost of converting data, but only that part. Find how large it really is first.

#### Architectural answer

**1. Root cause / core challenge**

"Serialisation is 30% of CPU" is a symptom, not a diagnosis. First find the limit of the gain:

- Suppose serialisation cost fell to zero.
- Then each core could do at most 1 / 0.7 ≈ 1.43 times the work.

Protobuf (a compact binary data format) is cheaper than JSON, but not free. So the real gain from changing format is less than 30%. Before you rewrite 40 contracts, find out where that 30% goes:

- **JSON costs you can avoid.** Look for reflection-based System.Text.Json with no source generation (code made at build time). Look for options objects created on each call (see [Q490](#sa-m10/h-q490-serialiser-options-rebuilt-on-every-request)), and data turned into a string and then copied. Also look for old Newtonsoft code, and DTOs that carry five times more fields than the caller reads.
- **Uneven traffic.** Usually a few very busy service links carry most of the 25,000 RPS. "Everywhere" spends effort on 35 services that do not matter.

To prove it, take a `dotnet-trace` CPU profile on the three busiest services. Group the call stacks by `System.Text.Json`, `Newtonsoft.Json` and your own mapping code. Then use your tracing data to rank the service-to-service links by RPS × data size.

**2. Production architectural fix**

1. **Take the cheap JSON gains first.** Add source-generated `JsonSerializerContext` types and reuse one options object. Write straight to the response body and make the DTOs smaller. Measure again. This often closes much of the gap with no change of protocol (illustrative: confirm with your own profile).
2. **Move only the busy internal links to gRPC.** Learn lists these strengths of gRPC:
   - a required `.proto` contract (the file that defines the messages);
   - small binary Protobuf data;
   - HTTP/2 multiplexing (many calls on one connection);
   - deadlines that pass along to the next service;
   - client, server and two-way streaming.

   These pay off on busy, delay-sensitive service-to-service calls, not on an admin endpoint used once a month.
3. **Serve both protocols from one code base.** gRPC JSON transcoding (converting between the two) uses `Microsoft.AspNetCore.Grpc.JsonTranscoding` and `AddGrpc().AddJsonTranscoding()`. It offers marked gRPC methods as REST and JSON too. So old callers keep working while busy callers switch. Transcoding supports server streaming only, not client or two-way streaming.
4. **Prepare the platform before the first switch.**
   - *Load balancing:* L4 balancers (they balance connections) keep HTTP/2 connections on one server. So you first need client-side or L7 (request-level) balancing ([Q487](#sa-m10/h-q487-sixteen-grpc-pods-and-three-doing-the-work)).
   - *Gateways:* API Management supports gRPC in the self-hosted gateway. It also supports it in preview in the managed gateway of classic tier instances created from January 2026. The v2 tiers do not support it, and the portal test console cannot call gRPC. Classic Application Gateway uses HTTP/1.1 to its backends, so it cannot sit in front of gRPC. Application Gateway for Containers passes gRPC only through a Gateway API `GRPCRoute`. Check the current docs, because this is changing.
   - *Browsers:* use gRPC-Web, or transcoding when the browser should see plain REST.
5. **Make it easy to debug.** Map the reflection service (it lists the API) with `AddGrpcReflection` and `MapGrpcReflectionService`. Do this in development only, or behind authorisation, because it lists every API. Use `grpcurl` and `grpcui` to make calls. Log status codes and deadlines with an interceptor.
6. **Safety rules.** Keep `.proto` files in a shared repository. Add a CI check so a field number is never reused or changed. Track CPU per request and p99 for each link, before and after each switch.

```protobuf
import "google/api/annotations.proto";
service Fares {
  rpc GetFare (FareRequest) returns (FareReply) {
    option (google.api.http) = { get: "/v1/fares/{route_id}" };
  }
}
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Tune JSON first | Days of work, no contract change | The busiest links may still use more CPU than needed |
| gRPC on busy links | Smaller data, typed clients, streaming | Rules for `.proto` files, L7 or client-side balancing, binary data you cannot read on the network |
| gRPC everywhere | One calling style | Gateway gaps, browser workarounds, 40 migrations for a gain mostly from 5 |
| Transcoding bridge | Callers move one at a time | JSON paths still pay JSON costs, and only server streaming works |

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn on HTTP/2 for the current REST calls and skip gRPC?
>
> **Quick answer:** HTTP/2 cuts connection and header cost, but it does not change serialisation CPU, which is the stated problem. It also brings the same L4 load balancing problem as gRPC. If the profile shows many connections opening and closing, do it together with JSON tuning, but still measure.

> 🔗 **Go deeper:** [Q12. REST vs gRPC](#services-interview-junior/h-q12-rest-vs-grpc-when-would-you-choose-each) · [HTTP/1.1, HTTP/2 and HTTP/3](#sd-networking/h-http-1-1-http-2-and-http-3) · [Serialisation formats](#messaging-schemas/h-serialisation-formats)

### Q487. Sixteen gRPC pods and three doing the work

> **Scenario.** A taxi price service moves to gRPC on AKS. After growing from 4 to 16 pods, three pods run at 90% CPU, the rest sit idle and new pods get no traffic. What in HTTP/2 makes the Kubernetes Service balance badly here? Which balancing design do you choose?

> **The idea:** gRPC sends many calls over one connection. A balancer that chooses only when connecting sends them all to one pod.

#### Architectural answer

**1. Root cause / core challenge**

A ClusterIP Service is an L4 balancer. kube-proxy chooses a pod only once, when a TCP connection opens. Learn's gRPC guide explains the clash. HTTP/2 sends many calls over one connection, so every call on that connection goes to one pod.

Clients are told to reuse their gRPC channel (connection), and they do. So a few long-lived connections were opened when there were 4 pods, and never opened again.

That explains each symptom:

- **Three busy pods.** These are the pods that the callers' few connections reached.
- **Twelve new pods that sit idle.** Nobody opens a new connection, so nothing ever reaches them.
- **An autoscaler that is misled.** The HPA (Horizontal Pod Autoscaler) averages CPU across pods. For example (illustrative): (3 × 90% + 13 × 5%) / 16 ≈ 21%. The group looks idle while three pods are full. A scale-in could even remove capacity.

To prove it, chart `kestrel.active_connections` and request counts for each pod. Three pods hold all the connections and the rest hold none. A rolling restart of the callers spreads the load for a while, which confirms the cause.

**2. Production architectural fix**

1. **Reduce the harm.** Restart the caller Deployment, so its connections open again across 16 pods. Change the HPA to use a per-pod metric (requests per second or delay), so it stops seeing the average as idle.
2. **Lasting fix A, client-side balancing.** This suits a few .NET callers that you control.
   - Add a headless Service (`clusterIP: None`), so DNS returns the pod IP addresses.
   - Point the client at `dns:///` and set round robin (take each address in turn). With no service config, the channel defaults to **pick first**, which sticks to one pod again.
   - The DNS resolver refreshes only when a connection drops, unless you set `refreshInterval`. So set it, or new pods stay unseen.
   - You must set credentials clearly, because the URI scheme now names the resolver.
   - This needs `Grpc.Net.Client` 2.45 or later.
3. **Lasting fix B, an L7 proxy.** This suits many callers, or callers in different languages. Learn names Envoy, Linkerd and YARP. A service mesh (a network layer of proxies) such as Linkerd or the Istio add-on balances each call, not each connection. It costs an extra step and memory for the sidecar (helper container, [Q90](#sa-m02/h-q90-sidecar-mesh-tax-on-a-nine-hop-chain)).
4. **Streams are different.** Once a streaming call starts, all its messages go to one pod. So long-lived streams need the app to reconnect and spread them, whatever balancer you choose.
5. **Safety rules.** Alert when the share of requests per pod becomes more uneven than an agreed ratio. Add a load test that adds pods during the run. It checks that new pods get traffic within one refresh interval.

```csharp
// Names checked against the Learn client-side load balancing page.
builder.Services.AddSingleton<ResolverFactory>(
    _ => new DnsResolverFactory(refreshInterval: TimeSpan.FromSeconds(30)));
builder.Services.AddGrpcClient<Pricing.PricingClient>(o =>
        o.Address = new Uri("dns:///pricing-headless.pricing.svc.cluster.local:5001"))
    .ConfigureChannel(o =>
    {
        o.Credentials = ChannelCredentials.SecureSsl;
        o.ServiceConfig = new ServiceConfig { LoadBalancingConfigs = { new RoundRobinConfig() } };
    });
```

```mermaid
flowchart LR
  subgraph l4["ClusterIP Service: per connection"]
    c1["Caller channel"] --> s1["kube-proxy picks once"]
    s1 --> p1["Pod 1 hot"]
    s1 -.-> p9["Pods 4 to 16 idle"]
  end
  subgraph l7["Client-side round robin"]
    c2["Caller channel"] --> r["DNS resolver<br/>headless Service"]
    r --> q1["Pod 1"]
    r --> q2["Pod 2"]
    r --> q3["Pod 16"]
  end
```

**3. Key trade-offs**

| Design | Gain | Cost |
| --- | --- | --- |
| Client-side round robin | No extra step, lowest delay | Every client must be set up. DNS refresh delay. Experimental extension APIs if you customise |
| Service mesh or Envoy | Balancing per call for all languages, plus mTLS (both sides prove identity) and retries | Delay from the proxy, sidecar memory, another system to manage |
| Restarting now and then | No design work | Load becomes uneven again at the next scale-out |

Choose client-side balancing when there are a few .NET callers. Choose a mesh when you already have one, or callers use different languages.

#### Follow-up question and quick answer

> **Follow-up:** You set `refreshInterval` to 30 s. What happens to calls during a rolling deploy?
>
> **Quick answer:** When a pod stops, its connection drops, which starts a new DNS lookup at once, and round robin stops picking that address. Combine graceful shutdown (stop taking new calls, finish the running ones) with a client retry policy for `Unavailable` on idempotent methods, so users see no gap.

> 🔗 **Go deeper:** [Q4. L4 vs L7 load balancing](#sd-interview-tier1/h-q4-what-s-the-difference-between-l4-and-l7-load-balancing) · [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) · [The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula)

### Q488. Slow consumers bloat a gRPC price stream

> **Scenario.** A market price service streams over gRPC to 2,000 trading clients. A few slow clients on poor links make server memory grow 4 GB an hour, until pods restart and everyone disconnects. How do you apply flow control and backpressure (slow the sender)? When do you drop or merge updates?

> **The idea:** If the sender keeps queueing for a slow client, memory grows. Wait for the send, or drop and merge old updates.

#### Architectural answer

**1. Root cause / core challenge**

HTTP/2 flow control already slows the sender on the network. Then the service loses that benefit in memory.

- **The network pushes back.** Kestrel holds a response in memory only up to `MaxResponseBufferSize`, 64 KB by default. Above that, write calls "return tasks that don't complete" until the buffer empties. For a client on a poor link, `responseStream.WriteAsync` simply takes longer.
- **The service ignores it.** `IServerStreamWriter<T>` allows one write at a time, so each stream has a queue per client in front of it. The fan-out loop (send to all) adds every price tick (price change) to every client's queue, with no limit. A fast client's queue stays almost empty. A slow client's queue grows at the rate ticks arrive minus the rate they leave, with no limit.
- **The maths (illustrative).**
  - 4 GB an hour is about 1.1 MB a second.
  - At about 200 bytes a tick, that is roughly 5,600 unsent ticks a second.
  - Ten clients, each falling 560 ticks a second behind, would produce that.
- **The damage.** One out-of-memory (OOM) kill disconnects all 2,000 clients because of ten.

To prove it, take a `dotnet-gcdump` memory snapshot. Waiting tick objects fill most of the memory. Then chart the queue length per client. Ten clients hold almost all of it.

**2. Production architectural fix**

1. **Limit every client buffer now.** When a client's buffer is full, end only that call with a clear status. The client reconnects and gets a new full picture (snapshot). The other 1,990 notice nothing. The reason is the same as in [Q441](#sa-m09/h-q441-unbounded-channel-loses-acknowledged-meter-readings): "unbounded" really means "limited by the out-of-memory killer".
2. **Conflate (merge) prices, because a price is a current state, not an event.** For each client, keep only the latest tick for each instrument (traded item), plus a "something changed" signal. The writer sends the newest value when the client can take it. The number of instruments they follow then limits memory per client. How far behind they are does not. A slow client sees fewer, newer updates.
3. **Do not merge events.** Trades done, order confirmations and trade reports must never be dropped. Put those on a separate stream with a limited queue. When it overflows, disconnect. The client resumes from a sequence number for that stream.
4. **Take care with `DropOldest`.** A limited `Channel` in `DropOldest` mode is simpler but wrong for prices. It can remove the only update for a quiet instrument while keeping ten old updates for a busy one.
5. **Detect slow clients on purpose.** For each client, track the age of the oldest unsent update. If it stays above an agreed limit (illustrative: 5 s for 30 s), end the call. Set HTTP/2 keep-alive pings (`KeepAlivePingDelay`, `KeepAlivePingTimeout`), so dead links close instead of holding buffers. Obey `ServerCallContext.CancellationToken`.
6. **Safety rules.** Record the merge rate, and disconnects by reason, for each client. Limit the streams per pod, and spread them with client-side balancing ([Q487](#sa-m10/h-q487-sixteen-grpc-pods-and-three-doing-the-work)).

```csharp
// Shape only: one per client stream; the fan-out calls Offer and never blocks.
sealed class ConflatingFeed
{
    private readonly object _gate = new();
    private Dictionary<string, PriceTick> _pending = new();
    private readonly Channel<bool> _signal = Channel.CreateBounded<bool>(
        new BoundedChannelOptions(1) { FullMode = BoundedChannelFullMode.DropWrite });

    public void Offer(PriceTick t)
    {
        lock (_gate) _pending[t.Symbol] = t;    // latest price per instrument wins
        _signal.Writer.TryWrite(true);
    }

    public async Task PumpAsync(IServerStreamWriter<PriceTick> stream, CancellationToken ct)
    {
        await foreach (var _ in _signal.Reader.ReadAllAsync(ct))
        {
            Dictionary<string, PriceTick> batch;
            lock (_gate) { batch = _pending; _pending = new(); }
            foreach (var tick in batch.Values)
                await stream.WriteAsync(tick);  // a slow client only slows itself
        }
    }
}
```

```mermaid
flowchart LR
  feed["Exchange feed"] --> fan["Fan-out loop<br/>never awaits a client"]
  fan --> fastq["Fast client<br/>latest per instrument"]
  fan --> slowq["Slow client<br/>latest per instrument"]
  fastq --> w1["WriteAsync"]
  slowq --> w2["WriteAsync waits on<br/>HTTP/2 flow control"]
  w2 --> chk{"Oldest unsent<br/>too old?"}
  chk -->|"yes"| cut["End this call only"]
```

**3. Key trade-offs**

| Policy | Gain | Cost |
| --- | --- | --- |
| Merging | Memory limited by the number of instruments, and newest data | Clients miss the ticks in between, so they must not calculate from every tick |
| Disconnect slow clients | Protects the pod and everyone else | Many reconnects at once if the limit is too strict. Clients need random back-off delays |
| Limited, never-drop queue for events | No silent loss | Slow clients are cut off and must resume from a sequence number |

#### Follow-up question and quick answer

> **Follow-up:** A regulator says clients must see every price, for audit. Does merging prices still work?
>
> **Quick answer:** Not on that stream. Separate the two needs: merged live prices for trading screens, and a durable, numbered log, such as Event Hubs, that audit clients replay at their own speed. The live service never stores history for a slow reader.

> 🔗 **Go deeper:** [Backpressure](#sd-resilience/h-backpressure) · [Backpressure: how the system says "slow down"](#messaging-operations/h-backpressure-how-the-system-says-slow-down) · [Q442. Full mode for billable usage events](#sa-m09/h-q442-full-mode-for-billable-usage-events)

### Q489. Silent nulls after the System.Text.Json switch

> **Scenario.** A payments team moves a 200-endpoint API from Newtonsoft.Json to System.Text.Json for 40% more speed. Then 3% of partner requests arrive with fields silently empty, and local date formats are rejected with 400 errors. Which behaviour differences caused this, and how do you move safely?

> **The idea:** Two JSON libraries have different defaults. One guesses kindly; the other is strict and may leave fields empty.

#### Architectural answer

**1. Root cause / core challenge**

Learn sums up the design difference. System.Text.Json is "strict by default" and avoids guessing, while Newtonsoft is flexible. First, rule out two differences.

ASP.NET Core's web defaults already match names without caring about capital letters, use camel case, and accept numbers in quotes. So letter case and quoted numbers are probably not the cause for request bodies. They matter only where code calls `JsonSerializer` directly with default options.

What does cause problems:

- **Silent nulls: renames that no longer work.**
  - Newtonsoft's `[JsonProperty("partner_ref")]` and `[DataMember(Name = ...)]` are ignored. System.Text.Json reads `[JsonPropertyName]`. It does not support `System.Runtime.Serialization` attributes without a custom resolver.
  - A copied snake case (words_with_underscores) rule can differ from Newtonsoft for short forms and digits. Learn's example is "SHA512Managed". It becomes "sh_a512_managed" in Newtonsoft and "sha512_managed" in System.Text.Json.
  - Public fields are not filled unless `IncludeFields` or `[JsonInclude]` is set. Private setters need `[JsonInclude]`.
  - By default System.Text.Json **ignores unknown JSON properties**. So a name that no longer matches leaves the property empty with no error.
- **The 3%.** These are partners who send the old names that those attributes used to map.
- **The 400 errors are dates.** System.Text.Json supports ISO 8601-1:2019 (the international date format) only. Anything else needs a custom converter. So "25/12/2026" now fails. It is also strict about other things: a non-text value for a text property, comments, trailing commas, leading zeros and single quotes.

To prove it, pass a sample of recorded partner requests through both serialisers. Compare the resulting objects by partner and field.

**2. Production architectural fix**

1. **Reduce the harm.** This is a payments API, so silent nulls are a correctness incident, not a speed problem. Roll back, or put the Newtonsoft input formatter (`AddNewtonsoftJson`) back on the affected routes. Then find every payment saved with empty fields and reconcile (check and correct) it.
2. **Make silent failures loud.**
   - Mark required members `required` or `[JsonRequired]`. Then a missing value gives a 400 error, not a null.
   - In shadow and staging runs, set `UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow` (.NET 8 and later). Then unmatched names throw.
3. **Convert step by step, then check.** Ban `Newtonsoft.Json` attributes in DTO projects with a build check. Change each one to the System.Text.Json version. Add a custom resolver for data contract types.
4. **Handle old date formats on purpose.** Use a converter that accepts ISO 8601 first. After that, accept only an allowed list of formats for each partner, read with a stated culture (regional format), never the server's. Always write ISO 8601. Announce an end date for the old formats.
5. **Migrate with shadow reading (run the new code alongside).** For a sample of live traffic, read the body with both libraries and compare. Log the differences and act on Newtonsoft's result. Switch each partner only after a clean week. Keep a fixed set of partner requests as CI tests.

```csharp
// Shape only: check names on the migration and converter pages.
builder.Services.AddControllers().AddJsonOptions(o =>
    o.JsonSerializerOptions.Converters.Add(new PartnerDateConverter()));

sealed class PartnerDateConverter : JsonConverter<DateTime>
{
    static readonly string[] Legacy = ["dd/MM/yyyy", "dd/MM/yyyy HH:mm:ss"];
    public override DateTime Read(ref Utf8JsonReader r, Type t, JsonSerializerOptions o)
    {
        if (r.TryGetDateTime(out var iso)) return iso;          // ISO 8601 first
        var s = r.GetString();
        return DateTime.TryParseExact(s, Legacy, CultureInfo.InvariantCulture,
                   DateTimeStyles.None, out var d)
            ? d : throw new JsonException("Unsupported date format");
    }
    public override void Write(Utf8JsonWriter w, DateTime v, JsonSerializerOptions o)
        => w.WriteStringValue(v);                               // ISO 8601 out
}
```

**3. Key trade-offs**

- **Shadow reading** costs a second parse on sampled requests and some engineering time. That is cheap compared with fixing payments.
- **`Disallow` for unknown members** in production rejects partners who send harmless extra fields. Use it in shadow mode, or log instead of rejecting.
- **Old date formats** keep partners working while you migrate, but "dd/MM" and "MM/dd" can be confused. Fix the formats per partner, never for everyone.
- **Staying on Newtonsoft** for a few old partner routes is fine if the 40% gain comes from the busy internal routes.

#### Follow-up question and quick answer

> **Follow-up:** Why did the team's unit tests not catch this?
>
> **Quick answer:** The tests wrote DTOs with the new library and read them back with the same library, so every test agreed with itself. Contract tests need real partner requests, recorded in production with private data removed, and checked field by field against the expected objects.

> 🔗 **Go deeper:** [The tolerant reader with System.Text.Json](#messaging-schemas/h-3-the-tolerant-reader-with-system-text-json) · [Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic)

### Q490. Serialiser options rebuilt on every request

> **Scenario.** A product list API runs at 70% CPU at only 800 RPS. Profiling shows System.Text.Json rebuilding converters and type data on every request, because a helper creates new settings objects on each call. What is the root cause? How do you set up JSON settings for busy paths?

> **The idea:** The serialiser's costly preparation is cached on the settings object. A new object each time throws that work away.

#### Architectural answer

**1. Root cause / core challenge**

System.Text.Json keeps its costly work in a cache that lives **on the `JsonSerializerOptions` object**. That work is reading the type details, choosing converters and building ways to read each property. Learn says to reuse the same object for every call. It notes that the cache is thread-safe and the object cannot change after first use.

A helper that runs `new JsonSerializerOptions { ... }` on each call throws that cache away every time. So every request pays the full first-time cost for all the catalogue DTO types. It costs CPU and memory, and causes extra Gen0 collections (the cheapest memory clean-ups).

Two traps hide the problem:

- **The copy constructor.** `new JsonSerializerOptions(shared)` does not copy the cache. So "copy and change one setting" on each call is the same bug.
- **The analyser.** CA1869 reports it, but in .NET 10 it is only a suggestion. It looks for a local object used once as the `options` argument. So a helper that builds options in one method and passes them around may not be caught.

To prove it:

- `dotnet-trace` shows the busiest code under `System.Text.Json.Serialization.Metadata` and reflection, not in writing bytes.
- A memory allocation trace counts one `JsonSerializerOptions` per request.
- A BenchmarkDotNet test of new options against shared options shows the same difference on its own.

**2. Production architectural fix**

1. **Hotfix.** Replace the helper's per-call options with `static readonly` objects, one for each different setup, as CA1869's fix shows. On .NET 9 and later, use `JsonSerializerOptions.Web` when you only want ASP.NET Core's defaults.
2. **Use one place for settings.** Let the framework own the options: `ConfigureHttpJsonOptions` for minimal APIs and `AddJsonOptions` for controllers. Code outside the pipeline asks for `IOptions<JsonOptions>` and reuses its `SerializerOptions`. Note that minimal APIs and MVC each have their own `JsonOptions` type.
3. **Add source generation for the busy DTOs.** Declare a `JsonSerializerContext` with `[JsonSerializable]` for the catalogue types and add it to `TypeInfoResolverChain`. Then type details are made at build time, not by reflection. The fast `Serialization` mode is not used for async serialisation, except for small data. So test it with your own response sizes.
4. **Lock the settings.** Build the options once at start-up. If you like, call `MakeReadOnly()` (shape only: check the current docs). Then a later `Converters.Add` fails clearly instead of being shared by accident.
5. **Safety rules.**
   - Raise `dotnet_diagnostic.CA1869.severity` to `warning` and treat warnings as errors in CI.
   - Ban `new JsonSerializerOptions` outside the setup code with a banned-API analyser.
   - Run a load test with a CPU budget per request. For example (illustrative), if 800 RPS uses 70% CPU now, record the ratio after the fix. Fail any build that makes it worse by more than an agreed amount.

```csharp
// Shape only: check the attribute constructor on the source-generation page.
[JsonSourceGenerationOptions(JsonSerializerDefaults.Web)]
[JsonSerializable(typeof(ProductDto))]
[JsonSerializable(typeof(List<ProductDto>))]
internal partial class CatalogueJsonContext : JsonSerializerContext { }

builder.Services.ConfigureHttpJsonOptions(o =>
    o.SerializerOptions.TypeInfoResolverChain.Insert(0, CatalogueJsonContext.Default));

static class Json   // for code outside the HTTP pipeline
{
    public static readonly JsonSerializerOptions Catalogue =
        new(JsonSerializerDefaults.Web) { TypeInfoResolver = CatalogueJsonContext.Default };
}
```

**3. Key trade-offs**

- **Shared, locked options** cannot change per call. Each version (indented output, a different naming rule) needs its own static object. So keep the set small and named.
- **Source generation** adds build-time code and a rule: every top-level type must be registered. Otherwise you get a `NotSupportedException` at run time when reflection is off. It also prepares the service for trimming and Native AOT.
- **A cache of options per tenant** looks tempting. With unlimited keys it becomes the memory leak in [Q421](#sa-m09/h-q421-xmlserializer-per-message-leaks-assemblies). Limit it, or change the design so tenants differ in data, not in serialiser settings.

#### Follow-up question and quick answer

> **Follow-up:** The product team wants indented JSON when `?pretty=true` is in the URL. Does that bring the bug back?
>
> **Quick answer:** Only if you build the options for each request. Keep two static objects, compact and indented, and pick one per request. Each is set up once and stays cached, so the choice costs one `if`, not a rebuild.

> 🔗 **Go deeper:** [Serialisation formats](#messaging-schemas/h-serialisation-formats) · [Logs, metrics, traces and profiles](#sre-pillars)

### Q491. Partner-chosen types in Newtonsoft TypeNameHandling

> **Scenario.** A freight partner API reads customs documents with Newtonsoft.Json and `TypeNameHandling.Auto`, so partners can send different object types. A security researcher reports remote code execution. Why is this dangerous? How do you support different types safely without breaking 60 partners?

> **The idea:** If input data names the type to create, the sender controls what your server builds. Allow only a fixed list.

#### Architectural answer

**1. Root cause / core challenge**

With any `TypeNameHandling` value except `None`, Newtonsoft reads a `$type` property from the request data and creates whatever .NET type it names. `Auto` only changes when type names are *written*. On reading, the data still chooses the type.

So the partner, or anyone who can reach the endpoint, picks which class the server creates, and which setters and constructors run.

This is the classic insecure deserialisation problem (turning untrusted data into objects unsafely). Analyser rule CA2326 says an attacker can inject unexpected types "with malicious side effects". These can go as far as running operating system commands, making network calls or deleting files.

The researcher needed only one thing: a member with a very broad declared type, such as `object`, `dynamic` or a common interface. Then a dangerous built-in type passes the "can this be assigned here?" check. Customs documents often have exactly that, for example an `object Attachments` or an `IDictionary<string, object> Extensions` collection.

How to prove it without an attack message:

- Search the contract code for `TypeNameHandling` and for members typed `object` or a broad interface.
- Run the CA2326 to CA2330 analysers. CA2326 is not on by default in .NET 10, so nothing reported it.
- Log the different `$type` values per partner for a week. The real set is small, maybe a dozen document types. Anything else is a bug or an attack.

Treat the report as a possible breach. Check the server for unexpected processes and outgoing calls, and change the secrets that the app identity could read.

**2. Production architectural fix**

1. **Contain it today, with no change by partners.** Keep `TypeNameHandling.Auto` for one more release. But add a custom `ISerializationBinder` (code that decides which types may be created). It allows a fixed list of document types and throws on anything else. The CA2326 documentation describes this temporary fix. Change every member typed `object` to a specific type. Upgrade Newtonsoft to the latest version. Run the app with a least-privilege identity and limited outgoing traffic, so a missed attack can do less.
2. **Publish v2 with a business type field.** Use `"documentType": "commercialInvoice"` instead of a .NET type name. Read it with System.Text.Json `[JsonPolymorphic]` and `[JsonDerivedType]`. The serialiser maps only the values you registered to types. It rejects unknown ones, unless you choose `IgnoreUnrecognizedTypeDiscriminators`. The type name never leaves your code.
3. **Keep v1 as an adapter (converter), not an open reader.** The v1 endpoint still accepts `$type`, but only through the allow-list binder. The binder puts full type names in one standard form, so different `Version=` and `Culture=` values map to the same entry. Convert the data into the v2 model at the edge. Partners keep working with no changes.
4. **Move the 60 partners using usage data.** Record the API version and `$type` values per partner. Publish an end date with `Deprecation` and `Sunset` headers. Work through the smaller partners with the partner managers.
5. **Safety rules.** Set CA2326 to CA2330 as errors in `.editorconfig`. Add a test that posts an unknown `$type` and expects 400. Make "no type names in requests or responses" a design review rule.

```csharp
// Stop-gap for v1: shape only, check the Newtonsoft docs
sealed class CustomsBinder : ISerializationBinder
{
    static readonly Dictionary<string, Type> Allowed = new()
    {
        ["Freight.Customs.CommercialInvoice"] = typeof(CommercialInvoice),
        ["Freight.Customs.PackingList"]       = typeof(PackingList),
    };
    public Type BindToType(string? assemblyName, string typeName) =>
        Allowed.TryGetValue(typeName, out var t) ? t
            : throw new JsonSerializationException("Type not allowed");
    public void BindToName(Type t, out string? asm, out string? name)
        { asm = null; name = t.FullName; }
}

// v2: the discriminator is a business word, not a .NET type
[JsonPolymorphic(TypeDiscriminatorPropertyName = "documentType")]
[JsonDerivedType(typeof(CommercialInvoice), "commercialInvoice")]
[JsonDerivedType(typeof(PackingList), "packingList")]
public abstract record CustomsDocument(string Reference);
```

Partners may not put `documentType` first. Then set `AllowOutOfOrderMetadataProperties = true`. Learn warns this can hold too much data in memory for very large objects, so add a request size limit too.

**3. Key trade-offs**

- **An allow-list binder** is a fast fix with no effect on partners. But the data still names types. One careless change to the list opens the hole again, so treat it as temporary.
- **A clear type field** is safe by design and any language can read it. But it needs a v2 contract and a migration plan.
- **Signing the data** is the other option CA2326 lists. It proves who sent it, not that the content is safe. Use it together with the allow-list, never instead of it.
- **Running two versions** costs test work for months. The end date keeps that cost limited.

#### Follow-up question and quick answer

> **Follow-up:** Some partners send `$type` values that you have never seen, but that are real. Do you add them to the allow-list automatically?
>
> **Quick answer:** No. Unknown values get a 400 with a clear error code, and a person checks each one before mapping it to a business type value. If the allow-list grows from traffic, then the attacker is writing your allow-list.

> 🔗 **Go deeper:** [Injection: when data becomes code](#sec-owasp-web-api/h-4-injection-when-data-becomes-code) · [Secure code review checklist by category](#sec-owasp-web-api/h-template-4-secure-code-review-checklist-by-category)

### Q492. One new enum value crashes 40 partner apps

> **Scenario.** A public transport agency adds a new value to an enum (fixed list) in a v1 timetable reply, thinking it is a safe addition. 40 partner apps built from generated client code crash while reading it. Why was it a breaking change after all, and which contract and reading rules prevent it?

> **The idea:** Adding a value to a response can break clients that accept only a known list. Plan for unknown values.

#### Architectural answer

**1. Root cause / core challenge**

Whether adding a value is safe depends on which way the data goes. A new enum value in a **request** is safe, because old clients never send it. A new value in a **response** is no problem for the server.

But it breaks every client that built the old list into a closed type (only these values allowed).

The OpenAPI `enum` on `vehicleMode` really said "these are all the values there will ever be". Code generators believed it. They created a language enum plus a strict converter.

Strict converters reject unknown values by default. System.Text.Json's `JsonStringEnumConverter`, Jackson in Java and Swift's `Codable` all throw. One unknown text value makes the whole timetable document fail, not one field. So the app crashes or shows an empty board.

If the agency had sent enums as numbers, the apps would not have crashed. They would have received an unknown number and quietly used a `default:` branch. That is worse, because nobody notices.

How to prove it:

- Partner crash reports name the deserialiser error and the `vehicleMode` field.
- Crashes start at the release that first sent the value.
- Compare the published OpenAPI documents. The only change is one more item in a response `enum`.

**2. Production architectural fix**

1. **Stop the harm.** Turn the new value off in v1 with a feature flag. Map it to the nearest old value. For example, show bus-instead-of-train services as `bus`, and put the exact meaning in a new optional field such as `modeDetail`. Unknown fields are much safer than unknown enum values, because most generated clients ignore extra fields.
2. **Freeze v1 response enums.** New values appear only in a new API version. Or a client asks for them with a request header that its generated code does not send by accident.
3. **Make enums open in the contract from v2.** Document every response enum as extensible (may grow). The Azure API guidelines say to use extensible enums unless the set will never change, and to tell customers that new values may appear. In OpenAPI, describe them as strings with known values (AutoRest reads `x-ms-enum` with `modelAsString: true`). State the rule for unknown values in the description.
4. **Send enums as stable text.** Use `JsonStringEnumConverter<T>`, the version that Native AOT supports. Fix the sent names with `[JsonStringEnumMemberName]` (.NET 9 and later). Renaming a C# member must never change the sent value.
5. **Ship clients that accept unknown values.** Generate the agency's official SDKs (client libraries) with an unknown fallback. openapi-generator's `enumUnknownDefaultCase` option, off by default, adds a catch-all value. In .NET you can use a struct (a small value type) that holds the string, as the Azure SDK guidelines allow. Then unknown values are kept when sent back.
6. **Safety rules.**
   - Run an OpenAPI comparison in CI that fails when a closed response enum gets a new value.
   - Run consumer-driven contract tests (tests based on what clients expect) for the top partners.
   - Release new values to a small trial group of partners first.

```csharp
// Tolerant reader: unknown wire values become Unknown (shape only)
public sealed class OpenEnumConverter<T> : JsonConverter<T> where T : struct, Enum
{
    public override T Read(ref Utf8JsonReader r, Type _, JsonSerializerOptions o) =>
        Enum.TryParse<T>(r.GetString(), ignoreCase: true, out var v)
            && Enum.IsDefined(v) ? v : default;   // member 0 = Unknown
    public override void Write(Utf8JsonWriter w, T v, JsonSerializerOptions o) =>
        w.WriteStringValue(v.ToString());
}
public enum VehicleMode { Unknown = 0, Bus, Tram, Rail, Ferry }
```

Use this in your own SDK, not on the server. The server should still reject unknown values in requests, as the Azure guidelines advise.

**3. Key trade-offs**

| Rule | Gain | Cost |
| --- | --- | --- |
| Freeze v1, add values in v2 | No surprises for partners | More versions and slower feature delivery |
| Open enums with an `Unknown` fallback | New values become safe | Clients must design what users see for an unknown type |
| Opt-in header | Gradual release | Two code paths and more combinations to test |
| String enums | Readable, easy to change later | A few more bytes than numbers |

#### Follow-up question and quick answer

> **Follow-up:** You tell 40 partners to "handle unknown values". Are you not just moving your bug onto them?
>
> **Quick answer:** Partly, which is why the server also freezes v1. But an open contract is the only honest model for a timetable whose transport types will change. Publishing it, shipping SDKs that already handle it and testing against partner contracts turns a crash into a grey "other service" label.

> 🔗 **Go deeper:** [The tolerant reader](#messaging-schemas/h-the-tolerant-reader) · [Safe changes and breaking changes](#messaging-schemas/h-safe-changes-and-breaking-changes) · [API versioning in ASP.NET Core](#services-gateways/h-api-versioning-in-asp-net-core)

### Q493. Parsing 120,000 small IoT messages a second

> **Scenario.** A factory data API receives 120,000 small JSON messages per second, and reading JSON uses most CPU across 30 instances. Do you change to Protobuf, MessagePack or CBOR, batch on the device, or speed up the parser? How do device software limits change the answer?

> **The idea:** With tiny messages, most cost is per message, not per byte. Batching can help more than a new format.

#### Architectural answer

**1. Root cause / core challenge**

That is 4,000 messages a second per instance (120,000 ÷ 30), each a few hundred bytes. With data that small, most of the cost is **per message**, not per byte:

- an HTTP request with TLS and headers;
- sign-in checks and routing;
- a deserialiser set up for one tiny object;
- a log line.

"Parsing takes most CPU" in a profile often means the parsing code is wasteful, not that JSON is slow. Common causes:

- reading the body into a `string`, which converts UTF-8 to UTF-16 text;
- reflection-based type details, or new `JsonSerializerOptions` on each call;
- a `JsonDocument` tree (the whole message as objects) for each message.

A binary format reduces the work per byte, not the larger work per message.

How to prove it:

- Split a `dotnet-trace` CPU profile into Kestrel and TLS, middleware, deserialisation and your own code.
- Read the memory allocation rate and Gen0 collections per second with `dotnet-counters`.
- Use BenchmarkDotNet to test one recorded message three ways: today's code, source-generated and `Utf8JsonReader`.

**2. Production architectural fix**

Do the steps in order of gain against risk. Device software (firmware) comes last because it is hardest to undo.

1. **Fix the server parsing** (days of work, no device change).
   - Deserialise straight from the UTF-8 request body.
   - Use a source-generated `JsonSerializerContext`. Learn says metadata mode removes the collection of type details at run time, for both reading and writing. The fast-path mode helps only writing.
   - Reuse one options object. For the busiest message type, a hand-written `Utf8JsonReader` loop into a struct avoids most memory allocations.
2. **Batch on the device (send many together).** This gives the biggest gain. Send 50 readings per message, as a JSON array or a column-style object where each key is written once. Then you have 2,400 requests a second instead of 120,000 (illustrative). The fixed HTTP and sign-in cost is shared across 50 readings. It needs memory on the device to hold readings. The device sends every second or two, or after N readings. Alarms skip the batch. Devices with no over-the-air updates (updates sent over the network) cannot batch. That is the first way device software changes the answer.
3. **Stop receiving device data directly in a web API.** Put Azure IoT Hub (a service for connecting devices) in front. You get an identity for each device and long-lived MQTT or AMQP connections, instead of one request per reading. You also get an Event Hubs-compatible endpoint. Your instances read from it in batches and save checkpoints (their read position). Paid tiers count the daily quota in 4 KB blocks. So a 200-byte message uses as much quota as a 4 KB one: one more reason to batch. A reply to the device now means "safely stored in the hub", the lesson of [Q441](#sa-m09/h-q441-unbounded-channel-loses-acknowledged-meter-readings).
4. **Change the data format last, and only where measurements support it.**
   - **Protobuf:** a schema (data definition), generated code and field numbers that make changes easy. It needs a library for small device chips and a process to manage schemas.
   - **CBOR:** an internet standard (IETF) that needs no schema, a common choice on small devices. .NET reads it with `CborReader` from `System.Formats.Cbor`.
   - **MessagePack:** compact and needs no schema, but you need your own rules for changes.

   While old device software is still in use, which can be years, accept every format side by side, chosen by `Content-Type`.

```csharp
// Hot path: one batch, no DOM, no strings for keys (shape only)
static int ParseBatch(ReadOnlySpan<byte> utf8, Span<Reading> output)
{
    var r = new Utf8JsonReader(utf8);
    int n = 0; Reading cur = default;
    while (r.Read())
    {
        if (r.TokenType == JsonTokenType.EndObject) { output[n++] = cur; cur = default; }
        if (r.TokenType != JsonTokenType.PropertyName) continue;
        if (r.ValueTextEquals("t"u8))      { r.Read(); cur.Ts = r.GetInt64(); }
        else if (r.ValueTextEquals("v"u8)) { r.Read(); cur.Value = r.GetDouble(); }
        else if (r.ValueTextEquals("s"u8)) { r.Read(); cur.SensorId = r.GetInt32(); }
        else { r.Read(); r.Skip(); }   // tolerant: ignore unknown fields
    }
    return n;
}
```

**3. Key trade-offs**

| Option | Gain | Firmware cost | Risk |
| --- | --- | --- | --- |
| Server parser | Medium, at once | None | Hand-written parsers need fuzz tests (random bad input) |
| Device batching | Largest | Memory for the buffer, new send logic | Stored readings are lost if power fails. Delay of seconds |
| IoT Hub in front | Removes one HTTP request per reading. Stores data safely | SDK or MQTT client on the device | A new service to run and pay for |
| Binary format | Smaller, faster per byte | Device memory for the library, schema tools | Mixed devices for years. Harder debugging |

If the devices cannot be updated, the answer is server fixes plus an edge gateway, such as IoT Edge, that batches and converts in the factory.

#### Follow-up question and quick answer

> **Follow-up:** You now batch readings. One bad reading spoils a message of 50 readings. What do you do?
>
> **Quick answer:** Check each reading, not the whole message. Accept the good readings. Set aside the bad ones with device and batch IDs. Count rejections per device software version. Then a bad release shows up as one rising line, not as lost data.

> 🔗 **Go deeper:** [Serialisation formats](#messaging-schemas/h-serialisation-formats) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions) · [Jittered reconnects for 50,000 IoT gateways](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways)

## Real-time and long-running work: SignalR at scale and backpressure (Q494–Q500)

**SignalR** pushes live updates to clients. **Backpressure** means slowing the sender when the receiver can't keep up.

### Q494. Six SignalR instances without affinity or a backplane

> **Scenario.** A sports betting app grows its self-hosted SignalR hub from one to six App Service instances. 30% of clients now fail to connect properly and fall back to long polling, and group messages reach only some users. Which two scale-out needs were missed? Do you add a backplane or move to Azure SignalR Service?

> **The idea:** Scaling SignalR needs each client to stay on one server, and messages to reach users on the others.

#### Architectural answer

**1. Root cause / core challenge**

With one instance, you got two things for free. Six instances remove both.

- **Sticky sessions (same client always reaches the same server).** Without SkipNegotiation, a SignalR connection is a series of requests. First, `POST /negotiate` returns a connection token. Then the client opens the WebSocket (a two-way live connection) with that token. Or it uses SSE or long-polling requests. Learn says the same server process must handle every HTTP request for one connection. If the connect reaches a different instance, that instance does not know the token and returns 404. The client then tries the next transport (connection method). That explains the "fall back to long polling".
  - App Service turns ARR affinity (sticky routing) on by default. So either someone turned it off, maybe following advice for stateless APIs as in [Q10](#sa-m01/h-q10-arr-affinity-pins-traffic-to-one-instance), or some clients do not return the `ARRAffinity` cookie.
  - The 30% is usually that group with no cookie: native apps with no cookie store, or cross-origin browser clients whose negotiate request is sent without credentials.
- **A backplane (a shared channel between instances).** Group members and connections are held in each instance's memory. `Clients.Group("match-1234").SendAsync` on instance 2 reaches only the group members connected to instance 2. With six instances, each send reaches about one sixth of the group.

```mermaid
sequenceDiagram
    participant C as Client
    participant A as Instance A
    participant B as Instance B
    C->>A: POST negotiate
    A-->>C: connection token
    C->>B: WebSocket connect with token
    B-->>C: 404 unknown connection
    C->>B: fall back to long polling
    A->>A: group send reaches only members on A
```

How to prove it: in the App Service HTTP logs, find a negotiate on one `ComputerName`. Then find a 404 on the hub path from the same client on another. Then send a test group message and count who receives it on each instance.

**2. Production architectural fix**

1. **Reduce the harm in minutes.** Turn session affinity on and check that **Web sockets** is set to **On** (the default is Off). For web clients from another origin, turn on CORS with credentials, so the cookie is sent. This fixes negotiation. It does not fix groups.
2. **Lasting fix: move to Azure SignalR Service in Default mode.** Add `AddAzureSignalR()` and keep the hubs unchanged. Clients are redirected to the service. It holds every connection and also acts as the backplane. Each instance keeps only a few server connections to it. Learn lists three gains:
   - App Service needs no sticky sessions and no WebSockets setting;
   - the app scales on messages, not connections;
   - the hub uses no more connection resources than a normal web app.

   Learn recommends the service for SignalR apps hosted on Azure.
3. **Choose the Redis backplane only if you must host it yourself,** for example because of data residency or delay limits on your own servers. It still needs affinity. Every instance still holds its own client connections. Each instance must scale on connection count.
4. **Deployments.** In Default mode, connections drop when their hub server goes offline. Set the SDK's graceful shutdown (`MigrateClients` or `WaitForClientsClose`, shape only — check the current docs). Use the client's automatic reconnect with random back-off delays. Then a slot swap at kick-off does not make everyone reconnect at once.
5. **Safety rules.** A test that joins a group through two different instances and checks that both get the message. Alerts on negotiate 404s and on the share of connections using long polling.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Affinity only | Instant, free | Groups still broken, and uneven load |
| Redis backplane | Self-hosted, familiar | Affinity still needed. Redis is now on the busy path. Instances scale with connections |
| Azure SignalR Service | Connections managed for you, no affinity, built-in sending to all | Cost per unit for connections and messages, and one extra network step |

For a betting app with rushes on match days, the managed service wins. The rush of connections lands on the service, and the hubs scale with the number of bets.

#### Follow-up question and quick answer

> **Follow-up:** Can you avoid affinity without the managed service?
>
> **Quick answer:** Only if every client uses WebSockets only, with SkipNegotiation turned on. Then there is just one request per connection, so nothing needs to stick. You lose the other connection methods for clients behind proxies that block WebSockets, and you still need a backplane for groups.

> 🔗 **Go deeper:** [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [Session affinity: avoid it, then do it properly](#az-load-balancing/h-session-affinity-avoid-it-then-do-it-properly) · [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service)

### Q495. Moving driver-tracking hubs to Serverless mode

> **Scenario.** A courier's driver tracking app uses Azure SignalR Service in Default mode, with hubs on App Service. The team wants to move hub code to Azure Functions to cut cost. In Serverless mode, what changes about who holds connections and how client messages reach you? What do you lose?

> **The idea:** In **Serverless** mode, the service holds the connections and calls your functions. There's no long-lived hub server.

#### Architectural answer

**1. Root cause / core challenge**

In the two modes, a different part owns the conversation.

- **Default mode.** Hub servers open server connections to the service. Each client stays with one hub server for its whole life (Learn calls this connection stickiness). Its calls run hub code on that server. That code has `Context`, state for each connection and the full ASP.NET Core SignalR pipeline.
- **Serverless mode.** There is no hub server, and the service rejects server connections. The service alone holds the client connections.
  - **Client to server:** every client call, and every connect or disconnect event, becomes an HTTP POST webhook to an **upstream endpoint** (your URL that the service calls). With Functions, that is the SignalR trigger at `/runtime/webhooks/signalr`, protected with the `signalr_extension` key. If no upstream is set, client messages are ignored.
  - **Server to client:** you use the output binding, the REST API or the management SDK.
  - **Connecting:** a `negotiate` HTTP function gives the token.

The cost question depends on direction. Drivers mostly *send* locations. For example (illustrative):

- 5,000 drivers sending a position every 5 seconds is 1,000 upstream webhooks a second.
- That is 86.4 million function runs a day.

The SignalR bill is unlikely to fall. In Learn's billing example, a client message forwarded to the app server already counts as a billed outgoing message. So check how upstream deliveries are counted before you expect any saving there.

You would swap always-on App Service instances for Functions charges per run. That saves money only if traffic is light or comes in bursts.

```mermaid
flowchart LR
    D["Driver app"] -- "location invoke" --> S["Azure SignalR Service<br/>Serverless mode"]
    S -- "upstream HTTP POST" --> F["Azure Functions<br/>SignalR trigger"]
    F --> Q["Event Hubs"]
    F -- "output binding" --> S
    S -- "push update" --> W["Dispatcher and customer apps"]
    N["negotiate function"] -. "token and URL" .-> D
```

**2. Production architectural fix**

1. **Measure first.** Use the Messages and Connections metrics to separate client-to-server traffic from server-to-client traffic.
2. **Separate the two paths.** Send driver locations to a plain HTTPS endpoint, or to Event Hubs, in small batches. Use Serverless SignalR only to *push* positions to dispatchers and customers through the output binding. Pushing to many users is what Serverless does best: no upstream and no hub servers.
3. **If clients must still call the server,** create a *new* SignalR resource in Serverless mode. Do not switch the live one. Learn advises separate resources for mixed needs. Then:
   - use the isolated worker model (functions run in their own process), because in-process support ended on 10 November 2026;
   - use the class-based `ServerlessHub` for negotiate, groups and `ClientManager`;
   - use managed identity to protect the upstream, or keep the function key behind a Key Vault reference. The `X-ASRS-Signature` header is a signature (HMAC) of the connection ID only, so it does not protect the message body.
4. **Move state out of memory.** Each webhook may run on a different instance. So keep the latest driver position, the trip-to-group mapping and duplicate checks in a store such as Redis or Cosmos DB. Make handlers idempotent, keyed on driver ID and time. Do not assume two calls arrive in order.
5. **Plan for cold starts (slow first run) on negotiate.** On Flex Consumption, keep always-ready instances for the HTTP functions. Then many reconnects after a mobile network fault do not time out.

**What you lose:**

- connection stickiness and in-memory state for each connection;
- streaming from client to server (`StreamInvocation` is not supported);
- the hub pipeline that runs in order, so you check permissions at negotiate time and inside each function;
- the efficiency of WebSockets for incoming data, because each message is now an HTTP request.

The service FAQ still labels upstream endpoints as preview. So check their status and retry behaviour before you depend on them.

**3. Key trade-offs**

- **Serverless for push only** is cheaper and simpler for sending to many, but incoming driver data needs its own endpoint.
- **Full Serverless with upstream** means no servers to run. But every client message becomes a billed run with more delay, and there is no ordering or stickiness.
- **Staying in Default mode** with a smaller plan is often the cheapest choice for heavy two-way traffic. Choose the right size, autoscale on CPU and use graceful shutdown.
- If the hubs are idle at night, Functions that scale to zero beat an always-on plan.

#### Follow-up question and quick answer

> **Follow-up:** A dispatcher's app calls `invoke` and expects a return value. Does that still work in Serverless mode?
>
> **Quick answer:** Do not rely on it. Change the call to `send`, plus a pushed result message with a correlation ID (a matching ID), which also survives retries and webhooks arriving out of order. Check the current docs if you need a true request and response; if many flows need it, the workload belongs in Default mode.

> 🔗 **Go deeper:** [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service) · [Managed vs self-managed WebSockets](#sd-case-chat/h-managed-vs-self-managed-websockets) · [Cold start anatomy on Windows Consumption](#sa-m01/h-q12-cold-start-anatomy-on-windows-consumption)

### Q496. Conflating bid fan-out to 80,000 watchers

> **Scenario.** A live auction platform sends every bid to a group of 80,000 watchers. At 50 bids a second for a popular item, Azure SignalR Service delivery is 12 s late and the bill jumps. How do you redesign with merged updates, timed snapshots or split groups? What do bidders lose?

> **The idea:** Every bid times every watcher gives the message count. Send fewer updates, such as the latest price at intervals.

#### Architectural answer

**1. Root cause / core challenge**

The design multiplies every bid by the number of viewers. That result sets both the throughput limit and the bill.

- **The maths.** 50 bids a second × 80,000 watchers = **4,000,000 outgoing messages a second**.
- **The limit.** Learn's performance guide measured broadcast (send to all) with 2 KB messages:
  - about 200,000 outgoing messages a second for Unit 100;
  - 2,000,000 for Unit 1000 (Premium_P2).

  So the busy lot (auction item) needs 20 times what Unit 100 delivers, and twice what even the largest tested tier does. The service cannot empty its queue. So delivery falls further behind every second the lot stays busy. The 12 s delay is that backlog.
- **The bill.** Learn says only **outgoing** messages are billed, and each 2 KB counts as one message. 80,000 connections need at least 80 units, at 1,000 connections each. Those include 1,000,000 messages per unit per day, so 80 million a day in total. One minute of this lot sends 240 million. That is three days of the included amount.

Watchers do not need 50 updates a second. No person can read a price that changes every 20 ms.

How to prove it:

- The number of outgoing messages follows bid rate × group size.
- Server Load stays near 100% during the lot.
- Delay at the client (server time against arrival time) grows steadily once the lot gets busy.

**2. Production architectural fix**

1. **Separate correctness from display.** Only the bid API decides about a bid. It accepts or rejects against the current price in the database with an optimistic check (version check at save time). It returns the result in the HTTP response. The live stream is only a view, never the source of truth.
2. **Merge updates for watchers into snapshots.** One **lot ticker** per lot keeps only the latest state. That is price, hidden name of the leader, bid count, a sequence number that only goes up, and the closing time. It sends a snapshot at a fixed rate, for example 2 a second (illustrative), and only when something changed.
   - 80,000 × 2 = 160,000 messages a second.
   - That is under the Unit 100 broadcast test figure, and 25 times fewer than today.

   Clients drop any snapshot with a lower sequence number. Keep the message under 1 KB.
3. **Split the audience.** Put the active bidders on this lot, a few hundred, in a separate group. They get every price change. That costs little: 500 × 50 = 25,000 messages a second at peak. Each bidder also gets **personal events**, "outbid" and "accepted", through `Clients.User`, sent straight from the bid API.
4. **Split into shards (parts) only for capacity, not cost.** Spreading watchers across several groups or SignalR instances, with multiple endpoints, spreads the load. It does not reduce the number of messages. Use it when the unit limit of one instance is the problem. Avoid thousands of tiny groups. Learn notes that routing cost takes over when you send to many small groups.
5. **Safety rules.** Run exactly one ticker per lot, holding a lease (a time-limited lock), so two tickers cannot double the traffic. Alert when Server Load is above 70%. Learn says delay stays low below that level. Load-test a star lot before the sale.

```mermaid
flowchart LR
  BID["Active bidder"] -->|"place bid over HTTP"| API["Bid API<br/>authoritative accept or reject"]
  API --> DB["Azure SQL Database<br/>bid ledger"]
  API -->|"accepted bid event"| TK["Lot ticker<br/>latest state only"]
  API -->|"outbid or accepted, per user"| SR["Azure SignalR Service"]
  TK -->|"snapshot every 500 ms"| SR
  TK -->|"every change"| SR
  SR -->|"watchers group"| W["80,000 watchers"]
  SR -->|"bidders group"| BID
```

**3. Key trade-offs**

| Choice | Gain | Cost |
| --- | --- | --- |
| Snapshots for watchers | About 25 times fewer messages, and delay limited to about 500 ms | Watchers lose the bid-by-bid feed. Offer history from a REST endpoint with pages |
| Full stream for bidders only | People with money at risk see every change | Group membership must follow who is bidding |
| Personal outbid events | Correctness does not depend on the broadcast | One more sending path to test |

What bidders lose: nothing that decides the result. Their own results arrive at once. A bid made against a price that is 500 ms old may be rejected, and the response carries the current price.

Proxy (maximum) bidding and a soft close (the end time extends on late bids) stop that delay from deciding the last seconds.

#### Follow-up question and quick answer

> **Follow-up:** The marketing team wants watchers to see the "bids flying in" animation again. How can you give it to them cheaply?
>
> **Quick answer:** Put the bid count and the last few price steps inside each snapshot, and let the client animate them locally over the 500 ms window. It looks live, and it costs no extra messages.

> 🔗 **Go deeper:** [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service) · [Capacity planning on a napkin](#services-scale/h-capacity-planning-on-a-napkin)

### Q497. SignalR access tokens leaking into logs

> **Scenario.** An exam monitoring platform's SignalR JavaScript client sends its access token in the query string, because browsers cannot set WebSocket headers. A log review finds valid tokens in Application Gateway access logs and Application Insights request URLs. What is exposed, and how do you redesign token handling and logging?

> **The idea:** A token in a URL is protected while it travels, but URLs are often logged. Keep tokens short-lived and out of logs.

#### Architectural answer

**1. Root cause / core challenge**

The transport is not the problem. Learn says receiving the token in the query string is "generally as secure" as the `Authorization` header over HTTPS, because TLS protects the URL while it travels. The problem is that **URLs get logged**:

- Application Gateway v2 access logs record `requestQuery` and `originalRequestUriWithArgs`.
- Learn's SignalR security page says ASP.NET Core logs every request URL, with the query string, at `Info` level by default.
- Request telemetry can store the full URL.

A bearer token is a token that works for whoever holds it. The browser uses such tokens for WebSockets or Server-Sent Events. So every one is copied into stores that many people can read and that keep data for a long time. These are Log Analytics, storage archives and SIEM (security log system) exports.

The exposure:

- **Replay (reuse).** Anyone who can read the logs can use a token that is still valid. The hub may accept the platform's general API token. Then the attacker gets the whole API as a candidate or proctor (exam supervisor), not just the hub. That could mean viewing supervision events or acting on flags.
- **Lifetime.** Tokens work until `exp` (expiry time). Self-contained JWTs (tokens that carry their own data) are hard to cancel.
- **Personal data.** Name and email claims are now in logs.

How to prove it: in `AGWAccessLogs` and `AppRequests`, search for rows where the query contains `access_token=`. Count the different tokens. Then, in a secure environment, read the `exp` claim without ever printing the token. Count how many were still valid when logged, and who could read those tables.

**2. Production architectural fix**

1. **Contain it now.**
   - Limit read access on the workspace and its exports.
   - Change the signing key if you create the tokens yourself.
   - Delete affected rows with the Log Analytics delete or purge operations. Neither can be undone, so check the current docs for limits first.
2. **Stop new leaks at ingestion (when data arrives).** `AGWAccessLogs` and `AppRequests` both support data collection rule (DCR) transformations. So hide the token in every URL or query column before it is stored. DCRs affect only Log Analytics. Remove or lock down diagnostic copies sent to storage or Event Hubs.
3. **Fix application logging.**
   - Set `Microsoft.AspNetCore.Hosting` to `Warning`, as Learn suggests, or log through middleware that removes `access_token`.
   - The OpenTelemetry ASP.NET Core instrumentation hides query values by default from version 1.8.1. Confirm your version. Make sure nobody set `OTEL_DOTNET_EXPERIMENTAL_ASPNETCORE_DISABLE_URL_QUERY_REDACTION`.
4. **Make a leaked token worth less.** Never put the general API token in a URL.
   - **Self-hosted hub:** the browser exchanges its session for a **hub-only ticket**. It is meant only for the hub (its audience), lasts 2 minutes (illustrative) and carries very few claims. A WebSocket checks identity only when it connects, so the ticket can expire right after.
   - **Azure SignalR Service:** the browser's own token goes only to `negotiate`, which is a POST and carries it in the header. The URL carries the token issued by the service. So set a short `AccessTokenLifetime` and a small `ClaimsProvider`.
   - **SSE and long polling:** Learn notes these connections fail without fresh tokens, because `accessTokenFactory` runs before every HTTP request. Set `CloseOnAuthenticationExpiration`, so connections do not outlive the token.
5. **Better still: no token in the URL.** Use a backend-for-frontend (BFF, a server made for your web app) with an HttpOnly cookie (scripts cannot read it). Learn notes a YARP proxy can add the `Authorization` header to the proxied WebSocket. See [Q231](#sa-m05/h-q231-token-theft-from-local-storage-and-the-bff-fix).
6. **Safety rule.** Run a scheduled KQL alert for any `access_token=` in any table.

```csharp
// Shape only: check names in the SignalR and JwtBearer docs
o.Events = new JwtBearerEvents { OnMessageReceived = ctx =>
{
    if (ctx.HttpContext.Request.Path.StartsWithSegments("/hubs/proctor"))
        ctx.Token = ctx.Request.Query["access_token"];   // hub path only
    return Task.CompletedTask;
}};
// Validate audience "proctor-hub" so a hub ticket is useless on the API
app.MapHub<ProctorHub>("/hubs/proctor",
    h => h.CloseOnAuthenticationExpiration = true);
```

```kusto
// DCR transformation for AGWAccessLogs (shape only)
source
| extend RequestQuery = replace_regex(RequestQuery, @"access_token=[^&]*", "access_token=REDACTED")
| extend OriginalRequestUriWithArgs = replace_regex(OriginalRequestUriWithArgs, @"access_token=[^&]*", "access_token=REDACTED")
```

**3. Key trade-offs**

- **Short hub tickets** add one round trip per connect, and reconnect code must get a new ticket.
- **Cookies through a BFF** remove tokens from URLs. But they add a proxy step, and you need CSRF (forged request) and origin checks on the WebSocket.
- **`CloseOnAuthenticationExpiration`** forces reconnects, so the client must subscribe again cleanly. .NET 11's authentication refresh avoids this, but test it before you use it.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn off Application Gateway access logs?
>
> **Quick answer:** You lose the evidence you need for incidents and for tuning the WAF, and the app and telemetry logs still leak. Keep the logs, but hide tokens when the data arrives. And make anything that does leak short-lived and valid only for the hub.

> 🔗 **Go deeper:** [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [Template 2: token lifetime and revocation policy](#sec-tokens/h-template-2-token-lifetime-and-revocation-policy)

### Q498. Choosing a one-way push transport for 200,000 browsers

> **Scenario.** A software operations dashboard must push one-way live updates to 200,000 browsers, many behind company proxies that break WebSockets. Do you choose SignalR with Azure SignalR Service, Server-Sent Events from your own API, or Azure Web PubSub? What evidence decides it?

> **The idea:** Choose by three things: what gets through your users' networks, who holds the connections and what messages cost.

#### Architectural answer

**1. Root cause / core challenge**

The choice depends on three things:

- which transports (connection methods) work through your customers' networks;
- who runs 200,000 long-lived connections;
- how many messages a second you pay to send out.

The three options:

- **Azure Web PubSub.** Learn says its native clients connect with "the standard WebSocket protocol". On its own, it does not solve the proxy problem. The Web PubSub for Socket.IO version can fall back to long polling, but then you must adopt Socket.IO. Check the current docs.
- **Azure SignalR Service.** Negotiation offers WebSockets, Server-Sent Events (SSE, one-way live stream over HTTP) and long polling, and the client falls back automatically.
  - **Scale.** Each unit holds 1,000 connections, and Standard stops at 100 units per instance. So 200,000 connections means about 200 units on Premium_P2, or two instances behind multiple endpoints.
  - **SSE token lifetime.** The troubleshooting guide says the default client token lasts one hour. So SSE connections drop every hour unless the client reconnects.
  - **Transport speed.** Learn ranks WebSockets fastest, then SSE, then long polling.
- **SSE from your own API.** .NET 10 has `TypedResults.ServerSentEvents` over `IAsyncEnumerable<SseItem<T>>`. It is plain HTTP, so it passes many proxies that block the WebSocket upgrade. But then you own everything the service would have done:
  - a backplane that delivers each update to every instance;
  - many reconnects at once on every deployment;
  - resuming with `Last-Event-ID`;
  - idle timeouts at the edge;
  - the browser's limit on connections per server on HTTP/1.1. MDN puts it at six, so several tabs can use them all.

**2. Production architectural fix**

Decide with evidence, in this order:

1. **Measure which transports work in customer networks.** Send a trial SignalR client to a sample of tenants, with logging on. Record which transport negotiation chooses, and the time to the first message.
   - **Three results per tenant:** WebSockets work, SSE works, or SSE arrives buffered. Buffered means the first event appears only after many seconds, because the proxy holds back the streamed response.
   - **What the mix means.** If most failing tenants buffer SSE, only long polling gets through. That favours SignalR Service. If SSE streams cleanly, every option except plain Web PubSub is still open.
2. **Estimate the message bill.** Outgoing messages a second = connections × updates per connection per second. For example (illustrative), 200,000 × one update every 5 s is 40,000 a second. That is comfortable at this scale, and the bill grows in a straight line with the update rate. Merge updates per tenant, as in [Q496](#sa-m10/h-q496-conflating-bid-fan-out-to-80-000-watchers), before you buy units.
3. **Confirm that data stays one-way.** If replies or commands are in future plans, a two-way service saves a rebuild.
4. **Price the running work.** Running your own SSE means about 20 instances holding 10,000 streams each (illustrative), plus a backplane, plus emptying instances at deployment. Compare that with the cost of the units.

My default for this case is **Azure SignalR Service in Default mode**. It uses WebSockets where they work and falls back automatically where they do not, with no connection layer for you to run. I would choose **your own SSE** when the trial shows that SSE streams cleanly almost everywhere, updates are infrequent, and the team already runs a backplane.

In that case, the unit cost is money spent on a problem you do not have.

```csharp
// Shape only: check SseItem members in the current docs
app.MapGet("/ops/stream", (ClaimsPrincipal user, HttpRequest req,
                           OpsFeed feed, CancellationToken ct) =>
{
    var tenant = user.FindFirstValue("tid")!;
    var resumeFrom = req.Headers["Last-Event-ID"].ToString();
    // Yields SseItem<OpsUpdate> with EventId set, a heartbeat every 20 s
    // and a jittered ReconnectionInterval; reads a bounded per-client channel
    return TypedResults.ServerSentEvents(feed.Subscribe(tenant, resumeFrom, ct));
}).RequireAuthorization();
```

**3. Key trade-offs**

| Option | Strength | Weakness |
| --- | --- | --- |
| Azure SignalR Service | Connections managed for you, automatic fallback to SSE or long polling | Needs Premium_P2 or two instances at this scale, and you pay per outgoing message |
| Your own SSE | No bill per message, and plain HTTP | You run the backplane, resume and draining. `EventSource` cannot set headers, so you need cookies or the URL token care from [Q497](#sa-m10/h-q497-signalr-access-tokens-leaking-into-logs) |
| Azure Web PubSub | Simple pub/sub and good for clients that use WebSocket natively | Native clients use WebSocket only, so it does not fix this proxy problem |

#### Follow-up question and quick answer

> **Follow-up:** A large customer's proxy buffers SSE, and it cuts long polling after 30 s. What do you do now?
>
> **Quick answer:** Long polling under 30 s still works, so set the poll timeout below the proxy's limit. If even that fails, have that tenant poll a cached snapshot endpoint at regular times, and ask them to allow the service host for WebSockets.

> 🔗 **Go deeper:** [Real-time: polling, long polling, SSE, WebSockets and WebTransport](#sd-networking/h-real-time-polling-long-polling-sse-websockets-and-webtransport) · [The long-lived connection problem](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8)

### Q499. Asynchronous request-reply for a 30-underwriter quote

> **Scenario.** An insurer's quote compare endpoint calls 30 underwriters and waits for them, taking two to five minutes. The edge times out first, brokers retry, and each quote is worked out up to three times. How do you redesign it to reply later (asynchronous request-reply)? What changes for clients and the API contract?

> **The idea:** Work longer than the path's timeouts can't answer on one request. Accept it, return a status link and finish later.

#### Architectural answer

**1. Root cause / core challenge**

The endpoint promises an answer on one HTTP connection. But the work takes longer than every timeout on the path.

- **The timeouts.** Front Door's origin response timeout (how long it waits for your server) defaults to 60 s and cannot go above 240 s. App Service's front end cuts requests at about 230 s. Both appear in [Q159](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge). A two-to-five-minute job cannot fit.
- **What happens on timeout.** The edge returns 504, but nothing cancels your server's work. So the calculation runs to the end with nobody waiting. The broker cannot tell a lost response from a request that never arrived, so they retry. Each retry starts a new round of calls.
- **The cost.** Three calculations × 30 underwriters = **90 underwriter calls per quote**. Some underwriters limit rates or charge per call, which makes things even slower.

How to prove it:

- Front Door logs show 504s with `OriginTimeout`, and `TimeTaken` stuck at the timeout value.
- Application Insights shows the same operations finishing with 200 after two to five minutes.
- Group requests by broker and a hash (fingerprint) of the data. You will find two or three calculations within minutes of each other.

**2. Production architectural fix**

1. **Reduce the harm now.** Make the current endpoint single-flight (only one run at a time for the same request). Identify running work by broker ID plus request hash. A retry then joins the running calculation instead of starting another.
2. **New contract: `POST /v2/quote-requests`.** It requires an `Idempotency-Key` header.
   - Check the input at once and return 400 for bad input.
   - Save an operation row and a transactional outbox message. Then return **202 Accepted** with `Location: /v2/quote-requests/{id}` and `Retry-After`.
   - The Architecture Center pattern says a repeated key should return the existing status resource, not queue new work. Reject a reused key with different data, as in [Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit).
3. **Status resource.**
   - `GET` returns 200 with `status` (Pending, Running, Succeeded, Failed or Canceled), `createdAt`, `lastUpdatedAt` and `percentComplete`, for example 18 of 30 quotes.
   - When finished, it returns **303 See Other** to `/v2/quotes/{id}`. Learn prefers 303 over 302, because some clients send the POST again on a 302.
   - `DELETE` cancels. Errors use RFC 9457 problem details (a standard error format). An `Expires` header says how long results are kept.
4. **Orchestrate (coordinate) the calls.**
   - Use a Service Bus queue with duplicate detection, with the operation ID as `MessageId`. It starts a Durable Functions orchestration.
   - The orchestration starts 30 activities at once. Each one races a durable timer, so every underwriter has its own deadline. The whole run has a deadline too.
   - Save each quote as it arrives. Then the status shows partial results, and one slow underwriter cannot hold back the rest, as in [Q232](#sa-m05/h-q232-mobile-bff-fan-out-with-deadlines-and-partial-responses).
   - Send the operation ID to each underwriter as an idempotency key, wherever they support one.
5. **Notify, not only polling.**
   - Brokers can register a webhook (a URL you call). Sign each call with HMAC and check it as in [Q439](#sa-m09/h-q439-timing-safe-hmac-checks-for-payment-webhooks).
   - The broker portal can subscribe over SignalR. Polling with `Retry-After` stays as the basic method.
6. **Move clients over.**
   - Publish the v2 OpenAPI with its 202, 303 and status schema, and generate the SDKs again.
   - Keep v1 as a simple front over v2 that waits up to a safe time limit, for example 45 s (illustrative). It returns the quotes received so far, marked incomplete, with a link to the v2 status resource.
   - Announce a `Sunset` date for v1, and track v1 traffic per broker.

```mermaid
sequenceDiagram
  participant BR as Broker system
  participant API as Quote API
  participant SB as Service Bus
  participant ORC as Durable orchestration
  participant UW as 30 underwriters
  BR->>API: POST quote-requests with Idempotency-Key
  API->>SB: enqueue operation id via outbox
  API-->>BR: 202 Accepted with Location and Retry-After
  SB->>ORC: start instance for operation id
  ORC->>UW: fan out, each with its own deadline
  UW-->>ORC: quotes arrive over 2 to 5 minutes
  BR->>API: GET status
  API-->>BR: 200 Running, 18 of 30 quotes
  ORC->>API: mark Succeeded, partial set allowed
  API-->>BR: signed webhook quote.completed
  BR->>API: GET status
  API-->>BR: 303 See Other to the quote
```

**3. Key trade-offs**

- **Client work.** Brokers must store keys, poll or receive webhooks, and follow a 303. Integrations built with low-code tools may handle 202 differently, so test them.
- **More moving parts:** an outbox, a queue, an orchestration and a results store, each with its own data retention.
- **Partial results** need business rules. What is the smallest number of quotes worth showing? Does a late underwriter change a finished comparison?

#### Follow-up question and quick answer

> **Follow-up:** A broker asks for status every second and ignores `Retry-After`. How do you protect the status endpoint?
>
> **Quick answer:** Serve status from a cache or read model, not from the orchestration store. Limit the rate per broker, return 429 with `Retry-After`, and move heavy pollers to webhooks.

> 🔗 **Go deeper:** [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) · [Timeouts and deadlines](#services-resilience/h-timeouts-and-deadlines)

### Q500. Streaming 2 GB uploads instead of IFormFile

> **Scenario.** A document management API accepts uploads up to 2 GB through `IFormFile`. With 40 uploads at once, instances fill temporary disk and memory, and other endpoints stall. How do you stream uploads all the way, set size limits and backpressure, and when do you send uploads straight to Blob Storage?

> **The idea:** `IFormFile` collects the whole file before your code runs. **Streaming** reads it in pieces as it arrives.

#### Architectural answer

**1. Root cause / core challenge**

`IFormFile` is buffered model binding. That means the whole file arrives on the instance before your code runs.

- **The disk.** Learn says any buffered file over 64 KB is moved to a temporary file in `ASPNETCORE_TEMP`, or the user's temp folder. 40 uploads of 2 GB at once is up to 80 GB of temporary files, on disks shared with logs and the app.
- **The limits were raised for every endpoint.** Kestrel's default body limit is 30,000,000 bytes, about 28.6 MB. `MultipartBodyLengthLimit` defaults to 128 MB. To accept 2 GB, someone raised both. Now every endpoint accepts 2 GB bodies.
- **The memory.** Code that then copies the file into a `MemoryStream` or `byte[]` puts gigabytes on the large object heap ([Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads)). A single `byte[]` or `MemoryStream` cannot even hold a full 2 GiB file.
- **Why other endpoints stall.** Disk I/O fills up, and gen2 memory clean-ups pause every request on the instance. Learn warns that a site that buffers too many uploads "crashes when it runs out of memory or disk space."

How to prove it:

- Disk use on the temp path rises with the number of uploads at once.
- `dotnet-counters` shows LOH size and gen2 count rising.
- The p95 of unrelated endpoints follows the number of uploads, not their own traffic.

**2. Production architectural fix**

1. **Reduce the harm now.**
   - Put a concurrency limiter on the upload endpoint, for example 4 per instance (illustrative) with `QueueLimit = 0`. Reject with 503 and `Retry-After`.
   - Restore Kestrel's global `MaxRequestBodySize`, and raise it only on the upload route.
2. **Stream through the API.** Remove `IFormFile`.
   - The simplest contract is `PUT` with `application/octet-stream`. If you must keep multipart (form upload format), use `MultipartReader` with form model binding turned off, as Learn shows.
   - Raise the limit for that request through `IHttpMaxRequestBodySizeFeature` before reading, after checking `IsReadOnly`. Reject a too-large `Content-Length` with 413 at the start.
   - Pass `Request.Body` straight into `BlockBlobClient.UploadAsync`. Then memory use depends on block size × parallel blocks, not on file size.
   - **Backpressure** (slowing the sender) happens naturally. Kestrel reads only as fast as Blob Storage accepts, and TCP flow control slows the client. Keep `MinRequestBodyDataRate`, so stalled clients are cut off.
3. **Send large files straight to Blob Storage.** Do this when files are large (for example over 100 MB, illustrative) and clients can use the Storage SDK. You also must not need to change the bytes on the way.
   - `POST /uploads` checks the user's permission, creates a Pending document record and returns a **user delegation SAS** (signed, limited link). It is for one blob name in a quarantine (holding) container. It allows create and write only and expires quickly. The delegation key itself lasts at most 7 days.
   - The client uploads in blocks, in parallel, and can resume. The API never touches the bytes.
4. **Finish the process.**
   - Subscribe Event Grid to `BlobCreated`, filtered on the commit API ([Q270](#sa-m06/h-q270-data-lake-blobcreated-events-before-files-are-committed)).
   - Turn on **Defender for Storage on-upload malware scanning**. Learn says it starts on `BlobCreated` and reports through index tags and Event Grid.
   - Move clean files to the live container and mark the document Available.
5. **Safety rules.** Limits per tenant, a lifecycle rule to delete abandoned quarantine blobs, and alerts on temp disk use and on 413/503 rates.

```csharp
// Shape only: check Azure.Storage.Blobs names in the current docs
app.MapPut("/documents/{id:guid}/content", async (Guid id, HttpContext ctx,
    BlobContainerClient quarantine, CancellationToken ct) =>
{
    const long Max = 2L * 1024 * 1024 * 1024;
    var limit = ctx.Features.Get<IHttpMaxRequestBodySizeFeature>();
    if (limit is { IsReadOnly: false }) limit.MaxRequestBodySize = Max;
    if (ctx.Request.ContentLength is not long len) return Results.StatusCode(411);
    if (len > Max) return Results.StatusCode(413);

    await quarantine.GetBlockBlobClient(id.ToString()).UploadAsync(ctx.Request.Body,
        new BlobUploadOptions { TransferOptions = new StorageTransferOptions
            { MaximumTransferSize = 8 * 1024 * 1024, MaximumConcurrency = 2 } }, ct);
    return Results.Accepted($"/documents/{id}");
}).RequireRateLimiting("uploads");
```

**3. Key trade-offs**

| Approach | Gain | Cost |
| --- | --- | --- |
| Streaming through the API | One contract, checks and hashing on the way, private storage | The API still carries every byte and holds connections for minutes |
| Direct to Blob with SAS | Instances never see the bytes, and uploads can resume | Clients must be able to reach storage, you need CORS, and scanning happens later |
| Scanning later (asynchronous) | No scanner to run | Documents stay Pending until scanned. Learn notes scan time varies with size and load |

Keep small files, for example under 10 MB (illustrative), on the streaming endpoint.

#### Follow-up question and quick answer

> **Follow-up:** The compliance team says storage must have no public endpoint. Does direct-to-Blob upload still work?
>
> **Quick answer:** Only for clients that can reach a private endpoint, such as internal users over VPN or ExpressRoute. For internet clients, keep the streaming API with a private path to storage, and use the concurrency limiter and the per-route size limit to protect it.

> 🔗 **Go deeper:** [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding) · [Worked estimate 2: video uploads, storage and egress](#sd-numbers/h-worked-estimate-2-video-uploads-storage-and-egress)


> **Module 10 is complete, and so is Index Part 2.** The answers continue in [Module 11 answers · Caching and Distributed State Management](#sa-m11).

## Summary

- Check the SQL and the number of round trips before blaming the library.
- Keep contexts short, transactions small and connections reused correctly.
- Make access checks safe by default, and verify every key you limit or cache by.
- Never let caller data choose types, SQL text or cache behaviour freely.
- For live and large data, limit queues and stream instead of buffering.

## Next steps

- [Module 11 answers, caching and distributed state](#sa-m11)
- [Index Part 2, Modules 6 to 10](#sa-index-2)
- [Saga, outbox, cache-aside and claim check](#arch-data-workflow-patterns)

## Sources

- [EF Core: Single vs. split queries](https://learn.microsoft.com/en-us/ef/core/querying/single-split-queries)
- [EF Core: Lazy loading of related data](https://learn.microsoft.com/en-us/ef/core/querying/related-data/lazy)
- [EF Core: Efficient querying](https://learn.microsoft.com/en-us/ef/core/performance/efficient-querying)
- [EF Core: Tracking vs. no-tracking queries](https://learn.microsoft.com/en-us/ef/core/querying/tracking)
- [EF Core: Related data and serialization](https://learn.microsoft.com/en-us/ef/core/querying/related-data/serialization)
- [EF Core: Logging, events and interception overview](https://learn.microsoft.com/en-us/ef/core/logging-events-diagnostics/)
- [EF Core: Performance diagnosis](https://learn.microsoft.com/en-us/ef/core/performance/performance-diagnosis)
- [EF Core: Metrics](https://learn.microsoft.com/en-us/ef/core/logging-events-diagnostics/metrics)
- [EF Core: Advanced performance topics (compiled queries)](https://learn.microsoft.com/en-us/ef/core/performance/advanced-performance-topics)
- [EF Core: Connection resiliency and execution strategies](https://learn.microsoft.com/en-us/ef/core/miscellaneous/connection-resiliency)
- [What's new in EF Core 10](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/whatsnew)
- [What's new in EF Core 8 (lazy loading for no-tracking queries)](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-8.0/whatsnew)
- [API: CoreEventId.NavigationLazyLoading](https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.diagnostics.coreeventid.navigationlazyloading)
- [API: WarningsConfigurationBuilder.Throw](https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.diagnostics.warningsconfigurationbuilder.throw)
- [API: RelationalEventId.MultipleCollectionIncludeWarning](https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.diagnostics.relationaleventid.multiplecollectionincludewarning)
- [API: ToQueryString](https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.entityframeworkqueryableextensions.toquerystring)
- [API: ChangeTracker.LazyLoadingEnabled](https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.changetracking.changetracker.lazyloadingenabled)
- [ADO.NET: Snapshot isolation in SQL Server](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/sql/snapshot-isolation-in-sql-server)
- [SET TRANSACTION ISOLATION LEVEL (RCSI default on Azure SQL Database)](https://learn.microsoft.com/en-us/sql/t-sql/statements/set-transaction-isolation-level-transact-sql)
- [.NET runtime metrics](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-runtime)
- [System.Text.Json: preserve references and ignore cycles](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/preserve-references)
- [ASP.NET Core minimal API tutorial (prevent over-posting with DTOs)](https://learn.microsoft.com/en-us/aspnet/core/tutorials/min-web-api)
- [EF Core NativeAOT support and precompiled queries (experimental)](https://learn.microsoft.com/en-us/ef/core/performance/nativeaot-and-precompiled-queries)
- [EF Core MSBuild tasks](https://learn.microsoft.com/en-us/ef/core/cli/msbuild)
- [What's new in EF Core 9 (auto-compiled models, EF.Parameter, EF.Constant)](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-9.0/whatsnew)
- [EF Core issue 24897: compiled model and query filters](https://github.com/dotnet/efcore/issues/24897)
- [EF Core SQL queries (FromSql, FromSqlRaw, dynamic SQL)](https://learn.microsoft.com/en-us/ef/core/querying/sql-queries)
- [EF Core transactions](https://learn.microsoft.com/en-us/ef/core/saving/transactions)
- [SqlClient connection pooling](https://learn.microsoft.com/en-us/sql/connect/ado-net/sql-server-connection-pooling)
- [SqlClient event counters](https://learn.microsoft.com/en-us/sql/connect/ado-net/event-counters)
- [sp_set_session_context](https://learn.microsoft.com/en-us/sql/relational-databases/system-stored-procedures/sp-set-session-context-transact-sql)
- [Defender for SQL alerts (SQL injection)](https://learn.microsoft.com/en-us/azure/defender-for-cloud/alerts-sql-database-and-azure-synapse-analytics)
- [Azure Container Apps health probes](https://learn.microsoft.com/en-us/azure/container-apps/health-probes)
- [ASP.NET Core hosted services](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/host/hosted-services)
- [Build resilient HTTP apps (standard resilience handler)](https://learn.microsoft.com/en-us/dotnet/core/resilience/http-resilience)
- [SqlClient diagnostic counters](https://learn.microsoft.com/en-us/sql/connect/ado-net/diagnostic-counters)
- [USE (Transact-SQL), error 40508 on Azure SQL Database](https://learn.microsoft.com/en-us/sql/t-sql/language-elements/use-transact-sql)
- [T-SQL differences: Azure SQL Database vs SQL Server](https://learn.microsoft.com/en-us/azure/azure-sql/database/transact-sql-tsql-differences-sql-server)
- [Multitenant SaaS tenancy patterns (Azure SQL)](https://learn.microsoft.com/en-us/azure/azure-sql/database/saas-tenancy-app-design-patterns)
- [Data-dependent routing (Elastic Database client library)](https://learn.microsoft.com/en-us/azure/azure-sql/database/elastic-scale-data-dependent-routing)
- [EF Core SQL Server provider (UseAzureSql resiliency)](https://learn.microsoft.com/en-us/ef/core/providers/sql-server/)
- [EnableRetryOnFailure API reference (defaults)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.infrastructure.sqlserverdbcontextoptionsbuilder.enableretryonfailure?view=efcore-10.0)
- [DbContext lifetime, configuration and threading](https://learn.microsoft.com/en-us/ef/core/dbcontext-configuration/)
- [ASP.NET Core dependency injection (EF context lifetimes)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/dependency-injection)
- [AddDbContextPool API reference (remarks)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.dependencyinjection.entityframeworkservicecollectionextensions.adddbcontextpool?view=efcore-10.0)
- [HttpClient guidelines for .NET](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines)
- [Use IHttpClientFactory](https://learn.microsoft.com/en-us/dotnet/core/extensions/httpclient-factory)
- [SocketsHttpHandler.PooledConnectionIdleTimeout](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.pooledconnectionidletimeout?view=net-10.0)
- [SocketsHttpHandler.MaxConnectionsPerServer](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.maxconnectionsperserver?view=net-10.0)
- [System.Net built-in metrics](https://learn.microsoft.com/en-us/dotnet/core/diagnostics/built-in-metrics-system-net)
- [HTTP requests with IHttpClientFactory in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/http-requests?view=aspnetcore-10.0)
- [SocketsHttpHandler.PooledConnectionLifetime](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.pooledconnectionlifetime)
- [System.Transactions integration with SQL Server](https://learn.microsoft.com/en-us/sql/connect/ado-net/system-transactions-integration-with-sql-server)
- [SqlConnection.BeginTransaction](https://learn.microsoft.com/en-us/dotnet/api/microsoft.data.sqlclient.sqlconnection.begintransaction)
- [Distributed transactions across cloud databases](https://learn.microsoft.com/en-us/azure/azure-sql/database/elastic-transactions-overview)
- [EF Core global query filters](https://learn.microsoft.com/en-us/ef/core/querying/filters)
- [Row-level security](https://learn.microsoft.com/en-us/sql/relational-databases/security/row-level-security)
- [EF Core efficient updating](https://learn.microsoft.com/en-us/ef/core/performance/efficient-updating)
- [Chatty I/O antipattern](https://learn.microsoft.com/en-us/azure/architecture/antipatterns/chatty-io/)
- [Azure SQL Database connectivity architecture](https://learn.microsoft.com/en-us/azure/azure-sql/database/connectivity-architecture)
- [Dependency tracking in Application Insights](https://learn.microsoft.com/en-us/azure/azure-monitor/app/dependencies)
- [EF Core 10: breaking changes](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/breaking-changes)
- [EF Core 11: what's new](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-11.0/whatsnew)
- [EF Core: applying migrations](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying)
- [EF Core SQL Server provider: vector search](https://learn.microsoft.com/en-us/ef/core/providers/sql-server/vector-search)
- [EF Core: logging with Microsoft.Extensions.Logging (sensitive data)](https://learn.microsoft.com/en-us/ef/core/logging-events-diagnostics/extensions-logging)
- [SQL: json data type](https://learn.microsoft.com/en-us/sql/t-sql/data-types/json-data-type)
- [SQL: CREATE JSON INDEX](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-json-index-transact-sql)
- [SQL: Index JSON data](https://learn.microsoft.com/en-us/sql/relational-databases/json/index-json-data)
- [SQL: vector data type](https://learn.microsoft.com/en-us/sql/t-sql/data-types/vector-data-type)
- [SQL: CREATE VECTOR INDEX](https://learn.microsoft.com/en-us/sql/t-sql/statements/create-vector-index-transact-sql)
- [SQL: VECTOR_SEARCH](https://learn.microsoft.com/en-us/sql/t-sql/functions/vector-search-transact-sql)
- [Azure AI Search: faceted navigation](https://learn.microsoft.com/en-us/azure/search/search-faceted-navigation)
- [Azure AI Search: hybrid search overview](https://learn.microsoft.com/en-us/azure/search/hybrid-search-overview)
- [Azure Monitor: manage personal data in Logs](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/personal-data-mgmt)
- [Azure Monitor: Delete Data API](https://learn.microsoft.com/en-us/azure/azure-monitor/logs/delete-log-data)
- [Azure Monitor: add, modify and filter OpenTelemetry](https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-add-modify)
- [ICO: personal data breaches, a guide](https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/personal-data-breaches-a-guide/)
- [SQL: accelerated database recovery](https://learn.microsoft.com/en-us/sql/relational-databases/accelerated-database-recovery-concepts)
- [IgnoreQueryFilters API overloads (EF Core 10)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.entityframeworkqueryableextensions.ignorequeryfilters?view=efcore-10.0)
- [EF Core multi-tenancy](https://learn.microsoft.com/en-us/ef/core/miscellaneous/multitenancy)
- [ASP.NET Core APIs overview: minimal APIs vs controllers](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/apis)
- [What's new in ASP.NET Core 10 (minimal API validation)](https://learn.microsoft.com/en-us/aspnet/core/release-notes/aspnetcore-10.0)
- [Require authenticated users: FallbackPolicy](https://learn.microsoft.com/en-us/aspnet/core/security/authorization/secure-data?view=aspnetcore-10.0)
- [ASP.NET Core support for Native AOT](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/native-aot?view=aspnetcore-10.0)
- [Request Delegate Generator for Native AOT](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/aot/request-delegate-generator/rdg?view=aspnetcore-10.0)
- [System.Text.Json source generation and disabling reflection defaults](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/source-generation)
- [Breaking change: PublishTrimmed disables reflection-based serialisation](https://learn.microsoft.com/en-us/dotnet/core/compatibility/serialization/8.0/publishtrimmed)
- [Native AOT deployment overview and limitations](https://learn.microsoft.com/en-us/dotnet/core/deploying/native-aot/)
- [Known trimming incompatibilities](https://learn.microsoft.com/en-us/dotnet/core/deploying/trimming/incompatibilities)
- [.NET container images (chiseled, -aot, -extra)](https://learn.microsoft.com/en-us/dotnet/core/docker/container-images)
- [ReadyToRun deployment overview](https://learn.microsoft.com/en-us/dotnet/core/deploying/ready-to-run)
- [ASP.NET Core output caching middleware](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/output?view=aspnetcore-10.0)
- [What's new in ASP.NET Core 8: Redis-based output caching](https://learn.microsoft.com/en-us/aspnet/core/release-notes/aspnetcore-8.0)
- [ASP.NET Core rate limiting middleware](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit?view=aspnetcore-10.0)
- [RateLimiterOptions.RejectionStatusCode (default 503)](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.ratelimiting.ratelimiteroptions.rejectionstatuscode)
- [QueueProcessingOrder enum](https://learn.microsoft.com/en-us/dotnet/api/system.threading.ratelimiting.queueprocessingorder)
- [RateLimitingMiddleware source (RequestAborted in queue wait)](https://github.com/dotnet/aspnetcore/blob/main/src/Middleware/RateLimiting/src/RateLimitingMiddleware.cs)
- [ASP.NET Core built-in HTTP metrics (rate limiting)](https://learn.microsoft.com/en-us/aspnet/core/metrics/http?view=aspnetcore-10.0)
- [Upload files in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/mvc/models/file-uploads?view=aspnetcore-10.0)
- [Valet Key pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/valet-key)
- [Azure Front Door caching](https://learn.microsoft.com/en-us/azure/frontdoor/front-door-caching)
- [API Management rate-limit-by-key policy](https://learn.microsoft.com/en-us/azure/api-management/rate-limit-by-key-policy)
- [Versions in Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/api-management-versions)
- [RFC 9745: The Deprecation HTTP response header field](https://www.rfc-editor.org/rfc/rfc9745.html)
- [RFC 8594: The Sunset HTTP header field](https://www.rfc-editor.org/rfc/rfc8594.html)
- [Asp.Versioning: version policies (ASP.NET Core)](https://dotnet.github.io/aspnet-api-versioning/aspnet-core/version-policies.html)
- [Asp.Versioning releases (10.0, Deprecation header, .NET 10)](https://github.com/dotnet/aspnet-api-versioning/releases)
- [HybridCache library in ASP.NET Core (stampede protection)](https://learn.microsoft.com/en-us/aspnet/core/performance/caching/hybrid?view=aspnetcore-10.0)
- [Microsoft identity platform access token claims (azp)](https://learn.microsoft.com/en-us/entra/identity-platform/access-token-claims-reference)
- [Compare gRPC services with HTTP APIs](https://learn.microsoft.com/en-us/aspnet/core/grpc/comparison)
- [Performance best practices with gRPC](https://learn.microsoft.com/en-us/aspnet/core/grpc/performance)
- [gRPC client-side load balancing](https://learn.microsoft.com/en-us/aspnet/core/grpc/loadbalancing)
- [gRPC JSON transcoding in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/grpc/json-transcoding)
- [Test gRPC services with gRPCurl and gRPCui](https://learn.microsoft.com/en-us/aspnet/core/grpc/test-tools)
- [Create gRPC services and methods (streaming, thread safety)](https://learn.microsoft.com/en-us/aspnet/core/grpc/services)
- [Import a gRPC API to Azure API Management](https://learn.microsoft.com/en-us/azure/api-management/grpc-api)
- [gRPC with Application Gateway for Containers](https://learn.microsoft.com/en-us/azure/application-gateway/for-containers/grpc)
- [Application Gateway components (HTTP/2 to backends)](https://learn.microsoft.com/en-us/azure/application-gateway/application-gateway-components)
- [Kestrel options and limits (HTTP/2 keep-alive pings)](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/servers/kestrel/options)
- [KestrelServerLimits.MaxResponseBufferSize](https://learn.microsoft.com/en-us/dotnet/api/microsoft.aspnetcore.server.kestrel.core.kestrelserverlimits.maxresponsebuffersize)
- [ASP.NET Core built-in metrics](https://learn.microsoft.com/en-us/aspnet/core/log-mon/metrics/built-in)
- [Kubernetes headless Services](https://kubernetes.io/docs/concepts/services-networking/service/#headless-services)
- [Migrate from Newtonsoft.Json to System.Text.Json](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/migrate-from-newtonsoft)
- [Instantiate and reuse JsonSerializerOptions](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/configure-options)
- [CA1869: Cache and reuse JsonSerializerOptions instances](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1869)
- [HttpJsonServiceExtensions.ConfigureHttpJsonOptions](https://learn.microsoft.com/en-us/dotnet/api/microsoft.extensions.dependencyinjection.httpjsonserviceextensions.configurehttpjsonoptions)
- [CA2326: Do not use TypeNameHandling values other than None](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2326)
- [Newtonsoft.Json TypeNameHandling enumeration](https://www.newtonsoft.com/json/help/html/T_Newtonsoft_Json_TypeNameHandling.htm)
- [System.Text.Json polymorphism](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/polymorphism)
- [System.Text.Json: customise property names and enums as strings](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/customize-properties)
- [Microsoft Azure REST API guidelines (extensible enums)](https://github.com/microsoft/api-guidelines/blob/vNext/azure/Guidelines.md)
- [Azure SDK .NET guidelines (readonly struct extensible enums)](https://azure.github.io/azure-sdk/dotnet_introduction.html)
- [openapi-generator Java generator options (enumUnknownDefaultCase)](https://github.com/OpenAPITools/openapi-generator/blob/master/docs/generators/java.md)
- [Use Utf8JsonReader](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/use-utf8jsonreader)
- [System.Text.Json source-generation modes](https://learn.microsoft.com/en-us/dotnet/standard/serialization/system-text-json/source-generation-modes)
- [System.Formats.Cbor namespace](https://learn.microsoft.com/en-us/dotnet/api/system.formats.cbor)
- [IoT Hub quotas and throttling](https://learn.microsoft.com/en-us/azure/iot-hub/iot-hub-devguide-quotas-throttling)
- [ASP.NET Core SignalR hosting and scaling](https://learn.microsoft.com/en-us/aspnet/core/signalr/scale?view=aspnetcore-10.0)
- [Publish an ASP.NET Core SignalR app to App Service](https://learn.microsoft.com/en-us/aspnet/core/signalr/publish-to-azure-web-app?view=aspnetcore-10.0)
- [ASP.NET Core SignalR connection troubleshooting](https://learn.microsoft.com/en-us/aspnet/core/signalr/troubleshoot?view=aspnetcore-10.0)
- [Azure SignalR Service graceful shutdown](https://learn.microsoft.com/en-us/azure/azure-signalr/server-graceful-shutdown)
- [Azure SignalR Service service modes](https://learn.microsoft.com/en-us/azure/azure-signalr/concept-service-mode)
- [Azure SignalR Service upstream endpoints](https://learn.microsoft.com/en-us/azure/azure-signalr/concept-upstream)
- [Azure SignalR Service FAQ](https://learn.microsoft.com/en-us/azure/azure-signalr/signalr-resource-faq)
- [Azure SignalR Service messages and connections (billing)](https://learn.microsoft.com/en-us/azure/azure-signalr/signalr-concept-messages-and-connections)
- [Azure Functions development with Azure SignalR Service (serverless)](https://learn.microsoft.com/en-us/azure/azure-signalr/signalr-concept-serverless-development-config)
- [Azure Functions SignalR Service trigger binding](https://learn.microsoft.com/en-us/azure/azure-functions/functions-bindings-signalr-service-trigger)
- [Azure SignalR Service performance guide](https://learn.microsoft.com/azure/azure-signalr/signalr-concept-performance)
- [Azure SignalR Service and Web PubSub limits](https://learn.microsoft.com/azure/azure-resource-manager/management/azure-subscription-service-limits#azure-signalr-service-limits)
- [Azure SignalR Service internals](https://learn.microsoft.com/azure/azure-signalr/signalr-concept-internals)
- [Azure SignalR Service client negotiation](https://learn.microsoft.com/azure/azure-signalr/signalr-concept-client-negotiation)
- [Azure SignalR Service troubleshooting guide](https://learn.microsoft.com/azure/azure-signalr/signalr-howto-troubleshoot-guide)
- [Security considerations in ASP.NET Core SignalR](https://learn.microsoft.com/aspnet/core/signalr/security)
- [SignalR authentication and authorization](https://learn.microsoft.com/aspnet/core/signalr/authn-and-authz)
- [Application Gateway monitoring data reference](https://learn.microsoft.com/azure/application-gateway/monitor-application-gateway-reference)
- [AGWAccessLogs table reference](https://learn.microsoft.com/azure/azure-monitor/reference/tables/agwaccesslogs)
- [Tables that support DCR transformations](https://learn.microsoft.com/azure/azure-monitor/logs/tables-feature-support)
- [OpenTelemetry ASP.NET Core instrumentation README (query redaction)](https://github.com/open-telemetry/opentelemetry-dotnet-contrib/blob/main/src/OpenTelemetry.Instrumentation.AspNetCore/README.md)
- [Web PubSub WebSocket client protocols](https://learn.microsoft.com/azure/azure-web-pubsub/concept-client-protocols)
- [Web PubSub for Socket.IO internals](https://learn.microsoft.com/azure/azure-web-pubsub/socketio-service-internal)
- [Minimal API responses: TypedResults.ServerSentEvents](https://learn.microsoft.com/aspnet/core/fundamentals/minimal-apis/responses)
- [MDN: Using server-sent events (connection limit)](https://developer.mozilla.org/docs/Web/API/Server-sent_events/Using_server-sent_events)
- [Asynchronous Request-Reply pattern](https://learn.microsoft.com/azure/architecture/patterns/async-request-reply)
- [Upload files in ASP.NET Core](https://learn.microsoft.com/aspnet/core/mvc/models/file-uploads)
- [Rate limiting middleware in ASP.NET Core](https://learn.microsoft.com/aspnet/core/performance/rate-limit)
- [Create a user delegation SAS](https://learn.microsoft.com/rest/api/storageservices/create-user-delegation-sas)
- [Defender for Storage on-upload malware scanning](https://learn.microsoft.com/azure/defender-for-cloud/on-upload-malware-scanning)
