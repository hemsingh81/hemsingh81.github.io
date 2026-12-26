---
title: Chapter 5 · Global and regional load balancing
track: Azure Infrastructure
date: 2026-12-02
summary: How to choose between Azure Front Door, Traffic Manager, Application Gateway and Load Balancer, how to chain them without paying for two WAFs, and how health probes, session affinity, end-to-end TLS and DRS 2.2 rule sets fit together, with Bicep and Terraform for each.
---

It's raining in Rotterdam, and a planner is looking for forty containers. Her map shows one pin and a loading icon. In Manchester, the same page opens in under a second. After this chapter, you can choose between Azure's four load balancers, and say which of them really shortens her wait.

## Learning objectives

After reading this page, you'll be able to:

- Sort load balancers by global or regional, and by traffic type
- Choose between Front Door, Traffic Manager, Application Gateway and Load Balancer
- Decide where the web application firewall belongs
- Protect your origin so users can't go around the edge

## In short

Azure gives you four load balancers (services that share traffic across many servers). Two questions separate them.

- **Where does it run?** Global means one entry point for the whole world. Regional means one entry point for each Azure region.
- **What can it see?** Layer 7 means HTTP: paths, headers, cookies and TLS (encryption on the connection). Layer 4 means TCP and UDP: only addresses and ports.

Put the two questions in a grid. Every service goes into one cell:

| | **Layer 7 (HTTP/HTTPS)** | **Layer 4 or DNS (any protocol)** |
|---|---|---|
| **Global** | **Azure Front Door** Standard or Premium. A global edge (Microsoft sites near users). DNS sends each user to a nearby point of presence. It has a WAF (web application firewall), caching and Private Link origins | **Traffic Manager** (it gives DNS answers only and is not a proxy) and the **cross-region Load Balancer** (anycast L4: many places share one IP address) |
| **Regional** | **Application Gateway v2**: a regional reverse proxy (it receives requests for your servers), with WAF and path routing. Also **Application Gateway for Containers** for AKS (managed Kubernetes) | **Load Balancer Standard**: zone-redundant (runs across data centres) L4 for TCP and UDP, with HA ports and outbound rules |

People usually make these mistakes:

- using a **DNS router** (Traffic Manager) when you needed an **HTTP proxy** (Front Door);
- putting two WAFs on the same request, each with its own exclusions;
- using a global edge but leaving the regional origin (your own server) open to the internet;
- trusting a health probe (a test request) that checks a static page while the API behind it is failing.

This chapter is about AetherCorp's customers in the EU. Today their service is slow and unreliable. We move them to this design:

- one Front Door Premium with private origins and one WAF;
- regional ingress (entry point) only where it is worth the cost;
- a plain Standard Load Balancer for the one workload that does not use HTTP.

