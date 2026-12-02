---
title: Chapter 8 · Cloud economics and cost optimisation architecture
track: Azure Infrastructure
date: 2026-12-02
summary: When Sunanda's month-7 invoice landed £180K over forecast, you traced it through cross-region transfer, internet egress, NAT and firewall processing, log ingestion, orphaned resources and oversized SKUs, then designed cost into the platform with commitments, Hybrid Benefit, Spot, scale-to-zero, budgets wired to action groups, tag policy and Resource Graph hygiene queries.
---

## In short

Most cloud bills aren't high because compute is expensive. They're high because **architecture decisions have meters attached that nobody read**. Here are some examples:

- A cross-region read path.
- A NAT Gateway in front of chatty image pulls.
- A firewall that every spoke-to-spoke packet hairpins through.
- Every diagnostic category switched on "just in case".

Each of these is a design choice, and each bills by the gigabyte, every month, for ever.

This chapter is the *how* of Azure cost architecture. The *why* — the FinOps operating model, personas, unit economics and the monthly review — lives in the Enterprise Architecture track's [FinOps chapter](#ea-finops). Read that for the operating model. Read this for the meters, the levers and the code.

The rules of thumb:

- **Data transfer is architecture.** Inbound is generally free, and traffic **between availability zones has been free since May 2024**. **Inter-region** transfer and **internet egress** are billed. So are the *processing* meters on the boxes in the path: NAT Gateway, Azure Firewall and Private Link (check the current pricing pages). Chatty things should live in the same region.
- **Commit to the floor, flex the rest.** Use Reservations for stable, specific SKUs in a specific region (the deepest discount). Use a savings plan for the flexible compute floor across services and regions. Reservations apply first, and neither covers licence cost. Azure Hybrid Benefit covers that, and it stacks with both.
- **The cheapest resource is the one that isn't running.** Use autoshutdown, scale-to-zero, serverless tiers and Spot for interruptible work. Delete orphans on a schedule.
- **Make cost visible before you make it smaller.** Use a tagging policy enforced by Azure Policy, budgets wired to action groups, anomaly alerts, and Resource Graph queries that run weekly.

## The outage or audit blocker

### Month 7, Thursday 08:15: the email from finance

Sunanda Ghai, AetherCorp's finance controller, doesn't send long emails. This one is three lines and a screenshot:

> "Azure invoice for last month is **£180K above forecast**. Forecast was built from the month before. Nobody told me about a project. Who owns this, and will it happen again?"

The screenshot shows the Cost Management *cost by service* view. Two bars have grown: **Bandwidth** and **Virtual Network**. A third, **Log Analytics**, is creeping up behind them.

All amounts in this story are **illustrative**, chosen to make the shape of the bill clear. They are not Azure prices.

### Thursday 09:30: the blame meeting

Jitendra Kaul convenes the platform team. The first ten minutes go the way these meetings always go:

- **Ishwar Batra** suspects the zone redundancy rolled out after the Month 6 outage. "Every App Service plan and SQL database now talks across zones. That's traffic we never had."
- **Madhuri Sule** suspects the new NAT Gateway in the AKS spoke, which went in when default outbound access was retired for new VNets.
- **Payal Bakshi** admits that debug logging was turned on during the Month 6 incident "and possibly not turned off".
- **Akhil Dhar** worries the private endpoint rollout from [Chapter 4](#az-private-endpoints-dns) is to blame, and will push back hard on removing any of them.

You take the first suspect off the list in one sentence: **since May 2024, Azure doesn't bill data transfer between availability zones**, for traffic over private or public IPs. Zone redundancy made AetherCorp *more* resilient and cost almost nothing in transfer. The bill is somewhere else. You ask for a week, read access to Cost Management at the billing scope, and a cost export to a storage account.

### Week 1: the £180K dissected

By Wednesday you have this table on the wall. It shows the overrun against forecast, not the whole bill, and every figure is illustrative.

| Driver | Overrun (illustrative) | What actually happened |
|---|---|---|
| **Inter-region data transfer** | £71K | The data team's new analytics cluster was deployed to **West Europe**, because that was the default region in their subscription. It pulled nightly full extracts from Azure SQL and blob storage in **UK South**. A "scratch" staging storage account that's rewritten every night had also been set to GZRS during the Month 6 DR work, so every rewrite was also geo-replicated. |
| **Internet egress** | £39K | Customers downloaded large CAD drawings and shipment PDFs straight from blob storage, with no edge caching. A log exporter also streamed verbose application logs to a third-party SaaS monitoring tool over the internet. |
| **NAT Gateway data processing** | £16K | AKS nodes pulled public container images on every scale-out, and the log exporter's traffic went out the same way. Each gigabyte was billed *twice*: NAT processing, then internet egress. |
| **Azure Firewall and Private Link processing** | £9K | A backup job copied data spoke-to-spoke through the hub firewall (paying firewall processing plus peering both ways). The analytics extract went through private endpoints with per-GB processing. |
| **Log Analytics ingestion** | £24K | Debug logging was left on after Month 6. Every diagnostic category was enabled on Azure Firewall and Application Gateway, and full container stdout logs went to the Analytics tier. |
| **Orphaned resources** | £9K | About 140 unattached managed disks (many of them Premium SSD) from deleted VMs, Standard public IPs left over from the Basic SKU migration, months of migration snapshots, and two empty App Service plans. |
| **Oversized SKUs and idle dev** | £12K | Development and test VMs ran 24/7 on production-sized SKUs at single-digit CPU, on Premium disks. |
| **Total** | **£180K** | |

```mermaid
pie title Month 7 overrun, illustrative, £K
    "Inter-region transfer" : 71
    "Internet egress" : 39
    "Log Analytics ingestion" : 24
    "NAT Gateway processing" : 16
    "Oversized and idle dev" : 12
    "Firewall and Private Link processing" : 9
    "Orphaned disks, IPs, snapshots" : 9
```

**£135K of the £180K is networking.** That's the line architects don't own in most organisations, and it's the one they cause.

You present it to Sunanda and Jitendra on Friday with one framing sentence:

> "This isn't a spending problem. It's seven design decisions, each with a meter attached. We'll fix the decisions, and then we'll make the next one visible before it ships."

```mermaid
timeline
    title Month 7, from invoice to guardrails
    Week 1 : Invoice lands £180K over forecast
           : Inter-AZ cleared as a suspect
           : Cost export and dissection
    Week 2 : Analytics moved to UK South
           : Scratch account set back to LRS
           : Edge caching for downloads
    Week 3 : Debug logs off, DCR filters on
           : Orphan clean-up with Resource Graph
           : Development VM autoshutdown by policy
    Week 4 : Budgets and anomaly alerts per subscription
           : Tag policy at the management group
           : Savings plan sized on the new floor
```

## How Azure does it under the hood

### How a meter becomes a bill

Every Azure resource emits **usage records** against one or more **meters**: VM hours, disk-months, GB processed, GB transferred, GB ingested. The commerce pipeline rates those records against your agreement's price sheet, applies discounts from **Reservations**, then **savings plans**, then credits, and surfaces the result in **Cost Management** at a scope: billing account, management group, subscription or resource group.

Four under-the-hood details shape how you design cost controls:

- **There's a lag.** Usage data arrives in Cost Management hours after the usage, and some services take longer. Budgets and anomaly alerts are *detective* controls on near-real-time-ish data, not circuit breakers. Check the current documentation for typical latency.
- **Budgets don't stop spend.** A budget evaluates cost against thresholds and notifies people or **action groups**. If you want something to *stop*, the action group must trigger automation that you write: shut down dev VMs, scale down, or disable a pipeline. Even that is after the fact.
- **Actual vs amortised cost.** *Actual* cost shows a reservation as a big purchase on the day you buy it. *Amortised* cost spreads it across the term and allocates it to the resources that used it. Showback to teams should use **amortised** cost, or the team that happened to be running on purchase day "pays" for everyone.
- **Tags only flow into cost data when they're on the resource** (or are inherited through Cost Management's tag inheritance setting). Tags on a resource group don't automatically appear on the resources inside it unless you inherit them, either by policy or through that setting. Check the current behaviour for your agreement type.

