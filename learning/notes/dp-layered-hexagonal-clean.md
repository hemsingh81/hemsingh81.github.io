---
title: Chapter 1 · Layered vs hexagonal vs clean architecture
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce pulled its pricing rules out of stored procedures, EF entities and SDK calls, comparing layered, hexagonal and clean architecture, with strict boundaries on when each pays off and when plain CRUD wins.
---

## In short

All three styles answer one question: **which way do your dependencies point?** Layered architecture points them down, towards the database. Hexagonal and clean architecture point them **inwards**, towards the business rules, so the database, the web framework and the PayRail SDK become replaceable details. That inversion is worth a lot for NexusCommerce's pricing engine and almost nothing for its supplier admin screens. Knowing the difference is the whole skill.

## The architectural crisis

It's **month 2**. NexusCommerce has eleven paying buyers, about 300 suppliers and one ASP.NET Core app talking to one Azure SQL database. It was built in a hurry, as it should have been. Nobody regrets the speed. Everybody is starting to regret the shape.

**Monday, 09:05.** Lavanya Kamath, head of product, walks over with a printed page. She's the one person in the company who can explain wholesale pricing without notes.

"Trisha's chain wants a volume tier," she says. Trisha is the procurement manager at the national hardware-store chain that's already NexusCommerce's biggest buyer. "If they buy **500 or more units** from one supplier in a calendar month, they get **4% off**. It stacks on top of their contract price. But it can **never** go below the supplier's floor price. Prerna would kill us."

Prerna runs a small paint supplier on the platform. Her floor price is the lowest she'll sell a tin for, and it's in her contract.

Darshan Rane, the lead .NET engineer, nods. "A couple of days."

It takes **three weeks**.

**Monday, 11:30.** Darshan goes looking for where prices are calculated. He finds three places:

1. `pricing.usp_CalculateLinePrice`, a stored procedure with **412 lines** of T-SQL. It applies contract prices, a promotion table and a "special customer" flag that nobody remembers adding.
2. `ProductEntity`, an Entity Framework (EF) Core class, with a `[NotMapped] EffectivePrice` property that recalculates a different price for the catalogue page.
3. `CheckoutController`, which applies promo codes **after** the stored procedure runs, with an `if` statement.

The three places disagree in **two** known edge cases.

**Tuesday, 14:20.** PayRail, the payments provider, emails: SDK version 5 is deprecated and stops working at the end of the quarter. Version 6 renames `ChargeRequest` to `PaymentIntentRequest` and splits `PayRailException` into three exception types.

Darshan runs a search. PayRail types appear in **40 files**: controllers, a background job, an email template helper, and even the `OrderEntity` class, which has a property typed as `PayRail.Sdk.ChargeStatus`. The upgrade isn't an upgrade. It's surgery.

**Thursday, 10:00.** Darshan writes his first test for the volume tier. To test a 4% discount, he needs SQL Server running, because the discount lives in a stored procedure. The test needs a supplier row, a price list, a contract, a buyer and last month's orders. It takes **11 minutes** in CI and fails one run in five, because two test classes insert the same supplier.

**Week 3, Friday, 16:40.** Prerna calls. Her weekly payout statement shows **3,400 tins** of trade emulsion sold to Trisha's chain at **£23.52**. Her floor is **£23.80**. The new tier was applied **after** the floor check in the stored procedure, not before. She lost money on every tin for two days.

**Week 3, Monday, 09:00.** The retrospective. Himani Ranade, the CFO, asks the question everyone is thinking:

"Why does a 4% discount cost us three weeks of engineering and a refund to a supplier?"

Vaibhav Kulshreshtha, the CTO, gets ahead of the obvious suggestion. "Nobody is rewriting anything. I've seen rewrites. They take a year and ship nothing."

You go to the whiteboard and draw what Darshan found, with one arrow for every "this code needs that thing to work".

```mermaid
flowchart TB
  ctl["CheckoutController<br/>promo codes in an if statement"]
  ent["ProductEntity<br/>EffectivePrice in a getter"]
  ord["OrderEntity<br/>stores a PayRail status type"]
  job["Nightly invoice job"]
  sp["usp_CalculateLinePrice<br/>412 lines of T-SQL"]
  sdk["PayRail SDK v5<br/>referenced from 40 files"]
  sql["Azure SQL Database<br/>one schema, every table"]
  ctl -->|"calls"| sp
  ctl -->|"charges cards"| sdk
  ctl -->|"reads"| ent
  ord -->|"compiles against"| sdk
  job -->|"charges cards"| sdk
  ent -->|"mapped to"| sql
  sp -->|"lives in"| sql
  job -->|"queries"| sql
```

"Every arrow ends at a **detail**," you say. "The database. The payment SDK. The rules depend on the plumbing. That's why a tier change needs a database, and an SDK upgrade touches 40 files. We need the arrows to point the other way: the plumbing should depend on the rules."

Lavanya frowns. "What does that mean for my volume tiers?"

"It means the next one takes two days, and Darshan tests it in a second without a database."

This chapter is how you got there, and, just as important, where you deliberately **didn't** bother.

