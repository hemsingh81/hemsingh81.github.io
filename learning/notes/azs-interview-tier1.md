---
title: Interview bank · Tier 1, core services and configuration
track: Azure Services Field Guide
date: 2026-12-02
summary: Sixteen core Azure service questions, from VM vs App Service and Functions plans to Private Endpoint, Blob tiers, Azure SQL, Cosmos DB, Key Vault, managed identity, Azure Monitor, Policy, Front Door and Azure Managed Redis, each with a HorizonCloud answer, the production configuration that matters, red flags and interviewer follow-ups.
---

## In short

This is part 1 of the Azure Services Field Guide interview bank: **Q1–Q16, one core service per question**. Each question asks two things at once. Do you know **what the service is for**? And do you know **how to configure it for production**, not just for a demo?

Every answer follows HorizonCloud, the UK and EU company you joined as principal Azure architect. It is building Horizon Shop (commerce), Horizon Learn (video learning) and Horizon Insights (analytics with an AI assistant) from scratch. Mangesh Ingle, a developer, built the first versions by picking whatever worked first in the portal. There were no standards yet, so nobody blames him. Rasika Patwardhan, the cloud platform lead, now owns the service standards, and these sixteen questions are the ones she uses to check that new hires can write them.

The questions cover:

- **compute:** VM vs App Service, Functions hosting plans and Container Apps;
- **networking:** VNets and NSGs, Private Endpoint and Front Door;
- **storage and data:** Blob access tiers, Azure SQL tiers, Cosmos DB basics and Azure Managed Redis;
- **integration:** Service Bus vs Queue Storage and App Configuration;
- **security and operations:** Key Vault, managed identity, Azure Monitor and Azure Policy.

> **Aha!** A Tier 1 Azure question is never really "what is X?". It's "what is X, and what are the four settings you change before it goes live?". Candidates who stop at the definition sound like they've read the product page. Candidates who say "Flex Consumption, always-ready set to one, VNet integration, identity-based storage connection, and here's why" sound like they've run it.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Purpose** | You say what problem the service solves in one sentence, with an analogy if it helps. |
| **Fit** | You say when you'd pick it and when you'd pick its sibling instead. |
| **Production configuration** | You name the tier, the network isolation, the identity, the scaling and the backup settings you'd change. |
| **Currency** | You know what changed recently: retirements, new tiers, new defaults. You hedge what moves fast. |
| **Cost awareness** | You name the cost trap before the FinOps analyst does. |

### The answer framework

