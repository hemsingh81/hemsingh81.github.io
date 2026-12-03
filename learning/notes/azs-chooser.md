---
title: Which Azure service should I pick? The master lookup
track: Azure Services Field Guide
date: 2026-12-02
summary: A one-page decision reference for Azure services, with 66 scenarios mapped to the best service, the runner-up and why, grouped decision flowcharts for compute, data, messaging, networking, identity, observability, AI and analytics, and 36 rules of thumb.
---

## In short

This page answers one question fast: **for this job, which Azure service, and why not its sibling?** It's the page Rasika Patwardhan, HorizonCloud's cloud platform lead, wanted on the wall in week 1, when seven prototypes had landed in seven different homes and nobody had chosen any of them on purpose.

It has three parts:

1. **The master scenario table.** Sixty-six real scenarios from HorizonCloud's three products, each with the best service, the runner-up and the reason.
2. **Decision flowcharts.** Grouped by area: compute, containers, data stores, caching and vectors, storage, messaging, the edge, egress and hybrid, identity, observability, AI and analytics.
3. **Rules of thumb.** Thirty-six one-line rules you can apply in a design review without opening a chapter.

This page gives you the *which*. The chapters give you the *how*: the tier, the private networking, the identity, the scaling and the cost traps for each service. Every row links to the chapter that configures it. Statuses and dates were checked in early December 2026; where something may have moved, the text says "check the current docs".

## How to use this page

```mermaid
flowchart LR
  need["A requirement<br/>in plain words"]
  t{"Is it in the<br/>scenario table?"}
  row["Read the row<br/>best, runner-up, why"]
  fc["Walk the flowchart<br/>for that area"]
  rules["Check the rules<br/>of thumb"]
  ch["Open the chapter<br/>production checklist"]
  adr["Write the decision<br/>record with the runner-up"]
  need --> t
  t -->|"yes"| row
  t -->|"no"| fc
  fc --> rules
  row --> rules
  rules --> ch
  ch --> adr
```

Two habits make this page work:

- **Always write down the runner-up.** If you can't name the second-best service and why it lost, you haven't chosen; you've recalled. The runner-up is also your plan B when a tier, region or quota blocks the first choice.
- **Choose the tier in the same breath as the service.** "Service Bus" isn't a decision. "Service Bus Premium, because we need messages over 256 KB and private endpoints" is.

## The five questions that decide most choices

Before any table, ask these five questions. Most arguments in design reviews are really disagreements about one of them.

| # | Question | Why it decides | Example |
|---|---|---|---|
| 1 | **What shape is the work?** Request and response, a job, an event, a stream or a batch? | Shape picks the family before features do | A sale-day checkout is request and response; the order email is a job; a page view is a stream |
| 2 | **How much control do you need, and how much operating can you afford?** | More control means more patching, upgrading and on-call | AKS gives you the Kubernetes API; Container Apps gives you your evenings back |
| 3 | **What does the data need?** Relations and transactions, documents at scale, a cache, a file? | The data model is the hardest thing to change later | Orders need transactions; learner progress needs cheap writes at scale |
| 4 | **What are the non-negotiables?** Private only, zone-redundant, EU data residency, a compliance rule? | They remove options and tiers before you compare the rest | "Private endpoints only" removes some tiers of APIM, ACR and Service Bus |
| 5 | **What happens at ten times the load, and is it retiring?** | Limits and retirements decide your second year | A DTU tier, a retiring Redis tier and Linux Consumption all looked fine in month 1 |

Question 2 is the one teams argue about most. Here's how HorizonCloud's compute options sit on it:

```mermaid
quadrantChart
  title Compute options, control vs operating effort, illustrative
  x-axis Less control --> More control
  y-axis Less operating effort --> More operating effort
  quadrant-1 Full control, full responsibility
  quadrant-2 Effort without control, avoid
  quadrant-3 Let the platform run it
  quadrant-4 Control with help
  Functions Flex Consumption: [0.12, 0.1]
  Container Apps: [0.32, 0.22]
  App Service: [0.25, 0.18]
  Container Instances: [0.2, 0.3]
  AKS Automatic: [0.6, 0.45]
  AKS Standard: [0.75, 0.7]
  VM Scale Sets: [0.82, 0.78]
  Virtual Machines: [0.92, 0.88]
```

> **Aha!** Nothing should sit in the top-left quadrant: lots of effort and little control. When a team ends up there, it's usually because they picked a control-heavy service and then used none of the control. An AKS cluster running three stateless APIs with default settings is the classic example.

## The master scenario table

Sixty-six scenarios, grouped by area. **Best** is HorizonCloud's standard answer; **runner-up** is what you'd pick if the best is blocked or a stated condition changes.

