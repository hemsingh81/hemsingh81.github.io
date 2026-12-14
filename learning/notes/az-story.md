---
title: The AetherCorp story and cross-link map
track: Azure Infrastructure
date: 2026-12-02
summary: The premise, cast, crisis map and target architecture behind a story-driven Azure infrastructure and AZ-305 masterclass, plus an exam map and every link this track makes into the workload tutorials elsewhere on the site.
---

## In short

This track teaches **Azure core infrastructure and AZ-305 solution design**: the resource hierarchy, landing zones, hub-and-spoke networking, private endpoints and DNS, load balancing, Bicep and Terraform, Azure Policy, business continuity and disaster recovery (BCDR), cost architecture and hybrid operations. It's the single place on this site where those topics are taught in depth. Other tracks link here when they need a landing zone, a hub or a private DNS zone.

It does it through one story. You're the new principal Azure architect at **AetherCorp**, a fast-growing logistics and manufacturing software company. It runs everything in one Azure subscription that nobody designed, plus an on-premises datacentre in Leeds. Over eight months you turn that "Wild West" into an enterprise-scale Azure landing zone that an auditor can read, a finance controller can trust and an engineer can deploy to without a ticket.

Every chapter follows the same five steps:

1. a real outage or audit blocker;
2. how Azure actually does it under the hood;
3. boundaries, limits and the Well-Architected lens;
4. an AZ-305 decision matrix;
5. infrastructure as code you can copy.

This page is your map. It sets up the story and the people, shows the architecture you're heading for, maps the AZ-305 exam onto the chapters, and lists exactly where workload-level depth already lives in the other tracks, so this track never teaches the same thing twice.

## Week 1: the Monday the internet found us

It's 8:47 a.m. on your first Monday, and you haven't found the coffee machine yet.

Your laptop is still enrolling when Akhil Dhar, the security architect, sits down opposite you with his own laptop open and turned round.

"Before your induction," he says, "you should read this."

It's an email to AetherCorp's security inbox, sent at 2:14 a.m. by an independent security researcher. It's polite and it's precise. While scanning for publicly listable blob containers, the researcher found one called `customer-exports` in a storage account named `aetherprodexports`. It holds about 3,000 CSV files: shipment manifests for AetherCorp's B2B customers, with delivery addresses, contact names and phone numbers. Anonymous list and read access are both on. The researcher has downloaded nothing beyond the listing and asks for an acknowledgement within 72 hours.

By 9:30 the container is private. By 10:15 Akhil has the activity log. The storage account was created eight months ago by Bhuvan Kini, an application developer, from the Azure portal.

Bhuvan comes to the meeting room at 11. He looks as though he hasn't slept, though he only found out an hour ago.

"I needed a partner to pull an export for a pilot," he says. "Their tool couldn't do SAS tokens. I set the container to public 'for an afternoon', and then the pilot got cancelled and I forgot." He swallows. "It's my fault."

You shake your head before Akhil can answer.

"You made one click on a Tuesday afternoon," you say. "The platform let you make it, never warned you, never noticed for eight months and never stopped anyone else making the same click. That's not a Bhuvan problem. That's a platform problem, and the platform is now my job."

Akhil nods slowly. He's been saying something like this for a year.

