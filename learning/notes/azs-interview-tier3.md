---
title: Interview bank · Tier 3, multi-service production scenarios
track: Azure Services Field Guide
date: 2026-12-02
summary: Eighteen principal-level Azure scenarios, from a 20× Black Friday spike and a private-by-default estate to RPO-zero payments, two service retirements, an AI gateway and an EU residency design, each answered with HorizonCloud architectures, key configuration, red flags and hard follow-ups.
---

## In short

Tier 1 checked that you know what each Azure service is for. Tier 2 checked that you can choose between two of them and explain the trade-off. Tier 3 checks whether **you can combine eight services into one system that survives its worst day**, and say what it costs, what it can't do and how you'd move to it without an outage.

These 18 questions (Q39 to Q56) are the ones a principal Azure architect, a cloud solutions lead or a staff platform engineer gets in a final round. Each is a scenario. No single answer is right, but some answers are clearly better than others. The difference is rarely product knowledge. It's **judgement**: which service you didn't pick, which limit you checked first, which retirement date you planned around, and how you'd know the design was failing.

Every answer uses **HorizonCloud**, the UK and EU company from this track. It runs three products: **Horizon Shop** (commerce), **Horizon Learn** (video learning) and **Horizon Insights** (analytics plus an AI assistant). Production lives in UK South (`-prod-uks`) and West Europe (`-prod-weu`). Every £ figure is illustrative.

> **When these happen.** Most scenarios are set in HorizonCloud's second year. HorizonCloud ran **no AKS in year one** ([Chapter 1](#azs-compute)); its first cluster arrived in month 13 for a product that needed a Kubernetes operator ([Tier 2, Q38](#azs-interview-tier2/h-q38-azure-container-apps-or-aks-for-horizon-learn-s-growing-set-of-services)). So where an answer below includes AKS (Q40, Q50, Q52), it describes the year-two estate.

The questions are grouped into five parts:

- **Part A**, scale, the private network and identity (Q39 to Q42)
- **Part B**, events, media and money (Q43 to Q45)
- **Part C**, migration, AI and data platforms (Q46 to Q48)
- **Part D**, retirements and shared platforms (Q49 to Q52)
- **Part E**, regulated and high-stakes designs (Q53 to Q56)

## How principal-level Azure answers differ

A senior engineer knows how to configure a service. A principal knows **which services belong together, where their limits meet, and what happens at the seams**. Kaustubh Dhavale, HorizonCloud's CTO, puts it like this when he interviews architects:

> **Kaustubh:** "Anyone can draw Front Door, a container platform and a database. I want to hear where that drawing breaks at twenty times the traffic, which bill doubles, and which of those boxes Microsoft is retiring next year."

| Lens | Senior answer | Principal answer |
|---|---|---|
| **Scope** | Configures one service well | Designs the seams between services: identity, DNS, retries, quotas |
| **Limits** | "It autoscales" | Names the limit that binds first (a partition, a SNAT port, a token quota) and designs around it |
| **Failure** | Adds a second region | States RPO and RTO per data store, and proves them with a drill |
| **Lifecycle** | Uses what the portal offers | Checks retirement dates and steers new work to the successor service |
| **Cost** | "Use reservations" | Ties each lever to a service-level objective, so savings never spend the error budget |
| **Security** | "Private endpoints everywhere" | Designs DNS, egress and identity together, so private actually means private |
| **Change** | Draws the target | Sequences the migration in reversible waves, with rollback for each |
| **People** | Solves it alone | Names who decides (CTO, security, FinOps, data lead), and what evidence each needs |

### The answer shape that works

```mermaid
flowchart TB
  A["1 · Clarify<br/>load, data, regions, compliance, budget"] --> B["2 · Find the binding limit<br/>what breaks first at this scale"]
  B --> C["3 · Compose services<br/>edge, compute, data, messaging, identity"]
  C --> D["4 · Configure the seams<br/>DNS, retries, quotas, keys"]
  D --> E["5 · Failure and recovery<br/>zones, regions, RPO, RTO, drills"]
  E --> F["6 · Lifecycle and cost<br/>retirements, commitments, FinOps"]
  F --> G["7 · Migration and evidence<br/>waves, rollback, metrics"]
```

> **Aha!** Step 2 is where principals separate from seniors. A system rarely fails at its weakest service. It fails at the first limit nobody wrote down: a 20 GB logical partition, a queue's message size, a token-per-minute quota or a subnet with no outbound path.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Composition:** did you use the right service for each job, and say why the runner-up lost?
2. **Depth on demand:** when the interviewer pushes on one box, can you go to the SKU, the setting, the policy or the KQL query?
3. **Currency:** do you know what's retiring (Azure Cache for Redis, Purview data governance, Front Door classic) and what replaced it?
4. **Communication:** could Pushpa Hardikar, the CEO, follow the first two minutes, and could Mangesh Ingle, the developer, build from the last ten?

Each question below has a **Short answer**, a **Full answer** with HorizonCloud diagrams and key configuration, **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** with answers.

