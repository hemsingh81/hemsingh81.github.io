---
title: Module 10 answers · .NET Web APIs, Data Access & High-Throughput Services (Q451–Q500)
track: Solution Architect Interview Encyclopedia
date: 2026-12-11
summary: Full architectural answers to the Module 10 scenarios on EF Core query shape and change tracking, connection pooling and DbContext lifetimes, outbound HttpClient, Dapper and EF Core 10 migrations, minimal APIs and Native AOT, versioning, output caching and rate limiting, gRPC and serialisation, and SignalR and long-running work, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 10 of the [Solution Architect Interview Encyclopedia](#sa-index-2). The questions test whether you can keep a .NET 10 API fast and correct under real load: how EF Core turns LINQ into round trips; how database connections, `DbContext` instances and sockets are pooled; how to choose and evolve the data layer with Dapper, EF Core 10 and migrations; minimal APIs, Native AOT, versioning, output caching and rate limiting; gRPC, REST and serialisation; and SignalR, real-time fan-out and long-running requests.

**All 50 answers are here: Q451–Q500.** The titles are also listed in [Index Part 2](#sa-index-2/h-module-10-net-web-apis-data-access-high-throughput-services-q451-q500). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless), [Module 2 answers](#sa-m02) (AKS and containers), [Module 3 answers](#sa-m03) (cloud networking and hybrid), [Module 4 answers](#sa-m04) (edge, load balancing and API gateways), [Module 5 answers](#sa-m05) (microservices and distributed patterns), [Module 6 answers](#sa-m06) (messaging and event streaming), [Module 7 answers](#sa-m07) (GenAI, LLMs and RAG), [Module 8 answers](#sa-m08) (AI agents and Responsible AI) and [Module 9 answers](#sa-m09) (.NET runtime and concurrency).

Framework behaviour, defaults and API names were checked against Microsoft Learn and official .NET documentation in December 2026, and the pages relied on are listed under Sources. Defaults change between EF Core and ASP.NET Core versions: anything that could not be confirmed is marked "check the current docs", and code snippets marked "shape only" show the idea rather than a tested API call. All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## EF Core query shape, change tracking and compiled queries (Q451–Q459)

### Q451. Lazy-loading proxies turn a statement into 900 queries

> **Scenario.** A UK retail bank's statement API p95 jumps from 120 ms to 6 s for customers with many accounts after a refactor enabled lazy-loading proxies; Application Insights shows about 900 SQL calls per request. Walk me through finding every N+1 and fixing it without swinging into over-fetching.

#### Architectural answer

**1. Root cause / core challenge**

The refactor moved the decision about *when* to hit the database from the query to whoever touches a navigation property. With `UseLazyLoadingProxies`, every `virtual` navigation becomes a hidden query the first time it is read. A loop over accounts that reads `account.Product`, `account.Transactions` and `transaction.Merchant` issues one query per account per navigation. That is the N+1 problem, and Learn warns lazy loading is "particularly prone" to it.

Two details make it worse than "many small queries":

- **The calls are serial.** Rough arithmetic: 6 s ÷ 900 calls is about 6.7 ms per round trip, paid one after another.
- **Lazy loading is synchronous I/O.** The EF Core 8 release notes say there is no way to access a property asynchronously. Each request holds a pool thread for all 900 waits, so under load it also starves the thread pool, as in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool).

It scales with accounts, so only customers with many accounts suffer.

How to prove it and find every instance:

- **Application Insights.** Count SQL dependencies per `operation_Id`, then summarise p95 calls by `operation_Name`. Any endpoint whose call count grows with the size of the data has an N+1. The `type` label for SQL can differ between the classic SDK and the OpenTelemetry distro, so check yours.
- **EF Core events.** `CoreEventId.NavigationLazyLoading` fires every time a navigation is lazy-loaded. Log it at Debug in a test environment and you get the entity and navigation name for each one.
- **`TagWith`** on the main queries, so logged SQL maps back to the LINQ that produced it. **`ToQueryString()`** shows the SQL of the replacement query before you ship it.

**2. Production architectural fix**

1. **Contain by reverting the deployment, not by flipping the flag.** If you remove `UseLazyLoadingProxies` on its own, unloaded navigations come back null or empty. A statement that silently omits transactions is worse than a slow one.
2. **Make every lazy load fail loudly in tests.** Configure `ConfigureWarnings(w => w.Throw(CoreEventId.NavigationLazyLoading))` in the integration-test host. Learn says `Throw` raises an exception whenever the event occurs. Each failure gives you a stack trace to one N+1.
3. **Rewrite each read path as an explicit projection.** Select only the columns the statement prints, filter transactions to the statement period in the query, and nest collections as Account, then Transactions. Learn notes that nested collections at different levels do not create a cartesian product. If an endpoint needs two sibling collections, read [Q452](#sa-m10/h-q452-five-includes-and-a-cartesian-explosion) before you add a second `Include`.
4. **Avoid the over-fetch swing.** Don't replace lazy loading with `Include` on everything. That turns 900 small queries into one huge one. Project to the statement contract, page long histories, and never select BLOB or notes columns you don't render.
5. **Remove proxies once tests are green.** Turn lazy loading off globally. If a few back-office paths still need it, EF Core 8 and later let you switch it off per navigation with `EnableLazyLoading(false)`.
6. **Guardrails.** Add a `DbCommandInterceptor` that counts commands per request, with a test asserting a query budget per endpoint. Alert in Application Insights when p95 SQL calls per request for an operation goes above its budget.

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

- **Projections mean DTO code** for every read shape, and they are not tracked, so writes need their own path. That separation is the point, but it is more code.
- **One projected query versus several.** A single query is one round trip, but a busy customer's history can be large. Cap the period and page, or the fix creates its own memory problem.
- **The throw-on-lazy-load gate** will flag paths nobody owns. Budget a sprint to triage them rather than suppressing the event.

#### Follow-up question and quick answer

> **Follow-up:** Can't you keep lazy loading and just make the database faster, for example with a bigger Azure SQL tier?
>
> **Quick answer:** No. Each of the 900 calls is a separate round trip that blocks a thread, so latency is mostly network and wait time, not database CPU. A bigger tier shortens each query slightly but leaves the round-trip count and the thread blocking untouched. You have to remove round trips.

> 🔗 **Go deeper:** [Step 7: KQL queries for the war room](#services-observability/h-step-7-kql-queries-for-the-war-room) · [Reading execution plans](#db-execution-plans)

### Q452. Five Includes and a cartesian explosion

> **Scenario.** A logistics firm cured an N+1 by chaining five `Include` calls on its shipment query; now 400 shipments come back as 2.1 million rows, and API memory and database egress both spike. What is the cartesian explosion, and when do you choose split queries, projection or separate round trips?

#### Architectural answer

**1. Root cause / core challenge**

In single-query mode, EF Core loads related data with JOINs. When two or more collection navigations sit at the **same level**, the database returns their cross product. Learn's example is a blog with 10 posts and 10 contributors, which comes back as 100 rows. Learn calls this cartesian explosion.

The arithmetic here: 2.1 million ÷ 400 = 5,250 rows per shipment. That is a product, not a sum. Illustratively, 7 legs × 5 parcels × 5 documents × 6 tracking events × 5 charges = 5,250. The child data that actually exists is 7 + 5 + 5 + 6 + 5 = 28 rows per shipment. So the query ships about 190 times more rows than there is data. Every row also repeats the shipment's own columns, and Learn calls out data duplication when the principal has large columns.

The cost lands in three places:

- **Database egress and TempDB** for sorting the huge result.
- **API memory**, because every row is read and de-duplicated during materialisation.
- **Latency**, which grows with the product of the collection sizes, so a few large shipments dominate.

EF Core warns you. It logs `MultipleCollectionIncludeWarning` whenever a query loads multiple collections and no splitting behaviour is configured. Look for it in the logs from the deploy that fixed the N+1. Confirm with `ToQueryString()`: you will see four LEFT JOINs at the same level and an `ORDER BY` on every key.

**2. Production architectural fix**

1. **Ask what the screen needs.** A shipment list rarely needs every tracking event and every charge. It needs a status, a count, the latest event and a total. Project those as scalars, so the collections never leave the database:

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

2. **Use split queries for detail views that really need several collections.** `AsSplitQuery()` sends one SELECT for the shipments, then one for each collection. That is 6 queries and about 400 + 400 × 28 = 11,600 rows instead of 2.1 million. Apply it per query, not globally (see the follow-up).
3. **Use separate round trips when the collections have different lifetimes or filters.** Examples are charges from a billing cache, documents loaded only when a tab opens, or tracking events paged on their own. Load the page of shipment IDs, then query each collection with `WHERE ShipmentId IN (...)`. EF Core 10 translates a parameterised collection into separate scalar parameters, padded to limit plan-cache churn.
4. **Page before you join.** `Take(50)` with keyset paging bounds the outer rows. Without it, every strategy is still unbounded.
5. **Guardrail.** Make the warning throw, as in the snippet, so the next unconfigured multi-collection query fails in CI. Track rows read per request and response size in Application Insights.

**3. Key trade-offs**

| Strategy | Wins when | Costs |
| --- | --- | --- |
| Single query | One collection, or reference navigations only, or the database is far away | Explodes with sibling collections; repeats wide principal columns |
| Split query | A detail view needs several sibling collections | One round trip per collection; results buffered unless MARS is on; no cross-query consistency |
| Projection | List and read endpoints | DTOs to maintain; results not tracked |
| Separate round trips | Collections with their own filters, paging or cache | More code; you own the ordering and consistency |

#### Follow-up question and quick answer

> **Follow-up:** Why not set split queries as the default for the whole context and be done with it?
>
> **Quick answer:** A global default makes every multi-collection read several statements, and Learn says there is no consistency guarantee across them unless you wrap them in a serializable or snapshot transaction. That turns a performance fix into a correctness risk on every aggregate with invariants, as in [Q453](#sa-m10/h-q453-split-queries-tear-order-totals-during-an-on-sale). Choose per query, and make the warning throw so nobody forgets.

> 🔗 **Go deeper:** [Scaling the data tier: where the real limits live](#services-scale/h-scaling-the-data-tier-where-the-real-limits-live) · [Reading execution plans](#db-execution-plans)

### Q453. Split queries tear order totals during an on-sale

> **Scenario.** A ticketing marketplace turned on split queries globally to stop cartesian explosions; during an on-sale, about 1 in 5,000 order screens shows line items that do not add up to the order header's total. What consistency hazard did split queries introduce, and how do you contain it without reverting?

#### Architectural answer

**1. Root cause / core challenge**

A split query is several SQL statements, not one. The header SELECT runs, EF buffers its results, and then the lines SELECT runs on the next round trip. Learn is explicit: most databases guarantee consistency for a single query, but "no such guarantees exist for multiple queries". If data changes between them, the result can be inconsistent. You can mitigate this with a serializable or snapshot transaction.

During an on-sale, orders change constantly. Seat holds expire, fees are recalculated and lines are added or released. If one of those writes commits between the two statements, the screen pairs a header from one moment with lines from another. The writes themselves are atomic, so the data in the database is correct; only the read is torn. The window is one round trip plus the time to buffer the first result. It widens under load, so the rate rises during on-sales.

**Read committed snapshot doesn't save you.** RCSI is on by default in Azure SQL Database, but it gives **statement-level** consistency: each SELECT sees data as of its own start. Only `SNAPSHOT` isolation gives one point in time for the whole transaction.

EF Core 10 fixed a different split-query bug (inconsistent ordering with `Skip`/`Take`), not this one.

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

- Log the header's `rowversion` with both reads. On torn screens it changes between the two dependency timestamps in Application Insights.
- Reproduce it with an integration test that commits a line change from a second connection between the two statements.

**2. Production architectural fix**

1. **Contain the order paths now with `AsSingleQuery()`.** Header plus lines is a single collection, so it cannot explode. Learn confirms that a per-query operator overrides the global default. If the screen also shows payments, project the payments summary as scalars instead of adding a second collection.
2. **Where a multi-collection split read must stay, run it in a snapshot transaction.** Wrap it in the execution strategy, because a retrying strategy rejects user-initiated transactions otherwise. Snapshot needs `ALLOW_SNAPSHOT_ISOLATION ON`. Check `snapshot_isolation_state_desc` in `sys.databases` rather than assuming it. A read-only snapshot transaction does not hit update conflicts (error 3960 is for writes), but it holds row versions for its duration, so keep it short.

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

3. **Make the invariant checkable.** Every write to lines must also update the header's `rowversion` in the same transaction. On read, re-check the version, or recompute the total from the lines. If they disagree, retry the read once.
4. **Keep the global split default** for catalogue and reporting paths, where torn reads are harmless. Give each aggregate with invariants (orders, invoices, refunds) a reviewed consistent-read helper.
5. **Guardrails.** Emit a `order_total_mismatch` metric from the API whenever lines don't sum to the total, and alert on any non-zero value. Keep the concurrent-writer test in CI. Confirm nothing was charged from a torn screen: price from the server-side order, never from what was displayed.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| `AsSingleQuery` on order paths | One statement, consistent by construction | Re-explodes if someone adds a sibling collection |
| Snapshot transaction | Keeps split, one point in time | Version-store growth; needs the database option; execution-strategy plumbing |
| Serializable | Consistent | Range locks block checkout writers mid-on-sale; wrong here |
| Version check and retry | Detects any torn read | Extra read and code; still needs a fallback |

#### Follow-up question and quick answer

> **Follow-up:** RCSI is already on in Azure SQL Database. Isn't that a snapshot?
>
> **Quick answer:** It is a snapshot per statement, not per transaction. Under RCSI each SELECT sees committed data as of its own start, so two SELECTs can see two different moments. Only `SNAPSHOT` isolation, which needs `ALLOW_SNAPSHOT_ISOLATION`, pins every statement in the transaction to the moment it began.

> 🔗 **Go deeper:** [RCSI and snapshot isolation: reading old versions](#db-concurrency/h-rcsi-and-snapshot-isolation-reading-old-versions) · [.NET: explicit isolation and safe retries](#db-concurrency/h-8-net-explicit-isolation-and-safe-retries) · [Isolation levels are not consistency models](#sd-consistency/h-isolation-levels-are-not-consistency-models)

### Q454. Fifty thousand tracked entities to build DTOs

> **Scenario.** A telecom's customer-search endpoint loads 50,000 tracked entities per request only to map them into DTOs; the API allocates 1.8 GB a minute and runs at 85% CPU while Azure SQL sits at 20%. Where is the real cost, and which tracking and projection changes do you make?

#### Architectural answer

**1. Root cause / core challenge**

The database has finished its work; the API is doing everything else. With Azure SQL at 20% and the API at 85% CPU, the cost is in materialisation and change tracking, then mapping and serialisation. Learn lists what a tracking query adds for every row:

- **An identity-map lookup and insert.** EF keeps a dictionary of tracked instances and checks it for every row.
- **A snapshot of every entity.** It is kept for `SaveChanges` to compare against, which roughly doubles the memory per row and costs CPU to take.
- **Navigation fix-up** between the loaded entities.

Then the code throws all of it away to build DTOs. It also read every column, not just the ones the DTOs use.

Learn's own benchmarks show the direction. For 10 blogs with 20 posts each, no-tracking allocated about 233 KB against 380 KB tracked. In a second benchmark, projecting one column allocated about 252 KB against roughly 1.3 MB for loading full tracked entities. Scale that to 50,000 rows. 1.8 GB a minute is 30 MB a second. At an illustrative two searches a second, that is about 15 MB per request, or about 300 bytes per row. That is plausible for an entity, its snapshot and its tracking entry. Large arrays add to it: a `List<T>` of 50,000 references is about 400 KB, above the 85,000-byte large object heap threshold, so it adds LOH churn too, as in [Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads).

The bigger question is why a search returns 50,000 rows at all. No user reads 50,000 customers.

To prove it:

- Run `dotnet-counters monitor --counters System.Runtime,Microsoft.EntityFrameworkCore -p <PID>` under load. Watch the rate of `dotnet.gc.heap.total_allocated`, `dotnet.gc.collections` by generation, and queries per second.
- Run `dotnet-trace` with an allocation-sampling profile. The top allocating types will be EF tracking entries and your entities, not SQL client buffers.
- In Application Insights, SQL dependency time is a small fraction of request time.

**2. Production architectural fix**

1. **Bound the result in the database.** Add `Take(pageSize)` with keyset paging and a maximum page size. Return a "more results" token instead of 50,000 rows. On its own this cuts allocations by orders of magnitude.
2. **Project straight to the DTO inside the query.** Learn says a projection that contains no entity instances is not tracked, and the SQL selects only the projected columns. This removes tracking, snapshots and the mapping pass in one step.
3. **Where you still need entities read-only, use `AsNoTracking()`.** If the graph repeats the same principal many times (thousands of customers on one tariff) and you want one shared instance, use `AsNoTrackingWithIdentityResolution()`. Learn says it uses a stand-alone change tracker that is discarded after enumeration, so it de-duplicates without tracking. It costs more than plain no-tracking, so use it only where duplicates matter.
4. **Make the read side no-tracking by default.** Register a query context with `UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking)`, and opt in with `AsTracking()` on the few paths that update.
5. **Stream if a full export is genuinely needed.** Move it to an async export job that uses `AsAsyncEnumerable()` and writes to Blob Storage, not to the search endpoint.
6. **Guardrails.** Add a BenchmarkDotNet test with `MemoryDiagnoser` on the search query and fail the build if bytes per call regress. Run a load test that records allocations per request. Alert on the Gen2 collection rate.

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

- **Paging changes the API contract.** Clients that relied on "all results" need a token and possibly a separate export path.
- **Projections are read models.** They can't be saved back. Keep writes on tracked entities, loaded by key.
- **Plain `AsNoTracking()`** duplicates repeated principals. That costs memory and, if code compares references, correctness. Identity resolution fixes that at some extra CPU.
- **Keyset paging** needs a stable, indexed sort key. Arbitrary user sorts need a supporting index or a search service.

#### Follow-up question and quick answer

> **Follow-up:** Would compiled queries bring the CPU down?
>
> **Quick answer:** Barely. Learn says compiled queries skip the query-cache lookup, which is negligible next to materialising and tracking 50,000 rows. Check the EF Core `compiled_query_cache_hits` and `compiled_query_cache_misses` metrics: if the hit rate is already close to 100%, compilation is not your cost. Shape and volume are.

> 🔗 **Go deeper:** [Scaling the data tier: where the real limits live](#services-scale/h-scaling-the-data-tier-where-the-real-limits-live) · [The four signals at a glance](#sre-pillars/h-the-four-signals-at-a-glance)

### Q455. Entities on the wire and a serialiser that queries

> **Scenario.** An e-learning platform returns EF Core entities straight from its endpoints; System.Text.Json walks lazy-loaded navigation properties while serialising, firing 3,000 queries per course page and occasionally throwing on a reference cycle. What is the root cause, and what contract do you put between the data model and the wire?

#### Architectural answer

**1. Root cause / core challenge**

There is no contract. The response shape is whatever the entity graph happens to be, and the serialiser has become the query planner.

- **The serialiser triggers the queries.** System.Text.Json reads every public property. On a lazy-loading proxy, reading `Course.Modules`, then `Module.Lessons`, then `Lesson.Author.Courses` runs a query for each. The `DbContext` is still alive while the response is written, so nothing stops it. Each load is synchronous I/O, and EF Core 8 notes say lazy loading has no async form. So a 3,000-query page also blocks a pool thread for 3,000 round trips, the pattern in [Q401](#sa-m09/h-q401-sync-over-async-starves-the-checkout-thread-pool).
- **Fix-up creates cycles.** EF Core links both ends of a relationship, so a lesson points back to its module and the module to its lessons. Learn shows System.Text.Json throwing "A possible object cycle was detected" for exactly this. It happens only occasionally because the cycle appears only when both ends have been loaded.
- **The wire leaks the schema.** Any new navigation or column ships to clients automatically. That includes internal fields such as instructor emails or grading keys. This is excessive data exposure, and renaming a column becomes a breaking API change.

To prove it, count SQL dependencies per request for the course endpoint in Application Insights. Then log `CoreEventId.NavigationLazyLoading`: the navigations it names will match the JSON property path the serialiser was walking.

**2. Production architectural fix**

1. **Contain.** On the affected endpoints, set `db.ChangeTracker.LazyLoadingEnabled = false` before returning. Learn says it defaults to `true` and controls whether navigations load on first access. The serialiser then writes only what was already loaded. Add `ReferenceHandler.IgnoreCycles` as a stopgap, knowing Learn lists its cost as silent loss of data.
2. **Define response contracts.** Create versioned records per endpoint, such as `CourseView`, `ModuleSummary` and `LessonLink`. Make them flat or shallow by design, with no back-references, so cycles can't exist. Learn's minimal API guidance lists the reasons for a DTO: prevent over-posting, hide properties clients shouldn't see, reduce payload size and flatten object graphs.
3. **Fill the contracts with a `Select` projection in the query,** not by mapping loaded entities. Learn says projections with no entity instances are not tracked and fetch only the needed columns. One or two statements replace 3,000.
4. **Separate input models too.** Bind requests to command DTOs, never to entities, so a client can't set `IsPublished` or `InstructorId` by adding a field.
5. **Turn off lazy loading globally** once the endpoints return contracts. Generate the contracts' serialisation metadata with a System.Text.Json source-generated context if you want trimming and lower start-up cost (shape only — check the current docs).
6. **Guardrails.**
   - Add an architecture test that fails if any endpoint's declared response type is in the EF model's entity namespace.
   - Make `NavigationLazyLoading` throw in the integration-test host.
   - Add a contract snapshot test so that changing a response is a reviewed diff.

```mermaid
flowchart LR
  A["EF Core entities<br/>persistence model"] -->|"Select projection<br/>in the query"| B["Response contracts<br/>versioned records"]
  B -->|"System.Text.Json<br/>no navigation walk"| C["HTTP response"]
  D["Request DTOs"] -->|"explicit mapping"| A
  A -.->|"blocked by<br/>architecture test"| C
```

**3. Key trade-offs**

- **More types.** Each endpoint has contracts and projections to maintain. That cost is the decoupling you want: the schema can change without breaking clients.
- **`ReferenceHandler.Preserve`** keeps cycles but writes `$id` and `$ref` metadata that most clients don't understand. **`IgnoreCycles`** writes `null` and loses data silently. Both treat the symptom and leave the 3,000 queries.
- **`[JsonIgnore]` on navigations** puts wire concerns on the persistence model, and it breaks the next time someone adds a navigation.
- **Shallow contracts** may need a second call for deep data. Offer explicit sub-resources rather than one giant graph.

#### Follow-up question and quick answer

> **Follow-up:** A team lead says DTOs are boilerplate; why not keep entities and set `ReferenceHandler.IgnoreCycles` globally?
>
> **Quick answer:** It stops the exception, but the serialiser still walks lazy navigations, so the 3,000 queries and the blocked threads remain. Learn also says it silently drops data. And the database schema stays your public API, including any column you add later. The DTO is the contract you version and review.

> 🔗 **Go deeper:** [Mass assignment and property-level authorisation](#sec-owasp-web-api/h-3-mass-assignment-and-property-level-authorisation) · [Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones)

### Q456. Compiled queries for six hot search queries

> **Scenario.** A travel-search API serving 4,000 RPS spends 30% of its CPU inside EF Core's query pipeline rather than waiting on SQL, concentrated in six hot queries. When do compiled queries pay off, what can they not express, and how would you prove the gain before rolling them out?

#### Architectural answer

**1. Root cause / core challenge**

"30% inside EF" is not one cost. It is several, and compiled queries remove only one of them. On every execution EF does three things:

- **Find the cached query.** EF caches compiled queries by tree shape. Learn says it must still compare your expression tree recursively against the cached trees before it can reuse one. That lookup, plus pulling out the parameters, is what a compiled query skips.
- **Translate the tree to SQL.** This only happens on a cache miss. If the hit rate is below 100%, you have a different problem: recompilation, as in [Q457](#sa-m10/h-q457-literal-constants-defeat-the-query-cache).
- **Materialise and track.** EF builds objects from rows and, for tracked queries, snapshots them. Compiled queries don't change this at all.

Learn's own benchmark shows the size of the saving: about 564 µs against 672 µs for one row, and 645 µs against 710 µs for ten. It is real but modest, shrinks as more rows come back, and grows with query complexity.

How to prove where the CPU goes:

- Run `dotnet counters monitor --counters Microsoft.EntityFrameworkCore`. The legacy Query Cache Hit Rate should be 100% under steady load. On EF Core 9 and later, the `Microsoft.EntityFrameworkCore` meter also exposes `compiled_query_cache_hits` and `compiled_query_cache_misses`.
- Take a CPU profile with `dotnet-trace` at peak and group the EF frames into three buckets: cache lookup and parameter extraction, materialisation, and change tracking. Compiled queries help only if the first bucket is large.

**2. Production architectural fix**

1. **Take the cheaper wins first.**
   - Use `AsNoTracking` or DTO projections on read-only search queries.
   - Turn on `AddDbContextPool`. Learn says pooling can have a decisive impact on high-performance, low-latency apps. Size `poolSize` (default 1024) to your concurrency.
   - Profile again before compiling anything.
2. **Compile only the six, if the lookup bucket is still large.** Hold each delegate in a `static readonly` field. Learn says the delegate is thread-safe and can run concurrently on different context instances.
3. **Know what compiled queries can't express.**
   - **One model only.** Compiled queries can't be used where instances of the same context type run different models.
   - **Simple scalar parameters only.** Learn says member or method access on instances isn't supported, so pass `route` and `day`, not a `search` object.
   - **No dynamic composition.** The shape is fixed when you compile it, so optional filters mean either a few fixed variants or no compiling.
   - **No composing afterwards.** The delegate returns results. Any `Where` or `OrderBy` you add after calling it runs in memory.
   - **Not precompiled queries.** EF 9 and 10 precompiled queries, generated as C# interceptors, are a different feature. Learn calls them highly experimental and not suited for production.
4. **Prove the gain in three steps.**
   - **Micro:** run a BenchmarkDotNet comparison per query on production-like data. Learn notes that it measures single-threaded performance, so it can't replace a load test.
   - **Macro:** run Azure Load Testing at 4,000 RPS, before and after, and compare CPU per 1,000 requests, p99 and the profile buckets.
   - **Canary:** enable it behind a feature flag on one replica and compare CPU per request with its peers.
5. **Guardrail.** Test that each compiled query returns the same rows as its LINQ twin, and track CPU per request as an SLO.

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
| No-tracking and projection | Removes snapshot and identity work | Must not be used where you later save changes |
| Context pooling | Context setup is paid once | State must be reset, and `OnConfiguring` runs only once |
| Compiled queries | Skips the cache lookup | A second query style to maintain, fixed shapes and scalar-only parameters |
| Precompiled queries | No start-up translation | Experimental: not for production today |

#### Follow-up question and quick answer

> **Follow-up:** The profile shows materialisation, not the cache lookup, as the biggest bucket. Do you move the six queries to Dapper?
>
> **Quick answer:** Possibly, but measure it the same way first. Project to slim DTOs with no tracking and re-profile, because most materialisation cost comes from wide entities. If raw mapping still dominates, move just those six read paths, keep EF for writes, and prove the gain with the same BenchmarkDotNet, load-test and canary sequence.

> 🔗 **Go deeper:** [Load testing with Azure Load Testing](#services-scale/h-7-load-testing-with-azure-load-testing)

### Q457. Literal constants defeat the query cache

> **Scenario.** A property portal builds its search predicate from 30 optional filters by composing expression trees with literal constants; EF Core's query cache almost never hits, translation runs on nearly every request, and CPU sits at 75%. The team proposes compiled queries everywhere. Why will that not help, and how do you restructure the query building?

#### Architectural answer

**1. Root cause / core challenge**

EF caches translated queries by expression-tree shape, and a constant node is part of that shape. With `Expression.Constant(minPrice)`, every price is a new tree: a cache miss and a full translation. Learn calls this "a frequent mistake when dynamically building expression trees".

The damage spreads in two directions:

- **Inside EF.** EF's internal `IMemoryCache` has a default size limit of 10240 and each compiled query counts as 10, so it holds about 1,000 entries. Learn warns that constant queries "continuously pollute" it, evicting reusable queries too.
- **In Azure SQL.** The literals go into the SQL text, so the server will likely compile a fresh plan for most statements, filling the plan cache with single-use plans.

Compiled queries won't help. Learn says they can't be used with dynamically built queries: a compiled delegate has one shape fixed at compile time, and 30 optional filters give up to 2^30 shapes. They also remove the cost of a cache **hit**, and this app's problem is that it misses.

To prove it:

- Watch the EF Core metrics (`microsoft.entityframeworkcore.compiled_query_cache_hits` and `..._misses` on EF Core 9 and later). The hit rate should reach 100% soon after start-up; here it stays near zero.
- Query Store shows thousands of `sys.query_store_query` rows sharing one `query_hash`.
- A CPU profile shows translation, not SQL wait, as the hot path.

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

1. **Use closures, not constants.** Apply each filter with an ordinary `Where` over a captured local. EF turns captured variables into parameters, so the value changes but the shape doesn't. Where you truly need the Expression API, use Learn's pattern: take the body of `() => value` instead of a constant node, or on EF 9 and later wrap the value in `EF.Parameter(...)`. Check either with the hit-rate metric.
2. **Apply filters in one fixed order.** The same set of active filters then always produces the same tree, so the shape count is the number of combinations users actually choose.
3. **Let EF 10 handle multi-selects.** On EF 10, `types.Contains(l.Type)` defaults to one scalar parameter per value, padded to cut down the number of distinct SQL texts. The SQL changes only with the list-size bucket. Don't wrap user-supplied lists in `EF.Constant`.
4. **Don't collapse everything into one catch-all predicate.** `(@p IS NULL OR col = @p)` for all 30 filters gives one EF shape, but it gives Azure SQL a single plan that suits nobody. A few hundred well-planned shapes beat one bad one.
5. **Resize last.** If real shapes still exceed about 1,000, raise the limit with `UseMemoryCache`.
6. **Guardrails.**
   - Add a unit test that runs the builder with two different values and asserts that `ToQueryString()` returns identical SQL.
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

- **Parameterised shapes** fix both caches, but a shape's one plan can be sniffed badly for skewed values. Watch Query Store.
- **A deliberate constant** (`EF.Constant`) on a low-cardinality filter, such as a yes/no flag, can give a better plan at the cost of a second shape.
- **A catch-all predicate** gives the fewest shapes and the worst plans. Use `OPTION (RECOMPILE)` only for rare, expensive searches.
- **A bigger EF cache** costs memory on every replica: a last step, not a fix.

#### Follow-up question and quick answer

> **Follow-up:** CPU drops to 30%, but Query Store now shows one search plan that is fast for most users and terrible for "any price in London". What now?
>
> **Quick answer:** That is parameter sniffing on a parameterised shape. Split the skewed case into its own shape, such as a separate branch when no price filter is set, or add `OPTION (RECOMPILE)` to just that rare shape. Force a known-good plan in Query Store while you fix the index.

> 🔗 **Go deeper:** [From SQL text to a cached plan](#db-execution-plans/h-from-sql-text-to-a-cached-plan) · [Parameter sniffing fixes, ranked](#db-execution-plans/h-parameter-sniffing-fixes-ranked)

### Q458. Fourteen-second model build on every new replica

> **Scenario.** A pensions provider's 900-entity EF Core model takes 14 s to build on the first request after every scale-out on Azure Container Apps, so the first customers on each new replica time out. Do you adopt a compiled model, precompiled queries or a warm-up probe, and what discipline does each impose on the build?

#### Architectural answer

**1. Root cause / core challenge**

Two facts collide.

- **EF builds the model lazily.** Learn says creating a `DbContext` doesn't initialise the model. The first query or `Add` does, so the first customer request pays the 14 seconds. Every first query shape then pays its translation cost on top.
- **The replica says it is ready too early.** If you enable ingress and don't define probes, Container Apps adds default startup, liveness and readiness probes, and all three are **TCP** checks on the ingress port. A TCP check passes as soon as Kestrel listens. So traffic arrives while the model is unbuilt, and a burst of first requests all queue behind the build.

This is an availability bug: the readiness signal doesn't reflect readiness. Model size explains why it takes 14 seconds. It doesn't explain why customers wait for it.

To prove it:

- Log the "Now listening" timestamp, then enable EF's model-building log and compare the two.
- In Application Insights, filter for requests in each replica's first 30 seconds. Their p99 jumps by about 14 seconds.
- Check the app's probe configuration in the portal. The probes are TCP.

**2. Production architectural fix**

1. **Now: a warm-up gate and real probes.** These need no build change.
   - Add an `IHostedService` that opens a scope and runs one cheap query for each context. That builds the model. It can also run each hot query once, which fills the query cache.
   - Learn says hosted services' `StartAsync` runs before the server starts, so Kestrel won't listen until warm-up finishes. [Q447](#sa-m09/h-q447-cache-warm-up-no-longer-blocks-start-up-in-net-10) explains why this belongs in `StartAsync`, not in a `BackgroundService`.
   - Replace the TCP probes with HTTP ones. Point readiness at `/healthz/ready`, which returns 503 until the warm-up flag is set.
   - Size the startup probe's `periodSeconds` times `failureThreshold` well above 14 seconds, so a slow start doesn't get the replica restarted.
2. **Then: a compiled model.** Learn recommends it for models with hundreds to thousands of entity types, and 900 fits.
   - Run `dotnet ef dbcontext optimize`. From EF 9, the compiled model is found automatically when it sits in the same assembly as the context.
   - Measure start-up before and after on the same SKU.
3. **Precompiled queries: not yet.** Learn calls NativeAOT and query precompilation highly experimental and advises against production use.
4. **Scale-out policy.** Even a warmed replica takes seconds to join. Set minimum replicas and scale thresholds so new replicas arrive before the existing ones saturate.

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
| Warm-up and HTTP probes | No customer pays the build | No build change. Keep the warm-up list and probe budget current. Scale-out is about 14 s slower to add capacity |
| Compiled model | Faster model initialisation | Learn says you must regenerate it whenever the model or its configuration changes, so add a CI step that runs `optimize` and fails on `git diff`. Learn lists global query filters, value converters that reference private methods, and custom `IModelCacheKeyFactory` as unsupported. Check soft-delete and tenant filters first |
| MSBuild auto-generation | No manual regeneration | Learn marks it experimental. `EFOptimizeContext` is EF 9 and 10 only and is removed in EF 11 |
| Precompiled queries | No start-up translation | Experimental. Any source change invalidates the interceptors, and dynamic queries aren't supported |

#### Follow-up question and quick answer

> **Follow-up:** The model uses a global soft-delete filter on 200 entities. Does that kill the compiled model?
>
> **Quick answer:** Learn's limitations list says compiled models don't support global query filters, and the EF issue to generate them is still open. So test it on a branch before you commit to anything. If it doesn't work, keep the warm-up gate, which already protects customers, and treat the compiled model as an optimisation for later, not a dependency.

> 🔗 **Go deeper:** [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness)

### Q459. Injected ORDER BY in a grants portal

> **Scenario.** A public-sector grants portal lets users sort results by any column, building the ORDER BY clause with string interpolation passed to `FromSqlRaw`; a penetration tester extracts other applicants' records. Why did the team's parameterised filters not protect them, and how do you support dynamic sorting safely?

#### Architectural answer

**1. Root cause / core challenge**

Parameters protect **values**. They can't stand in for identifiers or keywords. Learn says databases don't allow column names, or any other part of the schema, to be parameters. So the team parameterised the `WHERE` values correctly, then built the sort column and direction with C# string interpolation.

`FromSqlRaw` takes a plain `string`. The interpolation runs before EF ever sees the text, so whatever the user sends becomes SQL. `FromSql` and `FromSqlInterpolated` take a `FormattableString` and turn each hole into a `DbParameter`. Even they can't make an identifier safe, because a parameter in that position isn't valid SQL.

The `ORDER BY` clause accepts expressions, not just column names. An attacker who controls it can make the sort order depend on hidden data and read that data back a bit at a time. Depending on the driver and permissions, they may be able to do worse. The second fault was where isolation lived. "Only my applications" existed only in the query text, and the database login could read every applicant's rows.

To prove scope:

- Find `sort` values in App Service or Application Gateway logs that aren't real column keys.
- Check Azure SQL auditing for unusual statement shapes.
- Check whether Microsoft Defender for SQL raised SQL-injection alerts.
- Reconstruct which records were exposed. That feeds the data-protection response.

**2. Production architectural fix**

1. **Contain within hours.**
   - Hotfix the endpoint to reject any sort key outside the known set with 400.
   - Preserve the logs and involve the data protection officer. Exposed applicant data is a personal data breach, and UK GDPR's 72-hour notification clock may apply.
2. **Remove raw SQL from sorting.** Use LINQ with an allow-list that maps public sort keys to expressions. Make direction an enum, not a string. Always add `Id` as a tie-breaker so paging is stable.
3. **If raw SQL must stay,** for example a table-valued function, use `FromSql` with `{value}` holes for values, then compose `OrderBy` in LINQ on top. Learn shows that EF wraps your SQL as a subquery. If an identifier must appear in SQL text, take it from your allow-list. Never echo user text.
4. **Defence in depth in Azure SQL.**
   - Add row-level security on applicant rows, keyed on `SESSION_CONTEXT`. The app sets it with `sp_set_session_context` and `@read_only = 1`, so later SQL on that connection can't change it. An injected query then sees only the caller's rows.
   - Give the app login least privilege: no DDL and only the objects it needs.
5. **Guardrails.**
   - EF 10 ships an analyser that warns on concatenation inside raw SQL methods. Treat it as an error. Check whether it also catches your interpolation pattern.
   - Ban `FromSqlRaw` and `ExecuteSqlRaw` with a banned-API analyser, allowing reviewed exceptions only.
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

- **An allow-list** means product has to decide which columns are sortable. That is a feature: Learn warns that letting users pick any column can expose data or hit unindexed columns.
- **`EF.Property<object>(a, name)`** with an allow-listed name is shorter, but it weakens compile-time checking. Keep the allow-list either way.
- **Row-level security** adds a predicate to every query and needs testing for plan cost, but it is the control that holds when the app layer fails.
- **A WAF** can detect probing. It can't be the fix, because sort keys are legitimate free text to a WAF.

#### Follow-up question and quick answer

> **Follow-up:** Why not keep `FromSqlRaw` and wrap the column in `QUOTENAME`?
>
> **Quick answer:** Quoting stops a user breaking out of the identifier, but it still lets them sort by any column, including ones they shouldn't see or that have no index. An allow-list states the product's intent and is testable. Quoting is at best a second layer behind it.

> 🔗 **Go deeper:** [Injection: when data becomes code](#sec-owasp-web-api/h-4-injection-when-data-becomes-code)

## Connection pooling, DbContext lifetimes and outbound HTTP (Q460–Q467)

### Q460. Anti-cheat call inside a transaction drains the pool

> **Scenario.** A gaming studio's leaderboard API throws connection-pool timeouts at 1,500 RPS while Azure SQL shows 40% CPU and few active requests. Each request opens a transaction, then awaits a 300 ms anti-cheat API call before committing. Why is the pool, not the database, the bottleneck, and what do you change?

#### Architectural answer

**1. Root cause / core challenge**

A transaction lives on one physical connection, which can't go back to the pool until you commit or roll back. Normally EF opens a connection just before each operation and closes it straight afterwards, to keep it out of the pool as briefly as possible (Learn). An explicit transaction stops that: the request holds a pooled connection, and its locks, for the whole 300 ms in which the database does nothing.

Little's law gives the size of the problem. 1,500 requests a second times roughly 0.31 s of hold time is about 465 connections in use at once across the fleet. In SqlClient, `Max Pool Size` defaults to 100 per pool, per process. With, say, four replicas (illustrative) the ceiling is 400. Requests queue inside `OpenAsync`, and after `Connect Timeout` (15 s by default) they fail with pool timeouts.

Azure SQL looks healthy because the sessions are idle: sleeping with an open transaction, using no CPU and not counted as active requests. Their locks still block other writers to the same leaderboard rows, and anti-cheat tail latency makes it all worse.

To prove it:

- `dotnet-counters` on `Microsoft.Data.SqlClient.EventSource` shows `number-of-free-connections` at 0 and `active-soft-connects` pinned at about 100 per replica.
- `sys.dm_exec_sessions` shows hundreds of sessions with status `sleeping` and `open_transaction_count > 0`.
- Traces show the anti-cheat HTTP span inside the transaction.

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

1. **Mitigate.**
   - Put the anti-cheat client behind `IHttpClientFactory` with `AddStandardResilienceHandler`, and tighten it. Its defaults are a 10 s attempt timeout and a 30 s total timeout, with retries on all methods. That is far too loose for a 300 ms call on a hot path.
   - Scale out replicas as a stopgap (each brings its own pool), within your Azure SQL tier's session and worker limits.
   - Don't raise `Max Pool Size` first. Learn's pooling checklist says to confirm transactions finish promptly first. A bigger pool means more idle sessions holding more locks.
2. **Move the external call out of the transaction.** Call anti-cheat first, while holding no connection, then write the score in one short unit. A single `SaveChangesAsync` is already atomic, so you need no explicit transaction. Hold time falls from about 310 ms to a few milliseconds, so about 465 concurrent connections becomes a handful (illustrative).
3. **If the verdict can arrive later, make it asynchronous.**
   - In one short transaction, write the score as `Pending` plus an outbox row.
   - A worker reads the outbox, calls anti-cheat, and marks the score `Verified` or `Rejected` in a second short transaction.
   - The leaderboard shows only verified scores, and the API returns 202.
4. **Guardrails.**
   - Add a code-review and analyser rule: no outbound I/O while a `DbTransaction` or `TransactionScope` is open.
   - Emit a transaction-duration histogram and alert on its p99.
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

- **Check-then-write** allows a race if the player's state changes between check and write. Fine for a self-contained score; otherwise use an optimistic concurrency token.
- **Pending plus outbox** survives anti-cheat outages, but scores appear later, so players need a "verifying" state.
- **A bigger pool or more replicas** treats the symptom and still fails when anti-cheat slows.
- **Serializable isolation to cover the gap** would bring the lock problem back. Avoid it.

#### Follow-up question and quick answer

> **Follow-up:** Product insists the score and the anti-cheat verdict are atomic: no visible score without a verdict. Doesn't that force the transaction around the call?
>
> **Quick answer:** No. Atomic visibility is a state rule, not a lock. Store the score as `Pending`, let only `Verified` rows show on the leaderboard, and flip the state in a second short transaction when the verdict arrives. No reader ever sees an unverified score, and no connection waits on the network. The relay pitfalls are in [Q212](#sa-m05/h-q212-outbox-relay-polling-a-90-million-row-table).

> 🔗 **Go deeper:** [Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) · [The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) · [Blocking vs deadlock](#db-concurrency/h-blocking-vs-deadlock)

### Q461. Per-tenant connection strings fragment the pool

> **Scenario.** A SaaS analytics product gives each of its 3,000 tenants its own database and builds a connection string per tenant; every API instance holds thousands of idle connections, and each deploy triggers a login storm across 12 elastic pools. Explain pool fragmentation and redesign the connection strategy.

#### Architectural answer

**1. Root cause / core challenge**

Microsoft.Data.SqlClient keeps one pool per pool key, and the key is the exact connection string text plus the identity. Learn calls the result **pool fragmentation**: many small pools instead of a few reusable ones, and it lists "one connection string per customer, user, request, or database" as a cause. With 3,000 databases, each API process can hold up to 3,000 pools. Each pool keeps whatever it opened in its last burst until cleanup removes it (about four to eight minutes with the defaults, which Learn calls implementation behaviour). If someone set `Min Pool Size` above 0 to "warm" tenants, those connections never leave. Illustrative: 20 instances × 3,000 pools × 2 connections is 120,000 sessions spread over 12 elastic pools, almost all idle.

Pools are per process, so a new instance starts empty. A rolling deploy replaces every instance, and each one does a fresh login for every tenant it touches. If start-up warms all 3,000 tenants, the logins arrive in a synchronised wave. Learn also notes that `Pool Blocking Period=Auto` disables the blocking period for Azure SQL endpoints, so failed logins are retried at once unless your code bounds them.

You can't collapse the pools with `USE`: Azure SQL Database doesn't support switching databases that way (error 40508), and Learn warns against it anyway.

To prove it:

- SqlClient event counters `number-of-active-connection-pools` and `hard-connects`, per instance, before and after a deploy.
- `sys.dm_exec_sessions` per database, grouped by host name, shows mostly sleeping sessions.
- Each elastic pool's sessions metric jumps at every rollout.

**2. Production architectural fix**

1. **Stop the self-inflicted part.** Set `Min Pool Size=0` and remove eager warm-up. Build every string with `SqlConnectionStringBuilder` in one place, so keyword order can't add pools. Use managed identity through a SqlClient authentication mode or one stable `AccessTokenCallback`. Rotating `AccessToken` strings are part of the pool key and fragment it further.
2. **Shrink each instance's tenant set with cells.** Route each tenant to a cell of API instances aligned to its elastic pool, at the ingress or API Management, using a tenant-to-cell catalogue. 3,000 / 12 is about 250 databases per cell, so each instance holds about 250 pools instead of 3,000, a 12× cut.
3. **Consolidate the long tail.** Learn's hybrid sharded multitenant model keeps large tenants in their own databases and puts small ones together in shared databases, with a tenant ID column and row-level security. Pools then scale with databases, not tenants. Illustrative: 2,700 small tenants in 30 shared databases leaves 330 databases in total.
4. **Prune idle connections sooner.** On Microsoft.Data.SqlClient 7.1 or later you can opt in to `Connection Idle Timeout` (default 300 seconds, enforced only when the `UseLegacyIdleTimeoutBehavior` switch is `false`). Check the current docs before relying on it.
5. **Defuse the login storm.** Open connections lazily. Keep readiness probes off the tenant databases. Roll out one cell at a time with a small surge. Give connection retries a bound and jittered back-off, as Learn's cloud guidance asks.
6. **Guardrail.** Budget it: instances × pools per instance × average connections must stay under each elastic pool's session limit (check your tier's resource-limits page). Alert on pool count per instance and on hard connects per minute after a deploy.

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

- **Cells** add a routing catalogue and uneven load between cells. Rebalancing means moving tenants between pools as well as cells.
- **Shared databases** give up per-tenant restore and isolation. Row-level security and tenant-leading keys become mandatory, so offer dedicated databases as a paid tier.
- **`Min Pool Size=0`** makes each tenant's first request after idle pay a login. That's fine for analytics, and you can warm the top 50 tenants with jitter if needed.
- **Shorter idle timeouts** cause more hard connects. Tune them against the login rate, not only the session count.

#### Follow-up question and quick answer

> **Follow-up:** Doesn't the Elastic Database client library's data-dependent routing solve this?
>
> **Quick answer:** It solves finding the right database: `OpenConnectionForKey` looks up the shard map and opens a connection there. Learn says those connections still use normal pooling, so each database still has its own pool. It helps you build cells and move tenants, but it doesn't remove fragmentation.

> 🔗 **Go deeper:** [Retries done right](#services-resilience/h-retries-done-right) · [Multi-tenancy pattern choice](#services-interview-principal/h-q52-swiftbite-wants-to-offer-a-white-label-ordering-platform-to-restaurant-chains-which-multi-tenancy-pattern-would-you-choose)

### Q462. Retrying strategy rejects explicit transactions

> **Scenario.** A payments team enables EF Core's retrying execution strategy to survive Azure SQL failovers, and every endpoint that opens an explicit transaction starts throwing at once. Why do retrying strategies and user-initiated transactions clash, and how do you make a multi-step write retry safely as one unit?

#### Architectural answer

**1. Root cause / core challenge**

A retrying strategy retries one operation at a time. Learn says that with retries on, each query and each `SaveChangesAsync()` "will be retried as a unit". `BeginTransactionAsync()` makes your own, larger unit that EF can't replay, because it never saw the code between the statements: the reads, the branching, the balance check. So EF refuses to start, and every such endpoint fails on its first call with:

> InvalidOperationException: The configured execution strategy 'SqlServerRetryingExecutionStrategy' does not support user-initiated transactions. Use the execution strategy returned by 'DbContext.Database.CreateExecutionStrategy()' to execute all the operations in the transaction as a retriable unit.

It all broke at once because the strategy is set on the context options, for every endpoint. A switch from `UseSqlServer` to `UseAzureSql` (EF Core 9 and later) has the same effect, because Learn says that provider sets up connection resiliency automatically. The parameterless `EnableRetryOnFailure()` defaults to 6 retries and a 30-second maximum delay. Learn also notes that retries make EF buffer result sets, which costs memory on large queries.

The second danger shows up only after you fix the first. If the connection drops **during commit**, the outcome is unknown. By default, Learn says, the strategy retries "as if the transaction was rolled back". For a payment insert with a store-generated key, that is a double debit.

To prove it, grep for `BeginTransaction` and `TransactionScope`. Every hit is an endpoint in the error logs since the change.

**2. Production architectural fix**

1. **Wrap each unit in the strategy.** Call `db.Database.CreateExecutionStrategy()` and pass everything (begin, reads, writes, commit) as one delegate to `ExecuteAsync`. Learn shows this for both `BeginTransactionAsync` and ambient `TransactionScope`.
2. **Make the delegate replayable.** Create a fresh context inside it, as Learn's sample does, so no tracked state from a failed attempt survives. Re-read everything inside it. Never call the payment provider or publish messages from inside it.
3. **Make it idempotent across commit-unknown.** Give each payment a client-generated ID and idempotency key with a unique index ([Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit)). The delegate's first step checks whether an earlier attempt already committed. Learn's alternatives are `ExecuteInTransactionAsync` with a `verifySucceeded` check, or a transaction-tracking row.
4. **Move side effects to an outbox.** Write the outbox row in the same transaction and publish after commit.
5. **Retry in one layer only.** Don't stack SqlClient configurable retry, EF retries and Polly on the same call ([Q239](#sa-m05/h-q239-retry-amplification-across-five-layers)).
6. **Guardrails.** Put a single `ExecuteUnitAsync` helper in the data layer, and add an architecture test that bans `BeginTransaction` anywhere else. Run a failover drill in a test environment (check the current docs for the failover command) while a load test posts payments, then reconcile: no duplicates, no missing rows.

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

- **Replaying the whole unit** repeats every read and write. Keep units short, or a retry during a failover holds locks longer.
- **The idempotency check** costs one indexed read per payment. That is cheap insurance against commit-unknown.
- **`verifySucceeded`** fits single inserts. A key-based check at the start of the delegate also covers multi-step units.
- **Turning retries off** for these endpoints is simpler, but each failover then surfaces as errors, and clients must retry with the same idempotency key.

#### Follow-up question and quick answer

> **Follow-up:** Why not just catch the exception and retry the whole HTTP request from the client?
>
> **Quick answer:** That also works, but only if the request carries an idempotency key the server enforces, or commit-unknown double-charges anyway. Retrying in the server keeps failovers invisible to callers. The client retry stays as the outer safety net, with the same key.

> 🔗 **Go deeper:** [.NET: explicit isolation and safe retries](#db-concurrency/h-8-net-explicit-isolation-and-safe-retries) · [The transactional outbox](#services-resilience/h-the-transactional-outbox-the-dual-write-trap)

### Q463. Singleton rules cache captures a DbContext

> **Scenario.** A SaaS pricing API injects its `DbContext` into a singleton rules cache; under load it throws "a second operation was started on this context", serves prices hours out of date and grows 300 MB an hour. What is wrong with the lifetimes, and how do you scope contexts for APIs and long-lived services?

#### Architectural answer

**1. Root cause / core challenge**

It is one captive dependency with three symptoms. `AddDbContext` registers the context as scoped. A singleton that takes it in its constructor captures one instance for the life of the process. Scope validation, which would have rejected this, is normally on only in Development, the same gap as in [Q449](#sa-m09/h-q449-captive-scoped-tariff-rules-in-a-hosted-service). The ASP.NET Core DI docs say services "shouldn't use a database context with a lifetime that's shorter than the service's lifetime."

- **The exception.** Learn says a `DbContext` is not thread-safe, and EF doesn't support parallel operations on one instance. Every concurrent request now goes through the same context, so EF's thread-safety check throws. When the check misses a race, Learn warns of undefined behaviour and data corruption.
- **Stale prices.** A tracking query that finds an entity already tracked returns the same instance, and Learn says EF "doesn't overwrite current and original values" with database values. So re-querying a price the context loaded this morning hands back this morning's price. The SQL runs, but the results are thrown away.
- **300 MB an hour.** The change tracker keeps every entity ever loaded. A context meant for one unit of work has become an unbounded cache that is never disposed.

To prove it, take two `dotnet-gcdump` snapshots an hour apart. The growth is in EF's state manager and entity entries, rooted in the singleton. A test that changes a price in SQL and re-reads it through the cache shows the old value.

**2. Production architectural fix**

1. **Stop capturing contexts.** Register `IDbContextFactory<PricingDb>` (`AddDbContextFactory`, or `AddPooledDbContextFactory` if you measure a gain). Any singleton or long-lived service creates one context per unit of work and disposes it.
2. **Split the cache from data access.** The rules cache holds an immutable snapshot: plain records in a dictionary, swapped atomically by reference. Readers never touch EF, so concurrency is free. A background refresher loads with `AsNoTracking` projections on a timer or change signal, and the snapshot carries a load time so freshness is explicit.
3. **Request path.** Keep the scoped context for endpoints: one per request. Parallel work inside a request uses one context per task, from the factory.
4. **Long-lived workers.** Use one scope or context per iteration or message, never one per process. Batch jobs dispose the context or call `ChangeTracker.Clear()` between batches.
5. **Guardrails.** Turn on `ValidateScopes` and `ValidateOnBuild` in every environment through `UseDefaultServiceProvider`. Keep EF's thread-safety checks on. Alert on working-set slope, and on snapshot age above the pricing team's staleness budget.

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

- **Snapshot refresh** bounds staleness by the interval (30 seconds here, illustrative), not to zero. If price changes must apply instantly, signal a refresh from the write path or a change-feed message.
- **A full reload** costs one query per interval. For very large rule sets, load deltas by `ModifiedAt`.
- **Validation in production** adds start-up cost, but turns a four-month silent bug into a failed deployment.
- **Pooled factories** save allocations, but bring the state rules of [Q464](#sa-m10/h-q464-pooled-dbcontext-keeps-the-previous-tenant). Use them only if you measure a gain.

#### Follow-up question and quick answer

> **Follow-up:** Could you keep the singleton and just call `AsNoTracking()` and add a lock?
>
> **Quick answer:** That fixes staleness and memory, but the lock serialises every pricing call through one context and one connection. A broken connection, or an `InvalidOperationException` that leaves the context unrecoverable, would also take down pricing for the whole process. Contexts are cheap to create, so create one per unit of work.

> 🔗 **Go deeper:** [.NET: HybridCache as the default](#sd-caching/h-net-hybridcache-as-the-default)

### Q464. Pooled DbContext keeps the previous tenant

> **Scenario.** A multi-tenant field-service SaaS switches to `AddDbContextPool` to save 8% CPU; days later a support engineer sees another tenant's work orders in a customer's dashboard. What state survived in the pooled context, and how do you make context pooling safe when tenant identity changes per request?

#### Architectural answer

**1. Root cause / core challenge**

Pooling turns the context into a reused object. Learn says the pooled context is "effectively registered as a Singleton". On return, EF resets its own state, such as the change tracker, but not your fields. The tenant filter reads a `TenantId` member on the context, and that member is what survived. It leaks in one of three ways:

- **Set in the constructor from a scoped service.** The `AddDbContextPool` docs say that with pooling, "scoped services injected into the context will only be resolved once from the initial scope". Each pooled instance keeps its first tenant for ever.
- **Set in `OnConfiguring`.** Learn says it runs only once, when the instance is first created, and the pooling overloads don't call it at all.
- **Set by middleware as a property.** This works on the main path. A path that skips the setter keeps the previous request's tenant: a SignalR hub, a webhook, a job that opens its own scope, or a request whose tenant lookup failed. This is the classic "days later, one dashboard" pattern.

There is a fourth trap. EF doesn't reset driver state either. If code opens the `DbConnection` itself and sets `SESSION_CONTEXT`, that state can outlive the request.

Pooling exposed tenant identity that lived in the wrong place, as in [Q416](#sa-m09/h-q416-threadstatic-tenant-leaks-across-awaits) and [Q411](#sa-m09/h-q411-cached-pooled-valuetask-leaks-tenant-flags).

To prove it, log the authenticated tenant and the context's `TenantId` side by side for every query, then find the mismatches by endpoint. Reproduce it with `poolSize: 1`, so every request reuses the same instance.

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

1. **Contain.** Switch back to `AddDbContext` and redeploy. That gives up the 8% CPU and nothing else. Use the mismatch logs to scope the exposure, and follow your breach-assessment process.
2. **If pooling stays, use Learn's pattern.** Register `AddPooledDbContextFactory` (singleton). Add a scoped factory that takes the request's tenant and sets `TenantId` on **every** `CreateDbContext`. Register the scoped context through that factory. Take the tenant from validated token claims, never a query string, as Learn's own sample warns.
3. **Fail closed.** Default `TenantId` to a sentinel that matches no rows. Override `SaveChanges` to stamp the tenant on added entities and to reject modified entities from another tenant.
4. **Defence in depth in the database.** Use Azure SQL row-level security keyed on `SESSION_CONTEXT`. Set it with `sp_set_session_context ... @read_only = 1` from a connection interceptor that reads the tenant from the context instance in the event data, not from the interceptor's own state (shape only — check the current docs). SqlClient resets session state when it reuses a pooled connection, so each open sets it again.
5. **Guardrails.**
   - An integration test with `poolSize: 1` sends a request for tenant 7, then one for tenant 9 down every entry point, and asserts that no rows from tenant 7 come back.
   - An architecture test bans constructor parameters on the context other than its options.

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

- **8% CPU vs. a breach.** The API docs say the gain is "very small" for most applications. Pool only when a benchmark on your workload proves it matters.
- **The scoped-factory pattern** is safe only if every entry point resolves the context through it. The `poolSize: 1` test is what enforces that.
- **Row-level security** adds a predicate to every query and needs session context set on each connection open. It's worth it as the last line, not the only line.
- **A sentinel tenant** turns a leak into an empty screen: a support ticket, not an incident.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't the global query filter protect you? It's evaluated per query.
>
> **Quick answer:** It is, but it reads the value from the context instance, and that value was stale. The filter correctly applied the wrong tenant. Filters enforce whatever identity you give them, so the identity must be set on every rent and backed by row-level security.

> 🔗 **Go deeper:** [Tenant isolation end to end](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants)

### Q465. HttpClient per call exhausts sockets on AKS

> **Scenario.** A travel aggregator's fare service on AKS creates and disposes an `HttpClient` for every call to 15 suppliers; at 900 RPS each pod shows about 28,000 sockets in TIME_WAIT and intermittent `SocketException` errors at 20% CPU. Before anyone touches NAT Gateway, what in the code is burning sockets, and what is the fix?

#### Architectural answer

**1. Root cause / core challenge**

Each `new HttpClient()` creates its own `SocketsHttpHandler`, and Learn says each instance "uses its own connection pool". Disposing the client disposes that handler and closes its connection. So every supplier call pays a TCP connect and a full TLS handshake, sends one request, and closes. The side that closes first holds the socket in TIME_WAIT, and here that is the pod. Learn's HttpClient guidelines say ports "aren't released immediately after connection closure", and at a high request rate the operating system's port limit "might be exhausted".

Rough arithmetic: Linux holds TIME_WAIT for about 60 seconds, so 28,000 parked sockets means each pod closes about 470 connections a second. About 28,000 is also close to the size of the default Linux ephemeral port range. When a busy supplier's port range is full of TIME_WAIT sockets, `connect` fails, and you get the intermittent `SocketException` at low CPU. Every one of those connections also used a SNAT port on the cluster's outbound path, so NAT Gateway would add ports to a leak. Fix the leak first, then decide whether you still have a SNAT problem ([Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls), [Q141](#sa-m03/h-q141-snat-ports-shrink-as-the-scale-set-grows)).

To prove it:

- `ss -tan state time-wait` in a pod, grouped by destination, shows the suppliers.
- The .NET metric `http.client.connection.duration` shows connections that live about as long as one request.
- `http.client.open_connections` keeps churning instead of holding steady.
- A code search for `new HttpClient(` finds the call sites.

**2. Production architectural fix**

1. **One pool per supplier, reused.** Register 15 named clients from configuration. Learn says the number of named clients must stay bounded, so never derive names from input. `IHttpClientFactory` pools the handlers, and Learn says disposing a factory-created client doesn't dispose the handler. So creating a client per call through the factory is safe.
2. **Own the handler settings.** Use `UseSocketsHttpHandler` with `PooledConnectionLifetime` so DNS changes are picked up, and disable factory rotation with `SetHandlerLifetime(Timeout.InfiniteTimeSpan)`, as Learn shows. Set `PooledConnectionIdleTimeout` (default 1 minute on .NET 6 and later) below any NAT idle timeout on the path ([Q138](#sa-m03/h-q138-nat-idle-timeout-resets-pooled-partner-connections)). Cap `MaxConnectionsPerServer` so one slow supplier can't open thousands of sockets.
3. **Don't capture typed clients in singletons.** Learn warns this stops them reacting to DNS changes. The alternative is the long-lived `static` client with `PooledConnectionLifetime`, which Learn also recommends.
4. **Add resilience in the same pipeline.** Use a standard resilience handler with per-supplier timeouts and a circuit breaker, so a failing supplier sheds load instead of piling up connections.
5. **Use HTTP/2 where a supplier supports it,** so many requests share one connection.
6. **Then re-measure egress.** TIME_WAIT should fall to near zero and open connections should settle near peak concurrency. Only if the steady connection count still exceeds your outbound SNAT allocation do you size NAT Gateway.
7. **Guardrails.** Add a banned-API analyser rule for the `HttpClient` constructor outside composition code (shape only). Alert when median connection duration falls below a few seconds.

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

- **Long-lived connections** can pin traffic to old supplier IPs. `PooledConnectionLifetime` bounds that, at the cost of a reconnect each interval.
- **`MaxConnectionsPerServer`** adds queueing under bursts. Watch `http.client.request.time_in_queue` and size the cap per supplier.
- **Factory-pooled handlers share cookies.** If a supplier needs per-session cookies, Learn advises against `IHttpClientFactory`. Use dedicated long-lived clients instead.
- **NAT Gateway** is still right if steady connections across the cluster outgrow the load balancer's SNAT ports. It is the second step, not the first.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just enable `tcp_tw_reuse` or widen the ephemeral port range?
>
> **Quick answer:** That hides the symptom on the pod, but every call still pays a TCP and TLS handshake, and it still uses a fresh SNAT port on the way out. Reuse removes all three costs at once. Tune the kernel only once reuse is in place, if you ever need to.

> 🔗 **Go deeper:** [HttpClient pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Egress: NAT Gateway and SNAT](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access)

### Q466. Static HttpClient pinned to a drained primary

> **Scenario.** A bank cured socket exhaustion by making its partner `HttpClient` a static singleton; when the partner failed over to its disaster-recovery region by DNS, the API kept sending traffic to the drained primary for six hours until a restart. What do `PooledConnectionLifetime` and `IHttpClientFactory` handler rotation each solve, and which do you choose?

#### Architectural answer

**1. Root cause / core challenge**

The static client was the right cure for socket exhaustion, as in [Q135](#sa-m03/h-q135-snat-exhaustion-on-app-service-payment-calls). It was missing one setting.

- **DNS is asked only when a connection opens.** Learn's HttpClient guidelines say the client resolves DNS only when it creates a connection, and it doesn't track the record's TTL.
- **The connections never closed.** `SocketsHttpHandler.PooledConnectionLifetime` defaults to `InfiniteTimeSpan`. Under steady traffic a connection is never idle long enough to be closed. No new connection meant no new lookup.
- **The primary didn't hang up.** "Drained" meant the DNS record now pointed at disaster recovery, but the primary's listeners still held the bank's warm TLS connections. They kept failing or timing out on them. Nothing forced a reconnect until the restart built a new pool.

How to prove it:

- From a pod, `nslookup` returns the DR address, while `ss -tn` shows established connections to the old primary's IP addresses.
- The partner dependency's failure rate in Application Insights stays high from the failover until the restart, then drops at once.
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

1. **Mitigate.** Do a rolling restart. Then hot-fix `PooledConnectionLifetime` so the next failover doesn't need a human.
2. **Know what each mechanism solves.**
   - **`PooledConnectionLifetime`** caps a connection's age from when it was created, whether it is idle or busy. Learn says connections aren't torn down while serving a request. The replacement connection does a fresh lookup. One long-lived client then solves both port exhaustion and stale DNS.
   - **Handler rotation in `IHttpClientFactory`** pools primary handlers per named client and recycles them after `HandlerLifetime`, which defaults to 2 minutes. A new `HttpClient` gets the new handler and its fresh pool. That only works if callers keep asking the factory for clients. Learn says a typed client captured in a singleton may stop reacting to DNS changes.
3. **Choose.** In an ASP.NET Core API, use the factory for configuration, logging and resilience handlers. Set `SocketsHttpHandler` as the primary handler with `PooledConnectionLifetime`, and turn rotation off. Learn documents this combination. DNS freshness then no longer depends on how callers hold the client, so a singleton capture can't bring the bug back. In non-DI code, a static client with the lifetime set is equally correct.
4. **Size the lifetime from the partner's RTO.** Worst-case staleness is roughly lifetime plus DNS TTL plus the longest in-flight request. Illustrative: 2 minutes plus a 60-second TTL is about 3 minutes, against six hours. The cost is one extra TCP and TLS handshake per connection per lifetime.
5. **Ask the partner to drain properly.** Closing connections during a drain (`Connection: close`, or GOAWAY on HTTP/2) moves clients within seconds.
6. **Guardrails.**
   - An architecture test that bans `new HttpClient(` outside the composition root.
   - A game day that flips a test partner's DNS and measures time to switch.
   - An alert on the partner dependency's failure rate.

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
| Static client plus lifetime | Simplest. No factory overhead. | No DI-managed handlers, logging or named configuration |
| Factory rotation only | Works out of the box | Breaks when a client is captured. The handler pool churns every 2 minutes |
| Factory plus `SocketsHttpHandler` lifetime | Configurable, and safe even when captured | Two settings to understand and document |
| Very short lifetime | Fast failover | More handshakes, and more CPU on both sides |

#### Follow-up question and quick answer

> **Follow-up:** Wouldn't asking the partner to lower its DNS TTL have fixed this?
>
> **Quick answer:** No. A TTL only matters when someone asks DNS again, and a pooled connection never asks. A lower TTL shortens the second half of the staleness window only once a lifetime forces reconnects. [Q178](#sa-m04/h-q178-clients-ignore-a-30-second-ttl-during-failover) shows the same trap from the client side.

> 🔗 **Go deeper:** [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [DNS TTL choices](#sd-networking/h-dns-ttl-choices)

### Q467. Pooled handler leaks quote session cookies

> **Scenario.** An insurance broker's portal calls a legacy quote engine that uses cookie-based sessions; after moving to `IHttpClientFactory`, brokers occasionally receive quotes priced under another broker's session. What is the pooled handler sharing between requests, and how do you fix it without losing connection reuse?

#### Architectural answer

**1. Root cause / core challenge**

The handler's cookie jar became a shared global.

- **The factory pools one primary handler per named client** and reuses it for every `HttpClient` it creates during `HandlerLifetime` (2 minutes by default).
- **That handler owns a `CookieContainer`,** and automatic cookie handling is on unless you turn it off.
- **Learn warns about exactly this.** Pooling handlers shares `CookieContainer` objects and can leak cookies between unrelated parts of the application.

So when the engine answers broker A with `Set-Cookie: SESSION=…`, the handler stores it for that host. Broker B's next call from the same pod carries A's session, and the engine prices it with A's rate card. The old code probably gave each broker its own handler, which isolated the jars at the cost of sockets.

It is intermittent because it needs two brokers on the same pod inside one handler lifetime. Each rotation empties the jar, which Learn also notes. That probably caused unexplained "session expired" re-logins that nobody connected to this.

Treat it as a confidentiality and pricing-integrity incident, not only a bug. Find every quote that was priced under the wrong session.

How to prove it:

- Log the broker ID and a salted hash of the outbound `Cookie` header per call, never the raw value. Look for one session hash used by two broker IDs.
- Reproduce it with an integration test: two brokers interleaved against a stub engine that echoes the session it received.

**2. Production architectural fix**

1. **Contain.** Compare the broker reference that the engine echoes in each quote with the broker who asked for it, and reject any mismatch. That stops wrong prices reaching brokers today.
2. **Turn off automatic cookies on the pooled handler.** Learn's "Work with cookies" section lists disabling automatic cookie handling as an option. The handler then neither stores nor sends cookies, but it still pools connections.
3. **Own the session per broker.** Keep each broker's engine session in a per-broker store: a distributed cache keyed by tenant and broker ID, encrypted, with a TTL shorter than the engine's session timeout. Attach the `Cookie` header on each `HttpRequestMessage`, and read any rotated `Set-Cookie` from the response. Serialise logins per broker so two parallel calls don't race to create sessions.
4. **Keep per-request identity out of handlers.** Learn says handler DI scopes outlive app scopes, so don't cache `HttpContext` data in a `DelegatingHandler`. Set the header in the typed client's method, or pass it in `HttpRequestMessage.Options`.
5. **Reject the tempting alternatives.**
   - **One client or handler per broker** separates the jars, but the pools grow without bound and the socket problem returns. Learn also warns never to derive client names from unbounded input.
   - **"Avoid the factory"** is Learn's advice when the whole app needs a single cookie jar. A static client still has one shared jar, so it fixes nothing here.
6. **Guardrails.** Keep the two-broker interleaving test in CI. Alert on mismatch rejections. Add a review rule that every client for a session-based backend sets `UseCookies = false`.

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

- **Manual cookie management** is more code to own: you handle expiry, rotation and concurrent logins. In return, isolation is explicit and testable.
- **A distributed session store** survives pod restarts and scale-out, but it adds a network hop and holds a credential-like secret. Encrypt it and keep its TTL short.
- **The echo check** costs nothing and catches any future regression. Keep it after the fix.
- **If the engine can be changed,** a per-call token beats every cookie workaround.

#### Follow-up question and quick answer

> **Follow-up:** What would you ask the quote engine's owners to change?
>
> **Quick answer:** Replace cookie sessions with a per-request bearer token that carries the broker's identity, for example client credentials plus a signed broker claim. Each call then proves who it is for, and nothing server-side or in a shared jar can mix them up. Until then, the per-broker store and the echo check are the controls.

> 🔗 **Go deeper:** [BOLA and IDOR: "is this object yours?"](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours) · [Keep-alive and connection pooling](#sd-networking/h-keep-alive-and-connection-pooling)

## Choosing and evolving the data layer: Dapper, EF Core 10 and migrations (Q468–Q476)

### Q468. EF Core, Dapper or both for procurement

> **Scenario.** A greenfield procurement platform with 20 engineers, 400 tables and a heavy reporting side asks you to choose EF Core, Dapper or both. What decides it, and how do you stop a two-library codebase from having two sources of truth for mapping, transactions and tenant filtering?

#### Architectural answer

**1. Root cause / core challenge**

This is an ownership question, not a speed contest. Four things decide it.

- **Write-model complexity.** Requisitions, approvals, purchase orders and invoices have invariants, concurrency and deep object graphs. EF Core's change tracking, migrations, concurrency tokens and type-checked LINQ pay for themselves at 400 tables and 20 engineers. Dapper on the write side means hand-writing and maintaining insert and update SQL for every table.
- **Shape of the read side.** Heavy reports with window functions, CTEs and pivots read better as SQL. But EF can run SQL too. `FromSql` composes LINQ over it, and since EF Core 8 `SqlQuery` maps results to unmapped types. So Dapper is a convenience, not a necessity.
- **Team skills and review.** Can reviewers read SQL in a pull request as easily as LINQ?
- **Measured performance.** No-tracking projections close most of the gap. Choose only after you have benchmarked your five heaviest reports both ways.

The real risk of "both" is three silent forks:

- **Mapping.** Column names in SQL strings drift away from the EF model.
- **Transactions.** Dapper opens its own connection, as in [Q470](#sa-m10/h-q470-sharing-one-connection-between-ef-core-and-dapper).
- **Tenant filtering.** Global query filters apply to EF queries, not to SQL that Dapper sends. One forgotten `WHERE TenantId = @t` in a report leaks another customer's spend data.

**2. Production architectural fix**

1. **Decide the default.** EF Core for all writes and for transactional reads. A bounded, read-only reporting module may use Dapper. Dapper never writes.
2. **One schema owner.** EF migrations own all DDL, including reporting views. CI runs every reporting SQL statement against a database built from those migrations, so a renamed column fails the build instead of production.
3. **One mapping source for read models.** Report DTOs live only in the reporting module and are never EF entities. Where you don't need Dapper's multi-mapping or `QueryMultiple`, use EF's `SqlQuery` instead and keep one library.
4. **One unit of work.** Give Dapper `Database.GetDbConnection()` and the current `GetDbTransaction()` from the scoped `DbContext`. It never opens its own connection.
5. **Enforce tenant filtering in layers.**
   - **EF Core 10 named query filters** (`HasQueryFilter("Tenant", …)`) cover LINQ. Named filters can be switched off one at a time, so soft-delete can be ignored without dropping the tenant filter.
   - **Azure SQL row-level security is the backstop.** It uses a filter predicate plus an `AFTER INSERT` block predicate that read `SESSION_CONTEXT(N'TenantId')`. Learn says the database applies RLS to every access from any tier, so Dapper and a forgotten filter both stay inside the tenant.
   - **Set the tenant on every connection open,** with `@read_only = 1`. Learn notes that the value holds until the connection is closed and returned to the pool.
   - **An architecture test** forbids Dapper outside the reporting namespace.
6. **Offload heavy reports.** Run them on a readable secondary (`ApplicationIntent=ReadOnly`) where your Azure SQL tier supports read scale-out (check the current docs). Never use it for read-your-own-write flows.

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
| Dapper only | Full SQL control and thin runtime | Hand-written writes for 400 tables. Schema drift. No query filters |
| Both, with the rules above | Right tool per side | Architecture tests, CI SQL checks and RLS to run |

RLS predicates run on every query, so lead your indexes with `TenantId` and check the plans. Learn advises keeping predicate functions free of heavy joins.

#### Follow-up question and quick answer

> **Follow-up:** If RLS already isolates tenants, why keep EF's query filters at all?
>
> **Quick answer:** They fail differently. A missing EF filter is caught by RLS. A misconfigured session context, such as a connection opened without the interceptor, is caught by the EF filter, and it also gives clear errors in tests. Defence in depth matters most where the failure is a data breach.

> 🔗 **Go deeper:** [Zero-downtime schema changes](#db-schema-migrations) · [Reading execution plans](#db-execution-plans)

### Q469. Dapper rewrite that ignored round trips

> **Scenario.** A media company spent a quarter rewriting its 30 slowest EF Core endpoints in Dapper and gained only 9%; each endpoint still makes 15 to 40 round trips, and the API moved to a different region from its database last year. What did they misdiagnose, and how should they have measured where the time went?

#### Architectural answer

**1. Root cause / core challenge**

They optimised the ORM's CPU cost per row, but the requests were spending their time waiting on the network.

Request time is roughly round trips times network round-trip time, plus SQL execution, plus mapping. Since the region move, every round trip crosses regions.

- **The numbers.** Illustrative: 30 round trips at 25 ms each is 750 ms of pure waiting before SQL does any work.
- **Why Dapper barely helped.** Dapper sends the same 15 to 40 commands as EF did. It only shortens materialisation, which costs microseconds per row. A 9% gain is what you would expect if mapping was about 9% of wall time.

The Architecture Center calls this the Chatty I/O antipattern: many small requests whose overhead adds up. [Q228](#sa-m05/h-q228-chatty-course-and-enrolment-services) is the same mistake between services.

The misdiagnosis was "EF is slow". The accurate diagnosis is "this design is chatty, and the database is now far away".

**2. Production architectural fix**

**First, measure. This is what they should have done before writing any code.**

1. **Break down each request's time.** In Application Insights, compare request duration with the count and total duration of SQL dependencies per `operation_Id`.
2. **Count commands.** Turn on EF command logging at `Information` for a short window. Learn says it shows each command's time and reveals "multiple commands where only one is expected". Add `TagWith` so each SQL statement maps back to its LINQ.
3. **Separate server time from wire time.** Query Store gives server-side duration per execution. If the server reports 2 ms and the dependency reports 27 ms, 25 ms is network and client.
4. **Baseline the round-trip time.** Time `SELECT 1` on an open pooled connection from the API's region.
5. **Profile CPU last.** Use `dotnet-trace` only if application CPU explains what is left.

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

**Then fix, biggest lever first.**

1. **Co-locate.** Move the API back to the database's region, or the database to the API's. That one change shortens every round trip at once. If users need the API elsewhere, a readable geo-secondary near it can serve reads only, and writes still cross regions (check replica lag).
2. **Cut round trips.**
   - Replace per-item loops with set-based queries: one query with a projection instead of N lookups.
   - Let `SaveChanges` batch. By default EF batches up to 42 statements per round trip on SQL Server.
   - Use `ExecuteUpdate` and `ExecuteDelete` for set updates.
   - Where a screen genuinely needs several result sets, use Dapper's `QueryMultiple` or a stored procedure.
   - Remember that split queries cost one round trip each (Learn), so use a single query where cartesian explosion isn't a risk.
3. **Check the connection policy.** Learn recommends `Redirect` over `Proxy` wherever the network allows, because Proxy keeps the gateway in the path.
4. **Parallelise only as a last resort.** Independent reads can run in parallel, but only on separate contexts. That multiplies connection-pool use.
5. **Guardrails.**
   - Set a round-trip budget per endpoint (illustrative: five).
   - Enforce it with an integration test that counts commands through a `DbCommandInterceptor`.
   - Keep the KQL above on a dashboard.
   - Make "data and compute in the same region" a design-review checklist item.

**3. Key trade-offs**

- **Co-location** may conflict with data residency or user latency. Then you pay with replicas, caching or a regional read model.
- **Fewer, bigger queries** can over-fetch. The Chatty I/O guidance warns to balance against the Extraneous Fetching antipattern.
- **Keep or roll back the Dapper code?** Keeping it is fine if it is tested. Rolling it back costs another quarter for 9%. Freeze further rewrites until the measurements back them.
- **Parallel reads** shorten wall time but hold more connections. Apply them selectively.

#### Follow-up question and quick answer

> **Follow-up:** When would rewriting in Dapper have been the right call?
>
> **Quick answer:** When a profile shows application CPU, not waiting, dominates. Think very high request rates with sub-millisecond queries in the same region, where EF translation and materialisation are the hot frames. Even then, try no-tracking, projection and compiled queries first. Rewrite only the endpoints the profile names.

> 🔗 **Go deeper:** [Latency numbers every engineer should know](#sd-numbers/h-latency-numbers-every-engineer-should-know) · [KQL for production forensics](#sre-kql)

### Q470. Sharing one connection between EF Core and Dapper

> **Scenario.** A digital wallet's ledger service writes postings with EF Core and reads balances with Dapper on a second connection; balances occasionally miss the posting just made, and wrapping both in `TransactionScope` throws in Linux containers. Why, and how do you share one connection and transaction between the two libraries?

#### Architectural answer

**1. Root cause / core challenge**

There are two separate faults, and both come from having two connections.

**Missing postings.** Dapper's second connection is a separate database session. If the balance read runs while EF's transaction is still open, that session can't see the uncommitted posting.

- With `READ_COMMITTED_SNAPSHOT` on, the read doesn't block. It returns the last committed version, so the balance silently omits the posting. RCSI is generally reported as on by default in Azure SQL Database; confirm with `is_read_committed_snapshot_on` in `sys.databases`.
- Without RCSI, the read would block on the posting's locks instead.
- It is "occasional" because only some code paths read before the commit. Reads routed to a read replica would add lag on top.

**The `TransactionScope` throw.** Learn's SqlClient page says that a second connection opened inside a `TransactionScope` promotes the lightweight transaction to a full distributed transaction. That happens even when both connections point at the same database. EF Core's docs state that distributed transaction support was added in .NET 7 for Windows only, and that it fails on non-Windows platforms. Linux containers therefore throw. Even on Windows it would mean two-phase commit for a single database, which is the wrong tool.

How to prove it:

- Log `@@SPID` from both calls: two session IDs per request.
- Compare each missing posting's commit time with when its balance was read.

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

1. **One connection and one transaction, owned by the `DbContext`.** Begin the transaction through EF. Hand Dapper `Database.GetDbConnection()` and `GetDbTransaction()`. Pass the transaction to every Dapper call: SqlClient rejects a command that doesn't carry the connection's pending transaction.
2. **When Dapper starts the work instead,** build the context over that same `SqlConnection` and call `Database.UseTransaction(dbTransaction)`. Learn's "Using external DbTransactions" section shows this.
3. **Remove `TransactionScope` from this path.** Besides the promotion, Learn notes that it defaults to `Serializable` isolation, needs `TransactionScopeAsyncFlowOption.Enabled` for async code, and can't commit asynchronously.
4. **Make the unit retry-safe.** With `EnableRetryOnFailure`, Learn says user-initiated transactions don't work with the implicit retrying strategy. Wrap the whole unit in `CreateExecutionStrategy().ExecuteAsync`.
5. **Fix ledger correctness, not just visibility.** Two concurrent postings can still race on a balance computed from a sum. Keep a balance row updated in the same transaction with an optimistic `rowversion` check, or derive the balance only from committed postings.
6. **Guardrails.**
   - A unit-of-work type that is the only way to get a connection.
   - An analyser rule banning `new SqlConnection` and `new TransactionScope` in the service.
   - A CI test that runs in a Linux container: "post, then read in one unit, sees the posting".
   - Read-your-own-write queries never use `ApplicationIntent=ReadOnly`.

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

- **A shared connection** serialises EF and Dapper work inside the unit: no parallel queries on it. That is right for a ledger.
- **Coupling.** Dapper code now depends on the `DbContext` lifetime. Hide that behind the unit-of-work type, not in every repository.
- **Retrying the whole unit** re-runs the posting. Give postings an idempotency key so a retry after an ambiguous commit can't double-post.
- **Choose differently** only when the work truly spans two resources, such as a database and a broker. Then use an outbox, not a distributed transaction.

#### Follow-up question and quick answer

> **Follow-up:** Can you keep `TransactionScope` if both libraries use a single connection?
>
> **Quick answer:** Yes. Learn says a scope with only one connection opened commits as a lightweight local transaction, so nothing is promoted. It stays fragile, though: the first person who opens a second connection reintroduces the Linux failure. You also keep `Serializable` as the default isolation and the blocking commit. An explicit `DbTransaction` says the same thing more safely.

> 🔗 **Go deeper:** [Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you) · [Concurrency, locking and deadlocks](#db-concurrency) · [Two-phase commit across Azure SQL and Cosmos DB](#sa-m05/h-q204-two-phase-commit-across-azure-sql-and-cosmos-db)

### Q471. Variable product attributes and slow facets

> **Scenario.** A fashion retailer stores 200 variable product attributes as JSON text and filters them with `JSON_VALUE`; faceted searches take 4 s. EF Core 10 can now map complex types to native json columns on Azure SQL. Do you adopt json columns, normalise the attributes or move to Azure Cosmos DB, and why?

#### Architectural answer

**1. Root cause / core challenge**

The 4 s comes from scanning and parsing, not from the storage type. A `JSON_VALUE` predicate on an `nvarchar(max)` column has no index behind it, so Azure SQL reads every product in the category and parses each JSON document to test it. A facet page makes this worse. It needs a count per value for several attributes at once ("size: 12 (340), 14 (280)"), so each request runs several grouped scans, each parsing the same documents again.

The premise is half right. EF Core 10 does map complex types to the native `json` type when you configure `UseAzureSql` or compatibility level 170. Learn says the type gives "more efficient reads, as the document is already parsed". But a complex type needs a fixed CLR shape, and 200 attributes that vary by category don't have one. EF Core 10 also creates no JSON indexes; EF Core 11 adds that. So changing the type alone saves parsing cost and still scans.

How to prove it:

- In Query Store, rank the facet queries by CPU and logical reads.
- The actual plan shows a Clustered Index Scan feeding a Compute Scalar for each `JSON_VALUE`.
- Count the queries per facet page in Application Insights dependencies.

**2. Production architectural fix**

1. **Index the few attributes people actually filter on.** Usage logs usually show that a small set (illustrative: brand, size, colour, fit) carries most filter clicks. Expose each one as a computed column on `JSON_VALUE`, cast to a narrow type, and add a normal B-tree index that leads with category. Learn documents this pattern for JSON stored as text. It needs no type change, supports ranges and sorting, and the computed column isn't persisted, so it adds no row storage.
2. **Move the column to `json` deliberately.** Do it as an expand-and-contract change, not as the migration EF generates ([Q472](#sa-m10/h-q472-native-json-migration-blocks-writes-for-hours)). Then add one JSON index for the long tail. JSON indexes are GA in Azure SQL Database, and they serve `JSON_VALUE` equality, `JSON_PATH_EXISTS` and `JSON_CONTAINS`. They have hard edges:
   - only one per `json` column;
   - the table needs a clustered primary key;
   - they build offline only, under a Sch-M lock, so build them in a maintenance window.
3. **Give the counts to a search engine.** Computing facets is what Azure AI Search does natively: one query returns the matching products and a count per value for every facetable field. Feed it from Azure SQL through change tracking or an outbox. Map the top attributes to explicit facetable fields. Complex collections can't be facetable, so put the long tail in one `Collection(Edm.String)` field holding "name=value" tokens. Azure SQL stays the system of record for price and stock.
4. **Keep the payload in EF Core.** Use a JSON column for display and editing, and map the indexed computed columns as read-only properties so LINQ filters on them.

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
| Computed columns and B-tree indexes | Fast filters and ranges, works today | One column per attribute, so only for the hot few |
| `json` type and a JSON index | Covers the long tail, partial updates with `modify` | Offline build, one index per column, documented support is for equality |
| EAV table | Fully dynamic | Each facet is a self-join over a tall table, and values lose their types |
| Azure Cosmos DB | Indexes every path by default | Facet counts become cross-partition aggregates paid in RUs, and you move the system of record |
| Azure AI Search | Facets, relevance and typo tolerance built in | A second store to sync and pay for, and results lag by seconds |

Choose Cosmos DB only if the whole catalogue moves for other reasons.

#### Follow-up question and quick answer

> **Follow-up:** Facet counts from Azure AI Search occasionally disagree with what Azure SQL says. Is the index broken?
>
> **Quick answer:** Probably not. Each shard returns its top N values and the service merges them, so counts can undercount when there are more distinct values than `count` asks for. Raise `count` for that facet (Learn notes `count:0` for unlimited) at some latency cost, and treat indexer lag as part of the contract.

> 🔗 **Go deeper:** [Non-SARGable predicates](#db-execution-plans/h-non-sargable-predicates) · [Search, and the inverted index](#sd-data-pipelines/h-part-b-search-and-the-inverted-index) · [Cross-partition fan-out in detail](#db-cosmos-partitioning/h-cross-partition-fan-out-in-detail)

### Q472. Native json migration blocks writes for hours

> **Scenario.** After upgrading to EF Core 10 and switching to `UseAzureSql`, a SaaS team's next generated migration converts 40 JSON text columns, some on 2 TB tables, to the native json type; the deployment runs for three hours and blocks writes. What happened, and how do you gate ORM upgrades in future?

#### Architectural answer

**1. Root cause / core challenge**

This is documented behaviour, not a bug. The EF Core 10 breaking-changes page says that with `UseAzureSql`, or compatibility level 170 or higher, JSON mappings default to the `json` data type. It also says upgrading "will cause a migration to be generated which alters all existing `nvarchar(max)` JSON columns to `json`". Microsoft rates the change low-impact and calls the alter "non-trivial", which is an understatement at 2 TB.

Three effects added up:

- **Size-of-data work.** Text becomes binary JSON, so every value in every row is read, converted and rewritten. That generates transaction log proportional to the table size, and Azure SQL meters log throughput per service tier.
- **Sch-M locks.** `ALTER COLUMN` holds a schema modification lock for the whole rewrite, and Sch-M conflicts with everything, including snapshot reads. Every query touching those tables queued behind it.
- **One transaction.** EF Core 10 wraps each migration in its own transaction. All 40 `AlterColumn` operations sat in one migration, so the locks on the early tables were held until the last 2 TB table finished.

Nobody chose this: switching the provider method changed the model, and `migrations add` wrote the difference.

How to prove it:

- The migration's `Up` method lists 40 `AlterColumn` calls with `type: "json"`.
- During the window, `sys.dm_exec_requests` shows the ALTER session as head blocker, with hundreds of sessions waiting on LCK_M_SCH_S.
- `sys.dm_db_resource_stats` shows `avg_log_write_percent` pinned near 100.

**2. Production architectural fix**

1. **Contain.** If it's still running, cancel it. Azure SQL Database always runs with accelerated database recovery, so rollback is quick and leaves no row in the migrations history table. Then pin the old mapping and replace the generated migration, so the model snapshot matches the database again:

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

   Option A also turns off other level-170 translations, so prefer Option B once you know the columns.
2. **Adopt `json` deliberately, one table per release.** Small tables can take a plain `ALTER` in a quiet window, in a migration of their own, with `SET LOCK_TIMEOUT`. For the 2 TB tables, use expand and contract:
   - add a nullable `json` column (metadata-only);
   - dual-write it from the application;
   - backfill in throttled, keyed batches that watch log write percent;
   - switch reads with a feature flag;
   - drop the old column in a later release.
3. **Gate every ORM upgrade.**
   - Make the upgrade its own pull request with no feature changes.
   - Its checklist is the breaking-changes page. EF Core 10 has three more that bite at scale. Simplified parameter names cause a plan-recompilation spike after deployment. The injected Application Name gives EF a separate connection pool from Dapper, which can escalate a `TransactionScope`. And `Contains` over parameterised collections is translated differently.
   - In CI, run `dotnet ef migrations has-pending-model-changes`, so an upgrade that silently changes the model fails the build.
   - Generate `migrations script --idempotent` and diff it against the last release.
   - Fail the build on `ALTER COLUMN`, drops or renames against tables on a "large tables" list, unless an approved label is present.
4. **Rehearse on production-sized data.** Run the script on a restored copy and record duration and peak log rate.

**3. Key trade-offs**

- **Pinning `nvarchar(max)`** defers the benefits of the `json` type (pre-parsed reads, in-place `modify`, JSON indexes) and keeps a configuration exception you must remember to remove.
- **Expand and contract** costs two or three releases per table, plus dual-write code and backfill monitoring. It is the only way to keep a 2 TB table writable.
- **Migration policy checks** produce false positives, so keep the large-table list explicit and owned.
- **A single maintenance window** is cheaper if the business accepts a few hours of read-only. Rehearse and announce it.

#### Follow-up question and quick answer

> **Follow-up:** Can't you just run the ALTER with `ONLINE = ON` and avoid all this?
>
> **Quick answer:** Don't assume that an online alter covers a type change to `json` on a `max` column. Test it on the restored copy before you count on it. Even where an online alter is accepted, it still rewrites 2 TB and generates the same log volume, so you would trade blocking for hours of throttled log writes. Expand and contract lets you control the pace.

> 🔗 **Go deeper:** [SQL Server and Azure SQL: metadata-only or size-of-data?](#db-schema-migrations/h-sql-server-and-azure-sql-metadata-only-or-size-of-data) · [Backfilling in batches with throttling](#db-schema-migrations/h-backfilling-in-batches-with-throttling) · [EF Core 10: safe migrations](#db-schema-migrations/h-9-ef-core-10-safe-migrations)

### Q473. Start-up migrations crash-loop 24 replicas

> **Scenario.** A clinic-scheduling SaaS applies EF Core migrations from `Database.Migrate()` at start-up; a rolling deploy starts 24 replicas that all try to migrate, probes kill the pod holding the migration lock halfway through, and the app crash-loops on a partly applied schema. How should migrations run in production instead?

#### Architectural answer

**1. Root cause / core challenge**

The design tied a schema change to the lifecycle of a pod. Since EF Core 9, `Migrate()` takes a database-wide lock, so one replica migrated and 23 waited. But all 24 waited inside start-up, so none served `/healthz`. Liveness probes sized for a two-second start failed, and the kubelet killed the waiters and the one pod doing the work.

When the lock holder died, its connection dropped and SQL Server rolled back the migration in flight. EF Core 10 runs each migration in its own transaction, so the migrations before it in the batch stayed committed. The schema was now at an intermediate version that no released build expects.

If the interrupted migration had non-transactional steps (`suppressTransaction: true`), those persisted with no history row. Every new pod retried, failed on "already exists" or was killed again, and went into CrashLoopBackOff. Meanwhile the old pods ran against a schema that had changed underneath them.

How to prove it:

- `kubectl describe pod` shows "Liveness probe failed" and climbing restart counts.
- `__EFMigrationsHistory` stops one or more migrations short of the build.
- The live schema contains objects from the next, unrecorded migration.

**2. Production architectural fix**

1. **Recover.** Pause the rollout and scale the new ReplicaSet to zero. Compare the history table with the schema, repair the half-applied non-transactional steps by hand, then apply the remaining migrations once, from one process.
2. **Take `Migrate()` out of the app.** Learn recommends a migration bundle for automated deployment, or a SQL script where SQL must be reviewed. It also says not to make every replica run migrations from its entrypoint. In CI, build both:
   - `dotnet ef migrations script --idempotent`, which goes to the pull request for review;
   - `dotnet ef migrations bundle --self-contained -r linux-x64`, which is the artefact you deploy.
3. **Run the bundle as a one-shot Job before the rollout.** Use a Kubernetes Job (or a Container Apps job) with no restarts and a deadline, under a deployment identity with DDL rights. The application identity keeps data rights only. The Deployment rolls out only after the Job succeeds.
4. **Make N and N+1 coexist.** Release N+1 ships only additive, backward-compatible migrations (expand). Drops and renames go in a later release (contract). Then a failed migration or a rollback never strands the running version.
5. **Fix the probes.** Liveness must not depend on the database or on start-up work ([Q171](#sa-m04/h-q171-database-coupled-probe-drops-new-connections) is the load-balancer version of this trap). Use a startup probe for slow starts, and a readiness check that the schema version is at least the one the build expects, so a pod stays unready instead of migrating.
6. **Guardrails.**
   - Run `has-pending-model-changes` in CI.
   - Write every non-transactional step to be idempotent (`IF NOT EXISTS`).
   - Set `SET LOCK_TIMEOUT` on DDL, and add an architecture test that fails if the API project calls `Migrate`.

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

*The schema moves once, from one process, before any new pod starts. A failure stops the release, not the service.*

**3. Key trade-offs**

- **A separate migration stage** adds a pipeline step, a second identity and an artefact. That's cheap next to a crash loop.
- **Expand and contract** doubles the releases a breaking schema change needs.
- **A bundle can't show its SQL.** Learn says bundles can't yet be inspected, so keep generating the script for review.
- **Start-up migration is still acceptable** for a single-instance internal tool. Learn says the lock makes it acceptable where simple deployment matters more than review, least privilege and high availability. This SaaS needs all three.

#### Follow-up question and quick answer

> **Follow-up:** Why not run the bundle in an init container? It still runs before the app starts.
>
> **Quick answer:** An init container runs once per pod, so 24 replicas still mean 24 attempts, each exposed to pod restarts and the app's identity. A Job runs once per release, with its own identity, deadline and success signal, and the rollout can wait on that signal.

> 🔗 **Go deeper:** [Migrations as a Job, not an init container](#k8s-pod-lifecycle/h-4-migrations-as-a-job-not-an-init-container) · [Probes: three questions, three consequences](#k8s-pod-lifecycle/h-probes-three-questions-three-consequences) · [Expand and contract: the four phases](#db-schema-migrations/h-expand-and-contract-the-four-phases)

### Q474. Vector search in Azure SQL or a search service

> **Scenario.** A legal-publishing SaaS wants semantic search over 8 million clause embeddings and already runs Azure SQL; the team proposes EF Core 10's `SqlVector` and `VectorDistance()` instead of a separate search service. Which questions decide it, and what do you expect to break first at 50 queries per second?

#### Architectural answer

**1. Root cause / core challenge**

The proposal mixes up two features. EF Core 10's `SqlVector<float>` and `EF.Functions.VectorDistance()` give **exact** search. The EF Core provider docs say this "computes the distance between the query vector and every row in the table", and that it "can be slow for large datasets because SQL Server must scan all rows".

Approximate search is a different feature: a DiskANN vector index queried through `VECTOR_SEARCH` with `TOP (N) WITH APPROXIMATE`. It is GA in Azure SQL Database. EF Core gains LINQ for it (`VectorSearch()`, `HasVectorIndex()`) only in EF Core 11, and the EF docs still mark that API experimental. On EF Core 10 you call it with raw SQL.

The arithmetic shows what breaks first. Illustrative, with 1,536 dimensions in float32:

- **Data per query:** 8 million × 1,536 × 4 bytes is about 49 GB of vectors.
- **Work per query:** about 12 billion multiply-adds.
- **At 50 queries a second:** about 2.5 TB of logical vector reads a second.

CPU saturates first, with physical I/O alongside it if the vectors don't fit in the buffer pool. Connection pools fail later, as queries stack up behind the scans. Prove it with one exact query on a copy (`SET STATISTICS IO, TIME ON`), then a 50-QPS load test watching CPU and `avg_data_io_percent`.

**2. Production architectural fix**

Answer the deciding questions first:

1. **Recall.** What recall at 10 is acceptable? Build a golden set and compare approximate results with exact kNN.
2. **Latency.** What p95 is the target at 50 QPS, and at next year's volume?
3. **Filters.** Searches will filter by jurisdiction, tenant and date. Latest-version vector indexes apply `WHERE` predicates during the search (iterative filtering); add B-tree indexes on the filter columns.
4. **Hybrid.** Lawyers search for exact clause numbers and statute names, which needs BM25. Azure AI Search runs keyword and vector search in parallel and merges them with Reciprocal Rank Fusion, with an optional semantic ranker. In Azure SQL you combine full-text search and vector search yourself.
5. **Operations.** Learn lists the current vector index limits: no partitioning, no TRUNCATE, no DacPac deployment, at least 100 rows before creation, and a drop and rebuild after re-embedding most rows.
6. **Cost.** Compare added vCores (and possibly a read replica for search) with a search service plus a sync pipeline and security trimming.

If the answers are "filters yes, hybrid modest", stay in Azure SQL:

- Create a DiskANN index.
- Query through raw SQL.
- Consider float16 vectors. They are GA in Azure SQL Database and halve storage.
- Run search on a read replica if your tier offers one, after checking that the replica serves the vector index.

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

*Exact distance is for re-ranking small candidate sets, never for 8 million rows at 50 QPS.*

**3. Key trade-offs**

- **Staying in Azure SQL** means one store and no sync lag, but vector search competes with OLTP for CPU, and hybrid ranking is code you own.
- **Azure AI Search** gives HNSW, hybrid RRF, semantic ranking and facets. It costs a second service, an indexing pipeline, indexing lag and permission filters you must project correctly.
- **Approximate search** trades a measured recall loss for far less work. Re-measure recall when the model or filters change.
- **The experimental EF Core 11 API** is tempting; raw SQL on EF Core 10 LTS is the stable route.

#### Follow-up question and quick answer

> **Follow-up:** Recall looks fine in tests, but lawyers complain that results miss clauses that contain the exact phrase they typed. What's wrong?
>
> **Quick answer:** Embeddings capture meaning, not exact tokens, so a rare statute number can rank below semantically similar text. Add a keyword leg (full-text in SQL, or hybrid in Azure AI Search) and fuse the rankings. Add exact-phrase queries to the golden set so the regression shows up in tests.

> 🔗 **Go deeper:** [Azure SQL: a DiskANN index over existing rows](#rag-embeddings-indexes/h-9-azure-sql-a-diskann-index-over-existing-rows-t-sql) · [Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live) · [Hybrid search and reranking](#rag-hybrid-rerank)

### Q475. Sensitive data logging leaks patient data

> **Scenario.** A telehealth-style appointment platform turned on `EnableSensitiveDataLogging` to debug a production incident and never turned it off; an audit three months later finds patient names and dates of birth in 40 GB of Application Insights traces. How do you remediate, and which guardrails stop it recurring?

#### Architectural answer

**1. Root cause / core challenge**

By default EF Core logs SQL without parameter values. EF Core 10 also redacts inlined constants by default. `EnableSensitiveDataLogging` switches both protections off. Every "Executed DbCommand" log line, and every EF exception message, then carries the actual values.

Those lines flow through `ILogger` into OpenTelemetry and land in the workspace's `AppTraces` table, with exception messages in `AppExceptions`. For three months, every booking query wrote patient names and dates of birth into a store whose readers were chosen for debugging, not for clinical data. Health-related data is special category data under UK GDPR, so this is a potential personal data breach, not just untidy logs.

The developer did what the incident needed. The system had no expiry on the switch, no environment gate and no scanning of telemetry.

How to find the full scope:

- Query `AppTraces` for EF command messages that contain parameter values. Summarise by day to find the first and last occurrence and the volume.
- Repeat for `AppExceptions` and `AppDependencies`.
- List every copy of the data: diagnostic exports to storage, Sentinel, saved query results, alert emails and dashboards.

**2. Production architectural fix**

1. **Stop the bleed.** Remove the flag and redeploy. In production configuration, raise `Microsoft.EntityFrameworkCore.Database.Command` to `Warning`. Confirm that the matching volume drops to zero.
2. **Contain access.** Restrict who can read the affected tables, using table-level access or a separate workspace. If query auditing is enabled, use it to establish who queried the data.
3. **Treat it as a breach assessment, now.** Bring in the DPO and legal. Under UK GDPR, a notifiable breach must be reported to the ICO within 72 hours of becoming aware of it, unless it is unlikely to result in a risk. If it is likely to be high risk, the patients must be told. Document the decision either way, and preserve counts and evidence of scope, not copies of the data.
4. **Remove the data, in the right way.** Learn offers two APIs, and both are irreversible:
   - **Delete Data API:** marks matching rows as deleted, typically within minutes, up to 10 requests an hour per workspace.
   - **Purge API:** for GDPR-required removal, 50 requests an hour, a 30-day completion SLA, and the Data Purger role. Microsoft recommends the Delete Data API and authorises purges only for GDPR compliance.

   Let the DPO choose. Basic and Auxiliary tables can't be purged, and data mirrored to the Sentinel data lake isn't purged with the workspace. Then clean every exported copy.
5. **Shorten retention.** Set table-level retention on `AppTraces` to the shortest period investigations need (illustrative: 30 days). Learn notes that deleting data doesn't change the bill; retention does.
6. **Guardrails.**
   - Code-gate the flag to Development and fail start-up if it's set anywhere else.
   - Allow production use only through a time-boxed break-glass flag that expires automatically and pages the owner while it is on.
   - Add a span processor (`BaseProcessor<Activity>`) that strips database statement attributes.
   - Add an ingestion-time transformation that drops matching patterns, on tables that support transformations.
   - Run a scheduled KQL alert that searches telemetry for date-of-birth patterns.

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

- **Delete Data API vs Purge:** delete is fast but logical. Purge satisfies GDPR erasure but takes up to 30 days and is rate-limited. Neither can be undone, so verify every filter with a KQL query first.
- **Short retention** limits the damage from the next leak but shortens forensic look-back. Keep investigation data in a separate, access-controlled table if you need longer.
- **Ingestion transformations and processors** cost engineering time and add a little latency, but they are the option Learn ranks highest: data you never store needs no deletion strategy.
- **Break-glass flags** still allow sensitive logging in production. The expiry and the paging make that a conscious, recorded choice.

#### Follow-up question and quick answer

> **Follow-up:** The on-call engineer says they genuinely need parameter values to debug a live issue next week. What do you allow?
>
> **Quick answer:** Reproduce the issue against a masked copy of the data first. If production is unavoidable, use the time-boxed flag on one replica only, logging to a separate restricted table with a short retention. Record the decision, and have the switch revert automatically.

> 🔗 **Go deeper:** [Transformations: the cheapest byte is the one you never store](#sre-azure-monitor/h-transformations-the-cheapest-byte-is-the-one-you-never-store) · [Retention: interactive and long-term](#sre-azure-monitor/h-retention-interactive-and-long-term) · [Privacy by design](#ea-data-ai/h-privacy-by-design-lawful-basis-dpias-and-the-right-questions)

### Q476. One query filter for tenant and soft delete leaks leavers

> **Scenario.** A multi-tenant HR SaaS uses one global query filter for both soft delete and tenant isolation; a developer adds `IgnoreQueryFilters` so an admin screen can show deleted staff, and it lists leavers from every tenant. How do EF Core 10 named query filters change the design, and which tests catch this class of bug?

#### Architectural answer

**1. Root cause / core challenge**

Two rules of different kinds were welded into one expression: `!s.IsDeleted && s.TenantId == _tenantId`.

- **Soft delete is a business view.** Some screens legitimately need to bypass it.
- **Tenant isolation is a security boundary.** Tenant-facing code should never bypass it.

Before EF Core 10 the team had little choice. Learn says calling `HasQueryFilter` again overwrites the previous filter, so the documented workaround was to combine conditions with `&&`, which "does not allow to selectively disable a single filter". `IgnoreQueryFilters()` then removes every filter on the query. The developer asked for "include deleted" and also got "include every tenant". The developer was not careless: the API offered only one switch, and the bypass for convenience was the same switch as the bypass for security.

How to prove it:

- Capture the SQL for the admin endpoint from Application Insights dependency telemetry. It has no `TenantId` predicate.
- Count distinct `TenantId` values in the endpoint's result for one caller.
- Use request logs to list who opened the screen since the release. This is HR personal data, so bring in the data protection officer early: this may be a reportable breach.

**2. Production architectural fix**

1. **Contain.** Disable the admin screen or hotfix it with an explicit tenant `Where`. Then work out the exposure from the request logs.
2. **Split the filter with EF Core 10 named filters.** Each filter gets a name, and a query can switch off only the filters it names. Apply both filters by convention to every entity that implements `ITenantOwned`, so a new entity can't ship without the tenant filter.
3. **Let the admin screen ignore only soft delete.** Use `IgnoreQueryFilters([Filters.SoftDelete])`. The tenant filter stays on.
4. **Ban the bare overload.** Ban the parameterless `IgnoreQueryFilters` with the banned-API analyser (RS0030). Expose an `IncludeDeleted()` extension instead. Genuine cross-tenant work, such as platform support, goes through a separate, audited context with its own identity and role, never through a flag in tenant code.
5. **Backstop in the database.** Add Azure SQL row-level security. A `DbConnectionInterceptor` calls `sp_set_session_context` with the tenant ID on every connection open. Learn says `@read_only = 1` stops the value changing until the connection returns to the pool. Add a filter predicate for reads and a block predicate (`AFTER INSERT`) for writes. Then a future EF bypass returns nothing instead of everything.
6. **Tests that catch this class of bug.**
   - **Two-tenant integration test** against real SQL. Seed tenants A and B, each with active and deleted staff. Enumerate every endpoint, call each as A, and assert that no B identifier appears in any response.
   - **Model test.** Iterate the model's entity types and assert that every `ITenantOwned` type has a filter named `Tenant` (shape only — check the current metadata API).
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

- **Named filters need EF Core 10.** EF Core 10 needs .NET 10, so the fix may drag an upgrade forward. Until then, use two separate code paths, not one combined filter.
- **RLS adds a predicate to every query.** Lead indexes with `TenantId`, check plans for regressions, and test the session-context plumbing under connection pooling.
- **The two-tenant suite is slower** than unit tests. Run it on every pull request that touches data access, and nightly in full.
- **A separate platform context** is more code, but it turns cross-tenant access into a visible, audited decision.
- **Database per tenant** removes the shared-table risk entirely. Choose it for tenants whose contracts demand physical isolation.

#### Follow-up question and quick answer

> **Follow-up:** If RLS is in place, why keep the EF tenant filter at all?
>
> **Quick answer:** The EF filter is the primary control. It shapes every query, so indexes and joins are planned with the tenant predicate. RLS is the fail-closed backstop for when code is wrong, and it says nothing about caches, exports or logs. You want both layers, and tests on each.

> 🔗 **Go deeper:** [BOLA and IDOR: "is this object yours?"](#sec-owasp-web-api/h-1-bola-and-idor-is-this-object-yours) · [Tenant isolation end to end](#sec-interview-tier3/h-q42-vaultpay-is-a-multi-tenant-saas-design-tenant-isolation-end-to-end-from-sign-in-to-the-database-for-40-000-merchants-including-a-few-large-enterprises-with-their-own-entra-tenants)

## API surface: minimal APIs, Native AOT, versioning, output caching and rate limiting (Q477–Q485)

### Q477. Moving 600 controller actions to minimal APIs for speed

> **Scenario.** A SaaS vendor with 600 MVC controller actions, heavy action filters and custom model-binding conventions wants to move to minimal APIs "for performance" at a steady 2,000 RPS. What would it actually gain, what would it lose, and how would you migrate incrementally, if at all?

#### Architectural answer

**1. Root cause / core challenge**

The request rests on an unmeasured assumption. Learn does say minimal APIs have "reduced overhead compared to controllers" and recommends them for new projects. But at a steady 2,000 RPS the question is what share of each request the MVC pipeline takes: action selection, model binding, filters and result execution. In a typical line-of-business API most of the latency is I/O, meaning database calls, downstream HTTP and serialisation. Removing framework overhead then saves CPU, not user-visible milliseconds.

How to prove it before anyone rewrites anything:

- **Profile production-like load** with `dotnet-trace` or the Application Insights profiler. Sum the inclusive CPU under the MVC pipeline frames and compare it with the total CPU per request.
- **Build an A/B spike.** Port two representative endpoints, one heavy on filters and one plain, to minimal APIs in the same app. Run identical load with Azure Load Testing and compare CPU per request and p99.
- **Do the cost arithmetic.** If the saving is, illustratively, 5% of CPU, check whether that removes an instance from the plan. If it doesn't, the business case is zero.

What they would lose, from Learn's "consider controllers if you need" list:

- model binding extensibility (`IModelBinderProvider`, `IModelBinder`);
- advanced validation (`IModelValidator`);
- application parts and the application model, which is where custom conventions live;
- OData.

Their "heavy action filters" map onto endpoint filters (`IEndpointFilter`), but the contract differs. There is no `ActionExecutingContext` and no `ModelState`, so each filter is a rewrite, not a rename. .NET 10 narrows one gap: minimal APIs now have built-in validation through `AddValidation()`.

**2. Production architectural fix**

1. **Decide with data.** If the profile shows the MVC pipeline is a small share of CPU, stop. Spend the quarter on the I/O the profile does show, such as round trips and N+1 queries.
2. **If there is a real driver, name it.** Good drivers are Native AOT (MVC is not supported; minimal APIs are), start-up time for scale-to-zero, or a cleaner new surface. Migrate for that reason, and only where it applies.
3. **Run both models in one app.** `AddControllers()` and `MapControllers()` coexist with `MapGroup`. Write **new** endpoints as minimal APIs. Leave the 600 actions alone unless a profile names them.
4. **Port cross-cutting behaviour first.**
   - Action filters become endpoint filters attached at group level, or middleware if they don't need endpoint arguments.
   - Custom model binding becomes static `BindAsync` or `TryParse` methods on parameter types, or `[AsParameters]`.
   - Validation uses `AddValidation()`.
5. **Move hot endpoints one route at a time, strangler-style.** For each route, delete the controller action in the same commit that maps its replacement. Prove parity with contract tests: the same OpenAPI document, status codes, `ProblemDetails` shape and headers.
6. **Guardrail.** Run a load test in CI that tracks CPU per request for the ported routes. If the gain doesn't appear, stop porting.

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
| Full rewrite | One model, and AOT becomes possible | Months of parity risk for a saving that may be lost in I/O noise |
| New endpoints only | Zero regression risk, gradual skills build-up | Two styles in one codebase, so document conventions |
| Hot routes only | Gain lands where the profile says | Per-route parity tests and duplicated cross-cutting code for a while |
| Stay on controllers | Keeps conventions, filters and binders | No AOT, and slightly more CPU per request |

Choose the full move only for a service that needs Native AOT or is small enough to rewrite in a sprint.

#### Follow-up question and quick answer

> **Follow-up:** The CTO says Microsoft recommends minimal APIs, so isn't staying on controllers technical debt?
>
> **Quick answer:** The recommendation is for new projects. Learn still lists controllers for large apps that need MVC features such as binders and the application model, which this one does. Debt is code that blocks a goal you have. Unless AOT or a measured CPU cost is that goal, 600 working actions are not debt.

> 🔗 **Go deeper:** [Pattern: Strangler Fig](#dp-strangler-acl/h-pattern-strangler-fig) · [Stalled strangler at 70 percent](#sa-m05/h-q235-stalled-strangler-at-70-percent)

### Q478. Six endpoints outside the group ship anonymous

> **Scenario.** A fintech organises its minimal APIs with `MapGroup` and puts `RequireAuthorization` on each group; a refactor moved six endpoints into a new file mapped straight onto the app, and a penetration test finds them anonymous. How do you make authorisation secure by default and prove it in CI?

#### Architectural answer

**1. Root cause / core challenge**

`RequireAuthorization` on a route group is a convention. It adds authorisation metadata to the endpoints mapped **on that group**, and nothing else. The six endpoints were mapped on `app`, so they carried no authorisation metadata.

The authorisation middleware then had nothing to enforce. Learn says the fallback policy "is selected when the authorization middleware can't build a policy from authorization metadata". The app never set one, and with no fallback the request is allowed. Authentication still ran and parsed any token, but nothing required one.

That is opt-in security: every group, and every future file, must remember to opt in. The refactor was reasonable, and the design made forgetting silent.

How to prove it and size the exposure:

- **Dump the endpoints.** Resolve `EndpointDataSource` in a test host and list each route's metadata. The six show neither `IAuthorizeData` nor `IAllowAnonymous`.
- **Query request telemetry.** In Application Insights, find requests to those routes since the release that returned 2xx with no authenticated user. That tells you whether anyone found them before the pen tester did.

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

1. **Contain.** Map the six endpoints inside the authorised group, deploy, and treat any anonymous 2xx you find as a security incident.
2. **Deny by default.** Set `AuthorizationOptions.FallbackPolicy` to `RequireAuthenticatedUser()`, as Learn shows. Every endpoint without metadata now needs a signed-in user. Consider making the fallback require your API scope too, not just any valid token.
3. **Make public endpoints explicit.** Use `AllowAnonymous()` on health probes, signed webhooks and `.well-known` routes only. Watch out: `AllowAnonymous` beats any `RequireAuthorization` on the same endpoint, and on a group it opens every endpoint in that group.
4. **Keep the order right.** `UseAuthentication` and `UseAuthorization` must run before the endpoints execute. Learn notes that the fallback applies only to requests that the authorisation middleware processes. For example, static files served earlier in the pipeline are not covered.
5. **Shape the code so the mistake is hard to make.** Create one root `api` group in `Program.cs` with the base policy. Feature modules take a `RouteGroupBuilder`, not `WebApplication`, so the easy path is the safe one.
6. **Prove it in CI:**
   - **Metadata test.** Every endpoint must declare either authorise or anonymous metadata. The anonymous set must equal a reviewed allowlist owned by security through CODEOWNERS.
   - **Behaviour test.** Call every non-allowlisted route without a token, using sample route values, and expect 401.
   - **Function-level test.** Call admin routes with a low-privilege token and expect 403.
   - Optionally, run an unauthenticated DAST scan against the staging slot.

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

- **The fallback policy can break probes and scrapers** that never sent a token. Inventory them before you enable it, and test the Kubernetes or Container Apps probes in staging.
- **The fallback only requires authentication.** A signed-in customer can still reach an admin route unless that route has a role or scope policy. The function-level tests cover this gap.
- **The allowlist needs an owner.** If anyone can edit it, the test only records a public endpoint. It doesn't approve it.
- **Behaviour tests need sample route values** for hundreds of routes. Generate them from the OpenAPI document instead of hand-writing them.

#### Follow-up question and quick answer

> **Follow-up:** The metadata test passes, but could a new endpoint still be under-protected?
>
> **Quick answer:** Yes. `RequireAuthorization()` with no policy satisfies the test while only demanding a signed-in user. Add a snapshot test that maps each route and verb to its policy names, so any change shows in review. Back it with negative tests that use low-privilege tokens.

> 🔗 **Go deeper:** [BFLA: "may you call this function at all?"](#sec-owasp-web-api/h-2-bfla-may-you-call-this-function-at-all) · [Fail-open authorisation fallback exposes bookings](#sa-m05/h-q238-fail-open-authorisation-fallback-exposes-bookings)

### Q479. Native AOT returns empty JSON that JIT tests missed

> **Scenario.** A parcel-tracking minimal API moves to Native AOT on a chiseled .NET 10 image to cut scale-from-zero start-up from 3 s to 200 ms; some responses now come back as empty JSON objects and one endpoint throws, though every test passed under JIT. Why, and how do you make AOT safe?

#### Architectural answer

**1. Root cause / core challenge**

The tests and production ran different programs.

- **The tests ran the JIT build.** Learn says a `PublishAot` project still uses JIT when it runs locally, and full AOT analysis happens only at publish. So `WebApplicationFactory` exercised a runtime with full reflection.
- **Production ran a closed-world binary.** It was trimmed, could not generate code at run time, and kept reflection metadata only for code the compiler could see.

System.Text.Json is where that difference shows first:

- **Endpoints that throw.** Since .NET 8, trimmed and AOT apps disable reflection-based serialisation by default. A type not registered on a `JsonSerializerContext` throws `InvalidOperationException` ("Reflection-based serialization has been disabled"). Anonymous types and types returned through `object` are the usual culprits.
- **Empty objects.** These typically come from one of two causes:
  - Someone set `JsonSerializerIsReflectionEnabledByDefault=true` to silence that exception. Learn's breaking-change note says reflection over trimmed code "might or might not output the correct serialization data", and property metadata the compiler never saw is gone.
  - A member is declared as a base type or `object` whose runtime type isn't registered, so only the declared shape is written.
- **The image is a second suspect for the throw.** Learn says the chiseled `-aot` `runtime-deps` images carry no ICU or tzdata. A parcel ETA converted with `TimeZoneInfo` to a depot's local time fails there, but passed on the test image.

How to prove which cause it is:

- Read the publish log. The trim and AOT warnings (IL2026, IL3050) and the Request Delegate Generator diagnostics name the offending call sites. Learn says RDG diagnostics are warnings that don't fail the build.
- Check the `.csproj` for the reflection switch.
- Read the exception type the endpoint throws.
- Run the published binary in the chiseled image and diff its responses against the JIT build.

**2. Production architectural fix**

1. **Contain.** Roll back to the previous JIT image. Keep one warm replica as a bridge for start-up latency (see [Q64](#sa-m02/h-q64-scale-to-zero-cold-start-versus-idle-cost)). Wrong tracking data is worse than a slow first request.
2. **Make JIT behave like AOT for JSON.** Set `JsonSerializerIsReflectionEnabledByDefault` to `false` explicitly. Learn says the behaviour is the same on CoreCLR and Native AOT, so your existing JIT tests now fail on any unregistered type.
3. **Register every wire type.** Put every wire type in one source-generated context, inserted at the front of `TypeInfoResolverChain`, as the `webapiaot` template does:
   - return concrete types or `TypedResults`, never anonymous types;
   - annotate polymorphic hierarchies with `[JsonDerivedType]`;
   - use the generic `JsonStringEnumConverter<T>`, because Learn says the non-generic one isn't supported under Native AOT.
4. **Fail the build on warnings.** Learn's promise is conditional: with no AOT warnings at publish, the app should behave like the JIT build. So make IL2xxx, IL3xxx and RDG warnings errors in the publish job, and check that your setting reaches the AOT compiler (shape only — check the current docs).
5. **Test the artefact, not the source.** CI publishes the AOT image, starts it as a container, and runs the API contract suite over HTTP against it. The suite compares responses with the OpenAPI schema, so an empty `{}` fails. Measure start-up in the same job.
6. **Pick the image deliberately.** Either set `InvariantGlobalization` and use UTC with IANA zone data you ship, or use the `-extra` variant, which Learn says includes tzdata and ICU.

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

- **Source-generated contexts are a list you maintain.** The reflection switch set to `false` in tests is what keeps that list honest.
- **AOT publishes are slower and platform-specific.** You publish per runtime identifier, and Learn says a Linux binary runs only on the same or a newer distro version.
- **Diagnostics are thinner.** Keep the separate symbol files so crash dumps stay readable.
- **The `-extra` image is larger** but removes a class of globalisation surprises. Choose invariant mode only if no code path needs culture or zone data.
- **Expression trees run interpreted under AOT.** Any LINQ-expression-heavy library gets slower, not faster.

#### Follow-up question and quick answer

> **Follow-up:** Could you have got most of the start-up gain without Native AOT?
>
> **Quick answer:** Partly. ReadyToRun cuts JIT work at start-up while keeping full reflection, and `CreateSlimBuilder` trims start-up services. Measure both against the 200 ms target. If neither gets close, keep one warm replica: it is the cheapest certain cure for scale-from-zero latency.

> 🔗 **Go deeper:** [Container Apps: KEDA scale rules and a warm minimum](#sd-scaling/h-container-apps-keda-scale-rules-and-a-warm-minimum) · [Cold starts, pre-warming and graceful scale-in](#messaging-dapr-keda/h-cold-starts-pre-warming-and-graceful-scale-in)

### Q480. Native AOT as a mandate versus service by service

> **Scenario.** A national rail operator's architecture board wants every new .NET 10 microservice built with Native AOT for density and start-up speed, but the estate relies on EF Core, reflection-based mappers and a plug-in loader. Where does AOT pay off, where does it block you, and how do you decide service by service?

#### Architectural answer

**1. Root cause / core challenge**

The board is treating Native AOT as a compiler flag. It is really a contract: the whole program must be statically discoverable at publish time. Learn lists what that rules out: no dynamic loading such as `Assembly.LoadFile`, no `Reflection.Emit`, required trimming, and `System.Linq.Expressions` running only in interpreted form. Each of the estate's three pillars collides with that contract:

- **EF Core.** EF's NativeAOT support relies on precompiled queries. The EF docs label both as "highly experimental" and "not yet suited for production use". Dynamically composed LINQ queries can't be precompiled at all. Check whether a later EF release has changed this before you decide.
- **Reflection-based mappers.** They reflect over members the trimmer can't see, and compiled expression trees fall back to the interpreter, so they get slower.
- **The plug-in loader.** Learn says trimming "relies on seeing all assemblies at build time". A loader built on `LoadFrom` is impossible by design.

The benefit is also uneven. Learn says AOT matters most "for workloads with a high number of deployed instances". So the value depends on replica count, how often a service scales from zero, and memory per replica, not on the fact that a service is new.

How to measure it:

- **Spike-publish each candidate** with `PublishAot` and count the warnings per package.
- **Compare start-up time and working set** for JIT, ReadyToRun and AOT builds of one representative service.
- **Price the gain.** Illustratively: replicas times memory saved times hours, plus scale-outs per day times the start-up difference during disruption surges.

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

1. **Replace the mandate with a standard.** Make every shared library AOT-*compatible*. Make AOT-*published* services the default only where the rubric above says so. Record each JIT exception with its reason.
2. **Prepare the libraries now.** Set `IsAotCompatible` on internal packages so the trim and AOT analysers run on every build. Use `VerifyReferenceAotCompatibility` to flag dependencies that aren't annotated (warning IL3058). Learn says that assembly metadata is new in .NET 10, so older packages show up as noise.
3. **Pick the clear winners.** These are stateless minimal API, gRPC and worker services with few dependencies and spiky or high replica counts. Examples: live departure-board feeds, disruption notification fan-out and KEDA-scaled event consumers. Learn lists minimal APIs, gRPC and worker services as the supported ASP.NET Core app types.
4. **Replace the blockers that can be replaced.**
   - Move to compile-time, source-generated mappers, or plain hand-written mapping.
   - Replace the plug-in loader with build-time composition, where plug-ins are packages referenced and registered by a source generator. Or move plug-ins out of process behind a gRPC contract.
5. **Leave the data-heavy services on JIT.** Use ReadyToRun to cut JIT work at start-up, and an EF compiled model for model-building time. Learn says tiered compilation later replaces hot ReadyToRun code with fully optimised JIT code, so steady-state throughput is kept.
6. **Gate each move.** A service ships as AOT only when it has a warning-free publish, a contract suite run against the published container, and a measured gain written into its decision record.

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
| Native AOT | Fastest start-up, smallest images, lower memory per replica | Closed world, slower per-RID builds, experimental EF support, interpreted expressions |
| ReadyToRun | Faster start-up with full reflection, EF and plug-ins | Assemblies two to three times larger (Learn), so a smaller start-up gain than AOT |
| Plain JIT | Simplest, and best for long-running, data-heavy services | Slowest cold start |

Choose differently when a service never scales below a handful of always-on replicas: then start-up barely matters and JIT is fine.

#### Follow-up question and quick answer

> **Follow-up:** Doesn't running two build models across the estate cost more than it saves?
>
> **Quick answer:** Only if they diverge. Because every library is AOT-compatible anyway, the difference is one property, one publish job in the shared pipeline template and one base-image family. Cap it at two profiles and review the AOT list each quarter against measured density and start-up.

> 🔗 **Go deeper:** [3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) · [Architecture fitness functions](#ea-interview-tier1/h-q18-what-are-architecture-fitness-functions-and-how-would-you-measure-architecture-health)

### Q481. Retiring v1 when 70 percent of partners stay

> **Scenario.** A telematics platform ships breaking changes as new URL versions for 300 fleet partners; two years on, 70% of traffic still hits v1 and three copies of the business logic are maintained. How do you design versioning, deprecation signalling and sunset enforcement so old versions actually retire?

#### Architectural answer

**1. Root cause / core challenge**

The team built a way to *add* versions but no way to *end* one. Four gaps compound:

- **Versioning by copying.** Each breaking change forked the code, so every fix ships three times, and partners on v1 pay nothing for it.
- **No signal.** Nothing in a v1 response tells a partner it is deprecated, and no date says when it stops.
- **No measurement.** Nobody can say which partners, and which operations, make up the 70%. "Partners won't move" is a guess.
- **No enforcement.** v1 still works, so moving costs a partner effort and gains them nothing. Rationally, they stay.

How to prove it:

- Group gateway or Application Insights requests by partner client ID, API version and operation. The usual shape is a long tail: a few large partners carry most v1 traffic, and most partners touch only a handful of v1 operations.
- Diff the OpenAPI specs of v1, v2 and v3 with a breaking-change detector. List what really broke. It is often a few renamed fields and one changed enum.

**2. Production architectural fix**

1. **Collapse the three copies first.** Keep one core domain model, the latest. v1 and v2 become thin adapters at the edge that map requests and responses to the core. Pin each adapter with contract tests replayed from recorded partner traffic. An old version now costs a mapper, not a codebase.
2. **Change the evolution rules.**
   - Additive changes never get a new version: new optional fields, new endpoints, new enum values.
   - Publish a tolerant-reader rule in the contract: clients must ignore unknown fields and handle unknown enum values.
   - An OpenAPI diff in CI fails any breaking change that doesn't bump the version.
   - Support at most the current version and the one before it, with a published overlap window.
3. **Signal deprecation in the protocol and in people's inboxes.**
   - The `Asp.Versioning` library (10.0 targets .NET 10) reports `api-supported-versions` and `api-deprecated-versions` headers when `ReportApiVersions` is on.
   - Its version policies also emit the `Deprecation` header from RFC 9745, published in March 2025 as a structured date such as `@1688169599`. They emit the `Sunset` header from RFC 8594, with `Link` entries using `rel="deprecation"` and `rel="sunset"` that point to the migration guide. RFC 9745 says the sunset date must not be earlier than the deprecation date.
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

4. **Enforce the sunset in stages.**
   - Stop onboarding to v1: remove it from the API Management product that new partners subscribe to.
   - Freeze v1's features. New capability ships in v3 only, which gives partners a reason to move.
   - Run announced brownouts: return the final sunset response (410 Gone with a problem-details link to the guide) for an hour, then a day, then a week. They flush out integrations nobody owns while there is time to fix them.
   - At the sunset date, remove v1 and keep a 410 stub for a few months.
   - Grant exceptions per partner, by client ID, with an expiry date. Never extend the sunset for everyone.
5. **Use the gateway.** API Management version sets select versions by path, header or query string; Learn reserves versions for breaking changes and revisions for non-breaking ones ([Q200](#sa-m04/h-q200-revision-made-current-breaks-older-mobile-clients)). A `set-header` policy can add `Deprecation` and `Sunset` where an old backend can't.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| One core plus adapters | Fixes ship once, and old versions get cheap | A mapping layer to test, and some v1 semantics may not map cleanly |
| Additive-first rules | Far fewer versions | Partners must be tolerant readers. Strict deserialisers break on a new field |
| Brownouts | Find unowned integrations safely | Planned, partner-visible errors. Needs executive cover |
| Per-partner exceptions | Keeps key accounts whole | Must expire, or v1 never dies |

#### Follow-up question and quick answer

> **Follow-up:** A top-five partner says its in-cab devices hard-code v1 and can't be updated before the sunset. What now?
>
> **Quick answer:** Keep the v1 adapter for that partner's client ID only, under a dated extended-support agreement. Because v1 is now a thin adapter over the current core, the cost is contained. Everyone else still loses v1 on the published date.

> 🔗 **Go deeper:** [API versioning in ASP.NET Core](#services-gateways/h-api-versioning-in-asp-net-core) · [Designing APIs that don't break your customers' phones](#services-gateways/h-designing-apis-that-don-t-break-your-customers-phones)

### Q482. Price evictions reach only one instance

> **Scenario.** An online grocer adds ASP.NET Core output caching to its price API on 12 instances; after a price change, the evict-by-tag call clears only the instance that handled it, and shoppers see old and new prices for 10 minutes. Why, and how do you design the cache store and invalidation?

#### Architectural answer

**1. Root cause / core challenge**

The cache was never shared. Learn states that by default `IOutputCacheStore` is backed by `MemoryCache`: "each server has a separate cache that is lost whenever the server process restarts". `EvictByTagAsync` acts on the store it is called on. The purge request landed on one instance, so one instance evicted. The other 11 kept the old price until their 10-minute expiry.

The load balancer then made it look worse than uniform staleness. Successive requests from the same shopper reach different instances, so the price flips between old and new on refresh. Shoppers read that as a pricing error, not as cache lag.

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

- Add an instance identifier to a response header (on App Service, `WEBSITE_INSTANCE_ID`).
- After changing a test SKU's price, request it 100 times and tally price by instance.
- The purge endpoint's logs show one call, on one instance.

**2. Production architectural fix**

1. **Mitigate.** Cut the price policy's expiry to what the business accepts as worst-case staleness (illustrative: 30 to 60 seconds). Output caching defaults to 60 seconds when no expiry is set, so 10 minutes was a deliberate choice that nobody tied to pricing.
2. **Share the store.** Install `Microsoft.AspNetCore.OutputCaching.StackExchangeRedis` (added in .NET 8) and call `AddStackExchangeRedisOutputCache`, not `AddStackExchangeRedisCache`. Tags live in Redis, so one `EvictByTagAsync` call from any instance clears the entry for all 12. Learn advises against building the store on `IDistributedCache`, because it lacks the atomic features that tagging needs. Point it at Azure Managed Redis.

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

3. **Invalidate from the event, not from an HTTP call.**
   - The price service writes the change and an outbox row in one transaction.
   - It publishes `PriceChanged` to a Service Bus topic, and a subscriber evicts.
   - Tag by category route group so one change doesn't empty the whole catalogue. Per-SKU tags need a custom `IOutputCachePolicy` that adds tags to the context (shape only — check the current docs).
4. **Close the race.** If the API reads prices from a lagging replica, a request arriving just after the eviction can re-cache the old price. Read prices from the primary, or evict a second time after the replica lag window, or carry a price-list version in the response.
5. **Keep the cache out of the money path.** Basket and checkout always re-price from the price service. Return the price version with each cached price, so the basket can flag a mismatch instead of charging it.
6. **Guardrails.** A synthetic probe changes a test SKU every few minutes and polls until every response agrees. Alert when convergence time breaches the staleness SLO. Test what happens when Redis is unreachable before you depend on it.

If you must stay in memory, broadcast evictions to every instance over Redis pub/sub. It is at-most-once delivery, so keep a short TTL as the backstop.

**3. Key trade-offs**

| Option | Gain | Cost |
|---|---|---|
| Redis output-cache store | One eviction is global, and the cache survives restarts | A network hop per hit, and Redis becomes a dependency to size and monitor |
| Short TTL only | No new infrastructure | Database load rises, and staleness is reduced but never gone |
| Pub/sub broadcast to in-memory caches | Fastest hits | Lost messages mean silent staleness, and every new instance starts cold |
| Price version in responses | Checkout can never charge a stale price | Contract change for clients |

#### Follow-up question and quick answer

> **Follow-up:** Once the store is in Redis, why not cache prices for an hour and rely on eviction?
>
> **Quick answer:** Because eviction is one message, and messages get lost or arrive before the replica catches up. A long TTL turns every missed eviction into an hour of wrong prices. Keep the TTL as the bound on how wrong you can be, and use eviction to make it rarely matter.

> 🔗 **Go deeper:** [ASP.NET Core output caching](#sd-caching/h-asp-net-core-output-caching) · [Keeping the cache consistent with the database](#sd-caching/h-12-keeping-the-cache-consistent-with-the-database)

### Q483. Random query parameters bust the output cache

> **Scenario.** A news publisher's output cache varies by every query-string value; during a breaking story, bots append random parameters, the hit ratio collapses from 95% to 10% and every request falls through to the content database. How do you design cache keys and policies that resist cache-busting traffic?

#### Architectural answer

**1. Root cause / core challenge**

The cache key was controlled by the client. Learn says the default output-cache key includes "every part of the URL", query string included, and the team also varied by `*`. So `?x=a1` and `?x=a2` are different entries, and every random parameter is a guaranteed miss that reaches the database.

Two second-order effects made it worse:

- **The store fills with junk.** `SizeLimit` defaults to 100 MB. Learn says that once the limit is reached, no new responses are cached until older entries are evicted. One-off bot entries crowd out the article everyone is actually reading.
- **Resource locking can't help.** Output caching locks by default, so concurrent misses for the *same* key wait for one fill. Here every key is unique, so every request fills its own entry.

The edge probably did the same. A Front Door route set to **Use Query String** treats each unique URL as a separate asset, and every PoP keeps its own cache.

How to prove it:

- Count distinct query-parameter names per path in `FrontDoorAccessLog` or Application Insights `requests`. Legitimate traffic uses two or three names. The attack uses thousands.
- Plot distinct cache keys against requests per minute, and database calls per page view, against the timeline of the story.

**2. Production architectural fix**

1. **Contain at the edge.**
   - On article routes, switch Front Door to **Include Specified Query Strings**, with an allow-list such as `page,edition`. Noise then collapses into one key before it leaves the PoP ([Q153](#sa-m04/h-q153-utm-tags-and-a-consent-cookie-collapse-the-hit-ratio) covers the edge detail).
   - Add a WAF rate-limit rule for the abusive clients.
2. **Canonicalise before the cache.** Add middleware ahead of `UseOutputCache` that rebuilds the query string. It keeps only allow-listed keys, sorts them, normalises values (`page=0001` becomes `page=1`) and drops anything out of range. The cache never sees the noise.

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

3. **Make the policy agree.** Use `SetVaryByQuery("page", "edition")`, never `*`, so even a missed canonicalisation path can't fragment the cache. Analytics loses nothing, because UTM values are read in the browser.
4. **Cache data by identity, not only by URL.** Under the output cache, cache the article object by article ID with `HybridCache`, which protects against stampedes. A request that misses the page cache for any reason then costs a memory lookup, not a query.
5. **Bound the database path.** Put a concurrency limiter (a bulkhead) on the content-database call. A future attack on a dimension you didn't foresee then degrades latency instead of the database.
6. **Guardrails.**
   - Alert on hit ratio and on distinct keys per path.
   - Load-test with random parameters before big news days.
   - Add a contract test that fails when an endpoint reads a query parameter that isn't on the allow-list. Otherwise a real content parameter gets silently ignored and readers get the wrong page.

**3. Key trade-offs**

- **Allow-list keys.** They resist every new trick. But they need upkeep: a new content-changing parameter must be added deliberately, or it will be ignored.
- **Rewriting versus redirecting.** Rewriting the query is invisible and cheap. A 301 to the canonical URL is better for search engines, but costs a round trip for human visitors who arrive on campaign links.
- **The data cache under the page cache** adds memory per instance and its own invalidation path. It is worth it for hot, read-mostly content.
- **Edge configuration** fixes the most traffic for the least code, but it doesn't protect origin paths that bypass Front Door. Lock the origin to the profile.

#### Follow-up question and quick answer

> **Follow-up:** The bots switch to random article slugs instead. Now what?
>
> **Quick answer:** Unknown slugs return 404, and output caching stores only 200 responses by default, so every one reaches the database. Answer them from an in-memory set or Bloom filter of valid slugs, cache the "not found" briefly, and rate-limit the clients at the WAF. That is cache-penetration defence.

> 🔗 **Go deeper:** [Penetration defence: validate, Bloom-filter, cache the "not found"](#sd-caching/h-penetration-defence-validate-bloom-filter-cache-the-not-found) · [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages)

### Q484. Spoofed tenant header drains a rival quota

> **Scenario.** A B2B energy-data API partitions the ASP.NET Core rate-limiting middleware by an `X-Tenant-Id` header, and the limiter runs before authentication. A competitor sends traffic carrying a rival tenant's ID and exhausts that tenant's quota. What went wrong, and how do you choose and order partition keys?

#### Architectural answer

**1. Root cause / core challenge**

The partition key was an unverified claim. Any caller can type any header, and the limiter ran before anything checked who the caller was. So the competitor's requests, even with a garbage or missing token, spent the victim's permits. Authentication rejected them with 401 *after* the permit was consumed. The victim's real calls then got rejections: a targeted denial of service built from the API's own fairness control.

Two related flaws:

- **Order.** `HttpContext.User` is only populated once `UseAuthentication` has run. A limiter placed earlier *can't* partition by identity, which is probably why someone reached for a header.
- **Unbounded keys.** Each distinct key creates and caches its own limiter. Learn warns that partitioning on unbounded, user-controlled input can exhaust memory. Random tenant IDs are a memory attack too.

How to prove it:

- Join limiter rejections for the victim's partition with authentication outcomes. You will see a spike of requests carrying the victim's header with tokens that failed validation or belonged to another client.
- The `aspnetcore.rate_limiting.requests` metric splits acquired from rejected leases by policy.

**2. Production architectural fix**

1. **Contain.** At the gateway, block traffic from the offending client and strip `X-Tenant-Id` on the way in. Tell the affected tenant what happened.
2. **Partition only on verified identity.** Derive the tenant from the validated token: map the client application's ID (`azp` in v2.0 Entra tokens) to a tenant in your own registry. Never take tenant from a header, even after authentication, unless you check it against the claims.
3. **Order the pipeline.** Run `UseAuthentication`, then `UseAuthorization`, then `UseRateLimiter` (after `UseRouting` when you use endpoint policies, as Learn requires). Unauthenticated requests then fail at authorisation and never touch a tenant's bucket.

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

4. **Protect authentication itself, at the edge.** Validating tokens costs CPU, so floods of bad tokens need a pre-authentication limit. Put a per-client-IP rate-limit rule in the Front Door WAF. In API Management, run `validate-jwt`, then `rate-limit-by-key` with the counter key taken from the *validated* claim. Learn notes that API Management counters are tracked per gateway, not aggregated across regions ([Q196](#sa-m04/h-q196-three-regional-gateways-triple-a-partner-s-limit)). IP keys are weak behind carrier-grade NAT ([Q197](#sa-m04/h-q197-rate-limit-keys-behind-cgnat-and-rotating-proxies)). If the app partitions by IP itself, configure forwarded headers to trust only your own proxy.
5. **Separate protection from billing.** The middleware keeps counters in memory per instance, so the effective limit is the configured limit times the instance count. Use it to protect the service. Enforce contractual tenant quotas at the gateway or in a shared store.
6. **Guardrail.** Add a CI test that sends a forged header with an invalid token and asserts that the named tenant's remaining permits don't change.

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

- **Limiting after authentication** means anonymous floods cost token validation. That is why the cheap per-IP limit lives at the edge.
- **Claim-based keys are bounded** by your number of registered clients. An "unknown" catch-all bucket keeps the partition count finite.
- **Gateway quotas are closer to accurate** across instances, but they add a hop and per-region counters. The in-process limiter is fast but approximate.
- **Per-IP keys** punish shared NAT egress. Use them only as a coarse flood guard.

#### Follow-up question and quick answer

> **Follow-up:** One tenant legitimately runs 40 integrations under separate client IDs. Partition by tenant or by client?
>
> **Quick answer:** Chain both. Give each client ID a small bucket so one runaway integration can't starve its siblings, and give the tenant an overall bucket that matches the contract. `PartitionedRateLimiter.CreateChained` runs global limiters in sequence, and `RateLimiter.CreateChained` does the same inside a named policy.

> 🔗 **Go deeper:** [Rate limiting, resource consumption and business flows](#sec-owasp-web-api/h-11-rate-limiting-resource-consumption-and-business-flows) · [Rate limiting inside a service](#services-gateways/h-rate-limiting-inside-a-service)

### Q485. Deep limiter queue does abandoned upload work

> **Scenario.** A media-upload API uses a concurrency limiter with a queue of 5,000; during a spike, requests wait 90 s in the queue while clients time out at 30 s and retry, so the server keeps doing abandoned work. How do you size limits and queues, and when should the API reject early?

#### Architectural answer

**1. Root cause / core challenge**

The queue was sized in items, but it should have been sized in seconds. Little's law gives queue wait ≈ queue length ÷ throughput. Illustrative numbers: 200 permits with uploads averaging 3.6 s gives about 55 completions a second. A full queue of 5,000 therefore waits about 90 s.

The client gives up at 30 s, so any request deeper than about 30 × 55 ≈ 1,650 places was dead on arrival. The other 3,350 slots held work nobody would collect. Every timeout became a retry, which raised the arrival rate and refilled the queue: a self-sustaining overload.

Abandoned work happens in two ways:

- **In the queue.** The middleware passes `HttpContext.RequestAborted` into the queue wait, and on cancellation it leaves without calling `OnRejected`. But the app only learns of an abort if the disconnect reaches it. Behind Application Gateway, Front Door or an ingress, the proxy-to-app connection can stay open until the *proxy's* timeout.
- **After dequeue.** A handler that doesn't pass the token into the Blob upload or the database call finishes work for a client that left long ago.

Two more defaults hurt:

- `ConcurrencyLimiterOptions` has no queue-wait timeout: the only exits are a permit or cancellation.
- `RejectionStatusCode` defaults to 503 with no `Retry-After`, so clients retry immediately.

How to prove it:

- `aspnetcore.rate_limiting.request.time_in_queue` sits well above 30 s, and `aspnetcore.rate_limiting.queued_requests` sits near 5,000.
- Log `RequestAborted.IsCancellationRequested` at handler completion to count finished-but-abandoned uploads.
- Count duplicate upload hashes per client in the spike window.

**2. Production architectural fix**

1. **Size the queue from the deadline.** Pick a queue-wait budget well inside the client timeout (illustrative: 10 s). The queue limit is that budget times measured throughput: 10 × 55 ≈ 550. Find the permit limit by load testing: the concurrency at which throughput stops rising and latency starts to climb.
2. **Reject early and honestly.** When the queue is full, return 503 (or 429 if the limit is per client) with a jittered `Retry-After`. The concurrency limiter can't estimate one, so set it yourself.
3. **Prefer fresh work under overload.** `QueueProcessingOrder.NewestFirst` serves the requests whose clients are most likely still waiting. The oldest are probably gone anyway.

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

4. **Drop dead-on-arrival work.** Stamp the arrival time in middleware before the limiter. When a request dequeues past its budget, return 503 without touching storage. Pass `RequestAborted` into every downstream call.
5. **Fix the clients.** Use exponential back-off with jitter, honour `Retry-After`, cap retries with a retry budget, and send an idempotency key so a retried upload doesn't create a duplicate ([Q239](#sa-m05/h-q239-retry-amplification-across-five-layers)).
6. **Take the bytes off the API.** Use the Valet Key pattern. The API authorises the request and returns a short-lived, create-only user delegation SAS for one blob, and the client uploads straight to Blob Storage. A `BlobCreated` event then queues processing for workers that scale on queue depth. The API's scarce resource becomes cheap token issuance, not minutes of held connections. A SAS can't cap upload size, so validate size and content after upload ([Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads) covers the buffering cost this removes).
7. **Autoscale on queue time, not CPU.** Upload handling is I/O-bound, so CPU stays low while the queue grows.

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Short queue, early 503 | No abandoned work, and fast feedback | More visible rejections in a spike, so clients must retry well |
| NewestFirst | Serves live clients under overload | Unfair to older waiters in a short burst |
| Direct-to-Blob with SAS | API capacity decoupled from bytes | Client changes, CORS, post-upload validation and SAS lifecycle |
| Arrival-time deadline check | Kills dead work cheaply | Needs a timeout contract that clients honour |

#### Follow-up question and quick answer

> **Follow-up:** Why not just raise the client timeout to 120 s so nothing is abandoned?
>
> **Quick answer:** That hides the overload instead of shedding it. Queue wait still grows with the backlog, held connections and memory grow with it, and users wait two minutes for a failure. Bound the wait to something useful and say no quickly.

> 🔗 **Go deeper:** [Little's Law](#services-scale/h-little-s-law-the-most-useful-equation-you-ll-ever-learn) · [Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control) · [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding)

## gRPC vs REST and serialisation (Q486–Q493)

### Q486. Where gRPC pays across 40 JSON services

> **Scenario.** An online travel agency's 40 internal .NET services exchange JSON over REST, and serialisation is 30% of CPU at 25,000 RPS. The team proposes gRPC everywhere. Where does gRPC win, what does it cost in tooling, debugging, load balancing and browser access, and how do you migrate?

#### Architectural answer

**1. Root cause / core challenge**

"Serialisation is 30% of CPU" is a symptom, not a diagnosis. Start with the ceiling. If serialisation cost dropped to zero, each core would do at most 1 / 0.7 ≈ 1.43 times the work. Protobuf is cheaper than JSON but not free, so the real gain from swapping formats is smaller than 30%. Before rewriting 40 contracts, find out where that 30% goes:

- **Avoidable JSON overhead.** Look for reflection-based System.Text.Json with no source generation, options created per call (see [Q490](#sa-m10/h-q490-serialiser-options-rebuilt-on-every-request)), and payloads serialised to a string and then copied. Also look for leftover Newtonsoft paths and over-fetched DTOs that carry five times the fields the caller reads.
- **Skewed traffic.** Usually a handful of chatty edges carry most of the 25,000 RPS. "Everywhere" spends effort on 35 services that don't matter.

To prove it, take a `dotnet-trace` CPU profile on the three busiest services and group the stacks by `System.Text.Json`, `Newtonsoft.Json` and your own mapping code. Then rank the service-to-service edges by RPS times payload size from your tracing data.

**2. Production architectural fix**

1. **Take the cheap JSON wins first.** Add source-generated `JsonSerializerContext` types, share options instances, stream straight to the response body and trim the DTOs. Re-measure. This often closes much of the gap at no protocol cost (illustrative: confirm with your own profile).
2. **Move only the hot internal edges to gRPC.** Learn lists gRPC's strengths as a required `.proto` contract, small binary Protobuf payloads, HTTP/2 multiplexing, deadlines that propagate, and client, server and bidirectional streaming. Those pay off on high-RPS, latency-sensitive, service-to-service calls, not on a monthly admin endpoint.
3. **Serve both protocols from one implementation.** gRPC JSON transcoding (`Microsoft.AspNetCore.Grpc.JsonTranscoding`, `AddGrpc().AddJsonTranscoding()`) exposes annotated gRPC methods as REST and JSON, so existing callers keep working while hot callers switch. Transcoding supports server streaming only, not client or bidirectional streaming.
4. **Get the platform ready before the first cut-over.**
   - *Load balancing:* L4 balancers pin HTTP/2 connections, so you need client-side or L7 balancing first ([Q487](#sa-m10/h-q487-sixteen-grpc-pods-and-three-doing-the-work)).
   - *Gateways:* API Management supports gRPC in the self-hosted gateway and, in preview, in the managed gateway of classic-tier instances created from January 2026. The v2 tiers don't support it, and the portal test console can't call gRPC. Classic Application Gateway talks HTTP/1.1 to its backends, so it can't front gRPC. Application Gateway for Containers proxies gRPC through a Gateway API `GRPCRoute` only. Check the current docs, because this is moving.
   - *Browsers:* use gRPC-Web, or transcoding when the browser should see plain REST.
5. **Make it debuggable.** Map the reflection service (`AddGrpcReflection`, `MapGrpcReflectionService`) in development only, or behind authorisation, because it lists every API. Use `grpcurl` and `grpcui` to make calls. Log status codes and deadlines through an interceptor.
6. **Guardrails.** Keep `.proto` files in a shared repository with a CI check that never reuses or renumbers a field. Track CPU per request and p99 per edge before and after each cut-over.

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
| Tune JSON first | Days of work, no contract change | May leave CPU on the table for the hottest edges |
| gRPC on hot edges | Smaller payloads, typed clients, streaming | `.proto` governance, L7 or client-side balancing, binary payloads you can't read on the wire |
| gRPC everywhere | One RPC style | Gateway gaps, browser workarounds, 40 migrations for a gain mostly earned by 5 |
| Transcoding bridge | Callers migrate one at a time | JSON paths still pay JSON costs, and only server streaming works |

#### Follow-up question and quick answer

> **Follow-up:** Why not just enable HTTP/2 for the existing REST calls and skip gRPC?
>
> **Quick answer:** HTTP/2 cuts connection and header overhead, but it doesn't touch serialisation CPU, which is the stated problem. It also brings the same L4 load-balancing problem as gRPC. Do it alongside the JSON tuning if the profile shows connection churn, not instead of measuring.

> 🔗 **Go deeper:** [Q12. REST vs gRPC](#services-interview-junior/h-q12-rest-vs-grpc-when-would-you-choose-each) · [HTTP/1.1, HTTP/2 and HTTP/3](#sd-networking/h-http-1-1-http-2-and-http-3) · [Serialisation formats](#messaging-schemas/h-serialisation-formats)

### Q487. Sixteen gRPC pods and three doing the work

> **Scenario.** A ride-hailing pricing service moves to gRPC on AKS; after scaling from 4 to 16 pods, three pods run at 90% CPU, the rest idle, and new pods never receive traffic. What about HTTP/2 makes the Kubernetes Service balance badly here, and which balancing design do you choose?

#### Architectural answer

**1. Root cause / core challenge**

A ClusterIP Service is an L4 balancer. kube-proxy chooses a backend pod once, when a TCP connection opens. Learn's gRPC guidance spells out the clash: HTTP/2 multiplexes many calls over one connection, so every call on that connection goes to one endpoint. Clients are told to reuse their gRPC channel, and they do, so a handful of long-lived connections were opened while there were 4 pods and never reopened.

That explains each symptom:

- **Three hot pods.** They are the pods the callers' few connections landed on.
- **Twelve new pods that sit idle.** Nobody opens a new connection, so nothing ever reaches them.
- **An autoscaler that is misled.** The HPA averages CPU across pods. Illustrative: (3 × 90% + 13 × 5%) / 16 ≈ 21%. The fleet looks idle while three pods saturate, and a scale-in could even remove capacity.

To prove it, chart `kestrel.active_connections` and request counts per pod. Three pods hold all the connections and the rest hold none. A rolling restart of the callers spreads the load for a while, which confirms the cause.

**2. Production architectural fix**

1. **Mitigate.** Restart the caller Deployment so its connections reopen across 16 pods. Switch the HPA to a per-pod RPS or latency metric so it stops reading the average as idle.
2. **Durable fix A, client-side balancing.** This fits a few .NET callers you control.
   - Add a headless Service (`clusterIP: None`) so DNS returns the pod IPs.
   - Point the client at `dns:///` and configure round robin. Without a service config the channel defaults to **pick first**, which pins to one pod again.
   - The DNS resolver refreshes only when a connection drops unless you set `refreshInterval`, so set it, or new pods stay invisible.
   - Credentials must be explicit, because the URI scheme now names the resolver.
   - This needs `Grpc.Net.Client` 2.45 or later.
3. **Durable fix B, an L7 proxy.** This fits many or polyglot callers. Learn names Envoy, Linkerd and YARP. A mesh such as Linkerd or the Istio add-on balances each call, not each connection. It costs an extra hop and sidecar memory ([Q90](#sa-m02/h-q90-sidecar-mesh-tax-on-a-nine-hop-chain)).
4. **Streams are different.** Once a streaming call is established, all its messages go to one endpoint. Long-lived streams therefore need app-level reconnect and spread, whatever balancer you choose.
5. **Guardrails.** Alert when the request share per pod skews past an agreed ratio. Add a load test that scales out mid-run and asserts that new pods take traffic within one refresh interval.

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
| Client-side round robin | No extra hop, lowest latency | Every client must be configured; DNS refresh lag; experimental extension APIs if you customise |
| Service mesh or Envoy | Per-call balancing for all languages, plus mTLS and retries | Proxy hop latency, sidecar memory, another control plane |
| Periodic restarts | Zero design work | Load drifts back to skewed on the next scale-out |

Choose client-side balancing when there are a few .NET callers. Choose a mesh when a mesh already exists or the callers are polyglot.

#### Follow-up question and quick answer

> **Follow-up:** You set `refreshInterval` to 30 s. What happens to calls during a rolling deploy?
>
> **Quick answer:** When a pod terminates, its connection drops, which triggers an immediate DNS re-resolve. Round robin then stops picking that address. Combine graceful shutdown (stop accepting, drain in-flight calls) with a client retry policy for `Unavailable` on idempotent methods, so the gap is invisible.

> 🔗 **Go deeper:** [Q4. L4 vs L7 load balancing](#sd-interview-tier1/h-q4-what-s-the-difference-between-l4-and-l7-load-balancing) · [Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) · [The HPA: a controller with a formula](#k8s-autoscaling/h-the-hpa-a-controller-with-a-formula)

### Q488. Slow consumers bloat a gRPC price stream

> **Scenario.** A market-data service streams prices over gRPC server streaming to 2,000 trading clients; a handful of slow consumers on poor links make server memory climb 4 GB an hour until pods restart and every client disconnects. How do you apply flow control and backpressure, and when do you drop or conflate updates?

#### Architectural answer

**1. Root cause / core challenge**

HTTP/2 flow control already applies backpressure on the wire. The service then throws it away in memory.

- **The wire pushes back.** Kestrel buffers a response only up to `MaxResponseBufferSize`, 64 KB by default. Beyond that, write calls "return tasks that don't complete" until the buffer drains. For a client on a poor link, `responseStream.WriteAsync` simply takes longer.
- **The service ignores it.** `IServerStreamWriter<T>` allows one writer at a time, so each stream has a per-client queue in front of it. The fan-out loop enqueues every tick for every client without a bound. A fast client's queue stays near empty. A slow client's queue grows at its arrival rate minus its drain rate, without limit.
- **The arithmetic.** Illustrative: 4 GB an hour is about 1.1 MB a second. At about 200 bytes a tick, that is roughly 5,600 unsent ticks a second, which ten clients each falling 560 ticks a second behind would produce.
- **The blast radius.** One OOM kill disconnects all 2,000 clients because of ten.

To prove it, take a `dotnet-gcdump`: the heap is dominated by queued tick objects. Then chart queue depth per client. Ten clients account for nearly all of it.

**2. Production architectural fix**

1. **Bound every per-client buffer now.** When a client's buffer is full, end that one call with a clear status. The client reconnects to a fresh snapshot; the other 1,990 never notice. Same reasoning as [Q441](#sa-m09/h-q441-unbounded-channel-loses-acknowledged-meter-readings): unbounded means "bounded by the OOM killer".
2. **Conflate prices, because a price is state, not an event.** Keep, per client, the latest tick per instrument plus a "something changed" signal. The writer sends whatever is newest when the client can take it. Memory per client is bounded by its subscribed instruments, not by how far it lags. A slow client sees fewer, fresher updates.
3. **Don't conflate events.** Executions, order acknowledgements and trade prints must never be dropped. Put those on a separate stream with a bounded queue. Disconnect on overflow and resume from a per-stream sequence number.
4. **Be careful with `DropOldest`.** A bounded `Channel` in `DropOldest` mode is simpler but wrong for prices. It can evict the only update for a quiet instrument while keeping ten stale updates for a busy one.
5. **Detect slow consumers explicitly.** Track the age of the oldest unsent update per client. If it stays above an agreed limit (illustrative: 5 s for 30 s), end the call. Configure HTTP/2 keep-alive pings (`KeepAlivePingDelay`, `KeepAlivePingTimeout`) so dead links close instead of holding buffers. Honour `ServerCallContext.CancellationToken`.
6. **Guardrails.** Emit conflation rate and disconnects by reason per client. Cap streams per pod, and spread them with client-side balancing ([Q487](#sa-m10/h-q487-sixteen-grpc-pods-and-three-doing-the-work)).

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
| Conflation | Memory bounded by instrument count; freshest data | Clients miss intermediate ticks, so they must not compute from every tick |
| Disconnect slow clients | Protects the pod and everyone else | Reconnect storms if the limit is too tight; needs jittered client back-off |
| Bounded, never-drop queue for events | No silent loss | Slow clients get cut and must resume from a sequence number |

#### Follow-up question and quick answer

> **Follow-up:** A regulator requires clients to see every price for audit. Does conflation still work?
>
> **Quick answer:** Not on that stream. Split the needs: conflated live prices for trading screens, and a durable, sequenced log, such as Event Hubs, that audit clients replay at their own pace. The live service never buffers history for a slow reader.

> 🔗 **Go deeper:** [Backpressure](#sd-resilience/h-backpressure) · [Backpressure: how the system says "slow down"](#messaging-operations/h-backpressure-how-the-system-says-slow-down) · [Q442. Full mode for billable usage events](#sa-m09/h-q442-full-mode-for-billable-usage-events)

### Q489. Silent nulls after the System.Text.Json switch

> **Scenario.** A payments team moved a 200-endpoint API from Newtonsoft.Json to System.Text.Json for a 40% throughput gain; afterwards 3% of partner requests arrive with silently null fields, and dates in local formats are rejected with 400s. Which behaviour differences bit them, and how do you migrate safely?

#### Architectural answer

**1. Root cause / core challenge**

Learn sums up the design gap: System.Text.Json is "strict by default" and avoids guessing, while Newtonsoft is flexible. Two differences can be ruled out first. ASP.NET Core's web defaults already turn on case-insensitive matching, camel-case names and quoted numbers, so casing and quoted numbers are probably not the cause for request bodies. They only bite where code calls `JsonSerializer` directly with default options.

What does bite:

- **Silent nulls: renames that no longer apply.**
  - Newtonsoft's `[JsonProperty("partner_ref")]` and `[DataMember(Name = ...)]` are ignored. System.Text.Json reads `[JsonPropertyName]` and doesn't support `System.Runtime.Serialization` attributes without a custom resolver.
  - A ported snake-case policy can differ from Newtonsoft for acronyms and digits. Learn's example is "SHA512Managed", which becomes "sh_a512_managed" in Newtonsoft and "sha512_managed" in System.Text.Json.
  - Public fields aren't bound unless `IncludeFields` or `[JsonInclude]` is set. Private setters need `[JsonInclude]`.
  - By default System.Text.Json **ignores unknown JSON properties**, so a name that no longer maps leaves the property at its default with no error.
- **The 3%.** These are partners who send the legacy names those attributes mapped.
- **The 400s are dates.** System.Text.Json supports ISO 8601-1:2019 only. Anything else needs a custom converter, so "25/12/2026" now fails model binding. Other strict rejections in the same family: non-string values for string properties, comments, trailing commas, leading zeros and single quotes.

To prove it, replay a sample of captured partner payloads through both serialisers and diff the resulting objects by partner and field.

**2. Production architectural fix**

1. **Contain.** This is a payments API, so silent nulls are a correctness incident, not a performance regression. Roll back, or put the Newtonsoft input formatter (`AddNewtonsoftJson`) back on the affected routes. Then find every payment written with null fields and reconcile it.
2. **Make silence loud.**
   - Mark mandatory members `required` or `[JsonRequired]`, so a missing value becomes a 400, not a null.
   - In shadow and staging runs, set `UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow` (.NET 8 and later) so unmapped names throw.
3. **Port mechanically, then verify.** Ban `Newtonsoft.Json` attributes in DTO projects with a build check, and convert each one to its System.Text.Json equivalent. Add a custom resolver for data-contract types.
4. **Handle legacy dates deliberately.** Use a converter that accepts ISO 8601 first, then only a per-partner allow-list of formats parsed with an explicit culture, never the server's culture. Always write ISO 8601. Announce a sunset date for the non-ISO formats.
5. **Migrate with shadow deserialisation.** For a sample of live traffic, deserialise the body with both libraries and compare. Log differences, act on Newtonsoft's result, and cut each partner over only after a clean week. Keep a golden corpus of partner payloads as CI tests.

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

- **Shadow deserialisation** costs a second parse on sampled requests and some engineering time. It's cheap next to reconciling payments.
- **`Disallow` for unmapped members** in production rejects partners who send harmless extra fields. Use it in shadow mode, or log instead of rejecting.
- **Legacy date formats** keep the gain while you migrate, but "dd/MM" against "MM/dd" is ambiguous. Pin the formats per partner, never globally.
- **Staying on Newtonsoft** for a few legacy partner routes is acceptable if the 40% gain comes from the hot internal routes.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't the team's unit tests catch this?
>
> **Quick answer:** The tests serialised DTOs with the new library and deserialised them with the same library, so every round trip agreed with itself. Contract tests need real partner payloads, captured from production and scrubbed, asserted field by field against the expected objects.

> 🔗 **Go deeper:** [The tolerant reader with System.Text.Json](#messaging-schemas/h-3-the-tolerant-reader-with-system-text-json) · [Dark launches and shadow traffic](#services-deployments/h-dark-launches-and-shadow-traffic)

### Q490. Serialiser options rebuilt on every request

> **Scenario.** A product-catalogue API runs at 70% CPU at only 800 RPS; profiling shows System.Text.Json rebuilding converters and type metadata on every request because a helper creates new serialiser options per call. What is the root cause, and how do you design serialisation configuration for hot paths?

#### Architectural answer

**1. Root cause / core challenge**

System.Text.Json keeps its expensive work in a cache that lives **on the `JsonSerializerOptions` instance**. That work is reflecting over the type graph, resolving converters and building property accessors. Learn says to reuse the same instance for every call, and notes that its metadata caches are thread-safe and the instance becomes immutable after first use.

A helper that runs `new JsonSerializerOptions { ... }` per call throws that cache away every time. So every request pays the cold-start cost for the whole catalogue DTO graph, in CPU and in allocations that drive extra Gen0 collections.

Two traps hide the problem:

- **The copy constructor.** `new JsonSerializerOptions(shared)` doesn't copy the metadata cache, so "clone and tweak one setting" per call is the same bug.
- **The analyser.** CA1869 flags it, but it is enabled only as a suggestion in .NET 10. Its stated cause is a local instance used once as the `options` argument, so a helper that builds options in one method and passes them around may slip past it.

To prove it:

- `dotnet-trace` shows hot frames under `System.Text.Json.Serialization.Metadata` and reflection, not in writing bytes.
- An allocation trace counts one `JsonSerializerOptions` per request.
- A BenchmarkDotNet run of fresh options against shared options reproduces the gap in isolation.

**2. Production architectural fix**

1. **Hotfix.** Replace the helper's per-call options with `static readonly` instances, one for each distinct configuration, as CA1869's fix shows. On .NET 9 and later, use `JsonSerializerOptions.Web` when you just want ASP.NET Core's defaults.
2. **Use one source of truth.** Let the framework own the options: `ConfigureHttpJsonOptions` for minimal APIs and `AddJsonOptions` for controllers. Code outside the pipeline injects `IOptions<JsonOptions>` and reuses its `SerializerOptions`. Note that minimal APIs and MVC each have their own `JsonOptions` type.
3. **Add source generation for the hot DTOs.** Declare a `JsonSerializerContext` with `[JsonSerializable]` for the catalogue types and add it to `TypeInfoResolverChain`. Metadata is then generated at compile time, not built by reflection. The fast-path `Serialization` mode isn't used for async serialisation except for small payloads, so benchmark it on your own response sizes.
4. **Freeze the configuration.** Build options once at start-up and, if you like, call `MakeReadOnly()` (shape only: check the current docs) so a later `Converters.Add` fails loudly instead of being shared by accident.
5. **Guardrails.**
   - Raise `dotnet_diagnostic.CA1869.severity` to `warning` and treat warnings as errors in CI.
   - Ban `new JsonSerializerOptions` outside the composition root with a banned-API analyser.
   - Run a load test with a CPU-per-request budget. Illustrative: if 800 RPS costs 70% CPU now, record the post-fix ratio and fail any build that regresses it by more than an agreed margin.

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

- **Shared, frozen options** can't vary per call. Every variant (indented, a different naming policy) needs its own static instance, so keep the set small and named.
- **Source generation** adds build-time code and a maintenance rule: every root type must be registered, or you get a runtime `NotSupportedException` when reflection is off. It also prepares the service for trimming and Native AOT.
- **A per-tenant options cache** keyed by settings looks tempting. With unbounded keys it becomes the leak in [Q421](#sa-m09/h-q421-xmlserializer-per-message-leaks-assemblies). Bound it, or redesign so that tenants differ in data, not in serialiser configuration.

#### Follow-up question and quick answer

> **Follow-up:** Product wants indented JSON when a `?pretty=true` query string is present. Does that bring the bug back?
>
> **Quick answer:** Only if you build the options per request. Keep two static instances, compact and indented, and pick one per request. Both warm up once and stay cached, so the choice costs a branch, not a metadata rebuild.

> 🔗 **Go deeper:** [Serialisation formats](#messaging-schemas/h-serialisation-formats) · [Logs, metrics, traces and profiles](#sre-pillars)

### Q491. Partner-chosen types in Newtonsoft TypeNameHandling

> **Scenario.** A freight-forwarding partner API deserialises customs documents with Newtonsoft.Json and `TypeNameHandling.Auto` so partners can send polymorphic payloads; a security researcher reports remote code execution. Why is this dangerous, and how do you support polymorphism safely without breaking 60 partners?

#### Architectural answer

**1. Root cause / core challenge**

With any `TypeNameHandling` value other than `None`, Newtonsoft reads a `$type` property from the payload and creates whatever .NET type it names. `Auto` only changes when type names are *written*: on read, the payload still chooses the type. So the partner, or anyone who can reach the endpoint, picks which class the server builds and which setters and constructors run.

That is the classic insecure-deserialisation shape. Analyser rule CA2326 says an attacker can inject unexpected types "with malicious side effects", up to running operating-system commands, making network calls or deleting files. The researcher needed only one thing: a member whose declared type is broad, such as `object`, `dynamic` or a widely implemented interface, so that a dangerous framework type passes the "is it assignable?" check. Customs documents often carry exactly that, for example an `object Attachments` or `IDictionary<string, object> Extensions` bag.

How to prove it without a payload:

- Grep for `TypeNameHandling` and for members typed `object` or broad interfaces in the contract assembly.
- Run the CA2326 to CA2330 analysers. CA2326 is not enabled by default in .NET 10, which is why nothing flagged it.
- Log the distinct `$type` values per partner for a week. The legitimate set is small, perhaps a dozen document types, and anything outside it is either a bug or an attack.

Treat the report as a possible breach: check the host for unexpected processes and outbound calls, and rotate secrets the app identity could read.

**2. Production architectural fix**

1. **Contain today, with no partner change.** Keep `TypeNameHandling.Auto` for one more release, but plug in a custom `ISerializationBinder` that maps an explicit allow-list of document types and throws on anything else. This is the stop-gap the CA2326 documentation describes. Change every `object`-typed member to a concrete type. Upgrade Newtonsoft to the current version, and run the app with a least-privilege identity and restricted outbound traffic so a missed gadget has less reach.
2. **Publish v2 with a business discriminator.** Use `"documentType": "commercialInvoice"` instead of a .NET type name, and deserialise with System.Text.Json `[JsonPolymorphic]` and `[JsonDerivedType]`. The serialiser maps only the discriminators you registered to types, and rejects unrecognised ones unless you opt in with `IgnoreUnrecognizedTypeDiscriminators`. The type name never leaves your code.
3. **Keep v1 as an adapter, not a parser.** The v1 endpoint still accepts `$type`, but only through the allow-list binder, which normalises assembly-qualified names, so `Version=` and `Culture=` variants map to the same entry. Convert the payload into the v2 model at the edge. Partners keep working unchanged.
4. **Migrate the 60 by telemetry.** Record API version and `$type` values per partner, publish a sunset date with `Deprecation` and `Sunset` headers, and work through the long tail with the partner managers.
5. **Guardrails.** Set CA2326 to CA2330 as errors in `.editorconfig`. Add a test that posts an unknown `$type` and expects a 400. Make "no type names on the wire" a design-review rule.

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

If partners don't put `documentType` first, set `AllowOutOfOrderMetadataProperties = true`. Learn warns it can cause over-buffering on very large objects, so pair it with a request size limit.

**3. Key trade-offs**

- **Binder allow-list:** a fast fix with no partner impact, but it is still a type-name protocol. One careless edit to the list reopens the hole, so treat it as temporary.
- **Explicit discriminator:** safe by construction and readable by any language, but it needs a v2 contract and a migration programme.
- **Signing payloads,** the other option CA2326 lists, proves where a payload came from, not that its contents are safe. Use it on top of the allow-list, never instead of it.
- **Running two versions** costs test effort for months. The sunset date is what keeps that cost bounded.

#### Follow-up question and quick answer

> **Follow-up:** Some partners send `$type` values you have never seen but that are legitimate. Do you widen the allow-list automatically?
>
> **Quick answer:** No. Unknown values get a 400 with a clear error code, and someone reviews each one before adding a mapping to a business discriminator. An allow-list that grows from traffic is an allow-list the attacker writes.

> 🔗 **Go deeper:** [Injection: when data becomes code](#sec-owasp-web-api/h-4-injection-when-data-becomes-code) · [Secure code review checklist by category](#sec-owasp-web-api/h-template-4-secure-code-review-checklist-by-category)

### Q492. One new enum value crashes 40 partner apps

> **Scenario.** A public transport agency adds a new value to an enum in a v1 timetable response, treating it as a non-breaking additive change; 40 partner apps built from generated clients crash while deserialising. Why was it breaking after all, and which contract and serialisation rules prevent it?

#### Architectural answer

**1. Root cause / core challenge**

"Additive" depends on which way the data flows. A new enum value in a **request** is safe, because old clients simply never send it. A new value in a **response** narrows nothing on the server, but it breaks every client that compiled the old list into a closed type.

The OpenAPI `enum` on `vehicleMode` said, in effect, "these are all the values there will ever be". Code generators believed it. They emitted a language enum plus a strict converter, and strict converters reject unknown members by default: System.Text.Json's `JsonStringEnumConverter`, Jackson in Java and Swift's `Codable` all throw. One unknown string fails the whole timetable document, not one field, so the app crashes or shows an empty board.

If the agency had sent enums as integers, the apps would not have crashed. They would have received an undefined value and quietly dropped into a `default:` branch, which is worse because nobody notices.

How to prove it:

- Partner crash reports name the deserialiser exception and the `vehicleMode` path.
- The crash rate starts at the deployment that first emitted the value.
- Diff the published OpenAPI documents: the only change is one more item in a response `enum`.

**2. Production architectural fix**

1. **Stop the bleeding.** Feature-flag the new value off in v1. Map it to the nearest existing value, for example rail-replacement services shown as `bus`, and carry the precise meaning in a new optional field such as `modeDetail`. Unknown properties are far safer than unknown enum members, because most generated clients ignore extra fields.
2. **Freeze v1 response enums.** New values appear only in a new API version, or when a client opts in with a request header that its generated code doesn't send by accident.
3. **Make enums open by contract from v2.** Document every response enum as extensible. The Azure API guidelines say to use extensible enums unless the set will never change, and to tell customers that new values may appear. In OpenAPI, model them as strings with known values (AutoRest reads `x-ms-enum` with `modelAsString: true`), and state the unknown-value rule in the description.
4. **Serialise enums as stable strings.** Use `JsonStringEnumConverter<T>`, which is the variant Native AOT supports, and pin wire names with `[JsonStringEnumMemberName]` (.NET 9 and later). Renaming a C# member must never rename the wire value.
5. **Ship tolerant clients.** Generate the agency's official SDKs with an unknown fallback. openapi-generator's `enumUnknownDefaultCase` option, off by default, adds a catch-all case. In .NET you can use a string-backed struct, as the Azure SDK guidelines allow, so unknown values survive a round trip.
6. **Guardrails.**
   - Run an OpenAPI diff in CI that fails when a closed response enum gains a value.
   - Run consumer-driven contract tests against the top partners' published expectations.
   - Release new values to a canary group of partners first.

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

Use this in your own SDK, not on the server: the server should still reject unknown values in requests, as the Azure guidelines advise.

**3. Key trade-offs**

| Rule | Gain | Cost |
| --- | --- | --- |
| Freeze v1, add values in v2 | Zero surprise for partners | Version sprawl and slower feature delivery |
| Open enums with an `Unknown` fallback | Additions become safe | Clients must design an "unknown mode" user experience |
| Opt-in header | Gradual rollout | Two code paths and a test matrix |
| String enums | Readable, evolvable | A few more bytes than integers |

#### Follow-up question and quick answer

> **Follow-up:** Isn't telling 40 partners to "handle unknown values" just shifting your bug onto them?
>
> **Quick answer:** Partly, which is why the server also freezes v1. But an open contract is the only honest model for a timetable whose modes will change. Publishing it, shipping SDKs that already handle it and testing against partner contracts turns a crash into a grey "other service" label.

> 🔗 **Go deeper:** [The tolerant reader](#messaging-schemas/h-the-tolerant-reader) · [Safe changes and breaking changes](#messaging-schemas/h-safe-changes-and-breaking-changes) · [API versioning in ASP.NET Core](#services-gateways/h-api-versioning-in-asp-net-core)

### Q493. Parsing 120,000 small IoT messages a second

> **Scenario.** A manufacturing IoT ingestion API receives 120,000 small JSON messages per second, and parsing dominates CPU across 30 instances. Do you change the wire format to Protobuf, MessagePack or CBOR, batch on the device, or optimise the parser, and how do firmware constraints change the answer?

#### Architectural answer

**1. Root cause / core challenge**

That is 4,000 messages a second per instance (120,000 ÷ 30), each a few hundred bytes. With payloads that small, the cost is mostly **per message**, not per byte: an HTTP request with TLS and headers, authentication and routing, a deserialiser set up for one tiny object, and a log line.

"Parsing dominates" in a profile often means the parse path is wasteful, not that JSON is slow. Common culprits:

- reading the body into a `string`, which transcodes UTF-8 to UTF-16;
- reflection-based metadata, or new `JsonSerializerOptions` per call;
- a `JsonDocument` DOM per message.

A binary format shrinks per-byte work, not the larger per-message share.

How to prove it:

- Split a `dotnet-trace` CPU profile into Kestrel and TLS, middleware, deserialisation and your own code.
- Read the allocation rate and Gen0 collections per second with `dotnet-counters`.
- Benchmark one captured message three ways with BenchmarkDotNet: today's path, source-generated and `Utf8JsonReader`.

**2. Production architectural fix**

Order the steps by payoff over risk; firmware comes last because it is hardest to undo.

1. **Fix the server parse path** (days of work, no device change).
   - Deserialise straight from the UTF-8 request body.
   - Use a source-generated `JsonSerializerContext`. Learn says metadata mode removes runtime metadata collection for both serialisation and deserialisation. The fast-path mode helps only serialisation.
   - Cache one options instance. For the hottest schema, a hand-written `Utf8JsonReader` loop into a struct avoids most allocations.
2. **Batch on the device.** This is the biggest lever. Send 50 readings per message, as a JSON array or a columnar object with each key written once, and you have 2,400 requests a second instead of 120,000 (illustrative). The fixed HTTP and authentication cost is amortised 50 times. It needs a RAM buffer, a flush every second or two or at N readings, and alarms that bypass the batch. Firmware without over-the-air updates can't batch: the first place firmware changes the answer.
3. **Stop terminating telemetry in a web API.** Put Azure IoT Hub in front. You get per-device identity, persistent MQTT or AMQP connections instead of a request per reading, and an Event Hubs-compatible endpoint your instances read in batches with checkpoints. Paid tiers meter the daily quota in 4 KB blocks, so a 200-byte message costs as much quota as a 4 KB one: another reason to batch. The acknowledgement now means "durable in the hub", the lesson of [Q441](#sa-m09/h-q441-unbounded-channel-loses-acknowledged-meter-readings).
4. **Change the wire format last, and only where measurements justify it.**
   - **Protobuf:** a schema, generated code and field numbers that evolve well. It needs a microcontroller library and a schema pipeline.
   - **CBOR:** an IETF standard that needs no schema, a common choice on constrained devices. .NET reads it with `System.Formats.Cbor`'s `CborReader`.
   - **MessagePack:** compact and schema-less, but you need your own evolution conventions.

   Serve every format side by side behind `Content-Type` while old firmware remains in the field, which can be years.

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
| Server parser | Moderate, immediate | None | Hand-written parsers need fuzz tests |
| Device batching | Largest | Buffer RAM, new flush logic | Buffered readings lost on power cut; latency of seconds |
| IoT Hub in front | Removes HTTP-per-reading cost; durable ingestion | SDK or MQTT client on the device | New service to run and pay for |
| Binary format | Smaller, faster per byte | Library flash and RAM, schema tooling | Mixed fleet for years; harder debugging |

If the fleet can't be updated, the answer is server fixes plus an edge gateway, such as IoT Edge, that batches and converts on the factory floor.

#### Follow-up question and quick answer

> **Follow-up:** After batching, one malformed reading poisons a 50-reading message. What do you do?
>
> **Quick answer:** Validate per reading, not per message. Accept the good readings, quarantine the bad ones with device and batch IDs, and count rejections per firmware version, so a bad release shows up as one rising line, not lost data.

> 🔗 **Go deeper:** [Serialisation formats](#messaging-schemas/h-serialisation-formats) · [Event Hubs: throughput and partitions](#sd-numbers/h-event-hubs-throughput-and-partitions) · [Jittered reconnects for 50,000 IoT gateways](#sa-m05/h-q240-jittered-reconnects-for-50-000-iot-gateways)

## Real-time and long-running work: SignalR at scale and backpressure (Q494–Q500)

### Q494. Six SignalR instances without affinity or a backplane

> **Scenario.** A sports-betting app scales its self-hosted SignalR hub from one to six App Service instances; 30% of clients now fail negotiation and fall back to long polling, and group messages reach only some users. Which two scale-out requirements were missed, and do you add a backplane or move to Azure SignalR Service?

#### Architectural answer

**1. Root cause / core challenge**

On one instance, two things were free that six instances take away.

- **Sticky sessions.** Without SkipNegotiation, a SignalR connection is a sequence of requests: `POST /negotiate` returns a connection token, then the client opens the WebSocket, or the SSE or long-polling requests, carrying that token. Learn says the same server process must handle every HTTP request for a connection. If the connect lands on a different instance, that instance has never heard of the token and returns a 404. The client then tries the next transport, which explains the "fall back to long polling".
  - App Service turns ARR affinity on by default, so either someone turned it off, perhaps following stateless-API advice as in [Q10](#sa-m01/h-q10-arr-affinity-pins-traffic-to-one-instance), or some clients don't return the `ARRAffinity` cookie.
  - The 30% is usually that cookie-less slice: native clients without a cookie store, or cross-origin browser clients whose negotiate request is sent without credentials.
- **A backplane.** Group membership and connections live in each instance's memory. `Clients.Group("match-1234").SendAsync` on instance 2 reaches only the group members connected to instance 2. With six instances, each send reaches roughly a sixth of the group.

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

How to prove it: in App Service HTTP logs, find a negotiate on one `ComputerName` followed by a 404 on the hub path from the same client on another. Then send a test group message and count receipts per instance.

**2. Production architectural fix**

1. **Mitigate in minutes.** Turn session affinity on and check that **Web sockets** is set to **On** (the default is Off). For cross-origin web clients, enable CORS with credentials so the cookie travels. This fixes negotiation. It does not fix groups.
2. **Durable fix: move to Azure SignalR Service in Default mode.** Add `AddAzureSignalR()` and keep the hubs unchanged. Clients are redirected to the service, which holds every connection and doubles as the backplane. Each instance keeps only a few server connections to it. Learn lists three gains:
   - App Service needs no sticky sessions and no WebSockets setting;
   - the app scales on messages, not connections;
   - the hub uses no more connection resources than an ordinary web app.

   Learn recommends the service for SignalR apps hosted on Azure.
3. **Choose the Redis backplane only if you must self-host,** for example because of data-residency or on-premises latency limits. It still needs affinity. Every instance still holds its own client connections. Each instance must scale on connection count.
4. **Deployments.** In Default mode, connections drop when their hub server goes offline. Configure the SDK's graceful shutdown (`MigrateClients` or `WaitForClientsClose`, shape only — check the current docs) and use the client's automatic reconnect with jittered back-off, so a slot swap at kick-off doesn't reconnect everyone at once.
5. **Guardrails.** A synthetic test that joins a group through two different instances and asserts both receive the message. Alerts on negotiate 404s and on the share of connections using long polling.

**3. Key trade-offs**

| Option | Gain | Cost |
| --- | --- | --- |
| Affinity only | Instant, free | Groups still broken; uneven load |
| Redis backplane | Self-hosted, familiar | Affinity still required; Redis is now on the hot path; instances scale with connections |
| Azure SignalR Service | Managed connections, no affinity, built-in fan-out | Unit-based cost per connection and message; one extra hop of latency |

For a betting app with match-day spikes, the managed service wins: the connection surge lands on the service, and the hubs scale on bet volume.

#### Follow-up question and quick answer

> **Follow-up:** Can you avoid affinity without the managed service?
>
> **Quick answer:** Only if every client uses WebSockets only with SkipNegotiation enabled. Then there is a single request per connection, so nothing needs to stick. You give up the transport fallback for clients behind proxies that block WebSockets, and you still need a backplane for groups.

> 🔗 **Go deeper:** [Scaling WebSockets: the connection is state](#sd-scaling/h-scaling-websockets-the-connection-is-state) · [Session affinity: avoid it, then do it properly](#az-load-balancing/h-session-affinity-avoid-it-then-do-it-properly) · [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service)

### Q495. Moving driver-tracking hubs to Serverless mode

> **Scenario.** A courier firm's driver-tracking app uses Azure SignalR Service in Default mode with hubs on App Service, and the team wants to move hub logic to Azure Functions to cut cost. What changes in Serverless mode for who holds connections and how client messages reach you, and what do you lose?

#### Architectural answer

**1. Root cause / core challenge**

The two modes have different owners for the conversation.

- **Default mode.** Hub servers open server connections to the service. Each client is pinned to one hub server for its lifetime (Learn calls this connection stickiness), and its invocations run hub code there. That code has `Context`, per-connection state and the full ASP.NET Core SignalR pipeline.
- **Serverless mode.** There is no hub server, and the service rejects server connections. It holds the client connections alone.
  - **Client to server:** every client invocation, and every connected or disconnected event, becomes an HTTP POST webhook to an **upstream endpoint**. With Functions, that is the SignalR trigger at `/runtime/webhooks/signalr`, authenticated with the `signalr_extension` key. If no upstream is configured, client messages are ignored.
  - **Server to client:** the output binding, the REST API or the management SDK.
  - **Connecting:** a `negotiate` HTTP function issues the token.

The cost question turns on direction. Drivers mostly *send* locations. Illustratively, 5,000 drivers sending a fix every 5 seconds is 1,000 upstream webhooks a second, which is 86.4 million function executions a day. The SignalR bill is unlikely to fall. In Learn's billing example, a client message forwarded to the app server is already a billed outbound message, so check how upstream deliveries are metered before you count any saving there. So you swap always-on App Service instances for per-execution Functions charges. That only saves money if the traffic is light or spiky.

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

1. **Measure first.** Use the Messages and Connections metrics to split client-to-server from server-to-client volume.
2. **Split the paths.** Send driver locations over a plain HTTPS endpoint, or Event Hubs, in small batches. Use Serverless SignalR only to *push* positions to dispatchers and customers through the output binding. Push-only fan-out is what Serverless does best: no upstream, no hub servers.
3. **If client invocations must stay,** create a *new* SignalR resource in Serverless mode rather than switching the live one. Learn advises separate resources for mixed scenarios. Then:
   - use the isolated worker model, because in-process support ended on 10 November 2026;
   - use the class-based `ServerlessHub` for negotiate, groups and `ClientManager`;
   - put managed-identity authentication on the upstream, or keep the function key behind a Key Vault reference. The `X-ASRS-Signature` header is an HMAC over the connection ID only, so it doesn't protect the body.
4. **Move state out of memory.** Each webhook may run on a different instance, so the latest driver position, the trip-to-group mapping and deduplication go to a store such as Redis or Cosmos DB. Use idempotent handlers keyed on driver ID and timestamp, and don't assume that two invocations arrive in order.
5. **Plan for cold starts on negotiate.** On Flex Consumption, keep always-ready instances for the HTTP functions so reconnect storms after a mobile network blip don't time out.

**What you lose:**

- connection stickiness and in-memory per-connection state;
- client-to-server streaming (`StreamInvocation` is not supported);
- the synchronous hub pipeline, so authorisation moves to negotiate time and to checks inside each function;
- WebSocket efficiency on the inbound path, because each message is now an HTTP request.

The service FAQ still labels upstream endpoints as preview, so check their status and the retry behaviour before you depend on them.

**3. Key trade-offs**

- **Push-only Serverless** is cheaper and simpler for fan-out, but driver ingestion needs its own endpoint.
- **Full Serverless with upstream** means no servers to run. Every client message becomes a billed execution with added latency, and there is no ordering or stickiness.
- **Staying in Default mode** and shrinking the plan is often the cheapest answer for chatty bidirectional traffic. Right-size it, autoscale on CPU and use graceful shutdown.
- If the hubs idle overnight, scale-to-zero Functions beat an always-on plan.

#### Follow-up question and quick answer

> **Follow-up:** A dispatcher's client calls `invoke` and expects a return value. Does that still work in Serverless mode?
>
> **Quick answer:** Don't rely on it. Redesign the call as `send` plus a pushed result message tagged with a correlation ID, which also survives retries and webhook reordering. Check the current docs if you need true request and response semantics. If many flows need them, that is a sign the workload belongs in Default mode.

> 🔗 **Go deeper:** [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service) · [Managed vs self-managed WebSockets](#sd-case-chat/h-managed-vs-self-managed-websockets) · [Cold start anatomy on Windows Consumption](#sa-m01/h-q12-cold-start-anatomy-on-windows-consumption)

### Q496. Conflating bid fan-out to 80,000 watchers

> **Scenario.** A live-auction platform broadcasts every bid to a group of 80,000 watchers; at 50 bids a second for a star lot, Azure SignalR Service delivery lags 12 s behind and the monthly bill spikes. How do you redesign the fan-out with conflation, throttled snapshots or group sharding, and what do bidders lose?

#### Architectural answer

**1. Root cause / core challenge**

The design multiplies every bid by the audience, and both the throughput ceiling and the bill are set by that product.

- **The arithmetic.** 50 bids a second × 80,000 watchers = **4,000,000 outbound messages a second**.
- **The ceiling.** Learn's performance guide benchmarks broadcast at about 200,000 outbound messages a second for Unit 100, and 2,000,000 for Unit 1000 (Premium_P2), with 2 KB messages. So the hot lot needs 20 times what Unit 100 delivers, and twice what even the largest benchmarked tier does. The service can't drain the queue, so delivery falls further behind every second the lot stays hot. The 12 s lag is that backlog.
- **The bill.** Learn says only **outbound** messages are billed, with each 2 KB counting as one message. 80,000 connections need at least 80 units, at 1,000 connections each. Those include 1,000,000 messages per unit per day, so 80 million a day in total. One minute of this lot sends 240 million, which is three days of the included allowance.

Watchers don't need 50 updates a second: no human reads a price that changes every 20 ms.

How to prove it: outbound message count tracks bid rate × group size, Server Load sits near 100% during the lot, and client-side lag (server timestamp versus arrival) grows steadily once the lot heats up.

**2. Production architectural fix**

1. **Separate correctness from display.** The bid API is the only judge of a bid. It accepts or rejects against the current price in the database with an optimistic check, and returns the outcome in the HTTP response. The real-time stream becomes a view, never the source of truth.
2. **Conflate watchers to snapshots.** One **lot ticker** per lot keeps only the latest state: price, masked leader, bid count, a monotonic sequence number and the closing time. It publishes a snapshot at a fixed rate, illustratively 2 a second, and only when something changed. 80,000 × 2 = 160,000 messages a second, under the Unit 100 broadcast benchmark and 25 times fewer than today. Clients drop any snapshot with a lower sequence number. Keep the payload under 1 KB.
3. **Split the audience.** Put active bidders on this lot, a few hundred, in a separate group. They get every price change. That costs little: 500 × 50 = 25,000 messages a second at the peak. Each bidder also gets **personal events**, "outbid" and "accepted", through `Clients.User`, sent straight from the bid API.
4. **Shard only for capacity, not cost.** Sharding watchers across several groups or SignalR instances, with multiple endpoints, spreads the load. It doesn't reduce the message count. Use it when one instance's unit ceiling is the limit. Avoid thousands of tiny groups: Learn notes that routing cost dominates when you send to many small groups.
5. **Guardrails.** Run exactly one ticker per lot, holding a lease, so two tickers can't double the traffic. Alert on Server Load above 70%, the level below which Learn says latency stays low, and load-test a star lot before the sale.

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
| Snapshots for watchers | About 25 times fewer messages, and lag is bounded at about 500 ms | Watchers lose the bid-by-bid ticker. Serve history from a paged REST endpoint |
| Full stream for bidders only | The people with money at stake see every change | Group membership must follow who is bidding |
| Personal outbid events | Correctness doesn't depend on the broadcast | One more send path to test |

What bidders lose: nothing that decides the outcome. Their own results arrive at once. A bid placed against a price that is 500 ms old may be rejected, and the response carries the current price. Proxy (maximum) bidding and a soft-close extension stop that latency from deciding the final seconds.

#### Follow-up question and quick answer

> **Follow-up:** Marketing wants the "bids flying in" animation back for watchers. How do you give it to them cheaply?
>
> **Quick answer:** Put the bid count and the last few increments inside each snapshot, and let the client animate them locally across the 500 ms window. It looks live, and it costs no extra messages.

> 🔗 **Go deeper:** [Real-time on Azure: Web PubSub vs SignalR Service](#sd-networking/h-real-time-on-azure-web-pubsub-vs-signalr-service) · [Capacity planning on a napkin](#services-scale/h-capacity-planning-on-a-napkin)

### Q497. SignalR access tokens leaking into logs

> **Scenario.** An exam-proctoring platform's SignalR JavaScript client sends its access token in the query string, because browsers cannot set WebSocket headers; a log review finds valid tokens in Application Gateway access logs and Application Insights request URLs. What is the exposure, and how do you redesign token handling and logging?

#### Architectural answer

**1. Root cause / core challenge**

The transport is not the problem. Learn says receiving the token in the query string is "generally as secure" as the `Authorization` header over HTTPS, because TLS protects the URL in transit. The problem is that **URLs get logged**:

- Application Gateway v2 access logs record `requestQuery` and `originalRequestUriWithArgs`.
- Learn's SignalR security page says ASP.NET Core logs every request URL, query string included, at `Info` level by default.
- Request telemetry can store the full URL.

So every bearer token the browser uses for WebSockets or Server-Sent Events gets copied into stores with broad read access and long retention: Log Analytics, storage archives and SIEM exports.

The exposure:

- **Replay.** Anyone who can read the logs can present a still-valid token. If the hub accepts the platform's general API token, the attacker gets the whole API as a candidate or proctor, not just the hub. That could mean viewing proctoring events or acting on flags.
- **Lifetime.** Tokens stay usable until `exp`, and self-contained JWTs can't easily be recalled.
- **Personal data.** Name and email claims now sit in logs.

How to prove it: in `AGWAccessLogs` and `AppRequests`, search for rows where the query contains `access_token=`. Count the distinct tokens. Then decode the `exp` claim in a secure environment, never printing the token, and count how many were still valid when logged and who could read those tables.

**2. Production architectural fix**

1. **Contain now.**
   - Narrow read access on the workspace and its exports.
   - Rotate the signing key if you mint the tokens yourself.
   - Delete affected rows with the Log Analytics delete or purge operations. Both are irreversible, so check the current docs for limits first.
2. **Stop new leaks at ingestion.** `AGWAccessLogs` and `AppRequests` both support data collection rule (DCR) transformations, so mask the token in every URL or query column before it lands. DCRs only affect Log Analytics. Remove or lock down diagnostic-setting copies to storage or Event Hubs.
3. **Fix app logging.**
   - Set `Microsoft.AspNetCore.Hosting` to `Warning`, as Learn suggests, or log through middleware that drops `access_token`.
   - The OpenTelemetry ASP.NET Core instrumentation redacts query values by default from version 1.8.1. Confirm your version, and make sure nobody set `OTEL_DOTNET_EXPERIMENTAL_ASPNETCORE_DISABLE_URL_QUERY_REDACTION`.
4. **Shrink what a leaked token is worth.** Never put the general API token in a URL.
   - **Self-hosted hub:** the browser exchanges its session for a **hub-only ticket**. The audience is the hub, the lifetime is illustratively 2 minutes, and the claims are minimal. A WebSocket authenticates only at connect, so the ticket can expire straight afterwards.
   - **Azure SignalR Service:** the browser's own token goes only to `negotiate`, which is a POST and carries the header. The URL carries the service-issued token, so set a short `AccessTokenLifetime` and a minimal `ClaimsProvider`.
   - **SSE and long polling:** Learn notes these connections fail without fresh tokens, because `accessTokenFactory` runs before every HTTP request. Set `CloseOnAuthenticationExpiration` so that sockets don't outlive the token.
5. **Better still: no token in the URL.** Use a backend-for-frontend with an HttpOnly cookie. Learn notes a YARP proxy can add the `Authorization` header to the proxied WebSocket. See [Q231](#sa-m05/h-q231-token-theft-from-local-storage-and-the-bff-fix).
6. **Guardrail.** Run a scheduled KQL alert on any `access_token=` in any table.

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

- **Short hub tickets** mean one extra round trip per connect, and reconnect logic must fetch a new ticket.
- **Cookies through a BFF** remove tokens from URLs, but add a proxy hop and need CSRF and origin checks on the WebSocket.
- **`CloseOnAuthenticationExpiration`** forces reconnects, so the client must resubscribe cleanly. .NET 11's authentication refresh avoids this, but evaluate it before adopting it.

#### Follow-up question and quick answer

> **Follow-up:** Why not just turn off Application Gateway access logs?
>
> **Quick answer:** You lose the evidence you need for incidents and WAF tuning, and the app and telemetry logs still leak. Keep the logs, but mask at ingestion. And make anything that does leak short-lived and limited to the hub.

> 🔗 **Go deeper:** [Revocation: the hard truth about self-contained tokens](#sec-tokens/h-revocation-the-hard-truth-about-self-contained-tokens) · [Template 2: token lifetime and revocation policy](#sec-tokens/h-template-2-token-lifetime-and-revocation-policy)

### Q498. Choosing a one-way push transport for 200,000 browsers

> **Scenario.** A SaaS operations dashboard must push one-way live updates to 200,000 browsers, many behind corporate proxies that break WebSockets. Do you choose SignalR via Azure SignalR Service, Server-Sent Events from your own API, or Azure Web PubSub, and what evidence decides it?

#### Architectural answer

**1. Root cause / core challenge**

The choice depends on three things: which transports survive your customers' networks, who runs 200,000 long-lived connections, and how many messages a second you pay to fan out.

- **Azure Web PubSub.** Learn says its native clients connect with "the standard WebSocket protocol". On its own it doesn't solve the proxy problem. The Web PubSub for Socket.IO variant can fall back to long polling, but that means adopting Socket.IO. Check the current docs.
- **Azure SignalR Service.** Negotiation offers WebSockets, Server-Sent Events and long polling, and the client falls back automatically.
  - **Scale.** Each unit holds 1,000 connections, and Standard tops out at 100 units per instance. So 200,000 connections means about 200 units on Premium_P2, or two instances behind multiple endpoints.
  - **SSE token lifetime.** The troubleshooting guide says the default client token lasts one hour, so SSE connections drop hourly unless the client reconnects.
  - **Transport speed.** Learn ranks WebSockets fastest, then SSE, then long polling.
- **SSE from your own API.** .NET 10 has `TypedResults.ServerSentEvents` over `IAsyncEnumerable<SseItem<T>>`. It is plain HTTP, so it passes many proxies that block the WebSocket upgrade. You then own everything the service would have done:
  - a backplane that delivers each update to every instance;
  - reconnect storms on every deployment;
  - resuming with `Last-Event-ID`;
  - edge idle timeouts;
  - the browser's per-host connection limit on HTTP/1.1, which MDN puts at six, so multiple tabs can exhaust it.

**2. Production architectural fix**

Decide with evidence, in this order:

1. **Measure transport survival in customer networks.** Ship a canary SignalR client to a sample of tenants, with logging on. Record which transport negotiation settles on, and the time to first message.
   - **Three outcomes per tenant:** WebSockets work, SSE works, or SSE arrives buffered. Buffered means the first event shows up only after many seconds, because the proxy holds the streamed response.
   - **What the mix means.** If most failing tenants buffer SSE, only long polling gets through. That favours SignalR Service. If SSE streams cleanly, all three options except plain Web PubSub remain open.
2. **Model the message bill.** Outbound messages a second = connections × updates per connection a second. Illustrative: 200,000 × one update every 5 s is 40,000 a second. That is comfortable at that scale, and the bill grows linearly with update rate. Conflate per tenant, as in [Q496](#sa-m10/h-q496-conflating-bid-fan-out-to-80-000-watchers), before you buy units.
3. **Confirm the direction stays one-way.** If acknowledgements or commands are on the roadmap, a bidirectional service saves a rebuild.
4. **Price the operations.** Running your own SSE means about 20 instances holding 10,000 streams each (illustrative), plus a backplane, plus deployment draining. Compare that with the cost of the units.

My default for this scenario is **Azure SignalR Service in Default mode**. It gives WebSockets where they work and falls back automatically where they don't, with no connection tier to run. I'd choose **your own SSE** when the canary shows SSE streams cleanly almost everywhere, updates are coarse, and the team already runs a backplane. In that case the unit cost is money spent on a problem you don't have.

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
| Azure SignalR Service | Managed connections, automatic fallback to SSE or long polling | Needs Premium_P2 or two instances at this scale, and you pay per outbound message |
| Your own SSE | No per-message bill, and plain HTTP | You run the backplane, resume and draining, and `EventSource` can't set headers, so you need cookies or the URL-token hygiene from [Q497](#sa-m10/h-q497-signalr-access-tokens-leaking-into-logs) |
| Azure Web PubSub | Simple pub/sub and good for WebSocket-native clients | Native clients use WebSocket only, so it doesn't fix this proxy problem |

#### Follow-up question and quick answer

> **Follow-up:** A large customer's proxy buffers SSE and kills long polling after 30 s. What now?
>
> **Quick answer:** Long polling under 30 s still works: set the poll timeout below the proxy's limit. If even that fails, fall back to plain periodic polling of a cached snapshot endpoint for that tenant, and ask them to allow-list the service host for WebSockets.

> 🔗 **Go deeper:** [Real-time: polling, long polling, SSE, WebSockets and WebTransport](#sd-networking/h-real-time-polling-long-polling-sse-websockets-and-webtransport) · [The long-lived connection problem](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8)

### Q499. Asynchronous request-reply for a 30-underwriter quote

> **Scenario.** An insurer's quote-comparison endpoint calls 30 underwriters synchronously and takes two to five minutes; the edge times out first, brokers retry, and each quote is computed up to three times. How do you redesign it as an asynchronous request-reply flow, and what changes for clients and the API contract?

#### Architectural answer

**1. Root cause / core challenge**

The endpoint promises an answer on one HTTP connection, but the work outlives every timeout in the path.

- **The timeouts.** Front Door's origin response timeout defaults to 60 s and goes no higher than 240 s. App Service's front end cuts requests at about 230 s. Both appear in [Q159](#sa-m04/h-q159-slow-mobile-uploads-time-out-at-the-edge). A two-to-five-minute job can't fit.
- **What happens on timeout.** The edge returns a 504, but nothing cancels the origin, so the computation runs on to completion with no one waiting. The broker can't tell a lost response from a request that never arrived, so it retries. Each retry starts a fresh fan-out.
- **The cost.** Three computations × 30 underwriters = **90 underwriter calls per quote**. Some underwriters rate-limit or charge per call, which makes things slower still.

How to prove it:

- Front Door logs show 504s with `OriginTimeout` and `TimeTaken` pinned at the timeout.
- Application Insights shows the same operations finishing with a 200 after two to five minutes.
- Group requests by broker and payload hash. You'll find two or three computations within minutes of each other.

**2. Production architectural fix**

1. **Contain now.** Make the current endpoint single-flight. Key in-flight work on broker ID plus request hash, and let a retry attach to the running computation instead of starting another.
2. **New contract: `POST /v2/quote-requests`.** It requires an `Idempotency-Key` header.
   - Validate synchronously and return 400 for bad input.
   - Persist an operation row and a transactional-outbox message, then return **202 Accepted** with `Location: /v2/quote-requests/{id}` and `Retry-After`.
   - The Architecture Center pattern says a duplicate key should return the existing status resource instead of queueing new work. Reject a reused key with a different payload, as in [Q215](#sa-m05/h-q215-idempotency-keys-for-a-timed-out-debit).
3. **Status resource.**
   - `GET` returns 200 with `status` (Pending, Running, Succeeded, Failed or Canceled), `createdAt`, `lastUpdatedAt` and `percentComplete`, for example 18 of 30 quotes.
   - On completion it returns **303 See Other** to `/v2/quotes/{id}`. Learn prefers 303 over 302 because some clients replay the POST on a 302.
   - `DELETE` cancels, errors use RFC 9457 problem details, and an `Expires` header states how long results are kept.
4. **Orchestrate the fan-out.**
   - Use a Service Bus queue with duplicate detection, with the operation ID as `MessageId`. It starts a Durable Functions orchestration.
   - The orchestration fans out 30 activities. Each races a durable timer, so every underwriter has its own deadline. The run has an overall deadline too.
   - Record each quote as it lands, so status reflects partial results and a slow underwriter can't hold the rest hostage, as in [Q232](#sa-m05/h-q232-mobile-bff-fan-out-with-deadlines-and-partial-responses).
   - Pass the operation ID downstream as the underwriter's idempotency key wherever they support one.
5. **Notify, don't only poll.**
   - Brokers can register a webhook. Sign it with HMAC and verify it as in [Q439](#sa-m09/h-q439-timing-safe-hmac-checks-for-payment-webhooks).
   - The broker portal can subscribe over SignalR, and polling with `Retry-After` stays as the baseline.
6. **Migrate clients.**
   - Publish the v2 OpenAPI with its 202, 303 and status schema, and regenerate the SDKs.
   - Keep v1 as a façade over v2 that waits up to a safe budget, illustratively 45 s. It returns the quotes received so far, marked incomplete, with a link to the v2 status resource.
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

- **Client work.** Brokers must store keys, poll or receive webhooks, and follow a 303. Integrations built on low-code tools may handle 202 differently, so test them.
- **More moving parts:** an outbox, a queue, an orchestration and a results store, each with retention.
- **Partial results** need business rules: what is the minimum number of quotes worth showing, and does a late underwriter amend a finished comparison?

#### Follow-up question and quick answer

> **Follow-up:** A broker polls every second, ignoring `Retry-After`. How do you protect the status endpoint?
>
> **Quick answer:** Serve status from a cache or read model, not the orchestration store. Rate-limit per broker, return 429 with `Retry-After`, and steer heavy pollers to webhooks.

> 🔗 **Go deeper:** [How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) · [Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail) · [Timeouts and deadlines](#services-resilience/h-timeouts-and-deadlines)

### Q500. Streaming 2 GB uploads instead of IFormFile

> **Scenario.** A document-management API accepts uploads of up to 2 GB through `IFormFile`; at 40 concurrent uploads, instances fill their temporary disk and memory, and unrelated endpoints stall. How do you stream uploads end to end, apply size limits and backpressure, and when do you hand uploads straight to Blob Storage?

#### Architectural answer

**1. Root cause / core challenge**

`IFormFile` is buffered model binding, which means the whole file lands on the instance before your code runs.

- **The disk.** Learn says any buffered file over 64 KB moves to a temp file in `ASPNETCORE_TEMP`, or the user's temp folder. 40 concurrent 2 GB uploads is up to 80 GB of temp files, on disks shared with logs and the app.
- **The limits were raised for every endpoint.** Kestrel's default body limit is 30,000,000 bytes, about 28.6 MB, and `MultipartBodyLengthLimit` defaults to 128 MB. To accept 2 GB, someone raised both. Every endpoint now accepts 2 GB bodies.
- **The memory.** Handlers that then copy the file into a `MemoryStream` or `byte[]` put gigabytes on the large object heap ([Q430](#sa-m09/h-q430-loh-churn-from-buffered-photo-uploads)). A single `byte[]` or `MemoryStream` can't even hold a full 2 GiB file.
- **Why other endpoints stall.** Disk I/O saturates and gen2 GCs pause every request on the instance. Learn warns that a site buffering too many uploads "crashes when it runs out of memory or disk space."

How to prove it:

- Instance disk use on the temp path climbs with the number of concurrent uploads.
- `dotnet-counters` shows LOH size and gen2 count rising.
- The p95 of unrelated endpoints tracks concurrent uploads, not their own traffic.

**2. Production architectural fix**

1. **Contain now.**
   - Put a concurrency limiter on the upload endpoint, illustratively 4 per instance with `QueueLimit = 0`. Reject with 503 and `Retry-After`.
   - Restore Kestrel's global `MaxRequestBodySize`, and raise it only on the upload route.
2. **Stream through the API.** Drop `IFormFile`.
   - The simplest contract is `PUT` with `application/octet-stream`. If you must keep multipart, use `MultipartReader` with form model binding disabled, as Learn shows.
   - Raise the limit per request through `IHttpMaxRequestBodySizeFeature` before reading, after checking `IsReadOnly`. Reject an oversized `Content-Length` with 413 up front.
   - Pipe `Request.Body` into `BlockBlobClient.UploadAsync`. Memory is then bounded by block size × concurrency, not file size.
   - **Backpressure** is natural: Kestrel reads only as fast as Blob Storage accepts, and TCP flow control slows the client. Keep `MinRequestBodyDataRate` so that stalled clients get cut off.
3. **Hand large files straight to Blob Storage.** Do this when files are large, illustratively over 100 MB, when clients can use the Storage SDK, and when you don't need to transform bytes inline.
   - `POST /uploads` authorises the user, creates a Pending document record and returns a **user delegation SAS** for one blob name in a quarantine container. The SAS allows create and write only and expires quickly. The delegation key itself can last at most 7 days.
   - The client uploads in blocks, in parallel, and can resume. The API never touches the bytes.
4. **Close the loop.**
   - Subscribe Event Grid to `BlobCreated`, filtered on the commit API ([Q270](#sa-m06/h-q270-data-lake-blobcreated-events-before-files-are-committed)).
   - Enable **Defender for Storage on-upload malware scanning**, which Learn says triggers on `BlobCreated` and reports through index tags and Event Grid.
   - Promote clean files to the live container and mark the document Available.
5. **Guardrails.** Per-tenant quotas, a lifecycle rule for abandoned quarantine blobs, and alerts on temp disk and 413/503 rates.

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
| Streaming through the API | One contract, inline validation and hashing, private storage | The API still carries every byte and holds connections for minutes |
| Direct to Blob with SAS | Instances never see bytes, and uploads are resumable | Storage must be reachable from clients, you need CORS, and scanning is asynchronous |
| Asynchronous scanning | No scanner to run | Documents stay Pending until scanned. Learn notes scan time varies with size and load |

Keep small files, illustratively under 10 MB, on the streaming endpoint.

#### Follow-up question and quick answer

> **Follow-up:** Compliance says storage must have no public endpoint. Does direct-to-Blob still work?
>
> **Quick answer:** Only for clients that can reach a private endpoint, such as internal users over VPN or ExpressRoute. For internet clients, keep the streaming API on a private storage path, with the concurrency limiter and the per-route size limit as the backpressure.

> 🔗 **Go deeper:** [Bulkheads, fallbacks and load shedding](#services-resilience/h-bulkheads-fallbacks-and-load-shedding) · [Worked estimate 2: video uploads, storage and egress](#sd-numbers/h-worked-estimate-2-video-uploads-storage-and-egress)


> **Module 10 is complete, and so is Index Part 2.** Module 11 (caching and distributed state management, Q501–Q550) comes next; its titles are in [Index Part 3](#sa-index-3/h-module-11-caching-and-distributed-state-management-q501-q550).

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