> 🔗 **Workload deep dive:** System Design covers the theory: L4 vs L7, balancing methods and connection draining (letting open connections finish). See [L4 vs L7: what the balancer can see](#sd-load-balancing/h-l4-vs-l7-what-the-balancer-can-see) and [Global vs regional load balancing](#sd-load-balancing/h-global-vs-regional-load-balancing). This chapter is the platform view: which Azure resource, which SKU (product tier), which guardrail and who owns it.

## Words you need

| Word | Simple meaning |
|---|---|
| Load balancer | A service that shares incoming traffic across many servers |
| Global / regional | One entry point for the world / one for each Azure region |
| Layer 7 (L7) | The balancer reads HTTP: paths, headers and cookies |
| Layer 4 (L4) | The balancer sees only addresses and ports (TCP, UDP) |
| Origin / back end | Your own server that sits behind the balancer |
| Edge / POP | A Microsoft site near the user |
| WAF | A firewall that reads web requests and blocks attacks |
| Health probe | A small test request that checks if a server works |
| Failover | Moving users to another copy when one fails |
| TLS | Encryption on a connection |
| DNS / TTL | The internet's name lookup / how long an answer may be cached |
| Private Link | A private network path to a service, with no public access |
| Session affinity | The same user goes back to the same server |
| SKU | The product tier you pay for |

## The outage or audit blocker

Two quick fixes follow each other here. Each one is meant well, and each one brings a new problem.

### Month 4: "The portal is slow in Rotterdam"

It is 08:40 on a wet Tuesday in Rotterdam. A planner at AetherCorp's newest customer opens ShipTrack. She needs to find forty containers going to Duisburg.

The map shows one pin, then a loading icon. She waits four seconds and writes a support ticket. That ticket will be copied forty times that month: "Works fine when your people demo it in Manchester." Her company's first contract review is in six weeks.

By month 4, AetherCorp's landing zone (its prepared Azure setup) is taking shape.

- Manoj has management groups and policy in place from Chapters 1 and 2.
- Ritu has the hub, Azure Firewall and the Private DNS fix from Chapters 3 and 4.
- The customer logistics portal, **ShipTrack**, still runs in one region, **UK South**. It runs on AKS behind an Application Gateway v2 with WAF.

Then the sales team signs three large Dutch and German shippers. Within two weeks, many support tickets say the same thing: the portal is slow from Rotterdam, Hamburg and Lyon.

- Pages that load in under a second in Manchester take three or four seconds in the EU.
- The shipment-tracking map makes dozens of small API calls. It is the worst.

The CIO, Sandeep, asks for "a quick fix before the quarterly review". A contractor on the application team does what many people try first.

### The quick fix, step 1: Traffic Manager in front of an L7 app

The contractor creates a second copy of ShipTrack in **West Europe**, with its own Application Gateway. Then they put **Traffic Manager** in front of both, with the **Performance** routing method. On a diagram the idea looks good: send each user to the closest region.

This is what really happens:

- **The API calls did not get faster.** The West Europe copy still reads and writes the **Azure SQL** database in UK South. Before, the browser made one trip between regions. Now every page makes dozens of database round trips between regions. Some EU pages get *slower*.
- **Failover (moving to the other copy) is slow to take effect.** The UK South gateway restarts during a patch window. Traffic Manager sees this within its probe interval and changes its DNS answer. But the DNS servers at two customers keep the old answer well past the TTL (how long an answer may be cached). Their users see errors for many minutes after Traffic Manager has "failed over".
- **The health check gives a false answer.** The Traffic Manager endpoint monitor checks `/` on each Application Gateway. `/` is the static `index.html` of the single-page app. The web container still serves it while the tracking API returns 500 errors. So Traffic Manager reports both endpoints healthy during a real API outage.
- **The data-transfer cost grows.** Database traffic between regions is billed. Seema, the finance controller, will see this cost again in Chapter 8.

**The everyday analogy:** it is like opening a bank branch in Rotterdam while the money vault stays in Manchester. The counter is closer. But every cash request is now a phone call across the North Sea.

"How can a closer server be slower?" asks Sandeep.

"It asks the database forty times for one map," you say. "And every question crosses the sea."

With illustrative numbers, for one map refresh:

- there are 40 database queries, one after another;
- each takes 15 ms extra;
- 40 × 15 ms = 600 ms added;
- the saving is only one 15 ms browser round trip.

### The quick fix, step 2: double-WAF everything

Then a penetration-test (planned attack test) report reaches Sanjay. Its finding is fair: the regional gateways have public IPs, so anyone can go around the edge and reach them directly. The team responds by adding **Azure Front Door Premium** with a WAF policy in front of Traffic Manager.

They also keep **WAF_v2** on both Application Gateways "for defence in depth" (many layers of protection).

Now every request is checked twice, by two policies. Two different people tune them:

- An EDI (business data exchange) partner uploads XML. It triggers a SQL-injection rule on the Front Door WAF, and someone adds an exclusion there. The same data then triggers a slightly different rule on the West Europe Application Gateway WAF. Nobody had tuned that one. The partner's uploads fail for a day and a half, and only in one region.
- Every WAF log now has two copies of every attack. They are in two different Log Analytics tables, with two different request IDs. Linking them during an incident takes an hour.
- The bill has two WAF lines and three public IPs. Every call also has one extra network step.
- The way around the edge is **still open**. The Application Gateways still accept traffic from anywhere, because nobody limited them to Front Door.

```mermaid
flowchart LR
  User["EU and UK users"] --> AFD["Azure Front Door Premium<br/>WAF policy A"]
  AFD --> TM["Traffic Manager<br/>Performance routing"]
  TM --> AGW1["Application Gateway UK South<br/>WAF policy B"]
  TM --> AGW2["Application Gateway West Europe<br/>WAF policy C"]
  Attacker["Anyone on the internet"] -.-> AGW1
  Attacker -.-> AGW2
  AGW1 --> AKS1["AKS UK South"]
  AGW2 --> AKS2["AKS West Europe"]
  AKS1 --> SQL["Azure SQL UK South"]
  AKS2 -->|"cross-region calls"| SQL
```

*The month-4 "quick fix": three routing steps, three WAF policies, a database in another region, and the original gap still open.*

Ritu shows the diagram in the design review. She asks one question: "Which of these boxes is really doing the global load balancing?" Nobody can give a clear answer.

- Front Door sends traffic to a Traffic Manager hostname, and Traffic Manager routes by DNS.
- Front Door looks up that name from its own edge sites, not from the user's DNS server.
- So Performance routing now measures the distance from Front Door's POPs (points of presence), not from the customer.

The layers work against each other.

You are asked to fix this before the quarterly review.

> **Aha!** Traffic Manager never sees a single HTTP request. It only answers DNS queries. After the DNS answer, the client talks straight to the endpoint: TLS, retries and all the data. Does the requirement mention paths, headers, caching, WAF or "instant" failover? Then Traffic Manager alone cannot meet it.

> **Mini-challenge:** In the month-4 design, one user is in Hamburg and one is in Leeds. Both enter Front Door at the same point of presence. Traffic Manager uses Performance routing. Which region does each one reach?

<details><summary>Answer</summary>

The **same** region. Traffic Manager never sees either user. It answers one DNS query from Front Door's side, and Front Door keeps that answer for the TTL.

"Performance" now means "closest to the DNS server of the PoP". Everyone who enters at that PoP shares the result. Front Door's own origin group can choose for each request, using live health and with no DNS cache.

</details>

## How Azure does it under the hood

One request leaves Rotterdam. Follow it, and ask at each service: does it see this request, or only an address?

> [!TIP]
> Ask two questions first: is it global or regional, and is it web traffic or plain network traffic?

### The control plane and the data plane

**In plain English:** one part is where you set things up. The other part carries the traffic. They can fail separately. Changes need time to move from the first to the second.

**The everyday analogy:** a railway has a timetable office and trains. A new timetable reaches each signal box one by one. If the office computers stop, the trains keep running. You just cannot change where they go.

Every load balancer in Azure has two halves. Mixing them up causes half the outages in this chapter.

- The **control plane** (the management part) is Azure Resource Manager (ARM). When you create a Front Door profile, a WAF policy or a load-balancing rule, you write the desired state into ARM. ARM passes it to the resource provider (`Microsoft.Cdn` for Front Door, `Microsoft.Network` for the others). The provider sends the configuration to the real machines.
- The **data plane** (the traffic part) is the machines that handle packets. These are Front Door's edge points of presence, Application Gateway's instances in your subnet, and Traffic Manager's DNS name servers. For Load Balancer, it is the hosts of Azure's software-defined network (SDN).

This matters to architects in two ways:

1. **Configuration changes are not instant.** A change to a Front Door route or WAF must reach every edge site. An Application Gateway change can take minutes to apply. Plan WAF tuning as a deployment, not as a live edit.
2. **The data plane can survive when the control plane fails.** If ARM in a region has a bad day, your Load Balancer keeps forwarding packets. You just cannot change it. So a DR (disaster recovery) runbook that says "create the Front Door route during the outage" is risky. Create everything in advance.

**Worked example** (timings are illustrative):

- At 14:00 Sanjay merges a small WAF exclusion for the EDI partner.
- At 14:02 the pipeline says "Succeeded", because ARM has accepted it.
- At 14:03 the partner's upload is still blocked.
- At 14:09 the upload succeeds. The change was still reaching the points of presence until then.

Sanjay's runbook line: "Succeeded means ARM has it, not every edge. Wait, then test from more than one place."

> **Boundary check:** this split protects running traffic from control-plane problems. It does not protect you from your own bad change. A wrong route or a WAF rule that is too broad is copied to every edge exactly as written. Protect yourself with staged rollouts, Detection mode (log only, do not block) and a tested rollback.

**Edge cases and exceptions:**

- **Portal edits create drift** (the real setup no longer matches your code). If you fix an incident by hand in the portal, the next pipeline run overwrites it. Record the fix as a pull request before you close the incident.
- **Some data-plane features need the control plane.** Autoscale and certificate rotation both depend on it. Set a minimum instance count that is enough even without autoscale.

### Azure Front Door: the anycast edge

*The heading uses an old name. Since May 2026 Front Door uses unicast routing. DNS answers each lookup with the address of one nearby point of presence (PoP).

It chooses using the client's IP, or the DNS server's IP when the query has no client subnet. The only anycast address left in this chapter belongs to the cross-region Load Balancer.*

**In plain English:** users connect to a Microsoft building near them, not directly to your app. That building checks the request. Then it carries the request over Microsoft's private network to your app.

Think of Front Door as **airport check-in desks** in every major city. You check in at the desk nearest your home (the closest point of presence). From there your bags travel on the airline's private network (the Microsoft global network). You never drive the long road yourself.

But you do not choose the desk. DNS chooses it, based on where your request seems to come from. So a traveller in Rotterdam whose DNS server is in London gets a London desk.

How it works inside:

- **DNS picks the POP (unicast routing).** Front Door's DNS answers for your endpoint hostname. It also answers for any custom domain that points to it with a CNAME (DNS alias). The answer is the address of one nearby, healthy POP. It uses the client's IP, or the DNS server's IP when no client subnet is sent. Until May 2026 every POP shared the same addresses (anycast) and BGP (internet routing) picked. Now DNS picks.
- **TCP and TLS stop at the edge.** The TCP and TLS handshakes (setup messages) finish at the POP, a few milliseconds from the user. The POP keeps open, long-lived connections to your origins over Microsoft's main network. ShipTrack's map makes many small calls. For apps like that, this alone removes most of the EU delay.
- **WAF at the edge.** The WAF policy runs in the POP. So attacks are dropped before they cross Microsoft's network.
- **Caching and compression.** Static files can be cached at the POP. Dynamic API calls are passed through, not cached.
- **Origin selection.** For each request the POP picks an origin from an **origin group** (a set of back ends). It uses health, **priority**, **weight** and **latency sensitivity**. That last one means: origins almost as fast as the fastest one are treated as equal.
- **Private Link origins (Premium only).** Front Door does not use a public endpoint. It connects through a **Private Endpoint** (a private network address) that Microsoft manages in its own network. You approve it on the origin as a private endpoint connection. Your origin can then have **no public access at all**.

```mermaid
sequenceDiagram
  participant U as User in Rotterdam
  participant D as Front Door DNS
  participant POP as Front Door POP Amsterdam
  participant WAF as WAF policy DRS 2.2
  participant BB as Microsoft backbone
  participant PL as Private Link connection
  participant O as Origin West Europe
  U->>D: resolve the endpoint hostname
  D-->>U: address of the Amsterdam POP
  U->>POP: TCP and TLS handshake to that POP address
  POP-->>U: handshake done in a few ms
  U->>POP: GET /api/shipments/123
  POP->>WAF: inspect request
  WAF-->>POP: allow, anomaly score below threshold
  POP->>BB: reuse warm connection
  BB->>PL: forward over Private Link
  PL->>O: HTTPS with Host header and SNI
  O-->>U: response via POP, cached if allowed
```

*The user's connection ends at the nearest POP. Front Door then carries the request privately over Microsoft's network to the origin.*

#### Worked example: one new connection from Rotterdam

TCP needs one round trip (there and back). TLS 1.2 needs two more. The request needs one. The round-trip times are illustrative.

| Step | Direct to UK South (40 ms) | Via the Amsterdam POP (5 ms) |
|---|---|---|
| TCP and TLS handshakes | 120 ms | 15 ms |
| Request and response | 40 ms | 5 ms, plus the backbone leg on a warm connection |

The long leg over Microsoft's network is still there. What goes away is the many setup messages over a long public path. They happen again for every connection the map opens. Apps that make many calls gain the most.

> **Boundary check:** Front Door makes the **network** part of a request shorter. It does nothing for a slow query or a database in the wrong region. That is why the West Europe read replica (a read-only copy) mattered as much as the edge. For example, a report that needs eight seconds in the database needs them in Rotterdam too, with the best edge in the world. Front Door carries only HTTP and HTTPS. It protects an origin only if there is no other way to reach it.

**Edge cases and exceptions:**

- **Users with a faraway DNS server** (a VPN, or a public DNS server that sends no client subnet) get a POP near that server. Measure real user delay by country before you blame the edge.
- **"Give us your IP" for an allow-list.** With unicast routing, the address depends on which POP DNS picked, so there is no single answer. Give them the hostname. For partners that do not use HTTP, give the static IP of the cross-region Load Balancer. Check the current docs for published ranges.
- **Long uploads.** Front Door waits only a limited time for the origin to respond. Compare the EDI partner's large uploads with the configurable timeout in the current docs. If needed, make the uploads asynchronous (finish them later).

> **Mini-challenge:** A Hamburg shipper sends all staff web traffic and DNS through a proxy at its head office in London. Which POP do they reach, and is that a problem?

<details><summary>Answer</summary>

A **London** POP, and that is correct. Their traffic enters the internet in London, so London is the nearest place where Front Door can meet it. The slow part, Hamburg to London, comes from the customer's network design. "Nearest" always means nearest to where the traffic enters the internet.

</details>

> **Watch out!** **Front Door (classic)** retires on **2027-03-31**. You can't create new ones since 2025-04-01, and it takes no new domains since 2025-08-15. **Azure CDN Standard from Microsoft (classic)** retires on **2027-09-30**. You may find a classic profile in an inventory. Moving it to Front Door Standard or Premium is a planned project, not just a new name. Put it in your backlog with a date.

### Front Door Standard vs Premium

| Capability | Standard | Premium |
|---|---|---|
| Global L7 edge, routing rules, rules engine | Yes | Yes |
| Caching and compression | Yes | Yes |
| WAF custom rules (IP, geo, rate limit) | Yes | Yes |
| WAF **managed rule sets** (DRS) and bot protection | No | Yes |
| **Private Link origins** | No | Yes |
| Typical use | Static sites, marketing pages, APIs that have their own WAF elsewhere | Business apps, regulated data, private origins |

Check the current Front Door tier comparison page before you approve a design. The split of features has changed over time.

"What does Premium do for us that Standard doesn't?" asks Seema.

"Two rows in this table," says Sanjay. "Managed rule sets and Private Link origins. The pen-test asked for both."

So AetherCorp needs Premium.

> **Boundary check:** Premium makes a private origin **possible**, not automatic. You must still switch off public network access on the origin and approve the Private Link connection. Premium in front of a public App Service has the same gap as Standard. Microsoft documents a way to upgrade from Standard to Premium. Check the current docs before you plan to switch later.

### Traffic Manager: the phone book

**In plain English:** Traffic Manager carries no traffic. It answers the question "which address should I use?". It uses health and a rule you choose. After that, it has no part in the connection.

Traffic Manager is a **phone book that changes its answers**. You ask "where is `shiptrack.trafficmanager.net`?". It answers with the hostname or IP of one endpoint, picked by a routing method. Then it takes no further part.

But people copy numbers from phone books and keep using them. DNS servers and connection pools (saved open connections) do the same. A new answer only helps someone who looks it up again.

```mermaid
sequenceDiagram
  participant C as Client
  participant R as Corporate DNS resolver
  participant TM as Traffic Manager name servers
  participant E as Endpoint UK South
  C->>R: resolve portal.aethercorp.example
  R->>TM: CNAME chain leads to Traffic Manager
  TM-->>R: answer endpoint UK South, TTL 60s
  R-->>C: IP of UK South
  Note over R: resolver caches the answer, sometimes longer than TTL
  C->>E: TCP, TLS and HTTP go direct
  Note over C,E: Traffic Manager never sees this traffic
```

*Traffic Manager only answers DNS. How fast failover happens depends on the TTL and on DNS servers that obey it.*

#### Worked example: how long does failover really take?

The settings below are illustrative: probes every 30 seconds, 3 allowed failures and a 60-second TTL.

| Time | What happens |
|---|---|
| 10:00:00 | UK South fails |
| About 10:01:30 to 10:02:00 | Traffic Manager changes its answer |
| By 10:03 | DNS servers that obey the TTL have the new answer |
| After 10:10 | Two customers' company DNS servers get it |

Clients with an open connection to UK South keep using it until it breaks. "Two to three minutes for clients that behave well" is fine for SFTP, but not for a portal.

For AZ-305, learn the routing methods by name:

| Routing method | What it does | Typical use |
|---|---|---|
| **Priority** | Always answer with the highest-priority healthy endpoint | Active-passive DR |
| **Weighted** | Spread answers by weight | Gradual migration, blue-green at DNS level |
| **Performance** | Answer with the endpoint that has the lowest latency from the **resolver's** (DNS server's) location | Multi-region active-active (both serve traffic) for non-HTTP, or where you do not want a proxy |
| **Geographic** | Answer based on where the resolver is | Data residency (data must stay in a region): EU users must go to the EU |
| **MultiValue** | Return several healthy IPv4 or IPv6 addresses | Clients that retry across addresses |
| **Subnet** | Map client IP ranges to endpoints | Specific customer networks to specific endpoints |

