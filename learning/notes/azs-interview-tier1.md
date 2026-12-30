---
title: Interview bank · Tier 1, core services and configuration
track: Azure Services Field Guide
date: 2026-12-02
summary: Sixteen questions on core Azure services, from VM vs App Service and Functions plans to Private Endpoint, Blob tiers, Azure SQL, Cosmos DB, Key Vault, managed identity, Azure Monitor, Policy, Front Door and Azure Managed Redis. Each has a HorizonCloud answer, the important production settings, red flags and follow-up questions from the interviewer.
---

You collect your new passport. Nobody at the counter asks you for a password. They look at the photo, then at you, and that's enough. So how does a database know that it's really your app?

After these 16 questions, you can say what each core Azure service is for. And you can name the settings that you change before real customers use it.

## Learning objectives

After reading this page, you'll be able to:

- Say when to use each main compute service.
- Explain VNets, NSGs and private endpoints.
- Describe blob tiers, Azure SQL models and Cosmos DB basics.
- Set up Key Vault and managed identities safely.
- Explain what Azure Monitor, App Configuration and Azure Policy do.

## In short

This is part 1 of the interview questions for the Azure Services Field Guide. It has **Q1–Q16, one core service per question**. Each question asks two things. Do you know **what the service is for**? And do you know **how to set it up for production** (real live use), not only for a demo?

Every answer follows HorizonCloud. This is a UK and EU company, and you joined it as principal (most senior) Azure architect. It is building three products from nothing: Horizon Shop (online shop), Horizon Learn (video learning) and Horizon Insights (data analysis with an AI assistant).

Amit, a developer, built the first versions. He chose whatever worked first in the portal (the Azure website). For example, the tutorial used a VM, so he used a VM. There were no standards yet, so nobody blames him.

Ritu, the cloud platform lead, now owns the service standards. She uses these sixteen questions to check that new hires can write those standards.

The questions cover:

- **compute:** VM vs App Service, Functions hosting plans and Container Apps;
- **networking:** VNets and NSGs, Private Endpoint and Front Door;
- **storage and data:** Blob access tiers, Azure SQL tiers, Cosmos DB basics and Azure Managed Redis;
- **integration (connecting services):** Service Bus vs Queue Storage and App Configuration;
- **security and operations:** Key Vault, managed identity, Azure Monitor and Azure Policy.

> **Aha!** A Tier 1 Azure question never only means "what is X?". It means "what is X, and which four settings do you change before it goes live?". Some candidates stop at the definition. They sound like they only read the product page. Other candidates say "Flex Consumption, always-ready set to one, VNet integration, identity-based storage connection, and here is why". They sound like they have really run it.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Purpose** | You say in one sentence what problem the service solves. Use a comparison from daily life if it helps. |
| **Fit** | You say when you would choose it, and when you would choose a similar service instead. |
| **Production configuration** | You name the settings you would change: tier (price level), network isolation, identity, scaling and backup. |
| **Currency** | You know what changed recently: retirements (services being switched off), new tiers, new defaults. For fast-changing facts, you say you are not certain. |
| **Cost awareness** | You name the expensive mistake before the FinOps (cloud cost) analyst does. |

"What is Key Vault?" asks Ritu.

"A safe for secrets," says the candidate.

"Right. And now four settings, please."

For a moment, it's very quiet. The first row of the table is easy. The points are in the other four.

### The answer framework

Five steps work for almost every question in this tier. Most people stop after step 1. For example, they explain a queue very well, and never say what happens to a message that always fails.

```mermaid
flowchart TB
  P["1 · Purpose<br/>What problem it solves, in one sentence"]
  F["2 · Fit<br/>When to use it, when to use the sibling"]
  C["3 · Configuration<br/>Tier, network, identity, scale, backup"]
  R["4 · Recent change<br/>Retirements, new defaults, new tiers"]
  T["5 · Trap<br/>The cost or failure you'd warn about"]
  P --> F --> C --> R --> T
```

### The three parts of the bank

