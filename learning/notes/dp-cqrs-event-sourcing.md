---
title: Chapter 4 · CQRS and event sourcing
track: Design Patterns
date: 2026-12-02
summary: Supplier dashboards block the checkout tables, an auditor asks for the history of every credit limit, and someone suggests event sourcing for everything. NexusCommerce learns when to split reads from writes, when a materialized view is enough, and why event sourcing belongs only in the credit ledger.
---

"Good morning! How did my paint sell yesterday?" At nine o'clock, hundreds of suppliers ask NexusCommerce this friendly little question, all in the same quarter of an hour. Far away, in a store, somebody presses "Place order" and waits.

After this chapter, you can decide how far to separate reading from writing. You also know when to prepare an answer in advance, and when to keep every single change.

## Learning objectives

After reading this page, you'll be able to:

- Choose the right level of CQRS for a problem
- Design a materialized view that you can rebuild
- Explain how event sourcing stores changes
- Decide where event sourcing is worth its cost
- Measure projection lag and rebuild time

## In short

**CQRS** uses one model for reads and another for writes. This can be as small as two sets of classes over one database, or as big as two separate stores. A **materialized view** is a read model that you calculate ahead of time, so a query becomes a simple lookup.

**Event sourcing** stores every change as an event that never changes. The current state is worked out from these events.

Event sourcing gives you a perfect audit trail. The costs are changing event formats over time, slow rebuilds and a hard learning curve.

This chapter is about where to draw the lines:

- CQRS without event sourcing is usually enough.
- At 9 a.m., a view works better than a join.
- Event sourcing is worth it only where history *is* the business.

