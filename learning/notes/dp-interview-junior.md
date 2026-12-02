---
title: Interview bank · Junior and mid-level
track: Design Patterns
date: 2026-12-02
summary: Eighteen junior and mid-level design pattern questions, from "what is a pattern?" to the strangler fig, each with a short answer, a full NexusCommerce answer, red flags and realistic interviewer follow-ups.
---

## In short

This is part 1 of the Design Patterns interview bank: **Q1–Q18, the patterns every working engineer should be able to explain and defend**. It covers how to structure the inside of an application (layers, ports and adapters, dependency inversion), the DDD building blocks (repositories, aggregates, value objects, domain events), the first distributed patterns (saga, CQRS, event sourcing), resilience basics, the edge (gateway, BFF, claim check, valet key), health endpoints and the strangler fig.

Every answer is anchored in **NexusCommerce**, the B2B wholesale platform from [the story](#dp-story). Each one gives you a 20-second short answer, a full answer, what great candidates add, the red flags interviewers listen for and the follow-ups they'll throw at you next.

> **Aha!** Nobody expects a junior to have designed a global saga. They *do* expect you to say when you would **not** use a pattern. "I wouldn't use it here, and here's why" is the sentence that gets juniors promoted.

## How to use this bank

### How answers are scored

Interviewers rarely want a textbook definition. For pattern questions they score five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Problem first** | You name the pain the pattern removes before you name the pattern. |
| **Mechanism** | You can explain how it works, step by step, in plain English. |
| **Boundaries** | You say when to use it, when not to, and where it breaks. |
| **Composition** | You know which patterns it usually travels with (saga with outbox, CQRS with materialized views). |
| **Real-world mapping** | You can sketch the C# shape and name the Azure service you would reach for. |

A rough scale that many interviewers use, whether they write it down or not:

| Score | What you did |
|---|---|
| 1 | Named the pattern, could not explain it |
| 2 | Explained the mechanism, no trade-offs |
| 3 | Mechanism plus when to use it and when not to (**the bar for mid-level**) |
| 4 | Added failure modes and a concrete example from real work |
| 5 | Connected it to other patterns and argued against it where it did not fit |

### The answer framework

Use the same five beats for almost every question. They mirror the five-step loop every chapter of this track uses.

```mermaid
flowchart LR
  P["1 · Problem<br/>What hurts without it?"]
  N["2 · Pattern<br/>Name it in one sentence"]
  M["3 · Mechanism<br/>How it works, step by step"]
  B["4 · Boundaries<br/>When not, and where it breaks"]
  A["5 · Azure and .NET<br/>The shape and the service"]
  P --> N --> M --> B --> A
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Junior and mid-level (this page)** | Q1–Q18 | Know each pattern, its purpose and its first boundary |
| [Senior](#dp-interview-senior) | Q19–Q40 | Edge cases, pattern boundaries and how patterns fail together |
| [Principal and architect](#dp-interview-principal) | From Q41 | Selection, composition, organisation and cost at platform scale |

Keep the [Pattern boundaries cheat sheet](#dp-cheatsheet) open while you practise. It is the one-page version of every "when not to use it" in this track.

### What "junior" and "mid-level" mean here

- **Junior** (0–2 years): the short answer, clearly, with one example.
- **Mid-level** (2–5 years): the full answer, at least one "when not to use it", and the first follow-up.

> **Try this yourself:** cover everything below the question, set a timer and answer out loud: 30 seconds for the short version, 3 minutes for the full one. Then read the follow-ups and answer those too. That's the real interview.

---

## Foundations: patterns, layers and dependencies

### Q1. What is a design pattern, and how is it different from an architecture pattern?

**Short answer:** A design pattern is a named, reusable solution to a recurring problem **inside a codebase**, at the level of classes and objects (Strategy, Adapter, Decorator). An architecture pattern shapes **a whole system or a big part of it**: how components are split, how they depend on each other, how data and messages flow (layered, hexagonal, CQRS, saga). The difference is scope and the cost of changing your mind.

**Full answer:**

Both are the same idea at different zoom levels: *a named trade-off that someone has already paid for*. The name is half the value. When Darshan says "put an adapter around the PayRail SDK", everyone on the NexusCommerce team knows what he means without a whiteboard.

| | Design pattern | Architecture pattern | Cloud design pattern |
|---|---|---|---|
| **Scope** | A few classes | A whole application or system | Deployed infrastructure and runtime behaviour |
| **Examples** | Strategy, Factory, Adapter, Decorator | Layered, hexagonal, modular monolith, CQRS, saga | Circuit breaker, claim check, deployment stamps, valet key |
| **Cost of changing it** | An afternoon | Months | Months, plus a migration |
| **NexusCommerce example** | A `VolumeTierDiscount` strategy for Lavanya's pricing rules | Moving from one ASP.NET Core project to a hexagonal modular monolith | Putting a circuit breaker in front of ShipWise |

Some names appear at more than one zoom level, which confuses people. The **Adapter** design pattern wraps one class to fit another interface. The adapters in **ports and adapters** play the same role for a whole external system (PayRail, LedgerPro, SQL). Same idea, very different blast radius.

```mermaid
mindmap
  root((Patterns at NexusCommerce))
    Design patterns
      Strategy for discount rules
      Adapter for the PayRail SDK
      Decorator for caching a repository
    Architecture patterns
      Hexagonal core
      Modular monolith
      CQRS for supplier analytics
      Saga for checkout
    Cloud design patterns
      Circuit breaker for ShipWise
      Claim check for big catalogue files
      Deployment stamps for big tenants
```

The most important thing to say in an interview: **a pattern is never the goal**. The goal is a business outcome (Lavanya ships a pricing rule in days, not weeks). A pattern earns its place only when the problem it solves is actually present.

> **Boundary check:** if you can't name the problem a pattern removes in *your* system today, you are adding cost, not architecture.

**What great candidates add:**
- The Gang of Four book (1994) catalogued object-oriented design patterns; architecture patterns come from Fowler, Evans, Cockburn and Microsoft's Cloud Design Patterns catalogue, among others.
- Patterns compose: a saga almost always needs an outbox and idempotent consumers.

**Red flags:**
- Treating patterns as a checklist to tick ("we used all the GoF patterns").
- Not being able to name a single situation where a pattern would hurt.
- Saying "microservices" when asked for an architecture pattern, and nothing else.

**Interviewer follow-up:** *Give me an example of a pattern you'd remove from a codebase.*

**Answer:** A generic repository wrapped around EF Core that only forwards calls to `DbSet`. It adds a layer, hides useful EF features and gives no domain language (see [Q5](#dp-interview-junior/h-q5-what-are-the-repository-and-unit-of-work-patterns-and-what-is-the-generic-repository-trap)). Another common one: a factory class that only ever calls one constructor. If a pattern adds indirection and solves no current problem, remove it.

**Interviewer follow-up:** *How do you decide between two patterns that both solve the problem?*

**Answer:** Pick the one with the lowest ongoing cost that solves today's problem, and keep the door open to the other. For supplier reports, a read replica beats a separate CQRS read store until the replica can't keep up. See the [selection matrix](#dp-selection-matrix).

---

### Q2. Compare layered, hexagonal and clean architecture.

**Short answer:** All three separate business logic from technical details. **Layered** stacks presentation over business over data access, so dependencies point *down* toward the database. **Hexagonal** (ports and adapters) puts the application core in the middle and makes everything else (UI, database, payment providers) an adapter plugged into ports, so dependencies point *in*. **Clean** architecture is a more prescriptive version of the same inward rule, with named rings: entities, use cases, interface adapters, frameworks.

**Full answer:**

In month 2, NexusCommerce was a classic layered app. Controllers called services, services called EF Core entities and stored procedures. Then three things happened in the same fortnight:

- Upgrading the PayRail SDK broke **40 files**, because SDK types were used directly in the service layer.
- Unit-testing a single discount needed a real database, because the pricing rules lived in stored procedures and EF entities.
- Lavanya's new volume-tier rule took **3 weeks** to ship.

The root cause is the direction of dependencies:

```mermaid
flowchart TB
  subgraph layered["Layered: dependencies point down"]
    L1["Controllers"] --> L2["Business services"] --> L3["Data access and EF entities"] --> L4["Azure SQL Database"]
  end
  subgraph hex["Hexagonal and clean: dependencies point in"]
    H1["HTTP adapter"] --> H2["Application core<br/>use cases and domain"]
    H3["SQL adapter"] --> H2
    H4["PayRail adapter"] --> H2
  end
```

In the layered version, the business layer *depends on* the data layer, so database shapes leak upward. In hexagonal, the SQL adapter depends on the core: it implements an interface the core owns. Change the database, and only the adapter changes.

| | Layered | Hexagonal (Cockburn, 2005) | Clean (Martin, 2012) |
|---|---|---|---|
| **Dependency direction** | Top to bottom, toward the database | Outside to inside, toward the core | Outside to inside, the Dependency Rule |
| **What sits at the centre** | Nothing; the database sits at the bottom | The application, with ports | Entities, then use cases |
| **Testing business rules** | Often needs the database | Swap adapters for fakes | Swap adapters for fakes |
| **Ceremony** | Lowest | Medium | Highest; easy to overdo |
| **Good fit** | CRUD screens, small apps | Apps with real rules and several external systems | Same, when the team wants explicit rings |

> **Aha!** Hexagonal and clean are cousins, not rivals. In a real .NET solution they usually look identical: a `Domain` project, an `Application` project with ports and use cases, an `Infrastructure` project with adapters, and a thin `Api` project.

> **Boundary check:** for a catalogue admin screen that's 95% CRUD, layered is fine. Hexagonal earns its keep where the rules are rich (pricing, credit) or the external systems are volatile (PayRail, LedgerPro).

> 🔗 **Deep dive:** The full story, with code, is in [Chapter 1 · Layered vs hexagonal vs clean architecture](#dp-layered-hexagonal-clean).

**What great candidates add:**
- Layering isn't wrong; the domain depending on the database is what hurts. You can mix styles per module: hexagonal for Pricing and Credit, plain layered for Supplier Onboarding forms.
- Architecture tests (NetArchTest or ArchUnitNET) enforce the dependency rule in CI, so it doesn't decay.

**Red flags:**
- "Clean architecture means having 12 projects." The number of projects is not the architecture.
- Domain entities that reference `DbContext` or HTTP types, described as "clean".
- No ability to say when the simpler layered approach would be better.

**Interviewer follow-up:** *Where does EF Core live in a hexagonal solution?*

**Answer:** In the infrastructure adapter. The core defines what it needs (`IOrderRepository`), and the EF Core implementation lives outside. A pragmatic compromise many teams accept: the domain classes are plain C# but are *mapped* by EF Core using configuration classes in infrastructure, so there are no EF attributes in the domain. What you avoid is the domain referencing `DbContext` or `DbSet`.

**Interviewer follow-up:** *What's the difference between the application layer and the domain layer?*

**Answer:** The domain layer holds business concepts and rules that are true regardless of the use case (an order can't add lines after confirmation). The application layer orchestrates a use case: load the aggregate, call the domain, save, publish. It has no business rules of its own; if you find an `if` about pricing in a handler, it probably belongs in the domain.

---

### Q3. Explain ports and adapters with a C# example.

**Short answer:** A **port** is an interface owned by the application core and written in the core's language (`IPaymentGateway.CaptureAsync(orderId, amount)`). An **adapter** is an implementation that connects that port to the outside world (`PayRailPaymentGateway` calling PayRail's SDK). **Driving** adapters call into the core (HTTP endpoints, tests, message handlers); **driven** adapters are called by the core (database, payments, email).

**Full answer:**

The key word is **owned**. The core decides the shape of the port, using NexusCommerce's own vocabulary. PayRail's vocabulary (charges, minor units, status strings) never crosses into the core.

```mermaid
classDiagram
  direction LR
  class PlaceOrderHandler {
    +HandleAsync(cmd, ct) PlaceOrderResult
  }
  class IPaymentGateway {
    +CaptureAsync(orderId, amount, key, ct) PaymentResult
  }
  class PayRailPaymentGateway {
    -PayRailClient client
    +CaptureAsync(orderId, amount, key, ct) PaymentResult
  }
  class FakePaymentGateway {
    +Captures list
    +CaptureAsync(orderId, amount, key, ct) PaymentResult
  }
  class OrdersEndpoint {
    +MapPost orders
  }
  OrdersEndpoint --> PlaceOrderHandler : drives
  PlaceOrderHandler --> IPaymentGateway : uses port
  PayRailPaymentGateway ..|> IPaymentGateway : adapts
  FakePaymentGateway ..|> IPaymentGateway : adapts for tests
```

The port, in the application project:

```csharp
// Ordering.Application/Ports/IPaymentGateway.cs
namespace Ordering.Application.Ports;

public interface IPaymentGateway
{
    Task<PaymentResult> CaptureAsync(
        OrderId orderId, Money amount, string idempotencyKey, CancellationToken ct);
}

public abstract record PaymentResult
{
    public sealed record Captured(string PaymentReference) : PaymentResult;
    public sealed record Declined(string Reason) : PaymentResult;
}
```

The driven adapter, in infrastructure. PayRail is fictional, so its SDK shape here is illustrative:

```csharp
// Ordering.Infrastructure/PayRail/PayRailPaymentGateway.cs
internal sealed class PayRailPaymentGateway(PayRailClient client) : IPaymentGateway
{
    public async Task<PaymentResult> CaptureAsync(
        OrderId orderId, Money amount, string idempotencyKey, CancellationToken ct)
    {
        var charge = await client.Charges.CreateAsync(new ChargeRequest
        {
            AmountMinorUnits = amount.ToMinorUnits(),
            Currency = amount.Currency,
            Reference = orderId.ToString(),
            IdempotencyKey = idempotencyKey
        }, ct);

        // Translate PayRail's vocabulary into ours. Nothing PayRail-shaped leaks out.
        return charge.Status == "succeeded"
            ? new PaymentResult.Captured(charge.Id)
            : new PaymentResult.Declined(charge.FailureMessage ?? "Declined by provider");
    }
}
```

A test adapter, so ordering tests need no network and no database. (The driving adapter is just the minimal API endpoint that calls `PlaceOrderHandler`.)

```csharp
// Ordering.Tests/Fakes/FakePaymentGateway.cs
public sealed class FakePaymentGateway : IPaymentGateway
{
    public List<(OrderId OrderId, Money Amount)> Captures { get; } = [];

    public Task<PaymentResult> CaptureAsync(
        OrderId orderId, Money amount, string idempotencyKey, CancellationToken ct)
    {
        Captures.Add((orderId, amount));
        return Task.FromResult<PaymentResult>(new PaymentResult.Captured($"fake-{Captures.Count}"));
    }
}
```

When the PayRail SDK upgrade lands now, Ritesh changes one file, runs the adapter's integration tests and is done.

**What great candidates add:**
- Ports are designed from the core's needs, not extracted from the vendor's SDK.
- Vendor quirks live in the adapter: status mapping, retries, idempotency keys, minor units. Driving adapters include message handlers and scheduled jobs, not just HTTP.

**Red flags:**
- A port called `IPayRailClient` with methods that mirror the SDK one to one. That's a wrapper, not a port.
- Returning vendor types (`ChargeResponse`) from the port.
- Mocking `HttpClient` in every domain test instead of using a fake adapter.

**Interviewer follow-up:** *We might switch from PayRail to another provider. Does this design make that free?*

**Answer:** Cheaper, not free. The core and its tests don't change; you write a second adapter. But a new provider can differ in *behaviour*, not just API (asynchronous captures via webhooks, different decline semantics). If the port assumed a synchronous capture, the port itself may need to change. Ports protect you from vocabulary changes; they can't protect you from a different business process.

**Interviewer follow-up:** *Is an anti-corruption layer the same as an adapter?*

**Answer:** Related, but bigger. An adapter connects one port to one technology. An anti-corruption layer protects a whole bounded context from another system's *model*: it translates concepts like LedgerPro's status "7Z" into NexusCommerce's own invoice states, and usually contains several adapters, facades and translators. See [Chapter 6](#dp-strangler-acl).

---

### Q4. What is dependency inversion, and what is a composition root?

**Short answer:** The **Dependency Inversion Principle** says high-level policy (the pricing rules) should not depend on low-level details (SQL, PayRail); both should depend on abstractions, and the **high-level side owns the abstraction**. **Dependency injection** is the technique of passing those abstractions in from outside. The **composition root** is the single place, near the entry point, where the whole object graph is wired together. In ASP.NET Core, that's `Program.cs` and the module registration methods it calls.

**Full answer:**

Three terms that people blur together:

| Term | What it is | NexusCommerce example |
|---|---|---|
| **Dependency Inversion Principle** (the D in SOLID) | A design rule about *who owns the interface* | `IPaymentGateway` lives in `Ordering.Application`, not next to the PayRail code |
| **Dependency injection** | A technique: receive dependencies through the constructor | `PlaceOrderHandler(IOrderRepository orders, IPaymentGateway payments)` |
| **DI container** | A tool that builds the object graph for you | `Microsoft.Extensions.DependencyInjection` |

You can follow the principle without a container, and use a container while violating it (the core depending on interfaces that live in infrastructure). The composition root is where you choose *which* adapter plugs into *which* port. Keep it at the edge and keep it boring:

```csharp
// Nexus.Api/Program.cs: the composition root
var builder = WebApplication.CreateBuilder(args);

builder.Services
    .AddOrderingModule(builder.Configuration)
    .AddPricingModule(builder.Configuration)
    .AddCreditModule(builder.Configuration);

// Fail at startup, not at 2 a.m., if the graph is wrong.
builder.Host.UseDefaultServiceProvider(o =>
{
    o.ValidateScopes = true;
    o.ValidateOnBuild = true;
});

var app = builder.Build();
app.MapOrderingEndpoints();
app.Run();
```

```csharp
// Ordering.Infrastructure/OrderingModule.cs (excerpt)
services.AddScoped<IOrderRepository, EfOrderRepository>();
services.AddScoped<IUnitOfWork>(sp => sp.GetRequiredService<OrderingDbContext>());
services.AddHttpClient<PayRailClient>().AddStandardResilienceHandler();
services.AddScoped<IPaymentGateway, PayRailPaymentGateway>();   // the port meets its adapter here
```

> **Watch out!** The **service locator** anti-pattern is a domain class asking `IServiceProvider` for what it needs at runtime. It hides dependencies and makes the composition root a lie. `GetRequiredService` outside the root or a factory deserves a question.

**What great candidates add:**
- Lifetimes matter: `DbContext` is scoped, `HttpClient`s come from `IHttpClientFactory`, stateless services can be singletons.
- One `AddXModule` method per module keeps the root readable and makes module boundaries visible.

**Red flags:**
- "DI and DIP are the same thing."
- An interface for every class "because DI needs interfaces". Concrete classes inject fine; interfaces are for real seams.
- `new PayRailClient()` inside a domain service.

**Interviewer follow-up:** *Ritesh registered a scoped service inside a singleton and it worked on his laptop. What went wrong in production?*

**Answer:** The singleton captured the first scoped instance and kept it for the app's lifetime, so every request shared one `DbContext`. That gives stale data, thread-safety exceptions under load and memory growth. It "worked" locally because there was one request at a time. Scope validation at startup (on by default in Development, turned on explicitly above for every environment) would have failed fast.

**Interviewer follow-up:** *How does dependency inversion help when you later extract a module into a service?*

**Answer:** If Ordering depends on an `ICreditCheck` port rather than Credit's internals, extraction means swapping an in-process adapter for an HTTP or messaging adapter. The core doesn't change. That's exactly how the modular monolith in [Chapter 2](#dp-modular-monolith-ddd) prepares for extraction.

---

## Domain modelling building blocks

### Q5. What are the repository and unit of work patterns, and what is the generic repository trap?

**Short answer:** A **repository** gives the domain a collection-like way to load and save **aggregates**, in domain language (`GetAsync(OrderId)`, `Add(order)`), hiding how they are stored. A **unit of work** tracks everything changed during a business operation and commits it atomically. In EF Core, `DbContext` already is a unit of work and `DbSet` already is a generic repository. The **generic repository trap** is wrapping EF in an `IRepository<T>` for every table, which adds a layer without adding meaning.

**Full answer:**

Evans' rule: **one repository per aggregate root**, not per table. NexusCommerce has an `Order` aggregate (order plus its lines), so there's an `IOrderRepository`, and there is no `IOrderLineRepository`, because lines are only ever changed through their order.

The trap looks innocent:

```csharp
// The trap: a "reusable" repository for every entity
public interface IRepository<T> where T : class
{
    IQueryable<T> Query();
    Task<T?> GetByIdAsync(Guid id);
    void Add(T entity);
    void Update(T entity);
    void Delete(T entity);
}
```

What goes wrong in practice:

1. `Query()` leaks `IQueryable`, so query logic (and N+1 queries) spreads into handlers.
2. `IRepository<OrderLine>` exists, so someone edits a line directly and skips "confirmed orders can't change".
3. `Delete` exists for orders, which NexusCommerce never deletes; finance needs them.
4. It only forwards to `DbSet`, so you get one more layer and less EF power.

The version that adds meaning:

```csharp
// Ordering.Application/Ports/IOrderRepository.cs
public interface IOrderRepository
{
    Task<Order?> GetAsync(OrderId id, CancellationToken ct);
    void Add(Order order);
}

public interface IUnitOfWork
{
    Task<int> SaveChangesAsync(CancellationToken ct = default);
}
```

```csharp
// Ordering.Infrastructure/Persistence/EfOrderRepository.cs
internal sealed class EfOrderRepository(OrderingDbContext db) : IOrderRepository
{
    public Task<Order?> GetAsync(OrderId id, CancellationToken ct) =>
        db.Orders.Include(o => o.Lines).SingleOrDefaultAsync(o => o.Id == id, ct);

    public void Add(Order order) => db.Orders.Add(order);
}

// OrderingDbContext : DbContext, IUnitOfWork — DbContext already has SaveChangesAsync.
```

For **reads that feed screens**, skip the repository and project straight into DTOs with `AsNoTracking()`. Repositories load aggregates you're about to change. That split is "CQRS-lite" ([Q11](#dp-interview-junior/h-q11-what-is-cqrs-and-when-is-it-worth-it)).

> **Boundary check:** if your repository interface could be generated by a tool from the table list, it's not a domain repository.

**What great candidates add:**
- The unit of work should match the use case: one `SaveChangesAsync` per command, ideally changing one aggregate.
- Specification objects can tame complex queries, but a named method is usually enough.

**Red flags:**
- Calling `SaveChanges` inside every repository method, which destroys the unit of work.
- A repository per table, including child entities.
- Returning `IQueryable` from a repository "for flexibility".

**Interviewer follow-up:** *So should we never use a generic repository?*

**Answer:** A generic *base class* that implements `Add` and `GetAsync` for aggregate-specific repositories is fine; it removes boilerplate. The trap is a generic *interface* exposed to the application layer, because it exposes every entity and every operation regardless of the domain's rules.

**Interviewer follow-up:** *How do you make two repositories commit together?*

**Answer:** Share one scoped `DbContext` so one `SaveChangesAsync` commits both. But first ask whether one use case *should* change two aggregates. Vernon's guideline is one per transaction, with others updated through domain events; two-aggregate transactions stop working the day those aggregates live in different services.

**Interviewer follow-up:** *Does Cosmos DB change any of this?*

**Answer:** The pattern holds, but the unit of work shrinks. Cosmos DB transactions (transactional batch) only cover items in the **same logical partition**. So an aggregate should live in one partition, often as a single document, and anything across partitions becomes eventually consistent.

---

### Q6. What is an aggregate, and what is an invariant?

**Short answer:** An **invariant** is a business rule that must *always* be true, not just eventually ("a confirmed order can't gain new lines"). An **aggregate** is a cluster of objects loaded, changed and saved as one unit, so its invariants can be enforced in one transaction. Every change goes through the **aggregate root**, the only object outsiders may hold a reference to.

**Full answer:**

NexusCommerce's `Order` aggregate holds the order and its `OrderLine`s. Lavanya's rules that must hold every time it's saved:

- Lines change only while the order is a **draft**.
- Quantities are multiples of the supplier's **pack size** (Prerna's paint ships in boxes of 6).
- A product appears on at most one line.

```mermaid
erDiagram
  ORDER ||--|{ ORDER_LINE : contains
  ORDER }o--|| BUYER : "placed by, referenced by id"
  ORDER_LINE }o--|| PRODUCT : "refers to, by id"
  ORDER {
    guid OrderId PK
    guid BuyerId
    string Status
    int Version
  }
  ORDER_LINE {
    guid ProductId
    int Quantity
    decimal UnitPrice
  }