The same topic comes back, and each time it's bigger. For example, Q11 asks what a managed identity is. Q42 asks you to remove every secret in the company.

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q16 | One core service per question, with its production settings |
| [Tier 2](#azs-interview-tier2) | Q17–Q38 | Comparing services, and choices in networking, storage and messaging |
| [Tier 3](#azs-interview-tier3) | Q39–Q56 | Real production situations that use many services |

Every answer comes from a story. To read it, open [the HorizonCloud story and Azure service map](#azs-story). To quickly find which service fits a situation, keep [the master chooser](#azs-chooser) open.

> **Try this yourself:** before you read an answer, write down the five settings you would change. Then compare your list with the production settings table. Did you miss the network isolation row or the identity row? Then practise including them.

```mermaid
quadrantChart
  title Where HorizonCloud's Tier 1 gaps sat in month 1
  x-axis Rarely hit --> Hit every week
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Watch
  quadrant-4 Hygiene
  Storage keys in app settings: [0.82, 0.88]
  Public SQL endpoint: [0.70, 0.85]
  No Policy guardrails: [0.60, 0.72]
  Functions on Linux Consumption: [0.40, 0.55]
  Everything on Hot tier: [0.75, 0.40]
  No alerts on queues: [0.55, 0.62]
  Cache for Redis Premium retiring: [0.20, 0.80]
  Front Door classic: [0.25, 0.60]
```

---

## Compute

"The tutorial used a VM," says Amit. "So I did, too."

"And who installs the updates every month?" asks Ritu.

"The tutorial didn't say."

Ask that in all three questions here: who does the work after the first day?

### Q1. When would you run HorizonCloud's web app on a virtual machine instead of App Service, and how would you configure each for production?

> **The idea:** The less you manage, the less work you have. Move to a virtual machine only when you need control that App Service can't give.

**Short answer:** Use **App Service** for a standard web app or API (.NET, Node.js, Python, Java, PHP or a container). Then Microsoft runs the OS (operating system), patching (software updates), scaling, TLS (encryption in transit) and deployment slots (extra copies of the app for releases).

Use a **virtual machine** (a computer you manage in the cloud) only when App Service cannot give you what you need. For example: control of the OS, unusual software or drivers, or a licensed product that you must install. Another is an old app that you move as it is and cannot change yet. For App Service in production, use:

- a Premium tier (Premium v4 is GA, generally available);
- at least two instances (running copies), spread across zones (separate datacentres);
- VNet integration for outgoing traffic;
- Private Endpoint or access restrictions for incoming traffic;
- a managed identity (a login that Azure looks after), deployment slots and a health check.

For a VM, use an availability zone or a scale set (a group of VMs), and no public IP (use Azure Bastion, a safe way to log in). Send outgoing traffic through NAT Gateway. Use Azure Backup, and patch with Azure Update Manager.

**Full answer:**

App Service is a **hotel room**. You bring your bags (your code), and the hotel handles the water, cleaning and security. A VM is **renting an empty flat**. You can break down walls, but you must also repair the boiler.

**HorizonCloud's month-1 story.** Amit needed the Horizon Shop storefront API to be live in one week. He created a Windows VM and installed IIS (the Windows web server). He copied the build (the compiled app) over RDP (remote desktop) and opened port 3389 to the internet "just for now".

It worked. Then three things happened in the same two weeks:

- a monthly patch restart took the shop offline for eleven minutes, because there was only one VM;
- Shweta, the security engineer, found 40,000 failed RDP logins in one week;
- Vikram, the CTO, asked for a blue-green release (switch between an old and a new copy), and nobody knew how to do that with one VM.

In month 3, Ritu moved it to App Service in one afternoon. The code did not change.

```mermaid
flowchart TB
  Q1{"Does the app need OS access,<br/>drivers or installed software?"}
  Q2{"Is it a standard web app<br/>or API, or a container?"}
  Q3{"Many containers, events<br/>or scale to zero?"}
  VM["Virtual Machines<br/>or a scale set"]
  AS["Azure App Service"]
  ACA["Azure Container Apps"]
  Q1 -->|"Yes"| VM
  Q1 -->|"No"| Q2
  Q2 -->|"Yes"| AS
  Q2 -->|"No"| Q3
  Q3 -->|"Yes"| ACA
  Q3 -->|"No"| AS
```

**Production configuration: App Service**

| Area | Setting | Why |
|---|---|---|
| Tier | Premium v4 (GA since September 2025, from 1 vCPU / 4 GB up to 32 vCPU / 256 GB with fast local NVMe disks) or Premium v3 | You get zone redundancy (copies in several zones), more instances and a faster local disk. Basic and Standard are fine for development and testing. |
| Instances and zones | Turn zone redundancy on, with enough instances to survive the loss of one zone | With one instance, one failure stops everything. Check the current docs for the minimum instance count per zone for a zone-redundant plan. |
| Inbound | Private Endpoint (for internal apps), or access restrictions that only allow Front Door | Without this, people can skip the WAF (web application firewall) by calling `*.azurewebsites.net` directly. |
| Outbound | Regional VNet integration, with all traffic sent through the VNet | The app can then reach private endpoints. NAT Gateway gives it a fixed outgoing IP (Tier 2, Q18). |
| Identity | A system-assigned or user-assigned managed identity. If a secret must exist, use a Key Vault reference | No connection strings with passwords in app settings. |
| TLS and access | HTTPS only, minimum TLS 1.2, FTP and basic publishing credentials (simple username and password) off | Audits usually find problems with old protocols and shared publishing passwords. |
| Releases | Deployment slots with swap. Keep environment-specific settings fixed to their slot (slot-sticky) | Releases with no downtime, and instant rollback (return to the old version). |
| Health | A health check path, and Always On | Azure stops sending traffic to unhealthy instances. The app does not have a slow start after being idle. |
| Cost trap | Paying for Premium in development, or forgetting that all slots share the plan's instances | Use cheaper plans for development. Slots cost nothing extra, but they use the plan's CPU and memory. |

**Production configuration: virtual machine**

| Area | Setting | Why |
|---|---|---|
| Size | A current family (type of VM). The v7 families are GA (AMD Turin v7 such as Dasv7 since January 2026, Intel Xeon 6 v7 such as Dsv7 since May 2026) | Older F-series families have limited capacity from July 2026. |
| Availability | Zones, or a Virtual Machine Scale Set (Flexible orchestration) across zones | One VM in one zone has no protection if the datacentre fails. |
| Access | No public IP. Azure Bastion for admin access. Just-in-time access (open only when approved) through Defender for Servers | This stops password-guessing attacks on RDP. |
| Outbound | NAT Gateway on the subnet | Azure retired default outbound access on 31 March 2026. New subnets are private by default. So a VM there has **no** way out to the internet unless you add one. |
| Security | Trusted launch, encryption at host, Defender for Servers | You get secure boot, vTPM (a virtual security chip) and encrypted temporary and cache disks. |
| Operations | Azure Update Manager for patching, Azure Monitor Agent with a data collection rule, Azure Backup | You own the OS, so patching, logs and backup are your job. |
| Cost trap | Running all day and night when the work does not need it, or expensive premium disks on unused development VMs | Turn development VMs off automatically. For steady production, buy reservations or a savings plan (discounts for commitment). |

**Configure it (App Service, shape only, check the current docs for SKU names):**

```bash
az appservice plan create -g rg-horizon-shop-prod-uks -n asp-horizon-shop-prod-uks \
  --sku P1V4 --is-linux --zone-redundant --number-of-workers 3

az webapp create -g rg-horizon-shop-prod-uks -p asp-horizon-shop-prod-uks \
  -n app-horizon-storefront-prod-uks --runtime "DOTNETCORE:10.0" --assign-identity '[system]'

az webapp update -g rg-horizon-shop-prod-uks -n app-horizon-storefront-prod-uks --https-only true
az webapp config set -g rg-horizon-shop-prod-uks -n app-horizon-storefront-prod-uks \
  --min-tls-version 1.2 --ftps-state Disabled --always-on true \
  --generic-configurations '{"healthCheckPath": "/healthz"}'
```

```bicep
resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: 'asp-horizon-shop-prod-uks'
  location: 'uksouth'
  sku: { name: 'P1v4', capacity: 3 }   // shape only: check the current SKU names
  kind: 'linux'
  properties: { reserved: true, zoneRedundant: true }
}

resource app 'Microsoft.Web/sites@2024-04-01' = {
  name: 'app-horizon-storefront-prod-uks'
  location: 'uksouth'
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: plan.id
    httpsOnly: true
    virtualNetworkSubnetId: integrationSubnetId
    siteConfig: {
      minTlsVersion: '1.2'
      ftpsState: 'Disabled'
      alwaysOn: true
      healthCheckPath: '/healthz'
      vnetRouteAllEnabled: true
    }
  }
}
```

> 🔗 **Deep dive:** [Chapter 1 · Choosing and configuring Azure compute](#azs-compute) covers every compute option in this field guide. For the "hotel room vs serviced apartment vs building" comparison, see [Services: where do services live?](#services-compute/h-the-giant-comparison-table).

**What great candidates add:**
- App Service also runs on VMs. You pay for a **plan** (a set of instances), and every app in that plan shares them. A common mistake is to put a heavy batch job and the storefront in the same plan.
- **App Service Environment v3** (ASE) gives you machines used only by you (single tenant), inside your VNet. It is for regulated work or very high scale. Most companies do not need it.
- The end of **default outbound access** changes how you design VMs. A VM in a new subnet cannot reach the internet, Windows Update or a package store. First you must add NAT Gateway, a firewall or a load balancer outbound rule.

**Red flags:**
- "VMs are cheaper, so we will use VMs." (This is not true once you count patching, backup and on-call time.)
- Opening RDP or SSH (remote login) to the internet, with a strong password as the only protection.
- Running one App Service instance in production "because the SLA (promised uptime) covers it".

**Interviewer follow-up:** *Amit asks a question. "Why can't I keep the VM's public IP, and add an NSG rule that allows RDP only from my home IP?" What do you say?*

**Answer:** It is better than open to everyone. But home IPs change. Then someone makes the rule wider "for a short time" and never makes it narrow again.

Also, attackers can still see the VM from the internet. Azure Bastion gives RDP and SSH in the browser, over TLS, with Entra (Microsoft's login service) sign-in. The VM needs no public IP, and there is a record of who connected.

Add just-in-time access too. Then even a Bastion session needs an approved request with a time limit.

**Interviewer follow-up:** *When is ASE v3 or a VM still the right answer for a web app?*

**Answer:** Use ASE v3 when a regulator or security policy requires machines used only by you, inside your own network. Also use it when the app needs more instances than a shared (multi-tenant) plan allows.

Use a VM when the app needs something App Service does not support. For example: a COM component (old Windows library), a kernel driver or a GPU library with no container image. Another is a vendor product that installs only on a full OS.

---

### Q2. What are the Azure Functions hosting plans, and which would you choose for HorizonCloud's order-processing functions?

> **The idea:** A hosting plan decides how your function scales, what it can connect to and how you pay. Pick it from what the work needs.

**Short answer:** There are four ways to host Functions (small pieces of code that run when something happens):

- **Flex Consumption:** the recommended serverless plan (you do not manage servers). It is GA since November 2024 and runs on Linux only. It scales each function separately, has VNet integration, and can keep instances always ready.
- **Consumption:** the first serverless plan. Linux Consumption gets no new features and retires after **30 September 2028**. Windows Consumption is not affected.
- **Premium:** instances are started in advance, so there is no cold start (delay while code starts). It has VNet support and allows longer runs.
- **Dedicated:** an App Service plan that you already pay for.

Functions can also run in **Container Apps**. For HorizonCloud's order processing, I would choose **Flex Consumption** with one or two always-ready instances, VNet integration, identity-based connections and Application Insights (the app monitoring tool).

**Full answer:**

Functions are **taxis**. Consumption is like stopping a taxi on the street: cheap, but you may have to wait.

Premium is a taxi company that keeps two cars waiting at your door. Dedicated is owning the car. Flex Consumption is a ride app: you can pay to keep one car near you, and still get many cars when needed.

**HorizonCloud's month-2 story.** Amit built the "order placed" function on Linux Consumption, because an old tutorial used it as the default. It worked for a few weeks. Then two problems appeared:

- the first order after a quiet time took several seconds, while a new instance started (a cold start);
- Shweta put the order database behind a Private Endpoint (a private network address), and then the function could not reach it. Linux Consumption has no VNet integration.

Ritu moved it to Flex Consumption with one always-ready instance and VNet integration. Then she added a rule to the standards: **no new Linux Consumption apps**.

| Plan | Scale | Cold start | VNet | Best for |
|---|---|---|---|---|
| **Flex Consumption** | Driven by events, per function, down to zero | Less of a problem with always-ready instances | Yes | New serverless apps (Linux) |
| **Consumption (Windows)** | Driven by events, down to zero | Yes | No | Small Windows apps that already run there |
| **Consumption (Linux)** | Driven by events, down to zero | Yes | No | Nothing new: no new features, retires after 30 September 2028 |
| **Premium** | Driven by events, with instances started in advance | No (at least one is always warm) | Yes | Steady load, long runs, Windows apps that need a VNet |
| **Dedicated** | Manual or automatic scaling on an App Service plan | No (with Always On) | Yes | When you already pay for unused plan capacity |
| **Container Apps** | Based on KEDA (an event-based scaling tool) | Depends on the minimum replicas (copies) | Yes | Functions that run next to other containers |

```mermaid
flowchart LR
  subgraph Edge["Horizon Shop"]
    API["Azure App Service<br/>storefront API"]
  end
  subgraph Spoke["Virtual Network"]
    FN["Azure Functions<br/>Flex Consumption"]
    PE1["Private Endpoint<br/>Service Bus"]
    PE2["Private Endpoint<br/>Azure SQL Database"]
  end
  API --> SB["Service Bus"]
  SB --> PE1
  PE1 --> FN
  FN --> PE2
  PE2 --> SQL["Azure SQL Database"]
  FN --> AI["Application Insights"]
```

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Plan | Flex Consumption for new Linux apps. Premium if you need Windows and a VNet | New features arrive in Flex first. |
| Warm capacity | Always-ready instances (one or two for the busiest trigger, the event that starts the code) | Removes most cold starts on the busiest path. |
| Instance memory | Choose the instance size to match the work (check the current docs for sizes) | Bigger instances cost more per second but finish faster. |
| Networking | VNet integration. Triggers and bindings (data connections) reach Service Bus, Storage and SQL through Private Endpoints | Then you can turn off public access on the data services. |
| Storage connection | Identity-based `AzureWebJobsStorage` (for example `AzureWebJobsStorage__accountName`) with a managed identity and data-plane roles (rights to the data) | No storage account key in app settings. |
| Scale limits | Set a maximum instance count | A poison message (one that always fails) cannot then cause hundreds of instances that overload the database. |
| Reliability | Retry rules, handlers that are safe to repeat (idempotent), and dead-letter queues (a side queue for failed messages) on the trigger source | A function may get the same message more than once. |
| Observability (seeing what happens inside) | Application Insights, sampling (keeping only a share of the data) set correctly, logs to Log Analytics | You cannot fix what you cannot see. |
| Cost trap | Always-ready instances cost money even when idle. Premium plans left at their minimum instances and forgotten | Set always-ready only for the busiest path. |

**Configure it (shape only, check the current docs):**

```bash
az functionapp create -g rg-horizon-shop-prod-uks -n func-horizon-orders-prod-uks \
  --storage-account sthorizonordersprod --flexconsumption-location uksouth \
  --runtime dotnet-isolated --runtime-version 10.0 --assign-identity '[system]'

az functionapp scale config always-ready set -g rg-horizon-shop-prod-uks \
  -n func-horizon-orders-prod-uks --settings http=1

az functionapp vnet-integration add -g rg-horizon-shop-prod-uks \
  -n func-horizon-orders-prod-uks --vnet vnet-horizon-shop-prod-uks --subnet snet-func-integration
```

```bicep
resource orders 'Microsoft.Web/sites@2024-04-01' = {
  name: 'func-horizon-orders-prod-uks'
  location: 'uksouth'
  kind: 'functionapp,linux'
  identity: { type: 'SystemAssigned' }
  properties: {
    serverFarmId: flexPlan.id            // a plan with sku FC1 (Flex Consumption)
    virtualNetworkSubnetId: functionsSubnetId
    functionAppConfig: {                 // shape only: check the current API version
      runtime: { name: 'dotnet-isolated', version: '10.0' }
      scaleAndConcurrency: {
        maximumInstanceCount: 40
        instanceMemoryMB: 2048
        alwaysReady: [ { name: 'http', instanceCount: 1 } ]
      }
      deployment: { storage: { type: 'blobContainer', value: deployContainerUrl,
        authentication: { type: 'SystemAssignedIdentity' } } }
    }
  }
}
```

> 🔗 **Deep dive:** [Chapter 1 · Choosing and configuring Azure compute](#azs-compute) has the full Functions section. For the "Functions as the taxi" comparison, see [Services: Azure Functions](#services-compute/h-2-azure-functions-the-taxi).

**What great candidates add:**
- Flex Consumption runs on **Linux only**. A Windows-only app (for example, one that needs a Windows library) goes on Premium or Dedicated.
- The end of Linux Consumption means a **migration project**, not one setting. You get a different plan, different scale settings and often a different way to deploy.
- Durable Functions (long workflows written as code) suit steps such as "reserve stock, take payment, ship". But they need their own storage, and they run code again from history (replay), with special rules.

**Red flags:**
- "Serverless means it scales for ever, so we do not need a maximum."
- Putting the storage account key in `AzureWebJobsStorage` when a managed identity works.
- Choosing Linux Consumption for a new app in 2026.

**Interviewer follow-up:** *Vikram asks: "Why not use Premium everywhere to stop cold starts?"*

**Answer:** Premium always bills for at least one instance per plan, even at 3 a.m. With many small functions, you pay for capacity that does nothing. Use Flex Consumption with always-ready instances only on the busy trigger.

You get most of the speed benefit, and everything else still scales to zero. Premium is still better for Windows apps that need a VNet. It is also better for steady load, where the warm instances are busy anyway.

**Interviewer follow-up:** *A function triggered by Service Bus suddenly scales to its maximum, and the database fails. What happened, and what do you change?*

**Answer:** There is probably a large waiting queue (backlog), or a poison message that keeps failing and trying again. The scale controller adds instances because the queue is long. Do these things:

- set a sensible maximum instance count;
- lower the concurrency (work at the same time) per instance, so the database gets a limited number of connections;
- check that `maxDeliveryCount` moves poison messages to the dead-letter queue;
- add alerts on the dead-letter count and the age of the queue.

---

### Q3. What is Azure Container Apps, and how would you configure it for production?

> **The idea:** Container Apps runs your containers and hides Kubernetes from you. You get scaling and versions without looking after a cluster.

**Short answer:** Azure Container Apps (ACA) is a **serverless platform for containers, built on Kubernetes**. You do not get the Kubernetes API. You deploy container images (packaged apps) as apps or jobs into an **environment** (a shared boundary for apps). You get:

- HTTP ingress (incoming web traffic);
- revisions (versions) with traffic splitting;
- KEDA-based autoscaling (scaling on events), also down to zero;
- Dapr (helpers for microservices) and managed identity.

A workload-profiles environment has two styles of plan: **Consumption** (pay for what you use, scale to zero) and **Dedicated** workload profiles (reserved machines of a set size). **Serverless GPUs** (graphics processors, A100 and T4, scale to zero, billed per second) are GA on Consumption GPU profiles. For production, use:

- an environment connected to your VNet, with zone redundancy;
- a minimum replica (copy) count on apps that users see;
- managed identity to download images from Azure Container Registry;
- scale rules with maximums.

**Full answer:**

ACA is a **serviced apartment**. The building, lifts and cleaning are done for you (the Kubernetes cluster). You choose the furniture (your containers) and how many rooms you need tonight (replicas).

**HorizonCloud's month-4 story.** Horizon Shop's catalogue API and its order worker (background program) already ran in containers. Amit asked for an AKS cluster (Azure's managed Kubernetes). Ritu asked one question: "Who will upgrade the cluster every few months?" Nobody had the time.

So both went on ACA, in the shared environment `cae-horizon-prod-uks`. The order worker scales on the length of the Service Bus queue. The API scales on HTTP requests and keeps two replicas warm (running and ready).

```mermaid
flowchart TB
  FD["Azure Front Door"] --> ENV
  subgraph ENV["Container Apps environment, internal, zone redundant"]
    API["catalogue-api<br/>min 2 replicas, HTTP scaling"]
    WRK["order-worker<br/>0 to 30 replicas, queue scaling"]
    JOB["nightly-report job<br/>scheduled job"]
  end
  ACR["Azure Container Registry"] --> ENV
  SB["Service Bus"] --> WRK
  WRK --> ST["Azure SQL Database"]
  API --> KV["Key Vault"]
  ENV --> LA["Log Analytics"]
```

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Environment type | A workload-profiles environment, with Consumption and Dedicated profiles as needed | You can mix apps that scale to zero with apps on reserved capacity in one environment. |
| Networking | Your own VNet. For public apps, an internal environment behind Front Door or Application Gateway | You choose the network and zone settings when you create the environment. |
| Zones | Zone redundancy on (needs your own VNet) | Losing one zone should not take away every replica. |
| Replicas | `minReplicas` of 2 or more for APIs that users call, 0 for queue workers | No slow starts where users wait. Money saved where nobody waits. |
| Scale rules | Number of requests at the same time for APIs. KEDA rules (Service Bus, Event Hubs, Storage queue) for workers. Always set `maxReplicas` | A limit on scaling protects the database behind the app. |
| Identity | A user-assigned managed identity to download from ACR (the registry) and to reach data. KEDA scale rules use managed identity where supported | No registry passwords or connection strings in secrets. |
| Releases | Multiple-revision mode with traffic splitting for a canary (a small test group). Single-revision mode for simple workers | Safe rollouts and instant rollback. |
| GPUs | Serverless GPU on Consumption GPU profiles. Dedicated GPU profiles must be added when you create the environment | Plan your GPU needs early. |
| Observability | Log Analytics or Azure Monitor, with OpenTelemetry (an open standard for monitoring) from the app | Container logs and traces (request paths) are in one place. |
| Cost trap | Dedicated profiles are billed per machine, busy or not. A high `minReplicas` everywhere | Use Consumption for apps that are uneven or often idle. |

**Configure it (shape only):**

```bash
az containerapp env create -g rg-horizon-platform-prod-uks -n cae-horizon-prod-uks \
  --location uksouth --infrastructure-subnet-resource-id "$SUBNET_ID" \
  --internal-only true --zone-redundant --enable-workload-profiles \
  --logs-workspace-id "$LAW_ID" --logs-workspace-key "$LAW_KEY"

az containerapp create -g rg-horizon-platform-prod-uks -n catalogue-api \
  --environment cae-horizon-prod-uks --image crhorizonproduks.azurecr.io/catalogue-api:1.4.2 \
  --user-assigned "$UAMI_ID" --registry-server crhorizonproduks.azurecr.io --registry-identity "$UAMI_ID" \
  --ingress internal --target-port 8080 --min-replicas 2 --max-replicas 20 \
  --scale-rule-name http --scale-rule-http-concurrency 50
```

```bicep
resource worker 'Microsoft.App/containerApps@2025-01-01' = {   // shape only: check the current API version
  name: 'order-worker'
  location: 'uksouth'
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${uamiId}': {} } }
  properties: {
    environmentId: env.id
    workloadProfileName: 'Consumption'
    configuration: {
      activeRevisionsMode: 'Single'
      registries: [ { server: 'crhorizonproduks.azurecr.io', identity: uamiId } ]
    }
    template: {
      containers: [ { name: 'order-worker', image: 'crhorizonproduks.azurecr.io/order-worker:2.0.1',
        resources: { cpu: json('2.0'), memory: '4Gi' } } ]
      scale: {
        minReplicas: 0
        maxReplicas: 30
        rules: [ { name: 'queue', custom: { type: 'azure-servicebus',
          metadata: { queueName: 'orders', namespace: 'sb-horizon-shop-prod-uks', messageCount: '5' },
          identity: uamiId } } ]
      }
    }
  }
}
```

> 🔗 **Deep dive:** [Chapter 1 · Choosing and configuring Azure compute](#azs-compute) covers ACA settings. To learn what is inside, and when to move up to AKS, read [AKS vs Azure Container Apps](#k8s-aks-vs-aca/h-what-an-aca-environment-is-made-of). Tier 2 [Q38](#azs-interview-tier2) asks you to compare them directly.

**What great candidates add:**
- For batch work such as the nightly report, use ACA **jobs** (started by hand, on a schedule or by an event). They are better than an app that always runs.
- With scale to zero, the first request after a quiet time waits for a replica. That is fine for a background worker, but not for checkout.
- ACA does not give you `kubectl`, CRDs or DaemonSets (deeper Kubernetes features). If you need them, look at AKS.

**Red flags:**
- "ACA is only ACI (Azure Container Instances) with a nicer name." (ACI runs single container groups, with no built-in autoscaling or revisions.)
- No `maxReplicas` on an app driven by a queue.
- Saving the registry admin password as an app secret.

**Interviewer follow-up:** *Nisha wants to run a small open-weight model (a model you can download) for Horizon Insights on a GPU, but only in working hours. Is ACA a good fit?*

**Answer:** Yes, it fits uneven AI request load (inference) well. Serverless GPUs on a Consumption GPU profile scale to zero and bill per second. So nights and weekends cost nothing.

Check the model's cold start time, because loading the weights (the model files) onto the GPU can take a while. Keep the weights somewhere fast to load from. Think about a minimum of one replica in office hours.

Check that GPUs are available in your region before you promise anything.

**Interviewer follow-up:** *Why must you decide on zone redundancy and the VNet when you create the environment?*

**Answer:** These choices shape the infrastructure under the environment. Azure does not change a running environment from one shape to another. If you start with a public environment without zones, the fix later is a new environment and a new deployment.

That is why Ritu's standard says: from day one, every production environment is connected to a VNet and zone redundant.

---

## Networking

"We have a private endpoint, so it's private," says the candidate.

"And which address does your laptop get for the name?" asks Shweta.

"I haven't looked."

"Look there first."

### Q4. Explain VNets and network security groups. How would you lay out HorizonCloud's first production VNet?

> **The idea:** A VNet is your private network in Azure. An NSG is the filter that says which traffic may pass.

**Short answer:** A **virtual network (VNet)** is your own private range of IP addresses in an Azure region, split into **subnets** (smaller ranges). Resources in a VNet talk to each other privately. You connect VNets with peering (a direct link) or through a hub (a central network).

A **network security group (NSG)** is a filter that allows or blocks network traffic. It works on layers 3 and 4: source, destination, port and protocol. It is stateful (it remembers connections) and is attached to a subnet or a NIC (network card).

Rules are checked by **priority** (lowest number first). Every NSG has default rules. They allow traffic inside the VNet and from the Azure load balancer, and block all other incoming traffic. For production:

- plan an IP range (CIDR) for each spoke (branch network) that does not overlap any other;
- use one subnet for each tier or delegated service (a subnet handed to one Azure service);
- put an NSG on every subnet, using **service tags** and **application security groups**, not raw IPs;
- turn flow logs on;
- send outgoing traffic clearly through NAT Gateway or a firewall, because new subnets have no default outbound access since 31 March 2026.

**Full answer:**

A VNet is the **private phone network of an office building**. Subnets are floors. NSGs are the **receptionists on each floor** with a list: "deliveries from the post room are fine, nobody from the street goes to finance".

**HorizonCloud's month-1 story.** Amit created a VNet with the portal's default range `10.0.0.0/16` and one subnet, `default`, which held everything. In month 2, your first week, Ritu needed to peer it with Horizon Learn's VNet, which was also `10.0.0.0/16`.

Peering does not allow ranges that overlap, so one VNet had to be built again. That is why IP planning is a decision you cannot undo.

```mermaid
flowchart TB
  subgraph VNET["Virtual Network vnet-horizon-shop-prod-uks 10.41.0.0/20"]
    subgraph S1["snet-appgw 10.41.0.0/24"]
      AGW["Application Gateway"]
    end
    subgraph S2["snet-integration 10.41.1.0/26, delegated"]
      APP["App Service VNet integration"]
    end
    subgraph S3["snet-pe 10.41.8.0/24"]
      PE["Private Endpoint<br/>SQL, Key Vault, Storage"]
    end
    subgraph S4["snet-workers 10.41.10.0/24"]
      VM["Virtual Machines<br/>batch workers"]
    end
  end
  NAT["NAT Gateway"] --- S2
  NAT --- S4
  NSG["NSG per subnet<br/>service tags and ASGs"] -.- S4
```

**How NSG rules work:**

- Each rule has a priority from 100 to 4096. Azure checks rules in order and stops at the first match.
- NSGs are **stateful**: if incoming traffic is allowed, the reply is allowed automatically.
- The default rules (priority 65000 and above) allow traffic from VNet to VNet and health checks from Azure Load Balancer. They block all other incoming traffic. For outgoing traffic, they allow VNet and internet. But "internet allowed" in the NSG does not create a route to the internet. You now need NAT Gateway or another clear method for that.
- If there are NSGs on both the subnet and the NIC, traffic must pass **both**.
- **Service tags** (for example `AzureFrontDoor.Backend`, `Storage.UKSouth`, `AzureMonitor`) are groups of IPs that Microsoft keeps up to date. **Application security groups** (ASGs) let you write "web tier to data tier on port 1433" without listing IPs.

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Address space | A range from an IP plan that overlaps nothing, saved in one central place. A /20 per spoke: Shop `10.41.0.0/20`, Learn `10.42.0.0/20`, Insights `10.43.0.0/20`, hub `10.40.0.0/22` | Overlaps block peering and links to company networks (hybrid routing) for ever. |
| Subnets | One for each tier or delegated service (App Service integration, Container Apps, SQL MI, Private Endpoints), big enough to grow | Many services need their own subnet, which you cannot resize while it is in use. |
| NSGs | One per subnet. Block by default, allow by service tag or ASG, no "any to any" rules | Separates parts inside the spoke. |
| Logging | VNet flow logs (records of traffic) to a storage account, and Traffic Analytics | Proof for audits and for looking into incidents. Check the current docs for when NSG flow logs retire. |
| Outbound | Private subnets (`defaultOutboundAccess=false` is the default for new VNets). NAT Gateway or a hub firewall for outgoing traffic | Clear outgoing IPs that you can predict. |
| Hub | Peer to the platform hub for the shared firewall, DNS and links to company networks | Ritu's landing zone (standard Azure setup) keeps shared services in one place. |
| Cost trap | Peering between regions and outgoing data cost money. Traffic between zones is free since May 2024 | Keep services that talk a lot in the same region. |

**Configure it:**

```bash
az network vnet create -g rg-horizon-shop-prod-uks -n vnet-horizon-shop-prod-uks \
  --address-prefixes 10.41.0.0/20 --location uksouth

az network nsg create -g rg-horizon-shop-prod-uks -n nsg-horizon-workers-prod-uks
az network nsg rule create -g rg-horizon-shop-prod-uks --nsg-name nsg-horizon-workers-prod-uks \
  -n allow-app-to-sql --priority 200 --direction Outbound --access Allow --protocol Tcp \
  --source-asgs asg-workers --destination-address-prefixes 10.41.8.0/24 --destination-port-ranges 1433

az network vnet subnet create -g rg-horizon-shop-prod-uks --vnet-name vnet-horizon-shop-prod-uks \
  -n snet-workers --address-prefixes 10.41.10.0/24 \
  --network-security-group nsg-horizon-workers-prod-uks --default-outbound false
```

```bicep
resource vnet 'Microsoft.Network/virtualNetworks@2024-05-01' = {
  name: 'vnet-horizon-shop-prod-uks'
  location: 'uksouth'
  properties: {
    addressSpace: { addressPrefixes: [ '10.41.0.0/20' ] }
    subnets: [
      {
        name: 'snet-workers'
        properties: {
          addressPrefix: '10.41.10.0/24'
          defaultOutboundAccess: false
          networkSecurityGroup: { id: workersNsg.id }
          natGateway: { id: natGw.id }
        }
      }
    ]
  }
}
```

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). For CIDR planning (planning IP ranges) and NSGs in a hub-and-spoke design, read two pages. (Hub-and-spoke is one central network joined to many others.) They are [Azure: NSGs and ASGs](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke) and [CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo).

**What great candidates add:**
- An NSG filters only by IP and port. It cannot filter by URL or FQDN (full server name). Azure Firewall does that job (Tier 2, Q21).
- Azure keeps five IP addresses in every subnet for itself. So a /29 gives you three usable addresses, not eight.
- In Network Watcher, **Effective security rules** and **IP flow verify** show which rule really allowed or blocked a packet. Use them before you guess.

**Red flags:**
- "We will use `10.0.0.0/16` and fix it later."
- One very large subnet for everything, with no NSG.
- Thinking that an NSG outbound "allow internet" rule gives a VM internet access in a new subnet.

**Interviewer follow-up:** *A new VM in a brand new subnet cannot reach a public package store. But the NSG allows all outgoing traffic. Why?*

**Answer:** Since 31 March 2026, new VNets create private subnets by default. So VMs do not get a hidden public IP for outgoing traffic. The NSG allows the traffic, but there is no route out.

Add a NAT Gateway to the subnet. Other choices are a route through a hub firewall or a load balancer outbound rule. You can also give the VM its own public IP, but that is the worst choice.

**Interviewer follow-up:** *Why use application security groups in NSG rules, and not IP ranges?*

**Answer:** ASGs group NICs (network cards) by role, such as "workers" or "web". So the rules show what you mean. They keep working when VMs are added or change IP.

Rules based on IPs slowly become wrong. Someone adds a VM in a new range. Then it is blocked, or someone makes the rule as wide as `/16`.

---

### Q5. What is a Private Endpoint, and what do you have to configure for it to actually work?

> **The idea:** A private endpoint gives a managed service a private address in your network. Names must also point to that address.

**Short answer:** A **Private Endpoint** is a network card with a **private IP in your subnet**. It connects to one specific PaaS (managed service) resource over **Azure Private Link**. Examples are an Azure SQL server, the blob service of a storage account, or a Key Vault.

Traffic stays on the Microsoft network. Then you can **turn off public network access** on the resource. Three things must be correct:

- the **endpoint**: the right sub-resource (the part of the service), such as `blob` or `sqlServer`;
- **DNS** (the system that turns names into IPs): use a `privatelink.*` private DNS zone. Link it to every VNet that looks up the name. A DNS zone group fills it;
- the **resource's own firewall**: public access off, but only after private name lookup works everywhere.

**Full answer:**

A PaaS service normally has a **front door on the main street** (a public endpoint). A Private Endpoint builds a **private corridor** from your office straight into the back room of the service.

Everyone still uses the same street address. So the **receptionist (DNS)** must send your staff to the corridor and not out to the street.

**HorizonCloud's month-2 story.** Shweta told Amit to put the Horizon Shop database behind a Private Endpoint. He did the right things in the wrong order. First he set "Public network access: Disabled".

Then he created the endpoint. The storefront kept working, because the Shop spoke network was already linked to the `privatelink.database.windows.net` zone. But the month-end report job in the Milton Keynes warehouse centre failed.

The company's own DNS server there (on-premises) still turned `sql-horizon-shop-prod-uks.database.windows.net` into the **public** IP. So the job used the front door, which was now locked. The reports failed until someone added a conditional forwarder (a DNS rule for one domain).

It sent `database.windows.net` to the inbound endpoint of the DNS Private Resolver in the hub, `10.40.3.4`. A VNet has it easier. One link to the zone is enough:

```mermaid
sequenceDiagram
  participant App as App Service in the spoke VNet
  participant DNS as Azure DNS 168.63.129.16
  participant Zone as privatelink.database.windows.net zone
  participant PE as Private Endpoint 10.41.8.4
  participant SQL as Azure SQL logical server
  App->>DNS: Resolve sql-horizon-shop-prod-uks.database.windows.net
  DNS-->>App: CNAME to sql-horizon-shop-prod-uks.privatelink.database.windows.net
  DNS->>Zone: Is this zone linked to the asking VNet
  Zone-->>DNS: A record 10.41.8.4
  DNS-->>App: 10.41.8.4
  App->>PE: TLS to 10.41.8.4 port 1433, SNI is the public name
  PE->>SQL: Private Link connection
  SQL-->>App: Login succeeds with Entra token
```

**The pieces:**

| Piece | What it does | Common mistake |
|---|---|---|
| **Private Endpoint** | A NIC in your subnet, linked to one resource and one sub-resource (`blob`, `dfs`, `vault`, `sqlServer`) | Creating a `blob` endpoint and expecting ADLS Gen2 (`dfs`) calls to work too. |
| **Private DNS zone** | `privatelink.blob.core.windows.net`, `privatelink.database.windows.net` and so on | The zone is not linked to the VNet where the client is. |
| **DNS zone group** | Tells the endpoint to write and update its A record (name-to-IP entry) in the zone | A records made by hand, which become wrong when the endpoint is created again. |
| **Public network access** | Turned off on the resource | Turning it off before every client gets the private IP. |
| **Network policies** | The subnet setting `privateEndpointNetworkPolicies` (Disabled by default. It can turn on NSG and route table support) | Expecting an NSG to filter endpoint traffic while the policies are disabled. |

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Subnet | A separate `snet-pe` subnet in each spoke. Turn network policies on if you need NSGs or UDRs (your own routes) for endpoint traffic | Endpoints stay together and you can control them. |
| DNS | Central `privatelink.*` zones in the platform hub, linked to every VNet (or looked up through the hub's DNS Private Resolver) | Every client gets the same answer, on-premises too. |
| Automation | Azure Policy `deployIfNotExists` to create DNS zone groups automatically | Developers cannot forget the DNS step. |
| Resource | `publicNetworkAccess: Disabled`, after you have checked that private lookup works | The order matters. |
| Routing | If you force traffic through a firewall, the UDR address range must be at least as wide as the VNet range to replace the endpoint's /32 route. `0.0.0.0/0` does not replace it | If not, endpoint traffic goes around the firewall and nobody notices. |
| Cost trap | You pay for each endpoint and for the data through it. You need one endpoint for each sub-resource | In the design, count the endpoints for each environment. |

**Configure it:**

```bash
az network private-endpoint create -g rg-horizon-shop-prod-uks -n pe-sql-horizon-shop-prod-uks \
  --vnet-name vnet-horizon-shop-prod-uks --subnet snet-pe \
  --private-connection-resource-id "$SQL_SERVER_ID" --group-id sqlServer \
  --connection-name sql-horizon-shop

az network private-endpoint dns-zone-group create -g rg-horizon-shop-prod-uks \
  --endpoint-name pe-sql-horizon-shop-prod-uks -n default \
  --private-dns-zone "$HUB_SQL_ZONE_ID" --zone-name sql

# Only after nslookup from every client returns a 10.x address:
az sql server update -g rg-horizon-shop-prod-uks -n sql-horizon-shop-prod-uks --enable-public-network false
```

```bicep
resource pe 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: 'pe-sql-horizon-shop-prod-uks'
  location: 'uksouth'
  properties: {
    subnet: { id: peSubnetId }
    privateLinkServiceConnections: [ {
      name: 'sql-horizon-shop'
      properties: { privateLinkServiceId: sqlServer.id, groupIds: [ 'sqlServer' ] }
    } ]
  }
}

resource zoneGroup 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: pe
  name: 'default'
  properties: { privateDnsZoneConfigs: [ { name: 'sql', properties: { privateDnsZoneId: hubSqlZoneId } } ] }
}
```

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). This covers the DNS problem, the CNAME (name alias) chain and lookup through the hub. See [Azure: the privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) and [disabling public network access the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round). Tier 2 [Q19](#azs-interview-tier2) explains hybrid DNS (cloud plus on-premises) in more detail.

**What great candidates add:**
- A **service endpoint** is a different thing. The service keeps its public IP, but the service firewall can trust a subnet. It is simpler and free. But it gives no private IP and does not work from on-premises. It also does not stop data going to the storage account of *another* customer.
- Clients must keep using the **public host name**. If they connect to the private IP or the `privatelink` name directly, TLS certificate checks fail.
- Every time, the first test is `nslookup` (a name lookup command) from inside the client's VNet.

**Red flags:**
- "We created the Private Endpoint, so it is private." (Without DNS and with public access still on, nothing has changed.)
- Editing A records in a private zone by hand.
- One `privatelink` zone in each spoke, each giving different answers.

**Interviewer follow-up:** *Why does the client still connect to the public host name, not the private IP?*

**Answer:** The server's TLS certificate is made for the public name (for example `*.database.windows.net`). Some services also use the host name to route the request, from SNI (the name sent in TLS) or the HTTP host header.

The CNAME chain lets the public name point to the private IP inside your network. TLS still checks the public name.

**Interviewer follow-up:** *Horizon Learn's VNet in West Europe has its own `privatelink.blob.core.windows.net` zone, separate from the hub's zone. What breaks?*

**Answer:** A VNet only sees the zones linked to it. A linked zone with the same name hides the other zone. So from Horizon Learn, a storage account whose record is in the hub zone gets its public IP.

If public access is off, those calls fail. Keep one central zone for each `privatelink` name and link it everywhere. Or look up all names through the hub.

---
## Storage and data

"Let's put everything in the cheapest tier," says the candidate.

"And when a student presses Play?" asks Ashok.

"Then they wait a little."

"A little is some hours."

### Q6. Explain the Blob Storage access tiers. How would you configure Horizon Learn's video storage?

> **The idea:** Tiers trade storage price against reading price. Data you rarely open can live in a cheaper tier, if you keep it long enough.

**Short answer:** Block blobs (files in Blob Storage) have four access tiers:

- **Hot** is for data you read often.
- **Cool** is cheaper to store and costs more to read. The minimum is **30 days**.
- **Cold** is cheaper again, with a **90-day** minimum.
- **Archive** is the cheapest and **offline**, with a **180-day** minimum. You must **rehydrate** a blob (copy or move it back to an online tier) before you can read it. This takes hours.

If you delete or move a blob before its minimum time, you pay an early deletion charge. For Horizon Learn, use:

- a StorageV2 account with Hot as the default;
- **lifecycle management** rules that move old lecture videos to Cool, then Cold, then Archive, based on last access;
- ZRS or GZRS redundancy (extra copies);
- shared key access and public blob access turned off;
- Private Endpoint, soft delete and versioning.

**Full answer:**

Hot is your **desk drawer**. Cool is the **cabinet down the hall**.

Cold is the **basement**. Archive is a **warehouse far away**. Each step is cheaper for keeping things, and slower or more expensive for getting them back.

The warehouse also charges you if you take a box back too soon.

**HorizonCloud's month-3 story.** Ashok, the FinOps (cloud cost) analyst, found that Horizon Learn's storage bill had doubled in one month. Everything was in Hot: every uploaded lecture, every converted video copy and every raw camera file.

This included raw uploads that the video converter had finished with in their first hour. A single clean-up was not the fix. The fix was a lifecycle policy, so that next year's videos would move between tiers automatically.

```mermaid
stateDiagram-v2
  [*] --> Hot: Upload
  Hot --> Cool: Not accessed for 30 days
  Cool --> Hot: Accessed again, if auto tier up is on
  Cool --> Cold: Not accessed for 90 days
  Cold --> Archive: Not accessed for 180 days, raw masters only
  Archive --> Hot: Rehydrate, takes hours
  Archive --> [*]: Delete after retention
```

| Tier | Online? | Minimum days | Use at HorizonCloud |
|---|---|---|---|
| **Hot** | Yes | None | Current course videos, small preview images, live uploads |
| **Cool** | Yes | 30 | Videos from last term, still watched sometimes |
| **Cold** | Yes | 90 | Closed courses, kept in case someone asks to join again |
| **Archive** | No, rehydrate first | 180 | Raw camera master files, kept for new edits or legal reasons |

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Account | StorageV2 (general-purpose v2), default tier Hot | Tiers work on block blobs in GPv2 accounts. |
| Redundancy | ZRS to survive problems inside one region. GZRS to also get a copy in another region. Archive does not support ZRS, GZRS or RA-GZRS. So an account whose rules move data to Archive, like Learn's, uses GRS | Choose copies based on what you could lose. |
| Lifecycle | Rules for each name prefix, based on last access time (turn on access tracking) or last change time | Moves and deletes data automatically. |
| Security | `allowSharedKeyAccess: false`, `allowBlobPublicAccess: false`, minimum TLS 1.2, Entra RBAC (access by role: Storage Blob Data Reader or Contributor) | No account keys and no open containers. |
| Network | Private Endpoint for `blob` (and `dfs` if you use ADLS Gen2). Public access off, or limited to Front Door | Users get videos through Front Door, not straight from storage. |
| Protection | Blob soft delete (deleted items can be restored), container soft delete, versioning, point-in-time restore where needed | You can recover from a delete or overwrite by mistake. |
| Cost trap | Early deletion charges, when a rule moves data to Cool or Archive and then a job deletes it. Also the cost to rehydrate and read from Archive | Work out how often data is read before you choose a tier. |

**Configure it:**

```bash
az storage account create -g rg-horizon-learn-prod-uks -n sthorizonlearnproduks \
  --kind StorageV2 --sku Standard_GRS --access-tier Hot --min-tls-version TLS1_2 \
  --allow-blob-public-access false --allow-shared-key-access false --public-network-access Disabled

az storage account blob-service-properties update -g rg-horizon-learn-prod-uks \
  --account-name sthorizonlearnproduks --enable-last-access-tracking true \
  --enable-delete-retention true --delete-retention-days 14 --enable-versioning true

az storage account management-policy create -g rg-horizon-learn-prod-uks \
  --account-name sthorizonlearnproduks --policy @lifecycle.json
```

```bicep
resource lifecycle 'Microsoft.Storage/storageAccounts/managementPolicies@2023-05-01' = {
  name: 'default'
  parent: learnStorage
  properties: { policy: { rules: [ {
    name: 'tier-videos'
    enabled: true
    type: 'Lifecycle'
    definition: {
      filters: { blobTypes: [ 'blockBlob' ], prefixMatch: [ 'videos/' ] }
      actions: { baseBlob: {
        enableAutoTierToHotFromCool: true
        tierToCool: { daysAfterLastAccessTimeGreaterThan: 30 }
        tierToCold: { daysAfterLastAccessTimeGreaterThan: 90 }
        tierToArchive: { daysAfterLastAccessTimeGreaterThan: 365 }   // raw masters prefix only in practice
      } }
    }
  } ] } }
}
```

> 🔗 **Deep dive:** [Chapter 3 · Storage accounts and managed disks](#azs-storage). Redundancy options are compared in [Azure: zones, BCDR and composite SLAs](#az-bcdr).

**What great candidates add:**
- Archive rehydration has a standard priority and a high priority. Neither is instant. Check the current docs for the times. Never put anything in Archive that a user might click on.
- Lifecycle rules run on a schedule (about once a day), not at once.
- Small blobs can cost more in Cool or Archive than in Hot. This is because you pay per operation, and each blob has extra stored details (metadata).

**Red flags:**
- "Put everything in Archive, it is the cheapest."
- Moving data to Cool and deleting it one week later.
- Leaving shared key access on "because a tool needs it", without finding out which tool.

**Interviewer follow-up:** *A student asks to watch a course again, but it is in Archive. What happens?*

**Answer:** You cannot play the video until you rehydrate it to an online tier. That takes hours. So content for users should go no lower than Cold.

Only raw master files go to Archive. If a closed course must be restored on request, show a "being restored" message. Then copy the blob to Hot with high priority rehydration.

**Interviewer follow-up:** *Why does the lifecycle rule use last access time and not creation time?*

**Answer:** A video uploaded two years ago may still be the most popular course. A rule based on creation time would move it to Cool, and then every read costs more. Last access tracking moves only the videos that nobody watches. And `enableAutoTierToHotFromCool` brings a video back when it becomes popular again.

---

### Q7. Explain the Azure SQL Database purchasing models and service tiers. What would you choose for Horizon Shop's orders database?

> **The idea:** The purchasing model decides how you buy power for the database. One model mixes resources into a single number, and one lets you choose them.

**Short answer:** There are two purchasing models.

- **DTU** puts CPU, memory and IO (disk reads and writes) into one number (Basic, Standard, Premium).
- **vCore** (virtual processor cores) is the one Microsoft recommends. You choose compute and storage separately. You can use Azure Hybrid Benefit (reuse licences you own) and reservations, and you pick a tier.

The vCore tiers are **General Purpose** (storage on a separate system, the default) and **Business Critical** (fast local SSD disks, a built-in copy you can read, lowest delay). The third is **Hyperscale** (storage spread over page servers and a log service, fast to scale, up to 30 named replicas).

Compute can be **provisioned** (fixed size) or **serverless** (scales by itself, and on some tiers pauses itself). For Horizon Shop's orders, use vCore, **Business Critical or Hyperscale** with zone redundancy. Also use Entra-only login, Private Endpoint and a failover group (automatic switch to a copy) to West Europe.

**Full answer:**

DTU is a **set meal**: one price, one size, no changes. vCore is **ordering from the menu**: you choose the main dish (compute), the side dish (storage) and how fast it is served (tier).

**HorizonCloud's month-5 story.** Amit created the orders database on DTU Standard S3, because it was the first option in the portal. During a sale, the database reached 100% DTU. But nobody could tell whether the limit was CPU, log writes or reads.

Ritu moved it to vCore, where she could see each one separately. The limit was the speed of writing the log. So the fix was a tier with faster log storage, not only more CPU.

| Tier (vCore) | Storage | HA design | Best for |
|---|---|---|---|
| **General Purpose** | Remote storage | If compute fails, a new node takes over | Most business apps, good value |
| **Business Critical** | Local SSD | Several replicas, one you can read | OLTP (many small live transactions) that needs low delay, heavy log writes |
| **Hyperscale** | Page servers, log service, Azure Storage | Compute keeps no data (stateless), HA (standby) replicas and named replicas | Large or fast-growing databases, adding copies for reads |

```mermaid
flowchart LR
  APP["Azure App Service<br/>Horizon Shop API"] --> PE["Private Endpoint"]
  PE --> P["Azure SQL Database<br/>primary, UK South"]
  P --> R1["HA replica<br/>other zone"]
  P --> NR["Named replica<br/>reporting"]
  P -.->|"failover group, async"| S["Azure SQL Database<br/>secondary, West Europe"]
  P --> LAW["Log Analytics<br/>auditing"]
```

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Model and tier | vCore. General Purpose for most apps, Business Critical or Hyperscale for the busy OLTP path. Serverless for uneven or development databases | You can see and tune CPU, memory and IO separately. |
| Zones | Zone redundancy on | The database survives the loss of one datacentre in the region. |
| Geo-DR (recovery in another region) | A failover group to the paired or chosen second region. Put the listener endpoint (the group's own address) in the connection string | You can switch regions, planned or unplanned, without changing connection strings. |
| Authentication | Microsoft Entra-only login. Apps connect with managed identity as contained users (users stored in the database) | No SQL passwords that can leak. |
| Network | Private Endpoint, public network access off | Nobody can reach the database from the internet. |
| Protection | TDE (encryption of stored data, on by default, with your own key if required), auditing to Log Analytics, Defender for SQL | You get encryption, proof for audits and threat detection. |
| Backups | Choose the point-in-time restore period on purpose. Use long-term retention for compliance (legal rules) | The defaults may not match your recovery policy. |
| Cost trap | Business Critical where General Purpose is enough. Forgetting that Hyperscale cannot go back to DTU | Test the tier with real load before you decide. |

**Configure it (shape only):**

```bash
az sql server create -g rg-horizon-shop-prod-uks -n sql-horizon-shop-prod-uks -l uksouth \
  --enable-ad-only-auth --external-admin-principal-type Group \
  --external-admin-name sg-horizon-sql-admins --external-admin-sid "$GROUP_OBJECT_ID"

az sql db create -g rg-horizon-shop-prod-uks -s sql-horizon-shop-prod-uks -n sqldb-horizon-orders \
  --edition Hyperscale --family Gen5 --capacity 8 --zone-redundant true --ha-replicas 1

az sql failover-group create -g rg-horizon-shop-prod-uks -s sql-horizon-shop-prod-uks \
  -n fog-horizon-shop --partner-server sql-horizon-shop-prod-weu --add-db sqldb-horizon-orders \
  --failover-policy Manual
```

```bicep
resource orders 'Microsoft.Sql/servers/databases@2023-08-01' = {
  parent: sqlServer
  name: 'sqldb-horizon-orders'
  location: 'uksouth'
  sku: { name: 'HS_Gen5', tier: 'Hyperscale', family: 'Gen5', capacity: 8 }
  properties: { zoneRedundant: true, highAvailabilityReplicaCount: 1, requestedBackupStorageRedundancy: 'Zone' }
}
```

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). Tier 2 [Q25](#azs-interview-tier2) compares SQL Database, Managed Instance and SQL Server on a VM. To learn how the database works inside, start with the [Databases track](#db-story).

**What great candidates add:**
- Optimized locking is always on in Azure SQL Database. It needs RCSI (readers see the last saved version and are not blocked), which is also on by default. So blocking works differently from an on-premises SQL Server.
- Hyperscale compute keeps almost no data (stateless), so scaling up is fast. Named replicas give reports their own read capacity and do not touch the primary (main copy).
- **Elastic pools** share vCores across many small databases. This suits one database per customer (tenant).

**Red flags:**
- "DTU and vCore are the same, with different names."
- SQL login with one shared admin password in app settings.
- A failover group where the app connection string uses the server name, not the listener.

**Interviewer follow-up:** *When would you choose serverless compute?*

**Answer:** For databases that are often idle or very uneven: development and test, internal tools, or a report database used in office hours. Serverless scales vCores between a minimum and a maximum, and bills for each second of use.

For a busy, steady OLTP database, provisioned compute is cheaper and has no delay while scaling. Auto-pause adds a wait on the first connection after a pause. So do not use it where users are waiting.

**Interviewer follow-up:** *What is the difference between zone redundancy and a failover group?*

**Answer:** Zone redundancy keeps copies in different availability zones of **one region**. Copying is synchronous (at the same time) and failover is automatic. So users hardly notice the loss of a zone.

A failover group copies **later (asynchronously) to another region**. So a disaster in a whole region can lose the last few seconds of writes (the RPO, data you can lose, is not zero). Usually you want both.

---

### Q8. What are the basics of Azure Cosmos DB, and how would you configure Horizon Insights' learner activity and chat store?

> **The idea:** Cosmos DB spreads items by a partition key. A good key spreads the work evenly, and you can't think of it as an afterthought.

**Short answer:** Azure Cosmos DB is a NoSQL (not table-based) database. It can spread data around the world and supports several data models. You store JSON items in **containers**, split by a **partition key** (the field that decides where an item goes).

You pay for speed in **request units (RU/s)**, either **provisioned** (manual or autoscale) or **serverless**. Limits to remember:

- a **logical partition** (all items with one key value) holds up to 20 GB and in practice 10,000 RU/s;
- a **physical partition** (a real server slice) serves up to 10,000 RU/s and 50 GB.

There are **five consistency levels** (how fresh reads are): Strong, Bounded staleness, Session (the default), Consistent prefix and Eventual. For the learner activity and chat history of the Horizon Insights assistant, use:

- a hierarchical key (more than one level) of `/tenantId` then `/learnerId`;
- autoscale throughput and Session consistency;
- zone redundancy, UK South and West Europe, with writes in several regions;
- continuous backup;
- Entra RBAC with local (key) login turned off, and Private Endpoint.

**Full answer:**

Cosmos DB is a **warehouse with numbered aisles**. The partition key decides which aisle each box goes to. If every box goes to aisle 7, then aisle 7 is blocked and the other aisles stay empty. It does not matter how many staff (RUs) you pay for.

**HorizonCloud's month-5 story.** The first design of the Insights assistant's store used `/tenantId` as the partition key for learner activity and chat history. It seemed to make sense, because most reports are for one business customer.

In the design review, Ritu pointed at the largest customer. It has 40,000 learners. That is enough history to pass the 20 GB limit of a logical partition.

It is also enough writers to make one partition hot (overloaded, with HTTP 429 "too many requests"). Meanwhile the rest of the container's RU/s would sit unused. The store went live with a hierarchical key, `/tenantId` then `/learnerId`.

Writes spread across many partitions. "This learner's recent history" reads only one partition. A report for one tenant touches only that tenant's partitions.

```mermaid
flowchart TB
  subgraph Bad["Partition key /tenantId"]
    C1["Largest tenant<br/>40,000 learners, hot"]
    C2["Tenant B<br/>quiet"]
    C3["Consumer tenant<br/>quiet"]
  end
  subgraph Good["Partition key /tenantId then /learnerId"]
    U1["Largest tenant<br/>learners A to F"]
    U2["Largest tenant<br/>learners G to Z"]
    U3["Other tenants"]
  end
  Bad -->|"re-partition"| Good
```

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Partition key | Many different values, and matches the main query filter. Use hierarchical keys (up to 3 levels, set when you create it) for data of many tenants | Spreads load, and each query stays in one partition. "Change partition keys" is GA (June 2026), but it moves data, so choose well. |
| Throughput | Autoscale for changing load. Serverless for small or uneven development work. Burst capacity and priority-based execution on provisioned throughput | Match the billing to the shape of your traffic. |
| Consistency | Session (the default), so users can read their own writes | Stronger levels cost more RUs and add delay. |
| Regions | Zone redundancy. A second region for reads and failover. Writes in several regions only if your design handles conflicts | Better availability, and data close to users. |
| Backup | Continuous backup (also needed for the "all versions and deletes" change feed, a list of all changes) | You can restore to any point in time. |
| Identity | Entra data-plane RBAC, `disableLocalAuth: true` | No primary keys in app settings. |
| Network | Private Endpoint, public access off | The same pattern as SQL and Storage. |
| Indexing | Your own indexing policy that leaves out paths you never search | Every indexed path costs RUs on each write. |
| Cost trap | High fixed RU/s left on after a launch, queries across partitions, indexing everything | Autoscale and good query design control the cost. |

**Configure it:**

```bash
az cosmosdb create -g rg-horizon-insights-prod-uks -n cosmos-horizon-insights-prod \
  --locations regionName=uksouth failoverPriority=0 isZoneRedundant=true \
  --locations regionName=westeurope failoverPriority=1 isZoneRedundant=true \
  --enable-multiple-write-locations true \
  --default-consistency-level Session --backup-policy-type Continuous \
  --disable-local-auth true --public-network-access Disabled

# Hierarchical partition key: shape only, check the current CLI
az cosmosdb sql container create -g rg-horizon-insights-prod-uks -a cosmos-horizon-insights-prod \
  -d insights -n history --partition-key-path "/tenantId" "/learnerId" \
  --partition-key-kind MultiHash --partition-key-version 2 --max-throughput 20000
```

```bicep
resource history 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-11-15' = {
  parent: insightsDb
  name: 'history'
  properties: {
    resource: {
      id: 'history'
      partitionKey: { paths: [ '/tenantId', '/learnerId' ], kind: 'MultiHash', version: 2 }
      indexingPolicy: { indexingMode: 'consistent', excludedPaths: [ { path: '/rawEvents/*' } ] }
    }
    options: { autoscaleSettings: { maxThroughput: 20000 } }
  }
}
```

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). For partition design and the cost of RUs, see [Databases: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning). For consistency, see [Cosmos DB modelling and consistency](#db-cosmos-modeling).

**What great candidates add:**
- The RU cost depends on item size, indexing and the shape of the query. The cheapest action is a point read: one 1 KB item by ID and partition key. For all other requests, check the `x-ms-request-charge` header.
- Vector search (search by meaning) with DiskANN, full-text (BM25) and hybrid search are GA in Cosmos DB for NoSQL. So it can be the vector store for small and medium RAG (AI answers using your own documents) work.
- A 429 is not an outage, because the SDK (client library) tries again. Many 429s over a long time mean a hot partition or too little throughput.

**Red flags:**
- Using a partition key with very few values, such as `/country` or `/status`.
- "Strong consistency everywhere, to be safe."
- Using the primary key in a connection string in 2026.

**Interviewer follow-up:** *How would you find a hot partition?*

**Answer:** In Azure Monitor, look at normalised RU use for each partition key range. If one range is near 100% and the others are low, that is a hot partition. The diagnostic logs (`PartitionKeyStatistics`, `PartitionKeyRUConsumption`) show which key values use the most storage and RUs.

**Interviewer follow-up:** *Serverless or autoscale for the production Insights activity store?*

**Answer:** Autoscale. Serverless suits low, uneven traffic. But it does not support burst capacity or priority-based execution, and it is made for accounts in one region (check the current docs for its limits).

Learner activity and chat have steady load in the day, with peaks, across two write regions. Autoscale is made for exactly this. It scales between 10% and 100% of the maximum.

---

## Integration

Before you compare two queues, ask what a lost message costs. For example, a lost preview picture is made again, and nobody notices. A lost payment message is a customer on the phone.

### Q9. Service Bus or Queue Storage? When would you use each at HorizonCloud?

> **The idea:** Both hold messages until something processes them. The choice depends on how much the business cares about each message.

**Short answer:** **Queue Storage** is a simple, cheap and very large queue inside a storage account. Messages are small (64 KB, check the current docs). Each message is delivered at least once.

There is no guaranteed order, no dead-letter queue and no topics. **Service Bus** is a message broker (a service that passes messages between apps) for business use. It has:

- queues, and **topics with subscriptions** (one message to many receivers);
- **sessions** for processing in order;
- **dead-lettering** and **duplicate detection**;
- scheduled messages and transactions;
- larger messages (256 KB on Standard. On Premium, 1 MB by default and up to 100 MB per entity over AMQP, a messaging protocol).

Use Queue Storage for simple background jobs where order and extra features do not matter. Use Service Bus for business commands like "order placed". There you need dead-letters, order, sending to many receivers or protection from duplicates.

**Full answer:**

Queue Storage is a **mail box on the wall**. Service Bus is a **post office**. It has signed delivery, a desk for returned post (dead-letter queue), sorting by customer (sessions) and mailing lists (topics).

**HorizonCloud's month-1 story.** Before you joined, Amit used a storage queue for Horizon Shop's "payment captured" messages. A new release of the receiving app made the visibility timeout (how long a taken message stays hidden) shorter.

At the same time, the payment provider was slow. So messages appeared again and a second receiver processed them again. 14 customers got two confirmation emails. Also, one badly formed message kept failing and coming back, and there was no dead-letter queue to catch it.

Payment events moved to Service Bus, with duplicate detection, sessions and `maxDeliveryCount` set to 10. Making small preview images stayed on Queue Storage, which is the right place for it.

| Need | Queue Storage | Service Bus |
|---|---|---|
| Simple queue for background work | Yes, cheapest | More than you need |
| Dead-letter queue | No, you must build it | Built in |
| FIFO (first in, first out) per customer or order | No | Sessions |
| Publish once, many subscribers | No | Topics and subscriptions |
| Duplicate detection | No | Yes, within a time window |
| Large messages | Small only | Standard 256 KB. Premium up to 100 MB over AMQP |
| Private networking | Storage Private Endpoint | Premium tier |

```mermaid
flowchart LR
  API["Azure App Service<br/>checkout"] --> T["Service Bus topic<br/>order-placed"]
  T --> S1["Subscription<br/>payments"]
  T --> S2["Subscription<br/>fulfilment"]
  T --> S3["Subscription<br/>email"]
  S1 --> DLQ["Dead-letter queue"]
  UP["Upload API"] --> Q["Storage Account queue<br/>thumbnails"]
  Q --> FN["Azure Functions<br/>thumbnailer"]
```

**Production configuration (Service Bus)**

| Area | Setting | Why |
|---|---|---|
| Tier | Premium for production (your own resources, Private Endpoint, larger messages, geo options). Standard for development | Steady delay times and private networking. |
| Identity | Entra RBAC (Azure Service Bus Data Sender and Receiver roles), local SAS (shared key) login off | No connection strings. |
| Network | Private Endpoint, public access off | The same as every data service. |
| Entities (queues and topics) | `maxDeliveryCount`, dead-lettering when a message expires, duplicate detection where senders retry, sessions only when you need order | Each feature has a cost. Turn on only what you need. |
| Protocol | AMQP through the current SDKs. SBMP (an old protocol) was retired on 30 September 2026 | Old WindowsAzure.ServiceBus clients that used SBMP stop working. |
| Alerts | Active message count, dead-letter count, age of the oldest message | If the DLQ (dead-letter queue) grows and there is no alert, nobody sees the problem. |
| Cost trap | Premium messaging units (units of capacity) left high after a peak | Change the number of messaging units with the load. |

**Configure it:**

```bash
az servicebus namespace create -g rg-horizon-shop-prod-uks -n sb-horizon-shop-prod-uks \
  --sku Premium --capacity 1 --disable-local-auth true --public-network-access Disabled

az servicebus topic create -g rg-horizon-shop-prod-uks --namespace-name sb-horizon-shop-prod-uks \
  -n order-placed --enable-duplicate-detection true --duplicate-detection-history-time-window PT10M

az servicebus topic subscription create -g rg-horizon-shop-prod-uks \
  --namespace-name sb-horizon-shop-prod-uks --topic-name order-placed -n payments \
  --max-delivery-count 10 --enable-dead-lettering-on-message-expiration true
```

```bicep
resource ns 'Microsoft.ServiceBus/namespaces@2024-01-01' = {
  name: 'sb-horizon-shop-prod-uks'
  location: 'uksouth'
  sku: { name: 'Premium', tier: 'Premium', capacity: 1 }
  properties: { disableLocalAuth: true, publicNetworkAccess: 'Disabled', minimumTlsVersion: '1.2' }
}
```

> 🔗 **Deep dive:** [Chapter 5 · Messaging, events, APIs and workflows](#azs-integration). For sessions, dead-lettering and delivery guarantees in detail, read [Messaging: Azure Service Bus](#messaging-service-bus). Tier 2 [Q28](#azs-interview-tier2) compares Service Bus, Event Grid and Event Hubs.

**What great candidates add:**
- Both deliver at least once. So receivers must be **idempotent** (safe to run twice) with either one. Duplicate detection only catches duplicates from the sender, inside its time window.
- The safe way to receive is Service Bus **peek-lock** (lock the message, do not delete it), then `Complete` after the work is saved. With `ReceiveAndDelete`, you lose messages if the receiver crashes.
- For messages bigger than the tier allows, use the **claim-check** pattern: put the content in Blob Storage and send only a link to it.

**Red flags:**
- "Service Bus delivers exactly once, so we do not need idempotency."
- Sessions on every queue "for order" when nothing needs order (sessions reduce work done in parallel).
- No alert on the dead-letter queue.

**Interviewer follow-up:** *Why might you still choose Queue Storage today?*

**Answer:** It is cheap and simple at very large volume, when you do not need dead-letters, order or many receivers. Examples are preview image jobs, filling a cache in advance, and tasks where a repeat does no harm.

It also lives in a storage account you already have, with the same Private Endpoint and RBAC setup.

**Interviewer follow-up:** *An old .NET Framework service stopped sending messages in October 2026. What do you check first?*

**Answer:** Check whether it uses the old `WindowsAzure.ServiceBus` client over SBMP, which was retired on 30 September 2026. Move it to `Azure.Messaging.ServiceBus` over AMQP. If firewalls block port 5671, use AMQP over WebSockets on port 443.

---

## Security and identity

"Where do we keep the password?" asks the candidate.

"Which password?" asks Shweta.

Q10 is about the secrets that you must keep. Q11 is about the ones that you don't need any more.

### Q10. How would you configure Key Vault for production at HorizonCloud, and what changed recently?

> **The idea:** Key Vault keeps secrets, keys and certificates. Production use means controlling who can reach them and making deletion recoverable.

**Short answer:** Key Vault stores **secrets** (such as passwords), **keys** (for encryption) and **certificates**. It controls access through Entra ID (Microsoft's login service). For production, use:

- the **Azure RBAC** permission model (access by role). It is now the default for new vaults created with control-plane API (management API) version 2026-02-01 or later;
- **soft delete** (deleted items can be restored, always on) and **purge protection** (nobody can delete them for good early) turned on;
- a **Private Endpoint** with public access off;
- one vault for each app in each environment;
- the smallest data-plane (data access) roles needed, for example **Key Vault Secrets User** for apps;
- diagnostic logs to Log Analytics, and Event Grid events when an item is close to expiry.

Use the **Premium** tier when keys must be protected by an HSM (a special security device) at FIPS 140-3 Level 3, a security standard. Or use **Managed HSM** for an HSM used only by you (single tenant). Preview versions of the control-plane API retire from **28 February 2027**. For the old stable versions Microsoft put the date off until further notice. Update old templates and tools anyway.

**Full answer:**

Key Vault is the **safe box room in a bank**. RBAC is the list at the door that says who can open which box.

Soft delete means the bank keeps emptied boxes for 90 days. Purge protection means that even the bank manager cannot destroy a box before that time ends.

**HorizonCloud's month-2 story.** Amit had one vault, `kv-hzn-shared-prod-uks`, shared by every app and every environment. It used access policies (the older permission model) that gave "Get, List, Set, Delete" on secrets to everyone. So development code could read the production secrets for payment partners.

Ritu split it into one vault for each app and environment, and changed to RBAC. Now access is one more role assignment, shown in the same place as every other permission.

```mermaid
flowchart LR
  subgraph Apps["Workloads"]
    APP["Azure App Service<br/>managed identity"]
    FN["Azure Functions<br/>managed identity"]
  end
  APP -->|"Key Vault Secrets User"| PE["Private Endpoint"]
  FN -->|"Key Vault Crypto User"| PE
  PE --> KV["Key Vault<br/>kv-horizon-shop-prod-uks"]
  KV --> LA["Log Analytics<br/>AuditEvent logs"]
  KV --> EG["Event Grid<br/>near expiry"]
  EG --> ROT["Rotation function"]
```

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Model | `enableRbacAuthorization: true` (the default for new vaults from API 2026-02-01) | One permission system. It supports PIM (temporary admin rights) and Conditional Access (extra login rules) on admin roles. |
| Scope | One vault for each app, environment and region | If something goes wrong, little is affected (small blast radius). RBAC at vault level stays simple. |
| Roles | Apps: Key Vault Secrets User or Crypto User. Pipelines: Secrets Officer on their own vault only. People: Key Vault Administrator through PIM | Everyone gets only the rights they need (least privilege). |
| Recovery | Soft delete (on by default), set how long to keep items (7 to 90 days), **purge protection on** | Stops a harmful or mistaken permanent delete. |
| Network | Private Endpoint, public network access off | Only your own network can read the data. |
| Tier | Standard for software keys. Premium for HSM-backed keys. Managed HSM for your own HSM and stricter compliance | Choose the key protection that your rules require. |
| Monitoring | Diagnostic settings that send `AuditEvent` to Log Analytics. Alerts when refused requests suddenly rise | Proof for audits and early warning. |
| Cost trap | You pay for every secret read, and some apps read on every request | Keep secrets in the app's memory (cache), or use App Service Key Vault references. |

**Configure it:**

```bash
az keyvault create -g rg-horizon-shop-prod-uks -n kv-horizon-shop-prod-uks -l uksouth \
  --enable-rbac-authorization true --enable-purge-protection true \
  --retention-days 90 --public-network-access Disabled

az role assignment create --assignee "$APP_PRINCIPAL_ID" --role "Key Vault Secrets User" \
  --scope "$(az keyvault show -n kv-horizon-shop-prod-uks --query id -o tsv)"
```

```bicep
resource kv 'Microsoft.KeyVault/vaults@2026-02-01' = {   // shape only: check the current API version
  name: 'kv-horizon-shop-prod-uks'
  location: 'uksouth'
  properties: {
    tenantId: tenant().tenantId
    sku: { family: 'A', name: 'standard' }
    enableRbacAuthorization: true
    enableSoftDelete: true
    softDeleteRetentionInDays: 90
    enablePurgeProtection: true
    publicNetworkAccess: 'Disabled'
  }
}
```

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). For the full Key Vault standard and the design for changing secrets regularly (rotation), see [Security: Key Vault for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist).

**What great candidates add:**
- The best secret is one you do not have. Before you store a connection string, ask if the target supports Entra login with a managed identity. SQL, Storage, Service Bus, Cosmos DB and Event Hubs all do.
- Once purge protection is on, you cannot turn it off. A vault name also stays reserved during the keep period. Choose names so that a new deployment does not clash with an old one.
- **Key Vault references** in App Service and Functions (`@Microsoft.KeyVault(SecretUri=...)`) get secrets with the app's identity and keep them up to date. So your code never talks to the vault directly.

**Red flags:**
- One shared vault for all environments.
- Access policies that give "all permissions" to a group of developers.
- Purge protection off "so we can clean up quickly".

**Interviewer follow-up:** *An old Bicep module creates vaults with an API version from 2023. Must you change it before 27 February 2027?*

**Answer:** Not by that day any more. It was the retirement date for all versions before 2026-02-01, but Microsoft put it off until further notice for the stable versions. Only preview versions retire, from 28 February 2027. I would still plan the update to 2026-02-01 or later, because the date can come back. Be careful: the newer API sets `enableRbacAuthorization` to true by default.

If the module used access policies and did not set this flag, the permission model of new vaults changes. So set the property yourself in both cases. Data-plane calls (reading secrets) are not affected.

**Interviewer follow-up:** *When would you choose Managed HSM and not Key Vault Premium?*

**Answer:** Both now protect keys in HSMs that passed FIPS 140-3 Level 3 checks. Choose Managed HSM when you need a **single-tenant** HSM group with its own security domain that you control. Also choose it for RBAC on single keys, or for more key operations per second.

This is usually for regulated encryption keys (customer-managed keys for many services). Key Vault Premium is shared (multi-tenant) and cheaper. It is fine for most HSM-backed keys.

---

### Q11. What is a managed identity, and how would HorizonCloud use system-assigned and user-assigned identities?

> **The idea:** A managed identity is an account that Azure looks after for your resource. There's no password for you to leak.

**Short answer:** A **managed identity** is a login for an Azure resource. Azure creates and manages it (in Entra ID it is a service principal, an app account). The resource gets tokens (short-lived proof of login) from a local address.

On VMs this is IMDS at `169.254.169.254`. App Service, Functions and Container Apps have an identity endpoint. So there is **no secret to store or change**. There are two kinds:

- a **system-assigned** identity belongs to one resource and is deleted with it;
- a **user-assigned** identity is a separate resource. You can attach it to several resources, create it before them, and use it with **federated identity credentials** (trust in a token from another system).

You give it data-plane roles (for example Storage Blob Data Reader). In code you use `ManagedIdentityCredential` or `DefaultAzureCredential`. HorizonCloud uses system-assigned for single apps. It uses user-assigned where several copies or a blue-green pair need the same access, or where permissions must exist before the resource.

**Full answer:**

A managed identity is a **staff card printed by the building**. You never type a password.

The card reader (Entra) trusts it because the building made it. A system-assigned card is destroyed when that employee leaves. A user-assigned card belongs to a job, like "night security", and you give it to whoever does the job.

**HorizonCloud's month-2 story.** Amit's apps used storage account keys and a SQL password saved in app settings. One key ended up in a public code example. Changing it broke three apps at once, because nobody knew which apps used it.

After the move to managed identities, there was nothing to leak and nothing to change. Every permission could be seen as a role assignment.

```mermaid
sequenceDiagram
  participant App as Horizon Shop API on App Service
  participant IdEP as Local identity endpoint
  participant Entra as Microsoft Entra ID
  participant SQL as Azure SQL Database
  App->>IdEP: Request token for database.windows.net
  IdEP->>Entra: Authenticate as the app identity
  Entra-->>IdEP: Access token
  IdEP-->>App: Access token, cached by the SDK
  App->>SQL: Connect with the token
  SQL->>SQL: Map token to the contained user and its roles
  SQL-->>App: Connected
```

**System-assigned vs user-assigned**

| Question | System-assigned | User-assigned |
|---|---|---|
| Lifetime | Tied to one resource | A separate resource |
| Shared by several resources | No | Yes |
| Exists before the resource | No | Yes, so you can give roles first |
| Federated identity credentials | No | Yes |
| Best for | One app with its own set of permissions | Scale sets, blue-green pairs, ACA apps, GitHub Actions and AKS workload identity |

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Choice | System-assigned by default. User-assigned where you need sharing, creating it in advance or federation | The setup stays simple. |
| Roles | Data-plane roles at the smallest level (one container, one queue, one vault) | Only the rights needed. |
| Code | In production, `ManagedIdentityCredential` with a clear client ID for user-assigned identities | `DefaultAzureCredential` tries several login sources and can pick the wrong one. |
| Data services | Turn off local login (keys, SAS, SQL logins) once identities work | If not, the old keys remain a hidden way in. |
| Governance (rules) | Azure Policy to report or block local login on Storage, Service Bus, Cosmos DB and others | Stops people going back to the old way. |
| Trap | Tokens are cached (often for many hours), so a removed role can still work until the token expires | Plan role removals. Do not expect access to stop at once. |

**Configure it:**

```bash
az identity create -g rg-horizon-shop-prod-uks -n id-horizon-storefront-prod-uks
az webapp identity assign -g rg-horizon-shop-prod-uks -n app-horizon-storefront-prod-uks \
  --identities "$(az identity show -g rg-horizon-shop-prod-uks -n id-horizon-storefront-prod-uks --query id -o tsv)"

az role assignment create --assignee-object-id "$UAMI_PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
  --role "Storage Blob Data Reader" --scope "$CONTAINER_SCOPE"
```

```csharp
// Production: be explicit about which identity to use
var credential = new ManagedIdentityCredential(
    ManagedIdentityId.FromUserAssignedClientId(builder.Configuration["AZURE_CLIENT_ID"]));
var blobs = new BlobServiceClient(new Uri("https://sthorizonshopproduks.blob.core.windows.net"), credential);
```

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). For how it all works, including token caching and federation, see [Security: system-assigned vs user-assigned](#sec-managed-identity/h-system-assigned-vs-user-assigned) and [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential).

**What great candidates add:**
- A managed identity can itself be a **federated identity credential** for another app registration (GA since May 2025). This removes the last client secrets when two Entra tenants (organisations) are involved.
- On a VM, the IMDS address requires the `Metadata: true` header and refuses requests with `X-Forwarded-For`. This is the built-in protection against SSRF (tricking a server into making requests) to steal tokens.
- For Azure SQL, the identity also needs a user inside the database (**contained database user**, `CREATE USER [name] FROM EXTERNAL PROVIDER`) and database roles. An Azure RBAC role alone is not enough.

**Red flags:**
- "A managed identity is only a service principal with a secret that Azure hides." (There is no secret that you can take out or leak.)
- Giving an app identity Contributor on the whole subscription "so that it works".
- Using `DefaultAzureCredential` in production without knowing which login it picked.

**Interviewer follow-up:** *Why would a blue-green pair use one user-assigned identity?*

**Answer:** Both colours need exactly the same permissions. With system-assigned identities, you must give every role twice and remember to clean up. With one user-assigned identity, you give the roles once, before either colour exists. A new colour works as soon as it starts.

**Interviewer follow-up:** *You removed an app's role on a storage account. Ten minutes later it can still read blobs. Is RBAC broken?*

**Answer:** No. The app has a cached access token from before the change, and the token works until it expires. Role changes also need a little time to reach everywhere.

If you must stop access urgently, block it another way too: network rules, turning off the identity, or restarting the app to clear the token cache. Also accept that token lifetime is part of your design for removing access.

---
## Operations and governance

"How do you find out that the shop is broken?" asks Vikram.

"A customer tells us," says the candidate.

"And before that?"

### Q12. What are the building blocks of Azure Monitor, and what's the minimum you'd set up for a new HorizonCloud app?

> **The idea:** Metrics tell you quickly that something changed. Logs help you find out why.

**Short answer:** Azure Monitor collects two main kinds of data. **Metrics** are small numbers over time. They are kept for a short time and are very good for fast alerts.

**Logs** are detailed records in a **Log Analytics workspace** (a log store), searched with KQL (its query language). **Application Insights** is the part for your app (requests, calls to other services, errors, traces). It now always uses a workspace (classic resources were retired in February 2024).

For new .NET, Node.js and Python apps, Microsoft now recommends the **Microsoft OpenTelemetry Distro** (a package based on the open standard for app monitoring). Java stays on the Azure Monitor OpenTelemetry Distro. The minimum for a new app is:

- a shared workspace for each environment;
- **diagnostic settings** (send this resource's logs) on every resource;
- Application Insights with OpenTelemetry;
- a few **alert rules** linked to **action groups** (who to tell);
- table plans (Analytics, Basic, Auxiliary / Lake) chosen to control cost.

**Full answer:**

Metrics are the **dials in your car**. Logs are the **black box recorder**. You look at the dials all the time. You open the recorder when something goes wrong.

**HorizonCloud's month-4 story.** Horizon Shop's checkout was broken for 40 minutes before a customer posted about it on Twitter. There were no alerts. Half the resources had no diagnostic settings, so the logs that could explain the problem did not exist.

Ritu's standard now says: no resource goes to production without diagnostic settings. Every app that users see has alerts for availability and failure rate.

```mermaid
flowchart LR
  APP["Azure App Service<br/>OpenTelemetry distro"] --> AI["Application Insights"]
  RES["Azure SQL Database, Key Vault,<br/>Service Bus"] -->|"diagnostic settings"| LAW["Log Analytics"]
  VM["Virtual Machines<br/>Azure Monitor Agent"] -->|"data collection rule"| LAW
  AI --> LAW
  LAW --> AL["Azure Monitor alerts"]
  RES -->|"platform metrics"| AL
  AL --> AG["Action group<br/>on-call and Teams"]
```

| Area | Setting | Why |
|---|---|---|
| Workspace | One Log Analytics workspace for each environment (or for each region, if data must stay there) | You can compare logs across services, and control access by resource (resource-context RBAC). |
| App telemetry (monitoring data) | Workspace-based Application Insights, Microsoft OpenTelemetry Distro, sampling (keeping only a share of the data) set correctly | One SDK that is not tied to one vendor. |
| Resource logs | Diagnostic settings on every resource, forced by Azure Policy | You cannot search logs later if you did not collect them. |
| Table plans | Analytics for tables you alert on. Basic or Auxiliary / Lake for large logs that you rarely search | If you move a table to Auxiliary / Lake, its alerts stop. You can change a table's plan only once a week. |
| Alerts | Metric alerts for fast signals, log search alerts for more detailed conditions, all sent to action groups | Someone must really be told. |
| Cost trap | Very detailed debug logs taken in at Analytics prices, with no daily limit or sampling | The amount of data taken in (ingestion) is the main cost. |

```bash
az monitor log-analytics workspace create -g rg-horizon-monitor-prod-uks -n log-horizon-prod-uks --retention-time 30
az monitor app-insights component create -g rg-horizon-shop-prod-uks -a appi-horizon-shop-prod-uks \
  -l uksouth --workspace "$LAW_ID"
az monitor diagnostic-settings create -n to-log --resource "$KV_ID" --workspace "$LAW_ID" \
  --logs '[{"categoryGroup":"audit","enabled":true}]' --metrics '[{"category":"AllMetrics","enabled":true}]'
```

> 🔗 **Deep dive:** [Chapter 7 · Observability, DevOps and developer platform services](#azs-observability-devops). For adding monitoring to code, SLOs (service quality targets) and KQL in detail, see the Observability and SRE track: [Azure Monitor](#sre-azure-monitor) and [KQL](#sre-kql).

**What great candidates add:**
- Sending **OTLP** (the OpenTelemetry data format) straight into Azure Monitor is GA. So an OpenTelemetry Collector can send directly to it.
- **Azure Monitor managed service for Prometheus** (a popular metrics tool) stores metrics in an Azure Monitor workspace for 18 months. This is a different resource from a Log Analytics workspace. It suits AKS and Container Apps.
- Alert on **problems that users feel** (failure rate, slowness, age of the queue), not on every jump in CPU.

**Red flags:**
- "Application Insights is enough. We do not need resource logs."
- Classic Application Insights or OpenCensus in new code.
- Hundreds of alerts that call nobody, or everybody.

**Interviewer follow-up:** *Ashok says the Log Analytics bill has doubled. Where do you look first?*

**Answer:** Look at the `Usage` table, grouped by `DataType`, to find which tables grew. Then find what writes to them. Usually it is very detailed app traces, container console output or a noisy diagnostic category.

Fix it with sampling, data collection rule transformations that drop useless data before it is taken in, and cheaper table plans for logs you rarely search.

**Interviewer follow-up:** *Metric alert or log search alert for "checkout failure rate above 2%"?*

**Answer:** Is the failure rate already a metric (Application Insights failed request metrics)? Then use a metric alert. It checks faster and costs less. Use a log search alert when you need logic that a metric cannot express. For example, leaving out test traffic or joining two tables.

---

### Q13. What is Azure App Configuration, and how does it fit alongside Key Vault?

> **The idea:** App Configuration holds settings and switches. Secrets stay in Key Vault, and the two work together.

**Short answer:** App Configuration is a managed, central store for **settings and feature flags** (switches that turn a feature on or off). Apps read key-values, with **labels** for environments or versions. They can refresh them while running, without a new deployment.

They check feature flags to release a feature step by step. Secrets stay in Key Vault. App Configuration holds **Key Vault references** (links), and the client reads the real secret with the app's identity.

The tiers are **Free, Developer, Standard and Premium**. Free and Developer have **no SLA** (no promised uptime). So production uses Standard or Premium, which also add Private Link, your own encryption keys, soft delete and geo-replication (copies in other regions). Every tier has feature flags and snapshots.

**Full answer:**

App Configuration is the **notice board** that everyone checks for today's rules. Key Vault is the **safe** next to it. The notice board can say "the payment partner's key is in safe box 12", but it never shows the key.

**HorizonCloud's month-9 story.** On a Friday two weeks before Black Friday, a new discount code feature in Horizon Shop's basket service went to everyone at once. It broke checkout for 7% of users. Going back needed a new deployment that took 40 minutes.

With App Configuration, the next release went out behind a feature flag to 5% of users, then 25%, then 100%. Turning it off took seconds.

```mermaid
flowchart LR
  APP["Azure App Service<br/>managed identity"] -->|"read and refresh"| AC["App Configuration<br/>Standard, Private Endpoint"]
  AC -->|"Key Vault reference"| KV["Key Vault"]
  APP -->|"resolve secret"| KV
  DEV["Pipeline"] -->|"import settings and flags"| AC
```

| Area | Setting | Why |
|---|---|---|
| Tier | Standard or Premium in production. Free or Developer for experiments (no SLA) | Only Standard and Premium have an SLA, Private Link, soft delete, CMK (customer-managed keys) and geo-replication. |
| Access | Entra RBAC (App Configuration Data Reader for apps), access keys off | No connection strings. |
| Network | Private Endpoint, public access off | The same as other data services. |
| Structure | A key prefix for each app, a label for each environment, snapshots (fixed copies) for release baselines | Reads are easy to predict and rollback is easy. |
| Refresh | A sentinel key (one key that signals "reload now"), with a sensible cache time | The app does not call the store too often, and never loads half an update. |
| Resilience | Geo-replication for apps in several regions. Soft delete and purge protection | A settings outage should not become an app outage. |
| Cost trap | Apps that check every key every few seconds | You pay per request, so refresh using the sentinel key. |

```bash
az appconfig create -g rg-horizon-platform-prod-uks -n appcs-horizon-prod-uks -l uksouth \
  --sku Standard --disable-local-auth true --enable-purge-protection true
az appconfig feature set -n appcs-horizon-prod-uks --feature NewCheckout --label prod
az appconfig kv set-keyvault -n appcs-horizon-prod-uks --key Shop:PaymentPartner:ApiKey --label prod \
  --secret-identifier "https://kv-horizon-shop-prod-uks.vault.azure.net/secrets/partner-api-key"
```

> 🔗 **Deep dive:** [Chapter 7 · Observability, DevOps and developer platform services](#azs-observability-devops) covers App Configuration with deployment practices. To use flags when releasing, see [Services: zero-downtime deployments](#services-deployments).

**What great candidates add:**
- Feature flags are temporary. Keep a list of them and delete them after the rollout. If not, they become permanent code paths that nobody tests.
- App Configuration can send change events to Event Grid. So apps can reload when something changes, and do not need to keep asking (polling).
- Make startup safe. If the store cannot be reached, the app should start with the last known or default values and write a clear log message.

**Red flags:**
- Putting secrets straight into App Configuration values.
- Free tier in production.
- Feature flags with no owner and no date to remove them.

**Interviewer follow-up:** *Why use a sentinel key for refresh?*

**Answer:** If an app reloads keys one at a time, it can read half of a change that belongs together (a new URL with an old timeout). With a sentinel, you update all the other keys first and the sentinel last. Apps watch only the sentinel. When it changes, they reload everything together.

**Interviewer follow-up:** *Why not put all settings in App Service app settings?*

**Answer:** App settings belong to one app, and you change them by deploying or restarting. App Configuration shares settings between many apps. It supports labels and snapshots, reloads while the app runs, and adds feature flags for chosen groups of users.

Use app settings for the few values needed at startup, such as the App Configuration address.

---

### Q14. What is Azure Policy, and how would you use it to keep HorizonCloud's standards enforced?

> **The idea:** A policy is a rule that Azure checks for you. Its effect decides whether it only reports, blocks or fixes.

**Short answer:** Azure Policy checks resources against **rules** (policy definitions). Rules are grouped into **initiatives** (sets of policies). You **assign** them to a management group (a folder of subscriptions), a subscription or a resource group.

Each rule has an **effect** (what it does). There are 11: `addToNetworkGroup`, `append`, `audit`, `auditIfNotExists`, `deny`, `denyAction`, `deployIfNotExists`, `disabled`, `manual`, `modify` and `mutate`. `deny` blocks deployments that break the rule, and `audit` reports them.

`deployIfNotExists` and `modify` fix them, using a managed identity and **remediation tasks** (repair jobs). HorizonCloud assigns initiatives at management group level. These are allowed regions (UK South and West Europe) and no public network access on data services. They also include diagnostic settings everywhere, local login off, and Private DNS zone groups for Private Endpoints.

**Full answer:**

Azure Policy is the **office for building rules**. RBAC decides *who* may build. Policy decides *what* may be built, no matter who builds it.

**HorizonCloud's month-3 story.** Ritu wrote a standard: "no public storage accounts". Two weeks later, Amit created one for a quick demo, because the portal still allowed it. A written standard that nothing enforces is only a suggestion. The next day the standard became a `deny` policy. Now the portal showed a clear error.

```mermaid
flowchart LR
  DEF["Policy definitions"] --> INIT["Initiative<br/>HorizonCloud baseline"]
  INIT --> ASG["Assignment at the<br/>landing zones management group"]
  ASG --> EVAL{"Resource created<br/>or changed"}
  EVAL -->|"deny"| BLOCK["Deployment blocked"]
  EVAL -->|"audit"| REP["Compliance report"]
  EVAL -->|"deployIfNotExists"| FIX["Remediation with<br/>managed identity"]
```

| Area | Setting | Why |
|---|---|---|
| Scope (where it applies) | Assign at management groups, and subscriptions inherit it | New subscriptions are covered automatically. |
| Rollout | Start with `audit`, check the results, then change to `deny` | Existing pipelines do not break on the first day. |
| Remediation | `deployIfNotExists` and `modify` assignments need a managed identity with the right roles. Run remediation tasks for existing resources | New resources are fixed automatically. Old ones need a task. |
| Exceptions | Policy **exemptions** with an end date and a reason | Exceptions are visible and have a time limit, so you do not turn policies off. |
| As code | Definitions and assignments in Bicep or Terraform, tested in a test (sandbox) management group | Policy is code, so treat it like code. |
| Trap | `deny` on a setting that some deployment tools do not send, which then blocks other deployments | Test with the real pipelines first. |

```bash
az policy assignment create -n deny-public-storage --display-name "Storage: no public network access" \
  --scope "/providers/Microsoft.Management/managementGroups/mg-horizon-landingzones" \
  --policy "$POLICY_DEFINITION_ID" --params '{"effect":{"value":"Deny"}}'

az policy state summarize --management-group mg-horizon-landingzones
```

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). For effects, the order of checks and deployment stacks, see [Azure: Policy, RBAC and deployment stacks](#az-governance-policy).

**What great candidates add:**
- The order of checks matters. First `disabled`, then `append` and `modify`, then `deny`, then `audit`. `auditIfNotExists` and `deployIfNotExists` run after the Azure service has finished successfully.
- **Azure Blueprints** retires on 31 January 2027, with limits added step by step during 2026. Template specs plus **deployment stacks** replace it. The deny settings of stacks protect the deployed resources.
- There is no effect called `addToNetworkSecurityGroup`. The real one is `addToNetworkGroup`, used by Azure Virtual Network Manager.

**Red flags:**
- "We will enforce standards through code review." (Changes in the portal and CLI skip the review.)
- Using `deny` straight in production without an audit period first.
- Turning a policy off, when you should create an exemption for one scope with an end date.

**Interviewer follow-up:** *A `deployIfNotExists` policy shows resources as not compliant, but never fixes them. Why?*

**Answer:** DINE (short for `deployIfNotExists`) fixes **new or changed** resources automatically. Existing resources need a **remediation task**. Also check that the assignment's managed identity has the roles that the deployment needs. For example, it needs Private DNS Zone Contributor on the hub zones. If not, the repair fails quietly.

**Interviewer follow-up:** *RBAC or Policy to stop people creating resources in East US?*

**Answer:** Policy, with an allowed locations rule. RBAC gives rights to do actions at a level. It cannot say "create, but only in these regions". Use both: RBAC for who may deploy, and Policy for what is allowed.

---

## Edge and caching

Both services here keep a copy, so that something behind them can rest. For example, 1,000 people open the same product picture. Without a copy, your server sends it 1,000 times.

### Q15. What is Azure Front Door, and how would you configure it in front of Horizon Shop?

> **The idea:** Front Door is one worldwide front entrance. It meets users close to home and sends them to a healthy server.

**Short answer:** Azure Front Door is Microsoft's **single worldwide entry point** for web traffic (layer 7, HTTP). It has sites around the world, called the edge. DNS sends each user to a nearby one (point of presence). There, Front Door:

- ends the TLS connection close to the user;
- keeps copies of static content (cache);
- applies a **web application firewall (WAF)**;
- sends the request to the healthiest, fastest **origin** (your backend server) in an origin group.

There are two current tiers. **Standard** has CDN (cached delivery), routing and your own WAF rules. **Premium** adds WAF rule sets managed by Microsoft, bot protection and **Private Link origins**. **Front Door (classic)** retires on 31 March 2027 and accepts no new profiles. For Horizon Shop, use:

- Premium;
- a WAF policy in prevention mode (it blocks), with the managed Default Rule Set (DRS 2.2 is GA on Front Door) and rate limits;
- origins in UK South and West Europe, reached through Private Link;
- caching rules for images and scripts.

**Full answer:**

Front Door is like **arrival halls in many international airports**. Visitors land at the nearest one and pass a security check (WAF). Then they go by the fastest open road (Microsoft's own network) to whichever city office (origin) is open.

**HorizonCloud's month-6 story.** Horizon Shop's EU customers had slow page loads. Also, a bot (automatic program) copied product prices every few seconds. Front Door Premium fixed both. It cached product images at the edge. A WAF rate limit rule and bot protection blocked the price copier's traffic before it reached App Service.

```mermaid
flowchart LR
  U["Shoppers in the UK and EU"] --> AFD["Azure Front Door<br/>Premium with WAF"]
  AFD -->|"Private Link, priority 1"| UKS["Azure App Service<br/>UK South"]
  AFD -->|"Private Link, priority 2"| WEU["Azure App Service<br/>West Europe"]
  AFD -->|"cached"| ST["Storage Account<br/>product images"]
```

| Area | Setting | Why |
|---|---|---|
| Tier | Premium for production apps with sensitive backends. Standard for simple static sites | Private Link origins and managed rule sets need Premium. |
| WAF | A trial in detection mode (only logs), then a policy in **prevention** mode. Managed DRS (2.2 is GA on Front Door), bot manager, rate limit rules | Blocks attacks at the edge. |
| Origin lock-down | Private Link origins with public access off. Or App Service access restrictions for the `AzureFrontDoor.Backend` service tag **plus** a check of the `X-Azure-FDID` header | Stops attackers from going around the WAF. |
| Health | Health checks (probes) on a light endpoint, with sensible sample sizes | Failover is fast and correct. |
| Caching | Cache rules for static paths, a chosen rule for query strings, compression on | Faster pages and less load on the backend. |
| TLS | Managed certificates, or your own in Key Vault. Minimum TLS 1.2 | No surprises when certificates need renewing. |
| Cost trap | Caching turned off for static files, or all WAF logs kept in full | Serving from cache is cheaper than calling the backend. |

```bash
az afd profile create -g rg-horizon-edge-prod -n afd-horizon-prod --sku Premium_AzureFrontDoor
az afd endpoint create -g rg-horizon-edge-prod --profile-name afd-horizon-prod -n shop --enabled-state Enabled
az afd origin-group create -g rg-horizon-edge-prod --profile-name afd-horizon-prod -n og-shop \
  --probe-request-type GET --probe-protocol Https --probe-path /healthz --probe-interval-in-seconds 30 \
  --sample-size 4 --successful-samples-required 3 --additional-latency-in-milliseconds 50
```

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). For edge routing, Standard vs Premium and WAF rule sets in detail, read [Azure: Front Door Standard vs Premium](#az-load-balancing/h-front-door-standard-vs-premium). Tier 2 [Q17](#azs-interview-tier2) compares Front Door with the other load balancers.

**What great candidates add:**
- Front Door handles only HTTP and HTTPS. For TCP or UDP worldwide, look at the cross-region Load Balancer.
- Checking only the service tag is not enough, because other customers' Front Door profiles use the same IPs. The `X-Azure-FDID` header proves the traffic comes from **your** profile.
- **Azure CDN Standard from Microsoft (classic)** retires on 30 September 2027. Its features are now in Front Door Standard and Premium.

**Red flags:**
- Leaving the backend's public address open "because Front Door is in front".
- Keeping the WAF in detection mode for ever.
- Putting Traffic Manager (DNS-based routing) in front of Front Door "for extra availability".

**Interviewer follow-up:** *Why start the WAF in detection mode?*

**Answer:** Managed rules can mark normal traffic as an attack, for example text editor fields or unusual headers. Detection mode logs what would be blocked, so you can add exact exceptions. After one or two weeks of clean logs, change to prevention. If you skip this step, the WAF may block checkout on launch day.

**Interviewer follow-up:** *A team is still on Front Door (classic). How do they move?*

**Answer:** Microsoft provides a way to move from classic to Standard or Premium. Plan it well before 31 March 2027. Change routing rules into routes and rule sets. Create WAF policies again in the new format. Test your own domain names and certificates. Then switch DNS, with a low TTL (DNS cache time).

---

### Q16. What is Azure Managed Redis, which tier would you choose, and why does it matter now?

> **The idea:** Redis keeps data in memory for speed. The retirement of the older service means the choice of product matters now.

**Short answer:** Azure Managed Redis is Microsoft's current managed Redis service (a fast in-memory data store), built on Redis Enterprise. It has four tiers, set by the ratio of **memory to vCPU**:

- **Memory Optimized** (8:1);
- **Balanced** (4:1);
- **Compute Optimized** (2:1);
- **Flash Optimized** (RAM plus NVMe disk, GA for A250 to A1500).

Redis 7.4 is the default, and 8.2 is in preview. It matters now because **Azure Cache for Redis is retiring**. Enterprise and Enterprise Flash retire on **31 March 2027**.

Basic, Standard and Premium retire on **30 September 2028**. For Horizon Shop's cache of sessions and the product catalogue, use **Balanced**, high availability on, Entra login, Private Endpoint and TLS only. Do you need vector search (search by meaning)?

An example is the semantic cache in APIM (API Management). Then do not use Flash Optimized. It has no Search module.

**Full answer:**

Redis is the **sticky note pad on your screen**. It is faster than opening the filing cabinet (the database), but it is small and not the official record.

**HorizonCloud's month-5 story.** In month 1, Amit had created an Azure Cache for Redis Premium instance for each product, for sessions and the product catalogue. In month 5, Ritu sent on the retirement notice. She decided that every new cache is Azure Managed Redis.

The first one is the semantic cache that Nisha needed. The three Premium caches move into one shared Azure Managed Redis cache in month 6. None was on Enterprise, so nothing had to move before 2028.

But waiting would only mean building new caches on the old service and moving twice. Tier 2 [Q27](#azs-interview-tier2) tells the full story of the move.

```mermaid
flowchart LR
  APP["Azure App Service<br/>Horizon Shop"] -->|"cache-aside"| AMR["Azure Managed Redis<br/>Balanced, HA, Private Endpoint"]
  APP -->|"on miss"| SQL["Azure SQL Database"]
  APIM["API Management<br/>semantic cache"] --> AMR2["Azure Managed Redis<br/>non-Flash tier"]
```

| Tier | Memory to vCPU | Fits |
|---|---|---|
| **Memory Optimized** | 8:1 | Large data, moderate traffic |
| **Balanced** | 4:1 | Most app caches and session stores |
| **Compute Optimized** | 2:1 | High traffic on smaller data |
| **Flash Optimized** | RAM plus NVMe | Very large data where cost matters. No Search, Bloom or TimeSeries modules |

| Area | Setting | Why |
|---|---|---|
| Tier and size | Balanced for general caching. Choose the size from real tests of memory and operations per second | The ratio matters more than the raw memory. |
| Availability | High availability on (with copies), spread over zones where supported, active geo-replication if you use several regions (check the current docs) | A cache restart should not send a flood of requests to the database. |
| Access | Entra ID login with managed identity, access keys off where possible | No cache passwords in settings. |
| Network | Private Endpoint, public access off, TLS only | Data is encrypted on the way and kept separate. |
| Data | Save to disk (persistence) only if rebuilding the cache is slow. Choose the eviction policy (what to remove when full) on purpose | A cache is not a database. |
| Cost trap | Buying too big "to be safe", or paying for Flash Optimized when the data fits in RAM | Measure the hit rate and memory use. |

```bash
# Shape only: check the current CLI extension and SKU names
az redisenterprise create -g rg-horizon-shared-prod-uks -n amr-horizon-cache-prod-uks -l uksouth \
  --sku Balanced_B5 --public-network-access Disabled
```

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). For semantic caching at the AI gateway, see [LLMOps: AI FinOps and semantic caching](#llmops-finops).

**What great candidates add:**
- With cache-aside (the app reads the cache first, then the database), you need protection against a stampede. When a popular key expires, use a short lock or "early refresh". Then a thousand requests do not all hit SQL at once.
- Client libraries must handle failover and reconnecting. Test what your app does during a patch.
- Azure Managed Redis uses a different address and port pattern from Azure Cache for Redis. So a move changes connection settings, not only the SKU (product size). Check the current docs.

**Red flags:**
- "Redis is our database." (It is not, unless you have designed saving and recovery.)
- Starting a new project on Azure Cache for Redis in 2026.
- Choosing Flash Optimized for a vector or semantic cache.

**Interviewer follow-up:** *Why must Enterprise tier customers move first?*

**Answer:** Azure Cache for Redis Enterprise and Enterprise Flash retire on 31 March 2027 and are turned off from 1 April 2027. That is eighteen months before the Basic, Standard and Premium tiers. It is only a few months away. So Enterprise caches need a move plan and a switch date now.

**Interviewer follow-up:** *How do you choose the size of the cache?*

**Answer:** Measure, do not guess. Estimate the working set (the data in active use): number of busy keys times average value size, plus overhead. Then load test with real access patterns to find operations per second and delay at peak.

Choose the tier by the ratio you need (more memory or more compute). Leave spare room for replication and fragmentation (memory lost in small gaps).

---

## Rapid-fire round

Cover the right column with your hand. One line is enough for each answer.

"Minimum days for the blob tiers?" asks Ritu.

"30, 90 and 180."

"And in which order?"

"Cool, Cold, Archive. The colder it is, the longer it stays."

| Question | One-line answer |
|---|---|
| Recommended Functions plan for new Linux apps? | Flex Consumption (GA, Linux only). |
| When does Linux Consumption retire? | After 30 September 2028. No new features since 30 September 2025. |
| App Service Premium v4? | GA since September 2025, up to 32 vCPU / 256 GB with local NVMe disks. |
| ACA serverless GPUs? | GA on Consumption GPU profiles (A100 and T4), scale to zero, billed per second. |
| Default outbound access? | Retired 31 March 2026. New subnets are private, so add NAT Gateway. |
| NSG rule priority range? | 100 to 4096. The lowest number wins. |
| What must a Private Endpoint have? | The endpoint, a `privatelink` zone linked to every client VNet, a zone group, then public access off. |
| Blob minimum days? | Cool 30, Cold 90, Archive 180. |
| Which Azure SQL purchasing model is recommended? | vCore. |
| Hyperscale named replicas? | Up to 30 for each primary. |
| Cosmos DB logical partition limits? | 20 GB and in practice 10,000 RU/s. |
| Cosmos DB default consistency? | Session. |
| Service Bus Standard message size? | 256 KB. Premium up to 100 MB per entity over AMQP. |
| When was SBMP retired? | 30 September 2026. |
| Key Vault default for new vaults? | Azure RBAC, from control-plane API 2026-02-01. |
| When do old Key Vault control-plane APIs retire? | Preview versions from 28 February 2027. Stable versions: put off, no date now. |
| Which managed identity supports federation? | User-assigned. |
| Which App Configuration tiers have no SLA? | Free and Developer. |
| How many Azure Policy effects? | 11, including `denyAction`, `manual` and `mutate`. |
| When does Blueprints retire? | 31 January 2027. Use template specs and deployment stacks. |
| When does Front Door (classic) retire? | 31 March 2027. |
| When does Azure Cache for Redis retire? | Enterprise on 31 March 2027. Basic, Standard and Premium on 30 September 2028. |
| Which Azure Managed Redis tier has no vector search? | Flash Optimized. |

## Where to go next

- [Tier 2](#azs-interview-tier2): comparing services, and choices in networking, storage and messaging, including the NAT Gateway and SNAT (outgoing port) question.
- [Tier 3](#azs-interview-tier3): real production situations that use many services.
- Start of the track: [the HorizonCloud story and Azure service map](#azs-story) and [the master chooser](#azs-chooser).
- Chapters: [compute](#azs-compute), [networking](#azs-networking), [storage](#azs-storage), [databases](#azs-databases), [integration](#azs-integration), [security](#azs-security), [observability and DevOps](#azs-observability-devops), [data platforms](#azs-data), [AI services](#azs-ai).
- Related tracks: [Services: where do services live?](#services-compute), [Azure: hub-and-spoke](#az-hub-spoke) and [Azure: private endpoints and DNS](#az-private-endpoints-dns). Also [Security: managed identities and Key Vault](#sec-managed-identity) and [Messaging: Service Bus](#messaging-service-bus). Also [Databases: Cosmos DB partitioning](#db-cosmos-partitioning) and [AKS vs Azure Container Apps](#k8s-aks-vs-aca).

## Summary

- Use the managed service unless it can't give you what you need.
- A private endpoint also needs name lookup and access settings to work.
- Choose tiers for how often data is read and how long you keep it.
- Managed identities remove secrets you would have to store and change.
- Azure Cache for Redis is retiring, so plan on Azure Managed Redis.

"And if I don't know a number?" asks the candidate at the door.

"Then say so," says Ritu. "And tell me where you'd look."

## Sources

- Azure Functions hosting options: https://learn.microsoft.com/azure/azure-functions/functions-scale
- Linux Consumption retirement notice: https://mc.merill.net/message/AZ499451
- App Service Premium v4: https://learn.microsoft.com/azure/app-service/app-service-configure-premium-v4-tier
- VM v6 and v7 sizes: https://learn.microsoft.com/azure/virtual-machines/migration/sizes/sizes-v6-v7-migration-overview
- Container Apps serverless GPUs: https://learn.microsoft.com/azure/container-apps/gpu-serverless-overview
- Default outbound access: https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access
- Private Endpoint network policies: https://learn.microsoft.com/en-us/azure/private-link/disable-private-endpoint-network-policy
- Blob access tiers: https://learn.microsoft.com/azure/storage/blobs/access-tiers-overview
- Storage redundancy: https://learn.microsoft.com/en-us/azure/storage/common/storage-redundancy
- Azure SQL purchasing models: https://learn.microsoft.com/azure/azure-sql/database/purchasing-models
- Hyperscale architecture and replicas: https://learn.microsoft.com/en-us/azure/azure-sql/database/hyperscale-architecture and https://learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas
- Cosmos DB partitioning and consistency: https://learn.microsoft.com/azure/cosmos-db/partitioning-overview and https://learn.microsoft.com/azure/cosmos-db/consistency-levels
- Service Bus quotas: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas
- Key Vault access control default: https://learn.microsoft.com/azure/key-vault/general/access-control-default
- Managed identities: https://learn.microsoft.com/entra/identity/managed-identities-azure-resources/overview
- Azure Monitor OpenTelemetry: https://learn.microsoft.com/en-us/azure/azure-monitor/app/opentelemetry-enable
- Log Analytics table plans: https://learn.microsoft.com/en-us/azure/azure-monitor/logs/logs-table-plans
- App Configuration FAQ: https://learn.microsoft.com/azure/azure-app-configuration/faq
- Azure Policy effects: https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-basics
- Blueprints retirement: https://learn.microsoft.com/en-us/azure/governance/blueprints/blueprint-retirement-faq
- Front Door classic retirement: https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq
- WAF rule set support policy: https://learn.microsoft.com/en-us/azure/web-application-firewall/ruleset-support-policy
- Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Azure Cache for Redis retirement FAQ: https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq
