---
title: Interview bank · Junior and mid-level
track: Design Patterns
date: 2026-12-02
summary: Eighteen junior and mid-level design pattern questions, from "what is a pattern?" to the strangler fig. Each has a short answer, a full NexusCommerce answer, red flags (warning signs) and likely interviewer follow-ups.
---

"What is a saga?" asks the interviewer, and then the room is quiet. You know the word. You have even used it at work. But the first sentence doesn't come. Say your answers aloud here first, then compare. After 18 questions, that first sentence comes by itself.

## Learning objectives

After reading this page, you'll be able to:

- Explain layered, hexagonal and clean architecture
- Describe the main Domain-Driven Design building blocks
- Explain saga, CQRS and event sourcing in simple words
- Say how retries, timeouts and circuit breakers work together
- Answer questions about gateways, large files, health checks and migration

## In short

This is part 1 of the Design Patterns interview bank: **Q1–Q18, the patterns every working engineer should be able to explain and defend**. It covers:

- how to arrange the inside of an application (layers, ports and adapters, dependency inversion);
- the DDD (domain-driven design) building blocks (repositories, aggregates, value objects, domain events);
- the first distributed patterns (saga, CQRS, event sourcing);
- resilience (surviving failures) basics;
- the edge, where requests come in (gateway, BFF, claim check, valet key);
- health endpoints and the strangler fig.

