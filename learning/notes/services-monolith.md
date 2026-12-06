---
title: Chapter 1 · The humble monolith
track: Services
date: 2026-12-01
summary: Build SwiftBite's MVP as a clean ASP.NET Core monolith on App Service and Azure SQL, learn why a monolith is the smart way to start, fix its first big outage, and spot the tipping point where it becomes a big ball of mud.
---

## In short

SwiftBite starts as **one ASP.NET Core application** on **Azure App Service**, with **one Azure SQL database** and **Blob Storage** for menu photos. That's not a compromise; it's the smartest possible start. In this chapter you'll build it well, survive its first big outage (a report query that freezes the whole site), learn how far a monolith can scale on Azure, and get a **tipping-point scorecard** that tells you, with evidence instead of fashion, when the monolith has become a **big ball of mud**.

> **Related tracks:** [Azure Services Field Guide: Ch 1 · Choosing and configuring Azure compute](#azs-compute).

## The crisis

**Month 5. Friday. 7:31 p.m.**

SwiftBite has 50,000 users. Friday dinner is the busiest hour of the week: about 40 orders a minute, and climbing. Maya is at her sister's birthday dinner. Dev is on call. You're on the sofa, half-watching a film, with the Application Insights live metrics open on your laptop out of habit.

**7:31 p.m.** The live metrics graph for "Server response time" goes from a calm 180 milliseconds to 4 seconds. Then 12 seconds.

**7:32 p.m.** Failed requests climb. The checkout endpoint `POST /orders` is timing out. So is the home page. So is the **login page**, which has nothing to do with orders.

**7:33 p.m.** Dev's phone buzzes with the availability alert. He messages the team channel:

> **Dev:** site is crawling. everything. not just checkout. checking app service
> **Dev:** CPU on the app is only 35%?? memory fine??
> **Dev:** restarting the app

**7:36 p.m.** The restart brings the site back for 90 seconds. Then it freezes again.

**7:38 p.m.** You open the Azure SQL database's **Query Performance Insight** and then run a quick check for blocking sessions:

```sql
SELECT r.session_id, r.blocking_session_id, r.wait_type, r.wait_time, t.text
FROM sys.dm_exec_requests AS r
CROSS APPLY sys.dm_exec_sql_text(r.sql_handle) AS t
WHERE r.blocking_session_id <> 0;
```

The result is a waterfall. **Ninety-four** sessions are waiting, all on lock waits such as `LCK_M_RIn_NL` (inserts waiting on range locks), and all chains lead back to one session. That session is running a query that starts with:

```sql
SELECT r.Name, SUM(o.Total) AS Revenue, COUNT(*) AS Orders ...
FROM Orders o JOIN Restaurants r ...
```

It's the new **Restaurant Earnings Report**. Spice Route Kitchen's owner asked for it on Monday. A developer added it to the Partner Portal pages on Wednesday. Tonight, at 7:30 p.m., Spice Route's owner opened it to see how Friday was going. Then, because it was slow, he pressed refresh. Four times.

**7:41 p.m.** You kill the session (`KILL 87;`). The site recovers in seconds. Orders start flowing again. Spice Route's owner refreshes a fifth time. The site freezes again.

**7:43 p.m.** Dev comments out the report's menu link and hot-deploys. It takes 9 minutes, because the build runs the full test suite and nobody remembers how to skip it.

**7:56 p.m.** Stable. Total impact: about **25 minutes of near-total outage** at the busiest time of the week. Roughly a thousand orders didn't happen. A few hundred customers ordered from a competitor instead.

**Saturday, 10:00 a.m.** The post-incident review. Maya, still in last night's party clothes because she drove straight in, asks the only question that matters:

> **Maya:** "How did a *report* take down *login*?"

That question is the whole chapter. To answer it, you need to understand what a monolith really is, why it was the right choice anyway, and what actually went wrong.

## The concept in plain English

### What a monolith really is

A **monolith** is a system that is **built, deployed and run as one unit**. One codebase, one build, one deployment, usually one database. Every feature, from browsing menus to restaurant reports, runs inside the same process and shares the same memory, the same thread pool, the same connection pool and the same database.

> **Aha!** Think of a monolith as a **food truck**. One vehicle, one kitchen, one crew. It's cheap, it's fast to set up, everyone can see everything, and when you want to change the menu you just... change the menu. But if the fryer catches fire, the whole truck stops serving, including the drinks counter that never touched the fryer.

That's exactly what happened on Friday. The "fryer" was one report query. The "drinks counter" was the login page.

### Monolith is not a dirty word

Before we fix anything, let's be clear: **choosing a monolith was right.** Martin Fowler's well-known advice, "MonolithFirst", observes that almost every successful microservices story started as a monolith that grew too big, while systems designed as microservices from day one often ran into serious trouble. Sam Newman says much the same in *Monolith to Microservices*: microservices are a choice you should have a good reason for, not a default.

Why? Because at launch you **don't know your boundaries yet**. You don't know whether "delivery tracking" belongs with "orders" or with "riders". You don't know which feature will be hot. You discover all of that by running the business. Drawing service boundaries before you understand the domain is like building walls in a house before you know where the rooms should be. Moving a wall inside one codebase is a refactor. Moving a wall between two services is a migration.

Here's what the monolith gave SwiftBite in its first five months:

| Advantage | What it meant for SwiftBite |
|---|---|
| **Speed of change** | A new feature touched one codebase and shipped in one deploy. Maya added promo codes in an afternoon. |
| **One deployment** | One pipeline, one App Service, one thing to roll back. |
| **Real ACID transactions** | Placing an order, recording the payment and marking a promo code as used happened in **one database transaction**. Either all of it happened or none of it did. |
| **Simple debugging** | One process, one log stream, one stack trace. Set a breakpoint and step through the whole checkout. |
| **Easy refactoring** | Rename a class and the compiler finds every use. No API contracts to version. |
| **Fast calls** | Calling the pricing code from the ordering code is a method call measured in nanoseconds, not a network hop measured in milliseconds that can fail. |
| **Low cost** | One small App Service plan and one small database. The whole platform cost less per month than the team's coffee. |
| **Low operational load** | No service mesh, no message broker, no distributed tracing to set up. Four engineers could run it. |

> **Watch out!** "Monolith" describes **how you deploy**, not **how well you design**. A monolith can be beautifully modular or a tangled mess. Most of the pain people blame on monoliths is really pain from **poor internal boundaries**. Keep that thought; it's the key to [Chapter 2](#services-breaking-monolith).

### So what actually went wrong on Friday?

Three things, stacked on top of each other.

**1. A transaction held locks it didn't need.** The report code wrapped its query in a `TransactionScope`:

```csharp
// The innocent-looking report code (shape only)
using var scope = new TransactionScope(TransactionScopeAsyncFlowOption.Enabled);
var rows = await _db.Orders
    .Where(o => o.RestaurantId == restaurantId && o.CreatedAt >= from)
    .GroupBy(o => o.CreatedAt.Date)
    .Select(g => new { Day = g.Key, Revenue = g.Sum(o => o.Total), Orders = g.Count() })
    .ToListAsync();
scope.Complete();
```

Here's the trap: **`new TransactionScope()` defaults to the `Serializable` isolation level**. Serializable is the strictest level. To guarantee nobody can insert a row that would change the report's result, SQL Server takes **range locks** across the rows (and the gaps between them) that the query reads. And because there was no index on `(RestaurantId, CreatedAt)`, the query scanned a large chunk of the Orders table, locking ranges as it went.

New orders need to **insert** into the Orders table. Inserts into a locked range have to wait. So every checkout waited.

> **Aha!** Azure SQL Database turns on **Read Committed Snapshot Isolation (RCSI)** by default, which normally means readers don't block writers. That's why the team never saw blocking before. But RCSI only changes the behaviour of the default `READ COMMITTED` level. The report explicitly asked for `Serializable`, so it went back to old-school locking. One line of code opted out of the safety net.

**2. Waiting requests ate the whole web server.** Each blocked checkout request held an ASP.NET Core request, a thread-pool thread while waiting on some synchronous code paths, and a **database connection** from the connection pool. The default SqlClient pool allows 100 connections per connection string. Within two minutes, all 100 were held by blocked checkouts. Now **every** request that needed the database, including login, waited for a connection. That's why CPU was only 35%: the server wasn't busy, it was **stuck waiting**.

**3. Shared everything means a shared fate.** The report, checkout and login all lived in the same process, used the same connection pool and hit the same database. There was no wall between them. One feature's bad day became everyone's bad day.

Here's the whole chain on Friday night, in the order it happened:

```mermaid
sequenceDiagram
  participant Owner as Spice Route owner
  participant Cust as Customers
  participant Web as SwiftBite.Web
  participant Pool as Connection pool
  participant SQL as Azure SQL
  Owner->>Web: Open the report
  Web->>SQL: Serializable query, no index
  Note over SQL: Range locks on Orders
  Cust->>Web: POST /orders
  Web->>Pool: Borrow a connection
  Web->>SQL: INSERT into Orders
  SQL-->>Web: Wait for the lock
  Note over Web,Pool: All 100 connections held
  Cust->>Web: Open login
  Web->>Pool: Borrow a connection
  Pool-->>Web: None free
  Web-->>Cust: Timeout, CPU at 35 percent
```

That's the answer to Maya's question. A report took down login because, in this monolith, **they shared a process, a connection pool and a database**. The monolith's greatest strength, sharing, is also its biggest risk.

### Scaling a monolith: how far can it go?

Further than most people think. Before anyone says "microservices", let's see what the food truck can do with a bigger engine and a few more trucks.

| Technique | Plain-English idea | On Azure | When it helps | When it doesn't |
|---|---|---|---|---|
| **Scale up** | A bigger machine | Move the App Service plan to a larger tier; move Azure SQL to more vCores | CPU or memory is the limit | Costs rise fast; there's always a biggest size; doesn't fix locking |
| **Scale out** | More copies of the same app | Increase App Service instance count, or add **autoscale** rules on CPU, memory or HTTP queue length | Web tier is the bottleneck | The **database** is still one; all copies share it |
| **Read replicas** | A read-only copy of the database for heavy reads | Azure SQL **read scale-out** (Premium, Business Critical, Hyperscale) via `ApplicationIntent=ReadOnly`; geo-replicas are also readable | Reports, search, analytics | Replicas lag slightly behind; writes still go to the primary |
| **Caching** | Remember answers you've already computed | In-process `IMemoryCache`, or a shared cache such as **Azure Managed Redis** | Hot, rarely changing reads like menus | Stale data; cache invalidation is genuinely hard |
| **CDN** | Serve static files from near the user | **Azure Front Door** caching or Blob Storage behind it | Menu photos, JavaScript, CSS | Doesn't help dynamic API calls |
| **Background work** | Do slow things later, not during the request | `BackgroundService` / hosted services, **WebJobs**, or a queue | Emails, image resizing, report generation | You now need to handle failures and retries |
| **Bigger database tier** | More database power | Azure SQL **Hyperscale** for very large databases and fast scale | Data size and throughput | Cost; still one writable primary |

> **Aha!** Many companies run very large businesses on a well-built monolith, scaled out horizontally with a database that has read replicas and a good cache in front of it. The question is rarely "can the monolith scale technically?" It's usually "can **40 people** change it safely and quickly?" Hold that thought for [Chapter 2](#services-breaking-monolith).

### The big ball of mud

In 1997, Brian Foote and Joseph Yoder described the most common architecture in the world: the **big ball of mud**, "a haphazardly structured, sprawling, sloppy, duct-tape-and-baling-wire, spaghetti-code jungle." Nobody designs one. It happens gradually, one reasonable shortcut at a time.

Here's how SwiftBite's monolith could slide into one:

1. **Month 2:** The Ordering code needs a restaurant's opening hours. Dev queries the `Restaurants` table directly instead of calling the Catalog code. Quicker.
2. **Month 4:** Promotions needs to know a customer's order count. It joins straight onto `Orders`. Quicker.
3. **Month 6:** Delivery adds a `RiderNotes` column to `Orders` because "it's about the order".
4. **Month 9:** Nobody can change the `Orders` table without breaking four features. Nobody knows which four.

Draw those shortcuts and the mud becomes visible:

```mermaid
flowchart LR
  subgraph CODE["Feature code"]
    cat["Catalog"]
    ord["Ordering"]
    pro["Promotions"]
    del["Delivery"]
  end
  subgraph TABLES["Tables in the one database"]
    rest[("Restaurants")]
    orders[("Orders<br/>now with RiderNotes")]
  end
  m9["Month 9<br/>nobody can change Orders<br/>without breaking four features"]
  cat -->|"owns"| rest
  ord -->|"owns"| orders
  ord -.->|"Month 2 · reads opening hours directly"| rest
  pro -.->|"Month 4 · joins for order counts"| orders
  del -.->|"Month 6 · adds a RiderNotes column"| orders
  orders --- m9
```

Each step was quick and sensible. Together, they make a system where **everything depends on everything**. That's the real enemy. Not the monolith; the mud.

The warning signs, in plain English:

- **Tight coupling:** changing one feature breaks an unrelated one. "I changed the promo banner and the rider app crashed."
- **Shared tables everywhere:** several features read and write the same tables directly, so nobody owns them.
- **Scaling the whole thing for one hot path:** menu browsing is 90% of traffic, but you can only scale the entire app, including the rarely used admin pages.
- **Slow build and test:** the feedback loop stretches from minutes to most of an hour.
- **Deployment fear:** releases are batched into big, risky, infrequent drops, scheduled for Tuesday morning "just in case".
- **Team contention:** several teams queue to merge into the same code, and every release needs everyone's sign-off.
- **One bug, total outage:** a failure in a minor feature takes down everything, like Friday's report.
- **Slow onboarding:** new engineers take weeks to be productive because nothing has a clear home.

### The tipping-point scorecard

Feelings aren't evidence. "The monolith feels slow" has started many expensive rewrites that didn't fix anything. Instead, score your system. The thresholds below are **rules of thumb** from experience, not laws; adjust them to your context, but measure honestly.

| Signal | Healthy | Warning | Tipping point | How to measure |
|---|---|---|---|---|
| Build + test time on CI | Under 10 min | 10–30 min | Over 30 min | CI pipeline duration |
| Deploy frequency | Daily or more | Weekly | Every two weeks or less, by fear | Release history |
| Change failure rate | Under 15% of deploys cause an incident or rollback | 15–30% | Over 30% | Incidents per deploy |
| Teams committing to one codebase | 1–2 | 3–4 | 5 or more | Git history, CODEOWNERS |
| Merge conflicts / release coordination | Rare | Weekly pain | Daily pain; a "release train" meeting | Ask the team |
| Blast radius | Failures stay in one feature | Sometimes spread | Minor features regularly take the whole site down | Post-incident reviews |
| Scaling mismatch | Load spread across features | One feature dominates | You scale the whole app for one hot path that is over ~70% of load | APM per-endpoint traffic |
| Shared-table coupling | Each table has one owning module | Some cross-module joins | Core tables written by 3+ modules | Code search for table use |
| Onboarding time to first meaningful change | Days | 1–2 weeks | Over a month | Ask new joiners |
| Lead time from commit to production | Hours | Days | Weeks | Delivery metrics |

**How to read your score:**

- **0–2 tipping points:** Keep the monolith. Fix the specific problems (indexes, caching, a read replica, tests). You're fine.
- **3–4 tipping points:** Time to **modularise inside the monolith**: draw clear internal boundaries, give tables owners, stop cross-module shortcuts. This is the [modular monolith](#services-breaking-monolith).
- **5 or more:** Start extracting the **most painful** piece using the Strangler Fig pattern, one service at a time, with evidence. That's [Chapter 2](#services-breaking-monolith).

> **Try this yourself:** Score a system you work on today, honestly, using the table. Then ask a teammate to score it separately. If your scores differ by more than two, the disagreement itself is useful: it means the pain isn't visible to everyone, and that's the first thing to fix.

At month 5, SwiftBite scores **one** tipping point: blast radius. The build is 9 minutes, there's one team, and deploys are weekly. The right move is **not** microservices. It's to fix the outage properly and harden the monolith. That's what you'll do next.

## Monolith vs microservices

Friday's outage raises a fair question: would microservices have prevented it? Partly. But they'd have brought problems SwiftBite wasn't ready for. Here's this chapter's set of problems, side by side.

| Problem | In SwiftBite's monolith | In a microservices design | Verdict at 50k users |
|---|---|---|---|
| **A report locks orders** | Same database, same tables: a bad report blocks checkout | Reports would live in a separate service with its own read store, so they couldn't lock Ordering's tables | Microservices isolate this better, but a **read replica** gives most of the benefit for a fraction of the cost |
| **One feature exhausts shared resources** | One connection pool, one thread pool: everyone waits | Each service has its own pools; failures stay local (if you add timeouts and circuit breakers) | Microservices win on isolation, **if** built with resilience ([Chapter 5](#services-resilience)) |
| **Scaling one hot path** | Scale the whole app | Scale only the Catalog service | Microservices win, but the whole app is still small and cheap to scale |
| **Placing an order atomically** | One ACID transaction across orders, payments and promos | A distributed workflow (saga) with compensations and eventual consistency | **Monolith wins clearly**. Distributed transactions are hard ([Chapter 5](#services-resilience)) |
| **Debugging a failed checkout** | One stack trace, one log stream | Logs across many services; needs correlation IDs and tracing | **Monolith wins** ([Chapter 4](#services-observability)) |
| **Shipping a feature that touches three areas** | One pull request, one deploy | Three teams, three deploys, API versioning, coordination | **Monolith wins** at this team size |
| **Running it** | One app, one database | Many apps, a broker, a gateway, many databases | **Monolith wins** with four engineers |
| **Cost** | One small plan and database | Many resources, plus the people to run them | **Monolith wins** |

> **Aha!** Microservices don't remove complexity; they **move** it. Complexity inside the code (a tangled monolith) becomes complexity between the code (networks, contracts, eventual consistency). Moving it only pays off when the old kind of complexity hurts more than the new kind would. At 50,000 users and four engineers, it doesn't.

So the decision is: **keep the monolith, fix the outage, and build in the habits that keep the mud away.**

## The Azure solution

### SwiftBite's MVP architecture

```mermaid
flowchart TB
  U["Customers, riders and restaurants<br/>web and mobile"]
  subgraph RG["Resource group rg-swiftbite-prod"]
    APP["Azure App Service<br/>SwiftBite.Web, ASP.NET Core<br/>2+ instances, autoscale"]
    SQL[("Azure SQL Database<br/>sqldb-swiftbite<br/>primary")]
    RO[("Read replica<br/>ApplicationIntent=ReadOnly<br/>reports only")]
    BLOB["Blob Storage<br/>menu photos"]
    AI["Application Insights<br/>+ Log Analytics"]
    KV["Key Vault<br/>PayFlow API key"]
  end
  U --> APP
  APP -- "managed identity, Entra auth" --> SQL
  APP -- "reports" --> RO
  APP -- "managed identity" --> BLOB
  APP -- "managed identity" --> KV
  APP -.-> AI
```

The pieces and why each one is there:

| Resource | Why SwiftBite uses it | Key settings |
|---|---|---|
| **App Service plan + web app** | Fully managed web hosting for ASP.NET Core: no VMs, built-in TLS, scaling, deployment slots | Linux, at least 2 instances in production, **Always On**, **health check path**, **ARR affinity off** |
| **Azure SQL Database** | Relational data with ACID transactions, automatic backups, high availability built in | vCore model; RCSI on (the default); Entra-only authentication |
| **Read replica** | Heavy reads such as reports run on a copy, never on the primary | Read scale-out on a tier that includes it, or a geo-replica |
| **Blob Storage** | Cheap, durable storage for menu photos | Public access off; served through a CDN later |
| **Application Insights** | Requests, dependencies, exceptions and live metrics from day one | Connected to a Log Analytics workspace |
| **Key Vault** | The one secret SwiftBite can't avoid: the PayFlow API key | Azure RBAC permission model |
| **Managed identity** | The app signs in to SQL, Storage and Key Vault with no passwords | System-assigned on the web app |

> **Watch out!** Notice what's **not** in the connection strings: passwords. From day one, SwiftBite's app uses its **managed identity** to sign in to Azure SQL and Storage. It costs nothing extra and closes the most common security hole there is. You'll see why this matters very much in [Chapter 10](#services-security).

### A tidy monolith: folder structure

The single most valuable thing you can do on day one is organise code **by business feature, not by technical layer**. A "Controllers / Services / Repositories" layout puts all of Ordering's code in three different places and mixes it with everyone else's. A feature layout keeps each business area together, which makes the boundaries visible, and makes the future split in Chapter 2 dramatically cheaper.

```text
SwiftBite/
├── src/
│   └── SwiftBite.Web/
│       ├── Program.cs
│       ├── Features/
│       │   ├── Catalog/          # restaurants, menus, search
│       │   │   ├── CatalogEndpoints.cs
│       │   │   ├── MenuQueries.cs
│       │   │   └── Restaurant.cs
│       │   ├── Ordering/         # cart, checkout, order status
│       │   │   ├── OrderingEndpoints.cs
│       │   │   ├── PlaceOrder.cs
│       │   │   └── Order.cs
│       │   ├── Payments/         # PayFlow integration
│       │   ├── Delivery/         # dispatch, rider tracking
│       │   ├── Promotions/       # promo codes, discounts
│       │   ├── Accounts/         # customers, sign-in
│       │   └── Partners/         # restaurant portal, reports
│       ├── Infrastructure/
│       │   ├── SwiftBiteDbContext.cs
│       │   └── BlobPhotoStore.cs
│       └── appsettings.json
├── tests/
│   ├── SwiftBite.UnitTests/
│   └── SwiftBite.IntegrationTests/
└── infra/
    └── main.bicep
```

> **Aha!** Folder structure is architecture you can see. When a pull request from the Promotions folder edits a file in the Ordering folder, the reviewer should feel a small alarm. That small alarm, repeated a thousand times, is what keeps the mud away.

### Placing an order: the monolith's superpower

Here's the checkout endpoint. Look at how simple the transaction is. This is the thing you'll miss most when you go distributed.

```csharp
// Features/Ordering/PlaceOrder.cs  (shape only — check names against your package versions)
public static class PlaceOrder
{
    public record Request(Guid CustomerId, Guid RestaurantId, List<LineItem> Items, string? PromoCode);
    public record LineItem(Guid MenuItemId, int Quantity);

    public static async Task<IResult> Handle(
        Request req, SwiftBiteDbContext db, IPaymentGateway payments, CancellationToken ct)
    {
        await using var tx = await db.Database.BeginTransactionAsync(ct);   // READ COMMITTED (RCSI)

        var prices = await db.MenuItems
            .Where(m => req.Items.Select(i => i.MenuItemId).Contains(m.Id))
            .ToDictionaryAsync(m => m.Id, m => m.Price, ct);

        var order = Order.Create(req.CustomerId, req.RestaurantId,
            req.Items.Select(i => (i.MenuItemId, i.Quantity, prices[i.MenuItemId])));

        if (req.PromoCode is not null)
        {
            var promo = await db.PromoCodes.SingleAsync(p => p.Code == req.PromoCode, ct);
            order.ApplyDiscount(promo.Redeem(req.CustomerId));   // marks the code as used
        }

        db.Orders.Add(order);
        await db.SaveChangesAsync(ct);

        var charge = await payments.ChargeAsync(order.Id, order.Total, ct);  // external call
        order.MarkPaid(charge.Reference);
        await db.SaveChangesAsync(ct);

        await tx.CommitAsync(ct);   // order, promo use and payment record: all or nothing
        return Results.Created($"/orders/{order.Id}", new { order.Id, order.Total });
    }
}
```

One transaction covers the order, the promo redemption and the payment record. If anything throws, the whole thing rolls back. No sagas, no compensations, no eventual consistency.

Here's the same checkout as a sequence of calls. Notice where PayFlow sits:

```mermaid
sequenceDiagram
  participant App as Customer app
  participant Web as PlaceOrder endpoint
  participant DB as Azure SQL
  participant PF as PayFlow
  App->>Web: POST /orders
  Web->>DB: Begin transaction, RCSI
  Web->>DB: Read menu prices
  Web->>DB: Redeem the promo code
  Web->>DB: Insert the order
  Web->>PF: Charge the total
  Note over Web,DB: Locks and a connection held
  PF-->>Web: Charge reference
  Web->>DB: Mark the order paid
  Web->>DB: Commit, all or nothing
  Web-->>App: 201 Created
```

> **Watch out!** There's a hidden problem in that code: an **external call to PayFlow inside a database transaction**. While PayFlow thinks about it (sometimes seconds), the transaction holds its locks and a pooled connection. It also hides a nastier question: if PayFlow times out, did the charge happen or not? At 50,000 users it's tolerable. At 3 million users it causes the double-charge crisis in [Chapter 5](#services-resilience). For now, note it and move on.

### Fixing Friday: five changes, in order of urgency

The five fixes, laid out by when they landed:

```mermaid
timeline
  title Fixing Friday, from that night to next month
  That night : Fix 1 · drop the Serializable transaction from the report
  Saturday : Fix 2 · add an index on RestaurantId and CreatedAt
  Next week : Fix 3 · send reports to a read replica : Fix 4 · timeouts and cancellation everywhere
  Next month : Fix 5 · pre-compute earnings in a background job every 15 minutes
```

**Fix 1 (that night): kill the serializable transaction.** Reports don't need a transaction at all. Under RCSI, a plain query reads a consistent snapshot without blocking writers.

```csharp
// Features/Partners/EarningsReport.cs (fixed, shape only)
var rows = await _reportsDb.Orders            // note: a separate, read-only DbContext (Fix 3)
    .AsNoTracking()
    .Where(o => o.RestaurantId == restaurantId && o.CreatedAt >= from && o.CreatedAt < to)
    .GroupBy(o => o.CreatedAt.Date)
    .Select(g => new EarningsRow(g.Key, g.Sum(o => o.Total), g.Count()))
    .ToListAsync(ct);
```

> **Aha!** If you ever genuinely need a `TransactionScope`, set the isolation level explicitly: `new TransactionScope(TransactionScopeOption.Required, new TransactionOptions { IsolationLevel = IsolationLevel.ReadCommitted }, TransactionScopeAsyncFlowOption.Enabled)`. Make it a code-review rule: **no `TransactionScope` without an explicit isolation level**.

**Fix 2 (Saturday): add the missing index.** The report filtered on restaurant and date, so give it an index that matches.

```sql
CREATE INDEX IX_Orders_Restaurant_CreatedAt
    ON dbo.Orders (RestaurantId, CreatedAt)
    INCLUDE (Total)
    WITH (ONLINE = ON);
```

The report goes from scanning a large part of the table to reading a narrow slice. It now takes milliseconds instead of seconds.

**Fix 3 (next week): send reports to a read replica.** Even a good report competes with checkout for CPU and IO on the primary. So reports get their own connection string pointing at a read-only replica:

```json
// appsettings.Production.json (shape only)
{
  "ConnectionStrings": {
    "SwiftBite": "Server=tcp:sql-swiftbite.database.windows.net;Database=sqldb-swiftbite;Authentication=Active Directory Default;Encrypt=True",
    "SwiftBiteReports": "Server=tcp:sql-swiftbite.database.windows.net;Database=sqldb-swiftbite;Authentication=Active Directory Default;Encrypt=True;ApplicationIntent=ReadOnly"
  }
}
```

```csharp
// Program.cs (shape only)
builder.Services.AddDbContext<SwiftBiteDbContext>(o =>
    o.UseSqlServer(builder.Configuration.GetConnectionString("SwiftBite"),
        sql => sql.CommandTimeout(15).EnableRetryOnFailure()));

builder.Services.AddDbContext<ReportsDbContext>(o =>
    o.UseSqlServer(builder.Configuration.GetConnectionString("SwiftBiteReports"),
        sql => sql.CommandTimeout(30))
     .UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking));
```

`ApplicationIntent=ReadOnly` routes the connection to a readable secondary on tiers that support read scale-out. The trade-off: replicas can lag the primary by a short time, so a report might miss the very latest order. For an earnings report, that's perfectly fine. For "show me the order I just placed", it isn't; that stays on the primary.

**Fix 4 (next week): timeouts everywhere.** A request that waits forever is a request that holds resources forever. SwiftBite adds:

- a **command timeout** on every DbContext (15 seconds for transactional work, 30 for reports);
- a request timeout in ASP.NET Core for slow endpoints;
- **cancellation tokens** passed all the way down, so when a client gives up, the database query stops too.

```csharp
// Program.cs (shape only)
builder.Services.AddRequestTimeouts(o =>
{
    o.DefaultPolicy = new RequestTimeoutPolicy { Timeout = TimeSpan.FromSeconds(20) };
    o.AddPolicy("reports", TimeSpan.FromSeconds(45));
});
app.UseRequestTimeouts();
```

**Fix 5 (next month): make reports a background job.** The real fix for "the restaurant owner refreshes five times" is to **not compute the report on demand**. A hosted service pre-computes daily earnings every 15 minutes into a small summary table. The page reads the summary instantly.

```csharp
// Features/Partners/EarningsSummaryJob.cs (shape only)
public sealed class EarningsSummaryJob(IServiceScopeFactory scopes, ILogger<EarningsSummaryJob> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(15));
        while (await timer.WaitForNextTickAsync(ct))
        {
            using var scope = scopes.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<SwiftBiteDbContext>();
            await db.Database.ExecuteSqlRawAsync("EXEC dbo.RefreshEarningsSummary", ct);
            log.LogInformation("Earnings summary refreshed");
        }
    }
}
```

> **Watch out!** A `BackgroundService` runs on **every** instance of the web app. With three instances, the job runs three times. For an idempotent refresh like this, that's wasteful but harmless. For anything that sends emails or charges money, it's a bug. Use a lease (a blob lease or a database lock), a single dedicated **WebJob**, or move the job to Azure Functions later.

### Infrastructure as code from day one

Clicking around the portal is fine for learning. For production, SwiftBite describes everything in **Bicep**, so the environment can be recreated, reviewed and versioned like code.

```bicep
// infra/main.bicep  (shape only — check resource API versions against current docs)
param location string = resourceGroup().location
param sqlAdminGroupObjectId string   // Entra group that administers SQL
param sqlAdminGroupName string = 'sg-swiftbite-sql-admins'

resource logs 'Microsoft.OperationalInsights/workspaces@2022-10-01' = {
  name: 'log-swiftbite-prod'
  location: location
  properties: { retentionInDays: 30 }
}

resource appInsights 'Microsoft.Insights/components@2020-02-02' = {
  name: 'appi-swiftbite-prod'
  location: location
  kind: 'web'
  properties: { Application_Type: 'web', WorkspaceResourceId: logs.id }
}

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: 'asp-swiftbite-prod'
  location: location
  kind: 'linux'
  sku: { name: 'P1v3', capacity: 2 }        // two instances from day one
  properties: { reserved: true }
}

resource web 'Microsoft.Web/sites@2023-12-01' = {
  name: 'app-swiftbite-prod'
  location: location
  identity: { type: 'SystemAssigned' }       // the app's own identity, no passwords
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false              // no sticky sessions
    siteConfig: {
      linuxFxVersion: 'DOTNETCORE|8.0'
      alwaysOn: true
      healthCheckPath: '/health'
      minTlsVersion: '1.2'
      appSettings: [
        { name: 'APPLICATIONINSIGHTS_CONNECTION_STRING', value: appInsights.properties.ConnectionString }
      ]
    }
  }
}

resource sqlServer 'Microsoft.Sql/servers@2021-11-01' = {
  name: 'sql-swiftbite'
  location: location
  properties: {
    administrators: {
      administratorType: 'ActiveDirectory'
      azureADOnlyAuthentication: true         // no SQL passwords at all
      login: sqlAdminGroupName
      sid: sqlAdminGroupObjectId
      tenantId: subscription().tenantId
      principalType: 'Group'
    }
    minimalTlsVersion: '1.2'
  }
}

resource sqlDb 'Microsoft.Sql/servers/databases@2021-11-01' = {
  parent: sqlServer
  name: 'sqldb-swiftbite'
  location: location
  sku: { name: 'GP_Gen5_2', tier: 'GeneralPurpose' }
}

resource photos 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: 'stswiftbitephotos'
  location: location
  kind: 'StorageV2'
  sku: { name: 'Standard_ZRS' }
  properties: { allowBlobPublicAccess: false, minimumTlsVersion: 'TLS1_2' }
}

// Let the web app's identity read and write blobs
resource blobRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  scope: photos
  name: guid(photos.id, web.id, 'blob-contributor')
  properties: {
    principalId: web.identity.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions',
      'ba92f5b4-2d11-453d-a403-e96b0029c9fe')   // Storage Blob Data Contributor
  }
}
```

Two steps happen outside Bicep, once: give the app's identity access inside the database (a SQL user created from Entra), and run the EF Core migrations from the pipeline.

```sql
-- Run once, connected as a member of the Entra SQL admin group
CREATE USER [app-swiftbite-prod] FROM EXTERNAL PROVIDER;
ALTER ROLE db_datareader ADD MEMBER [app-swiftbite-prod];
ALTER ROLE db_datawriter ADD MEMBER [app-swiftbite-prod];
```

> **Try this yourself:** Deploy a "hello world" ASP.NET Core app to App Service with a system-assigned managed identity, an Azure SQL database with Entra-only authentication, and the connection string `Authentication=Active Directory Default`. Prove it works with **no password anywhere**. Then delete the resource group. It takes about 30 minutes, and you'll never go back to SQL passwords.

### App Service settings that save you at 2 a.m.

| Setting | What it does | Why it matters |
|---|---|---|
| **Always On** | Keeps the app loaded even with no traffic | Without it, the first request after idle pays a slow cold start |
| **Health check path** | App Service pings `/health` and stops sending traffic to unhealthy instances | A stuck instance gets taken out of rotation automatically |
| **ARR affinity off** | No "sticky sessions" | Load spreads evenly; instances can be replaced freely |
| **At least 2 instances** | Two copies running at all times | Platform maintenance or one bad instance doesn't take you down |
| **Zone redundancy** (on supported plans) | Spreads instances across availability zones | Survives a single datacentre failure in the region |
| **Autoscale rules** | Adds instances on CPU, memory or HTTP queue length; removes them when quiet | Handles the Friday rush without paying for it all week |
| **Deployment slots** | A staging copy you swap into production | Zero-downtime releases ([Chapter 9](#services-deployments)) |

And one ASP.NET Core habit: a real health check that tests the things the app needs.

```csharp
// Program.cs (shape only)
builder.Services.AddHealthChecks()
    .AddDbContextCheck<SwiftBiteDbContext>("sql", tags: ["ready"]);

app.MapHealthChecks("/health", new HealthCheckOptions { Predicate = c => c.Tags.Contains("ready") });
```

### Pros, cons and trade-offs of the monolith on Azure

| | Pros | Cons | Trade-off to watch |
|---|---|---|---|
| **App Service** | Fully managed, slots, autoscale, easy TLS, great .NET support | Less control than containers; scale unit is the whole app | Perfect until different parts need very different scaling |
| **One Azure SQL database** | ACID transactions, one schema, simple joins, mature tooling | One writable primary; shared tables invite coupling | Read replicas and caching stretch it a long way |
| **One codebase** | Fast refactoring, one build, one deploy | Build time and merge contention grow with the team | Feature folders and module rules delay the pain |
| **One process** | Nanosecond calls, simple debugging | Shared thread pool and connection pool: shared fate | Timeouts, bulkheads and background jobs limit the blast radius |
| **Cost** | Lowest possible bill | Scaling the whole app for one hot path wastes money at scale | Fine until one feature dominates load |

## Production war stories

> **Production war story:** **The 7 a.m. slowness.** For weeks, the first customers each morning complained that the app took 20 seconds to load, then was fine. Nobody could reproduce it during office hours. The cause: **Always On** was off on a staging-turned-production app, so after quiet hours App Service unloaded the app and the first request paid for startup, EF Core model building and a cold connection pool. **Lesson:** turn on Always On for production, add a warm-up path, and test your settings with infrastructure as code, not memory.

> **Production war story:** **Logged out at random.** When SwiftBite first scaled from one instance to three, customers started getting signed out mid-checkout. Sessions were stored in server memory, and requests were landing on different instances. Someone "fixed" it by turning **ARR affinity** on, which pinned each user to one instance, until that instance restarted during a platform update and its users were all signed out at once. **Lesson:** keep web instances stateless. Store session data in a shared store (a distributed cache or the database), keep ARR affinity off, and use the standard ASP.NET Core data protection setup with keys stored centrally, so every instance can read every cookie.

> **Production war story:** **The email that slowed checkout.** Order confirmation emails were sent **inside** the checkout request. One evening the email provider slowed to 8 seconds per call, and checkout slowed to 9 seconds. Customers pressed "Place order" again. **Lesson:** anything that doesn't have to happen before you reply to the user shouldn't happen in the request. Put it on a queue or a background job. (SwiftBite learns this lesson properly, at a much larger scale, in [Chapter 6](#services-messaging).)

## Interview corner

**Q: Why might you deliberately start a new product as a monolith?**
Because you don't yet know the right service boundaries, a monolith gives you the fastest change speed, real ACID transactions, simple debugging and low cost, and it's far cheaper to move a boundary inside one codebase than between services. You split later, guided by real evidence. More in the [junior and mid-level interview bank](#services-interview-junior).

**Q: A report is slowing down your checkout. What do you do, without microservices?**
Find the cause first (blocking, CPU, IO). Then: remove unnecessary transactions or strict isolation levels, add the right indexes, move reports to a read replica with `ApplicationIntent=ReadOnly`, set timeouts, and pre-compute reports in the background instead of on demand.

**Q: What's the difference between scaling up and scaling out, and what doesn't scaling out fix?**
Scaling up means a bigger machine; scaling out means more copies. Scaling out the web tier doesn't fix a database bottleneck, shared locking or in-memory state that isn't shared between instances.

**Q: What is a "big ball of mud", and how do you recognise one?**
A system with no clear internal structure, where everything depends on everything. Signs: changes in one area break unrelated areas, shared tables written by many modules, slow builds, fear of deploying, and minor failures taking down the whole system. Measure it with signals like build time, change failure rate and blast radius rather than gut feeling.

**Q: Is a monolith the same thing as bad architecture?**
No. "Monolith" describes the deployment unit. A **modular monolith** with strict internal boundaries can be excellent architecture. Many "monolith problems" are really "missing boundaries" problems, which microservices alone don't fix. See [Chapter 2](#services-breaking-monolith) and the [senior interview bank](#services-interview-senior).

## Key takeaways

1. **Start with a monolith.** At the start you don't know your boundaries; a monolith lets you learn them cheaply. Fowler's "MonolithFirst" exists for a reason.
2. **Monolith is a deployment choice, not a design excuse.** Organise by business feature from day one, and treat cross-feature shortcuts as a smell.
3. **Shared everything means shared fate.** One process, one pool and one database let a minor feature take down the whole site. Timeouts, read replicas and background jobs shrink the blast radius.
4. **Know your database.** Azure SQL has RCSI on by default, but code can opt out of it, as Friday's serializable `TransactionScope` did. Set isolation levels explicitly.
5. **A monolith scales further than you think.** Scale out the web tier, add read replicas, cache hot reads, use a CDN and push slow work to the background.
6. **Build it the Azure way from day one:** managed identity instead of passwords, Bicep instead of portal clicks, Application Insights from the first deploy, two instances with health checks and Always On.
7. **Decide with evidence.** Use the tipping-point scorecard. Fix specific problems while you have 0–2 tipping points; modularise at 3–4; start extracting at 5 or more.

## What happens next

The fixes work. The earnings report is instant, checkout never blocks on it again, and the next three Fridays are quiet. SwiftBite grows faster than anyone planned.

**Year 1.** Half a million users. Forty engineers in six teams. Lakshmi Iyer has just joined as Head of Engineering, and on her first Monday she asks for a tour of the codebase. Dev shows her the `Orders` table.

"Who owns this table?" Lakshmi asks.

Dev counts on his fingers. Then on his other hand. "Ordering. Delivery. Promotions. Payments. Partner reports. The rider app API. And, er, the marketing export."

"And the build?"

"Fifty minutes. On a good day."

Lakshmi nods slowly. "And last Tuesday's outage?"

"A bug in a new Promotions banner," Dev says quietly. "It took down checkout for 38 minutes."

You open the tipping-point scorecard. You count **six** tipping points.

It's time to break the monolith. But **how** you break it will decide whether SwiftBite gets faster, or just gets a bigger, more expensive mess spread across a network.

**Next:** [Chapter 2 · Breaking the monolith](#services-breaking-monolith)

## Sources

- Martin Fowler, "MonolithFirst" (martinfowler.com/bliki/MonolithFirst.html).
- Brian Foote and Joseph Yoder, "Big Ball of Mud" (1997, PLoP conference paper).
- Sam Newman, *Monolith to Microservices* (O'Reilly).
- Microsoft Learn: "Azure App Service overview", "Configure an App Service app" (Always On, health check, ARR affinity), "Scale up an app in Azure App Service", "Get started with autoscale in Azure".
- Microsoft Learn: "Use read-only replicas to offload read-only query workloads" (Azure SQL read scale-out), "Active geo-replication".
- Microsoft Learn: "Transaction locking and row versioning guide" (SQL Server and Azure SQL; RCSI behaviour).
- Microsoft Learn (.NET API docs): `TransactionScope` and `TransactionOptions` (the default isolation level is Serializable).
- Microsoft Learn: "Connect to Azure SQL with Microsoft Entra authentication and SqlClient" and "Tutorial: connect to SQL Database from App Service using a managed identity".
- Microsoft Learn: "Bicep documentation" and the `Microsoft.Web/sites`, `Microsoft.Sql/servers` resource references.
- Microsoft Learn: "Health checks in ASP.NET Core", "Request timeouts middleware in ASP.NET Core", "Background tasks with hosted services in ASP.NET Core".
