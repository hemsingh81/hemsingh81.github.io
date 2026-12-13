---
title: Chapter 7 · Availability zones, BCDR and composite SLAs
track: Azure Infrastructure
date: 2026-12-02
summary: When a regional dependency outage turned AetherCorp's "four-hour RTO" into an eleven-hour scramble, you rebuilt resilience from the maths up, with composite SLAs, zones, region pairs, tiered RPO and RTO, Azure Backup and Site Recovery, storage and database failover, and DR drills that prove the numbers.
---

## In short

Resilience on Azure is three separate questions, and teams that blur them pay for it at 3 a.m.

1. **How available is the thing while nothing big breaks?** That's high availability (HA): availability zones, zone-redundant services, load balancers and health probes. It is measured by the **composite SLA** of everything on the request path.
2. **How do you survive a region-scale event?** That's disaster recovery (DR): region pairs, replication, Azure Site Recovery (ASR), database failover groups and a runbook. It is measured by **RTO** (how long you're down) and **RPO** (how much data you lose).
3. **How do you survive yourself?** That's backup: deletion, corruption and ransomware. Replication copies your mistakes to the other region within seconds. Only point-in-time, immutable backups protect you from your own pipeline.

The chapter's rules of thumb:

- **Multiply in series, and complement in parallel.** Seven services at "three or four nines" each, chained in series, give you fewer nines than any one of them.
- **Zone-redundant beats zonal beats regional.** Make zone redundancy the default for production in any region that has zones. Inter-zone data transfer has been free since May 2024, so the old cost objection has gone.
- **Pick RPO and RTO per tier, not per company.** Then choose the cheapest DR strategy on the ladder that meets them: backup and restore, pilot light, warm standby or active-active.
- **An untested DR plan is a hypothesis.** The only RTO that counts is the one you measured in a drill.

This track is the *how*. The *why* (who owns resilience decisions, risk appetite and audit evidence) lives in the Enterprise Architecture track's [governance chapter](#ea-governance).

## The outage or audit blocker

### Month 6, Tuesday 06:40: the dashboard that wouldn't go green

06:40 on a grey Tuesday. Payal Bakshi's phone buzzes next to a half-made packed lunch: `ShipTrack booking: 5xx above 10%`. She opens her laptop and watches the dashboard tile turn from amber to red. Across the UK and the EU, warehouse dispatchers are starting their shifts, and the first thing each of them does is book the day's collections.

Payal, AetherCorp's operations and SRE lead, is on call this week. ShipTrack, the B2B shipment-tracking portal that logistics customers in the UK and EU use to book collections, starts returning errors. Within ten minutes the error rate is at 40%. Azure Service Health shows an active incident in UK South affecting a platform dependency that ShipTrack's storage and messaging layers both rely on. The incident note promises updates every hour, with no estimate of when it will be resolved.

Payal opens the DR plan. It's a 14-page document written for an audit a year ago. Page 3 says, in bold, **"RTO: 4 hours. RPO: 15 minutes. Secondary region: UK West."** She pages you, Ishwar Batra (platform lead) and Lalit Moorthy (DBA).

"Is this a failover?" Ishwar asks, thirty seconds into the bridge call. Nobody answers. Everyone is waiting for someone else to say yes.

By 07:30 you've all learnt the following, one painful fact at a time:

- **The databases.** Lalit's Azure SQL databases have active geo-replication to UK West, so the data is there. But the application's connection string points at the primary *server name*, not a failover-group listener. Failing over means editing configuration in eleven App Service apps.
- **The compute.** There is no compute in UK West at all. The "pilot light" in the plan was a Bicep template. That template had last been run eight months ago, against an API version that has since changed.
- **The secrets.** The Key Vault in UK South holds the secrets. Its contents are replicated to the paired region by the platform, but only for read access during a Microsoft-initiated failover. Nobody knows whether that failover has happened.
- **The private endpoints.** They exist only in UK South. The Private DNS zones from [Chapter 4](#az-private-endpoints-dns) are global, but every A record in them points at a UK South IP.
- **The quota.** UK West's vCPU quota for the subscription is a fraction of what the production App Service plans need. A quota request goes in at 07:50.
- **The blob data.** The storage account holding shipment documents is RA-GRS. Reads from the secondary endpoint would work, but nobody had ever coded the app to use the `-secondary` endpoint.

At 11:15, Microsoft mitigates the incident and UK South recovers. ShipTrack is back by 11:40, with no failover ever completed. The outage lasted five hours, and the "four-hour RTO" was never in play: had the region stayed down, Ishwar estimates the team would have needed about eleven hours to bring UK West up.

### Wednesday 09:00: the CIO's question

Jitendra Kaul, the CIO, has a customer contract on the table that promises **99.95% monthly availability** for ShipTrack. (This is an illustrative contract figure.) He asks you one question:

> "Was that promise ever true?"

You do the maths in front of him on the whiteboard, and the answer is no. Even on a perfect month with no regional event, ShipTrack's own architecture could only honestly promise about **99.7%** (see the worked example below). The contract promised less than 22 minutes of downtime a month. The architecture's own arithmetic allowed for over two hours.

Jitendra's instruction is short: "Make it true, prove it with a drill, and give me numbers the auditor can read." This chapter is that work.

```mermaid
timeline
    title Month 6 regional dependency outage, Tuesday
    T+0h : Errors start in UK South
         : Service Health posts an incident
    T+0.5h : DR plan opened, RTO 4h assumed
    T+1h : SQL secondary found, but no listener
         : No compute and an old template in UK West
    T+1.2h : Quota request raised for UK West
    T+2h : Private endpoints found only in UK South
    T+4.6h : Region mitigated by Microsoft
    T+5h : ShipTrack recovers with no failover
    T+1 day : Composite SLA maths shows about 99.7 percent
```

> **Aha!** The outage didn't expose a missing technology. Every building block (geo-replication, RA-GRS, a pair region and a template) was already there. What was missing was the **composition**: listener endpoints, pre-staged networking, quota, current IaC, and a drill that would have found all six gaps on a quiet Thursday instead of a bad Tuesday.

## How Azure does it under the hood

### Failure domains: rack, datacentre, zone, region, geography

**In plain English:** every resilience feature answers one question: what's the biggest thing that can break that you still want to survive? A server, a building, a region, or your own team's hands on the keyboard. Name the thing first, then pick the feature.

Every resilience feature on Azure is an answer to "which failure domain am I protecting against?"

**The everyday analogy:** picture a set of Russian dolls. The rack sits inside the datacentre, the datacentre inside the zone, the zone inside the region, and protecting a small doll does nothing for the big one around it. Where the analogy breaks: logical failure isn't a bigger doll. It's a crack in the mould every doll was cast from, so it appears in every copy at once.

Here are the dolls, smallest first:

| Failure domain | What fails | Azure answer | What it does NOT protect against |
|---|---|---|---|
| Host or rack | A server, a top-of-rack switch, a power unit | Availability sets (fault domains), VMSS fault-domain spreading, platform auto-healing | A whole datacentre losing power or cooling |
| Datacentre | A building | Availability zones (zonal deployments across zones) | A region-wide control-plane or dependency incident |
| Zone | One of the physically separate zones in a region | Zone-redundant services (the platform spreads replicas) | A regional incident affecting all zones |
| Region | A regional dependency, a regional network or a control-plane problem | Multi-region DR: replication, ASR, failover groups, Front Door | Logical corruption, deletion and ransomware, because replication copies those too |
| Logical | A bad deployment, `DROP TABLE`, ransomware or a malicious admin | Point-in-time backups, soft delete, immutable vaults, multi-user authorisation | Nothing. This is the last line. |

#### Worked example: what ShipTrack really survived before Month 6

You and Ishwar list each component and ask what failure domain it covers on paper, and what it covers as actually wired:

| ShipTrack component | On paper | In practice |
|---|---|---|
| App Service plan, not zone-redundant | Host or rack | Host or rack |
| Azure SQL, geo-replicated to UK West | Region | In-region only: with no listener, failover meant editing eleven apps |
| Storage account, RA-GRS | Region, for reads | Rack: the app never read the `-secondary` endpoint |
| Key Vault | Region, via the platform | Unknown |

The weakest row sets the answer. As wired, ShipTrack survived the loss of a rack. Everything above that was paperwork.

The Month 6 incident was a **region-scale dependency** failure. Zones wouldn't have saved ShipTrack, because the dependency was regional. But zones *would* have saved it from the zone-level hiccup two months earlier that everyone had forgotten.

> **Boundary check:** each layer protects only its own doll. Zones don't help against a regional dependency, a second region doesn't help against a bad release pushed to both, and only backup helps against `DROP TABLE`. Each step up costs more every month and makes the switchover slower and riskier.

**Edge cases and exceptions:**

- **Global services sit above the region.** Entra ID, Front Door and public DNS are shared by both regions. You can't fail them over, so treat them as series components and call them less often (cached tokens, cached content).
- **The control plane can be hurt too.** In a regional incident, creating or scaling resources there may fail while running workloads limp on. That's why the DR region is pre-deployed, not deployed on the day.

```mermaid
flowchart TB
    subgraph geo["Geography: United Kingdom"]
        subgraph pri["UK South region"]
            z1["Zone 1<br/>datacentre group"]
            z2["Zone 2<br/>datacentre group"]
            z3["Zone 3<br/>datacentre group"]
        end
        subgraph sec["UK West region"]
            w1["Regional datacentres<br/>check current zone support"]
        end
    end
    z1 <-->|"synchronous<br/>zone-redundant replicas"| z2
    z2 <-->|"synchronous"| z3
    pri -->|"asynchronous<br/>geo-replication"| sec
    bk["Recovery Services vault<br/>point-in-time backups"] -.->|"protects against<br/>logical failure"| pri
```

> **Mini-challenge:** Lalit asks: "If I make the SQL database zone-redundant, are we covered for another Month 6?" What do you tell him?
>
> <details><summary>Answer</summary>
>
> No, though it's still worth doing. Month 6 was **region-scale**, and all three zones share the region. Zone redundancy protects the data tier against losing a building, with no data loss and no failover step. For a regional event he still needs the listener, a pre-deployed UK West stack and a drill. Different doll, different answer.
>
> </details>

### Composite SLAs: the maths every architect must do by hand

**In plain English:** a request needs every service on its path, so it's less available than any one of them. The composite SLA tells you how much less, before a customer contract tells you the hard way.

**The everyday analogy:** old Christmas lights were wired in series: one dead bulb and the whole string went dark. Newer strings are wired in parallel, so one dead bulb leaves the rest shining. Where the analogy breaks: parallel bulbs still share one plug. Two Azure regions share Front Door, Entra ID and your deployment pipeline, so they're never fully independent.

An SLA is a financial promise. If the service misses it, you get service credits. It is **not** an engineering guarantee, and credits never cover your customers' losses. But SLAs are still the best published input you have for estimating your own availability. The maths is simple, and it's the most-tested idea on AZ-305.

> 🔗 **Workload deep dive:** The System Design track derives the same maths with request-level intuition in [Composite availability: chains and pairs](#sd-numbers/h-composite-availability-chains-and-pairs), and the Services track applies it to a microservice call chain in [The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain).

**Series (every component must be up): multiply.**

`A_total = A1 × A2 × … × An`

*Example (illustrative percentages):* two services at 99.9% each give 0.999 × 0.999 = 0.998001, or about **99.8%**. You've lost a whole "nine's worth" of headroom: from about 43.8 minutes of allowed downtime a month to about 87.6 minutes.

**Parallel (any one copy is enough): multiply the *failure* probabilities.**

`A_total = 1 − (1 − A1) × (1 − A2)`

*Example (illustrative percentages):* two independent copies at 99.9% each give 1 − 0.001 × 0.001 = 0.999999, or **99.9999%**.

The parallel formula has a big, quiet assumption: **the failures are independent**. Two VMs in the same rack are not independent. Two regions that share a global dependency, such as an identity provider, a DNS provider or your own deployment pipeline, are not fully independent either. Parallel maths gives you an *upper bound*, not a forecast.

#### Worked example: ShipTrack's real composite SLA

All percentages below are **illustrative examples** chosen for the arithmetic. Real Azure SLAs vary by service, SKU and configuration, and they change, so always look them up in the current *Service Level Agreements for Online Services* before you put a number in a contract.

| Component on the request path | Example SLA |
|---|---|
| Azure Front Door | 99.99% |
| App Service (single region, not zone-redundant) | 99.95% |
| Azure SQL Database | 99.99% |
| Service Bus (synchronous publish inside the request) | 99.9% |
| Storage account (document download) | 99.9% |
| Key Vault (secret read on cold start) | 99.99% |
| Microsoft Entra ID (sign-in) | 99.99% |

Here is the composite, multiplied step by step:

- 0.9995 × 0.999 × 0.999 ≈ 0.997502
- 0.9999 to the fourth power ≈ 0.999600
- 0.997502 × 0.999600 ≈ **0.997103, or about 99.71%**

A month has about 43,800 minutes. At 99.71%, the "allowed" downtime is about 0.29% of that, which is roughly **127 minutes a month**. The contract promised 99.95%, which is about **22 minutes**.

```mermaid
flowchart LR
    user["Customer browser"] --> afd["Azure Front Door<br/>example 99.99"]
    afd --> app["App Service<br/>example 99.95"]
    app --> sql["Azure SQL Database<br/>example 99.99"]
    app --> sb["Service Bus<br/>example 99.9"]
    app --> st["Storage account<br/>example 99.9"]
    app --> kv["Key Vault<br/>example 99.99"]
    user --> entra["Microsoft Entra ID<br/>example 99.99"]
    sum["Series composite<br/>about 99.71 percent<br/>about 127 min a month"]
    app -.-> sum
```

#### Three ways to raise a composite SLA

You have exactly three levers, and the chapter uses all three.

1. **Raise each link.** Turn on zone redundancy, which usually gives a higher SLA tier for the same service. Use the SKU or tier that has the higher SLA, and run at least two instances where a service needs that for its SLA to apply.
2. **Remove links from the critical path.** A hard dependency is one the request can't complete without. A soft dependency is one it *can*. Make the Service Bus publish asynchronous through a transactional outbox, and Service Bus drops out of the series calculation for the booking request: a Service Bus blip delays the downstream event, but the customer still gets a 200. Cache Key Vault secrets at start-up with a sensible refresh, and Key Vault drops out too.
3. **Add parallel paths.** Deploy a second region behind Front Door. The *regional* stack, App Service plus SQL plus storage, goes in parallel, while global services such as Front Door and Entra stay in series.

Apply levers 1 and 2 and you get the following (still illustrative):

- App Service, zone-redundant: example 99.99%.
- SQL, zone-redundant: example 99.995%.
- Storage, ZRS: example 99.9% for writes. Reads from a cached copy are off the critical path.
- Service Bus and Key Vault: soft dependencies, so they leave the series.

The series becomes Front Door × Entra × App Service × SQL × Storage:

0.9999 × 0.9999 × 0.9999 × 0.99995 × 0.999 ≈ **99.86%**.

That's better, but storage is now the weakest link. Serve documents through Front Door with caching for reads, and make writes asynchronous. Lever 3 then puts two regional stacks in parallel.

Here's a single regional stack, using the example figures:

- 0.9999 × 0.99995 × 0.9999 ≈ 0.99975, so the unavailability is 0.00025.
- With two stacks in parallel, the unavailability is 0.00025² ≈ 0.0000000625. The pair is at about 99.99999%.
- Front Door and Entra (example 99.99% each) stay in series, which gives about **99.98%** in total.

Two caveats keep this honest. First, failover takes time: health probes noticing the failure, DNS records and client caches catching up, and the database failover itself. Each minute it takes is a minute of downtime that the formula ignores. Second, the regions share your deployment pipeline: one bad release deployed to both at once is a perfectly correlated failure. That's why safe deployment practices (ring-based rollout, one region at a time) are a resilience control, not just a release-management nicety.

> **Boundary check:** a composite SLA is a ceiling built from Microsoft's financial promises, not a forecast. It leaves out your code, your releases and the minutes a failover takes. Use it to find the weakest link and to reject impossible contracts, never as the number you promise.

**Edge cases and exceptions:**

- **Soft only on paper.** The Key Vault cache is off the critical path only if the code keeps serving the cached secret when a refresh fails. Block the dependency in a test to prove it.
- **Months and years differ.** 99.9% a month allows about 43.8 minutes every month. 99.9% a year allows about 8.8 hours in one go. Check which window the contract measures.

> **AZ-305 exam tip:** Expect a question that gives you three or four services with SLAs and asks for the composite. Multiply for series. For a two-region design, compute each region's composite first, combine them with `1 − (1 − a)(1 − b)`, then multiply by any global component in front, such as Front Door or Traffic Manager. The trap answer usually forgets that global component.

> **Mini-challenge:** An API uses API Management (example 99.95%), two App Service instances that each have their own SLA (example 99.95%) and an Azure SQL database (example 99.99%). What's the composite? Then a colleague proposes adding Azure Cache for Redis (example 99.9%) on the request path "to improve availability". What happens to the number?

<details><summary>Answer</summary>

The App Service SLA applies to the service as a whole, not per instance, so it's a single 99.95% link. That gives 0.9995 × 0.9995 × 0.9999 ≈ 0.99890, or about 99.89%. If Redis is a *hard* dependency, multiply by 0.999 to get about 99.79%: lower. A cache improves latency and absorbs load, but it improves availability only if the code treats it as a soft dependency and falls back to SQL on a cache failure. Then it's off the critical path, and the number stays at about 99.89%.

</details>

### Availability sets vs availability zones

**In plain English:** both stop one hardware failure taking out every copy of your app. Availability sets spread copies around one building. Zones spread them across separate buildings in the same region.

**The everyday analogy:** an availability set seats a big party across several tables, so one wobbly table doesn't spill everyone's dinner. Zones are three branches of the restaurant on different streets: a kitchen fire closes one branch, not the evening. Where the analogy breaks: zone-redundant services keep every branch's bookings in sync for you, which only works because zones are close enough for synchronous replication.

Both spread your VMs so that one failure doesn't take them all down. They differ in *what* they spread across.

**Availability sets** are the older construct. They spread VMs across **fault domains**, which are racks with separate power and network, and across **update domains**, which are groups the platform reboots one at a time during planned maintenance. All of this happens **inside one datacentre**. An availability set protects you from a rack failure and from maintenance reboots. It does not protect you from losing a building. The exact counts of fault and update domains vary by region, so check the current limits.

**Availability zones** are physically separate locations inside a region. Each has independent power, cooling and networking, and they're far enough apart that a local disaster is unlikely to hit two of them, but close enough for synchronous replication. Most regions with zones have at least three. Not every region has them, so check the current list for each region you choose.

Within zones there are three deployment models, and AZ-305 loves the distinction:

| Model | What it means | Examples | Who owns the redundancy? |
|---|---|---|---|
| **Zonal** | The resource is pinned to one zone you choose | A VM in zone 2; a zonal Standard public IP; a managed disk in zone 1 | **You**: deploy one per zone and load-balance across them |
| **Zone-redundant** | The platform spreads replicas across zones for you | ZRS storage; zone-redundant Azure SQL; App Service with zone redundancy; a Standard Load Balancer with a zone-redundant frontend; Azure Firewall across zones | **The platform**: one resource survives a zone loss |
| **Non-zonal (regional)** | No zone promise; the resource could be anywhere in the region | Older resources, or services in regions without zones | Nobody: a zone loss may or may not hit you |

```mermaid
flowchart TB
    subgraph aset["Availability set, one datacentre"]
        fd1["Fault domain 1<br/>VM-a"]
        fd2["Fault domain 2<br/>VM-b"]
        fd3["Fault domain 3<br/>VM-c"]
    end
    subgraph zonal["Zonal VMs, you spread them"]
        zv1["Zone 1<br/>VM-1"]
        zv2["Zone 2<br/>VM-2"]
        zv3["Zone 3<br/>VM-3"]
    end
    lb["Load Balancer<br/>Standard, zone-redundant frontend"]
    lb --> zv1
    lb --> zv2
    lb --> zv3
    zr["Storage account ZRS<br/>platform spreads copies"]
```

Five under-the-hood details catch people out:

- **Logical vs physical zones.** Zone "1" in your subscription is a *logical* label. Azure maps logical zones to physical zones per subscription, so zone 1 in AetherCorp's production subscription may be a different building from zone 1 in the connectivity subscription. If you need two subscriptions to line up, for example a zonal firewall and zonal VMs, read the zone mappings from the subscription locations API (the CLI is shown later) rather than assuming they match.
- **You can't simply "add a zone" to an existing VM.** Zonality is set at creation. Moving a running VM into a zone usually means recreating it from its disks. Some move tooling exists, so check the current docs, but plan for zones on day 1.
- **Zone redundancy is a per-service switch, and sometimes a SKU gate.** App Service needs a Premium-tier plan with zone redundancy enabled and enough instances to spread. Azure SQL needs a tier that supports zone-redundant configuration. Check the current support matrix for each service and region.
- **Virtual Machine Scale Sets in Flexible orchestration** can spread instances across zones *and* fault domains. They're the modern replacement for availability sets in new designs.
- **Cross-zone traffic is free.** Since May 2024, Microsoft no longer bills data transfer between availability zones, for traffic over either private or public IPs. Before that, "zone redundancy doubles the network bill" was a real objection. It isn't any more. Inter-region transfer and internet egress are still billed, and [Chapter 8](#az-cost) shows how much that matters.

#### Worked example: moving WareFlow's VMs into zones

WareFlow runs three 8-vCPU VMs in an availability set in UK South, and needs 12 vCPUs at peak (illustrative figures). Ishwar's plan:

1. **Recreate, don't move.** Rebuild each VM from disk snapshots in zones 1, 2 and 3, behind a Standard Load Balancer with a zone-redundant frontend.
2. **Size for losing one zone.** Two surviving zones must carry the peak, so each zone needs 6 vCPUs: 18 in total, down from 24.
3. **Prove it.** A Chaos Studio zone-down experiment in staging. The two remaining VMs serve full peak.

WareFlow now survives a building, on a smaller bill.

> **Boundary check:** zones protect against losing a building, not a region, and not a release that reaches all three zones at once. Capacity in the surviving zones isn't reserved for you: in a real zone loss, everyone scales into the same two.

**Edge cases and exceptions:**

- **Zonal single points.** One NAT Gateway, one zonal public IP or one cache VM in zone 1 makes a zone-spread app zonal again. Deploy one per zone, or use a zone-redundant equivalent.
- **Scaling out after the loss.** You compete with every other customer doing the same. For Tier 1, pre-provision N+1 across zones, or consider capacity reservations.

> **Watch out!** A zone-redundant front end in front of a zonal database is a zonal system. Look at the *least* redundant tier on the path. AetherCorp's first attempt at zones put App Service in zone-redundant mode but left a self-managed VM-based Redis in zone 1. The composite was still zonal.

> **Mini-challenge:** Bhuvan proposes two VMs, in zones 1 and 2, each sized for 60% of peak "to save money". Zone 2 fails at Monday's peak. What happens, and what are the honest options?
>
> <details><summary>Answer</summary>
>
> Zone 1 carries 100% of peak on a VM sized for 60%. It overloads and likely fails its probe too, so a zone failure becomes a full outage. The honest options are **two zones at 100% each** (200% of peak) or **three zones at 50% each** (150%). Three zones is cheaper *and* survives a zone loss at full capacity.
>
> </details>

### Region pairs and non-paired regions

**In plain English:** most regions have a partner in the same geography. The partner receives geo-redundant storage copies and never gets Microsoft's maintenance at the same time. It's a default partnership, not a reserved spare.

**The everyday analogy:** two hospitals in neighbouring towns agree to be each other's receiving hospital, never refurbish wards on the same weekend, and get one of the two running first if the county floods. Where the analogy breaks: the receiving hospital may be smaller, lack some wards (fewer SKUs, perhaps no zones) and keep no beds empty for you.

Most Azure regions are **paired** with another region in the same geography. UK South pairs with UK West, and North Europe pairs with West Europe. A pair gives you three things:

1. **The default GRS target.** Geo-redundant storage replicates to the paired region, and you can't choose a different one.
2. **Sequential platform updates.** Microsoft rolls planned updates to one region of a pair at a time.
3. **Recovery priority.** In a broad outage, Microsoft prioritises restoring one region of each pair.

Pairs also keep data inside a geography, which matters for AetherCorp's UK customers and their data residency clauses.

But pairs aren't symmetric in size or features. A smaller paired region may have less capacity, fewer SKUs and, in some cases, **no availability zones**, so check current zone support for every region you pick. And many newer regions are **non-paired**. They're built with zones and rely on zone redundancy for in-region resilience. For them, cross-region DR is something *you* design: you pick your own secondary, use application-level or service-level replication (such as object replication for blobs, database geo-replication or Cosmos DB multi-region), and accept that GRS may not be available. Check the current region list before you assume either way.

```mermaid
flowchart LR
    subgraph uk["UK geography"]
        uks["UK South<br/>primary, zones"]
        ukw["UK West<br/>paired secondary"]
    end
    subgraph eu["EU geography"]
        neu["North Europe<br/>primary for EU tenants"]
        weu["West Europe<br/>paired secondary"]
    end
    uks -->|"GRS and GZRS target<br/>fixed by the pair"| ukw
    neu -->|"GRS target"| weu
    np["Non-paired region<br/>zones only"] -.->|"you choose the secondary<br/>app or service replication"| neu
```

For AetherCorp, residency settles the topology: **UK tenants live in UK South with DR to UK West, and EU tenants live in North Europe with DR to West Europe.** That's two geodes rather than one global active-active system. The Design Patterns track has the deep dive.

#### Worked example: could UK tenants fail over to West Europe?

Sunanda asks whether UK tenants could use West Europe for DR, because it's bigger. Follow one delivery note:

| Design | Primary copies | Geo copy | Residency clause |
|---|---|---|---|
| Target: GZRS in UK South | Zones of UK South | UK West, fixed by the pair | Met: stays in the UK |
| Proposal: object replication to West Europe | Zones of UK South | West Europe | Broken: UK data leaves the UK |

GRS can't target West Europe at all, and the workaround breaks the contracts.

> **Boundary check:** a pair gives you a fixed GRS target, staggered platform updates and recovery priority. It doesn't give you reserved capacity, a running copy of your app or a faster RTO.

**Edge cases and exceptions:**

- **Pairing binds storage, not everything.** Azure SQL geo-replication and Cosmos DB let you choose any secondary. Keep them aligned with the storage pair unless you have a reason, or one failover spreads data across three regions.
- **Sequential updates cover Microsoft's changes only.** Your own pipeline can still ship a bad release to both regions in the same minute. Roll out one region at a time.

> 🔗 **Workload deep dive:** For when to run a **geode** (any region serves anyone) versus **deployment stamps** (each tenant has a home), and what active-active really costs in conflict handling, read [Pattern: Geode](#dp-geode-stamps/h-pattern-geode) and [Pattern: Multi-region active-active](#dp-geode-stamps/h-pattern-multi-region-active-active).

### RPO and RTO: two numbers that design everything

**In plain English:** after a disaster the business asks two things: how much work have we lost, and how long until we're working again? RPO answers the first, RTO the second, and together they set most of the DR bill.

**The everyday analogy:** your laptop dies mid-report. RPO is the pages lost since your last save. RTO is how long until you're typing on a borrowed laptop. Autosave shrinks one, a spare laptop shrinks the other, and both cost something. Where the analogy breaks: lost writes in a system may be bookings customers were told had succeeded, so someone must find and reconcile them.

- **RPO (recovery point objective)** is how much data, measured in time, you can afford to lose. "RPO 15 minutes" means that after recovery you may be missing up to the last 15 minutes of writes.
- **RTO (recovery time objective)** is how long you can afford to be down, from the moment of failure (or of declaring a disaster; agree which in writing) until service is restored.

Two related numbers make these honest:

- **MTD (maximum tolerable downtime)** is the business's breaking point. RTO must sit comfortably inside it.
- **Detection and decision time.** In Month 6, the team spent the first 70 minutes working out *whether* to fail over. A four-hour RTO with a three-hour decision process is a one-hour technical RTO.

> 🔗 **Workload deep dive:** [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) in the System Design track covers the data-side reasoning, including why synchronous replication makes RPO zero but costs latency. The Services track covers the same idea for microservices in [Multi-region patterns, RTO and RPO](#services-scale/h-multi-region-patterns-rto-and-rpo).

#### Worked example: an RTO is a budget

Here's Tier 1's one-hour RTO as a budget, next to what Month 6 spent. The budget is illustrative.

| Phase | Month 6 | Tier 1 budget |
|---|---|---|
| Detect | About 10 minutes | 5 minutes: alert on booking errors |
| Decide | About 70 minutes of debate | 20 minutes: objective declare criteria |
| Data failover | Blocked: no listener | 5 minutes: failover group switch |
| Foundation, compute, traffic | About eleven hours, estimated | 25 minutes: pre-deployed hub, scale out, Front Door priority |
| **Total** | **Never failed over** | **55 minutes** |

Waiting 20 minutes to declare spends a third of the budget, on purpose: it stops a 10-minute blip triggering a failover that costs more than the blip.

You don't set RPO and RTO once for "the company". You set them **per tier**, because the cost curve is steep:

| Tier | AetherCorp examples | RPO | RTO | DR strategy |
|---|---|---|---|---|
| **Tier 0: foundation** | Entra ID (Microsoft-run), DNS, the hub network, Key Vault, the IaC pipeline | n/a or near zero | Must be up *before* anything else | Pre-deployed in both regions, always on |
| **Tier 1: revenue-critical** | ShipTrack booking and tracking, the customer API | 5 minutes or less | 1 hour | Warm standby (UK), with a path to active-active |
| **Tier 2: important** | Customer reporting, the partner EDI gateway | 1 hour | 8 hours | Pilot light |
| **Tier 3: deferrable** | Internal analytics, the wiki, dev and test | 24 hours | 72 hours | Backup and restore |

All targets above are illustrative AetherCorp choices, not Azure figures.

> **Boundary check:** RPO and RTO are objectives, not measurements, and replication only helps against failures it doesn't copy. If a bad release corrupts data and nobody notices for two days, your RPO for that event is the last *good* backup.

**Edge cases and exceptions:**

- **Different RPOs in one journey.** If SQL loses 5 seconds and blob storage loses 15 minutes, bookings will point at documents that don't exist. Design for the worst store, or have a reconciliation job ready.
- **Corruption found late.** The clock runs from the last good point. Keep backup retention longer than your slowest detection.

```mermaid
mindmap
  root((AetherCorp BCDR))
    High availability
      Availability zones
      Zone-redundant services
      Health probes
      Composite SLA
    Disaster recovery
      Region pairs
      Azure Site Recovery
      SQL failover groups
      GZRS storage
      Front Door failover
    Backup
      Recovery Services vault
      Immutable vault
      Soft delete
      Multi-user authorisation
    Proof
      Test failover
      Game days
      Measured RTO and RPO
      Runbooks in Git
```

> **Mini-challenge:** The Tier 2 EDI gateway has RPO 1 hour and RTO 8 hours. In review, you learn that every partner can resend the last 24 hours of files on request. Does that change the design?
>
> <details><summary>Answer</summary>
>
> Yes. Lost files can be fetched again, so the business RPO is far looser than the system RPO. The question becomes whether you can **rebuild the gateway inside 8 hours** and then ask for a resend. If a drill proves a scripted rebuild fits, you can drop from pilot light to backup and restore and stop paying for replicas. Put the resend procedure, and who triggers it, in the runbook.
>
> </details>

### The DR ladder: four strategies and what they cost

**In plain English:** there are four standard ways to prepare a second region, from "keep backups and rebuild" to "run everything twice". Each rung recovers faster and costs more every month. Pick the lowest rung that meets the tier's targets.

**The everyday analogy:** think of DR as insurance. The premium is what you pay every month for capacity you hope never to use. The excess is the downtime and data loss you accept when you claim. Where the analogy breaks: an insurer pays out whether or not you've practised claiming. A DR plan pays nothing until you've rehearsed the claim.

| Strategy | What's running in the secondary | Typical RPO | Typical RTO | Relative running cost (illustrative) |
|---|---|---|---|---|
| **Backup and restore** | Nothing. Backups are copied cross-region (GRS vault, cross-region restore) | Hours, set by backup frequency | Hours to days: rebuild infra, then restore data | Lowest: backup storage only, perhaps a few percent extra |
| **Pilot light** | Data replicated continuously; compute *defined in IaC* but not running, or at zero | Minutes, set by replication | An hour or more: deploy compute, scale up, switch traffic | Low: replica databases and storage, no compute |
| **Warm standby** | A scaled-down but working copy of the whole stack, taking synthetic traffic | Seconds to minutes | Minutes to an hour: scale out, fail over data, switch traffic | Medium: perhaps a third to a half of primary, depending on how far you scale down |
| **Active-active** | Full capacity in both regions, both serving users | Near zero for each region's own writes; depends on the data design | Near zero for routing; the data layer decides the rest | Highest: double the infrastructure, plus data-consistency engineering |

The cost column is a set of **illustrative relative ranges**, not quotes. Your numbers depend on how much of the stack is data versus compute, and on how far down you can scale the standby.

```mermaid
quadrantChart
    title DR strategies, running cost vs recovery speed
    x-axis Low running cost --> High running cost
    y-axis Slow recovery --> Fast recovery
    quadrant-1 Pay for speed
    quadrant-2 Sweet spot, rare
    quadrant-3 Cheap and slow
    quadrant-4 Avoid, costly and slow
    Backup and restore: [0.12, 0.12]
    Pilot light: [0.32, 0.42]
    Warm standby: [0.58, 0.72]
    Active-active: [0.9, 0.93]
    Untested warm standby: [0.6, 0.3]
```

Notice the point at the bottom right: an **untested** warm standby costs as much as a real one and recovers about as slowly as a pilot light. That was AetherCorp in Month 6.

#### Worked example: pricing the rungs for the EDI gateway

Say the gateway's primary costs 100 units a month (an illustrative unit, not a price). Targets: RPO 1 hour, RTO 8 hours.

| Rung | Extra per month | Realistic RTO | Meets 8 hours? |
|---|---|---|---|
| Backup and restore | About 5 units | 12 to 24 hours | No |
| Pilot light | About 25 units | 2 to 3 hours with an ASR recovery plan | Yes, with margin |
| Warm standby | About 45 units | About 30 minutes | Yes, paying for unneeded speed |

Pilot light is the cheapest rung that meets the target with room to spare.

> **Boundary check:** the ladder describes how ready your **compute** is. Data posture is a separate decision, and every typical RTO assumes automation you've tested. Even active-active does nothing for logical corruption.

**Edge cases and exceptions:**

- **Pilot light needs capacity on the day.** Deploying compute after a disaster means queueing with everyone else. Pre-approve quota and deploy the template on every release.
- **A warm standby that's too cold.** One instance with empty caches collapses under the first wave. Scale out *before* switching traffic.

> 🔗 **Workload deep dive:** [The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) splits warm standby from "hot standby" and adds the data-shape decisions for each rung.

> **Mini-challenge:** Jitendra asks for ShipTrack to go active-active "to be safe". Every booking takes a collection slot from a per-depot capacity count in Azure SQL. Which rung do you recommend?
>
> <details><summary>Answer</summary>
>
> Warm standby with a tested one-hour RTO. The slot count is a single source of truth: two regions writing to it means conflict handling or double-booked trucks, and with one writer, "active-active" would really be warm standby for writes at nearly double the cost. What Jitendra wants is a recovery he can trust, and that comes from drills, not the top rung.
>
> </details>

### Azure Backup vs Azure Site Recovery

**In plain English:** Site Recovery keeps a ready-to-start copy of your servers in another region, minutes behind. Backup keeps dated snapshots going back days or years. One is for "the region has gone", the other for "we broke something, or someone broke it for us".

**The everyday analogy:** Site Recovery is a live mirror that copies everything within minutes, including coffee spilt over the manuscript. Backup is last night's photocopy in a safe: older, but clean. Where the analogy breaks: ASR keeps a short window of recovery points, so the mirror has a few hours of memory.

The two services sit next to each other in the portal, both live in a Recovery Services vault, and both are about "getting things back". People mix them up constantly. They answer different questions.

| | **Azure Backup** | **Azure Site Recovery (ASR)** |
|---|---|---|
| Question it answers | "Give me the data as it was at 02:00 last Tuesday" | "Run this workload in another region, now" |
| Mechanism | Scheduled point-in-time snapshots and copies, with retention | Continuous replication of VM disks to the target region, with crash-consistent and app-consistent recovery points |
| Typical RPO | The backup frequency: daily, or hourly with the Enhanced VM policy | Minutes, set by the replication cadence. Check current figures. |
| Typical RTO | Hours: restore disks or VMs, then reconfigure | Minutes to an hour, orchestrated by **recovery plans** |
| History | Days to years of retention | A short window of recovery points |
| Protects against | Deletion, corruption, ransomware (with immutability and soft delete) | Region or site loss |
| Does NOT protect against | A region outage, unless you use cross-region restore from a GRS vault, which is slow | Logical corruption: ransomware replicates to the target faithfully |
| Testing | Test restores to a sandbox | **Test failover** into an isolated VNet, with no impact on replication |

The answer for Tier 1 VMs is almost always **both**: ASR for region loss and Backup for everything else. For PaaS, both are often replaced by the service's own features. Azure SQL has its own automated backups plus failover groups, Cosmos DB has multi-region replication plus continuous backup, and storage has GZRS plus soft delete and versioning.

**Vault types (check the current support matrix).** A **Recovery Services vault** holds Azure VM backups, SQL Server and SAP HANA in VMs, Azure Files, and ASR replication. A **Backup vault** holds newer workload types such as Azure Disks, Blobs and some managed databases. Both support **soft delete** (deleted backups are recoverable for a period), **immutable vaults** (recovery points can't be deleted or shortened before their retention ends; once *locked*, this can't be undone) and **multi-user authorisation** (destructive operations need approval through a Resource Guard owned by a different team). A Recovery Services vault with **geo-redundant** storage can enable **cross-region restore**, so you can restore into the paired region even when the primary is down.

```mermaid
flowchart LR
    subgraph prim["UK South, primary"]
        vm["Virtual Machine<br/>Tier 1 app server"]
        rsvp["Recovery Services vault<br/>backups, GRS, immutable"]
    end
    subgraph dr["UK West, recovery"]
        rsvd["Recovery Services vault<br/>ASR replication"]
        vmr["Virtual Machine<br/>created at failover"]
        iso["Virtual Network<br/>isolated test VNet"]
    end
    vm -->|"Azure Backup<br/>hourly enhanced policy"| rsvp
    vm -->|"ASR continuous<br/>disk replication"| rsvd
    rsvd -->|"failover or<br/>recovery plan"| vmr
    rsvd -.->|"test failover"| iso
    rsvp -.->|"cross-region restore"| dr
```

#### Worked example: ransomware on a Tier 1 app server

At 02:10, ransomware encrypts `vm-app01`. Payal's team confirms it at 07:30.

| Tool | What it holds at 07:30 | Usable? |
|---|---|---|
| ASR to UK West | Encrypted disks, replicated within minutes | Only if a pre-02:10 point is still inside the short window |
| Azure Backup, immutable, with MUA | The last recovery point before 02:10 | Yes: restore to a sandbox, scan, swap in |
| Azure SQL point-in-time restore | The data as at 02:09 | Yes |

Note the gap: the Enhanced policy below backs up every four hours in a 16-hour window from 06:00, so an attack at 2 a.m. falls back to the previous evening. Fine for a mostly stateless server whose data RPO comes from SQL, but know it before the auditor asks.

> **Boundary check:** Backup isn't region DR unless the vault is GRS with cross-region restore, and even then restores are slow. ASR covers VMs and physical servers, not PaaS, and neither captures PaaS configuration. That comes from your IaC.

**Edge cases and exceptions:**

- **A restore can be a new resource.** New resource IDs mean role assignments, backup protection and monitoring may need reattaching. Script those steps (check the current restore options).
- **One admin who can delete both.** If one compromised account can stop replication *and* delete backups, you have one control, not two. Multi-user authorisation with a Resource Guard owned by Akhil's team splits the power.

> **Watch out!** By convention, the ASR vault lives in the **target** region (UK West), not the source. If you put it in the source region, the thing you need to orchestrate recovery may be down along with the region you're recovering from.

### Storage redundancy and what failover actually does

**In plain English:** Azure Storage always keeps several copies. The redundancy option decides where they live (one building, three, or a second region too) and what you might lose when the first location fails.

**The everyday analogy:** copies of your house deeds. LRS is three photocopies in one drawer. ZRS is a copy in each of three houses on your street. GRS adds a copy posted to a cousin in another city, and GZRS is the street plus the cousin. "RA-" means the cousin will read them out to you while your house is shut. Where the analogy breaks: the post is continuous, but you can't see inside the van. The Last Sync Time tells you what has definitely arrived.

The facts below are from Microsoft's storage redundancy documentation as checked for this track. Re-check them before an exam or a design review, because the page changes.

| Option | Copies and placement | Designed durability (per year) | Survives | Readable secondary? |
|---|---|---|---|---|
| **LRS** | 3 copies in one datacentre | 11 nines | Disk or rack failure | No |
| **ZRS** | Copies across 3 or more zones in the primary region | 12 nines | A zone loss, *with no data loss and no failover needed* | No |
| **GRS** | LRS in primary, plus an asynchronous copy to LRS in the paired region | 16 nines | A region loss (after failover) | No |
| **RA-GRS** | As GRS | 16 nines | As GRS | **Yes**, via the `-secondary` endpoint |
| **GZRS** | ZRS in primary, plus an asynchronous copy to LRS in the secondary | 16 nines | A zone loss *and* a region loss | No |
| **RA-GZRS** | As GZRS | 16 nines | As GZRS | **Yes** |

Five boundaries from the same page matter in real designs:

- **The read SLA** on RA-GRS and RA-GZRS is 99.99%.
- **Azure Files does not support RA-GRS or RA-GZRS.** If a design needs readable geo-secondaries for file shares, it needs a different approach.
- **The archive tier does not support ZRS, GZRS or RA-GZRS.**
- **Geo replication is asynchronous.** The secondary lags the primary. The account's **Last Sync Time** tells you the point before which all writes are guaranteed to be in the secondary.
- **Geo priority replication**, where enabled and supported, targets a block blob RPO of **15 minutes or less**. Without it, you design around the Last Sync Time you observe.

**What failover does.** For GRS and GZRS accounts, you can initiate a **customer-managed failover**. The DNS entries for the account's endpoints are updated to point at the secondary, which becomes the new primary. Here is what that means in practice:

- **Unplanned failover loses data.** Anything written after the Last Sync Time is gone, or at best recoverable only by your own means.
- **After failover, the account is no longer geo-redundant.** It's locally redundant in the new primary until you re-enable geo-redundancy, which triggers a full re-copy. That takes time and, depending on the meter, costs money.
- **Failback is a second failover**, with the same data-loss considerations.
- **Planned failover** is designed to swap primary and secondary without data loss, for drills and planned moves. Check the current docs for its availability, limits and the exact command.
- **Microsoft-managed failover** exists for extreme regional disasters, at Microsoft's discretion. You should never *plan* around it.

```mermaid
stateDiagram-v2
    [*] --> GeoHealthy
    GeoHealthy: Primary UK South, async copy to UK West
    GeoHealthy --> PrimaryDown: regional incident
    PrimaryDown --> ReadFromSecondary: RA endpoint, app reads secondary
    PrimaryDown --> FailedOver: customer-managed failover
    ReadFromSecondary --> FailedOver: outage outlasts the tolerance
    ReadFromSecondary --> GeoHealthy: primary recovers
    FailedOver: UK West is primary, LRS only, writes after last sync lost
    FailedOver --> Reprotecting: re-enable geo-redundancy
    Reprotecting: full copy back to UK South
    Reprotecting --> GeoHealthyReversed: copy complete
    GeoHealthyReversed --> GeoHealthy: planned failback
```

#### Worked example: the 06:45 decision with the Last Sync Time in hand

Replay Month 6 with the target design. The document account is RA-GZRS. At 06:45 Payal reads the Last Sync Time: **06:31**. ShipTrack uploads about 40 documents a minute at that hour (illustrative).

- **Fail over now** and up to about 14 minutes of writes, roughly 560 delivery notes, may be lost. The account is then LRS in UK West until geo-redundancy is re-enabled.
- **Read from the secondary** and downloads keep working. New uploads wait in the app.
- **The runbook's rule:** read from the secondary first, and fail over only if the outage passes the Tier 1 tolerance.

> **Boundary check:** redundancy protects against hardware and site loss, not deletion or overwrites, which replicate like any other write. Soft delete, versioning and backup cover those. ZRS never leaves the region.

**Edge cases and exceptions:**

- **Stale secondary reads.** A document uploaded seconds ago may 404 on the `-secondary` endpoint. Fall back to the primary rather than showing an error.
- **Changing redundancy is a conversion**, not a switch, and not every combination converts in place. Check the current options before promising a date.

> **Try this yourself:** On a throwaway GZRS account, upload a few hundred blobs in a tight loop. Read `geoReplicationStats.lastSyncTime` (the CLI is in the IaC section) while you write. Then run a customer-managed failover on that test account, list the blobs, and count what's missing. Ten minutes of this teaches RPO better than any slide.

### Databases and messaging: DR is a data problem first

**In plain English:** servers can be rebuilt from a template in minutes. Last Tuesday's bookings can't. Every DR plan starts with where the data is, how far behind its copy is, and how the app finds the copy.

**The everyday analogy:** moving house in a hurry. You can buy another sofa, not another set of family photos, so plan the photos first. Where the analogy breaks: in DR the photos must also match each other. A booking without its document is worse than no booking.

Compute is cattle: IaC can recreate it. **Data is the hard part of every DR plan.** The table summarises the Azure options. For depth, follow the links.

| Data service | In-region HA | Cross-region DR | What you must design |
|---|---|---|---|
| **Azure SQL Database** | Zone-redundant configuration | **Failover groups** (read-write and read-only listener endpoints; the app never changes its connection string) or active geo-replication (readable secondaries, per database); geo-restore from geo-redundant backups as a slow fallback | Listener endpoints in connection strings, a failover policy (customer-managed is the safer default; check current guidance), a grace period, and secondary sizing |
| **Azure Cosmos DB** | Zone redundancy per region | Multi-region replication; service-managed failover; optional multi-region writes | The consistency level, the conflict resolution policy, and region priority |
| **Azure Database for PostgreSQL (flexible server)** | Zone-redundant HA | Cross-region read replicas promoted on failover, or geo-redundant backup restore | Promotion runbook, DNS or connection switch. Check current feature support. |
| **Service Bus** | Zone redundancy in Premium | Geo-disaster recovery (metadata only) or geo-replication (data). Check current GA status. | Whether in-flight messages must survive |
| **Storage** | ZRS | GZRS or RA-GZRS, object replication | Last Sync Time and secondary reads |

> 🔗 **Workload deep dive:** [Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups) and [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution) in the System Design track have the code. For messaging, see [Geo-recovery: what to deploy and how to fail over](#messaging-service-bus/h-11-geo-recovery-what-to-deploy-and-how-to-fail-over) and [Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied). Why asynchronous replication always means a non-zero RPO is explained in [Synchronous vs asynchronous replication](#sd-replication-sharding/h-synchronous-vs-asynchronous-replication).

Here's what a SQL failover group drill looks like, from Lalit's runbook. It's a planned (no data loss) failover, which is what you rehearse every quarter:

```mermaid
sequenceDiagram
    participant Ops as Payal, incident commander
    participant FG as SQL failover group
    participant P as SQL server UK South
    participant S as SQL server UK West
    participant App as ShipTrack in UK West
    participant AFD as Azure Front Door
    Ops->>App: Scale warm standby to full capacity
    Ops->>FG: Planned failover to UK West
    FG->>P: Stop accepting writes, drain the log
    P->>S: Ship remaining transactions
    FG->>S: Promote to primary
    FG-->>App: Listener DNS now points to UK West
    App->>S: Writes resume through the listener
    Ops->>AFD: Raise UK West origin priority
    AFD-->>Ops: Health probes green in UK West
    Ops->>Ops: Record measured RTO and RPO
```

#### Worked example: Lalit's one-line change

Before Month 6, eleven apps connected to `sql-shiptrack-prd-uks.database.windows.net`. Now they use the listener, `fog-shiptrack.database.windows.net`, whose DNS record follows the primary. In the first drill (illustrative figures), writes paused for about 2 minutes and nothing was redeployed. "Edit eleven apps" went from hours to zero.

Messaging needs the same thought. Service Bus geo-disaster recovery copies **metadata**, not messages, so messages in UK South wait for the region to return. ShipTrack's outbox lives in SQL, so unsent events replicate with the database and can be published from UK West. Consumers must be idempotent, because some events will arrive twice.

> **Boundary check:** a failover group has one writer, and replication is asynchronous, so a forced failover can lose recent writes. The listener hides the server name, not the write pause or an undersized secondary.

**Edge cases and exceptions:**

- **An undersized secondary** saves money until it becomes the primary and runs at 100% CPU. For Tier 1, match the sizes.
- **Stores that fail over separately.** SQL, Cosmos DB and storage each switch on their own command and clock. Fix their order in the runbook and record each one's data-loss window.

> **Mini-challenge:** In the drill, the failover group switch completes in 40 seconds, but ShipTrack's writes keep failing for 6 minutes. What's the likely cause?
>
> <details><summary>Answer</summary>
>
> Pooled connections, and possibly cached DNS answers, still point at the old primary, which no longer accepts writes. The fix is in the app: retry policies that treat failover errors as transient and reconnect, a sensible connection lifetime, and a drill step that measures **time to first successful write**, not "failover complete".
>
> </details>

### The hidden regional dependencies

**In plain English:** a region-ready app needs more than its data and servers. Everything they depend on (network, DNS, secrets, quota, images, pipelines) must already be waiting in the other region.

**The everyday analogy:** evacuating a hospital. The receiving hospital has beds and the patients' records, but nobody has the pharmacy keys and the staff badges don't open the doors. Every small thing you forgot is the thing that stops you.

Month 6's real lesson was the list of things that *weren't* the database. Before you call any design "multi-region", walk this list. Each item is regional and needs a deliberate answer.

- **Private endpoints and DNS records.** A private endpoint is regional. The secondary needs its own private endpoints, and your Private DNS zone needs a plan for which A record wins. You might use separate zones linked per region, or update records at failover. [Chapter 4](#az-private-endpoints-dns) covers the split-horizon mechanics.
- **The hub network.** The DR region needs its own hub, with a firewall, DNS Private Resolver and gateway connectivity back to Leeds, *already deployed*. Building a hub during an outage is not a plan. See [Chapter 3](#az-hub-spoke).
- **Key Vault.** Keep a vault per region, populated by your pipeline, rather than relying on platform replication behaviour you don't control.
- **Quota and capacity.** Pre-request quota in the secondary. For the most critical capacity, consider capacity reservations. Check the current terms.
- **Container images.** A Premium Azure Container Registry with geo-replication, or a registry per region.
- **Observability.** A Log Analytics workspace in the failed region can't tell you what's happening in the healthy one.
- **Automation.** Runbooks, Automation accounts and pipeline agents hosted in the failed region.
- **Identity for automation.** Managed identities are regional resources. A user-assigned identity needs an equivalent in the DR region, with the same role assignments.
- **Global routing.** Front Door origin groups with priorities and health probes. [Chapter 5](#az-load-balancing) covers origin priority and failover behaviour.

```mermaid
flowchart TB
    subgraph glob["Global"]
        afd["Azure Front Door<br/>origin priority 1 and 2"]
        dns["Private DNS Zone<br/>privatelink records"]
    end
    subgraph p["UK South, active"]
        hubp["Azure Firewall<br/>hub UK South"]
        appp["App Service<br/>zone-redundant"]
        sqlp["Azure SQL Database<br/>primary, zone-redundant"]
        kvp["Key Vault<br/>UK South"]
    end
    subgraph w["UK West, warm standby"]
        hubw["Azure Firewall<br/>hub UK West"]
        appw["App Service<br/>scaled down"]
        sqlw["Azure SQL Database<br/>failover group secondary"]
        kvw["Key Vault<br/>UK West"]
    end
    afd --> appp
    afd -.->|"priority 2"| appw
    sqlp -->|"geo-replication"| sqlw
    dns --- sqlp
    dns -.- sqlw
```

#### Worked example: the dependency walk after Month 6

You, Madhuri and Ishwar walk the list with the UK West subscription open. Each gap gets an owner and a fix the pipeline deploys on every release:

| Dependency | Month 6 | Fix | Owner |
|---|---|---|---|
| Hub, firewall, DNS Private Resolver | None in UK West | A second hub, connected to Leeds | Madhuri |
| Key Vault | One vault | A vault per region, filled by the pipeline | Akhil |
| Quota | A fraction of the need | Pre-approved vCPU quota | Ishwar |
| Pipeline agents | UK South only | Agent pools in both regions | Ishwar |

> **Boundary check:** the list is a snapshot, and every feature can add a regional dependency. Re-walk it at design reviews and let drills find the rest. Global dependencies (Entra ID, Front Door, your Git host) stay shared whatever you duplicate.

**Edge cases and exceptions:**

- **Partner allowlists.** EDI partners often allowlist AetherCorp's outbound IPs. The UK West firewall's IPs differ, so register them in advance.
- **One resource, two private endpoints.** Both want the same A record in the same Private DNS zone, and the last write wins. Decide which region owns it, and flip it in the runbook.

> **Mini-challenge:** Step 3 of the runbook says "run the `dr-deploy` pipeline". Its self-hosted agents run on a scale set in UK South. Spot the problem.
>
> <details><summary>Answer</summary>
>
> In a UK South outage, the agents that run recovery are down with the region you're recovering from: the ASR-vault mistake in a new costume. Add an agent pool in UK West (or Microsoft-hosted agents, if network rules allow) and drill `dr-deploy` with the UK South agents switched off.
>
> </details>

### DR drills and runbooks

**In plain English:** a DR plan is a guess until you've run it. Drills turn the guess into a measured number and find the missing piece on a quiet Thursday.

**The everyday analogy:** a fire drill. Nobody learns the exits from a laminated sign, and the first drill always finds a fire door wedged open. Where the analogy breaks: a DR drill must also bring everyone back in (failback), often the riskier half.

A DR plan becomes real in three steps: **write it as code, rehearse it on a calendar, and measure the result.**

**Runbook structure (AetherCorp's template):**

1. **Declare.** State the objective criteria for declaring a regional disaster. For example: "Tier 1 error rate above 25% for 20 minutes, with an Azure Service Health incident for a dependency in the region, and no mitigation estimate." Name who may declare (the incident commander, with the CIO informed, not asked). This kills the 70-minute debate.
2. **Communicate.** Use status page and customer templates written in advance.
3. **Foundation first.** Confirm that the DR hub, DNS, Key Vault and pipeline are healthy in the secondary.
4. **Data.** Run the SQL failover group failover (forced only if planned is impossible; record the data-loss window), Cosmos DB region failover, and the storage account failover decision, keeping the Last Sync Time in mind.
5. **Compute.** Scale the warm standby out, or run the ASR recovery plan for Tier 2 VMs.
6. **Traffic.** Change Front Door origin priority or disable the primary origin, and confirm with health probes.
7. **Validate.** Run synthetic transactions and check that every Tier 1 user journey is green.
8. **Record.** Log the measured RTO and RPO, the deviations and the improvement tickets.
9. **Failback.** Do it later, as a planned, rehearsed event: reprotect, resync, then a planned failover back.

> 🔗 **Workload deep dive:** [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) and [A region-evacuation runbook (outline)](#sd-multi-region/h-a-region-evacuation-runbook-outline) go deeper on split brain and fencing.

**Drill types, cheapest first:**

| Drill | What it proves | Blast radius | AetherCorp cadence |
|---|---|---|---|
| Tabletop | People know the steps and who decides | None | Every quarter, plus every new on-call engineer |
| Backup test restore | Backups restore, and the restore time is known | A sandbox subscription | Monthly, automated |
| ASR **test failover** | Tier 2 VMs boot and run in UK West, in an isolated VNet | None to production; replication continues | Quarterly |
| SQL failover group **planned failover** | Listener switching, app reconnect and real RTO | Brief write pause | Quarterly, in a maintenance window |
| Fault injection with Azure Chaos Studio | Zone loss and dependency loss behave as designed | Controlled | Monthly in staging; per quarter in production for zone faults |
| Full region game day | Everything, including the people | Real | Twice a year |

> 🔗 **Workload deep dive:** [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days), [Chaos engineering with Azure Chaos Studio](#services-scale/h-8-chaos-engineering-with-azure-chaos-studio) and [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio) cover the experiment design.

#### Worked example: the first planned failover drill

Payal is incident commander. The `dr-drill` pipeline stamps each step (illustrative figures): declare 18 minutes, foundation check 4, failover group to first successful write 4, scale-out 12, Front Door switch 3, synthetic checks 9. **Total: 50 minutes against a 60-minute objective.**

It "passes" and still raises three tickets (slow one-at-a-time scale-out, a check needing a manual login, a dashboard reading only UK South). Each is a minute saved in a real event.

> **Boundary check:** a drill proves the path you drilled, at that scale, on that day. It doesn't reproduce peak load, cold caches or a region of customers failing over at once. One passing drill is evidence, not proof.

**Edge cases and exceptions:**

- **Passing because the primary is healthy.** If UK West quietly calls something in UK South, a drill with the primary up won't notice. Cut the primary off (a deny rule or a Chaos Studio fault) where you can.
- **The author always runs it.** A runbook that only its author can run is a person, not a runbook. Let the newest on-call engineer drive the tabletop.

Here's the lifecycle of an ASR-protected VM through a test failover and a real one:

```mermaid
stateDiagram-v2
    [*] --> Protected
    Protected: Replicating to UK West
    Protected --> TestFailedOver: test failover into isolated VNet
    TestFailedOver --> Protected: cleanup test failover
    Protected --> FailedOver: failover, recovery plan
    FailedOver: Running in UK West, not yet committed
    FailedOver --> Committed: commit
    Committed --> Reprotected: reprotect, reverse replication
    Reprotected: UK West to UK South replication
    Reprotected --> FailedBack: planned failover back
    FailedBack --> Protected: reprotect again
```

And here's AetherCorp's first year of drills, set after Month 6:

```mermaid
gantt
    title AetherCorp DR drill calendar, first year
    dateFormat YYYY-MM-DD
    axisFormat %b
    section Tabletop
    Tier 1 tabletop          :t1, 2027-01-12, 1d
    Tier 1 tabletop          :t2, 2027-04-13, 1d
    Tier 1 tabletop          :t3, 2027-07-13, 1d
    section Test failover
    ASR test failover Tier 2 :a1, 2027-02-09, 2d
    ASR test failover Tier 2 :a2, 2027-05-11, 2d
    section Planned failover
    SQL failover group drill :s1, 2027-03-09, 1d
    SQL failover group drill :s2, 2027-06-08, 1d
    section Game day
    UK region game day       :g1, 2027-06-22, 2d
```

## Boundaries and the Well-Architected lens

### When to use it

- **Zone redundancy:** use it for any production workload in a region that has zones, unless the service doesn't support it. The extra cost is often modest (sometimes just more instances, and in some services nothing), and inter-zone transfer is free. *Reliability, Cost Optimisation.*
- **Multi-region DR:** use it when the business impact analysis puts the MTD below the time it would take to rebuild from backups, when contracts or regulators require a region-loss scenario, or when a composite SLA target can't be met within one region. *Reliability, Operational Excellence.*
- **Active-active:** use it when the RTO is near zero, users are spread geographically so both regions do useful work, and the data model tolerates multi-writer or partitioned writes. *Reliability, Performance Efficiency.*
- **Immutable, MUA-protected backups:** use them for every production data store, without exception. Ransomware and insider risk are not region-shaped. *Security, Reliability.*

### When NOT to use it

- **Don't go active-active because it sounds safest.** If your data has a single source of truth, such as stock, credit limits or invoice numbering, active-active means conflict engineering you may not need. A warm standby with a tested 30-minute RTO is often the better business answer. *Cost Optimisation, Operational Excellence.*
- **Don't buy ASR for PaaS.** ASR replicates VMs and physical servers. App Service, SQL Database and Cosmos DB have their own DR features. *Cost Optimisation.*
- **Don't GZRS everything.** Scratch data, build caches and data you can regenerate deserve LRS or ZRS. Geo-replication has its own data-transfer meter on the storage pricing page; [Chapter 8](#az-cost) has the story of the account that proved it. *Cost Optimisation.*
- **Don't use availability sets for new designs** where zones exist. Use zones, or VMSS Flexible with zone spreading. *Reliability.*
- **Don't count the SLA as your design target.** Your SLO should be tighter than any SLA you sign, and your architecture should be designed to the SLO. *Reliability.*

### Hard boundaries, quotas and limits

Check the current limits for every number. They change.

- **Zonality is fixed at creation** for most compute and many network resources. Retrofitting zones means redeploying. *Operational Excellence.*
- **Logical zone numbers differ between subscriptions.** Read the mappings before you align zonal resources across subscriptions. *Reliability.*
- **GRS targets are fixed by the pair.** You can't choose. Non-paired regions may not offer GRS at all. *Reliability, Security (residency).*
- **Geo-replication is asynchronous.** RPO is non-zero, and failover loses writes after the Last Sync Time. After failover, the account is LRS until you re-enable geo-redundancy. *Reliability.*
- **Azure Files does not support RA-GRS or RA-GZRS**, and the archive tier does not support ZRS, GZRS or RA-GZRS. *Reliability.*
- **ASR has support matrices** for OS versions, disk types and sizes, and some VM features. Check them before you promise ASR for a workload. *Operational Excellence.*
- **Immutable vault locking is irreversible.** Test with "unlocked" first, and agree retention with legal before you lock. *Security.*
- **Secondary capacity isn't guaranteed** in a regional event: everyone fails over at once. Pre-provisioned warm standby, or capacity reservations, buy certainty. *Reliability, Cost Optimisation.*
- **SQL failover groups:** there are limits on the number of groups, and on which databases and elastic pools can be grouped. Check the current docs. *Reliability.*

### Well-Architected summary

| Pillar | What this chapter changes at AetherCorp |
|---|---|
| Reliability | Composite SLA per journey, zone redundancy by default, tiered RPO and RTO, a DR strategy per tier, drills |
| Security | Immutable vaults, soft delete, MUA with a Resource Guard owned by Akhil's security team, and DR regions inside the same geography |
| Cost Optimisation | The cheapest DR rung that meets each tier's targets, and no geo-redundancy for regenerable data |
| Operational Excellence | Runbooks in Git, measured RTO and RPO, a drill calendar, and IaC that deploys to either region from one parameter |
| Performance Efficiency | Read from the nearest replica where consistency allows, and keep the warm standby large enough to absorb the first wave |

## AZ-305 decision matrix

**How to read it:** find the phrase naming the failure (a datacentre, a region, ransomware) and the phrase naming the constraint (no data loss, lowest cost, no connection-string change). The first picks the family of answers, the second picks the answer.

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Survive a datacentre failure with no data loss, in one region" | **Zone-redundant** services (ZRS, zone-redundant SQL, zone-redundant App Service) | Availability sets stay inside one datacentre. GRS is asynchronous, so failover loses data. |
| "Survive the loss of a rack and planned maintenance, legacy VMs, region without zones" | **Availability set** | Zones aren't available. A single VM has no redundancy. |
| "Survive a region outage; RPO in minutes; VMs" | **Azure Site Recovery** to the paired or chosen region | Backup's RPO is the backup interval, and its restore RTO is hours. |
| "Recover from ransomware or accidental deletion" | **Azure Backup** with an immutable vault, soft delete and MUA | ASR and geo-replication faithfully replicate the encrypted or deleted state. |
| "Restore VM backups in the secondary region when the primary is down" | Recovery Services vault on **GRS** with **cross-region restore** | An LRS or ZRS vault has no copy outside the region. |
| "Blob data must survive zone *and* region loss, and be readable in the secondary during an outage" | **RA-GZRS** | GRS has no zone resilience in the primary. Plain GZRS has no secondary read. |
| "Azure Files share; readable secondary needed" | Not RA-GRS (unsupported). Use **GZRS** with failover, or application-level replication. | RA-GRS and RA-GZRS aren't supported for Azure Files. |
| "Azure SQL; automatic reconnection after a regional failover with no connection-string change" | **Failover group** with listener endpoints | Active geo-replication alone means the app must change its server name. |
| "Globally distributed users, writes in every region, RTO near zero" | **Cosmos DB** with multi-region writes and an explicit conflict policy | SQL failover groups have a single writer. Failover isn't instant. |
| "Lowest cost; RTO 48 hours is acceptable" | **Backup and restore**, with IaC to rebuild | Warm standby pays every month for capacity you don't need. |
| "RTO under 1 hour, cost-sensitive" | **Warm standby**, scaled down, with tested scale-out | Pilot light's deploy-and-scale step is risky inside an hour. Active-active is costlier than needed. |
| "Composite SLA 99.99% for a web app" | Zone-redundant tiers, soft dependencies off the critical path, **two regions behind Front Door** | A single region rarely composes to four nines once you multiply every hard dependency. |

> **AZ-305 exam tip:** When a question mentions "minimise cost" alongside an RTO in hours, the answer is almost never active-active. When it mentions "no data loss" and a regional outage in the same sentence, look for a synchronous option. Across regions, that usually doesn't exist for most services, so the honest answer accepts a small RPO or uses zones instead.

> **Mini-challenge:** Exam-style: Tier 2 VMs must survive a region outage with RPO 1 hour and RTO 8 hours, at the lowest cost. Azure Backup to a GRS vault with cross-region restore, or Azure Site Recovery?
>
> <details><summary>Answer</summary>
>
> **Azure Site Recovery.** Backup's RPO is the backup interval, and the Enhanced policy's shortest interval (four hours in this chapter's template; check the current options) can't meet one hour. "Lowest cost" means the cheapest option *that meets the targets*.
>
> </details>

## Infrastructure as code

Everything below is **shape only — check the current API version and property names** in the Bicep resource reference and the AzureRM provider docs. Note that the AzureRM provider is on **5.x** (GA since 2026-07-28). Resource providers are no longer auto-registered by default, so register `Microsoft.RecoveryServices` and `Microsoft.DataProtection` deliberately in your subscription vending ([Chapter 6](#az-iac)).

### Bicep: a Recovery Services vault with immutability, soft delete and cross-region restore

```bicep
// modules/backup-vault.bicep: shape only, check the current API version
@description('Region for the vault. Back up into a vault in the SAME region as the workload.')
param location string = resourceGroup().location

@description('Vault name, e.g. rsv-shiptrack-prd-uks')
param vaultName string

@allowed([ 'GeoRedundant', 'ZoneRedundant', 'LocallyRedundant' ])
param storageRedundancy string = 'GeoRedundant'

@description('Cross-region restore requires GeoRedundant storage')
param crossRegionRestore bool = true

@allowed([ 'Disabled', 'Unlocked', 'Locked' ])
@description('Start Unlocked. Locked is irreversible.')
param immutability string = 'Unlocked'

param tags object = {}

resource vault 'Microsoft.RecoveryServices/vaults@2024-04-01' = {
  name: vaultName
  location: location
  tags: tags
  sku: { name: 'RS0', tier: 'Standard' }
  identity: { type: 'SystemAssigned' }
  properties: {
    publicNetworkAccess: 'Disabled'
    securitySettings: {
      immutabilitySettings: { state: immutability }
      softDeleteSettings: {
        softDeleteState: 'AlwaysON'
        softDeleteRetentionPeriodInDays: 14
      }
    }
    redundancySettings: {
      standardTierStorageRedundancy: storageRedundancy
      crossRegionRestore: (crossRegionRestore && storageRedundancy == 'GeoRedundant') ? 'Enabled' : 'Disabled'
    }
  }
}

output vaultId string = vault.id
```

### Bicep: an Enhanced (hourly) VM backup policy for Tier 1

```bicep
// modules/vm-backup-policy.bicep: shape only, check the current API version
param vaultName string
param policyName string = 'vm-enhanced-4h-30d'
@minValue(4)
param hourInterval int = 4
param dailyRetentionDays int = 30
param weeklyRetentionWeeks int = 12
param timeZone string = 'GMT Standard Time'

resource vault 'Microsoft.RecoveryServices/vaults@2024-04-01' existing = {
  name: vaultName
}

resource policy 'Microsoft.RecoveryServices/vaults/backupPolicies@2024-04-01' = {
  parent: vault
  name: policyName
  properties: {
    backupManagementType: 'AzureIaasVM'
    policyType: 'V2' // Enhanced policy: hourly schedules
    instantRpRetentionRangeInDays: 7
    timeZone: timeZone
    schedulePolicy: {
      schedulePolicyType: 'SimpleSchedulePolicyV2'
      scheduleRunFrequency: 'Hourly'
      hourlySchedule: {
        interval: hourInterval
        scheduleWindowStartTime: '2027-01-01T06:00:00Z'
        scheduleWindowDuration: 16
      }
    }
    retentionPolicy: {
      retentionPolicyType: 'LongTermRetentionPolicy'
      dailySchedule: {
        retentionTimes: [ '2027-01-01T06:00:00Z' ]
        retentionDuration: { count: dailyRetentionDays, durationType: 'Days' }
      }
      weeklySchedule: {
        daysOfTheWeek: [ 'Sunday' ]
        retentionTimes: [ '2027-01-01T06:00:00Z' ]
        retentionDuration: { count: weeklyRetentionWeeks, durationType: 'Weeks' }
      }
    }
  }
}
```

### Bicep: zone-redundant building blocks, parameterised by region

**In plain English:** the DR region is just another deployment of the same template. Deployed on every release, it can't fall behind.

The key design move is **one template and two parameter files**, `uksouth.bicepparam` and `ukwest.bicepparam`. The DR region is just another deployment, run by the same pipeline on every release, so it can never go eight months stale again.

```bicep
// modules/zr-stack.bicep: shape only, check current API versions and SKU support per region
param location string
param namePrefix string
@description('False for regions without availability zones')
param zonesAvailable bool = true
param appInstanceCount int = 3

var zones = zonesAvailable ? [ '1', '2', '3' ] : []

resource sa 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: '${namePrefix}docs'
  location: location
  kind: 'StorageV2'
  sku: { name: zonesAvailable ? 'Standard_RAGZRS' : 'Standard_RAGRS' }
  properties: {
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    publicNetworkAccess: 'Disabled'
  }
}

resource plan 'Microsoft.Web/serverfarms@2023-12-01' = {
  name: '${namePrefix}-asp'
  location: location
  sku: { name: 'P1v3', capacity: appInstanceCount }
  properties: {
    zoneRedundant: zonesAvailable
  }
}

resource pip 'Microsoft.Network/publicIPAddresses@2024-01-01' = {
  name: '${namePrefix}-lb-pip'
  location: location
  sku: { name: 'Standard' }
  zones: zones // all three zones gives a zone-redundant IP
  properties: { publicIPAllocationMethod: 'Static' }
}

resource sqlServer 'Microsoft.Sql/servers@2023-08-01-preview' existing = {
  name: '${namePrefix}-sql'
}

resource db 'Microsoft.Sql/servers/databases@2023-08-01-preview' = {
  parent: sqlServer
  name: 'shiptrack'
  location: location
  sku: { name: 'GP_Gen5_4', tier: 'GeneralPurpose' }
  properties: {
    zoneRedundant: zonesAvailable
    requestedBackupStorageRedundancy: 'Geo'
  }
}
```

### Terraform: the same vault, policy and protection

```hcl
# modules/backup/main.tf: AzureRM 5.x, shape only, check current argument names
variable "location"            { type = string }
variable "resource_group_name" { type = string }
variable "vault_name"          { type = string }
variable "hour_interval" {
  type    = number
  default = 4
}
variable "vm_ids" {
  type    = map(string)
  default = {}
}

resource "azurerm_recovery_services_vault" "this" {
  name                          = var.vault_name
  location                      = var.location
  resource_group_name           = var.resource_group_name
  sku                           = "Standard"
  storage_mode_type             = "GeoRedundant"
  cross_region_restore_enabled  = true
  soft_delete_enabled           = true
  immutability                  = "Unlocked" # "Locked" is irreversible
  public_network_access_enabled = false
}

resource "azurerm_backup_policy_vm" "tier1" {
  name                = "vm-enhanced-${var.hour_interval}h"
  resource_group_name = var.resource_group_name
  recovery_vault_name = azurerm_recovery_services_vault.this.name
  policy_type         = "V2"
  timezone            = "GMT Standard Time"

  backup {
    frequency     = "Hourly"
    time          = "06:00"
    hour_interval = var.hour_interval
    hour_duration = 16
  }

  retention_daily {
    count = 30
  }

  retention_weekly {
    count    = 12
    weekdays = ["Sunday"]
  }
}

resource "azurerm_backup_protected_vm" "this" {
  for_each            = var.vm_ids
  resource_group_name = var.resource_group_name
  recovery_vault_name = azurerm_recovery_services_vault.this.name
  source_vm_id        = each.value
  backup_policy_id    = azurerm_backup_policy_vm.tier1.id
}
```

### Terraform: zone-redundant storage and a SQL failover group

```hcl
# modules/data-dr/main.tf: shape only
resource "azurerm_storage_account" "docs" {
  name                            = "${var.prefix}docs"
  resource_group_name             = var.resource_group_name
  location                        = var.primary_location
  account_tier                    = "Standard"
  account_replication_type        = var.zones_available ? "RAGZRS" : "RAGRS"
  min_tls_version                 = "TLS1_2"
  allow_nested_items_to_be_public = false
  public_network_access_enabled   = false
}

resource "azurerm_mssql_failover_group" "shiptrack" {
  name      = "${var.prefix}-fog"
  server_id = var.primary_sql_server_id
  databases = var.database_ids

  partner_server {
    id = var.secondary_sql_server_id
  }

  read_write_endpoint_failover_policy {
    mode = "Manual" # customer-managed: a human declares the disaster
  }

  readonly_endpoint_failover_policy_enabled = true
}
```

Connection strings then use the **listener**, `<fog-name>.database.windows.net`, never the server name. That single change would have saved two hours in Month 6.

> **Boundary check:** IaC rebuilds infrastructure, not data, quota or DNS ownership. Those live in the runbook and the drill.

**Edge cases and exceptions:**

- **Naming rules differ.** `'${namePrefix}docs'` must be 3 to 24 lowercase letters and digits. A prefix like `shiptrack-prd` suits the plan and breaks the storage account, so give storage a hyphen-free prefix.
- **Locked means locked.** `immutability: 'Locked'` can't be undone. Keep it out of module defaults and set it per production vault after legal sign-off. Test with `Unlocked`, which enforces the same rules but stays reversible.

### CLI: zone mappings, Last Sync Time, failovers and test failover

```bash
# 1. Logical-to-physical zone mappings for this subscription (shape only)
SUB=$(az account show --query id -o tsv)
az rest --method get \
  --url "https://management.azure.com/subscriptions/$SUB/locations?api-version=2022-12-01" \
  --query "value[?name=='uksouth'].availabilityZoneMappings"

# 2. How far behind is the geo-secondary? (the observed RPO right now)
az storage account show -n stshiptrackdocs -g rg-shiptrack-prd-uks \
  --expand geoReplicationStats \
  --query "{status:geoReplicationStats.status, lastSync:geoReplicationStats.lastSyncTime}"

# 3. Storage account failover on a TEST account (unplanned type loses writes after lastSync)
az storage account failover -n stdrdrilltest -g rg-dr-drill --yes
# Planned failover (no data loss) where supported: check the current flag name
# az storage account failover -n stdrdrilltest -g rg-dr-drill --failover-type Planned --yes

# 4. SQL failover group: planned failover to UK West (run against the SECONDARY server)
az sql failover-group set-primary \
  -g rg-shiptrack-prd-ukw -s sql-shiptrack-prd-ukw -n fog-shiptrack

# 5. Backup: on-demand backup and list recovery points
az backup protection backup-now -g rg-backup-prd-uks -v rsv-shiptrack-prd-uks \
  -c vm-app01 -i vm-app01 --backup-management-type AzureIaasVM --retain-until 31-01-2027
az backup recoverypoint list -g rg-backup-prd-uks -v rsv-shiptrack-prd-uks \
  -c vm-app01 -i vm-app01 --backup-management-type AzureIaasVM -o table

# 6. ASR test failover of a recovery plan into an isolated VNet.
#    The az site-recovery extension's verbs vary by version: shape only, check `az site-recovery -h`.
az extension add --name site-recovery
az site-recovery recovery-plan list -g rg-asr-ukw --vault-name rsv-asr-ukw -o table
```

For ASR, the most widely documented path today is still Azure PowerShell. Keep it in the runbook next to the CLI:

```bash
# PowerShell (pwsh), run from a pipeline agent or Cloud Shell: shape only
pwsh -Command '
  $vault = Get-AzRecoveryServicesVault -Name "rsv-asr-ukw" -ResourceGroupName "rg-asr-ukw"
  Set-AzRecoveryServicesAsrVaultContext -Vault $vault
  $rp  = Get-AzRecoveryServicesAsrRecoveryPlan -Name "rp-tier2-edi"
  $job = Start-AzRecoveryServicesAsrTestFailoverJob -RecoveryPlan $rp `
           -Direction PrimaryToRecovery -AzureVMNetworkId "/subscriptions/.../vnet-dr-isolated"
  # ...validate the app inside the isolated VNet, then:
  Start-AzRecoveryServicesAsrTestFailoverCleanupJob -RecoveryPlan $rp -Comment "Q1 drill passed"
'
```

> **Try this yourself:** Put steps 2, 4 and the PowerShell test failover in one pipeline called `dr-drill`, with a manual approval gate. Have the pipeline write the start and end timestamps of each step to a Log Analytics custom table. Your measured RTO then becomes a KQL query, not a stopwatch on someone's phone.

### Guardrails checklist

- [ ] Every Tier 1 and Tier 2 journey has a **written composite SLA** calculation, using current published SLAs and named hard and soft dependencies.
- [ ] RPO, RTO and MTD are agreed **per tier**, signed off by the business owner, and stored with the architecture decision record.
- [ ] Azure Policy **audits or denies** non-zonal SKUs for production in regions with zones: storage that isn't ZRS or GZRS, SQL without zone redundancy, Standard public IPs without zones. See [Chapter 2](#az-governance-policy).
- [ ] Backup is enforced by policy (`deployIfNotExists` to a vault per region) for every production VM and supported PaaS store.
- [ ] Production vaults have **soft delete always on**, **immutability** (locked after legal sign-off) and **multi-user authorisation** with a Resource Guard owned by security.
- [ ] Any vault that's meant to support region loss is **GRS with cross-region restore**.
- [ ] Apps use **failover-group listeners** and storage `-secondary` endpoints where reads must survive region loss.
- [ ] The DR region has a **pre-deployed hub, DNS, Key Vault, private endpoints and quota**, deployed by the same pipeline on every release.
- [ ] Front Door **origin priorities and health probes** are defined and tested.
- [ ] The DR drill calendar is in the ops calendar, and every drill writes **measured RTO and RPO** to a dashboard.
- [ ] Regenerable data is **not** on GZRS. Data that must survive a region is **not** on LRS.

## War stories

> **War story:** *The failover that worked perfectly and lost the morning.* A team ran a customer-managed failover on a GRS storage account during a real regional event. The failover itself was quick. What they hadn't checked was the Last Sync Time: replication was lagging that morning because of a large batch import, so a block of writes didn't exist in the secondary. Worse, the account was now LRS in the new region, and re-enabling geo-redundancy took most of a day. **Lesson:** monitor `lastSyncTime` as a first-class metric with an alert, make "check Last Sync Time" step one of the storage failover runbook, and plan for running without geo-protection after a failover.

> **War story:** *Zones on paper.* An estate reported "100% zone redundant" because every App Service plan had zone redundancy switched on. A Chaos Studio zone-down experiment in staging took the app down anyway. The plan's instance count was 2, below the minimum needed to spread across three zones. A self-hosted cache VM sat in zone 1, and the NAT Gateway was zonal in zone 1 with no counterpart in the other zones. **Lesson:** zone redundancy is a property of the *whole path*. Prove it with fault injection, not configuration screenshots.

> **War story:** *The ransomware that replicated.* An organisation with excellent ASR coverage found that its file servers' encrypted disks had replicated faithfully to the DR region within minutes. The recovery points from before the encryption had aged out of the replication window. What saved them was an old-fashioned daily backup in a separate vault, with soft delete on. **Lesson:** DR and backup are different controls, and the backup vault must be outside the blast radius of the admin accounts that run production. That's what immutability and multi-user authorisation are for.

## Interview corner

**1. Two services in series each have an example SLA of 99.9%. What's the composite, and why does it matter?**
0.999 × 0.999 ≈ 99.8%. The allowance roughly doubles, from about 44 to about 88 minutes a month. Every hard dependency you add lowers the ceiling, so architects remove dependencies from the critical path (with async, caching and fallbacks) before buying higher tiers. More in the [Tier 2 interview bank](#az-interview-tier2).

**2. What's the difference between zonal and zone-redundant?**
A zonal resource is pinned to a zone you choose, and *you* build redundancy by deploying one per zone behind a load balancer. A zone-redundant resource is spread across zones by the platform, so one resource survives a zone loss. A design is only as zone-resilient as its least-redundant component.

**3. When would you use Azure Backup, and when Azure Site Recovery?**
Backup is for point-in-time recovery from deletion, corruption and ransomware, with long retention and immutability. ASR is for running VMs in another region after a region or site loss, with a short RPO and orchestrated recovery plans. Tier 1 VMs usually need both, because ASR replicates corruption faithfully. See the [Tier 1 bank](#az-interview-tier1).

**4. A customer needs 99.99% for a web app on Azure SQL. Walk me through the design.**
Start with the composite maths. Make every in-region tier zone-redundant, and take Service Bus, Key Vault and cache reads off the critical path. Run two regions behind Front Door, with SQL failover-group listeners and a tested failover. State the residual risks: failover time, correlated deployments and global dependencies. Then prove it with drills. The scenario version is in the [Tier 3 bank](#az-interview-tier3), and the database depth is in the System Design track's [RPO and RTO interview question](#sd-interview-tier2/h-q40-what-s-the-difference-between-rpo-and-rto-and-how-do-they-drive-your-dr-design).

**5. Your DR plan says "RTO 4 hours". How do you know it's true?**
You don't, until you've measured it. Run a tabletop, then test failovers, then planned failovers, then a game day, and record start and end timestamps automatically. Include the detection and decision time, not just the technical steps.

## Check your understanding

1. Three services in series have example SLAs of 99.9%, 99.95% and 99.99%. Roughly what's the composite, and which change helps most?

<details><summary>Answer</summary>

About 99.84%. The 99.9% link costs the most, so make that dependency soft (asynchronous, cached or with a fallback) or raise its tier. Upgrading the 99.99% link barely moves the number.

</details>

2. What happens to writes made after the Last Sync Time in an unplanned failover of a GZRS account?

<details><summary>Answer</summary>

They may be lost. Afterwards the account is LRS in the new primary until geo-redundancy is re-enabled and the full copy completes.

</details>

3. Ransomware hit a VM protected by both ASR and an immutable Backup vault. Which do you restore from?

<details><summary>Answer</summary>

Backup, from a point before the attack. ASR replicated the encrypted disks within minutes, and its short window may not reach back far enough.

</details>

4. A Tier 2 workload has RTO 8 hours and must minimise cost. Which DR rung do you start with?

<details><summary>Answer</summary>

The cheapest rung a drill shows can meet 8 hours: usually pilot light, or backup and restore if a scripted rebuild reliably fits.

</details>

5. Your drill measured a 50-minute RTO. Why isn't that the contract number?

<details><summary>Answer</summary>

One drill is one sample, run in daylight with a healthy primary. Keep an objective with margin, and use the measurements as evidence.

</details>

## Key takeaways

- **Composite SLA = multiply in series; complement in parallel.** Remove hard dependencies before you buy tiers. Always multiply global components back in.
- **Zone-redundant by default** in regions with zones. Zonality is set at creation, and inter-zone transfer has been free since May 2024.
- **Region pairs** fix your GRS target and give sequential updates. Non-paired regions mean you design cross-region DR yourself.
- **Set RPO and RTO per tier**, then pick the cheapest DR rung that meets them: backup and restore, pilot light, warm standby, active-active.
- **Backup is not DR, and DR is not backup.** Immutable, MUA-protected backups are the only defence against logical failure.
- **Storage geo-replication is asynchronous.** Watch the Last Sync Time, expect data loss on unplanned failover, and plan for running LRS afterwards.
- **DR is a data problem, then a networking problem, then a people problem.** Deploy the DR region on every release, and measure RTO in drills.

## Sources

- Microsoft Learn: Azure storage redundancy. https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy
- Microsoft Learn: Azure Site Recovery overview. https://learn.microsoft.com/azure/site-recovery/site-recovery-overview
- Microsoft Learn: Azure Backup overview. https://learn.microsoft.com/azure/backup/backup-overview
- Azure Updates: inter-availability-zone data transfer pricing (May 2024). https://azure.microsoft.com/updates/update-on-interavailability-zone-data-transfer-pricing
- Microsoft Learn: Azure reliability documentation (availability zones, region pairs). https://learn.microsoft.com/azure/reliability/
- Microsoft Learn: Well-Architected Framework, Reliability pillar. https://learn.microsoft.com/azure/well-architected/reliability/
- Microsoft Learn: Azure Architecture Center. https://learn.microsoft.com/azure/architecture/
- Microsoft Learn: Cloud Adoption Framework. https://learn.microsoft.com/azure/cloud-adoption-framework/
- Microsoft Learn: Exam AZ-305 study guide. https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Service Level Agreements for Online Services. https://www.microsoft.com/licensing/docs/view/Service-Level-Agreements-SLA-for-Online-Services
- Bicep documentation. https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider. https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
