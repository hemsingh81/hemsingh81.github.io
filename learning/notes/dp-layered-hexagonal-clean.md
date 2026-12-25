---
title: Chapter 1 · Layered vs hexagonal vs clean architecture
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce moved its pricing rules out of stored procedures, EF entities and SDK calls. It compares layered, hexagonal and clean architecture, with strict limits on when each helps and when simple CRUD is better.
---

"Why does a 4% discount cost us three weeks?" the CFO asks. The room is full of good engineers, and nobody has a short answer. After this chapter, you have one. You can also choose between three ways to arrange the code inside one application, and say when the simplest one is enough.

## Learning objectives

After reading this page, you'll be able to:

- Compare layered, hexagonal and clean architecture by the direction of dependencies
- Choose a style for each area of an application
- Explain ports and adapters, and design a port that hides vendor types
- Recognise when simple CRUD is the better choice
- Enforce the dependency rule in the build

## In short

All three styles answer one question: **which way do your dependencies point?** A dependency means "this code needs that thing to work". For example, a price rule in a stored procedure can't run without SQL Server.

- Layered architecture points dependencies down, towards the database.
- Hexagonal and clean architecture point them **inwards**, towards the business rules.

With the second way, you can replace the database, the web framework and the PayRail SDK. This change helps NexusCommerce's pricing engine a lot. It helps its supplier admin screens very little. The main skill is knowing the difference.

## Words you need

| Word | Simple meaning |
|---|---|
| Dependency | Code A needs code B to work |
| CRUD | Create, read, update and delete: simple data screens |
| Layer | A group of code with one job |
| Tier | A separate machine or deployment that runs part of the app |
| Domain | The business area and its rules |
| Persistence | Saving data, usually in a database |
| SDK | A code library from a vendor, used to call their service |
| Interface | A list of methods that a class promises to provide |
| Port | An interface that the core owns, for talking to the outside |
| Adapter | Code that connects a port to a real technology |
| Use case | One thing a user wants to do, written as one class |
| DTO | A plain object used only to carry data |
| EF Core | The .NET library that turns C# objects into database rows |
| Stored procedure | Program code that lives and runs inside the database |

## The architectural crisis

One buyer wants a lower price for big orders. It sounds like a small wish. Follow it through the code.

It is **month 2**. NexusCommerce has eleven paying buyers, about 300 suppliers, and one ASP.NET Core app that uses one Azure SQL database. The team built it quickly, and that was correct. Nobody is sorry about the speed. Everybody is starting to be sorry about the structure.

**Monday, 09:05.** Divya, head of product, walks over with a printed page. She is the only person in the company who can explain wholesale pricing without notes.

"Mary's chain wants a volume tier (a lower price for buying a lot)," she says. Mary is the buying manager at the national hardware-store chain. It is already NexusCommerce's biggest buyer.

"If they buy **500 or more units** from one supplier in a calendar month, they get **4% off**. This comes on top of their contract price. But the price can **never** go below the supplier's floor price (lowest allowed price). Geeta would kill us."

Geeta runs a small paint supplier on the platform. Her floor price is the lowest she'll sell a tin for, and it's in her contract.

Amit, the lead .NET engineer, nods. "A couple of days."

It takes **three weeks**.

**Monday, 11:30.** Amit looks for the code that calculates prices. He finds it in three places:

1. `pricing.usp_CalculateLinePrice`, a stored procedure with **412 lines** of T-SQL. It applies contract prices, a promotion table and a "special customer" flag. Nobody remembers adding the flag.
2. `ProductEntity`, an Entity Framework (EF) Core class. Its `[NotMapped] EffectivePrice` property calculates a different price for the catalogue page.
3. `CheckoutController`. An `if` statement there applies promo codes **after** the stored procedure runs.

In **two** rare cases, the three places give different answers.

**Tuesday, 14:20.** PayRail, the payments provider, sends an email. SDK version 5 is deprecated (being retired). It stops working at the end of the quarter. Version 6 renames `ChargeRequest` to `PaymentIntentRequest`. It also splits `PayRailException` into three exception types.

Amit searches the code. PayRail types appear in **40 files**: controllers, a background job, an email template helper, and even the `OrderEntity` class. That class has a property of type `PayRail.Sdk.ChargeStatus`. This is not a simple upgrade. It is a big operation.

**Thursday, 10:00.** Amit writes his first test for the volume tier. To test a 4% discount, he needs SQL Server running, because the discount is in a stored procedure. The test needs a supplier row, a price list, a contract, a buyer and last month's orders.

It takes **11 minutes** in CI (the automatic build server). It fails one time in five, because two test classes add the same supplier.

**Week 3, Friday, 16:40.** Geeta calls. Her weekly payment report shows **3,400 tins** of trade emulsion (paint) sold to Mary's chain at **£23.52**. Her floor is **£23.80**. The stored procedure applied the new tier **after** the floor check, not before it. She lost money on every tin for two days.

**Week 3, Monday, 09:00.** The team meets to look back at what happened. Seema, the CFO, asks the question that everyone has in mind:

"Why does a 4% discount cost us three weeks of engineering and a refund to a supplier?"

Vikram, the CTO, speaks before anyone can suggest the obvious thing. "Nobody is rewriting anything. I have seen rewrites. They take a year and release nothing."

You go to the whiteboard and draw what Amit found. You draw one arrow for every "this code needs that thing to work".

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

"Every arrow ends at a **detail**," you say. "The database. The payment SDK. The rules depend on the technical parts. That is why a tier change needs a database, and an SDK upgrade changes 40 files. The arrows must point the other way. The technical parts should depend on the rules."

Divya looks worried. "What does that mean for my volume tiers?"

"It means the next one takes two days. And Amit tests it in one second, without a database."

This chapter shows how you got there. It also shows where you chose **not** to do this work. That is just as important.

