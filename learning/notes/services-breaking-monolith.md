---
title: Chapter 2 · Breaking the monolith
track: Services
date: 2026-12-01
summary: How SwiftBite went from one tangled codebase to a modular monolith and then to its first real services, using Domain-Driven Design, Conway's Law and the Strangler Fig pattern on Azure, plus an honest look at what microservices really cost.
---

## In short

You don't "rewrite into microservices". You **find the seams** in your business first (Domain-Driven Design), **tidy the monolith along those seams** (a modular monolith), and only then **peel off one service at a time** while the old system keeps running (the Strangler Fig). Microservices buy you team independence and targeted scaling. You pay for them in network failures, data headaches, operations and cognitive load. Pay only when the bill is worth it.

> **Related tracks:** [Databases in Depth: Ch 9 · Zero-downtime schema changes with expand and contract](#db-schema-migrations); [Data Engineering: Ch 2 · Connecting operational databases safely: watermarks, CDC and integration runtimes](#de-oltp-ingestion).

## The crisis

It's the end of **year 1**. SwiftBite has **500,000 users**, three cities, and **40 engineers** split into six teams. Maya's monolith, `SwiftBite.Web`, the one that saved the company in [Chapter 1](#services-monolith), has become the thing everybody complains about at lunch.

**Monday, 09:12.** Dev Sharma, now the Ordering team lead, opens his pull request. GitHub says: **"This branch has 47 conflicts."** Three teams touched `OrderService.cs` over the weekend. Promotions added discount logic. Delivery added an ETA field. Payments added a refund flag.

**Monday, 11:40.** The CI build finishes. It took **52 minutes**. The test suite has 9,000 tests and 300 of them are flaky. Somebody clicks "re-run" for the third time.

**Tuesday, 18:55.** The Promotions team ships a "Buy one, get one free" campaign. There's a tiny bug: when a cart contains a free item, a loop divides by the item price. Free item, price zero. `DivideByZeroException`. It's in the **checkout path**, because promotions are calculated inside `CheckoutController`.

For **38 minutes**, nobody in Lakeview can place an order. Ananya, trying to order biryani from Spice Route Kitchen, sees a spinning wheel and gives up. The Delivery team, who had nothing to do with promotions, gets paged. The Payments team gets paged. Everybody gets paged.

At 19:04 Dev is queuing at a dosa stall when his phone buzzes for the third time: "Checkout error rate, 100%." He hasn't touched checkout in a week. In the incident channel, the Promotions engineer types the most honest message of the evening: "I think it's me. I only changed the coupon loop." One loop reached every customer in the city because the codebase let it. That, not the loop, is the real bug.

**Wednesday, 10:00.** The post-mortem. Lakshmi Iyer, who joined last month as Head of Engineering, writes three sentences on the whiteboard:

> 1. One team's bug took down everybody's feature.
> 2. Six teams wait for one 52-minute build and one release train.
> 3. We can't scale the menu browsing (busy) without scaling checkout (quiet) and the partner portal (tiny).

Then she turns to you, the founding architect. "Everybody keeps saying 'microservices'. Is that the answer?"

You take a breath. "Maybe. But if we cut this codebase into services **today**, we'll just get the same mess with network calls in the middle. First we need to know **where to cut**."

That's this chapter.

## The concept in plain English

### The architecture spectrum: it's not monolith OR microservices

**In plain English:** an architecture style answers two questions: how many separately deployable pieces do you have, and who owns which data? More pieces let teams move without waiting for each other, and give things more places to break in between.

Most debates treat this as a binary choice. It's really a **spectrum**, and each step to the right buys independence and costs complexity.

> **Aha!** Think of a family moving house. A **monolith** is everyone in one big house. A **modular monolith** is the same house with proper rooms and locked doors. **SOA** is a block of flats with one shared concierge who handles all the mail and gets overwhelmed. **Microservices** are separate houses on the same street, each with its own front door, own bills and own plumbing. **Serverless functions** are hotel rooms: you only pay when someone is sleeping in them, but you don't get to choose the furniture.

Where the analogy breaks: moving house is a one-way trip. Architecture isn't. You can move one room's worth of code into its own house and later move it back, and SwiftBite does exactly that later in this chapter.

```mermaid
flowchart TB
  M["Monolith<br/>one codebase, one deploy, one database"]
  MM["Modular monolith<br/>one deploy, strict internal modules"]
  SOA["Service-oriented architecture<br/>shared services plus an enterprise service bus"]
  MS["Microservices<br/>small, independently deployable services<br/>each owns its data"]
  SL["Serverless and functions<br/>event-triggered units, pay per execution"]
  M --> MM --> SOA --> MS --> SL
```

SwiftBite never sits at a single point. At launch it's a monolith; by year 2, Notifications and Delivery tracking are services while Payments is still a module; by year 5 it runs 8 services for about 120 engineers. Placement is per part, not per company.

> **Boundary check:** the spectrum measures deployment and data independence, not code quality. A well-structured monolith beats a badly cut set of microservices on everything except independent deploys. Moving right is cheap to start and expensive to undo.

### A quick history lesson: what SOA got right and wrong

In the 2000s, big enterprises tried **Service-Oriented Architecture (SOA)**. The ideas were good: split the business into services, talk through contracts, reuse capabilities across the company.

The implementation often went wrong:

| What SOA got right | What SOA got wrong |
|---|---|
| Business capabilities as services | A central **Enterprise Service Bus (ESB)** that grew smart: routing, transformation, business rules all lived in the bus |
| Contracts between services | Heavy contracts (big WSDL/SOAP schemas) owned by a central team |
| Reuse across the organisation | "Reuse" meant one shared Customer service that 40 teams depended on and nobody could change |
| Governance | Governance became a committee that took weeks to approve a field |

**Microservices** kept SOA's good ideas and flipped the bad ones: **smart endpoints, dumb pipes** (the broker just moves messages; the logic lives in the services), **decentralised data**, and **small teams that own a service end to end**.

**The everyday analogy:** the SOA bus was a wedding planner who started by booking the caterer and ended up rewriting the menu, the seating plan and the vows. "Smart endpoints, dumb pipes" is the postal service: it carries sealed envelopes and never edits the letters.

> **Watch out!** You can rebuild an ESB by accident on Azure. If your API Management policies start containing business rules ("if the customer is gold tier, add 10% discount"), you've built a smart pipe. Keep gateways for cross-cutting concerns: auth, rate limits, routing. Business rules stay in services.

> **Boundary check:** a rule in the pipe only applies to traffic that passes through that pipe. When a back-office job calls Ordering directly, the gold-tier discount silently vanishes. Transforming formats in the middle is fine when you integrate packaged systems you can't change; putting **your own** business rules there is not.

### Comparing every architecture style

| Style | Deploy unit | Data | Team independence | Operational cost | Best when |
|---|---|---|---|---|---|
| **Monolith** | One app | One shared DB | Low: everyone shares one release | Lowest | Early product, small team, unclear domain |
| **Modular monolith** | One app | One DB, schema per module | Medium: clear ownership, shared release | Low | 10–60 engineers, domain becoming clear |
| **SOA (ESB)** | Several large services | Often shared | Medium, but central bus team is a bottleneck | High | Integrating many legacy enterprise systems |
| **Microservices** | Many small services | Database per service | High: each team ships on its own | High | Many teams, very different scaling needs, mature DevOps |
| **Serverless / functions** | Functions | Usually external stores | High for small units | Low at low volume, tricky at scale | Event-driven glue, spiky workloads, background jobs |

> **Boundary check:** every cell is a tendency. "Low operational cost" for serverless holds at low or spiky volume; at steady high volume it can flip, as [Chapter 8](#services-compute) shows.

### Domain-Driven Design, made simple

Before you can split anything, you need to know **where the natural seams are**. That's what **Domain-Driven Design (DDD)**, from Eric Evans' 2003 book, is for. Forget the heavy jargon for a moment. DDD boils down to five ideas.

**In plain English:** let the business, not the database schema, decide how you divide the software. Listen to how people talk about the work, notice where meanings shift, and put boundaries there.

**The everyday analogy:** in a hospital, "discharge" means one thing on the ward (the bed is free), another in the pharmacy (medicines to take home) and another in billing (close and invoice the episode). One shared "Discharge" form would run to twelve pages. Each department keeps its own form and they share a few facts: patient, time, episode number.

#### 1. Ubiquitous language: say the same word, mean the same thing

At SwiftBite, the word **"order"** meant different things to different people:
- To the **customer app** team, an order is a cart that's been paid for.
- To the **Delivery** team, an order is a pickup-and-drop job for a rider.
- To **Spice Route Kitchen**, an order is a ticket on the kitchen printer.
- To **Finance**, an order is a line in the daily settlement report.

When one `Order` class tries to be all four, it grows 87 properties and every team edits it. **That's why Dev had 47 merge conflicts.**

DDD says: **each part of the business gets its own model and its own vocabulary**, and inside that part, the words are precise and shared by developers and business people alike.

> **Aha!** The 87-property `Order` class isn't a coding problem. It's a **language** problem. Four meanings were squeezed into one word.

**Edge case: the language drifts.** When Finance starts saying "payout" instead of "settlement", rename the code too. Names drifting from the business's words is how the 87-property class began.

#### 2. Subdomains: core, supporting and generic

Not every part of the business deserves the same love.

| Subdomain type | Meaning | SwiftBite example | Strategy |
|---|---|---|---|
| **Core** | Where you win or lose against competitors | Dispatch (matching riders to orders fast), Ordering experience | Build it yourself, best engineers, most care |
| **Supporting** | Necessary and specific to you, but not a differentiator | Partner Portal, Promotions | Build simply, or customise something existing |
| **Generic** | Every company needs it; solved problems | Payments processing, email/SMS sending, identity | Buy or use a platform: PayFlow, Azure Communication Services, Entra External ID |

**Edge cases and exceptions:**

- **Core moves.** If rivals catch up on fast dispatch, the battle may shift to restaurant tools or loyalty. Revisit the map yearly and move your best engineers with it.
- **Generic isn't careless.** Payments is generic, yet it's the riskiest module in the scorecard below. Buying lowers build effort, not the need for an anti-corruption layer, idempotency and reconciliation.

#### 3. Bounded contexts: the fences around a model

A **bounded context** is a boundary inside which one model and one language apply. Inside the **Delivery** context, "order" means a delivery job with a pickup point and a drop point. Inside **Ordering**, it means items, prices and status. Two different classes, two different databases eventually, connected by a well-defined translation.

> **Aha!** A bounded context is the best first guess for a **service boundary**. Not every context must become a separate service, but a service should almost never span two contexts.

> **Boundary check:** a bounded context is a **language** boundary, not automatically a deployment, database or team boundary. Two contexts can live as modules in one process, as in SwiftBite's phase 1. What a context must never be is **split** between two teams who each edit half of it.

#### 4. Aggregates: the unit you change in one go

Inside a context, an **aggregate** is a cluster of objects you always change together, guarded by one root. `Order` (with its `OrderLines`) is an aggregate in Ordering. The rule: **one transaction changes one aggregate.** If you find yourself needing to change an Order and a Rider in one transaction, that's a sign they're in different contexts and need to talk through events instead (see [Chapter 5](#services-resilience)).

**A worked example:** Ananya places ORD-7781 with a coupon that has one use left. The coupon's use count lives in Promotions' `Coupon` aggregate, not in Ordering's `Order`. In the monolith, one transaction could save the order and decrement the coupon. Once Promotions owns its own database, it can't. So Promotions **reserves** the use, Ordering saves the order, and an event later confirms or releases the reservation: two aggregates, two transactions, one business outcome.

**Edge cases and exceptions:**

- **The giant aggregate.** Make `Restaurant` the root of every menu item and one price change locks the whole menu while customers browse. Keep aggregates small and refer to others by ID.
- **Two edits at once.** Concurrent changes to one aggregate need optimistic concurrency (a row version), or the last writer silently wins.

> 🔗 **Deep dive:** [Design Patterns · Ch 2 · Modular monolith and DDD — Pattern: Aggregates](#dp-modular-monolith-ddd/h-pattern-aggregates).

#### 5. Context mapping: how the fences talk to each other

Contexts have relationships. DDD names the common ones, and naming them helps teams negotiate.

| Pattern | Plain English | SwiftBite example |
|---|---|---|
| **Customer–supplier** | Downstream team's needs shape the upstream team's API | Delivery (customer) asks Ordering (supplier) for a "ready for pickup" event |
| **Conformist** | Downstream just accepts whatever upstream gives | SwiftBite conforms to PayFlow's API; they won't change it for us |
| **Anti-corruption layer (ACL)** | A translator that protects your model from someone else's messy model | A `PayFlowAdapter` turns PayFlow's 40-field response into a clean `PaymentResult` |
| **Shared kernel** | Two teams share a small piece of model and must agree on changes | Ordering and Payments share a `Money` type library |
| **Published language** | A well-documented shared format anyone can consume | The `OrderPlaced` event schema, published in the event catalogue |
| **Open host service** | A public, general-purpose API for many consumers | The Partner API used by restaurants' POS systems |
| **Separate ways** | No integration at all; duplicate rather than couple | The marketing website has its own tiny restaurant list |

Here are the same relationships drawn as SwiftBite's context map:

```mermaid
flowchart TB
  ord["Ordering"]
  del["Delivery"]
  evt["OrderPlaced event schema<br/>in the event catalogue"]
  pf["PayFlow API<br/>SwiftBite conforms to it"]
  subgraph PAYCTX["Payments context"]
    acl["PayFlowAdapter<br/>anti-corruption layer"]
    pay["Payments"]
  end
  papi["Partner API<br/>open host service"]
  pos["Restaurants' POS systems"]
  cat["Catalog"]
  mkt["Marketing website<br/>its own tiny restaurant list"]
  ord -->|"customer-supplier<br/>ready for pickup event"| del
  ord ---|"shared kernel<br/>Money type"| pay
  pf -->|"40-field response"| acl
  acl -->|"clean PaymentResult"| pay
  ord -->|"published language"| evt
  papi -->|"used by"| pos
  cat -.->|"separate ways<br/>duplicated, not integrated"| mkt
```

> **Watch out!** **Shared kernel** sounds friendly but becomes a coupling magnet. Keep it tiny (value types like `Money`, `Address`), version it, and never put business logic in it.

**Edge case:** conformist until it hurts. When PayFlow renames fields in a new API version, code that used PayFlow's types everywhere breaks everywhere. With the ACL, only `PayFlowAdapter` changes.

> **Mini-challenge:** Promotions wants "free delivery for gold members". Fees live in Delivery; membership tier lives in Customer Accounts. A developer proposes adding `IsGoldMember` to Delivery's `DeliveryJob` and reading the Accounts tables directly. What's wrong, and what's cleaner?

<details><summary>Answer</summary>

Delivery would reach into another context's tables with no agreed relationship: an accidental shared database. Cleaner: Accounts publishes `MembershipTierChanged` (a published language) and Delivery keeps its own small copy of each customer's tier, or Ordering passes "fee waived: gold member" in the delivery request (customer–supplier). Delivery gains a fee-waiver reason, not a copy of Accounts' model.

</details>

### Event storming: how SwiftBite found its seams

Lakshmi books a big room for a whole day. On the wall: a 6-metre roll of paper. On the table: piles of sticky notes. In the room: developers, a product manager, a support lead, someone from Finance, and Raghav, a rider who agreed to come in for pizza.

This is **event storming**, a workshop technique created by Alberto Brandolini. The rules are simple:

**The everyday analogy:** it's like rebuilding a wedding day from everyone's photos. The caterer's are all kitchen, the DJ's all dance floor; laid out in time order, the "departments" of the day jump out. Where the analogy breaks: photos are facts, and sticky notes are opinions until someone who does the work corrects them.


1. **Orange notes: domain events**, written in the past tense. "Order placed." "Payment captured." "Rider assigned." "Food picked up." "Order delivered." "Refund issued." Everybody writes, nobody filters, for 30 minutes.
2. **Sort them on a timeline**, left to right.
3. **Blue notes: commands** that cause events. "Place order" → "Order placed".
4. **Yellow notes: actors.** Customer, restaurant, rider, support agent.
5. **Pink notes: hotspots.** Problems, arguments, questions. "What happens if the restaurant rejects the order after payment?" got four pink notes.
6. **Draw the boundaries.** Where the language changes, or where a different group of people cares, draw a line.

By 16:00, the wall shows clear clusters:

```mermaid
flowchart TB
  subgraph CORE["Core subdomains"]
    ORD["Ordering<br/>cart, checkout, order status"]
    DEL["Delivery<br/>dispatch, rider tracking, ETA"]
  end
  subgraph SUP["Supporting subdomains"]
    CAT["Catalog<br/>restaurants, menus, availability"]
    PRO["Promotions<br/>coupons, campaigns"]
    PP["Partner Portal<br/>restaurant onboarding, payouts view"]
  end
  subgraph GEN["Generic subdomains"]
    PAY["Payments<br/>wraps PayFlow"]
    ACC["Customer Accounts<br/>sign-in, profile"]
    NOT["Notifications<br/>push, SMS, email"]
  end
  ORD -- "OrderPlaced" --> DEL
  ORD -- "PaymentRequested" --> PAY
  PRO -- "discount rules" --> ORD
  CAT -- "menu snapshot" --> ORD
  DEL -- "RiderAssigned, OrderDelivered" --> NOT
```

> **Try this yourself:** Pick one feature of a system you work on. Write every business event you can think of on sticky notes (or in a whiteboard app) in the past tense. Sort them in time. Draw lines where the vocabulary changes. You've just done a mini event storm.

> **Aha!** Raghav the rider pointed out something no engineer knew: "When I arrive and the food isn't ready, I wait, and you don't pay me for waiting." That became a new event, **"Rider waiting at restaurant"**, and later a whole feature. Event storming finds **business** insights, not just service boundaries.

> **Boundary check:** event storming finds **candidate** boundaries and the hotspots worth arguing about, not data models or APIs. It needs the people who do the real work in the room; a wall written only by developers mostly rediscovers the database schema.

**Edge cases and exceptions:**

- **CRUD-shaped events.** "Order updated" hides the meaning. Ask "updated how, and why?" until you get "Delivery address changed".
- **Scope too big.** Storming "all of SwiftBite" gives you a wall; storming "basket to doorstep" gives you boundaries. Start with one journey.

### Conway's Law: your architecture will copy your org chart

In 1967, Melvin Conway observed:

> "Organizations which design systems are constrained to produce designs which are copies of the communication structures of these organizations."

**In plain English:** software mirrors who talks to whom. Teams that rarely talk produce parts that meet at a thin, formal interface; one team doing everything produces code with no internal interfaces at all.

**The everyday analogy:** a kitchen brigade. Pastry and grill share a pass, not a chopping board, so the menu is designed in courses each section can own.

At SwiftBite, six teams were editing one codebase, so the code had six teams' fingerprints tangled everywhere. If you want six independent services, you need **six teams that can work independently**, and the reverse: if you create services but keep one team that touches everything, you'll get a tangled distributed system.

The **Inverse Conway Manoeuvre**: design the team structure you want, and the architecture will follow.

The book *Team Topologies* (Matthew Skelton and Manuel Pais) gives a useful vocabulary:

| Team type | Job | SwiftBite example |
|---|---|---|
| **Stream-aligned** | Owns a slice of business value end to end | Ordering team, Delivery team, Catalog team |
| **Platform** | Builds the paved road other teams use | Sanjana's platform team (from [Chapter 4](#services-observability)): CI/CD templates, observability, Container Apps environments |
| **Enabling** | Coaches teams on new skills, temporarily | An "event-driven guild" that helps teams adopt Service Bus |
| **Complicated subsystem** | Owns something needing deep specialist knowledge | The dispatch-optimisation algorithm team |

> **Boundary check:** Conway's Law is a strong tendency, not physics, and the Inverse Conway Manoeuvre is a reorganisation: you're redrawing people's jobs, not boxes. One team owning several services is fine; one service with three owning teams is the smell.

> **Aha!** "Microservices" is as much an **organisational** decision as a technical one. If you have one team of eight people, you almost certainly don't need 15 services.

## Monolith vs microservices

### How the "one team breaks everybody" problem plays out

**The everyday analogy:** a terrace of houses on one fuse board versus houses with their own. With one board, a neighbour's faulty kettle darkens the whole terrace. Where the analogy breaks: your lights still go out if your fridge runs from their socket on an extension lead. A checkout that **synchronously requires** Promotions is on that lead.

| Concern | In the monolith | In microservices |
|---|---|---|
| **A bug in Promotions** | Runs in the same process as checkout; an unhandled exception or a memory leak takes everything down | Runs in its own process; checkout can call it with a timeout and **fall back** to "no discount" if it fails |
| **Deploying a change** | One release train; everyone waits for the slowest team | Each team deploys its service whenever it's ready |
| **Build time** | 52 minutes, every change builds everything | Each service builds in minutes |
| **Scaling** | Scale the whole app, even the quiet parts | Scale Catalog browsing 10x, leave Partner Portal at 2 instances |
| **Merge conflicts** | Constant, in shared classes | Rare, each team has its own repo or folder |
| **A call between features** | An in-memory method call: nanoseconds, never fails on its own | A network call: milliseconds, **can fail, time out, or arrive twice** |
| **A transaction across features** | One database transaction, ACID, easy | Sagas and eventual consistency (see [Chapter 5](#services-resilience)) |
| **Debugging** | One stack trace | Distributed tracing needed (see [Chapter 4](#services-observability)) |
| **Refactoring a boundary** | Move a class, done | Change two APIs, coordinate versions, migrate data |

> **Aha!** Look at the last four rows. Microservices don't remove complexity. They **move** it from inside the code (where your compiler helps) to the network (where nothing helps you unless you build it).

**Tuesday 18:55, replayed in three worlds:**

| World | What the BOGO bug does |
|---|---|
| Monolith, no fallback (what happened) | Every checkout fails for 38 minutes |
| Microservices, no timeout or fallback | Promotions returns a 500, checkout passes it on: the same outage, plus a network hop |
| Either world, with "Promotions may not break checkout" | The error is caught and orders flow without the discount |

Isolation comes from **the rule and the fallback**, not the deployment shape. Separate processes make it stronger (a memory leak can't cross them), but they don't create it.

> **Boundary check:** process isolation stops crashes, not **shared resources** or **bad data**. A runaway Promotions query on a shared database still slows checkout ([Chapter 3](#services-data)'s crisis), and a bug returning a 100% discount crosses any boundary. Validate at the edge: a discount can never exceed the subtotal.

### The middle path: the modular monolith

Here's what most successful teams do, and what SwiftBite did next: **make the monolith modular first.**

A **modular monolith** is still one deployable app, but inside it, each bounded context is a **module** with strict boundaries:
- Each module has its **own folder or projects**, its own public API (an interface or a set of commands), and keeps everything else `internal`.
- Modules **never touch each other's database tables**. Each module gets its own **schema** in the shared Azure SQL database (`ordering.*`, `catalog.*`, `promotions.*`).
- Modules talk through their **public interface** or **in-process events**, never by reaching into each other's classes.
- **Architecture tests** fail the build if someone breaks a rule.

The beauty: you get most of the **design** benefits of microservices (clear ownership, clear seams, less coupling) with none of the **network** costs. And when a module really needs to become a service, the seam is already there.

**The everyday analogy:** one office building where each team has its own floor and key card. Everyone shares the lifts and the fire alarm (one process, one deploy), but nobody opens another team's filing cabinet.

> **Boundary check:** a modular monolith gives **design** independence, not **runtime** independence. One process means one memory pool and one scaling unit; a leak in any module restarts them all. If your pain is runtime, modules alone won't cure it.

**Edge cases and exceptions:**

- **Reporting wants to join everything.** Give it a read model fed by module events, or a read-only replica ([Chapter 3](#services-data)).
- **In-process events vanish on a crash.** An in-memory bus forgets events if the process dies between commit and dispatch. If the event matters, write it to an outbox table in the same transaction ([Chapter 5 · The transactional outbox](#services-resilience/h-the-transactional-outbox-the-dual-write-trap)).

> **Mini-challenge:** a Promotions developer adds a cache holding every campaign's eligible customers in memory. On Friday night the App Service instance runs out of memory and restarts. Did the module boundary protect checkout? What would?

<details><summary>Answer</summary>

No: modules share one process, so one module's memory problem restarts everybody's. Boundaries protect the design, not the runtime. What helps: memory limits and load tests in CI, enough instances that one restart isn't an outage, and, if Promotions keeps needing very different resources, a genuine reason to extract it.

</details>

## The Azure solution

SwiftBite's plan has three phases, and the Azure pieces arrive gradually.

```mermaid
flowchart TB
  subgraph P1["Phase 1 · Modular monolith"]
    A1["SwiftBite.Web on App Service<br/>modules: Ordering, Catalog, Promotions,<br/>Payments, Delivery, Notifications, Accounts"]
    A2["Azure SQL<br/>one schema per module"]
    A1 --> A2
  end
  subgraph P2["Phase 2 · Strangler Fig"]
    B1["Azure Front Door<br/>routes paths"]
    B2["Monolith on App Service"]
    B3["Notifications service<br/>Container Apps"]
    B4["Delivery Tracking service<br/>Container Apps"]
    B1 --> B2
    B1 --> B4
    B2 -- "events via Service Bus" --> B3
  end
  subgraph P3["Phase 3 · Services own their data"]
    C1["Each service has its own store<br/>see Chapter 3"]
  end
  P1 --> P2 --> P3
```

### Step 1: build the modular monolith in .NET

The solution structure Maya and you agreed on:

```text
src/
  SwiftBite.Host/
    # ASP.NET Core entry point, wires modules together
  Modules/
    Ordering/
      SwiftBite.Ordering.Contracts/
        # PUBLIC: commands, queries,
        # integration events, DTOs
      SwiftBite.Ordering/
        # INTERNAL: domain, handlers, EF Core DbContext
    Catalog/
      SwiftBite.Catalog.Contracts/
      SwiftBite.Catalog/
    Promotions/
      SwiftBite.Promotions.Contracts/
      SwiftBite.Promotions/
    ...
  BuildingBlocks/
    SwiftBite.SharedKernel/
      # Money, Address, Result<T>: tiny, no business logic
tests/
  SwiftBite.ArchitectureTests/
```

**The rule:** a module may reference **another module's `.Contracts` project only**, never its implementation project.

Each module registers itself and exposes a small public surface. Everything else is `internal`:

```csharp
// SwiftBite.Promotions/PromotionsModule.cs  (shape only — check names against the package version you install)
namespace SwiftBite.Promotions;

public static class PromotionsModule
{
    public static IServiceCollection AddPromotionsModule(this IServiceCollection services, IConfiguration config)
    {
        services.AddDbContext<PromotionsDbContext>(o =>
            o.UseSqlServer(config.GetConnectionString("SwiftBite"),
                sql => sql.MigrationsHistoryTable("__EFMigrationsHistory", "promotions")));

        // The ONLY thing other modules can use:
        services.AddScoped<IDiscountCalculator, DiscountCalculator>();
        return services;
    }
}

// Everything else stays internal to the module
internal sealed class PromotionsDbContext(DbContextOptions<PromotionsDbContext> options) : DbContext(options)
{
    protected override void OnModelCreating(ModelBuilder b)
    {
        b.HasDefaultSchema("promotions");   // own schema: promotions.Campaigns, promotions.Coupons
    }
}
```

```csharp
// SwiftBite.Promotions.Contracts/IDiscountCalculator.cs — the public door
public interface IDiscountCalculator
{
    Task<DiscountResult> CalculateAsync(CartSnapshot cart, CancellationToken ct);
}

public sealed record DiscountResult(decimal DiscountAmount, string? AppliedCampaign);
```

Now the checkout code in Ordering calls Promotions through the contract, **with a safety net**. This is exactly the fix for Tuesday's outage:

```csharp
// Inside the Ordering module
internal sealed class CheckoutHandler(IDiscountCalculator discounts, ILogger<CheckoutHandler> log)
{
    public async Task<CheckoutResult> HandleAsync(Checkout cmd, CancellationToken ct)
    {
        DiscountResult discount;
        try
        {
            discount = await discounts.CalculateAsync(cmd.Cart, ct);
        }
        catch (Exception ex) when (!ct.IsCancellationRequested)
        {
            // Promotions is optional for checkout. Never let it block an order.
            // (A cancelled request isn't a Promotions failure, so cancellation still flows.)
            log.LogWarning(ex, "Discount calculation failed; continuing without discount");
            discount = new DiscountResult(0m, null);
        }
        // ... price the order, request payment, save
    }
}
```

> **Aha!** The try/catch isn't the clever part. The clever part is the **design decision**: "Promotions is not allowed to break checkout." Once that's written down, the code follows. In [Chapter 5](#services-resilience), the same decision becomes a circuit breaker.

**Tuesday's basket, replayed:** a biryani plus a free "buy one, get one" biryani. `CalculateAsync` throws, the handler logs a warning and carries on with no discount. Ananya can order, but pays for both biryanis, which isn't what the banner promised. That's why a fallback is a product decision, not just a code pattern.

**Edge cases and exceptions:**

- **A fallback that overcharges.** "No discount" is fine for a coupon nobody noticed, not for a free item the customer deliberately added. Better: drop the free item and say so, or switch the campaign off.
- **Slow, not broken.** A 20-second query doesn't throw; it just holds checkout. Give even in-process calls a time limit with a linked `CancellationTokenSource`.
- **Cancellation isn't failure.** If Ananya closes the app, the `when (!ct.IsCancellationRequested)` filter lets cancellation propagate instead of pricing an order nobody is waiting for.

### Step 2: enforce the boundaries with architecture tests

**The everyday analogy:** building regulations with an inspector, not a poster in the lobby. The poster asks you not to knock through load-bearing walls; the inspector refuses to sign off until the wall goes back.

Rules that live in a wiki get broken by Friday. Rules that live in the build stay. **NetArchTest** (or the similar **ArchUnitNET**) lets you write tests about your architecture. The most important rule here, which projects may reference which, is simple enough to check with plain reflection:

```csharp
// tests/SwiftBite.ArchitectureTests/ModuleBoundaryTests.cs  (shape only)
using System.Reflection;

public class ModuleBoundaryTests
{
    private static readonly string[] Modules =
        ["Ordering", "Catalog", "Promotions", "Payments", "Delivery", "Notifications", "Accounts"];

    [Theory]
    [MemberData(nameof(ModulePairs))]
    public void Modules_only_depend_on_other_modules_contracts(string module, string other)
    {
        // Check project references by exact assembly name. A namespace-prefix rule such as
        // HaveDependencyOn("SwiftBite.Promotions.") would also match SwiftBite.Promotions.Contracts,
        // which is exactly the dependency we allow.
        var referenced = Assembly.Load($"SwiftBite.{module}")
            .GetReferencedAssemblies()
            .Select(a => a.Name)
            .ToHashSet();

        Assert.False(referenced.Contains($"SwiftBite.{other}"),
            $"{module} references the {other} implementation. Use SwiftBite.{other}.Contracts instead.");
    }

    public static IEnumerable<object[]> ModulePairs() =>
        from a in Modules from b in Modules where a != b select new object[] { a, b };
}
```

Add a second guard in the database: each module's EF Core context connects with a **SQL user that only has rights on its own schema**. If the Ordering module ever writes `SELECT * FROM promotions.Coupons`, SQL refuses.

```sql
-- One database user per module, least privilege
-- (ordering_module is a user-assigned managed identity only the Ordering DbContext uses)
CREATE USER [ordering_module] FROM EXTERNAL PROVIDER;
GRANT SELECT, INSERT, UPDATE, DELETE ON SCHEMA::ordering TO ordering_module;
-- No grants on catalog, promotions, payments...
```

> **Production war story:** At SwiftBite, the first run of the architecture tests found **212 violations**. The biggest offender was a `ReportingController` that joined tables from five modules. The team didn't fix all 212 in one go. They **froze the count** (the test allowed up to 212 and failed on 213) and lowered the number every sprint. It hit zero in eleven weeks.

> **Boundary check:** these tests see compile-time references and database grants, nothing else. A module calling another over HTTP, through reflection or via a shared cache key slips past them.

**Edge cases and exceptions:**

- **`InternalsVisibleTo` back doors.** One such attribute in Promotions naming Ordering exposes its internals. Fail the build if a module grants it to anything but its own tests.

> **Mini-challenge:** tests green, grants in place, yet a review finds Ordering reading `promotions.Coupons`. Its connection string uses the App Service's shared identity, made `db_owner` "temporarily" during a data fix. What went wrong?

<details><summary>Answer</summary>

The grants were correct but unused: Ordering never connected as `ordering_module`, and `db_owner` reads everything. Give each module's DbContext its own identity, strip the shared identity's role, and add a pipeline check that fails if two modules share an identity or any app identity holds `db_owner`.

</details>

**Result of phase 1, three months later:** merge conflicts dropped sharply, the build split into per-module test runs (14 minutes), and Promotions bugs could no longer crash checkout. Still one deployable, still one App Service, still one database. And now **the seams were real**.

### Step 3: decide which module to extract first

You still have one deployable. Some modules now have a genuine reason to leave. But which first?

**Rule of thumb:** the first service should be **low risk and high learning**. You're not just extracting a module, you're building the whole **paved road**: CI/CD pipeline, container hosting, messaging, logging, tracing, secrets. Learn on something that won't lose money if it hiccups.

SwiftBite's extraction scorecard (score 1–5, higher means "extract sooner"):

| Module | Independent change rate | Different scaling need | Low coupling to others | Low business risk if it breaks | Team ready | Total |
|---|---|---|---|---|---|---|
| **Notifications** | 3 | 4 | 5 | 5 | 4 | **21** |
| **Delivery tracking** | 5 | 5 | 3 | 3 | 4 | **20** |
| Catalog (browse) | 4 | 5 | 3 | 3 | 3 | 18 |
| Promotions | 5 | 2 | 2 | 3 | 3 | 15 |
| Payments | 2 | 2 | 2 | 1 | 3 | 10 |
| Ordering | 4 | 3 | 1 | 1 | 4 | 13 |

**Notifications** goes first: it only *receives* events ("order placed", "rider assigned") and sends push/SMS/email. If it fails, nobody loses money; at worst a push notification is late. Perfect for building the road.

**Delivery tracking** goes second: rider GPS pings arrive every few seconds from thousands of riders, a completely different load profile from the rest of the app.

**Payments** and **Ordering** go **last**, or maybe never. They're tightly coupled and the business risk is highest.

> **Watch out!** Teams love extracting the **most painful** module first because it feels heroic. That's usually the most coupled one, and it's where extractions die halfway. Start where you'll learn fastest and safest.

**The everyday analogy:** a learner driver practises in an empty supermarket car park on a Sunday morning, not on the motorway at rush hour. Notifications is the car park; Payments is the motorway.

> **Boundary check:** the scorecard is a conversation tool, not an algorithm. 21 against 20 means "equally good, decide on other grounds", and a compliance rule demanding isolation for card data would overrule every score. Re-score after each extraction, because the paved road changes "Team ready" for everyone.

### Step 4: the Strangler Fig pattern

Martin Fowler named this pattern after the strangler fig tree, which grows around an old tree, slowly takes over, and eventually stands on its own after the host is gone.

> **Aha!** You never switch off the old system in one big bang. You **put a router in front of it**, build the new piece next to it, move traffic **one route at a time**, and delete the old code only when nothing calls it any more.

**The everyday analogy:** rebuilding a railway station while trains keep running. Open the new platform, move one service, watch a week of rush hours, then move the next.

```mermaid
flowchart TB
  U["Customers and riders"]
  FD["Azure Front Door<br/>the routing facade"]
  subgraph OLD["Monolith on App Service"]
    MON["SwiftBite.Web<br/>everything else"]
  end
  subgraph NEW["New services on Container Apps"]
    TRK["Delivery Tracking service<br/>/api/tracking/*"]
    NOTI["Notifications service"]
  end
  SB["Azure Service Bus<br/>topic: order-events"]
  U --> FD
  FD -- "/api/tracking/* goes to new" --> TRK
  FD -- "everything else" --> MON
  MON -- "publishes OrderPlaced,<br/>RiderAssigned" --> SB
  SB --> NOTI
```

There are two ways to strangle, and SwiftBite used both:

| Technique | How it works | Used for |
|---|---|---|
| **Route interception** | A facade (Front Door, APIM or YARP) sends specific URL paths to the new service | Delivery tracking: `/api/tracking/*` moves to the new service |
| **Event interception** | The monolith publishes events; the new service subscribes and takes over a job | Notifications: the monolith stops sending SMS itself and publishes `OrderPlaced` instead |

**One request through the migration:** Raghav's app calls `GET /api/tracking/ORD-7781`.

| Moment | Who answers | Way back |
|---|---|---|
| Before | The monolith, via the default `/*` route | Not needed |
| Canary | YARP sends about 1 request in 20 to the new service | YARP weight to zero |
| Cut-over | Delivery Tracking, via `/api/tracking/*` | Route back to the monolith's origin group |

> **Boundary check:** the Strangler Fig needs an **interception point**: a URL, an event, a queue. Logic buried in a nightly stored procedure has no front door, so first create a seam in the code (branch by abstraction). It also moves **requests**, not **data**; that's a separate migration ([Chapter 3](#services-data)).

> 🔗 **Deep dive:** [Design Patterns · Cheat sheet — Strangler fig vs branch by abstraction vs anti-corruption layer](#dp-cheatsheet/h-strangler-fig-vs-branch-by-abstraction-vs-anti-corruption-layer).

**Edge cases and exceptions:**

- **Caching at the edge.** If the route caches, some users keep seeing the old origin's answers. Keep caching off for API routes, or purge on cut-over.

#### Choosing the facade

| Facade | How it routes | Best for | Watch out |
|---|---|---|---|
| **Azure Front Door** | Global edge, routes by path/host to different origins | Public web/mobile traffic, global users, WAF at the edge | Routing rules only; no request transformation logic |
| **Azure API Management** | Routes APIs by path, version or header; policies | When you also need auth, rate limits, versioning (see [Chapter 7](#services-gateways)) | Cost of higher tiers; don't let policies become business logic |
| **YARP** (Yet Another Reverse Proxy, a .NET library) | A .NET app that proxies requests; fully programmable | Fine-grained routing, header-based or percentage splits, inside your own code | It's another app you run and scale |
| **Application Gateway** | Regional layer-7 load balancer with WAF | Regional, VNet-internal routing | Regional, not global |

SwiftBite already used Front Door for the website, so a new **route** was the simplest facade:

```bicep
// Bicep (shape only — check API versions against current docs)
resource trackingRoute 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  name: 'tracking-route'
  parent: afdEndpoint
  properties: {
    originGroup: { id: trackingOriginGroup.id }   // points at the Container App
    patternsToMatch: [ '/api/tracking/*' ]
    supportedProtocols: [ 'Https' ]
    forwardingProtocol: 'HttpsOnly'
    httpsRedirect: 'Enabled'
  }
}
// The existing default route ('/*') keeps pointing at the monolith's App Service.
```

For finer control (for example sending **5%** of tracking traffic to the new service first), a small **YARP** gateway works well:

```csharp
// Program.cs of a YARP gateway (shape only)
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddReverseProxy()
    .LoadFromConfig(builder.Configuration.GetSection("ReverseProxy"));
var app = builder.Build();
app.MapReverseProxy();
app.Run();
```

```json
{
  "ReverseProxy": {
    "Routes": {
      "tracking": { "ClusterId": "tracking", "Match": { "Path": "/api/tracking/{**rest}" } },
      "legacy":   { "ClusterId": "monolith", "Match": { "Path": "{**catch-all}" } }
    },
    "Clusters": {
      "tracking": { "Destinations": { "new": { "Address": "https://tracking.internal.swiftbite.app/" } } },
      "monolith": { "Destinations": { "old": { "Address": "https://swiftbite-web.azurewebsites.net/" } } }
    }
  }
}
```

#### Extracting Notifications, step by step

1. **Publish events from the monolith.** Wherever the monolith used to call `_sms.Send(...)`, it now also publishes an `OrderPlaced` event to a Service Bus topic. Both paths run for now.
2. **Build the Notifications service** on Container Apps. It subscribes to the topic and sends messages via Azure Communication Services. Configure it in **shadow mode**: it logs "I would have sent X" but doesn't send.
3. **Compare.** For a week, compare "what the monolith sent" with "what the new service would have sent". Fix the differences (there were three: time zones, Hindi templates, and a missing "order cancelled" case).
4. **Flip.** Turn on real sending in the new service, and turn off sending in the monolith with a **feature flag** (more in [Chapter 9](#services-deployments)). Rollback is one toggle.
5. **Delete.** Two weeks later, delete the notification code from the monolith. This step is the one teams forget. **A strangler fig isn't finished until the old branch is cut.**

```csharp
// In the monolith, during the transition (shape only)
public async Task OnOrderPlacedAsync(Order order, CancellationToken ct)
{
    await _publisher.PublishAsync(new OrderPlaced(order.Id, order.CustomerId, order.RestaurantId), ct);

    if (!await _features.IsEnabledAsync("Notifications.UseNewService"))
    {
        await _legacySms.SendOrderConfirmationAsync(order, ct);   // old path, deleted after cut-over
    }
}
```

**Edge cases and exceptions:**

- **Publish before commit.** If the order's transaction rolls back after the event went out, Notifications confirms an order that doesn't exist. Use an outbox ([Chapter 5 · The transactional outbox](#services-resilience/h-the-transactional-outbox-the-dual-write-trap)).
- **Both paths send during the flip.** Instances see the flag change at slightly different moments. Key each notification on order ID plus template and drop duplicates.

#### The anti-corruption layer during extraction

The new Delivery Tracking service doesn't want the monolith's 87-property `Order`. It wants a clean `DeliveryJob`. So it puts an **anti-corruption layer (ACL)** at its edge that translates:

```csharp
// Delivery Tracking service: translate the monolith's event into our own model (shape only)
internal static class LegacyOrderTranslator
{
    public static DeliveryJob ToDeliveryJob(LegacyOrderPlacedV1 e) => new(
        JobId: DeliveryJobId.From(e.OrderId),
        Pickup: new Location(e.Restaurant.Lat, e.Restaurant.Lng, e.Restaurant.AddressLine1),
        // No coordinates, no delivery job: reject the event rather than invent a location at 0,0
        Dropoff: e.DeliveryLat is { } lat && e.DeliveryLng is { } lng
            ? new Location(lat, lng, e.DeliveryAddress ?? "")
            : throw new InvalidLegacyEventException(e.OrderId, "missing drop-off coordinates"),
        ReadyBy: e.EstimatedPrepMinutes is int m ? e.PlacedAtUtc.AddMinutes(m) : e.PlacedAtUtc.AddMinutes(20));
}
```

The messy names and nullable fields from the old world stop at the border. Inside, the Delivery model stays clean.

**Edge cases and exceptions:**

- **Missing data.** The translator rejects an event without drop-off coordinates rather than inventing 0,0, a spot in the Atlantic. The message is dead-lettered and support fixes the address. Defaults belong only where the business agreed one, like the 20-minute prep time.
- **The ACL that grows a brain.** It translates; it doesn't decide. Business rules appearing in `LegacyOrderTranslator` belong in the Delivery model.

#### Dual-running and cut-over

| Stage | Traffic | Old code | New code | Exit criteria |
|---|---|---|---|---|
| **Shadow** | 100% old | Serves users | Receives copies, results compared | Differences understood and fixed |
| **Canary** | 5% new, 95% old | Serves most | Serves a slice | Error rate and latency equal or better for 3 days |
| **Ramp** | 25% → 50% → 100% | Shrinks | Grows | Same, at each step |
| **Cut-over** | 100% new | Idle but deployable | Serves all | Two weeks stable |
| **Delete** | 100% new | Removed | Owns it | Code, tables and config gone |

The same stages as a lifecycle, including the way back that every stage before Delete keeps open:

```mermaid
stateDiagram-v2
  state "Cut-over" as CutOver
  state "Rolled back · all traffic on the monolith" as RolledBack
  [*] --> Shadow
  Shadow --> Canary: differences understood and fixed
  Canary --> Ramp: errors and latency equal or better for 3 days
  Ramp --> CutOver: same checks pass at each step
  CutOver --> Delete: two weeks stable
  Delete --> [*]
  Canary --> RolledBack: regression
  Ramp --> RolledBack: regression
  CutOver --> RolledBack: regression
  RolledBack --> Shadow: fix, then compare again
```

> **Boundary check:** shadow mode is easy for reads and fakeable jobs like notifications. You can't shadow charging a card or booking a rider without doing it twice, so compare the decision ("what would you have charged?") and stub the side effect.

> **Production war story:** SwiftBite's first tracking cut-over went to 100% on day one because "it worked in staging". At 19:30 that Friday, rider pings hit 3,000 per second, the new service's database connection pool ran dry, and riders vanished from customers' maps for 12 minutes. The rollback was easy (Front Door route back to the monolith), but the lesson stuck: **ramp gradually, and ramp during busy hours, not quiet ones**, because quiet hours prove nothing.

### Step 5: count the hidden costs before going further

After the first two extractions, Lakshmi asked a fair question: "Should we extract everything?" You put this table on screen. The numbers are **illustrative** for a company of SwiftBite's size, but the categories are real.

| Hidden cost | What it means | SwiftBite reality after 2 services |
|---|---|---|
| **Operational** | Every service needs pipelines, hosting, scaling rules, dashboards, alerts, on-call | Platform work took about 1.5 engineers full time |
| **Network latency** | Every hop adds milliseconds; chains multiply them | A tracking call went from \~2 ms in-process to \~25 ms over the network |
| **Partial failure** | A dependency can be slow, down, or return garbage | Needed timeouts, retries, circuit breakers ([Chapter 5](#services-resilience)) |
| **Data consistency** | No more cross-module transactions | Needed events and eventual consistency ([Chapter 3](#services-data)) |
| **Testing** | Integration tests need several services running; contracts drift | Added contract tests and a shared test environment |
| **Observability** | Logs scatter across services | Needed correlation IDs and tracing ([Chapter 4](#services-observability)) |
| **Cloud cost** | Each service has minimum compute, plus a broker, plus logs | Monthly bill for those two services alone was several times the monolith's share of the same work |
| **Cognitive load** | Engineers must understand distributed systems, not just C# | Two weeks of training for every new hire |
| **Versioning** | APIs and event schemas must stay compatible | Introduced schema versioning rules ([Chapter 6](#services-messaging)) |

> **Aha!** Microservices are like owning several cars instead of one minivan. Great when the family really needs to be in five places at once. Expensive and tiring if everyone's going to the same school.

**The arithmetic (illustrative):** if checkout calls Catalog, Promotions and Payments in turn, and each of the four pieces is 99.9% available, the chain is about 99.6% available (0.999 multiplied four times). That sounds close until you convert it: roughly 35 hours a year of failed checkouts instead of about 9. [Chapter 6 · The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain) shows how messaging breaks the multiplication.

> **Boundary check:** most of these costs are **per service**, not per line of code. That's why a handful of right-sized services is affordable and fifty tiny ones aren't.

### Step 6: know when NOT to use microservices

Run this checklist before extracting any service. If you answer "no" to three or more, **stay modular, stay monolithic**.

- [ ] Do **different teams** need to deploy this part **independently**, on a different cadence?
- [ ] Does this part have a **very different scaling or availability need** from the rest?
- [ ] Is the **domain boundary stable**? (If you're still discovering the business, boundaries will move, and moving them across a network is painful.)
- [ ] Do you have **automated CI/CD**, **infrastructure as code**, and **centralised logging and tracing** already?
- [ ] Can the team handle **eventual consistency** for this data?
- [ ] Is there a **different technology need** (a different language, runtime or data store)?
- [ ] Is the expected benefit bigger than the cost table above?

Situations where microservices are usually a mistake:
- A **new startup** still searching for product-market fit. (Chapter 1's monolith was the right call.)
- A team of **fewer than \~10–15 engineers**.
- **No DevOps maturity**: manual deployments, no monitoring.
- A domain that is **mostly CRUD** with tightly linked data.
- Using microservices to "fix" **bad code**. Bad code in one place becomes bad code in twenty places, plus a network.

**Running it on Promotions after phase 1:** a different cadence, yes; but no different scaling need, an unstable boundary (is loyalty in or out?), discounts that must be right at payment time, and no new technology. Five "no" answers: Promotions stays a module, and the fallback already fixed the outage.

> **Boundary check:** the checklist answers "not yet", never "never". Re-run it when a fact changes, such as a second team joining Promotions. And regulatory isolation (card data, strict audit) can justify a separate deployable at any team size.

### The distributed monolith: the worst of both worlds

Here's the trap SwiftBite almost fell into in year 2. The team extracted six services, but:
- They all **shared one database** and read each other's tables.
- Ordering called Catalog, which called Promotions, which called Accounts, **synchronously**, on every request.
- Releasing a change to Ordering required releasing Catalog and Promotions **at the same time** because a shared DTO library changed.
- One slow service made everything slow.

That's a **distributed monolith**: you pay all the costs of distribution and get none of the independence.

**The everyday analogy:** a band whose members moved to four cities but still play every gig together over a video call. Four rehearsal rooms, all the lag, and nobody can play a solo gig.

Side by side, the trap and the shape the fixes below point to:

```mermaid
flowchart TB
  subgraph DM["Distributed monolith · the year 2 trap"]
    direction TB
    o1["Ordering"] -->|"sync call"| c1["Catalog"]
    c1 -->|"sync call"| p1["Promotions"]
    p1 -->|"sync call"| a1["Accounts"]
    db1[("One shared database")]
    lib["Shared DTO library"]
    o1 --> db1
    c1 --> db1
    p1 --> db1
    a1 --> db1
    lib -.->|"forces lockstep releases"| o1
    lib -.-> c1
    lib -.-> p1
  end
  subgraph IS["Independent services · after the fixes"]
    direction TB
    c2["Catalog"] -->|"publishes menu changes"| bus["Service Bus"]
    bus -->|"Ordering keeps a menu snapshot"| o2["Ordering"]
    c2 --> cdb[("Catalog's own store")]
    o2 --> odb[("Ordering's own store")]
  end
```

| Symptom | What it tells you | Fix |
|---|---|---|
| "We must deploy services A, B and C together" | Shared contracts or shared database | Version contracts; give each service its own data ([Chapter 3](#services-data)) |
| A shared `SwiftBite.Common` library with domain models | Hidden coupling | Shrink to tiny value types; copy, don't share, domain models |
| Long synchronous call chains | Temporal coupling | Events and async messaging ([Chapter 6](#services-messaging)) |
| One service down means all down | No isolation | Timeouts, circuit breakers, fallbacks ([Chapter 5](#services-resilience)) |
| Every feature touches four services | Boundaries are wrong | Re-draw boundaries; maybe merge services back |

> **Watch out!** **Merging services back together is a valid move.** If two services always change together, deploy together and call each other constantly, they're one bounded context pretending to be two. Merge them. It's not a failure; it's learning.

> **Mini-challenge:** suppose Delivery had been split into Delivery and Dispatch. Last quarter, 18 of 20 Delivery changes also needed a Dispatch change, they call each other dozens of times per order, and the Delivery team owns both. Split further, keep, or merge?

<details><summary>Answer</summary>

Merge. They change, deploy and talk together under one owner: one bounded context pretending to be two. Merging removes a network hop per call and a pipeline, and costs no team independence, because there was only ever one team.

</details>

### Sizing services: as small as needed, not as small as possible

"Micro" in microservices causes endless harm. There is **no line-of-code target**. A good service is:
- **Owned by one team** (a team can own several services, but a service should have one owner).
- **Aligned to one bounded context** or a meaningful part of one.
- **Independently deployable** without coordinating with others.
- **Able to do its job when its neighbours are down**, at least in degraded form.
- Small enough that a new engineer understands it in **a few days**.

| Too big | Just right | Too small ("nano-services") |
|---|---|---|
| Several teams edit it; it spans contexts | One team, one context, deploys alone | A service per database table or per verb |
| Back to monolith problems | Independence with manageable overhead | Chatty calls, distributed transactions everywhere, huge ops cost |

**The everyday analogy:** a kitchen has sections (grill, pastry, cold starters), not one chef per ingredient. A "tomato section" would spend all evening passing tomatoes around. Nano-services are tomato sections.

> **Boundary check:** "one team" and "understood in a few days" are heuristics. The dispatch algorithm can be large and still be one service, because splitting an algorithm across a network helps nobody.

SwiftBite's final shape (by [Chapter 11](#services-scale)) is **8 services for about 120 engineers**, plus a handful of functions for background jobs. Not 80. Not 300.

### Pros, cons and trade-offs of this chapter's approach

| Approach | Pros | Cons | Choose when |
|---|---|---|---|
| **Stay monolith** | Simplest, cheapest, fastest to change early | Coupling grows with team size | Small team, early product |
| **Modular monolith** | Clear boundaries, one deploy, no network costs, easy refactoring | Still one release train and one scaling unit | Most teams of 10–60 engineers |
| **Strangler Fig extraction** | Low risk, incremental, always shippable, reversible | Two systems to run for a while; facade adds a hop | You have proven seams and a real reason to extract |
| **Big-bang rewrite** | Clean slate (in theory) | Usually late, over budget, and loses hidden business rules | Almost never |
| **Full microservices** | Team independence, targeted scaling, fault isolation | Highest operational and cognitive cost | Many teams, mature DevOps, clear stable domains |

## Production war stories

> **Production war story: the shared DTO that froze six teams.** In the transition, SwiftBite created `SwiftBite.Contracts.Common`, a NuGet package with shared DTOs used by every service. When the Ordering team added a required field to `OrderDto`, five other services broke on their next build. For two weeks, all six teams had to deploy in lockstep. **Lesson:** each service owns its own contracts; consumers keep their own copies of the shape they need; changes are additive and versioned.

> **Production war story: the rewrite that never shipped (illustrative).** Before SwiftBite, Maya worked at a company that tried to rewrite its whole monolith "properly" as microservices. Eighteen months in, the new system had 70% of the old features, the old system had gained 30% more, and the project was cancelled. **Lesson:** the Strangler Fig works because the business never waits for you. Each step delivers value on its own.

> **Production war story: the forgotten delete.** A year after Notifications was extracted, an engineer found the old SMS code still in the monolith, still running on one rare code path (password reset). Customers got **two** SMS for every reset. **Lesson:** "delete the old path" is a real task with a ticket, an owner and a date.

## Interview corner

1. **What's a bounded context and how does it relate to a microservice?** A boundary where one domain model and language apply. It's the best starting candidate for a service boundary; a service should rarely span two contexts. More in [Interview bank · Junior and mid-level](#services-interview-junior).
2. **Why would you choose a modular monolith over microservices?** You get clear boundaries and ownership without network, data-consistency and operational costs; and you keep the option to extract later because the seams already exist.
3. **Explain the Strangler Fig pattern.** Put a routing facade in front of the legacy system, build new functionality beside it, move traffic route by route (or event by event), and delete the legacy part once nothing uses it. See [Interview bank · Senior](#services-interview-senior).
4. **What is a distributed monolith and how do you spot one?** Services that must be deployed together, share a database or call each other in long synchronous chains. You pay distribution costs without independence.
5. **How does Conway's Law affect architecture decisions?** Systems mirror communication structures. Design team boundaries and service boundaries together, as covered in [Interview bank · Principal and architect](#services-interview-principal).

## Check your understanding

1. Is every bounded context a microservice?

<details><summary>Answer</summary>

No. A context is a language boundary and the best first guess for a service. Several can share one deployable as modules. The firm rule runs the other way: a service should almost never span two contexts.

</details>

2. Checkout catches every Promotions exception, including cancellation, and Ananya closes the app mid-checkout. What happens?

<details><summary>Answer</summary>

The cancellation is swallowed as a Promotions failure, and the handler prices and saves an order nobody is waiting for. Filter with `when (!ct.IsCancellationRequested)`.

</details>

3. You want 5% of tracking traffic on the new service. Front Door route or YARP?

<details><summary>Answer</summary>

YARP. A Front Door route moves a whole path pattern; percentage splits in your own code are YARP's job, with Front Door sending `/api/tracking/*` to the YARP gateway.

</details>

4. Nine engineers, one product, a domain still being discovered. They ask for microservices. Your advice?

<details><summary>Answer</summary>

A modular monolith with enforced boundaries. They fail most of the "when not to" checklist, and clean modules keep extraction open for later.

</details>

5. Three services must always deploy together when a shared DTO package changes. Name it and give the first fix.

<details><summary>Answer</summary>

A distributed monolith. Each service owns its contracts, changes become additive and versioned, and consumers keep their own copy of the shape they need.

</details>

## Key takeaways

- The choice is a **spectrum**: monolith → modular monolith → services. Move right only when the pain justifies the cost.
- Use **DDD** (ubiquitous language, subdomains, bounded contexts, aggregates, context maps) and **event storming** to find the seams in the **business**, not in the code.
- **Conway's Law** is real: design teams and services together.
- Build a **modular monolith** first, and **enforce** its boundaries with architecture tests and per-schema database permissions.
- Extract with the **Strangler Fig**: a facade (Front Door, APIM or YARP), shadow → canary → ramp → cut-over → **delete**.
- Pick the first service for **low risk and high learning**, not for heroics.
- Count the **hidden costs**, use the **"when not to" checklist**, and watch for the **distributed monolith**.
- Services should be **as small as needed, not as small as possible**.

## Sources

- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* (2003).
- Vaughn Vernon, *Implementing Domain-Driven Design* (2013) and *Domain-Driven Design Distilled* (2016).
- Sam Newman, *Building Microservices* (2nd edition, 2021) and *Monolith to Microservices* (2019).
- Martin Fowler, "StranglerFigApplication" and "MonolithFirst", martinfowler.com.
- Martin Fowler and James Lewis, "Microservices", martinfowler.com (2014).
- Alberto Brandolini, *Introducing EventStorming*.
- Matthew Skelton and Manuel Pais, *Team Topologies* (2019).
- Melvin E. Conway, "How Do Committees Invent?" (1968).
- Chris Richardson, microservices.io: "Pattern: Decompose by subdomain", "Pattern: Strangler application".
- Microsoft Learn, Azure Architecture Center: "Strangler Fig pattern", "Anti-corruption Layer pattern", "Using domain analysis to model microservices", "Identify microservice boundaries", "Microservices architecture style".
- Microsoft Learn: "Routing architecture overview" for Azure Front Door; "YARP documentation" (Yet Another Reverse Proxy).
- NetArchTest (GitHub: BenMorris/NetArchTest).
