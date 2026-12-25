---
title: Chapter 7 · Availability zones, BCDR and composite SLAs
track: Azure Infrastructure
date: 2026-12-02
summary: When a regional dependency outage turned AetherCorp's "four-hour RTO" into five hours of waiting, you started again from the maths. The chapter covers composite SLAs, zones and region pairs, tiered RPO and RTO, and Azure Backup and Site Recovery. Then come storage and database failover, and DR drills that prove the numbers.
---

"Is this a failover?" somebody asks. Four people are on the call, and the line stays silent. The plan is open, all 14 pages of it. After this chapter you can choose how much failure each system must survive, and calculate what you may promise. And you can prove in a drill that you recover in time.

## Learning objectives

After reading this page, you'll be able to:

- Explain RPO and RTO and set them for each tier
- Calculate a composite SLA for a chain and for parallel copies
- Compare availability zones, region pairs and disaster recovery designs
- Explain why a backup is not disaster recovery

## In short

Resilience (the ability to survive failures) on Azure is three separate questions. Teams that mix them up pay for it at 3 a.m.

1. **How available is the system while nothing big breaks?** This is high availability (HA). It uses availability zones (separate data centres in one region), zone-redundant services, load balancers and health probes. You measure it with the **composite SLA** (the combined uptime promise) of everything on the request path.
2. **How do you survive the loss of a whole region?** This is disaster recovery (DR). It uses region pairs, replication (copying data), Azure Site Recovery (ASR), database failover groups and a runbook. You measure it with **RTO** (how long you are down) and **RPO** (how much data you lose).
3. **How do you survive your own mistakes?** This is backup, for deletion, damaged data and ransomware. Replication copies your mistakes to the other region within seconds. Only point-in-time backups that cannot be changed protect you from your own pipeline.

The chapter's simple rules:

- **Multiply for services in a chain. For copies side by side, multiply the failure chances.** Take seven services, each with "three or four nines" (99.9% or 99.99%), all in one chain. Together they give fewer nines than any single one.
- **Zone-redundant is better than zonal, and zonal is better than regional.** Make zone redundancy the default for production in any region that has zones. Data transfer between zones has been free since May 2024, so the old cost argument is gone.
- **Choose RPO and RTO for each tier (group of systems), not for the whole company.** Then choose the cheapest DR strategy that meets them: backup and restore, pilot light, warm standby or active-active.
- **A DR plan that nobody has tested is only a guess.** The only RTO that counts is the one you measured in a drill.

This track explains *how*. The *why* is in the Enterprise Architecture track's [governance chapter](#ea-governance): who owns resilience decisions, how much risk is accepted, and what proof auditors need.

## Words you need

| Word | Simple meaning |
|---|---|
| High availability (HA) | Staying up when a small part breaks |
| Disaster recovery (DR) | Getting back after a large failure, such as a whole region |
| Region / zone | A group of data centres in one area / one separate site inside it |
| SLA | The provider's money promise about uptime |
| Composite SLA | The combined number for all services on one request path |
| RTO | How long you can be down |
| RPO | How much recent data you can lose |
| Replication | Copying data to another place |
| Failover / failback | Moving to the second copy / moving back |
| Backup | A saved copy from a point in the past |
| Dependency | Something your system needs in order to work |
| Runbook | Written steps for an operation |
| Drill | A practice run of the recovery |
| Zone-redundant | Spread across zones by the platform |

## The outage or audit blocker

AetherCorp had a recovery plan. One Tuesday morning, somebody needed it.

### Month 6, Tuesday 06:40: the dashboard that wouldn't go green

It is 06:40 on a grey Tuesday. Kiran's phone buzzes next to a half-made packed lunch: `ShipTrack booking: 5xx above 10%` (server errors). She opens her laptop and watches the dashboard tile change from amber to red.

Across the UK and the EU, warehouse dispatchers are starting work. The first thing each of them does is book the day's collections.

Kiran is AetherCorp's operations and SRE (site reliability) lead, and she is on call this week.

- ShipTrack is the portal where business customers in the UK and EU track shipments and book collections. It starts returning errors.
- Within ten minutes, 40% of requests fail.
- Azure Service Health shows an active incident in UK South. It affects a platform service that ShipTrack's storage and messaging layers both depend on.
- The incident note promises updates every hour. It gives no time for a fix.

Kiran opens the DR plan. It is a 14-page document, written for an audit a year ago. Page 3 says, in bold, **"RTO: 4 hours. RPO: 15 minutes. Secondary region: UK West."** She pages you, Manoj (platform lead) and Rahul (DBA, database administrator).

"Is this a failover?" (moving to the other region) Manoj asks, thirty seconds into the call. Nobody answers. Everyone waits for someone else to say yes.

In the first two hours, you all learn these facts, one painful one at a time:

