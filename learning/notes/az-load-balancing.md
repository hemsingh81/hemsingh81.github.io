---
title: Chapter 5 · Global and regional load balancing
track: Azure Infrastructure
date: 2026-12-02
summary: How to choose between Azure Front Door, Traffic Manager, Application Gateway and Load Balancer, how to chain them without paying for two WAFs, and how health probes, session affinity, end-to-end TLS and DRS 2.2 rule sets fit together, with Bicep and Terraform for each.
---

## In short

Azure gives you four load balancers, and they split along two questions. **Where does it run?** Global (one entry point for the whole planet) or regional (one entry point per Azure region). **What can it see?** Layer 7 (HTTP: paths, headers, cookies, TLS) or Layer 4 (TCP and UDP: addresses and ports). Put those two questions in a grid and every service lands in one cell:

| | **Layer 7 (HTTP/HTTPS)** | **Layer 4 or DNS (any protocol)** |
|---|---|---|
| **Global** | **Azure Front Door** Standard or Premium: global edge where DNS steers each user to a nearby point of presence, WAF, caching, Private Link origins | **Traffic Manager** (DNS answers only, no proxy) and the **cross-region Load Balancer** (anycast L4) |
| **Regional** | **Application Gateway v2**: regional reverse proxy, WAF, path routing, plus **Application Gateway for Containers** for AKS | **Load Balancer Standard**: zone-redundant L4 for TCP and UDP, HA ports, outbound rules |

The mistakes are predictable:

- using a **DNS router** (Traffic Manager) where you needed an **HTTP proxy** (Front Door);
- stacking two WAFs that inspect the same request with two sets of exclusions;
- leaving a regional origin open to the internet behind a global edge;
- trusting a health probe that checks a static page while the API behind it is on fire.

This chapter takes AetherCorp's EU customers from "slow and flaky" to a single, private-origin Front Door Premium with one WAF, regional ingress where it earns its place, and a plain Standard Load Balancer for the one workload that doesn't speak HTTP.

