---
title: The HorizonCloud story and Azure service map
track: Azure Services Field Guide
date: 2026-12-02
summary: The story, the people and the problems behind a guide to about sixty Azure services. It has a quick-lookup table, a list of retirements, a six-point plan for each service and links to every deep-dive track.
---

Your first morning in a new job. The badge works, the laptop doesn't, and somebody has already put a bill on your desk. One line on it is bigger than all the others, and nobody meant to buy it. After this page, you can check whether an Azure service is ready for real customers, and find the chapter that helps you.

## Learning objectives

After reading this page, you'll be able to:

- Describe what the Azure services track covers.
- Explain the problems HorizonCloud found in week 1.
- Use the six-point blueprint to judge a production service.
- Find the chapter or lookup table you need.

## In short

This track is the site's **master catalogue (full list) of Azure services**. It covers about sixty of them, from virtual machines to Microsoft Foundry.

For each service it tells you:

- what it is for, and when not to use it;
- which tier (edition) to start with;
- how to set it up for production: private networking, managed identity, scaling, backup and the cost traps.

One story teaches it all. You are the new principal Azure architect at **HorizonCloud**, a UK and EU start-up (a new, young company). It is building three digital products on Azure at once. Until now, whoever opened the portal first chose each service.

The other tracks on this site go deep. The Databases track explains how a Cosmos DB partition really works. The Kubernetes track explains every step a request takes into a pod.

This track goes **wide**. It answers the questions of a normal working day: *which* service, *which* tier, *which* settings, and *what is retiring* (being switched off). Every service section ends with a link to the detailed page. So you never read the same explanation twice.

Each chapter uses the same six-point blueprint (plan) for every service:

- what it is;
- when to use it;
- a production checklist;
- a reference architecture (an example design);
- the `az` CLI and Bicep code to set it up;
- field notes from real failures.

At the end you can pick the right service in a minute. You can defend the tier in a design review. You can also spot a retired SKU (edition) in someone else's design before it goes live.

## Words you need

| Word | Simple meaning |
|---|---|
| Service | One product that Azure sells, such as a database or a queue |
| Tier / SKU | The edition of a service. It sets the price, limits and features |
| Production | The live system that real customers use |
| Portal | The Azure website where you create things by clicking |
| Catalogue | The team's list of services, with rules for each one |
| Standard | An agreed, written way to do something |
| Subnet | A smaller part of a virtual network |
| VNet | A virtual network: your private network in Azure |
| Public IP | An address that anyone on the internet can reach |
| Egress | Network traffic that goes out |
| Managed identity | A sign-in for an Azure resource, with no password for you to keep |
| Retirement | Microsoft ends a service, tier or model |
| Estate | All the things a company runs in the cloud |

## Week 1: the invoice, the dead subnet and the scan

You planned to spend these five days meeting people. The company had other plans for you.

### Monday, 09:10: the first full invoice

You join HorizonCloud at the start of its second month. Ashok, the FinOps analyst (he looks after cloud costs), is at your desk before your laptop is. He has the first full month's Azure bill.

It is £6,100. About £2,400 of that is one GPU virtual machine (a computer with a graphics processor). Nisha, the data and AI lead, borrowed it for a Horizon Insights demo three weeks ago.

It has been running ever since, doing nothing. Every number in this story is illustrative (an example), but the pattern is real.

```mermaid
pie showData
  title First full month's Azure bill, illustrative £
  "Idle GPU VM from a demo" : 2400
  "App Service and Azure SQL" : 1100
  "Storefront and cron VMs" : 900
  "Redis Premium cache" : 800
  "Storage, mostly Hot-tier video" : 700
  "Everything else" : 200
```

"The GPU is easy to see," Ashok says. "But who do I call about the rest?"

That is his real point. Nobody can say who owns half of the list, or why it is on that tier.

Amit built most of what is running. He is HorizonCloud's most productive developer. When someone needed something live, he opened the portal, picked the first service that worked and released it. There were no standards, so nobody told him to do it differently. Most of it works.

This is the estate at the start of month 2:

| Part | What Amit chose | Why it seemed fine |
|---|---|---|
| Shop storefront | One Windows VM with a public IP and RDP open | The tutorial did it that way |
| Shop catalogue API | App Service on a Basic plan | Basic was the cheapest |
| Orders database | Azure SQL Database on the DTU model | The portal showed it first |
| Cache | Azure Cache for Redis, Premium tier | It had every feature the docs mentioned |
| Learn video transcoder | Azure Functions on a Windows Consumption plan | Scale to zero seemed clever. But it times out on every long video |
| Learn videos | One storage account, Hot tier, anonymous read, account key in an app setting | The web player could fetch files with no token |
| Insights assistant prototype | The borrowed GPU VM | It was there |
| Nightly report | A second VM that exists to run one cron job | Cron is familiar |
| Partner webhook receiver | Azure Container Instances, with no VNet | The fastest way to run a container |
| Container images | A public Docker Hub repository under Amit's personal account | He already had an account |

Amit is at your desk by 10:00. He says sorry for the GPU. You stop him. "You released seven prototypes (early versions) in a month. Nobody gave you a list of what is allowed in production. A standard was missing. You did not make a mistake."

### Tuesday, 11:30: the subnet that couldn't reach anything

On Tuesday, Amit creates a new subnet for the Shop's payment workers and a second storefront VM. Nothing in it can reach the internet. Package installs time out. The payment partner's API times out. The old subnet next to it still works.

Nobody changed anything. Since **31 March 2026**, new subnets are **private by default**. Azure has retired default outbound access (automatic internet access) for new networks. So a VM or app now needs a way out that you set up yourself.

```mermaid
sequenceDiagram
  autonumber
  participant OLD as Worker on the old subnet
  participant NEW as Worker on the new subnet
  participant NET as Azure networking
  participant PAY as Payment partner API
  OLD->>NET: HTTPS to the partner
  NET->>PAY: Default outbound access, an implicit public IP
  PAY-->>OLD: 200 OK
  NEW->>NET: HTTPS to the partner
  NET--xNEW: No route out. The subnet is private and has no NAT Gateway
  Note over NEW,NET: Fix with an explicit egress path, not a public IP on the VM
```

Ritu, the cloud platform lead, sees the cause within minutes. "It's not broken. It's the new default, and it's the right one. We just haven't decided how traffic leaves the network." She will decide properly in [Chapter 2](#azs-networking). Every subnet that needs egress gets a NAT Gateway (a managed way out to the internet).

### Wednesday, 15:00: the peering that failed

On Wednesday, Ritu tries to peer (connect) the Shop VNet with the Learn VNet. Then Learn can call the Shop's catalogue API. Azure refuses. Both VNets use `10.0.0.0/16`, the portal's default address space (range of network addresses). The Insights VNet uses it too.

This was the easiest mistake of the week to make and the most expensive to undo. To change an address plan, you must rebuild everything that uses it. No other network decision is like that.

### Thursday, 16:15: Shweta's scan

On Thursday, Shweta, the security engineer, runs her first scan from outside. She sends this list, with no greeting:

1. RDP (remote desktop) is open to the internet on the storefront VM. SSH (remote command line) is open on four more VMs.
2. The nightly report VM has no backup.
3. Every container image lives in a public registry under one person's personal account.
4. The Learn video container allows anonymous read, and the storage account key sits in plain text in an app setting.
5. The Learn admin portal is reachable by anyone who guesses its URL.
6. The one Key Vault (a safe for secrets) was created from an old Bicep sample. It uses access policies, and purge protection is off. The template also fixes an old control-plane API version from 2023.

"None of these is unusual," Shweta says. "They are the default settings. That is the problem."

### Friday: what you write on the whiteboard

On Friday you bring the key people into one room:

- Sunita, the founder and CEO;
- Vikram, the CTO;
- Ritu, Amit, Shweta, Nisha and Ashok.

You draw HorizonCloud's estate as you understand it after four days. Then you write three lines under it.

> 1. **Choose by the problem, not by what the portal shows first.** Every new service starts from a written scenario and the chooser. It does not start from the portal's quick-create page.
> 2. **Every production service has a standard.** Before production, the team writes down tier, network, identity, scaling, backup and cost. It uses the same six-point blueprint every time.
> 3. **Private by default, identities not keys, an owner and a budget on everything.** No anonymous access. No secrets that people can read. No resource without a tag (label) that says who owns it.

Ritu adds a fourth line in the corner: **and a retirement date column.** Several of Amit's choices were reasonable defaults two years ago. Today they are on a retirement list.

Sunita asks only one question. "I promised investors three products by month 6. Does this slow us down?"

"It makes month 6 faster," you say. "Today every team learns the same lessons alone. Vikram wants a compute standard by the end of this month. The other standards come when the business needs them."

This is how people will remember the week:

```mermaid
timeline
  title Week 1 at HorizonCloud, the start of month 2
  Monday : The first full invoice, £2,400 of it an idle GPU VM
  Tuesday : A new subnet can't reach the payment partner
  Wednesday : Three VNets, one address space, no peering
  Thursday : Open RDP and SSH, public images, an account key in settings
  Friday : Three rules and a retirement date column
```

> **Aha!** Nothing in week 1 was an outage (the site going down). The bill, the dead subnet, the failed peering and the open ports were all *quiet* failures. A standard catches this kind before it becomes a big problem. The big problems come later: the spring sale in month 5, a flash sale in month 6 and the Black Friday rehearsal in month 9. Each chapter shows which standard would have stopped one of them.

## The premise

One small company, three products, and too many ways to build each of them.

### What HorizonCloud is

HorizonCloud is a start-up with an office in Manchester and customers across the UK and the EU. Sunita has promised investors three products by month 6, all on one shared platform:

| Product | What it does | What it asks of Azure |
|---|---|---|
| **Horizon Shop** | Online commerce: storefront, catalogue, checkout, orders, and a marketplace for suppliers | Sudden peaks in web traffic during sales, strong consistency for orders and payments, outbound calls to a payment partner, a link to the Milton Keynes fulfilment centre |
| **Horizon Learn** | Video learning: courses, streaming, progress tracking and certificates | Large video files, transcoding (converting video) that comes in bursts, many small progress writes, business customers who send security questionnaires |
| **Horizon Insights** | Analytics and an AI assistant for merchants and internal teams | A data platform, document extraction, retrieval over private data with permissions, model choice and guardrails |
| **The platform** | Shared landing zone, networking, identity, observability and pipelines | Standards every product team can reuse without asking |

HorizonCloud's numbers, all illustrative:

| Measure | Value |
|---|---|
| Age when you join | Two months |
| First full month's Azure bill | About £6,100, with £2,400 of it one idle GPU VM |
| Regions | UK South is the primary region; West Europe holds EU customer data and is the disaster recovery region |
| On-premises | One site: the Milton Keynes fulfilment centre, which runs the warehouse management system. The Manchester office is a branch with a small site-to-site VPN |
| Horizon Learn by month 11 | About 6,000 hours of video, and a first enterprise pilot with a large UK insurer |
| Horizon Insights by month 11 | Paying customers for the analytics product and its AI assistant |

### Why a service catalogue

Azure has hundreds of services, and many of them do similar jobs. There are four ways to balance load, at least five ways to run a container, three message brokers and several places to store a vector.

Each choice has tiers. The tiers differ in things that matter in production: zone redundancy, private networking, SLAs (promised uptime) and scale limits. For example, the catalogue API got the Basic plan because it was the cheapest. The cache got Premium because it had every feature. Nobody asked what production needs.

"Can't we just take the best service of each kind?" Vikram asks.

"Best for what?" says Ritu. "We have seven prototypes in seven different places. Each one handles secrets, networking and logs in its own way. And each one looked best to somebody."

The fix is a **catalogue that makes recommendations**. For each service, it says:

- what the service is for;
- the tier to start with;
- the settings every production deployment must have;
- the runner-up, and when to pick it instead.

Ritu will own the catalogue and run it like a product. This track is its text.

### What this track is not

- **Not a deep dive.** It does not explain B-trees, Kafka partitions or the Kubernetes scheduler. The other tracks do, and every section links to them.
- **Not a price list.** It gives no prices, because they change by region and month. It names the things you pay for and the cost traps. You check the current pricing page.
- **Not an exam guide.** The AZ-305 exam map is in the [Azure Infrastructure track](#az-story/h-the-az-305-exam-map). This track overlaps with it, but it's organised by service, not by exam objective.
- **Not fixed.** Azure changes every month. Every status and date here was checked in early December 2026. Anything that is not certain is marked "check the current docs".

## Meet the cast

Each person has one fixed role on every page of this track. Read the last column first. It explains most of their arguments.

| Who | Role | Where they help most | What they care about |
|---|---|---|---|
| **Sunita** | Founder and CEO | The month-6 promise to investors; "Will the next sale lose orders?" (Ch 5) | Three products that stay up on sale days, and a bill that grows slower than revenue |
| **Vikram** | CTO | Asking for a compute standard by the end of month 2 (Ch 1); the Black Friday rehearsal (Ch 7) | Teams release features instead of struggling with infrastructure |
| **Ritu** | Cloud platform lead; owns the landing zone and the service standards | The hub-and-spoke network and egress (Ch 2), the catalogue itself (every chapter) | One way to do each thing, written down, enforced by policy |
| **Amit** | Developer who picked the first service that worked in the portal | The "before" picture in most chapters. Later he is the best reviewer of new standards | Never again being the person whose default setting failed |
| **Shweta** | Security engineer | Thursday's scan; the insurer's security questionnaire (Ch 6) | No secrets a human can read, no public endpoints without a reason |
| **Nisha** | Data and AI lead | The data platform choice (Ch 8), the Insights assistant and Foundry (Ch 9) | Models and data platforms that will not be retired while she still needs them |
| **Ashok** | FinOps analyst | The first invoice (week 1), the storage bill (Ch 3), the log bill (Ch 7) | Every resource tagged, every steady workload committed, every log on the right plan |
| **You** | HorizonCloud's new principal Azure architect | Every chapter | Decisions that still work on the busiest day of the year |

And the people outside HorizonCloud, all described by role:

| Who | Role in the story |
|---|---|
| **The payment partner** | Receives HorizonCloud's card payment calls, and notices when they stop |
| **The Milton Keynes fulfilment centre team** | Run the warehouse management system that every Shop order reaches |
| **A warehouse management vendor and a marketing agency** | Bring software with awkward database needs in month 5 (Ch 4) |
| **A marketplace partner** | Wants to sell Horizon Learn courses through its own app, with an API (Ch 5) |
| **A large UK insurer's security team** | Sends 140 questions before an enterprise pilot (Ch 6) |
| **The auditors** | Want Shop invoices kept, unaltered, for years (Ch 3) |

> **Watch out!** Amit appears at the start of most chapters, because his first choices are the "before" picture. He is never the bad person in the story. A design review should produce a standard, not a name to blame. If it produces a name, the same failure happens again with a different name.

## The crisis map

Every chapter starts with a business problem. That problem forces the choices in the chapter. Here is the full list, in story order:

| Ch | Stage | The business problem | What it forces |
|---|---|---|---|
| [1](#azs-compute) | Month 2 | Seven prototypes, each hosted in a different way: a storefront on a VM with open RDP, a transcoder that times out, an idle GPU VM, a VM that only runs cron, and images in a personal registry | VMs and scale sets vs App Service vs Functions vs Container Apps vs AKS; plans, tiers, zones and autoscale; ACI for one-off jobs; ACR for images |
| [2](#azs-networking) | Month 2 | A new subnet that can't reach the payment partner, three VNets on the same address space, and SSH open on four VMs | VNets and NSGs, NAT Gateway, Bastion, Load Balancer vs Application Gateway vs Front Door vs Traffic Manager, Azure Firewall, Private Link, DNS, VPN and ExpressRoute to Milton Keynes |
| [3](#azs-storage) | Month 3 | The storage bill doubles because every Learn video is Hot; anonymous read and an account key; auditors want invoices kept unaltered; a failing office file server; Azure does not allow Premium SSD v2 as an OS disk | Blob tiers and lifecycle rules, immutable storage, redundancy, Files with File Sync, Queue and Table storage, managed disk types, and Elastic SAN |
| [4](#azs-databases) | Month 5 | The spring sale keeps the DTU orders database stuck at 100%. A vendor needs SQL Agent and CLR. Learn's PostgreSQL runs out of connections. A MySQL-only CMS. Chat history for UK and EU users. The Redis retirement notice | Azure SQL vCore and Hyperscale, Managed Instance, SQL Server on VMs, PostgreSQL and MySQL flexible server, Cosmos DB, and Azure Managed Redis |
| [5](#azs-integration) | Month 6 | A flash sale (short, very busy sale). Checkout waits for a slow warehouse call. Customers are charged twice. Orders are lost because commands were sent as events. A partner wants an API. Clickstream data goes into SQL row by row. The token bill doubles | Service Bus vs Event Grid vs Event Hubs, API Management and its AI gateway policies, and Logic Apps vs Functions for workflows |
| [6](#azs-security) | Month 6 | An insurer's 140-question security questionnaire: SMS MFA, permanent Owners, a password table they built themselves, keys in settings, an old Key Vault, a free-tier Defender, no policies, and a Purview retirement banner | Entra ID and Entra External ID, managed identities and federation, Key Vault and Managed HSM, Defender for Cloud, Azure Policy, and Purview's split future |
| [7](#azs-observability-devops) | Month 9 | The Black Friday rehearsal: checkout latency jumps from 400 ms to 6 s with no traces, the log bill jumps from £900 to £7,400, and a bad release takes 40 minutes to roll back | Azure Monitor and Log Analytics, Application Insights with OpenTelemetry, Managed Prometheus and Grafana, Chaos Studio, App Configuration, and Azure DevOps vs GitHub Actions |
| [8](#azs-data) | Month 11 | The company got two data platforms without planning it, so it has two bills and two permission systems. An older Azure Data Factory still brings in the supplier prices. And finance's nightly ERP export started as a script on a laptop | Azure Data Factory vs Fabric Data Factory, Microsoft Fabric vs Azure Databricks, and one copy of the data for both |
| [9](#azs-ai) | Month 11 | The assistant uses On Your Data, `o3-mini` and the Assistants API, which are all retired. It almost shows a private finance spreadsheet. People type supplier invoices in again by hand | Microsoft Foundry and its models, Foundry IQ (Azure AI Search), Content Safety, Document Intelligence vs Content Understanding |
| [I–III](#azs-interview-tier1) | Any time | The interview loop for HorizonCloud's next cloud hire, and for yours | 56 questions in three tiers, each with follow-ups |

The same story, laid out in time:

```mermaid
timeline
  title HorizonCloud's first year with a service catalogue
  Month 2 : Week 1 invoice, dead subnet and scan : Compute standard : Hub-and-spoke and explicit egress
  Month 3 : Storage baseline, lifecycle tiers and immutable invoices
  Month 5 : Spring sale on a DTU database : The database estate redesigned
  Month 6 : Flash sale and the integration layer : The insurer's security questionnaire
  Month 9 : Black Friday rehearsal : Traces, table plans and feature flags
  Month 11 : The assistant rebuilt on Foundry : Fabric for Insights BI, Databricks for Learn ML
```

In week 1, Ritu puts every service Amit chose on a simple grid. The two directions are her estimates: how risky the choice is in production, and how hard it is to change. The team fixes the top-left group this month. Each item in the top-right group gets its own project.

```mermaid
quadrantChart
  title Month-2 service choices, illustrative
  x-axis Easy to change --> Hard to change
  y-axis Low production risk --> High production risk
  quadrant-1 Plan a migration project
  quadrant-2 Fix this month
  quadrant-3 Leave for now
  quadrant-4 Fix when touched
  Storefront VM with open RDP: [0.3, 0.95]
  Anonymous read with account key: [0.2, 0.9]
  Images in a personal registry: [0.25, 0.85]
  Transcoder on Consumption: [0.35, 0.65]
  ACI webhook without a VNet: [0.2, 0.55]
  App Service Basic for the API: [0.15, 0.6]
  Idle GPU VM: [0.05, 0.45]
  Cron-only VM: [0.15, 0.35]
  Overlapping VNet address spaces: [0.9, 0.72]
  DTU orders database: [0.6, 0.7]
  Redis Premium, retiring: [0.65, 0.45]
```

Ashok finds the GPU at the bottom left. "£2,400 on my bill, and the grid says 'leave for now'?"

"The grid shows production risk, not money," says Ritu. "An idle machine can't lose an order."

"Then I'll keep my own grid," says Ashok.

## HorizonCloud's estate, before and after

This is Friday's whiteboard, tidied up. Every weak point on it becomes a chapter.

### Before: the first tile that worked

```mermaid
flowchart LR
  users["Shoppers and learners"]
  vm["Virtual Machine<br/>storefront, RDP open"]
  app["App Service<br/>Basic plan, catalogue API"]
  fn["Azure Functions<br/>Windows Consumption transcoder"]
  aci["Container Instances<br/>webhook, no VNet"]
  sql["Azure SQL Database<br/>DTU, public endpoint"]
  redis["Azure Cache for Redis<br/>Premium, retiring"]
  st["Storage Account<br/>Hot tier, anonymous read"]
  gpu["Virtual Machine<br/>idle GPU, demo leftover"]
  hub["Docker Hub<br/>personal account"]
  users --> vm
  users --> app
  vm --> sql
  app --> sql
  app --> redis
  fn --> st
  users --> st
  hub -.->|"images"| aci
```

"But every box on it works," says Amit.

"That's why nobody looked," says Shweta. She points at the arrow from the learners to the storage account. "Who asks for a name here?"

Nobody does. That arrow is the anonymous read from Thursday's scan. So read the picture as a list of findings:

| Finding | Where you can see it | Chapter |
|---|---|---|
| A storefront on a VM, a function that times out, an idle GPU, a cron-only VM, images in a personal registry | The compute boxes | [Ch 1](#azs-compute) |
| No egress plan, overlapping address spaces, public IPs and open management ports | Every box with an internet arrow | [Ch 2](#azs-networking) |
| Every video in the Hot tier, anonymous read, an account key in settings | The storage account | [Ch 3](#azs-storage) |
| A DTU tier that will be stuck at 100% in the spring sale, and a cache tier on a retirement list | The SQL and Redis boxes | [Ch 4](#azs-databases) |
| Direct calls between services, and later, commands sent as events | Not on the diagram yet, and that is the problem | [Ch 5](#azs-integration) |
| Keys in settings, public endpoints, an old Key Vault, no policies | Almost every arrow | [Ch 6](#azs-security) |
| Logs without traces, and no plan for what gets logged where | Not on the diagram at all | [Ch 7](#azs-observability-devops) |
| No plan for where the data of three products comes together | Not on the diagram, and nobody has asked yet | [Ch 8](#azs-data) |
| An assistant prototype with no model or guardrail standard | The GPU box | [Ch 9](#azs-ai) |

### After: a standard for every box

By month 11, the same estate looks like this:

```mermaid
flowchart LR
  fd["Azure Front Door<br/>Premium, WAF"]
  subgraph spoke["Product spokes, UK South, private subnets"]
    web["App Service<br/>Premium v4 storefront"]
    aca["Azure Container Apps<br/>APIs, workers and GPU"]
    nat["NAT Gateway<br/>StandardV2"]
    pe["Private Endpoint<br/>one per data service"]
  end
  apim["API Management<br/>partners and AI gateway"]
  sb["Service Bus<br/>commands"]
  sql["Azure SQL Database<br/>Hyperscale orders"]
  pg["Azure Database for PostgreSQL<br/>Learn, PgBouncer"]
  cos["Azure Cosmos DB<br/>Insights chat history"]
  amr["Azure Managed Redis"]
  kv["Key Vault<br/>Azure RBAC"]
  fdry["Microsoft Foundry<br/>Foundry IQ"]
  fd --> web
  fd --> apim
  apim --> aca
  web --> aca
  aca --> sb
  aca --> pe
  pe --> sql
  pe --> pg
  pe --> cos
  pe --> amr
  aca --> kv
  aca -->|"payments egress"| nat
  aca --> fdry
```

"That's more boxes than before," says Sunita. "Is this really better?"

"Point at any box," says Ritu. "I can tell you who owns it and why it's there. In month 2, I couldn't."

For example, follow the nightly report. In month 2, it has a whole VM for one cron job, and no backup. By month 11, it is a job on Container Apps, and nobody has a VM to patch for it. These are all the changes:

| Concern | Month 2 | Month 11 | Taught in |
|---|---|---|---|
| Storefront | One Windows VM with open RDP | App Service Premium v4 with deployment slots and a private endpoint, behind Front Door | [Ch 1](#azs-compute) |
| APIs and workers | App Service Basic; a webhook in ACI with no VNet | Container Apps in a VNet-integrated environment | [Ch 1](#azs-compute) |
| Batch, GPU and images | A Consumption function that times out, an idle GPU VM, a cron VM, a personal registry | A Spot scale set for transcoding, Container Apps serverless GPUs and jobs, ACR with managed identity pulls | [Ch 1](#azs-compute) |
| Network | Three VNets on `10.0.0.0/16`, no plan for outbound traffic, public IPs | Hub-and-spoke per region with a planned address space, NAT Gateway, Bastion and Azure Firewall | [Ch 2](#azs-networking) |
| Storage | One Hot-tier account, anonymous read, an account key | An account baseline, lifecycle tiers, immutable invoices, Entra RBAC instead of keys | [Ch 3](#azs-storage) |
| Orders | A DTU database stuck at 100% in the spring sale | Azure SQL Database Hyperscale on vCore | [Ch 4](#azs-databases) |
| Learn and Insights data | A Burstable PostgreSQL server out of connections; no store for chat history | PostgreSQL General Purpose with built-in PgBouncer; Cosmos DB for activity and chat history | [Ch 4](#azs-databases) |
| Cache | Azure Cache for Redis Premium, retiring | Azure Managed Redis | [Ch 4](#azs-databases) |
| Asynchronous work | Synchronous calls, and commands sent through Event Grid | Service Bus for commands, Event Grid for notifications, Event Hubs for clickstream | [Ch 5](#azs-integration) |
| Partner API | The internal backend, open to the internet | API Management with subscriptions, JWT validation, rate limits and AI gateway policies | [Ch 5](#azs-integration) |
| Customer sign-in | A password table they built themselves | Microsoft Entra External ID | [Ch 6](#azs-security) |
| Secrets | Keys in settings, an old Key Vault | Managed identities everywhere; Key Vault with Azure RBAC and purge protection | [Ch 6](#azs-security) |
| Observability and delivery | Logs without trace IDs, every diagnostic setting on one plan, a pipeline secret | OpenTelemetry traces, table plans by value, feature flags, federated pipelines | [Ch 7](#azs-observability-devops) |
| Data platforms | Fabric and Databricks, each started by a different team | Fabric for Horizon Insights' BI, Databricks for Horizon Learn's recommendations team, joined by metadata mirroring so there is one copy of the data | [Ch 8](#azs-data) |
| AI assistant | On Your Data, `o3-mini` and the Assistants API | Foundry, a current model on the Responses API, Foundry IQ with document-level access, Content Safety | [Ch 9](#azs-ai) |

> **Why Service Bus for commands, and not Event Grid?** "Take the payment" is an order to one worker, and it must not get lost. Service Bus holds it until the worker says that it's done. Event Grid pushes at its own speed, so a slow payment service gets even more calls on Black Friday. **I'd change when** the message only says that something has happened, such as "the picture is ready". [Duel in detail](#why-messaging/h-service-bus-or-event-grid)

### One order, end to end

The "after" diagram is easier to trust after you follow one request through it. Here a shopper places an order on Black Friday:

```mermaid
sequenceDiagram
  autonumber
  participant B as Shopper browser
  participant FD as Front Door with WAF
  participant API as Shop API on Container Apps
  participant SQL as Azure SQL Hyperscale
  participant SB as Service Bus queue
  participant WH as Warehouse worker
  participant PW as Payments worker
  participant PAY as Payment partner
  B->>FD: POST /orders over TLS
  FD->>API: Forward over Private Link after WAF checks
  API->>SQL: Insert order and outbox row in one transaction
  API-->>B: 202 Accepted with the order id
  API->>SB: Send ReserveStock with MessageId set to the order id
  SB->>WH: Deliver with a peek-lock
  WH-->>SB: Complete after stock is reserved
  SB->>PW: Deliver TakePayment
  PW->>PAY: Charge the card through the NAT Gateway static IP
  PAY-->>PW: Approved
  Note over API,PW: No secrets anywhere. Every hop uses a managed identity.
```

Look at step 4, for example. The shopper gets an answer before the warehouse or the payment partner knows about the order. So a slow warehouse can't hold up the checkout.

Behind the arrows are six decisions, and this track makes each of them once. They are the edge, the compute plan, the database tier, the message broker, the way out to the internet and the identity.

### Amit's experience, as he'd score it

Amit kept notes when he released his first prototypes. He did it again in month 10, when he released Learn's certificate service using the new standards. His scores go from 1 (very bad) to 5 (very good):

```mermaid
journey
  title Shipping a new service, month 1 vs month 10
  section Month 1, no standards
    Pick a service in the portal: 5: Amit
    Guess the tier: 3: Amit
    Paste the connection string: 4: Amit
    First busy day on the new service: 1: Amit
    Security scan afterwards: 1: Amit, Shweta
  section Month 10, with the catalogue
    Find the scenario in the chooser: 4: Amit
    Copy the Bicep from the chapter: 4: Amit, Ritu
    Managed identity, no secrets: 5: Amit, Shweta
    Cost tag and budget by default: 4: Amit, Ashok
    First busy day on the new service: 5: Amit
```

> **Aha!** With the catalogue, Amit's first five minutes were a little slower. His first busy day was much calmer. Every platform standard makes this trade. If a standard makes the first five minutes *much* slower, people avoid it. So keep the Bicep code easy to copy and paste.

## The Master Azure Services Quick-Lookup Matrix

This is the catalogue that Ritu keeps on the platform team's wiki. It has every service in the nine chapters, one row each. One row tells you:

- what the service is for;
- where to start;
- the one problem that catches people;
- which chapter covers all six points.

How to read the columns:

- **Category** is the job the service does, not Microsoft's marketing group.
- **Start with** gives a dev/test choice and a production choice, separated by an arrow. These follow Microsoft Learn as checked in early December 2026. Tier feature sets change, so check the current tier comparison before you buy.
- **Watch out** is the mistake teams make most often, or a retirement you must plan for.

"Do I have to read all of this?" asks Amit.

"One row, on the day you need it," says Ritu. "But read it to the end. I wrote the whole thing for the **Watch out** column."

If you only want the "which one?" answer for a scenario, go straight to [the chooser](#azs-chooser).

### Compute (Chapter 1)

| Service | Category | What it's for | Start with | Watch out | Ch |
|---|---|---|---|---|---|
| **Azure Virtual Machines** | IaaS compute (rented servers) | Full control of the operating system: moving old apps unchanged, licensed or old software, custom agents | Small general-purpose size with auto-shutdown → a current v6 or v7 family across availability zones, for example the AMD-based Dasv7 family (GA January 2026) | You must patch, harden and back up. F, Fs and Fsv2 capacity restrictions began in July 2026, so don't make them your standard | [1](#azs-compute) |
| **Virtual Machine Scale Sets** | Elastic IaaS | Many identical VMs that scale on metrics and spread across zones | Manual scale for tests → zone-spanning scale set with autoscale rules and health probes | Autoscale reacts in minutes, not seconds; you must build VM images in advance and give them versions | [1](#azs-compute) |
| **Azure App Service** | PaaS web hosting (Azure runs the servers) | Web apps and APIs in code or containers, without managing servers | Basic for dev → Premium v4 (GA September 2025, Windows and Linux, NVMe local storage) with zone redundancy and autoscale | A Basic or Standard plan in production has fewer instances and fewer features. If unrelated apps share one plan, one busy app slows the others | [1](#azs-compute) |
| **Azure Functions** | Serverless functions | Event-driven code on queue, timer, HTTP and event triggers | Flex Consumption (GA November 2024, Linux only) → Flex Consumption with always-ready instances and VNet integration | Linux Consumption gets no new features and retires after 30 September 2028. Windows Consumption is unaffected | [1](#azs-compute) |
| **Azure Container Apps** | Serverless containers | APIs, microservices, jobs and event-driven workers in containers, with scale to zero | Consumption plan → a workload-profiles environment with Dedicated profiles for steady load; serverless GPUs on Consumption GPU profiles | Dedicated GPU profiles must be added when the environment is created. No access to the Kubernetes API | [1](#azs-compute) |
| **Azure Kubernetes Service** | Managed Kubernetes | Many services, custom operators and a platform team that wants the full Kubernetes API | Free tier for dev → Standard tier (uptime SLA), usually AKS Automatic; Premium when you need long-term support | Managed ingress-nginx patches ended 30 November 2026: use Gateway API. Kubenet retires 31 March 2028. You must upgrade several times a year | [1](#azs-compute) |
| **Azure Container Instances** | Containers on demand | One-off jobs, build agents and short burst tasks | Standard container groups → container groups with standby pools for fast starts | No orchestration, no autoscale and no rolling upgrades: not a web hosting platform | [1](#azs-compute) |
| **Azure Container Registry** | Image registry | Store, scan and replicate container images and OCI artefacts | Basic for dev → the tier with private networking and geo-replication (Premium at the time of writing) | Pulling with admin credentials; use managed identity and `AcrPull` instead | [1](#azs-compute) |

### Networking and connectivity (Chapter 2)

| Service | Category | What it's for | Start with | Watch out | Ch |
|---|---|---|---|---|---|
| **Azure Virtual Network** | Private network | Your address space in Azure: subnets, routes and peering | One VNet per environment → hub-and-spoke with non-overlapping address plans | Since 31 March 2026, new VNets use private subnets with no default outbound access. Plan explicit egress | [2](#azs-networking) |
| **Network security groups and application security groups** | Layer 3 and 4 filtering | Allow and deny rules per subnet or NIC, grouped by role | One NSG per subnet → NSGs plus ASGs and flow logs | They don't understand FQDNs or HTTP. Use Azure Firewall for that | [2](#azs-networking) |
| **NAT Gateway** | Outbound egress | Outbound internet for private subnets, with many SNAT ports and a static public IP | StandardV2 → StandardV2 (GA January 2026, zone-redundant, needs StandardV2 public IPs) | No in-place upgrade from Standard. Not supported on delegated subnets for SQL MI, ACI or PostgreSQL flexible server | [2](#azs-networking) |
| **Azure Bastion** | Secure admin access | RDP and SSH from the browser, with no public IP on the VM | Developer (free, one VM at a time, no peering) → Standard; Premium for session recording and private-only deployment | You can upgrade a SKU but not downgrade it | [2](#azs-networking) |
| **Azure Load Balancer** | Regional layer 4 | TCP and UDP balancing inside a region, internal or public | Standard → Standard, zone-redundant | Basic retired on 30 September 2025. No TLS termination and no WAF | [2](#azs-networking) |
| **Application Gateway** | Regional layer 7 | HTTP routing, TLS termination and WAF inside a region | v2 with a WAF policy → v2 with WAF DRS 2.2 and autoscale | v1 retired on 28 April 2026. Subnet must be dedicated | [2](#azs-networking) |
| **Azure Front Door** | Global layer 7 edge | The worldwide entry point for HTTP: CDN caching, WAF and global failover | Standard → Premium for Private Link origins and managed WAF rule sets | Front Door (classic) retires 31 March 2027; CDN Standard from Microsoft (classic) retires 30 September 2027 | [2](#azs-networking) |
| **Traffic Manager** | DNS-based routing | Global routing for any protocol by answering DNS differently | Priority or performance routing with health probes | Failover waits for client DNS caches to expire; it never proxies traffic | [2](#azs-networking) |
| **Azure Firewall** | Central network firewall | Stateful filtering of egress and east-west traffic, with FQDN rules | Basic for small sites (about 250 Mbps) → Standard; Premium for TLS inspection, IDPS and URL filtering | You pay to process every packet that goes through the hub. Forced tunnelling needs careful routing | [2](#azs-networking) |
| **Private Link and private endpoints** | Private PaaS access | A private IP in your VNet for a PaaS service, so its public endpoint can be switched off | One private endpoint per service per hub or spoke → plus a DNS zone group and policy-driven DNS | When it fails, the cause is usually DNS, not the endpoint. A UDR must be at least as broad as the VNet prefix to override the /32 route | [2](#azs-networking) |
| **Azure DNS and DNS Private Resolver** | Name resolution | Public zones, private zones and hybrid resolution without DNS VMs | Private DNS zones linked to the hub → Private Resolver with inbound and outbound endpoints and forwarding rulesets | Resolver endpoint subnets must be dedicated, between /28 and /24 | [2](#azs-networking) |
| **VPN Gateway** | Hybrid over the internet | Encrypted site-to-site and point-to-site tunnels | A zone-redundant gateway SKU → active-active, also as ExpressRoute backup | Throughput depends on the SKU; check the current SKU table | [2](#azs-networking) |
| **ExpressRoute** | Private hybrid circuit | A private connection to Microsoft through a provider | Standard circuit with a VPN backup → Metro for two edge sites in one metro, FastPath where latency matters | FastPath for private endpoints is limited GA and only on ExpressRoute Direct | [2](#azs-networking) |

### Storage (Chapter 3)

| Service | Category | What it's for | Start with | Watch out | Ch |
|---|---|---|---|---|---|
| **Blob Storage** | Object storage | Images, video, backups, exports and data lake files | General-purpose v2, Hot tier, LRS → ZRS or GZRS with lifecycle rules down to Cool, Cold and Archive | Minimum retention is 30 days for Cool, 90 for Cold and 180 for Archive. Archive is offline and needs rehydration | [3](#azs-storage) |
| **Data Lake Storage (hierarchical namespace)** | Analytics storage | Folders with POSIX-style ACLs for Spark, Fabric shortcuts and Databricks | A storage account with hierarchical namespace enabled → plus private endpoints and RBAC per container | Decide early; analytics tools, ACLs and some blob features depend on the namespace setting | [3](#azs-storage) |
| **Azure Files** | Managed file shares | SMB and NFS shares for lift-and-shift apps and shared content | Standard shares → Premium shares for low latency | Azure Files doesn't support RA-GRS or RA-GZRS | [3](#azs-storage) |
| **Queue Storage** | Simple queue | Cheap, durable work queues between two components | Same storage account as the app → its own account with a private endpoint | No sessions, no dead-letter queue, no topics. Use Service Bus when you need any of them | [3](#azs-storage) |
| **Table Storage** | Simple key-value | Cheap key-value rows by partition and row key | Standard account → Cosmos DB for Table when you need global distribution or guaranteed latency | Queries that don't use the keys scan everything | [3](#azs-storage) |
| **Managed disks** | VM block storage | OS and data disks for VMs and scale sets | Standard SSD for dev → Premium SSD for OS disks, Premium SSD v2 for data disks with IOPS and throughput set independently | Premium SSD v2 can't be an OS disk. Deleting a VM can leave its disks behind, and you still pay for them | [3](#azs-storage) |
| **Azure Elastic SAN** | Pooled block storage | One SAN-like pool of iSCSI volumes for many VMs, AKS or AVS | Smallest base capacity (GA February 2024, 1 TiB increments) → sized pools per workload family | Worth it only at fleet scale; a few disks are cheaper as managed disks | [3](#azs-storage) |

### Databases and caching (Chapter 4)

| Service | Category | What it's for | Start with | Watch out | Ch |
|---|---|---|---|---|---|
| **Azure SQL Database** | Managed relational, SQL Server engine | New and modernised OLTP apps on SQL Server | vCore General Purpose, serverless for dev → vCore General Purpose or Business Critical, or Hyperscale for large or fast-growing data | Learn marks vCore as recommended. Hyperscale can't move back to DTU. Turn off public network access | [4](#azs-databases) |
| **Azure SQL Managed Instance** | Managed SQL Server instance | Lift-and-shift of SQL Server estates that need instance-level features | General Purpose → Next-gen General Purpose (GA, storage on Elastic SAN) or Business Critical | Deploys into a delegated subnet; plan its address space and egress before you start | [4](#azs-databases) |
| **SQL Server on Azure VMs** | SQL Server you manage | Software that needs the whole server: SSRS, SSIS on the same box, OS-level agents | A current general-purpose size with Premium SSD v2 data disks → a memory-optimised size, availability group across zones, Azure Backup | You patch, back up and run HA yourself; the SQL IaaS Agent extension helps but doesn't replace a DBA | [4](#azs-databases) |
| **Azure Database for PostgreSQL flexible server** | Managed PostgreSQL | Open-source relational apps, extensions such as pgvector | Burstable for dev → General Purpose with zone-redundant HA, PostgreSQL 18, built-in PgBouncer on port 6432 | PostgreSQL 19 is in preview in some regions only. PgBouncer is in General Purpose and Memory Optimized tiers only | [4](#azs-databases) |
| **Azure Database for MySQL flexible server** | Managed MySQL | Apps built on MySQL, such as some commerce and CMS platforms | Burstable for dev → General Purpose with zone-redundant HA | Check the current supported versions and their end-of-support dates before you pick one | [4](#azs-databases) |
| **Azure Cosmos DB** | Distributed NoSQL | Low-latency reads and writes at any scale, multi-region writes, flexible documents | Serverless or free tier for dev → NoSQL API with autoscale throughput, zones and a tested partition key | A logical partition holds 20 GB. Hierarchical partition keys must be set when the container is created | [4](#azs-databases) |
| **Azure Managed Redis** | In-memory cache | Caching, sessions, rate limits, leaderboards and vector search | Balanced (4:1 memory to vCPU) → Balanced or Memory Optimized with zone redundancy | Flash Optimized has no search module, so no vector search | [4](#azs-databases) |
| **Azure Cache for Redis** | Legacy cache | Existing caches only | Don't start here → migrate to Azure Managed Redis | Enterprise tiers retire 31 March 2027; Basic, Standard and Premium retire 30 September 2028 | [4](#azs-databases) |

### Integration (Chapter 5)

| Service | Category | What it's for | Start with | Watch out | Ch |
|---|---|---|---|---|---|
| **Azure Service Bus** | Enterprise message broker | Commands and jobs: queues, topics, sessions, dead-lettering and transactions | Standard → Premium for isolation, predictable throughput and large messages | Standard allows 256 KB messages. Premium allows 1 MB by default and up to 100 MB per entity over AMQP. SBMP retired on 30 September 2026 | [5](#azs-integration) |
| **Azure Event Grid** | Event routing | Reacting to things that happened: resource events, custom events, MQTT | Basic tier (system and custom topics, push) → Standard tier namespaces for MQTT and pull delivery | Events are notifications, not jobs: no sessions, no ordering guarantees across subscribers | [5](#azs-integration) |
| **Azure Event Hubs** | Event streaming | High-volume telemetry and clickstream, with a Kafka-compatible endpoint | Standard → Premium for isolation; Dedicated for the largest workloads | Standard goes up to 40 throughput units. Partition count is a long-term decision | [5](#azs-integration) |
| **Azure API Management** | API gateway | Partner and public APIs, developer portal, rate limits, and an AI gateway | Developer for non-production → Basic v2 or Standard v2; Premium v2 (GA November 2025) for the largest and most isolated workloads. HorizonCloud runs Premium v2 with VNet injection, because every backend is private | v2 scale limits: Basic v2 and Standard v2 up to 10 units, Premium v2 up to 30. An old classic Premium instance that nobody remembers can cost a lot | [5](#azs-integration) |
| **Azure Logic Apps** | Low-code workflows | Integrations with SaaS connectors, approvals and business processes | Consumption (multitenant, one workflow per resource) → Standard (single-tenant, many workflows, VNet integration) | Agent workflows are preview on Consumption. Consumption charges per action, so busy workflows can cost more than you expect | [5](#azs-integration) |

### Identity, secrets and governance (Chapter 6)

| Service | Category | What it's for | Start with | Watch out | Ch |
|---|---|---|---|---|---|
| **Microsoft Entra ID** | Workforce identity | Staff sign-in, app registrations, Conditional Access and PIM | The tenant you already have → Conditional Access baseline, PIM for privileged roles | Conditional Access and PIM need premium licences; check the current plans | [6](#azs-security) |
| **Microsoft Entra External ID** | Customer identity | Sign-up and sign-in for customers and partners, in an external tenant | External tenant for dev → external tenant with custom domains and branded flows | Azure AD B2C ended sales to new customers on 1 May 2025. It's supported until at least May 2030 but gets no new features | [6](#azs-security) |
| **Managed identities** | Workload identity | Credentials for Azure resources that nobody can read or leak | System-assigned for one-to-one → user-assigned when roles must exist before the resource, or one identity serves several | A managed identity can act as a federated credential (GA May 2025), so cross-tenant access needs no secrets either | [6](#azs-security) |
| **Azure Key Vault** | Secrets, keys and certificates | The few secrets that can't be replaced by identity, plus keys and TLS certificates | Standard, Azure RBAC, soft delete → plus purge protection and a private endpoint | New vaults default to Azure RBAC from control-plane API 2026-02-01. Preview versions of that API retire from 28 February 2027 | [6](#azs-security) |
| **Key Vault Managed HSM** | Dedicated HSM | Single-tenant key custody at FIPS 140-3 Level 3 for regulated keys | Only when a regulator or contract requires it | Key Vault Premium is also FIPS 140-3 Level 3; Azure Cloud HSM is a separate product | [6](#azs-security) |
| **Microsoft Defender for Cloud** | Posture and threat protection | Secure score, misconfiguration findings and workload protection plans | Foundational CSPM (free) → Defender CSPM plus the workload plans you need | Plans are billed per resource or usage; turn them on per subscription on purpose | [6](#azs-security) |
| **Azure Policy** | Guardrails as code | Deny, audit, remediate or modify resources against your standards | Built-in initiatives in audit mode → deny and deployIfNotExists at management-group scope | Azure Blueprints switch off on 31 January 2027; use Template Specs and Deployment Stacks | [6](#azs-security) |
| **Microsoft Purview** | Data security and compliance | Sensitivity labels, DLP, audit, and DSPM for AI | Data security and compliance features → plus DSPM for AI for Foundry and Copilot use | Purview data governance (Unified Catalog and Data Map) is retiring: announced 12 November 2026, end of support 12 November 2027, no new governance accounts. Governance moves to the Fabric OneLake catalog | [6](#azs-security) |

### Observability and DevOps (Chapter 7)

| Service | Category | What it's for | Start with | Watch out | Ch |
|---|---|---|---|---|---|
| **Azure Monitor** | Platform monitoring | Metrics, alerts, action groups and diagnostic settings for every resource | Default platform metrics → diagnostic settings by policy, SLO-based alerts | Diagnostic settings aren't on by default; without them you have metrics but no resource logs | [7](#azs-observability-devops) |
| **Log Analytics workspaces** | Log store and KQL | Central logs, queries and log alerts | One workspace per environment → table plans by value: Analytics, Basic and Auxiliary / Lake | Basic has 30 days of interactive retention and billed queries. Moving a table to Auxiliary stops its alerts. One plan switch per table per week | [7](#azs-observability-devops) |
| **Application Insights** | Application performance monitoring | Requests, dependencies, traces and exceptions from your code | Workspace-based resource with the Microsoft OpenTelemetry Distro → plus sampling, availability tests and alerts | Classic resources retired in 2024. Java stays on the Azure Monitor OpenTelemetry Distro | [7](#azs-observability-devops) |
| **Azure Monitor managed service for Prometheus** | Metrics for Kubernetes | Prometheus metrics from AKS and Arc clusters without running Prometheus | AKS add-on → recording rules and alerts in an Azure Monitor workspace | Stored for 18 months and billed on ingestion and query; high-cardinality labels cost money | [7](#azs-observability-devops) |
| **Azure Managed Grafana** | Dashboards | Grafana over Azure Monitor, Prometheus and other sources | Standard tier → Standard X2 for heavier use, Grafana 12 | Essential is deprecated: no new Essential workspaces, fully deprecated by 31 March 2027 | [7](#azs-observability-devops) |
| **Azure Chaos Studio** | Fault injection | Planned experiments that break things on purpose: zone loss, CPU pressure, NSG blocks | A small experiment in a test environment → scheduled experiments in a game-day runbook | Workspaces and scenarios are generally available (November 2026); classic experiments get critical fixes only | [7](#azs-observability-devops) |
| **Azure App Configuration** | Configuration and feature flags | Central settings and feature flags, with snapshots | Developer for dev → Standard for production | Free and Developer have no SLA. Private Link works from Developer up. CMK, soft delete and geo-replication are Standard and Premium only | [7](#azs-observability-devops) |
| **Azure DevOps and GitHub Actions** | CI/CD | Build, test and deploy with approvals and environments | Hosted runners with workload identity federation → protected environments, deployment stacks and what-if checks | Stored service principal secrets in pipelines; federate instead | [7](#azs-observability-devops) |

### Data platforms (Chapter 8)

| Service | Category | What it's for | Start with | Watch out | Ch |
|---|---|---|---|---|---|
| **Azure Data Factory** | Data integration | Copying and orchestrating data movement, including from on-premises | Keep for existing pipelines → Microsoft recommends Fabric Data Factory for new work | No new Managed Airflow instances since 1 January 2026. Memory Optimized data flows retire 1 April 2027 | [8](#azs-data) |
| **Microsoft Fabric** | SaaS analytics | Lakehouse, warehouse, pipelines, real-time intelligence and Power BI on OneLake | Trial capacity (equal to F64) → an F SKU sized from measured CU use | Throttling depends on smoothing and bursting. Below F64, viewers need Pro or PPU licences. The Fabric IQ workload is still preview | [8](#azs-data) |
| **Azure Databricks** | Spark lakehouse | Large-scale data engineering, ML and SQL on Delta with Unity Catalog | Serverless workspace (GA January 2026) → Unity Catalog governance, job compute and private networking | Lakebase (managed Postgres) went GA in March 2026; Unity Catalog ABAC changed how view policies evaluate | [8](#azs-data) |

### AI services (Chapter 9)

| Service | Category | What it's for | Start with | Watch out | Ch |
|---|---|---|---|---|---|
| **Microsoft Foundry** | AI platform | Projects, model deployments, agents, evaluations, tracing and guardrails in one place | A Foundry resource and project per team → per environment, private networking, managed identity | Formerly Azure AI Foundry. Names move fast; check the current portal terms | [9](#azs-ai) |
| **Azure OpenAI in Foundry Models** | Hosted LLMs | GPT-family chat, reasoning and embedding models with Azure data boundaries | Standard deployment of a current GPT-5.6 or GPT-6.x model on the v1 API with the Responses API → plus provisioned throughput for steady load | The o-series retired on 19 November 2026. "On Your Data" retired on 14 October 2026, and the Assistants API is retired | [9](#azs-ai) |
| **Foundry Agent Service** | Hosted agents | Agents with tools, threads and tracing, run by Azure | A single agent with read-only tools → agents with approval for write tools and allow-listed MCP tools | It replaces the Assistants API. Treat tool output as untrusted input | [9](#azs-ai) |
| **Foundry IQ (Azure AI Search)** | Retrieval and search | Hybrid keyword and vector search, semantic ranking, agentic retrieval over your content | Free or Basic for dev → S1 or higher Dedicated tier, or Serverless (billed in compute units since 13 September 2026) | Agentic retrieval and native document-level ACLs are GA in REST API 2026-10-01. Purview labels and OneLake permissions are still preview | [9](#azs-ai) |
| **Azure AI Content Safety** | AI guardrails | Prompt Shields, harm-category filters, protected material and task adherence | Foundry guardrails on every deployment → plus the APIM `llm-content-safety` policy at the gateway | Groundedness detection is preview and retires on 30 April 2027 | [9](#azs-ai) |
| **Azure Content Understanding** | Multimodal extraction | Fields, classifications and Markdown from documents, images, audio and video using generative models | Prebuilt analyzers → custom analyzers with confidence and grounding | GA with API 2025-11-01. You bring your own Foundry model deployments, so model quota applies | [9](#azs-ai) |
| **Azure Document Intelligence** | Document extraction | Layout, tables and prebuilt forms such as invoices and receipts | `prebuilt-layout` on REST API v4.0 (2024-11-30) → custom models where forms are stable | Still supported; Microsoft doesn't require existing workloads to move to Content Understanding | [9](#azs-ai) |

That is 67 rows. Here is how they divide between the chapters:

```mermaid
pie showData
  title Services in the matrix, by chapter
  "Ch 1 Compute" : 8
  "Ch 2 Networking" : 13
  "Ch 3 Storage" : 7
  "Ch 4 Databases" : 8
  "Ch 5 Integration" : 5
  "Ch 6 Security" : 8
  "Ch 7 Observability" : 8
  "Ch 8 Data platforms" : 3
  "Ch 9 AI services" : 7
```

Here is the same catalogue as a map that is easy to remember:

```mermaid
mindmap
  root((HorizonCloud catalogue))
    Compute
      Virtual Machines and scale sets
      App Service
      Functions
      Container Apps
      AKS
      ACI and ACR
    Networking
      VNet NSG NAT Gateway
      Bastion
      Load Balancer and App Gateway
      Front Door and Traffic Manager
      Firewall
      Private Link and DNS
      VPN and ExpressRoute
    Storage
      Blob and Data Lake
      Files Queues Tables
      Managed disks
      Elastic SAN
    Databases
      Azure SQL, SQL MI and SQL on VMs
      PostgreSQL and MySQL
      Cosmos DB
      Azure Managed Redis
    Integration
      Service Bus
      Event Grid and Event Hubs
      API Management
      Logic Apps
    Security
      Entra ID and External ID
      Managed identities
      Key Vault and Managed HSM
      Defender Policy Purview
    Operations
      Azure Monitor and Log Analytics
      Application Insights
      Prometheus and Grafana
      Chaos Studio
      App Configuration and pipelines
    Data platforms
      Data Factory
      Fabric
      Databricks
    AI services
      Foundry and models
      Foundry IQ
      Content Safety
      Content Understanding and Document Intelligence
```

> **Interview tip:** An interviewer may ask "which service would you use for X?". In one short answer, name the service, the tier and the runner-up (second-best choice). For example: "Service Bus Premium; Event Grid if it's a notification nobody has to process exactly once." The runner-up shows that you made a choice and did not just remember a name.

## The retirement watchlist

Some services and tiers have end dates. Check this list before you choose one.

> [!IMPORTANT]
> A retirement date can change which service or tier you should pick today.

Ritu's fourth whiteboard line became its own page. It lists retirements and end dates that change which service or tier you should pick in December 2026. The dates are from Microsoft Learn and Azure Updates, checked in early December 2026.

| Date | What changes | What to do instead | Ch |
|---|---|---|---|
| 30 Sep 2025 | Basic Load Balancer and Basic public IPs retired | Standard Load Balancer and Standard public IPs | [2](#azs-networking) |
| 31 Mar 2026 | Default outbound access ended for new VNets; new subnets are private | NAT Gateway, Load Balancer outbound rules or a firewall | [2](#azs-networking) |
| 28 Apr 2026 | Application Gateway v1 retired | Application Gateway v2 | [2](#azs-networking) |
| 30 Sep 2026 | Service Bus SBMP protocol retired | AMQP, through current SDKs | [5](#azs-integration) |
| 14 Oct 2026 | Azure OpenAI "On Your Data" retired | Foundry IQ and the Responses API | [9](#azs-ai) |
| 19 Nov 2026 | All o-series reasoning models retired | `gpt-5.6-sol` or `gpt-5.6-terra` | [9](#azs-ai) |
| 30 Nov 2026 | AKS app routing's managed NGINX stopped getting patches | Gateway API through app routing on Istio, or Application Gateway for Containers | [1](#azs-compute) |
| 31 Jan 2027 | Azure Blueprints API switched off | Template Specs and Deployment Stacks | [6](#azs-security) |
| 28 Feb 2027 | The first Key Vault control-plane preview API versions retire (stable versions: date put off) | Current API versions, Azure CLI 2.90 or later | [6](#azs-security) |
| 31 Mar 2027 | Front Door (classic) and Azure Cache for Redis Enterprise retire; Managed Grafana Essential fully deprecated | Front Door Standard or Premium; Azure Managed Redis; Grafana Standard | [2](#azs-networking), [4](#azs-databases), [7](#azs-observability-devops) |
| 1 Apr 2027 | ADF Memory Optimized data flows retire | General Purpose data flows, or Fabric Data Factory | [8](#azs-data) |
| 30 Apr 2027 | Content Safety groundedness detection (preview) retires | Groundedness evaluators and your own evidence checks | [9](#azs-ai) |
| 30 Sep 2027 | Azure CDN Standard from Microsoft (classic) retires | Front Door Standard or Premium | [2](#azs-networking) |
| 12 Nov 2027 | Purview data governance end of support | Fabric OneLake catalog; Purview keeps security and compliance | [6](#azs-security) |
| 31 Mar 2028 | AKS kubenet retires | Azure CNI Overlay, ideally powered by Cilium | [1](#azs-compute) |
| 30 Sep 2028 | Azure Cache for Redis Basic, Standard and Premium retire; Linux Consumption functions retire after this date | Azure Managed Redis; Functions Flex Consumption | [4](#azs-databases), [1](#azs-compute) |

This is the same list as a timeline. If you still run something whose date has passed, it is already a production risk:

```mermaid
gantt
  title Retirements that change service choices
  dateFormat YYYY-MM-DD
  axisFormat %Y-%m
  section Networking
  Basic LB and public IP retired :milestone, n1, 2025-09-30, 0d
  Default outbound access ends :milestone, n2, 2026-03-31, 0d
  App Gateway v1 retired :milestone, n3, 2026-04-28, 0d
  Front Door classic retires :milestone, n4, 2027-03-31, 0d
  CDN classic retires :milestone, n5, 2027-09-30, 0d
  section Compute and containers
  AKS managed NGINX patches end :milestone, c1, 2026-11-30, 0d
  Kubenet retires :milestone, c2, 2028-03-31, 0d
  Linux Consumption functions retire :milestone, c3, 2028-09-30, 0d
  section Data and integration
  SBMP retired :milestone, d1, 2026-09-30, 0d
  Redis Enterprise retires :milestone, d2, 2027-03-31, 0d
  ADF Memory Optimized flows retire :milestone, d3, 2027-04-01, 0d
  Redis Basic Standard Premium retire :milestone, d4, 2028-09-30, 0d
  section Security and governance
  Blueprints off :milestone, s1, 2027-01-31, 0d
  Key Vault preview control-plane APIs start to retire :milestone, s2, 2027-02-28, 0d
  Purview governance support ends :milestone, s3, 2027-11-12, 0d
  section AI
  On Your Data retired :milestone, a1, 2026-10-14, 0d
  o-series retired :milestone, a2, 2026-11-19, 0d
  Groundedness detection retires :milestone, a3, 2027-04-30, 0d
```

> **Watch out!** "Retiring" does not always mean "switched off on that day". Some services keep running with no support and no SLA. Some stop new resources long before the end date. For example, you can't create a new Front Door (classic) since 1 April 2025, but it runs until 31 March 2027. Read the retirement FAQ for the exact stages. Treat the first stage as your deadline.

Not every service on the old list is retiring. People often think these two are:

- **Azure Data Factory** has no retirement date. Microsoft calls Fabric Data Factory its next generation and recommends it for new work.
- **Azure Synapse Analytics** has no retirement date either. But it stays on Spark 3.5 and gets no newer version. Synapse Data Explorer retired on 7 October 2025. Microsoft calls Fabric the main platform and provides migration assistants.

## The six-point service blueprint

Every service section in this track has the same six parts. Once you know them, you can jump to the one you need.

The second line on the whiteboard was "every production service has a standard". This is the shape of that standard.

```mermaid
flowchart LR
  b1["1 · What it is<br/>plain English and an analogy"]
  b2["2 · When to use it<br/>triggers, anti-patterns, the sibling"]
  b3["3 · Production checklist<br/>tier, network, identity, scale, cost"]
  b4["4 · Reference architecture<br/>one diagram with real product names"]
  b5["5 · Configure it<br/>az CLI and Bicep"]
  b6["6 · Field notes<br/>a failure and an interview check"]
  b1 --> b2 --> b3 --> b4 --> b5 --> b6
  b6 -.->|"the next incident updates the standard"| b3
```

| Step | Heading in each service section | The question it answers | What you get |
|---|---|---|---|
| **1** | What it is and the problem it solves | What is this, in one short sentence? | A plain-English definition and an everyday comparison |
| **2** | When to use it and when not | Is this the right service, or is a similar one better? | Signs that you need it, common wrong uses, and a comparison with the closest other choice |
| **3** | Production checklist | What must be true before it takes real traffic? | Tier for dev/test and production; private endpoint, VNet integration and public access off; managed identity, RBAC roles, TLS 1.2 or later, CMK where relevant; zones, autoscale, geo-DR, RPO and RTO; cost traps |
| **4** | Reference architecture | What does it look like next to its neighbours? | A Mermaid diagram using exact Azure product names |
| **5** | Configure it | How do I build it today? | Short `az` CLI and Bicep. Anything whose exact property name or API version may change is marked "shape only — check the current API version" |
| **6** | Field notes | How does it fail, and what will I be asked? | A short story of a real problem and one interview question with a one-line answer |

Each chapter ends with a decision table for its services, a short production checklist, key points and sources from Microsoft Learn.

Step 3 changes HorizonCloud the most. Most of Amit's services were not wrong. They only missed step 3. Every production checklist must have these five rows. Each row has an example from HorizonCloud's first year that shows why it matters:

| Checklist row | The question | HorizonCloud example |
|---|---|---|
| **Tier and SKU** | Does this tier have the SLA, zones and limits production needs? | The DTU orders database pinned at 100% in the spring sale; a Basic App Service plan for a production API |
| **Network isolation** | Is the public endpoint off, and is traffic private? | The storefront VM with open RDP; the Learn admin portal anyone could reach |
| **Identity and security** | Does anything use a key, a password or a connection string? | The storage account key in an app setting; images in a personal registry |
| **Scale, HA and backup** | What happens at ten times the load, or when a zone fails? | The report VM with no backup; the flash sale that stopped checkout from working |
| **Cost traps** | Which cost grows without anyone noticing? | The idle GPU VM; every video in the Hot tier; every diagnostic setting on one log plan |

### How a service earns a standard

"The webhook has run on Container Instances for weeks," says Amit. "So that's our standard now, right?"

"That's a habit," says Ritu. "A standard has a written scenario, a row in the chooser and an approved blueprint."

So every service goes through the same life cycle, and the catalogue shows where it is:

```mermaid
stateDiagram-v2
  [*] --> Proposed
  Proposed --> Assessed: scenario written and chooser row checked
  Assessed --> Rejected: the runner-up fits better
  Assessed --> Standardised: six-point blueprint approved
  Standardised --> Production: Bicep module and policy published
  Production --> Watch: retirement or tier change announced
  Watch --> Migrating: replacement standard approved
  Migrating --> Retired: last instance removed
  Rejected --> [*]
  Retired --> [*]
```

The **Watch** state puts Ritu's fourth line into practice. Microsoft announced that Azure Cache for Redis will retire. On the same day, every Redis instance at HorizonCloud moved to Watch. The catalogue linked to the Azure Managed Redis standard as the replacement.

> **Try this yourself:** Open Azure Advisor for one subscription you own. Look for its service retirement recommendations (the exact page name changes, so check the current portal). Count the resources that are on a retirement list. Most teams find at least one they did not know about.

## Naming, tagging and the resource hierarchy

Clear names and tags help you find what is running and who owns it.

HorizonCloud's naming standard is short. For example, `rg-horizon-shop-prod-uks` is a resource group of the Shop, in production, in UK South. You know that without calling anybody:

| Resource | Pattern | Example |
|---|---|---|
| Resource group | `rg-horizon-<product>-<env>-<region>` | `rg-horizon-shop-prod-uks` |
| Key Vault | `kv-horizon-<product>-<env>-<region>` | `kv-horizon-shop-prod-uks` |
| Storage account | `sthorizon<product><env><region>`, no hyphens | `sthorizonshopproduks` |
| Azure SQL logical server | `sql-horizon-<product>-<env>-<region>` | `sql-horizon-shop-prod-uks` |
| API Management | `apim-horizon-<env>-<region>` | `apim-horizon-prod-uks` |
| Container Apps | The service name only. Container App names are limited to 32 characters, and the environment and resource group carry prod and region | `basket-api` in `cae-horizon-prod-uks` |
| Regions | `uks` for UK South, `weu` for West Europe | `rg-horizon-learn-prod-weu` |
| Short form | `hzn` replaces `horizon` only where the full name breaks a length limit: Key Vault and Managed HSM (24 characters), storage accounts (24) | `kv-hzn-shared-prod-uks`, `kv-hzn-insights-prod-uks`, `mhsm-hzn-pay-prod-uks`, `sthznlearnlakeprodweu`; `kv-horizon-shop-prod-uks` fits at exactly 24 and keeps the full form |

> **Watch out!** Some resource types have stricter naming rules than the pattern. Storage account names allow only lowercase letters and numbers, so the `st-horizon` prefix loses its hyphen. Key Vault names have a short maximum length (24 characters at the time of writing), so a long product or environment name needs an agreed abbreviation. Check the current naming rules for each resource type before you publish a pattern.

Every resource also has four tags: `product`, `env`, `owner` and `costCentre`.

"Four tags for a small test?" asks Nisha.

"My first invoice had every number on it," says Ashok. "The only thing missing was a name."

A policy at the management group (a level above subscriptions) refuses resource groups without them. It also copies the tags onto resources. So Ashok gets a report and does not have to search for owners.

This is how the parts relate:

```mermaid
erDiagram
  MANAGEMENT_GROUP ||--o{ SUBSCRIPTION : contains
  SUBSCRIPTION ||--o{ RESOURCE_GROUP : contains
  RESOURCE_GROUP ||--o{ RESOURCE : contains
  RESOURCE ||--|{ TAG : carries
  RESOURCE }o--|| SERVICE_STANDARD : "conforms to"
  SERVICE_STANDARD ||--o{ POLICY_ASSIGNMENT : "enforced by"
  POLICY_ASSIGNMENT }o--|| MANAGEMENT_GROUP : "assigned at"
  RESOURCE_GROUP {
    string name
    string product
    string env
    string region
  }
  SERVICE_STANDARD {
    string service
    string state
    string startTier
    string retirementDate
  }
```

The landing zone (the prepared base setup in Azure) is taught in the Azure Infrastructure track. That includes its management groups, subscriptions and policy groups. See its [landing zone reference architecture](#az-hierarchy-alz/h-the-azure-landing-zone-reference-architecture) and its [naming and tagging standard](#az-cheatsheet/h-naming-and-tagging-standard). This track assumes the landing zone exists and builds services inside it.

## The cross-link map

This track has one main rule: **wide coverage here, deep detail there.** Sometimes a service needs a deep explanation that another track already gives. Then the chapter does three things:

1. It explains what the service is for, which tier to pick and how to configure it.
2. It repeats the deep idea in one or two sentences. It does not teach it again.
3. It ends the service section with a note that links to the exact detailed section, like this:

> 🔗 **Deep dive:** How do SNAT ports run out, and why does NAT Gateway fix it? Read [Azure Infrastructure Ch 3 · Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

Start at a track that you know already. Its arrow leads to the chapters that will be easier for you:

```mermaid
flowchart LR
  subgraph here["Azure Services Field Guide"]
    c12["Ch 1 and 2<br/>compute and networking"]
    c34["Ch 3 and 4<br/>storage and databases"]
    c56["Ch 5 and 6<br/>integration and security"]
    c7["Ch 7<br/>operations"]
    c8["Ch 8<br/>data platforms"]
    c9["Ch 9<br/>AI services"]
  end
  az["Azure Infrastructure<br/>landing zones, network, BCDR, cost"]
  k8s["Kubernetes and AKS<br/>AKS vs ACA, ingress"]
  svc["Services and Design Patterns<br/>compute choice, gateways"]
  db["Databases in Depth<br/>SQL, PostgreSQL, Cosmos DB"]
  msg["Messaging<br/>Service Bus, Kafka, Event Hubs"]
  sec["Security and Identity<br/>Entra, managed identity, Key Vault"]
  sre["Observability and SRE<br/>Monitor, KQL, chaos"]
  ai["AI Playbook, RAG, LLMOps<br/>Foundry, search, guardrails"]
  de["Data Engineering<br/>ADF, Fabric, Databricks"]
  az -.-> c12
  k8s -.-> c12
  svc -.-> c12
  db -.-> c34
  az -.-> c34
  msg -.-> c56
  sec -.-> c56
  sre -.-> c7
  de -.-> c8
  ai -.-> c9
```

The chapters link to these detailed pages most. If you have read a linked section, read the matching service section here quickly for the tier and the checklist.

### Compute and containers

| Topic | Deep dive | What this track adds |
|---|---|---|
| **Choosing where code runs** | [Services Ch 9 · The giant comparison table](#services-compute/h-the-giant-comparison-table); [Services Ch 9 · The decision tree](#services-compute/h-the-decision-tree) | Current plans and tiers: Premium v4, Flex Consumption, ACA workload profiles and serverless GPUs ([Ch 1](#azs-compute)) |
| **AKS vs Container Apps** | [Kubernetes · The twelve dimensions](#k8s-aks-vs-aca/h-the-twelve-dimensions); [Kubernetes · The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook) | AKS tiers, Automatic, and the production checklist for both ([Ch 1](#azs-compute)) |
| **Ingress after ingress-nginx** | [Kubernetes · On AKS: app routing with Gateway API on Istio](#k8s-ingress-gateway/h-on-aks-app-routing-with-gateway-api-on-istio); [Kubernetes · On AKS: Application Gateway for Containers](#k8s-ingress-gateway/h-on-aks-application-gateway-for-containers) | Which edge sits in front of which compute ([Ch 1](#azs-compute), [Ch 2](#azs-networking)) |
| **Autoscaling** | [Kubernetes · KEDA: 0 to 500 order workers on queue depth](#k8s-autoscaling/h-keda-0-to-500-order-workers-on-queue-depth) | Scale rules for Container Apps, Functions and scale sets side by side ([Ch 1](#azs-compute)) |

### Networking and the edge

| Topic | Deep dive | What this track adds |
|---|---|---|
| **Hub-and-spoke and egress** | [Azure Infrastructure Ch 3 · Hub-and-spoke: the shape](#az-hub-spoke/h-hub-and-spoke-the-shape); [Ch 3 · Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) | NAT Gateway StandardV2, Bastion SKUs and the per-service network checklist ([Ch 2](#azs-networking)) |
| **Private endpoints and DNS** | [Azure Infrastructure Ch 4 · The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain); [Ch 4 · Azure DNS Private Resolver](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets) | Which services support private endpoints and what each one's DNS zone is ([Ch 2](#azs-networking)) |
| **Load balancing** | [Azure Infrastructure Ch 5 · Putting the four together](#az-load-balancing/h-putting-the-four-together); [Ch 5 · Chaining Front Door and Application Gateway](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste) | The load-balancing flowchart in [the chooser](#azs-chooser), and the WAF checklist ([Ch 2](#azs-networking)) |
| **Hybrid connectivity** | [Azure Infrastructure Ch 3 · Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) | Gateway SKUs, Metro, FastPath and the backup pattern ([Ch 2](#azs-networking)) |

### Storage and databases

| Topic | Deep dive | What this track adds |
|---|---|---|
| **Redundancy and failover** | [Azure Infrastructure Ch 7 · Storage redundancy and what failover actually does](#az-bcdr/h-storage-redundancy-and-what-failover-actually-does) | Tier minimums, lifecycle rules and disk types ([Ch 3](#azs-storage)) |
| **Azure SQL options** | [Databases cheat sheet · Choosing an Azure SQL deployment option](#db-cheatsheet/h-choosing-an-azure-sql-deployment-option); [Databases Ch 12 · Choosing the target: Hyperscale or Managed Instance?](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance) | vCore tiers, serverless, Hyperscale replicas and the production checklist ([Ch 4](#azs-databases)) |
| **PostgreSQL at scale** | [Databases · PgBouncer: pool modes and how transaction pooling works](#db-postgres-scale/h-pgbouncer-pool-modes-and-how-transaction-pooling-works); [Databases · Elastic clusters](#db-postgres-scale/h-elastic-clusters-when-one-server-isn-t-enough) | Flexible server tiers, versions and HA settings ([Ch 4](#azs-databases)) |
| **Cosmos DB partitioning** | [Databases · Partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests); [Databases cheat sheet · Cosmos DB partition key checklist](#db-cheatsheet/h-cosmos-db-partition-key-checklist-and-ru-rules-of-thumb) | Throughput modes, consistency choice and the production checklist ([Ch 4](#azs-databases)) |
| **Ledgers and WORM storage** | [Finance · WORM audit logs: the tape nobody can rewind](#fin-compliance/h-worm-audit-logs-the-tape-nobody-can-rewind) | Immutable blob policies and where they fit ([Ch 3](#azs-storage)) |

### Integration and security

| Topic | Deep dive | What this track adds |
|---|---|---|
| **Choosing a broker** | [Messaging · The five questions, in order](#messaging-choosing/h-the-five-questions-in-order); [Messaging · Kafka vs Event Hubs vs Service Bus](#messaging-kafka/h-kafka-vs-event-hubs-vs-service-bus-when-to-choose-which) | Tiers, message size limits and the messaging flowchart ([Ch 5](#azs-integration)) |
| **Service Bus in production** | [Messaging · Pick the tier and size the namespace](#messaging-service-bus/h-1-pick-the-tier-and-size-the-namespace); [Messaging · Production guardrails](#messaging-service-bus/h-production-guardrails) | The Service Bus checklist alongside Event Grid and Event Hubs ([Ch 5](#azs-integration)) |
| **Gateways** | [Services Ch 7 · Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk); [Design Patterns · Pattern: Gateway Offloading](#dp-gateway-bff/h-pattern-gateway-offloading) | APIM v2 tiers, scale units and AI gateway policies ([Ch 5](#azs-integration)) |
| **Managed identity and Key Vault** | [Security Ch 4 · What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is); [Security Ch 4 · Key Vault: for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist) | RBAC roles per service and the vault checklist ([Ch 6](#azs-security)) |
| **Entra and External ID** | [Security Ch 3 · Workforce vs customers: Entra ID and Entra External ID](#sec-entra-authz/h-workforce-vs-customers-entra-id-and-entra-external-id) | Tenant set-up and the B2C successor in service terms ([Ch 6](#azs-security)) |
| **Zero Trust network** | [Security Ch 5 · Private Endpoints and VNet integration](#sec-zero-trust/h-private-endpoints-and-vnet-integration) | Which services can be fully private and which can't ([Ch 2](#azs-networking), [Ch 6](#azs-security)) |
| **Policy** | [Azure Infrastructure Ch 2 · All eleven effects](#az-governance-policy/h-all-eleven-effects); [Ch 2 · Deployment stacks](#az-governance-policy/h-deployment-stacks-lifecycle-plus-deny-settings) | The policies that enforce each service's checklist ([Ch 6](#azs-security)) |

### Operations

| Topic | Deep dive | What this track adds |
|---|---|---|
| **Azure Monitor, KQL and chaos** | The Observability and SRE track's [Azure Monitor architecture and cost](#sre-azure-monitor), [KQL for production forensics](#sre-kql) and [Postmortems and chaos engineering](#sre-postmortems-chaos) | Service-by-service diagnostic settings, table plans and Grafana tiers ([Ch 7](#azs-observability-devops)) |
| **Secretless pipelines** | [Azure Infrastructure Ch 6 · Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation) | The pipeline standard for every service's Bicep ([Ch 7](#azs-observability-devops)) |

### Data platforms

| Topic | Deep dive | What this track adds |
|---|---|---|
| **Moving data with pipelines** | [Data Engineering · ADF's status in 2026 and the Fabric path](#de-adf-orchestration/h-adf-s-status-in-2026-and-the-fabric-path) | When to keep Azure Data Factory, when to start in Fabric, and the production checklist for a factory ([Ch 8](#azs-data)) |
| **Fabric and Databricks** | [Data Engineering cheat sheet · Platform chooser](#de-cheatsheet/h-platform-chooser-databricks-vs-snowflake-vs-fabric) | Fabric and Databricks as services: capacity, workspaces, networking and identity ([Ch 8](#azs-data)) |
| **Purview's retirement** | [Data Engineering · Purview data governance is retiring](#de-quality-governance/h-purview-data-governance-is-retiring-what-it-means-and-where-to-move) | What stays in Purview for security and compliance ([Ch 6](#azs-security)) |

### AI services

| Topic | Deep dive | What this track adds |
|---|---|---|
| **Foundry, models and the v1 API** | [AI Playbook · Step 2: the Foundry resource and project](#azure-workbench/h-step-2-the-foundry-resource-and-project); [AI Playbook · How to choose a deployment](#azure-models/h-how-to-choose-a-deployment) | Foundry's production checklist: network, identity, quota, regions ([Ch 9](#azs-ai)) |
| **Search and retrieval** | [AI Playbook · Step 11: Foundry IQ and agentic retrieval](#azure-rag-search/h-step-11-foundry-iq-and-agentic-retrieval); [RAG · Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live) | Foundry IQ tiers, serverless billing and the security-trimming settings ([Ch 9](#azs-ai)) |
| **Guardrails and the AI gateway** | [LLMOps · Foundry guardrails: the same features, a different name](#llmops-guardrails/h-foundry-guardrails-the-same-features-a-different-name); [LLMOps · APIM as the cost referee](#llmops-finops/h-apim-as-the-cost-referee) | Content Safety features by status, and APIM AI gateway policies by tier ([Ch 5](#azs-integration), [Ch 9](#azs-ai)) |

## Master table of contents

Fourteen pages. Read the right column first, and open the page that has your problem in it.

| # | Page | One line |
|---|---|---|
| — | [The HorizonCloud story and Azure service map](#azs-story) | The story, the people, the main table, the retirement list and every link out of this track (you are here) |
| — | [Which Azure service should I pick?](#azs-chooser) | 66 scenarios with the best service and runner-up, decision flowcharts and 36 rules of thumb |
| 1 | [Choosing and configuring Azure compute](#azs-compute) | VMs and scale sets, App Service, Functions, Container Apps, AKS, ACI and ACR |
| 2 | [Core networking, load balancing and hybrid connectivity](#azs-networking) | VNets, NSGs, NAT Gateway, Bastion, the four load balancers, Firewall, Private Link, DNS, VPN and ExpressRoute |
| 3 | [Storage accounts and managed disks](#azs-storage) | Blob tiers, Files, Queue and Table storage, managed disks and Elastic SAN |
| 4 | [Relational, NoSQL and caching databases](#azs-databases) | Azure SQL, Managed Instance, SQL Server on VMs, PostgreSQL, MySQL, Cosmos DB and Azure Managed Redis |
| 5 | [Messaging, events, APIs and workflows](#azs-integration) | Service Bus, Event Grid, Event Hubs, API Management and Logic Apps |
| 6 | [Identity, secrets, security posture and governance](#azs-security) | Entra ID and External ID, managed identities, Key Vault, Defender for Cloud, Policy and Purview |
| 7 | [Observability, DevOps and developer platform services](#azs-observability-devops) | Azure Monitor, Application Insights, Prometheus, Grafana, Chaos Studio, App Configuration and pipelines |
| 8 | [Data platforms and analytics](#azs-data) | Azure Data Factory, Microsoft Fabric and Azure Databricks |
| 9 | [AI services](#azs-ai) | Foundry, Azure OpenAI, Foundry IQ, Content Safety, Document Intelligence and Content Understanding |
| I | [Interview bank · Tier 1](#azs-interview-tier1) | Core services and configuration, Q1 to Q16 |
| II | [Interview bank · Tier 2](#azs-interview-tier2) | Comparisons and trade-offs in networking, storage and messaging, Q17 to Q38 |
| III | [Interview bank · Tier 3](#azs-interview-tier3) | Multi-service production scenarios, Q39 to Q56 |

## Choose your reading path

You don't need to read it all at once. Pick the path that matches what you need this month.

```mermaid
flowchart TB
  q{"What do you need first?"}
  p1["Pick a service today<br/>chooser, then the matching chapter"]
  p2["Build a platform standard<br/>this page, 2, 6, 7, then 1 to 5"]
  p3["Ship an app<br/>chooser, 1, 4, 5, then 6"]
  p4["Data work<br/>8, 4, 5, then 6"]
  p6["AI work<br/>9, 6, 4, then 5"]
  p5["Interview soon<br/>chooser, matrix, then the three banks"]
  q -->|"I have a decision to make"| p1
  q -->|"I run the platform"| p2
  q -->|"I build product features"| p3
  q -->|"I build data pipelines and reports"| p4
  q -->|"I build AI features"| p6
  q -->|"I have an interview"| p5
```

"I only need Chapters 8 and 9," says Nisha.

"And who may read the documents that your assistant finds?" asks Shweta.

Nisha adds Chapter 6 to her list. Most paths have such a chapter that you didn't plan to read:

| You are | Read in this order | Why |
|---|---|---|
| **Making one decision** | [Chooser](#azs-chooser) → the chapter for that service → its deep-dive link | The chooser gives you the answer and the runner-up; the chapter gives you the production settings |
| **A platform engineer** | This page → [2](#azs-networking) → [6](#azs-security) → [7](#azs-observability-devops) → [1](#azs-compute) to [5](#azs-integration) | Network, identity and observability standards apply to every other service, so set them first |
| **An application developer** | [Chooser](#azs-chooser) → [1](#azs-compute) → [4](#azs-databases) → [5](#azs-integration) → [6](#azs-security) | Compute, data and messaging are the services you use every day; identity is how they talk safely |
| **A data engineer** | [8](#azs-data) → [4](#azs-databases) → [5](#azs-integration) → [6](#azs-security) | The data platform reads from the databases and the event streams, and identity decides who may see each table |
| **An AI engineer** | [9](#azs-ai) → [6](#azs-security) → [4](#azs-databases) → [5](#azs-integration) | The assistant may show only what its reader is allowed to see. Then it needs a store for its chats, and a gateway that counts its tokens |
| **Preparing for an interview** | [Chooser](#azs-chooser) → the matrix above → [Tier 1](#azs-interview-tier1) → [Tier 2](#azs-interview-tier2) → [Tier 3](#azs-interview-tier3) | Interviewers often ask about pairs that people mix up: Service Bus vs Event Grid, Front Door vs Application Gateway, ACA vs AKS, SQL vs Cosmos DB |

**A ten-day interview plan** (about an hour a day):

| Day | Read | Practise out loud |
|---|---|---|
| 1 | This page's matrix and the watchlist | Name the service, tier and runner-up for ten random rows in under ten minutes |
| 2 | The chooser's master table | Cover the "Best service" column and answer each scenario from memory |
| 3 | Chapter 1 | Explain your choice between App Service, Container Apps and AKS for a web API with sale-day peaks, as HorizonCloud did in month 2 |
| 4 | Chapter 2 | Explain SNAT exhaustion and the NAT Gateway fix in two minutes |
| 5 | Tier 1 bank | Every answer in under two minutes |
| 6 | Chapters 3 and 4 | Pick a blob tier for video; pick SQL, PostgreSQL or Cosmos DB for carts and explain why |
| 7 | Chapters 5 and 6 | Service Bus vs Event Grid vs Event Hubs; managed identity end to end |
| 8 | Tier 2 bank | Three minutes per answer, trade-offs first |
| 9 | Chapters 7, 8 and 9 | Log Analytics table plans; Fabric vs Databricks; Content Understanding vs Document Intelligence |
| 10 | Tier 3 bank | One full scenario: HorizonCloud's Black Friday architecture, as if presenting to Sunita |

## Vocabulary

Don't learn this list by heart. Come back when a word stops you.

| Term | Plain meaning | Taught in |
|---|---|---|
| **Tier or SKU** | The edition of a service you buy; it decides limits, SLA and features | Every chapter |
| **Plan** | The compute behind App Service, Functions or Container Apps that your apps share | [Ch 1](#azs-compute) |
| **Availability zone** | A physically separate datacentre group within one region | [Ch 1](#azs-compute), [Ch 4](#azs-databases) |
| **Workload profile** | A Container Apps compute type: Consumption, or a Dedicated size you pick | [Ch 1](#azs-compute) |
| **Private endpoint** | A private IP in your VNet for one PaaS resource | [Ch 2](#azs-networking) |
| **Default outbound access** | The automatic internet access that old subnets had; new subnets don't since 31 March 2026 | [Ch 2](#azs-networking) |
| **SNAT port** | One of the limited source ports used when private addresses talk to the internet | [Ch 2](#azs-networking) |
| **NAT Gateway** | A managed service that gives a subnet outbound internet with many SNAT ports and a fixed IP | [Ch 2](#azs-networking) |
| **WAF** | Web Application Firewall: managed rules that block common HTTP attacks at the edge | [Ch 2](#azs-networking) |
| **Access tier** | Hot, Cool, Cold or Archive: cheaper to store, more expensive to read, and data must stay for a minimum time | [Ch 3](#azs-storage) |
| **LRS, ZRS, GRS, GZRS** | How many copies of your data, and in how many zones and regions | [Ch 3](#azs-storage) |
| **vCore vs DTU** | Two ways to buy Azure SQL: separate CPU and storage, or a blended unit | [Ch 4](#azs-databases) |
| **Hyperscale** | An Azure SQL tier that separates compute, log and page servers for large, fast-growing databases | [Ch 4](#azs-databases) |
| **Request unit (RU)** | The unit Cosmos DB uses to measure the cost of one operation | [Ch 4](#azs-databases) |
| **Partition key** | The property Cosmos DB uses to spread data; this choice affects almost everything else | [Ch 4](#azs-databases) |
| **Consistency level** | How fresh a Cosmos DB read is guaranteed to be; Session is the default | [Ch 4](#azs-databases) |
| **Queue vs topic vs event stream** | One consumer per message; many subscribers per message; a log you can read again | [Ch 5](#azs-integration) |
| **Dead-letter queue** | Where messages go after they can't be processed, for a human or a tool to inspect | [Ch 5](#azs-integration) |
| **Managed identity** | An Entra identity for an Azure resource, with credentials Azure manages | [Ch 6](#azs-security) |
| **Federated identity credential** | A trust record that lets a token from another system replace a secret | [Ch 6](#azs-security) |
| **Azure RBAC** | Role assignments at a scope; the default access model for new Key Vaults | [Ch 6](#azs-security) |
| **CSPM** | Cloud security posture management: finding misconfigurations before attackers do | [Ch 6](#azs-security) |
| **Table plan** | Analytics, Basic or Auxiliary / Lake: how a Log Analytics table is stored, queried and billed | [Ch 7](#azs-observability-devops) |
| **OpenTelemetry distro** | A packaged OpenTelemetry SDK that exports to Azure Monitor | [Ch 7](#azs-observability-devops) |
| **Capacity unit (CU)** | Fabric's unit of compute; an F64 has 64 | [Ch 8](#azs-data) |
| **Foundry project** | The workspace where a team deploys models, builds agents and runs evaluations | [Ch 9](#azs-ai) |
| **Provisioned throughput (PTU)** | Reserved model capacity, for steady and latency-sensitive load | [Ch 9](#azs-ai) |
| **Agentic retrieval** | Foundry IQ planning several searches from one question and merging the results | [Ch 9](#azs-ai) |
| **Prompt Shields** | Content Safety's detector for prompt injection in user input and documents | [Ch 9](#azs-ai) |
| **Retirement** | Microsoft's announced end of a service, tier, API or model, often in stages | This page |

## A promise before you begin

This track will not say that one service is right for everything. HorizonCloud runs App Service *and* Container Apps, SQL *and* Cosmos DB, Service Bus *and* Event Hubs. Each one is the best for a different job.

You do not need to know every service. You need to know which question decides between two of them. For example, "must somebody do this, or is it only news?" decides between Service Bus and Event Grid.

HorizonCloud also does not get everything right after week 1:

- Amit tries to put a VM's OS disk on Premium SSD v2, and the portal refuses.
- Fulfilment (packing and sending orders) goes through an Event Grid topic. After a long weekend, orders are lost.
- A careful clean-up turns on every diagnostic setting at once. The log bill grows many times over.

Each mistake becomes a row in a production checklist. That is why the checklist exists.

You do not need to memorise sixty services. The goal is to look at any design and ask these questions for each box:

- What job does it do?
- Which tier is it on?
- Is it private?
- Does it use a key?
- What happens at ten times the load?
- Is it on a retirement list?

Back to week 1. There is an idle GPU, a storefront on a VM and seven prototypes in seven places. Let's start where Vikram asked: a compute standard by the end of the month.

**Next:** [Chapter 1 · Choosing and configuring Azure compute](#azs-compute), or jump to [the chooser](#azs-chooser) if you have a decision to make today.

## Check your knowledge

**1. Why couldn't the new subnet reach the internet while the old one could?**

<details><summary>Show answer</summary>

Since 31 March 2026, new subnets are private by default. You have to set up a way out yourself, such as a NAT Gateway.

</details>

**2. Why did the VNet peering fail in week 1?**

<details><summary>Show answer</summary>

Both networks used the same address space, `10.0.0.0/16`. Changing an address plan later means rebuilding what uses it.

</details>

**3. Name the five rows that every production checklist must have.**

<details><summary>Show answer</summary>

Tier and SKU, network isolation, identity and security, scale with high availability and backup, and cost traps.

</details>

## Summary

- HorizonCloud's problem was a missing standard, not one person's mistake.
- Default settings often aren't safe enough for production.
- Every production service needs checks for tier, network, identity, scale and cost.
- Retirement dates affect which service you should choose.
- This track gives wide coverage and links out for deep detail.

## Next steps

- [Which Azure service should I pick?](#azs-chooser)
- [Chapter 1: Choosing and configuring Azure compute](#azs-compute)

## Sources

- Microsoft Learn: Azure Functions hosting options and the Linux Consumption retirement (learn.microsoft.com/azure/azure-functions/functions-scale).
- Microsoft Learn: Azure Container Apps serverless GPUs (learn.microsoft.com/azure/container-apps/gpu-serverless-overview).
- Microsoft Learn: App Service Premium v4 configuration (learn.microsoft.com/azure/app-service/app-service-configure-premium-v4-tier).
- Microsoft Learn: VM size migration from v6 to v7 (learn.microsoft.com/azure/virtual-machines/migration/sizes/sizes-v6-v7-migration-overview).
- Microsoft Learn: AKS supported Kubernetes versions, pricing tiers and app routing with Gateway API (learn.microsoft.com/azure/aks).
- Microsoft Learn: default outbound access, NAT Gateway SKUs and Azure Bastion SKU comparison (learn.microsoft.com/azure/virtual-network, learn.microsoft.com/azure/nat-gateway, learn.microsoft.com/azure/bastion).
- Microsoft Learn: Application Gateway v1 retirement, Front Door (classic) and CDN (classic) retirement FAQs (learn.microsoft.com/azure/application-gateway, learn.microsoft.com/azure/frontdoor).
- Microsoft Learn: Blob access tiers, storage redundancy, managed disk types and Elastic SAN (learn.microsoft.com/azure/storage).
- Microsoft Learn: Azure SQL purchasing models and Hyperscale; PostgreSQL flexible server supported versions and PgBouncer; Cosmos DB partitioning (learn.microsoft.com/azure/azure-sql, learn.microsoft.com/azure/postgresql, learn.microsoft.com/azure/cosmos-db).
- Microsoft Learn: Azure Managed Redis overview and the Azure Cache for Redis retirement FAQ (learn.microsoft.com/azure/redis, learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq).
- Microsoft Learn: Service Bus quotas, Event Grid tiers, Event Hubs tiers, API Management v2 tiers and Logic Apps hosting (learn.microsoft.com/azure).
- Microsoft Learn: Fabric Data Factory upgrade paths from Azure Data Factory (learn.microsoft.com/fabric/data-factory/upgrade-paths).
- Microsoft Learn: Key Vault access control default, Managed HSM, Entra External ID and the Azure AD B2C FAQ (learn.microsoft.com/azure/key-vault, learn.microsoft.com/entra).
- Microsoft Learn: Azure Policy effects and Blueprints retirement FAQ (learn.microsoft.com/azure/governance).
- Microsoft Partner Center announcements, November 2026: Purview data governance retirement (learn.microsoft.com/partner-center/announcements/2026-november).
- Microsoft Learn: Azure Monitor OpenTelemetry, Log Analytics table plans, managed Prometheus, Managed Grafana and App Configuration (learn.microsoft.com/azure/azure-monitor, learn.microsoft.com/azure/managed-grafana, learn.microsoft.com/azure/azure-app-configuration).
- Microsoft Message Center: Chaos Studio workspaces and scenarios preview (AZ567184).
- Microsoft Learn: Foundry models sold directly by Azure, the model retirement schedule and the v1 API lifecycle (learn.microsoft.com/azure/foundry).
- Microsoft Learn: Foundry IQ (Azure AI Search) tiers, agentic retrieval and document-level access (learn.microsoft.com/azure/search).
- Microsoft Learn: Azure AI Content Safety overview, Content Understanding and Document Intelligence (learn.microsoft.com/azure/ai-services).
- Microsoft Learn: Microsoft Fabric licences and capacity; Azure Databricks 2026 release notes (learn.microsoft.com/fabric, learn.microsoft.com/azure/databricks).
- Microsoft Learn: Microsoft Defender for Cloud pricing and plans (azure.microsoft.com/pricing/details/defender-for-cloud).