```

The root enforces the rules, and no setter is public:

```csharp
// Ordering.Domain/Orders/Order.cs
public sealed class Order : AggregateRoot
{
    private readonly List<OrderLine> _lines = [];
    public OrderId Id { get; }
    public OrderStatus Status { get; private set; } = OrderStatus.Draft;
    public IReadOnlyList<OrderLine> Lines => _lines;

    public void AddLine(ProductId product, Quantity quantity, PackSize pack, Money contractPrice)
    {
        if (Status != OrderStatus.Draft)
            throw new DomainException("Only draft orders can change.");
        if (quantity.Units % pack.Units != 0)
            throw new DomainException($"This product ships in packs of {pack.Units}.");
        if (_lines.Any(l => l.ProductId == product))
            throw new DomainException("Product already on the order.");

        _lines.Add(new OrderLine(product, quantity, contractPrice));
    }
}
```

Vaughn Vernon's rules keep aggregates healthy: design them **small**, reference other aggregates **by ID**, change **one aggregate per transaction**, and use **optimistic concurrency** (a row version or ETag).

Now the interesting one. "An order must not exceed the buyer's available credit" spans `Order` *and* `CreditAccount`. It is **not** an order invariant. It's enforced by reserving credit as a checkout step, while the order waits in a "pending credit" state.

> **Aha!** The aggregate boundary *is* your consistency boundary. Inside it, rules are instant; across it, rules are eventual. Drawing it is a conversation with Lavanya, not a database decision.

> 🔗 **Deep dive:** The building blocks, with the month 8 crisis, are in [Chapter 2](#dp-modular-monolith-ddd). DDD basics are in [Services · Ch 2 · Breaking the monolith — Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple).

**What great candidates add:**
- An aggregate is about *transactional consistency*, not "things that are related".
- In Cosmos DB, an aggregate usually maps to one document in one logical partition, which makes the boundary physical.

**Red flags:**
- A `Customer` aggregate containing every order the customer ever placed.
- Public setters, or "invariants are validated in the controller".

**Interviewer follow-up:** *Two of Trisha's buyers edit the same draft order at once. What happens?*

**Answer:** Both load version 7. The first save succeeds and bumps it to 8. The second save says "update where version = 7", matches zero rows, and EF Core throws `DbUpdateConcurrencyException`; the API returns 409 and the client reloads. Without the version check, the second save silently overwrites the first: a lost update.

**Interviewer follow-up:** *How do you enforce "SKUs are unique across the catalogue"? That isn't inside one aggregate.*

**Answer:** Let the database do it with a unique index. Set-based rules like uniqueness don't fit aggregates; modelling a "catalogue" aggregate holding every product just to check uniqueness creates a giant, contended aggregate.

---

### Q7. What is a value object, and why not just use primitives?

**Short answer:** A **value object** is defined by its values, has no identity and is immutable: two `Money(120.00, "GBP")` values are equal and interchangeable. Using value objects instead of raw `decimal`s and `string`s (avoiding **primitive obsession**) puts validation and behaviour in one place and makes illegal states unrepresentable.

**Full answer:**

Entities keep their identity through change (order `ORD-1042` is the same order after you add a line). Value objects don't: change the amount and it's a *different* value.

NexusCommerce's early code passed `decimal price` and `string` codes everywhere, which produced three real bugs: an EUR supplier price added to a GBP total, a quantity of 7 accepted for a pack size of 6, and a 3-letter LedgerPro customer code passed where a buyer GUID was expected. Value objects catch these at construction or at compile time:

```csharp
// SharedKernel/Money.cs
public sealed record Money(decimal Amount, string Currency)
{
    public static Money Zero(string currency) => new(0m, currency);