Look at the word **resolver** in the Performance and Geographic rows. Traffic Manager sees the IP of the DNS server, not the user. The exception is a DNS server that passes EDNS Client Subnet (part of the user's IP).

A German user on a VPN with a London DNS server is "a London user" to Traffic Manager.

Traffic Manager is still the right tool in three cases:

- **Non-HTTP** workloads that need global failover, such as SFTP or an EDI gateway that uses TCP.
- **Mixed endpoints**, for example Azure plus a site in Leeds that you run yourself, or plus another cloud.
- A **last backup layer** in front of Front Door, for organisations that want a way out at DNS level. See [Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer) in System Design.

> **Boundary check:** Traffic Manager changes only **new lookups**. It cannot move a connection, retry a request or read a header. You control the shortest failover time (interval, threshold, TTL). You do not control the longest one, because other people's caches decide it. For example, a company DNS server that keeps every answer for ten minutes turns your 60 seconds into ten minutes.

**Edge cases and exceptions:**

- **Saved open connections do not look up DNS again.** For callers that you own, set a maximum lifetime for pooled connections. See [HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns).
- **Locked-down endpoints fail probes.** Allow the `AzureTrafficManager` service tag (a named group of Azure IPs). Without it, every endpoint looks dead.
- **Weighted routing is uneven.** Weights apply to each DNS query. One big customer behind one DNS server can go fully to the 10% side of a 90/10 split for a whole TTL. For an exact split for each customer, use Subnet routing.

### Application Gateway v2: the regional reverse proxy

**In plain English:** a web proxy that runs in one region and inside your own network. It reads each HTTP request and sends it to the right app.

Application Gateway is a **hotel reception desk for one region**. It sits in your virtual network, in its own subnet. It does everything a good L7 proxy does:

- TLS termination (it decrypts the traffic);
- path-based routing and header rewrites;
- cookie affinity (the same user goes to the same server);
- mutual TLS (both sides show certificates);
- connection draining and WAF.

But behind this desk there are several instances. When it needs more staff, it takes minutes to get them, not seconds.

What matters about how it works:

- **It is your infrastructure in your subnet.** Instances run in a dedicated subnet, and you choose its size. Check the current subnet-size guidance and leave room for autoscale. NSGs (network security groups) and UDRs (your own routes) on that subnet have documented limits. It can be zone-redundant across availability zones.
- **Autoscaling** adds instances when load is high, but this takes time. Set a minimum instance count that covers your normal peak.
- **It reaches back ends privately** over the VNet (virtual network): AKS pods, App Service through a Private Endpoint, VMs and internal load balancers.
- **v1 is gone.** Application Gateway v1 retired on **2026-04-28**. A v1 gateway that still runs has no SLA (uptime promise) and no support. It can be stopped and deleted. If a scan of your systems finds one, treat it as a Sev-2 (serious incident), not a backlog item.

**Worked example:**

1. A dispatcher in Leeds opens `ops.aethercorp.internal`.
2. Company DNS returns the gateway's private frontend IP.
3. The request goes over ExpressRoute (a private line to Azure).
4. TLS ends at the listener, which uses a Key Vault certificate.
5. `/consignments/*` matches the AKS pool.
6. A new TLS session opens to the ingress, with the dispatcher's IP in `X-Forwarded-For`.

"And a planner in Rotterdam?" asks Amit. "Does she come in here too?"

"She enters at the edge," says Ritu. "This desk is for people who are already in our own network."

The dispatcher's request never went over the internet.

> **Boundary check:** Application Gateway covers **one region**. Zones protect it inside UK South. To survive the loss of a region, you need a second gateway and a global service in front. Scale-out takes minutes. So a sudden rise above the minimum instance count can make requests wait for a short time.

**Edge cases and exceptions:**

- **A UDR that sends all traffic to the firewall** breaks the gateway's management traffic, unless you follow the documented exceptions. Check the subnet rules first.
- **A back end with a certificate from your internal CA** (certificate authority) shows as unhealthy. Add its trusted root to the backend settings to fix it.

**Application Gateway for Containers** is a separate product for AKS.

- It is a load balancer built for Kubernetes. A controller in the cluster configures it through the **Gateway API** or Ingress resources.
- It does not follow the gateway-subnet model of your VNet.
- It went GA (generally available) in 2024. Its **WAF went GA in November 2025**, with **DRS 2.1 only** and no HTTP DDoS ruleset.
- The AKS app routing add-on's managed NGINX stopped getting patches on **2026-11-30**. So this product is the clear candidate to replace it.

The [Kubernetes and AKS track](#k8s-story) covers the cluster side.

### Load Balancer Standard: the SDN at line rate

**In plain English:** Load Balancer spreads TCP and UDP connections across machines. It does not read what is inside them. For example, a file upload and a SQL query look the same to it. That is why it is so fast.

**The everyday analogy:** a sorting machine that reads only the postcode, never the letter. But Load Balancer keeps every packet of one connection on the same server. That connection is what "flow" means below.

Azure Load Balancer is not a separate machine at all. It is a **rule that the SDN applies** on every host.

1. A packet arrives at the frontend IP.
2. The host's virtual switch picks a back end by hashing the flow (turning its addresses into a number).
3. It rewrites the destination.

There is no proxy, no TLS termination and no extra step that you can see.

- **Distribution** uses a **5-tuple hash** by default: source IP, source port, destination IP, destination port and protocol. **Source IP affinity** (2-tuple or 3-tuple) keeps a client on one back end.
- **Health probes** come from the platform address **168.63.129.16**. Your NSGs must allow the `AzureLoadBalancer` service tag, or every back end looks dead.
- **Secure by default.** The public frontend of a Standard Load Balancer is closed until an NSG allows the traffic.
- **HA ports** (high availability ports) on an internal Load Balancer balance all ports and protocols at once. This is how you put two network virtual appliances (such as firewall VMs) behind one IP.
- **Outbound rules** give clear, predictable SNAT (source address translation) for egress (outgoing traffic). Since **2026-03-31**, new VNets use private subnets by default, with no default outbound access. So you must set egress yourself: a NAT Gateway, Load Balancer outbound rules, a public IP on the instance, or a firewall.
- **Basic is retired.** Basic Load Balancer and Basic SKU public IPs both retired on **2025-09-30**. Use Standard for all new designs.

The **cross-region Load Balancer** (the "Global" tier of Standard) gives you a **static anycast IP** in front of regional Standard Load Balancers. It is the L4 answer to Front Door. It is global, and it fails over instantly using BGP, not DNS.

It is for TCP and UDP. Before you design around it, check the current list of supported "home regions" and limits. For the idea itself, see [Anycast vs unicast: one address, many doors](#sd-networking/h-anycast-vs-unicast-one-address-many-doors).

**Worked example:**

- The largest shipper connects 60 SFTP clients through one NAT address (one shared public IP).
- The default 5-tuple hash still spreads them across all three VMs, because their source ports are different.
- Change to source IP affinity and all 60 go to one VM.

Behind a NAT, affinity creates one overloaded server.

> **Boundary check:** Load Balancer cannot route by path, decrypt TLS, retry a request or tell a `500` from a `200`. A connection that is already open stays on its back end until it ends. So it cannot quickly rebalance long-lived connections.

**Edge cases and exceptions:**

- **Idle connections disappear** after the idle timeout (four minutes by default; check the current maximum). Paused SFTP transfers need keepalives (small "still here" messages) or a longer timeout, like this chapter's `idle_timeout_in_minutes = 15`.
- **A back end that calls its own internal frontend** can hang, when the hash sends the connection back to itself. Call the service directly.
- **Running out of SNAT ports** on busy outbound rules shows as connection failures that come and go. A NAT Gateway is the usual fix.

### Health probes: four different doctors

**In plain English:** a probe is a small test request sent again and again. If a back end stops answering correctly, it gets no more users until it recovers.

**The everyday analogy:** a ward nurse checks each patient's own pulse. She does not mark every patient "critical" because the pharmacy is closed. A probe should check the instance in front of it, not everything that instance depends on.

Each service checks health in a different way and from a different place. "Healthy" means something different to each one.

| Service | Probe source | Protocols | What "unhealthy" changes |
|---|---|---|---|
| Front Door | Many POPs, each probing independently | HTTP or HTTPS, HEAD or GET | That POP stops sending to that origin |
| Traffic Manager | Traffic Manager probing agents | HTTP, HTTPS or TCP | The DNS answer changes, subject to TTL and resolver caching |
| Application Gateway | Gateway instances | HTTP or HTTPS, custom path, host and status match | Backend server removed from the pool |
| Load Balancer | 168.63.129.16 on each host | TCP, HTTP or HTTPS | New flows go elsewhere; existing flows may continue |

Front Door's probes need special care. Every POP probes on its own, so your origin may get many probe requests. Make the health endpoint **cheap**, use **HEAD** (ask for headers only) and pick a sensible interval. An illustration with 150 probing sites:

- at a 60-second interval, each origin gets 2.5 probes a second, all day;
- at a 5-second interval, it gets 30 a second.

If the probe runs a database query, that means 30 queries a second only to show "healthy".

```mermaid
stateDiagram-v2
  [*] --> Healthy
  Healthy --> Suspect: probe fails
  Suspect --> Healthy: next probe passes
  Suspect --> Unhealthy: failures cross threshold
  Unhealthy --> Draining: removed from rotation
  Draining --> Out: in-flight requests finish
  Out --> Recovering: probe passes again
  Recovering --> Healthy: successes cross threshold
  Out --> [*]: origin deleted
```

*Every balancer runs some version of these states. The thresholds, intervals and draining behaviour are different in each service. Choose them on purpose.*

ShipTrack's probe teaches that **what the probe checks** matters more than how often. A good health endpoint:

- checks what **this instance** needs to serve traffic: its own process, its connection pool and its configuration;
- does **not** check shared dependencies such as the database. If the shared database is down, every instance fails together. The balancer removes all of them. A partly working service becomes a total outage;
- answers quickly, needs no sign-in and changes nothing.

> **Boundary check:** a passing probe only proves that the probe path works from where the probe runs. It cannot see a broken checkout button, or a query that is slow for one customer. Use probes together with alerts on real error rates and latency.

**Edge cases and exceptions:**

- **Every member fails at once.** Balancers behave differently: some return errors and some send traffic anyway. Check what each service does when all are unhealthy, in the current docs.
- **Probes that hit a sign-in page** get `401` and mark the back end unhealthy. Remove the health path from authentication and from bot challenges.
- **Slow starters** pass a simple probe before their caches are ready. Report "ready" only when the instance really is ready.

> **Mini-challenge:** Rahul suggests adding "can I reach Azure SQL?" to `/healthz/ready`. What happens during a 90-second database failover?

<details><summary>Answer</summary>

Every pod in both regions fails at once. Front Door marks every origin unhealthy. A short database problem becomes a full outage. Recovery is also slow, because probes must pass several times first. Do this instead:

- keep the database out of the probe;
- return errors quickly for calls that need the database;
- create a separate alert for the database.

</details>

> 🔗 **Workload deep dive:** System Design explains readiness vs liveness, and the "readiness that takes everyone down" trap. See [Health checks, draining and slow start](#sd-load-balancing/h-health-checks-draining-and-slow-start) and [Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down).

### Session affinity: avoid it, then do it properly

| Service | Affinity mechanism |
|---|---|
| Front Door | Cookie-based session affinity per origin group |
| Application Gateway | Cookie-based affinity per backend setting |
| Load Balancer | Source IP affinity (2-tuple or 3-tuple) |
| Traffic Manager | None. DNS caching keeps users on one server by accident, and you cannot rely on it |

**In plain English:** affinity means "send this user back to the same server". Some apps need it because they keep data in one server's memory. For example, only server 2 remembers the booking form that you filled in halfway.

**The everyday analogy:** a regular customer always waits for the same barber, because only he remembers how she likes her hair. It works until he is sick, or until twenty regulars want him on Saturday.

Affinity is a workaround for session state kept on the server. The clean design is a stateless app (it keeps no user data in memory) with session data in a shared store, such as Azure Managed Redis.

ShipTrack's old .NET parts still keep some session data in memory. So for now affinity stays on at Front Door, and the platform backlog has a story to remove it.

- Cookie affinity breaks when a client has no cookies, or keeps its own (an EDI integration, a mobile app).
- Source-IP affinity puts every user behind one company NAT on one back end.

> **Boundary check:** affinity is a preference, not a promise. Scale-in (removing instances), deployments, failover and failed probes all move users. Data held in memory is lost with the old instance. If losing a session loses money, move the data out. Turn affinity on at one layer only, never at both Front Door and a regional gateway.

> 🔗 **Workload deep dive:** [Session persistence ("sticky sessions")](#sd-load-balancing/h-session-persistence-sticky-sessions) and [The long-lived connection problem](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8) explain why sticky sessions and WebSockets (connections that stay open) spread load unevenly.

### TLS from end to end

**In plain English:** the request is encrypted on every part of its journey. It is decrypted only at places you chose on purpose.

**The everyday analogy:** a private parcel passes through three sorting offices. Each one opens the outer box to read the label, then puts it in a new box. But a TLS proxy reads all the contents, not just the label. So your data exists at every place where TLS ends.

"TLS end to end" means the request is encrypted on **every step**, not only from the browser to the edge. A chained design has up to four steps. Each one has a certificate, a trust decision and an owner.

```mermaid
flowchart LR
  Browser["Browser"] -->|"TLS 1.2 or 1.3<br/>public cert"| AFD["Azure Front Door<br/>managed or Key Vault cert"]
  AFD -->|"re-encrypted TLS<br/>origin host name must match cert"| AGW["Application Gateway<br/>listener cert from Key Vault"]
  AGW -->|"backend TLS<br/>trusted root or public CA"| AKS["AKS ingress"]
  AKS -->|"mTLS in cluster optional"| Pod["App pod"]
  KV["Key Vault"] -.->|"managed identity reads cert"| AGW
  KV -.->|"customer-managed cert"| AFD
```

*Every arrow is a TLS session with its own certificate. Key Vault and managed identities (Azure identities with no password) keep private keys out of pipelines.*

Rules that keep this working:

1. **Certificates stay in Key Vault.** Front Door and Application Gateway read them with a managed identity. Nobody uploads a PFX (certificate file) from a laptop. Renew certificates in Key Vault, and the gateways pick up new versions. Where supported, use a secret reference without a version.
2. **Host names must match.** Front Door checks the origin's certificate against the origin host name. If the origin host header is `shiptrack-weu.azurewebsites.net`, the origin must show a certificate for that name. Most "502 from Front Door" tickets come from a wrong host name or certificate chain.
3. **Choose on purpose where TLS ends.** Each of these places can see plain text. A WAF needs that. But it also puts each place inside your PCI (card payment rules) or data-protection scope.
4. **Set a minimum TLS version** on every listener, and check the current cipher-suite policy options. Old predefined policies are being retired.

**Worked example:**

1. The West Europe team changes their origin host header from `shiptrack-weu.azurewebsites.net` to `shiptrack-eu.aethercorp.example`, "to look nicer".
2. The origin still shows the `*.azurewebsites.net` certificate.
3. The name check fails, and every EU request returns `502`.
4. The UK works, so the first idea is a regional outage.

The fix: first add a certificate for the new name, then change the header.

> **Boundary check:** TLS on every step is not strict end-to-end encryption. Each proxy decrypts the request and can read it. If no middle system may read the data, you need passthrough (do not decrypt) or encryption inside the application. Then the WAF cannot check that traffic.

**Edge cases and exceptions:**

- **Incomplete certificate chains** work in browsers that download the missing middle certificate. They fail at proxies that do not. Send the full chain.
- **Managed certificates** renew only while domain validation (proof that you own the domain) still works. If you move DNS without the validation records, a certificate can expire months later.

> 🔗 **Workload deep dive:** [TLS at the balancer: termination, passthrough, re-encryption](#sd-load-balancing/h-tls-at-the-balancer-termination-passthrough-re-encryption) explains the three modes and what you gain and lose with each.

### WAF rule sets: DRS 2.2 and the anomaly score

**In plain English:** a WAF reads every request and blocks those that look like attacks. The Default Rule Set is Microsoft's list of attack patterns, which Microsoft keeps up to date.

**The everyday analogy:** a customs officer who counts points. Loose tea earns one point, a heavy bag one more. With enough points, you are searched. But some things, like a weapon on the X-ray, stop you alone. Some WAF rules do the same.

Front Door Premium and Application Gateway WAF_v2 both run Microsoft's **Default Rule Set (DRS)**. As of 2026:

- **DRS 2.2** is GA on Application Gateway (February 2026) and on Front Door (17 March 2026). It is based on **OWASP CRS 3.3.4** (a public rule set) plus **Microsoft Threat Intelligence** rules. The default is paranoia level 1 (the least strict level).
- The support policy is now **N, N-1 and N-2** (the newest version and the two before it).
  - On Front Door, DRS 1.x has accepted no new policies since 2026-06-01.
  - **Existing DRS 1.x policies reach end of support on 2027-03-26.** So any Front Door policy still on DRS 1.x needs a migration plan now.
  - The 2027-02-26 date in the same table is for Application Gateway CRS 3.0 and 3.1.
- The Application Gateway for Containers WAF supports **DRS 2.1 only** for now.

DRS 2.x uses **anomaly scoring**. Each rule that matches adds to a score. The request is blocked only when the total reaches a limit.

- One low-severity false alarm no longer blocks a request by itself. A single Critical match can still reach the limit alone.
- So you tune with **exclusions on specific parts of a request** (a header, a cookie, a JSON field). You do not turn off whole rules.

AetherCorp uses this WAF lifecycle:

```mermaid
stateDiagram-v2
  [*] --> Detection
  Detection --> Tuning: review matched rules in Log Analytics
  Tuning --> Detection: add narrow exclusions
  Tuning --> Prevention: false positives near zero for two weeks
  Prevention --> Tuning: new feature or new partner payload
  Prevention --> Upgrade: new DRS version GA
  Upgrade --> Detection: new policy in detection on a canary route
```

*Start every new policy or rule-set upgrade in Detection mode (log only). Tune it with narrow exclusions. Then switch to Prevention (block).*

**Worked example:**

1. The partner's XML has a free-text remarks field that says `Fragile -- do not stack; pallets 1 OR 2`.
2. In Detection, the log shows an SQL comment rule and an SQL keyword rule matching on `manifestXml`.
3. Their scores add up and pass the limit (check the current docs for severities).
4. Sanjay excludes those two rule IDs on `manifestXml` only.

"Why don't we just switch the rule off?" asks Amit.

"Then it's off for every field and every partner," says Sanjay. "Like this, every other field is still checked, and so is every other rule on that field."

That is what "narrow" means.

> **Boundary check:** a WAF finds known attack **patterns**. It cannot see broken access control (users reaching data they should not), misuse of business rules, or data it cannot read. It checks request bodies only up to a size limit. Check the current limits and what happens above them.

**Edge cases and exceptions:**

- **Exclusions that are too wide** (a whole rule, a whole body) turn off protection everywhere. Limit each one to one rule and one named field.
- **Detection that never ends** logs attacks and blocks none. Set an alert for production policies left in Detection.

> **Mini-challenge:** A partner's JSON calls fail because of an SQL injection match on a free-text field called `query`. A teammate suggests turning off the whole SQL injection group on that route. What should you do instead?

<details><summary>Answer</summary>

Exclude only the matched rule IDs, on the `query` field only. Test this in Detection first. Keep the group active for every other field. Then check that the app treats `query` as data, with parameterised queries (values sent separately from the SQL). The WAF no longer protects that one field.

</details>

> 🔗 **Workload deep dive:** to build a Front Door WAF rate-limit custom rule (a limit on requests per client) step by step, read one page. It is [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule).

### Putting the four together

```mermaid
mindmap
  root((Azure load balancing))
    Global L7
      Azure Front Door Standard
      Azure Front Door Premium
      WAF at the edge
      Private Link origins
      Caching and rules engine
    Global DNS or L4
      Traffic Manager
      Routing methods
      Cross-region Load Balancer
      Anycast static IP
    Regional L7
      Application Gateway v2
      WAF_v2 with DRS 2.2
      Application Gateway for Containers
      Path routing and mTLS
    Regional L4
      Load Balancer Standard
      HA ports
      Outbound rules
      Zone-redundant frontends
```

*The four families. Most production designs use one global entry point and at most one regional layer.*

"Four services?" asks Seema. "Can't we buy one that does everything?"

"We have four kinds of traffic," says Ritu. "A web page and a file transfer don't fit through the same door."

Each traffic flow has its own answer:

| Flow | Type | Answer |
|---|---|---|
| ShipTrack for customers | Global HTTP | Front Door Premium |
| Leeds operations console | Regional, private HTTP | Application Gateway v2 |
| SFTP and EDI | Needs one static IP and global failover | Cross-region Load Balancer |
| SQL Server VMs of an old reporting tool | Internal TCP | Internal Load Balancer Standard |

No flow needs more than two layers.

### Stop traffic flapping and stale routes during failover

**A sticky home region.** When two regions are almost equally close to a user, the "fastest" one can change from minute to minute. Each jump lands on a region with cold caches, new connections and maybe older data. The average looks fine, but slow requests suffer. In Front Door, latency sensitivity decides how much extra delay still counts as "fast enough". Zero means only the very fastest wins. A small allowance shares traffic between close origins, which is steadier for load but doesn't keep one customer in one place. If each customer's data lives in one region, give them a home region. For example, send them to a regional host name, or let the app forward the request. Still fail over when the home region is unhealthy. To see that it works, count how often one customer's requests change region within an hour.

**The most specific route wins.** Front Door picks the route with the most exact path. A route for `/api/tracking/uploads/*` beats the catch-all `/*`, and it can point to a different origin group. So moving the catch-all in a failover leaves the uploads route aimed at the old region. Its health probe may still pass while real requests return errors. List every route and its origin group in the runbook, or change them together in code. Afterwards, group errors by route and origin in the access log.

### Host headers, apex certificates and Degraded endpoints

**Keep the Host header.** The Host header tells an app which address the user typed. A proxy may replace it with the backend's own name, such as an `azurewebsites.net` address. The app then builds sign-in redirects and cookies for the wrong name, and users go round in a loop. Keep the public host name all the way: set the origin host header to it, and add the same custom domain and certificate on the backend. Make the app read the forwarded protocol header too. Test a full sign-in and check every redirect address.

**Apex domain certificates.** An apex is the bare domain, such as `aethercorp.example`. It can't have a normal CNAME record, so it uses an alias or a flattened record. A managed certificate may then fail to renew by itself, because the service can't confirm the domain in the usual way. You may have to publish a new validation TXT record. A DNS provider move can also lose old records. Watch the domain's validation state and alert on certificates near expiry.

**All endpoints Degraded.** Traffic Manager marks an endpoint Degraded when its probe fails. If all of them are Degraded, it still answers as if they were healthy, because giving no answer would be worse. Users keep working, but failover has stopped protecting you. Alert on endpoint status itself, not only on user errors. Then check the probe path, port, protocol, host header and firewall rules. A redirect on the probe path counts as a failure unless you allow that status code.

## Boundaries and the Well-Architected lens

Each of the four is the right answer to something. Most wrong designs use a good service in the wrong place.

### When to use each one

- **Azure Front Door Premium:** use it for any public HTTP workload with users in more than one part of the world. Also for any app that needs a managed WAF, and any app whose origins must not be public. *(Security, Performance Efficiency, Reliability.)*
- **Azure Front Door Standard:** public static content, marketing sites, and APIs that already have a WAF and do not need private origins. *(Cost Optimisation.)*
- **Traffic Manager:** global failover for protocols that are not HTTP, for endpoints outside Azure, or as a DNS-level backup in front of Front Door. *(Reliability.)*
- **Application Gateway v2:** regional HTTP entry for **internal** apps reached over ExpressRoute or VPN. Also for workloads that need regional mTLS or complex rewrites, and for AKS clusters that need a WAF inside the VNet. *(Security, Operational Excellence.)*
- **Application Gateway for Containers:** Kubernetes-style entry to AKS with Gateway API. It is mainly the replacement for retired NGINX-based ingress. *(Operational Excellence.)*
- **Load Balancer Standard:** anything that uses TCP or UDP. For example SQL Server Always On listeners on VMs, SFTP, log collectors, pairs of network appliances with HA ports, and the internal frontend under a Private Link service. *(Reliability, Performance Efficiency.)*

### When NOT to use them

- **Do not put Traffic Manager in front of Front Door "for routing".** Front Door already routes globally. The only good reason is a planned DNS-level way out, with a tested runbook.
- **Do not put Front Door behind Traffic Manager behind Front Door.** If you cannot explain which layer makes the routing decision, you have too many layers.
- **Do not use Application Gateway only to end TLS for one App Service.** App Service does TLS itself. Front Door can reach App Service privately. The gateway adds cost and work for no gain.
- **Do not run two WAFs on the same request.** There is one exception. You can write down what the second one catches that the first does not (more on this below).
- **Do not use Front Door for internal-only apps.** If the users are on the company network, use an internal Application Gateway over ExpressRoute. It is simpler and keeps the traffic away from the internet edge.
- **Do not use Load Balancer for HTTP routing.** It cannot see paths or host names. You would end up building your own reverse proxy on VMs behind it.

### Chaining: when Front Door to Application Gateway is right, and when it's waste

**In plain English:** chaining sends a request through a global balancer and then a regional one. It is worth the cost when each layer has its own job. For example, the edge stops attacks from the internet, and the regional gateway lets the Leeds staff in.

**The everyday analogy:** a club has a door check at the street and a guest list at the VIP room. That makes sense. Two guards at the same door with slightly different lists only make the queue longer.

Chaining **Azure Front Door → Application Gateway → AKS or App Service** is a common reference design, and it is often right. It is also the most common cause of wasted double WAFs.

```mermaid
flowchart TB
  subgraph good["Justified chain"]
    U1["Internet users"] --> FD1["Azure Front Door Premium<br/>WAF in Prevention"]
    FD1 -->|"Private Link"| AG1["Application Gateway Standard_v2<br/>no WAF, path routing, mTLS"]
    Corp["Leeds users over ExpressRoute"] --> AG1
    AG1 --> AKS1["AKS internal ingress"]
  end
  subgraph waste["Double-WAF waste"]
    U2["Internet users"] --> FD2["Azure Front Door Premium<br/>WAF policy A"]
    FD2 --> AG2["Application Gateway WAF_v2<br/>WAF policy B, public IP"]
    AG2 --> App2["App Service with public access"]
  end
```

*Left: one WAF at the edge, a regional gateway with its own job, and private origins. Right: two WAFs, two lists of tuning work and a public way around the edge.*

The chain is **justified** when the regional gateway does something that Front Door cannot or should not do:

- **Internal users** reach the same app privately over ExpressRoute. They need a regional entry point that never touches the internet edge.
- You need **regional mTLS** to back ends, or a check of client certificates at a regional boundary.
- You have **many back-end pools per region**, with complex path maps, rewrites or listeners for each site. You prefer to manage these close to the workload.
- **AKS ingress** must sit inside the VNet for policy reasons.

The chain is **waste** when:

- the regional gateway only ends TLS and forwards to one back end;
- both layers run full managed rule sets in Prevention on the same traffic;
- the regional gateway still has a public IP that accepts traffic from anywhere.

Some regulators like to see a regional control. If you must keep a WAF at both layers, split the work clearly:

- **at the edge:** the managed rule set and bot protection;
- **at the regional layer:** no WAF, or a small set of custom rules for the internal path only.

One team owns both policies, in one repo, and reviews one set of exclusions together.

**Worked example:**

- A customer in Lyon enters a Paris POP and passes the Front Door WAF. The request reaches the UK South gateway over Private Link.
- A dispatcher in Leeds reaches the same gateway's private frontend over ExpressRoute.

One gateway, two entrances, one managed rule set. Without the Leeds path, Front Door straight to an internal Load Balancer would be enough.

> **Boundary check:** each layer adds a network step, a line on the bill and a timeout. Outer timeouts must be longer than inner ones. If not, the edge gives up while the gateway is still working. A "just in case" public frontend on the gateway breaks the security of the chain.

> **Mini-challenge:** An auditor asks for proof that internet traffic cannot reach the Leeds console without passing the Front Door WAF. The gateway has only a private frontend. Is that enough?

<details><summary>Answer</summary>

Not yet. You must also show that:

- nothing else publishes the console (no public IP on the AKS ingress);
- Front Door reaches the gateway only through its approved Private Link connection;
- an Azure Policy blocks public IPs in that landing zone, so this stays true.

The proof is the policy assignment and a Resource Graph query (a search across your Azure resources), not a diagram.

</details>

> **Watch out!** Front Door in front of a public origin is **not** a security boundary by itself. Without Private Link, you must lock the origin to your own profile in two places:
>
> - at the network layer, allow only the `AzureFrontDoor.Backend` service tag, **and**
> - at the app or gateway layer, check that the `X-Azure-FDID` header equals your profile's ID.
>
> The service tag alone lets in every Front Door customer in the world.

### Non-HTTP workloads

**In plain English:** file transfers and old partner protocols need a balancer that only moves TCP connections. Partners often need one fixed address for their firewall.

AetherCorp has two flows that are not HTTP. The month-4 design ignored them:

- **SFTP drop** for shippers who still send manifests (cargo lists) as files. TCP 22.
- **EDI over AS2 and an old TCP socket** for two large carriers. The carriers keep fixed IP allow-lists on their side.

Front Door and Application Gateway cannot carry them. These are the options:

| Requirement | Choice |
|---|---|
| Regional, zone-redundant TCP | Load Balancer Standard with zone-redundant frontend |
| Global, single static IP, fast failover for TCP or UDP | Cross-region Load Balancer in front of regional Standard Load Balancers |
| Global failover where DNS-speed failover is acceptable, or mixed Azure and on-premises endpoints | Traffic Manager with TCP probes |
| Fixed **outbound** IP for partner allow-lists | NAT Gateway or Load Balancer outbound rules; see Chapter 3 |

```mermaid
flowchart LR
  Carrier["Carrier EDI client"] --> GLB["Cross-region Load Balancer<br/>static anycast IP"]
  GLB --> LB1["Load Balancer Standard UK South"]
  GLB --> LB2["Load Balancer Standard West Europe"]
  LB1 --> VM1["VM Scale Set EDI UK South"]
  LB2 --> VM2["VM Scale Set EDI West Europe"]
  VM1 --> NAT1["NAT Gateway UK South"]
  VM2 --> NAT2["NAT Gateway West Europe"]
```

*Global failover without HTTP: one anycast IP for the carrier to allow, regional Standard Load Balancers, and clear outgoing paths through NAT Gateways.*

**The everyday analogy:** one national phone number that rings in the nearest open call centre. But a TCP session in a failed region is lost, and the client must connect again.

**Worked example:**

- A carrier's allow-list takes three weeks to change.
- With the cross-region Load Balancer, they allow one static IP. After a UK South failure, new connections to it go to West Europe. They change nothing.
- But connections that AetherCorp **starts** leave through the NAT Gateway of whichever region is serving.

"So one address was enough after all?" asks Kiran.

"For the calls that come in," says Ritu. "When we call the carrier, we go out by another door, and each region has its own."

So the carrier's allow-list needs **both** NAT IPs on day one. If not, the first real failover breaks every outgoing call.

> **Boundary check:** the cross-region Load Balancer only gives one fixed incoming address and failover. It does not carry sessions across regions, give one outgoing IP, or sit in front of on-premises endpoints (that is Traffic Manager). A half-uploaded file from a broken SFTP session must be found and thrown away, not processed.

### Hard boundaries, quotas and limits

Check the current limits for every number here, because they change.

- **Front Door** limits how many endpoints, routes, origin groups, origins and WAF rules one profile can have. Large SaaS designs with many customers hit the route and custom-domain limits first.
- **Front Door Private Link origins** are Premium only. They support a fixed list of origin types: App Service, Storage, internal Load Balancer through a Private Link service, and others (check the current list). The origin side must **approve** the connection. A connection that is not approved looks like an outage.
- **Front Door probes** come from many POPs. A heavy health endpoint can become a load test that you run against yourself.
- **Traffic Manager** failover time is about probe interval × failure threshold + DNS TTL + **the behaviour of DNS servers that you do not control**.
- **Application Gateway** needs a **dedicated subnet**. Make it big enough for the maximum autoscale instance count plus private frontend IPs. Changing the subnet size later is painful. NSGs and UDRs on that subnet have documented limits.
- **Application Gateway** limits listeners, back-end pools, rules and certificates for each gateway. Designs for many customers with hundreds of custom domains often fit Front Door better.
- **Load Balancer**: a back-end pool lives in one VNet. A VM's network card (NIC) cannot be in both a public and an internal Standard LB pool for the same purpose without care. You must allow health probes from `AzureLoadBalancer`.
- **SKU traps:**
  - Basic Load Balancer and Basic public IP are retired (2025-09-30).
  - Application Gateway v1 is retired (2026-04-28).
  - Front Door classic retires on 2027-03-31.
  - Front Door DRS 1.x support for existing policies ends on 2027-03-26.
  - Mixing SKUs (Standard LB with a Basic public IP) was never allowed.

```mermaid
timeline
  title Load-balancing retirements to track
  2025-09-30 : Basic Load Balancer retired
             : Basic SKU public IP retired
  2026-03-31 : Default outbound access ends for new VNets
  2026-04-28 : Application Gateway v1 retired
  2027-03-26 : Front Door DRS 1.x support ends
  2027-03-31 : Front Door classic retires
  2027-09-30 : Azure CDN Standard from Microsoft classic retires
```

*Every date on this line is a migration that someone in your company owns. Put each one on the platform backlog with an owner.*

### The Well-Architected lens

| Pillar | Load-balancing decision |
|---|---|
| **Reliability** | One global entry point, with health-checked origins in two regions. Zone-redundant regional gateways. Probes that check the instance, not shared dependencies |
| **Security** | One WAF at the edge on DRS 2.2. Private Link origins with no public access. Certificates in Key Vault. TLS on every step |
| **Cost Optimisation** | No double WAF. Standard tier where Premium features are not used. Cache static content at the edge. Avoid many calls between regions |
| **Operational Excellence** | All routes and WAF policies kept as code. WAF changes go through Detection first. One team owns the edge |
| **Performance Efficiency** | Nearby POPs (chosen by DNS) and split TCP for faraway users. Data close to compute. Tune latency sensitivity on origin groups |

```mermaid
quadrantChart
  title Where each service sits
  x-axis Regional --> Global
  y-axis Layer 4 or DNS --> Layer 7
  quadrant-1 Global L7 edge
  quadrant-2 Regional L7 proxy
  quadrant-3 Regional L4
  quadrant-4 Global DNS or L4
  Front Door Premium: [0.9, 0.92]
  Front Door Standard: [0.85, 0.82]
  Application Gateway v2: [0.18, 0.85]
  App Gateway for Containers: [0.25, 0.72]
  Load Balancer Standard: [0.15, 0.12]
  Cross-region Load Balancer: [0.8, 0.15]
  Traffic Manager: [0.88, 0.3]
```

*First decide the need ("global or regional?", "must it see HTTP?"). Then pick the service in that corner.*

## AZ-305 decision matrix

Mark two things in every requirement: where the users are, and what kind of traffic they send.

### Choosing the entry point

| If the requirement says… | Choose… | Why the alternatives fail |
|---|---|---|
| Global HTTP app, users on several continents, WAF, lowest delay | **Azure Front Door Premium** | Traffic Manager has no WAF and no speed-up; Application Gateway is regional |
| Origins must have no public endpoint, users on the internet | **Front Door Premium with Private Link origins** | Standard cannot use Private Link. A service-tag lock still leaves a public endpoint |
| Static website and media, global, no managed WAF needed | **Front Door Standard** with caching | Premium costs more for features you will not use. CDN classic is retiring |
| Global failover for SFTP or a TCP protocol | **Cross-region Load Balancer** or **Traffic Manager** with TCP probes | Front Door and Application Gateway are HTTP only |
| Failover between Azure and your own datacentre | **Traffic Manager** with external endpoints | Cross-region LB back ends must be Azure regional LBs |
| EU users must only ever reach EU endpoints | **Front Door** routing rules with EU-only origin groups, or **Traffic Manager Geographic** | Performance routing aims for low delay, not for keeping data in the EU |
| Regional internal app for employees over ExpressRoute, WAF required | **Application Gateway v2** with a private frontend and WAF | Front Door is an internet edge |
| AKS ingress with Gateway API, WAF needed | **Application Gateway for Containers** (WAF on DRS 2.1) or **Front Door Premium** at the edge | The retired NGINX add-on gets no patches; AGIC is the older model |
| Balance TCP to SQL Server VMs or NVAs | **Load Balancer Standard** (internal, HA ports for NVAs) | Basic is retired; App Gateway cannot handle non-HTTP |
| Fixed outbound IP for partner allow-lists | **NAT Gateway** (or LB outbound rules) | New VNets have no default outbound access; incoming balancers do not fix outgoing traffic |

### Choosing the chain

| If the requirement says… | Choose… | Why the alternatives fail |
|---|---|---|
| Internet plus internal users, same app, regional inspection | Front Door Premium (WAF) → Private Link → **Application Gateway Standard_v2** → backend | WAF on both layers doubles cost and tuning |
| Internet only, App Service back end | Front Door Premium → Private Link → **App Service** directly | An Application Gateway adds nothing here |
| Internet only, AKS back end | Front Door Premium → Private Link service on **internal Load Balancer** → cluster ingress | A public AKS ingress is a way around the edge |
| Regulator demands two separate inspection points | Managed rules at the edge + a few regional custom rules, **one owner** | Two managed rule sets tuned separately cause false alarms in only one region |

> **Boundary check:** these tables give the usual answer for a clear need. Real needs are mixed ("global HTTP, but one partner needs a fixed IP"). Then the design often uses two rows at once. First split the need by traffic flow.

> **AZ-305 exam tip:** The exam often uses these patterns:
>
> - "global + HTTP + WAF + lowest latency" means Front Door;
> - "global + non-HTTP" means Traffic Manager or cross-region Load Balancer;
> - "regional + HTTP + WAF" means Application Gateway;
> - "regional + TCP/UDP" means Load Balancer.
>
> An option with Traffic Manager for an HTTP app that needs path-based routing or SSL offload (ending TLS before the app) is wrong. It is there to trick you.

> **Mini-challenge:** A shipping customer in Lyon reports errors that come and go for about ten minutes, every time UK South has planned maintenance. The month-4 design is still in place. Which layer causes this, and what single change fixes it?

<details><summary>Answer</summary>

The errors come from **DNS caching**. Traffic Manager changes its answer when the UK South probe fails. But the customer's company DNS server keeps giving the old answer after the TTL ends. Front Door was also looking up the Traffic Manager name from its own POPs, which added a second cache.

The fix: **remove Traffic Manager**. Put both regional origins directly in a Front Door **origin group** with health probes. Front Door then fails over for each request, at the POP, without waiting for any DNS server.

</details>

## Infrastructure as code

The new design has fewer boxes than the quick fix. Here it becomes code, first the edge and then the regional parts.

All code below shows the **shape only: check the current API version** and current provider documentation before you use it. The Terraform samples use the **AzureRM 5.x** provider (GA 2026-07-28). That provider no longer registers resource providers by itself.

So register `Microsoft.Cdn` and `Microsoft.Network` in your subscription-vending layer (the process that creates new subscriptions, Chapter 6).

### AetherCorp's target design

```mermaid
flowchart LR
  Users["UK and EU users"] --> AFD["Azure Front Door Premium<br/>WAF DRS 2.2 Prevention"]
  subgraph uks["UK South spoke"]
    PLS1["Private Link service"] --> ILB1["Load Balancer Standard internal"]
    ILB1 --> AKS1["AKS ShipTrack"]
  end
  subgraph weu["West Europe spoke"]
    PLS2["Private Link service"] --> ILB2["Load Balancer Standard internal"]
    ILB2 --> AKS2["AKS ShipTrack"]
    SQLR["Azure SQL readable geo-replica"]
  end
  AFD -->|"Private Link"| PLS1
  AFD -->|"Private Link"| PLS2
  AKS2 --> SQLR
  KV["Key Vault"] -.-> AFD
```

*One global edge, one WAF, no public origins, and a readable database copy in West Europe so EU reads stay in the EU.*

The database change also mattered. It is a readable geo-replica (a copy in another region) for tracking queries, which mostly read. Writes still go to UK South. Rahul owns it, and Chapter 7 discusses it under BCDR (business continuity and disaster recovery).

It mattered as much as the edge change. Front Door made the connection fast, and the replica made the queries local.

### Front Door Premium with a WAF policy and a Private Link origin (Bicep)

```bicep
// Shape only: check the current API version for Microsoft.Cdn and Microsoft.Network.
@description('Short workload name, for example shiptrack')
param workload string
param env string = 'prod'
@description('Resource ID of the origin, for example an App Service or a Private Link service')
param originResourceId string
param originHostName string
param originLocation string
@allowed([ 'sites', '' ])
@description('Private Link group ID: sites for App Service, empty for a Private Link service')
param privateLinkGroupId string = 'sites'
param wafMode string = 'Detection'   // promote to Prevention after tuning

resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: 'waf${workload}${env}'
  location: 'Global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: {
      enabledState: 'Enabled'
      mode: wafMode
      requestBodyCheck: 'Enabled'
    }
    managedRules: {
      managedRuleSets: [
        {
          ruleSetType: 'Microsoft_DefaultRuleSet'
          ruleSetVersion: '2.2'
          ruleSetAction: 'Block'       // DRS 2.x uses anomaly scoring
          exclusions: []               // add narrow, reviewed exclusions here
        }
        {
          ruleSetType: 'Microsoft_BotManagerRuleSet'
          ruleSetVersion: '1.1'        // check the current bot rule set version
        }
      ]
    }
  }
}

resource profile 'Microsoft.Cdn/profiles@2024-02-01' = {
  name: 'afd-${workload}-${env}'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' }
  identity: { type: 'SystemAssigned' }   // to read customer-managed certs from Key Vault
}

resource endpoint 'Microsoft.Cdn/profiles/afdEndpoints@2024-02-01' = {
  parent: profile
  name: 'fde-${workload}-${env}'
  location: 'global'
  properties: { enabledState: 'Enabled' }
}

resource originGroup 'Microsoft.Cdn/profiles/originGroups@2024-02-01' = {
  parent: profile
  name: 'og-${workload}'
  properties: {
    loadBalancingSettings: {
      sampleSize: 4
      successfulSamplesRequired: 3
      additionalLatencyInMilliseconds: 50
    }
    healthProbeSettings: {
      probePath: '/healthz/ready'       // instance health, not the database
      probeRequestType: 'HEAD'
      probeProtocol: 'Https'
      probeIntervalInSeconds: 60
    }
    sessionAffinityState: 'Disabled'
  }
}

resource origin 'Microsoft.Cdn/profiles/originGroups/origins@2024-02-01' = {
  parent: originGroup
  name: 'origin-${originLocation}'
  properties: {
    hostName: originHostName
    originHostHeader: originHostName    // must match the origin certificate
    httpsPort: 443
    priority: 1
    weight: 1000
    enforceCertificateNameCheck: true
    sharedPrivateLinkResource: {
      privateLink: { id: originResourceId }
      groupId: empty(privateLinkGroupId) ? null : privateLinkGroupId
      privateLinkLocation: originLocation
      requestMessage: 'Front Door ${profile.name} for ${workload}'
    }
  }
}

resource route 'Microsoft.Cdn/profiles/afdEndpoints/routes@2024-02-01' = {
  parent: endpoint
  name: 'route-default'
  properties: {
    originGroup: { id: originGroup.id }
    supportedProtocols: [ 'Https' ]
    httpsRedirect: 'Enabled'
    forwardingProtocol: 'HttpsOnly'
    patternsToMatch: [ '/*' ]
    linkToDefaultDomain: 'Enabled'
  }
  dependsOn: [ origin ]
}

resource securityPolicy 'Microsoft.Cdn/profiles/securityPolicies@2024-02-01' = {
  parent: profile
  name: 'sp-${workload}'
  properties: {
    parameters: {
      type: 'WebApplicationFirewall'
      wafPolicy: { id: waf.id }
      associations: [
        {
          domains: [ { id: endpoint.id } ]
          patternsToMatch: [ '/*' ]
        }
      ]
    }
  }
}

output endpointHostName string = endpoint.properties.hostName
```

After deployment, the owner of the origin must **approve** the private endpoint connection. Do this automatically in the same pipeline. Then it never becomes a manual step at 2 a.m.:

```bash
# Shape only: check current az CLI syntax.
# List pending private endpoint connections on the origin and approve the Front Door one.
conn_id=$(az network private-endpoint-connection list \
  --id "$ORIGIN_RESOURCE_ID" \
  --query "[?properties.privateLinkServiceConnectionState.status=='Pending'].id | [0]" -o tsv)

az network private-endpoint-connection approve \
  --id "$conn_id" \
  --description "Approved by platform pipeline for Front Door"

# Confirm the origin now refuses public traffic
az webapp show -g rg-shiptrack-weu -n app-shiptrack-weu \
  --query "publicNetworkAccess"
```

### The same Front Door in Terraform (AzureRM 5.x)

```hcl
# Shape only: check the AzureRM 5.x docs for current argument names.
variable "workload"            { type = string }
variable "env" {
  type    = string
  default = "prod"
}
variable "resource_group_name" { type = string }
variable "origins" {
  description = "Regional origins reached over Private Link"
  type = map(object({
    host_name          = string
    location           = string
    private_link_id    = string
    private_link_type  = optional(string) # "sites" for App Service, null for a Private Link service
    priority           = optional(number, 1)
    weight             = optional(number, 1000)
  }))
}
variable "waf_mode" {
  type    = string
  default = "Detection"
  validation {
    condition     = contains(["Detection", "Prevention"], var.waf_mode)
    error_message = "waf_mode must be Detection or Prevention."
  }
}

resource "azurerm_cdn_frontdoor_profile" "this" {
  name                = "afd-${var.workload}-${var.env}"
  resource_group_name = var.resource_group_name
  sku_name            = "Premium_AzureFrontDoor"
}

resource "azurerm_cdn_frontdoor_firewall_policy" "this" {
  name                = "waf${var.workload}${var.env}"
  resource_group_name = var.resource_group_name
  sku_name            = azurerm_cdn_frontdoor_profile.this.sku_name
  mode                = var.waf_mode
  enabled             = true

  managed_rule {
    type    = "Microsoft_DefaultRuleSet"
    version = "2.2"
    action  = "Block"
  }
  managed_rule {
    type    = "Microsoft_BotManagerRuleSet"
    version = "1.1"
    action  = "Block"
  }
}

resource "azurerm_cdn_frontdoor_endpoint" "this" {
  name                     = "fde-${var.workload}-${var.env}"
  cdn_frontdoor_profile_id = azurerm_cdn_frontdoor_profile.this.id
}

resource "azurerm_cdn_frontdoor_origin_group" "this" {
  name                     = "og-${var.workload}"
  cdn_frontdoor_profile_id = azurerm_cdn_frontdoor_profile.this.id
  session_affinity_enabled = false

  load_balancing {
    sample_size                        = 4
    successful_samples_required        = 3
    additional_latency_in_milliseconds = 50
  }
  health_probe {
    path                = "/healthz/ready"
    protocol            = "Https"
    request_type        = "HEAD"
    interval_in_seconds = 60
  }
}

resource "azurerm_cdn_frontdoor_origin" "regional" {
  for_each                       = var.origins
  name                           = "origin-${each.key}"
  cdn_frontdoor_origin_group_id  = azurerm_cdn_frontdoor_origin_group.this.id
  enabled                        = true
  host_name                      = each.value.host_name
  origin_host_header             = each.value.host_name
  certificate_name_check_enabled = true
  priority                       = each.value.priority
  weight                         = each.value.weight

  private_link {
    request_message        = "Front Door ${var.workload} ${var.env}"
    target_type            = each.value.private_link_type
    location               = each.value.location
    private_link_target_id = each.value.private_link_id
  }
}

resource "azurerm_cdn_frontdoor_route" "default" {
  name                          = "route-default"
  cdn_frontdoor_endpoint_id     = azurerm_cdn_frontdoor_endpoint.this.id
  cdn_frontdoor_origin_group_id = azurerm_cdn_frontdoor_origin_group.this.id
  cdn_frontdoor_origin_ids      = [for o in azurerm_cdn_frontdoor_origin.regional : o.id]
  supported_protocols           = ["Https"]
  https_redirect_enabled        = true
  forwarding_protocol           = "HttpsOnly"
  patterns_to_match             = ["/*"]
  link_to_default_domain        = true
}

resource "azurerm_cdn_frontdoor_security_policy" "waf" {
  name                     = "sp-${var.workload}"
  cdn_frontdoor_profile_id = azurerm_cdn_frontdoor_profile.this.id
  security_policies {
    firewall {
      cdn_frontdoor_firewall_policy_id = azurerm_cdn_frontdoor_firewall_policy.this.id
      association {
        domain { cdn_frontdoor_domain_id = azurerm_cdn_frontdoor_endpoint.this.id }
        patterns_to_match = ["/*"]
      }
    }
  }
}
```

> **Try this yourself:**
>
> 1. Deploy the module with `waf_mode = "Detection"` against a test App Service.
> 2. Send a request with `?id=1' OR '1'='1`.
> 3. In Log Analytics, find the matched rule in the `AzureDiagnostics` or Front Door WAF log table.
> 4. Add an exclusion for only the query parameter that you control, not the whole rule.

> **Mini-challenge:** Six weeks after go-live, the Front Door WAF log shows dozens of SQL injection matches a day and no blocked requests. Nobody changed the WAF. Using only the code above, what is the likely cause?

<details><summary>Answer</summary>

Both modules use **Detection** by default (`wafMode` and `waf_mode`), and nobody set `Prevention` for production. Set the mode clearly in the production parameters. Make the pipeline fail, or raise an alert, when a production policy stays in Detection after the tuning period.

</details>

### Application Gateway v2 with a WAF policy (Bicep)

Use this for the **internal** path: Leeds users reach ShipTrack's operations console over ExpressRoute.

- The listener is private.
- The certificate comes from Key Vault.
- The WAF policy is a separate resource, so you can version and review it on its own.

```bicep
// Shape only: check the current API version for Microsoft.Network.
param location string = resourceGroup().location
param name string
param subnetId string                 // dedicated Application Gateway subnet
param privateFrontendIp string
param keyVaultSecretId string         // unversioned secret URI for automatic rotation
param identityId string               // user-assigned identity with Key Vault Secrets User
param backendFqdn string
param zones array = [ '1', '2', '3' ]

resource wafPolicy 'Microsoft.Network/ApplicationGatewayWebApplicationFirewallPolicies@2024-05-01' = {
  name: 'wafp-${name}'
  location: location
  properties: {
    policySettings: {
      state: 'Enabled'
      mode: 'Prevention'
      requestBodyCheck: true
    }
    managedRules: {
      managedRuleSets: [
        {
          ruleSetType: 'Microsoft_DefaultRuleSet'
          ruleSetVersion: '2.2'
        }
      ]
      exclusions: []
    }
  }
}

resource agw 'Microsoft.Network/applicationGateways@2024-05-01' = {
  name: name
  location: location
  zones: zones
  identity: {
    type: 'UserAssigned'
    userAssignedIdentities: { '${identityId}': {} }
  }
  properties: {
    sku: { name: 'WAF_v2', tier: 'WAF_v2' }
    autoscaleConfiguration: { minCapacity: 2, maxCapacity: 10 }
    firewallPolicy: { id: wafPolicy.id }
    gatewayIPConfigurations: [ { name: 'gwip', properties: { subnet: { id: subnetId } } } ]
    frontendIPConfigurations: [
      {
        name: 'fe-private'
        properties: {
          privateIPAllocationMethod: 'Static'
          privateIPAddress: privateFrontendIp
          subnet: { id: subnetId }
        }
      }
    ]
    frontendPorts: [ { name: 'p443', properties: { port: 443 } } ]
    sslCertificates: [ { name: 'cert', properties: { keyVaultSecretId: keyVaultSecretId } } ]
    sslPolicy: { policyType: 'Predefined', policyName: 'AppGwSslPolicy20220101S' } // check current policies
    backendAddressPools: [ { name: 'pool', properties: { backendAddresses: [ { fqdn: backendFqdn } ] } } ]
    probes: [
      {
        name: 'ready'
        properties: {
          protocol: 'Https'
          path: '/healthz/ready'
          interval: 30
          timeout: 10
          unhealthyThreshold: 3
          pickHostNameFromBackendHttpSettings: true
          match: { statusCodes: [ '200-299' ] }
        }
      }
    ]
    backendHttpSettingsCollection: [
      {
        name: 'https'
        properties: {
          port: 443
          protocol: 'Https'
          pickHostNameFromBackendAddress: true
          requestTimeout: 30
          probe: { id: resourceId('Microsoft.Network/applicationGateways/probes', name, 'ready') }
          connectionDraining: { enabled: true, drainTimeoutInSec: 60 }
        }
      }
    ]
    httpListeners: [
      {
        name: 'listener'
        properties: {
          frontendIPConfiguration: { id: resourceId('Microsoft.Network/applicationGateways/frontendIPConfigurations', name, 'fe-private') }
          frontendPort: { id: resourceId('Microsoft.Network/applicationGateways/frontendPorts', name, 'p443') }
          protocol: 'Https'
          sslCertificate: { id: resourceId('Microsoft.Network/applicationGateways/sslCertificates', name, 'cert') }
        }
      }
    ]
    requestRoutingRules: [
      {
        name: 'rule'
        properties: {
          ruleType: 'Basic'
          priority: 100
          httpListener: { id: resourceId('Microsoft.Network/applicationGateways/httpListeners', name, 'listener') }
          backendAddressPool: { id: resourceId('Microsoft.Network/applicationGateways/backendAddressPools', name, 'pool') }
          backendHttpSettings: { id: resourceId('Microsoft.Network/applicationGateways/backendHttpSettingsCollection', name, 'https') }
        }
      }
    ]
  }
}
```

Application Gateway with only a private frontend (no public one at all) has its own requirements. Check the current documentation for the feature's status and subnet rules before you rely on it.

### Application Gateway WAF policy in Terraform

The gateway code is long in Terraform too. The WAF policy changes most often and needs its own review:

```hcl
# Shape only: check the AzureRM 5.x docs.
resource "azurerm_web_application_firewall_policy" "ops" {
  name                = "wafp-agw-ops-${var.env}"
  resource_group_name = var.resource_group_name
  location            = var.location

  policy_settings {
    enabled            = true
    mode               = "Prevention"
    request_body_check = true
  }

  managed_rules {
    managed_rule_set {
      type    = "Microsoft_DefaultRuleSet"
      version = "2.2"
    }

    # One narrow, reviewed exclusion for the EDI XML field, not the whole rule.
    exclusion {
      match_variable          = "RequestArgNames"
      selector                = "manifestXml"
      selector_match_operator = "Equals"
    }
  }

  custom_rules {
    name      = "AllowLeedsOnly"
    priority  = 10
    rule_type = "MatchRule"
    action    = "Block"
    match_conditions {
      match_variables { variable_name = "RemoteAddr" }
      operator           = "IPMatch"
      negation_condition = true
      match_values       = var.leeds_ranges
    }
  }
}
```

### Load Balancer Standard and the cross-region tier (Terraform)

```hcl
# Shape only: check the AzureRM 5.x docs.
resource "azurerm_public_ip" "edi" {
  name                = "pip-edi-${var.region_short}"
  resource_group_name = var.resource_group_name
  location            = var.location
  sku                 = "Standard"          # Basic is retired
  allocation_method   = "Static"
  zones               = ["1", "2", "3"]
}

resource "azurerm_lb" "edi" {
  name                = "lb-edi-${var.region_short}"
  resource_group_name = var.resource_group_name
  location            = var.location
  sku                 = "Standard"

  frontend_ip_configuration {
    name                 = "fe"
    public_ip_address_id = azurerm_public_ip.edi.id
  }
}

resource "azurerm_lb_backend_address_pool" "edi" {
  name            = "be-edi"
  loadbalancer_id = azurerm_lb.edi.id
}

resource "azurerm_lb_probe" "tcp" {
  name                = "probe-tcp-22"
  loadbalancer_id     = azurerm_lb.edi.id
  protocol            = "Tcp"
  port                = 22
  interval_in_seconds = 5
}

resource "azurerm_lb_rule" "sftp" {
  name                           = "sftp"
  loadbalancer_id                = azurerm_lb.edi.id
  protocol                       = "Tcp"
  frontend_port                  = 22
  backend_port                   = 22
  frontend_ip_configuration_name = "fe"
  backend_address_pool_ids       = [azurerm_lb_backend_address_pool.edi.id]
  probe_id                       = azurerm_lb_probe.tcp.id
  disable_outbound_snat          = true      # egress goes through NAT Gateway
  idle_timeout_in_minutes        = 15
}

# Cross-region (global tier) in front of the regional load balancers
resource "azurerm_lb" "edi_global" {
  name                = "lb-edi-global"
  resource_group_name = var.global_resource_group_name
  location            = var.home_region      # must be a supported home region
  sku                 = "Standard"
  sku_tier            = "Global"

  frontend_ip_configuration {
    name                 = "fe-global"
    public_ip_address_id = var.global_public_ip_id   # Standard, Global tier public IP
  }
}
```

The NSG on the back-end subnet must allow TCP 22 from the internet **and** the `AzureLoadBalancer` service tag for probes. If you forget the second one, you get the usual "all back ends unhealthy" ticket.

For teams that use Bicep, here is the short shape of the regional Standard Load Balancer:

```bicep
// Shape only: check the current API version.
param name string
param location string = resourceGroup().location
param publicIpId string

resource lb 'Microsoft.Network/loadBalancers@2024-05-01' = {
  name: name
  location: location
  sku: { name: 'Standard', tier: 'Regional' }
  properties: {
    frontendIPConfigurations: [ { name: 'fe', properties: { publicIPAddress: { id: publicIpId } } } ]
    backendAddressPools: [ { name: 'be' } ]
    probes: [ { name: 'tcp22', properties: { protocol: 'Tcp', port: 22, intervalInSeconds: 5 } } ]
    loadBalancingRules: [
      {
        name: 'sftp'
        properties: {
          protocol: 'Tcp'
          frontendPort: 22
          backendPort: 22
          disableOutboundSnat: true
          frontendIPConfiguration: { id: resourceId('Microsoft.Network/loadBalancers/frontendIPConfigurations', name, 'fe') }
          backendAddressPool: { id: resourceId('Microsoft.Network/loadBalancers/backendAddressPools', name, 'be') }
          probe: { id: resourceId('Microsoft.Network/loadBalancers/probes', name, 'tcp22') }
        }
      }
    ]
  }
}
```

### Useful az CLI checks

```bash
# Shape only: check current az CLI syntax.
# 1. Find retired or retiring SKUs across the estate with Resource Graph.
az graph query -q "
resources
| where type =~ 'microsoft.network/loadbalancers' and sku.name =~ 'Basic'
   or type =~ 'microsoft.network/applicationgateways' and properties.sku.tier in~ ('Standard','WAF')
   or type =~ 'microsoft.network/frontdoors'
| project name, type, resourceGroup, subscriptionId, sku=tostring(sku.name)"

# 2. Which Front Door WAF policies are still on DRS 1.x?
az graph query -q "
resources
| where type =~ 'microsoft.network/frontdoorwebapplicationfirewallpolicies'
| mv-expand rs = properties.managedRules.managedRuleSets
| where rs.ruleSetType =~ 'Microsoft_DefaultRuleSet' and tostring(rs.ruleSetVersion) startswith '1.'
| project name, resourceGroup, version=tostring(rs.ruleSetVersion)"

# 3. Application Gateway backend health, the first thing to check on a 502.
az network application-gateway show-backend-health -g rg-ops-uks -n agw-ops-uks \
  --query "backendAddressPools[].backendHttpSettingsCollection[].servers[].{addr:address,health:health}"
```

### Guardrails checklist

Ask for proof at each box, not for a yes. For the second one, try to open the origin from your own phone, without the edge.

- [ ] **One global entry point** for each public HTTP app: Front Door Standard or Premium. Do not put Traffic Manager in front of it or behind it without a written reason and a tested runbook.
- [ ] **Origins are private.** Use Front Door Premium Private Link origins. On Standard, use the `AzureFrontDoor.Backend` service tag and check the `X-Azure-FDID` header. An Azure Policy audits App Services and gateways with public network access in landing-zone subscriptions.
- [ ] **One WAF owner, one rule-set plan.** Managed rules at the edge on **DRS 2.2**. A regional WAF only with a written reason. No Front Door policy stays on DRS 1.x after its support date.
- [ ] **New WAF policies and rule-set upgrades start in Detection.** They move to Prevention through a pull request with proof from the logs.
- [ ] **Health probes check the instance**, use HEAD where possible, and never depend on shared databases.
- [ ] **Certificates stay in Key Vault.** Services read them with a managed identity, using references without a version so renewal works.
- [ ] **TLS on every step**, at least TLS 1.2, and the origin host header matches the origin certificate.
- [ ] **No retired SKUs.** A scheduled Resource Graph query finds Basic LB, Basic public IP, Application Gateway v1 and Front Door classic.
- [ ] **Application Gateway subnets** are dedicated and big enough for maximum autoscale.
- [ ] **Non-HTTP flows** have their own design: Load Balancer Standard, the cross-region tier or Traffic Manager. Outgoing traffic goes clearly through NAT Gateway or the firewall.
- [ ] **Diagnostic settings** send Front Door, WAF, Application Gateway and Load Balancer logs to the central Log Analytics workspace (Chapter 9).

## War stories

In each story, the setup looked safe on paper. Ask what was really tested, and who owned it.

> **War story:** *The health probe that loved the homepage.*
>
> - A retailer ran two regions with Traffic Manager Priority routing and an HTTP probe on `/`.
> - During a database failover, the API tier returned 503 for forty minutes.
> - The homepage was a static file and kept returning 200. So Traffic Manager never moved to the healthy second region.
>
> The fix was a `/healthz/ready` endpoint that checked whether the instance itself could serve API requests. They also added an alert on the API error rate that called a person, separate from the probe. Lesson: **a probe is a promise**. Write down what "healthy" means before you write the endpoint.

> **War story:** *The bypass nobody tested.*
>
> - A company put Front Door Premium with a strict WAF in front of an App Service. They told the auditors the app was protected.
> - The App Service still had public network access on and no access restrictions.
> - A scanner found the `azurewebsites.net` hostname in certificate transparency logs (public lists of certificates). It went straight past the WAF.
>
> The fix took one afternoon. It was a Private Link origin, `publicNetworkAccess` disabled, and an Azure Policy in `deny` mode on the landing zone so it could not happen again. Closing the audit finding took three months.

> **War story:** *Two WAFs, two truths.* This is AetherCorp's own month-4 incident.
>
> - The EDI partner's XML upload was blocked in West Europe only.
> - The Application Gateway WAF there had never been tuned. The Front Door WAF had the exclusion.
> - The incident review did not blame the person who added the second WAF. It asked why no single person owned WAF policy.
>
> Now Sanjay owns WAF policy as code in one repository. The regional gateways run Standard_v2 without WAF on the internet path. The cost of checking twice is gone from the bill.

## Interview corner

Answer each question in two sentences first. Then add the reasons.

**Q1. A global HTTP app needs a WAF, the lowest delay for users in Europe and Asia, and origins with no public access. What do you choose?**
Azure Front Door **Premium**.

- It gives low delay through nearby points of presence (chosen by DNS since Front Door moved to unicast routing) and split TCP.
- It includes managed WAF rule sets (DRS 2.2).
- Private Link origins let you turn off public access on the origin.

Traffic Manager cannot pass or check traffic. Application Gateway covers only one region. More in [Interview bank · Tier 2](#az-interview-tier2).

**Q2. When is it right to chain Front Door and Application Gateway?**
When the regional gateway has a job that Front Door cannot do:

- private access for internal users over ExpressRoute;
- regional mTLS;
- complex routing in each region;
- entry to AKS inside the VNet.

Keep the managed WAF at one layer only. Reach the gateway over Private Link, and remove its public frontend. Otherwise, go straight from Front Door to the origin over Private Link.

**Q3. Why did Traffic Manager failover take ten minutes when the TTL was 60 seconds?**
Because Traffic Manager only changes a DNS answer. Failover time is the sum of:

- probe interval × failure threshold;
- the TTL;
- whatever DNS servers and client software do with their caches.

Some company DNS servers ignore low TTLs. For HTTP, Front Door fails over for each request at the edge. For TCP, the cross-region Load Balancer fails over at the routing layer.

**Q4. All backends behind a Standard Load Balancer show unhealthy, but the VMs are fine. What do you check first?**
First check the NSG on the back-end subnet or NIC. It must allow the `AzureLoadBalancer` service tag on the probe port (probes come from 168.63.129.16). Then check that the probe port and path really answer through the VM's own firewall. See [Interview bank · Tier 1](#az-interview-tier1).

**Q5. Your Front Door WAF is on DRS 1.1. What's your plan?**
On Front Door, support for existing DRS 1.x policies ends on 2027-03-26. DRS 2.2 has been GA on Front Door since 2026-03-17. So I would:

1. create a new policy on DRS 2.2 in Detection mode;
2. attach it to a canary route (a small test route) or a staging endpoint;
3. compare matched rules for two weeks;
4. copy over only the exclusions that are still needed;
5. switch to Prevention and move the production routes.

More practice in [Interview bank · Tier 3](#az-interview-tier3).

## Check your understanding

**1. "Global HTTP app, managed WAF, no public origin endpoint." Which service and tier?**

<details><summary>Answer</summary>

Front Door **Premium**. Standard has no managed rule sets or Private Link origins. Traffic Manager cannot check HTTP. Application Gateway covers only one region.

</details>

**2. Since May 2026, how does a user reach a particular Front Door POP?**

<details><summary>Answer</summary>

Through DNS. Unicast routing returns the address of a nearby POP, chosen from the client's IP or the DNS server's IP. Only the cross-region Load Balancer still uses a static anycast IP.

</details>

**3. The Traffic Manager TTL is 60 seconds. Why do some users wait ten minutes?**

<details><summary>Answer</summary>

Finding the failure takes the interval times the threshold. Some DNS servers keep answers after the TTL ends. Open or saved connections never look up the name again.

</details>

**4. What happens if the readiness probe checks the shared database and the database fails over?**

<details><summary>Answer</summary>

Every instance fails together. The balancer removes all of them, and a short problem becomes an outage.

</details>

**5. A carrier needs one fixed inbound IP for TCP and fast failover. Traffic Manager or cross-region Load Balancer?**

<details><summary>Answer</summary>

Cross-region Load Balancer: one static anycast IP, and failover at the routing layer. For outgoing traffic, the carrier's list still needs the NAT IPs of both regions.

</details>

**6. When is Front Door in front of Application Gateway justified?**

<details><summary>Answer</summary>

When the gateway has its own job: internal users over ExpressRoute, regional mTLS, or AKS entry inside the VNet. Keep the managed WAF at the edge and give the gateway no public frontend.

</details>

## Key takeaways

- Sort every need by two questions: **global or regional**, and **L7 or L4/DNS**. The grid then gives you the service.
- **Front Door Standard or Premium** is the usual internet edge for HTTP. Premium adds managed WAF rule sets and **Private Link origins**. **Front Door classic retires 2027-03-31**.
- **Traffic Manager only answers DNS.** It is not a proxy. Use it for non-HTTP, mixed endpoints or as a planned backup, never as an HTTP router.
- **Application Gateway v2** is the regional L7 proxy. It is best for internal apps and regional jobs. **v1 retired on 2026-04-28.** **Application Gateway for Containers** is the option built for AKS, with WAF on DRS 2.1.
- **Load Balancer Standard** handles TCP and UDP. The **cross-region tier** gives a global anycast IP. **Basic retired on 2025-09-30.**
- **One WAF owner, one managed rule set at the edge, DRS 2.2.** Detection before Prevention.
- **Lock the origin:** Private Link on Premium, or service tag plus `X-Azure-FDID` on Standard.
- **Probes check the instance, not shared dependencies**, and must be cheap.
- **TLS on every step**, certificates in Key Vault, and host names that match.
- A fast edge does not fix slow data. Put **reads close to users**, or accept the delay. See [Enterprise Architecture governance](#ea-governance) for *why* the platform team owns the edge. The cost side is in [FinOps](#ea-finops) and [Chapter 8](#az-cost).

> 🔗 **Workload deep dive:** an API gateway layer such as API Management can sit behind the edge. See [Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins), [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk) and the [Gateway Routing pattern](#dp-gateway-bff/h-pattern-gateway-routing). For multi-region origin groups, see [Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes). For caching, see [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages).

Next: [Chapter 6 · Bicep vs Terraform and platform automation](#az-iac). There, all of these resources stop being set up by hand (click-ops) and become modules with owners. Previous: [Chapter 4 · Private endpoints and DNS](#az-private-endpoints-dns), which explains the Private DNS zones that every Private Link origin depends on. Network topology is in [Chapter 3](#az-hub-spoke).

## Sources

- Azure Front Door overview and tier comparison: https://learn.microsoft.com/azure/frontdoor/
- Front Door (classic) retirement FAQ: https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq
- Azure CDN classic retirement FAQ: https://learn.microsoft.com/azure/cdn/classic-cdn-retirement-faq
- Traffic Manager routing methods: https://learn.microsoft.com/azure/traffic-manager/
- Application Gateway documentation: https://learn.microsoft.com/azure/application-gateway/
- Application Gateway v1 retirement: https://learn.microsoft.com/azure/application-gateway/v1-retirement
- Application Gateway for Containers WAF: https://learn.microsoft.com/azure/application-gateway/for-containers/web-application-firewall
- Load Balancer documentation: https://learn.microsoft.com/azure/load-balancer/
- Basic Load Balancer upgrade guidance: https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-basic-upgrade-guidance
- Basic public IP upgrade guidance: https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/public-ip-basic-upgrade-guidance
- Default outbound access: https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access
- WAF rule set support policy: https://learn.microsoft.com/en-us/azure/web-application-firewall/ruleset-support-policy
- Load-balancing options decision guide (Azure Architecture Center): https://learn.microsoft.com/azure/architecture/guide/technology-choices/load-balancing-overview
- Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- Cloud Adoption Framework and Azure Landing Zones: https://learn.microsoft.com/azure/cloud-adoption-framework/
- AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