> 🔗 **Deep dive:** the single-service questions are in [Tier 1](#azs-interview-tier1) and the two-service trade-offs in [Tier 2](#azs-interview-tier2). The scenario lookup table is in [the master chooser](#azs-chooser).

---

## Part A · Scale, the private network and identity

### Q39. Black Friday is in ten weeks. Horizon Shop normally peaks at 2,000 requests a second, and marketing expects 20 times that for six hours. Design the platform: Front Door, Container Apps or AKS, Azure SQL Hyperscale or Cosmos DB, Redis and Service Bus.

**Short answer:** Absorb the spike in layers so that no layer sees 20×. **Azure Front Door Premium** caches the catalogue and filters bots with WAF. **Azure Managed Redis** serves product and price reads. **Container Apps** (or AKS, if you already run it) scales the stateless tier on HTTP concurrency. **Service Bus Premium** turns the checkout burst into a steady queue for payment and fulfilment. The data tier is split by access pattern: **Cosmos DB** for carts (high write volume, key-value), **Azure SQL Hyperscale** for orders and stock (transactions), with named replicas for reads. Then pre-scale, load test at 25×, and protect the hot path with a queue, rate limits and a "graceful degradation" switch.

**Full answer:**

Start by clarifying the numbers, because "20×" means different things at each layer. With Manasi Gore's traffic data, you split the illustrative 40,000 requests a second at peak:

| Traffic type | Share | Requests/s at peak | Where it should be served |
|---|---|---|---|
| Static assets and images | 55% | 22,000 | Front Door cache, never the origin |
| Catalogue and price reads | 30% | 12,000 | Redis, then a Hyperscale named replica |
| Cart writes | 10% | 4,000 | Cosmos DB |
| Checkout | 5% | 2,000 | Queue-backed, about 100 orders a second |

That table changes the design question. The origin doesn't need to survive 40,000 requests a second. It needs to survive about 18,000 reads (mostly cache hits) and a few thousand writes, and checkout needs to be **durable**, not instant.

```mermaid
flowchart LR
  U["Shoppers"] --> AFD["Azure Front Door"]
  AFD -->|"cache hit, about 55%"| U
  AFD -->|"Private Link origin"| ACA["Azure Container Apps"]
  ACA --> R["Azure Managed Redis"]
  ACA --> COS["Azure Cosmos DB"]
  ACA --> SQL["Azure SQL Database"]
  ACA --> SB["Service Bus"]
  SB --> W["Checkout workers<br/>Container Apps jobs and apps"]
  W --> SQL
  W --> PSP["Payment provider"]
  KV["Key Vault"] -.-> ACA
  MON["Application Insights"] -.-> ACA
```

**The edge.** Front Door Premium with WAF on the Default Rule Set 2.2 (GA on Front Door since March 2026), the Bot Manager rule set, and a rate-limit custom rule on `/checkout` per client IP. Cache catalogue pages for 60 seconds with query-string handling set so that tracking parameters don't fragment the cache. The origin is reached over **Private Link**, so nobody can bypass the WAF.

**Compute: Container Apps or AKS.** You don't re-platform ten weeks before Black Friday. If Horizon Shop runs on Container Apps today, keep it: use a **Dedicated workload profile** for the storefront (predictable cores, no noisy neighbours) and the Consumption profile for workers. Scale rules: HTTP concurrency for the API, a Service Bus queue-length rule (KEDA) for workers. Set **minimum replicas** high from 06:00 on the day, because scaling from cold during the first minute of a sale is the classic failure. If the shop ran on AKS, the same logic holds with node auto-provisioning, pre-scaled node pools and the Gateway API through the app routing add-on (ingress-nginx is no longer patched). The comparison in depth is in [AKS vs Container Apps](#k8s-aks-vs-aca/h-the-decision-playbook).

**Data.** Carts are written constantly, read by key and thrown away. That's **Cosmos DB**, partitioned on `/cartId`, autoscale throughput, Session consistency. Orders and stock need transactions across rows. That's **Azure SQL Hyperscale**: pre-scale the primary's vCores the day before, and add a **named replica** (up to 30 per primary) for catalogue and order-history reads, so reporting never competes with checkout.

The hot spot is **stock for the doorbuster product**. One row updated 2,000 times a second becomes a lock queue. Two fixes work together: reserve stock in **buckets** (ten rows per hot SKU, each holding a tenth of the units, picked at random), and take the reservation inside the checkout worker, not the web request.

**Redis.** Use **Azure Managed Redis** (Balanced or Memory Optimized), not Azure Cache for Redis, which is retiring (see Q49). Cache-aside for product and price, with a short TTL and jitter so keys don't expire together. Pre-warm the top 5,000 products at 05:30.

**Service Bus.** Premium, so you get dedicated messaging units and predictable latency. Checkout writes the order and an outbox row in one SQL transaction, a relay publishes to the `orders` queue, and workers process at a rate the payment provider accepts. Duplicate detection is on, and consumers are idempotent (Q43 goes deeper).

```mermaid
sequenceDiagram
  autonumber
  participant S as Shopper
  participant API as Checkout API
  participant SQL as Azure SQL Hyperscale
  participant SB as Service Bus
  participant W as Checkout worker
  participant PSP as Payment provider
  S->>API: POST /checkout, idempotency key k-81
  API->>SQL: INSERT order PENDING and outbox row, one transaction
  API-->>S: 202 Accepted, order o-552, poll or push status
  SQL-->>SB: Relay publishes OrderPlaced, MessageId o-552
  SB->>W: Deliver OrderPlaced
  W->>SQL: Reserve stock from a random bucket
  W->>PSP: Authorise payment, idempotency key o-552
  PSP-->>W: Authorised
  W->>SQL: UPDATE order CONFIRMED
```

**Key configuration** (shape only — check the current API version):

```bicep
resource basketApi 'Microsoft.App/containerApps@2025-01-01' = {
  name: 'basket-api'   // the Container App takes its service name; the environment and resource group carry prod and region
  location: 'uksouth'
  properties: {
    workloadProfileName: 'shop-d8'
    template: {
      scale: {
        minReplicas: 40          // raised from 6 for the event window
        maxReplicas: 300         // check the current per-app quota
        rules: [ {
          name: 'http'
          http: { metadata: { concurrentRequests: '80' } }
        } ]
      }
    }
  }
}
```

```bash
# Day before: pre-scale the Hyperscale primary and confirm the named replica
az sql db update -g rg-horizon-shop-prod-uks -s sql-horizon-shop-prod-uks \
  -n sqldb-horizon-orders --capacity 32
az sql db replica list-links -g rg-horizon-shop-prod-uks \
  -s sql-horizon-shop-prod-uks -n sqldb-horizon-orders
```

**The ten-week plan.**

```mermaid
gantt
  title Horizon Shop Black Friday readiness, illustrative
  dateFormat YYYY-MM-DD
  section Find limits
  Load model and quota requests      :a1, 2026-09-21, 14d
  Baseline load test at 5x           :a2, after a1, 7d
  section Fix
  Stock buckets and outbox           :b1, after a2, 14d
  Cache pre-warm and Front Door rules :b2, after a2, 10d
  section Prove
  Load test at 25x and chaos drill   :c1, after b1, 7d
  Game day and runbook sign-off      :c2, after c1, 5d
  Change freeze                      :c3, after c2, 9d
```

**What great candidates add:**
- They raise **quota requests** in week 1: vCPU quotas per region, Container Apps environment cores, Service Bus messaging units and Cosmos DB throughput. Quotas are the limits that can't be autoscaled on the day.
- They design a **degradation ladder**: switch off recommendations, then reviews, then live stock counts, before checkout is ever at risk. Each step is a feature flag in App Configuration.
- They test with **Azure Load Testing** at 25× (headroom), and run a Chaos Studio fault (a zone loss or a Redis failover) during the test, not in a separate week.

**Red flags:**
- "Everything autoscales." Autoscale reacts in minutes; a sale opens in seconds.
- Putting the hot product's stock counter in **one Cosmos DB logical partition**. A logical partition tops out at about 10,000 RU/s, and every write to it queues behind the others.
- Calling the payment provider synchronously in the web request, at 20× the normal rate, with no queue and no idempotency key.

**Interviewer follow-up:** *Why not move orders to Cosmos DB as well, so you have one database?*

**Answer:** Because orders and stock need multi-row transactions and relational reporting, and Hyperscale gives both with read scale-out. Cosmos DB can do transactional batches, but only within one logical partition, and the order-plus-stock update crosses partitions. Moving the orders store ten weeks before the event would also be the riskiest change on the plan. Two databases, each matched to its access pattern, is the simpler design here, not the more complex one.

**Interviewer follow-up:** *At 10:02 on the day, Front Door shows a rising rate of 5xx errors from the origin. What do you look at first?*

**Answer:** Whether it's one dependency or all of them. The Application Insights application map shows which call is failing. If it's Redis timeouts, the cache tier is saturated: shed load with the degradation flags and check whether a hot key is pinning one shard. If it's SQL, check whether the stock buckets are spread evenly and whether the named replica is lagging. If replicas are still scaling, the minimum was too low: raise it now, and write that number into next year's runbook. The first action is always to protect checkout, then diagnose.

**Interviewer follow-up:** *Marketing moves the start time forward by an hour on the morning of the event. What changes?*

**Answer:** Only the schedule, if the design is right. The scale floor, cache pre-warm and replica pre-scale are all time-triggered jobs, so you move the triggers and re-run the pre-warm. That's why the runbook uses scheduled jobs, not a person clicking buttons at 05:30.

---

### Q40. Sanika Barve wants every PaaS service in the estate to be private by default: no public endpoints, no surprise internet egress. Design it, including DNS and outbound traffic.

**Short answer:** Three problems, solved together. **Inbound to PaaS:** private endpoints for every data service, with public network access disabled. **Name resolution:** one set of `privatelink.*` Private DNS zones, centralised in the connectivity subscription, linked to the hub, filled automatically by Azure Policy, and reached from on-premises through **Azure DNS Private Resolver**. **Outbound:** since default outbound access was retired for new subnets on 2026-03-31, every subnet that needs the internet gets an explicit path: Azure Firewall in the hub for inspected traffic, or a NAT Gateway for high-volume, allow-listed egress. Then use policy to deny any public endpoint and audit for drift.

**Full answer:**

The common mistake is treating "private" as one checkbox. It's really three flows, and each fails differently:

| Flow | Typical failure | Fix |
|---|---|---|
| App to PaaS | Private endpoint exists, but DNS still returns the public IP | Central Private DNS zones, linked to the right VNets |
| On-premises to PaaS | On-premises DNS forwards to the public resolver | Conditional forwarders to the Private Resolver's inbound endpoint |
| Workload to internet | New subnet has no outbound path and calls time out | NAT Gateway or firewall route, set explicitly |

```mermaid
flowchart TB
  subgraph hub["Connectivity subscription"]
    FW["Azure Firewall"]
    RES["DNS Private Resolver"]
    ZONES["Private DNS zones<br/>privatelink names"]
  end
  subgraph spoke["Shop spoke VNet"]
    APP["Azure Container Apps"]
    PE1["Private Endpoint<br/>SQL"]
    PE2["Private Endpoint<br/>Key Vault"]
  end
  SQL["Azure SQL Database"]
  KV["Key Vault"]
  ONP["On-premises DNS"]
  APP --> PE1 --> SQL
  APP --> PE2 --> KV
  APP -->|"0.0.0.0/0 via UDR"| FW
  ONP -->|"conditional forwarder"| RES
  RES --> ZONES
```

**Private endpoints and public access.** Create the endpoint first, prove resolution and connectivity, and only then set `publicNetworkAccess` to `Disabled`. Reverse that order and you break every client that resolved the public name. The private endpoint gets a NIC in the spoke subnet. Set the subnet's `privateEndpointNetworkPolicies` to `Enabled` if you want NSGs and UDRs to apply to that traffic (the default is `Disabled`).

**DNS.** Clients keep using the public name, `sql-horizon-shop-prod-uks.database.windows.net`. Azure's public DNS returns a CNAME to `...privatelink.database.windows.net`, and the private zone answers that name with the private IP, but only for VNets linked to the zone. So:

- Create each `privatelink.*` zone **once**, in the connectivity subscription.
- Link it to the hub VNet, and point spokes at the resolver's inbound endpoint as their DNS server (or link the zones to every spoke).
- Assign the built-in **DeployIfNotExists** policies that add each new private endpoint's A record to the central zone, so application teams never create their own zones.

```mermaid
sequenceDiagram
  autonumber
  participant App as Container App in spoke
  participant DNS as Azure DNS via Private Resolver
  participant Zone as privatelink zone
  participant PE as Private Endpoint
  App->>DNS: Resolve sql-horizon-shop-prod-uks.database.windows.net
  DNS->>DNS: Public answer is CNAME to the privatelink name
  DNS->>Zone: Look up the privatelink name
  Zone-->>DNS: A record 10.41.8.5
  DNS-->>App: 10.41.8.5
  App->>PE: TLS to 10.41.8.5 on port 1433, SNI is the public name
```

**Outbound.** New subnets are private by default, so you choose egress explicitly:

- **Inspected egress** (most workloads): a UDR sends `0.0.0.0/0` to Azure Firewall in the hub, with application rules allowing only named FQDNs (the payment provider, package mirrors).
- **High-volume egress** (thousands of calls a minute to one partner): a **NAT Gateway** on the subnet. StandardV2 went GA in January 2026 and is zone-redundant, but it needs StandardV2 public IPs, can't be upgraded in place from Standard, and isn't supported on delegated subnets for SQL Managed Instance, Container Instances or PostgreSQL flexible server. Tier 2 covers SNAT exhaustion in detail.

**Guardrails** (shape only — check the current policy definitions):

```bash
# Deny public network access on SQL servers across the landing zones
az policy assignment create --name deny-sql-public \
  --scope /providers/Microsoft.Management/managementGroups/mg-horizon-landingzones \
  --policy "<built-in: Azure SQL Database should have public network access disabled>" \
  --params '{"effect":{"value":"Deny"}}'

# Find PaaS resources that still allow public access
az graph query -q "resources
| where properties.publicNetworkAccess =~ 'Enabled'
| project name, type, resourceGroup"
```

**What great candidates add:**
- They plan for **services that can't be fully private** or need extra steps: Front Door reaches origins through Private Link (Premium), build agents need to run inside the network (managed DevOps pools or self-hosted agents), and the portal's data-plane views stop working from outside.
- They know the **DNS Private Resolver** limits: endpoint subnets of /28 to /24, dedicated to the resolver, and roughly 10,000 queries a second per endpoint.
- They know that a UDR must be **at least as broad as the VNet prefix** to override the /32 route a private endpoint injects. A `0.0.0.0/0` route doesn't override it.

**Red flags:**
- Each team creating its own `privatelink.database.windows.net` zone. The second zone splits the estate's DNS and breaks resolution for one half.
- "Service endpoints are the same thing." They keep the public IP and work only from Azure VNets; they're a different control.
- Disabling public access before checking DNS from every caller, including on-premises.

**Interviewer follow-up:** *A developer says, "Storage worked yesterday from my laptop, now it says 403." What happened, and is it a problem?*

**Answer:** Public network access was disabled, which is the design working. The fix isn't to re-open it. Developers reach data through the VPN or Bastion into the network, or they use a dev subscription with looser rules. If the request is "I need to see blobs in the portal", the answer is the portal's private access path or a jump host, not a firewall exception.

**Interviewer follow-up:** *How do you prove to the auditor that nothing is public?*

**Answer:** Three pieces of evidence: the Deny policy assignments and their compliance state, a scheduled Resource Graph query for `publicNetworkAccess` across all subscriptions, and Defender for Cloud's recommendations for public endpoints. The query result goes to a workbook, and any finding opens a ticket automatically.

> 🔗 **Deep dive:** the CNAME chain, resolver rulesets and policy-filled zones are in [Private endpoints and the DNS trap](#az-private-endpoints-dns/h-centralised-zones-and-azure-policy-to-fill-them), and egress design is in [NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

---

### Q41. Pushpa wants Horizon Shop to stay up through the loss of a whole region. Design multi-region active-active for the web tier and the data.

**Short answer:** Active-active is easy for stateless compute and hard for data, so design from the data outwards. Run identical **stamps** in UK South and West Europe behind **Azure Front Door**, with health probes and latency routing. Decide per data store: **Cosmos DB** carts can be multi-region write with last-writer-wins, because a lost cart edit is acceptable. **Orders and stock** stay single-writer (Hyperscale primary in one region, geo-replica in the other, failover group), because double-selling stock isn't acceptable. Then state the honest RPO and RTO per store, and drill it.

**Full answer:**

Begin with the question you ask Pushpa: "When a region fails, what's the worst thing customers may see?" For carts, a missing last item is fine. For orders, a lost confirmed order isn't, and selling the same last unit twice isn't either. Those answers decide the data design.

| Data | Write model | Conflict handling | Region-loss RPO, illustrative |
|---|---|---|---|
| Carts (Cosmos DB) | Multi-region write | Last writer wins on `_ts` | Seconds; a cart edit may be lost |
| Catalogue (SQL, read-mostly) | Single writer, read replicas in both regions | None needed | Seconds |
| Orders and stock (SQL Hyperscale) | Single writer, geo-secondary | Avoided by design | Seconds, asynchronous; reconcile with payment provider |
| Sessions (Azure Managed Redis) | Per region | Rebuildable | Lost; users sign in again |
| Images (Storage) | GZRS, read from both regions | None | Up to the replication lag |

```mermaid
flowchart TB
  AFD["Azure Front Door"]
  subgraph uks["Stamp UK South"]
    A1["Azure Container Apps"]
    R1["Azure Managed Redis"]
    S1["Azure SQL Database<br/>primary"]
  end
  subgraph weu["Stamp West Europe"]
    A2["Azure Container Apps"]
    R2["Azure Managed Redis"]
    S2["Azure SQL Database<br/>geo-secondary"]
  end
  COS["Azure Cosmos DB<br/>multi-region write"]
  AFD --> A1
  AFD --> A2
  A1 --> R1
  A2 --> R2
  A1 --> COS
  A2 --> COS
  A1 --> S1
  A2 -->|"writes cross to primary"| S1
  S1 -.->|"async geo-replication"| S2
```

**Web tier.** Both stamps are deployed from the same Bicep with a region parameter, so they can't drift. Front Door routes on latency with health probes against a `/healthz/deep` endpoint that checks the stamp's own dependencies. Keep the probe honest but not fragile: if it fails whenever the shared Cosmos account sneezes, Front Door will drain both regions at once.

**Writes to the single-writer store.** West Europe's stamp writes orders across the region boundary to the UK South primary. That adds latency to checkout only (reads stay local through the geo-secondary or a named replica). The failover group gives a stable listener name, so after failover the connection string doesn't change.

**Failover decision.** Use a **customer-managed** failover policy for SQL, triggered by your runbook. Automatic failover sounds attractive, but an asynchronous geo-replica can be behind, and promoting it means accepting that loss. A person (the incident commander, with Kaustubh's pre-approved criteria) makes that call.

```mermaid
sequenceDiagram
  autonumber
  participant AFD as Azure Front Door
  participant UKS as Stamp UK South
  participant WEU as Stamp West Europe
  participant FOG as SQL failover group
  participant IC as Incident commander
  AFD->>UKS: Health probe fails 3 times
  AFD->>WEU: Route all traffic to West Europe
  WEU->>FOG: Order writes fail, primary unreachable
  WEU->>WEU: Switch checkout to queue-only mode, accept orders as PENDING
  IC->>FOG: Planned or forced failover after criteria are met
  FOG-->>WEU: West Europe is now primary
  WEU->>WEU: Drain PENDING orders, reconcile with the payment provider
```

The **queue-only mode** is the trick that makes the RTO for *taking orders* nearly zero, even while the database fails over. Checkout writes to a regional Service Bus namespace, and workers drain it once the new primary is up.

**Key configuration** (shape only):

```bash
az sql failover-group create -g rg-horizon-shop-prod-uks \
  -s sql-horizon-shop-prod-uks -n fog-horizon-shop \
  --partner-server sql-horizon-shop-prod-weu \
  --failover-policy Manual --add-db sqldb-horizon-orders sqldb-horizon-catalogue

az cosmosdb update -g rg-horizon-shop-prod-uks -n cosmos-horizon-shop \
  --locations regionName=uksouth failoverPriority=0 isZoneRedundant=true \
  --locations regionName=westeurope failoverPriority=1 isZoneRedundant=true \
  --enable-multiple-write-locations true
```

**What great candidates add:**
- They check the **residency** consequence. If EU customers' orders must stay in the EU (Q55), a UK South primary is the wrong home for them. The cleaner design is **geo-partitioned stamps**: EU customers homed in West Europe, UK customers in UK South, each with its own primary and a cross-region DR copy where the rules allow.
- They count the **hidden regional dependencies**: Key Vault, the container registry, App Configuration, the identity provider and the CI pipeline. A stamp that pulls images from a registry in the failed region can't scale.
- They point out that **inter-zone traffic is free** (since May 2024) but inter-region traffic is billed, so chatty cross-region writes appear on Jeevan Pawaskar's report.

**Red flags:**
- "Multi-region write on everything." Last-writer-wins on stock produces overselling, silently.
- Active-active with no drill. Until you've failed over in production hours, the RTO is a guess.
- One Front Door probe that checks every dependency, including shared ones, so a shared blip drains both regions.

**Interviewer follow-up:** *Why not use Cosmos DB for orders with multi-region writes and a custom conflict resolver?*

**Answer:** You can, and some retailers do. But a custom resolver for stock means writing a merge procedure that decides who gets the last unit after the fact, and then telling a customer their confirmed order is cancelled. With the single-writer design, the conflict never happens; you pay with cross-region write latency on checkout only. For HorizonCloud's volumes that's the better trade.

**Interviewer follow-up:** *What's the composite availability of this design?*

**Answer:** I'd compute it per user journey, not per service. Browsing depends on Front Door plus either stamp (parallel, so availabilities combine as one minus the product of failure probabilities), plus the cache or database read path. Checkout additionally depends on the single SQL primary, so it's lower, unless queue-only mode counts as "available", which it should, because orders are accepted. I'd write the maths out by hand with the published SLAs, and I wouldn't quote a number without checking the current SLA documents.

> 🔗 **Deep dive:** stamps and geodes are in [Geode, deployment stamps and active-active](#dp-geode-stamps/h-pattern-multi-region-active-active). Composite SLA maths is in [Zones, BCDR and composite SLAs](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).

---

### Q42. After a connection string turned up in a public repository, Kaustubh wants "zero secrets everywhere". Design it for apps, pipelines, data services and the few third-party APIs that only accept keys.

**Short answer:** Replace secrets with **identities** wherever Azure supports Entra authentication, and keep secrets only where a third party forces it. Apps use **managed identities** (user-assigned, one per workload) with RBAC to SQL, Cosmos DB, Storage, Service Bus and Key Vault; local and key-based auth is then **disabled**. Pipelines use **workload identity federation** (GitHub OIDC), so no client secret exists. AKS pods use **Workload Identity**. The remaining third-party keys live in **Key Vault** (RBAC mode), rotated by events, and read at runtime by managed identity. Azure Policy then denies key-based auth so it can't creep back.

**Full answer:**

Start with an inventory. Sanika's scan found 41 secrets across HorizonCloud. You classify each one:

| Secret today | Replace with | Then switch off |
|---|---|---|
| SQL connection string with password | Managed identity, contained database user | SQL authentication (Entra-only) |
| Storage account key, SAS in config | Managed identity, data-plane RBAC; user-delegation SAS for uploads | Shared key access |
| Service Bus connection string | Managed identity with Data Sender and Data Receiver roles | Local auth (SAS) |
| Cosmos DB primary key | Managed identity with a Cosmos DB data-plane role | Key-based auth |
| Deployment service principal secret | GitHub OIDC federated credential | The client secret |
| Payment provider API key | Key Vault secret, rotated | Can't remove: third party |
| Partner webhook signing secret | Key Vault secret, dual-key rotation | Can't remove: third party |

```mermaid
flowchart LR
  subgraph build["Pipeline"]
    GH["GitHub Actions"]
  end
  subgraph run["Runtime"]
    CA["Azure Container Apps"]
    AKS["Azure Kubernetes Service"]
  end
  ENTRA["Microsoft Entra ID"]
  SQL["Azure SQL Database"]
  SB["Service Bus"]
  ST["Storage Account"]
  KV["Key Vault"]
  GH -->|"OIDC token exchange"| ENTRA
  CA -->|"managed identity"| ENTRA
  AKS -->|"workload identity"| ENTRA
  ENTRA -->|"access tokens"| SQL
  ENTRA --> SB
  ENTRA --> ST
  ENTRA --> KV
```

**Apps.** One **user-assigned** managed identity per workload (not per environment, not shared across services), created by the platform team's Bicep so it survives app redeploys. Role assignments are at the narrowest scope: the specific queue, container or database. In code, `DefaultAzureCredential` is fine in development, but production uses `ManagedIdentityCredential` with the client ID, so the credential chain can't fall through to something unexpected.

**Pipelines.** A federated credential on the deployment identity trusts tokens from GitHub for one repository and one environment. The pipeline exchanges its OIDC token for an Entra token at run time. No secret exists to leak.

```mermaid
sequenceDiagram
  autonumber
  participant GH as GitHub Actions job
  participant OIDC as GitHub OIDC issuer
  participant Entra as Microsoft Entra ID
  participant ARM as Azure Resource Manager
  GH->>OIDC: Request ID token, audience api://AzureADTokenExchange
  OIDC-->>GH: JWT, sub repo horizon-shop, environment prod
  GH->>Entra: Client assertion with the JWT
  Entra->>Entra: Match issuer, subject and audience to the federated credential
  Entra-->>GH: Access token for the deployment identity
  GH->>ARM: Deploy Bicep with the access token
```

**Key Vault for what must remain.** New vaults use **Azure RBAC** by default from control-plane API 2026-02-01, and older control-plane API versions retire on 2027-02-27, so update your IaC templates' API versions now. Turn on soft delete and purge protection, use a private endpoint, and subscribe a Function to the `SecretNearExpiry` Event Grid event to rotate the payment provider key through its API, with a two-key overlap.

**Switch off the old path** (shape only — check property names):

```bicep
resource sb 'Microsoft.ServiceBus/namespaces@2024-01-01' = {
  name: 'sb-horizon-shop-prod-uks'
  location: 'uksouth'
  sku: { name: 'Premium', tier: 'Premium', capacity: 2 }
  properties: {
    disableLocalAuth: true          // no SAS keys accepted
    publicNetworkAccess: 'Disabled'
    minimumTlsVersion: '1.2'
  }
}

resource st 'Microsoft.Storage/storageAccounts@2024-01-01' = {
  name: 'sthorizonshopproduks'
  location: 'uksouth'
  kind: 'StorageV2'
  sku: { name: 'Standard_ZRS' }
  properties: {
    allowSharedKeyAccess: false     // Entra only
    allowBlobPublicAccess: false
    publicNetworkAccess: 'Disabled'
  }
}
```

**What great candidates add:**
- They plan the **cutover order**: add the managed identity and role, deploy code that uses it, watch sign-in logs and data-plane logs to confirm key use has stopped, and only then disable local auth. Doing it the other way round causes an outage.
- They mention **token caching**: role changes can take time to apply because tokens are cached, so a revoked role isn't instant. That matters for incident response.
- They remember that **user-delegation SAS** (signed with an Entra-issued key) still lets browsers upload directly to Blob Storage without an account key.

**Red flags:**
- "We put all the secrets in Key Vault, so we're done." The vault holds them, but they still exist, still leak through logs and still need rotation.
- One managed identity shared by every app. That makes the blast radius the whole estate.
- Disabling shared key access on a storage account that a service still uses with keys, on a Friday.

**Interviewer follow-up:** *What's the "secret zero" in your design?*

**Answer:** There isn't one stored by HorizonCloud. A managed identity's credential is held by the Azure platform and fetched through the local identity endpoint; GitHub's token is minted per job by GitHub's issuer. The trust root moves to configuration: the federated credential's subject and the role assignments. So the controls become "who can edit federated credentials and role assignments", which belongs in PIM and is audited.

**Interviewer follow-up:** *A legacy Windows service on a VM in a colocation facility needs a database. How does it get an identity?*

**Answer:** Onboard the server to **Azure Arc**, which gives it a managed identity, then use that identity for Entra authentication to Azure SQL. If Arc isn't an option, use a certificate-based service principal with the private key in the machine's certificate store and a short validity, rotated automatically. That's still a secret, so it goes on the register with an owner and an expiry date.

> 🔗 **Deep dive:** identity endpoints, federated credentials and the "keep it secretless" policies are in [Managed identities and Key Vault](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else), and the policy set is in [Azure Policy: keep it secretless](#sec-managed-identity/h-8-azure-policy-keep-it-secretless).

---
## Part B · Events, media and money

### Q43. Design Horizon Shop's order processing so that every order has exactly one effect: one charge, one stock reservation, one confirmation email, even when messages are delivered twice.

**Short answer:** No Azure broker gives you exactly-once *delivery* end to end, so you build exactly-once **effects**: at-least-once delivery plus idempotent handlers. The producer writes the order and an **outbox** row in one SQL transaction, a relay publishes to **Service Bus** with `MessageId` set to a business key (duplicate detection catches relay repeats), and each consumer records processed message IDs in an **inbox** table in the same transaction as its side effect. External calls (the payment provider) carry an **idempotency key**. Sessions keep one order's events in order.

**Full answer:**

Say the uncomfortable fact first: Service Bus delivers at least once in peek-lock mode. A consumer can complete its work, then crash before it completes the message; the lock expires and the message comes back. Duplicate detection helps only with duplicate *sends* inside its time window. So the effect must be safe to repeat.

```mermaid
sequenceDiagram
  autonumber
  participant API as Checkout API
  participant SQL as Orders database
  participant Relay as Outbox relay
  participant SB as Service Bus queue
  participant Pay as Payment worker
  participant PDB as Payments database
  participant PSP as Payment provider
  API->>SQL: BEGIN, insert order, insert outbox row, COMMIT
  Relay->>SQL: Read unsent outbox rows
  Relay->>SB: Send, MessageId order-o-552-placed, SessionId o-552
  Relay->>SQL: Mark row sent
  Note over Relay,SB: If the relay crashes before marking, it resends, and duplicate detection drops it
  SB->>Pay: Deliver with peek-lock
  Pay->>PDB: BEGIN, insert inbox row for MessageId
  alt Inbox row already exists
    Pay->>SB: Complete, nothing else to do
  else New message
    Pay->>PSP: Authorise, Idempotency-Key o-552
    PSP-->>Pay: Authorised, or the earlier result if repeated
    Pay->>PDB: Insert payment, COMMIT
    Pay->>SB: Complete
  end
```

**Producer side.** The outbox removes the dual-write problem: the order and the intent to publish commit together, or neither does. The relay can be a background service polling the table, or change data capture. Set `MessageId` deterministically (`order-{id}-placed`), never a random GUID, or duplicate detection can't match a resend.

**Broker configuration** (shape only):

```bash
az servicebus queue create -g rg-horizon-shop-prod-uks \
  --namespace-name sb-horizon-shop-prod-uks -n orders \
  --enable-duplicate-detection true \
  --duplicate-detection-history-time-window PT1H \
  --enable-session true \
  --max-delivery-count 10 \
  --lock-duration PT1M
```

**Consumer side.** The inbox row and the business write share one local transaction, so "processed" and "did the work" can't disagree. The one call you can't put in that transaction is the payment provider, so it gets the order ID as an idempotency key: if you call twice, the provider returns the first result.

**Ordering.** Sessions (keyed on order ID) give FIFO per order and one active consumer per session, so `OrderCancelled` can't overtake `OrderPlaced`. Without sessions, make handlers check state ("only cancel a CONFIRMED or PENDING order").

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> StockReserved: reserve once, inbox check
  StockReserved --> Paid: authorise with idempotency key
  StockReserved --> Released: payment declined
  Paid --> Confirmed: email sent once
  Released --> Cancelled
  Confirmed --> [*]
  Cancelled --> [*]
```

**Failure paths.** After `max-delivery-count` attempts the message goes to the dead-letter queue. Alert on DLQ depth, and give the support team a replay tool that re-submits with the *same* `MessageId`, so the inbox still protects the replay.

**What great candidates add:**
- They choose **Service Bus** over Event Hubs here because they need per-message settlement, sessions and dead-lettering. Event Hubs is a log for streams, where consumers checkpoint offsets.
- They size the **duplicate detection window** to the relay's worst-case retry delay, and know it costs throughput.
- They add a **reconciliation job**: every payment has an order, every confirmed order has one payment. Idempotency prevents most errors; reconciliation catches the rest.

**Red flags:**
- "Use receive-and-delete mode so it's only processed once." That converts duplicates into losses.
- "Enable duplicate detection and you have exactly-once." It covers sends within a window, not consumer crashes.
- An idempotency check that reads the inbox, does the work, then writes the inbox in a separate transaction.

**Interviewer follow-up:** *The payment provider doesn't support idempotency keys. Now what?*

**Answer:** Record intent before the call: write a `payment_attempt` row with a unique reference and status `SENT`, then call, then update. On redelivery, if a `SENT` row exists with no result, **query** the provider by your reference before trying again. If the provider can't be queried either, that's a supplier risk to raise with Kaustubh, because the system can then double-charge customers in rare cases.

**Interviewer follow-up:** *Where would you use Event Grid in this flow?*

**Answer:** For fan-out of facts that many systems want, at low cost, where each subscriber handles its own retries: for example `OrderConfirmed` to analytics, loyalty and the email service, using Event Grid namespaces with pull delivery if subscribers want to control their pace. The money path stays on Service Bus.

> 🔗 **Deep dive:** the outbox table, relay and inbox are built step by step in [The dual-write trap and the outbox](#messaging-outbox/h-the-inbox-the-outbox-s-twin), and idempotency keys in [Delivery, ordering and idempotency](#messaging-delivery/h-the-rules-for-idempotency-keys).

---

### Q44. Horizon Learn is launching: instructors upload lecture videos, learners stream them on any device across the UK and EU. Design storage, transcoding and delivery.

**Short answer:** Split it into four stages. **Ingest:** browsers upload directly to Blob Storage with a short-lived user-delegation SAS. **Process:** a `BlobCreated` event lands on a Service Bus queue, and a **Container Apps job** runs FFmpeg (or a commercial encoder) to produce an adaptive bitrate ladder in HLS and DASH. **Store:** renditions in the Hot tier, mezzanine masters moved to Cool or Cold by lifecycle rules, and originals to Archive if policy allows. **Deliver:** Azure Front Door caches segments at the edge with a Private Link origin. Azure Media Services was retired in 2024, so there's no first-party Azure encoding and DRM service to drop in; plan for your own pipeline or a partner, and check the current docs.

**Full answer:**

Manasi estimates illustrative volumes: 400 hours of new video a month, 60,000 learners, peak evening viewing in two time zones. Most cost is in **delivery**, not storage, so the cache hit rate is the number to protect.

```mermaid
flowchart LR
  I["Instructor browser"] -->|"user-delegation SAS"| RAW["Storage Account<br/>raw uploads"]
  RAW -->|"BlobCreated"| EG["Event Grid"]
  EG --> Q["Service Bus"]
  Q --> JOB["Azure Container Apps<br/>transcode job"]
  JOB --> OUT["Storage Account<br/>renditions"]
  JOB --> DB["Azure Database for PostgreSQL<br/>course catalogue"]
  OUT -->|"Private Link origin"| AFD["Azure Front Door"]
  AFD --> L["Learners"]
  API["Playback API"] --> L
```

**Ingest.** The upload API checks that the instructor owns the course, then returns a user-delegation SAS (signed with an Entra-issued key, not the account key) for one blob path, valid for an hour, write-only. Large files go up in blocks, so a dropped connection resumes. Turn on **Defender for Storage malware scanning** for the raw container, because you're accepting files from the internet.

**Transcode.** A Container Apps **job** with an event-driven trigger scales on the queue length, runs one video per execution and scales to zero when idle. CPU encoding with FFmpeg is the default. For heavy GPU work, Container Apps **serverless GPUs** (A100 and T4, scale to zero, per-second billing) are GA on Consumption GPU profiles; whether GPU encoding beats CPU for your ladder is something to benchmark, not assume. **Azure Batch** is the runner-up for very large back catalogues. HorizonCloud's own farm ended up on a mostly-Spot **VM scale set** in UK South ([Chapter 1](#azs-compute)), because long encodes on cheap Spot capacity, with checkpoints after every segment, won on cost; both designs are defensible if you can say why. If Horizon Learn needs studio-grade **DRM** (Widevine, PlayReady, FairPlay), that comes from a partner licence service; hedge any specific product and check the current Marketplace.

**Key configuration** (shape only — check the current API version):

```bicep
resource transcode 'Microsoft.App/jobs@2025-01-01' = {
  name: 'caj-horizon-learn-transcode-prod-uks'
  location: 'uksouth'
  properties: {
    environmentId: learnEnv.id
    configuration: {
      triggerType: 'Event'
      replicaTimeout: 7200
      replicaRetryLimit: 2
      eventTriggerConfig: {
        parallelism: 1
        scale: {
          minExecutions: 0
          maxExecutions: 40
          rules: [ {
            name: 'uploads'
            type: 'azure-servicebus'
            metadata: { queueName: 'transcode', messageCount: '1' }
            identity: transcodeIdentity.id
          } ]
        }
      }
    }
  }
}
```

**Storage tiers.** Blob tiers have minimum retention: Cool 30 days, Cold 90 days, Archive 180 days, and Archive is offline until rehydrated. Renditions stay Hot (they're read constantly through the cache misses). The high-quality mezzanine goes Cool after 30 days, Cold after 90. Raw uploads are deleted once a mezzanine exists, unless instructors' contracts require the original.

**Delivery.** Front Door caches segments for days (they never change; new versions get new paths) and manifests for seconds. Learners in London and Madrid hit nearby edges. Use **Front Door Standard or Premium**: Front Door (classic) retires on 2027-03-31 and CDN Standard from Microsoft (classic) on 2027-09-30, and neither accepts new profiles. Premium is needed for the Private Link origin.

```mermaid
sequenceDiagram
  autonumber
  participant L as Learner app
  participant API as Playback API
  participant AFD as Azure Front Door
  participant ST as Storage origin
  L->>API: GET /play/lecture-77, with session cookie
  API->>API: Check enrolment for course c-12
  API-->>L: Manifest URL with a short-lived signed path token
  L->>AFD: GET manifest and first segments
  AFD->>AFD: Validate token in a rules engine or at the API, check the docs
  AFD->>ST: Cache miss, fetch segment over Private Link
  ST-->>AFD: Segment, cached for 7 days
  AFD-->>L: Segments stream at adaptive bitrate
```

How you protect segment URLs at the edge depends on what Front Door supports today. Native token authentication was a feature of older CDN products; check the current Front Door docs before you design around it. A common pattern is a personalised manifest from the Playback API that lists unguessable segment paths, with DRM for premium courses.

**What great candidates add:**
- They model **egress cost** as the main bill and set a target cache hit ratio (above 95% for segments), with a dashboard Jeevan watches.
- They choose **GZRS** for renditions only if a region outage would otherwise stop playback; ZRS plus re-transcoding from the mezzanine is cheaper and often enough.
- They separate **metadata** (course, chapters, captions) in Learn's PostgreSQL database from **media** in Blob, so search and progress tracking never touch the media store.

**Red flags:**
- "Use Azure Media Services." It's retired.
- Serving video straight from the storage account to learners with a SAS. No cache, high egress, and the SAS leaks in shared links.
- Putting renditions in the Archive tier to save money, then discovering hours-long rehydration on the first play.

**Interviewer follow-up:** *An instructor uploads a 6-hour, 40 GB recording. What breaks?*

**Answer:** Probably the job timeout and the disk, not the upload. Raise `replicaTimeout` for long inputs, or split the source into chunks, encode in parallel and stitch the segments. Mount enough ephemeral storage on the job, or stream from Blob. Put a maximum file size in the upload API so the limit is a product decision, not a surprise.

**Interviewer follow-up:** *Why Service Bus between Event Grid and the job, instead of triggering the job from Event Grid directly?*

**Answer:** Because transcoding takes minutes to hours and must not be lost or run twice. A queue gives retries with a lock, a dead-letter queue for poison videos, and a backlog the job scales on. Event Grid is good at routing the event; the queue is good at holding the work.

> 🔗 **Deep dive:** blob tiers, lifecycle rules and redundancy choices are in [Storage accounts and managed disks](#azs-storage), and Container Apps jobs in [Choosing and configuring Azure compute](#azs-compute).

---

### Q45. Jeevan reports the Azure bill grew 70% in a year. Pushpa asks you to cut it by 40% without breaking any SLA. How?

**Short answer:** Treat it as an engineering programme with a guardrail: no change ships unless its service-level objectives stay green. First get **visibility** (tags, cost per product, per environment). Then take levers in order of risk: **waste** (orphans, idle dev, oversized SKUs), **rate** (reservations, then savings plans, Azure Hybrid Benefit), **architecture** (caching, scale to zero, log table plans, storage tiers) and **demand** (retention, sampling). Each lever has an owner, an estimate and a rollback. 40% is usually reachable in two quarters when the bill grew without governance; if it isn't, say so with numbers.

**Full answer:**

Start with where the money goes. Jeevan's illustrative breakdown of £1.2 million a year:

```mermaid
pie title HorizonCloud annual Azure spend, illustrative
  "Compute: AKS, Container Apps, VMs" : 38
  "Databases: SQL, Cosmos DB" : 24
  "Monitoring and logs" : 12
  "Storage and egress" : 10
  "Networking: firewall, gateways" : 8
  "AI services" : 6
  "Other" : 2
```

Then the guardrail. Rasika Patwardhan's SLO dashboard (availability and latency per journey, with error budgets) becomes the gate. A saving that burns error budget faster is rolled back. That sentence is what Pushpa needs to hear, because it turns "cut costs" from a risk into a process.

**The levers, by risk and size** (all savings illustrative):

| Lever | Example at HorizonCloud | Est. saving of total | Risk |
|---|---|---|---|
| Delete orphans | Unattached disks, old snapshots, idle public IPs, forgotten test databases | 3% | Very low |
| Dev and test off-hours | Auto-shutdown, scale dev Container Apps to zero, pause Fabric capacity | 5% | Low |
| Rightsize | Cosmos autoscale max cut from measured peak, SQL vCores matched to load, AKS node pools on v7 sizes | 8% | Low, needs monitoring |
| Commitments | Reservations for steady SQL and VM baseline, then a compute savings plan for the rest | 10% | Financial lock-in, no SLA risk |
| Azure Hybrid Benefit | Existing SQL Server and Windows licences with Software Assurance | 3% | Licence compliance check |
| Logs | Move verbose tables to the Basic or Auxiliary plan, sample traces, drop duplicate diagnostics | 5% | Alerts on moved tables stop |
| Storage | Lifecycle tiers for Learn masters, delete raw uploads | 2% | Rehydration delay if tiered wrongly |
| Architecture | Redis in front of the hottest SQL reads, Front Door caching, fix chatty cross-region calls | 4% | Needs testing |
| **Total** | | **40%** | |

```mermaid
quadrantChart
  title Cost levers by effort and saving, illustrative
  x-axis Low effort --> High effort
  y-axis Small saving --> Large saving
  quadrant-1 Plan carefully
  quadrant-2 Do first
  quadrant-3 Quick hygiene
  quadrant-4 Question it
  Commitments: [0.3, 0.85]
  Rightsizing: [0.5, 0.7]
  Dev off-hours: [0.2, 0.5]
  Log plans: [0.35, 0.5]
  Orphans: [0.1, 0.3]
  Hybrid Benefit: [0.15, 0.3]
  Caching changes: [0.75, 0.4]
  Storage tiers: [0.3, 0.2]
```

**Order matters.** Rightsize **before** buying commitments, or you reserve waste for three years. Reservations apply first, then savings plans pick up the remaining eligible compute, and neither covers licence costs (that's what Hybrid Benefit is for).

**Logs, carefully.** Log Analytics has Analytics, Basic and Auxiliary (shown as "Auxiliary / Lake" in the portal) plans. Basic gives 30 days of interactive retention with per-query billing. Moving a table to Auxiliary **stops its alerts**, and you can switch a table's plan once a week, so check which alert rules read a table before moving it.

```kusto
// Which tables cost the most to ingest in the last 30 days
Usage
| where TimeGenerated > ago(30d) and IsBillable == true
| summarize GB = sum(Quantity) / 1024 by DataType
| top 15 by GB desc
```

**Make it stick.** Budgets with anomaly alerts per subscription, required `costCentre` and `product` tags enforced by policy, a weekly orphan report from Resource Graph, and a cost line in every architecture decision record.

**What great candidates add:**
- They separate **unit cost** from total cost: "cost per order" and "cost per streamed hour". If the business grew 70%, a flat bill may be a good result, and the board should see both numbers.
- They check **commitment coverage and utilisation** monthly, because an unused reservation is pure waste.
- They name the trade-offs they'd refuse: dropping zone redundancy on the orders database, or removing the second region, saves money by spending availability.

**Red flags:**
- Buying three-year reservations in week 1.
- "Turn off Application Insights in production." You lose the evidence that the cuts didn't hurt.
- Cutting the production firewall or WAF tier without asking security.

**Interviewer follow-up:** *Engineering teams say cost isn't their job. How do you change that?*

**Answer:** Show each team its own bill, weekly, in the tools they already use, with the cost per unit of their product. Give them a small target and the autonomy to choose levers. Jeevan runs a monthly review where teams present one saving and one risk. Visibility changes behaviour faster than mandates.

**Interviewer follow-up:** *Finance wants the 40% this quarter. You think 25% is safe this quarter and 40% by next. What do you say?*

**Answer:** I'd show the plan with dates, owners and the SLO guardrail, and explain which 15% depends on rightsizing evidence that takes weeks to collect. Rushing it means either reserving the wrong sizes or cutting capacity blind, both of which cost more later. I'd offer the commitments early (they're safe once sizes are known) to bring the quarter's number up.

> 🔗 **Deep dive:** meters, orphans and commitments are in [Cost optimisation architecture](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero), and table plans in [Azure Monitor](#sre-azure-monitor).

---
## Part C · Migration, AI and data platforms

### Q46. HorizonCloud bought a smaller retailer with 120 VMs in a colocation facility: web servers, SQL Server, a few batch servers and a file share. The contract ends in nine months. Plan the move to Azure PaaS in waves.

**Short answer:** Assess first, then decide per workload with the "R" options: **rehost** (VMs), **replatform** (App Service, Container Apps, Azure SQL Managed Instance, Azure Files), **refactor** later, **retire** what nobody uses. Build the **landing zone** before wave 1. Move in waves grouped by dependency, low risk first: stateless web, then databases with online migration, then batch, then the hard remainder. Each wave has a rehearsal, a cutover window, a rollback path and a hypercare week. The deadline forces a pragmatic split: PaaS where the change is small, rehost the rest and modernise after the exit.

**Full answer:**

Nine months isn't enough to refactor 120 VMs, and pretending otherwise is the classic failure. Rasika runs **Azure Catalyst** (formerly Azure Migrate) discovery for four weeks to capture dependencies and real utilisation. The result, illustrative:

| Group | VMs | Target | Why |
|---|---|---|---|
| IIS and .NET web apps | 34 | App Service Premium v4 or Container Apps | Small code changes; managed patching |
| SQL Server instances | 12 | Azure SQL Managed Instance | Cross-database queries and SQL Agent jobs need instance features |
| Batch and scheduled jobs | 18 | Container Apps jobs, Functions Flex Consumption | Run minutes a day, should scale to zero |
| File servers | 4 | Azure Files with private endpoints | Lift the share, keep SMB |
| Line-of-business app with a licence dongle | 6 | Rehost on v7 VMs | Can't change in nine months |
| Unused or duplicate | 46 | Retire | No logins or traffic in 90 days |

Retiring 46 VMs is often the biggest single win, and it's free.

```mermaid
gantt
  title Acquisition exit in waves, illustrative months
  dateFormat YYYY-MM-DD
  section Foundation
  Landing zone, connectivity, identity   :w0, 2027-01-04, 45d
  section Wave 1
  Stateless web to App Service           :w1, after w0, 40d
  section Wave 2
  SQL Server to Managed Instance online  :w2, after w1, 50d
  section Wave 3
  Batch to Container Apps jobs           :w3, after w1, 45d
  section Wave 4
  Rehost remainder and file shares       :w4, after w2, 35d
  section Exit
  Hypercare and decommission             :w5, after w4, 25d
```

**Wave 0, the foundation.** A landing zone subscription per workload family (Q56), ExpressRoute or VPN to the colocation site, DNS forwarding both ways through Azure DNS Private Resolver, and Entra Connect for the acquired directory. Remember that **new subnets have no default outbound access** since 2026-03-31: rehosted VMs that silently called the internet for licences or updates will fail unless you give them NAT Gateway or firewall egress.

**Wave 2, databases.** Online migration with the Azure Database Migration Service (or log replay into Managed Instance) keeps downtime to the cutover window. Managed Instance's next-gen General Purpose tier runs on Elastic SAN storage. Rehearse twice; on the night, stop writes, wait for the replica to catch up, switch connection strings, and keep the source read-only for a week as the rollback path.

```mermaid
flowchart TB
  START["Workload from discovery"] --> Q1{"Used in the last 90 days?"}
  Q1 -->|"No"| RET["Retire"]
  Q1 -->|"Yes"| Q2{"Change needed is small?"}
  Q2 -->|"Yes, web or API"| APP["App Service or<br/>Azure Container Apps"]
  Q2 -->|"Yes, database"| MI["Azure SQL Managed Instance"]
  Q2 -->|"Yes, scheduled job"| JOB["Container Apps jobs or<br/>Functions Flex Consumption"]
  Q2 -->|"No"| VM["Rehost on Virtual Machines<br/>modernise after exit"]
```

**Key configuration** (shape only):

```bash
# Rehosted subnet needs explicit egress, since default outbound access is gone
# vnet-horizon-acq-prod-uks is 10.45.8.0/21 in the address plan (Chapter 2), re-addressed when the acquired VMs were rehosted
az network nat gateway create -g rg-horizon-acq-prod-uks -n ng-horizon-acq-prod-uks \
  --public-ip-addresses pip-horizon-acq-egress --sku StandardV2 --idle-timeout 10
az network vnet subnet update -g rg-horizon-acq-prod-uks \
  --vnet-name vnet-horizon-acq-prod-uks -n snet-rehost --nat-gateway ng-horizon-acq-prod-uks
```

**What great candidates add:**
- They pick **Functions Flex Consumption** for new Linux functions, because Linux Consumption gets no new features and retires after 2028-09-30.
- They rehost onto **current VM families** (v7 sizes where available) and note that older F-series capacity is being restricted, so the rehost doesn't become a second migration.
- They build a **dependency-based wave plan**: a web app and its database move in the same wave, or the app runs across the WAN to its database for weeks, with latency that users notice.

**Red flags:**
- "We'll containerise everything." Not in nine months, not without the source code for six of them.
- Moving SQL Server to Azure SQL Database when the apps use cross-database queries and SQL Agent, without checking.
- No rollback plan because "the old site is going away anyway". It's there until month 9; use it.

**Interviewer follow-up:** *Two months in, wave 2 slips by six weeks. What do you cut?*

**Answer:** Not quality on the databases. I'd move more of wave 4 to rehost-only, and push any "nice to have" replatforming (for example, moving file shares to SharePoint) to after the exit. If the deadline is still at risk, I'd ask the business to negotiate a short contract extension now, while it's cheap, rather than in month 8.

**Interviewer follow-up:** *Why App Service for the web apps instead of Container Apps?*

**Answer:** For IIS-hosted .NET apps with no container build today, App Service takes the code with the fewest changes, and Premium v4 gives NVMe local storage and a wide size range. Container Apps is my default for new services and for teams that already build images. The right answer here is the one that ships by month 9.

> 🔗 **Deep dive:** the seven-step database migration with rollback is in [Cross-engine and cloud migrations](#db-cloud-migrations/h-the-seven-steps-and-why-the-log-is-the-hero), and wave planning in [Hub-and-spoke: the migration waves](#az-hub-spoke/h-how-aethercorp-got-there-the-migration-waves).

---

### Q47. Manasi wants a Horizon Insights assistant that answers staff questions from contracts, HR policies and finance reports in SharePoint and ADLS. Each person must only see answers from documents they're allowed to open. Design it on Microsoft Foundry and Foundry IQ (Azure AI Search).

**Short answer:** Make permissions part of retrieval, not part of the prompt. Index the sources into **Foundry IQ (Azure AI Search)** with **document-level access control**, which is GA in REST API `2026-10-01` for ADLS Gen2 ACLs, Blob RBAC, SharePoint ACLs and pushed ACLs. At query time, pass the user's delegated Entra token in `x-ms-query-source-authorization`, so Search trims results to what that user can read. Generate with a current model (GPT-6.x or GPT-5.6) on the **Responses API** through an **API Management AI gateway**, with Prompt Shields, private endpoints and managed identities. Then be explicit about the gap: ACLs are indexed snapshots, not live checks.

**Full answer:**

```mermaid
flowchart LR
  U["Staff user"] --> APP["Insights assistant<br/>Azure Container Apps"]
  APP -->|"user token and app token"| SRCH["Azure AI Search<br/>Foundry IQ knowledge base"]
  APP --> APIM["API Management"]
  APIM --> AOAI["Microsoft Foundry<br/>model deployment"]
  APIM --> CS["Azure AI Content Safety"]
  SP["SharePoint"] -->|"indexer with ACLs"| SRCH
  ADLS["Storage Account<br/>ADLS Gen2"] -->|"indexer with ACLs"| SRCH
  ENTRA["Microsoft Entra ID"] -.-> APP
```

**Indexing.** Use indexers for ADLS Gen2 (which carry POSIX-style ACLs and container RBAC) and for SharePoint (which carry the indexed subset of item permissions). Index fields carry `userIds`, `groupIds` or `rbacScope` permission-filter annotations. Two details catch teams:

- Documents are chunked, so the ACL fields must be **projected onto every chunk** through index projections. A chunk without ACL fields is visible to everyone or no one, depending on how you configured it.
- Only the `default` parsing mode works with native permissions, so a JSON-lines source needs a different approach (push ACLs yourself).

**Query time.** The app authenticates to Search with its own managed identity (`Authorization` header) and passes the **user's** delegated token in `x-ms-query-source-authorization`. Search resolves the user's groups and filters before ranking.

```mermaid
sequenceDiagram
  autonumber
  participant U as Staff user
  participant App as Insights assistant
  participant Entra as Microsoft Entra ID
  participant S as Azure AI Search
  participant GW as API Management
  participant M as Foundry model
  U->>App: What is our notice period for contractors
  App->>Entra: On-behalf-of token for Search, user scope
  Entra-->>App: Delegated user token
  App->>S: Query with app token and x-ms-query-source-authorization user token
  S->>S: Trim to documents the user's groups can read, then rank
  S-->>App: Top chunks with source links
  App->>GW: Responses API call with grounded prompt
  GW->>GW: Token limit per team, Prompt Shields check
  GW->>M: Forward with managed identity
  M-->>App: Answer with citations
  App-->>U: Answer, citations only to permitted documents
```

**Freshness, said out loud.** ACLs are indexed snapshots. ADLS ACLs refresh roughly daily or on an explicit resync, and there's no instant-revocation guarantee. For HR and finance, that gap matters, so you add two controls: re-index permissions on a short schedule for sensitive libraries, and **post-filter** citations by checking live access to the top documents before showing them. Microsoft Purview sensitivity-label enforcement in Search is still **preview** (`2026-11-01-preview`), so don't promise it to Sanika as a production control.

**Model and API.** Use the v1 API path (`/openai/v1/`) and the **Responses API**; the Assistants API and "On Your Data" are retired. Current families are GPT-6.x and GPT-5.6; the o-series retired on 2026-11-19. Groundedness detection in Content Safety is a preview feature that retires on 2027-04-30, so measure groundedness with evaluations in Foundry instead of building on that API.

**Key configuration** (shape only — check the current API version):

```json
{
  "name": "insights-chunks",
  "permissionFilterOption": "enabled",
  "fields": [
    { "name": "chunk_id", "type": "Edm.String", "key": true },
    { "name": "content", "type": "Edm.String", "searchable": true },
    { "name": "content_vector", "type": "Collection(Edm.Single)", "dimensions": 1536 },
    { "name": "user_ids", "type": "Collection(Edm.String)", "permissionFilter": "userIds", "filterable": true },
    { "name": "group_ids", "type": "Collection(Edm.String)", "permissionFilter": "groupIds", "filterable": true }
  ]
}
```

**What great candidates add:**
- They **fail closed**: if the user token is missing or expired, the app returns "I can't search right now", never an untrimmed query.
- They treat retrieved documents as **untrusted input** (indirect prompt injection). Prompt Shields document-attack detection is off by default in Foundry guardrails; turn it on for this assistant.
- They log **which document IDs** were shown to which user, for the audit trail that HR and legal will ask for.

**Red flags:**
- "Tell the model in the system prompt not to reveal documents the user can't see." The model has already seen them.
- One index per department as the only control, with group checks in the app. It works until someone is in two departments or changes role.
- Building on Azure OpenAI On Your Data. It retired on 2026-10-14.

**Interviewer follow-up:** *A manager leaves the finance group at 10:00. At 10:30 they ask the assistant about the board pack. What happens?*

**Answer:** With indexed ACLs alone, they might still get results until the next permission refresh. That's why the design adds a live access check on the top documents before answering, and a short ACL refresh schedule for finance libraries. Their Entra token also changes: group membership claims are evaluated when tokens are issued, so we keep user tokens short-lived for this app.

**Interviewer follow-up:** *Why not agentic retrieval?*

**Answer:** I'd use it for multi-part questions. Foundry IQ knowledge bases with agentic retrieval plan sub-queries and merge results, and the GA contract (`2026-10-01`) covers minimal, low and medium effort. Security trimming still applies per query. I'd start with plain hybrid retrieval to get the ACL design right, then turn agentic retrieval on where evaluations show it helps.

> 🔗 **Deep dive:** security trimming patterns are in [Memory and security-trimmed RAG](#rag-memory-security/h-security-trimming-filter-in-the-query), and the gateway in [API Management as your AI gateway](#azure-production/h-api-management-as-your-ai-gateway).

---

### Q48. Manasi must choose a data platform for Horizon Insights: Microsoft Fabric or Azure Databricks. The sources are Azure SQL, Cosmos DB and clickstream events. Users are analysts in Power BI and three data scientists. Recommend one, or both.

**Short answer:** For HorizonCloud today, **Fabric** is the better primary platform: the users are Power BI analysts, the sources are Azure SQL and Cosmos DB (both GA mirroring sources in Fabric), clickstream fits Real-Time Intelligence, and governance is moving to the **OneLake catalog** anyway now that Purview data governance is retiring. Choose **Azure Databricks** if heavy Spark engineering, ML at scale or multi-cloud data is the centre of gravity. "Both" is valid only with **one copy of the data** and one catalogue owner, not two parallel platforms. That is HorizonCloud's actual answer ([Chapter 8](#azs-ai-data)): **Fabric for Horizon Insights' BI**, **Databricks for Horizon Learn's recommendations team**, joined by **metadata mirroring**.

**Full answer:**

Frame the decision on five factors, not on features:

| Factor | Microsoft Fabric | Azure Databricks |
|---|---|---|
| Main users | Analysts, Power BI, T-SQL | Data engineers, Spark, Python, ML |
| Getting operational data in | Mirroring: Azure SQL, Cosmos DB, PostgreSQL, SQL MI and others GA, replicating into Delta | Lakeflow Connect, CDC pipelines, or reading mirrored data |
| Pricing model | Capacity (F SKUs) with bursting, smoothing and throttling | DBUs per compute type, serverless or classic |
| Governance | OneLake catalog, OneLake security roles, Purview for labels and DLP | Unity Catalog with ABAC (GA April 2026), lineage to column level |
| Interop | Shortcuts, Direct Lake, metadata mirroring of Databricks catalogs | Unity Catalog, Iceberg REST, OpenSharing (formerly Delta Sharing) |

```mermaid
quadrantChart
  title Platform fit by workload, illustrative
  x-axis BI and SQL centred --> Engineering and ML centred
  y-axis Small team --> Large platform team
  quadrant-1 Databricks leads
  quadrant-2 Fabric with Databricks for ML
  quadrant-3 Fabric
  quadrant-4 Databricks
  Horizon Insights today: [0.3, 0.25]
  Insights in two years: [0.45, 0.45]
  Learn recommendations team: [0.85, 0.4]
  Finance reporting: [0.1, 0.2]
```

**Why Fabric here.** Mirroring Azure SQL and Cosmos DB into OneLake removes most of the pipelines Mangesh would otherwise write; the source publishes changes as fast as every 15 seconds. Clickstream goes through an **Eventstream** into an Eventhouse (note: Eventstreams guarantee at-least-once, so dedupe on event ID). Analysts query through the SQL analytics endpoint and Power BI's Direct Lake. Three data scientists can use Fabric notebooks on the same Delta tables.

**The capacity trap.** Fabric is one shared capacity. Background jobs are smoothed over 24 hours, but if the capacity runs far enough into future capacity, interactive work is delayed and then rejected. Separate capacities for engineering and reporting, alerts on the Capacity Metrics app, and the new on-demand billing options (preview) are how you stop a nightly job from slowing the CEO's dashboard.

```mermaid
flowchart LR
  SQL["Azure SQL Database"] -->|"mirroring"| OL["OneLake<br/>Delta tables"]
  COS["Azure Cosmos DB"] -->|"mirroring"| OL
  EH["Event Hubs"] --> ES["Fabric Eventstream"]
  ES --> EVH["Eventhouse"]
  EVH --> OL
  OL --> WH["Warehouse and<br/>SQL analytics endpoint"]
  WH --> PBI["Power BI<br/>Direct Lake"]
  OL --> NB["Notebooks for<br/>data scientists"]
  OL -.->|"shortcut, if ML grows"| DBX["Azure Databricks"]
```

**When the answer becomes "both".** At HorizonCloud it already had: Horizon Learn's recommendations team writes Spark and trains models, and had started in Databricks. That's where Databricks earns its place, so it stays, with one rule. Keep one copy: Databricks writes Unity Catalog managed tables, and Fabric reads them through metadata mirroring of the Databricks catalog, or Unity Catalog uses OneLake as an external location (preview at the time of writing). One team owns the catalogue strategy; two catalogues with overlapping truth is the failure.

**What great candidates add:**
- They put **ADF** in the answer: it's still supported, but Microsoft recommends Fabric Data Factory for new work, so no new ADF pipelines.
- They check the **Purview governance retirement** (Q50): a 2027 design shouldn't build new catalogue processes on Unified Catalog.
- They run a **two-week bake-off** on HorizonCloud's own top 10 queries and nightly jobs, measuring cost per run and analyst time, before committing.

**Red flags:**
- Choosing on a feature checklist without naming who the users are.
- "Fabric is just Power BI." It's a SaaS platform with Spark, warehouse, real-time and databases on OneLake.
- Running both platforms with full copies of the data and separate governance, "to keep options open".

**Interviewer follow-up:** *The CFO asks why the Fabric bill spiked last Tuesday. How do you answer?*

**Answer:** From the Capacity Metrics app: which items and operations consumed CUs, interactive or background, and whether we hit overage or throttling. Usually it's one job (a full refresh instead of incremental, or a notebook left running). I'd show the item, the owner and the fix, and if it's recurring, move that workload to its own capacity.

**Interviewer follow-up:** *Can the data scientists' models read sensitive columns?*

**Answer:** Only if their OneLake security role allows it. OneLake security supports row-level and column-level security on tables, enforced by Fabric engines. For Databricks, Unity Catalog ABAC uses governed tags with row filters and column masks. Either way, the rule lives in the catalogue, not in each notebook.

> 🔗 **Deep dive:** the platform bake-off and capacity mechanics are in [Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling), and the service summary in [AI and data analytics services](#azs-ai-data).

---
## Part D · Retirements and shared platforms

### Q49. HorizonCloud has five Azure Cache for Redis instances: three Premium, one per product, and two Standard dev caches. Microsoft is retiring the service, and Manasi needs a semantic cache. Write the plan.

**Short answer:** Know the dates and start with the earliest. **Enterprise and Enterprise Flash** retire on **2027-03-31** (disabled from 2027-04-01); **Basic, Standard and Premium** retire on **2028-09-30** (disabled from 2028-10-01). The successor is **Azure Managed Redis**, with Memory Optimized, Balanced and Compute Optimized tiers, plus Flash Optimized in preview. Inventory every cache and what it holds, map each to an Azure Managed Redis tier, deploy side by side with private endpoints and Entra authentication, cut over per application behind a configuration flag, and decommission. HorizonCloud has no Enterprise cache, so nothing is due before 2028, but don't wait: the new semantic cache needs vector search and must be built on Azure Managed Redis anyway, and every month on the old service is a month of running two of everything. This is the plan [Chapter 4](#azs-databases) ran from month 5.

**Full answer:**

```mermaid
timeline
  title Azure Cache for Redis retirement and HorizonCloud plan
  Month 5 : Retirement notice reviewed : Inventory 5 caches, classify data as rebuildable or authoritative
  Month 6 : 3 Premium caches move to one shared Azure Managed Redis cache
  Month 7 : New semantic cache for the Insights assistant goes live
  Month 8 : 2 Standard dev caches recreated : Old caches decommissioned
  2027-03-31 : Enterprise and Enterprise Flash retire, none at HorizonCloud
  2028-09-30 : Basic, Standard and Premium retire
```

**Step 1, inventory with intent.** For each cache, Rasika's team records the tier, size, clustering, persistence, geo-replication, modules used (RediSearch, RedisJSON), client libraries, and the most important question: **is the data rebuildable?**

| Cache | Holds | Rebuildable? | Migration approach |
|---|---|---|---|
| Shop (Premium, clustered) | Shopper sessions, product and price cache-aside | Catalogue yes; sessions partly | Into the shared cache: catalogue warmed then switched; sessions by export and import, accepting one re-login (Chapter 4's war story) |
| Learn (Premium) | Learner sessions and course catalogue | Partly | Into the shared cache; the team accepted one re-login |
| Insights (Premium) | Dashboard query results | Yes | Into the shared cache, start cold |
| Two dev caches (Standard) | Dev and test | Yes | Recreate at the smallest tier, HA off |
| None: new semantic cache | Embeddings and answers for the APIM AI gateway | Yes | New in-memory cache with the search module, start cold |

**Step 2, map tiers.** Azure Managed Redis tiers are named by memory-to-vCPU ratio: Memory Optimized (8:1), Balanced (4:1) and Compute Optimized (2:1). Size from measured memory and server load, not from the old SKU name. Two traps:

- **Flash Optimized has no search module**, so it can't hold vector or RediSearch indexes. The APIM semantic cache needs an in-memory tier. Flash Optimized is in preview, so check the current docs before you plan around it.
- Azure Managed Redis has **different connection details** from Azure Cache for Redis (host name pattern, port and clustering policy). Check the current docs, and test every client library, especially older ones that don't handle cluster redirects.

**Step 3, migrate behind a flag.**

```mermaid
flowchart LR
  APP["Azure Container Apps"] --> CFG["App Configuration<br/>flag cache.target"]
  CFG -->|"old"| OLD["Azure Cache for Redis"]
  CFG -->|"new"| NEW["Azure Managed Redis"]
  NEW --> PE["Private Endpoint"]
  ID["Managed identity"] -.->|"Entra auth"| NEW
  MON["Azure Monitor"] -.-> NEW
```

Key configuration (shape only — check the current API version and SKU names):

```bicep
resource amr 'Microsoft.Cache/redisEnterprise@2025-07-01' = {
  name: 'amr-horizon-cache-prod-uks'
  location: 'uksouth'
  sku: { name: 'Balanced_B20' }
  zones: [ '1', '2', '3' ]
  properties: {
    minimumTlsVersion: '1.2'
    publicNetworkAccess: 'Disabled'
  }
}
```

```kusto
// Inventory: classic caches and Enterprise-tier caches still to migrate
resources
| where type =~ 'microsoft.cache/redis'
   or (type =~ 'microsoft.cache/redisenterprise' and tostring(sku.name) startswith 'Enterprise')
| project name, type, sku = tostring(sku.name), location, resourceGroup
```

Note that the second line matters: Azure Managed Redis uses the same `redisEnterprise` resource type, so filter on the SKU name to find what's actually retiring.

**What great candidates add:**
- They check whether Microsoft has **stopped new cache creation** for existing customers; a secondary source says from 2026-10-01, which wasn't confirmed on an official page. If it's true, scaling out an old cache by recreating it is no longer an option, which raises the priority.
- They use the migration to fix old sins: Entra authentication instead of access keys, private endpoints, zone redundancy, and TTLs with jitter.
- They load test each new cache with production-shaped traffic, because tier ratios change CPU headroom.

**Red flags:**
- "We'll do it in 2028." The dates are only the deadline; new work such as the semantic cache can't wait, and any Enterprise cache stops in March 2027.
- Moving the semantic cache to Flash Optimized to save money.
- Treating every cache as disposable. Some session stores, and anything a team has quietly started using as a database, are authoritative data.

**Interviewer follow-up:** *Why not replace Redis with something else entirely?*

**Answer:** Sometimes you should. Rate-limit counters can move into API Management's own policies, and some small caches can become in-process memory caches. But for shared, low-latency state used by many replicas, Azure Managed Redis is the direct successor with the same protocol, so it's the lowest-risk path. I'd decide per cache, not for the estate.

**Interviewer follow-up:** *How do you prove the migration didn't hurt?*

**Answer:** Compare before and after per application: cache hit ratio, p95 latency of cached calls, server load and connection errors, all on one workbook. Cut over one application at a time during normal traffic, keep the old cache for a week as the rollback, and only then delete it.

> 🔗 **Deep dive:** tiers and configuration are in [Relational, NoSQL and caching databases](#azs-databases), and the semantic cache in [AI FinOps and semantic caching](#llmops-finops/h-semantic-caching-answering-the-same-question-once).

---

### Q50. HorizonCloud adopted Microsoft Purview for data governance in month 4: scanning, a glossary, lineage and data quality. Microsoft has now announced that Purview data governance is retiring. What do you do?

**Short answer:** Separate what's retiring from what isn't. On 2026-11-12 Microsoft announced the retirement of Purview **data governance**: Unified Catalog, Data Map, Workflows and classic governance, with **end of support on 2027-11-12** and no new governance accounts. Purview **data security and compliance** (sensitivity labels, DLP, audit, DSPM for AI) is not affected. Freeze new governance investment, export what you've built (glossary, custom lineage, data quality rules), and move governance to where the data lives: the **Fabric OneLake catalog** for Fabric, and **Unity Catalog** for any Databricks estate. Keep labels and DLP in Purview.

**Full answer:**

Sanika and Manasi both need different answers, so start with a map of what HorizonCloud actually uses:

| Capability in use | Purview component | Status | Target |
|---|---|---|---|
| Scans of Azure SQL, ADLS, Databricks | Data Map | Retiring | OneLake catalog for mirrored and Fabric data; Unity Catalog for Databricks |
| Business glossary, data products, domains | Unified Catalog | Retiring | OneLake catalog (check current feature parity), or exported to a wiki for terms not yet supported |
| Lineage from ADF pipelines | Data Map lineage | Retiring | Fabric item lineage; Unity Catalog column lineage |
| Data quality rules and scores | Unified Catalog data quality | Retiring | Materialized lake view constraints, pipeline tests, Unity Catalog quality tooling |
| Sensitivity labels and DLP | Information Protection, DLP | **Not affected** | Stay in Purview |
| AI app oversight | DSPM for AI | **Not affected** | Stay in Purview |

```mermaid
flowchart TB
  subgraph retiring["Retiring by 2027-11-12"]
    DM["Data Map scans"]
    UC["Unified Catalog<br/>glossary and data products"]
    DQ["Data quality"]
    LIN["Purview lineage"]
  end
  subgraph stays["Stays in Purview"]
    MIP["Sensitivity labels and DLP"]
    DSPM["DSPM for AI"]
  end
  DM --> OLC["Fabric OneLake catalog"]
  UC --> OLC
  LIN --> OLC
  DQ --> MLV["Lake view constraints<br/>and pipeline tests"]
  DM --> UNITY["Unity Catalog<br/>if Databricks"]
```

**The plan, in four moves.**

1. **Freeze.** No new scans, glossary domains or quality rules in Purview governance from today. Every hour spent there now is migration work later.
2. **Export.** Use the Atlas-compatible APIs to export glossary terms, classifications, custom lineage and data quality rule definitions to Git. Even if no tool imports them cleanly, they're the specification for the rebuild.
3. **Rebuild where the data lives.** Fabric's OneLake catalog becomes the discovery and governance surface for Insights (Q48), with OneLake security roles for row- and column-level access. Quality moves into the pipelines: materialized lake views support `CONSTRAINT ... CHECK ... ON MISMATCH DROP | FAIL`, and failures surface in the run metrics.
4. **Close gaps explicitly.** Some things may have no direct home yet, for example cross-platform lineage across on-premises sources, or a glossary feature you relied on. Write each gap down with an owner, and decide by mid-2027 whether to accept it, build it, or buy a third-party catalogue.

```bash
# Export the business glossary before end of support (shape only; check the current Atlas API path)
TOKEN=$(az account get-access-token --resource https://purview.azure.net --query accessToken -o tsv)
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://pv-horizon-gov.purview.azure.com/catalog/api/atlas/v2/glossary" \
  > exports/glossary-$(date +%F).json
git add exports && git commit -m "Purview glossary export"
```

**What great candidates add:**
- They read the retirement notice and Learn banners themselves and quote the date. Retirement plans built on hearsay fail audits.
- They keep the **compliance story intact**: labels applied to data in Fabric and Microsoft 365 still flow from Purview Information Protection, so the DLP controls the auditor relies on don't change.
- They tell the business what users will notice (a new catalogue UI, re-registered data products) and when, not just what the platform team will do.

**Red flags:**
- "Purview is retiring," full stop. Only data governance is; security and compliance stay.
- Waiting until late 2027 because "it still works". Maintenance mode means no fixes for anything new.
- Rebuilding the same catalogue in two places (OneLake catalog and Unity Catalog) for the same data.

**Interviewer follow-up:** *Legal relies on Purview lineage to answer "where does customer email flow?" for GDPR requests. What replaces it?*

**Answer:** Within Fabric, item-level lineage in the OneLake catalog shows which pipelines, lakehouses and reports touch a table. For column-level answers on Databricks data, Unity Catalog lineage captures columns automatically. For flows outside both (an on-premises CRM, say), I'd keep a maintained data flow register owned by the data protection officer until a tool covers it. I'd test the new answer with legal before switching off the old one.

**Interviewer follow-up:** *We signed a three-year deal last year. Is that money wasted?*

**Answer:** Some of the governance effort is, but not the thinking: the glossary, domains, owners and quality rules are the hard part, and they carry over as definitions. I'd also ask the account team what migration support and commercial options exist, which is a conversation for Kaustubh and procurement, not a technical one.

> 🔗 **Deep dive:** what the retirement means and where to move is covered in [Data contracts, quality, governance and FinOps](#de-quality-governance/h-purview-data-governance-is-retiring-what-it-means-and-where-to-move), and the governance service summary in [Identity, secrets, security posture and governance](#azs-security).

---

### Q51. Five HorizonCloud teams now call Foundry models directly, each with its own deployment and key. Design an API Management AI gateway they all share.

**Short answer:** Put **API Management** (Standard v2 or Premium v2) between every app and every model. Each team calls the gateway with its **Entra identity**; the gateway calls Foundry with its **managed identity**, so no team holds a model key. Policies do the shared work: `llm-token-limit` for per-team tokens-per-minute and monthly quotas, `llm-emit-token-metric` for chargeback, a **backend pool** with a priority-based PTU first and pay-as-you-go spillover across regions, circuit breakers that honour `Retry-After`, `llm-semantic-cache-lookup`/`-store` on Azure Managed Redis, and `llm-content-safety` for Prompt Shields.

**Full answer:**

```mermaid
flowchart LR
  T1["Shop search team"] --> APIM["API Management<br/>AI gateway"]
  T2["Insights assistant team"] --> APIM
  T3["Learn captions team"] --> APIM
  APIM --> CACHE["Azure Managed Redis<br/>semantic cache"]
  APIM --> CS["Azure AI Content Safety"]
  APIM -->|"priority 1"| PTU["Foundry deployment<br/>provisioned, West Europe"]
  APIM -->|"priority 2"| PAYG1["Foundry deployment<br/>Data Zone Standard, West Europe"]
  APIM -->|"priority 2"| PAYG2["Foundry deployment<br/>Data Zone Standard, failover region"]
  APIM --> AI["Application Insights<br/>token metrics"]
```

**Tier.** Standard v2 or Premium v2 (Premium v2 went GA in November 2025 and scales to 30 units; Basic v2 and Standard v2 to 10). HorizonCloud already runs `apim-horizon-prod-uks` on **Premium v2** with VNet injection ([Chapter 5](#azs-integration)), so the AI gateway is a set of APIs on that instance, not a new one. The token limit policy isn't available on Consumption, and Anthropic Messages support is on v2 tiers only.

**Identity.** Each team's app gets an Entra app role on the gateway's API (`AI.Invoke`), validated with `validate-azure-ad-token`. The gateway's managed identity has the Cognitive Services OpenAI User role on the Foundry resources. Revoking a team is a role removal, not a key rotation.

**The policy** (shape only — check attribute names in the current policy reference):

```xml
<inbound>
  <base />
  <validate-azure-ad-token tenant-id="{{tenant-id}}">
    <client-application-ids>
      <application-id>{{shop-search-app-id}}</application-id>
      <application-id>{{insights-app-id}}</application-id>
    </client-application-ids>
  </validate-azure-ad-token>
  <set-variable name="team" value="@(context.Request.Headers.GetValueOrDefault(&quot;x-team&quot;,&quot;unknown&quot;))" />
  <llm-content-safety backend-id="content-safety" shield-prompt="true" />
  <llm-semantic-cache-lookup score-threshold="0.05"
      embeddings-backend-id="embeddings" embeddings-backend-auth="system-assigned">
    <vary-by>@((string)context.Variables["team"])</vary-by>
  </llm-semantic-cache-lookup>
  <llm-token-limit counter-key="@((string)context.Variables[&quot;team&quot;])"
      tokens-per-minute="200000" token-quota="400000000" token-quota-period="Monthly"
      estimate-prompt-tokens="true" />
  <llm-emit-token-metric namespace="horizon-ai">
    <dimension name="Team" value="@((string)context.Variables[&quot;team&quot;])" />
    <dimension name="API ID" />
  </llm-emit-token-metric>
  <authentication-managed-identity resource="https://cognitiveservices.azure.com" />
  <set-backend-service backend-id="foundry-pool" />
</inbound>
<outbound>
  <base />
  <llm-semantic-cache-store duration="3600" />
</outbound>
```

In production, take the team from the validated token's `azp` claim, not a header the caller controls. The header keeps the example short.

**Backend pool and failure.** A pool can hold up to 30 backends, with priority groups. Lower-priority backends get traffic only when every higher-priority backend's circuit breaker has tripped. Configure the breaker on 429 with `acceptRetryAfter: true`, because Azure OpenAI 429s can carry very long `Retry-After` values. Alternatively, Foundry's own **spillover** from a provisioned deployment to a standard deployment of the same model handles the PTU overflow without the gateway; the gateway pool still handles region failure.

```mermaid
sequenceDiagram
  autonumber
  participant App as Insights assistant
  participant GW as API Management
  participant PTU as Provisioned deployment
  participant STD as Data Zone Standard deployment
  App->>GW: POST /openai/v1/responses with Entra token
  GW->>GW: Validate token, token limit for team insights
  GW->>PTU: Forward, priority 1
  PTU-->>GW: 429 with Retry-After 30
  GW->>GW: Circuit breaker trips for PTU
  GW->>STD: Retry on priority 2
  STD-->>GW: 200 with usage
  GW->>GW: Emit token metric, team insights
  GW-->>App: 200
```

**Limits to know.** Exceeding `tokens-per-minute` returns 429; exceeding `token-quota` returns 403. Counters are per gateway, not shared across regional gateway deployments, and v2 tiers use a token bucket. Streaming responses always use estimated tokens.

**What great candidates add:**
- They run the gateway as a **product**: a platform team owns it, teams onboard through a pull request that adds their app ID, quota and cost centre.
- They decide the **semantic cache scope** carefully: `vary-by` per team at least, and never cache answers built from user-specific, permission-trimmed context (Q47).
- They expose **MCP servers** through the same gateway for tool access, noting that APIM supports MCP tools but not resources or prompts.

**Red flags:**
- Sharing one model key across teams "behind" the gateway, with no per-team identity.
- A semantic cache threshold of 0.3 "for more hits". Above about 0.2 you serve wrong answers.
- No plan for 429s, so one team's batch job throttles everyone's chat.

**Interviewer follow-up:** *Finance wants a monthly AI bill per team. Where does it come from?*

**Answer:** From the token metrics the gateway emits, with the team and model dimensions, aggregated in Application Insights and joined to the price list by Jeevan's report. Provisioned capacity is shared, so I'd allocate its fixed cost by each team's share of PTU-served tokens.

**Interviewer follow-up:** *A team wants to call Claude models through the same gateway. Can it?*

**Answer:** Yes on the v2 tiers: the AI gateway supports Anthropic Messages alongside OpenAI Chat Completions and Responses. The same identity, token limit and metric policies apply. I'd check model availability in our regions and data zone first (Q55).

> 🔗 **Deep dive:** circuit breakers, Retry-After and cache maths are in [AI FinOps and semantic caching](#llmops-finops/h-2-bicep-circuit-breaker-that-honours-retry-after-and-the-redis-cache), and gateway patterns in [API gateway, BFF and offloading](#dp-gateway-bff/h-pattern-gateway-offloading).

---

### Q52. HorizonCloud has 30 services across Container Apps, AKS and Functions, each instrumented differently. Define an observability baseline every service must meet.

**Short answer:** One standard, enforced by templates and policy. **Traces, metrics and logs** through OpenTelemetry: the **Microsoft OpenTelemetry Distro** for .NET, Node.js and Python, and the Azure Monitor OpenTelemetry Distro for Java, all exporting to workspace-based **Application Insights**. **Platform logs** through diagnostic settings deployed by policy. **Kubernetes metrics** in Azure Monitor managed Prometheus with **Managed Grafana** (Standard tier). Every service ships with three SLOs, burn-rate alerts and a runbook link. Costs stay in check with table plans and transformations.

**Full answer:**

```mermaid
mindmap
  root((Baseline per service))
    Telemetry
      OpenTelemetry distro
      Service name and version
      W3C trace context
    Signals
      Requests and dependencies
      Prometheus metrics on AKS
      Structured logs
    SLOs
      Availability
      Latency p95
      Freshness for jobs
    Alerts
      Burn rate, two windows
      Action group per team
      Runbook link
    Cost
      Table plans
      Sampling
      DCR transformations
```

**Instrumentation.** Each service sets `service.name` (which becomes the cloud role name) and `service.version`. Trace context flows through HTTP and through Service Bus application properties, so one order can be followed from Front Door to the payment worker. The classic Application Insights SDKs are being phased out: Python's OpenCensus is retired and Java 2.x retired in 2025, so migrate as part of this baseline.

```mermaid
flowchart LR
  SVC["30 services<br/>OpenTelemetry distro"] --> AI["Application Insights"]
  AKS["Azure Kubernetes Service"] --> PROM["Azure Monitor<br/>managed Prometheus"]
  RES["Azure resources"] -->|"diagnostic settings by policy"| LA["Log Analytics"]
  AI --> LA
  PROM --> GRAF["Azure Managed Grafana"]
  LA --> ALERT["Azure Monitor alerts"]
  ALERT --> AG["Action groups<br/>per team"]
  LA --> WB["Workbooks and<br/>SLO dashboards"]
```

**Workspace design.** One Log Analytics workspace per environment and region (UK South and West Europe), so data stays where Q55 needs it, with Application Insights resources per product pointing at them. Grafana uses the **Standard** tier: Essential is deprecated, with no new workspaces and full deprecation by 2027-03-31.

**Policy, not goodwill.** Built-in `DeployIfNotExists` initiatives create diagnostic settings for every new resource. A pipeline check fails a service's first production deployment if it has no Application Insights connection, no SLO definition and no alert rules.

**The SLO alerts.** Burn-rate alerting on two windows catches fast and slow burns without paging on noise:

```kusto
// Availability SLO 99.9% for the checkout API: fast-burn check over 1 hour and 5 minutes
let slo = 0.999;
let errRate = (w: timespan) {
  requests
  | where timestamp > ago(w) and cloud_RoleName == "shop-checkout-api"
  | summarize err = 1.0 * countif(success == false) / count()
};
let long = toscalar(errRate(1h));
let short = toscalar(errRate(5m));
print burnLong = long / (1 - slo), burnShort = short / (1 - slo)
| where burnLong > 14.4 and burnShort > 14.4
```

**Cost control.** Container stdout logs go to the **Basic** plan (30 days interactive, billed per query); long-term audit copies to **Auxiliary**, remembering that alerts don't run on Auxiliary tables. Data collection rule transformations drop health-probe noise before ingestion. Adaptive sampling stays on for high-volume traces, but errors are always kept.

**What great candidates add:**
- They define **"done" for a new service** as a checklist in the platform template, so the baseline is the default, not a review finding.
- They mention **Azure SRE Agent** (GA since March 2026) for triage across these signals, and hedge that its value depends on good telemetry first.
- They track the baseline's own health: percentage of services with SLOs, alert noise per team per week, and the time from alert to acknowledgement.

**Red flags:**
- "Every team picks its own tools." Thirty services, thirty dashboards, no end-to-end trace.
- Alerting on CPU above 80% for every service. Alert on symptoms users feel; use resource metrics to diagnose.
- One workspace for every environment and region, mixing EU and UK data and test noise with production.

**Interviewer follow-up:** *Teams complain the new alerts page them at night for nothing. What do you change?*

**Answer:** Check each noisy alert against the rule "would a user notice?". Move resource alerts to tickets, keep burn-rate alerts as pages, and require every paging alert to have a runbook. Review noise weekly with Rasika until each team has fewer than a handful of pages a week.

**Interviewer follow-up:** *How does this help the cost programme in Q45?*

**Answer:** It's the guardrail. SLO dashboards show whether a rightsizing change raised latency or burned error budget. Without them, cost cuts are guesses.

> 🔗 **Deep dive:** the platform services are summarised in [Observability, DevOps and developer platform services](#azs-observability-devops), burn-rate maths in [Burn-rate alerting](#sre-burn-rate), and Azure Monitor design in [Azure Monitor](#sre-azure-monitor).

---
## Part E · Regulated and high-stakes designs

### Q53. The Horizon Shop payments API records payment intents and their outcomes. The risk committee says "RPO zero". Design disaster recovery for it.

**Short answer:** First ask: **RPO zero against which failure?** Against a zone failure, it's standard: zone-redundant Azure SQL (Business Critical or Hyperscale with zone-redundant HA) commits synchronously across zones. Against a **region** failure, asynchronous geo-replication can't give zero, so you need synchronous cross-region commit: **Cosmos DB for NoSQL with Strong consistency** across HorizonCloud's two regions, UK South and West Europe, for the payment-intent record, at the cost of write latency. Then add the safety net that real payment systems rely on: the payment provider is a second record, and a **reconciliation** job rebuilds anything lost. Write the RPO and RTO per failure type, and drill both.

**Full answer:**

"RPO zero" in a risk paper usually means "we never lose a payment a customer was told succeeded". That's narrower and more achievable than "no byte ever lost". Clarify it, then design per failure domain:

| Failure | Mechanism | RPO | Cost of it |
|---|---|---|---|
| Node or rack | Database HA replicas | Zero | Included |
| Zone | Zone-redundant SQL, ZRS storage, zone-redundant Service Bus Premium | Zero, synchronous | Small latency, higher SKU |
| Region | SQL failover group (asynchronous) | Seconds, not zero | Low |
| Region, payment intents | Cosmos DB Strong consistency, multi-region, single write region | Zero for committed writes, check the current docs | Cross-region latency on every write |
| Logical corruption or bad deploy | Point-in-time restore, immutable backups | Minutes | Restore time |

```mermaid
flowchart TB
  AFD["Azure Front Door"] --> API1["Payments API<br/>UK South"]
  AFD -.->|"standby"| API2["Payments API<br/>West Europe"]
  API1 --> COS["Azure Cosmos DB<br/>Strong, UK South and West Europe"]
  API2 --> COS
  API1 --> SQL["Azure SQL Database<br/>sql-horizon-shop-prod-uks, failover group"]
  API1 --> PSP["Payment provider"]
  REC["Reconciliation job"] --> COS
  REC --> PSP
  REC --> SQL
```

**The write path.** The API writes the payment intent to Cosmos DB **before** calling the provider and records the outcome after. With Strong consistency, a write is acknowledged only when it's durable in the other region too, so a region loss doesn't lose an acknowledged intent. Strong consistency doesn't work with multi-region writes, and Microsoft limits how far apart Strong regions can be, so check the current docs; UK South and West Europe are a few hundred kilometres apart, which keeps the added write latency small. Measure it.

```mermaid
sequenceDiagram
  autonumber
  participant C as Checkout worker
  participant P as Payments API
  participant DB as Cosmos DB Strong
  participant PSP as Payment provider
  C->>P: Authorise order o-552, key o-552
  P->>DB: Write intent AUTH_PENDING
  DB-->>P: Committed in both regions
  P->>PSP: Authorise with idempotency key o-552
  PSP-->>P: Authorised, reference psp-9913
  P->>DB: Write outcome AUTHORISED, psp-9913
  DB-->>P: Committed in both regions
  P-->>C: Authorised
```

If the region fails between steps 4 and 6, the intent exists but the outcome doesn't. The reconciliation job finds `AUTH_PENDING` intents older than a few minutes, asks the provider by idempotency key, and completes them. That's why "RPO zero" here comes from **two records plus reconciliation**, not from one database.

**RTO.** Front Door already probes West Europe. A runbook promotes the standby stamp, and the reporting store (SQL) fails over through `fog-horizon-shop` to `sql-horizon-shop-prod-weu`. Target an RTO in minutes for taking payments, and accept a longer RTO for reporting.

**Key configuration** (shape only):

```bash
az cosmosdb create -g rg-horizon-shop-prod-uks -n cosmos-horizon-payments-prod-uks \
  --default-consistency-level Strong \
  --locations regionName=uksouth failoverPriority=0 isZoneRedundant=true \
  --locations regionName=westeurope failoverPriority=1 isZoneRedundant=true \
  --enable-automatic-failover true \
  --backup-policy-type Continuous
```

**What great candidates add:**
- They check **zone support** in the secondary region before promising zone redundancy there; not every region has availability zones, so verify the secondary region's current status before you set `isZoneRedundant` there.
- They turn on **continuous backup** for point-in-time restore, because replication faithfully copies a bad deploy's corruption to every region.
- They quote the risk in terms the committee understands: "We can lose no acknowledged payment. A payment in flight during a region failure is completed by reconciliation within 15 minutes."

**Red flags:**
- "Failover groups give RPO zero." Geo-replication is asynchronous.
- "Active-active with multi-region writes" for money. Conflicts in a payments ledger aren't something to resolve after the fact.
- No reconciliation, so correctness depends entirely on the database never losing a write.

**Interviewer follow-up:** *Strong consistency adds latency to every write. The product team objects. What's your answer?*

**Answer:** Only two writes per payment pay that cost, and they're small. I'd measure it in a load test and show the p95 against checkout's latency budget. If it doesn't fit, the fallback is Session consistency with an outbox-style durable queue in the second region, which brings RPO close to zero but not to zero, and the committee has to accept that in writing.

**Interviewer follow-up:** *How often do you test this?*

**Answer:** A zone fault through Chaos Studio monthly in pre-production, a regional failover of the payments stamp quarterly during business hours, and the reconciliation job every day, because it runs in production anyway.

> 🔗 **Deep dive:** the DR ladder and RPO maths are in [Zones, BCDR and composite SLAs](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything), and ledger reconciliation in [Risk, fraud, KYC and AML](#fin-compliance).

---

### Q54. A logistics partner will push delivery updates into Horizon Shop and requires mutual TLS. HorizonCloud must also call the partner's API with a client certificate. Design both directions.

**Short answer:** **Inbound:** give the partner its own host name on **Application Gateway v2** with **mutual authentication** (the partner's CA uploaded as trusted, client certificate required), WAF on, and the verified certificate details forwarded to an internal **API Management**, which checks the thumbprint against the partner's record and validates an OAuth token from the partner's client registration. **Outbound:** the client certificate lives in **Key Vault**, and API Management (or the calling app) presents it, read through managed identity. Automate renewal, keep two certificates valid during rotation, and alert on expiry 30 days out.

**Full answer:**

Why not Front Door for the inbound side? Front Door terminates TLS at the edge, and client-certificate mTLS hasn't historically been something it offered; check the current docs before ruling it in or out. A dedicated Application Gateway listener keeps the design clear: partner traffic arrives on `partners.horizon-shop.example`, separate from shopper traffic.

```mermaid
sequenceDiagram
  autonumber
  participant P as Partner system
  participant AGW as Application Gateway v2
  participant APIM as API Management internal
  participant API as Delivery updates API
  P->>AGW: TLS ClientHello to partners host
  AGW->>P: Certificate request, trusted CA list
  P->>AGW: Client certificate and proof of key
  AGW->>AGW: Verify chain to the partner CA, check revocation if configured
  AGW->>APIM: Forward with client cert thumbprint header and bearer token
  APIM->>APIM: Thumbprint matches partner record, validate token audience and role
  APIM->>API: Forward with partner ID
  API-->>P: 202 Accepted
```

**Inbound configuration.** On Application Gateway, an SSL profile with client authentication enabled and the partner's root and intermediate CAs uploaded. Use a rewrite rule to pass the verified certificate's fingerprint in a header (server variables such as `client_certificate_fingerprint`; shape only — check the current variable names), and strip any header of that name the client sent. API Management sits in internal mode behind it and only accepts traffic from the gateway's subnet. The certificate proves the **connection** came from the partner; the OAuth token (client credentials, with a certificate credential on the partner's app registration) proves the **caller's role**.

```mermaid
flowchart LR
  P["Partner system"] -->|"mTLS"| AGW["Application Gateway"]
  AGW -->|"private"| APIM["API Management"]
  APIM --> API["Azure Container Apps<br/>delivery updates"]
  API --> SB["Service Bus"]
  APP2["Azure Container Apps<br/>shipping client"] --> APIM2["API Management<br/>outbound policy"]
  APIM2 -->|"client certificate"| PAPI["Partner API"]
  KV["Key Vault"] -.->|"certificate by managed identity"| APIM2
  KV -.->|"trusted partner CA"| AGW
```

**Outbound.** The partner issues or signs HorizonCloud's client certificate. Store it in Key Vault as a certificate object (with its private key non-exportable where the platform allows), reference it from API Management, and attach it with the `authentication-certificate` policy. Apps never hold the private key.

```xml
<!-- Outbound call to the partner: shape only, check the current policy reference -->
<inbound>
  <base />
  <authentication-certificate certificate-id="partner-client-cert-2027" />
  <set-backend-service base-url="https://api.partner.example/v2" />
</inbound>
```

**Rotation.** Partner certificates often come from the partner's own CA, so Key Vault can't auto-renew them. Subscribe to Key Vault's `CertificateNearExpiry` event, open a ticket 30 days out, upload the new certificate alongside the old one, switch the reference, and remove the old one after the partner confirms. For inbound, upload the partner's new CA before they start using it.

**What great candidates add:**
- They separate **authentication of the connection** (mTLS) from **authorisation of the action** (token roles and resource checks), and keep both.
- They log the client certificate's subject and thumbprint with every request, so disputes ("we never sent that") can be settled.
- They ask whether the partner can use a simpler, equally strong option, such as OAuth client credentials with private-key JWT, and keep mTLS where the contract requires it.

**Red flags:**
- Trusting any certificate from a public CA. Anyone can get one; trust the partner's specific CA or pin the certificate.
- Forwarding the certificate header without stripping a client-supplied one, so a caller can spoof it.
- Storing the outbound private key as a PFX file in the container image.

**Interviewer follow-up:** *The partner's certificate expires on a Sunday and their calls fail. How do you prevent a repeat?*

**Answer:** Track partner certificate expiry as data: the Application Gateway trusted CA and the partner's leaf certificate dates go into a register with alerts at 60 and 30 days, and the partner contract names a contact for renewals. Add a synthetic test that calls the endpoint with a test client certificate issued by the same CA every hour.

**Interviewer follow-up:** *Why not just use an IP allow-list?*

**Answer:** As an extra layer, fine. As the only control, no: partners change IP ranges, share egress with other customers, and an IP proves nothing about who's calling. mTLS plus a token proves both the system and the role.

> 🔗 **Deep dive:** when mTLS beats managed identity is in [Zero Trust architecture](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill), and the certificate fix at the gateway in [API gateway and BFF](#dp-gateway-bff/h-the-certificate-problem-fixed-at-the-root).

---

### Q55. A large EU customer will only buy Horizon Insights if its data is stored and processed in the EU, including the AI assistant, logs and backups. HorizonCloud's platform is UK-centred. Design it.

**Short answer:** Build an **EU stamp**: subscriptions under an EU management group whose Azure Policy **allowed locations** are EU regions only (West Europe primary, North Europe for DR). Keep every data copy in that boundary: database replicas, GRS pairs, Log Analytics workspaces, backups, Key Vault or Managed HSM keys. For AI, use **regional or EU data zone** model deployments, never Global deployments. Then hunt the **leaks**: global services (Front Door, Entra ID, DNS), support access, telemetry, and the CI pipeline. Write a data flow map and back each claim with policy compliance evidence.

**Full answer:**

Residency fails at the edges, not in the database. Map every place the customer's data could appear:

```mermaid
mindmap
  root((EU data leak points))
    Data stores
      Database geo-replicas
      Storage GRS pairs
      Backups and exports
    Operations
      Logs and traces
      Support access
      Debug snapshots
    AI
      Model deployment type
      Prompt and response storage
      Evaluation datasets
    Global services
      Edge TLS termination
      Identity directory
      DNS
    Delivery
      CI artefacts with test data
      Analytics copies
```

**The EU stamp.**

```mermaid
flowchart TB
  subgraph eu["EU boundary"]
    AGW["Application Gateway<br/>West Europe"]
    APP["Azure Container Apps<br/>West Europe"]
    SQL["Azure SQL Database<br/>West Europe"]
    SQL2["Azure SQL Database<br/>North Europe DR"]
    HSM["Key Vault<br/>Managed HSM"]
    LA["Log Analytics<br/>West Europe"]
    AOAI["Microsoft Foundry<br/>EU data zone deployment"]
  end
  CUST["EU customer users"] --> AGW
  AGW --> APP
  APP --> SQL
  SQL -.->|"geo-replica"| SQL2
  APP --> AOAI
  APP --> LA
  HSM -.->|"customer-managed keys"| SQL
```

**Guardrails.** A new management group, `mg-horizon-eu`, holds the EU subscriptions. Policies there: allowed locations for resources and resource groups (EU regions only), deny Global deployment types for AI models, require customer-managed keys for SQL and Storage, and diagnostic settings only to EU workspaces.

```bash
# Allowed locations for the EU management group (shape only)
az policy assignment create --name eu-allowed-locations \
  --scope /providers/Microsoft.Management/managementGroups/mg-horizon-eu \
  --policy "e56962a6-4747-49cd-b67b-bf8b01975c4c" \
  --params '{"listOfAllowedLocations":{"value":["westeurope","northeurope"]}}'
```

The definition ID above is the built-in "Allowed locations" policy as commonly referenced; confirm it in your tenant before use.

**Edge and global services.** Azure Front Door is a global service that terminates TLS at points of presence worldwide, so for this customer you route through a regional **Application Gateway** in West Europe instead, or document Front Door in the data flow map and get the customer's agreement. Entra ID stores directory data according to the tenant's location; check where HorizonCloud's tenant is homed and what the EU Data Boundary commitments cover today.

**AI.** Choose a deployment type whose processing stays in the EU: a regional Standard or provisioned deployment in an EU region, or an EU **Data Zone** deployment. Global deployments may process prompts in any region. Check which models are offered in those deployment types before promising a specific model. Store conversation history (if any) in the EU stamp's own database, and make sure Foundry tracing goes to the EU Application Insights.

**Support and operations.** Turn on **Customer Lockbox** for Microsoft support access, and give HorizonCloud's UK-based support engineers access through PIM with just-in-time approval and session logging, if the contract allows any access from outside the EU at all.

**What great candidates add:**
- They distinguish **residency** (where data is stored), **sovereignty** (whose laws apply and who can be compelled) and **access** (who can see it), and ask which one the customer actually needs.
- They build the stamp from the **same IaC** as the UK one, with a region parameter and an EU policy set, so it isn't a hand-built snowflake.
- They give the customer **evidence**: policy compliance reports, the data flow map, the processor list and a DPIA.

**Red flags:**
- "West Europe is in the EU, so we're done." Logs, backups and AI calls can all leave.
- Using a Global Standard model deployment because it had the most quota.
- Copying production EU data into the UK test environment for debugging.

**Interviewer follow-up:** *The customer asks: can Microsoft or HorizonCloud's UK staff ever see our data?*

**Answer:** Answer precisely. Data is encrypted with customer-managed keys in a Managed HSM in the EU; Microsoft support access requires the customer's Lockbox approval; HorizonCloud's UK staff can reach production only through PIM-approved, logged sessions, and the contract states whether that's allowed at all. Then point to the evidence for each claim.

**Interviewer follow-up:** *Does this break the active-active design in Q41?*

**Answer:** It changes it to geo-partitioning. EU customers are homed in the EU stamp and fail over within the EU (West Europe to North Europe). UK customers stay on the UK stamps. Front Door, or a regional entry for the strict customers, routes by tenant, not just by latency.

> 🔗 **Deep dive:** stamps per geography are in [Geode, deployment stamps and active-active](#dp-geode-stamps/h-pattern-deployment-stamps), and AI governance obligations in [AI governance and compliance](#llmops-governance).

---

### Q56. HorizonCloud is launching a fourth product line, Horizon Pay, a B2B invoicing and payments service that will need PCI DSS. Design its landing zone.

**Short answer:** Use the **Azure landing zone** architecture, not a new subscription someone creates in the portal. Horizon Pay gets its own child management group under Landing zones (for example `mg-horizon-pay` under Online), with the inherited platform policies plus a **PCI-scoped policy set**. Subscriptions come from **subscription vending**: one per environment, a spoke VNet from IPAM peered to the hub, egress through Azure Firewall, budgets, Defender plans, diagnostic settings and Entra groups with PIM, all from code. Build it with the **AVM-based** Bicep or Terraform accelerator, and protect platform resources with **deployment stacks** (Blueprints retire on 2027-01-31).

**Full answer:**

```mermaid
flowchart TB
  ROOT["Intermediate root<br/>mg-horizon"] --> PLAT["Platform"]
  ROOT --> LZ["Landing zones"]
  ROOT --> SBX["Sandbox"]
  ROOT --> DEC["Decommissioned"]
  PLAT --> MGMT["Management"]
  PLAT --> CONN["Connectivity"]
  PLAT --> IDN["Identity"]
  PLAT --> SEC["Security"]
  LZ --> CORP["Corp"]
  LZ --> ONL["Online"]
  ONL --> SHOP["Horizon Shop"]
  ONL --> PAY["Horizon Pay<br/>PCI policy set"]
  PAY --> SUBS["Subscriptions<br/>pay-dev, pay-test, pay-prod"]
```

The hierarchy follows the current ALZ reference, including the **Security** management group (added in 2025 for Sentinel and security tooling). Horizon Pay sits under Online because partners and customers reach it from the internet.

**What the PCI policy set adds** on top of the inherited baseline:

| Control | How |
|---|---|
| No public data endpoints | Deny `publicNetworkAccess` on SQL, Storage, Key Vault, Cosmos DB |
| Encryption with CMK | Require customer-managed keys for SQL and Storage |
| Logging retained and protected | Diagnostic settings to a dedicated workspace, immutable storage for audit exports |
| Restricted admin access | No standing Owner; PIM with approval; Bastion Premium with session recording |
| Network segmentation | Card-data subnet with NSGs allowing only the payments API; egress via firewall only |
| Prevent deletion of guardrails | Deployment stack with `denyWriteAndDelete` on the PCI policy assignments and the spoke network |

Reduce scope before you secure it: if Horizon Pay uses the payment provider's hosted fields or tokenisation, card numbers never touch HorizonCloud, and most of the estate stays out of PCI scope.

**Subscription vending.**

```mermaid
sequenceDiagram
  autonumber
  participant Dev as Horizon Pay lead
  participant Repo as Platform repo
  participant CI as Pipeline with OIDC
  participant ARM as Azure Resource Manager
  participant Hub as Connectivity hub
  Dev->>Repo: Pull request, new subscription pay-prod, CIDR from IPAM, budget, owners
  Repo->>Repo: Review by Rasika and Sanika, policy checks in CI
  CI->>ARM: Create subscription via billing alias, move to mg-horizon-pay
  CI->>ARM: Deploy spoke VNet, UDR to firewall, private DNS links
  CI->>Hub: Peer spoke to hub
  CI->>ARM: Budget, Defender plans, diagnostic settings, PIM-eligible groups
  ARM-->>Dev: Subscription ready, compliant from first deployment
```

**Key configuration** (shape only — check the current module version):

```bicep
module paySub 'br/public:avm/ptn/lz/sub-vending:0.4.0' = {
  name: 'vend-horizon-pay-prod'
  params: {
    subscriptionAliasName: 'sub-horizon-pay-prod'
    subscriptionDisplayName: 'Horizon Pay prod'
    subscriptionBillingScope: billingScope
    subscriptionWorkload: 'Production'
    subscriptionManagementGroupId: 'mg-horizon-pay'
    virtualNetworkEnabled: true
    virtualNetworkLocation: 'uksouth'
    virtualNetworkAddressSpace: [ '10.44.0.0/22' ]   // the Horizon Pay row in the Chapter 2 address plan
    hubNetworkResourceId: hubVnetId
    virtualNetworkUseRemoteGateways: false
  }
}
```

**Tooling currency.** The classic ALZ-Bicep repository is deprecated and archives on 2027-02-16; the AVM-based accelerators are the defaults for both Bicep and Terraform. If HorizonCloud uses Terraform, note that AzureRM 5.x (GA July 2026) no longer auto-registers resource providers, so the vending module must register them.

**What great candidates add:**
- They make the landing zone a **product with an SLA**: a new subscription in a day, with a documented request form and a named platform owner (Rasika).
- They plan **day 2**: policy exemptions with expiry dates, a monthly compliance review, and the observability baseline from Q52 applied automatically.
- They keep **dev** in the same hierarchy with lighter policies, so developers aren't forced into the sandbox for everything, but card-like test data is banned there.

**Red flags:**
- One subscription for all environments "to keep it simple".
- Designing PCI controls before asking whether tokenisation can take the estate out of scope.
- Building new governance on Azure Blueprints in 2026.

**Interviewer follow-up:** *The Horizon Pay team wants Owner on their production subscription to move fast. What do you say?*

**Answer:** They get Contributor-like rights through PIM-eligible roles with approval in production, full rights in dev, and a pipeline identity that deploys production. Owner would let them change role assignments and remove policies, which breaks PCI's access controls. I'd offer fast paths instead: pre-approved templates and a same-day exemption process.

**Interviewer follow-up:** *How do you stop someone deleting the spoke's route to the firewall?*

**Answer:** The spoke network and its route table are deployed as a deployment stack with `denyWriteAndDelete`, excluding only the platform pipeline's identity. A policy with the `deny` effect also blocks routes that bypass the firewall, and Defender for Cloud flags drift.

> 🔗 **Deep dive:** the ALZ hierarchy and vending are in [Hierarchy, management groups and landing zones](#az-hierarchy-alz/h-subscription-vending-subscriptions-as-a-product), deployment stacks in [Azure Policy, RBAC and deployment stacks](#az-governance-policy/h-a-deployment-stack-with-deny-settings-for-the-hub), and PCI scope in [Risk, fraud, KYC and AML](#fin-compliance/h-pci-dss-scope-reduction-never-touch-the-card-number).

---

## Rapid-fire round

Use these as one-minute warm-ups before a mock interview.

| # | Question | One-line answer |
|---|---|---|
| 1 | What limit breaks first for a hot product in Cosmos DB? | The logical partition, at about 10,000 RU/s and 20 GB |
| 2 | When did default outbound access end for new subnets? | 2026-03-31; give subnets explicit egress |
| 3 | Can NAT Gateway StandardV2 sit on a SQL MI delegated subnet? | No; not on SQL MI, ACI or PostgreSQL flexible delegated subnets |
| 4 | When do Azure Cache for Redis Enterprise tiers retire? | 2027-03-31; Basic, Standard and Premium on 2028-09-30 |
| 5 | Which Azure Managed Redis tier can't hold a vector index? | Flash Optimized, which has no search module |
| 6 | Does duplicate detection give exactly-once processing? | No; it drops duplicate sends in a window. Use an inbox |
| 7 | When does Purview data governance reach end of support? | 2027-11-12; security and compliance features stay |
| 8 | Which header carries the user's token for AI Search ACL trimming? | `x-ms-query-source-authorization` |
| 9 | What does `llm-token-limit` return on TPM versus quota breach? | 429 for tokens per minute, 403 for the quota |
| 10 | Key Vault's default access model from API 2026-02-01? | Azure RBAC |
| 11 | Does a failover group give region RPO zero? | No; geo-replication is asynchronous |
| 12 | Which Grafana tier for new instances? | Standard; Essential is deprecated |
| 13 | What happens to alerts when a table moves to Auxiliary? | They stop working on that table |
| 14 | What replaced Azure Blueprints? | Template specs plus deployment stacks; Blueprints retire 2027-01-31 |
| 15 | Which Functions plan for new Linux apps? | Flex Consumption; Linux Consumption retires after 2028-09-30 |
| 16 | Minimum retention for the Cold blob tier? | 90 days |

## Questions to ask your interviewer

- "Which retirement on your estate worries you most, and who owns the plan?"
- "What's the last region or zone failure you rehearsed, and what broke?"
- "How do teams get a new subscription today, and how long does it take?"
- "What is the cost per order or per user, and who looks at it each month?"
- "Where does data residency come up in sales conversations?"

## Where to go next

- Start with [the HorizonCloud story](#azs-story) and the [master chooser](#azs-chooser) if you haven't read them.
- Service depth by chapter: [compute](#azs-compute), [networking](#azs-networking), [storage](#azs-storage), [databases](#azs-databases), [integration](#azs-integration), [security](#azs-security), [observability and DevOps](#azs-observability-devops) and [AI and data](#azs-ai-data).
- Warm up with [Tier 1](#azs-interview-tier1) and [Tier 2](#azs-interview-tier2), then come back here for timed practice: 20 minutes per scenario, out loud, with a whiteboard.
- For architecture depth beyond this track: [AZ-305 architect scenarios](#az-interview-tier3), [principal messaging design](#messaging-interview-principal) and [RAG system design](#rag-interview-tier3).

## Sources

- Microsoft Learn, Azure Front Door and its classic retirement FAQ: https://learn.microsoft.com/azure/frontdoor/classic-retirement-faq
- Microsoft Learn, Web Application Firewall rule set support policy: https://learn.microsoft.com/azure/web-application-firewall/ruleset-support-policy
- Microsoft Learn, Azure Container Apps serverless GPUs: https://learn.microsoft.com/azure/container-apps/gpu-serverless-overview
- Microsoft Learn, Azure Functions hosting options: https://learn.microsoft.com/azure/azure-functions/functions-scale
- Microsoft Learn, App Service Premium v4: https://learn.microsoft.com/azure/app-service/app-service-configure-premium-v4-tier
- Microsoft Learn, VM size migration (v6 and v7): https://learn.microsoft.com/azure/virtual-machines/migration/sizes/sizes-v6-v7-migration-overview
- Microsoft Learn, Hyperscale named replicas: https://learn.microsoft.com/azure/azure-sql/database/service-tier-hyperscale-replicas
- Microsoft Learn, Azure Cosmos DB partitioning: https://learn.microsoft.com/azure/cosmos-db/partitioning-overview
- Microsoft Learn, Azure Cosmos DB consistency levels: https://learn.microsoft.com/azure/cosmos-db/consistency-levels
- Microsoft Learn, Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Microsoft Learn, Azure Cache for Redis retirement FAQ: https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq
- Microsoft Learn, Service Bus quotas: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas
- Microsoft Learn, Event Grid tiers: https://learn.microsoft.com/azure/event-grid/choose-right-tier
- Microsoft Learn, Blob access tiers: https://learn.microsoft.com/azure/storage/blobs/access-tiers-overview
- Microsoft Learn, Azure Storage redundancy: https://learn.microsoft.com/azure/storage/common/storage-redundancy
- Microsoft Learn, default outbound access: https://learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access
- Microsoft Learn, NAT Gateway SKUs: https://learn.microsoft.com/azure/nat-gateway/nat-sku
- Microsoft Learn, DNS Private Resolver: https://learn.microsoft.com/azure/dns/dns-private-resolver-overview
- Microsoft Learn, private endpoint network policies: https://learn.microsoft.com/azure/private-link/disable-private-endpoint-network-policy
- Microsoft Learn, Key Vault access control default: https://learn.microsoft.com/azure/key-vault/general/access-control-default
- Microsoft Learn, API Management v2 tiers: https://learn.microsoft.com/azure/api-management/v2-service-tiers-overview
- Microsoft Learn, AI gateway capabilities in API Management: https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- Microsoft Learn, llm-token-limit policy: https://learn.microsoft.com/azure/api-management/llm-token-limit-policy
- Microsoft Learn, API Management backends and pools: https://learn.microsoft.com/azure/api-management/backends
- Microsoft Learn, Azure AI Search document-level access: https://learn.microsoft.com/azure/search/search-document-level-access-overview
- Microsoft Learn, agentic retrieval: https://learn.microsoft.com/azure/search/agentic-retrieval-overview
- Microsoft Learn, Foundry models sold directly by Azure: https://learn.microsoft.com/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure
- Microsoft Learn, model retirement schedule: https://learn.microsoft.com/azure/foundry/openai/concepts/model-retirement-schedule
- Microsoft Learn, Azure OpenAI API version lifecycle (v1 API): https://learn.microsoft.com/azure/foundry/openai/api-version-lifecycle
- Microsoft Learn, Azure AI Content Safety overview: https://learn.microsoft.com/azure/ai-services/content-safety/overview
- Microsoft Learn, Fabric mirroring overview: https://learn.microsoft.com/fabric/mirroring/overview
- Microsoft Learn, Fabric capacity throttling: https://learn.microsoft.com/fabric/enterprise/throttling
- Microsoft Learn, upgrade paths from Azure Data Factory to Fabric: https://learn.microsoft.com/fabric/data-factory/upgrade-paths
- Microsoft Learn, Partner Center announcements, November 2026 (Purview data governance retirement): https://learn.microsoft.com/partner-center/announcements/2026-november
- Microsoft Learn, Enable Azure Monitor OpenTelemetry: https://learn.microsoft.com/azure/azure-monitor/app/opentelemetry-enable
- Microsoft Learn, Log Analytics table plans: https://learn.microsoft.com/azure/azure-monitor/logs/logs-table-plans
- Microsoft Learn, Azure Managed Grafana overview: https://learn.microsoft.com/azure/managed-grafana/overview
- Microsoft Learn, savings plans versus reservations: https://learn.microsoft.com/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation
- Microsoft Learn, Azure Blueprints retirement FAQ: https://learn.microsoft.com/azure/governance/blueprints/blueprint-retirement-faq
- Microsoft Learn, deployment stacks: https://learn.microsoft.com/azure/azure-resource-manager/bicep/deployment-stacks
- Azure Landing Zones documentation and accelerators: https://azure.github.io/Azure-Landing-Zones/accelerator
- Google SRE Workbook, alerting on SLOs: https://sre.google/workbook/alerting-on-slos/