Every answer uses **NexusCommerce**, the business-to-business wholesale platform from [the story](#dp-story). Each question gives you:

- a short answer of 20 seconds;
- a full answer;
- what great candidates add;
- the red flags (warning signs) that interviewers listen for;
- the follow-up questions they will ask next.

> **Aha!** Nobody expects a junior to have designed a global saga. They *do* expect you to say when you would **not** use a pattern. "I wouldn't use it here, and here's why" is the sentence that gets juniors promoted.

## How to use this bank

### How answers are scored

Interviewers rarely want a textbook definition. For pattern questions they score five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Problem first** | You name the problem the pattern removes before you name the pattern. |
| **Mechanism** | You can explain how it works, step by step, in plain English. |
| **Boundaries** | You say when to use it, when not to, and where it breaks. |
| **Composition** | You know which patterns usually come with it (saga with outbox, CQRS with materialized views). |
| **Real-world mapping** | You can sketch the C# shape and name the Azure service you would use. |

Many interviewers use a rough scale like this, even if they do not write it down:

| Score | What you did |
|---|---|
| 1 | Named the pattern, could not explain it |
| 2 | Explained how it works, no trade-offs |
| 3 | How it works, plus when to use it and when not to (**the minimum for mid-level**) |
| 4 | Added ways it fails and a real example from work |
| 5 | Linked it to other patterns and argued against it where it did not fit |

For example, two candidates explain CQRS. The first says, "It has one model for writing and one for reading." That's a 2. The second adds, "I wouldn't use it for a settings screen." One sentence more, and it's a 3.

### The answer framework

Use the same five steps for almost every question. They match the five-step loop in every chapter of this track. For example, start Q10 with "Mary's card was charged, but no stock was reserved". Don't start with "A saga is a pattern that".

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
| **Junior and mid-level (this page)** | Q1–Q18 | Know each pattern, its purpose and its first limit |
| [Senior](#dp-interview-senior) | Q19–Q40 | Unusual cases, pattern limits and how patterns fail together |
| [Principal and architect](#dp-interview-principal) | From Q41 | Choosing, combining, organisation and cost for a whole platform |

Keep the [Pattern boundaries cheat sheet](#dp-cheatsheet) open while you practise. It is a one-page list of every "when not to use it" in this track.

### What "junior" and "mid-level" mean here

- **Junior** (0–2 years): the short answer, clearly, with one example.
- **Mid-level** (2–5 years): the full answer, at least one "when not to use it", and the first follow-up.

> **Try this yourself:** cover everything below the question. Set a timer and answer out loud: 30 seconds for the short answer, 3 minutes for the full one. Then read the follow-ups and answer those too. That is what a real interview is like.

---

## Foundations: patterns, layers and dependencies

### Q1. What is a design pattern, and how is it different from an architecture pattern?

> **The idea:** A pattern is a known answer to a problem that keeps coming back. The question is about size: some patterns shape a few classes, others shape a whole system. The bigger one costs more to change later.

**Short answer:** A design pattern is a named, reusable solution to a common problem **inside a codebase**, at the level of classes and objects (Strategy, Adapter, Decorator). An architecture pattern shapes **a whole system or a big part of it**.

It decides how parts are split, how they depend on each other, and how data and messages move (layered, hexagonal, CQRS, saga). The difference is the size, and the cost of changing your mind.

**Full answer:**

Both are the same idea at different zoom levels: *a named trade-off that someone has already paid for*. The name is half the value. When Amit says "put an adapter around the PayRail SDK", everyone in the NexusCommerce team understands without a drawing.

| | Design pattern | Architecture pattern | Cloud design pattern |
|---|---|---|---|
| **Size** | A few classes | A whole application or system | Deployed infrastructure and how it behaves when running |
| **Examples** | Strategy, Factory, Adapter, Decorator | Layered, hexagonal, modular monolith, CQRS, saga | Circuit breaker, claim check, deployment stamps, valet key |
| **Cost of changing it** | An afternoon | Months | Months, plus a data move (migration) |
| **NexusCommerce example** | A `VolumeTierDiscount` strategy for Divya's pricing rules | Moving from one ASP.NET Core project to a hexagonal modular monolith | Putting a circuit breaker in front of ShipWise |

Some names appear at more than one zoom level, and this confuses people. The **Adapter** design pattern wraps one class so it fits another interface. The adapters in **ports and adapters** do the same job for a whole outside system (PayRail, LedgerPro, SQL).

The idea is the same, but the effect of a change is very different.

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

The most important thing to say in an interview: **a pattern is never the goal**. The goal is a business result (Divya releases a pricing rule in days, not weeks). A pattern is worth having only when the problem it solves really exists.

> **Boundary check:** if you cannot name a problem that the pattern removes in *your* system today, you are adding cost, not architecture.

**What great candidates add:**
- The Gang of Four book (1994) listed object-oriented design patterns. Architecture patterns come from Fowler, Evans, Cockburn and Microsoft's Cloud Design Patterns catalogue, among others.
- Patterns combine: a saga almost always needs an outbox and idempotent consumers (consumers that are safe to run twice).

**Red flags:**
- Treating patterns as a checklist to tick ("we used all the GoF patterns").
- Not able to name even one case where a pattern would hurt.
- Saying only "microservices" when asked for an architecture pattern.

**Interviewer follow-up:** *Give me an example of a pattern you'd remove from a codebase.*

**Answer:** A generic repository around EF Core that only passes calls on to `DbSet`. It adds a layer, hides useful EF features and gives no business language (see [Q5](#dp-interview-junior/h-q5-what-are-the-repository-and-unit-of-work-patterns-and-what-is-the-generic-repository-trap)). Another common one: a factory class that only ever calls one constructor. If a pattern adds an extra step and solves no current problem, remove it.

**Interviewer follow-up:** *How do you decide between two patterns that both solve the problem?*

**Answer:** Choose the one with the lowest running cost that solves today's problem, and keep the other possible for later. For supplier reports, a read replica (read-only copy) is better than a separate CQRS read store until the replica cannot keep up. See the [selection matrix](#dp-selection-matrix).

---

### Q2. Compare layered, hexagonal and clean architecture.

> **The idea:** All three styles try to keep business rules apart from technical details. To compare them, ask one thing: which way do the dependencies point?

**Short answer:** All three separate business logic from technical details.

- **Layered** puts presentation on top of business on top of data access. So dependencies point *down*, toward the database.
- **Hexagonal** (ports and adapters) puts the application core in the middle. Everything else (UI, database, payment providers) is an adapter plugged into ports. So dependencies point *in*.
- **Clean** architecture is a stricter version of the same inward rule, with named rings: entities, use cases, interface adapters, frameworks.

**Full answer:**

In month 2, NexusCommerce was a classic layered app. Controllers called services, and services called EF Core entities and stored procedures. Then three things happened in the same two weeks:

- Upgrading the PayRail SDK broke **40 files**, because the service layer used SDK types directly.
- Unit testing one discount needed a real database, because the pricing rules were in stored procedures and EF entities.
- Divya's new volume-tier rule took **3 weeks** to release.

The real cause is the direction of dependencies:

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

In the layered version, the business layer *depends on* the data layer, so database shapes leak upward. In hexagonal, the SQL adapter depends on the core: it implements an interface that the core owns. If you change the database, only the adapter changes.

| | Layered | Hexagonal (Cockburn, 2005) | Clean (Martin, 2012) |
|---|---|---|---|
| **Dependency direction** | Top to bottom, toward the database | Outside to inside, toward the core | Outside to inside, the Dependency Rule |
| **What is in the centre** | Nothing. The database is at the bottom. | The application, with ports | Entities, then use cases |
| **Testing business rules** | Often needs the database | Swap adapters for fakes | Swap adapters for fakes |
| **Extra setup** | Lowest | Medium | Highest. Easy to overdo. |
| **Good fit** | CRUD screens, small apps | Apps with real rules and several outside systems | The same, when the team wants clear rings |

> **Aha!** Hexagonal and clean are close relatives, not enemies. In a real .NET solution they usually look the same. You have a `Domain` project and an `Application` project with ports and use cases. You also have an `Infrastructure` project with adapters, and a thin `Api` project.

> **Boundary check:** for a catalogue admin screen that is 95% CRUD, layered is fine. Hexagonal is worth it where the rules are rich (pricing, credit) or the outside systems change often (PayRail, LedgerPro).

> 🔗 **Deep dive:** The full story, with code, is in [Chapter 1 · Layered vs hexagonal vs clean architecture](#dp-layered-hexagonal-clean).

**What great candidates add:**
- Layering is not wrong. The real harm is business code depending on the database. You can mix styles per module: hexagonal for Pricing and Credit, plain layered for Supplier Onboarding forms.
- Architecture tests (NetArchTest or ArchUnitNET) check the dependency rule in CI, so it does not slowly break.

**Red flags:**
- "Clean architecture means having 12 projects." The number of projects is not the architecture.
- Business entities that use `DbContext` or HTTP types, described as "clean".
- Not able to say when the simpler layered style would be better.

**Interviewer follow-up:** *Where does EF Core live in a hexagonal solution?*

**Answer:** In the infrastructure adapter. The core says what it needs (`IOrderRepository`), and the EF Core code lives outside. Many teams accept a practical middle way: the business classes are plain C#, but EF Core *maps* them using configuration classes in infrastructure.

So there are no EF attributes in the business code. What you avoid is business code using `DbContext` or `DbSet`.

**Interviewer follow-up:** *What's the difference between the application layer and the domain layer?*

**Answer:** The domain layer holds business ideas and rules that are true in every use case (an order cannot add lines after confirmation). The application layer runs one use case: load the aggregate, call the domain, save, publish.

It has no business rules of its own. If you find an `if` about pricing in a handler, it probably belongs in the domain.

---

### Q3. Explain ports and adapters with a C# example.

> **The idea:** Your business code says what it needs through an interface, called a **port**. Separate code, called an **adapter**, connects that port to a real tool. So you can change the tool without changing the rules.

**Short answer:** A **port** is an interface that the application core owns, written in the core's language (`IPaymentGateway.CaptureAsync(orderId, amount)`). An **adapter** is code that connects that port to the outside world (`PayRailPaymentGateway` calling PayRail's SDK).

**Driving** adapters call into the core (HTTP endpoints, tests, message handlers). **Driven** adapters are called by the core (database, payments, email).

**Full answer:**

The key word is **owned**. The core decides the shape of the port, using NexusCommerce's own words. PayRail's words (charges, minor units, status strings) never enter the core.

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

The driven adapter, in infrastructure. PayRail is made up, so the shape of its SDK here is only an example:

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

Now, when the PayRail SDK upgrade arrives, Rohan changes one file, runs the adapter's integration tests and is finished.

**What great candidates add:**
- Ports are designed from what the core needs, not copied from the vendor's SDK.
- Vendor oddities stay in the adapter: status mapping, retries, idempotency keys, minor units. Driving adapters include message handlers and scheduled jobs, not only HTTP.

**Red flags:**
- A port called `IPayRailClient` with methods that copy the SDK one to one. That is a wrapper, not a port.
- Returning vendor types (`ChargeResponse`) from the port.
- Mocking `HttpClient` in every business test, when a fake adapter would do.

**Interviewer follow-up:** *We might switch from PayRail to another provider. Does this design make that free?*

**Answer:** Cheaper, not free. The core and its tests do not change. You write a second adapter.

But a new provider can *behave* differently, not just have a different API (asynchronous captures through webhooks, different decline rules). If the port assumed a capture that answers at once, the port itself may need to change.

Ports protect you from changes in words. They cannot protect you from a different business process.

**Interviewer follow-up:** *Is an anti-corruption layer the same as an adapter?*

**Answer:** They are related, but the ACL is bigger. An adapter connects one port to one technology. An anti-corruption layer protects a whole bounded context from another system's *model*. It translates ideas like LedgerPro's status "7Z" into NexusCommerce's own invoice states. It usually contains several adapters, facades and translators. See [Chapter 6](#dp-strangler-acl).

---

### Q4. What is dependency inversion, and what is a composition root?

> **The idea:** Important rules should not depend on small technical details. Both depend on an interface instead. One place at start-up then connects the interface to the real class.

**Short answer:**

- The **Dependency Inversion Principle** says high-level rules (the pricing rules) should not depend on low-level details (SQL, PayRail). Both should depend on abstractions (interfaces), and the **high-level side owns the abstraction**.
- **Dependency injection** is the technique of passing those abstractions in from outside.
- The **composition root** is the one place, near the start of the program, where all the objects are connected. In ASP.NET Core, that is `Program.cs` and the module registration methods it calls.

**Full answer:**

Three terms that people often mix up:

| Term | What it is | NexusCommerce example |
|---|---|---|
| **Dependency Inversion Principle** (the D in SOLID) | A design rule about *who owns the interface* | `IPaymentGateway` is in `Ordering.Application`, not next to the PayRail code |
| **Dependency injection** | A technique: receive dependencies through the constructor | `PlaceOrderHandler(IOrderRepository orders, IPaymentGateway payments)` |
| **DI container** | A tool that builds all the objects for you | `Microsoft.Extensions.DependencyInjection` |

You can follow the principle without a container. You can also use a container and still break the principle (the core depending on interfaces that live in infrastructure). The composition root is where you choose *which* adapter goes into *which* port. Keep it at the edge and keep it simple:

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

> **Watch out!** The **service locator** anti-pattern is a business class asking `IServiceProvider` for what it needs while running. It hides dependencies, so the composition root no longer tells the truth. If you see `GetRequiredService` outside the root or a factory, ask about it.

**What great candidates add:**
- Lifetimes matter: `DbContext` is scoped (one per request), `HttpClient`s come from `IHttpClientFactory`, and services with no state can be singletons (one for the whole app).
- One `AddXModule` method per module keeps the root easy to read and shows the module borders.

**Red flags:**
- "DI and DIP are the same thing."
- An interface for every class "because DI needs interfaces". Concrete classes can be injected too. Interfaces are for real swap points.
- `new PayRailClient()` inside a business service.

**Interviewer follow-up:** *Rohan registered a scoped service inside a singleton and it worked on his laptop. What went wrong in production?*

**Answer:** The singleton kept the first scoped instance for the whole life of the app, so every request shared one `DbContext`. That gives old data, thread safety errors under load and growing memory. It "worked" on the laptop because there was only one request at a time.

Scope validation at start-up would have failed early. (It is on by default in Development, and turned on for every environment in the code above.)

**Interviewer follow-up:** *How does dependency inversion help when you later extract a module into a service?*

**Answer:** Suppose Ordering depends on an `ICreditCheck` port and not on Credit's internal code. Then extraction means swapping an in-process adapter for an HTTP or messaging adapter. The core does not change. That is exactly how the modular monolith in [Chapter 2](#dp-modular-monolith-ddd) prepares for extraction.

---

## Domain modelling building blocks

### Q5. What are the repository and unit of work patterns, and what is the generic repository trap?

> **The idea:** A repository loads and saves business objects. A unit of work saves all the changes together. EF Core already does much of both, so an extra wrapper needs a good reason.

**Short answer:** A **repository** lets the business code load and save **aggregates** (groups of objects saved together) like a collection, using business words (`GetAsync(OrderId)`, `Add(order)`). It hides how they are stored. A **unit of work** tracks everything changed during one business operation and saves it all together or not at all. In EF Core, `DbContext` is already a unit of work and `DbSet` is already a generic repository. The **generic repository trap** is wrapping EF in an `IRepository<T>` for every table. This adds a layer without adding meaning.

**Full answer:**

Evans' rule: **one repository per aggregate root** (the main object of the group), not per table. NexusCommerce has an `Order` aggregate (the order plus its lines). So there is an `IOrderRepository`, and no `IOrderLineRepository`, because lines only change through their order.

The trap looks harmless:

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

What goes wrong in real use:

1. `Query()` leaks `IQueryable`, so query logic (and N+1 queries, where one query leads to many more) spreads into handlers.
2. `IRepository<OrderLine>` exists, so someone edits a line directly and skips the rule "confirmed orders can't change".
3. `Delete` exists for orders, but NexusCommerce never deletes them, because finance needs them.
4. It only passes calls to `DbSet`, so you get one more layer and less EF power.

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

For **reads that fill screens**, skip the repository and select straight into DTOs (simple data objects) with `AsNoTracking()`. Repositories load aggregates that you are about to change. That split is "CQRS-lite" ([Q11](#dp-interview-junior/h-q11-what-is-cqrs-and-when-is-it-worth-it)).

> **Boundary check:** if a tool could generate your repository interface from the list of tables, it is not a business (domain) repository.

**What great candidates add:**
- The unit of work should match the use case: one `SaveChangesAsync` per command, and ideally it changes one aggregate.
- Specification objects can help with complex queries, but a method with a clear name is usually enough.

**Red flags:**
- Calling `SaveChanges` inside every repository method, which destroys the unit of work.
- A repository per table, including child objects.
- Returning `IQueryable` from a repository "for flexibility".

**Interviewer follow-up:** *So should we never use a generic repository?*

**Answer:** A generic *base class* that implements `Add` and `GetAsync` for the repositories of each aggregate is fine. It removes repeated code. The trap is a generic *interface* given to the application layer. It exposes every object and every operation, whatever the business rules say.

**Interviewer follow-up:** *How do you make two repositories commit together?*

**Answer:** Share one scoped `DbContext`, so one `SaveChangesAsync` saves both. But first ask if one use case *should* change two aggregates. Vernon's guideline is one per transaction, and the others are updated through domain events. Transactions over two aggregates stop working on the day they live in different services.

**Interviewer follow-up:** *Does Cosmos DB change any of this?*

**Answer:** The pattern stays, but the unit of work gets smaller. Cosmos DB transactions (transactional batch) only cover items in the **same logical partition**. So an aggregate should live in one partition, often as one document. Anything across partitions becomes eventually consistent (correct after a delay).

---

### Q6. What is an aggregate, and what is an invariant?

> **The idea:** Some business rules must be true every time you save. Group the objects that share those rules, and change them only through one main object.

**Short answer:** An **invariant** is a business rule that must *always* be true, not just eventually ("a confirmed order can't gain new lines"). An **aggregate** is a group of objects that are loaded, changed and saved as one unit.

So its invariants can be enforced in one transaction. Every change goes through the **aggregate root**, the only object that outsiders may keep a reference to.

**Full answer:**

NexusCommerce's `Order` aggregate holds the order and its `OrderLine`s. These rules from Divya must be true every time it is saved:

- Lines change only while the order is a **draft**.
- Quantities are multiples of the supplier's **pack size** (Geeta's paint is sent in boxes of 6).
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

Vaughn Vernon's rules keep aggregates healthy. Make them **small**. Refer to other aggregates **by ID**. Change **one aggregate per transaction**. Use **optimistic concurrency** (a row version or ETag, to detect that someone else changed it).

Now the interesting case. "An order must not go over the buyer's available credit" covers both `Order` *and* `CreditAccount`. It is **not** an order invariant. It is enforced by reserving credit as a checkout step, while the order waits in a "pending credit" state.

> **Aha!** The border of the aggregate *is* your consistency border. Inside it, rules apply at once. Across it, rules apply after a delay. Drawing it is a talk with Divya, not a database decision.

> 🔗 **Deep dive:** The building blocks, with the month 8 crisis, are in [Chapter 2](#dp-modular-monolith-ddd). DDD basics are in [Services · Ch 2 · Breaking the monolith — Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple).

**What great candidates add:**
- An aggregate is about *keeping data correct in one transaction*, not about "things that are related".
- In Cosmos DB, an aggregate is usually one document in one logical partition, so the border is physical.

**Red flags:**
- A `Customer` aggregate that holds every order the customer ever placed.
- Public setters, or "invariants are checked in the controller".

**Interviewer follow-up:** *Two of Mary's buyers edit the same draft order at once. What happens?*

**Answer:** Both load version 7. The first save works and changes it to 8. The second save says "update where version = 7", finds zero rows, and EF Core throws `DbUpdateConcurrencyException`. The API returns 409 and the client loads again. Without the version check, the second save silently replaces the first: a lost update.

**Interviewer follow-up:** *How do you enforce "SKUs are unique across the catalogue"? That isn't inside one aggregate.*

**Answer:** Let the database do it with a unique index. Rules about a whole set, like uniqueness, do not fit aggregates. A "catalogue" aggregate holding every product, only to check uniqueness, would be huge and everyone would fight over it.

---

### Q7. What is a value object, and why not just use primitives?

> **The idea:** Some things matter only for their value, like an amount of money. Giving each one its own type puts the checks in one place, so wrong values are harder to create.

**Short answer:** A **value object** is defined by its values, has no identity and cannot change: two `Money(120.00, "GBP")` values are equal and can replace each other. Using value objects in place of raw `decimal`s and `string`s (that habit is called **primitive obsession**) puts checks and behaviour in one place. Wrong states then cannot even be created.

**Full answer:**

Entities keep their identity when they change (order `ORD-1042` is the same order after you add a line). Value objects do not: change the amount and it is a *different* value.

NexusCommerce's early code passed `decimal price` and `string` codes everywhere. This caused three real bugs:

A supplier price in EUR was added to a GBP total. A quantity of 7 was accepted for a pack size of 6. A 3-letter LedgerPro customer code was passed where a buyer GUID was expected.

Value objects catch these when the object is created or when the code is compiled:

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

Records give you value equality for free. In EF Core, map value objects as **owned types** or **complex types**, and strongly typed IDs with value converters. (Check the current EF Core docs for what complex types support in EF Core 10.)

**What great candidates add:**
- Value objects are the cheapest DDD building block with the quickest benefit. Even a plain layered app gains from them.
- Behaviour belongs on them (`DateRange.Overlaps`, `PriceTier.Applies(quantity)`), including money rounding, which is a finance decision.

**Red flags:**
- Value objects with setters, or with their own table and ID "just in case".
- Money stored as `double`.

**Interviewer follow-up:** *Any gotchas with C# records as value objects?*

**Answer:** Two.

- A record that holds a `List<T>` compares the list by *reference*. So two price tiers that look equal are not equal. Use your own equality, or an immutable collection that compares the contents.
- A `record struct` always has a `default` value (here, a null currency) that skips your checks. That is why `Money` is a class record, while simple ID wrappers can be structs.

**Interviewer follow-up:** *Is an address an entity or a value object?*

**Answer:** It depends on the context, and that is the right answer. An order's delivery address is a value object: a copy saved on the order. An entry in a buyer's address book ("Warehouse 3") that staff edit, and that future orders follow, is an entity. Orders copy its value when they are placed.

---

### Q8. What is a domain event, and how is it different from an integration event?

> **The idea:** Both kinds of event say that something happened. The difference is who hears it: code inside the same area, or other modules and services.

**Short answer:** A **domain event** records something important that happened, in the past tense and in business words (`OrderConfirmed`, `CreditLimitChanged`). An aggregate raises it, and it is handled **inside the same bounded context**. An **integration event** is a published, versioned contract that crosses a boundary to other modules or services.

It usually goes through a broker and must be delivered reliably.

**Full answer:**

When an `Order` is confirmed, Ordering's own handlers may update a "recent orders" view. Invoicing and Fulfilment need to know too. But they should receive a *stable, published* event, not Ordering's internal class.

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
| **Transport** | Sent inside the process | Broker, through an outbox |
| **Cost of change** | Change freely | Needs careful versioning |

You do not need a library to send domain events. A small dispatcher that finds handlers in DI is enough. (MediatR moved to a commercial licence in 2025, so check the licence terms if your team uses it.)

> 🔗 **Deep dive:** Why does the integration event go through an outbox? For a detailed answer, see [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write).

**What great candidates add:**
- Commands and events are different: `ReserveStock` can be refused, but `StockReserved` has already happened.
- Domain events make side effects easy to find: "what happens when an order is confirmed?" has one answer.

**Red flags:**
- Publishing to Service Bus inside `SaveChanges` without an outbox (the dual-write trap: two writes that can disagree).
- Events named like commands (`SendInvoice`) or like CRUD (`OrderUpdated`), or business classes used as the message format.

**Interviewer follow-up:** *Should domain event handlers run before or after the commit?*

**Answer:** Handlers that must succeed or fail *with* the change (updating another aggregate in the same module) can run before the save, in the same transaction. Anything with effects outside (emails, other services) runs *after* the save, through the outbox. If not, you might email Mary about an order that then failed to save.

**Interviewer follow-up:** *A downstream handler fails after the order committed. Is the order inconsistent?*

**Answer:** Not if the side effect comes from the outbox: the message waits, the relay tries again, and the consumer is safe to repeat. The order is saved. The later effect happens *eventually* (after a delay). You accept this once work crosses an aggregate or service boundary.

---

### Q9. What is a modular monolith, and why would you choose one?

> **The idea:** You keep one application to release, but build strong walls inside it. Each module owns one business area and its data.

**Short answer:** A **modular monolith** is one deployable application split inside into **modules that match business areas** (bounded contexts). Each module owns its data and offers a small public contract that other modules must use.

You get most of the team benefits of microservices without the cost of distributed systems: network failures, sagas and many pipelines.

**Full answer:**

Month 8: 14 developers, one codebase, no walls. Orders code read Inventory tables directly. "Customer" meant four different things. A pricing change broke invoicing. Rohan's first real change failed tests in two modules he had never opened. He spent a day believing he had broken production. He had not. The codebase had.

*"14 developers and one codebase,"* says the interviewer. *"Why not microservices at once?"*

*"Because the walls were missing, not the network,"* says the candidate. *"Without walls, we'd have the same mess, only slower."*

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

These rules make it modular, not just "folders":

1. **One schema per module.** No module reads another's tables.
2. **Public contracts only.** A small `*.Contracts` project per module. Everything else is `internal`.
3. **Each module has its own words.** "Customer" is a `Buyer` in Ordering and an `Account` in Credit.
4. **Checked in CI** with architecture tests:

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

Because nobody touches a module's tables, moving it out later is weeks of work, not a year.

> **Boundary check:** move a module out when it needs a different way of scaling, release speed or technology. Not before.

> 🔗 **Deep dive:** Built step by step in [Services · Ch 2 · Breaking the monolith — Step 1: build the modular monolith in .NET](#services-breaking-monolith/h-step-1-build-the-modular-monolith-in-net). This track's version with DDD building blocks is [Chapter 2](#dp-modular-monolith-ddd).

**What great candidates add:**
- Modules in one process can still share a transaction when really needed. You lose this power after moving them out. Use it rarely.
- Conway's Law (systems copy team structure): module borders should match team borders, or they wear away.

**Red flags:**
- Folders named after business areas with shared tables under them.
- Starting with 20 microservices for a team of 6, or having nothing that stops border breaking.

**Interviewer follow-up:** *Invoicing needs an order's lines. Can it just read `ordering.OrderLines`?*

**Answer:** No. Either Ordering puts the lines in the `OrderConfirmed` integration event (the event carries the data), or Invoicing calls Ordering's public contract. Reading the table ties Invoicing to Ordering's private schema, which is exactly what broke invoicing in month 8.

**Interviewer follow-up:** *Method calls or events between modules?*

**Answer:** It depends on what you want. Use a contract call when the caller needs an answer to go on (Ordering asks Pricing for a contract price). Use an event when the publisher does not care who reacts.

If in-process events go through an outbox from the first day, the flow works without change when a module moves out.

---

## Distributed data: sagas, CQRS and event sourcing

### Q10. What is a saga?

> **The idea:** One business action spans several services, so one database transaction can't cover it. You run small steps one by one. If a later step fails, you run actions that cancel the earlier ones.

**Short answer:** A **saga** keeps data consistent across services without a distributed transaction. It splits a business operation into a series of **local transactions**, one per service. If a later step fails, it runs **compensating transactions** that undo the earlier ones in business terms (release the stock, release the credit, refund the payment).

The idea comes from Garcia-Molina and Salem's 1987 paper, "Sagas".

**Full answer:**

Year 1: checkout covers Orders, Credit, Inventory and Payments (PayRail). One Tuesday it failed halfway. Mary's card payment was **captured** (taken), stock was **not** reserved, and her credit hold stayed for **3 days** because nothing released it. Every service had done its own job, but nobody owned the whole thing.

You cannot put four databases and PayRail in one ACID transaction. A saga makes the failure path clear:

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

1. Run T1, T2, T3… each as a saved local transaction in its own service.
2. If step *n* fails, run the compensations for steps *n−1* down to 1.
3. Compensations are **business actions**, not rollbacks: a refund is a new transaction that you can see.
4. Every step and compensation is **idempotent** (safe to repeat), because messages can be delivered again.

There are two styles of coordination. **Choreography**: services react to each other's events, with no central controller. It is fine for 2–4 steps. **Orchestration**: a central orchestrator (on Azure, often Durable Functions) sends commands and tracks the state. It is better for longer flows with branches and timeouts.

> **Watch out!** A saga gives up the **I** (isolation) in ACID: other requests can see the half-done state. That is why orders stay in a visible "Pending" state.

> 🔗 **Deep dive:** To learn saga basics in detail, see [Services · Ch 5 · Idempotency, retries and sagas — The Saga pattern](#services-resilience/h-the-saga-pattern). Also see [Messaging · Ch 8 · Poison messages, DLQs and sagas — Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration). For pivot transactions and ways to handle missing isolation, see [Chapter 3](#dp-saga).

**What great candidates add:**
- The order of steps matters: easy-to-undo steps first, and the hard-to-undo step (taking payment) as late as possible.
- Some steps cannot be undone (an email was sent), so you plan a follow-up action.
- A correlation ID on every step, and an answer to "where is order 1042 right now?"

**Red flags:**
- "We use a distributed transaction across the services."
- Calling compensation a "rollback", or not mentioning idempotency.

**Interviewer follow-up:** *What if a compensation fails?*

**Answer:** Try it again. Compensations must be designed to succeed in the end (safe to repeat, retried with growing waits). If it keeps failing, it goes to a dead-letter queue (a side queue) and alerts a person who has a runbook. A compensation that is silently lost is exactly Mary's 3-day credit hold.

**Interviewer follow-up:** *Can you have a saga inside a monolith?*

**Answer:** You rarely need one: one process and one database means a local ACID transaction works. The exception is a step that calls an outside system that cannot join the transaction, like PayRail. That step still needs saga thinking: a pending state, a compensation and an idempotency key.

---

### Q11. What is CQRS, and when is it worth it?

> **The idea:** Changing data and reading data often need different shapes. CQRS separates the two. It is only worth the extra work when they really differ.

**Short answer:** **Command Query Responsibility Segregation** separates the model that **changes** data (commands, enforcing invariants) from the model that **reads** it (queries, shaped for screens and reports). The two sides can share one database or use separate stores kept in step by events.

It is worth it when reads and writes differ a lot in shape or load. It is too much for simple CRUD.

**Full answer:**

Year 1–2: at **9 a.m.** every weekday, suppliers open their analytics dashboards. Those queries join months of orders, lines and prices, and they **locked the checkout tables**. Checkout went from 200 ms to several seconds, exactly when buyers place their morning orders.

The two sides want opposite things. The write side wants normalised aggregates (no repeated data) and strong consistency. The read side wants denormalised data (copied together) shaped for screens, and can usually accept a few seconds of delay. CQRS has levels. Choose the lowest level that fixes the problem:

```mermaid
flowchart LR
  L0["Level 0<br/>One model for everything"] --> L1["Level 1<br/>Separate query code,<br/>same database"]
  L1 --> L2["Level 2<br/>Read replica or<br/>separate read tables"]
  L2 --> L3["Level 3<br/>Separate read store fed by events,<br/>for example Cosmos DB"]
```

Supplier analytics went to Level 3, a separate read model fed by `OrderConfirmed` events. Its shape ("orders per supplier per day per product") looked nothing like the write model. The catalogue admin screens stayed at Level 1:

```csharp
// Level 1: queries skip the domain model and project straight to the screen's shape
app.MapGet("/suppliers/{supplierId:guid}/orders/today", (Guid supplierId, ReadDbContext db, CancellationToken ct) =>
    db.SupplierOrderLines.AsNoTracking()
        .Where(l => l.SupplierId == supplierId && l.OrderedOn == DateOnly.FromDateTime(DateTime.UtcNow))
        .Select(l => new { l.OrderId, l.ProductName, l.Quantity, l.LineTotal })
        .ToListAsync(ct));
```

> **Boundary check:** CQRS is *not* event sourcing. You can do CQRS with plain SQL tables.

> 🔗 **Deep dive:** Already explained in detail in [Services · Ch 3 · Who owns the data? — CQRS, explained simply](#services-data/h-cqrs-explained-simply). Read model design is in [Chapter 4](#dp-cqrs-event-sourcing).

**What great candidates add:**
- Separate stores mean eventual consistency. So Geeta's dashboard can be a few seconds behind, and the screen must say so honestly.
- Read models can be thrown away and rebuilt, so changing the read side's schema is cheap. You can use CQRS for just one module or even one screen.

**Red flags:**
- "CQRS means two databases."
- CQRS everywhere, including CRUD admin screens.

**Interviewer follow-up:** *Why not just add a read replica?*

**Answer:** It is a very good first step and may be enough: heavy reads leave the main database. But it keeps the *write* schema, so the analytics joins stay heavy. When the shape of reads is very different from writes, a read model built for the purpose is better.

**Interviewer follow-up:** *Mary places an order and immediately opens "My orders", but it isn't there. What do you do?*

**Answer:** Simplest first:

- return the new order in the command's reply, so the screen shows it at once;
- for a short time, read a user's own recent writes from the write model;
- or make the query wait until the read model reaches the version that the command returned.

The [senior bank](#dp-interview-senior) goes deep into this.

---

### Q12. What is event sourcing?

> **The idea:** Instead of saving only the latest value, you save every change. You can then rebuild the current state and also see the past.

**Short answer:** **Event sourcing** stores the state of an object as a **list of events that you only add to** (`CreditLimitRaised`, `CreditHeld`, `CreditReleased`). It does not overwrite the current state. You rebuild the current state by replaying the events.

You get a perfect audit record and "what was true on 14 March?". The cost is harder querying, versioning and tooling.

**Full answer:**

After an auditor's visit, Seema asked about Mary's chain's credit limit: "Show me every change in two years, who made it and why." The `CreditAccounts` table had one `CreditLimit` column. Every change overwrote it. The history was lost.

With event sourcing, the stream of events *is* the record:

```mermaid
flowchart LR
  E1["CreditAccountOpened<br/>limit 50,000"] --> E2["CreditLimitRaised<br/>to 80,000 by Divya"]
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

To handle a command: load and replay the stream, check the rules, then add new events with an **expected version**, so another writer cannot slip in between. Projections (read copies) listen to the new events and update read models (this is where CQRS comes in).

On Azure, there are common stores. One is Cosmos DB, partitioned by stream ID, with the change feed driving projections. Others are Marten on PostgreSQL, or EventStoreDB, now branded KurrentDB (check the current name and licence).

> **Watch out!** Someone suggested "event-source everything", including catalogue admin screens. Nobody has ever asked what a product description said last Tuesday. Event sourcing is for areas where **history is the business**: credit, payments, ledgers (account books).

> 🔗 **Deep dive:** The idea in plain English is in [Services · Ch 3 · Who owns the data? — Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending). When to use it and when not to is in [Chapter 4](#dp-cqrs-event-sourcing).

**What great candidates add:**
- Event sourcing (a way to store data) is not event-driven architecture (a way for services to talk).
- An audit table next to normal tables may satisfy Seema at much lower cost. Event sourcing is better only when events *decide* the state.

**Red flags:**
- "Event sourcing means we publish events to Service Bus."
- Suggesting it for CRUD screens, or not knowing that queries need projections.

**Interviewer follow-up:** *Isn't replaying thousands of events on every request slow?*

**Answer:** It can be. Design short streams (a credit account per period, not one stream for ever). Take **snapshots** where needed: save the state at version N and replay only later events. Snapshots are a cache that you can delete and rebuild. Most streams never need one, so measure first.

**Interviewer follow-up:** *A buyer asks you to delete their personal data. Events are immutable. Now what?*

**Answer:** Where you can, keep personal data out of events (a buyer ID, not a name). Where you cannot, use **crypto-shredding**: encrypt personal fields with a key for each person, and delete the key when asked. Agree this with your privacy and legal team. It is a policy decision as much as a technical one.

---

## Resilience basics

### Q13. Retry vs circuit breaker vs timeout: what does each one do, and how do they work together?

> **The idea:** Each tool answers a different question. How long do I wait? Should I try again? Should I stop calling for a while?

**Short answer:**

- A **timeout** limits how long you wait for one call.
- A **retry** tries again after a *short-lived* failure, with exponential backoff (growing waits) and jitter (small random changes).
- A **circuit breaker** watches the failure rate. When a dependency is clearly unhealthy, it stops calling it for a while and fails fast.

They are designed to work together. The timeout turns a hang into a failure. The retry gets past short problems. The breaker stops retries from hitting something that is down.

**Full answer:**

Year 3: ShipWise slowed to **30 seconds** per call. Checkout called it and waited for delivery quotes, with the default 100-second `HttpClient` timeout and no breaker. Every checkout request held a thread while it waited.

The thread pool ran out of threads, and checkout went down for **everyone**. Then a simple retry loop (3 attempts, no delay) **tripled** the load on ShipWise exactly when it was struggling: a retry storm.

| Pattern | Question it answers | Misused, it causes |
|---|---|---|
| **Timeout** | How long will I wait? | Too short: fails healthy slow calls |
| **Retry** | Was that a short problem? | No backoff or limit: retry storms |
| **Circuit breaker** | Is it broken right now? | Too sensitive: opens on normal noise |

The breaker is a small state machine (a set of states with rules):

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

The other half of the fix was a **fallback** (a plan B). When the breaker is open, checkout says "delivery date confirmed by email". The order still goes through.

> **Aha!** Retries handle *short-lived* failures. Ten minutes of downtime is not short-lived. That is the breaker's job.

> 🔗 **Deep dive:** To learn about backoff and jitter in detail, see [System Design · Ch 8 · Rate limiting and fault tolerance — Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets). For breakers, see [Services · Ch 5 · Idempotency, retries and sagas — Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box). For the order of the pipeline and tuning, see [Chapter 9](#dp-resilience).

**What great candidates add:**
- Retry only **short-lived** errors (408, 429, 5xx, connection failures). Retry only operations that are **safe to repeat**, or that carry an idempotency key. Follow `Retry-After`.
- There are two timeouts: one for each attempt, and one for the whole operation with all retries.

**Red flags:**
- `for (int i = 0; i < 3; i++)` with no delay, or retrying a POST with no idempotency key.
- The default 100-second timeout on a call in the checkout path, or the old (deprecated) `Microsoft.Extensions.Http.Polly` package in new code.

**Interviewer follow-up:** *Why add jitter to exponential backoff?*

**Answer:** Without it, all clients that failed together retry together (1 s, 2 s, 4 s). These waves hit the dependency at the same moment and knock it over again. Jitter makes each delay a bit random, so the dependency gets a smooth flow instead of peaks.

**Interviewer follow-up:** *Where else do retries hide besides your code?*

**Answer:** Azure SDK clients have their own retry rules, Service Bus delivers messages again, API Management can retry calls to backends, and the mobile app may retry too. Retries multiply across layers (3 layers × 3 attempts = up to 27 calls).

So choose one layer to own retries for each call path and turn the others down.

---

### Q14. What is idempotency, and why do distributed patterns depend on it?

> **The idea:** In distributed systems, the same request or message can arrive twice. Your code must give the same result whether it runs once or twice.

**Short answer:** An operation is **idempotent** if doing it twice has the same effect as doing it once. Distributed systems deliver things *at least once*: clients retry after timeouts, brokers deliver again, saga steps run again.

So every handler that changes state must make repeats harmless. Usually that means an **idempotency key** for APIs, and an **inbox** (list of handled message IDs) for consumers.

**Full answer:**

This is covered in detail elsewhere, so here is how it fits with the *patterns*:

| Pattern | Why it needs idempotency |
|---|---|
| **Retry** | A call that timed out may have worked, so the retry must not repeat the effect |
| **Saga** | Steps and compensations run again after crashes and repeat deliveries |
| **Outbox** | The relay can publish the same message twice |
| **Claim check** | "File uploaded" can arrive twice. Do not import the catalogue twice. |
| **Async request-reply** | The client may send the same long job twice |

Mary's buying system calls `POST /orders`, sometimes times out, and tries again with the **same** `Idempotency-Key`. The first request saved the key with its result. The retry gets the saved result, not a second order.

*"And if the app makes a new key for every try?"* asks the interviewer.

*"Then the server sees two different orders,"* says the candidate. *"And Mary gets all her paint twice."*

Where you can, prefer operations that are **idempotent by nature**: "set reserved quantity for order 1042 to 12" is safe to repeat. "Add 12 to reserved stock" is not.

> 🔗 **Deep dive:** This is already explained in detail in [Services · Ch 5 · Idempotency, retries and sagas — How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works). For consumers, see [Messaging · Ch 2 · Delivery, ordering and idempotency — Idempotency: making repeats harmless](#messaging-delivery/h-idempotency-making-repeats-harmless).

**What great candidates add:**
- Save the key **in the same transaction** as the business change, with a unique constraint.
- Return the saved reply on a repeat, not just "duplicate found".

**Red flags:**
- "We have exactly-once delivery, so we don't need idempotency."
- Check and then insert with no unique constraint, so two retries at the same time both pass.

**Interviewer follow-up:** *Service Bus has duplicate detection. Isn't that enough?*

**Answer:** It removes duplicate *sends* with the same message ID within a time window. It cannot stop the same message being *delivered* twice (for example after a lock expires), and it knows nothing about your database. The consumer still needs its own idempotency.

**Interviewer follow-up:** *Who generates the idempotency key?*

**Answer:** The client, once for each logical operation, before the first attempt, and it reuses the key on every retry. If the server made the key, it would change on a retry and the protection would be lost.

---

## The edge and big payloads

### Q15. What's the difference between an API gateway and a Backend for Frontend (BFF)?

> **The idea:** Both sit between clients and services. A gateway does shared work for every client. A BFF shapes data for one kind of client.

**Short answer:** An **API gateway** is one entry point for *all* clients that handles shared rules: routing, TLS, token checks, rate limits, caching. A **Backend for Frontend** is a backend for *one* kind of client, usually owned by that frontend's team.

It combines and reshapes data for that client. They work together: API Management in front, BFFs behind it.

**Full answer:**

Year 2: the buyer app made **11 calls per screen** over 4G to show the order summary. On a train it took 6 seconds. The supplier portal needed very different data shapes from the same services, and each service checked JWTs a little differently. Two problems, two patterns:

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
| **Serves** | Every client | One kind of client |
| **Owns** | Rules: sign-in, TLS, quotas, routing | Combining: one call per screen |
| **Owned by** | Platform team | The frontend's team |
| **Business rules?** | None | Screen logic only |

*"Who calculates the discount, the gateway or the BFF?"* asks the interviewer.

*"Neither,"* says the candidate. *"The Pricing service does. That question was a trap, wasn't it?"*

With the buyer BFF, the order summary is **one** call. The BFF calls many services in parallel inside the region, where calls take milliseconds.

> **Boundary check:** a gateway that calculates discounts has become a "smart pipe" and one team's bottleneck. The gateway enforces *rules*. The BFF puts *views* together. Business rules stay in services.

> 🔗 **Deep dive:** This is already explained in detail in [Services · Ch 7 · Gateways, APIs and discovery — Backend for Frontend: a concierge for each kind of guest](#services-gateways/h-backend-for-frontend-a-concierge-for-each-kind-of-guest). For aggregation, offloading and partial failures, see [Chapter 7](#dp-gateway-bff).

**What great candidates add:**
- One BFF per *kind of experience*: if iOS and Android show the same screens, one mobile BFF serves both.
- The web BFF is a natural place to keep tokens out of the browser.

**Red flags:**
- One "BFF" shared by every client, which is just a second gateway.
- Credit checks or pricing in the gateway or BFF.

**Interviewer follow-up:** *What if one of the BFF's downstream calls fails?*

**Answer:** The BFF decides field by field. If the delivery estimate fails, return the summary without it, with a flag the app can show. If the order itself fails, the whole response fails. Each call has its own timeout, so one slow service cannot block the screen. The [senior bank](#dp-interview-senior) goes deeper.

**Interviewer follow-up:** *Why not GraphQL instead of BFFs?*

**Answer:** GraphQL can fix "11 calls" by letting the client ask for exactly what it needs. Some teams use a GraphQL server *as* their BFF. But it brings query cost control, harder HTTP caching and a schema to manage. It can replace a BFF written by hand, not the gateway's rules.

---

### Q16. What are the claim check and valet key patterns, and how do they differ?

> **The idea:** Large files should not travel where they don't fit. One pattern sends a small reference in the message. The other lets the client use storage directly for a short time.

**Short answer:** Both keep large payloads off paths that cannot handle them. **Claim check**: store the payload in a blob and send only a small reference (the "claim ticket") through the broker. **Valet key**: give a client a limited, short-lived token (on Azure, a **user delegation SAS**) to upload or download one blob **directly**, without passing your API servers.

Claim check protects the *broker*. Valet key protects the *API*.

**Full answer:**

Year 3: a supplier uploaded a **200 MB** catalogue CSV. The API held it all in memory (slowing every other supplier), then tried to put it on Service Bus. Its message size limits depend on the tier (Premium supports large messages, so check the current limits). The fix uses both patterns:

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

The valet key, given after the API has checked that the caller may act for that supplier:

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

A user delegation SAS is signed with Microsoft Entra credentials, not the storage account key. So the API never needs that key.

> 🔗 **Deep dive:** This is already explained in detail. See [Messaging · Ch 4 · Azure Service Bus — Big messages: the claim-check pattern](#messaging-service-bus/h-big-messages-the-claim-check-pattern). Also see [System Design · Ch 10 · Blobs, search and data pipelines — Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c). For both patterns, plus async request-reply, see [Chapter 10](#dp-claim-check-async).

**What great candidates add:**
- Do not trust uploads: scan them before the importer sees them. (Defender for Storage offers malware scanning; check the current feature names.) This is the quarantine pattern from [Chapter 12](#dp-ops-security).
- The importer must be safe to repeat, and lifecycle rules should clean up processed uploads.

**Red flags:**
- Putting a large file, base64 encoded, into a message.
- A SAS for a whole container with read, write and delete, valid for a week.

**Interviewer follow-up:** *The message arrives, but a lifecycle rule already deleted the blob. Now what?*

**Answer:** This is the classic claim check failure: the ticket lives longer than the thing it points to. Keep blobs much longer than the message's maximum lifetime plus the dead-letter handling time. Treat "blob not found" as a permanent failure. Dead-letter it with a clear reason, and do not retry for ever.

**Interviewer follow-up:** *Isn't handing clients a SAS a security risk?*

**Answer:** It is less risky than passing everything through your API, if it is very limited. Allow one blob, the fewest permissions, short expiry and HTTPS only. Allow only a caller who is signed in and allowed. The valet key opens the car door, not the house.

---

## Operations and migration

### Q17. What is health endpoint monitoring, and what's the difference between liveness and readiness?

> **The idea:** Tools ask your service two different questions. Is it stuck and in need of a restart? Can it take requests right now?

**Short answer:** The **Health Endpoint Monitoring** pattern offers addresses that load balancers, orchestrators and monitors call to decide if an instance should get traffic. **Liveness** asks "is this process stuck, and should it be restarted?" and checks almost nothing.

**Readiness** asks "can this instance serve requests now?" and checks only the things it really cannot work without. Mixing them up causes outages.

**Full answer:**

A security audit in year 3 said it plainly: "There is no health endpoint for the load balancer." Some instances had started but could not reach the database yet. Front Door was sending traffic to them.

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
| **Startup** | Finished starting? | Wait. Do not kill it yet. |
| **Liveness** | Stuck? | Restart the container |
| **Readiness** | Should it get traffic? | Stop sending traffic to it. Do not restart it. |

**Container Apps** sets startup, liveness and readiness probes for each container. **Azure Front Door** and **Application Gateway** probe their origins to decide where traffic goes.

> **Watch out!** Suppose readiness checks a **shared** dependency (one Azure SQL Database behind every instance). A short problem then makes *every* instance "not ready" at once, and the load balancer has nowhere to send traffic. You have turned a partial problem into a total outage.

> 🔗 **Deep dive:** This is already explained in detail. See [Services · Ch 4 · Observability and correlation IDs — Step 9: health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness). Also see [System Design · Ch 2 · Load balancers, proxies and gateways — Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down). For the pattern, with gatekeeper and external configuration, see [Chapter 12](#dp-ops-security).

**What great candidates add:**
- Keep detailed health reports off the public internet. Cache check results for a few seconds, so probes do not become load.
- Test calls from outside (Application Insights availability tests) check the user's path. They add to the instance probes.

**Red flags:**
- A liveness probe that checks the database, so a short database problem restarts every container again and again.
- One `/health` endpoint for every purpose.

**Interviewer follow-up:** *Should readiness check PayRail?*

**Answer:** Usually not. Without PayRail, an instance can still show catalogues, edit drafts and show orders. So removing it from traffic makes everything worse. Handle PayRail with a circuit breaker and fallback in the payment path, and show its health on a dashboard.

**Interviewer follow-up:** *What status code should an unhealthy endpoint return?*

**Answer:** 503 for unhealthy and 200 for healthy (ASP.NET Core's defaults). Degraded returns 200 by default, which usually means "still working, but look at me".

---

### Q18. What is the strangler fig pattern?

> **The idea:** You replace an old system one piece at a time. Requests move to the new code when each piece is ready.

**Short answer:** The **strangler fig** replaces a legacy (old) system **bit by bit**:

- put a routing front (facade) in front of it;
- build the functions one by one in a new system;
- send each one to the new code when it is ready;
- remove the old parts until nothing is left.

It is named after the fig tree that slowly grows around another tree (Martin Fowler, 2004). It is the alternative to a big-bang rewrite (replacing everything at once).

**Full answer:**

Year 2: invoicing depended on **LedgerPro**, the 15-year-old SOAP/XML ERP, where status "7Z" apparently means partly paid. A full rewrite had been **given up after 9 months**. It was still rebuilding undocumented special cases while the old system kept changing. Vikram's decision: "No more big bangs."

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

1. **Put a facade in front** (API Management, YARP or Front Door rules) that sends 100% to the old system. Nothing changes for users.
2. **Choose a thin slice** with clear borders and real value (credit notes before invoices).
3. **Build it new**, behind an anti-corruption layer, so LedgerPro's model does not leak in.
4. **Send that slice to the new code** by path, tenant or percentage. Keep one owner for each record while both systems run.
5. **Repeat**, and switch off each old part when no traffic reaches it.

You can undo every step: if the new credit notes go wrong, the facade sends traffic back to LedgerPro in minutes.

> **Boundary check:** the strangler fig needs a seam (a point where you can catch the calls). If there is no seam (for example a batch job reading a shared file), make one first, or use branch by abstraction inside the code.

> 🔗 **Deep dive:** This is already explained in detail. See [Services · Ch 2 · Breaking the monolith — Step 4: the Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern). Also see [Services · Interview · Senior — Q22. Walk me through executing a Strangler Fig migration.](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration). For AI-assisted modernisation, see [Agentic SDLC · Ch 13 · Agents on legacy codebases — Step 3: strangler-fig modernisation](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net). For the NexusCommerce version, with branch by abstraction and the anti-corruption layer, see [Chapter 6](#dp-strangler-acl).

**What great candidates add:**
- The facade is on the path of every request, so it must be simple and always available.
- Tests that record how the old system behaves (characterisation tests) make old-against-new comparisons safe. Running two systems costs money for months. Plan the budget and finish.

**Red flags:**
- "We'll rewrite it all and switch over on a weekend."
- No anti-corruption layer, so the new system copies "7Z". Or no plan for data that both systems need.

**Interviewer follow-up:** *How do you choose the first slice?*

**Answer:** Clear borders, low risk, real value, and something that teaches you about the old system. Credit notes fit: few links to other systems, fewer of them than invoices, and they often cause trouble for finance.

Do not take the most tangled, important piece first. Also do not take one so small that it proves nothing.

**Interviewer follow-up:** *How do you know you're done?*

**Answer:** When monitoring shows no requests to the old routes for an agreed time, the data sync is off and the old parts are formally shut down. Then remove the old routes from the facade. Many migrations stop at 90%, and traffic dashboards per route make the last 10% visible.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Port vs adapter? | The port is the interface that the core owns. The adapter implements it for one technology. |
| What is the composition root? | The one place, at the start, where all objects are connected |
| One repository per table or per aggregate? | Per aggregate root |
| What does an aggregate protect? | Its invariants, inside one transaction |
| Entity or value object: `Money`? | Value object |
| Domain event vs integration event? | Inside the context, or a published contract between contexts |
| Is CQRS the same as event sourcing? | No |
| A saga gives up which ACID letter? | Isolation |
| Retry or circuit breaker for a 10-minute outage? | Circuit breaker, with a fallback |
| Gateway or BFF for "11 calls per screen"? | BFF |
| Claim check protects what? | The broker, from large payloads |
| Valet key on Azure? | A very limited, short-lived user delegation SAS |
| Should liveness check the database? | No |

## Summary

- A pattern is a trade, so say what it gives and what it costs.
- Keep business rules apart from technical details, with dependencies pointing inwards.
- Aggregates protect rules that must always be true.
- Across services, use sagas and make every handler safe to repeat.
- Replace old systems piece by piece, not all at once.

## Sources

- Erich Gamma, Richard Helm, Ralph Johnson and John Vlissides, *Design Patterns: Elements of Reusable Object-Oriented Software* (Addison-Wesley, 1994).
- Eric Evans, *Domain-Driven Design* (2003); Vaughn Vernon, *Implementing Domain-Driven Design* (2013).
- Alistair Cockburn, "Hexagonal architecture" (alistair.cockburn.us); Robert C. Martin, *Clean Architecture* (2017).
- Martin Fowler's bliki: CQRS, EventSourcing, StranglerFigApplication, BoundedContext (martinfowler.com).
- Hector Garcia-Molina and Kenneth Salem, "Sagas" (ACM SIGMOD, 1987); Chris Richardson, *Microservices Patterns* (Manning, 2018) and microservices.io.
- Michael Nygard, *Release It!* (2nd edition, 2018).
- Microsoft Azure Architecture Center, Cloud Design Patterns catalogue. It includes: Saga, CQRS, Event Sourcing, Retry, Circuit Breaker, Backends for Frontends. It also includes: Claim Check, Valet Key, Health Endpoint Monitoring, Strangler Fig (learn.microsoft.com/azure/architecture/patterns).
- Microsoft Learn: Microsoft.Extensions.Http.Resilience; ASP.NET Core health checks; dependency injection in .NET; EF Core owned and complex types; Blob Storage user delegation SAS. Polly documentation (pollydocs.org); NetArchTest.

**Next:** [Interview bank · Senior](#dp-interview-senior) (Q19–Q40).
