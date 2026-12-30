---
title: Interview bank · Tier 3, multi-service production scenarios
track: Azure Services Field Guide
date: 2026-12-02
summary: Eighteen real situations at principal (most senior) level, from a 20× Black Friday traffic peak and a private-by-default Azure setup to payments with zero data loss, two service retirements, an AI gateway and an EU data residency design. Each is answered with HorizonCloud designs, key settings, red flags and hard follow-up questions.
---

Black Friday is in ten weeks, and nobody can move it. The posters are already printed. Everybody talks about servers, and there is one question that nobody has asked.

After these 18 situations, you can join many services into one design. You can say where it breaks first, what it costs, and how you'd go back.

## Learning objectives

After reading this page, you'll be able to:

- Design a system for a big traffic peak or the loss of a region.
- Make services private and remove secrets.
- Design order processing that has exactly one effect.
- Plan migrations, cost cuts and retiring services.
- Plan AI, data and security for strict requirements.

## In short

Tier 1 checked that you know what each Azure service is for. Tier 2 checked that you can choose between two services and explain what you gain and lose. Tier 3 checks something bigger.

**Can you join eight services into one system that survives its worst day?** Can you also say what it costs and what it cannot do? And can you say how you would move to it without an outage? For example, the old cache stays on for a week, until the new one has proved itself.

These 18 questions (Q39 to Q56) are the ones asked in a final interview round. The roles are principal Azure architect, cloud solutions lead or staff platform engineer. Each question is a real situation.

No single answer is right, but some answers are clearly better. The difference is rarely how well you know the products. It is **judgement**. Which service did you not choose? Which limit did you check first? Which retirement date did you plan for? How would you know that the design was failing?

Every answer uses **HorizonCloud**, the UK and EU company from this track. It runs three products: **Horizon Shop** (online shop), **Horizon Learn** (video learning) and **Horizon Insights** (data analysis plus an AI assistant). Production runs in UK South (`-prod-uks`) and West Europe (`-prod-weu`). Every £ figure is illustrative (an example only).

> **When these happen.** Most situations are set in HorizonCloud's second year. HorizonCloud ran **no AKS in year one** ([Chapter 1](#azs-compute)). Its first cluster arrived in month 13, for a product that needed a Kubernetes operator ([Tier 2, Q38](#azs-interview-tier2/h-q38-azure-container-apps-or-aks-for-horizon-learn-s-growing-set-of-services)). So where an answer below includes AKS (Q40, Q50, Q52), it describes the year-two setup.

The questions are grouped into five parts:

- **Part A**, scale, the private network and identity (Q39 to Q42)
- **Part B**, events, media and money (Q43 to Q45)
- **Part C**, moving systems, AI and data platforms (Q46 to Q48)
- **Part D**, retirements and shared platforms (Q49 to Q52)
- **Part E**, regulated and high-risk designs (Q53 to Q56)

## How principal-level Azure answers differ

A senior engineer knows how to set up a service. A principal knows **which services belong together, where their limits meet, and what happens where they join**. Vikram, HorizonCloud's CTO, says it like this when he interviews architects:

> **Vikram:** "Anyone can draw Front Door, a container platform and a database. I want to hear where that drawing breaks at twenty times the traffic. Which bill doubles? Which of those boxes is Microsoft retiring next year?"

| Area | Senior answer | Principal answer |
|---|---|---|
| **Scope** | Sets up one service well | Designs the joins between services: identity, DNS, retries, quotas |
| **Limits** | "It autoscales" | Names the limit that is reached first (a partition, a SNAT port, a token quota) and designs around it |
| **Failure** | Adds a second region | States RPO and RTO (data you can lose, time to recover) for each data store, and proves them with a practice drill |
| **Lifecycle** | Uses what the portal offers | Checks retirement dates and puts new work on the replacement service |
| **Cost** | "Use reservations" | Links each saving to a service target (SLO), so savings never use up the error budget (the allowed failures) |
| **Security** | "Private endpoints everywhere" | Designs DNS, outgoing traffic and identity together, so private really means private |
| **Change** | Draws the final picture | Plans the move in steps (waves) that can be undone, with a way back for each |
| **People** | Solves it alone | Names who decides (CTO, security, FinOps, data lead), and what proof each one needs |

### The answer shape that works

Most candidates start to draw at step 3. But "twenty times" can mean two things. For example, twenty times more pictures are a job for the cache. Twenty times more payments are not.

```mermaid
flowchart TB
  A["1 · Clarify<br/>load, data, regions, compliance, budget"] --> B["2 · Find the binding limit<br/>what breaks first at this scale"]
  B --> C["3 · Compose services<br/>edge, compute, data, messaging, identity"]
  C --> D["4 · Configure the seams<br/>DNS, retries, quotas, keys"]
  D --> E["5 · Failure and recovery<br/>zones, regions, RPO, RTO, drills"]
  E --> F["6 · Lifecycle and cost<br/>retirements, commitments, FinOps"]
  F --> G["7 · Migration and evidence<br/>waves, rollback, metrics"]
```

> **Aha!** Step 2 is where principals differ from seniors. A system rarely fails at its weakest service. It fails at the first limit that nobody wrote down. It may be a 20 GB logical partition, a queue's message size, a tokens-per-minute quota or a subnet with no way out.

### How these answers are scored

Interviewers at this level usually look for four things:

1. **Joining services:** did you use the right service for each job, and say why the second choice lost?
2. **Detail when asked:** when the interviewer pushes on one box, can you go down to the SKU, the setting, the policy or the KQL query?
3. **Currency:** do you know what is retiring (Azure Cache for Redis, Purview data governance, Front Door classic) and what replaced it?
4. **Communication:** could Sunita, the CEO, follow the first two minutes? Could Amit, the developer, build from the last ten?

Each question below has a **Short answer** and a **Full answer** with HorizonCloud diagrams and key settings. Then come **What great candidates add**, **Red flags**, and two or three **Interviewer follow-ups** with answers.

The candidate draws nine boxes, and all the lines are straight.

"Very nice," says Vikram. He wipes one box away. "And now?"

