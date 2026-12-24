---
title: The AetherCorp story and cross-link map
track: Azure Infrastructure
date: 2026-12-02
summary: The story, the people, the list of problems and the target design for an Azure infrastructure and AZ-305 course, plus an exam map and every link from this track to the application tutorials on this site.
---

It's your first morning in a new job. You have a visitor badge, half a laptop and no coffee. Then somebody sits down opposite you, and it can't wait. After this page, you know AetherCorp, its people and its problems, and you can choose your own way through the track.

## Learning objectives

After reading this page, you'll be able to:

- Describe what this track covers and what it leaves to other tracks
- Explain why AetherCorp's single subscription is a problem
- Explain why the platform should be treated as a product
- Choose a reading path for your goal

## In short

This track teaches **Azure core infrastructure and AZ-305 solution design**. The topics are:

- the resource hierarchy (how Azure resources are grouped, level by level) and landing zones (ready-made, controlled places for applications);
- hub-and-spoke networking (one central network connected to many smaller ones);
- private endpoints and DNS (the system that turns names into IP addresses);
- load balancing (sharing traffic between servers);
- Bicep and Terraform (tools that create resources from code) and Azure Policy (rules that Azure enforces);
- business continuity and disaster recovery (BCDR: staying up, and getting back after a failure);
- cost design and hybrid operations (running Azure together with your own datacentre).

This is the only place on this site that teaches these topics in depth. Other tracks link here when they need a landing zone, a hub or a private DNS zone.

The track tells one story. You are the new principal (most senior) Azure architect at **AetherCorp**. It is a fast-growing company that makes logistics and manufacturing software.

It runs everything in one Azure subscription (the account that holds resources and gets the bill). Nobody designed that subscription. The company also has its own datacentre in Leeds (this is called "on-premises").

The subscription is like the "Wild West": a place with no rules and no order. Over eight months you turn it into a large, well-organised Azure landing zone. An auditor (an outside checker) can read it.

A finance controller can trust it. An engineer can deploy to it without raising a ticket (a request to another team).

Every chapter follows the same five steps:

1. a real outage, or a problem that would fail an audit;
2. how Azure really does it inside;
3. limits, and the advice of the Well-Architected Framework (Microsoft's guide to good design);
4. an AZ-305 decision matrix (a table that helps you choose);
5. infrastructure as code (resources written as code) that you can copy.

This page is your map. It:

- introduces the story and the people;
- shows the design you are building towards;
- shows which chapter covers each part of the AZ-305 exam;
- lists where the other tracks already teach the application-level detail, so this track does not teach it again.

## Words you need

| Word | Simple meaning |
|---|---|
| Subscription | An Azure account unit that holds resources, access and the bill |
| Management group | A folder of subscriptions |
| Landing zone | A ready-made, controlled place where an application runs |
| Guardrail | An automatic rule that stops unsafe actions |
| Audit | A formal check by an outsider |
| On-premises | In your own building or datacentre, not in the cloud |
| Workload | One application and the resources it needs |
| Hub and spoke | One central network, with other networks connected to it |
| Peering | A private connection between two Azure networks |
| Private endpoint | A private IP address for an Azure service inside your network |
| DNS | The system that turns a name into an IP address |
| RPO and RTO | How much data you may lose, and how long you may be down |
| SLA | A promise about how often a service is working |
## Week 1: the Monday the internet found us

It is 8:47 a.m. on your first Monday. You have not found the coffee machine yet.

Your laptop is still being set up. Sanjay, the security architect, sits down opposite you. He turns his own laptop towards you.

"Please read this before your introduction training," he says.

It is an email to AetherCorp's security inbox. An independent security researcher sent it at 2:14 a.m. It is polite and exact.

- The researcher was searching for blob containers (folders of files in Azure storage) that anyone can list.
- One is called `customer-exports`, in a storage account named `aetherprodexports`.
- It holds about 3,000 CSV files. These are shipment lists for AetherCorp's business customers. They contain delivery addresses, contact names and phone numbers.
- Anyone can list and read the files without signing in.
- The researcher has downloaded nothing, and has only looked at the list.
- The researcher asks for a reply within 72 hours to confirm that the email arrived.

By 9:30 the container is private. By 10:15 Sanjay has the activity log (the record of who did what). Amit, an application developer, created the storage account eight months ago. He used the Azure portal (the Azure website).

Amit comes to the meeting room at 11. He looks very tired, although he only heard about it an hour ago.

"I needed a partner to download an export for a pilot (a small trial)," he says. "Their tool could not use SAS tokens (temporary access keys). I made the container public 'for an afternoon'. Then the pilot was cancelled and I forgot." He swallows. "It's my fault."

You shake your head before Sanjay can answer.

"You clicked once on a Tuesday afternoon," you say. "The platform allowed it. It never warned you. It did not notice for eight months. It never stopped anyone else doing the same. Amit is not the problem. The platform is the problem, and the platform is now my job."

Sanjay nods slowly. He has been saying something like this for a year.

> **Aha!** In a well-controlled Azure setup, Amit's click would have failed. An Azure Policy rule with the `deny` (block) effect can say "storage accounts should prevent anonymous blob access". Assign it to a management group. Then nobody in any subscription under it can change that setting. Governance (controlling what is allowed) is not a review meeting. It is the platform refusing to do the dangerous thing. See [Chapter 1](#az-hierarchy-alz) and [Chapter 2](#az-governance-policy).

At 2 p.m. Seema, the finance controller, finds you. She has printed something, so you know she is very serious.

"This is last quarter's Azure invoice (bill)," she says. "It is **far more** than we expected. Most of it is a line called 'bandwidth' (data moving over the network). The engineering managers say it is not theirs. The data team says it is not theirs. Everything is in one subscription, so I cannot even tell whose it is. Can you?"

You look at the invoice. There is one subscription. Most resources have no tags (labels such as team or owner).

You cannot say whose cost it is. "Not this week," you say honestly. "I cannot split a bill that was never split. But I promise you an answer. From now on, the bill will explain itself."

At 4:30 p.m. Sandeep, the CIO (head of IT), calls you in. The researcher's email has been forwarded to him twice.

"This is what you need to know," he says.

- "Our two biggest customers both asked for proof from our ISO 27001 surveillance audit (the regular check of our security standard)."
- "One also wants a SOC 2 Type II report (an outside report on our security controls) next year."
- "The external auditor arrives in **six months** for an early check."
- "I need a platform I can show them: who can do what, where the data is, how we would recover, and what it costs. Today I could not answer any of those for Azure."

He pauses. "And I don't want a project that stops the engineers releasing software. Can you do both?"

"Yes," you say. "We must stop treating Azure as one big shared folder. We must treat the platform as a product."

This is how that first week went:

```mermaid
timeline
  title Week 1 at AetherCorp
  Monday 08.47 : A researcher's email reports a public blob container : 3,000 customer manifests readable anonymously
  Monday 09.30 : Container made private : Activity log traced to one portal click eight months ago
  Monday 14.00 : Seema brings the invoice : Far over forecast, mostly bandwidth, nobody owns it
  Monday 16.30 : Sandeep sets the deadline : Auditor pre-assessment in six months
  Wednesday : Ritu reports the VNet address space is nearly full : Two ranges overlap with Leeds
  Friday : You present the plan : Landing zone first, then network, then everything else
```

By Friday you have checked the whole Azure setup. This whole track fixes what you found.

## The premise

Before you repair a platform, look at the company that lives on it. And look at the quick answer, locking everything, and why it would fail.

**Think of it like this:** a road with barriers. Drivers still go where they need, but they can't drive off the edge.

### What AetherCorp is

AetherCorp makes **software for business customers in logistics and manufacturing**. It plans delivery routes, manages warehouses and schedules factory work. Its customers are medium-sized manufacturers and transport companies in the UK and the EU. It has about **1,200 staff**. **300 of them are engineers**, in fourteen product teams.

| Fact | Detail |
|---|---|
| **Customers** | About 400 business customers in the UK and the EU. Several contracts say the data must stay in the UK or the EU |
| **Products** | RoutePlan (online route planning, sold as SaaS: software as a service). ShipTrack (the portal where business customers track shipments and book collections). WareFlow (warehouse management). ShopFloor (factory scheduling, partly running on the customers' own sites) |
| **Azure** | One subscription. It was created six years ago on a company credit card. Later it moved to an Enterprise Agreement (a large company contract). Around 2,400 resources. Regions: mostly UK South, a few things in West Europe |
| **On-premises** | A datacentre in **Leeds**. It has about 300 VMware VMs (virtual machines), the old ERP (business management system), Active Directory (the sign-in system), many SQL Servers and the file servers. One site-to-site VPN (encrypted link) connects it to Azure |
| **People who run it** | A platform team of five that really just works through tickets. One network engineer, one DBA (database administrator) and one security architect. An operations team that mostly looks after Leeds |
| **The commercial pressure** | Large customers want ISO 27001 and SOC 2 proof. There is a six-month audit deadline. The finance controller cannot explain the bill |

"Who looks after the network?" you ask on day two.

"Ritu," says Manoj, the platform lead.

"Ritu and who else?"

"Ritu," says Manoj.

> **Watch out!** The companies, incidents and amounts in this track are illustrative (made-up examples). Every pound figure is an example, not a real price. The Azure services, features and retirement dates are real, and were checked in December 2026. But Azure changes quickly. Before you build, check limits, SKUs (product tiers) and API versions on Microsoft Learn.

### The Wild West you inherit

One subscription holds everything. Start with the two arrows that come from the internet, and see where they end:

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
  leeds["Leeds datacentre<br/>10.0.0.0/16 in places"]
  inet["The internet"]
  vnet --> vpn
  vpn --> leeds
  inet -->|"anyone can list the container"| st
  inet -->|"SQL reachable from anywhere"| sql
```

The Friday check found nine problems. They became the nine chapters:

- **No separation.** Production, test, development and experiments share one subscription. You cannot split costs, access or rules by environment, product or team. For example, RoutePlan's test system runs right beside the live one, on the same bill.
- **Owner everywhere.** 41 people have the Owner role (full control) on the whole subscription. Three of them are former contractors. Nobody uses Privileged Identity Management (PIM: temporary admin rights).
- **Rules only on a wiki.** A "Cloud Standards" wiki page has 60 rules. Nothing enforces any of them. For example, no wiki page asked Amit a question when he made his container public. Someone once built an Azure Blueprint (an older setup template) for it. Microsoft is now retiring Blueprints.
- **One network, no plan.** There is a single 10.0.0.0/16 VNet (virtual network), and 94% of it is used. Two of its address ranges are also used in Leeds. So Azure cannot reach some Leeds servers at all.
- **Public data services.** Azure SQL, storage and Key Vault (the secret store) can all be reached from the internet. Only firewall rules protect them, and nobody reviews those rules.
- **Click-ops (manual changes in the portal).** Almost everything was built by hand. The three Terraform code stores that exist do not match what is really there.
- **Recovery never tested.** There are backups, but nobody has restored one. The disaster recovery plan is a document that names a region the company does not use.
- **A bill nobody can explain.** Nobody owns the costs of data transfer, NAT (shared outgoing internet address), unused disks and logs.
- **A datacentre Azure cannot see.** People update Leeds by hand and back it up with a different product. Azure's rules and controls do not see it at all.

### Why the platform must be a product

In week 1 you may want to lock everything:

- remove Owner from everyone;
- make every change a ticket;
- send every deployment through the platform team.

You would pass the audit and lose the engineers. Within three months, teams would build in personal subscriptions paid by company cards. You would have a second Wild West, and you would see even less of it.

The landing zone you will build works the opposite way:

| Wild West habit | Ticket-queue overcorrection | Landing-zone answer |
|---|---|---|
| Everyone is Owner on everything | Only the platform team can change anything | Each team owns its own subscriptions. Guardrails (limits) are set at the management group |
| Rules live on a wiki | Rules live in a review board that meets every two weeks | Rules are Azure Policy assignments. They block, report or fix things automatically |
| One shared VNet | Every subnet request is a ticket | An automatic pipeline creates spokes (team networks). Addresses come from an IP plan |
| Data services on the public internet | Nothing new is allowed until security reviews it | Private endpoints and private DNS are the default, built into the templates |
| Nobody knows the bill | Finance blocks spending | Every subscription has an owner, tags, a budget and a monthly review |

> **AZ-305 exam tip:** The exam prefers designs that let teams work **inside guardrails**. It does not prefer designs that send every change to a central team. A scenario may say "developers must be able to deploy their own resources" *and* "the company must enforce compliance (follow the rules)". The answer is almost always management groups, plus Azure Policy, plus RBAC (role-based access control) at the right scope (level). It is not a manual approval process.

## Meet the cast

These are the people in the story. Each one wants something different from the platform.

| Who | Role | What they want | Where they matter most |
|---|---|---|---|
| **Sandeep** | CIO and sponsor (supporter with the budget) | A platform ready for audit in six months, without slowing delivery | Every chapter: the reviews and the trade-off choices |
| **Manoj** | Cloud platform lead | A landing zone the team can run like a product, all in code | [Ch 1](#az-hierarchy-alz), [Ch 2](#az-governance-policy), [Ch 6](#az-iac) |
| **Ritu** | Network engineer | A hub she can understand: firewall, DNS, ExpressRoute (private line to Microsoft) and an IP plan that does not clash with Leeds | [Ch 3](#az-hub-spoke), [Ch 4](#az-private-endpoints-dns), [Ch 5](#az-load-balancing) |
| **Sanjay** | Security architect | No public data services. Least privilege (only the access each person needs). Proof he can give an auditor | [Ch 1](#az-hierarchy-alz), [Ch 2](#az-governance-policy), [Ch 4](#az-private-endpoints-dns) |
| **Seema** | Finance controller | A bill that explains itself, budgets per team and no more surprises | [Ch 8](#az-cost) |
| **Amit** | Application developer | To release RoutePlan features without causing the next incident, and to be trusted again | [Ch 1](#az-hierarchy-alz), [Ch 6](#az-iac) |
| **Rahul** | Database administrator | Private Azure SQL whose name really gives the private address, and a failover (switch to a backup copy) he has tested | [Ch 4](#az-private-endpoints-dns), [Ch 7](#az-bcdr) |
| **Kiran** | Operations and SRE (site reliability) lead | Backups she can prove, disaster recovery (DR) practice runs that pass, and one way to update Azure and Leeds | [Ch 7](#az-bcdr), [Ch 9](#az-ops-hybrid) |
| **You** | AetherCorp's new principal Azure architect | A platform that is safe by default and quick to use | Everywhere |

Other people in the story appear by role only. These are the security researcher, the external auditor, the Microsoft account team and a customer's purchasing lead.

This shows who owns each part of the target platform. Nobody owns "Azure" as a whole. Ownership follows the hierarchy (the levels).

```mermaid
flowchart LR
  jk["Sandeep<br/>sponsor, risk owner"]
  ib["Manoj<br/>platform landing zone and IaC"]
  ms["Ritu<br/>connectivity subscription"]
  ad["Sanjay<br/>security baseline and policy"]
  sg["Seema<br/>budgets and showback"]
  pb["Kiran<br/>management subscription,<br/>backup and patching"]
  lm["Rahul<br/>data platform in the spokes"]
  bk["Amit<br/>RoutePlan landing zone"]
  jk --> ib
  jk --> ad
  jk --> sg
  ib --> ms
  ib --> pb
  ad -.->|"policy guardrails"| bk
  ms -.->|"peering and DNS"| lm
  sg -.->|"budget alerts"| bk
```

> **Try this yourself:** Before you read on, look at your own Azure setup. Write down who owns the network, the security rules, the budgets and the backups. For any of them, is the honest answer "everyone" or "the platform team, through tickets"? If so, start with that chapter.

## The crisis map

Each chapter starts with the next thing that goes wrong. You can't choose the order freely, because the problems build on each other:

- You cannot fix DNS before you have a hub.
- You cannot explain the bill before you have subscriptions and tags.

| Ch | When | The crisis | What you build | Chapter |
|---|---|---|---|---|
| 1 | Week 1 | Amit's public storage account. Everything is in one subscription, so you cannot separate production, development or costs | Management groups. Subscriptions per application and environment. The Azure Landing Zone reference architecture (Microsoft's model design). Subscription vending (automatic creation of subscriptions) | [Resource hierarchy, management groups and landing zones](#az-hierarchy-alz) |
| 2 | Month 1 | An Owner deletes a production resource group (a folder of resources). The 60 rules exist only as a wiki page. A Blueprint-based setup is about to be retired | Azure Policy initiatives (sets of rules) that block and repair. RBAC at the right scope. PIM, locks, and deployment stacks to replace Blueprints | [Governance as code: Azure Policy, RBAC and deployment stacks](#az-governance-policy) |
| 3 | Month 2 | The VNet runs out of IP addresses. Ranges clash with Leeds. Someone thought peering was transitive (passes traffic on to a third network). The VPN disconnects during the night backup | An IP address plan. Hub-and-spoke with Azure Firewall and user-defined routes. A VPN and ExpressRoute design. A comparison with Virtual WAN | [Hub-and-spoke, VNet peering, Virtual WAN and hybrid connectivity](#az-hub-spoke) |
| 4 | Month 3 | Rahul adds a private endpoint to Azure SQL. Peered spokes and Leeds still get the public IP, and the app breaks at 9 a.m. | Private DNS zones in the hub. DNS Private Resolver. Conditional forwarders (rules that send some DNS questions elsewhere) from Leeds. DNS records created by policy | [Private endpoints, Private Link and the split-horizon DNS trap](#az-private-endpoints-dns) |
| 5 | Month 4 | EU customers find the app slow. Someone puts Traffic Manager in front of a web app. Then they add a WAF (web application firewall) at the edge *and* in the region | Front Door with origin groups (sets of back-end servers). Application Gateway where it belongs. Load Balancer for L4 (network-level traffic). One WAF layer, with a reason | [Global and regional load balancing](#az-load-balancing) |
| 6 | Month 5 | Changes in the portal make the code and reality different. Two people damage a Terraform state file at the same time. Secrets are stored in pipeline variables | Bicep and Terraform modules from Azure Verified Modules. Remote state with locking. OIDC workload identity federation (sign-in without stored passwords). Drift (difference) detection | [Bicep vs Terraform and platform automation](#az-iac) |
| 7 | Month 6 | Something that the app needs in the region fails. Nobody had tested the RTO (time to recover). The combined SLA is lower than the one sold to customers | Availability zones, Azure Backup, Azure Site Recovery, storage and database copies, combined SLA maths, DR practice runs | [Availability zones, BCDR and composite SLAs](#az-bcdr) |
| 8 | Month 7 | The bill jumps by £180K, mostly for data transfer and NAT. This time, the cause can be found. Also unused disks, machines that are too big and far too much log data | Network design that considers cost. Tags and budgets set by policy. Reservations and savings plans (discounts for a promise to use). Azure Hybrid Benefit. Log tiers | [Cloud economics and cost optimisation architecture](#az-cost) |
| 9 | Month 8 | Updating servers in Azure and Leeds is a mess. Backups have no central control. Azure's controls do not see the Leeds servers | A basic monitoring setup for the platform, Azure Update Manager, central Azure Backup, Azure Arc for servers and Kubernetes, and an operations RACI (who does what table) | [Operations baseline and hybrid with Azure Arc](#az-ops-hybrid) |
| I | Any time | Basic knowledge, tested in an interview | Model answers on hierarchy, networking, storage and IaC (infrastructure as code) basics | [Interview bank · Tier 1](#az-interview-tier1) |
| II | Any time | The trick questions interviewers like | Private endpoints, policy, load balancing and SLA maths | [Interview bank · Tier 2](#az-interview-tier2) |
| III | Any time | Interview rounds about designing the whole platform | AZ-305 architect scenarios, from start to finish | [Interview bank · Tier 3](#az-interview-tier3) |

Seema's strange bill arrives in week 1, but cost comes only in Chapter 8. Seema sees that at once.

"I came to you on Monday," she says. "Why am I number eight?"

"Because a bill only repeats the design underneath," you say. "And today the design says: one big box."

You cannot assign the cost to anyone until you have:

- a subscription per application;
- a tagging rule;
- a hub where you can see the traffic.

In month 7 the landing zone is in place. The bill jumps again, this time by £180K, and you find the causes within a week. Chapter 8 tells you what they were.

So this is the order of the repairs. Read the words on the arrows, because each one is somebody's bad day:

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

This is where you will stand in eight months. Don't worry about the detail yet, because each chapter builds one part.

### From Wild West to landing zone

The main change is this. Today one subscription contains everything. In the new design there is a **hierarchy of management groups**.

Each subscription is a unit of ownership, rules and cost. For example, RoutePlan in production gets its own, so Seema sees its cost without asking anybody. This is the shape of the Azure Landing Zone (ALZ) reference architecture from Microsoft's Cloud Adoption Framework (Microsoft's guide to moving to Azure). AetherCorp uses it almost without changes.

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

Notice these things. [Chapter 1](#az-hierarchy-alz) teaches all of them.

- **Platform and landing zones.** Manoj's team and Ritu own the platform subscriptions (shared services). Product teams, such as Amit's, own the application landing zones.
- **Corp and Online.** Corp landing zones are private and connected to the hub. Online landing zones can offer things to the internet, but only through approved entry points.
- **The Security management group** is a recent addition to the ALZ hierarchy (announced in July 2025). It is for a separate Security subscription that holds Sentinel (Microsoft's security monitoring tool) and similar tools. Existing setups can choose to add it. AetherCorp is starting new, so it does.
- **Sandbox** subscriptions let engineers try things freely. They have a budget and no way to reach production data.
- **Decommissioned** holds subscriptions that are being closed. Rules there stop anyone creating anything new.

The relationships underneath are simple. The exam tests them very often.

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

> **Aha!** Policy and RBAC are both **inherited downwards**. Assign "deny public blob access" once at the AetherCorp intermediate root (the company's top management group). Every subscription created later gets it automatically. So Amit's click becomes impossible, not just advised against.

### Hub-and-spoke with the Leeds datacentre

After the hierarchy comes the network. The Connectivity subscription holds a **hub VNet**. The hub has Azure Firewall, the gateways (connections) to Leeds and the DNS Private Resolver.

Each application landing zone gets its own **spoke VNet**. Each spoke is peered (connected) to the hub. Its addresses come from a plan that never clashes with Leeds.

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

Three rules hold this design together. [Chapter 3](#az-hub-spoke) explains each in depth.

1. **Peering is not transitive.** Spoke 1 and spoke 2 both peer with the hub. That does not let spoke 1 reach spoke 2. For example, a call from RoutePlan to WareFlow does not go straight across. Traffic between spokes goes through Azure Firewall because user-defined routes (UDRs: your own traffic directions) send it there. This is useful: the firewall is where you check and record the traffic.
2. **Addresses come from a plan.** Ritu's IP plan gives each region a large block and each spoke a part of it. It also reserves the Leeds ranges, so they never clash again.
3. **One way out.** Spokes do not get their own way to the internet. New VNets now have private subnets by default, with no automatic outgoing access. So outgoing access is always a clear decision. It goes through the firewall, or through a NAT Gateway where the design needs one.

There is also **Virtual WAN**, a hub that Microsoft manages.

"Then why do we build our own?" asks Manoj.

"How many datacentres do we have?" Ritu asks back. "One. I don't need a railway station for one train."

Chapter 3 gives the full answer. In short:

- AetherCorp has one hub region, one datacentre and about twelve spokes. For this, a hub you manage yourself is simpler and cheaper.
- Virtual WAN is worth it with many branch offices and several hub regions. It also needs a need for every site to reach every other with routing intent (central routing rules).

### Hybrid DNS: one name, two answers

Most people get the DNS design wrong. It is the problem in [Chapter 4](#az-private-endpoints-dns). Rahul adds a private endpoint to Azure SQL, so the database gets a private IP in a spoke. The name `aether-sql.database.windows.net` must now give that **private** IP in three places:

- in the spoke itself;
- in every other peered spoke;
- in Leeds.

If any one of them gets the public IP, which is now blocked, the app fails there.

This is the working path from Leeds after the fix:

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

And this was 9 a.m. in month 3, before the fix.

"The database is running," says Rahul. "I can see it from here."

"Now ask Leeds which address it has for it," says Ritu.

Leeds still asked public DNS. So it got the public address, and nobody answers there any more.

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

> **Watch out!** A private endpoint without the right DNS is worse than no private endpoint. You then turn off public network access. Every client that still gets the public IP breaks. Design DNS **before** you create the first private endpoint, not after the first outage.

> 🔗 **Workload deep dive:** [System Design · Ch 1 · DNS: the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book) explains how DNS works in general. It goes from resolvers that look names up to TTLs (how long an answer is kept). This track adds the Azure split-horizon design (different answers for inside and outside). This covers private DNS zones, `168.63.129.16`, DNS Private Resolver and conditional forwarding from on-premises.

### Resilience and cost at a glance

The last part of the design is the hardest to draw. It is a set of trade-offs, not a set of boxes. Every application is somewhere between "cheap and easy to break" and "strong and expensive". For example, the internal wiki may be gone for an hour, and nobody calls. RoutePlan is different. The job is to put each one where the business needs it, not where habit put it.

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

See who moves, and in which direction. [Chapter 7](#az-bcdr) and [Chapter 8](#az-cost) are the reasons:

- **RoutePlan**, the SaaS product that customers use, moves up. It gets copies across availability zones (separate datacentres) and a tested failover to a second region, for a small extra cost.
- **WareFlow** has VMs that are too big and never switched off. It moves left *and* up: the right size, spread across zones and properly backed up.
- **The internal wiki** stays cheap and simple, because the business does not need more.

### The whole journey as a timeline

```mermaid
timeline
  title AetherCorp from Wild West to landing zone
  Week 1 : Public container closed : Plan agreed with Sandeep
  Month 1 : Management groups and first policies : Owner removed from 38 people, PIM for the rest
  Month 2 : IP plan and hub VNet : Spokes peered, Azure Firewall in the path
  Month 3 : Private endpoints with hub DNS : DNS Private Resolver for Leeds
  Month 4 : Front Door for ShipTrack in the EU : One WAF layer, with a reason
  Month 5 : Platform in Bicep and Terraform : OIDC pipelines, no secrets
  Month 6 : Zones, Backup and Site Recovery : First DR drill passes
  Month 7 : The £180K bill traced and fixed : Budgets and showback per team
  Month 8 : Update Manager and Azure Arc for Leeds : Auditor pre-assessment passes
```

> **Mini-challenge:** AetherCorp has one hub in UK South. Front Door serves its EU customers from West Europe, but the data stays in the UK. A product manager asks for a West Europe spoke "for performance". What do you need to check before you say yes?
>
> <details><summary>Answer</summary>
>
> Check four things.
>
> - **Data residency (where data must stay).** Some EU contracts may require EU data to stay in the EU. Others accept the UK. So a spoke there may be required, not just nice to have. Or it may break the rules, if data that must stay in the UK goes there.
> - **Network.** A West Europe spoke peered to a UK South hub means global peering (between regions). It is billed per GB in both directions. All traffic from that spoke to other spokes or Leeds goes through the firewall in UK South. That adds delay and cost. This is often the time to add a second hub.
> - **Where the delay really is.** The slow part may be the trip to the database. Moving the servers to West Europe while the data stays in UK South then makes it *worse*.
> - **BCDR.** A second region could also be the disaster recovery target. That changes the design.
>
> Chapters 3, 5, 7 and 8 each cover one of these.
>
> </details>

## The 5-step Azure mastery loop

Every chapter uses the same five steps, in the same order. Once you know them, you can go straight to the step you need:

- the decision table the night before an exam;
- the code on the day you build;
- the limits before a design review.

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
| **1** | The outage or audit blocker | A real AetherCorp failure, with a time, a person and a result | Nobody remembers "peering is non-transitive" until it breaks their deployment |
| **2** | How Azure does it under the hood | How it works inside: control plane (managing) and data plane (using), how the software network sends a packet, how DNS forwarding works, when policy is checked | You can only think about unusual cases if you know what really happens |
| **3** | Boundaries and the Well-Architected lens | When to use it and when not to. Fixed limits and quotas. Each is linked to the five Well-Architected pillars (areas) | Every Azure feature has a trap. Both the exam and production will find it |
| **4** | AZ-305 decision matrix | Tables of "if the requirement says X, choose Y, and here is why Z fails" | AZ-305 tests decisions. Every question is a requirement and four services that could be right |
| **5** | Infrastructure as code | Bicep and Terraform modules, `az` command-line commands and a guardrails checklist | A design that exists only in a drawing stops matching reality a week later |

After the five steps, each chapter has war stories (real-life style incidents), an interview corner that links to the three interview banks, key points and sources.

Step 3 of every chapter uses the five pillars of the Well-Architected Framework:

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

You will see these boxes:

> **Aha!** A moment where understanding how it works makes a design choice clear.

> **Watch out!** A trap that costs money, breaks production or fails an audit.

> **AZ-305 exam tip:** How the exam asks about this decision, and the wrong answer it usually offers.

> **Try this yourself:** A small exercise to do in your own subscription or on paper.

> **Mini-challenge:** A design question, with the answer hidden below it.

> **War story:** A short incident and what it taught.

> 🔗 **Workload deep dive:** A link to the exact section of another track that already has the application-level detail.

Read the code for its shape: how a module with settings is built in Bicep and Terraform. Exact property names and API versions are marked "shape only — check the current API version".

Azure services change faster than any tutorial. The Terraform examples use the **AzureRM 5.x** provider (GA, generally available, in July 2026). It no longer registers Azure resource providers automatically by default.

## The cross-link map

This track teaches the ground. The applications that stand on it live in other tracks.

> [!NOTE]
> The pound amounts and incidents are made-up examples. Check current limits and versions on Microsoft Learn.

This track has one main rule: **infrastructure here, applications there**. The rest of the site already teaches a lot of Azure for applications. For example, SwiftBite's small services use managed identities (sign-in without passwords). PulseStream switches between regions. NexusCommerce uses deployment stamps (repeatable copies of a system).

This track does not repeat them. When a chapter touches one of these topics, it does three things:

1. It explains briefly how the topic fits the **platform**.
2. It does not teach the application part again.
3. It links to the exact section, like this:

> 🔗 **Workload deep dive:** [Services · Ch 8 · The decision tree](#services-compute/h-the-decision-tree) explains how to choose a compute option for a service. The options are App Service, Functions, Container Apps and AKS (Azure's Kubernetes). This track adds the landing zone where those platforms run: the spoke, its private endpoints and its rules.

The Enterprise Architecture track is a special case.

"Everybody has told me why we need rules," says Amit. "But what do I type on Monday?"

That is the border between the two tracks. Enterprise Architecture explains **why**: governance as code (rules written as code), FinOps (managing cloud cost together), the review boards. This track shows **how**: the management groups, the policy definitions, the budgets as code.

This is how the tracks connect:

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

Use the next four tables like a timetable. Find your topic, then the exact section. The last column says what this track adds, so nothing is repeated.

### Governance, identity and cost

| Topic in this track | Where the depth lives | What this track adds |
|---|---|---|
| **Why governance as code** (Ch 1, 2) | [Enterprise Architecture · Ch 7 · Governance as code and tech debt](#ea-governance) | The management-group design. The real policy definitions and effects. Assigning initiatives across many subscriptions. Exemptions (allowed exceptions), remediation (repair) tasks and deployment stacks that replace Blueprints |
| **FinOps operating model** (Ch 8) | [EA · Ch 6 · Unit economics: the number that ends arguments](#ea-finops/h-unit-economics-the-number-that-ends-arguments); [EA · Ch 6 · Showback vs chargeback, and the chargeback wars](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars) | Using subscriptions and tags as the base for splitting costs. Budgets, cost exports and alerts for unusual spending, all deployed as code |
| **Tagging and allocation** (Ch 2, 8) | [EA · Ch 6 · Tagging and cost allocation: walls first, sticky notes second](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second) | Copying and enforcing tags with `modify` and `deny` policies. Why subscriptions (the "walls") come before tags |
| **Commitments** (Ch 8) | [EA · Ch 6 · Commitment-based discounts: Reservations and savings plans](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) | Which SKUs and regions each commitment (promise to use) covers. The order in which they apply. How they combine with Azure Hybrid Benefit. How to choose their scope in the hierarchy |
| **Architectural cost levers** (Ch 8) | [EA · Ch 6 · The architectural cost levers](#ea-finops/h-the-architectural-cost-levers); [Services · Ch 11 · FinOps: cost per order is the number that matters](#services-scale/h-10-finops-cost-per-order-is-the-number-that-matters) | Costs that come from the network design: peering between regions, NAT Gateway and firewall data processing, egress (data going out) and the bill for collecting logs |
| **Zero trust principles** (Ch 2, 4) | [Services · Ch 10 · Zero trust in three principles](#services-security/h-zero-trust-in-three-principles); [Services · Ch 10 · Least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) | Zero trust (trust nothing without checking) as platform defaults: deny policies, PIM, private endpoints set by policy, and firewall checks between spokes |
| **Managed identities and Key Vault** (Ch 2, 6) | [Services · Ch 10 · Step 1: a managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service); [Services · Ch 10 · Step 3: Key Vault for the secrets that still must exist](#services-security/h-step-3-key-vault-for-the-secrets-that-still-must-exist) | Workload identity federation for pipelines. RBAC as the new default for Key Vault. The retirement date of the Key Vault control-plane (management) API |
| **Data stores off the internet** (Ch 4) | [Services · Ch 10 · Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet) | The DNS that makes it work across spokes and on-premises, and the policies that make it the default |
| **Governance at scale for services** (Ch 2) | [Services · Ch 10 · Step 9: guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance) | The order in which policy is checked, the 11 effects, `denyAction`, assignment at management-group level and compliance reports |
| **Zero trust for an AI and agent platform** (Ch 3, 4) | [Agentic SDLC · Ch 9 · Zero trust, applied to agents](#agentic-enterprise/h-zero-trust-applied-to-agents); [Agentic SDLC · Ch 9 · The reference architecture](#agentic-enterprise/h-the-reference-architecture); [Agentic SDLC · Ch 9 · Azure Policy ideas](#agentic-enterprise/h-8-azure-policy-ideas) | The landing zone that design sits in: an AI spoke, private endpoints, hub DNS for Foundry (Azure's AI platform) and all outgoing traffic forced through the firewall |
| **A private AI app** (Ch 4) | [Azure AI Playbook · Network: private by default](#azure-production/h-network-private-by-default) | The private DNS zones and resolver design that every private AI service depends on |

### Networking, the edge and traffic

| Topic in this track | Where the depth lives | What this track adds |
|---|---|---|
| **DNS fundamentals** (Ch 4) | [System Design · Ch 1 · DNS: the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book); [System Design · Ch 1 · DNS TTL choices](#sd-networking/h-dns-ttl-choices) | Split-horizon DNS on Azure: private DNS zones, VNet links, `168.63.129.16`, DNS Private Resolver endpoints and rulesets |
| **Edge routing: anycast and unicast** (Ch 5) | [System Design · Ch 1 · Anycast vs unicast: one address, many doors](#sd-networking/h-anycast-vs-unicast-one-address-many-doors); [System Design · Ch 1 · CDNs and the edge](#sd-networking/h-cdns-and-the-edge-bringing-the-far-end-closer) | Where Front Door fits in a landing zone, Private Link origins (private back ends), and the retirement of Front Door (classic) |
| **Traffic Manager vs Front Door** (Ch 5) | [System Design · Ch 1 · Traffic Manager vs Front Door](#sd-networking/h-traffic-manager-vs-front-door); [System Design · Ch 11 · Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer) | The full choice between four services, including Application Gateway and Load Balancer. The double-WAF mistake, and how AZ-305 words the question |
| **L4 vs L7 load balancing** (Ch 5) | [System Design · Ch 2 · L4 vs L7: what the balancer can see](#sd-load-balancing/h-l4-vs-l7-what-the-balancer-can-see); [System Design · Ch 2 · Which Azure load balancer?](#sd-load-balancing/h-which-azure-load-balancer); [System Design · Ch 2 · Global vs regional load balancing](#sd-load-balancing/h-global-vs-regional-load-balancing) | Load balancers inside a hub-and-spoke: an internal Load Balancer for NVAs (network virtual appliances, such as a firewall in a VM), Application Gateway in a spoke or in the hub, and SKU retirements |
| **Front Door and the gateway family** (Ch 5) | [Services · Ch 7 · Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins) | Where each one sits in the hierarchy, who owns it, and which policies apply |
| **Caching at the edge** (Ch 5, 8) | [System Design · Ch 6 · Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages) | How caching (keeping copies) near users lowers the cost of data leaving the back end and moving between regions |
| **Static content hosting** (Ch 5) | [Design Patterns · Ch 5 · Pattern: Static Content Hosting](#dp-sharding-index-static/h-pattern-static-content-hosting) | Private storage behind Front Door, and the retirement of CDN (classic) |
| **Front-end hosting on Azure** (Ch 5) | [Angular · Ch 16 · Deploying Angular to Azure](#ng-azure-deploy/h-how-it-works-in-plain-english); [React · Ch 16 · Deploying React and Next.js to Azure](#react-azure-deploy/h-how-it-works-in-plain-english) | The Online landing zone that those front ends are deployed into |

### Resilience, multi-region and data

| Topic in this track | Where the depth lives | What this track adds |
|---|---|---|
| **Availability zones vs regions** (Ch 7) | [Services · Ch 11 · Availability zones vs regions](#services-scale/h-availability-zones-vs-regions) | For each service: zone-redundant (spread across zones) or zonal (in one chosen zone). The price of data moving between zones, and a hub designed for zones |
| **RPO, RTO and the DR ladder** (Ch 7) | [System Design · Ch 11 · RPO and RTO: the two numbers that design everything](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything); [System Design · Ch 11 · The DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof); [Services · Ch 11 · Multi-region patterns, RTO and RPO](#services-scale/h-multi-region-patterns-rto-and-rpo) | Azure Backup compared with Site Recovery, recovery plans, and the platform side of disaster recovery: the second hub, DNS and firewall rules |
| **SLAs and error budgets** (Ch 7) | [Services · Ch 11 · SLIs, SLOs, SLAs and error budgets](#services-scale/h-slis-slos-slas-and-error-budgets) | SLA maths for a chain of Azure services, and why the number you sell must be lower than the result of multiplying them |
| **Storage redundancy** (Ch 7) | [System Design · Ch 11 · Storage redundancy at a glance](#sd-multi-region/h-storage-redundancy-at-a-glance) | The full table of LRS, ZRS, GRS and GZRS (ways to copy stored data) with durability, RA (read access) options, geo priority replication and the exceptions for Azure Files and archive |
| **Azure SQL failover** (Ch 7) | [System Design · Ch 11 · Azure SQL failover groups](#sd-multi-region/h-azure-sql-failover-groups) | Failover groups with private endpoints in both regions, and the DNS changes that go with them |
| **DR drills** (Ch 7, 9) | [System Design · Ch 11 · DR drills and game days](#sd-multi-region/h-dr-drills-and-game-days); [Services interview · Q47 · RTO, RPO and proving DR works](#services-interview-principal/h-q47-how-do-you-design-for-rto-and-rpo-and-how-do-you-prove-disaster-recovery-actually-works) | A Site Recovery test failover in a separate VNet, and drills (practice runs) as a regular operations task |
| **Deployment stamps** (Ch 1, 7) | [Design Patterns · Ch 11 · Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps) | A stamp as a subscription from the vending process, with its own spoke, quotas (limits) and rules |
| **Geode and active-active** (Ch 5, 7) | [Design Patterns · Ch 11 · Pattern: Geode](#dp-geode-stamps/h-pattern-geode); [Design Patterns · Ch 11 · Pattern: Multi-region active-active](#dp-geode-stamps/h-pattern-multi-region-active-active); [Design Patterns cheat sheet · Geode vs deployment stamps vs active-active](#dp-cheatsheet/h-geode-vs-deployment-stamps-vs-active-active) | What a second region costs the platform: another hub, global peering charges and copied DNS |
| **Messaging geo-DR** (Ch 7) | [Messaging · Ch 4 · Geo options: copying the building vs copying the post](#messaging-service-bus/h-geo-options-copying-the-building-vs-copying-the-post); [Messaging · Ch 4 · Geo-recovery: what to deploy and how to fail over](#messaging-service-bus/h-11-geo-recovery-what-to-deploy-and-how-to-fail-over); [Messaging · Ch 11 · Disaster recovery: know what actually gets copied](#messaging-operations/h-disaster-recovery-know-what-actually-gets-copied) | Private endpoints and DNS for the second (paired) namespace, and where switching the message service fits in a recovery plan |

### Compute and delivery

| Topic in this track | Where the depth lives | What this track adds |
|---|---|---|
| **Choosing compute** (Ch 3, 8) | [Services · Ch 8 · The giant comparison table](#services-compute/h-the-giant-comparison-table); [Services · Ch 8 · The decision tree](#services-compute/h-the-decision-tree) | VNet integration or private endpoints for each platform, subnet sizes, and reservations for each type of compute (servers that run code) |
| **Compute TCO** (Ch 8) | [Services · Ch 8 · Total cost of ownership: the bill you don't see](#services-compute/h-total-cost-of-ownership-the-bill-you-don-t-see) | The platform's share of the bill (hub, firewall, gateways and logs), and how to show it to teams fairly |
| **IaC basics for an app** (Ch 6) | [Services · Ch 9 · Infrastructure as code: the recipe, not the meal](#services-deployments/h-infrastructure-as-code-the-recipe-not-the-meal); [Agentic SDLC · Ch 7 · What good agent-generated Bicep looks like](#agentic-deploy-sre/h-2-what-good-agent-generated-bicep-looks-like) | Code for the platform itself: Azure Verified Modules, the ALZ accelerators (starter kits), state management, deployment stacks and policy as code in the build pipeline |

> **Try this yourself:** Choose one row from these tables that matches a problem at your work. Read the application section first, then the chapter here. The first teaches how one application uses the service. The chapter teaches how the platform makes that the safe default for every application.

## The AZ-305 exam map

AZ-305, *Designing Microsoft Azure Infrastructure Solutions*, is the design exam for the **Azure Solutions Architect Expert** certificate. You need it together with the AZ-104 administrator exam to earn the Expert certificate. Check Microsoft Learn for the current entry requirements and renewal rules.

The study guide puts the tested skills into four areas. At the time of writing, their weights (share of the exam) were roughly as below. Microsoft changes the study guide often. So **check the current AZ-305 study guide** for the exact percentages and wording before you plan your revision.

| Skill area | Approximate weight (check the current study guide) | What it covers | Where this track teaches it |
|---|---|---|---|
| **Design identity, governance and monitoring solutions** | About a quarter to a third | Logging and monitoring. Authentication (who you are) and authorisation (what you may do). Governance: management groups, subscriptions, policy, RBAC, tags | [Ch 1](#az-hierarchy-alz), [Ch 2](#az-governance-policy), [Ch 9](#az-ops-hybrid); identity detail in the [Security and Identity track](#sec-story) |
| **Design data storage solutions** | About a fifth to a quarter | Relational (table) and non-relational storage, storage accounts and redundancy, moving data between systems | [Ch 4](#az-private-endpoints-dns) (private data access), [Ch 7](#az-bcdr) (redundancy), and the data tables in the [cheat sheet](#az-cheatsheet) |
| **Design business continuity solutions** | About a sixth to a fifth | Backup and disaster recovery, high availability (staying up) | [Ch 7](#az-bcdr), [Ch 9](#az-ops-hybrid) |
| **Design infrastructure solutions** | The largest area, about a third | Compute, application design, migrations (moving systems), network solutions | [Ch 3](#az-hub-spoke), [Ch 4](#az-private-endpoints-dns), [Ch 5](#az-load-balancing), [Ch 6](#az-iac), [Ch 8](#az-cost) |

The same map as a picture. Look for Chapter 9, because it hides in three of the four areas:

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

> **AZ-305 exam tip:** AZ-305 questions rarely ask *how* to set something up. They give you a requirement and four services that all sound possible. Examples of requirements are "minimise cost", "must survive a zone failure", "on-premises clients must get the private IP" and "least administrative effort". First underline the requirement words, then remove wrong answers. Every chapter's decision matrix is written that way, and the [cheat sheet](#az-cheatsheet) collects them all.

The exam and this track differ on purpose in these ways:

- **The exam tests the standard answer. This track adds the production warnings.** "Use a private endpoint" is the exam answer. "Design the DNS first, or you will break Leeds at 9 a.m." is the production answer. You need both.
- **The exam is slower to change than Azure.** Older practice questions may still name retired products (Basic Load Balancer, Application Gateway v1, Front Door classic, Blueprints). This track teaches the current replacements and shows the dates. The [cheat sheet](#az-cheatsheet) has the full list to watch.
- **The exam asks little about IaC tools.** Chapter 6 goes deeper than AZ-305 needs, because the platform is only as good as its automation.

## Master table of contents

Nine chapters, three interview banks and one cheat sheet. Start where your problem is.

| # | Page | One line |
|---|---|---|
| — | [The AetherCorp story and cross-link map](#az-story) | The story, people, problem list, target design, exam map and every link out of this track (you are here) |
| — | [AZ-305 architecture decision cheat sheet](#az-cheatsheet) | "If the requirement says X, choose Y, and why Z fails" for every area, plus decision trees, the list of retirements to watch and simple rules |
| 1 | [Resource hierarchy, management groups and landing zones](#az-hierarchy-alz) | From one subscription to the ALZ hierarchy, with subscription vending so teams get a landing zone in minutes |
| 2 | [Governance as code: Azure Policy, RBAC and deployment stacks](#az-governance-policy) | Turn the 60-rule wiki into policies that block, report and fix, and replace Blueprints before they retire |
| 3 | [Hub-and-spoke, VNet peering, Virtual WAN and hybrid connectivity](#az-hub-spoke) | An IP plan that never clashes with Leeds, a hub with a firewall, and the choice between VPN, ExpressRoute and Virtual WAN |
| 4 | [Private endpoints, Private Link and the split-horizon DNS trap](#az-private-endpoints-dns) | Private data services whose names give private addresses from every spoke and from on-premises |
| 5 | [Global and regional load balancing](#az-load-balancing) | Front Door, Traffic Manager, Application Gateway and Load Balancer compared, and one WAF layer with a reason |
| 6 | [Bicep vs Terraform and platform automation](#az-iac) | Azure Verified Modules, state you can trust, pipelines without secrets and drift you can see |
| 7 | [Availability zones, BCDR and composite SLAs](#az-bcdr) | Zones, Backup, Site Recovery, storage redundancy and SLA maths, proven by a practice run |
| 8 | [Cloud economics and cost optimisation architecture](#az-cost) | The £180K bill explained, and a design that means no surprises on the next one |
| 9 | [Operations baseline and hybrid with Azure Arc](#az-ops-hybrid) | One way to monitor, update and back up both Azure and Leeds |
| I | [Interview bank · Tier 1](#az-interview-tier1) | Hierarchy, networking, storage and IaC basics, with model answers |
| II | [Interview bank · Tier 2](#az-interview-tier2) | Private endpoints, policy, load balancing and SLAs: the trick questions |
| III | [Interview bank · Tier 3](#az-interview-tier3) | AZ-305 architect scenarios, from the drawing to the decision |

## Choose your reading path

You don't have to read in number order. Start from what you need this month:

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
| **New to Azure platform work** | This page → [1](#az-hierarchy-alz) → [2](#az-governance-policy) → [3](#az-hub-spoke) → [4](#az-private-endpoints-dns) → [6](#az-iac) → [5](#az-load-balancing) → [7](#az-bcdr) → [8](#az-cost) → [9](#az-ops-hybrid) | Hierarchy and guardrails come first, because everything else sits inside them. Then the network, because DNS and private endpoints depend on the hub. Then code, resilience (surviving failures) and cost |
| **Sitting AZ-305** | [Cheat sheet](#az-cheatsheet) → each chapter's "AZ-305 decision matrix" and "Boundaries" sections → [Tier 2](#az-interview-tier2) → [Tier 3](#az-interview-tier3) | The exam is about decisions. Learn the decisions, then test them on scenarios |
| **Preparing for an architect interview** | [Cheat sheet](#az-cheatsheet) → [Tier 1](#az-interview-tier1) → [Tier 2](#az-interview-tier2) → [Tier 3](#az-interview-tier3). Read parts of chapters when an answer feels weak | Interviewers test the traps: transitive peering, private endpoint DNS, combined SLAs, Front Door or Traffic Manager |
| **Fixing a live estate** | The [crisis map](#az-story/h-the-crisis-map) → the matching chapter's "outage" and "guardrails checklist" → its IaC | You need to know how it works and how to fix it, quickly |
| **Coming from Services, System Design or Design Patterns** | [1](#az-hierarchy-alz) → [3](#az-hub-spoke) → [4](#az-private-endpoints-dns) → [7](#az-bcdr) → [8](#az-cost). Skip the application deep-dive boxes you have already read | You know how one app uses Azure. These chapters teach the platform under every app |

**A ten-day AZ-305 plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page and the identity and governance tables in the cheat sheet | Draw the ALZ management-group hierarchy from memory. Say where Amit's deny policy is assigned |
| 2 | Chapters 1 and 2 | Explain the 11 policy effects and the order they are checked. Say when to use `deployIfNotExists` and when `modify` |
| 3 | Chapter 3 | Design an IP plan for two regions and Leeds. Explain why peering is not transitive and what fixes it |
| 4 | Chapter 4 | Say the DNS path from a spoke and from Leeds to a private endpoint, without notes |
| 5 | Chapter 5 and the load-balancer decision tree | Choose between the four load balancers for five different requirements, under a minute each |
| 6 | Tier 1 bank | Answer every question in under two minutes |
| 7 | Chapters 6 and 7 | Compare Bicep and Terraform in one minute. Work out the combined SLA for a chain of three services |
| 8 | Chapters 8 and 9 | Compare reservation, savings plan and Hybrid Benefit. Explain where Azure Arc fits in governance |
| 9 | Tier 2 bank | Time yourself: three minutes per answer, requirement words first |
| 10 | Tier 3 bank and the simple rules in the cheat sheet | One full design round: take AetherCorp from Wild West to landing zone, in 45 minutes |

## Vocabulary

"What is a landing zone?" asks Seema. "It sounds like an airport."

"It's a place that is ready before you arrive," says Manoj. "The lights are on, and the rules are on the wall."

Nobody knows all these words in week 1. Take the one that you have just met.

| Term | Plain meaning | Taught in |
|---|---|---|
| **Tenant** | Your organisation's directory in Microsoft Entra ID (the sign-in service). It is the top of everything. It holds identities and the root management group | [Ch 1](#az-hierarchy-alz) |
| **Management group** | A folder of subscriptions (and other management groups). You set policy and RBAC there once for everything below | [Ch 1](#az-hierarchy-alz) |
| **Subscription** | A unit for billing, access and size limits. In a landing zone there is usually one per application per environment | [Ch 1](#az-hierarchy-alz) |
| **Resource group** | A container for resources that are created and removed together. Deleting it deletes everything inside | [Ch 1](#az-hierarchy-alz) |
| **Landing zone** | A ready-made, controlled environment (subscription, network, rules, identity) that an application is deployed into | [Ch 1](#az-hierarchy-alz) |
| **Azure Landing Zone (ALZ)** | Microsoft's model design and starter kits for a large-company landing zone, from the Cloud Adoption Framework | [Ch 1](#az-hierarchy-alz) |
| **Subscription vending** | An automatic, code-based process that creates a new subscription with its network, rules and budget when asked | [Ch 1](#az-hierarchy-alz) |
| **Azure Verified Modules (AVM)** | Reusable Bicep and Terraform code supported by Microsoft. Both ALZ accelerators use it by default | [Ch 6](#az-iac) |
| **Azure Policy** | A rules engine. It checks resources against rules. To enforce them it can block, report, change or deploy | [Ch 2](#az-governance-policy) |
| **Policy effect** | What a policy does when a resource matches. There are 11, such as `deny`, `audit`, `modify`, `deployIfNotExists` or `denyAction` | [Ch 2](#az-governance-policy) |
| **Initiative** | A group of policy rules assigned together, such as a basic security set | [Ch 2](#az-governance-policy) |
| **Remediation task** | A job that fixes existing resources that break `modify` and `deployIfNotExists` rules | [Ch 2](#az-governance-policy) |
| **Azure RBAC** | Role-based access control: a role (set of permissions), given to a principal (user or app), at a scope (level), and passed down to lower levels | [Ch 2](#az-governance-policy) |
| **PIM** | Privileged Identity Management: powerful roles given only when needed, for a limited time, with approval | [Ch 2](#az-governance-policy) |
| **Resource lock** | `CanNotDelete` or `ReadOnly` protection on a scope. Even Owners must remove it before they can delete | [Ch 2](#az-governance-policy) |
| **Deployment stack** | A Bicep or ARM deployment managed as one unit. It can block changes and clean up removed resources. It replaces Blueprints | [Ch 2](#az-governance-policy) |
| **Control plane vs data plane** | Control plane: managing resources through Azure Resource Manager. Data plane: working with the data itself (reading a blob, querying SQL) | [Ch 2](#az-governance-policy) |
| **VNet** | A virtual network: your private set of addresses in one Azure region, divided into subnets (smaller parts) | [Ch 3](#az-hub-spoke) |
| **Hub-and-spoke** | A network layout. Shared services (firewall, gateways, DNS) are in a hub VNet. Each application gets a spoke connected to it | [Ch 3](#az-hub-spoke) |
| **VNet peering** | A fast, private connection between two VNets. It is **not transitive** | [Ch 3](#az-hub-spoke) |
| **User-defined route (UDR)** | A routing rule that replaces Azure's default route, for example to send all traffic to the firewall | [Ch 3](#az-hub-spoke) |
| **Network security group (NSG)** | Allow and block rules on a subnet or NIC (network card), at layers 3 and 4 (IP and port). Stateful: it remembers connections | [Ch 3](#az-hub-spoke) |
| **Azure Firewall** | A stateful firewall in the hub, managed by Microsoft. Basic, Standard or Premium SKU | [Ch 3](#az-hub-spoke) |
| **VPN Gateway** | An encrypted (IPsec) tunnel to on-premises over the internet | [Ch 3](#az-hub-spoke) |
| **ExpressRoute** | A private connection to Microsoft through a network company, not over the internet | [Ch 3](#az-hub-spoke) |
| **Virtual WAN** | A hub service managed by Microsoft. It connects many branches, VPN and ExpressRoute, and any site to any site, with routing intent | [Ch 3](#az-hub-spoke) |
| **Private endpoint** | A network card with a private IP in your subnet. It connects to one PaaS (managed platform) resource over Private Link | [Ch 4](#az-private-endpoints-dns) |
| **Service endpoint** | A subnet setting that sends traffic to a PaaS service over Microsoft's own network. The service keeps its public IP | [Ch 4](#az-private-endpoints-dns) |
| **Private DNS zone** | A DNS zone, such as `privatelink.blob.core.windows.net`, that only linked VNets can see | [Ch 4](#az-private-endpoints-dns) |
| **DNS Private Resolver** | A managed service. Its inbound endpoints let on-premises ask Azure. Its outbound endpoints let Azure ask on-premises | [Ch 4](#az-private-endpoints-dns) |
| **Split-horizon DNS** | One name that gives different answers depending on where you ask from | [Ch 4](#az-private-endpoints-dns) |
| **Front Door** | Microsoft's global entry point at layer 7 (web level). DNS sends users to a nearby Microsoft location. It has CDN (caching), WAF and routing based on server health | [Ch 5](#az-load-balancing) |
| **Traffic Manager** | Global traffic routing that uses DNS only, for any protocol. The traffic never passes through it | [Ch 5](#az-load-balancing) |
| **Application Gateway** | A load balancer for web traffic (layer 7) in one region, with optional WAF, placed in your VNet | [Ch 5](#az-load-balancing) |
| **Load Balancer** | Azure's layer 4 load balancer for TCP and UDP traffic, public or internal | [Ch 5](#az-load-balancing) |
| **Bicep** | Microsoft's own language for Azure. It is turned into ARM templates and has no state file | [Ch 6](#az-iac) |
| **Terraform state** | Terraform's record of what it manages. Store it remotely, with locking | [Ch 6](#az-iac) |
| **Workload identity federation (OIDC)** | Pipelines get short-lived Entra tokens (passes) because Azure trusts them. No client secret is stored | [Ch 6](#az-iac) |
| **Availability zone** | A separate group of datacentres inside a region, with its own power, cooling and network | [Ch 7](#az-bcdr) |
| **RPO and RTO** | Recovery point objective (how much data you can lose) and recovery time objective (how long you can be down) | [Ch 7](#az-bcdr) |
| **Composite SLA** | The combined availability of services in a chain. It is lower than any one of them | [Ch 7](#az-bcdr) |
| **Azure Site Recovery (ASR)** | Copies VMs and servers to another region or to Azure, with recovery plans and test failover | [Ch 7](#az-bcdr) |
| **Recovery Services vault** | The store that holds Azure Backup data and Site Recovery settings | [Ch 7](#az-bcdr) |
| **LRS, ZRS, GRS, GZRS** | Ways to copy stored data: in one datacentre, across zones, also to a paired region, or zones and a paired region together | [Ch 7](#az-bcdr) |
| **Savings plan** | A promise to spend a set amount per hour for one or three years. The discount applies across compute services and regions | [Ch 8](#az-cost) |
| **Reservation** | A promise for one or three years to use a specific SKU or family in a specific region, for a bigger discount | [Ch 8](#az-cost) |
| **Azure Hybrid Benefit** | Using Windows Server or SQL Server licences you already own (with Software Assurance or subscriptions) on Azure | [Ch 8](#az-cost) |
| **Azure Update Manager** | Checks and plans updates for Azure VMs and Arc-connected servers from one place | [Ch 9](#az-ops-hybrid) |
| **Azure Arc** | Shows your own and other-cloud servers and Kubernetes clusters inside Azure Resource Manager, so policy, RBAC and monitoring apply to them | [Ch 9](#az-ops-hybrid) |

## A promise before you begin

This track will not say that Azure is simple. Some decisions are really hard. Some limits are surprising.

Some default settings were made for an older world (anonymous blob access, public endpoints, Owner for everyone). The track shows you every trap in a story first. Then it explains why the trap exists.

Then it gives you code that makes the safe choice the default.

At the end, you will be able to explain the AetherCorp platform to an auditor, a finance controller or in the AZ-305 exam. You can explain it from the tenant root (top level) to the last private DNS record, and why each decision was made.

By the way, Amit becomes the first product engineer to create his own landing zone with vending. It takes eleven minutes, and every guardrail is on by default. "Is that really all?" he asks. Yes. That is the goal.

**Next:** [Chapter 1 · Resource hierarchy, management groups and landing zones](#az-hierarchy-alz)

## Check your knowledge

**1. What caused the public data problem in week 1?**

<details><summary>Show answer</summary>

A storage container was made public and then forgotten. The platform allowed it and never warned anyone.

</details>

**2. Why not simply remove everyone's access and make each change a ticket?**

<details><summary>Show answer</summary>

Engineers would be blocked. Teams would soon build in personal subscriptions that the platform team can't see.

</details>

**3. What does the landing zone give teams instead?**

<details><summary>Show answer</summary>

Each team owns its own subscriptions. Guardrails at the management group block, report or fix unsafe settings automatically.

</details>

## Summary

- The track teaches Azure core infrastructure and AZ-305 design through one company, AetherCorp.
- AetherCorp starts with one unplanned subscription and a datacentre in Leeds.
- The platform is treated as a product: teams work freely inside automatic guardrails.
- Each chapter goes from an outage to how Azure works, its limits, a decision table and code.
- Application topics are taught in other tracks and linked from here.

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