> 🔗 **Deep dive:** The general story of how a tidy monolith slides into mud, one sensible shortcut at a time, is told in [Services · Ch 1 · The humble monolith — The big ball of mud](#services-monolith/h-the-big-ball-of-mud). Here we focus on the specific structural patterns that stop it.

## Pattern: Layered (N-tier) architecture

### The core mechanics

**Layered architecture** splits an application into horizontal slices, each with one job. The classic version has three or four:

- **Presentation**: controllers, pages, API endpoints. It turns HTTP into method calls.
- **Business logic** (often called the service layer or application layer): the rules.
- **Data access**: repositories or data access objects that read and write the database.
- **Database**: tables, views, sometimes stored procedures.

Each layer may call only the layer **beneath** it. In a **strict** (closed) layered design, a layer may call only the one directly below. In a **relaxed** (open) design, it may skip layers, so a controller can read straight from the data access layer for a simple lookup.

Two words get mixed up constantly. A **layer** is a logical grouping of code. A **tier** is a physical deployment boundary, such as a separate server. "N-tier" historically meant layers deployed on separate machines: web servers, application servers, database servers. You can have four layers in one tier, which is what NexusCommerce had.

> **Aha!** Think of a restaurant. The waiter (presentation) takes the order. The kitchen (business logic) cooks. The pantry (data access) holds the ingredients. The waiter never walks into the pantry. That separation is genuinely useful. But look closely at the kitchen: the chef's recipes are written in terms of the pantry's shelves. "Take the third jar from the left on shelf B." Reorganise the pantry and every recipe breaks. That's the flaw in classic layering: **the business layer depends on the data layer.**

Here's how a request moves through the layers, as a plain-English algorithm:

1. The presentation layer receives a request and checks its shape (is the quantity a number?).
2. It calls a business service, passing simple data.
3. The business service loads what it needs by calling the data access layer.
4. The data access layer runs SQL and returns entities, usually classes shaped like tables.
5. The business service applies rules to those entities and asks the data layer to save changes.
6. Results travel back up, and the presentation layer turns them into a response.
7. Nothing ever calls **upwards**. The database doesn't know the business layer exists.

```mermaid
flowchart TB
  subgraph PRES["Presentation layer"]
    api["Controllers and endpoints"]
  end
  subgraph BIZ["Business layer"]
    svc["PricingService, OrderService"]
  end
  subgraph DATA["Data access layer"]
    repo["Repositories and EF Core entities"]
  end
  db["Azure SQL Database<br/>tables and stored procedures"]
  api -->|"depends on"| svc
  svc -->|"depends on"| repo
  repo -->|"depends on"| db
  api -.->|"relaxed layering may skip"| repo
```

Look at where the arrows end. **Everything ultimately depends on the database.** The business layer's types are the data layer's types: `ProductEntity`, `OrderEntity`. That's why NexusCommerce's `OrderEntity` could end up holding a `PayRail.Sdk.ChargeStatus`. Nothing in the structure says it shouldn't.

Here's what that looked like in month 2. This is real code from the crisis, slightly abridged:

```csharp
// Month 2: Controllers/CheckoutController.cs — the "before" picture
[HttpPost("checkout")]
public async Task<IActionResult> Checkout(CheckoutDto dto, CancellationToken ct)
{
    // 1. 412 lines of T-SQL decide the price. You can't unit-test this.
    var lines = await _db.Database
        .SqlQuery<PricedLineRow>($"EXEC pricing.usp_CalculateLinePrice {dto.BuyerId}, {dto.CartId}")
        .ToListAsync(ct);

    var total = lines.Sum(l => l.LinePrice);
    if (dto.PromoCode == "SPRING10") total *= 0.9m;          // 2. a business rule, in a controller

    var charge = await _payRail.ChargeAsync(new PayRail.Sdk.ChargeRequest   // 3. vendor types, in a controller
    {
        AmountMinor = (long)(total * 100),
        Currency = "GBP",
        CustomerRef = dto.BuyerId.ToString(),
    }, ct);

    var order = new OrderEntity
    {
        BuyerId = dto.BuyerId,
        Total = total,
        PayRailChargeId = charge.Id,
        PayRailStatus = charge.Status,                        // 4. the vendor leaks into the data model
    };
    _db.Orders.Add(order);
    await _db.SaveChangesAsync(ct);
    return Ok(new { order.Id });
}
```

Every one of the crisis symptoms is visible in twenty lines: pricing in the database, a rule in the controller, the SDK everywhere, and vendor types in the entity.

> **Watch out!** None of this is "wrong" for a two-month-old start-up. Layering wasn't the mistake. The mistake was letting the **most valuable, most volatile** code in the company (pricing) live at the bottom of the stack, inside the database, where it's hardest to change and test.

### Pattern boundaries

Layered architecture is the most common structure in the world for good reasons. It's simple, everyone recognises it, and every framework template starts with it. The question is where it stops being enough.

| Architectural trigger | Layered fits? | Why |
|---|---|---|
| Forms over data: create, read, update, delete (CRUD) screens | **Yes** | The "business logic" is validation. More structure is ceremony. |
| Reporting and dashboards | **Yes** | Reads, projections, SQL views. There are no rules to protect. |
| An internal admin tool with a short life | **Yes** | Speed matters more than replaceability. |
| Rich, volatile business rules (pricing, credit) | **No** | Rules end up coupled to tables, and tests need a database. |
| Three or more external integrations (PayRail, TaxCalc, ShipWise) | **No** | Vendor types leak upwards through every layer. |
| More than one way in (HTTP, queue consumers, batch jobs) | **Weak** | Business logic tends to live in controllers and gets copied into jobs. |
| Long-lived core domain, many teams | **No** | Every feature touches every layer, so teams collide. |

**When to use it:**

- The app is mostly CRUD. NexusCommerce's **supplier onboarding admin screens** (create a supplier, upload documents, approve) stay layered to this day.
- The app is read-heavy reporting. Nakul Sood's supplier sales reports read SQL views straight through a thin layer.
- The team is small, the domain is simple, and the code will be replaced or rarely changed.

**When NOT to use it:**

- When business rules are the product. Pricing, credit limits and contract terms are NexusCommerce's competitive edge.
- When you need to test those rules quickly and often, without infrastructure.
- When a vendor SDK change would ripple through several layers.

**Hard boundaries and trade-offs:**

- **The database-centric gravity.** Because everything depends downwards, the data model becomes the domain model. Tables get designed first, and the rules bend around them.
- **The sinkhole anti-pattern.** Mark Richards named this: requests that pass through every layer with no logic at all, just forwarding calls. A little is normal. If most requests are sinkholes, the layers aren't earning their keep. His rule of thumb is that about 20% sinkhole requests is acceptable, and much more than that suggests the layering is wrong for the app.
- **Shotgun surgery.** Layers are horizontal, but features are vertical. Adding a field to "volume tier" means editing a controller, a DTO, a service, a repository, an entity and a migration, in five folders.
- **The anaemic domain model.** Entities become property bags, and "services" become procedural scripts that manipulate them. Martin Fowler calls this an anti-pattern because you pay for an object model and get none of its benefits.
- **Stored procedures as the bottom layer.** Logic in the database is the hardest code you own to version, review, test and deploy. It can be the right call for heavy set-based data work. It's rarely right for business rules that product managers change monthly.

> **Boundary check:** Layered architecture stops paying off the moment your business rules need to be tested, reused or changed without the database and the frameworks around them.

> 🔗 **Deep dive:** The case for organising by **feature** rather than by technical layer (so all of Ordering lives together) is made in [Services · Ch 1 · The humble monolith — A tidy monolith: folder structure](#services-monolith/h-a-tidy-monolith-folder-structure). That's an orthogonal choice: you can have feature folders with layers inside each one.

### Monolith vs distributed

Inside one process, layers are just project references or folders. Calls between them cost nanoseconds and never fail on their own.

The **N-tier** style of the 2000s took the same layers and put each one on its own servers: a web farm, an application server farm behind WCF or REST, and a database cluster. That "physical layering" bought independent scaling and a security boundary between web and data. It also added a network hop for every layer crossing.

```mermaid
flowchart LR
  subgraph ONE["One process, four layers"]
    p1["Presentation"] --> b1["Business"] --> d1["Data access"]
  end
  subgraph THREE["Three tiers, three networks"]
    p2["Web tier<br/>App Service"] -->|"HTTP hop"| b2["App tier<br/>internal API"] -->|"TDS hop"| d2["Azure SQL Database"]
  end
  d1 --> db1["Azure SQL Database"]
```

| Concern | Layers in one process | Layers as separate tiers |
|---|---|---|
| Call cost | Nanoseconds | Milliseconds per hop, plus serialisation |
| Failure modes | Exceptions | Timeouts, partial failure, retries |
| Scaling | Scale the whole app | Scale web and app tiers separately |
| Security | One trust zone | Web tier in a public subnet, app tier private |
| Typical use today | Most monoliths | Legacy enterprise apps, some regulated estates |

> **Watch out!** Don't split layers into tiers to "get ready for microservices". A remote business-logic tier is not a service boundary. It's the same coupled code with a network in the middle, and every UI change now needs two deployments. Real service boundaries follow business capabilities, which is what [Chapter 2](#dp-modular-monolith-ddd) is about.

### Azure and C# implementation

Layered isn't the villain of this chapter. It's the **right tool for the boring parts**, and you use it on purpose. NexusCommerce's supplier onboarding admin is the example.

**The plain-English algorithm:**

1. Expose a few minimal API endpoints for the admin screens.
2. Put the little logic there is (validation, status changes) in one small service class.
3. Let the service use EF Core's `DbContext` directly. It's already a repository and a unit of work; wrapping it adds nothing here.
4. For reports, skip the service entirely and project straight from a SQL view into a DTO.
5. Host it in the same App Service or Container App as everything else. Connect to Azure SQL with a managed identity.

```csharp
// src/NexusCommerce.Api/SupplierAdmin/SupplierAdminEndpoints.cs
public static class SupplierAdminEndpoints
{
    public static IEndpointRouteBuilder MapSupplierAdmin(this IEndpointRouteBuilder app)
    {
        var admin = app.MapGroup("/admin/suppliers").RequireAuthorization("ops-staff");

        admin.MapGet("/", async (AdminDbContext db, int page, CancellationToken ct) =>
            await db.Suppliers
                .AsNoTracking()
                .OrderBy(s => s.Name)
                .Skip(page * 50).Take(50)
                .Select(s => new SupplierRow(s.Id, s.Name, s.Status, s.CreatedAt))
                .ToListAsync(ct));

        admin.MapPost("/{id:guid}/approve", async (Guid id, SupplierAdminService svc, CancellationToken ct) =>
            await svc.ApproveAsync(id, ct) ? Results.NoContent() : Results.NotFound());

        return app;
    }
}

public sealed record SupplierRow(Guid Id, string Name, string Status, DateTimeOffset CreatedAt);
```

```csharp
// src/NexusCommerce.Api/SupplierAdmin/SupplierAdminService.cs
// Thin on purpose. The "business logic" is two checks and a status change.
public sealed class SupplierAdminService(AdminDbContext db, TimeProvider clock)
{
    public async Task<bool> ApproveAsync(Guid id, CancellationToken ct)
    {
        var supplier = await db.Suppliers.FindAsync([id], ct);
        if (supplier is null) return false;
        if (supplier.Status != "PendingReview")
            throw new InvalidOperationException($"Supplier {id} is {supplier.Status}, not PendingReview.");

        supplier.Status = "Approved";
        supplier.ApprovedAt = clock.GetUtcNow();
        await db.SaveChangesAsync(ct);
        return true;
    }
}
```

Reports go even simpler. Nakul owns a SQL view, and the endpoint projects it:

```csharp
// src/NexusCommerce.Api/Reports/SupplierSalesReport.cs
app.MapGet("/reports/supplier-sales", async (AdminDbContext db, Guid supplierId, CancellationToken ct) =>
    await db.Database
        .SqlQuery<SupplierSalesRow>($"""
            SELECT Month, Sku, UnitsSold, Revenue
            FROM reporting.vw_SupplierMonthlySales
            WHERE SupplierId = {supplierId}
            ORDER BY Month DESC
            """)
        .ToListAsync(ct))
   .RequireAuthorization("supplier");
```

> **Aha!** There's no repository, no interface and no mapping library here, and that's the correct design. EF Core's `DbContext` is already an abstraction over the database. Adding `ISupplierRepository` with one implementation and no tests that use a fake is just a second, worse copy of `DbSet`.

**The Azure pieces for the layered parts:**

- **Hosting:** the same App Service plan or Container Apps environment as the main API. There's no reason to separate admin screens physically.
- **Database:** Azure SQL Database, connected with a **managed identity** (`Authentication=Active Directory Default` in the connection string), so there's no password to leak.
- **Reporting:** a `reporting` schema of views owned by Nakul. When reports start hurting checkout performance, they move to a read replica, a pattern covered in [Chapter 4](#dp-cqrs-event-sourcing).

> 🔗 **Deep dive:** Moving reporting off the transactional database before it hurts checkout is covered in [Services · Ch 3 · Who owns the data? — Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout).

> **Try this yourself:** Pick one controller in your own codebase. Count how many of its requests pass through every layer without any layer doing real work. If it's most of them, the layers are ceremony there, and that's fine to admit.

## Pattern: Hexagonal architecture (ports and adapters)

### The core mechanics

In 2005, Alistair Cockburn described a simple idea he called **hexagonal architecture**, later renamed **ports and adapters**. It throws away "top" and "bottom" altogether. There's only **inside** and **outside**.

- **Inside** is the application: the business rules and use cases. It knows nothing about HTTP, SQL, Service Bus or PayRail.
- **Outside** is everything else: web frameworks, databases, payment providers, message brokers, test harnesses, people.
- A **port** is a conversation the application has with the outside world, written as an interface **in the application's own language**. "Authorise a payment of this amount for this buyer." Not "POST to /v6/payment_intents".
- An **adapter** is a piece of code that plugs a specific technology into a port. A PayRail adapter, an EF Core adapter, a fake adapter for tests.

The hexagon shape means nothing. Cockburn just wanted a shape with enough sides to draw several ports without implying a top and bottom.

The crucial refinement is that ports come in **two kinds**:

| | Driving ports (primary) | Driven ports (secondary) |
|---|---|---|
| **Who starts the conversation** | The outside world calls the application | The application calls the outside world |
| **NexusCommerce examples** | "Quote these items", "Accept this quote" | "Load a price list", "Authorise a payment", "Get units bought this month" |
| **Who implements the interface** | The application (a use case) | An adapter outside the application |
| **Typical adapters** | Minimal API endpoint, Service Bus consumer, CLI, test | EF Core repository, PayRail client, TaxCalc client, in-memory fake |

> **Aha!** Picture a games console. On the front are controller ports: a gamepad, a keyboard or an automated test rig can all **drive** it. On the back are output ports: HDMI and audio. The console **drives** whichever TV and speakers you plug in. The console's makers never ask "which brand of TV?" They define the port, and anyone can build a cable. Your pricing engine is the console. PayRail is just one brand of TV.

**The plain-English algorithm:**

1. List every conversation the application has with the outside world.
2. Split them into **driving** (someone asks the app to do something) and **driven** (the app needs something from outside).
3. For each driven conversation, write an interface in **business language**, owned by the application. `IPaymentGateway.AuthoriseAsync(PaymentRequest)`, not `IPayRailClient`.
4. For each driving conversation, expose a use case the outside can call: `PricingService.QuoteAsync`.
5. Write adapters: an HTTP adapter that calls the use case, a PayRail adapter that implements `IPaymentGateway`, an EF Core adapter for the repository port.
6. Write a **fake** adapter for every driven port you'll test against.
7. Wire real or fake adapters together in one place at start-up: the **composition root**.
8. Test the inside through its driving ports, with fake driven adapters. No database, no network.

```mermaid
flowchart LR
  subgraph DRIVING["Driving side · calls in"]
    http["Minimal API endpoint"]
    sbc["Service Bus consumer"]
    tst["xUnit test"]
  end
  subgraph CORE["The application"]
    uc["Use cases<br/>QuoteAsync, AcceptAsync"]
    dom["Pricing rules<br/>PricingPolicy, PriceQuote"]
    uc --> dom
  end
  subgraph DRIVEN["Driven side · called out"]
    ef["EF Core adapter"]
    pr["PayRail adapter"]
    fake["Fake payment gateway"]
  end
  http --> uc
  sbc --> uc
  tst --> uc
  uc -->|"IQuoteRepository port"| ef
  uc -->|"IPaymentGateway port"| pr
  uc -.->|"same port in tests"| fake
```

Look at the arrows on the right. The use case "calls" the PayRail adapter at runtime, but in **source code** it only knows the `IPaymentGateway` interface, which lives inside the application. The adapter references the application, never the other way round. That's the **dependency inversion principle** (the "D" in SOLID) applied at architecture scale: high-level policy doesn't depend on low-level detail; both depend on an abstraction owned by the policy.

Here's the same structure as a class diagram, which is how you'll see it in design reviews:

```mermaid
classDiagram
  class PricingService {
    +QuoteAsync(QuoteRequest) QuoteResult
    +AcceptAsync(QuoteId, string) AcceptResult
  }
  class IPaymentGateway {
    <<interface>>
    +AuthoriseAsync(PaymentRequest) PaymentAuthorisation
  }
  class IQuoteRepository {
    <<interface>>
    +GetAsync(QuoteId) PriceQuote
    +Add(PriceQuote)
    +SaveChangesAsync()
  }
  class PayRailPaymentGateway {
    -PayRailClient client
  }
  class FakePaymentGateway {
    +Requests
    +Responses
  }
  class EfQuoteRepository {
    -PricingDbContext db
  }
  class PricingEndpoints {
    +MapPricing()
  }
  PricingEndpoints ..> PricingService : drives
  PricingService ..> IPaymentGateway : uses
  PricingService ..> IQuoteRepository : uses
  PayRailPaymentGateway ..|> IPaymentGateway
  FakePaymentGateway ..|> IPaymentGateway
  EfQuoteRepository ..|> IQuoteRepository
```

And here's a buyer accepting a quote, end to end, so you can see the ports doing their job at runtime:

```mermaid
sequenceDiagram
  participant B as Buyer app
  participant E as PricingEndpoints adapter
  participant S as PricingService use case
  participant Q as IQuoteRepository port
  participant P as IPaymentGateway port
  participant R as PayRail API
  B->>E: POST /pricing/quotes/42/accept
  E->>S: AcceptAsync with QuoteId and payment token
  S->>Q: GetAsync quote 42
  Q-->>S: PriceQuote, still valid
  S->>P: AuthoriseAsync for the quote total
  P->>R: create payment intent with idempotency key
  R-->>P: status requires capture
  P-->>S: Approved with reference
  S->>Q: SaveChangesAsync, quote marked Accepted
  S-->>E: AcceptResult Accepted
  E-->>B: 200 OK with order reference
```

Notice what the use case never sees: an HTTP request, a PayRail status enum or a SQL connection. Those are translated at the edges.

> **Watch out!** The single most common hexagonal mistake is a **leaky port**: an interface that mirrors the vendor's API. If `IPaymentGateway` has a method called `CreatePaymentIntentAsync(PaymentIntentRequest)`, you've just renamed PayRail's SDK. When PayRail changes, your port changes, and so does everything that uses it. A port speaks the **application's** language or it protects nothing.

### Pattern boundaries

| Architectural trigger | Hexagonal pays off? | Why |
|---|---|---|
| Three or more external systems the core depends on | **Yes** | Each vendor's churn is contained in one adapter. |
| You must swap a vendor (or might) | **Yes** | A new adapter, same port, no core changes. |
| More than one driving channel (API, queue, batch, CLI) | **Yes** | All channels call the same use cases; no logic copied into jobs. |
| You need fast tests of rules that call external systems | **Yes** | Fakes plug into the same ports. |
| One database, no integrations, simple CRUD | **No** | The ports add indirection without protecting anything. |
| A port whose only adapter is a thin wrapper of EF Core | **Usually no** | EF Core is already an abstraction; see the repository debate in [Chapter 2](#dp-modular-monolith-ddd). |

**When to use it:**

- The core depends on **volatile externals**: NexusCommerce has PayRail, TaxCalc, ShipWise and LedgerPro, and each will change its API on its own schedule.
- You need **two or more ways in**. Quotes come from the buyer app over HTTP, from a nightly re-pricing job and, later, from supplier price-list uploads via Service Bus.
- You want to **run the core without infrastructure**: in unit tests, in a local demo, in a load-test harness with fakes.

**When NOT to use it:**

- **"A port for everything."** Wrapping `ILogger`, `IConfiguration` or `HttpClient` in your own interfaces "for purity" adds code and no protection. Those are already abstractions.
- **The interface-per-class reflex.** If an interface will only ever have one implementation and no test uses a fake of it, it's not a port. It's a speed bump.
- **Simple CRUD.** The supplier admin screens from the last section have nothing to protect.

**Hard boundaries and trade-offs:**

- **Lowest-common-denominator ports.** If `IPaymentGateway` must fit PayRail and a future competitor, you may give up PayRail-only features (say, partial captures). Decide deliberately: either the port exposes the capability as a business concept, or the feature isn't available.
- **Transactions don't cross ports gracefully.** Saving a quote (SQL) and authorising a payment (PayRail) can't be one transaction. The port hides the *technology*, not the *distribution*. You still need to design for "PayRail said yes, then our save failed".
- **Chatty ports.** A port called inside a loop (`GetContractPrice` per line) becomes 200 SQL round trips for a 200-line order. Design ports around the use case's needs: one call for all lines.
- **Mapping overhead.** Every crossing means translating: DTO to command, PayRail status to `PaymentAuthorisation`, entity to row. It's cheap per crossing and expensive in total if ports are everywhere.

> **Boundary check:** A port earns its place only if it hides something that will **change independently** of your rules (a vendor, a store, a channel) or something you need to **fake in tests**. If neither is true, delete the interface.

> **Mini-challenge:** Darshan proposes this port: `Task<PayRailChargeResponse> ChargeAsync(decimal amount, string currency)`. What two things are wrong with it?

<details><summary>Answer</summary>

First, it's leaky: it returns `PayRailChargeResponse`, a vendor type, so every caller compiles against PayRail and the next SDK upgrade ripples through the core again. Second, it uses primitives (`decimal`, `string`) instead of the domain's `Money` type, so currency mistakes and rounding rules leak out of the domain. A better port is `Task<PaymentAuthorisation> AuthoriseAsync(PaymentRequest request)`, where `PaymentRequest` carries a `Money` and an idempotency key, and `PaymentAuthorisation` is the application's own result type (approved, declined or unknown).

</details>

### Monolith vs distributed

Here's the punchline of hexagonal architecture for anyone heading towards services: **the same port can be backed by an in-process adapter today and a network adapter tomorrow, and the core never notices.**

In month 2, Pricing needs to know whether a buyer's credit is in good standing. Credit is just another folder in the monolith, so the adapter is a direct method call. In year 1, Credit becomes its own service. The port stays; only the adapter changes.

```mermaid
flowchart LR
  core["Pricing use case"]
  port["ICreditCheck port"]
  a1["In-process adapter<br/>calls Credit module directly"]
  a2["HTTP adapter<br/>calls Credit service with retries"]
  a3["Service Bus adapter<br/>asks and awaits a reply"]
  core --> port
  port -.->|"month 2"| a1
  port -.->|"year 1"| a2
  port -.->|"alternative"| a3
```

But be honest about what changes when the adapter crosses a network:

| Concern | In-process adapter | Network adapter |
|---|---|---|
| Latency | Nanoseconds | Milliseconds, with a long tail |
| Failure | Exceptions you can see | Timeouts where you **don't know** if it worked |
| Idempotency | Not needed | Essential: retries must not double-charge |
| Consistency | Can share a transaction | Cannot; needs sagas or outbox |
| Port contract | Can return rich objects | Should return serialisable results with an "unknown" outcome |

This is why NexusCommerce's `IPaymentGateway` returns three outcomes from day one: **Approved**, **Declined** and **Unknown**. PayRail is already across a network. A timeout doesn't mean "declined"; it means "we don't know yet", and the use case must not guess. Designing that third outcome into the port is what makes it survive the network. Ports designed only for the happy in-process path break the day they go remote.

> 🔗 **Deep dive:** Why a retried payment needs an idempotency key, and how the key works end to end, is covered in [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). The retries, timeouts and circuit breakers you wrap around network adapters are [Chapter 9](#dp-resilience).

> **Aha!** A network adapter around a vendor's API is a small **anti-corruption layer**. It translates PayRail's model into yours so PayRail's concepts never enter your domain. When the external model is truly messy, like LedgerPro's status "7Z" and three-letter customer codes, the adapter grows into a full anti-corruption layer, which is [Chapter 6](#dp-strangler-acl).

### Azure and C# implementation

This is where the 40-file PayRail upgrade becomes a three-file change.

**The plain-English algorithm:**

1. Define `IPaymentGateway` inside the application project, using domain types (`Money`, `QuoteId`) and an application-owned result type with three outcomes.
2. Create one adapter folder, `Infrastructure/PayRail`, the **only** place in the solution allowed to reference the PayRail SDK.
3. In the adapter, translate the domain request into PayRail's request, call PayRail with an idempotency key, and translate every PayRail status and exception into one of the three outcomes.
4. Register the PayRail HTTP client with a resilience handler, and load its API key from Key Vault through configuration.
5. Write a fake adapter for tests and local development.
6. Add an architecture test that fails the build if anything outside that folder references the PayRail SDK.

First, the port. It lives in the application project and mentions no vendor:

```csharp
// src/Pricing.Application/Ports/IPaymentGateway.cs
namespace NexusCommerce.Pricing.Application.Ports;

public interface IPaymentGateway
{
    Task<PaymentAuthorisation> AuthoriseAsync(PaymentRequest request, CancellationToken ct);
}

public sealed record PaymentRequest(
    QuoteId Quote,
    BuyerId Buyer,
    Money Amount,
    string PaymentMethodToken,   // an opaque token from the buyer's browser, never a card number
    string IdempotencyKey);

public abstract record PaymentAuthorisation
{
    private PaymentAuthorisation() { }   // closed hierarchy: only the three cases below

    public sealed record Approved(string Reference) : PaymentAuthorisation;
    public sealed record Declined(string Reason) : PaymentAuthorisation;
    public sealed record Unknown(string Detail) : PaymentAuthorisation;   // timeout: do not guess
}
```

Now the adapter. PayRail is fictional, and so is its SDK, but the shape is typical of real payment SDKs:

```csharp
// src/Pricing.Infrastructure/PayRail/PayRailPaymentGateway.cs
using PayRail.Sdk;   // the ONLY folder in the solution allowed to write this line

namespace NexusCommerce.Pricing.Infrastructure.PayRail;

internal sealed class PayRailPaymentGateway(PayRailClient client, ILogger<PayRailPaymentGateway> log)
    : IPaymentGateway
{
    public async Task<PaymentAuthorisation> AuthoriseAsync(PaymentRequest request, CancellationToken ct)
    {
        try
        {
            var intent = await client.CreatePaymentIntentAsync(
                new PaymentIntentRequest
                {
                    AmountMinor   = ToMinorUnits(request.Amount),
                    Currency      = request.Amount.Currency,
                    PaymentMethod = request.PaymentMethodToken,
                    CaptureMode   = CaptureMode.Manual,   // authorise now, capture at dispatch
                    Metadata      = { ["quoteId"] = request.Quote.Value.ToString() },
                },
                idempotencyKey: request.IdempotencyKey,
                ct);

            return intent.Status switch
            {
                PaymentIntentStatus.RequiresCapture => new PaymentAuthorisation.Approved(intent.Id),
                PaymentIntentStatus.Failed          => new PaymentAuthorisation.Declined(intent.FailureCode ?? "declined"),
                _ => new PaymentAuthorisation.Unknown($"Unexpected PayRail status {intent.Status}"),
            };
        }
        catch (PayRailCardException ex)
        {
            return new PaymentAuthorisation.Declined(ex.DeclineCode);
        }
        catch (Exception ex) when (ex is HttpRequestException or TimeoutRejectedException)
        {
            // We don't know whether PayRail authorised it. Reconciliation will find out.
            log.LogWarning(ex, "PayRail outcome unknown for quote {QuoteId}", request.Quote.Value);
            return new PaymentAuthorisation.Unknown(ex.GetType().Name);
        }
    }

    // GBP and EUR use two decimal places. A real adapter looks this up per currency.
    private static long ToMinorUnits(Money m) =>
        (long)decimal.Round(m.Amount * 100m, 0, MidpointRounding.AwayFromZero);
}
```

When PayRail ships version 7, this file changes. Nothing else does.

The fake is just as important. It lets every use-case test run in milliseconds, and it lets a developer demo checkout on a plane:

```csharp
// tests/Pricing.TestDoubles/FakePaymentGateway.cs
public sealed class FakePaymentGateway : IPaymentGateway
{
    public Queue<PaymentAuthorisation> Responses { get; } = new();
    public List<PaymentRequest> Requests { get; } = [];

    public Task<PaymentAuthorisation> AuthoriseAsync(PaymentRequest request, CancellationToken ct)
    {
        Requests.Add(request);
        var response = Responses.TryDequeue(out var next)
            ? next
            : new PaymentAuthorisation.Approved($"fake-{Requests.Count}");
        return Task.FromResult(response);
    }
}
```

Registering the adapter is the composition root's job. The resilience handler wraps the HTTP calls, and the API key arrives from Key Vault through configuration:

```csharp
// src/Pricing.Infrastructure/PayRail/PayRailRegistration.cs
internal static class PayRailRegistration
{
    public static IServiceCollection AddPayRail(this IServiceCollection services, IConfiguration config)
    {
        services.AddOptions<PayRailOptions>()
            .Bind(config.GetSection("PayRail"))
            .ValidateDataAnnotations()
            .ValidateOnStart();                       // fail at start-up, not at the first checkout

        services.AddHttpClient<PayRailClient>((sp, http) =>
            {
                var options = sp.GetRequiredService<IOptions<PayRailOptions>>().Value;
                http.BaseAddress = options.BaseUrl;
                http.DefaultRequestHeaders.Authorization = new("Bearer", options.ApiKey);  // from Key Vault
            })
            .AddStandardResilienceHandler();          // timeouts, retries with jitter, circuit breaker

        services.AddScoped<IPaymentGateway, PayRailPaymentGateway>();
        return services;
    }
}

internal sealed class PayRailOptions
{
    [Required] public required Uri BaseUrl { get; init; }
    [Required] public required string ApiKey { get; init; }   // Key Vault secret "PayRail--ApiKey"
}
```

> **Watch out!** Retrying a payment `POST` is only safe because the idempotency key travels with every attempt, so PayRail treats a retry as the same request. Without that key, a retry after a timeout can authorise the buyer twice. The resilience package lets you turn retries off for unsafe HTTP methods (check the docs for the current option name); do that for any adapter whose remote side doesn't honour idempotency keys.

> 🔗 **Deep dive:** The standard resilience handler, Polly v8 pipelines and how to tune them are covered in [Services · Ch 5 · Idempotency, retries and sagas — Step 5: Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience). [Chapter 9](#dp-resilience) covers the pattern boundaries.

**The Azure pieces for the payment adapter:**

- **Key Vault** holds the PayRail API key as the secret `PayRail--ApiKey`. The double dash maps to the configuration key `PayRail:ApiKey`.
- The app reads Key Vault through its **managed identity**, granted the *Key Vault Secrets User* role on that vault only.
- On **Container Apps**, you can instead reference the secret from the container app's secrets with a Key Vault URL and the app's identity, and expose it as an environment variable `PayRail__ApiKey`. On **App Service**, the equivalent is a Key Vault reference in an app setting. Either way, no secret lives in source control or pipeline variables.
- PayRail calls leave through the app's outbound IPs. If PayRail allowlists IPs, put a NAT gateway on the Container Apps environment's subnet so the outbound address is stable.

> 🔗 **Deep dive:** Managed identities and Key Vault are taught properly in [Services · Ch 10 · Security, secrets and governance — Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist).

## Pattern: Clean architecture

### The core mechanics

In 2012, Robert C. Martin ("Uncle Bob") published a blog post called *The Clean Architecture*, later expanded into a 2017 book. He noticed that hexagonal architecture, Jeffrey Palermo's **onion architecture** (2008) and several others all shared one idea, and he gave it a name: **the dependency rule.**

> **Source code dependencies can only point inwards.** Nothing in an inner circle can know anything at all about something in an outer circle.

Clean architecture draws the application as concentric circles:

1. **Entities** (the centre): enterprise-wide business rules. At NexusCommerce: `Money`, `PriceList`, `VolumeTier`, `PriceQuote`, and the `PricingPolicy` that combines them. These would be true even if there were no software.
2. **Use cases**: application-specific business rules. "Quote these items for this buyer." "Accept a quote and authorise payment." They orchestrate entities and declare the ports they need.
3. **Interface adapters**: controllers, presenters and gateways that convert data between the use cases and the outside world. The minimal API endpoints, the EF Core repository, the PayRail adapter.
4. **Frameworks and drivers** (the outer ring): ASP.NET Core, EF Core, SQL Server, the PayRail SDK, Azure.

When control flow needs to go **outwards** (a use case needs to save a quote), it calls an interface defined in the inner circle, and the outer circle implements it. That's the same dependency inversion you saw in hexagonal architecture.

```mermaid
flowchart TB
  subgraph FW["Frameworks and drivers"]
    direction TB
    aspnet["ASP.NET Core, EF Core, PayRail SDK, Azure SDKs"]
    subgraph AD["Interface adapters"]
      direction TB
      adapters["PricingEndpoints, EfQuoteRepository, PayRailPaymentGateway"]
      subgraph UC["Use cases"]
        direction TB
        usecases["PricingService<br/>ports: IPaymentGateway, IQuoteRepository"]
        subgraph EN["Entities"]
          entities["Money, PriceList, VolumeTier,<br/>PriceQuote, PricingPolicy"]
        end
      end
    end
  end
  aspnet -->|"depends on"| adapters
  adapters -->|"depends on"| usecases
  usecases -->|"depends on"| entities
```

> **Aha!** A good recipe says "bake at 180 °C for 40 minutes". It never says "press the third button on the oven in Unit 4". The recipe is the entity layer: true in any kitchen. The oven is a framework. Swap ovens and the recipe still works. Clean architecture keeps your recipes free of oven instructions.

**Is it the same as hexagonal?** Mostly, yes. The three styles are one family with different emphasis:

```mermaid
mindmap
  root((Dependencies point to the domain))
    Hexagonal 2005
      Inside versus outside
      Driving and driven ports
      No prescribed inner layers
    Onion 2008
      Domain model at the centre
      Domain services ring
      Application services ring
      Infrastructure and UI outside
    Clean 2012
      The dependency rule
      Entities and use cases
      Interface adapters
      Presenters and boundaries
```

| | Hexagonal | Onion | Clean |
|---|---|---|---|
| **Core idea** | Inside vs outside, joined by ports | Domain model at the centre, rings around it | The dependency rule across named circles |
| **What it prescribes inside** | Nothing | Domain model, domain services, application services | Entities and use cases |
| **Emphasis** | Symmetry between driving and driven sides | The domain model | Use cases as first-class objects |
| **Typical .NET shape** | Core project plus adapter projects | Domain, Application, Infrastructure, UI | Domain, Application, Infrastructure, Web |

In practice, a .NET team that says "clean architecture" usually means four projects with the references pointing inwards. That's fine. What matters is the rule, not the circles.

**The plain-English algorithm:**

1. Put entities and value objects in a **Domain** project with no framework references. Not even EF Core attributes.
2. Put use cases in an **Application** project that references only Domain. Declare the ports the use cases need here.
3. Put adapters for databases, vendors and messaging in an **Infrastructure** project that references Application.
4. Put the web host in an **Api** project. It is the driving adapter **and** the composition root, so it references everything.
5. Cross every boundary with simple data (records, DTOs), not with entities, when the data leaves the application.
6. Enforce the rule twice: with project references (the compiler) and with architecture tests (the build).

### Pattern boundaries

| Architectural trigger | Clean pays off? | Why |
|---|---|---|
| Rich rules that change monthly (pricing, credit) | **Yes** | Rules live in plain C#, tested in milliseconds. |
| Long-lived core domain, several years of life | **Yes** | Frameworks change under you; the rules shouldn't care. |
| Several driving channels and several integrations | **Yes** | It's hexagonal with clearer internal layering. |
| A team of three building an internal CRUD tool | **No** | Four projects to change one field. |
| Reporting and analytics | **No** | No rules to protect; the read model is the product. |
| Prototype or proof of concept | **No** | Speed of learning beats structure. |

**When to use it:**

- The domain is **complex and volatile**. Lavanya's pricing rules change monthly and must be correct to the penny.
- The code will live for **years** and outlast at least one framework upgrade (.NET 8 reached end of support in November 2026; NexusCommerce moved to .NET 10, the current LTS, without touching the Domain project).
- You need a **fast, trustworthy test suite** for the rules, and you want to pair it with DDD tactical patterns (aggregates, value objects), which [Chapter 2](#dp-modular-monolith-ddd) covers.

**When NOT to use it:**

- **The "clean architecture with nine projects for a CRUD app" trap.** It's real, and it's common. Six months into year 1, a well-meaning contractor rebuilt the *supplier notes* feature (add a note, list notes) with `Domain`, `Domain.Shared`, `Application`, `Application.Contracts`, `Infrastructure`, `Infrastructure.Persistence`, `Api`, `Api.Contracts` and `Common`. Adding a "pinned" flag touched **11 files in 7 projects** and took two days. It was rolled back to a 60-line layered endpoint in an afternoon.
- **Template-driven architecture.** Starting every service from a clean architecture template, regardless of what it does, guarantees you'll pay ceremony where there's nothing to protect.
- **Reporting.** Pushing reports through entities and use cases is slower and adds nothing. Read models skip the domain entirely.

**Hard boundaries and trade-offs:**

- **Mapping overhead.** Data crosses boundaries as different types: request DTO, command, entity, persistence row, response DTO. Each mapping is simple; dozens of them become a tax. Keep mappings hand-written and close to the boundary. Mapping libraries hide errors until runtime and some have changed their licences, so check licence terms before adopting one.
- **The anaemic domain risk.** Clean architecture with property-bag entities and all the logic in "use case" classes is just layered architecture with more projects. The entities circle should hold behaviour: `PriceList.TierFor(units)`, `PriceQuote.MarkAccepted(...)`, `Money` arithmetic that refuses to mix currencies.
- **Indirection cost for newcomers.** "Where does the price get calculated?" now has an answer that spans three projects. Good naming and a one-page architecture note matter.
- **Cross-cutting concerns.** Transactions, logging, authorisation and validation need a consistent home. Use-case decorators or endpoint filters work; a homegrown pipeline framework is often overkill. (MediatR moved to a commercial licence in 2025, so check licence terms if you're considering it; you don't need it for this pattern.)
- **Use-case explosion.** One class per endpoint can create 300 tiny classes. Group related use cases into one application service per aggregate or capability, as `PricingService` does.

> **Boundary check:** Clean architecture stops paying off when the "entities" circle has no real rules in it. If your domain objects are just tables with getters, use layered and save yourself the projects.

Where does each part of NexusCommerce land? This is the chart you drew for Vaibhav at the end of month 2:

```mermaid
quadrantChart
  title Which structure for which NexusCommerce module
  x-axis Simple rules --> Rich rules
  y-axis Few integrations --> Many integrations
  quadrant-1 Clean plus DDD core
  quadrant-2 Hexagonal adapters, thin core
  quadrant-3 Plain layered CRUD
  quadrant-4 Clean or onion, few ports
  Supplier admin screens: [0.15, 0.2]
  Supplier sales reports: [0.1, 0.12]
  Catalogue admin: [0.3, 0.3]
  ERP invoice sync: [0.35, 0.85]
  Shipping labels: [0.25, 0.7]
  Pricing and quotes: [0.88, 0.62]
  Credit limits: [0.8, 0.35]
  Checkout and payments: [0.7, 0.82]
```

> **Mini-challenge:** The catalogue admin screen lets suppliers edit product descriptions and images. Lavanya now wants "a price change of more than 15% needs approval from the buyer's account manager". Does catalogue admin move quadrants?

<details><summary>Answer</summary>

Partly. Product descriptions and images stay plain CRUD. But the price-change approval is a real business rule with state (pending, approved, rejected) and it belongs to **pricing**, not catalogue. The right move is to put "propose a price change" into the Pricing module's use cases, where the 15% rule lives in a tested entity, and keep the catalogue screen layered. Structure follows the rules, not the screen.

</details>

### Monolith vs distributed

Clean architecture is about **source code dependencies**, not deployment. It says nothing about processes, containers or networks. That makes it composable with both.

| | Inside a modular monolith | Across services |
|---|---|---|
| **Unit of clean architecture** | One module (Pricing has its own Domain, Application, Infrastructure) | One service, with its own small clean core |
| **The Domain project** | Private to its module | Private to its service. Never a shared NuGet package across services. |
| **Driving adapters** | Endpoints plus in-process calls from other modules | Endpoints plus message consumers |
| **Driven adapters to other modules** | In-process calls through a public contract | HTTP, gRPC or Service Bus adapters behind the same ports |
| **Biggest risk** | One giant "Domain" project shared by every module | Copying the same nine-project template into every tiny service |

> **Watch out!** A shared `NexusCommerce.Domain` package used by every service is a **distributed monolith** waiting to happen. Change `Customer` and every service must redeploy. Each module or service owns its own domain model, and they exchange data through contracts. [Chapter 2](#dp-modular-monolith-ddd) explains why "Customer" should be four different classes.

### Azure and C# implementation

Now the whole pricing module, built clean, the way NexusCommerce shipped it in month 3.

**The plain-English algorithm:**

1. Create four projects (Domain, Application, Infrastructure, Api) plus three test projects. Set project references so they point inwards only.
2. Model money, quantities and identities as **value objects**, so invalid values can't exist.
3. Model Lavanya's rule as one pure function, `PricingPolicy.PriceLine`: contract price, then volume tier, then the floor clamp, then rounding.
4. Write the `PricingService` use case against ports: price lists, contract prices, purchase history, quotes and payments.
5. Implement the ports with EF Core (and some raw SQL against the legacy tables) and the PayRail adapter.
6. Expose the use cases through minimal API endpoints.
7. Wire everything in `Program.cs`, the composition root, including Key Vault and Application Insights.
8. Test the rules with xUnit and no database, and protect the dependency rule with NetArchTest.
9. Deploy as one container to Azure Container Apps (or App Service), with Azure SQL and Key Vault through a managed identity.

#### The project layout

```text
src/
  Pricing.Domain/                 # entities, value objects, PricingPolicy. No package references.
    Money.cs  Percent.cs  Ids.cs  PriceList.cs  PriceQuote.cs  PricingPolicy.cs
  Pricing.Application/            # use cases and ports. References Domain only.
    PricingService.cs  QuoteRequest.cs  Results.cs
    Ports/  IPaymentGateway.cs  IQuoteRepository.cs  IPriceListRepository.cs
            IContractPrices.cs  IPurchaseHistory.cs
  Pricing.Infrastructure/         # adapters. References Application, EF Core, PayRail.Sdk.
    Persistence/  PricingDbContext.cs  EfQuoteRepository.cs  SqlPriceListRepository.cs
    PayRail/      PayRailPaymentGateway.cs  PayRailRegistration.cs
    PricingInfrastructureModule.cs
  NexusCommerce.Api/              # driving adapter + composition root. References everything.
    Program.cs  Pricing/PricingEndpoints.cs  SupplierAdmin/...
tests/
  Pricing.Domain.Tests/           # pure unit tests, milliseconds
  Pricing.Application.Tests/      # use cases with fakes, milliseconds
  Pricing.TestDoubles/            # FakePaymentGateway, in-memory repositories
  Architecture.Tests/             # NetArchTest rules
```

Four production projects, not nine. The compiler enforces most of the rule for free, because `Pricing.Domain.csproj` has no references at all:

```xml
<!-- src/Pricing.Application/Pricing.Application.csproj -->
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
  <ItemGroup>
    <!-- Inwards only. No EF Core, no ASP.NET Core, no PayRail. -->
    <ProjectReference Include="..\Pricing.Domain\Pricing.Domain.csproj" />
  </ItemGroup>
</Project>
```

#### Entities and value objects

A **value object** is defined by its values, not by an identity: two `Money(24.50, "GBP")` are interchangeable. It's immutable, and it validates itself, so a negative percentage simply can't exist. An **entity** has an identity that persists while its values change: a `PriceQuote` is the same quote whether it's issued or accepted.

```csharp
// src/Pricing.Domain/Money.cs
namespace NexusCommerce.Pricing.Domain;

public sealed record Money(decimal Amount, string Currency)
{
    public static Money Zero(string currency) => new(0m, currency);

    public static Money operator +(Money a, Money b) => new(a.Amount + b.Amount, SameCurrency(a, b));
    public static Money operator *(Money m, decimal factor) => new(m.Amount * factor, m.Currency);

    public static Money Max(Money a, Money b) =>
        SameCurrency(a, b) is not null && a.Amount >= b.Amount ? a : b;

    // Matches the legacy stored procedure, which used T-SQL ROUND (half away from zero).
    public Money Round() => this with { Amount = decimal.Round(Amount, 2, MidpointRounding.AwayFromZero) };

    private static string SameCurrency(Money a, Money b) =>
        a.Currency == b.Currency
            ? a.Currency
            : throw new InvalidOperationException($"Cannot combine {a.Currency} with {b.Currency}.");
}
```

```csharp
// src/Pricing.Domain/Percent.cs — C# 14's field keyword validates without a hand-written backing field
namespace NexusCommerce.Pricing.Domain;

public readonly record struct Percent
{
    public Percent(decimal value) => Value = value;

    public decimal Value
    {
        get;
        init => field = value is >= 0m and <= 100m
            ? value
            : throw new ArgumentOutOfRangeException(nameof(value), value, "A percentage is between 0 and 100.");
    }

    public decimal AsFactor => 1m - Value / 100m;
}
```

```csharp
// src/Pricing.Domain/Ids.cs — strongly typed IDs stop you passing a BuyerId where a SupplierId belongs
namespace NexusCommerce.Pricing.Domain;

public readonly record struct Sku(string Value);
public readonly record struct BuyerId(Guid Value);
public readonly record struct SupplierId(Guid Value);
public readonly record struct QuoteId(Guid Value)
{
    public static QuoteId New() => new(Guid.CreateVersion7());   // time-ordered, index-friendly
}
```

The price list knows its entries and its volume tiers, and it protects its own rules: tiers must have increasing thresholds and increasing discounts, or Lavanya's tables would contradict themselves.

```csharp
// src/Pricing.Domain/PriceList.cs
namespace NexusCommerce.Pricing.Domain;

public sealed record PriceListEntry(Sku Sku, Money ListPrice, Money FloorPrice);
public sealed record VolumeTier(int MinUnitsPerMonth, Percent Discount);

public sealed class PriceList
{
    private readonly Dictionary<Sku, PriceListEntry> _entries;
    private readonly List<VolumeTier> _tiers;

    private PriceList(SupplierId supplier, string currency,
                      Dictionary<Sku, PriceListEntry> entries, List<VolumeTier> tiers)
    {
        (Supplier, Currency, _entries, _tiers) = (supplier, currency, entries, tiers);
    }

    public SupplierId Supplier { get; }
    public string Currency { get; }
    public IReadOnlyList<VolumeTier> Tiers => _tiers;

    public static PriceList Create(SupplierId supplier, string currency,
                                   IEnumerable<PriceListEntry> entries, IEnumerable<VolumeTier> tiers)
    {
        var ordered = tiers.OrderBy(t => t.MinUnitsPerMonth).ToList();
        for (var i = 1; i < ordered.Count; i++)
        {
            if (ordered[i].Discount.Value <= ordered[i - 1].Discount.Value)
                throw new DomainException("Each higher volume tier must give a bigger discount.");
        }
        var map = entries.ToDictionary(e => e.Sku);
        if (map.Values.Any(e => e.FloorPrice.Amount > e.ListPrice.Amount))
            throw new DomainException("A floor price can't be above the list price.");

        return new PriceList(supplier, currency, map, ordered);
    }

    public PriceListEntry EntryFor(Sku sku) =>
        _entries.TryGetValue(sku, out var entry) ? entry : throw new UnknownSkuException(sku);

    public VolumeTier? TierFor(int unitsThisMonth) =>
        _tiers.LastOrDefault(t => unitsThisMonth >= t.MinUnitsPerMonth);
}
```

And here's the rule that took three weeks in month 2, now in nine lines of plain C#. The **order of steps is the business rule**, which is exactly what the stored procedure got wrong:

```csharp
// src/Pricing.Domain/PricingPolicy.cs
namespace NexusCommerce.Pricing.Domain;

public sealed record PricedLine(Sku Sku, int Quantity, Money UnitPrice, Money LineTotal);

public static class PricingPolicy
{
    public static PricedLine PriceLine(PriceListEntry entry, Money? contractPrice, VolumeTier? tier, int quantity)
    {
        var unit = contractPrice ?? entry.ListPrice;              // 1. a contract price beats the list price
        if (tier is not null) unit *= tier.Discount.AsFactor;     // 2. the volume tier stacks on top
        unit = Money.Max(unit, entry.FloorPrice).Round();         // 3. never below the supplier's floor
        return new PricedLine(entry.Sku, quantity, unit, (unit * quantity).Round());
    }
}
```

The quote is an entity with a small lifecycle. It can expire, and once accepted it can't be accepted again:

```mermaid
stateDiagram-v2
  [*] --> Issued : QuoteAsync prices the lines
  Issued --> Accepted : payment approved
  Issued --> PaymentPending : payment outcome unknown
  PaymentPending --> Accepted : reconciliation finds approval
  PaymentPending --> Issued : reconciliation finds no charge
  Issued --> Declined : payment declined
  Issued --> Expired : 30 minutes pass
  Accepted --> [*]
  Expired --> [*]
  Declined --> [*]
```

```csharp
// src/Pricing.Domain/PriceQuote.cs
namespace NexusCommerce.Pricing.Domain;

public enum QuoteStatus { Issued, PaymentPending, Accepted, Declined, Expired }

public sealed class PriceQuote
{
    private readonly List<PricedLine> _lines = [];

    private PriceQuote() { }   // for EF Core

    public QuoteId Id { get; private set; }
    public BuyerId Buyer { get; private set; }
    public SupplierId Supplier { get; private set; }
    public Money Total { get; private set; } = Money.Zero("GBP");
    public DateTimeOffset ExpiresAt { get; private set; }
    public QuoteStatus Status { get; private set; }
    public string? PaymentReference { get; private set; }
    public IReadOnlyList<PricedLine> Lines => _lines;

    public static PriceQuote Issue(BuyerId buyer, SupplierId supplier, IReadOnlyList<PricedLine> lines,
                                   DateTimeOffset now, TimeSpan validFor)
    {
        if (lines.Count == 0) throw new DomainException("A quote needs at least one line.");
        var quote = new PriceQuote
        {
            Id = QuoteId.New(), Buyer = buyer, Supplier = supplier,
            Total = lines.Select(l => l.LineTotal).Aggregate((a, b) => a + b),
            ExpiresAt = now + validFor, Status = QuoteStatus.Issued,
        };
        quote._lines.AddRange(lines);
        return quote;
    }

    public bool IsExpired(DateTimeOffset now) => Status == QuoteStatus.Issued && now >= ExpiresAt;

    public void MarkAccepted(string paymentReference)
    {
        if (Status is not (QuoteStatus.Issued or QuoteStatus.PaymentPending))
            throw new DomainException($"Quote {Id.Value} is {Status} and can't be accepted.");
        (Status, PaymentReference) = (QuoteStatus.Accepted, paymentReference);
    }

    public void MarkPaymentPending() => Status = QuoteStatus.PaymentPending;
    public void MarkDeclined() => Status = QuoteStatus.Declined;
}
```

#### The use case and its ports

The application layer declares what it needs from the outside world, in its own words:

```csharp
// src/Pricing.Application/Ports/IPricingPorts.cs
namespace NexusCommerce.Pricing.Application.Ports;

public interface IPriceListRepository
{
    Task<PriceList?> GetForSupplierAsync(SupplierId supplier, CancellationToken ct);
}

public interface IContractPrices
{
    // One call for all SKUs: ports are designed around the use case, not around rows.
    Task<IReadOnlyDictionary<Sku, Money>> GetAsync(BuyerId buyer, IReadOnlyCollection<Sku> skus, CancellationToken ct);
}

public interface IPurchaseHistory
{
    Task<int> UnitsThisMonthAsync(BuyerId buyer, SupplierId supplier, DateTimeOffset now, CancellationToken ct);
}

public interface IQuoteRepository
{
    Task<PriceQuote?> GetAsync(QuoteId id, CancellationToken ct);
    void Add(PriceQuote quote);
    Task SaveChangesAsync(CancellationToken ct);
}
```

```csharp
// src/Pricing.Application/Results.cs
namespace NexusCommerce.Pricing.Application;

public sealed record QuoteRequest(BuyerId Buyer, SupplierId Supplier, IReadOnlyList<QuoteLineRequest> Lines);
public sealed record QuoteLineRequest(Sku Sku, int Quantity);

public abstract record QuoteResult
{
    public sealed record Issued(PriceQuote Quote) : QuoteResult;
    public sealed record Rejected(string Code, string Message) : QuoteResult;
}

public abstract record AcceptResult
{
    public sealed record Accepted(string PaymentReference) : AcceptResult;
    public sealed record PaymentPending : AcceptResult;
    public sealed record Declined(string Reason) : AcceptResult;
    public sealed record Expired : AcceptResult;
    public sealed record NotFound : AcceptResult;
}
```

```csharp
// src/Pricing.Application/PricingService.cs
namespace NexusCommerce.Pricing.Application;

public sealed class PricingService(
    IPriceListRepository priceLists,
    IContractPrices contracts,
    IPurchaseHistory history,
    IQuoteRepository quotes,
    IPaymentGateway payments,
    TimeProvider clock)
{
    private static readonly TimeSpan QuoteValidity = TimeSpan.FromMinutes(30);

    public async Task<QuoteResult> QuoteAsync(QuoteRequest request, CancellationToken ct)
    {
        if (request.Lines.Count == 0 || request.Lines.Any(l => l.Quantity <= 0))
            return new QuoteResult.Rejected("invalid-lines", "Every line needs a positive quantity.");

        var priceList = await priceLists.GetForSupplierAsync(request.Supplier, ct);
        if (priceList is null)
            return new QuoteResult.Rejected("unknown-supplier", "This supplier has no active price list.");

        var now = clock.GetUtcNow();
        var skus = request.Lines.Select(l => l.Sku).ToArray();
        var contractPrices = await contracts.GetAsync(request.Buyer, skus, ct);

        // Lavanya's rule: the tier is based on units this month INCLUDING this order.
        var units = await history.UnitsThisMonthAsync(request.Buyer, request.Supplier, now, ct)
                    + request.Lines.Sum(l => l.Quantity);
        var tier = priceList.TierFor(units);

        try
        {
            var lines = request.Lines
                .Select(l => PricingPolicy.PriceLine(
                    priceList.EntryFor(l.Sku),
                    contractPrices.TryGetValue(l.Sku, out var contract) ? contract : null,
                    tier,
                    l.Quantity))
                .ToList();

            var quote = PriceQuote.Issue(request.Buyer, request.Supplier, lines, now, QuoteValidity);
            quotes.Add(quote);
            await quotes.SaveChangesAsync(ct);
            return new QuoteResult.Issued(quote);
        }
        catch (UnknownSkuException ex)
        {
            return new QuoteResult.Rejected("unknown-sku", ex.Message);
        }
    }

    public async Task<AcceptResult> AcceptAsync(QuoteId id, string paymentMethodToken, CancellationToken ct)
    {
        var quote = await quotes.GetAsync(id, ct);
        if (quote is null) return new AcceptResult.NotFound();
        if (quote.IsExpired(clock.GetUtcNow())) return new AcceptResult.Expired();

        var authorisation = await payments.AuthoriseAsync(
            new PaymentRequest(quote.Id, quote.Buyer, quote.Total, paymentMethodToken,
                               IdempotencyKey: $"quote-{quote.Id.Value}"),   // same key on every retry
            ct);

        AcceptResult result;
        switch (authorisation)
        {
            case PaymentAuthorisation.Approved approved:
                quote.MarkAccepted(approved.Reference);
                result = new AcceptResult.Accepted(approved.Reference);
                break;
            case PaymentAuthorisation.Declined declined:
                quote.MarkDeclined();
                result = new AcceptResult.Declined(declined.Reason);
                break;
            default:   // Unknown: never guess. Reconciliation settles it.
                quote.MarkPaymentPending();
                result = new AcceptResult.PaymentPending();
                break;
        }

        await quotes.SaveChangesAsync(ct);
        return result;
    }
}
```

> **Aha!** Look at what `PricingService` depends on: five interfaces it owns, plus `TimeProvider`, the time abstraction built into .NET since version 8. No `DbContext`, no `HttpClient`, no PayRail. That's the whole trick, and it's why the tests below don't need a database.

> **Watch out!** "PayRail approved, then `SaveChangesAsync` failed" is still possible. The port hid the technology, not the distribution. NexusCommerce handles it with the same idempotency key (a retry of the accept returns PayRail's original authorisation) and a nightly reconciliation job that compares PayRail's authorisations with `PaymentPending` and `Issued` quotes. When the accept starts publishing events to other services, this becomes an outbox problem, covered in [Chapter 2](#dp-modular-monolith-ddd).

#### The EF Core adapter behind the repository port

The persistence adapter is `internal`. Nobody outside Infrastructure can even see it.

```csharp
// src/Pricing.Infrastructure/Persistence/PricingDbContext.cs  (shape: check mapping APIs against your EF Core version)
namespace NexusCommerce.Pricing.Infrastructure.Persistence;

internal sealed class PricingDbContext(DbContextOptions<PricingDbContext> options) : DbContext(options)
{
    public DbSet<PriceQuote> Quotes => Set<PriceQuote>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.HasDefaultSchema("pricing");

        b.Entity<PriceQuote>(q =>
        {
            q.ToTable("Quotes");
            q.HasKey(x => x.Id);
            q.Property(x => x.Id).HasConversion(id => id.Value, v => new QuoteId(v));
            q.Property(x => x.Buyer).HasConversion(id => id.Value, v => new BuyerId(v));
            q.Property(x => x.Supplier).HasConversion(id => id.Value, v => new SupplierId(v));
            q.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);

            q.OwnsOne(x => x.Total, m =>
            {
                m.Property(p => p.Amount).HasColumnName("TotalAmount").HasPrecision(19, 4);
                m.Property(p => p.Currency).HasColumnName("TotalCurrency").HasMaxLength(3);
            });

            // A quote's lines are an immutable snapshot, so one JSON column is enough.
            q.OwnsMany(x => x.Lines, line =>
            {
                line.ToJson();
                line.Property(l => l.Sku).HasConversion(s => s.Value, v => new Sku(v));
                line.OwnsOne(l => l.UnitPrice);
                line.OwnsOne(l => l.LineTotal);
            });
        });
    }
}
```

```csharp
// src/Pricing.Infrastructure/Persistence/EfQuoteRepository.cs
internal sealed class EfQuoteRepository(PricingDbContext db) : IQuoteRepository
{
    public Task<PriceQuote?> GetAsync(QuoteId id, CancellationToken ct) =>
        db.Quotes.SingleOrDefaultAsync(q => q.Id == id, ct);

    public void Add(PriceQuote quote) => db.Quotes.Add(quote);

    public Task SaveChangesAsync(CancellationToken ct) => db.SaveChangesAsync(ct);
}
```

The price list adapter is where the legacy tables go to die. The 412-line stored procedure is gone, but its **tables** stay for now, because the catalogue admin screens still write to them. The adapter reads the old shape and builds a clean domain object, so the old shape never reaches the domain:

```csharp
// src/Pricing.Infrastructure/Persistence/SqlPriceListRepository.cs
internal sealed class SqlPriceListRepository(PricingDbContext db) : IPriceListRepository
{
    public async Task<PriceList?> GetForSupplierAsync(SupplierId supplier, CancellationToken ct)
    {
        var rows = await db.Database.SqlQuery<EntryRow>($"""
            SELECT e.Sku, e.ListPrice, e.FloorPrice, s.CurrencyCode AS Currency
            FROM pricing.PriceListEntries e
            JOIN dbo.Suppliers s ON s.Id = e.SupplierId
            WHERE e.SupplierId = {supplier.Value} AND e.IsActive = 1
            """).ToListAsync(ct);
        if (rows.Count == 0) return null;

        var tiers = await db.Database.SqlQuery<TierRow>($"""
            SELECT MinUnits, DiscountPct FROM pricing.VolumeTiers WHERE SupplierId = {supplier.Value}
            """).ToListAsync(ct);

        var currency = rows[0].Currency;
        return PriceList.Create(
            supplier, currency,
            rows.Select(r => new PriceListEntry(new Sku(r.Sku), new Money(r.ListPrice, currency), new Money(r.FloorPrice, currency))),
            tiers.Select(t => new VolumeTier(t.MinUnits, new Percent(t.DiscountPct))));
    }

    private sealed class EntryRow { public string Sku { get; init; } = ""; public decimal ListPrice { get; init; }
                                    public decimal FloorPrice { get; init; } public string Currency { get; init; } = ""; }
    private sealed class TierRow  { public int MinUnits { get; init; } public decimal DiscountPct { get; init; } }
}
```

> **Aha!** This is the hexagonal pay-off at small scale. In year 1, these legacy tables move into a proper `pricing` schema owned by the Pricing module. Only this one adapter changes. In year 2, price lists move to Cosmos DB for the supplier portal. Again, one adapter.

Before deleting the stored procedure, Darshan ran both implementations side by side for a week on real traffic ("shadow mode") and compared every line. That's how the rounding bug in the war stories below was found **before** any buyer saw it.

> 🔗 **Deep dive:** Pinning legacy behaviour with characterisation tests before you change it (here, the 412-line stored procedure) is covered in [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change).

#### The driving adapter: minimal API endpoints

The endpoint's only jobs are HTTP concerns: read the buyer from the token, translate JSON to a request, translate the result to a status code.

```csharp
// src/NexusCommerce.Api/Pricing/ClaimsPrincipalExtensions.cs — a C# 14 extension property
public static class ClaimsPrincipalExtensions
{
    extension(ClaimsPrincipal user)
    {
        public BuyerId BuyerId =>
            new(Guid.Parse(user.FindFirstValue("buyer_id")
                ?? throw new InvalidOperationException("The token has no buyer_id claim.")));
    }
}
```

```csharp
// src/NexusCommerce.Api/Pricing/PricingEndpoints.cs
public static class PricingEndpoints
{
    public static IEndpointRouteBuilder MapPricing(this IEndpointRouteBuilder app)
    {
        var pricing = app.MapGroup("/pricing").RequireAuthorization("buyer");

        pricing.MapPost("/quotes", async (QuoteRequestDto dto, ClaimsPrincipal user,
                                          PricingService service, CancellationToken ct) =>
        {
            var request = new QuoteRequest(
                user.BuyerId,                                   // from the token, never from the body
                new SupplierId(dto.SupplierId),
                dto.Lines.Select(l => new QuoteLineRequest(new Sku(l.Sku), l.Quantity)).ToList());

            var result = await service.QuoteAsync(request, ct);
            return result switch
            {
                QuoteResult.Issued issued => Results.Created($"/pricing/quotes/{issued.Quote.Id.Value}",
                                                             QuoteDto.From(issued.Quote)),
                QuoteResult.Rejected r    => Results.Problem(title: r.Code, detail: r.Message, statusCode: 422),
                _ => Results.Problem(statusCode: 500),
            };
        });

        pricing.MapPost("/quotes/{id:guid}/accept", async (Guid id, AcceptDto dto,
                                                           PricingService service, CancellationToken ct) =>
        {
            var result = await service.AcceptAsync(new QuoteId(id), dto.PaymentMethodToken, ct);
            return result switch
            {
                AcceptResult.Accepted a      => Results.Ok(new { status = "accepted", a.PaymentReference }),
                AcceptResult.PaymentPending  => Results.Accepted($"/pricing/quotes/{id}", new { status = "pending" }),
                AcceptResult.Declined d      => Results.Problem(title: "payment-declined", detail: d.Reason, statusCode: 402),
                AcceptResult.Expired         => Results.Problem(title: "quote-expired", statusCode: 409),
                AcceptResult.NotFound        => Results.NotFound(),
                _ => Results.Problem(statusCode: 500),
            };
        });

        return app;
    }
}

public sealed record QuoteRequestDto(Guid SupplierId, List<QuoteLineDto> Lines);
public sealed record QuoteLineDto(string Sku, int Quantity);
public sealed record AcceptDto(string PaymentMethodToken);
```

> **Watch out!** A real `AcceptAsync` must also check that the quote belongs to the caller's buyer. It's left out above to keep the example short, and it's exactly the kind of check that's easy to unit-test now that the use case has no infrastructure.

#### The composition root

`Program.cs` is the only place that knows every concrete type. That's deliberate: it's the one spot where the whole graph is wired.

```csharp
// src/NexusCommerce.Api/Program.cs
using Azure.Identity;

var builder = WebApplication.CreateBuilder(args);

// 1. Secrets from Key Vault through the app's managed identity. No passwords in config.
if (builder.Configuration["KeyVault:Uri"] is { Length: > 0 } vaultUri)
    builder.Configuration.AddAzureKeyVault(new Uri(vaultUri), new DefaultAzureCredential());

// 2. Telemetry to Application Insights through OpenTelemetry.
builder.Services.AddOpenTelemetry().UseAzureMonitor();

// 3. The pricing module: use cases, then adapters.
builder.Services.AddScoped<PricingService>();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddPricingInfrastructure(builder.Configuration);

// 4. The layered bits stay layered.
builder.Services.AddDbContext<AdminDbContext>(o => o.UseSqlServer(builder.Configuration.GetConnectionString("Nexus")));
builder.Services.AddScoped<SupplierAdminService>();

builder.Services.AddAuthentication().AddJwtBearer();
builder.Services.AddAuthorizationBuilder()
    .AddPolicy("buyer", p => p.RequireClaim("buyer_id"))
    .AddPolicy("ops-staff", p => p.RequireRole("Ops"));
builder.Services.AddProblemDetails();
builder.Services.AddHealthChecks().AddDbContextCheck<AdminDbContext>();

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
app.MapPricing();
app.MapSupplierAdmin();
app.MapHealthChecks("/healthz");
app.Run();
```

```csharp
// src/Pricing.Infrastructure/PricingInfrastructureModule.cs
public static class PricingInfrastructureModule
{
    public static IServiceCollection AddPricingInfrastructure(this IServiceCollection services, IConfiguration config)
    {
        // EF Core 9 and later also offer UseAzureSql; UseSqlServer works for Azure SQL too.
        services.AddDbContext<PricingDbContext>(o =>
            o.UseSqlServer(config.GetConnectionString("Nexus"),
                sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "pricing")));

        services.AddScoped<IQuoteRepository, EfQuoteRepository>();
        services.AddScoped<IPriceListRepository, SqlPriceListRepository>();
        services.AddScoped<IContractPrices, SqlContractPrices>();
        services.AddScoped<IPurchaseHistory, SqlPurchaseHistory>();
        services.AddPayRail(config);
        return services;
    }
}
```

The connection string carries no password. The app's managed identity is a database user:

```text
Server=tcp:sql-nexus-prod.database.windows.net,1433;Database=nexus;Authentication=Active Directory Default;Encrypt=True;
```

```sql
-- Run once by a Microsoft Entra admin of the Azure SQL server
CREATE USER [ca-nexus-api] FROM EXTERNAL PROVIDER;   -- the container app's managed identity
GRANT SELECT, INSERT, UPDATE ON SCHEMA::pricing TO [ca-nexus-api];
GRANT SELECT ON SCHEMA::dbo TO [ca-nexus-api];         -- legacy tables, read-only, until year 1
```

#### Unit tests without a database

This is what Lavanya was promised. The volume tier, the floor clamp and the rounding are all tested in plain xUnit, in milliseconds:

```csharp
// tests/Pricing.Domain.Tests/PricingPolicyTests.cs
public class PricingPolicyTests
{
    private static Money Gbp(decimal amount) => new(amount, "GBP");

    private static readonly PriceListEntry TradeEmulsion =
        new(new Sku("PRN-EMUL-10L"), ListPrice: Gbp(27.00m), FloorPrice: Gbp(23.80m));

    private static readonly VolumeTier FourPercentAt500 = new(500, new Percent(4m));

    [Fact]
    public void Contract_price_beats_list_price()
    {
        var line = PricingPolicy.PriceLine(TradeEmulsion, contractPrice: Gbp(25.00m), tier: null, quantity: 10);
        Assert.Equal(Gbp(25.00m), line.UnitPrice);
    }

    [Fact]
    public void Volume_tier_stacks_on_the_contract_price()
    {
        var line = PricingPolicy.PriceLine(TradeEmulsion, Gbp(25.00m), FourPercentAt500, quantity: 600);
        Assert.Equal(Gbp(24.00m), line.UnitPrice);   // 25.00 less 4%
    }

    [Fact]
    public void Price_never_drops_below_the_supplier_floor()
    {
        // The month-2 bug: 24.50 less 4% is 23.52, below Prerna's floor of 23.80.
        var line = PricingPolicy.PriceLine(TradeEmulsion, Gbp(24.50m), FourPercentAt500, quantity: 600);
        Assert.Equal(Gbp(23.80m), line.UnitPrice);
    }

    [Theory]
    [InlineData(10.125, 10.13)]   // half away from zero, like the old T-SQL ROUND
    [InlineData(10.135, 10.14)]
    public void Rounding_matches_the_legacy_engine(decimal raw, decimal expected) =>
        Assert.Equal(Gbp(expected), Gbp(raw).Round());
}
```

```csharp
// tests/Pricing.Application.Tests/AcceptQuoteTests.cs
public class AcceptQuoteTests
{
    private readonly FakePaymentGateway _payments = new();
    private readonly InMemoryQuoteRepository _quotes = new();
    private readonly FakeTimeProvider _clock = new();   // Microsoft.Extensions.TimeProvider.Testing

    private PricingService CreateSut() => new(
        new InMemoryPriceLists(TestData.PrernaPaints), new NoContractPrices(),
        new FixedPurchaseHistory(units: 0), _quotes, _payments, _clock);

    [Fact]
    public async Task An_expired_quote_never_reaches_PayRail()
    {
        var sut = CreateSut();
        var issued = (QuoteResult.Issued)await sut.QuoteAsync(TestData.TenTins, CancellationToken.None);

        _clock.Advance(TimeSpan.FromMinutes(31));
        var result = await sut.AcceptAsync(issued.Quote.Id, "pm_tok_test", CancellationToken.None);

        Assert.IsType<AcceptResult.Expired>(result);
        Assert.Empty(_payments.Requests);
    }

    [Fact]
    public async Task A_payment_timeout_leaves_the_quote_pending_not_declined()
    {
        var sut = CreateSut();
        var issued = (QuoteResult.Issued)await sut.QuoteAsync(TestData.TenTins, CancellationToken.None);
        _payments.Responses.Enqueue(new PaymentAuthorisation.Unknown("HttpRequestException"));

        var result = await sut.AcceptAsync(issued.Quote.Id, "pm_tok_test", CancellationToken.None);

        Assert.IsType<AcceptResult.PaymentPending>(result);
        Assert.Equal(QuoteStatus.PaymentPending, _quotes.Saved.Single().Status);
        Assert.Equal($"quote-{issued.Quote.Id.Value}", _payments.Requests.Single().IdempotencyKey);
    }
}
```

The in-memory doubles in `Pricing.TestDoubles` are a few lines each: a dictionary or a list behind the port, plus a `Saved` property so tests can inspect what the use case persisted.

The month-2 suite needed SQL Server and took 11 minutes. The new pricing suite has 140 tests and runs in **under two seconds** on a laptop. A handful of integration tests still run the EF Core adapter against a real Azure SQL-compatible database in CI, because adapters need testing too, just far less often.

#### Architecture tests that enforce the dependency rule

Project references stop the Domain project from referencing EF Core. They don't stop someone adding a PayRail `using` to a use case "just for a quick fix", because Application could gain a package reference in one line. The build has to say no:

```csharp
// tests/Architecture.Tests/DependencyRuleTests.cs
using NetArchTest.Rules;

public class DependencyRuleTests
{
    private static readonly Assembly Domain         = typeof(PriceQuote).Assembly;
    private static readonly Assembly Application    = typeof(PricingService).Assembly;
    private static readonly Assembly Infrastructure = typeof(PricingInfrastructureModule).Assembly;
    private static readonly Assembly Api            = typeof(PricingEndpoints).Assembly;

    [Fact]
    public void Domain_depends_on_nothing_outside_the_base_class_library() =>
        AssertPasses(Types.InAssembly(Domain).ShouldNot().HaveDependencyOnAny(
            "NexusCommerce.Pricing.Application", "NexusCommerce.Pricing.Infrastructure",
            "Microsoft.EntityFrameworkCore", "Microsoft.AspNetCore", "PayRail.Sdk", "Azure"));

    [Fact]
    public void Application_does_not_know_about_adapters_or_frameworks() =>
        AssertPasses(Types.InAssembly(Application).ShouldNot().HaveDependencyOnAny(
            "NexusCommerce.Pricing.Infrastructure", "Microsoft.EntityFrameworkCore",
            "Microsoft.AspNetCore", "PayRail.Sdk"));

    [Fact]
    public void Only_the_PayRail_adapter_touches_the_PayRail_SDK() =>
        AssertPasses(Types.InAssemblies([Domain, Application, Infrastructure, Api])
            .That().DoNotResideInNamespace("NexusCommerce.Pricing.Infrastructure.PayRail")
            .ShouldNot().HaveDependencyOn("PayRail.Sdk"));

    [Fact]
    public void Adapters_are_internal() =>
        AssertPasses(Types.InAssembly(Infrastructure)
            .That().ImplementInterface(typeof(IPaymentGateway))
            .Or().ImplementInterface(typeof(IQuoteRepository))
            .Should().NotBePublic());

    private static void AssertPasses(ConditionList rule)
    {
        var result = rule.GetResult();
        Assert.True(result.IsSuccessful,
            "Dependency rule broken by: " + string.Join(", ", result.FailingTypeNames ?? []));
    }
}
```

> 🔗 **Deep dive:** Architecture tests for **module** boundaries (Ordering may only use Catalog's contracts) are introduced in [Services · Ch 2 · Breaking the monolith — Step 2: enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests). The tests above guard **layer** boundaries inside one module; [Chapter 2](#dp-modular-monolith-ddd) combines both.

#### Deploying it: Container Apps or App Service, Azure SQL and Key Vault

The architecture inside the container doesn't change the hosting. NexusCommerce runs the whole monolith, clean pricing core and layered admin screens alike, as **one container**:

```mermaid
flowchart LR
  buyer["Buyer app and supplier portal"]
  ca["Container Apps<br/>nexus-api, one image"]
  sql["Azure SQL Database<br/>pricing and dbo schemas"]
  kv["Key Vault<br/>PayRail API key"]
  ai["Application Insights"]
  payrail["PayRail API<br/>external"]
  buyer -->|"HTTPS"| ca
  ca -->|"managed identity"| sql
  ca -->|"managed identity"| kv
  ca -->|"OpenTelemetry"| ai
  ca -->|"PayRail adapter only"| payrail
```

On Container Apps, the PayRail key is a container app secret that **references** Key Vault, so rotating it in Key Vault doesn't need a new image:

```bicep
// infra/nexus-api.bicep (excerpt; check the API version you deploy with)
resource api 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-nexus-api'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    managedEnvironmentId: env.id
    configuration: {
      ingress: { external: true, targetPort: 8080 }
      secrets: [
        {
          name: 'payrail-api-key'
          keyVaultUrl: '${keyVault.properties.vaultUri}secrets/PayRail--ApiKey'
          identity: 'system'
        }
      ]
    }
    template: {
      containers: [
        {
          name: 'api'
          image: '${acrLoginServer}/nexus-api:${imageTag}'
          env: [
            { name: 'PayRail__ApiKey', secretRef: 'payrail-api-key' }
            { name: 'PayRail__BaseUrl', value: payRailBaseUrl }
            { name: 'ConnectionStrings__Nexus', value: sqlConnectionString }   // no password inside
          ]
          probes: [
            { type: 'Readiness', httpGet: { path: '/healthz', port: 8080 } }
          ]
        }
      ]
      scale: { minReplicas: 2, maxReplicas: 10 }
    }
  }
}
```

Two things to set up outside this file: grant the app's identity the *Key Vault Secrets User* role on the vault, and create its Azure SQL user as shown earlier. Then remove the `AddAzureKeyVault` call from `Program.cs` if you go this route; you only need one of the two mechanisms.

On **App Service**, the same idea is an app setting whose value is a Key Vault reference, `@Microsoft.KeyVault(SecretUri=https://kv-nexus-prod.vault.azure.net/secrets/PayRail--ApiKey/)`, resolved with the app's managed identity. Use deployment slots for zero-downtime releases.

> 🔗 **Deep dive:** Choosing between App Service and Container Apps is covered in [Services · Ch 8 · Where do services live? — 3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment), and managed identities in [Services · Ch 10 · Security, secrets and governance — Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

**What changed, in numbers.** Lavanya's next rule, a "first order from a new supplier gets free delivery" flag, took **two days** including review. The PayRail v7 upgrade in year 1 changed **three files** in one folder. And Himani got her answer: "The 4% discount cost three weeks because it lived in the database. Now it lives in nine lines of C# with tests."

## How these patterns combine

The three patterns aren't rivals you pick between once. A healthy codebase uses **several at once**, chosen per area, and they compose cleanly with the patterns in later chapters.

```mermaid
flowchart TB
  subgraph APP["One deployable: nexus-api"]
    subgraph RICH["Rich core: Pricing"]
      cl["Clean architecture<br/>entities and use cases"]
      hx["Hexagonal ports<br/>payments, prices, history"]
      cl --> hx
    end
    subgraph THIN["Thin areas"]
      ly["Layered CRUD<br/>supplier admin"]
      rp["Direct SQL views<br/>reports"]
    end
  end
  hx -->|"PayRail adapter is a small ACL"| acl["Chapter 6<br/>anti-corruption layer for LedgerPro"]
  hx -->|"network adapters get resilience"| res["Chapter 9<br/>circuit breaker, timeout, retry"]
  rp -->|"read side grows up"| cq["Chapter 4<br/>CQRS read models"]
  APP -->|"each area becomes a module"| mm["Chapter 2<br/>modular monolith and DDD"]
```

How they fit together:

- **Clean plus hexagonal is the default for a rich core.** Clean gives you the inner layering (entities, use cases). Hexagonal gives you the vocabulary for the edges (driving vs driven ports, adapters, fakes).
- **Layered sits alongside, not underneath.** The supplier admin screens and reports stay simple in the same deployable. Mixing styles per area is a sign of judgement, not inconsistency.
- **Driven adapters are where later patterns attach.** The PayRail adapter grows a resilience pipeline ([Chapter 9](#dp-resilience)); the LedgerPro adapter grows into an anti-corruption layer ([Chapter 6](#dp-strangler-acl)); a repository adapter can switch from SQL to Cosmos DB ([Chapter 5](#dp-sharding-index-static)).
- **Reads can bypass the domain entirely.** Once the reporting views struggle, they become CQRS read models ([Chapter 4](#dp-cqrs-event-sourcing)), and those never needed entities in the first place.
- **Each module picks its own internal style.** In [Chapter 2](#dp-modular-monolith-ddd), Pricing and Orders are clean, while Supplier Onboarding stays layered, inside one modular monolith.

> **Aha!** The architecture of a system isn't one style. It's a **map** of which style applies where, and why. Write that map down. The quadrant chart above, pinned to the wiki, saved NexusCommerce from two "let's make everything clean" proposals in year 1.

## Production guardrails

- [ ] Each module or area has a written decision: layered, hexagonal or clean, and **why**.
- [ ] Domain projects have **no package references** except, at most, tiny utility libraries.
- [ ] Every vendor SDK is referenced from **exactly one adapter folder**, enforced by an architecture test.
- [ ] Ports speak the application's language: domain types in, application-owned result types out. No vendor types.
- [ ] Network-backed ports return an explicit **unknown** outcome, and the use case never guesses.
- [ ] Every outbound call carries an **idempotency key** if the remote side supports one, and retries are disabled where it doesn't.
- [ ] Ports are designed around use cases, with batch calls instead of per-row calls.
- [ ] Fakes exist for every driven port used in use-case tests, and integration tests cover each real adapter.
- [ ] Architecture tests run in CI and **fail the build** on a dependency-rule violation.
- [ ] Mapping is hand-written and lives at the boundary; no runtime "magic" mapping in the domain.
- [ ] CRUD and reporting areas are **allowed** to stay simple, and reviewers don't demand ceremony there.
- [ ] Secrets come from Key Vault through a managed identity; database connections use Entra authentication, not passwords.
- [ ] Before deleting legacy logic (stored procedures), run old and new side by side and compare outputs.

## War stories

> **Production war story: the penny that wasn't.** During the week of shadow mode, Darshan's comparison job flagged **0.3% of quote lines** where the new engine differed from the stored procedure by exactly one penny. The cause: .NET's `Math.Round` and `decimal.Round` default to **banker's rounding** (round half to even), while T-SQL's `ROUND` rounds half away from zero. A line at £10.125 became £10.12 in C# and £10.13 in SQL. Neither is wrong, but suppliers' contracts were written against the old behaviour. The fix was one explicit `MidpointRounding.AwayFromZero` in `Money.Round()` and a test named after the bug. **Lesson:** when you move rules out of a database, move the rounding rules too, and write them down.

> **Production war story: the port that leaked.** The first version of `IPaymentGateway` returned `PayRail.Sdk.PaymentIntent` "to save mapping code". It survived review because it lived in the right folder. When PayRail v7 renamed `PaymentIntent.Status` values, **17 files** in the application layer failed to compile, almost as bad as the original 40. The port was rewritten with the three-outcome `PaymentAuthorisation`, and the `Only_the_PayRail_adapter_touches_the_PayRail_SDK` architecture test was added the same afternoon. **Lesson:** a port that exposes vendor types is just a longer path to the vendor.

> **Production war story: nine projects for a notes field.** The supplier notes feature described in the boundaries section is a pattern seen across the industry: clean architecture templates applied to CRUD. The cost isn't the initial build; it's every change afterwards, and the onboarding time for each new developer who has to learn where things go. NexusCommerce now has a lightweight rule in its pull request template: "If this feature has no business rule beyond validation, it doesn't get its own Domain project."

## Interview corner

1. **What's the difference between layered and hexagonal architecture?** In layered architecture, dependencies point down towards the data layer, so business logic depends on persistence. In hexagonal architecture, there's only inside and outside: the application defines ports in its own language and adapters on the outside implement them, so the business logic depends on nothing. Practice the follow-ups in [Interview bank · Junior and mid-level](#dp-interview-junior).
2. **What's a driving port vs a driven port? Give an example of each.** A driving (primary) port is how the outside world asks the application to do something, such as a `QuoteAsync` use case called by an HTTP endpoint or a test. A driven (secondary) port is something the application needs from outside, such as `IPaymentGateway` implemented by a PayRail adapter. Driving adapters call the core; the core calls driven ports.
3. **When would you NOT use clean architecture?** For CRUD screens, reporting, prototypes and small internal tools, where there are no real business rules to protect. The project count, mapping and indirection cost more than they save. A good answer names the anaemic-domain trap and says you can mix styles per module. See [Interview bank · Senior](#dp-interview-senior).
4. **A payment provider's SDK upgrade touches 40 files. How do you fix the architecture, not just the upgrade?** Introduce a driven port in business language with an application-owned result type (including an "unknown" outcome), move all SDK use into one adapter, add an architecture test that only that adapter may reference the SDK, and migrate call sites behind the port before the upgrade, so the upgrade itself becomes a one-folder change.
5. **How do ports and adapters relate to microservices?** The same port can be backed by an in-process adapter now and a network adapter later, so the core doesn't change when a module becomes a service. But the port's contract must already be network-honest: idempotency, timeouts and unknown outcomes. That design judgement is a classic principal-level question in [Interview bank · Principal and architect](#dp-interview-principal).

## Key takeaways

- All three styles are about **dependency direction**. Layered points at the database; hexagonal and clean point at the business rules.
- **Hexagonal** gives you the vocabulary for the edges: driving and driven ports, adapters and fakes. **Clean** gives you the inner layering: entities and use cases, and the dependency rule. **Onion** is the same family.
- A port must speak the **application's** language. A port that returns vendor types protects nothing.
- Design network-backed ports for the network from day one: idempotency keys and an explicit **unknown** outcome.
- Clean architecture pays off for **rich, volatile, long-lived** rules. It's a tax on CRUD, reporting and prototypes, and nine projects for a notes field is a real anti-pattern.
- Mixing styles in one codebase is good architecture when each choice is deliberate and written down.
- Enforce the rule in the **build** with project references and NetArchTest, not in a wiki.
- Hosting is orthogonal: the same clean module runs on Container Apps or App Service, with Azure SQL and Key Vault through managed identity.
- Next: turn each area into a strictly bounded module with its own model of "Customer" in [Chapter 2](#dp-modular-monolith-ddd). For the whole track at a glance, see the [pattern boundaries cheat sheet](#dp-cheatsheet) and [the NexusCommerce story](#dp-story).

## Sources

- Alistair Cockburn, "Hexagonal architecture" (2005): https://alistair.cockburn.us/hexagonal-architecture/
- Robert C. Martin, "The Clean Architecture" (2012): https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html
- Robert C. Martin, *Clean Architecture: A Craftsman's Guide to Software Structure and Design* (Prentice Hall, 2017).
- Jeffrey Palermo, "The Onion Architecture: part 1" (2008): https://jeffreypalermo.com/2008/07/the-onion-architecture-part-1/
- Martin Fowler, "PresentationDomainDataLayering": https://martinfowler.com/bliki/PresentationDomainDataLayering.html
- Martin Fowler, "AnemicDomainModel": https://martinfowler.com/bliki/AnemicDomainModel.html
- Martin Fowler, *Patterns of Enterprise Application Architecture* (Addison-Wesley, 2002).
- Mark Richards, *Software Architecture Patterns* (O'Reilly), on layered architecture and the architecture sinkhole anti-pattern: https://www.oreilly.com/library/view/software-architecture-patterns/9781491971437/
- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* (Addison-Wesley, 2003).
- Microsoft Learn, "Common web application architectures" (clean architecture in ASP.NET Core): https://learn.microsoft.com/dotnet/architecture/modern-web-apps-azure/common-web-application-architectures
- Azure Architecture Center, "N-tier architecture style": https://learn.microsoft.com/azure/architecture/guide/architecture-styles/n-tier
- Azure Architecture Center, Cloud Design Patterns catalogue: https://learn.microsoft.com/azure/architecture/patterns/
- Microsoft Learn, "Azure Key Vault configuration provider in ASP.NET Core": https://learn.microsoft.com/aspnet/core/security/key-vault-configuration
- Microsoft Learn, "Manage secrets in Azure Container Apps": https://learn.microsoft.com/azure/container-apps/manage-secrets
- Microsoft Learn, "Build resilient HTTP apps" (Microsoft.Extensions.Http.Resilience): https://learn.microsoft.com/dotnet/core/resilience/http-resilience
- Microsoft Learn, EF Core documentation (owned types, JSON columns and complex types): https://learn.microsoft.com/ef/core/
- NetArchTest: https://github.com/BenMorris/NetArchTest