> **Related tracks:** [Finance Domain: Ch 2 · Double-entry accounting and immutable ledger architecture](#fin-ledger); [Databases in Depth: Ch 8 · Advanced Cosmos DB modelling and consistency levels](#db-cosmos-modeling).

## Words you need

| Word | Simple meaning |
|---|---|
| CQRS | Separate models for changing data and reading data |
| Command | A request to change something |
| Query | A request to read something |
| Read model | A copy of data, shaped for reading |
| Projection | Building a read model from changes or events |
| Lag | How far a copy is behind the original |
| Materialized view | A query result that is calculated and saved ahead of time |
| Event | A fact about something that already happened |
| Stream | All events for one thing, in order |
| Snapshot | A saved copy of the state, to load faster |
| Idempotent | Safe to repeat, with the same result |
| Optimistic concurrency | Save only if nobody else changed it since you read it |
| Change feed | A Cosmos DB list of changes that you can read |
| Outbox | A table of messages saved with the data, sent later |

## The architectural crisis

Checkout is slow, and Kiran wants the cause. While you read, count the causes.

### 09:02, month 15: the supplier rush

Early in year 2, NexusCommerce has 412 active suppliers. Almost all of them do the same thing every weekday morning: open the supplier portal between 08:55 and 09:10 and look at yesterday's sales and today's open orders.

**Geeta**, who runs a small paint company, checks hers with her first coffee to decide what to mix that day.

The supplier dashboard lives in the Orders service and queries the same **Azure SQL Database** that checkout writes to. Its main query joins seven tables (`Orders`, `OrderLines`, `Products`, `Prices`, `Promotions`, `Buyers`, `Shipments`) and aggregates by day and product.

At 09:02 on a Tuesday, **Kiran**'s phone rings. Checkout latency (waiting time) has crossed its alert limit. The p99 for placing an order (99 of 100 are faster) is normally 280 ms. Now it is **14 seconds**. By 09:06, buyers in 30 of **Mary**'s stores see their carts time out.

**Rahul**, the data engineer, finds the cause in twenty minutes. It is a well-known one. In month 6, someone had put the dashboard query inside a `TransactionScope` "for consistency". A `TransactionScope` made with the default constructor uses the **Serializable** isolation level (the strictest one).

Azure SQL Database turns on *read committed snapshot* by default. With it, readers see a saved row version and take no shared locks. That is why normal reports had never blocked anyone. But Serializable ignores this setting. It takes **key-range locks** (locks on a whole range of rows).

The dashboard scanned 1.8 million order lines. The lock grew into a **shared lock on the whole table** `OrderLines`. Every checkout that tried to add a new line had to wait for 400 suppliers' reports to finish.

```mermaid
sequenceDiagram
  participant SUP as 412 supplier dashboards
  participant DB as Azure SQL, OrderLines
  participant CO as Checkout
  SUP->>DB: SELECT seven-table join, Serializable
  Note over DB: Key-range locks, then escalation to a table S lock
  CO->>DB: INSERT order line for Mary's store
  Note over CO: Blocked, waiting on the shared lock
  SUP->>DB: More dashboards arrive, 08:55 to 09:10
  DB-->>SUP: Results after 11 seconds
  DB-->>CO: Insert finally runs, 14 seconds late
```

Removing the `TransactionScope` stopped the blocking by lunchtime. But it did not fix the real problem. The next morning there were no locks. Still, the database CPU stayed at 90% from 08:55 to 09:15, and the dashboard took 11 seconds to load.

"For twenty minutes every morning, we ask the checkout database to be a data warehouse (a database for big reports)," Rahul said. "It is only good at one of those two jobs."

### 14:30, the same week: Seema's audit question

**Seema**, the CFO, forwarded an email from the external auditors. She added one line on top: "Can we answer this?"

> For every buyer, list each change to the credit limit in the last 18 months: previous value, new value, who approved it and why. And for order NX-38870: what was the buyer's available credit at 16:00 on the day it was approved?

The Credit service stored only the **current state**: `CreditAccounts(BuyerId, CreditLimit, Balance, Reserved, LastModifiedBy, LastModifiedUtc)`. A trigger added in month 7 copied old limits into an audit table. But it did not record *who approved* or *why*. It also knew nothing about holds and payments. Nobody could recover "available credit at 16:00 on a given day".

"We have the last page of every story," Seema said, "and none of the chapters. The auditor wants the chapters."

### Thursday: "let's event-source everything"

At Thursday's architecture meeting, **Rohan** raised his hand before the agenda was even on screen. The night before, he had watched a conference talk on event sourcing. He had connected it to both problems of the week.

"If every service stored events instead of rows, we would never lose history again. The audit question becomes a query. The dashboards become projections. We could start with everything: orders, credit, inventory, even the catalogue admin screens."

**Vikram** asked the CTO question. "How long?"

"A few months?"

**Divya** was kinder than Rohan feared. "I love that you are thinking about history. But think about the catalogue screens. Geeta edits the description of her 'Harbour Blue' outdoor paint. Nobody will ever ask what that description said last Tuesday. If we event-source it, we will maintain versions of `ProductDescriptionChanged` events for ever. All that protects a history nobody reads."

You agreed with both of them, and that was the useful answer. "Rohan's idea is right for **one** of our domains (business areas) and wrong for nine. Let's find which one."

Three problems, three different tools:

| Problem | The tool this chapter gives it |
|---|---|
| Dashboards and checkout fight for the same tables | **CQRS**, with a separate read store |
| A slow seven-table calculation runs 400 times a morning | A **materialized view**, calculated ahead per supplier per day |
| "Show me every change and the state at 16:00" for credit | **Event sourcing**, for the credit ledger only |

## Pattern: CQRS

You separate the code that changes data from the code that reads it. This has several levels. Start at the simplest one that solves your problem.

### The core mechanics

**CQRS** (Command Query Responsibility Segregation) means using **one model to change data** and **a different model to read it**. Greg Young named it around 2010. He built on an older rule by Bertrand Meyer, called *command–query separation*: a method should either change state or return data, never both. CQRS uses that rule for whole models.

> 🔗 **Deep dive:** For the basic idea, see [Services · Ch 3 · Who owns the data? — CQRS, explained simply](#services-data/h-cqrs-explained-simply). For a full Azure example, see [Services · Ch 3 · Who owns the data? — Code: CQRS on Azure, end to end](#services-data/h-code-cqrs-on-azure-end-to-end). It has an Azure SQL write side, outbox, Service Bus projection and Cosmos DB read side. This section is about the **levels** of CQRS and its limits. It also covers the consistency methods that the basic version skips.

**An everyday example: the airport.**

- The **check-in desk** is the write model. It is slow, careful and full of rules (passport, baggage limit, seat rules).
- The **departures board** is the read model. It is shaped for thousands of quick looks a minute. Flight, gate, time and status are together in one row. It is **a few seconds behind** the truth.

The most important thing to know about CQRS: it has **many levels**. It is not just on or off. Most teams that "do CQRS" need only the first two levels:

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
| **0 · CRUD** | Nothing: one class reads and writes | Immediate | Catalogue admin screens |
| **1 · Separate read models, same database** | Commands go through aggregates (objects that guard the rules). Queries are hand-written SQL or projections into DTOs (simple data objects) | Immediate | "My orders" list for buyers |
| **2 · Read replica** | Queries run on a readable copy of the database | Seconds of replication lag | Supplier exports, per-service reports |
| **3 · Separate read store** | Events update a store shaped for the query | Seconds of projection lag | Supplier dashboard in Cosmos DB |
| **4 · Event sourcing** | The write model *is* a list of events | Projection lag on everything except the aggregate | Credit ledger |

Rohan went straight to the bottom of the table. "So we don't have CQRS yet. We have only one database."

"We've had it since the first year," Amit said. "The 'My orders' list is plain SQL. It never loads the rules of an order. That's Level 1."

"That's all? I thought it needs two databases and a message bus."

"That's Level 3. We go there when something hurts."

**The steps in plain English:**

1. **Split the code first.** Commands (`PlaceOrder`, `ChangeCreditLimit`) go through the domain model and its rules. Queries (`GetSupplierDashboard`) skip it and read data shaped for the screen.
2. **Commands return very little**: an ID, a version, and success or the reason for refusal. Never a large view. For example, `PlaceOrder` answers "NX-38870, version 1", and not the whole order page.
3. **Move reads away from the write path only when it hurts**: first to a replica, then to a separate store.
4. **If reads use a separate store, feed it with events** from the write side. Deliver them reliably (outbox or change feed).
5. **Make every projection safe to repeat and aware of versions**, because events repeat and arrive late.
6. **Design the screen for the lag**: show what the user just did, even if the read model is still behind.

> **Aha!** Most of the value of CQRS is in Level 1, and it costs almost nothing. To show a list screen, do not load an aggregate (with its extra collections and rules). This alone removes half the speed problems that teams blame on their ORM (the library that maps database rows to objects).

### Pattern boundaries

**When to use it:**

| Trigger | Why CQRS fits |
|---|---|
| **Reads and writes differ hugely in volume** | NexusCommerce's supplier dashboards get about 400 reads for every order placed in the 9 a.m. window |
| **Reads and writes have different shapes** | Writes protect the rules of one order. Reads add up thousands of orders by supplier and day |
| **Reads and writes fight for locks or CPU** | The 9 a.m. incident |
| **Reads need data from several services** | A read model can combine events from Orders, Inventory and Fulfilment, with no live calls |
| **Different needs for scale or uptime** | The dashboard can be a little old. Checkout cannot be down |

**When NOT to use it:**

- **CRUD screens** (create, read, update, delete). A form that edits a record and shows it again has only one model. Splitting it doubles the code and adds lag for no benefit.
- **When the reader needs the exact current value to decide something.** Approving a credit hold must read the **write model**. Never use a dashboard that may be four seconds behind. Read models are for *looking*, not for *deciding*.
- **"CQRS everywhere"** as a design style. [Chapter 13](#dp-selection-matrix) lists it as an anti-pattern (a common bad habit). Every service gets its own read store, projector and lag alerts, and most serve only one screen.
- **Before you try Level 1.** If separate query classes on the same database solve the problem, stop there.

**Hard boundaries and trade-offs:**

| Cost | What it means |
|---|---|
| **Eventual consistency** (Level 2+) | A buyer places an order, and the list does not show it for a second or two |
| **Two models to change** | A new field means changing the command side, the event, the projection and the read format |
| **Running the projections** | Watching lag, events that always fail, rebuilds, safe repeats |
| **Copied data** | The same fact is stored twice or more. This costs storage and RU/s (Cosmos DB request units per second) |
| **Debugging** | "The dashboard is wrong" may be a write bug, a projection bug or only lag |

- The **lag is not a bug**. But you must decide how much lag each screen can accept, and alert when it goes over. For example, Geeta can plan her paint with numbers from a minute ago. A store that has just ordered wants to see its order now.
- CQRS changes **where** data is consistent. Inside the write model it is strong (always correct at once). Between write and read models it is eventual (correct after a short delay). For example, an order from Mary's store is saved and certain at once. Its line on Geeta's dashboard follows a few seconds later.

> **Boundary check:** CQRS stops being worth it when the read model looks exactly like the write model. Then it is just a late copy.

### Monolith vs distributed

| Aspect | CQRS inside one process | CQRS across services and stores |
|---|---|---|
| **Read model** | Query classes, SQL views or EF projections over the same tables | Documents in Cosmos DB, an index in Azure AI Search, a warehouse |
| **How it stays up to date** | It does not need to: it reads the live tables | Events through the outbox or the change feed |
| **Lag** | None | Milliseconds to seconds. Minutes during incidents |
| **Ways it fails** | Slow queries | Projector falls behind, events that always fail, missed events |
| **When it is enough** | Most of the time | When the read load or shape cannot live together with the writes |

NexusCommerce's modular monolith (one app with strict internal modules) from [Chapter 2](#dp-modular-monolith-ddd) already had Level 1. Commands went through aggregates, and queries through separate read classes. That's why moving one dashboard to Level 3 had a surprising price.

"Two weeks," Amit said.

"Not two quarters?" Vikram asked. "It's a new store, new events and a new alert."

"The dashboard's queries already stand alone. We only change what is behind them."

### Azure and C# implementation

NexusCommerce fixed the 9 a.m. problem in three steps, cheapest first.

**The steps in plain English:**

1. **Stop the damage:** remove the Serializable transaction that was added by mistake.
2. **Level 1 + 2:** move every supplier query into a read-only query class. It connects with `ApplicationIntent=ReadOnly`, so Azure SQL sends it to a readable secondary replica (a copy).
3. **Level 3:** for the dashboard itself, build a materialized view in Cosmos DB (the next pattern).
4. **Handle read-your-writes** (users see their own changes) on the one screen where it matters: a buyer's order list right after checkout.

**Step 1: the one-line cause.**

```csharp
// Orders/Queries/SupplierDashboardQuery.cs, month 6 (the 9 a.m. bug)
using var scope = new TransactionScope(TransactionScopeAsyncFlowOption.Enabled);   // Serializable by default
var rows = await db.OrderLines /* seven-table join */ .ToListAsync(ct);
scope.Complete();
```

A query that only reads needs no transaction scope at all. If you ever need one, set `new TransactionOptions { IsolationLevel = IsolationLevel.ReadCommitted }` yourself.

**Step 2: a read-only query model on a replica.** The query side gets its own `DbContext`, with no tracking and a read-only connection string. The Business Critical, Premium and Hyperscale tiers of Azure SQL Database offer readable replicas.

Check the current docs for your tier and for how to set up read scale-out (sending reads to replicas).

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

> **Watch out!** A replica has the same schema and the same seven-table join. It takes load off the main database, but the query is not faster. It is the right fix for rare exports. It is the wrong fix for a dashboard that 400 people open in the same quarter of an hour.

**Step 3** is the materialized view in the next section.

**Step 4: read-your-writes after checkout.** Mary's buyers place an order and go to "My orders". The read model may be 800 ms behind. Then the new order is missing, and they place it again. These are the options, in the order NexusCommerce tries them:

| Technique | How it works | Use it when |
|---|---|---|
| **Show what you just did** | The command reply has enough data to draw the new row. The screen adds it at once | Almost always. It is free |
| **Version-aware read** | The command returns the new version. The query waits a short time until the view reaches it | The next screen must come from the read model |
| **Use the write model as backup** | If the view is still behind after a short wait, read this one item from the write side | Rare misses on an important screen |
| **Sticky routing** | For a few seconds after a write, that user's reads go to the main database | Level 2 (replicas), where the lag is replication lag |

> **Aha!** Cosmos DB **session consistency** promises read-your-writes for writes made *to Cosmos DB* in the same session. It does nothing for **projection lag**. There, the write went to Azure SQL, and the projector has not copied it yet. These are two different delays, and they need different fixes.

> 🔗 **Deep dive:** For session tokens and read-your-writes routing for replication lag, see [System Design · Ch 7 · CAP, PACELC and consistency models — Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers). Also see [System Design · Ch 4 · Replication, partitioning and sharding — C#: read-your-writes routing](#sd-replication-sharding/h-c-read-your-writes-routing).

Here is the version-aware read, step by step in time:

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

> **Watch out!** Never let the backup path become the normal path. Count how often it runs. If it runs for more than a small share of reads, your projector is too slow. Then your read load has moved back to the write database without you noticing.

## Pattern: Materialized View

A **materialized view** is a copy of data, prepared in the shape the reader needs. It makes reads fast, because the hard work happens before anyone asks.

> [!IMPORTANT]
> Use read models for looking, not for deciding. Approvals and limits must read the write model.

### The core mechanics

A **materialized view** is a read model you **calculate ahead of time**, so that a costly query becomes a cheap lookup. Microsoft's Cloud Design Patterns list uses this name. The view holds no original data. You can throw all of it away and **rebuild it from the source of truth** (the original data).

**An everyday example: a football league table.** Nobody works out the table from every match result each time a fan looks at it. After each match, someone updates it: three points here, goal difference there.

If there is an error, you can work out the whole table again from the season's results. The table is fast, shaped for readers, a little behind during a match, and easy to replace.

**The steps in plain English:**

1. **Start from the query**, not the data: "for supplier S, sales per day for the last 30 days, with the top products."
2. **Design one document (or row) per answer.** Choose its key and partition by what the query filters on: supplier and day.
3. **Listen to the changes** that affect the answer: orders confirmed, lines cancelled, returns.
4. **Update the view so that repeats are safe**, so a repeated event changes nothing. Also handle events out of order, so a late event cannot replace a newer one.
5. **Track the projector's position** (a checkpoint) and **its lag**.
6. **Keep a way to rebuild.** Have a source of truth to calculate from. Have a way to build a new view next to the old one before you move readers.

Here is the supplier dashboard on Azure, end to end:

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

A view has its own life cycle. If you think of it this way, rebuilds become boring instead of frightening:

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

> 🔗 **Deep dive:** Some reports must not hurt the live database. [Services · Ch 3 · Who owns the data? — Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout) compares the general options. These are readable replicas, Hyperscale named replicas and Fabric mirroring. Use a materialized view when the query is **known before and runs all the time**. Use analytics tools when it is not.

### Pattern boundaries

**When to use it:**

| Trigger | Why a view fits |
|---|---|
| The **same costly query** runs many times with different inputs | Calculate once per change instead of once per read |
| The query **joins or adds up** many rows or several services | The view stores the finished answer |
| Readers need **fast, steady response times** | Reading one small document by its key is about as cheap as Cosmos DB gets |
| The source store is **wrong for the query** | It is split by buyer, but suppliers ask by supplier ([Chapter 5](#dp-sharding-index-static) covers the index-table version) |

**When NOT to use it:**

- **One-off questions.** "Which suppliers' sales fell after the price change?" is analytics. Use a warehouse or a mirrored copy for it, not a hand-built view.
- **Decisions that need exact current values.** Available credit for approving an order comes from the credit ledger, not a view.
- **Data that changes faster than you can copy it** and is rarely read. A view that nobody reads only adds extra writes.
- **Small data.** If the join on the source takes 20 ms, a view adds a projector, a store and lag, and saves nothing.

**Hard boundaries and trade-offs:**

| Cost | What it means |
|---|---|
| **Lag** | The view is always a little behind. Alert when "a little" becomes "a lot" |
| **Rebuild time** | A rebuild replays history. NexusCommerce's order-tracking view took six hours the first time |
| **Extra writes** | One order line may update the supplier view, the buyer view and the product view |
| **Cost of storage and speed** | Every view adds RU/s and gigabytes |
| **Format changes need a rebuild** | Adding "returns per day" to old days means calculating them again |
| **Correct counting** | Adding to counters is fast but easy to break. A repeated event can count twice |

- A view must have a **source to rebuild from**. Service Bus does not keep delivered messages. So a view fed only by Service Bus needs one of these to rebuild. It can be the write database (query the old data). Or it can be a saved event log (Event Hubs capture, or an event store).
- The more views read one event stream, the more carefully you must manage the **event format**. For example, somebody renames the field `quantity`. The supplier view, the buyer view and the product view all stop on the same morning.

> **Boundary check:** A materialized view is a cache with a rebuild plan. If you cannot rebuild it, it is not a view. It is a second source of truth that slowly goes wrong.

### Monolith vs distributed

| Aspect | Inside one database | Across services and stores |
|---|---|---|
| **How** | An indexed view, or a summary table updated in the same transaction | A projector that reads events into another store |
| **Consistency** | Immediate: the view changes with the data | Eventual: seconds behind |
| **Write cost** | Paid inside the write transaction (it slows checkout) | Paid later, by a separate process |
| **Rebuild** | Delete and create the view or summary again | Build a new version next to the old one, then switch |
| **Typical NexusCommerce use** | A small "orders per status" summary in the Orders module | The supplier dashboard in Cosmos DB |

The first way looks tempting, and Rohan said so. "An indexed view has no lag and no new store. The database keeps it fresh for us. Why don't we take that?"

"Because of who pays," Kiran said. "Today checkout is slow for twenty minutes. With your view, every order pays a little, all day long."

> **Watch out!** SQL Server updates its indexed views **inside** every write to their base tables. Views inside the database are great for tables with few writes, and a trap for busy ones.

### Azure and C# implementation

**The design.** One Cosmos DB container, `supplier-daily`, holds two kinds of document. It is partitioned by `/supplierId`, so every dashboard read touches only one partition:

- a **contribution** document per supplier, per order: what this order added to this supplier's sales (`S-1042:order:NX-40217`);
- a **day total** document per supplier, per day: the totals the dashboard shows (`S-1042:day:2026-03-14`).

> **Why a view in Cosmos DB, and not only a read replica?** The replica already protects checkout, and it's much less work. But a replica is a full copy with the same tables. So it still joins seven tables for each of 400 suppliers, every morning. The view stores the finished day totals, and one key finds them. **I'd change when** the join is quick enough on the replica. Then stop at Level 2. [Duel in detail](#why-sql/h-read-replica-or-sharding)

NexusCommerce learned the hard way (see the war stories) that **adding to** totals breaks easily: a repeated event is counted twice. So the projector **saves the contribution, then calculates the day again** from that day's contributions.

This is called upsert (insert, or update if it exists). Upserts are safe to repeat. Calculating again repairs mistakes by itself. A cancelled line just rewrites its contribution.

**The steps in plain English:**

1. Receive `OrderConfirmed`, `OrderLineCancelled` or `OrderLineReturned` from Service Bus, with the order's **version**.
2. For each supplier in the order, read that supplier's contribution document for the order.
3. If the stored contribution has a version **the same as or newer than** the event, skip it: it is a repeat or a late event.
4. If not, write the new contribution with an **ETag check** (save only if nobody else changed it). So two projector copies cannot overwrite each other.
5. Calculate that supplier's day total again with one query on one partition, and save it.
6. Record the projection lag (now minus the event's time) as a metric (a measured number).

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

> **Aha!** Nothing here depends on the **order** of events between different orders. Each contribution is protected by its own order's version. The day total is calculated from whatever contributions exist. This is the same idea as the order-independent updates in [Chapter 3](#dp-saga). Design the update so arrival order does not matter, and you no longer need ordered delivery.

> **Watch out!** Calculating a day again costs one small query per event. For a supplier with a few hundred orders a day, that is cheap. For hundreds of thousands, use hourly totals, or group the work every few seconds. To scale this pattern, change the **size of each total**. Do not go back to blind adding.

Now the dashboard is just a few reads by key in one partition:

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

`ReadManyItemsAsync` gets the 30 day totals in one call. Days with no sales are simply not returned.

**Rebuilding the view, blue-green** (build the new one next to the old, then switch). Sometimes the view's shape changes. In month 18, Divya wanted "returns per day" added. NexusCommerce then builds a new container next to the old one:

1. Create `supplier-daily-v2`.
2. **Fill** contributions from the source of truth: a batch job reads confirmed orders from the Azure SQL **replica** page by page. It writes contributions to v2 and remembers the highest order version it copied.
3. Connect a **second subscription** (`supplier-view-v2`) of the projector to v2, so live events go into both versions. The version check makes the overlap between old and live data harmless.
4. When v2's lag is under the limit and sample checks match v1, change `Views:SupplierDailyContainer` in **App Configuration**. Readers switch on their next refresh.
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

The autoscale limit above is only an example. Set it from measured RU/s, and check the current Bicep API versions.

> **Try this yourself:** Add a `ttl` (time to live, after which data is deleted) of 400 days to contribution documents, and keep day totals for ever. What does that do to your ability to rebuild old days? Where would you need to read from instead?

## Pattern: Event Sourcing

Here you keep the whole story, and not only its last page. It is worth it where history is important to the business.

**Think of it like this:** a bank statement lists every payment in and out. The balance comes from that list.

### The core mechanics

**Event sourcing** stores **every change to a thing as an event that never changes**, in order. This list is the source of truth. The current state is not stored. It is **worked out** by replaying the events. Martin Fowler's short article on it is still the clearest short definition.

> 🔗 **Deep dive:** For the basic idea (bank statement and balance) and the "when is it worth it" table, see [Services · Ch 3 · Who owns the data? — Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending). This section shows the parts you need to run it. These are streams, concurrency, snapshots, versions, projections, erasing and rebuilds.

**An everyday example: a chess score sheet.** Players write down every move: e4, e5, Nf3. The board in front of them is just the result of playing those moves. From the sheet you can rebuild the board at move 23, study why a game was lost, or make new statistics nobody thought of during the game.

You cannot do any of that from a photo of the final board.

"Then our log files are already event sourcing," Rohan said. "They have a line for everything."

"Imagine that we lose the log files tonight," Amit said. "Does every buyer still have a credit limit tomorrow?"

"Of course. It's in the table."

"So they're only logs. In event sourcing there is no such table behind the events. Lose the events, and the limit is gone too."

**The words, in plain English:**

| Term | Meaning | NexusCommerce credit ledger |
|---|---|---|
| **Event** | A fact in the past tense. It never changes once written | `CreditLimitChanged`, `CreditHoldPlaced` |
| **Stream** | The events for one thing, in order | `credit-{buyerId}`: one per buyer |
| **Event store** | The database of streams. You can only add to it | A Cosmos DB container, partitioned by stream |
| **Aggregate** | The object that makes decisions by replaying its stream | `CreditAccount` |
| **Apply (fold)** | Updating the state in memory from one event. No rules, ever | `Limit = e.NewLimit` |
| **Projection** | A read model built by processing events | Credit summary, limit audit for Seema |
| **Snapshot** | A saved copy of the state at one version, to load faster | Every 100 events |
| **Upcaster** | Code that turns an old event version into the current shape when reading | `CreditLimitChanged` v1 to v2 |
| **Checkpoint** | How far a projection has read | Change feed lease (a saved position) |

**The steps in plain English** to handle one command:

1. **Load** the newest snapshot of the stream, if there is one. Then load the events after it.
2. **Rebuild** the aggregate by applying each event in order. Note the version you loaded.
3. **Decide**: run the business rules against that state. If the command is refused, stop. Nothing is written.
4. **Make** new events that say what happened. Do not change state directly.
5. **Add** the events **only if the stream is still at the version you loaded** (optimistic concurrency). If someone else added first, load again and decide again.
6. **Project**: projections read the new events later and update read models. Integration events (messages for other services) go out.
7. **Snapshot** from time to time, to keep loading fast.

The most important step is step 5. Here two credit controllers change the limit of Mary's chain at the same moment:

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

> **Aha!** Optimistic concurrency on a stream gives you something many CRUD systems lack without knowing it. **No update is ever lost**, and you know exactly who changed what, and in which order. For a credit ledger, that is the whole point.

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

NexusCommerce scored every domain with two questions: **how much is the history worth to the business**, and **how complex is the behaviour**. Only one domain landed where event sourcing is worth it:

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
| **Audit is a business requirement**, not just nice to have | The auditor's question becomes "read the stream" |
| **Questions about the past**: "what was true at 16:00 on that day?" | Replay up to that moment |
| The domain **already talks in events**: ledgers, holds, payments, approvals | You write down what accountants already think |
| You expect to **build new read models from old history** | Projections can be added years later and replayed |
| **Concurrency must be exact** on a small, busy item | Stream versions stop lost updates by design |

**When NOT to use it:**

- **CRUD domains.** Catalogue admin is a form. With event sourcing you get `ProductDescriptionChanged` events that only say "the row changed". You pay all the costs and get none of the value. People call this *CRUD sourcing*. It is the most common way event sourcing projects fail.
- **"Everything, everywhere."** You choose event sourcing for each aggregate, not for the whole platform. An event-sourced Credit service next to Orders that stores only current state is normal and healthy.
- **When you only need an audit trail.** If the question is "who changed what, when", Azure SQL Database may answer it with no new design. It has **temporal tables** (the database keeps old versions) and **ledger tables** (history that shows any tampering). For example, "who changed this store's delivery address?" needs no event store. Event sourcing is for when you make **decisions** from history, not only keep it.
- **A team doing it for the first time with an important deadline.** The learning curve is real. Start with a small aggregate that you understand well.
- **Data that you must truly delete.** Erasing from a log that never changes needs crypto-shredding (below). You must design that early, not at the end.

**Hard boundaries and trade-offs:**

| Cost | What it means |
|---|---|
| **Changing formats for ever** | Events written in year 2 must still be readable in year 7. Every change needs an upcaster or a new event type |
| **Rebuild time** | Replaying 140 million events takes hours. Plan for it, measure it, and run it in parallel by partition |
| **Everything else is eventually consistent** | Only the aggregate's own stream is strongly consistent. Every list and search is a projection |
| **Querying** | "All buyers over 80% of their limit" is not a query on the event store. It is a projection you build |
| **Long streams** | An item with tens of thousands of events a year needs snapshots, or a different design |
| **Erasing** | You cannot simply delete a fact from the middle of a stream |
| **Tools and skills** | Debugging means reading streams. New people take longer to learn |

> **Watch out!** Do not mix up **domain events** inside the event store with **integration events** sent to other services. Domain events are private, very detailed and shaped by your aggregate. Integration events are public contracts. If you send raw event-store events to other teams, their code depends on your internal model. See the boundary note after this pattern.

Divya wasn't happy with one dot in the picture. "Contract pricing has the most complicated rules we own. Why does it get no event sourcing?"

"Which question can only its history answer?" you asked.

"What did Mary's contract say in March?"

"A temporal table answers that. For credit, we don't only look at the old events. We decide from them, at every order."

> **Boundary check:** If nobody can name a question that only the history can answer, you do not need event sourcing. You need an `UpdatedAt` column.

### Monolith vs distributed

| Aspect | Inside one process | Across services |
|---|---|---|
| **Event store** | A table in the same PostgreSQL or SQL database, often through a library such as Marten | A separate store: Cosmos DB, KurrentDB, or one database per service |
| **Projections** | Can run **inline**, in the same transaction as the new events, so reads are consistent at once | Run **later**, from the change feed or a subscription |
| **Publishing** | Handlers inside the same app | Integration events through Service Bus, translated from domain events |
| **Rebuilds** | Replay inside the app at start-up or when asked | A separate job with a speed limit, writing to a new read store |
| **Strength** | Simple, strongly consistent read models for small systems | Reads scale on their own. Many readers |

> **Aha!** Inline projections are a very useful and often forgotten method when everything runs in one app. If you write the projection in the same transaction as the events, you get the history of event sourcing **without** eventual consistency for that read model. Marten on PostgreSQL supports this directly. With Cosmos DB, the closest way is to write a summary document in the same transactional batch as the events, in the same partition.

### Azure and C# implementation

NexusCommerce used event sourcing for exactly one thing: the **credit ledger**. In [Chapter 3](#dp-saga), credit holds were protected by SQL updates that work in any order. In year 2, the Credit service moved to an event-sourced `CreditAccount`. The stream's optimistic concurrency took over that job.

**The steps in plain English for the whole service:**

1. **Store events in Cosmos DB**: one container, partition key `/streamId`, one stream per buyer (`credit-{buyerId}`). Each event's `id` is its number in order. So two writers cannot both write event 813, because Cosmos DB requires unique `id`s inside one logical partition.
2. **Add all at once** with a **transactional batch** (all events of one command, or none).
3. **Rebuild** the aggregate from the newest snapshot plus the events after it.
4. **Snapshot** every 100 events into a separate container, so the ledger's change feed holds only events.
5. **Upcast** old event versions when reading. Never rewrite stored events.
6. **Project** from the ledger's **change feed** with Azure Functions: one function per read model, each with its own lease prefix (its own saved position).
7. **Publish** public integration events to Service Bus from a projection. So the change feed also works as the outbox.
8. **Answer questions about the past** by replaying a stream up to a moment.
9. **Rebuild** projections by starting a new projector version from the start of the change feed.
10. **Protect personal data** with one key per buyer, so erasing means deleting a key.

Here is the event store and what reads from it:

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

And this is the shape of what is stored:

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

**1. The documents and the client.** The Cosmos DB client uses System.Text.Json with camel-case names, so `id` and `streamId` come out as Cosmos DB expects. (Newer SDK versions have a setting for this. Check the current SDK docs.)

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

**2. The event store: read and add.**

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

A transactional batch is all-or-nothing inside one logical partition. It has limits on size and on the number of operations (check the current figures). One command makes one to three events, far below them.

A logical partition also has a storage limit (check the current figure on Microsoft Learn). A buyer's credit stream stays very small compared with it, even if snapshots are never deleted.

> 🔗 **Deep dive:** The other common way is optimistic concurrency with Cosmos DB ETags (a stream-head document updated with `IfMatchEtag`). It is in [System Design · Ch 9 · IDs, locks, consensus and clocks — Optimistic concurrency with Cosmos DB ETags](#sd-coordination/h-optimistic-concurrency-with-cosmos-db-etags). The unique-`id` method above needs no head document, so each command saves one write.

**3. The aggregate.** Decisions check rules and create events. `Apply` only records facts. It never checks a rule, because the fact has already happened.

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

**4. The command handler: load, decide, add, try again on conflict, snapshot.**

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

The saga's `ReserveCredit` step from [Chapter 3](#dp-saga) now ends here: `handler.HandleAsync(buyerId, a => a.PlaceHold(holdId, orderId, amount), meta, ct)`. (A saga is a chain of steps across services, with undo steps.)

> **Aha!** Snapshots are a **cache**, not a source of truth. `TryGetAsync` returns null if the snapshot's `StateVersion` does not match the current shape in the code. Then the handler just replays from the start. So a snapshot can be written with a simple upsert, outside the event write, and a failed snapshot write does no harm.

**5. Upcasting: old events, current code.** In month 20, finance asked for a `ReasonCode` on every limit change. Also, `ChangedBy` was renamed to `ApprovedBy`. Old events stay exactly as written. An upcaster converts them when they are read:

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

Three rules keep format changes manageable:

1. **Never edit a stored event.** The one exception is crypto-shredding (below). It changes no event, and only makes a key disappear.
2. **If you only add something, use an upcaster. If the meaning changes, make a new event type.** If "limit changed" starts to mean something different, call it `CreditLimitReset`, not `CreditLimitChanged` v4.
3. **The type name is a contract.** Map stored type names to CLR (.NET) types yourself (`EventTypeMap`), so renaming a C# class cannot break replay.

> 🔗 **Deep dive:** For general ways to version messages (new fields, new types, version headers), see [Messaging · Ch 10 · Schemas, testing and migration — Versioning strategies](#messaging-schemas/h-versioning-strategies). Event-store events are the hardest case, because they are never removed.

**6. Projections from the change feed.** Each read model gets its own function and its own lease prefix. So a broken audit projection cannot stop the summary. Events are only added, never changed. This fits the change feed's default "latest version" mode perfectly, because there are no in-between versions to miss.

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

Seema's audit projection is a second function (lease prefix `audit-v1-`). It writes one row per `CreditLimitChanged` into an Azure SQL table that finance already reads from Power BI. A third function (lease prefix `publish-v1-`) turns chosen domain events into **integration events** and sends them to the `credit-events` topic. So the change feed is the outbox.

> 🔗 **Deep dive:** To use the Cosmos DB change feed to send the outbox, see [Messaging · Ch 3 · The dual-write trap and the outbox — 6. Variant A: Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay). To learn why an event store needs no separate outbox, see [Messaging · Ch 3 · The dual-write trap and the outbox — When you do not need an outbox](#messaging-outbox/h-when-you-do-not-need-an-outbox).

> **Watch out!** Watch the projection lag of each projector. The Cosmos DB SDK has a **change feed estimator** that tells you how many changes a processor has not read yet. Alert on it, and on the age of the newest event each view has applied.

**7. The auditor's question, answered.** "What was the buyer's available credit at 16:00 on the day NX-38870 was approved?" is a replay that stops at that moment:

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

The list of limit changes for 18 months, with who approved and why, is a `SELECT` on the audit projection. Once the history existed, Rahul built both answers in an afternoon. For the time before the move, the team imported the old audit table as `CreditLimitChanged` v1 events with `reasonCode = "PRE-V2-UNRECORDED"`.

This is honest about the missing data. It does not invent reasons.

**8. Rebuilds and the replay tool.** A **full rebuild** of a view is just a new projector version. Deploy `CreditSummaryProjector` with lease prefix `summary-v2-`, writing to `credit-summary-v2`, with `StartFromBeginning = true`.

It replays the whole ledger, catches up, and keeps running live. When its lag is low, change the container name in App Configuration and remove v1, the same as with the supplier view.

Some work is smaller: rebuild one buyer after a bug, or compare a new projection with the old one without writing anything. For this, NexusCommerce runs a small **replay tool** as a Container Apps job.

It reads the change feed from the start using the pull model (the tool asks for changes). It has a **speed limit**, because a replay is a traffic spike that you create yourself:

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

Check the current SDK for the exact change feed mode names (older versions called `LatestVersion` `Incremental`).

> 🔗 **Deep dive:** For replay as "moving the bookmark" in a log, see [Messaging · Ch 5 · Kafka and Azure Event Hubs — Replay — moving the bookmark](#messaging-kafka/h-replay-moving-the-bookmark). One replay had no speed limit and caused a second outage. See [Messaging · Ch 8 · Poison messages, DLQs and sagas — The replay that caused a second outage](#messaging-failures/h-the-replay-that-caused-a-second-outage).

**9. Erasing from a log that never changes: crypto-shredding.** Some NexusCommerce buyers are sole traders (one-person businesses). The credit file of a one-person hardware shop is personal data. You cannot simply delete their events from the middle of a stream. The pattern is **crypto-shredding** (destroy the key, so the data cannot be read):

1. Split each event's data into **business facts** (amounts, dates, hold IDs) and **personal fields** (a sole trader's name, phone number, guarantor).
2. Encrypt the personal fields with a **data key for each buyer**.
3. Store that data key **wrapped** (encrypted) by another key in **Key Vault**, in a small `subject-keys` container.
4. To erase, **delete the buyer's data key**. The events stay and the ledger still adds up. The personal fields cannot be read anywhere, even in old backups of the ledger.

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

> **Watch out!** Whether crypto-shredding meets a given erasure duty is a **legal** question, not an engineering one. Agree it with your data protection officer. Projections must also handle a missing key well ("name erased") and not crash. Logs must never contain the decrypted values at all.

> 🔗 **Deep dive:** Running a privacy request across every service and read model is in [Services · Ch 3 · Who owns the data? — Deleting a customer across services (privacy requests)](#services-data/h-deleting-a-customer-across-services-privacy-requests). With crypto-shredding, the event-sourced service takes part in that process.

**10. Other choices instead of building your own event store.**

| Option | What it is | Choose it when | Watch out |
|---|---|---|---|
| **Cosmos DB, hand-built** (above) | Streams as partitions, change feed for projections | You already use Cosmos DB and want Azure-managed scale | You own upcasting, snapshots and tools |
| **Marten** on Azure Database for PostgreSQL | An open-source .NET library: event store, inline and later projections, snapshots | .NET team, PostgreSQL is fine, you want everything included | You run PostgreSQL. Check the current Marten docs for projection APIs |
| **EventStoreDB, now KurrentDB** | A database built for event sourcing: streams, subscriptions, projections | Event sourcing is central to a large part of the system | Renamed to KurrentDB. Check current licence and hosting options |
| **Azure SQL ledger or temporal tables** | History of normal tables that shows tampering or keeps versions | You need an audit trail, not decisions from history | Not event sourcing. No replay into new models |

For comparison, adding events with Marten takes a few lines, because the library handles stream versions for you:

```csharp
// Shape only: check the current Marten docs
await using var session = store.LightweightSession();
session.Events.Append($"credit-{buyerId}", expectedVersion + 1, new CreditHoldPlaced(buyerId, holdId, orderId, amount));
await session.SaveChangesAsync(ct);   // throws on a version conflict
```

> **Mini-challenge:** A buyer has 40,000 events in year 3, because a faulty integration placed and released a hold every few seconds. Loading the aggregate is slow, even with snapshots every 100 events. What are two fixes, and which would you choose?

<details><summary>Answer</summary>

First, fix the integration. The events describe real behaviour, and that behaviour is the bug. Then there are two design options. (1) **Close the books**: from time to time, add a `PeriodClosed` event with the opening balance and active holds.

Start a new stream (`credit-{buyerId}-2028`) from it, and archive the old stream. Loading stays fast for ever. (2) **Snapshot more often** for busy streams. Snapshots fix load time, but not stream size or replay time.

So for a ledger, closing periods is the better long-term answer. It is also how accountants already work.

</details>

### Keep event streams short: size your aggregates

An **aggregate** is the unit of data that changes together and protects its own rules. In event sourcing, each aggregate has one **stream** of events. To handle a command, you load the stream and replay it.

So a stream that never ends gets slower with each month. Suppose NexusCommerce makes "business customer" one aggregate, with every order of every branch for all years. Each new order loads all old events. Cost and delay grow, and writers collide, because every branch writes to one stream. In Cosmos DB, one partition key value also has a storage limit and a speed limit, so check the current limits.

Ask what a rule really needs. Does a new order need last year's orders? Usually it needs only a credit balance. So make one aggregate per order, or per account and month. Start each new month with an event that carries the balance forward. Keep shared rules, such as a credit limit, in a small aggregate of their own.

A **snapshot** (a saved state, so you replay only newer events) shortens loading. It doesn't stop the stream from growing, or reduce write collisions. A new boundary does.

For an existing giant stream, don't edit old events. Write the current state as the first event of new streams, move writers over, and keep the old stream for audit.

To see that it works, chart the number of events read for each command, and the longest stream. Both should level off instead of rising each month.

## Boundary note: event-carried state transfer vs event notification

Some messages only ring the doorbell. Others put the whole parcel in your hands. Which one you send decides who must call you back.

People use "event-driven" to mean many different things. Martin Fowler's 2017 article split it into four. Two of them are this chapter's patterns (event sourcing and CQRS). The other two are about **what you put in the events you send to other services**. That is where event-sourced systems most often go wrong.

| Style | The event carries | The consumer | Use it for |
|---|---|---|---|
| **Event notification** | "This happened" plus an ID | Calls back for details if it needs them | Small signals. Data that is large, sensitive or often changes shape |
| **Event-carried state transfer** | The data the readers need | Keeps its own copy. No call back | Facts that many readers need, even when the sender is down |

> 🔗 **Deep dive:** For both styles, with a SwiftBite example of each, see [Services · Ch 6 · Messaging and events — Messaging patterns you'll use every week](#services-messaging/h-messaging-patterns-you-ll-use-every-week). For the follow-up on thin and fat events, see [Services · Senior Q32](#services-interview-senior/h-q32-how-do-you-version-events-without-breaking-consumers). To design events that stay compatible, see [Services · Ch 6 · Messaging and events — Designing events that age well](#services-messaging/h-designing-events-that-age-well).

There is an important limit for this chapter: **the domain events in an event store are neither of these.** They are private, very detailed and shaped by the inside of one aggregate. NexusCommerce sends **translated integration events** instead:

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

- `BuyerCreditChanged` is **event-carried state transfer**. Orders keeps its own copy of each buyer's available credit, to show a warning in the cart, with no live call to Credit.
- `CreditReviewRequested` is **event notification**. The risk team's tool calls Credit's API to get the details, because they are sensitive and the tool has permission to see them.
- Neither is a raw domain event. Next year Credit can split `CreditHoldPlaced` into two events without breaking any consumer (reader).

> **Boundary check:** If another team's code reads your event store's documents directly, you no longer own your domain model. Always translate at the edge.

## How these patterns combine

You can use these patterns alone or together. Here is NexusCommerce in year 2, with the earlier chapters. Follow the arrows from the saga: it asks the ledger, and never a view, before it lets an order through.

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
| **CQRS + materialized view** | The view *is* the read model of Level 3 CQRS. The two names describe the same thing from different sides |
| **Event sourcing + CQRS** | Event sourcing almost forces CQRS: the event store cannot answer list queries, so projections must |
| **CQRS without event sourcing** | The common, sensible default: store current state on the write side, and feed views with events from the outbox |
| **Saga + event sourcing** ([Chapter 3](#dp-saga)) | Saga steps that touch credit become commands on the `CreditAccount` stream. Optimistic concurrency replaces the conditional `UPDATE` |
| **Saga + read models** | "Where is my order?" reads the tracking view, never the history of the orchestrator (the saga controller) |
| **Views + sharding and index tables** ([Chapter 5](#dp-sharding-index-static)) | Each view is split by the reader's key. When two readers need different keys, you build two views or an index table |
| **Domain events + anti-corruption layer** ([Chapter 6](#dp-strangler-acl)) | The integration publisher is a small translation layer. It is the same idea as the ACL in front of LedgerPro, but facing outwards |
| **Read models + caching** | A materialized view often means you need no cache. If you add one, the view is its source |

> **Aha!** NexusCommerce wrote this decision on the wall after this chapter. **CQRS is the default for screens with many reads, and a materialized view is the default way to build it. Event sourcing is an exception that needs a named question that only history can answer.**

## Production guardrails

Rohan had a question about the first line of this list. "The rebuild script is in the repository. Isn't that 'tested'?"

"Has anybody run it?" Kiran asked.

"Not yet."

"Then it's a hope. Tested means that we ran it on a quiet day, and wrote down how long it took."

> [!TIP]
> Make every projection safe to repeat. Then a repeated event cannot count the same sale twice.

- [ ] Every read model has a written **source of truth** and a tested **way to rebuild**.
- [ ] Read models are never used for decisions that need exact current values (approvals, limits, stock).
- [ ] Every projection is **safe to repeat** (version or number check) and **handles events out of order**.
- [ ] Projection **lag** is a metric with an alert for each view. The change feed estimator or queue length is on the dashboard.
- [ ] Screens after a write use **show-what-you-did** or a **version-aware read**, and you measure how often the backup path runs.
- [ ] No query runs inside a `TransactionScope` added by accident. Isolation levels on read paths are set clearly.
- [ ] Rebuilds are **blue-green**: new container, catch up, switch readers with App Configuration, remove the old one.
- [ ] Replays have a **speed limit** and write to a new target, never directly into the live view.
- [ ] Event-sourced streams use **optimistic concurrency**. On a conflict, load and decide again, never overwrite.
- [ ] Stored events are **never edited**. Old versions are upcast when read. Type names are mapped clearly.
- [ ] Snapshots are caches that you can throw away, with their own state version.
- [ ] Domain events stay private. Other services read **translated integration events**.
- [ ] Personal data in events is **encrypted per person**, so erasing means deleting a key. Legal has agreed this.
- [ ] Long streams have a plan: snapshots for speed, **closing periods** for size.
- [ ] The event store indexes only what queries use (number, type, time), not event content.

## War stories

Each of these stories put a line on the list above.

> **Production war story: the dashboard that doubled Geeta's sales.** The first supplier projector **added to** daily totals. In month 17, a deploy bug made the projector crash after it updated Cosmos DB but before it completed the Service Bus message. Each time the message came again, the same order was added again. Geeta emailed Divya, happy but doubtful: "Did we really sell 1,240 tins of primer yesterday?" They had not. It was 620. The fix was the contribution-and-calculate-again design in this chapter. Upserts cannot count twice, and a day that is calculated again repairs itself.

> **Production war story: the six-hour rebuild.** The first full rebuild of the buyer order-tracking view replayed 140 million events through one projector copy. It took six hours. The old view had to stay live, and the new one could not be used yet. The second time, the team built into a new container and split the work by partition-key range across several copies. Live events went into both versions. It took 70 minutes. The lesson: **measure rebuild time before you need it**, and treat it like any other recovery time goal.

> **Production war story: the event nobody could read.** While tidying code, someone renamed the C# record `CreditLimitChanged` to `CreditLimitAdjusted`. The code used the CLR type name as the stored `type`. New events got the new name, and suddenly every **old** event failed to load. The audit projection stopped. The replay tool failed on the first event of every stream. Nothing was lost, because stored events never change. But it took a day to add a type map that maps both names to one type. Since then, stored type names are a contract. A unit test checks it by loading a sample of every old event type.

## Interview corner

Practise these interview questions. Try each answer yourself first.

**What's the difference between CQRS and event sourcing?**
CQRS splits the model you write with from the model you read with. Event sourcing stores changes as a log that never changes, and works out state from it. CQRS is often used without event sourcing. Event sourcing almost always needs CQRS, because the log cannot answer list queries. For the basics, see the [junior and mid-level interview bank](#dp-interview-junior). The classic version is [Services · Senior Q24](#services-interview-senior/h-q24-what-is-cqrs-and-when-is-it-worth-it).

**A user places an order and it's missing from their list. Why, and what do you do?**
It is projection lag: the list is a read model that is updated later. Show the new order from the command's reply. Use a version-aware read for the next screen. If the view is behind, read that one item from the write model. Note that Cosmos DB session consistency does not fix projection lag. The replication-lag version of this question is [System Design · Tier 2 Q20](#sd-interview-tier2/h-q20-a-user-posts-something-refreshes-and-it-s-gone-explain-replication-lag-and-how-you-d-give-read-your-writes-consistency).

**How do you change the shape of an event that's already stored a million times?**
Never edit stored events. If you only add something, write an upcaster that converts old versions when reading. If the meaning changes, make a new event type. Map stored type names clearly, so renaming code cannot break replay. There are more follow-ups in the [senior interview bank](#dp-interview-senior).

**Someone proposes event-sourcing the whole platform. How do you respond?**
Ask, for each domain, which questions only history can answer. Use event sourcing for aggregates where history is the business (a credit ledger). Everywhere else, store current state and publish events. Where you need only an audit trail, use temporal or ledger tables. The architecture-review version is in the [principal interview bank](#dp-interview-principal).

**How do you delete personal data from an append-only event store?**
Use crypto-shredding. Encrypt personal fields with a key for each person, wrapped by Key Vault, and delete the key to erase. Keep business facts unencrypted so the ledger still adds up. Make projections work when a key is missing, and agree the approach with legal.

## Key takeaways

- CQRS has **many levels**. Level 1 (separate query code, same database) solves most problems. Move to a separate store only when reads really hurt writes or need a different shape.
- The 9 a.m. incident was **two** problems: a Serializable transaction added by mistake (a bug), and a database doing the work of a warehouse (a design problem). Fix bugs first, then fix the design.
- A **materialized view** is a cache with a rebuild plan. Shape it for the reader, split it by the reader's key, make it safe to repeat, and rebuild it blue-green.
- Prefer **calculating again from contributions that are safe to repeat** over blind adding. It cannot count twice and it repairs itself.
- **Read models are for looking, not deciding.** Approvals and limits read the write model.
- **Event sourcing** is worth it where history is the business: NexusCommerce's credit ledger, and nothing else.
- To run it well you need **optimistic concurrency, snapshots as caches, upcasters, clear type names, private domain events, translated integration events and crypto-shredding**.
- Measure **projection lag** and **rebuild time** like any other service goal.

## Check your knowledge

**1. Do you always need a second database for CQRS?**

<details><summary>Show answer</summary>

No. Level 1 uses separate query code on the same database, and it solves most problems. Move to a separate store only when you need to.

</details>

**2. A credit approval needs the current limit. Which model should it read?**

<details><summary>Show answer</summary>

The write model. Read models can be behind, so they are for looking, not deciding.

</details>

**3. Why is calculating a total again safer than adding to it?**

<details><summary>Show answer</summary>

A repeated event cannot count twice when you calculate from contributions that are safe to repeat. The view can also repair itself.

</details>

## Next steps

- [Strangler fig, branch by abstraction and anti-corruption layer](#dp-strangler-acl)
- [The saga pattern](#dp-saga)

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
