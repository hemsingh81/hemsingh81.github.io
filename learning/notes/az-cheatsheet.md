---
title: AZ-305 architecture decision cheat sheet
track: Azure Infrastructure
date: 2026-12-02
summary: Every AZ-305 infrastructure decision on one page, as "if the requirement says X, choose Y, and why Z fails" tables, with decision trees, a retirement watchlist, hedged limits, a naming and tagging standard and rules of thumb.
---

Somebody in the meeting asks "which one?", and then everybody looks at you. You have about thirty seconds. With this page, you can find the word in the requirement that decides, name your choice, and say why the other good-looking one fails.

## Learning objectives

After reading this page, you'll be able to:

- Find the key words in a requirement before looking at service names
- Choose a service for identity, network, data, compute and recovery needs
- Explain why the other good-looking option fails
- Know which limits and dates to check before you rely on them

## In short

Here is the whole Azure Infrastructure track as short decisions. Use it the night before AZ-305 (the Azure architect exam) or before a design review.

Every table has the same shape:

- **If the requirement says X**, then
- **choose Y**,
- **and here is why Z fails.** Z is the other option that looks good.

Almost every AZ-305 question has this shape. Most real design arguments do too. The chapters explain how things work. This page expects that you have read them, or will read them.

Three warnings before you start:

- **The words in the requirement decide everything.** "Least administrative effort", "minimise cost", "must not traverse the internet" and "on-premises clients" (users in your own buildings). Each one gives a different answer for the same workload.
- **Dates and limits change.** Retirements and service limits below were checked in December 2026. "Check current limits" or "check the current docs" means the fact is from general knowledge. It was not checked again. Verify before you build.
- **Amounts are illustrative.** There are no prices here. The only exception is when the rule itself is about price, such as "inter-zone data transfer is free".

Each topic is taught fully in these chapters:

- Identity and governance: [Ch 1](#az-hierarchy-alz) and [Ch 2](#az-governance-policy)
- Networking and hybrid: [Ch 3](#az-hub-spoke)
- Private endpoints: [Ch 4](#az-private-endpoints-dns)
- Load balancing: [Ch 5](#az-load-balancing)
- Infrastructure as code: [Ch 6](#az-iac)
- Storage redundancy and BCDR (business continuity and disaster recovery): [Ch 7](#az-bcdr)
- Cost: [Ch 8](#az-cost)
- Operations and hybrid: [Ch 9](#az-ops-hybrid)

To test yourself after that, use the [Tier 1](#az-interview-tier1), [Tier 2](#az-interview-tier2) and [Tier 3](#az-interview-tier3) interview banks.

## How to read an AZ-305 requirement

Most wrong answers happen because people read the service names first. For example, "global users" sounds like Front Door, until the next line says that the traffic isn't HTTP. Read the requirement first:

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

These requirement words change the answer most often:

| If the requirement says… | It usually means… | And it usually rules out… |
|---|---|---|
| "Least administrative effort" | The option Azure manages most for you. PaaS (Azure runs the platform) over IaaS (you run the VMs). Built-in over custom. Policy over scripts | VMs (virtual machines) that you patch, custom scripts, NVAs (network appliances) that you manage |
| "Minimise cost" | The cheapest option that still meets all the other requirements | Premium SKUs (service sizes or tiers), a second region, anything "just in case" |
| "Must not traverse the public internet" | Private endpoints (private IP addresses for services), ExpressRoute (a private line to Azure), Private Link origins | Service endpoints for on-premises clients. A public endpoint with a firewall rule. Site-to-site VPN (it goes over the internet, encrypted) |
| "On-premises clients must resolve…" (find the IP for a name) | Private DNS zones, plus a DNS Private Resolver inbound endpoint, plus conditional forwarders (send some name lookups elsewhere) | Hosts files, your own DNS VMs where a managed resolver works, service endpoints |
| "Survive a datacentre failure" | Availability zones (separate datacentres in one region): zone-redundant, or zonal across zones | Availability sets alone (they protect against a rack failure, not a datacentre failure), LRS (copies in one datacentre) |
| "Survive a regional outage" | A second region: GRS or GZRS (storage copied to another region), Site Recovery, failover groups, Front Door or Traffic Manager | Zone redundancy alone |
| "Global users, HTTP" | Front Door | Traffic Manager (no layer 7 features, so it cannot read web requests) and Application Gateway (one region only) |
| "Any protocol, global" | Traffic Manager, or a cross-region Load Balancer for layer 4 (network connections). Check the current docs | Front Door (HTTP and HTTPS only) |
| "Apply to all current and future subscriptions" | Assign at a management group (a folder of subscriptions) | Assigning to each subscription, Blueprints (retiring) |
| "Prevent" | `deny` effect, locks, deployment stack deny settings | `audit` (it only reports) |
| "Automatically configure" or "remediate" (fix) | `deployIfNotExists` or `modify`, with a remediation task for resources that already exist | `deny` (it blocks, it does not fix) |

> **AZ-305 exam tip:** Sometimes two options both meet the requirement. If the question asked about effort, pick the one that is **more managed**. If it asked about cost, pick the one that is **cheaper**. If it asked about neither, pick the managed one.

## Identity and governance

Where you assign something is as important as what you assign. Azure Policy (rules for resources) and RBAC (role-based access control, who can do what) both pass down to child levels. So use the highest scope (level) where the rule is true for everything below. For example, "no public blob access" is true for every team, so it sits near the top:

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
| Separate billing, quotas (usage limits) and access for each workload and environment | **One subscription per workload per environment**, under management groups | Resource groups share one subscription's limits and invoice. Tags alone can be missed, and they do not separate quotas |
| Apply rules to every current and future subscription | **An Azure Policy initiative (a group of policies) assigned at a management group** | Assigning to each subscription misses new ones. Blueprints are retiring (final date 2027-01-31) |
| Stop people creating resources that break the rules | **`deny` effect** | `audit` only records the problem after it happens |
| Stop one action, such as deleting a resource, but allow other changes | **`denyAction` effect**, a `CanNotDelete` lock, or a deployment stack with `denyDelete` | `deny` checks create and update requests, not deletes. RBAC changes affect everything the role can do |
| Add or correct tags automatically, also on existing resources | **`modify` effect** with a remediation task | `append` cannot fix existing resources in the same way. `deny` only blocks, and it annoys engineers |
| Make sure every resource sends diagnostics (logs and metrics) to Log Analytics | **`deployIfNotExists`** with a managed identity (an Azure account for code) and a remediation task | `auditIfNotExists` only reports. Scripts become out of date and miss new resources |
| Report broken rules but block nobody, during a rollout | **`audit`** or **`auditIfNotExists`**, then change to `deny` later | If you start with `deny`, you break pipelines you did not know about |
| Put VNets (virtual networks) into network groups automatically for Virtual Network Manager | **`addToNetworkGroup` effect** | There is no "addToNetworkSecurityGroup" effect. NSGs (network security groups) are managed through Virtual Network Manager security admin rules |
| Replace Azure Blueprints | **Template specs** for versioned templates, plus **deployment stacks** for assignment, lifecycle and locks | Keeping Blueprints: no new assignments since 2026-10-31. No assignment edits from 2026-12-31. The API is off on 2027-01-31 |
| Stop even subscription Owners from deleting platform resources | **A deployment stack with `denySettings.mode` of `denyDelete` or `denyWriteAndDelete`**. Exclude the platform pipeline's principal (identity) | Any Owner can remove locks. RBAC alone cannot stop an Owner |
| Admins need powerful roles only sometimes | **PIM eligible assignments** (the role is switched on only when needed) with approval, MFA (a second sign-in check) and a time limit | Permanent Owner roles are always active. One stolen account can damage a lot |
| Least privilege (only the access needed) for a repeated task | **A custom role** with only the needed actions, assignable at a management group | Contributor gives far more than the task needs |
| Apps need to call Azure services without secrets | **Managed identity** with an RBAC role on the target | Connection strings and keys leak, and you must change them often |
| Pipelines need to deploy without stored secrets | **Workload identity federation (OIDC)** (the pipeline signs in with a short-lived token) on a user-assigned identity or app registration | Client secrets in pipeline variables expire, leak and get copied |
| New Key Vaults should use Azure RBAC | **Azure RBAC**, the default for new vaults on control-plane (management) API 2026-02-01 or later | Access policies are a separate permission model. You must set them yourself, and they do not pass down to child resources |
| Keep a record of management changes for longer than the default | **Diagnostic settings that export the Activity log** to Log Analytics or storage, set up by policy | The Activity log alone keeps only a limited period (about 90 days; check the current docs) |
| A team needs to experiment freely and not touch production | **Sandbox management group** with budgets, no connection to the hub and looser policy | A shared "dev" resource group in a production subscription |

With `deny`, the resource never exists. With `deployIfNotExists`, it's created first and repaired afterwards:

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

The 11 Azure Policy effects (what a policy does when it matches), in one table:

| Effect | What it does | Typical use |
|---|---|---|
| `disabled` | Turns the definition off for this assignment | Testing, or an on-off switch set by a parameter |
| `append` | Adds fields to the request | Old-style tag and setting additions. Use `modify` instead |
| `modify` | Adds, replaces or removes tags and some properties, with remediation | Copying tags down, enforcing a setting |
| `deny` | Blocks the create or update request | Public access, SKUs and regions that are not allowed |
| `audit` | Logs that something breaks the rule | Rolling out a rule safely |
| `manual` | Lets a person confirm that the rule is met | Controls that Azure cannot see, such as a process |
| `auditIfNotExists` | Audits when a related resource is missing | "Diagnostic settings should exist" |
| `deployIfNotExists` | Deploys the missing related resource | Diagnostic settings, private DNS zone groups, backup |
| `denyAction` | Blocks one action. Today this is delete | Protecting important resources from deletion |
| `addToNetworkGroup` | Adds a VNet to a Virtual Network Manager network group | Connectivity and security admin groups that update themselves |
| `mutate` | Changes requests in Kubernetes mode | Kubernetes admission changes (changes before a request is accepted), in the [Kubernetes and AKS track](#k8s-story) |

> **Watch out!** The order of checks matters:
>
> 1. `disabled`
> 2. `append` and `modify`
> 3. `deny`, `audit` and `manual`
> 4. `auditIfNotExists` and `deployIfNotExists`, only after the resource provider succeeds
> 5. `denyAction`, last
>
> So a `modify` that adds a tag runs *before* a `deny` that requires the tag. The request passes. This is by design. It is not a bug.

## Networking: topology, segmentation and egress

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Shared firewall, gateways and DNS for many workloads in one or two regions | **Hub-and-spoke that you manage** (one central VNet, the hub, linked to workload VNets, the spokes) | A full mesh (every VNet peered to every other) has no central inspection. The number of links grows with the square of the VNet count |
| Traffic between spokes must be inspected | **Azure Firewall or an NVA in the hub, with UDRs (your own route rules) in each spoke** | Peering (a direct VNet link) is not transitive (it does not pass traffic on). Spokes cannot reach each other through the hub without routing |
| Many branches, several hub regions, any-to-any traffic with central security | **Virtual WAN** (Microsoft-managed hubs) **with routing intent** | If you build a hub per region yourself, you need complex UDRs and gateway transit design |
| The same connectivity and security rules across hundreds of VNets | **Azure Virtual Network Manager**, with network groups filled by `addToNetworkGroup` policy | NSGs and peerings set per VNet slowly become different from each other |
| VMs need outbound internet with a known IP and plenty of SNAT ports (ports for outbound connections) | **NAT Gateway** on the subnet. Or send traffic out through Azure Firewall when you also need filtering | Default outbound access: new VNets now use private subnets by default, and the automatic IP was never fixed |
| Filter outbound traffic by domain name | **Azure Firewall Standard or Premium** with application rules | NSGs only understand IP addresses, ports and service tags (named groups of Azure IP ranges) |
| TLS inspection (read encrypted traffic), signature-based IDPS (detects known attacks) or URL filtering | **Azure Firewall Premium** | Standard has no TLS inspection or signature IDPS |
| A small site with little traffic needs a managed firewall | **Azure Firewall Basic** (about 250 Mbps, threat intelligence in alert mode only) | Standard is more than you need and costs more |
| Admins need RDP or SSH (remote login) to VMs with no public IPs | **Azure Bastion**, plus just-in-time access (the port opens only when needed) | A public IP on a jump box (a login VM) can be attacked from the internet |
| Allow and block traffic between tiers at subnet level | **NSGs with application security groups** | Sending all traffic inside one spoke through a firewall adds cost and delay, with little benefit |
| Spoke address ranges overlap with on-premises ranges | **Give new addresses from an IP plan**. Use NAT (address translation) only as a temporary fix | You cannot peer or route overlapping ranges cleanly |
| Private name lookup for VMs across VNets | **A private DNS zone linked to the VNets**, with auto-registration where useful | Your own DNS VMs are one more thing to patch and keep highly available |

> 🔗 **Workload deep dive:** [Services · Ch 10 · Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet) shows how one service does this. The table below is the platform decision that every such service depends on.

## Private endpoints vs service endpoints

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| On-premises or peered-VNet clients must reach a PaaS service privately | **Private endpoint**, plus a private DNS zone, plus DNS Private Resolver | Service endpoints only work from the subnet where you enable them. Not from on-premises or other VNets |
| Block all public access to the PaaS resource | **Private endpoint with public network access disabled** | A service endpoint keeps the public endpoint. Firewall rules only restrict it |
| Stop data exfiltration (data copied out) to *other* customers' storage accounts | **Private endpoint** (it connects to one specific resource) | A service endpoint opens the path to the whole service. You need service endpoint policies to limit it |
| Cheap, quick improvement for traffic from one subnet to a service, with no DNS changes | **Service endpoint** | Private endpoints have an hourly charge and a per-GB charge, and they need DNS design |
| Offer your own service privately to other tenants (other organisations) | **Private Link service** behind a Standard Load Balancer | VNet peering across tenants opens much more than one service |
| The firewall must inspect traffic to private endpoints | **A UDR at least as broad as the VNet prefix**, with `privateEndpointNetworkPolicies` set to allow route tables | A 0.0.0.0/0 route does not override the private endpoint's /32 system route (a route for one address) |
| Every new private endpoint must get its DNS record automatically | **A `deployIfNotExists` policy** that creates the private DNS zone group in the hub's zone | People forget manual records. A zone per spoke gives different answers in different places |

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

> **Watch out!** Link the private DNS zone to the VNet where the **name lookup happens**. That may not be where the endpoint is. In a hub-and-spoke, you usually have one set of zones linked to the hub, where the resolver is. The spokes use the hub's DNS. The portal's default checkbox creates zones per spoke. This is the most common cause of "works in one spoke, fails in the next".

## Hybrid connectivity

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Connect a site quickly and cheaply, encrypted, with medium bandwidth (network speed) | **Site-to-site VPN Gateway** (an encrypted tunnel over the internet), active-active, zone-redundant SKU | ExpressRoute takes weeks of work by a network provider and costs more |
| A private connection that does not use the internet, with steady delay and high bandwidth | **ExpressRoute** private peering | A VPN still goes over the internet, so delay and speed change |
| ExpressRoute must survive a failure at one peering location (where your network meets Microsoft's) | **Two circuits in different peering locations**, or **ExpressRoute Metro** (two edge sites in one city area) | One circuit has two links but only one location |
| Cheap backup for ExpressRoute | **Site-to-site VPN as a failover path** (backup route) on the same gateway design | The business case may not need a second ExpressRoute circuit |
| Encrypt traffic over ExpressRoute | **IPsec VPN over ExpressRoute private peering**, or MACsec (link encryption) on ExpressRoute Direct (check the current docs) | ExpressRoute is private, but it is not encrypted by default |
| Connect two on-premises sites through Microsoft's own network | **ExpressRoute Global Reach** | A VNet gateway does not natively pass traffic between two circuits. Without Global Reach you would need Virtual WAN or NVAs (check the current docs) |
| Lowest delay from on-premises to VMs, with traffic skipping the gateway | **ExpressRoute FastPath** (GA, fully released, in all public regions. For private endpoints it is limited GA on ExpressRoute Direct only) | Normal gateway routing adds one more step |
| Dozens of branches with SD-WAN (software-managed branch networks), any-to-any, plus user VPN | **Virtual WAN** | A VPN Gateway per hub does not work well with many branches |
| Single remote users | **Point-to-site VPN** (from one device) with Entra ID sign-in | Site-to-site needs a device at each location |
| Manage and patch on-premises servers with Azure tools | **Azure Arc-enabled servers** (servers registered in Azure) | A network connection alone does not put servers under Azure Policy, RBAC or Update Manager |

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

> **AZ-305 exam tip:** "Must not traverse the internet" removes site-to-site VPN, even though it is encrypted. "Must be encrypted" does not remove ExpressRoute. But then you must add IPsec or MACsec on top. Read both words.

## Load balancing

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Global HTTP or HTTPS, users all over the world, caching, WAF (web application firewall), fast failover between regions | **Front Door Standard or Premium** | Traffic Manager has no layer 7 features, and its failover is only as fast as DNS. Application Gateway is regional |
| Front Door must reach origins (your back-end servers) that have no public endpoint | **Front Door Premium with Private Link origins** | Standard needs origins that the internet can reach |
| Global routing for protocols that are not HTTP | **Traffic Manager** (works through DNS), or a cross-region Load Balancer for layer 4 with a fixed IP (check the current docs) | Front Door only handles HTTP and HTTPS |
| Regional layer 7: routing by URL path, TLS termination (ending encryption here), WAF, private or internal apps | **Application Gateway v2** | v1 retired on 2026-04-28. Load Balancer cannot read URLs |
| Ingress (incoming web traffic) for AKS with layer 7 routing | **Application Gateway for Containers** (its WAF supports DRS 2.1 only) or an ingress inside the cluster. See the [Kubernetes and AKS track](#k8s-story) | Application Gateway v2 in front of every cluster can be more work to run |
| Regional layer 4 TCP or UDP, internal or public, very high traffic | **Standard Load Balancer** | Basic Load Balancer retired on 2025-09-30 |
| Highly available NVAs in the hub | **Internal Standard Load Balancer with HA ports** (balances all ports at once) | Routing to one NVA IP is a single point of failure (if it fails, everything stops) |
| A list of APIs with keys, quotas, request changes and a developer portal | **API Management**, often behind Front Door or Application Gateway | A load balancer does not do API products or policies |
| Fixed files (images, scripts) served worldwide | **Front Door with a private storage origin** | CDN Standard from Microsoft (classic) retires 2027-09-30 and takes no new profiles |
| WAF at the edge (near the users) *and* in the region | **One WAF layer, at the edge**. Add a regional layer only for a clear reason (internal-only apps, a different rule set) | Two WAFs mean double tuning, double false alarms and double cost |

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

> 🔗 **Workload deep dive:** L4 vs L7, algorithms, health checks and draining (finishing current requests before removing a server) are explained in two places. See [System Design · Ch 2 · L4 vs L7: what the balancer can see](#sd-load-balancing/h-l4-vs-l7-what-the-balancer-can-see) and [System Design · Ch 1 · Traffic Manager vs Front Door](#sd-networking/h-traffic-manager-vs-front-door). This track adds two things. It shows where each balancer sits in a landing zone (a prepared Azure environment). And it shows which balancers are retired.

## Storage redundancy

Redundancy means keeping extra copies of your data. These are the six options, from the Azure Storage redundancy documentation (checked December 2026):

| Option | Copies and placement | Designed durability (per year) | Survives | Read from the secondary? |
|---|---|---|---|---|
| **LRS** | 3 copies in one datacentre | 11 nines | A disk or rack failure | No |
| **ZRS** | 3 or more copies across availability zones in the primary (main) region | 12 nines | A zone (datacentre) failure | No |
| **GRS** | LRS in the primary region, plus async (slightly delayed) LRS in the paired region | 16 nines | A regional disaster, after failover | No |
| **RA-GRS** | As GRS, and you can read the secondary (the second copy) | 16 nines | A regional disaster. Reads continue | Yes, read SLA (promised uptime) 99.99% |
| **GZRS** | ZRS in the primary, plus async LRS in the secondary | 16 nines | A zone failure without failover, and a regional disaster after failover | No |
| **RA-GZRS** | As GZRS, and you can read the secondary | 16 nines | Both, and reads continue | Yes, read SLA 99.99% |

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
| Cheapest storage for data you can create again | **LRS** | All other options make you pay for copies you do not need |
| Highly available inside a region, synchronous (copied before the write is confirmed), no data loss if a zone fails | **ZRS** | LRS lives in one datacentre. GRS copies to the other region with a delay |
| DR (disaster recovery) to another region for blobs (files), with reads possible during an outage | **RA-GZRS** (or RA-GRS where you do not need zones) | With plain GRS or GZRS, you must fail over before you can read the secondary |
| A block-blob RPO (most data you can lose, in time) of 15 minutes or less across regions | **Geo priority replication** on a geo-redundant account | Standard geo replication is async, with no guaranteed RPO that small (check the current docs) |
| Azure Files with regional DR | **GRS or GZRS** | Azure Files does not support RA-GRS or RA-GZRS |
| Archive tier for keeping data a long time | **LRS, GRS or RA-GRS** | The archive tier does not support ZRS, GZRS or RA-GZRS |
| Nobody may change or delete data for a set period | **Immutable storage** (data cannot be changed): time-based retention or legal hold | An admin can turn off soft delete and versioning |
| Get back blobs that were deleted or overwritten by mistake | **Soft delete, versioning and point-in-time restore** for block blobs | Geo-replication copies the delete too |
| Analytics with folders and POSIX-style (Linux-like) permissions | **Data Lake Storage Gen2** (hierarchical namespace, meaning real folders) | In a flat blob namespace, renames and ACLs (access lists) are expensive |
| Very fast NFS or SMB file shares for company apps | **Azure NetApp Files** or Azure Files premium (check the current docs for protocol support) | Standard Azure Files may be too slow for the target |
| Move rarely used data to cheaper tiers automatically | **Lifecycle management policies** | If people must move data by hand, it never happens |

"We copy everything to a second region," Amit says. "So it's no problem if I delete a file by mistake."

"Then you delete it twice," Rahul says.

> **Watch out!** Replication (copying) is not backup. If ransomware encrypts your data, or someone deletes it by mistake, GRS copies that to the second region. Also use soft delete, versioning, immutability or Azure Backup for blobs.

## Compute

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Lift and shift (move as they are) Windows or Linux servers with little change | **Virtual Machines** or **Virtual Machine Scale Sets** (groups of identical VMs), assessed with Azure Catalyst (formerly Azure Migrate) | Moving to PaaS is a full project, not a lift and shift |
| Web app or API, least administrative effort | **App Service** | VMs need patching. AKS needs a platform team |
| Short code that runs when an event happens, and costs nothing when idle | **Azure Functions** (Flex Consumption where VNet integration matters; check the current plan features) | An App Service plan that is always on costs money when idle |
| Microservices in containers, without running Kubernetes yourself | **Container Apps** | AKS gives you control, but then you have to run it |
| Full Kubernetes API, custom operators, detailed control of nodes (servers) | **AKS**, in the [Kubernetes and AKS track](#k8s-story) | Container Apps hides the Kubernetes API |
| Very large parallel or HPC (high-performance computing) batch jobs | **Azure Batch** | If you build VM pools yourself, you also need your own scheduler |
| Work that can be stopped at any time, at the lowest price | **Spot VMs** (spare capacity that Azure can take back) | Pay-as-you-go charges full price for work that can wait |
| Virtual desktops for staff | **Azure Virtual Desktop** | VMs with RDP open to the internet can be attacked |
| Separate hardware for compliance or licensing | **Azure Dedicated Host** | Shared hosts do not meet physical separation requirements |
| VMs must survive a zone failure | **VMs or scale sets spread across availability zones**, behind a Standard Load Balancer | An availability set only protects against rack failures inside one datacentre |
| Static website or single-page app | **Static Web Apps** or **Storage plus Front Door** | A VM or App Service plan for fixed files wastes money |

> 🔗 **Workload deep dive:** [Services · Ch 8 · The giant comparison table](#services-compute/h-the-giant-comparison-table) compares App Service, Functions, Container Apps and AKS fully. This page only adds the infrastructure signals.

## Data

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| New relational (table-based) app, least administration | **Azure SQL Database** | With SQL Server on a VM, patching, backups and HA (high availability) are your job |
| A single database that is used only sometimes, at unknown times | **Azure SQL Database serverless** | With fixed (provisioned) compute, you pay for idle hours |
| Very large databases, fast scaling and fast restores | **Azure SQL Database Hyperscale** | General Purpose has lower size limits (check current limits) |
| Move SQL Server that needs server-level features: SQL Agent, cross-database queries, CLR, linked servers | **Azure SQL Managed Instance** | Azure SQL Database works as one single database, and it lacks several server-level features |
| Needs access to the operating system, an unsupported feature or a specific SQL Server version | **SQL Server on Azure VMs** | PaaS options give no operating system access |
| Regional failover for Azure SQL with a connection string that does not change | **Failover groups** with the read-write listener | With active geo-replication alone, the app must change endpoints |
| Data spread worldwide, fast reads and writes, flexible schema (data shape) | **Cosmos DB** with multi-region writes, where write conflicts are acceptable | A relational database in one region cannot give local writes everywhere |
| Open-source relational database engine | **Azure Database for PostgreSQL flexible server** or MySQL flexible server | Database engines that you manage yourself on VMs |
| Planned data movement and ETL (extract, change, load) from many sources | **Azure Data Factory** (or Fabric Data Factory; check the current positioning) | Custom scripts on VMs |
| Large-scale analytics on a data lake (a big store of raw data) | **Data Lake Storage Gen2** with Databricks, Synapse or Fabric (check the current product positioning) | An OLTP database (made for transactions) used for analytics |
| A cache (fast temporary store) in front of the database | **Azure Managed Redis** (check the current docs for older Azure Cache for Redis tiers) | Going to the database for every read |
| Private access to any of these from on-premises | **Private endpoint plus hub DNS**, as in the private endpoints section | Public endpoints with IP firewall rules |

> 🔗 **Workload deep dive:** these two chapters explain Cosmos DB multi-region writes, conflict resolution and SQL failover groups at app level. See [System Design · Ch 11 · Cosmos DB: multi-region writes and conflict resolution](#sd-multi-region/h-cosmos-db-multi-region-writes-and-conflict-resolution) and [System Design · Ch 11 · Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups).

## Business continuity and disaster recovery

Two terms are used a lot here:

- RTO (recovery time objective): the longest time the system may be down.
- RPO (recovery point objective): the most data you may lose, measured in time.

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Restore files, VMs or databases after deletion, corruption (damaged data) or ransomware | **Azure Backup** to a Recovery Services vault or Backup vault, with soft delete, immutable vault and multi-user authorisation (a second person must approve) | Site Recovery copies the damage too. It is not a backup |
| Move VMs to another region with an RTO of minutes to hours | **Azure Site Recovery** with recovery plans | Restoring from backup takes longer and loses more data |
| Prove that DR works without touching production | **Site Recovery test failover into an isolated VNet** (a network cut off from the rest) | Failing over production for a practice run can cause a real outage |
| Restore backups in the second region during a regional outage | **GRS vault with cross-region restore** | An LRS or ZRS vault has no copy in a second region |
| VM backups more often than once a day | **Enhanced backup policy** (hourly options) | Standard policy is daily |
| Protect backups from a bad admin | **Immutable vault plus multi-user authorisation plus soft delete** | Otherwise an admin with vault rights could delete the backups |
| Survive a datacentre failure with no data loss | **Zone-redundant services** (ZRS storage, zone-redundant SQL, VMs spread across zones) | If everything is in one zone, it fails with that datacentre |
| Survive a regional outage, RPO of minutes | **Async geo-replication**: GZRS, SQL failover groups, Cosmos DB multi-region, plus Site Recovery for VMs | Zone redundancy alone stays in one region |
| RTO close to zero across regions | **Active-active in two regions** (both serve users) behind Front Door, with data designed for this | Active-passive (one region waits) needs a failover step. Active-active needs a data model that can handle it |
| Back up on-premises servers into Azure | **Azure Backup** with the right agent or server (check the current docs), managed centrally | Separate on-premises products leave backups outside Azure governance (central rules) |

The exam asks about Backup vs Site Recovery more than any other BCDR decision:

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

**Composite SLAs** (the combined uptime of several services).

- Services in a chain: multiply their SLAs.
- Independent copies side by side: multiply the unavailability (downtime share) of each copy.

Here is an example chain. The percentages are **example numbers only**. Look up the current SLA for each service before you use real numbers.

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
| One region, App Service then SQL in series (one after the other) | 0.9995 × 0.9999 | About 99.94% |
| Add Front Door in front, one region only | 0.9999 × 0.9994 | About 99.93% |
| Two regions in parallel (in theory) | 1 − (1 − 0.9994)² | About 99.99996% |
| Front Door in front of both regions | 0.9999 × 0.9999996 | About 99.99%, limited by Front Door |

"Every service here has 99.95% or more," Sandeep says. "So can we promise 99.95%?"

"Not with one region," Kiran says. "A customer needs all of them at the same moment. Look at the second row: about 99.93%."

> **Watch out!** The parallel number assumes that failures are independent and failover is instant. In real life, neither is true. Both regions share some things (identity, DNS, the deployment pipeline). It also takes time to detect a failure and switch. So promise a number below the theory number, and prove it with a drill (practice test).

> 🔗 **Workload deep dive:** RPO, RTO and the DR ladder, from backup-and-restore to active-active, are in [System Design · Ch 11 · The DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof). Broker (message server) failover is in [Messaging · Ch 4 · Geo-recovery: what to deploy and how to fail over](#messaging-service-bus/h-11-geo-recovery-what-to-deploy-and-how-to-fail-over).

Look at "zone-redundant only": quite fast and quite cheap. But it doesn't help when the whole region fails:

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
| A steady, 24/7 workload on a known VM size in one region, for years | **Reservation** (you commit to one VM type) for that SKU or family and region. Bigger discount | A savings plan gives a smaller discount. You pay for flexibility you do not need |
| Compute that moves between services, sizes or regions | **Savings plan for compute** (you commit to an hourly spend for 1 or 3 years) | A reservation stops applying when the SKU or region changes |
| Some compute is stable and some changes | **Reservations for the stable part, a savings plan for the rest**. Reservations apply first | With only one of them, you either get less discount or waste some |
| You already have Windows Server or SQL Server licences with Software Assurance (Microsoft's licence cover) | **Azure Hybrid Benefit** (use your own licences). It adds on top of reservations and savings plans | Neither commitment pays for the licence |
| Batch or test work that can be stopped | **Spot VMs** | Full-price compute for work that can be removed at any time |
| Development and test environments | **Azure dev/test pricing where eligible, auto-shutdown and sleep schedules** (check the current offer terms) | Non-production systems that run 24/7 |
| Stop costs from going too high | **Budgets with alerts and action groups** (who gets told, what runs), plus policy limits on SKUs | Budgets do not stop spending by themselves |
| Show which team caused which cost | **One subscription per workload, then required tags copied down by policy**, with cost exports | Tags alone, with nothing to enforce them |
| Reduce data transfer costs between zones | Nothing to do: **inter-zone (between zones) transfer has been free since May 2024** | "Avoid zones to save transfer cost" is old advice |
| Reduce data transfer costs between regions or to the internet | **Keep services that talk a lot in one region. Cache at Front Door. Avoid traffic that goes to another region and back through peering** | Traffic between regions and out to the internet still costs money |
| Reduce log ingestion (data coming in) cost | **Send only the logs you query to Analytics logs. Use cheaper log tiers and commitment tiers for the rest. Set retention (how long to keep) per table** (check the current tier names and limits) | Sending every detailed log to one workspace at full price |
| Reduce storage cost | **Lifecycle management to cool, cold and archive tiers**. Delete disks and snapshots that nothing uses | Paying hot-tier (frequent use) prices for data nobody reads |
| Find waste | **Azure Advisor and Cost Management**, checked every month by the owners | One-time clean-ups. The waste comes back |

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

> 🔗 **Workload deep dive:** this page only covers the architecture decisions. For the FinOps (cloud cost management) operating model, unit economics (cost per unit of business) and how to buy commitments, see two pages. They are [Enterprise Architecture · Ch 6 · Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) and [EA · Ch 6 · Tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second).

## Infrastructure as code

Infrastructure as code (IaC) means you describe Azure resources in files, then deploy from those files.

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Azure only, no state file to manage, new resource properties ready as soon as the API has them | **Bicep** (Azure's own IaC language) | Terraform needs a state backend (a place to store its state file). For new features it needs a provider release (or AzAPI) |
| Several clouds or SaaS providers, or a team that already knows Terraform | **Terraform with the AzureRM 5.x provider**, plus AzAPI for gaps | Bicep works with Azure only |
| Start an enterprise landing zone | **The ALZ (Azure landing zone) accelerator with Azure Verified Modules** (Microsoft-tested building blocks): Bicep AVM or Terraform AVM, both GA and the defaults | ALZ-Bicep (Classic) is deprecated (no longer recommended), removed from the accelerator and archives on 2027-02-16 |
| Manage a set of resources as one unit, delete removed resources, and block changes outside the pipeline | **Deployment stacks** with `actionOnUnmanage` and deny settings | Plain deployments leave old resources behind. Owners can remove locks |
| Share versioned templates between teams | **Template specs** or a **Bicep module registry** in Azure Container Registry | Copied and pasted templates slowly become different |
| Pipelines must sign in without secrets | **Workload identity federation (OIDC)** | Stored service principal (app account) secrets |
| See changes before you apply them | **`what-if`** for Bicep, **`terraform plan`** for Terraform, as a required pipeline step | Applying without looking |
| Detect portal drift (changes made by hand that do not match the code) | **Scheduled what-if or plan runs**, plus deny settings on stacks for platform resources | If you wait, you only find drift at the next deployment |
| Store Terraform state safely | **A remote backend in a private storage account**, with blob lease locking, versioning and soft delete, accessed with Entra ID | With local state or a shared drive, two people can damage it at the same time |
| Parameter files for each environment | **`.bicepparam` files** or Terraform variable files for each environment | One template with fixed values written in for each environment |
| Check templates against standards before deployment | **Linting (automatic code checks) and policy checks in CI**, plus Azure Policy as the last check at deploy time | Depending on human review only |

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

> **Aha!** Bicep or Terraform is more a team decision than a technical one. Both can build the same landing zone from the same Azure Verified Modules. The real questions are "what does the team already run well?" and "do we want a state file?". Pick one per layer. Do not use both on the same resources.

## Operations and hybrid

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| Central platform logs and security data | **A small number of Log Analytics workspaces in the Management subscription**. Teams see the logs of their own resources (resource-context access). Check the current workspace design guidance | One workspace per team costs much more, and you cannot easily connect events |
| Patch Azure VMs and on-premises servers on one schedule | **Azure Update Manager**. Add the on-premises servers through **Azure Arc** | A separate tool for each group of servers |
| Apply Azure Policy, RBAC and Defender to on-premises servers | **Azure Arc-enabled servers** | A VPN connection alone does not add servers to Resource Manager (Azure's management layer) |
| Govern Kubernetes clusters outside Azure | **Azure Arc-enabled Kubernetes**, in the [Kubernetes and AKS track](#k8s-story) | Separate scripts for each cluster |
| Every VM must be backed up | **A `deployIfNotExists` backup policy** for each landing zone, with a central backup vault design | Hoping that teams remember |
| Alerts on platform health | **Azure Monitor alerts with action groups**, deployed as code. The [Observability and SRE track](#sre-story) goes deeper | Alerts made by hand in the portal that nobody owns |

## Retirement and date watchlist

Checked December 2026. Past dates are included because old exam questions and old templates still use the retired SKUs. For example, a template from 2024 may still ask for a Basic public IP, and Azure now blocks new ones.

| Date | What happens | What to use instead |
|---|---|---|
| January 2025 | Azure CDN from Edgio retired | Front Door Standard or Premium |
| 2025-03-31 | New Basic SKU public IPs blocked | Standard SKU public IPs |
| 2025-04-01 | No new Front Door (classic) resources. From 2025-08-15 also no new domains, and the same for CDN Standard from Microsoft (classic) | Front Door Standard or Premium |
| 2025-09-30 | **Basic Load Balancer** and **Basic SKU public IP** retired | Standard Load Balancer, Standard public IP |
| 2026-02-16 | ALZ-Bicep (Classic) removed from the ALZ accelerator | Bicep AVM for Platform Landing Zone |
| 2026-03-31 | **Default outbound access** (automatic internet access) ends for new VNets. New VNets use private subnets by default. Existing VMs and VNets keep working | NAT Gateway, Load Balancer outbound rules, a public IP on the VM, or a firewall or NVA |
| 2026-04-28 | **Application Gateway v1** retired. Remaining v1 gateways have no SLA or support, and may be stopped and deleted | Application Gateway v2 |
| 2026-07-28 | AzureRM Terraform provider 5.0 GA. By default it no longer registers resource providers automatically. Preflight checks in `plan` are optional. Deprecated resources are removed | Plan the upgrade from 4.x. Register providers yourself |
| 2026-07-31 | Blueprints: no new definitions or versions | Template specs and deployment stacks |
| 2026-10-31 | Blueprints: no edits to definitions and no new assignments | As above |
| 2026-11-30 | AKS application routing add-on support for NGINX ended (see the [Kubernetes and AKS track](#k8s-story)) | Check the current AKS ingress guidance |
| 2026-12-31 | Blueprints: no edits to assignments | As above |
| **2027-01-31** | **Blueprints API switched off**. Remaining blueprint locks (deny assignments) removed | Deployment stacks with deny settings |
| 2027-02-16 | ALZ-Bicep (Classic) repository archived | Bicep AVM |
| 2027-02-26 | Application Gateway WAF rule sets CRS 3.0 and 3.1 reach end of support | DRS 2.2 (or CRS 3.2) |
| 2027-02-28 | The first **preview** versions of the Key Vault control-plane API retire. For the stable versions Microsoft put the date (it was 2027-02-27) off until further notice | API 2026-02-01 or later, Azure CLI 2.90+, Az PowerShell 16.3+. New vaults use Azure RBAC by default |
| 2027-03-26 | Front Door WAF DRS 1.x reaches end of support for existing policies (no new DRS 1.x policies since 2026-06-01) | DRS 2.2, GA on Application Gateway and Front Door in 2026 |
| **2027-03-31** | **Front Door (classic)** retired | Front Door Standard or Premium |
| 2027-09-30 | CDN Standard from Microsoft (classic) retired | Front Door Standard or Premium |

Look at the start of 2027. Blueprints end in January, and Front Door (classic) ends in March:

```mermaid
gantt
  title Azure infrastructure retirement watchlist
  dateFormat YYYY-MM-DD
  axisFormat %b %Y
  section Networking
  Basic Load Balancer and Basic public IP retired :milestone, m1, 2025-09-30, 0d
  Default outbound access ends for new VNets :milestone, m2, 2026-03-31, 0d
  Application Gateway v1 retired :milestone, m3, 2026-04-28, 0d
  Front Door classic closed to new profiles until retirement :fdc, 2025-04-01, 2027-03-31
  CDN Standard from Microsoft classic until retirement :cdn, 2025-08-15, 2027-09-30
  section Governance and IaC
  ALZ-Bicep Classic removed then archived :alz, 2026-02-16, 2027-02-16
  AzureRM 5.0 GA :milestone, m4, 2026-07-28, 0d
  Blueprints phased retirement :bp, 2026-07-31, 2027-01-31
  section Security
  Front Door WAF DRS 1.x support ends :milestone, m5, 2027-03-26, 0d
  Key Vault preview control-plane APIs start to retire :milestone, m6, 2027-02-28, 0d
```

> **AZ-305 exam tip:** Some answer options name a retired SKU (Basic Load Balancer, Application Gateway v1, Front Door classic, Blueprints). In a current exam, that option is almost certainly wrong. An older practice question may expect it. Learn the replacement anyway, because production uses the replacement.

## Limits to remember

These limits change a design most often. Only three rows were checked against the official pages in December 2026: DNS Private Resolver, Azure Firewall and private endpoint routing. **Every other number is from general knowledge: check current limits** on the Azure subscription and service limits page before you depend on it.

"I need eight addresses, so I took a /29," Amit says.

"Then you have three," Ritu says. "Azure keeps five in every subnet."

| Area | Limit or boundary | Why it matters |
|---|---|---|
| **DNS Private Resolver** | Per resolver: 5 inbound and 5 outbound endpoints. 2 forwarding rulesets per outbound endpoint. 1,000 rules per ruleset. 500 VNet links per ruleset. 6 target DNS servers per rule. 15 resolvers per subscription. About 10,000 queries per second per endpoint. Endpoint subnets must be /28 to /24 and used only for this | One resolver in the hub is usually enough for all your systems. Plan its own subnets in the IP plan |
| **Azure Firewall** | Basic about 250 Mbps with 2 fixed instances. Standard scales automatically up to 30 Gbps. Premium up to 100 Gbps. Speed is lower with IDPS and TLS inspection on (check the performance page) | Choose the SKU by features first, then by speed |
| **Private endpoint routing** | To override the private endpoint's /32 route, a UDR must be at least as broad as the VNet prefix. 0.0.0.0/0 does not do it. `privateEndpointNetworkPolicies` takes Disabled (default), NetworkSecurityGroupEnabled, RouteTableEnabled or Enabled | The firewall does not see private endpoint traffic unless you set this up on purpose |
| **VNet peering** | Non-transitive. The number of peerings per VNet is limited, about 500 by default, more with Virtual Network Manager (check current limits) | Hub-and-spoke has a maximum size. Reaching it is one reason to move to Virtual WAN or more hubs |
| **Management groups** | Up to six levels below the root. One parent per management group or subscription (check current limits) | Keep the tree shallow. Use it for policy, not to copy the company chart |
| **RBAC** | A limit on role assignments per subscription, about 4,000 (check current limits) | Assign roles to groups, not to single people |
| **Resource groups** | About 980 per subscription (check current limits) | One more reason to split by subscription |
| **Tags** | About 50 name-value pairs per resource, with length limits for names and values (check current limits) | Keep the list of required tags short |
| **Policy evaluation** | A new or changed assignment takes time to apply (minutes, usually up to about 30). The standard compliance scan runs about every 24 hours. You can start a scan yourself (check the current docs) | If a new `deny` does not block in the first minute, do not assume it failed |
| **Special subnets** | `GatewaySubnet` for VPN and ExpressRoute gateways (/27 or larger recommended), `AzureFirewallSubnet` (/26), `AzureBastionSubnet` (/26 or larger) (check the current docs) | Reserve these in the hub before anything else |
| **Subnets and addresses** | Azure keeps 5 addresses in every subnet for itself | A /29 gives you 3 usable addresses, not 8 |
| **Storage account names** | 3 to 24 characters, only lowercase letters and numbers, unique across all of Azure | Use no hyphens in the name pattern for storage |
| **Key Vault names** | 3 to 24 characters, unique across all of Azure. Soft delete keeps deleted names for the retention period (check the current docs) | Creating a vault again with the same name can fail until you purge (fully delete) the old one |

## Naming and tagging standard

AetherCorp uses the naming pattern of the Cloud Adoption Framework (CAF, Microsoft's cloud guidance): `type-workload-environment-region-instance`. It uses the short CAF resource codes. For example, `rg-routeplan-prod-uks-001` tells you the product, the environment and the region before you open it. For a code that isn't here, check the CAF abbreviation list for the current spelling.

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

Some rules matter more than the exact abbreviations:

- **Use short region codes, and use the same ones everywhere**: `uks` for UK South, `ukw` for UK West, `weu` for West Europe, `neu` for North Europe.
- **Take the environment from a fixed list**: `prod`, `stg`, `test`, `sbx`.
- **Check names with policy.** Use `deny` only where the name really matters (storage, Key Vault, DNS names). Elsewhere, use audit. To rename most Azure resources, you must create them again.

Policy enforces the tags. Resource groups must have them (`deny`). Resources copy them from the group (`modify`).

| Tag | Example | Who uses it |
|---|---|---|
| `owner` | `team-routeplan@aethercorp.example` | Everyone: who to call |
| `costCentre` | `CC-4120` | Seema: showback (show each team its cost) and chargeback (charge each team) |
| `workload` | `routeplan` | Cost reports and dashboards |
| `environment` | `prod` | Policy, cost and where alerts go |
| `dataClassification` | `confidential` | Sanjay: which controls apply |
| `criticality` | `tier1` | Kiran: backup policy and DR priority |
| `expiresOn` | `2027-03-31` (sandbox only) | Automatic clean-up |

> **Try this yourself:** In your own subscription, run a Resource Graph query for resources with no `owner` tag. The percentage shows how mature your governance is. It shows this better than the number of policies.

## Rules of thumb

1. **Use subscriptions to separate ownership, cost and limits.** Use resource groups for things that are created and deleted together. For example, ShipTrack in production has its own subscription, and a trial web app shares a group with its database. Do not swap these.
2. **Assign policy at the highest scope where the rule is true for everything below.** This is usually a management group. It is almost never the tenant root.
3. **Audit first, deny second.** Start a new rule as `audit`. Fix what it finds. Then change to `deny`.
4. **`deny` prevents, `modify` and `deployIfNotExists` fix, `audit` only tells you.** Match the effect to the action word in the requirement.
5. **Remediation tasks let `modify` and `deployIfNotExists` reach existing resources.** Without one, only new and updated resources are fixed.
6. **Nobody needs the Owner role all the time.** Use PIM to switch it on when needed. Keep monitored break-glass (emergency only) accounts.
7. **Deployment stacks replace Blueprints.** Do not build anything new on Blueprints. The API goes off on 2027-01-31.
8. **Plan IP addresses before you build the first spoke.** Include on-premises ranges, every region you might use, and room to grow.
9. **Peering is not transitive.** If two spokes must talk, send them through the hub firewall, or connect them on purpose.
10. **Decide how each subnet reaches the internet.** New VNets have no default outbound access now.
11. **Design private DNS before the first private endpoint.** Use one set of `privatelink` zones. Link them where the name lookup happens. Let policy create the records.
12. **Use private endpoints for anything that on-premises or other VNets need.** Use service endpoints only as a cheap protection for the same subnet.
13. **On-premises finds Azure private names through the DNS Private Resolver inbound endpoint.** Azure finds on-premises names through an outbound endpoint and a forwarding ruleset.
14. **"Must not traverse the internet" rules out VPN.** "Must be encrypted" does not rule out ExpressRoute, but it adds IPsec or MACsec.
15. **One ExpressRoute circuit means one peering location.** To survive failures, use two locations, Metro, or a VPN backup.
16. **Virtual WAN is for large setups**: many branches, several hub regions, any-to-any traffic. Two VNets and one datacentre do not need it.
17. **Pick by traffic type.** Front Door for global HTTP. Traffic Manager for other global traffic. Application Gateway for regional HTTP. Load Balancer for regional L4.
18. **Use one WAF layer.** Add a second one only with a clear reason.
19. **Never design with a retired SKU.** No Basic Load Balancer, no Basic public IP, no Application Gateway v1, no Front Door classic.
20. **Zones protect against a datacentre failure. Regions protect against a regional failure.** Check which one the requirement asks for.
21. **Inter-zone data transfer is free.** Cost is no longer a reason to avoid spreading across zones.
22. **Replication is not backup.** GRS copies the ransomware too.
23. **Use backup for history and Site Recovery for regions.** Most tier-1 (most important) systems need both.
24. **If you have not tested a DR plan, you do not know that it works.** Use Site Recovery test failover into an isolated VNet, on a schedule.
25. **Multiply the SLAs of services in a chain.** Each extra service lowers the total. Promise less than the theory number.
26. **Use reservations for the stable part and savings plans for the changing part.** Use pay-as-you-go and Spot for the rest. Reservations apply first.
27. **Azure Hybrid Benefit adds on top of both commitments**, because neither of them pays for licences.
28. **Budgets only send alerts. They do not stop spending.** Also add policy limits on SKUs and regions.
29. **Traffic between regions and out to the internet is a hidden cost.** Draw where the data goes before you choose regions.
30. **Only log what you will query.** Data coming in is usually the biggest monitoring cost. Set tiers and retention for each table.
31. **Use Bicep or Terraform for each layer. Never use both on the same resource.**
32. **Keep no secrets in pipelines.** Use workload identity federation for deployments and managed identities for workloads.
33. **Treat Terraform state like production data.** Keep it private, locked, versioned and backed up.
34. **Start landing zones from the ALZ accelerator with Azure Verified Modules.** Do not start from ALZ-Bicep (Classic) or an empty page.
35. **Add on-premises servers to Azure governance with Arc.** Then Leeds and Azure follow the same policy, patching and backup rules.
36. **In a design review, say that numbers can change.** Limits, SLAs and prices change. Give the page and the date you checked it.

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