> **Aha!** In a well-governed estate, Bhuvan's click would have failed. An Azure Policy assignment with the `deny` effect on "storage accounts should prevent anonymous blob access" stops the setting being changed at all, at every subscription under a management group. Governance isn't a review meeting. It's the platform refusing to do the dangerous thing. That's [Chapter 1](#az-hierarchy-alz) and [Chapter 2](#az-governance-policy).

At 2 p.m. Sunanda Ghai, the finance controller, finds you. She has a printout, which tells you how seriously she's taking this.

"Last quarter's Azure invoice," she says. "**£180,000** more than forecast. Most of it is a line called 'bandwidth'. The engineering managers say it isn't theirs. The data team says it isn't theirs. Everything is in one subscription, so I can't even tell whose it is. Can you?"

You look at the invoice. One subscription, no tags on most resources, and a cost line you can't attribute to anyone. "Not this week," you say honestly. "I can't split a bill that was never split. But I promise you an answer, and a bill that explains itself from now on."

At 4:30 p.m. Jitendra Kaul, the CIO, calls you in. He's had the researcher's email forwarded twice.

"Here's the context you need," he says. "Our two biggest customers have both asked for our ISO 27001 surveillance audit evidence, and one wants a SOC 2 Type II report next year. The external auditor arrives in **six months** for a pre-assessment. I need a platform I can show them: who can do what, where the data is, how we'd recover, what it costs. Today I couldn't answer any of those for Azure." He pauses. "And I don't want a project that stops the engineers shipping. Can you do both?"

"Yes," you say. "If we stop treating Azure as one big shared folder, and start treating the platform as a product."

Here's how that first week went:

```mermaid
timeline
  title Week 1 at AetherCorp
  Monday 08.47 : A researcher's email reports a public blob container : 3,000 customer manifests readable anonymously
  Monday 09.30 : Container made private : Activity log traced to one portal click eight months ago
  Monday 14.00 : Sunanda brings the invoice : £180K over forecast, mostly bandwidth, nobody owns it
  Monday 16.30 : Jitendra sets the deadline : Auditor pre-assessment in six months
  Wednesday : Madhuri reports the VNet address space is nearly full : Two ranges overlap with Leeds
  Friday : You present the plan : Landing zone first, then network, then everything else
```

By Friday you've walked the estate end to end. What you found is what this whole track fixes.

## The premise

### What AetherCorp is

AetherCorp builds **B2B logistics and manufacturing software**: route planning, warehouse management and shop-floor scheduling for mid-sized manufacturers and hauliers in the UK and the EU. It has about **1,200 staff**, of whom **300 are engineers** across fourteen product teams.

| Fact | Detail |
|---|---|
| **Customers** | About 400 business customers in the UK and the EU, several with contracts that require data to stay in the UK or the EU |
| **Products** | RoutePlan (SaaS route optimisation), WareFlow (warehouse management), ShopFloor (manufacturing scheduling, partly on-premises at customer sites) |
| **Azure** | One subscription, created six years ago on a company credit card and moved to an Enterprise Agreement later. Around 2,400 resources. Regions: UK South mostly, a few things in West Europe |
| **On-premises** | A datacentre in **Leeds** with about 300 VMware VMs, the legacy ERP, Active Directory, a SQL Server estate and the file servers. Connected to Azure by one site-to-site VPN |
| **People who run it** | A five-person platform team that is really a ticket queue, one network engineer, one DBA, one security architect and an operations team that mostly looks after Leeds |
| **The commercial pressure** | Enterprise customers asking for ISO 27001 and SOC 2 evidence, a six-month audit deadline, and a finance controller who can't explain the bill |

> **Watch out!** The companies, incidents and amounts in this track are illustrative. Every pound figure is an example, not a real price. The Azure services, features and retirement dates are real and checked as of December 2026, but Azure moves quickly: check limits, SKUs and API versions against Microsoft Learn before you build.

### The Wild West you inherit

Here's what one subscription for everything looks like in practice:

```mermaid
flowchart TB
  subgraph sub["One subscription: AetherCorp-Prod, really everything"]
    subgraph rgs["About 140 resource groups, no naming standard"]
      app["App Service<br/>RoutePlan, prod and test side by side"]
      sql["Azure SQL<br/>public endpoint, firewall rule 0.0.0.0"]
      st["Storage account<br/>anonymous blob access allowed"]
      vm["Virtual Machines<br/>WareFlow, oversized, never stopped"]
    end
    vnet["Virtual Network<br/>10.0.0.0/16, nearly full"]
    owners["41 people with Owner<br/>on the whole subscription"]
  end
  vpn["VPN Gateway<br/>one tunnel to Leeds"]
  leeds["Leeds datacentre<br/>10.0.0.0/8 in places"]
  inet["The internet"]
  vnet --> vpn
  vpn --> leeds
  inet -->|"anyone can list the container"| st
  inet -->|"SQL reachable from anywhere"| sql
```

The audit Friday turned up nine problems, which became the nine chapters:

- **No separation.** Production, test, development and experiments share one subscription. Costs, access and policies can't be split by environment, product or team.
- **Owner everywhere.** 41 people hold Owner on the whole subscription, including three former contractors. Nobody uses Privileged Identity Management (PIM).
- **Policies on a wiki.** There's a "Cloud Standards" wiki page with 60 rules. Nothing enforces any of them. Someone once built an Azure Blueprint for it, which is now heading for retirement.
- **One VNet, no plan.** A single 10.0.0.0/16 VNet is 94% allocated. Two of its ranges overlap with Leeds, so some on-premises servers can't be reached from Azure at all.
- **Public data services.** Azure SQL, storage and Key Vault are all reachable from the internet, guarded by firewall rules nobody reviews.
- **Click-ops.** Almost everything was built in the portal. The three Terraform repositories that exist disagree with reality.
- **Untested recovery.** There are backups, but nobody has restored one. The disaster recovery plan is a document that names a region the company doesn't use.
- **An unexplained bill.** Data transfer, NAT, idle disks and logging costs that nobody owns.
- **An invisible datacentre.** Leeds is patched by hand, backed up by a different product, and completely invisible to Azure governance.

### Why the platform must be a product

The temptation, in week 1, is to lock everything down: remove Owner from everyone, make every change a ticket, and route every deployment through the platform team. You'd pass the audit and lose the engineers. Within a quarter, teams would be building in personal subscriptions on company cards, and you'd have a second Wild West with less visibility than the first.

The landing zone you're going to build works the other way round:

| Wild West habit | Ticket-queue overcorrection | Landing-zone answer |
|---|---|---|
| Everyone is Owner on everything | Nobody but the platform team can change anything | Each team owns its own subscriptions, inside guardrails set at the management group |
| Rules live on a wiki | Rules live in a review board that meets fortnightly | Rules are Azure Policy assignments that deny, audit or fix things automatically |
| One shared VNet | Every subnet request is a ticket | Spokes come from a vending pipeline, with addresses from an IP plan |
| Data services on the public internet | Nothing new is allowed until security reviews it | Private endpoints and private DNS are the default, built into the templates |
| Nobody knows the bill | Finance blocks spending | Every subscription has an owner, tags, a budget and a monthly review |

> **AZ-305 exam tip:** The exam rewards designs that **enable** teams within guardrails, not designs that centralise every change. When a scenario says "developers must be able to deploy their own resources" *and* "the company must enforce compliance", the answer is almost always management groups plus Azure Policy plus RBAC at the right scope, not a manual approval process.

## Meet the cast

| Who | Role | What they want | Where they matter most |
|---|---|---|---|
| **Jitendra Kaul** | CIO and sponsor | An audit-ready platform in six months, without slowing delivery | Every chapter; the reviews and the trade-off calls |
| **Ishwar Batra** | Cloud platform lead | A landing zone the team can run as a product, all in code | [Ch 1](#az-hierarchy-alz), [Ch 2](#az-governance-policy), [Ch 6](#az-iac) |
| **Madhuri Sule** | Network engineer | A hub she can reason about: firewall, DNS, ExpressRoute and an IP plan that doesn't collide with Leeds | [Ch 3](#az-hub-spoke), [Ch 4](#az-private-endpoints-dns), [Ch 5](#az-load-balancing) |
| **Akhil Dhar** | Security architect | No public data services, least privilege and evidence he can hand an auditor | [Ch 1](#az-hierarchy-alz), [Ch 2](#az-governance-policy), [Ch 4](#az-private-endpoints-dns) |
| **Sunanda Ghai** | Finance controller | A bill that explains itself, budgets per team and no more £180K surprises | [Ch 8](#az-cost) |
| **Bhuvan Kini** | Application developer | To ship RoutePlan features without being the next incident, and to be trusted again | [Ch 1](#az-hierarchy-alz), [Ch 6](#az-iac) |
| **Lalit Moorthy** | Database administrator | Private Azure SQL that actually resolves privately, and failover he has tested | [Ch 4](#az-private-endpoints-dns), [Ch 7](#az-bcdr) |
| **Payal Bakshi** | Operations and SRE lead | Backups she can prove, DR drills that pass and one way to patch Azure and Leeds | [Ch 7](#az-bcdr), [Ch 9](#az-ops-hybrid) |
| **You** | AetherCorp's new principal Azure architect | A platform that's safe by default and fast to use | Everywhere |

Anyone else in the story (the security researcher, the external auditor, the account team at Microsoft, a customer's procurement lead) appears by role only.

Here's who owns which part of the target platform. Notice that nobody owns "Azure" as a whole: ownership follows the hierarchy.

```mermaid
flowchart LR
  jk["Jitendra Kaul<br/>sponsor, risk owner"]
  ib["Ishwar Batra<br/>platform landing zone and IaC"]
  ms["Madhuri Sule<br/>connectivity subscription"]
  ad["Akhil Dhar<br/>security baseline and policy"]
  sg["Sunanda Ghai<br/>budgets and showback"]
  pb["Payal Bakshi<br/>management subscription,<br/>backup and patching"]
  lm["Lalit Moorthy<br/>data platform in the spokes"]
  bk["Bhuvan Kini<br/>RoutePlan landing zone"]
  jk --> ib
  jk --> ad
  jk --> sg
  ib --> ms
  ib --> pb
  ad -.->|"policy guardrails"| bk
  ms -.->|"peering and DNS"| lm
  sg -.->|"budget alerts"| bk
```

> **Try this yourself:** Before you read on, write down who owns the network, the security baseline, the budgets and the backups in your own Azure estate. If the honest answer to any of them is "everyone" or "the platform team, via tickets", that's the chapter to start with.

## The crisis map

Each chapter opens with the next thing that goes wrong. The crises build on each other: you can't fix DNS before you have a hub, and you can't explain the bill before you have subscriptions and tags.

| Ch | When | The crisis | What you build | Chapter |
|---|---|---|---|---|
| 1 | Week 1 | Bhuvan's public storage account. One subscription for everything, so production, development and costs can't be separated | Management groups, subscriptions per workload and environment, the Azure Landing Zone reference architecture, subscription vending | [Resource hierarchy, management groups and landing zones](#az-hierarchy-alz) |
| 2 | Month 1 | An Owner deletes a production resource group. The 60 rules exist only as a wiki page. A Blueprint-based setup is heading for retirement | Azure Policy initiatives with deny and remediation, RBAC at the right scope, PIM, locks, deployment stacks to replace Blueprints | [Governance as code: Azure Policy, RBAC and deployment stacks](#az-governance-policy) |
| 3 | Month 2 | The VNet runs out of IPs. Ranges overlap with Leeds. Someone assumed peering was transitive. The VPN drops during the nightly backup window | An IP address plan, hub-and-spoke with Azure Firewall, user-defined routes, a VPN and ExpressRoute design, and a Virtual WAN comparison | [Hub-and-spoke, VNet peering, Virtual WAN and hybrid connectivity](#az-hub-spoke) |
| 4 | Month 3 | Lalit adds a private endpoint to Azure SQL. Peered spokes and Leeds still resolve the public IP, and the app breaks at 9 a.m. | Private DNS zones in the hub, DNS Private Resolver, conditional forwarders from Leeds, policy-driven DNS records | [Private endpoints, Private Link and the split-horizon DNS trap](#az-private-endpoints-dns) |
| 5 | Month 4 | EU customers are slow. Someone puts Traffic Manager in front of an HTTP app, then adds a WAF at the edge *and* in the region | Front Door with origin groups, Application Gateway where it belongs, Load Balancer for L4, one WAF layer with a reason | [Global and regional load balancing](#az-load-balancing) |
| 6 | Month 5 | Portal changes drift from code. Two people corrupt a Terraform state file at once. Secrets live in pipeline variables | Bicep and Terraform modules from Azure Verified Modules, remote state with locking, OIDC workload identity federation, drift detection | [Bicep vs Terraform and platform automation](#az-iac) |
| 7 | Month 6 | A regional dependency fails. The RTO was never tested. The composite SLA is lower than the one sold to customers | Availability zones, Azure Backup, Azure Site Recovery, storage and database replication, composite SLA maths, DR drills | [Availability zones, BCDR and composite SLAs](#az-bcdr) |
| 8 | Month 7 | Sunanda's £180K data-transfer and NAT surprise is finally traced, along with orphaned disks, oversized SKUs and runaway log ingestion | Cost-aware network design, tagging and budgets as policy, reservations and savings plans, Azure Hybrid Benefit, log tiers | [Cloud economics and cost optimisation architecture](#az-cost) |
| 9 | Month 8 | Patching chaos across Azure and Leeds. Backups aren't centrally governed. The Leeds estate is invisible to Azure governance | A platform monitoring baseline, Azure Update Manager, central Azure Backup, Azure Arc for servers and Kubernetes, an operations RACI | [Operations baseline and hybrid with Azure Arc](#az-ops-hybrid) |
| I | Any time | Foundations under interview pressure | Model answers on hierarchy, networking, storage and IaC basics | [Interview bank · Tier 1](#az-interview-tier1) |
| II | Any time | The traps interviewers love | Private endpoints, policy, load balancing and SLA maths | [Interview bank · Tier 2](#az-interview-tier2) |
| III | Any time | Whole-platform design rounds | AZ-305 architect scenarios, start to finish | [Interview bank · Tier 3](#az-interview-tier3) |

You might wonder why the £180K bill, which arrives in week 1, isn't fixed until Chapter 8. It's because you can't. A bill is a picture of an architecture. Until there are subscriptions per workload, a tagging policy and a hub where traffic is visible, there's nothing to attribute the cost to. In month 7, with the landing zone in place, the cause takes Sunanda and Madhuri two days to find. Chapter 8 tells you what it was.

The crises also form a dependency chain. This is the order you have to fix them in, and why:

```mermaid
stateDiagram-v2
  state "Wild West, one subscription" as Wild
  state "Hierarchy and subscriptions" as Hier
  state "Guardrails as policy" as Guard
  state "Hub-and-spoke network" as Net
  state "Private endpoints and DNS" as Priv
  state "Global and regional traffic" as Edge
  state "Everything in code" as Code
  state "Tested resilience" as Res
  state "An explainable bill" as Cost
  state "One operations model" as Ops
  [*] --> Wild
  Wild --> Hier: Ch 1, the public container
  Hier --> Guard: Ch 2, the deleted resource group
  Guard --> Net: Ch 3, out of IPs
  Net --> Priv: Ch 4, the 9 a.m. DNS outage
  Priv --> Edge: Ch 5, slow EU customers
  Edge --> Code: Ch 6, drift and broken state
  Code --> Res: Ch 7, the untested RTO
  Res --> Cost: Ch 8, the £180K bill
  Cost --> Ops: Ch 9, Leeds and patching
  Ops --> [*]: audit-ready platform
```

## The target architecture

This section is the picture on the box. Each chapter builds one part of it.

### From Wild West to landing zone

The core move is from one subscription with everything inside it to a **hierarchy of management groups**, each subscription a unit of ownership, policy and cost. This is the shape of the Azure Landing Zone (ALZ) reference architecture from Microsoft's Cloud Adoption Framework, which AetherCorp adopts almost unchanged:

```mermaid
flowchart TB
  root["Tenant root group"]
  int["AetherCorp<br/>intermediate root"]
  subgraph plat["Platform"]
    mgmt["Management<br/>Log Analytics, Automation"]
    conn["Connectivity<br/>hub, Azure Firewall, DNS"]
    idn["Identity<br/>domain controllers"]
    sec["Security<br/>Sentinel and security tooling"]
  end
  subgraph lz["Landing zones"]
    corp["Corp<br/>private, connected to the hub"]
    online["Online<br/>internet-facing workloads"]
  end
  sbx["Sandbox<br/>experiments, no hub access"]
  dec["Decommissioned<br/>on the way out"]
  root --> int
  int --> plat
  int --> lz
  int --> sbx
  int --> dec
```

A few things to notice, all taught in [Chapter 1](#az-hierarchy-alz):

- **Platform vs landing zones.** The platform subscriptions are owned by Ishwar's team and Madhuri. Application landing zones are owned by product teams like Bhuvan's.
- **Corp vs Online.** Corp landing zones are private and connected to the hub. Online landing zones can expose things to the internet, through approved front doors only.
- **The Security management group** is a recent addition to the ALZ hierarchy (announced in July 2025) for a dedicated Security subscription that holds Sentinel and similar tooling. Existing estates can adopt it optionally; AetherCorp, starting fresh, does.
- **Sandbox** subscriptions let engineers experiment freely, with a budget and no route to production data.
- **Decommissioned** holds subscriptions on their way out, with policies that stop anything new being created.

The relationships underneath are simple, and the exam tests them constantly:

```mermaid
erDiagram
  TENANT ||--|| ROOT_MANAGEMENT_GROUP : "has exactly one"
  ROOT_MANAGEMENT_GROUP ||--o{ MANAGEMENT_GROUP : "contains"
  MANAGEMENT_GROUP ||--o{ MANAGEMENT_GROUP : "nests a few levels deep"
  MANAGEMENT_GROUP ||--o{ SUBSCRIPTION : "contains"
  SUBSCRIPTION ||--o{ RESOURCE_GROUP : "contains"
  RESOURCE_GROUP ||--o{ RESOURCE : "contains"
  POLICY_ASSIGNMENT }o--|| MANAGEMENT_GROUP : "inherited downwards"
  ROLE_ASSIGNMENT }o--|| SUBSCRIPTION : "inherited downwards"
  BUDGET }o--|| SUBSCRIPTION : "scoped to"
```

> **Aha!** Policy and RBAC both **inherit downwards**. Assign "deny public blob access" once at the AetherCorp intermediate root, and every subscription created in the future gets it automatically. That's why Bhuvan's click becomes impossible, not merely discouraged.

### Hub-and-spoke with the Leeds datacentre

Once the hierarchy exists, the network follows it. The Connectivity subscription holds a **hub VNet** with Azure Firewall, the gateways to Leeds and the DNS Private Resolver. Each application landing zone gets its own **spoke VNet**, peered to the hub, with addresses from a plan that never overlaps with Leeds.

```mermaid
flowchart LR
  subgraph onprem["Leeds datacentre, 172.16.0.0/16"]
    dc["Domain controllers<br/>and DNS servers"]
    erp["Legacy ERP<br/>and SQL Server"]
  end
  subgraph hub["Hub VNet in UK South, 10.100.0.0/22"]
    er["ExpressRoute gateway"]
    vpng["VPN Gateway<br/>backup path"]
    fw["Azure Firewall<br/>Premium"]
    res["Azure DNS Private Resolver<br/>inbound and outbound"]
    bas["Bastion"]
  end
  subgraph s1["Spoke: RoutePlan prod, 10.110.0.0/20"]
    rp["App Service<br/>with VNet integration"]
    pe1["Private Endpoint<br/>Azure SQL"]
  end
  subgraph s2["Spoke: WareFlow prod, 10.111.0.0/20"]
    wf["Virtual Machine Scale Sets<br/>WareFlow"]
  end
  onprem ==>|"ExpressRoute, VPN as backup"| er
  er --> fw
  fw -->|"peering plus UDR"| s1
  fw -->|"peering plus UDR"| s2
  s1 -.->|"spoke to spoke only via the firewall"| fw
```

Three rules hold this picture together, and [Chapter 3](#az-hub-spoke) explains each in depth:

1. **Peering isn't transitive.** Spoke 1 can't reach spoke 2 just because both peer with the hub. Traffic between spokes goes through Azure Firewall because user-defined routes (UDRs) send it there. That's a feature: it's where you inspect and log it.
2. **Addresses come from a plan.** Madhuri's IP plan gives each region a large block and each spoke a slice, and reserves Leeds ranges so they never collide again.
3. **One way out.** Spokes don't get their own internet egress. Since new VNets now default to private subnets with no implicit outbound access, egress is always an explicit decision: through the firewall, or a NAT Gateway where the design calls for one.

When does AetherCorp choose **Virtual WAN** instead? Chapter 3 answers that properly. The short version: with one hub region, one datacentre and a dozen spokes, a customer-managed hub is simpler and cheaper to reason about. Virtual WAN earns its keep with many branches, several hub regions and a need for any-to-any transit with routing intent.

### Hybrid DNS: one name, two answers

The DNS design is the part most people get wrong, and it's the crisis of [Chapter 4](#az-private-endpoints-dns). When Lalit adds a private endpoint to Azure SQL, the database gets a private IP in a spoke. But the name `aether-sql.database.windows.net` still has to resolve to that **private** IP from three places: the spoke itself, every other peered spoke and Leeds. Get it wrong in any one of them and the client resolves the public IP, which is now blocked, and the app fails.

Here's the working path from Leeds after the fix:

```mermaid
sequenceDiagram
  participant App as ERP server in Leeds
  participant OnDNS as Leeds DNS server
  participant Inb as DNS Private Resolver inbound endpoint
  participant AzDNS as Azure DNS 168.63.129.16
  participant Zone as Private DNS zone privatelink.database.windows.net
  App->>OnDNS: resolve aether-sql.database.windows.net
  OnDNS->>OnDNS: public DNS says CNAME to aether-sql.privatelink.database.windows.net
  OnDNS->>Inb: conditional forwarder for database.windows.net over ExpressRoute
  Inb->>AzDNS: query from inside the hub VNet
  AzDNS->>Zone: zone is linked to the hub VNet
  Zone-->>AzDNS: A record 10.110.4.5
  AzDNS-->>Inb: 10.110.4.5
  Inb-->>OnDNS: 10.110.4.5
  OnDNS-->>App: 10.110.4.5, the private endpoint
  App->>App: connects privately over ExpressRoute
```

And here's what happened at 9 a.m. in month 3, before the fix, when Leeds still asked public DNS:

```mermaid
sequenceDiagram
  participant App as ERP server in Leeds
  participant OnDNS as Leeds DNS server
  participant Pub as Public DNS
  participant Sql as Azure SQL public endpoint
  App->>OnDNS: resolve aether-sql.database.windows.net
  OnDNS->>Pub: forward to the internet resolvers
  Pub-->>OnDNS: CNAME to the privatelink name, then a public IP
  OnDNS-->>App: the public IP
  App->>Sql: connect over the internet
  Sql-->>App: denied, public network access is disabled
  Note over App,Sql: The private endpoint works perfectly. Only the name lookup is wrong.
```

> **Watch out!** A private endpoint without the right DNS is worse than no private endpoint. Once you disable public network access, every client that still resolves the public IP breaks. Design DNS **before** you create the first private endpoint, not after the first outage.

> 🔗 **Workload deep dive:** How DNS works in general, from recursive resolvers to TTLs, is covered in [System Design · Ch 1 · DNS: the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book). This track adds the Azure-specific split-horizon design: private DNS zones, `168.63.129.16`, DNS Private Resolver and conditional forwarding from on-premises.

### Resilience and cost at a glance

The last part of the target architecture is the hardest to draw, because it's a set of trade-offs rather than boxes. Every workload sits somewhere between "cheap and fragile" and "resilient and expensive", and the job is to put each one where its business need says it should be, not where habit put it.

```mermaid
quadrantChart
  title AetherCorp workloads, cost vs resilience, illustrative
  x-axis Lower monthly cost --> Higher monthly cost
  y-axis Lower resilience --> Higher resilience
  quadrant-1 Paying for resilience it needs
  quadrant-2 Resilient and lean, the goal
  quadrant-3 Fine for non-critical work
  quadrant-4 Paying a lot for little
  RoutePlan before: [0.55, 0.30]
  RoutePlan after: [0.65, 0.82]
  WareFlow VMs before: [0.85, 0.35]
  WareFlow VMs after: [0.50, 0.65]
  Internal wiki: [0.15, 0.20]
  Sandbox subscriptions: [0.10, 0.10]
  Hub and firewall: [0.70, 0.88]
```

RoutePlan, the customer-facing SaaS, moves up: zone-redundant, with a tested failover to a second region, at a modest extra cost. WareFlow's oversized, never-stopped VMs move left *and* up: right-sized, zone-spread and backed up properly. The internal wiki stays cheap and simple, because its business need is low. That's [Chapter 7](#az-bcdr) and [Chapter 8](#az-cost) in one picture.

### The whole journey as a timeline

```mermaid
timeline
  title AetherCorp from Wild West to landing zone
  Week 1 : Public container closed : Plan agreed with Jitendra
  Month 1 : Management groups and first policies : Owner removed from 38 people, PIM for the rest
  Month 2 : IP plan and hub VNet : Spokes peered, Azure Firewall in the path
  Month 3 : Private endpoints with hub DNS : DNS Private Resolver for Leeds
  Month 4 : Front Door for RoutePlan in the EU : One WAF layer, with a reason
  Month 5 : Platform in Bicep and Terraform : OIDC pipelines, no secrets
  Month 6 : Zones, Backup and Site Recovery : First DR drill passes
  Month 7 : The £180K bill traced and fixed : Budgets and showback per team
  Month 8 : Update Manager and Azure Arc for Leeds : Auditor pre-assessment passes
```

> **Mini-challenge:** AetherCorp has one hub in UK South. Its EU customers are served from West Europe by Front Door, but the data stays in the UK. A product manager asks for a West Europe spoke "for performance". What do you need to check before saying yes?
>
> <details><summary>Answer</summary>
>
> Four things. First, data residency: some EU contracts may require EU data to stay in the EU, while others accept the UK, so a spoke there could be a requirement rather than a nice-to-have, or a compliance problem if UK-only data ends up in it. Second, the network: a West Europe spoke peered to a UK South hub means cross-region (global) peering, which is billed per GB in both directions, and every spoke-to-spoke or spoke-to-Leeds flow crosses the firewall in UK South, which adds latency and cost. That's often the moment to add a second hub. Third, where the latency actually is: if the slow part is the database round trip, moving compute to West Europe while the data stays in UK South makes it *worse*. Fourth, BCDR: a second region could double as the DR target, which changes the design. Chapters 3, 5, 7 and 8 each cover one of these.
>
> </details>

## The 5-step Azure mastery loop

Every chapter uses the same five steps, in the same order. Once you know the loop, you can jump to the step you need: the decision matrix the night before an exam, the code on the day you build, the boundaries before a design review.

```mermaid
flowchart LR
  s1["1 · The outage<br/>or audit blocker"]
  s2["2 · How Azure does it<br/>under the hood"]
  s3["3 · Boundaries and the<br/>Well-Architected lens"]
  s4["4 · AZ-305<br/>decision matrix"]
  s5["5 · Infrastructure<br/>as code"]
  s1 --> s2
  s2 --> s3
  s3 --> s4
  s4 --> s5
  s5 -.->|"guardrails stop the next outage"| s1
```

| Step | Section in every chapter | What you get | Why it's there |
|---|---|---|---|
| **1** | The outage or audit blocker | A specific AetherCorp failure, with a time, a person and a consequence | Because nobody remembers "peering is non-transitive" until it breaks their deployment |
| **2** | How Azure does it under the hood | The mechanism: control plane vs data plane, how SDN routes a packet, how DNS forwarding works, when policy is evaluated | Because you can only reason about edge cases if you know what's actually happening |
| **3** | Boundaries and the Well-Architected lens | When to use it, when not to, hard limits and quotas, each mapped to the five Well-Architected pillars | Because every Azure feature has a trap, and the exam and production both find it |
| **4** | AZ-305 decision matrix | Tables of "if the requirement says X, choose Y, and here's why Z fails" | Because AZ-305 is a decision exam: every question is a requirement and four plausible services |
| **5** | Infrastructure as code | Bicep and Terraform modules, `az` CLI and a guardrails checklist | Because a design that only exists in a diagram drifts the week after you draw it |

After the loop, each chapter has war stories, an interview corner that links into the three interview banks, key takeaways and sources.

The Well-Architected Framework's five pillars run through step 3 of every chapter:

```mermaid
mindmap
  root((Well-Architected))
    Reliability
      Availability zones
      Backup and Site Recovery
      Composite SLAs
      DR drills
    Security
      Private endpoints
      Policy deny
      Least privilege and PIM
      Firewall inspection
    Cost Optimization
      Tagging and budgets
      Reservations and savings plans
      Data transfer design
      Right-sizing
    Operational Excellence
      Infrastructure as code
      Deployment stacks
      Update Manager
      Azure Arc
    Performance Efficiency
      Front Door at the edge
      Zone-aware placement
      Accelerated networking
      Right SKU per tier
```

The callouts you'll meet:

> **Aha!** A moment where the mechanism suddenly makes a design choice obvious.

> **Watch out!** A trap that costs money, breaks production or fails an audit.

> **AZ-305 exam tip:** How the exam phrases this decision, and the distractor it usually offers.

> **Try this yourself:** A small exercise to run in your own subscription or on paper.

> **Mini-challenge:** A design question, with the answer folded underneath.

> **War story:** A short incident and what it taught.

> 🔗 **Workload deep dive:** A link to the exact section of another track where the workload-level detail already lives.

The code is shape-first. Bicep and Terraform examples show the structure of a parameterised module; exact property names and API versions are marked "shape only — check the current API version", because Azure resource providers move faster than any tutorial. The Terraform examples target the **AzureRM 5.x** provider (GA in July 2026), which no longer auto-registers resource providers by default.

## The cross-link map

This track has one rule above the others: **infrastructure here, workloads there**. The rest of the site already teaches a lot of Azure at the workload level: how SwiftBite's microservices use managed identities, how PulseStream fails over across regions, how NexusCommerce uses deployment stamps. This track doesn't repeat those. When a chapter touches one of them, it does three things:

1. It explains, briefly, how the topic fits the **platform**.
2. It doesn't teach the workload mechanism again.
3. It links to the exact section, like this:

> 🔗 **Workload deep dive:** Choosing between App Service, Functions, Container Apps and AKS for a service is covered in [Services · Ch 8 · The decision tree](#services-compute/h-the-decision-tree). This track adds the landing zone those platforms are deployed into: the spoke, its private endpoints and its policies.

The Enterprise Architecture track is a special case. It explains **why** an organisation needs governance as code and FinOps: the operating model, the review boards, the business case. This track is the **how**: the management groups, the policy definitions, the budgets as code.

Here's how the tracks connect:

```mermaid
flowchart LR
  subgraph az["Azure Infrastructure track"]
    gov["Ch 1, 2<br/>hierarchy and policy"]
    net["Ch 3, 4, 5<br/>network, DNS, traffic"]
    iac["Ch 6<br/>Bicep and Terraform"]
    rel["Ch 7, 8, 9<br/>BCDR, cost, operations"]
  end
  ea["Enterprise Architecture<br/>governance and FinOps, the why"]
  svc["Services<br/>security, compute, scale"]
  sd["System Design<br/>networking, multi-region"]
  dp["Design Patterns<br/>geode, stamps, static content"]
  ag["Agentic SDLC<br/>enterprise zero trust"]
  msg["Messaging<br/>geo-DR"]
  ea -.->|"why govern, why FinOps"| gov
  ea -.->|"unit economics"| rel
  svc -.->|"identity, Key Vault"| gov
  sd -.->|"DNS, L4 and L7"| net
  dp -.->|"stamps and geodes"| rel
  ag -.->|"private AI platform"| net
  msg -.->|"broker failover"| rel
```

The tables below list every topic this track links out to, the exact sections, and what this track adds instead of repeating them.

### Governance, identity and cost

| Topic in this track | Where the depth lives | What this track adds |
|---|---|---|
| **Why governance as code** (Ch 1, 2) | [Enterprise Architecture · Ch 7 · Governance as code and tech debt](#ea-governance) | The management-group design, the actual policy definitions and effects, initiative assignment at scale, exemptions, remediation tasks and deployment stacks replacing Blueprints |
| **FinOps operating model** (Ch 8) | [EA · Ch 6 · Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments); [EA · Ch 6 · Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) | Subscriptions and tags as the cost-allocation backbone; budgets, cost exports and anomaly alerts deployed as code |
| **Tagging and allocation** (Ch 2, 8) | [EA · Ch 6 · Tagging and cost allocation: walls first, sticky notes second](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second) | Tag inheritance and enforcement with `modify` and `deny` policies, and why subscriptions (the "walls") come before tags |
| **Commitments** (Ch 8) | [EA · Ch 6 · Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) | Which SKUs and regions each commitment covers, the order in which they apply, how they stack with Azure Hybrid Benefit, and scope design across the hierarchy |
| **Architectural cost levers** (Ch 8) | [EA · Ch 6 · The architectural cost levers](#ea-finops/h-the-architectural-cost-levers); [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters) | The network-shaped costs: inter-region peering, NAT Gateway and firewall data processing, egress, and the log-ingestion bill |
| **Zero trust principles** (Ch 2, 4) | [Services · Ch 10 · Zero trust in three principles](#services-security/h-zero-trust-in-three-principles); [Services · Ch 10 · Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) | Zero trust as platform defaults: deny policies, PIM, private endpoints by policy, and firewall inspection between spokes |
| **Managed identities and Key Vault** (Ch 2, 6) | [Services · Ch 10 · Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service); [Services · Ch 10 · Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist) | Workload identity federation for pipelines, RBAC for Key Vault as the new default, and the Key Vault control-plane API retirement date |
| **Data stores off the internet** (Ch 4) | [Services · Ch 10 · Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet) | The DNS that makes it work across spokes and on-premises, and the policies that make it the default |
| **Governance at scale for services** (Ch 2) | [Services · Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance) | Policy evaluation order, the 11 effects, `denyAction`, assignment at management-group scope and compliance reporting |
| **Zero trust for an AI and agent platform** (Ch 3, 4) | [Agentic SDLC · Ch 9 · Zero trust, applied to agents](#agentic-enterprise/h-zero-trust-applied-to-agents); [Agentic SDLC · Ch 9 · The reference architecture](#agentic-enterprise/h-the-reference-architecture); [Agentic SDLC · Ch 9 · Azure Policy ideas](#agentic-enterprise/h-8-azure-policy-ideas) | The landing zone that architecture sits in: an AI spoke, private endpoints, hub DNS for Foundry and forced egress through the firewall |
| **A private AI app** (Ch 4) | [Azure AI Playbook · Network: private by default](#azure-production/h-network-private-by-default) | The private DNS zones and resolver design every private AI service depends on |

### Networking, the edge and traffic

| Topic in this track | Where the depth lives | What this track adds |
|---|---|---|
| **DNS fundamentals** (Ch 4) | [System Design · Ch 1 · DNS: the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book); [System Design · Ch 1 · DNS TTL choices](#sd-networking/h-dns-ttl-choices) | Split-horizon on Azure: private DNS zones, VNet links, `168.63.129.16`, DNS Private Resolver endpoints and rulesets |
| **Edge routing: anycast and unicast** (Ch 5) | [System Design · Ch 1 · Anycast vs unicast: one address, many doors](#sd-networking/h-anycast-vs-unicast-one-address-many-doors); [System Design · Ch 1 · CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) | Where Front Door sits in a landing zone, Private Link origins, and the Front Door (classic) retirement |
| **Traffic Manager vs Front Door** (Ch 5) | [System Design · Ch 1 · Traffic Manager vs Front Door](#sd-networking/h-traffic-manager-vs-front-door); [System Design · Ch 11 · Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer) | The full four-way choice with Application Gateway and Load Balancer, the double-WAF anti-pattern and the AZ-305 phrasing |
| **L4 vs L7 load balancing** (Ch 5) | [System Design · Ch 2 · L4 vs L7: what the balancer can see](#sd-load-balancing/h-l4-vs-l7-what-the-balancer-can-see); [System Design · Ch 2 · Which Azure load balancer?](#sd-load-balancing/h-which-azure-load-balancer); [System Design · Ch 2 · Global vs regional load balancing](#sd-load-balancing/h-global-vs-regional-load-balancing) | Load balancers inside a hub-and-spoke: internal Load Balancer for NVAs, Application Gateway in a spoke vs the hub, and SKU retirements |
| **Front Door and the gateway family** (Ch 5) | [Services · Ch 7 · Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins) | Where each one lives in the hierarchy, who owns it, and which policies apply |
| **Caching at the edge** (Ch 5, 8) | [System Design · Ch 6 · Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) | How edge caching cuts origin egress cost and inter-region traffic |
| **Static content hosting** (Ch 5) | [Design Patterns · Ch 5 · Pattern: Static Content Hosting](#dp-sharding-index-static/h-pattern-static-content-hosting) | Private storage origins behind Front Door, and the CDN (classic) retirement |
| **Front-end hosting on Azure** (Ch 5) | [Angular · Ch 16 · Deploying Angular to Azure](#ng-azure-deploy/h-how-it-works-in-plain-english); [React · Ch 16 · Deploying React and Next.js to Azure](#react-azure-deploy/h-how-it-works-in-plain-english) | The Online landing zone those front ends deploy into |

### Resilience, multi-region and data

| Topic in this track | Where the depth lives | What this track adds |
|---|---|---|
| **Availability zones vs regions** (Ch 7) | [Services · Ch 11 · Availability zones vs regions](#services-scale/h-availability-zones-vs-regions) | Zone-redundant vs zonal deployments per service, inter-zone data transfer pricing and zone-aware hub design |
| **RPO, RTO and the DR ladder** (Ch 7) | [System Design · Ch 11 · RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything); [System Design · Ch 11 · The DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof); [Services · Ch 11 · Multi-region patterns, RTO and RPO](#services-scale/h-multi-region-patterns-rto-and-rpo) | Azure Backup vs Site Recovery, recovery plans, and the platform side of DR: the second hub, DNS and firewall policy |
| **SLAs and error budgets** (Ch 7) | [Services · Ch 11 · SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets) | Composite SLA maths across a chain of Azure services, and why the number you sell must be lower than the product |
| **Storage redundancy** (Ch 7) | [System Design · Ch 11 · Storage redundancy at a glance](#sd-multi-region/h-storage-redundancy-at-a-glance) | The full LRS, ZRS, GRS and GZRS matrix with durability, RA read access, geo priority replication and the Azure Files and archive exceptions |
| **Azure SQL failover** (Ch 7) | [System Design · Ch 11 · Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups) | Failover groups with private endpoints in both regions, and the DNS that follows them |
| **DR drills** (Ch 7, 9) | [System Design · Ch 11 · DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days); [Services interview · Q47 · RTO, RPO and proving DR works](#services-interview-principal/h-q47-how-do-you-design-for-rto-and-rpo-and-how-do-you-prove-disaster-recovery-actually-works) | Site Recovery test failover in an isolated VNet, and drills as a recurring operations task |
| **Deployment stamps** (Ch 1, 7) | [Design Patterns · Ch 11 · Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps) | A stamp as a subscription from the vending machine, with its own spoke, quotas and policies |
| **Geode and active-active** (Ch 5, 7) | [Design Patterns · Ch 11 · Pattern: Geode](#dp-geode-stamps/h-pattern-geode); [Design Patterns · Ch 11 · Pattern: Multi-region active-active](#dp-geode-stamps/h-pattern-multi-region-active-active); [Design Patterns cheat sheet · Geode vs deployment stamps vs active-active](#dp-cheatsheet/h-geode-vs-deployment-stamps-vs-active-active) | The platform cost of a second region: another hub, global peering charges and replicated DNS |
| **Messaging geo-DR** (Ch 7) | [Messaging · Ch 4 · Geo options: copying the building vs copying the post](#messaging-service-bus/h-geo-options-copying-the-building-vs-copying-the-post); [Messaging · Ch 4 · Geo-recovery: what to deploy and how to fail over](#messaging-service-bus/h-11-geo-recovery-what-to-deploy-and-how-to-fail-over); [Messaging · Ch 11 · Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied) | Private endpoints and DNS for the paired namespace, and where broker failover sits in a recovery plan |

### Compute and delivery

| Topic in this track | Where the depth lives | What this track adds |
|---|---|---|
| **Choosing compute** (Ch 3, 8) | [Services · Ch 8 · The giant comparison table](#services-compute/h-the-giant-comparison-table); [Services · Ch 8 · The decision tree](#services-compute/h-the-decision-tree) | VNet integration vs private endpoints per platform, subnet sizing, and reservations per compute type |
| **Compute TCO** (Ch 8) | [Services · Ch 8 · Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see) | The platform share of the bill: hub, firewall, gateways and logs, and how to show it back fairly |
| **IaC basics for an app** (Ch 6) | [Services · Ch 9 · Infrastructure as code: the recipe, not the meal](#services-deployments/h-infrastructure-as-code-the-recipe-not-the-meal); [Agentic SDLC · Ch 7 · What good agent-generated Bicep looks like](#agentic-deploy-sre/h-2-what-good-agent-generated-bicep-looks-like) | Platform IaC: Azure Verified Modules, the ALZ accelerators, state management, deployment stacks and policy as code in CI |

> **Try this yourself:** Pick one row from these tables that matches a problem you have at work. Read the workload deep dive first, then the chapter here. The deep dive teaches you how one application uses the service. The chapter teaches you how the platform makes that the safe default for every application.

## The AZ-305 exam map

AZ-305, *Designing Microsoft Azure Infrastructure Solutions*, is the design exam for the **Azure Solutions Architect Expert** certification. Together with the AZ-104 administrator exam it earns the Expert certification; check Microsoft Learn for the current prerequisites and renewal rules.

The study guide groups the skills measured into four areas. At the time of writing they were weighted roughly as below, but Microsoft revises the study guide regularly, so **check the current AZ-305 study guide** for the exact percentages and wording before you plan your revision.

| Skill area | Approximate weight (check the current study guide) | What it covers | Where this track teaches it |
|---|---|---|---|
| **Design identity, governance and monitoring solutions** | About a quarter to a third | Logging and monitoring, authentication and authorisation, governance: management groups, subscriptions, policy, RBAC, tagging | [Ch 1](#az-hierarchy-alz), [Ch 2](#az-governance-policy), [Ch 9](#az-ops-hybrid); identity depth in the [Security and Identity track](#sec-story) |
| **Design data storage solutions** | About a fifth to a quarter | Relational and non-relational storage, storage accounts and redundancy, data integration | [Ch 4](#az-private-endpoints-dns) (private data access), [Ch 7](#az-bcdr) (redundancy), plus the [cheat sheet](#az-cheatsheet) data tables |
| **Design business continuity solutions** | About a sixth to a fifth | Backup and disaster recovery, high availability | [Ch 7](#az-bcdr), [Ch 9](#az-ops-hybrid) |
| **Design infrastructure solutions** | The largest area, about a third | Compute, application architecture, migrations, network solutions | [Ch 3](#az-hub-spoke), [Ch 4](#az-private-endpoints-dns), [Ch 5](#az-load-balancing), [Ch 6](#az-iac), [Ch 8](#az-cost) |

Here's the same map as a picture, with the chapter for each topic:

```mermaid
mindmap
  root((AZ-305))
    Identity, governance, monitoring
      Management groups, Ch 1
      Policy and RBAC, Ch 2
      Tagging and budgets, Ch 8
      Monitoring baseline, Ch 9
    Data storage
      Storage redundancy, Ch 7
      Private data access, Ch 4
      SQL and Cosmos DB choices, cheat sheet
    Business continuity
      Backup and Site Recovery, Ch 7
      Composite SLAs, Ch 7
      Central backup governance, Ch 9
    Infrastructure
      Hub-and-spoke and hybrid, Ch 3
      Load balancing, Ch 5
      Infrastructure as code, Ch 6
      Cost architecture, Ch 8
      Azure Arc, Ch 9
```

> **AZ-305 exam tip:** AZ-305 questions are rarely about *how* to configure something. They give you a requirement ("minimise cost", "must survive a zone failure", "on-premises clients must resolve the private IP", "least administrative effort") and four services that all sound plausible. The winning habit is to underline the requirement words first, then eliminate. Every chapter's decision matrix is written in exactly that shape, and the [cheat sheet](#az-cheatsheet) collects them all.

Where the exam and this track deliberately differ:

- **The exam tests the reference answer; this track adds the production caveats.** "Use a private endpoint" is the exam answer. "And design the DNS first, or you'll break Leeds at 9 a.m." is the production answer. You need both.
- **The exam lags the platform.** Retirements (Basic Load Balancer, Application Gateway v1, Front Door classic, Blueprints) may still appear in older practice questions. This track teaches the current replacements and flags the dates; the [cheat sheet](#az-cheatsheet) has the full watchlist.
- **The exam is light on IaC tooling.** Chapter 6 goes deeper than AZ-305 needs, because the platform is only as good as its automation.

## Master table of contents

| # | Page | One line |
|---|---|---|
| — | [The AetherCorp story and cross-link map](#az-story) | The premise, cast, crisis map, target architecture, exam map and every link out of this track (you are here) |
| — | [AZ-305 architecture decision cheat sheet](#az-cheatsheet) | "If the requirement says X, choose Y, and why Z fails" for every domain, plus decision trees, the retirement watchlist and rules of thumb |
| 1 | [Resource hierarchy, management groups and landing zones](#az-hierarchy-alz) | From one subscription to the ALZ hierarchy, with subscription vending so teams get a landing zone in minutes |
| 2 | [Governance as code: Azure Policy, RBAC and deployment stacks](#az-governance-policy) | Turn the 60-rule wiki into policies that deny, audit and fix, and replace Blueprints before they retire |
| 3 | [Hub-and-spoke, VNet peering, Virtual WAN and hybrid connectivity](#az-hub-spoke) | An IP plan that never collides with Leeds, a hub with a firewall, and the VPN vs ExpressRoute vs Virtual WAN decision |
| 4 | [Private endpoints, Private Link and the split-horizon DNS trap](#az-private-endpoints-dns) | Private data services that resolve privately from every spoke and from on-premises |
| 5 | [Global and regional load balancing](#az-load-balancing) | Front Door vs Traffic Manager vs Application Gateway vs Load Balancer, and one WAF layer with a reason |
| 6 | [Bicep vs Terraform and platform automation](#az-iac) | Azure Verified Modules, state you can trust, pipelines without secrets and drift you can see |
| 7 | [Availability zones, BCDR and composite SLAs](#az-bcdr) | Zones, Backup, Site Recovery, storage redundancy and SLA maths, proven by a drill |
| 8 | [Cloud economics and cost optimisation architecture](#az-cost) | The £180K bill explained, and an architecture that keeps the next one boring |
| 9 | [Operations baseline and hybrid with Azure Arc](#az-ops-hybrid) | One monitoring, patching and backup model for Azure and Leeds |
| I | [Interview bank · Tier 1](#az-interview-tier1) | Hierarchy, networking, storage and IaC basics, with model answers |
| II | [Interview bank · Tier 2](#az-interview-tier2) | Private endpoints, policy, load balancing and SLAs: the trap questions |
| III | [Interview bank · Tier 3](#az-interview-tier3) | AZ-305 architect scenarios, whiteboard to decision |

## Choose your reading path

Start from what you need this month:

```mermaid
flowchart TB
  q{"Where are you starting from?"}
  p1["New to Azure platform work<br/>story, 1, 2, 3, 4, 6,<br/>then 7, 8, 9"]
  p2["Sitting AZ-305 soon<br/>cheat sheet, then the<br/>decision matrix in each chapter"]
  p3["Interviewing soon<br/>cheat sheet, then the<br/>three interview banks"]
  p4["Fixing a live estate<br/>the chapter that matches<br/>this week's crisis"]
  q -->|"learning the platform"| p1
  q -->|"exam"| p2
  q -->|"interview"| p3
  q -->|"production problem"| p4
```

| You are | Read in this order | Why |
|---|---|---|
| **New to Azure platform work** | This page → [1](#az-hierarchy-alz) → [2](#az-governance-policy) → [3](#az-hub-spoke) → [4](#az-private-endpoints-dns) → [6](#az-iac) → [5](#az-load-balancing) → [7](#az-bcdr) → [8](#az-cost) → [9](#az-ops-hybrid) | Hierarchy and guardrails first, because everything else lands inside them; then the network, because DNS and private endpoints depend on the hub; then code, resilience and cost |
| **Sitting AZ-305** | [Cheat sheet](#az-cheatsheet) → each chapter's "AZ-305 decision matrix" and "Boundaries" sections → [Tier 2](#az-interview-tier2) → [Tier 3](#az-interview-tier3) | The exam is decision-shaped. Learn the decisions, then test them against scenarios |
| **Preparing for an architect interview** | [Cheat sheet](#az-cheatsheet) → [Tier 1](#az-interview-tier1) → [Tier 2](#az-interview-tier2) → [Tier 3](#az-interview-tier3), dipping into chapters when an answer feels thin | Interviewers probe the traps: transitive peering, private endpoint DNS, composite SLAs, Front Door vs Traffic Manager |
| **Fixing a live estate** | The [crisis map](#az-story/h-the-crisis-map) → the matching chapter's "outage" and "guardrails checklist" → its IaC | You need the mechanism and the fix, fast |
| **Coming from Services, System Design or Design Patterns** | [1](#az-hierarchy-alz) → [3](#az-hub-spoke) → [4](#az-private-endpoints-dns) → [7](#az-bcdr) → [8](#az-cost), skipping the workload deep-dive callouts you've already read | You know how one app uses Azure; these chapters teach the platform underneath every app |

**A ten-day AZ-305 plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the cheat sheet's identity and governance tables | Draw the ALZ management-group hierarchy from memory, and say where Bhuvan's deny policy is assigned |
| 2 | Chapters 1 and 2 | Explain the 11 policy effects and the evaluation order; when `deployIfNotExists` vs `modify` |
| 3 | Chapter 3 | Design an IP plan for two regions and Leeds; explain why peering isn't transitive and what fixes it |
| 4 | Chapter 4 | Walk the DNS path from a spoke and from Leeds to a private endpoint, out loud, without notes |
| 5 | Chapter 5 and the load-balancer decision tree | Choose between the four load balancers for five different requirements in under a minute each |
| 6 | Tier 1 bank | Answer every question in under two minutes |
| 7 | Chapters 6 and 7 | Bicep vs Terraform in one minute; compute a composite SLA for a three-service chain |
| 8 | Chapters 8 and 9 | Reservation vs savings plan vs Hybrid Benefit; Azure Arc's place in governance |
| 9 | Tier 2 bank | Time yourself: three minutes per answer, requirement words first |
| 10 | Tier 3 bank and the cheat sheet's rules of thumb | One full design round: AetherCorp from Wild West to landing zone, in 45 minutes |

## Vocabulary

| Term | Plain meaning | Taught in |
|---|---|---|
| **Tenant** | Your organisation's Microsoft Entra ID directory; the top of everything, holding identities and the root management group | [Ch 1](#az-hierarchy-alz) |
| **Management group** | A folder of subscriptions (and other management groups) where you assign policy and RBAC once for everything below | [Ch 1](#az-hierarchy-alz) |
| **Subscription** | A unit of billing, access and scale limits; in a landing zone, usually one per workload per environment | [Ch 1](#az-hierarchy-alz) |
| **Resource group** | A container for resources that share a lifecycle; deleting it deletes everything inside | [Ch 1](#az-hierarchy-alz) |
| **Landing zone** | A pre-built, governed environment (subscription, network, policies, identity) that a workload is deployed into | [Ch 1](#az-hierarchy-alz) |
| **Azure Landing Zone (ALZ)** | Microsoft's reference architecture and accelerators for an enterprise-scale landing zone, from the Cloud Adoption Framework | [Ch 1](#az-hierarchy-alz) |
| **Subscription vending** | An automated, code-driven process that creates a new subscription with its network, policies and budget on request | [Ch 1](#az-hierarchy-alz) |
| **Azure Verified Modules (AVM)** | Microsoft-supported Bicep and Terraform modules; the default for both ALZ accelerators | [Ch 6](#az-iac) |
| **Azure Policy** | A rules engine that evaluates resources against definitions and denies, audits, modifies or deploys to enforce them | [Ch 2](#az-governance-policy) |
| **Policy effect** | What a policy does when a resource matches: one of 11, such as `deny`, `audit`, `modify`, `deployIfNotExists` or `denyAction` | [Ch 2](#az-governance-policy) |
| **Initiative** | A group of policy definitions assigned together, such as a security baseline | [Ch 2](#az-governance-policy) |
| **Remediation task** | A job that brings existing non-compliant resources into line for `modify` and `deployIfNotExists` policies | [Ch 2](#az-governance-policy) |
| **Azure RBAC** | Role-based access control: a role definition, assigned to a principal, at a scope, inherited downwards | [Ch 2](#az-governance-policy) |
| **PIM** | Privileged Identity Management: just-in-time, time-limited, approved elevation to powerful roles | [Ch 2](#az-governance-policy) |
| **Resource lock** | `CanNotDelete` or `ReadOnly` protection on a scope, which even Owners must remove before deleting | [Ch 2](#az-governance-policy) |
| **Deployment stack** | A Bicep or ARM deployment managed as one unit, with deny settings and clean-up of removed resources; the replacement for Blueprints | [Ch 2](#az-governance-policy) |
| **Control plane vs data plane** | Management operations through Azure Resource Manager vs operations on the data itself (reading a blob, querying SQL) | [Ch 2](#az-governance-policy) |
| **VNet** | A virtual network: your private address space in one Azure region, divided into subnets | [Ch 3](#az-hub-spoke) |
| **Hub-and-spoke** | A topology where shared services (firewall, gateways, DNS) live in a hub VNet and each workload gets a peered spoke | [Ch 3](#az-hub-spoke) |
| **VNet peering** | A low-latency, private connection between two VNets; **not transitive** | [Ch 3](#az-hub-spoke) |
| **User-defined route (UDR)** | A route table entry that overrides Azure's system routes, for example sending all traffic to the firewall | [Ch 3](#az-hub-spoke) |
| **Network security group (NSG)** | Stateful allow and deny rules on a subnet or NIC, at layers 3 and 4 | [Ch 3](#az-hub-spoke) |
| **Azure Firewall** | A managed, stateful firewall in the hub; Basic, Standard or Premium SKU | [Ch 3](#az-hub-spoke) |
| **VPN Gateway** | An encrypted IPsec tunnel to on-premises over the internet | [Ch 3](#az-hub-spoke) |
| **ExpressRoute** | A private connection to Microsoft through a connectivity provider, not over the internet | [Ch 3](#az-hub-spoke) |
| **Virtual WAN** | A Microsoft-managed hub service for large-scale branch, VPN, ExpressRoute and any-to-any connectivity, with routing intent | [Ch 3](#az-hub-spoke) |
| **Private endpoint** | A network interface with a private IP in your subnet that connects to one PaaS resource over Private Link | [Ch 4](#az-private-endpoints-dns) |
| **Service endpoint** | A subnet setting that sends traffic to a PaaS service over the Azure backbone while the service keeps its public IP | [Ch 4](#az-private-endpoints-dns) |
| **Private DNS zone** | A DNS zone such as `privatelink.blob.core.windows.net`, visible only to VNets linked to it | [Ch 4](#az-private-endpoints-dns) |
| **DNS Private Resolver** | A managed service with inbound endpoints (on-premises asks Azure) and outbound endpoints (Azure asks on-premises) | [Ch 4](#az-private-endpoints-dns) |
| **Split-horizon DNS** | One name that resolves to different answers depending on where you ask from | [Ch 4](#az-private-endpoints-dns) |
| **Front Door** | Microsoft's global layer 7 entry point (DNS-steered edge PoPs) with CDN, WAF and health-based routing | [Ch 5](#az-load-balancing) |
| **Traffic Manager** | DNS-based global traffic routing for any protocol; it never sees the traffic itself | [Ch 5](#az-load-balancing) |
| **Application Gateway** | A regional layer 7 load balancer with optional WAF, deployed into your VNet | [Ch 5](#az-load-balancing) |
| **Load Balancer** | Azure's layer 4 TCP and UDP load balancer, public or internal | [Ch 5](#az-load-balancing) |
| **Bicep** | Microsoft's domain-specific language that compiles to ARM templates, with no state file | [Ch 6](#az-iac) |
| **Terraform state** | Terraform's record of what it manages; must be stored remotely with locking | [Ch 6](#az-iac) |
| **Workload identity federation (OIDC)** | Pipelines get short-lived Entra tokens by trust, with no stored client secret | [Ch 6](#az-iac) |
| **Availability zone** | A physically separate group of datacentres within a region, with independent power, cooling and networking | [Ch 7](#az-bcdr) |
| **RPO and RTO** | Recovery point objective (how much data you can lose) and recovery time objective (how long you can be down) | [Ch 7](#az-bcdr) |
| **Composite SLA** | The combined availability of services in a chain, which is lower than any one of them | [Ch 7](#az-bcdr) |
| **Azure Site Recovery (ASR)** | Replicates VMs and servers to another region or to Azure, with recovery plans and test failover | [Ch 7](#az-bcdr) |
| **Recovery Services vault** | The vault that holds Azure Backup data and Site Recovery configuration | [Ch 7](#az-bcdr) |
| **LRS, ZRS, GRS, GZRS** | Storage redundancy options: one datacentre, across zones, plus a paired region, or both | [Ch 7](#az-bcdr) |
| **Savings plan** | A one- or three-year hourly spend commitment that applies across compute services and regions | [Ch 8](#az-cost) |
| **Reservation** | A one- or three-year commitment to a specific SKU or family in a specific region, for a deeper discount | [Ch 8](#az-cost) |
| **Azure Hybrid Benefit** | Using your existing Windows Server or SQL Server licences (with Software Assurance or subscriptions) on Azure | [Ch 8](#az-cost) |
| **Azure Update Manager** | Patch assessment and scheduling for Azure VMs and Arc-enabled servers from one place | [Ch 9](#az-ops-hybrid) |
| **Azure Arc** | Projects on-premises and other-cloud servers and Kubernetes clusters into Azure Resource Manager, so policy, RBAC and monitoring apply to them | [Ch 9](#az-ops-hybrid) |

## A promise before you begin

This track won't pretend Azure is simple. Some of its decisions are genuinely hard, some of its limits are surprising, and some of its defaults (anonymous blob access, public endpoints, Owner for everyone) were set for a world that's gone. What it will do is show you every trap in a story first, explain why the trap exists, and give you code that makes the safe choice the default one.

By the end, you'll be able to stand in front of an auditor, a finance controller or an AZ-305 exam paper and explain the AetherCorp platform from the tenant root to the last private DNS record, and why every decision in it was made.

Bhuvan, by the way, ends up as the first product engineer to vend his own landing zone. It takes eleven minutes, and every guardrail is on by default. That's the point.

**Next:** [Chapter 1 · Resource hierarchy, management groups and landing zones](#az-hierarchy-alz)

## Sources

- Microsoft Cloud Adoption Framework for Azure, including the Ready methodology and Azure landing zones (learn.microsoft.com/azure/cloud-adoption-framework).
- Azure Landing Zones documentation, accelerators and "What's new", including the Security management group announcement (azure.github.io/Azure-Landing-Zones).
- Microsoft Azure Well-Architected Framework (learn.microsoft.com/azure/well-architected).
- Azure Architecture Center, including the hub-spoke network topology and the private link and DNS integration at scale guidance (learn.microsoft.com/azure/architecture).
- Exam AZ-305 study guide, "Designing Microsoft Azure Infrastructure Solutions" (learn.microsoft.com/credentials/certifications/resources/study-guides/az-305).
- Azure Policy effect basics (learn.microsoft.com/azure/governance/policy/concepts/effect-basics).
- Azure Blueprints retirement FAQ (learn.microsoft.com/azure/governance/blueprints/blueprint-retirement-faq).
- Deployment stacks (learn.microsoft.com/azure/azure-resource-manager/bicep/deployment-stacks).
- Azure DNS Private Resolver overview (learn.microsoft.com/azure/dns/dns-private-resolver-overview).
- Default outbound access for VMs (learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access).
- Azure Storage redundancy (learn.microsoft.com/azure/storage/common/storage-redundancy).
- Bicep documentation (learn.microsoft.com/azure/azure-resource-manager/bicep).
- Terraform AzureRM provider documentation (registry.terraform.io/providers/hashicorp/azurerm) and the AzureRM 5.0 GA announcement (hashicorp.com/blog).