Five beats work for almost every question in this tier:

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

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q16 | One core service per question, with its production configuration |
| [Tier 2](#azs-interview-tier2) | Q17–Q38 | Service comparisons, networking, storage and messaging trade-offs |
| [Tier 3](#azs-interview-tier3) | Q39–Q56 | Multi-service production scenarios |

For the story behind every answer, read [the HorizonCloud story and Azure service map](#azs-story). For a fast scenario lookup, keep [the master chooser](#azs-chooser) open.

> **Try this yourself:** for each question, write down the five settings you'd change before reading the answer. Then compare your list with the production configuration table. If you missed the network isolation or the identity row, that's the habit to build.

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

### Q1. When would you run HorizonCloud's web app on a virtual machine instead of App Service, and how would you configure each for production?

**Short answer:** Use **App Service** when you have a standard web app or API (.NET, Node.js, Python, Java, PHP or a container) and want Microsoft to run the OS, patching, scaling, TLS and deployment slots. Use a **virtual machine** only when you need something App Service can't give you: OS-level control, unusual software or drivers, a licensed product that must be installed, or a lift-and-shift you can't change yet. For App Service in production: a Premium tier (Premium v4 is GA), at least two instances spread across zones, VNet integration for outbound traffic, Private Endpoint or access restrictions for inbound, a managed identity, deployment slots and a health check. For a VM: an availability zone or a scale set, no public IP (use Azure Bastion), explicit outbound through NAT Gateway, Azure Backup, and patching through Azure Update Manager.

**Full answer:**

The analogy: App Service is a **hotel room**. You bring your luggage (code) and the hotel handles the plumbing, cleaning and security. A VM is **renting an empty flat**. You can knock down walls, but you also fix the boiler.

**HorizonCloud's month-1 story.** Mangesh needed Horizon Shop's storefront API live in a week. He created a Windows VM, installed IIS, copied the build over RDP and opened port 3389 to the internet "just for now". It worked. Then three things happened in the same fortnight:

- a monthly patch reboot took the shop offline for eleven minutes, because there was only one VM;
- Sanika Barve, the security engineer, found 40,000 failed RDP logins in a week;
- Kaustubh Dhavale, the CTO, asked for a blue-green release and nobody knew how to do one on a single VM.

In month 3, Rasika moved it to App Service in an afternoon. The code didn't change.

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
| Tier | Premium v4 (GA since September 2025, from 1 vCPU / 4 GB up to 32 vCPU / 256 GB with NVMe local storage) or Premium v3 | Zone redundancy, more instances, faster local disk. Basic and Standard are fine for dev and test. |
| Instances and zones | Zone redundancy on, with enough instances to cover a zone loss | One instance is one failure domain. Check the current docs for the minimum instance count per zone-redundant plan. |
| Inbound | Private Endpoint (for internal apps) or access restrictions that only allow Front Door | Stops people bypassing the WAF by hitting `*.azurewebsites.net` directly. |
| Outbound | Regional VNet integration with all traffic routed through the VNet | Lets the app reach private endpoints and gives it a fixed egress IP through NAT Gateway (Tier 2, Q18). |
| Identity | System- or user-assigned managed identity; Key Vault references for any secret that must exist | No connection strings with passwords in app settings. |
| TLS and access | HTTPS only, minimum TLS 1.2, FTP and basic publishing credentials off | Old protocols and shared publishing passwords are the usual audit findings. |
| Releases | Deployment slots with swap, and slot-sticky settings for anything environment-specific | Zero-downtime releases and instant rollback. |
| Health | Health check path, Always On | Unhealthy instances are taken out of rotation; the app doesn't cold-start after idling. |
| Cost trap | Paying for Premium in dev, or forgetting that every slot shares the plan's instances | Use cheaper plans for dev; slots don't cost extra but do consume the plan's CPU and memory. |

**Production configuration: virtual machine**

| Area | Setting | Why |
|---|---|---|
| Size | A current family. The v7 families are GA (AMD Turin v7 such as Dasv7 since January 2026, Intel Xeon 6 v7 such as Dsv7 since May 2026) | Older F-series families face capacity restrictions from July 2026. |
| Availability | Zones, or a Virtual Machine Scale Set (Flexible orchestration) across zones | One VM in one zone has no protection against a datacentre failure. |
| Access | No public IP; Azure Bastion for admin access; just-in-time access through Defender for Servers | Closes the RDP brute-force hole. |
| Outbound | NAT Gateway on the subnet | Default outbound access was retired on 31 March 2026. New subnets are private by default, so a VM there has **no** internet egress unless you add one. |
| Security | Trusted launch, encryption at host, Defender for Servers | Secure boot, vTPM and encrypted temp and cache disks. |
| Operations | Azure Update Manager for patching, Azure Monitor Agent with a data collection rule, Azure Backup | You own the OS, so you own patching, logs and backup. |
| Cost trap | Running 24/7 when the workload doesn't need it; premium disks on idle dev VMs | Use auto-shutdown for dev; reservations or a savings plan for steady production. |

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

> 🔗 **Deep dive:** [Chapter 1 · Choosing and configuring Azure compute](#azs-compute) covers every compute option in this field guide. The "hotel room vs serviced apartment vs building" comparison is in [Services: where do services live?](#services-compute/h-the-giant-comparison-table).

**What great candidates add:**
- App Service runs on VMs too; you're paying for a **plan** (a set of instances), and every app in that plan shares them. Putting a noisy batch job and the storefront in one plan is a common mistake.
- **App Service Environment v3** gives single-tenant isolation inside your VNet, for regulated workloads or very high scale. Most companies don't need it.
- The **default outbound access** retirement changes VM designs: a VM in a new subnet can't call the internet, Windows Update or a package feed until you add NAT Gateway, a firewall or a load balancer outbound rule.

**Red flags:**
- "VMs are cheaper, so we'll use VMs." (Not once you count patching, backup and on-call time.)
- Opening RDP or SSH to the internet with a strong password as the only control.
- One App Service instance in production "because the SLA covers it".

**Interviewer follow-up:** *Mangesh asks why he can't just leave the VM's public IP and lock RDP down with an NSG rule to his home IP. What do you say?*

**Answer:** It's better than open to the world, but home IPs change, the rule gets widened "temporarily" and never narrowed, and the VM still has a public attack surface. Azure Bastion gives browser-based RDP and SSH over TLS with Entra sign-in, no public IP on the VM, and an audit trail. Add just-in-time access so even Bastion sessions need an approved, time-boxed request.

**Interviewer follow-up:** *When is ASE v3 or a VM still the right answer for a web app?*

**Answer:** ASE v3 when a regulator or security policy demands single-tenant compute inside your own network, or the app needs more instances than a multi-tenant plan allows. A VM when the app needs things App Service doesn't support: a COM component, a kernel driver, a GPU library without a container image, or a vendor product that only installs on a full OS.

---

### Q2. What are the Azure Functions hosting plans, and which would you choose for HorizonCloud's order-processing functions?

**Short answer:** There are four ways to host Functions: **Flex Consumption** (the recommended serverless plan, GA since November 2024, Linux-only, with per-function scaling, VNet integration and optional always-ready instances), **Consumption** (the original serverless plan: Linux Consumption gets no new features and retires after **30 September 2028**, while Windows Consumption is unaffected), **Premium** (pre-warmed instances, no cold start, VNet, longer runs) and **Dedicated** (an App Service plan you already pay for). Functions can also run in **Container Apps**. For HorizonCloud's order processing I'd pick **Flex Consumption** with one or two always-ready instances, VNet integration, identity-based connections and Application Insights.

**Full answer:**

The analogy: Functions are **taxis**. Consumption is hailing one on the street: cheap, but you may wait. Premium is a taxi firm that keeps two cars idling outside your door. Dedicated is owning the car. Flex Consumption is a ride app that lets you pay to keep one car nearby and still scale to a fleet.

**HorizonCloud's month-2 story.** Mangesh built the "order placed" function on Linux Consumption because it was the default in an old tutorial. It worked for a few weeks. Then two problems showed up:

- the first order after a quiet spell took several seconds while a cold instance started;
- the function couldn't reach the order database once Sanika put it behind a Private Endpoint, because Linux Consumption has no VNet integration.

Rasika moved it to Flex Consumption with an always-ready instance and VNet integration. Then she added a standard: **no new Linux Consumption apps**.

| Plan | Scale | Cold start | VNet | Best for |
|---|---|---|---|---|
| **Flex Consumption** | Event-driven, per function, to zero | Reduced with always-ready instances | Yes | New serverless apps (Linux) |
| **Consumption (Windows)** | Event-driven, to zero | Yes | No | Small Windows apps that already run there |
| **Consumption (Linux)** | Event-driven, to zero | Yes | No | Nothing new: no new features, retires after 30 September 2028 |
| **Premium** | Event-driven, with pre-warmed instances | No (always at least one warm) | Yes | Steady load, long runs, Windows apps needing VNet |
| **Dedicated** | Manual or autoscale on an App Service plan | No (with Always On) | Yes | When you already pay for spare plan capacity |
| **Container Apps** | KEDA-based | Depends on min replicas | Yes | Functions alongside other containers |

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
| Plan | Flex Consumption for new Linux apps; Premium if you need Windows plus VNet | Flex is where new features land. |
| Warm capacity | Always-ready instances (one or two for the busiest trigger) | Removes most cold starts on the hot path. |
| Instance memory | Pick the instance size to match the work (check the current docs for sizes) | Bigger instances cost more per second but finish faster. |
| Networking | VNet integration; triggers and bindings reach Service Bus, Storage and SQL through Private Endpoints | Lets you turn off public access on the data services. |
| Storage connection | Identity-based `AzureWebJobsStorage` (for example `AzureWebJobsStorage__accountName`) with a managed identity and data-plane roles | No storage account key in app settings. |
| Scale limits | Set a maximum instance count | Stops a poison-message storm from scaling to hundreds of instances and hammering the database. |
| Reliability | Retry policies, idempotent handlers, dead-letter queues on the trigger source | Functions deliver at least once. |
| Observability | Application Insights, sampling tuned, logs to Log Analytics | You can't debug what you can't see. |
| Cost trap | Always-ready instances bill even when idle; forgotten Premium plans at minimum instances | Size always-ready to the hot path only. |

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

> 🔗 **Deep dive:** [Chapter 1 · Choosing and configuring Azure compute](#azs-compute) has the full Functions section. "Functions as the taxi" is explained in [Services: Azure Functions](#services-compute/h-2-azure-functions-the-taxi).

**What great candidates add:**
- Flex Consumption is **Linux-only**. A Windows-only app (for example, one that needs a Windows-specific library) goes on Premium or Dedicated.
- The Linux Consumption retirement is a **migration project**, not a setting: a different plan, different scale settings and often a different deployment method.
- Durable Functions are a good fit for orchestrations such as "reserve stock, take payment, ship", but they bring their own storage backend and replay rules.

**Red flags:**
- "Serverless means it scales forever, so we don't need a maximum."
- Putting the storage account key in `AzureWebJobsStorage` when a managed identity works.
- Choosing Linux Consumption for a new app in 2026.

**Interviewer follow-up:** *Kaustubh asks why not just use Premium everywhere to kill cold starts.*

**Answer:** Premium always bills for at least one instance per plan, even at 3 a.m. For many small functions that's money spent on idle capacity. Flex Consumption with always-ready instances only on the hot trigger gets most of the latency benefit and keeps everything else scaling to zero. Premium still wins for Windows apps that need VNet, or for steady load where pre-warmed instances are busy anyway.

**Interviewer follow-up:** *A Service Bus-triggered function suddenly scales to its maximum and the database falls over. What happened, and what do you change?*

**Answer:** Probably a backlog or a poison message that keeps failing and retrying, and the scale controller adds instances because the queue is deep. Set a sensible maximum instance count, lower per-instance concurrency so the database sees a bounded number of connections, make sure `maxDeliveryCount` moves poison messages to the dead-letter queue, and alert on dead-letter count and queue age.

---

### Q3. What is Azure Container Apps, and how would you configure it for production?

**Short answer:** Azure Container Apps (ACA) is a **serverless container platform built on Kubernetes**, without giving you the Kubernetes API. You deploy container images as apps or jobs into an **environment**. You get HTTP ingress, revisions with traffic splitting, KEDA-based autoscaling (including to zero), Dapr and managed identity. There are two plan styles in a workload-profiles environment: **Consumption** (pay per use, scale to zero) and **Dedicated** workload profiles (reserved, sized nodes). **Serverless GPUs** (A100 and T4, scale to zero, per-second billing) are GA on Consumption GPU profiles. For production: a VNet-integrated environment, zone redundancy, a minimum replica count on user-facing apps, managed identity to pull from Azure Container Registry, and scale rules with maximums.

**Full answer:**

The analogy: ACA is a **serviced apartment**. The building, lifts and cleaning are handled (the Kubernetes cluster), but you choose the furniture (your containers) and how many rooms you need tonight (replicas).

**HorizonCloud's month-4 story.** Horizon Shop's catalogue API and its order worker were already containerised. Mangesh asked for an AKS cluster. Rasika asked one question: "Who will upgrade the cluster every few months?" Nobody had the time, so both went on ACA, in the shared environment `cae-horizon-prod-uks`. The order worker scales on Service Bus queue length; the API scales on HTTP requests and keeps two replicas warm.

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
| Environment type | Workload-profiles environment, with Consumption plus Dedicated profiles as needed | Lets you mix scale-to-zero apps with reserved capacity in one environment. |
| Networking | Custom VNet; internal environment behind Front Door or Application Gateway for public apps | The environment's networking and zone settings are chosen at creation. |
| Zones | Zone redundancy on (needs a custom VNet) | A zone loss shouldn't take out every replica. |
| Replicas | `minReplicas` of 2 or more for user-facing APIs; 0 for queue workers | Avoids cold starts where users wait; saves money where they don't. |
| Scale rules | HTTP concurrency for APIs; KEDA rules (Service Bus, Event Hubs, Storage queue) for workers; always a `maxReplicas` | Bounded scale protects downstream databases. |
| Identity | User-assigned managed identity for ACR pull and data access; KEDA scale rules authenticate with managed identity where supported | No registry passwords or connection strings in secrets. |
| Releases | Multiple-revision mode with traffic splitting for canary; single-revision mode for simple workers | Safe rollouts and instant rollback. |
| GPUs | Serverless GPU on Consumption GPU profiles; Dedicated GPU profiles must be added when the environment is created | Plan GPU needs up front. |
| Observability | Log Analytics or Azure Monitor, OpenTelemetry from the app | Container logs and traces in one place. |
| Cost trap | Dedicated profiles billed per node whether busy or not; high `minReplicas` everywhere | Use Consumption for spiky or idle-heavy apps. |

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

> 🔗 **Deep dive:** [Chapter 1 · Choosing and configuring Azure compute](#azs-compute) covers ACA configuration. For what's under the hood and when to graduate to AKS, read [AKS vs Azure Container Apps](#k8s-aks-vs-aca/h-what-an-aca-environment-is-made-of). Tier 2 [Q38](#azs-interview-tier2) asks the comparison question directly.

**What great candidates add:**
- ACA **jobs** (manual, scheduled or event-triggered) are a better fit than a long-running app for batch work like the nightly report.
- Scale-to-zero means the first request after idle waits for a replica. That's fine for a worker and not fine for checkout.
- ACA doesn't expose `kubectl`, CRDs or DaemonSets. If you need those, that's the signal to look at AKS.

**Red flags:**
- "ACA is just ACI with a nicer name." (ACI runs single container groups with no built-in autoscaling or revisions.)
- No `maxReplicas` on a queue-driven app.
- Storing the registry admin password as an app secret.

**Interviewer follow-up:** *Manasi wants to run a small open-weight model for Horizon Insights on a GPU, but only during working hours. Is ACA a fit?*

**Answer:** Yes, it's a good fit for spiky inference. Serverless GPUs on a Consumption GPU profile scale to zero and bill per second, so nights and weekends cost nothing. Check the model's cold-start time (loading weights onto the GPU can take a while), keep weights in a fast-loading location, and consider a minimum of one replica during office hours. Check GPU availability in your region before committing.

**Interviewer follow-up:** *Why must you decide on zone redundancy and VNet when you create the environment?*

**Answer:** Because they shape the underlying infrastructure the environment runs on, and Azure doesn't move a running environment between those shapes. If you start with a public, non-zonal environment, the fix later is a new environment and a redeploy. That's why Rasika's standard says every production environment is created VNet-integrated and zone redundant from day one.

---

## Networking

### Q4. Explain VNets and network security groups. How would you lay out HorizonCloud's first production VNet?

**Short answer:** A **virtual network (VNet)** is your private IP address space in an Azure region, split into **subnets**. Resources in a VNet talk to each other privately, and you connect VNets with peering or a hub. A **network security group (NSG)** is a stateful, allow-or-deny packet filter (layer 3 and 4: source, destination, port, protocol) attached to a subnet or a NIC. Rules are evaluated by **priority** (lowest number first), and every NSG has default rules that allow traffic inside the VNet and from the Azure load balancer, and deny everything else inbound. For production: plan a non-overlapping CIDR range per spoke, one subnet per tier or delegated service, NSGs on every subnet with **service tags** and **application security groups** instead of raw IPs, flow logs on, and explicit outbound through NAT Gateway or a firewall, because new subnets have no default outbound access since 31 March 2026.

**Full answer:**

The analogy: a VNet is an **office building's private phone network**. Subnets are floors. NSGs are the **receptionists on each floor** with a list: "deliveries from the post room are fine, nobody from the street goes to finance".

**HorizonCloud's month-1 story.** Mangesh created a VNet with the portal's default `10.0.0.0/16` and one subnet, `default`, holding everything. In your first week, in month 2, Rasika needed to peer it with Horizon Learn's VNet, also `10.0.0.0/16`. Peering doesn't allow overlapping address spaces, so one VNet had to be rebuilt. That's why IP planning is the decision you can't undo.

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

- Each rule has a priority from 100 to 4096; Azure checks rules in order and stops at the first match.
- NSGs are **stateful**: if inbound traffic is allowed, the reply is allowed automatically.
- Default rules (priority 65000 and above) allow VNet-to-VNet traffic and Azure Load Balancer probes, and deny all other inbound. Outbound defaults allow VNet and internet traffic, but "internet allowed" in the NSG doesn't create a path to the internet; that now needs NAT Gateway or another explicit method.
- If NSGs sit on both the subnet and the NIC, traffic must pass **both**.
- **Service tags** (for example `AzureFrontDoor.Backend`, `Storage.UKSouth`, `AzureMonitor`) are Microsoft-maintained IP groups. **Application security groups** let you write "web tier to data tier on 1433" without listing IPs.

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Address space | A non-overlapping range from an IP plan (a /20 per spoke: Shop `10.41.0.0/20`, Learn `10.42.0.0/20`, Insights `10.43.0.0/20`, hub `10.40.0.0/22`), recorded centrally | Overlaps block peering and hybrid routing for ever. |
| Subnets | One per tier or per delegated service (App Service integration, Container Apps, SQL MI, Private Endpoints), sized for growth | Many services need dedicated or delegated subnets that can't be resized while in use. |
| NSGs | One per subnet; deny by default, allow by service tag or ASG; no "any to any" rules | Segmentation inside the spoke. |
| Logging | VNet flow logs to a storage account and Traffic Analytics | Evidence for audits and incident investigations. Check the current docs for the NSG flow logs retirement timeline. |
| Outbound | Private subnets (`defaultOutboundAccess=false` is the default for new VNets); NAT Gateway or a hub firewall for egress | Explicit, predictable egress IPs. |
| Hub | Peer to the platform hub for shared firewall, DNS and hybrid connectivity | Rasika's landing zone keeps shared services in one place. |
| Cost trap | Cross-region peering and egress are billed; inter-zone traffic has been free since May 2024 | Keep chatty services in the same region. |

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

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). For CIDR planning and NSGs inside a hub-and-spoke design, read [Azure: NSGs and ASGs](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke) and [CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo).

**What great candidates add:**
- An NSG filters by IP and port only. It can't filter by URL or FQDN; that's Azure Firewall's job (Tier 2, Q21).
- Azure reserves five IP addresses in every subnet, so a /29 gives you three usable addresses, not eight.
- **Effective security rules** and **IP flow verify** in Network Watcher tell you which rule actually allowed or blocked a packet. Use them before guessing.

**Red flags:**
- "We'll use `10.0.0.0/16` and fix it later."
- One giant subnet for everything with no NSG.
- Thinking an NSG outbound "allow internet" rule gives a VM internet access in a new subnet.

**Interviewer follow-up:** *A new VM in a freshly created subnet can't reach a public package feed, but the NSG allows all outbound. Why?*

**Answer:** Since 31 March 2026, new VNets create private subnets by default, so VMs get no implicit outbound internet IP. The NSG allows the traffic, but there's no path. Add a NAT Gateway to the subnet (or route through a hub firewall, use a load balancer outbound rule, or give the VM its own public IP, which is the least preferred option).

**Interviewer follow-up:** *Why use application security groups instead of IP ranges in NSG rules?*

**Answer:** ASGs group NICs by role ("workers", "web"), so rules read like intent and keep working when VMs scale out or change IPs. IP-based rules drift: someone adds a VM in a new range and either it's blocked or someone widens the rule to `/16`.

---

### Q5. What is a Private Endpoint, and what do you have to configure for it to actually work?

**Short answer:** A **Private Endpoint** is a network interface with a **private IP in your subnet** that connects to one specific PaaS resource (an Azure SQL server, a storage account's blob service, a Key Vault) over **Azure Private Link**. Traffic stays on the Microsoft network, and you can then **disable public network access** on the resource. Three things must be right: the endpoint (correct sub-resource, such as `blob` or `sqlServer`), **DNS** (a `privatelink.*` private DNS zone linked to every VNet that resolves the name, filled through a DNS zone group) and the **resource's own firewall** (public access disabled, but only after private resolution works everywhere).

**Full answer:**

The analogy: the PaaS service normally has a **front door on the high street** (a public endpoint). A Private Endpoint builds a **private corridor** from your office straight into the service's back room. The trick is that everyone still uses the same street address, so the **receptionist (DNS)** must send your staff down the corridor instead of out to the street.

**HorizonCloud's month-2 story.** Sanika told Mangesh to put the Horizon Shop database behind a Private Endpoint. He did the right things in the wrong order: he set "Public network access: Disabled" first and created the endpoint second. The storefront survived, because the Shop spoke was already linked to the `privatelink.database.windows.net` zone. The month-end reporting job in the Milton Keynes fulfilment centre didn't. Its on-premises DNS server still resolved `sql-horizon-shop-prod-uks.database.windows.net` to the **public** IP, so the job knocked on the front door, which was now locked. Reports failed until a conditional forwarder sent `database.windows.net` to the DNS Private Resolver's inbound endpoint in the hub, `10.40.3.4`. The diagram shows the path that works: a VNet linked to the zone.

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
| **Private Endpoint** | A NIC in your subnet mapped to one resource and one sub-resource (`blob`, `dfs`, `vault`, `sqlServer`) | Creating a `blob` endpoint and expecting ADLS Gen2 (`dfs`) calls to work too. |
| **Private DNS zone** | `privatelink.blob.core.windows.net`, `privatelink.database.windows.net` and so on | Zone not linked to the VNet the client is in. |
| **DNS zone group** | Tells the endpoint to write and maintain its A record in the zone | Hand-made A records that go stale when the endpoint is recreated. |
| **Public network access** | Turned off on the resource | Turned off before every client resolves privately. |
| **Network policies** | The subnet property `privateEndpointNetworkPolicies` (Disabled by default; can enable NSG and route-table support) | Expecting an NSG to filter endpoint traffic while policies are disabled. |

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Subnet | A dedicated `snet-pe` per spoke, with network policies enabled if you need NSGs or UDRs on endpoint traffic | Keeps endpoints together and controllable. |
| DNS | Central `privatelink.*` zones in the platform hub, linked to every VNet (or resolved through the hub's DNS Private Resolver) | One answer for every client, including on-premises. |
| Automation | Azure Policy `deployIfNotExists` to create DNS zone groups automatically | Developers can't forget the DNS step. |
| Resource | `publicNetworkAccess: Disabled` after private resolution is verified | The order matters. |
| Routing | If you force traffic through a firewall, the UDR prefix must be at least as broad as the VNet prefix to override the endpoint's /32 route; `0.0.0.0/0` doesn't override it | Otherwise endpoint traffic silently bypasses the firewall. |
| Cost trap | Each endpoint and the data through it is billed; one endpoint per sub-resource | Count endpoints per environment in the design. |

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

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). The DNS trap, the CNAME chain and hub-based resolution are explained in [Azure: the privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) and [disabling public network access the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round). Tier 2 [Q19](#azs-interview-tier2) goes deeper on hybrid DNS.

**What great candidates add:**
- A **service endpoint** is not the same thing: it keeps the service's public IP but lets the service firewall trust a subnet. It's simpler and free, but it doesn't give a private IP, doesn't work from on-premises and doesn't stop data going to *another* customer's storage account.
- Clients must keep using the **public hostname**. Connecting to the private IP or the `privatelink` name directly breaks TLS certificate checks.
- `nslookup` from inside the client's VNet is the first test, every time.

**Red flags:**
- "We created the Private Endpoint, so it's private." (Without DNS and public access disabled, nothing changed.)
- Hand-editing A records in a private zone.
- One `privatelink` zone per spoke, each with different answers.

**Interviewer follow-up:** *Why does the client still connect to the public hostname rather than the private IP?*

**Answer:** The server's TLS certificate is issued for the public name (for example `*.database.windows.net`), and some services also route on the hostname in SNI or the HTTP host header. The CNAME chain lets the public name resolve to the private IP inside your network, while TLS still validates the public name.

**Interviewer follow-up:** *What breaks if Horizon Learn's VNet in West Europe has its own `privatelink.blob.core.windows.net` zone, separate from the hub's?*

**Answer:** Any storage account whose endpoint record is in the hub zone resolves to its public IP from Horizon Learn, because a VNet only sees the zones linked to it, and a linked zone with the same name hides the other. If public access is disabled, those calls fail. Keep one central zone per `privatelink` name and link it everywhere, or resolve everything through the hub.

---
## Storage and data

### Q6. Explain the Blob Storage access tiers. How would you configure Horizon Learn's video storage?

**Short answer:** Block blobs have four access tiers. **Hot** is for data read often. **Cool** has cheaper storage and dearer reads, with a **30-day** minimum. **Cold** is cheaper again, with a **90-day** minimum. **Archive** is the cheapest and **offline**, with a **180-day** minimum, and you must **rehydrate** a blob (copy or re-tier it to an online tier) before you can read it, which takes hours. Deleting or moving a blob before its minimum incurs an early-deletion charge. For Horizon Learn: a StorageV2 account with Hot as the default, **lifecycle management** rules that move old lecture videos to Cool, then Cold, then Archive based on last access, ZRS or GZRS redundancy, shared-key access and public blob access disabled, Private Endpoint, soft delete and versioning.

**Full answer:**

The analogy: Hot is your **desk drawer**, Cool is the **filing cabinet down the hall**, Cold is the **basement**, and Archive is the **off-site warehouse**. Each is cheaper to keep things in and slower or dearer to fetch from, and the warehouse charges you if you take a box back too soon.

**HorizonCloud's month-3 story.** Jeevan Pawaskar, the FinOps analyst, found that Horizon Learn's storage bill had doubled in a month. Every uploaded lecture, every transcoded rendition and every raw camera file sat in Hot, including raw uploads the transcoder had finished with in their first hour. The fix was not a one-off clean-up. It was a lifecycle policy, so the next year's videos would tier themselves.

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
| **Hot** | Yes | None | Current course videos, thumbnails, live uploads |
| **Cool** | Yes | 30 | Last term's videos, still occasionally watched |
| **Cold** | Yes | 90 | Retired courses kept for re-enrolment requests |
| **Archive** | No, rehydrate first | 180 | Raw camera masters kept for re-editing or legal reasons |

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Account | StorageV2 (general-purpose v2), default tier Hot | Tiering applies to block blobs in GPv2 accounts. |
| Redundancy | ZRS for in-region resilience; GZRS for a geo copy. Archive doesn't support ZRS, GZRS or RA-GZRS, so an account whose lifecycle rules reach Archive, like Learn's, uses GRS | Match redundancy to what you'd lose. |
| Lifecycle | Rules on last-access time (enable access tracking) or modified time, per prefix | Automatic tiering and deletion. |
| Security | `allowSharedKeyAccess: false`, `allowBlobPublicAccess: false`, minimum TLS 1.2, Entra RBAC (Storage Blob Data Reader or Contributor) | No account keys, no anonymous containers. |
| Network | Private Endpoint for `blob` (and `dfs` if you use ADLS Gen2), public access disabled or limited to Front Door | Videos are served through Front Door, not straight from storage. |
| Protection | Blob soft delete, container soft delete, versioning, point-in-time restore where needed | Recovers from accidental deletes and bad overwrites. |
| Cost trap | Early-deletion charges when a rule moves data to Cool or Archive and then a job deletes it; rehydration and read costs on Archive | Model the access pattern before choosing a tier. |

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
- Archive rehydration has a standard and a high priority option; neither is instant. Check the current docs for timings, and never put anything a user might click on in Archive.
- Lifecycle rules run on a schedule (roughly daily), not instantly.
- Small blobs can cost more in Cool or Archive than in Hot, because of per-operation charges and per-blob metadata overhead.

**Red flags:**
- "Put everything in Archive, it's cheapest."
- Moving data to Cool and deleting it a week later.
- Leaving shared-key access on "because a tool needs it" without finding out which tool.

**Interviewer follow-up:** *A student asks to rewatch a course that's in Archive. What happens?*

**Answer:** The video can't be streamed until it's rehydrated to an online tier, which takes hours. That's why user-facing content should stop at Cold, and only raw masters go to Archive. If a retired course must be restorable on request, show a "being restored" message and copy the blob to Hot with high-priority rehydration.

**Interviewer follow-up:** *Why last-access time rather than creation time for the lifecycle rule?*

**Answer:** A video uploaded two years ago might still be the most popular course. Creation-time rules would push it to Cool and charge more on every read. Last-access tracking tiers what nobody watches, and `enableAutoTierToHotFromCool` brings back anything that becomes popular again.

---

### Q7. Explain the Azure SQL Database purchasing models and service tiers. What would you choose for Horizon Shop's orders database?

**Short answer:** There are two purchasing models. **DTU** bundles CPU, memory and IO into one number (Basic, Standard, Premium). **vCore**, which Microsoft recommends, lets you choose compute and storage separately, use Azure Hybrid Benefit and reservations, and pick a tier: **General Purpose** (remote storage, the default), **Business Critical** (local SSD, built-in readable replica, lowest latency) or **Hyperscale** (distributed storage with page servers and a log service, fast scale and up to 30 named replicas). Compute can be **provisioned** or **serverless** (auto-scaling, and on some tiers auto-pause). For Horizon Shop's orders: vCore, **Business Critical or Hyperscale** with zone redundancy, Entra-only authentication, Private Endpoint and a failover group to West Europe.

**Full answer:**

The analogy: DTU is a **set menu**: one price, one size, take it or leave it. vCore is **à la carte**: choose the main (compute), the side (storage) and the speed of service (tier).

**HorizonCloud's month-5 story.** Mangesh created the orders database on DTU Standard S3 because it was the first option in the portal. During a sale, the database hit 100% DTU, but nobody could tell whether CPU, log writes or reads were the bottleneck. Rasika moved it to vCore, where she could see each one separately. Log write throughput was the limit, so the answer was a tier with faster log storage, not just more CPU.

| Tier (vCore) | Storage | HA design | Best for |
|---|---|---|---|
| **General Purpose** | Remote storage | Compute fails over to a new node | Most business apps; good value |
| **Business Critical** | Local SSD | Several replicas, one readable | Low-latency OLTP, heavy log writes |
| **Hyperscale** | Page servers, log service, Azure Storage | Stateless compute, HA and named replicas | Large or fast-growing databases, read scale-out |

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
| Model and tier | vCore; General Purpose for most apps, Business Critical or Hyperscale for the hot OLTP path; serverless for spiky or dev databases | You can see and tune CPU, memory and IO separately. |
| Zones | Zone redundancy on | Survives a datacentre loss inside the region. |
| Geo-DR | Failover group to the paired or chosen secondary region, with the listener endpoint in the connection string | Planned and unplanned failover without changing connection strings. |
| Authentication | Microsoft Entra-only authentication; apps connect with managed identity as contained users | No SQL passwords to leak. |
| Network | Private Endpoint; public network access disabled | Database never reachable from the internet. |
| Protection | TDE (on by default; customer-managed key if required), auditing to Log Analytics, Defender for SQL | Encryption, evidence and threat detection. |
| Backups | Point-in-time restore retention set deliberately; long-term retention for compliance | Defaults may not match your recovery policy. |
| Cost trap | Business Critical where General Purpose would do; forgetting that Hyperscale can't move back to DTU | Test the tier with real load before committing. |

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

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). Tier 2 [Q25](#azs-interview-tier2) compares SQL Database, Managed Instance and SQL Server on a VM. For engine internals, start with the [Databases track](#db-story).

**What great candidates add:**
- Optimized locking is always on in Azure SQL Database and relies on RCSI, which is also on by default. That changes blocking behaviour compared with an on-premises SQL Server.
- Hyperscale's compute is effectively stateless, so scaling up is fast, and named replicas give isolated read capacity for reporting without touching the primary.
- **Elastic pools** share vCores across many small databases, which suits per-tenant databases.

**Red flags:**
- "DTU and vCore are the same, just different names."
- SQL authentication with a shared admin password in app settings.
- A failover group whose app connection string points at the server name, not the listener.

**Interviewer follow-up:** *When would you pick serverless compute?*

**Answer:** For databases that are idle much of the time or very spiky: dev and test, internal tools, a reporting database used in office hours. Serverless scales vCores between a minimum and maximum and bills per second of use. For a busy, steady OLTP database, provisioned compute is cheaper and avoids scale lag. Auto-pause adds resume latency on the first connection, so don't use it on user-facing paths.

**Interviewer follow-up:** *What's the difference between zone redundancy and a failover group?*

**Answer:** Zone redundancy keeps replicas in different availability zones of **one region**, with synchronous replication and automatic failover, so a zone loss is near-invisible. A failover group replicates **asynchronously to another region**, so a regional disaster can lose the last few seconds of writes (a non-zero RPO). You usually want both.

---

### Q8. What are the basics of Azure Cosmos DB, and how would you configure Horizon Insights' learner activity and chat store?

**Short answer:** Azure Cosmos DB is a globally distributed, multi-model NoSQL database. You store JSON items in **containers**, partitioned by a **partition key**, and you pay for throughput in **request units (RU/s)**, either **provisioned** (manual or autoscale) or **serverless**. Limits to remember: a **logical partition** holds up to 20 GB and effectively 10,000 RU/s; a **physical partition** serves up to 10,000 RU/s and 50 GB. There are **five consistency levels** (Strong, Bounded staleness, Session as the default, Consistent prefix, Eventual). For the Horizon Insights assistant's learner activity and chat history: a hierarchical key of `/tenantId` then `/learnerId`, autoscale throughput, Session consistency, zone redundancy, UK South and West Europe with multi-region writes, continuous backup, Entra RBAC with local (key) auth disabled, and Private Endpoint.

**Full answer:**

The analogy: Cosmos DB is a **warehouse with numbered aisles**. The partition key decides which aisle each box goes in. If every box goes in aisle 7, aisle 7 jams while the others stand empty, however many staff (RUs) you pay for.

**HorizonCloud's month-5 story.** The first sketch of the Insights assistant's store partitioned learner activity and chat history on `/tenantId`. It looked logical: most reports are per enterprise customer. In the design review, Rasika pointed at the largest customer: 40,000 learners, enough history to pass the 20 GB logical-partition limit, and enough writers to make one partition hot (HTTP 429s) while the rest of the container's RU/s sat idle. The store went live with a hierarchical key, `/tenantId` then `/learnerId`. Writes spread across many partitions, "this learner's recent history" is a single-partition read, and a tenant-wide report touches only that tenant's partitions.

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
| Partition key | High cardinality, matches the main query filter; hierarchical keys (up to 3 levels, set at creation) for multi-tenant data | Spreads load and keeps queries single-partition. "Change partition keys" is GA (June 2026), but it's a data move, so choose well. |
| Throughput | Autoscale for variable load; serverless for small or bursty dev workloads; burst capacity and priority-based execution on provisioned throughput | Match billing to the traffic shape. |
| Consistency | Session (the default) for user-facing reads-your-own-writes | Stronger levels cost more RUs and latency. |
| Regions | Zone redundancy; a second region for reads and failover; multi-region writes only if you've designed for conflicts | Availability and locality. |
| Backup | Continuous backup (also needed for the "all versions and deletes" change feed) | Point-in-time restore. |
| Identity | Entra data-plane RBAC; `disableLocalAuth: true` | No primary keys in app config. |
| Network | Private Endpoint, public access disabled | Same pattern as SQL and Storage. |
| Indexing | Custom indexing policy excluding paths you never query | Every indexed path costs RUs on write. |
| Cost trap | Fixed high RU/s left on after a launch; cross-partition queries; indexing everything | Autoscale and query design control cost. |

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

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). Partition design and RU economics are covered in depth in [Databases: Cosmos DB partitioning and RU economics](#db-cosmos-partitioning), and consistency in [Cosmos DB modelling and consistency](#db-cosmos-modeling).

**What great candidates add:**
- RU cost depends on item size, indexing and query shape. A point read of a 1 KB item by ID and partition key is the cheapest operation; measure the `x-ms-request-charge` header for everything else.
- Vector search with DiskANN, full-text (BM25) and hybrid search are GA in Cosmos DB for NoSQL, so it can serve as a vector store for small and medium RAG workloads.
- A 429 isn't an outage; the SDK retries. Sustained 429s mean a hot partition or too little throughput.

**Red flags:**
- Partitioning on a low-cardinality value like `/country` or `/status`.
- "Strong consistency everywhere, to be safe."
- Using the primary key in a connection string in 2026.

**Interviewer follow-up:** *How would you spot a hot partition?*

**Answer:** In Azure Monitor, look at normalised RU consumption by partition key range. One range near 100% while others are low is a hot partition. The diagnostic logs (`PartitionKeyStatistics`, `PartitionKeyRUConsumption`) show which key values use most storage and RUs.

**Interviewer follow-up:** *Serverless or autoscale for the production Insights activity store?*

**Answer:** Autoscale. Serverless suits low, bursty traffic, but it doesn't support burst capacity or priority-based execution, and it's designed for single-region accounts (check the current docs for its limits). Learner activity and chat have steady daytime load with peaks across two write regions, which is exactly what autoscale (scaling between 10% and 100% of the maximum) is for.

---

## Integration

### Q9. Service Bus or Queue Storage? When would you use each at HorizonCloud?

**Short answer:** **Queue Storage** is a simple, cheap, very large queue inside a storage account: small messages (64 KB, check the current docs), at-least-once delivery, no ordering guarantees, no dead-letter queue, no topics. **Service Bus** is an enterprise message broker: queues and **topics with subscriptions**, **sessions** for ordered processing, **dead-lettering**, **duplicate detection**, scheduled messages, transactions and larger messages (256 KB on Standard; on Premium 1 MB by default and up to 100 MB per entity over AMQP). Use Queue Storage for simple background jobs where losing ordering and fancy features doesn't matter. Use Service Bus for business commands like "order placed", where you need dead-letters, ordering, fan-out or duplicate protection.

**Full answer:**

The analogy: Queue Storage is a **pigeonhole** on the wall. Service Bus is a **post office** with recorded delivery, a returns desk (dead-letter queue), sorting by customer (sessions) and mailing lists (topics).

**HorizonCloud's month-1 story.** Before you joined, Mangesh used a storage queue for Horizon Shop's "payment captured" messages. A consumer deployment shortened the visibility timeout while the payment provider was slow, so messages reappeared and a second consumer processed them again: 14 customers got two confirmation emails. A malformed message also kept failing and reappearing, with no dead-letter queue to catch it. Payment events moved to Service Bus with duplicate detection, sessions and `maxDeliveryCount` set to 10. Thumbnail generation stayed on Queue Storage, where it belongs.

| Need | Queue Storage | Service Bus |
|---|---|---|
| Simple background work queue | Yes, cheapest | Overkill |
| Dead-letter queue | No, build it yourself | Built in |
| FIFO per customer or order | No | Sessions |
| Publish once, many subscribers | No | Topics and subscriptions |
| Duplicate detection | No | Yes, within a time window |
| Large messages | Small only | Standard 256 KB; Premium up to 100 MB over AMQP |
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
| Tier | Premium for production (dedicated resources, Private Endpoint, larger messages, geo options); Standard for dev | Predictable latency and private networking. |
| Identity | Entra RBAC (Azure Service Bus Data Sender and Receiver roles), local SAS auth disabled | No connection strings. |
| Network | Private Endpoint, public access disabled | As for every data service. |
| Entities | `maxDeliveryCount`, dead-lettering on expiry, duplicate detection where producers retry, sessions only when you need ordering | Each feature has a cost; turn on what you need. |
| Protocol | AMQP through the current SDKs; SBMP was retired on 30 September 2026 | Old WindowsAzure.ServiceBus clients that used SBMP stop working. |
| Alerts | Active message count, dead-letter count, oldest message age | A growing DLQ is an incident nobody sees otherwise. |
| Cost trap | Premium messaging units left scaled up after a peak | Scale messaging units with load. |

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

> 🔗 **Deep dive:** [Chapter 5 · Messaging, events, APIs and workflows](#azs-integration). For sessions, dead-lettering and delivery guarantees in depth, read [Messaging: Azure Service Bus](#messaging-service-bus). Tier 2 [Q28](#azs-interview-tier2) compares Service Bus, Event Grid and Event Hubs.

**What great candidates add:**
- Both are at-least-once. Consumers must be **idempotent** whichever you choose; duplicate detection only catches producer-side duplicates inside its window.
- Service Bus **peek-lock** plus `Complete` after the work commits is the safe receive pattern. `ReceiveAndDelete` loses messages if the consumer crashes.
- For messages bigger than the tier allows, use the **claim-check** pattern: store the payload in Blob Storage and send a reference.

**Red flags:**
- "Service Bus guarantees exactly-once, so we don't need idempotency."
- Sessions on every queue "for ordering" when nothing needs order (sessions limit parallelism).
- No alert on the dead-letter queue.

**Interviewer follow-up:** *Why might you still choose Queue Storage today?*

**Answer:** Cost and simplicity at very large volume, when you don't need dead-lettering, ordering or fan-out: thumbnail jobs, cache warm-ups, fire-and-forget tasks where a retry is harmless. It also lives in a storage account you already have, with the same Private Endpoint and RBAC model.

**Interviewer follow-up:** *An old .NET Framework service stopped sending messages in October 2026. What do you check first?*

**Answer:** Whether it uses the legacy `WindowsAzure.ServiceBus` client over SBMP, which was retired on 30 September 2026. Move it to `Azure.Messaging.ServiceBus` over AMQP (or AMQP over WebSockets on port 443 if firewalls block 5671).

---

## Security and identity

### Q10. How would you configure Key Vault for production at HorizonCloud, and what changed recently?

**Short answer:** Key Vault stores **secrets, keys and certificates** and controls access through Entra ID. For production: the **Azure RBAC** permission model (now the default for new vaults created with control-plane API version 2026-02-01 or later), **soft delete** (always on) and **purge protection** turned on, a **Private Endpoint** with public access disabled, one vault per application per environment, least-privilege data-plane roles (for example **Key Vault Secrets User** for apps), diagnostic logs to Log Analytics, and Event Grid events for near-expiry. Use the **Premium** tier when keys must be HSM-backed (FIPS 140-3 Level 3), or **Managed HSM** for a single-tenant HSM. All control-plane API versions before 2026-02-01 retire on **27 February 2027**, so old templates and tools need updating.

**Full answer:**

The analogy: Key Vault is a **bank's safe-deposit room**. RBAC is the list at the door saying who can open which box. Soft delete is the bank keeping emptied boxes for 90 days. Purge protection means even the bank manager can't destroy a box before that period ends.

**HorizonCloud's month-2 story.** Mangesh had one vault, `kv-hzn-shared-prod-uks`, shared by every app and every environment, using access policies that granted "Get, List, Set, Delete" on secrets to everyone. Dev code could read production payment-partner secrets. Rasika split it into one vault per app per environment and switched to RBAC, so access is just another role assignment, visible in the same place as every other permission.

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
| Model | `enableRbacAuthorization: true` (the default for new vaults from API 2026-02-01) | One permission system; supports PIM and Conditional Access on admin roles. |
| Scope | One vault per app per environment per region | Small blast radius; RBAC at vault scope stays simple. |
| Roles | Apps: Key Vault Secrets User or Crypto User. Pipelines: Secrets Officer on their own vault only. Humans: Key Vault Administrator through PIM | Least privilege. |
| Recovery | Soft delete (on by default), retention set (7 to 90 days), **purge protection on** | Stops a malicious or mistaken purge. |
| Network | Private Endpoint, public network access disabled | Data-plane calls only from your network. |
| Tier | Standard for software keys; Premium for HSM-backed keys; Managed HSM for single-tenant HSM and stricter compliance | Match key protection to the requirement. |
| Monitoring | Diagnostic settings for `AuditEvent` to Log Analytics; alerts on denied access spikes | Evidence for audits and early warning. |
| Cost trap | Every secret read is a billable operation; apps that read on every request | Cache secrets in the app, or use App Service Key Vault references. |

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

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). The full Key Vault standard and rotation design are in [Security: Key Vault for the secrets that must exist](#sec-managed-identity/h-key-vault-for-the-secrets-that-must-exist).

**What great candidates add:**
- The best secret is one you don't have. Before storing a connection string, ask whether the target supports Entra auth with a managed identity (SQL, Storage, Service Bus, Cosmos DB, Event Hubs all do).
- Purge protection can't be turned off once on, and a vault name stays reserved during the retention period. Plan names so redeploys don't collide.
- App Service and Functions **Key Vault references** (`@Microsoft.KeyVault(SecretUri=...)`) resolve secrets with the app's identity and refresh them, so code never handles the vault directly.

**Red flags:**
- One shared vault for all environments.
- Access policies granting "all permissions" to a group of developers.
- Purge protection off "so we can clean up quickly".

**Interviewer follow-up:** *An old Bicep module creates vaults with an API version from 2023. What happens after 27 February 2027?*

**Answer:** Control-plane calls with API versions before 2026-02-01 stop working, so the deployment fails. Update the module to 2026-02-01 or later. Be aware that the newer API defaults `enableRbacAuthorization` to true, so if the module relied on access policies without setting the flag, the new vault's access model changes. Set the property explicitly either way. Data-plane calls (reading secrets) aren't affected.

**Interviewer follow-up:** *When would you choose Managed HSM over Key Vault Premium?*

**Answer:** Both now protect keys in FIPS 140-3 Level 3 validated HSMs. Choose Managed HSM when you need a **single-tenant** HSM pool with its own security domain that you control, local RBAC on individual keys, or higher key-operation throughput, typically for regulated encryption keys (customer-managed keys for many services). Key Vault Premium is multi-tenant and cheaper, and fine for most HSM-backed keys.

---

### Q11. What is a managed identity, and how would HorizonCloud use system-assigned and user-assigned identities?

**Short answer:** A **managed identity** is an Entra ID service principal that Azure creates and manages for a resource. The resource gets tokens from a local endpoint (IMDS at `169.254.169.254` on VMs, or an identity endpoint on App Service, Functions and Container Apps), so there's **no secret to store or rotate**. A **system-assigned** identity lives and dies with one resource. A **user-assigned** identity is a standalone resource you can attach to several resources, create before them, and use with **federated identity credentials**. You grant it data-plane roles (for example Storage Blob Data Reader) and use `ManagedIdentityCredential` or `DefaultAzureCredential` in code. HorizonCloud uses system-assigned for single apps and user-assigned where several replicas or a blue-green pair share access, or where permissions must exist before the resource does.

**Full answer:**

The analogy: a managed identity is a **staff badge printed by the building**. You never handle a password; the badge reader (Entra) trusts it because the building issued it. A system-assigned badge is shredded when the employee leaves. A user-assigned badge belongs to a role, like "night security", and can be handed to whoever fills it.

**HorizonCloud's month-2 story.** Mangesh's apps used storage account keys and a SQL password stored in app settings. One key ended up in a public sample repository. Rotating it broke three apps at once, because nobody knew which apps used it. After the move to managed identities, there was nothing to leak and nothing to rotate, and every permission was visible as a role assignment.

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
| Lifecycle | Tied to one resource | Independent resource |
| Shared across resources | No | Yes |
| Exists before the resource | No | Yes, so you can grant roles first |
| Federated identity credentials | No | Yes |
| Best for | One app, one set of permissions | Scale sets, blue-green pairs, ACA apps, GitHub Actions and AKS workload identity |

**Production configuration**

| Area | Setting | Why |
|---|---|---|
| Choice | System-assigned by default; user-assigned where sharing, pre-provisioning or federation matters | Keeps the model simple. |
| Roles | Data-plane roles at the smallest scope (a container, a queue, a vault) | Least privilege. |
| Code | `ManagedIdentityCredential` with an explicit client ID for user-assigned identities in production | `DefaultAzureCredential` tries several sources and can pick the wrong one. |
| Data services | Disable local auth (keys, SAS, SQL logins) once identities work | Otherwise the old keys remain a backdoor. |
| Governance | Azure Policy to audit or deny local auth on Storage, Service Bus, Cosmos DB and others | Stops regression. |
| Trap | Tokens are cached (often for many hours), so a removed role can keep working until the token expires | Plan role removals; don't rely on instant revocation. |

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

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). The full mechanism, including token caching and federation, is in [Security: system-assigned vs user-assigned](#sec-managed-identity/h-system-assigned-vs-user-assigned) and [DefaultAzureCredential vs ManagedIdentityCredential](#sec-managed-identity/h-defaultazurecredential-vs-managedidentitycredential).

**What great candidates add:**
- A managed identity can itself be a **federated identity credential** for another app registration (GA since May 2025), which removes the last client secrets in cross-tenant scenarios.
- On a VM, the IMDS endpoint requires the `Metadata: true` header and rejects requests with `X-Forwarded-For`, which is the built-in defence against SSRF stealing tokens.
- For Azure SQL, the identity also needs a **contained database user** (`CREATE USER [name] FROM EXTERNAL PROVIDER`) and database roles; an Azure RBAC role alone isn't enough.

**Red flags:**
- "Managed identity is just a service principal with a secret Azure hides." (There's no secret you can extract or leak.)
- Granting Contributor at subscription scope to an app identity "so it works".
- Using `DefaultAzureCredential` in production without knowing which credential it picked.

**Interviewer follow-up:** *Why would a blue-green deployment pair use one user-assigned identity?*

**Answer:** Both colours need identical permissions. With system-assigned identities you'd have to grant every role twice and remember to clean up. With one user-assigned identity, the roles are granted once, before either colour exists, and the new colour works the moment it starts.

**Interviewer follow-up:** *You removed an app's role on a storage account, but it can still read blobs ten minutes later. Is RBAC broken?*

**Answer:** No. The app holds a cached access token issued before the change, and the token stays valid until it expires. Role assignment changes also take a little time to propagate. For an urgent cut-off, also block the path another way (network rules, disabling the identity or restarting the app to drop the token cache) and accept that token lifetime is part of your revocation design.

---
## Operations and governance

### Q12. What are the building blocks of Azure Monitor, and what's the minimum you'd set up for a new HorizonCloud app?

**Short answer:** Azure Monitor collects two main kinds of data. **Metrics** are lightweight numbers over time, kept for a short period and great for fast alerts. **Logs** are detailed records in a **Log Analytics workspace**, queried with KQL. **Application Insights** is the application layer (requests, dependencies, exceptions, traces), and it's now always workspace-based (classic resources were retired in February 2024). For new .NET, Node.js and Python apps, Microsoft now points to the **Microsoft OpenTelemetry Distro**; Java stays on the Azure Monitor OpenTelemetry Distro. The minimum for a new app: a shared workspace per environment, **diagnostic settings** on every resource, Application Insights with OpenTelemetry, a few **alert rules** wired to **action groups**, and table plans (Analytics, Basic, Auxiliary / Lake) chosen to control cost.

**Full answer:**

The analogy: metrics are your car's **dashboard dials**; logs are the **black-box recorder**. You glance at the dials constantly and open the recorder when something goes wrong.

**HorizonCloud's month-4 story.** Horizon Shop's checkout failed for 40 minutes before a customer tweeted about it. There were no alerts, and half the resources had no diagnostic settings, so the logs that would have explained it didn't exist. Rasika's standard now says: no resource reaches production without diagnostic settings, and every user-facing app has availability and failure-rate alerts.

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
| Workspace | One Log Analytics workspace per environment (or per region for data residency) | Correlate across services; control access with resource-context RBAC. |
| App telemetry | Workspace-based Application Insights, Microsoft OpenTelemetry Distro, sampling tuned | Vendor-neutral instrumentation, one SDK. |
| Resource logs | Diagnostic settings on every resource, enforced by Azure Policy | Logs you didn't collect can't be queried later. |
| Table plans | Analytics for tables you alert on; Basic or Auxiliary / Lake for high-volume, rarely queried logs | Moving a table to Auxiliary / Lake stops its alerts, and you can switch a table's plan only once a week. |
| Alerts | Metric alerts for fast signals, log search alerts for richer conditions, all to action groups | Someone must actually be told. |
| Cost trap | Verbose debug logs ingested at Analytics rates; no daily cap or sampling | Ingestion is the main cost driver. |

```bash
az monitor log-analytics workspace create -g rg-horizon-monitor-prod-uks -n log-horizon-prod-uks --retention-time 30
az monitor app-insights component create -g rg-horizon-shop-prod-uks -a appi-horizon-shop-prod-uks \
  -l uksouth --workspace "$LAW_ID"
az monitor diagnostic-settings create -n to-log --resource "$KV_ID" --workspace "$LAW_ID" \
  --logs '[{"categoryGroup":"audit","enabled":true}]' --metrics '[{"category":"AllMetrics","enabled":true}]'
```

> 🔗 **Deep dive:** [Chapter 7 · Observability, DevOps and developer platform services](#azs-observability-devops). For instrumentation, SLOs and KQL in depth, see the Observability and SRE track: [Azure Monitor](#sre-azure-monitor) and [KQL](#sre-kql).

**What great candidates add:**
- Direct **OTLP ingestion** into Azure Monitor is GA, so an OpenTelemetry Collector can send straight to it.
- **Azure Monitor managed service for Prometheus** stores metrics in an Azure Monitor workspace (a different resource from a Log Analytics workspace) with 18-month retention, which suits AKS and Container Apps.
- Alert on **symptoms users feel** (failure rate, latency, queue age), not on every CPU spike.

**Red flags:**
- "Application Insights is enough; we don't need resource logs."
- Classic Application Insights or OpenCensus in new code.
- Hundreds of alerts that page nobody, or everybody.

**Interviewer follow-up:** *Jeevan says the Log Analytics bill doubled. Where do you look first?*

**Answer:** The `Usage` table, grouped by `DataType`, to find which tables grew. Then the sources writing them: usually verbose app traces, container stdout or a chatty diagnostic category. Fix it with sampling, data collection rule transformations that drop noise before ingestion, and cheaper table plans for logs you rarely query.

**Interviewer follow-up:** *Metric alert or log search alert for "checkout failure rate above 2%"?*

**Answer:** If the failure rate is available as a metric (Application Insights failed-request metrics), a metric alert evaluates faster and costs less. Use a log search alert when you need logic a metric can't express, such as excluding test traffic or joining two tables.

---

### Q13. What is Azure App Configuration, and how does it fit alongside Key Vault?

**Short answer:** App Configuration is a managed, central **settings and feature-flag store**. Apps read key-values (with **labels** for environments or versions), refresh them at runtime without a redeploy, and evaluate **feature flags** for gradual rollouts. Secrets stay in Key Vault; App Configuration holds **Key Vault references** that the client resolves with the app's identity. Tiers are **Free, Developer, Standard and Premium**. Free and Developer have **no SLA**, so production uses Standard or Premium, which also add Private Link, customer-managed keys, soft delete and geo-replication. Feature flags and snapshots are available in every tier.

**Full answer:**

The analogy: App Configuration is the **noticeboard** everyone checks for today's rules; Key Vault is the **safe** next to it. The noticeboard can say "the payment partner's key is in safe box 12", but never prints the key.

**HorizonCloud's month-9 story.** On the Friday before Black Friday, a release of Horizon Shop's basket service with new discount code went to everyone at once and broke checkout for 7% of users. Rolling back meant a 40-minute redeploy. With App Configuration, the next release went out behind a feature flag at 5% of users, then 25%, then 100%, and turning it off took seconds.

```mermaid
flowchart LR
  APP["Azure App Service<br/>managed identity"] -->|"read and refresh"| AC["App Configuration<br/>Standard, Private Endpoint"]
  AC -->|"Key Vault reference"| KV["Key Vault"]
  APP -->|"resolve secret"| KV
  DEV["Pipeline"] -->|"import settings and flags"| AC
```

| Area | Setting | Why |
|---|---|---|
| Tier | Standard or Premium in production; Free or Developer for experiments (no SLA) | SLA, Private Link, soft delete, CMK and geo-replication are Standard and Premium only. |
| Access | Entra RBAC (App Configuration Data Reader for apps); access keys disabled | No connection strings. |
| Network | Private Endpoint, public access disabled | Same as other data services. |
| Structure | Key prefixes per app, labels per environment, snapshots for release baselines | Predictable reads and easy rollback. |
| Refresh | A sentinel key that triggers refresh, with a sensible cache interval | Avoids hammering the store and avoids partial updates. |
| Resilience | Geo-replication for multi-region apps; soft delete and purge protection | Config outage shouldn't be an app outage. |
| Cost trap | Apps polling every key every few seconds | Requests are metered; refresh by sentinel. |

```bash
az appconfig create -g rg-horizon-platform-prod-uks -n appcs-horizon-prod-uks -l uksouth \
  --sku Standard --disable-local-auth true --enable-purge-protection true
az appconfig feature set -n appcs-horizon-prod-uks --feature NewCheckout --label prod
az appconfig kv set-keyvault -n appcs-horizon-prod-uks --key Shop:PaymentPartner:ApiKey --label prod \
  --secret-identifier "https://kv-horizon-shop-prod-uks.vault.azure.net/secrets/partner-api-key"
```

> 🔗 **Deep dive:** [Chapter 7 · Observability, DevOps and developer platform services](#azs-observability-devops) covers App Configuration with deployment practices. For flags in release strategies, see [Services: zero-downtime deployments](#services-deployments).

**What great candidates add:**
- Feature flags are temporary. Track them and delete them after rollout, or they become permanent, untested branches.
- App Configuration can push change events to Event Grid, so apps can refresh on change rather than poll.
- Keep startup resilient: if the store is unreachable, the app should start with last-known or default values and log loudly.

**Red flags:**
- Putting secrets directly into App Configuration values.
- Free tier in production.
- Feature flags with no owner and no removal date.

**Interviewer follow-up:** *Why use a sentinel key for refresh?*

**Answer:** If an app refreshes keys one by one, it can read half of a related change (a new URL with an old timeout). With a sentinel, you update all the keys first and the sentinel last. Apps watch only the sentinel, and when it changes they reload everything together.

**Interviewer follow-up:** *Why not put all configuration in App Service app settings?*

**Answer:** App settings are per app and change through a deployment or restart. App Configuration shares settings across many apps, supports labels and snapshots, refreshes at runtime, and adds feature flags with targeting. Use app settings for the few bootstrap values, such as the App Configuration endpoint.

---

### Q14. What is Azure Policy, and how would you use it to keep HorizonCloud's standards enforced?

**Short answer:** Azure Policy evaluates resources against **rules** (policy definitions), grouped into **initiatives**, and **assigned** at a management group, subscription or resource group scope. Each rule has an **effect**: there are 11 (`addToNetworkGroup`, `append`, `audit`, `auditIfNotExists`, `deny`, `denyAction`, `deployIfNotExists`, `disabled`, `manual`, `modify` and `mutate`). `deny` blocks non-compliant deployments, `audit` reports them, and `deployIfNotExists` and `modify` fix them using a managed identity and **remediation tasks**. HorizonCloud assigns initiatives at the management-group level: allowed regions (UK South and West Europe), no public network access on data services, diagnostic settings everywhere, local auth disabled, and Private DNS zone groups for Private Endpoints.

**Full answer:**

The analogy: Azure Policy is the **building regulations office**. RBAC decides *who* may build. Policy decides *what* may be built, whoever is building it.

**HorizonCloud's month-3 story.** Rasika wrote a standard: "no public storage accounts". Two weeks later, Mangesh created one for a quick demo, because the portal still let him. A written standard without enforcement is a suggestion. The next day the standard became a `deny` policy, and the portal showed a clear error instead.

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
| Scope | Assign at management groups, inherited by subscriptions | New subscriptions are covered automatically. |
| Rollout | Start with `audit`, review compliance, then switch to `deny` | Avoids breaking existing pipelines on day one. |
| Remediation | `deployIfNotExists` and `modify` assignments with a managed identity and the right roles; run remediation tasks for existing resources | New resources are fixed automatically; old ones need a task. |
| Exceptions | Policy **exemptions** with an expiry date and a reason | Visible, time-boxed exceptions instead of disabled policies. |
| As code | Definitions and assignments in Bicep or Terraform, tested in a sandbox management group | Policy is code; treat it so. |
| Trap | `deny` on a property some deployment tools don't set, which blocks unrelated deployments | Test with the real pipelines first. |

```bash
az policy assignment create -n deny-public-storage --display-name "Storage: no public network access" \
  --scope "/providers/Microsoft.Management/managementGroups/mg-horizon-landingzones" \
  --policy "$POLICY_DEFINITION_ID" --params '{"effect":{"value":"Deny"}}'

az policy state summarize --management-group mg-horizon-landingzones
```

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). Effects, evaluation order and deployment stacks are covered in [Azure: Policy, RBAC and deployment stacks](#az-governance-policy).

**What great candidates add:**
- Evaluation order matters: `disabled`, then `append` and `modify`, then `deny`, then `audit`, with `auditIfNotExists` and `deployIfNotExists` running after the resource provider succeeds.
- **Azure Blueprints** retires on 31 January 2027 (with phased restrictions during 2026). Template specs plus **deployment stacks** are the replacement, and stacks' deny settings protect deployed resources.
- There's no effect called `addToNetworkSecurityGroup`; the real one is `addToNetworkGroup`, used by Azure Virtual Network Manager.

**Red flags:**
- "We'll enforce standards through code review." (Portal and CLI changes skip review.)
- Assigning `deny` straight to production without an audit phase.
- Disabling a policy instead of creating a scoped, expiring exemption.

**Interviewer follow-up:** *A `deployIfNotExists` policy shows resources as non-compliant but never fixes them. Why?*

**Answer:** DINE fixes **new or updated** resources automatically. Existing resources need a **remediation task**. Also check that the assignment's managed identity has the roles the deployment needs (for example, Private DNS Zone Contributor on the hub zones), or remediation fails quietly.

**Interviewer follow-up:** *RBAC or Policy to stop people creating resources in East US?*

**Answer:** Policy, with an allowed-locations definition. RBAC grants actions on scopes; it can't express "create, but only in these regions". Use both: RBAC for who may deploy, Policy for what's allowed.

---

## Edge and caching

### Q15. What is Azure Front Door, and how would you configure it in front of Horizon Shop?

**Short answer:** Azure Front Door is Microsoft's **global layer-7 entry point**: a global edge network (DNS steers each user to a nearby point of presence) that terminates TLS close to the user, caches static content, applies a **web application firewall (WAF)**, and routes requests to the healthiest, fastest **origin** in an origin group. There are two current tiers: **Standard** (CDN, routing, custom WAF rules) and **Premium** (adds managed WAF rule sets, bot protection and **Private Link origins**). **Front Door (classic)** retires on 31 March 2027 and accepts no new profiles. For Horizon Shop: Premium, a WAF policy in prevention mode with the managed Default Rule Set (DRS 2.2 is GA on Front Door) and rate limits, origins in UK South and West Europe, Private Link to the origins, and caching rules for images and scripts.

**Full answer:**

The analogy: Front Door is a **chain of international airport arrival halls**. Visitors land at the nearest one, get checked at security (WAF), and are sent on the fastest open road (Microsoft's backbone) to whichever city office (origin) is open.

**HorizonCloud's month-6 story.** Horizon Shop's EU customers saw slow page loads, and a bot scraped product prices every few seconds. Front Door Premium fixed both: cached product images at the edge, and a WAF rate-limit rule plus bot protection that dropped the scraper's traffic before it reached App Service.

```mermaid
flowchart LR
  U["Shoppers in the UK and EU"] --> AFD["Azure Front Door<br/>Premium with WAF"]
  AFD -->|"Private Link, priority 1"| UKS["Azure App Service<br/>UK South"]
  AFD -->|"Private Link, priority 2"| WEU["Azure App Service<br/>West Europe"]
  AFD -->|"cached"| ST["Storage Account<br/>product images"]
```

| Area | Setting | Why |
|---|---|---|
| Tier | Premium for production apps with sensitive origins; Standard for simple static sites | Private Link origins and managed rule sets are Premium. |
| WAF | Policy in **prevention** mode after a detection-mode trial; managed DRS (2.2 is GA on Front Door), bot manager, rate-limit rules | Blocks attacks at the edge. |
| Origin lock-down | Private Link origins with public access off, or App Service access restrictions on the `AzureFrontDoor.Backend` service tag **plus** the `X-Azure-FDID` header check | Stops attackers going around the WAF. |
| Health | Health probes on a lightweight endpoint; sensible sample sizes | Fast, accurate failover. |
| Caching | Cache rules for static paths, query-string behaviour set deliberately, compression on | Speed and lower origin load. |
| TLS | Managed certificates or your own in Key Vault; minimum TLS 1.2 | Certificate renewal without surprises. |
| Cost trap | Caching disabled for static assets; WAF logs at full volume | Cache hits are cheaper than origin hits. |

```bash
az afd profile create -g rg-horizon-edge-prod -n afd-horizon-prod --sku Premium_AzureFrontDoor
az afd endpoint create -g rg-horizon-edge-prod --profile-name afd-horizon-prod -n shop --enabled-state Enabled
az afd origin-group create -g rg-horizon-edge-prod --profile-name afd-horizon-prod -n og-shop \
  --probe-request-type GET --probe-protocol Https --probe-path /healthz --probe-interval-in-seconds 30 \
  --sample-size 4 --successful-samples-required 3 --additional-latency-in-milliseconds 50
```

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). For edge routing, Standard vs Premium and WAF rule sets in depth, read [Azure: Front Door Standard vs Premium](#az-load-balancing/h-front-door-standard-vs-premium). Tier 2 [Q17](#azs-interview-tier2) compares Front Door with the other load balancers.

**What great candidates add:**
- Front Door is HTTP(S) only. For TCP or UDP at global scale, look at the cross-region Load Balancer.
- Checking the service tag alone isn't enough, because other customers' Front Door profiles share those IPs. The `X-Azure-FDID` header ties traffic to **your** profile.
- **Azure CDN Standard from Microsoft (classic)** retires on 30 September 2027; its features live in Front Door Standard and Premium.

**Red flags:**
- Leaving the origin's public endpoint open "because Front Door is in front".
- Running the WAF in detection mode for ever.
- Putting Traffic Manager in front of Front Door "for extra availability".

**Interviewer follow-up:** *Why start the WAF in detection mode?*

**Answer:** Managed rules can flag legitimate traffic, such as rich-text fields or unusual headers. Detection mode logs what would be blocked, so you can add targeted exclusions. After a week or two of clean logs, switch to prevention. Skipping this step is how a WAF blocks checkout on launch day.

**Interviewer follow-up:** *What's the migration path for a team still on Front Door (classic)?*

**Answer:** Microsoft provides a migration from classic to Standard or Premium. Plan it well before 31 March 2027. Map routing rules to routes and rule sets, recreate WAF policies in the new format, test custom domains and certificates, and cut DNS over with a low TTL.

---

### Q16. What is Azure Managed Redis, which tier would you choose, and why does it matter now?

**Short answer:** Azure Managed Redis is Microsoft's current managed Redis service, built on Redis Enterprise. It has four tiers sized by **memory-to-vCPU ratio**: **Memory Optimized** (8:1), **Balanced** (4:1), **Compute Optimized** (2:1), and **Flash Optimized** (RAM plus NVMe, in preview). Redis 7.4 is the default, with 8.2 in preview. It matters now because **Azure Cache for Redis is retiring**: Enterprise and Enterprise Flash on **31 March 2027**, and Basic, Standard and Premium on **30 September 2028**. For Horizon Shop's session and catalogue cache: **Balanced**, high availability on, Entra authentication, Private Endpoint and TLS only. If you need vector search (for example, the APIM semantic cache), avoid Flash Optimized, which has no Search module (it's in preview, so check the current docs).

**Full answer:**

The analogy: Redis is the **sticky-note pad on your monitor**: faster than opening the filing cabinet (the database), but small and not the official record.

**HorizonCloud's month-5 story.** In month 1 Mangesh had created an Azure Cache for Redis Premium instance for each product, for sessions and the product catalogue. In month 5 Rasika forwarded the retirement notice. Her decision: every new cache is Azure Managed Redis, starting with the semantic cache Manasi needed, and the three Premium caches move to one shared Azure Managed Redis cache in month 6. None was on Enterprise, so nothing was due before 2028, but waiting would only have meant building the new caches on the old service and migrating twice. The full migration story is Tier 2 [Q27](#azs-interview-tier2).

```mermaid
flowchart LR
  APP["Azure App Service<br/>Horizon Shop"] -->|"cache-aside"| AMR["Azure Managed Redis<br/>Balanced, HA, Private Endpoint"]
  APP -->|"on miss"| SQL["Azure SQL Database"]
  APIM["API Management<br/>semantic cache"] --> AMR2["Azure Managed Redis<br/>non-Flash tier"]
```

| Tier | Memory to vCPU | Fits |
|---|---|---|
| **Memory Optimized** | 8:1 | Large datasets, modest throughput |
| **Balanced** | 4:1 | Most app caches and session stores |
| **Compute Optimized** | 2:1 | High throughput on smaller datasets |
| **Flash Optimized** (preview) | RAM plus NVMe | Very large, cost-sensitive datasets; no Search, Bloom or TimeSeries modules |

| Area | Setting | Why |
|---|---|---|
| Tier and size | Balanced for general caching; size from real memory and operations-per-second tests | Ratio matters more than raw memory. |
| Availability | High availability on (replicated); zone placement where supported; active geo-replication if multi-region (check the current docs) | A cache restart shouldn't stampede the database. |
| Access | Entra ID authentication with managed identity; access keys disabled where possible | No cache passwords in config. |
| Network | Private Endpoint, public access disabled, TLS only | Data in transit and isolation. |
| Data | Persistence only if the cache is rebuilt slowly; eviction policy set deliberately | A cache isn't a database. |
| Cost trap | Over-sizing "for safety"; paying for Flash Optimized when the dataset fits in RAM | Measure hit rate and memory use. |

```bash
# Shape only: check the current CLI extension and SKU names
az redisenterprise create -g rg-horizon-shared-prod-uks -n amr-horizon-cache-prod-uks -l uksouth \
  --sku Balanced_B5 --public-network-access Disabled
```

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). For semantic caching at the AI gateway, see [LLMOps: AI FinOps and semantic caching](#llmops-finops).

**What great candidates add:**
- Cache-aside needs a stampede defence: when a hot key expires, use a short lock or "early refresh" so a thousand requests don't all hit SQL at once.
- Client libraries must handle failover and reconnects; test what your app does during a patch event.
- Azure Managed Redis uses a different endpoint and port scheme from Azure Cache for Redis, so a migration changes connection settings, not just the SKU (check the current docs).

**Red flags:**
- "Redis is our database." (Unless you've designed persistence and recovery, it isn't.)
- Starting a new project on Azure Cache for Redis in 2026.
- Choosing Flash Optimized for a vector or semantic cache.

**Interviewer follow-up:** *Why do Enterprise-tier customers need to move first?*

**Answer:** Azure Cache for Redis Enterprise and Enterprise Flash retire on 31 March 2027 and are disabled from 1 April 2027, eighteen months before the Basic, Standard and Premium tiers. That's only a few months away, so Enterprise caches need a migration plan and a cut-over date now.

**Interviewer follow-up:** *How do you size the cache?*

**Answer:** From measurement, not guesses. Estimate the working set (hot keys times average value size, plus overhead), then load-test with real access patterns to find operations per second and latency at peak. Pick the tier by the ratio you need (memory-heavy or compute-heavy), and leave headroom for replication and fragmentation.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Recommended Functions plan for new Linux apps? | Flex Consumption (GA, Linux-only). |
| Linux Consumption retires? | After 30 September 2028; no new features since 30 September 2025. |
| App Service Premium v4? | GA since September 2025, up to 32 vCPU / 256 GB with NVMe local storage. |
| ACA serverless GPUs? | GA on Consumption GPU profiles (A100 and T4), scale to zero, per-second billing. |
| Default outbound access? | Retired 31 March 2026; new subnets are private, so add NAT Gateway. |
| NSG rule priority range? | 100 to 4096, lowest number wins. |
| Private Endpoint must-haves? | Endpoint, `privatelink` zone linked to every client VNet, zone group, then public access off. |
| Blob minimum retention days? | Cool 30, Cold 90, Archive 180. |
| Azure SQL recommended purchasing model? | vCore. |
| Hyperscale named replicas? | Up to 30 per primary. |
| Cosmos DB logical partition limits? | 20 GB and effectively 10,000 RU/s. |
| Cosmos DB default consistency? | Session. |
| Service Bus Standard message size? | 256 KB; Premium up to 100 MB per entity over AMQP. |
| SBMP retired? | 30 September 2026. |
| Key Vault default for new vaults? | Azure RBAC, from control-plane API 2026-02-01. |
| Old Key Vault control-plane APIs retire? | 27 February 2027. |
| Managed identity that supports federation? | User-assigned. |
| App Configuration tiers without an SLA? | Free and Developer. |
| Azure Policy effects count? | 11, including `denyAction`, `manual` and `mutate`. |
| Blueprints retire? | 31 January 2027; use template specs and deployment stacks. |
| Front Door (classic) retires? | 31 March 2027. |
| Azure Cache for Redis retirement? | Enterprise 31 March 2027; Basic, Standard and Premium 30 September 2028. |
| Azure Managed Redis tier with no vector search? | Flash Optimized. |

## Where to go next

- [Tier 2](#azs-interview-tier2): service comparisons, networking, storage and messaging trade-offs, including the NAT Gateway and SNAT question.
- [Tier 3](#azs-interview-tier3): multi-service production scenarios.
- Start of the track: [the HorizonCloud story and Azure service map](#azs-story) and [the master chooser](#azs-chooser).
- Chapters: [compute](#azs-compute), [networking](#azs-networking), [storage](#azs-storage), [databases](#azs-databases), [integration](#azs-integration), [security](#azs-security), [observability and DevOps](#azs-observability-devops), [AI and data](#azs-ai-data).
- Related tracks: [Services: where do services live?](#services-compute), [Azure: hub-and-spoke](#az-hub-spoke), [Azure: private endpoints and DNS](#az-private-endpoints-dns), [Security: managed identities and Key Vault](#sec-managed-identity), [Messaging: Service Bus](#messaging-service-bus), [Databases: Cosmos DB partitioning](#db-cosmos-partitioning), [AKS vs Azure Container Apps](#k8s-aks-vs-aca).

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