    public static Money operator +(Money a, Money b) =>
        a.Currency == b.Currency
            ? a with { Amount = a.Amount + b.Amount }
            : throw new InvalidOperationException($"Cannot add {b.Currency} to {a.Currency}.");
}

// SharedKernel/Quantity.cs: C# 14's field keyword keeps validation next to the property
public sealed record Quantity
{
    public required int Units
    {
        get;
        init => field = value > 0 ? value : throw new ArgumentOutOfRangeException(nameof(value));
    }
}

// Strongly typed IDs stop "string soup"
public readonly record struct BuyerId(Guid Value);
```

Records give value equality for free. In EF Core, map value objects as **owned types** or **complex types** (check the current EF Core docs for what complex types support in EF Core 10), and strongly typed IDs with value converters.

**What great candidates add:**
- Value objects are the cheapest DDD building block with the fastest payback; even a plain layered app benefits.
- Behaviour belongs on them (`DateRange.Overlaps`, `PriceTier.Applies(quantity)`), including money rounding, which is a finance decision.

**Red flags:**
- Value objects with setters, or with their own table and ID "just in case".
- Money stored as `double`.

**Interviewer follow-up:** *Any gotchas with C# records as value objects?*

**Answer:** Two. A record containing a `List<T>` compares the list by *reference*, so two equal-looking price tiers aren't equal; use custom equality or an immutable collection that compares contents. And a `record struct` always has a `default` (here, a null currency) that bypasses your validation, which is why `Money` is a class record while simple ID wrappers can be structs.

**Interviewer follow-up:** *Is an address an entity or a value object?*

**Answer:** It depends on the context, and that's the right answer. An order's delivery address is a value object: a snapshot copied onto the order. A buyer's address-book entry ("Warehouse 3") that staff edit and future orders follow is an entity; orders copy its value when placed.

---

### Q8. What is a domain event, and how is it different from an integration event?

**Short answer:** A **domain event** records something meaningful that happened, in the past tense and the business's language (`OrderConfirmed`, `CreditLimitChanged`). It's raised by an aggregate and handled **inside the same bounded context**. An **integration event** is a published, versioned contract that crosses a boundary to other modules or services, usually through a broker, and must be delivered reliably.

**Full answer:**

When an `Order` is confirmed, Ordering's own handlers may update a "recent orders" view. Invoicing and Fulfilment need to know too, but they should receive a *stable, published* event, not Ordering's internal class.

```mermaid
sequenceDiagram
  participant H as PlaceOrder handler
  participant O as Order aggregate
  participant U as Unit of work
  participant D as In-process dispatcher
  participant X as Outbox table
  H->>O: Confirm()
  O->>O: Raise OrderConfirmed
  H->>U: SaveChangesAsync
  U->>D: Dispatch to local handlers
  U->>X: Map to integration event, same transaction
  U-->>H: Commit
  Note over X: A relay later publishes to Service Bus
