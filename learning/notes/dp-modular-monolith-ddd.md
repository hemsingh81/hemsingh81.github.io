---
title: Chapter 2 · Modular monolith and DDD building blocks
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce turned one shared codebase into strictly bounded modules with their own models, aggregates, domain events and honest repositories, and how one module was later moved out to Container Apps and Service Bus.
---

Think of a house for 14 people, without doors, and with one big cupboard for everybody. Somebody tidies a shelf in the evening, and in the morning you can't find your shoes. NexusCommerce's code is that house. After this chapter, you can build walls and doors inside one application, and say where each wall belongs. You'll also know what goes into the rooms: the pieces of Domain-Driven Design (DDD).

## Learning objectives

After reading this page, you'll be able to:

- Explain what makes a monolith modular
- Find bounded contexts with simple tests
- Design small aggregates that protect business rules
- Compare domain events with integration events
- Decide when you need a repository on top of EF Core

## In short

A **modular monolith** is one deployable (released unit) made of modules with real walls:

- a public contract (the official way in), and everything else internal (hidden);
- one database schema for each module;
- a build that fails when someone breaks a wall.

**Bounded contexts** (areas where words have one meaning) decide where the walls go. Inside each module:

- **aggregates** protect the rules that must always be true;
- **domain events** announce what happened;
- **repositories** with a **unit of work** save everything in one transaction.

Do this well in one process, where the compiler helps you. Then moving a service out later is only a change of transport (how messages travel), not a rewrite.

## Words you need

| Word | Simple meaning |
|---|---|
| Module | A part of the app with its own code and data, behind a public contract |
| Public contract | The only things other modules may use |
| Schema | A named group of tables inside a database |
| Bounded context | The area where a word has exactly one meaning |
| Aggregate | Objects that are always saved together and follow the same rules |
| Aggregate root | The one object that others use to change the aggregate |
| Invariant | A rule that must always be true |
| Value object | An object known by its values, not by an ID |
| Domain event | A fact inside one module, such as "order submitted" |
| Integration event | A message that other modules or services receive |
| Repository | A class that loads and saves one kind of aggregate |
| Unit of work | All changes are saved together in one step |
| Outbox | A table that keeps messages until they are sent |
| Eventual consistency | Data becomes correct after a short delay |

## The architectural crisis

Read this week day by day. Nobody is careless, and still something breaks almost every day.

