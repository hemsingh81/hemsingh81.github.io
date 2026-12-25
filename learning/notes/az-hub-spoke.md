---
title: Chapter 3 · Hub-and-spoke, VNet peering, Virtual WAN and hybrid connectivity
track: Azure Infrastructure
date: 2026-12-02
summary: How AetherCorp fixed exhausted and overlapping address space, a "transitive" peering that never was and a VPN that dropped every backup window, by planning IP space properly, building a firewalled hub-and-spoke with explicit routes and egress, and putting ExpressRoute in front of a VPN backup.
---

A developer draws three boxes and joins them with two lines. Everybody nods, because the picture is clear. And still, the first box can't send one word to the third. After this chapter, you can say where a packet really goes and build one central **hub** for many networks. You can also plan addresses that you never have to renumber.

## Learning objectives

After reading this page, you'll be able to:

- Plan an IP address range that won't overlap with your own datacentre
- Explain why peering doesn't pass traffic on to a third network
- Predict which route a packet will take
- Compare hub-and-spoke with Virtual WAN, and VPN with ExpressRoute

## In short

An Azure virtual network (VNet) is not a cable. It is a **set of rules** that Azure's software-defined network enforces on every physical server where your VMs run. Once you see it this way, most network surprises make sense.

Three ideas carry everything else:

1. **Plan the address space before you build anything.** Reserve one large Azure address range (a supernet) that never overlaps on-premises (your own buildings). Split it into hub, region and product blocks with an IP address management (IPAM) plan. Remember that Azure keeps five addresses in every subnet. Overlap with on-premises is the one mistake you cannot fix without rebuilding.
2. **Peering is a direct, non-transitive link.** Peering joins two VNets. Non-transitive means it does not pass traffic on to a third one. Spoke A is peered to the hub, and spoke B is peered to the hub. This does *not* mean A can reach B. Traffic between spokes only flows if something forwards it, usually **Azure Firewall** in the hub, using **user-defined routes** (UDRs, your own route rules). Read the *effective routes*, not the diagram.
3. **Hybrid connectivity (on-premises to cloud) is a decision about surviving failures, not about speed.** A Site-to-Site VPN goes over the internet. ExpressRoute is a private line. Most companies use ExpressRoute first and keep a VPN as backup. BGP (the protocol that shares routes) decides which one carries the traffic.

Some supporting parts complete the picture:

- **NAT Gateway** for a known outbound IP, now that default outbound access has ended for new VNets;
- **Bastion**, so no VM needs a public IP;
- **NSGs and ASGs** (subnet and role-based traffic rules) for fine-grained separation;
- **Virtual WAN**, for when you want Microsoft to run the hub for you.

This chapter is the *how*. The *why*, meaning the governance and cost reasons for a central network team, is in the Enterprise Architecture track's [governance](#ea-governance) and [FinOps](#ea-finops) chapters.

## Words you need

| Word | Simple meaning |
|---|---|
| VNet | Your private network in Azure |
| Subnet | A smaller part of a VNet |
| CIDR | A way to write an address range, such as `10.0.0.0/16` |
| Supernet | One large range that holds many smaller ranges |
| Peering | A direct link between two VNets |
| Hub and spoke | One central network with workload networks linked to it |
| Route | A rule saying where to send a packet next (next hop) |
| UDR | A route that you write yourself |
| Firewall | A checkpoint that allows or blocks traffic |
| Egress | Traffic going out, for example to the internet |
| SNAT | Changing a private source address to a public one on the way out |
| ExpressRoute | A private line from your network to Microsoft |
| BGP | The protocol routers use to tell each other which addresses they can reach |
| NVA | A network appliance (such as a firewall) running as a VM |

## The outage or audit blocker

Four things fail in one week. Nobody was careless in that week. Small choices from the early months, which looked harmless then, show their price now.