```

```csharp
// Ordering.Domain/Orders/OrderConfirmed.cs: the domain event, rich types, free to refactor
public sealed record OrderConfirmed(OrderId OrderId, BuyerId BuyerId, Money Total) : IDomainEvent;

// Ordering.Contracts/V1/OrderConfirmedV1.cs: the integration event, primitive and versioned
public sealed record OrderConfirmedV1(Guid OrderId, Guid BuyerId, decimal Total, string Currency, DateTimeOffset ConfirmedAt);
```

| | Domain event | Integration event |
|---|---|---|
| **Audience** | Same bounded context | Other modules or services |
| **Transport** | In-process dispatch | Broker, via an outbox |
| **Change cost** | Refactor freely | Versioning discipline |

You don't need a library to dispatch domain events; a small dispatcher that resolves handlers from DI is enough. (MediatR moved to a commercial licence in 2025, so check licence terms if your team uses it.)

> 🔗 **Deep dive:** Why the integration event goes through an outbox is covered in detail in [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write).

**What great candidates add:**
- Commands vs events: `ReserveStock` can be refused; `StockReserved` already happened.
- Domain events make side effects searchable: "what happens when an order is confirmed?" has one answer.

**Red flags:**
- Publishing to Service Bus inside `SaveChanges` without an outbox (the dual-write trap).
- Events named like commands (`SendInvoice`) or CRUD (`OrderUpdated`), or domain classes used as the wire contract.

**Interviewer follow-up:** *Should domain event handlers run before or after the commit?*

**Answer:** Handlers that must succeed or fail *with* the change (updating another aggregate in the same module) can run before commit, in the same transaction. Anything with external side effects (emails, other services) runs *after* commit through the outbox; otherwise you can email Trisha about an order that then failed to save.

**Interviewer follow-up:** *A downstream handler fails after the order committed. Is the order inconsistent?*

**Answer:** Not if the side effect is driven from the outbox: the message waits, the relay retries, and the consumer is idempotent. The order is committed; the downstream effect is applied *eventually*. That's the deal you accept once work crosses an aggregate or service boundary.

---

### Q9. What is a modular monolith, and why would you choose one?

**Short answer:** A **modular monolith** is one deployable application split internally into **modules aligned with business capabilities** (bounded contexts). Each module owns its data and exposes a small public contract that other modules must use. You get most of the organisational benefits of microservices without the distributed-systems tax of network failures, sagas and many pipelines.

**Full answer:**

Month 8: 14 developers, one codebase, no walls. Orders code queried Inventory tables directly. "Customer" meant four different things. A pricing change broke invoicing. Ritesh's first real change failed tests in two modules he'd never opened, and he spent a day believing he'd broken production. He hadn't; the codebase had.

The fix was not microservices. It was modules with walls:

```mermaid
flowchart LR
  subgraph app["NexusCommerce.Api: one deployable on Container Apps"]
    O["Ordering module"]
    P["Pricing module"]
    C["Credit module"]
    I["Inventory module"]
    V["Invoicing module"]
  end
  O -->|"IPricingApi contract"| P
  O -->|"ICreditApi contract"| C
  O -.->|"OrderConfirmed in-process event"| I
  O -.->|"OrderConfirmed in-process event"| V
  DB["Azure SQL Database<br/>one schema per module"]
  app --> DB