It is **month 8**. NexusCommerce has 64 buyers, about 1,100 suppliers and **14 developers**. The pricing core from [Chapter 1](#dp-layered-hexagonal-clean) is clean and tested. Everything else still shares:

- one `NexusDbContext` with **96** `DbSet` properties;
- one migrations folder;
- one class called `Customer` with **71 properties**.

**Monday, 08:40.** Rohan joined three weeks ago. He is a junior .NET developer, quiet and careful. This is his first real ticket, from the delivery side: *"Make delivery address required for customers. ShipWise rejects labels without one."*

Rohan does it properly. He adds `[Required]` to `Customer.DeliveryAddress`. He writes a migration that fills the empty values and makes the column `NOT NULL`. He runs the Orders tests. All pass. Amit reviews it between two meetings and approves.

**Monday, 11:20.** After **38 minutes**, the main branch build fails. An Invoicing test fails. Bill-to parties (who receives the invoice) come from LedgerPro, the 15-year-old ERP, and they have no delivery address.

They are finance records, not places to deliver to. Someone on Slack suggests using the head office as the default address. Then the build passes.

**Tuesday, 10:15.** Production. **23** credit applications from new buyers fail with a validation error. The credit application flow creates a `Customer` row before the buyer has given any delivery site. This is because Credit checks a company before it may order anything. Rohan never opened a Credit file in his life.

He sends Amit a private message: "I broke credit. I'm really sorry."

Amit walks to his desk instead of typing. "You changed a class that four teams share, and nothing warned you. That is not your mistake. It is ours."

**Wednesday, 09:00.** Mary, buying manager at the national hardware-store chain, orders **2,400 tins** of Geeta's trade emulsion. Orders accepts it. Fulfilment can send only **900**.

- The Orders code checks stock with a raw SQL join directly on `inventory.StockLevels.QtyOnHand`.
- Last week the Inventory team moved reservations into a new table.
- So `QtyOnHand` now means stock *in the warehouse*, not stock *free to sell*.
- Inventory did not know that Orders was reading its tables.

**Thursday, 16:30.** Seema, the CFO, sends on a spreadsheet. **312 invoices** went out without VAT (tax). The Pricing team had changed `PriceQuote.Total` to be without tax, because TaxCalc now works at invoicing time. The Invoicing code read `pricing.Quotes.TotalAmount` directly and believed it included tax.

"Which number is right?" Seema asks. "And who decides?"

**Friday, 10:00.** Divya, head of product, takes the marker before you can. She writes **CUSTOMER** in the middle of the whiteboard and draws four arrows out of it.

"The word customer has four meanings," she says.

- "In Orders, it means the **buyer**: a shop chain with delivery sites and staff who order."
- "In Credit, it means a **credit account**: a limit, payment terms, and how much is owed."
- "In Invoicing, it means a **bill-to party**: a company with a VAT number and a LedgerPro code."
- "In Identity, it means a **person** who signs in."

She closes the pen. "That is four things. You have built one class."

Vikram, the CTO, has seen the Slack thread called *"microservices?"*. He shakes his head.

"Not yet. If we cannot keep a boundary inside one process, where the compiler helps us, we will not keep it across a network, where nothing helps."

You draw a picture of the week:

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

"Every dotted line is a dependency that nobody agreed to," you say. "Every shared table is a discussion that nobody had. We will fix both, without a rewrite and without microservices."

This is the plan, and also the plan of this chapter:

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

> 🔗 **Deep dive:** To learn the basics of DDD, see [Services · Ch 2 · Breaking the monolith — Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple). The basics are ubiquitous language, subdomains, bounded contexts, aggregates and context mapping.
>
> [Event storming: how SwiftBite found its seams](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams) shows the workshop for finding split points. This chapter expects you to know those. It goes deeper into boundaries, translation, aggregate size and event timing.

## Pattern: Modular monolith

You still release one application, but it is divided into modules. Each module owns its own code and data. Others can use only its public contract.

> [!IMPORTANT]
> A module never reads another module's tables. It asks through a contract, listens to an event or keeps its own copy.

### The core mechanics

A **modular monolith** is one deployable application divided into **modules**. Each module:

- matches one **bounded context** (one business capability with its own model);
- offers a small **public contract** (interfaces, request and response records, integration events) and keeps everything else `internal`;
- owns its **own data**, in its own database schema, and no other module touches those tables;
- talks to other modules only through their contracts. It either **calls** a public interface in the same process or **publishes** an integration event;
- is protected by **architecture tests** that fail the build when a rule is broken.

> **Aha!** Think of an office building shared by several companies. They share the lifts, the fire exits and the mail room (the host process, the runtime, the database server).
>
> - Each company has its own locked rooms (internal code) and its own file room (schema).
> - If you need something from another company, you ask at their **front desk** (public contract).
> - You do not walk into their file room, even if the door is unlocked.
> - A building inspector (the architecture tests) checks the locks every night.

The Services track introduces the idea. Here is the part that teams get wrong in practice: **what may cross a module boundary, and how.**

| May cross the boundary | Must never cross |
|---|---|
| A module's public interface, such as `IInventoryModule` | Another module's entities or aggregates |
| Request and response records made of simple types and shared-kernel value types (small types that all modules agree to share) | Another module's `DbContext`, repositories or EF Core configurations |
| Versioned integration events, such as `OrderSubmittedV1` | Another module's domain events (those are private notes) |
| Identifiers, such as `BuyerId` or `Sku` | Direct SQL against another module's schema |
| Read-only query results built for one known user of them | Shared static data that changes, or shared caches built on another module's internal details |

Modules may talk in exactly **three** ways, and each way has its own job:

| Mechanism | Use it when | NexusCommerce example | Cost |
|---|---|---|---|
| **Synchronous call** (wait for the answer) through the public interface | You need an answer **now** to continue | Orders asks Inventory "how many units of these SKUs are available?" | The two must work at the same time: if Inventory fails, Orders fails |
| **Integration event** through an outbox | Something happened and others may react later | Orders publishes `OrderSubmittedV1`. Inventory reserves and Credit holds. | Data is correct only after a short delay. Handlers must be idempotent. |
| **Local copy** kept up to date from events | You often need another module's data, for joins or lists | Orders keeps a `ProductNames` table updated from Catalogue's `ProductRenamedV1` | Data is stored twice and can be a little old |

The table does not include the fourth way that everyone tries first: **reading the other module's tables**. That is what broke Mary's order.

**The steps in plain English:**

1. Find the bounded contexts (use event storming and the language test in the next section). Each one becomes a module.
2. Give each module two projects: `Contracts` (public) and the module itself (internal).
3. Make every type in the module `internal` by default. The host sees only the module's registration class. That class registers the internal classes that implement the contracts.
4. Give each module its own `DbContext`, its own schema and its own migrations history table.
5. Replace every read of another module's table with one of the three ways above.
6. Give each module its own database user, with rights on its own schema only.
7. Add architecture tests for project references, namespaces and schemas. A failing test must block the merge.
8. Measure coupling (how tied parts are) over time: calls between modules, shared files in pull requests, build time per module.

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

Here is a buyer sending an order that uses three modules, all in one process:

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

Notice that the stock check is a **synchronous call**, because Orders wants to warn the buyer before the order is sent. The reservation and the credit hold happen **after** the order is saved, through an integration event.

This split matters later. When Inventory moves out of the process, the call becomes HTTP and the event goes over Service Bus, with the same contract.

> **Watch out!** A synchronous stock check is a **hint**, not a promise. Between the check and the reservation, someone else can take the stock. The real promise is the reservation. The business decides what happens when it fails. That is a saga, in [Chapter 3](#dp-saga).

### Pattern boundaries

| Architectural trigger | Modular monolith fits? | Why |
|---|---|---|
| 5 to roughly 50 engineers, one product | **Yes** | Clear ownership without the costs of distribution |
| Domain still changing, boundaries not certain | **Yes** | Moving a boundary is a code change, not a data move between services |
| Strong consistency needed across capabilities | **Yes** | One database server, local transactions where really needed |
| Little operations experience: no tracing, no on-call list | **Yes** | One thing to deploy, watch and debug |
| One module needs 20 times more computing power than the others | **Weak** | You must scale everything to scale one thing |
| Teams in different time zones need to release every day on their own | **Weak** | One deployment pipeline becomes the slow point |
| A module needs a separate legal boundary (card data, health data) | **No** | The separation must be physical, not only logical |
| Three developers and one small app | **No** | Folders are enough. Modules add work for nothing. |

**When to use it:**

- **By default** for a growing product with more than one team. Martin Fowler's "MonolithFirst" argument: you rarely know the right service boundaries early. Boundaries are much cheaper to move inside one codebase.
- When **Conway's Law** (software copies the team structure) starts to hurt. Teams form around capabilities and need ownership, but the business does not yet need each part to scale alone.
- As a **step towards** services. Each module could become a service, and its split line is already cut.

**When NOT to use it:**

- **Tiny apps.** If three developers can keep the whole app in their heads, the feature folders in [Services · Ch 1](#services-monolith) are enough.
- **"Modules in name only."** Folders called `Modules/Orders` that still share one `DbContext` and use each other's internal code. You get the extra work without the protection.
- **When the separation must be physical.** One capability may need its own network boundary, keys, scaling or failure area today. A module cannot give that.

**Hard boundaries and trade-offs:**

- **Shared fate.** One process means one memory and one thread pool. A memory leak in Supplier Onboarding's PDF reader can still stop checkout. Bulkheads inside one process are limited.
- **One runtime, one release.** All modules move to .NET 10 together and are released together. For example, an error in the supplier portal can hold back a finished change in Orders. Feature flags help, but they do not remove the tie.
- **Shared database server.** Separate schemas stop *logical* coupling, not the fight for *resources*. A heavy Inventory import can still take CPU and log I/O away from Orders.
- **Discipline fades without automatic checks.** The boundary is only as strong as the build that enforces it. For example, one small join across two schemas looks harmless on a Friday evening. By spring, nobody remembers it.
- **Calls in one process hide delay problems.** Code that calls `IInventoryModule` 200 times in a loop is fine when each call takes nanoseconds. It is a disaster at 20 milliseconds. Design contracts from the first day as if they were remote.

> **Boundary check:** A modular monolith is no longer enough when one module needs different **scaling**, **release timing**, **failure area** or **legal boundary** from the rest. Until then, it is usually the cheapest design that keeps teams out of each other's way.

How do you know that a module is **ready** to leave? NexusCommerce uses this checklist. It moves a module out only when most boxes are ticked:

- [ ] Its contract has not changed for at least two release cycles.
- [ ] It already owns its data: no queries across schemas, and its own database user.
- [ ] It mostly works through **events**, not synchronous calls.
- [ ] It has a **different** need for scaling, release timing or failure separation.
- [ ] One team owns it completely, including on-call duty.
- [ ] The platform basics exist: CI/CD (automatic build and release) for each service, tracing, Service Bus, secrets, dashboards.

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

Inventory is top right. It already works with events, and warehouse stock data arrives in sudden bursts that have nothing to do with checkout traffic. Invoicing has a strong reason to move (LedgerPro's batch times) but it is still tangled. So it must be separated first, which is part of [Chapter 6](#dp-strangler-acl).

> 🔗 **Deep dive:** For a scoring method to choose the first module to move out, see [Services · Ch 2 · Breaking the monolith — Step 3: decide which module to extract first](#services-breaking-monolith/h-step-3-decide-which-module-to-extract-first).

> **Production war story:** Two well-known public examples show both sides of this pattern.
>
> - Shopify kept its very large Rails monolith. It spent years **componentizing** it (cutting it into modules) into a modular monolith, instead of splitting it into microservices. It built a code-checking tool (Packwerk, open-sourced in 2020) to enforce module boundaries in CI.
> - In the other direction, Amazon's Prime Video team wrote in 2023 about one audio/video monitoring service. They moved it from a distributed, serverless design into a **single process**. This cut that service's infrastructure cost by over 90%.
>
> Neither story says services are bad. Both say: choose the process boundary **on purpose**.

### Monolith vs distributed

Every part of a well-built module has a matching part when it becomes a service. If each part matches one to one, moving it out is mostly simple mechanical work.

Rohan compares the two columns. "It's the same list with new names. So what's the difference?"

"On the left, a call can't get lost," says Kiran. "On the right, it can."

That one difference is the price of the right column:

| In the modular monolith | After extraction to a service |
|---|---|
| `Inventory.Contracts` project | An HTTP API contract and versioned event message shapes |
| Direct call to `IInventoryModule` | An HTTP or gRPC call through an adapter that implements the same interface |
| Integration event in the same process through the outbox relay | A message on a Service Bus topic, sent by the same outbox relay |
| `inventory` schema in the shared database | Its own Azure SQL database |
| A database user for each module | A managed identity for each service |
| Architecture tests that block references between modules | Separate repositories or pipelines, plus network rules and API Management |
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

> 🔗 **Deep dive:** [Services · Ch 2 · Breaking the monolith — The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith) covers the basics. [Services · Ch 3 · Who owns the data? — The shared-database trap](#services-data/h-the-shared-database-trap) explains why shared tables make every split painful.

### Azure and C# implementation

**The steps in plain English:**

1. Make one folder for each module. Each folder holds a `Contracts` project and an internal project with the real code.
2. Give contracts their own namespace root, so architecture rules can tell "contract" from "internal code" by the start of the name.
3. Give every module a registration class with the same shape, and let the host loop over them.
4. Give each module its own `DbContext`, schema, migrations history table and database identity.
5. Write architecture tests at three levels: project references, type dependencies and database permissions.
6. Later, move a module out. Use its registration in a new host, swap the in-process adapter for an HTTP one, and point the outbox relay at Service Bus.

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

There are two deliberate choices in this layout.

**Contracts are under `NexusCommerce.Contracts.*`, and internal code is under `NexusCommerce.Modules.*`.** Dependency rules match by the start of a namespace. Suppose contracts were `NexusCommerce.Inventory.Contracts`. Then a rule such as "Orders must not depend on `NexusCommerce.Inventory`" would also forbid the contract. Separate roots make the rules simple and exact.

**Each module chooses its inside style.** Pricing keeps Chapter 1's clean layers. Orders and Credit use `Domain/`, `Application/` and `Infrastructure/` folders inside one project, with architecture tests that guard the folders. Supplier Onboarding is simple layered CRUD. The module wall is required. What is inside is the owning team's choice.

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

Notice what is **not** in the contract: no `StockItem` entity, no `InventoryDbContext`, no "reserve" method. Orders' `OrderSubmittedV1` event starts the reservation. So Inventory decides **when** and **how** to reserve, and Orders cannot tie itself to Inventory's internal steps.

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

`internal` is the wall. The test project still needs to see inside, so the module allows that one exception openly:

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

The host knows only the list of modules:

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

Separate schemas help to stop accidental joins in code review. Separate **database identities** stop them while the program runs. NexusCommerce gives the container app one **user-assigned managed identity for each module**. Each module's connection string chooses its own identity:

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

Two details make this work in production:

- **Identities used while running get data rights only.** Migrations run in the pipeline under a separate identity with `ALTER` rights. So a module cannot change another module's tables, even through a wrong migration.
- **One migrations history table for each schema** (`inventory.__EFMigrationsHistory`). So each module's migrations are independent and can later move with it.

> 🔗 **Deep dive:** [Services · Ch 3 · Who owns the data? — Database per service vs schema per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database) sets out the trade-offs between these three choices.

#### Architecture tests that fail the build

The Services track shows the basic NetArchTest rule. NexusCommerce runs three layers of checks, because each one catches a different shortcut.

**Layer 1: project references.** This catches the shortcut before anyone writes a single type:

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

**Layer 2: type dependencies.** This catches reflection tricks (code that reads types while running), copied types and anything that gets in through a shared package:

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

**Layer 3: the database.** Because each module has its own identity, a query across schemas fails with a permission error. Integration tests hit this error long before production does.

> **Aha!** The `The_shared_kernel_stays_small` test looks fussy. It is not. Teams that share a kernel often find that it has slowly become a second, smaller monolith that everyone depends on. A firm size limit forces a talk at the moment someone tries to add something: "does `CustomerAddress` really belong to everyone?"

> 🔗 **Deep dive:** [Services · Ch 2 · Breaking the monolith — Step 2: enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests) shows the first NetArchTest rule. It also shows a trick: freeze the number of violations and lower it each sprint.

#### Year 1: extracting Inventory to Container Apps with Service Bus

Four months after the walls were built, Inventory ticks every box on the readiness checklist. Warehouse stock data arrives in bursts of thousands of updates every 15 minutes, and this makes checkout delay jump up and down. This is how Inventory left, without a big bang.

**The steps in plain English:**

1. Freeze and version the contract. `IInventoryModule` and the `V1` events become the published API.
2. Change the **outbox transport** for Orders' events from in-process to a Service Bus topic. The monolith still reads its own events from a subscription. Nothing else changes yet.
3. Create `Inventory.Host`, a very small new host. It calls the **same** `InventoryModule.Register` method and adds a Service Bus consumer.
4. Deploy it to Container Apps next to the monolith, in shadow mode. It reads events into a copy of the data, and the team compares the results.
5. Move the `inventory` schema to its own Azure SQL database. Then switch over. Replace the monolith's `IInventoryModule` registration with an HTTP adapter, and remove its Service Bus subscription for Inventory handlers.
6. Delete the old Inventory code from the monolith's module list.

> **Why Container Apps for Inventory, and not App Service?** Stock data comes in waves, thousands of updates every 15 minutes. Container Apps can watch the Service Bus topic and add copies only for Inventory. In App Service, all apps in one plan normally grow together, so checkout and Inventory would share machines again. App Service needs no image, which is less work. **I'd change when** the load is flat and there are only one or two apps. [Duel in detail](#why-app-service/h-app-service-or-container-apps)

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

The new host is almost empty, because the module already had everything it needed:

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

In the monolith, only the registration of the contract changes. Orders still depends on `IInventoryModule`. It only gets a different version of it:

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

> **Watch out!** The interface stayed the same after the move, but its **behaviour** did not. A call inside one process never failed. Now it is a network call that can time out. Orders' checkout must decide what to show when stock is unknown ("we'll confirm stock by email"). This is a product decision as much as a technical one. [Chapter 9](#dp-resilience) covers timeouts and circuit breakers.

This is the Azure picture after the move:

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

On Container Apps, the inventory service scales on the **backlog** (waiting messages) of its subscription, not on CPU. It uses a KEDA scale rule:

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

The service's managed identity gets the *Azure Service Bus Data Receiver* role on the `inventory` subscription. The monolith's identity gets *Azure Service Bus Data Sender* on the `orders` topic. There are no connection strings anywhere.

> 🔗 **Deep dive:**
>
> - [Services · Ch 3 · Who owns the data? — Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely) shows how to move a module's data into its own database safely.
> - [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern) shows how to move traffic slowly from old to new. The pattern's limits are in [Chapter 6](#dp-strangler-acl).
> - [Messaging · Ch 9 · Dapr, KEDA and cloud-native consumers — 8. KEDA on Azure Container Apps](#messaging-dapr-keda/h-8-keda-on-azure-container-apps) covers KEDA.

## Pattern: Bounded contexts and context mapping

This section tells you where the module walls should go. A **bounded context** is an area where each word has one clear meaning. Draw the walls there first.

### The core mechanics

A **bounded context** is a boundary inside which one model and one set of words stay consistent. Inside the Credit context, "customer" means a credit account with a limit. Every class, table, test and talk uses it that way.

Cross into Invoicing and the same word means a company that receives bills. Neither is wrong. They are different models of different things that happen to use the same word. For example, Mary's chain is one account in Credit. In Orders, it's a long list of stores that need paint.

> **Aha!** Say "football" in Manchester, Melbourne and Miami. You will get three different sports, three sets of rules and three shapes of ball. Nobody thinks one city is wrong. They are bounded contexts. Trouble starts only when you try to write one rule book for all three.

The Services track teaches the definition and the context-map relationships. Here we go deeper into the two things that really go wrong: **where** to draw the boundary, and **how** to translate across it.

#### Finding the boundary: seven tests

No single test decides it. When several tests agree, you have found a split point.

1. **The language test.** Does the same word mean different things to different experts? "Customer" had four meanings at NexusCommerce. Also, if two teams use different words for the same thing ("SKU" and "product code"), they may belong in one context.
2. **The invariant test.** Which rules must be true at the same moment? Credit's rule "exposure (money owed) never goes above the limit" has nothing to do with Orders' rule "at most 200 lines". Rules that are never checked together can live apart.
3. **The rate-of-change test.** Pricing rules change every month. Identity rules change once a year. If you keep them together, the slow one is released again for every change in the fast one.
4. **The expert test.** Who would you ask? Divya for pricing and contracts, Seema's finance team for invoicing, Vivek for anything about LedgerPro. Different experts often mean different contexts.
5. **The lifecycle test.** Does the "same" thing exist at different times in different places? A buyer exists in Credit, while being checked, **weeks** before it exists in Orders. That is why Rohan's "required delivery address" broke Credit.
6. **The pivotal-event test.** In event storming, some events mark a hand-over between groups of people: "Order submitted", "Credit approved", "Invoice issued". Boundaries are often at these events.
7. **The conversation test.** Suppose two parts must exchange data, waiting for the answer, on almost every request. Then the boundary between them is probably in the wrong place.

These signs tell you that a boundary is wrong:

| Smell | What it usually means |
|---|---|
| A class with 70 properties that four teams edit | Several contexts pushed into one model |
| Services named after things: `CustomerService`, `ProductService` | Boundaries drawn around **entities** instead of **capabilities** (things the business does). Every flow touches all of them. |
| Two modules that must always be released together | They are one context, or the contract between them is leaking |
| A "shared" table that everyone writes to | Nobody owns the idea, so nobody protects it |
| Many small calls in both directions all the time | The boundary cuts through the middle of one capability |

#### NexusCommerce's four customers

After the Friday whiteboard session, the single `Customer` class became four models in four contexts. The only link between them is a shared ID, `BuyerId`:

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

Each model keeps only what its context needs:

- **Orders' `Buyer`** has delivery sites and ordering staff. It does not know the credit limit.
- **Credit's `CreditAccount`** has a limit, exposure, payment terms and a risk rating. It can exist with no delivery site at all. This fixes Rohan's bug for good.
- **Invoicing's `BillToParty`** has a legal name, a VAT number and the LedgerPro three-letter code. That code never leaves Invoicing. It is translated at the anti-corruption layer in [Chapter 6](#dp-strangler-acl).
- **Identity's `BuyerUser`** is a person who signs in. Microsoft Entra External ID owns most of that model. NexusCommerce keeps only the link to a buyer and the roles.

The shared `BuyerId` is the only thing that all four agree on. It is the **correlation identity** (the linking ID). It lets you follow one real company across contexts without sharing a model.

> **Watch out!** Do not let "shared ID" become "shared table". It is tempting to keep `dbo.Customers` with only an ID column "for referential integrity" (so links stay correct). Then someone adds a name column to make things easier. Then a status. Six months later you have the 71-column class again. Each context owns its own table, keyed by `BuyerId`. There is no foreign key between schemas.

#### The context map

A **context map** shows the contexts and, more important, the **relationships** between them. It shows who is upstream (their model flows to others), who is downstream (they receive it), and what kind of agreement they have.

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

This is what the labels mean at NexusCommerce, beyond the textbook definitions:

| Relationship | At NexusCommerce | What it obliges people to do |
|---|---|---|
| **Customer–supplier** | Pricing (upstream) supplies quotes to Orders (downstream) | Pricing's plans include Orders' needs. Orders has a voice in Pricing's future work. |
| **Open host service** | Credit offers `ICreditModule` to anyone who needs a credit decision | Credit keeps one general, documented contract, not a special endpoint for each caller |
| **Published language** | Orders publishes `OrderSubmittedV1` and similar events | Events have versions and documents, like a public API. A breaking change needs a new version. |
| **Conformist** (accept their model) | Orders accepts Entra's token claims as they are. Pricing accepts PayRail's API. | You cannot negotiate with a vendor. Accept it, but keep it behind an adapter. |
| **Anti-corruption layer** | Invoicing translates LedgerPro's "7Z" statuses and codes | All translation is in one layer. LedgerPro's model never enters Invoicing's domain. |
| **Shared kernel** | `Money`, `Sku`, `BuyerId` in `SharedKernel` | Every team that uses it must agree to changes. That is why it must stay very small. |
| **Separate ways** | Supplier Onboarding keeps its own supplier contact list | The copy is accepted because joining them would cost more than it saves |

> **Aha!** The relationship names are not only decoration on a diagram. They are **agreements between people**. "Customer–supplier" means the upstream team has promised to care about you. "Conformist" means they have not, and will not. Saying openly which one you are in saves months of frustration.

**How to draw and use the map, step by step:**

1. Run an event storming session and mark the pivotal events.
2. Apply the seven boundary tests to each possible group.
3. Name each context and write a one-paragraph list of its key words and meanings.
4. For each pair of contexts that talk, decide the direction (upstream or downstream) and the type of relationship.
5. Decide **where translation happens**: in the downstream's adapter (the normal choice), in an anti-corruption layer (for messy upstreams), or in a published language (for many users).
6. Put the map in the repository, next to the code. Review it whenever a new dependency between contexts appears.

### Pattern boundaries

| Architectural trigger | Formal bounded contexts help? | Why |
|---|---|---|
| The same word means different things to different teams | **Yes** | This is the main sign |
| More than one team on one product | **Yes** | Ownership needs boundaries |
| Connections to outside systems that have their own models | **Yes** | Translation needs a place to live |
| A generic subdomain, not special to you (email sending, identity, payment processing) | **Light touch** | Buy it. Only keep it behind an adapter. |
| One small team on a simple domain | **Light touch** | Know the idea. Do not run workshops. |

**When to use it:**

- When one model is being stretched to mean several things. "Customer", "order" and "product" are the usual cases.
- When you plan modules or services. A bounded context is the best first guess for a module. A module should almost never cover two contexts.
- When you connect to old or outside systems. The context map shows where to put the anti-corruption layer.

**When NOT to use it:**

- **One context for each entity.** `CustomerContext`, `ProductContext` and `OrderContext` are not bounded contexts. They are only tables with big names. A context is a **capability** (pricing, credit), and it usually has several entities.
- **One context for each technical layer.** A "Data context" and a "UI context" miss the point completely.
- **Too many, too early.** Splitting a three-person domain into nine contexts creates translation work and gives no ownership benefit.

**Hard boundaries and trade-offs:**

- **Copying is the price.** Four customer models mean four tables, four sets of checks and some repeated fields. This is on purpose, but it is not free.
- **Translation code grows.** Every relationship needs mapping, and every published language needs versions.
- **Delayed consistency between contexts.** When a buyer's trading name changes in Orders, Invoicing's copy updates a moment later, through an event. This is usually fine and sometimes visible.
- **Moving a wrong boundary is costly, but much cheaper inside a monolith.** This is the strongest reason to find contexts early. Find them in a modular monolith, before you turn them into services.

> **Boundary check:** A bounded context is about **models and words**, not deployment. Two contexts can share one process. Rarely, one context can cover several services. A service should almost never cover two contexts.

> **Mini-challenge:** Geeta, the paint supplier, signs in to the supplier portal. She sees a page called "My customers", which lists the shops that buy her paint. Which of NexusCommerce's four customer models should that page use?

<details><summary>Answer</summary>

None of them directly. For Geeta, a "customer" is a shop **seen from a supplier's side**: a name, how much it has bought from her, and maybe its delivery areas. That is a fifth meaning.

It belongs to a context for suppliers (or a read model in the supplier portal). Build it from events such as `OrderSubmittedV1`, keyed by `BuyerId`. It must **not** show credit limits or another supplier's prices.

If you reuse `CreditAccount` or `Buyer` here, you leak data and build the 71-property class again.

</details>

### Monolith vs distributed

Amit is worried about the walls that you drew. "And if one of them is in the wrong place?"

"Now? Then we move some code and a table," you say. "Later, when it's a service? Then two teams, two databases and everybody who uses the API have to move with it."

So make your mistakes early. The last row of the table compares the price:

| | Inside the modular monolith | Across services |
|---|---|---|
| **A context is** | A module, with its own schema | One service, sometimes a small group of services |
| **Translation happens in** | Adapters inside the downstream module | Adapters in the downstream service, or an anti-corruption layer service |
| **Published language is** | Versioned C# records in a contracts project | Versioned message shapes sent over the network (JSON plus a registry or AsyncAPI document) |
| **Shared kernel is** | A small project used by several modules | A small, versioned package. Even better, each service has its own copy of the value types. |
| **Moving a boundary costs** | A code change and a schema migration | New APIs, data moves between databases, agreement with the users of the API |

> **Watch out!** A shared kernel package between services is much more dangerous than a shared project in a monolith. In the monolith, a change to `Money` is compiled with every module at once, and the build shows what broke. With services, each one takes the change at its own time. Two versions of `Money` can be on the network at once. So many teams copy tiny value types into each service instead.

> 🔗 **Deep dive:** [Services · Ch 2 · Breaking the monolith — Conway's Law: your architecture will copy your org chart](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart) shows how systems copy team structures. [Messaging · Ch 10 · Schemas, testing and migration — Versioning strategies](#messaging-schemas/h-versioning-strategies) shows how to version a published language without breaking its users.

### Azure and C# implementation

**The steps in plain English:**

1. Give each context its own model of "customer", keyed by `BuyerId`, in its own module and schema.
2. When Orders needs a credit decision, it uses its **own** port (`ICreditCheck`) in its own words. An adapter translates to Credit's public contract.
3. When a context often needs another context's data, it builds a local copy from integration events.
4. Move the old `dbo.Customers` table into the new tables for each context, without downtime.
5. Publish every module's contract and event message shapes where all teams can find them.

First, Credit's open host service. It is general: it does not know who calls it or why.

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

Orders' domain does not call that directly. It has its own port, in its own language, and an adapter does the translation. This is Chapter 1's hexagonal architecture, used **between modules**:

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

When Credit becomes a service, an HTTP adapter with the same `ICreditCheck` replaces `CreditModuleAdapter`. The Orders domain does not change at all.

Next, a **local copy** built from events. Invoicing needs each buyer's trading name on every invoice. It does not call Orders for every invoice. It keeps its own copy:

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

The `Version` check matters. When events go through an outbox, they can arrive twice or in the wrong order. So every handler that keeps a copy must be idempotent and must ignore old updates.

#### Splitting `dbo.Customers` without downtime

The 71-column table did not disappear in one night. Amit, Rohan and Rahul moved it in five steps over three weeks:

1. **Create** `orders.Buyers`, `credit.CreditAccounts` and `invoicing.BillToParties`, each keyed by `BuyerId`.
2. **Backfill** (copy old data into) each one from `dbo.Customers` with a one-time script, column by column. Rahul's job checked row counts and checksums every night.
3. **Dual-write**: for two weeks, saving the old `Customer` also wrote to the new tables. All new reads used the new tables.
4. **Switch writes** module by module to the new tables only. `dbo.Customers` stayed read-only as a safety net.
5. **Drop** `dbo.Customers` only after a full month-end close ran cleanly on the new tables. Seema insisted, and she was right.

Rohan wrote the Credit backfill and its checks. Later he said it was "the ticket that taught me what my first ticket should have taught me".

> 🔗 **Deep dive:** [Services · Ch 3 · Who owns the data? — Migrating data out of the monolith safely](#services-data/h-migrating-data-out-of-the-monolith-safely) gives the general steps for moving data out of a shared database (backfill, dual-write, verify, switch over).

**The Azure pieces for contexts:**

- **Azure SQL Database**: one schema for each context while in the monolith, each with its own database identity, as shown in the modular monolith section.
- **Microsoft Entra External ID** owns the sign-in model of the Identity context for buyer staff. NexusCommerce accepts its tokens as they are. It maps the claims it needs (`buyer_id`, roles) in one place.
- **Azure API Center** can list each context's APIs (and their versions), so teams find contracts instead of reading each other's code. Check the current docs for event message shape support. NexusCommerce keeps AsyncAPI documents for its integration events in the same repository as the contracts.

### One owner for each fact, copies for reading

"Data must live in one place" is only half true. Each **fact** needs one **owner**, the only part that may change it. Others may keep a **copy to read**.

Think of your birth date. One office keeps the official record. Your bank has a copy, and it doesn't ring the office each time you log in.

First check that it really is one fact. Two fields that look alike can mean different things.

| Looks the same | Really is |
|---|---|
| Delivery address | Where goods should go now |
| Invoice address | Who was billed, and where |

An **issued invoice must keep the old address**. It records what was true that day. Updating it would rewrite history.

When a copy does need to follow the owner, the owner publishes an event, and the others update their copy. The copy can be a little late.

For each shared piece of data, ask:

1. Who may change it, and by which rules?
2. Who only reads it?
3. How old may the copy be?
4. Is this a current value, or a record of the past?

Calling the owner every time also works, but then you can't work while it's down. Use a call when the answer must be fresh, such as a credit limit at the moment of an order.

**The mistake** is to let two modules edit the same fact. Then nobody can say which value is right.

## Pattern: Aggregates

An **aggregate** is a group of objects that change together and follow the same rules. It answers one question: what must be saved in one transaction?

### The core mechanics

Inside a bounded context, you still need to answer a clear question: **which objects must change together, in one transaction, so that a business rule is never broken?**

For example, an order and its lines belong together, because the total must always fit the lines. The buyer's next order doesn't belong to them.

An **aggregate** is that group of objects. It has:

- a **root** entity, the only object that outside code may keep a reference to or call methods on;
- **inner** entities and value objects, which you can reach only through the root;
- a set of **invariants**: rules that must be true after every change, and the root enforces them;
- a **consistency boundary**: one transaction changes one aggregate, and everything inside it is consistent when saved.

Vaughn Vernon's well-known rules of aggregate design are:

1. Model **true invariants** in consistency boundaries.
2. Design **small** aggregates.
3. Reference other aggregates **by identity** only.
4. Use **eventual consistency** outside the boundary.

> **Aha!** Think of a wrapped pallet (a stack of boxes on a board) in a warehouse. You move it as one unit. Its label (the root) tells you what is on it. You do not push through the wrapping to take out one box. You go through the label, which updates the count. The pallet does not contain the forklift or the lorry. Its papers only have their reference numbers.

#### NexusCommerce's `Order` aggregate

Divya and Amit wrote down, in her words, what must **always** be true about an order:

1. An order has **at most 200 lines** (LedgerPro's invoice limit, and nobody can check more).
2. All lines use **one currency**.
3. A SKU appears **once**. Adding it again increases the quantity.
4. When the order is sent, each line meets the supplier's **minimum order quantity** (MOQ, the smallest amount you can order).
5. After the order is sent, the lines **cannot change**.
6. The order total is **always equal** to the sum of its lines.

It is just as important to say what is **not** an invariant of the order, even if it feels like one:

- "The buyer has enough credit." That is Credit's rule about a `CreditAccount`, which many orders share.
- "The stock is available." That is Inventory's rule about a `StockItem`, which many orders compete for.

Those rules cover aggregates that other contexts own. So they are enforced **after some time**, by reservations and events. This is where sagas are needed ([Chapter 3](#dp-saga)).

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

Look at the links to `BUYER`, `SUPPLIER`, `PRICE_QUOTE` and `PRODUCT`. They are IDs, not navigation properties (object links). Loading an order never loads a buyer. Saving an order never saves a product. This is rule 3 in practice. It keeps the aggregate small and its transaction short.

Notice also that `MinimumOrderQuantity` is copied onto the line. The MOQ belongs to the supplier's catalogue. But the order needs it to enforce invariant 4 **inside** its own boundary, without loading another aggregate.

Copying the value when the line is added is a normal aggregate method. You take a snapshot (copy at one moment) of what you need. You accept that it shows the catalogue at that moment.

The order's life cycle is a small state machine. Each change of state is a method on the root:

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

**Steps for designing an aggregate:**

1. Write down the business rules that must **always** be true, in the domain expert's words.
2. For each rule, find the **smallest** set of objects that must change together to keep it true.
3. Choose the root: the object that the outside world refers to.
4. Make every other object reachable only through the root. Outside code keeps the root's ID, never a reference to an inner object.
5. Move rules that cover several aggregates out. Make them eventual (events and reservations) or change the boundary.
6. Check the size. How many users change it at the same time? How many child rows does loading it bring in?
7. Add optimistic concurrency (check for changes at save time) on the root. Then two changes at the same time cannot silently overwrite each other.

### Pattern boundaries

The hardest part of aggregates is their **size**. These signs show that you got it wrong:

| Symptom | Diagnosis | Fix |
|---|---|---|
| Changes that have nothing to do with each other often clash when saved | **Too big** | Split it and refer by ID |
| Loading one aggregate brings in thousands of rows | **Too big** | Make the children separate aggregates, or move the view to a read model |
| An application service reads several aggregates to check one rule | **Too small**, or the rule is in the wrong place | Join them, or make the rule eventual |
| One transaction updates three aggregates "to keep them in step" | **Wrong boundaries** | Domain events and eventual consistency |
| An "aggregate" with no invariants at all | **Not an aggregate** | It is a simple CRUD entity. Treat it as one. |

**When to use it:**

- There are **invariants** that cover several objects, and **users writing at the same time** who could break them.
- The model has a real life cycle (draft, submitted, confirmed) with rules at each change.
- You need a clear unit for transactions, events, concurrency and, later, partitioning.

**When NOT to use it:**

- **Reference data and CRUD.** A list of delivery areas, product descriptions or supplier contacts has no invariants that need a root.
- **Reads.** Query screens and reports do not need aggregates. They need projections. Loading whole aggregates to show a list is a common speed bug. Read models are in [Chapter 4](#dp-cqrs-event-sourcing).
- **To model the database.** An aggregate is a consistency boundary, not a table diagram.

**Hard boundaries and trade-offs:**

- **Large collections.** An aggregate with a child list that grows without limit (all of a buyer's orders, for ever) will fail in the end. Invariant 1 (200 lines) is partly there so that `Order` can always be loaded.
- **Rules across aggregates become eventual.** "Never go over the credit limit" cannot be checked in the `Order` transaction. It becomes a reservation in Credit, with an undo action if it fails.
- **Concurrency is per aggregate.** Optimistic concurrency stops lost updates. But a very busy aggregate (the stock of a popular SKU) becomes a slow point. This is a sign about the design, not a database problem.
- **Copying data in** (like the MOQ) means the copy can be old. For example, Geeta changes her minimum at noon, and an order from five minutes earlier still has the old one. For each rule, decide clearly whether that is acceptable.

> **Boundary check:** A rule may not need to be true at the **same moment** as the change. Then it does not belong inside the aggregate. Make it eventual and keep the aggregate small.

> **Production war story:** NexusCommerce's first try, in month 8, was a `BuyerAccount` aggregate. It held the buyer's sites, users, credit limit **and all open orders**, "so the credit check is always consistent". During Mary's spring promotion, 40 store managers ordered at once. Every order changed the same `BuyerAccount` row, and **18%** of them failed with concurrency clashes.
>
> The fix was the design in this section. There is one `Order` aggregate for each order. In Credit, one `CreditAccount` aggregate takes a small **hold** for each order. Clashes dropped to almost zero. The credit rule became a reservation, not a lock on the whole account.

### Monolith vs distributed

"Why can't I save the order and the credit hold together?" Rohan asks. "It's the same database."

"Today it is," says Amit. "And when Credit moves out one day, what happens to your transaction?"

Rohan thinks for a moment. "It has nothing to hold on to."

That's why the team follows the strict rule already now, when nobody forces them:

| | Inside the monolith | Across services |
|---|---|---|
| **Transaction scope** | One aggregate for each transaction, because the team chooses to | One aggregate for each transaction, because there is no shared database |
| **Updating two aggregates at once** | Possible in one database, but a bad sign | Impossible without a saga |
| **References** | By ID, even though a navigation property would compile | By ID, because the other aggregate is in another database |
| **Concurrency** | Row version on the root in Azure SQL | ETag (version tag) on the document in Cosmos DB, or row version in each service's database |
| **Natural fit later** | The unit of partitioning (a Cosmos DB partition key for each order) and of event streams | The same, and also the unit of saga steps |

> **Aha!** This is why it is worth designing aggregates **in the monolith**. If every transaction already changes exactly one aggregate, splitting into services needs no new transaction design. If transactions often change three aggregates in two modules, each one becomes a saga on the day you move them out.

> 🔗 **Deep dive:** To learn about ETags and row versions, and why they stop lost updates, see [System Design · Ch 7 · CAP, PACELC and consistency models — Optimistic concurrency with ETags: no lost updates](#sd-consistency/h-optimistic-concurrency-with-etags-no-lost-updates). For choosing an aggregate ID as a partition key, see [Chapter 5](#dp-sharding-index-static).

### Azure and C# implementation

**The steps in plain English:**

1. Put the small building blocks (`AggregateRoot`, `IDomainEvent`, strongly typed IDs) in the shared kernel.
2. Write the `Order` root with a private list of lines, a private constructor and a factory method (a method that creates objects).
3. Put every invariant in a method on the root. Raise a domain event when something important happens.
4. Map it with EF Core: lines as an owned collection, IDs as value conversions, and a row version for concurrency.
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

The EF Core mapping keeps the shape of the aggregate. The order **owns** the lines. So they are always loaded and saved with it, and nobody can query or save a line alone.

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

> **Watch out!** EF Core needs the `_lines` backing field to rebuild the aggregate. It will also give you a `Lines` navigation that you could `Include` from anywhere. That is fine **inside** the Orders module. What stops other modules from loading `Order` is `internal` and the architecture tests, not EF Core.

The invariants are tested without a database, as Chapter 1 promised:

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

- **Azure SQL Database** with a `rowversion` column on each aggregate root's table. EF Core turns an outdated write into a `DbUpdateConcurrencyException`. The handler returns HTTP 409, so the buyer can refresh.
- Later, `Order` moves to **Cosmos DB** for the multi-region platform. Then the aggregate fits well into **one document** with the lines inside it. The order ID (or buyer ID) is the partition key, and the document's **ETag** handles concurrency. The aggregate boundary is the document boundary, and this is not by chance.

## Pattern: Domain events

A **domain event** records something that happened in the business. Other code can react to it, so the first part doesn't need to know who listens.

> [!CAUTION]
> A handler that runs before commit must not send emails. If the transaction rolls back, the email has already gone.

### The core mechanics

A **domain event** is a record that something happened in the domain, something a business expert cares about. Its name is in the past tense: `OrderSubmitted`, `CreditHoldPlaced`, `StockReserved`. It is a **fact**. Nobody can refuse it. They can only react to it.

Domain events let one part of the model say "this happened" without knowing who is interested. The `Order` aggregate raises `OrderSubmitted` and returns. What happens next is not the order's concern. For example, it may update a monthly total, place a credit hold or send an email.

There are two kinds. Mixing them up causes most of the trouble:

| | Domain event | Integration event |
|---|---|---|
| **Audience** | The same bounded context (module) | Other contexts, modules or services |
| **Shape** | Domain types: `OrderId`, `Money`, `Sku` | Simple types and a versioned name: `OrderSubmittedV1` |
| **Freedom to change** | Change it freely, like any internal class | A public API: give it versions and never break it |
| **Delivery** | In the same process, usually inside the same transaction | Through an outbox, later, at least once |
| **NexusCommerce example** | `OrderSubmitted` updates Orders' `BuyerMonthlyVolume` | `OrderSubmittedV1` starts Credit's hold and Inventory's reservation |

> **Aha!** A domain event is an **internal note**. It uses the team's own words, goes to colleagues nearby, and can be rewritten when it is unclear. An integration event is a **public statement**. It is checked, has versions, is written for strangers, and cannot be taken back. You would never send an internal note to the newspapers unchanged. So do not publish a domain event to Service Bus unchanged.

#### When to dispatch: the timing decision

The choice with the biggest effect is **when** handlers run, compared with the database transaction.

| Timing | How it works | Strength | Weakness | Use it for |
|---|---|---|---|---|
| **At once, when raised** | A static helper calls handlers the moment the aggregate raises the event | Simple | Side effects happen before you know that the save will work | Avoid |
| **Before commit, same transaction** | The aggregate collects events. `SaveChanges` sends them to handlers, then commits everything together. | Atomic: the aggregate change and its effects inside the module succeed or fail together | Handlers must not call outside systems. The transaction gets bigger. | Updating **other aggregates in the same module** |
| **After commit** | Send events after `SaveChanges` succeeds | Side effects happen only after success | Events are lost if the process dies between commit and sending | Clearing a cache, less important notices inside the process |
| **After commit, through the outbox** | Write an outbox row in the transaction. A relay (sender job) delivers it later. | Reliable, at least once, survives crashes | Delivered later. Copies are possible, so consumers must be idempotent. | **Anything that crosses a module or service boundary** |

NexusCommerce uses only two rows of this table: **before commit** for domain events handled inside the module, and **the outbox** for integration events. Nothing else.

**The steps in plain English:**

1. Aggregates **record** events in a private list when something important happens. They never call handlers themselves.
2. The application handler calls the aggregate, then calls `SaveChangesAsync` once.
3. Inside `SaveChangesAsync`, before the commit, the `DbContext` takes the events from every aggregate it tracks.
4. It sends each event to its handlers **inside the module**. They may change other aggregates in the **same** `DbContext`.
5. Those handlers may raise more events. Repeat this, with a fixed limit on the number of rounds.
6. For each event that matters outside the module, it turns it into a versioned **integration event** and adds an outbox row.
7. It commits the aggregate, the handlers' changes and the outbox rows in one transaction.
8. Later, the outbox relay delivers integration events to other modules (in the same process today, through Service Bus later). Their handlers remove repeats.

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
| A change in one aggregate affects another one in the same module | **Yes** | Keeps the aggregate small and the effect clear |
| Other modules need to react to something | **Yes, as integration events** | Separates them in time and in code |
| You need an audit record of business facts | **Yes** | Events are the facts. [Chapter 4](#dp-cqrs-event-sourcing) takes this further. |
| You need a return value from the "handler" | **No** | That is a method call or a query. Use the contract. |
| A chain of handlers five levels deep | **No** | That is program flow hidden inside events |

**When to use it:**

- **Side effects that belong to someone else.** Updating the buyer's monthly total is not the order's job, but it must happen when an order is sent.
- **Separating modules.** Orders should not know that Inventory, Credit and, later, the supplier portal all care about new orders.
- **Making business facts visible.** The list of event names is often the best description of what a module does.

**When NOT to use it:**

- **As a hidden method call.** Sometimes the publisher waits for, or depends on, what a handler does. Then it is really a command with extra steps.
- **CRUD notices.** A `CustomerUpdated` event with every field is a change-data-capture feed (a copy of every data change), not a domain event. It does not say **why** something changed. It ties consumers to your whole schema.
- **Event spaghetti.** Handler A raises an event that handler B handles. B raises one for C, then D. Nobody can follow the flow. NexusCommerce's `SaveChangesAsync` refuses more than five rounds. Code review questions anything over two.
- **Keeping two aggregates in step when they always change together.** That is one aggregate drawn as two.

**Hard boundaries and trade-offs:**

- **Handlers that run before commit must stay local.** No HTTP calls, no emails, no Service Bus. They run inside a database transaction that may still be rolled back.
- **Transactions get longer.** Every handler inside the module adds work to the same transaction, so locks are held longer. Keep handlers small.
- **"At least once" means repeats.** Integration event handlers will see the same event twice at some time. They must be idempotent.
- **Order is not promised between modules.** If retries mix, `OrderCancelledV1` can be handled before `OrderSubmittedV1`. Handlers need version checks or state checks.
- **Debugging is harder.** "Who changed this row?" now has no direct answer. You must have trace IDs on outbox rows and structured logs in handlers.

> **Boundary check:** A domain event stops being a good idea in two cases. The publisher **needs** the handler's result, or the handler must call the outside world inside the transaction. The first is a method call. The second is an outbox message.

### Monolith vs distributed

| | Inside the modular monolith | Across services |
|---|---|---|
| **Domain events** | Sent in the same process, before commit, inside one module | Exactly the same, inside each service |
| **Integration events** | Outbox row. The relay delivers to handlers of other modules in the same process. | Outbox row. The relay publishes to a Service Bus topic. |
| **Repeats** | Possible (the relay retries), so handlers use an inbox | Sure to happen over time, so handlers use an inbox |
| **What changes when you move a module out** | Nothing in the domain or handlers | Only the outbox **transport**, and the host of the subscriber |

Rohan stops at the second row. "Both modules run in the same process. Why do we write the message into a table first? That's like sending a letter to the next room."

"It is," says Amit. "But one day, that room moves to another town."

> **Aha!** NexusCommerce sends integration events **through the outbox, even when everything runs in one process**. This looks like too much work until you see why. Each module has its own `DbContext`, so Credit's hold cannot be in Orders' transaction anyway. And when Inventory moved out in year 1, not one handler changed. Only the relay's transport changed, from in-process to Service Bus.

> **Why Service Bus after the move, and not a direct call?** Orders doesn't need an answer from these events. With a direct call, both services must be up at the same moment. Six services in a row at 99.9% each give only about 99.4%. With a topic, a stopped Inventory just has a longer line. The price is waiting: the other side knows it a little later. **I'd change when** the buyer needs the result on the same screen. [Duel in detail](#why-messaging/h-service-bus-or-a-direct-call)

> 🔗 **Deep dive:** The outbox is covered in full here:
>
> - To learn why the dual write fails, see [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write). It also explains the table design, the relay, duplicate detection and the inbox.
> - [2. Write the order and the message in one SaveChanges](#messaging-outbox/h-2-write-the-order-and-the-message-in-one-savechanges) shows the EF Core write.
> - [3. The relay: a single-leader BackgroundService](#messaging-outbox/h-3-the-relay-a-single-leader-backgroundservice) shows the relay.
> - [The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin) shows the receiving side.
>
> This chapter only shows where it connects to the module.

> 🔗 **Deep dive:** To learn the difference between commands, events and messages, see [Services · Ch 6 · Messaging and events — Messages, events and commands: three kinds of letters](#services-messaging/h-messages-events-and-commands-three-kinds-of-letters).

### Azure and C# implementation

**The steps in plain English:**

1. Use the `AggregateRoot` base class from the aggregates section. It records events and hands them over with `TakeDomainEvents`.
2. Write a very small dispatcher inside the module: find the handlers for an event type and call them.
3. Override `SaveChangesAsync` in the module's `DbContext`. Before the commit, send domain events to handlers, turn them into integration events and add outbox rows.
4. Define integration events in the module's contracts project, with the version in the name.
5. Let the shared outbox code send rows through a transport that you can swap: in-process now, Service Bus later.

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

That is twenty lines, and NexusCommerce needs nothing more. Libraries such as Wolverine do this and much more. MediatR was for a long time the usual .NET library for this job.

It moved to a commercial licence in 2025, so check the licence terms before you use it. You do not need either one for this pattern.

This handler is inside the module. It runs before the commit, in the same transaction:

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

This counter is behind Chapter 1's `IPurchaseHistory` port. Pricing reads it through Orders' public contract, `IOrdersModule.GetUnitsThisMonthAsync`, never through the table.

The integration event is a public contract, made of simple types:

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

This is the clear mapping from internal notes to public statements. Not every domain event becomes public:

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

This is the most important part, the module's `DbContext`:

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

Why override `SaveChangesAsync` and not use a `SaveChangesInterceptor`? Both work. The Messaging track uses an interceptor for the outbox write. Here the override shows the order of steps in one place, in the module that owns it. This includes the sending loop and its guard.

The relay is part of the shared outbox code. It sends rows through a transport. To move a module out, for events, you only swap the transport:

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

> **Watch out!** The in-process transport is still **at least once**. The relay may crash after a handler succeeds but before it marks the row as sent. Then the handler runs again after restart. That is why Credit's hold handler checks an inbox table before it acts, even in month 8. Teams that skip idempotency "because it is all in one process" find the bug on the day they move a module out.

**The Azure pieces for domain and integration events:**

- **Azure SQL Database**: each module's outbox table is in its own schema (`orders.OutboxMessages`). It is written in the same transaction as the aggregate.
- **Service Bus** (from year 1): one **topic for each publishing module** (`orders`, `inventory`) and one **subscription for each consuming module or service**. Duplicate detection is on for the topic as a second safety net. Sender and receiver both use managed identity.
- **Application Insights**: the outbox row carries the W3C `traceparent` (trace ID). So one trace runs from the buyer's HTTP request, through the commit, to the handler in another module or service.

## Pattern: Repository and Unit of Work

These two patterns are about loading and saving. EF Core already does much of this work, so the question is when to add more.

### The core mechanics

These are two patterns from Martin Fowler's *Patterns of Enterprise Application Architecture* (2002). People use them everywhere, and misuse them almost as often.

- A **repository** lets the domain treat stored **aggregates** like a list: "get the order with this ID", "add this new order". It hides how they are stored. In DDD there is **one repository for each aggregate root**. There is never one for each table, and never one for an inner entity such as `OrderLine`.
- A **unit of work** remembers everything that changed during one business action. At the end it saves it all at once, in one transaction.

> **Aha!** A repository is the **desk of a librarian** (library worker). You ask for a book by its number, or you hand one in. You never walk among the shelves, and you never get half a book. The unit of work is the **shopping basket**: you collect everything you need, then pay once. Either everything is bought, or nothing is.

The key fact for .NET developers: **EF Core's `DbContext` already does both jobs.** A `DbSet` acts like a repository. The `DbContext` tracks changes and saves them in one `SaveChanges` call, which is a unit of work.

Microsoft's own architecture guidance says so. So the question is never "should I build the repository pattern?" It is "**do I need another layer on top of the one I already have?**"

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

At NexusCommerce, Orders and Pricing choose the "specific repository" path. Their use cases are tested with fakes, and their domain must not know about EF Core. Supplier Onboarding chooses "use the `DbContext` directly", like the layered admin screens in [Chapter 1](#dp-layered-hexagonal-clean). Every list screen takes the "read side" path.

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

**The steps in plain English:**

1. For each module, use the flowchart to decide if a repository port is worth it.
2. If it is, create **one** interface for each aggregate root, in the application layer, with only the operations that the use cases need.
3. Implement it in infrastructure with EF Core. Load the **whole** aggregate (owned collections come with it automatically).
4. Offer `SaveChangesAsync` through a small `IUnitOfWork` interface that the module's `DbContext` implements.
5. In each command handler: load through the repository, call methods on the aggregate, then call the unit of work **once**.
6. Send all queries past the repository, straight to projections.

### Pattern boundaries

The generic repository is the anti-pattern that every .NET team meets sooner or later:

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
| `IQueryable<T>` leaks out | Callers write EF Core queries anyway, so the "abstraction" hides nothing. Fakes cannot copy how EF translates queries. |
| One repository for each **table** | It pushes people to save inner entities alone, which skips the aggregate root and its invariants |
| `SaveAsync` in each repository | Two repositories mean two commits. The unit of work is broken, and half-saved data appears. |
| `Update` methods | They fight EF Core's change tracking and cause "attached elsewhere" errors |
| Only the features that all stores share | It hides `AsNoTracking`, split queries, compiled queries and bulk operations |

**When to use a specific repository:**

- The application layer must be **testable with fakes**, as in Chapter 1's clean modules.
- Loading an aggregate has **rules** (always the whole aggregate, never a part) that you want to write only once.
- The domain must not know about the storage technology, because it will change (for example, SQL to Cosmos DB).

**When NOT to use one:**

- **CRUD and simple modules.** Use the `DbContext` directly. It already is the pattern.
- **Queries.** Reads go straight to projections. A repository that returns lists of aggregates for a screen table is the classic speed bug.
- **Generic repositories over EF Core, ever.**

**Hard boundaries and trade-offs:**

- **The unit of work never covers two modules.** One `DbContext`, one module, one transaction. A handler that must change two modules is really two transactions joined by an integration event.
- **Fakes become different from reality.** An in-memory repository will not find a missing index, a concurrency clash or a translation error. Keep integration tests for each EF Core adapter against a real database.
- **Repositories hide cost.** `GetAsync` looks free, but it may load 200 lines. That is acceptable for commands, and it is a reason to keep aggregates small.

> **Boundary check:** A repository is worth it only on the **write side**, for **aggregate roots**, when something really needs to be hidden. Everywhere else, EF Core's `DbContext` already is the repository and the unit of work.

### Monolith vs distributed

| | Inside the modular monolith | Across services |
|---|---|---|
| **Unit of work covers** | One module's `DbContext` | One service's database |
| **Tempting shortcut** | Two modules' `DbContext`s share one connection and transaction with `UseTransaction` | A distributed transaction across services |
| **Why the shortcut fails** | It ties the modules together. When one is moved out, this code has nothing to replace it. | Two-phase commit is slow and breaks easily, and most brokers and cloud stores do not support it |
| **The right answer** | Local transaction plus outbox, then react in the other module | Local transaction plus outbox, then a saga if undo steps are needed |

> 🔗 **Deep dive:** Distributed transactions will not help, and the outbox is the honest choice. To learn why, see [Messaging · Ch 3 · The dual-write trap and the outbox — Why distributed transactions will not save you](#messaging-outbox/h-why-distributed-transactions-will-not-save-you).

### Azure and C# implementation

**The steps in plain English:**

1. Define `IOrderRepository` and `IUnitOfWork` in Orders' application layer.
2. Implement the repository with EF Core. The owned lines load with the order automatically.
3. Let `OrdersDbContext` implement `IUnitOfWork`. So its `SaveChangesAsync` (with the domain event loop) is the only commit.
4. In the command handler, turn a concurrency clash into a clear result.
5. Write list queries as projections that never use the repository.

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

Registration is two lines in the Orders module, and the fake for tests is a dictionary:

```csharp
// inside OrdersModule.Register
services.AddScoped<IOrderRepository, EfOrderRepository>();
services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<OrdersDbContext>());   // same instance as the repository uses
```

Reads skip all of this. The order list on the buyer's dashboard is a projection, with no tracking and no aggregate:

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

> **Watch out!** `o.Id.Value` inside a projection works only if EF Core can translate the value converter. It works for simple conversions. But test each projection against a real database. If your EF Core version cannot translate the `.Value` access, select the converted property itself (`o.Id`).

**The Azure pieces for repositories and units of work:**

- **Azure SQL Database**: each module's unit of work is a local transaction in its own schema. It runs under its own managed identity, as set up in the modular monolith section.
- **Connection resilience**: turn on EF Core's execution strategy for short Azure SQL faults (`EnableRetryOnFailure` on the SQL Server provider). The unit of work commits once, so the whole `SaveChangesAsync` can be retried as one. If you open your own transactions, wrap them in the execution strategy (check the EF Core docs on connection resiliency).
- When Orders moves to **Cosmos DB** in a later chapter, `IOrderRepository` gets a Cosmos DB adapter. The unit of work becomes one document write (or a transactional batch inside one partition). This works exactly because the aggregate is one document.

## How these patterns combine

Rohan has written five pattern names on a sheet of paper. "Which one do I start with?"

"With Divya," you say. "Ask where a word changes its meaning. There's your first wall."

The other four patterns come after that, one inside the other. They also connect to Chapter 1 below them and to Chapters 3 to 6 above them:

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

How the parts depend on each other:

- **Bounded contexts decide modules.** A module that covers two contexts will be pulled two ways by two groups of experts.
- **Modules choose their inside style** from Chapter 1. The wall is required. What is inside is the team's choice.
- **Aggregates define the transaction.** Repositories load exactly one. The unit of work commits exactly one (plus effects inside the module and outbox rows).
- **Domain events connect aggregates inside a module. Integration events connect modules.** The outbox joins the two. It is also what lets you move a module out by changing only the transport.
- **Integration events feed later patterns.** When a flow across modules can fail halfway (credit approved, stock not reserved), it becomes a saga ([Chapter 3](#dp-saga)). When other contexts need fast queries on the same facts, the events feed read models ([Chapter 4](#dp-cqrs-event-sourcing)). Where a context meets LedgerPro, its edge becomes an anti-corruption layer ([Chapter 6](#dp-strangler-acl)).

> **Aha!** If you remember one sentence from this chapter, remember this one. **One transaction, one aggregate, one module; everything else is an event.** Every pattern here is a way to keep that sentence true.

## Production guardrails

A wall without a test is only a line on a whiteboard. So most points of this checklist can be tested by a machine.

- [ ] Every module has a `Contracts` project under its own namespace root, and everything else is `internal`.
- [ ] Architecture tests check project references, type dependencies and public types, and they **block merges**.
- [ ] The shared kernel has a fixed limit on public types, and the team discusses every addition.
- [ ] Each module has its own `DbContext`, schema, migrations history table and runtime database identity, with data rights on its own schema only.
- [ ] No module reads another module's tables. Data from another module comes from a contract call, an integration event or a local copy.
- [ ] Contracts are designed as if they were remote: batch calls, no entities, results that can be serialised.
- [ ] Every aggregate's invariants are written in the domain expert's words, and each has a unit test.
- [ ] Aggregates refer to other aggregates by ID only, and each root has a row version or ETag.
- [ ] One command handler commits once. No handler changes two modules in one transaction.
- [ ] Domain event handlers that run before commit never call outside systems. The sending loop has a limit on rounds.
- [ ] Integration events have the version in the name, use simple types and are written to an outbox in the same transaction.
- [ ] Integration event handlers are idempotent (inbox or version checks), even when delivery is in-process.
- [ ] No generic repositories. Queries skip repositories and use projections.
- [ ] Every module has a written score for how ready it is to move out, checked every quarter. Then the question "microservices?" is answered with data.

## War stories

Three shortcuts. Each one had a good reason, and each one worked well at first.

> **Production war story: the confirmation for an order that never existed.** In month 9, a developer added a handler for `OrderSubmitted`. It sent the buyer a confirmation email. It was a domain event handler inside the module, so it ran **before commit**.
>
> - On a busy Monday, some orders failed with concurrency clashes and were rolled back.
> - But the emails had already gone. **57** buyers got confirmations for orders that did not exist.
> - Mary's team phoned to ask why their order history was empty.
>
> The handler was moved to a consumer of `OrderSubmittedV1` behind the outbox. That only runs after a successful commit. A code review rule now says: "Pre-commit handlers touch the database and nothing else."

> **Production war story: the transaction that joined two modules.** An engineer wanted "send order and place credit hold" to be atomic (all or nothing). He shared one SQL transaction between `OrdersDbContext` and `CreditDbContext` with EF Core's `UseTransaction`.
>
> - It worked perfectly for five months.
> - In year 1, Credit was planned to move out. That one helper was then found in **nine** code paths. Each one expected the hold and the order to be saved together.
> - Separating them took longer than moving the module.
>
> The replacement was the design above. Orders commits and publishes `OrderSubmittedV1`. Credit places the hold and publishes its own event. The saga in [Chapter 3](#dp-saga) handles the failures. **Lesson:** a transaction across modules is a promise you cannot keep after the module moves out, so do not make it before.

> **Production war story: `IRepository` of everything.** In month 6, someone added a generic repository with an `IQueryable` `Query()` method "for testing".
>
> - By month 8, a dashboard endpoint called `orderRepository.Query().ToList()` and filtered in memory. It loaded **40,000** orders with their lines on every page view.
> - The fake repository in the unit tests had five orders, so nothing failed until production.
>
> The team deleted the generic repository. Write-side repositories became one per aggregate, with only `GetAsync` and `Add`. The dashboard became a projection with paging. Page load time fell from **6 seconds** to under 200 milliseconds.

## Interview corner

Practise these interview questions aloud. Try your own answer first, then compare.

1. **What is a modular monolith, and why might you choose it over microservices?** It is one deployable split into modules. Each owns a bounded context, a public contract and its own data, and the build enforces the boundaries. You get ownership and clear split points, without network failures, distributed data and extra operations work. You can still move a module out later, because the split point already exists. Practise the follow-ups in [Interview bank · Junior and mid-level](#dp-interview-junior).
2. **How do you decide the boundary of an aggregate?** Start with invariants that must be true at the same moment. Find the smallest group of objects that must change together to keep them true. Refer to other aggregates by ID. Make rules across aggregates eventual. Then check the size against clashes between users and load size. A strong answer gives an example of an aggregate that was too big, like a buyer account that held every order. More in [Interview bank · Senior](#dp-interview-senior).
3. **What's the difference between a domain event and an integration event, and when should each be dispatched?** Domain events stay inside one context and use domain types. They can be sent before commit, to update other aggregates in the same transaction. Integration events are public, versioned contracts made of simple types. They are written to an outbox in the same transaction and delivered at least once after commit, so consumers must be idempotent. Never publish a domain event straight to a broker.
4. **Is a generic repository over EF Core a good idea?** Usually not. `DbContext` already does the repository and unit of work jobs. A generic wrapper leaks `IQueryable`, pushes saving table by table that skips aggregate roots, breaks the single commit and hides EF Core features. Use one repository per aggregate on the write side, only when you need to hide storage or test with fakes. Use projections for reads.
5. **How do you know a module is ready to become a service, and how would you extract it?** It is ready when:
   - its contract is stable;
   - it owns its data, with no queries across schemas;
   - it mostly works through events;
   - it has a different need for scaling, releases or separation;
   - one team owns it.

   Then you move it out. Change the outbox transport to Service Bus. Run the same module code in a new process on Container Apps, in shadow mode. Move its schema to its own database. Replace the in-process contract with an HTTP adapter and delete the old path. Expect this question in [Interview bank · Principal and architect](#dp-interview-principal). Compare how split points are drawn in [Services · Interview · Senior — Q21. How do you decide where to draw service boundaries?](#services-interview-senior/h-q21-how-do-you-decide-where-to-draw-service-boundaries).

## Key takeaways

- A **modular monolith** gives you ownership and split points without a network. Its walls are contracts, `internal`, one schema for each module, and architecture tests that block merges.
- Modules talk in exactly three ways: a **synchronous contract call**, an **integration event**, or a **local copy** built from events. Never by reading each other's tables.
- You find **bounded contexts** with words, invariants, change rates, experts and life cycles. "Customer" meaning four things means four models joined by one ID, not one class with 71 properties.
- The **context map** records agreements between people as much as technical ones: customer–supplier, conformist, open host, published language, anti-corruption layer, shared kernel and separate ways.
- **Aggregates** protect invariants that must be true at the same moment. Keep them small, refer to others by ID and make rules across aggregates eventual.
- **Domain events** are internal notes, sent before commit inside the module. **Integration events** are public statements, versioned and sent through an outbox, even inside one process.
- EF Core's `DbContext` **is** a repository and a unit of work. Add repositories for each aggregate only where they hide something. Never add a generic one.
- One transaction, one aggregate, one module. When that is true, moving a module out to Container Apps and Service Bus is a change of transport, not a rewrite.
- Next: when a flow across Orders, Credit, Payments and Inventory fails halfway, you need the saga in [Chapter 3](#dp-saga). The [pattern boundaries cheat sheet](#dp-cheatsheet) sums up the limits for the whole track.

## Check your knowledge

**1. What are the three ways modules may talk to each other?**

<details><summary>Show answer</summary>

A synchronous contract call, an integration event, or a local copy built from events. Never by reading each other's tables.

</details>

**2. The word "customer" means four different things in four areas. What do you build?**

<details><summary>Show answer</summary>

Four models in four bounded contexts, joined by one shared ID. Don't build one large `Customer` class.

</details>

**3. Why are generic repositories over EF Core a bad idea?**

<details><summary>Show answer</summary>

EF Core's `DbContext` already acts as a repository and unit of work. Add a repository for an aggregate only where it hides something.

</details>

## Next steps

- [The saga pattern](#dp-saga)
- [Layered vs hexagonal vs clean architecture](#dp-layered-hexagonal-clean)
- [Pattern boundaries cheat sheet](#dp-cheatsheet)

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
