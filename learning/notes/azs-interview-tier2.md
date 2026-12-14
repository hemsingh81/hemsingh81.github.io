---
title: Interview bank · Tier 2, service comparisons, networking, storage and messaging trade-offs
track: Azure Services Field Guide
date: 2026-12-02
summary: Twenty-two Azure trade-off questions, from load balancer choice, SNAT exhaustion and NAT Gateway, Private Link DNS, VPN vs ExpressRoute and Firewall vs NSG to Blob immutability, Premium SSD v2, SQL and PostgreSQL choices, the Azure Cache for Redis migration, messaging, APIM tiers, Fabric Data Factory, External ID, Defender, Purview, Grafana, Foundry deployment types, AI Search tiers and ACA vs AKS, each with a HorizonCloud answer and interviewer follow-ups.
---

## In short

This is part 2 of the Azure Services Field Guide interview bank: **Q17–Q38**. Tier 1 asked "do you know this service and how to configure it?" Tier 2 asks the harder question: **can you choose between services, and defend the choice when something breaks?**

Every answer follows HorizonCloud, the UK and EU company building Horizon Shop, Horizon Learn and Horizon Insights. By now the platform is live and busy. The questions come from the moments when the first choice stopped being good enough: a payment partner call that fails at 15% CPU, a DNS zone that hides half the private endpoints, a Redis tier with a retirement date, a governance tool that's being withdrawn.

The questions cover:

- **networking:** the four load balancers, NAT Gateway and SNAT exhaustion, Private Link DNS, VPN vs ExpressRoute, Azure Firewall vs NSGs;
- **storage:** Blob immutability, Files vs Blob vs managed disks, Premium SSD v2;
- **data:** SQL Database vs Managed Instance vs a VM, PostgreSQL vs Cosmos DB, and the Azure Cache for Redis migration;
- **integration:** Service Bus vs Event Grid vs Event Hubs, API Management tiers, Logic Apps vs Functions, ADF vs Fabric Data Factory;
- **security and governance:** Entra ID vs External ID, Defender for Cloud plans, the Purview changes;
- **operations and AI:** Managed Grafana vs Workbooks, Foundry deployment types, AI Search tiers, and Container Apps vs AKS.

> **Aha!** Every good Tier 2 answer names **the limit** that forces the choice. "Front Door is global" scores little. "Front Door is layer 7 at the edge, so it can't carry the TCP feed from the warehouse scanners; that's why the scanners use Load Balancer" scores well. Limits, not features, decide architectures.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **The deciding limit** | You name the protocol, quota, port count, size or latency that forces the choice. |
| **Mechanism** | You explain what happens on the wire or in the service, step by step. |
| **Configuration** | You give the settings, the `az` command or the Bicep property that implements the choice. |
| **Currency** | You know which tiers are new, which are retiring and which dates matter. You hedge what moves fast. |
| **Evidence** | You say which metric, log or detector would prove the diagnosis. |

### The answer framework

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

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#azs-interview-tier1) | Q1–Q16 | One core service per question, with its production configuration |
| **Tier 2 (this page)** | Q17–Q38 | Service comparisons, networking, storage and messaging trade-offs |
| [Tier 3](#azs-interview-tier3) | Q39–Q56 | Multi-service production scenarios |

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

For the story behind every answer, read [the HorizonCloud story and Azure service map](#azs-story). For one-line picks, use [the master chooser](#azs-chooser).

> **Try this yourself:** before reading each full answer, say out loud the one limit you think decides it. If you name the right limit, the rest of the answer follows.

---

## Networking

### Q17. Load Balancer, Application Gateway, Front Door or Traffic Manager: how do you choose?

**Short answer:** Ask two questions: **global or regional?** and **HTTP(S) or any TCP/UDP?** **Front Door** is global and HTTP(S): a layer-7 edge (DNS-steered points of presence) with WAF, caching and Private Link origins. **Traffic Manager** is global and protocol-agnostic, but it's **DNS only**: it hands out an address and never sees the traffic. **Application Gateway v2** is regional and HTTP(S): a reverse proxy in your VNet with WAF, path routing and end-to-end TLS. **Load Balancer Standard** is regional (with a cross-region tier) and layer 4: any TCP or UDP at line rate, no TLS termination. Basic Load Balancer retired on 30 September 2025, Application Gateway v1 on 28 April 2026, and Front Door (classic) retires on 31 March 2027.

**Full answer:**

The analogy: Front Door is an **international airport network**; Traffic Manager is the **phone book** that tells you which city to fly to; Application Gateway is the **receptionist** at one office who reads your letter and sends it to the right desk; Load Balancer is the **revolving door** that spins people in without reading anything.

**HorizonCloud's month-6 story.** Horizon Shop's warehouse scanners send a custom TCP protocol to an inventory service. Mangesh put them behind Front Door, because "Front Door is our load balancer". It didn't work: Front Door only speaks HTTP(S). The scanners now use an internal Load Balancer Standard, while shoppers come in through Front Door, and the admin portal uses Application Gateway inside the VNet.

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
| Scope | Global edge | Global DNS | Regional | Regional; cross-region tier |
| Layer | 7 | DNS | 7 | 4 |
| WAF | Yes | No | Yes | No |
| TLS termination | Yes | No | Yes | No |
| Private origins | Private Link (Premium) | Any endpoint with a DNS name | VNet backends | VNet backends |
| Failover speed | Seconds (health probes at the edge) | DNS TTL bound | Seconds | Seconds |

**When chaining is right:** Front Door then Application Gateway makes sense when you need a regional WAF or VNet-only backends that Private Link can't reach, or per-region path routing that Front Door can't do. Otherwise it's double WAF cost and double latency.

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). The four services are compared in depth in [Azure: putting the four together](#az-load-balancing/h-putting-the-four-together) and [chaining Front Door and Application Gateway](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste).

**What great candidates add:**
- Traffic Manager failover is bounded by DNS TTLs and by clients that cache DNS longer than they should.
- **Application Gateway for Containers** is the Kubernetes-native option (Gateway API); its WAF is GA with DRS 2.1 only.
- Load Balancer Standard is **secure by default**: inbound is closed until an NSG allows it.

**Red flags:**
- "Traffic Manager proxies the traffic."
- Front Door for a TCP or UDP workload.
- Traffic Manager in front of Front Door "for redundancy".

**Interviewer follow-up:** *Why not use Application Gateway in each region with Traffic Manager instead of Front Door?*

**Answer:** You can, and it's valid when traffic must stay inside your VNets end to end. But you lose edge TLS termination, caching and edge routing close to users, and failover waits for DNS TTLs. For public web traffic to Horizon Shop, Front Door gives faster failover and better latency for EU shoppers.

**Interviewer follow-up:** *The scanners need a static IP and must fail over to West Europe. What do you use?*

**Answer:** The cross-region (global) tier of Load Balancer Standard, which gives one static anycast IP in front of regional Load Balancers, works for TCP and UDP. Alternatively Traffic Manager with a DNS name, if the scanners can use DNS and tolerate TTL-based failover.

---

### Q18. Your App Service starts failing with intermittent `SocketException` errors at 15% CPU. What limit did you hit, and how does NAT Gateway fix it?

The question, as the interviewer asked it:

*"Your App Service makes thousands of outbound HTTPS calls per minute to a payment partner and suddenly starts failing with intermittent `SocketException` errors even though CPU is at 15%. What Azure networking limit did you hit, and how do you configure Azure NAT Gateway to fix it?"*

**Short answer:** **SNAT port exhaustion.** When an App Service app calls a public endpoint, its traffic leaves through shared outbound load balancers that translate the instance's private address to a public IP and a **source port (SNAT)**. Each instance gets a small **pre-allocated** budget of SNAT ports (128 per instance per the App Service docs; check the current docs), and a port can be reused for the **same destination IP and port** only after its connection has closed and a cool-down has passed. Thousands of short-lived connections to **one** partner endpoint, especially if the code creates a new `HttpClient` per call, use up the budget. New connection attempts then wait and time out, which surfaces as intermittent `SocketException`s while CPU stays low, because threads are just waiting. The fix has two layers. First, **reuse connections** (`IHttpClientFactory` or a long-lived `HttpClient` with a pooled `SocketsHttpHandler`), which removes most of the demand. Second, give the app **regional VNet integration** with **all outbound traffic routed through the VNet**, and attach a **NAT Gateway** with one or more public IPs to the integration subnet. NAT Gateway allocates SNAT ports **on demand** from **64,512 ports per public IP**, up to **16 public IPs** per gateway (check the current limits), and gives the partner a fixed set of egress IPs to allow-list. Monitor it with the App Service **SNAT Port Exhaustion** detector, NAT Gateway SNAT connection and dropped-packet metrics, and dependency failures in Application Insights.

**Full answer:**

**HorizonCloud's month-3 story.** Two weeks after Horizon Shop's storefront moved from Mangesh's VM to App Service ([Chapter 1](#azs-compute)), checkout starts failing at lunchtime. At the lunchtime peak the storefront runs on six Premium v4 instances in UK South, and each instance calls the payment partner's authorisation endpoint about 3,000 times a minute. At 12:40 checkout errors start climbing. The logs show `System.Net.Sockets.SocketException` with messages like "A connection attempt failed because the connected party did not properly respond" and, now and then, "An attempt was made to access a socket in a way forbidden by its access permissions". CPU is at 15%. Memory is fine. The partner's status page is green. Kaustubh asks the question above on the incident bridge.

Mangesh wrote the payment client. It looked like this:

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

Nobody blames him. `using` on an `IDisposable` is what everyone is taught, the code passed review, and it worked fine at test volumes. The platform simply had a limit nobody had written down.

#### What SNAT is, in plain English

The analogy: the App Service instance is an office worker with an **internal extension number** (a private IP). To phone outside, every call goes through the **switchboard** (the outbound load balancer), which has a limited number of **outside lines** (SNAT ports) for each office. A line to one particular customer can't be reused until the previous call to that customer has fully hung up and a short cool-down has passed. If the office places a fresh call for every sentence instead of keeping one call open, the switchboard runs out of lines, and new calls just ring and time out. The worker isn't busy; they're waiting for a line.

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

The key detail is **per destination**. A SNAT port can be reused at the same time for connections to *different* destination IPs and ports. HorizonCloud sends almost everything to **one** partner IP on port 443, so there's no reuse across destinations to help.

#### Why the ports ran out: the maths

These numbers are **illustrative**, to show the shape of the problem:

| Input | Value |
|---|---|
| Calls per minute | 3,000 per instance, so 50 per second per instance and 300 per second across 6 instances |
| Connections per call (new `HttpClient` each time) | 1 new TCP and TLS connection |
| Time a port is unavailable per connection | Connection lifetime plus a reuse cool-down after close. Assume about 120 seconds in total, the figure [Chapter 2](#azs-networking) uses; the real timers depend on the platform and on how the connection closed |
| Ports needed per instance | 50 per second × 120 seconds = **6,000** |
| Ports needed across the plan | 6,000 × 6 instances = **36,000** |
| Pre-allocated budget per instance | **128** (check the current App Service docs) |

So each instance needs roughly 47 times its budget: the 128 pre-allocated ports cover under 3% of demand. The platform can sometimes lend extra ports, but that isn't guaranteed, which is why the failures are **intermittent**: some seconds there's a port, some seconds there isn't.

Now the same traffic with connection reuse:

| Input | Value |
|---|---|
| Pooled connections per instance | About 50 long-lived connections, each carrying many requests |
| Ports needed | About 50 per instance, so about **300** across 6 instances, and they're **held**, not churned |

Reuse alone fixes this incident. NAT Gateway then adds headroom for growth and a stable, known egress IP:

| NAT Gateway input | Value |
|---|---|
| SNAT ports per public IP | 64,512 |
| Public IPs per NAT Gateway | Up to 16 (check the current limits) |
| Allocation | On demand, shared by every instance in the subnet, not pre-allocated per instance |
| Concurrent connections to **one** destination endpoint | Limited per public IP (Learn has quoted 50,000; check the current docs) |
| With 2 public IPs | 129,024 ports, about 3.6 times the 36,000 the churning code needed, and twice the per-destination capacity |
| Sizing with Chapter 2's formula | 300 new connections per second × 120 seconds × safety factor 2 = 72,000; ÷ 64,512 = 1.1, rounded up to **2 public IPs** |

The per-destination limit is why **multiple public IPs** matter for a single big partner: each extra IP adds another set of ports to the same destination. The catch is that the partner must allow-list **every** IP. HorizonCloud reserves a **public IP prefix**, `ippre-horizon-egress-prod-uks`, and gives the partner the whole prefix once. [Chapter 2](#azs-networking) sizes it as a /31, exactly the 2 addresses the formula asks for. If you expect to grow, reserve a larger prefix up front (a /28 holds 16 addresses), so adding IPs later needs no new allow-list change.

> **Watch out!** NAT Gateway's TCP **idle timeout** defaults to 4 minutes and can be raised (up to 120 minutes). Raising it keeps idle connections alive longer but also holds their ports longer. Leave it at the default and use HTTP keep-alive or TCP keep-alives from the client instead.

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

- `IHttpClientFactory` (through `AddHttpClient`) pools and reuses handlers, so connections stay open across requests.
- `PooledConnectionLifetime` stops a static client holding a connection for ever, which would miss DNS changes at the partner. That's the classic reason people stopped using a single static `HttpClient`.
- `PooledConnectionIdleTimeout` below the NAT idle timeout avoids reusing a connection the NAT has already dropped.
- `MaxConnectionsPerServer` caps the ports one instance can consume.
- If the partner supports HTTP/2, many requests share one connection, which cuts ports even further.
- Azure SDK clients (`BlobServiceClient`, `ServiceBusClient`, `CosmosClient`) already pool connections. Register them as **singletons** and don't create them per request.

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

The steps, in order:

1. **Agree the IPs with the partner first.** Reserve a public IP prefix and send it to the partner's allow-list team. Switching egress before they've added it causes a different outage.
2. **Choose the SKU.** HorizonCloud uses the **StandardV2** NAT Gateway (GA since January 2026, zone-redundant), as [Chapter 2](#azs-networking) does. It needs **StandardV2** public IPs or prefixes, and there's no in-place upgrade from Standard. Standard is zonal; keep it for subnets where StandardV2 isn't supported.
3. **Create the NAT Gateway**, attach the prefix, keep the idle timeout at 4 minutes.
4. **Attach it to the integration subnet.** That subnet is delegated to `Microsoft.Web/serverFarms` and used only for VNet integration. (StandardV2 isn't supported on delegated subnets for SQL MI, ACI or PostgreSQL flexible server; App Service isn't on that list, but check the current docs before choosing V2.)
5. **Turn on VNet integration** for the app and **route all outbound traffic** through the VNet. Without "route all", only private (RFC 1918) traffic goes through the VNet, and internet calls still use the shared SNAT path.
6. **Verify** from the app's console that the outbound address is now one of the NAT IPs, and check the partner's logs.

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
| App Service **Diagnose and solve problems** | The **SNAT Port Exhaustion** and TCP connections detectors | Whether the app hit its SNAT budget, which destinations used the most ports, and when. The first stop during the incident. |
| Application Insights | Dependency calls to the partner: failure rate, duration, result codes | Timeouts with no HTTP status code point at connection problems, not partner errors. |
| NAT Gateway metrics | SNAT connection count (split by state, such as attempted and failed), total SNAT connections, dropped packets, datapath availability | Failed SNAT connections above zero, or dropped packets, mean the gateway itself is short of ports or capacity. Check the current metric names. |
| Alerts | Failed SNAT connections above 0 for 5 minutes; total connections above about 70% of what your IPs can carry to the partner | Early warning before customers see errors. |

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

**What HorizonCloud did, in order:** that lunchtime, scale out from six to twelve instances (more pre-allocated ports, a stop-gap). The next morning, deploy the `IHttpClientFactory` fix, and the SNAT detector drops to near zero: about 300 ports in use instead of 36,000. That week, add the StandardV2 NAT Gateway with its 2-address /31 prefix and turn on route all, after the partner had allow-listed the prefix. Then add the alerts.

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking) has the NAT Gateway section. The end of default outbound access and egress design in a hub are covered in [Azure: egress, NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access).

**What great candidates add:**
- **If the partner offers Private Link**, use it. Traffic to a Private Endpoint in your VNet doesn't use SNAT at all.
- Calls from the app to **your own** Azure services should go to Private Endpoints too, which takes them off the SNAT path and frees ports for the partner.
- Not every `SocketException` is SNAT. Rule out the partner's rate limits (429s), DNS failures and TLS problems by looking at the dependency result codes and the detector before changing the network.
- With a hub firewall, egress might go through **Azure Firewall** instead, which does its own SNAT (and can use a NAT Gateway behind it for more ports). The same per-destination port logic applies.

**Red flags:**
- "Scale up to a bigger instance." (CPU wasn't the problem; a bigger instance doesn't fix churn.)
- "Increase the retry count." (Retries open even more connections and make exhaustion worse.)
- "Use one static `HttpClient` for ever." (Better than per-call clients, but without `PooledConnectionLifetime` it misses DNS changes.)
- Adding NAT Gateway without telling the partner, and causing an allow-list outage.

**Interviewer follow-up:** *The partner allow-lists source IPs. How do you switch to NAT Gateway without an outage?*

**Answer:** Reserve the public IP prefix first and ask the partner to add the whole prefix while keeping the App Service's current outbound IPs on their list. Once they confirm, enable "route all" on a **staging slot** and test against the partner's sandbox, then swap. Keep the old outbound IPs on the partner's list for a rollback window, then remove them. If the prefix is larger than today's need (a /28 holds 16 addresses), adding IPs later needs no new allow-list change; HorizonCloud's /31 trades that headroom for the smallest possible allow-list.

**Interviewer follow-up:** *Would scaling out from six to twelve instances have fixed it?*

**Answer:** Partly and temporarily. Each new instance brings its own pre-allocated SNAT ports, so the total budget grows, which is why it was a reasonable stop-gap on the night. But each instance still churns connections at the same rate per request, so the next traffic peak brings the errors back, and you pay for twelve instances at 15% CPU. Connection reuse fixes the cause; NAT Gateway removes the ceiling.

**Interviewer follow-up:** *A year later, at ten times the traffic, NAT Gateway's failed SNAT connections metric starts rising. What next?*

**Answer:** You're near the per-destination connection limit for the current public IPs. Add addresses: with HorizonCloud's /31 that means a larger prefix and one more allow-list change, which is why teams expecting growth reserve a /28 up front. Check that pooling is still in place after recent code changes, and move to HTTP/2 if the partner supports it. Also confirm the idle timeout hasn't been raised, which holds ports longer.

---

### Q19. HorizonCloud's on-premises site can't resolve private endpoints, and two spokes get different answers. How should Private Link DNS work across hub, spokes and on-premises?

**Short answer:** Use **one set of central `privatelink.*` private DNS zones** in the platform hub, linked to the hub VNet (and to spokes, or reached through the hub's resolver). Every private endpoint registers through a **DNS zone group** into those central zones, ideally via Azure Policy `deployIfNotExists`. On-premises DNS servers use **conditional forwarders** for the **public** zone names (for example `database.windows.net` or `blob.core.windows.net`) pointing to the **inbound endpoint** of an **Azure DNS Private Resolver** in the hub. Azure-side queries for on-premises names go out through the resolver's **outbound endpoint** and a forwarding ruleset. Never create a second copy of a `privatelink` zone in a spoke.

**Full answer:**

**HorizonCloud's month-2 story.** Two DNS failures in the month the hub went in ([Chapter 2](#azs-networking)). Horizon Learn's West Europe spoke got its own `privatelink.blob.core.windows.net` zone "to keep things tidy". Its own storage accounts resolved privately. But storage accounts registered in the central hub zone, with private endpoints in UK South, resolved to **public** IPs from West Europe, and failed once public access was disabled. Meanwhile, the month-end reporting job at the Milton Keynes fulfilment centre couldn't reach the Shop's SQL server. Its DNS server had no forwarder at all, and the first one added forwarded `privatelink.database.windows.net`, which never matched, because clients ask for the **public** name first.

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
| One central zone per `privatelink` name, in the hub subscription | Two zones with the same name give two answers. |
| Zone groups, created by Policy | Records appear and disappear with the endpoint. |
| Forward the **public** zone names from on-premises, not `privatelink.*` | The client asks for the public name; the CNAME chain does the rest. |
| DNS Private Resolver subnets: dedicated, /28 to /24 | Learn's requirement for endpoint subnets. |
| Watch the limits: 5 inbound and 5 outbound endpoints per resolver, 2 rulesets per outbound endpoint, 1,000 rules per ruleset | They matter in large estates. |

```bash
az dns-resolver create -g rg-horizon-hub-prod-uks -n dnspr-horizon-hub-prod-uks --id "$HUB_VNET_ID" -l uksouth
az dns-resolver inbound-endpoint create -g rg-horizon-hub-prod-uks --dns-resolver-name dnspr-horizon-hub-prod-uks \
  -n inbound -l uksouth --ip-configurations '[{"private-ip-address":"10.40.3.4","private-ip-allocation-method":"Static","id":"'"$INBOUND_SUBNET_ID"'"}]'
```

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). The full design, including conditional forwarders and rulesets, is in [Azure: DNS Private Resolver](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets) and [centralised zones and Azure Policy](#az-private-endpoints-dns/h-centralised-zones-and-azure-policy-to-fill-them).

**What great candidates add:**
- Multi-region: a single central zone holds one A record per resource name, so two regional private endpoints for the **same** resource need a deliberate choice (one record, or region-specific resolution).
- `168.63.129.16` is the Azure-provided DNS virtual IP; it only resolves zones linked to the VNet the query comes from.
- Custom DNS servers in the hub (for example, domain controllers) must forward to `168.63.129.16` or the resolver, or private zones are invisible to them.

**Red flags:**
- Forwarding `privatelink.*` from on-premises.
- Hand-maintained hosts files.
- A `privatelink` zone per spoke.

**Interviewer follow-up:** *Why forward `blob.core.windows.net` rather than the whole `core.windows.net`?*

**Answer:** Forward the narrowest public zones you have private endpoints for. Forwarding everything sends unrelated lookups through Azure, adds a dependency on the resolver, and can break names you haven't made private. Add zones as services adopt private endpoints.

**Interviewer follow-up:** *How do you test it from on-premises?*

**Answer:** `nslookup sthorizonlearnproduks.blob.core.windows.net` from a Milton Keynes machine should show the CNAME to `privatelink` and a 10.x answer. If it returns a public IP, the conditional forwarder or the zone link is wrong. Then test the port with `Test-NetConnection` or `nc` to prove the route works too.

---

### Q20. Site-to-site VPN or ExpressRoute for HorizonCloud's link to the Milton Keynes fulfilment centre?

**Short answer:** **Site-to-site VPN** is IPsec over the internet: quick to set up, cheap, encrypted, but with internet-variable latency and throughput limited by the gateway SKU. **ExpressRoute** is a private circuit through a connectivity provider into Microsoft's network: predictable latency, higher bandwidth and an SLA, but it takes weeks to provision, costs more and is **not encrypted by default** (use MACsec on ExpressRoute Direct, or IPsec over ExpressRoute). Many companies run **ExpressRoute as primary with VPN as backup**. Useful recent features: **FastPath** (GA in all public regions) bypasses the gateway for data traffic; **ExpressRoute Metro** (GA October 2024) gives dual edge sites in one metro; **Global Reach** links circuits to each other.

**Full answer:**

**HorizonCloud's month-4 story.** In month 2, the warehouse management system at the Milton Keynes fulfilment centre talked to Horizon Shop over public HTTPS with an IP allow-list. By month 4, order volume was growing and Sanika asked why order data crossed the internet at all. A site-to-site VPN came first, because it took days, not weeks. Then the nightly stock sync began saturating the tunnel, and internet congestion made its latency swing. Kaustubh asked for ExpressRoute. Rasika made ExpressRoute the primary path for Milton Keynes and kept the VPN as its backup.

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
| Path | Internet, IPsec encrypted | Private provider circuit |
| Lead time | Hours | Weeks |
| Latency | Variable | Predictable |
| Encryption | Yes | Not by default; MACsec (Direct) or IPsec over it |
| Best for | Small sites, backup, quick starts | Data replication, large estates, regulated traffic |

**Configuration points:** zone-redundant gateway SKUs; BGP on both paths so routes fail over automatically; route preference set so ExpressRoute wins (the backup only takes over when ER routes are withdrawn); test failover by disabling the ER connection in a maintenance window.

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). For the failover mechanics, read [Azure: VPN as ExpressRoute backup](#az-hub-spoke/h-vpn-as-expressroute-backup-how-the-failover-really-works).

**What great candidates add:**
- FastPath for Private Link traffic is limited GA and only on ExpressRoute Direct.
- A single circuit has two links but often one provider and one building; Metro or two circuits in different peering locations removes that single point of failure.
- Gateways take a long time to create and change, so plan SKUs and subnets (`GatewaySubnet`) early.

**Red flags:**
- "ExpressRoute is encrypted because it's private."
- One circuit, one provider, called "highly available".
- VPN backup that has never been tested.

**Interviewer follow-up:** *Sanika requires encryption in transit on the warehouse link. What are the options on ExpressRoute?*

**Answer:** MACsec on ExpressRoute Direct ports encrypts at layer 2 between your routers and Microsoft's edge. Otherwise, run an IPsec VPN over the ExpressRoute private peering. And TLS at the application layer still applies to every connection either way.

**Interviewer follow-up:** *When would you not bother with ExpressRoute?*

**Answer:** When the traffic is small, latency-tolerant and mostly HTTPS to public endpoints or through Private Link over VPN. Paying for a circuit for a few admins is waste.

---

### Q21. Azure Firewall or NSGs? Why does HorizonCloud need both?

**Short answer:** **NSGs** are free, distributed, stateful layer-3/4 filters on subnets and NICs: IP, port, protocol, service tags and ASGs. **Azure Firewall** is a managed, central, stateful firewall in the hub: layer 3 to 7, **FQDN** filtering for outbound traffic, threat intelligence, central logging, and DNAT. Its SKUs: **Basic** (about 250 Mbps, fixed 2 instances, threat intel alert-only), **Standard** (autoscale up to 30 Gbps, FQDN and web categories) and **Premium** (TLS inspection, signature IDPS with over 67,000 signatures, URL filtering, up to 100 Gbps). Use NSGs for **segmentation inside spokes** and the firewall for **traffic between spokes, to on-premises and to the internet**.

**Full answer:**

**HorizonCloud's month-6 story.** Sanika needed proof that Horizon Insights' data workers could only reach approved external sites (a model hub, a package feed). NSGs couldn't express "only `*.pypi.org`" because they filter by IP. Azure Firewall Standard in the hub, with a UDR sending spoke egress to it and an application rule allowing just those FQDNs, gave her both the control and the log.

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
| FQDN rules | No | Yes (application rules, and FQDNs in network rules via DNS proxy) |
| Threat intel and IDPS | No | Threat intel (all SKUs); IDPS on Premium |
| Cost | Free | Hourly plus per GB processed |

> 🔗 **Deep dive:** [Chapter 2 · Core networking, load balancing and hybrid connectivity](#azs-networking). The firewall in a hub, forced tunnelling and routing intent are in [Azure: Azure Firewall, the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop).

**What great candidates add:**
- The UDR trap from Tier 1 Q5: private endpoint /32 routes win over `0.0.0.0/0`, so to inspect endpoint traffic the UDR must cover at least the VNet prefix, and network policies must be enabled on the endpoint subnet.
- With Virtual WAN, **routing intent** sends internet and private traffic through the hub firewall without hand-made UDRs.
- Firewall Policy (with rule collection groups) is the modern way to manage rules, and it can be inherited from a parent policy.

**Red flags:**
- "The firewall replaces NSGs."
- An "allow any any" rule collection "for now".
- Premium SKU bought for TLS inspection that's never configured.

**Interviewer follow-up:** *Why not inspect everything with Premium TLS inspection?*

**Answer:** TLS inspection needs an intermediate CA trusted by every client, breaks certificate pinning, adds latency and processing cost, and has privacy implications for some traffic. Use it where the risk justifies it, such as outbound browsing from admin workstations, and exclude categories like banking or health sites.

**Interviewer follow-up:** *A spoke VM can still reach the internet directly after you added the firewall. Why?*

**Answer:** The subnet's route table probably isn't associated, or the VM has an instance-level public IP, or a NAT Gateway on the subnet is giving it a direct path. Check **effective routes** on the NIC: the `0.0.0.0/0` next hop must be the firewall's private IP.

---
## Storage

### Q22. Horizon Shop must keep payment audit records unchangeable for seven years. How does Blob immutability work, and how would you configure it?

**Short answer:** Blob **immutable storage** gives you **WORM** (write once, read many): data can be created and read, but not modified or deleted, until the policy allows it. There are two policy types. **Time-based retention** keeps data immutable for a set period. A **legal hold** keeps it immutable until the hold is removed. Policies apply at **container level** or at **version level** (which needs blob versioning and lets different blobs have different retention). A time-based policy starts **unlocked** (for testing; it can be changed or deleted) and must be **locked** to be compliant; once locked, the retention can be extended but never shortened or removed. For audit records: a dedicated account, version-level WORM, a locked seven-year policy, optional "allow protected append writes" for append blobs, plus RBAC, Private Endpoint, and a resource lock so nobody deletes the account.

**Full answer:**

The analogy: a **museum display case** with a time lock. Anyone can look; nobody can touch until the timer expires, and once the curator has locked the timer, not even the curator can shorten it.

**HorizonCloud's month-3 story.** The auditors asked Horizon Shop to prove that its invoices, payment receipts and payment audit log couldn't be altered by an administrator ([Chapter 3](#azs-storage)). They sat in ordinary containers. Any Storage Blob Data Owner could delete them. Soft delete helps with accidents, not with a malicious insider who also purges. Sanika moved them into WORM containers in the dedicated account `sthorizonshopinvproduks`, with locked retention policies. The append-only audit log gets a container-level policy that allows protected append writes, shown in the commands below.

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
| Granularity | Every blob in the container shares one policy | Per blob version, with a default from the container or account |
| Needs versioning | No | Yes |
| Best for | Simple, uniform retention | Mixed retention, or migrating existing data |

| Setting | Why |
|---|---|
| Dedicated storage account for regulated records | Keeps WORM rules away from everyday data. |
| Locked time-based policy (7 years) | Unlocked policies aren't compliant. |
| Legal hold tags when litigation starts | Holds override expiry until removed. |
| Resource lock (`CanNotDelete`) on the account | A locked WORM policy with data already blocks account deletion, but the lock stops accidental attempts and noise. |
| Lifecycle rules to Cool or Cold for older records | Immutability doesn't stop tier changes. |

```bash
az storage container immutability-policy create -g rg-horizon-shop-prod-uks \
  --account-name sthorizonshopinvproduks -c payment-audit --period 2557 --allow-protected-append-writes true
ETAG=$(az storage container immutability-policy show -g rg-horizon-shop-prod-uks \
  --account-name sthorizonshopinvproduks -c payment-audit --query etag -o tsv)
az storage container immutability-policy lock -g rg-horizon-shop-prod-uks \
  --account-name sthorizonshopinvproduks -c payment-audit --if-match "$ETAG"
```

> 🔗 **Deep dive:** [Chapter 3 · Storage accounts and managed disks](#azs-storage). For why regulated ledgers need WORM, see [Finance: risk, fraud, KYC and AML](#fin-compliance).

**What great candidates add:**
- Microsoft has had immutable Blob storage assessed against regulations such as SEC 17a-4(f); check the current compliance documentation and get your own legal sign-off.
- A locked policy is genuinely irreversible: test retention periods on an unlocked policy first, and never lock a test container with production-length retention.
- Archive tier works with WORM, but archive doesn't support ZRS or GZRS, so check the redundancy you need.

**Red flags:**
- "Soft delete makes it immutable."
- Leaving the policy unlocked and calling it compliant.
- Locking a 7-year policy on a container that also holds temporary files.

**Interviewer follow-up:** *Can you delete the storage account if the policy is locked?*

**Answer:** Not while the container holds blobs protected by a locked policy. You'd have to wait for every blob's retention to expire and delete the blobs first. That's the point, so plan account layout before locking anything.

**Interviewer follow-up:** *Why "allow protected append writes"?*

**Answer:** Append blobs used for logs need new blocks added over time. This setting allows appending new data while still preventing modification or deletion of what's already written, so a log file can grow under WORM.

---

### Q23. Azure Files, Blob Storage or managed disks: how do you choose for each HorizonCloud workload?

**Short answer:** **Managed disks** are **block storage** attached to one VM (or shared by a few with shared disks): the VM's OS and data drives. **Azure Files** is a managed **file share** over **SMB** or **NFS**, mounted by many machines at once, with identity-based access and Azure File Sync for hybrid caching. **Blob Storage** is **object storage** over HTTPS (and optionally NFS 3.0 or ADLS Gen2 with a hierarchical namespace) for unstructured data at huge scale. Choose disks for databases and apps on VMs, Files for "lift and shift" apps that expect a shared drive, and Blob for anything new that stores files, media, backups or a data lake.

**Full answer:**

The analogy: a disk is the **hard drive inside your laptop**; Files is the **shared network drive** everyone maps as `H:`; Blob is a **self-storage warehouse** you reach by address, with as many boxes as you like.

**HorizonCloud's month-4 story.** A legacy report generator, bought rather than built, wrote PDFs to `\\server\reports`. Mangesh tried to rewrite it to use Blob. Rasika stopped him: it wasn't HorizonCloud's code. An Azure Files share, mounted with identity-based access, was a one-hour change. Meanwhile Horizon Learn's videos went to Blob, and the finance reporting SQL Server VM from [Chapter 4](#azs-databases) kept its data on managed disks.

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
| Shared drive for a bought app | Azure Files (Premium for latency) | Entra Kerberos or AD DS identity-based access. |
| Branch office file server | Azure Files with Azure File Sync | Local cache, cloud tiering. |
| Media, backups, logs, data lake | Blob (ADLS Gen2 for analytics) | Tiers, lifecycle, immutability. |
| Many VMs or AKS needing a large shared SAN | Elastic SAN (GA, provisioned in 1 TiB units) | iSCSI; also underpins SQL MI next-gen General Purpose. |

> 🔗 **Deep dive:** [Chapter 3 · Storage accounts and managed disks](#azs-storage).

**What great candidates add:**
- Azure Files doesn't support RA-GRS or RA-GZRS, so read access to a geo-secondary isn't available for shares.
- Premium Files is provisioned (you pay for size whether used or not); Standard is pay-as-you-go. Check the current billing models before sizing.
- Blob with NFS 3.0 or SFTP can replace some file-share use cases at lower cost, but it's object storage underneath: no file locking semantics like SMB.

**Red flags:**
- Storing application uploads on a VM's data disk.
- "Azure Files is just Blob with a different name."
- Using storage account keys to mount shares on every server.

**Interviewer follow-up:** *Why not Blob for the bought report generator?*

**Answer:** The app writes to a UNC path and we can't change its code. Blob needs an SDK or REST calls (or NFS, which a Windows app expecting SMB won't use). Azure Files gives the app the SMB share it expects.

**Interviewer follow-up:** *When would Elastic SAN beat many managed disks?*

**Answer:** When many VMs or AKS clusters need block storage and you'd rather provision a pool of capacity and performance once than size hundreds of disks individually. It suits consolidation of on-premises SAN workloads.

---

### Q24. When would you use Premium SSD v2, and what can't it do?

**Short answer:** **Premium SSD v2** is a managed disk where you set **size, IOPS and throughput independently**, at fine granularity, and change performance without changing size. It suits databases and other IO-heavy data disks where Premium SSD's fixed size-to-performance steps waste money. Limits to remember: it **can't be an OS disk**, it's typically used with **zonal VMs in regions with availability zones**, and it lacks some features Premium SSD has (for example host caching; check the current docs). Use **Premium SSD** for OS disks and workloads that need its features, and **Ultra Disk** for the most extreme latency and IOPS.

**Full answer:**

The analogy: Premium SSD is buying **t-shirt sizes**: a bigger size gives you more of everything. Premium SSD v2 is a **tailor**: chest, length and sleeves measured separately.

**HorizonCloud's month-5 story.** The finance reporting SQL Server VM from [Chapter 4](#azs-databases), `vm-horizon-finrpt01-prod-uks`, needed high IOPS for its log drive but only 256 GB of space. On Premium SSD, getting that IOPS meant buying a much bigger disk. Jeevan spotted that most of the paid capacity was empty. A Premium SSD v2 disk at 256 GB with the IOPS and throughput dialled to what the log needed cost less and could be tuned up during month-end.

| | Premium SSD | Premium SSD v2 | Ultra Disk |
|---|---|---|---|
| Performance model | Tied to size tier, with bursting | Size, IOPS and throughput set separately | Size, IOPS and throughput set separately |
| OS disk | Yes | **No** | No |
| Typical use | OS disks, general data | Databases, analytics, IO-heavy data | Top-tier latency-sensitive workloads |

```bash
az disk create -g rg-horizon-finance-prod-uks -n disk-horizon-finrpt01-sqllog-prod-uks -l uksouth --zone 1 \
  --sku PremiumV2_LRS --size-gb 256 --disk-iops-read-write 12000 --disk-mbps-read-write 400
az disk update -g rg-horizon-finance-prod-uks -n disk-horizon-finrpt01-sqllog-prod-uks --disk-iops-read-write 20000   # month-end
```

> 🔗 **Deep dive:** [Chapter 3 · Storage accounts and managed disks](#azs-storage).

**What great candidates add:**
- Performance changes are online but have limits on how often you can change them; check the current docs.
- Because it's zonal, design HA at the VM level (for example, a SQL Server availability group across zones), not by expecting the disk to move.
- Disk throughput is also capped by the **VM size**; a fast disk on a small VM is throttled at the VM.

**Red flags:**
- "Make the OS disk Premium SSD v2 too."
- Sizing disks only by capacity.
- Forgetting the VM-level IOPS cap.

**Interviewer follow-up:** *The disk shows plenty of IOPS headroom but the database is IO-bound. Why?*

**Answer:** Probably the VM's own uncached IOPS or throughput limit. Check the VM size's disk limits and the "VM uncached IOPS consumed percentage" metric. The fix is a bigger or storage-optimised VM size, not a faster disk.

**Interviewer follow-up:** *Why not Ultra Disk for everything important?*

**Answer:** Ultra is for the most demanding latency and IOPS needs and costs more. Premium SSD v2 covers most production database disks at lower cost with the same independent tuning.

---

## Data

### Q25. Azure SQL Database, SQL Managed Instance or SQL Server on a VM: how do you decide?

**Short answer:** **Azure SQL Database** is a fully managed **database** (PaaS): the best choice for new apps and anything that doesn't need instance-level features. **SQL Managed Instance** is a managed **instance**: near-full SQL Server compatibility (SQL Agent, cross-database queries, CLR, Service Broker, linked servers) inside your VNet, for lift-and-shift. **SQL Server on a VM** gives you the whole OS and engine: for features neither PaaS option supports, specific versions, or third-party software on the same box. Decide by **compatibility first, management effort second, cost third**.

**Full answer:**

**HorizonCloud's month-5 story.** After the spring sale, Kaustubh handed you the data backlog ([Chapter 4](#azs-databases)). Horizon Shop was buying a warehouse management product whose database needs SQL Agent jobs, cross-database queries and a CLR assembly. Mangesh suggested Azure SQL Database for everything. The assessment said no: Managed Instance took the vendor database as-is; the orders database stayed on SQL Database, moved to vCore Hyperscale; and the finance team's reporting tool, whose SSRS reports and SSIS packages must run on the same server as the database, went on a SQL Server VM.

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
| Compatibility | Most features; no instance-level ones | Near-full | Full |
| Network | Private Endpoint | Inside your VNet (delegated subnet) | Your VNet |
| Patching and HA | Microsoft | Microsoft | You (with help from the SQL IaaS extension) |
| Recent news | Hyperscale, serverless, optimized locking on | Next-gen General Purpose GA on Elastic SAN | SQL Server 2025 GA |

**Migration tooling has changed:** Azure Database Migration Service (classic) for SQL Server scenarios retired on 15 March 2026, and Azure Data Studio with its migration extension retired on 28 February 2026. Microsoft points to the MSSQL extension for VS Code and the current DMS; check the current docs for the recommended path.

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). Migration approaches are covered in [Databases: cross-engine and cloud migrations](#db-cloud-migrations).

**What great candidates add:**
- Azure Hybrid Benefit and reservations apply to all three; licence cost often decides between MI and a VM.
- MI's subnet is delegated and sized up front; plan it like any other big network decision.
- Hyperscale can't move back to the DTU model; treat tier changes as one-way unless the docs say otherwise.

**Red flags:**
- "Everything to SQL Database" without an assessment.
- Choosing VMs "for control" and then not patching them.
- Ignoring SQL Agent jobs during a migration plan.

**Interviewer follow-up:** *What's the cheapest way to remove cross-database queries so you can use SQL Database later?*

**Answer:** Usually you can't make it cheap, but you can make it gradual: replace cross-database joins with API calls or replicated read models one feature at a time, consolidate tightly coupled databases into one, and move Agent jobs to Elastic Jobs or Functions. Until then, MI is the right home.

**Interviewer follow-up:** *What does next-gen General Purpose change on Managed Instance?*

**Answer:** It's an upgrade of the General Purpose tier, not a new SKU, with storage on Azure Elastic SAN, giving better storage performance and flexible memory (both GA). Check the current docs for its zone-redundancy status before relying on it.

---

### Q26. Azure Database for PostgreSQL or Cosmos DB for Horizon Insights' new product catalogue service?

**Short answer:** Choose **PostgreSQL** (flexible server) when the data is **relational**: joins, constraints, multi-row transactions, ad hoc SQL, and a scale that fits one primary (with read replicas, or elastic clusters for sharding). Choose **Cosmos DB** when you need **global distribution**, single-digit-millisecond point reads at any scale, multi-region writes, or a schema-flexible document model accessed by key. PostgreSQL 18 is GA on flexible server and PostgreSQL 19 is in preview in one region. The catalogue, with its categories, variants, prices and search filters, is relational: PostgreSQL.

**Full answer:**

**HorizonCloud's month-9 story.** Manasi's team wanted Cosmos DB for the catalogue because "it scales". Kaustubh asked about the queries. They were joins and filters across categories, brands and price bands, and the business wanted ad hoc reporting. Cosmos DB would have needed denormalised copies and cross-partition queries. PostgreSQL flexible server, General Purpose, with PgBouncer and read replicas, fit the shape. Cosmos DB stayed where [Chapter 4](#azs-databases) put it: the Insights assistant's per-learner activity events and chat history, written in both UK South and West Europe.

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
| Model | Relational, SQL | JSON documents, partitioned |
| Transactions | Full ACID across tables | Within one logical partition |
| Scale | Scale up, read replicas, elastic clusters | Scale out by partition, globally |
| Pooling | Built-in PgBouncer on port 6432 (General Purpose and Memory Optimized) | Not needed |
| Vector search | pgvector and pg_diskann | DiskANN, GA |
| Versions and tiers | PostgreSQL 18 GA; 19 preview (East Asia only) | API-based, no versions |

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). For PostgreSQL pooling and partitioning, read [Databases: PostgreSQL indexes, partitioning and pooling](#db-postgres-scale).

**What great candidates add:**
- On PostgreSQL 18 in flexible server, `io_method = io_uring` can't be configured.
- PostgreSQL 13 and older are in extended support on flexible server; PostgreSQL 14 left community support in November 2026, so plan upgrades.
- Cosmos DB's cost scales with RUs per operation; a relational workload forced into it usually costs more and is harder to query.

**Red flags:**
- "NoSQL scales, SQL doesn't."
- No connection pooling for a PostgreSQL app with many instances.
- Picking a preview major version for production.

**Interviewer follow-up:** *The catalogue outgrows one PostgreSQL primary. What then?*

**Answer:** First, read replicas and caching for read-heavy load. If writes or size outgrow one node, elastic clusters (managed Citus) give row- or schema-based sharding with online rebalancing. Choose the distribution column carefully, usually the tenant or catalogue partition.

**Interviewer follow-up:** *Why use PgBouncer's transaction pooling?*

**Answer:** PostgreSQL uses a process per connection, so thousands of app connections waste memory. Transaction pooling shares a small pool of server connections across many clients. The catch: session-level features (some prepared statements, advisory locks held across transactions, `SET` without `LOCAL`) don't survive across transactions.

---

### Q27. Azure Cache for Redis is retiring. How would you plan HorizonCloud's migration to Azure Managed Redis?

**Short answer:** Know the dates: **Enterprise and Enterprise Flash retire on 31 March 2027** (disabled from 1 April 2027), and **Basic, Standard and Premium on 30 September 2028** (disabled from 1 October 2028). Migrate to **Azure Managed Redis**, choosing a tier by memory-to-vCPU ratio (Memory Optimized 8:1, Balanced 4:1, Compute Optimized 2:1, or Flash Optimized in preview, which has **no vector search**). The plan: inventory every cache and its features, map each to an AMR tier and size, change client configuration (endpoint, port, clustering behaviour, authentication), and cut over with the least risky method for each cache's data: **cold start** for pure caches, **dual-write** or **export and import** for caches with data you can't easily rebuild.

**Full answer:**

**HorizonCloud's month-5 story.** Rasika forwarded the retirement notice ([Chapter 4](#azs-databases)), and Jeevan's tracker listed five caches: three Premium, one per product, that Mangesh had created in month 1 for sessions and the product catalogue, and two Standard dev caches. None was on Enterprise, so nothing was due before 2028. Rasika moved anyway: Manasi needed a semantic cache with vector search for the Insights assistant, and building it on a retiring service would have meant migrating twice. Azure Managed Redis became the standard in month 5, the three Premium caches moved to one shared cache in month 6, and the semantic cache went live in month 7.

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
| Three Premium caches, one per product | Sessions and product catalogue | One shared Balanced cache, HA, `amr-horizon-cache-prod-uks` | Catalogue: cold start in a quiet hour. Sessions: dual-write for a session lifetime, or accept one re-login |
| None (new) | AI assistant semantic cache | Balanced or Memory Optimized with RediSearch, **not** Flash, `amr-horizon-semcache-prod-weu` | Built new; nothing to migrate |
| Two Standard dev caches | Dev and test | Smallest suitable tier, HA off | Recreate |

**Client changes to check (check the current docs for each):**

- The hostname and **port** differ from Azure Cache for Redis.
- The **clustering policy** affects how clients connect: some policies need a cluster-aware client, others present a single endpoint.
- Prefer **Entra ID authentication** with managed identity over access keys.
- Modules: RediSearch (vector search and the APIM semantic cache) isn't available on Flash Optimized.

> **Watch out!** A Microsoft Learn snippet suggests new caches may be blocked for existing customers from 1 October 2026; that's unconfirmed. Don't plan a migration that depends on creating new Azure Cache for Redis instances as a staging step.

> 🔗 **Deep dive:** [Chapter 4 · Relational, NoSQL and caching databases](#azs-databases). Tier 1 [Q16](#azs-interview-tier1) covers Azure Managed Redis tiers.

**What great candidates add:**
- Size from **observed** metrics: used memory, operations per second, connected clients, and server load at peak, plus headroom.
- Plan a rollback: keep the old cache running read-only until the new one has been stable through a peak.
- Treat this as a chance to fix design debt: key naming, TTLs, eviction policy and stampede protection.

**Red flags:**
- "It's the same Redis, just change the connection string."
- Moving the AI semantic cache to Flash Optimized to save money.
- Waiting for the 2028 date for every cache, including Enterprise ones.

**Interviewer follow-up:** *How do you migrate session data without logging every shopper out?*

**Answer:** Dual-write: the app writes sessions to both caches and reads from the old one. After one full session lifetime (say 30 minutes), every active session exists in the new cache, so you flip reads to the new cache, watch for errors, then stop writing to the old one.

**Interviewer follow-up:** *Why not just export an RDB file and import it?*

**Answer:** That works for some tier combinations and is fine for data that changes slowly, but writes after the export are lost unless the app is paused. For live, fast-changing data, dual-write avoids the gap. Check the current docs for which import and export paths are supported between the services.

---
## Integration

### Q28. Service Bus, Event Grid or Event Hubs: how do you choose, and where does each fit at HorizonCloud?

**Short answer:** They solve different problems. **Service Bus** carries **commands and business messages** that must be processed: queues, topics, sessions, dead-lettering, transactions. **Event Grid** routes **discrete events** ("a blob was created", "an order shipped") to many subscribers with push delivery and filtering; its **Standard** tier (namespaces) adds pull delivery and an **MQTT broker** (v3.1.1 and v5.0), while **Basic** covers custom and system topics with push. **Event Hubs** ingests **streams** of telemetry at high throughput into partitions that consumers read and replay at their own pace, with a Kafka endpoint on Standard and above. Rule of thumb: **"do this"** goes to Service Bus, **"this happened"** to Event Grid, **"here's a firehose"** to Event Hubs.

**Full answer:**

The analogy: Service Bus is **recorded post** (someone must sign for it). Event Grid is a **news alert** sent to everyone who subscribed to the topic. Event Hubs is a **CCTV recorder**: everything is written to tape, and anyone can rewind and watch from any point.

**HorizonCloud's month-6 story.** Months earlier, Mangesh had wired order fulfilment through an Event Grid custom topic, because it was the first thing in the portal that said "events": each new order went to the warehouse service's webhook. During a long weekend of warehouse maintenance, Event Grid's retries ran out, no dead-letter destination had been configured, and 41 orders vanished ([Chapter 5](#azs-integration)). "Fulfil this order" is a command that must be processed once, so it moved to a Service Bus queue. Event Grid still announces "order shipped" to the email and analytics services, and Event Hubs ingests Horizon Insights' clickstream.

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
| Message meaning | Command or business message | Discrete fact | Stream of facts |
| Delivery | Pull, peek-lock | Push (Basic and Standard); pull (Standard namespaces) | Pull by partition and offset |
| Ordering | Sessions | No | Per partition |
| Replay | No (once completed) | No | Yes, within retention |
| Dead-lettering | Built in | To a storage container | Not applicable |
| Tiers | Basic, Standard, Premium | Basic, Standard | Basic, Standard, Premium, Dedicated |

> 🔗 **Deep dive:** [Chapter 5 · Messaging, events, APIs and workflows](#azs-integration). For a full decision framework across brokers, read [Messaging: three products, three promises](#messaging-choosing/h-three-products-three-promises).

**What great candidates add:**
- Event Hubs Basic has no Kafka endpoint; Kafka clients need Standard, Premium or Dedicated.
- Event Hubs Standard self-serves up to 20 throughput units (up to 40 by support request); beyond that, Premium processing units or Dedicated capacity units.
- A common pairing is **Event Grid for notification plus Service Bus for work**: Event Grid delivers "blob created" into a Service Bus queue, which gives you dead-lettering and controlled consumption.

**Red flags:**
- Using Event Grid for commands that must be processed.
- Using Event Hubs as a work queue with per-message acknowledgement.
- "Event Hubs and Kafka are completely different, so we can't move."

**Interviewer follow-up:** *When is Event Grid's MQTT broker the right answer?*

**Answer:** When many devices or clients publish and subscribe over MQTT, such as warehouse scanners or IoT sensors, and you want a managed broker that can route messages on to Azure services. It needs the Standard tier (namespaces).

**Interviewer follow-up:** *A consumer of Event Hubs falls a day behind. What happens to the data?*

**Answer:** Nothing, as long as the lag stays inside the retention period; it's still there to read from the stored offset. If lag exceeds retention, the oldest events are gone. Alert on consumer lag, and turn on Capture if you need a permanent copy.

---

### Q29. Which API Management tier would you choose for HorizonCloud, and what changed with the v2 tiers?

**Short answer:** APIM has **classic tiers** (Consumption, Developer, Basic, Standard, Premium) and **v2 tiers** (Basic v2, Standard v2, Premium v2), all GA; **Premium v2** went GA in **November 2025** and is in 35 regions as of November 2026. v2 tiers deploy faster and scale faster. **Basic v2 and Standard v2 scale to 10 units; Premium v2 to 30.** Network isolation and multi-region needs usually decide the tier: Standard v2 for most production APIs that need outbound VNet integration, Premium v2 for full network isolation, higher scale and enterprise features. Developer is for non-production only (no SLA). For AI traffic, the **AI gateway policies** (`llm-token-limit`, `llm-emit-token-metric`, semantic caching, `llm-content-safety`) are on most tiers, but `llm-token-limit` isn't on Consumption, and Anthropic Messages API support is on v2 tiers only.

**Full answer:**

**HorizonCloud's month-6 story.** In the same week, a marketplace partner wanted to sell Horizon Learn courses through its own app, and the AI assistant's token bill doubled with nobody able to say which team caused it ([Chapter 5](#azs-integration)). Both needed a gateway. Mangesh's first suggestion was the Developer tier, because it was cheapest; Developer has no SLA. Every backend behind the gateway is private, so Rasika chose **Premium v2 with VNet injection** for production, `apim-horizon-prod-uks`, and kept Developer for testing policies.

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
| Testing and policy development | Developer (no SLA) |
| Small, public, low-volume API | Basic v2 or Consumption |
| Production APIs that only need outbound VNet integration to private backends | Standard v2 |
| Full isolation (VNet injection), high scale, multi-region | Premium v2 (or classic Premium where its features are still needed). HorizonCloud's choice, because its private-by-default standard keeps the gateway itself off the internet |

**Configuration points:** managed identity to call backends and Key Vault; `validate-jwt` on every API; rate limits keyed on a validated claim; backend pools with circuit breakers for model endpoints (up to 30 backends per pool; not on Consumption); Application Insights logging with sampling.

> 🔗 **Deep dive:** [Chapter 5 · Messaging, events, APIs and workflows](#azs-integration). For gateway patterns, read [Services: gateways, APIs and discovery](#services-gateways), and for AI gateway policies, [LLMOps: AI FinOps and semantic caching](#llmops-finops).

**What great candidates add:**
- v2 networking differs from classic: check whether you need **VNet integration** (outbound to private backends) or **VNet injection** (the gateway inside your network) and which tier provides it, in the current docs.
- `llm-token-limit` returns 429 when tokens-per-minute is exceeded and 403 when a quota is exhausted; counters are per gateway.
- The semantic cache needs Azure Managed Redis (non-Flash) or another RediSearch-compatible cache.

**Red flags:**
- Developer tier in production.
- Choosing a tier without checking the networking model.
- Passing API keys for Foundry models through the gateway instead of using managed identity.

**Interviewer follow-up:** *How would APIM spread load across two model deployments in different regions?*

**Answer:** A backend pool with priority or weights: the West Europe Foundry deployment ([Chapter 8](#azs-ai-data)) at priority 1, the failover region's deployment at priority 2, and a circuit breaker on 429s that honours `Retry-After`. Lower-priority backends only get traffic when the higher-priority ones have tripped.

**Interviewer follow-up:** *Why is token limiting at the gateway better than in each app?*

**Answer:** One place enforces per-team or per-tenant budgets across every app, using a consistent key, and emits token metrics for chargeback. Per-app limits drift and can't see total consumption.

---

### Q30. Logic Apps or Azure Functions for HorizonCloud's supplier onboarding workflow?

**Short answer:** **Logic Apps** is a **low-code workflow** service with hundreds of managed **connectors** (Office 365, SAP, Salesforce, SFTP and many more), a visual designer, built-in retries and run history. **Functions** is **code**: you write the logic, with full control, unit tests and any library. Choose Logic Apps when the work is mostly **orchestrating connectors** and business users benefit from seeing the flow. Choose Functions (or Durable Functions) when the work is mostly **custom logic**, heavy computation, or performance-sensitive. Logic Apps has **Consumption** (multitenant, one workflow per resource, pay per action) and **Standard** (single-tenant, many workflows, VNet integration, can run on ASEv3 or hybrid). **Agent workflows** that call models are available: preview in Consumption, and in Standard using Azure OpenAI or a Foundry project (the Foundry option is preview).

**Full answer:**

**HorizonCloud's month-7 story.** Supplier onboarding meant: receive a form, create a record in the ERP, send a DocuSign-style agreement, wait days for signature, create the supplier in the finance system, and email the buyer. Mangesh wrote it as a Function with polling loops and custom retry code; it lost state whenever it was redeployed. The same flow in Logic Apps Standard was mostly connectors, with one Function for the custom risk-scoring step.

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
| Authoring | Designer and JSON definition | Code |
| Strength | Connectors, long waits, run history | Custom logic, performance, testing |
| Long-running | Native (workflows can wait days) | Durable Functions |
| Hosting | Consumption or Standard | Flex Consumption, Premium, Dedicated, Container Apps |

> 🔗 **Deep dive:** [Chapter 5 · Messaging, events, APIs and workflows](#azs-integration).

**What great candidates add:**
- Logic Apps Standard runs on the Functions runtime, so you can mix stateful and stateless workflows and deploy them through the same CI/CD.
- Consumption suits small, occasional workflows; Standard suits many workflows, private networking or predictable cost.
- Agent workflows are promising, but keep a human approval step for actions with financial impact.

**Red flags:**
- Writing polling loops in a plain Function to wait for days.
- 200-step Logic Apps full of inline code that nobody can test.
- Consumption Logic Apps with private-network requirements.

**Interviewer follow-up:** *When would you choose Durable Functions instead of Logic Apps?*

**Answer:** When the orchestration is mostly code (fan-out over thousands of items, complex compensation, heavy computation) and developers own it, with unit tests and code review. Logic Apps wins when connectors and visibility for business users dominate.

**Interviewer follow-up:** *How do you deploy Logic Apps Standard safely?*

**Answer:** As code: workflow definitions in Git, parameters and connections per environment, deployed through a pipeline to a slot or staging app, with managed identity for connections where supported.

---

### Q31. Azure Data Factory or Fabric Data Factory for Horizon Insights' new pipelines?

**Short answer:** **ADF is still supported** with no retirement date, but Microsoft calls **Fabric Data Factory** the next generation and recommends it for **new** work. Fabric Data Factory includes pipelines (no publish step, no datasets; **connections** replace linked services), **Dataflow Gen2**, **Copy job** (with CDC and SCD Type 2, GA September 2026), **Apache Airflow job**, **dbt job** and **mirroring**. About 90% of ADF activities exist in Fabric; **SSIS has no Fabric equivalent yet**. The self-hosted IR becomes the **on-premises data gateway**; the ADF managed VNet maps most closely to the **VNet data gateway**. For Horizon Insights, already on Fabric for analytics: **Fabric Data Factory**. Existing ADF pipelines stay on ADF until there's a reason to move, using the "mount ADF in Fabric" option and the migration tooling.

**Full answer:**

**HorizonCloud's month-6 story.** Mangesh's factory, `adf-horizon-supply-prod-uks`, had run the supplier price feeds since month 3 ([Chapter 5](#azs-integration)). Then the finance team asked for the nightly ERP extract, and the new Horizon Insights work was planned in Fabric. Running two orchestrators meant two sets of connections, monitoring and skills. The decision: new pipelines in Fabric Data Factory, starting with the ERP extract as an incremental Copy job through an on-premises data gateway; the existing ADF pipelines mounted in Fabric for visibility and migrated in waves, starting with simple copy pipelines. Shop orders don't need a pipeline at all: they reach OneLake through mirroring ([Chapter 8](#azs-ai-data)).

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
| Mapping Data Flows | Dataflow Gen2 "MDF transforms" via the upgrade path |
| Managed Airflow | Apache Airflow job |
| SSIS | No equivalent yet |

> 🔗 **Deep dive:** [Chapter 8 · AI and data analytics services](#azs-ai-data). For orchestration choices in depth, read [Data Engineering: Azure Data Factory and choosing an orchestrator](#de-adf-orchestration).

**What great candidates add:**
- ADF's Workflow Orchestration Manager (managed Airflow) has accepted no new instances since 1 January 2026; the Fabric Apache Airflow job is its successor, though its docs listed only Airflow 2.10.5 at the time of writing, so check Airflow 3 support.
- ADF Memory Optimized data flows retire on 1 April 2027; move them to General Purpose.
- Fabric's managed private endpoints for Data Factory were "to be determined" on the comparison page; check private networking needs before moving sensitive pipelines.

**Red flags:**
- "ADF is retired, we must migrate everything now."
- Moving SSIS packages to Fabric without a plan for them.
- New pipelines on ADF when the rest of the platform is on Fabric.

**Interviewer follow-up:** *What stays on ADF?*

**Answer:** SSIS workloads (on the Azure-SSIS IR), pipelines that depend on ADF managed VNet private endpoints, and anything stable and low-value to move. Migrate when there's a benefit, not just because Fabric exists.

**Interviewer follow-up:** *How would you load changed rows from Azure SQL every 15 minutes in Fabric?*

**Answer:** A Copy job in incremental mode, using CDC or a watermark column, writing with merge (or SCD Type 2 if history is needed) into the lakehouse, on a 15-minute schedule, through a gateway if the source is private.

---

## Security and governance

### Q32. Microsoft Entra ID or Entra External ID for HorizonCloud's staff, shoppers and suppliers?

**Short answer:** **Microsoft Entra ID (workforce tenant)** is for **staff** and the apps they use, with Conditional Access, PIM and device compliance. **Entra External ID** in an **external tenant** is for **customers**: shoppers and learners signing up with email, social accounts or passkeys, with your own branding and user flows. **B2B collaboration** in the workforce tenant is for **partners and suppliers** who need access to internal apps with their own identities. **Azure AD B2C** reached end of sale for new customers on 1 May 2025 and is supported until at least May 2030 with no new features, so new customer identity goes to External ID.

**Full answer:**

**HorizonCloud's month-6 story.** In month 2, Mangesh had followed an old Azure AD B2C tutorial, found he couldn't create a new B2C tenant, and built a home-grown username-and-password table in Azure SQL rather than block the launch. Inviting shoppers as guests into the staff tenant, the other easy option in the portal, would have been worse: customers in staff people-search, and Conditional Access written for employees applied to them. When the insurer's questionnaire arrived in month 6 ([Chapter 6](#azs-security)), HorizonCloud owned password resets, lockouts and breach response for 40,000 shoppers. Sanika moved shoppers and learners to an External ID external tenant and kept suppliers as B2B guests in the workforce tenant.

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
| Suppliers and partners | B2B guests in workforce tenant | Use their own organisation's identity; access reviews. |
| Shoppers and learners | External tenant | Self-service sign-up, branding, scale, separation from staff. |

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). For the protocol details, read [Security: Entra ID, External ID and authorisation](#sec-entra-authz).

**What great candidates add:**
- External ID also offers **native authentication**, where the app renders its own screens for supported methods; it trades away some browser-based protections, so use it deliberately.
- Separate tenants mean separate Conditional Access, separate admin roles and separate audit logs, which is good isolation.
- Existing B2C tenants keep working, so migration can be planned rather than rushed.

**Red flags:**
- Customers as guests in the workforce tenant.
- Starting a new B2C tenant in 2026.
- One app registration shared across both tenants.

**Interviewer follow-up:** *A supplier needs to upload invoices to a Horizon Shop portal used by staff. B2B or External ID?*

**Answer:** B2B in the workforce tenant. The supplier is a business partner using an internal app, and B2B lets them sign in with their own company identity, under your access reviews and Conditional Access.

**Interviewer follow-up:** *What does the external tenant give you that B2C didn't?*

**Answer:** It's the current, actively developed platform: Entra admin experience, newer authentication methods and features, and alignment with the rest of Entra. B2C gets no new features.

---

### Q33. Which Microsoft Defender for Cloud plans would you turn on for HorizonCloud, and why not all of them?

**Short answer:** Defender for Cloud has two layers. **Posture management**: **Foundational CSPM** (free: secure score and recommendations) and **Defender CSPM** (paid: attack path analysis, cloud security explorer, agentless scanning, data and AI posture, and the CIEM capability that replaced the retired Entra Permissions Management). **Workload protection plans**: Defender for **Servers** (Plan 1 and Plan 2), **Containers**, **AI Services** (billed per 1K tokens), **Storage** (with malware scanning), **Databases**, **APIs**, **App Service** and **Key Vault**. Turn on plans where you have that workload and where the detections change what you'd do. For HorizonCloud: Defender CSPM, Servers Plan 2 on the warehouse VMs, Containers, Storage with malware scanning on upload accounts, Databases, Key Vault, and AI Services for the assistant.

**Full answer:**

**HorizonCloud's month-6 story.** When the insurer's questionnaire arrived ([Chapter 6](#azs-security)), Defender for Cloud was still on its free tier and nobody read its alerts. Sanika's first move was to turn on every plan in every subscription. The first bill surprised Jeevan: Defender for Servers covered dozens of short-lived dev VMs, and malware scanning ran on internal log accounts. They moved to a plan-by-workload approach, enabled through Azure Policy at the management-group level, with dev subscriptions on a lighter set.

| Plan | Turn on when | HorizonCloud choice |
|---|---|---|
| Defender CSPM | You need attack paths and data or AI posture | Yes, production subscriptions |
| Servers Plan 1 or 2 | You run VMs | Plan 2 on production VMs |
| Containers | You run AKS, ACA or registries | Yes |
| Storage | Accounts receive untrusted uploads | Yes, malware scanning on upload accounts |
| Databases | SQL, PostgreSQL, Cosmos DB | Yes |
| AI Services | You run model deployments | Yes, for Horizon Insights |
| APIs | APIM-fronted APIs | Plan sized to API count |

> 🔗 **Deep dive:** [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). For AI-specific threats, see [LLMOps: guardrails and red teaming](#llmops-guardrails).

**What great candidates add:**
- Enable plans with **Azure Policy** (or the built-in initiative) so new subscriptions don't silently miss protection.
- Defender alerts are only useful if someone reads them: route them to Sentinel or the incident process.
- Entra Permissions Management retired on 1 November 2025; its CIEM capability moved into Defender for Cloud.

**Red flags:**
- "Secure score is 90%, so we're secure."
- Every plan everywhere with no owner for the alerts.
- No malware scanning on accounts that take customer uploads.

**Interviewer follow-up:** *Why does malware scanning matter for Horizon Learn's upload account?*

**Answer:** Instructors upload files that students download. A malicious file would be distributed through HorizonCloud's own domain. On-upload scanning flags or quarantines it before anyone downloads it.

**Interviewer follow-up:** *What does Defender for AI Services detect?*

**Answer:** Threats against model deployments, such as jailbreak and prompt-injection attempts, sensitive-data exposure and unusual usage patterns, surfaced as security alerts. It complements, not replaces, the guardrails in the application. Check the current docs for the detection list.

---

### Q34. What changed with Microsoft Purview in late 2026, and what should HorizonCloud do?

**Short answer:** On **12 November 2026** Microsoft announced the retirement of **Purview data governance**: **Unified Catalog, Data Map, Workflows and classic Azure Purview governance**. End of support is **12 November 2027**, no new governance accounts can be created, and existing capabilities are in maintenance mode. Governance and discovery move to the **Fabric OneLake catalog**. **Purview data security and compliance are not affected**: sensitivity labels, DLP, information protection, audit and **DSPM for AI** continue. HorizonCloud should stop building on the governance features, plan catalog and lineage needs on the OneLake catalog, and keep investing in labels, DLP and DSPM for AI.

**Full answer:**

**HorizonCloud's month-6 story.** Since month 4, Manasi had been building a Purview Unified Catalog rollout for Horizon Insights, with governance domains, data products and data-quality rules across the lakehouse and Azure SQL. In month 6, on 12 November 2026, the retirement was announced ([Chapter 6](#azs-security)). The work wasn't wasted: the glossary, ownership and classification decisions carry over. But the tool changed.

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
| Unified Catalog, Data Map, Workflows | Retiring, end of support 12 November 2027 | No new investment; plan the move to the OneLake catalog |
| Data quality in Unified Catalog | Part of the retiring governance experience | Rebuild rules in Fabric or Databricks quality tooling |
| Sensitivity labels, DLP, audit | Not affected | Keep and extend |
| DSPM for AI | Not affected; a unified DSPM is in preview | Use it to watch AI assistant data exposure |

> 🔗 **Deep dive:** [Chapter 8 · AI and data analytics services](#azs-ai-data) and [Chapter 6 · Identity, secrets, security posture and governance](#azs-security). For AI governance, see [LLMOps: AI governance and compliance](#llmops-governance).

**What great candidates add:**
- Lineage from sources outside Fabric (for example, scan-based lineage from Databricks or Snowflake) needs a new home; check what the OneLake catalog covers before committing.
- Purview naming has moved before: "AI Hub" became "DSPM for AI" at GA, and a new unified DSPM renames older experiences "classic". Read current docs, not last year's slides.
- Governance is a practice (owners, glossary, quality rules), not a product; the practice survives the tool change.

**Red flags:**
- "Purview is retiring, so labels and DLP are going too."
- Starting a new Unified Catalog rollout in 2027.
- No inventory of what currently depends on Data Map scans.

**Interviewer follow-up:** *What's the first thing you'd do this week?*

**Answer:** An inventory: which Purview governance features are in use (scans, lineage, glossary, data quality, access policies), who depends on them, and which data sources sit outside Fabric. That tells you what the OneLake catalog must cover and what needs another tool.

**Interviewer follow-up:** *Does this affect Horizon Insights' AI assistant controls?*

**Answer:** No. Sensitivity labels, DLP and DSPM for AI are part of Purview's security and compliance side, which isn't retiring. Those controls keep working.

---
## Operations and AI

### Q35. Azure Managed Grafana or Azure Workbooks for HorizonCloud's dashboards?

**Short answer:** **Workbooks** are built into Azure Monitor: interactive reports over metrics, logs and Azure Resource Graph, stored as Azure resources, with no extra service to run. They're ideal for **Azure-centric** operational reports and runbooks. **Azure Managed Grafana** is a managed Grafana instance for **multi-source** dashboards (Azure Monitor, managed Prometheus, Log Analytics, plus other clouds and data sources), with Grafana's alerting and a big ecosystem. Grafana 12 is available for new and upgraded instances. Use the **Standard** tier: **Essential is deprecated**, no new Essential workspaces can be created, and it's fully deprecated by **31 March 2027**. HorizonCloud uses Workbooks for Azure resource health reports and Managed Grafana for the AKS and Container Apps dashboards built on Prometheus.

**Full answer:**

**HorizonCloud's month-9 story.** After the Black Friday rehearsal ([Chapter 7](#azs-observability-devops)), the platform team had twenty Workbooks; the Horizon Learn team, coming from a Kubernetes background, wanted Grafana dashboards over Prometheus metrics. Both were right. Rasika's standard: Workbooks for Azure-native reports and troubleshooting guides; Managed Grafana Standard for cross-source and Prometheus dashboards. No Essential instances, because of the deprecation.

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
| Hosting | Built into the portal | Managed instance you pay for |
| Data sources | Azure Monitor, Log Analytics, Resource Graph and other Azure sources | Azure plus many third-party sources |
| Best for | Azure operational reports, guided troubleshooting | Prometheus, multi-cloud, team dashboards |
| Access | Azure RBAC | Entra sign-in with Grafana roles |

> 🔗 **Deep dive:** [Chapter 7 · Observability, DevOps and developer platform services](#azs-observability-devops). For dashboards in an SRE practice, see the Observability and SRE track's [Azure Monitor chapter](#sre-azure-monitor).

**What great candidates add:**
- Grafana's managed identity needs Monitoring Reader (and the right data roles) on the subscriptions and workspaces it reads.
- Dashboards as code: Grafana JSON and Workbook ARM or Bicep templates in Git, deployed by pipeline.
- Workbooks status hasn't changed recently as far as the public docs show, but check the current docs.

**Red flags:**
- Creating new Grafana Essential instances.
- Two tools showing different numbers for the same SLO, because the queries differ.
- Hand-built dashboards nobody can recreate.

**Interviewer follow-up:** *An existing Essential instance must move. What's involved?*

**Answer:** Upgrade or recreate it on Standard, choose Grafana 12 if your plugins and dashboards are compatible, re-check identity and data source permissions, and export and import dashboards as JSON. Do it well before 31 March 2027.

**Interviewer follow-up:** *Why not just build everything in Workbooks to avoid another service?*

**Answer:** For Azure-only data, that's fine. For Prometheus-heavy Kubernetes metrics and dashboards shared with teams who know Grafana, Managed Grafana is the better tool. Pick by data source and audience.

---

### Q36. Explain the Microsoft Foundry model deployment types. Which would HorizonCloud use for its AI assistant?

**Short answer:** A deployment type decides **where requests are processed** and **how capacity is billed**. **Standard (regional)** processes in one region, pay per token. **Global Standard** routes to any region worldwide for the best availability and quotas, pay per token. **Data Zone Standard** keeps processing inside a data zone (for example the EU), pay per token. **Batch** variants process large asynchronous jobs at lower cost within a target window. **Provisioned** (global, data zone or regional) reserves throughput in **provisioned throughput units (PTUs)** for predictable latency, and **spillover** can send overflow to a Standard deployment of the same model. There's also a **Developer** type for evaluating fine-tuned models. Check the current docs for the exact list per model. For HorizonCloud's EU and UK customers, the assistant uses **Data Zone Standard** where the data-residency policy allows it, with a **provisioned** deployment added once traffic is steady, and spillover to Standard. Call it through the **v1 API** with the **Responses API**, and use current models (GPT-6.x or GPT-5.6; the o-series retired on 19 November 2026).

**Full answer:**

**HorizonCloud's month-11 story.** During the rebuild ([Chapter 8](#azs-ai-data)), the first test deployment of Horizon Insights' assistant went on Global Standard, because that had the most quota. Sanika then asked where prompts containing customer order details were processed. "Anywhere in the world" didn't pass the data-protection review. Manasi put `assistant-default` (`gpt-5.6-terra`) on Data Zone Standard for the EU, in `aif-horizon-prod-weu`. The long analytical tasks behind `assistant-deep` (`gpt-6.2-sol`) were steady and latency-sensitive in the working day, so Jeevan modelled PTUs against pay-per-token and they gave it a provisioned deployment, with spillover to a Data Zone Standard deployment of the same model. Ticket classification runs on `classifier` (`gpt-5.4-nano`).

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
| Standard (regional) | One region | Per token | Models only offered regionally |
| Global Standard | Any region | Per token | Non-personal workloads that need the highest quota |
| Data Zone Standard | Within a data zone | Per token | The assistant's default |
| Global or Data Zone Batch | As above, asynchronous | Per token, discounted | Nightly summarisation of support tickets |
| Provisioned | Global, data zone or regional | Reserved PTUs | Steady daytime assistant traffic |
| Developer | Varies | Per token | Evaluating fine-tuned models |

**Configuration points:** Entra ID authentication with managed identity, no keys; the v1 endpoint (`/openai/v1/`) with the standard OpenAI client; spillover configured on the provisioned deployment; token metrics through APIM; content filters and guardrails configured per deployment.

> 🔗 **Deep dive:** [Chapter 8 · AI and data analytics services](#azs-ai-data). For model choice and calling conventions, read the Azure AI Playbook: [choosing and customising models](#azure-models) and [calling the model](#azure-api-calls).

**What great candidates add:**
- Check whether your region belongs to the data zone you need: UK South isn't in the EU, so confirm which data zone and regions apply to UK data in the current docs.
- Spillover traffic is billed at Standard rates and shows up with an `IsSpillover` metric split and response headers.
- Model retirements are frequent. GPT-4o and GPT-4.1 are deprecated or legacy with 2027 retirement dates, so plan upgrades as routine work.

**Red flags:**
- "Global Standard for everything" with personal data and no residency review.
- PTUs bought before measuring real traffic.
- Using retired o-series model names in new code.

**Interviewer follow-up:** *How do you decide between pay-per-token and PTUs?*

**Answer:** Measure tokens per minute over a typical week. If usage is high and steady enough that reserved capacity costs less than the same tokens on Standard, and you need predictable latency, PTUs win. Keep Standard for spikes through spillover. Re-check after every model change, because token efficiency changes.

**Interviewer follow-up:** *Why the Responses API over Chat Completions?*

**Answer:** Microsoft recommends it for Azure OpenAI models, and some newer models only accept function tools on the Responses API. It also supports stored responses and newer features. Chat Completions on v1 remains useful for models from other providers.

---

### Q37. Which Azure AI Search tier and capacity would you choose for Horizon Learn's course search and the assistant's retrieval?

**Short answer:** Azure AI Search is now branded **Foundry IQ (Azure AI Search)**. It has two pricing models. **Dedicated** services are billed in **search units** (SU = replicas × partitions) on tiers **Free, Basic, S1, S2, S3, S3 HD, L1 and L2**. **Serverless** is billed in **compute units plus storage** (billing began on 13 September 2026). **Partitions** add storage and vector index quota; **replicas** add query throughput and availability. Limits that drive the choice: indexes per service, vector index quota per partition (for new services in most regions: about 5 GB on Basic, 35 GB on S1, 150 GB on S2, 300 GB on S3), and request limits. Agentic retrieval and document-level access control are GA in REST API **2026-10-01**. For Horizon Learn: **S1 with 2 replicas** to start (more replicas for a read-write availability SLA; check the current docs), adding partitions as vector data grows.

**Full answer:**

**HorizonCloud's month-11 story.** Mangesh had built the first search on a Basic service. When the assistant started indexing lecture transcripts with embeddings, the vector index quota filled within weeks, and Basic's limits on indexes and partitions blocked growth. Manasi sized it properly: vectors per chunk × dimensions × bytes, plus overhead, compared with the per-partition quota. They moved to S1, `srch-horizon-insights-prod-weu` ([Chapter 8](#azs-ai-data)), with two replicas and one partition, and used scalar quantisation to keep the vectors inside that partition's quota; the next partition is added when the sizing maths says so.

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
| Free | Learning | Never production |
| Basic | Small indexes, low cost | Small apps with little vector data |
| S1 to S3 | General purpose, more partitions and quota as you go up | Most production search and RAG |
| S3 HD | Many small indexes | Multi-tenant SaaS with an index per tenant |
| L1, L2 | Storage optimised | Large, rarely changing corpora |
| Serverless | Pay for compute units and storage | Variable or new workloads; check feature parity in the current docs |

> 🔗 **Deep dive:** [Chapter 8 · AI and data analytics services](#azs-ai-data). For index design and retrieval quality, read [RAG: embeddings and vector indexes](#rag-embeddings-indexes) and [hybrid search and reranking](#rag-hybrid-rerank).

**What great candidates add:**
- HNSW is the only approximate algorithm in AI Search; vector compression (scalar or binary quantisation) stretches the quota a long way.
- The semantic ranker reranks only the top 50 results and scores 0 to 4; don't set thresholds too finely.
- Native document-level ACLs (ADLS Gen2, Blob RBAC, SharePoint, push ACLs) are GA, but ACLs are indexed snapshots, so revocation isn't instant.

**Red flags:**
- Sizing by document count without computing vector storage.
- One replica in production.
- Assuming you can change tier in place (on dedicated tiers you generally create a new service and reindex; check the current docs).

**Interviewer follow-up:** *Replicas or partitions when queries get slow?*

**Answer:** If slowness comes from concurrent load (throttling, queueing), add replicas. If it comes from a large index scanning more data per query, partitions can help, and they also add storage and vector quota. Check the metrics: throttled queries point to replicas.

**Interviewer follow-up:** *What does agentic retrieval add over a normal hybrid query?*

**Answer:** A knowledge base uses an LLM to plan sub-queries from the conversation, runs them in parallel across knowledge sources, reranks each with the semantic ranker and merges the results, optionally with answer synthesis and citations. It suits multi-part questions; simple keyword lookups don't need it.

---

### Q38. Azure Container Apps or AKS for Horizon Learn's growing set of services?

**Short answer:** **Container Apps** when you want to run containers without operating Kubernetes: HTTP and event-driven apps, jobs, scale to zero, revisions, Dapr and serverless GPUs, with no cluster upgrades to manage. **AKS** when you need the **Kubernetes API**: custom operators and CRDs, DaemonSets, service mesh choices, fine-grained node control, or a platform team that will run it. AKS has moved too: **AKS Automatic** (GA September 2025) gives a more managed cluster; **ingress-nginx** support has ended (the AKS managed NGINX got patches only until 30 November 2026), so use **Gateway API**; **kubenet** retires on 31 March 2028. Start on ACA; graduate to AKS when you hit a limit ACA can't solve.

**Full answer:**

**HorizonCloud's month-13 story.** Early in year two, Horizon Learn has fourteen services on ACA, and the year-one rule of "no AKS" ([Chapter 1](#azs-compute)) is up for review. A new requirement arrived: a third-party video-analytics product delivered as a Helm chart with its own operator and CRDs. ACA doesn't expose the Kubernetes API, so it can't run operators. Rasika's decision: keep the fourteen services on ACA, and stand up an AKS Automatic cluster just for the operator-based product, with a platform owner named before the cluster was created.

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
| Ingress | Built-in ingress | Gateway API through app routing (Istio-based), or Application Gateway for Containers |
| GPUs | Serverless GPUs on Consumption | GPU node pools |
| Cost model | Per use or per workload profile | Per node, plus the tier |

> 🔗 **Deep dive:** [Chapter 1 · Choosing and configuring Azure compute](#azs-compute). The full comparison, with twelve dimensions and a decision playbook, is in [AKS vs Azure Container Apps](#k8s-aks-vs-aca/h-the-decision-playbook).

**What great candidates add:**
- AKS tiers: Free (no SLA), Standard (uptime SLA) and Premium (adds long-term support). AKS Automatic is fixed to Standard and defaults to Azure Linux, Azure CNI Overlay with Cilium and node auto-provisioning.
- Running both side by side is normal; share the VNet, registry, identity model and observability so teams don't feel the boundary.
- On AKS, workload identity replaces pod-managed identity, and the Key Vault Secrets Store CSI driver handles secrets.

**Red flags:**
- "AKS because it's more professional."
- A new AKS cluster with ingress-nginx in 2026.
- No named owner for cluster upgrades.

**Interviewer follow-up:** *What would make you move a service from ACA to AKS?*

**Answer:** A concrete limit: it needs a CRD or operator, a DaemonSet, a networking feature ACA doesn't offer, or scheduling control ACA can't express. "We might need it one day" isn't a reason; the operational cost of a cluster is real every month.

**Interviewer follow-up:** *What's the migration path off ingress-nginx on AKS?*

**Answer:** Move to Gateway API: the app routing add-on's Istio-based Gateway API implementation with managed Gateway API CRDs (both GA), or Application Gateway for Containers. Translate Ingress resources and NGINX annotations to Gateway and HTTPRoute resources, run both side by side, then shift DNS.

---

## Rapid-fire round

| Question | One-line answer |
|---|---|
| Global HTTP entry with WAF? | Front Door (Premium for Private Link origins). |
| Global, any protocol, DNS-based? | Traffic Manager; or cross-region Load Balancer for a static anycast IP. |
| Basic Load Balancer and Application Gateway v1? | Retired 30 September 2025 and 28 April 2026. |
| `SocketException` at low CPU on outbound calls? | SNAT port exhaustion. |
| App Service pre-allocated SNAT ports? | 128 per instance (check the current docs). |
| NAT Gateway SNAT ports per public IP? | 64,512; up to 16 public IPs per gateway (check the current limits). |
| App Service to NAT Gateway needs? | Regional VNet integration, route all outbound, NAT Gateway on the integration subnet. |
| NAT Gateway StandardV2? | GA January 2026, zone-redundant, needs StandardV2 public IPs, no in-place upgrade. |
| On-premises forwards which DNS zone? | The public zone (for example `blob.core.windows.net`) to the resolver's inbound endpoint. |
| ExpressRoute encrypted by default? | No; MACsec on Direct or IPsec over it. |
| Azure Firewall Premium adds? | TLS inspection, signature IDPS, URL filtering. |
| Locked WORM policy can be shortened? | No, only extended. |
| Premium SSD v2 as an OS disk? | No. |
| DMS (classic) for SQL Server? | Retired 15 March 2026. |
| PostgreSQL on flexible server? | 18 GA; 19 in preview in East Asia only. |
| Azure Cache for Redis Enterprise retires? | 31 March 2027. |
| Service Bus vs Event Grid vs Event Hubs? | Commands, discrete events, streams. |
| APIM Premium v2? | GA November 2025; up to 30 units. |
| Logic Apps tiers? | Consumption (multitenant) and Standard (single-tenant). |
| New pipelines: ADF or Fabric? | Fabric Data Factory; ADF still supported. |
| New customer identity? | Entra External ID; B2C end of sale 1 May 2025. |
| Purview governance end of support? | 12 November 2027; labels, DLP and DSPM for AI unaffected. |
| Managed Grafana Essential? | Deprecated; fully by 31 March 2027. Use Standard. |
| o-series models? | Retired 19 November 2026. |
| AI Search agentic retrieval GA API? | 2026-10-01. |
| AKS ingress-nginx? | Support ended; use Gateway API. |

## Where to go next

- [Tier 1](#azs-interview-tier1): one core service per question, with its production configuration.
- [Tier 3](#azs-interview-tier3): multi-service production scenarios.
- Start of the track: [the HorizonCloud story and Azure service map](#azs-story) and [the master chooser](#azs-chooser).
- Chapters: [compute](#azs-compute), [networking](#azs-networking), [storage](#azs-storage), [databases](#azs-databases), [integration](#azs-integration), [security](#azs-security), [observability and DevOps](#azs-observability-devops), [AI and data](#azs-ai-data).
- Related tracks: [Azure: global and regional load balancing](#az-load-balancing), [Azure: private endpoints and DNS](#az-private-endpoints-dns), [Azure: hub-and-spoke](#az-hub-spoke), [Messaging: choosing a broker](#messaging-choosing), [Databases: cloud migrations](#db-cloud-migrations), [Security: Entra ID and External ID](#sec-entra-authz), [AKS vs Azure Container Apps](#k8s-aks-vs-aca), [Data Engineering: ADF and orchestration](#de-adf-orchestration), [Azure AI Playbook: models](#azure-models).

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