```

The rules that make it modular rather than "folders":

1. **One schema per module.** No module reads another's tables.
2. **Public contracts only.** A small `*.Contracts` project per module; everything else is `internal`.
3. **Language per module.** "Customer" is a `Buyer` in Ordering and an `Account` in Credit.
4. **Enforced in CI** with architecture tests:

```csharp
// Architecture.Tests/ModuleBoundaryTests.cs (NetArchTest)
[Fact]
public void Ordering_must_not_depend_on_Inventory_internals()
{
    var result = Types.InAssembly(typeof(OrderingModule).Assembly)
        .ShouldNot().HaveDependencyOn("Nexus.Inventory.Infrastructure")
        .GetResult();

    Assert.True(result.IsSuccessful);
}
```

Because nobody touches a module's tables, extracting it later is weeks of work, not a year.

> **Boundary check:** extract a module when it needs a different scaling profile, release cadence or technology. Not before.

> 🔗 **Deep dive:** Built step by step in [Services · Ch 2 · Breaking the monolith — Step 1: build the modular monolith in .NET](#services-breaking-monolith/h-step-1-build-the-modular-monolith-in-net); this track's version with DDD building blocks is [Chapter 2](#dp-modular-monolith-ddd).

**What great candidates add:**
- In-process modules can still share a transaction when truly needed, a superpower you lose after extraction. Use it sparingly.
- Conway's Law: module boundaries should match team boundaries, or they erode.

**Red flags:**
- Folders named after domains with shared tables underneath.
- Starting with 20 microservices for a team of 6, or having no mechanism to stop boundary violations.

**Interviewer follow-up:** *Invoicing needs an order's lines. Can it just read `ordering.OrderLines`?*

**Answer:** No. Either Ordering includes the lines in the `OrderConfirmed` integration event (event-carried state transfer), or Invoicing calls Ordering's public contract. Reading the table couples Invoicing to Ordering's private schema, which is exactly what broke invoicing in month 8.

**Interviewer follow-up:** *Method calls or events between modules?*

**Answer:** Chosen by intent. A contract call when the caller needs an answer to continue (Ordering asks Pricing for a contract price); an event when the publisher doesn't care who reacts. If in-process events go through an outbox from day one, the flow works unchanged when a module moves out.

---

## Distributed data: sagas, CQRS and event sourcing

### Q10. What is a saga?

**Short answer:** A **saga** keeps data consistent across services without a distributed transaction. It splits a business operation into a sequence of **local transactions**, one per service. If a later step fails, it runs **compensating transactions** that semantically undo the earlier ones (release the stock, release the credit, refund the payment). The idea comes from Garcia-Molina and Salem's 1987 paper, "Sagas".

**Full answer:**

Year 1: checkout spans Orders, Credit, Inventory and Payments (PayRail). One Tuesday it failed halfway. Trisha's card was **captured**, stock was **not** reserved, and her credit hold sat there for **3 days** because nothing released it. Every service had done its own job; nobody owned the whole.

You can't wrap four databases and PayRail in one ACID transaction. A saga makes the failure path explicit:

```mermaid
sequenceDiagram
  participant O as Orders
  participant C as Credit
  participant I as Inventory
  participant P as Payments via PayRail
  O->>O: T1 create order as Pending
  O->>C: T2 hold credit
  C-->>O: Credit held
  O->>I: T3 reserve stock
  I-->>O: Out of stock
  Note over O: T3 failed, compensate in reverse
  O->>C: C2 release credit hold
  O->>O: C1 mark order Rejected
  Note over P: Payment never attempted
```

1. Run T1, T2, T3… each as a committed local transaction in its own service.
2. If step *n* fails, run the compensations for steps *n−1* down to 1.
3. Compensations are **business actions**, not rollbacks: a refund is a new, visible transaction.
4. Every step and compensation is **idempotent**, because messages get redelivered.

Coordination comes in two styles. **Choreography**: services react to each other's events, with no central brain; fine for 2–4 steps. **Orchestration**: a central orchestrator (on Azure, often Durable Functions) issues commands and tracks state; better for longer flows with branches and timeouts.

> **Watch out!** A saga gives up the **I** in ACID: other requests can see the in-between state. That's why orders sit in a visible "Pending" state.

> 🔗 **Deep dive:** Saga basics are already covered in detail in [Services · Ch 5 · Idempotency, retries and sagas — The Saga pattern](#services-resilience/h-the-saga-pattern) and [Messaging · Ch 8 · Poison messages, DLQs and sagas — Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration). Pivot transactions and isolation countermeasures are in [Chapter 3](#dp-saga).

**What great candidates add:**
- Step order matters: easy-to-undo steps first, the hard-to-undo step (capturing payment) as late as possible.
- Some steps can't be compensated (an email was sent), so you design a follow-up action instead.
- A correlation ID across every step, and an answer to "where is order 1042 right now?"

**Red flags:**
- "We use a distributed transaction across the services."
- Calling compensation a "rollback", or no mention of idempotency.

**Interviewer follow-up:** *What if a compensation fails?*

**Answer:** Retry it; compensations must be designed to succeed eventually (idempotent, retried with backoff). If it keeps failing, it goes to a dead-letter queue and alerts a human with a runbook. A silently dropped compensation is precisely Trisha's 3-day credit hold.

**Interviewer follow-up:** *Can you have a saga inside a monolith?*

**Answer:** Rarely needed: one process and one database means a local ACID transaction works. The exception is a step that calls an external system you can't enlist, like PayRail. That step still needs saga thinking: a pending state, a compensation and an idempotency key.

---

### Q11. What is CQRS, and when is it worth it?

**Short answer:** **Command Query Responsibility Segregation** separates the model that **changes** data (commands, enforcing invariants) from the model that **reads** it (queries, shaped for screens and reports). The sides can share one database or use separate stores synced by events. It's worth it when reads and writes differ a lot in shape or load; it's overkill for simple CRUD.

**Full answer:**

Year 1–2: at **9 a.m.** every weekday, suppliers open their analytics dashboards. Those queries join months of orders, lines and prices, and they **locked the checkout tables**. Checkout went from 200 ms to several seconds, exactly when buyers place their morning orders.

The two sides want opposite things: the write side wants normalised aggregates and strong consistency; the read side wants denormalised, screen-shaped data and can usually live with a few seconds of lag. CQRS comes in levels; pick the lowest that fixes the problem:

```mermaid
flowchart LR
  L0["Level 0<br/>One model for everything"] --> L1["Level 1<br/>Separate query code,<br/>same database"]
  L1 --> L2["Level 2<br/>Read replica or<br/>separate read tables"]
  L2 --> L3["Level 3<br/>Separate read store fed by events,<br/>for example Cosmos DB"]
```

Supplier analytics went to Level 3, a separate read model fed by `OrderConfirmed` events, because its shape ("orders per supplier per day per product") looked nothing like the write model. The catalogue admin screens stayed at Level 1:

```csharp
// Level 1: queries skip the domain model and project straight to the screen's shape
app.MapGet("/suppliers/{supplierId:guid}/orders/today", (Guid supplierId, ReadDbContext db, CancellationToken ct) =>
    db.SupplierOrderLines.AsNoTracking()
        .Where(l => l.SupplierId == supplierId && l.OrderedOn == DateOnly.FromDateTime(DateTime.UtcNow))
        .Select(l => new { l.OrderId, l.ProductName, l.Quantity, l.LineTotal })
        .ToListAsync(ct));