| # | Scenario | Best service | Runner-up | Why | Ch |
|---|---|---|---|---|---|
| **Compute** | | | | | |
| 1 | Containerised web API with sale-day spikes and quiet nights | Azure Container Apps, Consumption plus Dedicated workload profiles | App Service Premium v4 | Scales on HTTP concurrency and queue depth, revisions give canary releases, idle side services scale to zero | [1](#azs-compute) |
| 2 | Classic .NET or Node web app, no containers, team new to Azure | App Service Premium v4 | Container Apps | Code deploys without images, deployment slots, built-in authentication, zone redundancy and autoscale | [1](#azs-compute) |
| 3 | A few seconds of work per queue message, bursty | Azure Functions, Flex Consumption | Container Apps with a queue scale rule | Event triggers and per-execution scale with VNet integration; Flex is the current Linux plan | [1](#azs-compute) |
| 4 | A 40-minute nightly batch in a container | Container Apps job | Container Instances | Scheduled or event-triggered jobs in the same environment as the APIs, with retries and logs | [1](#azs-compute) |
| 5 | Thirty services, a platform team, custom operators and a service mesh | AKS Automatic on the Standard tier | Container Apps | Only AKS gives the full Kubernetes API; Automatic picks safe defaults for nodes, networking and upgrades | [1](#azs-compute) |
| 6 | Small-model GPU inference, idle overnight | Container Apps serverless GPUs on a Consumption GPU profile | AKS GPU node pool with Node Auto Provisioning | Scale to zero and per-second billing; AKS when you need many GPU types or long-running training | [1](#azs-compute) |
| 7 | Windows app with a licensed agent and registry tweaks | Azure Virtual Machines, a current v6 or v7 size across zones | VM Scale Sets | Needs the OS; nothing PaaS will host it unchanged | [1](#azs-compute) |
| 8 | A legacy app on identical VMs that must scale with load | Virtual Machine Scale Sets | App Service, if it can be repackaged | Autoscale and zone spreading for VM images you can't containerise yet | [1](#azs-compute) |
| 9 | Run a database migration script once from a pipeline | Azure Container Instances | Container Apps job | Start a container, run, exit, pay for seconds; no environment to manage | [1](#azs-compute) |
| 10 | One image registry for every team | Azure Container Registry, on the tier with private endpoints and geo-replication | GitHub Container Registry, if pulls never need private networking | Managed identity pulls with `AcrPull`, scanning, replication near each region | [1](#azs-compute) |
| **Networking** | | | | | |
| 11 | Thousands of outbound HTTPS calls a minute to one payment partner | NAT Gateway StandardV2 on the app's integration subnet | Azure Firewall as the egress point | Many SNAT ports per public IP ends `SocketException` from port exhaustion; one static IP for the partner's allow-list | [2](#azs-networking) |
| 12 | Global shop for UK and EU users, needs WAF and caching | Azure Front Door Premium | Front Door Standard | Anycast edge, caching, managed WAF rules and Private Link to origins; Standard if origins can stay public | [2](#azs-networking) |
| 13 | Regional internal web app with path routing and WAF, private only | Application Gateway v2 with a WAF policy | Application Gateway for Containers, if backends run on AKS | Regional layer 7 with a private frontend; v1 has retired | [2](#azs-networking) |
| 14 | Regional TCP or UDP service, not HTTP | Azure Load Balancer Standard | Traffic Manager for cross-region DNS steering | Layer 4 at line rate with health probes; Basic has retired | [2](#azs-networking) |
| 15 | Global failover for a non-HTTP endpoint | Traffic Manager | Cross-region Load Balancer | DNS steering works for any protocol, if clients respect TTLs | [2](#azs-networking) |
| 16 | Admins need RDP and SSH to VMs with no public IPs | Azure Bastion Standard | Bastion Developer, for dev only | Browser or native client access with no inbound ports; Premium adds session recording | [2](#azs-networking) |
| 17 | Filter and log all outbound traffic by FQDN | Azure Firewall Standard | Azure Firewall Premium, when you need TLS inspection or IDPS | Central egress control that NSGs can't do | [2](#azs-networking) |
| 18 | A PaaS database must have no internet exposure | Private endpoint with a private DNS zone, public access disabled | Service endpoint plus firewall rules | A private IP in your VNet; service endpoints still use the public endpoint | [2](#azs-networking) |
| 19 | Resolve on-premises names from Azure and private zones from on-premises | Azure DNS Private Resolver | DNS forwarder VMs | Managed inbound and outbound endpoints with forwarding rulesets; no VMs to patch | [2](#azs-networking) |
| 20 | Connect the Milton Keynes fulfilment centre this month | VPN Gateway, site-to-site | ExpressRoute | Encrypted over the internet in days, not months | [2](#azs-networking) |
| 21 | Predictable private bandwidth to a datacentre for large data | ExpressRoute, Metro where available, with a VPN backup | VPN Gateway | Private circuit with steady latency; Metro gives two edge sites in one metro | [2](#azs-networking) |
| 22 | Dozens of sites and several regions, and you want Microsoft to run the hub | Azure Virtual WAN with routing intent | Customer-managed hub-and-spoke | Managed hubs and transit; routing intent sends traffic through the firewall | [2](#azs-networking) |
| **Storage** | | | | | |
| 23 | Course videos watched heavily for a month, then rarely | Blob Storage with lifecycle rules from Hot to Cool to Cold | Archive tier for courses nobody has opened in a year | Minimum retention is 30 days for Cool and 90 for Cold; rehydrating Archive takes hours | [3](#azs-storage) |
| 24 | Seven years of audit exports that must not change | Blob Storage, Archive or Cold tier, with an immutability policy | Cold tier only, if exports must be readable within minutes | Write-once retention for evidence; Archive's 180-day minimum is irrelevant at seven years. Check that your immutability policy type supports the tier you pick | [3](#azs-storage) |
| 25 | A shared drive for a lifted Windows app | Azure Files, Premium for latency-sensitive apps | Azure Files Standard | SMB shares without file servers; note Files doesn't support RA-GRS | [3](#azs-storage) |
| 26 | A data lake for Spark, Databricks and Fabric shortcuts | Storage account with hierarchical namespace (Data Lake Storage) | OneLake, if everything lives in Fabric | Folder ACLs and analytics engines expect it; Fabric can shortcut to it without copying | [3](#azs-storage) |
| 27 | A database VM data disk needs high IOPS but not a huge size | Premium SSD v2 | Ultra Disk | IOPS and throughput set separately from size; it can't be an OS disk | [3](#azs-storage) |
| 28 | Hundreds of VMs and AKS volumes need pooled block storage | Azure Elastic SAN | Managed disks per VM | One pool provisioned in 1 TiB increments, shared across many consumers | [3](#azs-storage) |
| 29 | A cheap queue between two components, no ordering needed | Queue Storage | Service Bus Standard | Very low cost and no broker to run; move up when you need a DLQ, sessions or topics | [3](#azs-storage) |
| **Databases and caching** | | | | | |
| 30 | Orders and payments, relational, strong consistency, SQL Server skills | Azure SQL Database, vCore General Purpose or Business Critical | Azure Database for PostgreSQL flexible server | Transactions, mature tooling, Entra authentication; vCore is Microsoft's recommended model | [4](#azs-databases) |
| 31 | A relational database heading for many terabytes with read scale-out | Azure SQL Database Hyperscale | PostgreSQL flexible server elastic clusters | Storage grows independently of compute, with up to 30 named replicas for reads | [4](#azs-databases) |
| 32 | SQL Server with Agent jobs, cross-database queries and CLR | Azure SQL Managed Instance | SQL Server on an Azure VM | Near-full instance compatibility without managing the OS | [4](#azs-databases) |
| 33 | Learn's catalogue and progress: an open-source stack, extensions such as pgvector | Azure Database for PostgreSQL flexible server, General Purpose | Azure SQL Database | Managed PostgreSQL 18 with built-in PgBouncer and zone-redundant HA | [4](#azs-databases) |
| 34 | A CMS that only runs on MySQL | Azure Database for MySQL flexible server | PostgreSQL flexible server, if the app supports it | Managed MySQL with zone-redundant HA; check supported versions first | [4](#azs-databases) |
| 35 | Assistant chat history and activity events for UK and EU users, low latency from both regions | Azure Cosmos DB for NoSQL, autoscale | Azure SQL Hyperscale | Partitioned writes at scale, multi-region options, tunable consistency and vector search in the same store | [4](#azs-databases) |
| 36 | Session state and rate-limit counters | Azure Managed Redis, Balanced tier | Cosmos DB with TTL, when you need durability | Sub-millisecond reads with zone redundancy; Azure Cache for Redis is retiring | [4](#azs-databases) |
| 37 | Vectors next to existing operational data | The vector features of the database you already run: Azure SQL, Cosmos DB or pgvector | Foundry IQ (Azure AI Search) | One store, one backup, one security model; move to Foundry IQ when you need hybrid ranking at scale | [4](#azs-databases), [8](#azs-ai-data) |
| **Integration** | | | | | |
| 38 | Order commands processed once, in order per customer, with a dead-letter queue | Service Bus Premium with sessions | Service Bus Standard | Sessions order per customer, DLQ and transactions; Premium for isolation, private endpoints and large messages | [5](#azs-integration) |
| 39 | Start transcoding when a video lands in storage | Event Grid system topic on the storage account | A blob-triggered function | Push notification of the event in seconds, with retries and filtering | [5](#azs-integration) |
| 40 | Clickstream at tens of thousands of events a second, replayable | Event Hubs Standard or Premium | Fabric Eventstreams | Partitioned log with retention and consumer groups; Kafka endpoint for existing clients | [5](#azs-integration) |
| 41 | Kafka clients, but no wish to run Kafka | Event Hubs Kafka endpoint | A managed Kafka offer from the Azure Marketplace | Kafka protocol on a managed service; check feature gaps such as compaction support by tier | [5](#azs-integration) |
| 42 | Thousands of devices over MQTT | Event Grid namespaces on the Standard tier, MQTT broker | IoT Hub, when you need device management | MQTT v3.1.1 and v5 with routing into the rest of Azure | [5](#azs-integration) |
| 43 | Three partners need keys, quotas and a developer portal | API Management Standard v2 | Basic v2, for low volume | Products, subscriptions, rate limits and policies in one gateway | [5](#azs-integration) |
| 44 | Per-team token limits and metrics in front of model deployments | API Management v2 with `llm-token-limit` and `llm-emit-token-metric` | A custom proxy on Container Apps | Token budgets per counter key and a semantic cache, without writing a gateway | [5](#azs-integration) |
| 45 | A business process across many SaaS apps with approvals | Logic Apps Standard | Logic Apps Consumption, for a few low-volume workflows | Hundreds of connectors; Standard for VNet integration and many workflows per app | [5](#azs-integration) |
| 46 | Nightly copy from an on-premises SQL Server into the lake | Fabric Data Factory Copy job through the on-premises data gateway | Azure Data Factory with a self-hosted integration runtime | Microsoft recommends Fabric Data Factory for new work; ADF remains fine for existing pipelines | [5](#azs-integration), [8](#azs-ai-data) |
| **Identity and security** | | | | | |
| 47 | Customer sign-up and sign-in for the shop | Microsoft Entra External ID | Azure AD B2C, existing tenants only | B2C ended sales to new customers on 1 May 2025 and gets no new features | [6](#azs-security) |
| 48 | An app reads SQL and storage with no secrets | Managed identity with data-plane RBAC roles | A Key Vault secret, only where the service can't use Entra | Nothing for a human to copy, rotate or leak | [6](#azs-security) |
| 49 | GitHub Actions deploys to Azure | Workload identity federation on a user-assigned managed identity | An app registration with a federated credential | Short-lived tokens bound to the repo and environment; no stored secret | [6](#azs-security) |
| 50 | A third-party API key the app must use | Key Vault Standard with Azure RBAC, referenced from the app's settings | App Configuration with a Key Vault reference | One audited place for the secret, read by the app's managed identity | [6](#azs-security) |
| 51 | A regulator requires single-tenant HSM custody of keys | Key Vault Managed HSM | Key Vault Premium | Single-tenant, FIPS 140-3 Level 3; Premium is also Level 3 but multi-tenant | [6](#azs-security) |
| 52 | Enforce "no public storage" and mandatory tags everywhere | Azure Policy at the management group | Defender for Cloud recommendations | Policy can deny; Defender finds and reports | [6](#azs-security) |
| 53 | A data catalogue and lineage for the auditor, started in 2026 | Fabric OneLake catalog | Unity Catalog, for a Databricks-centred estate | Purview data governance is retiring, with end of support on 12 November 2027 | [6](#azs-security), [8](#azs-ai-data) |
| **Observability and DevOps** | | | | | |
| 54 | Traces and metrics from .NET, Node.js and Python services | Application Insights with the Microsoft OpenTelemetry Distro | An OpenTelemetry Collector sending OTLP to Azure Monitor | One distro per language, workspace-based storage, standard OpenTelemetry APIs | [7](#azs-observability-devops) |
| 55 | Two years of audit logs, rarely queried | Log Analytics table on the Auxiliary / Lake plan | Export to Blob Storage with immutability | Cheap retention with queries when needed; it can't drive alerts | [7](#azs-observability-devops) |
| 56 | Prometheus metrics and dashboards for AKS | Managed Prometheus with Azure Managed Grafana Standard | Self-hosted Prometheus and Grafana | No Prometheus servers to run; Grafana Essential is deprecated | [7](#azs-observability-devops) |
| 57 | Turn the new checkout on for 5% of shoppers | App Configuration Standard, feature flags | Container Apps revision traffic splitting | Flip behaviour without a deploy, with an SLA and private access | [7](#azs-observability-devops) |
| 58 | Prove the shop survives a zone outage | Azure Chaos Studio | A manual game day | Repeatable, scoped experiments with stop conditions | [7](#azs-observability-devops) |
| **AI and analytics** | | | | | |
| 59 | A merchant assistant over private documents, with citations and permissions | Microsoft Foundry with Foundry IQ agentic retrieval and a current GPT-5.6 model | Vectors in Cosmos DB or Azure SQL with your own retrieval code | Hybrid search, semantic ranking and document-level ACLs are GA; you write less plumbing | [8](#azs-ai-data) |
| 60 | Invoices and receipts with stable layouts | Document Intelligence prebuilt models | Content Understanding | Purpose-built extraction with predictable output; still supported | [8](#azs-ai-data) |
| 61 | Mixed documents, images and recordings into one schema | Content Understanding | Document Intelligence plus your own LLM calls | Generative extraction, classification and confidence across modalities | [8](#azs-ai-data) |
| 62 | Block prompt injection in user prompts and retrieved documents | Content Safety Prompt Shields through Foundry guardrails | APIM `llm-content-safety` policy | Detects user and document attacks before the model sees them; layer both for defence in depth | [8](#azs-ai-data) |
| 63 | Steady, high-volume model traffic with a latency target | Provisioned throughput deployment with spillover to Standard | Global or Data Zone Standard deployment | Reserved capacity for the baseline; spillover absorbs peaks at Standard rates. Check spillover's current status before you rely on it | [8](#azs-ai-data) |
| 64 | An agent that calls tools and needs approvals for writes | Foundry Agent Service | Microsoft Agent Framework hosted on Container Apps | Managed runs, threads and tracing; approval gates for write tools | [8](#azs-ai-data) |
| 65 | One analytics platform, Power BI-heavy, many business analysts | Microsoft Fabric | Azure Databricks | SaaS on OneLake with lakehouse, warehouse and Power BI in one capacity | [8](#azs-ai-data) |
| 66 | Heavy Spark engineering and ML, governed across clouds | Azure Databricks with Unity Catalog | Microsoft Fabric | Spark-first platform, serverless workspaces, Unity Catalog governance | [8](#azs-ai-data) |

That's 66 rows, numbered continuously so you can cite them in a design review: "scenario 38, Service Bus Premium with sessions".

> **Interview tip:** When you answer from this table, say the "why" first and the service second. "We need per-customer ordering and a dead-letter queue, so Service Bus Premium with sessions" sounds like a decision. "Service Bus, because it's a queue" sounds like a guess.

## Decision flowcharts

The table covers the scenarios HorizonCloud met. When yours isn't there, walk the flowchart for its area. Each one asks the questions in the order that removes the most options first. Diamonds are questions; boxes are services, named exactly as Azure names them.

### Compute: where should this code run?

```mermaid
flowchart TD
  q1{"Must you control the OS,<br/>or run unmodified legacy software?"}
  q2{"Many identical instances<br/>that scale with load?"}
  q4{"Short event-driven work,<br/>seconds per trigger?"}
  q3{"Is it packaged as a container?"}
  q5{"Do you need the Kubernetes API,<br/>operators or a mesh?"}
  q6{"Runs once on demand<br/>and exits?"}
  vm["Azure Virtual Machines"]
  vmss["Virtual Machine Scale Sets"]
  fn["Azure Functions<br/>Flex Consumption"]
  app["App Service<br/>Premium v4"]
  aks["Azure Kubernetes Service<br/>AKS Automatic"]
  aci["Azure Container Instances"]
  aca["Azure Container Apps"]
  q1 -->|"yes"| q2
  q2 -->|"yes"| vmss
  q2 -->|"no"| vm
  q1 -->|"no"| q4
  q4 -->|"yes"| fn
  q4 -->|"no"| q3
  q3 -->|"no, code only"| app
  q3 -->|"yes"| q5
  q5 -->|"yes"| aks
  q5 -->|"no"| q6
  q6 -->|"yes"| aci
  q6 -->|"no, long-running or scheduled"| aca
```

Notes that change the answer:

- **Functions plans.** For new Linux function apps, start on Flex Consumption. Linux Consumption gets no new features and retires after 30 September 2028. Windows Consumption is unaffected.
- **App Service and containers.** App Service can run containers too. Choose it over Container Apps when the team wants deployment slots and a familiar web-hosting model more than scale rules and scale to zero.
- **VM sizes.** Standardise on current v6 or v7 families. F, Fs and Fsv2 capacity restrictions began in July 2026.

> 🔗 **Deep dive:** The five questions behind compute placement, with SwiftBite's worked answers, are in [Services Ch 9 · Five questions that decide where a service lives](#services-compute/h-five-questions-that-decide-where-a-service-lives).

### Containers: Container Apps or AKS?

Most teams who ask "ACA or AKS?" are really asking "do we have a platform team?". Start there.

```mermaid
flowchart TD
  a1{"Need DaemonSets, custom CRDs,<br/>operators or node tuning?"}
  a3{"Need GPUs that<br/>scale to zero?"}
  a2{"Will a team own cluster<br/>upgrades every few months?"}
  a4{"Need Windows nodes or<br/>long-term support versions?"}
  aca1["Azure Container Apps<br/>Consumption plus Dedicated profiles"]
  acag["Azure Container Apps<br/>Consumption GPU profile"]
  stop["Stop and rethink<br/>the requirement or the team"]
  aksa["Azure Kubernetes Service<br/>AKS Automatic"]
  akss["Azure Kubernetes Service<br/>Standard or Premium tier"]
  a1 -->|"no"| a3
  a3 -->|"yes"| acag
  a3 -->|"no"| aca1
  a1 -->|"yes"| a2
  a2 -->|"no"| stop
  a2 -->|"yes"| a4
  a4 -->|"no"| aksa
  a4 -->|"yes"| akss
```

- **Why the "stop" box?** A cluster nobody upgrades becomes a security finding within a year. AKS versions reach end of life on a fixed calendar, so an unowned cluster is a decision to fail later.
- **Why not Automatic for Windows or LTS?** AKS Automatic is fixed to the Standard tier, and long-term support needs the Premium tier. Automatic also relies on Node Auto Provisioning, which doesn't support Windows node pools.
- **Ingress.** On AKS, use Gateway API through app routing on Istio, or Application Gateway for Containers. The managed ingress-nginx stopped getting patches on 30 November 2026.

> 🔗 **Deep dive:** Twelve dimensions scored for both platforms are in [Kubernetes · The twelve dimensions](#k8s-aks-vs-aca/h-the-twelve-dimensions) and [The decision playbook](#k8s-aks-vs-aca/h-the-decision-playbook).

### Data stores: which database?

```mermaid
flowchart TD
  d1{"Files or blobs rather<br/>than records?"}
  d6{"A cache or short-lived<br/>state such as sessions?"}
  d2{"Need joins and<br/>multi-row transactions?"}
  d3{"Need SQL Server<br/>instance-level features?"}
  d4{"Is the team and tooling<br/>open source?"}
  d5{"Global scale, flexible documents,<br/>low latency at any size?"}
  blob["Blob Storage"]
  amr["Azure Managed Redis"]
  mi["Azure SQL Managed Instance"]
  sqldb["Azure SQL Database<br/>vCore or Hyperscale"]
  pg["Azure Database for PostgreSQL<br/>flexible server"]
  cos["Azure Cosmos DB"]
  tbl["Table Storage"]
  d1 -->|"yes"| blob
  d1 -->|"no"| d6
  d6 -->|"yes"| amr
  d6 -->|"no"| d2
  d2 -->|"yes"| d3
  d3 -->|"yes"| mi
  d3 -->|"no"| d4
  d4 -->|"yes"| pg
  d4 -->|"no"| sqldb
  d2 -->|"no"| d5
  d5 -->|"yes"| cos
  d5 -->|"no, simple key lookups"| tbl
```

The same stores on two axes: how rich the queries are, and how far the store scales on its own.

```mermaid
quadrantChart
  title Data stores, query richness vs built-in scale, illustrative
  x-axis Simple key access --> Rich queries and joins
  y-axis One region, moderate scale --> Global or massive scale
  quadrant-1 Relational at scale
  quadrant-2 Scale-out by key
  quadrant-3 Cheap and simple
  quadrant-4 Classic relational
  Azure SQL Database: [0.85, 0.42]
  SQL Hyperscale: [0.82, 0.68]
  SQL Managed Instance: [0.9, 0.32]
  PostgreSQL flexible server: [0.8, 0.38]
  PostgreSQL elastic clusters: [0.72, 0.7]
  Cosmos DB: [0.4, 0.93]
  Azure Managed Redis: [0.12, 0.6]
  Table Storage: [0.15, 0.28]
```

- **Don't start on DTU.** Learn marks vCore as the recommended purchasing model, and Hyperscale can't move back to DTU.
- **PostgreSQL versions.** PostgreSQL 18 is GA on flexible server. PostgreSQL 19 is preview in one region only, so don't put it in production yet.
- **Cosmos DB's one big decision.** The partition key. A logical partition holds 20 GB, and hierarchical keys must be set when the container is created.

> 🔗 **Deep dive:** Hyperscale vs Managed Instance is argued in [Databases Ch 12 · Choosing the target](#db-cloud-migrations/h-choosing-the-target-hyperscale-or-managed-instance); the partition key tests are in [Databases · Partition key design: the three tests](#db-cosmos-partitioning/h-partition-key-design-the-three-tests).

### Caching and vectors: where do embeddings live?

```mermaid
flowchart TD
  v3{"Is it a semantic cache<br/>for model responses?"}
  v2{"Need hybrid keyword and vector<br/>search, semantic ranking or ACLs?"}
  v1{"Does the app already run SQL,<br/>Cosmos DB or PostgreSQL?"}
  v4{"Millions of chunks<br/>from many sources?"}
  amrv["Azure Managed Redis<br/>with APIM semantic cache"]
  fiq["Foundry IQ<br/>Azure AI Search"]
  inp["Vectors in the database<br/>you already run"]
  v3 -->|"yes"| amrv
  v3 -->|"no"| v2
  v2 -->|"yes"| fiq
  v2 -->|"no"| v1
  v1 -->|"no"| fiq
  v1 -->|"yes"| v4
  v4 -->|"yes"| fiq
  v4 -->|"no"| inp
```

- **Redis tier matters.** Azure Managed Redis Flash Optimized is preview and has no search module, so it can't hold vectors or a semantic cache. Use Balanced or Memory Optimized, and check the current docs while Flash Optimized is in preview.
- **Vectors in place.** Azure SQL has a native vector type, Cosmos DB for NoSQL has vector, full-text and hybrid search, and PostgreSQL has pgvector. One store means one backup and one security model.

> 🔗 **Deep dive:** The trade-offs between stores are in [RAG · Choosing where vectors live](#rag-embeddings-indexes/h-choosing-where-vectors-live) and the [RAG cheat sheet's vector store table](#rag-cheatsheet/h-vector-stores-on-azure).

### Storage: which storage, which tier?

```mermaid
flowchart TD
  s1{"Block storage for a VM<br/>or an AKS volume?"}
  s2{"Is it the OS disk?"}
  s3{"Many consumers sharing<br/>one pool?"}
  s4{"A shared folder<br/>over SMB or NFS?"}
  s5{"How often is it read<br/>after the first month?"}
  pssd["Managed disk<br/>Premium SSD"]
  pv2["Managed disk<br/>Premium SSD v2"]
  esan["Azure Elastic SAN"]
  files["Azure Files"]
  hot["Blob Storage<br/>Hot tier"]
  cool["Blob Storage<br/>Cool or Cold tier"]
  arch["Blob Storage<br/>Archive tier"]
  s1 -->|"yes"| s2
  s2 -->|"yes"| pssd
  s2 -->|"no"| s3
  s3 -->|"yes"| esan
  s3 -->|"no"| pv2
  s1 -->|"no"| s4
  s4 -->|"yes"| files
  s4 -->|"no"| s5
  s5 -->|"often"| hot
  s5 -->|"monthly or less"| cool
  s5 -->|"almost never, hours to read is fine"| arch
```

| Blob tier | Minimum retention | Read it | Typical HorizonCloud use |
|---|---|---|---|
| **Hot** | None | Immediately, lowest access cost | Product images, new course videos |
| **Cool** | 30 days | Immediately | Course videos after their launch month |
| **Cold** | 90 days | Immediately, higher access cost | Courses opened a few times a year |
| **Archive** | 180 days | After rehydration, which takes hours | Seven-year audit exports |

Deleting or moving a blob before its tier's minimum retention period incurs an early-deletion charge. A lifecycle rule that moves video to Cool on day 1 and deletes it on day 10 costs more than leaving it in Hot.

### Messaging: queue, topic, stream or event?

The first question is the one that matters: is this a **job** someone must do, or **news** that something happened?

```mermaid
flowchart TD
  m1{"A job someone must do,<br/>or news that something happened?"}
  m2{"Need DLQ, sessions,<br/>topics or transactions?"}
  m5{"Need isolation, private endpoints<br/>or messages over 256 KB?"}
  m3{"A high-volume stream<br/>to replay or analyse?"}
  m4{"Devices speaking MQTT,<br/>or clients that pull?"}
  sq["Queue Storage"]
  sbs["Service Bus<br/>Standard"]
  sbp["Service Bus<br/>Premium"]
  eh["Event Hubs"]
  egns["Event Grid<br/>Standard namespace"]
  egb["Event Grid<br/>Basic, system and custom topics"]
  m1 -->|"a job"| m2
  m2 -->|"no"| sq
  m2 -->|"yes"| m5
  m5 -->|"no"| sbs
  m5 -->|"yes"| sbp
  m1 -->|"news"| m3
  m3 -->|"yes"| eh
  m3 -->|"no"| m4
  m4 -->|"yes"| egns
  m4 -->|"no, push to handlers"| egb
```

| | Service Bus | Event Grid | Event Hubs |
|---|---|---|---|
| **Carries** | Commands and jobs | Notifications of events | Streams of events |
| **Consumer model** | Competing consumers; each message settled once | Push to subscribers; Standard namespaces add pull | Consumer groups read a partitioned log at their own pace |
| **Ordering** | Per session | No ordering guarantee | Per partition |
| **Replay** | No; a settled message is gone | No | Yes, within retention |
| **Message size** | 256 KB on Standard; 1 MB by default on Premium, up to 100 MB over AMQP | Small events | Check the current tier limits |
| **HorizonCloud use** | Order and payment commands | Blob uploaded, resource changed | Clickstream into analytics |

> 🔗 **Deep dive:** The full argument, with a scorecard and a decision record, is in [Messaging · The five questions, in order](#messaging-choosing/h-the-five-questions-in-order) and [Kafka vs Event Hubs vs Service Bus](#messaging-kafka/h-kafka-vs-event-hubs-vs-service-bus-when-to-choose-which).

### Load balancing and the edge

Two questions settle most of it: is it HTTP, and is it global?

```mermaid
flowchart TD
  l1{"Is the traffic<br/>HTTP or HTTPS?"}
  l2{"Users in several regions,<br/>or a public global site?"}
  l4{"Do the backends<br/>run on AKS?"}
  l3{"Need cross-region failover<br/>for non-HTTP traffic?"}
  fd["Azure Front Door<br/>Premium with WAF"]
  agc["Application Gateway for Containers"]
  agw["Application Gateway<br/>v2 with WAF"]
  tm["Traffic Manager"]
  lb["Load Balancer<br/>Standard"]
  l1 -->|"yes"| l2
  l2 -->|"yes"| fd
  l2 -->|"no, regional"| l4
  l4 -->|"yes"| agc
  l4 -->|"no"| agw
  l1 -->|"no"| l3
  l3 -->|"yes"| tm
  l3 -->|"no"| lb
  fd -.->|"only if you need regional L7 behind it"| agw
```

| | Front Door | Application Gateway | Traffic Manager | Load Balancer |
|---|---|---|---|---|
| **Scope** | Global | Regional | Global | Regional, with a cross-region tier |
| **Layer** | 7, HTTP and HTTPS | 7, HTTP and HTTPS | DNS only | 4, TCP and UDP |
| **WAF** | Yes | Yes | No | No |
| **Proxies traffic** | Yes | Yes | No; it answers DNS | Yes, at layer 4 |
| **Retirement to know** | Classic retires 31 March 2027 | v1 retired 28 April 2026 | None announced | Basic retired 30 September 2025 |

> **Watch out!** Chaining Front Door and Application Gateway, each with its own WAF, is a common way to pay twice for the same inspection. Chain them only when you need regional layer 7 features that Front Door can't give you, and lock the origin so traffic can't bypass Front Door.

> 🔗 **Deep dive:** When chaining is right and when it's waste is argued in [Azure Infrastructure Ch 5 · Chaining](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste).

### Egress and hybrid connectivity

```mermaid
flowchart TD
  e1{"Outbound to the internet,<br/>or to your own network?"}
  e2{"Need FQDN filtering, TLS inspection<br/>or central egress logs?"}
  e4{"Many sites and regions,<br/>with Microsoft running the hub?"}
  e3{"Need it in days, or need<br/>predictable bandwidth?"}
  nat["NAT Gateway<br/>StandardV2"]
  fw["Azure Firewall<br/>with NAT Gateway for SNAT scale"]
  vwan["Azure Virtual WAN"]
  vpn["VPN Gateway"]
  er["ExpressRoute<br/>with a VPN backup"]
  e1 -->|"internet"| e2
  e2 -->|"no"| nat
  e2 -->|"yes"| fw
  e1 -->|"own network"| e4
  e4 -->|"yes"| vwan
  e4 -->|"no"| e3
  e3 -->|"days"| vpn
  e3 -->|"bandwidth"| er
```

- **Private subnets are now the default.** Since 31 March 2026, new VNets have no default outbound access. A VM or app in a new subnet with no NAT Gateway, firewall route or public IP can't reach the internet at all.
- **NAT Gateway StandardV2** went GA in January 2026. It's zone-redundant, needs StandardV2 public IPs, and can't be upgraded in place from Standard. It's not supported on delegated subnets for SQL Managed Instance, Container Instances or PostgreSQL flexible server.

> 🔗 **Deep dive:** SNAT, port exhaustion and the end of default outbound access are explained in [Azure Infrastructure Ch 3 · Egress](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access); VPN against ExpressRoute in [Ch 3 · Hybrid connectivity](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute).

### Identity and secrets

```mermaid
flowchart TD
  i1{"Who or what<br/>is signing in?"}
  i3{"Is the caller outside Azure,<br/>such as GitHub Actions?"}
  i2{"Does the target service<br/>accept Entra tokens?"}
  i4{"Regulated key custody<br/>in a single-tenant HSM?"}
  ent["Microsoft Entra ID"]
  ext["Microsoft Entra External ID"]
  fic["Workload identity federation"]
  mi["Managed identity<br/>plus an RBAC role"]
  hsm["Key Vault Managed HSM"]
  kv["Key Vault<br/>Azure RBAC"]
  i1 -->|"staff"| ent
  i1 -->|"customers or partners"| ext
  i1 -->|"code"| i3
  i3 -->|"yes"| fic
  i3 -->|"no"| i2
  i2 -->|"yes"| mi
  i2 -->|"no, it needs a secret or key"| i4
  i4 -->|"yes"| hsm
  i4 -->|"no"| kv
```

- **The order matters.** Managed identity first, federation second, Key Vault last. Key Vault is where the secrets that *can't* be removed live, not the first place you reach for.
- **New vaults default to Azure RBAC** from control-plane API 2026-02-01. Don't switch back to access policies to make a script work; give the identity a data-plane role instead.

> 🔗 **Deep dive:** How a managed identity gets a token without a secret is in [Security Ch 4 · What a managed identity really is](#sec-managed-identity/h-what-a-managed-identity-really-is).

### Observability: which log plan?

Most log bills are decided table by table. Ask what the table is *for*:

```mermaid
flowchart TD
  o1{"Does an alert or dashboard<br/>depend on this table?"}
  o2{"Queried interactively<br/>within 30 days?"}
  o3{"Kept for audit<br/>or rare investigations?"}
  an["Log Analytics<br/>Analytics plan"]
  ba["Log Analytics<br/>Basic plan"]
  aux["Log Analytics<br/>Auxiliary or Lake plan"]
  drop["Filter it out<br/>with a DCR transformation"]
  o1 -->|"yes"| an
  o1 -->|"no"| o2
  o2 -->|"yes"| ba
  o2 -->|"no"| o3
  o3 -->|"yes"| aux
  o3 -->|"no"| drop
```

- Basic gives 30 days of interactive retention and bills queries. Moving a table to Auxiliary / Lake stops its alerts, and you can switch a table's plan only once a week.
- For new .NET, Node.js and Python apps, use the Microsoft OpenTelemetry Distro. Java stays on the Azure Monitor OpenTelemetry Distro.

> 🔗 **Deep dive:** Workspaces, data collection rules and table plans are covered in the Observability and SRE track's [Azure Monitor architecture and cost](#sre-azure-monitor) chapter.

### AI services

```mermaid
flowchart TD
  a1{"Generating and reasoning,<br/>or extracting from files?"}
  a2{"Fixed-layout forms such as<br/>invoices and receipts?"}
  a3{"Must answers come from<br/>your private content?"}
  a4{"Does it take actions<br/>through tools?"}
  di["Document Intelligence"]
  cu["Content Understanding"]
  fiq["Foundry IQ<br/>agentic retrieval"]
  ag["Foundry Agent Service"]
  mdl["Azure OpenAI in Foundry Models<br/>Responses API on v1"]
  cs["Azure AI Content Safety<br/>guardrails on every path"]
  a1 -->|"extracting"| a2
  a2 -->|"yes"| di
  a2 -->|"no, mixed or multimodal"| cu
  a1 -->|"generating"| a3
  a3 -->|"yes"| fiq
  a3 -->|"no"| a4
  a4 -->|"yes"| ag
  a4 -->|"no"| mdl
  fiq --> mdl
  ag --> mdl
  mdl -.-> cs
```

Then pick the deployment and model:

| Need | Pick | Why |
|---|---|---|
| A general assistant model today | A current GPT-5.6 or GPT-6.x model, as of December 2026 | The o-series retired on 19 November 2026; GPT-4o and GPT-4.1 are deprecated or legacy |
| The API | The v1 API with the Responses API | Microsoft recommends Responses for Azure OpenAI models; newer GPT-6 models accept function tools only on Responses |
| Spiky or unknown traffic | Global or Data Zone Standard deployment | Pay per token, no reservation; Data Zone keeps processing within the zone |
| Steady traffic with a latency target | Provisioned throughput, with spillover to Standard | Reserved capacity for the baseline |
| Several models, cost-aware | Model router, Balanced mode | Picks the cheapest model within a small quality margin; check which features are still preview |
| Grounding on private data | Foundry IQ knowledge bases | "On Your Data" retired on 14 October 2026 |

> 🔗 **Deep dive:** How to choose a model and deployment type is in [AI Playbook · How to choose a deployment](#azure-models/h-how-to-choose-a-deployment); guardrails in [LLMOps · Layered guardrails](#llmops-guardrails/h-layered-guardrails-airport-security-for-text).

### Data analytics: Fabric, Databricks or Data Factory?

Two separate questions: which platform analyses the data, and what moves it there.

```mermaid
flowchart TD
  subgraph plat["Where analysis happens"]
    x1{"Mostly BI and Power BI<br/>for business analysts?"}
    x2{"Heavy Spark engineering, ML<br/>or multi-cloud governance?"}
    fab["Microsoft Fabric"]
    dbx["Azure Databricks"]
  end
  subgraph move["How data gets there"]
    x3{"Near-real-time copy of an<br/>operational database?"}
    x4{"Existing ADF pipelines<br/>that work today?"}
    mir["Fabric mirroring"]
    adf["Azure Data Factory<br/>keep, plan the move"]
    fdf["Fabric Data Factory"]
  end
  x1 -->|"yes"| fab
  x1 -->|"no"| x2
  x2 -->|"yes"| dbx
  x2 -->|"no"| fab
  x3 -->|"yes"| mir
  x3 -->|"no"| x4
  x4 -->|"yes"| adf
  x4 -->|"no"| fdf
```

- **ADF isn't retiring.** It has no retirement date, but Microsoft recommends Fabric Data Factory for new work, and ADF's Managed Airflow has taken no new instances since 1 January 2026.
- **Fabric capacity.** F SKUs run from F2 to F8192. Below F64, report viewers need Pro or PPU licences. The trial capacity equals an F64.
- **"Both" needs one rule each.** HorizonCloud runs Fabric for Horizon Insights' BI and Databricks for Horizon Learn's recommendations team, joined by metadata mirroring so there is one copy of the data ([Chapter 8](#azs-ai-data)).

> 🔗 **Deep dive:** The platform comparison is in the [Data Engineering cheat sheet's platform chooser](#de-cheatsheet/h-platform-chooser-databricks-vs-snowflake-vs-fabric), and Fabric's capacity model in [Data Engineering Tier 2 · Q37](#de-interview-tier2/h-q37-how-does-microsoft-fabric-capacity-work-cus-bursting-smoothing-and-throttling).

### Growing into a tier

Choosing a tier isn't a one-off. Services should move up tiers as the business does, and the move should be planned before the busy day. Here's how an API Management estate typically climbs the tiers. HorizonCloud skipped the middle steps: its backends are private, so production went straight to Premium v2 with VNet injection in month 6 ([Chapter 5](#azs-integration)), with Developer kept for policy testing.

```mermaid
stateDiagram-v2
  [*] --> Developer: partner proof of concept, non-production only
  Developer --> BasicV2: first partner goes live
  BasicV2 --> StandardV2: three partners and more traffic
  StandardV2 --> PremiumV2: isolation or largest scale needed
  BasicV2 --> BasicV2: add units, up to 10
  StandardV2 --> StandardV2: add units, up to 10
  PremiumV2 --> PremiumV2: add units, up to 30
```

The self-loops are scale-out within a tier; the arrows between states are tier changes. Check the current tier comparison for which features, such as VNet options, each v2 tier includes, and whether the move you plan can be done in place.

## Pairs people confuse

Interviews and design reviews keep coming back to the same pairs. Here's the one question that separates each pair:

| Pair | The deciding question | If yes | If no |
|---|---|---|---|
| **Service Bus vs Event Grid** | Must someone process this exactly once, and know if they failed? | Service Bus | Event Grid |
| **Event Grid vs Event Hubs** | Do you need to replay the history, or read it at your own pace? | Event Hubs | Event Grid |
| **Queue Storage vs Service Bus** | Do you need a dead-letter queue, sessions, topics or transactions? | Service Bus | Queue Storage |
| **Front Door vs Application Gateway** | Are users in more than one region, or is it a public global site? | Front Door | Application Gateway |
| **Front Door vs Traffic Manager** | Is the traffic HTTP, and do you want it proxied with a WAF? | Front Door | Traffic Manager |
| **Load Balancer vs Application Gateway** | Do you need to see the HTTP request: path, host, headers, WAF? | Application Gateway | Load Balancer |
| **NAT Gateway vs Azure Firewall** | Do you need to filter or inspect egress, not just carry it? | Azure Firewall, often with NAT Gateway behind it | NAT Gateway |
| **Private endpoint vs service endpoint** | Must the service's public endpoint be switched off entirely? | Private endpoint | Service endpoint may do |
| **Container Apps vs AKS** | Do you need the Kubernetes API, and will a team own the upgrades? | AKS | Container Apps |
| **App Service vs Container Apps** | Is the app already a container, and do you want scale to zero or event-based scale rules? | Container Apps | App Service |
| **Functions vs Container Apps jobs** | Is the work seconds long and trigger-shaped? | Functions | Container Apps jobs |
| **Azure SQL Database vs Managed Instance** | Do you need instance-level features such as SQL Agent or cross-database queries? | Managed Instance | SQL Database |
| **Azure SQL vs Cosmos DB** | Do you need joins and multi-row transactions across arbitrary rows? | Azure SQL | Cosmos DB |
| **Cosmos DB vs Table Storage** | Do you need guaranteed low latency, global distribution or rich indexing? | Cosmos DB | Table Storage |
| **Managed disks vs Elastic SAN** | Are you provisioning block storage for a fleet, not a few VMs? | Elastic SAN | Managed disks |
| **Key Vault vs App Configuration** | Is the value a secret? | Key Vault | App Configuration |
| **Entra ID vs Entra External ID** | Are the users your customers or partners rather than your staff? | Entra External ID | Entra ID |
| **Azure Policy vs Defender for Cloud** | Must the bad configuration be blocked, not just reported? | Azure Policy | Defender for Cloud |
| **Document Intelligence vs Content Understanding** | Is the input a stable form layout with a prebuilt model? | Document Intelligence | Content Understanding |
| **Foundry IQ vs vectors in your database** | Do you need hybrid ranking, semantic reranking or document-level ACLs over many sources? | Foundry IQ | Your database's vectors |
| **Fabric vs Databricks** | Are business analysts and Power BI the main consumers? | Fabric | Databricks |
| **ADF vs Fabric Data Factory** | Is this a new pipeline? | Fabric Data Factory | Keep ADF and plan the move |

## Don't start here in December 2026

Some services and tiers still appear in tutorials and quick-create blades, but you shouldn't pick them for new work:

| Don't start with | Why | Start with instead |
|---|---|---|
| Azure Cache for Redis, any tier | Enterprise retires 31 March 2027; Basic, Standard and Premium retire 30 September 2028 | Azure Managed Redis |
| Functions on Linux Consumption | No new features; retires after 30 September 2028 | Functions Flex Consumption |
| Azure AD B2C | No sale to new customers since 1 May 2025, no new features | Microsoft Entra External ID |
| Front Door (classic) or Azure CDN Standard from Microsoft (classic) | No new profiles since 15 August 2025; retire in 2027 | Front Door Standard or Premium |
| Application Gateway v1, Basic Load Balancer, Basic public IP | Already retired | Application Gateway v2, Load Balancer Standard, Standard public IPs |
| Ingress-nginx on AKS | Upstream maintenance ended; AKS managed NGINX patches ended 30 November 2026 | Gateway API with app routing on Istio, or Application Gateway for Containers |
| Kubenet networking on AKS | Retires 31 March 2028 | Azure CNI Overlay, ideally powered by Cilium |
| Key Vault access policies on a new vault | New vaults default to Azure RBAC from API 2026-02-01 | Azure RBAC data-plane roles |
| Azure Blueprints | Switched off on 31 January 2027 | Template Specs and Deployment Stacks |
| Purview Unified Catalog or Data Map for new governance | No new governance accounts; end of support 12 November 2027 | Fabric OneLake catalog |
| Managed Grafana Essential | No new Essential workspaces; fully deprecated by 31 March 2027 | Managed Grafana Standard |
| o-series models, "On Your Data", the Assistants API | All retired in 2026 | GPT-5.6 or GPT-6.x, Foundry IQ, Responses API and Foundry Agent Service |
| Content Safety groundedness detection for a new design | Preview, retires 30 April 2027 | Groundedness evaluators and evidence checks in code |
| ADF Managed Airflow | No new instances since 1 January 2026 | Apache Airflow job in Fabric, or another orchestrator |
| The DTU purchasing model for a new database | vCore is the recommended model, and Hyperscale can't move back | vCore General Purpose, Business Critical or Hyperscale |

## Mangesh's early choices, run through the chooser

The best test of a chooser is the estate that made you write it. Here's each of Mangesh's early choices, the scenario row it maps to, and what HorizonCloud runs by month 11:

| Early choice | Chooser row | Now | What changed the answer |
|---|---|---|---|
| Storefront on one Windows VM with open RDP | 2, 16 | App Service Premium v4 with slots, behind Front Door; Bastion for the VMs that remain | Sanika's week-1 scan |
| Catalogue API on App Service Basic | 1 | Container Apps in a VNet-integrated environment | Sale-day spikes need scale rules and zones |
| Transcoder on a Windows Consumption function | 8 | A Spot scale set transcoding farm | Long videos outlived the function's time limit |
| Assistant demo on a borrowed GPU VM | 6 | Container Apps serverless GPUs | £2,400 of idle GPU in the first invoice |
| A VM that only runs cron | 4 | A Container Apps job | A whole VM to patch for one scheduled task |
| Images in a personal Docker Hub repository | 10 | Azure Container Registry with managed identity pulls | A registry nobody at HorizonCloud controlled |
| A new subnet with no way out | 11 | NAT Gateway StandardV2 with a static IP | Default outbound access is gone for new subnets |
| Learn videos in Hot, anonymous read, account key | 18, 23, 48 | Lifecycle tiers, Entra RBAC, private access | The month-3 storage bill and Sanika's scan |
| Orders on a DTU database | 30, 31 | Azure SQL Database Hyperscale on vCore | The spring sale pinned it at 100% |
| Azure Cache for Redis Premium | 36 | Azure Managed Redis | The retirement notice |
| Fulfilment commands on an Event Grid topic | 38 | Service Bus queues with duplicate detection | Orders lost over a long weekend |
| A home-grown customer password table | 47 | Microsoft Entra External ID | The insurer's questionnaire |
| Every diagnostic setting into one Analytics-plan workspace | 55 | Table plans chosen by what each table is for | The log bill jumped from £900 to £7,400 |
| An assistant on On Your Data, `o3-mini` and Assistants | 59, 64 | Foundry, a GPT-5.6 model on Responses, Foundry IQ | All three retired in 2026 |
| Fabric and Databricks, started by two teams | 65, 66 | Fabric for Insights' BI, Databricks for Learn's recommendations team, joined by metadata mirroring | Two bills and two permission models |

> **Aha!** About half of these were the wrong *service*. The other half were the right service on the wrong tier or settings, or a service that later landed on a retirement list. The chooser fixes the first half; the production checklists in each chapter fix the second. You need both.

## Rules of thumb

Thirty-six rules, grouped by area. Each is short enough to say in a design review.

### General

1. **Name the runner-up.** If you can't say what came second and why it lost, you haven't chosen.
2. **Tier in the same breath as the service.** A service name without a tier isn't a design.
3. **Check the retirement list before the feature list.** A perfect fit that retires next year isn't a fit.
4. **Pick the least control that does the job.** Every level of control you take is a level of operating you keep.
5. **Every resource has an owner tag and a budget.** Untagged spend is spend nobody will cut.
6. **Zone-redundant by default in production.** Inter-zone data transfer has been free since May 2024, so the usual excuse is gone.

### Compute

7. **Containers with no platform team go to Container Apps.** AKS without an owner is a future incident.
8. **New Linux function apps start on Flex Consumption.** Not Linux Consumption.
9. **One App Service plan per workload class, not per company.** Shared plans make noisy neighbours.
10. **Standardise VM sizes on current families.** Avoid F, Fs and Fsv2 for new work, and review sizes yearly.
11. **GPUs that idle should scale to zero.** Container Apps serverless GPUs for inference; reserved GPUs only for steady load.
12. **On AKS, Gateway API, not Ingress.** The ingress-nginx era is over.

### Networking

13. **Every new subnet needs an explicit egress plan.** Default outbound access is gone for new VNets.
14. **Outbound calls at volume need NAT Gateway.** Reuse `HttpClient` too; NAT Gateway buys ports, not manners.
15. **Front Door for global HTTP, Application Gateway for regional HTTP, Load Balancer for everything else.** Traffic Manager only when you need DNS-level steering for non-HTTP.
16. **One WAF per path, not two.** Chain Front Door and Application Gateway only for a reason you can write down.
17. **Private endpoint plus DNS, or it isn't done.** Most private endpoint outages are DNS.
18. **No public IPs on VMs.** Bastion for humans, NAT Gateway or a firewall for egress.

### Storage

19. **Lifecycle rules on every blob container with growing data.** Hot is the default, not the destination.
20. **Respect minimum retention.** Cool 30 days, Cold 90, Archive 180. Moving too early costs more than staying.
21. **Premium SSD v2 for data disks, never the OS disk.** It can't be an OS disk anyway.
22. **Turn off anonymous blob access and shared keys where you can.** Use managed identity and RBAC.

### Data

23. **vCore, not DTU, for anything new on Azure SQL.**
24. **Choose the Cosmos DB partition key before the container exists.** Changing it later is now possible, but it's a migration, not a setting.
25. **PostgreSQL behind PgBouncer.** The built-in one, on port 6432, in General Purpose or Memory Optimized tiers.
26. **New caches are Azure Managed Redis.** Not Flash Optimized if you need vectors or a semantic cache.
27. **Put vectors where the data already lives until you need hybrid ranking or ACLs at scale.** Then use Foundry IQ.

### Integration

28. **Jobs go on Service Bus, news goes on Event Grid, streams go on Event Hubs.**
29. **Messages over 256 KB mean Service Bus Premium or a claim check.** Usually a claim check.
30. **API Management v2 tiers for new gateways.** Developer for non-production; never a classic Premium for a proof of concept.
31. **New data pipelines on Fabric Data Factory.** Keep working ADF pipelines and plan the move.

### Security and operations

32. **Managed identity first, federation second, Key Vault last.** Key Vault is for the secrets you can't remove.
33. **Policy denies, Defender detects.** Use both; don't expect either to do the other's job.
34. **Pick the log table plan by what the table is for.** Alerts need Analytics; debug fits Basic; audit fits Auxiliary / Lake.

### AI

35. **Responses API on the v1 path, current model families only.** Pin a model version, and diary its retirement date.
36. **Guardrails on every model path.** Prompt Shields on input and documents, plus checks in code; a gateway alone isn't enough.

The rules on one page:

```mermaid
mindmap
  root((36 rules))
    General
      Name the runner-up
      Tier with the service
      Retirements first
      Least control
      Owner tag and budget
      Zones by default
    Compute and network
      ACA without a platform team
      Flex Consumption
      Gateway API on AKS
      Explicit egress
      NAT Gateway for volume
      Private endpoint plus DNS
    Storage and data
      Lifecycle rules
      Minimum retention
      vCore not DTU
      Partition key first
      Managed Redis
    Integration and security
      Jobs news streams
      APIM v2
      Fabric Data Factory
      Identity before Key Vault
      Policy denies Defender detects
    AI
      Responses API
      Guardrails everywhere
```

## Mini-challenges

> **Mini-challenge:** Horizon Learn wants to send a "your certificate is ready" email after a learner passes a course. The certificate service already writes to Learn's PostgreSQL flexible server. Which services do you use, and what's the runner-up?

<details><summary>Answer</summary>

Write the certificate and an outbox row in one PostgreSQL transaction, publish a `CertificateIssued` message to a **Service Bus Standard** topic, and let a **Functions Flex Consumption** app subscribe and send the email. The email is a job someone must do once, with retries and a dead-letter queue, so it's Service Bus (scenario 38) rather than Event Grid. Standard is enough because the messages are small and the volume is modest. The runner-up for the sender is a Container Apps job if emails are batched hourly instead of sent one by one.

</details>

> **Mini-challenge:** Manasi wants to give merchants an assistant that answers questions from their own uploaded invoices, and merchants must never see each other's documents. Pick the services, and say which one enforces "never see each other's".

<details><summary>Answer</summary>

**Content Understanding** or **Document Intelligence** extracts the invoices (Document Intelligence if the layouts are stable prebuilt invoices; scenario 60). **Foundry IQ** indexes them with a merchant identifier and document-level access control, which is GA in REST API 2026-10-01 for push ACLs and several sources. A current **GPT-5.6** model answers through the Responses API, with **Content Safety** guardrails. What enforces "never see each other's" is retrieval-time trimming: every query must carry the signed-in merchant's identity, whether Foundry IQ applies native ACLs or your code adds a security filter. It's never left to the prompt, and the model never decides who can see what.

</details>

> **Mini-challenge:** A teammate proposes Azure Front Door Premium, then Application Gateway v2 with WAF, then AKS with ingress-nginx, for a regional internal tool used only by staff in the UK. What would you change?

<details><summary>Answer</summary>

Almost everything. It's regional and internal, so there's no reason for a global edge: drop Front Door (scenario 13). Two WAFs on one path is paying twice. Ingress-nginx is out of support on AKS, so use Gateway API through app routing on Istio, or **Application Gateway for Containers**, with a private frontend. Then ask whether a staff tool needs AKS at all; **Container Apps** with internal ingress, or App Service with a private endpoint, is probably enough. Staff sign in with **Microsoft Entra ID**.

</details>

## Where to go next

- For the full picture of HorizonCloud and the master matrix of every service, read [the HorizonCloud story](#azs-story).
- For the production checklist of any service named on this page, open its chapter: [compute](#azs-compute), [networking](#azs-networking), [storage](#azs-storage), [databases](#azs-databases), [integration](#azs-integration), [security](#azs-security), [observability and DevOps](#azs-observability-devops), or [AI and data](#azs-ai-data).
- To practise saying these answers out loud, use the interview banks: [Tier 1](#azs-interview-tier1), [Tier 2](#azs-interview-tier2) and [Tier 3](#azs-interview-tier3).
- For the AZ-305 view of the same decisions, see the [AZ-305 decision cheat sheet](#az-cheatsheet/h-rules-of-thumb).

## Sources

- Microsoft Learn: Azure Functions hosting options, including Flex Consumption and the Linux Consumption retirement (learn.microsoft.com/azure/azure-functions/functions-scale).
- Microsoft Learn: Azure Container Apps plans, workload profiles and serverless GPUs (learn.microsoft.com/azure/container-apps).
- Microsoft Learn: App Service Premium v4 (learn.microsoft.com/azure/app-service/app-service-configure-premium-v4-tier).
- Microsoft Learn: AKS pricing tiers, AKS Automatic, Node Auto Provisioning, long-term support and app routing with Gateway API (learn.microsoft.com/azure/aks).
- Microsoft Learn: default outbound access, NAT Gateway SKUs, Azure Bastion SKUs and Azure Firewall SKUs (learn.microsoft.com/azure/virtual-network, learn.microsoft.com/azure/nat-gateway, learn.microsoft.com/azure/bastion, learn.microsoft.com/azure/firewall).
- Microsoft Learn: Front Door (classic) and CDN (classic) retirement FAQs, Application Gateway v1 retirement (learn.microsoft.com/azure/frontdoor, learn.microsoft.com/azure/application-gateway).
- Microsoft Learn: Blob access tiers, managed disk types and Elastic SAN (learn.microsoft.com/azure/storage, learn.microsoft.com/azure/virtual-machines/disks-types).
- Microsoft Learn: Azure SQL purchasing models, PostgreSQL flexible server versions and PgBouncer, Cosmos DB partitioning (learn.microsoft.com/azure/azure-sql, learn.microsoft.com/azure/postgresql, learn.microsoft.com/azure/cosmos-db).
- Microsoft Learn: Azure Managed Redis overview and the Azure Cache for Redis retirement FAQ (learn.microsoft.com/azure/redis).
- Microsoft Learn: Service Bus quotas, choosing an Event Grid tier, Event Hubs tiers, API Management v2 tiers, Logic Apps hosting and agent workflows (learn.microsoft.com/azure).
- Microsoft Learn: API Management AI gateway capabilities (learn.microsoft.com/azure/api-management/genai-gateway-capabilities).
- Microsoft Learn: Fabric Data Factory upgrade paths and comparison with Azure Data Factory (learn.microsoft.com/fabric/data-factory).
- Microsoft Learn: Key Vault access control default, Managed HSM, Entra External ID and the Azure AD B2C FAQ (learn.microsoft.com/azure/key-vault, learn.microsoft.com/entra).
- Microsoft Partner Center announcements, November 2026: Purview data governance retirement (learn.microsoft.com/partner-center/announcements/2026-november).
- Microsoft Learn: Log Analytics table plans, Microsoft OpenTelemetry Distro, Managed Grafana and App Configuration (learn.microsoft.com/azure/azure-monitor, learn.microsoft.com/azure/managed-grafana, learn.microsoft.com/azure/azure-app-configuration).
- Microsoft Learn: Foundry models, model retirement schedule, v1 API lifecycle, model router and spillover (learn.microsoft.com/azure/foundry).
- Microsoft Learn: Foundry IQ (Azure AI Search) tiers, agentic retrieval and document-level access (learn.microsoft.com/azure/search).
- Microsoft Learn: Azure AI Content Safety overview and Prompt Shields; Content Understanding and Document Intelligence (learn.microsoft.com/azure/ai-services).
- Microsoft Learn: Microsoft Fabric licences and capacity; Azure Databricks 2026 release notes (learn.microsoft.com/fabric, learn.microsoft.com/azure/databricks).
