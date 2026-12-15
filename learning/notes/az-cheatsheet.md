---
title: AZ-305 architecture decision cheat sheet
track: Azure Infrastructure
date: 2026-12-02
summary: Every AZ-305 infrastructure decision on one page, as "if the requirement says X, choose Y, and why Z fails" tables, with decision trees, a retirement watchlist, hedged limits, a naming and tagging standard and rules of thumb.
---

## In short

This page is the whole Azure Infrastructure track compressed into decisions. Use it the night before AZ-305, before a design review, or when someone at AetherCorp asks "which one?" in a meeting and you have thirty seconds.

Every table follows the same shape: **if the requirement says X → choose Y → and here's why the tempting alternative Z fails.** That's the shape of almost every AZ-305 question, and of most real design arguments. The chapters explain the mechanisms; this page assumes you've read them, or will.

Three warnings before you start:

- **Requirement words decide everything.** "Least administrative effort", "minimise cost", "must not traverse the internet" and "on-premises clients" each point to a different answer for the same workload.
- **Dates and limits move.** Retirements and service limits below were checked in December 2026. Anything marked "check current limits" or "check the current docs" is from general knowledge, not a fresh check. Verify before you build.
- **Amounts are illustrative.** No prices appear here except where the rule itself is a pricing fact, such as "inter-zone data transfer is free".

