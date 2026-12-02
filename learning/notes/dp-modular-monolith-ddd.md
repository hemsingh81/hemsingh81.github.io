---
title: Chapter 2 · Modular monolith and DDD building blocks
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce turned one shared codebase into strictly bounded modules with their own models, aggregates, domain events and honest repositories, and how one module was later extracted to Container Apps and Service Bus.
---

## In short

A **modular monolith** is one deployable made of modules with real walls: public contracts, internal everything else, a schema each, and a build that fails when someone climbs over. **Bounded contexts** decide where the walls go. Inside each module, **aggregates** guard the rules that must always be true, **domain events** announce what happened, and **repositories** with a **unit of work** save it all in one honest transaction. Get these right in one process, where the compiler helps you, and extracting a service later is a transport change, not a rewrite.

## The architectural crisis

It's **month 8**. NexusCommerce has 64 buyers, about 1,100 suppliers and **14 developers**. The pricing core from [Chapter 1](#dp-layered-hexagonal-clean) is clean and tested. Everything else still shares one `NexusDbContext` with **96** `DbSet` properties, one migrations folder and one class called `Customer` with **71 properties**.

**Monday, 08:40.** Ritesh Dutta joined three weeks ago. He's a junior .NET developer, quietly thorough, and this is his first real ticket, from the fulfilment side: *"Make delivery address required for customers. ShipWise rejects labels without one."*

Ritesh does it properly. He adds `[Required]` to `Customer.DeliveryAddress`, writes a migration that backfills blanks and makes the column `NOT NULL`, and runs the Orders tests. All green. Darshan Rane reviews it between two meetings and approves.

**Monday, 11:20.** The main branch build goes red after **38 minutes**. An Invoicing test fails: bill-to parties imported from LedgerPro, the 15-year-old ERP, have no delivery address. They're finance entities, not shipping destinations. Someone on Slack suggests defaulting the address to the head office. It goes green.

**Tuesday, 10:15.** Production. **23** credit applications from new buyers fail with a validation error. The credit application flow creates a `Customer` row before the buyer has given any delivery site, because Credit vets a company before it's allowed to order anything. Ritesh never opened a Credit file in his life.

He messages Darshan privately: "I broke credit. I'm really sorry."

Darshan walks over instead of typing. "You changed a class that four teams share, and nothing told you. That's not your mistake. That's ours."

**Wednesday, 09:00.** Trisha, procurement manager at the national hardware-store chain, places an order for **2,400 tins** of Prerna's trade emulsion. Orders accepts it. Fulfilment can ship **900**. The Orders code checks stock with a raw SQL join straight onto `inventory.StockLevels.QtyOnHand`. Last week the Inventory team moved reservations into a new table, so `QtyOnHand` now means *physical* stock, not *available* stock. Inventory had no idea Orders was reading its tables.

**Thursday, 16:30.** Himani Ranade, the CFO, forwards a spreadsheet. **312 invoices** went out without VAT. The Pricing team had changed `PriceQuote.Total` to be net of tax, because TaxCalc is now applied at invoicing time. The Invoicing code read `pricing.Quotes.TotalAmount` directly and assumed it was gross.

"Which number is right?" Himani asks. "And who decides?"

**Friday, 10:00.** Lavanya Kamath, head of product, takes the marker before you can. She writes **CUSTOMER** in the middle of the whiteboard and draws four arrows out of it.

"When Orders says customer, they mean the **buyer**: a retail chain with delivery sites and staff who place orders. When Credit says customer, they mean a **credit account**: a limit, payment terms, an exposure. When Invoicing says customer, they mean a **bill-to party**: a legal entity with a VAT number and a LedgerPro code. When Identity says customer, they mean a **person** who signs in." She caps the pen. "That's four things. You've built one class."

Vaibhav Kulshreshtha, the CTO, has seen the Slack thread titled *"microservices?"*. He shakes his head.

"Not yet. If we can't keep a boundary inside one process, where the compiler helps us, we won't keep it across a network, where nothing does."

You draw the picture of the week:

```mermaid
flowchart LR
  subgraph CODE["Feature code"]
    ord["Orders"]
    inv["Inventory"]
    cre["Credit"]
    bil["Invoicing"]
    pri["Pricing"]
  end
  subgraph DB["One database, shared tables"]
    cust[("dbo.Customers<br/>71 columns, 4 meanings")]
    stock[("inventory.StockLevels")]
    quotes[("pricing.Quotes")]
  end
  ord -->|"reads and writes"| cust
  cre -->|"reads and writes"| cust
  bil -->|"reads and writes"| cust
  inv -->|"owns"| stock
  ord -.->|"raw SQL join, no contract"| stock
  pri -->|"owns"| quotes
  bil -.->|"reads TotalAmount, assumes gross"| quotes
```

"Every dotted line is a dependency nobody agreed to," you say. "Every shared table is a meeting nobody had. We're going to fix both, without a rewrite and without microservices."

Here's the plan, and the shape of this chapter:

```mermaid
mindmap
  root((Month 8 plan))
    Strategic design
      Modular monolith
        Public contracts
        Internal by default
        Schema per module
      Bounded contexts
        One model per context
        Context map
        Translation at the edges
    Tactical design
      Aggregates
        Invariants
        Consistency boundary
        Reference by ID
      Domain events
        In-process
        Integration via outbox
      Repository and unit of work
        One repository per aggregate root
        DbContext as unit of work
```

> 🔗 **Deep dive:** The basics of DDD (ubiquitous language, subdomains, bounded contexts, aggregates and context mapping) are introduced in [Services · Ch 2 · Breaking the monolith — Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple), and the workshop for finding seams in [Event storming: how SwiftBite found its seams](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams). This chapter assumes those and goes deeper into boundaries, translation, aggregate sizing and event timing.

## Pattern: Modular monolith

### The core mechanics

A **modular monolith** is a single deployable application divided into **modules**, where each module:

- maps to one **bounded context** (one business capability with its own model);
- exposes a small **public contract** (interfaces, request and response records, integration events) and keeps everything else `internal`;
- owns its **own data**, in its own database schema, and no other module touches those tables;
- talks to other modules only through their contracts, either by **calling** a public interface in-process or by **publishing** an integration event;
- is protected by **architecture tests** that fail the build when a rule is broken.

> **Aha!** Think of an office building with several companies as tenants. They share the lifts, the fire exits and the post room (the host process, the runtime, the database server). Each company has its own locked suite (internal code) and its own filing room (schema). If you need something from another company, you go to their **reception desk** (public contract) and ask. You don't walk into their filing room, even if the door happens to be unlocked. And a building inspector (the architecture tests) checks the locks every night.

The idea is introduced in Services; here's the part that teams get wrong in practice: **what may cross a module boundary, and how.**

| May cross the boundary | Must never cross |
|---|---|
| A module's public interface, such as `IInventoryModule` | Another module's entities or aggregates |
| Request and response records made of primitives and shared-kernel value types | Another module's `DbContext`, repositories or EF Core configurations |
| Versioned integration events, such as `OrderSubmittedV1` | Another module's domain events (those are internal memos) |
| Identifiers, such as `BuyerId` or `Sku` | Direct SQL against another module's schema |
| Read-only query results built for a specific consumer | Shared mutable static state, shared caches keyed by another module's internals |

There are exactly **three** ways modules may communicate, and each has a job:

| Mechanism | Use it when | NexusCommerce example | Cost |
|---|---|---|---|
| **Synchronous call** through the public interface | You need an answer **now** to continue | Orders asks Inventory "how many units of these SKUs are available?" | Temporal coupling: if Inventory throws, Orders fails |
| **Integration event** through an outbox | Something happened and others may react, later | Orders publishes `OrderSubmittedV1`; Inventory reserves, Credit holds | Eventual consistency; idempotent handlers needed |
| **Local copy** maintained from events | You need another module's data often, for joins or lists | Orders keeps a `ProductNames` table updated from Catalogue's `ProductRenamedV1` | Duplicated data, briefly stale |

What's missing from that table is the fourth option everyone reaches for first: **reading the other module's tables**. That's what broke Trisha's order.

**The plain-English algorithm:**

1. Find the bounded contexts (event storming, the language test in the next section). Each becomes a module.
2. Give each module two projects: `Contracts` (public) and the module itself (internal).
3. Make every type in the module `internal` by default. Only the module's registration class is visible to the host; it registers the internal classes that implement the contracts.
4. Give each module its own `DbContext`, its own schema and its own migrations history table.
5. Replace every cross-module table read with one of the three mechanisms above.
6. Give each module its own database user with rights on its own schema only.
7. Add architecture tests for project references, namespaces and schemas, and make them block merges.
8. Measure coupling over time: cross-module calls, shared files in pull requests, build time per module.

```mermaid
flowchart TB
  host["NexusCommerce.Host<br/>composition root, one deployable"]
  subgraph ORD["Orders module"]
    oc["Orders.Contracts"]
    oi["Orders internals"]
  end
  subgraph INV["Inventory module"]
    ic["Inventory.Contracts"]
    ii["Inventory internals"]
  end
  subgraph CRE["Credit module"]
    cc["Credit.Contracts"]
    ci["Credit internals"]
  end
  sk["SharedKernel<br/>Money, Sku, BuyerId"]
  subgraph SQL["Azure SQL Database"]
    so[("orders schema")]
    si[("inventory schema")]
    sc[("credit schema")]
  end
  host --> oi
  host --> ii
  host --> ci
  oi -->|"calls"| ic
  oi -->|"calls"| cc
  oi --> so
  ii --> si
  ci --> sc
  oi --> sk
```

And here's a buyer submitting an order across three modules, all inside one process:

```mermaid
sequenceDiagram
  participant API as Orders endpoint
  participant O as Orders module
  participant I as IInventoryModule contract
  participant DB as orders schema
  participant R as Outbox relay
  participant C as Credit module handler
  participant N as Inventory module handler
  API->>O: SubmitOrder 7781
  O->>I: GetAvailability for 3 SKUs
  I-->>O: 900 available for PRN-EMUL-10L
  O->>O: Order.Submit checks invariants
  O->>DB: save order and outbox row in one transaction
  O-->>API: 202 Accepted
  R->>DB: read unsent outbox rows
  R->>C: OrderSubmittedV1
  C->>C: place a credit hold
  R->>N: OrderSubmittedV1
  N->>N: reserve stock
```

Notice that the availability check is a **synchronous call**, because Orders wants to warn the buyer before submitting. The reservation and the credit hold happen **after** the order is saved, through an integration event. That split matters later: when Inventory leaves the process, the call becomes HTTP and the event goes over Service Bus, with the same contract.

> **Watch out!** A synchronous availability check is a **hint**, not a guarantee. Between the check and the reservation, someone else can take the stock. The real guarantee is the reservation, and the business decides what happens when it fails. That's a saga, and it's [Chapter 3](#dp-saga).

### Pattern boundaries

| Architectural trigger | Modular monolith fits? | Why |
|---|---|---|
| 5 to roughly 50 engineers, one product | **Yes** | Clear ownership without distribution costs |
| Domain still shifting, boundaries uncertain | **Yes** | Moving a boundary is a refactor, not a data migration across services |
| Strong consistency needed across capabilities | **Yes** | One database server, local transactions where truly needed |
| Low operational maturity: no tracing, no on-call rota | **Yes** | One thing to deploy, monitor and debug |
| One module needs 20 times the compute of the others | **Weak** | You scale everything to scale one thing |
| Teams in different time zones need independent daily releases | **Weak** | One deployment pipeline becomes the bottleneck |
| A module needs a separate compliance boundary (card data, health data) | **No** | Isolation must be physical, not just logical |
| Three developers and one small app | **No** | Folders are enough; modules are ceremony |

**When to use it:**

- **By default** for a growing product with more than one team. Martin Fowler's "MonolithFirst" argument is that you rarely know the right service boundaries early, and boundaries are far cheaper to move inside one codebase.
- When **Conway's Law** is starting to bite: teams form around capabilities and need ownership, but the business doesn't need independent scaling yet.
- As the **stepping stone** to services. Each module is a candidate service with its seam already cut.

**When NOT to use it:**

- **Tiny apps.** If three developers can hold the whole thing in their heads, feature folders from [Services · Ch 1](#services-monolith) are enough.
- **"Modules in name only."** Folders called `Modules/Orders` that still share one `DbContext` and reference each other's internals give you the ceremony without the protection.
- **When isolation must be physical.** If one capability needs its own network boundary, keys, scaling or failure domain today, a module won't provide it.

**Hard boundaries and trade-offs:**

- **Shared fate.** One process means one memory space and one thread pool. A memory leak in Supplier Onboarding's PDF parser can still take down checkout. Bulkheads inside a process are limited.
- **One runtime, one release.** Every module moves to .NET 10 together and deploys together. Feature flags help; they don't remove the coupling.
- **Shared database server.** Separate schemas stop *logical* coupling, not *resource* contention. A heavy Inventory import can still starve Orders of CPU and log I/O.
- **Discipline erodes without automation.** The boundary is only as strong as the build that enforces it.
- **In-process calls hide latency assumptions.** Code that calls `IInventoryModule` 200 times in a loop is fine at nanoseconds and fatal at 20 milliseconds. Design the contracts as if they were remote from day one.

> **Boundary check:** A modular monolith stops being enough when a module needs a different **scaling**, **release cadence**, **failure domain** or **compliance boundary** from the rest. Until then, it's usually the cheapest architecture that keeps teams out of each other's way.

How do you know a module is **ready** to leave? NexusCommerce uses this checklist, and only extracts when most boxes are ticked:

- [ ] Its contract has been stable for at least two release cycles.
- [ ] It already owns its data: zero cross-schema queries, and its own database user.
- [ ] Most of its interactions are **events**, not synchronous calls.
- [ ] It has a **different** scaling profile, release cadence or failure-isolation need.
- [ ] One team owns it end to end, including on-call.
- [ ] The platform basics exist: CI/CD per service, tracing, Service Bus, secrets, dashboards.

```mermaid
quadrantChart
  title Month 8 module extraction readiness
  x-axis Tightly coupled --> Independent
  y-axis Little reason to extract --> Strong reason to extract
  quadrant-1 Extract next
  quadrant-2 Decouple first
  quadrant-3 Leave in the monolith
  quadrant-4 Could extract, no need yet
  Inventory: [0.72, 0.8]
  Notifications: [0.88, 0.45]
  Orders: [0.25, 0.55]
  Credit: [0.55, 0.62]
  Pricing: [0.4, 0.35]
  Invoicing: [0.3, 0.7]
  Supplier onboarding: [0.8, 0.15]
  Catalogue admin: [0.6, 0.2]
```

Inventory sits top right: it's already event-driven, and warehouse stock feeds arrive in spiky bursts that have nothing to do with checkout traffic. Invoicing has a strong reason (LedgerPro's batch windows) but is still tangled, so it must be decoupled first, which is part of [Chapter 6](#dp-strangler-acl).

> 🔗 **Deep dive:** A scored approach to picking the first module to extract is in [Services · Ch 2 · Breaking the monolith — Step 3: decide which module to extract first](#services-breaking-monolith/h-step-3-decide-which-module-to-extract-first).

> **Production war story:** Two well-known public examples bracket this pattern. Shopify kept its very large Rails monolith and spent years **componentizing** it into a modular monolith instead of splitting into microservices, and built a static analysis tool (Packwerk, open-sourced in 2020) to enforce component boundaries in CI. In the other direction, Amazon's Prime Video team wrote in 2023 that it moved one audio/video monitoring service from a distributed, serverless design into a **single process**, cutting that service's infrastructure cost by over 90%. Neither is an argument against services in general. Both are arguments for choosing the process boundary **deliberately**.

### Monolith vs distributed

Every element of a well-built module has a direct counterpart when it becomes a service. That's the point: if the mapping is one to one, extraction is mostly mechanical.

| In the modular monolith | After extraction to a service |
|---|---|
| `Inventory.Contracts` project | An HTTP API contract and versioned event schemas |
| In-process call to `IInventoryModule` | An HTTP or gRPC call through an adapter that implements the same interface |
| In-process integration event via the outbox relay | A message on a Service Bus topic, sent by the same outbox relay |
| `inventory` schema in the shared database | Its own Azure SQL database |
| A database user per module | A managed identity per service |
| Architecture tests blocking cross-module references | Separate repositories or pipelines, plus network rules and API Management |
| A module's `Register` method | The same method, called by a new host project |

```mermaid
flowchart LR
  subgraph BEFORE["Month 8 · in process"]
    o1["Orders"] -->|"IInventoryModule call"| i1["Inventory"]
    o1 -->|"outbox relay, in-process"| i1
  end
  subgraph AFTER["Year 1 · across the network"]
    o2["Orders in the monolith"] -->|"HTTP adapter, same interface"| i2["Inventory service"]
    o2 -->|"outbox relay to Service Bus"| sb["Service Bus topic orders"]
    sb --> i2
  end
  BEFORE -->|"swap adapters and transport"| AFTER
```

> 🔗 **Deep dive:** The basics of the modular monolith as a middle path are in [Services · Ch 2 · Breaking the monolith — The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith). Why shared tables make every split painful is in [Services · Ch 3 · Who owns the data? — The shared-database trap](#services-data/h-the-shared-database-trap).

### Azure and C# implementation

**The plain-English algorithm:**

1. Lay out the solution with one folder per module, each holding a `Contracts` project and an internal implementation project.
2. Give contracts their own namespace root, so architecture rules can tell "contract" from "internals" by prefix.
3. Give every module a registration class with the same shape, and let the host loop over them.
4. Give each module its own `DbContext`, schema, migrations history table and database identity.
5. Write architecture tests at three levels: project references, type dependencies and database permissions.
6. Later, extract a module by reusing its registration in a new host, swapping the in-process adapter for an HTTP one, and pointing the outbox relay at Service Bus.

#### The solution layout

```text
src/
  NexusCommerce.Host/                        # the one deployable: Program.cs loops over modules
  BuildingBlocks/
    NexusCommerce.SharedKernel/              # Money, Sku, BuyerId, AggregateRoot, IDomainEvent. Tiny.
    NexusCommerce.Outbox/                    # outbox table, relay, transports (in-process, Service Bus)
  Modules/
    Orders/
      NexusCommerce.Contracts.Orders/        # PUBLIC: IOrdersModule, OrderSubmittedV1, DTOs
      NexusCommerce.Modules.Orders/          # INTERNAL: Domain/, Application/, Infrastructure/, Endpoints/
    Pricing/
      NexusCommerce.Contracts.Pricing/
      NexusCommerce.Modules.Pricing/         # Chapter 1's clean core, now packaged as a module
    Inventory/
      NexusCommerce.Contracts.Inventory/
      NexusCommerce.Modules.Inventory/
    Credit/
      NexusCommerce.Contracts.Credit/
      NexusCommerce.Modules.Credit/
    Invoicing/  SupplierOnboarding/  Identity/   # same pattern; SupplierOnboarding stays layered inside
tests/
  NexusCommerce.ArchitectureTests/
  NexusCommerce.Modules.Orders.Tests/        # one test project per module, runs in parallel in CI
  ...
```

Two deliberate choices are hiding in there.

**Contracts live under `NexusCommerce.Contracts.*`, internals under `NexusCommerce.Modules.*`.** If contracts were `NexusCommerce.Inventory.Contracts`, a rule like "Orders must not depend on `NexusCommerce.Inventory`" would also forbid the contract, because dependency rules match by namespace prefix. Separate roots make the rules simple and exact.

**Each module chooses its internal style.** Pricing keeps Chapter 1's clean layering. Orders and Credit use `Domain/`, `Application/` and `Infrastructure/` folders inside one project, with architecture tests guarding the folders. Supplier Onboarding is plain layered CRUD. The module wall is mandatory; what's inside is the owning team's call.

#### A module's public contract

```csharp
// src/Modules/Inventory/NexusCommerce.Contracts.Inventory/IInventoryModule.cs
namespace NexusCommerce.Contracts.Inventory;

// The reception desk. Designed as if it were remote: batch in, batch out, no entities.
public interface IInventoryModule
{
    Task<IReadOnlyList<StockAvailability>> GetAvailabilityAsync(
        IReadOnlyCollection<string> skus, CancellationToken ct);
}

public sealed record StockAvailability(string Sku, int AvailableUnits, DateTimeOffset AsOf);

// Integration events this module PUBLISHES. Versioned in the name, primitives only.
public sealed record StockReservedV1(Guid OrderId, Guid ReservationId, DateTimeOffset ReservedAt);
public sealed record StockReservationFailedV1(Guid OrderId, string Sku, int Requested, int Available);
```

Notice what the contract does **not** contain: no `StockItem` entity, no `InventoryDbContext`, no "reserve" method. Reservation is triggered by Orders' `OrderSubmittedV1` event, so Inventory decides **when** and **how** to reserve, and Orders can't couple itself to Inventory's internal workflow.

#### The module's internals and registration

```csharp
// src/BuildingBlocks/NexusCommerce.SharedKernel/IModule.cs
namespace NexusCommerce.SharedKernel;

public interface IModule
{
    string Name { get; }
    void Register(IServiceCollection services, IConfiguration config);
    void MapEndpoints(IEndpointRouteBuilder app);
}
```

```csharp
// src/Modules/Inventory/NexusCommerce.Modules.Inventory/InventoryModule.cs
namespace NexusCommerce.Modules.Inventory;

public sealed class InventoryModule : IModule        // the only public type in this assembly
{
    public string Name => "inventory";

    public void Register(IServiceCollection services, IConfiguration config)
    {
        services.AddDbContext<InventoryDbContext>(o => o.UseSqlServer(
            config.GetConnectionString("Inventory"),    // its own identity, see below
            sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "inventory")));

        services.AddScoped<IInventoryModule, InventoryModuleFacade>();   // the reception desk
        services.AddScoped<IIntegrationEventHandler<OrderSubmittedV1>, ReserveStockOnOrderSubmitted>();
        services.AddScoped<IIntegrationEventHandler<OrderCancelledV1>, ReleaseStockOnOrderCancelled>();
    }

    public void MapEndpoints(IEndpointRouteBuilder app) =>
        app.MapGroup("/inventory").RequireAuthorization("supplier").MapStockFeedEndpoints();
}

internal sealed class InventoryModuleFacade(InventoryDbContext db, TimeProvider clock) : IInventoryModule
{
    public async Task<IReadOnlyList<StockAvailability>> GetAvailabilityAsync(
        IReadOnlyCollection<string> skus, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        return await db.StockItems
            .AsNoTracking()
            .Where(s => skus.Contains(s.Sku))
            .Select(s => new StockAvailability(s.Sku, s.OnHandUnits - s.ReservedUnits, now))
            .ToListAsync(ct);
    }
}
```

`internal` is the wall. The test project still needs to see inside, so the module grants that one exception explicitly:

```xml
<!-- src/Modules/Inventory/NexusCommerce.Modules.Inventory/NexusCommerce.Modules.Inventory.csproj (excerpt) -->
<ItemGroup>
  <InternalsVisibleTo Include="NexusCommerce.Modules.Inventory.Tests" />
  <ProjectReference Include="..\NexusCommerce.Contracts.Inventory\NexusCommerce.Contracts.Inventory.csproj" />
  <ProjectReference Include="..\..\Orders\NexusCommerce.Contracts.Orders\NexusCommerce.Contracts.Orders.csproj" />
  <ProjectReference Include="..\..\..\BuildingBlocks\NexusCommerce.SharedKernel\NexusCommerce.SharedKernel.csproj" />
  <ProjectReference Include="..\..\..\BuildingBlocks\NexusCommerce.Outbox\NexusCommerce.Outbox.csproj" />
</ItemGroup>
```

The host knows only the module list:

```csharp
// src/NexusCommerce.Host/Program.cs
using Azure.Identity;

var builder = WebApplication.CreateBuilder(args);

if (builder.Configuration["KeyVault:Uri"] is { Length: > 0 } vaultUri)
    builder.Configuration.AddAzureKeyVault(new Uri(vaultUri), new DefaultAzureCredential());

builder.Services.AddOpenTelemetry().UseAzureMonitor();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddOutbox(builder.Configuration);        // relay plus the in-process transport, for now

IModule[] modules =
[
    new OrdersModule(), new PricingModule(), new InventoryModule(),
    new CreditModule(), new InvoicingModule(), new SupplierOnboardingModule(),
];
foreach (var module in modules) module.Register(builder.Services, builder.Configuration);

builder.Services.AddAuthentication().AddJwtBearer();
builder.Services.AddAuthorization();

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
foreach (var module in modules) module.MapEndpoints(app);
app.MapHealthChecks("/healthz");
app.Run();
```

#### Schema per module in Azure SQL, with an identity per module

Separate schemas stop accidental joins in code review. Separate **database identities** stop them at runtime. NexusCommerce gives the container app one **user-assigned managed identity per module**, and each module's connection string selects its own:

```text
ConnectionStrings__Orders    = Server=tcp:sql-nexus-prod.database.windows.net;Database=nexus;Authentication=Active Directory Managed Identity;User Id=<client id of id-nexus-orders>;Encrypt=True;
ConnectionStrings__Inventory = Server=tcp:sql-nexus-prod.database.windows.net;Database=nexus;Authentication=Active Directory Managed Identity;User Id=<client id of id-nexus-inventory>;Encrypt=True;
```

```sql
-- Run by the deployment pipeline's identity, which alone has DDL rights.
CREATE SCHEMA inventory AUTHORIZATION dbo;
CREATE USER [id-nexus-inventory] FROM EXTERNAL PROVIDER;
GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::inventory TO [id-nexus-inventory];

CREATE USER [id-nexus-orders] FROM EXTERNAL PROVIDER;
GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::orders TO [id-nexus-orders];
-- Deliberately no grants on inventory for Orders. A raw join now fails with a permission error.
```

Two details make this hold up in production:

- **Runtime identities get data rights only.** Migrations run in the pipeline under a separate identity with `ALTER` rights, so a module can't change another module's tables even through a stray migration.
- **One migrations history table per schema** (`inventory.__EFMigrationsHistory`), so each module's migrations are independent and can later move with it.

> 🔗 **Deep dive:** The trade-offs between a database per service, a schema per service and a shared database are laid out in [Services · Ch 3 · Who owns the data? — Database per service vs schema per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database).

#### Architecture tests that fail the build

The Services track shows the basic NetArchTest rule. NexusCommerce runs three layers of checks, because each catches a different shortcut.

**Layer 1: project references.** This catches the shortcut before a single type is written:

```csharp
// tests/NexusCommerce.ArchitectureTests/ProjectReferenceTests.cs
using System.Xml.Linq;

public class ProjectReferenceTests
{
    private static readonly string ModulesDir = Path.Combine(RepoRoot.Find(), "src", "Modules");

    private static IEnumerable<(string Project, string Target)> References() =>
        from csproj in Directory.EnumerateFiles(ModulesDir, "*.csproj", SearchOption.AllDirectories)
        let project = Path.GetFileNameWithoutExtension(csproj)
        from reference in XDocument.Load(csproj).Descendants("ProjectReference")
        let include = reference.Attribute("Include")!.Value.Replace('\\', '/')
        select (project, Path.GetFileNameWithoutExtension(include));

    [Fact]
    public void Modules_reference_only_contracts_and_building_blocks()
    {
        var offenders = References()
            .Where(r => r.Project.StartsWith("NexusCommerce.Modules."))
            .Where(r => !r.Target.StartsWith("NexusCommerce.Contracts.")
                     && r.Target is not ("NexusCommerce.SharedKernel" or "NexusCommerce.Outbox"))
            .Select(r => $"{r.Project} -> {r.Target}");

        Assert.Empty(offenders);
    }

    [Fact]
    public void Contracts_reference_nothing_but_the_shared_kernel()
    {
        var offenders = References()
            .Where(r => r.Project.StartsWith("NexusCommerce.Contracts."))
            .Where(r => r.Target != "NexusCommerce.SharedKernel")
            .Select(r => $"{r.Project} -> {r.Target}");

        Assert.Empty(offenders);
    }
}
```

**Layer 2: type dependencies.** This catches reflection tricks, copied types and anything that sneaks in through a shared package:

```csharp
// tests/NexusCommerce.ArchitectureTests/ModuleDependencyTests.cs
using NetArchTest.Rules;

public class ModuleDependencyTests
{
    private static readonly Dictionary<string, Assembly> Modules = new()
    {
        ["Orders"]    = typeof(OrdersModule).Assembly,
        ["Pricing"]   = typeof(PricingModule).Assembly,
        ["Inventory"] = typeof(InventoryModule).Assembly,
        ["Credit"]    = typeof(CreditModule).Assembly,
    };

    public static TheoryData<string, string> Pairs()
    {
        var data = new TheoryData<string, string>();
        foreach (var a in Modules.Keys)
            foreach (var b in Modules.Keys.Where(b => b != a))
                data.Add(a, b);
        return data;
    }

    [Theory, MemberData(nameof(Pairs))]
    public void A_module_never_depends_on_another_modules_internals(string module, string other)
    {
        var result = Types.InAssembly(Modules[module])
            .ShouldNot().HaveDependencyOn($"NexusCommerce.Modules.{other}")
            .GetResult();

        Assert.True(result.IsSuccessful,
            $"{module} reaches into {other}: " + string.Join(", ", result.FailingTypeNames ?? []));
    }

    [Fact]
    public void Only_the_module_class_is_public()
    {
        foreach (var (name, assembly) in Modules)
        {
            var result = Types.InAssembly(assembly)
                .That().AreNotNested()
                .And().DoNotImplementInterface(typeof(IModule))
                .Should().NotBePublic()
                .GetResult();

            Assert.True(result.IsSuccessful,
                $"{name} leaks public types: " + string.Join(", ", result.FailingTypeNames ?? []));
        }
    }

    [Fact]
    public void The_shared_kernel_stays_small()
    {
        var publicTypes = typeof(Money).Assembly.GetExportedTypes().Length;
        Assert.True(publicTypes <= 25,
            $"SharedKernel has {publicTypes} public types. Shared kernels grow into shared monoliths; move types into a module.");
    }
}
```

**Layer 3: the database.** The per-module identities above turn a cross-schema query into a runtime permission error, which the integration tests hit long before production does.

> **Aha!** The `The_shared_kernel_stays_small` test looks petty. It isn't. Every team that shares a kernel eventually finds it has quietly become a second, smaller monolith that everyone depends on. A hard cap forces the conversation "does `CustomerAddress` really belong to everyone?" at the moment someone tries to add it.

> 🔗 **Deep dive:** The first NetArchTest rule, and the trick of freezing the violation count and lowering it each sprint, are in [Services · Ch 2 · Breaking the monolith — Step 2: enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests).

#### Year 1: extracting Inventory to Container Apps with Service Bus

Four months after the walls went up, Inventory ticks every box on the readiness checklist. Warehouse stock feeds arrive as bursts of thousands of updates every 15 minutes, and they're making checkout latency spiky. Here's how it left, without a big bang.

**The plain-English algorithm:**

1. Freeze and version the contract: `IInventoryModule` and the `V1` events become the published API.
2. Switch the **outbox transport** for Orders' events from in-process to a Service Bus topic, while the monolith still consumes its own events from a subscription. Nothing else changes yet.
3. Create `Inventory.Host`, a tiny new host that calls the **same** `InventoryModule.Register` method, plus a Service Bus consumer.
4. Deploy it to Container Apps beside the monolith, in shadow mode: it consumes events into a copy of the data, and the results are compared.
5. Move the `inventory` schema to its own Azure SQL database, then cut over: the monolith's `IInventoryModule` registration is replaced by an HTTP adapter, and its Service Bus subscription for Inventory handlers is removed.
6. Delete the in-process Inventory code from the monolith's module list.

```mermaid
timeline
  title Extracting Inventory in year 1
  section Prepare
    Weeks 1 to 2 : Contract versioned as V1 : Architecture tests at zero violations
    Weeks 3 to 4 : Outbox transport switched to Service Bus : Monolith consumes its own events
  section Move
    Weeks 5 to 6 : Inventory host on Container Apps in shadow mode : Results compared daily
    Weeks 7 to 8 : Inventory data moved to its own database : Reads cut over, then writes
  section Finish
    Week 9 : In-process Inventory removed from the monolith : Runbook and alerts handed to the team
```

The new host is almost empty, because the module was already self-contained:

```csharp
// src/Inventory.Host/Program.cs
using Azure.Identity;
using Microsoft.Extensions.Azure;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddOpenTelemetry().UseAzureMonitor();
builder.Services.AddSingleton(TimeProvider.System);

var inventory = new InventoryModule();
inventory.Register(builder.Services, builder.Configuration);   // the same code that ran in the monolith

builder.Services.AddAzureClients(clients =>
{
    clients.AddServiceBusClientWithNamespace(builder.Configuration["ServiceBus:Namespace"]);
    clients.UseCredential(new DefaultAzureCredential());           // managed identity, no connection string
});
builder.Services.AddHostedService<OrderEventsConsumer>();           // topic "orders", subscription "inventory"
builder.Services.AddOutbox(builder.Configuration);                  // Inventory publishes StockReservedV1 the same way

builder.Services.AddAuthentication().AddJwtBearer();
builder.Services.AddAuthorization();

var app = builder.Build();
app.UseAuthentication();
app.UseAuthorization();
inventory.MapEndpoints(app);
app.MapHealthChecks("/healthz");
app.Run();
```

In the monolith, only the registration of the contract changes. Orders still depends on `IInventoryModule`; it just gets a different implementation:

```csharp
// src/NexusCommerce.Host/RemoteModules/InventoryHttpClient.cs
internal sealed class InventoryHttpClient(HttpClient http) : IInventoryModule
{
    public async Task<IReadOnlyList<StockAvailability>> GetAvailabilityAsync(
        IReadOnlyCollection<string> skus, CancellationToken ct)
    {
        using var response = await http.PostAsJsonAsync("/inventory/availability", skus, ct);
        response.EnsureSuccessStatusCode();
        return await response.Content.ReadFromJsonAsync<List<StockAvailability>>(ct) ?? [];
    }
}

// Program.cs: replace "new InventoryModule()" in the module list with this.
builder.Services.AddHttpClient<IInventoryModule, InventoryHttpClient>(c =>
        c.BaseAddress = new Uri("http://ca-inventory"))        // Container Apps internal ingress name
    .AddStandardResilienceHandler();
```

> **Watch out!** The interface survived extraction, but its **behaviour** didn't. An in-process call that never failed is now a network call that can time out. Orders' checkout must decide what to show when availability is unknown ("we'll confirm stock by email"), which is a product decision as much as a technical one. [Chapter 9](#dp-resilience) covers the timeouts and circuit breakers.

The Azure picture after extraction:

```mermaid
flowchart LR
  fd["Azure Front Door"]
  mono["Container Apps<br/>nexus-api monolith"]
  invsvc["Container Apps<br/>inventory service"]
  sb["Service Bus<br/>topic orders"]
  sql1["Azure SQL Database<br/>nexus, orders and credit schemas"]
  sql2["Azure SQL Database<br/>inventory"]
  kv["Key Vault"]
  ai["Application Insights"]
  fd --> mono
  mono -->|"outbox relay publishes"| sb
  sb -->|"subscription inventory"| invsvc
  mono -->|"availability over HTTP"| invsvc
  mono --> sql1
  invsvc --> sql2
  mono -.-> kv
  invsvc -.-> ai
```

On Container Apps, the inventory service scales on the **backlog** of its subscription rather than on CPU, using a KEDA scale rule:

```bicep
// infra/inventory.bicep (excerpt; identity-based scale rules need a recent API version, check the docs)
template: {
  scale: {
    minReplicas: 1
    maxReplicas: 20
    rules: [
      {
        name: 'orders-backlog'
        custom: {
          type: 'azure-servicebus'
          metadata: {
            namespace: serviceBusNamespaceName
            topicName: 'orders'
            subscriptionName: 'inventory'
            messageCount: '50'          // one replica per 50 waiting messages
          }
          identity: inventoryIdentity.id
        }
      }
    ]
  }
}
```

The service's managed identity gets the *Azure Service Bus Data Receiver* role on the `inventory` subscription, and the monolith's identity gets *Azure Service Bus Data Sender* on the `orders` topic. No connection strings anywhere.

> 🔗 **Deep dive:** Moving a module's data into its own database safely is covered in [Services · Ch 3 · Who owns the data? — Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely). Routing traffic gradually from old to new is [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern), with the pattern boundaries in [Chapter 6](#dp-strangler-acl). KEDA on Container Apps is in [Messaging · Ch 9 · Dapr, KEDA and cloud-native consumers — 8. KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps).

## Pattern: Bounded contexts and context mapping

### The core mechanics

A **bounded context** is a boundary inside which one model, and one vocabulary, is consistent. Inside the Credit context, "customer" means a credit account with a limit, and every class, table, test and conversation uses it that way. Cross the boundary into Invoicing and the same word means a legal entity that receives bills. Neither is wrong. They're different models of different concerns that happen to share a word.

> **Aha!** Say "football" in Manchester, Melbourne and Miami, and you'll get three different sports, three sets of rules and three shapes of ball. Nobody thinks one city is wrong. They're bounded contexts. Trouble starts only when you try to write one rulebook for all three.

The Services track teaches the definition and the context-map relationships. Here we go deeper into the two things that actually go wrong: **where** to draw the boundary, and **how** to translate across it.

#### Finding the boundary: seven tests

No single test is decisive. When several agree, you've found a seam.

1. **The language test.** Does the same word mean different things to different experts? "Customer" failed this four ways at NexusCommerce. Equally, if two teams use different words for the same thing ("SKU" vs "product code"), they may belong in one context.
2. **The invariant test.** Which rules must be true at the same moment? Credit's "exposure never exceeds the limit" has nothing to do with Orders' "at most 200 lines". Rules that never need to be checked together can live apart.
3. **The rate-of-change test.** Pricing rules change monthly. Identity rules change yearly. Putting them together means the slow one is redeployed for the fast one's changes.
4. **The expert test.** Who would you ask? Lavanya for pricing and contracts, Himani's finance team for invoicing, Kailash Gupta for anything touching LedgerPro. Different experts often mean different contexts.
5. **The lifecycle test.** Does the "same" thing exist at different times in different places? A buyer exists in Credit, being vetted, **weeks** before it exists in Orders. That's why Ritesh's "required delivery address" broke Credit.
6. **The pivotal-event test.** In event storming, some events mark a hand-over between groups of people: "Order submitted", "Credit approved", "Invoice issued". Boundaries often sit at these events.
7. **The conversation test.** If two parts of the system must exchange data synchronously on nearly every request, the boundary between them is probably in the wrong place.

And the smells that tell you a boundary is wrong:

| Smell | What it usually means |
|---|---|
| A class with 70 properties edited by four teams | Several contexts squeezed into one model |
| Services named after nouns: `CustomerService`, `ProductService` | Boundaries drawn around **entities** instead of **capabilities**; every workflow touches all of them |
| Two modules that must always be deployed together | They're one context, or the contract between them is leaking |
| A "shared" table everyone writes to | Nobody owns the concept, so nobody protects it |
| Constant chatty calls in both directions | The boundary cuts through the middle of one capability |

#### NexusCommerce's four customers

After the Friday whiteboard, the single `Customer` class became four models in four contexts, linked only by a shared identifier, `BuyerId`:

```mermaid
classDiagram
  class Buyer {
    <<Orders>>
    +BuyerId Id
    +string TradingName
    +List~DeliverySite~ Sites
    +List~Guid~ OrderingStaff
  }
  class CreditAccount {
    <<Credit>>
    +BuyerId Id
    +Money Limit
    +Money Exposure
    +PaymentTerms Terms
    +RiskRating Rating
  }
  class BillToParty {
    <<Invoicing>>
    +BuyerId Id
    +string LegalName
    +string VatNumber
    +LedgerProCode Code
  }
  class BuyerUser {
    <<Identity>>
    +Guid UserId
    +BuyerId Buyer
    +string Email
    +List~string~ Roles
  }
  Buyer .. CreditAccount : same BuyerId
  Buyer .. BillToParty : same BuyerId
  BuyerUser ..> Buyer : belongs to
```

Each model carries only what its context needs:

- **Orders' `Buyer`** has delivery sites and ordering staff. It doesn't know the credit limit.
- **Credit's `CreditAccount`** has a limit, exposure, payment terms and a risk rating. It can exist with no delivery site at all, which fixes Ritesh's bug for good.
- **Invoicing's `BillToParty`** has a legal name, a VAT number and the LedgerPro three-letter code. That code never leaves Invoicing, translated at the anti-corruption layer covered in [Chapter 6](#dp-strangler-acl).
- **Identity's `BuyerUser`** is a person who signs in. Most of that model is owned by Microsoft Entra External ID; NexusCommerce keeps only the link to a buyer and the roles.

The shared `BuyerId` is the only thing all four agree on. It's the **correlation identity**: it lets you follow one real-world company across contexts without sharing a model.

> **Watch out!** Don't let "shared ID" become "shared table". The temptation is to keep `dbo.Customers` with just an ID column "for referential integrity". Then someone adds a name column for convenience. Then a status. Six months later you have the 71-column class again. Each context owns its own table keyed by `BuyerId`, and there's no foreign key between schemas.

#### The context map

A **context map** shows the contexts and, more importantly, the **relationships** between them: who's upstream (their model flows to others), who's downstream, and what kind of agreement holds.

```mermaid
flowchart TB
  pri["Pricing"]
  ord["Orders"]
  inv["Inventory"]
  cre["Credit"]
  bil["Invoicing"]
  idn["Identity<br/>Microsoft Entra External ID"]
  sup["Supplier onboarding"]
  pay["PayRail<br/>external"]
  ledger["LedgerPro<br/>legacy ERP"]
  pri -->|"customer-supplier · quotes"| ord
  cre -->|"open host service · ICreditModule"| ord
  ord -->|"published language · OrderSubmittedV1"| inv
  ord -->|"published language · OrderDispatchedV1"| bil
  idn -->|"conformist · token claims"| ord
  pri -->|"conformist plus adapter"| pay
  bil -->|"anti-corruption layer"| ledger
  ord ---|"shared kernel · Money, Sku, BuyerId"| pri
  sup -.->|"separate ways · own supplier list"| bil
```

What the labels mean in NexusCommerce terms, beyond the textbook definitions:

| Relationship | At NexusCommerce | What it obliges people to do |
|---|---|---|
| **Customer–supplier** | Pricing (upstream) supplies quotes to Orders (downstream) | Pricing's planning includes Orders' needs; Orders gets a say in Pricing's roadmap |
| **Open host service** | Credit offers `ICreditModule` to anyone who needs a credit decision | Credit keeps one general-purpose, documented contract rather than custom endpoints per caller |
| **Published language** | Orders publishes `OrderSubmittedV1` and friends | Events are versioned and documented like a public API; breaking changes need a new version |
| **Conformist** | Orders accepts Entra's token claims as they are; Pricing accepts PayRail's API | No point negotiating with a vendor; conform, but isolate behind an adapter |
| **Anti-corruption layer** | Invoicing translates LedgerPro's "7Z" statuses and codes | All translation in one layer; LedgerPro's model never enters Invoicing's domain |
| **Shared kernel** | `Money`, `Sku`, `BuyerId` in `SharedKernel` | Changes need agreement from every team that uses it, which is exactly why it must stay tiny |
| **Separate ways** | Supplier Onboarding keeps its own supplier contact list | Duplication is accepted because integration would cost more than it saves |

> **Aha!** The relationship names aren't just diagram decoration. They're **political** agreements. "Customer–supplier" means the upstream team has promised to care about you. "Conformist" means they haven't, and won't. Saying which one you're in out loud saves months of frustration.

**The plain-English algorithm for drawing and using the map:**

1. Run an event storming session and mark the pivotal events.
2. Apply the seven boundary tests to each candidate cluster.
3. Name each context and write a one-paragraph glossary of its key terms.
4. For each pair of contexts that talk, decide the direction (upstream or downstream) and the relationship type.
5. Decide **where translation happens**: in the downstream's adapter (the default), in an anti-corruption layer (for messy upstreams), or in a published language (for many consumers).
6. Put the map in the repository, next to the code, and review it whenever a new cross-context dependency appears.

### Pattern boundaries

| Architectural trigger | Formal bounded contexts help? | Why |
|---|---|---|
| The same word means different things to different teams | **Yes** | This is the core signal |
| More than one team on one product | **Yes** | Ownership needs boundaries |
| Integrations with external systems that have their own models | **Yes** | Translation needs a home |
| A generic subdomain (email sending, identity, payments processing) | **Light touch** | Buy it; just isolate it behind an adapter |
| A single small team on a simple domain | **Light touch** | Know the idea; don't run workshops |

**When to use it:**

- Whenever a model is being stretched to mean several things. "Customer", "order" and "product" are the usual suspects.
- When planning modules or services. A bounded context is the best first guess for a module, and a module should almost never span two contexts.
- When integrating with legacy or third-party systems. The context map tells you where to put the anti-corruption layer.

**When NOT to use it:**

- **Contexts per entity.** `CustomerContext`, `ProductContext` and `OrderContext` aren't bounded contexts; they're tables with ambitions. A context is a **capability** (pricing, credit), which usually contains several entities.
- **Contexts per technical layer.** A "Data context" and a "UI context" miss the point entirely.
- **Too many, too early.** Splitting a three-person domain into nine contexts creates translation work with no ownership benefit.

**Hard boundaries and trade-offs:**

- **Duplication is the price.** Four customer models means four tables, four sets of validation and some duplicated fields. That's deliberate, but it isn't free.
- **Translation code accumulates.** Every relationship needs mapping, and every published language needs versioning.
- **Eventual consistency between contexts.** When a buyer's trading name changes in Orders, Invoicing's copy updates a moment later, through an event. Usually fine; occasionally visible.
- **A wrong boundary is expensive to move, but far less expensive inside a monolith.** That's the strongest argument for finding contexts in a modular monolith before turning them into services.

> **Boundary check:** A bounded context is about **models and language**, not deployment. Two contexts can share a process, and one context can, rarely, span several services. A service should almost never span two contexts.

> **Mini-challenge:** Prerna, the paint supplier, logs into the supplier portal and sees a page called "My customers", listing the retailers who buy her paint. Which of NexusCommerce's four customer models should that page use?

<details><summary>Answer</summary>

None of them, directly. To Prerna, a "customer" is a retailer **from a supplier's point of view**: a name, how much they've bought from her, and maybe their delivery regions. That's a fifth meaning, belonging to a supplier-facing context (or a read model in the supplier portal). It should be built from events such as `OrderSubmittedV1`, keyed by `BuyerId`, and it must **not** expose credit limits or another supplier's prices. Reusing `CreditAccount` or `Buyer` here would leak data and recreate the 71-property class.

</details>

### Monolith vs distributed

| | Inside the modular monolith | Across services |
|---|---|---|
| **A context is** | A module, with its own schema | One service, occasionally a small family of services |
| **Translation happens in** | Adapters inside the downstream module | Adapters in the downstream service, or an anti-corruption layer service |
| **Published language is** | Versioned C# records in a contracts project | Versioned schemas on the wire (JSON plus a registry or AsyncAPI document) |
| **Shared kernel is** | A small project referenced by several modules | A small, versioned package, or better, duplicated value types |
| **Moving a boundary costs** | A refactor and a schema migration | New APIs, data migration across databases, consumer coordination |

> **Watch out!** A shared kernel package across services is far more dangerous than a shared project in a monolith. In the monolith, a change to `Money` is compiled against every module at once, and the build tells you what broke. Across services, each service picks up the change on its own schedule, and two versions of `Money` can be on the wire at once. Many teams duplicate tiny value types per service instead.

> 🔗 **Deep dive:** How systems end up mirroring team structures is covered in [Services · Ch 2 · Breaking the monolith — Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart). Versioning a published language without breaking consumers is in [Messaging · Ch 10 · Schemas, testing and migration — Versioning strategies](#messaging-schemas/h-versioning-strategies).

### Azure and C# implementation

**The plain-English algorithm:**

1. Give each context its own model of "customer", keyed by `BuyerId`, in its own module and schema.
2. When Orders needs a credit decision, it uses its **own** port (`ICreditCheck`) in its own words, and an adapter translates to Credit's public contract.
3. When a context needs another's data regularly, it builds a local copy from integration events.
4. Migrate the old `dbo.Customers` table into the new per-context tables without downtime.
5. Publish every module's contract and event schemas where all teams can find them.

First, Credit's open host service. It's general-purpose: it doesn't know who's calling or why.

```csharp
// src/Modules/Credit/NexusCommerce.Contracts.Credit/ICreditModule.cs
namespace NexusCommerce.Contracts.Credit;

public interface ICreditModule
{
    Task<CreditDecision> RequestHoldAsync(RequestCreditHold request, CancellationToken ct);
    Task ReleaseHoldAsync(Guid holdId, string reason, CancellationToken ct);
}

public sealed record RequestCreditHold(Guid BuyerId, Guid ReferenceId, decimal Amount, string Currency);
public sealed record CreditDecision(bool Approved, Guid? HoldId, string? ReasonCode);
```

Orders doesn't call that directly from its domain. It has its own port, in its own language, and an adapter does the translation. This is Chapter 1's hexagonal architecture, applied **between modules**:

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Application/Ports/ICreditCheck.cs
namespace NexusCommerce.Modules.Orders.Application.Ports;

internal interface ICreditCheck
{
    Task<CreditCheckOutcome> ReserveFor(Order order, CancellationToken ct);
}

internal abstract record CreditCheckOutcome
{
    public sealed record Reserved(CreditHoldId Hold) : CreditCheckOutcome;
    public sealed record Refused(string Reason) : CreditCheckOutcome;
}
```

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Infrastructure/CreditModuleAdapter.cs
namespace NexusCommerce.Modules.Orders.Infrastructure;

internal sealed class CreditModuleAdapter(ICreditModule credit) : ICreditCheck
{
    public async Task<CreditCheckOutcome> ReserveFor(Order order, CancellationToken ct)
    {
        // Translate Orders' language (an order and its total) into Credit's (a hold for an amount).
        var decision = await credit.RequestHoldAsync(
            new RequestCreditHold(order.Buyer.Value, order.Id.Value, order.Total.Amount, order.Total.Currency), ct);

        return decision is { Approved: true, HoldId: { } holdId }
            ? new CreditCheckOutcome.Reserved(new CreditHoldId(holdId))
            : new CreditCheckOutcome.Refused(decision.ReasonCode ?? "credit-refused");
    }
}
```

When Credit becomes a service, `CreditModuleAdapter` is replaced by an HTTP adapter implementing the same `ICreditCheck`, and the Orders domain doesn't change at all.

Next, a **local copy** built from events. Invoicing needs each buyer's trading name on every invoice. Instead of calling Orders for every invoice, it keeps its own copy:

```csharp
// src/Modules/Invoicing/NexusCommerce.Modules.Invoicing/Application/UpdateBillToNameOnBuyerRenamed.cs
internal sealed class UpdateBillToNameOnBuyerRenamed(InvoicingDbContext db)
    : IIntegrationEventHandler<BuyerRenamedV1>
{
    public async Task HandleAsync(BuyerRenamedV1 e, CancellationToken ct)
    {
        var party = await db.BillToParties.FindAsync([new BuyerId(e.BuyerId)], ct);
        if (party is null) return;                       // not a billing customer yet: nothing to do
        if (party.NameVersion >= e.Version) return;      // already applied, or an older event arrived late
        party.Rename(e.TradingName, e.Version);
        await db.SaveChangesAsync(ct);
    }
}
```

The `Version` check matters: events can arrive twice or out of order once they travel through an outbox, so every handler that maintains a copy must be idempotent and must ignore stale updates.

#### Splitting `dbo.Customers` without downtime

The 71-column table didn't vanish overnight. Darshan, Ritesh and Nakul Sood moved it in five steps over three weeks:

1. **Create** `orders.Buyers`, `credit.CreditAccounts` and `invoicing.BillToParties`, each keyed by `BuyerId`.
2. **Backfill** each from `dbo.Customers` with a one-off script, column by column. Nakul's job checked row counts and checksums every night.
3. **Dual-write**: for two weeks, the old `Customer` save also wrote to the new tables, while every new read went to the new tables.
4. **Switch writes** module by module to the new tables only, with `dbo.Customers` kept read-only as a safety net.
5. **Drop** `dbo.Customers` after a full month-end close ran cleanly on the new tables, because Himani insisted, and she was right.

Ritesh wrote the Credit backfill and its checks. It was, as he put it later, "the ticket that taught me what my first ticket should have taught me".

> 🔗 **Deep dive:** The general playbook for moving data out of a shared database (backfill, dual-write, verify, cut over) is in [Services · Ch 3 · Who owns the data? — Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely).

**The Azure pieces for contexts:**

- **Azure SQL Database**: one schema per context while in the monolith, each with its own database identity, as shown in the modular monolith section.
- **Microsoft Entra External ID** owns the Identity context's sign-in model for buyer staff. NexusCommerce conforms to its tokens and maps the claims it needs (`buyer_id`, roles) in one place.
- **Azure API Center** can catalogue each context's APIs (and their versions) so teams discover contracts instead of reading each other's code. Check the current docs for event schema support; NexusCommerce keeps AsyncAPI documents for its integration events in the same repository as the contracts.

## Pattern: Aggregates

### The core mechanics

Inside a bounded context, you still need to answer a sharp question: **which objects must be changed together, in one transaction, so that a business rule is never broken?**

An **aggregate** is that cluster of objects. It has:

- a **root** entity, the only object outsiders may hold a reference to or call methods on;
- **inner** entities and value objects, reachable only through the root;
- a set of **invariants**: rules that must be true after every change, enforced by the root;
- a **consistency boundary**: one transaction changes one aggregate, and everything inside it is consistent at commit.

Vaughn Vernon's widely quoted rules of aggregate design sum it up:

1. Model **true invariants** in consistency boundaries.
2. Design **small** aggregates.
3. Reference other aggregates **by identity** only.
4. Use **eventual consistency** outside the boundary.

> **Aha!** A shrink-wrapped pallet in a warehouse. You move it as one unit, and its label (the root) tells you what's on it. You don't reach through the wrap to pull out one box; you go through the label, which updates the count. And the pallet doesn't contain the forklift or the lorry. It just has their reference numbers on the paperwork.

#### NexusCommerce's `Order` aggregate

Lavanya and Darshan wrote down what must **always** be true about an order, in her words:

1. An order has **at most 200 lines** (LedgerPro's invoice limit, and nobody can review more).
2. All lines are in **one currency**.
3. A SKU appears **once**; adding it again increases the quantity.
4. Each line meets the supplier's **minimum order quantity** (MOQ) when the order is submitted.
5. Once submitted, the lines **can't change**.
6. The order total **always equals** the sum of its lines.

And, just as important, what is **not** an invariant of the order, even though it feels like one:

- "The buyer has enough credit." That's Credit's rule about a `CreditAccount`, which many orders share.
- "The stock is available." That's Inventory's rule about a `StockItem`, which many orders compete for.

Those rules span aggregates owned by other contexts, so they're enforced **eventually**, by reservations and events, which is where sagas come in ([Chapter 3](#dp-saga)).

```mermaid
erDiagram
  ORDER ||--|{ ORDER_LINE : "contains up to 200"
  ORDER }o--|| BUYER : "references by BuyerId"
  ORDER }o--|| SUPPLIER : "references by SupplierId"
  ORDER }o--o| PRICE_QUOTE : "references by QuoteId"
  ORDER_LINE }o--|| PRODUCT : "references by Sku"
  ORDER {
    guid Id PK
    guid BuyerId "id only"
    guid SupplierId "id only"
    guid QuoteId "id only"
    string Status
    decimal TotalAmount
    string Currency
    rowversion Version "optimistic concurrency"
  }
  ORDER_LINE {
    int Id PK
    guid OrderId FK
    string Sku "id only"
    int Quantity
    decimal UnitPrice
    int MinimumOrderQuantity "copied at add time"
  }
```

Look at the relationships to `BUYER`, `SUPPLIER`, `PRICE_QUOTE` and `PRODUCT`: they're IDs, not navigation properties. Loading an order never loads a buyer. Saving an order never saves a product. That's rule 3 in practice, and it's what keeps the aggregate small and its transaction short.

Notice also `MinimumOrderQuantity` copied onto the line. The MOQ belongs to the supplier's catalogue, but the order needs it to enforce invariant 4 **inside** its own boundary, without loading another aggregate. Copying the value at the moment of adding the line is a standard aggregate technique: take a snapshot of what you need, and accept that it reflects the catalogue at that moment.

The order's lifecycle is a small state machine, and each transition is a method on the root:

```mermaid
stateDiagram-v2
  [*] --> Draft : buyer starts an order
  Draft --> Submitted : Submit checks lines and MOQ
  Submitted --> CreditApproved : credit hold placed
  Submitted --> Cancelled : credit refused
  CreditApproved --> Confirmed : stock reserved
  CreditApproved --> Cancelled : stock reservation failed
  Confirmed --> Dispatched : ShipWise label created
  Draft --> Cancelled : buyer abandons
  Confirmed --> Cancelled : buyer cancels before dispatch
  Dispatched --> [*]
  Cancelled --> [*]
```

**The plain-English algorithm for designing an aggregate:**

1. Write down the business rules that must **always** be true, in the domain expert's words.
2. For each rule, find the **smallest** set of objects that must change together to keep it true.
3. Choose the root: the object the outside world refers to.
4. Make every other object reachable only through the root. Outsiders hold the root's ID, never a reference to an inner object.
5. Move rules that span several aggregates out: make them eventual (events and reservations) or rethink the boundary.
6. Check the size: how many users change it at once, and how many child rows does loading it pull?
7. Add optimistic concurrency on the root, so two simultaneous changes can't silently overwrite each other.

### Pattern boundaries

The hardest part of aggregates is **size**. Here's how to tell when you got it wrong:

| Symptom | Diagnosis | Fix |
|---|---|---|
| Frequent concurrency conflicts on changes that have nothing to do with each other | **Too big** | Split it; reference by ID |
| Loading one aggregate pulls thousands of rows | **Too big** | Make the children their own aggregates, or move the view to a read model |
| An application service queries several aggregates to check one rule | **Too small**, or the rule is in the wrong place | Merge them, or make the rule eventual |
| One transaction updates three aggregates "to keep them in sync" | **Boundaries wrong** | Domain events and eventual consistency |
| An "aggregate" with no invariants at all | **Not an aggregate** | It's a CRUD entity; treat it as one |

**When to use it:**

- There are **invariants** that span several objects, and **concurrent writers** who could break them.
- The model has a meaningful lifecycle (draft, submitted, confirmed) with rules on each transition.
- You need a clear unit for transactions, events, concurrency and, later, partitioning.

**When NOT to use it:**

- **Reference data and CRUD.** A list of delivery regions, product descriptions or supplier contacts has no invariants worth a root.
- **Reads.** Query screens and reports don't need aggregates; they need projections. Loading whole aggregates to show a list is a common performance bug. Read models are [Chapter 4](#dp-cqrs-event-sourcing).
- **To model the database.** An aggregate is a consistency boundary, not a table diagram.

**Hard boundaries and trade-offs:**

- **Large collections.** An aggregate with an unbounded child collection (all of a buyer's orders, ever) will eventually fail. Invariant 1 (200 lines) is partly there to keep `Order` loadable.
- **Cross-aggregate rules become eventual.** "Never exceed the credit limit" can't be checked in the `Order` transaction. It becomes a reservation in Credit, with a compensating action if it fails.
- **Concurrency is per aggregate.** Optimistic concurrency stops lost updates, but a popular aggregate (a hot SKU's stock) becomes a bottleneck. That's a design signal, not a database problem.
- **Copying data in** (like the MOQ) means accepting that the copy can be stale. Decide explicitly whether that's acceptable for each rule.

> **Boundary check:** If a rule doesn't need to be true at the **same instant** as the change, it doesn't belong inside the aggregate. Make it eventual and keep the aggregate small.

> **Production war story:** NexusCommerce's first attempt in month 8 was a `BuyerAccount` aggregate holding the buyer's sites, users, credit limit **and all open orders**, "so the credit check is always consistent". During Trisha's spring promotion, 40 store managers ordered at once. Every submission changed the same `BuyerAccount` row, and **18%** of submissions failed with concurrency conflicts. The fix was the design in this section: one `Order` aggregate per order, and one `CreditAccount` aggregate in Credit that takes a small **hold** per order. Conflicts dropped to almost zero, and the credit rule became a reservation instead of a lock on the whole account.

### Monolith vs distributed

| | Inside the monolith | Across services |
|---|---|---|
| **Transaction scope** | One aggregate per transaction, by discipline | One aggregate per transaction, by necessity: there's no shared database |
| **Updating two aggregates at once** | Technically possible in one database; a smell | Impossible without a saga |
| **References** | By ID, even though a navigation property would compile | By ID, because the other aggregate is in another database |
| **Concurrency** | Row version on the root in Azure SQL | ETag on the document in Cosmos DB, or row version in each service's database |
| **Natural fit later** | The unit of partitioning (a Cosmos DB partition key per order) and of event streams | Same, plus the unit of saga steps |

> **Aha!** This is why aggregate design is worth doing **in the monolith**. If every transaction already changes exactly one aggregate, splitting contexts into services needs no new transaction design. If transactions routinely change three aggregates in two modules, every one of them becomes a saga the day you extract.

> 🔗 **Deep dive:** Optimistic concurrency with ETags and row versions, and why it prevents lost updates, is covered in [System Design · Ch 7 · CAP, PACELC and consistency models — Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates). Choosing an aggregate ID as a partition key is in [Chapter 5](#dp-sharding-index-static).

### Azure and C# implementation

**The plain-English algorithm:**

1. Put the small building blocks (`AggregateRoot`, `IDomainEvent`, strongly typed IDs) in the shared kernel.
2. Write the `Order` root with a private list of lines, a private constructor and a factory method.
3. Put every invariant in a method on the root, and raise a domain event when something meaningful happens.
4. Map it with EF Core: lines as an owned collection, IDs as value conversions, a row version for concurrency.
5. Test the invariants as plain unit tests, with no database.

```csharp
// src/BuildingBlocks/NexusCommerce.SharedKernel/AggregateRoot.cs
namespace NexusCommerce.SharedKernel;

public interface IDomainEvent
{
    DateTimeOffset OccurredAt { get; }
}

public interface IHasDomainEvents
{
    IReadOnlyList<IDomainEvent> TakeDomainEvents();
}

public abstract class AggregateRoot<TId> : IHasDomainEvents where TId : struct
{
    private readonly List<IDomainEvent> _domainEvents = [];

    public TId Id { get; protected set; }
    public byte[] RowVersion { get; private set; } = [];   // optimistic concurrency token

    protected void Raise(IDomainEvent domainEvent) => _domainEvents.Add(domainEvent);

    public IReadOnlyList<IDomainEvent> TakeDomainEvents()
    {
        var events = _domainEvents.ToArray();
        _domainEvents.Clear();
        return events;
    }
}
```

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Domain/Order.cs
namespace NexusCommerce.Modules.Orders.Domain;

internal enum OrderStatus { Draft, Submitted, CreditApproved, Confirmed, Dispatched, Cancelled }

internal sealed class Order : AggregateRoot<OrderId>
{
    public const int MaxLines = 200;
    private readonly List<OrderLine> _lines = [];

    private Order() { }   // for EF Core

    public BuyerId Buyer { get; private set; }
    public SupplierId Supplier { get; private set; }
    public DeliverySiteId DeliverySite { get; private set; }
    public QuoteId? Quote { get; private set; }
    public OrderStatus Status { get; private set; }
    public Money Total { get; private set; } = Money.Zero("GBP");
    public CreditHoldId? CreditHold { get; private set; }
    public DateTimeOffset? SubmittedAt { get; private set; }
    public IReadOnlyList<OrderLine> Lines => _lines;

    public static Order Draft(BuyerId buyer, SupplierId supplier, DeliverySiteId site, string currency) => new()
    {
        Id = OrderId.New(), Buyer = buyer, Supplier = supplier, DeliverySite = site,
        Status = OrderStatus.Draft, Total = Money.Zero(currency),
    };

    public void AddLine(Sku sku, int quantity, Money unitPrice, int minimumOrderQuantity)
    {
        EnsureStatus(OrderStatus.Draft, "add lines");
        if (quantity <= 0) throw new DomainException("Quantity must be positive.");
        if (unitPrice.Currency != Total.Currency)
            throw new DomainException($"This order is in {Total.Currency}; the line is in {unitPrice.Currency}.");

        var existing = _lines.SingleOrDefault(l => l.Sku == sku);       // invariant 3: one line per SKU
        if (existing is not null)
        {
            existing.Increase(quantity);
        }
        else
        {
            if (_lines.Count == MaxLines)                                // invariant 1
                throw new DomainException($"An order can have at most {MaxLines} lines.");
            _lines.Add(new OrderLine(sku, quantity, unitPrice, minimumOrderQuantity));
        }
        RecalculateTotal();                                              // invariant 6
    }

    public void Submit(DateTimeOffset now)
    {
        EnsureStatus(OrderStatus.Draft, "submit");
        if (_lines.Count == 0) throw new DomainException("An empty order can't be submitted.");

        var belowMoq = _lines.FirstOrDefault(l => l.Quantity < l.MinimumOrderQuantity);   // invariant 4
        if (belowMoq is not null)
            throw new DomainException(
                $"{belowMoq.Sku.Value}: {belowMoq.Quantity} is below the supplier's minimum of {belowMoq.MinimumOrderQuantity}.");

        Status = OrderStatus.Submitted;                                   // invariant 5 from here on
        SubmittedAt = now;
        Raise(new OrderSubmitted(Id, Buyer, Supplier, Total,
            [.. _lines.Select(l => new OrderSubmitted.Line(l.Sku, l.Quantity))], now));
    }

    public void ApproveCredit(CreditHoldId hold, DateTimeOffset now)
    {
        EnsureStatus(OrderStatus.Submitted, "approve credit");
        (CreditHold, Status) = (hold, OrderStatus.CreditApproved);
        Raise(new OrderCreditApproved(Id, hold, now));
    }

    public void Cancel(string reason, DateTimeOffset now)
    {
        if (Status is OrderStatus.Dispatched or OrderStatus.Cancelled)
            throw new DomainException($"A {Status} order can't be cancelled.");
        Status = OrderStatus.Cancelled;
        Raise(new OrderCancelled(Id, Buyer, CreditHold, reason, now));
    }

    private void RecalculateTotal() =>
        Total = _lines.Aggregate(Money.Zero(Total.Currency), (sum, l) => sum + l.LineTotal);

    private void EnsureStatus(OrderStatus expected, string action)
    {
        if (Status != expected)
            throw new DomainException($"Can't {action}: order {Id.Value} is {Status}, not {expected}.");
    }
}

internal sealed class OrderLine
{
    private OrderLine() { }   // for EF Core

    internal OrderLine(Sku sku, int quantity, Money unitPrice, int minimumOrderQuantity) =>
        (Sku, Quantity, UnitPrice, MinimumOrderQuantity) = (sku, quantity, unitPrice, minimumOrderQuantity);

    public Sku Sku { get; private set; }
    public int Quantity { get; private set; }
    public Money UnitPrice { get; private set; } = null!;
    public int MinimumOrderQuantity { get; private set; }
    public Money LineTotal => (UnitPrice * Quantity).Round();

    internal void Increase(int by) => Quantity += by;   // internal: only the root may call it
}
```

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Domain/OrderEvents.cs
internal sealed record OrderSubmitted(
    OrderId OrderId, BuyerId Buyer, SupplierId Supplier, Money Total,
    IReadOnlyList<OrderSubmitted.Line> Lines, DateTimeOffset OccurredAt) : IDomainEvent
{
    public sealed record Line(Sku Sku, int Quantity);
}

internal sealed record OrderCreditApproved(OrderId OrderId, CreditHoldId Hold, DateTimeOffset OccurredAt) : IDomainEvent;
internal sealed record OrderCancelled(OrderId OrderId, BuyerId Buyer, CreditHoldId? Hold, string Reason,
                                      DateTimeOffset OccurredAt) : IDomainEvent;
```

The EF Core mapping keeps the aggregate's shape: lines are **owned** by the order, so they're always loaded and saved with it, and nobody can query or save a line on its own.

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Infrastructure/OrderConfiguration.cs  (shape: check against your EF Core version)
internal sealed class OrderConfiguration : IEntityTypeConfiguration<Order>
{
    public void Configure(EntityTypeBuilder<Order> order)
    {
        order.ToTable("Orders", "orders");
        order.HasKey(o => o.Id);
        order.Property(o => o.Id).HasConversion(id => id.Value, v => new OrderId(v));
        order.Property(o => o.Buyer).HasConversion(id => id.Value, v => new BuyerId(v));
        order.Property(o => o.Supplier).HasConversion(id => id.Value, v => new SupplierId(v));
        order.Property(o => o.DeliverySite).HasConversion(id => id.Value, v => new DeliverySiteId(v));
        order.Property(o => o.Status).HasConversion<string>().HasMaxLength(20);
        order.Property(o => o.RowVersion).IsRowVersion();                 // SQL Server rowversion
        order.OwnsOne(o => o.Total, m =>
        {
            m.Property(x => x.Amount).HasColumnName("TotalAmount").HasPrecision(19, 4);
            m.Property(x => x.Currency).HasColumnName("Currency").HasMaxLength(3);
        });
        order.Ignore(o => o.Quote);          // mapped in the full file; omitted here for brevity
        order.Ignore(o => o.CreditHold);

        order.OwnsMany(o => o.Lines, line =>
        {
            line.ToTable("OrderLines", "orders");
            line.WithOwner().HasForeignKey("OrderId");
            line.Property<int>("Id");
            line.HasKey("Id");
            line.Property(l => l.Sku).HasConversion(s => s.Value, v => new Sku(v)).HasMaxLength(64);
            line.OwnsOne(l => l.UnitPrice, m =>
            {
                m.Property(x => x.Amount).HasColumnName("UnitPrice").HasPrecision(19, 4);
                m.Property(x => x.Currency).HasColumnName("UnitCurrency").HasMaxLength(3);
            });
            line.Ignore(l => l.LineTotal);
        });
        order.Navigation(o => o.Lines).UsePropertyAccessMode(PropertyAccessMode.Field);   // EF writes _lines, not Lines
    }
}
```

> **Watch out!** EF Core needs the `_lines` backing field to rebuild the aggregate, and it'll happily give you a `Lines` navigation you could `Include` from anywhere. That's fine **inside** the Orders module. The protection against other modules loading `Order` comes from `internal` and the architecture tests, not from EF Core.

And the invariants are tested without a database, as Chapter 1 promised:

```csharp
// tests/NexusCommerce.Modules.Orders.Tests/OrderTests.cs
public class OrderTests
{
    private static Money Gbp(decimal amount) => new(amount, "GBP");
    private static Order NewDraft() => Order.Draft(new BuyerId(Guid.NewGuid()), new SupplierId(Guid.NewGuid()),
                                                   new DeliverySiteId(Guid.NewGuid()), "GBP");

    [Fact]
    public void Adding_the_same_SKU_twice_increases_one_line()
    {
        var order = NewDraft();
        order.AddLine(new Sku("PRN-EMUL-10L"), 100, Gbp(24.00m), minimumOrderQuantity: 50);
        order.AddLine(new Sku("PRN-EMUL-10L"), 60, Gbp(24.00m), minimumOrderQuantity: 50);

        Assert.Single(order.Lines);
        Assert.Equal(160, order.Lines[0].Quantity);
        Assert.Equal(Gbp(3840.00m), order.Total);
    }

    [Fact]
    public void An_order_below_the_minimum_order_quantity_cannot_be_submitted()
    {
        var order = NewDraft();
        order.AddLine(new Sku("PRN-EMUL-10L"), 20, Gbp(24.00m), minimumOrderQuantity: 50);

        var ex = Assert.Throws<DomainException>(() => order.Submit(DateTimeOffset.UnixEpoch));
        Assert.Contains("below the supplier's minimum", ex.Message);
        Assert.Empty(order.TakeDomainEvents());
    }

    [Fact]
    public void Submitting_freezes_the_lines_and_raises_one_event()
    {
        var order = NewDraft();
        order.AddLine(new Sku("PRN-EMUL-10L"), 100, Gbp(24.00m), 50);
        order.Submit(DateTimeOffset.UnixEpoch);

        Assert.Throws<DomainException>(() => order.AddLine(new Sku("PRN-PRIMER-5L"), 10, Gbp(12.00m), 1));
        Assert.IsType<OrderSubmitted>(Assert.Single(order.TakeDomainEvents()));
    }

    [Fact]
    public void Mixing_currencies_is_refused() =>
        Assert.Throws<DomainException>(() =>
            NewDraft().AddLine(new Sku("PRN-EMUL-10L"), 100, new Money(28.00m, "EUR"), 50));
}
```

**The Azure pieces for aggregates:**

- **Azure SQL Database** with a `rowversion` column on each aggregate root's table; EF Core turns a stale write into a `DbUpdateConcurrencyException`, and the handler returns HTTP 409 so the buyer can refresh.
- When `Order` later moves to **Cosmos DB** for the multi-region platform, the aggregate maps naturally to **one document** with the lines embedded, the order ID (or buyer ID) as the partition key, and the document's **ETag** for concurrency. The aggregate boundary is the document boundary, which is no accident.

## Pattern: Domain events

### The core mechanics

A **domain event** is a record of something that happened in the domain that a domain expert cares about, named in the past tense: `OrderSubmitted`, `CreditHoldPlaced`, `StockReserved`. It's a **fact**. It can't be refused, only reacted to.

Domain events let one part of the model say "this happened" without knowing who's interested. The `Order` aggregate raises `OrderSubmitted` and returns. Whether that updates a monthly volume counter, places a credit hold or sends an email isn't the order's business.

There are two kinds, and confusing them causes most of the trouble:

| | Domain event | Integration event |
|---|---|---|
| **Audience** | The same bounded context (module) | Other contexts, modules or services |
| **Shape** | Domain types: `OrderId`, `Money`, `Sku` | Primitives and a versioned name: `OrderSubmittedV1` |
| **Freedom to change** | Refactor freely, like any internal class | A public API: version it, never break it |
| **Delivery** | In-process, usually inside the same transaction | Through an outbox, asynchronously, at least once |
| **NexusCommerce example** | `OrderSubmitted` updates Orders' `BuyerMonthlyVolume` | `OrderSubmittedV1` triggers Credit's hold and Inventory's reservation |

> **Aha!** A domain event is an **internal memo**: written in the team's jargon, sent to colleagues down the corridor, and rewritten whenever it's unclear. An integration event is a **press release**: reviewed, versioned, written for strangers, and impossible to un-send. You'd never forward an internal memo to the press as-is. Don't publish a domain event to Service Bus as-is either.

#### When to dispatch: the timing decision

The single most consequential choice is **when** handlers run relative to the database transaction.

| Timing | How it works | Strength | Weakness | Use it for |
|---|---|---|---|---|
| **Immediately, when raised** | A static helper calls handlers the moment the aggregate raises the event | Simple | Side effects happen before you know the save will succeed | Avoid |
| **Before commit, same transaction** | The aggregate collects events; `SaveChanges` dispatches them, then commits everything together | Atomic: the aggregate change and its in-module consequences commit or fail together | Handlers must not call external systems; the transaction grows | Updating **other aggregates in the same module** |
| **After commit** | Dispatch after `SaveChanges` succeeds | Side effects only after success | Lost if the process dies between commit and dispatch | Cache invalidation, non-critical in-process notifications |
| **After commit, via the outbox** | Write an outbox row in the transaction; a relay delivers it later | Reliable, at least once, survives crashes | Eventual; duplicates possible, so consumers must be idempotent | **Anything crossing a module or service boundary** |

NexusCommerce uses exactly two rows of that table: **before commit** for domain events handled inside the module, and **the outbox** for integration events. Nothing else.

**The plain-English algorithm:**

1. Aggregates **record** events in a private list when something meaningful happens. They never call handlers themselves.
2. The application handler calls the aggregate, then calls `SaveChangesAsync` once.
3. Inside `SaveChangesAsync`, before committing, the `DbContext` takes the events from every tracked aggregate.
4. It dispatches each event to its **in-module** handlers, which may change other aggregates in the **same** `DbContext`.
5. Those handlers may raise more events; repeat, with a hard limit on rounds.
6. For each event that matters outside the module, it maps it to a versioned **integration event** and adds an outbox row.
7. It commits: the aggregate, the handlers' changes and the outbox rows, in one transaction.
8. Later, the outbox relay delivers integration events to other modules (in-process today, Service Bus later), and their handlers deduplicate.

```mermaid
sequenceDiagram
  participant H as SubmitOrderHandler
  participant O as Order aggregate
  participant C as OrdersDbContext
  participant V as Volume handler in Orders
  participant S as Azure SQL orders schema
  participant R as Outbox relay
  participant K as Credit module handler
  H->>O: Submit
  O->>O: record OrderSubmitted
  H->>C: SaveChangesAsync
  C->>O: take domain events
  C->>V: dispatch OrderSubmitted
  V->>C: update BuyerMonthlyVolume aggregate
  C->>C: map to OrderSubmittedV1 and add outbox row
  C->>S: commit order, volume and outbox row together
  Note over R,S: a moment later
  R->>S: read unsent outbox rows
  R->>K: deliver OrderSubmittedV1
  K->>K: inbox check, then place credit hold
```

### Pattern boundaries

| Architectural trigger | Domain events help? | Why |
|---|---|---|
| A change in one aggregate has consequences for another in the same module | **Yes** | Keeps the aggregate small and the consequence explicit |
| Other modules need to react to something | **Yes, as integration events** | Decouples them in time and in code |
| You need an audit trail of business facts | **Yes** | Events are the facts; [Chapter 4](#dp-cqrs-event-sourcing) takes this further |
| You need a return value from the "handler" | **No** | That's a method call or a query; use the contract |
| A chain of handlers five levels deep | **No** | That's control flow hidden in events |

**When to use it:**

- **Side effects that belong to someone else.** Updating the buyer's monthly volume isn't the order's job, but it must happen when an order is submitted.
- **Decoupling modules.** Orders shouldn't know that Inventory, Credit and, later, the supplier portal all care about submissions.
- **Making business facts explicit.** The list of event names is often the best documentation of what a module does.

**When NOT to use it:**

- **As a disguised method call.** If the publisher waits for, or depends on, what a handler does, it's a command with extra steps.
- **CRUD notifications.** `CustomerUpdated` with every field in it is a change-data-capture feed, not a domain event. It tells consumers nothing about **why** something changed, and it couples them to your whole schema.
- **Event spaghetti.** Handler A raises an event that handler B handles, which raises one for C, then D. Nobody can trace the flow. NexusCommerce's `SaveChangesAsync` refuses more than five rounds, and code review questions anything past two.
- **Synchronising two aggregates that are always changed together.** That's one aggregate drawn as two.

**Hard boundaries and trade-offs:**

- **Pre-commit handlers must stay local.** No HTTP calls, no emails, no Service Bus. They run inside a database transaction that may still roll back.
- **Transactions get longer.** Every in-module handler adds work to the same transaction, which holds locks longer. Keep handlers small.
- **At-least-once means duplicates.** Integration event handlers will, eventually, see the same event twice. They must be idempotent.
- **Ordering isn't guaranteed across modules.** `OrderCancelledV1` can be handled before `OrderSubmittedV1` if retries interleave. Handlers need version checks or state checks.
- **Debugging is harder.** "Who changed this row?" now has an indirect answer. Trace IDs on outbox rows and structured logs in handlers are not optional.

> **Boundary check:** A domain event stops being a good idea the moment the publisher **needs** the handler's result, or the handler needs to call the outside world inside the transaction. The first is a method call; the second is an outbox message.

### Monolith vs distributed

| | Inside the modular monolith | Across services |
|---|---|---|
| **Domain events** | Dispatched in-process, before commit, inside one module | Exactly the same, inside each service |
| **Integration events** | Outbox row, relay delivers to in-process handlers of other modules | Outbox row, relay publishes to a Service Bus topic |
| **Duplicates** | Possible (relay retries), so handlers use an inbox | Certain over time, so handlers use an inbox |
| **What changes at extraction** | Nothing in the domain or handlers | Only the outbox **transport**, and the subscriber's host |

> **Aha!** NexusCommerce routes integration events **through the outbox even when everything runs in one process**. That looks like over-engineering until you see why. Each module has its own `DbContext`, so Credit's hold can't be in Orders' transaction anyway. And when Inventory was extracted in year 1, not one handler changed: the relay's transport was switched from in-process to Service Bus.

> 🔗 **Deep dive:** The outbox itself (why the dual write fails, the table design, the relay, duplicate detection and the inbox) is covered in full in [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write), with the EF Core write in [2. Write the order and the message in one SaveChanges](#messaging-outbox/h-2-write-the-order-and-the-message-in-one-savechanges), the relay in [3. The relay: a single-leader BackgroundService](#messaging-outbox/h-3-the-relay-a-single-leader-backgroundservice) and the consumer side in [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin). This chapter only shows where it plugs into the module.

> 🔗 **Deep dive:** The difference between commands, events and messages in general is in [Services · Ch 6 · Messaging and events — Messages, events and commands: three kinds of letters](#services-messaging/h-messages-events-and-commands-three-kinds-of-letters).

### Azure and C# implementation

**The plain-English algorithm:**

1. Use the `AggregateRoot` base class from the aggregates section, which records events and hands them over with `TakeDomainEvents`.
2. Write a tiny in-module dispatcher: find the handlers for an event type and call them.
3. Override `SaveChangesAsync` in the module's `DbContext` to dispatch domain events before commit, map them to integration events and add outbox rows.
4. Define integration events in the module's contracts project, versioned in the name.
5. Let the shared outbox building block relay rows through a pluggable transport: in-process now, Service Bus later.

```csharp
// src/BuildingBlocks/NexusCommerce.SharedKernel/DomainEventDispatcher.cs
namespace NexusCommerce.SharedKernel;

public interface IDomainEventHandler<in TEvent> where TEvent : IDomainEvent
{
    Task HandleAsync(TEvent domainEvent, CancellationToken ct);
}

public sealed class DomainEventDispatcher(IServiceProvider services)
{
    public async Task DispatchAsync(IDomainEvent domainEvent, CancellationToken ct)
    {
        var handlerType = typeof(IDomainEventHandler<>).MakeGenericType(domainEvent.GetType());
        var handle = handlerType.GetMethod(nameof(IDomainEventHandler<IDomainEvent>.HandleAsync))!;

        foreach (var handler in services.GetServices(handlerType))
            await (Task)handle.Invoke(handler, [domainEvent, ct])!;
    }
}
```

That's twenty lines, and it's all NexusCommerce needs. Libraries such as Wolverine do this and much more; MediatR, the long-time default for this job in .NET, moved to a commercial licence in 2025, so check licence terms before adopting it. You don't need either for the pattern.

An in-module handler, running before commit, inside the same transaction:

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Application/UpdateMonthlyVolumeOnOrderSubmitted.cs
internal sealed class UpdateMonthlyVolumeOnOrderSubmitted(OrdersDbContext db)
    : IDomainEventHandler<OrderSubmitted>
{
    public async Task HandleAsync(OrderSubmitted e, CancellationToken ct)
    {
        var month = BuyerMonthlyVolume.MonthOf(e.OccurredAt);
        var volume = await db.MonthlyVolumes.FindAsync([e.Buyer, e.Supplier, month], ct)
                     ?? db.MonthlyVolumes.Add(BuyerMonthlyVolume.Start(e.Buyer, e.Supplier, month)).Entity;

        volume.Add(e.Lines.Sum(l => l.Quantity));   // another aggregate, same DbContext, same transaction
    }
}
```

This is the counter behind Chapter 1's `IPurchaseHistory` port. Pricing reads it through Orders' public contract, `IOrdersModule.GetUnitsThisMonthAsync`, never through the table.

The integration event is a public contract, in primitives:

```csharp
// src/Modules/Orders/NexusCommerce.Contracts.Orders/OrderEvents.cs
namespace NexusCommerce.Contracts.Orders;

public sealed record OrderSubmittedV1(
    Guid OrderId, Guid BuyerId, Guid SupplierId, decimal Total, string Currency,
    IReadOnlyList<OrderSubmittedV1.Line> Lines, DateTimeOffset SubmittedAt)
{
    public sealed record Line(string Sku, int Quantity);
}

public sealed record OrderCancelledV1(Guid OrderId, Guid? CreditHoldId, string Reason, DateTimeOffset CancelledAt);
```

And the explicit mapping from memos to press releases. Not every domain event becomes public:

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Infrastructure/OrderIntegrationEvents.cs
internal static class OrderIntegrationEvents
{
    public static IEnumerable<object> From(IDomainEvent domainEvent) => domainEvent switch
    {
        OrderSubmitted s => [new OrderSubmittedV1(
            s.OrderId.Value, s.Buyer.Value, s.Supplier.Value, s.Total.Amount, s.Total.Currency,
            [.. s.Lines.Select(l => new OrderSubmittedV1.Line(l.Sku.Value, l.Quantity))], s.OccurredAt)],
        OrderCancelled c => [new OrderCancelledV1(c.OrderId.Value, c.Hold?.Value, c.Reason, c.OccurredAt)],
        _ => [],   // OrderCreditApproved is internal news: nobody outside Orders needs it yet
    };
}
```

Now the heart of it, the module's `DbContext`:

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Infrastructure/OrdersDbContext.cs
internal sealed class OrdersDbContext(DbContextOptions<OrdersDbContext> options, DomainEventDispatcher dispatcher)
    : DbContext(options), IUnitOfWork
{
    private const int MaxDispatchRounds = 5;

    public DbSet<Order> Orders => Set<Order>();
    public DbSet<BuyerMonthlyVolume> MonthlyVolumes => Set<BuyerMonthlyVolume>();
    public DbSet<OutboxMessage> Outbox => Set<OutboxMessage>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.HasDefaultSchema("orders");
        b.ApplyConfigurationsFromAssembly(typeof(OrdersDbContext).Assembly);
        b.ApplyOutboxConfiguration(schema: "orders");   // orders.OutboxMessages, from the building block
    }

    public override async Task<int> SaveChangesAsync(CancellationToken ct = default)
    {
        for (var round = 1; ; round++)
        {
            // 1. Take events from every tracked aggregate. Handlers may add more, hence the loop.
            var events = ChangeTracker.Entries<IHasDomainEvents>()
                .SelectMany(entry => entry.Entity.TakeDomainEvents())
                .ToList();
            if (events.Count == 0) break;
            if (round > MaxDispatchRounds)
                throw new InvalidOperationException(
                    $"Domain events are still cascading after {MaxDispatchRounds} rounds. That's event spaghetti.");

            foreach (var domainEvent in events)
            {
                // 2. In-module handlers, before commit, in this transaction.
                await dispatcher.DispatchAsync(domainEvent, ct);

                // 3. Public facts become outbox rows in the same transaction.
                foreach (var integrationEvent in OrderIntegrationEvents.From(domainEvent))
                    Outbox.Add(OutboxMessage.Create(integrationEvent, destination: "orders", Activity.Current));
            }
        }

        // 4. One commit: aggregates, handler changes and outbox rows. Or none of them.
        return await base.SaveChangesAsync(ct);
    }
}
```

Why override `SaveChangesAsync` rather than use a `SaveChangesInterceptor`? Both work; the Messaging track uses an interceptor for the outbox write. Here the override makes the order of operations, including the dispatch loop and its guard, visible in one place in the module that owns it.

The relay, from the shared outbox building block, sends rows through a transport. Swapping the transport is the whole extraction story for events:

```csharp
// src/BuildingBlocks/NexusCommerce.Outbox/Transports.cs
public interface IIntegrationEventTransport
{
    Task SendAsync(OutboxMessage message, CancellationToken ct);
}

// Month 8: deliver to other modules' handlers in this process, one DI scope per message.
internal sealed class InProcessTransport(IServiceScopeFactory scopes, IntegrationEventTypes types)
    : IIntegrationEventTransport
{
    public async Task SendAsync(OutboxMessage message, CancellationToken ct)
    {
        var eventType = types.Resolve(message.MessageType);          // "OrderSubmittedV1" to a CLR type
        var payload = JsonSerializer.Deserialize(message.Payload, eventType)!;
        var handlerType = typeof(IIntegrationEventHandler<>).MakeGenericType(eventType);
        var handle = handlerType.GetMethod("HandleAsync")!;

        await using var scope = scopes.CreateAsyncScope();
        foreach (var handler in scope.ServiceProvider.GetServices(handlerType))
            await (Task)handle.Invoke(handler, [payload, ct])!;     // each handler checks its inbox first
    }
}

// Year 1: the same outbox rows, published to a Service Bus topic.
internal sealed class ServiceBusTransport(ServiceBusClient client) : IIntegrationEventTransport
{
    private readonly ConcurrentDictionary<string, ServiceBusSender> _senders = new();

    public Task SendAsync(OutboxMessage message, CancellationToken ct) =>
        _senders.GetOrAdd(message.Destination, client.CreateSender)
            .SendMessageAsync(new ServiceBusMessage(message.Payload)
            {
                MessageId = message.MessageId,      // deterministic, so duplicate detection can help
                Subject = message.MessageType,
                ContentType = "application/json",
                ApplicationProperties = { ["traceparent"] = message.TraceParent },
            }, ct);
}
```

> **Watch out!** The in-process transport is still **at least once**. If the relay crashes after a handler succeeds but before it marks the row as sent, the handler runs again on restart. That's why Credit's hold handler checks an inbox table before acting, even in month 8. Teams that skip idempotency "because it's all in one process" discover the bug on the day they extract.

**The Azure pieces for domain and integration events:**

- **Azure SQL Database**: each module's outbox table lives in its own schema (`orders.OutboxMessages`), written in the same transaction as the aggregate.
- **Service Bus** (from year 1): one **topic per publishing module** (`orders`, `inventory`), one **subscription per consuming module or service**, duplicate detection enabled on the topic as a second safety net, and managed identity for both sender and receiver.
- **Application Insights**: the outbox row carries the W3C `traceparent`, so a trace runs from the buyer's HTTP request, through the commit, to the handler in another module or service.

## Pattern: Repository and Unit of Work

### The core mechanics

Two patterns from Martin Fowler's *Patterns of Enterprise Application Architecture* (2002), used everywhere and misused almost as often.

- A **repository** gives the domain a collection-like interface for **aggregates**: "get the order with this ID", "add this new order". It hides how they're stored. In DDD, there's **one repository per aggregate root**, never one per table, and never one for an inner entity like `OrderLine`.
- A **unit of work** keeps track of everything changed during a business operation and commits it all at once, in one transaction, at the end.

> **Aha!** A repository is the **librarian's desk**. You ask for a book by its number, or hand one in. You never wander into the stacks, and you never get handed half a book. The unit of work is the **basket at the checkout**: you collect everything you need, then pay once. Either everything is bought, or nothing is.

The key fact for .NET developers: **EF Core's `DbContext` already implements both.** A `DbSet` behaves like a repository, and the `DbContext` tracks changes and commits them in one `SaveChanges` call, which is a unit of work. Microsoft's own architecture guidance says as much. So the question is never "should I implement the repository pattern?" It's "**do I need another layer on top of the one I already have?**"

```mermaid
flowchart TB
  q1{"Does this request change an aggregate with invariants?"}
  read["Read side<br/>AsNoTracking projection or SQL straight into a DTO"]
  q2{"Must the use case be testable without EF Core, or hide storage from the domain?"}
  direct["Use the module's DbContext directly in the handler"]
  specific["One repository port per aggregate root<br/>GetAsync by ID and Add, little else"]
  never["Never a generic repository over DbSet"]
  q1 -->|"no"| read
  q1 -->|"yes"| q2
  q2 -->|"no"| direct
  q2 -->|"yes"| specific
  direct -.->|"avoid"| never
  specific -.->|"avoid"| never
```

At NexusCommerce, Orders and Pricing take the "specific repository" branch, because their use cases are tested with fakes and their domain mustn't know about EF Core. Supplier Onboarding takes the "use the `DbContext` directly" branch, like the layered admin screens in [Chapter 1](#dp-layered-hexagonal-clean). Every list screen takes the "read side" branch.

```mermaid
classDiagram
  class SubmitOrderHandler {
    +HandleAsync(SubmitOrder) SubmitOrderResult
  }
  class IOrderRepository {
    <<interface>>
    +GetAsync(OrderId) Order
    +Add(Order)
  }
  class IUnitOfWork {
    <<interface>>
    +SaveChangesAsync() int
  }
  class EfOrderRepository {
    -OrdersDbContext db
  }
  class OrdersDbContext {
    +DbSet~Order~ Orders
    +DbSet~OutboxMessage~ Outbox
    +SaveChangesAsync() int
  }
  class Order {
    +Submit(DateTimeOffset)
  }
  SubmitOrderHandler ..> IOrderRepository : loads the aggregate
  SubmitOrderHandler ..> IUnitOfWork : commits once
  EfOrderRepository ..|> IOrderRepository
  OrdersDbContext ..|> IUnitOfWork
  EfOrderRepository --> OrdersDbContext
  IOrderRepository ..> Order : returns whole aggregates
```

**The plain-English algorithm:**

1. Decide per module, using the flowchart, whether a repository port earns its place.
2. If it does, create **one** interface per aggregate root, in the application layer, with only the operations the use cases need.
3. Implement it in infrastructure with EF Core, loading the **whole** aggregate (owned collections come along automatically).
4. Expose `SaveChangesAsync` through a small `IUnitOfWork` interface implemented by the module's `DbContext`.
5. In each command handler: load through the repository, call methods on the aggregate, then call the unit of work **once**.
6. Send all queries around the repository, straight to projections.

### Pattern boundaries

The generic repository is the anti-pattern that every .NET team meets eventually:

```csharp
// The anti-pattern: a second, worse DbSet
public interface IRepository<T> where T : class
{
    IQueryable<T> Query();          // leaks EF Core to every caller, so nothing is hidden after all
    Task<T?> GetByIdAsync(object id);
    void Add(T entity);
    void Update(T entity);          // EF Core already tracks changes; this invites detached-entity bugs
    void Delete(T entity);          // deleting an OrderLine directly bypasses the Order's invariants
    Task SaveAsync();               // so each repository commits on its own, and the unit of work is gone
}
```

| Problem | Why it hurts |
|---|---|
| `IQueryable<T>` leaks | Callers write EF Core queries anyway, so the "abstraction" hides nothing, and fakes can't emulate EF's query translation |
| One repository per **table** | Encourages saving inner entities on their own, bypassing the aggregate root and its invariants |
| `SaveAsync` per repository | Two repositories, two commits: the unit of work is broken, and partial saves appear |
| `Update` methods | Fights EF Core's change tracking and causes "attached elsewhere" errors |
| Lowest common denominator | Hides `AsNoTracking`, split queries, compiled queries and bulk operations |

**When to use a specific repository:**

- The application layer must be **testable with fakes**, as in Chapter 1's clean modules.
- Loading an aggregate has **rules** (always the whole aggregate, never a partial one) that you want written once.
- The domain must not know about the storage technology, because it will change (SQL to Cosmos DB, for example).

**When NOT to use one:**

- **CRUD and simple modules.** Use the `DbContext` directly. It's already the pattern.
- **Queries.** Reads go straight to projections. A repository returning lists of aggregates for a grid is the classic performance bug.
- **Generic repositories, ever,** over EF Core.

**Hard boundaries and trade-offs:**

- **The unit of work never spans modules.** One `DbContext`, one module, one transaction. A handler that needs to change two modules is really two transactions joined by an integration event.
- **Fakes drift from reality.** An in-memory repository won't catch a missing index, a concurrency conflict or a translation error. Keep integration tests for each EF Core adapter against a real database.
- **Repositories hide cost.** `GetAsync` looks free; it may load 200 lines. That's acceptable for commands and a reason to keep aggregates small.

> **Boundary check:** A repository earns its place only on the **write side**, for **aggregate roots**, when something genuinely needs hiding. Everywhere else, EF Core's `DbContext` already is the repository and the unit of work.

### Monolith vs distributed

| | Inside the modular monolith | Across services |
|---|---|---|
| **Unit of work scope** | One module's `DbContext` | One service's database |
| **Tempting shortcut** | Sharing one connection and transaction between two modules' `DbContext`s with `UseTransaction` | A distributed transaction across services |
| **Why the shortcut fails** | It welds the modules together; the day one is extracted, that code has no equivalent | Two-phase commit is slow, fragile and unsupported by most brokers and cloud stores |
| **The right answer** | Local transaction plus outbox, then react in the other module | Local transaction plus outbox, then a saga if compensation is needed |

> 🔗 **Deep dive:** Why distributed transactions won't rescue you, and why the outbox is the honest alternative, is in [Messaging · Ch 3 · The dual-write trap and the outbox — Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you).

### Azure and C# implementation

**The plain-English algorithm:**

1. Define `IOrderRepository` and `IUnitOfWork` in Orders' application layer.
2. Implement the repository with EF Core; the owned lines load with the order automatically.
3. Let `OrdersDbContext` implement `IUnitOfWork`, so its `SaveChangesAsync` (with the domain event loop) is the single commit.
4. In the command handler, translate a concurrency conflict into a clear result.
5. Write list queries as projections that never touch the repository.

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Application/Ports/IOrderRepository.cs
internal interface IOrderRepository
{
    Task<Order?> GetAsync(OrderId id, CancellationToken ct);
    void Add(Order order);
}

internal interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}
```

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Infrastructure/EfOrderRepository.cs
internal sealed class EfOrderRepository(OrdersDbContext db) : IOrderRepository
{
    // Owned lines are always loaded with the order: you get the whole aggregate or nothing.
    public Task<Order?> GetAsync(OrderId id, CancellationToken ct) =>
        db.Orders.SingleOrDefaultAsync(o => o.Id == id, ct);

    public void Add(Order order) => db.Orders.Add(order);
}
```

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Application/SubmitOrderHandler.cs
internal enum SubmitOrderResult { Submitted, NotFound, Rejected, Conflict }

internal sealed class SubmitOrderHandler(
    IOrderRepository orders, IUnitOfWork unitOfWork, TimeProvider clock, ILogger<SubmitOrderHandler> log)
{
    public async Task<(SubmitOrderResult Result, string? Reason)> HandleAsync(OrderId id, CancellationToken ct)
    {
        var order = await orders.GetAsync(id, ct);
        if (order is null) return (SubmitOrderResult.NotFound, null);

        try
        {
            order.Submit(clock.GetUtcNow());          // invariants checked, OrderSubmitted recorded
            await unitOfWork.SaveChangesAsync(ct);    // events dispatched, outbox written, one commit
            return (SubmitOrderResult.Submitted, null);
        }
        catch (DomainException ex)
        {
            return (SubmitOrderResult.Rejected, ex.Message);
        }
        catch (DbUpdateConcurrencyException)
        {
            log.LogInformation("Order {OrderId} changed while being submitted", id.Value);
            return (SubmitOrderResult.Conflict, "The order was changed by someone else. Refresh and try again.");
        }
    }
}
```

The registration is two lines in the Orders module, and the fake for tests is a dictionary:

```csharp
// inside OrdersModule.Register
services.AddScoped<IOrderRepository, EfOrderRepository>();
services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<OrdersDbContext>());   // same instance as the repository uses
```

Reads skip all of it. The order list on the buyer's dashboard is a projection, with no tracking and no aggregate:

```csharp
// src/Modules/Orders/NexusCommerce.Modules.Orders/Application/Queries/OrderListQuery.cs
internal sealed record OrderSummary(Guid OrderId, OrderStatus Status, decimal Total, string Currency,
                                    int LineCount, DateTimeOffset? SubmittedAt);

internal sealed class OrderListQuery(OrdersDbContext db)
{
    public Task<List<OrderSummary>> ForBuyerAsync(BuyerId buyer, int page, CancellationToken ct) =>
        db.Orders
            .AsNoTracking()
            .Where(o => o.Buyer == buyer)
            .OrderByDescending(o => o.SubmittedAt)
            .Skip(page * 25).Take(25)
            .Select(o => new OrderSummary(o.Id.Value, o.Status, o.Total.Amount, o.Total.Currency,
                                          o.Lines.Count, o.SubmittedAt))
            .ToListAsync(ct);
}
```

> **Watch out!** `o.Id.Value` inside a projection relies on EF Core translating the value converter. It works for simple conversions, but test each projection against a real database, and select the converted property itself (`o.Id`) if your EF Core version won't translate the member access.

**The Azure pieces for repositories and units of work:**

- **Azure SQL Database**: each module's unit of work is a local transaction in its own schema, under its own managed identity, as set up in the modular monolith section.
- **Connection resilience**: enable EF Core's execution strategy for Azure SQL transient faults (`EnableRetryOnFailure` on the SQL Server provider). Because the unit of work commits once, the whole `SaveChangesAsync` can be retried as a unit; if you open explicit transactions, wrap them in the execution strategy (check the EF Core docs on connection resiliency).
- When Orders moves to **Cosmos DB** in a later chapter, `IOrderRepository` gets a Cosmos DB adapter. The unit of work becomes a single document write (or a transactional batch within one partition), which works precisely because the aggregate is one document.

## How these patterns combine

The five patterns in this chapter nest inside each other, and they plug into Chapter 1 below them and Chapters 3 to 6 above them:

```mermaid
flowchart TB
  bc["Bounded context<br/>one model, one language"]
  mod["Module<br/>contracts, internals, own schema"]
  inner["Chapter 1 layering inside<br/>clean, hexagonal or layered"]
  agg["Aggregates<br/>invariants, one per transaction"]
  repo["Repository and unit of work<br/>load whole, commit once"]
  de["Domain events<br/>in-module, before commit"]
  ob["Outbox row<br/>integration event"]
  tr["In-process transport today<br/>Service Bus tomorrow"]
  other["Other modules and services<br/>inbox, idempotent handlers"]
  saga["Chapter 3 · saga<br/>when steps can fail"]
  cqrs["Chapter 4 · read models<br/>built from the same events"]
  acl["Chapter 6 · anti-corruption layer<br/>at messy context edges"]
  bc --> mod --> inner --> agg
  agg --> repo
  agg --> de --> ob --> tr --> other
  other --> saga
  ob --> cqrs
  bc -.-> acl
```

How the pieces lean on each other:

- **Bounded contexts decide modules.** A module that spans two contexts will be torn in two directions by two sets of experts.
- **Modules choose their inner style** from Chapter 1. The wall is mandatory; the furniture is the team's choice.
- **Aggregates define the transaction.** Repositories load exactly one; the unit of work commits exactly one (plus in-module side effects and outbox rows).
- **Domain events connect aggregates inside a module; integration events connect modules.** The outbox is the hinge between them, and it's also the hinge that makes extraction a transport change.
- **Integration events feed later patterns.** When a cross-module workflow can fail halfway (credit approved, stock not reserved), it becomes a saga ([Chapter 3](#dp-saga)). When other contexts need fast queries over the same facts, the events feed read models ([Chapter 4](#dp-cqrs-event-sourcing)). Where a context meets LedgerPro, its edge becomes an anti-corruption layer ([Chapter 6](#dp-strangler-acl)).

> **Aha!** If you remember one sentence from this chapter, make it this: **one transaction, one aggregate, one module; everything else is an event.** Every pattern here is a way of keeping that sentence true.

## Production guardrails

- [ ] Every module has a `Contracts` project under its own namespace root, and everything else is `internal`.
- [ ] Architecture tests check project references, type dependencies and public surface, and they **block merges**.
- [ ] The shared kernel has a hard cap on public types, and every addition is discussed.
- [ ] Each module has its own `DbContext`, schema, migrations history table and runtime database identity with data rights on its own schema only.
- [ ] No module reads another module's tables; cross-module data comes from a contract call, an integration event or a local copy.
- [ ] Contracts are designed as if remote: batch calls, no entities, serialisable results.
- [ ] Every aggregate's invariants are written down in the domain expert's words, and each one has a unit test.
- [ ] Aggregates reference other aggregates by ID only, and each root has a row version or ETag.
- [ ] One command handler commits once; no handler changes two modules in one transaction.
- [ ] Pre-commit domain event handlers never call external systems; the dispatch loop has a round limit.
- [ ] Integration events are versioned in the name, made of primitives and written to an outbox in the same transaction.
- [ ] Integration event handlers are idempotent (inbox or version checks), even when delivered in-process.
- [ ] No generic repositories; queries bypass repositories and use projections.
- [ ] Every module has a written extraction-readiness score, reviewed each quarter, so "microservices?" is answered with data.

## War stories

> **Production war story: the confirmation for an order that never existed.** In month 9, a developer added a handler for `OrderSubmitted` that emailed the buyer a confirmation. It was registered as an in-module domain event handler, so it ran **before commit**. During a busy Monday, some submissions failed with concurrency conflicts and rolled back, but the emails had already gone: **57** buyers received confirmations for orders that didn't exist, and Trisha's team phoned to ask why their order history was empty. The handler moved to a consumer of `OrderSubmittedV1` behind the outbox, which only fires after a successful commit. A code review rule now says: "Pre-commit handlers touch the database and nothing else."

> **Production war story: the transaction that welded two modules.** To make "submit order and place credit hold" atomic, an engineer shared one SQL transaction between `OrdersDbContext` and `CreditDbContext` with EF Core's `UseTransaction`. It worked perfectly for five months. When Credit was scheduled for extraction in year 1, that one helper turned out to be used in **nine** code paths, each of which assumed the hold and the order committed together. Untangling it took longer than extracting the module. The replacement was the design you've just read: Orders commits and publishes `OrderSubmittedV1`; Credit places the hold and publishes its own event; the saga in [Chapter 3](#dp-saga) handles the failure cases. **Lesson:** a cross-module transaction is a promise you can't keep after extraction, so don't make it before.

> **Production war story: `IRepository` of everything.** A generic repository with an `IQueryable` `Query()` method was introduced "for testability" in month 6. By month 8, a dashboard endpoint called `orderRepository.Query().ToList()` and filtered in memory, loading **40,000** orders with their lines on every page view. The fake repository in the unit tests had five orders, so nothing failed until production. The generic repository was deleted, write-side repositories became per-aggregate with only `GetAsync` and `Add`, and the dashboard became a projection with paging. Page load time dropped from **6 seconds** to under 200 milliseconds.

## Interview corner

1. **What is a modular monolith, and why might you choose it over microservices?** One deployable divided into modules that each own a bounded context, a public contract and their own data, with the boundaries enforced by the build. You get ownership and clear seams without network failures, distributed data and operational overhead, and you keep the option to extract a module later because the seam already exists. Practise the follow-ups in [Interview bank · Junior and mid-level](#dp-interview-junior).
2. **How do you decide the boundary of an aggregate?** Start from invariants that must be true at the same instant, and find the smallest cluster of objects that must change together to keep them true. Reference other aggregates by ID, make cross-aggregate rules eventual, and check size against concurrency contention and load size. A strong answer gives an example of an aggregate that was too big, like a buyer account holding every order. More in [Interview bank · Senior](#dp-interview-senior).
3. **What's the difference between a domain event and an integration event, and when should each be dispatched?** Domain events are internal to a context, use domain types and can be dispatched before commit to update other aggregates in the same transaction. Integration events are public, versioned contracts made of primitives, written to an outbox in the same transaction and delivered at least once after commit, so consumers must be idempotent. Never publish a domain event directly to a broker.
4. **Is a generic repository over EF Core a good idea?** Usually not. `DbContext` already implements the repository and unit of work patterns; a generic wrapper leaks `IQueryable`, encourages per-table saving that bypasses aggregate roots, breaks the single commit and hides EF Core features. Use per-aggregate repositories on the write side only when you need to hide storage or test with fakes, and use projections for reads.
5. **How do you know a module is ready to become a service, and how would you extract it?** Its contract is stable, it owns its data with no cross-schema queries, most interactions are events, it has a different scaling, release or isolation need, and one team owns it. Then: switch the outbox transport to Service Bus, host the same module code in a new process on Container Apps, run it in shadow mode, move its schema to its own database, swap the in-process contract for an HTTP adapter and delete the old path. Expect this one in [Interview bank · Principal and architect](#dp-interview-principal), and compare the drawing of seams in [Services · Interview · Senior — Q21. How do you decide where to draw service boundaries?](#services-interview-senior/h-q21-how-do-you-decide-where-to-draw-service-boundaries).

## Key takeaways

- A **modular monolith** gives you ownership and seams without the network. Its walls are contracts, `internal`, a schema per module and architecture tests that block merges.
- Modules talk in exactly three ways: a **synchronous contract call**, an **integration event**, or a **local copy** built from events. Never by reading each other's tables.
- **Bounded contexts** are found with language, invariants, change rates, experts and lifecycles. "Customer" meaning four things means four models joined by one ID, not one 71-property class.
- The **context map** records political agreements as much as technical ones: customer–supplier, conformist, open host, published language, anti-corruption layer, shared kernel and separate ways.
- **Aggregates** guard invariants that must hold at the same instant. Keep them small, reference others by ID and make cross-aggregate rules eventual.
- **Domain events** are internal memos, dispatched before commit inside the module. **Integration events** are press releases, versioned and sent through an outbox, even in-process.
- EF Core's `DbContext` **is** a repository and a unit of work. Add per-aggregate repositories only where they hide something; never a generic one.
- One transaction, one aggregate, one module. When that holds, extracting a module to Container Apps and Service Bus is a transport swap, not a rewrite.
- Next: when a workflow across Orders, Credit, Payments and Inventory fails halfway, you need the saga in [Chapter 3](#dp-saga). The whole track's boundaries are summarised in the [pattern boundaries cheat sheet](#dp-cheatsheet).

## Sources

- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* (Addison-Wesley, 2003).
- Vaughn Vernon, *Implementing Domain-Driven Design* (Addison-Wesley, 2013).
- Vaughn Vernon, "Effective Aggregate Design", parts I to III (2011): https://www.dddcommunity.org/library/vernon_2011/
- Martin Fowler, "BoundedContext": https://martinfowler.com/bliki/BoundedContext.html
- Martin Fowler, "DDD_Aggregate": https://martinfowler.com/bliki/DDD_Aggregate.html
- Martin Fowler, "MonolithFirst": https://martinfowler.com/bliki/MonolithFirst.html
- Martin Fowler, "Domain Event": https://martinfowler.com/eaaDev/DomainEvent.html
- Martin Fowler, *Patterns of Enterprise Application Architecture* (2002), Repository and Unit of Work: https://martinfowler.com/eaaCatalog/repository.html and https://martinfowler.com/eaaCatalog/unitOfWork.html
- DDD Crew, context mapping reference: https://github.com/ddd-crew/context-mapping
- Chris Richardson, *Microservices Patterns* (Manning, 2018), and microservices.io patterns for aggregates, domain events and the transactional outbox: https://microservices.io/patterns/
- Microsoft Learn, ".NET Microservices: Architecture for Containerized .NET Applications", chapters on DDD-oriented microservices, domain events and the infrastructure persistence layer: https://learn.microsoft.com/dotnet/architecture/microservices/microservice-ddd-cqrs-patterns/
- Microsoft Learn, EF Core documentation: owned entity types, concurrency conflicts and connection resiliency: https://learn.microsoft.com/ef/core/
- Microsoft Learn, "Connect to Azure SQL with Microsoft Entra authentication" (managed identity users): https://learn.microsoft.com/azure/azure-sql/database/authentication-aad-overview
- Microsoft Learn, "Set scaling rules in Azure Container Apps": https://learn.microsoft.com/azure/container-apps/scale-app
- Microsoft Learn, Azure Service Bus topics, subscriptions and duplicate detection: https://learn.microsoft.com/azure/service-bus-messaging/
- Azure Architecture Center, Cloud Design Patterns catalogue: https://learn.microsoft.com/azure/architecture/patterns/
- Shopify Engineering, "Deconstructing the Monolith: Designing Software that Maximizes Developer Productivity" (2019): https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity
- Packwerk (Shopify's boundary-enforcement tool): https://github.com/Shopify/packwerk
- Prime Video Tech, "Scaling up the Prime Video audio/video monitoring service and reducing costs by 90%" (2023): https://www.primevideotech.com/
- NetArchTest: https://github.com/BenMorris/NetArchTest
