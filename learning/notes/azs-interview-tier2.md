---
title: Interview bank · Tier 2, service comparisons, networking, storage and messaging trade-offs
track: Azure Services Field Guide
date: 2026-12-02
summary: Twenty-two Azure choice questions, from load balancer choice, SNAT exhaustion and NAT Gateway, Private Link DNS, VPN vs ExpressRoute and Firewall vs NSG to Blob immutability, Premium SSD v2, SQL and PostgreSQL choices, the Azure Cache for Redis migration, messaging, APIM tiers, Fabric Data Factory, External ID, Defender, Purview, Grafana, Foundry deployment types, AI Search tiers and ACA vs AKS. Each has a HorizonCloud answer and follow-up questions from the interviewer.
---

The server has almost nothing to do. Its processor is at 15 percent. And still, at lunchtime, some customers press Pay and get an error.

After these 22 questions, you can find the one limit that decides. You can choose between two services that look alike, and say why the other one lost.

## Learning objectives

After reading this page, you'll be able to:

- Choose a load balancer and a hybrid link.
- Explain SNAT port exhaustion and private DNS.
- Compare storage, database and messaging services.
- Choose tiers for API Management, AI models and search.
- Explain recent changes to Redis, Purview and Data Factory.

## In short

This is part 2 of the interview questions for the Azure Services Field Guide: **Q17–Q38**. Tier 1 asked "do you know this service and how to set it up?" Tier 2 asks a harder question. **Can you choose between services, and explain your choice when something breaks?**

Every answer follows HorizonCloud, the UK and EU company building Horizon Shop, Horizon Learn and Horizon Insights. By now the platform is live and busy. The questions come from moments when the first choice was no longer good enough.

For example: a call to a payment partner fails at 15% CPU, or a DNS zone hides half of the private endpoints. Or a Redis tier gets a retirement date, or a governance (data rules) tool is being withdrawn.

The questions cover:

- **networking:** the four load balancers, NAT Gateway and SNAT exhaustion (running out of outgoing ports), Private Link DNS, VPN vs ExpressRoute, Azure Firewall vs NSGs;
- **storage:** Blob immutability (data that cannot be changed), Files vs Blob vs managed disks, Premium SSD v2;
- **databases:** SQL Database vs Managed Instance vs a VM, PostgreSQL vs Cosmos DB, and moving from Azure Cache for Redis;
- **integration (connecting services):** Service Bus vs Event Grid vs Event Hubs, API Management tiers, Logic Apps vs Functions;
- **data platforms:** Azure Data Factory (ADF) vs Fabric Data Factory;
- **security and governance:** Entra ID vs External ID, Defender for Cloud plans, the Purview changes;
- **operations:** Managed Grafana vs Workbooks;
- **AI services:** Foundry deployment types and AI Search tiers;
- **containers:** Container Apps vs AKS.

> **Aha!** Every good Tier 2 answer names **the limit** that forces the choice. "Front Door is global" scores little. A good answer is: "Front Door works at layer 7 (web traffic) at the edge. So it cannot carry the TCP data from the warehouse scanners. That is why the scanners use Load Balancer." Limits, not features, decide the design.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **The deciding limit** | You name the protocol, quota (allowed maximum), port count, size or delay that forces the choice. |
| **Mechanism** | You explain step by step what happens on the network or inside the service. |
| **Configuration** | You give the settings, the `az` command or the Bicep property that makes the choice real. |
| **Currency** | You know which tiers are new, which are retiring and which dates matter. For fast-changing facts, you say you are not certain. |
| **Evidence** | You say which metric, log or detector would prove your diagnosis. |

"I'd take Service Bus," says the candidate. "It's the best one."

"Best for what?" asks Vikram.

"For... messages?"

"Then tell me what the other two can't do."

### The answer framework

Step 2 is the one that candidates forget. For example, in Q20 the limit is time: one link needs days to set up, and the other needs weeks.

```mermaid
flowchart TB
  S["1 · Symptom or need<br/>What happened, or what is asked"]
  L["2 · Limit<br/>The quota, protocol or behaviour that decides it"]
  O["3 · Options<br/>Two or three services, and why one wins"]
  C["4 · Configuration<br/>The settings and commands"]
  E["5 · Evidence<br/>The metric or log that proves it worked"]
  S --> L --> O --> C --> E
```

### The three parts of the bank

