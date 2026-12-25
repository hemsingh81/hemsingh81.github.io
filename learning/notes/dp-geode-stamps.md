---
title: Chapter 11 · Geode, deployment stamps and multi-region active-active
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce stops one giant tenant slowing everyone, survives the loss of a whole region and keeps EU data in the EU. It copies its stack into deployment stamps, serves the global catalogue from geodes, and runs active-active without losing writes.
---

Monday, nine o'clock. The biggest customer has the best morning of the year. At the same time, a small paint supplier looks at a phone that loads one page for 14 seconds, and then gives up. After this chapter, you can decide which customers share a copy of your system. You also know which data goes into every copy, and what an extra copy really buys.

## Learning objectives

After reading this page, you'll be able to:

- Tell a deployment stamp apart from a geode
- Decide which data to split and which to copy
- Keep data in the right region by where you place it
- Explain how multi-region writes can lose data
- Weigh the cost of each copy against what it gives you

## In short

Sometimes one shared deployment (one running copy of your system) cannot grow, isolate or survive any more. Then you stop making it bigger and start making **copies**.

- A **deployment stamp** is a complete copy of your stack (all your services and data stores). It serves a known set of tenants (customer organisations).
- A **geode** is a copy that can serve *anyone*, anywhere, because the data it needs is replicated (copied) everywhere.
- **Multi-region active-active** means every region takes live traffic. Then you must decide, for each type of data, who may write and what happens when two places write at once.

This chapter teaches all three and where each one stops working. It also shows how NexusCommerce combines them: **stamps for tenant data, geodes for shared read data, and crossed stamp pairs for survival**.

