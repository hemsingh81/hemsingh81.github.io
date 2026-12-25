---
title: The NexusCommerce story and cross-link map
track: Design Patterns
date: 2026-12-02
summary: The starting idea, the people, the list of crises and the growth of the system. It is a design patterns course told as a story, with a map of every link into the Services, Messaging, System Design and Agentic SDLC tutorials.
---

One rule: who buys more, pays less. You can explain it to a child in ten seconds. At NexusCommerce, it has taken three weeks, and it still isn't live. Meet the company and its people here. Afterwards you can say which trouble brought each pattern of this track, and which chapter you need first.

## Learning objectives

After reading this page, you'll be able to:

- Describe NexusCommerce and how its system grows
- Explain the three rules on the whiteboard
- Follow the five steps used in each chapter
- Choose a reading path that fits your need
- Find deep dives without reading the same topic twice

## In short

This track teaches **architectural design patterns** (proven ways to shape a system):

- classic application and domain patterns;
- cloud-native (built for the cloud) Azure patterns;
- distributed-systems patterns (for systems spread over many machines).

It teaches them through one story. You are the principal architect (most senior designer) of **NexusCommerce**. It is a B2B (business-to-business) wholesale platform. You start with one ASP.NET Core app and one SQL database. You grow it into a platform in many regions, built from deployment stamps (full copies of the app).