AetherCorp got through month 1. After the deleted resource group in [Chapter 2](#az-governance-policy), Manoj's platform team now has a management-group tree and a Connectivity subscription. So far that subscription is empty.

The workloads are still in VNets that teams created in the early months with no rules. Whoever needed a VNet made one, with whatever the portal suggested.

In month 2, the network problems from that time appear.

### Tuesday, 02:10: the VPN that dropped during the backup window

Kiran's pager rings at 02:10. The alert says "Leeds backup copy: no progress for 15 minutes". Half awake, she opens the monitoring dashboard on her phone. The graph looks like a saw: tunnel up, tunnel down, tunnel up.

A nightly job copies the Leeds file-server backups into an Azure storage account. It has stopped. So has everything else that goes through the Site-to-Site VPN (an encrypted tunnel over the internet):

- warehouse scanners in Leeds cannot reach the shipment-tracking API in Azure;
- the nightly EDI feeds (business data files) to two retail customers are waiting in a queue.

Ritu, the network engineer, logs in from home. The VPN gateway's tunnel keeps dropping: up for four minutes, down for two. The gateway is a single instance of the cheapest tier.

Someone chose it in week 1 because it was the cheapest option on the page. The backup job sends as much data as it can into one tunnel. The gateway is full.

The tunnel check (dead-peer detection) gives up, and the tunnel reconnects. This repeats until the backup window ends at 05:00.

> **Watch out!** A Site-to-Site VPN shares an internet path and a gateway with everything else. A bulk job with no speed limit can leave nothing for user traffic. A single-instance gateway has no second tunnel to use instead. "The VPN is down" often means "the VPN is full".

### Wednesday, 11:30: the subnet with no addresses left

At 11:30 a release of the route-planning service fails. The deployment pipeline tried to add four more instances to a VM scale set (a group of identical VMs). Azure refused, because the subnet has no free addresses.

The subnet is a `/27`. A developer chose it in week 2. They thought 32 addresses were plenty for "about ten VMs". It had twenty-seven usable addresses, because Azure reserves five. These are used by:

- the scale set;
- a load balancer front end;
- two private endpoints that Rahul added for a test;
- the extra instances that a rolling upgrade needs.

Changing the size of a subnet that has resources in it is hard at best. Often it is impossible without moving them. The VNet around it is the original `10.0.0.0/16` where everything was built. It is 94% used by small, scattered subnets. There is no large free block to grow into.

### Thursday, 15:00: "but it's peered"

Teams that found no space in the main VNet started creating their own. On Thursday a developer opens a ticket. The new analytics VNet cannot reach the SQL Server VMs in the old WareFlow VNet.

Both are peered to a small "shared" VNet that holds two domain controllers. The developer's diagram shows three boxes joined by lines, and they think of the lines as wires.

"The traffic goes through the middle," the developer says. "Like a train journey. You change at the shared network and go on."

"And who drives the second train?" Ritu asks.

She draws it again, with lines only where peerings really exist. There is no peering between analytics and WareFlow. **VNet peering is not transitive.** Nothing in the shared VNet forwards packets, so the packets have nowhere to go.

### Friday, 09:40: the overlap with Leeds

The Friday problem is the worst, because no patch can fix it. Sanjay, the security architect, wants the Leeds SIEM collectors (security log servers) to pull logs from Azure VMs. Ritu adds the route, and half the Leeds finance team loses access to the ERP system.

Six years ago the portal suggested `10.0.0.0/16` for the first VNet, and nobody changed it. Leeds mostly uses `172.16.0.0/16`. "Mostly" is the problem.

A few old network segments from a company they bought still use `10.0.0.0/16` addresses. These include the finance ERP on `10.0.40.0/24` and the SIEM collectors on `10.0.12.0/24`. Two subnets in the main VNet use exactly those ranges.

Now routes for the same addresses exist on both sides of the VPN. Routers then pick the most exact route (longest prefix), not the one you meant. So some Leeds traffic goes to Azure.

"Then we add a better route," says Sanjay.

"There isn't one," says Ritu. "Two networks are both called `10.0.40.0/24`. No route can reach both copies from everywhere."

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

You are AetherCorp's new principal Azure architect. Sandeep, the CIO, asks you for one page by Monday. You write four lines:

1. **We have no IP plan.** People guessed the size of every VNet, and two subnets in the main VNet clash with Leeds. The fix is new VNets and migrations, not edits.
2. **We have no hub.** Shared services sit in a VNet that cannot forward traffic. So "peered to shared" does nothing for spoke-to-spoke traffic, inspection or hybrid routing.
3. **We have no design for outbound traffic or inspection.** VMs reach the internet through Azure's default. Nothing checks traffic between workloads or to Leeds.
4. **Our link to on-premises is a single point of failure.** One tunnel, one small gateway, no traffic priority (QoS) and no backup path.

The rest of this chapter turns these four lines into a design and the code that builds it.

> **Mini-challenge:** Sandeep asks which of the four problems you can fix with settings this week, and which need a rebuild. Sort them.

<details><summary>Answer</summary>

**This week, with settings:**

- the backup filling the VPN (limit its speed and run it off-peak);
- the "peered but unreachable" ticket (a temporary direct peering, with a note to replace it with the firewall route).

**Rebuild:**

- the overlap with Leeds (new VNets from a plan with no overlap, then migrate);
- the full main VNet (new spokes with the right size);
- the missing hub.

A proper fix for the single point of failure (ExpressRoute plus an active-active VPN) is a project, not a setting.

</details>

## How Azure does it under the hood

Every failure of that week has its reason in here. Addresses come early, because they're the part that you can't correct later.

### The VNet is a policy, not a wire

**In plain English:** a VNet is a set of rules about which addresses may talk to which. Azure stores these rules and enforces them on every server where your VMs run. You have no physical network to plug into.

Think of a large international post office. A letter does not travel along a cable from your house to your friend's house. It goes into a sorting system. The system reads the address, applies the rules for that route and passes the letter on. Your "street" is a label the sorting office understands.

But a real post office returns a letter that it cannot deliver. Azure drops a packet with no route silently, with no "address unknown" note.

An Azure VNet works the same way. When you create one, you do not set up switches. You write settings into Azure's **control plane** (Azure Resource Manager and the network resource provider).

It then programs the **data plane**: a virtual switch and filter on every physical server where your VMs run. When a VM sends a packet, the server's virtual switch:

- looks up the destination in the VM's **effective route table** (system routes, plus BGP routes, plus your UDRs);
- applies the **NSG** (network security group) rules for the NIC (network card) and subnet;
- wraps the packet and sends it over the physical network to the server that owns the destination, or to the next hop you chose.

Four results follow. Each one appears again later in this chapter:

| Consequence | What it means in practice |
|---|---|
| There is no broadcast network to listen on | ARP and broadcast are imitated. Protocols that depend on layer-2 tricks, such as some cluster heartbeats, need special support. |
| The sending server decides the route | The next hop is chosen where the packet leaves. It is easy to create routes that differ each way (asymmetric), and very hard to see them. |
| "Connected" means "a route exists" | Peering, gateways and UDRs are only *route entries*. With no route, the packet is dropped silently. |
| Control-plane changes are quick but not instant | A new UDR or peering reaches all servers in seconds to about a minute. Do not check a routing change in the same second you made it. |

> **Aha!** The sender decides the route. So an NVA or firewall only "sees" traffic that some route sends to it. A firewall in the hub with no UDRs pointing at it costs a lot and does nothing.

Azure also gives every VNet a few special addresses that are not yours:

- **168.63.129.16** is the platform's virtual public IP. It provides Azure's DNS, DHCP (automatic IP setup) and the source of health checks. Never block it with an NSG unless you know exactly why. [Chapter 4](#az-private-endpoints-dns) depends on it a lot.
- **169.254.169.254** is the Instance Metadata Service (information about the VM). Only the VM itself can reach it.

> **Boundary check:** the software-defined model gives speed and isolation, not a normal LAN. Some things need broadcast, multicast or layer-2 neighbours, such as some cluster heartbeats and old licence servers. Find a supported alternative or redesign them before you move.

**Edge cases and exceptions:**

- **An NSG that blocks 168.63.129.16** breaks Azure DNS, DHCP renewal and load-balancer health checks at once. It looks like three separate outages. If someone writes a "deny all outbound" rule, first check the effective rules for this address.
- **A new change is not live yet.** Route and peering changes take seconds to about a minute to reach every server. Wait, then read the effective routes. Do not add a second change on top of the first.
- **An IP address does not identify a VM.** A stopped (deallocated) VM can come back with a different dynamic private IP. Anything that filters by IP (Leeds rules, SaaS allow-lists) needs a fixed IP, or better, names and tags.

### CIDR planning and IPAM: the decision you can't undo

You can add address space to a VNet, and you can resize an *empty* subnet. You cannot route between two networks that overlap. You cannot shrink a busy subnet. So the IP plan is the most important hour of network work you will ever do.

**The everyday analogy:** numbering the houses in a new town. If two streets have the same name and number, the post cannot reach either one reliably. You can add new streets later. But once families live in the houses, you cannot renumber them unless everyone moves. Also leave gaps between numbers, because someone will always want to build an extension.

**Rule 1: Azure keeps five addresses in every subnet.** In `10.100.0.64/26`:

| Address | Reserved for |
|---|---|
| `10.100.0.64` | Network address |
| `10.100.0.65` | Default gateway |
| `10.100.0.66` and `10.100.0.67` | Azure DNS mapping |
| `10.100.0.127` | Broadcast |

This leaves 59 usable addresses, and the first one you get is `.68`. A `/29` is the smallest normal subnet and leaves only three. Check the current docs for exceptions, but plan on five.

**Rule 2: some subnets have fixed names and minimum sizes.** Azure looks for these exact names:

| Subnet name | Used by | Size to plan (check current limits) |
|---|---|---|
| `GatewaySubnet` | VPN Gateway and ExpressRoute gateway | `/27`. Larger if both run together and you expect growth |
| `AzureFirewallSubnet` | Azure Firewall | `/26` |
| `AzureFirewallManagementSubnet` | Firewall management network card, needed for forced tunnelling and the Basic SKU | `/26` |
| `AzureBastionSubnet` | Azure Bastion | `/26` or larger |
| `RouteServerSubnet` | Azure Route Server | `/26` or `/27`, check current docs |
| Resolver inbound and outbound | DNS Private Resolver | Only for this, between `/28` and `/24` |

**Rule 3: platform services use addresses you did not plan for.** Every private endpoint takes an IP. AKS with a flat network model takes an IP for every pod (container group). App Service and Functions VNet integration need a delegated subnet (given to that service).

Rolling upgrades need spare capacity. For example, ten instances that are replaced by ten new ones need twenty addresses for a short time. Size for the busiest time, not the normal time.

**Rule 4: never overlap with anything you might ever route to.** That includes Leeds, the sales offices, partner networks over VPN, other clouds and every future Azure region.

Ritu and you build the plan as a tree. That is all IPAM really is:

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

The real allocation:

| Block | CIDR | Notes |
|---|---|---|
| Azure supernet | `10.96.0.0/11` | Never used on-premises. Leeds keeps `172.16.0.0/16` and its old `10.0.0.0/16` segments. |
| Hubs | `10.100.0.0/16` | UK South hub `10.100.0.0/22`, UK West hub `10.100.4.0/22`, West Europe hub `10.100.8.0/22`. |
| UK South products | `10.110.0.0/16` to `10.119.0.0/16` | One `/16` per product: RoutePlan `10.110.0.0/16`, WareFlow `10.111.0.0/16`, ShopFloor `10.112.0.0/16`. |
| UK South spokes | One `/20` per environment | RoutePlan prod `10.110.0.0/20`, RoutePlan test `10.110.16.0/20`, WareFlow prod `10.111.0.0/20`. AKS spokes may take a `/19`. |
| UK West products | `10.120.0.0/14` | DR (disaster recovery) copies of the product blocks, see [Chapter 7](#az-bcdr). |
| West Europe products | `10.124.0.0/14` | EU customers, see [Chapter 5](#az-load-balancing). |
| Spare | Everything else in `10.96.0.0/11` | For future regions and bought companies. Not allocated. |

> **AZ-305 exam tip:** A question may mention "future connectivity to on-premises" and an existing on-premises range. The right answer always includes address space that does not overlap. Peering and gateways need this. Peering has no NAT (address translation).

**A worked example: sizing the RoutePlan prod spoke.** The plan gives RoutePlan prod `10.110.0.0/20`, which is 4,096 addresses. Ritu lays it out for the busiest time, not for today:

| Subnet | CIDR | Usable | What it holds at peak |
|---|---|---|---|
| `snet-app` | `10.110.0.0/24` | 251 | Scale set at 40 instances plus 40 extra during upgrades, internal load balancer |
| `snet-data` | `10.110.1.0/24` | 251 | SQL VMs and their listeners |
| `snet-pe` | `10.110.4.0/24` | 251 | One IP per private endpoint: storage, Key Vault, SQL, Service Bus and future ones |
| Spare | `10.110.8.0/21` | Not allocated | An AKS cluster, App Service integration, or room to grow |

Compare this with Wednesday's `/27`: 27 usable addresses for a scale set, a load balancer, two private endpoints and extra capacity. The new plan wastes addresses on purpose. `10.96.0.0/11` has more than two million of them, and running out means a migration.

> **Boundary check:** IPAM only prevents overlap between networks that it knows about. A partner VPN, a supplier's network or a company you buy later can still clash. Reserve the supernet with the whole company's network team, not only the cloud team. Write down which ranges partners use.

**Edge cases and exceptions:**

- **Adding address space to a peered VNet** is allowed. But then the peering needs to sync again, and the other side does not see the new range until it does. Check `peeringSyncLevel` after every address change.
- **AKS with a flat network model** gives every pod a VNet IP. A 50-node cluster with 30 pods each uses 1,500 addresses before you count nodes. An overlay network avoids that. AetherCorp's plan assumes overlay unless a team asks for something else.
- **Companies you buy arrive with their own `10.x`.** If their range overlaps the supernet, routing cannot fix it. Connect through a NAT boundary for a while and plan to renumber, as the war story below shows.

Where is the plan *kept*? A spreadsheet is fine on day one and wrong by day ninety. The options, from less to more automation:

- a version-controlled file that the IaC reads, so a spoke can only be deployed with an allocated range;
- **Azure Virtual Network Manager's IP address management** feature, which manages pools and allocations itself. (Check the current docs for its GA status, meaning fully released, and its limits.)
- an existing third-party or on-premises IPAM tool that already manages Leeds, extended to Azure.

AetherCorp starts with the first and plans to move to the second. The key point is that a person can no longer type a CIDR into the portal by hand. Azure Policy from [Chapter 2](#az-governance-policy) enforces this. The platform pipeline creates spokes, and a deny policy blocks VNets with address space outside the allocated pool.

### Hub-and-spoke: the shape

The fix for "we have no hub" is the most common network design on Azure:

- One **hub** VNet per region, in the Connectivity subscription, owned by the platform team.
- Many **spoke** VNets, one per workload or landing zone, each peered only to the hub.

The hub holds the shared, expensive, centrally managed things:

- the **VPN Gateway** and **ExpressRoute** gateway for the link to on-premises;
- **Azure Firewall** to inspect traffic, control outbound traffic and route between spokes;
- **Bastion** for admin access;
- the **DNS Private Resolver**, covered in [Chapter 4](#az-private-endpoints-dns).

Spokes hold workloads and nothing that needs to forward traffic.

**In plain English:** put the shared, expensive and security-sensitive network equipment in one central network. Give every workload its own small network that connects only to the centre.

**The everyday analogy:** a hub airport. Small airports do not fly to every other small airport. They fly to the hub, where passengers change planes and pass one security and passport check. But passengers choose to change at the hub, and packets do not. Without routes that point to the firewall, spokes simply ignore it.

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

> **Aha!** The hub is a boundary for *governance* as well as for the network. The gateways and firewall are in a separate subscription that Ritu's team owns. So a workload team with Owner on its spoke still cannot change how traffic leaves the company. This is the [landing-zone design from Chapter 1](#az-hierarchy-alz) doing network work.

**A worked example: twelve spokes.** AetherCorp plans twelve spokes in UK South by month 6.

| Design | Peerings needed | Inspection and control |
|---|---|---|
| Full mesh (every spoke peered to every other) | 12 × 11 / 2 = 66 peerings, each with its own rules | Nothing inspects the traffic |
| Hub-and-spoke | 12 peerings (24 peering resources, one per side) | One firewall policy, one place to look in an incident, one team that can change it |

> **Boundary check:** every workload depends on the hub. Its firewall speed, gateway capacity and change process now sit in front of everything. If Ritu's team takes two weeks to approve a firewall rule, teams will try to go around the hub. Make firewall rules a pull request with a fast review, not a ticket.

**Edge cases and exceptions:**

- **Spoke to spoke across regions** goes: spoke, hub firewall, global peering between the hubs, the other hub's firewall, the other spoke. Both firewalls need rules, and both hubs need UDRs for the other region's blocks. Plan this once in the IP plan, not per request.
- **The peering limit per VNet** will one day stop a big hub from growing. Before you get close, add a second hub in the region, or move to AVNM (Azure Virtual Network Manager) or Virtual WAN. Check the current limit.
- **Hub maintenance affects everyone.** A firewall policy change that fails to deploy, or a gateway upgrade, affects every spoke. Roll out firewall rules in stages (deployment rings), as Chapter 6 does for code.

### Peering is non-transitive, and that's a feature

A VNet peering is a pair of resources, one in each VNet. It tells each side "you can reach this other address space directly". When both halves are connected, the servers on each side get a system route for the other VNet's addresses, with next hop **VNet peering**.

Traffic goes server to server across Microsoft's own network. There is no gateway, no firewall and no extra step.

Peering does *not* pass on routes that it learned from somewhere else. Spoke A learns the hub's range. It does not learn spoke B's range just because the hub is peered with B.

**In plain English:** a peering joins two networks and only those two. It is a private corridor between two buildings. It is not a door into everything the other building connects to.

**The everyday analogy:** you have the phone numbers of your two neighbours. That does not mean they have each other's numbers. Two people with the same friend are not automatically friends.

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
| Route through the hub firewall | A UDR in each spoke that sends other spokes' ranges, or `0.0.0.0/0`, to the firewall's private IP | The usual choice for companies. You get inspection and logs. |
| Direct peering between the spokes | A mesh of peerings | A few spokes with heavy, trusted traffic between them. The number of links grows as n squared. |
| Azure Virtual Network Manager connected group | AVNM creates direct links between a group of spokes | Many spokes that need fast any-to-any traffic, with security admin rules as guardrails. Check the current docs for limits. |

Peering settings matter more than people expect. Each half has flags:

- **Allow virtual network access**: the basic "yes, route to each other".
- **Allow forwarded traffic**: accept packets that did not start in the peer VNet. The spoke's half must allow this. Otherwise traffic forwarded by the firewall from other spokes and from Leeds does not arrive.
- **Allow gateway transit** (hub side): let the peer use this VNet's VPN or ExpressRoute gateway.
- **Use remote gateways** (spoke side): learn on-premises routes from the hub's gateway and send traffic to on-premises through it.

> **Boundary check:** peering moves packets. It does not decide whether they should move. It never filters, inspects or logs anything, and it will not connect networks whose address spaces overlap. For example, peer a dev spoke directly to production, and the hub firewall doesn't see one packet between them. Every direct peering between spokes is a hole in your inspection. Use policy to find them.

**Edge cases and exceptions:**

- **Peering across subscriptions or tenants** needs rights on both VNets. Across tenants, each side's identity must be allowed on the other. That is why the platform pipeline creates the hub half, not the spoke owner.
- **One half connected and the other missing** shows `Initiated` on one side, and nothing works. Always check that both halves report `Connected`.
- **"Allow forwarded traffic" off on the spoke side** is the classic half-working hub. Spoke to hub works. But anything that the firewall forwards from another spoke or from Leeds is dropped.

> **Watch out!** Peering is charged per GB in each direction. Peering across regions ("global") costs more than inside one region. Transfer between availability zones became free in May 2024, but traffic between regions and out to the internet still costs money. Services in two regions that talk a lot over global peering were one cause of Seema's £180K surprise in [Chapter 8](#az-cost). Check current pricing before you design for large traffic between regions. The Enterprise Architecture track's [architectural cost levers](#ea-finops/h-the-architectural-cost-levers) explains data transfer as a cost you control by design.

### How a packet really flows: system routes, UDRs and effective routes

Every NIC has an **effective route table**. Azure builds it from three sources:

1. **System routes** that Azure creates: the VNet's own range (next hop *Virtual network*), peered ranges (*VNet peering*), `0.0.0.0/0` (*Internet*), and some reserved ranges. These reserved ranges are set to *None*.
2. **BGP routes**, learned from a VPN Gateway, ExpressRoute gateway or Route Server and passed into the subnet. They arrive only if the subnet's route table allows gateway route propagation (passing routes on).
3. **User-defined routes** in a route table that you attach to the subnet.

Azure chooses a route in two steps. Getting the order wrong is the most common routing mistake:

1. **The longest prefix wins first.** A `/24` beats a `/16`, which beats a `/0`, from any source.
2. **Only when prefixes are equal** does the source decide: UDR beats BGP, and BGP beats system route.

So a UDR for `0.0.0.0/0` does *not* override the system route for the VNet's own `/20`. It only catches traffic that no more exact route catches.

**The everyday analogy:** a car navigator with several instructions at once. For example: "anywhere in Britain, take the M1", "anywhere in Leeds, take the A64", and "for this postcode, turn left now". The most exact instruction wins. Only if two are equally exact does it matter who wrote them. But a navigator finds a new way when you miss a turn. A wrongly routed packet is just lost.

**A worked example: one NIC, four destinations.** After AetherCorp's fixes, a VM in RoutePlan prod (`10.110.0.10`) has these effective routes:

| Destination | Longest matching route | Source | Next hop |
|---|---|---|---|
| `10.110.1.5`, SQL in the same spoke | `10.110.0.0/20` | Default | Virtual network (direct) |
| `10.100.1.4`, resolver in the hub | `10.100.0.0/22` | Default | VNet peering (direct, no firewall) |
| `10.0.12.5`, Leeds SIEM | `10.0.0.0/16` | User | Firewall `10.100.0.68` |
| `10.111.0.20`, WareFlow spoke | `0.0.0.0/0` | User | Firewall `10.100.0.68` |

On purpose, two of the four flows never go through the firewall. If the security policy says hub traffic must be inspected too, you add a UDR for the hub's ranges. Write that decision down.

```mermaid
flowchart TD
  P["Packet leaves NIC in Spoke A"] --> Q{"Longest matching prefix?"}
  Q -->|"own VNet /20"| R1["Next hop Virtual network<br/>delivered directly"]
  Q -->|"hub /22 via peering"| R2["Next hop VNet peering<br/>straight to hub"]
  Q -->|"Leeds /16 via BGP"| R3["Next hop gateway<br/>bypasses firewall"]
  Q -->|"only 0.0.0.0/0 matches"| R4["UDR next hop<br/>Azure Firewall 10.100.0.68"]
  R4 --> F["Firewall rules decide<br/>allow, SNAT or deny"]
```

Look at the third branch. Say the spoke uses the hub's gateway, and its route table allows gateway route propagation. Then the BGP routes for `172.16.0.0/16` and `10.0.0.0/16` arrive in the spoke.

They are more exact than your `0.0.0.0/0` UDR. So traffic to Leeds goes **straight to the gateway and skips the firewall**. There are two fixes, and AetherCorp uses both:

- In the spoke route table, **turn off gateway route propagation**. Then on-premises ranges never appear, and `0.0.0.0/0` catches them.
- Add a clear UDR for each on-premises range (`172.16.0.0/16` and `10.0.0.0/16`) with the firewall as next hop. This is a second safety.

Then fix the return path. Traffic from Leeds arrives at the gateway in the hub. The `GatewaySubnet` sees the spoke ranges as directly peered.

So you need a route table on `GatewaySubnet` that sends spoke ranges to the firewall. Without it, Leeds-to-spoke traffic skips the firewall, but spoke-to-Leeds traffic goes through it. This is asymmetric routing (different paths each way).

The stateful firewall (it remembers connections) then drops the return packets, because it never saw the connection start.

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

> **Watch out!** Be careful with route tables on `GatewaySubnet`. Never send `0.0.0.0/0` from it to a firewall, and check the current docs for what is supported there. Use exact spoke ranges only.

The last detail is traffic inside one spoke. Two VMs in the same spoke reach each other through the system route for the VNet, which beats `0.0.0.0/0`. If policy says traffic between the app subnet and data subnet must be inspected, add a UDR for the destination subnet's range.

Point it at the firewall. Usually NSGs are a better tool for this. They come later.

> **Boundary check:** UDRs steer packets. They do not promise that something is waiting at the next hop. If a route points at a firewall IP that moved, or at an appliance that is down, the traffic disappears (black hole). A UDR also cannot override a more exact system route, such as a private endpoint's `/32`. The exception is when your route is at least as broad as the VNet prefix ([Chapter 4](#az-private-endpoints-dns)).

**Edge cases and exceptions:**

- **Everything depends on the firewall's private IP.** If you rebuild the firewall with a different subnet layout, every spoke's UDR points at nothing. Output the IP from the hub module and pass it to the spokes. Never type it in as a fixed value.
- **New on-premises ranges appear silently.** If Leeds starts to advertise `192.168.50.0/24`, spokes with propagation off will not learn it. `0.0.0.0/0` sends it to the firewall, which is what you want. Spokes with propagation on would skip the firewall for it.
- **Asymmetry hides in the return path.** Each time you add a spoke, the `GatewaySubnet` route table needs its range too. Generate that table from the IP plan.

> **Mini-challenge:** Sanjay says: "Our policy says all traffic leaving a spoke is inspected." Using the worked example above, give one flow that proves him wrong. Also give the one-line fix if he really wants it.

<details><summary>Answer</summary>

The VM's DNS query to the resolver at `10.100.1.4` (or any hub address) goes directly over the peering. This is because the hub's `/22` system route beats `0.0.0.0/0`. If inspection is really required, add a UDR for the hub's resolver subnet (or the whole hub range, without the firewall's own subnet).

Use the firewall as next hop. Most teams change the policy words instead: "all traffic leaving a spoke for another spoke, on-premises or the internet".

</details>

> **Try this yourself:** In a lab subscription:
>
> 1. Build a hub and two spokes, and peer them.
> 2. Deploy one small Linux VM in each spoke.
> 3. From VM A, `ping` VM B. It fails.
> 4. Run the effective-routes command from the [CLI section](#az-hub-spoke/h-az-cli-read-the-effective-routes). Check that there is no route to spoke B at all.
> 5. Add the `0.0.0.0/0` UDR and a firewall network rule, and try again.

### Azure Firewall: the hub's traffic cop

Azure Firewall is a managed, stateful firewall. It runs as a group of instances, which grows as needed, behind a load balancer that you never see. You give it:

- a subnet (`AzureFirewallSubnet`);
- a public IP for outbound traffic;
- a **Firewall Policy**.

It gives you one private IP that UDRs point to. The policy is a separate resource. So one policy (or a parent policy with child policies) can manage every hub in every region. That is how Ritu keeps UK South and UK West the same.

Rules are checked in a fixed order:

1. **DNAT rules**: translate inbound traffic, for example to publish a service on the firewall's public IP. Use these rarely. [Chapter 5](#az-load-balancing) puts web traffic in through Front Door and Application Gateway instead.
2. **Network rules**: layers 3 and 4, by IP, port, protocol, service tag or IP group.
3. **Application rules**: layer 7, by FQDN (full domain name), FQDN tag or (on Premium) URL and web category, for HTTP, HTTPS and MSSQL.

If a network rule matches, the application rules are not checked for that flow. Inside each type, rule collection groups and collections run in priority order.

**In plain English:** the firewall is the one checkpoint that every routed packet passes. It checks addresses and ports first. Then, for web traffic, it checks the name of the site.

**The everyday analogy:** a customs hall with three desks in a fixed order. The first sends arrivals to the right gate (DNAT). The second checks passports by country (network rules). The third opens bags and checks inside (application rules). If someone passes at the passport desk, nobody opens their bag.

**Edge cases and exceptions:**

- **A broad network rule turns off your FQDN rules.** Say a network rule is "Allow spokes to any on 443". Then the application rules that limit sites are never reached. Keep web traffic going out in application rules only.
- **No SNAT for private destinations on network rules.** By default, the firewall does not change the source address for network-rule traffic to private ranges. So Leeds sees the spoke's real source IP. (Application-rule traffic is always translated.) This helps logging. It is also why Leeds needs return routes for every spoke block.
- **TLS inspection needs a certificate authority that your clients trust.** Premium decrypts with an intermediate CA (certificate authority) that you provide from Key Vault. Apps that only accept one fixed certificate (certificate pinning), and some update services, break under inspection. Exclude them on purpose.

The choice of SKU (tier) is where teams spend too much or protect too little:

| SKU | What you get | Throughput and scale | Choose it when |
|---|---|---|---|
| **Basic** | Layer 3 to 7 filtering, threat intelligence in **alert mode only** | About 250 Mbps, fixed at 2 instances | Small or branch-size setups with little traffic. Not a company hub. |
| **Standard** | Layer 3 to 7, FQDN filtering, web categories by FQDN, threat intelligence that can deny, DNS proxy | Scales automatically up to about 30 Gbps | Most company hubs with no TLS inspection requirement. |
| **Premium** | Everything in Standard plus **TLS inspection**, signature-based **IDPS** (attack detection) with over 67,000 signatures, **URL filtering** on full paths, and web categories on full URLs | Up to about 100 Gbps | Regulated workloads, or when security requires IDPS and TLS inspection of outbound traffic. |

These speed numbers are Microsoft's published guidance. They can drop when you turn on IDPS and TLS inspection. Do not assume the Premium numbers with those features on. Check the current performance docs and test with your own traffic.

AetherCorp's decision:

- **Premium in the production hubs**, because Sanjay's regulated retail customers require IDPS and outbound URL filtering;
- **Standard in the non-production hub**.

IDPS starts in alert mode for two weeks. When the false alarms are tuned out, it changes to alert-and-deny.

> **Boundary check:** Azure Firewall controls the hub's outbound and internal (east-west) traffic. It is not a web application firewall for inbound HTTP. That belongs on Front Door or Application Gateway ([Chapter 5](#az-load-balancing)). Its speed is also a shared limit for every spoke behind it.

> **Aha!** Turn on **DNS proxy** on the firewall. Point the spokes' DNS at it, or at the DNS Private Resolver as in [Chapter 4](#az-private-endpoints-dns). Network rules based on FQDN only work reliably when the firewall looks up names the same way the clients do. Otherwise the client and firewall can get different answers for one name.

### Firewall traps: pinned clients, child rules, certificate checks

**TLS inspection and pinned clients.** TLS inspection means the firewall opens encrypted traffic, checks it, and encrypts it again with its own certificate. It works only if the client trusts your issuing certificate. A partner's software library may be pinned: it accepts only one certificate or key that it already knows. It will refuse the firewall's copy. Mutual TLS, where the client also proves itself with a certificate, breaks too. So make a list of such destinations before you switch inspection on. Exclude them by exact host name, not by a wide wildcard, and give each exception an owner. Protect your issuing certificate's private key very carefully. Then test each partner call and check the firewall logs.

**Firewall policy inheritance.** A child Firewall Policy inherits the parent's rules, and the parent's rule groups run first. That doesn't stop the child from adding wider allow rules. The parent only blocks what it clearly denies. Rule type matters as well: network rules are processed before application rules, so a child's network allow can beat a parent's application deny. Put the things that must never happen into explicit parent network deny rules. Review child changes as code, with a pipeline test that rejects "any source" or "any port". To see that it works, try the forbidden connection and confirm the log shows a deny.

**Certificate chain downloads and revocation.** A server certificate is signed by a middle certificate. If the server doesn't send that middle one, some clients download it from an address written inside the certificate, often over plain HTTP. Checking revocation (whether a certificate was cancelled) can need outside calls too. In a locked-down spoke, the firewall may drop those calls. The sign is a slow or timed-out TLS handshake, often after a certificate renewal, while older servers with open internet keep working. Read the firewall's deny log for port 80 traffic around the failure. Then ask the server's owner to send the full chain, or allow only the exact certificate authority addresses.

### Forced tunnelling: when the internet must go through Leeds

Some organisations require *all* internet traffic to leave through their own on-premises security systems. **Forced tunnelling** sends `0.0.0.0/0` from Azure to on-premises instead of straight out.

**The everyday analogy:** a company rule that every parcel, even one going next door, must go through the head-office post room to be recorded. It is thorough and slow. If the post room closes, nothing is sent.

With Azure Firewall, you do it like this:

- Turn on the firewall's **management NIC** in `AzureFirewallManagementSubnet` with its own public IP. The firewall's own control traffic to Azure goes that way. So the firewall keeps its management link when its data default route points to Leeds.
- Let the firewall subnet learn `0.0.0.0/0` from on-premises over BGP. Or set a UDR on `AzureFirewallSubnet` that points the default route at an on-premises next hop. Check the current docs for exactly what is supported.

"One exit and one log," says Sanjay. "Auditors like that."

"Then every package download and every SaaS call takes a trip to Leeds," says Ritu. "That doubles the delay. And when the Leeds internet link stops, Azure production stops too."

AetherCorp says **no**. It would also push a lot of traffic into a datacentre they plan to shrink. Instead, internet traffic leaves from the hub firewall in each region, with one firewall policy that matches the Leeds proxy's rules.

Forced tunnelling is right when a regulator or contract demands one exit point. For example, a customer contract may say that all internet traffic must pass one named security system. It is wrong when it is only a habit from the datacentre days.

> **Boundary check:** with forced tunnelling, every internet call depends on the link to on-premises. If a circuit fails, Azure also loses package updates, SaaS calls and certificate revocation checks, not only Leeds. If you must do it, size and test that link as a production dependency.

### Egress: NAT Gateway, SNAT and the end of default outbound access

For years, a VM with no public IP could still reach the internet. Azure silently gave it **default outbound access** through a shared Microsoft IP. You did not control it, could not allow-list it (list it as trusted) and could not log it.

That has ended for new networks. **Default outbound access was retired on 31 March 2026.** New VNets now create **private subnets** by default (`defaultOutboundAccess` set to `false`). VMs in them have no path to the internet until you give them one.

Existing VMs and VNets keep working. So old systems look fine until the day someone recreates a subnet.

**In plain English:** a VM with no public address needs a translator to talk to the internet. It swaps the private address for a public one on the way out, and back on the way in. Since 2026, you must choose that translator yourself.

**The everyday analogy:** a hotel switchboard. Guest rooms have internal numbers. Outside calls use a fixed number of external lines. People outside see the hotel's number, not the room's. When all lines are busy, the next guest hears nothing, although the phones work.

The options:

| Option | How it works | Good for | Watch out |
|---|---|---|---|
| **NAT Gateway** | Attach it to a subnet. All outbound flows use its public IPs or prefix | Known outbound IPs for allow-lists, many SNAT ports | Outbound only. It does not inspect anything. |
| **Load Balancer outbound rules** | Standard Load Balancer translates traffic from its back-end pool | Workloads already behind a Standard LB | You allocate SNAT ports by hand. Easy to run out. |
| **Instance-level public IP** | A public IP on the NIC | Rare cases, on purpose | Breaks "no public IPs on VMs", and usually your policy. |
| **Firewall or NVA** | A UDR `0.0.0.0/0` to Azure Firewall, which translates to its public IPs | Inspected and logged outbound traffic | The firewall's SNAT ports become the limit. |

Basic SKU public IPs and the Basic Load Balancer were both retired on 30 September 2025. So all the options above use Standard SKUs.

**SNAT** is where outbound traffic fails silently. Each outbound connection to the same destination IP and port needs its own source port on the translated public IP. A busy service that opens new connections to one SaaS API can run out of ports, even when CPU and bandwidth look free.

The sign is connection timeouts that come and go, and get worse at busy times. The fixes:

- **Reuse connections.** Share HTTP clients in a pool instead of creating one per request.
- **Add public IPs.** Each one adds more ports. NAT Gateway supports many ports per IP and several IPs or a prefix. Check current limits.
- **Attach a NAT Gateway to the `AzureFirewallSubnet`.** The firewall then translates through the NAT Gateway's IPs and ports, not only its own. Microsoft documents this for large outbound traffic through a firewall. Check the current docs for zone limits.

**A worked example: the carrier API at peak** (numbers illustrative). RoutePlan calls one carrier's API, at one destination IP on port 443. At the Monday peak it opens 200 new connections a second, because a developer creates a new `HttpClient` for every request.

If a closed connection's port stays reserved for about two minutes, the service holds around 24,000 ports for that one destination. With one public IP and only a small part of that many ports, failures start long before CPU moves.

With pooled connections, the same traffic needs a few hundred long-lived connections. The problem disappears without buying any IP. Check the current docs for real port counts and reuse times.

> **Boundary check:** NAT Gateway gives you capacity and stable IPs, not control. It does not filter, log at application level or inspect anything. When you need both, put it behind the firewall (on the firewall subnet), not instead of it.

**Edge cases and exceptions:**

- **A recreated subnet is different from the old one.** An old subnet with default outbound access keeps it. If you delete it and deploy it again from code, it comes back private. The VMs lose internet access with no change to the VM. Set the outbound path clearly everywhere before anyone "just recreates" a subnet.
- **NAT Gateway belongs to one zone.** One gateway serves one zone (or no zone). For outbound traffic that survives a zone failure, check the current docs on zone-redundant options, or use one gateway per zone.
- **Partners keep your IPs on their lists.** Customers allow-list the NAT prefix. To change it, you must coordinate with every partner. So reserve a bigger prefix than you need today.

> 🔗 **Workload deep dive:** the System Design track shows how the application avoids running out of SNAT ports. It uses one `HttpClient` and pooled connections that still follow DNS changes. See [HttpClient connection pooling code](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns).

AetherCorp's pattern:

- Spoke subnets are private, and `0.0.0.0/0` goes to the hub firewall.
- The firewall subnet has a NAT Gateway with a public IP prefix. This gives a small, stable set of outbound IPs that customers can allow-list.
- A Cost Management view tracks NAT data-processing charges. NAT Gateway charges per GB processed as well as per hour. That second charge matters in [Chapter 8](#az-cost).

### Bastion: nobody needs a public IP to log in

Before month 2, admins reached VMs by giving them public IPs and opening RDP and SSH (remote login) to "the office IP". In the first week of remote work, that became "any". **Azure Bastion** removes this.

It is a managed login service in `AzureBastionSubnet` in the hub. Admins connect over TLS through the Azure portal or the native client. Bastion reaches VMs in peered spokes by private IP.

So no VM needs a public IP, and no NSG allows RDP or SSH from the internet.

**The everyday analogy:** a staffed reception desk. Visitors sign in and are taken to the room they need. No side doors are left open for regular visitors.

> **Boundary check:** Bastion removes open management ports. It does not decide who may connect. That is Entra sign-in, RBAC on the VM and PIM. A Contributor on a spoke with Bastion access can still log in to every VM in it.

Bastion has several SKUs: Developer, Basic, Standard and Premium. Higher tiers add native-client support, connections by IP, share links, scaling and session recording. Check the current docs for which tier has which feature.

For a hub serving many spokes, use at least Standard. Combine it with **Microsoft Entra ID** sign-in to VMs and Privileged Identity Management, covered in the [Security and Identity track](#sec-story). The rule is "no permanent admin access, no open management ports".

### NSGs and ASGs: segmentation inside the spoke

The firewall controls traffic *between* zones. **Network security groups** (NSGs) control traffic *inside* them, at subnet and NIC level. They are stateful (they remember connections), their rules run by priority (lower number first), and they are free.

**The everyday analogy:** the firewall is the security desk in the entrance hall. NSGs are the locks on each room upstairs. After you pass the entrance, every door still decides for itself.

Every NSG has default rules that you cannot delete. You can only override them with lower-numbered rules. The trap is in the defaults:

| Default inbound rule | What it really allows |
|---|---|
| `AllowVnetInBound` | Anything from the **VirtualNetwork** service tag (a named group of addresses). That tag covers the VNet's own range, **all peered VNets' ranges** and **on-premises ranges learned through a gateway**. |
| `AllowAzureLoadBalancerInBound` | Health checks from the platform. |
| `DenyAllInBound` | Everything else. |

So a new NSG with no custom rules lets every peered spoke and all of Leeds reach every port. So AetherCorp's spoke NSGs start with a clear low-priority deny of `VirtualNetwork` inbound. Above it they allow only the flows they need.

> **Aha!** The `VirtualNetwork` tag does not mean "this VNet". It means "everything Azure sees as private and reachable". In a hub-and-spoke, that is nearly everything.

**Application security groups** (ASGs) let you write rules about roles instead of IPs. You tag NICs as `asg-web`, `asg-api` and `asg-sql`. Then you write "`asg-api` may reach `asg-sql` on 1433".

When a scale set adds instances, their NICs join the ASG and the rule covers them. For example, 20 extra API servers for the Monday peak need no new rule and no new IP list. ASGs work inside one VNet. For rules between spokes, use firewall IP groups instead.

**A worked example: the RoutePlan app subnet's NSG.**

| Priority | Name | Source | Destination | Port | Action |
|---|---|---|---|---|---|
| 200 | allow-api-to-sql | `asg-api` | `asg-sql` | 1433 | Allow |
| 300 | allow-bastion-ssh | `10.100.0.192/26`, the hub's Bastion subnet | `asg-api` | 22 | Allow |
| 400 | allow-lb-probes | `AzureLoadBalancer` | Any | Any | Allow |
| 4000 | deny-vnet-inbound-by-default | `VirtualNetwork` | Any | Any | Deny |
| 65000 and up | Platform defaults | | | | Only reached by traffic that nothing above matched |

Anything else from a peered spoke or Leeds, apart from these three flows, stops at 4000.

**Edge cases and exceptions:**

- **Both the subnet NSG and the NIC NSG apply.** For inbound traffic, the subnet NSG is checked first, then the NIC's. Both must allow. When two teams edit two NSGs, you often get "it's allowed, but it doesn't work". Pick one level per spoke.
- **A custom deny-all with source `*`** also blocks the load balancer's health checks, and every back end turns unhealthy at once. Allow `AzureLoadBalancer` clearly above it, as in the table.
- **One rule can hide a lot.** An augmented rule can hold many ranges and service tags. That is handy until an audit asks you to explain it. Prefer ASGs and IP groups with clear names.

> **Mini-challenge:** after the NSG above goes live, the on-call engineer cannot reach a SQL VM through Bastion on port 3389. The Bastion connection opens, then times out. Why?

<details><summary>Answer</summary>

The SQL VMs are in `asg-sql`, and the only Bastion rule allows port 22 to `asg-api`. Bastion's traffic comes from the hub's `AzureBastionSubnet`, which is inside the `VirtualNetwork` tag. So it hits the deny at 4000. Add an allow from the Bastion subnet range to `asg-sql` on 3389 (or 22 for Linux), above 4000.

</details>

At large scale, the platform team does not want to depend on every workload team getting NSGs right. Two tools from [Chapter 2](#az-governance-policy) help:

- **Azure Policy**, to require an NSG on every subnet and deny inbound rules from `Internet` on management ports.
- **Azure Virtual Network Manager security admin rules**, which are checked *before* NSGs, and a spoke owner cannot override them. Use the Azure Policy effect `addToNetworkGroup` to put VNets into AVNM network groups by tag. Note that the effect is `addToNetworkGroup`. There is no effect called `addToNetworkSecurityGroup`.

Flow logging (recording traffic) belongs here too. Microsoft is moving from NSG flow logs to **VNet flow logs**, with Traffic Analytics on top. Check the current docs for when NSG flow logs retire, before you build new ones.

> 🔗 **Workload deep dive:** network controls are only one layer among several, never the only one. The Services track explains this from the application side in [defence in depth](#services-security/h-defence-in-depth-layers-not-a-single-wall).

### Security admin rules: what a spoke owner can't undo

An NSG belongs to the team that owns the spoke, so that team can change it. A **security admin rule** belongs to the central team. It's a traffic rule in Azure Virtual Network Manager (AVNM), a service that manages many VNets together. Azure checks it before any NSG.

**An everyday example:** a flat owner chooses who to let through their own door. The building manager keeps the fire exit open and the roof locked, whatever any owner prefers.

It works in these steps:

1. You create an AVNM instance over a management group or a set of subscriptions.
2. You put VNets into a **network group** (a named list of VNets), by hand or with Azure Policy.
3. You write rules with a priority, a direction, a protocol, addresses, ports and one action.
4. You **deploy** the configuration to each region. Until you do, nothing changes.

The action decides whether the NSG still gets a say, as this table shows.

| Action | What happens next | Use it for |
|---|---|---|
| Allow | The NSG is checked, and may still block | A default that teams may tighten |
| Always allow | The traffic goes through, and the NSG is skipped | Monitoring or domain traffic that must never break |
| Deny | The traffic stops, and the NSG is skipped | RDP and SSH from the internet |

**Worked example:** AetherCorp deploys one `Deny` rule for inbound TCP 22 and 3389 from the `Internet` tag to all production spokes. Later a developer adds an NSG rule that allows 3389. The connection still fails, because Azure never reaches that NSG rule. Bastion still works, because its traffic starts inside the virtual network.

**When to use it, and when not.** Use it for a few rules that must be true everywhere. Keep the application's own rules in NSGs, which the team can read and change. A small estate with one team may not need AVNM at all.

**Common mistakes:**

- **Thinking it covers everything.** By default, rules skip a whole VNet that holds SQL Managed Instance or Azure Databricks. They also skip the subnets of some services, such as Azure Bastion, Azure Firewall and VPN Gateway. Check the current list.
- **Forgetting the delay.** Rules reach new resources a little later, not at once.
- **Using Always allow too widely.** It removes the team's own protection for that traffic.
- **Trying to deploy two security admin configurations to one region.** Only one is allowed. Add rule collections inside it instead.

### Hybrid connectivity: Site-to-Site VPN vs ExpressRoute

Auditors will ask Sandeep about this part, so you explain it to him with roads:

- A **Site-to-Site VPN** is an armoured van on the public motorway. It is encrypted, cheap and available anywhere. But it is stuck in the same traffic as everyone else.
- **ExpressRoute** is a private road from your depot to Microsoft's. It is a dedicated circuit through a network provider, with steady delay and a contract SLA. It never touches the public internet.

"It's private, so it's encrypted?" asks Sandeep.

"No," you say. "Nobody else drives on that road. But the van on it has no armour."

ExpressRoute traffic is not encrypted by default. If a regulator needs encryption on the way, add MACsec (on ExpressRoute Direct) or IPsec over the circuit.

**Site-to-Site VPN** in more detail:

- IPsec/IKE tunnels (encrypted tunnels) go from on-premises VPN devices to a **VPN Gateway** in `GatewaySubnet`.
- Use **route-based** gateways with **BGP**, so routes are learned, not typed by hand.
- Run the gateway **active-active**: two instances and two tunnels from each on-premises device. Use **zone-redundant** SKUs where the region has zones. Microsoft is moving gateways to availability-zone SKUs. Check the current docs for SKU names, speeds and migration dates. Do not trust a number you remember.
- Each gateway SKU has its own speed limit, shared by all tunnels. Encryption is built in.

**ExpressRoute** in more detail:

- A **circuit** is two connections, primary and secondary. They run between your edge routers (or your provider's) and Microsoft's edge routers at a **peering location** (where the two networks meet). BGP runs over both.
- **Private peering** extends your private addresses to VNets. This is what connects Leeds to the hub.
- **Microsoft peering** reaches Microsoft's public endpoints, such as Microsoft 365 and Azure PaaS public IPs, over the circuit. It needs public IP ranges that you own, and **route filters** to choose which services you receive. Most teams no longer need it for Azure PaaS once they use private endpoints ([Chapter 4](#az-private-endpoints-dns)).
- An **ExpressRoute gateway** in the hub's `GatewaySubnet` connects the circuit to the VNet. The gateway SKU limits speed and the number of routes.
- **FastPath** sends data straight to VMs and skips the gateway, so the gateway no longer limits speed. FastPath is GA in all public regions on supported gateway SKUs. **FastPath for private endpoints and Private Link is limited GA and only on ExpressRoute Direct.** Check the current docs for gateway SKU needs. Also check whether FastPath works on Metro circuits, which is not confirmed.
- **Global Reach** links two ExpressRoute circuits through Microsoft's network. Then two on-premises sites can reach each other through Microsoft without a separate WAN (wide area network). Global Reach is GA.
- **ExpressRoute Metro** went GA in October 2024. A Metro circuit ends at **two edge sites inside one city area**. So one circuit survives the loss of one site. More locations were added through 2025. Check the current docs for metros near you.
- **ExpressRoute Direct** gives you ports straight on Microsoft's edge at high speeds, for very large needs or MACsec encryption.

Levels of protection, from weakest to strongest:

| Level | Design | Survives |
|---|---|---|
| 1 | One circuit, one peering location | Loss of one of the two links in the circuit |
| 2 | One **Metro** circuit across two sites in a city | Loss of one edge site |
| 3 | One circuit plus **Site-to-Site VPN backup** | Loss of the whole circuit or peering location, at VPN speed |
| 4 | Two circuits in two peering locations | Loss of a peering location, at full speed |
| 5 | Two circuits plus VPN backup | Most failures, but not a whole region outage |

For critical workloads, Microsoft advises circuits in more than one peering location. Check the current ExpressRoute resiliency docs for the exact advice and the SLA for each design.

**A worked example: what Leeds actually needs.** The nightly backups move a few terabytes (illustrative). The warehouse scanners and EDI feeds are small but must not stop. Sanjay's retail customers want "not over the public internet" in the contract. Each fact points somewhere:

- data size and delay point to ExpressRoute;
- the contract words rule out VPN as the main link;
- the cost limit points to level 3: one circuit plus a VPN backup, then level 4 when the budget allows.

> **Boundary check:** ExpressRoute is a private path to Microsoft, not to the internet, and not to every region by default. A standard circuit reaches regions in its own part of the world. To reach further you need the Premium add-on. The provider also needs weeks to set it up, so it cannot fix this week's outage.

**Edge cases and exceptions:**

- **Too many routes drop the connection.** Private peering accepts only a limited number of ranges from you. If Leeds advertises every `/24` instead of summaries, the BGP session can go down. Summarise, and check the current limit.
- **Both links of one circuit can share one cable duct.** The two connections may pass through the same building or provider path. Ask the provider for separate paths, or choose Metro or a second location.

### VPN as ExpressRoute backup: how the failover really works

AetherCorp's month-2 design is level 3, and they plan to reach level 4 in month 9:

- one ExpressRoute circuit from Leeds, through a provider, at a London peering location, private peering only;
- the existing VPN as backup, rebuilt as an active-active, zone-redundant gateway with BGP;
- both gateways in the hub's `GatewaySubnet`.

BGP does the failover (switch to the backup). You must get two rules right.

**The everyday analogy:** a small spare tyre. It gets you home, but slowly, and only if you checked its air before you needed it.

- **Azure's side:** when it learns the same range over both ExpressRoute and VPN, Azure prefers ExpressRoute. If the circuit fails, the ExpressRoute routes are removed and the VPN routes take over.
- **Leeds's side:** your on-premises routers must also prefer ExpressRoute. Usually you set a higher local preference on routes learned over ExpressRoute, or make the VPN path look longer (AS-path prepending). If Leeds prefers the VPN while Azure prefers ExpressRoute, traffic goes out one way and back another. Stateful devices then drop it.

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

In real life, two things decide success:

1. **The backup must be able to carry the critical traffic.** Say the VPN carries 1 Gbps and the backup job alone sends more. Then Tuesday's outage returns the first time the circuit drops. Now Kiran's backup copies have a speed limit and run off-peak. QoS (traffic priority) on the Leeds edge puts user and EDI traffic above bulk copies.
2. **Test the failover.** AetherCorp runs a drill (practice test) every quarter. Ritu turns off the ExpressRoute BGP session on the Leeds side, and the team measures how long traffic takes to recover. A backup path that has never carried traffic is only a hope.

"You want to cut our line to Leeds on purpose?" Sandeep asks.

"At two in the afternoon, when we're all here," says Ritu. "A digger in the street won't ask which time suits us."

**A worked example: the first drill, month 5** (timings illustrative).

| Time | What happens |
|---|---|
| 14:00 | Ritu turns off the ExpressRoute BGP session from Leeds. Azure removes the routes after the hold timer (waiting time) ends, or within seconds if BFD (fast failure detection) is on for both sides |
| Next | Traffic moves to the VPN. The EDI feeds recover in under a minute. The backup copy slows to the limited speed, as planned |
| 14:20 | The session returns and traffic moves back |

The finding: one warehouse scanner app kept its old connections open and needed a restart. That went into the runbook (written steps).

> **Boundary check:** the VPN backup covers a failed circuit or peering location. It does nothing if the Leeds edge itself fails. It carries only as much as the VPN gateway's speed allows. Write down which traffic may use the backup and which must wait.

> **Mini-challenge:** After the ExpressRoute circuit goes live, Ritu sees that traffic from Azure to Leeds uses ExpressRoute. But replies from Leeds come back over the VPN. Nothing is down, but the firewall logs show dropped sessions. What is wrong, and which side do you fix?

<details><summary>Answer</summary>

It is asymmetric routing. Azure prefers ExpressRoute for `172.16.0.0/16`, but the Leeds routers prefer the VPN path for the Azure ranges. Perhaps the VPN routes were set up first with a higher local preference. Or the ExpressRoute advertisement groups ranges differently.

Fix it on the Leeds side. Give the Azure ranges learned over ExpressRoute a higher local preference, or add AS-path prepending to the ones learned over VPN. Then check that both paths advertise the same summaries. Otherwise a more exact range on the VPN wins by longest prefix.

</details>

### Small packets pass but large ones hang on VPN

MTU is the largest packet a network link can carry. A VPN wraps each packet in an encrypted envelope, and the envelope takes space. So a full-size packet that fitted before may no longer fit inside the tunnel.

The symptom is odd and very typical. A ping works, the login works, and a small query returns. Then a large file copy or a big result stops and waits for ever. Normally a device on the path sends back a message saying "too big, send smaller". If a firewall blocks that message, the sender never learns. This silent loss is called an MTU black hole. Splitting the packets isn't a safe answer, because pieces can be dropped on the way.

**What to do.** Use MSS clamping. The MSS is the largest block of data that TCP puts in one packet. Clamping means your VPN device rewrites this value when a connection starts, so both sides send smaller packets from the beginning. Set it on the on-premises device, using the value that the current Azure VPN guidance and your device vendor recommend. It helps TCP only. For other protocols, set a smaller packet size in the application or on the host.

**How to see that it works.** Send test packets of growing size with "do not fragment" turned on, and note where they stop. On Windows, this command tries one size:

```bash
ping -f -l 1400 10.20.1.4
```

Replace the address with a host on the other side. After the change, copy a large file through the tunnel in both directions. A packet capture should show the smaller MSS in the first messages of each connection.

### Virtual WAN: when the hub becomes Microsoft's job

Everything so far is a **customer-managed hub**. You build the hub VNet, the gateways, the firewall and every route table. You get full control and full responsibility.

**Azure Virtual WAN** is the option that Microsoft manages. A Virtual WAN contains one or more **virtual hubs**, one per region. Microsoft runs each as a managed VNet with a built-in router.

- Spokes connect to the hub with **VNet connections**.
- Branches connect with Site-to-Site VPN or SD-WAN partners (software-managed branch networks).
- Users connect with Point-to-Site VPN (from one device).
- Datacentres connect with ExpressRoute.

The hubs in one Virtual WAN are connected to each other automatically. So any-to-any routing across regions and branches is built in. Plain peering does not give you that.

**The everyday analogy:** using the national motorway network, or building your own road junctions. On the motorway, routes, signs and junctions are ready. But you cannot add your own roundabout in the middle.

A **secured virtual hub** is a virtual hub with Azure Firewall (or a supported third-party security product) inside it, managed through **Azure Firewall Manager**. With **routing intent** you tell the hub what to inspect:

- An **Internet traffic routing policy** sends internet traffic from spokes and branches to the hub's firewall, NVA or online security service.
- A **Private traffic routing policy** sends branch-to-VNet, VNet-to-VNet and hub-to-hub traffic through it.

Routing intent is GA. It has strict rules that are worth remembering for the exam and for real work:

- Routing intent **does not work with static routes in the hub's `defaultRouteTable` that point at VNet connections**. If you built custom route tables to send traffic through NVAs in spokes, you must redesign before you turn it on.
- **To force internet traffic to on-premises, you need routing intent with a private traffic policy.**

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

**When to move from hub-and-spoke to Virtual WAN.** Stay customer-managed while one or two regions, a few spokes and one datacentre fit into route tables that you understand. Move when several of these are true:

- three or more regions that all need any-to-any connections;
- dozens of branches, especially over SD-WAN, or many Point-to-Site VPN users;
- traffic between regions through firewalls, which you are tired of building with UDRs;
- a team that prefers to use routing rather than run it.

For example, AetherCorp in month 2 has two UK regions and one datacentre. The first two points don't fit yet.

Reasons to stay customer-managed:

- you need detailed UDR control, or appliance designs that routing intent does not support;
- you use features that only exist in a VNet you own, such as some third-party appliances or certain Route Server patterns;
- the virtual hub's costs (hourly hub charge and data processing) are not worth it at your size.

Check the current Virtual WAN docs for hub routing-unit sizing and supported appliance partners.

> **Boundary check:** Virtual WAN gives convenience but takes away control. You cannot put your own VMs in a virtual hub. Third-party appliances must be supported partner products. You see the hub's routing through effective routes and logs, not by editing route tables freely. If your design needs any of those, stay customer-managed.

**Edge cases and exceptions:**

- **Moving means rebuilding.** You cannot convert a customer-managed hub into a virtual hub. You reconnect spokes, recreate gateways and reattach circuits, usually in a planned time window per region.
- **Routing intent changes everything at once.** When you turn it on, routes for all connections in the hub are rewritten. Test it first in a non-production Virtual WAN.

In month 2 AetherCorp chooses **customer-managed hub-and-spoke**, with one hub in UK South and one in UK West, built with code. They write the triggers for moving in an ADR (architecture decision record). The note says: "revisit when West Europe goes live with more than 10 spokes, or when the EU sales offices move to SD-WAN".

The [Enterprise Architecture track's ADR chapter](#ea-adr-rfc) explains why writing the triggers matters as much as the decision.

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

You cannot renumber a running VNet. So to leave the overlapping ranges, you build new spokes from the IP plan and move workloads into them. Every move is also a search for fixed addresses written somewhere. For example, a carrier's firewall still allows only the old address, and nobody here knows whom to call.

Examples are connection strings with IPs, Leeds firewall rules, partner allow-lists and DNS records with long TTLs (how long an answer is cached). Lower the TTLs a week before each wave. The team works in waves, smallest risk first:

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

### Keep both directions of a connection on one firewall

A stateful firewall remembers each connection that it allowed. If the reply arrives at a different firewall, that one has no memory of it and drops it.

It's like a cloakroom with two counters that don't share tickets. You hand in your coat at one, and the other can't give it back.

This happens in two common designs:

- **Two hubs with a firewall each.** One side sends through its own firewall only, and the reply takes the other one.
- **Two or more active firewall appliances (NVAs).** A load balancer may pick a different one for each direction.

How you keep the path symmetric:

1. Draw the path out and the path back, hop by hop. Check effective routes at both ends.
2. In Virtual WAN, use **routing intent**. You state that private traffic goes through the hub's security solution, including traffic between hubs.
3. In your own hubs, add routes on both sides, so both directions cross the same firewalls in reverse order.
4. With your own appliances, put them behind one internal Standard Load Balancer with HA ports. Keep both directions on that one balancer.
5. Where two balancers or two paths can't be avoided, let the firewall change the source address (SNAT). The reply must then come back to it. Your servers no longer see the real caller, so log it on the firewall.

To test, open a long connection across the path and read both firewalls' logs. One firewall should show both directions. Repeat with one appliance stopped.

The mistake is to fix only the direction that you can see.

### Inspect where trust changes, not on every hop

A central firewall is useful, but every pass through it costs something. It adds a little delay, and the firewall charges for the data it processes. A request that crosses it four times pays four times.

An airport checks you when you enter the secure area. It doesn't check you again at every shop door.

So start with the risk, not with the tool. A rule such as "all traffic goes through the firewall" often means "all traffic between different trust levels is controlled".

Ask these questions for each connection:

1. Do the two ends have the same owner and the same trust level?
2. What data flows, and what would an attacker gain?
3. What control fits: a central firewall, a network security group (simple allow and deny rules), or identity checks between services?
4. How many bytes and how much delay does inspection add?

This table shows one possible result.

| Connection | Control |
|---|---|
| Internet to application | Web application firewall |
| Spoke to another business unit | Central firewall |
| Application to its own database | Network security group and identity |
| Out to the internet | Central firewall with named targets |

Count the hops for your most urgent path, and measure the delay with and without each pass. Then agree the change with the security team, and write down why each connection has its control.

Don't remove inspection quietly to save money or time. Don't keep it everywhere just because nobody dares to ask.


## Boundaries and the Well-Architected lens

A hub costs money, and not everybody needs one. AetherCorp with twelve spokes does. A public website with no internal traffic may not.

> [!CAUTION]
> An address range that overlaps your datacentre can't be fixed without rebuilding. Plan it first.

### When to use it

"Every team asks to join the hub," says Manoj. "Do they all need it?"

"Ask what they'd use there," you say. "The firewall, the line to Leeds, the logs? If the answer is 'nothing', they don't need a hub."

Use a **customer-managed hub-and-spoke** when:

- you have more than a couple of workloads that need shared services, central outbound traffic or a link to on-premises;
- compliance requires central inspection and logs of traffic between zones and to the internet;
- many workloads share a connection to on-premises;
- different teams own different workloads, and you want a clear line between "the network" and "the app".

Use **ExpressRoute** when:

- production traffic between on-premises and Azure needs steady delay and speed;
- you need more speed than a VPN gateway can comfortably carry;
- a regulator or contract says traffic must not cross the public internet. VPN traffic is encrypted, but it still crosses the internet.

Use **Virtual WAN** when:

- you have many regions, many branches or SD-WAN, and you want Microsoft to run any-to-any routing.

### When NOT to use it

- **Virtual WAN for two VNets.** Two VNets need one peering. A virtual hub adds hourly and data-processing costs, a managed router you cannot fully see into, and routing limits you did not need.
- **ExpressRoute when a VPN is enough.** A dev/test setup with a few Mbps of admin traffic, or a small office, does not need a circuit like this. A circuit takes weeks to set up and costs money every month. An active-active VPN with BGP is fine.
- **A hub firewall for one separate workload.** Take a public website with no on-premises link and no internal traffic. It may need only NSGs, a NAT Gateway and a WAF at the edge ([Chapter 5](#az-load-balancing)).
- **Premium Firewall "just in case".** If you do not need TLS inspection or IDPS, Standard does the same routing and filtering for less. Basic is for small, low-traffic setups, not a company hub.
- **Forced tunnelling out of habit.** It adds delay and makes on-premises critical for Azure. Do it only when a requirement demands it.
- **A mesh of peerings.** It works for three VNets. With twenty it is 190 links, and nobody can understand it.

**A worked example: three requests in one week.**

| Request | Answer |
|---|---|
| A data-science team wants two VNets in UK South to share a feature store | One peering and NSGs on both spokes. Done |
| A new EU sales office of six people needs to reach the ERP | An active-active Site-to-Site VPN to the West Europe hub, not ExpressRoute |
| A team building a public marketing site with no back end in Azure asks to "join the hub" | It does not need to. It gets an Online subscription with no peering at all |

> **Mini-challenge:** Seema asks why the non-production hub runs Firewall Standard but the production hubs run Premium, "since it's the same rules". What do you tell her, and what would make you change the non-production choice?

<details><summary>Answer</summary>

The routing and filtering rules are the same. But Premium adds TLS inspection, signature IDPS and URL filtering. Sanjay's regulated customers require these for production traffic only.

Non-production has no customer data, so the extra cost gives nothing. You would change it if non-production started to hold real customer data. Or if you needed to test IDPS tuning before moving rules to production.

Then a short-lived Premium test hub is cheaper than a permanent one.

</details>

### Hard boundaries, quotas and limits

Treat every number here as "check current limits". They change, and a support request can raise some of them.

| Boundary | What bites | Pillar |
|---|---|---|
| Peering is **non-transitive** | Spoke to spoke and on-premises to spoke need routing through the hub, direct peering or AVNM | Reliability, Security |
| Peerings per VNet | Each VNet has a peering limit (hundreds by default, higher with AVNM). A big hub reaches it in the end. | Operational Excellence |
| **Overlapping address space** | Peering fails to connect. Gateways cannot route. Peering has no NAT. | Reliability |
| Subnet resizing | You cannot shrink a subnet in use. Growing one with resources in it is restricted | Operational Excellence |
| **Five reserved IPs per subnet** | Very small subnets run out fast | Performance Efficiency |
| Route selection order | Longest prefix first, then UDR over BGP over system. A `0.0.0.0/0` UDR does not override more exact routes. | Security |
| Private endpoint `/32` routes | A UDR must be at least as broad as the VNet prefix to override a private endpoint route. `0.0.0.0/0` does not. Details in [Chapter 4](#az-private-endpoints-dns). | Security |
| Routes per route table | A few hundred per table at most | Operational Excellence |
| Gateway SKU speed and BGP route limits | If you advertise too many on-premises ranges, a gateway or circuit may not accept them, and sessions drop | Reliability |
| Firewall SKU | Basic is about 250 Mbps on 2 fixed instances. Standard scales to about 30 Gbps and Premium to about 100 Gbps. With IDPS and TLS on, measure. | Performance Efficiency, Cost |
| SNAT ports | Counted per public IP and per instance. Running out causes timeouts that come and go. | Reliability |
| Default outbound access | Retired for new VNets from 31 March 2026. New subnets are private, so a VM without a set outbound path has no internet. | Security |
| Virtual WAN routing intent | Does not work with static routes to VNet connections in `defaultRouteTable` | Operational Excellence |
| ExpressRoute FastPath for private endpoints | Limited GA, ExpressRoute Direct only | Performance Efficiency |

### Mapping to the Well-Architected pillars

| Pillar | Decision in this chapter | Why |
|---|---|---|
| **Reliability** | Zone-redundant gateways, active-active VPN, ExpressRoute plus VPN backup, failover drills | Every workload that talks to Leeds depends on the same link |
| **Security** | Firewall forced for spoke-to-spoke and outbound traffic, private subnets, Bastion, clear NSG denies, AVNM admin rules | Central inspection and no public management ports |
| **Cost Optimisation** | Right SKU per hub, NAT on the firewall subnet, no global peering for flows that talk a lot | Firewall, gateway and data processing are the big costs |
| **Operational Excellence** | IP plan as code, pipeline creates hub and spokes, effective-route checks in runbooks | Networks built by hand drift fastest |
| **Performance Efficiency** | FastPath, SNAT sizing, subnet sizing for peak | Bottlenecks hide in gateways and port pools |

Every connection option trades cost against protection. In this chart, up is safer and right is more expensive. The positions are illustrative, not measured.

"Which dot is ours?" asks Seema. "Please don't say the one at the top right."

"ExpressRoute with a VPN behind it," you say. "One step up from there costs a second circuit. That waits for the budget."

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

Read the first column as if a customer says it. Two or three words in it decide the design.

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Spokes must communicate, and all traffic between them must be inspected" | Hub-and-spoke with Azure Firewall and UDRs in each spoke | Peering is non-transitive. Direct spoke peering skips inspection. |
| "Many regions and branches, any-to-any, minimal routing management" | Virtual WAN with secured hubs and routing intent | Customer-managed hubs need hub-to-hub routing and UDRs built by hand |
| "Two VNets in one region need to talk" | One VNet peering | Virtual WAN or a hub firewall adds cost and complexity with no benefit |
| "Predictable latency, no public internet, high bandwidth to on-premises" | ExpressRoute private peering | A VPN goes over the internet, with changing delay and gateway speed limits |
| "Cheapest secure link for a small office or dev environment" | Site-to-Site VPN, active-active with BGP | ExpressRoute has port costs and provider waiting time, and is more than you need |
| "Hybrid link must survive a circuit failure, cost-sensitive" | ExpressRoute with a Site-to-Site VPN backup | One circuit has no path when the provider or peering location fails |
| "Hybrid link must survive a peering-location outage at full bandwidth" | Two ExpressRoute circuits in different peering locations | A VPN backup cannot carry full production traffic |
| "Survive the loss of one edge site with one circuit" | ExpressRoute Metro, where available | A standard circuit ends in one peering location |
| "Two datacentres must talk through Microsoft's backbone" | ExpressRoute Global Reach | Without it, the sites need their own WAN or must go through a VNet appliance |
| "Gateway is a throughput bottleneck for VM traffic over ExpressRoute" | FastPath on a supported gateway SKU | Bigger gateways help but data still passes through them. For private endpoints, FastPath needs ExpressRoute Direct. |
| "Inspect TLS and detect intrusions on egress" | Azure Firewall Premium | Standard has no TLS inspection or signature IDPS. Basic has threat intelligence in alert mode only. |
| "VMs need fixed outbound IPs for partner allow-lists and many connections" | NAT Gateway, or NAT Gateway on the firewall subnet | Default outbound access is retired for new VNets. Public IPs on VMs break policy. Load balancer outbound rules run out of ports. |
| "All internet traffic must exit through on-premises security" | Forced tunnelling with the firewall management NIC, or Virtual WAN routing intent with a private policy | Without the management NIC the firewall loses its control path. In Virtual WAN, forced tunnelling needs routing intent. |
| "Admins need RDP and SSH with no public IPs on VMs" | Azure Bastion in the hub | Public IPs plus NSG allow-lists leave management open to attack |
| "Segment tiers inside a spoke without managing IP lists" | NSGs with application security groups | NSG rules based on IPs break whenever a scale set changes |
| "Central network team must enforce rules spoke owners can't override" | AVNM security admin rules, plus Azure Policy | The spoke owns its NSGs, and its Owners can edit them |

> **AZ-305 exam tip:** Watch for "minimise administrative effort" next to "many branches" or "global". The exam is pointing you to Virtual WAN. "Full control over routing" or "a third-party NVA in a spoke" points to customer-managed hub-and-spoke.

## Infrastructure as code

What Ritu drew on the whiteboard becomes code here. After this, nobody types an address range into the portal by hand.

Everything below is a module with parameters. The platform pipeline deploys it into the Connectivity subscription (hub) and into each landing-zone subscription (spokes). **Shape only — check the current API version** and property names against the Bicep and AzureRM docs before use. [Chapter 6](#az-iac) covers the full Bicep and Terraform setup, state handling and pipelines.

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

Look for `disableBgpRoutePropagation: true`. This one line keeps Leeds traffic on the way through the firewall.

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

> **Watch out!** `useRemoteGateways: true` fails if the hub has no gateway yet. The hub half must set `allowGatewayTransit: true`. Deploy the hub gateway first, or change the flag in a second run.

**Edge cases and exceptions:**

- **`cidrSubnet` calculates from a position number. It does not allocate.** If you change the size or position of one subnet in the hub module, a later subnet can move. That means delete and recreate. Keep the hub's subnet layout fixed after deployment, and add new subnets at the end.
- **Two pipelines deploying the two peering halves** can clash. If the spoke pipeline runs before the platform pipeline creates the hub half, the peering stays `Initiated`. Make the spoke deployment wait for the hub half, or start it.

> **Mini-challenge:** the `siem-syslog` rule in the hub module allows only `10.110.0.0/20`, RoutePlan prod. WareFlow prod now needs to send syslog (system logs) to Leeds too. Rahul opens a pull request that adds `10.111.0.0/20` to the rule by hand. What is the better long-term fix?

<details><summary>Answer</summary>

Create the rule's sources from the IP plan, or use a firewall **IP group** per product or environment that the vending pipeline maintains. Then a new spoke joins the right IP groups when it is vended.

Nobody edits the firewall policy by hand for each workload. Hand-edited sources drift, and nobody removes them when a spoke is closed.

</details>

### Terraform: the same hub, spoke, peering and UDR

AzureRM 5.x is the current major version, GA since 28 July 2026. It no longer registers resource providers automatically by default. So register `Microsoft.Network` in your subscription-vending step. It also offers optional preflight checks during `plan`. Shape only; check the provider docs for exact argument names.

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

A diagram is what you meant. The **effective routes** are what the server really does. Every routing ticket starts here.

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

> **Try this yourself:** Run `show-effective-route-table` on a spoke NIC before and after you set `disableBgpRoutePropagation` on its route table. See the `VirtualNetworkGateway` routes for the Leeds ranges disappear, and your `User` routes take over. That one flag decides whether on-premises traffic is inspected.

### Guardrails checklist

Start with the first box. It's the only one that you can't tick later without moving everything.

- [ ] One Azure supernet that never overlaps on-premises, split into hub and per-region product blocks. It is written in a version-controlled IP plan that the pipeline reads.
- [ ] No VNet uses the portal default `10.0.0.0/16`. A policy denies address spaces outside the allocated pool.
- [ ] Subnets are sized for the busiest time, including private endpoints, extra instances and the five reserved addresses.
- [ ] Hub VNet, gateways and firewall are in the Connectivity subscription. Spoke owners cannot edit the hub or its peerings.
- [ ] Every spoke subnet has a route table that sends `0.0.0.0/0` and on-premises ranges to the firewall, with gateway route propagation off.
- [ ] `GatewaySubnet` has a route table that sends spoke ranges to the firewall, and never `0.0.0.0/0`.
- [ ] Peerings: spoke side allows forwarded traffic, hub side allows gateway transit, and both report `Connected` and `FullyInSync`.
- [ ] All new subnets are private. Outbound traffic goes clearly through the firewall, NAT Gateway or both.
- [ ] Firewall SKU matches the requirements. Premium only where TLS inspection or IDPS is required. DNS proxy is on.
- [ ] No public IPs on VMs. Bastion in the hub. Policy denies management ports from `Internet`.
- [ ] NSGs on every subnet, with a clear deny of `VirtualNetwork` inbound below the allowed flows. ASGs instead of IP lists.
- [ ] VPN gateways are active-active, zone-redundant and use BGP. Both sides prefer ExpressRoute, and failover is tested every quarter.
- [ ] VNet flow logs and firewall logs go to the central Log Analytics workspace.
- [ ] The triggers for moving to Virtual WAN are written in an ADR.

## War stories

In all three stories, the plan sounded right. Look for the one thing that nobody had checked.

> **War story:** *The firewall that inspected nothing.* An organisation deployed Azure Firewall Premium in its hub and told the auditors that all internal traffic was inspected. Six months later, a pen tester (hired attacker) moved from a dev spoke to a production spoke with no firewall log line at all.
>
> The spokes had been directly peered "temporarily" during a migration. Those peerings gave the spokes system routes more exact than the `0.0.0.0/0` UDR. The firewall was never on the path.
>
> **Lesson:** inspection comes from the effective routes, not from the diagram. Add a policy that audits spoke-to-spoke peerings, and include an effective-route check in your compliance evidence.

> **War story:** *The Monday that renumbering didn't fix.* A shop company had just bought another company. It found that its new Azure region used the same `/16` as that company's datacentre. It tried to "fix" the overlap with an appliance doing NAT between the two.
>
> It worked for web traffic. It broke everything that carried IPs inside the data: Active Directory replication, some licence servers and an FTP-based EDI feed. Months later they renumbered anyway.
>
> **Lesson:** overlapping address space means a rebuild, not a settings change. Allocate ranges as if every network will connect one day, because after a company purchase it will.

> **War story:** *AetherCorp's backup that took down the EDI feed.* Back to Tuesday 02:10. The review after the incident found three causes. The VPN gateway was single-instance and too small. The backup job had no speed limit. And nobody had ever tested what happens when the tunnel is full.
>
> The fix was not only ExpressRoute. It was also a speed limit, QoS on the Leeds edge, an active-active VPN kept as backup and a quarterly failover drill. Kiran added "network path full" to the backup runbook. The incident became the first DR drill scenario in [Chapter 7](#az-bcdr).

## Interview corner

Say each answer aloud, and try it once without the word "transitive". If a friend understands it, you know it.

**Q1. Spoke A and spoke B are both peered to a hub. Why can't they talk, and what are your options?**
Peering is non-transitive. Each spoke only gets a system route for the hub's range, not the other spoke's. The options are:

- route through a forwarding device in the hub (Azure Firewall or an NVA). Add UDRs in both spokes and "allow forwarded traffic" on the peerings;
- peer the spokes directly;
- use an AVNM connected group;
- move to Virtual WAN, where hub routing is transitive.

In a company, the usual choice is the firewall, because you get inspection and logs. More in [Interview bank tier 1](#az-interview-tier1).

**Q2. You added a `0.0.0.0/0` UDR to the firewall, but traffic to on-premises still bypasses it. Why?**
Routes are chosen by longest prefix first. The spoke learns on-premises ranges over BGP from the hub gateway, and they are more exact than `/0`. Turn off gateway route propagation on the spoke route table, or add UDRs for the on-premises ranges. Then fix the return path with a `GatewaySubnet` route table that sends spoke ranges to the firewall. Otherwise the stateful firewall drops replies that take a different path. See [Interview bank tier 2](#az-interview-tier2).

**Q3. When would you choose Virtual WAN over a customer-managed hub-and-spoke?**
When there are many regions or branches, SD-WAN or many Point-to-Site users. You also want Microsoft to manage any-to-any routing, ideally with secured hubs and routing intent. Not for a few VNets in one or two regions. Not when you need routing control that routing intent does not allow, such as static routes to VNet connections in the default route table.

**Q4. Design resilient hybrid connectivity for a datacentre with a cost constraint.**

- ExpressRoute private peering as the main link, on a zone-redundant gateway.
- An active-active, zone-redundant Site-to-Site VPN as backup.
- BGP on both sides. Azure prefers ExpressRoute for equal ranges. On-premises sets local preference or prepends to match.
- Size the VPN for the critical traffic, limit bulk jobs and test the failover.

Move to a Metro circuit or a second circuit in another peering location when the business case supports it. See [Interview bank tier 3](#az-interview-tier3).

**Q5. A service gets intermittent outbound timeouts at peak, but CPU and bandwidth are fine. What do you check?**
I check for running out of SNAT ports, using the NAT Gateway or firewall SNAT metrics. First fix the client with connection pooling. Then add public IPs or a prefix, or put a NAT Gateway on the firewall subnet. New subnets are private since default outbound access was retired. So confirm which outbound path the workload really uses.

## Check your understanding

1. How many usable addresses does a `/26` subnet give you in Azure?

<details><summary>Answer</summary>

59. A `/26` has 64 addresses and Azure reserves five.

</details>

2. Spoke A and spoke B are both peered to the hub, and the hub has no firewall yet. Can A reach B?

<details><summary>Answer</summary>

No. Peering is non-transitive, and nothing in the hub forwards traffic. You need a forwarding step with UDRs, a direct peering, AVNM or Virtual WAN.

</details>

3. A spoke has a `0.0.0.0/0` UDR to the firewall and gateway route propagation **enabled**. Where does traffic to Leeds go?

<details><summary>Answer</summary>

Straight to the gateway, skipping the firewall, because the Leeds ranges learned over BGP are more exact than `/0`.

</details>

4. Someone recreates an old subnet from code in 2026, and its VMs lose internet access. What changed?

<details><summary>Answer</summary>

The new subnet is private by default, because default outbound access was retired for new subnets on 31 March 2026. Give it a clear outbound path through the firewall or a NAT Gateway.

</details>

5. You need TLS inspection and IDPS on egress. Which Azure Firewall SKU?

<details><summary>Answer</summary>

Premium. Standard has no TLS inspection or signature IDPS, and Basic's threat intelligence only alerts.

</details>

6. AetherCorp's ExpressRoute circuit fails. Azure fails over to the VPN, but sessions keep dropping. What's the first thing you check?

<details><summary>Answer</summary>

Check whether Leeds also prefers ExpressRoute and fails over the same way. If Leeds keeps sending replies over a different path, the stateful firewall drops them. Then check that bulk traffic is not filling the VPN.

</details>

## Key takeaways

- **The IP plan is the one decision you can't undo.** One Azure supernet, split by an IPAM plan into hub, region and product blocks. It never overlaps Leeds or anything you might connect. Remember the five reserved addresses per subnet.
- **Peering is non-transitive.** Spoke-to-spoke and on-premises-to-spoke traffic needs a forwarding step, AVNM or Virtual WAN.
- **Routes win by longest prefix first, then source.** A `0.0.0.0/0` UDR does not catch on-premises routes learned by BGP. Turn off propagation in spokes and fix the `GatewaySubnet` return path.
- **Pick the firewall SKU by requirement.** Basic for small, Standard for most hubs, Premium for TLS inspection and IDPS.
- **You must now set outbound traffic yourself.** Default outbound access was retired on 31 March 2026, and new subnets are private. Use the firewall and NAT Gateway, and watch SNAT ports.
- **ExpressRoute plus a VPN backup is the practical starting point for hybrid.** Make both sides prefer the same path, size the backup and test it.
- **Move to Virtual WAN because of your triggers, not fashion.** Know the routing intent rules before you switch.
- **Next:** the network now routes correctly. But in month 3, Rahul's private endpoint shows that DNS does not follow routing. That is [Chapter 4](#az-private-endpoints-dns).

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
- Microsoft Learn, Security admin rules in Azure Virtual Network Manager: https://learn.microsoft.com/azure/virtual-network-manager/concept-security-admins
- Network virtual appliance high availability: https://learn.microsoft.com/azure/architecture/networking/guide/network-virtual-appliance-high-availability
