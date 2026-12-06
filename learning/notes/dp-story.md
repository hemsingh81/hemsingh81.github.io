---
title: The NexusCommerce story and cross-link map
track: Design Patterns
date: 2026-12-02
summary: The premise, cast, crisis map and architecture evolution behind a story-driven design patterns masterclass, plus a map of every link this track makes into the Services, Messaging, System Design and Agentic SDLC tutorials.
---

## In short

This track teaches **architectural design patterns**: classic application and domain patterns, cloud-native Azure patterns and distributed-systems patterns. It does it through one story. You're the principal architect of **NexusCommerce**, a B2B wholesale platform, and you grow it from one ASP.NET Core app with a SQL database into a multi-region platform built from deployment stamps.

> **Related tracks:** [Azure Services Field Guide: The HorizonCloud story and Azure service map](#azs-story).

Every pattern gets the same five steps, and every pattern gets a **boundary**: when to use it, when not to, and exactly where it breaks. Topics this site already teaches in depth (the outbox, idempotency, retries, caching, sharding and more) aren't taught again here. This page maps exactly where each one lives, so you can jump to the deep dive and come back.

## Month 2: the rule that took three weeks

It's 4:10 p.m. on a Thursday in month 2, and Lavanya Kamath is drawing the same table on the whiteboard for the third week running.

| Units of one SKU ordered in a quarter | Price the buyer pays |
|---|---|
| Fewer than 500 | Their contract price |
| 500 to 1,999 | Contract price, volume tier 2 |
| 2,000 or more | Contract price, volume tier 3, and no promotions stack on top |

"It's one rule," she says, tapping the marker on the last row. "A retailer buys more, they pay less. Every wholesaler on earth does this. Why is it still not live?"

Darshan Rane, the lead .NET engineer, doesn't look up from his laptop. "Because it isn't one rule. It's one rule in four places."

He turns the screen round. The order price is calculated in a stored procedure. Part of the discount logic also lives in the getters of an EF Core entity, because someone needed it in a hurry in month 1. The cart preview has its own copy in JavaScript. And invoicing recalculates every price in a nightly SQL job, because LedgerPro, the 15-year-old ERP, wants prices in its own format.

Here's where Lavanya's "one rule" actually has to live today:

```mermaid
flowchart LR
  rule["Volume-tier rule<br/>Lavanya's table"]
  sp["Stored procedure<br/>order pricing"]
  ef["EF Core entity<br/>property getters"]
  js["Cart preview<br/>JavaScript copy"]
  job["Nightly invoicing job<br/>prices for LedgerPro"]
  rule --> sp
  rule --> ef
  rule --> js
  rule --> job
```

"And to test it," Darshan goes on, "I need a database with contract prices, promotions, a quarter of order history and a buyer. You can't unit-test a discount here. You can only integration-test the universe."

Kailash Gupta, who owns the LedgerPro integration, adds the part nobody wanted to hear. "If the tier changes the line price, the nightly job has to match it to the cent, or LedgerPro rejects the invoice with status 7Z. Which nobody knows the meaning of."

That same Monday, a minor upgrade of the PayRail payments SDK had touched 40 files, because PayRail's types were used everywhere from controllers to reports.

Vaibhav Kulshreshtha, co-founder and CTO, has been leaning in the doorway long enough to hear all of it. "Let me guess. Someone's about to say the word 'rewrite'."

"I was going to," Darshan admits.

"I've lived through two rewrites," Vaibhav says. "The first took eighteen months and shipped nothing. The second shipped, with all the old bugs and a few hundred new ones. We are not doing a third."

You've been the principal architect for three weeks. You have the stored procedure open on your own laptop, and you agree with both of them: the code is a trap, and a rewrite is a bigger one. You pick up a marker and write three lines under Lavanya's table.

> 1. **No big-bang rewrites.** We change the system one seam at a time, and it ships every week.
> 2. **No pattern without a crisis.** Every pattern we add names the incident or the number it fixes.
> 3. **Every pattern has a written boundary.** Before we add it, we write down where it stops.

"We pull the pricing rules out one at a time," you say, "into code that doesn't know a database exists. Lavanya's tier rule goes first. When the next rule arrives, it goes in the same place and takes days, not weeks."

Lavanya narrows her eyes. "And what's that place called?"

"It has a few names," you say. "Ports and adapters. Hexagonal. Clean. They overlap, and each one has a point where it stops helping. The hard part of this job isn't knowing patterns. It's knowing where each one ends."

Vaibhav reads the three lines twice, then takes a photo of the whiteboard. "Those are the architecture principles," he says. "Hold me to the first one."

That whiteboard photo is the thread through this whole track. Over the next four years, NexusCommerce grows from a handful of engineers to several domain teams across three regions. Every chapter opens with a moment when one of those three lines is tested, and ends with a pattern that earned its place, along with a written note of where that pattern stops.

**The first crisis, and the fix for it, is [Chapter 1](#dp-layered-hexagonal-clean).**

## The premise

### What NexusCommerce is

NexusCommerce is a **B2B wholesale commerce platform**. Retailers (the **buyers**) order stock from many **suppliers** through one platform. A hardware-store chain might buy paint from one supplier, timber from another and fasteners from a third, all in one order, on credit, at prices nobody else gets.

That last part is what makes wholesale such a good teacher of architecture. Business-to-business commerce is rules all the way down:

- **Catalogue and pricing.** Every buyer can have a **contract price** for a product. On top of that come **volume tiers** (buy more, pay less) and **promotions**, with rules about which of them stack.
- **Orders.** Carts, checkout, order history and amendments, often for hundreds of lines.
- **Credit limits and payments.** Most buyers pay on terms, so every order **holds credit** against a limit until it's invoiced and paid. Card and bank payments go through **PayRail**.
- **Inventory.** Stock lives in supplier warehouses. An order **reserves** stock before it's confirmed.
- **Fulfilment and shipping.** Shipments are booked with **ShipWise**, a logistics partner.
- **Invoicing.** Invoices go into **LedgerPro**, the 15-year-old ERP, with tax calculated by **TaxCalc**.
- **Supplier onboarding.** Suppliers upload catalogues, price lists and documents, and get verified.

Here are the domains and the ideas inside each one:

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

Each domain teaches a different family of patterns:

| Domain | Why it's hard | Patterns it forces |
|---|---|---|
| Catalogue and pricing | Rules change weekly; the same price must be identical everywhere | Hexagonal core, domain model, CQRS read models, static content hosting |
| Orders | Checkout spans other domains; teams want to deploy alone | Aggregates, saga, outbox, modular monolith |
| Credit and payments | Money must never be lost or double-held; auditors ask questions | Saga with compensation, event sourcing for the credit ledger |
| Inventory | Reservations race each other; data grows by supplier and buyer | Sharding, index table, idempotent consumers |
| Fulfilment | ShipWise is slow sometimes, and down occasionally | Circuit breaker, bulkhead, timeout, retry with jitter |
| Invoicing | LedgerPro can't change, can't be rewritten and can't be ignored | Strangler fig, anti-corruption layer, ambassador |
| Supplier onboarding | 200 MB catalogue files, untrusted uploads, long-running jobs | Claim check, valet key, async request-reply, quarantine |

### Why patterns need boundaries

The architect Christopher Alexander described a pattern as a problem that keeps recurring in an environment, together with the core of a solution to it. Software borrowed the idea, and mostly kept the solution while dropping the **environment**. That's how teams end up with CQRS on an admin screen, event sourcing for a product catalogue, and twelve microservices for six developers.

> **Aha!** A pattern without a boundary is a fashion. The boundary is what turns "a good idea" into "a good idea **here**".

This track uses three kinds of boundary for every pattern:

| Boundary | The question it answers | Example (saga) |
|---|---|---|
| **Trigger** | What measurable pain justifies it? | A business transaction spans services that each own their own database |
| **Scope** | Where in the system does it apply, and where doesn't it? | Checkout across Orders, Credit, Payments and Inventory, but never inside one service |
| **Breaking point** | Where does it stop working, and what does it cost? | No isolation between steps, compensations that can fail, and a workflow nobody can trace if it's choreographed across too many handlers |

When you can state all three in a sentence each, you understand the pattern. When you can't, you're about to add complexity you'll pay for later.

### Architecture stage by stage

NexusCommerce's architecture moves through four stages. Each stage introduces patterns only when a crisis demands them:

| Stage | When | Shape of the system | Patterns introduced | Chapters |
|---|---|---|---|---|
| **1 · One process** | Month 0–2 | One ASP.NET Core app on App Service, one Azure SQL database, pricing in stored procedures | None on purpose: an accidental layered architecture | — |
| **2 · Clean modular monolith** | Month 2 to year 1 | Still one deployable, but with a hexagonal core, modules per bounded context and architecture tests | Layered vs hexagonal vs clean, ports and adapters, modular monolith, bounded contexts, aggregates, value objects, domain events | [1](#dp-layered-hexagonal-clean), [2](#dp-modular-monolith-ddd) |
| **3a · First extracted services** | Year 1–2 | Orders, Credit and Inventory leave the monolith; messaging on Service Bus; read models in Cosmos DB | Saga (choreography and orchestration), compensating transactions, CQRS, event sourcing (narrowly), materialized views, sharding, index table, static content hosting | [3](#dp-saga), [4](#dp-cqrs-event-sourcing), [5](#dp-sharding-index-static) |
| **3b · Services at the edge and in the runtime** | Year 2–3 | LedgerPro strangled behind an anti-corruption layer; a gateway and BFFs at the edge; Dapr sidecars; resilience pipelines | Strangler fig, branch by abstraction, anti-corruption layer, gateway routing, aggregation and offloading, BFF, sidecar, ambassador, compute resource consolidation, circuit breaker, bulkhead, timeout, retry with jitter, claim check, async request-reply, valet key, gatekeeper, federated identity, health endpoints, external configuration, throttling, quarantine | [6](#dp-strangler-acl) to [10](#dp-claim-check-async), [12](#dp-ops-security) |
| **4 · Multi-region stamps** | Year 4 | Azure Front Door routes tenants to deployment stamps in the home region, the EU and APAC | Geode, deployment stamps, multi-region active-active, the selection matrix | [11](#dp-geode-stamps), [13](#dp-selection-matrix) |

> **Watch out!** Notice what's missing from that table: "Year 1: microservices." NexusCommerce extracts a service only when a specific, measured pain demands it, and only after the boundary has been proven inside the monolith first.

## Meet the cast

The people building NexusCommerce. Each has one fixed role on every page of this track.

| Who | Role | Where they shine | What they care about |
|---|---|---|---|
| **Vaibhav Kulshreshtha** | Co-founder and CTO | The "no big-bang rewrite" pact in month 2; the architecture review board in year 4 | Shipping every week without betting the company. He hates big-bang rewrites, and says so |
| **Lavanya Kamath** | Head of product; the domain expert on wholesale pricing, credit and contracts | Every chapter where a word means something precise | The **ubiquitous language**: when she says "contract price" or "credit hold", the code should say it too |
| **Darshan Rane** | Lead .NET engineer; later leads the Orders domain team | The hexagonal core (Ch 1), the checkout saga (Ch 3) | Fast tests, clean boundaries, and an Orders domain his team can deploy alone |
| **Nakul Sood** | Data engineer | The 9 a.m. analytics lock (Ch 4), the partition-key redesign (Ch 5) | Read models, partition keys, and reports that never touch checkout tables |
| **Charu Bedi** | SRE and platform lead | Sidecars and consolidation (Ch 8), the retry storm (Ch 9), the stamps (Ch 11) | Container Apps, Dapr, deployment stamps, and fewer pages at 3 a.m. |
| **Kailash Gupta** | Integration engineer who owns the LedgerPro integration | The abandoned rewrite and the anti-corruption layer (Ch 6), the legacy protocol proxy (Ch 8) | Keeping LedgerPro's status "7Z" and three-letter customer codes out of everyone else's code |
| **Ritesh Dutta** | Junior .NET developer; joins in month 8 | Chapter 2 onwards, usually asking the question everyone else was too proud to ask | Learning patterns, sometimes the hard way. The team owes him good boundaries, not blame |
| **Himani Ranade** | CFO | The credit-limit audit trail (Ch 4), cost of idle containers (Ch 8), stamps (Ch 11) | What it costs, who changed what, and whether an auditor can prove it |
| **You** | NexusCommerce's principal architect | Every chapter | Decisions that are right for now and still reversible later |

And the people NexusCommerce exists for:

| Who | Role in the story |
|---|---|
| **Trisha** | Procurement manager at a national hardware-store chain, NexusCommerce's biggest buyer. Her orders turn up in incidents: a checkout that half-fails (Ch 3), and a promotion that slows every other buyer (Ch 11). |
| **Prerna** | Runs a small paint supplier that sells on the platform. When she asks to see "all my orders", the database has to visit every partition (Ch 5). |

And the outside systems, all fictional:

| System | What it is | Why it matters |
|---|---|---|
| **LedgerPro** | The legacy ERP: SOAP and XML, cryptic status codes, three-letter customer codes | It can't be rewritten (someone tried for nine months) and can't be ignored |
| **PayRail** | The payments provider | Its SDK upgrade broke 40 files in month 2; its captures are the step a saga can't take back |
| **ShipWise** | The logistics and third-party-warehouse API | It slows to 30 seconds one evening in year 3, and teaches everyone about thread pools |
| **TaxCalc** | The tax API | A dependency every invoice needs and nobody controls |

## The crisis map

Every chapter opens with a crisis. Here's the whole map, in story order:

| Ch | Stage | The crisis | Patterns it forces |
|---|---|---|---|
| [1](#dp-layered-hexagonal-clean) | Month 2 | Pricing rules live in stored procedures and EF entities. Upgrading the PayRail SDK breaks 40 files. Unit-testing a discount needs a database. Lavanya's volume-tier rule takes three weeks. | Layered, hexagonal (ports and adapters), clean and onion architecture |
| [2](#dp-modular-monolith-ddd) | Month 8 | 14 developers share one codebase. Orders code queries Inventory tables directly. "Customer" means four different things. A pricing change breaks invoicing, and Ritesh's change fails in two modules he never touched. | Modular monolith, bounded contexts, aggregates, value objects, domain events |
| [3](#dp-saga) | Year 1 | Checkout spans Orders, Credit, Payments and Inventory, and fails halfway: Trisha's card is captured, her stock isn't reserved, and her credit stays held for three days. A choreographed chain of seven event handlers becomes spaghetti nobody can trace. | Saga by choreography and by orchestration, compensating transactions |
| [4](#dp-cqrs-event-sourcing) | Year 1–2 | Supplier analytics queries lock checkout tables at 9 a.m. Himani needs an audit trail of every credit-limit change. Someone proposes "event-source everything", including the catalogue admin screens. | CQRS, materialized views, event sourcing (and where it stops) |
| [5](#dp-sharding-index-static) | Year 2 | Cosmos DB is partitioned by buyer, so "all orders for supplier Prerna" fans out across every partition and the request-unit bill spikes. Product images and price-list PDFs are served by the app servers. | Sharding, index table, static content hosting |
| [6](#dp-strangler-acl) | Year 2 | Invoicing depends on LedgerPro. A rewrite attempt was abandoned after nine months. LedgerPro's model (status "7Z", three-letter customer codes) leaks into new code. | Strangler fig, branch by abstraction, anti-corruption layer |
| [7](#dp-gateway-bff) | Year 2 | The buyer mobile app makes 11 calls per screen over 4G. Each service validates JWTs differently. TLS certificates expire in two places. The supplier portal needs different data shapes. | API gateway, BFF, gateway aggregation, gateway offloading |
| [8](#dp-sidecar-ambassador) | Year 2–3 | Nine services in C#, Node and Python each implement retries, mTLS and secret loading differently. Forty tiny containers sit idle and cost money. LedgerPro needs a legacy protocol proxy. | Sidecar, ambassador, compute resource consolidation |
| [9](#dp-resilience) | Year 3 | ShipWise slows to 30 seconds. Thread-pool starvation takes down checkout. Naive retries triple the load during the outage: a retry storm. | Circuit breaker, bulkhead, timeout, retry with jitter |
| [10](#dp-claim-check-async) | Year 3 | A 200 MB supplier catalogue CSV fails through Service Bus. Price-list generation takes four minutes and HTTP requests time out. Uploads flow through the API servers. | Claim check, asynchronous request-reply, valet key |
| [11](#dp-geode-stamps) | Year 4 | Expansion into the EU and APAC. Trisha's chain runs a promotion and slows every other buyer. A regional outage takes everyone down. Active-active writes conflict. | Geode, deployment stamps, multi-region active-active |
| [12](#dp-ops-security) | Year 3 | A large retailer runs a security audit before signing. The public API is exposed directly. Buyers' staff want to sign in with their own corporate identities. The load balancer has no health endpoint. Configuration and secrets are scattered. Uploads aren't scanned for malware. | Gatekeeper, federated identity, health endpoint monitoring, external configuration store, throttling, quarantine |
| [13](#dp-selection-matrix) | Year 4 | The architecture review board. Choosing and combining patterns on purpose, and killing the anti-patterns that crept in: a distributed monolith, event spaghetti, CQRS everywhere. | The selection matrix and the anti-pattern guide |

> **Aha!** Chapter 12 happens in year 3, before Chapter 11's year-4 expansion. The chapters are grouped by theme, not strictly by date. The security audit belongs with the operational patterns, even though it lands a year before the move to three regions.

The same crises, laid out in time:

```mermaid
timeline
  title The crisis map at a glance
  Month 2 : Pricing rules trapped in stored procedures
  Month 8 : Fourteen developers and four meanings of Customer
  Year 1 : Checkout fails halfway across four domains
  Year 1 to 2 : Analytics locks checkout at 9 a.m. : Himani asks for a credit-limit audit trail
  Year 2 : Supplier queries fan out across every partition : LedgerPro leaks into new code : Eleven calls per mobile screen
  Year 2 to 3 : Nine services and nine retry policies : Forty idle containers
  Year 3 : ShipWise slows to 30 seconds : A 200 MB CSV meets Service Bus : A security audit before signing
  Year 4 : EU and APAC expansion and a noisy neighbour : The architecture review board
```

And here's how those years feel from Trisha's side of the screen. The scores are illustrative: 5 is a good day, 1 is a phone call to her account manager.

```mermaid
journey
  title Trisha's view of the crises, illustrative scores
  section Year 1
    Card captured but no stock reserved: 1: Trisha
    Credit held for three days: 1: Trisha, Himani
  section Year 2
    Mobile app makes eleven calls per screen: 2: Trisha
    Invoices wait on LedgerPro: 2: Trisha, Kailash
  section Year 3
    Checkout stalls while ShipWise crawls: 1: Trisha, Charu
    Price list times out after four minutes: 2: Trisha
  section Year 4
    Her promotion slows other buyers: 3: Trisha, Prerna
    Regional outage takes everyone down: 1: Trisha, Charu
```

## How the architecture evolves

Here's NexusCommerce at four moments in its life. Each change answers a crisis. None of them is a fashion choice.

### Stage 1 · One process (month 0–2)

One ASP.NET Core app on App Service, one Azure SQL database, and business rules spread across controllers, EF Core entities and stored procedures. It's fast to build, and for the first two months that's exactly right.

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

**What breaks it:** rules you can't test without a database, and a vendor SDK that has leaked into everything ([Chapter 1](#dp-layered-hexagonal-clean)).

### Stage 2 · Clean modular monolith (month 2 to year 1)

Still one deployable, and deliberately so. Inside, each module has a hexagonal core that knows nothing about SQL or PayRail, a public contract, and its own schema. Architecture tests fail the build if Orders reaches into Inventory's tables.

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

**What breaks it:** nothing, at first. That's the point. The module boundaries are cheap to fix while they're inside one process. When checkout needs to scale and deploy independently, the seams are already there ([Chapter 2](#dp-modular-monolith-ddd)).

### Stage 3 · Carefully extracted services (year 1 to 3)

Services leave the monolith one at a time, starting with the ones that have a measured reason to: checkout's scale, the Orders team's deploy cadence, and LedgerPro's isolation. They talk through Service Bus, keep their own data, and expose themselves through a gateway and two BFFs.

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

Behind those boxes sit the platform pieces every service shares, which arrive in Chapters 8 and 12:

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

**What breaks it:** geography and tenants. The first EU and APAC buyers sit far from a single region, Trisha's chain is big enough to slow everyone else down, and one regional outage takes the whole business offline ([Chapter 11](#dp-geode-stamps)).

### Stage 4 · A multi-region platform of stamps (year 4)

The platform becomes a set of **deployment stamps**: complete, independent copies of the application, each serving a group of tenants. Azure Front Door routes each tenant to its stamp. A small control plane knows which tenant lives where, and can move a tenant that has outgrown its neighbours.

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

> **Aha!** Look at what survived all four stages: the hexagonal pricing core Darshan built in month 2. It moved from a module to a service to a service in three stamps, and its code barely changed. What changed every time were the **adapters** around it. That's the payoff of getting the inside right first.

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

Every pattern in Chapters 1 to 12 is taught with the same five steps, in the same order. Once you've done it a few times, you'll start running the loop on your own designs.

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
| **1 · The crisis** | The architectural crisis | Why would anyone need this? | A vivid incident with timestamps, numbers and dialogue. You remember patterns that rescued you. |
| **2 · Core mechanics** | The core mechanics | How does it actually work? | Plain English, an everyday analogy, a numbered algorithm and at least one diagram |
| **3 · Pattern boundaries** | Pattern boundaries | When should I use it, when shouldn't I, and where does it break? | The exact triggers, the over-engineering traps, and the hard trade-offs in latency, consistency and operations |
| **4 · Monolith vs distributed** | Monolith vs distributed | How does it change across a network? | The same pattern inside one process and across services, side by side |
| **5 · Azure and C#** | Azure and C# implementation | How do I build it on Monday? | A plain-English algorithm, modern C# for .NET 10, and the exact Azure services and configuration |

Step 3 is the heart of the track. Most pattern catalogues stop at step 2. Interviews and design reviews are won and lost at step 3.

After the patterns, every chapter closes the same way:

| Section | What it's for |
|---|---|
| **How these patterns combine** | Patterns rarely travel alone. A saga needs an outbox and idempotent consumers; a BFF sits behind a gateway. This section shows the compositions, with a diagram. |
| **Production guardrails** | A checklist you can paste into a pull request template or a design review |
| **War stories** | Two or three short incidents, fictional NexusCommerce ones or well-known public patterns of failure |
| **Interview corner** | Quick questions, linked to the three interview banks |
| **Key takeaways and sources** | Revision notes, and the real references behind the chapter |

You'll see these callouts throughout:

> 🔗 **Deep dive:** The topic is already covered in depth elsewhere on this site. This track explains only how it fits the pattern at hand, then links you to the exact section.

> **Aha!** The moment an idea clicks.

> **Watch out!** A trap that catches experienced teams.

> **Boundary check:** One crisp line on where a pattern stops applying.

> **Try this yourself:** A small exercise for your own codebase or Azure subscription.

> **Mini-challenge:** A design question to think through, with the answer folded underneath.

> **Production war story:** A short incident and what it taught.

The NexusCommerce incidents are illustrative: they're the kinds of failures that happen on real systems, told through one company. The Azure services, .NET features and patterns are real. Code targets .NET 10, the current long-term-support release (November 2025). Azure moves fast, so check feature names and limits against Microsoft Learn before you build.

## The cross-link map

This track has one rule above all others: **zero redundant rewrites**. This site already has deep tutorials on microservices (the SwiftBite story), messaging (QuickCart) and system design (PulseStream), plus the Agentic SDLC, Angular and React tracks. When a pattern here touches something already taught there, the chapter does three things:

1. It explains, at a high level, only how that topic fits **this** pattern.
2. It doesn't teach the topic again.
3. It adds a deep-dive callout that links to the exact section, like this:

> 🔗 **Deep dive:** Already covered in detail in [Messaging · Ch 3 · The dual-write trap and the outbox — The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write).

Here's where the deep dives live, and which parts of this track lean on them:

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

The tables below list every topic this track links out to, the exact sections it links to, and what this track adds instead of repeating them. If you've already read the deep dive, you can skip straight to the "adds" column in the chapter.

### Messaging reliability

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **Transactional outbox** (Ch 2, 3, 4) | [Messaging Ch 3 · The insight: make it one write](#messaging-outbox/h-the-insight-make-it-one-write); [Messaging Ch 3 · Write the order and the message in one SaveChanges](#messaging-outbox/h-2-write-the-order-and-the-message-in-one-savechanges); [Messaging Ch 3 · Cosmos DB, where the change feed is the relay](#messaging-outbox/h-6-variant-a-cosmos-db-where-the-change-feed-is-the-relay); [Services Ch 5 · The transactional outbox: the dual-write trap](#services-resilience/h-the-transactional-outbox-the-dual-write-trap) | Where the outbox sits inside each saga step, behind a domain-event dispatcher and under a CQRS projection; why an outbox is a single-service guarantee and never a substitute for a saga or two-phase commit |
| **Inbox and idempotent consumers** (Ch 3, 4, 10) | [Messaging Ch 3 · The inbox: the outbox's twin](#messaging-outbox/h-the-inbox-the-outbox-s-twin); [Messaging Ch 2 · The idempotent consumer with an EF Core inbox](#messaging-delivery/h-2-the-idempotent-consumer-with-an-ef-core-inbox); [Services Ch 5 · Idempotent consumers: the inbox](#services-resilience/h-idempotent-consumers-the-inbox) | Why every saga participant and every projection must be idempotent, and what goes wrong in a compensation that isn't |
| **Dead-letter queues and poison messages** (Ch 3, 9, 10) | [Messaging Ch 8 · What makes a message "poison"](#messaging-failures/h-what-makes-a-message-poison); [Messaging Ch 8 · Dead-letter queues: the lost-property office](#messaging-failures/h-dead-letter-queues-the-lost-property-office); [Messaging Ch 8 · The Service Bus DLQ drain and replay job](#messaging-failures/h-4-the-service-bus-dlq-drain-and-replay-job); [Services Ch 5 · Dead-letter queues: the hospital ward for messages](#services-resilience/h-dead-letter-queues-the-hospital-ward-for-messages) | What a dead-lettered saga step means for the business (a stuck credit hold), and where the quarantine pattern differs from a DLQ |
| **Idempotency keys** (Ch 3, 9, 10) | [Services Ch 5 · How an idempotency key works](#services-resilience/h-how-an-idempotency-key-works); [Messaging Ch 2 · The rules for idempotency keys](#messaging-delivery/h-the-rules-for-idempotency-keys); [Services interview · Q29 idempotency keys for a payments API](#services-interview-senior/h-q29-design-idempotency-keys-for-a-payments-api-that-must-handle-concurrent-duplicates) | Why retry with jitter and async request-reply are only safe on idempotent operations, and how a saga uses its own ID as the key for every PayRail call |
| **Correlation IDs and distributed tracing** (Ch 3, 7, 8, 9) | [Services Ch 4 · Correlation ID, trace ID, span ID, request ID](#services-observability/h-correlation-id-trace-id-span-id-request-id-untangling-the-words); [Services Ch 4 · W3C Trace Context: the passport stamp](#services-observability/h-w3c-trace-context-the-passport-stamp); [Services Ch 4 · Propagate context through Service Bus](#services-observability/h-step-4-propagate-context-through-service-bus); [Messaging Ch 2 · Correlation IDs and causation IDs across async boundaries](#messaging-delivery/h-correlation-ids-and-causation-ids-across-async-boundaries) | Why choreographed sagas become untraceable without causation IDs, and how gateways and sidecars should propagate context rather than invent it |
| **Event-driven messaging; Service Bus vs Event Grid vs Event Hubs** (Ch 2, 3, 4, 10) | [Services Ch 6 · Messages, events and commands](#services-messaging/h-messages-events-and-commands-three-kinds-of-letters); [Services Ch 6 · How to choose: the decision tree](#services-messaging/h-how-to-choose-the-decision-tree); [Messaging Ch 5 · Kafka vs Event Hubs vs Service Bus](#messaging-kafka/h-kafka-vs-event-hubs-vs-service-bus-when-to-choose-which); [Messaging Ch 7 · The five questions, in order](#messaging-choosing/h-the-five-questions-in-order) | When a domain event should stay in-process, when it should cross a broker, and why "event" in event sourcing is not the same thing as an integration event |
| **Ordering and sessions (sequential convoy)** (Ch 3, 4) | [Messaging Ch 4 · Sessions: a personal banker per customer](#messaging-service-bus/h-sessions-a-personal-banker-per-customer); [Messaging Ch 2 · Choose the smallest unit that needs ordering](#messaging-delivery/h-choose-the-smallest-unit-that-needs-ordering) | Why per-aggregate ordering is what event sourcing and projections need, and why global ordering is a trap |
| **Event schemas and versioning** (Ch 4, 13) | [Messaging Ch 10 · Versioning strategies](#messaging-schemas/h-versioning-strategies); [Messaging Ch 10 · The tolerant reader](#messaging-schemas/h-the-tolerant-reader); [Messaging Ch 10 · An upcaster chain](#messaging-schemas/h-4-an-upcaster-chain) | The "events are forever" cost of event sourcing, and why it's a boundary on where you should use it at all |
| **Claim check basics** (Ch 10) | [Messaging Ch 4 · Big messages: the claim-check pattern](#messaging-service-bus/h-big-messages-the-claim-check-pattern); [Messaging Ch 4 · Big payloads: the claim check](#messaging-service-bus/h-9-big-payloads-the-claim-check) | Claim check vs valet key, how it composes with quarantine and async request-reply, and who cleans up the blobs |

### Resilience and traffic control

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **Retries, backoff and jitter basics** (Ch 8, 9) | [System Design Ch 8 · Retries done right: backoff, jitter and budgets](#sd-resilience/h-retries-done-right-backoff-jitter-and-budgets); [Services Ch 5 · Retries done right](#services-resilience/h-retries-done-right); [Messaging Ch 8 · Retry budgets: the multiplication nobody does](#messaging-failures/h-retry-budgets-the-multiplication-nobody-does); [Services Ch 5 · Polly v8 resilience](#services-resilience/h-step-5-polly-v8-resilience-with-microsoft-extensions-http-resilience) | Where retries belong in a layered call chain, why a sidecar and a library must not both retry, and how retries combine with the circuit breaker and bulkhead in one pipeline |
| **Circuit breaker basics** (Ch 9) | [Services Ch 5 · Circuit breakers: the fuse box](#services-resilience/h-circuit-breakers-the-fuse-box); [System Design Ch 8 · Circuit breakers](#sd-resilience/h-circuit-breakers); [Messaging Ch 8 · Circuit breakers for consumers](#messaging-failures/h-circuit-breakers-for-consumers-pause-don-t-burn); [Services interview · Q30 tuning a circuit breaker](#services-interview-senior/h-q30-how-do-you-tune-a-circuit-breaker) | The boundary between circuit breaker, bulkhead and timeout; per-dependency vs per-tenant breakers; what the fallback should be for a B2B checkout |
| **Timeouts, bulkheads, load shedding** (Ch 9) | [System Design Ch 8 · Timeouts and deadline propagation](#sd-resilience/h-timeouts-and-deadline-propagation); [System Design Ch 8 · Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius); [System Design Ch 8 · Load shedding and admission control](#sd-resilience/h-load-shedding-and-admission-control); [Services Ch 11 · Graceful degradation](#services-scale/h-9-graceful-degradation-bend-don-t-break) | Thread-pool starvation as a design failure, and bulkheads as pools, queues, Container Apps and whole stamps |
| **Rate limiting and token buckets** (Ch 7, 12) | [System Design Ch 8 · Algorithm 1: Token bucket](#sd-resilience/h-algorithm-1-token-bucket); [System Design Ch 8 · Where to limit: three layers](#sd-resilience/h-where-to-limit-three-layers); [System Design Ch 8 · API Management policies](#sd-resilience/h-gateway-api-management-policies); [Services Ch 7 · Rate limiting: the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer) | Throttling as a tenant-fairness pattern (Trisha vs everyone else), and why it belongs at the gatekeeper rather than in every service |
| **Queue-based load levelling and competing consumers** (Ch 3, 10) | [Services Ch 11 · Queue-based load levelling](#services-scale/h-queue-based-load-levelling-the-restaurant-ticket-rail); [Messaging Ch 1 · Load levelling: the queue as a shock absorber](#messaging-why/h-load-levelling-the-queue-as-a-shock-absorber) | How async request-reply puts a queue behind a 202 response, and when load levelling is a bulkhead in disguise |
| **Health checks, liveness and readiness** (Ch 12) | [Services Ch 4 · Health checks, liveness vs readiness](#services-observability/h-step-9-health-checks-liveness-vs-readiness); [System Design Ch 2 · Health checks, draining and slow start](#sd-load-balancing/h-health-checks-draining-and-slow-start); [System Design Ch 2 · Readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down) | Health endpoint monitoring as a pattern with a boundary: what a stamp-level health signal means to Front Door, and why deep checks cascade |
| **Leader election** (Ch 3, 8) | [System Design Ch 9 · Leader election and split brain](#sd-coordination/h-part-c-leader-election-and-split-brain); [System Design Ch 9 · Leader election with a Blob lease](#sd-coordination/h-leader-election-with-a-blob-lease-plus-an-epoch-for-fencing) | Why a single outbox relay or saga timer needs one, and when a managed orchestrator removes the need |

### Data and consistency

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **Saga basics** (Ch 3) | [Services Ch 5 · The Saga pattern](#services-resilience/h-the-saga-pattern); [Messaging Ch 8 · Sagas: when one business action spans many services](#messaging-failures/h-sagas-when-one-business-action-spans-many-services); [Messaging Ch 8 · Choreography vs orchestration](#messaging-failures/h-choreography-vs-orchestration); [Services Ch 5 · The checkout saga with Durable Functions](#services-resilience/h-step-7-the-checkout-saga-with-durable-functions); [System Design Case 2 · The reserve, pay, confirm saga](#sd-case-flash-sale/h-deep-dive-4-payment-expiry-and-the-reserve-pay-confirm-saga) | Hard boundaries: pivot transactions, steps that can't be compensated, semantic locks for the missing isolation, and the exact point where choreography should become orchestration |
| **CQRS basics and read models** (Ch 4) | [Services Ch 3 · CQRS, explained simply](#services-data/h-cqrs-explained-simply); [Services Ch 3 · CQRS on Azure, end to end](#services-data/h-code-cqrs-on-azure-end-to-end); [Services Ch 3 · Querying across services: three patterns](#services-data/h-querying-across-services-three-patterns); [Services interview · Q24 when CQRS is worth it](#services-interview-senior/h-q24-what-is-cqrs-and-when-is-it-worth-it) | CQRS per bounded context rather than per system; CQRS without event sourcing; the "CQRS everywhere" anti-pattern |
| **Event sourcing basics** (Ch 4) | [Services Ch 3 · Event sourcing: storing the story, not just the ending](#services-data/h-event-sourcing-storing-the-story-not-just-the-ending) | Exactly where it pays (Himani's credit-limit ledger) and where it doesn't (catalogue admin screens), plus snapshots, upcasting and erasure |
| **Reporting without hurting checkout** (Ch 4) | [Services Ch 3 · Reporting and analytics without hurting checkout](#services-data/h-reporting-and-analytics-without-hurting-checkout); [Services interview · Q46 separating analytics from operational data](#services-interview-principal/h-q46-how-do-you-separate-analytics-from-operational-data-would-you-use-a-data-mesh) | Materialized views as a pattern with a staleness contract, and when a read replica is enough |
| **Caching** (Ch 4, 5, 7) | [System Design Ch 6 · The five caching patterns](#sd-caching/h-3-the-five-caching-patterns); [System Design Ch 6 · Invalidation: the hard part](#sd-caching/h-5-invalidation-the-hard-part); [Services Ch 3 · Caching](#services-data/h-caching-the-cheapest-speed-up-and-the-easiest-way-to-show-wrong-data); [System Design Ch 6 · Front Door caching](#sd-caching/h-front-door-caching-for-media-and-public-pages) | Cache-aside vs a materialized view vs static content hosting: which one owns freshness, and where each one stops |
| **Sharding and consistent hashing** (Ch 5) | [System Design Ch 4 · Choosing a shard key](#sd-replication-sharding/h-choosing-a-shard-key); [System Design Ch 4 · Consistent hashing, step by step](#sd-replication-sharding/h-consistent-hashing-step-by-step); [System Design Ch 4 · Hotspots and the celebrity problem](#sd-replication-sharding/h-hotspots-and-the-celebrity-problem); [System Design Ch 4 · Cross-shard queries and transactions](#sd-replication-sharding/h-cross-shard-queries-and-transactions); [Services Ch 3 · Designing the Cosmos DB partition key](#services-data/h-designing-the-cosmos-db-partition-key-the-decision-you-can-t-easily-undo) | The sharding vs partitioning vs index table boundary, hierarchical partition keys for a whale tenant, and the index table as the answer to Prerna's fan-out |
| **Database per service and the shared-database trap** (Ch 2, 3) | [Services Ch 3 · The shared-database trap](#services-data/h-the-shared-database-trap); [Services Ch 3 · Database per service vs schema per service vs shared database](#services-data/h-database-per-service-vs-schema-per-service-vs-shared-database) | Schema-per-module inside a modular monolith as the cheap first step, enforced by architecture tests |
| **Consistency models and Cosmos DB levels** (Ch 4, 11) | [System Design Ch 7 · PACELC](#sd-consistency/h-pacelc-the-trade-off-you-pay-every-single-day); [System Design Ch 7 · Cosmos DB's five consistency levels](#sd-consistency/h-cosmos-db-s-five-consistency-levels); [Services Ch 3 · Consistency: strong vs eventual](#services-data/h-consistency-strong-vs-eventual) | What each pattern costs in consistency, stated as a contract Lavanya can read |

### Decomposition and legacy

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **DDD and bounded contexts** (Ch 1, 2, 6) | [Services Ch 2 · Domain-Driven Design, made simple](#services-breaking-monolith/h-domain-driven-design-made-simple); [Services Ch 2 · Event storming](#services-breaking-monolith/h-event-storming-how-swiftbite-found-its-seams); [Services Ch 2 · Conway's Law](#services-breaking-monolith/h-conway-s-law-your-architecture-will-copy-your-org-chart); [Services interview · Q21 drawing service boundaries](#services-interview-senior/h-q21-how-do-you-decide-where-to-draw-service-boundaries) | The tactical building blocks (aggregates, value objects, domain events, repositories) with their boundaries, and context maps that tell you where an anti-corruption layer goes |
| **Modular monolith and architecture tests** (Ch 2) | [Services Ch 2 · The middle path: the modular monolith](#services-breaking-monolith/h-the-middle-path-the-modular-monolith); [Services Ch 2 · Build the modular monolith in .NET](#services-breaking-monolith/h-step-1-build-the-modular-monolith-in-net); [Services Ch 2 · Enforce the boundaries with architecture tests](#services-breaking-monolith/h-step-2-enforce-the-boundaries-with-architecture-tests) | The modular monolith as a pattern with its own hard boundary, and how hexagonal modules make later extraction cheap |
| **Strangler fig basics** (Ch 6) | [Services Ch 2 · The Strangler Fig pattern](#services-breaking-monolith/h-step-4-the-strangler-fig-pattern); [Services interview · Q22 a Strangler Fig migration](#services-interview-senior/h-q22-walk-me-through-executing-a-strangler-fig-migration) | Strangler fig vs branch by abstraction vs anti-corruption layer; strangling a system you don't own (LedgerPro); when the facade itself becomes the problem |
| **Distributed monolith** (Ch 2, 13) | [Services Ch 2 · The distributed monolith](#services-breaking-monolith/h-the-distributed-monolith-the-worst-of-both-worlds); [Services interview · Q41 diagnosing a distributed monolith](#services-interview-principal/h-q41-how-do-you-diagnose-a-distributed-monolith-and-when-would-you-merge-microservices-back-together) | The review-board checklist that catches it early, and the patterns that cause it when misapplied |
| **Legacy modernisation with agents** (Ch 6) | [Agentic SDLC Ch 13 · The legacy loop: comprehend, pin, change, verify](#agentic-legacy/h-the-legacy-loop-comprehend-pin-change-verify); [Agentic SDLC Ch 13 · Characterisation tests before any change](#agentic-legacy/h-step-2-characterisation-tests-before-any-change); [Agentic SDLC Ch 13 · Strangler-fig modernisation to modern .NET](#agentic-legacy/h-step-3-strangler-fig-modernisation-from-net-framework-4-8-to-modern-net) | Where agents fit inside a strangler or anti-corruption-layer migration, and which boundary decisions must stay with humans |

### Edge, platform and operations

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **API gateway, BFF, API Management and Front Door basics** (Ch 7, 12) | [Services Ch 7 · What a gateway does](#services-gateways/h-what-a-gateway-does); [Services Ch 7 · What a gateway must not do](#services-gateways/h-what-a-gateway-must-not-do); [Services Ch 7 · Backend for Frontend](#services-gateways/h-backend-for-frontend-a-concierge-for-each-kind-of-guest); [Services Ch 7 · Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk); [Services Ch 7 · Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins); [System Design Ch 2 · Gateways, meshes and BFFs](#sd-load-balancing/h-gateways-meshes-and-bffs) | Gateway routing vs aggregation vs offloading as three separate patterns with separate boundaries; BFF vs gateway vs mesh; the gatekeeper as a security pattern |
| **BFF in code, tokens and service mesh** (Ch 7, 8) | [Services Ch 7 · The Mobile BFF in code: YARP plus aggregation](#services-gateways/h-the-mobile-bff-in-code-yarp-plus-aggregation); [Services Ch 7 · Tokens in every service](#services-gateways/h-tokens-in-every-service); [Services Ch 7 · Do you need a service mesh?](#services-gateways/h-do-you-need-a-service-mesh) | Where JWT validation is offloaded and where it must still happen; sidecar vs mesh vs library |
| **BFF consumers: micro-frontends** (Ch 7) | [Angular Ch 15 · Monorepos and micro-frontends](#ng-micro-frontends/h-how-it-works-in-plain-english); [React Ch 17 · Architecture at scale and migrations](#react-architecture/h-how-it-works-in-plain-english) | Why one BFF per client experience, not per team or per screen |
| **Dapr and KEDA** (Ch 8) | [Messaging Ch 9 · Dapr: the universal travel adapter](#messaging-dapr-keda/h-dapr-the-universal-travel-adapter); [Messaging Ch 9 · When to use Dapr, and when not to](#messaging-dapr-keda/h-when-to-use-dapr-and-when-not-to); [Messaging Ch 9 · Dapr on Azure Container Apps](#messaging-dapr-keda/h-6-dapr-on-azure-container-apps); [Messaging Ch 9 · KEDA: a thermostat that reads the queue](#messaging-dapr-keda/h-keda-a-thermostat-that-reads-the-queue) | Dapr as one implementation of the sidecar pattern; sidecar vs ambassador vs library; scale-to-zero as part of compute resource consolidation |
| **Where services run** (Ch 8) | [Services Ch 8 · Azure Container Apps](#services-compute/h-3-azure-container-apps-the-serviced-apartment); [Services Ch 8 · The decision tree](#services-compute/h-the-decision-tree) | Consolidation as a pattern: which workloads may share a host and which must never |
| **Blue-green and canary deployments** (Ch 6, 11) | [Services Ch 9 · Blue-green](#services-deployments/h-strategy-3-blue-green); [Services Ch 9 · Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting); [Services Ch 9 · Feature flags](#services-deployments/h-strategy-5-feature-flags-the-remote-control-for-your-code); [Services interview · Q37 canary with automatic rollback](#services-interview-senior/h-q37-how-do-you-run-a-canary-release-with-automatic-rollback) | Stamps as the unit of rollout (one stamp at a time); branch by abstraction plus feature flags as the code-level twin of a canary |
| **Uploads to Blob Storage with SAS** (Ch 10, 12) | [System Design Ch 10 · Big files belong in blob storage, not in your API](#sd-data-pipelines/h-part-a-big-files-belong-in-blob-storage-not-in-your-api); [System Design Ch 10 · Issuing a user delegation SAS in C#](#sd-data-pipelines/h-issuing-a-user-delegation-sas-in-c); [System Design Ch 10 · Routing blob events to a queue](#sd-data-pipelines/h-routing-blob-events-to-a-queue) | The valet key as a named pattern with a boundary (scope, expiry, revocation), and how it composes with quarantine |
| **CDN and edge caching** (Ch 5) | [System Design Ch 1 · CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer); [System Design Ch 1 · Azure Front Door](#sd-networking/h-azure-front-door-standard-or-premium) | Static content hosting as a pattern: what may be public, what needs a valet key, and who invalidates |
| **Managed identity, Key Vault and zero trust** (Ch 8, 12) | [Services Ch 10 · A managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service); [Services Ch 10 · Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist); [Services Ch 10 · Zero trust in three principles](#services-security/h-zero-trust-in-three-principles) | External configuration store and gatekeeper as patterns; secrets loaded by a sidecar vs by the app |

### Global scale

| Pattern or topic in this track | Where it's covered in depth | What this track adds instead |
|---|---|---|
| **Multi-region and disaster recovery** (Ch 11) | [System Design Ch 11 · RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything); [System Design Ch 11 · The DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof); [System Design Ch 11 · Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree); [System Design Ch 11 · Cosmos DB multi-region writes](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution); [Services Ch 11 · Multi-region patterns, RTO and RPO](#services-scale/h-multi-region-patterns-rto-and-rpo) | Geode vs deployment stamps vs active-active as three different patterns with three different boundaries, and which NexusCommerce data may be written in two regions at once |
| **Multi-tenancy and cells** (Ch 11) | [Services interview · Q52 multi-tenancy patterns](#services-interview-principal/h-q52-swiftbite-wants-to-offer-a-white-label-ordering-platform-to-restaurant-chains-which-multi-tenancy-pattern-would-you-choose); [System Design interview · Q52 cell-based architecture](#sd-interview-tier3/h-q52-when-would-you-say-no-to-microservices-for-a-new-pulsestream-product-and-when-would-you-use-a-cell-based-architecture) | The noisy-neighbour crisis, tenant placement and moving a whale tenant between stamps |
| **Architecture governance** (Ch 13) | [Services interview · Q57 architecture review boards](#services-interview-principal/h-q57-how-do-you-run-architecture-decisions-across-many-teams-do-you-believe-in-architecture-review-boards) | The selection matrix and anti-pattern guide the NexusCommerce board actually uses |

> **Try this yourself:** Pick one row from these tables that matches a problem you have at work. Read the deep dive first, then the chapter here. Notice how the deep dive teaches you the **mechanism** and the chapter teaches you the **boundary**. You need both.

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The NexusCommerce story and cross-link map](#dp-story) | The premise, cast, crisis map, architecture evolution and every link out of this track (you are here) |
| — | [Pattern boundaries cheat sheet](#dp-cheatsheet) | Every pattern on one line, the pairs people confuse, decision trees and the anti-pattern list |
| 1 | [Layered vs hexagonal vs clean architecture](#dp-layered-hexagonal-clean) | Get pricing rules out of stored procedures and vendor SDKs, and into a core you can unit-test |
| 2 | [Modular monolith and DDD building blocks](#dp-modular-monolith-ddd) | Fourteen developers, one codebase, and boundaries that a build can enforce |
| 3 | [The saga pattern: choreography vs orchestration](#dp-saga) | Checkout across four domains without two-phase commit, and with compensations that work |
| 4 | [CQRS and event sourcing](#dp-cqrs-event-sourcing) | Separate reads from writes where it pays, and event-source only what deserves a history |
| 5 | [Sharding, index table and static content hosting](#dp-sharding-index-static) | Partition keys you can live with, an index for the queries they break, and files off the app servers |
| 6 | [Strangler fig, branch by abstraction and anti-corruption layer](#dp-strangler-acl) | Replace or contain LedgerPro without another nine-month rewrite |
| 7 | [API gateway, BFF, aggregation and offloading](#dp-gateway-bff) | One front door, one backend per client experience, and cross-cutting work done once |
| 8 | [Sidecar, ambassador and compute resource consolidation](#dp-sidecar-ambassador) | Shared runtime concerns across three languages, and forty idle containers turned into a few |
| 9 | [Circuit breaker, bulkhead, timeout and retry with jitter](#dp-resilience) | Survive a slow ShipWise without starving checkout or starting a retry storm |
| 10 | [Claim check, asynchronous request-reply and valet key](#dp-claim-check-async) | Big files, slow jobs and direct uploads, without timeouts or overloaded APIs |
| 11 | [Geode, deployment stamps and multi-region active-active](#dp-geode-stamps) | Three regions, isolated tenants and the honest cost of writing in two places at once |
| 12 | [Gatekeeper, federated identity, health endpoints and external configuration](#dp-ops-security) | Pass a large retailer's security audit: protected entry, corporate sign-in, health signals, central config, scanned uploads |
| 13 | [The architect's pattern selection matrix and anti-pattern guide](#dp-selection-matrix) | The review board: choosing, combining and retiring patterns on purpose |
| I | [Interview bank · Junior and mid-level](#dp-interview-junior) | Pattern fundamentals with model answers |
| II | [Interview bank · Senior](#dp-interview-senior) | Boundaries, trade-offs and compositions under pressure |
| III | [Interview bank · Principal and architect](#dp-interview-principal) | Selection, governance and whole-platform design rounds |

## Choose your reading path

Start from what you need this month:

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
| **A new architect** | This page → [1](#dp-layered-hexagonal-clean) → [2](#dp-modular-monolith-ddd) → [3](#dp-saga) → [4](#dp-cqrs-event-sourcing) → [6](#dp-strangler-acl) → [7](#dp-gateway-bff) → [9](#dp-resilience) → [cheat sheet](#dp-cheatsheet) → [13](#dp-selection-matrix), then the rest | Inside structure first, then the distributed patterns you'll meet in every design, then the synthesis. Read the deep dives when a callout catches your eye. |
| **Preparing for a design review** | [Cheat sheet](#dp-cheatsheet) → [13](#dp-selection-matrix) → the chapters for the patterns in your design → the cheat sheet's ten questions | You need boundaries and compositions fast. Read each relevant chapter's "Pattern boundaries", "How these patterns combine" and "Production guardrails" first. |
| **Preparing for an interview** | [Cheat sheet](#dp-cheatsheet) (boundary pairs) → [Junior bank](#dp-interview-junior) → [Senior bank](#dp-interview-senior) → [Principal bank](#dp-interview-principal), dipping into chapters when an answer feels thin | Interviewers probe the pairs people confuse: saga vs two-phase commit, CQRS vs event sourcing, gateway vs BFF. See the plan below. |
| **You've already done Services, Messaging or System Design** | [1](#dp-layered-hexagonal-clean) → [2](#dp-modular-monolith-ddd) → [6](#dp-strangler-acl) → [8](#dp-sidecar-ambassador) → [10](#dp-claim-check-async) → [11](#dp-geode-stamps) → [12](#dp-ops-security) → [13](#dp-selection-matrix), then the boundary sections of [3](#dp-saga), [4](#dp-cqrs-event-sourcing), [5](#dp-sharding-index-static), [7](#dp-gateway-bff) and [9](#dp-resilience) | These chapters cover what the other tracks don't: internal structure, legacy containment, sidecars, geodes, stamps and operational patterns. In the rest, skip the deep-dive callouts; you've read them. |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's one-line table | Explain "a pattern without a boundary is a fashion" with one example |
| 2 | Chapters 1 and 2 | Draw ports and adapters for PayRail from memory; name four meanings of "Customer" |
| 3 | Chapter 3 | Walk Trisha's half-failed checkout through an orchestrated saga, with compensations |
| 4 | Chapters 4 and 5 | Defend CQRS without event sourcing; design an index table for Prerna |
| 5 | Junior and mid-level bank | Answer every question in under two minutes |
| 6 | Chapters 6 and 7 | Explain strangler vs branch by abstraction vs ACL; gateway vs BFF vs mesh |
| 7 | Chapters 8, 9 and 10 | Draw the resilience pipeline order; claim check vs valet key |
| 8 | Senior bank | Time yourself: three minutes per answer, boundaries first |
| 9 | Chapters 11, 12 and 13 | Geode vs stamps vs active-active; your ten questions before any pattern |
| 10 | Principal bank | One full design round: NexusCommerce in three regions, from crisis to selection matrix |

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Pattern boundary** | The trigger, scope and breaking point of a pattern: when it applies, where, and where it stops working | Every chapter |
| **Ubiquitous language** | The shared vocabulary of the business, used identically in conversation and in code | [Ch 2](#dp-modular-monolith-ddd) |
| **Hexagonal architecture (ports and adapters)** | The domain core defines **ports** (interfaces); **adapters** plug the outside world (SQL, PayRail, HTTP) into them | [Ch 1](#dp-layered-hexagonal-clean) |
| **Clean architecture** | Concentric layers with one rule: source-code dependencies point only inwards, towards the business rules | [Ch 1](#dp-layered-hexagonal-clean) |
| **Onion architecture** | A close cousin of clean architecture, with the domain model at the centre and infrastructure on the outside | [Ch 1](#dp-layered-hexagonal-clean) |
| **Modular monolith** | One deployable application split into modules with strict, enforced boundaries | [Ch 2](#dp-modular-monolith-ddd) |
| **Bounded context** | The boundary inside which a word ("Customer", "order") has exactly one meaning | [Ch 2](#dp-modular-monolith-ddd) |
| **Aggregate** | A cluster of objects changed together in one transaction, guarded by one root that protects the rules | [Ch 2](#dp-modular-monolith-ddd) |
| **Value object** | An object defined by its values, not an identity, such as a Money amount or a volume tier | [Ch 2](#dp-modular-monolith-ddd) |
| **Domain event** | A record that something meaningful happened in the domain, such as "credit limit raised" | [Ch 2](#dp-modular-monolith-ddd) |
| **Saga** | A business transaction made of local transactions in several services, with compensating steps instead of a rollback | [Ch 3](#dp-saga) |
| **Choreography** | Services react to each other's events; there's no central coordinator | [Ch 3](#dp-saga) |
| **Orchestration** | One coordinator tells each service what to do next and tracks the state of the whole workflow | [Ch 3](#dp-saga) |
| **Compensating transaction** | A step that semantically undoes an earlier one, such as refunding a PayRail capture | [Ch 3](#dp-saga) |
| **Pivot transaction** | The go/no-go step in a saga; once it succeeds, the saga must run to completion | [Ch 3](#dp-saga) |
| **Two-phase commit (2PC)** | A protocol where a coordinator asks every participant to prepare, then commit, holding locks in between | [Ch 3](#dp-saga) |
| **CQRS** | Command Query Responsibility Segregation: separate models for changing data and for reading it | [Ch 4](#dp-cqrs-event-sourcing) |
| **Read model (projection)** | A copy of data shaped for one kind of query, kept up to date from the write side | [Ch 4](#dp-cqrs-event-sourcing) |
| **Event sourcing** | Storing every change as an immutable event and deriving current state by replaying them | [Ch 4](#dp-cqrs-event-sourcing) |
| **Materialized view** | A precomputed result of a query, stored so it can be read cheaply | [Ch 4](#dp-cqrs-event-sourcing) |
| **Shard key / partition key** | The field that decides which partition a record lives in | [Ch 5](#dp-sharding-index-static) |
| **Hierarchical partition key** | A Cosmos DB partition key with up to three levels, such as tenant then buyer, to spread a large tenant's data | [Ch 5](#dp-sharding-index-static) |
| **Index table** | A second copy of keys, organised by another field, so queries on that field don't fan out | [Ch 5](#dp-sharding-index-static) |
| **Strangler fig** | Replacing a legacy system piece by piece behind a routing facade until nothing is left | [Ch 6](#dp-strangler-acl) |
| **Branch by abstraction** | Replacing a component inside a codebase behind an abstraction, while the main branch keeps shipping | [Ch 6](#dp-strangler-acl) |
| **Anti-corruption layer (ACL)** | A translation layer that stops another system's model leaking into yours | [Ch 6](#dp-strangler-acl) |
| **API gateway** | One entry point for clients that routes, secures and limits requests to backend services | [Ch 7](#dp-gateway-bff) |
| **Backend for Frontend (BFF)** | A thin backend shaped for one client experience, such as the buyer mobile app | [Ch 7](#dp-gateway-bff) |
| **Sidecar** | A helper process deployed alongside each service instance, sharing its lifecycle | [Ch 8](#dp-sidecar-ambassador) |
| **Ambassador** | A sidecar specialised for outbound calls: retries, protocol translation, monitoring | [Ch 8](#dp-sidecar-ambassador) |
| **Circuit breaker** | Stops calling a failing dependency for a while, then tests it carefully before resuming | [Ch 9](#dp-resilience) |
| **Bulkhead** | Separate pools of resources so one failing dependency can't drain them all | [Ch 9](#dp-resilience) |
| **Jitter / retry storm** | Random spread added to retry delays / the self-inflicted overload when every caller retries at once | [Ch 9](#dp-resilience) |
| **Claim check** | Store a large payload elsewhere and send only a reference to it through the broker | [Ch 10](#dp-claim-check-async) |
| **Asynchronous request-reply** | Accept long work with a 202 and a status URL, instead of holding an HTTP request open | [Ch 10](#dp-claim-check-async) |
| **Valet key** | A limited, time-boxed token that lets a client use a resource directly, such as a user delegation SAS | [Ch 10](#dp-claim-check-async) |
| **Geode** | Many geographically spread nodes, each able to serve any user's request against shared data | [Ch 11](#dp-geode-stamps) |
| **Deployment stamp** | A complete, independent copy of the application serving a group of tenants | [Ch 11](#dp-geode-stamps) |
| **Noisy neighbour** | A tenant whose load degrades the service for every other tenant sharing its resources | [Ch 11](#dp-geode-stamps) |
| **Gatekeeper** | A dedicated host that checks and sanitises requests before they reach trusted services | [Ch 12](#dp-ops-security) |
| **Federated identity** | Users sign in with an identity provider they already have, such as their employer's | [Ch 12](#dp-ops-security) |
| **Quarantine** | Holding external assets apart until they've been validated or scanned | [Ch 12](#dp-ops-security) |
| **Distributed monolith** | Services that must change and deploy together: the costs of both worlds, the benefits of neither | [Ch 13](#dp-selection-matrix) |
| **Event spaghetti** | A choreography so tangled that nobody can say what happens after an event is published | [Ch 13](#dp-selection-matrix) |

## A promise before you begin

This track rarely says "always" or "never". Every pattern here is a trade, and the trade changes with the size of the team, the shape of the data and the cost of being wrong. NexusCommerce gets some decisions wrong, and reverses them in public. That's not a flaw in the story. It's the most realistic part of it.

The goal isn't to memorise forty patterns. It's to look at a design and ask, for each box on it: what crisis put this here, where does it stop, and what would happen if we took it away?

Back to month 2. A stored procedure, a vendor SDK in 40 files, and three lines on a whiteboard. Let's go and honour the first one.

**Next:** [Chapter 1 · Layered vs hexagonal vs clean architecture](#dp-layered-hexagonal-clean)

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