> 🔗 **Workload deep dive:** the theory behind L4 vs L7, balancing algorithms and connection draining lives in System Design: [L4 vs L7: what the balancer can see](#sd-load-balancing/h-l4-vs-l7-what-the-balancer-can-see) and [Global vs regional load balancing](#sd-load-balancing/h-global-vs-regional-load-balancing). This chapter is the platform view: which Azure resource, which SKU, which guardrail, who owns it.

## The outage or audit blocker

### Month 4: "The portal is slow in Rotterdam"

At 08:40 on a wet Tuesday in Rotterdam, a planner at AetherCorp's newest customer opens ShipTrack to find forty containers bound for Duisburg. The map draws one pin, then a spinner. She counts to four and types the ticket that will be copied forty times that month: "Works fine when your people demo it in Manchester." Her company's first contract review is six weeks away.

By month 4, AetherCorp's landing zone is taking shape. Ishwar Batra has management groups and policy in place from Chapters 1 and 2. Madhuri Sule has the hub, Azure Firewall and the Private DNS fix from Chapters 3 and 4. The customer-facing logistics portal, **ShipTrack**, still runs in one region, **UK South**, on AKS behind an Application Gateway v2 with WAF.

Then the sales team signs three large Dutch and German shippers. Within two weeks the support queue fills with the same complaint: the portal is slow from Rotterdam, Hamburg and Lyon. Page loads that take under a second in Manchester take three or four seconds in the EU. The shipment-tracking map, which makes dozens of small API calls, is the worst.

The CIO, Jitendra Kaul, asks for "a quick fix before the quarterly review". A contractor on the application team does what many people do first.

### The quick fix, step 1: Traffic Manager in front of an L7 app

The contractor stands up a second copy of ShipTrack in **West Europe**, with its own Application Gateway, and puts **Traffic Manager** in front of both with the **Performance** routing method. The idea is sound on a whiteboard: send each user to the closest region.

What actually happens:

- **Nothing got faster for the API calls.** The West Europe copy still reads and writes the **Azure SQL** database in UK South. Every page now does dozens of cross-region database round-trips instead of one cross-region browser round-trip. Some EU pages get *slower*.
- **Failover is "eventually".** When the UK South gateway is restarted during a patch window, Traffic Manager notices within its probe interval and changes its DNS answer. But corporate resolvers at two customers cache the old answer well past the TTL. Their users see errors for many minutes after Traffic Manager has "failed over".
- **The probe lies.** The Traffic Manager endpoint monitor checks `/` on each Application Gateway. `/` is the single-page app's static `index.html`, served happily by the web container even while the tracking API returns 500s. Traffic Manager reports both endpoints healthy throughout a real API outage.
- **The data-transfer line grows.** Cross-region database traffic is billed. Sunanda Ghai, the finance controller, will meet this line again in Chapter 8.

**The everyday analogy:** it's like opening a bank branch in Rotterdam whose vault is still in Manchester. The counter is closer, but every withdrawal is now a phone call across the North Sea. With illustrative numbers: 40 sequential queries at 15 ms extra each add 600 ms per map refresh, to save one 15 ms browser round trip.

### The quick fix, step 2: double-WAF everything

A penetration-test report then lands on Akhil Dhar's desk, and its finding is fair: the regional gateways are directly reachable on public IPs, so anyone can bypass the edge. The response is to add **Azure Front Door Premium** with a WAF policy in front of Traffic Manager, while keeping the **WAF_v2** on both Application Gateways "for defence in depth".

Now every request is inspected twice, by two policies tuned by two different people:

- An EDI partner's XML upload trips a SQL-injection rule on the Front Door WAF. Someone adds an exclusion there. The same payload then trips a slightly different rule on the Application Gateway WAF in West Europe, which nobody had tuned. The partner's uploads fail for a day and a half, and only in one region.
- Every WAF log now has two copies of every attack, in two different Log Analytics tables, with two different request IDs. Correlating an incident takes an hour.
- The bill has two WAF lines, three public IPs and an extra hop of latency on every call.
- And the bypass is **still open**: the Application Gateways still accept traffic from anywhere, because nobody restricted them to Front Door.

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

*The month-4 "quick fix": three hops of routing, three WAF policies, a cross-region database, and the original bypass still open.*

Madhuri pulls the diagram up in the design review and asks one question: "Which of these boxes is actually doing the global load balancing?" Nobody can answer cleanly. Front Door is routing to a Traffic Manager hostname, which is routing by DNS, which Front Door resolves from its own edge locations, not from the user's resolver. Performance routing is now measuring the distance from Front Door's POPs, not from the customer. The layers are fighting each other.

You're asked to untangle it before the quarterly review.

> **Aha!** Traffic Manager never sees a single HTTP request. It only answers DNS queries. Everything after the DNS answer, including TLS, retries and the actual bytes, goes straight from the client to the endpoint. If the requirement mentions paths, headers, caching, WAF or "instant" failover, Traffic Manager alone cannot meet it.

> **Mini-challenge:** In the month-4 design, a user in Hamburg and a user in Leeds both enter Front Door at the same point of presence. Traffic Manager uses Performance routing. Which region does each reach?

<details><summary>Answer</summary>

The **same** region. Traffic Manager never sees either user: it answers one DNS query from Front Door's side, and that answer is cached for the TTL. "Performance" now means "closest to the PoP's resolver", shared by everyone entering there. Front Door's own origin group makes that choice per request, with live health and no DNS cache in the way.

</details>

## How Azure does it under the hood

### The control plane and the data plane

**In plain English:** there's the part you configure and the part that carries traffic. They fail separately, and changes take time to travel from one to the other.

**The everyday analogy:** a railway's timetable office and its trains. A new timetable reaches each signal box in turn, and if the office's computers go down, the trains keep running; you just can't change where they go.

Every load balancer in Azure has two halves, and confusing them causes half the outages in this chapter.

- The **control plane** is Azure Resource Manager (ARM). When you create a Front Door profile, a WAF policy or a load-balancing rule, you're writing desired state into ARM. ARM hands it to the resource provider (`Microsoft.Cdn` for Front Door, `Microsoft.Network` for the others), which pushes configuration out to the real machinery.
- The **data plane** is the machinery that touches packets: Front Door's edge points of presence, Application Gateway's instances in your subnet, the Azure software-defined network (SDN) hosts that implement Load Balancer, and Traffic Manager's DNS name servers.

Two consequences matter for architects:

1. **Configuration changes are not instant.** A Front Door route or WAF change has to propagate to every edge location. An Application Gateway change can take minutes to apply. Plan WAF tuning as a deployment, not a live edit.
2. **Data-plane resilience is separate from control-plane resilience.** If ARM in a region has a bad day, your existing Load Balancer keeps forwarding packets. You just can't change it. This is why DR runbooks that say "create the Front Door route during the outage" are fragile; pre-create everything.

**Worked example:** at 14:00 Akhil Dhar merges a narrow WAF exclusion for the EDI partner. The pipeline says "Succeeded" at 14:02, because ARM has accepted it. The partner's upload at 14:03 is still blocked; the one at 14:09 succeeds. The change was still reaching the points of presence (timings illustrative). Akhil's runbook line: "Succeeded means ARM has it, not every edge. Wait, then test from more than one place."

> **Boundary check:** the split protects running traffic from control-plane trouble, not from your own bad change. A wrong route or over-broad WAF rule is faithfully pushed to every edge. Staged rollouts, Detection mode and a tested rollback are the protection there.

**Edge cases and exceptions:**

- **Portal edits create drift.** An incident fix clicked into the portal is overwritten by the next pipeline run. Record it as a pull request before the incident closes.
- **Some data-plane features need the control plane.** Autoscale and certificate rotation both depend on it. Set minimum instance counts that survive without autoscale.

### Azure Front Door: the anycast edge

*The heading's name is historical. Since May 2026 Front Door uses unicast routing: DNS answers each lookup with the address of one nearby point of presence (PoP), chosen from the client's IP, or the resolver's IP when the query carries no client subnet. The only anycast address left in this chapter belongs to the cross-region Load Balancer.*

**In plain English:** users connect to a Microsoft building near them, not to your app. That building checks the request, then carries it over Microsoft's private network to wherever your app lives.

Think of Front Door as a chain of **airport check-in desks** in every major city. You check in at the desk nearest your home (the closest point of presence), and from there your luggage travels on the airline's private network (the Microsoft global network) to the destination. You never drive the motorway yourself. Where the analogy breaks: you don't choose the desk. DNS does, from where your request appears to come from, so a traveller in Rotterdam whose DNS resolver sits in London is handed a London desk.

Under the hood:

- **DNS picks the POP (unicast routing).** Your endpoint hostname, and any custom domain CNAMEd to it, resolves through Front Door's DNS to the address of one nearby, healthy POP, picked from the client's IP, or the resolver's IP when no client subnet is sent. Until May 2026 every POP announced the same addresses (anycast) and BGP picked; now DNS picks.
- **Split TCP and TLS at the edge.** The TCP and TLS handshakes complete at the POP, a few milliseconds from the user. The POP keeps warm, long-lived connections to your origins over the Microsoft backbone. For chatty apps such as ShipTrack's map, this alone removes most of the EU latency.
- **WAF at the edge.** The WAF policy runs in the POP, so attacks are dropped before they cross the backbone.
- **Caching and compression.** Static assets can be cached at the POP. Dynamic API calls are proxied, not cached.
- **Origin selection.** For each request the POP picks an origin from an **origin group** using health, **priority**, **weight** and **latency sensitivity** (origins within a latency band of the fastest are treated as equal).
- **Private Link origins (Premium only).** Instead of reaching a public endpoint, Front Door connects to your origin through a **Private Endpoint** that Microsoft manages in its own network, which you approve as a private endpoint connection on the origin. Your origin can then have **no public access at all**.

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

*Front Door terminates the user's connection at the nearest POP and carries the request over Microsoft's network, privately, to the origin.*

#### Worked example: one new connection from Rotterdam

TCP takes one round trip, TLS 1.2 two more, the request one. Round-trip times are illustrative.

| Step | Direct to UK South (40 ms) | Via the Amsterdam POP (5 ms) |
|---|---|---|
| TCP and TLS handshakes | 120 ms | 15 ms |
| Request and response | 40 ms | 5 ms, plus the backbone leg on a warm connection |

The backbone leg remains; what disappears is handshake chatter over a long public path, repeated for every connection the map opens. Chatty apps gain most.

> **Boundary check:** Front Door shortens the **network** part of a request. It does nothing for a slow query or a database in the wrong region, which is why the West Europe read replica mattered as much as the edge. It carries only HTTP and HTTPS, and protects only an origin that can't be reached another way.

**Edge cases and exceptions:**

- **Users behind a distant resolver** (a VPN, or a public resolver that sends no client subnet) get a POP near the resolver. Measure real-user latency by country before blaming the edge.
- **"Give us your IP" for an allow-list.** With unicast routing the address depends on which POP DNS picked, so there's no single answer. Offer the hostname, or the cross-region Load Balancer's static IP for non-HTTP partners; check the current docs for published ranges.
- **Long uploads.** Front Door waits a limited time for the origin to respond. Check the EDI partner's large uploads against the configurable timeout in the current docs, or make them asynchronous.

> **Mini-challenge:** A Hamburg shipper routes all staff web traffic and DNS through a head-office proxy in London. Which POP do they reach, and is that a problem?

<details><summary>Answer</summary>

A **London** POP, and that's correct: their traffic enters the internet in London, so that's the nearest place Front Door can meet it. The slow leg, Hamburg to London, is the customer's network design. "Nearest" always means nearest to where traffic enters the internet.

</details>

> **Watch out!** **Front Door (classic)** retires on **2027-03-31**, and since 2025-08-15 it accepts no new profiles or domains. **Azure CDN Standard from Microsoft (classic)** retires on **2027-09-30**. If you find a classic profile in an inventory, the migration to Front Door Standard or Premium is a planned project, not a rename. Treat it as a backlog item with a date.

### Front Door Standard vs Premium

| Capability | Standard | Premium |
|---|---|---|
| Global L7 edge, routing rules, rules engine | Yes | Yes |
| Caching and compression | Yes | Yes |
| WAF custom rules (IP, geo, rate limit) | Yes | Yes |
| WAF **managed rule sets** (DRS) and bot protection | No | Yes |
| **Private Link origins** | No | Yes |
| Typical fit | Static sites, marketing pages, APIs with their own WAF elsewhere | Business apps, regulated data, private origins |

Check the current Front Door tier comparison page before signing off a design; the feature split has moved over time. For AetherCorp, the two Premium-only rows (managed rule sets and Private Link origins) are exactly the two things the pen-test asked for, so Premium is the answer.

> **Boundary check:** Premium makes a private origin **possible**, not automatic. The origin still needs public network access switched off and the Private Link connection approved. Premium in front of a public App Service has the same bypass as Standard. Microsoft documents an upgrade path from Standard to Premium; check the current docs before counting on switching later.

### Traffic Manager: the phone book

**In plain English:** Traffic Manager carries no traffic. It answers "which address should I use?" based on health and a rule you choose, then gets out of the way.

Traffic Manager is a **phone book that changes its answers**. You ask "where is `shiptrack.trafficmanager.net`?" and it answers with the hostname or IP of one endpoint, picked by a routing method. Then it steps out of the conversation completely. Where the analogy breaks: people copy numbers out of phone books and keep using them, and so do DNS resolvers and connection pools. A changed answer only helps whoever looks it up again.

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

*Traffic Manager only answers DNS. Failover speed depends on TTL and on resolvers that respect it.*

#### Worked example: how long does failover really take?

With illustrative settings (30-second probes, 3 tolerated failures, 60-second TTL), UK South fails at 10:00:00. Traffic Manager switches its answer at about 10:01:30 to 10:02:00. Resolvers that respect the TTL catch up by 10:03. Two customers' corporate resolvers catch up after 10:10. Clients holding an open connection to UK South keep using it until it breaks. "Two to three minutes for well-behaved clients" is fine for SFTP, not for a portal.

The routing methods are worth knowing by name for AZ-305:

| Routing method | What it does | Typical use |
|---|---|---|
| **Priority** | Always answer with the highest-priority healthy endpoint | Active-passive DR |
| **Weighted** | Spread answers by weight | Gradual migration, blue-green at DNS level |
| **Performance** | Answer with the endpoint with the lowest latency from the **resolver's** location | Multi-region active-active for non-HTTP or where a proxy isn't wanted |
| **Geographic** | Answer by the resolver's geography | Data residency: EU users must land in EU |
| **MultiValue** | Return several healthy IPv4 or IPv6 addresses | Clients that retry across addresses |
| **Subnet** | Map client IP ranges to endpoints | Specific customer networks to specific endpoints |

Note the word **resolver** in the Performance and Geographic rows. Traffic Manager sees the IP of the DNS resolver, not the user (unless the resolver passes EDNS Client Subnet). A German user on a VPN whose resolver is in London is "a London user" to Traffic Manager.

Traffic Manager is still the right tool in three cases:

- **Non-HTTP** workloads that need global failover, such as SFTP or a TCP-based EDI gateway.
- **Mixed endpoints**, for example Azure plus an on-premises site in Leeds, or plus another cloud.
- A **last-resort fallback layer** in front of Front Door for organisations that want a DNS-level escape hatch (see [Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer) in System Design).

> **Boundary check:** Traffic Manager changes only **new lookups**. It can't move a connection, retry a request or read a header. Its failover time has a floor you set (interval, threshold, TTL) and a ceiling you don't (everyone else's caches).

**Edge cases and exceptions:**

- **Pooled connections don't re-resolve.** Callers you own need a pooled-connection lifetime; see [HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns).
- **Locked-down endpoints fail probes.** Allow the `AzureTrafficManager` service tag, or every endpoint looks dead.
- **Weighted routing is lumpy.** Weights apply per DNS query. One big customer behind one resolver can land wholly on the 10% side of a 90/10 split for a whole TTL; use Subnet routing for a precise per-customer split.

### Application Gateway v2: the regional reverse proxy

**In plain English:** a web proxy that lives in one region and inside your own network, reading each HTTP request and passing it to the right app.

Application Gateway is a **regional hotel reception desk**. It sits inside your virtual network, in its own dedicated subnet, and does everything a good L7 proxy does: TLS termination, path-based routing, header rewrites, cookie affinity, mutual TLS, connection draining and WAF. Where the analogy breaks: behind the desk are several instances, and when it needs more staff it hires them in minutes, not seconds.

What matters under the hood:

- **It is your infrastructure in your subnet.** Instances run in a dedicated subnet that you size (check the current subnet-size guidance; plan for autoscale headroom). NSGs and UDRs on that subnet have documented constraints. It can be zone-redundant across availability zones.
- **Autoscaling** adds instances under load, but scale-out is not instantaneous. Set a minimum instance count that covers your normal peak.
- **It reaches backends privately** over the VNet: AKS pods, App Service via Private Endpoint, VMs, internal load balancers.
- **v1 is gone.** Application Gateway v1 retired on **2026-04-28**. Any v1 gateway still running has no SLA and no support, and can be stopped and deleted. If your estate scan finds one, that's a Sev-2, not a backlog item.

**Worked example:** a Leeds dispatcher opens `ops.aethercorp.internal`. Corporate DNS returns the gateway's private frontend IP; the request crosses ExpressRoute; TLS ends at the listener with a Key Vault certificate; `/consignments/*` matches the AKS pool and a new TLS session opens to the ingress, with `X-Forwarded-For` carrying the dispatcher's IP. The request never touched the internet.

> **Boundary check:** Application Gateway is **one region**. Zones protect it inside UK South; surviving a regional loss needs a second gateway and something global in front. Scale-out takes minutes, so a spike above the minimum instance count can queue briefly.

**Edge cases and exceptions:**

- **A UDR forcing all traffic to the firewall** breaks the gateway's management traffic unless you follow the documented exceptions. Check the subnet rules first.
- **A backend with an internal-CA certificate** shows unhealthy until its trusted root is added to the backend settings.

**Application Gateway for Containers** is a separate product for AKS. It is a Kubernetes-native load balancer, configured through the **Gateway API** or Ingress resources by a controller in the cluster, and it runs outside your VNet's gateway subnet model. It went GA in 2024, and its **WAF went GA in November 2025**, supporting **DRS 2.1 only** and no HTTP DDoS ruleset. It is the obvious candidate now that the AKS app routing add-on's managed NGINX stopped receiving patches on **2026-11-30**. The cluster side of that story is covered in the [Kubernetes and AKS track](#k8s-story).

### Load Balancer Standard: the SDN at line rate

**In plain English:** Load Balancer spreads TCP and UDP connections across machines without reading what's inside them, which is why it's so fast.

**The everyday analogy:** a sorting machine that reads only the postcode, never the letter. Where the analogy breaks: Load Balancer keeps every packet of one connection on the same server, which is what "flow" means below.

Azure Load Balancer is not a box at all. It's a **rule pushed into the SDN** on every host. When a packet arrives at the frontend IP, the host's virtual switch picks a backend by hashing the flow and rewrites the destination. There is no proxy, no TLS termination, and no extra hop you can see.

- **Distribution** is by a **5-tuple hash** (source IP, source port, destination IP, destination port, protocol) by default. **Source IP affinity** (2-tuple or 3-tuple) keeps a client on one backend.
- **Health probes** come from the platform address **168.63.129.16**. Your NSGs must allow the `AzureLoadBalancer` service tag, or every backend looks dead.
- **Secure by default.** A Standard Load Balancer's public frontend is closed until an NSG allows the traffic.
- **HA ports** on an internal Load Balancer balance all ports and protocols at once, which is how you put a pair of network virtual appliances behind one IP.
- **Outbound rules** give explicit, predictable SNAT for egress. Since **2026-03-31**, new VNets default to private subnets with no default outbound access, so egress must be explicit: a NAT Gateway, Load Balancer outbound rules, an instance-level public IP, or a firewall.
- **Basic is retired.** Basic Load Balancer and Basic SKU public IPs both retired on **2025-09-30**. Standard is the only SKU for new designs.

The **cross-region Load Balancer** (the "Global" tier of Standard) gives you a **static anycast IP** in front of regional Standard Load Balancers. It's the L4 answer to Front Door: global, instant failover by BGP rather than DNS, for TCP and UDP. Check the current list of supported "home regions" and limitations before you design around it. For the idea itself, see [Anycast vs unicast: one address, many doors](#sd-networking/h-anycast-vs-unicast-one-address-many-doors).

**Worked example:** the largest shipper connects 60 SFTP clients through one NAT address. The default 5-tuple hash still spreads them across all three VMs, because their source ports differ. Switch to source IP affinity and all 60 land on one VM. Behind a NAT, affinity is a hotspot generator.

> **Boundary check:** Load Balancer can't route by path, terminate TLS, retry a request or tell a `500` from a `200`. An established flow stays on its backend until it ends, so it can't rebalance long-lived connections quickly.

**Edge cases and exceptions:**

- **Idle flows vanish** after the idle timeout (four minutes by default; check the current maximum). Paused SFTP transfers need keepalives or a longer timeout, as in this chapter's `idle_timeout_in_minutes = 15`.
- **A backend calling its own internal frontend** can hang when the hash sends the flow back to itself. Call the service directly.
- **SNAT port exhaustion** on busy outbound rules shows up as intermittent connection failures. A NAT Gateway is the usual fix.

### Health probes: four different doctors

**In plain English:** a probe is a tiny test request sent over and over; a backend that stops answering correctly stops getting users until it recovers.

**The everyday analogy:** a ward nurse checks each patient's own pulse. She doesn't mark every patient "critical" because the pharmacy is closed. A probe should check the instance in front of it, not everything it depends on.

Each service checks health in a different way, from a different place, and means something different by "healthy".

| Service | Probe source | Protocols | What "unhealthy" changes |
|---|---|---|---|
| Front Door | Many POPs, each probing independently | HTTP or HTTPS, HEAD or GET | That POP stops sending to that origin |
| Traffic Manager | Traffic Manager probing agents | HTTP, HTTPS or TCP | The DNS answer changes, subject to TTL and resolver caching |
| Application Gateway | Gateway instances | HTTP or HTTPS, custom path, host and status match | Backend server removed from the pool |
| Load Balancer | 168.63.129.16 on each host | TCP, HTTP or HTTPS | New flows go elsewhere; existing flows may continue |

Front Door's probes deserve a special mention. Because every POP probes independently, your origin may receive a large volume of probe requests. Make the health endpoint **cheap**, use **HEAD**, and pick a sensible interval. Illustratively, 150 probing locations at a 60-second interval send 2.5 probes a second to each origin, all day; at 5 seconds it's 30. A probe that runs a database query turns that into 30 queries a second for a green tick.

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

*Every balancer runs some version of this state machine. The thresholds, intervals and draining behaviour differ by service; tune them deliberately.*

The real lesson of ShipTrack's probe is about **what the probe checks**, not how often. A good health endpoint:

- checks the things **this instance** needs to serve traffic: its own process, its connection pool, its configuration;
- does **not** check shared dependencies such as the database. If the shared database is down, every instance fails together, the balancer removes all of them, and you've turned a degraded service into a total outage;
- returns quickly, with no authentication, and no side effects.

> **Boundary check:** a passing probe proves the probe path works from where the probe stands. It can't see a broken checkout button or a query slow for one tenant. Pair probes with alerts on real error rates and latency.

**Edge cases and exceptions:**

- **Every member fails at once.** Balancers differ, from returning errors to routing anyway; check each service's all-unhealthy behaviour in the current docs.
- **Probes behind a login** get `401` and mark the backend unhealthy. Exclude the health path from authentication and from bot challenges.
- **Slow starters** pass a shallow probe before caches are warm. Report ready only when the instance really is.

> **Mini-challenge:** Lalit proposes adding "can I reach Azure SQL?" to `/healthz/ready`. What happens during a 90-second database failover?

<details><summary>Answer</summary>

Every pod in both regions fails at once, Front Door marks every origin unhealthy, and a database blip becomes a full outage with a recovery tail while probes cross their success threshold. Keep the database out of the probe, return fast errors for database-dependent calls, and alert on the database separately.

</details>

> 🔗 **Workload deep dive:** System Design walks through readiness vs liveness and the "readiness that takes everyone down" trap in [Health checks, draining and slow start](#sd-load-balancing/h-health-checks-draining-and-slow-start) and [Code: readiness that doesn't take everyone down](#sd-load-balancing/h-code-readiness-that-doesn-t-take-everyone-down).

### Session affinity: avoid it, then do it properly

| Service | Affinity mechanism |
|---|---|
| Front Door | Cookie-based session affinity per origin group |
| Application Gateway | Cookie-based affinity per backend setting |
| Load Balancer | Source IP affinity (2-tuple or 3-tuple) |
| Traffic Manager | None; DNS caching gives accidental, unreliable stickiness |

**In plain English:** affinity means "send this user back to the same server", because some apps remember things in one server's memory.

**The everyday analogy:** a regular who always waits for the same barber, because only he remembers how she likes it. It works until he's off sick, or twenty regulars want him on Saturday.

Affinity is a crutch for server-side session state. The architecturally clean answer is to make the app stateless and keep session data in a shared store such as Azure Managed Redis. ShipTrack's old .NET components still keep some session state in memory, so for now affinity stays on at Front Door, and the platform backlog has a story to remove it. Note that cookie affinity breaks the moment a cookie-less client (an EDI integration, a mobile app with its own cookie jar) talks to you, and source-IP affinity piles every user behind one corporate NAT onto one backend.

> **Boundary check:** affinity is a preference, not a promise. Scale-in, deployments, failover and failed probes all move users, and in-memory state goes with the old instance. If losing a session loses money, move the state out. Turn affinity on at one layer only, never at both Front Door and a regional gateway.

> 🔗 **Workload deep dive:** [Session persistence ("sticky sessions")](#sd-load-balancing/h-session-persistence-sticky-sessions) and [The long-lived connection problem](#sd-load-balancing/h-the-long-lived-connection-problem-pulsestream-s-month-8) explain why sticky sessions and WebSockets distort load.

### TLS from end to end

**In plain English:** the request is encrypted on every leg of its journey, and decrypted only at places you chose on purpose.

**The everyday analogy:** a confidential parcel through three sorting offices, each opening the outer box to read the label and resealing it in a fresh one. Where the analogy breaks: a TLS proxy reads the whole contents, not just the label, so each termination point is somewhere your data lives.

"TLS end to end" means the request is encrypted on **every hop**, not just from the browser to the edge. In a chained design, there are up to four hops, and each one has a certificate, a trust decision and an owner.

```mermaid
flowchart LR
  Browser["Browser"] -->|"TLS 1.2 or 1.3<br/>public cert"| AFD["Azure Front Door<br/>managed or Key Vault cert"]
  AFD -->|"re-encrypted TLS<br/>origin host name must match cert"| AGW["Application Gateway<br/>listener cert from Key Vault"]
  AGW -->|"backend TLS<br/>trusted root or public CA"| AKS["AKS ingress"]
  AKS -->|"mTLS in cluster optional"| Pod["App pod"]
  KV["Key Vault"] -.->|"managed identity reads cert"| AGW
  KV -.->|"customer-managed cert"| AFD
```

*Every arrow is a TLS session with its own certificate. Key Vault and managed identities keep private keys out of pipelines.*

The rules that keep this working:

1. **Certificates live in Key Vault.** Front Door and Application Gateway read them with a managed identity. Nobody uploads a PFX from a laptop. Rotation happens in Key Vault, and the gateways pick up new versions (use an unversioned secret reference where supported).
2. **Host names must line up.** Front Door validates the origin's certificate against the origin host name. If the origin host header is `shiptrack-weu.azurewebsites.net`, the origin must present a certificate for that name. Most "502 from Front Door" tickets are a host-name or certificate-chain mismatch.
3. **Pick termination points on purpose.** Each termination point can see plaintext. That's the point of a WAF. But it also means each one is in your PCI or data-protection scope.
4. **Set a minimum TLS version** on every listener and check the current cipher-suite policy options. Old predefined policies get deprecated.

**Worked example:** the West Europe team changes their origin host header from `shiptrack-weu.azurewebsites.net` to `shiptrack-eu.aethercorp.example`, "to look nicer". The origin still presents the `*.azurewebsites.net` certificate, the name check fails, and every EU request returns `502`. The UK works, so the first theory is a regional outage. The fix: bind a certificate for the new name first, then change the header.

> **Boundary check:** TLS on every hop isn't strict end-to-end encryption: each proxy decrypts and can read the request. If no intermediary may read the payload, you need passthrough or application-layer encryption, and you lose the WAF on that traffic.

**Edge cases and exceptions:**

- **Incomplete chains** work in browsers that fetch the missing intermediate but fail at proxies that don't. Serve the full chain.
- **Managed certificates** renew only while domain validation still works. Moving DNS without the validation records can let one lapse months later.

> 🔗 **Workload deep dive:** [TLS at the balancer: termination, passthrough, re-encryption](#sd-load-balancing/h-tls-at-the-balancer-termination-passthrough-re-encryption) covers the three modes and their trade-offs.

### WAF rule sets: DRS 2.2 and the anomaly score

**In plain English:** a WAF reads every request and blocks ones shaped like attacks; the Default Rule Set is Microsoft's maintained list of those shapes.

**The everyday analogy:** a customs officer with a points card. Loose tea earns a point, a heavy bag another; enough points together get you searched. Where the analogy breaks: some items, like a weapon on the X-ray, stop you on their own, and so do some WAF rules.

Both Front Door Premium and Application Gateway WAF_v2 run Microsoft's **Default Rule Set (DRS)**. As of 2026:

- **DRS 2.2** is GA on Application Gateway (February 2026) and on Front Door (17 March 2026). It's based on **OWASP CRS 3.3.4** plus **Microsoft Threat Intelligence** rules, with paranoia level 1 by default.
- The support policy is now **N, N-1 and N-2**. On Front Door, DRS 1.x has accepted no new policies since 2026-06-01, and **existing DRS 1.x policies reach end of support on 2027-03-26**, so any Front Door policy still on DRS 1.x needs a migration plan now. (The 2027-02-26 date in the same table is for Application Gateway CRS 3.0 and 3.1.)
- Application Gateway for Containers WAF supports **DRS 2.1 only** for now.

DRS 2.x uses **anomaly scoring**. Each matching rule adds to a score, and the request is blocked only when the total crosses a threshold. This is why one low-severity false positive no longer kills a request on its own (a single Critical-severity match can still reach the threshold by itself), and why tuning is about **exclusions on specific request attributes** (a header, a cookie, a JSON field) rather than disabling whole rules.

The practical WAF lifecycle that AetherCorp adopts:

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

*Start every new policy or rule-set upgrade in Detection mode, tune with narrow exclusions, then switch to Prevention.*

**Worked example:** the partner's XML has a free-text remarks element reading `Fragile -- do not stack; pallets 1 OR 2`. In Detection, the log shows an SQL comment rule and an SQL keyword rule matching on `manifestXml`. Their scores add and cross the threshold (check the current docs for severities). Akhil excludes those two rule IDs on `manifestXml` only; every other field, and every other rule on that field, is still inspected. That's "narrow".

> **Boundary check:** a WAF catches known attack **shapes**. It can't see broken access control, business-logic abuse or payloads it can't parse, and it inspects bodies only up to a size limit (check the current limits and what happens above them).

**Edge cases and exceptions:**

- **Too-wide exclusions** (a whole rule, a whole body) switch off protection everywhere. Scope to one rule and one named field.
- **Detection that never ends** logs attacks and blocks none. Alert on production policies left in Detection.

> **Mini-challenge:** A partner's JSON calls fail with an SQL injection match on a free-text field called `query`. A teammate proposes disabling the SQL injection group on that route. What instead?

<details><summary>Answer</summary>

Exclude only the matched rule IDs on the `query` field, through Detection first, and keep the group active for every other field. Then make sure the app treats `query` as data with parameterised queries, because the WAF no longer protects that one field.

</details>

> 🔗 **Workload deep dive:** a Front Door WAF rate-limit custom rule is built step by step in [Edge: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule).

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

*The four families. Most production designs use one global entry point plus at most one regional layer.*

AetherCorp's flows on that map: ShipTrack for customers is global HTTP (Front Door Premium); the Leeds operations console is regional, private HTTP (Application Gateway v2); SFTP and EDI need one static IP and global failover (cross-region Load Balancer); a legacy reporting tool's SQL Server VMs need internal TCP (internal Load Balancer Standard). Four flows, four answers, none with more than two layers.

## Boundaries and the Well-Architected lens

### When to use each one

- **Azure Front Door Premium:** any internet-facing HTTP workload with users in more than one geography, any app that needs a managed WAF, and any app whose origins must not be publicly reachable. *(Security, Performance Efficiency, Reliability.)*
- **Azure Front Door Standard:** public static content, marketing sites and APIs that already have a WAF and don't need private origins. *(Cost Optimisation.)*
- **Traffic Manager:** global failover for non-HTTP protocols, hybrid endpoints outside Azure, or a DNS-level fallback in front of Front Door. *(Reliability.)*
- **Application Gateway v2:** regional HTTP ingress for **internal** apps reached over ExpressRoute or VPN, workloads that need regional mTLS or complex rewrites, and AKS clusters that need a VNet-integrated WAF. *(Security, Operational Excellence.)*
- **Application Gateway for Containers:** Kubernetes-native ingress on AKS with Gateway API, especially as the replacement for retired NGINX-based ingress. *(Operational Excellence.)*
- **Load Balancer Standard:** anything TCP or UDP: SQL Server Always On listeners on VMs, SFTP, syslog collectors, NVA pairs with HA ports, and as the internal frontend that a Private Link service sits on. *(Reliability, Performance Efficiency.)*

### When NOT to use them

- **Don't put Traffic Manager in front of Front Door "for routing".** Front Door already routes globally. The only valid reason is a deliberate DNS-level escape hatch with a tested runbook.
- **Don't put Front Door behind Traffic Manager behind Front Door.** If you can't explain which layer makes the routing decision, you have too many layers.
- **Don't use Application Gateway just to terminate TLS for one App Service.** App Service does TLS. Front Door can reach App Service privately. The gateway adds cost and an operational surface for nothing.
- **Don't run two WAFs on the same request** unless you can write down what the second one catches that the first doesn't (more on this below).
- **Don't use Front Door for internal-only apps.** If the users are on the corporate network, an internal Application Gateway reached over ExpressRoute is simpler and keeps the traffic off the internet edge.
- **Don't use Load Balancer for HTTP routing.** It can't see paths or hosts. You'll end up building a reverse proxy on VMs behind it.

### Chaining: when Front Door to Application Gateway is right, and when it's waste

**In plain English:** chaining sends a request through a global balancer, then a regional one. It pays when each layer has its own job.

**The everyday analogy:** a club with a door policy at the street and a guest list at the VIP room makes sense; two bouncers at the same door with slightly different lists just lengthen the queue.

Chaining **Azure Front Door → Application Gateway → AKS or App Service** is a common reference pattern, and it's often justified. But it's also the most common source of double-WAF waste.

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

*Left: one WAF at the edge, a regional gateway with a job of its own and private origins. Right: two WAFs, two tuning backlogs and a public bypass.*

The chain is **justified** when the regional gateway does something Front Door can't or shouldn't:

- **Internal users** reach the same app privately over ExpressRoute, and need a regional entry point that never touches the internet edge.
- **Regional mTLS** to backends, or client-certificate validation at a regional boundary, is required.
- **Multiple backend pools per region** with complex path maps, rewrites or per-site listeners that you'd rather manage next to the workload.
- **AKS ingress** that needs to be VNet-integrated for policy reasons.

The chain is **waste** when:

- the regional gateway does nothing but terminate TLS and forward to one backend;
- both layers run full managed rule sets in Prevention on the same traffic;
- the regional gateway still has a public IP that accepts traffic from anywhere.

If you must keep a WAF at both layers (some regulators like to see a regional control), make the split explicit: **managed rule set and bot protection at the edge**, and at the regional layer either no WAF or a narrow custom-rule policy for the internal path only. One team owns both policies, in one repo, with one set of exclusions reviewed together.

**Worked example:** a customer in Lyon enters a Paris POP, passes the Front Door WAF and reaches the UK South gateway over Private Link. A dispatcher in Leeds reaches the same gateway's private frontend over ExpressRoute. One gateway, two entrances, one managed rule set. Take away the Leeds path and Front Door straight to an internal Load Balancer would do.

> **Boundary check:** each layer adds a hop, a bill line and a timeout. Outer timeouts must be longer than inner ones, or the edge gives up while the gateway is still working. A "just in case" public frontend on the gateway undoes the chain's security.

> **Mini-challenge:** An auditor asks for proof that internet traffic can't reach the Leeds console without passing the Front Door WAF. The gateway has only a private frontend. Enough?

<details><summary>Answer</summary>

Not yet. Also show that nothing else publishes the console (no public IP on the AKS ingress), that Front Door reaches the gateway only through its approved Private Link connection, and that an Azure Policy denies public IPs in that landing zone so it stays true. Evidence is the policy assignment and a Resource Graph query, not a diagram.

</details>

> **Watch out!** Front Door in front of a public origin is **not** a security boundary by itself. Without Private Link, lock the origin to your profile: allow only the `AzureFrontDoor.Backend` service tag at the network layer **and** check the `X-Azure-FDID` header equals your profile's ID at the app or gateway layer. The service tag alone admits every Front Door customer on the planet.

### Non-HTTP workloads

**In plain English:** file transfers and old partner protocols need a balancer that just moves TCP connections, and partners often need one fixed address for their firewall.

AetherCorp has two non-HTTP flows that the month-4 design simply ignored:

- **SFTP drop** for shippers who still send manifests as files. TCP 22.
- **EDI over AS2 and a legacy TCP socket** for two large carriers, with fixed IP allow-lists on the carrier side.

Front Door and Application Gateway can't carry them. The options are:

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

*Non-HTTP global failover: one anycast IP for the carrier to allow-list, regional Standard Load Balancers, and explicit egress through NAT Gateways.*

**The everyday analogy:** one national phone number that rings in the nearest open call centre. Where the analogy breaks: a TCP session in a failed region is gone, and the client must reconnect.

**Worked example:** a carrier's allow-list takes three weeks to change. With the cross-region Load Balancer they allow one static IP, and after a UK South failure new connections to it land in West Europe with no change on their side. But connections AetherCorp **starts** leave through whichever region's NAT Gateway is serving, so their outbound allow-list needs **both** NAT IPs on day one, or the first real failover fails every outbound call.

> **Boundary check:** the cross-region Load Balancer fixes the inbound address and failover only. It doesn't carry sessions across regions, give one outbound IP, or front on-premises endpoints (that's Traffic Manager). A half-uploaded file from a cut SFTP session must be detected and discarded, not processed.

### Hard boundaries, quotas and limits

Check current limits for every number here; they change.

- **Front Door** has limits per profile on endpoints, routes, origin groups, origins and WAF rules. Large multi-tenant SaaS designs hit the routes and custom-domain limits first.
- **Front Door Private Link origins** are Premium-only, support a specific list of origin types (App Service, Storage, internal Load Balancer through a Private Link service, and others; check the current list) and must be **approved** on the origin side. An unapproved connection looks like an outage.
- **Front Door probes** come from many POPs. A heavy health endpoint can become a self-inflicted load test.
- **Traffic Manager** failover time is roughly probe interval × failure threshold + DNS TTL + **resolver behaviour you don't control**.
- **Application Gateway** needs a **dedicated subnet**; size it for maximum autoscale instance count plus private frontend IPs. Changing subnet size later is painful. There are documented restrictions on NSGs and UDRs for that subnet.
- **Application Gateway** has per-gateway limits on listeners, backend pools, rules and certificates. Multi-tenant designs with hundreds of custom domains often belong on Front Door instead.
- **Load Balancer**: a backend pool lives in a single VNet; a VM NIC can't be in a public and an internal Standard LB pool for the same purpose without care; health probes must be allowed from `AzureLoadBalancer`.
- **SKU traps:** Basic Load Balancer and Basic public IP are retired (2025-09-30); Application Gateway v1 is retired (2026-04-28); Front Door classic retires 2027-03-31; Front Door DRS 1.x support for existing policies ends 2027-03-26. Mixing SKUs (Standard LB with Basic public IP) was never allowed.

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

*Every date on this line is a migration that someone in your estate owns. Put each on the platform backlog with an owner.*

### The Well-Architected lens

| Pillar | Load-balancing decision |
|---|---|
| **Reliability** | One global entry point with health-probed origins in two regions; zone-redundant regional gateways; probes that check the instance, not shared dependencies |
| **Security** | One WAF at the edge on DRS 2.2; Private Link origins with no public access; certificates in Key Vault; TLS on every hop |
| **Cost Optimisation** | No double WAF; Standard tier where Premium features aren't used; caching static content at the edge; avoid cross-region chatty calls |
| **Operational Excellence** | All routes and WAF policies as code; WAF changes through Detection first; one team owns the edge |
| **Performance Efficiency** | Nearby POPs (chosen by DNS) and split TCP for distant users; data close to compute; latency-sensitivity tuning on origin groups |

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

*Plot the requirement first ("global or regional?", "does it need to see HTTP?"), then pick the service in that corner.*

## AZ-305 decision matrix

### Choosing the entry point

| If the requirement says… | Choose… | Why the alternatives fail |
|---|---|---|
| Global HTTP app, users on several continents, WAF, minimal latency | **Azure Front Door Premium** | Traffic Manager has no WAF and no acceleration; Application Gateway is regional |
| Origins must have no public endpoint, internet users | **Front Door Premium with Private Link origins** | Standard can't use Private Link; service-tag lockdown still leaves a public endpoint |
| Static website and media, global, no managed WAF needed | **Front Door Standard** with caching | Premium costs more for features you won't use; CDN classic is retiring |
| Global failover for SFTP or a TCP protocol | **Cross-region Load Balancer** or **Traffic Manager** with TCP probes | Front Door and Application Gateway are HTTP only |
| Failover across Azure and an on-premises datacentre | **Traffic Manager** with external endpoints | Cross-region LB backends are Azure regional LBs |
| EU users must only ever reach EU endpoints | **Front Door** routing rules with EU-only origin groups, or **Traffic Manager Geographic** | Performance routing optimises latency, not residency |
| Regional internal app for employees over ExpressRoute, WAF required | **Application Gateway v2** with a private frontend and WAF | Front Door is an internet edge |
| AKS ingress with Gateway API, WAF needed | **Application Gateway for Containers** (WAF on DRS 2.1) or **Front Door Premium** at the edge | Retired NGINX add-on gets no patches; AGIC is the older model |
| Balance TCP to SQL Server VMs or NVAs | **Load Balancer Standard** (internal, HA ports for NVAs) | Basic is retired; App Gateway can't do non-HTTP |
| Fixed outbound IP for partner allow-lists | **NAT Gateway** (or LB outbound rules) | Default outbound access is gone for new VNets; inbound balancers don't fix egress |

### Choosing the chain

| If the requirement says… | Choose… | Why the alternatives fail |
|---|---|---|
| Internet plus internal users, same app, regional inspection | Front Door Premium (WAF) → Private Link → **Application Gateway Standard_v2** → backend | WAF on both layers doubles cost and tuning |
| Internet only, App Service backend | Front Door Premium → Private Link → **App Service** directly | An Application Gateway adds nothing here |
| Internet only, AKS backend | Front Door Premium → Private Link service on **internal Load Balancer** → cluster ingress | A public AKS ingress is a bypass |
| Regulator demands two independent inspection points | Edge managed rules + regional narrow custom rules, **one owner** | Two independently tuned managed rule sets cause region-specific false positives |

> **Boundary check:** these tables give the default answer for a clean requirement. Real ones arrive mixed ("global HTTP, but one partner needs a fixed IP"), and the design is often two rows at once. Split the requirement by flow first.

> **AZ-305 exam tip:** The exam loves "global + HTTP + WAF + lowest latency" (Front Door), "global + non-HTTP" (Traffic Manager or cross-region Load Balancer), "regional + HTTP + WAF" (Application Gateway) and "regional + TCP/UDP" (Load Balancer). When an option includes Traffic Manager for an HTTP app that needs path-based routing or SSL offload, it's a distractor.

> **Mini-challenge:** A shipping customer in Lyon reports intermittent errors for about ten minutes every time UK South has planned maintenance. The month-4 design is still in place. Which layer is responsible, and what single change fixes it?

<details><summary>Answer</summary>

The errors come from **DNS caching**. Traffic Manager changes its answer when the UK South probe fails, but the customer's corporate resolver keeps serving the old answer beyond the TTL. Front Door was also resolving the Traffic Manager name from its own POPs, adding a second layer of caching. The fix is to **remove Traffic Manager** and put both regional origins directly in a Front Door **origin group** with health probes. Front Door then fails over per request, at the POP, without waiting for any resolver.

</details>

## Infrastructure as code

Everything below is **shape only: check the current API version** and current provider documentation before use. The Terraform samples target the **AzureRM 5.x** provider (GA 2026-07-28), which no longer auto-registers resource providers by default; register `Microsoft.Cdn` and `Microsoft.Network` in your subscription-vending layer (Chapter 6).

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

*One global edge, one WAF, no public origins, and a readable database replica in West Europe so EU reads stay in the EU.*

The database change (a readable geo-replica for read-heavy tracking queries, with writes still going to UK South) belongs to Lalit Moorthy and is covered in Chapter 7's BCDR discussion. It mattered as much as the edge change: Front Door made the connection fast, the replica made the queries local.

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

After deployment, the origin owner must **approve** the private endpoint connection. Automate it in the same pipeline so it never becomes a 2 a.m. manual step:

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

> **Try this yourself:** Deploy the module with `waf_mode = "Detection"` against a sandbox App Service. Send a request with `?id=1' OR '1'='1` and find the matched rule in the `AzureDiagnostics` or the Front Door WAF log table in Log Analytics. Then add an exclusion that targets only the query parameter you control, not the whole rule.

> **Mini-challenge:** Six weeks after go-live, the Front Door WAF log shows dozens of SQL injection matches a day and no blocked requests. Nobody changed the WAF. Using only the code above, what's the likely cause?

<details><summary>Answer</summary>

Both modules default to **Detection** (`wafMode` and `waf_mode`), and nobody passed `Prevention` for production. Set the mode explicitly in the production parameters, and fail the pipeline or alert when a production policy stays in Detection past the tuning window.

</details>

### Application Gateway v2 with a WAF policy (Bicep)

Use this for the **internal** path: Leeds users reaching ShipTrack's operations console over ExpressRoute. The listener is private, the certificate comes from Key Vault, and the WAF policy is a separate resource so it can be versioned and reviewed on its own.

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

Private-only Application Gateway deployments (no public frontend at all) have their own prerequisites; check the current documentation for the feature's status and subnet rules before relying on it.

### Application Gateway WAF policy in Terraform

The gateway itself is long in Terraform too. The part that changes most often, and deserves its own review, is the WAF policy:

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

The NSG on the backend subnet must allow TCP 22 from the internet **and** the `AzureLoadBalancer` service tag for probes. Forgetting the second one is the classic "all backends unhealthy" ticket.

A compact Bicep shape for the regional Standard Load Balancer, for teams on Bicep:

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

- [ ] **One global entry point** per internet-facing HTTP app: Front Door Standard or Premium. No Traffic Manager in front of or behind it without a written reason and a tested runbook.
- [ ] **Origins are private**: Front Door Premium Private Link origins, or (Standard) `AzureFrontDoor.Backend` service tag plus `X-Azure-FDID` header checks. An Azure Policy audits App Services and gateways with public network access in landing-zone subscriptions.
- [ ] **One WAF owner, one rule-set strategy**: managed rules at the edge on **DRS 2.2**; regional WAF only with a written justification. No Front Door policy left on DRS 1.x beyond its support date.
- [ ] **New WAF policies and rule-set upgrades start in Detection** and move to Prevention through a pull request with log evidence.
- [ ] **Health probes check the instance**, use HEAD where possible, and never depend on shared databases.
- [ ] **Certificates live in Key Vault**, accessed by managed identity, with unversioned references for rotation.
- [ ] **TLS on every hop**, minimum TLS 1.2, and the origin host header matches the origin certificate.
- [ ] **No retired SKUs**: a scheduled Resource Graph query flags Basic LB, Basic public IP, Application Gateway v1 and Front Door classic.
- [ ] **Application Gateway subnets** are dedicated and sized for maximum autoscale.
- [ ] **Non-HTTP flows** have their own design on Load Balancer Standard, the cross-region tier or Traffic Manager, and explicit egress through NAT Gateway or firewall.
- [ ] **Diagnostic settings** send Front Door, WAF, Application Gateway and Load Balancer logs to the central Log Analytics workspace (Chapter 9).

## War stories

> **War story:** *The health probe that loved the homepage.* A retailer's two-region setup used Traffic Manager Priority routing with an HTTP probe on `/`. During a database failover, the API tier returned 503 for forty minutes. The homepage, a static file, kept returning 200, so Traffic Manager never failed over to the healthy secondary region. The fix was a `/healthz/ready` endpoint that checked the instance's own ability to serve API requests, plus an alert on API error rate that paged a human independently of the probe. Lesson: **a probe is a contract**. Write down what "healthy" means before you write the endpoint.

> **War story:** *The bypass nobody tested.* A company put Front Door Premium with a strict WAF in front of an App Service and told the auditors the app was protected. The App Service still had public network access enabled and no access restrictions. A scanner found the `azurewebsites.net` hostname from certificate transparency logs and walked straight past the WAF. The fix took one afternoon: a Private Link origin, `publicNetworkAccess` disabled, and an Azure Policy in `deny` mode on the landing zone so it couldn't regress. The audit finding took three months to close.

> **War story:** *Two WAFs, two truths.* AetherCorp's own month-4 incident: the EDI partner's XML upload was blocked in West Europe only, because the Application Gateway WAF there had never been tuned, while the Front Door WAF had the exclusion. The incident review didn't blame the person who added the second WAF. It asked why the platform had no single owner for WAF policy. Akhil Dhar now owns WAF policy as code in one repository, the regional gateways run Standard_v2 without WAF on the internet path, and the double-inspection line has gone from the bill.

## Interview corner

**Q1. A global HTTP app needs a WAF, the lowest latency for users in Europe and Asia, and origins with no public access. What do you choose?**
Azure Front Door **Premium**. Nearby points of presence (chosen by DNS since Front Door moved to unicast routing) and split TCP give low latency, Premium includes managed WAF rule sets (DRS 2.2), and Private Link origins let you disable public access on the origin. Traffic Manager can't proxy or inspect; Application Gateway is regional. More in [Interview bank · Tier 2](#az-interview-tier2).

**Q2. When is it right to chain Front Door and Application Gateway?**
When the regional gateway has a job Front Door can't do: private access for internal users over ExpressRoute, regional mTLS, complex per-region routing, or VNet-integrated ingress for AKS. Keep the managed WAF at one layer only, reach the gateway over Private Link, and remove its public frontend. Otherwise go straight from Front Door to the origin over Private Link.

**Q3. Why did Traffic Manager failover take ten minutes when the TTL was 60 seconds?**
Because Traffic Manager only changes a DNS answer. Failover time is probe interval times failure threshold, plus TTL, plus whatever recursive resolvers and client stacks do with caching. Some corporate resolvers ignore low TTLs. For HTTP, Front Door fails over per request at the edge; for TCP, the cross-region Load Balancer fails over at the routing layer.

**Q4. All backends behind a Standard Load Balancer show unhealthy, but the VMs are fine. What do you check first?**
The NSG on the backend subnet or NIC: it must allow the `AzureLoadBalancer` service tag (probes come from 168.63.129.16) on the probe port. Then check that the probe port and path actually respond on the VM's firewall. See [Interview bank · Tier 1](#az-interview-tier1).

**Q5. Your Front Door WAF is on DRS 1.1. What's your plan?**
DRS 1.x on Front Door reaches end of support for existing policies on 2027-03-26, and DRS 2.2 has been GA on Front Door since 2026-03-17. Create a new policy on DRS 2.2 in Detection mode, attach it to a canary route or a staging endpoint, compare matched rules for two weeks, port only the exclusions that are still needed, then switch to Prevention and move the production routes. More scenario practice in [Interview bank · Tier 3](#az-interview-tier3).

## Check your understanding

**1. "Global HTTP app, managed WAF, no public origin endpoint." Which service and tier?**

<details><summary>Answer</summary>

Front Door **Premium**: Standard lacks managed rule sets and Private Link origins, Traffic Manager can't inspect HTTP, and Application Gateway is regional.

</details>

**2. Since May 2026, how does a user reach a particular Front Door POP?**

<details><summary>Answer</summary>

Through DNS: unicast routing returns a nearby POP's address, chosen from the client's IP or the resolver's. Only the cross-region Load Balancer still uses a static anycast IP.

</details>

**3. The Traffic Manager TTL is 60 seconds. Why do some users wait ten minutes?**

<details><summary>Answer</summary>

Detection takes interval times threshold, some resolvers hold answers past the TTL, and open or pooled connections never look the name up again.

</details>

**4. What happens if the readiness probe checks the shared database and the database fails over?**

<details><summary>Answer</summary>

Every instance fails together, the balancer removes them all, and a blip becomes an outage.

</details>

**5. A carrier needs one fixed inbound IP for TCP and fast failover. Traffic Manager or cross-region Load Balancer?**

<details><summary>Answer</summary>

Cross-region Load Balancer: one static anycast IP and routing-layer failover. Outbound still needs both regions' NAT IPs on the carrier's list.

</details>

**6. When is Front Door in front of Application Gateway justified?**

<details><summary>Answer</summary>

When the gateway has its own job (internal users over ExpressRoute, regional mTLS, VNet-integrated AKS ingress). Keep the managed WAF at the edge and give the gateway no public frontend.

</details>

## Key takeaways

- Sort every requirement on two axes: **global or regional**, and **L7 or L4/DNS**. The service falls out of the grid.
- **Front Door Standard or Premium** is the default internet edge for HTTP. Premium buys managed WAF rule sets and **Private Link origins**. **Front Door classic retires 2027-03-31**.
- **Traffic Manager is a DNS answerer**, not a proxy. Use it for non-HTTP, hybrid endpoints or as a deliberate fallback, never as an L7 router.
- **Application Gateway v2** is the regional L7 proxy, best for internal apps and regional jobs. **v1 retired on 2026-04-28.** **Application Gateway for Containers** is the AKS-native option, with WAF on DRS 2.1.
- **Load Balancer Standard** handles TCP and UDP; the **cross-region tier** gives a global anycast IP. **Basic retired on 2025-09-30.**
- **One WAF owner, one managed rule set at the edge, DRS 2.2**, Detection before Prevention.
- **Lock the origin**: Private Link on Premium, service tag plus `X-Azure-FDID` on Standard.
- **Probes check the instance, not shared dependencies**, and must be cheap.
- **TLS on every hop**, certificates in Key Vault, and host names that match.
- Fast edges don't fix slow data. Put **reads close to users** or accept the latency. The *why* behind the platform team owning the edge is in [Enterprise Architecture governance](#ea-governance); the cost side is in [FinOps](#ea-finops) and [Chapter 8](#az-cost).

> 🔗 **Workload deep dive:** for how an API gateway layer such as API Management sits behind the edge, see [Azure Front Door and its cousins](#services-gateways/h-azure-front-door-and-its-cousins), [Azure API Management: the reception desk](#services-gateways/h-azure-api-management-the-reception-desk) and the [Gateway Routing pattern](#dp-gateway-bff/h-pattern-gateway-routing). For multi-region origin groups, see [Front Door: origin group with health probes](#sd-multi-region/h-front-door-origin-group-with-health-probes). For caching, see [Front Door caching for media and public pages](#sd-caching/h-front-door-caching-for-media-and-public-pages).

Next: [Chapter 6 · Bicep vs Terraform and platform automation](#az-iac), where all of these resources stop being click-ops and become modules with owners. Previous: [Chapter 4 · Private endpoints and DNS](#az-private-endpoints-dns), which explains the Private DNS zones every Private Link origin depends on. Network topology is in [Chapter 3](#az-hub-spoke).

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