> **Related tracks:** [Azure Services Field Guide: The HorizonCloud story and Azure service map](#azs-story).

Every pattern gets the same five steps. Every pattern also gets a **boundary**. A boundary says when to use it, when not to, and exactly where it breaks.

Some topics are already taught in depth on this site. Examples are the outbox, idempotency, retries, caching and sharding. This page does not teach them again. It shows where each one is, so you can read it and come back.

## Words you need

| Word | Simple meaning |
|---|---|
| Pattern | A proven way to solve a problem that keeps coming back |
| Boundary | When a pattern helps, where it applies, and where it stops working |
| B2B | Business-to-business: one company sells to another company |
| SKU | The code for one exact product |
| Stored procedure | Program code that lives and runs inside the database |
| EF Core | The .NET library that turns C# objects into database rows |
| ERP | The big business system for invoices and accounts |
| SDK | A code library from a vendor, used to call their service |
| Monolith | One app that is built and released as a single unit |
| Microservice | A small service that is built and released on its own |
| Seam | A place where you can change one part without touching the rest |
| Big-bang rewrite | Replacing the whole system in one go |
| Tenant | One customer company that uses the platform |
| Deployment stamp | A complete copy of the app that serves a group of tenants |

## Month 2: the rule that took three weeks

Count while you read: in how many places does one small pricing rule live?

> [!IMPORTANT]
> Remember the three whiteboard rules: no big-bang rewrites, no pattern without a crisis, and a written boundary for every pattern.

It is month 2, a Thursday, 4:10 p.m. Divya is drawing the same table on the whiteboard. This is the third week in a row.

| Units of one SKU ordered in a quarter | Price the buyer pays |
|---|---|
| Fewer than 500 | Their contract price |
| 500 to 1,999 | Contract price, volume tier 2 |
| 2,000 or more | Contract price, volume tier 3, and no promotions stack on top |

"It's one rule," she says, and taps the last row with her marker. "A shop buys more, so it pays less. Every wholesaler in the world does this. Why is it still not live?"

Amit is the lead .NET engineer. He keeps looking at his laptop. "Because it isn't one rule. It's one rule in four places."

He turns the screen round. The rule is spread like this:

- A stored procedure calculates the order price.
- Part of the discount logic is inside the getters (code that reads a value) of an EF Core entity. Someone needed it quickly in month 1.
- The cart preview has its own copy in JavaScript.
- A nightly SQL job calculates every price again for invoicing. This is because LedgerPro, the 15-year-old ERP, wants prices in its own format.

This is where Divya's "one rule" has to live today:

```mermaid
flowchart LR
  rule["Volume-tier rule<br/>Divya's table"]
  sp["Stored procedure<br/>order pricing"]
  ef["EF Core entity<br/>property getters"]
  js["Cart preview<br/>JavaScript copy"]
  job["Nightly invoicing job<br/>prices for LedgerPro"]
  rule --> sp
  rule --> ef
  rule --> js
  rule --> job
```

"And to test it," Amit says, "I need a database. It needs contract prices, promotions, three months of order history and a buyer. You can't unit-test (test one small piece alone) a discount here. You can only test the whole system together."

Vivek looks after the connection to LedgerPro. He adds the bad news. "If the tier changes the line price, the nightly job has to match it to the cent. If not, LedgerPro rejects the invoice with status 7Z. Nobody knows what 7Z means."

On Monday of that week, a small upgrade of the PayRail payments SDK had changed 40 files. This happened because the code used PayRail's types everywhere, from controllers to reports.

Vikram is co-founder and CTO. He has been standing at the door and has heard all of it. "Let me guess. Someone is about to say the word 'rewrite'."

"I was going to," Amit admits.

"I have lived through two rewrites," Vikram says. "The first took eighteen months and released nothing. The second was released. It had all the old bugs and a few hundred new ones. We are not doing a third."

You have been the principal architect for three weeks. You have the stored procedure open on your laptop. You agree with both of them. This old code is a trap, and a rewrite is a bigger one. You take a marker and write three lines under Divya's table.

> 1. **No big-bang rewrites.** We change the system one seam at a time, and we release every week.
> 2. **No pattern without a crisis.** Every pattern we add names the incident or the number it fixes.
> 3. **Every pattern has a written boundary.** Before we add it, we write down where it stops.

"We move the pricing rules out one at a time," you say. "We put them in code that knows nothing about a database. Divya's tier rule goes first. The next rule goes in the same place. Then it takes days, not weeks."

Divya looks doubtful. "And what is that place called?"

"It has a few names," you say. "Ports and adapters. Hexagonal. Clean. They are similar, and each one stops helping at some point. Knowing patterns is not the hard part of this job. The hard part is knowing where each one ends."

Vikram reads the three lines twice. Then he takes a photo of the whiteboard. "Those are our architecture principles (basic design rules)," he says. "Make sure I follow the first one."

The whole track follows from that whiteboard photo. Over the next four years, NexusCommerce grows. It starts with a few engineers.

It ends with several domain teams (one team per business area) in three regions. Every chapter starts when one of the three lines is tested. It ends with a pattern that solves the problem, plus a written note of where that pattern stops.

**The first crisis, and the fix for it, is [Chapter 1](#dp-layered-hexagonal-clean).**

## The premise

First the business. Its rules are strange, and that's why you can learn so much from them.

### What NexusCommerce is

NexusCommerce is a **B2B wholesale commerce platform**. Shops and chains (the **buyers**) order stock from many **suppliers** through one platform. A hardware-store chain might buy paint from one supplier, wood from another, and screws and nails from a third.

All of this can be in one order, on credit (pay later), at prices that nobody else gets.

You learn this in your first week, with an easy question to Divya.

"What does this tin of white paint cost?"

"For which buyer?" she asks. "How many tins? And on which day?"

You wait for a smile. There isn't one. In wholesale, a price has no single answer, and that makes it very good for teaching architecture. Business-to-business selling is full of rules:

- **Catalogue and pricing.** Every buyer can have a **contract price** (an agreed price) for a product. There are also **volume tiers** (buy more, pay less) and **promotions**. Rules say which ones can be combined.
- **Orders.** Carts, checkout, order history and changes to orders. An order often has hundreds of lines.
- **Credit limits and payments.** Most buyers pay later. So every order **holds credit** (reserves part of the limit) until it is invoiced and paid. For example, a shop with a limit of 10,000 and an open order of 7,000 can order for 3,000 more. Card and bank payments go through **PayRail**.
- **Inventory.** Stock is kept in supplier warehouses. An order **reserves** stock before it is confirmed.
- **Fulfilment and shipping.** Fulfilment means packing and sending the order. **ShipWise**, a delivery partner, books the shipments.
- **Invoicing.** Invoices go into **LedgerPro**, the 15-year-old ERP. **TaxCalc** calculates the tax.
- **Supplier onboarding** (joining the platform). Suppliers upload catalogues, price lists and documents, and are then checked.

These are the business areas (domains) and the ideas inside each one:

```mermaid
mindmap
  root((NexusCommerce))
    Catalogue and pricing
      Contract prices
      Volume tiers
      Promotions
    Orders
      Cart and checkout
    Credit and payments
      Credit limits
      PayRail captures
    Inventory
      Reservations
      Supplier stock feeds
    Fulfilment
      ShipWise shipments
    Invoicing
      LedgerPro ERP
      TaxCalc
    Supplier onboarding
      Catalogue uploads
```

Each domain is hard in its own way, so each one needs a different family of patterns. For example, a wrong price makes one buyer angry. Money that was taken twice brings Seema and an auditor to your desk.

| Domain | Why it's hard | Patterns it forces |
|---|---|---|
| Catalogue and pricing | Rules change every week. The same price must be the same everywhere. | Hexagonal core, domain model, CQRS read models, static content hosting |
| Orders | Checkout uses other domains. Teams want to release on their own. | Aggregates, saga, outbox, modular monolith |
| Credit and payments | Money must never be lost or held twice. Auditors (official checkers) ask questions. | Saga with compensation, event sourcing for the credit ledger |
| Inventory | Two orders can try to reserve the same stock. Data grows with each supplier and buyer. | Sharding, index table, idempotent consumers |
| Fulfilment | ShipWise is sometimes slow, and sometimes down | Circuit breaker, bulkhead, timeout, retry with jitter |
| Invoicing | LedgerPro cannot change, cannot be rewritten and cannot be ignored | Strangler fig, anti-corruption layer, ambassador |
| Supplier onboarding | 200 MB catalogue files, uploads we cannot trust, jobs that run a long time | Claim check, valet key, async request-reply, quarantine |

### Why patterns need boundaries

The architect Christopher Alexander described a pattern like this. It is a problem that keeps coming back in a certain environment (setting), together with the main idea of a solution. Software people borrowed the idea. They mostly kept the solution and forgot the **environment**. Then teams end up with:

- CQRS on an admin screen;
- event sourcing for a product catalogue;
- twelve microservices for six developers.

Take the admin screen, for example. It has one form and one Save button. With CQRS it gets two models, and somebody must keep them the same. Nobody had asked for that.

> **Aha!** A pattern without a boundary is only a fashion. The boundary turns "a good idea" into "a good idea **here**".

This track uses three kinds of boundary for every pattern:

| Boundary | The question it answers | Example (saga) |
|---|---|---|
| **Trigger** | What problem, that you can measure, is a good reason to use it? | One business transaction uses several services, and each service has its own database |
| **Scope** | Which parts of the system use it, and which do not? | Checkout across Orders, Credit, Payments and Inventory, but never inside one service |
| **Breaking point** | Where does it stop working, and what does it cost? | Other work can see half-finished steps. Undo steps can fail. If services only react to events (choreography) across too many handlers, nobody can follow the flow. |

If you can say all three, each in one sentence, you understand the pattern. If you cannot, you will add complexity and pay for it later.

### Architecture stage by stage

NexusCommerce's architecture grows in four stages. Each stage adds a pattern only when a crisis needs it:

| Stage | When | Shape of the system | Patterns introduced | Chapters |
|---|---|---|---|---|
| **1 · One process** | Month 0–2 | One ASP.NET Core app on App Service, one Azure SQL database, pricing in stored procedures | None on purpose. The app has layers only by accident. | — |
| **2 · Clean modular monolith** | Month 2 to year 1 | Still one deployable (released unit). Inside it: a hexagonal core, one module per bounded context and architecture tests. | Layered vs hexagonal vs clean, ports and adapters, modular monolith, bounded contexts, aggregates, value objects, domain events | [1](#dp-layered-hexagonal-clean), [2](#dp-modular-monolith-ddd) |
| **3a · First extracted services** | Year 1–2 | Orders, Credit and Inventory leave the monolith; messaging on Service Bus; read models in Cosmos DB | Saga (choreography and orchestration), compensating transactions, CQRS, event sourcing (narrowly), materialized views, sharding, index table, static content hosting | [3](#dp-saga), [4](#dp-cqrs-event-sourcing), [5](#dp-sharding-index-static) |
| **3b · Services at the edge and in the runtime** | Year 2–3 | LedgerPro is slowly replaced behind an anti-corruption layer. A gateway and BFFs sit at the edge (front of the system). Dapr sidecars and resilience pipelines (failure handling steps) are added. | Strangler fig, branch by abstraction, anti-corruption layer, gateway routing, aggregation and offloading, BFF, sidecar, ambassador, compute resource consolidation, circuit breaker, bulkhead, timeout, retry with jitter, claim check, async request-reply, valet key, gatekeeper, federated identity, health endpoints, external configuration, throttling, quarantine | [6](#dp-strangler-acl) to [10](#dp-claim-check-async), [12](#dp-ops-security) |
| **4 · Multi-region stamps** | Year 4 | Azure Front Door routes tenants to deployment stamps in the home region, the EU and APAC | Geode, deployment stamps, multi-region active-active, the selection matrix | [11](#dp-geode-stamps), [13](#dp-selection-matrix) |

> **Watch out!** Look at what is missing from that table: "Year 1: microservices." NexusCommerce moves a service out only when a real, measured problem needs it. It also first proves the boundary inside the monolith.

## Meet the cast

These people build NexusCommerce, and they have the same role on every page of this track. Read the last column first. It tells you what each of them will defend in a meeting.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Vikram** | Co-founder and CTO | The "no big-bang rewrite" agreement in month 2. The architecture review board in year 4. | Releasing every week without putting the company at risk. He hates big-bang rewrites, and says so. |
| **Divya** | Head of product. The expert on wholesale pricing, credit and contracts. | Every chapter where a word has an exact meaning | The **ubiquitous language** (one shared set of words). When she says "contract price" or "credit hold", the code should use the same words. |
| **Amit** | Lead .NET engineer. Later leads the Orders domain team. | The hexagonal core (Ch 1), the checkout saga (Ch 3) | Fast tests, clear boundaries, and an Orders domain that his team can release on its own |
| **Rahul** | Data engineer | The 9 a.m. analytics lock (Ch 4), the new partition-key design (Ch 5) | Read models, partition keys, and reports that never touch checkout tables |
| **Kiran** | SRE (keeps systems running) and platform lead | Sidecars and consolidation (Ch 8), the retry storm (Ch 9), the stamps (Ch 11) | Container Apps, Dapr, deployment stamps, and fewer alert calls at 3 a.m. |
| **Vivek** | Integration engineer who looks after the LedgerPro connection | The stopped rewrite and the anti-corruption layer (Ch 6), the proxy for an old protocol (Ch 8) | Keeping LedgerPro's status "7Z" and three-letter customer codes out of everyone else's code |
| **Rohan** | Junior .NET developer. Joins in month 8. | Chapter 2 onwards. He often asks the question others were too proud to ask. | Learning patterns, sometimes the hard way. The team should give him good boundaries, not blame. |
| **Seema** | CFO (head of finance) | The record of credit-limit changes (Ch 4), cost of idle containers (Ch 8), stamps (Ch 11) | What it costs, who changed what, and whether an auditor can prove it |
| **You** | NexusCommerce's principal architect | Every chapter | Decisions that are right for now and can still be changed later |

NexusCommerce exists to serve these people:

| Who | Role in the story |
|---|---|
| **Mary** | Buying manager at a national hardware-store chain, NexusCommerce's biggest buyer. Her orders appear in incidents. A checkout half-fails (Ch 3). A promotion slows every other buyer (Ch 11). |
| **Geeta** | Runs a small paint supplier that sells on the platform. When she asks to see "all my orders", the database has to visit every partition (Ch 5). |

These are the outside systems. All of them are invented.

| System | What it is | Why it matters |
|---|---|---|
| **LedgerPro** | The legacy (old) ERP: SOAP and XML, unclear status codes, three-letter customer codes | It cannot be rewritten (someone tried for nine months) and cannot be ignored |
| **PayRail** | The payments provider | Its SDK upgrade broke 40 files in month 2. Its captures (taking the money) are the step a saga cannot take back. |
| **ShipWise** | The API for delivery and outside warehouses | One evening in year 3 it slows to 30 seconds. It teaches everyone about thread pools. |
| **TaxCalc** | The tax API | Every invoice needs it, and nobody here controls it |

## The crisis map

Every chapter starts with a crisis. Read the third column first, like a diary of bad days, in story order. The patterns in the last column came later, and only because of those days:

| Ch | Stage | The crisis | Patterns it forces |
|---|---|---|---|
| [1](#dp-layered-hexagonal-clean) | Month 2 | Pricing rules are inside stored procedures and EF entities. A PayRail SDK upgrade breaks 40 files. To unit-test a discount you need a database. Divya's volume-tier rule takes three weeks. | Layered, hexagonal (ports and adapters), clean and onion architecture |
| [2](#dp-modular-monolith-ddd) | Month 8 | 14 developers share one codebase. Orders code reads Inventory tables directly. "Customer" means four different things. A pricing change breaks invoicing. Rohan's change fails in two modules that he never touched. | Modular monolith, bounded contexts, aggregates, value objects, domain events |
| [3](#dp-saga) | Year 1 | Checkout uses Orders, Credit, Payments and Inventory, and fails half-way. Mary's card is charged, her stock is not reserved, and her credit stays held for three days. A choreographed chain of seven event handlers becomes a mess that nobody can follow. | Saga by choreography and by orchestration, compensating transactions |
| [4](#dp-cqrs-event-sourcing) | Year 1–2 | Supplier reports lock the checkout tables at 9 a.m. Seema needs a record of every credit-limit change. Someone suggests "event-source everything", even the catalogue admin screens. | CQRS, materialized views, event sourcing (and where it stops) |
| [5](#dp-sharding-index-static) | Year 2 | Cosmos DB is partitioned (split) by buyer. So "all orders for supplier Geeta" must search every partition, and the request-unit bill jumps. The app servers also serve product images and price-list PDFs. | Sharding, index table, static content hosting |
| [6](#dp-strangler-acl) | Year 2 | Invoicing depends on LedgerPro. The team stopped a rewrite after nine months. LedgerPro's model (status "7Z", three-letter customer codes) spreads into new code. | Strangler fig, branch by abstraction, anti-corruption layer |
| [7](#dp-gateway-bff) | Year 2 | The buyer mobile app makes 11 calls per screen over 4G. Each service checks JWTs (login tokens) differently. TLS certificates expire in two places. The supplier portal needs data in a different shape. | API gateway, BFF, gateway aggregation, gateway offloading |
| [8](#dp-sidecar-ambassador) | Year 2–3 | Nine services in C#, Node and Python handle retries, mTLS and secret loading in different ways. Forty tiny containers do nothing but still cost money. LedgerPro needs a proxy for its old protocol. | Sidecar, ambassador, compute resource consolidation |
| [9](#dp-resilience) | Year 3 | ShipWise slows to 30 seconds. Checkout runs out of free threads and stops. Simple retries make the load three times bigger during the outage. This is a retry storm. | Circuit breaker, bulkhead, timeout, retry with jitter |
| [10](#dp-claim-check-async) | Year 3 | A 200 MB supplier catalogue CSV file fails through Service Bus. Making a price list takes four minutes, and HTTP requests time out. Uploads go through the API servers. | Claim check, asynchronous request-reply, valet key |
| [11](#dp-geode-stamps) | Year 4 | The business grows into the EU and APAC. A promotion by Mary's chain slows every other buyer. A regional outage takes everyone down. Writes in two active regions clash. | Geode, deployment stamps, multi-region active-active |
| [12](#dp-ops-security) | Year 3 | A large retailer checks security before signing. The public API is open to the internet directly. Buyers' staff want to sign in with their company accounts. The load balancer has no health endpoint. Settings and secrets are spread around. Uploads are not scanned for malware (harmful software). | Gatekeeper, federated identity, health endpoint monitoring, external configuration store, throttling, quarantine |
| [13](#dp-selection-matrix) | Year 4 | The architecture review board. The team chooses and combines patterns on purpose. It also removes the anti-patterns (common bad designs) that crept in: a distributed monolith, event spaghetti, CQRS everywhere. | The selection matrix and the anti-pattern guide |

> **Aha!** Chapter 12 happens in year 3. This is before Chapter 11's year-4 growth. The chapters are grouped by subject, not strictly by date. The security check belongs with the operations patterns, even though it happens a year before the move to three regions.

The same crises, shown over time:

```mermaid
timeline
  title The crisis map at a glance
  Month 2 : Pricing rules trapped in stored procedures
  Month 8 : Fourteen developers and four meanings of Customer
  Year 1 : Checkout fails halfway across four domains
  Year 1 to 2 : Analytics locks checkout at 9 a.m. : Seema asks for a credit-limit audit trail
  Year 2 : Supplier queries fan out across every partition : LedgerPro leaks into new code : Eleven calls per mobile screen
  Year 2 to 3 : Nine services and nine retry policies : Forty idle containers
  Year 3 : ShipWise slows to 30 seconds : A 200 MB CSV meets Service Bus : A security audit before signing
  Year 4 : EU and APAC expansion and a noisy neighbour : The architecture review board
```

This is how those years feel to Mary. The scores are illustrative. 5 is a good day. 1 means she phones her account manager.

```mermaid
journey
  title Mary's view of the crises, illustrative scores
  section Year 1
    Card captured but no stock reserved: 1: Mary
    Credit held for three days: 1: Mary, Seema
  section Year 2
    Mobile app makes eleven calls per screen: 2: Mary
    Invoices wait on LedgerPro: 2: Mary, Vivek
  section Year 3
    Checkout stalls while ShipWise crawls: 1: Mary, Kiran
    Price list times out after four minutes: 2: Mary
  section Year 4
    Her promotion slows other buyers: 3: Mary, Geeta
    Regional outage takes everyone down: 1: Mary, Kiran
```

## How the architecture evolves

The system changes in four stages. Each change answers a real problem.

**Think of it like this:** a small shop adds rooms only when it has no space left.

These are four moments in NexusCommerce's life. Each change answers a crisis. No change is made only because it is popular.

### Stage 1 · One process (month 0–2)

This is one ASP.NET Core app on App Service with one Azure SQL database. Business rules are spread across controllers, EF Core entities and stored procedures. It is fast to build. For the first two months, that is exactly right.

> **Why App Service, and not Kubernetes?** One app and one database need a web server, a certificate and a simple release. App Service has these on the first day. Kubernetes gives you building blocks, and somebody must put them together and upgrade them. It gives more control and packs many services tightly on few machines. **I'd change when** something exists only for Kubernetes, and a team can run it. [Duel in detail](#why-app-service/h-app-service-or-kubernetes-aks)

```mermaid
flowchart TB
  subgraph who1["Who calls it"]
    buyer1["Buyer web app"]
    sup1["Supplier portal"]
  end
  web1["App Service<br/>NexusCommerce.Web<br/>controllers, EF entities, pricing"]
  sql1["Azure SQL Database<br/>tables plus pricing<br/>stored procedures"]
  pay1["PayRail SDK<br/>types used in 40 files"]
  erp1["LedgerPro<br/>nightly export"]
  buyer1 --> web1
  sup1 --> web1
  web1 --> sql1
  web1 --> pay1
  sql1 -.->|"nightly SQL job"| erp1
```

**What breaks it:** you cannot test the rules without a database. A vendor SDK has also spread into all the code ([Chapter 1](#dp-layered-hexagonal-clean)).

### Stage 2 · Clean modular monolith (month 2 to year 1)

It is still one deployable, on purpose. Inside, each module has:

- a hexagonal core that knows nothing about SQL or PayRail;
- a public contract (the only way in for other modules);
- its own database schema.

Architecture tests stop the build if Orders uses Inventory's tables.

```mermaid
flowchart TB
  subgraph host2["One deployable"]
    api2["App Service<br/>API host"]
    subgraph mods2["Modules, public contracts only"]
      cat2["Catalogue and Pricing"]
      ord2["Orders"]
      cred2["Credit and Payments"]
      inv2["Inventory"]
      bill2["Invoicing"]
    end
  end
  sql2["Azure SQL Database<br/>one schema per module"]
  pay2["PayRail adapter"]
  erp2["LedgerPro adapter"]
  api2 --> mods2
  mods2 --> sql2
  cred2 --> pay2
  bill2 --> erp2
```

**What breaks it:** nothing, at first. That is the point. The module boundaries are cheap to fix while everything is in one process. Later, checkout must scale and release on its own. Then the split points are already there ([Chapter 2](#dp-modular-monolith-ddd)).

### Stage 3 · Carefully extracted services (year 1 to 3)

Services leave the monolith one at a time. The team starts with the ones that have a measured reason to leave:

- checkout needs to scale;
- the Orders team needs to release more often;
- LedgerPro needs to be kept apart.

Rohan would take out more. "The walls are there already. Why don't we move the catalogue too?"

"What hurts in the catalogue today?" Amit asks.

Rohan thinks about it. "Nothing."

"Then it stays where it is."

The services talk through Service Bus and keep their own data. A gateway and two BFFs give access to them.

```mermaid
flowchart TB
  fd3["Azure Front Door"]
  apim3["Azure API Management"]
  subgraph bff3["Backends for frontends"]
    mob3["Buyer mobile BFF"]
    sup3["Supplier portal BFF"]
  end
  subgraph svc3["Services on Container Apps"]
    ord3["Orders"]
    cred3["Credit"]
    stock3["Inventory"]
    bill3["Invoicing plus ACL"]
  end
  sb3["Service Bus"]
  saga3["Azure Functions<br/>checkout saga orchestrator"]
  sql3["Azure SQL Database<br/>write models"]
  cos3["Cosmos DB<br/>read models"]
  fd3 --> apim3 --> bff3
  bff3 --> svc3
  svc3 --> sb3
  sb3 --> saga3
  svc3 --> sql3
  sb3 -.->|"projections"| cos3
```

Behind those boxes are the platform parts that every service shares. They arrive in Chapters 8 and 12:

```mermaid
flowchart LR
  svc["Container Apps<br/>services with Dapr sidecars"]
  kv["Key Vault<br/>secrets"]
  cfg["App Configuration<br/>settings and feature flags"]
  ai["Application Insights<br/>traces and metrics"]
  blob["Blob Storage<br/>files, claim checks"]
  redis["Azure Managed Redis<br/>cache"]
  svc -->|"managed identity"| kv
  svc -->|"managed identity"| cfg
  svc -.->|"OpenTelemetry"| ai
  svc --> blob
  svc --> redis
```

For example, Orders can now go live on a Tuesday afternoon, and Invoicing doesn't notice.

**What breaks it:** distance and tenants. The first EU and APAC buyers are far from the single region. Mary's chain is big enough to slow everyone else. One regional outage stops the whole business ([Chapter 11](#dp-geode-stamps)).

### Stage 4 · A multi-region platform of stamps (year 4)

The platform becomes a set of **deployment stamps**. Each stamp is a complete copy of the app and serves its own group of tenants. Azure Front Door sends each tenant to its stamp.

A small control plane (the part that manages the others) knows where each tenant is. It can move a tenant that has grown too big for its stamp.

"Three copies," says Seema. "So we pay three times?"

"We pay more, yes," Kiran says. "But when one stamp fails, only its own buyers notice. Today, everybody does."

```mermaid
flowchart TB
  fd4["Azure Front Door<br/>global routing and WAF"]
  ctl4["Cosmos DB<br/>control plane,<br/>tenant-to-stamp map"]
  subgraph home4["Home stamp"]
    apimh["Azure API Management"]
    cah["Container Apps"]
    dbh["Cosmos DB"]
  end
  subgraph eu4["EU stamp"]
    apime["Azure API Management"]
    cae["Container Apps"]
    dbe["Cosmos DB"]
  end
  subgraph ap4["APAC stamp"]
    apima["Azure API Management"]
    caa["Container Apps"]
    dba["Cosmos DB"]
  end
  fd4 --> apimh --> cah --> dbh
  fd4 --> apime --> cae --> dbe
  fd4 --> apima --> caa --> dba
  ctl4 -.->|"tenant placement"| fd4
```

> **Aha!** Look at what stayed through all four stages. It is the hexagonal pricing core that Amit built in month 2. It moved from a module to a service, and then into three stamps. Its code hardly changed. What changed each time were the **adapters** around it. This is the reward for getting the inside right first.

### The whole journey as a timeline

```mermaid
timeline
  title How NexusCommerce's architecture grows
  Month 0 to 2 : One ASP.NET Core app : Pricing in stored procedures
  Month 2 to 12 : Hexagonal pricing core : Modular monolith with bounded contexts
  Year 1 to 2 : Orchestrated checkout saga : CQRS read models : Cosmos DB partitions and an index table
  Year 2 : Strangler fig around LedgerPro : Gateway and two BFFs
  Year 2 to 3 : Dapr sidecars and consolidation : Resilience pipelines : Claim check and valet key : Gatekeeper and federated identity
  Year 4 : Deployment stamps in three regions : The architecture review board
```

## The 5-step pattern mastery loop

Every chapter teaches a pattern in the same order. Once you know the order, you can find what you need quickly.

> [!TIP]
> Spend extra time on step 3, Pattern boundaries. It tells you when not to use a pattern.

In Chapters 1 to 12, every pattern gets the same five steps. After a few times, you will use them on your own designs. For example, somebody says "let's add a queue", and you hear yourself ask: "Which crisis is it for?"

```mermaid
flowchart LR
  s1["1 · The crisis<br/>pain, with numbers"]
  s2["2 · Core mechanics<br/>analogy, algorithm, diagram"]
  s3["3 · Pattern boundaries<br/>when, when not, where it breaks"]
  s4["4 · Monolith vs distributed<br/>one process vs the network"]
  s5["5 · Azure and .NET<br/>modern code, exact services"]
  s1 --> s2 --> s3 --> s4 --> s5
  s5 -.->|"the next crisis"| s1
```

| Step | Section in each chapter | The question it answers | What you'll get |
|---|---|---|---|
| **1 · The crisis** | The architectural crisis | Why would anyone need this? | A clear incident with times, numbers and talk. You remember the patterns that saved you. |
| **2 · Core mechanics** | The core mechanics | How does it actually work? | Plain English, an everyday comparison, a numbered list of steps and at least one diagram |
| **3 · Pattern boundaries** | Pattern boundaries | When should I use it, when should I not, and where does it break? | The exact signs that you need it, the ways people over-build, and the hard trade-offs in speed, consistency and operations |
| **4 · Monolith vs distributed** | Monolith vs distributed | How does it change across a network? | The same pattern inside one process and across services, side by side |
| **5 · Azure and C#** | Azure and C# implementation | How do I build it on Monday? | The steps in plain English, modern C# for .NET 10, and the exact Azure services and settings |

Step 3 is the most important part of the track. Rohan finds that out when he tells you about his first pattern.

"I've got the saga," he says. "It's a chain of steps, and each step can be cancelled."

"That's step 2," you say. "And when don't you use one?"

He opens his mouth, and closes it again. "When everything is in one database?"

"Now you've got it."

Most pattern lists stop at step 2. In interviews and design reviews, step 3 decides if you do well.

After the patterns, every chapter ends in the same way:

| Section | What it's for |
|---|---|
| **How these patterns combine** | Patterns usually work together. A saga needs an outbox and idempotent consumers. A BFF sits behind a gateway. This section shows these mixes, with a diagram. |
| **Production guardrails** | A checklist that you can paste into a pull request template or a design review |
| **War stories** | Two or three short incidents. Some are invented NexusCommerce ones. Some are well-known public kinds of failure. |
| **Interview corner** | Quick questions, linked to the three interview banks |
| **Key takeaways and sources** | Notes for revision, and the real references behind the chapter |

You will see these boxes in every chapter:

> 🔗 **Deep dive:** Another part of this site already covers this topic in depth. This track explains only how it fits the pattern here. Then it links to the exact section.

> **Aha!** The moment an idea becomes clear.

> **Watch out!** A trap that catches even experienced teams.

> **Boundary check:** One clear line about where a pattern no longer applies.

> **Try this yourself:** A small exercise for your own code or Azure subscription.

> **Mini-challenge:** A design question to think about. The answer is hidden under it.

> **Production war story:** A short incident and what it taught.

The NexusCommerce incidents are illustrative (made up to teach). They are the kinds of failures that happen on real systems, told through one company. The Azure services, .NET features and patterns are real.

The code targets .NET 10, the current long-term-support release (November 2025). Azure changes fast. So check feature names and limits against Microsoft Learn before you build.

## The cross-link map

This track has one main rule: **do not write the same thing twice**. This site already has deep tutorials on:

- microservices (the SwiftBite story);
- messaging (QuickCart);
- system design (PulseStream);
- the Agentic SDLC, Angular and React tracks.

Sometimes a pattern here uses something already taught there. Then the chapter does three things:

1. It explains, in short, only how that topic fits **this** pattern.
2. It does not teach the topic again.
3. It adds a deep-dive box that links to the exact section, like this:

> 🔗 **Deep dive:** Already covered in detail in [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write).

For example, a saga needs an outbox, and the Messaging track has a whole chapter about the outbox. So Chapter 3 here says only where the outbox sits in a saga.

Follow the arrows: the other tracks explain how a thing works, and this track uses it:

```mermaid
flowchart LR
  subgraph here["Design Patterns track"]
    dpa["Chapters 1, 2 and 6<br/>inside structure and legacy"]
    dpb["Chapters 3, 4 and 5<br/>data and transactions"]
    dpc["Chapters 7 to 10<br/>edge, runtime, resilience"]
    dpd["Chapters 11 to 13<br/>global, operations, synthesis"]
  end
  svc["Services track<br/>SwiftBite"]
  msg["Messaging track<br/>QuickCart"]
  sd["System Design track<br/>PulseStream"]
  ag["Agentic SDLC track<br/>agents on legacy code"]
  svc -.->|"DDD and strangler basics"| dpa
  ag -.->|"characterisation tests"| dpa
  msg -.->|"outbox, inbox, DLQs"| dpb
  svc -.->|"saga and CQRS basics"| dpb
  sd -.->|"sharding and caching"| dpb
  svc -.->|"gateway and BFF basics"| dpc
  sd -.->|"retries and rate limits"| dpc
  msg -.->|"Dapr and KEDA"| dpc
  sd -.->|"multi-region and DR"| dpd
  svc -.->|"security and deployments"| dpd
```

You don't have to read these tables from top to bottom. Look up your topic, and open the link. If you have already read the deep dive, go straight to the "adds" column.

### Messaging reliability

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **Transactional outbox** (Ch 2, 3, 4) | [Messaging Ch 3 · The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write); [Messaging Ch 3 · Write the order and the message in one SaveChanges](#messaging-outbox/h-2-write-the-order-and-the-message-in-one-savechanges); [Messaging Ch 3 · Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay); [Services Ch 5 · The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) | Where the outbox fits: inside each saga step, behind a domain-event dispatcher (the part that sends events) and under a CQRS projection. Also why an outbox only protects one service. It never replaces a saga or two-phase commit. |
| **Inbox and idempotent consumers** (Ch 3, 4, 10) | [Messaging Ch 3 · The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin); [Messaging Ch 2 · The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox); [Services Ch 5 · Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox) | Why every saga participant and every projection must be idempotent (safe to repeat). What goes wrong when an undo step is not. |
| **Dead-letter queues and poison messages** (Ch 3, 9, 10) | [Messaging Ch 8 · What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison); [Messaging Ch 8 · Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office); [Messaging Ch 8 · The Service Bus DLQ drain and replay job](#messaging-failures/h-4-the-service-bus-dlq-drain-and-replay-job); [Services Ch 5 · Dead-letter queues: the hospital ward for messages](#services-resilience/h-dead-letter-queues-the-hospital-ward-for-messages) | What a dead-lettered saga step (a failed message set aside) means for the business, such as a stuck credit hold. How the quarantine pattern differs from a DLQ. |
| **Idempotency keys** (Ch 3, 9, 10) | [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works); [Messaging Ch 2 · The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys); [Services interview · Q29 idempotency keys for a payments API](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates) | Why retry with jitter and async request-reply are only safe when operations are idempotent. How a saga uses its own ID as the key for every PayRail call. |
| **Correlation IDs and distributed tracing** (Ch 3, 7, 8, 9) | [Services Ch 4 · Correlation ID, trace ID, span ID, request ID](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words); [Services Ch 4 · W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp); [Services Ch 4 · Propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus); [Messaging Ch 2 · Correlation IDs and causation IDs across async boundaries](#messaging-delivery/h-correlation-ids-and-causation-ids-across-async-boundaries) | Why nobody can follow a choreographed saga without causation IDs (which message caused which). Why gateways and sidecars should pass the context on, not make new context. |
| **Event-driven messaging; Service Bus vs Event Grid vs Event Hubs** (Ch 2, 3, 4, 10) | [Services Ch 6 · Messages, events and commands](#services-messaging/h-messages-events-and-commands-three-kinds-of-letters); [Services Ch 6 · How to choose: the decision tree](#services-messaging/h-how-to-choose-the-decision-tree); [Messaging Ch 5 · Kafka vs Event Hubs vs Service Bus](#messaging-kafka/h-kafka-vs-event-hubs-vs-service-bus-when-to-choose-which); [Messaging Ch 7 · The five questions, in order](#messaging-choosing/h-the-five-questions-in-order) | When a domain event should stay inside one process, and when it should go through a broker (message server). Why "event" in event sourcing is not the same as an integration event (one sent to other services). |
| **Ordering and sessions (sequential convoy)** (Ch 3, 4) | [Messaging Ch 4 · Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer); [Messaging Ch 2 · Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) | Why event sourcing and projections need order within each aggregate (group of data). Why ordering everything globally is a trap. |
| **Event schemas and versioning** (Ch 4, 13) | [Messaging Ch 10 · Versioning strategies](#messaging-schemas/h-versioning-strategies); [Messaging Ch 10 · The tolerant reader](#messaging-schemas/h-the-tolerant-reader); [Messaging Ch 10 · An upcaster chain](#messaging-schemas/h-4-an-upcaster-chain) | Events are kept forever, so event sourcing has a long-term cost. This cost limits where you should use it at all. |
| **Claim check basics** (Ch 10) | [Messaging Ch 4 · Big messages: the claim-check pattern](#messaging-service-bus/h-big-messages-the-claim-check-pattern); [Messaging Ch 4 · Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check) | Claim check vs valet key. How it works together with quarantine and async request-reply. Who deletes the blobs (stored files). |

### Resilience and traffic control

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **Retries, backoff and jitter basics** (Ch 8, 9) | [System Design Ch 8 · Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets); [Services Ch 5 · Retries done right](#services-resilience/h-retries-done-right); [Messaging Ch 8 · Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does); [Services Ch 5 · Polly v8 resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience) | Where retries belong when calls are chained in layers. Why a sidecar and a library must not both retry. How retries work with the circuit breaker and bulkhead in one pipeline. |
| **Circuit breaker basics** (Ch 9) | [Services Ch 5 · Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box); [System Design Ch 8 · Circuit breakers](#sd-resilience/h-circuit-breakers); [Messaging Ch 8 · Circuit breakers for consumers](#messaging-failures/h-circuit-breakers-for-consumers-pause-don-t-burn); [Services interview · Q30 tuning a circuit breaker](#services-interview-senior/h-q30-how-do-you-tune-a-circuit-breaker) | The line between circuit breaker, bulkhead and timeout. A breaker per dependency or per tenant. What a B2B checkout should do when the breaker is open (the fallback). |
| **Timeouts, bulkheads, load shedding** (Ch 9) | [System Design Ch 8 · Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation); [System Design Ch 8 · Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius); [System Design Ch 8 · Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control); [Services Ch 11 · Graceful degradation](#services-scale/h-9-graceful-degradation-bend-don-t-break) | Running out of threads as a design mistake. Bulkheads as separate pools, queues, Container Apps and whole stamps. |
| **Rate limiting and token buckets** (Ch 7, 12) | [System Design Ch 8 · Algorithm 1: Token bucket](#sd-resilience/h-algorithm-1-token-bucket); [System Design Ch 8 · Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers); [System Design Ch 8 · API Management policies](#sd-resilience/h-gateway-api-management-policies); [Services Ch 7 · Rate limiting: the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer) | Throttling (slowing callers) to be fair between tenants, so Mary does not crowd out others. Why it belongs at the gatekeeper, not in every service. |
| **Queue-based load levelling and competing consumers** (Ch 3, 10) | [Services Ch 11 · Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail); [Messaging Ch 1 · Load levelling: the queue as a shock absorber](#messaging-why/h-load-levelling-the-queue-as-a-shock-absorber) | How async request-reply puts a queue behind a 202 response. When load levelling (a queue smoothing spikes) is really a bulkhead. |
| **Health checks, liveness and readiness** (Ch 12) | [Services Ch 4 · Health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness); [System Design Ch 2 · Health checks, draining and slow start](#sd-load-balancing/h-health-checks-draining-and-slow-start); [System Design Ch 2 · Readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down) | Health endpoint monitoring as a pattern with a boundary. What a stamp-level health signal means to Front Door. Why deep checks can cause chains of failures. |
| **Leader election** (Ch 3, 8) | [System Design Ch 9 · Leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain); [System Design Ch 9 · Leader election with a Blob lease](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) | Why a single outbox relay or saga timer needs a leader (one chosen instance), and when a managed orchestrator means you do not need one. |

### Data and consistency

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **Saga basics** (Ch 3) | [Services Ch 5 · The Saga pattern](#services-resilience/h-the-saga-pattern); [Messaging Ch 8 · Sagas: when one business action spans many services](#messaging-failures/h-sagas-when-one-business-action-spans-many-services); [Messaging Ch 8 · Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration); [Services Ch 5 · The checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions); [System Design Case 2 · The reserve, pay, confirm saga](#sd-case-flash-sale/h-deep-dive-4-payment-expiry-and-the-reserve-pay-confirm-saga) | Hard boundaries: pivot transactions (the point of no return), steps that cannot be undone, semantic locks because steps are not isolated, and exactly when choreography should become orchestration. |
| **CQRS basics and read models** (Ch 4) | [Services Ch 3 · CQRS, explained simply](#services-data/h-cqrs-explained-simply); [Services Ch 3 · CQRS on Azure, end to end](#services-data/h-code-cqrs-on-azure-end-to-end); [Services Ch 3 · Querying across services: three patterns](#services-data/h-querying-across-services-three-patterns); [Services interview · Q24 when CQRS is worth it](#services-interview-senior/h-q24-what-is-cqrs-and-when-is-it-worth-it) | CQRS for each bounded context, not for the whole system. CQRS without event sourcing. The "CQRS everywhere" anti-pattern. |
| **Event sourcing basics** (Ch 4) | [Services Ch 3 · Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending) | Exactly where it is worth it (Seema's credit-limit records) and where it is not (catalogue admin screens). Also snapshots, upcasting (converting old events) and erasing data. |
| **Reporting without hurting checkout** (Ch 4) | [Services Ch 3 · Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout); [Services interview · Q46 separating analytics from operational data](#services-interview-principal/h-q46-how-do-you-separate-analytics-from-operational-data-would-you-use-a-data-mesh) | Materialized views as a pattern with an agreed limit on how old data can be. When a read copy of the database is enough. |
| **Caching** (Ch 4, 5, 7) | [System Design Ch 6 · The five caching patterns](#sd-caching/h-3-the-five-caching-patterns); [System Design Ch 6 · Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part); [Services Ch 3 · Caching](#services-data/h-caching-the-cheapest-speed-up-and-the-easiest-way-to-show-wrong-data); [System Design Ch 6 · Front Door caching](#sd-caching/h-front-door-caching-for-media-and-public-pages) | Cache-aside vs a materialized view vs static content hosting. Which one keeps data fresh, and where each one stops. |
| **Sharding and consistent hashing** (Ch 5) | [System Design Ch 4 · Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key); [System Design Ch 4 · Consistent hashing, step by step](#sd-replication-sharding/h-consistent-hashing-step-by-step); [System Design Ch 4 · Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem); [System Design Ch 4 · Cross-shard queries and transactions](#sd-replication-sharding/h-cross-shard-queries-and-transactions); [Services Ch 3 · Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo) | The line between sharding, partitioning and an index table. Hierarchical partition keys for a whale tenant (a very large one). The index table as the answer to Geeta's search across all partitions. |
| **Database per service and the shared-database trap** (Ch 2, 3) | [Services Ch 3 · The shared-database trap](#services-data/h-the-shared-database-trap); [Services Ch 3 · Database per service vs schema per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database) | A schema for each module inside a modular monolith, as a cheap first step. Architecture tests enforce it. |
| **Consistency models and Cosmos DB levels** (Ch 4, 11) | [System Design Ch 7 · PACELC](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day); [System Design Ch 7 · Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels); [Services Ch 3 · Consistency: strong vs eventual](#services-data/h-consistency-strong-vs-eventual) | What each pattern costs in consistency (how up to date data is), written as a promise Divya can read |

### Decomposition and legacy

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **DDD and bounded contexts** (Ch 1, 2, 6) | [Services Ch 2 · Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple); [Services Ch 2 · Event storming](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams); [Services Ch 2 · Conway's Law](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart); [Services interview · Q21 drawing service boundaries](#services-interview-senior/h-q21-how-do-you-decide-where-to-draw-service-boundaries) | The small building blocks (aggregates, value objects, domain events, repositories) and their boundaries. Context maps (how contexts connect) show where an anti-corruption layer goes. |
| **Modular monolith and architecture tests** (Ch 2) | [Services Ch 2 · The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith); [Services Ch 2 · Build the modular monolith in .NET](#services-breaking-monolith/h-step-1-build-the-modular-monolith-in-net); [Services Ch 2 · Enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests) | The modular monolith as a pattern with its own hard boundary. How hexagonal modules make it cheap to move them out later. |
| **Strangler fig basics** (Ch 6) | [Services Ch 2 · The Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern); [Services interview · Q22 a Strangler Fig migration](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration) | Strangler fig vs branch by abstraction vs anti-corruption layer. Replacing a system you do not own (LedgerPro). When the facade (front layer) itself becomes the problem. |
| **Distributed monolith** (Ch 2, 13) | [Services Ch 2 · The distributed monolith](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds); [Services interview · Q41 diagnosing a distributed monolith](#services-interview-principal/h-q41-how-do-you-diagnose-a-distributed-monolith-and-when-would-you-merge-microservices-back-together) | The review-board checklist that finds it early, and the patterns that cause it when used wrongly |
| **Legacy modernisation with agents** (Ch 6) | [Agentic SDLC Ch 13 · The legacy loop: comprehend, pin, change, verify](#agentic-legacy/h-the-legacy-loop-comprehend-pin-change-verify); [Agentic SDLC Ch 13 · Characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change); [Agentic SDLC Ch 13 · Strangler-fig modernisation to modern .NET](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net) | Where AI agents help in a strangler or anti-corruption-layer migration, and which boundary decisions people must make |

### Edge, platform and operations

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **API gateway, BFF, API Management and Front Door basics** (Ch 7, 12) | [Services Ch 7 · What a gateway does](#services-gateways/h-what-a-gateway-does); [Services Ch 7 · What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do); [Services Ch 7 · Backend for Frontend](#services-gateways/h-backend-for-frontend-a-concierge-for-each-kind-of-guest); [Services Ch 7 · Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk); [Services Ch 7 · Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins); [System Design Ch 2 · Gateways, meshes and BFFs](#sd-load-balancing/h-gateways-meshes-and-bffs) | Gateway routing, aggregation and offloading as three separate patterns with separate boundaries. BFF vs gateway vs mesh. The gatekeeper as a security pattern. |
| **BFF in code, tokens and service mesh** (Ch 7, 8) | [Services Ch 7 · The Mobile BFF in code: YARP plus aggregation](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation); [Services Ch 7 · Tokens in every service](#services-gateways/h-tokens-in-every-service); [Services Ch 7 · Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) | Where JWT checks can move to the gateway, and where they must still happen. Sidecar vs mesh vs library. |
| **BFF consumers: micro-frontends** (Ch 7) | [Angular Ch 15 · Monorepos and micro-frontends](#ng-micro-frontends/h-how-it-works-in-plain-english); [React Ch 17 · Architecture at scale and migrations](#react-architecture/h-how-it-works-in-plain-english) | Why there is one BFF for each client experience, not one for each team or screen |
| **Dapr and KEDA** (Ch 8) | [Messaging Ch 9 · Dapr: the universal travel adapter](#messaging-dapr-keda/h-dapr-the-universal-travel-adapter); [Messaging Ch 9 · When to use Dapr, and when not to](#messaging-dapr-keda/h-when-to-use-dapr-and-when-not-to); [Messaging Ch 9 · Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps); [Messaging Ch 9 · KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) | Dapr as one way to build the sidecar pattern. Sidecar vs ambassador vs library. Scale-to-zero (no copies when idle) as part of compute resource consolidation. |
| **Where services run** (Ch 8) | [Services Ch 8 · Azure Container Apps](#services-compute/h-3-azure-container-apps-the-serviced-apartment); [Services Ch 8 · The decision tree](#services-compute/h-the-decision-tree) | Consolidation as a pattern: which workloads may share a host, and which must never share |
| **Blue-green and canary deployments** (Ch 6, 11) | [Services Ch 9 · Blue-green](#services-deployments/h-strategy-3-blue-green); [Services Ch 9 · Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting); [Services Ch 9 · Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code); [Services interview · Q37 canary with automatic rollback](#services-interview-senior/h-q37-how-do-you-run-a-canary-release-with-automatic-rollback) | Releasing one stamp at a time. Branch by abstraction plus feature flags does in code what a canary does in deployment. |
| **Uploads to Blob Storage with SAS** (Ch 10, 12) | [System Design Ch 10 · Big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api); [System Design Ch 10 · Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c); [System Design Ch 10 · Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue) | The valet key as a named pattern with a boundary (what it allows, when it ends, how to cancel it). How it works with quarantine. |
| **CDN and edge caching** (Ch 5) | [System Design Ch 1 · CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer); [System Design Ch 1 · Azure Front Door](#sd-networking/h-azure-front-door-standard-or-premium) | Static content hosting as a pattern: what may be public, what needs a valet key, and who removes old cached copies |
| **Managed identity, Key Vault and zero trust** (Ch 8, 12) | [Services Ch 10 · A managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service); [Services Ch 10 · Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist); [Services Ch 10 · Zero trust in three principles](#services-security/h-zero-trust-in-three-principles) | External configuration store and gatekeeper as patterns. Secrets loaded by a sidecar or by the app. |

### Global scale

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **Multi-region and disaster recovery** (Ch 11) | [System Design Ch 11 · RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything); [System Design Ch 11 · The DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof); [System Design Ch 11 · Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree); [System Design Ch 11 · Cosmos DB multi-region writes](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution); [Services Ch 11 · Multi-region patterns, RTO and RPO](#services-scale/h-multi-region-patterns-rto-and-rpo) | Geode, deployment stamps and active-active as three different patterns with three different boundaries. Which NexusCommerce data may be written in two regions at once. |
| **Multi-tenancy and cells** (Ch 11) | [Services interview · Q52 multi-tenancy patterns](#services-interview-principal/h-q52-swiftbite-wants-to-offer-a-white-label-ordering-platform-to-restaurant-chains-which-multi-tenancy-pattern-would-you-choose); [System Design interview · Q52 cell-based architecture](#sd-interview-tier3/h-q52-when-would-you-say-no-to-microservices-for-a-new-pulsestream-product-and-when-would-you-use-a-cell-based-architecture) | The noisy-neighbour crisis (one tenant slowing others), where each tenant is placed, and moving a very large tenant to another stamp |
| **Architecture governance** (Ch 13) | [Services interview · Q57 architecture review boards](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards) | The selection matrix and anti-pattern guide that the NexusCommerce board really uses |

> **Try this yourself:** Pick one row from these tables that matches a problem at your work. Read the deep dive first, then the chapter here. The deep dive teaches you the **mechanism** (how it works). The chapter teaches you the **boundary** (where it stops). You need both.

## Master table of contents

This is the list of all pages in the track, with one line about each.

| # | Page | One line |
|---|---|---|
| — | [The NexusCommerce story and cross-link map](#dp-story) | The starting idea, people, crisis list, system growth and every link out of this track (you are here) |
| — | [Pattern boundaries cheat sheet](#dp-cheatsheet) | Every pattern in one line, pairs people mix up, decision trees and the list of anti-patterns |
| 1 | [Layered vs hexagonal vs clean architecture](#dp-layered-hexagonal-clean) | Move pricing rules out of stored procedures and vendor SDKs, into a core you can unit-test |
| 2 | [Modular monolith and DDD building blocks](#dp-modular-monolith-ddd) | Fourteen developers, one codebase, and boundaries that the build can enforce |
| 3 | [The saga pattern: choreography vs orchestration](#dp-saga) | Checkout across four domains without two-phase commit, with undo steps that work |
| 4 | [CQRS and event sourcing](#dp-cqrs-event-sourcing) | Separate reads from writes where it helps, and keep full history only where it is needed |
| 5 | [Sharding, index table and static content hosting](#dp-sharding-index-static) | Partition keys you can live with, an index for the searches they make hard, and files moved off the app servers |
| 6 | [Strangler fig, branch by abstraction and anti-corruption layer](#dp-strangler-acl) | Replace or isolate LedgerPro without another nine-month rewrite |
| 7 | [API gateway, BFF, aggregation and offloading](#dp-gateway-bff) | One front door, one backend for each client experience, and shared work done once |
| 8 | [Sidecar, ambassador and compute resource consolidation](#dp-sidecar-ambassador) | Shared running needs across three languages, and forty idle containers reduced to a few |
| 9 | [Circuit breaker, bulkhead, timeout and retry with jitter](#dp-resilience) | Survive a slow ShipWise without blocking checkout or starting a retry storm |
| 10 | [Claim check, asynchronous request-reply and valet key](#dp-claim-check-async) | Big files, slow jobs and direct uploads, without timeouts or overloaded APIs |
| 11 | [Geode, deployment stamps and multi-region active-active](#dp-geode-stamps) | Three regions, separated tenants and the true cost of writing in two places at once |
| 12 | [Gatekeeper, federated identity, health endpoints and external configuration](#dp-ops-security) | Pass a large retailer's security check: protected entry, company sign-in, health signals, central settings, scanned uploads |
| 13 | [The architect's pattern selection matrix and anti-pattern guide](#dp-selection-matrix) | The review board: choosing, combining and removing patterns on purpose |
| I | [Interview bank · Junior and mid-level](#dp-interview-junior) | Basic pattern questions with model answers |
| II | [Interview bank · Senior](#dp-interview-senior) | Boundaries, trade-offs and mixes of patterns under pressure |
| III | [Interview bank · Principal and architect](#dp-interview-principal) | Choosing patterns, rules for teams and whole-platform design rounds |

## Choose your reading path

Pick the order that matches what you need this month.

Start with what you need this month:

```mermaid
flowchart TB
  q{"Where are you starting from?"}
  p1["New architect<br/>story, 1, 2, 3, 4, 6, 7, 9,<br/>cheat sheet, then 13"]
  p2["Design review soon<br/>cheat sheet, 13,<br/>then your patterns' chapters"]
  p3["Interview soon<br/>cheat sheet pairs,<br/>then the three banks"]
  p4["Already did Services,<br/>Messaging or System Design<br/>1, 2, 6, 8, 10, 11, 12, 13"]
  q -->|"new to patterns"| p1
  q -->|"defending a design"| p2
  q -->|"interviewing"| p3
  q -->|"know the basics"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **A new architect** | This page → [1](#dp-layered-hexagonal-clean) → [2](#dp-modular-monolith-ddd) → [3](#dp-saga) → [4](#dp-cqrs-event-sourcing) → [6](#dp-strangler-acl) → [7](#dp-gateway-bff) → [9](#dp-resilience) → [cheat sheet](#dp-cheatsheet) → [13](#dp-selection-matrix), then the rest | First the inside structure. Then the distributed patterns you will see in every design. Then the summary. Read a deep dive when a box interests you. |
| **Preparing for a design review** | [Cheat sheet](#dp-cheatsheet) → [13](#dp-selection-matrix) → the chapters for the patterns in your design → the cheat sheet's ten questions | You need boundaries and pattern mixes fast. In each chapter, first read "Pattern boundaries", "How these patterns combine" and "Production guardrails". |
| **Preparing for an interview** | [Cheat sheet](#dp-cheatsheet) (boundary pairs) → [Junior bank](#dp-interview-junior) → [Senior bank](#dp-interview-senior) → [Principal bank](#dp-interview-principal). Open a chapter when an answer feels weak. | Interviewers ask about pairs that people mix up: saga vs two-phase commit, CQRS vs event sourcing, gateway vs BFF. See the plan below. |
| **You've already done Services, Messaging or System Design** | [1](#dp-layered-hexagonal-clean) → [2](#dp-modular-monolith-ddd) → [6](#dp-strangler-acl) → [8](#dp-sidecar-ambassador) → [10](#dp-claim-check-async) → [11](#dp-geode-stamps) → [12](#dp-ops-security) → [13](#dp-selection-matrix), then the boundary sections of [3](#dp-saga), [4](#dp-cqrs-event-sourcing), [5](#dp-sharding-index-static), [7](#dp-gateway-bff) and [9](#dp-resilience) | These chapters cover what the other tracks do not: inside structure, old systems, sidecars, geodes, stamps and operations patterns. In the other chapters, skip the deep-dive boxes, because you have read them. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's one-line table | Explain "a pattern without a boundary is a fashion" with one example |
| 2 | Chapters 1 and 2 | Draw ports and adapters for PayRail from memory. Name four meanings of "Customer". |
| 3 | Chapter 3 | Explain Mary's half-failed checkout as an orchestrated saga, with undo steps |
| 4 | Chapters 4 and 5 | Explain why CQRS works without event sourcing. Design an index table for Geeta. |
| 5 | Junior and mid-level bank | Answer every question in under two minutes |
| 6 | Chapters 6 and 7 | Explain strangler vs branch by abstraction vs ACL, and gateway vs BFF vs mesh |
| 7 | Chapters 8, 9 and 10 | Draw the order of the resilience pipeline. Compare claim check and valet key. |
| 8 | Senior bank | Time yourself: three minutes per answer, boundaries first |
| 9 | Chapters 11, 12 and 13 | Compare geode, stamps and active-active. Say your ten questions before any pattern. |
| 10 | Principal bank | One full design round: NexusCommerce in three regions, from crisis to selection matrix |

## Vocabulary

These are the main terms of the track, in plain words, with the chapter that teaches each one.

| Term | Plain meaning | Taught in |
|---|---|---|
| **Pattern boundary** | The sign that you need a pattern (trigger), where it applies (scope), and where it stops working (breaking point) | Every chapter |
| **Ubiquitous language** | One set of business words, used the same way in talk and in code | [Ch 2](#dp-modular-monolith-ddd) |
| **Hexagonal architecture (ports and adapters)** | The core business logic defines **ports** (interfaces). **Adapters** connect the outside world (SQL, PayRail, HTTP) to them. | [Ch 1](#dp-layered-hexagonal-clean) |
| **Clean architecture** | Layers one inside another, with one rule: code depends only inwards, towards the business rules | [Ch 1](#dp-layered-hexagonal-clean) |
| **Onion architecture** | Very like clean architecture. The domain model is in the centre and technical parts are outside. | [Ch 1](#dp-layered-hexagonal-clean) |
| **Modular monolith** | One released application, split into modules with strict boundaries that are enforced | [Ch 2](#dp-modular-monolith-ddd) |
| **Bounded context** | The area inside which a word ("Customer", "order") has exactly one meaning | [Ch 2](#dp-modular-monolith-ddd) |
| **Aggregate** | A group of objects changed together in one transaction. One main object (the root) protects the rules. | [Ch 2](#dp-modular-monolith-ddd) |
| **Value object** | An object known by its values, not by an ID, such as a Money amount or a volume tier | [Ch 2](#dp-modular-monolith-ddd) |
| **Domain event** | A record that something important happened in the business, such as "credit limit raised" | [Ch 2](#dp-modular-monolith-ddd) |
| **Saga** | One business transaction made of local transactions in several services. It uses undo steps instead of a rollback. | [Ch 3](#dp-saga) |
| **Choreography** | Services react to each other's events. There is no central controller. | [Ch 3](#dp-saga) |
| **Orchestration** | One central controller tells each service what to do next and tracks the whole flow | [Ch 3](#dp-saga) |
| **Compensating transaction** | A step that cancels the effect of an earlier one, such as refunding a PayRail capture | [Ch 3](#dp-saga) |
| **Pivot transaction** | The "go or no go" step in a saga. After it succeeds, the saga must finish. | [Ch 3](#dp-saga) |
| **Two-phase commit (2PC)** | A coordinator asks every participant to prepare, then to commit. Data stays locked in between. | [Ch 3](#dp-saga) |
| **CQRS** | Command Query Responsibility Segregation: one model to change data and another to read it | [Ch 4](#dp-cqrs-event-sourcing) |
| **Read model (projection)** | A copy of data shaped for one kind of query, kept up to date from the write side | [Ch 4](#dp-cqrs-event-sourcing) |
| **Event sourcing** | Save every change as an event that never changes. Replay the events to get the current state. | [Ch 4](#dp-cqrs-event-sourcing) |
| **Materialized view** | A query result calculated in advance and stored, so reading it is cheap | [Ch 4](#dp-cqrs-event-sourcing) |
| **Shard key / partition key** | The field that decides which partition (piece of the data) a record is stored in | [Ch 5](#dp-sharding-index-static) |
| **Hierarchical partition key** | A Cosmos DB partition key with up to three levels, such as tenant then buyer. It spreads a large tenant's data. | [Ch 5](#dp-sharding-index-static) |
| **Index table** | A second copy of keys, sorted by another field, so searches on that field do not visit every partition | [Ch 5](#dp-sharding-index-static) |
| **Strangler fig** | Replace an old system piece by piece behind a routing front, until nothing old is left | [Ch 6](#dp-strangler-acl) |
| **Branch by abstraction** | Replace a part inside the code behind an interface, while the main branch keeps releasing | [Ch 6](#dp-strangler-acl) |
| **Anti-corruption layer (ACL)** | A translation layer that stops another system's ideas and names spreading into yours | [Ch 6](#dp-strangler-acl) |
| **API gateway** | One entry point for apps. It sends requests to backend services, secures them and limits them. | [Ch 7](#dp-gateway-bff) |
| **Backend for Frontend (BFF)** | A thin backend made for one client experience, such as the buyer mobile app | [Ch 7](#dp-gateway-bff) |
| **Sidecar** | A helper process that runs next to each service copy, and starts and stops with it | [Ch 8](#dp-sidecar-ambassador) |
| **Ambassador** | A sidecar for calls going out: retries, protocol translation, monitoring | [Ch 8](#dp-sidecar-ambassador) |
| **Circuit breaker** | Stops calls to a failing service for a while. Then tests it carefully before starting again. | [Ch 9](#dp-resilience) |
| **Bulkhead** | Separate pools of resources, so one failing service cannot use them all up | [Ch 9](#dp-resilience) |
| **Jitter / retry storm** | Jitter: a random extra delay between retries. Retry storm: overload caused when everyone retries at once. | [Ch 9](#dp-resilience) |
| **Claim check** | Store a large message body somewhere else and send only a reference to it through the broker | [Ch 10](#dp-claim-check-async) |
| **Asynchronous request-reply** | Accept long work with a 202 reply and a status URL, instead of keeping the HTTP request open | [Ch 10](#dp-claim-check-async) |
| **Valet key** | A limited token with an end time. A client uses it to reach a resource directly, such as a user delegation SAS. | [Ch 10](#dp-claim-check-async) |
| **Geode** | Many nodes around the world. Each one can serve any user's request, using shared data. | [Ch 11](#dp-geode-stamps) |
| **Deployment stamp** | A complete, separate copy of the app that serves a group of tenants | [Ch 11](#dp-geode-stamps) |
| **Noisy neighbour** | A tenant whose heavy use makes the service worse for others that share the same resources | [Ch 11](#dp-geode-stamps) |
| **Gatekeeper** | A separate host that checks and cleans requests before they reach trusted services | [Ch 12](#dp-ops-security) |
| **Federated identity** | Users sign in with an account system they already have, such as their employer's | [Ch 12](#dp-ops-security) |
| **Quarantine** | Keep outside files separate until they are checked or scanned | [Ch 12](#dp-ops-security) |
| **Distributed monolith** | Services that must change and release together. You pay the costs of both styles and get the benefits of neither. | [Ch 13](#dp-selection-matrix) |
| **Event spaghetti** | Events that trigger events in such a tangle that nobody can say what happens after one is sent | [Ch 13](#dp-selection-matrix) |

## A promise before you begin

This track rarely says "always" or "never". Every pattern is a trade: you gain something and you lose something. The trade changes with:

- the size of the team;
- the shape of the data;
- the cost of being wrong.

NexusCommerce makes some wrong decisions and changes them openly. For example, checkout first runs without anybody who owns it, and one Monday Mary's order gets stuck. This is not a fault in the story. It is the most realistic part of it.

The goal is not to memorise forty patterns. The goal is to look at a design and ask about each box:

- What crisis put this here?
- Where does it stop working?
- What would happen if we removed it?

Now back to month 2. There is a stored procedure, a vendor SDK in 40 files, and three lines on a whiteboard. Let's follow the first line.

**Next:** [Chapter 1 · Layered vs hexagonal vs clean architecture](#dp-layered-hexagonal-clean)

## Check your knowledge

**1. What are the three rules written on the whiteboard?**

<details><summary>Show answer</summary>

No big-bang rewrites. No pattern without a crisis. Every pattern has a written boundary.

</details>

**2. What does a pattern's boundary tell you?**

<details><summary>Show answer</summary>

It says when to use the pattern, when not to, and where it breaks.

</details>

**3. A topic is already taught elsewhere on this site. What does a chapter do?**

<details><summary>Show answer</summary>

It explains briefly how the topic fits this pattern, doesn't teach it again, and links to the deep dive.

</details>

## Summary

- The track teaches design patterns through one company, NexusCommerce, as it grows.
- Every pattern starts with a crisis and ends with a written boundary.
- The team changes one part at a time and releases every week.
- Each chapter follows the same five steps.
- Deep-dive links point to topics that are already taught on this site.

## Sources

- Microsoft Azure Architecture Center, "Cloud design patterns" catalogue, and the individual pattern pages (learn.microsoft.com/azure/architecture/patterns).
- Microsoft Azure Well-Architected Framework (learn.microsoft.com/azure/well-architected).
- Christopher Alexander et al., *A Pattern Language* (Oxford University Press, 1977): the origin of the "problem in a context" idea.
- Erich Gamma, Richard Helm, Ralph Johnson and John Vlissides, *Design Patterns: Elements of Reusable Object-Oriented Software* (Addison-Wesley, 1994).
- Martin Fowler, bliki: "StranglerFigApplication", "BranchByAbstraction", "CQRS", "EventSourcing", "BoundedContext" (martinfowler.com/bliki).
- Eric Evans, *Domain-Driven Design: Tackling Complexity in the Heart of Software* (Addison-Wesley, 2003).
- Vaughn Vernon, *Implementing Domain-Driven Design* (Addison-Wesley, 2013).
- Alistair Cockburn, "Hexagonal Architecture" (alistair.cockburn.us).
- Robert C. Martin, *Clean Architecture* (Prentice Hall, 2017).
- Chris Richardson, *Microservices Patterns* (Manning, 2018) and microservices.io.
- Hector Garcia-Molina and Kenneth Salem, "Sagas", Proceedings of ACM SIGMOD (1987).
- Michael Nygard, *Release It!* (Pragmatic Bookshelf, 2nd edition, 2018).
- Polly documentation (pollydocs.org); Dapr documentation (docs.dapr.io); Microsoft Learn for .NET, Azure Container Apps, Azure Functions, Service Bus and Cosmos DB (learn.microsoft.com).