```

> **Boundary check:** CQRS is *not* event sourcing. You can do CQRS with plain SQL tables.

> 🔗 **Deep dive:** Already covered in detail in [Services · Ch 3 · Who owns the data? — CQRS, explained simply](#services-data/h-cqrs-explained-simply). Read-model design is in [Chapter 4](#dp-cqrs-event-sourcing).

**What great candidates add:**
- Separate stores mean eventual consistency, so Prerna's dashboard can lag by seconds and the UI must be honest about it.
- Read models are disposable and rebuildable, which makes read-side schema changes cheap. CQRS can apply to one module or even one screen.

**Red flags:**
- "CQRS means two databases."
- CQRS everywhere, including CRUD admin screens.

**Interviewer follow-up:** *Why not just add a read replica?*

**Answer:** It's a great first step and may be enough: heavy reads leave the primary. But it keeps the *write* schema, so the analytics joins stay heavy. When the read shape differs a lot from the write shape, a purpose-built read model wins.

**Interviewer follow-up:** *Trisha places an order and immediately opens "My orders", but it isn't there. What do you do?*

**Answer:** Simplest first: return the created order in the command response so the UI shows it at once; read a user's own recent writes from the write model for a short window; or have the query wait until the read model reaches the version the command returned. The [senior bank](#dp-interview-senior) goes deep on this.

---

### Q12. What is event sourcing?

**Short answer:** **Event sourcing** stores an entity's state as an **append-only sequence of events** (`CreditLimitRaised`, `CreditHeld`, `CreditReleased`) instead of overwriting the current state. Current state is rebuilt by replaying the events. You get a perfect audit trail and "what was true on 14 March?", at the cost of harder querying, versioning and tooling.

**Full answer:**

After an auditor's visit, Himani asked: "Show me every change to Trisha's chain's credit limit in two years, who made it and why." The `CreditAccounts` table had one `CreditLimit` column, overwritten on every change. The history was gone.

With event sourcing, the stream *is* the record:

```mermaid
flowchart LR
  E1["CreditAccountOpened<br/>limit 50,000"] --> E2["CreditLimitRaised<br/>to 80,000 by Lavanya"]
  E2 --> E3["CreditHeld<br/>12,000 for order 1042"]
  E3 --> E4["CreditReleased<br/>12,000, order cancelled"]
  E4 --> S["Current state<br/>limit 80,000, held 0"]
```

```csharp
// Credit.Domain/CreditAccount.cs: state is a fold over events
public sealed class CreditAccount
{
    public decimal Limit { get; private set; }
    public decimal Held { get; private set; }
    public int Version { get; private set; }

    public static CreditAccount Rehydrate(IEnumerable<ICreditEvent> history)
    {
        var account = new CreditAccount();
        foreach (var e in history) account.Apply(e);
        return account;
    }

    private void Apply(ICreditEvent e)
    {
        switch (e)
        {
            case CreditAccountOpened o: Limit = o.Limit; break;
            case CreditLimitRaised r: Limit = r.NewLimit; break;
            case CreditHeld h: Held += h.Amount; break;
            case CreditReleased r: Held -= r.Amount; break;
        }
        Version++;
    }
}
```

To handle a command: load and replay the stream, check the rules, then append new events with an **expected version** so a concurrent writer can't sneak in. Projections subscribe to the new events and update read models (that's where CQRS comes in). On Azure, common stores are Cosmos DB (partitioned by stream ID, with the change feed driving projections), Marten on PostgreSQL, or EventStoreDB, now branded KurrentDB (check the current naming and licensing).

> **Watch out!** Someone proposed "event-source everything", including catalogue admin screens. Nobody has ever asked what a product description said last Tuesday. Event sourcing is for domains where **history is the business**: credit, payments, ledgers.

> 🔗 **Deep dive:** The idea in plain English is in [Services · Ch 3 · Who owns the data? — Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending). When to use it and when not to is in [Chapter 4](#dp-cqrs-event-sourcing).

**What great candidates add:**
- Event sourcing (a persistence technique) is not event-driven architecture (a communication style).
- An audit table next to normal tables may satisfy Himani for far less; event sourcing wins only when events *drive* the state.

**Red flags:**
- "Event sourcing means we publish events to Service Bus."
- Proposing it for CRUD screens, or not knowing queries need projections.

**Interviewer follow-up:** *Isn't replaying thousands of events on every request slow?*

**Answer:** It can be. Design short streams (a credit account per period rather than one stream forever), and take **snapshots** where needed: store the state at version N and replay only later events. Snapshots are a cache you can delete and rebuild. Most streams never need one; measure first.

**Interviewer follow-up:** *A buyer asks you to delete their personal data. Events are immutable. Now what?*

**Answer:** Keep personal data out of events where you can (a buyer ID, not a name). Where you can't, use **crypto-shredding**: encrypt personal fields with a per-person key and delete the key on request. Agree the approach with your privacy and legal team; it's a policy decision as much as a technical one.

---

## Resilience basics

### Q13. Retry vs circuit breaker vs timeout: what does each one do, and how do they work together?

**Short answer:** A **timeout** caps how long you wait for one call. A **retry** tries again after a *transient* failure, with exponential backoff and jitter. A **circuit breaker** watches the failure rate and, when a dependency is clearly unhealthy, stops calling it for a while and fails fast. They're designed to combine: the timeout turns a hang into a failure, the retry absorbs blips, and the breaker stops retries hammering something that's down.

**Full answer:**

Year 3: ShipWise slowed to **30 seconds** per call. Checkout called it synchronously for delivery quotes, with the default 100-second `HttpClient` timeout and no breaker. Every checkout request held a thread while it waited, the thread pool starved, and checkout went down for **everyone**. Then a naive retry loop (3 attempts, no delay) **tripled** the load on ShipWise exactly when it was struggling: a retry storm.

| Pattern | Question it answers | Misused, it causes |
|---|---|---|
| **Timeout** | How long will I wait? | Too short: fails healthy slow calls |
| **Retry** | Was that a blip? | No backoff or limit: retry storms |
| **Circuit breaker** | Is it broken right now? | Too sensitive: trips on normal noise |

The breaker is a small state machine:

```mermaid
stateDiagram-v2
  [*] --> Closed
  Closed --> Open: failure ratio over threshold
  Open --> HalfOpen: break duration elapsed
  HalfOpen --> Closed: trial call succeeds
  HalfOpen --> Open: trial call fails
```

In .NET 10, the quickest safe start is the standard resilience handler from `Microsoft.Extensions.Http.Resilience`:

```csharp
// Shipping.Infrastructure/ShippingModule.cs
services.AddHttpClient<ShipWiseClient>(c => c.BaseAddress = new Uri(config["ShipWise:BaseUrl"]!))
    .AddStandardResilienceHandler(); // rate limiter, total timeout, retry, circuit breaker, attempt timeout