> **Related tracks:** [Azure Infrastructure: Ch 7 · Availability zones, BCDR and composite SLAs](#az-bcdr); [Observability and SRE: Ch 9 · Blameless postmortems and chaos engineering](#sre-postmortems-chaos).

## Words you need

| Word | Simple meaning |
|---|---|
| Tenant | A customer organisation, such as a buyer or supplier company |
| Stamp | A complete copy of the system for a group of tenants |
| Region | One Azure location, with its own data centres |
| Latency | How long a reply takes |
| Blast radius | How many users one failure affects |
| Residency | The rule about where data must be stored |
| Noisy neighbour | One tenant using so much that others get slow |
| Control plane | The part that manages the system |
| Data plane | The part that does the actual work |
| Replication | Copying data to other places |
| Failover | Moving traffic to another region after a failure |
| RPO | How much recent data you can afford to lose |
| RTO | How long you can afford to be down |
| Front Door | The Azure global entry point that routes users |

## The architectural crisis

The platform has grown for years in one place. While you read, look for the things that all customers share.

**Year 4.** NexusCommerce is a success, and the success has shown its limits.

The platform runs as about a dozen healthy services on Container Apps, with sagas, CQRS read models and Service Bus messaging. It is all in **one Azure region in the UK**. A pilot-light copy (a small standby copy) is in the paired region.

It serves **2,600 buyers** and **940 suppliers**. Every buyer shares the same Cosmos DB account, Service Bus namespace and Container Apps environment. This includes a two-store garden centre and Mary's national hardware chain.

"All of them in one house," Rohan says. "Is that a problem?"

"Not on a Tuesday," Kiran answers.

Then three things happen in three months.

```mermaid
timeline
  title Year 4 at NexusCommerce
  Month 1 : A German buying group signs, 480 stores : An Australian chain signs, 210 stores
  Month 2 : Mary's Spring Restock promotion : Every other buyer slows to a crawl
  Month 3 : The home region has a major outage : Everyone is down for 3 hours 40 minutes
  Month 4 : Multi-region writes switched on in a hurry : Order amendments vanish and credit is overcommitted
```

### Month 2, Monday, 08:58: the noisy neighbour

Mary's chain starts **Spring Restock**: 600 stores order new garden stock at the same time. At **09:00:00** their ERP (business system) opens 600 connections at once and starts sending replenishment orders.

- **09:02** The shared `orders` container uses 100% of its provisioned throughput (the capacity it has paid for). Cosmos DB starts answering `429 Too Many Requests`.
- **09:04** The pricing service waits behind contract-price calculations for 46,000 SKUs (products). Its p95 latency (95 out of 100 requests are faster) goes from 180 ms to 6.8 s.
- **09:06** Geeta runs a small paint supplier. She opens her order inbox on her phone. It takes **14 seconds** to load, then times out.
- **09:11** A two-store garden centre in the north tries to check out three times and gives up.
- **09:20** Kiran, SRE and platform lead, checks the gateway. The per-tenant throttling (request limit) from [Chapter 12](#dp-ops-security) works perfectly: Mary's chain is inside its contract limit of **400 requests per second**.

That is the uncomfortable part. Nothing was broken. Mary's traffic was real, in the contract and paid for. It was just enough to use **70% of the shared database** alone.

> **Aha!** Throttling can stop a tenant taking *more than its share*. It cannot give every other tenant *their own engine*. Sometimes one tenant's *normal* peak is a big part of the shared capacity. Then throttling is not enough and you need isolation (separation).

At 09:31 Mary sends a message to Divya, head of product: *"We pay for the enterprise plan. Why are my store managers watching spinners?"* By 10:00, three small buyers have asked support if NexusCommerce is "the platform that goes slow on Mondays".

### Month 3, Thursday, 14:12: the region goes dark

The home region has a major network incident. Azure's status page confirms it within minutes. The pilot light in the paired region was meant to take over. It took **2 hours 10 minutes**. There were three problems:

- a request for more vCPU quota (allowed processor cores);
- a Key Vault secret that existed only in the home region;
- a DNS record that nobody had tested.

Total downtime was **3 hours 40 minutes**, for **every** buyer, including the German group that signed seven weeks earlier.

Seema, the CFO, writes one line on the incident review: *"One region, one bad afternoon, every customer. Explain that to the German group's lawyers."*

### Month 4: active-active in a hurry

The outage hurt Amit's Orders team, so they act fast. They switch on **Cosmos DB multi-region writes** for the `orders` container across the UK and West Europe. They set Front Door to latency-based routing (send users to the fastest region). "Now we're active-active," someone says at stand-up. Within nine days:

- **Tuesday 11:42:07.310** Mary's head office ERP runs in a cloud region in the Netherlands, so it goes to West Europe. It changes order `PO-77120` from **40 to 400 pallets** of compost.
- **Tuesday 11:42:07.590** A store manager in Manchester goes to the UK region. He changes the delivery date on the **same order**.
- Both regions accept the write. Both copy it to the other. **Last-writer-wins** (the latest write replaces the others) keeps the store manager's document, which still says **40 pallets**. The quantity change disappears with no warning. 360 pallets are never sent, in the middle of a promotion.
- The same week: there are two credit reservations for Mary's chain, one in each region. Both read **52,000** of available credit and both reserve **45,000**. The chain has now used **38,000** more than it should.
- The same week: the German group's data protection officer asks why their order history is copied to a UK region. Their contract says EU only.

Divya does not shout. "A credit limit is a promise to a finance director. It can't be *eventually* anything."

### The whiteboard

Vikram, the CTO, brings everyone together. "Three crises, one root cause: we built one big shared everything. I will not approve a rewrite. I want a unit we can copy, and a way to move tenants into it one at a time."

Kiran agrees. "Give me a template and a registry (a list), and I'll stamp them out."

Seema asks: "Before anyone copies anything: what does each copy cost, and what does it buy?"

You draw three boxes:

| Problem | Pattern | What it buys |
|---|---|---|
| Mary slows everyone. A bad release hits everyone. EU data must stay in the EU. | **Deployment Stamps** | Separation, a limited blast radius, and residency by choosing where each tenant goes |
| Australian buyers wait 1.2 s for a catalogue search served from the UK | **Geode** | Any nearby node (copy) can answer catalogue reads |
| A region outage takes everyone down. Writes conflict between regions. | **Multi-region active-active**, decided for each data type | Survival without losing writes or breaking promises |

> 🔗 **Deep dive:** You can read about the physics and theory behind multi-region (RPO, RTO, the DR ladder, CRDTs, version vectors). See [System Design · Ch 11 · Multi-region and disaster recovery — The core mechanism in plain English](#sd-multi-region/h-the-core-mechanism-in-plain-english). This chapter assumes you know them. It focuses on the **patterns** and how they **work together**.

## Pattern: Deployment Stamps

A **stamp** is a complete copy of the app that serves its own group of customers. When one stamp is full, you add another from the same template.

### The core mechanics

**In plain English:** a **deployment stamp** is also called a **scale unit** or a **cell**. It is a complete, independent copy of your application stack: compute, databases, queues, caches, secrets and monitoring. Each stamp serves a fixed group of **tenants**. A tenant is a customer organisation, here a buyer or supplier company. To grow, you do not make the one stack bigger. You **add another stamp**.

"So we split the services into smaller ones again?" Rohan asks.

"No," Kiran says. "We build the whole house a second time, with its own kitchen and its own front door."

Above the stamps sits a small **control plane**: the part that *manages* stamps and does not serve business requests. Its centre is a **stamp registry**, a list of which tenant lives in which stamp. The stamps themselves are the **data plane**: they do the actual work.

**The everyday analogy: a restaurant chain.** A chain does not build one huge kitchen for the whole country. It opens branches. Every branch has its own cooks, fridge and ovens, built from the same plan. A party of 200 guests in one branch does not slow dinner in the others. Head office keeps two things: the **plan** (your Bicep templates) and the **address book** (which customers belong to which branch). When a branch is full, head office opens a new one. It does not squeeze more tables into the old one.

The algorithm (the steps), one by one:

1. **Define the stamp.** Write one template for everything a group of tenants needs. Load-test one stamp to find its **red line**: the load where latency breaks your SLO (service level objective, your speed target).
2. **Define capacity in tenant units.** Turn each tenant's expected peak into a number of "units", so you can add them up.
3. **Build the control plane.** It needs a stamp registry (tenant → stamp, stamp → region, capacity, status), a provisioning (creation) pipeline, and routing settings.
4. **Place tenants.** When a tenant joins, a **placement policy** picks a stamp. First the right geography (residency), then the right tier (shared or dedicated), then the stamp with the most free room.
5. **Route requests.** Every request carries the tenant's identity. The edge (entry point) finds the stamp and sends the request there.
6. **Close full stamps.** When a stamp passes a limit (say 70% of capacity), stop adding new tenants to it. Create a new stamp from the same template.
7. **Deploy in waves.** Release every change one stamp group at a time: an internal canary (test) stamp first, then a small one, then the rest.
8. **Rebalance rarely.** Move a tenant between stamps only with a practised migration runbook (step-by-step guide).
9. **Retire cleanly.** Empty a stamp by moving its tenants out, then delete it.

This is how NexusCommerce's stamps look at the end of year 4:

```mermaid
flowchart TB
  U["Users<br/>buyers, suppliers, ERPs"] --> FD["Azure Front Door<br/>one global entry, WAF"]
  subgraph CP["Control plane, global"]
    REG["Stamp registry<br/>Cosmos DB, read in every region"]
    PROV["Provisioning pipeline<br/>one Bicep template"]
  end
  subgraph S1["Stamp uk-1 · pooled"]
    A1["Container Apps<br/>orders, pricing, credit"] --> D1["Cosmos DB<br/>tenant data"]
  end
  subgraph S2["Stamp eu-1 · pooled, EU only"]
    A2["Container Apps<br/>same images"] --> D2["Cosmos DB<br/>EU tenant data"]
  end
  subgraph S3["Stamp uk-ent-1 · dedicated"]
    A3["Container Apps<br/>Mary's chain only"] --> D3["Cosmos DB<br/>one tenant"]
  end
  FD --> A1
  FD --> A2
  FD --> A3
  FD -.->|"discovery lookups"| REG
  PROV -.->|"deploys in waves"| S1
```

There are three kinds of stamp in that picture. Each one answers a different crisis:

| Stamp kind | Who lives there | Why | NexusCommerce example |
|---|---|---|---|
| **Pooled** (shared) | Many small and medium tenants | Cheap per tenant. Good enough separation from *other stamps*. | `uk-1`, `uk-2`: about 300 buyers each |
| **Dedicated** (one tenant only) | One very large or very demanding tenant | Their peak cannot hurt anyone else, and they can have their own maintenance time | `uk-ent-1`: Mary's chain |
| **Geography-bound** | Tenants whose contracts require a data location | Residency by **placement**: the data is put there and never needs to leave | `eu-1`: the German buying group and other EU buyers |

A stamp has its own life cycle. Kiran's team tracks every stamp through these states in the registry:

```mermaid
stateDiagram-v2
  [*] --> Provisioning
  Provisioning --> Validating: Bicep deployment succeeded
  Validating --> Provisioning: smoke or load test failed
  Validating --> Open: smoke and load tests pass
  Open --> Closed: usage above 70 percent of capacity
  Closed --> Open: tenants moved out, headroom back
  Open --> Degraded: health below SLO
  Degraded --> Open: recovered
  Closed --> Draining: retirement approved
  Draining --> Retired: last tenant migrated out
  Retired --> [*]
```

> **Aha!** A stamp is a **bulkhead for the whole infrastructure**. A bulkhead is a wall that stops one failure from spreading. A bulkhead inside a service separates thread pools. A stamp separates *everything*: database throughput, queues, releases, even the region. The Monday 09:00 problem simply cannot cross from one stamp to another.

> 🔗 **Deep dive:** To learn the bulkhead idea itself, see [System Design · Ch 8 · Rate limiting and fault tolerance — Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius). In this track, see [Chapter 9](#dp-resilience).

**Blast radius, in numbers.** With one shared deployment, a bad release or a broken setting hits **100%** of tenants. Now take eight stamps and a wave plan of *canary stamp → 1 stamp → 3 stamps → the rest*.

A bad release caught in the first wave reaches only the internal canary plus about **3%** of tenants.

"So 97 of 100 customers don't even phone us that day?" Seema asks.

"They don't know that it's a bad day," Kiran says. That sentence wins the budget.

> **Watch out!** Stamps do not make your releases safer *by themselves*. They are safer only if you really release in waves, watch the health of each wave, and stop when it is bad. A pipeline that releases to all eight stamps at once has eight stamps and a blast radius of 100%.

> 🔗 **Deep dive:** To learn about canary-style releases and automatic rollback (going back), see [Services · Ch 9 · Zero-downtime deployments — Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting). Stamps give you a natural *unit* for a canary.

**A related idea to know: shuffle sharding.** With plain stamps, every tenant in `uk-1` suffers together. Shuffle sharding gives each tenant a *random set* of, say, 2 workers out of 8. Two tenants rarely share both workers.

So one tenant that causes trouble rarely hurts others completely. It is an advanced isolation method, described publicly in the AWS Builders' Library. NexusCommerce does not need it yet.

Dedicated stamps for its few very large tenants are simpler.

### Pattern boundaries

**When to use it**: the exact signs in your architecture:

- One deployment is reaching a **hard limit** that you cannot raise: a quota per account, namespace or subscription, or a database's maximum throughput.
- A **single tenant's normal peak** is a large part of the shared capacity (as a rough rule, more than 10–20%). This is the noisy neighbour sign.
- **Data residency** requires tenants' data to stay in certain countries or areas.
- You need to **limit the blast radius** of releases, setting changes and failures to a part of your customers.
- Large customers require **separation** in their contract: their own infrastructure, their own maintenance times, their own encryption keys.
- You need growth that you can predict: "one more stamp per 300 buyers" is a plan a CFO can understand.

**When NOT to use it**: over-engineering traps (building more than you need):

- **Few tenants, far from any limit.** Twenty buyers on one healthy stack need per-tenant request limits and partitioning (splitting data), not many copies.
- **The work cannot be split by tenant.** Some systems need everyone's data for every request (a global marketplace search, a social network). Stamps would break the data into pieces, and every query would have to ask all stamps.
- **No automation.** Without infrastructure as code and a release pipeline, stamps become **snowflakes**: eight slightly different environments, each with its own surprises. That is worse than one.
- **Products with one tenant.** There is nothing to split.
- **As a first answer to slowness.** Measure first (profile). At small scale, most "we need stamps" talk is really "we need an index".

**Hard limits and trade-offs:**

| Boundary | What breaks | What NexusCommerce does |
|---|---|---|
| **Stamp count against running cost** | Every stamp has a fixed basic cost: minimum replicas, a database, a namespace, monitoring, alerts and on-call work. 40 nearly empty stamps cost a fortune. | Shared stamps sized for \~300 buyers. Dedicated stamps only above a limit of revenue and load. |
| **Queries across stamps** | Geeta sells to buyers in six stamps. "All my orders" now means asking six stamps. | A supplier read model, fed by events from every stamp ([Chapter 4](#dp-cqrs-event-sourcing)), stored per geography for residency |
| **Shared global services** | Identity, the stamp registry and the catalogue are shared by every stamp. If they fail, *all* stamps fail: a hidden single point of failure. | The data plane must keep working when the control plane is down (see below) |
| **Moving a tenant** | It is a live data migration with a pause on writes | Rare, practised, follows a runbook, never automatic |
| **Different versions** | During a wave release, stamps run different versions. Shared contracts (events, the registry API) must work with all of them. | Backwards-compatible contracts. Expand-then-contract schema changes (add the new, then remove the old). |
| **Capacity planning** | Stamps fill unevenly. A stamp that is "full" at 70% looks wasteful. | Accept the spare room: it takes in a tenant's promotion |

> **Boundary check:** stamps protect tenants **from each other**. They do nothing for a tenant whose own load is more than one stamp can take. That tenant needs more copies of services *inside* its stamp, or a stamp that is split inside ([Chapter 5](#dp-sharding-index-static)).

**The rule that makes stamps work: static stability.** This means the data plane keeps serving when the control plane is down.

- The stamp registry, the creation pipeline or the global dashboard may disappear.
- Every stamp still serves its current tenants.
- For a while you cannot *add* or *move* tenants. You can still *take orders*.

For example, the registry is down on a Monday at 09:00. Mary's stores order as usual. Only the buyer who signed yesterday has to wait.

NexusCommerce does this by giving every stamp a **local copy** of its own tenant placements. The copy is kept up to date from the registry's change feed (a stream of changes).

> **Watch out!** The most common stamp failure is not a stamp. It is the thing that **all** stamps silently depend on: shared identity settings, a global cache, one certificate, a shared App Configuration store. Draw every arrow that leaves a stamp. Each one can cause "everyone is down".

### Monolith vs distributed

You can use the stamp *idea* long before you have many stamps. Inside one deployment, "logical cells" (separation in software only) give you some of the protection at a much lower cost:

| Concern | Inside one deployment ("logical cells") | Deployment stamps ("physical cells") |
|---|---|---|
| **Unit of separation** | A tenant partition key, per-tenant limits, per-tenant queues | The whole stack |
| **Noisy neighbour** | Request limits plus split throughput. Tenants still share CPU and the database. | Full: separate compute and data |
| **Blast radius of a bad release** | 100% of tenants | One stamp per wave |
| **Residency** | One region for everyone | A stamp per geography |
| **Cost** | Lowest | A basic cost per stamp |
| **Operations** | One thing to run | Many things to manage |
| **Queries across tenants** | Easy | Needs a global read model |
| **NexusCommerce stage** | Years 1–3 | Year 4 onwards |

The usual growth path looks like this:

```mermaid
flowchart LR
  subgraph L["Years 1 to 3 · one deployment"]
    LT["Tenant id on every record<br/>per-tenant throttling"] --> LP["Partition by tenant<br/>per-tenant queues"]
  end
  subgraph P["Year 4 · stamps"]
    PS["Pooled stamps<br/>for most tenants"] --> PD["Dedicated stamps<br/>for the whales"]
  end
  LP -->|"one tenant's peak exceeds<br/>what sharing can absorb"| PS
```

> **Aha!** Suppose years 1–3 put a tenant ID on every record, every message and every log line. Then moving to stamps in year 4 is a *migration* (a move). Without it, it is a *rewrite*. For example, you'd have to ask of every old order: whose is it? Vikram's "no big-bang rewrites" rule paid off here.

### Azure and C# implementation

**The algorithm in simple words, for NexusCommerce:**

1. Keep one **Bicep template** for a stamp: a Container Apps environment, the service apps, a Cosmos DB account, a Service Bus namespace, a Key Vault, Application Insights.
2. Run the template once for each stamp, each into its own resource group (or subscription, to separate limits).
3. Keep the **stamp registry** in a small global Cosmos DB account that every region can read.
4. When a tenant joins, run the **placement policy** and save the tenant's placement.
5. Clients call a **discovery endpoint** once to learn their stamp code. Front Door caches the answer at the edge.
6. Clients call `/s/{stamp}/api/...`. A **Front Door rule set** sends each stamp prefix to that stamp's origin group (its set of servers).
7. Inside the stamp, a **guard** checks that the signed-in tenant really lives here, using the stamp's local copy of its placements. If not, it answers `421 Misdirected Request` and the client runs discovery again.

**Three ways to send a tenant to its stamp.** Choose carefully:

| Option | How it works | Strength | Where it breaks |
|---|---|---|---|
| **1. Hostname per stamp** | `uk-1.api.nexuscommerce.example`. Clients learn their host name at sign-in. | Front Door routes by host name with no lookup at all | Clients save host names in code. When a tenant moves, every client must discover again. |
| **2. Path or header with Front Door rules** | `/s/eu-1/...` or a header. One rule per **stamp** changes the origin group. | No extra network step. The number of rules grows with stamps, not tenants. | The number of rules is limited (check the current Front Door limits), so never write one rule per *tenant*. The hint comes from the client, so the stamp must check it. |
| **3. A routing service** | A small reverse proxy (a go-between server) looks up tenant → stamp for each request | Clients know nothing about stamps. Moves are invisible to them. | An extra network step, and a global part that **you** must keep running in every region |

NexusCommerce chooses **option 2**, with discovery cached at the edge. These are one buyer's first two calls of the day:

> **Why Front Door, and not Traffic Manager?** The stamp stands in the path: `/s/eu-1/`. Front Door reads the path and picks the servers. Traffic Manager only answers DNS, so it never sees a path. It's cheap and works for any protocol, but a switch waits until the old address ends in each client. **I'd change when** each stamp has its own host name and the traffic isn't HTTP. [Duel in detail](#why-network/h-front-door-or-traffic-manager)

```mermaid
sequenceDiagram
  participant B as Buyer web app
  participant FD as Front Door
  participant DS as Discovery API
  participant REG as Stamp registry
  participant ST as Stamp eu-1
  B->>FD: GET /discovery/tenants/t-4821
  FD->>DS: Cache miss, forward to the nearest region
  DS->>REG: Look up tenant t-4821
  REG-->>DS: Stamp eu-1 in West Europe
  DS-->>FD: 200 with Cache-Control max-age 300
  FD-->>B: stamp eu-1, cached at this edge for 5 minutes
  B->>FD: POST /s/eu-1/api/orders
  FD->>ST: Rule set sends the eu-1 prefix to origin group eu-1
  ST->>ST: Guard checks that t-4821 lives in eu-1
  ST-->>B: 201 Created
```

**The registry's data model.** It is small, simple and very important:

```mermaid
erDiagram
  REGION ||--o{ STAMP : hosts
  STAMP ||--o{ PLACEMENT : contains
  TENANT ||--|| PLACEMENT : "is placed by"
  TENANT ||--o{ MIGRATION : "may undergo"
  REGION {
    string regionName PK
    string geography
    string partnerRegion
  }
  STAMP {
    string stampCode PK
    string regionName FK
    string kind
    string status
    int capacityUnits
    int usedUnits
  }
  TENANT {
    string tenantId PK
    string tier
    string residency
  }
  PLACEMENT {
    string tenantId PK
    string stampCode FK
    int units
    long version
  }
  MIGRATION {
    string migrationId PK
    string fromStamp
    string toStamp
    string state
  }
```

**The model in C#.**

`StampRegistry/Model.cs`

```csharp
namespace NexusCommerce.StampRegistry;

public enum TenantTier { Standard, Enterprise }
public enum StampKind { Pooled, Dedicated }
public enum StampStatus { Provisioning, Validating, Open, Closed, Degraded, Draining, Retired }

public sealed record Stamp(
    string StampCode,
    string Region,
    string Geography,          // "UK", "EU", "APAC": the residency boundary
    StampKind Kind,
    StampStatus Status,
    int CapacityUnits,         // measured by load-testing this stamp's template
    int UsedUnits)
{
    public double Utilisation => (double)UsedUnits / CapacityUnits;
}

public sealed record TenantPlacement(
    string TenantId,
    string StampCode,
    string Geography,
    TenantTier Tier,
    int Units,
    long Version);              // bumped on every move, so caches can tell old from new

public sealed record PlacementRequest(
    string TenantId,
    string Geography,
    TenantTier Tier,
    int EstimatedUnits,
    bool WantsDedicated);
```

**The placement policy.** First residency, then tier, then spare room:

`StampRegistry/PlacementPolicy.cs`

```csharp
namespace NexusCommerce.StampRegistry;

public sealed class PlacementPolicy(IStampRepository stamps, ILogger<PlacementPolicy> log)
{
    private const double CloseThreshold = 0.70;   // leave room for a tenant's promotion day

    public async Task<Stamp> ChooseAsync(PlacementRequest request, CancellationToken ct)
    {
        // 1. Residency is not a preference. Only stamps inside the tenant's geography are candidates.
        IReadOnlyList<Stamp> candidates = await stamps.ListByGeographyAsync(request.Geography, ct);

        // 2. Whales get their own stamp. Provisioning is a pipeline run, not an inline call.
        if (request.Tier == TenantTier.Enterprise && request.WantsDedicated)
            return await stamps.RequestDedicatedStampAsync(request, ct);

        // 3. Pooled: the open stamp with the most headroom that can absorb this tenant.
        Stamp? chosen = candidates
            .Where(s => s.Kind == StampKind.Pooled && s.Status == StampStatus.Open)
            .Where(s => s.UsedUnits + request.EstimatedUnits <= s.CapacityUnits * CloseThreshold)
            .OrderBy(s => s.Utilisation)
            .FirstOrDefault();

        if (chosen is null)
        {
            log.LogWarning("No pooled capacity in {Geography}; a new stamp is needed", request.Geography);
            throw new NoStampCapacityException(request.Geography);   // pages Kiran's team, not the buyer
        }

        return chosen;
    }
}
```

**The discovery endpoint, cached at the edge.** The reply contains nothing secret: only a stamp code. So it is safe for Front Door to cache it publicly for a few minutes.

`StampRegistry/DiscoveryEndpoints.cs`

```csharp
using Microsoft.Extensions.Caching.Hybrid;

namespace NexusCommerce.StampRegistry;

public static class DiscoveryEndpoints
{
    public static void MapDiscovery(this WebApplication app)
    {
        app.MapGet("/discovery/tenants/{tenantId}", async (
                string tenantId, IPlacementLookup lookup, HttpContext http, CancellationToken ct) =>
            {
                TenantPlacement? placement = await lookup.FindAsync(tenantId, ct);
                if (placement is null) return Results.NotFound();

                // Front Door and browsers may cache this for 5 minutes.
                // A tenant move purges this path at the edge as part of the runbook.
                http.Response.Headers.CacheControl = "public, max-age=300";
                return Results.Ok(new
                {
                    stamp = placement.StampCode,
                    apiBase = $"/s/{placement.StampCode}/api",
                    version = placement.Version
                });
            })
            .RequireRateLimiting("discovery");   // cheap to call, so cap it per client
    }
}

public sealed class PlacementLookup(HybridCache cache, PlacementStore store) : IPlacementLookup
{
    public async Task<TenantPlacement?> FindAsync(string tenantId, CancellationToken ct) =>
        await cache.GetOrCreateAsync(
            $"placement:{tenantId}",
            async token => await store.ReadAsync(tenantId, token),   // a Cosmos DB point read
            new HybridCacheEntryOptions
            {
                Expiration = TimeSpan.FromMinutes(5),
                LocalCacheExpiration = TimeSpan.FromMinutes(1)
            },
            cancellationToken: ct);
}
```

*(This shows only the outline: check the `HybridCache` API for your .NET version. It comes in the `Microsoft.Extensions.Caching.Hybrid` package.)*

**The stamp guard.** Never trust a routing hint to decide permission. The path says `eu-1`. The guard checks that the tenant in the *token* really lives in `eu-1`. It uses the stamp's **local** placement copy, so it keeps working if the global registry is down (static stability):

`Stamp.Api/TenantStampGuard.cs`

```csharp
namespace NexusCommerce.Stamp.Api;

public sealed class TenantStampGuard(RequestDelegate next, ILocalPlacements placements, StampIdentity self)
{
    public async Task InvokeAsync(HttpContext ctx)
    {
        // nc_tenant is added by the claims transformation from Chapter 12 (federated identity).
        string? tenantId = ctx.User.FindFirst("nc_tenant")?.Value;
        if (tenantId is null)
        {
            await next(ctx);            // anonymous or health endpoints: authorisation handles them
            return;
        }

        TenantPlacement? placement = await placements.FindAsync(tenantId, ctx.RequestAborted);
        if (placement?.StampCode == self.StampCode)
        {
            await next(ctx);
            return;
        }

        // Wrong stamp: the tenant was moved, or the client is stale or lying.
        ctx.Response.StatusCode = StatusCodes.Status421MisdirectedRequest;
        ctx.Response.Headers["x-nc-rediscover"] = "true";
        await ctx.Response.WriteAsJsonAsync(new { error = "tenant_not_in_this_stamp" }, ctx.RequestAborted);
    }
}
```

> **Try this yourself:** Write an integration test. It signs in as a tenant placed in `uk-1` and calls `/s/eu-1/api/orders`. You should get `421`, never data. Then stop the global registry container and run the normal path again. It must still pass. That proves static stability in CI (your automatic build and test).

**The stamp template in Bicep.** One module, run once for each stamp. *This shows only the outline: check API versions and required properties before using it. For example, zone redundancy needs an environment connected to a VNet (private network).*

`infra/main.bicep`

```bicep
targetScope = 'subscription'

@description('One entry per stamp. Adding a stamp is a pull request to this list.')
param stamps array = [
  { code: 'uk-1',     region: 'uksouth',       kind: 'pooled',    maxReplicas: 30 }
  { code: 'uk-2',     region: 'uksouth',       kind: 'pooled',    maxReplicas: 30 }
  { code: 'uk-ent-1', region: 'uksouth',       kind: 'dedicated', maxReplicas: 60 }
  { code: 'eu-1',     region: 'westeurope',    kind: 'pooled',    maxReplicas: 30 }
  { code: 'apac-1',   region: 'australiaeast', kind: 'pooled',    maxReplicas: 20 }
]
param imageTag string

resource stampGroups 'Microsoft.Resources/resourceGroups@2024-03-01' = [for s in stamps: {
  name: 'rg-nc-stamp-${s.code}'
  location: s.region
  tags: { stamp: s.code, kind: s.kind }
}]

module stamp 'stamp.bicep' = [for (s, i) in stamps: {
  name: 'stamp-${s.code}'
  scope: stampGroups[i]
  params: {
    stampCode: s.code
    location: s.region
    maxReplicas: s.maxReplicas
    imageTag: imageTag
  }
}]

output origins array = [for (s, i) in stamps: {
  code: s.code
  host: stamp[i].outputs.apiHost
}]
```

`infra/stamp.bicep`

```bicep
param stampCode string
param location string
param maxReplicas int
param imageTag string

resource env 'Microsoft.App/managedEnvironments@2024-03-01' = {
  name: 'cae-nc-${stampCode}'
  location: location
  properties: {
    workloadProfiles: [ { name: 'Consumption', workloadProfileType: 'Consumption' } ]
    // vnetConfiguration and zoneRedundant go here in production
  }
}

resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: 'cosmos-nc-${stampCode}'
  location: location
  properties: {
    databaseAccountOfferType: 'Standard'
    disableLocalAuth: true                    // managed identity only
    publicNetworkAccess: 'Disabled'           // private endpoint added in the network module
    locations: [ { locationName: location, failoverPriority: 0, isZoneRedundant: true } ]
  }
}

resource bus 'Microsoft.ServiceBus/namespaces@2022-10-01-preview' = {
  name: 'sb-nc-${stampCode}'
  location: location
  sku: { name: 'Premium', tier: 'Premium', capacity: 1 }
  properties: { disableLocalAuth: true }
}

resource ordersApi 'Microsoft.App/containerApps@2024-03-01' = {
  name: 'ca-orders-${stampCode}'
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    environmentId: env.id
    configuration: {
      ingress: { external: true, targetPort: 8080 }   // reachable only through Front Door: see Chapter 12
    }
    template: {
      containers: [
        {
          name: 'orders'
          image: 'ncregistry.azurecr.io/orders:${imageTag}'
          env: [
            { name: 'STAMP_CODE', value: stampCode }
            { name: 'COSMOS_ENDPOINT', value: cosmos.properties.documentEndpoint }
          ]
        }
      ]
      scale: {
        minReplicas: 2
        maxReplicas: maxReplicas
        rules: [ { name: 'http', http: { metadata: { concurrentRequests: '80' } } } ]
      }
    }
  }
}

output apiHost string = ordersApi.properties.configuration.ingress.fqdn
```

> **Aha!** See what is *not* a parameter: the architecture. Every stamp gets the same services, the same settings and the same images. Only its name, region and size are different. When someone adds `if (stampCode == 'uk-ent-1')` to a template, you have started making snowflakes.

**Front Door: one rule per stamp.** The rule set sends each `/s/{stamp}/` prefix to that stamp's origin group. *This shows only the outline: check the condition and action names, and the path format, against the current Front Door rule-set reference.*

`infra/frontdoor-stamp-rules.bicep`

```bicep
resource stampRule 'Microsoft.Cdn/profiles/ruleSets/rules@2024-02-01' = [for (s, i) in stamps: {
  parent: stampRuleSet
  name: 'stamp${replace(s.code, '-', '')}'
  properties: {
    order: i + 1
    conditions: [
      {
        name: 'UrlPath'
        parameters: {
          typeName: 'DeliveryRuleUrlPathMatchConditionParameters'
          operator: 'BeginsWith'
          matchValues: [ 's/${s.code}/' ]
          transforms: [ 'Lowercase' ]
        }
      }
    ]
    actions: [
      {
        name: 'RouteConfigurationOverride'
        parameters: {
          typeName: 'DeliveryRuleRouteConfigurationOverrideActionParameters'
          originGroupOverride: {
            originGroup: { id: stampOriginGroups[i].id }
            forwardingProtocol: 'HttpsOnly'
          }
        }
      }
    ]
    matchProcessingBehavior: 'Stop'
  }
}]
```

**Sizing a stamp with simple maths.** Kiran load-tests one stamp the size of `uk-1`:

- It handles **1,800 requests per second** with p95 under 400 ms before replies get slow.
- Its Cosmos DB account has an autoscale maximum. Kiran chose it to keep the bill under control.
- NexusCommerce defines **1 tenant unit** as a peak of 5 requests per second, plus that load's share of database throughput.
- Compute allows 1,800 ÷ 5 = **360 units**. The database allows a little more. The **smaller** number wins: 360.
- Close at 70%: **252 units** per shared stamp. That is about 300 normal buyers.
- Mary's chain peaks at 400 requests per second. That is **80 units**. Promotions make it three times bigger, **240** units. That is almost a whole stamp, so she gets her own.

> **Mini-challenge:** A new APAC (Asia-Pacific) buyer expects 30 units at peak. `apac-1` is at 210 of 252 usable units. What does the placement policy do, and what should Kiran's team do before the buyer goes live?

<details><summary>Answer</summary>

210 + 30 = 240. This is still under 252, so the policy places the buyer in `apac-1`. But only 12 units of spare room are left.

The buyer's first promotion will push the stamp over 70% of capacity. So Kiran's team should mark `apac-1` as `Closed` right after this placement and start creating `apac-2` now. A new stamp needs a pipeline run plus checks.

You want it `Open` *before* the next APAC buyer signs, not after.

</details>

**Container Apps per stamp.** Each stamp gets its own Container Apps **environment**, which is the boundary for networking, scaling and logs. Inside it, services scale on HTTP concurrency or KEDA rules as before. Two settings matter more with many stamps than with one deployment:

- **`minReplicas` of at least 2** per stamp. Every stamp is somebody's whole platform.
- A **`maxReplicas` that fits your regional vCPU quota across all stamps in that region**.

Kiran keeps a quota dashboard for each region, because five stamps in `uksouth` share one subscription quota unless you split the subscriptions.

**The runbook for moving a tenant.** Moving a tenant is a live data migration. NexusCommerce moved Mary's chain from `uk-1` into the new dedicated `uk-ent-1` with this runbook:

`runbooks/move-tenant.md`

```text
RUNBOOK: Move tenant <T> from stamp <A> to stamp <B>
Owner: platform on-call   Approver: tenant's account owner   Last rehearsal: <date>

PRECONDITIONS
- A and B are in the SAME geography (residency). If not, stop: this is a legal question first.
- B is Open with headroom >= 1.5 x T.units.
- T has no month-end close, credit review or promotion in the next 24 hours.
- T's admins have been told about a write freeze of up to 15 minutes.

1. REGISTER   Registry: migration <M> created, placement status = Migrating. A stays authoritative.
2. COPY       Start a change-feed copy of T's partitions from A to B, from the beginning.
              Copy EVERYTHING keyed by T: orders, credit holds, saga state, idempotency keys,
              outbox rows, blob containers (price lists, POs), search documents.
3. CATCH UP   Keep tailing A's change feed into B until replication lag < 5 seconds.
4. FREEZE     A answers T's writes with 503 + Retry-After: 60. Reads still served from A.
              Pause T's Service Bus sessions in A. Wait for T's sagas to reach a resting state
              (time box: 10 minutes; otherwise ABORT).
              Move T's SCHEDULED messages (e.g. credit-hold expiry timers) to B.
5. VERIFY     Apply the final delta. Compare counts and checksums per container.
              Mismatch = ABORT (unfreeze A, delete B's copy, investigate).
6. FLIP       Registry: placement = B, version + 1. Purge /discovery/tenants/<T> at Front Door.
              A's guard now answers 421 for T; clients re-discover and land in B.
7. UNFREEZE   B accepts writes. Watch T's error rate and p95 for 30 minutes.
8. CLEAN UP   A keeps T's data read-only for 30 days, then deletes it. Record the deletion
              (residency and audit evidence for Seema).

ROLLBACK
- Before step 6: unfreeze A. Nothing else changed.
- After step 6: run this runbook in reverse (B -> A). Never just flip the registry back:
  B has accepted writes that A doesn't have.
```

The same runbook drawn as states. This is how the migration tool tracks it:

```mermaid
stateDiagram-v2
  state "Active in old stamp" as Old
  state "Active in new stamp" as New
  [*] --> Old
  Old --> Copying: migration approved
  Copying --> CatchingUp: bulk copy finished
  CatchingUp --> Frozen: lag under 5 seconds
  Frozen --> Verifying: final delta applied
  Verifying --> Old: mismatch, abort and unfreeze
  Frozen --> Old: sagas not settled in time, abort
  Verifying --> Cutover: counts and checksums match
  Cutover --> New: registry flipped, edge cache purged
  New --> [*]
```

> **Production war story:** Rohan wrote the first version of the migration tool. It worked very well in the test stamp. On the first real move, a small buyer's **credit holds** never expired.
>
> The holds used **scheduled Service Bus messages** (messages sent to be delivered later) as expiry timers. These stayed in the old stamp's namespace. The tool copied data but not scheduled messages. Three days later the timers fired in a stamp that no longer owned the tenant, and the guard rejected them.
>
> Rohan found it himself in the dead-letter queue (a side queue for failed messages). He added the "move scheduled messages" line to step 4. He also added a check that counts scheduled messages per tenant before the switch. Amit wrote in the review: "That's exactly the bug the runbook exists to catch. Now it will."

> 🔗 **Deep dive:** Moving data between partitions without downtime is the same kind of problem as resharding. It is explained in [System Design · Ch 4 · Replication, partitioning and sharding — Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime). Disaster recovery copying for messaging is in [Messaging · Ch 11 · Operations and 3 AM war stories — Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied).

> 🔗 **Deep dive:** Multi-tenancy means many tenants on one system. The options behind stamps are compared in [Services · Interview bank · Principal — Q52, the white-label multi-tenancy question](#services-interview-principal/h-q52-swiftbite-wants-to-offer-a-white-label-ordering-platform-to-restaurant-chains-which-multi-tenancy-pattern-would-you-choose). The options are shared everything, a database per tenant, and stamps. For cell-based architecture, see [System Design · Interview bank · Tier 3 — Q52](#sd-interview-tier3/h-q52-when-would-you-say-no-to-microservices-for-a-new-pulsestream-product-and-when-would-you-use-a-cell-based-architecture).

## Pattern: Geode

A **geode** is one of several copies in different regions that share the same data. Any of them can answer a request. Put shared, non-personal data here.

### The core mechanics

**In plain English:** a **geode** (short for *geographical node*) is a copy of a backend in one region. **Every copy can serve any request from any user.** No user has a "home" copy. A buyer in Sydney and a buyer in Frankfurt are each served by the nearest healthy geode. This only works because the data behind the geodes is **copied to every region**. A global router (Front Door) sends each user to the closest healthy geode. If one fails, the next closest takes over, and users do not notice.

"A copy is a copy," Divya says. "Why do we need two words?"

Because of one question: may this copy serve everybody? The first two rows are the centre of this chapter:

| | Deployment stamp | Geode |
|---|---|---|
| **Who can it serve?** | Only the tenants placed in it | Anyone |
| **Data** | Split: each stamp has its own tenants' data | Copied: every geode sees all the data |
| **Routing question** | "Which stamp owns this tenant?" | "Which node is nearest and healthy?" |
| **Main benefit** | Separation, residency, limited blast radius | Speed and availability for users around the world |
| **Main cost** | Managing many stamps, queries across stamps | Copying cost and copying delay in every region |

**The everyday analogy: coffee kiosks in airports with one loyalty card.** A coffee chain puts the same kiosk in every airport. Wherever you land, you walk to the nearest one. They all have the same menu. Your loyalty points work everywhere, because the whole chain shares one points database. If the kiosk at gate 12 is closed, you walk to gate 20. You never have a "home kiosk".

The algorithm, one step at a time:

1. **Find the requests that don't need a home.** Read-heavy requests over data that can legally and sensibly live everywhere.
2. **Replicate that data to every geode region**: Cosmos DB global distribution for documents, Blob Storage plus Front Door caching for files.
3. **Deploy the same stateless compute** (servers that keep no data) to every geode.
4. **Route by speed, with health probes (test calls).** Every geode is a first-choice origin. Front Door picks the fastest healthy one.
5. **Decide how writes work.** Either *read local, write home* (one write region, and the SDK sends writes there) or *multi-region writes* with a clear conflict rule.
6. **Handle replication lag** (copy delay). Use session consistency (you always see your own changes), even if your next request goes to a different geode.
7. **Keep spare capacity.** Each geode must be able to take over a neighbour's traffic when the neighbour fails.

For NexusCommerce, one area fits perfectly: the **catalogue**. It holds product descriptions, specifications, images, list prices and supplier catalogues. These are the same for everyone, are not personal data, and are read thousands of times for every write. For example, Geeta changes the text of one paint twice a month, and buyers read it all day. But each buyer's own **contract prices** stay in the buyer's stamp.

```mermaid
flowchart TB
  U["Users<br/>UK, EU and APAC buyers"] --> FD["Azure Front Door<br/>latency routing, health probes"]
  FD --> G1["Geode UK South<br/>Container Apps catalogue API"]
  FD --> G2["Geode West Europe<br/>Container Apps catalogue API"]
  FD --> G3["Geode Australia East<br/>Container Apps catalogue API"]
  FD --> G4["Geode Southeast Asia<br/>Container Apps catalogue API"]
  G1 --> CDB["Cosmos DB catalogue<br/>a replica in all four regions"]
  G2 --> CDB
  G3 --> CDB
  G4 --> CDB
  FD -.->|"images and price-list PDFs"| BLOB["Blob Storage<br/>cached at Front Door edges"]
```

This is what a buyer in Sydney experiences. It also shows what happens when Geeta updates her paint range from the UK at the same moment:

```mermaid
sequenceDiagram
  participant PR as Geeta in the UK
  participant FD as Front Door
  participant UK as Geode UK South
  participant CUK as Cosmos DB write region UK
  participant CAU as Cosmos DB replica Australia
  participant AU as Geode Australia East
  participant SB as Buyer in Sydney
  PR->>FD: Update exterior paint range
  FD->>UK: Nearest healthy geode
  UK->>CUK: Write product 88231
  CUK-->>UK: Committed, with a session token
  UK-->>PR: Saved, session token in a response header
  CUK-)CAU: Replicate in the background
  SB->>FD: Search for exterior paint
  FD->>AU: Nearest healthy geode
  AU->>CAU: Local read in the same region
  CAU-->>AU: Results, possibly a moment stale
  AU-->>SB: About 120 ms instead of 1.2 s
```

> **Aha!** The Australian chain never really complained that "the UK servers are slow". The problem was **physics**: four calls, one after another, each with a round trip of about \~280 ms. A geode does not make the code faster. It moves the code and data close to the user, so round trips are short.

> 🔗 **Deep dive:** Distance is the main cause of delay. To learn why, and see rough round-trip times between regions, read [System Design · Ch 11 — Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline).

**Geodes and stamps, side by side.** The two patterns often appear in the same diagram, so here they are in one place:

```mermaid
flowchart LR
  subgraph STAMPS["Stamps · partitioned"]
    T1["Tenant A"] --> SA["Stamp uk-1<br/>only A and its neighbours"]
    T2["Tenant B"] --> SB2["Stamp eu-1<br/>only B and its neighbours"]
  end
  subgraph GEODES["Geodes · replicated"]
    T3["Any user"] --> GN["Nearest geode"]
    GN --> GD["Same data in every region"]
    T3 -.->|"if the nearest fails"| GN2["Next nearest geode"]
    GN2 --> GD
  end
```

### Pattern boundaries

**When to use it**: the exact signs in your architecture:

- Users are **spread across continents**, and you cannot meet the speed target from one region.
- The work is **mostly reading**, and the reads do not need a tenant's own stamp: catalogues, reference data, public content, product search.
- The data can **legally be stored everywhere**: no personal data, or personal data that you are allowed to copy.
- You want **availability through spare copies**: losing a region should mean "a bit slower", not "down".
- Writes are **rare, safe to repeat or easy to merge** (for a product description, the latest edit should win anyway).

**When NOT to use it**: over-engineering traps:

- **Data residency applies.** Copying EU buyers' personal data or order history to Australia because "geodes copy everything" breaks the contract. It is not good design.
- **Strict global rules (invariants).** Stock levels, credit limits and anything that must never go below zero cannot be written separately in four places.
- **Heavy writing with many conflicts**, such as orders changed by several people.
- **All users are in one area.** One region with availability zones, plus Front Door caching for static content, is much cheaper.
- **Most of the "slowness" is too many calls**, not distance. Fix 11 calls per screen with aggregation (combining calls, [Chapter 7](#dp-gateway-bff)) before you buy three more regions.

> **Why more regions, and not only more zones?** Zones come first for every system. They're close together, so no data is lost, and it's mostly a setting. But all zones belong to one region. In month 3, that whole region was gone for 3 hours 40 minutes. Copies in other regions are always a bit late, so plan for that. **I'd change when** one hour of downtime costs less than a second region for a year. [Duel in detail](#why-recovery/h-more-zones-or-a-second-region)

**Hard limits and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Cost grows with each region** | Compute in every region. In Cosmos DB, provisioned throughput applies in each region you add, so four regions mean about four times the throughput bill (check current pricing). | Use geodes only for the read path that needs it. Use autoscale. Let Front Door cache what it can. |
| **Replication lag** | A user writes in one geode and reads from another a moment later | Session tokens so users see their own writes. Send a user's writes and next reads to the write region. |
| **Consistency limits** | With multi-region writes, the strongest consistency level is not available (check the docs for current rules) | Keep strict rules out of geodes. Use single-writer data for them. |
| **Residency against "everywhere"** | The idea of the pattern clashes with law and contracts | Limit a set of geodes to one residency area, or use geodes only for non-personal data |
| **Spare capacity** | When one geode fails, its users go to the next nearest, which must take them | Size each geode for its own peak plus part of a neighbour's. Keep `minReplicas` high enough. |
| **Cold caches on failover** | A geode that suddenly gets a neighbour's traffic starts with empty caches | Keep caches full with real traffic (every geode serves live users) |
| **Slow geodes that look fine** | If a geode's local data copy is down, the SDK may read from a far region. The geode is "up" but slow. | The readiness check measures local read time, so Front Door prefers healthier geodes |

Amit likes the speed. "Why don't we put the orders into the geodes too?"

"Then the German group's orders are in Sydney," Divya says. "Will you phone their lawyers, or shall I?"

> **Boundary check:** a geode is for data that can be **everywhere**. Some data has a legal home, an owner who must approve changes, or a strict rule. That data belongs in a stamp, not a geode.

### Monolith vs distributed

A geode is a **way of deploying** (where copies run). It does not say how big your services are. You can geode a monolith: deploy the whole app to four regions with a globally copied database. You can also geode just one microservice. NexusCommerce does the second.

| | A monolith as a geode | One service as a geode |
|---|---|---|
| **What is copied** | The whole app and its whole database | Only the catalogue service and catalogue data |
| **Residency** | Very hard: personal data is copied with everything else | Easy: only non-personal data goes global |
| **Cost** | Every feature pays the multi-region bill | Only the speed-critical read path pays |
| **Writes** | Every write in the app has conflicts or a far write region | Only catalogue writes, which are rare |
| **Good fit** | A global product, mostly reads, with no residency rules | A platform where one area is global and the rest belongs to tenants |

Inside one process, the closest thing to a geode is a **read replica or a local cache**. You read from a near copy and accept that it may be a little old. A geode is the same trade-off, across continents.

### Azure and C# implementation

**The algorithm in simple words:**

1. Create a catalogue Cosmos DB account with **four read regions** and **one write region** (UK South). Suppliers edit rarely, so one writer is enough.
2. Deploy the catalogue API to a Container Apps environment in each of the four regions.
3. Tell each instance which region it runs in. The Cosmos DB SDK then reads from that region first. It sends writes to the write region by itself.
4. Put all four geodes in **one Front Door origin group at the same priority**. Front Door then picks the fastest healthy geode.
5. After a write, return the Cosmos DB **session token** to the client, and accept it on later reads. A supplier then always sees her own edit, even if Front Door moves her to another geode.
6. Make the readiness check measure **local read time**, so a geode with a sick local copy steps aside.

**The Cosmos DB account.** *This shows only the outline.*

`infra/catalogue-cosmos.bicep`

```bicep
resource catalogue 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: 'cosmos-nc-catalogue'
  location: 'uksouth'
  properties: {
    databaseAccountOfferType: 'Standard'
    enableMultipleWriteLocations: false          // read local, write home
    enableAutomaticFailover: true                // the write region can move if UK South is lost
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    disableLocalAuth: true
    locations: [
      { locationName: 'uksouth',       failoverPriority: 0, isZoneRedundant: true }
      { locationName: 'westeurope',    failoverPriority: 1, isZoneRedundant: true }
      { locationName: 'australiaeast', failoverPriority: 2, isZoneRedundant: true }
      { locationName: 'southeastasia', failoverPriority: 3, isZoneRedundant: true }
    ]
  }
}
```

**Front Door: every geode is first choice.** The origin group and probe settings are already explained in the System Design chapter. The only special point for geodes is that **all four origins have priority 1**, so speed decides.

> 🔗 **Deep dive:** For the full Bicep for an origin group with health probes, see [System Design · Ch 11 — Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes). For geodes, give every origin `priority: 1` and an equal weight. Set `additionalLatencyInMilliseconds` to share traffic. It decides how close to the "fastest" an origin must be.

**The catalogue client, aware of its region.** Each geode reads its own region from settings:

`Catalogue.Api/Program.cs`

```csharp
using Azure.Identity;
using Microsoft.Azure.Cosmos;

var builder = WebApplication.CreateBuilder(args);

string region = builder.Configuration["AZURE_REGION"]
    ?? throw new InvalidOperationException("AZURE_REGION is required for a geode");

builder.Services.AddSingleton(_ => new CosmosClient(
    builder.Configuration["CATALOGUE_COSMOS_ENDPOINT"],
    new DefaultAzureCredential(),
    new CosmosClientOptions
    {
        // Read from this geode's region first. With a single write region,
        // the SDK sends writes to the write region on its own.
        ApplicationRegion = region,
        ConsistencyLevel = ConsistencyLevel.Session
    }));

builder.Services.AddSingleton<CatalogueReader>();
builder.Services.AddSingleton<CatalogueWriter>();

var app = builder.Build();
app.MapCatalogue();
app.Run();
```

*(This shows only the outline: check the `CosmosClientOptions` names for the SDK version you install.)*

**Seeing your own writes across geodes.** Geeta saves a product in the UK geode. A minute later the UK geode is marked unhealthy. Front Door sends her to West Europe, whose copy may be a moment behind.

Without care, her edit seems to disappear. The fix: give the client the **session token** after the write, and have the client send it back on reads:

`Catalogue.Api/CatalogueEndpoints.cs`

```csharp
using Microsoft.Azure.Cosmos;

namespace NexusCommerce.Catalogue.Api;

public static class CatalogueEndpoints
{
    private const string SessionHeader = "x-nc-catalogue-session";

    public static void MapCatalogue(this WebApplication app)
    {
        app.MapPut("/catalogue/products/{sku}", async (
                string sku, ProductUpdate update, CatalogueWriter writer, HttpContext http, CancellationToken ct) =>
            {
                ItemResponse<Product> saved = await writer.UpsertAsync(sku, update, ct);
                // Give the client the session token so its next read sees this write, in any geode.
                http.Response.Headers[SessionHeader] = saved.Headers.Session;
                return Results.Ok(saved.Resource);
            })
            .RequireAuthorization("supplier-catalogue-editor");

        app.MapGet("/catalogue/products/{sku}", async (
                string sku, CatalogueReader reader, HttpContext http, CancellationToken ct) =>
            {
                string? session = http.Request.Headers[SessionHeader];
                Product? product = await reader.GetAsync(sku, session, ct);
                if (product is null) return Results.NotFound();

                // Anonymous catalogue reads without a session can be cached briefly at the edge.
                if (session is null) http.Response.Headers.CacheControl = "public, max-age=60";
                return Results.Ok(product);
            });
    }
}

public sealed class CatalogueReader(CosmosClient client)
{
    private readonly Container _products = client.GetContainer("catalogue", "products");

    public async Task<Product?> GetAsync(string sku, string? sessionToken, CancellationToken ct)
    {
        try
        {
            ItemResponse<Product> response = await _products.ReadItemAsync<Product>(
                sku, new PartitionKey(sku),
                new ItemRequestOptions { SessionToken = sessionToken },   // read-your-writes when present
                ct);
            return response.Resource;
        }
        catch (CosmosException ex) when (ex.StatusCode == System.Net.HttpStatusCode.NotFound)
        {
            return null;
        }
    }
}
```

> 🔗 **Deep dive:** To learn about session tokens with stateless servers, see [System Design · Ch 7 · CAP, PACELC and consistency models — Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers). With geodes, there is only one difference. The "next server" may be on another continent.

**A readiness check that notices a sick local copy.** A geode should tell Front Door "send me traffic" only if it can serve reads quickly. It must serve those reads *from its own region*:

`Catalogue.Api/LocalReplicaHealthCheck.cs`

```csharp
using System.Diagnostics;
using Microsoft.Azure.Cosmos;
using Microsoft.Extensions.Diagnostics.HealthChecks;

namespace NexusCommerce.Catalogue.Api;

public sealed class LocalReplicaHealthCheck(CosmosClient client, IConfiguration config) : IHealthCheck
{
    private static readonly TimeSpan Budget = TimeSpan.FromMilliseconds(150);

    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
    {
        Container canary = client.GetContainer("catalogue", "canary");
        var timer = Stopwatch.StartNew();
        ItemResponse<CanaryDoc> response = await canary.ReadItemAsync<CanaryDoc>(
            "canary", new PartitionKey("canary"), cancellationToken: ct);
        timer.Stop();

        string served = response.Diagnostics.GetContactedRegions().FirstOrDefault().regionName ?? "unknown";
        bool local = string.Equals(served, config["AZURE_REGION"], StringComparison.OrdinalIgnoreCase);

        return local && timer.Elapsed < Budget
            ? HealthCheckResult.Healthy()
            : HealthCheckResult.Unhealthy($"Read served by {served} in {timer.ElapsedMilliseconds} ms");
    }
}
```

*(This shows only the outline: check how your SDK version shows contacted regions in `Diagnostics`. Cache the result of this check for a few seconds, because Front Door probes from many edge locations. [Chapter 12](#dp-ops-security) covers protecting health endpoints.)*

> **Watch out!** Region names have two spellings: the display name ("UK South") and the code name (`uksouth`). Compare the same kind with the same kind. If not, every geode will say it is "not local", and Front Door will mark all of them unhealthy at once.

**Search in a geode.** If catalogue search uses Azure AI Search, each geode region needs its own search service, filled from its local Cosmos DB copy. Search services do not copy themselves between regions. So plan an indexer (or a change-feed pusher) for each region.

Expect each region's index to be a little behind the write region. Check the current indexer support for your data source.

## Pattern: Multi-region active-active

**Active-active** means more than one region serves live traffic at the same time. The hard part is writing data without conflicts.

> [!WARNING]
> "Last writer wins" (LWW) throws away writes by design. Use it only where losing a write is acceptable.

Also remember that active-active does not protect you from bad data. A mistake can be copied too, so you still need backups and validation.

### The core mechanics

**In plain English:** in an **active-active** design, every region serves real users all the time. No standby copy waits to be woken up. Stateless compute is the easy part. The hard part is data. If two regions both accept writes, they can change the same thing at the same moment. Something then has to decide what is true.

The System Design track teaches the theory: RPO and RTO, the DR ladder, CRDTs, version vectors and failover runbooks. This chapter is about the **decision at pattern level**. How does active-active work with stamps and geodes?

And how do you choose a write strategy for each data type, so you survive **without** the lost writes of month 4?

> 🔗 **Deep dive:** Conflict strategies (last-writer-wins, merge by the application, CRDTs) are explained in [System Design · Ch 11 — Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree). The three data shapes (single writer, home region, multi-writer) are in [Choosing a multi-region data shape](#sd-multi-region/h-choosing-a-multi-region-data-shape).

**The everyday analogy: two branches of the same bank.** Both branches are open, and either one can serve you.

- Your current account has one **home branch** that holds the official record. The other branch can look you up and pass your request on.
- Simple shared things, like the leaflet rack, are just kept in both.
- A shared shopping list that two people edit at once can be merged by putting both lists together.

Each kind of thing gets the rule that suits it.

**The key idea: active-active for the whole system, one writer for each record.** NexusCommerce does not make every record writable everywhere. It gives every **stamp** a **home region** and a **partner region in the same geography**. The pairs are crossed, so both regions carry live traffic:

```mermaid
flowchart TB
  FD["Azure Front Door<br/>priority routing per stamp"]
  subgraph WE["West Europe · live"]
    E1H["Stamp eu-1 · home<br/>Container Apps, writes"]
    E2P["Stamp eu-2 · partner<br/>Container Apps, warm"]
  end
  subgraph NE["North Europe · live"]
    E2H["Stamp eu-2 · home<br/>Container Apps, writes"]
    E1P["Stamp eu-1 · partner<br/>Container Apps, warm"]
  end
  FD -->|"eu-1 priority 1"| E1H
  FD -.->|"eu-1 priority 2"| E1P
  FD -->|"eu-2 priority 1"| E2H
  FD -.->|"eu-2 priority 2"| E2P
  E1H -->|"Cosmos DB replication"| E1P
  E2H -->|"Cosmos DB replication"| E2P
```

Both regions are busy every day: West Europe is home for `eu-1`, and North Europe is home for `eu-2`. Each tenant's records have exactly **one writer**, so nothing can conflict. If West Europe fails, North Europe promotes (makes active) its copy of `eu-1` and runs both stamps.

Both regions are inside the EU, so residency still holds during a failover.

> **Aha!** This is the "home region" shape from the System Design chapter, used at the **stamp** level. A stamp is a natural unit for this. You do not need a home for each of 2,600 tenants, only for a few stamps.

**Put every data type into a group before you choose anything.** NexusCommerce's data map:

```mermaid
mindmap
  root((NexusCommerce data))
    Single writer per tenant
      Orders and amendments
      Credit holds and limits
      Invoices
    Global single writer
      Stamp registry
      Supplier onboarding
    Multi-writer with a merge
      Requisition lists
      Saved searches
    Replicated read-only everywhere
      Catalogue
      Product images
    Never leaves its geography
      Buyer staff personal data
      EU order history
```

The algorithm, step by step:

1. **Put each data type** into one of the five groups above. Write it down. It is an architecture decision record (a written design decision), not a guess.
2. **Give every stamp a home** region, with a **partner region inside the same residency area**. Cross the pairs so both regions are live.
3. **Single-writer data** (orders, credit) is written only in the stamp's current home region. Its partner keeps a copy.
4. **Global reference data** (the catalogue) is served by geodes, with one write region.
5. **Data that can be merged** (requisition lists, which are lists of items to order) lives in a separate **multi-region-write** account in the stamp pair. It has a clear, tested merge.
6. **Global rules that must hold during an outage** (Mary's credit limit) use **allocation**. This is a part of the limit, agreed in advance. The partner may spend it while the home region is down.
7. **When a region fails:** detect it, **fence** (block) the old home, promote the partner, update the registry, and let Front Door follow the registry.
8. **Failback** (moving back) is a planned operation in a quiet time, with data checked and matched. It is never automatic.

**Why last-writer-wins lost 360 pallets.** Here is the month 4 bug as a sequence. Both writers replaced the *whole* order document:

```mermaid
sequenceDiagram
  participant ERP as Mary's ERP via West Europe
  participant WE as Orders in West Europe
  participant UK as Orders in UK South
  participant SM as Store manager via UK South
  ERP->>WE: Replace order PO-77120, quantity 400
  SM->>UK: Replace order PO-77120, new delivery date
  Note over WE,UK: Both copies started from version 7 with quantity 40
  WE-)UK: Replicate version with quantity 400
  UK-)WE: Replicate version with the new date and quantity 40
  Note over WE,UK: Conflict detected, last writer wins on _ts
  UK->>UK: Keep the later document, quantity 40
  WE->>WE: Keep the later document, quantity 40
  Note over ERP,SM: The 400 pallet amendment is silently discarded
```

Last-writer-wins did not fail. It did exactly what it promises: keep one *whole document* and throw away the other. The real bug was choosing to **overwrite whole documents** for data with **two writers at the same time**. Here are the fixes, from best to last choice:

| Rung | Technique | How it removes the lost write | NexusCommerce uses it for |
|---|---|---|---|
| 1 | **Do not have two writers** | Each record has one home. The other region passes the request on, or waits. | Orders, credit holds, invoices |
| 2 | **Write actions, not documents** | Add "change quantity to 400" and "change date" as separate events. Both are kept, and the order is rebuilt from them. | Order amendments ([Chapter 4](#dp-cqrs-event-sourcing)) |
| 3 | **Merge field by field** | Keep a version for each field, so a date change and a quantity change do not clash | Supplier product records in the catalogue |
| 4 | **Merge with business rules** | A stored procedure or worker merges both versions | Requisition lists (all lines from both) |
| 5 | **Leave it for a person** | Real business conflicts go to a review queue | Anything that rung 4 cannot decide |
| 6 | **Last-writer-wins** | It does not remove the lost write. It just picks one. | Only fields where "the latest value is the truth": a display name, a logo URL |

Rung 6 is fine for small things. For example, two people change a supplier's logo at the same moment. One logo wins, and no pallet is missing.

> **Watch out!** Last-writer-wins (LWW) also trusts clocks. The region that accepted the write sets the `_ts` property. So two regions' clocks decide which business change survives. For anything important, do not let a clock comparison be your business rule.

> 🔗 **Deep dive:** Why can't timestamps put events in order? What do Lamport and vector clocks do instead? For the answers, see [System Design · Interview bank · Tier 2 — Q36](#sd-interview-tier2/h-q36-why-can-t-we-just-use-timestamps-to-order-events-explain-lamport-clocks-and-vector-clocks).

**Credit limits: a rule that cannot have many writers.** "Mary's chain may not owe more than its limit" is a **global invariant** (a rule that must always be true everywhere). It depends on *every* reservation. If two regions each check it alone, both will approve, just as in month 4. NexusCommerce's answer has two parts:

1. **Normal days:** credit has one writer, in the stamp's home region. Partner regions send credit checks to the home, even though that takes a trip between regions.
2. **Outage days:** an **allocation** (also called escrow, a part set aside). Divya and Seema agree that a partner region may approve up to a fixed **outage allowance** (say 10% of the limit) while the home region cannot be reached. For example, with a limit of 200,000, the partner may approve 20,000 and not one more. The partner counts what it has spent in its own single-writer counter. When the home region returns, the two are matched. The promise to the finance director holds: the chain can never go over its limit plus this agreed, limited allowance.

> **Aha!** Allocation turns one global rule into several **local** rules that each region can check alone. It is the same idea as splitting a flash sale's stock between regions. You lose some flexibility (one region can use up its part while another has plenty). You gain availability.

### Pattern boundaries

**When to use it**: the exact signs in your architecture:

- The **RTO** (allowed downtime) for a region outage is minutes or less, and a standby that you must wake up cannot meet it.
- Users in several areas need **fast local writes**, not only fast local reads.
- The business has agreed, in writing, the **rules for each data type**: what has one writer, what merges, what pauses during a failover.
- You can pay for **N+1 capacity**: every region can carry its partner's load.
- Your team is **experienced enough** to practise a region failover in production.

**When NOT to use it**: over-engineering traps:

- **Active-active for everything** because it sounds safest. Most data is better with one writer and a fast, practised failover.
- **The RTO is hours.** A warm standby or pilot light is much cheaper and much simpler.
- **The data is mainly strict rules** (money, stock, credit) and you have not designed allocations or a pause.
- **You have not grouped your data.** Switching on multi-region writes for the whole account and hoping is how month 4 happened.
- **You cannot practise.** An active-active design that is never tested fails in new and surprising ways.

**Hard limits and trade-offs:**

| Boundary | What it means | NexusCommerce's answer |
|---|---|---|
| **Cost about doubles** | Two live regions, each able to carry both loads, means about 2× compute for the most important services. Also: throughput in every region, data transfer between regions, more on-call work. | Active-active only for orders, credit and pricing. Smaller warm partners that can grow fast. Geodes only for the catalogue. |
| **Limits of conflict handling** | LWW loses writes. Custom merges must be written and tested for each type. Some conflicts need people. | The six steps above. Conflict metrics for each container. |
| **Residency against failover** | The partner region must be inside the same area, and so must backups and logs | EU stamps pair only with EU regions. Legal reviews APAC pairs country by country. |
| **Shared global services** | Identity, the stamp registry, Front Door itself and the catalogue write region are global | Static stability in stamps. The registry can be read in every region. A backup plan for Front Door is written down. |
| **Split brain** | Two regions both think they are home for a stamp | Fence before promoting. The registry is the single source of truth for "who is home". |
| **Failback** | The old home has writes that the new one does not, and the other way round | Match the data, then move back as a planned operation |
| **Strict rules** | Global rules need one writer or allocations | Credit allocation. Stock reservations have one writer per stamp. |

> **Boundary check:** active-active protects you from **losing a region**. It does nothing against a **bad release or bad data**, which copies to every region in seconds. Stamps (blast radius) and backups (point-in-time restore) are for that.

**Seema's cost question, answered.** She asked what each copy buys. This is the table the board approved:

| Option | Rough infrastructure cost vs today | What it buys | What it doesn't |
|---|---|---|---|
| Today: one region, pilot light | 1× | Cheapest | 3h 40m outages, no residency, noisy neighbours |
| Stamps in one region per geography | \~1.3× | Separation, residency, small blast radius | A region outage still stops that geography |
| Stamps + warm partners + catalogue geodes | \~1.7× | Survive a region loss in minutes, fast local catalogue reads | Writes pause for a short time during a failover |
| Full active-active, every service, many writers | \~2.2× and up | Almost zero downtime for everything | Conflicts everywhere, and the month 4 bugs at large scale |

The multipliers are Kiran's estimate for *this* platform. They are not Azure prices. Make your own with the pricing calculator.

Amit wants the last row, because it has almost no downtime.

"It also has the 360 lost pallets," Vikram says. So NexusCommerce chose the third row.

> 🔗 **Deep dive:** You can turn infrastructure cost into a business number (cost per order). To learn how, see [Services · Ch 11 · Scale, reliability and cost — FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters).

### Monolith vs distributed

| | One process, one region | Many services, many regions |
|---|---|---|
| **"Writes at the same time"** | Two threads change one row. The database's locks and transactions sort it out. | Two regions change one document, each with its own copy. There is no shared lock. |
| **Conflict handling** | Optimistic concurrency (ETags, row versions) refuses the second writer | Conflicts are found *after* both writes succeed. You must merge or throw one away. |
| **Strict rules** | A transaction checks "limit not exceeded" in one step | One writer for each rule, or allocations |
| **Failover** | Restart the process | Detect, fence, promote, re-route, match the data |
| **What stays the same** | The habit of asking "who else might write this?" | The same habit, with a 100 ms delay and no lock |

> **Aha!** Inside one database, the second writer **fails** (a concurrency error that you can retry). Between regions, the second writer **succeeds**, and you find out later. This one difference is why active-active writes are a design problem, not a setting you switch on.

### Azure and C# implementation

**The algorithm in simple words:**

1. Every stamp gets **two** Cosmos DB accounts. A **single-write** account (orders, credit) is copied to the partner region. A small **multi-write** account (requisition lists) has a custom merge. Multi-region writes is a setting for the **whole account**, which is why they are separate.
2. Front Door has an **origin group per stamp**, with the home at priority 1 and the partner at priority 2.
3. The registry records each stamp's **current home**. A failover runbook updates it. A small reconciler (a job that keeps them matched) makes Front Door match the registry.
4. The container in the multi-write account uses a **custom conflict resolution procedure** (your own merge code) for requisition lists.
5. Anything the procedure cannot merge, and every conflict on containers that use the conflicts feed, goes to a **review queue** worker.

**The multi-write account and its merge procedure.** *This shows only the outline. When this was written, a container's conflict resolution policy is set when the container is created, and custom policies work with the API for NoSQL. Check the current docs.*

`infra/stamp-multiwrite.bicep`

```bicep
resource lists 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: 'cosmos-nc-${stampCode}-mw'
  location: homeRegion
  properties: {
    databaseAccountOfferType: 'Standard'
    enableMultipleWriteLocations: true
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    disableLocalAuth: true
    locations: [
      { locationName: homeRegion,    failoverPriority: 0, isZoneRedundant: true }
      { locationName: partnerRegion, failoverPriority: 1, isZoneRedundant: true }
    ]
  }
}

resource requisitionLists 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = {
  parent: listsDb
  name: 'requisitionLists'
  properties: {
    resource: {
      id: 'requisitionLists'
      partitionKey: { paths: [ '/tenantId' ], kind: 'Hash' }
      conflictResolutionPolicy: {
        mode: 'Custom'
        conflictResolutionProcedure: 'dbs/lists/colls/requisitionLists/sprocs/mergeRequisitionList'
      }
    }
  }
}
```

The merge procedure takes **all lines from both sides** by `lineId`. For each line it keeps the version with the higher `rev` (revision number). A removed line is kept as a tombstone (a "deleted" marker), so an old copy on the other side cannot bring it back.

*This shows only the outline: the resolver signature follows the Cosmos DB sample. Check it against the current docs and test it with real conflicts.*

`cosmos/sprocs/mergeRequisitionList.js`

```javascript
function mergeRequisitionList(incomingItem, existingItem, isTombstone, conflictingItems) {
  var collection = getContext().getCollection();

  if (!incomingItem) {
    // The incoming change is a delete of the whole list: deletes win for whole lists.
    if (existingItem) {
      collection.deleteDocument(existingItem._self, {}, function (err) { if (err) throw err; });
    }
    return;
  }
  if (isTombstone) return;

  // Start from the incoming list, then fold in every other version.
  var merged = JSON.parse(JSON.stringify(incomingItem));
  var all = [existingItem].concat(conflictingItems || []).filter(function (x) { return !!x; });

  all.forEach(function (other) {
    (other.lines || []).forEach(function (line) {
      var mine = findLine(merged.lines, line.lineId);
      if (!mine) {
        merged.lines.push(line);                       // a line added on the other side survives
      } else if (line.rev > mine.rev) {
        replaceLine(merged.lines, line);               // the newer edit of the same line wins
      }
    });
  });

  // Keep tombstoned lines (removed: true) so an old copy can't resurrect them.
  merged.mergedAt = new Date().toISOString();

  if (existingItem) {
    collection.replaceDocument(existingItem._self, merged, function (err) { if (err) throw err; });
  } else {
    collection.createDocument(collection.getSelfLink(), merged, function (err) { if (err) throw err; });
  }

  function findLine(lines, id) {
    for (var i = 0; i < lines.length; i++) { if (lines[i].lineId === id) return lines[i]; }
    return null;
  }
  function replaceLine(lines, line) {
    for (var i = 0; i < lines.length; i++) { if (lines[i].lineId === line.lineId) { lines[i] = line; return; } }
  }
}
```

**The conflicts-feed worker.** Some containers are set to **custom without a procedure**. For these, Cosmos DB puts conflicts in a **conflicts feed** (a waiting list). A background worker reads them and decides. NexusCommerce uses this for the rare catalogue edits that clash on the same field:

`Catalogue.ConflictWorker/ConflictReviewWorker.cs`

```csharp
using Microsoft.Azure.Cosmos;

namespace NexusCommerce.Catalogue.ConflictWorker;

public sealed class ConflictReviewWorker(CosmosClient client, IReviewQueue reviews, ILogger<ConflictReviewWorker> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        Container products = client.GetContainer("catalogue", "supplierDrafts");

        while (!stoppingToken.IsCancellationRequested)
        {
            using FeedIterator<ConflictProperties> conflicts =
                products.Conflicts.GetConflictQueryIterator<ConflictProperties>();

            while (conflicts.HasMoreResults)
            {
                foreach (ConflictProperties conflict in await conflicts.ReadNextAsync(stoppingToken))
                {
                    ProductDraft losing = products.Conflicts.ReadConflictContent<ProductDraft>(conflict);
                    var key = new PartitionKey(losing.SupplierId);
                    ItemResponse<ProductDraft> winning =
                        await products.Conflicts.ReadCurrentAsync<ProductDraft>(conflict, key, stoppingToken);

                    // Business rule: price changes are never auto-merged. A human decides.
                    await reviews.EnqueueAsync(new ConflictReview(losing, winning.Resource), stoppingToken);
                    await products.Conflicts.DeleteAsync(conflict, key, stoppingToken);

                    log.LogInformation("Parked catalogue conflict for {Sku}", losing.Sku);
                }
            }

            await Task.Delay(TimeSpan.FromSeconds(30), stoppingToken);
        }
    }
}
```

*(This shows only the outline: check the `Conflicts` API in the `Microsoft.Azure.Cosmos` version you use. Record a metric for each parked conflict. A rising number of conflicts warns you early that two regions are writing data you thought had one writer.)*

**Failover, with fencing first.** When West Europe fails, `eu-1` moves to its partner. The order is important: fence, then promote, then route.

```mermaid
sequenceDiagram
  participant PR as Probes from three regions
  participant IC as Incident commander
  participant REG as Stamp registry
  participant OLD as eu-1 in West Europe
  participant NEW as eu-1 partner in North Europe
  participant FD as Front Door
  PR->>IC: eu-1 home unhealthy for 5 minutes, Azure confirms an incident
  IC->>REG: Mark eu-1 West Europe as Fenced
  REG->>OLD: Revoke the write identity, scale writers to zero
  IC->>NEW: Promote the single-write Cosmos DB account to North Europe
  NEW-->>IC: North Europe is now the write region
  IC->>REG: eu-1 home is North Europe, version 42
  REG->>FD: Reconciler swaps eu-1 origin priorities
  FD->>NEW: eu-1 traffic now lands here
  Note over OLD,NEW: Requisition lists never stopped, they were multi-write all along
  Note over IC,REG: Failback is a planned migration later, never automatic
```

> 🔗 **Deep dive:** To learn about fencing, split brain and "who presses the button", see [System Design · Ch 11 — Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button). There is also a full [region-evacuation runbook outline](#sd-multi-region/h-a-region-evacuation-runbook-outline). NexusCommerce's runbook is the same, run **for each stamp**.

**Making Front Door follow the registry.** A small reconciler compares the registry's "current home" for each stamp with Front Door's origin priorities. It fixes any difference. So the registry is the one source of truth for routing, and two people cannot press two different switches.

`ControlPlane/RoutingReconciler.cs`

```csharp
namespace NexusCommerce.ControlPlane;

public sealed class RoutingReconciler(IStampRepository stamps, IFrontDoorOrigins frontDoor, ILogger<RoutingReconciler> log)
    : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            foreach (StampPair pair in await stamps.ListPairsAsync(stoppingToken))
            {
                OriginPriorities actual = await frontDoor.GetPrioritiesAsync(pair.StampCode, stoppingToken);
                OriginPriorities wanted = OriginPriorities.ForHome(pair.CurrentHomeRegion, pair.PartnerRegion);

                if (actual == wanted) continue;

                // Never route traffic to a region the registry has fenced.
                if (pair.IsFenced(wanted.PrimaryRegion))
                {
                    log.LogCritical("Refusing to route {Stamp} to fenced region {Region}", pair.StampCode, wanted.PrimaryRegion);
                    continue;
                }

                await frontDoor.SetPrioritiesAsync(pair.StampCode, wanted, stoppingToken);
                log.LogWarning("Re-routed {Stamp}: home is now {Region} (registry version {Version})",
                    pair.StampCode, pair.CurrentHomeRegion, pair.Version);
            }
        }
    }
}
```

**What a store manager sees during a failover.** The goal is not "nobody notices". The goal is "nothing is lost, and the pause is short and honest":

```mermaid
journey
  title A store manager at Mary's chain during a UK South failover
  section Before
    Browse the catalogue from the nearest geode: 5: Store manager
    Place a restock order in the home stamp: 5: Store manager
  section During the failover
    Catalogue still loads from another geode: 4: Store manager
    Orders page shows a two minute read-only banner: 2: Store manager
    Requisition list edits keep working: 4: Store manager
  section After
    Order placed in the partner region: 4: Store manager
    Nothing lost and credit reconciled overnight: 5: Store manager
```

> **Try this yourself:** Use a test stamp pair. Start a load test that changes orders and edits requisition lists. Then fail the home region over in the middle. Afterwards, count these. Each one should be zero:
>
> - orders whose final quantity does not match the last change;
> - requisition lines lost;
> - credit reservations above the limit plus the allowance.
>
> If any count is above zero, your data grouping or your merge is wrong.

> 🔗 **Deep dive:** Practising all of this is covered in [System Design · Ch 11 — DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days). For comparison, SwiftBite's simpler design with two regions is in [Services · Ch 11 — Two regions: SwiftBite's multi-region design](#services-scale/h-5-two-regions-swiftbite-s-multi-region-design).

## Distance adds up on calls made in a row

A call to another region or another cloud takes longer, because the signal travels further. One call is barely noticed. Ten calls **one after another** pay that price ten times.

Think of shopping with the shop next door, then with a shop across town. One visit is fine. Going back ten times for one item each is not.

For illustration, a checkout page makes 30 database calls in a row. If each gains 40 ms, the page gains 1.2 seconds. Slow cases are usually worse than the average, so look at p95 and p99 (the slowest 5 and 1 in 100).

So before you move part of a system to a cheaper region, count the **round trips** (there and back) on each busy path.

| Option | What it does |
|---|---|
| Keep chatty parts together | Calls stay inside one region |
| Keep a local copy | Reads stay near; accept slightly old data |
| Combine calls | Ten trips become one |
| Call in parallel | Helps when calls don't depend on each other |
| A private, direct link | Steadier delay, but distance stays |

**Compare the whole price.** Savings on servers must be set against data transfer charges, engineering work and lost sales from a slower page. Measure with a small share of real traffic before you decide.

**Watch out!** A test with everything in one region will never show this. Add the delay in your test environment.

## What you lose when you split by region

Keeping data in separate regions can be required by law or contract. It also has a price, because **large systems save by sharing**.

Think of one large library that becomes three small ones. Each needs its own copy of the popular books, and each shelf is used less.

What gets worse after a split:

- **Cache hit ratio** (the share of requests answered from the cache). Each region's cache sees fewer requests, so more of them miss.
- **Spare capacity.** Each region needs its own room for peaks and failures.
- **Learning from data.** Search ranking or fraud models see less data each.
- **Operation.** Releases, monitoring and on-call work are repeated.

So don't split everything by default. Sort the data first.

| Kind of data | Where it can live |
|---|---|
| Personal data covered by the rule | Only in its region |
| Product catalogue, public prices | Shared, copied to every region |
| Totals without personal data | Shared, if the legal team agrees |

Ask the legal or privacy team what may cross a border. "Anonymous" is a legal judgement, not a technical label.

Then estimate the effect before you build. Replay a day of traffic against smaller caches, and compare the hit ratio and the database load. Show the owner of the budget what the rule costs.

**The common mistake** is to plan capacity as the old total divided by the number of regions. The parts need more than that.

## One customer wants its own database

A large customer may ask for its own database, its own encryption key or reserved capacity. Don't answer with a **fork** (a second copy of the code). Every fix would then be done twice.

Think of a block of flats. Most share the heating. One flat gets its own boiler. It's still the same building.

Keep one code base, and make the difference **configuration**. A **tenant catalogue** (a list of customers and where their data lives) says which database each one uses.

```mermaid
flowchart LR
  R["Request"] --> A["Application"]
  A -->|"which database?"| T["Tenant catalogue"]
  A --> S["Shared database"]
  A --> D["Dedicated database"]
```

| Level | What the customer gets |
|---|---|
| Shared database | Rows marked with its tenant ID |
| Own database in a shared pool | Separate data and restore |
| Own database and compute | Capacity of its own |
| Own stamp (full copy of the system) | The strongest separation |

A **customer-managed key** means the customer controls the encryption key. If they disable it, their data stops being readable, so agree who does what.

Work to plan for: moving an existing customer's rows, running schema changes on every database, and testing each level. Put the tenant ID in logs and metrics.

**Price it.** Each level costs more to run, so it should be a product tier, not a favour. Capacity for one app doesn't help if a shared queue or service is still the narrow point. Check the whole path.

## How these patterns combine

"And which of the three did we choose?" Rohan asks. All of them, because each one answers a different question:

- **Deployment Stamps:** *whose* data lives where, and how far can one failure spread?
- **Geode:** how close to the user can a read be served?
- **Active-active:** what keeps running when a whole region goes away?

Here is the full picture for year 4. One request from a German store manager touches every pattern in this chapter, and several from earlier chapters:

```mermaid
flowchart TB
  U["Users<br/>a store manager in Germany"] --> FD["Azure Front Door<br/>WAF, latency and priority routing"]
  FD -->|"catalogue reads"| GEO["Catalogue geode<br/>Container Apps in West Europe"]
  GEO --> CAT["Cosmos DB catalogue<br/>replicated to four regions"]
  FD -->|"discovery, cached at the edge"| REG["Stamp registry<br/>global control plane"]
  FD -->|"/s/eu-1 prefix"| STAMP["Stamp eu-1 home<br/>Container Apps"]
  subgraph EU1["Stamp eu-1, EU only"]
    STAMP --> ORD["Cosmos DB single write<br/>orders and credit"]
    STAMP --> LST["Cosmos DB multi write<br/>requisition lists"]
    STAMP --> BUS["Service Bus<br/>saga and outbox messages"]
  end
  ORD -.->|"replica"| PART["eu-1 partner<br/>North Europe"]
  BUS -.->|"order events"| RM["Supplier read model<br/>per geography"]
```

How each pattern depends on the others, and on earlier chapters:

| Combination | How it works at NexusCommerce | Where the seam is |
|---|---|---|
| **Stamps + Geode** | Tenant data is in stamps. The shared, non-personal catalogue is in geodes. The pricing engine in each stamp reads list prices from the **local** geode copy and applies the tenant's contract terms from its stamp. | The catalogue's write region is a global dependency. If it is down, suppliers cannot edit, but every stamp keeps selling. |
| **Stamps + Active-active** | Each stamp has its home in one region, with a partner in the same area. Pairs are crossed so every region is live. | Fencing and the registry's "current home" must agree, or a stamp gets split brain |
| **Geode + Active-active** | For reads, geodes are active-active by nature. The catalogue uses one write region with automatic failover. | Supplier edits pause for a short time during a failover of the write region. That is fine for a catalogue. |
| **Stamps + Sharding** ([Chapter 5](#dp-sharding-index-static)) | A stamp is a large shard (slice of data) with the **tenant** as the shard key. Inside a big stamp, Cosmos DB still partitions by tenant and order. | Do not mix up the two levels: stamps separate *tenants*, partitions spread *load* |
| **Stamps + CQRS** ([Chapter 4](#dp-cqrs-event-sourcing)) | Geeta's "all my orders" view is a read model fed by order events from every stamp. It is stored **per geography**, so EU orders stay in the EU. | Her portal asks two or three regional read models and joins the results: a small fan-out instead of six stamps |
| **Stamps + Saga** ([Chapter 3](#dp-saga)) | The checkout saga (a chain of steps with undo) runs **inside** one stamp. Nothing crosses a stamp boundary while the caller waits. | A tenant move must take saga state and scheduled messages with it |
| **Stamps + Gateway routing** ([Chapter 7](#dp-gateway-bff)) | Routing to a stamp *is* gateway routing, done by Front Door's rule set on the stamp prefix | The routing hint comes from the client, so the stamp's guard checks it again |
| **Stamps + Bulkhead** ([Chapter 9](#dp-resilience)) | A stamp is the largest bulkhead you can build. Bulkheads inside the stamp still protect services from each other. | A stamp does not protect a tenant from *itself*: per-tenant limits still apply inside |
| **Stamps + Gatekeeper, identity, config** ([Chapter 12](#dp-ops-security)) | One global gatekeeper, one identity provider, and App Configuration labels **per stamp** | These are the shared global services that must keep running when any one region fails |

> **Aha!** The rule for combining them is easy to say: **split what has an owner, copy what does not, and pair what must survive.** Tenant data has an owner, so it goes in a stamp. No buyer owns the catalogue, so it is copied into geodes. Some things would stop the business if you lost them. Pair these across regions.

Look at the bottom right first: a lot of work, and little to show for it. The positions are NexusCommerce's own judgement, not measurements:

```mermaid
quadrantChart
  title Isolation and survival patterns at NexusCommerce
  x-axis Low operational complexity --> High operational complexity
  y-axis Low isolation and survival --> High isolation and survival
  quadrant-1 Worth it at scale
  quadrant-2 Quick wins
  quadrant-3 Fine while small
  quadrant-4 Complexity without payoff
  Single region with zones: [0.15, 0.3]
  Per-tenant throttling: [0.25, 0.4]
  Catalogue geodes: [0.45, 0.55]
  Pooled stamps: [0.55, 0.65]
  Dedicated stamps for whales: [0.62, 0.78]
  Crossed stamp pairs: [0.78, 0.88]
  Multi-writer everything: [0.92, 0.45]
```

**How the rollout really happened.** There was no big bang (all at once): one stamp, one tenant, one region at a time.

```mermaid
timeline
  title NexusCommerce moves to stamps in year 4
  Month 5 : Stamp template and registry built : uk-1 created from the existing deployment
  Month 6 : eu-1 opened in West Europe : German buying group migrated in
  Month 7 : uk-ent-1 opened for Mary's chain : Catalogue geodes in four regions
  Month 8 : apac-1 opened in Australia East : First crossed pair in the EU
  Month 9 : First production region evacuation drill : Measured RTO 11 minutes for eu-1
```

## Production guardrails

Kiran never asks, "Are we ready for one more region?" She asks which of these boxes is still open.

**Stamps**

- [ ] One template for every stamp. No special cases for one stamp in infrastructure code.
- [ ] Every stamp is load-tested once to set its capacity in tenant units. The number is in the registry.
- [ ] Placement checks residency first, tier second, spare room third. It is code, not a spreadsheet.
- [ ] Stamps close to new tenants at a written limit (NexusCommerce: 70%).
- [ ] Releases go out in waves with a health check between waves. A canary stamp holds only internal tenants.
- [ ] Static stability: every stamp serves its tenants with the global registry stopped. Tested in CI.
- [ ] The stamp guard rejects tenants that do not live in this stamp, with `421`.
- [ ] Every arrow that leaves a stamp is listed, with an owner and a plan for when it fails.
- [ ] Tenant moves follow the runbook, including scheduled messages, idempotency keys, outbox rows and blobs.
- [ ] vCPU and service quotas for each region are tracked across all stamps in that region.

**Geodes**

- [ ] Only non-personal data, or data you may legally copy, goes into a geode.
- [ ] Every geode can take over its nearest neighbour's peak.
- [ ] Readiness checks *local* read time, not just "the process is up".
- [ ] Session tokens go back to clients after writes, so users see their own edits in any geode.
- [ ] Region names are compared in one spelling everywhere.

**Active-active**

- [ ] Every data type is put in a group: single writer, global single writer, mergeable, replicated, or bound by residency.
- [ ] Multi-region writes are on only for accounts that hold mergeable data.
- [ ] Every multi-write container has a clear, tested conflict rule, and conflicts are counted.
- [ ] Global rules use one writer, or a written allocation agreed with finance.
- [ ] Partner regions are inside the same residency area, including backups and logs.
- [ ] Every runbook fences before it promotes. The registry is the only "who is home" switch.
- [ ] Failback is planned and data is matched. It is never automatic.
- [ ] The team practises moving out of a region in production at least twice a year, and measures RTO and RPO.

## War stories

Copies protect you from a lot. The first and the last story are about the rest.

> **Production war story: the stamp that wasn't the problem.** Two months after the stamps went live, sign-ins started failing in every stamp at once. Nothing was wrong inside any stamp.
>
> A certificate used to sign NexusCommerce's own internal service tokens was kept in **one** shared Key Vault in the UK. A mistaken change to the access policy removed every stamp's permission to read it. Eight perfectly separate stamps, one shared secret, 100% blast radius.
>
> The fix: each stamp gets its own copy of every secret it needs, and the pipeline changes them regularly (rotation). The list of "arrows leaving a stamp" is now reviewed every quarter.

> **Production war story: cells at very large scale.** The largest cloud providers have described in public how they build internal services as **cells**. These are many independent copies of a service. Each serves a slice of customers, with a thin routing layer in front.
>
> Their reason is the same as NexusCommerce's. A problem should damage one cell, not the whole service. The problem may be a bad release, a poison request (one that breaks things) or a customer out of control. Their lessons are also the same. Keep the router as simple as possible. Keep the control plane out of the request path, and release cell by cell.

> **Production war story: the copied mistake.** A supplier did a bulk upload in the APAC stamp. It had a unit-of-measure bug: every price per **pallet** was set to the price per **tin**. The catalogue geodes did exactly their job. Within seconds the wrong prices were in all four regions.
>
> Active-active gave no protection, because the data was not lost: it was *wrong*. What saved the day was Cosmos DB's point-in-time restore. The team restored that supplier's documents into a side container, compared them, and applied the good versions again.
>
> Rahul added a check to the catalogue import (a sensible price range per unit). This is the Quarantine idea from [Chapter 12](#dp-ops-security), used on data.

## Interview corner

Practise these interview questions. Try an answer of your own first.

**1. What's the difference between a deployment stamp and a geode?**
A stamp serves only the tenants placed in it, over its own separate data. So it gives separation, residency and a limited blast radius. A geode can serve any user, over data copied to every region. So it gives speed and availability. Stamps answer "whose data is where?". Geodes answer "how close can I serve this read?".

**2. One tenant's legitimate traffic slows every other tenant. Is throttling enough?**
Throttling stops a tenant going over its *share*. If a tenant's normal peak, allowed by contract, is already a large part of shared capacity, throttling does not solve it. It either breaks their contract or does not help anyone else. That is when you need isolation: a dedicated stamp, or at least separate throughput inside the stamp.

**3. Why did enabling Cosmos DB multi-region writes lose an order amendment, and how would you fix it?**
Two regions replaced the same whole document at the same time. Last-writer-wins kept one document and threw away the other. To fix it, remove the second writer (keep the tenant's orders in one home region). Or write actions instead of documents (amendments as events). Or merge field by field. LWW is only right when "latest value wins" really is the business rule.

**4. How do you keep a credit limit correct in an active-active design?**
Keep one writer, in the tenant's home region, and send checks there. To keep working during an outage, give the partner region a part of the limit, agreed in advance, tracked in its own counter. Match the numbers afterwards. Never let two regions check a global rule on their own.

**5. What is static stability, and why does it matter for stamps?**
It means the data plane keeps working when the control plane fails. If the stamp registry or creation pipeline is down, current tenants keep trading. You only cannot add or move tenants. Without it, your "separate" stamps share a single point of failure.

More questions at every level: [Junior and mid-level](#dp-interview-junior), [Senior](#dp-interview-senior) and [Principal and architect](#dp-interview-principal). For deeper multi-region questions, see [System Design · Tier 3 — Q41 on conflicting writes](#sd-interview-tier3/h-q41-pulsestream-runs-active-active-in-three-regions-two-users-edit-the-same-data-in-different-regions-at-the-same-moment-how-do-you-handle-conflicting-writes), [Q51 on data residency](#sd-interview-tier3/h-q51-pulsestream-operates-in-the-eu-india-and-the-us-how-do-you-design-for-data-residency-and-sovereignty) and [Services · Principal — Q45 on active-active](#services-interview-principal/h-q45-design-multi-region-active-active-for-swiftbite-how-do-you-resolve-write-conflicts).

## Key takeaways

- **Copy, do not grow.** When one deployment reaches a limit you cannot raise, add a stamp built from the same template.
- **Stamps split data. Geodes copy it.** Put data with an owner in a stamp, and shared, non-personal data in geodes.
- **Residency by placement** is better than residency by policy: an EU tenant in an EU stamp has data that never needs to leave.
- **Static stability is a must.** Stamps must keep serving with the control plane down.
- **The shared things are the dangerous things.** List every arrow that leaves a stamp.
- **Active-active for the system, one writer for each record.** Crossed stamp pairs give live regions with no conflicts.
- **Group your data before you turn on multi-region writes.** LWW loses writes by design. Use it only where that is the rule.
- **Strict rules need one writer or an allocation**, agreed with the people who own the promise.
- **Active-active does not protect you from bad data.** Backups, validation and stamps do.
- **Know what each copy costs and buys**, and be able to show it to a CFO in one table.

## Check your knowledge

**1. What is the short difference between stamps and geodes?**

<details><summary>Show answer</summary>

Stamps split data: each stamp holds its own customers. Geodes copy data: each one can serve the same shared data.

</details>

**2. What does static stability mean for a stamp?**

<details><summary>Show answer</summary>

The stamp keeps serving even when the control plane is down.

</details>

**3. How do you get live regions without write conflicts?**

<details><summary>Show answer</summary>

Make the system active-active but give each record one writer. Crossed stamp pairs do this.

</details>

## Next steps

- [Gatekeeper, federated identity, health endpoints and external configuration](#dp-ops-security)
- [Sharding, index table and static content hosting](#dp-sharding-index-static)

## Sources

- Microsoft Azure Architecture Center: Cloud Design Patterns catalogue: https://learn.microsoft.com/azure/architecture/patterns/
- Microsoft Azure Architecture Center: Deployment Stamps pattern: https://learn.microsoft.com/azure/architecture/patterns/deployment-stamp
- Microsoft Azure Architecture Center: Geode pattern: https://learn.microsoft.com/azure/architecture/patterns/geodes
- Microsoft Azure Architecture Center: Architect multitenant solutions on Azure: https://learn.microsoft.com/azure/architecture/guide/multitenant/overview
- Microsoft Azure Well-Architected Framework: mission-critical workloads: https://learn.microsoft.com/azure/well-architected/mission-critical/
- Microsoft Learn: Azure Cosmos DB conflict types and resolution policies: https://learn.microsoft.com/azure/cosmos-db/conflict-resolution-policies
- Microsoft Learn: Azure Cosmos DB global distribution and multi-region writes: https://learn.microsoft.com/azure/cosmos-db/distribute-data-globally
- Microsoft Learn: Azure Front Door routing, origins and rule sets: https://learn.microsoft.com/azure/frontdoor/
- Microsoft Learn: Azure Container Apps environments: https://learn.microsoft.com/azure/container-apps/environment
- Microsoft Learn: HybridCache in ASP.NET Core: https://learn.microsoft.com/aspnet/core/performance/caching/hybrid
- AWS Builders' Library: workload isolation using shuffle sharding: https://aws.amazon.com/builders-library/
- AWS Well-Architected: reducing the scope of impact with cell-based architecture: https://docs.aws.amazon.com/wellarchitected/
- Michael Nygard, *Release It!* (bulkheads and stability patterns)
- Chris Richardson, *Microservices Patterns* and https://microservices.io/