The questions get harder from part to part. For example, Q5 asks what a private endpoint is. Q19 asks why two networks get two different answers for the same name.

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#azs-interview-tier1) | Q1–Q16 | One core service per question, with its production settings |
| **Tier 2 (this page)** | Q17–Q38 | Comparing services, and choices in networking, storage and messaging |
| [Tier 3](#azs-interview-tier3) | Q39–Q56 | Real production situations that use many services |

```mermaid
quadrantChart
  title HorizonCloud's Tier 2 incidents and decisions, first year
  x-axis Rare --> Frequent
  y-axis Low impact --> High impact
  quadrant-1 Fix first
  quadrant-2 Design out
  quadrant-3 Watch
  quadrant-4 Hygiene
  SNAT exhaustion to payment partner: [0.62, 0.92]
  Private DNS split zones: [0.55, 0.80]
  Redis retirement: [0.20, 0.85]
  Purview governance retirement: [0.15, 0.60]
  Wrong load balancer for TCP: [0.35, 0.55]
  Event Grid used as a queue: [0.45, 0.50]
  Hot tier on Learn videos: [0.70, 0.35]
```

Every answer comes from a story. To read it, open [the HorizonCloud story and Azure service map](#azs-story). For one-line choices, use [the master chooser](#azs-chooser).

> **Try this yourself:** before you read each full answer, say aloud the one limit you think decides it. If you name the right limit, the rest of the answer follows.

---

## Networking

"Which one is the load balancer?" asks Amit.

"All four," says Ritu.

"That doesn't help me."

"Then tell me what comes in, and from where."

### Q17. Load Balancer, Application Gateway, Front Door or Traffic Manager: how do you choose?

> **The idea:** Two questions sort these four: is it worldwide or one region, and is it web traffic or something else?

**Short answer:** Ask two questions: **worldwide (global) or one region?** and **HTTP(S) or any TCP/UDP?**

- **Front Door** is global and HTTP(S). It works at layer 7 (web requests) at edge sites (points of presence) that DNS sends users to. It has WAF (web application firewall), caching and Private Link origins (private backends).
- **Traffic Manager** is global and works with any protocol, but it is **DNS only**. It gives out an address and never sees the traffic.
- **Application Gateway v2** is for one region and HTTP(S). It is a reverse proxy (a go-between) in your VNet, with WAF, routing by path and TLS encryption all the way.
- **Load Balancer Standard** is for one region (it has a cross-region tier) and works at layer 4: any TCP or UDP at full network speed. It does not end TLS.

Basic Load Balancer retired on 30 September 2025, Application Gateway v1 on 28 April 2026, and Front Door (classic) retires on 31 March 2027.

**Full answer:**

Front Door is a **network of international airports**. Traffic Manager is the **phone book** that tells you which city to fly to.

Application Gateway is the **receptionist** at one office, who reads your letter and sends it to the right desk. Load Balancer is the **turning door** that moves people in without reading anything.

**HorizonCloud's month-6 story.** Horizon Shop's warehouse scanners send their own TCP protocol to a stock (inventory) service. Amit put them behind Front Door, because "Front Door is our load balancer". It did not work: Front Door only understands HTTP(S).

The scanners now use an internal Load Balancer Standard. Shoppers come in through Front Door, and the admin portal uses Application Gateway inside the VNet.

```mermaid
flowchart TB
  Q1{"HTTP or HTTPS?"}
  Q2{"Global users or<br/>multi-region?"}
  Q3{"Global or multi-region?"}
  FD["Azure Front Door"]
  AGW["Application Gateway"]
  TM["Traffic Manager<br/>or cross-region Load Balancer"]
  LB["Load Balancer"]
  Q1 -->|"Yes"| Q2
  Q1 -->|"No, TCP or UDP"| Q3
  Q2 -->|"Yes"| FD
  Q2 -->|"No, one region"| AGW
  Q3 -->|"Yes"| TM
  Q3 -->|"No"| LB
```

| | Front Door | Traffic Manager | Application Gateway v2 | Load Balancer Standard |
|---|---|---|---|---|
| Scope | Global edge | Global DNS | Regional | Regional, with a cross-region tier |
| Layer | 7 | DNS | 7 | 4 |
| WAF | Yes | No | Yes | No |
| TLS termination (ends encryption) | Yes | No | Yes | No |
| Private backends | Private Link (Premium) | Any endpoint with a DNS name | VNet backends | VNet backends |
| Failover speed | Seconds (health checks at the edge) | Limited by the DNS TTL (cache time) | Seconds | Seconds |

**When chaining is right:** Put Front Door in front of Application Gateway in these cases:

- you need a regional WAF;
- you have backends inside the VNet that Private Link cannot reach;
- you need routing by path in each region that Front Door cannot do.

If not, you pay for two WAFs and get double the delay.

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). The four services are compared in detail in [Azure: putting the four together](#az-load-balancing/h-putting-the-four-together) and [chaining Front Door and Application Gateway](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste).

**What great candidates add:**
- How fast Traffic Manager fails over is limited by DNS TTLs, and by clients that keep DNS answers longer than they should.
- **Application Gateway for Containers** is the choice made for Kubernetes (Gateway API). Its WAF is GA, with DRS 2.1 only.
- Load Balancer Standard is **secure by default**: incoming traffic is blocked until an NSG allows it.

**Red flags:**
- "Traffic Manager passes the traffic through itself."
- Front Door for a TCP or UDP system.
- Traffic Manager in front of Front Door "for backup".

**Interviewer follow-up:** *Why not use Application Gateway in each region with Traffic Manager, and not Front Door?*

**Answer:** You can. It is a valid choice when traffic must stay inside your VNets the whole way. But you lose TLS ending at the edge, caching and routing close to users.

Also, failover waits for DNS TTLs. For public web traffic to Horizon Shop, Front Door fails over faster and is quicker for EU shoppers.

**Interviewer follow-up:** *The scanners need a fixed IP and must fail over to West Europe. What do you use?*

**Answer:** Use the cross-region (global) tier of Load Balancer Standard. It gives one fixed anycast IP (one address served from many places) in front of the regional Load Balancers, and works for TCP and UDP.

Another choice is Traffic Manager with a DNS name. That works if the scanners can use DNS and can accept failover that waits for the TTL.

---

### Q18. Your App Service starts failing with intermittent `SocketException` errors at 15% CPU. What limit did you hit, and how does NAT Gateway fix it?

> **The idea:** Each outgoing connection needs a port, and ports can run out. NAT Gateway gives you many more of them.

The interviewer asked it like this:

*"Your App Service makes thousands of outgoing HTTPS calls per minute to a payment partner. Suddenly, some calls start to fail with `SocketException` errors, although CPU is only at 15%. Which Azure networking limit did you reach? How do you set up Azure NAT Gateway to fix it?"*

**Short answer:** You have **SNAT port exhaustion** (you ran out of outgoing ports). When an App Service app calls a public address, the traffic leaves through shared outbound load balancers. They change the instance's private address into a public IP and a **source port (SNAT)**.

Each instance gets a small **budget of SNAT ports set in advance**: 128 per instance, according to the App Service docs (check the current docs). A port can be used again for the **same destination IP and port** only after its connection has closed and a waiting time (cool-down) has passed.

Now imagine thousands of short connections to **one** partner address, mostly when the code creates a new `HttpClient` for each call. They use up the budget. New connections then wait and time out. You see this as `SocketException` errors from time to time, while CPU stays low, because threads are only waiting.

The fix has two parts.

1. **Reuse connections.** Use `IHttpClientFactory`, or one long-lived `HttpClient` with a pooled `SocketsHttpHandler`. This removes most of the need for ports.
2. **Add NAT Gateway.** Give the app **regional VNet integration** with **all outgoing traffic sent through the VNet**. Attach a **NAT Gateway** with one or more public IPs to the integration subnet.

NAT Gateway gives out SNAT ports **when needed**, from **64,512 ports per public IP**, with up to **16 public IPs** per gateway (check the current limits). It also gives the partner a fixed set of outgoing IPs to allow.

To monitor it, use the App Service **SNAT Port Exhaustion** detector, the NAT Gateway metrics for SNAT connections and dropped packets, and failed calls in Application Insights.

**Full answer:**

**HorizonCloud's month-3 story.** Horizon Shop's storefront moved from Amit's VM to App Service ([Chapter 1](#azs-compute)). Two weeks later, checkout starts to fail at lunchtime. At the lunch peak, the storefront runs on six Premium v4 instances in UK South.

Each instance calls the payment partner's authorisation (payment approval) address about 3,000 times a minute. At 12:40, checkout errors start to rise. The logs show `System.Net.Sockets.SocketException` with messages like "A connection attempt failed because the connected party did not properly respond".

Now and then they show "An attempt was made to access a socket in a way forbidden by its access permissions". CPU is at 15%. Memory is fine.

The partner's status page is green. Vikram asks the question above on the incident call.

Amit wrote the payment client code. It looked like this:

```csharp
// Looks tidy and disposes correctly. Under load it opens a new TCP and TLS connection per call.
public async Task<AuthResult> AuthoriseAsync(PaymentRequest req)
{
    using var client = new HttpClient { BaseAddress = new Uri("https://api.payments-partner.example/") };
    var response = await client.PostAsJsonAsync("v2/authorise", req);
    response.EnsureSuccessStatusCode();
    return (await response.Content.ReadFromJsonAsync<AuthResult>())!;
}
```

Nobody blames him. Everyone learns to put `using` on an `IDisposable`. The code passed review, and it worked well with test traffic. The platform just had a limit that nobody had written down.

#### What SNAT is, in plain English

The App Service instance is an office worker with an **internal phone number** (a private IP). To call outside, every call goes through the **switchboard** (the outbound load balancer).

The switchboard has a limited number of **outside lines** (SNAT ports) for each office. A line to one customer cannot be used again until the last call to that customer has fully ended and a short waiting time has passed.

Suppose the office makes a new call for every sentence, and does not keep one call open. Then the switchboard runs out of lines, and new calls only ring and time out. The worker is not busy. They are waiting for a line.

```mermaid
sequenceDiagram
  participant App as Storefront instance, private IP
  participant SNAT as Outbound SNAT, shared public IP
  participant Partner as Payment partner api port 443
  App->>SNAT: New TCP SYN to partner port 443
  SNAT->>SNAT: Pick a free source port from the instance budget
  SNAT->>Partner: SYN from public IP and source port 1024
  Partner-->>App: Connection, TLS handshake, request, response
  App->>SNAT: Connection closed by the client
  SNAT->>SNAT: Port 1024 held in cool-down before reuse to the same destination
  App->>SNAT: Another new SYN, and another, and another
  SNAT-->>App: No free port for this destination, the SYN waits
  App-->>App: Connect timeout, SocketException
```

The key detail is **per destination**. One SNAT port can be used at the same time for connections to *different* destination IPs and ports. HorizonCloud sends almost everything to **one** partner IP on port 443. So there is no reuse across destinations to help.

#### Why the ports ran out: the maths

These numbers are **illustrative** (examples only). They show the shape of the problem:

| Input | Value |
|---|---|
| Calls per minute | 3,000 per instance. That is 50 per second per instance, and 300 per second across 6 instances |
| Connections per call (new `HttpClient` each time) | 1 new TCP and TLS connection |
| Time a port cannot be used, per connection | The connection's life plus a waiting time after close. Assume about 120 seconds in total, the figure [Chapter 2](#azs-networking) uses. The real timers depend on the platform and on how the connection closed |
| Ports needed per instance | 50 per second × 120 seconds = **6,000** |
| Ports needed across the plan | 6,000 × 6 instances = **36,000** |
| Budget set in advance per instance | **128** (check the current App Service docs) |

So each instance needs about 47 times its budget. The 128 ports set in advance cover under 3% of the need. The platform can sometimes lend extra ports, but this is not guaranteed. That is why the failures happen **only sometimes**: in some seconds there is a port, in others there is not.

Now look at the same traffic when connections are reused:

| Input | Value |
|---|---|
| Pooled connections per instance | About 50 long-lived connections, each carrying many requests |
| Ports needed | About 50 per instance, so about **300** across 6 instances. They are **kept**, not opened and closed again and again |

Reuse alone fixes this problem. NAT Gateway then adds spare room for growth, and a fixed, known outgoing IP:

| NAT Gateway input | Value |
|---|---|
| SNAT ports per public IP | 64,512 |
| Public IPs per NAT Gateway | Up to 16 (check the current limits) |
| How ports are given out | When needed, shared by every instance in the subnet, not set aside per instance in advance |
| Connections at the same time to **one** destination address | Limited per public IP (Microsoft Learn has said 50,000. Check the current docs) |
| With 2 public IPs | 129,024 ports. That is about 3.6 times the 36,000 the old code needed, and twice the limit per destination |
| Sizing with Chapter 2's formula | 300 new connections per second × 120 seconds × safety factor 2 = 72,000. Then ÷ 64,512 = 1.1, rounded up to **2 public IPs** |

The limit per destination is why **several public IPs** matter for one big partner. Each extra IP adds one more set of ports to the same destination. The problem is that the partner must allow **every** IP.

HorizonCloud reserves a **public IP prefix** (a fixed block of addresses), `ippre-horizon-egress-prod-uks`, and gives the partner the whole block once. [Chapter 2](#azs-networking) sizes it as a /31, exactly the 2 addresses the formula needs. If you expect to grow, reserve a bigger block at the start (a /28 holds 16 addresses).

Then you can add IPs later without asking the partner to change the allow list.

> **Watch out!** NAT Gateway closes an unused TCP connection after 4 minutes by default (**idle timeout**). You can raise it, up to 120 minutes. A higher value keeps idle connections open longer, but also holds their ports longer. Keep the default, and send HTTP or TCP keep-alives (small "still here" messages) from the client.

#### Fix layer 1: reuse connections in code

```csharp
// Program.cs: one pooled handler, shared safely, refreshed for DNS changes
builder.Services.AddHttpClient<PaymentPartnerClient>(c =>
{
    c.BaseAddress = new Uri("https://api.payments-partner.example/");
    c.Timeout = TimeSpan.FromSeconds(10);
})
.ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler
{
    PooledConnectionLifetime = TimeSpan.FromMinutes(5),     // pick up DNS changes at the partner
    PooledConnectionIdleTimeout = TimeSpan.FromMinutes(2),  // below NAT Gateway's 4-minute idle timeout
    MaxConnectionsPerServer = 50,                           // a ceiling, so a spike can't open thousands
    EnableMultipleHttp2Connections = true
});

public sealed class PaymentPartnerClient(HttpClient http)
{
    public async Task<AuthResult> AuthoriseAsync(PaymentRequest req, CancellationToken ct)
    {
        using var response = await http.PostAsJsonAsync("v2/authorise", req, ct);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<AuthResult>(ct))!;
    }
}
```

Why each setting matters:

- `IHttpClientFactory` (through `AddHttpClient`) keeps a pool of handlers and reuses them. So connections stay open between requests.
- `PooledConnectionLifetime` stops a static client from keeping a connection for ever. If it did, it would miss DNS changes at the partner. This is the well-known reason people stopped using one static `HttpClient`.
- `PooledConnectionIdleTimeout` is shorter than the NAT idle timeout. So the app never reuses a connection that the NAT has already closed.
- `MaxConnectionsPerServer` limits the ports one instance can use.
- If the partner supports HTTP/2, many requests share one connection, which needs even fewer ports.
- Azure SDK clients (`BlobServiceClient`, `ServiceBusClient`, `CosmosClient`) already pool connections. Create each one once (**singleton**), not for every request.

#### Fix layer 2: NAT Gateway with VNet integration

```mermaid
flowchart LR
  subgraph Plan["App Service plan, Premium v4, UK South"]
    I1["Storefront<br/>instances 1 to 6"]
  end
  subgraph VNET["Virtual Network vnet-horizon-shop-prod-uks"]
    SUB["snet-integration 10.41.1.0/26<br/>delegated to Microsoft.Web"]
  end
  I1 -->|"regional VNet integration,<br/>route all outbound"| SUB
  SUB --> NAT["NAT Gateway StandardV2<br/>ng-horizon-egress-prod-uks"]
  NAT --> PIP["Public IP prefix /31<br/>2 addresses"]
  PIP --> PART["Payment partner<br/>allow-lists the prefix"]
  SUB -.->|"private traffic"| PE["Private Endpoint<br/>SQL and Key Vault"]
```

Do these steps in order:

1. **Agree the IPs with the partner first.** Reserve a public IP prefix and send it to the team that manages the partner's allow list. If you change outgoing IPs before they add them, you cause another outage.
2. **Choose the SKU (version).** HorizonCloud uses the **StandardV2** NAT Gateway (GA since January 2026, zone redundant), as [Chapter 2](#azs-networking) does. It needs **StandardV2** public IPs or prefixes. You cannot upgrade a Standard one in place. Standard works in one zone only. Keep it for subnets where StandardV2 is not supported.
3. **Create the NAT Gateway**, attach the prefix, and keep the idle timeout at 4 minutes.
4. **Attach it to the integration subnet.** That subnet is delegated (handed over) to `Microsoft.Web/serverFarms` and used only for VNet integration. StandardV2 is not supported on delegated subnets for SQL MI, ACI or PostgreSQL flexible server. App Service is not on that list, but check the current docs before you choose V2.
5. **Turn on VNet integration** for the app, and **send all outgoing traffic** through the VNet. Without "route all", only private (RFC 1918) traffic goes through the VNet. Internet calls still use the shared SNAT route.
6. **Check** from the app's console that the outgoing address is now one of the NAT IPs, and check the partner's logs.

```bash
# Shape only — StandardV2 SKU names and flags: check the current CLI docs
HUB_RG=rg-horizon-hub-prod-uks
RG=rg-horizon-shop-prod-uks

# 1-2. Public IP prefix: a /31 holds the 2 addresses the sizing formula asks for
az network public-ip prefix create -g $HUB_RG -n ippre-horizon-egress-prod-uks \
  --length 31 --sku StandardV2 --location uksouth

# 3. NAT Gateway StandardV2 (zone-redundant) on the prefix
az network nat gateway create -g $HUB_RG -n ng-horizon-egress-prod-uks --location uksouth \
  --sku StandardV2 --public-ip-prefixes ippre-horizon-egress-prod-uks --idle-timeout 4

# 4. Attach to the delegated integration subnet (by ID, because the gateway sits in the hub resource group)
NAT_GW_ID=$(az network nat gateway show -g $HUB_RG -n ng-horizon-egress-prod-uks --query id -o tsv)
az network vnet subnet update -g $RG --vnet-name vnet-horizon-shop-prod-uks -n snet-integration \
  --nat-gateway "$NAT_GW_ID"

# 5. VNet integration and route all outbound traffic through the VNet
az webapp vnet-integration add -g $RG -n app-horizon-storefront-prod-uks \
  --vnet vnet-horizon-shop-prod-uks --subnet snet-integration
az webapp config set -g $RG -n app-horizon-storefront-prod-uks --vnet-route-all-enabled true
```

```bicep
// Shape only — check the current API version and the StandardV2 SKU names.
// The prefix and gateway live in the hub resource group; deploy them through a module scoped there.
resource egressPrefix 'Microsoft.Network/publicIPPrefixes@2024-05-01' = {
  name: 'ippre-horizon-egress-prod-uks'
  location: 'uksouth'
  sku: { name: 'StandardV2' }
  properties: { prefixLength: 31, publicIPAddressVersion: 'IPv4' }
}

resource natGw 'Microsoft.Network/natGateways@2024-05-01' = {
  name: 'ng-horizon-egress-prod-uks'
  location: 'uksouth'
  sku: { name: 'StandardV2' }
  properties: {
    idleTimeoutInMinutes: 4
    publicIpPrefixes: [ { id: egressPrefix.id } ]
  }
}

resource integrationSubnet 'Microsoft.Network/virtualNetworks/subnets@2024-05-01' = {
  name: '${vnetName}/snet-integration'
  properties: {
    addressPrefix: '10.41.1.0/26'
    delegations: [ { name: 'web', properties: { serviceName: 'Microsoft.Web/serverFarms' } } ]
    natGateway: { id: natGw.id }
  }
}

resource storefront 'Microsoft.Web/sites@2024-04-01' = {
  name: 'app-horizon-storefront-prod-uks'
  location: 'uksouth'
  properties: {
    serverFarmId: planId
    virtualNetworkSubnetId: integrationSubnet.id
    siteConfig: { vnetRouteAllEnabled: true }   // newer API versions also expose an outbound routing setting: check the current docs
  }
}
```

#### Monitoring: prove it, then keep proving it

| Where | What to watch | What it tells you |
|---|---|---|
| App Service **Diagnose and solve problems** | The **SNAT Port Exhaustion** and TCP connections detectors | Whether the app reached its SNAT budget, which destinations used the most ports, and when. Look here first during the incident. |
| Application Insights | Calls from the app to the partner: failure rate, time taken, result codes | Timeouts with no HTTP status code show a connection problem, not a partner error. |
| NAT Gateway metrics | SNAT connection count (split by state, such as attempted and failed), total SNAT connections, dropped packets, datapath availability (is the path up) | If failed SNAT connections are above zero, or packets are dropped, the gateway itself is short of ports or capacity. Check the current metric names. |
| Alerts | Failed SNAT connections above 0 for 5 minutes. Total connections above about 70% of what your IPs can carry to the partner | You get a warning before customers see errors. |

```kusto
// Partner dependency health, per minute, during the incident window
AppDependencies
| where TimeGenerated > ago(2h)
| where Target has "payments-partner"
| summarize calls = count(), failed = countif(Success == false),
            p95ms = percentile(DurationMs, 95) by bin(TimeGenerated, 1m)
| extend failureRate = round(100.0 * failed / calls, 2)
| order by TimeGenerated asc
```

```bash
# NAT Gateway metrics: list the names first, because they change between SKUs and API versions
az monitor metrics list-definitions --resource "$NAT_GW_ID" -o table
az monitor metrics list --resource "$NAT_GW_ID" --metric "SNATConnectionCount" \
  --aggregation Total --interval PT1M --filter "ConnectionState eq '*'"
```

**What HorizonCloud did, in order:**

1. That lunchtime, they scaled out from six to twelve instances. This gave more ports set in advance, as a short-term fix.
2. The next morning, they released the `IHttpClientFactory` fix. The SNAT detector fell to almost zero: about 300 ports in use, not 36,000.
3. That week, the partner added the prefix to its allow list. Then they added the StandardV2 NAT Gateway with its /31 prefix (2 addresses) and turned on route all.
4. Then they added the alerts.

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking) has the NAT Gateway section. This link covers the end of default outbound access and the design of outgoing traffic in a hub. See [Azure: egress, NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

**What great candidates add:**
- **If the partner offers Private Link**, use it. Traffic to a Private Endpoint in your VNet does not use SNAT at all.
- Calls from the app to **your own** Azure services should also go to Private Endpoints. They then stop using SNAT, and more ports are left for the partner.
- Not every `SocketException` means SNAT. Before you change the network, rule out the partner's rate limits (429s), DNS failures and TLS problems. Use the result codes of the calls and the detector.
- With a hub firewall, outgoing traffic may go through **Azure Firewall**. It does its own SNAT, and can use a NAT Gateway behind it for more ports. The same rule of ports per destination applies.

**Red flags:**
- "Scale up to a bigger instance." (CPU was not the problem. A bigger instance does not fix opening and closing connections all the time.)
- "Increase the retry count." (Retries open even more connections and make the problem worse.)
- "Use one static `HttpClient` for ever." (Better than a new client for each call, but without `PooledConnectionLifetime` it misses DNS changes.)
- Adding NAT Gateway without telling the partner, and causing an outage because of the allow list.

**Interviewer follow-up:** *The partner only accepts listed source IPs. How do you change to NAT Gateway without an outage?*

**Answer:** Do it in this order:

1. Reserve the public IP prefix. Ask the partner to add the whole prefix, and to keep the App Service's current outgoing IPs on the list too.
2. When they confirm, turn on "route all" on a **staging slot** and test against the partner's test system (sandbox).
3. Swap the slots.
4. Keep the old outgoing IPs on the partner's list for a while, in case you must roll back. Then remove them.

A prefix bigger than you need today (a /28 holds 16 addresses) means you can add IPs later without a new allow list change. HorizonCloud chose a /31. It gives up that spare room to keep the allow list as small as possible.

**Interviewer follow-up:** *Would scaling from six to twelve instances have fixed it?*

**Answer:** Partly, and only for a while. Each new instance brings its own SNAT ports set in advance, so the total budget grows. That is why it was a sensible short-term fix that day.

But each instance still opens and closes connections at the same rate for each request. So the next traffic peak brings the errors back, and you pay for twelve instances at 15% CPU. Connection reuse fixes the cause. NAT Gateway removes the upper limit.

**Interviewer follow-up:** *A year later, traffic is ten times higher, and NAT Gateway's failed SNAT connections metric starts to rise. What next?*

**Answer:** You are near the connection limit per destination for your current public IPs. Add addresses. With HorizonCloud's /31, that means a bigger prefix and one more change to the allow list.

That is why teams that expect growth reserve a /28 at the start. Check that connection pooling is still in place after recent code changes, and move to HTTP/2 if the partner supports it. Also check that nobody raised the idle timeout, which holds ports longer.

---

### Q19. HorizonCloud's on-premises site can't resolve private endpoints, and two spokes get different answers. How should Private Link DNS work across hub, spokes and on-premises?

> **The idea:** A private endpoint only helps if its name resolves to the private address. Keep those DNS records in one central place.

**Short answer:** Use **one central set of `privatelink.*` private DNS zones** in the platform hub. Link them to the hub VNet, and also to the spokes or let the spokes use the hub's resolver (the DNS lookup service).

Every private endpoint adds its record to these central zones through a **DNS zone group**. It is best to do this with Azure Policy `deployIfNotExists`. The DNS servers in your own buildings (on-premises) use **conditional forwarders** (rules for one domain) for the **public** zone names, such as `database.windows.net` or `blob.core.windows.net`.

These point to the **inbound endpoint** of an **Azure DNS Private Resolver** in the hub. When Azure needs on-premises names, the request goes out through the resolver's **outbound endpoint** and a set of forwarding rules.

Never make a second copy of a `privatelink` zone in a spoke.

**Full answer:**

**HorizonCloud's month-2 story.** Two DNS failures happened in the month the hub was built ([Chapter 2](#azs-networking)).

- Horizon Learn's West Europe spoke got its own `privatelink.blob.core.windows.net` zone "to keep things tidy". Its own storage accounts gave private IPs. But storage accounts registered in the central hub zone, with private endpoints in UK South, gave **public** IPs in West Europe. Calls to them failed once public access was turned off.
- The month-end report job at the Milton Keynes warehouse centre could not reach the Shop's SQL server. Its DNS server had no forwarder at all. The first one added sent on `privatelink.database.windows.net`, which never matched, because clients ask for the **public** name first.

```mermaid
flowchart LR
  subgraph OnPrem["Milton Keynes fulfilment centre"]
    C["Reporting server"] --> ODNS["On-premises DNS<br/>conditional forwarder"]
  end
  subgraph Hub["Hub Virtual Network"]
    IN["DNS Private Resolver<br/>inbound endpoint 10.40.3.4"]
    OUT["DNS Private Resolver<br/>outbound endpoint"]
    Z["Private DNS zones<br/>privatelink.*"]
  end
  subgraph Spoke["Spoke Virtual Network"]
    APP["Azure App Service"]
    PE["Private Endpoint"]
  end
  ODNS -->|"database.windows.net"| IN
  IN --> Z
  APP -->|"168.63.129.16"| Z
  PE -->|"zone group writes A record"| Z
  OUT -->|"ruleset for corp.horizon.example"| ODNS
```

| Rule | Why |
|---|---|
| One central zone for each `privatelink` name, in the hub subscription | Two zones with the same name give two answers. |
| Zone groups, created by Policy | Records appear and disappear together with the endpoint. |
| From on-premises, forward the **public** zone names, not `privatelink.*` | The client asks for the public name. The CNAME (alias) chain does the rest. |
| DNS Private Resolver subnets: their own subnet each, /28 to /24 | Microsoft Learn requires this for endpoint subnets. |
| Watch the limits: 5 inbound and 5 outbound endpoints per resolver, 2 rulesets per outbound endpoint, 1,000 rules per ruleset | These limits matter in large environments. |

```bash
az dns-resolver create -g rg-horizon-hub-prod-uks -n dnspr-horizon-hub-prod-uks --id "$HUB_VNET_ID" -l uksouth
az dns-resolver inbound-endpoint create -g rg-horizon-hub-prod-uks --dns-resolver-name dnspr-horizon-hub-prod-uks \
  -n inbound -l uksouth --ip-configurations '[{"private-ip-address":"10.40.3.4","private-ip-allocation-method":"Static","id":"'"$INBOUND_SUBNET_ID"'"}]'
```

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). For the full design, including conditional forwarders and rulesets, see [Azure: DNS Private Resolver](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets) and [centralised zones and Azure Policy](#az-private-endpoints-dns/h-centralised-zones-and-azure-policy-to-fill-them).

**What great candidates add:**
- Several regions: one central zone holds one A record per resource name. So two private endpoints in two regions for the **same** resource need a decision (one record, or a separate answer for each region).
- `168.63.129.16` is Azure's own virtual DNS address. It only answers from zones linked to the VNet where the question comes from.
- Your own DNS servers in the hub (for example, domain controllers) must forward to `168.63.129.16` or to the resolver. If not, they cannot see private zones.

**Red flags:**
- Forwarding `privatelink.*` from on-premises.
- Hosts files (local name lists) kept up to date by hand.
- A `privatelink` zone in every spoke.

**Interviewer follow-up:** *Why forward `blob.core.windows.net` and not all of `core.windows.net`?*

**Answer:** Forward only the narrowest public zones where you have private endpoints. If you forward everything, unrelated lookups go through Azure. You also depend more on the resolver, and you can break names that you have not made private. Add zones when services start to use private endpoints.

**Interviewer follow-up:** *How do you test it from on-premises?*

**Answer:** Run `nslookup sthorizonlearnproduks.blob.core.windows.net` on a Milton Keynes machine. You should see the CNAME to `privatelink` and a 10.x address. If you get a public IP, the conditional forwarder or the zone link is wrong. Then test the port with `Test-NetConnection` or `nc`, to prove that the route works too.

---

### Q20. Site-to-site VPN or ExpressRoute for HorizonCloud's link to the Milton Keynes fulfilment centre?

> **The idea:** One option is a tunnel over the internet, and the other is a private line. You trade cost and set-up time for steadiness.

**Short answer:** **Site-to-site VPN** is an encrypted (IPsec) tunnel over the internet. It is quick to set up and cheap. But the delay changes with the internet, and speed is limited by the gateway SKU.

**ExpressRoute** is a private line through a network provider into Microsoft's network. It gives steady delay, more bandwidth and an SLA (promised uptime). But it takes weeks to set up, costs more, and is **not encrypted by default**.

For encryption, use MACsec on ExpressRoute Direct, or IPsec over ExpressRoute. Many companies use **ExpressRoute as the main link with VPN as backup**. Useful newer features:

- **FastPath** (GA in all public regions): data traffic skips the gateway;
- **ExpressRoute Metro** (GA October 2024): two edge sites in one city area;
- **Global Reach**: connects your circuits to each other.

**Full answer:**

**HorizonCloud's month-4 story.** In month 2, the warehouse system at the Milton Keynes warehouse centre talked to Horizon Shop over public HTTPS, with a list of allowed IPs. By month 4, there were more orders, and Shweta asked why order data went over the internet at all.

A site-to-site VPN came first, because it took days, not weeks. Then the nightly stock update began to fill the tunnel, and busy internet made the delay go up and down. Vikram asked for ExpressRoute.

Ritu made ExpressRoute the main path for Milton Keynes and kept the VPN as its backup.

```mermaid
flowchart LR
  WH["Milton Keynes network"] -->|"ExpressRoute primary"| ERGW["ExpressRoute gateway<br/>zone redundant"]
  WH -->|"S2S VPN backup"| VPNGW["VPN gateway<br/>zone redundant"]
  ERGW --> HUB["Hub Virtual Network"]
  VPNGW --> HUB
  HUB --> SP["Spoke VNets"]
```

| | Site-to-site VPN | ExpressRoute |
|---|---|---|
| Path | Internet, encrypted with IPsec | Private line from a provider |
| Time to set up | Hours | Weeks |
| Delay | Changes | Steady and predictable |
| Encryption | Yes | Not by default. MACsec (Direct) or IPsec over it |
| Best for | Small sites, backup, quick start | Copying data, large environments, regulated traffic |

**Configuration points:**

- zone redundant gateway SKUs;
- BGP (the protocol that shares routes) on both paths, so routes switch over by themselves;
- route preference set so ExpressRoute wins (the backup takes over only when ExpressRoute routes are removed);
- test failover by turning off the ExpressRoute connection in a planned maintenance time.

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). To learn how the failover works, read [Azure: VPN as ExpressRoute backup](#az-hub-spoke/h-vpn-as-expressroute-backup-how-the-failover-really-works).

**What great candidates add:**
- FastPath for Private Link traffic is limited GA, and only on ExpressRoute Direct.
- One circuit has two links, but often one provider and one building. ExpressRoute Metro, or two circuits in different peering locations (connection sites), removes that single point of failure.
- Gateways take a long time to create and change. So plan the SKUs and subnets (`GatewaySubnet`) early.

**Red flags:**
- "ExpressRoute is encrypted because it is private."
- One circuit with one provider, called "highly available".
- A VPN backup that nobody has ever tested.

**Interviewer follow-up:** *Shweta requires encryption on the warehouse link while data moves. What are the options on ExpressRoute?*

**Answer:** MACsec on ExpressRoute Direct ports encrypts at layer 2 between your routers and Microsoft's edge. If not, run an IPsec VPN over the ExpressRoute private peering. In both cases, TLS in the application still protects every connection.

**Interviewer follow-up:** *When would you not use ExpressRoute?*

**Answer:** When there is little traffic, some delay is fine, and most of it is HTTPS to public addresses or through Private Link over VPN. Paying for a private line for a few admins is a waste.

---

### Q21. Azure Firewall or NSGs? Why does HorizonCloud need both?

> **The idea:** NSGs filter by address and port near each resource. A central firewall can also filter by server name and log it.

**Short answer:** **NSGs** are free filters on subnets and NICs (network cards). They work at layers 3 and 4, remember connections (stateful), and use IP, port, protocol, service tags and ASGs. **Azure Firewall** is a managed central firewall in the hub.

It works from layer 3 to 7 and can filter outgoing traffic by **FQDN** (full server name). It also has threat intelligence (known bad addresses), central logging and DNAT (forwarding incoming traffic). Its SKUs:

- **Basic:** about 250 Mbps, a fixed 2 instances, threat intelligence only alerts;
- **Standard:** autoscale up to 30 Gbps, FQDN and web categories;
- **Premium:** TLS inspection (opening encrypted traffic), IDPS (attack detection) with over 67,000 signatures, URL filtering, up to 100 Gbps.

Use NSGs to **separate parts inside spokes**. Use the firewall for **traffic between spokes, to on-premises and to the internet**.

**Full answer:**

**HorizonCloud's month-6 story.** Shweta needed proof that Horizon Insights' data workers could reach only approved outside sites (a model store, a package store). NSGs could not say "only `*.pypi.org`", because they filter by IP. The answer was Azure Firewall Standard in the hub.

A UDR (your own route) sends outgoing traffic from the spoke to it. An application rule allows only those FQDNs. This gave her both the control and the log.

```mermaid
flowchart LR
  subgraph Spoke["Spoke VNet"]
    W["Data workers<br/>NSG: allow only from ASG"]
  end
  W -->|"UDR 0.0.0.0/0"| FW["Azure Firewall<br/>Standard, Firewall Policy"]
  FW -->|"allowed FQDNs"| NET["Internet"]
  FW -->|"spoke to spoke"| SP2["Other spokes"]
  FW --> LA["Log Analytics"]
```

| | NSG | Azure Firewall |
|---|---|---|
| Where | Every subnet and NIC | Central, in the hub |
| Layers | 3 and 4 | 3 to 7 |
| FQDN rules | No | Yes (application rules, and FQDNs in network rules through DNS proxy) |
| Threat intelligence and IDPS | No | Threat intelligence (all SKUs). IDPS on Premium |
| Cost | Free | Per hour plus per GB processed |

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). For the firewall in a hub, forced tunnelling (sending all traffic through it) and routing intent, see [Azure: Azure Firewall, the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop).

**What great candidates add:**
- The UDR trap from Tier 1 Q5: private endpoint /32 routes win over `0.0.0.0/0`. So to check endpoint traffic, the UDR must cover at least the VNet range, and network policies must be turned on for the endpoint subnet.
- With Virtual WAN (Azure's managed hub network), **routing intent** sends internet and private traffic through the hub firewall without UDRs made by hand.
- Firewall Policy (with rule collection groups) is the current way to manage rules. A policy can take rules from a parent policy.

**Red flags:**
- "The firewall replaces NSGs."
- An "allow any any" rule collection "for now".
- Buying Premium for TLS inspection and never setting it up.

**Interviewer follow-up:** *Why not check all traffic with Premium TLS inspection?*

**Answer:** TLS inspection needs an intermediate CA (certificate issuer) that every client trusts. It breaks certificate pinning (apps that accept only one certificate). It adds delay and processing cost, and it raises privacy questions for some traffic.

Use it where the risk is high enough, for example web browsing from admin computers. Leave out groups such as banking or health sites.

**Interviewer follow-up:** *A spoke VM can still reach the internet directly after you added the firewall. Why?*

**Answer:** Probably the subnet is not linked to the route table. Or the VM has its own public IP. Or a NAT Gateway on the subnet gives it a direct path. Check **effective routes** on the NIC: the next hop for `0.0.0.0/0` must be the firewall's private IP.

---
## Storage

The word "storage" hides three different wishes. For example, one file must never change. One must look like a normal drive. And one must be very fast.

### Q22. Horizon Shop must keep payment audit records unchangeable for seven years. How does Blob immutability work, and how would you configure it?

> **The idea:** Immutable storage means nobody can change or delete the data until the policy allows. That protects records you must keep.

**Short answer:** Blob **immutable storage** gives you **WORM** (write once, read many). You can create and read data, but you cannot change or delete it until the policy allows. There are two policy types:

- **time-based retention** keeps data unchangeable for a set period;
- a **legal hold** keeps data unchangeable until someone removes the hold.

A policy applies to a whole **container**, or to each **version** of a blob. The version level needs blob versioning, and lets blobs have different keep periods. A time-based policy starts **unlocked**, for testing, so you can change or delete it.

You must **lock** it to meet the rules. After locking, you can make the period longer, but never shorter, and never remove it. For audit records, use:

- a separate storage account;
- version-level WORM with a locked seven-year policy;
- if needed, "allow protected append writes" for append blobs (files you only add to);
- also RBAC, Private Endpoint, and a resource lock so nobody deletes the account.

**Full answer:**

Immutable storage is a **museum glass case** with a time lock. Anyone can look. Nobody can touch until the time ends. Once the manager has locked the timer, not even the manager can shorten it.

**HorizonCloud's month-3 story.** The auditors asked Horizon Shop to prove that an administrator could not change its invoices, payment receipts and payment audit log ([Chapter 3](#azs-storage)). These were in normal containers. Any Storage Blob Data Owner could delete them.

Soft delete helps with mistakes. It does not stop a bad insider who also removes the deleted copies for good (purge). Shweta moved them into WORM containers in the separate account `sthorizonshopinvproduks`, with locked keep policies.

The audit log is only added to. So it gets a policy on the container that allows protected append writes, shown in the commands below.

```mermaid
stateDiagram-v2
  [*] --> Unlocked: Create time based policy
  Unlocked --> Unlocked: Edit or delete while testing
  Unlocked --> Locked: Lock the policy
  Locked --> Locked: Extend retention only
  Locked --> Expired: Retention period ends
  Expired --> [*]: Blob may now be deleted
```

| Choice | Container-level WORM | Version-level WORM |
|---|---|---|
| How fine | All blobs in the container share one policy | Set per blob version, with a default from the container or account |
| Needs versioning | No | Yes |
| Best for | Simple, equal keep periods | Different keep periods, or moving existing data |

| Setting | Why |
|---|---|
| A separate storage account for regulated records | WORM rules stay away from everyday data. |
| A locked time-based policy (7 years) | Unlocked policies do not meet the rules. |
| Legal hold tags when a court case starts | A hold continues after the end date, until someone removes it. |
| Resource lock (`CanNotDelete`) on the account | A locked WORM policy with data already blocks deleting the account. The lock also stops delete attempts by mistake, and the noise they make. |
| Lifecycle rules to Cool or Cold for older records | Immutability does not stop tier changes. |

```bash
az storage container immutability-policy create -g rg-horizon-shop-prod-uks \
  --account-name sthorizonshopinvproduks -c payment-audit --period 2557 --allow-protected-append-writes true
ETAG=$(az storage container immutability-policy show -g rg-horizon-shop-prod-uks \
  --account-name sthorizonshopinvproduks -c payment-audit --query etag -o tsv)
az storage container immutability-policy lock -g rg-horizon-shop-prod-uks \
  --account-name sthorizonshopinvproduks -c payment-audit --if-match "$ETAG"
```

> 🔗 **Deep dive:** [Chapter 3 · Storage accounts and managed disks](#azs-storage). To learn why regulated account books need WORM, see [Finance: risk, fraud, KYC and AML](#fin-compliance).

**What great candidates add:**
- Microsoft has had immutable Blob storage checked against rules such as SEC 17a-4(f). Check the current compliance documents and get approval from your own lawyers.
- A locked policy really cannot be undone. Test keep periods with an unlocked policy first. Never lock a test container with a production-length period.
- The Archive tier works with WORM. But Archive does not support ZRS or GZRS, so check the redundancy (extra copies) you need.

**Red flags:**
- "Soft delete makes it immutable."
- Leaving the policy unlocked and saying it meets the rules.
- Locking a 7-year policy on a container that also holds temporary files.

**Interviewer follow-up:** *Can you delete the storage account if the policy is locked?*

**Answer:** Not while the container holds blobs protected by a locked policy. You would have to wait until the keep period of every blob ends, and then delete the blobs first. That is the purpose. So plan your account layout before you lock anything.

**Interviewer follow-up:** *Why "allow protected append writes"?*

**Answer:** Append blobs used for logs need new blocks added over time. This setting lets you add new data, but you still cannot change or delete what is already written. So a log file can grow under WORM.

---

### Q23. Azure Files, Blob Storage or managed disks: how do you choose for each HorizonCloud workload?

> **The idea:** Ask how the app reaches the data: as a disk, as a shared drive or as files over HTTP.

**Short answer:**

- **Managed disks** are **block storage** (a virtual hard drive) attached to one VM, or shared by a few with shared disks. They hold the VM's operating system and data.
- **Azure Files** is a managed **file share** using **SMB** or **NFS** (file-sharing protocols). Many machines can connect at once, with login by identity. Azure File Sync adds a local cache on your own servers.
- **Blob Storage** is **object storage** (files reached by web address) over HTTPS, at very large scale. It can also use NFS 3.0, or ADLS Gen2 with real folders (hierarchical namespace).

Choose disks for databases and apps on VMs. Choose Files for old apps moved as they are that expect a shared drive. Choose Blob for anything new that stores files, media, backups or a data lake (a big raw data store).

**Full answer:**

A disk is the **hard drive inside your laptop**. Files is the **shared network drive** that everyone connects as `H:`. Blob is a **storage warehouse** that you reach by address, with as many boxes as you like.

**HorizonCloud's month-4 story.** An old report tool, bought and not built in-house, wrote PDFs to `\\server\reports`. Amit tried to rewrite it to use Blob. Ritu stopped him, because HorizonCloud did not own the code.

An Azure Files share, with login by identity, needed only a one-hour change. At the same time, Horizon Learn's videos went to Blob. The finance report SQL Server VM from [Chapter 4](#azs-databases) kept its data on managed disks.

```mermaid
flowchart TB
  Q1{"One VM needs a<br/>block device?"}
  Q2{"Many machines mount<br/>a shared folder?"}
  D["Managed disks"]
  F["Azure Files<br/>SMB or NFS"]
  B["Blob Storage<br/>HTTPS, NFS 3.0, ADLS Gen2"]
  Q1 -->|"Yes"| D
  Q1 -->|"No"| Q2
  Q2 -->|"Yes"| F
  Q2 -->|"No, app uses an API"| B
```

| Need | Best fit | Notes |
|---|---|---|
| SQL Server data files on a VM | Managed disks (Premium SSD v2 or Ultra) | See Q24. |
| Shared drive for a bought app | Azure Files (Premium for low delay) | Login by identity with Entra Kerberos or AD DS. |
| Branch office file server | Azure Files with Azure File Sync | A local cache, with older files kept in the cloud (cloud tiering). |
| Media, backups, logs, data lake | Blob (ADLS Gen2 for analysis) | Tiers, lifecycle, immutability. |
| Many VMs or AKS that need one large shared disk system (SAN) | Elastic SAN (GA, bought in 1 TiB units) | Uses iSCSI. SQL MI next-gen General Purpose also runs on it. |

> 🔗 **Deep dive:** [Chapter 3 · Storage accounts and managed disks](#azs-storage).

**What great candidates add:**
- Azure Files does not support RA-GRS or RA-GZRS. So you cannot read shares from a copy in the second region.
- With Premium Files, you choose a size and pay for it, used or not. Standard is pay for what you use. Check the current billing models before you choose a size.
- Blob with NFS 3.0 or SFTP can replace some file shares at lower cost. But underneath it is object storage: it has no file locking like SMB.

**Red flags:**
- Saving app uploads on a VM's data disk.
- "Azure Files is only Blob with a different name."
- Using storage account keys to connect shares on every server.

**Interviewer follow-up:** *Why not use Blob for the bought report tool?*

**Answer:** The app writes to a UNC path (a network folder address), and we cannot change its code. Blob needs an SDK or REST calls. It also offers NFS, but a Windows app that expects SMB will not use it. Azure Files gives the app the SMB share it expects.

**Interviewer follow-up:** *When would Elastic SAN be better than many managed disks?*

**Answer:** Use it when many VMs or AKS clusters need block storage. You buy one pool of space and speed once, and do not set the size of hundreds of disks one by one. It suits moving on-premises SAN systems together into Azure.

---

### Q24. When would you use Premium SSD v2, and what can't it do?

> **The idea:** This disk lets you set size and speed separately. That helps when you need speed but not more space.

**Short answer:** **Premium SSD v2** is a managed disk where you set **size, IOPS (operations per second) and throughput (data per second) separately**, in small steps. You can change speed without changing size. It suits databases and other data disks with heavy reading and writing.

There, Premium SSD's fixed size and speed steps waste money. Limits to remember:

- it **cannot be an OS disk**;
- it is normally used with **VMs in a zone, in regions that have availability zones**;
- it lacks some features of Premium SSD (for example host caching. Check the current docs).

Use **Premium SSD** for OS disks and work that needs its features. Use **Ultra Disk** for the very lowest delay and highest IOPS.

**Full answer:**

Premium SSD is like **T-shirt sizes**: a bigger size gives you more of everything. Premium SSD v2 is like a **tailor**: chest, length and arms are measured separately.

**HorizonCloud's month-5 story.** The finance report SQL Server VM from [Chapter 4](#azs-databases), `vm-horizon-finrpt01-prod-uks`, needed high IOPS for its log drive, but only 256 GB of space. With Premium SSD, getting that IOPS meant buying a much bigger disk.

Ashok saw that most of the space they paid for was empty. They used a Premium SSD v2 disk of 256 GB, with IOPS and throughput set to what the log needed. It cost less, and they could raise the speed at month-end.

| | Premium SSD | Premium SSD v2 | Ultra Disk |
|---|---|---|---|
| How speed is set | Tied to the size level, with short bursts | Size, IOPS and throughput set separately | Size, IOPS and throughput set separately |
| OS disk | Yes | **No** | No |
| Typical use | OS disks, general data | Databases, analysis, data with heavy reads and writes | The most demanding work, where delay matters most |

```bash
az disk create -g rg-horizon-finance-prod-uks -n disk-horizon-finrpt01-sqllog-prod-uks -l uksouth --zone 1 \
  --sku PremiumV2_LRS --size-gb 256 --disk-iops-read-write 12000 --disk-mbps-read-write 400
az disk update -g rg-horizon-finance-prod-uks -n disk-horizon-finrpt01-sqllog-prod-uks --disk-iops-read-write 20000   # month-end
```

> 🔗 **Deep dive:** [Chapter 3 · Storage accounts and managed disks](#azs-storage).

**What great candidates add:**
- You can change speed while the disk is running, but there is a limit on how often. Check the current docs.
- The disk lives in one zone. So plan high availability at VM level (for example, a SQL Server availability group across zones). Do not expect the disk to move.
- The **VM size** also limits disk speed. A fast disk on a small VM is slowed down at the VM.

**Red flags:**
- "Make the OS disk Premium SSD v2 too."
- Choosing disk size only by space.
- Forgetting the IOPS limit of the VM.

**Interviewer follow-up:** *The disk shows lots of spare IOPS, but the database is still waiting on disk. Why?*

**Answer:** It is probably the VM's own limit for uncached IOPS or throughput. Check the disk limits of the VM size and the metric "VM uncached IOPS consumed percentage". The fix is a bigger VM size, or one made for storage, not a faster disk.

**Interviewer follow-up:** *Why not use Ultra Disk for everything important?*

**Answer:** Ultra is for the strictest delay and IOPS needs, and it costs more. Premium SSD v2 covers most production database disks at lower cost, with the same separate settings.

---

## Databases

"Everything goes to SQL Database," says the candidate.

"And the product that we bought? It starts its own jobs, inside the server," says Vikram.

"Then nearly everything."

### Q25. Azure SQL Database, SQL Managed Instance or SQL Server on a VM: how do you decide?

> **The idea:** The three differ in how much of SQL Server you get and how much you must run yourself.

**Short answer:** **Azure SQL Database** is a fully managed **database** (PaaS, a service Microsoft runs for you). It is the best choice for new apps and anything that does not need features of a whole SQL server (instance).

**SQL Managed Instance** is a managed **instance**. It works almost the same as SQL Server (SQL Agent jobs, queries across databases, CLR code, Service Broker, linked servers). It sits inside your VNet, and suits moving an old system as it is (lift-and-shift).

**SQL Server on a VM** gives you the whole operating system and database engine. Use it for features that neither managed service supports, for certain versions, or for other software on the same machine. Decide by **compatibility first, management work second, cost third**.

**Full answer:**

**HorizonCloud's month-5 story.** After the spring sale, Vikram gave you the list of data tasks ([Chapter 4](#azs-databases)). Horizon Shop was buying a warehouse management product. Its database needs SQL Agent jobs, queries across databases and a CLR assembly (.NET code inside SQL). Amit suggested Azure SQL Database for everything. The check (assessment) said no:

- Managed Instance took the vendor's database as it was;
- the orders database stayed on SQL Database, moved to vCore Hyperscale;
- the finance team's report tool went on a SQL Server VM, because its SSRS reports and SSIS packages must run on the same server as the database.

```mermaid
flowchart TB
  Q1{"Needs OS access, SSRS on the box,<br/>or unsupported features?"}
  Q2{"Needs instance features:<br/>Agent, cross-db, CLR, linked servers?"}
  VM["SQL Server on Virtual Machines"]
  MI["Azure SQL Managed Instance"]
  DB["Azure SQL Database"]
  Q1 -->|"Yes"| VM
  Q1 -->|"No"| Q2
  Q2 -->|"Yes"| MI
  Q2 -->|"No"| DB
```

| | SQL Database | Managed Instance | SQL Server on a VM |
|---|---|---|---|
| Unit | Database (or elastic pool) | Instance | Whole server |
| Compatibility | Most features. No instance-level ones | Almost full | Full |
| Network | Private Endpoint | Inside your VNet (delegated subnet) | Your VNet |
| Patching and high availability | Microsoft | Microsoft | You (with help from the SQL IaaS extension) |
| Recent news | Hyperscale, serverless, optimized locking on | Next-gen General Purpose GA on Elastic SAN | SQL Server 2025 GA |

**The tools for moving data have changed.** Azure Database Migration Service (classic) for SQL Server retired on 15 March 2026. Azure Data Studio and its migration extension retired on 28 February 2026. Microsoft now points to the MSSQL extension for VS Code and the current DMS (Database Migration Service). Check the current docs for the recommended way.

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). Ways to move databases are covered in [Databases: cross-engine and cloud migrations](#db-cloud-migrations).

**What great candidates add:**
- Azure Hybrid Benefit and reservations work with all three. The licence cost often decides between MI and a VM.
- MI's subnet is handed over to it, and its size is set at the start. Plan it like any other big network decision.
- Hyperscale cannot go back to the DTU model. Treat tier changes as one-way unless the docs say otherwise.

**Red flags:**
- "Everything goes to SQL Database", without an assessment.
- Choosing VMs "for control" and then not patching them.
- Forgetting SQL Agent jobs in a plan to move.

**Interviewer follow-up:** *What is the cheapest way to remove queries across databases, so you can use SQL Database later?*

**Answer:** Usually you cannot make it cheap, but you can do it step by step:

- replace joins across databases with API calls or copied read data, one feature at a time;
- join databases that are tightly linked into one;
- move Agent jobs to Elastic Jobs or Functions.

Until then, MI is the right place.

**Interviewer follow-up:** *What does next-gen General Purpose change on Managed Instance?*

**Answer:** It is an upgrade of the General Purpose tier, not a new SKU. Storage runs on Azure Elastic SAN. This gives better storage speed and flexible memory (both GA). Check the current docs for its zone redundancy status before you depend on it.

---

### Q26. Azure Database for PostgreSQL or Cosmos DB for Horizon Insights' new product catalogue service?

> **The idea:** Choose by the shape of the data and how you use it. Linked tables point one way, and worldwide distribution points another.

**Short answer:** Choose **PostgreSQL** (flexible server) when the data is **relational** (linked tables). That means joins, rules on the data, changes to many rows that succeed or fail together, and free-form SQL. The size must also fit one primary server (with read replicas, or elastic clusters for sharding, which splits data over servers). Choose **Cosmos DB** when you need:

- **data spread around the world**;
- reads of one item by key in under 10 milliseconds at any scale;
- writes in several regions;
- or a flexible document model, read by key.

PostgreSQL 18 is GA on flexible server, and PostgreSQL 19 is in preview in some regions. The product catalogue has categories, variants, prices and search filters. It is relational, so use PostgreSQL.

**Full answer:**

**HorizonCloud's month-9 story.** Nisha's team wanted Cosmos DB for the catalogue because "it scales". Vikram asked about the queries. They were joins and filters across categories, brands and price ranges.

The business also wanted free-form reports. Cosmos DB would have needed extra copies of data and queries across partitions. PostgreSQL flexible server, General Purpose, with PgBouncer (a connection pooler) and read replicas, fitted this shape.

Cosmos DB stayed where [Chapter 4](#azs-databases) put it. It holds each learner's activity events and chat history for the Insights assistant, written in both UK South and West Europe.

```mermaid
quadrantChart
  title Catalogue workload fit
  x-axis Key-based access --> Relational queries
  y-axis Single region --> Global multi-write
  quadrant-1 Distributed SQL or redesign
  quadrant-2 Cosmos DB
  quadrant-3 Either, choose by team skill
  quadrant-4 PostgreSQL
  Product catalogue: [0.82, 0.22]
  Learner activity and chat: [0.15, 0.55]
  Shopping basket: [0.25, 0.45]
  Finance reporting: [0.90, 0.10]
```

| Area | PostgreSQL flexible server | Cosmos DB for NoSQL |
|---|---|---|
| Model | Relational, SQL | JSON documents, split into partitions |
| Transactions | Full ACID (safe, all or nothing) across tables | Only inside one logical partition |
| Scale | Bigger server, read replicas, elastic clusters | More partitions, around the world |
| Pooling | Built-in PgBouncer on port 6432 (General Purpose and Memory Optimized) | Not needed |
| Vector search | pgvector and pg_diskann | DiskANN, GA |
| Versions and tiers | PostgreSQL 18 GA. 19 preview (some regions) | Used through an API, no versions |

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). For pooling and partitioning in PostgreSQL, read [Databases: PostgreSQL indexes, partitioning and pooling](#db-postgres-scale).

**What great candidates add:**
- With PostgreSQL 18 on flexible server, you cannot set `io_method = io_uring`.
- PostgreSQL 13 and older are in extended support on flexible server. PostgreSQL 14 left community support in November 2026, so plan upgrades.
- Cosmos DB's cost grows with the RUs of each operation. A relational workload forced into it usually costs more and is harder to query.

**Red flags:**
- "NoSQL scales, SQL does not."
- No connection pooling for a PostgreSQL app with many instances.
- Choosing a preview major version for production.

**Interviewer follow-up:** *The catalogue grows too big for one PostgreSQL primary. What then?*

**Answer:** First, use read replicas and caching for heavy reading. If writes or size become too big for one server, use elastic clusters (managed Citus). They shard by row or by schema, and can rebalance while running.

Choose the distribution column (the column that decides the shard) carefully. It is usually the tenant or catalogue partition.

**Interviewer follow-up:** *Why use PgBouncer's transaction pooling?*

**Answer:** PostgreSQL starts one process for each connection. So thousands of app connections waste memory. Transaction pooling shares a small set of server connections between many clients.

The problem is that features tied to one session do not carry over between transactions. Examples are some prepared statements, advisory locks held across transactions, and `SET` without `LOCAL`.

---

### Q27. Azure Cache for Redis is retiring. How would you plan HorizonCloud's migration to Azure Managed Redis?

> **The idea:** A retirement gives you a deadline. Learn the dates, choose a new tier, then plan the move and a way back.

**Short answer:** Know the dates. **Enterprise and Enterprise Flash retire on 31 March 2027** (turned off from 1 April 2027). **Basic, Standard and Premium retire on 30 September 2028** (turned off from 1 October 2028).

Move to **Azure Managed Redis**. Choose a tier by the ratio of memory to vCPU: Memory Optimized 8:1, Balanced 4:1, Compute Optimized 2:1, or Flash Optimized, which has **no vector search**. The plan is:

1. List every cache and the features it uses.
2. Match each one to an Azure Managed Redis (AMR) tier and size.
3. Change client settings (address, port, clustering behaviour, login).
4. Switch over with the safest method for the data in each cache. Use a **cold start** (start empty) for pure caches. Use **dual-write** (write to both) or **export and import** for data you cannot easily build again.

**Full answer:**

**HorizonCloud's month-5 story.** Ritu sent on the retirement notice ([Chapter 4](#azs-databases)). Ashok's list showed five caches. Three were Premium, one per product, which Amit had created in month 1 for sessions and the product catalogue.

Two were Standard caches for development. None was on Enterprise, so nothing had to move before 2028. Ritu moved anyway.

Nisha needed a semantic cache (a cache that matches by meaning) with vector search for the Insights assistant. Building it on a service that is retiring would have meant moving twice. Azure Managed Redis became the standard in month 5.

The three Premium caches moved to one shared cache in month 6, and the semantic cache went live in month 7.

```mermaid
flowchart TB
  INV["1 · Inventory<br/>tier, size, modules, clients, data value"] --> MAP["2 · Map to an Azure Managed Redis tier<br/>and size from real metrics"]
  MAP --> CLI["3 · Client changes<br/>endpoint, port, cluster mode, Entra auth"]
  CLI --> STR{"4 · Can the data be<br/>rebuilt from source?"}
  STR -->|"Yes"| COLD["Cold start<br/>switch config, let it warm"]
  STR -->|"No"| DUAL["Dual-write or export and import"]
  COLD --> VAL["5 · Validate hit rate, latency, errors"]
  DUAL --> VAL
  VAL --> DEL["6 · Delete the old cache"]
```

| Old cache | Use | Target | Method |
|---|---|---|---|
| Three Premium caches, one per product | Sessions and product catalogue | One shared Balanced cache, HA, `amr-horizon-cache-prod-uks` | Catalogue: cold start in a quiet hour. Sessions: dual-write for one session lifetime, or accept that users log in once more |
| None (new) | Semantic cache for the AI assistant | Balanced or Memory Optimized with RediSearch, **not** Flash, `amr-horizon-semcache-prod-weu` | Built new, nothing to move |
| Two Standard dev caches | Development and test | Smallest suitable tier, HA off | Create again |

**Client changes to check (check the current docs for each):**

- The server name and **port** are different from Azure Cache for Redis.
- The **clustering policy** changes how clients connect. Some policies need a client that understands clusters. Others show a single address.
- Prefer **Entra ID login** with managed identity, not access keys.
- Modules: RediSearch (used for vector search and the APIM semantic cache) is not available on Flash Optimized.

> **Watch out!** A short note on Microsoft Learn suggests that existing customers may not be able to create new caches from 1 October 2026. This is not confirmed. Do not make a plan that needs new Azure Cache for Redis instances as a middle step.

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). Tier 1 [Q16](#azs-interview-tier1) covers Azure Managed Redis tiers.

**What great candidates add:**
- Choose the size from **measured** numbers: memory used, operations per second, connected clients, and server load at peak, plus spare room.
- Plan a way back (rollback): keep the old cache running, read-only, until the new one has been stable through a busy peak.
- Use this chance to fix old design problems. These include key names, TTLs (how long items live) and eviction policy (what to remove when full). Also fix protection against a stampede (many requests hitting the database at once).

**Red flags:**
- "It is the same Redis, only change the connection string."
- Moving the AI semantic cache to Flash Optimized to save money.
- Waiting until 2028 to move every cache, including Enterprise ones.

**Interviewer follow-up:** *How do you move session data without logging every shopper out?*

**Answer:** Use dual-write. The app writes sessions to both caches and reads from the old one. After one full session lifetime (for example 30 minutes), every active session is also in the new cache. Then change reads to the new cache, watch for errors, and stop writing to the old one.

**Interviewer follow-up:** *Why not just export an RDB file (a Redis snapshot) and import it?*

**Answer:** That works for some tier pairs, and it is fine for data that changes slowly. But writes made after the export are lost, unless you pause the app. For live data that changes fast, dual-write leaves no gap.

Check the current docs to see which import and export paths are supported between the two services.

---
## Integration

Listen to the verb. For example, "send this order" and "this order was sent" sound nearly the same. The first one is work that must not get lost. The second one is only news.

### Q28. Service Bus, Event Grid or Event Hubs: how do you choose, and where does each fit at HorizonCloud?

> **The idea:** Ask what the message is. A command, a notice and a stream of data each need a different service.

**Short answer:** They solve different problems.

- **Service Bus** carries **commands and business messages** that must be processed. It has queues, topics, sessions, dead-lettering and transactions.
- **Event Grid** sends **single events** ("a blob was created", "an order shipped") to many subscribers. It pushes them and can filter them. Its **Standard** tier (namespaces) adds pull delivery and an **MQTT broker** (a message server for small devices, v3.1.1 and v5.0). **Basic** covers custom and system topics with push.
- **Event Hubs** takes in **streams** of telemetry (monitoring and usage data) at high volume. It stores them in partitions, which consumers read and read again at their own speed. It has a Kafka endpoint on Standard and above.

A simple rule: **"do this"** goes to Service Bus, **"this happened"** goes to Event Grid, and **"here is a very large flow of data"** goes to Event Hubs.

**Full answer:**

Service Bus is **signed post** (someone must sign for it). Event Grid is a **news alert** sent to everyone who subscribed. Event Hubs is a **security camera recorder**: everything is recorded, and anyone can go back and watch from any point.

**HorizonCloud's month-6 story.** Months before, Amit had connected order handling through an Event Grid custom topic, because it was the first thing in the portal that said "events". Each new order went to a webhook (web address) of the warehouse service.

During warehouse maintenance on a long weekend, Event Grid stopped retrying. No dead-letter store had been set up, and 41 orders disappeared ([Chapter 5](#azs-integration)). "Fulfil this order" is a command that must be processed once.

So it moved to a Service Bus queue. Event Grid still tells the email and analytics services "order shipped". Event Hubs takes in the clickstream (users' clicks) of Horizon Insights.

```mermaid
flowchart LR
  CO["Checkout"] -->|"command"| SB["Service Bus<br/>orders queue"]
  SB --> PAY["Warehouse service"]
  PAY -->|"event"| EG["Event Grid<br/>order events"]
  EG --> EM["Email service"]
  EG --> AN["Analytics"]
  PL["Horizon Shop web"] -->|"clickstream"| EH["Event Hubs<br/>clickstream"]
  EH --> SA["Stream processing"]
  EH --> CAP["Capture to Storage Account"]
```

| | Service Bus | Event Grid | Event Hubs |
|---|---|---|---|
| What a message means | A command or business message | One fact | A stream of facts |
| Delivery | Pull, peek-lock | Push (Basic and Standard), pull (Standard namespaces) | Pull by partition and offset (position) |
| Order | Sessions | No | Inside each partition |
| Read again | No (once completed) | No | Yes, within the retention (keep) period |
| Dead-lettering | Built in | To a storage container | Does not apply |
| Tiers | Basic, Standard, Premium | Basic, Standard | Basic, Standard, Premium, Dedicated |

> 🔗 **Deep dive:** [Chapter 5 · Messaging, events, APIs and workflows](#azs-integration). To learn how to choose between message services, read [Messaging: three products, three promises](#messaging-choosing/h-three-products-three-promises).

**What great candidates add:**
- Event Hubs Basic has no Kafka endpoint. Kafka clients need Standard, Premium or Dedicated.
- With Event Hubs Standard, you can set up to 40 throughput units (units of capacity) yourself. Above that, use Premium processing units or Dedicated capacity units.
- A common pair is **Event Grid to notify plus Service Bus to do the work**. Event Grid puts "blob created" into a Service Bus queue. That gives you dead-lettering and controlled reading.

**Red flags:**
- Using Event Grid for commands that must be processed.
- Using Event Hubs as a work queue where each message is confirmed one by one.
- "Event Hubs and Kafka are completely different, so we cannot move."

**Interviewer follow-up:** *When is Event Grid's MQTT broker the right answer?*

**Answer:** Use it when many devices or clients send and receive over MQTT, such as warehouse scanners or IoT sensors. Also, you want a managed server that can pass messages on to Azure services. It needs the Standard tier (namespaces).

**Interviewer follow-up:** *A reader of Event Hubs is one day behind. What happens to the data?*

**Answer:** Nothing, as long as the delay (lag) stays inside the retention period. The data is still there to read from the saved position. If the lag is longer than the retention period, the oldest events are lost.

Set an alert on consumer lag, and turn on Capture (automatic copy to storage) if you need a permanent copy.

---

"Developer is the cheapest tier," says Amit.

"And what does it promise us?" asks Ritu.

"Nothing."

"And what did we promise the partner?"

### Q29. Which API Management tier would you choose for HorizonCloud, and what changed with the v2 tiers?

> **The idea:** An API gateway tier decides your features, scale and network options. The newer tiers work differently from the classic ones.

**Short answer:** APIM (API Management, a gateway in front of your APIs) has two groups of tiers. **Classic tiers** are Consumption, Developer, Basic, Standard and Premium. **v2 tiers** are Basic v2, Standard v2 and Premium v2. All are GA. **Premium v2** became GA in **November 2025** and is in 35 regions as of November 2026. v2 tiers deploy faster and scale faster.

**Basic v2 and Standard v2 scale to 10 units, and Premium v2 to 30.** Usually the need for network isolation and several regions decides the tier:

- **Standard v2** for most production APIs that need outgoing VNet integration;
- **Premium v2** for full network isolation, more scale and enterprise features;
- **Developer** only for work outside production (no SLA).

For AI traffic, most tiers have the **AI gateway policies** (rules that run in the gateway): `llm-token-limit`, `llm-emit-token-metric`, semantic caching and `llm-content-safety`. A token is a small piece of text that AI models count. `llm-token-limit` is not on Consumption. Support for the Anthropic Messages API is on v2 tiers only.

**Full answer:**

**HorizonCloud's month-6 story.** Two things happened in the same week. A marketplace partner wanted to sell Horizon Learn courses through its own app. And the AI assistant's token bill doubled, and nobody could say which team caused it ([Chapter 5](#azs-integration)).

Both needed a gateway. Amit first suggested the Developer tier, because it was the cheapest. But Developer has no SLA.

Every backend behind the gateway is private. So Ritu chose **Premium v2 with VNet injection** (the gateway sits inside your network) for production, `apim-horizon-prod-uks`. She kept Developer for testing policies.

```mermaid
flowchart LR
  P["Partners and apps"] --> AFD["Azure Front Door"]
  AFD --> APIM["API Management<br/>Premium v2, VNet injected"]
  APIM -->|"private"| BE1["Azure Container Apps<br/>Horizon Learn partner API"]
  APIM -->|"llm-token-limit,<br/>semantic cache"| AOAI["Microsoft Foundry<br/>model deployments"]
  APIM --> AMR["Azure Managed Redis<br/>semantic cache"]
  APIM --> AI["Application Insights"]
```

| Need | Tier |
|---|---|
| Testing and writing policies | Developer (no SLA) |
| A small, public API with little traffic | Basic v2 or Consumption |
| Production APIs that only need outgoing VNet integration to reach private backends | Standard v2 |
| Full isolation (VNet injection), high scale, several regions | Premium v2 (or classic Premium where you still need its features). HorizonCloud chose this, because its private-by-default standard keeps the gateway itself off the internet |

**Configuration points:**

- managed identity to call backends and Key Vault;
- `validate-jwt` (check the login token) on every API;
- rate limits counted by a checked value from the token (claim);
- backend pools with circuit breakers (stop calling a failing backend) for model addresses (up to 30 backends per pool, not on Consumption);
- logging to Application Insights with sampling.

> 🔗 **Deep dive:** [Chapter 5 · Messaging, events, APIs and workflows](#azs-integration). For gateway patterns, read [Services: gateways, APIs and discovery](#services-gateways). For AI gateway policies, read [LLMOps: AI FinOps and semantic caching](#llmops-finops).

**What great candidates add:**
- Networking in v2 is different from classic. In the current docs, check whether you need **VNet integration** (outgoing calls to private backends) or **VNet injection** (the gateway inside your network), and which tier has it.
- `llm-token-limit` returns 429 when the tokens per minute are used up, and 403 when a quota is used up. Each gateway counts separately.
- The semantic cache needs Azure Managed Redis (not Flash) or another cache that works with RediSearch.

**Red flags:**
- Developer tier in production.
- Choosing a tier without checking how its networking works.
- Passing API keys for Foundry models through the gateway, and not using managed identity.

**Interviewer follow-up:** *How would APIM share load between two model deployments in different regions?*

**Answer:** Use a backend pool with priority or weights. The West Europe Foundry deployment ([Chapter 9](#azs-ai)) has priority 1, and the backup region's deployment has priority 2. A circuit breaker on 429s respects the `Retry-After` header. Lower-priority backends get traffic only when the higher-priority ones have been cut off.

**Interviewer follow-up:** *Why is a token limit at the gateway better than one in each app?*

**Answer:** One place controls the budget for each team or tenant across every app, using the same key. It also records token numbers, so you can charge each team. Limits inside each app slowly become different, and no app can see the total use.

---

"The signature takes three days," says the candidate. "So my code asks once a minute."

"That's 4,320 questions," says Ashok.

"And 4,319 times, the answer is: not yet."

### Q30. Logic Apps or Azure Functions for HorizonCloud's supplier onboarding workflow?

> **The idea:** One is mostly linking ready-made connectors, and the other is writing code. Choose by what the workflow really does.

**Short answer:** **Logic Apps** is a **low-code workflow** service (you build steps visually, with little code). It has hundreds of managed **connectors** (ready links to Office 365, SAP, Salesforce, SFTP and many more), a visual designer, built-in retries and run history.

**Functions** is **code**: you write the logic, with full control, unit tests and any library. Choose Logic Apps when the work is mostly **linking connectors** and business users gain from seeing the flow. Choose Functions (or Durable Functions) when the work is mostly **your own logic**, heavy calculation, or speed matters. Logic Apps has two plans:

- **Consumption:** shared (multitenant), one workflow per resource, pay per action;
- **Standard:** your own (single tenant), many workflows, VNet integration, can run on ASEv3 or hybrid.

**Agent workflows**, which call AI models, are available. They are in preview in Consumption. In Standard they use Azure OpenAI or a Foundry project (the Foundry option is in preview).

**Full answer:**

**HorizonCloud's month-7 story.** Adding a new supplier meant many steps. Receive a form, and create a record in the ERP (the company's main business system). Send an agreement to sign online (like DocuSign) and wait days for the signature. Create the supplier in the finance system, and email the buyer.

Amit wrote it as a Function with loops that kept checking, and its own retry code. It lost its progress every time it was deployed again. The same flow in Logic Apps Standard was mostly connectors, with one Function for the special risk score step.

```mermaid
flowchart LR
  F["Form submitted"] --> LA["Logic Apps Standard<br/>supplier onboarding"]
  LA --> ERP["ERP connector"]
  LA --> SIGN["E-signature connector<br/>wait for callback"]
  LA --> FN["Azure Functions<br/>risk score"]
  LA --> FIN["Finance system connector"]
  LA --> MAIL["Office 365 connector<br/>notify buyer"]
```

| | Logic Apps | Functions |
|---|---|---|
| How you build it | Designer and JSON definition | Code |
| Strength | Connectors, long waits, run history | Your own logic, speed, testing |
| Long-running work | Built in (workflows can wait for days) | Durable Functions |
| Hosting | Consumption or Standard | Flex Consumption, Premium, Dedicated, Container Apps |

> 🔗 **Deep dive:** [Chapter 5 · Messaging, events, APIs and workflows](#azs-integration).

**What great candidates add:**
- Logic Apps Standard runs on the Functions engine (runtime). So you can mix stateful and stateless workflows (with or without saved progress) and deploy them through the same CI/CD (automatic build and release).
- Consumption suits small workflows that run now and then. Standard suits many workflows, private networking or a cost you can predict.
- Agent workflows are promising. But keep a human approval step for actions that involve money.

**Red flags:**
- Writing loops that keep checking in a plain Function, to wait for days.
- Logic Apps with 200 steps, full of code inside steps that nobody can test.
- Consumption Logic Apps when you need a private network.

**Interviewer follow-up:** *When would you choose Durable Functions and not Logic Apps?*

**Answer:** When the workflow is mostly code and developers own it, with unit tests and code review. Examples are running thousands of items in parallel, complex undo steps, or heavy calculation. Logic Apps wins when connectors matter most, and business users need to see the flow.

**Interviewer follow-up:** *How do you deploy Logic Apps Standard safely?*

**Answer:** Treat it as code. Keep workflow definitions in Git, with parameters and connections for each environment. Deploy through a pipeline to a slot or a staging app. Use managed identity for connections where it is supported.

---

## Data platforms

A message is one order. A data pipeline is last night's 200,000 orders, all at once. So the questions change, too: who starts the copy, who sees that it failed, and what happens if it runs twice?

### Q31. Azure Data Factory or Fabric Data Factory for Horizon Insights' new pipelines?

> **The idea:** A tool can be supported and still not be the best place for new work. Separate new pipelines from the ones you already run.

**Short answer:** **ADF (Azure Data Factory, a tool that moves and prepares data) is still supported** and has no retirement date. But Microsoft calls **Fabric Data Factory** the next generation and recommends it for **new** work. Fabric Data Factory includes:

- pipelines (no publish step and no datasets; **connections** replace linked services);
- **Dataflow Gen2**;
- **Copy job** (with CDC, copying only changes, and SCD Type 2, keeping history; GA September 2026);
- **Apache Airflow job**, **dbt job** and **mirroring** (a live copy).

About 90% of ADF activities exist in Fabric. **SSIS has no Fabric equivalent yet**. The self-hosted IR (your own integration runtime) becomes the **on-premises data gateway**.

The ADF managed VNet is closest to the **VNet data gateway**. Horizon Insights already uses Fabric for analysis, so use **Fabric Data Factory**. Existing ADF pipelines stay on ADF until there is a reason to move them.

Use the "mount ADF in Fabric" option and the migration tools.

**Full answer:**

**HorizonCloud's month-6 story.** Amit's data factory, `adf-horizon-supply-prod-uks`, had loaded the supplier price files since month 3 ([Chapter 8](#azs-data)). Then the finance team asked for a nightly data export from the ERP, and the new Horizon Insights work was planned in Fabric.

Two such tools would mean two sets of connections, two sets of monitoring and two skill sets. The decision:

- new pipelines go in Fabric Data Factory;
- the first one is the ERP export, as a Copy job that takes only new changes, through an on-premises data gateway;
- the existing ADF pipelines are mounted in Fabric so people can see them, and are moved in groups (waves), starting with simple copy pipelines.

Shop orders need no pipeline at all. They reach OneLake (Fabric's central data store) through mirroring ([Chapter 8](#azs-data)).

```mermaid
flowchart LR
  subgraph Sources
    SQL["Azure SQL Database"]
    ONP["On-premises ERP"]
  end
  ONP --> GW["On-premises data gateway"]
  GW --> FDF["Fabric Data Factory<br/>Copy job and pipelines"]
  SQL -->|"mirroring"| OL["OneLake lakehouse"]
  FDF --> OL
  ADF["Azure Data Factory<br/>existing pipelines"] -.->|"mounted, migrate in waves"| FDF
```

| ADF concept | Fabric Data Factory |
|---|---|
| Linked services and datasets | Connections (no datasets) |
| Self-hosted IR | On-premises data gateway |
| Managed VNet | VNet data gateway (closest match) |
| Global parameters | Variable libraries |
| Change Data Capture items | Copy job |
| Mapping Data Flows | Dataflow Gen2 "MDF transforms", through the upgrade path |
| Managed Airflow | Apache Airflow job |
| SSIS | No equivalent yet |

> 🔗 **Deep dive:** [Chapter 8 · Data platforms and analytics](#azs-data). To learn how to choose a tool that runs pipelines (orchestrator), read [Data Engineering: Azure Data Factory and choosing an orchestrator](#de-adf-orchestration).

**What great candidates add:**
- ADF's Workflow Orchestration Manager (managed Airflow) has not accepted new instances since 1 January 2026. The Fabric Apache Airflow job replaces it. But when this was written, its docs listed only Airflow 2.10.5, so check Airflow 3 support.
- ADF Memory Optimized data flows retire on 1 April 2027. Move them to General Purpose.
- For Fabric's managed private endpoints for Data Factory, the comparison page said "to be determined". Check your private network needs before you move sensitive pipelines.

**Red flags:**
- "ADF is retired, so we must move everything now."
- Moving SSIS packages to Fabric with no plan for them.
- Building new pipelines on ADF when the rest of the platform is on Fabric.

**Interviewer follow-up:** *What stays on ADF?*

**Answer:** SSIS work (on the Azure-SSIS IR), pipelines that depend on private endpoints of the ADF managed VNet, and anything stable that gains little from moving. Move when there is a real benefit, not only because Fabric exists.

**Interviewer follow-up:** *How would you load changed rows from Azure SQL every 15 minutes in Fabric?*

**Answer:** Use a Copy job in incremental mode (only changes), using CDC or a watermark column (a column that shows what is new). It writes into the lakehouse with merge (or SCD Type 2 if you need history). Run it every 15 minutes, through a gateway if the source is private.

---

## Security and governance

"Shoppers are our guests," says the candidate. "So I invite them as guests."

"Then they're in our staff search," says Shweta. "All 40,000."

### Q32. Microsoft Entra ID or Entra External ID for HorizonCloud's staff, shoppers and suppliers?

> **The idea:** Staff and customers are different kinds of users. Keep them in separate directories.

**Short answer:**

- **Microsoft Entra ID (workforce tenant)**, Microsoft's login service for your organisation, is for **staff** and the apps they use. It has Conditional Access (login rules), PIM (temporary admin rights) and device compliance (checks on the device).
- **Entra External ID** in an **external tenant** (a separate directory) is for **customers**. Shoppers and learners sign up with email, social accounts or passkeys (login without a password), with your own look and sign-up steps.
- **B2B collaboration** in the workforce tenant is for **partners and suppliers** who need internal apps with their own company logins.

**Azure AD B2C** stopped being sold to new customers on 1 May 2025. It is supported until at least May 2030, with no new features. So new customer logins go to External ID.

**Full answer:**

**HorizonCloud's month-6 story.** In month 2, Amit followed an old Azure AD B2C guide and found that he could not create a new B2C tenant. To avoid delaying the launch, he built his own table of usernames and passwords in Azure SQL.

The portal's other easy choice, inviting shoppers as guests into the staff tenant, would have been worse. Customers would appear in staff people search, and login rules written for employees would apply to them. In month 6, the insurer sent a list of security questions ([Chapter 6](#azs-security)).

By then HorizonCloud was responsible for password resets, account locks and breach response for 40,000 shoppers. Shweta moved shoppers and learners to an External ID external tenant. Suppliers stayed as B2B guests in the workforce tenant.

```mermaid
flowchart TB
  subgraph WF["Workforce tenant, Microsoft Entra ID"]
    STAFF["Staff"]
    SUP["Suppliers as B2B guests"]
    INT["Internal apps and Azure portal"]
  end
  subgraph EXT["External tenant, Entra External ID"]
    SHOP["Shoppers and learners"]
    APPS["Horizon Shop and Horizon Learn"]
  end
  STAFF --> INT
  SUP --> INT
  SHOP --> APPS
```

| Audience | Where | Why |
|---|---|---|
| Staff | Workforce tenant | Conditional Access, PIM, device compliance. |
| Suppliers and partners | B2B guests in the workforce tenant | They use their own organisation's login. You can review their access. |
| Shoppers and learners | External tenant | They sign up by themselves, with your branding, at large scale, kept apart from staff. |

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). For how the login protocols work, read [Security: Entra ID, External ID and authorisation](#sec-entra-authz).

**What great candidates add:**
- External ID also offers **native authentication**, where the app shows its own screens for the supported login methods. It gives up some protections of browser-based login, so choose it on purpose.
- Two tenants means separate Conditional Access, separate admin roles and separate audit logs. This is good separation.
- Existing B2C tenants still work, so you can plan the move and do not need to rush.

**Red flags:**
- Customers as guests in the workforce tenant.
- Starting a new B2C tenant in 2026.
- One app registration shared between both tenants.

**Interviewer follow-up:** *A supplier must upload invoices to a Horizon Shop portal that staff use. B2B or External ID?*

**Answer:** B2B in the workforce tenant. The supplier is a business partner using an internal app. B2B lets them sign in with their own company login, under your access reviews and Conditional Access.

**Interviewer follow-up:** *What does the external tenant give you that B2C did not?*

**Answer:** It is the current platform that Microsoft keeps improving. You get the Entra admin screens, newer login methods and features, and it fits with the rest of Entra. B2C gets no new features.

---

### Q33. Which Microsoft Defender for Cloud plans would you turn on for HorizonCloud, and why not all of them?

> **The idea:** Free checks cover the basics everywhere. Paid plans are worth it where you have valuable things to protect.

**Short answer:** Defender for Cloud (Microsoft's cloud security service) has two layers.

**Posture management** (how well you are set up):

- **Foundational CSPM** (free): a secure score and advice;
- **Defender CSPM** (paid): attack path analysis (how an attacker could get through), a security explorer and scanning with no agent installed. It also covers data and AI posture, and CIEM (checking who has too many rights). CIEM replaced the retired Entra Permissions Management.

**Workload protection plans** (watching for attacks):

- Defender for **Servers** (Plan 1 and Plan 2), **Containers**, **AI Services** (billed per 1K tokens);
- **Storage** (with malware scanning), **Databases**, **APIs**, **App Service** and **Key Vault**.

Turn on a plan where you have that kind of workload, and where its alerts would change what you do. For HorizonCloud: Defender CSPM, Servers Plan 2 on the warehouse VMs, Containers, and Storage with malware scanning on upload accounts. Also Databases, Key Vault, and AI Services for the assistant.

**Full answer:**

**HorizonCloud's month-6 story.** When the insurer's questions arrived ([Chapter 6](#azs-security)), Defender for Cloud was still on the free tier and nobody read its alerts. Shweta first turned on every plan in every subscription. The first bill surprised Ashok.

Defender for Servers covered dozens of short-lived development VMs, and malware scanning ran on internal log accounts. So they chose plans for each type of workload, turned on through Azure Policy at management group level. Development subscriptions get a lighter set.

| Plan | Turn on when | HorizonCloud choice |
|---|---|---|
| Defender CSPM | You need attack paths and data or AI posture | Yes, production subscriptions |
| Servers Plan 1 or 2 | You run VMs | Plan 2 on production VMs |
| Containers | You run AKS, ACA or container registries | Yes |
| Storage | Accounts receive uploads you cannot trust | Yes, malware scanning on upload accounts |
| Databases | SQL, PostgreSQL, Cosmos DB | Yes |
| AI Services | You run model deployments | Yes, for Horizon Insights |
| APIs | APIs behind APIM | Plan sized by the number of APIs |

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). For threats special to AI, see [LLMOps: guardrails and red teaming](#llmops-guardrails).

**What great candidates add:**
- Turn on plans with **Azure Policy** (or the built-in set of policies). Then new subscriptions do not miss protection without anyone noticing.
- Defender alerts help only if someone reads them. Send them to Sentinel (Microsoft's security monitoring tool) or your incident process.
- Entra Permissions Management retired on 1 November 2025. Its CIEM features moved into Defender for Cloud.

**Red flags:**
- "Our secure score is 90%, so we are secure."
- Every plan everywhere, with no person responsible for the alerts.
- No malware scanning on accounts that receive customer uploads.

**Interviewer follow-up:** *Why does malware scanning matter for Horizon Learn's upload account?*

**Answer:** Teachers upload files that students download. A harmful file would spread through HorizonCloud's own web address. Scanning at upload marks the file or isolates it (quarantine) before anyone downloads it.

**Interviewer follow-up:** *What does Defender for AI Services detect?*

**Answer:** Attacks on model deployments. Examples are jailbreak attempts (tricking the model to break its rules), prompt injection (hidden instructions), leaks of sensitive data and unusual use. They appear as security alerts. It adds to the guardrails (safety checks) in the app but does not replace them. Check the current docs for the full list.

---

### Q34. What changed with Microsoft Purview in late 2026, and what should HorizonCloud do?

> **The idea:** One part of Purview is retiring, not the whole product. Work out which parts you use.

**Short answer:** On **12 November 2026**, Microsoft announced that **Purview data governance** will retire. Data governance means managing what data you have, who owns it and its quality. The retiring parts are **Unified Catalog, Data Map, Workflows and classic Azure Purview governance**.

End of support is **12 November 2027**. No new governance accounts can be created, and the existing features only get basic fixes (maintenance mode). Governance and finding data move to the **Fabric OneLake catalog**.

**Purview data security and compliance are not affected**: sensitivity labels, DLP (stopping data leaks), information protection, audit and **DSPM for AI** (checking data risks in AI use) continue. HorizonCloud should stop building on the governance features.

It should plan its catalog and lineage (where data comes from) on the OneLake catalog, and keep investing in labels, DLP and DSPM for AI.

**Full answer:**

**HorizonCloud's month-6 story.** Since month 4, Nisha had been setting up Purview Unified Catalog for Horizon Insights. It had governance domains, data products and data quality rules across the lakehouse and Azure SQL. In month 6, on 12 November 2026, the retirement was announced ([Chapter 6](#azs-security)).

The work was not wasted. The word list (glossary), the owners and the data classification decisions move across. But the tool changed.

```mermaid
timeline
  title Purview governance retirement
  2026-11-12 : Retirement announced
             : No new governance accounts
  Month 7 to month 12 : Inventory catalog, lineage and quality use
                       : Pilot the Fabric OneLake catalog
  2027-11-12 : End of support for Unified Catalog and Data Map
```

| Purview area | Status | HorizonCloud action |
|---|---|---|
| Unified Catalog, Data Map, Workflows | Retiring, end of support 12 November 2027 | No new investment. Plan the move to the OneLake catalog |
| Data quality in Unified Catalog | Part of the governance features that are retiring | Build the rules again in Fabric or Databricks quality tools |
| Sensitivity labels, DLP, audit | Not affected | Keep and extend |
| DSPM for AI | Not affected. A unified DSPM is in preview | Use it to watch what data the AI assistant can expose |

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). Fabric and its OneLake catalog are in [Chapter 8 · Data platforms and analytics](#azs-data). For AI governance, see [LLMOps: AI governance and compliance](#llmops-governance).

**What great candidates add:**
- Lineage from sources outside Fabric (for example, lineage found by scanning Databricks or Snowflake) needs a new place. Check what the OneLake catalog covers before you commit.
- Purview names have changed before. "AI Hub" became "DSPM for AI" at GA, and a new unified DSPM calls the older screens "classic". Read the current docs, not last year's slides.
- Governance is a way of working (owners, glossary, quality rules), not a product. The way of working stays when the tool changes.

**Red flags:**
- "Purview is retiring, so labels and DLP are going too."
- Starting a new Unified Catalog rollout in 2027.
- No list of what now depends on Data Map scans.

**Interviewer follow-up:** *What is the first thing you would do this week?*

**Answer:** Make a list. Which Purview governance features are in use (scans, lineage, glossary, data quality, access policies)? Who depends on them? Which data sources are outside Fabric? This shows what the OneLake catalog must cover and what needs another tool.

**Interviewer follow-up:** *Does this change the controls on the Horizon Insights AI assistant?*

**Answer:** No. Sensitivity labels, DLP and DSPM for AI belong to Purview's security and compliance part, which is not retiring. Those controls keep working.

---
## Operations

Before you choose a tool, ask who will look at it. For example, two teams show the same number in two tools, and the numbers differ. Now they have a meeting, and nobody repairs anything.

### Q35. Azure Managed Grafana or Azure Workbooks for HorizonCloud's dashboards?

> **The idea:** Ask what the dashboard must show. Mostly Azure data and reports point one way, and other sources point another.

**Short answer:** **Workbooks** are built into Azure Monitor. They are interactive reports over metrics, logs and Azure Resource Graph (a search over your Azure resources). They are saved as Azure resources, with no extra service to run.

They are best for reports and runbooks (step-by-step guides) that are **mainly about Azure**. **Azure Managed Grafana** is a managed copy of Grafana (a popular dashboard tool). Use it for dashboards with **many data sources**: Azure Monitor, managed Prometheus, Log Analytics, other clouds and more.

It has Grafana's alerts and many add-ons. Grafana 12 is available for new and upgraded instances. Use the **Standard** tier.

**Essential is deprecated** (being removed): no new Essential workspaces can be created, and it ends fully by **31 March 2027**. HorizonCloud uses Workbooks for health reports on Azure resources. It uses Managed Grafana for the AKS and Container Apps dashboards built on Prometheus.

**Full answer:**

**HorizonCloud's month-9 story.** After the Black Friday practice run ([Chapter 7](#azs-observability-devops)), the platform team had twenty Workbooks. The Horizon Learn team, who knew Kubernetes well, wanted Grafana dashboards over Prometheus metrics. Both were right.

Ritu's standard: Workbooks for Azure-only reports and troubleshooting guides, and Managed Grafana Standard for dashboards with many sources and Prometheus. No Essential instances, because it is being removed.

```mermaid
flowchart LR
  PROM["Azure Monitor workspace<br/>managed Prometheus"] --> GRAF["Azure Managed Grafana<br/>Standard"]
  LAW["Log Analytics"] --> GRAF
  LAW --> WB["Azure Workbooks"]
  METRICS["Azure Monitor metrics"] --> WB
  METRICS --> GRAF
  ARG["Azure Resource Graph"] --> WB
```

| | Workbooks | Managed Grafana |
|---|---|---|
| Hosting | Built into the portal | A managed instance that you pay for |
| Data sources | Azure Monitor, Log Analytics, Resource Graph and other Azure sources | Azure plus many sources from other companies |
| Best for | Azure operations reports, guided troubleshooting | Prometheus, several clouds, team dashboards |
| Access | Azure RBAC | Entra sign-in with Grafana roles |

> 🔗 **Deep dive:** [Chapter 7 · Observability, DevOps and developer platform services](#azs-observability-devops). For dashboards used by SRE (site reliability engineering) teams, see the Observability and SRE track's [Azure Monitor chapter](#sre-azure-monitor).

**What great candidates add:**
- Grafana's managed identity needs Monitoring Reader (and the right data roles) on the subscriptions and workspaces that it reads.
- Keep dashboards as code: Grafana JSON and Workbook ARM or Bicep templates in Git, deployed by a pipeline.
- As far as the public docs show, the status of Workbooks has not changed recently. Still, check the current docs.

**Red flags:**
- Creating new Grafana Essential instances.
- Two tools showing different numbers for the same SLO (service quality target), because their queries differ.
- Dashboards built by hand that nobody can build again.

**Interviewer follow-up:** *An existing Essential instance must move. What does it involve?*

**Answer:** Upgrade it or create it again on Standard. Choose Grafana 12 if your plugins and dashboards work with it. Check identity and data source permissions again. Export and import the dashboards as JSON. Finish well before 31 March 2027.

**Interviewer follow-up:** *Why not build everything in Workbooks, to avoid one more service?*

**Answer:** For data that is only in Azure, that is fine. For Kubernetes with many Prometheus metrics, and dashboards shared with teams who know Grafana, Managed Grafana is the better tool. Choose by data source and audience.

---

## AI services

With a model, two limits decide more than the name of the model. Where may the text be processed? And how many requests fit into one minute?

### Q36. Explain the Microsoft Foundry model deployment types. Which would HorizonCloud use for its AI assistant?

> **The idea:** A deployment type decides where your requests are processed and how you pay. Data location rules may decide for you.

**Short answer:** A deployment type decides **where requests are processed** and **how you pay for capacity**.

- **Standard (regional):** processed in one region, pay per token.
- **Global Standard:** can go to any region in the world, for the best availability and quotas, pay per token.
- **Data Zone Standard:** processing stays inside a data zone (for example the EU), pay per token.
- **Batch** types: large jobs that run later, at lower cost, finished within a target time.
- **Provisioned** (global, data zone or regional): you reserve speed in **provisioned throughput units (PTUs)** for steady delay. **Spillover** can send extra requests to a Standard deployment of the same model.

There is also a **Developer** type for testing fine-tuned models (models trained further on your data). Check the current docs for the exact list for each model. For HorizonCloud's EU and UK customers, the assistant uses **Data Zone Standard** where the rules about where data may be processed allow it.

A **provisioned** deployment is added when traffic is steady, with spillover to Standard. Call it through the **v1 API** with the **Responses API**, and use current models (GPT-6.x or GPT-5.6. The o-series retired on 19 November 2026).

**Full answer:**

**HorizonCloud's month-11 story.** During the rebuild ([Chapter 9](#azs-ai)), the first test deployment of the Horizon Insights assistant used Global Standard, because it had the most quota. Then Shweta asked where prompts with customer order details were processed.

"Anywhere in the world" did not pass the data protection review. Nisha put `assistant-default` (`gpt-5.6-terra`) on Data Zone Standard for the EU, in `aif-horizon-prod-weu`. The long analysis tasks behind `assistant-deep` (`gpt-6.2-sol`) were steady in the working day, and users felt any delay.

So Ashok compared the cost of PTUs with pay per token. They gave it a provisioned deployment, with spillover to a Data Zone Standard deployment of the same model. Sorting support tickets runs on `classifier` (`gpt-5.4-nano`).

```mermaid
flowchart LR
  APIM["API Management<br/>AI gateway"] -->|"priority 1"| PTU["Provisioned deployment<br/>data zone"]
  PTU -.->|"spillover on 429"| DZ["Data Zone Standard<br/>deployment"]
  APIM -->|"batch jobs"| BATCH["Data Zone Batch<br/>deployment"]
  PTU --> MF["Microsoft Foundry"]
  DZ --> MF
```

| Type | Processing location | Billing | Use at HorizonCloud |
|---|---|---|---|
| Standard (regional) | One region | Per token | Models offered only in one region |
| Global Standard | Any region | Per token | Work with no personal data that needs the highest quota |
| Data Zone Standard | Inside a data zone | Per token | The assistant's default |
| Global or Data Zone Batch | As above, processed later | Per token, at a lower price | Nightly summaries of support tickets |
| Provisioned | Global, data zone or regional | Reserved PTUs | Steady assistant traffic in the daytime |
| Developer | Differs | Per token | Testing fine-tuned models |

**Configuration points:**

- Entra ID login with managed identity, no keys;
- the v1 address (`/openai/v1/`) with the standard OpenAI client;
- spillover set up on the provisioned deployment;
- token metrics through APIM;
- content filters and guardrails set up for each deployment.

> 🔗 **Deep dive:** [Chapter 9 · AI services](#azs-ai). To choose models and learn how to call them, read the Azure AI Playbook: [choosing and customising models](#azure-models) and [calling the model](#azure-api-calls).

**What great candidates add:**
- Check that your region belongs to the data zone you need. UK South is not in the EU. So check in the current docs which data zone and regions apply to UK data.
- Spillover traffic is billed at Standard prices. You can see it in the `IsSpillover` metric split and in response headers.
- Models are often retired. GPT-4o and GPT-4.1 are deprecated or legacy, with retirement dates in 2027. So plan upgrades as normal work.

**Red flags:**
- "Global Standard for everything", with personal data and no check on where data is processed.
- Buying PTUs before you measure real traffic.
- Using retired o-series model names in new code.

**Interviewer follow-up:** *How do you choose between pay per token and PTUs?*

**Answer:** Measure tokens per minute over a normal week. PTUs win when two things are true. Use is high and steady enough that reserved capacity costs less than the same tokens on Standard.

And you need a delay you can predict. Keep Standard for busy peaks through spillover. Check again after every model change, because how many tokens a model needs changes.

**Interviewer follow-up:** *Why the Responses API and not Chat Completions?*

**Answer:** Microsoft recommends it for Azure OpenAI models, and some newer models only accept function tools on the Responses API. It also supports saved responses and newer features. Chat Completions on v1 is still useful for models from other companies.

---

"How many documents do we have?" asks the candidate.

"That's the wrong number," says Nisha. "Ask me how much room their vectors need."

Vectors are the number lists for search by meaning.

### Q37. Which Azure AI Search tier and capacity would you choose for Horizon Learn's course search and the assistant's retrieval?

> **The idea:** Search capacity grows in two directions: more copies and more space. Size each for a different need.

**Short answer:** Azure AI Search (a search service) is now branded **Foundry IQ (Azure AI Search)**. It has two pricing models:

- **Dedicated:** billed in **search units** (SU = replicas × partitions) on the tiers **Free, Basic, S1, S2, S3, S3 HD, L1 and L2**;
- **Serverless:** billed in **compute units plus storage** (billing started on 13 September 2026).

**Partitions** add storage and vector index quota (room for vectors, the number lists used for search by meaning). **Replicas** (copies) add query speed and availability. These limits decide the choice: indexes per service, vector index quota per partition, and request limits.

For new services in most regions, the quota is about 5 GB on Basic, 35 GB on S1, 150 GB on S2 and 300 GB on S3. Agentic retrieval (search planned by an AI model) and access control per document are GA in REST API **2026-10-01**.

For Horizon Learn, start with **S1 and 2 replicas**. Use more replicas for an SLA that covers both reading and writing (check the current docs). Add partitions as the vector data grows.

**Full answer:**

**HorizonCloud's month-11 story.** Amit had built the first search on a Basic service. Then the assistant started to index lecture transcripts with embeddings (text turned into numbers). The vector index quota filled up in a few weeks.

Basic's limits on indexes and partitions stopped more growth. Nisha worked out the size properly: vectors per chunk (piece of text) × dimensions × bytes, plus overhead, compared with the quota per partition. They moved to S1, `srch-horizon-insights-prod-weu` ([Chapter 9](#azs-ai)), with two replicas and one partition.

They used scalar quantisation (storing each number with less precision) to keep the vectors inside that partition's quota. They add the next partition when the size calculation says so.

```mermaid
flowchart TB
  SRC["Storage Account<br/>transcripts"] --> IDX["Indexer with<br/>integrated vectorization"]
  IDX --> SVC["Azure AI Search<br/>S1, 2 replicas, 1 partition"]
  APP["Horizon Learn search API"] --> SVC
  AGENT["Assistant via knowledge base<br/>agentic retrieval"] --> SVC
  SVC -->|"semantic ranker"| APP
```

| Tier family | Strength | When |
|---|---|---|
| Free | Learning | Never in production |
| Basic | Small indexes, low cost | Small apps with little vector data |
| S1 to S3 | General use, more partitions and quota at each step up | Most production search and RAG |
| S3 HD | Many small indexes | SaaS for many customers, with one index for each tenant |
| L1, L2 | Made for storage | Large sets of documents that rarely change |
| Serverless | Pay for compute units and storage | Changing or new workloads. Check in the current docs that it has the same features |

> 🔗 **Deep dive:** [Chapter 9 · AI services](#azs-ai). For index design and good search results, read [RAG: embeddings and vector indexes](#rag-embeddings-indexes) and [hybrid search and reranking](#rag-hybrid-rerank).

**What great candidates add:**
- HNSW is the only approximate search method in AI Search (fast, nearly exact). Vector compression (scalar or binary quantisation) makes the quota go much further.
- The semantic ranker re-orders only the top 50 results, with scores from 0 to 4. Do not set very fine score limits.
- Built-in access lists (ACLs) per document are GA (ADLS Gen2, Blob RBAC, SharePoint, push ACLs). But the ACLs are copies taken at index time, so removing access does not work at once.

**Red flags:**
- Choosing size by number of documents, without working out vector storage.
- One replica in production.
- Thinking you can change tier in place. On dedicated tiers you usually create a new service and index everything again (check the current docs).

**Interviewer follow-up:** *Queries get slow. Replicas or partitions?*

**Answer:** If it is slow because of many requests at once (throttling, waiting in a queue), add replicas. If it is slow because a large index must scan more data for each query, partitions can help. They also add storage and vector quota. Check the metrics: throttled queries point to replicas.

**Interviewer follow-up:** *What does agentic retrieval add to a normal hybrid query (keywords plus vectors)?*

**Answer:** A knowledge base uses an LLM (AI language model) to plan smaller queries from the conversation. It runs them at the same time across several data sources. It re-orders each result set with the semantic ranker and joins the results.

It can also write an answer with citations. It suits questions with several parts. Simple keyword searches do not need it.

---

## Containers

"AKS can do everything," says the candidate.

"It can," says Ritu. "Who does it at three in the morning?"

### Q38. Azure Container Apps or AKS for Horizon Learn's growing set of services?

> **The idea:** The question is whether you need Kubernetes itself. If you don't, you can skip the work of running it.

**Short answer:** Choose **Container Apps** when you want to run containers without running Kubernetes yourself. You get HTTP and event-driven apps, jobs, scale to zero, revisions, Dapr and serverless GPUs, with no cluster upgrades to manage.

Choose **AKS** (Azure Kubernetes Service) when you need the **Kubernetes API**. For example: custom operators and CRDs (your own Kubernetes extensions) or DaemonSets (one copy on every node). Other reasons are a choice of service mesh, fine control of the machines (nodes), or a platform team that will run it. AKS has also changed:

- **AKS Automatic** (GA September 2025) gives a cluster that is managed more for you;
- support for **ingress-nginx** has ended (the AKS managed NGINX got patches only until 30 November 2026), so use **Gateway API**;
- **kubenet** retires on 31 March 2028.

Start on ACA. Move up to AKS when you reach a limit that ACA cannot solve.

**Full answer:**

**HorizonCloud's month-13 story.** Early in year two, Horizon Learn has fourteen services on ACA. The year-one rule of "no AKS" ([Chapter 1](#azs-compute)) is due for review. A new need arrived: a video analysis product from another company, delivered as a Helm chart (a Kubernetes install package) with its own operator and CRDs.

ACA does not give you the Kubernetes API, so it cannot run operators. Ritu decided to keep the fourteen services on ACA. She set up an AKS Automatic cluster only for this product, and named a platform owner before the cluster was created.

```mermaid
flowchart TB
  Q1{"Need the Kubernetes API:<br/>CRDs, operators, DaemonSets?"}
  Q2{"Team can own cluster upgrades<br/>and add-ons?"}
  Q3{"Want the most managed<br/>Kubernetes option?"}
  ACA["Azure Container Apps"]
  AKSA["Azure Kubernetes Service<br/>Automatic"]
  AKSS["Azure Kubernetes Service<br/>Standard tier"]
  ACA2["Azure Container Apps<br/>and rethink the requirement"]
  Q1 -->|"No"| ACA
  Q1 -->|"Yes"| Q2
  Q2 -->|"No"| ACA2
  Q2 -->|"Yes"| Q3
  Q3 -->|"Yes"| AKSA
  Q3 -->|"No, need full control"| AKSS
```

| | Container Apps | AKS |
|---|---|---|
| Kubernetes API | Hidden | Full |
| Scale to zero | Built in | With KEDA and node autoscaling |
| Upgrades | Microsoft | You (or AKS Automatic and auto-upgrade channels) |
| Ingress (incoming traffic) | Built-in ingress | Gateway API through app routing (Istio-based), or Application Gateway for Containers |
| GPUs | Serverless GPUs on Consumption | GPU node pools (groups of machines) |
| Cost model | Per use or per workload profile | Per node, plus the tier |

> 🔗 **Deep dive:** [Chapter 1 · Choosing and configuring Azure compute](#azs-compute). The full comparison, with twelve points of comparison and a step-by-step decision guide, is in [AKS vs Azure Container Apps](#k8s-aks-vs-aca/h-the-decision-playbook).

**What great candidates add:**
- AKS tiers: Free (no SLA), Standard (uptime SLA) and Premium (adds long-term support). AKS Automatic is always Standard. By default it uses Azure Linux, Azure CNI Overlay with Cilium (the network setup) and node auto-provisioning (machines added automatically).
- Running both side by side is normal. Share the VNet, registry, identity setup and monitoring, so teams do not notice a border.
- On AKS, workload identity replaces pod-managed identity. The Key Vault Secrets Store CSI driver handles secrets.

**Red flags:**
- "AKS, because it looks more professional."
- A new AKS cluster with ingress-nginx in 2026.
- No named person responsible for cluster upgrades.

**Interviewer follow-up:** *What would make you move a service from ACA to AKS?*

**Answer:** A real limit. It needs a CRD or operator, a DaemonSet, a network feature that ACA does not have, or control over where things run that ACA cannot give. "We might need it one day" is not a reason. A cluster costs real work every month.

**Interviewer follow-up:** *How do you move off ingress-nginx on AKS?*

**Answer:** Move to Gateway API. Use either of these:

- the Istio-based Gateway API of the app routing add-on, with managed Gateway API CRDs (both GA);
- Application Gateway for Containers.

Change your Ingress resources and NGINX annotations into Gateway and HTTPRoute resources. Run both side by side, and then change DNS.

---

## Rapid-fire round

Ask a friend to read the questions, and not in this order. A real interview jumps, too.

"Can Premium SSD v2 be the OS disk?" asks Vikram.

"No."

"Is that your whole answer?"

"You wanted one line."

| Question | One-line answer |
|---|---|
| Which global HTTP entry has a WAF? | Front Door (Premium for Private Link origins). |
| Global, any protocol, based on DNS? | Traffic Manager, or cross-region Load Balancer for a fixed anycast IP. |
| Basic Load Balancer and Application Gateway v1? | Retired 30 September 2025 and 28 April 2026. |
| `SocketException` at low CPU on outgoing calls? | SNAT port exhaustion. |
| How many SNAT ports does App Service set aside? | 128 per instance (check the current docs). |
| NAT Gateway SNAT ports per public IP? | 64,512. Up to 16 public IPs per gateway (check the current limits). |
| What does App Service need to use NAT Gateway? | Regional VNet integration, route all outgoing traffic, NAT Gateway on the integration subnet. |
| NAT Gateway StandardV2? | GA January 2026, zone redundant, needs StandardV2 public IPs, no upgrade in place. |
| Which DNS zone does on-premises forward? | The public zone (for example `blob.core.windows.net`) to the resolver's inbound endpoint. |
| Is ExpressRoute encrypted by default? | No. Use MACsec on Direct, or IPsec over it. |
| What does Azure Firewall Premium add? | TLS inspection, signature IDPS, URL filtering. |
| Can a locked WORM policy be shortened? | No, only made longer. |
| Premium SSD v2 as an OS disk? | No. |
| DMS (classic) for SQL Server? | Retired 15 March 2026. |
| PostgreSQL on flexible server? | 18 GA. 19 in preview in some regions. |
| When does Azure Cache for Redis Enterprise retire? | 31 March 2027. |
| Service Bus vs Event Grid vs Event Hubs? | Commands, single events, streams. |
| APIM Premium v2? | GA November 2025, up to 30 units. |
| Logic Apps tiers? | Consumption (shared) and Standard (your own). |
| New pipelines: ADF or Fabric? | Fabric Data Factory. ADF is still supported. |
| New customer login? | Entra External ID. B2C stopped being sold on 1 May 2025. |
| End of support for Purview governance? | 12 November 2027. Labels, DLP and DSPM for AI are not affected. |
| Managed Grafana Essential? | Deprecated, ends fully by 31 March 2027. Use Standard. |
| o-series models? | Retired 19 November 2026. |
| AI Search agentic retrieval GA API? | 2026-10-01. |
| AKS ingress-nginx? | Support has ended. Use Gateway API. |

## Where to go next

- [Tier 1](#azs-interview-tier1): one core service per question, with its production settings.
- [Tier 3](#azs-interview-tier3): real production situations that use many services.
- Start of the track: [the HorizonCloud story and Azure service map](#azs-story) and [the master chooser](#azs-chooser).
- Chapters: [compute](#azs-compute), [networking](#azs-networking), [storage](#azs-storage), [databases](#azs-databases), [integration](#azs-integration), [security](#azs-security), [observability and DevOps](#azs-observability-devops), [data platforms](#azs-data), [AI services](#azs-ai).
- Related tracks: [Azure: global and regional load balancing](#az-load-balancing), [Azure: private endpoints and DNS](#az-private-endpoints-dns) and [Azure: hub-and-spoke](#az-hub-spoke). Also [Messaging: choosing a broker](#messaging-choosing), [Databases: cloud migrations](#db-cloud-migrations) and [Security: Entra ID and External ID](#sec-entra-authz). Also [AKS vs Azure Container Apps](#k8s-aks-vs-aca), [Data Engineering: ADF and orchestration](#de-adf-orchestration) and [Azure AI Playbook: models](#azure-models).

## Summary

- Start a comparison with one or two questions that split the choices.
- Low CPU doesn't mean a healthy app. It can run out of outgoing ports.
- NSGs filter close to the resource, and Azure Firewall controls traffic centrally.
- Always name the second choice and why it lost.
- Check retirement dates before you choose a service or tier.

"So which service is the best one?" asks Amit after the last question.

"The one that you can still explain when it breaks," says Vikram.

## Sources

- App Service outbound connections and SNAT: https://learn.microsoft.com/azure/app-service/troubleshoot-intermittent-outbound-connection-errors
- App Service VNet integration: https://learn.microsoft.com/azure/app-service/overview-vnet-integration
- NAT Gateway overview and metrics: https://learn.microsoft.com/azure/nat-gateway/nat-overview and https://learn.microsoft.com/azure/nat-gateway/nat-metrics
- NAT Gateway SKUs (StandardV2): https://learn.microsoft.com/azure/nat-gateway/nat-sku
- `IHttpClientFactory` and HttpClient guidelines: https://learn.microsoft.com/dotnet/fundamentals/networking/http/httpclient-guidelines
- Default outbound access: https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access
- Load balancing retirements: https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-basic-upgrade-guidance and https://learn.microsoft.com/azure/application-gateway/v1-retirement
- Front Door classic retirement: https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq
- DNS Private Resolver: https://learn.microsoft.com/en-us/azure/dns/dns-private-resolver-overview
- ExpressRoute FastPath and Metro: https://learn.microsoft.com/en-us/azure/expressroute/about-fastpath and https://techcommunity.microsoft.com/blog/azurenetworkingblog/expressroute-metro-is-now-generally-available/4260217
- Azure Firewall SKUs: https://learn.microsoft.com/azure/firewall/choose-firewall-sku
- Blob immutable storage: https://learn.microsoft.com/azure/storage/blobs/immutable-storage-overview
- Managed disk types: https://learn.microsoft.com/azure/virtual-machines/disks-types
- Elastic SAN: https://learn.microsoft.com/azure/storage/elastic-san/elastic-san-introduction
- SQL MI next-gen General Purpose: https://techcommunity.microsoft.com/blog/azuresqlblog/generally-available-azure-sql-managed-instance-next-gen-general-purpose/4470970
- PostgreSQL flexible server versions and PgBouncer: https://learn.microsoft.com/azure/postgresql/flexible-server/concepts-supported-versions and https://learn.microsoft.com/azure/postgresql/connectivity/concepts-pgbouncer
- Azure Cache for Redis retirement FAQ: https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq
- Azure Managed Redis overview: https://learn.microsoft.com/azure/redis/overview
- Service Bus quotas, Event Grid tiers, Event Hubs tiers: https://learn.microsoft.com/azure/service-bus-messaging/service-bus-quotas, https://learn.microsoft.com/azure/event-grid/choose-right-tier and https://learn.microsoft.com/azure/event-hubs/compare-tiers
- API Management v2 tiers and AI gateway: https://learn.microsoft.com/azure/api-management/v2-service-tiers-overview and https://learn.microsoft.com/azure/api-management/genai-gateway-capabilities
- Logic Apps Standard vs Consumption, and agent workflows: https://learn.microsoft.com/azure/logic-apps/single-tenant-overview-compare and https://learn.microsoft.com/azure/logic-apps/agent-workflows-concepts
- Fabric Data Factory vs ADF: https://learn.microsoft.com/en-us/fabric/data-factory/compare-fabric-data-factory-and-azure-data-factory and https://learn.microsoft.com/fabric/data-factory/upgrade-paths
- Entra External ID and B2C FAQ: https://learn.microsoft.com/en-us/entra/external-id/customers/faq-customers and https://learn.microsoft.com/azure/active-directory-b2c/faq
- Defender for Cloud plans: https://azure.microsoft.com/pricing/details/defender-for-cloud/
- Purview governance retirement: https://learn.microsoft.com/en-us/partner-center/announcements/2026-november and https://learn.microsoft.com/en-us/purview/unified-catalog
- Azure Managed Grafana: https://learn.microsoft.com/azure/managed-grafana/overview
- Foundry models and retirement schedule: https://learn.microsoft.com/en-us/azure/foundry/foundry-models/concepts/models-sold-directly-by-azure and https://learn.microsoft.com/en-us/azure/foundry/openai/concepts/model-retirement-schedule
- Provisioned spillover: https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/spillover-traffic-management
- v1 API lifecycle: https://learn.microsoft.com/en-us/azure/foundry/openai/api-version-lifecycle
- AI Search tiers, limits and agentic retrieval: https://learn.microsoft.com/en-us/azure/search/search-sku-tier, https://learn.microsoft.com/en-us/azure/search/search-limits-quotas-capacity and https://learn.microsoft.com/en-us/azure/search/agentic-retrieval-overview
- AKS tiers, Automatic and ingress-nginx: https://learn.microsoft.com/azure/aks/free-standard-pricing-tiers and https://learn.microsoft.com/azure/aks/app-routing-gateway-api