> 🔗 **Deep dive:** A tidy monolith slowly becomes a mess, one sensible shortcut at a time. To read how, see [Services · Ch 1 · The humble monolith — The big ball of mud](#services-monolith/h-the-big-ball-of-mud). Here we look at the structure patterns that stop it.

## Pattern: Layered (N-tier) architecture

This is the first and most common style. Code is cut into layers, and each layer uses the ones below it. Learn it first, because the next two styles change its main weakness.

### The core mechanics

**Layered architecture** cuts an application into horizontal slices. Each slice has one job. The classic version has three or four:

- **Presentation**: controllers, pages, API endpoints. It turns HTTP requests into method calls.
- **Business logic** (often called the service layer or application layer): the rules.
- **Data access**: repositories or data access objects that read and write the database.
- **Database**: tables, views, sometimes stored procedures.

Each layer may call only layers **below** it. There are two styles:

- **Strict** (closed): a layer may call only the layer directly below.
- **Relaxed** (open): a layer may skip layers. For example, a controller can read straight from data access for a simple lookup.

People often mix up two words:

- A **layer** is a logical group of code.
- A **tier** is a physical deployment boundary, such as a separate server.

In the past, "N-tier" meant layers on separate machines: web servers, application servers, database servers. You can have four layers in one tier. NexusCommerce had this.

> **Aha!** Think of a restaurant. The waiter (presentation) takes the order. The kitchen (business logic) cooks. The food store (data access) keeps the ingredients. The waiter never goes into the food store. This separation is really useful.
>
> But look closely at the kitchen. The chef's recipes talk about the shelves in the food store: "Take the third jar from the left on shelf B." If you move things in the store, every recipe breaks. This is the fault in classic layering: **the business layer depends on the data layer.**

This is how a request moves through the layers, step by step:

1. The presentation layer receives a request and checks its form (is the quantity a number?).
2. It calls a business service and passes simple data.
3. The business service loads what it needs by calling the data access layer.
4. The data access layer runs SQL and returns entities. These are usually classes shaped like tables.
5. The business service applies rules to those entities. Then it asks the data layer to save the changes.
6. Results travel back up. The presentation layer turns them into a response.
7. Nothing ever calls **upwards**. The database does not know that the business layer exists.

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

Look at where the arrows end. **In the end, everything depends on the database.** The business layer uses the data layer's types: `ProductEntity`, `OrderEntity`. That is why NexusCommerce's `OrderEntity` could hold a `PayRail.Sdk.ChargeStatus`. Nothing in the structure says it should not.

This is how it looked in month 2. It is real code from the crisis, made a little shorter:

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

You can see every problem from the crisis in twenty lines. Pricing is in the database, and a rule is in the controller. The SDK is everywhere, and vendor types are in the entity.

> **Watch out!** None of this is "wrong" for a two-month-old start-up. Using layers was not the mistake. The mistake was where pricing lived. Pricing is the **most valuable and most often changed** code in the company. It was at the bottom, inside the database, where it is hardest to change and test.

### Pattern boundaries

Layered architecture is the most common structure in the world, for good reasons. It is simple, everyone knows it, and every framework template starts with it. But after three hard weeks, Amit wants to get rid of all of it.

"So we rebuild the supplier screens too?" he asks.

"Which rules are in them?"

Amit looks. "A name, an address, and a file to upload."

"Then leave them alone."

The table asks the same question about other parts of a system:

| Architectural trigger | Layered fits? | Why |
|---|---|---|
| Forms over data: create, read, update, delete (CRUD) screens | **Yes** | The "business logic" is only input checking. More structure is wasted work. |
| Reporting and dashboards | **Yes** | Reads, projections (reshaped data), SQL views. There are no rules to protect. |
| An internal admin tool with a short life | **Yes** | Speed matters more than being able to replace parts. |
| Rich rules that change often (pricing, credit) | **No** | Rules become tied to tables, and tests need a database. |
| Three or more outside systems (PayRail, TaxCalc, ShipWise) | **No** | Vendor types spread up through every layer. |
| More than one way in (HTTP, queue consumers, batch jobs) | **Weak** | Business logic tends to sit in controllers and gets copied into jobs. |
| Long-lived core domain, many teams | **No** | Every feature touches every layer, so teams get in each other's way. |

**When to use it:**

- The app is mostly CRUD. NexusCommerce's **supplier onboarding admin screens** (create a supplier, upload documents, approve) are still layered today.
- The app is mainly reports that read data. Rahul's supplier sales reports read SQL views through a thin layer.
- The team is small, the domain is simple, and the code will be replaced or rarely changed.

**When NOT to use it:**

- When business rules are the product. Pricing, credit limits and contract terms are what makes NexusCommerce better than others.
- When you need to test those rules quickly and often, without infrastructure (databases, servers).
- When a vendor SDK change would spread through several layers.

**Hard boundaries and trade-offs:**

- **Everything pulls towards the database.** Because everything depends downwards, the data model becomes the domain model. People design tables first, and the rules bend to fit them.
- **The sinkhole anti-pattern.** Mark Richards gave it this name. Requests pass through every layer with no logic at all, only forwarding calls. For example, "show this supplier" goes through four layers, and each one only says "next, please". A little is normal. If most requests are like this, the layers are not useful. His rough rule: about 20% such requests is acceptable. Much more suggests layering is wrong for the app.
- **Shotgun surgery** (one change forces edits in many places). Layers are horizontal, but features are vertical. To add a field to "volume tier", you edit a controller, a DTO, a service, a repository, an entity and a migration, in five folders.
- **The anaemic domain model** (objects with data but no behaviour). Entities become bags of properties. "Services" become long scripts that change them. Martin Fowler calls this an anti-pattern. You pay the cost of an object model and get none of its benefits.
- **Stored procedures as the bottom layer.** Logic in the database is the hardest code to version, review, test and deploy. It can be right for heavy work on large sets of data. It is rarely right for business rules that product managers change every month.

> **Boundary check:** Layered architecture stops being worth it when you need to test, reuse or change business rules without the database and frameworks around them.

> 🔗 **Deep dive:** You might group code by **feature** instead of by technical layer (so all Ordering code lives together). To see why, read [Services · Ch 1 · The humble monolith — A tidy monolith: folder structure](#services-monolith/h-a-tidy-monolith-folder-structure). That is a separate choice. You can have feature folders with layers inside each one.

### Monolith vs distributed

Inside one process, layers are only project references or folders. Calls between them take nanoseconds and never fail by themselves.

The **N-tier** style of the 2000s put the same layers on their own servers:

- a group of web servers;
- a group of application servers behind WCF or REST;
- a database cluster.

This "physical layering" let each part scale on its own. It also put a security wall between web and data. But it added a network step (a "hop") for every layer you crossed.

Amit likes the idea of separate servers. Kiran, who gets the calls at night, has a question.

"How often does one page call the business layer?"

Amit counts. "About 20 times."

"Today that's free. With a network between them, it's 20 times 2 milliseconds, and 20 chances to fail."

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
| Call cost | Nanoseconds | Milliseconds for each network step, plus serialisation (turning data into bytes) |
| Failure modes | Exceptions | Timeouts, part of the system failing, retries |
| Scaling | Scale the whole app | Scale web and app tiers separately |
| Security | One trust zone | Web tier in a public network, app tier private |
| Typical use today | Most monoliths | Old company apps, some strictly controlled environments |

> **Watch out!** Do not split layers into tiers to "get ready for microservices". A remote business-logic tier is not a service boundary. It is the same tied-together code with a network in the middle. Every UI change now needs two releases. Real service boundaries follow business capabilities (things the business does). That is the subject of [Chapter 2](#dp-modular-monolith-ddd).

### Azure and C# implementation

Layered is not the bad guy in this chapter. It is the **right tool for the boring parts**, and you choose it on purpose. NexusCommerce's supplier onboarding admin is the example.

**The steps in plain English:**

1. Show a few minimal API endpoints for the admin screens.
2. Put the little logic there is (input checks, status changes) in one small service class.
3. Let the service use EF Core's `DbContext` directly. It is already a repository and a unit of work (saves all changes together). Wrapping it adds nothing here.
4. For reports, skip the service. Read straight from a SQL view into a DTO.
5. Run it in the same App Service or Container App as everything else. Connect to Azure SQL with a managed identity.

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

Reports are even simpler. Rahul owns a SQL view, and the endpoint reads from it:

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

> **Aha!** There is no repository, no interface and no mapping library here, and that is the correct design. EF Core's `DbContext` already hides the database. Suppose you add `ISupplierRepository` with one version and no tests that use a fake. Then you only have a second, worse copy of `DbSet`.

**The Azure pieces for the layered parts:**

- **Hosting:** the same App Service plan or Container Apps environment as the main API. There is no reason to put admin screens on separate machines.
- **Database:** Azure SQL Database. Connect with a **managed identity** (`Authentication=Active Directory Default` in the connection string), so there is no password that can leak.
- **Reporting:** a `reporting` schema of views that Rahul owns. When reports start to slow checkout, they move to a read replica (a read-only copy). [Chapter 4](#dp-cqrs-event-sourcing) covers this.

> 🔗 **Deep dive:** [Services · Ch 3 · Who owns the data? — Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout) shows how to move reports away from the main database before they slow checkout.

> **Try this yourself:** Choose one controller in your own code. Count how many of its requests pass through every layer while no layer does real work. If it is most of them, the layers only add steps there. It is fine to say so.

## Pattern: Hexagonal architecture (ports and adapters)

This style puts the business rules in the middle. Outside systems connect to them through **ports** (interfaces) and **adapters** (the code that plugs in). You use it when you want to replace or fake an outside system easily.

### The core mechanics

In 2005, Alistair Cockburn described a simple idea that he called **hexagonal architecture**. He later renamed it **ports and adapters**. It drops the idea of "top" and "bottom". There is only **inside** and **outside**.

- **Inside** is the application: the business rules and use cases. It knows nothing about HTTP, SQL, Service Bus or PayRail.
- **Outside** is everything else: web frameworks, databases, payment providers, message brokers, test tools, people.
- A **port** is a conversation between the application and the outside world. It is written as an interface **in the application's own language**. For example, "Authorise a payment of this amount for this buyer." Not "POST to /v6/payment_intents".
- An **adapter** is code that connects one technology to a port. Examples: a PayRail adapter, an EF Core adapter, a fake adapter for tests.

"Why six sides?" Divya asks, when she sees the drawing on your desk. There's no secret. The hexagon shape means nothing. Cockburn wanted a shape with enough sides to draw several ports, with no top or bottom.

There is one important detail. There are **two kinds** of port:

| | Driving ports (primary) | Driven ports (secondary) |
|---|---|---|
| **Who starts the conversation** | The outside world calls the application | The application calls the outside world |
| **NexusCommerce examples** | "Quote these items", "Accept this quote" | "Load a price list", "Authorise a payment", "Get units bought this month" |
| **Who implements the interface** | The application (a use case) | An adapter outside the application |
| **Typical adapters** | Minimal API endpoint, Service Bus consumer, CLI (command line tool), test | EF Core repository, PayRail client, TaxCalc client, fake that keeps data in memory |

> **Aha!** Think of a games console. On the front are controller ports. A gamepad, a keyboard or an automatic test machine can all **drive** it. On the back are output ports: HDMI and audio. The console **drives** whichever TV and speakers you connect. The console makers never ask "which brand of TV?" They define the port, and anyone can build a cable. Your pricing engine is the console. PayRail is only one brand of TV.

**The steps in plain English:**

1. List every conversation the application has with the outside world.
2. Split them into two groups. **Driving**: someone asks the app to do something. **Driven**: the app needs something from outside.
3. For each driven conversation, write an interface in **business language**. The application owns it. Write `IPaymentGateway.AuthoriseAsync(PaymentRequest)`, not `IPayRailClient`.
4. For each driving conversation, offer a use case that the outside can call: `PricingService.QuoteAsync`.
5. Write adapters. An HTTP adapter calls the use case. A PayRail adapter implements `IPaymentGateway`. An EF Core adapter implements the repository port.
6. Write a **fake** adapter for every driven port that you will test with.
7. Connect real or fake adapters in one place when the app starts. This place is the **composition root**.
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

Look at the arrows on the right. When the program runs, the use case "calls" the PayRail adapter. But in the **source code** it only knows the `IPaymentGateway` interface. That interface lives inside the application. The adapter refers to the application, never the other way round.

This is the **dependency inversion principle** (the "D" in SOLID), used at the level of the whole design. Important business code does not depend on technical detail. Both depend on an interface that the business code owns. For example, the pricing code says "I need this payment approved". Who does it, and how, is not its problem.

Here is the same structure as a class diagram. This is how you will see it in design reviews:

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

Here is a buyer accepting a quote, from start to finish. You can see the ports working while the program runs:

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

Look at what the use case never sees: an HTTP request, a PayRail status value or a SQL connection. The edges translate those.

> **Watch out!** The most common hexagonal mistake is a **leaky port**: an interface that copies the vendor's API. Suppose `IPaymentGateway` has a method called `CreatePaymentIntentAsync(PaymentIntentRequest)`. Then you have only renamed PayRail's SDK. When PayRail changes, your port changes, and so does everything that uses it. A port must speak the **application's** language, or it protects nothing.

### Pattern boundaries

| Architectural trigger | Hexagonal pays off? | Why |
|---|---|---|
| Three or more outside systems that the core depends on | **Yes** | Each vendor's changes stay inside one adapter. |
| You must swap a vendor (or might) | **Yes** | A new adapter, same port, no changes to the core. |
| More than one way to drive the app (API, queue, batch, CLI) | **Yes** | All of them call the same use cases. No logic is copied into jobs. |
| You need fast tests of rules that call outside systems | **Yes** | Fakes connect to the same ports. |
| One database, no outside connections, simple CRUD | **No** | The ports add an extra step and protect nothing. |
| A port whose only adapter is a thin wrapper of EF Core | **Usually no** | EF Core already hides the database. See the repository discussion in [Chapter 2](#dp-modular-monolith-ddd). |

**When to use it:**

- The core depends on **outside things that change often**. NexusCommerce has PayRail, TaxCalc, ShipWise and LedgerPro. Each will change its API at its own time.
- You need **two or more ways in**. Quotes come from the buyer app over HTTP, from a nightly job that calculates prices again and, later, from supplier price-list uploads through Service Bus.
- You want to **run the core without infrastructure**: in unit tests, in a demo on your machine, or in a load test with fakes.

**When NOT to use it:**

- **"A port for everything."** If you wrap `ILogger`, `IConfiguration` or `HttpClient` in your own interfaces "to be pure", you add code and get no protection. They already hide the details.
- **The habit of one interface per class.** Maybe an interface will only ever have one version, and no test uses a fake of it. Then it is not a port. It only slows you down.
- **Simple CRUD.** The supplier admin screens from the last section have nothing to protect.

**Hard boundaries and trade-offs:**

- **Ports that only offer what all vendors share.** `IPaymentGateway` may need to fit PayRail and a future competitor. Then you may lose features that only PayRail has (say, partial captures). Decide on purpose. Either the port offers the feature as a business idea, or the feature is not available.
- **Transactions do not cross ports well.** Saving a quote (SQL) and authorising a payment (PayRail) cannot be one transaction. The port hides the *technology*, not the fact that two systems are involved. You must still plan for "PayRail said yes, then our save failed".
- **Chatty ports** (too many small calls). A port called inside a loop (`GetContractPrice` for each line) becomes 200 SQL calls for a 200-line order. Design ports around what the use case needs: one call for all lines.
- **Mapping work.** Every crossing means changing one shape into another: DTO to command, PayRail status to `PaymentAuthorisation`, entity to row. Each one is cheap. Together they are costly if ports are everywhere.

> **Boundary check:** A port is worth it only in two cases. It hides something that will **change on its own**, apart from your rules (a vendor, a store, a channel). Or it hides something you need to **fake in tests**. If neither is true, delete the interface.

> **Mini-challenge:** Amit proposes this port: `Task<PayRailChargeResponse> ChargeAsync(decimal amount, string currency)`. What two things are wrong with it?

<details><summary>Answer</summary>

First, it is leaky. It returns `PayRailChargeResponse`, a vendor type. So every caller depends on PayRail, and the next SDK upgrade reaches into the core again. Second, it uses simple types (`decimal`, `string`) instead of the domain's `Money` type. So currency mistakes and rounding rules get out of the domain.

A better port is `Task<PaymentAuthorisation> AuthoriseAsync(PaymentRequest request)`. `PaymentRequest` carries a `Money` and an idempotency key. `PaymentAuthorisation` is the application's own result type (approved, declined or unknown).

</details>

### Monolith vs distributed

This is the key point of hexagonal architecture if you are moving towards services. **A port can use an adapter in the same process today and a network adapter tomorrow. The core never notices.**

For example, in month 2 Pricing needs to know if a buyer's credit is in good order. Credit is just another folder in the monolith, so the adapter is a direct method call. In year 1, Credit becomes its own service. The port stays. Only the adapter changes.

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

But be honest about what changes when the adapter goes over a network:

| Concern | In-process adapter | Network adapter |
|---|---|---|
| Latency | Nanoseconds | Milliseconds, and sometimes much longer |
| Failure | Exceptions you can see | Timeouts where you **don't know** if it worked |
| Idempotency | Not needed | Essential: retries must not charge twice |
| Consistency | Can share a transaction | Cannot. Needs sagas or an outbox. |
| Port contract | Can return rich objects | Should return results that can be serialised, with an "unknown" outcome |

PayRail is already across a network. So NexusCommerce's `IPaymentGateway` returns three results from the first day: **Approved**, **Declined** and **Unknown**. Amit doesn't see why he needs the last one.

"PayRail doesn't answer for ten seconds," you say. "Did Mary pay, or not?"

"I don't know."

"That's your third result."

A timeout does not mean "declined". It means "we do not know yet", and the use case must not guess. This third result in the port is what lets it work over a network. Ports designed only for the good case inside one process break on the day they become remote.

> 🔗 **Deep dive:** Why does a retried payment need an idempotency key, and how does it work from start to finish? See [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). For retries, timeouts and circuit breakers around network adapters, see [Chapter 9](#dp-resilience).

> **Aha!** A network adapter around a vendor's API is a small **anti-corruption layer**. It changes PayRail's model into yours, so PayRail's ideas never enter your domain. Sometimes the outside model is really messy, like LedgerPro's status "7Z" and three-letter customer codes. Then the adapter grows into a full anti-corruption layer. That is [Chapter 6](#dp-strangler-acl).

### Azure and C# implementation

Here the 40-file PayRail upgrade becomes a change in three files.

**The steps in plain English:**

1. Define `IPaymentGateway` inside the application project. Use domain types (`Money`, `QuoteId`) and your own result type with three outcomes.
2. Create one adapter folder, `Infrastructure/PayRail`. It is the **only** place in the solution that may use the PayRail SDK.
3. In the adapter, change the domain request into PayRail's request. Call PayRail with an idempotency key. Change every PayRail status and exception into one of the three outcomes.
4. Register the PayRail HTTP client with a resilience handler. Load its API key from Key Vault through configuration.
5. Write a fake adapter for tests and for work on your own machine.
6. Add an architecture test that stops the build if code outside that folder uses the PayRail SDK.

First, the port. It lives in the application project and names no vendor:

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

Now the adapter. PayRail is invented, and so is its SDK. But real payment SDKs often look like this:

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

When PayRail releases version 7, this file changes. Nothing else changes.

The fake is just as important. Every use-case test can run in milliseconds. A developer can also show checkout on a plane with no network:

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

The composition root registers the adapter. The resilience handler wraps the HTTP calls. The API key comes from Key Vault through configuration:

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

> **Watch out!** It is safe to retry a payment `POST` only because the idempotency key goes with every attempt. So PayRail treats a retry as the same request. Without the key, a retry after a timeout can charge the buyer twice. The resilience package lets you turn off retries for unsafe HTTP methods (check the docs for the current option name). Do that for any adapter whose remote side does not respect idempotency keys.

> 🔗 **Deep dive:** To learn about the standard resilience handler, Polly v8 pipelines and how to tune them, see [Services · Ch 5 · Idempotency, retries and sagas — Step 5: Polly v8 resilience with Microsoft.Extensions.Http.Resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience). [Chapter 9](#dp-resilience) covers the limits of these patterns.

**The Azure pieces for the payment adapter:**

- **Key Vault** holds the PayRail API key as the secret `PayRail--ApiKey`. The double dash becomes the configuration key `PayRail:ApiKey`.
- The app reads Key Vault through its **managed identity**. That identity gets the *Key Vault Secrets User* role on that vault only.
- On **Container Apps**, you can instead point to the secret from the container app's secrets, using a Key Vault URL and the app's identity. Then show it to the app as an environment variable `PayRail__ApiKey`. On **App Service**, use a Key Vault reference in an app setting. In both cases, no secret is stored in source control or pipeline variables.
- Calls to PayRail leave through the app's outbound IP addresses. PayRail may allow only listed IP addresses. Then put a NAT gateway on the subnet of the Container Apps environment, so the outgoing address stays the same.

> 🔗 **Deep dive:** To learn about managed identities and Key Vault properly, see [Services · Ch 10 · Security, secrets and governance — Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist).

## Pattern: Clean architecture

This style arranges the inside of the application in layers that point inwards. It helps when rules are rich, change often and live a long time.

> [!CAUTION]
> Don't use it everywhere. On CRUD screens, reports and prototypes, it adds cost and gives little back.

### The core mechanics

In 2012, Robert C. Martin ("Uncle Bob") wrote a blog post called *The Clean Architecture*. He later made it into a book in 2017. He saw that hexagonal architecture, Jeffrey Palermo's **onion architecture** (2008) and several others shared one idea. He named it **the dependency rule.**

> **Source code dependencies can only point inwards.** Code in an inner circle can know nothing about code in an outer circle.

Clean architecture draws the application as circles inside circles:

1. **Entities** (the centre): business rules for the whole company. At NexusCommerce: `Money`, `PriceList`, `VolumeTier`, `PriceQuote`, and the `PricingPolicy` that combines them. These rules would be true even without software.
2. **Use cases**: business rules of this application. "Quote these items for this buyer." "Accept a quote and authorise payment." They direct the entities and declare the ports they need.
3. **Interface adapters**: controllers, presenters and gateways. They change data between the use cases and the outside world. Examples are the minimal API endpoints, the EF Core repository and the PayRail adapter.
4. **Frameworks and drivers** (the outer ring): ASP.NET Core, EF Core, SQL Server, the PayRail SDK, Azure.

Sometimes a use case must call **outwards**, for example to save a quote. It calls an interface defined in the inner circle, and the outer circle implements it. This is the same dependency inversion as in hexagonal architecture.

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

> **Aha!** A good recipe says "bake at 180 °C for 40 minutes". It never says "press the third button on the oven in Unit 4". The recipe is the entity layer: it is true in any kitchen. The oven is a framework. Change the oven, and the recipe still works. Clean architecture keeps oven instructions out of your recipes.

**Is it the same as hexagonal?** Mostly, yes. The three styles are one family. Each one stresses different things:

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
| **Core idea** | Inside and outside, joined by ports | Domain model at the centre, rings around it | The dependency rule across named circles |
| **What it says about the inside** | Nothing | Domain model, domain services, application services | Entities and use cases |
| **Main focus** | The driving and driven sides are treated equally | The domain model | Use cases as real classes of their own |
| **Typical .NET shape** | Core project plus adapter projects | Domain, Application, Infrastructure, UI | Domain, Application, Infrastructure, Web |

In practice, a .NET team that says "clean architecture" usually means four projects with references pointing inwards. That is fine. The rule matters, not the circles.

**The steps in plain English:**

1. Put entities and value objects in a **Domain** project with no framework references. Not even EF Core attributes.
2. Put use cases in an **Application** project that refers only to Domain. Declare here the ports that the use cases need.
3. Put adapters for databases, vendors and messaging in an **Infrastructure** project that refers to Application.
4. Put the web host in an **Api** project. It is the driving adapter **and** the composition root, so it refers to everything.
5. When data leaves the application, cross each boundary with simple data (records, DTOs), not with entities.
6. Enforce the rule twice: with project references (the compiler) and with architecture tests (the build).

### Pattern boundaries

| Architectural trigger | Clean pays off? | Why |
|---|---|---|
| Rich rules that change every month (pricing, credit) | **Yes** | Rules are plain C# and are tested in milliseconds. |
| Core domain that will live several years | **Yes** | Frameworks change over time. The rules should not care. |
| Several driving channels and several outside systems | **Yes** | It is hexagonal with clearer layers inside. |
| A team of three building an internal CRUD tool | **No** | Four projects to change one field. |
| Reports and analytics | **No** | There are no rules to protect. The read model is the product. |
| Prototype or proof of concept | **No** | Learning fast matters more than structure. |

**When to use it:**

- The domain is **complex and changes often**. Divya's pricing rules change every month and must be correct to the penny.
- The code will live for **years** and will pass through at least one framework upgrade. (.NET 8 reached end of support in November 2026. NexusCommerce moved to .NET 10, the current LTS, without changing the Domain project.)
- You need a **fast test suite that you can trust** for the rules. You also want to use DDD tactical patterns (aggregates, value objects), which [Chapter 2](#dp-modular-monolith-ddd) covers.

**When NOT to use it:**

- **The "clean architecture with nine projects for a CRUD app" trap.** It is real and common. Six months into year 1, a contractor with good intentions rebuilt the *supplier notes* feature (add a note, list notes). He used `Domain`, `Domain.Shared`, `Application`, `Application.Contracts`, `Infrastructure`, `Infrastructure.Persistence`, `Api`, `Api.Contracts` and `Common`. Adding a "pinned" flag changed **11 files in 7 projects** and took two days. In one afternoon, the team went back to a 60-line layered endpoint.
- **Architecture from a template.** If every service starts from a clean architecture template, whatever it does, you will add steps where there is nothing to protect.
- **Reporting.** Sending reports through entities and use cases is slower and adds nothing. Read models skip the domain completely.

**Hard boundaries and trade-offs:**

- **Mapping work.** Data crosses boundaries as different types: request DTO, command, entity, database row, response DTO. Each mapping is simple, but many of them cost time. Write mappings by hand and keep them close to the boundary. Mapping libraries hide errors until the program runs. Some have also changed their licences, so check the licence terms before you use one.
- **The risk of an anaemic domain.** Suppose entities are only bags of properties and all logic is in "use case" classes. Then it is just layered architecture with more projects. Entities should have behaviour: `PriceList.TierFor(units)`, `PriceQuote.MarkAccepted(...)`, and `Money` maths that refuses to mix currencies.
- **Harder for new people.** To answer "where is the price calculated?" you now look in three projects. Good names and a one-page architecture note matter.
- **Shared concerns.** Transactions, logging, authorisation and input checks need one agreed place. Use-case decorators or endpoint filters work. Building your own pipeline framework is often too much. (MediatR moved to a commercial licence in 2025, so check the licence terms if you are thinking about it. You do not need it for this pattern.)
- **Too many use cases.** One class for each endpoint can create 300 tiny classes. Group related use cases into one application service for each aggregate or capability, as `PricingService` does.

> **Boundary check:** Clean architecture stops being worth it when the "entities" circle has no real rules. If your domain objects are only tables with getters, use layered and save the extra projects.

Where does each part of NexusCommerce go? This is the chart you drew for Vikram at the end of month 2:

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

> **Mini-challenge:** The catalogue admin screen lets suppliers edit product descriptions and images. Divya now wants this: "a price change of more than 15% needs approval from the buyer's account manager". Does catalogue admin move to another quadrant?

<details><summary>Answer</summary>

Partly. Product descriptions and images stay plain CRUD. But price-change approval is a real business rule with a state (pending, approved, rejected).

It belongs to **pricing**, not to the catalogue. The right step is to add "propose a price change" to the Pricing module's use cases. There the 15% rule lives in a tested entity.

The catalogue screen stays layered. Structure follows the rules, not the screen.

</details>

### Monolith vs distributed

Clean architecture is about **source code dependencies**, not about how you deploy. It says nothing about processes, containers or networks. So you can use it with all of them.

| | Inside a modular monolith | Across services |
|---|---|---|
| **Unit of clean architecture** | One module (Pricing has its own Domain, Application, Infrastructure) | One service, with its own small clean core |
| **The Domain project** | Private to its module | Private to its service. Never a NuGet package shared between services. |
| **Driving adapters** | Endpoints plus direct calls from other modules in the same process | Endpoints plus message consumers |
| **Driven adapters to other modules** | Calls in the same process through a public contract | HTTP, gRPC or Service Bus adapters behind the same ports |
| **Biggest risk** | One giant "Domain" project that every module shares | Copying the same nine-project template into every tiny service |

> **Watch out!** A `NexusCommerce.Domain` package used by every service will become a **distributed monolith**. If you change `Customer`, every service must be released again. For example, Vivek adds one field for LedgerPro, and nine services have to go live for it. Each module or service owns its own domain model. They exchange data through contracts. [Chapter 2](#dp-modular-monolith-ddd) explains why "Customer" should be four different classes.

### Azure and C# implementation

This is the whole pricing module, built clean, as NexusCommerce released it in month 3.

**The steps in plain English:**

1. Create four projects (Domain, Application, Infrastructure, Api) and three test projects. Set project references so they point only inwards.
2. Model money, quantities and IDs as **value objects**, so wrong values cannot exist.
3. Model Divya's rule as one pure function (same input, same output), `PricingPolicy.PriceLine`. It applies the contract price, then the volume tier, then the floor limit, then rounding.
4. Write the `PricingService` use case against ports: price lists, contract prices, purchase history, quotes and payments.
5. Implement the ports with EF Core (and some raw SQL for the old tables) and the PayRail adapter.
6. Offer the use cases through minimal API endpoints.
7. Connect everything in `Program.cs`, the composition root. This includes Key Vault and Application Insights.
8. Test the rules with xUnit and no database. Protect the dependency rule with NetArchTest.
9. Deploy as one container to Azure Container Apps (or App Service). Use Azure SQL and Key Vault through a managed identity.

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

There are four production projects, not nine. The compiler enforces most of the rule for free, because `Pricing.Domain.csproj` has no references at all:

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

A **value object** is known by its values, not by an ID. Two `Money(24.50, "GBP")` objects can replace each other. A value object never changes, and it checks itself, so a negative percentage cannot exist.

An **entity** has an ID that stays while its values change. A `PriceQuote` is the same quote whether it is issued or accepted.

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

The price list knows its entries and its volume tiers. It protects its own rules. Tier limits and discounts must both go up. If not, Divya's tables would disagree with each other.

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

This is the rule that took three weeks in month 2. Now it is nine lines of plain C#. The **order of the steps is the business rule**. That is exactly what the stored procedure got wrong:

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

The quote is an entity with a short life cycle. It can expire. Once it is accepted, it cannot be accepted again:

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

The application layer says what it needs from the outside world, in its own words:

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

        // Divya's rule: the tier is based on units this month INCLUDING this order.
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

> **Aha!** Look at what `PricingService` depends on: five interfaces that it owns, plus `TimeProvider`. `TimeProvider` is the clock abstraction built into .NET since version 8. There is no `DbContext`, no `HttpClient`, no PayRail. That is the whole method, and it is why the tests below do not need a database.

> **Watch out!** This can still happen: "PayRail approved, then `SaveChangesAsync` failed". The port hid the technology, not the fact that two systems are involved. NexusCommerce handles it in two ways:
>
> - It uses the same idempotency key, so a retry of the accept returns PayRail's first authorisation.
> - A nightly reconciliation (checking) job compares PayRail's authorisations with `PaymentPending` and `Issued` quotes.
>
> When accepting a quote starts to send events to other services, this becomes an outbox problem. [Chapter 2](#dp-modular-monolith-ddd) covers it.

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

The price list adapter is where the old tables end their life. The 412-line stored procedure is gone. Its **tables** stay for now, because the catalogue admin screens still write to them. The adapter reads the old shape and builds a clean domain object. So the old shape never reaches the domain:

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

> **Aha!** This is the hexagonal benefit on a small scale. In year 1, these old tables move into a proper `pricing` schema that the Pricing module owns. Only this one adapter changes. In year 2, price lists move to Cosmos DB for the supplier portal. Again, only one adapter changes.

Before he deleted the stored procedure, Amit ran both versions side by side for a week on real traffic ("shadow mode") and compared every line. This is how the team found the rounding bug in the war stories below **before** any buyer saw it.

> 🔗 **Deep dive:** Before you change old code, you can record its behaviour with characterisation tests (here, the 412-line stored procedure). See [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 2: characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change).

#### The driving adapter: minimal API endpoints

The endpoint handles only HTTP things. It reads the buyer from the token, turns JSON into a request, and turns the result into a status code.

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

> **Watch out!** A real `AcceptAsync` must also check that the quote belongs to the caller's buyer. This check is left out above to keep the example short. It is exactly the kind of check that is easy to unit-test now that the use case has no infrastructure.

#### The composition root

`Program.cs` is the only place that knows every concrete type (real class). This is on purpose: it is the one place where everything is connected.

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

The connection string has no password. The app's managed identity is a user in the database:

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

This is what Divya was promised. The volume tier, the floor limit and the rounding are all tested in plain xUnit, in milliseconds:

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
        // The month-2 bug: 24.50 less 4% is 23.52, below Geeta's floor of 23.80.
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

Each in-memory test double (simple stand-in) in `Pricing.TestDoubles` is only a few lines. It is a dictionary or a list behind the port, plus a `Saved` property so tests can see what the use case saved.

The month-2 tests needed SQL Server and took 11 minutes. The new pricing tests are 140 tests and run in **under two seconds** on a laptop. A few integration tests still run the EF Core adapter against a real database that works like Azure SQL, in CI. Adapters need testing too, but much less often.

#### Architecture tests that enforce the dependency rule

Project references stop the Domain project from using EF Core. They do not stop someone from adding a PayRail `using` to a use case "only for a quick fix". This is because the Application project could get a package reference with one line. The build must say no:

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

> 🔗 **Deep dive:** [Services · Ch 2 · Breaking the monolith — Step 2: enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests) introduces architecture tests for **module** boundaries. For example, Ordering may only use Catalog's contracts. The tests above protect **layer** boundaries inside one module. [Chapter 2](#dp-modular-monolith-ddd) uses both.

#### Deploying it: Container Apps or App Service, Azure SQL and Key Vault

The architecture inside the container does not change the hosting. NexusCommerce runs the whole monolith as **one container**. This includes the clean pricing core and the layered admin screens:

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

On Container Apps, the PayRail key is a container app secret that **points to** Key Vault. So you can change the key in Key Vault without a new image:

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

Set up two more things outside this file. Give the app's identity the *Key Vault Secrets User* role on the vault. Create its Azure SQL user as shown earlier. If you choose this way, remove the `AddAzureKeyVault` call from `Program.cs`. You need only one of the two ways.

On **App Service**, the same idea is an app setting whose value is a Key Vault reference: `@Microsoft.KeyVault(SecretUri=https://kv-nexus-prod.vault.azure.net/secrets/PayRail--ApiKey/)`. The app's managed identity reads it. Use deployment slots to release with no downtime.

> **Why Key Vault, and not a plain app setting?** App Service encrypts its settings, so a plain one isn't open to everybody. But each person who may manage the app can read the PayRail key there. Key Vault has its own rights, versions and a log of each read. Its limit is 4,000 reads in 10 seconds, so read the key once and keep it in memory. **I'd change when** the value isn't secret, such as the PayRail address. [Duel in detail](#why-identity/h-key-vault-or-app-settings)

> 🔗 **Deep dive:** [Services · Ch 8 · Where do services live? — 3. Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment) helps you choose between App Service and Container Apps. Managed identities are in [Services · Ch 10 · Security, secrets and governance — Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service).

**What changed, in numbers.** Divya's next rule was "the first order from a new supplier gets free delivery". It took **two days**, including review. The PayRail v7 upgrade in year 1 changed **three files** in one folder.

And Seema got her answer: "The 4% discount cost three weeks because it lived in the database. Now it is nine lines of C# with tests."

## Design patterns and architecture patterns differ in size

A **pattern** is a known answer to a problem that keeps coming back. It's an idea with a name, not code you copy.

Think of building a house. How to hang a door is one kind of answer. Where the rooms go is another. You can change a door in a morning, but not the floor plan.

| Question | Design pattern | Architecture pattern |
|---|---|---|
| What does it shape? | A few classes and objects | A whole system or a big part |
| Examples | Strategy, Adapter, Decorator | Layered, Hexagonal, Event-driven |
| Who is affected? | One developer or team | Often many teams |
| Cost to change later | Low to medium | High |

**An example in NexusCommerce.** Choosing a shipping price rule with a Strategy (swap one rule object for another) is a design choice. Deciding that business code must not depend on the database is an architecture choice.

The two work together. Hexagonal architecture says the core talks through **ports** (interfaces). The code that fits a payment provider to a port is often the Adapter design pattern.

**How to decide if you need one:** name the problem first. If you can't say what hurts, you don't need the pattern. Ask what it costs to read, test and change.

**The common mistake** is to add patterns to look professional. Three extra interfaces for one simple rule make the code harder, not better.

## How these patterns combine

Vikram wants to know which of the three styles NexusCommerce has now.

"All three," you say.

"Is that a plan, or an accident?"

It's a plan. A healthy codebase uses **several at once**, chosen for each area. For example, a price for Mary's chain comes out of the clean core. Rahul's report about the same sale reads a SQL view. The styles also work well with the patterns in later chapters.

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

- **Clean plus hexagonal is the normal choice for a rich core.** Clean gives you the inside layers (entities, use cases). Hexagonal gives you the words for the edges (driving and driven ports, adapters, fakes).
- **Layered lives beside it, not under it.** The supplier admin screens and reports stay simple in the same deployable. Using different styles in different areas shows good judgement. It is not a lack of consistency.
- **Later patterns attach to driven adapters.** The PayRail adapter gets a resilience pipeline ([Chapter 9](#dp-resilience)). The LedgerPro adapter grows into an anti-corruption layer ([Chapter 6](#dp-strangler-acl)). A repository adapter can change from SQL to Cosmos DB ([Chapter 5](#dp-sharding-index-static)).
- **Reads can skip the domain completely.** When the reporting views become too slow, they become CQRS read models ([Chapter 4](#dp-cqrs-event-sourcing)). Those never needed entities.
- **Each module chooses its own inside style.** In [Chapter 2](#dp-modular-monolith-ddd), Pricing and Orders are clean, and Supplier Onboarding stays layered, all inside one modular monolith.

> **Aha!** A system does not have only one style. Its architecture is a **map** that shows which style is used where, and why. Write that map down. The quadrant chart above was put on the team wiki. In year 1, it stopped two proposals to "make everything clean".

## Production guardrails

"And who checks all this when you're on holiday?" Vikram asks, when he sees your list. The best answer is: the build. Use the list before you go live, and let the build check as many points as possible.

> [!IMPORTANT]
> Make the build enforce the dependency rule with project references and architecture tests. A rule that lives only in a wiki is easy to break.

- [ ] Each module or area has a written decision: layered, hexagonal or clean, and **why**.
- [ ] Domain projects have **no package references**, except perhaps very small helper libraries.
- [ ] Every vendor SDK is used from **exactly one adapter folder**, and an architecture test enforces this.
- [ ] Ports speak the application's language: domain types go in, and your own result types come out. No vendor types.
- [ ] Ports that use the network return a clear **unknown** outcome, and the use case never guesses.
- [ ] Every outgoing call carries an **idempotency key** if the other side supports one. Where it does not, retries are turned off.
- [ ] Ports are designed around use cases, with batch calls instead of one call per row.
- [ ] There are fakes for every driven port used in use-case tests. Integration tests cover each real adapter.
- [ ] Architecture tests run in CI and **stop the build** if the dependency rule is broken.
- [ ] Mapping is written by hand and lives at the boundary. No automatic "magic" mapping in the domain.
- [ ] CRUD and reporting areas **may** stay simple, and reviewers do not ask for extra structure there.
- [ ] Secrets come from Key Vault through a managed identity. Database connections use Entra authentication, not passwords.
- [ ] Before you delete old logic (stored procedures), run old and new side by side and compare the results.

## War stories

A penny, a type name and a notes field: none of them looked dangerous on the first day.

> **Production war story: the penny that wasn't.** During the week of shadow mode, Amit's compare job found that **0.3% of quote lines** differed. The new engine and the stored procedure differed by exactly one penny.
>
> - The cause: .NET's `Math.Round` and `decimal.Round` use **banker's rounding** by default (a half goes to the even number). T-SQL's `ROUND` sends a half away from zero.
> - A line at £10.125 became £10.12 in C# and £10.13 in SQL.
> - Neither is wrong, but suppliers' contracts were written for the old behaviour.
> - The fix was one clear `MidpointRounding.AwayFromZero` in `Money.Round()`, and a test named after the bug.
>
> **Lesson:** when you move rules out of a database, move the rounding rules too, and write them down.

> **Production war story: the port that leaked.** The first version of `IPaymentGateway` returned `PayRail.Sdk.PaymentIntent` "to save mapping code". It passed review because it was in the right folder. Then PayRail v7 renamed the `PaymentIntent.Status` values. **17 files** in the application layer stopped compiling, almost as bad as the first 40. The team rewrote the port with the three-outcome `PaymentAuthorisation`. The same afternoon, they added the `Only_the_PayRail_adapter_touches_the_PayRail_SDK` architecture test. **Lesson:** a port that shows vendor types is only a longer path to the vendor.

> **Production war story: nine projects for a notes field.** The supplier notes feature in the boundaries section is a pattern seen across the industry. Teams use clean architecture templates for CRUD.
>
> The cost is not the first build. It is every change after that, and the time each new developer needs to learn where things go. NexusCommerce now has a short rule in its pull request template: "If this feature has no business rule except input checks, it does not get its own Domain project."

## Interview corner

Say your own answer out loud first. Then read ours.

1. **What's the difference between layered and hexagonal architecture?** In layered architecture, dependencies point down to the data layer, so business logic depends on the database. In hexagonal architecture, there is only inside and outside. The application defines ports in its own language, and adapters outside implement them. So the business logic depends on nothing outside. Practise the follow-ups in [Interview bank · Junior and mid-level](#dp-interview-junior).
2. **What's a driving port vs a driven port? Give an example of each.** A driving (primary) port is how the outside asks the application to do something. An example is a `QuoteAsync` use case called by an HTTP endpoint or a test. A driven (secondary) port is something the application needs from outside. An example is `IPaymentGateway`, implemented by a PayRail adapter. Driving adapters call the core. The core calls driven ports.
3. **When would you NOT use clean architecture?** For CRUD screens, reports, prototypes and small internal tools, where there are no real business rules to protect. The number of projects, the mapping and the extra steps cost more than they save. A good answer names the anaemic-domain trap and says you can mix styles per module. See [Interview bank · Senior](#dp-interview-senior).
4. **A payment provider's SDK upgrade touches 40 files. How do you fix the architecture, not just the upgrade?**
   - Add a driven port in business language with your own result type, including an "unknown" outcome.
   - Move all SDK use into one adapter.
   - Add an architecture test: only that adapter may use the SDK.
   - Move the callers behind the port before the upgrade. Then the upgrade changes only one folder.
5. **How do ports and adapters relate to microservices?** The same port can use an adapter in the same process now and a network adapter later. So the core does not change when a module becomes a service. But the port's contract must already be honest about networks: idempotency, timeouts and unknown outcomes. This design judgement is a classic principal-level question in [Interview bank · Principal and architect](#dp-interview-principal).

## Key takeaways

- All three styles are about the **direction of dependencies**. Layered points at the database. Hexagonal and clean point at the business rules.
- **Hexagonal** gives you the words for the edges: driving and driven ports, adapters and fakes. **Clean** gives you the inside layers: entities, use cases and the dependency rule. **Onion** is the same family.
- A port must speak the **application's** language. A port that returns vendor types protects nothing.
- Design ports that use the network for the network from the first day: idempotency keys and a clear **unknown** outcome.
- Clean architecture is worth it for **rich, changing, long-lived** rules. It is an extra cost on CRUD, reports and prototypes. Nine projects for a notes field is a real anti-pattern.
- Mixing styles in one codebase is good architecture when each choice is made on purpose and written down.
- Enforce the rule in the **build** with project references and NetArchTest, not in a wiki.
- Hosting is a separate choice. The same clean module runs on Container Apps or App Service, with Azure SQL and Key Vault through managed identity.
- Next: turn each area into a strictly bounded module with its own model of "Customer" in [Chapter 2](#dp-modular-monolith-ddd). To see the whole track on one page, read the [pattern boundaries cheat sheet](#dp-cheatsheet) and [the NexusCommerce story](#dp-story).

## Check your knowledge

**1. Which way do dependencies point in layered architecture, and in clean architecture?**

<details><summary>Show answer</summary>

In layered architecture they point down, towards the database. In clean architecture they point inwards, towards the business rules.

</details>

**2. Why should a port never return vendor types?**

<details><summary>Show answer</summary>

A port must speak the application's language. If it returns vendor types, the vendor's ideas reach the core, so the port protects nothing.

</details>

**3. A supplier admin screen only creates and edits records. Does it need clean architecture?**

<details><summary>Show answer</summary>

No. Simple layered code is enough for CRUD. Clean architecture is worth it for rich, changing, long-lived rules.

</details>

## Next steps

- [Modular monolith and DDD building blocks](#dp-modular-monolith-ddd)
- [Pattern boundaries cheat sheet](#dp-cheatsheet)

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