```

The other half of the fix was a **fallback**: with the breaker open, checkout says "delivery date confirmed by email" and the order still goes through.

> **Aha!** Retries handle *transient* failures. Ten minutes of downtime isn't transient. That's the breaker's job.

> 🔗 **Deep dive:** Backoff and jitter are already covered in detail in [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets) and breakers in [Services · Ch 5 · Idempotency, retries and sagas — Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box). Pipeline ordering and tuning are in [Chapter 9](#dp-resilience).

**What great candidates add:**
- Retry only **transient** errors (408, 429, 5xx, connection failures), only **idempotent** operations or ones carrying an idempotency key, and honour `Retry-After`.
- There are two timeouts: per attempt, and for the whole operation including retries.

**Red flags:**
- `for (int i = 0; i < 3; i++)` with no delay, or retrying a POST without an idempotency key.
- The default 100-second timeout on a checkout-path call, or the deprecated `Microsoft.Extensions.Http.Polly` package in new code.

**Interviewer follow-up:** *Why add jitter to exponential backoff?*

**Answer:** Without it, every client that failed together retries together (1 s, 2 s, 4 s), in synchronised waves that knock the dependency over again. Jitter randomises each delay so the dependency sees a smooth trickle instead of spikes.

**Interviewer follow-up:** *Where else do retries hide besides your code?*

**Answer:** Azure SDK clients have their own retry policies, Service Bus redelivers messages, API Management can retry to backends, and the mobile app may retry too. Retries multiply across layers (3 layers × 3 attempts = up to 27 calls), so pick one layer to own retries per call path and turn the rest down.

---

### Q14. What is idempotency, and why do distributed patterns depend on it?

**Short answer:** An operation is **idempotent** if doing it twice has the same effect as doing it once. Distributed systems deliver things *at least once*: clients retry on timeouts, brokers redeliver, saga steps get re-run. So every state-changing handler must make repeats harmless, usually with an **idempotency key** for APIs and an **inbox** of processed message IDs for consumers.

**Full answer:**

This is covered in depth elsewhere, so here is how it fits the *patterns*:

| Pattern | Why it needs idempotency |
|---|---|
| **Retry** | A timed-out call may have succeeded; the retry mustn't repeat the effect |
| **Saga** | Steps and compensations re-run after crashes and redeliveries |
| **Outbox** | The relay can publish the same message twice |
| **Claim check** | "File uploaded" can arrive twice; don't import the catalogue twice |
| **Async request-reply** | The client may submit the same long-running job twice |

Trisha's procurement system calls `POST /orders`, sometimes times out, and retries with the **same** `Idempotency-Key`. The first request stored the key with its result; the retry gets the stored result instead of a second order. Where you can, prefer **naturally idempotent** operations: "set reserved quantity for order 1042 to 12" is safe to repeat; "add 12 to reserved stock" is not.

> 🔗 **Deep dive:** Already covered in detail in [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works) and, for consumers, [Messaging · Ch 2 · Delivery, ordering and idempotency — Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless).

**What great candidates add:**
- Store the key **in the same transaction** as the business change, enforced by a unique constraint.
- Return the stored response on a repeat, not just "duplicate detected".

**Red flags:**
- "We have exactly-once delivery, so we don't need idempotency."
- Check-then-insert without a unique constraint, so two concurrent retries both pass.

**Interviewer follow-up:** *Service Bus has duplicate detection. Isn't that enough?*

**Answer:** It removes duplicate *sends* with the same message ID within a time window. It can't stop the same message being *delivered* twice (after a lock expires, say), and it knows nothing about your database. The consumer still needs its own idempotency.

**Interviewer follow-up:** *Who generates the idempotency key?*

**Answer:** The client, once per logical operation, before the first attempt, reused on every retry. A server-generated key would change on retry and the protection would vanish.

---

## The edge and big payloads

### Q15. What's the difference between an API gateway and a Backend for Frontend (BFF)?

**Short answer:** An **API gateway** is a single entry point for *all* clients that handles cross-cutting policy: routing, TLS, token validation, rate limiting, caching. A **Backend for Frontend** is a backend for *one* client experience, usually owned by that frontend's team, which aggregates and reshapes data for it. They're complementary: API Management in front, BFFs behind it.

**Full answer:**

Year 2: the buyer app made **11 calls per screen** over 4G for the order summary, and on a train it took 6 seconds. The supplier portal needed completely different shapes from the same services, and each service validated JWTs slightly differently. Two problems, two patterns:

```mermaid
flowchart LR
  M["Buyer mobile app"] --> G["Azure API Management<br/>TLS, JWT, rate limits"]
  S["Supplier portal"] --> G
  G --> B1["Buyer mobile BFF<br/>on Container Apps"]
  G --> B2["Supplier portal BFF<br/>on Container Apps"]
  B1 --> O["Ordering API"]
  B1 --> P["Pricing API"]
  B1 --> C["Credit API"]
  B2 --> O
  B2 --> I["Inventory API"]
```

| | API gateway | BFF |
|---|---|---|
| **Serves** | Every client | One client experience |
| **Owns** | Policy: auth, TLS, quotas, routing | Composition: one call per screen |
| **Owned by** | Platform team | The frontend's team |
| **Business rules?** | None | Presentation logic only |

With the buyer BFF, the order summary is **one** call; the BFF fans out in parallel inside the region, where calls take milliseconds.

> **Boundary check:** a gateway that calculates discounts has become a "smart pipe" and one team's bottleneck. The gateway enforces *policy*; the BFF composes *views*; domain rules stay in services.

> 🔗 **Deep dive:** Already covered in detail in [Services · Ch 7 · Gateways, APIs and discovery — Backend for Frontend: a concierge for each kind of guest](#services-gateways/h-backend-for-frontend-a-concierge-for-each-kind-of-guest). Aggregation, offloading and partial failures are in [Chapter 7](#dp-gateway-bff).

**What great candidates add:**
- One BFF per *experience*: if iOS and Android show the same screens, one mobile BFF serves both.
- The web BFF is a natural place to keep tokens out of the browser.

**Red flags:**
- One "BFF" shared by every client, which is just a second gateway.
- Credit checks or pricing in the gateway or BFF.

**Interviewer follow-up:** *What if one of the BFF's downstream calls fails?*

**Answer:** The BFF decides per field. If the delivery estimate fails, return the summary without it plus a flag the app can show; if the order itself fails, the response fails. Each call gets its own timeout so one slow service can't hold the screen hostage. The [senior bank](#dp-interview-senior) goes deeper.

**Interviewer follow-up:** *Why not GraphQL instead of BFFs?*

**Answer:** GraphQL can fix "11 calls" by letting the client ask for exactly what it needs, and some teams use a GraphQL server *as* their BFF. It brings query-cost control, harder HTTP caching and a schema to govern. It's an alternative to a hand-written BFF, not a replacement for the gateway's policies.

---

### Q16. What are the claim check and valet key patterns, and how do they differ?

**Short answer:** Both keep large payloads off paths that can't handle them. **Claim check**: store the payload in a blob and send only a small reference (the "claim ticket") through the broker. **Valet key**: give a client a restricted, short-lived token (on Azure, a **user delegation SAS**) to upload or download one blob **directly**, bypassing your API servers. Claim check protects the *broker*; valet key protects the *API*.

**Full answer:**

Year 3: a supplier uploaded a **200 MB** catalogue CSV. The API buffered it in memory (slowing every other supplier), then tried to put it on Service Bus, whose message size limits vary by tier (Premium supports large messages; check the current limits). The fix combines both patterns:

```mermaid
sequenceDiagram
  participant S as Supplier portal
  participant A as Upload API
  participant B as Blob Storage
  participant E as Event Grid
  participant Q as Service Bus
  participant W as Catalogue importer
  S->>A: Request upload for catalogue.csv
  A-->>S: User delegation SAS, write only, 15 minutes, one blob
  S->>B: PUT file directly with the SAS
  B->>E: BlobCreated event
  E->>Q: Small message with the blob URL
  Q->>W: Claim ticket delivered
  W->>B: Read file with managed identity
  W->>W: Import rows idempotently
```

The valet key, issued after the API has authorised the caller for that supplier:

```csharp
// Catalogue.Api/UploadEndpoints.cs
app.MapPost("/suppliers/{supplierId:guid}/catalogue-uploads", async (
    Guid supplierId, BlobServiceClient blobs, CancellationToken ct) =>
{
    var startsOn = DateTimeOffset.UtcNow.AddMinutes(-2);   // allow clock skew
    var expiresOn = DateTimeOffset.UtcNow.AddMinutes(15);
    var key = await blobs.GetUserDelegationKeyAsync(startsOn, expiresOn, ct);

    var blobName = $"{supplierId}/{Guid.NewGuid()}.csv";
    var blob = blobs.GetBlobContainerClient("catalogue-uploads").GetBlobClient(blobName);

    var sas = new BlobSasBuilder
    {
        BlobContainerName = "catalogue-uploads", BlobName = blobName,
        Resource = "b", StartsOn = startsOn, ExpiresOn = expiresOn
    };
    sas.SetPermissions(BlobSasPermissions.Create | BlobSasPermissions.Write);

    var uri = new BlobUriBuilder(blob.Uri) { Sas = sas.ToSasQueryParameters(key.Value, blobs.AccountName) }.ToUri();
    return Results.Ok(new { uploadUrl = uri, blobName });
});
```

A user delegation SAS is signed with Microsoft Entra credentials, not the storage account key, so the API never needs the key at all.

> 🔗 **Deep dive:** Already covered in detail in [Messaging · Ch 4 · Azure Service Bus — Big messages: the claim-check pattern](#messaging-service-bus/h-big-messages-the-claim-check-pattern) and [System Design · Ch 10 · Blobs, search and data pipelines — Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c). Both patterns plus async request-reply are in [Chapter 10](#dp-claim-check-async).

**What great candidates add:**
- Uploads are untrusted: scan them (Defender for Storage offers malware scanning; check the current feature names) before the importer sees them, the quarantine pattern from [Chapter 12](#dp-ops-security).
- The importer must be idempotent, and lifecycle rules should clean up processed uploads.

**Red flags:**
- Base64-encoding a large file into a message.
- A container-wide SAS with read, write and delete, valid for a week.

**Interviewer follow-up:** *The message arrives, but a lifecycle rule already deleted the blob. Now what?*

**Answer:** That's the claim check's classic failure: the ticket outlives the coat. Keep blobs comfortably longer than the message's maximum time-to-live plus dead-letter handling time, and treat "blob not found" as a permanent failure that dead-letters with a clear reason, not something to retry forever.

**Interviewer follow-up:** *Isn't handing clients a SAS a security risk?*

**Answer:** Less than streaming everything through your API, if it's tightly scoped: one blob, minimum permissions, short expiry, HTTPS only, issued only to an authenticated, authorised caller. The valet key opens the car door, not the house.

---

## Operations and migration

### Q17. What is health endpoint monitoring, and what's the difference between liveness and readiness?

**Short answer:** The **Health Endpoint Monitoring** pattern exposes endpoints that load balancers, orchestrators and monitors probe to decide whether an instance should get traffic. **Liveness** asks "is this process stuck, should it be restarted?" and checks almost nothing. **Readiness** asks "can this instance serve requests right now?" and checks only dependencies it truly can't work without. Confusing the two causes outages.

**Full answer:**

A year 3 security audit finding was blunt: "There is no health endpoint for the load balancer." Front Door was sending traffic to instances that had started but couldn't reach the database yet.

```csharp
// Nexus.Api/Program.cs
builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy(), tags: ["live"])
    .AddDbContextCheck<OrderingDbContext>("ordering-db", tags: ["ready"]);