```mermaid
sequenceDiagram
    participant R as Azure resources
    participant M as Metering pipeline
    participant CM as Cost Management
    participant B as Budget
    participant AG as Action group
    participant AU as Automation runbook
    participant FO as Sunanda and the FinOps channel
    R->>M: Usage records per meter, hourly
    M->>M: Rate against price sheet, apply reservations then savings plan
    M->>CM: Cost rows with tags, after a delay
    CM->>B: Evaluate actual and forecast against thresholds
    B->>AG: Threshold crossed, 80 percent actual
    AG->>FO: Email and Teams webhook
    B->>AG: Threshold crossed, 100 percent forecast
    AG->>AU: Trigger runbook
    AU->>R: Deallocate tagged dev VMs, scale down sandboxes
```

### The data-transfer map: which arrows have meters

This is the single most valuable diagram in the chapter. Learn which arrows cost money, because every one of them is an architecture decision.

| Path | Billed? | Notes |
|---|---|---|
| Internet → Azure (ingress) | Generally free | |
| Within a zone, or between zones in the same region | **Free** (inter-AZ since May 2024, private and public IPs) | Make zone redundancy the default without a network-cost argument ([Chapter 7](#az-bcdr)). |
| VNet peering, same region | Has historically carried a per-GB charge on **both** the sending and receiving side | Check the current VNet pricing page. Hub-and-spoke means spoke-to-spoke traffic crosses two peerings. |
| Global VNet peering, across regions | Billed per GB, at a higher rate than in-region | Plus inter-region transfer considerations. Check the pricing page. |
| Between regions (any service) | **Billed** | Same-continent pairs are cheaper than intercontinental. Check the current zones on the data transfer pricing page. |
| Azure → internet (egress) | **Billed**, tiered by volume and by routing preference | Microsoft network routing vs internet routing options. Check the pricing page. |
| Through **NAT Gateway** | **Billed per GB processed**, plus an hourly resource charge | On top of any internet egress. |
| Through **Azure Firewall** | **Billed per GB processed**, plus a deployment-hour charge | Hairpinning spoke-to-spoke traffic pays this every time. |
| Through a **Private Endpoint** | Billed per endpoint-hour plus per GB processed, inbound and outbound (check the current Private Link pricing) | A service endpoint has no processing meter, but weaker exfiltration controls. |
| **Storage geo-replication** (GRS, GZRS) | The storage pricing page lists a geo-replication data-transfer meter for geo-redundant accounts. Check it. | Churny data on GZRS pays to replicate every rewrite. |
| ExpressRoute | Metered plans bill outbound per GB; unlimited plans bill a higher flat port fee | Choose by measured volume ([Chapter 3](#az-hub-spoke)). |

```mermaid
flowchart LR
    subgraph uks["UK South"]
        aks["AKS spoke<br/>Virtual Network"]
        nat["NAT Gateway<br/>per GB processed"]
        fw["Azure Firewall<br/>per GB processed"]
        pe["Private Endpoint<br/>per GB processed"]
        sql["Azure SQL Database"]
        st["Storage account<br/>GZRS scratch"]
    end
    subgraph weu["West Europe"]
        ana["Analytics cluster<br/>wrong region"]
    end
    net["Internet and SaaS"]
    ukw["UK West<br/>geo-secondary"]
    aks --> nat
    nat -->|"egress billed"| net
    aks -->|"spoke to spoke<br/>hairpin"| fw
    fw --> pe
    pe --> sql
    sql -->|"inter-region billed"| ana
    st -->|"geo-replication meter"| ukw
    st -->|"internet egress"| net
```

> 🔗 **Workload deep dive:** The System Design track does egress arithmetic from first principles in [Worked estimate 2: video uploads, storage and egress](#sd-numbers/h-worked-estimate-2-video-uploads-storage-and-egress), and shows how to express cost as formulas instead of hard-coded prices in [Cost drivers (formulas, never hard-coded prices)](#sd-case-video/h-cost-drivers-formulas-never-hard-coded-prices).

### The processing meters architects forget

**NAT Gateway.** Since default outbound access for VMs was retired (on 2026-03-31; new VNets now default to private subnets), every workload that needs to reach the internet needs *explicit* egress: a NAT Gateway, load-balancer outbound rules, an instance-level public IP, or a firewall or NVA. NAT Gateway is the usual answer, and a good one. But it bills **per GB processed** on top of its hourly charge, and that's in addition to internet egress. Three things go through NAT that shouldn't:

- **Container image pulls from public registries.** Use Azure Container Registry with a private endpoint, or a pull-through cache.
- **Telemetry to third-party SaaS tools.** Filter first, send less.
- **Traffic to Azure PaaS services over their public endpoints.** Use private endpoints or service endpoints so the traffic never touches NAT.

**Azure Firewall.** In hub-and-spoke ([Chapter 3](#az-hub-spoke)), forcing every spoke-to-spoke flow through the firewall is a security decision with a processing meter attached. That's often the right call, but it should be deliberate. A bulk backup or replication flow between two trusted spokes might go over a direct peering with NSGs, or through a private endpoint in the target spoke. Check the trade-off with Akhil's security team, not around them.

**Private Link.** Private endpoints are the right default for PaaS in a regulated landing zone, and Akhil is right to defend them. But they carry per-endpoint-hour and per-GB processing charges (check the current Private Link pricing). At AetherCorp's volumes, the endpoints themselves were a rounding error. The *extract* volume flowing through them was not. The fix was to move the analytics workload to the same region and stop the full nightly extract, not to remove the endpoints.

**Log Analytics.** You pay mainly by **GB ingested** into the Analytics tier, plus retention beyond the included period. The levers are:

- **Data collection rules (DCRs) with transformations**: drop columns and rows before ingestion.
- **Diagnostic settings scoped to the categories you actually query.** Not "all logs".
- **Table plans.** Use cheaper plans for high-volume, rarely queried logs, with limits on query features and retention. Check the current names and capabilities of the Basic and Auxiliary plans.
- **Commitment tiers** once ingestion is stable and high.
- **A daily cap** on non-production workspaces only. Never cap a security workspace.

```mermaid
mindmap
  root((Cost drivers))
    Network
      Inter-region transfer
      Internet egress
      NAT Gateway processing
      Firewall processing
      Private Link processing
      Peering charges
    Observability
      Log ingestion
      Retention
      Verbose diagnostics
    Waste
      Unattached disks
      Unused public IPs
      Old snapshots
      Empty App Service plans
    Sizing
      Oversized SKUs
      Premium disks in dev
      Always-on dev
    Commitments
      Uncovered steady compute
      Unused reservations
      Licences without Hybrid Benefit
```

### Orphans: how they're born

Orphans aren't laziness. They're the default behaviour of the platform meeting the default behaviour of humans.

- **Unattached managed disks.** Depending on how a VM was created, deleting it may leave its disks behind (check the `deleteOption` set on the OS and data disks). A disk bills for its provisioned size and tier whether or not anything is attached.
- **Standard public IPs.** They bill while they exist, attached or not. The Basic SKU public IP retirement (2025-09-30) forced a migration to Standard, and migrations leave spares behind.
- **Snapshots.** These are taken "before the change", and nobody owns deleting them.
- **Empty App Service plans.** A plan bills for its instances, even with zero apps.
- **Idle gateways and load balancers.** VPN gateways, Application Gateways and load balancers with no backends.
- **Stale backups.** Protected items for VMs that no longer exist keep their recovery points until you stop protection and delete the data. Mind soft delete and immutability ([Chapter 7](#az-bcdr)).

```mermaid
stateDiagram-v2
    [*] --> Attached
    Attached: Disk attached to a running VM
    Attached --> Deallocated: VM stopped and deallocated
    Deallocated: Disk still billed, compute not billed
    Deallocated --> Attached: VM started
    Attached --> Unattached: VM deleted, disk left behind
    Deallocated --> Unattached: VM deleted, disk left behind
    Unattached: Orphan, billed every month, no owner
    Unattached --> Snapshotted: weekly hygiene, snapshot if owner unknown
    Snapshotted --> Deleted: 30 days with no claim
    Unattached --> Deleted: owner confirms
    Deleted --> [*]
```

> **Watch out!** "Stopped" in the portal and "stopped (deallocated)" are different states. A VM stopped from inside the guest OS is still allocated and still **billed for compute**. Autoshutdown and automation must *deallocate*.

### The levers: commitments, licences, Spot and scale-to-zero

**Reservations vs savings plans.** These are the facts this track verified:

| | **Reservation** | **Savings plan for compute** |
|---|---|---|
| What you commit to | A specific SKU or instance family, in a specific region | A fixed **hourly spend** across eligible compute services and regions |
| Term | 1 or 3 years | 1 or 3 years |
| Discount depth | **Deeper** | Less deep, but more flexible |
| Order of application | **Applied first** | Applied to eligible usage *after* reservations |
| Licence costs | Not covered | Not covered |
| Best for | A stable, predictable SKU and region, such as the SQL vCores and the hub firewall's VMs-equivalent | A compute floor that moves between VM families, App Service and other compute as teams modernise |

Exchange, refund and cancellation terms for both have changed over time. Check the current policies before you promise finance any flexibility.

**Azure Hybrid Benefit (AHB)** lets you use existing Windows Server and SQL Server licences that have Software Assurance (or qualifying subscriptions) to stop paying for the licence component on Azure. It also covers RHEL and SLES through bring-your-own-subscription models. It **stacks with reservations and savings plans**, because those discount compute while AHB removes licence cost. For AetherCorp, with its Leeds datacentre full of SA-covered licences, AHB was the cheapest lever in the chapter: a policy and a report, with no architecture change. Check the current licensing terms, including the rules for using a licence on-premises and in Azure at the same time during migration.

**Spot VMs** use spare capacity at a deep discount, and they can be **evicted** with short notice (signalled through Scheduled Events) when Azure needs the capacity back or the price exceeds your cap. Use them for work that's *interruptible and restartable*: CI build agents, batch rendering, test environments, and AKS user node pools for fault-tolerant jobs. Never use them for system node pools, stateful singletons, or anything without checkpointing.

**Autoshutdown and start/stop.** Use VM autoshutdown schedules, or start/stop automation driven by tags, for anything that doesn't serve users at night. A dev VM that runs 50 hours a week instead of 168 costs well under a third of the compute.

**Serverless and scale-to-zero tiers.** Pick tiers that bill for use, not for existence:

- **Azure SQL Database serverless**, with auto-pause where the workload tolerates a resume delay.
- **Azure Functions** on consumption-style plans.
- **Azure Container Apps** scaling to zero.
- **Cosmos DB serverless** for spiky, low-volume workloads.

Check the current tier names and limits for each.

**Right-sizing with Azure Advisor.** Advisor's cost recommendations flag underused VMs, idle resources and commitment opportunities, based on utilisation over a lookback window you can configure. Treat them as a *queue for owners*, not an auto-apply list. A "6% average CPU" VM might be a memory-bound cache.

> 🔗 **Workload deep dive:** For the operating model around all of this, read [Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) and [The architectural cost levers](#ea-finops/h-the-architectural-cost-levers) in the EA track. The Services track's [Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see) covers compute-model choices.

Here's how you choose a commitment for a workload:

```mermaid
flowchart TB
    start["Steady compute usage<br/>identified from 60 to 90 days of data"] --> q1{"Same SKU family and region<br/>for 1 to 3 years?"}
    q1 -->|"yes"| res["Reservation<br/>deepest discount, applied first"]
    q1 -->|"no"| q2{"Spend floor stable but<br/>services or regions move?"}
    q2 -->|"yes"| sp["Savings plan for compute<br/>hourly commitment"]
    q2 -->|"no"| payg["Stay pay-as-you-go<br/>review next quarter"]
    res --> ahb{"Windows or SQL licences<br/>with Software Assurance?"}
    sp --> ahb
    ahb -->|"yes"| hyb["Add Azure Hybrid Benefit<br/>stacks with both"]
    ahb -->|"no"| done["Track utilisation monthly"]
    hyb --> done
```

And here's where each lever sits on effort vs savings, using AetherCorp's illustrative month 7 data:

```mermaid
quadrantChart
    title Cost levers, effort vs savings, AetherCorp illustrative
    x-axis Low effort --> High effort
    y-axis Small savings --> Large savings
    quadrant-1 Plan as projects
    quadrant-2 Do this week
    quadrant-3 Batch into hygiene
    quadrant-4 Question the value
    Co-locate analytics region: [0.45, 0.9]
    Edge caching for downloads: [0.4, 0.7]
    Turn off debug logs: [0.08, 0.55]
    Azure Hybrid Benefit: [0.15, 0.62]
    Savings plan on floor: [0.25, 0.6]
    Delete orphans: [0.2, 0.3]
    Development autoshutdown: [0.15, 0.35]
    Spot for CI agents: [0.5, 0.25]
    Re-architect to serverless: [0.85, 0.45]
```

### Budgets, anomaly alerts and tagging: making cost visible

**Budgets** live at a scope: a management group, subscription or resource group, or a billing scope. They can be filtered, for example by tag, and they fire notifications at thresholds on **actual** or **forecasted** cost. Each notification can email people and call one or more **action groups**. AetherCorp's standard, deployed by subscription vending ([Chapter 6](#az-iac)) into every landing-zone subscription:

- 50% actual: email the workload owner.
- 80% actual: email the owner plus the FinOps channel.
- 100% forecasted: owner, FinOps, and the action group that runs automation in non-production.
- 110% actual: escalate to the cost-centre budget holder.

**Anomaly alerts** in Cost Management flag unusual daily cost patterns at subscription scope, *without* thresholds you set. They're your early warning for a Month 7 surprise. A budget might not fire until the month is half gone, but an anomaly alert can fire within days of the pattern changing. Check the current scope support and latency.

**Tagging policy.** AetherCorp adopted a minimal, enforced tag set at the landing-zones management group:

| Tag | Example | Enforced how |
|---|---|---|
| `cost-centre` | `CC-4102` | **Deny** on resource groups without it; **modify** to inherit it onto resources |
| `owner` | `team-shiptrack` | Deny on resource groups; inherit onto resources |
| `env` | `prd`, `stg`, `dev` | Deny on resource groups; inherit; drives autoshutdown and budgets |
| `data-class` | `confidential` | Audit, owned by security |
| `expires-on` | `2027-03-31` | Required on sandbox resource groups; a weekly job flags expired ones |

The EA track explains *why* the set should stay small and who owns it ([Tagging and cost allocation: walls first, sticky notes second](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second)). Here's the *how*, as a policy flow:

```mermaid
flowchart LR
    dev["Pipeline or portal<br/>creates a resource group"] --> pol["Azure Policy<br/>deny if cost-centre missing"]
    pol -->|"compliant"| rg["Resource group<br/>cost-centre CC-4102"]
    rg --> res["New resources<br/>inside the group"]
    res --> mod["Azure Policy<br/>modify, inherit tags"]
    mod --> tagged["Resources tagged<br/>cost-centre, owner, env"]
    tagged --> cm["Cost Management<br/>cost by tag, amortised"]
    cm --> show["Showback per team<br/>monthly review"]
    old["Existing resources"] -.->|"remediation task"| mod
```

> **Aha!** Policy *modify* only acts on create and update, plus **remediation tasks** that you run for existing resources. Assign the policy, and the existing estate stays untagged until you remediate. That gap explains why so many "we enforce tagging" dashboards show 60% coverage.

> 🔗 **Workload deep dive:** [Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts) and [Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) cover the people side. The AI Playbook's [Budgets, monitoring and chargeback](#azure-tokens-cost/h-part-7-budgets-monitoring-and-chargeback) applies the same mechanics to token spend, and the Agentic SDLC track's [Budget caps: an Azure budget and a daily cost alert](#agentic-small-team/h-9-budget-caps-an-azure-budget-and-a-daily-cost-alert) shows a minimal version for a small team.

### Architecture-level cost design

Every fix above is reactive. The real job of a principal architect is to make the *next* design cheaper by default. AetherCorp adopted eight cost design principles, and added them to the architecture review checklist:

1. **Respect data gravity.** Compute goes where the data is. A workload that reads more than it writes lives in the same region as its source. Cross-region reads need an architecture decision record (ADR) with a volume estimate.
2. **Design the egress path.** Every internet-facing download path has edge caching (Front Door caching, or a CDN profile on a current, non-classic SKU), compression, and right-sized assets. Check Front Door's own data-transfer meters. Caching moves the meter, it doesn't remove it, but it cuts origin egress and improves latency.
3. **Pay for processing only where it buys security.** Private endpoints for PaaS: yes, by default. Firewall inspection for spoke-to-spoke: yes, for untrusted or cross-tier flows; reviewed for bulk trusted flows. NAT: for genuine internet egress only; Azure services go via private paths.
4. **Match redundancy to the data's value.** Use GZRS for data that must survive a region, and LRS or ZRS for scratch, caches and anything you can regenerate ([Chapter 7](#az-bcdr)).
5. **Log what you query.** Every diagnostic setting has a named consumer: an alert, a workbook or a compliance requirement. High-volume, rarely queried logs go to a cheaper table plan or to storage.
6. **Size environments in IaC.** SKUs are parameters per environment. Development and test environments default to smaller SKUs, Standard disks, autoshutdown and no geo-redundancy. Production gets a different `.bicepparam` file, not a different template.
7. **Scale to zero where users allow it.** For new internal APIs and jobs, choose serverless or scale-to-zero hosting unless there's a latency or steady-load reason not to.
8. **Make cost a review artefact.** Every PR that changes infrastructure shows an estimated monthly cost delta. Open-source and commercial tools can estimate Terraform plan costs, and for Bicep you can script the Azure Retail Prices API. Any change over a threshold needs a FinOps reviewer.

> 🔗 **Workload deep dive:** Unit economics, cost per shipment for AetherCorp, is the number that ends arguments about whether a bill is "high". See [Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments), the Services track's [FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters), and messaging-specific levers in [Cost operations](#messaging-operations/h-11-cost-operations).

> **Mini-challenge:** After the fixes, the analytics team asks to keep its cluster in West Europe "because the EU customers' data is there too". UK data is about 70% of the extract volume and EU data about 30%. What do you propose?

<details><summary>Answer</summary>

Split by data gravity and residency. Run the UK analytics in UK South next to the UK data, and EU analytics in North Europe or West Europe next to the EU data. Cross-region flows then shrink to *aggregated results*, which are small, rather than raw extracts. If a single global view is needed, aggregate in each region and only move the summaries. This cuts the inter-region meter, and it also simplifies residency compliance, because UK raw data never leaves the UK.

</details>

## Boundaries and the Well-Architected lens

### When to use it

- **Commitments:** use them once you have 60–90 days of stable usage data and the architecture for that workload isn't about to change. *Cost Optimisation.*
- **Budgets and anomaly alerts:** use them on **every** subscription from the day it's vended, including sandboxes. Sandboxes most of all. *Cost Optimisation, Operational Excellence.*
- **Tag enforcement:** apply it at management-group scope, from the start of a landing zone, with a tiny tag set. *Operational Excellence, Cost Optimisation.*
- **Spot:** use it for CI agents, batch work, and fault-tolerant AKS user pools with checkpointing. *Cost Optimisation.*
- **Serverless tiers:** use them for spiky, low-duty-cycle workloads. *Cost Optimisation, Performance Efficiency.*

### When NOT to use it

- **Don't buy a 3-year reservation for a workload that's mid-modernisation.** Use a savings plan, or wait. *Cost Optimisation.*
- **Don't remove private endpoints to save processing charges** without a security decision. Fix the *volume* first. *Security.*
- **Don't put a daily cap on a security or audit workspace.** You'll lose the logs you need most on the day you need them. *Security, Reliability.*
- **Don't apply right-sizing recommendations automatically to production.** CPU is not the only constraint: memory, IOPS, network bandwidth per SKU, and licensing per core all matter. *Reliability, Performance Efficiency.*
- **Don't run steady 24/7 high-throughput workloads on serverless tiers** without doing the maths. At constant load, provisioned plus commitment is often cheaper. *Cost Optimisation.*
- **Don't use Spot for system node pools or stateful singletons.** *Reliability.*

### Hard boundaries, quotas and limits

Check the current limits for every item.

- **Budgets notify; they don't stop spend.** Anything that "stops" spend is your own automation, triggered after a data delay. *Cost Optimisation.*
- **Cost data has latency**, so anomaly detection works at daily granularity. A runaway job can spend a lot in the hours before the data appears. Pair cost alerts with **resource metrics alerts** (such as NAT Gateway bytes, or Log Analytics ingestion volume) for fast signals. *Operational Excellence.*
- **Reservations are SKU- and region-scoped**, and unused hours are lost. Savings plans are hourly, so unused commitment in an hour is lost. *Cost Optimisation.*
- **Neither reservations nor savings plans cover licence cost.** Hybrid Benefit does. *Cost Optimisation.*
- **Policy modify needs a managed identity** with the right role, and **remediation tasks** for existing resources. Tag inheritance policies don't backfill on their own. *Operational Excellence.*
- **Resource Graph shows inventory, not cost.** Join it with a cost export (or the Cost Management API) to price orphans. *Operational Excellence.*
- **Spot evictions come with short notice**, and capacity is never guaranteed. *Reliability.*
- **The table plans with the cheapest Log Analytics ingestion** have query, alerting and retention limits. Check them before you move anything an alert depends on. *Operational Excellence.*

### Well-Architected summary

| Pillar | What this chapter changes |
|---|---|
| Cost Optimisation | Egress-aware topology, processing meters reviewed, commitments on a measured floor, AHB, Spot, scale-to-zero, orphan hygiene |
| Operational Excellence | Budgets and anomaly alerts vended with every subscription, tag policy with remediation, weekly Resource Graph reports, cost delta in PRs |
| Security | Private endpoints kept, with volume fixed instead; no caps on security logs; tag-driven automation scoped by least privilege |
| Reliability | Spot only for interruptible work; right-sizing reviewed by owners; DR redundancy matched to data value, not removed |
| Performance Efficiency | Edge caching cuts egress *and* latency; co-locating compute with data cuts both cost and round trips |

## AZ-305 decision matrix

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Steady VM workload, same SKU and region for 3 years, lowest cost" | **Reservation** (3-year) + **Azure Hybrid Benefit** if licensed | A savings plan gives a shallower discount for a workload that doesn't need flexibility. |
| "Compute spend is stable but moving from VMs to App Service and containers" | **Savings plan for compute** | A reservation is tied to a SKU and region and would go unused as workloads move. |
| "Existing Windows Server and SQL Server licences with Software Assurance" | **Azure Hybrid Benefit** | Reservations and savings plans don't cover licence cost. |
| "Batch jobs that can be interrupted and restarted; minimise cost" | **Spot VMs** or Spot node pools, with checkpointing | Pay-as-you-go wastes the discount. Reservations don't fit bursty batch work. |
| "Development and test VMs used only in office hours" | **Autoshutdown** or tag-driven start/stop; Standard disks; smaller SKUs | Reservations commit to 24/7 usage you don't have. |
| "Alert when spend is forecast to exceed the monthly amount, and run automation" | **Budget** with a forecasted threshold calling an **action group** | Advisor doesn't alert on spend. Anomaly alerts don't trigger on your thresholds. |
| "Detect unexpected cost spikes without setting thresholds" | **Cost Management anomaly alerts** | Budgets only fire at the thresholds you set, often late in the month. |
| "Every resource must carry a cost centre for chargeback" | Azure Policy **deny** on resource groups + **modify** to inherit, with remediation | Audit-only policies report and don't fix. Tags on resource groups alone don't flow to resources. |
| "Find and remove unattached disks and unused public IPs across 60 subscriptions" | **Azure Resource Graph** queries at management-group scope, run on a schedule | The portal per subscription doesn't scale. Cost Management shows cost, not attachment state. |
| "Reduce internet egress for large file downloads to global customers" | **Front Door caching** or CDN in front of storage, plus compression | Bigger NAT or more bandwidth doesn't reduce billed egress. |
| "Reduce Log Analytics cost without losing security detections" | DCR transformations, scoped diagnostic settings, cheaper table plans for verbose non-alerting data, commitment tier | A daily cap on the security workspace drops logs silently. |
| "Analytics in another region reads terabytes nightly from production" | **Co-locate** the analytics with the data, or move aggregates only | Inter-region transfer bills every nightly extract. |

> **AZ-305 exam tip:** The exam distinguishes "reduce cost for a **predictable** workload" (reservation), "reduce cost with **flexibility** across services or regions" (savings plan), "**licences** already owned" (Hybrid Benefit) and "**interruptible**" (Spot). If two of those apply, the answer usually combines them, for example a reservation plus AHB.

## Infrastructure as code

Everything here is **shape only — check the current API version and property names**. The Terraform examples target AzureRM **5.x**. Resource providers are no longer auto-registered, so register `Microsoft.Consumption`, `Microsoft.CostManagement` and `Microsoft.PolicyInsights` deliberately in your vending module.

### Bicep: an action group and a subscription budget

The action group lives in a resource group. The budget is subscription-scoped. The pattern is a subscription-scope entry point that deploys the action group through a module.

```bicep
// modules/cost-action-group.bicep: resource group scope, shape only
param name string
@maxLength(12)
param shortName string
param emails array
param teamsWebhookUri string = ''
param automationRunbook object = {} // { accountId, runbookName, webhookResourceId, serviceUri }

resource ag 'Microsoft.Insights/actionGroups@2023-01-01' = {
  name: name
  location: 'global'
  properties: {
    groupShortName: shortName
    enabled: true
    emailReceivers: [for (e, i) in emails: {
      name: 'email-${i}'
      emailAddress: e
      useCommonAlertSchema: true
    }]
    webhookReceivers: empty(teamsWebhookUri) ? [] : [
      {
        name: 'finops-channel'
        serviceUri: teamsWebhookUri
        useCommonAlertSchema: true
      }
    ]
    automationRunbookReceivers: empty(automationRunbook) ? [] : [
      {
        name: 'deallocate-dev'
        automationAccountId: automationRunbook.accountId
        runbookName: automationRunbook.runbookName
        webhookResourceId: automationRunbook.webhookResourceId
        serviceUri: automationRunbook.serviceUri
        isGlobalRunbook: false
        useCommonAlertSchema: true
      }
    ]
  }
}

output id string = ag.id
```

```bicep
// cost-guardrails.bicep: subscription scope, shape only
targetScope = 'subscription'

param budgetName string = 'budget-monthly'
@description('Monthly amount in the billing currency, illustrative')
param amount int
@description('First day of the current month, e.g. 2027-01-01')
param startDate string
param ownerEmails array
param finopsEmails array
param opsResourceGroup string = 'rg-cost-ops'
param location string = 'uksouth'
param teamsWebhookUri string = ''

resource opsRg 'Microsoft.Resources/resourceGroups@2024-03-01' = {
  name: opsResourceGroup
  location: location
}

module ag 'modules/cost-action-group.bicep' = {
  scope: opsRg
  name: 'cost-action-group'
  params: {
    name: 'ag-cost-${subscription().displayName}'
    shortName: 'costalert'
    emails: concat(ownerEmails, finopsEmails)
    teamsWebhookUri: teamsWebhookUri
  }
}

resource budget 'Microsoft.Consumption/budgets@2023-11-01' = {
  name: budgetName
  properties: {
    category: 'Cost'
    amount: amount
    timeGrain: 'Monthly'
    timePeriod: { startDate: startDate }
    notifications: {
      actual50: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 50
        thresholdType: 'Actual'
        contactEmails: ownerEmails
      }
      actual80: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 80
        thresholdType: 'Actual'
        contactEmails: concat(ownerEmails, finopsEmails)
      }
      forecast100: {
        enabled: true
        operator: 'GreaterThan'
        threshold: 100
        thresholdType: 'Forecasted'
        contactEmails: concat(ownerEmails, finopsEmails)
        contactGroups: [ ag.outputs.id ]
      }
    }
  }
}
```

### Bicep: tag policy at the management group (require on resource groups, inherit onto resources)

This uses **built-in** definitions, so you aren't maintaining your own policy rules. Verify the built-in IDs in your tenant with `az policy definition list --query "[?policyType=='BuiltIn' && contains(displayName, 'tag')]"`, because display names and versions change.

```bicep
// tag-policy.bicep: management group scope, shape only
targetScope = 'managementGroup'

param tagNames array = [ 'cost-centre', 'owner', 'env' ]
param location string = 'uksouth'

// Built-in: "Require a tag on resource groups" (deny). Verify the ID.
var requireRgTagDefId = tenantResourceId('Microsoft.Authorization/policyDefinitions', '96670d01-0a4d-4649-9c89-2d3abc0a5025')
// Built-in: "Inherit a tag from the resource group if missing" (modify). Verify the ID.
var inheritTagDefId = tenantResourceId('Microsoft.Authorization/policyDefinitions', 'ea3f2387-9b95-492a-a190-fcdc54f7b070')
// Built-in role: Tag Contributor. Or use the role the definition's roleDefinitionIds lists.
var tagContributorRoleId = tenantResourceId('Microsoft.Authorization/roleDefinitions', '4a9ae827-6dc8-4573-8ac7-8239d42aa03f')

resource requireRg 'Microsoft.Authorization/policyAssignments@2024-04-01' = [for t in tagNames: {
  name: take('req-rg-${t}', 24)
  properties: {
    displayName: 'Require ${t} on resource groups'
    policyDefinitionId: requireRgTagDefId
    parameters: { tagName: { value: t } }
    enforcementMode: 'Default'
    nonComplianceMessages: [
      { message: 'Resource groups must carry the ${t} tag. See the tagging standard.' }
    ]
  }
}]

resource inherit 'Microsoft.Authorization/policyAssignments@2024-04-01' = [for t in tagNames: {
  name: take('inh-${t}', 24)
  location: location
  identity: { type: 'SystemAssigned' }
  properties: {
    displayName: 'Inherit ${t} from resource group'
    policyDefinitionId: inheritTagDefId
    parameters: { tagName: { value: t } }
  }
}]

resource inheritRole 'Microsoft.Authorization/roleAssignments@2022-04-01' = [for (t, i) in tagNames: {
  name: guid(managementGroup().id, 'inherit-tag', t)
  properties: {
    roleDefinitionId: tagContributorRoleId
    principalId: inherit[i].identity.principalId
    principalType: 'ServicePrincipal'
  }
}]
```

Then remediate the existing estate once, and again whenever you add a tag:

```bash
# Remediate existing resources for one inherit assignment (shape only)
az policy remediation create \
  --name remediate-inherit-cost-centre \
  --management-group mg-landingzones \
  --policy-assignment "/providers/Microsoft.Management/managementGroups/mg-landingzones/providers/Microsoft.Authorization/policyAssignments/inh-cost-centre" \
  --resource-discovery-mode ReEvaluateCompliance
```

### Bicep: autoshutdown for a dev VM

```bicep
// modules/vm-autoshutdown.bicep: shape only
param vmName string
param location string = resourceGroup().location
param shutdownTime string = '1900' // HHmm
param timeZoneId string = 'GMT Standard Time'
param notifyEmail string = ''

resource vm 'Microsoft.Compute/virtualMachines@2024-07-01' existing = {
  name: vmName
}

resource shutdown 'Microsoft.DevTestLab/schedules@2018-09-15' = {
  name: 'shutdown-computevm-${vmName}' // this exact name pattern is required
  location: location
  properties: {
    status: 'Enabled'
    taskType: 'ComputeVmShutdownTask'
    dailyRecurrence: { time: shutdownTime }
    timeZoneId: timeZoneId
    targetResourceId: vm.id
    notificationSettings: {
      status: empty(notifyEmail) ? 'Disabled' : 'Enabled'
      timeInMinutes: 30
      emailRecipient: notifyEmail
    }
  }
}
```

### Terraform: budget, action group, anomaly alert, tag policy and autoshutdown

```hcl
# modules/cost-guardrails/main.tf: AzureRM 5.x, shape only, check current argument names
variable "subscription_id"   { type = string }   # full resource ID: /subscriptions/<guid>
variable "location"          { type = string }
variable "amount"            { type = number }
variable "start_date"        { type = string }   # "2027-01-01T00:00:00Z"
variable "owner_emails"      { type = list(string) }
variable "finops_emails"     { type = list(string) }
variable "management_group_id" { type = string }
variable "tag_names" {
  type    = list(string)
  default = ["cost-centre", "owner", "env"]
}

resource "azurerm_resource_group" "ops" {
  name     = "rg-cost-ops"
  location = var.location
}

resource "azurerm_monitor_action_group" "cost" {
  name                = "ag-cost"
  resource_group_name = azurerm_resource_group.ops.name
  short_name          = "costalert"

  dynamic "email_receiver" {
    for_each = toset(concat(var.owner_emails, var.finops_emails))
    content {
      name                    = replace(email_receiver.value, "@", "-at-")
      email_address           = email_receiver.value
      use_common_alert_schema = true
    }
  }
}

resource "azurerm_consumption_budget_subscription" "monthly" {
  name            = "budget-monthly"
  subscription_id = var.subscription_id
  amount          = var.amount
  time_grain      = "Monthly"

  time_period {
    start_date = var.start_date
  }

  notification {
    enabled        = true
    threshold      = 80
    operator       = "GreaterThan"
    threshold_type = "Actual"
    contact_emails = concat(var.owner_emails, var.finops_emails)
  }

  notification {
    enabled        = true
    threshold      = 100
    operator       = "GreaterThan"
    threshold_type = "Forecasted"
    contact_groups = [azurerm_monitor_action_group.cost.id]
  }
}

# Cost Management anomaly alert at subscription scope (check the current resource and arguments)
resource "azurerm_cost_anomaly_alert" "daily" {
  name            = "anomaly-daily"
  display_name    = "Daily cost anomaly"
  subscription_id = var.subscription_id
  email_subject   = "Azure cost anomaly detected"
  email_addresses = var.finops_emails
}

# Tag policy: built-in "Inherit a tag from the resource group if missing" (verify the ID)
data "azurerm_policy_definition" "inherit_tag" {
  name = "ea3f2387-9b95-492a-a190-fcdc54f7b070"
}

data "azurerm_policy_definition" "require_rg_tag" {
  name = "96670d01-0a4d-4649-9c89-2d3abc0a5025"
}

resource "azurerm_management_group_policy_assignment" "require_rg" {
  for_each             = toset(var.tag_names)
  name                 = substr("req-rg-${each.key}", 0, 24)
  management_group_id  = var.management_group_id
  policy_definition_id = data.azurerm_policy_definition.require_rg_tag.id
  parameters           = jsonencode({ tagName = { value = each.key } })
}

resource "azurerm_management_group_policy_assignment" "inherit" {
  for_each             = toset(var.tag_names)
  name                 = substr("inh-${each.key}", 0, 24)
  management_group_id  = var.management_group_id
  policy_definition_id = data.azurerm_policy_definition.inherit_tag.id
  location             = var.location
  parameters           = jsonencode({ tagName = { value = each.key } })

  identity {
    type = "SystemAssigned"
  }
}

resource "azurerm_role_assignment" "inherit_tag_contributor" {
  for_each             = azurerm_management_group_policy_assignment.inherit
  scope                = var.management_group_id
  role_definition_name = "Tag Contributor"
  principal_id         = each.value.identity[0].principal_id
}

# Autoshutdown for a dev VM
resource "azurerm_dev_test_global_vm_shutdown_schedule" "dev" {
  for_each              = var.dev_vm_ids
  virtual_machine_id    = each.value
  location              = var.location
  enabled               = true
  daily_recurrence_time = "1900"
  timezone              = "GMT Standard Time"

  notification_settings {
    enabled = false
  }
}

variable "dev_vm_ids" {
  type    = map(string)
  default = {}
}
```

### Resource Graph and KQL: find the orphans

Run these at **management-group scope** in Resource Graph Explorer, or from the CLI with `az graph query -q "<query>" --management-groups mg-landingzones`. Resource Graph returns inventory, not cost. Join the results with a cost export to price them.

**Unattached managed disks:**

```kusto
Resources
| where type =~ 'microsoft.compute/disks'
| where properties.diskState =~ 'Unattached'
| extend sizeGB = toint(properties.diskSizeGB), sku = tostring(sku.name)
| extend created = todatetime(properties.timeCreated)
| project subscriptionId, resourceGroup, name, sku, sizeGB, created,
          owner = tostring(tags['owner']), costCentre = tostring(tags['cost-centre'])
| order by sizeGB desc
```

**Public IPs not associated with anything:**

```kusto
Resources
| where type =~ 'microsoft.network/publicipaddresses'
| where isnull(properties.ipConfiguration) and isnull(properties.natGateway)
| project subscriptionId, resourceGroup, name, sku = tostring(sku.name),
          ip = tostring(properties.ipAddress), owner = tostring(tags['owner'])
```

**Snapshots older than 90 days:**

```kusto
Resources
| where type =~ 'microsoft.compute/snapshots'
| extend created = todatetime(properties.timeCreated)
| where created < ago(90d)
| project subscriptionId, resourceGroup, name, created,
          sizeGB = toint(properties.diskSizeGB), owner = tostring(tags['owner'])
| order by created asc
```

**Empty App Service plans:**

```kusto
Resources
| where type =~ 'microsoft.web/serverfarms'
| where toint(properties.numberOfSites) == 0
| project subscriptionId, resourceGroup, name, sku = tostring(sku.name),
          workers = toint(sku.capacity)
```

**NICs attached to nothing** (free in themselves, but a strong signal that a deleted VM left other orphans behind):

```kusto
Resources
| where type =~ 'microsoft.network/networkinterfaces'
| where isnull(properties.virtualMachine) and isnull(properties.privateEndpoint)
| project subscriptionId, resourceGroup, name
```

**Resources missing the mandatory cost tags:**

```kusto
Resources
| where tags !has 'cost-centre' or tags !has 'owner' or tags !has 'env'
| summarize missing = count() by subscriptionId, type
| order by missing desc
```

**VMs that are stopped but still allocated** (billed for compute):

```kusto
Resources
| where type =~ 'microsoft.compute/virtualmachines'
| extend power = tostring(properties.extended.instanceView.powerState.code)
| where power =~ 'PowerState/stopped'
| project subscriptionId, resourceGroup, name, size = tostring(properties.hardwareProfile.vmSize)
```

**Log Analytics: which tables cost the most** (run this in each workspace):

```kusto
Usage
| where TimeGenerated > ago(30d)
| where IsBillable == true
| summarize IngestedGB = sum(Quantity) / 1024 by DataType, Solution
| order by IngestedGB desc
| take 20
```

**Log Analytics: which resources send the most diagnostic data:**

```kusto
AzureDiagnostics
| where TimeGenerated > ago(7d)
| summarize Records = count(), ApproxMB = sum(estimate_data_size(*)) / 1024 / 1024
    by ResourceProvider, Category, Resource
| order by ApproxMB desc
| take 25
```

### CLI: the weekly hygiene run

```bash
#!/usr/bin/env bash
# weekly-cost-hygiene.sh: shape only. Run from a pipeline with a Reader identity at the MG.
set -euo pipefail
MG="mg-landingzones"

az extension add --name resource-graph --only-show-errors

echo "Unattached disks"
az graph query --management-groups "$MG" --first 1000 -o table -q "
Resources | where type =~ 'microsoft.compute/disks' and properties.diskState =~ 'Unattached'
| project subscriptionId, resourceGroup, name, sku=tostring(sku.name), sizeGB=toint(properties.diskSizeGB)"

echo "Unassociated public IPs"
az graph query --management-groups "$MG" --first 1000 -o table -q "
Resources | where type =~ 'microsoft.network/publicipaddresses'
| where isnull(properties.ipConfiguration) and isnull(properties.natGateway)
| project subscriptionId, resourceGroup, name"

echo "Advisor cost recommendations"
for SUB in $(az account management-group subscription show-sub-under-mg --name "$MG" --query "[].name" -o tsv 2>/dev/null || true); do
  az advisor recommendation list --category Cost --subscription "$SUB" \
    --query "[].{sub:'$SUB', impact:impact, problem:shortDescription.problem, resource:impactedValue}" -o table
done

# Deallocate (not just stop) a dev VM that missed its schedule
# az vm deallocate -g rg-dev-shiptrack -n vm-dev-01 --no-wait
```

> **Try this yourself:** Run the unattached-disks query against your own tenant. Then export last month's amortised cost to a storage account, and join the two on resource ID in a notebook or in Fabric. The first time you see "£X a month for disks attached to nothing", tag hygiene stops being a nice-to-have.

### Guardrails checklist

- [ ] Every subscription is vended with a **budget** (50%, 80% actual; 100% forecasted) and an **anomaly alert**, wired to an **action group**.
- [ ] **Tag policy** is at the landing-zones management group: deny on resource groups, modify-inherit onto resources, with **remediation** run and coverage tracked.
- [ ] A weekly **Resource Graph hygiene report** (orphaned disks, public IPs, snapshots, empty plans, stopped-but-allocated VMs) goes to owners, with a 30-day delete rule.
- [ ] Non-production VMs have **autoshutdown** or tag-driven start/stop that **deallocates**.
- [ ] Every new workload's architecture decision record includes a **data-transfer estimate**: inter-region, internet egress, NAT, firewall and Private Link volumes.
- [ ] **Diagnostic settings** are scoped to queried categories. High-volume logs use DCR transformations or cheaper table plans. Security workspaces have no daily cap.
- [ ] **Commitments** are sized on a measured floor: reservations for stable SKUs, a savings plan for the flexible floor, and **Hybrid Benefit** wherever licences allow. Utilisation is reviewed monthly.
- [ ] Storage redundancy **matches the data's value**: no GZRS for scratch data.
- [ ] Infrastructure PRs show an **estimated cost delta**, and changes above a threshold need a FinOps reviewer.
- [ ] Amortised cost **showback** by `cost-centre` goes to every team each month (see [EA track](#ea-finops)).

## War stories

> **War story:** *The NAT Gateway that paid twice.* A platform team moved an AKS cluster to private subnets with a NAT Gateway, which was exactly right after the default outbound access retirement. Within a month, the NAT processing meter was larger than the cluster's node cost. The cause: every scale-out pulled several gigabytes of public base images, and a log shipper sent unfiltered stdout to a SaaS tool. Both flows paid NAT processing *and* internet egress. **Fix:** a Premium Azure Container Registry with a private endpoint and cached base images, plus DCR-style filtering at the shipper. The NAT meter dropped by an order of magnitude. **Lesson:** NAT Gateway is a meter on *all* your internet-bound bytes, so design to send fewer of them.

> **War story:** *The reservation that reserved the past.* A team bought 3-year reservations for a VM family in month 1 of a modernisation programme. By month 9, half the workloads had moved to App Service and containers. The reservations kept being charged for VMs that no longer existed, and utilisation fell well below half. **Fix:** exchange what the current policy allows, and use a compute **savings plan** for the moving floor in future. **Lesson:** commit to what you *will* run, not what you *do* run. Ask the architecture roadmap before the invoice.

> **War story:** *The tag policy that tagged nothing.* An organisation proudly assigned "Inherit a tag from the resource group" across its tenant, and showback coverage stayed at 40%. Nobody had run a **remediation task**, so the modify effect only touched resources created or updated after assignment. Half the estate was old, and stayed untagged. **Lesson:** a modify or deployIfNotExists policy is half a control until remediation has run. Put "run remediation" in the same pipeline as the assignment.

## Interview corner

**1. Your bill jumped after you enabled zone redundancy. What's the likely cause?**
Probably not the zones. Since May 2024, data transfer between availability zones isn't billed, for private or public IPs. Look for inter-region transfer, internet egress, NAT and firewall processing, log ingestion, or more instances added to meet zone-redundancy minimums. The last of these is a real cost, but it's compute, not transfer. More in the [Tier 2 bank](#az-interview-tier2).

**2. Reservation or savings plan?**
Use a reservation for a stable SKU and region; it's the deepest discount, and it's applied first. Use a savings plan for a stable *spend* that moves across compute services and regions. Neither covers licences, so add Azure Hybrid Benefit where you have eligible licences. Many estates use all three. See the [Tier 1 bank](#az-interview-tier1).

**3. How do you stop a dev subscription overspending?**
You can't *stop* it with a budget alone, because budgets notify. Vend each sandbox with a budget whose forecasted threshold calls an action group that runs automation to deallocate VMs and scale down plans. Add autoshutdown by policy, cheaper SKUs through IaC parameters, an `expires-on` tag, and a weekly orphan report. Pair cost alerts with fast resource-metric alerts, because cost data lags.

**4. Design the cost architecture for a new multi-region platform.**
Start with data gravity: compute lives with the data, and only aggregates cross regions. Make zone redundancy the default (inter-AZ is free) and match geo-redundancy to the data's value. Put an explicit egress design in place: edge caching, private paths to PaaS, and NAT only for genuine internet traffic. Scope logging to what's queried. Vend budgets, anomaly alerts and tag policy with every subscription. Size commitments after 60–90 days. Show the cost delta in every infrastructure PR. Tie it to unit economics through the FinOps operating model. The scenario version is in the [Tier 3 bank](#az-interview-tier3), and the System Design track has a capacity-and-FinOps exercise in [Q48](#sd-interview-tier3/h-q48-do-the-capacity-planning-and-finops-for-pulsestream-at-100m-dau-where-does-the-money-go-and-how-do-you-control-it).

**5. Security insists on private endpoints and firewall inspection everywhere. Finance says networking is too expensive. What do you do?**
Separate the *control* from the *volume*. Keep private endpoints, which are a security default and cheap per endpoint. Then reduce the bytes flowing through processing meters: co-locate workloads, stop full extracts, cache, and filter logs. Review firewall hairpinning for bulk, trusted, same-tier flows with security, as an ADR, not as a quiet change. Make the trade-off visible in pounds per month, and let the risk owner decide.

## Key takeaways

- **£135K of AetherCorp's £180K overrun was networking.** Data transfer and processing meters are architecture decisions, so put them in the ADR.
- **Inter-AZ transfer has been free since May 2024.** Inter-region transfer and internet egress are not. NAT Gateway, Azure Firewall and Private Link add **processing** meters on top. Check the current pricing.
- **Commitments:** reservations (specific, deepest, applied first), savings plans (flexible hourly spend) and Hybrid Benefit (licences, which stack with both).
- **The cheapest resource is the one that isn't running.** Use autoshutdown that *deallocates*, scale-to-zero, serverless tiers, and Spot for interruptible work.
- **Budgets notify; they don't stop.** Wire them to action groups and automation, and add anomaly alerts for early warning.
- **Tag policy is deny plus modify plus remediation.** Without remediation, it tags nothing that already exists.
- **Resource Graph finds orphans across the tenant in seconds.** Make the weekly hygiene report boring and automatic.
- **This chapter is the how; [the FinOps chapter](#ea-finops) is the operating model.** Unit economics decides whether a bill is "high".

## Sources

- Microsoft Learn: Decide between a savings plan and a reservation. https://learn.microsoft.com/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation
- Azure Updates: inter-availability-zone data transfer pricing (May 2024). https://azure.microsoft.com/updates/update-on-interavailability-zone-data-transfer-pricing
- Azure bandwidth (data transfer) pricing. https://azure.microsoft.com/pricing/details/data-transfers/
- Microsoft Learn: Default outbound access in Azure. https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access
- Microsoft Learn: Azure Hybrid Benefit. https://learn.microsoft.com/azure/virtual-machines/windows/hybrid-use-benefit-licensing
- Microsoft Learn: Cost Management and Billing documentation (budgets, anomaly alerts, exports). https://learn.microsoft.com/azure/cost-management-billing/
- Microsoft Learn: Azure Resource Graph documentation. https://learn.microsoft.com/azure/governance/resource-graph/
- Microsoft Learn: Azure Policy documentation (modify effect, remediation). https://learn.microsoft.com/azure/governance/policy/
- Microsoft Learn: Azure Monitor Logs cost calculations and options. https://learn.microsoft.com/azure/azure-monitor/logs/cost-logs
- Microsoft Learn: Well-Architected Framework, Cost Optimization pillar. https://learn.microsoft.com/azure/well-architected/cost-optimization/
- Microsoft Learn: Cloud Adoption Framework. https://learn.microsoft.com/azure/cloud-adoption-framework/
- Microsoft Learn: Azure Architecture Center. https://learn.microsoft.com/azure/architecture/
- Microsoft Learn: Exam AZ-305 study guide. https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Bicep documentation. https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider. https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
- FinOps Foundation: FinOps Framework. https://www.finops.org/framework/