Where each section is taught in depth: identity and governance in [Ch 1](#az-hierarchy-alz) and [Ch 2](#az-governance-policy); networking and hybrid in [Ch 3](#az-hub-spoke); private endpoints in [Ch 4](#az-private-endpoints-dns); load balancing in [Ch 5](#az-load-balancing); infrastructure as code in [Ch 6](#az-iac); storage redundancy and BCDR in [Ch 7](#az-bcdr); cost in [Ch 8](#az-cost); operations and hybrid in [Ch 9](#az-ops-hybrid). To test yourself afterwards, use the [Tier 1](#az-interview-tier1), [Tier 2](#az-interview-tier2) and [Tier 3](#az-interview-tier3) interview banks.

## How to read an AZ-305 requirement

Most wrong answers come from reading the service names before the requirement. Do it the other way round:

```mermaid
flowchart LR
  r["Read the scenario<br/>ignore the options"]
  u["Underline the requirement words<br/>cost, effort, zone, region,<br/>on-premises, internet, compliance"]
  m["Map each word to<br/>a constraint"]
  e["Eliminate options that<br/>break any constraint"]
  t["Of the rest, pick the one with<br/>least effort or least cost,<br/>whichever the question asked"]
  c["Check for a retired SKU<br/>or a known limit trap"]
  r --> u
  u --> m
  m --> e
  e --> t
  t --> c
```

The requirement words that change the answer most often:

| If the requirement says… | It usually means… | And it usually rules out… |
|---|---|---|
| "Least administrative effort" | The most managed option: PaaS over IaaS, built-in over custom, policy over scripts | VMs you patch, custom scripts, self-managed NVAs |
| "Minimise cost" | The cheapest option that still meets every other requirement | Premium SKUs, a second region, anything "just in case" |
| "Must not traverse the public internet" | Private endpoints, ExpressRoute, Private Link origins | Service endpoints for on-premises clients, a public endpoint with a firewall rule, site-to-site VPN (it runs over the internet, encrypted) |
| "On-premises clients must resolve…" | Private DNS zones plus DNS Private Resolver inbound endpoint plus conditional forwarders | Hosts files, custom DNS VMs where a managed resolver fits, service endpoints |
| "Survive a datacentre failure" | Availability zones: zone-redundant or zonal across zones | Availability sets alone (they protect against rack failure, not datacentre failure), LRS |
| "Survive a regional outage" | A second region: GRS or GZRS, Site Recovery, failover groups, Front Door or Traffic Manager | Zone redundancy alone |
| "Global users, HTTP" | Front Door | Traffic Manager (no layer 7 features) and Application Gateway (regional) |
| "Any protocol, global" | Traffic Manager, or a cross-region Load Balancer for layer 4 (check the current docs) | Front Door (HTTP and HTTPS only) |
| "Apply to all current and future subscriptions" | Assignment at a management group | Assignment per subscription, Blueprints (retiring) |
| "Prevent" | `deny` effect, locks, deployment stack deny settings | `audit` (it only reports) |
| "Automatically configure" or "remediate" | `deployIfNotExists` or `modify`, with a remediation task for existing resources | `deny` (it blocks, it doesn't fix) |

> **AZ-305 exam tip:** When two options both meet the requirement, the exam wants the one that's **more managed** if it asked about effort, and the one that's **cheaper** if it asked about cost. If it asked about neither, prefer the managed one.

## Identity and governance

Where you assign something matters as much as what you assign. Policy and RBAC both inherit downwards, so the right scope is the highest one where the rule is true for everything below:

```mermaid
flowchart TB
  root["Tenant root group<br/>almost nothing here"]
  int["Intermediate root<br/>security baseline, allowed regions,<br/>deny public blob access"]
  plat["Platform<br/>platform team roles"]
  lz["Landing zones<br/>tagging, diagnostics,<br/>deny public IPs on NICs"]
  corp["Corp<br/>deny public network access<br/>on PaaS, private DNS records"]
  online["Online<br/>allow approved front doors only"]
  sub["Subscription<br/>team Contributor via PIM, budget"]
  rg["Resource group<br/>CanNotDelete lock on production data"]
  root --> int
  int --> plat
  int --> lz
  lz --> corp
  lz --> online
  corp --> sub
  sub --> rg
```

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Separate billing, quotas and access for each workload and environment | **One subscription per workload per environment**, under management groups | Resource groups share one subscription's limits and invoice; tags alone can be missed and don't separate quotas |
| Apply rules to every current and future subscription | **Azure Policy initiative assigned at a management group** | Per-subscription assignment misses new subscriptions; Blueprints are retiring (final date 2027-01-31) |
| Stop non-compliant resources being created | **`deny` effect** | `audit` only records non-compliance after the fact |
| Stop a specific action, such as deleting a resource, while allowing other changes | **`denyAction` effect**, a `CanNotDelete` lock, or a deployment stack with `denyDelete` | `deny` evaluates create and update requests, not deletes; RBAC changes affect everything the role can do |
| Add or correct tags automatically, including on existing resources | **`modify` effect** with a remediation task | `append` can't fix existing resources the same way; `deny` just blocks and annoys engineers |
| Ensure every resource sends diagnostics to Log Analytics | **`deployIfNotExists`** with a managed identity and a remediation task | `auditIfNotExists` only reports; scripts drift and miss new resources |
| Report non-compliance without blocking anyone, during a rollout | **`audit`** or **`auditIfNotExists`**, then switch to `deny` later | Starting with `deny` breaks pipelines you didn't know about |
| Put VNets into network groups dynamically for Virtual Network Manager | **`addToNetworkGroup` effect** | There's no "addToNetworkSecurityGroup" effect; NSGs are managed through Virtual Network Manager security admin rules |
| Replace Azure Blueprints | **Template specs** for versioned artefacts plus **deployment stacks** for assignment, lifecycle and locks | Keeping Blueprints: no new assignments since 2026-10-31, no assignment edits from 2026-12-31, API off on 2027-01-31 |
| Protect platform resources from deletion even by subscription Owners | **Deployment stack with `denySettings.mode` of `denyDelete` or `denyWriteAndDelete`**, with excluded principals for the platform pipeline | Locks can be removed by any Owner; RBAC alone can't stop an Owner |
| Admins need powerful roles occasionally | **PIM eligible assignments** with approval, MFA and a time limit | Permanent Owner assignments are always-on blast radius |
| Least privilege for a recurring task | **A custom role** with only the needed actions, assignable at a management group | Contributor grants far more than the task needs |
| Apps need to call Azure services without secrets | **Managed identity** with an RBAC role on the target | Connection strings and keys leak and need rotation |
| Pipelines need to deploy without stored secrets | **Workload identity federation (OIDC)** on a user-assigned identity or app registration | Client secrets in pipeline variables expire, leak and get copied |
| New Key Vaults should use Azure RBAC | **Azure RBAC**, the default for new vaults on control-plane API 2026-02-01 or later | Access policies are a separate permission model you must set explicitly, and they don't inherit |
| Keep an audit trail of control-plane changes beyond the default retention | **Diagnostic settings exporting the Activity log** to Log Analytics or storage, deployed by policy | The Activity log on its own keeps a limited window (about 90 days; check the current docs) |
| A team needs to experiment freely without touching production | **Sandbox management group** with budgets, no hub connectivity and looser policy | A shared "dev" resource group in a production subscription |

The lifecycle of a resource under policy, which explains why `deny` and `deployIfNotExists` behave so differently:

```mermaid
stateDiagram-v2
  state "Request reaches Resource Manager" as Req
  state "Denied, never created" as Denied
  state "Created" as Created
  state "Compliant" as Compliant
  state "Non-compliant" as NonCompliant
  state "Remediated" as Remediated
  state "Exempt" as Exempt
  [*] --> Req
  Req --> Denied: deny matches
  Req --> Created: modify or append applied, then allowed
  Created --> Compliant: evaluation passes
  Created --> NonCompliant: audit or AINE finds a gap
  Created --> Remediated: DINE deploys the missing piece after creation
  NonCompliant --> Remediated: remediation task
  NonCompliant --> Exempt: exemption with an expiry date
  Remediated --> Compliant
  Compliant --> NonCompliant: definition changes or drift
```

The 11 Azure Policy effects, in one table:

| Effect | What it does | Typical use |
|---|---|---|
| `disabled` | Turns the definition off for this assignment | Testing, or a parameterised on-off switch |
| `append` | Adds fields to the request | Legacy tag and setting additions; prefer `modify` |
| `modify` | Adds, replaces or removes tags and some properties, with remediation | Tag inheritance, enforcing a setting |
| `deny` | Blocks the create or update request | Public access, disallowed SKUs and regions |
| `audit` | Logs a non-compliance event | Rolling out a rule safely |
| `manual` | Lets a person attest compliance | Controls Azure can't see, such as a process |
| `auditIfNotExists` | Audits when a related resource is missing | "Diagnostic settings should exist" |
| `deployIfNotExists` | Deploys the missing related resource | Diagnostic settings, private DNS zone groups, backup |
| `denyAction` | Blocks a specific action, currently delete | Protecting critical resources from deletion |
| `addToNetworkGroup` | Adds a VNet to a Virtual Network Manager network group | Dynamic connectivity and security admin groups |
| `mutate` | Changes requests in Kubernetes mode | Kubernetes admission changes, covered in the [Kubernetes and AKS track](#k8s-story) |

> **Watch out!** Evaluation order matters: `disabled` first, then `append` and `modify`, then `deny`, `audit` and `manual`, with `auditIfNotExists` and `deployIfNotExists` running only after the resource provider succeeds, and `denyAction` last. So a `modify` that adds a tag runs *before* a `deny` that requires it, and the request passes. That's the design, not a bug.

## Networking: topology, segmentation and egress

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Shared firewall, gateways and DNS for many workloads in one or two regions | **Customer-managed hub-and-spoke** | A full mesh of peerings has no central inspection and grows with the square of the VNet count |
| Spoke-to-spoke traffic must be inspected | **Azure Firewall or an NVA in the hub, with UDRs in each spoke** | Peering is not transitive; spokes can't reach each other through the hub without routing |
| Many branches, several hub regions, any-to-any transit with central security | **Virtual WAN with routing intent** | A hand-built hub per region needs complex UDRs and gateway transit design |
| Consistent connectivity and security rules across hundreds of VNets | **Azure Virtual Network Manager**, with network groups populated by `addToNetworkGroup` policy | Per-VNet NSGs and peerings drift |
| VMs need outbound internet with a predictable IP and plenty of SNAT ports | **NAT Gateway** on the subnet, or egress through Azure Firewall when you also need filtering | Default outbound access: new VNets now default to private subnets, and the implicit IP was never stable |
| Filter outbound traffic by domain name | **Azure Firewall Standard or Premium** with application rules | NSGs only understand IP addresses, ports and service tags |
| TLS inspection, signature-based IDPS or URL filtering | **Azure Firewall Premium** | Standard has no TLS inspection or signature IDPS |
| A small site with low throughput needs a managed firewall | **Azure Firewall Basic** (about 250 Mbps, threat intelligence in alert mode only) | Standard is overkill and costs more |
| Admins need RDP or SSH to VMs with no public IPs | **Azure Bastion**, plus just-in-time access | A public IP on a jump box is an internet-facing attack surface |
| Subnet-level allow and deny between tiers | **NSGs with application security groups** | A firewall hop for every east-west packet inside one spoke adds cost and latency without adding much |
| Spokes overlap with on-premises ranges | **Re-address from an IP plan**; NAT only as a temporary bridge | Overlapping ranges can't be peered or routed cleanly |
| Private name resolution for VMs across VNets | **Private DNS zone linked to the VNets**, with auto-registration where useful | Custom DNS VMs are something else to patch and make highly available |

> 🔗 **Workload deep dive:** How one service gets its data stores off the internet is in [Services · Ch 10 · Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet). The table below is the platform decision every such service relies on.

## Private endpoints vs service endpoints

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| On-premises or peered-VNet clients must reach a PaaS service privately | **Private endpoint** plus private DNS zone plus DNS Private Resolver | Service endpoints only work from the subnet they're enabled on, not from on-premises or other VNets |
| Block all public access to the PaaS resource | **Private endpoint with public network access disabled** | A service endpoint leaves the public endpoint in place, restricted by firewall rules |
| Prevent data exfiltration to *other* customers' storage accounts | **Private endpoint** (it maps to one specific resource) | A service endpoint opens the path to the whole service; you need service endpoint policies to narrow it |
| Cheap, quick improvement for traffic from one subnet to a service, no DNS changes | **Service endpoint** | Private endpoints have an hourly and per-GB charge and need DNS design |
| Expose your own service to other tenants privately | **Private Link service** behind a Standard Load Balancer | VNet peering across tenants exposes far more than one service |
| The firewall must inspect traffic to private endpoints | **UDR at least as broad as the VNet prefix**, with `privateEndpointNetworkPolicies` set to enable route tables | A 0.0.0.0/0 route doesn't override the private endpoint's /32 system route |
| Every new private endpoint must get its DNS record automatically | **`deployIfNotExists` policy** that creates the private DNS zone group in the hub's zone | Manual records get forgotten; zones per spoke split the answer |

The decision as a tree:

```mermaid
flowchart TB
  q1{"Do clients outside the subnet<br/>need it, on-premises or peered?"}
  q2{"Must the public endpoint<br/>be switched off entirely?"}
  q3{"Is exfiltration to other<br/>tenants' resources a concern?"}
  q4{"Is it your own service<br/>offered to other tenants?"}
  pe["Private Endpoint<br/>plus Private DNS zone"]
  se["Service endpoint<br/>plus resource firewall"]
  pls["Private Link service<br/>behind a Standard Load Balancer"]
  dns["Then design hub DNS<br/>and the Azure DNS Private Resolver"]
  q4 -->|"yes"| pls
  q4 -->|"no"| q1
  q1 -->|"yes"| pe
  q1 -->|"no"| q2
  q2 -->|"yes"| pe
  q2 -->|"no"| q3
  q3 -->|"yes"| pe
  q3 -->|"no"| se
  pe --> dns
```

> **Watch out!** The private DNS zone must be linked to the VNet where **resolution happens**, not just where the endpoint lives. In a hub-and-spoke, that's usually one set of zones linked to the hub (where the resolver is), with spokes using the hub's DNS. Zones created per spoke by the portal's default checkbox are the most common cause of "works in one spoke, fails in the next".

## Hybrid connectivity

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Connect a site quickly and cheaply, encrypted, moderate bandwidth | **Site-to-site VPN Gateway**, active-active, zone-redundant SKU | ExpressRoute takes weeks of provider work and costs more |
| Private connection that doesn't use the internet, predictable latency, high bandwidth | **ExpressRoute** private peering | A VPN still runs over the internet, so latency and throughput vary |
| ExpressRoute must survive a peering-location failure | **Two circuits in different peering locations**, or **ExpressRoute Metro** (dual edge sites in one metro) | One circuit has two links but one location |
| Cheap backup for ExpressRoute | **Site-to-site VPN as a failover path** on the same gateway design | A second ExpressRoute circuit may be more than the business case needs |
| Encrypt traffic over ExpressRoute | **IPsec VPN over ExpressRoute private peering**, or MACsec on ExpressRoute Direct (check the current docs) | ExpressRoute is private, but it isn't encrypted by default |
| Connect two on-premises sites through Microsoft's backbone | **ExpressRoute Global Reach** | Transit between two circuits through a VNet gateway isn't supported natively; without Global Reach you'd need Virtual WAN or NVAs (check the current docs) |
| Lowest latency from on-premises to VMs, bypassing the gateway in the data path | **ExpressRoute FastPath** (GA in all public regions; for private endpoints it's limited GA on ExpressRoute Direct only) | Standard gateway routing adds a hop |
| Dozens of branches with SD-WAN, any-to-any, plus user VPN | **Virtual WAN** | A VPN Gateway per hub doesn't scale to many branches gracefully |
| Individual remote users | **Point-to-site VPN** with Entra ID authentication | Site-to-site needs a device at each location |
| Govern and patch on-premises servers with Azure tools | **Azure Arc-enabled servers** | Connectivity alone doesn't put servers under Azure Policy, RBAC or Update Manager |

The same decision as a tree:

```mermaid
flowchart TB
  q1{"How many sites and regions?"}
  q2{"Must traffic avoid<br/>the public internet?"}
  q3{"Need encryption<br/>end to end?"}
  q4{"Is a single location<br/>an acceptable risk?"}
  vwan["Virtual WAN<br/>with routing intent"]
  vpn["VPN Gateway<br/>site-to-site, active-active"]
  er["ExpressRoute<br/>private peering"]
  erenc["ExpressRoute plus<br/>IPsec VPN over it"]
  erha["Two ExpressRoute circuits<br/>or Metro, plus VPN backup"]
  q1 -->|"many branches or hub regions"| vwan
  q1 -->|"one or two datacentres"| q2
  q2 -->|"no"| vpn
  q2 -->|"yes"| q3
  q3 -->|"yes"| erenc
  q3 -->|"no"| q4
  q4 -->|"yes"| er
  q4 -->|"no"| erha
```

> **AZ-305 exam tip:** "Must not traverse the internet" eliminates site-to-site VPN, even though it's encrypted. "Must be encrypted" doesn't eliminate ExpressRoute, but it means adding IPsec or MACsec on top. Read both words.

## Load balancing

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Global HTTP or HTTPS, users worldwide, caching, WAF, fast failover between regions | **Front Door Standard or Premium** | Traffic Manager has no layer 7 features and fails over at DNS speed; Application Gateway is regional |
| Front Door must reach origins with no public endpoint | **Front Door Premium with Private Link origins** | Standard needs publicly reachable origins |
| Global routing for non-HTTP protocols | **Traffic Manager** (DNS-based), or a cross-region Load Balancer for layer 4 with a static IP (check the current docs) | Front Door only handles HTTP and HTTPS |
| Regional layer 7: path-based routing, TLS termination, WAF, private or internal apps | **Application Gateway v2** | v1 retired on 2026-04-28; Load Balancer can't read URLs |
| Ingress for AKS with layer 7 routing | **Application Gateway for Containers** (its WAF supports DRS 2.1 only) or an in-cluster ingress; details in the [Kubernetes and AKS track](#k8s-story) | Application Gateway v2 in front of every cluster can be heavier to operate |
| Regional layer 4 TCP or UDP, internal or public, very high throughput | **Standard Load Balancer** | Basic Load Balancer retired on 2025-09-30 |
| Highly available NVAs in the hub | **Internal Standard Load Balancer with HA ports** | Routing to one NVA IP is a single point of failure |
| An API catalogue with keys, quotas, transformation and developer portal | **API Management**, often behind Front Door or Application Gateway | A load balancer doesn't do API products or policies |
| Static content worldwide | **Front Door with a private storage origin** | CDN Standard from Microsoft (classic) retires 2027-09-30 and takes no new profiles |
| WAF at the edge *and* in the region | **One WAF layer, at the edge**, unless a regional layer has a specific reason (internal-only apps, a different rule set) | Two WAFs double the tuning, the false positives and the cost |

```mermaid
flowchart TB
  q1{"Is the traffic HTTP or HTTPS?"}
  q2{"Are users or origins<br/>in more than one region?"}
  q3{"Global, non-HTTP?"}
  q4{"Do you need URL routing,<br/>TLS offload or WAF?"}
  q5{"Running on Kubernetes?"}
  fd["Front Door<br/>Standard or Premium"]
  agw["Application Gateway v2<br/>with WAF if needed"]
  agc["Application Gateway<br/>for Containers"]
  tm["Traffic Manager<br/>DNS-based"]
  lb["Standard Load Balancer<br/>public or internal"]
  q1 -->|"yes"| q2
  q1 -->|"no"| q3
  q2 -->|"yes"| fd
  q2 -->|"no, one region"| q4
  q4 -->|"yes"| q5
  q4 -->|"no"| lb
  q5 -->|"yes"| agc
  q5 -->|"no"| agw
  q3 -->|"yes"| tm
  q3 -->|"no, regional"| lb
```

> 🔗 **Workload deep dive:** L4 vs L7, algorithms, health checks and draining are explained in [System Design · Ch 2 · L4 vs L7: what the balancer can see](#sd-load-balancing/h-l4-vs-l7-what-the-balancer-can-see) and [System Design · Ch 1 · Traffic Manager vs Front Door](#sd-networking/h-traffic-manager-vs-front-door). This track adds where each balancer lives in a landing zone and which ones are retired.

## Storage redundancy

The six options, from the Azure Storage redundancy documentation (checked December 2026):

| Option | Copies and placement | Designed durability (per year) | Survives | Read from the secondary? |
|---|---|---|---|---|
| **LRS** | 3 copies in one datacentre | 11 nines | A disk or rack failure | No |
| **ZRS** | 3 or more copies across availability zones in the primary region | 12 nines | A zone (datacentre) failure | No |
| **GRS** | LRS in the primary, plus async LRS in the paired region | 16 nines | A regional disaster, after failover | No |
| **RA-GRS** | As GRS, with read access to the secondary | 16 nines | A regional disaster; reads continue | Yes, read SLA 99.99% |
| **GZRS** | ZRS in the primary, plus async LRS in the secondary | 16 nines | A zone failure without failover, and a regional disaster after failover | No |
| **RA-GZRS** | As GZRS, with read access to the secondary | 16 nines | Both, with reads continuing | Yes, read SLA 99.99% |

```mermaid
flowchart LR
  q1{"Must it survive<br/>a zone failure?"}
  q2{"Must it survive<br/>a regional disaster?"}
  q3{"Must reads continue<br/>during a regional outage?"}
  q4{"Must it survive<br/>a regional disaster?"}
  lrs["LRS<br/>cheapest, one datacentre"]
  zrs["ZRS<br/>zone-redundant"]
  grs["GRS or RA-GRS<br/>paired region"]
  gzrs["GZRS<br/>zones plus paired region"]
  ragzrs["RA-GZRS<br/>zones, paired region, readable"]
  q1 -->|"no"| q4
  q4 -->|"no"| lrs
  q4 -->|"yes"| grs
  q1 -->|"yes"| q2
  q2 -->|"no"| zrs
  q2 -->|"yes"| q3
  q3 -->|"no"| gzrs
  q3 -->|"yes"| ragzrs
```

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Cheapest storage for re-creatable data | **LRS** | Anything else pays for copies you don't need |
| Highly available within a region, synchronous, no data loss on zone failure | **ZRS** | LRS lives in one datacentre; GRS replication is asynchronous |
| Regional DR for blobs, with reads possible during an outage | **RA-GZRS** (or RA-GRS where zones aren't needed) | Plain GRS or GZRS needs a failover before the secondary is readable |
| A block-blob RPO of 15 minutes or less across regions | **Geo priority replication** on a geo-redundant account | Standard geo replication is asynchronous with no guaranteed RPO of that size (check the current docs) |
| Azure Files with regional DR | **GRS or GZRS** | Azure Files doesn't support RA-GRS or RA-GZRS |
| Archive tier for long retention | **LRS, GRS or RA-GRS** | The archive tier doesn't support ZRS, GZRS or RA-GZRS |
| Data must not be altered or deleted for a retention period | **Immutable storage**: time-based retention or legal hold | Soft delete and versioning can be turned off by an admin |
| Recover from accidental blob deletion or overwrite | **Soft delete, versioning and point-in-time restore** for block blobs | Geo-replication copies the deletion too |
| Analytics with folders and POSIX-style permissions | **Data Lake Storage Gen2** (hierarchical namespace) | A flat blob namespace makes renames and ACLs expensive |
| High-performance NFS or SMB file shares for enterprise apps | **Azure NetApp Files** or Azure Files premium (check the current docs for protocol support) | Standard Azure Files may not meet the latency target |
| Move cold data to cheaper tiers automatically | **Lifecycle management policies** | Manual tiering never happens |

> **Watch out!** Replication is not backup. GRS faithfully copies a ransomware encryption or an accidental delete to the secondary. Use soft delete, versioning, immutability or Azure Backup for blobs as well.

## Compute

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Lift and shift Windows or Linux servers with minimal change | **Virtual Machines** or **Virtual Machine Scale Sets**, assessed with Azure Catalyst (formerly Azure Migrate) | Re-platforming to PaaS is a project, not a lift and shift |
| Web app or API, least administrative effort | **App Service** | VMs need patching; AKS needs a platform team |
| Event-driven, short-running code that scales to zero | **Azure Functions** (Flex Consumption where VNet integration matters; check the current plan features) | An always-on App Service plan pays for idle time |
| Containerised microservices without operating Kubernetes | **Container Apps** | AKS gives you control you then have to run |
| Full Kubernetes API, custom operators, fine-grained node control | **AKS**, covered in the [Kubernetes and AKS track](#k8s-story) | Container Apps hides the Kubernetes API |
| Large-scale parallel or HPC batch jobs | **Azure Batch** | Hand-built VM pools need their own scheduler |
| Interruptible work at the lowest price | **Spot VMs** | Pay-as-you-go pays full price for work that can wait |
| Virtual desktops for staff | **Azure Virtual Desktop** | VMs with RDP over the internet are an attack surface |
| Hardware isolation for compliance or licensing | **Azure Dedicated Host** | Shared hosts don't meet physical isolation requirements |
| Survive a zone failure for VMs | **VMs or scale sets spread across availability zones**, behind a Standard Load Balancer | An availability set protects against rack failures inside one datacentre only |
| Static website or single-page app | **Static Web Apps** or **Storage plus Front Door** | A VM or App Service plan for static files is waste |

> 🔗 **Workload deep dive:** The full comparison of App Service, Functions, Container Apps and AKS for a service is in [Services · Ch 8 · The giant comparison table](#services-compute/h-the-giant-comparison-table). This page adds only the infrastructure triggers.

## Data

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| New relational app, least administration | **Azure SQL Database** | SQL Server on a VM means patching, backups and HA are yours |
| Intermittent, unpredictable usage on a single database | **Azure SQL Database serverless** | Provisioned compute pays for idle hours |
| Very large databases, fast scale and fast restores | **Azure SQL Database Hyperscale** | General Purpose has lower size limits (check current limits) |
| Migrate SQL Server needing instance features: SQL Agent, cross-database queries, CLR, linked servers | **Azure SQL Managed Instance** | Azure SQL Database is scoped to a single database and lacks several instance features |
| Needs OS access, an unsupported feature or a specific SQL Server version | **SQL Server on Azure VMs** | PaaS options don't give OS access |
| Regional failover for Azure SQL with a stable connection string | **Failover groups** with the read-write listener | Active geo-replication alone requires the app to change endpoints |
| Globally distributed, low-latency reads and writes, flexible schema | **Cosmos DB** with multi-region writes where conflicts are acceptable | A single-region relational database can't give local writes everywhere |
| Open-source relational engine | **Azure Database for PostgreSQL flexible server** or MySQL flexible server | Self-managed engines on VMs |
| Orchestrated data movement and ETL from many sources | **Azure Data Factory** (or Fabric Data Factory; check the current positioning) | Custom scripts on VMs |
| Large-scale analytics on a lake | **Data Lake Storage Gen2** with Databricks, Synapse or Fabric (check the current product positioning) | An OLTP database for analytics |
| A cache in front of the database | **Azure Managed Redis** (check the current docs for older Azure Cache for Redis tiers) | Hitting the database for every read |
| Private access to any of these from on-premises | **Private endpoint plus hub DNS**, as in the private endpoints section | Public endpoints with IP firewall rules |

> 🔗 **Workload deep dive:** Cosmos DB multi-region writes, conflict resolution and SQL failover groups at the application level are in [System Design · Ch 11 · Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution) and [System Design · Ch 11 · Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups).

## Business continuity and disaster recovery

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Restore files, VMs or databases after deletion, corruption or ransomware | **Azure Backup** to a Recovery Services vault or Backup vault, with soft delete, immutable vault and multi-user authorisation | Site Recovery replicates corruption too; it isn't a backup |
| Fail VMs over to another region with an RTO of minutes to hours | **Azure Site Recovery** with recovery plans | Restoring from backup takes longer and loses more data |
| Prove DR works without touching production | **Site Recovery test failover into an isolated VNet** | Failing over production for a drill risks a real outage |
| Restore backups in the secondary region during a regional outage | **GRS vault with cross-region restore** | An LRS or ZRS vault has no secondary copy |
| VM backups more often than daily | **Enhanced backup policy** (hourly options) | Standard policy is daily |
| Protect backups from a malicious admin | **Immutable vault plus multi-user authorisation plus soft delete** | An admin with vault rights could otherwise delete backups |
| Survive a datacentre failure with no data loss | **Zone-redundant services** (ZRS storage, zone-redundant SQL, zone-spread VMs) | Single-zone deployments fail with their datacentre |
| Survive a regional outage, RPO of minutes | **Async geo-replication**: GZRS, SQL failover groups, Cosmos DB multi-region, plus Site Recovery for VMs | Zone redundancy alone stays in one region |
| Near-zero RTO across regions | **Active-active in two regions** behind Front Door, with data designed for it | Active-passive needs a failover step; active-active needs a data model that tolerates it |
| Back up on-premises servers into Azure | **Azure Backup** with the appropriate agent or server (check the current docs), governed centrally | Separate on-premises products leave backups outside Azure governance |

Backup vs Site Recovery is the BCDR decision the exam probes most:

```mermaid
flowchart TB
  q1{"What are you protecting against?"}
  q2{"Is the RTO hours to days,<br/>or minutes to an hour?"}
  q3{"Do you also need to recover<br/>from deletion or corruption?"}
  bk["Azure Backup<br/>Recovery Services vault"]
  asr["Azure Site Recovery<br/>replication and recovery plans"]
  both["Both: Site Recovery for the region,<br/>Azure Backup for history"]
  zr["Zone-redundant deployment<br/>no failover needed"]
  q1 -->|"deletion, corruption, ransomware"| bk
  q1 -->|"a datacentre failure"| zr
  q1 -->|"a regional outage"| q2
  q2 -->|"hours to days"| bk
  q2 -->|"minutes to an hour"| q3
  q3 -->|"no"| asr
  q3 -->|"yes"| both
```

**Composite SLAs.** When services are chained, multiply their SLAs; when an independent copy runs in parallel, the combined unavailability is the product of each copy's unavailability. Here's an illustrative chain. The percentages are **example numbers only**; look up the current SLA for each service before you use real ones.

```mermaid
flowchart LR
  fd["Front Door<br/>example 99.99%"]
  subgraph r1["Region 1, chain = 99.94%"]
    app1["App Service<br/>example 99.95%"]
    sql1["Azure SQL<br/>example 99.99%"]
  end
  subgraph r2["Region 2, chain = 99.94%"]
    app2["App Service<br/>example 99.95%"]
    sql2["Azure SQL<br/>example 99.99%"]
  end
  fd --> app1
  fd --> app2
  app1 --> sql1
  app2 --> sql2
```

| Step | Calculation with the example numbers | Result |
|---|---|---|
| One region, App Service then SQL in series | 0.9995 × 0.9999 | About 99.94% |
| Add Front Door in front, one region only | 0.9999 × 0.9994 | About 99.93% |
| Two regions in parallel (theoretical) | 1 − (1 − 0.9994)² | About 99.99996% |
| Front Door in front of both regions | 0.9999 × 0.9999996 | About 99.99%, bounded by Front Door |

> **Watch out!** The parallel figure assumes independent failures and instant failover. Neither is true in practice: shared dependencies (identity, DNS, the deployment pipeline) and the time to detect and fail over both reduce it. Sell a number below the theoretical one, and prove it with a drill.

> 🔗 **Workload deep dive:** RPO, RTO and the DR ladder from backup-and-restore to active-active are in [System Design · Ch 11 · The DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof); broker failover in [Messaging · Ch 4 · Geo-recovery: what to deploy and how to fail over](#messaging-service-bus/h-11-geo-recovery-what-to-deploy-and-how-to-fail-over).

Where the DR strategies sit on cost and recovery speed:

```mermaid
quadrantChart
  title DR strategies, cost vs recovery speed, illustrative
  x-axis Lower cost --> Higher cost
  y-axis Slower recovery --> Faster recovery
  quadrant-1 Fast and expensive
  quadrant-2 Fast and lean
  quadrant-3 Slow and cheap
  quadrant-4 Expensive and slow, avoid
  Backup and restore: [0.15, 0.15]
  Pilot light with IaC: [0.35, 0.45]
  Warm standby with Site Recovery: [0.55, 0.70]
  Active-passive with failover groups: [0.70, 0.78]
  Active-active in two regions: [0.90, 0.95]
  Zone-redundant only: [0.30, 0.60]
```

## Cost

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| A steady, 24/7 workload on a known VM size in one region, for years | **Reservation** for that SKU or family and region (deeper discount) | A savings plan gives a smaller discount for flexibility you don't need |
| Compute that shifts between services, sizes or regions | **Savings plan for compute** (hourly spend commitment, 1 or 3 years) | A reservation stops applying when the SKU or region changes |
| Both stable and shifting compute | **Reservations for the stable base, a savings plan for the rest**; reservations apply first | One instrument for everything either under-discounts or under-uses |
| Existing Windows Server or SQL Server licences with Software Assurance | **Azure Hybrid Benefit**, which stacks with reservations and savings plans | Neither commitment covers licence cost |
| Interruptible batch or test work | **Spot VMs** | Full-price compute for work that can be evicted |
| Development and test environments | **Azure dev/test pricing where eligible, auto-shutdown and sleep schedules** (check the current offer terms) | 24/7 non-production estates |
| Stop costs from overrunning | **Budgets with alerts and action groups**, plus policy limits on SKUs | Budgets don't stop spending on their own |
| Allocate costs to teams | **Subscriptions per workload, then required tags inherited by policy**, with cost exports | Tags alone, unenforced |
| Reduce data transfer costs between zones | Nothing to do: **inter-zone transfer has been free since May 2024** | Avoiding zones "to save transfer cost" is outdated advice |
| Reduce data transfer costs between regions or to the internet | **Keep chatty components in one region, cache at Front Door, and avoid cross-region peering hairpins** | Inter-region and internet egress are still billed |
| Reduce log ingestion cost | **Send only what you query to Analytics logs, use cheaper log tiers and commitment tiers for the rest, and set retention by table** (check the current tier names and limits) | Sending every verbose log to one workspace at full price |
| Reduce storage cost | **Lifecycle management to cool, cold and archive tiers**, and delete orphaned disks and snapshots | Paying hot-tier prices for data nobody reads |
| Find waste | **Azure Advisor and Cost Management**, reviewed monthly by owners | One-off clean-ups that come back |

Reservation, savings plan or neither:

```mermaid
flowchart TB
  q1{"Will this compute run<br/>most hours for a year or more?"}
  q2{"Same SKU family and region<br/>for the whole term?"}
  q3{"Do you hold eligible<br/>Windows or SQL licences?"}
  q4{"Can the work be<br/>interrupted?"}
  payg["Pay as you go<br/>plus autoscale and sleep"]
  spot["Spot VMs"]
  ri["Reservation<br/>deepest discount"]
  sp["Savings plan<br/>flexible across services"]
  ahb["Add Azure Hybrid Benefit<br/>it stacks with either"]
  q1 -->|"no"| q4
  q4 -->|"yes"| spot
  q4 -->|"no"| payg
  q1 -->|"yes"| q2
  q2 -->|"yes"| ri
  q2 -->|"no"| sp
  ri --> q3
  sp --> q3
  q3 -->|"yes"| ahb
```

> 🔗 **Workload deep dive:** The FinOps operating model, unit economics and how commitments are bought are in [Enterprise Architecture · Ch 6 · Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) and [EA · Ch 6 · Tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second). This page covers only the architecture decisions.

## Infrastructure as code

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Azure only, no state file to manage, new resource properties available as soon as the API ships | **Bicep** | Terraform needs a state backend and a provider release (or AzAPI) for new features |
| Several clouds or SaaS providers, or an existing Terraform skill base | **Terraform with the AzureRM 5.x provider**, plus AzAPI for gaps | Bicep is Azure-only |
| Start an enterprise landing zone | **The ALZ accelerator with Azure Verified Modules**: Bicep AVM or Terraform AVM, both GA and the defaults | ALZ-Bicep (Classic) is deprecated, removed from the accelerator and archives on 2027-02-16 |
| Manage a set of resources as one unit, clean up removed resources and block changes outside the pipeline | **Deployment stacks** with `actionOnUnmanage` and deny settings | Plain deployments leave orphans; locks can be removed by Owners |
| Share versioned templates across teams | **Template specs** or a **Bicep module registry** in Azure Container Registry | Copy-pasted templates drift |
| Pipelines must authenticate without secrets | **Workload identity federation (OIDC)** | Stored service principal secrets |
| Preview changes before applying | **`what-if`** for Bicep, **`terraform plan`** for Terraform, as a required pipeline step | Applying blind |
| Detect portal drift | **Scheduled what-if or plan runs**, plus deny settings on stacks for platform resources | Waiting for the next deployment to discover drift |
| Store Terraform state safely | **Remote backend in a private storage account** with blob lease locking, versioning and soft delete, accessed with Entra ID | Local state or a shared drive: two people corrupt it at once |
| Parameter files per environment | **`.bicepparam` files** or Terraform variable files per environment | One template with hard-coded values per environment |
| Enforce standards on templates before deployment | **Linting and policy checks in CI**, plus Azure Policy as the backstop at deploy time | Relying on review alone |

```mermaid
flowchart TB
  q1{"Do you deploy to more than<br/>Azure from the same code?"}
  q2{"Does the team already<br/>run Terraform well?"}
  q3{"Do you need new Azure features<br/>the day they ship?"}
  q4{"Is a state file acceptable,<br/>with locking and backups?"}
  bic["Bicep<br/>with deployment stacks"]
  tf["Terraform<br/>AzureRM 5.x"]
  tfa["Terraform<br/>plus AzAPI for new features"]
  q1 -->|"yes"| tf
  q1 -->|"no"| q2
  q2 -->|"yes"| q3
  q2 -->|"no"| q4
  q3 -->|"yes"| tfa
  q3 -->|"no"| tf
  q4 -->|"no"| bic
  q4 -->|"yes, either works"| bic
```

> **Aha!** Bicep vs Terraform is a team decision more than a technical one. Both can build the same landing zone from the same Azure Verified Modules. The real questions are "what does the team already run well?" and "do we want a state file?". Pick one per layer and don't mix them on the same resources.

## Operations and hybrid

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Central platform logs and security data | **A small number of Log Analytics workspaces in the Management subscription**, with resource-context access for teams (check the current workspace design guidance) | One workspace per team multiplies cost and breaks correlation |
| Patch Azure VMs and on-premises servers on one schedule | **Azure Update Manager**, with on-premises servers onboarded through **Azure Arc** | Separate tools per estate |
| Apply Azure Policy, RBAC and Defender to on-premises servers | **Azure Arc-enabled servers** | VPN connectivity alone doesn't bring servers into Resource Manager |
| Govern Kubernetes clusters outside Azure | **Azure Arc-enabled Kubernetes**, covered in the [Kubernetes and AKS track](#k8s-story) | Per-cluster scripts |
| Every VM must be backed up | **`deployIfNotExists` backup policy** per landing zone, with a central backup vault design | Relying on teams to remember |
| Alerting on platform health | **Azure Monitor alerts with action groups**, deployed as code; deeper SRE practice in the [Observability and SRE track](#sre-story) | Portal-created alerts that nobody owns |

## Retirement and date watchlist

Checked December 2026. Dates in the past are included because older exam questions and old templates still use the retired SKUs.

| Date | What happens | What to use instead |
|---|---|---|
| January 2025 | Azure CDN from Edgio retired | Front Door Standard or Premium |
| 2025-03-31 | New Basic SKU public IPs blocked | Standard SKU public IPs |
| 2025-08-15 | Front Door (classic) and CDN Standard from Microsoft (classic) stop accepting new profiles and domains | Front Door Standard or Premium |
| 2025-09-30 | **Basic Load Balancer** and **Basic SKU public IP** retired | Standard Load Balancer, Standard public IP |
| 2026-02-16 | ALZ-Bicep (Classic) removed from the ALZ accelerator | Bicep AVM for Platform Landing Zone |
| 2026-03-31 | **Default outbound access** ends for new VNets: new VNets default to private subnets. Existing VMs and VNets keep working | NAT Gateway, Load Balancer outbound rules, an instance-level public IP, or a firewall or NVA |
| 2026-04-28 | **Application Gateway v1** retired; remaining v1 gateways have no SLA or support and may be stopped and deleted | Application Gateway v2 |
| 2026-07-28 | AzureRM Terraform provider 5.0 GA: no automatic resource provider registration by default, opt-in preflight validation in `plan`, deprecated resources removed | Plan the upgrade from 4.x; register providers explicitly |
| 2026-07-31 | Blueprints: no new definitions or versions | Template specs and deployment stacks |
| 2026-10-31 | Blueprints: no edits to definitions and no new assignments | As above |
| 2026-11-30 | AKS application routing add-on support for NGINX ended (details in the [Kubernetes and AKS track](#k8s-story)) | Check the current AKS ingress guidance |
| 2026-12-31 | Blueprints: no edits to assignments | As above |
| **2027-01-31** | **Blueprints API switched off**; remaining blueprint locks (deny assignments) removed | Deployment stacks with deny settings |
| 2027-02-16 | ALZ-Bicep (Classic) repository archived | Bicep AVM |
| 2027-02-26 | Application Gateway WAF CRS 3.0 and 3.1 reach end of support | DRS 2.2 (or CRS 3.2) |
| 2027-02-27 | Key Vault control-plane API versions before 2026-02-01 retire (the data plane is unaffected) | API 2026-02-01 or later, Azure CLI 2.90+, Az PowerShell 16.3+; new vaults default to Azure RBAC |
| 2027-03-26 | Front Door WAF DRS 1.x reaches end of support for existing policies (no new DRS 1.x policies since 2026-06-01) | DRS 2.2, GA on Application Gateway and Front Door in 2026 |
| **2027-03-31** | **Front Door (classic)** retired | Front Door Standard or Premium |
| 2027-09-30 | CDN Standard from Microsoft (classic) retired | Front Door Standard or Premium |

The same dates on one chart:

```mermaid
gantt
  title Azure infrastructure retirement watchlist
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section Networking
  Basic Load Balancer and Basic public IP retired :milestone, m1, 2025-09-30, 0d
  Default outbound access ends for new VNets :milestone, m2, 2026-03-31, 0d
  Application Gateway v1 retired :milestone, m3, 2026-04-28, 0d
  Front Door classic closed to new profiles until retirement :fdc, 2025-08-15, 2027-03-31
  CDN Standard from Microsoft classic until retirement :cdn, 2025-08-15, 2027-09-30
  section Governance and IaC
  ALZ-Bicep Classic removed then archived :alz, 2026-02-16, 2027-02-16
  AzureRM 5.0 GA :milestone, m4, 2026-07-28, 0d
  Blueprints phased retirement :bp, 2026-07-31, 2027-01-31
  section Security
  Front Door WAF DRS 1.x support ends :milestone, m5, 2027-03-26, 0d
  Key Vault old control-plane APIs retire :milestone, m6, 2027-02-27, 0d
```

> **AZ-305 exam tip:** If an answer option names a retired SKU (Basic Load Balancer, Application Gateway v1, Front Door classic, Blueprints), it's almost certainly a distractor in a current exam. If an older practice question expects it, learn the replacement anyway: that's what production uses.

## Limits to remember

These are the limits that most often change a design. Only the DNS Private Resolver, Azure Firewall and private endpoint routing rows were checked against the official pages in December 2026. **Every other number is from general knowledge: check current limits** on the Azure subscription and service limits page before relying on it.

| Area | Limit or boundary | Why it matters |
|---|---|---|
| **DNS Private Resolver** | Per resolver: 5 inbound and 5 outbound endpoints. 2 forwarding rulesets per outbound endpoint, 1,000 rules per ruleset, 500 VNet links per ruleset, 6 target DNS servers per rule. 15 resolvers per subscription, about 10,000 queries per second per endpoint. Endpoint subnets must be /28 to /24 and dedicated | One resolver in the hub usually serves the whole estate; plan the dedicated subnets in the IP plan |
| **Azure Firewall** | Basic about 250 Mbps with 2 fixed instances; Standard autoscales up to 30 Gbps; Premium up to 100 Gbps (throughput with IDPS and TLS inspection on is lower; check the performance page) | SKU choice is driven by features first, then throughput |
| **Private endpoint routing** | A UDR must be at least as broad as the VNet prefix to override the private endpoint's /32 route; 0.0.0.0/0 doesn't. `privateEndpointNetworkPolicies` takes Disabled (default), NetworkSecurityGroupEnabled, RouteTableEnabled or Enabled | The firewall won't see private endpoint traffic unless you set this up deliberately |
| **VNet peering** | Non-transitive. Peerings per VNet are limited, about 500 by default, more with Virtual Network Manager (check current limits) | Hub-and-spoke has a ceiling; that's one trigger for Virtual WAN or more hubs |
| **Management groups** | Up to six levels below the root, and one parent per management group or subscription (check current limits) | Keep the hierarchy shallow; use it for policy, not as an org chart |
| **RBAC** | A limit on role assignments per subscription, about 4,000 (check current limits) | Assign to groups, not individuals |
| **Resource groups** | About 980 per subscription (check current limits) | Another reason to split by subscription |
| **Tags** | About 50 name-value pairs per resource, with name and value length limits (check current limits) | Keep the mandatory tag set short |
| **Policy evaluation** | New or updated assignments take time to apply (minutes, typically up to about 30), and the standard compliance scan runs about every 24 hours; you can trigger an on-demand scan (check the current docs) | Don't test a new `deny` and assume it failed because it didn't block in the first minute |
| **Special subnets** | `GatewaySubnet` for VPN and ExpressRoute gateways (/27 or larger recommended), `AzureFirewallSubnet` (/26), `AzureBastionSubnet` (/26 or larger) (check the current docs) | Reserve them in the hub before anything else |
| **Subnets and addresses** | Azure reserves 5 addresses in every subnet | A /29 gives you 3 usable addresses, not 8 |
| **Storage account names** | 3 to 24 characters, lowercase letters and numbers only, globally unique | No hyphens in the naming pattern for storage |
| **Key Vault names** | 3 to 24 characters, globally unique, with soft delete holding deleted names for the retention period (check the current docs) | Re-creating a vault with the same name can fail until purge |

## Naming and tagging standard

AetherCorp follows the Cloud Adoption Framework naming pattern: `type-workload-environment-region-instance`, using the CAF resource abbreviations. The abbreviations below are the common ones; check the CAF abbreviation list for the current spelling of anything not shown.

| Resource | Abbreviation | Example |
|---|---|---|
| Resource group | `rg` | `rg-routeplan-prod-uks-001` |
| Virtual network | `vnet` | `vnet-hub-prod-uks-001` |
| Subnet | `snet` | `snet-app-routeplan-prod-uks-001` |
| Network security group | `nsg` | `nsg-snet-app-routeplan-prod-uks` |
| Route table | `rt` | `rt-spoke-routeplan-prod-uks` |
| Azure Firewall | `afw` | `afw-hub-prod-uks-001` |
| Firewall policy | `afwp` | `afwp-platform-prod-uks` |
| Private endpoint | `pep` | `pep-sql-routeplan-prod-uks-001` |
| Public IP | `pip` | `pip-agw-routeplan-prod-uks-001` |
| Application Gateway | `agw` | `agw-routeplan-prod-uks-001` |
| Front Door profile | `afd` | `afd-routeplan-prod-001` |
| Key Vault | `kv` | `kv-routeplan-prod-uks-01` |
| Storage account | `st` (no hyphens) | `strouteplanproduks001` |
| Azure SQL server | `sql` | `sql-routeplan-prod-uks-001` |
| Log Analytics workspace | `log` | `log-platform-prod-uks-001` |
| Recovery Services vault | `rsv` | `rsv-routeplan-prod-uks-001` |

Rules that matter more than the exact abbreviations:

- **Short region codes, used consistently**: `uks` for UK South, `ukw` for UK West, `weu` for West Europe, `neu` for North Europe.
- **Environment from a fixed list**: `prod`, `stg`, `test`, `sbx`.
- **Enforce with policy**, using `deny` on naming only where the name really matters (storage, Key Vault, DNS names). Elsewhere, audit, because renaming most Azure resources means re-creating them.

Tags, enforced by policy: required on resource groups with `deny`, inherited by resources with `modify`.

| Tag | Example | Who uses it |
|---|---|---|
| `owner` | `team-routeplan@aethercorp.example` | Everyone: who to call |
| `costCentre` | `CC-4120` | Sunanda: showback and chargeback |
| `workload` | `routeplan` | Cost reports and dashboards |
| `environment` | `prod` | Policy, cost and alert routing |
| `dataClassification` | `confidential` | Akhil: which controls apply |
| `criticality` | `tier1` | Payal: backup policy and DR priority |
| `expiresOn` | `2027-03-31` (sandbox only) | Clean-up automation |

> **Try this yourself:** Run a Resource Graph query in your own subscription for resources missing an `owner` tag. The percentage you get is a better measure of governance maturity than any policy count.

## Rules of thumb

1. **Subscriptions are the unit of ownership, cost and limits.** Resource groups are the unit of lifecycle. Don't swap them.
2. **Assign policy at the highest scope where the rule is true for everything below.** Usually a management group, almost never the tenant root.
3. **Audit first, deny second.** Roll a new rule out as `audit`, fix what it finds, then switch to `deny`.
4. **`deny` prevents, `modify` and `deployIfNotExists` fix, `audit` only tells you.** Match the effect to the verb in the requirement.
5. **Remediation tasks are how `modify` and `deployIfNotExists` reach existing resources.** Without one, only new and updated resources are fixed.
6. **Nobody needs standing Owner.** Use PIM for elevation and break-glass accounts for emergencies, monitored.
7. **Deployment stacks replace Blueprints.** Don't build anything new on Blueprints; the API goes off on 2027-01-31.
8. **Plan IP addresses before you build the first spoke**, including on-premises ranges, every region you might use and room to grow.
9. **Peering isn't transitive.** If two spokes must talk, route them through the hub's firewall or connect them deliberately.
10. **Every subnet's egress should be an explicit decision.** New VNets have no default outbound access any more.
11. **Design private DNS before the first private endpoint.** One set of `privatelink` zones, linked where resolution happens, with records created by policy.
12. **Private endpoints for anything on-premises or other VNets need; service endpoints only for cheap, same-subnet hardening.**
13. **On-premises resolves Azure private names through the DNS Private Resolver inbound endpoint**; Azure resolves on-premises names through an outbound endpoint and a forwarding ruleset.
14. **"Must not traverse the internet" rules out VPN.** "Must be encrypted" doesn't rule out ExpressRoute, but it adds IPsec or MACsec.
15. **One ExpressRoute circuit is one peering location.** For resilience, use two locations, Metro, or a VPN backup.
16. **Virtual WAN is for scale**: many branches, several hub regions, any-to-any. Two VNets and a datacentre don't need it.
17. **Front Door for global HTTP, Traffic Manager for global anything-else, Application Gateway for regional HTTP, Load Balancer for regional L4.**
18. **One WAF layer, with a reason for any second one.**
19. **Never design on a retired SKU**: no Basic Load Balancer, no Basic public IP, no Application Gateway v1, no Front Door classic.
20. **Zones protect against datacentre failure; regions protect against regional failure.** Decide which the requirement actually asks for.
21. **Inter-zone data transfer is free.** There's no cost argument against spreading across zones any more.
22. **Replication isn't backup.** GRS copies the ransomware too.
23. **Backup for history, Site Recovery for regions.** Most tier-1 systems need both.
24. **A DR plan you haven't tested is a hypothesis.** Use Site Recovery test failover into an isolated VNet, on a schedule.
25. **Composite SLAs multiply.** Every service in series lowers the total; sell less than the theoretical figure.
26. **Reservations for the stable base, savings plans for the variable middle, pay-as-you-go and Spot for the rest.** Reservations apply first.
27. **Azure Hybrid Benefit stacks with both commitments**, because neither covers licences.
28. **Budgets alert; they don't stop spending.** Pair them with policy limits on SKUs and regions.
29. **Cross-region and internet egress are the hidden bill.** Draw the data flows before you choose regions.
30. **Log what you query.** Ingestion is usually the biggest monitoring cost; set tiers and retention per table.
31. **Bicep or Terraform per layer, never both on the same resource.**
32. **No secrets in pipelines.** Use workload identity federation for deployments and managed identities for workloads.
33. **Terraform state is production data.** Private, locked, versioned and backed up.
34. **Start landing zones from the ALZ accelerator with Azure Verified Modules**, not from ALZ-Bicep (Classic) or a blank page.
35. **Bring on-premises servers into Azure governance with Arc**, so the same policy, patching and backup rules apply to Leeds and Azure.
36. **Hedge every number in a design review**: limits, SLAs and prices change. Cite the page and the date you checked it.

**Back to:** [The AetherCorp story and cross-link map](#az-story) · **Start:** [Chapter 1 · Resource hierarchy, management groups and landing zones](#az-hierarchy-alz)

## Sources

- Exam AZ-305 study guide, "Designing Microsoft Azure Infrastructure Solutions" (learn.microsoft.com/credentials/certifications/resources/study-guides/az-305).
- Microsoft Cloud Adoption Framework, Azure landing zones, and the resource naming and abbreviation guidance (learn.microsoft.com/azure/cloud-adoption-framework).
- Azure Landing Zones accelerators and "What's new" (azure.github.io/Azure-Landing-Zones), and the ALZ-Bicep repository notice (github.com/Azure/ALZ-Bicep).
- Microsoft Azure Well-Architected Framework (learn.microsoft.com/azure/well-architected) and Azure Architecture Center (learn.microsoft.com/azure/architecture).
- Azure Policy effect basics (learn.microsoft.com/azure/governance/policy/concepts/effect-basics).
- Azure Blueprints retirement FAQ (learn.microsoft.com/azure/governance/blueprints/blueprint-retirement-faq).
- Deployment stacks (learn.microsoft.com/azure/azure-resource-manager/bicep/deployment-stacks).
- Azure DNS Private Resolver overview (learn.microsoft.com/azure/dns/dns-private-resolver-overview).
- Manage network policies for private endpoints (learn.microsoft.com/azure/private-link/disable-private-endpoint-network-policy).
- Virtual WAN routing intent and routing policies (learn.microsoft.com/azure/virtual-wan/how-to-routing-policies).
- Choose the right Azure Firewall SKU, and Azure Firewall performance (learn.microsoft.com/azure/firewall).
- ExpressRoute FastPath and ExpressRoute Metro (learn.microsoft.com/azure/expressroute).
- Basic Load Balancer and Basic public IP retirement guidance, default outbound access, Application Gateway v1 retirement, Front Door (classic) and CDN (classic) retirement FAQs (learn.microsoft.com/azure).
- Azure Storage redundancy (learn.microsoft.com/azure/storage/common/storage-redundancy).
- Decide between a savings plan and a reservation (learn.microsoft.com/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation), and Azure Hybrid Benefit (learn.microsoft.com/azure/virtual-machines/windows/hybrid-use-benefit-licensing).
- Data transfer pricing and the inter-availability-zone data transfer update (azure.microsoft.com/pricing/details/data-transfers).
- Azure Site Recovery overview and Azure Backup overview (learn.microsoft.com/azure/site-recovery, learn.microsoft.com/azure/backup).
- Key Vault default access control change (learn.microsoft.com/azure/key-vault/general/access-control-default) and WAF rule set support policy (learn.microsoft.com/azure/web-application-firewall/ruleset-support-policy).
- Azure subscription and service limits, quotas and constraints (learn.microsoft.com/azure/azure-resource-manager/management/azure-subscription-service-limits).
- Bicep documentation (learn.microsoft.com/azure/azure-resource-manager/bicep), Terraform AzureRM provider documentation (registry.terraform.io/providers/hashicorp/azurerm) and the AzureRM 5.0 GA announcement (hashicorp.com/blog).
