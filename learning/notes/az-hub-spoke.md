---
title: Chapter 3 · Hub-and-spoke, VNet peering, Virtual WAN and hybrid connectivity
track: Azure Infrastructure
date: 2026-12-02
summary: How AetherCorp fixed exhausted and overlapping address space, a "transitive" peering that never was and a VPN that dropped every backup window, by planning IP space properly, building a firewalled hub-and-spoke with explicit routes and egress, and putting ExpressRoute in front of a VPN backup.
---

## In short

An Azure virtual network is not a cable. It is a **policy** that the software-defined network enforces on every host where your VMs run. Once you see it that way, most networking surprises stop being surprises.

Three ideas carry this chapter:

1. **Plan the address space before you build anything.** Reserve one Azure supernet that never overlaps on-premises, carve it into hub, region and product blocks with an IP address management (IPAM) plan, and remember that Azure keeps five addresses in every subnet. Overlap with on-premises is the one mistake you cannot fix without rebuilding.
2. **Peering is a direct, non-transitive link.** Spoke A peered to the hub and spoke B peered to the hub does *not* mean A can reach B. Traffic between spokes only flows if you route it through something that forwards, usually **Azure Firewall** in the hub, using **user-defined routes** (UDRs). Read the *effective routes*, not the diagram.
3. **Hybrid connectivity is a resilience decision, not a bandwidth one.** A Site-to-Site VPN rides the internet; ExpressRoute is a private circuit. Most enterprises run ExpressRoute as primary and keep a VPN as the backup path, with BGP deciding which one carries the traffic.

Around those ideas sit the supporting pieces: **NAT Gateway** for predictable egress now that default outbound access has been retired for new VNets, **Bastion** so no VM needs a public IP, **NSGs and ASGs** for micro-segmentation, and **Virtual WAN** for when the hub you run yourself becomes the hub you'd rather Microsoft ran.

This chapter is the *how*. The *why*, the governance and cost reasoning that justifies a central network team at all, lives in the Enterprise Architecture track's [governance](#ea-governance) and [FinOps](#ea-finops) chapters.

## The outage or audit blocker

