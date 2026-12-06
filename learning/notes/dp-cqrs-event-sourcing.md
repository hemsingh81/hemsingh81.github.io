---
title: Chapter 4 · CQRS and event sourcing
track: Design Patterns
date: 2026-12-02
summary: Supplier dashboards locking checkout tables, an auditor asking for the history of every credit limit, and a proposal to event-source everything teach NexusCommerce when to separate reads from writes, when a materialized view is enough, and why event sourcing belongs in the credit ledger and nowhere else.
---

## In short

**CQRS** gives reads and writes different models, from two sets of classes over one database all the way to separate stores. A **materialized view** is a read model you precompute so a query becomes a lookup. **Event sourcing** stores every change as an immutable event and derives state from them, which buys you a perfect audit trail and costs you schema evolution, rebuild time and a steep learning curve. This chapter is about drawing the lines: CQRS without event sourcing is usually enough, a view beats a join at 9 a.m., and event sourcing pays for itself only where history *is* the business.

> **Related tracks:** [Finance Domain: Ch 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger); [Databases in Depth: Ch 8 · Advanced Cosmos DB modelling and consistency levels](#db-cosmos-modeling).

## The architectural crisis

### 09:02, month 15: the supplier rush

Early in year 2, NexusCommerce has 412 active suppliers. Almost all of them do the same thing every weekday morning: open the supplier portal between 08:55 and 09:10 and look at yesterday's sales and today's open orders. **Prerna**, who runs a small paint company, checks hers with her first coffee to decide what to mix that day.

The supplier dashboard lives in the Orders service and queries the same **Azure SQL Database** that checkout writes to. Its main query joins seven tables (`Orders`, `OrderLines`, `Products`, `Prices`, `Promotions`, `Buyers`, `Shipments`) and aggregates by day and product.

At 09:02 on a Tuesday, **Charu Bedi**'s phone goes off: checkout latency has burned through its alert threshold. The p99 for placing an order, normally 280 ms, is **14 seconds**. By 09:06, buyers in 30 of **Trisha**'s stores are watching their carts time out.

**Nakul Sood**, the data engineer, finds the cause in twenty minutes, and it's a famous one. In month 6, someone had wrapped the dashboard query in a `TransactionScope` "for consistency". A `TransactionScope` created with the default constructor uses the **Serializable** isolation level.

Azure SQL Database turns on *read committed snapshot* by default, which is why ordinary reports had never blocked anybody: readers see a row-versioned snapshot and take no shared locks. But Serializable ignores that. It takes **key-range locks**, and the dashboard's scan of 1.8 million order lines escalated to a **table-level shared lock** on `OrderLines`. Every checkout trying to insert a new line had to wait for 400 suppliers' reports to finish.

```mermaid
sequenceDiagram
  participant SUP as 412 supplier dashboards
  participant DB as Azure SQL, OrderLines
  participant CO as Checkout
  SUP->>DB: SELECT seven-table join, Serializable
  Note over DB: Key-range locks, then escalation to a table S lock
  CO->>DB: INSERT order line for Trisha's store
  Note over CO: Blocked, waiting on the shared lock
  SUP->>DB: More dashboards arrive, 08:55 to 09:10
  DB-->>SUP: Results after 11 seconds
  DB-->>CO: Insert finally runs, 14 seconds late
```

Removing the `TransactionScope` stopped the blocking by lunchtime. It didn't stop the real problem. The next morning, with no locks involved, the database's CPU still sat at 90% from 08:55 to 09:15 and the dashboard took 11 seconds to load.

"We're asking the checkout database to be a data warehouse for twenty minutes every morning," Nakul said. "It's good at one of those jobs."

### 14:30, the same week: Himani's audit question

**Himani Ranade**, the CFO, forwarded an email from the external auditors with one line on top: "Can we answer this?"

> For every buyer, list each change to the credit limit in the last 18 months: previous value, new value, who approved it and why. And for order NX-38870: what was the buyer's available credit at 16:00 on the day it was approved?

The Credit service stored **current state**: `CreditAccounts(BuyerId, CreditLimit, Balance, Reserved, LastModifiedBy, LastModifiedUtc)`. A trigger added in month 7 copied old limits into an audit table, but it recorded neither *who approved* nor *why*, and it knew nothing about holds and payments. "Available credit at 16:00 on a given day" was simply not recoverable.

"We have the last page of every story," Himani said, "and none of the chapters. The auditor wants the chapters."

### Thursday: "let's event-source everything"

At Thursday's architecture guild, **Ritesh Dutta** had his hand up before the agenda was on screen. He'd watched a conference talk on event sourcing the night before, and he'd connected the two problems of the week.

"If every service stored events instead of rows, we'd never lose history again. The audit question becomes a query. The dashboards become projections. We could start with everything: orders, credit, inventory, even the catalogue admin screens."

**Vaibhav Kulshreshtha** asked the CTO question. "How long?"

"A few months?"

**Lavanya Kamath** was gentler than Ritesh feared. "I love that you're thinking about history. But think about the catalogue screens. Prerna edits the description of her 'Harbour Blue' exterior paint. Nobody, ever, will ask what that description said last Tuesday. If we event-source it, we'll be versioning `ProductDescriptionChanged` events for the rest of our lives to protect a history nobody reads."

You agreed with both of them, which is the useful kind of answer. "Ritesh's instinct is right for **one** of our domains and wrong for nine. Let's work out which one."

Three problems, three different tools:

| Problem | The tool this chapter gives it |
|---|---|
| Dashboards competing with checkout for the same tables | **CQRS**, with a separate read store |
| A slow seven-table aggregation run 400 times a morning | A **materialized view**, precomputed per supplier per day |
| "Show me every change and the state at 16:00" for credit | **Event sourcing**, for the credit ledger only |

## Pattern: CQRS

### The core mechanics

**CQRS** (Command Query Responsibility Segregation) means using **one model to change data** and **a different model to read it**. Greg Young named it around 2010, building on Bertrand Meyer's older principle of *command–query separation*: a method should either change state or return data, never both. CQRS applies that rule at the level of whole models.

> 🔗 **Deep dive:** The basic idea, with an end-to-end Azure example (Azure SQL write side, outbox, Service Bus projection, Cosmos DB read side), is already covered in [Services · Ch 3 · Who owns the data? — CQRS, explained simply](#services-data/h-cqrs-explained-simply) and [Services · Ch 3 · Who owns the data? — Code: CQRS on Azure, end to end](#services-data/h-code-cqrs-on-azure-end-to-end). This section focuses on the **levels** of CQRS, its boundaries and the consistency tricks the basic version skips.

**An everyday analogy: the airport.** The **check-in desk** is the write model: slow, careful, full of rules (passport, baggage allowance, seat rules). The **departures board** is the read model: shaped for thousands of glances a minute, denormalised (flight, gate, time, status in one row), and **a few seconds behind** the truth. Nobody wants the departures board to check passports, and nobody wants the check-in agent to read flight times off the board.

The most important thing to know about CQRS is that it's **a spectrum, not a switch**. Most teams that "do CQRS" only need the first two levels:

```mermaid
flowchart LR
  L0["Level 0<br/>one model for everything<br/>plain CRUD"]
  L1["Level 1<br/>separate read classes<br/>same database"]
  L2["Level 2<br/>reads on a replica<br/>same schema"]
  L3["Level 3<br/>separate read store<br/>updated by events"]
  L4["Level 4<br/>event-sourced writes<br/>projections for reads"]
  L0 -->|"queries get complex"| L1
  L1 -->|"read load hurts writes"| L2
  L2 -->|"shapes and stores diverge"| L3
  L3 -->|"history is the business"| L4
```

| Level | What changes | Consistency for reads | Typical NexusCommerce use |
|---|---|---|---|
| **0 · CRUD** | Nothing: one entity class reads and writes | Immediate | Catalogue admin screens |
| **1 · Separate read models, same database** | Commands go through aggregates; queries are hand-written SQL or projections into DTOs | Immediate | "My orders" list for buyers |
| **2 · Read replica** | Queries run on a readable secondary | Seconds of replication lag | Supplier exports, per-service reports |
| **3 · Separate read store** | Events update a store shaped for the query | Seconds of projection lag | Supplier dashboard in Cosmos DB |
| **4 · Event sourcing** | The write model *is* an event log | Projection lag on everything but the aggregate | Credit ledger |

**The algorithm in plain English:**

1. **Split the code first.** Commands (`PlaceOrder`, `ChangeCreditLimit`) go through the domain model and its rules. Queries (`GetSupplierDashboard`) bypass it and read data shaped for the screen.
2. **Commands return almost nothing**: an ID, a version, success or a rejection reason. Never a fat view.
3. **Move reads off the write path only when it hurts**: first to a replica, then to a separate store.
4. **If reads live in a separate store, feed it with events** from the write side, delivered reliably (outbox or change feed).
5. **Make every projection idempotent and version-aware**, because events repeat and arrive late.
6. **Design the UI for the lag**: show what the user just did, even if the read model hasn't caught up.

> **Aha!** Level 1 is where most of CQRS's value lives, and it costs almost nothing. Simply refusing to load an aggregate (with its lazy collections and rules) to render a list screen removes half the performance problems teams blame on their ORM.

### Pattern boundaries

**When to use it:**

| Trigger | Why CQRS fits |
|---|---|
| **Read and write volumes differ by orders of magnitude** | NexusCommerce's supplier dashboards run about 400 reads for every order placed in the 9 a.m. window |
| **Read and write shapes differ** | Writes protect rules on one order; reads aggregate thousands of orders by supplier and day |
| **Reads compete with writes for locks or CPU** | The 9 a.m. incident |
| **Reads need data from several services** | A read model can combine events from Orders, Inventory and Fulfilment without runtime calls |
| **Different scaling or availability needs** | The dashboard can be slightly stale; checkout can't be down |

**When NOT to use it:**

- **CRUD screens.** A form that edits a record and shows it back doesn't have two models; it has one. Splitting it doubles the code and adds lag for nothing.
- **When the reader needs the exact current value to make a decision.** Approving a credit hold must read the **write model**, never a dashboard that might be four seconds behind. Read models are for *looking*, not for *deciding*.
- **"CQRS everywhere"** as an architecture style. [Chapter 13](#dp-selection-matrix) lists it among the anti-patterns: every service with its own read store, projector and lag alerts, most of them serving one screen.
- **Before Level 1 has been tried.** If separate query classes on the same database solve the problem, stop there.

**Hard boundaries and trade-offs:**

| Cost | What it means |
|---|---|
| **Eventual consistency** (Level 2+) | A buyer places an order and the list doesn't show it for a second or two |
| **Two models to evolve** | A new field means changing the command side, the event, the projection and the read schema |
| **Projection operations** | Lag monitoring, poison events, rebuilds, idempotency |
| **Data duplication** | The same fact stored twice or more; storage and RU/s cost |
| **Debugging** | "The dashboard is wrong" might be a write bug, a projection bug or just lag |

- The **lag is not a bug**, but you must decide how much is acceptable per screen and alert when it's exceeded.
- CQRS changes **where** consistency lives: inside the write model it's strong; between write and read models it's eventual.

> **Boundary check:** CQRS stops paying the moment the read model is shaped exactly like the write model. Then it's just a copy with a delay.

### Monolith vs distributed

| Aspect | CQRS inside one process | CQRS across services and stores |
|---|---|---|
| **Read model** | Query classes, SQL views or EF projections over the same tables | Documents in Cosmos DB, an index in Azure AI Search, a warehouse |
| **How it's kept up to date** | It isn't: it reads the live tables | Events via the outbox or the change feed |
| **Lag** | None | Milliseconds to seconds; minutes during incidents |
| **Failure modes** | Slow queries | Lagging projector, poison events, missed events |
| **When it's enough** | Most of the time | When the read load or shape can't live with the writes |

NexusCommerce's modular monolith from [Chapter 2](#dp-modular-monolith-ddd) already had Level 1: commands through aggregates, queries through separate read classes. That's why the move to Level 3 for one dashboard took two weeks, not two quarters.

### Azure and C# implementation

NexusCommerce fixed the 9 a.m. problem in three steps, cheapest first.

**The plain-English algorithm:**

1. **Stop the bleeding:** remove the accidental Serializable transaction.
2. **Level 1 + 2:** move every supplier query into a read-only query class that connects with `ApplicationIntent=ReadOnly`, so Azure SQL routes it to a readable secondary replica.
3. **Level 3:** for the dashboard itself, build a materialized view in Cosmos DB (the next pattern).
4. **Handle read-your-writes** for the one screen where it matters: a buyer's order list right after checkout.

**Step 1: the one-line cause.**

```csharp
// Orders/Queries/SupplierDashboardQuery.cs, month 6 (the 9 a.m. bug)
using var scope = new TransactionScope(TransactionScopeAsyncFlowOption.Enabled);   // Serializable by default
var rows = await db.OrderLines /* seven-table join */ .ToListAsync(ct);
scope.Complete();
```

A query that only reads doesn't need a transaction scope at all. If you ever do need one, pass `new TransactionOptions { IsolationLevel = IsolationLevel.ReadCommitted }` explicitly.

**Step 2: a read-only query model on a replica.** The query side gets its own `DbContext` with no tracking and a read-only connection string. Business Critical, Premium and Hyperscale tiers of Azure SQL Database offer readable replicas; check the current docs for your tier and for how read scale-out is configured.

```csharp
// Orders/Queries/OrdersReadDbContext.cs
public sealed class OrdersReadDbContext(DbContextOptions<OrdersReadDbContext> options) : DbContext(options);

// Orders/Program.cs
builder.Services.AddDbContext<OrdersReadDbContext>(o => o
    .UseSqlServer(builder.Configuration.GetConnectionString("OrdersReadOnly"))   // ...;ApplicationIntent=ReadOnly;
    .UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking));
```

```csharp
// Orders/Queries/SupplierExportQuery.cs
public sealed record SupplierDayRow(DateTime Day, string Sku, int Units, decimal Revenue);

public sealed class SupplierExportQuery(OrdersReadDbContext db)
{
    public Task<List<SupplierDayRow>> RunAsync(Guid supplierId, DateTime from, DateTime to, CancellationToken ct)
        => db.Database.SqlQuery<SupplierDayRow>($"""
            SELECT CAST(o.ConfirmedUtc AS date) AS Day, l.Sku,
                   SUM(l.Quantity) AS Units, SUM(l.LineTotal) AS Revenue
            FROM OrderLines l JOIN Orders o ON o.Id = l.OrderId
            WHERE l.SupplierId = {supplierId} AND o.ConfirmedUtc >= {from} AND o.ConfirmedUtc < {to}
            GROUP BY CAST(o.ConfirmedUtc AS date), l.Sku
            """).ToListAsync(ct);   // interpolated values become SQL parameters
}
```

> **Watch out!** A replica is still the same schema with the same seven-table join. It moves the load off the primary, but the query is no faster. It's the right fix for occasional exports and the wrong fix for a dashboard 400 people open in the same quarter of an hour.

**Step 3** is the materialized view in the next section.

**Step 4: read-your-writes after checkout.** Trisha's buyers place an order and land on "My orders". If that list comes from a read model that's 800 ms behind, the order they just placed is missing, and they place it again. The options, in the order NexusCommerce reaches for them:

| Technique | How it works | Use it when |
|---|---|---|
| **Show what you just did** | The command response contains enough to render the new row; the UI inserts it optimistically | Almost always; it's free |
| **Version-aware read** | The command returns the new version; the query waits briefly until the view reaches it | The next screen must come from the read model |
| **Fall back to the write model** | If the view is still behind after a short wait, read this one item from the write side | Rare misses on a critical screen |
| **Sticky routing** | For a few seconds after a write, that user's reads go to the primary | Level 2 (replicas), where the lag is replication lag |

> **Aha!** Cosmos DB's **session consistency** guarantees read-your-writes for writes made *to Cosmos DB* within the same session. It does nothing for **projection lag**, where the write went to Azure SQL and a projector hasn't copied it yet. Those are two different delays, and they need different tricks.

> 🔗 **Deep dive:** Session tokens and read-your-writes routing for replication lag are already covered in [System Design · Ch 7 · CAP, PACELC and consistency models — Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers) and [System Design · Ch 4 · Replication, partitioning and sharding — C#: read-your-writes routing](#sd-replication-sharding/h-c-read-your-writes-routing).

Here's the version-aware read in time order:

```mermaid
sequenceDiagram
  participant UI as Buyer app
  participant W as Orders write API
  participant P as Projector
  participant R as Read API
  UI->>W: POST order
  W-->>UI: 201, orderId and version 7
  UI->>R: GET order, minVersion 7
  R->>R: View at version 6, wait up to 2 s
  P->>R: View updated to version 7
  R-->>UI: Order at version 7
  Note over UI,R: If still behind after 2 s, read the write model once
```

```csharp
// Orders/ReadApi/OrderViewEndpoints.cs
app.MapGet("/buyers/{buyerId:guid}/orders/{orderId:guid}",
    async (Guid buyerId, Guid orderId, long? minVersion,
           OrderViewStore views, OrdersWriteSideClient writeSide, TimeProvider clock, CancellationToken ct) =>
{
    var giveUpAt = clock.GetUtcNow().AddSeconds(2);

    while (true)
    {
        var view = await views.GetAsync(buyerId, orderId, ct);
        if (view is not null && (minVersion is null || view.Version >= minVersion))
            return Results.Ok(view);
        if (clock.GetUtcNow() >= giveUpAt) break;
        await Task.Delay(TimeSpan.FromMilliseconds(150), clock, ct);
    }

    // Rare and cheap when it's rare: one read from the source of truth.
    var fresh = await writeSide.GetOrderSummaryAsync(orderId, ct);
    return fresh is null ? Results.NotFound() : Results.Ok(fresh with { Freshness = "write-model" });
});
```

> **Watch out!** Never let the fallback become the normal path. Count how often it fires. If it fires on more than a small fraction of reads, your projector is too slow, and the fallback has quietly moved your read load back onto the write database.

## Pattern: Materialized View

### The core mechanics

A **materialized view** is a read model you **compute in advance** so that an expensive query becomes a cheap lookup. It's in Microsoft's Cloud Design Patterns catalogue under that name. The view holds no original data: everything in it can be thrown away and **rebuilt from the source of truth**.

**An everyday analogy: a football league table.** Nobody recomputes the table from every match result each time a fan glances at it. After each match, the table is updated: three points here, goal difference there. If someone spots an error, you can recompute the whole table from the season's results. The table is fast, shaped for readers, slightly behind during a match, and disposable.

**The algorithm in plain English:**

1. **Start from the query**, not the data: "for supplier S, sales per day for the last 30 days, with the top products."
2. **Design one document (or row) per answer**, keyed and partitioned by what the query filters on: supplier and day.
3. **Subscribe to the changes** that affect the answer: orders confirmed, lines cancelled, returns.
4. **Update the view idempotently**, so a repeated event changes nothing, and **order-tolerantly**, so a late event can't overwrite a newer one.
5. **Track the projector's position** (a checkpoint) and **its lag**.
6. **Keep a rebuild path**: a source of truth to recompute from, and a way to build a new version of the view beside the old one before switching readers.

Here's the supplier dashboard on Azure, end to end:

```mermaid
flowchart LR
  ORD["Orders service<br/>Container Apps"]
  SQL["Azure SQL Database<br/>orders + outbox"]
  SB["Service Bus<br/>topic order-events"]
  FN["Azure Functions<br/>supplier projector"]
  COS["Cosmos DB<br/>supplier-daily view"]
  API["Supplier portal API"]
  APPC["App Configuration<br/>active view version"]
  AI["Application Insights<br/>projection lag"]
  ORD --> SQL
  SQL -->|"outbox relay"| SB
  SB -->|"sub supplier-view"| FN
  FN --> COS
  API -->|"point reads"| COS
  API -.-> APPC
  FN -.-> AI
```

A view has a lifecycle of its own. Thinking of it this way is what makes rebuilds boring instead of frightening:

```mermaid
stateDiagram-v2
  state "Building from history" as Building
  state "Catching up with live events" as CatchingUp
  state "Live, serving readers" as Live
  state "Draining, old version" as Draining
  state "Deleted" as Deleted
  [*] --> Building: new view version created
  Building --> CatchingUp: backfill finished
  CatchingUp --> Live: lag under threshold, readers switched
  Live --> Draining: a newer version went live
  Draining --> Deleted: no readers for a day
  Live --> Building: poison bug fixed, rebuild
  Deleted --> [*]
```

> 🔗 **Deep dive:** The general options for reporting without hurting the operational database (readable replicas, Hyperscale named replicas, Fabric mirroring) are already compared in [Services · Ch 3 · Who owns the data? — Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout). A materialized view is the right tool when the query is **known in advance and runs constantly**; analytics platforms are the right tool when it isn't.

### Pattern boundaries

**When to use it:**

| Trigger | Why a view fits |
|---|---|
| The **same expensive query** runs many times with different parameters | Compute once per change instead of once per read |
| The query **joins or aggregates** across many rows or several services | The view stores the answer, pre-joined |
| Readers need **predictable, low latency** | A point read on a small document is about as cheap as Cosmos DB gets |
| The source store is **wrong for the query** | Partitioned by buyer, but suppliers ask by supplier ([Chapter 5](#dp-sharding-index-static) covers the index-table variant) |

**When NOT to use it:**

- **Ad-hoc questions.** "Which suppliers' sales dropped after the price change?" is analytics. Point a warehouse or a mirrored copy at it, not a hand-built view.
- **Decisions that need exact current values.** Available credit for approving an order comes from the credit ledger, not a view.
- **Data that changes faster than you can project it** and is read rarely. A view nobody reads is just a write amplifier.
- **Small data.** If the join over the source takes 20 ms, a view adds a projector, a store and lag to save nothing.

**Hard boundaries and trade-offs:**

| Cost | What it means |
|---|---|
| **Lag** | The view is always a little behind. Alert when "a little" becomes "a lot" |
| **Rebuild time** | A rebuild replays history. NexusCommerce's order-tracking view took six hours the first time |
| **Write amplification** | One order line may update the supplier view, the buyer view and the product view |
| **Storage and throughput cost** | Every view is more RU/s and more gigabytes |
| **Schema changes need a rebuild** | Adding "returns per day" to old days means recomputing them |
| **Correctness of increments** | Incrementing counters is fast and fragile; a replay can double-count |

- A view's **rebuild source** must exist. Service Bus doesn't keep delivered messages, so a view fed only by Service Bus needs either the write database (backfill by query) or a retained event log (Event Hubs capture, or an event store) to be rebuilt.
- The more views read one event stream, the more important **event schema discipline** becomes.

> **Boundary check:** A materialized view is a cache with a rebuild plan. If you can't rebuild it, it isn't a view; it's a second source of truth that's slowly going wrong.

### Monolith vs distributed

| Aspect | Inside one database | Across services and stores |
|---|---|---|
| **Mechanism** | An indexed view, or a summary table updated in the same transaction | A projector consuming events into another store |
| **Consistency** | Immediate: the view changes with the data | Eventual: seconds behind |
| **Write cost** | Paid inside the write transaction (it slows checkout) | Paid later, by a separate process |
| **Rebuild** | Drop and recreate the view or summary | Build a new version beside the old one, then switch |
| **Typical NexusCommerce use** | A small "orders per status" summary in the Orders module | The supplier dashboard in Cosmos DB |

> **Watch out!** SQL Server's indexed views are maintained **inside** every write that touches their base tables. An indexed view over `OrderLines` grouped by supplier would have moved the 9 a.m. cost into every checkout insert, all day. In-database views are great for low-write tables and a trap for hot ones.

### Azure and C# implementation

**The design.** Two kinds of document in one Cosmos DB container, `supplier-daily`, partitioned by `/supplierId`, so every dashboard read is a single-partition operation:

- a **contribution** document per supplier, per order: what this order contributed to this supplier's sales (`S-1042:order:NX-40217`);
- a **day rollup** per supplier, per day: the totals the dashboard shows (`S-1042:day:2026-03-14`).

NexusCommerce learned the hard way (see the war stories) that **incrementing** totals is fragile: a replay or a duplicate counts twice. So the projector **upserts the contribution, then recomputes the day** from that day's contributions. Upserts are naturally idempotent, recomputation is self-healing, and a cancelled line simply rewrites its contribution.

**The plain-English algorithm:**

1. Receive `OrderConfirmed`, `OrderLineCancelled` or `OrderLineReturned` from Service Bus, carrying the order's **version**.
2. For each supplier in the order, read that supplier's contribution document for the order.
3. If the stored contribution has a version **equal to or newer** than the event's, skip it: it's a duplicate or a late arrival.
4. Otherwise, write the new contribution with an **ETag check**, so two projector instances can't overwrite each other.
5. Recompute that supplier's day rollup with a single-partition aggregate query and upsert it.
6. Record the projection lag (now minus the event's time) as a metric.

```csharp
// SupplierView/Documents.cs
// The CosmosClient uses System.Text.Json with camel-case names, so Id becomes "id"
// and DateOnly is stored as "yyyy-MM-dd" (the client setup appears in the event store section).
namespace NexusCommerce.SupplierView;

public sealed record SupplierContribution(
    string Id, string SupplierId, string Type, Guid OrderId, long OrderVersion,
    DateOnly Day, IReadOnlyList<ContributionLine> Lines)
{
    public decimal Revenue => Lines.Sum(l => l.Revenue);
    public static string IdFor(string supplierId, Guid orderId) => $"{supplierId}:order:{orderId}";
}

public sealed record ContributionLine(string Sku, int Units, decimal Revenue);

public sealed record SupplierDay(
    string Id, string SupplierId, string Type, DateOnly Day,
    int Orders, int Units, decimal Revenue, IReadOnlyList<ContributionLine> TopSkus, DateTimeOffset AsOfUtc);
```

```csharp
// SupplierView/SupplierProjector.cs
using System.Net;
using Azure.Messaging.ServiceBus;
using Microsoft.Azure.Cosmos;
using Microsoft.Azure.Functions.Worker;

namespace NexusCommerce.SupplierView;

public sealed class SupplierProjector(CosmosClient cosmos, ProjectionMetrics metrics, TimeProvider clock)
{
    private readonly Container _view = cosmos.GetContainer("supplier", "supplier-daily");

    [Function(nameof(SupplierProjector))]
    public async Task Run(
        [ServiceBusTrigger("order-events", "supplier-view", Connection = "ServiceBus")] ServiceBusReceivedMessage msg,
        CancellationToken ct)
    {
        var evt = OrderEvent.Parse(msg);   // OrderConfirmed, OrderLineCancelled, OrderLineReturned
        foreach (var (supplierId, lines) in evt.LinesBySupplier())
        {
            await UpsertContributionAsync(supplierId, evt, lines, ct);   // steps 2 to 4
            await RecomputeDayAsync(supplierId, evt.Day, ct);            // step 5
        }
        metrics.RecordLag("supplier-daily", clock.GetUtcNow() - evt.OccurredUtc);   // step 6
    }

    private async Task UpsertContributionAsync(string supplierId, OrderEvent evt,
        IReadOnlyList<ContributionLine> lines, CancellationToken ct)
    {
        var id = SupplierContribution.IdFor(supplierId, evt.OrderId);
        var pk = new PartitionKey(supplierId);
        var next = new SupplierContribution(id, supplierId, "contribution", evt.OrderId, evt.OrderVersion, evt.Day, lines);

        try
        {
            var current = await _view.ReadItemAsync<SupplierContribution>(id, pk, cancellationToken: ct);
            if (current.Resource.OrderVersion >= evt.OrderVersion) return;   // duplicate or late: ignore
            await _view.ReplaceItemAsync(next, id, pk,
                new ItemRequestOptions { IfMatchEtag = current.ETag }, ct);  // nobody wrote in between
        }
        catch (CosmosException ex) when (ex.StatusCode == HttpStatusCode.NotFound)
        {
            await _view.CreateItemAsync(next, pk, cancellationToken: ct);    // a race here throws 409 and Service Bus redelivers
        }
    }

    private async Task RecomputeDayAsync(string supplierId, DateOnly day, CancellationToken ct)
    {
        var query = new QueryDefinition(
            "SELECT * FROM c WHERE c.type = 'contribution' AND c.day = @day")
            .WithParameter("@day", day.ToString("yyyy-MM-dd"));

        var contributions = new List<SupplierContribution>();
        using var it = _view.GetItemQueryIterator<SupplierContribution>(query,
            requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKey(supplierId) });
        while (it.HasMoreResults) contributions.AddRange(await it.ReadNextAsync(ct));

        var bySku = contributions.SelectMany(c => c.Lines)
            .GroupBy(l => l.Sku)
            .Select(g => new ContributionLine(g.Key, g.Sum(l => l.Units), g.Sum(l => l.Revenue)))
            .OrderByDescending(l => l.Revenue).Take(10).ToList();

        var rollup = new SupplierDay($"{supplierId}:day:{day:yyyy-MM-dd}", supplierId, "day", day,
            Orders: contributions.Count(c => c.Revenue != 0),
            Units: contributions.Sum(c => c.Lines.Sum(l => l.Units)),
            Revenue: contributions.Sum(c => c.Revenue),
            TopSkus: bySku, AsOfUtc: clock.GetUtcNow());

        await _view.UpsertItemAsync(rollup, new PartitionKey(supplierId), cancellationToken: ct);
    }
}
```

> **Aha!** Notice that nothing here depends on event **order** across orders. Each contribution is guarded by its own order's version, and the day rollup is recomputed from whatever contributions exist. That's the same idea as the commutative updates in [Chapter 3](#dp-saga): design the update so arrival order doesn't matter, and you no longer need ordered delivery.

> **Watch out!** Recomputing a day costs one small query per event. For a supplier with a few hundred orders a day, that's cheap. For a supplier with hundreds of thousands, switch to per-hour rollups or batch the recompute every few seconds. The pattern scales by changing the **granularity** of the rollup, not by going back to blind increments.

The dashboard itself is now a handful of point reads in one partition:

```csharp
// SupplierPortal/DashboardEndpoints.cs
app.MapGet("/suppliers/{supplierId}/dashboard", async (string supplierId, CosmosClient cosmos,
    IOptionsSnapshot<ViewOptions> views, TimeProvider clock, CancellationToken ct) =>
{
    var container = cosmos.GetContainer("supplier", views.Value.SupplierDailyContainer);   // from App Configuration
    var today = DateOnly.FromDateTime(clock.GetUtcNow().UtcDateTime);
    var items = Enumerable.Range(0, 30)
        .Select(d => (id: $"{supplierId}:day:{today.AddDays(-d):yyyy-MM-dd}", pk: new PartitionKey(supplierId)))
        .ToList();

    var days = await container.ReadManyItemsAsync<SupplierDay>(items, cancellationToken: ct);
    return Results.Ok(days.Resource.OrderBy(d => d.Day));
});
```

`ReadManyItemsAsync` fetches the 30 rollups in one call. Days with no sales simply don't come back.

**Rebuilding the view, blue-green.** When the view's shape changes (Lavanya wanted "returns per day" added in month 18), NexusCommerce builds a new container beside the old one:

1. Create `supplier-daily-v2`.
2. **Backfill** contributions from the source of truth: a batch job reads confirmed orders from the Azure SQL **replica** in pages and writes contributions to v2, remembering the highest order version it copied.
3. Point a **second subscription** (`supplier-view-v2`) of the projector at v2, so live events flow into both versions. The version guard makes the overlap between backfill and live events harmless.
4. When v2's lag is under threshold and spot checks match v1, flip `Views:SupplierDailyContainer` in **App Configuration**. Readers switch on their next refresh.
5. Keep v1 for a day, then delete it and its subscription.

```bicep
// infra/supplier-view.bicep (the container; the database and account are elsewhere)
resource supplierDailyV2 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2023-04-15' = {
  parent: supplierDb
  name: 'supplier-daily-v2'
  properties: {
    resource: {
      id: 'supplier-daily-v2'
      partitionKey: { paths: [ '/supplierId' ], kind: 'Hash' }
      defaultTtl: -1   // documents don't expire unless they set their own ttl
    }
    options: { autoscaleSettings: { maxThroughput: 4000 } }
  }
}
```

The autoscale ceiling above is only an example; size it from measured RU/s, and check the current Bicep API versions.

> **Try this yourself:** Add a `ttl` of 400 days to contribution documents and keep day rollups forever. What does that do to your ability to rebuild old days, and where would you need to read from instead?

## Pattern: Event Sourcing

### The core mechanics

**Event sourcing** stores **every change to an entity as an immutable event**, in order, and treats that sequence as the source of truth. Current state isn't stored; it's **derived** by replaying the events. Martin Fowler's bliki entry on it is still the clearest short definition.

> 🔗 **Deep dive:** The basic idea (the statement vs the balance) and the "when is it worth it" table are already covered in [Services · Ch 3 · Who owns the data? — Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending). This section goes into the mechanics you need to run it: streams, concurrency, snapshots, versioning, projections, erasure and rebuilds.

**An everyday analogy: a chess score sheet.** Players write down every move: e4, e5, Nf3. The board in front of them is just the result of replaying the moves. From the score sheet you can rebuild the board at move 23, analyse why a game was lost, or produce a new kind of statistics nobody thought of during the game. You can't do any of that from a photo of the final board.

**The vocabulary, in plain English:**

| Term | Meaning | NexusCommerce credit ledger |
|---|---|---|
| **Event** | A past-tense fact, immutable once written | `CreditLimitChanged`, `CreditHoldPlaced` |
| **Stream** | The ordered events for one entity | `credit-{buyerId}`: one per buyer |
| **Event store** | The database of streams, append-only | A Cosmos DB container, partitioned by stream |
| **Aggregate** | The object that makes decisions by replaying its stream | `CreditAccount` |
| **Apply (fold)** | Updating in-memory state from one event; no rules, ever | `Limit = e.NewLimit` |
| **Projection** | A read model built by processing events | Credit summary, limit audit for Himani |
| **Snapshot** | A saved copy of the state at some version, to speed up loading | Every 100 events |
| **Upcaster** | Code that converts an old event version to the current shape on read | `CreditLimitChanged` v1 to v2 |
| **Checkpoint** | How far a projection has read | Change feed lease |

**The algorithm in plain English** for handling one command:

1. **Load** the latest snapshot of the stream, if any, then the events after it.
2. **Rebuild** the aggregate by applying each event in order. Note the version you loaded.
3. **Decide**: run the business rules against that state. If the command is refused, stop; nothing is written.
4. **Produce** new events describing what happened. Don't change state directly.
5. **Append** the events **only if the stream is still at the version you loaded** (optimistic concurrency). If someone else appended first, reload and decide again.
6. **Project**: projections pick up the new events asynchronously and update read models; integration events go out to other services.
7. **Snapshot** occasionally, to keep loading fast.

The heart of it is step 5. Here two credit controllers change Trisha's chain's limit at the same moment:

```mermaid
sequenceDiagram
  participant A as Controller A
  participant B as Controller B
  participant H as Credit command handler
  participant ES as Event store, stream credit-T
  A->>H: ChangeLimit to 450,000
  B->>H: ChangeLimit to 400,000
  H->>ES: Read stream, version 812
  H->>ES: Read stream, version 812
  H->>ES: Append event 813, expect 812
  ES-->>H: OK for A
  H->>ES: Append event 813, expect 812
  ES-->>H: Conflict for B, 813 exists
  H->>ES: B reloads, version 813, limit 450,000
  H-->>B: Limit changed since you looked, confirm 400,000
```

> **Aha!** Optimistic concurrency on a stream gives you something a lot of CRUD systems quietly lack: **no lost updates, ever**, and a precise record of who changed what, in which order. For a credit ledger, that's the whole point.

The aggregate and its events look like this:

```mermaid
classDiagram
  class CreditAccount {
    +Guid BuyerId
    +decimal Limit
    +decimal Balance
    +decimal Reserved
    +decimal Available
    +long Version
    +ChangeLimit()
    +PlaceHold()
    +ReleaseHold()
    +ConvertHold()
    +RecordPayment()
  }
  class IDomainEvent {
    <<interface>>
  }
  class CreditAccountOpened
  class CreditLimitChanged
  class CreditHoldPlaced
  class CreditHoldReleased
  class CreditHoldConverted
  class PaymentReceived
  IDomainEvent <|.. CreditAccountOpened
  IDomainEvent <|.. CreditLimitChanged
  IDomainEvent <|.. CreditHoldPlaced
  IDomainEvent <|.. CreditHoldReleased
  IDomainEvent <|.. CreditHoldConverted
  IDomainEvent <|.. PaymentReceived
  CreditAccount ..> IDomainEvent : raises and applies
```

### Pattern boundaries

NexusCommerce scored every domain on two questions: **how much is the history worth to the business**, and **how complex is the behaviour**. Only one domain landed where event sourcing pays:

```mermaid
quadrantChart
  title Where event sourcing pays at NexusCommerce
  x-axis Simple behaviour --> Complex behaviour
  y-axis History has little value --> History is the business
  quadrant-1 Event-source it
  quadrant-2 Audit table or ledger table
  quadrant-3 Plain CRUD
  quadrant-4 Rich model, state storage
  Credit ledger: [0.75, 0.92]
  Orders: [0.7, 0.45]
  Inventory: [0.55, 0.35]
  Contract pricing: [0.8, 0.3]
  Supplier onboarding: [0.35, 0.5]
  Catalogue admin: [0.15, 0.08]
  Invoicing: [0.45, 0.62]
```

**When to use it:**

| Trigger | Why event sourcing fits |
|---|---|
| **Audit is a business requirement**, not a nice-to-have | The auditor's question becomes "read the stream" |
| **Temporal questions**: "what was true at 16:00 on that day?" | Replay up to that moment |
| The domain **already speaks in events**: ledgers, holds, payments, approvals | You're writing down what accountants already think |
| You expect to **derive new read models from old history** | Projections can be added years later and replayed |
| **Concurrency must be exact** on a small, hot entity | Stream versioning prevents lost updates by construction |

**When NOT to use it:**

- **CRUD domains.** Catalogue admin is a form. Event-sourcing it produces `ProductDescriptionChanged` events that are just "the row changed", with all the costs and none of the value. People call this *CRUD sourcing*, and it's the most common way event sourcing projects fail.
- **"Everything, everywhere."** Event sourcing is a per-aggregate decision, not a platform choice. Mixing an event-sourced Credit service with state-stored Orders is normal and healthy.
- **When you only need an audit trail.** If the question is "who changed what, when", Azure SQL Database's **temporal tables** (system-versioned history) or **ledger tables** (tamper-evident history) may answer it with no new architecture. Event sourcing is for when you make **decisions** from history, not just when you keep it.
- **A team doing it for the first time on a critical deadline.** The learning curve is real; pick a small, well-understood aggregate first.
- **Data you must truly delete.** Erasure in an immutable log needs crypto-shredding (below), which is a design decision, not an afterthought.

**Hard boundaries and trade-offs:**

| Cost | What it means |
|---|---|
| **Schema evolution forever** | Events written in year 2 must still be readable in year 7. Every change needs an upcaster or a new event type |
| **Rebuild time** | Replaying 140 million events takes hours. Plan for it, measure it, parallelise by partition |
| **Everything else is eventually consistent** | Only the aggregate's own stream is strongly consistent; every list and search is a projection |
| **Querying** | "All buyers over 80% of their limit" isn't a query on the event store; it's a projection you build |
| **Long streams** | An entity with tens of thousands of events per year needs snapshots, or a different design |
| **Erasure** | You can't simply delete a fact from the middle of a stream |
| **Tooling and skills** | Debugging means reading streams; onboarding takes longer |

> **Watch out!** Don't confuse **domain events** inside the event store with **integration events** published to other services. The first are private, fine-grained and shaped by your aggregate; the second are public contracts. Publishing raw event-store events to other teams welds your internal model to their code. More on this in the boundary note after this pattern.

> **Boundary check:** If nobody can name a question that only the history can answer, you don't need event sourcing. You need an `UpdatedAt` column.

### Monolith vs distributed

| Aspect | Inside one process | Across services |
|---|---|---|
| **Event store** | A table in the same PostgreSQL or SQL database, often through a library such as Marten | A dedicated store: Cosmos DB, KurrentDB, or a database per service |
| **Projections** | Can run **inline**, in the same transaction as the append, so reads are immediately consistent | Run **asynchronously** from the change feed or a subscription |
| **Publishing** | In-process handlers | Integration events through Service Bus, translated from domain events |
| **Rebuilds** | Replay inside the app at start-up or on demand | A separate job, rate-limited, writing to a new read store |
| **Strength** | Simple, strongly consistent read models for small systems | Independent scaling of reads; many consumers |

> **Aha!** Inline projections are the underrated trick of in-process event sourcing. If the projection is written in the same transaction as the events, you get event sourcing's history **without** eventual consistency for that read model. Marten on PostgreSQL supports this directly; with Cosmos DB, the nearest equivalent is writing a summary document in the same transactional batch as the events, in the same partition.

### Azure and C# implementation

NexusCommerce event-sourced exactly one thing: the **credit ledger**. In [Chapter 3](#dp-saga), credit holds were protected by commutative SQL updates. In year 2, the Credit service moved to an event-sourced `CreditAccount`, and the stream's optimistic concurrency took over that job.

**The plain-English algorithm for the whole service:**

1. **Store events in Cosmos DB**, one container, partition key `/streamId`, one stream per buyer (`credit-{buyerId}`). Each event's `id` is its sequence number, so two writers can't both write event 813: Cosmos DB enforces unique `id`s within a logical partition.
2. **Append atomically** with a **transactional batch** (all events of one command, or none).
3. **Rebuild** the aggregate from the latest snapshot plus the events after it.
4. **Snapshot** every 100 events into a separate container, so the ledger's change feed contains only events.
5. **Upcast** old event versions on read; never rewrite stored events.
6. **Project** from the ledger's **change feed** with Azure Functions: one function per read model, each with its own lease prefix.
7. **Publish** public integration events to Service Bus from a projection, so the change feed doubles as the outbox.
8. **Answer temporal questions** by replaying a stream up to a moment.
9. **Rebuild** projections by starting a new projector version from the beginning of the change feed.
10. **Protect personal data** with per-buyer keys, so erasure is a key deletion.

Here's the event store and what reads from it:

```mermaid
flowchart LR
  API["Credit API<br/>Container Apps"]
  LEDGER["Cosmos DB<br/>ledger, pk streamId"]
  SNAP["Cosmos DB<br/>snapshots"]
  FN1["Azure Functions<br/>summary projector"]
  FN2["Azure Functions<br/>audit projector"]
  FN3["Azure Functions<br/>integration publisher"]
  SUM["Cosmos DB<br/>credit-summary view"]
  AUD["Azure SQL Database<br/>limit audit for finance"]
  SB["Service Bus<br/>topic credit-events"]
  KV["Key Vault<br/>key-encryption key"]
  API -->|"append batch"| LEDGER
  API <--> SNAP
  API -.->|"wrap and unwrap data keys"| KV
  LEDGER -->|"change feed"| FN1 --> SUM
  LEDGER -->|"change feed"| FN2 --> AUD
  LEDGER -->|"change feed"| FN3 --> SB
```

And the shape of what's stored:

```mermaid
erDiagram
  STREAM ||--o{ EVENT_DOC : "contains"
  STREAM ||--o| SNAPSHOT_DOC : "summarised by"
  STREAM ||--o| SUBJECT_KEY : "personal data locked by"
  EVENT_DOC }o--|| PROJECTION_LEASE : "read up to"
  STREAM {
    string streamId PK
  }
  EVENT_DOC {
    string id "sequence, zero padded"
    string streamId FK
    long sequence
    string type
    int schemaVersion
    json data
    json metadata
  }
  SNAPSHOT_DOC {
    string id "latest"
    string streamId FK
    long version
    int stateVersion
    json state
  }
  SUBJECT_KEY {
    string buyerId PK
    string wrappedKey
    datetime createdUtc
  }
  PROJECTION_LEASE {
    string id PK
    string continuationToken
    string owner
  }
```

**1. The documents and the client.** The Cosmos DB client is configured for System.Text.Json with camel-case names, so `id` and `streamId` come out the way Cosmos DB expects. (Newer SDK versions expose an option for this; check the current SDK docs.)

```csharp
// Credit/EventStore/LedgerDocument.cs
using System.Text.Json.Nodes;

namespace NexusCommerce.Credit.EventStore;

public sealed record LedgerDocument(
    string Id,              // the sequence number, zero padded: "000000000813"
    string StreamId,        // "credit-{buyerId}", the partition key
    long Sequence,
    string Type,            // "CreditLimitChanged"
    int SchemaVersion,      // for upcasting
    JsonObject Data,
    EventMetadata Metadata);

public sealed record EventMetadata(
    string CorrelationId, string CausationId, string Actor, DateTimeOffset OccurredUtc);
```

```csharp
// Credit/Program.cs (the Cosmos DB client)
builder.Services.AddSingleton(sp => new CosmosClient(
    builder.Configuration["Cosmos:Endpoint"], new DefaultAzureCredential(),
    new CosmosClientOptions
    {
        UseSystemTextJsonSerializerWithOptions = new JsonSerializerOptions(JsonSerializerDefaults.Web),
        ConsistencyLevel = ConsistencyLevel.Session
    }));
```

**2. The event store: read and append.**

```csharp
// Credit/EventStore/CosmosEventStore.cs
using System.Net;
using Microsoft.Azure.Cosmos;

namespace NexusCommerce.Credit.EventStore;

public sealed class ConcurrencyException(string streamId, long expected)
    : Exception($"Stream {streamId} is no longer at version {expected}");

public sealed class CosmosEventStore(CosmosClient cosmos, EventSerializer serializer)
{
    private readonly Container _ledger = cosmos.GetContainer("credit", "ledger");

    public async Task<IReadOnlyList<IDomainEvent>> ReadAsync(
        string streamId, long afterSequence, DateTimeOffset? until, CancellationToken ct)
    {
        var sql = "SELECT * FROM c WHERE c.sequence > @after"
                + (until is null ? "" : " AND c.metadata.occurredUtc <= @until")
                + " ORDER BY c.sequence";
        var query = new QueryDefinition(sql).WithParameter("@after", afterSequence);
        if (until is not null) query = query.WithParameter("@until", until.Value);

        var events = new List<IDomainEvent>();
        using var it = _ledger.GetItemQueryIterator<LedgerDocument>(query,
            requestOptions: new QueryRequestOptions { PartitionKey = new PartitionKey(streamId) });
        while (it.HasMoreResults)
            foreach (var doc in await it.ReadNextAsync(ct))
                events.Add(serializer.Deserialize(doc));   // upcasts old versions on the way in
        return events;
    }

    public async Task<long> AppendAsync(string streamId, long expectedVersion,
        IReadOnlyList<IDomainEvent> newEvents, EventMetadata metadata, CancellationToken ct)
    {
        var batch = _ledger.CreateTransactionalBatch(new PartitionKey(streamId));
        var sequence = expectedVersion;
        foreach (var e in newEvents)
            batch.CreateItem(serializer.Serialize(streamId, ++sequence, e, metadata));   // id = sequence

        using var response = await batch.ExecuteAsync(ct);
        if (response.StatusCode == HttpStatusCode.Conflict)
            throw new ConcurrencyException(streamId, expectedVersion);   // someone appended first
        if (!response.IsSuccessStatusCode)
            throw new InvalidOperationException($"Append to {streamId} failed: {response.StatusCode} {response.ErrorMessage}");
        return sequence;
    }
}
```

A transactional batch is all-or-nothing within one logical partition and has size and operation-count limits (check the current figures). One command produces one to three events, far inside them. A logical partition also has a storage limit (check the current figure on Microsoft Learn); a buyer's credit stream, even with snapshots never pruned, stays tiny compared with it.

> 🔗 **Deep dive:** Optimistic concurrency with Cosmos DB ETags, the other common way to do this (a stream-head document updated with `IfMatchEtag`), is already covered in [System Design · Ch 9 · IDs, locks, consensus and clocks — Optimistic concurrency with Cosmos DB ETags](#sd-coordination/h-optimistic-concurrency-with-cosmos-db-etags). The unique-`id` approach above needs no head document, which saves a write per command.

**3. The aggregate.** Decisions check rules and raise events. `Apply` only records facts; it never checks a rule, because the fact already happened.

```csharp
// Credit/Domain/CreditAccount.cs
namespace NexusCommerce.Credit.Domain;

public interface IDomainEvent;
public sealed record CreditAccountOpened(Guid BuyerId, decimal InitialLimit, string OpenedBy) : IDomainEvent;
public sealed record CreditLimitChanged(Guid BuyerId, decimal PreviousLimit, decimal NewLimit,
    string ApprovedBy, string ReasonCode) : IDomainEvent;
public sealed record CreditHoldPlaced(Guid BuyerId, Guid HoldId, Guid OrderId, decimal Amount) : IDomainEvent;
public sealed record CreditHoldReleased(Guid BuyerId, Guid HoldId, decimal Amount) : IDomainEvent;
public sealed record CreditHoldConverted(Guid BuyerId, Guid HoldId, decimal Amount) : IDomainEvent;
public sealed record PaymentReceived(Guid BuyerId, decimal Amount, string Reference) : IDomainEvent;

public sealed record CreditSnapshot(Guid BuyerId, decimal Limit, decimal Balance,
    Dictionary<Guid, decimal> Holds, long Version, int StateVersion);

public sealed class CreditAccount
{
    private readonly Dictionary<Guid, decimal> _holds = [];
    private readonly List<IDomainEvent> _pending = [];

    public Guid BuyerId { get; private set; }
    public decimal Limit { get; private set; }
    public decimal Balance { get; private set; }
    public decimal Reserved => _holds.Values.Sum();
    public decimal Available => Limit - Balance - Reserved;
    public long Version { get; private set; }
    public long ExpectedVersion => Version - _pending.Count;   // the version we loaded
    public IReadOnlyList<IDomainEvent> PendingEvents => _pending;

    public static CreditAccount Rehydrate(CreditSnapshot? snapshot, IEnumerable<IDomainEvent> events)
    {
        var account = snapshot is null ? new CreditAccount() : FromSnapshot(snapshot);
        foreach (var e in events) account.Apply(e);
        return account;
    }

    // ---- Decisions: rules first, then a fact ----
    public Result ChangeLimit(decimal newLimit, string approvedBy, string reasonCode)
    {
        if (newLimit < 0) return Result.Fail("A limit can't be negative");
        if (newLimit < Balance + Reserved) return Result.Fail("New limit is below current exposure");
        if (newLimit == Limit) return Result.Ok();   // nothing happened, so no event
        Raise(new CreditLimitChanged(BuyerId, Limit, newLimit, approvedBy, reasonCode));
        return Result.Ok();
    }

    public Result PlaceHold(Guid holdId, Guid orderId, decimal amount)
    {
        if (_holds.ContainsKey(holdId)) return Result.Ok();                 // idempotent repeat
        if (amount > Available) return Result.Fail("Credit limit exceeded");
        Raise(new CreditHoldPlaced(BuyerId, holdId, orderId, amount));
        return Result.Ok();
    }

    public Result ReleaseHold(Guid holdId)
    {
        if (_holds.TryGetValue(holdId, out var amount)) Raise(new CreditHoldReleased(BuyerId, holdId, amount));
        return Result.Ok();                                                 // releasing twice is harmless
    }

    public Result ConvertHold(Guid holdId)
    {
        if (!_holds.TryGetValue(holdId, out var amount)) return Result.Fail("No such hold");
        Raise(new CreditHoldConverted(BuyerId, holdId, amount));
        return Result.Ok();
    }

    // ---- Evolution: facts only, no rules ----
    private void Apply(IDomainEvent e)
    {
        switch (e)
        {
            case CreditAccountOpened o: BuyerId = o.BuyerId; Limit = o.InitialLimit; break;
            case CreditLimitChanged c: Limit = c.NewLimit; break;
            case CreditHoldPlaced h: _holds[h.HoldId] = h.Amount; break;
            case CreditHoldReleased r: _holds.Remove(r.HoldId); break;
            case CreditHoldConverted v: _holds.Remove(v.HoldId); Balance += v.Amount; break;
            case PaymentReceived p: Balance -= p.Amount; break;
        }
        Version++;
    }

    private void Raise(IDomainEvent e) { Apply(e); _pending.Add(e); }

    internal CreditSnapshot ToSnapshot() => new(BuyerId, Limit, Balance, new(_holds), Version, StateVersion: 1);
    internal static CreditAccount FromSnapshot(CreditSnapshot s)
    {
        var a = new CreditAccount { BuyerId = s.BuyerId, Limit = s.Limit, Balance = s.Balance, Version = s.Version };
        foreach (var (id, amount) in s.Holds) a._holds[id] = amount;
        return a;
    }
}
```

**4. The command handler: load, decide, append, retry on conflict, snapshot.**

```csharp
// Credit/Application/CreditCommandHandler.cs
namespace NexusCommerce.Credit.Application;

public sealed class CreditCommandHandler(CosmosEventStore store, SnapshotStore snapshots)
{
    private const int SnapshotEvery = 100;

    public async Task<Result> HandleAsync(Guid buyerId, Func<CreditAccount, Result> decide,
        EventMetadata metadata, CancellationToken ct)
    {
        var streamId = $"credit-{buyerId}";

        for (var attempt = 1; attempt <= 3; attempt++)
        {
            var snapshot = await snapshots.TryGetAsync(streamId, ct);            // null if missing or outdated
            var events = await store.ReadAsync(streamId, snapshot?.Version ?? 0, until: null, ct);
            var account = CreditAccount.Rehydrate(snapshot, events);

            var result = decide(account);
            if (!result.IsSuccess || account.PendingEvents.Count == 0) return result;

            try
            {
                var newVersion = await store.AppendAsync(
                    streamId, account.ExpectedVersion, account.PendingEvents, metadata, ct);

                if (newVersion / SnapshotEvery > account.ExpectedVersion / SnapshotEvery)
                    await snapshots.SaveAsync(streamId, account.ToSnapshot(), ct);   // failure here is harmless
                return result;
            }
            catch (ConcurrencyException) when (attempt < 3)
            {
                // Someone appended first. Reload and decide again against the new facts.
            }
        }
        return Result.Fail("This account is busy. Please try again.");
    }
}
```

The saga's `ReserveCredit` activity from [Chapter 3](#dp-saga) now ends here: `handler.HandleAsync(buyerId, a => a.PlaceHold(holdId, orderId, amount), meta, ct)`.

> **Aha!** Snapshots are a **cache**, not a source of truth. `TryGetAsync` returns null if the snapshot's `StateVersion` doesn't match the code's current shape, and the handler simply replays from the start. That's why a snapshot can be written with a plain upsert, outside the append, and why a failed snapshot write is harmless.

**5. Upcasting: old events, current code.** In month 20, finance asked for a `ReasonCode` on every limit change, and `ChangedBy` was renamed to `ApprovedBy`. Old events stay exactly as written; an upcaster converts them on the way in:

```csharp
// Credit/EventStore/Upcasting.cs
using System.Text.Json.Nodes;

namespace NexusCommerce.Credit.EventStore;

public interface IUpcaster
{
    string EventType { get; }
    int FromVersion { get; }                 // converts FromVersion into FromVersion + 1
    JsonObject Upcast(JsonObject data);
}

public sealed class CreditLimitChangedV1ToV2 : IUpcaster
{
    public string EventType => "CreditLimitChanged";
    public int FromVersion => 1;

    public JsonObject Upcast(JsonObject d)
    {
        d["approvedBy"] ??= d["changedBy"]?.DeepClone() ?? "unknown";
        d.Remove("changedBy");
        d["reasonCode"] ??= "PRE-V2-UNRECORDED";   // honest about what we don't know
        return d;
    }
}

public sealed class EventSerializer(IEnumerable<IUpcaster> upcasters, EventTypeMap types)
{
    private readonly ILookup<(string, int), IUpcaster> _chain =
        upcasters.ToLookup(u => (u.EventType, u.FromVersion));

    public IDomainEvent Deserialize(LedgerDocument doc)
    {
        var data = doc.Data;
        var version = doc.SchemaVersion;
        while (_chain[(doc.Type, version)].FirstOrDefault() is { } step)
        {
            data = step.Upcast(data);
            version++;
        }
        return (IDomainEvent)data.Deserialize(types.Resolve(doc.Type, version))!;
    }

    // Serialize(...) writes Type and the *current* SchemaVersion from the same map.
}
```

```mermaid
flowchart LR
  OLD["Stored event<br/>CreditLimitChanged v1<br/>changedBy only"]
  UP1["Upcaster v1 to v2<br/>rename, add reason code"]
  UP2["Upcaster v2 to v3<br/>add currency"]
  CUR["Current shape<br/>CreditLimitChanged v3"]
  AGG["CreditAccount.Apply"]
  OLD --> UP1 --> UP2 --> CUR --> AGG
```

Three rules keep schema evolution survivable:

1. **Never edit a stored event** (the one exception is crypto-shredding, below, which changes nothing but makes a key disappear).
2. **Additive changes get an upcaster**; **meaning changes get a new event type**. If "limit changed" starts to mean something different, it's `CreditLimitReset`, not `CreditLimitChanged` v4.
3. **The type name is a contract.** Map stored type names to CLR types explicitly (`EventTypeMap`), so renaming a C# class can't break replay.

> 🔗 **Deep dive:** Versioning strategies for messages in general (additive changes, new types, version headers) are already covered in [Messaging · Ch 10 · Schemas, testing and migration — Versioning strategies](#messaging-schemas/h-versioning-strategies). Event-store events are the hardest case: they're never retired.

**6. Projections from the change feed.** Each read model gets its own function and its own lease prefix, so a broken audit projection can't stop the summary. Events are immutable inserts, which suits the change feed's default "latest version" mode perfectly: there are no intermediate versions to miss.

```csharp
// Credit/Projections/CreditSummaryProjector.cs
using Microsoft.Azure.Cosmos;
using Microsoft.Azure.Functions.Worker;

namespace NexusCommerce.Credit.Projections;

public sealed class CreditSummaryProjector(CosmosClient cosmos, EventSerializer serializer)
{
    private readonly Container _summary = cosmos.GetContainer("credit", "credit-summary");

    [Function(nameof(CreditSummaryProjector))]
    [ExponentialBackoffRetry(5, "00:00:04", "00:05:00")]   // check which triggers support retry policies
    public async Task Run(
        [CosmosDBTrigger("credit", "ledger", Connection = "CosmosLedger",
            LeaseContainerName = "leases", LeaseContainerPrefix = "summary-v1-",
            CreateLeaseContainerIfNotExists = true)] IReadOnlyList<LedgerDocument> batch,
        CancellationToken ct)
    {
        // Order is guaranteed within a stream (one partition key), which is all this view needs.
        foreach (var stream in batch.GroupBy(d => d.StreamId))
        {
            var view = await LoadOrCreateAsync(stream.Key, ct);
            foreach (var doc in stream.OrderBy(d => d.Sequence))
            {
                if (doc.Sequence <= view.LastSequence) continue;   // already applied: replays are safe
                view = view.Apply(serializer.Deserialize(doc), doc.Sequence, doc.Metadata.OccurredUtc);
            }
            await _summary.UpsertItemAsync(view, new PartitionKey(view.BuyerId.ToString()), cancellationToken: ct);
        }
    }

    private async Task<CreditSummary> LoadOrCreateAsync(string streamId, CancellationToken ct)
    {
        var buyerId = streamId["credit-".Length..];
        try { return (await _summary.ReadItemAsync<CreditSummary>(buyerId, new PartitionKey(buyerId), cancellationToken: ct)).Resource; }
        catch (CosmosException ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound) { return CreditSummary.Empty(Guid.Parse(buyerId)); }
    }
}
```

Himani's audit projection is a second function (lease prefix `audit-v1-`) that writes one row per `CreditLimitChanged` into an Azure SQL table finance already queries from Power BI. A third function (lease prefix `publish-v1-`) translates selected domain events into **integration events** and sends them to the `credit-events` topic, so the change feed is the outbox.

> 🔗 **Deep dive:** Using the Cosmos DB change feed as the outbox relay is already covered in detail in [Messaging · Ch 3 · The dual-write trap and the outbox — 6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay), and why an event store needs no separate outbox is in [Messaging · Ch 3 · The dual-write trap and the outbox — When you do not need an outbox](#messaging-outbox/h-when-you-do-not-need-an-outbox).

> **Watch out!** Monitor projection lag per projector. The Cosmos DB SDK has a **change feed estimator** that reports how many changes a processor hasn't read yet; alert on it, and on the age of the newest event each view has applied.

**7. The auditor's question, answered.** "What was the buyer's available credit at 16:00 on the day NX-38870 was approved?" is a replay that stops at a moment:

```csharp
// Credit/Queries/CreditAsOfQuery.cs
public sealed record CreditPosition(decimal Limit, decimal Balance, decimal Reserved, decimal Available, long Version);

public sealed class CreditAsOfQuery(CosmosEventStore store)
{
    public async Task<CreditPosition> AtAsync(Guid buyerId, DateTimeOffset moment, CancellationToken ct)
    {
        var events = await store.ReadAsync($"credit-{buyerId}", afterSequence: 0, until: moment, ct);
        var account = CreditAccount.Rehydrate(snapshot: null, events);   // snapshots are "now"; replay from the start
        return new(account.Limit, account.Balance, account.Reserved, account.Available, account.Version);
    }
}
```

The 18-month list of limit changes, with who approved and why, is a `SELECT` on the audit projection. Both answers took Nakul an afternoon to build, once the history existed. The history before the migration came from importing the old audit table as `CreditLimitChanged` v1 events with `reasonCode = "PRE-V2-UNRECORDED"`: honest about the gap, rather than inventing reasons.

**8. Rebuilds and the replay tool.** A **full rebuild** of a view is just a new projector version: deploy `CreditSummaryProjector` with lease prefix `summary-v2-`, writing to `credit-summary-v2`, with `StartFromBeginning = true`. It replays the whole ledger, catches up, and keeps going live. When its lag is low, flip the readers' container name in App Configuration and retire v1, exactly as with the supplier view.

For targeted work (re-project one buyer after a bug, or compare a new projection against the old one without writing anything) NexusCommerce runs a small **replay tool** as a Container Apps job. It reads the change feed from the beginning with the pull model and is **rate-limited**, because a replay is a traffic spike you schedule yourself:

```csharp
// tools/CreditReplay/Program.cs
using System.Net;
using System.Threading.RateLimiting;
using Microsoft.Azure.Cosmos;

var buyerFilter = args.FirstOrDefault(a => a.StartsWith("--buyer="))?["--buyer=".Length..];
var dryRun = args.Contains("--dry-run");

var cosmos = new CosmosClient(Environment.GetEnvironmentVariable("COSMOS_ENDPOINT"), new DefaultAzureCredential(), CosmosSetup.Options);
var ledger = cosmos.GetContainer("credit", "ledger");
var target = cosmos.GetContainer("credit", Environment.GetEnvironmentVariable("TARGET_CONTAINER")!);
var projector = new CreditSummaryRebuilder(CosmosSetup.Serializer);

using var limiter = new TokenBucketRateLimiter(new TokenBucketRateLimiterOptions
{
    TokenLimit = 200, TokensPerPeriod = 200, ReplenishmentPeriod = TimeSpan.FromSeconds(1),
    QueueLimit = 10_000, QueueProcessingOrder = QueueProcessingOrder.OldestFirst
});

var start = buyerFilter is null
    ? ChangeFeedStartFrom.Beginning()                                           // everything
    : ChangeFeedStartFrom.Beginning(FeedRange.FromPartitionKey(new PartitionKey($"credit-{buyerFilter}")));   // one stream

var feed = ledger.GetChangeFeedIterator<LedgerDocument>(start, ChangeFeedMode.LatestVersion);
long applied = 0;

while (feed.HasMoreResults)
{
    var page = await feed.ReadNextAsync();
    if (page.StatusCode == HttpStatusCode.NotModified) break;                   // caught up with now

    foreach (var doc in page)
    {
        using var lease = await limiter.AcquireAsync(1);
        var changed = projector.Apply(doc);                                     // in-memory, per stream
        if (!dryRun && changed is not null)
            await target.UpsertItemAsync(changed, new PartitionKey(changed.BuyerId.ToString()));
        applied++;
    }
}

Console.WriteLine($"Replayed {applied} events into {target.Id}{(dryRun ? " (dry run)" : "")}");
```

Check the current SDK for the exact change feed mode names (`LatestVersion` was called `Incremental` in older versions).

> 🔗 **Deep dive:** Replay as "moving the bookmark" in a log is covered in [Messaging · Ch 5 · Kafka and Azure Event Hubs — Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark), and the incident where an unthrottled replay caused a second outage is in [Messaging · Ch 8 · Poison messages, DLQs and sagas — The replay that caused a second outage](#messaging-failures/h-the-replay-that-caused-a-second-outage).

**9. Erasure in an immutable log: crypto-shredding.** Some NexusCommerce buyers are sole traders: a one-person hardware shop's credit file is personal data. Events about them can't simply be deleted from the middle of a stream. The pattern is **crypto-shredding**:

1. Split each event's data into **business facts** (amounts, dates, hold IDs) and **personal fields** (a sole trader's name, phone number, guarantor).
2. Encrypt the personal fields with a **per-buyer data key**.
3. Store that data key **wrapped** (encrypted) by a key-encryption key in **Key Vault**, in a small `subject-keys` container.
4. To erase, **delete the buyer's data key**. The events stay, the ledger still balances, and the personal fields become unreadable everywhere, including in old backups of the ledger.

```csharp
// Credit/Privacy/PersonalDataProtector.cs
using System.Security.Cryptography;
using Azure.Security.KeyVault.Keys.Cryptography;

public sealed class PersonalDataProtector(SubjectKeyStore keys, CryptographyClient kek)
{
    public async Task<ProtectedValue> ProtectAsync(Guid buyerId, string plaintext, CancellationToken ct)
    {
        var dataKey = await keys.GetOrCreateAsync(buyerId, async () =>
        {
            var raw = RandomNumberGenerator.GetBytes(32);
            var wrapped = await kek.WrapKeyAsync(KeyWrapAlgorithm.RsaOaep256, raw, ct);   // Key Vault never sees the data
            return (raw, wrapped.EncryptedKey);
        }, ct);

        var nonce = RandomNumberGenerator.GetBytes(AesGcm.NonceByteSizes.MaxSize);
        var input = System.Text.Encoding.UTF8.GetBytes(plaintext);
        var cipher = new byte[input.Length];
        var tag = new byte[AesGcm.TagByteSizes.MaxSize];
        using var aes = new AesGcm(dataKey, tag.Length);
        aes.Encrypt(nonce, input, cipher, tag);
        return new ProtectedValue(nonce, cipher, tag);
    }

    // Erasure: after this, every ProtectedValue for the buyer is permanently unreadable.
    public Task ShredAsync(Guid buyerId, CancellationToken ct) => keys.DeleteAsync(buyerId, ct);
}
```

> **Watch out!** Whether crypto-shredding satisfies a particular erasure obligation is a **legal** question, not an engineering one; agree it with your data protection officer. Projections must also handle a missing key gracefully ("name erased") instead of crashing, and logs must never contain the decrypted values in the first place.

> 🔗 **Deep dive:** Orchestrating a privacy request across every service and read model is already covered in [Services · Ch 3 · Who owns the data? — Deleting a customer across services (privacy requests)](#services-data/h-deleting-a-customer-across-services-privacy-requests). Crypto-shredding is how the event-sourced service takes part in that flow.

**10. Alternatives to building your own event store.**

| Option | What it is | Choose it when | Watch out |
|---|---|---|---|
| **Cosmos DB, hand-built** (above) | Streams as partitions, change feed for projections | You're already on Cosmos DB and want Azure-managed scale | You own upcasting, snapshots and tooling |
| **Marten** on Azure Database for PostgreSQL | An open-source .NET library: event store, inline and async projections, snapshots | .NET team, PostgreSQL is acceptable, you want batteries included | You run PostgreSQL; check the current Marten docs for projection APIs |
| **EventStoreDB, now KurrentDB** | A database built for event sourcing: streams, subscriptions, projections | Event sourcing is central to a large part of the system | Rebranded as KurrentDB; check current licence and hosting options |
| **Azure SQL ledger or temporal tables** | Tamper-evident or system-versioned history of ordinary tables | You need an audit trail, not decisions from history | Not event sourcing; no replay into new models |

For comparison, the Marten version of an append is a few lines, because the library does the stream versioning for you:

```csharp
// Shape only: check the current Marten docs
await using var session = store.LightweightSession();
session.Events.Append($"credit-{buyerId}", expectedVersion + 1, new CreditHoldPlaced(buyerId, holdId, orderId, amount));
await session.SaveChangesAsync(ct);   // throws on a version conflict
```

> **Mini-challenge:** A buyer has 40,000 events in year 3 because a misbehaving integration placed and released a hold every few seconds. Loading the aggregate is slow even with snapshots every 100 events. What are two fixes, and which would you choose?

<details><summary>Answer</summary>

First, fix the integration: the events describe real behaviour, and that behaviour is the bug. Then two design options. (1) **Close the books**: periodically append a `PeriodClosed` event that carries the opening balance and active holds, and start a new stream (`credit-{buyerId}-2028`) from it, archiving the old stream. Loads stay fast forever. (2) **Snapshot more often** for hot streams. Snapshots fix load time but not stream size or replay time, so for a ledger, closing periods is the better long-term answer; it's also how accountants already work.

</details>

## Boundary note: event-carried state transfer vs event notification

"Event-driven" is one of the most overloaded words in software. Martin Fowler's 2017 article separated it into four different things. Two of them are this chapter's patterns (event sourcing and CQRS). The other two are about **what you put in the events you publish to other services**, and they're where event-sourced systems most often go wrong.

| Style | The event carries | The consumer | Use it for |
|---|---|---|---|
| **Event notification** | "This happened" plus an ID | Calls back for details if it needs them | Low-value signals; data that's large, sensitive or changes shape often |
| **Event-carried state transfer** | The data consumers need | Keeps its own copy; no callback | Facts many consumers need, even when the publisher is down |

> 🔗 **Deep dive:** Both styles, with a SwiftBite example of each, are already covered in [Services · Ch 6 · Messaging and events — Messaging patterns you'll use every week](#services-messaging/h-messaging-patterns-you-ll-use-every-week) and the follow-up on thin vs fat events in [Services · Senior Q32](#services-interview-senior/h-q32-how-do-you-version-events-without-breaking-consumers). How to design events that stay compatible is in [Services · Ch 6 · Messaging and events — Designing events that age well](#services-messaging/h-designing-events-that-age-well).

The boundary that matters for this chapter: **an event store's domain events are neither of these.** They're private, fine-grained and shaped by one aggregate's internals. NexusCommerce publishes **translated integration events** instead:

```mermaid
flowchart LR
  subgraph PRIV["Private to the Credit service"]
    direction TB
    D1["CreditHoldPlaced"]
    D2["CreditHoldReleased"]
    D3["CreditLimitChanged"]
  end
  TR["Integration publisher<br/>translates and filters"]
  subgraph PUB["Public contracts on Service Bus"]
    direction TB
    I1["BuyerCreditChanged<br/>state transfer: limit and available"]
    I2["CreditReviewRequested<br/>notification: buyer ID only"]
  end
  PRIV --> TR --> PUB
```

- `BuyerCreditChanged` is **event-carried state transfer**: Orders keeps a local copy of each buyer's available credit to show a warning in the cart, with no runtime call to Credit.
- `CreditReviewRequested` is **event notification**: the risk team's tool calls back to Credit's API for the details, because those details are sensitive and the tool is authorised to see them.
- Neither is a raw domain event. Credit can split `CreditHoldPlaced` into two events next year without breaking a single consumer.

> **Boundary check:** If another team's code deserialises your event store's documents, you no longer own your domain model. Translate at the edge, always.

## How these patterns combine

Here's how this chapter's patterns sit inside NexusCommerce in year 2, together with the earlier chapters:

```mermaid
flowchart TB
  subgraph WRITE["Write side"]
    direction LR
    ORDW["Orders<br/>Azure SQL Database, state storage"]
    CRW["Credit ledger<br/>Cosmos DB, event-sourced"]
  end
  SAGA["Checkout saga<br/>Azure Functions orchestrator"]
  SB["Service Bus<br/>order-events and credit-events"]
  subgraph READ["Read side"]
    direction LR
    SUPV["Supplier dashboard<br/>materialized view"]
    TRK["Order tracking<br/>buyer view"]
    AUDV["Credit audit<br/>finance view"]
  end
  SAGA -->|"commands"| ORDW
  SAGA -->|"commands, decides on the ledger"| CRW
  ORDW -->|"outbox"| SB
  CRW -->|"change feed"| SB
  CRW -->|"change feed"| AUDV
  SB --> SUPV
  SB --> TRK
```

| Combination | How they compose |
|---|---|
| **CQRS + materialized view** | The view *is* the read model of Level 3 CQRS; the two names describe the same thing from different angles |
| **Event sourcing + CQRS** | Event sourcing almost forces CQRS: the event store can't answer list queries, so projections must |
| **CQRS without event sourcing** | The common, sensible default: state storage on the write side, events from the outbox feeding views |
| **Saga + event sourcing** ([Chapter 3](#dp-saga)) | Saga steps that touch credit become commands on the `CreditAccount` stream; optimistic concurrency replaces the conditional `UPDATE` |
| **Saga + read models** | "Where is my order?" reads the tracking view, never the orchestrator's history |
| **Views + sharding and index tables** ([Chapter 5](#dp-sharding-index-static)) | Each view is partitioned by the reader's key; when two readers need different keys, you build two views or an index table |
| **Domain events + anti-corruption layer** ([Chapter 6](#dp-strangler-acl)) | The integration publisher is a small translation layer, the same idea as the ACL in front of LedgerPro, pointed outward |
| **Read models + caching** | A materialized view often removes the need for a cache; if you add one, the view is its source |

> **Aha!** The decision NexusCommerce wrote on the wall after this chapter: **CQRS is the default for read-heavy screens, a materialized view is the default implementation, and event sourcing is an exception that needs a named question only history can answer.**

## Production guardrails

- [ ] Every read model has a documented **source of truth** and a tested **rebuild path**.
- [ ] Read models are never used to make decisions that need exact current values (approvals, limits, stock commits).
- [ ] Every projection is **idempotent** (version or sequence guard) and **order-tolerant**.
- [ ] Projection **lag** is a metric with an alert per view; the change feed estimator or queue depth is on the dashboard.
- [ ] Screens that follow a write use **show-what-you-did** or a **version-aware read**, and the fallback rate is measured.
- [ ] No query runs inside an accidental `TransactionScope`; isolation levels on read paths are explicit.
- [ ] Rebuilds are **blue-green**: new container, catch up, switch readers through App Configuration, retire the old one.
- [ ] Replays are **rate-limited** and run against a new target, never in place on the live view.
- [ ] Event-sourced streams use **optimistic concurrency**; conflicts reload and re-decide, never overwrite.
- [ ] Stored events are **never edited**; old versions are upcast on read; type names are mapped explicitly.
- [ ] Snapshots are disposable caches with their own state version.
- [ ] Domain events stay private; other services consume **translated integration events**.
- [ ] Personal data in events is **encrypted per subject** so erasure is a key deletion, and the approach is agreed with legal.
- [ ] Long-lived streams have a plan: snapshots for speed, **closing periods** for size.
- [ ] The event store's indexing policy indexes only what queries use (sequence, type, time), not event payloads.

## War stories

> **Production war story: the dashboard that doubled Prerna's sales.** The first supplier projector **incremented** daily totals. In month 17, a deploy bug made the projector crash after updating Cosmos DB but before completing the Service Bus message; every redelivery added the same order again. Prerna emailed Lavanya, delighted and suspicious: "Did we really sell 1,240 tins of primer yesterday?" They hadn't; it was 620. The fix was the contribution-plus-recompute design in this chapter: upserts can't double-count, and a recomputed day heals itself.

> **Production war story: the six-hour rebuild.** The first full rebuild of the buyer order-tracking view replayed 140 million events through a single projector instance and took six hours, during which the old view had to stay live and the new one was useless. The second time, the team rebuilt into a new container with the work split by partition-key range across several instances, and kept live events flowing into both versions. It took 70 minutes. The lesson: **measure rebuild time before you need it**, and treat it like any other recovery-time objective.

> **Production war story: the event nobody could read.** During a tidy-up, someone renamed the C# record `CreditLimitChanged` to `CreditLimitAdjusted`. Serialisation used the CLR type name as the stored `type`. New events were written with the new name, and every **old** event suddenly failed to deserialise: the audit projection stopped, and the replay tool threw on the first event of every stream. Nothing was lost, because stored events are immutable, but it took a day to add an explicit type map that maps both names to one type. Since then, stored type names are a contract checked by a unit test that deserialises a sample of every historical event type.

## Interview corner

**What's the difference between CQRS and event sourcing?**
CQRS separates the model you write with from the model you read with; event sourcing stores changes as an immutable log and derives state from it. CQRS is often used without event sourcing; event sourcing almost always needs CQRS, because the log can't answer list queries. Foundations in the [junior and mid-level interview bank](#dp-interview-junior), and the classic version is [Services · Senior Q24](#services-interview-senior/h-q24-what-is-cqrs-and-when-is-it-worth-it).

**A user places an order and it's missing from their list. Why, and what do you do?**
Projection lag: the list is a read model updated asynchronously. Show the new order from the command's response, use a version-aware read for the next screen, and fall back to the write model for that one item if the view is behind. Note that Cosmos DB session consistency doesn't fix projection lag. The replication-lag version of this question is [System Design · Tier 2 Q20](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency).

**How do you change the shape of an event that's already stored a million times?**
Never edit stored events. For additive changes, write an upcaster that converts old versions on read; for changes in meaning, introduce a new event type. Map stored type names explicitly so code renames can't break replay. More follow-ups in the [senior interview bank](#dp-interview-senior).

**Someone proposes event-sourcing the whole platform. How do you respond?**
Ask which questions only history can answer, per domain. Event-source the aggregates where history is the business (a credit ledger), use state storage plus published events everywhere else, and use temporal or ledger tables where an audit trail is all that's needed. The architecture-review version is in the [principal interview bank](#dp-interview-principal).

**How do you delete personal data from an append-only event store?**
Crypto-shredding: encrypt personal fields with a per-subject key wrapped by Key Vault, and delete the key to erase. Keep business facts unencrypted so the ledger still balances, make projections tolerate missing keys, and agree the approach with legal.

## Key takeaways

- CQRS is a **spectrum**. Level 1 (separate query code, same database) solves most problems; move to a separate store only when reads really hurt writes or need a different shape.
- The 9 a.m. incident was **two** problems: an accidental Serializable transaction (a bug) and a database doing a warehouse's job (an architecture problem). Fix bugs first; then fix architecture.
- A **materialized view** is a cache with a rebuild plan. Shape it for the reader, partition it by the reader's key, make it idempotent, and rebuild it blue-green.
- Prefer **recompute from idempotent contributions** to blind increments; it can't double-count and it heals itself.
- **Read models are for looking, not deciding.** Approvals and limits read the write model.
- **Event sourcing** pays where history is the business: NexusCommerce's credit ledger, and nothing else.
- Running it well means **optimistic concurrency, snapshots as caches, upcasters, explicit type names, private domain events, translated integration events and crypto-shredding**.
- Measure **projection lag** and **rebuild time** like any other service-level objective.

## Sources

- Martin Fowler, "CQRS" (bliki): https://martinfowler.com/bliki/CQRS.html
- Martin Fowler, "Event Sourcing": https://martinfowler.com/eaaDev/EventSourcing.html
- Martin Fowler, "What do you mean by 'Event-Driven'?" (2017): https://martinfowler.com/articles/201701-event-driven.html
- Greg Young, "CQRS Documents" (2010), and his talks on CQRS and event sourcing.
- Bertrand Meyer, *Object-Oriented Software Construction*, on command–query separation.
- Microsoft Azure Architecture Center, Cloud Design Patterns: https://learn.microsoft.com/azure/architecture/patterns/
- Microsoft Azure Architecture Center, CQRS pattern: https://learn.microsoft.com/azure/architecture/patterns/cqrs
- Microsoft Azure Architecture Center, Event Sourcing pattern: https://learn.microsoft.com/azure/architecture/patterns/event-sourcing
- Microsoft Azure Architecture Center, Materialized View pattern: https://learn.microsoft.com/azure/architecture/patterns/materialized-view
- Microsoft Learn, Azure Cosmos DB change feed and change feed processor: https://learn.microsoft.com/azure/cosmos-db/change-feed
- Microsoft Learn, Azure Cosmos DB transactional batch: https://learn.microsoft.com/azure/cosmos-db/nosql/transactional-batch
- Microsoft Learn, Azure SQL Database read scale-out, temporal tables and ledger: https://learn.microsoft.com/azure/azure-sql/
- Chris Richardson, *Microservices Patterns* (Manning, 2018), chapters on CQRS and event sourcing; https://microservices.io/patterns/data/event-sourcing.html
- Vaughn Vernon, *Implementing Domain-Driven Design* (Addison-Wesley, 2013), on domain events and event-sourced aggregates.
- Marten documentation: https://martendb.io/
- KurrentDB (formerly EventStoreDB): https://www.kurrent.io/
