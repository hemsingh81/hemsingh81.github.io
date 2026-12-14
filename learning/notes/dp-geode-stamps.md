---
title: Chapter 11 · Geode, deployment stamps and multi-region active-active
track: Design Patterns
date: 2026-12-02
summary: How NexusCommerce stops one giant tenant slowing everyone, survives losing a whole region and keeps EU data in the EU, by copying its stack into deployment stamps, serving the global catalogue from geodes and running active-active without losing writes.
---

## In short

When one shared deployment can't grow, isolate or survive any further, you stop making it bigger and start making **copies**. A **deployment stamp** is a complete copy of your stack that serves a known set of tenants. A **geode** is a copy that can serve *anyone*, anywhere, because the data it needs is replicated everywhere. **Multi-region active-active** means every region takes live traffic, which forces you to decide, data type by data type, who is allowed to write and what happens when two places write at once. This chapter teaches all three, where each one stops working, and how NexusCommerce composes them: **stamps for tenant data, geodes for shared read data, and crossed stamp pairs for survival**.

> **Related tracks:** [Azure Infrastructure: Ch 7 · Availability zones, BCDR and composite SLAs](#az-bcdr); [Observability and SRE: Ch 9 · Blameless postmortems and chaos engineering](#sre-postmortems-chaos).

## The architectural crisis

**Year 4.** NexusCommerce is a success, and success has found its limits.

The platform runs as about a dozen well-behaved services on Container Apps, with sagas, CQRS read models and Service Bus messaging, all in **one Azure region in the UK** with a pilot-light copy in the paired region. It serves **2,600 buyers** and **940 suppliers**. Every buyer, from a two-store garden centre to Trisha's national hardware chain, shares the same Cosmos DB account, the same Service Bus namespace and the same Container Apps environment.

Then three things happen in three months.

```mermaid
timeline
  title Year 4 at NexusCommerce
  Month 1 : A German buying group signs, 480 stores : An Australian chain signs, 210 stores
  Month 2 : Trisha's Spring Restock promotion : Every other buyer slows to a crawl
  Month 3 : The home region has a major outage : Everyone is down for 3 hours 40 minutes
  Month 4 : Multi-region writes switched on in a hurry : Order amendments vanish and credit is overcommitted
```

### Month 2, Monday, 08:58: the noisy neighbour

Trisha's chain launches **Spring Restock**: 1,140 stores replenish garden stock at once. At **09:00:00** their ERP opens 600 parallel connections and starts posting replenishment orders.

- **09:02** The shared `orders` container hits 100% of its provisioned throughput. Cosmos DB starts answering `429 Too Many Requests`.
- **09:04** The pricing service queues up behind contract-price calculations for 46,000 SKUs. Its p95 latency goes from 180 ms to 6.8 s.
- **09:06** Prerna, who runs a small paint supplier, opens her order inbox on her phone. It takes **14 seconds** to load, then times out.
- **09:11** A two-store garden centre in the north tries to check out three times and gives up.
- **09:20** Charu Bedi, SRE and platform lead, checks the gateway. The per-tenant throttling from [Chapter 12](#dp-ops-security) is working perfectly: Trisha's chain is inside its contracted **400 requests per second**.

That's the uncomfortable part. Nothing was broken. Trisha's traffic was legitimate, contracted and paid for. It was simply enough to eat **70% of the shared database** on its own.

> **Aha!** Throttling can stop a tenant taking *more than its share*. It can't give every other tenant *their own engine*. When a single tenant's *legitimate* peak is a big fraction of shared capacity, you've outgrown throttling and need isolation.

Trisha's message to Lavanya Kamath, head of product, arrives at 09:31: *"We pay for the enterprise plan. Why are my store managers watching spinners?"* By 10:00, three small buyers have asked support whether NexusCommerce is "the platform that goes slow on Mondays".

### Month 3, Thursday, 14:12: the region goes dark

The home region has a major networking incident. Azure's status page confirms it within minutes. NexusCommerce's pilot light in the paired region was meant to take over. It took **2 hours 10 minutes**: a vCPU quota request, a Key Vault secret that only existed in the home region, and a DNS record nobody had tested. Total downtime: **3 hours 40 minutes**, for **every** buyer, including the German group that signed seven weeks earlier.

Himani Ranade, the CFO, writes one line on the incident review: *"One region, one bad afternoon, every customer. Explain that to the German group's lawyers."*

### Month 4: active-active in a hurry

Darshan Rane's Orders team, stung by the outage, switches on **Cosmos DB multi-region writes** for the `orders` container across the UK and West Europe, and sets Front Door to latency-based routing. "Now we're active-active," says someone at stand-up. Within nine days:

- **Tuesday 11:42:07.310** Trisha's head office ERP, which runs in a cloud region in the Netherlands and is routed to West Europe, amends order `PO-77120` from **40 to 400 pallets** of compost.
- **Tuesday 11:42:07.590** A store manager in Manchester, routed to the UK, changes the delivery date on the **same order**.
- Both regions accept the write. Both replicate. **Last-writer-wins** keeps the store manager's document, which still says **40 pallets**. The quantity change silently disappears. 360 pallets never ship in the middle of a promotion.
- Same week: two credit reservations for Trisha's chain, one in each region, both read **52,000** of available credit and both reserve **45,000**. The chain is overcommitted by **38,000**.
- Same week: the German group's data protection officer asks why their order history is being replicated to a UK region. Their contract says EU only.

Lavanya doesn't raise her voice. "A credit limit is a promise to a finance director. It can't be *eventually* anything."

### The whiteboard

Vaibhav Kulshreshtha, the CTO, gathers everyone. "Three crises, one root cause: we built one big shared everything. I'm not approving a rewrite. I want a unit we can copy, and a way to move tenants into it one at a time."

Charu nods. "Give me a template and a registry, and I'll stamp them out."

Himani: "Before anyone copies anything: what does each copy cost, and what does it buy?"

You draw three boxes:

| Problem | Pattern | What it buys |
|---|---|---|
| Trisha slows everyone; a bad deploy hits everyone; EU data must stay in the EU | **Deployment Stamps** | Isolation, a bounded blast radius, residency by placement |
| Australian buyers wait 1.2 s for a catalogue search served from the UK | **Geode** | Any nearby node can answer catalogue reads |
| A region outage takes everyone down; writes conflict across regions | **Multi-region active-active**, done per data type | Survival without losing writes or breaking promises |

> 🔗 **Deep dive:** The physics and the theory behind multi-region (RPO, RTO, the DR ladder, CRDTs, version vectors) are already covered in [System Design · Ch 11 · Multi-region and disaster recovery — The core mechanism in plain English](#sd-multi-region/h-the-core-mechanism-in-plain-english). This chapter assumes them and focuses on the **patterns** and how they **compose**.

## Pattern: Deployment Stamps

### The core mechanics

**In plain English:** a **deployment stamp** (also called a **scale unit** or a **cell**) is a complete, independent copy of your application stack: compute, databases, queues, caches, secrets and monitoring. Each stamp serves a defined group of **tenants**. A tenant is a customer organisation, here a buyer or supplier company. To grow, you don't make the one stack bigger. You **add another stamp**.

Above the stamps sits a small **control plane**: the part of the system that *manages* stamps rather than serving business requests. Its heart is a **stamp registry** that records which tenant lives in which stamp. The stamps themselves are the **data plane**: they do the actual work.

**The everyday analogy: a franchise kitchen.** A restaurant chain doesn't build one enormous kitchen for the whole country. It opens branches. Every branch has its own cooks, fridge and ovens, built from the same blueprint. A 200-person wedding party in one branch doesn't slow down dinner in the others. Head office keeps two things: the **blueprint** (your Bicep templates) and the **address book** (which customers belong to which branch). When a branch is full, head office opens a new one rather than squeezing more tables into the old.

The algorithm, step by step:

1. **Define the stamp.** Write one template for everything a group of tenants needs. Load-test one stamp to find its **red line**: the load where latency breaks your SLO.
2. **Define capacity in tenant units.** Turn each tenant's expected peak into a number of "units" so you can add them up.
3. **Build the control plane.** A stamp registry (tenant → stamp, stamp → region, capacity, status), a provisioning pipeline, and a routing configuration.
4. **Place tenants.** On onboarding, a **placement policy** picks a stamp: the right geography first (residency), then the right tier (pooled or dedicated), then the stamp with the most headroom.
5. **Route requests.** Every request carries the tenant's identity. The edge works out the stamp and forwards the request there.
6. **Close full stamps.** When a stamp passes a threshold (say 70% of capacity), stop placing new tenants in it and provision a new stamp from the same template.
7. **Deploy in waves.** Roll every change out stamp by stamp: an internal canary stamp first, then a small one, then the rest.
8. **Rebalance rarely.** Move a tenant between stamps only with a rehearsed migration runbook.
9. **Retire cleanly.** Drain a stamp by migrating its tenants out, then delete it.

Here's NexusCommerce's stamp topology at the end of year 4:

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
    A3["Container Apps<br/>Trisha's chain only"] --> D3["Cosmos DB<br/>one tenant"]
  end
  FD --> A1
  FD --> A2
  FD --> A3
  FD -.->|"discovery lookups"| REG
  PROV -.->|"deploys in waves"| S1
```

Three kinds of stamp appear in that picture, and each one answers a different crisis:

| Stamp kind | Who lives there | Why | NexusCommerce example |
|---|---|---|---|
| **Pooled** | Many small and medium tenants | Cheap per tenant; good enough isolation from *other stamps* | `uk-1`, `uk-2`: about 300 buyers each |
| **Dedicated** | One very large or very demanding tenant | Their peak can't hurt anyone else, and they can have their own maintenance window | `uk-ent-1`: Trisha's chain |
| **Geography-bound** | Tenants whose contracts require a data location | Residency by **placement**: the data never had a reason to leave | `eu-1`: the German buying group and other EU buyers |

A stamp has a lifecycle of its own. Charu's team tracks every stamp through these states in the registry:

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

> **Aha!** A stamp is a **bulkhead at infrastructure scale**. A bulkhead inside a service isolates thread pools; a stamp isolates *everything*: database throughput, queues, deploys, even the region. The 09:00 Monday problem simply cannot cross a stamp boundary.

> 🔗 **Deep dive:** The bulkhead idea itself is covered in [System Design · Ch 8 · Rate limiting and fault tolerance — Bulkheads: isolate the blast radius](#sd-resilience/h-bulkheads-isolate-the-blast-radius), and in this track in [Chapter 9](#dp-resilience).

**Blast radius, in numbers.** With one shared deployment, a bad release or a poisoned configuration hits **100%** of tenants. With eight stamps and a wave plan of *canary stamp → 1 stamp → 3 stamps → the rest*, a bad release caught in the first wave reaches only the internal canary plus about **3%** of tenants. That one number is often what wins the budget.

> **Watch out!** Stamps don't make your deploys safer *by themselves*. They make them safer only if you actually deploy in waves, watch each wave's health, and stop. A pipeline that deploys to all eight stamps in parallel has eight stamps and a blast radius of 100%.

> 🔗 **Deep dive:** Canary-style rollouts and automated rollback are covered in [Services · Ch 9 · Zero-downtime deployments — Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting). Stamps give you a natural *unit* to canary.

**A cousin worth knowing: shuffle sharding.** With plain stamps, every tenant in `uk-1` shares the same fate. Shuffle sharding gives each tenant a *random combination* of, say, 2 workers out of 8. Two tenants rarely share both workers, so one poisonous tenant hurts very few others completely. It's an advanced isolation technique described publicly in the AWS Builders' Library. NexusCommerce doesn't need it yet; dedicated stamps for its few whales are simpler.

### Pattern boundaries

**When to use it**: the exact architectural triggers:

- One deployment is hitting a **hard limit** you can't raise: a per-account, per-namespace or per-subscription quota, or a database's maximum throughput.
- A **single tenant's legitimate peak** is a large fraction (as a rule of thumb, more than 10–20%) of shared capacity. That's the noisy-neighbour trigger.
- **Data residency** requires tenants' data to live in specific geographies.
- You need to **bound the blast radius** of deploys, configuration changes and failures to a fraction of customers.
- Enterprise tenants demand **isolation** contractually: dedicated infrastructure, their own maintenance windows, their own encryption keys.
- You need predictable **scale-out**: "one more stamp per 300 buyers" is a plan a CFO can read.

**When NOT to use it**: over-engineering traps:

- **Few tenants, far from any limit.** Twenty buyers on one healthy stack need per-tenant throttling and partitioning, not a fleet.
- **The workload isn't tenant-partitionable.** If every request needs everyone's data (a global marketplace search, a social graph), stamps fragment the data and every query becomes a cross-stamp fan-out.
- **No automation.** Stamps without infrastructure as code and a deployment pipeline become **snowflakes**: eight slightly different environments, each with its own surprises. That's worse than one.
- **Single-tenant products.** There's nothing to partition.
- **As a first response to slowness.** Profile first. Most "we need stamps" conversations at small scale are really "we need an index".

**Hard boundaries and trade-offs:**

| Boundary | What breaks | What NexusCommerce does |
|---|---|---|
| **Stamp count vs ops cost** | Every stamp has a fixed baseline: minimum replicas, a database, a namespace, monitoring, alerts and on-call attention. 40 nearly empty stamps cost a fortune | Pooled stamps sized for \~300 buyers; dedicated stamps only above a revenue and load threshold |
| **Cross-stamp queries** | Prerna sells to buyers in six stamps. "All my orders" is now a six-way fan-out | A supplier read model fed by events from every stamp ([Chapter 4](#dp-cqrs-event-sourcing)), stored per geography for residency |
| **Shared global services** | Identity, the stamp registry and the catalogue are shared by every stamp. If they fail, *all* stamps fail: a hidden single point of failure | The data plane must keep working with the control plane down (see below) |
| **Tenant migration** | Moving a tenant between stamps is a live data migration with a write freeze | Rare, rehearsed, runbook-driven, never automatic |
| **Version skew** | During a wave rollout, stamps run different versions. Shared contracts (events, the registry API) must work across versions | Backwards-compatible contracts; expand-then-contract schema changes |
| **Capacity planning** | Stamps fill unevenly; a stamp that's "full" at 70% looks wasteful | Accept the headroom: it's what absorbs a tenant's promotion |

> **Boundary check:** stamps isolate tenants **from each other**. They do nothing for a tenant whose own load exceeds one stamp: that tenant needs scale-out *inside* its stamp, or a stamp that's partitioned internally ([Chapter 5](#dp-sharding-index-static)).

**The rule that makes stamps work: static stability.** The data plane must keep serving when the control plane is down. In plain English: if the stamp registry, the provisioning pipeline or the global dashboard disappears, every stamp carries on serving its existing tenants. You lose the ability to *onboard* or *move* tenants for a while. You don't lose the ability to *take orders*. NexusCommerce enforces this by giving every stamp a **local copy** of its own placements, kept fresh from the registry's change feed.

> **Watch out!** The most common stamp failure isn't a stamp. It's the thing **all** stamps quietly depend on: a shared identity configuration, a global cache, a single certificate, a shared App Configuration store. Draw every arrow that leaves a stamp. Each one is a potential "everyone is down" headline.

### Monolith vs distributed

You can apply the stamp *idea* long before you have a fleet. Inside one deployment, "logical cells" give you some of the isolation for a fraction of the cost:

| Concern | Inside one deployment ("logical cells") | Deployment stamps ("physical cells") |
|---|---|---|
| **Isolation unit** | A tenant partition key, per-tenant limits, per-tenant queues | The whole stack |
| **Noisy neighbour** | Throttling plus partitioned throughput; tenants still share CPU and the database | Complete: separate compute and data |
| **Blast radius of a bad deploy** | 100% of tenants | One stamp per wave |
| **Residency** | One region for everyone | A stamp per geography |
| **Cost** | Lowest | A baseline per stamp |
| **Operations** | One thing to run | A fleet to manage |
| **Cross-tenant queries** | Easy | Needs a global read model |
| **NexusCommerce stage** | Years 1–3 | Year 4 onwards |

The progression usually looks like this:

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

> **Aha!** If you design years 1–3 with a tenant ID on every record, every message and every log line, moving to stamps in year 4 is a *migration*. If you didn't, it's a *rewrite*. Vaibhav's "no big-bang rewrites" rule paid off here.

### Azure and C# implementation

**The algorithm in plain English, for NexusCommerce:**

1. Keep one **Bicep template** for a stamp: a Container Apps environment, the service apps, a Cosmos DB account, a Service Bus namespace, a Key Vault, Application Insights.
2. Deploy the template once per stamp, each into its own resource group (or subscription, for limit isolation).
3. Keep the **stamp registry** in a small global Cosmos DB account, readable in every region.
4. On onboarding, run the **placement policy** and write the tenant's placement.
5. Clients call a **discovery endpoint** once to learn their stamp code. Front Door caches the answer at the edge.
6. Clients call `/s/{stamp}/api/...`. A **Front Door rule set** routes each stamp prefix to that stamp's origin group.
7. Inside the stamp, a **guard** checks that the signed-in tenant really lives here, using the stamp's local copy of its placements. If not, it answers `421 Misdirected Request` and the client re-runs discovery.

**Three ways to route a tenant to its stamp.** Choose deliberately:

| Option | How it works | Strength | Where it breaks |
|---|---|---|---|
| **1. Hostname per stamp** | `uk-1.api.nexuscommerce.example`; clients learn their host at sign-in | Front Door routes by host with no lookup at all | Clients hard-code hostnames; moving a tenant means every client must re-discover |
| **2. Path or header with Front Door rules** | `/s/eu-1/...` or a header; one rule per **stamp** overrides the origin group | No extra hop; rules scale with stamps, not tenants | Rule counts are limited (check the current Front Door limits), so never write one rule per *tenant*; the hint comes from the client, so the stamp must verify it |
| **3. A routing service** | A thin reverse proxy looks up tenant → stamp per request | Clients know nothing about stamps; moves are invisible | An extra hop and a global component **you** must keep alive in every region |

NexusCommerce picks **option 2**, with discovery cached at the edge. Here's one buyer's first two calls of the day:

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

**The registry's data model.** Small, boring and critical:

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

**The placement policy.** Residency first, then tier, then headroom:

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
            throw new NoStampCapacityException(request.Geography);   // pages Charu's team, not the buyer
        }

        return chosen;
    }
}
```

**The discovery endpoint, cached at the edge.** The response says nothing sensitive: just a stamp code. That's what makes it safe to cache publicly at Front Door for a few minutes.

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

*(Shape only: check the `HybridCache` API for your .NET version; it ships in the `Microsoft.Extensions.Caching.Hybrid` package.)*

**The stamp guard.** Never trust a routing hint for authorisation. The path says `eu-1`; the guard checks that the *token's* tenant really lives in `eu-1`, using the stamp's **local** placement copy so the guard keeps working if the global registry is down (static stability):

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

> **Try this yourself:** Write an integration test that signs in as a tenant placed in `uk-1` and calls `/s/eu-1/api/orders`. You should get `421`, never data. Then stop the global registry container and run the happy path again. It must still pass. That's static stability, proven in CI.

**The stamp template in Bicep.** One module, deployed once per stamp. *Shape only: check API versions and required properties before using; zone redundancy, for example, needs a VNet-integrated environment.*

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

> **Aha!** Notice what's *not* a parameter: the architecture. Every stamp gets the same services, the same settings and the same images. The only differences are its name, its region and its size. The moment someone adds `if (stampCode == 'uk-ent-1')` to a template, you've started growing snowflakes.

**Front Door: one rule per stamp.** The rule set maps each `/s/{stamp}/` prefix to that stamp's origin group. *Shape only: check the condition and action names, and the path format, against the current Front Door rule-set reference.*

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

**Sizing a stamp on a napkin.** Charu load-tests one `uk-1`-sized stamp:

- It holds **1,800 requests per second** at p95 under 400 ms before latency bends.
- Its Cosmos DB account is capped by autoscale at a maximum Charu chose to keep the bill bounded.
- NexusCommerce defines **1 tenant unit** as a peak of 5 requests per second plus that load's share of database throughput.
- Compute allows 1,800 ÷ 5 = **360 units**. The database allows a little more. The **smaller** number wins: 360.
- Close at 70%: **252 units** per pooled stamp, which is about 300 typical buyers.
- Trisha's chain peaks at 400 requests per second, which is **80 units**, and promotions triple that to **240**. That's nearly a whole stamp, so she gets a dedicated one.

> **Mini-challenge:** A new APAC buyer estimates 30 units at peak. `apac-1` is at 210 of 252 usable units. What does the placement policy do, and what should Charu's team do before the buyer goes live?

<details><summary>Answer</summary>

210 + 30 = 240, which is still under 252, so the policy places the buyer in `apac-1`. But that leaves only 12 units of headroom, and the stamp will cross 70% of capacity with the buyer's first promotion. Charu's team should mark `apac-1` as `Closed` straight after this placement and start provisioning `apac-2` now: a new stamp takes a pipeline run plus validation, and you want it `Open` *before* the next APAC buyer signs, not after.

</details>

**Container Apps per stamp.** Each stamp gets its own Container Apps **environment**, the boundary for networking, scaling and logs. Inside it, the services scale on HTTP concurrency or KEDA rules exactly as before. Two settings matter more in a fleet than in a single deployment: **`minReplicas` of at least 2** per stamp (every stamp is somebody's whole platform), and a **`maxReplicas` that fits your regional vCPU quota across all stamps in that region**. Charu keeps a quota dashboard per region because five stamps in `uksouth` share one subscription quota unless you split subscriptions.

**The tenant migration runbook.** Moving a tenant is a live data migration. NexusCommerce moved Trisha's chain from `uk-1` into the new dedicated `uk-ent-1` with this runbook:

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
              (residency and audit evidence for Himani).

ROLLBACK
- Before step 6: unfreeze A. Nothing else changed.
- After step 6: run this runbook in reverse (B -> A). Never just flip the registry back:
  B has accepted writes that A doesn't have.
```

The same runbook as states, which is how the migration tool tracks it:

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

> **Production war story:** Ritesh Dutta wrote the first version of the migration tool, and it worked beautifully in the test stamp. On the first real move, a small buyer's **credit holds** never expired. The holds' expiry timers were **scheduled Service Bus messages** sitting in the old stamp's namespace, and the tool copied data but not scheduled messages. Three days later the timers fired in a stamp that no longer owned the tenant, and the guard rejected them. Ritesh found it himself from the dead-letter queue, added step 4's "move scheduled messages" line, and added a check that counts scheduled messages per tenant before the flip. Darshan's comment in the review: "That's exactly the bug the runbook exists to catch. Now it will."

> 🔗 **Deep dive:** Moving data between partitions without downtime is the same family of problem as resharding, covered in [System Design · Ch 4 · Replication, partitioning and sharding — Resharding without downtime](#sd-replication-sharding/h-resharding-without-downtime). Messaging-specific DR copying is in [Messaging · Ch 11 · Operations and 3 AM war stories — Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied).

> 🔗 **Deep dive:** The multi-tenancy options behind stamps (shared everything, database per tenant, stamps) are compared in [Services · Interview bank · Principal — Q52, the white-label multi-tenancy question](#services-interview-principal/h-q52-swiftbite-wants-to-offer-a-white-label-ordering-platform-to-restaurant-chains-which-multi-tenancy-pattern-would-you-choose), and cell-based architecture in [System Design · Interview bank · Tier 3 — Q52](#sd-interview-tier3/h-q52-when-would-you-say-no-to-microservices-for-a-new-pulsestream-product-and-when-would-you-use-a-cell-based-architecture).

## Pattern: Geode

### The core mechanics

**In plain English:** a **geode** (short for *geographical node*) is a copy of a backend deployed in a region, where **every copy can serve any request from any user**. There's no "home": a buyer in Sydney and a buyer in Frankfurt can each be served by whichever geode is nearest and healthy. That only works because the data behind the geodes is **replicated to every region**. A global router (Front Door) sends each user to the closest healthy geode; if one fails, the next-closest quietly takes over.

The difference from stamps is the heart of this chapter:

| | Deployment stamp | Geode |
|---|---|---|
| **Who can it serve?** | Only the tenants placed in it | Anyone |
| **Data** | Partitioned: each stamp has its own tenants' data | Replicated: every geode sees all the data |
| **Routing question** | "Which stamp owns this tenant?" | "Which node is nearest and healthy?" |
| **Main benefit** | Isolation, residency, bounded blast radius | Latency and availability for global users |
| **Main cost** | Fleet management, cross-stamp queries | Replication cost and replication lag in every region |

**The everyday analogy: airport coffee kiosks with one loyalty card.** A coffee chain puts identical kiosks in every airport. Wherever you land, you walk to the nearest one. They all serve the same menu, and your loyalty points work everywhere, because the points database is shared across the whole chain. If the kiosk at gate 12 is closed, you walk to gate 20. You never have a "home kiosk".

The algorithm, step by step:

1. **Find the requests that don't need a home.** Read-heavy requests over data that can legally and sensibly live everywhere.
2. **Replicate that data to every geode region**: Cosmos DB global distribution for documents, Blob Storage plus Front Door caching for files.
3. **Deploy identical, stateless compute** to every geode.
4. **Route by latency, with health probes.** Every geode is a first-choice origin; Front Door picks the fastest healthy one.
5. **Decide how writes work.** Either *read local, write home* (one write region, the SDK sends writes there) or *multi-region writes* with an explicit conflict policy.
6. **Handle replication lag.** Use session consistency so a user always sees their own writes, even if their next request lands in a different geode.
7. **Keep headroom.** Each geode must be able to absorb a neighbour's traffic when the neighbour fails.

For NexusCommerce, one domain fits perfectly: the **catalogue**. Product descriptions, specifications, images, list prices and supplier catalogues are the same for everyone, aren't personal data, and are read thousands of times for every write. Buyer-specific **contract prices**, on the other hand, stay in the buyer's stamp.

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

Here's what a Sydney buyer experiences, and what happens when Prerna updates her paint range from the UK at the same moment:

```mermaid
sequenceDiagram
  participant PR as Prerna in the UK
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

> **Aha!** The Australian chain's complaint was never "the UK servers are slow". It was **physics**: four sequential calls across a \~280 ms round trip. A geode doesn't make the code faster. It moves the code and the data next to the user, so the round trips are short.

> 🔗 **Deep dive:** Why distance dominates latency, and the rough round-trip times between regions, are covered in [System Design · Ch 11 — Data in many regions: the speed of light is a law, not a guideline](#sd-multi-region/h-data-in-many-regions-the-speed-of-light-is-a-law-not-a-guideline).

**Geodes and stamps, side by side.** The two patterns often appear in the same diagram, so it's worth seeing them in one place:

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

**When to use it**: the exact architectural triggers:

- Users are **spread across continents** and the latency SLO can't be met from one region.
- The workload is **read-heavy** and the reads don't need a tenant's home stamp: catalogues, reference data, public content, product search.
- The data can **legally live everywhere**: no personal data, or personal data you're allowed to replicate.
- You want **availability by redundancy**: losing a region should mean "slightly slower", not "down".
- Writes are **rare, idempotent or naturally mergeable** (a product description where the latest edit should win anyway).

**When NOT to use it**: over-engineering traps:

- **Data residency applies.** Replicating EU buyers' personal data or order history to Australia because "geodes replicate everything" is a contract breach, not an architecture.
- **Strong global invariants.** Stock levels, credit limits and anything that must never go below zero can't be written independently in four places.
- **Write-heavy, conflict-prone data**, like orders being amended by several people.
- **Users are in one geography.** A single region with zones, plus Front Door caching for static content, is far cheaper.
- **Most of the "slowness" is chattiness**, not distance. Fix 11 calls per screen with aggregation ([Chapter 7](#dp-gateway-bff)) before buying three more regions.

**Hard boundaries and trade-offs:**

| Boundary | What breaks | Mitigation |
|---|---|---|
| **Cost multiplies per region** | Compute in every region; in Cosmos DB, provisioned throughput applies in each region you add, so four regions mean roughly four times the throughput bill (check current pricing) | Geode only the read path that needs it; autoscale; let Front Door cache what it can |
| **Replication lag** | A user writes in one geode and reads from another a moment later | Session tokens for read-your-writes; route a user's writes and immediate reads to the write region |
| **Consistency limits** | With multi-region writes, the strongest consistency level isn't available (check the docs for current rules) | Keep invariants out of geodes; use single-writer data for them |
| **Residency vs "everywhere"** | The pattern's premise collides with law and contracts | Scope a geode fleet to a residency boundary, or geode only non-personal data |
| **Capacity headroom** | When one geode fails, its users land on the next nearest, which must absorb them | Size each geode for its own peak plus a neighbour's share; keep `minReplicas` high enough |
| **Cold caches on failover** | A geode that suddenly gets a neighbour's traffic starts with cold caches | Keep caches warm with real traffic (every geode serves live users) |
| **Silent slow geodes** | If a geode's local replica is unavailable, the SDK may fail over reads to a distant region: the geode is "up" but slow | Readiness checks local read latency, so Front Door prefers healthier geodes |

> **Boundary check:** a geode is for data that can be **everywhere**. The moment a piece of data has a legal home, an owner who must approve changes, or an invariant, it belongs in a stamp, not a geode.

### Monolith vs distributed

A geode is a **deployment topology**, not a service granularity. You can geode a monolith: deploy the whole app to four regions over a globally replicated database. You can also geode just one microservice. NexusCommerce does the latter.

| | A monolith as a geode | One service as a geode |
|---|---|---|
| **What's replicated** | The whole app and its whole database | Only the catalogue service and catalogue data |
| **Residency** | Very hard: personal data replicates with everything else | Easy: only non-personal data goes global |
| **Cost** | Every feature pays the multi-region bill | Only the latency-critical read path pays |
| **Writes** | Every write in the app faces conflicts or a far write region | Only catalogue writes, which are rare |
| **Good fit** | A global, read-mostly product with no residency rules | A platform where one domain is global and the rest is tenant-bound |

Inside one process, the nearest equivalent of a geode is a **read replica or a local cache**: serving reads from a nearby copy and accepting that it may be a little stale. A geode is that same trade-off, stretched across continents.

### Azure and C# implementation

**The algorithm in plain English:**

1. Create a catalogue Cosmos DB account with **four read regions** and **one write region** (UK South). Supplier edits are rare, so single-writer is enough.
2. Deploy the catalogue API to a Container Apps environment in each of the four regions.
3. Tell each instance which region it runs in. The Cosmos DB SDK then reads from that region first and sends writes to the write region automatically.
4. Put all four geodes in **one Front Door origin group at the same priority**, so Front Door routes by latency among healthy geodes.
5. Return the Cosmos DB **session token** to clients after a write, and accept it on later reads, so a supplier always sees her own edit even if Front Door moves her to another geode.
6. Make readiness check **local read latency**, so a geode with a sick local replica steps aside.

**The Cosmos DB account.** *Shape only.*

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

**Front Door: every geode is first choice.** The origin group and probe settings are already covered in the System Design chapter; the only geode-specific decision is that **all four origins share priority 1**, so latency decides.

> 🔗 **Deep dive:** The full Bicep for an origin group with health probes is in [System Design · Ch 11 — Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes). For geodes, give every origin `priority: 1` and an equal weight, and set `additionalLatencyInMilliseconds` to decide how close to "fastest" an origin must be to share traffic.

**The catalogue client, region-aware.** Each geode reads its own region from configuration:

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

*(Shape only: check `CosmosClientOptions` names for the SDK version you install.)*

**Read-your-writes across geodes.** Prerna saves a product in the UK geode. A minute later the UK geode is marked unhealthy and Front Door sends her to West Europe, whose replica may lag by a moment. Without care, her edit seems to vanish. The fix: hand the client the **session token** after the write, and pass it back on reads:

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

> 🔗 **Deep dive:** Session tokens across stateless servers are explained properly in [System Design · Ch 7 · CAP, PACELC and consistency models — Session tokens across stateless servers](#sd-consistency/h-session-tokens-across-stateless-servers). The geode twist is only that the "next server" may be on another continent.

**Readiness that notices a sick local replica.** A geode should only tell Front Door "send me traffic" if it can serve reads quickly *from its own region*:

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

*(Shape only: check how your SDK version exposes contacted regions in `Diagnostics`. Cache this check's result for a few seconds: Front Door probes from many edge locations. [Chapter 12](#dp-ops-security) covers protecting health endpoints.)*

> **Watch out!** Region names come in two spellings: the display name ("UK South") and the programmatic one (`uksouth`). Compare like with like, or every geode will report itself as "not local" and Front Door will mark the whole fleet unhealthy at once.

**Search in a geode.** If catalogue search uses Azure AI Search, each geode region needs its own search service, fed from its local Cosmos DB replica. Search services don't replicate across regions for you, so plan an indexer (or a change-feed pusher) per region, and expect each region's index to lag the write region slightly. Check the current indexer support for your data source.

## Pattern: Multi-region active-active

### The core mechanics

**In plain English:** in an **active-active** design, every region serves real users all the time. There's no standby waiting to be woken up. Stateless compute is the easy part. The hard part is data: if two regions both accept writes, they can change the same thing at the same moment, and something has to decide what's true.

The System Design track teaches the theory: RPO and RTO, the DR ladder, CRDTs, version vectors and failover runbooks. This chapter's job is the **pattern-level decision**: how active-active composes with stamps and geodes, and how to choose a write strategy per data type so you get survival **without** the lost writes of month 4.

> 🔗 **Deep dive:** Conflict strategies (last-writer-wins, application merge, CRDTs) are explained in [System Design · Ch 11 — Conflicts: when two regions disagree](#sd-multi-region/h-conflicts-when-two-regions-disagree), and the three data shapes (single writer, home region, multi-writer) in [Choosing a multi-region data shape](#sd-multi-region/h-choosing-a-multi-region-data-shape).

**The everyday analogy: two branches of the same bank.** Both branches are open, and either can serve you. Your current account has one **home branch** that holds the official ledger; the other branch can look you up and pass your request along. Shared things that can't go wrong, like the leaflet rack, are simply stocked in both. And a joint shopping list that two people edit at once can be merged by putting both lists together. Each kind of thing gets the rule that suits it.

**The key idea: active-active at the system level, single-writer at the record level.** NexusCommerce doesn't make every record writable everywhere. It gives every **stamp** a **home region** and a **partner region inside the same geography**, and crosses the pairs so both regions carry live traffic:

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

Both regions are busy every day: West Europe is home for `eu-1`, North Europe is home for `eu-2`. Each tenant's records have exactly **one writer**, so there's nothing to conflict. If West Europe fails, North Europe promotes `eu-1`'s replica and carries both stamps. Both regions are inside the EU, so residency holds even during a failover.

> **Aha!** This is the "home region" shape from the System Design chapter, applied at the **stamp** level. A stamp gives you a natural unit of homing: you don't need to home 2,600 tenants individually, just a handful of stamps.

**Classify every data type before choosing anything.** NexusCommerce's data map:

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

1. **Classify each data type** into one of the five groups above. Write the classification down; it's an architecture decision record, not a hunch.
2. **Home every stamp** in a region, with a **partner region inside the same residency boundary**. Cross the pairs so both regions are live.
3. **Single-writer data** (orders, credit) is written only in the stamp's current home region. Its partner holds a replica.
4. **Global reference data** (the catalogue) is served by geodes, with one write region.
5. **Mergeable data** (requisition lists) lives in a separate **multi-region-write** account in the stamp pair, with an explicit, tested merge.
6. **Global invariants that must survive an outage** (Trisha's credit limit) use **allocation**: a pre-agreed slice of the limit that the partner may spend while the home region is down.
7. **On a regional failure:** detect, **fence** the old home, promote the partner, update the registry, and let Front Door follow the registry.
8. **Failback** is a planned, reconciled operation in a quiet window, never automatic.

**Why last-writer-wins lost 360 pallets.** Here's month 4's bug as a sequence. Both writers replaced the *whole* order document:

```mermaid
sequenceDiagram
  participant ERP as Trisha's ERP via West Europe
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

Last-writer-wins didn't malfunction. It did exactly what it promises: keep one *whole document* and throw the other away. The real bug was choosing a **document-overwrite** model for data with **two concurrent writers**. Here's the ladder of fixes, from best to last resort:

| Rung | Technique | How it removes the lost write | NexusCommerce uses it for |
|---|---|---|---|
| 1 | **Don't have two writers** | Each record has one home; the other region forwards or waits | Orders, credit holds, invoices |
| 2 | **Write operations, not documents** | Append "amend quantity to 400" and "change date" as separate events; both survive and the order is rebuilt from them | Order amendments ([Chapter 4](#dp-cqrs-event-sourcing)) |
| 3 | **Merge per field** | Keep a version per field, so a date change and a quantity change don't collide | Supplier product records in the catalogue |
| 4 | **Merge with business rules** | A stored procedure or worker merges both versions | Requisition lists (union of lines) |
| 5 | **Park it for a human** | Genuine business conflicts go to a review queue | Anything rung 4 can't decide |
| 6 | **Last-writer-wins** | It doesn't. It picks one | Only "latest value is the truth" fields: a display name, a logo URL |

> **Watch out!** LWW also trusts clocks. The `_ts` property is set by the region that accepted the write, so two regions' clocks decide which business change survives. For anything that matters, don't let a clock comparison be your business rule.

> 🔗 **Deep dive:** Why timestamps can't order events, and what Lamport and vector clocks do instead, is answered in [System Design · Interview bank · Tier 2 — Q36](#sd-interview-tier2/h-q36-why-can-t-we-just-use-timestamps-to-order-events-explain-lamport-clocks-and-vector-clocks).

**Credit limits: the invariant that can't be multi-writer.** "Trisha's chain may not owe more than its limit" is a **global invariant**: it depends on *every* reservation. Two regions each checking it locally will each approve, exactly as in month 4. NexusCommerce's answer has two parts:

1. **Normal days:** credit is single-writer in the stamp's home region. Partner regions forward credit checks to the home, even if that costs a cross-region round trip.
2. **Outage days:** an **allocation** (also called escrow). Lavanya and Himani agree that a partner region may approve up to a fixed **outage allowance** (say 10% of the limit) while the home region is unreachable. The partner tracks what it has spent in its own single-writer counter. When the home region returns, the two are reconciled. The promise to the finance director holds: the chain can never exceed its limit plus a pre-agreed, bounded allowance.

> **Aha!** Allocation turns one global invariant into several **local** invariants that each region can check alone. It's the same trick as splitting a flash sale's stock into per-region allocations. It costs flexibility (a region can run out of its slice while another has plenty) and buys availability.

### Pattern boundaries

**When to use it**: the exact architectural triggers:

- The **RTO** for a regional outage is minutes or less, and a standby you have to wake up can't meet it.
- Users in several geographies need **local write latency**, not just local reads.
- The business has accepted, in writing, the **per-data-type rules**: what's single-writer, what merges, what pauses during a failover.
- You can afford **N+1 capacity**: every region can carry its partner's load.
- You have the **operational maturity** to rehearse regional failover in production.

**When NOT to use it**: over-engineering traps:

- **Active-active for everything** because it sounds safest. Most data is better as single-writer with a fast, rehearsed failover.
- **The RTO is hours.** Warm standby or pilot light is far cheaper and far simpler.
- **The data's core is invariants** (money, stock, credit) and you haven't designed allocations or a pause.
- **You haven't classified your data.** Switching on multi-region writes at account level and hoping is how month 4 happened.
- **You can't rehearse.** An untested active-active design fails in new and exciting ways.

**Hard boundaries and trade-offs:**

| Boundary | What it means | NexusCommerce's answer |
|---|---|---|
| **Cost roughly doubles** | Two live regions each sized to carry both loads ≈ 2× compute for tier-1 services; replicated throughput in every region; cross-region data transfer; more on-call | Active-active only for orders, credit and pricing; warm partners sized smaller with fast scale-out; geodes only for the catalogue |
| **Conflict resolution limits** | LWW loses writes; custom merges must be written and tested per type; some conflicts need humans | The six-rung ladder above; conflict metrics per container |
| **Residency vs failover** | The partner region must be inside the same boundary, and so must backups and logs | EU stamps pair only with EU regions; APAC pairing reviewed by legal per country |
| **Shared global services** | Identity, the stamp registry, Front Door itself and the catalogue write region are global | Static stability in stamps; the registry readable in every region; Front Door contingency documented |
| **Split brain** | Two regions both believing they're home for a stamp | Fencing before promotion; the registry is the single source of truth for "who is home" |
| **Failback** | The old home has writes the new one doesn't, and vice versa | Reconcile, then migrate back as a planned operation |
| **Invariants** | Global rules need one writer or allocations | Credit allocation; inventory reservations single-writer per stamp |

> **Boundary check:** active-active protects you from **losing a region**. It does nothing for a **bad deploy or bad data**, which replicates to every region in seconds. That's what stamps (blast radius) and backups (point-in-time restore) are for.

**Himani's cost question, answered.** She asked what each copy buys. Here's the table the board approved:

| Option | Rough infrastructure cost vs today | What it buys | What it doesn't |
|---|---|---|---|
| Today: one region, pilot light | 1× | Cheapest | 3h 40m outages; no residency; noisy neighbours |
| Stamps in one region per geography | \~1.3× | Isolation, residency, small blast radius | A region outage still takes that geography down |
| Stamps + warm partners + catalogue geodes | \~1.7× | Regional survival in minutes; local catalogue reads | Writes pause briefly during a failover |
| Full active-active, every service, multi-writer | \~2.2× and up | Near-zero RTO for everything | Conflicts everywhere; the month 4 bugs at scale |

The multipliers are Charu's model of *this* platform, not Azure prices; build your own with the pricing calculator. NexusCommerce chose the third row.

> 🔗 **Deep dive:** Turning infrastructure cost into a business number (cost per order) is covered in [Services · Ch 11 · Scale, reliability and cost — FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters).

### Monolith vs distributed

| | One process, one region | Many services, many regions |
|---|---|---|
| **"Concurrent writers"** | Two threads updating one row; the database's locks and transactions sort it out | Two regions updating one document, each with its own copy; no shared lock exists |
| **Conflict handling** | Optimistic concurrency (ETags, row versions) rejects the second writer | Conflicts are discovered *after* both writes succeed; you must merge or discard |
| **Invariants** | A transaction checks "limit not exceeded" atomically | One writer per invariant, or allocations |
| **Failover** | Restart the process | Detect, fence, promote, re-route, reconcile |
| **What carries over** | The habit of thinking "who else might write this?" | The same habit, with a 100 ms delay and no lock |

> **Aha!** Inside one database, the second writer **fails** (a concurrency error you can retry). Across regions, the second writer **succeeds**, and you find out later. That one difference is why active-active writes are a design problem, not a configuration switch.

### Azure and C# implementation

**The algorithm in plain English:**

1. Every stamp gets **two** Cosmos DB accounts: a **single-write** account (orders, credit) replicated to the partner region, and a small **multi-write** account (requisition lists) with a custom merge. Multi-region writes is an **account-level** setting, which is why they're separate.
2. Front Door has an **origin group per stamp** with the home at priority 1 and the partner at priority 2.
3. The registry records each stamp's **current home**. A failover runbook updates it; a small reconciler makes Front Door match the registry.
4. The multi-write account's container uses a **custom conflict resolution procedure** for requisition lists.
5. Anything the procedure can't merge, and every conflict on containers that use the conflicts feed, goes to a **review queue** worker.

**The multi-write account and its merge procedure.** *Shape only. At the time of writing, a container's conflict resolution policy is set when the container is created, and custom policies apply to the API for NoSQL; check the current docs.*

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

The merge procedure takes the **union of lines** by `lineId`, and for each line keeps the version with the higher per-line `rev`. A removed line is kept as a tombstone, so a removal on one side isn't undone by an old copy on the other. *Shape only: the resolver signature follows the Cosmos DB sample; check it against the current docs and test it with real conflicts.*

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

**The conflicts-feed worker.** For containers set to **custom without a procedure**, Cosmos DB parks conflicts in a **conflicts feed**. A background worker reads them and decides. NexusCommerce uses this for the rare catalogue edits that collide on the same field:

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

*(Shape only: check the `Conflicts` API in the `Microsoft.Azure.Cosmos` version you use. Emit a metric per parked conflict: a rising conflict rate is an early warning that two regions are writing data you thought had one writer.)*

**Failover, with fencing first.** When West Europe fails, `eu-1` moves to its partner. The order matters: fence, then promote, then route.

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

> 🔗 **Deep dive:** Fencing, split brain and "who presses the button" are covered in [System Design · Ch 11 — Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button), with a full [region-evacuation runbook outline](#sd-multi-region/h-a-region-evacuation-runbook-outline). NexusCommerce's runbook is the same, run **per stamp**.

**Making Front Door follow the registry.** A small reconciler compares the registry's "current home" for each stamp with Front Door's origin priorities, and fixes any drift. That makes the registry the single source of truth for routing, which is what prevents two people pressing two different switches.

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

**What a store manager sees during a failover.** The goal isn't "nobody notices". It's "nothing is lost, and the pause is short and honest":

```mermaid
journey
  title A store manager at Trisha's chain during a UK South failover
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

> **Try this yourself:** On a staging stamp pair, start a load test that amends orders and edits requisition lists, then fail the home region over in the middle. Afterwards, count: orders whose final quantity doesn't match the last amendment (should be zero), requisition lines lost (should be zero), and credit reservations that exceed the limit plus the allowance (should be zero). If any count is above zero, your classification or your merge is wrong.

> 🔗 **Deep dive:** Rehearsing all of this is covered in [System Design · Ch 11 — DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days). SwiftBite's simpler two-region design, for comparison, is in [Services · Ch 11 — Two regions: SwiftBite's multi-region design](#services-scale/h-5-two-regions-swiftbite-s-multi-region-design).

## How these patterns combine

The three patterns answer three different questions, and NexusCommerce needs all three answers at once:

- **Deployment Stamps:** *whose* data lives where, and how far can one failure spread?
- **Geode:** how close to the user can a read be served?
- **Active-active:** what keeps running when a whole region goes away?

Here's the full year-4 picture. One request from a German store manager touches every pattern in this chapter, and several from earlier ones:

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

How each pattern leans on the others, and on earlier chapters:

| Combination | How it works at NexusCommerce | Where the seam is |
|---|---|---|
| **Stamps + Geode** | Tenant data in stamps; shared, non-personal catalogue in geodes. The pricing engine in each stamp reads catalogue list prices from the **local** geode replica and applies the tenant's contract terms from its stamp | The catalogue's write region is a global dependency: if it's down, suppliers can't edit, but every stamp keeps selling |
| **Stamps + Active-active** | Each stamp is homed in one region with a partner in the same geography; pairs are crossed so every region is live | Fencing and the registry's "current home" must agree, or you get split brain per stamp |
| **Geode + Active-active** | Geodes are active-active by nature for reads; the catalogue uses one write region with automatic failover | Supplier edits pause briefly during a write-region failover, which is acceptable for a catalogue |
| **Stamps + Sharding** ([Chapter 5](#dp-sharding-index-static)) | A stamp is a coarse shard with the **tenant** as the shard key; inside a big stamp, Cosmos DB still partitions by tenant and order | Don't confuse the two levels: stamps isolate *tenants*, partitions spread *load* |
| **Stamps + CQRS** ([Chapter 4](#dp-cqrs-event-sourcing)) | Prerna's "all my orders" view is a read model fed by order events from every stamp, stored **per geography** so EU orders stay in the EU | Her portal queries two or three regional read models and merges: a small fan-out instead of a six-stamp one |
| **Stamps + Saga** ([Chapter 3](#dp-saga)) | Checkout's saga runs **inside** one stamp; nothing crosses a stamp boundary synchronously | Migrations must move saga state and scheduled messages with the tenant |
| **Stamps + Gateway routing** ([Chapter 7](#dp-gateway-bff)) | Stamp routing *is* gateway routing, done by Front Door's rule set on a stamp prefix | The routing hint comes from the client, so the stamp's guard re-checks it |
| **Stamps + Bulkhead** ([Chapter 9](#dp-resilience)) | A stamp is the coarsest bulkhead you can build; bulkheads inside the stamp still protect services from each other | A stamp doesn't protect a tenant from *itself*: per-tenant limits still apply inside |
| **Stamps + Gatekeeper, identity, config** ([Chapter 12](#dp-ops-security)) | One global gatekeeper, one identity provider, and App Configuration labels **per stamp** | These are the shared global services that must be built to outlive any single region |

> **Aha!** The composition rule is simple to say: **partition what has an owner, replicate what doesn't, and pair what must survive.** Tenant data has an owner, so it goes in a stamp. The catalogue has no owner among buyers, so it's replicated in geodes. Anything whose loss would stop the business is paired across regions.

Where each choice sits on effort against benefit. The placements are judgement calls for NexusCommerce, not measurements:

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

**The rollout, as it actually happened.** No big bang: one stamp, one tenant, one region at a time.

```mermaid
timeline
  title NexusCommerce moves to stamps in year 4
  Month 5 : Stamp template and registry built : uk-1 created from the existing deployment
  Month 6 : eu-1 opened in West Europe : German buying group migrated in
  Month 7 : uk-ent-1 opened for Trisha's chain : Catalogue geodes in four regions
  Month 8 : apac-1 opened in Australia East : First crossed pair in the EU
  Month 9 : First production region evacuation drill : Measured RTO 11 minutes for eu-1
```

## Production guardrails

**Stamps**

- [ ] One template for every stamp. No stamp-specific conditionals in infrastructure code.
- [ ] Every stamp is load-tested once to set its capacity in tenant units; the number is in the registry.
- [ ] Placement is residency first, tier second, headroom third, and it's code, not a spreadsheet.
- [ ] Stamps close for new tenants at a written threshold (NexusCommerce: 70%).
- [ ] Deploys go out in waves with a health gate between waves; a canary stamp holds only internal tenants.
- [ ] Static stability: every stamp serves its tenants with the global registry stopped. Tested in CI.
- [ ] The stamp guard rejects tenants that don't live in this stamp, with `421`.
- [ ] Every arrow leaving a stamp is listed, with an owner and a plan for when it fails.
- [ ] Tenant moves follow the runbook, including scheduled messages, idempotency keys, outbox rows and blobs.
- [ ] Per-region vCPU and service quotas are tracked across all stamps in that region.

**Geodes**

- [ ] Only non-personal or legally replicable data goes into a geode.
- [ ] Every geode can absorb its nearest neighbour's peak.
- [ ] Readiness checks *local* read latency, not just "process is up".
- [ ] Session tokens flow back to clients after writes, so users see their own edits in any geode.
- [ ] Region names are compared in one spelling everywhere.

**Active-active**

- [ ] Every data type is classified: single writer, global single writer, mergeable, replicated, residency-bound.
- [ ] Multi-region writes are enabled only on accounts that hold mergeable data.
- [ ] Every multi-write container has an explicit, tested conflict policy, and conflicts are counted.
- [ ] Global invariants use one writer or a written allocation agreed with finance.
- [ ] Partner regions are inside the same residency boundary, including backups and logs.
- [ ] Fencing comes before promotion in every runbook; the registry is the only "who is home" switch.
- [ ] Failback is planned and reconciled, never automatic.
- [ ] A region evacuation is drilled in production at least twice a year, and RTO and RPO are measured.

## War stories

> **Production war story: the stamp that wasn't the problem.** Two months after the stamps went live, every stamp started failing sign-ins at once. Nothing was wrong in any stamp. A certificate used to sign NexusCommerce's own internal service tokens was stored in **one** shared Key Vault in the UK, and a mistaken access-policy change removed every stamp's permission to read it. Eight perfectly isolated stamps, one shared secret, 100% blast radius. The fix: each stamp gets its own copy of every secret it needs, rotated by the pipeline, and the "arrows leaving a stamp" list became a quarterly review item.

> **Production war story: cells at hyperscale.** The largest cloud providers have described publicly how they build internal services as **cells**: many independent copies of a service, each serving a slice of customers, with a thin routing layer in front. The motivation they describe is the same as NexusCommerce's: a bad deploy, a poison request or a runaway customer should damage one cell, not the whole service. The lessons they share are also the same: keep the router as simple as possible, keep the control plane out of the request path, and deploy cell by cell.

> **Production war story: the replicated mistake.** A supplier's bulk upload in the APAC stamp contained a unit-of-measure bug that set every price per **pallet** to the price per **tin**. The catalogue geodes did exactly their job: within seconds the wrong prices were in all four regions. Active-active gave no protection, because the data wasn't lost: it was *wrong*. What saved the day was Cosmos DB's point-in-time restore of the affected supplier's documents into a side container, a diff, and a replay of the good versions. Nakul Sood added a validation step (price-per-unit sanity bands) to the catalogue import, which is the Quarantine idea from [Chapter 12](#dp-ops-security), applied to data.

## Interview corner

**1. What's the difference between a deployment stamp and a geode?**
A stamp serves only the tenants placed in it, over its own partitioned data, so it gives isolation, residency and a bounded blast radius. A geode can serve any user, over data replicated to every region, so it gives latency and availability. Stamps answer "whose data is where?"; geodes answer "how close can I serve this read?".

**2. One tenant's legitimate traffic slows every other tenant. Is throttling enough?**
Throttling stops a tenant exceeding its *share*. If a tenant's contracted, legitimate peak is itself a large fraction of shared capacity, throttling either breaks their contract or doesn't help anyone else. That's the trigger for isolation: a dedicated stamp, or partitioned throughput inside the stamp at minimum.

**3. Why did enabling Cosmos DB multi-region writes lose an order amendment, and how would you fix it?**
Two regions replaced the same whole document concurrently; last-writer-wins kept one document and discarded the other. Fix it by removing the second writer (home the tenant's orders in one region), or by writing operations instead of documents (amendments as events), or by merging per field. LWW is only right when "latest value wins" is genuinely the business rule.

**4. How do you keep a credit limit correct in an active-active design?**
Keep it single-writer in the tenant's home region and forward checks there. To stay available during an outage, give the partner region a pre-agreed allocation of the limit, tracked in its own counter, and reconcile afterwards. Never let two regions check a global invariant independently.

**5. What is static stability, and why does it matter for stamps?**
The data plane keeps working when the control plane fails. If the stamp registry or provisioning pipeline is down, existing tenants keep trading; you only lose the ability to onboard or move tenants. Without it, your "isolated" stamps share a single point of failure.

More questions at every level: [Junior and mid-level](#dp-interview-junior), [Senior](#dp-interview-senior) and [Principal and architect](#dp-interview-principal). For deeper multi-region questions, see [System Design · Tier 3 — Q41 on conflicting writes](#sd-interview-tier3/h-q41-pulsestream-runs-active-active-in-three-regions-two-users-edit-the-same-data-in-different-regions-at-the-same-moment-how-do-you-handle-conflicting-writes), [Q51 on data residency](#sd-interview-tier3/h-q51-pulsestream-operates-in-the-eu-india-and-the-us-how-do-you-design-for-data-residency-and-sovereignty) and [Services · Principal — Q45 on active-active](#services-interview-principal/h-q45-design-multi-region-active-active-for-swiftbite-how-do-you-resolve-write-conflicts).

## Key takeaways

- **Copy, don't grow.** When one deployment hits a limit you can't raise, add a stamp built from the same template.
- **Stamps partition; geodes replicate.** Put data with an owner in a stamp and shared, non-personal data in geodes.
- **Residency by placement** beats residency by policy: an EU tenant in an EU stamp never had a reason to leave.
- **Static stability is non-negotiable.** Stamps must keep serving with the control plane down.
- **The shared things are the dangerous things.** List every arrow leaving a stamp.
- **Active-active at the system level, single-writer at the record level.** Crossed stamp pairs give live regions without conflicts.
- **Classify data before enabling multi-region writes.** LWW loses writes by design; use it only where that's the rule.
- **Invariants need one writer or an allocation**, agreed with the people who own the promise.
- **Active-active doesn't protect you from bad data.** Backups, validation and stamps do.
- **Know what each copy costs and buys**, and be able to say it in one table to a CFO.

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