app.MapHealthChecks("/health/live", new() { Predicate = c => c.Tags.Contains("live") });
app.MapHealthChecks("/health/ready", new() { Predicate = c => c.Tags.Contains("ready") });
```

| Probe | Question | On failure |
|---|---|---|
| **Startup** | Finished starting? | Wait; don't kill it yet |
| **Liveness** | Stuck? | Restart the container |
| **Readiness** | Should it get traffic? | Stop routing to it; don't restart |

**Container Apps** configures startup, liveness and readiness probes per container; **Azure Front Door** and **Application Gateway** probe origins to decide where traffic goes.

> **Watch out!** If readiness checks a **shared** dependency (one Azure SQL Database behind every instance), a blip makes *every* instance unready at once and the load balancer has nowhere to send traffic. You've turned a partial degradation into a total outage.

> 🔗 **Deep dive:** Already covered in detail in [Services · Ch 4 · Observability and correlation IDs — Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness) and [System Design · Ch 2 · Load balancers, proxies and gateways — Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down). The pattern alongside gatekeeper and external configuration is in [Chapter 12](#dp-ops-security).

**What great candidates add:**
- Keep detailed health reports off the public internet, and cache check results for a few seconds so probes don't become load.
- Synthetic tests (Application Insights availability tests) check the user journey from outside, complementing instance probes.

**Red flags:**
- A liveness probe that checks the database, so a database blip restart-loops every container.
- One `/health` endpoint for every purpose.

**Interviewer follow-up:** *Should readiness check PayRail?*

**Answer:** Usually not. Without PayRail, an instance can still browse catalogues, edit drafts and show orders, so pulling it from rotation makes everything worse. Handle PayRail with a circuit breaker and fallback in the payment path, and show its health on a dashboard.

**Interviewer follow-up:** *What status code should an unhealthy endpoint return?*

**Answer:** 503 for unhealthy and 200 for healthy (ASP.NET Core's defaults). Degraded returns 200 by default, which usually means "still serving, but look at me".

---

### Q18. What is the strangler fig pattern?

**Short answer:** The **strangler fig** replaces a legacy system **incrementally**: put a routing facade in front, build functionality piece by piece in a new system, route each piece to the new implementation when it's ready, and retire the legacy parts until nothing is left. It's named after the fig that slowly grows around a host tree (Martin Fowler, 2004), and it's the alternative to a big-bang rewrite.

**Full answer:**

Year 2: invoicing depended on **LedgerPro**, the 15-year-old SOAP/XML ERP whose status "7Z" apparently means partially paid. A full rewrite had been **abandoned after 9 months**, still rebuilding undocumented edge cases while the old system kept changing. Vaibhav's verdict: "No more big bangs."

```mermaid
timeline
  title Strangling LedgerPro invoicing, slice by slice
  section Year 2
    Quarter 1 : Facade in front of invoicing : All traffic still goes to LedgerPro
    Quarter 2 : New service issues credit notes : Routed for one pilot buyer
    Quarter 3 : New service invoices new buyers : LedgerPro keeps existing buyers
  section Year 3
    Quarter 1 : Existing buyers migrated in batches : Data synced back for old reports
    Quarter 2 : LedgerPro invoicing switched off : Facade routes everything to the new service
```

1. **Put a facade in front** (API Management, YARP or Front Door rules) routing 100% to legacy. Nothing changes for users.
2. **Pick a thin slice** with clear boundaries and real value (credit notes before invoices).
3. **Build it new**, behind an anti-corruption layer so LedgerPro's model doesn't leak in.
4. **Route that slice** by path, tenant or percentage, keeping one owner per record while both systems run.
5. **Repeat**, and switch off each legacy part once no traffic reaches it.

Every step is reversible: if the new credit notes misbehave, the facade routes back to LedgerPro in minutes.

> **Boundary check:** the strangler fig needs a seam to intercept calls. With no seam to route (a batch job reading a shared file), create one first, or use branch by abstraction inside the code.

> 🔗 **Deep dive:** Already covered in detail in [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern) and [Services · Interview · Senior — Q22. Walk me through executing a Strangler Fig migration.](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration). AI-assisted modernisation is in [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 3: strangler-fig modernisation](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net). The NexusCommerce version, with branch by abstraction and the anti-corruption layer, is [Chapter 6](#dp-strangler-acl).

**What great candidates add:**
- The facade is on every request's path, so it must be simple and highly available.
- Characterisation tests that pin legacy behaviour make old-vs-new comparisons safe. Running two systems costs money for months; budget for it and finish.

**Red flags:**
- "We'll rewrite it all and switch over on a weekend."
- No anti-corruption layer, so the new system inherits "7Z", or no plan for data both systems need.

**Interviewer follow-up:** *How do you choose the first slice?*

**Answer:** Clear boundaries, low risk, real value, and something that teaches you about the legacy system. Credit notes fit: few integrations, lower volume than invoices, frequent pain for finance. Avoid the most tangled, critical piece first, and avoid something so trivial it proves nothing.

**Interviewer follow-up:** *How do you know you're done?*

**Answer:** When telemetry shows zero requests to legacy routes for an agreed period, the data sync is off and the legacy parts are formally decommissioned; then remove the facade's legacy routes. Many migrations stall at 90%, and per-route traffic dashboards make the last 10% visible.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Port vs adapter? | The port is the interface the core owns; the adapter implements it for a technology |
| What is the composition root? | The one place, at the entry point, where the object graph is wired |
| One repository per table or per aggregate? | Per aggregate root |
| What does an aggregate protect? | Its invariants, inside one transaction |
| Entity or value object: `Money`? | Value object |
| Domain event vs integration event? | Inside the context vs a published contract across contexts |
| Is CQRS the same as event sourcing? | No |
| A saga gives up which ACID letter? | Isolation |
| Retry or circuit breaker for a 10-minute outage? | Circuit breaker, with a fallback |
| Gateway or BFF for "11 calls per screen"? | BFF |
| Claim check protects what? | The broker, from large payloads |
| Valet key on Azure? | A tightly scoped, short-lived user delegation SAS |
| Should liveness check the database? | No |

## Sources

- Erich Gamma, Richard Helm, Ralph Johnson and John Vlissides, *Design Patterns: Elements of Reusable Object-Oriented Software* (Addison-Wesley, 1994).
- Eric Evans, *Domain-Driven Design* (2003); Vaughn Vernon, *Implementing Domain-Driven Design* (2013).
- Alistair Cockburn, "Hexagonal architecture" (alistair.cockburn.us); Robert C. Martin, *Clean Architecture* (2017).
- Martin Fowler's bliki: CQRS, EventSourcing, StranglerFigApplication, BoundedContext (martinfowler.com).
- Hector Garcia-Molina and Kenneth Salem, "Sagas" (ACM SIGMOD, 1987); Chris Richardson, *Microservices Patterns* (Manning, 2018) and microservices.io.
- Michael Nygard, *Release It!* (2nd edition, 2018).
- Microsoft Azure Architecture Center, Cloud Design Patterns catalogue: Saga, CQRS, Event Sourcing, Retry, Circuit Breaker, Backends for Frontends, Claim Check, Valet Key, Health Endpoint Monitoring, Strangler Fig (learn.microsoft.com/azure/architecture/patterns).
- Microsoft Learn: Microsoft.Extensions.Http.Resilience; ASP.NET Core health checks; dependency injection in .NET; EF Core owned and complex types; Blob Storage user delegation SAS. Polly documentation (pollydocs.org); NetArchTest.

**Next:** [Interview bank · Senior](#dp-interview-senior) (Q19–Q40).