> 🔗 **Deep dive:** the questions about one service are in [Tier 1](#azs-interview-tier1), and the choices between two services are in [Tier 2](#azs-interview-tier2). The table to look up a situation is in [the master chooser](#azs-chooser).

---

## Part A · Scale, the private network and identity

"Everything scales by itself," says the candidate.

"How fast?" asks Vikram.

"In a few minutes."

"Our sale opens in a few seconds."

### Q39. Black Friday is in ten weeks. Horizon Shop normally peaks at 2,000 requests a second, and marketing expects 20 times that for six hours. Design the platform: Front Door, Container Apps or AKS, Azure SQL Hyperscale or Cosmos DB, Redis and Service Bus.

> **The idea:** Don't let the full peak reach every layer. Cache, scale the stateless parts and use a queue to smooth sudden bursts.

**Short answer:** Take the peak in layers, so that no layer sees 20×.

- **Azure Front Door Premium** serves the catalogue from cache and blocks bots with WAF.
- **Azure Managed Redis** answers product and price reads.
- **Container Apps** (or AKS, if you already run it) scales the stateless layer (servers that keep no data) by the number of requests at the same time.
- **Service Bus Premium** turns the sudden burst of checkouts into a steady queue for payment and order handling.

Split the data layer by how it is used. Use **Cosmos DB** for shopping carts (many writes, looked up by key). Use **Azure SQL Hyperscale** for orders and stock (transactions), with named replicas for reads. Then scale up in advance and load test at 25×. Protect the busiest path with a queue, rate limits and a "graceful degradation" switch (turn off extras to keep the main function).

**Full answer:**

First ask for clear numbers, because "20×" means different things at each layer. Using Nisha's traffic data, you split the illustrative 40,000 requests a second at peak:

| Traffic type | Share | Requests/s at peak | Where it should be served |
|---|---|---|---|
| Static files and images | 55% | 22,000 | Front Door cache, never the origin |
| Catalogue and price reads | 30% | 12,000 | Redis, then a Hyperscale named replica |
| Cart writes | 10% | 4,000 | Cosmos DB |
| Checkout | 5% | 2,000 | Through a queue, about 100 orders a second |

That table changes the design question. The origin (your own servers) does not need to survive 40,000 requests a second. It needs to survive about 18,000: 12,000 reads, mostly answered from the cache, and 6,000 writes. Checkout needs to be **durable** (never lost), not instant.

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

**The edge.** Use Front Door Premium with WAF:

- the Default Rule Set 2.2 (GA on Front Door since March 2026);
- the Bot Manager rule set;
- your own rate limit rule on `/checkout` for each client IP.

Cache catalogue pages for 60 seconds. Set query string handling so that tracking parameters do not split the cache into many copies. Front Door reaches the origin over **Private Link**, so nobody can go around the WAF.

**Compute: Container Apps or AKS.** Do not move to a new platform ten weeks before Black Friday. If Horizon Shop runs on Container Apps today, keep it:

- use a **Dedicated workload profile** for the storefront (cores you can predict, no noisy neighbours) and the Consumption profile for workers;
- scale rules: number of requests at the same time for the API, and a Service Bus queue length rule (KEDA) for workers;
- set the **minimum replicas** high from 06:00 on the day. Scaling up from nothing in the first minute of a sale is the well-known failure.

If the shop ran on AKS, the same ideas apply. Use node auto-provisioning (machines added automatically), node pools scaled in advance, and Gateway API through the app routing add-on (ingress-nginx no longer gets fixes). The detailed comparison is in [AKS vs Container Apps](#k8s-aks-vs-aca/h-the-decision-playbook).

**Data.** Carts are written all the time, read by key and then thrown away. That is **Cosmos DB**, partitioned on `/cartId`, with autoscale throughput and Session consistency. Orders and stock need transactions across rows.

That is **Azure SQL Hyperscale**. Raise the primary's vCores the day before. Add a **named replica** (up to 30 per primary) for reading the catalogue and order history, so reports never compete with checkout.

The hot spot is **stock for the doorbuster product** (the big deal item). One row updated 2,000 times a second becomes a queue of waiting locks. Two fixes work together.

First, keep stock in **buckets**: ten rows for each busy product (SKU), each with a tenth of the units, picked at random. Second, reserve the stock in the checkout worker, not in the web request.

**Redis.** Use **Azure Managed Redis** (Balanced or Memory Optimized), not Azure Cache for Redis, which is retiring (see Q49). Use cache-aside for product and price, with a short TTL (life time) and jitter (a small random change), so keys do not all expire together.

At 05:30, load the top 5,000 products into the cache in advance (pre-warm).

**Service Bus.** Use Premium, so you get your own messaging units and steady delay. Checkout writes the order and an outbox row (a "to send" record) in one SQL transaction. A relay publishes to the `orders` queue.

Workers process at a speed the payment provider accepts. Duplicate detection is on, and consumers are idempotent (safe to run twice). Q43 explains this in more detail.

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

**Key settings** (shape only — check the current API version):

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
- They ask for **higher quotas** in week 1: vCPUs per region, Container Apps environment cores, Service Bus messaging units and Cosmos DB throughput. Quotas are limits that autoscale cannot pass on the day.
- They design a **degradation ladder** (turn things off step by step): first recommendations, then reviews, then live stock numbers, long before checkout is at risk. Each step is a feature flag in App Configuration.
- They test with **Azure Load Testing** at 25× (for spare room). During that test, not in a separate week, they cause a failure with Chaos Studio (a lost zone or a Redis failover).

**Red flags:**
- "Everything autoscales." Autoscale reacts in minutes, but a sale opens in seconds.
- Keeping the hot product's stock counter in **one Cosmos DB logical partition**. A logical partition can do about 10,000 RU/s at most, and every write to it waits behind the others.
- Calling the payment provider directly in the web request (synchronously) at 20× the normal rate, with no queue and no idempotency key.

**Interviewer follow-up:** *Why not move orders to Cosmos DB too, so you have only one database?*

**Answer:** Orders and stock need transactions across many rows, and relational reports. Hyperscale gives both, with read scale-out. Cosmos DB can do transactional batches, but only inside one logical partition, and the order-plus-stock update crosses partitions.

Also, moving the orders store ten weeks before the event would be the riskiest change in the plan. Two databases, each suited to how it is used, is the simpler design here, not the more complex one.

**Interviewer follow-up:** *At 10:02 on the day, Front Door shows more and more 5xx errors from the origin. What do you look at first?*

**Answer:** First, find out if one dependency is failing or all of them. The application map in Application Insights shows which call fails.

- Redis timeouts mean the cache is full. Reduce load with the degradation flags, and check if one hot key is overloading one shard (cache partition).
- If it is SQL, check that the stock buckets are spread evenly and that the named replica is not behind.
- If replicas are still scaling, the minimum was too low. Raise it now, and write that number into next year's runbook.

The first action is always to protect checkout. Then find the cause.

**Interviewer follow-up:** *On the morning of the event, marketing moves the start one hour earlier. What changes?*

**Answer:** Only the timetable, if the design is right. The minimum scale, the cache pre-warm and the replica scale-up are all jobs started by time. So you move the start times and run the pre-warm again. That is why the runbook uses scheduled jobs, not a person clicking buttons at 05:30.

---

### Q40. Shweta wants every PaaS service in the estate to be private by default: no public endpoints, no surprise internet egress. Design it, including DNS and outbound traffic.

> **The idea:** Private means handling three paths together: traffic coming in, name lookup and traffic going out.

**Short answer:** Solve three problems together.

- **Traffic into PaaS (managed services):** private endpoints for every data service, with public network access off.
- **Name lookup:** one set of `privatelink.*` Private DNS zones. Keep them in one place, the connectivity subscription, linked to the hub and filled automatically by Azure Policy. On-premises reaches them through **Azure DNS Private Resolver**.
- **Outgoing traffic:** default outbound access was retired for new subnets on 2026-03-31. So every subnet that needs the internet gets a clear path. Use Azure Firewall in the hub for traffic you inspect. Use a NAT Gateway for heavy outgoing traffic to destinations on an allow list.

Then use policy to block any public endpoint, and check for drift (settings slowly changing).

**Full answer:**

The common mistake is to treat "private" as one tick box. It is really three flows, and each fails in a different way:

| Flow | Typical failure | Fix |
|---|---|---|
| App to PaaS | The private endpoint exists, but DNS still gives the public IP | Central Private DNS zones, linked to the right VNets |
| On-premises to PaaS | On-premises DNS sends the question to the public DNS | Conditional forwarders to the Private Resolver's inbound endpoint |
| Workload to internet | A new subnet has no way out, and calls time out | A NAT Gateway or firewall route, set clearly |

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

**Private endpoints and public access.** First create the endpoint and prove that name lookup and connection work. Only then set `publicNetworkAccess` to `Disabled`. If you do it the other way round, you break every client that got the public address.

The private endpoint gets a NIC (network card) in the spoke subnet. Set the subnet's `privateEndpointNetworkPolicies` to `Enabled` if you want NSGs and UDRs to apply to that traffic (the default is `Disabled`).

**DNS.** Clients keep using the public name, `sql-horizon-shop-prod-uks.database.windows.net`. Azure's public DNS returns a CNAME (alias) to `...privatelink.database.windows.net`. The private zone answers that name with the private IP, but only for VNets linked to the zone. So:

- Create each `privatelink.*` zone **once**, in the connectivity subscription.
- Link it to the hub VNet. Set spokes to use the resolver's inbound endpoint as their DNS server (or link the zones to every spoke).
- Assign the built-in **DeployIfNotExists** policies. They add each new private endpoint's A record to the central zone, so app teams never create their own zones.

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

**Outbound.** New subnets are private by default, so you must choose a way out clearly:

- **Inspected outgoing traffic** (most workloads): a UDR (your own route) sends `0.0.0.0/0` to Azure Firewall in the hub. Application rules allow only named FQDNs (server names), such as the payment provider and package copies.
- **Heavy outgoing traffic** (thousands of calls a minute to one partner): a **NAT Gateway** on the subnet. StandardV2 became GA in January 2026 and is zone redundant. But it needs StandardV2 public IPs and you cannot upgrade a Standard one in place. It is also not supported on delegated subnets for SQL Managed Instance, Container Instances or PostgreSQL flexible server. Tier 2 explains SNAT exhaustion (running out of outgoing ports) in detail.

**Guardrails** (safety rules; shape only — check the current policy definitions):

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
- They plan for **services that cannot be fully private** or need extra steps. Front Door reaches origins through Private Link (Premium). Build agents must run inside the network (managed DevOps pools or self-hosted agents). And the portal screens that show data stop working from outside.
- They know the **DNS Private Resolver** limits: endpoint subnets of /28 to /24, used only by the resolver, and about 10,000 queries per second for each endpoint.
- They know that a UDR must be **at least as wide as the VNet range** to replace the /32 route that a private endpoint adds. A `0.0.0.0/0` route does not replace it.

**Red flags:**
- Each team creating its own `privatelink.database.windows.net` zone. The second zone splits DNS across the company and breaks name lookup for one half.
- "Service endpoints are the same thing." They keep the public IP and work only from Azure VNets. They are a different control.
- Turning off public access before you check DNS from every caller, including on-premises.

**Interviewer follow-up:** *A developer says, "Storage worked yesterday from my laptop. Now it says 403." What happened, and is it a problem?*

**Answer:** Public network access was turned off, so the design is working. The fix is not to open it again. Developers reach data through the VPN or Bastion into the network, or use a development subscription with looser rules.

If they need to see blobs in the portal, use the portal's private access route or a jump host. A jump host is a safe VM inside the network. Do not use a firewall exception.

**Interviewer follow-up:** *How do you prove to the auditor that nothing is public?*

**Answer:** Show three kinds of proof:

- the Deny policy assignments and whether resources follow them;
- a scheduled Resource Graph query for `publicNetworkAccess` across all subscriptions;
- Defender for Cloud's advice about public endpoints.

The query result goes to a workbook, and each finding opens a ticket automatically.

> 🔗 **Deep dive:** for the CNAME chain, resolver rulesets and zones filled by policy, see [Private endpoints and the DNS trap](#az-private-endpoints-dns/h-centralised-zones-and-azure-policy-to-fill-them). For the design of outgoing traffic, see [NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

---

### Q41. Sunita wants Horizon Shop to stay up through the loss of a whole region. Design multi-region active-active for the web tier and the data.

> **The idea:** Running in two regions is easy for stateless web servers and hard for data. Decide for each data store what you can afford to lose.

**Short answer:** Active-active (both regions serve users) is easy for stateless compute and hard for data. So start the design with the data. Run identical **stamps** (full copies of the system) in UK South and West Europe behind **Azure Front Door**, with health checks and routing by lowest delay. Decide for each data store:

- **Cosmos DB** carts can accept writes in both regions, where the last write wins, because losing one cart change is acceptable.
- **Orders and stock** keep one writer (Hyperscale primary in one region, copy in the other, failover group), because selling the same item twice is not acceptable.

Then state the honest RPO and RTO (data you can lose and time to recover) for each store, and practise them.

**Full answer:**

Start with this question to Sunita: "When a region fails, what is the worst thing customers may see?" For carts, a missing last item is fine. For orders, losing a confirmed order is not fine, and selling the same last unit twice is not fine either. These answers decide the data design.

| Data | Write model | Conflict handling | Region-loss RPO, illustrative |
|---|---|---|---|
| Carts (Cosmos DB) | Writes in several regions | Last writer wins on `_ts` | Seconds. One cart change may be lost |
| Catalogue (SQL, mostly read) | One writer, read replicas in both regions | None needed | Seconds |
| Orders and stock (SQL Hyperscale) | One writer, a second copy in another region | Avoided by design | Seconds, because copying is asynchronous (later). Compare with the payment provider |
| Sessions (Azure Managed Redis) | Separate for each region | Can be built again | Lost. Users sign in again |
| Images (Storage) | GZRS, read from both regions | None | Up to the copy delay |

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

**Web tier.** Deploy both stamps from the same Bicep with a region setting, so they cannot become different. Front Door routes by delay, with health checks on a `/healthz/deep` address that checks the stamp's own dependencies.

The check must be honest but not too sensitive. If it fails every time the shared Cosmos account has a small problem, Front Door will stop sending traffic to both regions at once.

**Writes to the one-writer store.** The West Europe stamp writes orders across regions to the UK South primary. This adds delay to checkout only (reads stay local, from the geo-secondary copy or a named replica). The failover group gives a fixed listener name, so the connection string does not change after failover.

**Failover decision.** For SQL, use a **customer-managed** failover policy (you decide), started by your runbook. Automatic failover sounds nice. But a copy that is updated later may be behind, and making it the primary means accepting that loss. A person makes that decision: the incident commander, using rules that Vikram approved in advance.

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

**Queue-only mode** is the trick. It makes the RTO for *taking orders* almost zero, even while the database fails over. Checkout writes to a Service Bus namespace in its region, and workers empty it once the new primary is up.

**Key settings** (shape only):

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
- They check what this means for **data residency** (where data must stay). If EU customers' orders must stay in the EU (Q55), a primary in UK South is the wrong place for them. A cleaner design is **stamps split by geography**: EU customers live in West Europe and UK customers in UK South. Each has its own primary, plus a disaster recovery copy in another region where the rules allow.
- They count the **hidden regional dependencies**: Key Vault, the container registry, App Configuration, the identity provider and the CI pipeline (build system). A stamp that downloads images from a registry in the failed region cannot scale.
- They point out that **traffic between zones is free** (since May 2024), but traffic between regions is billed. So many writes across regions appear on Ashok's cost report.

**Red flags:**
- "Writes in several regions for everything." With last-writer-wins on stock, you sell more than you have, and nobody notices.
- Active-active with no practice drill. Until you have failed over during working hours, the RTO is a guess.
- One Front Door check that tests every dependency, including shared ones, so one small shared problem takes both regions out.

**Interviewer follow-up:** *Why not use Cosmos DB for orders, with writes in several regions and your own conflict resolver (code that settles clashes)?*

**Answer:** You can, and some shops do. But a custom resolver for stock means writing a merge step that decides afterwards who gets the last unit. Then you tell a customer that their confirmed order is cancelled.

With one writer, the clash never happens. You pay with extra delay for writing across regions, at checkout only. For HorizonCloud's volumes, that is the better choice.

**Interviewer follow-up:** *What is the composite availability (combined uptime) of this design?*

**Answer:** I would work it out for each user journey, not for each service. Browsing needs Front Door plus either stamp, and the cache or database read path. The two stamps are in parallel: multiply the chances that each fails, and take that from one.

Checkout also needs the one SQL primary, so its number is lower. That changes if queue-only mode counts as "available". It should count, because orders are still accepted.

I would do the maths by hand with the published SLAs. I would not give a number without checking the current SLA documents.

> 🔗 **Deep dive:** stamps and geodes (copies that can each serve any user) are in [Geode, deployment stamps and active-active](#dp-geode-stamps/h-pattern-multi-region-active-active). The maths for composite SLA is in [Zones, BCDR and composite SLAs](#az-bcdr/h-composite-slas-the-maths-every-architect-must-do-by-hand).

---

### Q42. After a connection string turned up in a public repository, Vikram wants "zero secrets everywhere". Design it for apps, pipelines, data services and the few third-party APIs that only accept keys.

> **The idea:** The safest secret is one that doesn't exist. Use identities where you can, and lock away only what you must keep.

**Short answer:** Replace secrets with **identities** everywhere Azure supports Entra login. Keep secrets only where an outside company forces you.

- Apps use **managed identities** (Azure-managed logins, user-assigned, one per workload) with RBAC to SQL, Cosmos DB, Storage, Service Bus and Key Vault. Then turn **off** local and key-based login.
- Pipelines use **workload identity federation** (trust in a token from GitHub, called OIDC), so no client secret exists.
- AKS pods use **Workload Identity**.
- The outside keys that remain live in **Key Vault** (RBAC mode). Events trigger their rotation (regular change), and apps read them while running, using managed identity.

Azure Policy then blocks key-based login, so it cannot come back.

**Full answer:**

Start with a list. Shweta's scan found 41 secrets across HorizonCloud. You sort each one:

| Secret today | Replace with | Then switch off |
|---|---|---|
| SQL connection string with password | Managed identity, a user stored inside the database | SQL login (Entra only) |
| Storage account key, SAS (access link) in settings | Managed identity with data rights. User-delegation SAS (signed with an Entra login) for uploads | Shared key access |
| Service Bus connection string | Managed identity with the Data Sender and Data Receiver roles | Local login (SAS) |
| Cosmos DB primary key | Managed identity with a Cosmos DB data role | Key-based login |
| Secret of the deployment service principal (app account) | GitHub OIDC federated credential | The client secret |
| Payment provider API key | Key Vault secret, rotated | Cannot remove: outside company |
| Secret for signing partner webhooks | Key Vault secret, rotated with two keys | Cannot remove: outside company |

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

**Apps.** Create one **user-assigned** managed identity for each workload in each environment. Never share one between services. The platform team's Bicep creates it, so it stays when the app is deployed again.

Give role assignments at the smallest level: the exact queue, container or database. In code, `DefaultAzureCredential` is fine in development. Production uses `ManagedIdentityCredential` with the client ID, so the code cannot fall through to a login you did not expect.

**Pipelines.** A federated credential on the deployment identity trusts tokens from GitHub for one code repository and one environment. While running, the pipeline swaps its GitHub (OIDC) token for an Entra token. There is no secret that could leak.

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

**Key Vault for what must remain.** New vaults use **Azure RBAC** by default from control-plane API 2026-02-01. Preview versions of this API retire from 2027-02-28, and the older stable versions have no date at the moment. Update the API versions in your IaC (infrastructure as code) templates anyway.

Turn on soft delete and purge protection, and use a private endpoint. A Function listens for the `SecretNearExpiry` Event Grid event and rotates the payment provider key through the provider's API. Two keys are valid at the same time during the change.

**Switch off the old way** (shape only — check property names):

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
- They plan the **order of the switch**: add the managed identity and role, then deploy code that uses it. Watch sign-in logs and data logs to confirm that keys are no longer used. Only then turn off local login. The other order causes an outage.
- They mention **token caching**: role changes can take time to apply because tokens are cached. So removing a role does not work at once. This matters when you respond to an incident.
- They remember that **user-delegation SAS** (signed with a key that Entra issues) still lets browsers upload straight to Blob Storage without an account key.

**Red flags:**
- "We put all the secrets in Key Vault, so we are done." The vault holds them, but they still exist. They can still leak through logs and still need rotation.
- One managed identity shared by every app. If it is stolen, the whole company setup is affected (blast radius).
- Turning off shared key access on a Friday, on a storage account where a service still uses keys.

**Interviewer follow-up:** *What is the "secret zero" in your design (the first secret that protects all the others)?*

**Answer:** HorizonCloud stores none. The Azure platform holds the credential of a managed identity, and the app gets it through the local identity address. GitHub's issuer creates a new token for each job.

So trust now depends on settings: the subject of the federated credential and the role assignments. The control becomes "who can edit federated credentials and role assignments". That right belongs in PIM (temporary admin rights) and is audited.

**Interviewer follow-up:** *An old Windows service on a VM in a rented data centre (colocation) needs a database. How does it get an identity?*

**Answer:** Connect the server to **Azure Arc** (which manages servers outside Azure). This gives it a managed identity. Use that identity for Entra login to Azure SQL.

If Arc is not possible, use a certificate-based service principal. Keep the private key in the machine's certificate store, with a short life and automatic renewal. That is still a secret, so list it on the register with an owner and an end date.

> 🔗 **Deep dive:** for identity endpoints, federated credentials and the "keep it secretless" policies, see [Managed identities and Key Vault](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else). The set of policies is in [Azure Policy: keep it secretless](#sec-managed-identity/h-8-azure-policy-keep-it-secretless).

---
## Part B · Events, media and money

Nothing is down in this part, and still something is wrong. For example, one message comes twice, one video takes hours, and one bill grows while nobody looks at it.

### Q43. Design Horizon Shop's order processing so that every order has exactly one effect: one charge, one stock reservation, one confirmation email, even when messages are delivered twice.

> **The idea:** You can't stop a message arriving twice. You can make sure the second copy changes nothing.

**Short answer:** No Azure message broker can promise that each message is delivered exactly once from start to end. So you build exactly-once **effects**: messages may arrive more than once, and the handlers are safe to repeat (idempotent).

1. The producer writes the order and an **outbox** row (a "to send" record) in one SQL transaction.
2. A relay (sender program) publishes to **Service Bus**, with `MessageId` set to a business key. Duplicate detection catches repeats from the relay.
3. Each consumer saves the IDs of processed messages in an **inbox** table, in the same transaction as its own change.
4. Calls to outside services (the payment provider) carry an **idempotency key** (a unique ID, so a repeat has no new effect).
5. Sessions keep the events of one order in order.

**Full answer:**

Say the hard fact first: in peek-lock mode, Service Bus delivers at least once. A consumer can finish its work and then crash before it completes the message. The lock ends and the message comes back.

Duplicate detection only helps when the same message is *sent* twice inside its time window. So the effect must be safe to repeat.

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

**Producer side.** The outbox removes the dual-write problem (writing to two systems, where one can fail). The order and the plan to publish are saved together, or not at all. The relay can be a background service that reads the table, or change data capture.

Build `MessageId` from the data (`order-{id}-placed`), never a random GUID. With a random ID, duplicate detection cannot match a resend.

**Broker settings** (shape only):

```bash
az servicebus queue create -g rg-horizon-shop-prod-uks \
  --namespace-name sb-horizon-shop-prod-uks -n orders \
  --enable-duplicate-detection true \
  --duplicate-detection-history-time-window PT1H \
  --enable-session true \
  --max-delivery-count 10 \
  --lock-duration PT1M
```

**Consumer side.** The inbox row and the business change are saved in one local transaction. So "processed" and "did the work" cannot disagree. The one call you cannot put in that transaction is the call to the payment provider.

So it gets the order ID as an idempotency key. If you call twice, the provider returns the first result.

**Order of messages.** Sessions, keyed on the order ID, give first in, first out for each order, with one active consumer per session. So `OrderCancelled` cannot pass `OrderPlaced`. Without sessions, make the handlers check the state ("only cancel a CONFIRMED or PENDING order").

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

**Failure paths.** After `max-delivery-count` attempts, the message goes to the dead-letter queue. Alert on the number of messages in it. Give the support team a replay tool that sends the message again with the *same* `MessageId`, so the inbox still protects it.

**What great candidates add:**
- They choose **Service Bus** over Event Hubs here, because they need to confirm each message, plus sessions and dead-lettering. Event Hubs is a log for streams, where consumers save their position (checkpoint).
- They set the **duplicate detection window** to cover the relay's longest retry delay, and they know that it reduces throughput.
- They add a **reconciliation job** (a check that records match): every payment has an order, and every confirmed order has one payment. Idempotency stops most errors. Reconciliation catches the rest.

**Red flags:**
- "Use receive-and-delete mode, so it is only processed once." That turns duplicates into lost messages.
- "Turn on duplicate detection and you have exactly-once." It covers repeat sends inside a time window, not consumer crashes.
- A check that reads the inbox, does the work, and then writes the inbox in a separate transaction.

**Interviewer follow-up:** *The payment provider does not support idempotency keys. What now?*

**Answer:** Record your plan before the call. Write a `payment_attempt` row with a unique reference and status `SENT`. Then call, then update the row.

If the message arrives again and there is a `SENT` row with no result, **ask** the provider about your reference before you try again. If you cannot ask the provider either, that is a supplier risk to tell Vikram about.

In rare cases, the system can then charge customers twice.

**Interviewer follow-up:** *Where would you use Event Grid in this flow?*

**Answer:** Use it to send facts to many systems at low cost, where each subscriber handles its own retries. For example, send `OrderConfirmed` to analytics, the loyalty system and the email service. Use Event Grid namespaces with pull delivery if subscribers want to control their own speed. The money path stays on Service Bus.

> 🔗 **Deep dive:** the outbox table, relay and inbox are built step by step in [The dual-write trap and the outbox](#messaging-outbox/h-the-inbox-the-outbox-s-twin). Idempotency keys are in [Delivery, ordering and idempotency](#messaging-delivery/h-the-rules-for-idempotency-keys).

---

### Q44. Horizon Learn is launching: instructors upload lecture videos, learners stream them on any device across the UK and EU. Design storage, transcoding and delivery.

> **The idea:** Video has separate jobs: take it in, convert it, store it and send it out. Choose a service for each stage.

**Short answer:** Split the work into four stages.

- **Take in (ingest):** browsers upload straight to Blob Storage with a short-lived user-delegation SAS (access link).
- **Process:** a `BlobCreated` event goes to a Service Bus queue. A **Container Apps job** runs FFmpeg (a video tool) or a paid encoder. It makes several quality levels (an adaptive bitrate ladder) in HLS and DASH (streaming formats).
- **Store:** the finished versions (renditions) stay in the Hot tier. High-quality master copies (mezzanine) move to Cool or Cold by lifecycle rules, and originals to Archive if the policy allows.
- **Deliver:** Azure Front Door keeps video pieces (segments) close to users, with a Private Link origin.

Azure Media Services was retired in 2024. So Azure has no service of its own for encoding and DRM (copy protection) that you can just add. Plan your own pipeline or a partner, and check the current docs.

**Full answer:**

Nisha estimates illustrative numbers: 400 hours of new video a month, 60,000 learners, and busy evenings in two time zones. Most of the cost is in **delivery**, not storage. So the number to protect is the cache hit rate (the share served from cache).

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

**Ingest.** The upload API checks that the teacher owns the course. Then it returns a user-delegation SAS (signed with a key that Entra issues, not the account key) for one blob path. It is valid for one hour and allows only writing.

Large files are uploaded in blocks, so a broken connection can continue. Turn on **Defender for Storage malware scanning** for the raw container, because you accept files from the internet.

**Transcode** (convert the video). A Container Apps **job** started by events scales with the queue length. Each run handles one video, and it scales to zero when there is no work.

The default is encoding on the CPU with FFmpeg. For heavy GPU work, Container Apps **serverless GPUs** (A100 and T4, scale to zero, billed per second) are GA on Consumption GPU profiles. Test whether GPU encoding is better than CPU for your quality levels.

Do not just assume it. **Azure Batch** is the second choice for very large sets of old videos.

HorizonCloud's own setup ended up as a **VM scale set** in UK South, mostly using Spot VMs (cheap spare capacity that Azure can take back) ([Chapter 1](#azs-compute)). Long encoding on cheap Spot VMs, saving progress after every segment, won on cost.

Both designs can be defended if you can say why. If Horizon Learn needs studio-level **DRM** (Widevine, PlayReady, FairPlay), a partner licence service provides it. Do not promise a specific product, and check the current Marketplace.

**Key settings** (shape only — check the current API version):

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

**Storage tiers.** Blob tiers have minimum keep times: Cool 30 days, Cold 90 days, Archive 180 days. Archive is offline until you rehydrate the file. Renditions stay Hot, because every cache miss reads them.

The high-quality mezzanine goes to Cool after 30 days and to Cold after 90. Delete raw uploads once a mezzanine exists, unless the teachers' contracts require the original.

**Delivery.** Front Door keeps segments in cache for days (they never change, and new versions get new paths). It keeps manifests (the list of segments) for seconds. Learners in London and Madrid use edges near them.

Use **Front Door Standard or Premium**. Front Door (classic) retires on 2027-03-31 and CDN Standard from Microsoft (classic) on 2027-09-30, and neither accepts new profiles. The Private Link origin needs Premium.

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

How you protect segment addresses at the edge depends on what Front Door supports today. Built-in token login was a feature of older CDN products, so check the current Front Door docs before you design around it.

A common pattern is this: the Playback API makes a personal manifest for each user with segment paths that cannot be guessed. Premium courses also use DRM.

**What great candidates add:**
- They treat **egress cost** (data sent out) as the main bill. They set a target cache hit ratio (above 95% for segments), with a dashboard that Ashok watches.
- They use **GZRS** for renditions only if the loss of a region would otherwise stop playback. ZRS plus converting again from the mezzanine is cheaper and often enough.
- They keep **metadata** (course, chapters, captions) in Learn's PostgreSQL database, and **media** in Blob. So search and progress tracking never touch the media store.

**Red flags:**
- "Use Azure Media Services." It is retired.
- Sending video to learners straight from the storage account with a SAS. There is no cache, the outgoing data cost is high, and the SAS link can be shared and leaks.
- Putting renditions in the Archive tier to save money, then finding that the first play needs hours of rehydration.

**Interviewer follow-up:** *A teacher uploads a 6-hour, 40 GB recording. What breaks?*

**Answer:** Probably the job timeout and the disk, not the upload. Raise `replicaTimeout` for long files. Or split the file into pieces, encode them at the same time and join the segments.

Give the job enough temporary (ephemeral) storage, or stream from Blob. Set a maximum file size in the upload API, so the limit is a product decision and not a surprise.

**Interviewer follow-up:** *Why put Service Bus between Event Grid and the job? Why not start the job from Event Grid directly?*

**Answer:** Converting video takes minutes to hours, and the work must not be lost or run twice. A queue gives retries with a lock, a dead-letter queue for videos that always fail, and a waiting list that the job scales on.

Event Grid is good at sending the event on. The queue is good at holding the work.

> 🔗 **Deep dive:** for blob tiers, lifecycle rules and redundancy choices, see [Storage accounts and managed disks](#azs-storage). For Container Apps jobs, see [Choosing and configuring Azure compute](#azs-compute).

---

### Q45. Ashok reports the Azure bill grew 70% in a year. Sunita asks you to cut it by 40% without breaking any SLA. How?

> **The idea:** Make costs visible before you cut them. Start with safe savings, and check that service targets still hold.

**Short answer:** Treat it as an engineering programme with a safety rule: no change goes live unless its service targets (SLOs) stay green. First, make costs **visible** (tags, cost for each product and environment). Then take actions in order of risk:

- **waste:** unused resources, idle development, SKUs that are too big;
- **rate:** reservations, then savings plans, and Azure Hybrid Benefit;
- **architecture:** caching, scale to zero, log table plans, storage tiers;
- **demand:** keep data for less time, sampling.

Each action has an owner, an estimate and a way back. A 40% cut is usually possible in two quarters if the bill grew with no control. If it is not, say so with numbers.

**Full answer:**

Start with where the money goes. This question plays some years later, when HorizonCloud is much bigger. This is Ashok's illustrative split of £1.2 million a year:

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

Then set the safety rule. Ritu's SLO dashboard (availability and delay for each user journey, with error budgets, the allowed failures) becomes the gate. If a saving uses up the error budget faster, you undo it. Sunita needs to hear this sentence, because it turns "cut costs" from a risk into a process.

**The actions, by risk and size** (all savings are illustrative):

| Action | Example at HorizonCloud | Est. saving of total | Risk |
|---|---|---|---|
| Delete orphans (resources nobody uses) | Disks not attached, old snapshots, idle public IPs, forgotten test databases | 3% | Very low |
| Development and test out of hours | Auto-shutdown, scale development Container Apps to zero, pause Fabric capacity | 5% | Low |
| Rightsize (choose the correct size) | Cut the Cosmos autoscale maximum using the measured peak, match SQL vCores to load, AKS node pools on v7 sizes | 8% | Low, needs monitoring |
| Commitments (promise to use, for a discount) | Reservations for the steady SQL and VM base, then a compute savings plan for the rest | 10% | Money is tied up, no risk to SLAs |
| Azure Hybrid Benefit | Existing SQL Server and Windows licences with Software Assurance | 3% | Check licence rules |
| Logs | Move very detailed tables to the Basic or Auxiliary plan, sample traces, remove duplicate diagnostics | 5% | Alerts on moved tables stop |
| Storage | Lifecycle tiers for Learn master files, delete raw uploads | 2% | Slow rehydration if the tier is wrong |
| Architecture | Redis in front of the busiest SQL reads, Front Door caching, fix many small calls across regions | 4% | Needs testing |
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

**Order matters.** Rightsize **before** you buy commitments. If not, you reserve waste for three years. Reservations are applied first. Then savings plans cover the rest of the eligible compute. Neither covers licence costs (Hybrid Benefit does that).

**Logs, carefully.** Log Analytics has three plans: Analytics, Basic and Auxiliary (shown as "Auxiliary / Lake" in the portal). Basic gives 30 days of interactive retention (data you can search at once), and you pay for each query.

Moving a table to Auxiliary **stops its alerts**, and you can change a table's plan only once a week. So check which alert rules read a table before you move it.

```kusto
// Which tables cost the most to ingest in the last 30 days
Usage
| where TimeGenerated > ago(30d) and IsBillable == true
| summarize GB = sum(Quantity) / 1024 by DataType
| top 15 by GB desc
```

**Make it stick.** Use these:

- budgets with alerts for unusual spending, for each subscription;
- required `costCentre` and `product` tags, forced by policy;
- a weekly report of orphans from Resource Graph;
- a cost line in every architecture decision record.

**What great candidates add:**
- They separate **unit cost** from total cost: "cost per order" and "cost per streamed hour". If the business grew 70%, a bill that stays the same may be a good result. The board should see both numbers.
- Every month, they check how much is covered by commitments and how much of each commitment is used. An unused reservation is pure waste.
- They name the savings they would refuse. Removing zone redundancy from the orders database, or removing the second region, saves money by giving up availability.

**Red flags:**
- Buying three-year reservations in week 1.
- "Turn off Application Insights in production." You lose the proof that the cuts did no harm.
- Cutting the tier of the production firewall or WAF without asking security.

**Interviewer follow-up:** *Engineering teams say cost is not their job. How do you change that?*

**Answer:** Show each team its own bill every week, in the tools they already use, with the cost per unit of their product. Give them a small target and freedom to choose how. Ashok runs a monthly review where each team presents one saving and one risk. Seeing the cost changes behaviour faster than orders do.

**Interviewer follow-up:** *Finance wants the 40% this quarter. You think 25% is safe this quarter and 40% by the next. What do you say?*

**Answer:** I would show the plan with dates, owners and the SLO safety rule. I would explain that the last 15% depends on rightsizing data that takes weeks to collect. If we rush, we either reserve the wrong sizes or cut capacity without data.

Both cost more later. I would offer to buy the commitments early (they are safe once sizes are known), to raise this quarter's number.

> 🔗 **Deep dive:** meters, orphans and commitments are in [Cost optimisation architecture](#az-cost/h-the-levers-commitments-licences-spot-and-scale-to-zero), and table plans in [Azure Monitor](#sre-azure-monitor).

---
## Part C · Migration, AI and data platforms

"120 machines in nine months," says the candidate. "How do we move them all?"

"Does somebody still use them all?" asks Ritu.

Nobody in the room knows. That's the first job.

### Q46. HorizonCloud bought a smaller retailer with 120 VMs in a colocation facility: web servers, SQL Server, a few batch servers and a file share. The contract ends in nine months. Plan the move to Azure PaaS in waves.

> **The idea:** A large move is many small moves. Check what you have, choose a path for each system, then move in waves.

**Short answer:** First check everything (assess). Then decide for each workload with the "R" options:

- **rehost:** move it as VMs;
- **replatform:** move to a managed service (App Service, Container Apps, Azure SQL Managed Instance, Azure Files);
- **refactor** (rewrite) later;
- **retire** what nobody uses.

Build the **landing zone** (the standard Azure setup) before wave 1. Move in waves (groups) of systems that depend on each other, low risk first. Start with simple web apps, then databases with online migration, then batch jobs, then the hard rest.

Each wave has a practice run, a switch time, a way back and a week of extra support (hypercare). Because of the deadline, be practical: use managed services where the change is small, move the rest as VMs, and improve them after leaving.

**Full answer:**

Nine months is not enough to rewrite 120 VMs. Pretending that it is enough is the well-known failure. For four weeks, Ritu runs discovery with **Azure Catalyst** (formerly Azure Migrate), which records what depends on what and how much is really used. The illustrative result:

| Group | VMs | Target | Why |
|---|---|---|---|
| IIS and .NET web apps | 34 | App Service Premium v4 or Container Apps | Small code changes, patching done for you |
| SQL Server instances | 12 | Azure SQL Managed Instance | Queries across databases and SQL Agent jobs need instance features |
| Batch and scheduled jobs | 18 | Container Apps jobs, Functions Flex Consumption | Run a few minutes a day, so they should scale to zero |
| File servers | 4 | Azure Files with private endpoints | Move the share as it is, keep SMB |
| Business app with a licence dongle (a USB key) | 6 | Rehost on v7 VMs | Cannot be changed in nine months |
| Unused or duplicate | 46 | Retire | No logins or traffic in 90 days |

Retiring 46 VMs is often the biggest single win, and it costs nothing.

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

**Wave 0, the foundation.** Set up:

- a landing zone subscription for each family of workloads (Q56);
- ExpressRoute or VPN to the rented data centre (colocation site);
- DNS forwarding in both directions through Azure DNS Private Resolver;
- Entra Connect for the directory of the bought company.

Remember that **new subnets have no default outbound access** since 2026-03-31. Some moved VMs may call the internet for licences or updates without anyone knowing. They will fail unless you give them outgoing access through NAT Gateway or a firewall.

**Wave 2, databases.** Online migration with the Azure Database Migration Service (or log replay into Managed Instance) means downtime only during the switch. The next-gen General Purpose tier of Managed Instance uses Elastic SAN storage.

Practise twice. On the night, stop writes and wait for the copy to catch up. Then change the connection strings. Keep the old database read-only for a week as the way back.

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

**Key settings** (shape only):

```bash
# Rehosted subnet needs explicit egress, since default outbound access is gone
# vnet-horizon-acq-prod-uks is 10.45.8.0/21 in the address plan (Chapter 2), re-addressed when the acquired VMs were rehosted
az network nat gateway create -g rg-horizon-acq-prod-uks -n ng-horizon-acq-prod-uks \
  --public-ip-addresses pip-horizon-acq-egress --sku StandardV2 --idle-timeout 10
az network vnet subnet update -g rg-horizon-acq-prod-uks \
  --vnet-name vnet-horizon-acq-prod-uks -n snet-rehost --nat-gateway ng-horizon-acq-prod-uks
```

**What great candidates add:**
- They choose **Functions Flex Consumption** for new Linux functions, because Linux Consumption gets no new features and retires after 2028-09-30.
- They move onto **current VM families** (v7 sizes where available). They note that capacity for older F-series is being limited, so they avoid moving a second time.
- They build **waves based on dependencies**. A web app and its database move in the same wave. If not, the app calls its database over the long network link (WAN) for weeks, and users notice the delay.

**Red flags:**
- "We will put everything in containers." Not in nine months, and not without the source code, which is missing for six of the apps.
- Moving SQL Server to Azure SQL Database without checking, when the apps use queries across databases and SQL Agent.
- No way back, because "the old site is closing anyway". The old site is there until month 9, so use it.

**Interviewer follow-up:** *Two months in, wave 2 is six weeks late. What do you cut?*

**Answer:** Not the quality of the database work. I would move more of wave 4 to rehost only. I would push any "nice to have" platform changes (for example, moving file shares to SharePoint) to after we leave.

If the deadline is still at risk, I would ask the business to agree a short contract extension now, while it is cheap, not in month 8.

**Interviewer follow-up:** *Why App Service for the web apps and not Container Apps?*

**Answer:** These .NET apps run on IIS and have no container build today. App Service takes their code with the fewest changes, and Premium v4 has local NVMe storage and many sizes. Container Apps is my default for new services and for teams that already build images.

The right answer here is the one that is finished by month 9.

> 🔗 **Deep dive:** the database migration in seven steps, with a way back, is in [Cross-engine and cloud migrations](#db-cloud-migrations/h-the-seven-steps-and-why-the-log-is-the-hero). Wave planning is in [Hub-and-spoke: the migration waves](#az-hub-spoke/h-how-aethercorp-got-there-the-migration-waves).

---

"We tell the assistant to keep it secret," says the candidate.

"So it has already read it," says Shweta.

### Q47. Nisha wants a Horizon Insights assistant that answers staff questions from contracts, HR policies and finance reports in SharePoint and ADLS. Each person must only see answers from documents they're allowed to open. Design it on Microsoft Foundry and Foundry IQ (Azure AI Search).

> **The idea:** An assistant must not read what the user can't open. So check permissions when it searches, not in the prompt.

**Short answer:** Make permissions part of the search step (retrieval), not part of the prompt. Index the sources into **Foundry IQ (Azure AI Search)** with **access control per document**. This is GA in REST API `2026-10-01` for ADLS Gen2 ACLs (access lists), Blob RBAC, SharePoint ACLs and pushed ACLs.

At search time, send the user's own Entra token (delegated) in `x-ms-query-source-authorization`, so Search returns only what that user can read. Then write the answer with a current model (GPT-6.x or GPT-5.6) using the **Responses API** through an **API Management AI gateway**.

Add Prompt Shields (protection from tricky instructions), private endpoints and managed identities. Then say clearly what is missing: the ACLs are copies taken at index time, not live checks.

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

**Indexing.** Use indexers (loading jobs) for ADLS Gen2, which carry Linux-style (POSIX) ACLs and container RBAC. Use indexers for SharePoint, which carry the indexed part of each item's permissions. Index fields carry `userIds`, `groupIds` or `rbacScope` permission filter labels. Two details often catch teams:

- Documents are split into chunks (small pieces), so the ACL fields must be **copied onto every chunk** through index projections. A chunk without ACL fields is visible to everyone or to nobody, depending on your settings.
- Only the `default` parsing mode works with built-in permissions. So a JSON-lines source needs another way (send the ACLs yourself).

**Search time.** The app logs in to Search with its own managed identity (`Authorization` header). It sends the **user's** delegated token in `x-ms-query-source-authorization`. Search works out the user's groups and filters before it ranks the results.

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

**Freshness, said clearly.** ACLs are copies taken at index time. ADLS ACLs are updated about once a day or when you start a resync. Removing access does not work at once.

For HR and finance, this gap matters, so add two controls. Index permissions again often for sensitive libraries. And **post-filter** the citations: before you show them, check the user's live access to the top documents.

Enforcing Microsoft Purview sensitivity labels in Search is still in **preview** (`2026-11-01-preview`). So do not promise it to Shweta as a production control.

**Model and API.** Use the v1 API path (`/openai/v1/`) and the **Responses API**. The Assistants API and "On Your Data" are retired. Current model families are GPT-6.x and GPT-5.6.

The o-series retired on 2026-11-19. Groundedness detection (checking that an answer comes from the sources) in Content Safety is a preview feature that retires on 2027-04-30. So measure groundedness with evaluations (tests) in Foundry, and do not build on that API.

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
- They **fail closed** (refuse if unsure): if the user token is missing or has expired, the app answers "I can't search right now". It never sends a search without the permission filter.
- They treat found documents as **untrusted input** (instructions can hide inside them: indirect prompt injection). In Foundry guardrails, Prompt Shields detection of attacks in documents is off by default. Turn it on for this assistant.
- They log **which document IDs** were shown to which user. HR and legal will ask for this audit record.

**Red flags:**
- "Tell the model in the system prompt not to reveal documents the user cannot see." The model has already seen them.
- One index per department as the only control, with group checks in the app. It works until someone is in two departments or changes role.
- Building on Azure OpenAI On Your Data. It retired on 2026-10-14.

**Interviewer follow-up:** *A manager leaves the finance group at 10:00. At 10:30 they ask the assistant about the board pack (documents for the company board). What happens?*

**Answer:** With indexed ACLs only, they might still get results until permissions are next updated. That is why the design adds a live access check on the top documents before answering, and a short ACL update schedule for finance libraries.

Their Entra token also changes. Group membership is checked when tokens are created, so we keep user tokens short-lived for this app.

**Interviewer follow-up:** *Why not agentic retrieval (search planned by a model)?*

**Answer:** I would use it for questions with several parts. Foundry IQ knowledge bases with agentic retrieval plan smaller queries and join the results. The GA version (`2026-10-01`) covers minimal, low and medium effort.

The permission filter still applies to each query. I would start with plain hybrid search (keywords plus vectors) to get the ACL design right. Then I would turn agentic retrieval on where tests show it helps.

> 🔗 **Deep dive:** ways to filter search by permission are in [Memory and security-trimmed RAG](#rag-memory-security/h-security-trimming-filter-in-the-query). The gateway is in [API Management as your AI gateway](#azure-production/h-api-management-as-your-ai-gateway). The settings of each service are in [AI services](#azs-ai).

---

### Q48. Nisha must choose a data platform for Horizon Insights: Microsoft Fabric or Azure Databricks. The sources are Azure SQL, Cosmos DB and clickstream events. Users are analysts in Power BI and three data scientists. Recommend one, or both.

> **The idea:** Choose by who uses the platform and what work they do. If you use both, keep one copy of the data.

**Short answer:** For HorizonCloud today, **Fabric** is the better main platform. The reasons:

- the users are Power BI analysts;
- the sources are Azure SQL and Cosmos DB, and Fabric can mirror both (make live copies). Mirroring is GA for Azure SQL Database and still preview for Cosmos DB, so check this before production;
- clickstream fits Real-Time Intelligence;
- governance is moving to the **OneLake catalog** anyway, because Purview data governance is retiring.

Choose **Azure Databricks** if the centre of the work is heavy Spark engineering (large data processing), ML at large scale or data across several clouds. Using "both" is valid only with **one copy of the data** and one owner of the catalog, not two platforms side by side.

That is HorizonCloud's real answer ([Chapter 8](#azs-data)). Use **Fabric for the BI (reports) of Horizon Insights** and **Databricks for the recommendations team of Horizon Learn**. They are joined by **metadata mirroring** (sharing table descriptions, not copying data).

**Full answer:**

Base the decision on five factors, not on lists of features:

| Factor | Microsoft Fabric | Azure Databricks |
|---|---|---|
| Main users | Analysts, Power BI, T-SQL | Data engineers, Spark, Python, ML |
| Getting data from live systems in | Mirroring into Delta (a table format): Azure SQL Database, PostgreSQL and others are GA; Cosmos DB and SQL MI are preview | Lakeflow Connect, CDC pipelines, or reading mirrored data |
| Pricing model | Capacity (F SKUs) with bursting (short extra use), smoothing (spreading use over time) and throttling (slowing) | DBUs (Databricks units) per compute type, serverless or classic |
| Governance | OneLake catalog, OneLake security roles, Purview for labels and DLP | Unity Catalog with ABAC, access by tags (GA April 2026), lineage down to columns |
| Working with other tools | Shortcuts, Direct Lake, metadata mirroring of Databricks catalogs | Unity Catalog, Iceberg REST, OpenSharing (formerly Delta Sharing) |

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

**Why Fabric here.** Mirroring Azure SQL and Cosmos DB into OneLake removes most of the pipelines that Amit would otherwise write. The source publishes changes as often as every 15 seconds. Clickstream goes through an **Eventstream** into an Eventhouse (a store for event data).

Note: Eventstreams deliver at least once, so remove duplicates by event ID. Analysts query through the SQL analytics endpoint and Power BI's Direct Lake. The three data scientists can use Fabric notebooks on the same Delta tables.

**The capacity trap.** Fabric is one shared capacity. The use by background jobs is spread over 24 hours. But if the capacity borrows too far from future capacity, interactive work is first delayed and then refused. Stop a nightly job from slowing the CEO's dashboard like this:

- separate capacities for engineering and reports;
- alerts in the Capacity Metrics app;
- the new on-demand billing options (preview).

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

**When the answer becomes "both".** At HorizonCloud it already did. Horizon Learn's recommendations team writes Spark and trains models, and had started in Databricks. This is where Databricks is worth it, so it stays, with one rule: keep one copy.

Databricks writes Unity Catalog managed tables, and Fabric reads them through metadata mirroring of the Databricks catalog. Another way is for Unity Catalog to use OneLake as an external location (in preview when this was written).

One team owns the catalog plan. The failure is two catalogs that both claim to be the truth.

**What great candidates add:**
- They include **ADF** in the answer: it is still supported, but Microsoft recommends Fabric Data Factory for new work, so build no new ADF pipelines.
- They check the **Purview governance retirement** (Q50). A design for 2027 should not build new catalog processes on Unified Catalog.
- Before committing, they run a **two-week contest** (bake-off) with HorizonCloud's own top 10 queries and nightly jobs. They measure cost per run and analyst time.

**Red flags:**
- Choosing from a feature list without saying who the users are.
- "Fabric is only Power BI." It is a SaaS platform (ready-made online service) with Spark, warehouse, real-time and databases on OneLake.
- Running both platforms with full copies of the data and separate governance, "to keep options open".

**Interviewer follow-up:** *The CFO (finance chief) asks why the Fabric bill jumped last Tuesday. How do you answer?*

**Answer:** Use the Capacity Metrics app. It shows which items and actions used CUs (capacity units), interactive or background, and whether we went over the limit or were throttled. Usually it is one job, such as a full refresh instead of an incremental one (only changes), or a notebook left running.

I would show the item, the owner and the fix. If it keeps happening, I would move that workload to its own capacity.

**Interviewer follow-up:** *Can the data scientists' models read sensitive columns?*

**Answer:** Only if their OneLake security role allows it. OneLake security supports row-level and column-level security on tables, enforced by the Fabric engines. In Databricks, Unity Catalog ABAC uses controlled tags with row filters and column masks (hiding values). In both cases, the rule lives in the catalog, not in each notebook.

> 🔗 **Deep dive:** the platform contest and how capacity works are in [Snowflake, Databricks SQL and Fabric](#de-warehouse-showdown/h-fabric-capacity-f-skus-bursting-smoothing-and-throttling). The service summary is in [Data platforms and analytics](#azs-data).

---
## Part D · Retirements and shared platforms

"The old cache works until 2028," says the candidate. "So we have time."

"And the new thing that I need this year?" asks Nisha. "Where do we build that?"

### Q49. HorizonCloud has five Azure Cache for Redis instances: three Premium, one per product, and two Standard dev caches. Microsoft is retiring the service, and Nisha needs a semantic cache. Write the plan.

> **The idea:** A retirement is a move with a deadline. List what you have, build the new one beside it, then switch.

**Short answer:** Know the dates and start with the first one. **Enterprise and Enterprise Flash** retire on **2027-03-31** (turned off from 2027-04-01). **Basic, Standard and Premium** retire on **2028-09-30** (turned off from 2028-10-01). The replacement is **Azure Managed Redis**. It has Memory Optimized, Balanced and Compute Optimized tiers, plus Flash Optimized (GA for A250 to A1500). The plan:

1. List every cache and what it holds.
2. Match each one to an Azure Managed Redis tier.
3. Deploy the new one next to the old one, with private endpoints and Entra login.
4. Switch each app with a setting (flag).
5. Remove the old cache.

HorizonCloud has no Enterprise cache, so nothing has to move before 2028. But do not wait. The new semantic cache needs vector search, so it must be built on Azure Managed Redis anyway.

And every month on the old service is a month of running two of everything. [Chapter 4](#azs-databases) ran this plan from month 5.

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

**Step 1, make a list with a purpose.** For each cache, Ritu's team records the tier, size, clustering and persistence (saving to disk). They also record geo-replication, modules used (RediSearch, RedisJSON) and client libraries. The most important question is: **can the data be built again?**

| Cache | Holds | Rebuildable? | Migration approach |
|---|---|---|---|
| Shop (Premium, clustered) | Shopper sessions, cache of products and prices | Catalogue yes. Sessions partly | Into the shared cache. Fill the catalogue first and then switch. Move sessions by export and import, and accept that users log in once more (the problem story in Chapter 4) |
| Learn (Premium) | Learner sessions and course catalogue | Partly | Into the shared cache. The team accepted that users log in once more |
| Insights (Premium) | Dashboard query results | Yes | Into the shared cache, start empty |
| Two dev caches (Standard) | Development and test | Yes | Create again at the smallest tier, HA off |
| None: new semantic cache | Embeddings and answers for the APIM AI gateway | Yes | New in-memory cache with the search module, start empty |

**Step 2, match tiers.** Azure Managed Redis tiers are named by the ratio of memory to vCPU: Memory Optimized (8:1), Balanced (4:1) and Compute Optimized (2:1). Choose the size from measured memory and server load, not from the old SKU name. There are two traps:

- **Flash Optimized has no search module.** So it cannot hold vector or RediSearch indexes. The APIM semantic cache needs an in-memory tier. Flash Optimized is GA for A250 to A1500 only, so check the sizes before you plan around it.
- Azure Managed Redis has **different connection details** from Azure Cache for Redis (host name pattern, port and clustering policy). Check the current docs. Test every client library, mostly the older ones that do not handle cluster redirects.

**Step 3, move with a switch (flag).**

```mermaid
flowchart LR
  APP["Azure Container Apps"] --> CFG["App Configuration<br/>flag cache.target"]
  CFG -->|"old"| OLD["Azure Cache for Redis"]
  CFG -->|"new"| NEW["Azure Managed Redis"]
  NEW --> PE["Private Endpoint"]
  ID["Managed identity"] -.->|"Entra auth"| NEW
  MON["Azure Monitor"] -.-> NEW
```

Key settings (shape only — check the current API version and SKU names):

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

The second line of the filter matters. Azure Managed Redis uses the same `redisEnterprise` resource type. So filter on the SKU name to find what is really retiring.

**What great candidates add:**
- They check whether Microsoft has **stopped new cache creation** for existing customers. A second-hand source says from 2026-10-01, and no official page confirmed it. If it is true, you can no longer grow an old cache by creating it again, so the move becomes more urgent.
- They use the move to fix old mistakes: Entra login and not access keys, private endpoints, zone redundancy, and TTLs with jitter.
- They load test each new cache with traffic like production, because the tier ratio changes how much spare CPU there is.

**Red flags:**
- "We will do it in 2028." That date is only the last deadline. New work such as the semantic cache cannot wait, and any Enterprise cache stops in March 2027.
- Moving the semantic cache to Flash Optimized to save money.
- Treating every cache as safe to throw away. Some session stores, and anything a team has started to use as a database without saying so, hold the only copy of the data.

**Interviewer follow-up:** *Why not replace Redis with something completely different?*

**Answer:** Sometimes you should. Rate limit counters can move into API Management's own policies. Some small caches can become caches in the app's memory.

But for shared, fast state used by many replicas, Azure Managed Redis is the direct replacement with the same protocol. So it is the path with the lowest risk. I would decide for each cache, not for all at once.

**Interviewer follow-up:** *How do you prove that the move did no harm?*

**Answer:** Compare before and after for each app: cache hit ratio, p95 delay of cached calls, server load and connection errors, all in one workbook. Switch one app at a time during normal traffic. Keep the old cache for a week as the way back, and only then delete it.

> 🔗 **Deep dive:** tiers and settings are in [Relational, NoSQL and caching databases](#azs-databases). The semantic cache is in [AI FinOps and semantic caching](#llmops-finops/h-semantic-caching-answering-the-same-question-once).

---

### Q50. HorizonCloud adopted Microsoft Purview for data governance in month 4: scanning, a glossary, lineage and data quality. Microsoft has now announced that Purview data governance is retiring. What do you do?

> **The idea:** Only one part of Purview is retiring. Keep what stays, and move governance to where the data lives.

**Short answer:** First separate what is retiring from what is not. On 2026-11-12, Microsoft announced the retirement of Purview **data governance**: Unified Catalog, Data Map, Workflows and classic governance. **End of support is 2027-11-12**, and no new governance accounts are allowed.

Purview **data security and compliance** (sensitivity labels, DLP, audit, DSPM for AI) is not affected. So:

- stop new investment in governance;
- export what you have built (glossary, custom lineage, data quality rules);
- move governance to where the data lives: the **Fabric OneLake catalog** for Fabric, and **Unity Catalog** for any Databricks data;
- keep labels and DLP in Purview.

**Full answer:**

Shweta and Nisha need different answers. So start with a map of what HorizonCloud really uses:

| Capability in use | Purview component | Status | Target |
|---|---|---|---|
| Scans of Azure SQL, ADLS, Databricks | Data Map | Retiring | OneLake catalog for mirrored and Fabric data. Unity Catalog for Databricks |
| Business glossary (word list), data products, domains | Unified Catalog | Retiring | OneLake catalog (check if it has the same features), or export to a wiki the terms it does not support yet |
| Lineage from ADF pipelines | Data Map lineage | Retiring | Fabric item lineage. Unity Catalog column lineage |
| Data quality rules and scores | Unified Catalog data quality | Retiring | Constraints (rules) on materialized lake views (saved query results), pipeline tests, Unity Catalog quality tools |
| Sensitivity labels and DLP | Information Protection, DLP | **Not affected** | Stay in Purview |
| Oversight of AI apps | DSPM for AI | **Not affected** | Stay in Purview |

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

**The plan, in four steps.**

1. **Freeze.** From today, no new scans, glossary domains or quality rules in Purview governance. Every hour spent there now becomes migration work later.
2. **Export.** Use the Atlas-compatible APIs to export glossary terms, classifications, custom lineage and data quality rules to Git. No tool may import them cleanly. They are still the written description of what to build again.
3. **Build again where the data lives.** Fabric's OneLake catalog becomes the place to find and govern Insights data (Q48), with OneLake security roles for row and column access. Quality checks move into the pipelines. Materialized lake views support `CONSTRAINT ... CHECK ... ON MISMATCH DROP | FAIL`, and failures appear in the run metrics.
4. **Name the gaps.** Some things may have no direct home yet. Examples are lineage across platforms from on-premises sources, or a glossary feature you used. Write each gap down with an owner. By mid-2027, decide to accept it, build it, or buy a catalog from another company.

```bash
# Export the business glossary before end of support (shape only; check the current Atlas API path)
TOKEN=$(az account get-access-token --resource https://purview.azure.net --query accessToken -o tsv)
curl -s -H "Authorization: Bearer $TOKEN" \
  "https://pv-horizon-gov.purview.azure.com/catalog/api/atlas/v2/glossary" \
  > exports/glossary-$(date +%F).json
git add exports && git commit -m "Purview glossary export"
```

**What great candidates add:**
- They read the retirement notice and Microsoft Learn banners themselves and quote the date. Plans to retire things based on rumours fail audits.
- They keep **compliance** the same. Labels on data in Fabric and Microsoft 365 still come from Purview Information Protection. So the DLP controls that the auditor relies on do not change.
- They tell the business what users will notice (a new catalog screen, data products registered again) and when. They do not only say what the platform team will do.

**Red flags:**
- "Purview is retiring," and nothing more. Only data governance is retiring. Security and compliance stay.
- Waiting until late 2027 because "it still works". Maintenance mode means no fixes for anything new.
- Building the same catalog for the same data twice (OneLake catalog and Unity Catalog).

**Interviewer follow-up:** *The legal team uses Purview lineage to answer "where does customer email go?" for GDPR (EU privacy law) requests. What replaces it?*

**Answer:** Inside Fabric, lineage for each item in the OneLake catalog shows which pipelines, lakehouses and reports use a table. For answers down to columns in Databricks data, Unity Catalog lineage records columns automatically. Some data flows are outside both, for example an on-premises CRM (customer system).

For those, I would keep a data flow register, owned by the data protection officer, until a tool covers them. I would test the new answer with legal before turning off the old one.

**Interviewer follow-up:** *We signed a three-year deal last year. Is that money wasted?*

**Answer:** Some of the governance work is wasted, but not the thinking. The glossary, domains, owners and quality rules are the hard part, and they move across as written definitions. I would also ask the Microsoft account team what help to migrate and what business options exist.

That is a talk for Vikram and the buying team, not a technical one.

> 🔗 **Deep dive:** what the retirement means and where to move is covered in [Data contracts, quality, governance and FinOps](#de-quality-governance/h-purview-data-governance-is-retiring-what-it-means-and-where-to-move). The governance service summary is in [Identity, secrets, security posture and governance](#azs-security).

---

### Q51. Five HorizonCloud teams now call Foundry models directly, each with its own deployment and key. Design an API Management AI gateway they all share.

> **The idea:** A gateway gives many teams one front door to the models. Limits, keys and cost tracking then live in one place.

**Short answer:** Put **API Management** (Standard v2 or Premium v2) between every app and every model. Each team calls the gateway with its own **Entra identity**. The gateway calls Foundry with its **managed identity**, so no team has a model key. Policies (rules in the gateway) do the shared work:

- `llm-token-limit`: tokens per minute and monthly quotas for each team;
- `llm-emit-token-metric`: numbers for charging each team (chargeback);
- a **backend pool**: a PTU (reserved capacity) first by priority, then pay-as-you-go overflow across regions;
- circuit breakers (stop calling a failing backend) that respect `Retry-After`;
- `llm-semantic-cache-lookup`/`-store` on Azure Managed Redis (reuse answers to similar questions);
- `llm-content-safety` for Prompt Shields.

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

**Tier.** Use Standard v2 or Premium v2. Premium v2 became GA in November 2025 and scales to 30 units. Basic v2 and Standard v2 scale to 10.

HorizonCloud already runs `apim-horizon-prod-uks` on **Premium v2** with VNet injection ([Chapter 5](#azs-integration)). So the AI gateway is a set of APIs on that instance, not a new one. The token limit policy is not available on Consumption, and support for Anthropic Messages is on v2 tiers only.

**Identity.** Each team's app gets an Entra app role on the gateway's API (`AI.Invoke`), checked with `validate-azure-ad-token`. The gateway's managed identity has the Cognitive Services OpenAI User role on the Foundry resources. To cut off a team, you remove a role. You do not change keys.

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

In production, take the team name from the `azp` claim (app ID) in the checked token, not from a header that the caller controls. The header only keeps this example short.

**Backend pool and failure.** A pool can hold up to 30 backends, in priority groups. Lower-priority backends get traffic only when the circuit breaker of every higher-priority backend has tripped (opened). Set the breaker on 429 with `acceptRetryAfter: true`, because Azure OpenAI 429s can have very long `Retry-After` values.

Another option is Foundry's own **spillover** from a provisioned deployment to a standard deployment of the same model. It handles the PTU overflow without the gateway. The gateway pool still handles a region failure.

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

**Limits to know.** Going over `tokens-per-minute` returns 429. Going over `token-quota` returns 403. Each gateway counts on its own, and the count is not shared between gateway deployments in other regions. v2 tiers use a token bucket (a refilling allowance). Streaming responses always use estimated tokens.

**What great candidates add:**
- They run the gateway as a **product**. A platform team owns it. A team joins through a pull request (code change request) that adds its app ID, quota and cost centre.
- They decide carefully who shares the **semantic cache**: use `vary-by` for each team at least. Never cache answers built from data that only one user is allowed to see (Q47).
- They offer **MCP servers** (a standard way for models to use tools) through the same gateway. Note that APIM supports MCP tools, but not MCP resources or prompts.

**Red flags:**
- All teams sharing one model key "behind" the gateway, with no identity for each team.
- A semantic cache threshold of 0.3 "for more hits". Above about 0.2, you give wrong answers.
- No plan for 429s, so one team's batch job slows down everyone's chat.

**Interviewer follow-up:** *Finance wants a monthly AI bill for each team. Where does it come from?*

**Answer:** From the token metrics that the gateway sends, with team and model labels. They are added up in Application Insights, and Ashok's report joins them to the price list. Provisioned capacity is shared. So I would split its fixed cost by each team's share of the tokens served by the PTU.

**Interviewer follow-up:** *A team wants to call Claude models through the same gateway. Can it?*

**Answer:** Yes, on the v2 tiers. The AI gateway supports Anthropic Messages as well as OpenAI Chat Completions and Responses. The same identity, token limit and metric policies apply. First, I would check that the model is available in our regions and data zone (Q55).

> 🔗 **Deep dive:** circuit breakers, Retry-After and cache maths are in [AI FinOps and semantic caching](#llmops-finops/h-2-bicep-circuit-breaker-that-honours-retry-after-and-the-redis-cache). Gateway patterns are in [API gateway, BFF and offloading](#dp-gateway-bff/h-pattern-gateway-offloading).

---

One order goes through many services, and each team sees only its own part. For example, a customer waits for an answer. Three teams open three dashboards, and all three are green.

### Q52. HorizonCloud has 30 services across Container Apps, AKS and Functions, each instrumented differently. Define an observability baseline every service must meet.

> **The idea:** If every service reports data differently, you can't follow a problem across them. Agree one standard and enforce it.

**Short answer:** Use one standard, forced by templates and policy.

- **Traces, metrics and logs** through OpenTelemetry (an open monitoring standard): the **Microsoft OpenTelemetry Distro** for .NET, Node.js and Python, and the Azure Monitor OpenTelemetry Distro for Java. All send to workspace-based **Application Insights**.
- **Platform logs** through diagnostic settings, turned on by policy.
- **Kubernetes metrics** in Azure Monitor managed Prometheus, with **Managed Grafana** (Standard tier).
- Every service has three SLOs (quality targets), burn-rate alerts (how fast the allowed failures are used up) and a link to a runbook.

Table plans and transformations (changes to data before it is stored) keep the cost under control.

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

**Instrumentation** (adding monitoring to code). Each service sets `service.name` (which becomes the cloud role name) and `service.version`. Trace context (a shared request ID) travels through HTTP and through Service Bus application properties.

So you can follow one order from Front Door to the payment worker. The classic Application Insights SDKs are being removed step by step. Python's OpenCensus is retired, and Java 2.x retired in 2025.

So move away from them as part of this baseline.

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

**Workspace design.** Use one Log Analytics workspace for each environment and region (UK South and West Europe), so data stays where Q55 needs it. Application Insights resources for each product point to them. Grafana uses the **Standard** tier. Essential is deprecated: no new workspaces, and it ends fully by 2027-03-31.

**Policy, not goodwill.** Built-in `DeployIfNotExists` initiatives create diagnostic settings for every new resource. A pipeline check blocks a service's first production deployment if it has no Application Insights connection, no SLO definition and no alert rules.

**The SLO alerts.** Burn-rate alerts that look at two time windows catch fast and slow failures, without waking people for small noise:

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

**Cost control.** Container console output (stdout) logs go to the **Basic** plan (30 days interactive, billed per query). Long-term audit copies go to **Auxiliary**. Remember that alerts do not run on Auxiliary tables.

Data collection rule transformations remove health check noise before the data is stored. Adaptive sampling (keeping only a share) stays on for high-volume traces, but errors are always kept.

**What great candidates add:**
- They define **"done" for a new service** as a checklist in the platform template. So the baseline is there by default, and is not something found later in a review.
- They mention **Azure SRE Agent** (GA since March 2026) to help sort problems using these signals. They add that it only helps if the telemetry is good first.
- They also check the health of the baseline. This means the percentage of services with SLOs and false alerts per team per week. It also means the time from an alert until someone accepts it.

**Red flags:**
- "Every team picks its own tools." You get thirty services, thirty dashboards and no trace from start to end.
- Alerting on CPU above 80% for every service. Alert on problems users feel, and use resource metrics to find the cause.
- One workspace for every environment and region, which mixes EU and UK data, and test noise with production.

**Interviewer follow-up:** *Teams complain that the new alerts wake them at night for nothing. What do you change?*

**Answer:** Check each noisy alert with the question "would a user notice?". Turn resource alerts into tickets. Keep burn-rate alerts as calls (pages) to on-call staff. Require a runbook for every alert that pages. Review the noise every week with Ritu until each team gets only a few pages a week.

**Interviewer follow-up:** *How does this help the cost programme in Q45?*

**Answer:** It is the safety rule. SLO dashboards show whether a rightsizing change made things slower or used up error budget. Without them, cost cuts are guesses.

> 🔗 **Deep dive:** the platform services are summarised in [Observability, DevOps and developer platform services](#azs-observability-devops). Burn-rate maths is in [Burn-rate alerting](#sre-burn-rate), and Azure Monitor design is in [Azure Monitor](#sre-azure-monitor).

---
## Part E · Regulated and high-stakes designs

"We must never lose a payment," says Sunita.

"When one building fails, or when the whole region fails?" asks the candidate.

"Is there a difference?"

"Yes. The second one makes every payment a little slower."

### Q53. The Horizon Shop payments API records payment intents and their outcomes. The risk committee says "RPO zero". Design disaster recovery for it.

> **The idea:** "No data loss" is a strong promise with a cost. Say what it covers for each kind of failure, and prove it.

**Short answer:** First ask: **RPO zero for which failure?** (RPO is how much data you can lose.) For a zone failure, this is standard. Zone-redundant Azure SQL (Business Critical or Hyperscale with zone-redundant HA) saves across zones at the same time (synchronously).

For a **region** failure, copying to another region later (asynchronous) cannot give zero. You need a save that waits for both regions. Use **Cosmos DB for NoSQL with Strong consistency** across HorizonCloud's two regions, UK South and West Europe, for the payment intent record (the plan to take a payment).

The price is slower writes. Then add the safety net that real payment systems use. The payment provider is a second record, and a **reconciliation** (matching) job rebuilds anything lost.

Write down the RPO and RTO (time to recover) for each type of failure, and practise both.

**Full answer:**

"RPO zero" in a risk document usually means "we never lose a payment that a customer was told had worked". This is narrower, and easier to reach, than "no byte is ever lost". Make it clear first. Then design for each kind of failure:

| Failure | Mechanism | RPO | Cost of it |
|---|---|---|---|
| Node or rack | Database HA replicas | Zero | Included |
| Zone | Zone-redundant SQL, ZRS storage, zone-redundant Service Bus Premium | Zero, synchronous | A little delay, a more expensive SKU |
| Region | SQL failover group (asynchronous) | Seconds, not zero | Low |
| Region, payment intents | Cosmos DB Strong consistency, several regions, one write region | Zero for saved writes. Check the current docs | Delay across regions on every write |
| Damaged data or a bad deployment | Point-in-time restore, immutable backups | Minutes | Time to restore |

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

**The write path.** The API saves the payment intent to Cosmos DB **before** it calls the provider, and saves the result after. With Strong consistency, a write is confirmed only when it is also safely stored in the other region.

So losing a region does not lose a confirmed intent. Strong consistency does not work with writes in several regions. Microsoft also limits how far apart Strong regions can be, so check the current docs.

UK South and West Europe are a few hundred kilometres apart, which keeps the extra write delay small. Measure it.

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

If the region fails between steps 4 and 6, the intent is saved but the result is not. The reconciliation job finds `AUTH_PENDING` intents older than a few minutes, asks the provider using the idempotency key, and completes them. So "RPO zero" here comes from **two records plus reconciliation**, not from one database.

**RTO.** Front Door already health checks West Europe. A runbook makes the standby stamp active. The report store (SQL) fails over through `fog-horizon-shop` to `sql-horizon-shop-prod-weu`. Aim for an RTO of minutes for taking payments, and accept a longer RTO for reports.

**Key settings** (shape only):

```bash
az cosmosdb create -g rg-horizon-shop-prod-uks -n cosmos-horizon-payments-prod-uks \
  --default-consistency-level Strong \
  --locations regionName=uksouth failoverPriority=0 isZoneRedundant=true \
  --locations regionName=westeurope failoverPriority=1 isZoneRedundant=true \
  --enable-automatic-failover true \
  --backup-policy-type Continuous
```

**What great candidates add:**
- They check **zone support** in the second region before they promise zone redundancy there. Not every region has availability zones. So check the second region's current status before you set `isZoneRedundant` there.
- They turn on **continuous backup** for point-in-time restore. Replication copies damage from a bad deployment to every region, exactly as it is.
- They state the risk in words the committee understands: "We can lose no confirmed payment. A payment that is in progress when a region fails is completed by reconciliation within 15 minutes."

**Red flags:**
- "Failover groups give RPO zero." Geo-replication is asynchronous.
- "Active-active with writes in several regions" for money. Clashes in a payments account book cannot be settled afterwards.
- No reconciliation, so being correct depends completely on the database never losing a write.

**Interviewer follow-up:** *Strong consistency adds delay to every write. The product team objects. What do you answer?*

**Answer:** Only two writes per payment pay this cost, and they are small. I would measure it in a load test and compare the p95 with the time limit for checkout. If it does not fit, the backup plan is Session consistency with a durable queue (like an outbox) in the second region.

This brings RPO close to zero but not to zero. The committee must accept that in writing.

**Interviewer follow-up:** *How often do you test this?*

**Answer:** A zone failure with Chaos Studio every month in pre-production. A regional failover of the payments stamp every quarter, during working hours. And the reconciliation job every day, because it runs in production anyway.

> 🔗 **Deep dive:** the steps of disaster recovery (DR) and the RPO maths are in [Zones, BCDR and composite SLAs](#az-bcdr/h-rpo-and-rto-two-numbers-that-design-everything). Ledger (account book) reconciliation is in [Risk, fraud, KYC and AML](#fin-compliance).

---

### Q54. A logistics partner will push delivery updates into Horizon Shop and requires mutual TLS. HorizonCloud must also call the partner's API with a client certificate. Design both directions.

> **The idea:** With mutual TLS, both sides prove who they are with a certificate. Design the incoming and outgoing calls separately.

**Short answer:**

- **Inbound (partner calls us):** give the partner its own host name on **Application Gateway v2** with **mutual authentication** (both sides show a certificate). Upload the partner's CA (certificate issuer) as trusted and require a client certificate. Turn WAF on. Send the checked certificate details to an internal **API Management**. It compares the thumbprint (certificate fingerprint) with the partner's record, and checks an OAuth token from the partner's app registration.
- **Outbound (we call the partner):** the client certificate is kept in **Key Vault**. API Management (or the calling app) shows it, and reads it using managed identity.

Renew automatically, keep two certificates valid while changing them, and alert 30 days before expiry.

**Full answer:**

Why not Front Door for incoming calls? Front Door ends the TLS connection at the edge. It has not usually offered mTLS (two-way certificate checks). Check the current docs before you choose it or reject it. A separate Application Gateway listener keeps the design clear: partner traffic arrives on `partners.horizon-shop.example`, apart from shopper traffic.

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

**Inbound settings.** On Application Gateway, create an SSL profile with client authentication on, and upload the partner's root and intermediate CAs. Use a rewrite rule to pass the fingerprint of the checked certificate in a header (server variables such as `client_certificate_fingerprint`; shape only — check the current variable names).

Remove any header with that name that the client sent. API Management sits behind it in internal mode and only accepts traffic from the gateway's subnet. The certificate proves that the **connection** came from the partner.

The OAuth token proves the **caller's role**. It uses client credentials, with a certificate on the partner's app registration.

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

**Outbound.** The partner creates or signs HorizonCloud's client certificate. Store it in Key Vault as a certificate object, with a private key that cannot be exported where the platform allows. Point to it from API Management, and attach it with the `authentication-certificate` policy. Apps never hold the private key.

```xml
<!-- Outbound call to the partner: shape only, check the current policy reference -->
<inbound>
  <base />
  <authentication-certificate certificate-id="partner-client-cert-2027" />
  <set-backend-service base-url="https://api.partner.example/v2" />
</inbound>
```

**Rotation** (changing certificates). Partner certificates often come from the partner's own CA, so Key Vault cannot renew them automatically. Listen for Key Vault's `CertificateNearExpiry` event and open a ticket 30 days before.

Upload the new certificate next to the old one, change the reference, and remove the old one after the partner confirms. For incoming calls, upload the partner's new CA before they start to use it.

**What great candidates add:**
- They separate **checking who is connecting** (mTLS, authentication) from **checking what they may do** (token roles and resource checks, authorisation), and keep both.
- They log the client certificate's subject and thumbprint with every request. So arguments such as "we never sent that" can be settled.
- They ask if the partner can use a simpler option that is just as strong, such as OAuth client credentials with private-key JWT (a signed token). They keep mTLS where the contract requires it.

**Red flags:**
- Trusting any certificate from a public CA. Anyone can get one. Trust the partner's own CA, or pin the certificate (accept only that one).
- Passing on the certificate header without first removing one sent by the client, so a caller can fake it.
- Saving the private key for outbound calls as a PFX file inside the container image.

**Interviewer follow-up:** *The partner's certificate expires on a Sunday and their calls fail. How do you stop this happening again?*

**Answer:** Record partner certificate expiry dates as data. Put the dates of the trusted CA on Application Gateway and of the partner's own (leaf) certificate in a register, with alerts at 60 and 30 days.

The partner contract names a contact for renewals. Add a test that runs every hour (synthetic test). It calls the address with a test client certificate from the same CA.

**Interviewer follow-up:** *Why not just use a list of allowed IPs?*

**Answer:** As an extra layer, it is fine. As the only control, no. Partners change IP ranges and share outgoing IPs with other customers. An IP proves nothing about who is calling. mTLS plus a token proves both the system and the role.

> 🔗 **Deep dive:** when mTLS is better than managed identity is in [Zero Trust architecture](#sec-zero-trust/h-mtls-when-it-beats-managed-identity-and-when-it-s-overkill). The certificate fix at the gateway is in [API gateway and BFF](#dp-gateway-bff/h-the-certificate-problem-fixed-at-the-root).

---

### Q55. A large EU customer will only buy Horizon Insights if its data is stored and processed in the EU, including the AI assistant, logs and backups. HorizonCloud's platform is UK-centred. Design it.

> **The idea:** Keeping data in one area covers more than the database. Logs, backups, AI processing and global services count too.

**Short answer:** Build an **EU stamp** (a full separate copy of the system for the EU).

- Put its subscriptions under an EU management group, where the Azure Policy **allowed locations** are EU regions only (West Europe main, North Europe for disaster recovery).
- Keep every copy of data inside that boundary: database copies, GRS pairs, Log Analytics workspaces, backups, and Key Vault or Managed HSM keys.
- For AI, use **regional or EU data zone** model deployments, never Global ones.
- Then look for **leaks**: global services (Front Door, Entra ID, DNS), support access, monitoring data and the CI pipeline.
- Draw a data flow map, and support each claim with proof that the policies are followed.

**Full answer:**

Residency (where data must stay) fails at the edges, not in the database. Map every place where the customer's data could appear:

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

**Guardrails** (safety rules). A new management group, `mg-horizon-eu`, holds the EU subscriptions. Its policies are:

- allowed locations for resources and resource groups (EU regions only);
- block Global deployment types for AI models;
- require your own encryption keys (customer-managed keys) for SQL and Storage;
- send diagnostic settings only to EU workspaces.

```bash
# Allowed locations for the EU management group (shape only)
az policy assignment create --name eu-allowed-locations \
  --scope /providers/Microsoft.Management/managementGroups/mg-horizon-eu \
  --policy "e56962a6-4747-49cd-b67b-bf8b01975c4c" \
  --params '{"listOfAllowedLocations":{"value":["westeurope","northeurope"]}}'
```

The definition ID above is the one usually quoted for the built-in "Allowed locations" policy. Confirm it in your tenant before you use it.

**Edge and global services.** Azure Front Door is a global service. It ends TLS at edge sites all over the world. So for this customer, you route through a regional **Application Gateway** in West Europe instead.

Or you show Front Door in the data flow map and get the customer's agreement. Entra ID stores directory data according to the location of the tenant. Check where HorizonCloud's tenant is based, and what the EU Data Boundary promises cover today.

**AI.** Choose a deployment type that processes data inside the EU: a regional Standard or provisioned deployment in an EU region, or an EU **Data Zone** deployment. Global deployments may process prompts in any region.

Before you promise a certain model, check that it is offered in these deployment types. Keep any conversation history in the EU stamp's own database, and make sure Foundry tracing goes to the EU Application Insights.

**Support and operations.** Turn on **Customer Lockbox** (you must approve Microsoft's support access). Does the contract allow any access from outside the EU at all? If it does, give HorizonCloud's UK support engineers access through PIM, with just-in-time approval and session logging.

**What great candidates add:**
- They separate **residency** (where data is stored), **sovereignty** (which country's laws apply and who can be forced to hand it over) and **access** (who can see it). Then they ask which one the customer really needs.
- They build the stamp from the **same IaC** (code) as the UK one, with a region setting and an EU set of policies. So it is not a special copy built by hand.
- They give the customer **proof**: policy reports, the data flow map, the list of processors (companies that handle the data) and a DPIA (data protection impact assessment).

**Red flags:**
- "West Europe is in the EU, so we are done." Logs, backups and AI calls can all leave.
- Using a Global Standard model deployment because it had the most quota.
- Copying EU production data into the UK test environment to find a bug.

**Interviewer follow-up:** *The customer asks: can Microsoft or HorizonCloud's UK staff ever see our data?*

**Answer:** Answer exactly. Data is encrypted with the customer's own keys in a Managed HSM in the EU. Microsoft support access needs the customer's Lockbox approval.

HorizonCloud's UK staff can reach production only through sessions that PIM approves and logs, and the contract says if that is allowed at all. Then show the proof for each claim.

**Interviewer follow-up:** *Does this break the active-active design in Q41?*

**Answer:** It changes it to a split by geography. EU customers live in the EU stamp and fail over inside the EU (West Europe to North Europe). UK customers stay on the UK stamps. Front Door, or a regional entry for strict customers, sends each request by tenant, not only by delay.

> 🔗 **Deep dive:** stamps for each part of the world are in [Geode, deployment stamps and active-active](#dp-geode-stamps/h-pattern-deployment-stamps). AI governance duties are in [AI governance and compliance](#llmops-governance).

---

### Q56. HorizonCloud is launching a fourth product line, Horizon Pay, a B2B invoicing and payments service that will need PCI DSS. Design its landing zone.

> **The idea:** A landing zone is a prepared, governed home for a workload. Payment data needs that home to be tighter and well proven.

**Short answer:** Use the **Azure landing zone** design, not a new subscription that someone creates in the portal. A landing zone is a standard, ready Azure setup. Horizon Pay gets its own child management group under Landing zones (for example `mg-horizon-pay` under Online).

It has the platform policies from above, plus a **set of policies for PCI scope** (PCI DSS is the card payment security standard). Subscriptions come from **subscription vending** (creating them automatically). There is one for each environment, all from code, with:

- a spoke VNet with an IP range from IPAM (the IP plan tool), peered to the hub;
- outgoing traffic through Azure Firewall;
- budgets, Defender plans and diagnostic settings;
- Entra groups with PIM.

Build it with the Bicep or Terraform accelerator based on **AVM** (Azure Verified Modules). Protect platform resources with **deployment stacks** (Blueprints retire on 2027-01-31).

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

The hierarchy follows the current ALZ (Azure landing zone) reference, including the **Security** management group (added in 2025 for Sentinel and security tools). Horizon Pay sits under Online, because partners and customers reach it from the internet.

**What the PCI policy set adds** on top of the inherited base rules:

| Control | How |
|---|---|
| No public data endpoints | Deny `publicNetworkAccess` on SQL, Storage, Key Vault, Cosmos DB |
| Encryption with CMK | Require your own keys (customer-managed keys) for SQL and Storage |
| Logs kept and protected | Diagnostic settings to a separate workspace, unchangeable storage for audit exports |
| Limited admin access | No permanent Owner. PIM with approval. Bastion Premium with session recording |
| Network separation | A subnet for card data, where NSGs allow only the payments API. Outgoing traffic only through the firewall |
| Stop anyone deleting the guardrails | Deployment stack with `denyWriteAndDelete` on the PCI policy assignments and the spoke network |

Make the scope smaller before you secure it. Horizon Pay can use the payment provider's hosted fields or tokenisation (swapping the card number for a safe code). Then card numbers never touch HorizonCloud, and most of the setup stays out of PCI scope.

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
  Repo->>Repo: Review by Ritu and Shweta, policy checks in CI
  CI->>ARM: Create subscription via billing alias, move to mg-horizon-pay
  CI->>ARM: Deploy spoke VNet, UDR to firewall, private DNS links
  CI->>Hub: Peer spoke to hub
  CI->>ARM: Budget, Defender plans, diagnostic settings, PIM-eligible groups
  ARM-->>Dev: Subscription ready, compliant from first deployment
```

**Key settings** (shape only — check the current module version):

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

**Current tools.** The classic ALZ-Bicep repository is deprecated and is archived on 2027-02-16. The AVM-based accelerators are the defaults for both Bicep and Terraform. If HorizonCloud uses Terraform, note that AzureRM 5.x (GA July 2026) no longer registers resource providers automatically. So the vending module must register them.

**What great candidates add:**
- They treat the landing zone as a **product with a promise (SLA)**. It gives a new subscription in one day, with a written request form and a named platform owner (Ritu).
- They plan **day 2** (running it after setup): policy exemptions with end dates, a monthly compliance review, and the observability baseline from Q52 applied automatically.
- They keep **dev** in the same hierarchy with lighter policies, so developers do not need the sandbox for everything. But test data that looks like card data is banned there.

**Red flags:**
- One subscription for all environments "to keep it simple".
- Designing PCI controls before asking if tokenisation can take the setup out of scope.
- Building new governance on Azure Blueprints in 2026.

**Interviewer follow-up:** *The Horizon Pay team wants Owner on their production subscription, so they can move fast. What do you say?*

**Answer:** In production, they get rights like Contributor through PIM roles that they must request, with approval. They get full rights in dev, and a pipeline identity deploys to production. Owner would let them change role assignments and remove policies, which breaks PCI's access controls.

I would offer faster ways instead: templates approved in advance and exemptions decided the same day.

**Interviewer follow-up:** *How do you stop someone deleting the spoke's route to the firewall?*

**Answer:** The spoke network and its route table are deployed as a deployment stack with `denyWriteAndDelete`, and only the platform pipeline's identity is excluded. A policy with the `deny` effect also blocks routes that go around the firewall. Defender for Cloud flags drift (changes away from the standard).

> 🔗 **Deep dive:** the ALZ hierarchy and vending are in [Hierarchy, management groups and landing zones](#az-hierarchy-alz/h-subscription-vending-subscriptions-as-a-product). Deployment stacks are in [Azure Policy, RBAC and deployment stacks](#az-governance-policy/h-a-deployment-stack-with-deny-settings-for-the-hub), and PCI scope is in [Risk, fraud, KYC and AML](#fin-compliance/h-pci-dss-scope-reduction-never-touch-the-card-number).

---

## Rapid-fire round

Use these as one-minute warm-ups before a practice interview.

"Does a failover group give zero data loss for a region?" asks Vikram.

"No."

"Thank you. Yesterday, that answer took ten minutes."

| # | Question | One-line answer |
|---|---|---|
| 1 | For a hot product in Cosmos DB, which limit is reached first? | The logical partition, at about 10,000 RU/s and 20 GB |
| 2 | When did default outbound access end for new subnets? | 2026-03-31. Give subnets a clear way out |
| 3 | Can NAT Gateway StandardV2 sit on a SQL MI delegated subnet? | No. Not on SQL MI, ACI or PostgreSQL flexible delegated subnets |
| 4 | When do Azure Cache for Redis Enterprise tiers retire? | 2027-03-31. Basic, Standard and Premium on 2028-09-30 |
| 5 | Which Azure Managed Redis tier cannot hold a vector index? | Flash Optimized, which has no search module |
| 6 | Does duplicate detection give exactly-once processing? | No. It drops repeat sends inside a time window. Use an inbox |
| 7 | When does Purview data governance reach end of support? | 2027-11-12. Security and compliance features stay |
| 8 | Which header carries the user's token so AI Search can filter by ACL? | `x-ms-query-source-authorization` |
| 9 | What does `llm-token-limit` return for too many tokens per minute, and for a used-up quota? | 429 for tokens per minute, 403 for the quota |
| 10 | Key Vault's default access model from API 2026-02-01? | Azure RBAC |
| 11 | Does a failover group give RPO zero for a region? | No. Geo-replication is asynchronous |
| 12 | Which Grafana tier for new instances? | Standard. Essential is deprecated |
| 13 | What happens to alerts when a table moves to Auxiliary? | They stop working on that table |
| 14 | What replaced Azure Blueprints? | Template specs plus deployment stacks. Blueprints retire 2027-01-31 |
| 15 | Which Functions plan for new Linux apps? | Flex Consumption. Linux Consumption retires after 2028-09-30 |
| 16 | Minimum keep time for the Cold blob tier? | 90 days |

## Questions to ask your interviewer

At the end, it's your turn. For example, ask about the last failure that they practised. A long silence is an answer, too.

- "Which retirement in your systems worries you most, and who owns the plan?"
- "What was the last region or zone failure you practised, and what broke?"
- "How do teams get a new subscription today, and how long does it take?"
- "What is the cost per order or per user, and who looks at it each month?"
- "Where does data residency (where data must stay) come up in sales talks?"

## Where to go next

- If you have not read them, start with [the HorizonCloud story](#azs-story) and the [master chooser](#azs-chooser).
- More detail on each service by chapter: [compute](#azs-compute), [networking](#azs-networking), [storage](#azs-storage), [databases](#azs-databases), [integration](#azs-integration), [security](#azs-security), [observability and DevOps](#azs-observability-devops), [data platforms](#azs-data) and [AI services](#azs-ai).
- Warm up with [Tier 1](#azs-interview-tier1) and [Tier 2](#azs-interview-tier2). Then come back here to practise with a timer: 20 minutes for each situation, speaking aloud, with a whiteboard.
- For deeper architecture study beyond this track: [AZ-305 architect scenarios](#az-interview-tier3), [principal messaging design](#messaging-interview-principal) and [RAG system design](#rag-interview-tier3).

## Summary

- Protect each layer, so the whole peak never reaches the database.
- Make handlers safe to repeat, because messages can arrive twice.
- State honest recovery targets, and practise them.
- Turn off the old way in after you add the safer one.
- Give each plan a way back.

"And which question did nobody ask?" says Sunita at the end.

The candidate looks at the calendar. "Whether you can move the date."

"I can't. But thank you for asking."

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