AetherCorp survived month 1. After the deleted resource group in [Chapter 2](#az-governance-policy), Ishwar Batra's platform team now has a management-group hierarchy and a Connectivity subscription that, so far, contains nothing at all. The workloads still sit in the VNets that teams created in the "Wild West" months, each one made by whoever needed it, with whatever the portal suggested.

Month 2 is when the network sends the bill for that.

### Tuesday, 02:10: the VPN that dropped during the backup window

Payal Bakshi's pager fires at 02:10. The alert reads "Leeds backup copy: no progress for 15 minutes". Half awake, she opens the monitoring dashboard on her phone and sees a saw-tooth graph: tunnel up, tunnel down, tunnel up. The nightly job that copies the Leeds file-server backups into an Azure storage account has stalled. So has everything else that crosses the Site-to-Site VPN: the warehouse scanners in Leeds can't reach the shipment-tracking API in Azure, and the overnight EDI feeds to two retail customers are queuing.

Madhuri Sule, the network engineer, logs in from home. The VPN gateway's tunnel is flapping: up for four minutes, down for two. The gateway is a single-instance, entry-level SKU somebody picked in week 1 because it was the cheapest option on the page. The backup job is pushing as many bytes as it can into one tunnel, the gateway is saturated, dead-peer detection gives up, and the tunnel renegotiates, over and over, until the backup window ends at 05:00.

> **Watch out!** A Site-to-Site VPN shares an internet path and a gateway with everything else. A bulk job with no bandwidth limit can starve interactive traffic, and a single-instance gateway has no second tunnel to fall back on. "The VPN is down" is often "the VPN is full".

### Wednesday, 11:30: the subnet with no addresses left

At 11:30 a release of the route-planning service fails. The deployment pipeline tried to add four more instances to a VM scale set and Azure refused: the subnet has no free addresses.

The subnet is a `/27`. A developer chose it in week 2, reasoning that 32 addresses is plenty for "about ten VMs". It held twenty-seven usable addresses (Azure reserves five), and those were consumed by the scale set, a load balancer front end, two private endpoints that Lalit Moorthy added for a test, and the surge instances a rolling upgrade needs. Resizing a subnet that has resources in it is, at best, awkward and, often, impossible without moving them. The VNet around it is the original `10.0.0.0/16` that everything was built in, and it's 94% allocated in small, scattered subnets. There's no contiguous space left to grow into.

### Thursday, 15:00: "but it's peered"

Teams that couldn't find space in the main VNet started creating their own. On Thursday a developer opens a ticket: the new analytics VNet can't reach the SQL Server VMs in the old WareFlow VNet. Both are peered to a small "shared" VNet where two domain controllers live. The developer's diagram shows three boxes joined by lines, and in their head lines are wires.

Madhuri reads the ticket twice. Then she draws it again with the arrows only where peerings actually exist. There is no peering between analytics and WareFlow. **VNet peering is not transitive.** Nothing in the shared VNet forwards packets, so the packets have nowhere to go.

### Friday, 09:40: the overlap with Leeds

The Friday problem is the worst one, because it can't be patched. Akhil Dhar, the security architect, wants the Leeds SIEM collectors to pull logs from Azure VMs. Madhuri adds the route, and half the Leeds finance team loses access to the ERP system.

The portal's suggested address space for the first VNet, six years ago, was `10.0.0.0/16`, and nobody changed it. Leeds mostly runs on `172.16.0.0/16`, but "mostly" is the problem: a few legacy segments from an old acquisition still use `10.0.0.0/16` addresses, including the finance ERP on `10.0.40.0/24` and the SIEM collectors on `10.0.12.0/24`. Two of the main VNet's subnets use exactly those ranges. The moment routes for the same addresses exist on both sides of the VPN, routers choose by prefix length, not by intent, and some Leeds traffic heads for Azure. No route you add can make both copies of `10.0.40.0/24` reachable from everywhere.

```mermaid
flowchart LR
  subgraph leeds["Leeds datacentre"]
    L1["Core network<br/>172.16.0.0/16"]
    L2["Legacy segments<br/>10.0.12.0/24 and 10.0.40.0/24"]
  end
  subgraph azure["AetherCorp Azure, month 2"]
    VPN["VPN Gateway<br/>single instance"]
    V1["Virtual Network main<br/>10.0.0.0/16, 94 percent used"]
    V2["Virtual Network analytics<br/>10.1.0.0/24"]
    V3["Virtual Network shared<br/>10.2.0.0/27"]
    V4["Virtual Network WareFlow<br/>10.3.0.0/24"]
  end
  L1 -->|"S2S VPN over internet"| VPN
  L2 --- L1
  VPN --> V1
  V1 ---|"peering"| V3
  V3 ---|"peering"| V4
  V3 ---|"peering"| V2
  V2 -.->|"no path"| V4
  V1 -.->|"two subnets overlap"| L2
```

### What you write on the whiteboard

You are AetherCorp's new principal Azure architect, and Jitendra Kaul, the CIO, asks you for one page by Monday. You write four lines:

1. **We have no IP plan.** Every VNet was sized by guesswork, and two subnets in the main VNet collide with Leeds. Fixing it means new VNets and migrations, not edits.
2. **We have no hub.** Shared services sit in a VNet that can't forward traffic, so "peered to shared" means nothing for spoke-to-spoke traffic, inspection or hybrid routing.
3. **We have no egress or inspection design.** VMs reach the internet through whatever Azure gives them by default, and nothing inspects traffic between workloads or to Leeds.
4. **Our hybrid link is a single point of failure.** One tunnel, one small gateway, no QoS and no backup path.

The rest of this chapter is how you turn those four lines into a design and the code that builds it.

> **Mini-challenge:** Jitendra asks which of the four problems you can fix with configuration this week, and which need something rebuilt. Sort them.

<details><summary>Answer</summary>

**This week, by configuration:** the backup's saturation of the VPN (a bandwidth cap and an off-peak schedule) and the "peered but unreachable" ticket (a temporary direct peering, with a note to replace it with the firewall route). **Rebuild:** the overlap with Leeds (new VNets from a non-overlapping plan, then migrate), the full main VNet (new spokes sized properly) and the missing hub. A proper fix for the single point of failure (ExpressRoute plus an active-active VPN) is a project, not a setting.

</details>

## How Azure does it under the hood

### The VNet is a policy, not a wire

**In plain English:** a VNet is a set of rules about which addresses may talk to which, written into Azure and enforced on every server your VMs run on. There's no physical network of yours to plug into.

Picture a large international post office. Letters don't travel along a cable from your house to your friend's; they go into a sorting system that reads the address, applies the rules for that route, and hands the letter on. Your "street" is a label the sorting office understands.

Where the analogy breaks: a real sorting office returns undeliverable post to the sender. Azure doesn't. A packet with no route is dropped silently, with no "address unknown" note.

An Azure VNet works the same way. When you create one, you are not provisioning switches. You are writing configuration into Azure's **control plane** (Azure Resource Manager and the network resource provider), which then programs the **data plane**: a virtual switch and filtering platform on every physical host where your VMs run. When a VM sends a packet, the host's virtual switch:

- looks up the destination in the VM's **effective route table** (system routes, plus BGP routes, plus your UDRs);
- applies the **NSG** rules for the NIC and subnet;
- encapsulates the packet and sends it across the physical fabric to the host that owns the destination, or to the next hop you nominated.

Four consequences follow, and every one shows up later in this chapter:

| Consequence | What it means in practice |
|---|---|
| There is no broadcast domain to sniff | ARP and broadcast are emulated. You can't run protocols that rely on layer-2 tricks, such as some clustering heartbeats, without special support. |
| Routing is decided at the source host | The next hop is chosen where the packet leaves. Asymmetric routes are easy to create and very hard to see. |
| "Connected" means "a route exists" | Peering, gateways and UDRs are only ever *route entries*. If no route exists, the packet is dropped silently. |
| Control-plane changes take effect quickly but not instantly | A new UDR or peering is programmed across hosts within seconds to a minute or so. Don't diagnose a routing change in the same second you made it. |

> **Aha!** Because the virtual switch decides at the sender, an NVA or firewall only "sees" traffic that some route sends to it. A firewall in the hub with no UDRs pointing at it is a very expensive ornament.

Azure also gives every VNet a few special addresses that are not yours:

- **168.63.129.16** is the platform's virtual public IP. It provides Azure-provided DNS, DHCP and health-probe sources. Never block it with an NSG unless you know exactly why. [Chapter 4](#az-private-endpoints-dns) leans on it heavily.
- **169.254.169.254** is the Instance Metadata Service, reachable only from inside a VM.

> **Boundary check:** the software-defined model gives you speed and isolation, not a LAN. Anything that relies on broadcast, multicast or layer-2 adjacency (some cluster heartbeats, some legacy licence servers) needs a platform-supported alternative or a redesign before it moves.

**Edge cases and exceptions:**

- **An NSG that blocks 168.63.129.16** breaks Azure-provided DNS, DHCP renewal and load-balancer health probes at once, and the symptoms look like three unrelated outages. If someone writes a "deny all outbound" rule, check the effective rules for this address first.
- **A change you just made isn't live yet.** Route and peering changes take seconds to a minute or so to reach every host. Wait, then read the effective routes; don't stack a second change on top of the first.
- **IP addresses aren't the identity of a VM.** A deallocated VM can come back with a different dynamic private IP. Anything that firewalls by IP (Leeds rules, SaaS allow-lists) needs static allocation or, better, names and tags.

### CIDR planning and IPAM: the decision you can't undo

You can add address space to a VNet, and you can resize an *empty* subnet. What you can't do is make two overlapping networks route to each other, or shrink a busy subnet. So the IP plan is the most important hour of networking work you'll ever spend.

**The everyday analogy:** numbering the houses in a new town. If two streets share a name and a number, the post can't be delivered to either reliably. You can add new streets later, but once families live in the houses you can't renumber them without everyone moving out. Leave gaps between the numbers, too, because someone will always want to build an extension.

**Rule 1: Azure keeps five addresses in every subnet.** In `10.100.0.64/26`:

| Address | Reserved for |
|---|---|
| `10.100.0.64` | Network address |
| `10.100.0.65` | Default gateway |
| `10.100.0.66` and `10.100.0.67` | Azure DNS mapping |
| `10.100.0.127` | Broadcast |

That leaves 59 usable addresses, and the first one you'll be given is `.68`. A `/29` is the smallest normal subnet and leaves only three. Check the current docs for exceptions, but plan on five.

**Rule 2: some subnets have fixed names and minimum sizes.** The platform looks for these exact names:

| Subnet name | Used by | Size to plan (check current limits) |
|---|---|---|
| `GatewaySubnet` | VPN Gateway and ExpressRoute gateway | `/27`, larger if both coexist and you expect growth |
| `AzureFirewallSubnet` | Azure Firewall | `/26` |
| `AzureFirewallManagementSubnet` | Firewall management NIC, needed for forced tunnelling and Basic SKU | `/26` |
| `AzureBastionSubnet` | Azure Bastion | `/26` or larger |
| `RouteServerSubnet` | Azure Route Server | `/26` or `/27`, check current docs |
| Resolver inbound and outbound | DNS Private Resolver | Dedicated, between `/28` and `/24` |

**Rule 3: platform services eat addresses you didn't budget for.** Every private endpoint takes an IP. AKS with a flat network model takes an IP per pod. App Service and Functions VNet integration need a delegated subnet. Rolling upgrades need surge capacity. Size for the peak, not the steady state.

**Rule 4: never overlap with anything you might ever route to.** That means Leeds, the sales offices, partner networks reached over VPN, other clouds and every future Azure region.

Madhuri and you build the plan as a hierarchy, which is all IPAM really is:

```mermaid
erDiagram
  SUPERNET ||--|| HUB_BLOCK : "reserves 10.100.0.0/16 for"
  HUB_BLOCK ||--o{ HUB_VNET : "one /22 per region"
  SUPERNET ||--o{ PRODUCT_BLOCK : "one /16 per product per region"
  PRODUCT_BLOCK ||--o{ SPOKE_VNET : "one /20 per environment"
  SPOKE_VNET ||--o{ SUBNET : "contains"
  SUBNET ||--o{ PRIVATE_ENDPOINT : "hosts"
  SUPERNET {
    string cidr "10.96.0.0/11 Azure only"
    string excluded "Leeds 172.16.0.0/16 and 10.0.0.0/16"
  }
  PRODUCT_BLOCK {
    string product "RoutePlan WareFlow ShopFloor"
    string region "uksouth ukwest westeurope"
  }
  SPOKE_VNET {
    string environment "prod test dev"
    string owner "product team"
  }
  SUBNET {
    string purpose "app data pe aks"
    int reserved "5 per subnet"
  }
```

The concrete allocation:

| Block | CIDR | Notes |
|---|---|---|
| Azure supernet | `10.96.0.0/11` | Never used on-premises. Leeds keeps `172.16.0.0/16` and its legacy `10.0.0.0/16` segments. |
| Hubs | `10.100.0.0/16` | UK South hub `10.100.0.0/22`, UK West hub `10.100.4.0/22`, West Europe hub `10.100.8.0/22`. |
| UK South products | `10.110.0.0/16` to `10.119.0.0/16` | One `/16` per product: RoutePlan `10.110.0.0/16`, WareFlow `10.111.0.0/16`, ShopFloor `10.112.0.0/16`. |
| UK South spokes | One `/20` per environment | RoutePlan prod `10.110.0.0/20`, RoutePlan test `10.110.16.0/20`, WareFlow prod `10.111.0.0/20`. AKS spokes may take a `/19`. |
| UK West products | `10.120.0.0/14` | DR copies of the product blocks, see [Chapter 7](#az-bcdr). |
| West Europe products | `10.124.0.0/14` | EU customers, see [Chapter 5](#az-load-balancing). |
| Spare | Everything else in `10.96.0.0/11` | Future regions and acquisitions. Not allocated. |

> **AZ-305 exam tip:** When a scenario mentions "future connectivity to on-premises" and an existing on-premises range, the right answer always includes non-overlapping address space. Peering and gateways require it; there is no NAT inside peering.

**A worked example: sizing the RoutePlan prod spoke.** The plan gives RoutePlan prod `10.110.0.0/20`, 4,096 addresses. Madhuri lays it out for peak load rather than for today:

| Subnet | CIDR | Usable | What it holds at peak |
|---|---|---|---|
| `snet-app` | `10.110.0.0/24` | 251 | Scale set at 40 instances plus 40 surge during upgrades, internal load balancer |
| `snet-data` | `10.110.1.0/24` | 251 | SQL VMs and their listeners |
| `snet-pe` | `10.110.4.0/24` | 251 | One IP per private endpoint: storage, Key Vault, SQL, Service Bus and future ones |
| Spare | `10.110.8.0/21` | Not allocated | An AKS cluster, App Service integration, or room to grow |

Compare Wednesday's `/27`: 27 usable addresses for a scale set, a load balancer, two private endpoints and surge capacity. The new plan wastes addresses on purpose, because `10.96.0.0/11` has more than two million of them and running out costs a migration.

> **Boundary check:** IPAM prevents overlap only among the networks it knows about. A partner VPN, a supplier's network or a future acquisition can still collide. Reserve the supernet with the enterprise network team, not just the cloud team, and write down which ranges partners use.

**Edge cases and exceptions:**

- **Adding space to a peered VNet** is allowed, but the peering then needs re-syncing, and the remote side doesn't see the new prefix until it is. Check `peeringSyncLevel` after every address change.
- **AKS with a flat network model** gives every pod a VNet IP. A 50-node cluster at 30 pods each is 1,500 addresses before you count nodes. Overlay networking avoids that, and AetherCorp's plan assumes overlay unless a team asks otherwise.
- **Acquisitions arrive with their own `10.x`.** If the acquired company overlaps the supernet, you can't fix it with routing. Connect through a NAT boundary for the transition and plan a renumber, as the war story below shows.

Where does the plan *live*? A spreadsheet is fine on day one and wrong by day ninety. The options, in increasing order of automation:

- a version-controlled file that the IaC reads, so a spoke can only be deployed with an allocated range;
- **Azure Virtual Network Manager's IP address management** feature, which manages pools and allocations natively (check the current docs for its GA status and limits);
- a third-party or on-premises IPAM tool that already owns Leeds, extended to Azure.

AetherCorp starts with the first and plans to adopt the second. The important part is that a human can't hand-type a CIDR into the portal any more. That's enforced by Azure Policy in [Chapter 2](#az-governance-policy): spokes are vended by the platform pipeline, and a deny policy blocks VNets whose address space falls outside the allocated pool.

### Hub-and-spoke: the shape

The fix for "we have no hub" is the most common enterprise topology on Azure. One **hub** VNet per region, in the Connectivity subscription, owned by the platform team. Many **spoke** VNets, one per workload or landing zone, each peered to the hub only.

The hub contains the shared, expensive, centrally governed things:

- the **VPN Gateway** and **ExpressRoute** gateway for hybrid connectivity;
- **Azure Firewall** for inspection, egress and spoke-to-spoke routing;
- **Bastion** for administrative access;
- the **DNS Private Resolver**, the subject of [Chapter 4](#az-private-endpoints-dns).

Spokes contain workloads and nothing that needs to forward traffic.

**In plain English:** put the shared, expensive and security-sensitive network kit in one central network, and give every workload its own small network that connects only to the centre.

**The everyday analogy:** a hub airport. Regional airports don't run flights to every other regional airport; they fly to the hub, where passengers change planes and pass through one security and passport check. Where the analogy breaks: passengers choose to change at the hub, but packets don't. Without routes pointing at the firewall, spokes would happily ignore it.

```mermaid
flowchart TB
  subgraph onprem["Leeds datacentre"]
    LDC["Leeds<br/>172.16.0.0/16 and legacy 10.0.0.0/16"]
  end
  subgraph hub["Hub Virtual Network 10.100.0.0/22 in Connectivity subscription"]
    ER["ExpressRoute"]
    VPN["VPN Gateway"]
    FW["Azure Firewall"]
    BAS["Bastion"]
    DNS["DNS Private Resolver"]
  end
  subgraph spokes["Spoke Virtual Networks in landing-zone subscriptions"]
    S1["Virtual Network RoutePlan prod<br/>10.110.0.0/20"]
    S2["Virtual Network WareFlow prod<br/>10.111.0.0/20"]
    S3["Virtual Network ShopFloor prod<br/>10.112.0.0/20"]
  end
  LDC -->|"private peering"| ER
  LDC -.->|"backup S2S"| VPN
  ER --> FW
  VPN --> FW
  FW ---|"peering"| S1
  FW ---|"peering"| S2
  FW ---|"peering"| S3
  BAS -.-> S1
```

> **Aha!** The hub is a *governance* boundary as much as a network one. Putting the gateways and firewall in a separate subscription, owned by Madhuri's team, means a workload team with Owner on its spoke still can't change how traffic leaves the company. That's the [landing-zone design from Chapter 1](#az-hierarchy-alz) doing network work.

**A worked example: twelve spokes.** AetherCorp plans twelve spokes in UK South by month 6. A full mesh needs 12 × 11 / 2 = 66 peerings, each with its own rules, and nothing inspects the traffic. Hub-and-spoke needs 12 peerings (24 peering resources, one per side), one firewall policy, one place to look in an incident, and one team that can change it.

> **Boundary check:** the hub is a shared dependency. Its firewall throughput, its gateway capacity and its change process now sit in front of every workload. If Madhuri's team takes two weeks to approve a firewall rule, the hub becomes the reason teams try to route around it. Make firewall rules a pull request with a fast review, not a ticket.

**Edge cases and exceptions:**

- **Spoke to spoke across regions** goes spoke, hub firewall, global peering between the hubs, other hub's firewall, other spoke. Both firewalls need rules and both hubs need UDRs for the remote region's blocks. Plan it once in the IP plan, not per request.
- **The peering limit per VNet** eventually caps a big hub. Before you get close, add a second hub in the region or move to AVNM or Virtual WAN; check the current limit.
- **Hub maintenance is everyone's maintenance.** A firewall policy change that fails to deploy, or a gateway upgrade, affects every spoke. Use deployment rings for firewall rules, as Chapter 6 does for code.

### Peering is non-transitive, and that's a feature

A VNet peering is a pair of resources, one in each VNet, that tells each side "this other address space is reachable directly". Once both halves are connected, the hosts on each side get a system route for the remote VNet's address space with next hop **VNet peering**. Traffic goes host to host across the Microsoft backbone. No gateway, no firewall, no extra hop.

What peering does *not* do is pass on routes it learned from elsewhere. Spoke A learns the hub's prefix. It does not learn spoke B's prefix just because the hub has a peering with B.

**In plain English:** a peering joins two networks and only those two. It's a private corridor between two buildings, not a door into everything the other building is connected to.

**The everyday analogy:** you have your two neighbours' phone numbers; they don't automatically have each other's. Being friends with the same person doesn't make two people friends.

```mermaid
flowchart LR
  A["Spoke A RoutePlan<br/>10.110.0.0/20"]
  H["Hub<br/>10.100.0.0/22"]
  B["Spoke B WareFlow<br/>10.111.0.0/20"]
  A ---|"peering: A knows hub"| H
  H ---|"peering: B knows hub"| B
  A -.->|"no route: dropped"| B
  A ==>|"UDR 0.0.0.0/0 to firewall"| FW["Azure Firewall<br/>10.100.0.68"]
  FW ==>|"firewall forwards"| B
```

There are three ways to let A talk to B:

| Option | How | When |
|---|---|---|
| Route through the hub firewall | UDR in each spoke sending other spokes' prefixes, or `0.0.0.0/0`, to the firewall's private IP | Default for enterprises. You get inspection and logging. |
| Direct peering between the spokes | A mesh of peerings | Small numbers of spokes with heavy, trusted traffic between them. It grows as n squared. |
| Azure Virtual Network Manager connected group | AVNM creates direct connectivity among a group of spokes | Many spokes that need low-latency any-to-any, with security admin rules for guardrails. Check the current docs for limits. |

Peering settings matter more than people expect. Each half has flags:

- **Allow virtual network access**: the basic "yes, route to each other".
- **Allow forwarded traffic**: accept packets that didn't originate in the peer VNet. The spoke's half must allow this for firewall-forwarded traffic from other spokes and from Leeds to arrive.
- **Allow gateway transit** (hub side): let the peer use this VNet's VPN or ExpressRoute gateway.
- **Use remote gateways** (spoke side): learn on-premises routes from the hub's gateway and send hybrid traffic through it.

> **Boundary check:** peering moves packets; it doesn't decide whether they should move. It never filters, inspects or logs anything, and it refuses to connect networks whose address spaces overlap. Treat every direct peering between spokes as a hole in your inspection story, and audit for them with policy.

**Edge cases and exceptions:**

- **Peering across subscriptions or tenants** needs rights on both VNets. Across tenants, each side's identity must be authorised on the other; this is why the hub half is created by the platform pipeline, not the spoke owner.
- **One half connected, the other missing** shows `Initiated` on one side and nothing works. Always check both halves report `Connected`.
- **"Allow forwarded traffic" off on the spoke side** is the classic half-working hub: spoke-to-hub works, but anything the firewall forwards from another spoke or from Leeds is dropped.

> **Watch out!** Peering is billed per GB in each direction, and cross-region ("global") peering costs more than same-region peering. Inter-availability-zone transfer became free in May 2024, but inter-region transfer and internet egress are still billed. Chatty services in two regions, joined by global peering, were one ingredient in Sunanda Ghai's £180K surprise in [Chapter 8](#az-cost). Check current pricing before you design for high-volume cross-region traffic. The FinOps reasoning behind this, data transfer as an architectural cost lever, is in the Enterprise Architecture track's [architectural cost levers](#ea-finops/h-the-architectural-cost-levers).

### How a packet really flows: system routes, UDRs and effective routes

Every NIC has an **effective route table**, the merged result of three sources:

1. **System routes** that Azure creates: the VNet's own address space (next hop *Virtual network*), peered address spaces (*VNet peering*), `0.0.0.0/0` (*Internet*), and some reserved ranges set to *None*.
2. **BGP routes**, learned from a VPN Gateway, ExpressRoute gateway or Route Server and propagated into the subnet. These arrive only if the subnet's route table allows gateway route propagation.
3. **User-defined routes** in a route table you associate with the subnet.

The selection rule has two steps, and getting the order wrong is the most common routing mistake in Azure:

1. **Longest prefix match wins first.** A `/24` beats a `/16` beats a `/0`, whatever the source.
2. **Only when prefixes are equal** does the source decide: UDR beats BGP beats system route.

So a UDR for `0.0.0.0/0` does *not* override the system route for the VNet's own `/20`. It only catches what nothing more specific catches.

**The everyday analogy:** a satnav with several overlapping instructions: "anywhere in Britain, take the M1", "anywhere in Leeds, take the A64", and "for this postcode, turn left now". The most specific instruction wins. Only if two are equally specific does the satnav care who wrote them. Where the analogy breaks: a satnav recalculates when you miss a turn. A misrouted packet is just gone.

**A worked example: one NIC, four destinations.** A VM in RoutePlan prod (`10.110.0.10`), after AetherCorp's fixes, has these effective routes:

| Destination | Longest matching route | Source | Next hop |
|---|---|---|---|
| `10.110.1.5`, SQL in the same spoke | `10.110.0.0/20` | Default | Virtual network (direct) |
| `10.100.1.4`, resolver in the hub | `10.100.0.0/22` | Default | VNet peering (direct, no firewall) |
| `10.0.12.5`, Leeds SIEM | `10.0.0.0/16` | User | Firewall `10.100.0.68` |
| `10.111.0.20`, WareFlow spoke | `0.0.0.0/0` | User | Firewall `10.100.0.68` |

Two of the four flows never touch the firewall, by design. If the security policy says hub traffic must be inspected too, that's a deliberate UDR for the hub's prefixes, and a decision to write down.

```mermaid
flowchart TD
  P["Packet leaves NIC in Spoke A"] --> Q{"Longest matching prefix?"}
  Q -->|"own VNet /20"| R1["Next hop Virtual network<br/>delivered directly"]
  Q -->|"hub /22 via peering"| R2["Next hop VNet peering<br/>straight to hub"]
  Q -->|"Leeds /16 via BGP"| R3["Next hop gateway<br/>bypasses firewall"]
  Q -->|"only 0.0.0.0/0 matches"| R4["UDR next hop<br/>Azure Firewall 10.100.0.68"]
  R4 --> F["Firewall rules decide<br/>allow, SNAT or deny"]
```

Look at the third branch. If the spoke uses the hub's gateway and its route table allows gateway route propagation, the BGP routes for `172.16.0.0/16` and `10.0.0.0/16` arrive in the spoke. It's more specific than your `0.0.0.0/0` UDR, so traffic to Leeds goes **straight to the gateway and skips the firewall**. Two fixes, and AetherCorp uses both:

- In the spoke route table, **disable gateway route propagation** so on-premises prefixes never appear and `0.0.0.0/0` catches them.
- Add an explicit UDR for each on-premises summary (`172.16.0.0/16` and `10.0.0.0/16`) with the firewall as next hop. Belt and braces.

Then fix the return path. Traffic from Leeds arrives at the gateway in the hub, and the `GatewaySubnet` sees the spoke prefixes as directly peered. Without a route table on `GatewaySubnet` that sends spoke prefixes to the firewall, Leeds-to-spoke traffic bypasses the firewall while spoke-to-Leeds traffic goes through it. That asymmetry makes the stateful firewall drop the return packets because it never saw the session start.

```mermaid
sequenceDiagram
  autonumber
  participant VM as VM in Spoke A 10.110.0.10
  participant FW as Azure Firewall 10.100.0.68
  participant GW as ExpressRoute gateway in GatewaySubnet
  participant LDS as Leeds SIEM 10.0.12.5
  VM->>FW: UDR 10.0.0.0/16 next hop firewall
  FW->>FW: network rule allows 10.110.0.0/20 to 10.0.12.5 TCP 514
  FW->>GW: forwarded, source IP preserved
  GW->>LDS: over private peering
  LDS->>GW: reply to 10.110.0.10
  GW->>FW: GatewaySubnet UDR 10.110.0.0/20 next hop firewall
  FW->>VM: session matched, delivered
  Note over FW,GW: Without the GatewaySubnet UDR the reply skips the firewall and is dropped as asymmetric
```

> **Watch out!** Be careful with route tables on `GatewaySubnet`. Never send `0.0.0.0/0` from it to a firewall, and check the current docs for what is supported there. Use specific spoke prefixes only.

Intra-spoke traffic is the last subtlety. Two VMs in the same spoke reach each other through the system route for the VNet, which beats `0.0.0.0/0`. If policy says traffic between the app subnet and the data subnet must be inspected, add a UDR for the destination subnet's prefix pointing at the firewall. Usually NSGs are the better tool for that job; we'll get to them.

> **Boundary check:** UDRs steer packets; they don't guarantee anything is listening at the next hop. Point a route at a firewall IP that has moved, or at an NVA that is down, and the traffic is black-holed. UDRs also can't override a more specific system route, such as a private endpoint's `/32`, unless your route is at least as broad as the VNet prefix ([Chapter 4](#az-private-endpoints-dns)).

**Edge cases and exceptions:**

- **The firewall's private IP is a dependency.** Rebuild the firewall in a different subnet layout and every spoke's UDR points at nothing. Output the IP from the hub module and feed it to spokes; never hard-code it.
- **New on-premises prefixes appear silently.** If Leeds starts advertising `192.168.50.0/24`, spokes with propagation disabled won't learn it, and `0.0.0.0/0` sends it to the firewall, which is what you want. Spokes with propagation enabled would bypass the firewall for it.
- **Asymmetry hides in the return path.** Every time you add a spoke, the `GatewaySubnet` route table needs its prefix too. Generate that table from the IP plan.

> **Mini-challenge:** Akhil says: "Our policy says all traffic leaving a spoke is inspected." From the worked example above, give one flow that proves him wrong, and the one-line fix if he really wants it.

<details><summary>Answer</summary>

The VM's DNS query to the resolver at `10.100.1.4` (or any hub address) goes over the peering directly, because the hub's `/22` system route beats `0.0.0.0/0`. If inspection is truly required, add a UDR for the hub's resolver subnet (or the whole hub prefix, minus the firewall's own subnet) with the firewall as next hop. Most teams instead reword the policy to "all traffic leaving a spoke for another spoke, on-premises or the internet".

</details>

> **Try this yourself:** In a lab subscription, build a hub and two spokes, peer them, and deploy one small Linux VM in each spoke. From VM A, `ping` VM B. It fails. Now run the effective-routes command from the [CLI section](#az-hub-spoke/h-az-cli-read-the-effective-routes) and confirm there is no route to spoke B at all. Add the `0.0.0.0/0` UDR and a firewall network rule, and try again.

### Azure Firewall: the hub's traffic cop

Azure Firewall is a managed, stateful firewall that runs as a scaled set of instances behind a load balancer you never see. You give it a subnet (`AzureFirewallSubnet`), a public IP for egress and a **Firewall Policy**, and it gives you one private IP that UDRs point at. Policy is a separate resource, so one policy (or a parent policy plus child policies) can govern every hub in every region. That's how Madhuri keeps UK South and UK West identical.

Rules are evaluated in a fixed order:

1. **DNAT rules**: inbound translation, for example publishing a service on the firewall's public IP. Use these sparingly; [Chapter 5](#az-load-balancing) puts web ingress on Front Door and Application Gateway instead.
2. **Network rules**: layer 3 and 4, by IP, port, protocol, service tag or IP group.
3. **Application rules**: layer 7, by FQDN, FQDN tag or (on Premium) URL and web category, for HTTP, HTTPS and MSSQL.

If a network rule matches, application rules are not evaluated for that flow. Within each type, rule collection groups and collections run in priority order.

**In plain English:** the firewall is the single checkpoint every routed packet passes through. It checks the addresses and ports first, then, for web traffic, the name of the site being visited.

**The everyday analogy:** a customs hall with three desks in a fixed order. The first redirects arrivals to the right gate (DNAT). The second checks passports by country of origin (network rules). The third opens bags and checks what's inside (application rules). Wave someone through at the passport desk and nobody opens their bag.

**Edge cases and exceptions:**

- **A broad network rule disables your FQDN rules.** "Allow spokes to any on 443" at the network-rule stage means the application rules that restrict sites are never reached. Keep web egress in application rules only.
- **No SNAT for private destinations, on network rules.** The firewall doesn't translate network-rule traffic to private IP ranges by default, so Leeds sees the spoke's real source IP (application-rule traffic is always translated). That's helpful for logging, and it's why Leeds needs return routes for every spoke block.
- **TLS inspection needs a certificate authority your clients trust.** Premium decrypts with an intermediate CA you supply from Key Vault. Apps that pin certificates, and some update services, break under inspection; exempt them deliberately.

The SKU choice is where teams overspend or under-protect:

| SKU | What you get | Throughput and scale | Choose it when |
|---|---|---|---|
| **Basic** | L3 to L7 filtering, threat intelligence in **alert mode only** | About 250 Mbps, fixed at 2 instances | Small or branch-sized environments with modest traffic. Not an enterprise hub. |
| **Standard** | L3 to L7, FQDN filtering, FQDN-based web categories, threat intelligence that can deny, DNS proxy | Autoscales up to about 30 Gbps | Most enterprise hubs without a TLS-inspection requirement. |
| **Premium** | Everything in Standard plus **TLS inspection**, signature-based **IDPS** with over 67,000 signatures, **URL filtering** on full paths, and web categories on full URLs | Up to about 100 Gbps | Regulated workloads, or where security requires IDPS and TLS inspection of egress. |

Throughput figures are Microsoft's published guidance and can fall when you switch on IDPS and TLS inspection. The Premium numbers with those features on are not something you should assume; check the current performance docs and test with your own traffic.

AetherCorp's decision: **Premium in the production hubs**, because Akhil's regulated retail customers require IDPS and outbound URL filtering, and **Standard in the non-production hub**. IDPS starts in alert mode for two weeks, then moves to alert-and-deny once the false positives have been tuned out.

> **Boundary check:** Azure Firewall is the hub's egress and east-west control. It isn't a web application firewall for inbound HTTP, which belongs on Front Door or Application Gateway ([Chapter 5](#az-load-balancing)), and its throughput is a shared ceiling for every spoke behind it.

> **Aha!** Turn on **DNS proxy** on the firewall and point spokes' DNS at it, or at the DNS Private Resolver as in [Chapter 4](#az-private-endpoints-dns). FQDN-based network rules only work reliably when the firewall resolves names the same way the clients do. Otherwise the client and the firewall can get different answers for the same name.

### Forced tunnelling: when the internet must go through Leeds

Some organisations require *all* internet-bound traffic to leave through an on-premises security stack. **Forced tunnelling** sends `0.0.0.0/0` from Azure to on-premises instead of straight out.

**The everyday analogy:** a company rule that every parcel, even one going next door, must go through the head-office post room to be logged. It's thorough, and it's slow, and if the post room closes, nothing ships.

With Azure Firewall, you do it like this:

- Turn on the firewall's **management NIC** in `AzureFirewallManagementSubnet` with its own public IP. The firewall's own control traffic to Azure goes that way, so the firewall doesn't lose management when its data path's default route points at Leeds.
- Let the firewall subnet learn `0.0.0.0/0` from on-premises over BGP, or set a UDR on `AzureFirewallSubnet` pointing the default route at an on-premises next hop. Check the current docs for the exact support matrix.

AetherCorp considered it and said **no**. Hairpinning every package download and SaaS call through Leeds would double latency, put the Leeds internet link in the critical path of Azure production, and push a lot of egress into a datacentre they plan to shrink. Instead, internet egress leaves from the hub firewall in each region, under one firewall policy that matches the Leeds proxy's rules. Forced tunnelling is the right answer when a regulator or a contract demands one egress point. It is the wrong answer when it's just a habit from the datacentre era.

> **Boundary check:** forced tunnelling makes the hybrid link part of every internet call. A circuit failure then means no package updates, no SaaS calls and no certificate revocation checks from Azure, not just "Leeds is unreachable". If you must do it, size and drill the hybrid link as a production dependency.

### Egress: NAT Gateway, SNAT and the end of default outbound access

For years, a VM with no public IP could still reach the internet. Azure quietly gave it **default outbound access** through a shared, Microsoft-owned IP that you didn't control, couldn't allow-list and couldn't log. That convenience is gone for new networks. **Default outbound access was retired on 31 March 2026.** New VNets now create **private subnets** by default (`defaultOutboundAccess` set to `false`). VMs in them have no internet path until you give them an explicit one. Existing VMs and VNets keep working, which is why the old estate looks fine right up to the day someone recreates a subnet.

**In plain English:** a VM with no public address needs a translator to talk to the internet: something that swaps its private address for a public one on the way out and back on the way in. Since 2026 you must choose that translator yourself.

**The everyday analogy:** a hotel switchboard. Guests' rooms have internal extensions; outside calls go through a fixed number of external lines. Callers outside see the hotel's number, not the room's. Run out of free lines and the next guest hears nothing, even though the phones work.

The explicit options:

| Option | How it works | Good for | Watch out |
|---|---|---|---|
| **NAT Gateway** | Attach to a subnet; all outbound flows use its public IPs or prefix | Predictable egress IPs for allow-lists, high SNAT port capacity | Outbound only. Doesn't inspect anything. |
| **Load Balancer outbound rules** | Standard Load Balancer SNATs backend pool traffic | Workloads already behind a Standard LB | Manual SNAT port allocation. Easy to exhaust. |
| **Instance-level public IP** | A public IP on the NIC | Rare, deliberate cases | Breaks "no public IPs on VMs" and usually your policy. |
| **Firewall or NVA** | UDR `0.0.0.0/0` to Azure Firewall, which SNATs to its public IPs | Inspected, logged egress | The firewall's SNAT ports become the limit. |

Basic SKU public IPs and the Basic Load Balancer were both retired on 30 September 2025, so all of the above use Standard SKUs.

**SNAT** is where egress quietly fails. Every outbound connection to the same destination IP and port needs a unique source port on the translated public IP. A busy service opening fresh connections to one SaaS API can run out of ports even though CPU and bandwidth look idle. The symptom is intermittent connection timeouts that get worse at peak. The fixes:

- **Reuse connections.** Pool HTTP clients instead of creating one per request.
- **Add public IPs.** Each one adds a batch of ports. NAT Gateway supports a large number of ports per IP and multiple IPs or a prefix; check current limits.
- **Associate a NAT Gateway with the `AzureFirewallSubnet`.** The firewall then SNATs through NAT Gateway's IPs and port pool instead of only its own. Microsoft documents this pattern for high-volume egress through a firewall; check the current docs for zone constraints.

**A worked example: the carrier API at peak** (numbers illustrative). RoutePlan calls one carrier's API, one destination IP on port 443. At the Monday peak it opens 200 new connections a second because a developer creates a fresh `HttpClient` per request. If each closed connection's port stays reserved for about two minutes before reuse, the service holds around 24,000 ports for that single destination. Behind one public IP with a fraction of that pool, the failures start well before CPU moves. With pooled connections the same traffic needs a few hundred long-lived connections, and the problem disappears without buying a single IP. Check the current docs for real port counts and reuse timers.

> **Boundary check:** NAT Gateway gives you capacity and stable IPs, not control. It doesn't filter, log at the application layer or inspect anything. Put it behind the firewall (on the firewall subnet) when you need both, not instead of it.

**Edge cases and exceptions:**

- **The subnet you recreate is no longer the subnet you had.** An old subnet with default outbound access keeps it. Delete and redeploy it from code, and it comes back private: the VMs lose internet access with no change to the VM. Make egress explicit everywhere before anyone "just recreates" a subnet.
- **NAT Gateway is a zonal resource.** One gateway serves one zone (or no zone). For zone-resilient egress, check the current docs on zone-redundant options or a gateway per zone.
- **Partner allow-lists outlive your IPs.** Customers allow-list the NAT prefix. Changing the prefix is a coordinated change with every partner, so reserve a prefix bigger than today's need.

> 🔗 **Workload deep dive:** the application side of SNAT exhaustion, meaning one `HttpClient` and connection pooling that still respects DNS changes, is in the System Design track's [HttpClient connection pooling code](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns).

AetherCorp's pattern: spoke subnets are private. `0.0.0.0/0` goes to the hub firewall. The firewall subnet has a NAT Gateway with a public IP prefix, which gives a small, stable set of egress IPs that customers can allow-list. A Cost Management view tracks NAT data-processing charges, because NAT Gateway charges per GB processed as well as per hour. That second line item will matter in [Chapter 8](#az-cost).

### Bastion: nobody needs a public IP to log in

Before month 2, administrators reached VMs by giving them public IPs and opening RDP and SSH to "the office IP", which became "any" during the first remote-working week. **Azure Bastion** removes that pattern. It's a managed jump service in `AzureBastionSubnet` in the hub. Admins connect over TLS through the Azure portal or the native client. Bastion reaches VMs in peered spokes by private IP, so no VM needs a public IP and no NSG allows RDP or SSH from the internet.

**The everyday analogy:** a staffed reception desk. Visitors sign in, get escorted to the room they need, and the building has no side doors left on the latch for the regulars.

> **Boundary check:** Bastion removes exposed management ports. It doesn't decide who may connect; that's Entra sign-in, RBAC on the VM and PIM. A Contributor on a spoke with Bastion access can still log in to every VM in it.

Bastion comes in several SKUs: Developer, Basic, Standard and Premium. The higher tiers add native-client support, IP-based connections, shareable links, scaling and session recording. Check the current docs for which features sit in which tier. For a hub serving many spokes, you want at least Standard. Combine it with **Microsoft Entra ID** sign-in to VMs and Privileged Identity Management, covered in the [Security and Identity track](#sec-story). The principle is "no standing admin access, no open management ports".

### NSGs and ASGs: segmentation inside the spoke

The firewall controls traffic *between* zones. **Network security groups** control traffic *within* them, at the subnet and NIC level. They're stateful, rule-ordered by priority (lower number first), and free.

**The everyday analogy:** the firewall is the security desk in the lobby; NSGs are the locks on the doors of each room upstairs. Get past the lobby, and every door still decides for itself.

Every NSG comes with default rules you can't delete, only override with lower-numbered rules. The trap is in the defaults:

| Default inbound rule | What it really allows |
|---|---|
| `AllowVnetInBound` | Anything from the **VirtualNetwork** service tag. That tag covers the VNet's address space, **all peered VNets' address spaces** and **on-premises prefixes learned through a gateway**. |
| `AllowAzureLoadBalancerInBound` | Health probes from the platform. |
| `DenyAllInBound` | Everything else. |

So a fresh NSG with no custom rules lets every peered spoke and the whole of Leeds reach every port. AetherCorp's spoke NSGs therefore start with an explicit low-priority deny of `VirtualNetwork` inbound and allow only the flows they need above it.

> **Aha!** The `VirtualNetwork` tag is not "this VNet". It's "everything Azure thinks is private and reachable", and in a hub-and-spoke that is nearly everything.

**Application security groups** let you write rules against roles instead of IPs. You tag NICs as `asg-web`, `asg-api` and `asg-sql`, then write "`asg-api` may reach `asg-sql` on 1433". When a scale set adds instances, the NICs join the ASG and the rule follows. ASGs work within a VNet, so for cross-spoke rules use firewall IP groups instead.

**A worked example: the RoutePlan app subnet's NSG.**

| Priority | Name | Source | Destination | Port | Action |
|---|---|---|---|---|---|
| 200 | allow-api-to-sql | `asg-api` | `asg-sql` | 1433 | Allow |
| 300 | allow-bastion-ssh | `10.100.0.192/26`, the hub's Bastion subnet | `asg-api` | 22 | Allow |
| 400 | allow-lb-probes | `AzureLoadBalancer` | Any | Any | Allow |
| 4000 | deny-vnet-inbound-by-default | `VirtualNetwork` | Any | Any | Deny |
| 65000 and up | Platform defaults | | | | Only reached by traffic nothing above matched |

Everything a peered spoke or Leeds might try, beyond these three flows, stops at 4000.

**Edge cases and exceptions:**

- **Subnet and NIC NSGs both apply.** Inbound, the subnet NSG is checked first, then the NIC's; both must allow. Two teams editing two NSGs is a reliable source of "it's allowed, but it doesn't work". Pick one level per spoke.
- **A custom deny-all with source `*`** also blocks the load balancer's health probes, and every back end goes unhealthy at once. Allow `AzureLoadBalancer` explicitly above it, as in the table.
- **Augmented rules hide their size.** One rule can hold many prefixes and service tags, which is convenient until an audit needs to explain it. Prefer ASGs and IP groups with clear names.

> **Mini-challenge:** after the NSG above goes live, the on-call engineer can't reach a SQL VM through Bastion on port 3389. The Bastion connection opens, then times out. Why?

<details><summary>Answer</summary>

The SQL VMs are in `asg-sql`, and the only Bastion rule allows port 22 to `asg-api`. Bastion's traffic comes from the hub's `AzureBastionSubnet`, which is inside the `VirtualNetwork` tag, so it hits the deny at 4000. Add an allow from the Bastion subnet prefix to `asg-sql` on 3389 (or 22 for Linux), above 4000.

</details>

At scale, the platform team doesn't want to rely on every workload team getting NSGs right. Two tools from [Chapter 2](#az-governance-policy) help:

- **Azure Policy** to require an NSG on every subnet and deny inbound rules from `Internet` on management ports.
- **Azure Virtual Network Manager security admin rules**, which evaluate *before* NSGs and can't be overridden by a spoke owner. Use the Azure Policy effect `addToNetworkGroup` to put VNets into AVNM network groups dynamically by tag. Note that the effect is `addToNetworkGroup`; there is no effect called `addToNetworkSecurityGroup`.

Flow logging belongs here too. Microsoft is moving from NSG flow logs to **VNet flow logs**, with Traffic Analytics on top. Check the current docs for the NSG flow logs retirement timeline before you build new ones.

> 🔗 **Workload deep dive:** why network controls are one layer among several, and never the only one, is told from the application side in the Services track's [defence in depth](#services-security/h-defence-in-depth-layers-not-a-single-wall).

### Hybrid connectivity: Site-to-Site VPN vs ExpressRoute

This is the part of the network that Jitendra will be asked about by auditors, so you explain it to him with a road analogy. A **Site-to-Site VPN** is an armoured van on the public motorway: encrypted, cheap, available anywhere, but stuck in the same traffic as everyone else. **ExpressRoute** is a private road from your depot to Microsoft's: a dedicated circuit through a connectivity provider, with predictable latency and a contractual SLA, that never touches the public internet.
Where the analogy breaks: the private road isn't armoured. ExpressRoute traffic isn't encrypted by default; if a regulator needs encryption in transit, add MACsec (on ExpressRoute Direct) or IPsec over the circuit.

**Site-to-Site VPN** in more detail:

- IPsec/IKE tunnels from on-premises VPN devices to a **VPN Gateway** in `GatewaySubnet`.
- Use **route-based** gateways with **BGP** so routes are learned, not hand-maintained.
- Run the gateway **active-active**, with two instances and two tunnels from each on-premises device. Use **zone-redundant** SKUs where the region has zones. Microsoft has been moving gateways onto availability-zone SKUs; check the current docs for SKU names, throughput and migration dates rather than relying on a number you remember.
- Throughput is per gateway SKU and shared by all tunnels. Encryption is built in.

**ExpressRoute** in more detail:

- A **circuit** is a pair of connections, primary and secondary, between your edge routers (or your provider's) and Microsoft's edge routers at a **peering location**. BGP runs over both.
- **Private peering** extends your private address space to VNets. This is what connects Leeds to the hub.
- **Microsoft peering** reaches Microsoft's public endpoints, such as Microsoft 365 and Azure PaaS public IPs, over the circuit. It needs public IP prefixes you own and **route filters** to choose which service communities you receive. Most teams no longer need it for Azure PaaS once they use private endpoints ([Chapter 4](#az-private-endpoints-dns)).
- An **ExpressRoute gateway** in the hub's `GatewaySubnet` connects the circuit to the VNet. The gateway SKU caps throughput and the number of routes.
- **FastPath** sends data-plane traffic directly to VMs and bypasses the gateway, which removes it as a throughput bottleneck. FastPath is GA in all public regions on supported gateway SKUs. **FastPath for private endpoints and Private Link is limited GA and only on ExpressRoute Direct.** Check the current docs for gateway SKU requirements and for whether FastPath is available on Metro circuits, which is not confirmed.
- **Global Reach** links two ExpressRoute circuits through Microsoft's backbone, so two on-premises sites can reach each other through Microsoft without a separate WAN. Global Reach is GA.
- **ExpressRoute Metro** went GA in October 2024. A Metro circuit lands on **two edge sites within one metro area**, so a single circuit survives the loss of one peering site. Locations expanded through 2025; check the current docs for the metros near you.
- **ExpressRoute Direct** gives you ports directly on Microsoft's edge at high speeds, for very large or MACsec-encrypted needs.

The resilience ladder, from weakest to strongest:

| Level | Design | Survives |
|---|---|---|
| 1 | One circuit, one peering location | Loss of one of the two links in the circuit |
| 2 | One **Metro** circuit across two sites in a metro | Loss of one edge site |
| 3 | One circuit plus **Site-to-Site VPN backup** | Loss of the whole circuit or peering location, at VPN bandwidth |
| 4 | Two circuits in two peering locations | Loss of a peering location, at full bandwidth |
| 5 | Two circuits plus VPN backup | Most failures short of a regional outage |

Microsoft's guidance for critical workloads is to aim for circuits in more than one peering location. Check the current ExpressRoute resiliency docs for the exact recommendations and the SLA that applies to each design.

**A worked example: what Leeds actually needs.** The nightly backups move a few terabytes (illustrative). The warehouse scanners and EDI feeds are small but can't stall. Akhil's retail customers want "not over the public internet" in the contract. Each line points somewhere: volume and latency say ExpressRoute; the contract wording rules out VPN as the primary; the cost constraint says level 3, one circuit plus a VPN backup, with level 4 when the budget allows.

> **Boundary check:** ExpressRoute is a private path to Microsoft, not to the internet, and not to every region by default. A standard circuit reaches regions in its geopolitical area; reaching further needs the Premium add-on. It also brings provider lead times measured in weeks, so it can't be your answer to this week's outage.

**Edge cases and exceptions:**

- **Too many routes drop the session.** Private peering accepts a limited number of prefixes from you. If Leeds advertises every `/24` instead of summaries, the BGP session can go down. Summarise, and check the current limit.
- **Both links in one circuit can share a duct.** The circuit's two connections may run through the same building or provider path. Ask the provider for path diversity, or choose Metro or a second location.

### VPN as ExpressRoute backup: how the failover really works

AetherCorp's month-2 design is level 3, with a plan to reach level 4 in month 9. One ExpressRoute circuit from Leeds through a provider at a London peering location, private peering only. The existing VPN is kept as a backup, but rebuilt as an active-active, zone-redundant gateway with BGP. Both gateways sit in the hub's `GatewaySubnet`.

The failover is BGP doing its job, with two rules you must get right:

**The everyday analogy:** a space-saver spare tyre. It gets you home, but at reduced speed, and only if you checked its pressure before you needed it.

- **Azure's side:** when the same prefix is learned over both ExpressRoute and VPN, Azure prefers ExpressRoute. If the circuit fails, the ExpressRoute routes are withdrawn and the VPN routes take over.
- **Leeds's side:** your on-premises routers must also prefer ExpressRoute, typically with a higher local preference on ExpressRoute-learned routes or AS-path prepending on the VPN. If Leeds prefers the VPN while Azure prefers ExpressRoute, traffic goes out one path and back the other, and stateful devices drop it.

```mermaid
sequenceDiagram
  participant LR as Leeds edge router
  participant ERG as ExpressRoute gateway
  participant VPG as VPN Gateway
  participant FW as Azure Firewall
  Note over LR,ERG: Normal state, both paths advertise 172.16.0.0/16
  LR->>ERG: BGP advertise 172.16.0.0/16, preferred
  LR->>VPG: BGP advertise 172.16.0.0/16, prepended
  FW->>ERG: traffic to Leeds uses ExpressRoute
  Note over LR,ERG: Provider fibre cut at 14:02
  ERG--xLR: BGP hold timer expires, routes withdrawn
  FW->>VPG: next best route, traffic shifts to VPN
  Note over FW,VPG: Capacity now limited to VPN gateway throughput
  LR->>ERG: circuit restored, routes re-advertised
  FW->>ERG: traffic returns to ExpressRoute
```

Two things make or break this in real life:

1. **The backup must be able to carry the critical load.** If the VPN can carry 1 Gbps and the backup job alone pushes more, Tuesday's outage comes back the first time the circuit drops. Payal's backup copies now run with a bandwidth cap and move to off-peak schedules. QoS on the Leeds edge marks interactive and EDI traffic above bulk.
2. **Test the failover.** AetherCorp schedules a quarterly drill: Madhuri shuts the ExpressRoute BGP session from the Leeds side and the team measures how long flows take to recover. A backup path that has never carried traffic is a hope, not a design.

**A worked example: the first drill, month 5** (timings illustrative). 14:00, Madhuri shuts the ExpressRoute BGP session from Leeds. Azure withdraws the routes after the hold timer expires, or within seconds if BFD is enabled on both sides. Flows shift to the VPN. The EDI feeds recover in under a minute; the backup copy slows to the capped rate, as planned. 14:20, the session comes back and traffic returns. The finding: one warehouse scanner app held its TCP sessions open and needed a restart, which went into the runbook.

> **Boundary check:** the VPN backup covers a circuit or peering-location failure. It does nothing for a failure of the Leeds edge itself, and it carries only what the VPN gateway's throughput allows. Write down which traffic gets to use the backup and which waits.

> **Mini-challenge:** After the ExpressRoute circuit goes live, Madhuri sees that traffic from Azure to Leeds uses ExpressRoute, but replies from Leeds come back over the VPN. Nothing is down, but the firewall logs show dropped sessions. What's wrong, and which side do you fix?

<details><summary>Answer</summary>

It's asymmetric routing. Azure prefers ExpressRoute for `172.16.0.0/16`, but the Leeds routers are preferring the VPN path for the Azure prefixes, perhaps because the VPN routes were configured first with a higher local preference, or because the ExpressRoute advertisement summarises differently. Fix it on the Leeds side by giving ExpressRoute-learned Azure prefixes a higher local preference, or by AS-path prepending the Azure prefixes learned over VPN. Then check that both paths advertise the same summaries, so a more specific prefix on the VPN doesn't win on longest-prefix match.

</details>

### Virtual WAN: when the hub becomes Microsoft's job

Everything so far is a **customer-managed hub**. You build the hub VNet, the gateways, the firewall and every route table. That gives you full control and full responsibility.

**Azure Virtual WAN** is the Microsoft-managed alternative. A Virtual WAN resource contains one or more **virtual hubs**, one per region, which Microsoft runs as a managed VNet with a built-in router. Spokes connect to the hub with **VNet connections**. Branches connect with Site-to-Site VPN or SD-WAN partners, users connect with Point-to-Site VPN, and datacentres connect with ExpressRoute. The hubs in one Virtual WAN are meshed automatically, so any-to-any routing across regions and branches comes built in. That's the transitivity that plain peering doesn't give you.

**The everyday analogy:** a motorway network run by a national agency versus building your own junctions. On the motorway you get the routes, signs and interchanges ready-made. You can't add your own roundabout in the middle of it.

A **secured virtual hub** is a virtual hub with Azure Firewall (or a supported third-party security provider) deployed inside it and managed through **Azure Firewall Manager**. **Routing intent** is how you tell the hub what to inspect:

- An **Internet traffic routing policy** sends spoke and branch internet-bound traffic to the hub's firewall, NVA or SaaS security service.
- A **Private traffic routing policy** sends branch-to-VNet, VNet-to-VNet and inter-hub traffic through it.

Routing intent is GA. It has hard rules worth memorising for the exam and for real life:

- Routing intent is **incompatible with static routes in the hub's `defaultRouteTable` that point at VNet connections**. If you have built custom route tables to steer traffic through NVAs in spokes, you'll need to redesign before turning on routing intent.
- **Forced tunnelling of internet traffic to on-premises requires routing intent with a private traffic policy.**

```mermaid
flowchart LR
  subgraph vwan["Virtual WAN"]
    subgraph h1["Secured virtual hub uksouth"]
      FW1["Azure Firewall"]
      ER1["ExpressRoute"]
    end
    subgraph h2["Secured virtual hub westeurope"]
      FW2["Azure Firewall"]
      VPN2["VPN Gateway"]
    end
  end
  LEEDS["Leeds datacentre"] -->|"circuit"| ER1
  BR["EU sales offices<br/>SD-WAN"] --> VPN2
  S1["Spoke Virtual Network uksouth"] --> FW1
  S2["Spoke Virtual Network westeurope"] --> FW2
  FW1 <-->|"inter-hub, routing intent private policy"| FW2
```

**When to graduate from hub-and-spoke to Virtual WAN.** You stay customer-managed while one or two regions, a handful of spokes and one datacentre fit comfortably in route tables you understand. You graduate when several of these become true:

- three or more regions that all need any-to-any connectivity;
- dozens of branches, especially over SD-WAN, or a large Point-to-Site VPN user base;
- inter-region transit through firewalls that you're tired of building with UDRs;
- a team that would rather consume routing than operate it.

Reasons to stay customer-managed include:

- you need fine-grained UDR control or NVA designs that routing intent doesn't support;
- you rely on features that only exist in a VNet you own, such as some third-party appliances or specific Route Server patterns;
- the virtual hub's own costs, meaning the hub hourly charge and data processing, don't pay back at your scale.

Check the current Virtual WAN docs for hub routing-unit sizing and supported NVA partners.

> **Boundary check:** Virtual WAN trades control for convenience. You can't put your own VMs in a virtual hub, third-party appliances must be supported partner offerings, and you see the hub's routing through effective routes and logs, not by editing route tables freely. If your design needs any of those, stay customer-managed.

**Edge cases and exceptions:**

- **Migrations are a rebuild.** You can't convert a customer-managed hub into a virtual hub. Spokes are re-connected, gateways re-created and circuits re-attached, usually in a planned window per region.
- **Routing intent changes everything at once.** Turning it on reprograms routes for all connections in the hub. Test it in a non-production Virtual WAN first.

AetherCorp's decision in month 2 is **customer-managed hub-and-spoke**, one hub in UK South and one in UK West, built with code. They record the graduation triggers in an ADR: "revisit when West Europe goes live with more than 10 spokes, or when the EU sales offices move to SD-WAN". The [Enterprise Architecture track's ADR chapter](#ea-adr-rfc) explains why writing the triggers down matters as much as the decision.

### The whole picture in one map

```mermaid
mindmap
  root((Azure network design))
    Address space
      Non-overlapping supernet
      IPAM plan per region
      Five reserved per subnet
      Fixed subnet names
    Topology
      Hub and spoke
      Non-transitive peering
      AVNM connected groups
      Virtual WAN secured hubs
    Routing
      System, BGP and UDR
      Longest prefix first
      Gateway propagation off in spokes
      GatewaySubnet return routes
    Security
      Azure Firewall SKUs
      NSG and ASG
      Bastion, no public IPs
      AVNM admin rules
    Egress
      Private subnets by default
      NAT Gateway
      SNAT port limits
    Hybrid
      S2S VPN active-active
      ExpressRoute private peering
      FastPath, Global Reach, Metro
      VPN as backup with BGP
```

### How AetherCorp got there: the migration waves

You can't renumber a running VNet, so moving off the overlapping ranges means building new spokes from the IP plan and moving workloads into them. Every move is also a hunt for hard-coded addresses: connection strings with IPs, Leeds firewall rules, partner allow-lists and DNS records with long TTLs. Lower the TTLs a week before each wave. The team runs it in waves, smallest blast radius first:

```mermaid
timeline
  title AetherCorp network migration, month 2 to month 9
  Month 2 : IP plan and ADR approved : Hub VNets built from code in UK South and UK West
  Month 3 : Azure Firewall Premium and Bastion live : Dev and test spokes rebuilt in new ranges
  Month 4 : ExpressRoute circuit live, VPN rebuilt as backup : Analytics spoke migrated
  Month 5 : Logistics production migrated in a weekend window : Old overlapping VNets deleted
  Month 6 : West Europe hub for EU customers
  Month 9 : Second ExpressRoute circuit in another peering location
```

## Boundaries and the Well-Architected lens

### When to use it

Use a **customer-managed hub-and-spoke** when:

- you have more than a couple of workloads that need shared services, central egress or hybrid connectivity;
- compliance requires central inspection and logging of traffic between zones and to the internet;
- you have on-premises connectivity that many workloads share;
- different teams own different workloads, and you want a hard line between "the network" and "the app".

Use **ExpressRoute** when:

- you need predictable latency and throughput for production traffic between on-premises and Azure;
- the bandwidth you need is beyond what a VPN gateway can comfortably carry;
- a regulator or contract requires traffic not to cross the public internet. VPN traffic is encrypted, but it still crosses the internet.

Use **Virtual WAN** when:

- you have many regions, many branches or SD-WAN, and you want any-to-any routing that Microsoft operates.

### When NOT to use it

- **Virtual WAN for two VNets.** Two VNets need one peering. A virtual hub adds hourly and data-processing costs, a managed router you can't fully see into and routing constraints you didn't need.
- **ExpressRoute where a VPN is enough.** A dev/test environment with a few Mbps of admin traffic, or a small office, doesn't need a circuit with lead times measured in weeks and a monthly port cost. An active-active VPN with BGP is fine.
- **A hub firewall for a single isolated workload.** A public website with no on-premises link and no east-west traffic may only need NSGs, a NAT Gateway and a WAF at the edge ([Chapter 5](#az-load-balancing)).
- **Premium Firewall "just in case".** If you don't need TLS inspection or IDPS, Standard does the same routing and filtering for less. Basic is for small, low-throughput environments and is not an enterprise hub.
- **Forced tunnelling out of habit.** It costs latency and puts on-premises in Azure's critical path. Do it when a requirement demands it.
- **A mesh of peerings.** It works for three VNets. With twenty it's a few hundred peerings, and nobody can reason about it.

**A worked example: three requests in one week.** A data-science team wants two VNets in UK South to share a feature store: one peering, both spokes' NSGs, done. A new EU sales office of six people needs to reach the ERP: an active-active Site-to-Site VPN to the West Europe hub, not ExpressRoute. A team building a public marketing site with no back end in Azure asks to "join the hub": it doesn't need to, so it gets an Online subscription with no peering at all.

> **Mini-challenge:** Sunanda asks why the non-production hub runs Firewall Standard but the production hubs run Premium, "since it's the same rules". What do you tell her, and what would make you change the non-production choice?

<details><summary>Answer</summary>

The routing and filtering rules are the same, but Premium adds TLS inspection, signature IDPS and URL filtering, which Akhil's regulated customers require for production traffic only. Non-production carries no customer data, so the extra cost buys nothing. You'd change it if non-production started holding real customer data, or if you needed to test IDPS tuning before promoting rules to production, in which case a short-lived Premium test hub is cheaper than running one permanently.

</details>

### Hard boundaries, quotas and limits

Treat every number here as "check current limits". They change, and some can be raised by a support request.

| Boundary | What bites | Pillar |
|---|---|---|
| Peering is **non-transitive** | Spoke-to-spoke and on-premises-to-spoke need routing through the hub, or direct peering, or AVNM | Reliability, Security |
| Peerings per VNet | There is a per-VNet peering limit (hundreds by default, higher with AVNM). A big hub eventually hits it. | Operational Excellence |
| **Overlapping address space** | Peering fails to connect. Gateways can't route. No NAT inside peering. | Reliability |
| Subnet resizing | You can't shrink a subnet in use, and growing one with resources in it is restricted | Operational Excellence |
| **Five reserved IPs per subnet** | Tiny subnets run out fast | Performance Efficiency |
| Route selection order | Longest prefix first, then UDR over BGP over system. A `0.0.0.0/0` UDR doesn't override more specific routes. | Security |
| Private endpoint `/32` routes | A UDR must be at least as broad as the VNet prefix to override a PE route. `0.0.0.0/0` does not override it. Details in [Chapter 4](#az-private-endpoints-dns). | Security |
| Routes per route table | A limit of a few hundred per table | Operational Excellence |
| Gateway SKU throughput and BGP route limits | Advertising too many on-premises prefixes can exceed what a gateway or circuit accepts, and sessions drop | Reliability |
| Firewall SKU | Basic is about 250 Mbps on 2 fixed instances. Standard scales to about 30 Gbps and Premium to about 100 Gbps, but with IDPS and TLS on, measure. | Performance Efficiency, Cost |
| SNAT ports | Per public IP, per instance. Exhaustion causes intermittent timeouts. | Reliability |
| Default outbound access | Retired for new VNets from 31 March 2026. New subnets are private, so a VM without explicit egress has no internet. | Security |
| Virtual WAN routing intent | Not compatible with static routes to VNet connections in `defaultRouteTable` | Operational Excellence |
| ExpressRoute FastPath for private endpoints | Limited GA, ExpressRoute Direct only | Performance Efficiency |

### Mapping to the Well-Architected pillars

| Pillar | Decision in this chapter | Why |
|---|---|---|
| **Reliability** | Zone-redundant gateways, active-active VPN, ExpressRoute plus VPN backup, failover drills | The hybrid link is a shared dependency for every workload that talks to Leeds |
| **Security** | Firewall-forced spoke-to-spoke and egress, private subnets, Bastion, NSG explicit denies, AVNM admin rules | Central inspection and no public management ports |
| **Cost Optimisation** | Right SKU per hub, NAT on the firewall subnet, avoid global peering for chatty flows | Firewall, gateway and data processing are the big line items |
| **Operational Excellence** | IP plan as code, hub and spokes vended by pipeline, effective-route checks in runbooks | Networks drift fastest when built by hand |
| **Performance Efficiency** | FastPath, SNAT sizing, subnet sizing for peak | Bottlenecks hide in gateways and port pools |

Every connectivity option is a trade between cost and resilience, and it helps to see them on one chart. The positions are illustrative, not measured.

```mermaid
quadrantChart
  title Hybrid connectivity options, illustrative
  x-axis Lower cost --> Higher cost
  y-axis Lower resilience --> Higher resilience
  quadrant-1 Enterprise grade
  quadrant-2 Smart value
  quadrant-3 Labs and small sites
  quadrant-4 Expensive but fragile
  Single VPN tunnel: [0.1, 0.15]
  Active-active VPN with BGP: [0.25, 0.45]
  One ER circuit: [0.55, 0.45]
  ER Metro circuit: [0.62, 0.62]
  ER plus VPN backup: [0.65, 0.72]
  Two ER circuits: [0.85, 0.85]
  Two ER circuits plus VPN: [0.92, 0.93]
```

## AZ-305 decision matrix

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Spokes must communicate, and all traffic between them must be inspected" | Hub-and-spoke with Azure Firewall and UDRs in each spoke | Peering is non-transitive. Direct spoke peering bypasses inspection. |
| "Many regions and branches, any-to-any, minimal routing management" | Virtual WAN with secured hubs and routing intent | Customer-managed hubs need hand-built inter-hub routing and UDRs |
| "Two VNets in one region need to talk" | One VNet peering | Virtual WAN or a hub firewall is cost and complexity with no benefit |
| "Predictable latency, no public internet, high bandwidth to on-premises" | ExpressRoute private peering | A VPN rides the internet, with variable latency and gateway throughput caps |
| "Cheapest secure link for a small office or dev environment" | Site-to-Site VPN, active-active with BGP | ExpressRoute has port costs, provider lead times and needs more than the requirement |
| "Hybrid link must survive a circuit failure, cost-sensitive" | ExpressRoute with a Site-to-Site VPN backup | A single circuit has no path when the provider or peering location fails |
| "Hybrid link must survive a peering-location outage at full bandwidth" | Two ExpressRoute circuits in different peering locations | A VPN backup can't carry full production throughput |
| "Survive the loss of one edge site with one circuit" | ExpressRoute Metro, where available | A standard circuit lands in one peering location |
| "Two datacentres must talk through Microsoft's backbone" | ExpressRoute Global Reach | Without it, on-premises sites need their own WAN or must hairpin through a VNet NVA |
| "Gateway is a throughput bottleneck for VM traffic over ExpressRoute" | FastPath on a supported gateway SKU | Bigger gateways help but still sit in the data path. For private endpoints, FastPath needs ExpressRoute Direct. |
| "Inspect TLS and detect intrusions on egress" | Azure Firewall Premium | Standard has no TLS inspection or signature IDPS. Basic has threat intel in alert mode only. |
| "VMs need fixed outbound IPs for partner allow-lists and many connections" | NAT Gateway, or NAT Gateway on the firewall subnet | Default outbound access is retired for new VNets. Instance public IPs break policy. LB outbound rules exhaust ports. |
| "All internet traffic must exit through on-premises security" | Forced tunnelling, with the firewall management NIC, or Virtual WAN routing intent with a private policy | Without the management NIC the firewall loses its control path. In Virtual WAN, forced tunnel needs routing intent. |
| "Admins need RDP and SSH with no public IPs on VMs" | Azure Bastion in the hub | Public IPs plus NSG allow-lists are an exposed management plane |
| "Segment tiers inside a spoke without managing IP lists" | NSGs with application security groups | IP-based NSG rules break whenever a scale set changes |
| "Central network team must enforce rules spoke owners can't override" | AVNM security admin rules, plus Azure Policy | NSGs are owned by the spoke and can be edited by its Owners |

> **AZ-305 exam tip:** Watch for the words "minimise administrative effort" next to "many branches" or "global". That's the exam steering you to Virtual WAN. "Full control over routing" or "a third-party NVA in a spoke" steers you to customer-managed hub-and-spoke.

## Infrastructure as code

Everything below is a parameterised module that the platform pipeline deploys into the Connectivity subscription (hub) and into each landing-zone subscription (spokes). **Shape only — check the current API version** and property names against the Bicep and AzureRM docs before use. The Bicep and Terraform build-out, state handling and pipelines are covered in [Chapter 6](#az-iac).

### Bicep: hub VNet, firewall policy and firewall

```bicep
// hub.bicep: shape only, check the current API version
targetScope = 'resourceGroup'

@description('Hub address space, from the IP plan')
param hubPrefix string = '10.100.0.0/22'
param location string = resourceGroup().location
@allowed([ 'Standard', 'Premium' ])
param firewallTier string = 'Premium'
resource hub 'Microsoft.Network/virtualNetworks@2024-05-01' = {
  name: 'vnet-hub-${location}'
  location: location
  properties: {
    addressSpace: { addressPrefixes: [ hubPrefix ] }
    subnets: [
      { name: 'GatewaySubnet', properties: { addressPrefix: cidrSubnet(hubPrefix, 27, 0) } }
      { name: 'AzureFirewallSubnet', properties: { addressPrefix: cidrSubnet(hubPrefix, 26, 1) } }
      { name: 'AzureFirewallManagementSubnet', properties: { addressPrefix: cidrSubnet(hubPrefix, 26, 2) } }
      { name: 'AzureBastionSubnet', properties: { addressPrefix: cidrSubnet(hubPrefix, 26, 3) } }
    ]
  }
}

resource fwPip 'Microsoft.Network/publicIPAddresses@2024-05-01' = {
  name: 'pip-fw-${location}'
  location: location
  sku: { name: 'Standard' }
  zones: [ '1', '2', '3' ]
  properties: { publicIPAllocationMethod: 'Static' }
}

resource fwPolicy 'Microsoft.Network/firewallPolicies@2024-05-01' = {
  name: 'afwp-hub-${location}'
  location: location
  properties: {
    sku: { tier: firewallTier }
    dnsSettings: { enableProxy: true }
    threatIntelMode: 'Deny'
    intrusionDetection: firewallTier == 'Premium' ? { mode: 'Alert' } : null
  }
}

resource rcg 'Microsoft.Network/firewallPolicies/ruleCollectionGroups@2024-05-01' = {
  parent: fwPolicy
  name: 'rcg-platform'
  properties: {
    priority: 200
    ruleCollections: [
      {
        ruleCollectionType: 'FirewallPolicyFilterRuleCollection'
        name: 'net-spoke-to-onprem'
        priority: 210
        action: { type: 'Allow' }
        rules: [
          {
            ruleType: 'NetworkRule'
            name: 'siem-syslog'
            ipProtocols: [ 'TCP' ]
            sourceAddresses: [ '10.110.0.0/20' ]
            destinationAddresses: [ '10.0.12.5' ]
            destinationPorts: [ '514' ]
          }
        ]
      }
      {
        ruleCollectionType: 'FirewallPolicyFilterRuleCollection'
        name: 'app-egress'
        priority: 300
        action: { type: 'Allow' }
        rules: [
          {
            ruleType: 'ApplicationRule'
            name: 'os-updates'
            sourceAddresses: [ '10.96.0.0/11' ]
            protocols: [ { protocolType: 'Https', port: 443 } ]
            fqdnTags: [ 'WindowsUpdate' ]
          }
        ]
      }
    ]
  }
}

resource firewall 'Microsoft.Network/azureFirewalls@2024-05-01' = {
  name: 'afw-hub-${location}'
  location: location
  zones: [ '1', '2', '3' ]
  properties: {
    sku: { name: 'AZFW_VNet', tier: firewallTier }
    firewallPolicy: { id: fwPolicy.id }
    ipConfigurations: [
      {
        name: 'ipconfig'
        properties: {
          subnet: { id: '${hub.id}/subnets/AzureFirewallSubnet' }
          publicIPAddress: { id: fwPip.id }
        }
      }
    ]
    // forced tunnelling also needs managementIpConfiguration on AzureFirewallManagementSubnet
  }
  dependsOn: [ rcg ]
}

output hubId string = hub.id
output firewallPrivateIp string = firewall.properties.ipConfigurations[0].properties.privateIPAddress
```

### Bicep: spoke VNet with private subnets, UDR and peering

```bicep
// spoke.bicep: shape only, check the current API version
param spokeName string
param spokePrefix string            // e.g. 10.110.0.0/20, allocated by the IP plan
param hubVnetId string
param firewallPrivateIp string
param onPremPrefixes array
param location string = resourceGroup().location

resource rt 'Microsoft.Network/routeTables@2024-05-01' = {
  name: 'rt-${spokeName}'
  location: location
  properties: {
    disableBgpRoutePropagation: true   // on-premises routes must not bypass the firewall
    routes: concat([
      {
        name: 'default-to-firewall'
        properties: { addressPrefix: '0.0.0.0/0', nextHopType: 'VirtualAppliance', nextHopIpAddress: firewallPrivateIp }
      }
    ], [for (p, i) in onPremPrefixes: {
        name: 'onprem-${i}'
        properties: { addressPrefix: p, nextHopType: 'VirtualAppliance', nextHopIpAddress: firewallPrivateIp }
    }])
  }
}

resource nsg 'Microsoft.Network/networkSecurityGroups@2024-05-01' = {
  name: 'nsg-${spokeName}-app'
  location: location
  properties: {
    securityRules: [
      {
        name: 'deny-vnet-inbound-by-default'
        properties: {
          priority: 4000
          direction: 'Inbound'
          access: 'Deny'
          protocol: '*'
          sourceAddressPrefix: 'VirtualNetwork'
          sourcePortRange: '*'
          destinationAddressPrefix: '*'
          destinationPortRange: '*'
        }
      }
    ]
  }
}

resource spoke 'Microsoft.Network/virtualNetworks@2024-05-01' = {
  name: 'vnet-${spokeName}'
  location: location
  properties: {
    addressSpace: { addressPrefixes: [ spokePrefix ] }
    subnets: [
      {
        name: 'snet-app'
        properties: {
          addressPrefix: cidrSubnet(spokePrefix, 24, 0)
          defaultOutboundAccess: false       // private subnet, egress via firewall
          routeTable: { id: rt.id }
          networkSecurityGroup: { id: nsg.id }
        }
      }
      {
        name: 'snet-pe'
        properties: {
          addressPrefix: cidrSubnet(spokePrefix, 24, 4)
          defaultOutboundAccess: false
          privateEndpointNetworkPolicies: 'Enabled'   // NSG and UDR apply to PEs, see Chapter 4
        }
      }
    ]
  }
}

resource toHub 'Microsoft.Network/virtualNetworks/virtualNetworkPeerings@2024-05-01' = {
  parent: spoke
  name: 'peer-to-hub'
  properties: {
    remoteVirtualNetwork: { id: hubVnetId }
    allowVirtualNetworkAccess: true
    allowForwardedTraffic: true       // traffic forwarded by the hub firewall
    useRemoteGateways: true           // reach Leeds through the hub gateways
  }
}
// The hub-side half (allowGatewayTransit: true) is deployed by the platform pipeline
// with rights on the Connectivity subscription, never by the spoke owner.
```

> **Watch out!** `useRemoteGateways: true` fails if the hub has no gateway yet, and the hub half must set `allowGatewayTransit: true`. Deploy the hub gateway first, or flip the flag in a second pass.

**Edge cases and exceptions:**

- **`cidrSubnet` is index arithmetic, not allocation.** Change the size or the index of one subnet in the hub module and a later subnet can move, which means delete and recreate. Treat the hub's subnet layout as fixed once deployed and append new subnets at the end.
- **Peering halves deployed by two pipelines** can race. If the spoke pipeline runs before the platform pipeline creates the hub half, the peering sits in `Initiated`. Make the spoke deployment wait for, or trigger, the hub half.

> **Mini-challenge:** the `siem-syslog` rule in the hub module allows only `10.110.0.0/20`, RoutePlan prod. WareFlow prod now needs to send syslog to Leeds too. Lalit opens a pull request that adds `10.111.0.0/20` to the rule by hand. What's the better long-term fix?

<details><summary>Answer</summary>

Generate the rule's sources from the IP plan, or reference a firewall **IP group** per product or environment that the vending pipeline maintains. Then a new spoke is added to the right IP groups when it's vended, and the firewall policy doesn't need a hand edit for every workload. Hand-edited rule sources drift, and nobody removes them when a spoke is retired.

</details>

### Terraform: the same hub, spoke, peering and UDR

AzureRM 5.x is the current major, GA since 28 July 2026. It no longer auto-registers resource providers by default, so register `Microsoft.Network` in your subscription-vending step. It also offers opt-in preflight validation during `plan`. Shape only; check the provider docs for exact argument names.

```hcl
# modules/spoke/main.tf: shape only, check the AzureRM 5.x docs
variable "spoke_name"          { type = string }
variable "spoke_prefix"        { type = string }   # from the IP plan
variable "location"            { type = string }
variable "resource_group_name" { type = string }
variable "hub_vnet_id"         { type = string }
variable "hub_vnet_name"       { type = string }
variable "hub_rg_name"         { type = string }
variable "firewall_private_ip" { type = string }
variable "onprem_prefixes"     { type = list(string) }

resource "azurerm_virtual_network" "spoke" {
  name                = "vnet-${var.spoke_name}"
  location            = var.location
  resource_group_name = var.resource_group_name
  address_space       = [var.spoke_prefix]
}

resource "azurerm_subnet" "app" {
  name                            = "snet-app"
  resource_group_name             = var.resource_group_name
  virtual_network_name            = azurerm_virtual_network.spoke.name
  address_prefixes                = [cidrsubnet(var.spoke_prefix, 4, 0)]
  default_outbound_access_enabled = false
}

resource "azurerm_route_table" "spoke" {
  name                          = "rt-${var.spoke_name}"
  location                      = var.location
  resource_group_name           = var.resource_group_name
  bgp_route_propagation_enabled = false
}

resource "azurerm_route" "default" {
  name                   = "default-to-firewall"
  resource_group_name    = var.resource_group_name
  route_table_name       = azurerm_route_table.spoke.name
  address_prefix         = "0.0.0.0/0"
  next_hop_type          = "VirtualAppliance"
  next_hop_in_ip_address = var.firewall_private_ip
}

resource "azurerm_route" "onprem" {
  for_each               = toset(var.onprem_prefixes)
  name                   = "onprem-${replace(replace(each.value, ".", "-"), "/", "-")}"
  resource_group_name    = var.resource_group_name
  route_table_name       = azurerm_route_table.spoke.name
  address_prefix         = each.value
  next_hop_type          = "VirtualAppliance"
  next_hop_in_ip_address = var.firewall_private_ip
}

resource "azurerm_subnet_route_table_association" "app" {
  subnet_id      = azurerm_subnet.app.id
  route_table_id = azurerm_route_table.spoke.id
}

resource "azurerm_network_security_group" "app" {
  name                = "nsg-${var.spoke_name}-app"
  location            = var.location
  resource_group_name = var.resource_group_name

  security_rule {
    name                       = "deny-vnet-inbound-by-default"
    priority                   = 4000
    direction                  = "Inbound"
    access                     = "Deny"
    protocol                   = "*"
    source_address_prefix      = "VirtualNetwork"
    source_port_range          = "*"
    destination_address_prefix = "*"
    destination_port_range     = "*"
  }
}

resource "azurerm_subnet_network_security_group_association" "app" {
  subnet_id                 = azurerm_subnet.app.id
  network_security_group_id = azurerm_network_security_group.app.id
}

resource "azurerm_virtual_network_peering" "spoke_to_hub" {
  name                         = "peer-to-hub"
  resource_group_name          = var.resource_group_name
  virtual_network_name         = azurerm_virtual_network.spoke.name
  remote_virtual_network_id    = var.hub_vnet_id
  allow_virtual_network_access = true
  allow_forwarded_traffic      = true
  use_remote_gateways          = true
}

resource "azurerm_virtual_network_peering" "hub_to_spoke" {
  provider                     = azurerm.connectivity   # platform identity only
  name                         = "peer-${var.spoke_name}"
  resource_group_name          = var.hub_rg_name
  virtual_network_name         = var.hub_vnet_name
  remote_virtual_network_id    = azurerm_virtual_network.spoke.id
  allow_virtual_network_access = true
  allow_forwarded_traffic      = true
  allow_gateway_transit        = true
}
```

And the firewall policy in Terraform:

```hcl
# modules/hub/firewall.tf: shape only
resource "azurerm_firewall_policy" "hub" {
  name                     = "afwp-hub-${var.location}"
  resource_group_name      = var.resource_group_name
  location                 = var.location
  sku                      = var.firewall_tier            # "Standard" or "Premium"
  threat_intelligence_mode = "Deny"
  dns { proxy_enabled = true }
}

resource "azurerm_firewall_policy_rule_collection_group" "platform" {
  name               = "rcg-platform"
  firewall_policy_id = azurerm_firewall_policy.hub.id
  priority           = 200

  network_rule_collection {
    name     = "net-spoke-to-onprem"
    priority = 210
    action   = "Allow"
    rule {
      name                  = "siem-syslog"
      protocols             = ["TCP"]
      source_addresses      = ["10.110.0.0/20"]
      destination_addresses = ["10.0.12.5"]
      destination_ports     = ["514"]
    }
  }
}

resource "azurerm_firewall" "hub" {
  name                = "afw-hub-${var.location}"
  location            = var.location
  resource_group_name = var.resource_group_name
  sku_name            = "AZFW_VNet"
  sku_tier            = var.firewall_tier
  firewall_policy_id  = azurerm_firewall_policy.hub.id
  zones               = ["1", "2", "3"]

  ip_configuration {
    name                 = "ipconfig"
    subnet_id            = azurerm_subnet.firewall.id
    public_ip_address_id = azurerm_public_ip.firewall.id
  }
}
```

### az CLI: read the effective routes

The diagram is what you intended. The **effective routes** are what the host actually does. Every routing ticket starts here.

```bash
# What routes does this NIC really have? Look for the source column: Default, User, VirtualNetworkGateway
az network nic show-effective-route-table \
  --resource-group rg-routeplan-prod \
  --name nic-route-planner-01 \
  --output table

# Which NSG rules actually apply, merged from subnet and NIC
az network nic list-effective-nsg \
  --resource-group rg-routeplan-prod \
  --name nic-route-planner-01

# Ask Network Watcher: from this VM, to this IP, what is the next hop?
az network watcher show-next-hop \
  --resource-group rg-routeplan-prod \
  --vm vm-route-planner-01 \
  --source-ip 10.110.0.10 \
  --dest-ip 10.0.12.5

# Is every peering connected and allowing forwarded traffic?
az network vnet peering list \
  --resource-group rg-routeplan-prod \
  --vnet-name vnet-routeplan-prod \
  --query "[].{name:name, state:peeringState, sync:peeringSyncLevel, fwd:allowForwardedTraffic, remoteGw:useRemoteGateways}" \
  --output table

# Is the subnet private? Is a route table attached?
az network vnet subnet show \
  --resource-group rg-routeplan-prod \
  --vnet-name vnet-routeplan-prod \
  --name snet-app \
  --query "{private:defaultOutboundAccess, rt:routeTable.id, nsg:networkSecurityGroup.id}"

# What has the ExpressRoute or VPN gateway learned from Leeds?
az network vnet-gateway list-learned-routes \
  --resource-group rg-connectivity-uks \
  --name vpng-hub-uks \
  --output table
```

> **Try this yourself:** Run `show-effective-route-table` on a spoke NIC before and after you set `disableBgpRoutePropagation` on its route table. Watch the `VirtualNetworkGateway` routes for the Leeds prefixes disappear and your `User` routes take over. That single flag decides whether on-premises traffic is inspected.

### Guardrails checklist

- [ ] One Azure supernet that never overlaps on-premises, carved into hub and per-region product blocks, recorded in a version-controlled IP plan that the pipeline reads.
- [ ] No VNet uses the portal default `10.0.0.0/16`. A policy denies address spaces outside the allocated pool.
- [ ] Subnets sized for peak, including private endpoints, surge instances and the five reserved addresses.
- [ ] Hub VNet, gateways and firewall live in the Connectivity subscription. Spoke owners can't edit the hub or its peerings.
- [ ] Every spoke subnet has a route table with `0.0.0.0/0` and on-premises prefixes pointing to the firewall, and gateway route propagation disabled.
- [ ] `GatewaySubnet` has a route table sending spoke prefixes to the firewall, and never `0.0.0.0/0`.
- [ ] Peerings: spoke side allows forwarded traffic, hub side allows gateway transit, and both report `Connected` and `FullyInSync`.
- [ ] All new subnets are private. Egress is explicit through the firewall, NAT Gateway or both.
- [ ] Firewall SKU matches requirements. Premium only where TLS inspection or IDPS is required. DNS proxy enabled.
- [ ] No public IPs on VMs. Bastion in the hub. Management ports denied from `Internet` by policy.
- [ ] NSGs on every subnet, with an explicit deny of `VirtualNetwork` inbound below the allowed flows. ASGs instead of IP lists.
- [ ] VPN gateways active-active, zone-redundant and using BGP. ExpressRoute preferred on both sides, and failover drilled quarterly.
- [ ] VNet flow logs and firewall logs flow to the central Log Analytics workspace.
- [ ] Virtual WAN graduation triggers written in an ADR.

## War stories

> **War story:** *The firewall that inspected nothing.* An organisation deployed Azure Firewall Premium in its hub and told the auditors that all east-west traffic was inspected. Six months later, a pen tester moved laterally from a dev spoke to a production spoke without a single firewall log line. The spokes had been directly peered "temporarily" during a migration, and those peerings gave the spokes system routes more specific than the `0.0.0.0/0` UDR. The firewall was never on the path. **Lesson:** inspection is a property of the effective routes, not of the diagram. Add a policy that audits spoke-to-spoke peerings, and put an effective-route check in your compliance evidence.

> **War story:** *The Monday that renumbering didn't fix.* A retailer discovered its new Azure region used the same `/16` as a newly acquired company's datacentre. It tried to "fix" the overlap with an NVA doing NAT between the two. It worked for web traffic and broke everything that embedded IPs: Active Directory replication, some licence servers and an FTP-based EDI feed. Months later it renumbered anyway. **Lesson:** overlapping address space is a rebuild, not a configuration change. Allocate ranges as if every network will one day be connected, because after an acquisition it will be.

> **War story:** *AetherCorp's backup that took down the EDI feed.* Back to Tuesday 02:10. The post-incident review found three causes. The VPN gateway was single-instance and undersized. The backup job had no bandwidth cap. And no one had ever tested what happened when the tunnel saturated. The fix wasn't only ExpressRoute. It was also a bandwidth cap, QoS on the Leeds edge, an active-active VPN kept as backup and a quarterly failover drill. Payal added "network path saturation" to the backup runbook. The incident became the first DR drill scenario in [Chapter 7](#az-bcdr).

## Interview corner

**Q1. Spoke A and spoke B are both peered to a hub. Why can't they talk, and what are your options?**
Peering is non-transitive: each spoke only gets a system route for the hub's prefix, not the other spoke's. The options are routing through a forwarding device in the hub (Azure Firewall or an NVA, with UDRs in both spokes and "allow forwarded traffic" on the peerings), peering the spokes directly, using an AVNM connected group, or moving to Virtual WAN, where hub routing is transitive. In an enterprise, the default is the firewall, because you get inspection and logs. More in [Interview bank tier 1](#az-interview-tier1).

**Q2. You added a `0.0.0.0/0` UDR to the firewall, but traffic to on-premises still bypasses it. Why?**
Route selection is longest prefix first. The spoke is learning on-premises prefixes over BGP from the hub gateway, and they're more specific than `/0`. Disable gateway route propagation on the spoke route table, or add explicit UDRs for the on-premises prefixes. Then fix the return path with a `GatewaySubnet` route table that sends spoke prefixes to the firewall, otherwise the stateful firewall drops asymmetric replies. See [Interview bank tier 2](#az-interview-tier2).

**Q3. When would you choose Virtual WAN over a customer-managed hub-and-spoke?**
When there are many regions or branches, SD-WAN, or a large Point-to-Site user base, and you want Microsoft-managed any-to-any routing, ideally with secured hubs and routing intent. Not for a handful of VNets in one or two regions, or when you need routing control that routing intent doesn't allow, such as static routes to VNet connections in the default route table.

**Q4. Design resilient hybrid connectivity for a datacentre with a cost constraint.**
ExpressRoute private peering as primary, on a zone-redundant gateway, with an active-active, zone-redundant Site-to-Site VPN as backup. Both sides use BGP: Azure prefers ExpressRoute for equal prefixes, and on-premises sets local preference or prepends to match. Size the VPN to carry the critical subset, cap bulk jobs, and drill the failover. Upgrade to a Metro circuit or a second circuit in another peering location when the business case justifies it. See [Interview bank tier 3](#az-interview-tier3).

**Q5. A service gets intermittent outbound timeouts at peak, but CPU and bandwidth are fine. What do you check?**
SNAT port exhaustion. Check the NAT Gateway or firewall SNAT metrics. Fix the client first with connection pooling, then add public IPs or a prefix, or put a NAT Gateway on the firewall subnet. Remember that new subnets are private since default outbound access was retired, so confirm which egress path the workload actually uses.

## Check your understanding

1. How many usable addresses does a `/26` subnet give you in Azure?

<details><summary>Answer</summary>

59. A `/26` has 64 addresses and Azure reserves five.

</details>

2. Spoke A and spoke B are both peered to the hub, and the hub has no firewall yet. Can A reach B?

<details><summary>Answer</summary>

No. Peering is non-transitive, and nothing in the hub forwards traffic. You need a forwarding hop with UDRs, a direct peering, AVNM or Virtual WAN.

</details>

3. A spoke has a `0.0.0.0/0` UDR to the firewall and gateway route propagation **enabled**. Where does traffic to Leeds go?

<details><summary>Answer</summary>

Straight to the gateway, skipping the firewall, because the BGP-learned Leeds prefixes are more specific than `/0`.

</details>

4. Someone recreates an old subnet from code in 2026, and its VMs lose internet access. What changed?

<details><summary>Answer</summary>

The recreated subnet is private by default, because default outbound access was retired for new subnets on 31 March 2026. Give it explicit egress through the firewall or a NAT Gateway.

</details>

5. You need TLS inspection and IDPS on egress. Which Azure Firewall SKU?

<details><summary>Answer</summary>

Premium. Standard has no TLS inspection or signature IDPS, and Basic's threat intelligence only alerts.

</details>

6. AetherCorp's ExpressRoute circuit fails. Azure fails over to the VPN, but sessions keep dropping. What's the first thing you check?

<details><summary>Answer</summary>

Whether Leeds also prefers ExpressRoute and fails over symmetrically. If Leeds keeps sending replies over a different path, the stateful firewall drops them. Then check the VPN isn't saturated by bulk traffic.

</details>

## Key takeaways

- **The IP plan is the one decision you can't undo.** One Azure supernet, carved by an IPAM plan into hub, region and product blocks, never overlapping Leeds or anything you might ever connect. Remember the five reserved addresses per subnet.
- **Peering is non-transitive.** Spoke-to-spoke and on-premises-to-spoke traffic needs a forwarding hop, AVNM or Virtual WAN.
- **Routes win by longest prefix first, then source.** A `0.0.0.0/0` UDR doesn't catch BGP-learned on-premises routes. Disable propagation in spokes and fix the `GatewaySubnet` return path.
- **Pick the firewall SKU by requirement.** Basic for small, Standard for most hubs, Premium for TLS inspection and IDPS.
- **Egress is explicit now.** Default outbound access was retired on 31 March 2026, and new subnets are private. Use the firewall and NAT Gateway, and watch SNAT ports.
- **ExpressRoute plus a VPN backup is the pragmatic hybrid baseline.** Make BGP preferences symmetric, size the backup and drill it.
- **Graduate to Virtual WAN by triggers, not fashion.** Know the routing intent rules before you switch.
- **Next:** the network now routes correctly, but in month 3 Lalit's private endpoint shows that DNS doesn't follow routing. That's [Chapter 4](#az-private-endpoints-dns).

## Sources

- Microsoft Learn, Hub-spoke network topology in Azure (Azure Architecture Center): https://learn.microsoft.com/azure/architecture/networking/architecture/hub-spoke
- Microsoft Learn, Cloud Adoption Framework, network topology and connectivity for Azure landing zones: https://learn.microsoft.com/azure/cloud-adoption-framework/ready/landing-zone/design-area/network-topology-and-connectivity
- Microsoft Learn, Plan virtual networks and IP addressing: https://learn.microsoft.com/azure/virtual-network/virtual-network-vnet-plan-design-arm
- Microsoft Learn, Virtual network peering: https://learn.microsoft.com/azure/virtual-network/virtual-network-peering-overview
- Microsoft Learn, Virtual network traffic routing: https://learn.microsoft.com/azure/virtual-network/virtual-networks-udr-overview
- Microsoft Learn, Choose the right Azure Firewall SKU: https://learn.microsoft.com/azure/firewall/choose-firewall-sku
- Microsoft Learn, Azure Firewall performance: https://learn.microsoft.com/azure/firewall/firewall-performance
- Microsoft Learn, Default outbound access in Azure: https://learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access
- Microsoft Learn, Upgrade a Basic public IP address: https://learn.microsoft.com/azure/virtual-network/ip-services/public-ip-basic-upgrade-guidance
- Microsoft Learn, Azure NAT Gateway: https://learn.microsoft.com/azure/nat-gateway/
- Microsoft Learn, Azure Bastion: https://learn.microsoft.com/azure/bastion/
- Microsoft Learn, Network security groups: https://learn.microsoft.com/azure/virtual-network/network-security-groups-overview
- Microsoft Learn, ExpressRoute FastPath: https://learn.microsoft.com/azure/expressroute/about-fastpath
- Microsoft Tech Community, ExpressRoute Metro is now generally available: https://techcommunity.microsoft.com/blog/azurenetworkingblog/expressroute-metro-is-now-generally-available/4260217
- Microsoft Learn, ExpressRoute documentation (peerings, Global Reach, resiliency): https://learn.microsoft.com/azure/expressroute/
- Microsoft Learn, VPN Gateway documentation: https://learn.microsoft.com/azure/vpn-gateway/
- Microsoft Learn, Virtual WAN routing intent and routing policies: https://learn.microsoft.com/azure/virtual-wan/how-to-routing-policies
- Microsoft Learn, Azure Policy effects: https://learn.microsoft.com/azure/governance/policy/concepts/effect-basics
- Microsoft Learn, Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- Microsoft Learn, AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
- HashiCorp, Terraform AzureRM provider 5.0 now generally available: https://www.hashicorp.com/blog/terraform-azurerm-provider-50-now-generally-available
- Microsoft, Azure bandwidth pricing: https://azure.microsoft.com/pricing/details/data-transfers/