- **The databases.** Rahul's Azure SQL databases have active geo-replication (a live copy) to UK West, so the data is there. But the app's connection string points at the primary *server name*, not a failover-group listener (one fixed name that follows the primary). To fail over, someone must edit the settings in eleven App Service apps.
- **The compute.** There are no running servers in UK West at all. The "pilot light" (a small standby setup) in the plan was only a Bicep template. It was last run eight months ago, against an API version that has since changed.
- **The secrets.** The secrets are in the Key Vault in UK South. The platform copies them to the paired region, but only for reading during a failover that Microsoft starts. Nobody knows if that failover has happened.
- **The private endpoints.** They exist only in UK South. The Private DNS zones from [Chapter 4](#az-private-endpoints-dns) are global, but every A record (name to IP) in them points at a UK South IP.
- **The quota.** The subscription's vCPU quota (limit) in UK West is a small part of what the production App Service plans need. A request for more goes in at 07:50.
- **The blob data.** The storage account with shipment documents is RA-GRS (copied to another region, with read access). Reading from the secondary endpoint would work. But nobody had written the app to use the `-secondary` endpoint.

At 11:15, Microsoft fixes the problem and UK South recovers. ShipTrack is back by 11:40. No failover was ever completed. The outage lasted five hours, and the "four-hour RTO" never mattered. If the region had stayed down, Manoj estimates the team would have needed about eleven hours to start UK West.

### Wednesday 09:00: the CIO's question

Sandeep, the CIO, has a customer contract in front of him that promises **99.95% monthly availability** for ShipTrack. (This contract figure is illustrative.) He asks you one question:

> "Was that promise ever true?"

You do the maths in front of him on the whiteboard, and the answer is no. Even in a perfect month with no regional problem, ShipTrack's design could honestly promise only about **99.7%** (see the worked example below).

The contract allowed less than 22 minutes of downtime a month. The design's own maths allowed more than two hours.

Sandeep's instruction is short: "Make it true, prove it with a drill, and give me numbers that the auditor can read." This chapter is that work.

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

> **Aha!** The outage did not show a missing technology. Every building block was already there: geo-replication, RA-GRS, a paired region and a template. What was missing was how they **fit together**: listener endpoints, networking prepared in advance, quota, up-to-date IaC (infrastructure as code) and a drill. A drill would have found all six gaps on a quiet Thursday, not on a bad Tuesday.

## How Azure does it under the hood

An **SLA** is a promise about how often a service works. Before you promise anything, ask what can break, and how big it is.

### Failure domains: rack, datacentre, zone, region, geography

**In plain English:** every resilience feature answers one question. What is the biggest thing that can break and you still want to survive? A server, a building, a region, or your own team's mistakes? Name that thing first, then choose the feature.

A **failure domain** is an area that fails together. For example, a spare server in the next rack is no help when the whole building loses its power.

**The everyday analogy:** think of Russian dolls, one inside another. The rack is inside the datacentre, the datacentre inside the zone, the zone inside the region. Protecting a small doll does nothing for the big one around it. But a logical failure (bad data or bad code) is not a bigger doll. It is like a crack in the mould that made every doll, so it appears in every copy at once.

Here are the dolls, smallest first:

| Failure domain | What fails | Azure answer | What it does NOT protect against |
|---|---|---|---|
| Host or rack | A server, a top-of-rack switch, a power unit | Availability sets (fault domains), VMSS fault-domain spreading, platform auto-healing | A whole datacentre losing power or cooling |
| Datacentre | A building | Availability zones (zonal deployments across zones) | A region-wide control-plane or dependency incident |
| Zone | One of the physically separate zones in a region | Zone-redundant services (the platform spreads replicas) | A regional incident affecting all zones |
| Region | A regional dependency, a regional network or a control-plane problem | Multi-region DR: replication, ASR, failover groups, Front Door | Logical corruption, deletion and ransomware, because replication copies those too |
| Logical | A bad deployment, `DROP TABLE` (deleting a table), ransomware or a harmful admin | Point-in-time backups, soft delete, immutable (unchangeable) vaults, multi-user authorisation | Nothing. This is the last line of defence. |

#### Worked example: what ShipTrack really survived before Month 6

You and Manoj list each part. You ask what failure domain it covers on paper, and what it covers as it is really set up:

| ShipTrack component | On paper | In practice |
|---|---|---|
| App Service plan, not zone-redundant | Host or rack | Host or rack |
| Azure SQL, geo-replicated to UK West | Region | Only inside the region: with no listener, failover meant editing eleven apps |
| Storage account, RA-GRS | Region, for reads | Rack: the app never read the `-secondary` endpoint |
| Key Vault | Region, via the platform | Unknown |

The weakest row decides the answer. As it was set up, ShipTrack could survive losing a rack. Everything above that existed only on paper.

The Month 6 incident was a failure of a **dependency across the whole region**. Zones would not have saved ShipTrack, because the dependency was regional. But zones *would* have saved it from a problem in one zone two months earlier, which everyone had forgotten.

> **Boundary check:** each layer protects only its own doll.
>
> - Zones do not help against a regional dependency failure.
> - A second region does not help against a bad release sent to both.
> - Only backup helps against `DROP TABLE`.
>
> Each step up costs more every month, and makes the switch to the other copy slower and riskier.

**Edge cases and exceptions:**

- **Global services sit above the region.** Entra ID, Front Door and public DNS serve both regions. You cannot fail them over. So count them as parts of the chain, and call them less often (cached tokens, cached content).
- **The control plane (management part) can fail too.** During a regional incident, creating or scaling resources there may fail, while running workloads struggle on. So build the DR region in advance, not on the day.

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

> **Mini-challenge:** Rahul asks: "If I make the SQL database zone-redundant, are we safe from another Month 6?" What do you tell him?
>
> <details><summary>Answer</summary>
>
> No, but it is still worth doing. Month 6 affected the **whole region**, and all three zones are in that region. Zone redundancy protects the data layer if one building is lost, with no data loss and no failover step. For a regional problem he still needs the listener, a UK West setup built in advance and a drill. A different doll needs a different answer.
>
> </details>

### Composite SLAs: the maths every architect must do by hand

**In plain English:** a request needs every service on its path. So it is less available than any one of them. The composite SLA tells you how much less, before a customer contract teaches you the hard way.

**The everyday analogy:** old Christmas lights were wired in series (one after another). One broken bulb and the whole string went dark. Newer strings are wired in parallel (side by side), so one broken bulb leaves the others lit. But parallel bulbs still share one plug. Two Azure regions share Front Door, Entra ID and your deployment pipeline, so they are never fully independent.

An SLA is a money promise. If the service misses it, you get service credits (money back on your bill). It is **not** an engineering guarantee, and credits never pay for your customers' losses. For example, a warehouse misses a day of collections. AetherCorp gets a little money back on its Azure bill, and the warehouse gets nothing from that.

But SLAs are still the best published numbers you have to estimate your own availability. The maths is simple, and AZ-305 tests it more than any other idea.

> 🔗 **Workload deep dive:** the System Design track explains the same maths using requests in [Composite availability: chains and pairs](#sd-numbers/h-composite-availability-chains-and-pairs). The Services track applies it to a chain of microservice calls in [The availability maths of a call chain](#services-messaging/h-the-availability-maths-of-a-call-chain).

**Series (every component must be up): multiply.**

`A_total = A1 × A2 × … × An`

*Example (illustrative percentages):* two services at 99.9% each.

- 0.999 × 0.999 = 0.998001, or about **99.8%**.
- Allowed downtime goes from about 43.8 minutes a month to about 87.6 minutes.

The chain allows twice as much downtime as one service.

**Parallel (any one copy is enough): multiply the *failure* probabilities.**

`A_total = 1 − (1 − A1) × (1 − A2)`

*Example (illustrative percentages):* two independent copies at 99.9% each.

- Each copy fails 0.001 of the time.
- 0.001 × 0.001 is the chance that both fail.
- 1 − 0.001 × 0.001 = 0.999999, or **99.9999%**.

The parallel formula makes one big, hidden assumption: **the failures are independent** (one does not cause the other). Two VMs in the same rack are not independent. Two regions that share a global dependency are not fully independent either.

Examples are an identity provider, a DNS provider or your own deployment pipeline. So the parallel maths gives you the *best possible* number, not a prediction.

#### Worked example: ShipTrack's real composite SLA

All percentages below are **illustrative examples**, chosen to make the maths clear. Real Azure SLAs differ by service, SKU (product tier) and setup, and they change. Always check the current *Service Level Agreements for Online Services* before you put a number in a contract.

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

A month has about 43,800 minutes. At 99.71%, about 0.29% of that time may be downtime. That is about **127 minutes a month**. The contract promised 99.95%, which is about **22 minutes**.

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

There are exactly three ways, and this chapter uses all three.

1. **Make each link better.** Turn on zone redundancy, which usually gives the same service a higher SLA. Use the SKU or tier with the higher SLA. Where a service needs at least two instances for its SLA to apply, run them.
2. **Remove links from the critical path** (the services a request cannot succeed without).
   - A hard dependency is one the request cannot finish without. A soft dependency is one it *can* finish without.
   - Send the Service Bus message later, using a transactional outbox (save it in the database first). Then Service Bus leaves the chain for the booking request. A short Service Bus problem delays the next step, but the customer still gets a 200 (success).
   - Cache Key Vault secrets at start-up and refresh them sensibly. Then Key Vault leaves the chain too.
3. **Add parallel paths.** Deploy a second region behind Front Door. The *regional* stack (App Service plus SQL plus storage) is then in parallel. Global services such as Front Door and Entra stay in the chain.

Use ways 1 and 2 and you get this (still illustrative):

- App Service, zone-redundant: example 99.99%.
- SQL, zone-redundant: example 99.995%.
- Storage, ZRS: example 99.9% for writes. Reads from a cached copy are off the critical path.
- Service Bus and Key Vault: soft dependencies, so they leave the chain.

The chain becomes Front Door × Entra × App Service × SQL × Storage:

0.9999 × 0.9999 × 0.9999 × 0.99995 × 0.999 ≈ **99.86%**.

That is better, but storage is now the weakest link. For reads, serve documents through Front Door with caching. Make writes asynchronous (finished later). Then way 3 puts two regional stacks in parallel.

Here is a single regional stack, with the example figures:

- 0.9999 × 0.99995 × 0.9999 ≈ 0.99975. So it is down 0.00025 of the time.
- With two stacks in parallel, both are down 0.00025² ≈ 0.0000000625 of the time. The pair is at about 99.99999%.
- Front Door and Entra (example 99.99% each) stay in the chain. That gives about **99.98%** in total.

Two warnings keep this honest.

- **Failover takes time.** Health probes must notice the failure. DNS records and client caches must catch up. The database must fail over. Every minute of this is downtime that the formula ignores.
- **The regions share your deployment pipeline.** One bad release sent to both at once breaks both together. So safe deployment (in rings, one region at a time) protects resilience. It is not only good release practice.

> **Boundary check:** a composite SLA is an upper limit built from Microsoft's money promises, not a prediction. It leaves out your code, your releases and the minutes that a failover takes. Use it to find the weakest link and to refuse impossible contracts. Never use it as the number you promise.

**Edge cases and exceptions:**

- **Soft only on paper.** The Key Vault cache is off the critical path only if the code keeps using the cached secret when a refresh fails. Block the dependency in a test to prove it.
- **Months and years are different.** 99.9% a month allows about 43.8 minutes every month. 99.9% a year allows about 8.8 hours in one go. Check which period the contract measures.

> **AZ-305 exam tip:** expect a question that gives you three or four services with SLAs and asks for the composite.
>
> - In a chain, multiply.
> - For two regions, first work out each region's composite. Combine them with `1 − (1 − a)(1 − b)`. Then multiply by any global part in front, such as Front Door or Traffic Manager.
>
> The wrong answer usually forgets that global part.

> **Mini-challenge:** An API uses API Management (example 99.95%), two App Service instances that each have their own SLA (example 99.95%) and an Azure SQL database (example 99.99%). What is the composite? Then a colleague suggests adding Azure Cache for Redis (example 99.9%) on the request path "to improve availability". What happens to the number?

<details><summary>Answer</summary>

The App Service SLA covers the service as a whole, not each instance. So it is a single 99.95% link.

- 0.9995 × 0.9995 × 0.9999 ≈ 0.99890, or about 99.89%.
- If Redis is a *hard* dependency, multiply by 0.999. You get about 99.79%, which is lower.

A cache makes answers faster and takes load off. It improves availability only if the code treats it as a soft dependency and uses SQL when the cache fails. Then it is off the critical path, and the number stays at about 99.89%.

</details>

### Availability sets vs availability zones

**In plain English:** both stop one hardware failure from taking down every copy of your app. Availability sets spread copies inside one building. Zones spread them across separate buildings in the same region.

**The everyday analogy:** an availability set seats a large group at several tables, so one broken table does not spill everyone's dinner. Zones are three branches of the restaurant on different streets. A kitchen fire closes one branch, not the whole evening. In zone-redundant services, the platform keeps all branches' bookings the same for you. A real restaurant would need a lot of phone calls. This works only because zones are close enough for synchronous replication (both copies are written before the answer).

Both spread your VMs so that one failure does not stop them all. They differ in *what* they spread across.

**Availability sets** are the older method. They spread VMs across:

- **fault domains**: racks with separate power and network;
- **update domains**: groups that the platform restarts one at a time during planned maintenance.

All of this happens **inside one datacentre**. An availability set protects you from a rack failure and from maintenance restarts. It does not protect you from losing a building. The number of fault and update domains differs by region, so check the current limits.

**Availability zones** are separate physical sites inside a region. Each has its own power, cooling and network. They are far enough apart that a local disaster is unlikely to hit two.

They are close enough for synchronous replication. Most regions with zones have at least three. Not every region has zones, so check the current list for each region you choose.

There are three ways to deploy with zones, and AZ-305 often asks about the difference:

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

Five details of how it works often surprise people:

- **Logical vs physical zones.** Zone "1" in your subscription is only a *logical* label. Azure links logical zones to physical zones separately for each subscription. So zone 1 in AetherCorp's production subscription may be a different building from zone 1 in the connectivity subscription. If two subscriptions must match (for example a zonal firewall and zonal VMs), read the zone mappings from the subscription locations API. The CLI is shown later.
- **You cannot simply "add a zone" to an existing VM.** The zone is set when you create it. Moving a running VM into a zone usually means creating it again from its disks. Some move tools exist, so check the current docs. But plan for zones from day 1.
- **Zone redundancy is a setting for each service, and some need a certain SKU.** App Service needs a Premium-tier plan with zone redundancy turned on and enough instances to spread. Azure SQL needs a tier that supports zone redundancy. Check the current support list for each service and region.
- **Virtual Machine Scale Sets in Flexible orchestration** (a mode that lets you manage each VM) can spread instances across zones *and* fault domains. They are the modern replacement for availability sets in new designs.
- **Traffic between zones is free.** Since May 2024, Microsoft does not charge for data moved between availability zones, over private or public IPs. Before that, "zone redundancy doubles the network bill" was a real problem. It is not now. Traffic between regions and out to the internet is still charged, and [Chapter 8](#az-cost) shows how much that matters.

#### Worked example: moving WareFlow's VMs into zones

WareFlow runs three VMs with 8 vCPUs each in an availability set in UK South. It needs 12 vCPUs at peak (illustrative figures). Manoj's plan:

1. **Create again, do not move.** Rebuild each VM from disk snapshots (saved disk copies) in zones 1, 2 and 3. Put them behind a Standard Load Balancer with a zone-redundant frontend.
2. **Size for the loss of one zone.** The two zones left must carry the peak. So each zone needs 6 vCPUs: 18 in total, down from 24.
3. **Prove it.** Run a Chaos Studio (failure testing tool) experiment in staging that takes a zone down. The two VMs left must serve the full peak.

WareFlow now survives the loss of a building, with a smaller bill.

> **Why more zones first, and not a second region?** WareFlow should live on when one building fails. Zones do that without losing data, because the copies are close together. A second region costs a second system, and somebody must practise the switch. **I'd change when** the contract says that the service must survive the loss of the whole region. Zones can't help there. [Duel in detail](#why-recovery/h-more-zones-or-a-second-region)

> **Boundary check:** zones protect you from losing a building. They do not protect you from losing a region, or from a release that reaches all three zones at once. Space in the other zones is not reserved for you. In a real zone loss, everyone adds capacity in the same two.

**Edge cases and exceptions:**

- **One part in one zone.** One NAT Gateway, one zonal public IP or one cache VM in zone 1 makes a spread app zonal again. Deploy one per zone, or use a zone-redundant version.
- **Adding instances after the loss.** You compete with every other customer doing the same. For Tier 1, create N+1 in advance across zones (one more than you need), or think about capacity reservations.

> **Watch out!** A zone-redundant front end with a database in one zone is a zonal system. Look at the *weakest* tier on the path. AetherCorp's first try at zones made App Service zone-redundant but left a self-managed Redis on a VM in zone 1. The whole system was still zonal.

> **Mini-challenge:** Amit suggests two VMs, in zones 1 and 2, each sized for 60% of peak "to save money". Zone 2 fails at Monday's peak. What happens, and what are the honest choices?
>
> <details><summary>Answer</summary>
>
> Zone 1 gets 100% of the peak on a VM sized for 60%. It is overloaded and probably fails its health probe too. So one zone failure becomes a full outage. The honest choices:
>
> - **two zones at 100% each** (200% of peak);
> - **three zones at 50% each** (150%).
>
> Three zones are cheaper *and* still have full capacity after losing a zone.
>
> </details>

### Region pairs and non-paired regions

**In plain English:** most regions have a partner region in the same geography (country or area). The partner gets the geo-redundant storage copies and never has Microsoft's maintenance at the same time. It is a standard partnership, not a spare reserved for you.

**The everyday analogy:** two hospitals in neighbouring towns agree to take each other's patients. They never repair wards on the same weekend. If the county floods, one of the two is brought back first. But the other hospital may be smaller, with fewer wards (fewer SKUs, maybe no zones). It may keep no beds free for you.

Most Azure regions are **paired** with another region in the same geography. UK South pairs with UK West, and North Europe pairs with West Europe. A pair gives you three things:

1. **The standard GRS target.** Geo-redundant storage (GRS) copies to the paired region. You cannot choose another one.
2. **Updates one at a time.** Microsoft sends planned updates to only one region of a pair at a time.
3. **Priority in recovery.** In a wide outage, Microsoft restores one region of each pair first.

Pairs also keep data inside one geography. This matters for AetherCorp's UK customers and the data residency (data must stay in a country) parts of their contracts.

"So UK West is our spare UK South," says Manoj.

"It's a partner, not a twin," you say. "It may have less capacity, fewer SKUs and sometimes **no availability zones**."

"And if I need 40 servers there on a bad day?"

"Then you stand in the same line as everybody else. Check zone support and ask for quota before that day."

Many newer regions are **non-paired**. They have zones and depend on zone redundancy inside the region. For them, *you* design DR across regions:

- choose your own second region;
- copy data at app or service level (object replication for blobs, database geo-replication or Cosmos DB multi-region);
- accept that GRS may not be available.

Check the current region list before you assume either way.

```mermaid
flowchart LR
    subgraph uk["UK geography"]
        uks["UK South<br/>primary, zones"]
        ukw["UK West<br/>paired secondary"]
    end
    subgraph eu["EU geography"]
        weu["West Europe<br/>primary for EU tenants"]
        neu["North Europe<br/>paired secondary"]
    end
    uks -->|"GRS and GZRS target<br/>fixed by the pair"| ukw
    weu -->|"GRS target"| neu
    np["Non-paired region<br/>zones only"] -.->|"you choose the secondary<br/>app or service replication"| weu
```

For AetherCorp, data residency decides the layout. **UK tenants live in UK South with DR to UK West. EU tenants live in West Europe with DR to North Europe.** That is two geodes (copies of the whole system for one area), not one global active-active system. The Design Patterns track explains this in detail.

#### Worked example: could UK tenants fail over to West Europe?

Seema asks if UK tenants could use West Europe for DR, because it is bigger. Follow one delivery note:

| Design | Primary copies | Geo copy | Residency clause |
|---|---|---|---|
| Target: GZRS in UK South | Zones of UK South | UK West, fixed by the pair | Met: stays in the UK |
| Proposal: object replication to West Europe | Zones of UK South | West Europe | Broken: UK data leaves the UK |

GRS cannot target West Europe at all, and the other way of doing it breaks the contracts.

> **Boundary check:** a pair gives you a fixed GRS target, platform updates at different times and recovery priority. It does not give you reserved capacity, a running copy of your app or a faster RTO.

**Edge cases and exceptions:**

- **Pairing fixes storage, not everything.** Azure SQL geo-replication and Cosmos DB let you choose any second region. Keep them the same as the storage pair unless you have a reason. If not, one failover spreads data across three regions.
- **One-at-a-time updates cover only Microsoft's changes.** Your own pipeline can still send a bad release to both regions in the same minute. Release to one region at a time.

> 🔗 **Workload deep dive:** read [Pattern: Geode](#dp-geode-stamps/h-pattern-geode) and [Pattern: Multi-region active-active](#dp-geode-stamps/h-pattern-multi-region-active-active). They explain when to use a **geode** (any region serves anyone) or **deployment stamps** (each tenant has one home). They also explain the real cost of handling conflicts in active-active.

### RPO and RTO: two numbers that design everything

**In plain English:** after a disaster the business asks two questions. How much work did we lose? How long until we are working again? RPO answers the first and RTO the second. Together they decide most of the DR cost.

**The everyday analogy:** your laptop dies while you write a report. RPO is the pages lost since your last save. RTO is how long until you are typing on a borrowed laptop. Autosave makes the first smaller, a spare laptop makes the second smaller, and both cost money. In a system, though, the lost pages may be bookings that customers were told had worked. So someone must find and fix them.

- **RPO (recovery point objective)** is how much data, measured in time, you can afford to lose. "RPO 15 minutes" means that after recovery you may be missing up to the last 15 minutes of writes.
- **RTO (recovery time objective)** is how long you can be down. It runs from the failure (or from when a disaster is declared; agree which in writing) until the service is back.

Two related numbers keep these honest:

- **MTD (maximum tolerable downtime)** is the point where the business cannot cope any more. RTO must be well inside it. For example, a depot can work from yesterday's printed lists until noon. After that, the trucks stand still.
- **Time to detect and decide.** In Month 6, the team spent about 70 minutes deciding *whether* to fail over. A four-hour RTO with a three-hour decision leaves only one hour for the technical work.

> 🔗 **Workload deep dive:** [RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) in the System Design track covers the data side. This includes why synchronous replication gives RPO zero but adds delay. The Services track covers the same idea for microservices in [Multi-region patterns, RTO and RPO](#services-scale/h-multi-region-patterns-rto-and-rpo).

#### Worked example: an RTO is a budget

Here is Tier 1's one-hour RTO as a time budget, next to the time Month 6 took. The budget is illustrative.

| Phase | Month 6 | Tier 1 budget |
|---|---|---|
| Detect | About 10 minutes | 5 minutes: alert on booking errors |
| Decide | About 70 minutes of debate | 20 minutes: clear rules for declaring a disaster |
| Data failover | Blocked: no listener | 5 minutes: failover group switch |
| Foundation, compute, traffic | About eleven hours, estimated | 25 minutes: pre-deployed hub, scale out, Front Door priority |
| **Total** | **Never failed over** | **55 minutes** |

Waiting 20 minutes before declaring uses a third of the budget, on purpose. It stops a 10-minute problem from starting a failover that costs more than the problem.

You do not set RPO and RTO once for "the company". Set them **for each tier**, because the cost rises very fast as they get smaller:

| Tier | AetherCorp examples | RPO | RTO | DR strategy |
|---|---|---|---|---|
| **Tier 0: foundation** | Entra ID (Microsoft-run), DNS, the hub network, Key Vault, the IaC pipeline | n/a or near zero | Must be up *before* anything else | Pre-deployed in both regions, always on |
| **Tier 1: revenue-critical** | ShipTrack booking and tracking, the customer API | 5 minutes or less | 1 hour | Warm standby (UK), with a path to active-active |
| **Tier 2: important** | Customer reporting, the partner EDI gateway | 1 hour | 8 hours | Pilot light |
| **Tier 3: deferrable** | Internal analytics, the wiki, dev and test | 24 hours | 72 hours | Backup and restore |

All targets above are illustrative AetherCorp choices, not Azure figures.

> **Boundary check:** RPO and RTO are targets, not measured results. Replication helps only against failures that it does not copy. Say a bad release damages data and nobody notices for two days. Your RPO for that event is the last *good* backup.

**Edge cases and exceptions:**

- **Different RPOs in one user action.** If SQL loses 5 seconds and blob storage loses 15 minutes, bookings will point at documents that do not exist. Design for the weakest store, or have a job ready to match them up.
- **Damage found late.** The clock runs from the last good point. Keep backups longer than your slowest detection time.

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

> **Mini-challenge:** The Tier 2 EDI gateway has RPO 1 hour and RTO 8 hours. In a review, you learn that every partner can send the last 24 hours of files again if asked. Does that change the design?
>
> <details><summary>Answer</summary>
>
> Yes. Lost files can be fetched again. So the business RPO is much more relaxed than the system RPO. The real question is now: can you **rebuild the gateway inside 8 hours** and then ask for the files again? If a drill proves that a scripted rebuild fits in that time, you can move from pilot light to backup and restore. Then you stop paying for replicas. Put the resend steps, and who starts them, in the runbook.
>
> </details>

### The DR ladder: four strategies and what they cost

**In plain English:** there are four standard ways to prepare a second region, from "keep backups and rebuild" to "run everything twice". Each step up recovers faster and costs more every month. Choose the lowest step that meets the tier's targets.

**The everyday analogy:** think of DR as insurance. The premium is what you pay every month for capacity that you hope never to use. The excess is the downtime and data loss you accept when you claim. But an insurer pays even if you never practised claiming. A DR plan pays nothing until you have practised.

| Strategy | What's running in the secondary | Typical RPO | Typical RTO | Relative running cost (illustrative) |
|---|---|---|---|---|
| **Backup and restore** | Nothing. Backups are copied to another region (GRS vault, cross-region restore) | Hours, depending on how often you back up | Hours to days: rebuild the infrastructure, then restore data | Lowest: backup storage only, maybe a few percent extra |
| **Pilot light** | Data copied all the time; compute *written in IaC* but not running, or at zero | Minutes, depending on replication | An hour or more: deploy compute, scale up, move traffic | Low: copy databases and storage, no compute |
| **Warm standby** | A smaller but working copy of the whole stack, receiving test traffic | Seconds to minutes | Minutes to an hour: scale out, fail over data, move traffic | Medium: maybe a third to a half of primary, depending on how far you scale down |
| **Active-active** | Full capacity in both regions, both serving users | Near zero for each region's own writes; depends on the data design | Near zero for routing; the data layer decides the rest | Highest: double the infrastructure, plus the work to keep data consistent |

The cost column gives **illustrative ranges compared with each other**, not prices. Your numbers depend on how much of the system is data and how much is compute. They also depend on how far you can scale down the standby.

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

Look at the point at the bottom right. A warm standby that was **never tested** costs as much as a real one and recovers about as slowly as a pilot light. That was AetherCorp in Month 6.

#### Worked example: pricing the rungs for the EDI gateway

Say the gateway's primary costs 100 units a month (an illustrative unit, not a price). The targets are RPO 1 hour and RTO 8 hours.

| Rung | Extra per month | Realistic RTO | Meets 8 hours? |
|---|---|---|---|
| Backup and restore | About 5 units | 12 to 24 hours | No |
| Pilot light | About 25 units | 2 to 3 hours with an ASR recovery plan | Yes, with margin |
| Warm standby | About 45 units | About 30 minutes | Yes, but you pay for speed you do not need |

Pilot light is the cheapest step that meets the target with time to spare.

> **Boundary check:** the ladder describes how ready your **compute** is. How you protect data is a separate decision. Every typical RTO assumes automation that you have tested. Even active-active does nothing against damaged or deleted data.

**Edge cases and exceptions:**

- **Pilot light needs capacity on the day.** If you deploy compute after a disaster, you wait in line with everyone else. Get quota approved in advance and deploy the template at every release.
- **A warm standby that is too cold.** One instance with empty caches fails under the first rush of traffic. Scale out *before* you move traffic.

> 🔗 **Workload deep dive:** [The DR ladder: five strategies from cheap to bulletproof](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) separates warm standby from "hot standby", and adds the data decisions for each step.

> **Mini-challenge:** Sandeep asks to make ShipTrack active-active "to be safe". Every booking takes a collection slot from a count of capacity per depot (warehouse) in Azure SQL. Which step do you recommend?
>
> <details><summary>Answer</summary>
>
> Warm standby with a tested one-hour RTO. The slot count must have one source of truth. If two regions write to it, you must handle conflicts or you book a truck twice. With only one writer, "active-active" is really warm standby for writes, at nearly double the cost. Sandeep wants a recovery that he can trust. Trust comes from drills, not from the top step.
>
> </details>

### Azure Backup vs Azure Site Recovery

**In plain English:** Site Recovery keeps a copy of your servers, ready to start, in another region, only minutes behind. Backup keeps dated snapshots (saved copies) from days or years back. One is for "the region is gone". The other is for "we broke something, or someone broke it for us".

**The everyday analogy:** Site Recovery is a live mirror that copies everything within minutes, even coffee spilled on your document. Backup is last night's photocopy in a safe: older, but clean. And this mirror has a short memory: ASR keeps recovery points for a few hours.

The two services sit next to each other in the portal, and both can live in a Recovery Services vault.

"We already copy every server to UK West," says Manoj. "Why do we pay for backups too?"

"Somebody deletes a folder at nine," says Kiran. "What does UK West have at five past nine?"

"The same server, without the folder," Manoj says slowly. "Fine. We pay for both."

| | **Azure Backup** | **Azure Site Recovery (ASR)** |
|---|---|---|
| Question it answers | "Give me the data as it was at 02:00 last Tuesday" | "Run this workload in another region, now" |
| Mechanism | Scheduled snapshots and copies at points in time, kept for a set period | Continuous copying of VM disks to the target region, with recovery points (crash-consistent and app-consistent) |
| Typical RPO | The backup frequency: daily, or hourly with the Enhanced VM policy | Minutes, set by the replication cadence. Check current figures. |
| Typical RTO | Hours: restore disks or VMs, then set them up again | Minutes to an hour, run in order by **recovery plans** |
| History | Days to years of retention | A short window of recovery points |
| Protects against | Deletion, corruption, ransomware (with immutability and soft delete) | Region or site loss |
| Does NOT protect against | A region outage, unless you use cross-region restore from a GRS vault, which is slow | Damaged data: ransomware is copied to the target exactly |
| Testing | Test restores to a sandbox (test area) | **Test failover** into a separate VNet, with no effect on replication |

For Tier 1 VMs the answer is almost always **both**: ASR for the loss of a region, and Backup for everything else. For PaaS (managed services), the service's own features often replace both:

- Azure SQL has automated backups plus failover groups.
- Cosmos DB has multi-region replication plus continuous backup.
- Storage has GZRS plus soft delete and versioning.

**Vault types (check the current support list).**

- A **Recovery Services vault** holds Azure VM backups, SQL Server and SAP HANA in VMs, Azure Files and ASR replication.
- A **Backup vault** holds newer types, such as Azure Disks, Blobs and some managed databases.

Both support:

- **soft delete**: you can recover deleted backups for a while;
- **immutable vaults**: nobody can delete recovery points or shorten their life early. Once *locked*, you cannot undo this;
- **multi-user authorisation**: harmful actions need approval through a Resource Guard that a different team owns.

A Recovery Services vault with **geo-redundant** storage can turn on **cross-region restore**. Then you can restore into the paired region even when the primary region is down.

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

At 02:10, ransomware (software that locks your data for money) encrypts `vm-app01`. Kiran's team confirms it at 07:30.

| Tool | What it holds at 07:30 | Usable? |
|---|---|---|
| ASR to UK West | Encrypted disks, replicated within minutes | Only if a pre-02:10 point is still inside the short window |
| Azure Backup, immutable, with MUA | The last recovery point before 02:10 | Yes: restore to a sandbox, scan it, then swap it in |
| Azure SQL point-in-time restore | The data as at 02:09 | Yes |

Notice the gap. The Enhanced policy below backs up every four hours, in a 16-hour window from 06:00. So an attack at 2 a.m. goes back to the previous evening.

That is fine for a server that keeps little data of its own, because its data RPO comes from SQL. But you should know this before the auditor asks.

> **Boundary check:** Backup does not give region DR unless the vault is GRS with cross-region restore, and even then restores are slow. ASR covers VMs and physical servers, not PaaS. Neither one saves PaaS configuration. That comes from your IaC.

**Edge cases and exceptions:**

- **A restore can create a new resource.** A new resource ID may mean you must attach role assignments, backup protection and monitoring again. Script those steps (check the current restore options).
- **One admin who can delete both.** If one stolen account can stop replication *and* delete backups, you really have one protection, not two. Multi-user authorisation, with a Resource Guard owned by Sanjay's team, splits that power.

> **Watch out!** By convention, the ASR vault is in the **target** region (UK West), not the source region. If it is in the source region, the tool that runs your recovery may be down together with the region you are recovering from.

### Storage redundancy and what failover actually does

**In plain English:** Azure Storage always keeps several copies. The redundancy option decides where they are (one building, three, or also a second region). It also decides what you might lose when the first place fails.

**The everyday analogy:** copies of the papers that prove you own your house.

- LRS is three photocopies in one drawer.
- ZRS is one copy in each of three houses on your street.
- GRS adds a copy posted to a cousin in another city.
- GZRS is the street plus the cousin.
- "RA-" means the cousin can read them to you while your house is closed.

The posting never stops, but you cannot look inside the post van. The Last Sync Time tells you what has certainly arrived.

"I read 16 nines here," says Amit. "So we can never be down!"

"That's durability," you say. "The document still exists somewhere. It doesn't say that your customer can open it this morning."

So read the last two columns first: what survives, and what you can still read. The facts come from Microsoft's storage redundancy documentation, as checked for this track. Check them again before an exam or a design review, because the page changes.

| Option | Copies and placement | Designed durability (per year) | Survives | Readable secondary? |
|---|---|---|---|---|
| **LRS** | 3 copies in one datacentre | 11 nines | Disk or rack failure | No |
| **ZRS** | Copies across 3 or more zones in the primary region | 12 nines | A zone loss, *with no data loss and no failover needed* | No |
| **GRS** | LRS in primary, plus an asynchronous copy to LRS in the paired region | 16 nines | A region loss (after failover) | No |
| **RA-GRS** | As GRS | 16 nines | As GRS | **Yes**, via the `-secondary` endpoint |
| **GZRS** | ZRS in primary, plus an asynchronous copy to LRS in the secondary | 16 nines | A zone loss *and* a region loss | No |
| **RA-GZRS** | As GZRS | 16 nines | As GZRS | **Yes** |

Five boundaries from the same page matter in real designs:

- **The read SLA** for RA-GRS and RA-GZRS is 99.99%.
- **Azure Files does not support RA-GRS or RA-GZRS.** If a design needs readable copies of file shares in a second region, it needs another method.
- **The archive tier does not support ZRS, GZRS or RA-GZRS.**
- **Geo replication is asynchronous** (copied later). The secondary is behind the primary. The account's **Last Sync Time** is the time before which all writes are surely in the secondary.
- **Geo priority replication**, where it is turned on and supported, aims for a block blob RPO of **15 minutes or less**. Without it, you design around the Last Sync Time that you see.

**What failover does.** For GRS and GZRS accounts, you can start a **customer-managed failover**. Azure changes the DNS records of the account's endpoints to point at the secondary. The secondary becomes the new primary. In practice this means:

- **Unplanned failover loses data.** Anything written after the Last Sync Time is gone, or you can get it back only by your own means.
- **After failover, the account is no longer geo-redundant.** It has only local copies in the new primary until you turn geo-redundancy on again. That copies everything again, which takes time and, depending on the price item, costs money.
- **Failback (going back) is a second failover**, with the same risk of losing data.
- **Planned failover** swaps primary and secondary without data loss, for drills and planned moves. Check the current docs for where it is available, its limits and the exact command.
- **Microsoft-managed failover** exists for extreme regional disasters, and Microsoft decides when. Never *plan* around it.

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

Replay Month 6 with the target design. The document account is RA-GZRS. At 06:45 Kiran reads the Last Sync Time: **06:31**. At that hour ShipTrack uploads about 40 documents a minute (illustrative).

- **Fail over now:** up to about 14 minutes of writes, about 560 delivery notes, may be lost. The account is then LRS in UK West until geo-redundancy is turned on again.
- **Read from the secondary:** downloads keep working. New uploads wait in the app.
- **The runbook's rule:** read from the secondary first. Fail over only if the outage lasts longer than Tier 1 can accept.

> **Boundary check:** redundancy protects against losing hardware or a site. It does not protect against deleting or overwriting, because those are copied like any other write. Soft delete, versioning and backup cover those. ZRS stays inside the region.

**Edge cases and exceptions:**

- **Old reads from the secondary.** A document uploaded a few seconds ago may return 404 (not found) on the `-secondary` endpoint. Then try the primary instead of showing an error.
- **Changing redundancy is a conversion**, not a simple switch, and not every change works in place. Check the current options before you promise a date.

> **Try this yourself:**
>
> 1. On a test GZRS account that you can throw away, upload a few hundred blobs in a fast loop.
> 2. While you write, read `geoReplicationStats.lastSyncTime` (the CLI is in the IaC section).
> 3. Run a customer-managed failover on that test account.
> 4. List the blobs and count what is missing.
>
> Ten minutes of this teaches RPO better than any slide.

### Databases and messaging: DR is a data problem first

**In plain English:** you can rebuild servers from a template in minutes. You cannot rebuild last Tuesday's bookings. Every DR plan starts with three things: where the data is, how far behind its copy is, and how the app finds the copy.

**The everyday analogy:** moving house in a hurry. You can buy another sofa, but not another set of family photos. So plan for the photos first. In DR the photos must also match each other. A booking without its document is worse than no booking.

Compute is easy to replace, because IaC can create it again. **Data is the hard part of every DR plan.** Read the last column first: it is the part that Azure does not do for you.

| Data service | In-region HA | Cross-region DR | What you must design |
|---|---|---|---|
| **Azure SQL Database** | Zone-redundant configuration | **Failover groups** (fixed read-write and read-only listener addresses, so the app never changes its connection string) or active geo-replication (readable copies, per database). Geo-restore from geo-redundant backups is a slow last choice | Listener endpoints in connection strings, a failover policy (customer-managed is the safer default; check current guidance), a grace period and the size of the secondary |
| **Azure Cosmos DB** | Zone redundancy per region | Multi-region replication; service-managed failover; optional multi-region writes | The consistency level, the conflict resolution policy, and region priority |
| **Azure Database for PostgreSQL (flexible server)** | Zone-redundant HA | Cross-region read replicas promoted on failover, or geo-redundant backup restore | Promotion runbook, DNS or connection switch. Check current feature support. |
| **Service Bus** | Zone redundancy in Premium | Geo-disaster recovery (metadata only) or geo-replication (data). Check current GA status. | Whether in-flight messages must survive |
| **Storage** | ZRS | GZRS or RA-GZRS, object replication | Last Sync Time and secondary reads |

> 🔗 **Workload deep dive:** the code is in the System Design track: [Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups) and [Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution). For messaging, see [Geo-recovery: what to deploy and how to fail over](#messaging-service-bus/h-11-geo-recovery-what-to-deploy-and-how-to-fail-over) and [Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied). [Synchronous vs asynchronous replication](#sd-replication-sharding/h-synchronous-vs-asynchronous-replication) explains why asynchronous replication always means an RPO above zero.

Here is a SQL failover group drill from Rahul's runbook. It is a planned failover (no data loss). This is the one you practise every three months:

```mermaid
sequenceDiagram
    participant Ops as Kiran, incident commander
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

#### Worked example: Rahul's one-line change

Before Month 6, eleven apps connected to `sql-shiptrack-prd-uks.database.windows.net`. Now they use the listener, `fog-shiptrack.database.windows.net`, whose DNS record follows the primary. In the first drill (illustrative figures), writes stopped for about 2 minutes and nothing was deployed again. "Edit eleven apps" went from hours of work to none.

Messaging needs the same care.

- Service Bus geo-disaster recovery copies **metadata** (queue and topic settings), not messages. So messages in UK South wait until the region returns.
- ShipTrack's outbox (the list of events still to send) is in SQL. So unsent events are copied with the database and can be sent from UK West.
- Consumers must be idempotent (safe to run twice), because some events will arrive twice.

> **Boundary check:** a failover group has one writer, and replication is asynchronous. So a forced failover can lose recent writes. The listener hides the server name. It does not hide the pause in writes or a secondary that is too small.

**Edge cases and exceptions:**

- **A secondary that is too small** saves money until it becomes the primary and runs at 100% CPU. For Tier 1, make the sizes the same.
- **Stores that fail over separately.** SQL, Cosmos DB and storage each switch with their own command and at their own time. For example, the booking is already in UK West, and its delivery note is still in UK South. Put their order in the runbook and write down how much data each one may lose.

> **Mini-challenge:** In the drill, the failover group switch finishes in 40 seconds. But ShipTrack's writes keep failing for 6 minutes. What is the likely cause?
>
> <details><summary>Answer</summary>
>
> Saved open connections (pooled connections), and maybe cached DNS answers, still point at the old primary, which no longer accepts writes. The fix is in the app:
>
> - retry rules that treat failover errors as temporary, and connect again;
> - a sensible maximum life for connections;
> - a drill step that measures **time to first successful write**, not "failover complete".
>
> </details>

### Why a smaller geo-secondary slows your primary

A geo-secondary is a live copy of your database in another region. The primary sends it every change from its transaction log, which is the diary of all writes. The copy must then redo each change itself. That takes CPU, disk reads and log writes, almost like doing the work a second time.

It's tempting to make the copy smaller, because "it only waits". But suppose ShipTrack rebuilds all its indexes on Sunday night. The primary produces a flood of log, and a half-size copy can't redo it as fast. Two things can follow. Azure SQL may slow the primary's writes to protect the copy, so your main database gets slower because of the cheaper one. Or the copy falls behind, and that gap is data you lose if you're forced to fail over.

There's a second trap. After a failover, the small copy is your only primary. It now has to serve the full load, and scaling it up takes time.

**What to do.** Give the secondary the same service tier and compute size as the primary. If you want to save money, look for work to remove first, such as index rebuilds that nobody needs.

**How to see that it works.** Watch the replication lag during your heaviest job, not on a quiet afternoon. Check the primary's wait statistics for waits linked to log throttling. Alert when the lag passes your recovery point objective, which is the most data you agreed to lose. Then test a failover in a test environment under real load, and measure whether the new primary keeps up.

### The hidden regional dependencies

**In plain English:** an app that is ready for a second region needs more than data and servers. Everything they depend on (network, DNS, secrets, quota, images, pipelines) must already be waiting in the other region.

**The everyday analogy:** moving a hospital's patients in an emergency. The other hospital has beds and the patient records. But nobody has the pharmacy keys, and the staff badges do not open the doors. Each small thing you forgot is what stops you.

The real lesson of Month 6 was the list of things that were *not* the database. Before you call any design "multi-region", go through this list. Each item belongs to one region and needs a planned answer.

- **Private endpoints and DNS records.** A private endpoint belongs to one region. The second region needs its own private endpoints. Your Private DNS zone needs a plan for which A record is used. You might link a separate zone to each region, or change records at failover. [Chapter 4](#az-private-endpoints-dns) explains how split-horizon DNS works (different answers inside and outside).
- **The hub network.** The DR region needs its own hub *already deployed*: firewall, DNS Private Resolver and a connection back to Leeds. Building a hub during an outage is not a plan. See [Chapter 3](#az-hub-spoke).
- **Key Vault.** Keep one vault in each region, filled by your pipeline. Do not depend on platform replication that you do not control.
- **Quota and capacity.** Ask for quota in the second region in advance. For the most critical capacity, think about capacity reservations. Check the current terms.
- **Container images.** Use a Premium Azure Container Registry with geo-replication, or one registry in each region. For example, with one registry in UK South, UK West has servers and nothing to start on them.
- **Observability** (logs and monitoring). A Log Analytics workspace in the failed region cannot tell you what is happening in the healthy one.
- **Automation.** Runbooks, Automation accounts and pipeline agents that run in the failed region.
- **Identity for automation.** Managed identities belong to a region. A user-assigned identity needs a twin in the DR region, with the same role assignments.
- **Global routing.** Front Door origin groups with priorities and health probes. [Chapter 5](#az-load-balancing) covers origin priority and how failover behaves.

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

You, Ritu and Manoj go through the list with the UK West subscription open. Each gap gets an owner and a fix that the pipeline deploys at every release:

| Dependency | Month 6 | Fix | Owner |
|---|---|---|---|
| Hub, firewall, DNS Private Resolver | None in UK West | A second hub, connected to Leeds | Ritu |
| Key Vault | One vault | A vault per region, filled by the pipeline | Sanjay |
| Quota | A fraction of the need | Pre-approved vCPU quota | Manoj |
| Pipeline agents | UK South only | Agent pools in both regions | Manoj |

> **Boundary check:** the list is true only for today. Every new feature can add a regional dependency. Go through the list again at design reviews, and let drills find the rest. Global dependencies (Entra ID, Front Door, your Git host) stay shared, however much you copy.

**Edge cases and exceptions:**

- **Partner allow-lists.** EDI partners often allow only AetherCorp's known outbound IPs. The UK West firewall has different IPs, so register them with partners in advance.
- **One resource, two private endpoints.** Both want the same A record in the same Private DNS zone, and the last write wins. Decide which region owns it, and change it in the runbook.

> **Mini-challenge:** Step 3 of the runbook says "run the `dr-deploy` pipeline". Its self-hosted agents (your own build machines) run on a scale set in UK South. What is the problem?
>
> <details><summary>Answer</summary>
>
> In a UK South outage, the agents that run the recovery are down with the region you are recovering from. It is the ASR-vault mistake again. Add an agent pool in UK West (or Microsoft-hosted agents, if the network rules allow). Then drill `dr-deploy` with the UK South agents switched off.
>
> </details>

### Grey failure: decide when to leave a sick region

A grey failure means a service is slow or partly broken, but not down. Picture tracking pages that answer after nine seconds, or one booking in five that fails. Health probes often see only up or down, so they stay green. Clients retry, the retries add load, and the sickness grows.

The trap is a runbook with one trigger: "the region is lost". Then the incident call argues about whether this counts. Meanwhile you lose a cheap option. While the primary still answers, a planned failover can often copy the last changes first, so no data is lost. If you wait until it's dead, you may be forced to fail over and lose the newest writes.

**Write triggers in advance.** Base them on what users feel, with a number and a time. The figures below are for illustration.

| Signal | Action | Who decides |
|---|---|---|
| Booking errors above 5% for 10 minutes | Stop retry storms, turn off optional features | On-call engineer |
| Errors still above 5% after 20 minutes | Move web traffic to the other region | Incident lead |
| Database writes still slow after 30 minutes | Planned failover of the data | Incident lead with the business owner |

**Partial failover is risky.** If you move only one layer, check that every route, queue and background job follows it, or knows where it must stay.

**How to see that it works.** Add synthetic tests, which are fake users that book and track a parcel, and measure their time and success. Practise a slow region in a drill, not only a dead one. After the drill, record how long the decision took. If people debated for longer than the trigger allows, rewrite the trigger.

### DR drills and runbooks

**In plain English:** a DR plan is a guess until you have run it. Drills turn the guess into a measured number. They find the missing part on a quiet Thursday.

**The everyday analogy:** a fire drill. Nobody learns the exits from a sign on the wall, and the first drill always finds a fire door stuck open. After a fire drill, people simply walk back in. In DR, the way back (failback) is often the riskier half.

A DR plan becomes real in three steps: **write it as code, practise it on fixed dates, and measure the result.**

**Runbook structure (AetherCorp's template):**

1. **Declare.** Write clear rules for declaring a regional disaster. For example: "Tier 1 error rate above 25% for 20 minutes, with an Azure Service Health incident for a dependency in the region, and no time estimate for a fix." Name who may declare: the incident commander. The CIO is informed, not asked. This ends the 70-minute debate.
2. **Communicate.** Use status page and customer messages written in advance.
3. **Foundation first.** Check that the DR hub, DNS, Key Vault and pipeline are healthy in the second region.
4. **Data.** Fail over the SQL failover group (force it only if a planned failover is impossible, and write down how much data may be lost). Fail over the Cosmos DB region. Decide about the storage account failover, using the Last Sync Time.
5. **Compute.** Scale out the warm standby, or run the ASR recovery plan for Tier 2 VMs.
6. **Traffic.** Change the Front Door origin priority or turn off the primary origin. Confirm with health probes.
7. **Validate.** Run test transactions and check that every Tier 1 user journey works.
8. **Record.** Write down the measured RTO and RPO, what went differently from the plan, and the tickets to improve it.
9. **Failback.** Do it later, as a planned and practised event: protect again in the other direction, sync again, then do a planned failover back.

> 🔗 **Workload deep dive:** for more detail on split brain (two primaries at once) and fencing (blocking the old one), see two pages. They are [Failover and failback: runbooks, split brain, and who presses the button](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) and [A region-evacuation runbook (outline)](#sd-multi-region/h-a-region-evacuation-runbook-outline).

**Drill types, cheapest first:**

| Drill | What it proves | Blast radius | AetherCorp cadence |
|---|---|---|---|
| Tabletop | People know the steps and who decides | None | Every quarter, plus every new on-call engineer |
| Backup test restore | Backups restore, and the restore time is known | A sandbox subscription | Monthly, automated |
| ASR **test failover** | Tier 2 VMs boot and run in UK West, in an isolated VNet | None to production; replication continues | Quarterly |
| SQL failover group **planned failover** | Listener switching, app reconnect and real RTO | Brief write pause | Quarterly, in a maintenance window |
| Fault injection with Azure Chaos Studio | Zone loss and dependency loss behave as designed | Controlled | Monthly in staging; per quarter in production for zone faults |
| Full region game day | Everything, including the people | Real | Twice a year |

> 🔗 **Workload deep dive:** these pages cover the experiment design. See [DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days) and [Chaos engineering with Azure Chaos Studio](#services-scale/h-8-chaos-engineering-with-azure-chaos-studio). See also [Proving it: metrics, Azure Load Testing and Chaos Studio](#dp-resilience/h-proving-it-metrics-azure-load-testing-and-chaos-studio).

#### Worked example: the first planned failover drill

Kiran is incident commander, and this time her lunch is packed before the call starts. The `dr-drill` pipeline records the time of each step (illustrative figures):

| Step | Minutes |
|---|---|
| Declare | 18 |
| Foundation check | 4 |
| Failover group to first successful write | 4 |
| Scale-out | 12 |
| Front Door switch | 3 |
| Test checks | 9 |

**Total: 50 minutes, against a target of 60 minutes.**

It "passes" and still creates three tickets:

- scale-out was slow because it ran one app at a time;
- one check needed a manual sign-in;
- a dashboard read only from UK South.

Each one saves a minute in a real event.

> **Boundary check:** a drill proves only the path you practised, at that size, on that day. It does not copy peak load, empty caches or a whole region of customers failing over at once. One passed drill is some evidence, not proof.

**Edge cases and exceptions:**

- **Passing because the primary is healthy.** If UK West quietly calls something in UK South, a drill with the primary running will not notice. Where you can, cut off the primary (a deny rule or a Chaos Studio fault).
- **The author always runs it.** A runbook that only its author can run depends on one person. It is not really a runbook. Let the newest on-call engineer lead the tabletop (a talk-through exercise).

Follow the arrows back to "Protected". A test needs one step to get there, and a real failover needs four:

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

After Month 6, the drills go into the calendar. The big one, the game day, comes only after the small ones:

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

### Choosing a region: filter first, then rank

A region is a place where Azure runs its datacentres. Changing it later is a migration, so choose with care. Don't start with the region that's closest or cheapest. Start with what you're not allowed to do, or can't do.

It's like choosing a school for a child. First you cross out the schools that can't take them, and only then you compare the journeys.

Work in this order:

1. **Law and contracts.** Where may the data be stored, processed and backed up? Ask the legal team, and get it in writing.
2. **What you need to run.** Check each service, size and feature in that region, including availability zones and any AI models.
3. **Room to grow.** Check your quota, and ask early if the sizes you want are short.
4. **Rank what's left.** Compare delay to users, distance to your recovery region, price and carbon impact.

This table shows the idea for an invented new AetherCorp product, with results for illustration.

| Candidate | Passes the filters? | Delay to users | Result |
|---|---|---|---|
| Region A | Yes | Low | Chosen |
| Region B | No, one needed service is missing | Very low | Removed |
| Region C | Yes | Medium | Second region |

Write the choice down in a short decision record (an ADR): the filters, the ranking and what would make you look again.

The common mistake is to rank first. A team falls in love with a near region, builds there, and then finds a missing service.

### Plan for one zone that is full or gone

An availability zone is a separate group of datacentres inside a region. Spreading servers over three zones protects you only if the other two can carry on alone.

Two things can happen. A zone can be **gone** for a while, through a fault or maintenance. Or it can be **full**: it has no more of the VM size you ask for.

A shop with three tills can lose one, if two can serve the queue. It can't, if only the third till knows today's prices.

**A full zone.** A scale set (a group of identical VMs) can use strict zone balancing. Then it blocks any scaling that would leave the zones uneven, so one empty zone can stop your scale-out. The default, best effort, allows a temporary imbalance and carries on in the other zones. Choose strict only when even numbers matter more than growth. Allowing several VM sizes also helps.

**A missing zone.** Look for data that lives only in a server's memory. If each server holds its own cache, losing a zone throws away a third of it together. The survivors then ask the database for everything at once. Keep shared data in a zone-redundant store, such as a cache service. Or warm a new server before it takes traffic, with a readiness check that waits.

For illustration, you need nine servers at peak. With three zones, run enough that six can carry the load, or test that scaling adds them fast enough.

Then prove it. Take one zone away in a test, during real load. Watch errors, delay and database load. Alert on allocation failures too.

The mistake is to count instances and forget what each one remembers.

### Distance adds up when one page makes many calls

Every call between two servers takes a round trip: there and back. One trip is small. Many trips, one after another, are not.

Imagine asking a colleague 40 short questions. At the next desk it takes minutes, but by post to another country it takes months.

The sum is simple: calls in a row, multiplied by the time of one round trip. These numbers are for illustration.

| Where the database is | One round trip | 40 calls in a row |
|---|---|---|
| Same zone | 0.5 ms | 20 ms |
| Another zone | 2 ms | 80 ms |
| Another continent | 150 ms | 6 seconds |

So moving only the web servers closer to users can make pages slower. The user's one long trip becomes many long trips to the data. The same happens after a failover if one part stays behind in the other region. Everything still works, only slowly, and so nobody gets an alert.

What to do:

1. Count the calls for one page, with a distributed trace (a timeline of each step).
2. Keep code close to the data it talks to most. Move both, or neither.
3. If users are far away, cache content near them, or add a read copy. Writes may still travel.
4. Make fewer calls: fetch in one query, or run independent calls in parallel.
5. Alert on the delay of each dependency, not only on errors. After a failback, check that every part is home.

No money removes the time that a signal needs to cross the world. You can only cross it less often.


## Boundaries and the Well-Architected lens

More resilience is always possible, and somebody always pays for it. So how much is enough?

> [!IMPORTANT]
> A backup is not disaster recovery, and disaster recovery is not a backup. You need to plan for both.

### When to use it

"Can I have one rule for all systems?" asks Seema. "Then I can plan the money."

"Zones for everybody in production," you say. "A second region only where a contract or the business can't wait for a rebuild. The wiki can wait."

- **Zone redundancy:** use it for any production workload in a region with zones, unless the service does not support it. The extra cost is often small (sometimes just more instances, and in some services nothing). Traffic between zones is free. *Reliability, Cost Optimisation.*
- **Multi-region DR:** use it in any of these cases:
  - the business impact analysis shows an MTD shorter than the time to rebuild from backups;
  - contracts or regulators require you to handle the loss of a region;
  - one region cannot meet the composite SLA target.

  *Reliability, Operational Excellence.*
- **Active-active:** use it when all of these are true. RTO is near zero. Users are spread across places, so both regions do useful work. The data model can handle writes in many places or split writes. *Reliability, Performance Efficiency.*
- **Backups that cannot be changed, protected by MUA:** use them for every production data store, with no exceptions. Ransomware and a harmful insider are not limited to one region. *Security, Reliability.*

### When NOT to use it

"Twice of everything, always on," says Sandeep. "What can be wrong with that?"

"Two regions sell the last collection slot at the same second," says Rahul. "Which customer do you call?"

- **Do not choose active-active only because it sounds safest.** Some data must have one source of truth, such as stock, credit limits or invoice numbers. There, active-active means conflict handling that you may not need. A warm standby with a tested 30-minute RTO is often the better answer for the business. *Cost Optimisation, Operational Excellence.*
- **Do not buy ASR for PaaS.** ASR copies VMs and physical servers. App Service, SQL Database and Cosmos DB have their own DR features. *Cost Optimisation.*
- **Do not put everything on GZRS.** Temporary data, build caches and data you can create again should use LRS or ZRS. Geo-replication has its own data-transfer charge on the storage price page. [Chapter 8](#az-cost) tells the story of the account that proved it. *Cost Optimisation.*
- **Do not use availability sets for new designs** where zones exist. Use zones, or VMSS Flexible spread across zones. *Reliability.*
- **Do not use the SLA as your design target.** Your SLO (your own reliability goal) should be stricter than any SLA you sign. For example, you sign 99.9% and you build for 99.95%. Design the system to the SLO. *Reliability.*

### Hard boundaries, quotas and limits

These are the walls that no budget moves. Check the current limits for every number, because they change.

- **The zone is fixed when you create** most compute and many network resources. Adding zones later means deploying again. *Operational Excellence.*
- **Logical zone numbers differ between subscriptions.** Read the mappings before you match zonal resources across subscriptions. *Reliability.*
- **The pair fixes the GRS target.** You cannot choose it. Non-paired regions may not offer GRS at all. *Reliability, Security (residency).*
- **Geo-replication is asynchronous.** RPO is above zero, and failover loses writes made after the Last Sync Time. After failover, the account is LRS until you turn geo-redundancy on again. *Reliability.*
- **Azure Files does not support RA-GRS or RA-GZRS**, and the archive tier does not support ZRS, GZRS or RA-GZRS. *Reliability.*
- **ASR has support lists** for OS versions, disk types and sizes, and some VM features. Check them before you promise ASR for a workload. *Operational Excellence.*
- **Locking an immutable vault cannot be undone.** For example, somebody types 10 years instead of 10 weeks and locks it. Nobody can make it shorter. Test with "unlocked" first, and agree the keeping period with the legal team before you lock. *Security.*
- **Capacity in the second region is not guaranteed** in a regional event, because everyone fails over at once. A warm standby created in advance, or capacity reservations, gives you certainty. *Reliability, Cost Optimisation.*
- **SQL failover groups:** there are limits on the number of groups, and on which databases and elastic pools can be grouped. Check the current docs. *Reliability.*

### Well-Architected summary

| Pillar | What this chapter changes at AetherCorp |
|---|---|
| Reliability | Composite SLA for each user journey, zone redundancy by default, RPO and RTO for each tier, a DR strategy for each tier, drills |
| Security | Immutable vaults, soft delete, MUA with a Resource Guard owned by Sanjay's security team, and DR regions in the same geography |
| Cost Optimisation | The cheapest DR step that meets each tier's targets, and no geo-redundancy for data you can create again |
| Operational Excellence | Runbooks in Git, measured RTO and RPO, a drill calendar, and IaC that deploys to either region by changing one parameter |
| Performance Efficiency | Read from the nearest copy where consistency allows, and keep the warm standby big enough to take the first rush |

## AZ-305 decision matrix

**How to read it:** first find the phrase that names the failure (a datacentre, a region, ransomware). Then find the phrase that names the limit (no data loss, lowest cost, no connection-string change). The first gives the group of answers. The second picks one.

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Survive a datacentre failure with no data loss, in one region" | **Zone-redundant** services (ZRS, zone-redundant SQL, zone-redundant App Service) | Availability sets stay inside one datacentre. GRS copies later, so failover loses data. |
| "Survive the loss of a rack and planned maintenance, old VMs, region without zones" | **Availability set** | Zones are not available. A single VM has no spare. |
| "Survive a region outage; RPO in minutes; VMs" | **Azure Site Recovery** to the paired or chosen region | Backup's RPO is the time between backups, and its restore takes hours. |
| "Recover from ransomware or accidental deletion" | **Azure Backup** with an immutable vault, soft delete and MUA | ASR and geo-replication copy the encrypted or deleted data exactly. |
| "Restore VM backups in the secondary region when the primary is down" | Recovery Services vault on **GRS** with **cross-region restore** | An LRS or ZRS vault has no copy outside the region. |
| "Blob data must survive zone *and* region loss, and be readable in the secondary during an outage" | **RA-GZRS** | GRS has no zone protection in the primary. Plain GZRS cannot be read in the secondary. |
| "Azure Files share; readable secondary needed" | Not RA-GRS (unsupported). Use **GZRS** with failover, or application-level replication. | Azure Files does not support RA-GRS or RA-GZRS. |
| "Azure SQL; reconnect automatically after a regional failover with no connection-string change" | **Failover group** with listener endpoints | With only active geo-replication, the app must change its server name. |
| "Users all over the world, writes in every region, RTO near zero" | **Cosmos DB** with multi-region writes and a clear conflict policy | SQL failover groups have only one writer. Failover is not instant. |
| "Lowest cost; RTO 48 hours is acceptable" | **Backup and restore**, with IaC to rebuild | Warm standby pays every month for capacity that you do not need. |
| "RTO under 1 hour, cost matters" | **Warm standby**, scaled down, with tested scale-out | Pilot light's deploy-and-scale step is risky inside one hour. Active-active costs more than needed. |
| "Composite SLA 99.99% for a web app" | Zone-redundant tiers, soft dependencies off the critical path, **two regions behind Front Door** | One region rarely reaches four nines once you multiply every hard dependency. |

> **AZ-305 exam tip:**
>
> - "Minimise cost" with an RTO of hours: the answer is almost never active-active.
> - "No data loss" and a regional outage in one sentence: look for a synchronous option. Most services do not have one across regions. So the honest answer accepts a small RPO, or uses zones instead.

> **Mini-challenge:** An exam-style question. Tier 2 VMs must survive a region outage with RPO 1 hour and RTO 8 hours, at the lowest cost. Azure Backup to a GRS vault with cross-region restore, or Azure Site Recovery?
>
> <details><summary>Answer</summary>
>
> **Azure Site Recovery.** Backup's RPO is the time between backups. The Enhanced policy's shortest interval (four hours in this chapter's template; check the current options) cannot meet one hour. "Lowest cost" means the cheapest option *that meets the targets*.
>
> </details>

## Infrastructure as code

A template that ran eight months ago is a memory, not a plan. So deploy the recovery region from code at every release, and it stays ready.

All code below shows the **shape only — check the current API version and property names** in the Bicep resource reference and the AzureRM provider docs. The AzureRM provider is on **5.x** (GA since 2026-07-28).

It no longer registers resource providers by default. So register `Microsoft.RecoveryServices` and `Microsoft.DataProtection` on purpose in your subscription vending ([Chapter 6](#az-iac)).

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

**In plain English:** the DR region is just another deployment of the same template. You deploy it at every release, so it cannot fall behind.

The key design step is **one template and two parameter files**, `uksouth.bicepparam` and `ukwest.bicepparam`. The DR region is just another deployment, run by the same pipeline at every release. So it can never again be eight months out of date.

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

Connection strings then use the **listener**, `<fog-name>.database.windows.net`, never the server name. In Month 6, that one missing name was a big reason why nobody could fail over.

> **Boundary check:** IaC rebuilds infrastructure. It does not restore data, quota or DNS ownership. Those belong in the runbook and the drill.

**Edge cases and exceptions:**

- **Naming rules differ.** `'${namePrefix}docs'` must be 3 to 24 lowercase letters and digits. A prefix like `shiptrack-prd` suits the plan but breaks the storage account. So give storage a prefix without hyphens.
- **Locked means locked.** `immutability: 'Locked'` cannot be undone. Do not put it in module defaults. Set it for each production vault after the legal team approves. Test with `Unlocked`, which applies the same rules but can be reversed.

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

For ASR, the best-documented way today is still Azure PowerShell. Keep it in the runbook next to the CLI:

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

> **Try this yourself:**
>
> 1. Put steps 2 and 4 and the PowerShell test failover in one pipeline called `dr-drill`, with a manual approval step.
> 2. Let the pipeline write the start and end time of each step to a custom table in Log Analytics.
>
> Then your measured RTO comes from a KQL (query language) query, not from a stopwatch on someone's phone.

### Guardrails checklist

"Which of these would have helped on that Tuesday?" asks Sandeep.

"The listener, the quota and the second hub," says Kiran. "And a drill would have told us that they were missing, on a quiet day."

- [ ] Every Tier 1 and Tier 2 user journey has a **written composite SLA** calculation. It uses current published SLAs and a list of hard and soft dependencies.
- [ ] RPO, RTO and MTD are agreed **for each tier**, approved by the business owner, and stored with the architecture decision record.
- [ ] Azure Policy **audits or blocks** non-zonal SKUs for production in regions with zones. These are storage that is not ZRS or GZRS, SQL without zone redundancy, and Standard public IPs without zones. See [Chapter 2](#az-governance-policy).
- [ ] Policy forces backup (`deployIfNotExists` to a vault in each region) for every production VM and supported PaaS store.
- [ ] Production vaults have **soft delete always on**, **immutability** (locked after legal approval) and **multi-user authorisation** with a Resource Guard owned by the security team.
- [ ] Any vault meant to survive the loss of a region is **GRS with cross-region restore**.
- [ ] Apps use **failover-group listeners**, and storage `-secondary` endpoints where reads must survive the loss of a region.
- [ ] The DR region has a **hub, DNS, Key Vault, private endpoints and quota already in place**, deployed by the same pipeline at every release.
- [ ] Front Door **origin priorities and health probes** are defined and tested.
- [ ] The DR drill calendar is in the operations calendar, and every drill writes **measured RTO and RPO** to a dashboard.
- [ ] Data you can create again is **not** on GZRS. Data that must survive the loss of a region is **not** on LRS.

## War stories

Three designs looked safe on paper. Then something tested them.

> **War story:** *The failover that worked perfectly and lost the morning.*
>
> - A team ran a customer-managed failover on a GRS storage account during a real regional event. The failover itself was quick.
> - They had not checked the Last Sync Time. Replication was late that morning because of a large batch import. So a block of writes was not in the secondary.
> - Worse, the account was now LRS in the new region. Turning geo-redundancy on again took most of a day.
>
> **Lesson:** monitor `lastSyncTime` as an important measure, with an alert. Make "check Last Sync Time" step one of the storage failover runbook. Plan to run without geo-protection after a failover.

> **War story:** *Zones on paper.*
>
> - A company reported "100% zone redundant" because every App Service plan had zone redundancy turned on.
> - A Chaos Studio zone-down experiment in staging still took the app down.
> - The plan had 2 instances, fewer than the minimum needed to spread across three zones. A self-hosted cache VM was in zone 1. The NAT Gateway was in zone 1 only, with none in the other zones.
>
> **Lesson:** zone redundancy belongs to the *whole path*. Prove it by breaking things on purpose (fault injection), not with screenshots of settings.

> **War story:** *The ransomware that replicated.*
>
> - A company with very good ASR coverage found that its file servers' encrypted disks had been copied exactly to the DR region within minutes.
> - The recovery points from before the encryption had already dropped out of the replication window.
> - What saved them was a simple daily backup in a separate vault, with soft delete on.
>
> **Lesson:** DR and backup are different protections. The backup vault must be out of reach of the admin accounts that run production. That is the purpose of immutability and multi-user authorisation.

## Interview corner

"99.8%," says a candidate, and waits. The interviewer waits too. They want to hear the steps, not only the number. So practise the SLA sums out loud.

**1. Two services in series each have an example SLA of 99.9%. What is the composite, and why does it matter?**
0.999 × 0.999 ≈ 99.8%. The allowed downtime about doubles, from about 44 to about 88 minutes a month. Every hard dependency you add lowers the limit. So architects first remove dependencies from the critical path (with async work, caching and fallbacks) before they pay for higher tiers. More in the [Tier 2 interview bank](#az-interview-tier2).

**2. What is the difference between zonal and zone-redundant?**
A zonal resource is fixed to a zone you choose. *You* build redundancy by deploying one in each zone behind a load balancer. A zone-redundant resource is spread across zones by the platform, so one resource survives the loss of a zone. A design is only as strong against zone failure as its weakest part.

**3. When would you use Azure Backup, and when Azure Site Recovery?**
- **Backup** restores data from a point in time, after deletion, damage or ransomware. It keeps data for a long time and can be made unchangeable.
- **ASR** runs your VMs in another region after a region or site loss. It has a short RPO and recovery plans that run steps in order.

Tier 1 VMs usually need both, because ASR copies damage exactly. See the [Tier 1 bank](#az-interview-tier1).

**4. A customer needs 99.99% for a web app on Azure SQL. Walk me through the design.**
1. Start with the composite maths.
2. Make every tier inside the region zone-redundant.
3. Take Service Bus, Key Vault and cache reads off the critical path.
4. Run two regions behind Front Door, with SQL failover-group listeners and a tested failover.
5. State the risks that remain: failover time, releases that break both regions, and global dependencies.
6. Prove it with drills.

The scenario version is in the [Tier 3 bank](#az-interview-tier3). The database detail is in the System Design track's [RPO and RTO interview question](#sd-interview-tier2/h-q40-what-s-the-difference-between-rpo-and-rto-and-how-do-they-drive-your-dr-design).

**5. Your DR plan says "RTO 4 hours". How do you know it's true?**
You do not know until you have measured it. Run a tabletop, then test failovers, then planned failovers, then a game day. Record start and end times automatically. Include the time to detect and decide, not only the technical steps.

## Check your understanding

1. Three services in a chain have example SLAs of 99.9%, 99.95% and 99.99%. What is the composite, roughly, and which change helps most?

<details><summary>Answer</summary>

About 99.84%. The 99.9% link costs the most. So make that dependency soft (asynchronous, cached or with a fallback) or raise its tier. Upgrading the 99.99% link hardly changes the number.

</details>

2. What happens to writes made after the Last Sync Time in an unplanned failover of a GZRS account?

<details><summary>Answer</summary>

They may be lost. After that the account is LRS in the new primary, until you turn geo-redundancy on again and the full copy finishes.

</details>

3. Ransomware hit a VM that is protected by both ASR and an immutable Backup vault. Which one do you restore from?

<details><summary>Answer</summary>

Backup, from a point before the attack. ASR copied the encrypted disks within minutes, and its short window may not go back far enough.

</details>

4. A Tier 2 workload has RTO 8 hours and cost must be as low as possible. Which DR step do you start with?

<details><summary>Answer</summary>

The cheapest step that a drill shows can meet 8 hours. Usually that is pilot light, or backup and restore if a scripted rebuild reliably fits.

</details>

5. Your drill measured a 50-minute RTO. Why is that not the number for the contract?

<details><summary>Answer</summary>

One drill is only one sample, run in daytime with a healthy primary. Keep a target with some spare time, and use the measurements as evidence.

</details>

## Key takeaways

- **Composite SLA: multiply for a chain; for parallel copies, multiply the failure chances.** Remove hard dependencies before you buy higher tiers. Always multiply the global parts back in.
- **Zone-redundant by default** in regions with zones. The zone is set when you create a resource, and traffic between zones has been free since May 2024.
- **Region pairs** fix your GRS target and give one-at-a-time updates. In non-paired regions, you design DR across regions yourself.
- **Set RPO and RTO for each tier**, then choose the cheapest DR step that meets them: backup and restore, pilot light, warm standby, active-active.
- **Backup is not DR, and DR is not backup.** Backups that cannot be changed, protected by MUA, are the only defence against logical failure.
- **Storage geo-replication is asynchronous.** Watch the Last Sync Time, expect data loss on an unplanned failover, and plan to run on LRS after it.
- **DR is first a data problem, then a networking problem, then a people problem.** Deploy the DR region at every release, and measure RTO in drills.

## Next steps

- [Chapter 8 · Cloud economics and cost optimisation architecture](#az-cost)
- [Chapter 6 · Bicep vs Terraform and platform automation](#az-iac)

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
- Zone balancing in scale sets: https://learn.microsoft.com/azure/virtual-machine-scale-sets/virtual-machine-scale-sets-zone-balancing
