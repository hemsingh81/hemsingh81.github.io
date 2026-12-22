---
title: Module 3 answers · Enterprise Cloud Networking & Hybrid Connectivity (Q101–Q150)
track: Solution Architect Interview Encyclopedia
date: 2026-12-08
summary: Full architect answers to the Module 3 questions on hub-spoke and Virtual WAN, Private Link and DNS, ExpressRoute and VPN, outbound internet access and SNAT, and UDRs, NVAs and Azure Firewall. Each answer gives the root cause, the production fix, the trade-offs and a harder follow-up question.
---

This page answers 50 interview cases about cloud and hybrid networking in Azure. Network faults often hide in routes and names, so you need to know how to trace them.

## Learning objectives

After reading this page, you'll be able to:

- Explain how routes are chosen in hub-and-spoke and Virtual WAN networks
- Trace private endpoint problems back to DNS name lookup
- Design hybrid links that survive failures with ExpressRoute and VPN
- Control outbound traffic with NAT Gateway and Azure Firewall

## In short

This page has the full answers to Module 3 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover these topics:

- Hub-spoke topology (one central network with others linked to it) and Azure Virtual WAN.
- Private Link, Private Endpoints and split-horizon DNS (one name gives a different address inside and outside).
- ExpressRoute, BGP and VPN Gateway.
- Outbound connectivity, NAT Gateway and SNAT exhaustion (no free ports left for outgoing calls).
- UDRs, NVAs and Azure Firewall.

**All 50 answers are here: Q101–Q150.** [Index Part 1](#sa-index-1/h-module-3-enterprise-cloud-networking-hybrid-connectivity-q101-q150) also lists the titles. The next module is in [Module 4 answers](#sa-m04). Earlier modules are [Module 1 answers](#sa-m01) (compute and serverless) and [Module 2 answers](#sa-m02) (AKS and containers).

We checked product behaviour, settings and limits against Microsoft Learn in December 2026. The Sources section lists the pages we used. If we could not confirm something, we marked it "check the current docs" or "shape only". All companies and numbers in the questions are made up.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production problem, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, and the hidden limit or link between parts. How to prove it with a metric, log or query. |
| **2. Production architectural fix** | First reduce the harm, then make the lasting fix, then add a safety rule. It gives the exact Azure settings, and a short code sample where it helps. |
| **3. Key trade-offs** | What the fix costs, and when you would choose something else. |
| **Follow-up** | The interviewer's next, harder question, with a 2–3 sentence answer. |

> **Interview tip:** Say your answer aloud before you read ours. Spend 30 seconds on the root cause and how you would prove it. Then spend two minutes on the fix, step by step, and 30 seconds on trade-offs. Interviewers notice if you pick a bigger SKU (product size) before you name the real limit.

## Hub-spoke topology and Azure Virtual WAN (Q101–Q109)

In a **hub-and-spoke** network, a central VNet (the hub) holds shared services, and other VNets (spokes) connect to it. These cases show how traffic really moves between them.

### Q101. Deleted spoke peering breaks 30 services

> **Scenario.** A delivery company linked two spoke networks directly with a peering during an incident, and they used it for a year. A clean-up script deleted it and 30 services broke. Both spokes still show Connected to the hub. Why does the hub not carry this traffic? How should spoke-to-spoke routing work?

> **The idea:** Peering joins exactly two networks and doesn't pass traffic onwards. Two spokes peered with one hub have no path through it unless something routes between them.

#### Architectural answer

**1. Root cause / core challenge**

A peering (a direct network link) joins exactly two VNets (private networks in Azure). Learn says clearly that peerings are not transitive (they do not pass traffic onwards). Say spoke A peers with the hub, and the hub peers with spoke B. Then A has no path to B "through" the hub.

Both spokes show **Connected**. This only proves that the two hub peerings work. For a year, the incident peering gave A and B a *Virtual network peering* route to each other. The clean-up script deleted the only route between them.

What happens to a packet now depends on spoke A's route table (the addresses are illustrative):

- **No route table.** B's 10.2.0.0/16 matches the default system route `10.0.0.0/8`. Its next hop is **None**, so Azure drops the packet in the source subnet.
- **A `0.0.0.0/0` UDR (your own route rule) to the hub firewall.** The packet reaches the firewall. The firewall drops it, because no rule allows A to B, and B has no route back.

How to prove it in five minutes:

- Run `az network nic show-effective-route-table` on a VM in spoke A. There is no *VNetPeering* route for B's address range any more. The best match is `10.0.0.0/8 None` or the 0/0 UDR.
- Run `az network watcher show-next-hop` from that VM to an IP in B. It returns `None`, or the firewall IP.
- The Activity Log shows the `virtualNetworkPeerings/delete` at the minute the errors started.

The real fault is poor control. A production service depended on a resource that no IaC (infrastructure written as code) owned. No diagram showed it.

**2. Production architectural fix**

1. **Restore first.** Create the A–B peering again on both sides. Creating a peering causes no downtime. Do not redesign during the outage.
2. **Decide what spoke-to-spoke should mean.** Choose it as a policy. Do not let it happen by accident.
   - **Inspected (the default for most companies).**
     - Give each spoke subnet a route table. It sends the spoke summary range (`10.0.0.0/8` here) to next hop *Virtual appliance*, which is the hub Azure Firewall's private IP.
     - The hub's own range still wins by longest-prefix match (the most exact route wins). So hub services stay direct.
     - Allow forwarded traffic on the hub–spoke peerings.
     - Add firewall network rules for the flows the 30 services need. Use IP Groups (named address lists) per spoke.
     - Both directions cross the same stateful firewall (it remembers each connection). So the path is the same both ways.
   - **Trusted pairs with high traffic.** Use an Azure Virtual Network Manager (AVNM) hub-and-spoke configuration with **direct connectivity** for that spoke network group. AVNM builds a *connected group*, and effective routes show next hop *ConnectedGroup*. Control the flows with security admin rules and NSGs (network filter rules). This path skips the firewall, so treat it as a planned exception.
3. **Generate the UDRs. Do not write them by hand.** AVNM routing configurations (UDR management) create and maintain those route tables for every spoke in a network group. A new spoke gets them when it joins.
4. **Move one pair at a time.** Add the UDRs and firewall rules. Check that `show-next-hop` returns the firewall IP. Watch the firewall logs. Only then delete the direct peering, in a planned change window.
5. **Safety rules.**
   - Keep a list of every peering using Resource Graph. Alert on any spoke-to-spoke peering that is not in IaC.
   - Turn on AVNM **Enforce peering**, so nobody can delete or change peerings outside AVNM.
   - Make clean-up scripts do a trial run first. They should check 14 days of VNet flow logs for the resource they plan to delete. If there is any traffic, a human must approve.

```mermaid
flowchart LR
    A["Spoke A<br/>UDR 10.0.0.0/8 to 10.0.1.4"]
    subgraph hub["Hub VNet"]
        FW["Azure Firewall<br/>10.0.1.4"]
    end
    B["Spoke B<br/>UDR 10.0.0.0/8 to 10.0.1.4"]
    A -->|"peering"| FW
    FW -->|"rule allows A to B"| B
    B -.->|"return through the same firewall"| FW
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Keep the direct peering | No extra hop, cheapest | Nothing checks it and nobody sees it, so the problem happens again |
| UDRs to the hub firewall | Inspection, logs, one place for policy | Firewall data-processing charges and an extra hop. Every new flow now needs a rule |
| AVNM direct connectivity | Scales well, controlled centrally | Skips the firewall. AVNM is billed per managed VNet |
| Virtual WAN | Passing traffic between spokes is built in | A change of platform. See [Q103](#sa-m03/h-q103-customer-managed-hubs-or-virtual-wan-at-120-spokes) |

#### Follow-up question and quick answer

> **Follow-up:** Security insists on inspection. But one pair moves several terabytes a day, and the firewall bill jumps. What do you do?
>
> **Quick answer:** Make an exception for that pair on purpose. Put it in an AVNM direct-connectivity group, or a peering owned in IaC, with security admin rules and VNet flow logs. Record it as an accepted risk with an owner and a review date. Then it never becomes another hidden peering.

> 🔗 **Go deeper:** [Peering is non-transitive, and that's a feature](#az-hub-spoke/h-peering-is-non-transitive-and-that-s-a-feature) · [How a packet really flows](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes) · [Q8. Peering and non-transitivity](#az-interview-tier1/h-q8-how-does-vnet-peering-work-and-what-does-non-transitive-mean-in-practice)

### Q102. Twelfth spoke missing from the on-premises BGP table

> **Scenario.** A UK retail bank's on-premises users (in the bank's own offices) reach 11 of 12 spokes over ExpressRoute. The twelfth was peered by a new Terraform module and never appears in the on-premises BGP table. Its peering shows Connected and its NSGs allow everything. Explain how you investigate, and which peering settings you check first.

> **The idea:** A **Connected** peering only shows that both halves exist. Whether the spoke can use the hub's gateway, and be announced on-premises, depends on separate settings.

#### Architectural answer

**1. Root cause / core challenge**

"Connected" means both halves of the peering exist. It says nothing about gateway transit (letting a spoke use the hub's gateway). The hub's ExpressRoute gateway advertises (announces routes for) its own address space. It also advertises every peered VNet whose peering has *use remote gateways* turned on.

A new module may leave `use_remote_gateways` at its default of `false`. That peering is Connected and passes hub-to-spoke traffic, but it is never advertised. The NSGs do not matter. They filter packets, not BGP (the protocol routers use to share routes).

The two settings must match:

- **Hub side** (`allowGatewayTransit`): *Allow gateway or route server in 'hub' to forward traffic to the peered virtual network.*
- **Spoke side** (`useRemoteGateways`): *Enable 'spoke' to use the peered virtual networks' remote gateway or route server.* You can turn it on for only one of the spoke's peerings. You cannot turn it on if the spoke has its own gateway.

Then rule out the other possible causes:

- **The prefix limit.** A prefix is an address range. Azure advertises at most 1,000 IPv4 prefixes on one ExpressRoute connection, including transit spokes. Going over the limit disconnects the whole connection, not one spoke. Eleven spokes still work, so this is not the cause.
- **Summarisation.** The hub may set `summarizedGatewayPrefixes`. Then a spoke inside the summary is hidden on purpose. On-premises sees the /16, not the spoke's /22. So someone who searches for the exact prefix wrongly says it is missing.
- **An on-premises prefix filter.** Banks often keep a list of allowed prefixes on the edge router. A new range outside the list is dropped at the customer router.

**Checks, starting from the Azure side:**

1. Run `az network vnet peering show` on both sides. Check `allowGatewayTransit`, `useRemoteGateways` and `peeringSyncLevel`.
2. Read the Microsoft edge routing table with `Get-AzExpressRouteCircuitRouteTable -DevicePath Primary -PeeringType AzurePrivatePeering`. Do it again for Secondary. Prefixes that come from Azure have AS path 65515. If the spoke is missing there, the fault is in Azure. If it is there but missing on-premises, the cause is the provider or your edge filter.

**2. Production architectural fix**

1. **Reduce the harm first.** The hub already allows transit, because 11 spokes work. So set `useRemoteGateways` on spoke 12's peering. There is no downtime. The spoke prefix appears in the edge route table. The spoke learns on-premises routes with next hop *Virtual network gateway*.
2. **Check the return path.** If spoke 12 has a route table, *Propagate gateway routes* must be on. Or a UDR must send on-premises traffic to the hub firewall on purpose. Check the effective routes on a spoke NIC, and run a traceroute from a branch.
3. **Fix the module.** Set transit clearly, and create the hub side first.

```hcl
# Shape only — check the current docs
resource "azurerm_virtual_network_peering" "hub_to_spoke" {
  provider                  = azurerm.connectivity
  name                      = "peer-hub-to-${var.spoke_name}"
  resource_group_name       = var.hub_rg
  virtual_network_name      = var.hub_vnet_name
  remote_virtual_network_id = var.spoke_vnet_id
  allow_forwarded_traffic   = true
  allow_gateway_transit     = true
}
resource "azurerm_virtual_network_peering" "spoke_to_hub" {
  name                      = "peer-${var.spoke_name}-to-hub"
  resource_group_name       = var.spoke_rg
  virtual_network_name      = var.spoke_vnet_name
  remote_virtual_network_id = var.hub_vnet_id
  allow_forwarded_traffic   = true
  use_remote_gateways       = true # defaults to false: the root cause
  depends_on                = [azurerm_virtual_network_peering.hub_to_spoke]
}
```

4. **Safety rules.**
   - **Pipeline test.** After `apply`, query the edge route table. Fail the run if the new prefix is missing.
   - **Azure Policy.** Audit hub peerings where `useRemoteGateways` is false. Check the alias (the policy field name) first.
   - **IPAM** (IP address planning). Give spokes addresses from one large range that is already on the on-premises allow list. Track how much of the 1,000-prefix limit you use. Turn on summarisation before you reach about 80% of it.
   - **AVNM.** AVNM's **Use hub as a gateway** option sets transit for every spoke in a network group. Then no single module can forget it.

**3. Key trade-offs**

- **Gateway transit makes the hub gateway shared.** One gateway SKU carries the hybrid traffic (Azure to on-premises) of all 12 spokes. Learn also says that spoke traffic to the gateway has peering charges.
- **Summarising lowers the prefix count but hides detail.** On-premises can no longer route one spoke differently. To debug, you must know the summary.
- **Strict edge prefix filters** are good security. But each new spoke then needs work from two teams, unless you agree one large range in advance.
- **Audit, not deny.** Deny policies on peerings can block emergency changes. Audit plus a pipeline test is the better balance.

#### Follow-up question and quick answer

> **Follow-up:** The prefix now shows on-premises. But users still time out, and only the firewall team sees anything strange. Why?
>
> **Quick answer:** It is almost always asymmetry (the two directions take different paths). The spoke's UDR sends replies for on-premises to the hub firewall. But incoming packets arrive straight from the gateway. The stateful firewall sees only half of the connection and drops it. Route the `GatewaySubnet` to the firewall for spoke prefixes too, or keep both directions away from the firewall. Prove it with Network Watcher next hop on each side.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [az CLI: read the effective routes](#az-hub-spoke/h-az-cli-read-the-effective-routes) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

### Q103. Customer-managed hubs or Virtual WAN at 120 spokes

> **Scenario.** A software company runs its own hubs in 6 regions, with 120 spokes and 40 branch offices. Its three-person network team spends most weeks editing route tables. Leaders ask whether to move to Azure Virtual WAN. Which do you pick, what do you give up, and what would change your mind?

> **The idea:** In hubs you build yourself, you write the routes by hand, and that work multiplies as the network grows. Virtual WAN manages routing for you, with less control.

#### Architectural answer

**1. Root cause / core challenge**

The team has the skill. What it lacks is a system that manages routes for it. In customer-managed hubs (hubs you build and run), you build transit by hand.

- Each spoke subnet needs UDRs to its regional firewall.
- Each hub needs routes to the other five hubs' firewalls.

The work grows with spokes × hubs × branches. So every new spoke or branch means edits in several places. Each edit can cause an outage.

Measure the work before you decide:

```kusto
resources
| where type == "microsoft.network/routetables"
| extend routes = array_length(properties.routes), subnets = array_length(properties.subnets)
| summarize tables = count(), totalRoutes = sum(routes), maxRoutes = max(routes) by location
```

Also count routing tickets per week, incidents caused by routing, and the monthly cost of gateways, firewalls and NVAs (firewall or router VMs from other vendors). Then list your **blockers**. These are must-have needs that Virtual WAN cannot meet.

**2. Production architectural fix**

Doing nothing is not an option. There are two good choices.

- **A. Virtual WAN Standard with secured hubs and routing intent.** A secured hub is a hub with a firewall inside. Routing intent means you state where traffic should go, and Azure builds the routes.
  - Standard is the tier that gives VNet-to-VNet transit and hubs that all connect to each other.
  - Set private and internet routing policies, so traffic goes to Azure Firewall in each hub.
  - The hubs then route spokes, branches and traffic between hubs.
  - Inspection between hubs works when routing intent is on in every hub.
- **B. Keep the hubs and add Azure Virtual Network Manager (AVNM).**
  - Use a hub-and-spoke connectivity configuration with **Use hub as a gateway**.
  - Add UDR management to generate routes to each hub firewall. Azure Updates announced it as GA (fully released) in November 2024. It allows up to 1,000 UDRs per route table, compared with 400 by default.
  - Security admin rules and peering enforcement complete the central control.
  - You still design the routing between hubs yourself.

**My choice is A**, if the blocker list is empty. You have 6 regions, 40 branches and traffic from anywhere to anywhere. Virtual WAN removes the manual work instead of only automating it. The limits fit easily:

- **VNet connections.** About 20 spokes per hub (120 ÷ 6).
  - Without routing intent, the limit is 500 minus the number of hubs, so 494 here.
  - With private routing policies, the limit is 600 VNet address spaces per hub. Alert at 540, which is the 90% level that Learn warns about.
- **Branches.** 40 branches, against a limit of 1,000 VPN connections per hub.
- **Hub capacity.** The default is 2,000 VMs per hub. Above that, add routing infrastructure units (extra hub router capacity).

**What you give up:**

- **Microsoft owns the hub.** You cannot put your own VMs or Route Server setups inside it. You cannot change its address space after you create it. Learn requires /22 so that Azure Firewall can scale.
- **Routing intent gives fewer choices.** You cannot keep custom route tables. Only the listed NVA vendors, or the listed SaaS firewall, can be the next hop. An SD-WAN NVA and a firewall NVA in the same hub are not supported together.
- **The default route stays local.** It does not cross hubs. So each hub needs its own way out to the internet (see [Q105](#sa-m03/h-q105-forced-tunnelling-to-on-premises-through-virtual-wan)).

**How to move:**

1. Build the Virtual WAN hub next to the old one in the quietest region. Connect ExpressRoute and the branches.
2. Move spokes in batches. A spoke's VNet connection replaces its old hub peering. So each spoke has a short planned switch-over.
3. Deal with spokes that sit behind NVAs first (see [Q104](#sa-m03/h-q104-routing-intent-strands-spokes-behind-a-spoke-nva)).
4. Remove the old hub only when its effective routes are empty.

**3. Key trade-offs**

| | Virtual WAN + routing intent | Customer-managed hubs + AVNM |
|---|---|---|
| Team load | Lowest. You declare routes once per hub | Lower than today. You still design routing between hubs |
| Control | Only the supported features | Full: any NVA, Route Server, custom routing |
| Cost shape | Hourly charge per hub plus routing units, plus a firewall per hub. Routing-intent traffic has no hub-router processing charge | You run the gateways and firewalls. AVNM bills per managed VNet |
| Lock-in and migration | Switch over spoke by spoke | Small steps, nothing to rebuild |

**What would change my mind:**

- A required firewall that is not on the routing-intent list.
- A need for SD-WAN and a firewall NVA in the same hub.
- A lot of custom BGP setup.
- A need for dual-stack IPv6 (IPv4 and IPv6 together). Check Virtual WAN's current IPv6 support.

Any one of these points to B.

#### Follow-up question and quick answer

> **Follow-up:** The CFO (finance chief) asks whether Virtual WAN is cheaper. Is it?
>
> **Quick answer:** Not always on the price list alone, because six hubs, their routing units and six firewalls all bill by the hour. What you buy is staff time and less risk in changes. For each region, work out the cost of the hub, routing units and data processing. Compare it with today's gateways, firewalls and the team's weekly routing hours.

> 🔗 **Go deeper:** [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job) · [Q37. Virtual WAN vs customer-managed hub](#az-interview-tier2/h-q37-what-is-virtual-wan-and-when-would-you-choose-it-over-a-customer-managed-hub-and-spoke) · [Q46. ExpressRoute with Virtual WAN](#az-interview-tier3/h-q46-design-hybrid-connectivity-between-leeds-uk-south-and-west-europe-would-you-use-expressroute-with-virtual-wan)

### Q104. Routing intent strands spokes behind a spoke NVA

> **Scenario.** A telecom company turns on Virtual WAN routing intent with a private traffic policy. Now every hub sends traffic between internal networks through Azure Firewall. Within minutes, eight spokes that relied on static routes to an NVA in a spoke VNet lose connection. What is the root cause, and how do you move those spokes safely?

> **The idea:** **Routing intent** tells a Virtual WAN hub to send traffic through a chosen firewall. It replaces some hand-set routes, so spokes reached through those routes can be cut off.

#### Architectural answer

**1. Root cause / core challenge**

The eight are **indirect spokes**. They peer with an NVA VNet, not with the hub. The hub reached them through static routes (routes set by hand) in its `defaultRouteTable`. The next hop of those routes was the NVA VNet's **connection**. A route on that connection then pointed at the NVA's load balancer IP.

Learn lists exactly this design as not supported with routing intent. A hub cannot turn on routing intent in two cases:

- The `defaultRouteTable` has static routes with next hop *Virtual Network Connection*.
- Custom route tables exist.

The portal greys out the option, and the CLI call fails. So the change team removed those routes to pass this requirement.

Routing intent then rewrites the `defaultRouteTable`, and you cannot undo the change.

- It adds `_policy_PrivateTraffic` pointing at the firewall. This holds the RFC 1918 supernets (the large private address ranges).
- It removes any static route that exactly matches a supernet.
- Connections now propagate (send their routes) to the `noneRouteTable`.

Nothing tells the hub or the firewall where the indirect spokes' address ranges are. So their traffic stops at the firewall.

How to prove it:

- Run `az network vhub get-effective-routes` against the firewall. The indirect spoke ranges are missing.
- The Activity Log shows the `hubRouteTables` write just before the outage. The change record's "before" export shows the deleted routes.

**2. Production architectural fix**

1. **Fix forward. Do not roll back.** Removing routing intent does not bring back the old tables. Every connection returns to the default label, and you would rebuild by hand under pressure. Instead:
   - Add the eight spokes' ranges as **static routes on the NVA VNet's hub connection**.
   - Set the next hop to the NVA load balancer IP, with **Propagate static routes** on.
   - Learn says routes defined there "are applied" to the private routing policy's next hop. Traffic then runs firewall → NVA → indirect spoke.
2. **Cover ranges outside RFC 1918.** Add any such indirect ranges to **Private Traffic Prefixes** in every hub with routing intent. They do not pass between hubs.
3. **Know the side effect.** With static-route propagation, Azure ignores the connection's **Bypass Next Hop IP** setting and treats it as `equals`. Traffic for the NVA VNet's own address space goes straight to the workload after firewall inspection. Only the indirect ranges go through the NVA.
4. **Check the spoke side.** Route tables in the NVA VNet and indirect spokes need *Propagate gateway routes* on. Private Endpoint subnets need the `RouteTableEnabled` network policy, to keep both directions on the same path.
5. **Choose the long-term design.**
   - BGP peering from the NVA to the virtual hub router, so the NVA announces its ranges by itself.
   - Or, better, connect the eight spokes directly to the hub. This ends the double inspection. Each spoke counts towards the hub's limit of 600 address spaces.
6. **Roll out the other hubs safely.**
   - Export the gateways, connections and route tables first.
   - Run the pre-check below and fix every finding.
   - Practise on a staging hub.
   - Change one hub per change window, and keep the windows short. Inspection between hubs needs routing intent on all hubs. So traffic stays one-sided while some hubs have it and others do not.

```bash
# Pre-flight for one hub (shape only — check the current docs)
HUB=vhub-weu; RG=rg-vwan
az network vhub route-table list -g $RG --vhub-name $HUB \
  --query "[?name!='defaultRouteTable' && name!='noneRouteTable'].name"  # must be empty
az network vhub route-table show -g $RG --vhub-name $HUB -n defaultRouteTable \
  --query "routes[?contains(nextHop,'hubVirtualNetworkConnections')]"     # must be empty
az network vhub connection list -g $RG --vhub-name $HUB --query "[].{c:name, \
  routes:routingConfiguration.vnetRoutes.staticRoutes[].addressPrefixes, \
  propagate:routingConfiguration.vnetRoutes.staticRoutesConfig.propagateStaticRoutes}"
```

```mermaid
flowchart LR
    S["Direct spoke"] --> FW
    OP["On-premises over ExpressRoute"] --> FW
    subgraph hub["Virtual WAN hub with private routing policy"]
        FW["Azure Firewall"]
    end
    FW -->|"static route on NVA connection<br/>propagate static routes on"| NVA["NVA VNet<br/>load balancer 10.60.0.4"]
    NVA -->|"peering"| IS["Eight indirect spokes"]
```

**3. Key trade-offs**

- **Static routes on the connection.** Fast and supported. But you maintain each range by hand, and the connection has only one next-hop IP.
- **BGP from the NVA.** Routes update by themselves. But you must now operate BGP, and the hub has a limit of 10,000 learned routes.
- **Connecting spokes directly.** The cleanest design, with one inspection point. But it means migration work, and the NVA's own jobs need a new home.
- **Double inspection** (firewall, then NVA) adds delay and data processing cost. Set an end date for it.

#### Follow-up question and quick answer

> **Follow-up:** Could the change team have caught this before production?
>
> **Quick answer:** Yes. The failed requirement was the warning sign: someone deleted routes to make the button work. Make the pre-check a required pipeline step. In staging, compare the effective routes on the firewall before and after. Block any hub where a range that was reachable before has no route afterwards.

> 🔗 **Go deeper:** [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job)

### Q105. Forced tunnelling to on-premises through Virtual WAN

> **Scenario.** A government agency must send all internet traffic from Azure back to its on-premises proxy over ExpressRoute. It advertises 0.0.0.0/0 into its Virtual WAN hub. Spokes still go straight to the internet, and a regulator's audit is due in three weeks. How do you design forced tunnelling in Virtual WAN correctly?

> **The idea:** In a secured Virtual WAN hub, routing intent decides how traffic leaves for the internet. Announcing a default route from on-premises isn't enough on its own.

#### Architectural answer

**1. Root cause / core challenge**

The agency treats Virtual WAN like a VNet gateway, where advertising 0/0 (the default route, for all other addresses) is enough. In a secured Virtual WAN hub, **routing intent** decides how traffic leaves for the internet. BGP does not decide it. Learn defines two modes:

- **Direct access** (an internet routing policy).
  - Virtual WAN puts a static 0/0 with next hop *Internet* on the firewall.
  - That route has "higher priority than any default route learnt from on-premises".
  - So the firewall inspects the traffic, then sends it out of its own public IP.
  - Spokes look "secured" but still go to the internet from Azure. This is exactly the audit finding.
- **Forced tunnel** (all internet traffic goes back to on-premises). This mode needs routing intent with a **private** routing policy and **no** internet policy. Hubs without routing intent, or with an internet policy, can only use direct access.

Two more leaks are common:

- **The default route does not cross hubs.** Take spokes on a second-region hub with no local ExpressRoute default route. They never learn the on-premises 0/0.
- **Connections with the setting off.** A spoke connection may have *Propagate default route* (*Enable internet security*) set to false. It keeps its system route `0.0.0.0/0 Internet`. Any direct way out, such as a NAT gateway or public IP, then leaks (see [Q82](#sa-m02/h-q82-private-subnets-break-a-new-cluster-s-egress) on explicit egress).

How to prove it:

- `az network vhub routing-intent show` shows an internet policy, if one exists.
- The firewall's effective routes show 0/0 with next hop *Internet* (direct access), not the ExpressRoute connection.
- Firewall logs show SNAT (the source address is rewritten) to its public IP.

**2. Production architectural fix**

1. **Set the mode on each hub.** Set the private policy to the hub firewall. Remove the internet policy. Add `0.0.0.0/0` to **Additional prefixes** (Private Traffic Prefixes).
2. **Set the connection settings.**
   - Set *Propagate default route* to **true** on every spoke connection.
   - Set it to **false** on the ExpressRoute connection that advertises 0/0. Learn requires this, so the route is learnt correctly and there are no loops.
3. **Advertise exactly 0.0.0.0/0** from on-premises. If you advertise 0.0.0.0/1 and 128.0.0.0/1 instead, the firewall's management traffic can be black-holed (silently lost).
4. **Give every hub its own source.** Each hub needs a local ExpressRoute connection that learns 0/0.
5. **Decide: fail closed or fail open.** This means whether traffic stops or still gets out when something breaks. On-premises may withdraw 0/0.
   - An Azure Firewall with a public IP then sends traffic straight to the internet.
   - A firewall with no public IP drops it.
   - A regulator usually wants fail closed. So run the firewall without a public IP, and alert when 0/0 is withdrawn.
   - DNAT (forwarding incoming traffic) on the hub firewall is not supported in this mode anyway.
6. **Set SNAT.** Turn SNAT **off**, so the proxy sees the original spoke IPs. The audit needs this to know who sent what.
7. **Handle each known exception openly.**
   - **Windows activation.** It fails when KMS requests arrive from on-premises. Learn's fix is custom routes to the `azkms` endpoints.
   - **Azure PaaS** (Azure's managed services). Use Private Endpoints (private IPs for a service). Then Azure service traffic does not go the long way through the proxy.
   - **Known storage issue.** Traffic from on-premises to the public IP of a storage account in the same region skips the hub firewall. This is one more reason to use Private Endpoints.
   - **Ingress spokes** (for incoming traffic). Application Gateway may need the default route off. Check its routing limits.

```bash
# Shape only — check the current docs
az network vhub routing-intent create -g rg-vwan --vhub vhub-uks -n ri-uks \
  --routing-policies "[{name:PrivateTraffic,destinations:[PrivateTraffic],next-hop:$FW_ID}]"
az network vhub route-table route add -g rg-vwan --vhub-name vhub-uks \
  -n defaultRouteTable --route-name private_traffic --destination-type CIDR \
  --destinations 0.0.0.0/0 --next-hop-type ResourceId --next-hop $FW_ID
# Evidence: the firewall's 0/0 must point at the ExpressRoute connection
az network vhub get-effective-routes -g rg-vwan -n vhub-uks \
  --resource-type AzureFirewalls --resource-id $FW_ID
```

**3. Key trade-offs**

- **Delay and capacity.** Every internet call takes the long path through ExpressRoute and the proxy. So your circuit bandwidth and proxy capacity become your internet capacity.
- **Linked availability.** With fail closed, an on-premises outage also cuts Azure off from the internet. Record it in the risk register.
- **Exceptions weaken "all traffic".** List them for the regulator. Do not hide them.
- **The other option.** Direct access through Azure Firewall Premium is simpler. It uses TLS inspection (opening encrypted traffic to check it), with logs sent to the SIEM (security log system). Choose it if the regulator accepts "inspected in Azure" as well as "leaves from on-premises".

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks you to prove that no workload can get around the design, including spokes added next month.
>
> **Quick answer:** Collect the proof all the time:
>
> - Keep routing intent and connection settings in IaC, and detect drift (manual changes away from the code).
> - Audit the connection setting with Azure Policy (check the alias). Block public IPs and NAT gateways in spokes.
> - Run a scheduled job that exports each hub's effective routes.
> - Run a test probe in every spoke. It checks that its outgoing IP is the on-premises proxy's IP.

> 🔗 **Go deeper:** [Forced tunnelling: when the internet must go through Leeds](#az-hub-spoke/h-forced-tunnelling-when-the-internet-must-go-through-leeds) · [Q34. UDRs and forced tunnelling](#az-interview-tier2/h-q34-what-are-user-defined-routes-and-forced-tunnelling-and-what-do-they-break)

### Q106. Asymmetric inter-hub inspection across secured hubs

> **Scenario.** An insurer runs secured Virtual WAN hubs in two regions. After a change, calls between regions from policy to claims services time out at the TCP handshake. Calls within one region work, and both firewalls log only half of each flow. What is happening? How do you make inspection between hubs use the same path both ways?

> **The idea:** A **stateful** firewall remembers each connection. If the request and the reply cross different firewalls, the second one has no record and drops the reply.

#### Architectural answer

**1. Root cause / core challenge**

The signs point to asymmetry (the two directions take different paths) across two stateful firewalls. Calls inside one region cross one firewall both ways, so they work. Between regions, the SYN (first TCP message) and the SYN-ACK (the reply) take different paths.

The firewall that sees the SYN-ACK has no record of the connection, so it drops it. The firewall that passed the SYN never sees a reply.

Learn says exactly what the same path both ways looks like. A private routing policy is on **both** hubs. Then traffic from hub 1's VNets to hub 2's VNets is inspected by the **hub 1 and hub 2** firewalls, in both directions.

Learn also says that routing intent is the only way to inspect traffic between hubs in Virtual WAN. It must be turned on **on all hubs** "to ensure traffic is routed symmetrically". So the change almost certainly broke that rule in one of three ways:

- **Routing intent was removed or created again on one hub.** For example, a rollback, or a Firewall Manager edit that left **Inter-hub** set to Disabled.
- **The private prefixes differ between hubs.** The claims VNets use a range outside RFC 1918. Someone added it to **Private Traffic Prefixes** on only one hub. Learn warns that these prefixes do not pass between hubs.
- **A spoke route table overrides the hub.** Either *Propagate gateway routes* is off, or a UDR names one firewall's IP.

How to prove it:

- Run `az network vhub routing-intent show` on both hubs. Compare the policies and prefixes.
- Read `az network vhub get-effective-routes` for each firewall. The other region's prefixes should point to the other hub.
- VNet flow logs on the policy spoke show the SYN leaving and nothing coming back.
- Firewall logs can mislead you here. Azure Firewall does not log SYNs on ports 80, 443 and 1433 until application data flows. Look for flows that only one firewall saw:

```kusto
// Shape only — check the current docs. Ranges are illustrative.
AZFWNetworkRule
| where TimeGenerated > ago(1h)
| where SourceIp startswith "10.10." and DestinationIp startswith "10.20."
| summarize fws = dcount(_ResourceId) by SourceIp, DestinationIp, DestinationPort
| where fws < 2
```

**2. Production architectural fix**

1. **Fix forward, hub by hub.** Restore the private routing policy on the hub that lost it. In Firewall Manager, set **Inter-hub** to Enabled. Do not remove routing intent from the healthy hub to "match" the broken one. That resets every connection to the default label (see [Q104](#sa-m03/h-q104-routing-intent-strands-spokes-behind-a-spoke-nva)).
2. **Make the prefix lists the same.** Put the same Additional prefixes on every hub. If you add ranges outside RFC 1918, check SNAT. Azure Firewall rewrites the source address for destinations outside RFC 1918 and RFC 6598, unless you set its private ranges.
3. **Write rules for two inspections.**
   - Both firewalls check every flow between regions, so both need the allow rule.
   - Put rules for traffic between regions in a parent Firewall Policy. The regional child policies inherit them.
   - Parent and child must be in the same region, but a policy can serve firewalls anywhere.
   - If you skip this, you get a second outage: the path is now the same both ways, but hub 2 blocks it.
4. **Fix the spoke side.** Turn *Propagate gateway routes* on in spoke route tables. Remove UDRs that name a firewall IP. Set `RouteTableEnabled` on Private Endpoint subnets. Without it, Learn describes asymmetry from on-premises to Private Endpoint under routing intent.
5. **Add safety rules.**
   - Deploy every hub from one IaC module with one shared prefix list. Compare routing intent across hubs before and after each change.
   - Run Connection Monitor TCP tests both ways between each pair of regions.

```mermaid
flowchart LR
    P["Policy service<br/>region 1 spoke"] -->|"SYN"| FW1
    subgraph h1["Hub 1 with private routing policy"]
        FW1["Azure Firewall<br/>hub 1"]
    end
    subgraph h2["Hub 2 with private routing policy"]
        FW2["Azure Firewall<br/>hub 2"]
    end
    FW1 -->|"inter-hub"| FW2
    FW2 --> C["Claims service<br/>region 2 spoke"]
    C -.->|"SYN-ACK returns through<br/>hub 2 then hub 1"| FW2
```

**3. Key trade-offs**

- **Two inspections cost money and time.** Both firewalls charge for data processing on flows between regions, and every flow crosses two firewalls.
- **SNAT at the source firewall** forces replies back through it and hides the asymmetry. But the destination no longer sees the caller's IP. Use it only as a temporary patch.
- **One parent policy** is simpler. But a bad change reaches every region at once, so roll it out in stages.
- **Customer-managed hubs** let you inspect once, using your own UDRs. In return, you get back the manual routing work that Virtual WAN removed (see [Q103](#sa-m03/h-q103-customer-managed-hubs-or-virtual-wan-at-120-spokes)).

#### Follow-up question and quick answer

> **Follow-up:** Finance asks you to inspect traffic between hubs once, not twice. Can you?
>
> **Quick answer:** Not with Virtual WAN routing intent. Learn's flow table shows VNet traffic between hubs crossing both hubs' firewalls. A wide allow rule in the parent policy makes the second check easy to run, but it is still processed and billed. If the bill matters more, put the services that talk the most in one region, or move to customer-managed hubs.

> 🔗 **Go deeper:** [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop)

### Q107. Three overlapping studio VNets in six weeks

> **Scenario.** A game company buys three studios. Their Azure VNets all use 10.0.0.0/16, so they overlap each other and head office. The board wants shared build pipelines and player data services connected in six weeks. Do you change the IPs, use NAT at the edge, or share services through Private Link? Why?

> **The idea:** Routers pick a path by the destination address. When networks use the same range, no router can choose, so you must renumber, translate or share single services.

#### Architectural answer

**1. Root cause / core challenge**

Routing picks a path by the destination's address range. Four networks all use 10.0.0.0/16, so no router can choose between them. Azure enforces this:

- **Peering** refuses overlapping address spaces.
- **A Virtual WAN hub** has the same problem. It cannot choose between identical prefixes.
- **An AVNM mesh** (all VNets connected to each other) removes the overlapping range from the connected group. So traffic to it is dropped.

So you cannot "connect the networks" without changing IPs (re-IP) or translating them (NAT).

The real question is smaller: **which connections does the board actually need?** "Shared build pipelines and player-data services" means a few services, not everything talking to everything. Prove it before you choose:

- Run VNet flow logs and a dependency map (who calls what) for two weeks.
- List the service addresses each studio must call, and which side starts each connection.
- Use Resource Graph to count used IPs per studio VNet. A /16 often holds only a few hundred NICs (network cards). This tells you how big the re-IP job really is.

**2. Production architectural fix**

I would do **two things side by side**: Private Link now, and new IP ranges as the final goal.

1. **Weeks 1–6: publish services. Do not join networks.**
   - **HQ's player-data APIs.** Put each API behind an internal Standard Load Balancer, with a **Private Link service** in front.
     - Each studio creates a **private endpoint** inside its own overlapping 10.0.0.0/16.
     - The service rewrites addresses (NAT) on the destination side, from a NAT subnet in HQ's VNet. So the overlap does not matter.
     - HQ sees the NAT IPs as the source.
   - **Studios in their own tenants.** That is fine. Set the service's visibility to *Restricted by subscription*. Put the studios' subscriptions on the auto-approval list.
   - **HQ's PaaS services.** Studios reach the package feed, container registry and storage through their own private endpoints to those services.
2. **Make the pipelines pull.** CI agents (build machines) in each studio ask the HQ build controller for work through a private endpoint. So the studio starts every connection. This suits Private Link, which only carries connections that the consumer (the caller) starts.
3. **Give every endpoint a fixed name.** Create a private DNS zone in each studio, such as `playerdata.hq.internal`. It points to that studio's endpoint IP. The code uses one name everywhere.
4. **Use NAT only for traffic that Private Link cannot carry.** For example, HQ tools that must start connections to many studio machines.
   - VPN Gateway NAT works only on IPsec cross-premises (to other sites) connections. It needs VpnGw2–5 or the AZ SKUs. It does not work on VNet-to-VNet.
   - The other choice is a pair of NVAs doing static 1:1 NAT in a transit VNet.
   - Either way, keep it small, documented and temporary.
5. **Months 2–9: move each studio to new IP ranges.** Take ranges that do not overlap from **AVNM IPAM** pools, which block overlapping CIDRs (address ranges). Build new VNets in those ranges and move workloads in groups. Then connect each one as a normal spoke. Remove the Private Link setup it no longer needs.

```bash
# Shape only — check the current docs
az network private-link-service create -g rg-playerdata -n pls-playerdata \
  --vnet-name vnet-hq-api --subnet snet-pls-nat \
  --lb-name ilb-playerdata --lb-frontend-ip-configs fe-api \
  --visibility $STUDIO_SUBS --auto-approval $STUDIO_SUBS
# In each studio: a private endpoint inside its own 10.0.0.0/16
az network private-endpoint create -g rg-studio-a -n pe-playerdata \
  --vnet-name vnet-studio-a --subnet snet-pe \
  --private-connection-resource-id $PLS_ID --connection-name hq-playerdata
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Private Link | Ready in weeks. Works across tenants. No routing change | TCP/UDP and IPv4 only. One service per load balancer frontend. A \~5-minute idle timeout. The caller's IP is hidden unless you read Proxy Protocol v2 |
| NAT at the edge | Handles connections started from either side | Appliances to run. Logs with two NAT steps. Breaks apps that put IPs inside their data |
| Re-IP | The only clean final state. It makes hub-spoke possible | Months of migration, with downtime for each workload |

Change all IPs in one go only if a studio is small: tens of VMs and no AKS (Azure's Kubernetes service).

#### Follow-up question and quick answer

> **Follow-up:** One studio's build farm needs HQ to start SSH sessions to 300 agents. Private Link cannot do that. What now?
>
> **Quick answer:** Move that build farm to new IPs first. Build a new, small agent VNet from an IPAM pool and peer it to the hub. Peering checks the whole VNet's address space, so a new VNet is cleaner than adding a range to the old one. Leave the rest of the studio on Private Link until its turn comes.

> 🔗 **Go deeper:** [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo) · [Friday, 09:40: the overlap with Leeds](#az-hub-spoke/h-friday-09-40-the-overlap-with-leeds) · [Q50. Overlapping AKS spokes](#az-interview-tier3/h-q50-aethercorp-s-aks-spokes-have-run-out-of-ip-addresses-and-the-ranges-overlap-with-leeds-recover-without-a-rebuild-weekend)

### Q108. Guardrails against hub bypass for 25 teams

> **Scenario.** A media streaming company finds 14 spoke VNets with their own public IPs, and peerings that skip the hub firewall. Fast-moving product teams created them. How do you use Azure Policy and Azure Virtual Network Manager to stop this without slowing down 25 delivery teams?

> **The idea:** A rule that lives only in a wiki doesn't stop anyone. Guardrails work when the platform blocks the unsafe action and makes the safe way easy.

#### Architectural answer

**1. Root cause / core challenge**

The teams did not attack the design. Nothing enforced it. They had Network Contributor rights on their subscriptions, and the hub rules were only written in a wiki.

A public IP is the fastest way to reach the internet. A direct peering is the fastest way to reach another team. So the platform made the unsafe way the easy way.

If a central team controlled everything by tickets, teams would only work around it even more.

Measure how far things have drifted before you act:

```kusto
resources
| where type == "microsoft.network/virtualnetworks"
| mv-expand p = properties.virtualNetworkPeerings
| extend remote = tolower(tostring(p.properties.remoteVirtualNetwork.id))
| where remote !contains "/virtualnetworks/vnet-hub-"
| project spoke = name, subscriptionId, remote,
          state = tostring(p.properties.peeringState)
```

Add three more checks:

- A Resource Graph count of public IPs per spoke subscription.
- Effective routes on a sample NIC in each spoke. The 0/0 route should point to the firewall, not *Internet*.
- VNet flow logs, to find which bypass paths really carry traffic.

**2. Production architectural fix**

1. **Contain it without causing an outage.** Mark each bypass as *replace with the hub path* or *approved exception*. Delete nothing that carries traffic until its replacement is proven. [Q101](#sa-m03/h-q101-deleted-spoke-peering-breaks-30-services) shows what happens if you do.
2. **Add Azure Policy safety rules at the Corp landing-zone management group** (the group of internal subscriptions). Run them in audit (report only) for two weeks, then switch to deny (block).
   - Deny `Microsoft.Network/publicIPAddresses` with *Not allowed resource types*.
   - Deny NICs with public IPs using the built-in definition.
   - Deny peerings whose other VNet is not the hub. Use a custom definition on the peering's `remoteVirtualNetwork.id`. First confirm the alias with `az provider show --expand resourceTypes/aliases`.
   - Write a non-compliance message that links to the approved easy way (the paved road).
3. **Make AVNM build the connections.**
   - **Network groups fill themselves.** A policy with the `addToNetworkGroup` effect (mode `Microsoft.Network.Data`) adds any VNet tagged `connectivity=corp`.
   - **Hub-and-spoke with Enforce peering.** Then nobody can delete or change peerings outside AVNM. Turn on *delete existing peerings* only after step 1, because it removes every peering that does not match the configuration.
   - **UDR management** writes 0/0 and spoke-range routes to the firewall into every member.
4. **Use only a few security admin rules.** Azure checks them before NSGs.
   - Use **Deny** for company-wide must-haves, such as blocking high-risk ports from the internet.
   - Use **Allow** where teams should decide, because Allow passes the decision to their NSGs.
   - Know the limits:
     - They do not apply to subnets holding Azure Firewall, gateways or Bastion.
     - By default, they skip VNets that contain SQL Managed Instance or Databricks.
     - You can deploy only one security admin configuration per region, so use rule collections.
5. **Do not slow the teams down.**
   - **Self-service VNets.** Subscription vending (automatic subscription setup) creates the VNet from an IPAM pool with the tag. Within minutes it is peered, routed and protected, with no ticket.
   - **Shared firewall rules.** Teams own a rule collection group in a child Firewall Policy. The platform owns the parent.
   - **Exceptions that expire.** Exceptions are policy exemptions with an owner and an `expiresOn` date.
6. **Roll out safely.** AVNM deployments are per region and take a little time to take effect everywhere. You can roll out policy-based membership in parts with a `location in [...]` condition. Do one region at a time.

**3. Key trade-offs**

| Control | Strength | Cost |
|---|---|---|
| Policy deny | Stops drift when the resource is created | Blocks valid designs unless exemptions are quick |
| AVNM enforced peering | The network shape is written as settings and repairs itself | AVNM is billed per managed VNet, and changes take a short time to apply |
| Security admin Deny | Teams cannot override it | Easy to use too much. Every Deny is a central decision |
| Self-service vending | Removes the reason to bypass | You must build and run the platform as a product |

#### Follow-up question and quick answer

> **Follow-up:** The live-video ingest team (who receive incoming video) says it really needs a public endpoint, and the firewall hop adds delay. Do you exempt them?
>
> **Quick answer:** Do not exempt them. Give this need a proper place instead. Create an Online landing-zone management group. There, policy allows incoming traffic through Front Door or Application Gateway with WAF, or a Standard public load balancer with DDoS protection. Outgoing and internal traffic still go through the hub. An exemption is for a one-off case. A need that keeps coming back needs its own design.

> 🔗 **Go deeper:** [Initiatives, assignments, parameters and exemptions](#az-governance-policy/h-initiatives-assignments-parameters-and-exemptions) · [Guardrails checklist](#az-hub-spoke/h-guardrails-checklist) · [Q24. Initiatives, exclusions and exemptions](#az-interview-tier2/h-q24-what-are-policy-initiatives-exclusions-and-exemptions-and-how-do-you-manage-exceptions)

### Q109. Single-region hub becomes a three-region outage

> **Scenario.** A global ticket-selling site has one hub in one region. It holds Azure Firewall, gateways and DNS for workloads in three regions. A problem in that region took all three regions offline for 90 minutes. How do you redesign the hubs, and how much extra cost do you accept?

> **The idea:** Running apps in several regions doesn't help if they all depend on one region's network. Each region needs its own way out, gateway and name lookup.

#### Architectural answer

**1. Root cause / core challenge**

The workloads ran in several regions, but the network did not. Every region failed together with the hub region, because of three dependencies:

- **Outgoing and internal traffic.** Spoke UDRs sent 0/0 over global peering (peering across regions) to one firewall IP.
- **Hybrid connectivity** (the link to on-premises). The only ExpressRoute gateway was in the hub region.
- **DNS** (name lookup). Every VNet's custom DNS servers pointed to a resolver or firewall DNS proxy in that region.

DNS is the hidden killer: even calls inside one region fail when no name can be looked up. Azure Firewall's own FAQ says global peering to a central firewall "isn't recommended", for speed reasons. It advises one firewall per region. Surviving failures is an even stronger reason.

Find the hidden dependencies between regions:

```kusto
resources
| where type == "microsoft.network/virtualnetworks"
| project name, location, kind = "dns", target = tostring(properties.dhcpOptions.dnsServers)
| union (resources
    | where type == "microsoft.network/routetables"
    | mv-expand r = properties.routes
    | project name, location, kind = "udr", target = tostring(r.properties.nextHopIpAddress))
| where isnotempty(target)
```

Then compare each DNS server and next-hop IP with the hub's address range. Any spoke outside the hub region that points into it depends on another region.

**2. Production architectural fix**

1. **This week: give DNS a backup.**
   - Deploy an Azure DNS Private Resolver inbound endpoint (an address that receives queries) in a second region. Put it in a VNet linked to the same private DNS zones.
   - Add its IP as the second DNS server on every VNet.
   - This is cheap, and it removes the widest risk first.
2. **Build one hub per region.** Use customer-managed hubs or secured Virtual WAN hubs. The choice between them is in [Q103](#sa-m03/h-q103-customer-managed-hubs-or-virtual-wan-at-120-spokes). Each regional hub gets:
   - **Azure Firewall.** New deployments are zone-redundant (spread across data centres) by default in regions that support zones.
   - **A zone-redundant ExpressRoute gateway**, as Learn recommends.
   - **Its own DNS Private Resolver.** A resolver can only use a VNet in its own region.

   Spokes peer only to their local hub. Traffic between regions runs hub to hub.
3. **Make the on-premises link as strong as possible.**
   - Connect each regional gateway to two circuits (ExpressRoute lines) in different peering locations (places where your network meets Microsoft's). Learn calls this *maximum resiliency*.
   - Use BGP preferences, so on-premises reaches each region through its local gateway.
   - Learn advises against site-to-site VPN as the backup for high-bandwidth or business-critical traffic.
4. **Keep DNS records global and lookups local.**
   - A private DNS zone is a global resource. Link each `privatelink.*` zone to every regional hub VNet, so every resolver gives the same answers.
   - Each region's spokes use their local inbound endpoint first.
   - On-premises conditional forwarders (rules that send some names to another DNS server) list inbound endpoints in two regions.
5. **Use one Firewall Policy tree.** A parent policy holds global rules, and regional child policies add local ones. Learn says that if the policy's region fails, the linked firewalls keep running. You just cannot edit the policy until it recovers.
6. **Prove it.** Run a failure drill per region. Cut off one hub's test spokes. Check that the other two regions still serve, look up names and reach on-premises.

**How much extra cost should you accept?** Compare the extra fixed cost with the expected cost of outages. Do not guess prices.

- **Extra fixed cost**, per month:
  - Take the firewall deployment-hours, the ExpressRoute gateway, the resolver endpoints and any Virtual WAN hub fees.
  - Multiply their sum by 2, for the two new hubs.
  - Add the extra circuit or connections.
- **Savings.** You stop paying global peering and transfer between regions, because traffic no longer takes the long path to the hub region. Firewall data processing stays about the same, because the same data is split across three firewalls.
- **Expected outage cost.**
  - It is how often incidents happen × how long they last × revenue per minute.
  - As an illustration, say one 90-minute incident a year costs more than the extra fixed cost. Then the case is proven.
  - For a ticket marketplace during big ticket releases, it usually is.

**3. Key trade-offs**

- **Three times the platform to run.** You need IaC per region and checks that the policies match.
- **Keeping rules the same becomes a risk.** The policy tree reduces it, but a bad change to the parent now reaches every region.
- **Different levels per region is a fair compromise.** A small region can use a neighbour's hub as a documented, tested backup. Accept that only where its RTO (the longest allowed downtime) allows it.
- **Routing grows.** One hub per region means more routes between hubs to manage. This is one more argument for Virtual WAN at large scale.

#### Follow-up question and quick answer

> **Follow-up:** The CFO offers budget for two regional hubs, not three. Which region goes without?
>
> **Quick answer:** The one with the least revenue at risk and the shortest delay to a neighbour. Its spokes use the neighbour's hub. Set up the routes, DNS and ExpressRoute connections to that hub in advance. Test the failover (switch to backup) every three months, and record the accepted RTO in the risk register.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Failure domains: what exactly are you protecting against?](#sd-multi-region/h-failure-domains-what-exactly-are-you-protecting-against) · [Q46. ExpressRoute with Virtual WAN](#az-interview-tier3/h-q46-design-hybrid-connectivity-between-leeds-uk-south-and-west-europe-would-you-use-expressroute-with-virtual-wan)

## Private Link, Private Endpoints and split-horizon DNS (Q110–Q121)

A **private endpoint** gives an Azure service a private address in your network. Most problems come from DNS, so names must lead to that address.

### Q110. On-premises 403s after storage goes private

> **Scenario.** An insurer adds a private endpoint to the storage account that receives 2 TB of claims files each night, and turns off public access. Azure VMs upload fine. On-premises uploaders now get 403 errors because they still find the public IP. What is the root cause, and how do you fix name lookup from start to end?

> **The idea:** A private endpoint adds a private address, but callers reach it only if the name resolves to it. Outside the network, DNS can still return the public address.

#### Architectural answer

**1. Root cause / core challenge**

The network path exists, but the name does not lead to it. Creating the private endpoint (a private IP for the service) changed public DNS:

1. `claimsdrop.blob.core.windows.net` now CNAMEs (is an alias that points) to `claimsdrop.privatelink.blob.core.windows.net`.
2. Learn says that from outside the VNet, that name leads on to the **public** endpoint.
3. Only one kind of caller gets the private endpoint's A record (name to IP entry). It must be in a VNet linked to the `privatelink.blob.core.windows.net` zone, and it must ask Azure DNS.

Azure VMs use Azure DNS with the zone linked, so they work. On-premises DNS asks internet DNS servers and gets the public IP. Public access is turned off, so the storage firewall answers 403 (forbidden).

How to prove it:

- Run `nslookup` from an on-premises uploader. It shows the `privatelink` alias, then a public A record. The same lookup from an Azure VM returns 10.x.
- Check the storage logs for 403s from public caller IPs:

```kusto
StorageBlobLogs
| where TimeGenerated > ago(1d) and StatusCode == 403
| summarize n = count() by CallerIpAddress, StatusText, OperationName
```

**2. Production architectural fix**

1. **Tonight's 2 TB.**
   - ExpressRoute may already carry the endpoint subnet's address range.
   - If it does, add a hosts-file entry (a local name to IP line) on the few uploader servers. It maps the account's full name to the private endpoint IP.
   - TLS still works, because the name does not change.
   - Remove the entry once step 3 is live.
   - Turning public access back on with IP rules undoes the security change. If you must, set an end time.
2. **Add a resolver to the hub.**
   - Deploy an Azure DNS Private Resolver with an **inbound endpoint** in its own subnet (/28 to /24, delegated to `Microsoft.Network/dnsResolvers`). Give it a static IP.
   - Link `privatelink.blob.core.windows.net` to the hub VNet.
   - Learn says queries for private endpoints "must originate from the virtual network that is linked to the private DNS zone".
3. **Point on-premises DNS at Azure.**
   - Create a conditional forwarder for **`blob.core.windows.net`**, not the `privatelink` zone. Learn says this clearly.
   - Point it at the inbound endpoint IPs, one per region if you have two hubs.
   - Storage accounts without private endpoints still resolve to their public IPs through Azure DNS.
4. **Check the data path, not just DNS.**
   - ExpressRoute private peering must advertise the private endpoint subnet's prefix to on-premises.
   - On-premises firewalls must allow TCP 443 to the endpoint IP, and TCP/UDP 53 to the inbound endpoint.
   - Behind Virtual WAN routing intent, set `RouteTableEnabled` on the endpoint subnet, so both directions use the same path.
5. **Check the link size.** Say the 2 TB must move in an 8-hour window.
   - 2 TB is 2 × 10¹² bytes. Times 8 gives the number of bits.
   - 8 hours is 28,800 s.
   - 2 × 10¹² × 8 ÷ 28,800 s ≈ 0.56 Gbps.

   This is a steady 0.56 Gbps, now over ExpressRoute and not the internet. Check the spare capacity on the circuit and gateway. FastPath (skipping the gateway) for private endpoints is limited GA and only on ExpressRoute Direct. So plan for the gateway to stay in the path.
6. **Safety rules.**
   - First create the endpoint and DNS. Then prove name lookup from every group of clients. Only then turn off public access.
   - Run a scheduled on-premises check that alerts if the name resolves to a public IP.

```powershell
# Shape only — check the current docs
az dns-resolver inbound-endpoint create -g rg-hub-dns --dns-resolver-name dnspr-hub-uks `
  -n in-uks --ip-configurations '[{"private-ip-address":"10.100.0.4","private-ip-allocation-method":"Static","id":"<subnet-id>"}]'
# On each on-premises Windows DNS server: forward the PUBLIC zone, not privatelink
Add-DnsServerConditionalForwarderZone -Name "blob.core.windows.net" `
  -MasterServers 10.100.0.4,10.110.0.4 -ReplicationScope Forest
```

```mermaid
sequenceDiagram
    participant U as On-premises uploader
    participant D as On-premises DNS
    participant R as Resolver inbound endpoint
    participant Z as Azure DNS with private zone
    participant P as Private endpoint
    U->>D: query claimsdrop.blob.core.windows.net
    D->>R: conditional forwarder for blob.core.windows.net
    R->>Z: resolve from the linked hub VNet
    Z-->>R: CNAME to privatelink name, A record 10.20.1.5
    R-->>D: 10.20.1.5
    D-->>U: 10.20.1.5
    U->>P: HTTPS over ExpressRoute private peering
```

**3. Key trade-offs**

- **Forwarding all of `blob.core.windows.net` to Azure** means Azure DNS answers every blob name for on-premises. That is correct, but it adds a dependency on the resolver and on ExpressRoute.
- **Hosts files** are fast, but they break without warning if the endpoint IP changes. Use them only as a short bridge.
- **The resolver is billed** per endpoint (check the pricing page). But it replaces DNS forwarder VMs that you would otherwise have to patch.
- **The dependency on the on-premises link is real.** An ExpressRoute outage now stops uploads instead of only slowing them. Also make the circuit resilient (see [Q109](#sa-m03/h-q109-single-region-hub-becomes-a-three-region-outage)).

#### Follow-up question and quick answer

> **Follow-up:** Another team asks you to forward `privatelink.blob.core.windows.net` from on-premises instead, "to keep it narrow". Why not?
>
> **Quick answer:** Clients ask for the public name, so that query goes to internet DNS. The DNS server there usually follows the alias itself and returns the public answer in one reply. So the `privatelink` forwarder may never be used. It depends on how your DNS server follows CNAMEs. Learn requires the forwarder on the public zone, so the whole chain is looked up inside Azure, where the private zone can be seen.

> 🔗 **Go deeper:** [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Q21. DNS Private Resolver and hybrid DNS](#az-interview-tier2/h-q21-what-does-azure-dns-private-resolver-do-and-how-do-you-design-hybrid-dns-with-on-premises)

### Q111. One hub zone breaks 40 partner storage accounts

> **Scenario.** A shop's platform team creates a privatelink.blob.core.windows.net private DNS zone in the hub for one new storage account. The next night, backups to 40 partner storage accounts without private endpoints fail with name lookup errors. Why did one zone break other accounts? What are your options?

> **The idea:** A private DNS zone answers for a whole family of names. Creating one can change how your network looks up accounts that you don't own.

#### Architectural answer

**1. Root cause / core challenge**

The partner accounts are linked to yours: they share the same set of names. "Without private endpoints" really means without private endpoints *in your network*. Each partner has private endpoints in its own VNets, and Azure shows that in public DNS.

Once an account has a private endpoint connection anywhere, its public name gets a CNAME into the privatelink subdomain:

`partner01.blob.core.windows.net` → `partner01.privatelink.blob.core.windows.net` → public blob front end

Until last night, your resolvers followed that chain to a public IP. Now the hub VNet is linked to a private zone with exactly that name. Your resolver sends every query from that VNet to 168.63.129.16 (Azure's DNS address).

Azure DNS answers from the linked zone, finds no `partner01` record and returns NXDOMAIN (this name does not exist).

Learn warns about exactly this. A network that uses a private zone for a resource type can look up public resources only if they have no private endpoint connections.

How to prove it:

- From a backup VM, `nslookup partner01.blob.core.windows.net` shows the privatelink alias and then "Non-existent domain". From a laptop on the internet, the same name resolves to a public IP.
- A partner account with no private endpoint anywhere still resolves. That is your comparison sample.
- The Activity Log shows the `privateDnsZones/write` and `virtualNetworkLinks/write` on the hub a few hours before the backup time.

```mermaid
sequenceDiagram
    participant VM as Backup VM
    participant AZ as Azure DNS 168.63.129.16
    participant PUB as Public DNS
    participant PZ as Hub zone privatelink.blob
    VM->>AZ: partner01.blob.core.windows.net
    AZ->>PUB: resolve the public name
    PUB-->>AZ: CNAME partner01.privatelink.blob.core.windows.net
    AZ->>PZ: look up partner01 in the linked zone
    PZ-->>AZ: no record, NXDOMAIN
    AZ-->>VM: NXDOMAIN, backup fails
    Note over AZ,PUB: With NxDomainRedirect, the resolver retries publicly and returns the public IP
```

**2. Production architectural fix**

1. **Reduce the harm tonight without deleting the zone.** Deleting it breaks the new account and solves nothing. Instead:
   - Turn on **Enable fallback to internet** on the hub's virtual network link. This sets `resolutionPolicy` to `NxDomainRedirect`.
   - When the private zone returns NXDOMAIN, Azure's DNS resolver tries again with the public name. It returns the public answer.
   - It is available from API version 2024-06-01, only on zones for Private Link resources. The only values are `Default` and `NxDomainRedirect`.

```bicep
resource hubLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2024-06-01' = {
  parent: blobZone                      // privatelink.blob.core.windows.net
  name: 'link-hub-weu'
  location: 'global'
  properties: {
    registrationEnabled: false
    resolutionPolicy: 'NxDomainRedirect'  // "Enable fallback to internet"
    virtualNetwork: { id: hubVnet.id }
  }
}
```

2. **Run the backups again.** Check that partner names now resolve to public IPs. Clear the cache on any custom forwarder that still holds the "does not exist" answer.
3. **Choose the long-term option for each partner.**
   - **Fallback on every privatelink link (the default).** It works for any number of partners, with no work per partner.
   - **Private endpoints from your VNet to the partner's account.** The partner approves the connection. Backup traffic stays private, and the partner can turn off public access. Use this for sensitive data. It costs IPs and needs an exemption from your policy on cross-tenant private endpoints (see [Q114](#sa-m03/h-q114-exfiltration-through-the-storage-service-tag)).
   - **Manual A records with partner public IPs.** Learn advises against this, because nothing updates the record when the public IP changes.
   - **Forwarding rules per full name** to a resolver that cannot see the zone. They work, but the list is kept by hand, and every new partner is another outage.
   - **Unlinking the zone from the hub** would cut every spoke off from your own private endpoints.
4. **Safety rules.**
   - Make `NxDomainRedirect` the default in the platform module that creates privatelink zones.
   - Report any link still set to `Default`. Use the Resource Graph query that Learn publishes for `properties.resolutionPolicy`.
   - Allow privatelink zones only through the platform pipeline (see [Q112](#sa-m03/h-q112-per-spoke-sql-zones-and-stale-failover-answers)).
   - Run a test check every few minutes from each region. It looks up one known external name that uses a private endpoint, and alerts on NXDOMAIN.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Fallback to internet | One setting, fixes every partner | A missing record for *your own* account now goes to the public address instead of failing clearly |
| Private endpoint to the partner | Private path. The partner can close public access | Work with the partner, IPs, a policy exemption |
| Manual public A records | Works today | Breaks without warning when the IP changes |
| Forwarding rules per FQDN (full name) | Precise | A list kept by hand, so the next partner breaks again |

#### Follow-up question and quick answer

> **Follow-up:** Security worries that fallback hides missing private endpoint records for your own accounts. How do you keep that visible?
>
> **Quick answer:** Turn off public network access on your own accounts. Then a missing record fails with a 403 instead of quietly going public. Add two checks: a compliance report on the `DeployIfNotExists` zone-group policy, and a test that requires your own account names to resolve to private IPs.

> 🔗 **Go deeper:** [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) · [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16)

### Q112. Per-spoke SQL zones and stale failover answers

> **Scenario.** In a bank's standard Azure setup, each spoke team created its own privatelink.database.windows.net zone. Now the same SQL server gives different IPs to different callers. After a failover, on-premises report jobs use an old address. How do you manage private DNS in one place and keep it correct at scale?

> **The idea:** A private DNS zone answers only for the networks linked to it. Many zones with the same name give many different answers. Keep one, managed centrally.

#### Architectural answer

**1. Root cause / core challenge**

A private DNS zone answers only for the VNets linked to it. Ten zones with the same name hold ten different sets of answers. A caller gets the one that its VNet, or its forwarder's VNet, is linked to:

- Spoke A's zone holds the record its own private endpoint wrote.
- Spoke B made a second private endpoint to the same server, so its zone holds a different IP. Both work, so nobody noticed.
- The hub zone, which on-premises forwarders reach, holds a **hand-made A record**. Nothing updates it when the endpoint changes or is removed.

A failover (switch to the backup server) shows the problem.

- The listener `<fog-name>.database.windows.net` is a CNAME to the current primary server.
- Its TTL (how long to cache the answer) is 30 seconds. After a geo-failover, it is pointed at the other server.
- The chain then runs through the **secondary** server's `privatelink.database.windows.net` record.
- In the hub zone, someone typed that record by hand months ago. Its private endpoint has since been created again with a new IP.

On-premises jobs follow the chain correctly to a wrong answer.

How to prove it:

- From an on-premises machine, run `nslookup` on the listener before and after a test failover. Compare the final A record with the private endpoint's NIC IP.
- Use Resource Graph to count the zones and see who owns them:

```kusto
resources
| where type =~ 'microsoft.network/privatednszones'
| where name startswith 'privatelink.'
| summarize copies = count(), subs = make_set(subscriptionId), rgs = make_set(resourceGroup) by name
| where copies > 1
| order by copies desc
```

**2. Production architectural fix**

1. **Reduce the harm.** Correct the secondary server's record in the zone that on-premises reaches. Then clear the on-premises DNS caches. Do a test failover in a planned window and check every reporting machine.
2. **One zone per privatelink name.** Keep each zone once, in the connectivity subscription. Link it to the hub VNets that hold your DNS Private Resolver inbound endpoints. Spokes use the resolver as their DNS server, so they need no links of their own.
3. **Let policy write the records.**
   - Assign the ALZ (Azure landing zone) initiative *Configure Azure PaaS services to use private DNS zones*, or the `DeployIfNotExists` definitions inside it.
   - It adds a `privateDnsZoneGroup` to each private endpoint that points to the central zone.
   - Records are then created and removed together with the endpoint.
   - Give the assignment's managed identity (its own Azure account) **Private DNS Zone Contributor** on the zones' resource group, because the endpoints are in other subscriptions.
4. **Stop new copies.** Add a `Deny` policy on `Microsoft.Network/privateDnsZones` whose name contains `privatelink.`, on the landing-zone management groups. Teams set *Integrate with private DNS zone* to **No**, and policy does the rest.
5. **Move one spoke at a time.** Point the spoke's DNS at the resolver inbound IPs. Run a remediation task (a fix job), so existing endpoints get central zone groups. Compare the zones. Then delete the spoke zone and any extra endpoints to the same server.
6. **Treat failover groups properly.** Follow Learn:
   - Create a private endpoint for the primary server and one for the secondary, each in its own region.
   - Use address spaces that do not overlap.
   - Register both in the **same** zone. Each server name has exactly one record.
   - Reach the other region over your hub-to-hub path.
7. **Fix the on-premises side.**
   - Conditional forwarders for `database.windows.net` should point to resolver inbound endpoints, ideally in both regions.
   - Never keep a fixed on-premises copy of a privatelink zone.
   - Check that on-premises resolvers and long-running apps obey short TTLs. Some runtimes cache DNS for longer than 30 seconds by default, so check yours.
8. **Safety rules.** Run a failover drill every three months with a scripted on-premises `nslookup`. Alert on any privatelink record set that a zone group did not create.

**3. Key trade-offs**

- **Central zones with DINE** (`DeployIfNotExists` policy) give one set of answers and automatic clean-up. The cost is a dependency on the platform team, and a few minutes' wait for each new endpoint.
- **Teams lose self-service DNS.** Give them a way to ask for special cases.
- **One zone means one answer per name.** Different IPs per region for the same server need separate DNS views per region and records kept by hand. Do that only if delay requires it.
- **The deny policy** breaks vendor templates that create their own zones. Use exemptions with an end date.

#### Follow-up question and quick answer

> **Follow-up:** After buying a company, two subscriptions sit in a different Entra tenant (a separate identity directory). Can they use your central zones?
>
> **Quick answer:** Not through the zone group policy, which works inside your tenant's management groups. Make their spokes use your resolver as their DNS server, so they read your central zones. Then write their records with a pipeline identity that has Private DNS Zone Contributor on the zones, until the tenants are merged.

> 🔗 **Go deeper:** [Centralised zones, and Azure Policy to fill them](#az-private-endpoints-dns/h-centralised-zones-and-azure-policy-to-fill-them) · [Azure Policy: deployIfNotExists for zone groups](#az-private-endpoints-dns/h-azure-policy-deployifnotexists-for-zone-groups) · [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders)

### Q113. Proving SQL private endpoint traffic crosses the firewall

> **Scenario.** A health scheduling software company must show an auditor that all traffic to its Azure SQL private endpoint goes through the hub firewall. The spoke already has a 0.0.0.0/0 route to the firewall, but the firewall logs show no SQL traffic. Why, and exactly what do you change?

> **The idea:** The most exact route wins. A private endpoint adds a route for its single address, which beats your default route to the firewall.

#### Architectural answer

**1. Root cause / core challenge**

The cause is longest prefix match (the most exact route wins). A private endpoint adds a **/32 system route** (a route for one single IP) for its IP into its VNet. In practice you also see it in directly peered VNets such as the hub.

A `/32` always beats `0.0.0.0/0`. So app traffic goes straight to the endpoint, and the firewall never sees it.

Learn says clearly that a default route will not override private endpoint routes. To override one, you need both of these:

- A UDR (your own route rule) that is **no wider than the address space of the VNet that holds the endpoint**.
- Private endpoint network policies for route tables turned on for the endpoint's subnet. The default is `Disabled`.

There is a second trap after you fix the route. A private endpoint ignores UDRs when it replies. Suppose the firewall does not use SNAT (rewriting the source address). Then the reply goes straight back to the client, and the firewall sees only half of each connection.

How to prove it:

- `az network nic show-effective-route-table` on an app VM shows a `/32` for the endpoint IP next to the `0.0.0.0/0` UDR.
- `az network watcher show-next-hop` to the endpoint IP does not return the firewall.
- The subnet's `privateEndpointNetworkPolicies` is `Disabled`.

**2. Production architectural fix**

1. **Put the endpoints apart.** Put private endpoints in their own subnet, for example `10.20.4.0/24`, not in the app subnet. One route then covers every endpoint, and you stay well under the limit of 400 routes per table. A separate private endpoint VNet behind the hub scales best.
2. **Turn on network policies** on that subnet with `privateEndpointNetworkPolicies = RouteTableEnabled`, or `Enabled` if you also want NSGs. Use Bicep or PowerShell for this, because the CLI flag can only turn both policies on or off together.
3. **Add an exact route on the app subnet:** `10.20.4.0/24` → *Virtual appliance* → the firewall's private IP. Add the same route on the **GatewaySubnet** route table, so on-premises callers are inspected too.
4. **Keep both directions on the same path.** Choose one of these:
   - **Application rule (MSSQL, FQDN).** An FQDN is a full host name. Azure Firewall always uses SNAT on application rules, and Learn prefers this option. SQL FQDN filtering works only with the **Proxy** connection policy (all traffic goes through a SQL gateway) on port 1433.
   - **Network rule.** If you keep Redirect (the client connects directly after the first step), use a network rule to the endpoint IP. Allow TCP 1433–65535, because Redirect through a private endpoint uses that range. Then set the policy's SNAT private ranges to `255.255.255.255/32`, which means always SNAT. That setting affects *every* network rule, so check what else changes.
5. **Check it:** `show-next-hop` now returns `VirtualAppliance` and the firewall IP.
6. **Collect the proof for the auditor.**
   - Route tables and subnet policy, exported from IaC.
   - Firewall logs showing the allowed connections.
   - **Proof that nothing else gets in:** SQL Auditing `client_ip` and VNet flow logs on the endpoint subnet show *only* AzureFirewallSubnet addresses as sources.

```kusto
// Shape only — check the current docs for resource-specific table columns
AZFWNetworkRule
| where TimeGenerated > ago(30d)
| where DestinationIp == "10.20.4.5" and DestinationPort between (1433 .. 65535)
| summarize flows = count(), first = min(TimeGenerated), last = max(TimeGenerated)
    by SourceIp, Action
| order by flows desc
```

7. **Safety rules.**
   - Use Azure Policy to block private endpoint subnets whose `privateEndpointNetworkPolicies` is `Disabled`.
   - Create the routes centrally with AVNM UDR management, as in [Q101](#sa-m03/h-q101-deleted-spoke-peering-breaks-30-services).
   - Alert when the endpoint subnet's flow logs show any source outside AzureFirewallSubnet.

```mermaid
flowchart LR
    subgraph spoke["Spoke VNet 10.20.0.0/16"]
        APP["App subnet<br/>UDR 10.20.4.0/24 to 10.0.1.4"]
        PE["Private Endpoint<br/>10.20.4.5, RouteTableEnabled"]
    end
    subgraph hub["Hub VNet"]
        FW["Azure Firewall<br/>10.0.1.4, SNAT"]
    end
    SQL["Azure SQL Database"]
    APP -->|"1. /24 UDR beats the /32"| FW
    FW -->|"2. source is now the firewall"| PE
    PE --> SQL
    PE -.->|"3. reply returns to the firewall"| FW
```

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Application rule with Proxy | Filtering by full name, automatic SNAT | Proxy adds delay and depends on the SQL gateway. Learn recommends Redirect for production |
| Network rule with Redirect and SNAT | Best SQL speed | Rules use IPs and a wide port range. "Always SNAT" applies to all network rules |
| SNAT at all | Both directions match, so the firewall can track them | SQL sees the firewall IP. To know which client did what, you need firewall logs |
| Inspection at all | Proof for the audit, IDPS (attack detection) on Premium | Firewall data-processing charges and an extra hop on every query |

#### Follow-up question and quick answer

> **Follow-up:** Could you meet the requirement with NSGs on the private endpoint and skip the firewall?
>
> **Quick answer:** NSGs (with `NetworkSecurityGroupEnabled`) give you allow and block rules on IP and port (L4), plus flow logs. That proves *who may connect*. It does not prove that traffic was *inspected*. If the audit rule says "passes through the firewall", you need the route. Also use NSGs on the endpoint subnet as an extra layer of protection.

> 🔗 **Go deeper:** [Private endpoint network policies: NSGs and UDRs](#az-private-endpoints-dns/h-private-endpoint-network-policies-nsgs-and-udrs) · [How a packet really flows](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop)

### Q114. Exfiltration through the Storage service tag

> **Scenario.** A security tester copies 5 GB from a locked-down spoke at a savings and loan society to a storage account in an outside tenant. NSGs allow outbound only to the Storage service tag, and every internal account uses private endpoints. How did the data leave, and how do you close that path?

> **The idea:** A **service tag** is a list of Azure address ranges, not a list of your accounts. Allowing it also allows storage in other people's tenants.

#### Architectural answer

**1. Root cause / core challenge**

A service tag is a list of IP address ranges, not a list of *your* accounts. `Storage` covers the public entry points of every storage account in Azure, in any tenant. The tester created an account in their own tenant.

They got a SAS (a temporary access token) for it, and ran `azcopy` (a copy tool) to it on port 443. The NSG saw an allowed destination. Learn says it clearly: a service tag limits traffic to Storage regions, but still allows any account in them.

The rule was also useless. Internal accounts are behind private endpoints. That traffic goes to private IPs, which are in the `VirtualNetwork` tag, not in `Storage`. Then one of two routing facts let the data out:

- **No UDR**, or default outbound (Azure's automatic internet access). So traffic left directly.
- **A `Microsoft.Storage` service endpoint on the subnet** (a direct path to the service). Service endpoint routes override UDRs and BGP routes for the service's address ranges. So even a `0.0.0.0/0` route to the firewall is skipped.

How to prove it:

- Effective routes on the VM show Storage ranges with next hop `VirtualNetworkServiceEndpoint` or `Internet`.
- VNet flow logs or Traffic Analytics show about 5 GB to a Storage IP that is not one of your private endpoints.
- The firewall logs show nothing, which confirms that the firewall was skipped.

**2. Production architectural fix**

1. **Contain it.** Remove the outbound `Storage` allow rule and block `Internet` clearly. First check 14 days of flow logs for real users of public storage. Typical ones are VM extension downloads, diagnostics or a partner's file drop.
2. **Make Private Link the only way to Storage.** Workload subnets need only `VirtualNetwork` on port 443 to the private endpoint subnet. Remove `Microsoft.Storage` service endpoints from subnets that do not need them. Then the `0.0.0.0/0` UDR to the hub firewall applies again.
3. **Allow only the public storage you really need.**
   - **Service endpoint policies.** Attach a policy that lists the exact account resource IDs, or a subscription or resource group.
     - It is an *allow* list, and once attached it applies everywhere.
     - It needs the Storage service endpoint on the subnet.
     - It does not cover managed storage accounts or managed services deployed into the subnet.
     - It does nothing for on-premises traffic.
   - **Azure Firewall application rules** with exact full names such as `partnerdrop.blob.core.windows.net`, never `*.blob.core.windows.net`. Standard filters on the TLS SNI (the host name sent when connecting). Premium with TLS inspection can filter on the full URL.

```bash
# Shape only — check the current docs
az network service-endpoint policy create -g rg-spoke7 -n sep-spoke7 -l uksouth
az network service-endpoint policy-definition create -g rg-spoke7 \
  --policy-name sep-spoke7 -n allow-approved --service Microsoft.Storage \
  --service-resources /subscriptions/<sub>/resourceGroups/rg-data/providers/Microsoft.Storage/storageAccounts/stapproved01
az network vnet subnet update -g rg-spoke7 --vnet-name vnet-spoke7 -n snet-app \
  --service-endpoints Microsoft.Storage --service-endpoint-policy sep-spoke7
```

4. **Close the next hole before the tester finds it.** With Storage blocked, another way remains. A dishonest staff member with rights to join subnets can create a private endpoint in *your* VNet to *their* account. Then they approve it in their own tenant.
   - Assign the CAF (Cloud Adoption Framework) deny policy at the top management group, with exemptions. It blocks private endpoints whose target is outside the endpoint's subscription.
   - Add the opposite rule too: block approval of connections *to* your services from endpoints in other subscriptions.
5. **Safety rules.**
   - Use Azure Policy on `securityRules` to block NSG rules that allow outbound to `Storage`, `Sql` or `AzureCloud` in workload landing zones.
   - Watch for large copies, like SAS and azcopy uploads, in VNet flow logs. Alert on more than an illustrative 500 MB an hour to any Storage IP outside your private endpoint ranges.
   - Repeat the pen test (security attack test) after the change.

**3. Key trade-offs**

| Control | Stops | Does not stop | Cost |
|---|---|---|---|
| Private Link only | Any traffic out to public Storage | Unwanted private endpoints to other tenants, unless policy blocks them | Endpoints, DNS, IPs |
| Service endpoint policies | Unlisted accounts from that subnet | Services other than storage. On-premises traffic | Free, but breaks easily with managed services |
| Firewall FQDN rules | Unlisted names, with logs | Misuse of allowed accounts | Firewall processing. Premium for URL filtering |
| Deny policy for cross-tenant private endpoints | Data theft through a private endpoint connection | Data theft over other protocols | Portal approvals stop working. Use CLI or ARM |

#### Follow-up question and quick answer

> **Follow-up:** Data scientists say they must send datasets to a partner's tenant every week. How do you allow it without opening the hole again?
>
> **Quick answer:** Give that transfer its own path. Use one subnet, or a managed job, with a service endpoint policy or firewall rule that names the partner's single account. Add a private endpoint to the partner's account under a reviewed policy exemption. Log every transfer, and give the exemption an owner and an end date.

> 🔗 **Go deeper:** [Three ways to make PaaS private](#az-private-endpoints-dns/h-three-ways-to-make-paas-private-and-why-they-re-not-the-same-thing) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop)

### Q115. Private or service endpoints for 300 resources

> **Scenario.** A manufacturing group must lock down 300 PaaS resources across 50 subscriptions. The network team wants private endpoints for everything. App teams want service endpoints because they are free and simpler. Factories need access to about a third of the resources. Which do you choose, resource by resource, and why?

> **The idea:** A private endpoint gives a resource a private address. A service endpoint keeps the public address but lets it trust your subnet. They solve different problems.

#### Architectural answer

**1. Root cause / core challenge**

The two options solve different problems. So using only one of them for everything is wrong, whichever one you pick.

- **A service endpoint** keeps the resource on its **public** address. It changes the caller's source IP to its private VNet address. So the resource can allow that subnet with a VNet rule. DNS still returns the public IP. There is no extra charge.
- **A private endpoint** gives the resource a private IP in your VNet. You pay by the hour and per GB processed (see the Private Link pricing page). It needs DNS and address space.

Three facts from Learn decide most of the 300:

1. Service endpoints **cannot carry on-premises traffic**. The only way to let the factories in would be to allow their public NAT IPs, which destroys the lockdown. That decides the roughly 100 resources that factories use.
2. For **Azure SQL**, a service endpoint works only inside the VNet's region. You cannot turn on Microsoft-managed failover for failover groups whose servers use VNet rules.
3. A service endpoint lets a subnet reach **any** instance of that service, including other tenants' instances. Only Storage has an allow list, through service endpoint policies (see [Q114](#sa-m03/h-q114-exfiltration-through-the-storage-service-tag)).

Also note this. A resource that uses service endpoints cannot have **public network access disabled**, because that traffic still arrives at the public address. If the audit rule is "public access disabled", only Private Link passes it.

How to sort them:

- Export the 300 resources from Resource Graph.
- Match them with 30 days of flow logs and service logs (source IPs and regions).
- Add each resource's data sensitivity tag.

**2. Production architectural fix**

1. **Apply one decision rule to each resource, in this order.**

| Test | Choice |
|---|---|
| Factories or other on-premises callers (about 100) | Private endpoint |
| Service does not support service endpoints, or offers VNet injection (runs inside your VNet) instead | Private endpoint (or injection) |
| Callers in other regions, or SQL failover groups | Private endpoint in each region that needs it |
| Secret or regulated data, or "public access disabled" required | Private endpoint, public access disabled |
| Azure only, same region, low sensitivity, high volume (logs, build caches, staging) | Service endpoint, plus a service endpoint policy for Storage |

2. **Do not use both on one resource.** A resource may already have a private endpoint in the central zone. Then Azure clients that use your resolver get the private IP anyway. The service endpoint only adds a second, unused path to audit.
3. **Build the private endpoint platform once:**
   - Central privatelink zones.
   - `DeployIfNotExists` zone groups.
   - A block on teams creating their own zones.
   - A `/24` private endpoint subnet per spoke.
   - Conditional forwarders from the factories to resolver inbound endpoints in two regions.

   See [Q112](#sa-m03/h-q112-per-spoke-sql-zones-and-stale-failover-answers) and [Q111](#sa-m03/h-q111-one-hub-zone-breaks-40-partner-storage-accounts).
4. **Control the service endpoint group with policy too.**
   - Require `defaultAction: Deny` with VNet rules.
   - Audit subnets that turn on service endpoints without an endpoint policy (Storage).
   - Plan within the limits. A storage account accepts up to 400 VNet rules. `Microsoft.Storage` covers only accounts in the same region, unless you use `Microsoft.Storage.Global`.
5. **Roll out in groups.**
   - First the resources that factories use, because they drive the DNS work.
   - Then the regulated ones.
   - Then move the low-risk group to service endpoints.
   - After each group, test the factories' name lookup and the app paths again.
6. **Review every year.** *Standard service endpoint*, which adds network security perimeter support, is in public preview (not fully released). Check the current docs before you depend on it.

**3. Key trade-offs**

- **Private endpoints everywhere** gives the same controls everywhere and passes any audit. The cost is hourly and per-GB charges on 300 endpoints, about 300 IPs, and a critical dependency on DNS, as Q111 showed.
- **Service endpoints everywhere** is free and simple. But the factories cannot use it, and it leaves a data theft path for every service except Storage.
- **The mix** puts private endpoints on the roughly 100 factory resources and the regulated ones. Service endpoints cover the rest: high volume and low risk. You must teach and control two patterns. It is worth it when the service-endpoint group carries so much data that per-GB charges matter.
- **Choose differently** in two cases: the factories move to sending data in a cloud-native way, or the regulator requires public access disabled everywhere. In both cases, use private endpoints for all of them.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for the cost difference. How do you estimate it without guessing?
>
> **Quick answer:** Count the endpoints for each option. Take the monthly GB per resource from 30 days of storage, SQL and flow-log metrics. Price both from the Private Link pricing page and the calculator. Show the cost difference next to the risk each option leaves open, not as a saving on its own.

> 🔗 **Go deeper:** [Three ways to make PaaS private](#az-private-endpoints-dns/h-three-ways-to-make-paas-private-and-why-they-re-not-the-same-thing) · [AZ-305 decision matrix](#az-private-endpoints-dns/h-az-305-decision-matrix) · [Limits that bite at scale](#az-private-endpoints-dns/h-limits-that-bite-at-scale)

### Q116. Per-tenant private endpoints exhaust the subnet

> **Scenario.** A B2B software company creates a private endpoint per customer (tenant) for each customer's own storage and Key Vault. At 240 tenants, adding a new one fails because the private endpoint subnet has no free IPs. Sales expects 2,000 tenants next year. How do you redesign the separation model and the address plan?

> **The idea:** A private endpoint separates networks, not customers. Identity and permission checks separate tenants, so you may not need one endpoint for each tenant.

#### Architectural answer

**1. Root cause / core challenge**

The design mixes up two things: separating networks and separating tenants (customers). The private endpoints are in *your* VNet, and only *your* app servers use them. They make each tenant's resources private.

But they do not stop tenant A's request from reading tenant B's data. Identity and permission checks do that. So the number of private endpoints (PEs) grows with tenants, with no security gain.

Do the maths (the subnet size is illustrative):

- 240 tenants × 2 PEs (blob and vault) = 480 IPs.
- A /23 has 512 addresses. Azure keeps 5, so 512 − 5 = 507 are usable.
- Add a few PEs for shared services, and it is full.
- 2,000 tenants × 2 = **4,000 PEs**.
- Learn limits private endpoints to **1,000 per VNet** and **4,000 across peered VNets**. A bigger subnet does not help, because you hit the VNet limit first.
- Each extra storage sub-resource (dfs, queue, file) is another PE.
- Storage accounts are limited to **250 per region per subscription** by default (1,000 if you ask). So 2,000 separate accounts need several subscriptions anyway.

How to prove it: count PEs per VNet with Resource Graph. Check the subnet's free IPs. Then find the failed `privateEndpoints/write` from the sign-up pipeline in the Activity Log.

**2. Production architectural fix**

1. **Unblock new tenants today.** Add a second address range to the VNet, and a new PE subnet for new tenants. This gives you weeks, not a year, because the limit of 1,000 per VNet still applies.
2. **Split tenants into two levels.**
   - **Pooled (shared, the default).**
     - Use a few shared storage accounts, with tenants spread across them (sharding) and a **container per tenant**.
     - The app issues **user delegation SAS** tokens limited to one container. It signs them with its managed identity, not account keys.
     - Where each tenant has its own identity, add ABAC conditions (rules based on attributes) on the container name.
     - Use an **encryption scope per tenant** with a customer-managed key, so you can cancel one tenant's key.
     - Use a **shared vault per stamp** (a full copy of the system). Start secret names with the tenant name, and check permission for every request against the tenant.
     - Use envelope encryption (a key that protects other keys), so tenant keys do not hit vault request limits.
     - There is one PE per shared account or vault. So you have tens of PEs in total, not thousands.
   - **Siloed (separate, a paid premium level).** A separate storage account and vault per tenant, for contracts that require it. This includes customer-managed keys in the customer's own vault.
3. **Put separate tenants in deployment stamps.**
   - Use one subscription and one spoke VNet per stamp, with a /22 PE subnet (1,019 usable).
   - Keep each stamp well below the limits, for example 400 separate tenants (800 PEs) per stamp.
   - That also keeps each subscription under the storage account limit.
   - Do not peer the stamps with each other. Then the limit of 4,000 across peered VNets never applies.
4. **Plan address space for whole stamps, not single subnets.** Reserve a block of stamp size from the platform IPAM (IP address planning tool), for example a /20 per stamp. Then a new stamp is just a pipeline run, with no IP changes.
5. **Add the safety rule.** Run the Resource Graph query below daily. Alert at 70% of the limit of 1,000 per VNet, and at 80% of the subnet's IPs.

```kusto
resources
| where type == "microsoft.network/privateendpoints"
| extend subnetId = tostring(properties.subnet.id)
| extend vnetId = substring(subnetId, 0, indexof(subnetId, "/subnets/"))
| summarize pes = count() by vnetId
| extend pctOfVnetLimit = round(100.0 * pes / 1000, 1)
| order by pes desc
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Shared storage and vaults | Few PEs, cheap, fast sign-up | A problem affects more tenants. Containers share the account's speed limits, so a very busy tenant must be moved |
| Separate level in stamps | Strong separation, separate keys, easy to explain to auditors | PE hours per tenant, more subscriptions, more operations work |
| Bigger PE subnet only | Quick | Hits the limit of 1,000 per VNet soon after |
| Vaults owned by tenants (CMK, their own keys) | The tenant controls when to cancel access | The tenant can break you by changing their network rules |

Choose more separate tenants when the law requires it. But put a price on it, so that sales sells this level and does not give it away free.

#### Follow-up question and quick answer

> **Follow-up:** A large customer says their data must never share a storage account with anyone. Does that force you back to one PE per tenant for everyone?
>
> **Quick answer:** No. That customer buys the separate level in a stamp, with their own account, vault and PE. Everyone else stays shared. The level is a setting on each tenant in the tenant catalogue (the list of tenants), and the sign-up pipeline reads it.

> 🔗 **Go deeper:** [Limits that bite at scale](#az-private-endpoints-dns/h-limits-that-bite-at-scale) · [CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo) · [Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps)

### Q117. Recovering caller identity behind Private Link service

> **Scenario.** A market data company shares its API with 60 business customers through Private Link service. Customers connect fine, but per-customer IP allow lists and rate limits stopped working. Every request now comes from an IP in your own NAT subnet. How do you find the caller's identity again and redesign the controls?

> **The idea:** Private Link service rewrites the source address. Your service sees your own NAT addresses, so address-based rules can no longer tell customers apart.

#### Architectural answer

**1. Root cause / core challenge**

Private Link service (your own service, offered privately) performs NAT (it rewrites addresses). Learn says clearly that the NAT IP from your VNet "displays as source IP for all packets received by your service". A PLS (Private Link service) can have at most **8 NAT IP configurations**.

So 60 customers shrink into a few source addresses. Two failures follow:

- **Allow lists.** Every customer now matches the same entry. So the rule either allows everyone or blocks everyone.
- **Rate limits** (maximum requests in a time). Limits counted per IP become one shared count. A burst from one customer slows the other 59.

Even the original client IP would not be enough. It is a private address in the *customer's* VNet, and customers reuse the same RFC 1918 (private) ranges. `10.0.0.10` at customer A and `10.0.0.10` at customer B are different callers. So identity must come from the connection or from sign-in, not from the IP alone.

How to prove it: the API logs show `remote_addr` only inside the NAT subnet. The per-IP rate-limit counters show a few keys with very large counts.

**2. Production architectural fix**

1. **Turn on TCP Proxy Protocol v2 on the PLS.** This adds a small header before the data.
   - The header carries the original client IP and a custom TLV (an extra type, length and value field).
   - The field has type `0xEE` (PP2_TYPE_AZURE), subtype `0x01`, then the **LinkID** of the private endpoint, in 4 bytes, little-endian.
   - The same value appears as `linkIdentifier` on the PLS's `privateEndpointConnections`.
2. **Prepare the receivers first.** Learn warns about these:
   - Requests fail if PPv2 is on and the backend does not read it, or the other way round.
   - The header is also added to **health probes**.
   - The setting applies to *every* PLS that shares that load balancer or backend pool.

   So do this:
   - Deploy a **new backend pool** with a proxy layer (NGINX, HAProxy or Envoy) that requires PPv2 and reads the TLV.
   - Put it behind a **new frontend IP and a new PLS** with PPv2 on.
   - Customers create a new private endpoint to the new alias (the service's name) and move one by one. Remove the old PLS when it has no connections.
3. **Build the tenant list at approval time.** Use approval through the API, not auto-approval, for external subscriptions. The approval function checks who is asking. It then records `linkIdentifier → tenantId` in the tenant catalogue. An unknown LinkID gets a 403.
4. **Rebuild the controls on (tenant, IP), not just IP.**
   - The proxy removes any incoming `X-Tenant-Id` header. It then sets its own from the LinkID list and passes on the client IP too.
   - Allow lists become one list per tenant, checked only for that tenant. This handles overlapping ranges.
   - Rate limits are counted per tenant plus API client. For example, use APIM `rate-limit-by-key` with the tenant header as the counter key.
5. **Make sign-in the main check.** Use mTLS (both sides show certificates) or OAuth client credentials per customer. Check that the tenant in the token matches the tenant of the LinkID. Treat the network identity as a second check, not the only one.
6. **Watch capacity.** Each NAT IP gives 64,000 TCP connections per backend VM. Alert on the PLS *NAT Ports Usage* metric.

```bash
# Shape only — check the current docs for flag and property names
az network private-link-service create -g rg-api -n pls-api-v2 \
  --lb-name lb-api --lb-frontend-ip-configs fe-v2 \
  --vnet-name vnet-api --subnet snet-pls-nat \
  --enable-proxy-protocol true
az network private-link-service show -g rg-api -n pls-api-v2 --query \
  "privateEndpointConnections[].{pe:privateEndpoint.id, link:linkIdentifier, state:privateLinkServiceConnectionState.status}"
```

**3. Key trade-offs**

- **A second PLS alongside the old one.** Safe and you can go back. But every customer must create a new private endpoint, which takes weeks to organise. Turning PPv2 on for the existing PLS avoids that. But if anything does not match, every request and probe fails at once.
- **Proxy layer.** One more hop and part to run. But it is the only place that can read the PROXY header.
- **Application Gateway with Private Link** is the other choice for HTTP APIs.
  - It adds an `X-Azure-PrivateEndpoint-ID` header with the LinkID as a decimal number, so you do not need to read PPv2.
  - It does not add the header to Layer 4 TCP/TLS proxy traffic.
  - Customers would still need new endpoints.
- **The LinkID list** needs upkeep. Remove the entry when you reject or delete a connection, so an old entry cannot give access.

#### Follow-up question and quick answer

> **Follow-up:** A customer says, "Just allow our NAT range like before." Why is that not safe any more?
>
> **Quick answer:** Their private range almost certainly overlaps another customer's. An IP rule without the tenant could let customer B's machine match customer A's allow list. Check each IP rule only after the LinkID has told you the tenant, and the token must agree.

> 🔗 **Go deeper:** [Rate limiting: the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer) · [Design tenant isolation and noisy-neighbour protection](#dp-interview-principal/h-q52-trisha-s-promotion-slows-down-every-other-buyer-design-tenant-isolation-and-noisy-neighbour-protection)

### Q118. Single-region DNS resolver takes down plants

> **Scenario.** A manufacturer points its on-premises DNS conditional forwarders at a DNS Private Resolver inbound endpoint in one Azure region. That region has an incident. Factory systems then cannot find private endpoints even in the healthy region, and production stops for 40 minutes. How do you make DNS lookup survive losing a region?

> **The idea:** DNS Private Resolver lives in one region. If all lookups go there, losing that region stops name lookup everywhere. DNS needs a second region too.

#### Architectural answer

**1. Root cause / core challenge**

DNS was the only part that lived in one region. The rest of the design used two. Learn says directly that DNS Private Resolver "is a single-region service".

If the region is down, the resolver is down. It is spread across zones (data centres in one region) automatically, so losing one zone was not the risk. Losing the region was.

Private DNS zones are global resources, and the healthy region's private endpoint records were still there. But every on-premises lookup went through one inbound endpoint (the address that receives queries). So nothing could read them. Three hidden links are usually found here:

- **One forwarder target.** The conditional forwarders (rules that send some names to another DNS server) list only region A's inbound IP.
- **One network path.** Even with a second IP, on-premises may reach region B's hub only through region A's ExpressRoute gateway or hub.
- **Azure clients too.** Spokes in region B whose custom DNS points to region A's inbound endpoint fail the same way.

How to prove it: during the incident, `nslookup <pe-name> <regionA-inbound-ip>` timed out from a plant. The on-premises DNS logs show the forwarder timing out. Later, check that the zones are linked only to region A's hub.

**2. Production architectural fix**

1. **Deploy a resolver in each region.** Put an inbound endpoint (with a static IP) in each hub. Create both from the same IaC module.
2. **Link every privatelink zone to both hub VNets.** An inbound endpoint answers only from zones linked to its own VNet. Put the zone links inside the zone module, so a new zone cannot be released with only one link.
3. **Make each site use its nearest region first.** The Learn failover tutorial lists both inbound IPs on the conditional forwarder, and each on-premises site prefers its nearest region. Windows tries forwarders in order. It does **not** take turns between them.
4. **Work out the failover delay.**
   - Windows conditional forwarders have a default `ForwarderTimeout` of 5 s and `RecursionTimeout` of 8 s.
   - So the second target is tried at about 5.5 s, and only two targets fit in the time.
   - Plant machines retry on their own schedule (Windows at 1, 2, 4 and 4 s). So most lookups succeed, but slowly.
   - Do not cut the timeout a lot. Learn says to keep Windows forwarding timeouts to Azure DNS above 4 s. Otherwise privatelink names can resolve to public IPs.
   - Let the on-premises DNS cache cover the gap.
5. **Make the network path separate.** Each hub needs its own ExpressRoute gateway connection, ideally from both circuits. Then region B can be reached when region A's hub is gone.
6. **Do the same for Azure clients and rulesets** (sets of forwarding rules). Set each spoke's custom DNS to its local inbound endpoint first and the other region second. Rulesets belong to one region and cannot link across regions. So deploy a copy of each ruleset in each region from one source.
7. **Prove it with a failure drill.** Block region A's inbound IP at the on-premises firewall for one plant. Measure lookup time and success, and compare with the RTO (the longest allowed downtime).

```mermaid
flowchart LR
    subgraph onp["Plant and datacentre"]
        DNS["On-prem DNS<br/>forwarder order: A, then B"]
    end
    subgraph ra["Region A hub"]
        IA["Inbound endpoint A"]
    end
    subgraph rb["Region B hub"]
        IB["Inbound endpoint B"]
    end
    Z["Private DNS zones<br/>linked to both hubs"]
    DNS -->|"ExpressRoute to A"| IA
    DNS -.->|"ExpressRoute to B, used when A times out"| IB
    IA --> Z
    IB --> Z
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Resolver per region | Survives the loss of a region | A second resolver and endpoint to pay for, plus ruleset copies to keep the same |
| Default Windows timeouts | Correct privatelink answers | Failover lookups take about 5.5 s |
| Shorter forwarder timeout | Faster failover | Risk of public answers and SERVFAIL (lookup failed) under load |
| On-premises DNS appliances with health checks | Switch target in under a second | Extra product and cost. Worth it for plants whose OT (factory control) systems have short timeouts |

#### Follow-up question and quick answer

> **Follow-up:** Region A comes back, but its private endpoints were rebuilt with new IPs during recovery. What breaks?
>
> **Quick answer:** Nothing in the DNS design, as long as the zone groups manage the records. Creating the endpoints again rewrites the A records, and both resolvers read the same global zones. What breaks are caches that hold the old IPs. So keep privatelink TTLs (cache times) short, and clear on-premises caches in the recovery steps.

> 🔗 **Go deeper:** [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders) · [Q47. DNS for 40 spokes, two regions and Leeds](#az-interview-tier3/h-q47-aethercorp-has-40-spokes-two-regions-and-the-leeds-datacentre-design-dns-so-private-endpoints-resolve-correctly-everywhere)

### Q119. DNS forwarding loop between resolver and on-premises

> **Scenario.** A university forwards its campus domain from a DNS Private Resolver outbound ruleset to on-premises DNS, which forwards privatelink zones back to the resolver. Someone adds a broad forwarding rule. Lookups then take 3 to 5 seconds and some time out. Explain the root cause and the safety rules you add.

> **The idea:** Forwarding rules say which server answers which names. If two systems forward the same names to each other, a lookup goes round in a loop.

#### Architectural answer

**1. Root cause / core challenge**

Two sets of forwarding rules now claim the same names. The ruleset is linked to the hub VNet that holds the inbound endpoint. That was harmless while it held only the campus domain.

Learn says that if a ruleset is linked to the hub, "all DNS traffic sent to the inbound endpoint is processed by the ruleset".

The new wide rule (say `core.windows.net.`, illustrative) points to on-premises. Now follow a query for a name that the hub's linked private zones do not answer directly. This includes the public `blob.core.windows.net` names that on-premises forwards to Azure. It also includes any privatelink zone not linked to the hub:

1. On-premises forwards it to the inbound endpoint.
2. The ruleset matches the wide rule by longest suffix (the longest matching name ending). It sends the query out through the outbound endpoint to on-premises.
3. On-premises forwards it to the inbound endpoint again.

DNS does not count hops. So each server waits for the next one until a forwarder times out. Windows conditional forwarders wait 5 s by default, and clients retry at 1, 2 and 4 s. That explains the 3–5 s delay, with SERVFAILs (lookup failed) when the 8 s recursion timeout ends.

How to prove it: look in on-premises DNS debug or analytical logs. The same name arrives from the outbound endpoint's subnet and leaves to the inbound endpoint IP, again and again. In Azure, DNS security policy query logs on the hub VNet show the same pattern.

```mermaid
sequenceDiagram
    participant C as Campus client
    participant OP as On-prem DNS
    participant IE as Inbound endpoint
    participant RS as Hub ruleset
    C->>OP: query acct.blob.core.windows.net
    OP->>IE: conditional forwarder to Azure
    IE->>RS: hub VNet is linked to the ruleset
    RS->>OP: broad rule core.windows.net via outbound endpoint
    OP->>IE: same forwarder again
    Note over OP,IE: repeats until a forwarder timeout fires
    OP-->>C: SERVFAIL or a late answer
```

**2. Production architectural fix**

1. **Reduce the harm in seconds.** Set the wide rule to **Disabled**. Do not delete it. This works at once and you can undo it. Then clear the on-premises DNS caches.
2. **Unlink the hub.**
   - Do not link a ruleset that forwards to on-premises to the VNet that holds the inbound endpoint.
   - The only exception: every rule is for a name that on-premises owns and never sends back.
   - Learn warns about loops for rules that point to the inbound endpoint. The same logic applies to any round trip.
   - Use two rulesets. Link a **spoke ruleset** to the spokes. For the hub, use no link, or a very small ruleset for on-premises names only.
3. **Agree who owns which names.** Each name ending has one owner.
   - On-premises forwards only Azure-owned names to Azure: privatelink zones, plus the public forwarder zones that Learn lists per service.
   - Azure forwards only campus-owned names out.
   - The two lists must never overlap.
4. **Check it in CI** (the automatic build checks). Export both lists. Fail the pipeline if any enabled rule covers a name that on-premises sends back (code below). Also flag any wildcard rule. Learn requires its target to look up public names, and it ignores some Azure reserved domains, so it can behave in surprising ways.
5. **Add policy and alerts.**
   - Azure Policy blocks rules whose `domainName` ends in an Azure service ending (shape only — check the current docs for the alias).
   - Test lookups from a plant and a spoke alert when p95 delay (95% of lookups are faster) goes above 500 ms (illustrative).

```bash
# CI gate (shape only): no enabled rule may cover a name on-prem sends back to Azure
az dns-resolver forwarding-rule list -g rg-dns --ruleset-name rs-spokes \
  --query "[?forwardingRuleState=='Enabled'].domainName" -o tsv > rules.txt
# onprem-to-azure.txt: exported conditional forwarders that target the inbound endpoints
while read -r fwd; do
  while read -r rule; do
    if [[ "$rule" == "." || "$fwd" == "$rule" || "$fwd" == *".$rule" ]]; then
      echo "LOOP RISK: rule $rule covers $fwd"; exit 1
    fi
  done < rules.txt
done < onprem-to-azure.txt
```

**3. Key trade-offs**

- **Separate hub and spoke rulesets.** This design cannot loop. But you have two rulesets to keep the same, which IaC handles.
- **CI overlap check.** Cheap, and it catches this kind of error. But only if someone keeps the on-premises export up to date. Automate the export every night.
- **Wildcard rules** (sending internet lookups through campus filtering) are valid. Keep them only in the spoke ruleset. Point them at DNS servers that never send Azure names back.

#### Follow-up question and quick answer

> **Follow-up:** The hub was linked months ago. Why did the loop not start then?
>
> **Quick answer:** A loop needs both directions to claim the same name. The campus rule covered only names that on-premises answers itself, so queries stopped there. The wide rule created the first overlap with the names that on-premises forwards back. So the safety rule checks for overlap, not single rules.

> 🔗 **Go deeper:** [Azure to on-premises: the outbound endpoint and rulesets](#az-private-endpoints-dns/h-azure-to-on-premises-the-outbound-endpoint-and-rulesets) · [Diagnostics: nslookup, dig and az CLI](#az-private-endpoints-dns/h-diagnostics-nslookup-dig-and-az-cli)

### Q120. Migrating 70 VNets to DNS Private Resolver

> **Scenario.** A travel company wants to remove four Windows DNS forwarder VMs in its hub and move 70 VNets to DNS Private Resolver. In a trial switch, half the VMs still used the old servers for two days. How do you plan the move so name lookup never stops?

> **The idea:** Changing a network's DNS servers doesn't change running machines at once. They keep the old setting until a restart or a lease renewal. Plan both to work together.

#### Architectural answer

**1. Root cause / core challenge**

Changing a VNet's DNS servers changes what Azure DHCP (automatic network settings) will give out. It does not change what running machines already have. Learn says VMs and other resources that take their DNS servers from the VNet "continue to use their current DNS settings until they're restarted".

Its fix is to restart them, or renew the DHCP lease (`ipconfig /renew` on Windows). Azure DHCP leases last a long time, so nothing fixes itself within hours. The test team changed the setting and waited.

There are three more traps:

- **DNS set on the NIC overrides the VNet setting.** Those VMs never move.
- **Platform resources.** Learn says Azure Firewall and Application Gateway need a restart. Assume that App Service VNet integration and AKS nodes also keep the old servers until they restart or are rebuilt (check the current docs for each).
- **Different answers.** The old forwarders and the new resolver may give different answers (different conditional forwarders or AD zones). Then a slow, mixed move causes wrong results, not just untidiness.

How to prove it: list the NIC overrides and the VNets' current DNS servers with the Resource Graph query below. Then turn on DNS analytical logging on the old VMs. Group by source IP to see exactly who still uses them.

**2. Production architectural fix**

1. **First, make the new setup give the same answers.**
   - Deploy the resolver with static inbound IPs, in two regions if you have two (see [Q118](#sa-m03/h-q118-single-region-dns-resolver-takes-down-plants)).
   - Export every conditional forwarder from the Windows servers, and create each again as a ruleset rule.
   - Link the privatelink zones to the resolver VNet. Do not link the hub to any ruleset that forwards to on-premises (see [Q119](#sa-m03/h-q119-dns-forwarding-loop-between-resolver-and-on-premises)).
   - Take a few hundred real names from the old logs. Compare the answers from both. Any difference stops the move.
2. **Make the old VMs pass requests on.** Point their forwarders at the inbound endpoint and remove their own conditional forwarders. Machines that are slow to move now get the same answers. So the move can be slow without being wrong.
3. **Move in groups:** 3 VNets, then 10, then the rest, grouped by owning team. For each group:
   - Set the VNet DNS list to the local inbound endpoint, then the remote one. The order matters, because Azure does not take turns between them.
   - Remove the NIC overrides.
   - Renew leases with Run Command (Windows `ipconfig /renew`; Linux depends on the distribution). Or restart in the owners' time window.
   - Restart the firewall, gateway, App Service and AKS resources that Learn and your own list name.
4. **Finish only with proof.** A group is done when the old servers log no queries from its ranges for 7 days. Then deallocate (stop) the VMs, but do not delete them, for 30 days (illustrative).
5. **Keep going back a one-line change.** The VNet DNS list is an IaC variable. To go back, undo it, renew leases, and point the old VMs back at their saved settings. Practise this on the first group.

```kusto
// Who is still pinned to old DNS? (shape only)
resources
| where type =~ "microsoft.network/virtualnetworks"
| project kind="vnet", name, dns=tostring(properties.dhcpOptions.dnsServers)
| union (resources
    | where type =~ "microsoft.network/networkinterfaces"
    | where array_length(properties.dnsSettings.dnsServers) > 0
    | project kind="nic-override", name, dns=tostring(properties.dnsSettings.dnsServers))
| where dns has_any ("10.0.1.10", "10.0.1.11", "10.0.1.12", "10.0.1.13")
```

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Pass-on stage | A mixed state is safe, so groups can move slowly | Four VMs run a few weeks longer |
| Forced lease renewal | A fast move that you can measure | Needs Run Command access to every VM, and briefly touches production |
| Move by restart only | No agent needed | Takes weeks, and you cannot prove it is finished |
| Distributed model (Azure's own DNS plus ruleset links) | No custom DNS per VNet | A different migration, still tied to leases, and more links to control (500 per ruleset) |

#### Follow-up question and quick answer

> **Follow-up:** The old forwarders were also domain controllers (the servers that run sign-in for Windows). Does that change the plan?
>
> **Quick answer:** Yes. Machines joined to the domain need the AD zones and SRV records (records that say where a service is). So add ruleset rules for the AD domain and its `_msdcs` zone that point to the DCs. Keep the DCs as DNS servers for AD. Remove only their forwarding job, not the servers.

> 🔗 **Go deeper:** [Fix 2: centralise resolution in the hub](#az-private-endpoints-dns/h-fix-2-centralise-resolution-in-the-hub) · [Q21. DNS Private Resolver and hybrid DNS](#az-interview-tier2/h-q21-what-does-azure-dns-private-resolver-do-and-how-do-you-design-hybrid-dns-with-on-premises)

### Q121. P2S contractors cannot resolve a private Key Vault

> **Scenario.** An audit at a government body finds public network access turned on again for a production Key Vault. Remote contractors on point-to-site VPN could not find its private endpoint. What is the real DNS gap? How do you give contractors private access without opening the public endpoint again?

> **The idea:** A connected VPN tunnel doesn't mean names resolve privately. The laptop uses the DNS servers in its VPN profile, so check that first.

#### Architectural answer

**1. Root cause / core challenge**

The tunnel worked, but the name lookup did not. A P2S (point-to-site: one laptop to Azure) client uses the DNS servers that its VPN profile gives it. The profile holds the VNet's custom DNS servers only if they were set *before* the profile was created.

The VPN Gateway FAQ says to create and install a new client package whenever the VNet's DNS servers change. A hub that uses Azure's own DNS puts nothing in the profile. So the laptop keeps asking its home router.

Public DNS then does exactly what Learn describes. `kv-prod.vault.azure.net` is an alias for `kv-prod.privatelink.vaultcore.azure.net`. From the internet, that chain ends at the vault's **public** IP. With public network access turned off, the vault rejects the call, whatever DNS says. Someone "fixed" the 403 (forbidden) by turning public access on again.

The gap is this. The private zone `privatelink.vaultcore.azure.net` can be asked only from inside a linked VNet, through 168.63.129.16 (Azure's DNS address). Learn says clearly that queries for private endpoints must come from a VNet linked to the zone.

P2S clients are not in any VNet. So they need a DNS forwarder that they can reach through the tunnel.

How to prove it:

- On a contractor laptop, `Resolve-DnsName kv-prod.vault.azure.net` returns a public IP. With Microsoft Entra ID sign-in, the Azure VPN Client uses NRPT rules (Windows rules for which DNS server to ask). So check `Get-DnsClientNrptPolicy`, not `ipconfig /all`.
- Key Vault `AuditEvent` logs show `CallerIPAddress` values that are home internet IPs, not the P2S address pool.
- The Activity Log shows the `Microsoft.KeyVault/vaults/write` that changed `publicNetworkAccess`.

**2. Production architectural fix**

1. **Give the tunnel a resolver.**
   - Deploy, or reuse, a **DNS Private Resolver** inbound endpoint in the hub. The hub is linked to `privatelink.vaultcore.azure.net`.
   - The endpoint's subnet must be used only by it, with a size of /28 to /24.
   - P2S clients already get a route to the hub and directly peered spokes.
   - Windows clients must download the profile again after any peering change.
2. **Send the DNS setting through the profile.**
   - Add `<dnsservers>` to the Azure VPN Client profile XML file, pointing to the inbound endpoint.
   - If possible, also add a second inbound endpoint in another region, so one regional problem does not stop name lookup.
   - Another way works too: set the hub VNet's DNS to the resolver and create the package again. But that changes name lookup for everything in the hub. This includes the gateway, which must still look up Azure endpoints.
3. **Test, prove, then close.** First, a test group gets the private IP and reads a secret over the tunnel. Then set public network access to **Disabled** again. Do not use the vault firewall with IP rules as a half solution, because contractors' home IPs change daily.
4. **Limit who can reach it.** Use Entra ID sign-in on the P2S gateway with Conditional Access (rules on who may sign in) and MFA. Limit P2S by user group. Give contractors Key Vault RBAC roles that apply to one vault only.
5. **Safety rules.**
   - At the landing-zone level, assign the built-in policy that audits or blocks Key Vault public network access (check its current name and effects).
   - Add an Activity Log alert on vault writes that change `publicNetworkAccess`.
   - Add a test check that looks up the vault name from a P2S test machine.

```xml
<!-- azurevpnconfig.xml (shape only — check the current docs) -->
<azvpnprofile>
  <clientconfig>
    <dnsservers>
      <dnsserver>10.0.10.4</dnsserver>   <!-- resolver inbound, primary region -->
      <dnsserver>10.100.10.4</dnsserver> <!-- resolver inbound, secondary region -->
    </dnsservers>
  </clientconfig>
</azvpnprofile>
```

```mermaid
sequenceDiagram
    participant C as Contractor laptop
    participant G as P2S VPN gateway
    participant R as DNS Private Resolver inbound
    participant K as Key Vault private endpoint
    C->>G: DNS query for kv-prod.vault.azure.net over the tunnel
    G->>R: forwarded to 10.0.10.4
    R-->>C: CNAME privatelink.vaultcore.azure.net, A 10.20.4.5
    C->>K: HTTPS to 10.20.4.5 over the tunnel
    K-->>C: secret returned, public access stays Disabled
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Profile `dnsservers` pointing to the resolver | No change to hub DNS, and fast to roll out | Profiles must be sent out again. macOS does not keep DNS suffixes (name endings) |
| Hub VNet custom DNS, then create the package again | One place holds the setting | Affects the gateway and every hub resource, so test it first |
| Bastion or Azure Virtual Desktop for contractors | Secrets never reach laptops | More cost, and a different way of working |

#### Follow-up question and quick answer

> **Follow-up:** All contractor DNS now goes to Azure. The security team worries that their personal browsing is now logged in your tenant. What do you do?
>
> **Quick answer:** It is a real question about handling personal data, so decide it on purpose. You may want only Azure names to go to the resolver. Then use suffix rules on the client side (test how NRPT behaves first). If not, write the logging into the contractor agreement. In both cases, keep the resolver's query logs for the same time as the VPN logs.

> 🔗 **Go deeper:** [Azure DNS Private Resolver: inbound, outbound and forwarding rulesets](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Diagnostics: nslookup, dig and az CLI](#az-private-endpoints-dns/h-diagnostics-nslookup-dig-and-az-cli)

## ExpressRoute, BGP and VPN Gateway (Q122–Q134)

**ExpressRoute** is a private link to Azure, **VPN** is an encrypted tunnel, and **BGP** shares routes between networks. These cases cover paths, limits and failures.

### Q122. Asymmetric return path across two ExpressRoute circuits

> **Scenario.** A European bank has two ExpressRoute circuits at different meeting points (peering locations). On-premises prefers circuit A, but Azure sends replies over circuit B. After maintenance, the on-premises firewall, which tracks each session, drops 30% of them. How do you set BGP so both directions agree, and how do you prove it?

> **The idea:** Each direction of traffic has its own route decision. A setting on your side steers only your traffic towards Azure, not the replies.

#### Architectural answer

**1. Root cause / core challenge**

Each direction has its own decision maker. **Local preference** (a BGP setting inside your own network) on the bank's iBGP only controls traffic from on-premises to Azure. Azure never sees it. The ExpressRoute gateway chooses the path from Azure to on-premises. Learn says it prefers these, in order of strength:

1. a **more specific prefix** (a smaller, more exact address range);
2. the higher **connection weight** (default 0) on the connection to each circuit;
3. the **shorter AS path** (the list of networks a route passes through).

If all three are equal, Azure shares traffic across up to 16 circuits using ECMP (equal-cost load sharing). Then some replies arrive on circuit B. They reach a firewall that never saw the SYN (the first message), and it drops them. A 30% loss is what partial ECMP across two edge sites looks like.

The most likely cause is that the maintenance removed the setting that broke the tie. Maybe router B came back from a template without its AS-path prepend (extra copies of your own AS number, to make a path look longer). Or someone advertised a more specific prefix on B.

Learn also warns about private endpoint traffic over ExpressRoute. Each 5-tuple (source and destination IP and port, plus protocol) must keep one next hop (one MSEE, a Microsoft edge router). So paths that change also break those connections.

How to prove it:

- Run `az network vnet-gateway list-learned-routes` on the gateway. The clear proof is an on-premises prefix with two equal entries (same AS-path length, same weight). Compare it with the baseline from before the change.
- Run `Get-AzExpressRouteCircuitRouteTable` for each circuit and device path. Compare the AS paths received on A and B.
- Split the gateway metric `ErGatewayConnectionBitsOutPerSecond` by `ConnectionName`. In the planned design, traffic out on circuit B's connection should be near zero.
- The firewall's "no session" drop counters rise at the same minute.

**2. Production architectural fix**

1. **Reduce the harm from the Azure side, without waiting for router change approval.** Set the weight on the connection to circuit A to 100, and leave B at 0. Weight is stronger than AS path, so the gateway stops using ECMP at once. Do this on every gateway linked to both circuits, because weight is set per connection.
2. **Make one policy for both directions.**
   - On-premises: local preference 200 for routes learned on A, and 100 for B.
   - Azure: connection weight of A higher than B.
   - As an extra layer of protection: prepend the on-premises ASN two or three times on B's advertisements. Then the plan survives if someone resets a weight.
   - Advertise prefixes of the same length on both circuits, because a more specific prefix beats everything else.
3. **Keep B as a tested backup.** When A stops advertising its routes, B's longer path is the only one left and takes over. Learn says the switch can take up to 180 seconds in some failures, even with BFD (fast failure detection). Test the failover every three months, as Learn advises for backup circuits.
4. **Safety rules.**
   - Keep the edge router configuration in Git, with the prepend in the standard template.
   - After any maintenance, a script compares the learned routes with the baseline before the change is closed.
   - Alert when traffic out on circuit B's connection goes above a small normal level.
   - Use Connection Monitor tests from a spoke to machines behind each site.

```powershell
# Shape only — check the current docs
$a = Get-AzVirtualNetworkGatewayConnection -Name conn-er-a -ResourceGroupName rg-hub
$a.RoutingWeight = 100
Set-AzVirtualNetworkGatewayConnection -VirtualNetworkGatewayConnection $a -Force
# Evidence: each on-premises prefix now has one best path, via circuit A
az network vnet-gateway list-learned-routes -g rg-hub -n ergw-hub -o table
```

```mermaid
flowchart LR
    subgraph onprem["On-premises"]
        FW["Stateful firewall<br/>behind circuit A"]
        RB["Edge router B<br/>prepends ASN x3"]
    end
    A["Circuit A<br/>local pref 200"]
    B["Circuit B<br/>standby"]
    GW["ExpressRoute gateway<br/>weight A 100, B 0"]
    VM["Spoke workloads"]
    FW --> A --> GW --> VM
    VM -.->|"return path"| GW
    GW -.->|"via A while A is up"| A
    GW -.->|"only if A withdraws"| B --> RB
```

**3. Key trade-offs**

- **Active-standby (one in use, one waiting) wastes B's bandwidth.** That is the price of using a single stateful firewall. Using both needs one of these: the firewalls at both sites share connection state, or each region prefers its local circuit (Learn's scenario 1).
- **Connection weight works only on the Azure side, and per connection.** It is quick, but you must set it on every new gateway. A prepend works on every gateway automatically, but needs router changes.
- **SNAT (rewriting the source address) at the firewall** also fixes the two directions. But it hides source IPs from logs on the Azure side.

#### Follow-up question and quick answer

> **Follow-up:** How do you prove to the auditor, not just to yourself, that both directions use the same path?
>
> **Quick answer:** Show proof for both directions side by side. Export the gateway's learned routes, showing one best path per prefix with weight 100. Show the on-premises BGP table with local preference 200 on A. Add a month of traffic metrics per connection with B near zero. Add a firewall report with no drops for unknown connections. Export again after every change window.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

### Q123. De-aggregated prefixes drop the ExpressRoute BGP session

> **Scenario.** During a data centre network change, a parcel company's on-premises team splits its address summaries. It now advertises several thousand prefixes over ExpressRoute private peering. Minutes later the BGP session drops and every hybrid workload goes offline. What hidden limit did they hit? What safety rules stop it happening again?

> **The idea:** ExpressRoute accepts only a limited number of address ranges from your side. Go over it and the whole session drops, so summarise routes and alert early.

#### Architectural answer

**1. Root cause / core challenge**

A prefix is an address range. ExpressRoute private peering accepts at most **4,000 IPv4 prefixes** from on-premises on a Standard (or Local) circuit, and **10,000** with Premium. The FAQ says clearly what happens when you go over: "BGP sessions disconnect". They come back only when the count drops below the limit.

The same advertisement goes to both the primary and secondary MSEE, so both sessions drop together. Having two links does not help when the same wrong policy is on both.

There is a second limit behind the first. The ExpressRoute gateway learns at most **4,000 routes** on ERGw1Az and **9,500** on larger SKUs. Learn also says ExpressRoute supports up to 11,000 routes in total.

This counts VNet address spaces, on-premises routes and peering. So buying Premium can fix the circuit limit and still overload a small gateway.

Do not confuse this with the limit in [Q102](#sa-m03/h-q102-twelfth-spoke-missing-from-the-on-premises-bgp-table). The 1,000-prefix limit is for Azure advertising its routes *to* on-premises.

How to prove it:

- The circuit metric `BgpAvailability`, split by peer, drops to 0 on both peers at the same minute.
- The gateway metric `ExpressRouteGatewayCountOfRoutesLearnedFromPeer` rises, then falls sharply.
- On the edge routers, count the routes advertised to each MSEE neighbour. Anything above 4,000 on a Standard circuit is your answer. The router log usually shows the session reset from the Microsoft side.
- Azure Advisor may show "Max prefix reached for ExpressRoute Gateway".

**2. Production architectural fix**

1. **Restore.** Put the summary ranges back. On the edge routers, set the outgoing policy towards Microsoft to send only summaries. Sessions come back by themselves when the count is under the limit. If the router has stopped trying, clear the session.
2. **Filter what you send with an allow list.** Towards the MSEEs, allow only an approved list of prefixes: the large data-centre and campus ranges. Block everything else, including 0.0.0.0/0 (see Q124). Then a network change inside the data centre cannot change what Azure sees.
3. **Set a prefix budget.** Keep a budget per circuit, owned by the IPAM (IP address planning) team. For example, a hard limit of 1,500 on a Standard circuit. This leaves room for routes from Global Reach and other circuits, which the gateway also learns. Buy Premium to get capacity, not to fix a bad filter.
4. **Size the gateway for routes as well as bandwidth.** If on-premises really needs more than 4,000 routes, ERGw1Az will not work.
5. **Alert well before the limit.**
   - Alert when learned routes go above 80% of the budget, when `BgpAvailability` is below 100, and on jumps in `ExpressRouteGatewayFrequencyOfRoutesChanged`.
   - Learn also warns: do not pass Microsoft peering routes into private peering, because those prefixes change every month.
6. **Check each change.** A router change that touches the outgoing policy to Microsoft needs a before-and-after route count in the change record. CI (automatic checks) also checks the prefix list.
7. **Protect the other direction too.** Set a maximum number of prefixes that the edge routers *accept* from Microsoft, as Learn recommends.

```bash
# Shape only — check the current docs
az monitor metrics alert create -n er-learned-routes-80pct -g rg-hub \
  --scopes "$ERGW_ID" --severity 1 --window-size 5m --evaluation-frequency 5m \
  --condition "max ExpressRouteGatewayCountOfRoutesLearnedFromPeer > 3200" \
  --action "$NETOPS_AG"
az monitor metrics alert create -n er-bgp-down -g rg-hub \
  --scopes "$CIRCUIT_ID" --severity 0 --window-size 5m --evaluation-frequency 1m \
  --condition "avg BgpAvailability < 100" --action "$NETOPS_AG"
```

**3. Key trade-offs**

- **Strong summarising** keeps you far from every limit. But on-premises loses fine control of paths. A broken part inside a summary is also harder to notice.
- **Premium** raises the limit to 10,000 and lets the circuit reach VNets outside its geopolitical region (its group of nearby Azure regions). It costs more every month, and it does not raise gateway limits.
- **Strict allow-list filters** mean every new on-premises range needs a ticket. Agree the large ranges in advance, so normal growth needs no change.
- **Alert levels** set too low wake people during valid migrations. Base them on the IPAM budget, not on today's count.

#### Follow-up question and quick answer

> **Follow-up:** The network team asks why Azure does not just ignore the extra prefixes, like a "warning only" mode for the maximum.
>
> **Quick answer:** Microsoft controls this, not you. The documented behaviour is that the session disconnects. So the protection must be on your side. Filter what you send to an allow list, and alert on the count of learned routes. Design as if the limit stops everything at once, because it does.

> 🔗 **Go deeper:** [Hard boundaries, quotas and limits](#az-hub-spoke/h-hard-boundaries-quotas-and-limits) · [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute)

### Q124. Default-route leak over ExpressRoute hairpins internet traffic

> **Scenario.** An on-premises router at a shop chain starts advertising 0.0.0.0/0 over ExpressRoute by mistake. All Azure VM internet traffic goes through the data centre first. The 1 Gbps circuit fills up and calls to online service partners time out. Explain how you investigate, and how you stop a default route leaking to Azure again.

> **The idea:** A **default route** means "everything else". If on-premises announces it to Azure, subnets with no route table of their own start sending internet traffic there.

#### Architectural answer

**1. Root cause / core challenge**

A default route (0.0.0.0/0) means "everything else". Azure picks routes by longest prefix match first (the most exact route wins). For the same prefix, a **UDR beats a BGP route, which beats a system route**. A subnet with no route table of its own has only the system route `0.0.0.0/0 → Internet`.

When the gateway learns 0/0 over BGP, it adds a route with source *Virtual network gateway*. This beats the system route. Every subnet that propagates gateway routes (accepts routes from the gateway) now sends all traffic for outside the VNet to on-premises.

The ExpressRoute FAQ says advertising 0/0 is a way to use forced tunnelling (send all internet traffic on-premises) on purpose. Done by mistake, it has three side effects:

- Traffic to the public IPs of Azure services also goes on-premises, unless service endpoints exist.
- SaaS calls wait in line behind a 1 Gbps circuit and the data centre's internet connection.
- If the route is later removed, Azure goes back to its system internet route. So even a planned design fails open (traffic still gets out).

**Checks, in order:**

1. **Confirm it in two minutes.** Run `az network nic show-effective-route-table` on an affected VM. You will see `0.0.0.0/0`, source *VirtualNetworkGateway*, Active, and the default Internet route Invalid.
2. **Find where it comes from.** Run `az network vnet-gateway list-learned-routes` and filter on `0.0.0.0/0`. The AS path names the on-premises ASN, and the neighbour IP names the circuit. `Get-AzExpressRouteCircuitRouteTable` shows which device path received it.
3. **Find how much is affected.**
   - Look at the circuit's `BitsOutPerSecond` (bits leaving Azure). It stays near 1 Gbps.
   - Use Resource Graph on route tables to list subnets that have propagation turned off or a 0/0 UDR. Those subnets are not affected.

**2. Production architectural fix**

1. **Fix it at the source.** On-premises removes the route. This is the fastest full fix, and BGP updates by itself.
2. **If on-premises is slow, override it in Azure.** On the worst-hit spoke subnets, attach a route table that sends `0.0.0.0/0` to the hub firewall. A UDR beats BGP for the same prefix.
   - Use next hop *Internet* only where the subnet has its own way out. New VNets have private subnets by default.
   - Never put a 0/0 UDR on the `GatewaySubnet`. Learn says it is not supported.
   - `AzureFirewallSubnet` must have its own `0.0.0.0/0 → Internet` UDR. The firewall FAQ requires this when the subnet learns a default route through BGP.
3. **Make it permanent (hub-spoke).** In spoke route tables, set **Propagate gateway routes = off**. Add a 0/0 UDR to the firewall. Also send routes for the large on-premises ranges to the firewall. Spokes never see BGP routes. The firewall subnet still learns on-premises routes.
4. **Make it permanent (Virtual WAN).**
   - Some spoke connections must go to the internet directly from Azure. Set *Propagate default route* to false on them. Then they never learn a 0/0 that the hub learned over ExpressRoute.
   - Use route-maps (rules that change or drop routes, GA since April 2025) on incoming routes of the ExpressRoute connection to drop `0.0.0.0/0`. First check the current limits of route-maps.
   - If you *want* forced tunnelling, design it clearly, as in [Q105](#sa-m03/h-q105-forced-tunnelling-to-on-premises-through-virtual-wan).
5. **Prevent it on-premises.** Each edge router's outgoing policy towards the MSEEs is an allow list of prefixes that clearly blocks 0/0. Never set default-originate (send a default route) on those sessions. Check the policy in CI (see Q123).
6. **Detect it.** A scheduled job reads each gateway's learned routes. It alerts the on-call engineer if `0.0.0.0/0` appears where it is not expected. Alert on circuit use above 80%.

```bash
# Shape only — check the current docs
az network route-table create -g rg-spoke1 -n rt-spoke1 --disable-bgp-route-propagation true
az network route-table route create -g rg-spoke1 --route-table-name rt-spoke1 \
  -n default-to-fw --address-prefix 0.0.0.0/0 \
  --next-hop-type VirtualAppliance --next-hop-ip-address 10.0.1.4
# Detection: should return nothing unless forced tunnelling is intended
az network vnet-gateway list-learned-routes -g rg-hub -n ergw-hub \
  --query "value[?network=='0.0.0.0/0']"
```

**3. Key trade-offs**

- **Turning off propagation** protects spokes from every kind of BGP leak. But then each on-premises range needs a UDR to the firewall, so you will want AVNM UDR management.
- **A UDR to the firewall** adds inspection cost and a hop for all internet traffic. A UDR to *Internet* is cheaper, but each subnet then needs its own way out.
- **On-premises filters** are the only control that stops the leak everywhere. Controls on the Azure side protect only the subnets you set up.

#### Follow-up question and quick answer

> **Follow-up:** Security now *wants* forced tunnelling for one regulated spoke. How do you keep everyone else protected?
>
> **Quick answer:** Do not advertise 0/0 at all. Give the regulated spoke a UDR to the hub firewall. Make the firewall forward that spoke's internet traffic to on-premises. Use a firewall in forced-tunnelling mode, or more specific routes on `AzureFirewallSubnet`. The edge filter keeps blocking 0/0, so no other subnet can ever learn it.

> 🔗 **Go deeper:** [How a packet really flows: system routes, UDRs and effective routes](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes) · [Forced tunnelling: when the internet must go through Leeds](#az-hub-spoke/h-forced-tunnelling-when-the-internet-must-go-through-leeds)

### Q125. 400 TB transfer stalls below a 10 Gbps circuit

> **Scenario.** A media company moves 400 TB of old video over a 10 Gbps ExpressRoute circuit into storage behind a private endpoint. Speed stops at a small part of the circuit's limit, and the circuit graph is far from full. Where is the slow point? Does FastPath help here? What would you change?

> **The idea:** A transfer is only as fast as its slowest part. If the circuit isn't full, look at the gateway and other steps before it.

#### Architectural answer

**1. Root cause / core challenge**

A flat speed well below 10 Gbps means something before the circuit has a limit. There are three usual suspects, most likely first.

1. **The gateway.** Every packet to a private endpoint crosses the ExpressRoute gateway.
   - Learn's estimates are 1,000 Mbps for ERGw1Az, 2,000 for ERGw2Az and 10,000 for ErGw3Az.
   - ErGwScale gives 1,000 Mbps per scale unit.
   - Learn also warns that speed to private endpoint resources "might be reduced by half" compared with other targets.
   - So an ERGw2Az can stop near 1 Gbps on this path.
2. **The client.**
   - One TCP stream is limited to window size ÷ round-trip time. The window is the data sent before a reply must arrive.
   - As an illustration, filling 10 Gbps at 20 ms needs this: 10 Gbps × 0.02 s = 200 Mbit. That is a 25 MB window.
   - AzCopy (Azure's copy tool) runs transfers side by side. But its default number is 32 on machines with fewer than five CPUs, or 16 × CPUs, up to 300.
   - One small machine reading from a slow archive NAS (file server) also leaves the link partly empty.
3. **The path.** ExpressRoute gateways support a maximum packet size of 1,400 bytes, and do not support fragments (split packets). An on-premises firewall or TLS proxy in the path can also limit speed.

The storage account is unlikely to be the limit. The default GPv2 incoming limit is 60 Gbps in major regions, and 25 Gbps elsewhere.

How to prove it:

- Gateway metrics: `ExpressRouteGatewayBitsPerSecond` is flat at the SKU limit, with high `ExpressRouteGatewayCpuUtilization`. That means the gateway is the limit.
- Run `iperf3` (a speed test tool) with many streams from on-premises to a test VM in the same VNet. Then run `azcopy benchmark` against the container. If the VM gets more speed than the private endpoint, the halving applies.
- If neither reaches the limit, the client is the limit.

**2. Production architectural fix**

1. **Size the gateway for this path.** Move to ErGw3Az, or to ErGwScale with enough units to leave spare capacity after the private endpoint halving. Upgrades inside the same family need no rebuild. Learn warns that private endpoint connections can drop now and then during a SKU upgrade, so pause the jobs first.
2. **Add more client capacity.**
   - Use several transfer machines, each running one AzCopy, as Learn recommends.
   - Set `AZCOPY_CONCURRENCY_VALUE` from a speed test, or to `AUTO`.
   - Raise `--block-size-mb` for large files.
   - Keep each job under 10 million files, and set `--log-level ERROR`.
3. **Fix the path.** Limit the TCP MSS (largest data piece per packet), so packets fit within 1,400 bytes. Exclude the transfer from TLS inspection, with a clear, approved rule.
4. **FastPath: only if you qualify.** FastPath sends traffic around the gateway.
   - FastPath for Private Link is **limited GA** and **ExpressRoute Direct only** (10 or 100 Gbps). You must enrol. Learn says it takes 4–6 weeks after approval.
   - It is available only in listed regions, and Storage is a supported service.
   - It also needs Ultra Performance, ErGw3Az or ErGwScale with at least 10 units.
   - On a 10 Gbps circuit *from a provider*, private endpoint traffic still goes through the gateway. So FastPath does not help here.
5. **Do the maths, then think about shipping the data.**
   - 400 TB is 3.2 × 10^15 bits.
   - At 8 Gbps of real speed, that is about 4.6 days.
   - At 1 Gbps, it is about 37 days.
   - A new-generation **Data Box** (a storage device that Microsoft ships to you) holds 120 TB or 525 TB of usable space. So one 525 TB device fits the whole archive. Learn suggests Data Box for transfers over 40 TB.
   - Before you choose it, check that it supports storage accounts with public access blocked.

```bash
# Shape only — check the current docs
export AZCOPY_CONCURRENCY_VALUE=AUTO
azcopy benchmark "https://starchive.blob.core.windows.net/footage?<SAS>" --size-per-file 4G --file-count 50
azcopy copy "/mnt/archive/2019/*" "https://starchive.blob.core.windows.net/footage/2019?<SAS>" \
  --recursive --block-size-mb 100 --log-level ERROR
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Bigger gateway | Raises the limit for all hybrid traffic | Higher hourly cost. Scale back down later if you can |
| ExpressRoute Direct with FastPath | Skips the gateway. Learn says Private Link charges do not apply on FastPath | Port cost, waiting time to enrol, only some regions |
| More AzCopy machines | Cheap, and fixes the client side | Work to coordinate them. The source NAS has read limits |
| Data Box | Does not use the circuit. Predictable time | Shipping and handling time. You must record who had the device |

#### Follow-up question and quick answer

> **Follow-up:** After the gateway upgrade, the transfer fills the circuit. Shop till data copied over the same circuit starts to fall behind. Now what?
>
> **Quick answer:** Slow down the big copy, not the business. Limit AzCopy with `--cap-mbps` during trading hours and remove the limit at night. Or give the transfer traffic a lower priority with on-premises QoS. If the deadline is tight, ship the main data with Data Box and send only the changes over the circuit.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint)

### Q126. Surviving a peering-location failure in under 5 minutes

> **Scenario.** A payments company needs a link from its own sites to Azure that survives losing a whole peering location, with under 5 minutes of disruption. Compare ExpressRoute Metro, two standard circuits in different cities, and one circuit with a site-to-site VPN backup. Which failures does each survive, and which do you choose?

> **The idea:** A standard circuit has two links but one **peering location**. Choose resilience by the failure you must survive: a link, a whole site or the service.

#### Architectural answer

**1. Root cause / core challenge**

A standard circuit has two links, but both end in **one peering location** (one site where your network meets Microsoft's). Learn calls this *standard resiliency*, "not recommended" for business-critical work. A fire, power cut or isolation at that site takes both links down. Learn now names three levels:

- **High resiliency (ExpressRoute Metro).** One circuit whose two links end at two peering locations in the same city, at the same cost as a standard circuit.
- **Maximum resiliency.** Two circuits at two separate locations, with no single point of failure in Microsoft's path.
- **Standard resiliency.** One site, two links.

The 5-minute target is mostly a problem of **noticing the failure**.

- Microsoft's edge sends a BGP keepalive (an "I am alive" message) every 60 s, with a hold time of 180 s. So without BFD (fast failure detection), a silent failure takes up to 3 minutes just to notice.
- BFD (checks every 300 ms on the MSEE, the Microsoft edge router) cuts detection to under a second.
- Learn still allows up to a minute for the gateway and the MSEEs to agree on new routes.
- Some failures can still take up to 180 seconds, even with BFD (see [Q122](#sa-m03/h-q122-asymmetric-return-path-across-two-expressroute-circuits)). So measure it in a failover test. Do not trust the best case.
- Without BFD, you spend 3 minutes noticing plus a minute updating routes. Firewalls and apps then have almost no time left to reconnect.

How to prove where you stand:

- Check that BFD is up with every CE neighbour (CE means your own edge router). Learn says it is on by default on the Microsoft side for private peerings created after August 2018. Your CEs still need it set up.
- Run Learn's manual failover in a maintenance window, and time the outage with Connection Monitor.

**2. Production architectural fix**

Compare what each option survives:

| Failure | Metro | Two circuits, two metros | Circuit + S2S VPN |
|---|---|---|---|
| One link or device | Yes | Yes | Yes |
| One peering location | Yes | Yes | Yes, if the VPN shares no path with the circuit |
| Whole city area (flood, power grid) | **No** | Yes | Yes |
| Provider outage | Only with a second provider | Yes, with different providers | Yes, with a different internet provider |
| Peak bandwidth after failover | Full circuit | Full circuit | VPN Gateway: 10 Gbps in total at most, about 2.3 Gbps per tunnel |

Learn's lab switch to VPN took "less than 10" seconds. But Learn says VPN backup is **not recommended** for work that is delay-sensitive, business-critical or needs high bandwidth. It also works only active-passive (the backup waits unused). A payments processor is all three.

My choice: **maximum resiliency built from two Metro circuits in two different cities.** Learn suggests exactly this for maximum resiliency where Metro exists.

1. **Order the circuits** from two providers whose cables into your buildings take separate physical routes. Learn warns that ending both links on one customer device quietly removes the protection.
2. **Turn on BFD** on every CE, and turn off BFD echo mode, as Learn recommends.
3. **Set up the routing.** Make both directions prefer the same circuit, as in [Q122](#sa-m03/h-q122-asymmetric-return-path-across-two-expressroute-circuits). Advertise the same prefixes on both circuits. Learn's resiliency check expects the route tables to be identical.
4. **Make the gateways zone-redundant**, and put a second gateway in the DR (disaster recovery) region.
5. **Prove it every three months.** Turn off peering on one circuit, then the other. Measure recovery of the whole service against the 5-minute target, not just BGP route updates.

```text
! Shape only: check your router vendor's syntax
interface TenGigabitEthernet0/0/0.100
 bfd interval 300 min_rx 300 multiplier 3
 no bfd echo
router bgp 65020
 neighbor 192.168.10.2 fall-over bfd
```

```mermaid
flowchart LR
    DC1["Primary DC<br/>CE routers, BFD on"]
    DC2["Secondary DC<br/>CE routers, BFD on"]
    subgraph m1["Metro 1"]
        A1["Peering site 1"]
        A2["Peering site 2"]
    end
    subgraph m2["Metro 2"]
        B1["Peering site 3"]
        B2["Peering site 4"]
    end
    GW["ExpressRoute gateway<br/>zone-redundant"]
    DC1 -->|"Metro circuit A"| A1
    DC1 -->|"Metro circuit A"| A2
    DC2 -->|"Metro circuit B"| B1
    DC2 -->|"Metro circuit B"| B2
    A1 --> GW
    A2 --> GW
    B1 --> GW
    B2 --> GW
```

**3. Key trade-offs**

- **Metro alone** costs the same as standard and covers the most common site failure. It does not cover an event that hits the whole city.
- **Two circuits** roughly double the circuit and port spend. They also add BGP design work that you must test.
- **VPN backup** is cheap protection for a small setup. But for a payments system, "connected" over the internet can still mean an outage.
- **BFD** is almost free. Not having it is the most common reason a good design still misses the 5 minutes.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks whether a VPN as a third path is worth adding to the two Metro circuits.
>
> **Quick answer:** Only if you worry about both cities or both providers failing together. If you add it, keep it active-passive. Advertise the same or less specific prefixes (see [Q128](#sa-m03/h-q128-vpn-backup-steals-traffic-from-healthy-expressroute)), and test it in the three-monthly drill. Learn says a backup path that is never tested tends to fail together with the main one.

> 🔗 **Go deeper:** [VPN as ExpressRoute backup: how the failover really works](#az-hub-spoke/h-vpn-as-expressroute-backup-how-the-failover-really-works) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

### Q127. Global Reach or hub-to-hub for DC replication

> **Scenario.** A shipping company has data centres in Rotterdam and Singapore, each with its own ExpressRoute circuit. Today, copying data between them goes through an NVA in an Azure VNet that keeps filling up. Do you use ExpressRoute Global Reach, Virtual WAN hub-to-hub, or keep the carrier MPLS? Why?

> **The idea:** ExpressRoute doesn't carry traffic between your own sites by default. **Global Reach** links them, so you can stop using a virtual machine as a detour.

#### Architectural answer

**1. Root cause / core challenge**

ExpressRoute does not carry traffic between your own sites by default. Learn describes Global Reach as the way to link on-premises networks through their circuits. Its Virtual WAN guide says prefixes from one circuit "aren't advertised to other ExpressRoute circuits unless Global Reach is enabled".

Without it, the team built a workaround: a detour through an NVA VM.

Every copied byte takes this path:

Rotterdam → circuit A → gateway → NVA → gateway → circuit B → Singapore.

That path has three limits, one after another:

- **The gateway.** Every byte crosses the ExpressRoute gateway twice, once in and once out. So it uses the gateway's speed twice.
- **The NVA VM.** It has a network bandwidth limit and a CPU limit. It is usually a single copy, because load balancing an NVA here breaks the two-way path.
- **Distance.** Say the VNet is in a European region. Then Singapore traffic travels to Europe and back again. That adds round-trip time, which slows every TCP copy stream (see [Q125](#sa-m03/h-q125-400-tb-transfer-stalls-below-a-10-gbps-circuit) for the window ÷ round-trip time maths).

How to prove it:

- The NVA VM's *Network Out Total* stays flat at the documented bandwidth for its size, with high CPU.
- `ExpressRouteGatewayBitsPerSecond` shows the copy volume counted twice.
- The replication lag (how far the copy is behind) follows the full hours.

**2. Production architectural fix**

Compare the options:

- **Global Reach.** It links the private peerings of the two circuits. Traffic runs over Microsoft's own network and touches no VNet or gateway.
  - The Netherlands and Singapore are both on the supported list.
  - The two circuits are in different geopolitical regions, so **both must be Premium**.
  - You pay an add-on per circuit, plus data out at the source and data in at the destination, priced by zone.
  - Speed is limited by the smaller circuit. It also **shares** that circuit with traffic to Azure.
- **Virtual WAN hub-to-hub.**
  - ExpressRoute-to-ExpressRoute traffic through hubs needs routing intent with a private policy, and a firewall or NVA in **both** hubs.
  - You turn it on with a support case, and it **does not work together with Global Reach**.
  - It also changes what the hubs advertise to on-premises: large RFC 1918 ranges are added.
  - It makes sense only if policy requires inspection of data-centre traffic in Azure. Even then, you pay Azure to inspect your own wide network.
- **Carrier MPLS** (a private network from a telecom provider). Learn says Global Reach adds to a provider network and does not replace it. If the MPLS contract has a good delay promise and enough capacity, it is a valid main or backup path.

My choice: **Global Reach for replication, and remove the NVA detour.**

1. **Check the requirements.** The circuits must be at different peering locations. Upgrade both to Premium. Reserve a `/29` for the link that does not overlap anything.
2. **Size for sharing.** Replication now competes with the Azure traffic of Rotterdam and Singapore on the same circuits. Estimate the peak, and raise the smaller circuit's bandwidth if needed.
3. **Encrypt the whole way.** Global Reach is not encrypted. Use the replication product's TLS, or IPsec between the data-centre edge routers.
4. **Raise the prefix limits.** Each site now learns the other's prefixes as well as Azure's. Learn says to set a suitable maximum number of prefixes on-premises (see [Q123](#sa-m03/h-q123-de-aggregated-prefixes-drop-the-expressroute-bgp-session)).
5. **Switch over.**
   - Turn on Global Reach.
   - Remove the UDRs that sent traffic to the NVA, then shut the NVA down.
   - Keep MPLS as the backup path, with a lower local preference, for three months.
   - Then decide from data, not from habit.

```powershell
# Shape only — check the current docs
$rtm = Get-AzExpressRouteCircuit -Name er-rotterdam -ResourceGroupName rg-wan
$sin = Get-AzExpressRouteCircuit -Name er-singapore -ResourceGroupName rg-wan
Add-AzExpressRouteCircuitConnectionConfig -Name gr-rtm-sin -ExpressRouteCircuit $rtm `
  -PeerExpressRouteCircuitPeering $sin.Peerings[0].Id -AddressPrefix '172.31.255.0/29'
Set-AzExpressRouteCircuit -ExpressRouteCircuit $rtm
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Global Reach | Shortest path over Microsoft's network. No NVA, no gateway. Same SLA as ExpressRoute | Premium on both circuits. Add-on fee and data transfer. Shares circuit bandwidth. No inspection in Azure |
| Virtual WAN hub-to-hub | Central inspection of data-centre traffic | Turned on by support case. Firewalls in both hubs. Changed advertisements. Cannot be used with Global Reach |
| Carrier MPLS | Speed promise in a contract. Independent of Azure | Often the most expensive per Mbps. A separate way of operating |
| Keep the NVA | Nothing new to buy | Limits one after another. Gateway capacity used twice |

#### Follow-up question and quick answer

> **Follow-up:** The compliance team says data-centre traffic must be inspected. Does that rule out Global Reach?
>
> **Quick answer:** Not always. Inspect at the edge firewalls of each data centre, which already see all traffic in and out of the site. Choose Virtual WAN routing-intent transit only if the policy says the check must be hosted in Azure. Then accept the support case and the loss of Global Reach.

> 🔗 **Go deeper:** [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job) · [Q46. Hybrid connectivity with ExpressRoute and Virtual WAN](#az-interview-tier3/h-q46-design-hybrid-connectivity-between-leeds-uk-south-and-west-europe-would-you-use-expressroute-with-virtual-wan)

### Q128. VPN backup steals traffic from healthy ExpressRoute

> **Scenario.** A medicine distributor uses site-to-site VPN as a backup for ExpressRoute. On a normal day, latency to a warehouse system doubles, and the VPN tunnels carry 40% of traffic, though ExpressRoute is healthy. Which routing rule beats the ExpressRoute preference, and how do you fix the advertised routes?

> **The idea:** The most exact route wins before any preference for ExpressRoute. A more exact route over VPN will take the traffic, even when ExpressRoute is healthy.

#### Architectural answer

**1. Root cause / core challenge**

Learn says that when the same route is advertised over both ExpressRoute and VPN, "Azure will prefer routing over ExpressRoute". The important words are *the same route*. Azure first applies **longest-prefix match** (the most exact route wins).

It compares sources only for an identical prefix. Learn even gives the trick to send traffic to the VPN on purpose: advertise more specific routes over it.

So 40% on the VPN means some prefixes are **more specific on the VPN side**. This happens in three common ways:

1. **The on-premises firewall at the end of the VPN advertises its own connected subnets.** For example, it advertises the warehouse's `10.20.8.0/22`. The CE (edge) routers advertise only `10.20.0.0/16` over ExpressRoute.
2. **The local network gateway's *Address space* still holds prefixes** from before BGP was turned on. (This Azure object describes your on-premises side.) The VPN FAQ says these become **static routes on the gateway**, as well as BGP routes. A `/24` there beats a `/16` from ExpressRoute.
3. **On-premises has no rule to break a tie for traffic to Azure.** By default the firewall's local preference is 100 for both paths. So the choice between CE and firewall falls to weaker BGP rules. Learn's own example sets local preference 150 on ExpressRoute routes for exactly this reason.

Cause 1 or 2 changes the direction **from Azure to on-premises**. Cause 3 changes the direction **from on-premises to Azure**. Either way the delay doubles, because traffic now crosses the internet and an IPsec (encrypted tunnel) hop.

How to prove it:

- Run `az network nic show-effective-route-table` on a VM that talks to the warehouse. The warehouse prefix shows next hop *VirtualNetworkGateway* with the VPN gateway's peer addresses. Its mask is longer (more exact) than the ExpressRoute route.
- Compare the learned routes on the two gateways. Suspect any route learned over VPN that sits inside a larger ExpressRoute range. Check routes with origin *Network* (static) as well as *EBgp*.
- On-premises, `show route` for the Azure prefixes shows which next hop is in use, and its local preference.
- Split `TunnelEgressBytes` by connection. The 40% is on the tunnels that serve the warehouse.

**2. Production architectural fix**

1. **Reduce the harm in Azure today.** Remove the old static prefixes from the local network gateway's address space. With BGP on, Learn says that not even the peer `/32` belongs there.
2. **Fix what on-premises advertises.** Over the VPN, advertise the **same or less specific** prefixes than over ExpressRoute. For example, only the `/16` summary, or exactly the ExpressRoute list. Stop the firewall from passing its connected routes into BGP. Then the VPN wins only when ExpressRoute removes its routes, which is the whole point of a backup.
3. **Fix the other direction.** Set local preference above 100 (Learn uses 150) on routes learned from the ExpressRoute CEs. Do this on every device that sees both paths.
4. **Keep the two ExpressRoute links the same.** Advertise the same prefixes on both. Otherwise you swap this problem for the one in [Q122](#sa-m03/h-q122-asymmetric-return-path-across-two-expressroute-circuits).
5. **Safety rules.**
   - Run a nightly job that compares the learned routes of the two gateways. It alerts if a VPN route is more specific than the ExpressRoute route that covers it, or if any static route appears.
   - Alert when VPN `TunnelAverageBandwidth` goes above a near-zero normal level while ExpressRoute `BgpAvailability` is 100%.
   - Test failover every three months, so the backup really works. Learn says a backup path that nobody maintains tends to fail together with the main one.

```bash
# Shape only — check the current docs
az network vnet-gateway list-learned-routes -g rg-hub -n vpngw-hub \
  --query "value[?origin=='Network' || starts_with(network,'10.20.')]" -o table
az network vnet-gateway list-learned-routes -g rg-hub -n ergw-hub \
  --query "value[?starts_with(network,'10.20.')]" -o table
# Then remove the stale prefixes from the local network gateway Address space in IaC
```

**3. Key trade-offs**

- **Summary only over VPN** keeps the backup simple. But in a failover, every subnet squeezes through tunnels that carry only a small part of ExpressRoute's speed.
- **The same prefixes on both** gives exact failover. But on-premises must keep two advertisement lists the same. Create both from one source in Git.
- **More specific routes over VPN on purpose** are valid when a small site really should use VPN. Write each one down as an exception, or the next engineer will think it is a bug.
- In **Virtual WAN**, hub routing preference (ExpressRoute, VPN or AS path) adds another control. Learn also says a VPN site can win at the Microsoft edge after a failover, unless its AS path is longer.

#### Follow-up question and quick answer

> **Follow-up:** Why not just prepend (lengthen) the AS path on the VPN advertisements?
>
> **Quick answer:** Prepending only breaks ties between prefixes of the same length. Longest-prefix match is decided before the AS path is even looked at. So a prepended `/22` still beats a `/16` without prepending. Fix the prefix lengths first. After that, prepending is an extra layer of protection.

> 🔗 **Go deeper:** [VPN as ExpressRoute backup: how the failover really works](#az-hub-spoke/h-vpn-as-expressroute-backup-how-the-failover-really-works) · [How a packet really flows: system routes, UDRs and effective routes](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes)

### Q129. 900 stores outgrow a single VPN Gateway

> **Scenario.** A grocery chain connects 900 stores to Azure over site-to-site VPN into one VPN Gateway. On the busiest trading weekend, tunnels drop and reconnect, and till data arrives 20 minutes late. The gateway's speed graph shows a flat ceiling. What limits did you hit, and how do you redesign the store connections?

> **The idea:** A VPN gateway has limits on tunnels and speed. Hundreds of sites can't each connect directly, so change how the sites connect.

#### Architectural answer

**1. Root cause / core challenge**

Start with the numbers. An S2S (site-to-site) tunnel is an encrypted link from one site to Azure. Learn limits a VPN Gateway to **30** S2S tunnels on VpnGw1AZ–3AZ, and **100** on VpnGw4AZ/5AZ.

Above that, it says to use Virtual WAN. So 900 stores cannot each have a tunnel. In practice they reach the gateway through regional collection points or a telecom provider's collection point.

So a few dozen tunnels each carry dozens of stores.

That design hits four limits at once:

1. **Total speed per SKU** (gateway size). Microsoft's test figures run from 650 Mbps (VpnGw1AZ) to 10 Gbps (VpnGw5AZ). The flat line on *Gateway S2S Bandwidth* (`AverageBandwidth`) is that figure.
2. **Speed and packets per second (PPS) per tunnel.** A tunnel reaches at most about 2.3 Gbps with GCMAES256, and much less with AES256/SHA256 (about 500–700 Mbps). Till traffic is many small packets. So the PPS limit (*Tunnel Peak PPS*) runs out before the bandwidth does.
3. **Flows** (connections). Learn's limit is 250k 5-tuple flows per gateway, in each direction. A 5-tuple is source and destination IP and port, plus protocol. Thousands of tills, payment terminals and scanners add up.
4. **Too much in one tunnel.** When a busy tunnel is full, IKE DPD and BGP keepalives (the "are you alive" messages) wait behind the data. The tunnel or BGP session drops, and dozens of stores go offline together. That is your tunnel dropping and reconnecting. The waiting sync data grows with every retry. Treat this cause as likely, and confirm it from the logs.

How to prove it:

- `AverageBandwidth` stays at the SKU figure. `TunnelPeakPackets` per connection stops rising, and `TunnelIngressPacketDropCount` climbs.
- `InboundFlowsCount` comes close to 250k.
- Disconnects in `TunnelDiagnosticLog` and BGP events in `RouteDiagnosticLog` happen at the same times as the full link.

```kusto
// Shape only — check column names in your workspace
AzureDiagnostics
| where Category == "TunnelDiagnosticLog" and OperationName has "Disconnected"
| summarize drops = count() by remoteIP_s, bin(TimeGenerated, 15m)
| order by drops desc
```

**2. Production architectural fix**

1. **Reduce the harm this weekend.**
   - Move to VpnGw5AZ if you are not on it already. Learn supports most upgrades inside the same family.
   - Set GCMAES256 IPsec policies on the collection tunnels.
   - Spread the busiest collection points across more tunnels.
   - At the stores, slow down sync that is not urgent (price files, images) until the busy time ends.
2. **Redesign on Virtual WAN.** A Standard hub's S2S VPN gateway supports **1,000 connections**. Each can have up to four links of two active-active tunnels. It allows up to 2,000 IPsec tunnels and **20 Gbps** of total VPN speed per hub. You buy capacity in scale units of 500 Mbps.
   - **Give every store its own connection.** Then one store's internet failure affects only that store.
   - **Use two hubs.** For example, split the stores by area, or deploy several hubs in one region. 900 stores × 2 tunnels = 1,800 tunnels. That fits one hub, but leaves no spare room, and one failure hits everything.
   - **Size the scale units from data.** As an illustration, say the weekend peak is 4 Mbps × 450 stores = 1.8 Gbps per hub. That is 4 scale units. Buy 8 to keep spare capacity.
3. **Automate new stores with SD-WAN** (software-managed wide area networking). At 900 sites, setting up IPsec by hand is too much work. Virtual WAN equipment partners automate site creation, configuration download and tunnel setup. Use two internet links per store, so one broken line never stops a till.
4. **Make till sync cope with delays.**
   - Save data in the store first and send it later (store-and-forward).
   - Make repeats safe (idempotent replay).
   - Use a priority queue that sends sales before catalogue updates.

   Network capacity should not be the only protection between a busy Saturday and a 20-minute delay.
5. **Safety rules.**
   - Alert at 70% of hub VPN speed, per-tunnel PPS and flow counts.
   - Load-test the hub before busy trading periods.
   - Keep store sites, links and policies in IaC. Then adding store 901 is a pull request (a reviewed code change).

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Bigger VPN Gateway | Quick, no redesign | Still 100 tunnels and 10 Gbps at most. Too much stays in one place |
| Virtual WAN S2S | 1,000 connections per hub, a tunnel per store, routing managed for you | Hub, scale-unit and connection charges (check the pricing page). A migration project |
| SD-WAN partner integration | New stores set up with no manual work, automatic choice of link | Licences, and you depend on one vendor |
| ExpressRoute for regional hubs | Predictable capacity for collection points | Circuit cost. Stores still need reliable local internet |

#### Follow-up question and quick answer

> **Follow-up:** Security wants every connection from a store to Azure checked by Azure Firewall in the hub. What changes?
>
> **Quick answer:** Turn on routing intent with a private policy, so store traffic crosses the hub firewall (see [Q104](#sa-m03/h-q104-routing-intent-strands-spokes-behind-a-spoke-nva) for what it requires first). Size the firewall for the weekend peak as well as the VPN scale units, because it becomes the next limit.

> 🔗 **Go deeper:** [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job) · [Hard boundaries, quotas and limits](#az-hub-spoke/h-hard-boundaries-quotas-and-limits) · [Q37. Virtual WAN vs a customer-managed hub](#az-interview-tier2/h-q37-what-is-virtual-wan-and-when-would-you-choose-it-over-a-customer-managed-hub-and-spoke)

### Q130. Large transfers hang over site-to-site VPN

> **Scenario.** A factory's IoT gateways (small relay devices) reach Azure over site-to-site VPN. Pings and small API calls work. Large data batches and SQL results hang halfway, with no errors in the app logs. What is the root cause, and what do you change on each side of the tunnel?

> **The idea:** Small messages passing while large ones hang points to packet size. Encryption adds bytes, so full-size packets may no longer fit, and nobody is told.

#### Architectural answer

**1. Root cause / core challenge**

The pattern is well known: small packets get through, and full-size packets disappear. This is an **MTU black hole**. MTU is the largest packet size a link can carry. A black hole means packets are lost and nobody is told.

IPsec (the VPN's encryption) adds data to each packet. It adds a new IP header, an ESP header and trailer, a check value and, behind NAT, a UDP header. This is tens of bytes (as an illustration, about 60–80 with AES-GCM and NAT-T). A 1,500-byte inner packet no longer fits a 1,500-byte path.

The first connection messages, pings and small API calls fit. The first full-size piece of a big batch or result set does not. Then one of three things happens:

- **The device splits (fragments) the ESP packet.** The VPN FAQ says clearly that IP fragmentation "is not supported" for ESP packets or anything inside the tunnel. So Azure drops the pieces. Azure also drops out-of-order pieces at VMs by default.
- **DF (do not split) is set, and a firewall blocks the ICMP *Fragmentation Needed* message.** The sender never learns to make its packets smaller.
- **TCP sends the same too-large piece again and again** until it times out. The app sees a stuck connection, not an error.

Why does Azure's clamping not save you? Clamping means lowering the TCP MSS (largest data piece per packet) when the connection starts. The Azure VPN Gateway does this **in both directions**: to 1,360 bytes over the internet (1,340 for IPv6), and 1,250 over ExpressRoute.

But clamping only works when the path has room for 1,400-byte inner packets plus the extra data. Factory internet lines often have a smaller MTU: LTE (mobile), PPPoE or a provider's own extra layer. Clamping also does nothing for UDP or other traffic that is not TCP.

How to prove it:

- Ping with DF set and make the size bigger step by step: `ping -M do -s 1372 <vm-ip>` (Linux) or `ping -f -l 1372` (Windows). The largest size that works, plus 28, is your real path MTU.
- Capture traffic at both ends. You will see the SYN with an MSS of 1460 or the lowered value. Then you see full-size pieces sent again and again, and no ICMP coming back.
- Metrics: `TunnelIngressPacketDropCount` and `TunnelEgressPacketDropCount` rise when large transfers run.

```mermaid
sequenceDiagram
    participant IoT as Factory IoT gateway
    participant Dev as Factory VPN device
    participant AzGw as Azure VPN Gateway
    participant VM as SQL Server VM
    IoT->>Dev: SYN, MSS 1460
    Dev->>AzGw: SYN in ESP, small, fits
    AzGw->>VM: SYN, MSS clamped to 1360
    IoT->>Dev: 1400-byte segment
    Dev->>AzGw: ESP fragments, uplink MTU too small
    AzGw--xVM: fragments dropped, not supported
    IoT->>Dev: retransmit, same size, no ICMP back
```

**2. Production architectural fix**

1. **Start at the factory, because the small MTU is there.**
   - On the tunnel interface, set **TCP MSS clamping to 1,350 and the interface MTU to 1,400**. This is Learn's advice for Azure.
   - If the internet line's MTU is below 1,500, lower both by the difference. Measure it with the DF ping on the line itself, not inside the tunnel.
   - Allow ICMP type 3 code 4 through the factory firewalls. Then PMTUD (finding the path's packet size automatically) works for traffic that is not clamped.
2. **Azure side.**
   - Leave VM MTUs at the default of 1,500. Learn advises against raising them, so undo any test with jumbo frames (very large packets).
   - Let the gateway's clamping work. Make sure the TCP SYNs really cross the gateway. Paths through an NVA that differ by direction can skip it.
   - Allow *Fragmentation Needed* in NSG and firewall rules for the factory address ranges.
3. **Traffic that is not TCP.** For device data over UDP (for example, CoAP or your own UDP protocol), limit the message size in the app. Keep it below the measured path MTU minus headers. Or move large uploads to HTTPS over TCP, where clamping works.
4. **Check it** with the DF ping test at several sizes and a 1 GB transfer. Drops should fall to near zero.
5. **Safety rules.**
   - Add the MTU and MSS settings to the VPN device's standard configuration.
   - Run a test with large data after every network change.
   - Alert on tunnel packet drops.

```text
! Shape only: check your VPN vendor's syntax
interface Tunnel1
 ip mtu 1400
 ip tcp adjust-mss 1350
! Uplink MTU 1450 (illustrative):
!   ip mtu 1350, adjust-mss 1300
```

**3. Key trade-offs**

- **A lower MSS** costs a few per cent of useful speed, because of more headers per byte. That is very small compared with a stuck transfer.
- **Depending only on PMTUD** is weak. One firewall that drops ICMP brings the black hole back. Clamp **and** allow ICMP.
- **Raising the MTU of the internet line** is the cleanest fix. But it depends on the provider, and is rarely possible on LTE.
- **Fragment-before-encrypt** options on some devices still create pieces inside the tunnel. Azure does not support this, so do not use it as the fix.

#### Follow-up question and quick answer

> **Follow-up:** Later the same factory moves to VPN over ExpressRoute private peering. Do the numbers change?
>
> **Quick answer:** Yes. Learn lists the gateway's clamp as 1,250 bytes for VPN over an ExpressRoute gateway. ExpressRoute gateways take packets of at most 1,400 bytes, with no fragments (see [Q125](#sa-m03/h-q125-400-tb-transfer-stalls-below-a-10-gbps-circuit)). Run the DF ping test again and lower the device's clamp to match.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [VPN Gateway](#azs-networking/h-vpn-gateway)

### Q131. Single on-premises tunnel on an active-active gateway

> **Scenario.** An airline's Azure VPN Gateway runs as active-active, but the on-premises firewall was set up with only one tunnel. About once a month, crew scheduling users lose access for about 90 seconds at random times. What is causing it? How do you make planned Azure maintenance go unnoticed?

> **The idea:** **Active-active** needs both sides to play their part. With only one tunnel built, maintenance on that gateway instance cuts the connection until it recovers.

#### Architectural answer

**1. Root cause / core challenge**

Active-active (both gateway instances work at once) needs both sides to do their part. Azure did its part: each gateway instance has its own public IP and builds its own IPsec tunnel. Learn says clearly that you "still need to configure your on-premises VPN device" to accept or create **two** tunnels. The firewall built only one, to instance 0.

When Azure does planned maintenance on instance 0, that tunnel drops. Learn says the on-premises device should then remove the routes for that tunnel and use the other active tunnel. There is no other tunnel. So crew scheduling is offline until instance 0 restarts and IKE creates new keys. That is your 90 seconds.

This half-built design is even worse than plain active-standby (one working, one waiting). Learn gives 10 to 15 seconds for a planned failover there.

The random timing has a cause too. The VPN Gateway FAQ says you cannot get advance notice of network gateway maintenance. And nobody has set a time window for it.

How to prove it:

- Put `GatewayDiagnosticLog` (primary changes and maintenance events) and `TunnelDiagnosticLog` (tunnel disconnects with a reason) next to the help-desk tickets.
- Split the **Tunnel Bandwidth** metric (`TunnelAverageBandwidth`) by `Instance`. Only one instance ever carries data.
- The firewall settings show one IKE peer and static routes, with no BGP.

**2. Production architectural fix**

1. **Build the second tunnel.** Add a tunnel on the firewall to the gateway's second public IP, with the same pre-shared key (shared password) and IPsec/IKE policy. On the Azure side, both tunnels belong to the same connection. So Azure needs no change.
2. **Run BGP over both tunnels.** Connect to both of the gateway's BGP addresses and advertise the same on-premises prefixes on each. When one tunnel fails, its routes are removed and traffic moves to the other. Use ECMP (sharing across equal paths) on the firewall if it supports it. Without BGP, failover depends on the vendor's tunnel checks and static-route settings. That is slower and harder to prove.
3. **Use two devices if the firewall is a single box.** Learn's most reliable option is two on-premises devices. It uses two local network gateways, two connections and separate BGP addresses. It has four tunnels, with every device linked to every instance.
4. **Also set a maintenance window.**
   - Create a maintenance configuration with the **Network gateways** scope, in the gateway's region.
   - The window must be at least 5 hours long and repeat daily. It can take up to 24 hours to take effect.
   - It does not cover host updates or critical security fixes. So it reduces short drops. Only the second tunnel removes them.
   - If there is also an ExpressRoute gateway, give it a separate window.
5. **Practise the failure on purpose.** In a change window, reset one instance at a time. Measure the gap with Connection Monitor from the crew-scheduling subnet. Then do the same on the other instance and on each on-premises device.

```bash
# Failover drill, one instance per run (shape only — check the current docs)
RG=rg-hub; GW=vpngw-hub
az network vnet-gateway show -g $RG -n $GW --query "bgpSettings.bgpPeeringAddresses[].{ip:defaultBgpIpAddresses, cfg:ipconfigurationId}"
az network vnet-gateway reset -g $RG -n $GW --gateway-vip <instance-0-public-ip>
# Pass: BGP stays up on the other tunnel and the probe loses at most a few packets
az network vnet-gateway reset -g $RG -n $GW --gateway-vip <instance-1-public-ip>
```

```mermaid
flowchart LR
    subgraph onprem["On-premises"]
        FW["Firewall<br/>BGP ASN 65010"]
    end
    subgraph gw["VPN Gateway, active-active"]
        I0["Instance 0<br/>public IP 1, BGP peer 1"]
        I1["Instance 1<br/>public IP 2, BGP peer 2"]
    end
    VN["Virtual Network<br/>crew scheduling"]
    FW -->|"tunnel 1 with BGP"| I0
    FW -.->|"tunnel 2 with BGP, missing today"| I1
    I0 --> VN
    I1 --> VN
```

6. **Safety rule.** Alert when `BgpPeerStatus`, split by `Instance`, shows any instance with no peer for 5 minutes. Then a half-built active-active gateway alerts someone on day one, not after the first outage.

**3. Key trade-offs**

- **Different paths.** Learn says Azure spreads connections over both tunnels, and on-premises may choose a different one for the reply. A stateful firewall cluster must share connection state across both tunnels, or connections drop.
- **BGP** is a new skill for some firewall teams. Static routes avoid it, but then failover depends on the vendor and is slower.
- **Cost** is small. Active-active has no extra charge except the second public IP.
- **Maintenance windows** reduce surprise, not risk.

#### Follow-up question and quick answer

> **Follow-up:** Would changing the gateway back to active-standby have been a quicker fix?
>
> **Quick answer:** It would shorten planned drops to Learn's 10 to 15 seconds, because the standby takes over the single tunnel address. But the firewall and its one tunnel remain single points of failure. With two tunnels and BGP, planned maintenance goes unnoticed. So fix the firewall, not the gateway.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Tuesday, 02:10: the VPN that dropped during the backup window](#az-hub-spoke/h-tuesday-02-10-the-vpn-that-dropped-during-the-backup-window) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

### Q132. Certificate P2S to Entra ID with Conditional Access

> **Scenario.** An education provider runs point-to-site VPN with certificate sign-in for 5,000 staff. A contractor's laptop with a copied client certificate is stolen, and removing access takes a day. How do you redesign remote access with Entra ID, MFA and Conditional Access? What breaks during the move?

> **The idea:** Certificate sign-in checks only the certificate, so whoever holds it is treated as the user. Entra ID adds identity checks you can remove at once.

#### Architectural answer

**1. Root cause / core challenge**

With Azure certificate sign-in, the gateway checks only one thing: the client certificate was issued under an uploaded root certificate. Whoever holds the copied certificate and its private key *is* the user, as far as Azure knows.

There is no password, no second step and no device check. To remove access, you add the certificate's thumbprint (its ID code) to the gateway's revoked list. That is a manual change, and a day of tickets and approvals stood in front of it.

So the real fault is not speed. It is that the login is a file that can be copied, with no identity behind it. With 5,000 users, every lost laptop repeats the same race.

How to prove it:

- `P2SDiagnosticLog` records where connections come from, for OpenVPN and IKEv2. Search it for the stolen certificate's subject name after the theft.
- The point-to-site settings show one root, and an empty or out-of-date revoked list.

**2. Production architectural fix**

1. **Contain it today.** Add the stolen certificate's thumbprint to the revoked list now. That takes minutes, not a day. Check whether the laptop also held the root's private key. If it did, replace the root, because you can no longer trust any certificate it signed.
2. **Check the requirements.** Entra ID sign-in needs a route-based gateway that is not the Basic SKU. It works only with the **OpenVPN** tunnel type and the **Azure VPN Client** app.
3. **Use the audience that Microsoft already registered.** (The audience is the app ID that the sign-in token is for.) Set it to `c632b3df-fb67-4d84-bdcf-b95ad541b5c8`. You need no app registration in your tenant and no admin consent. The older audience that you register by hand (`41b23e61-…` in Azure Public) stops working on 31 March 2028, so do not start a new design on it. A gateway holds one audience at a time.
4. **Run both sign-in methods side by side.** Learn allows the tunnel types "IKEv2 and OpenVPN" with "Microsoft Entra ID and Azure Certificate". Entra ID then uses OpenVPN. Certificate users keep working while you move people group by group.

```bash
# Parallel run on one gateway (shape only — check the current docs)
TENANT=<tenant-guid>
az network vnet-gateway update -g rg-conn -n vpngw-p2s \
  --client-protocol IkeV2 OpenVPN \
  --vpn-auth-type AAD Certificate \
  --aad-tenant "https://login.microsoftonline.com/$TENANT" \
  --aad-audience c632b3df-fb67-4d84-bdcf-b95ad541b5c8 \
  --aad-issuer "https://sts.windows.net/$TENANT/"
az network vnet-gateway vpn-client generate -g rg-conn -n vpngw-p2s
```

5. **Add Conditional Access** (rules on who may sign in, and how).
   - Target the **Azure VPN Client** app with a policy that requires MFA. Ideally require a method that resists phishing (fake sign-in pages).
   - Set **User assignment required**, and assign staff and contractor groups separately.
   - Conditional Access needs Entra ID P1 or higher for every user it covers.
6. **Deploy the client.** Send the Azure VPN Client and `azurevpnconfig.xml` through Intune (device management), one group at a time. Watch `P2SDiagnosticLog` for failures.
7. **Close the old way in.** When the last group uses Entra ID, remove certificate sign-in and the IKEv2 tunnel type, then delete the root. Until then, anyone with a certificate still skips MFA.

The new steps when someone leaves: disable the account and cancel its sessions. The VPN FAQ says the client renews its token about every hour. So an open tunnel can continue for up to that long after you disable the account. Write this in the runbook (the operations guide).

**What breaks:**

- **Built-in VPN clients.** The VPN clients built into Windows and macOS cannot use Entra ID sign-in.
- **Windows 10.** Learn supports the Azure VPN Client for Windows only on Windows 11.
- **Linux.** The Azure VPN Client for Linux (Preview) was retired on 31 August 2026.
- **Mobile.** Learn lists Entra ID clients for Windows and macOS only, so iPads and phones lose access.
- **Short sign-in frequency.** A very strict sign-in frequency policy makes tunnels drop and ask for sign-in in the middle of a lesson.
- **DNS.** The client applies DNS through NRPT rules. See [Q121](#sa-m03/h-q121-p2s-contractors-cannot-resolve-a-private-key-vault).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Entra ID with Conditional Access | MFA, access by group, cancel access by identity | OpenVPN and the Azure VPN Client only. P1 licences |
| Keep certificates for the excluded devices | Linux and mobile keep working | A second, weaker way in that you must control |
| RADIUS with NPS and the Entra MFA extension (a separate sign-in server) | Built-in clients plus MFA | NPS servers to run and patch |

#### Follow-up question and quick answer

> **Follow-up:** 150 Linux engineers and the trainers who use iPads cannot use Entra ID sign-in. What do you do?
>
> **Quick answer:** Do not leave certificates on the main gateway for them. Give them a separate, small path. Use short-life certificates per user from a company certificate system (PKI) with automatic removal, or RADIUS with MFA. Even better, move what they really need (admin access, a training website) to Bastion or a private web app behind Entra ID.

> 🔗 **Go deeper:** [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) · [MFA, authentication strengths and phishing-resistant methods](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods)

### Q133. Encrypting 8 Gbps of cardholder data over ExpressRoute

> **Scenario.** A card payment company sends card data over ExpressRoute private peering. Its card security assessor (QSA) notes the circuit does not encrypt traffic by default. Which encryption option do you choose for 8 Gbps of steady traffic? What does it cost in speed, operations and failover design?

> **The idea:** A private circuit isn't an encrypted one. You add encryption yourself, and each option limits speed and changes operations in its own way.

#### Architectural answer

**1. Root cause / core challenge**

The QSA (card security assessor) is right. Learn says ExpressRoute traffic is not encrypted by default. "Private" means it is not on the internet.

It does not mean encrypted. The data still crosses a provider's network and its cable links. PCI DSS (the card security standard) requirement 4 is written about open, public networks.

So the QSA decides whether a private circuit needs link encryption. Assume they will ask for it.

The three options encrypt **different parts of the path**, and that is the real decision:

- **MACsec** (layer 2, the cable level) protects only the physical link between your routers and Microsoft's edge routers. It needs **ExpressRoute Direct** (your own ports at Microsoft). Circuits from a provider cannot use it.
- **IPsec over private peering** (layer 3, the IP level) runs from your VPN device all the way to an Azure VPN gateway, through the circuit.
- **TLS** (application level) runs from the client to the service, on every hop, including inside Azure.

The hidden limit is IPsec speed.

- Learn's figure per tunnel for VpnGw4AZ and VpnGw5AZ is 2.3 Gbps with GCMAES256.
- For 8 Gbps you need at least four tunnels, because 8 ÷ 2.3 ≈ 3.5.
- You need a SKU whose total test figure is 10 Gbps, and that figure is not a promise.
- If maintenance takes one instance, half the tunnels go with it.
- About 4.6 Gbps is then left for an 8 Gbps load.

**2. Production architectural fix**

1. **List the traffic first.** Use ExpressRoute Traffic Collector (it samples 1 in 4,096) and VNet flow logs to list every cardholder data flow by port. Most will already use TLS, such as HTTPS APIs and encrypted SQL. The rest is the real problem: file transfers, data copying, old protocols.
2. **Make TLS the main protection.**
   - Require TLS 1.2 or later on every cardholder data flow.
   - Use mTLS (both sides show certificates) between services.
   - Check the minimum TLS version on PaaS services with Azure Policy.

   TLS grows with the number of servers and has no gateway limit. It is also proof that a QSA can test from end to end.
3. **Add MACsec if you use ExpressRoute Direct.** It runs in hardware with no speed cost on Microsoft's side. It encrypts everything on the port, including BGP.
   - Keep the CAK and CKN (the two key values) in Key Vault with soft delete on. Do not put that vault behind a private endpoint, or ExpressRoute's management system cannot read it.
   - Use GCM-AES-256. XPN ciphers are only for ports of 40 Gbps and above.
   - Turn on **SCI** if your routers are Cisco.
   - Turn it on for one link at a time, after you move traffic to the other.
4. **Use IPsec only for what is left.**
   - Send the few flows without TLS through tunnels. Do not tunnel all 8 Gbps.
   - Turn on gateway private IPs, and *Use Azure Private IP Address* on the connection.
   - Advertise **more specific prefixes** for those subnets over the VPN BGP session than over ExpressRoute.
   - Learn warns that if the same prefix is on both, Azure picks ExpressRoute, with no encryption.
5. **Watch for a silent fall back to no encryption.** Alert on `BgpRoutesLearned` for the VPN connection, and check effective routes daily. If the VPN prefix is removed, traffic goes back to plain ExpressRoute with no error.

```powershell
# Rotate or enable MACsec on link 1 only, after draining traffic to link 2 (shape only — check the current docs)
$p = Get-AzExpressRoutePort -ResourceGroupName rg-er -Name erd-lon
$p.Links[0].MacSecConfig.CknSecretIdentifier = $ckn.Id
$p.Links[0].MacSecConfig.CakSecretIdentifier = $cak.Id
$p.Links[0].MacSecConfig.Cipher = "GcmAes256"
$p.Links[0].MacSecConfig.SciState = "Enabled"   # Cisco on-premises routers
Set-AzExpressRoutePort -ExpressRoutePort $p
# Verify ARP and BGP on link 1, move traffic back, then repeat for Links[1]
```

**3. Key trade-offs**

| Option | Part covered | Speed | Operations | Failover |
|---|---|---|---|---|
| MACsec | Your edge to Microsoft's edge | No loss on Microsoft's side | ExpressRoute Direct only. Pre-shared keys. A wrong key drops the link with no fallback | Change keys per link. Each link must carry the full load |
| IPsec over ExpressRoute | VPN device to VNet | 2.3 Gbps per tunnel. 10 Gbps total test figure | BGP prefix design. Size the ExpressRoute gateway too | Half the tunnels go with one instance |
| TLS | End to end | Grows with the number of servers | Managing certificate renewal. Proving everything is covered | None at network level |

My choice: TLS everywhere, MACsec where ExpressRoute Direct exists, and IPsec only for named exceptions.

#### Follow-up question and quick answer

> **Follow-up:** It is time to change the MACsec key. How do you change it without an outage?
>
> **Quick answer:** You cannot change both ends at the same instant. Learn supports only pre-shared key mode, and a wrong key stops the connection with no unencrypted fallback. Move traffic to link 2. Update the key on your router and on link 1 through the API. Confirm ARP and BGP, then do the same for link 2. This gives zero downtime, as long as each link can carry the full 8 Gbps alone.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Q125. 400 TB transfer stalls below a 10 Gbps circuit](#sa-m03/h-q125-400-tb-transfer-stalls-below-a-10-gbps-circuit)

### Q134. Replacing an underused ExpressRoute circuit with VPN

> **Scenario.** A software company pays for a 10 Gbps ExpressRoute circuit that is only 6% used. The CFO wants to replace it with site-to-site VPN to save money. Customers have a 50 ms latency SLA, and there is a nightly bulk copy. What do you advise, and what data would change your answer?

> **The idea:** Average use hides peaks and changes in delay. Look at both before you replace a private circuit with a link over the internet.

#### Architectural answer

**1. Root cause / core challenge**

The CFO has found a real problem but suggested the wrong fix. 6% of 10 Gbps is 600 Mbps **on average**. Averages hide the two things that matter here: the peak of the nightly sync, and how much the delay changes.

The real choice is not "ExpressRoute or VPN". It is "a circuit of the wrong size, or a path with no promise on delay". The ExpressRoute FAQ promises lower and more steady delay than internet paths.

VPN Gateway's own SKU page says its test figures are not guaranteed "due to Internet traffic conditions". A 50 ms promise to customers over an internet tunnel depends on other people's networks.

The sync is the second limit. Learn's best figure per tunnel is 2.3 Gbps (VpnGw4AZ and VpnGw5AZ with GCMAES256). A single flow stays in one tunnel. As an illustration, 5 TB in a 6-hour window:

- 5 TB is 40,000 Gb.
- 6 hours is 21,600 s.
- 40,000 Gb ÷ 21,600 s ≈ 1.85 Gbps all the time.

One tunnel might carry that. If the sync tool runs only a few large flows, it will not.

So the real waste is the circuit **size**. The fix is to make it the right size, not to replace it.

**2. Production architectural fix**

1. **Get the data (about two weeks).**
   - Export circuit metrics through diagnostic settings. Use 1-minute `BitsInPerSecond` and `BitsOutPerSecond` to find P95, P99 (the level that 95% or 99% of samples stay under) and the peak during the sync.
   - Learn's column notes say `Total` adds up the two MSEEs.
   - Get the monthly GB of data **going out** of Azure. You need it to choose between paying per GB (metered) and unlimited.
   - Run Connection Monitor tests to the same machines, over the circuit and over a trial VPN. Compare P99 delay, not the average.

```kusto
// Circuit utilisation over 90 days (shape only — check the current docs)
AzureMetrics
| where TimeGenerated > ago(90d)
| where ResourceId has "EXPRESSROUTECIRCUITS" and MetricName in ("BitsInPerSecond", "BitsOutPerSecond")
| extend Gbps = Total / 1e9
| summarize P95 = percentile(Gbps, 95), P99 = percentile(Gbps, 99), Peak = max(Gbps)
    by MetricName, Hour = hourofday(TimeGenerated)
| order by MetricName asc, Hour asc
```

2. **Get the right size by building new. You cannot shrink a circuit.**
   - Learn says clearly that you can raise bandwidth without downtime, but not lower it.
   - A smaller circuit means a new circuit, moving the connections and deleting the old one with the provider.
   - Billing starts when the service key is issued. So order when the provider is ready.
   - Size for the P99, plus the sync peak, plus room to grow. Do not size for the average.
3. **Choose the data plan from the outgoing data figures.**
   - Metered charges for outgoing data. Unlimited includes it.
   - You can change Metered to Unlimited on the same circuit, but not back. So a circuit on Unlimited can become Metered only through the rebuild.
   - Your Azure region may be in the same city as the peering location. Then check the price of **ExpressRoute Local**, which includes outgoing data in the circuit price.
   - Make every price comparison on the [ExpressRoute pricing page](https://azure.microsoft.com/pricing/details/expressroute/). I will not quote prices that change.
4. **Spend the savings on backup.** Today's single circuit at one peering location has no protection if that location fails. Add an active-active site-to-site VPN as backup (see [Q131](#sa-m03/h-q131-single-on-premises-tunnel-on-an-active-active-gateway)). Or price a second, smaller circuit at another location.
5. **Smooth the sync.** Slow it down or spread it over the time window, so its peaks do not decide the circuit size.

**3. Key trade-offs**

| Option | Steady delay | Bulk sync | Main cost |
|---|---|---|---|
| Keep 10 Gbps | High | Lots of spare capacity | Paying for unused capacity |
| Right-sized circuit plus VPN backup | High | Sized to the measured peak | Months of paying for both during the rebuild |
| VPN only | Depends on the internet | Limits per tunnel and per flow | Gateway SKU plus internet data out |

**What would change my answer:**

- The customers' 50 ms traffic may never use the circuit (it reaches Azure over the internet), with only internal sync using it. Then VPN only can be defended.
- If P99 or the sync peak is close to today's 10 Gbps, keep the size.
- If a regulator requires a private path, VPN is not possible.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why you cannot just shrink the circuit next week.
>
> **Quick answer:** Because ExpressRoute does not support lowering bandwidth. It means a new circuit with the provider, running both while connections move, then removing the old one. Unlimited cannot change to Metered on the same circuit either. Plan it as a small migration project with a few weeks of overlap, not a settings change.

> 🔗 **Go deeper:** [VPN as ExpressRoute backup: how the failover really works](#az-hub-spoke/h-vpn-as-expressroute-backup-how-the-failover-really-works) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

## Outbound connectivity, NAT Gateway and SNAT exhaustion (Q135–Q142)

Outbound means traffic leaving your network. **SNAT** shares a public address by giving each connection a port, and those ports can run out.

### Q135. SNAT exhaustion on App Service payment calls

> **Scenario.** Your App Service makes thousands of HTTPS calls per minute to a payment partner. Suddenly, some calls fail with `SocketException` errors, although CPU is at 15%. Which Azure network limit did you hit? How do you set up Azure NAT Gateway to fix it?

> **The idea:** Every outgoing call needs a free source port. An app can run out of ports while its CPU is idle. **NAT Gateway** gives a much larger pool.

#### Architectural answer

**1. Root cause / core challenge**

The app is not busy. It is **waiting for a port**. SNAT means the source address is rewritten for outgoing calls, and each call needs a free port number. Shared (multi-tenant) App Service sends internet traffic through shared SNAT on load balancers that Azure manages. Learn gives the rules:

- Each instance (server) starts with **128** SNAT ports set aside for it.
- Repeated connections to the **same address and port** use them up. A single payment partner on `:443` is exactly that.
- The port of a closed connection can be used again only after **four minutes**.

As an illustration, take 3,000 calls a minute across 3 instances, with a new connection for every call:

- Each instance makes about 1,000 calls a minute.
- Each port is held for 4 minutes, so 1,000 × 4 = 4,000 ports are waiting.
- Only 128 are set aside.

New connections wait until a port is free, then time out. They appear as `SocketException` errors while the CPU does nothing. The usual cause is a new `HttpClient` for each request, so every call opens a new TLS connection.

How to prove it:

- **Diagnose and solve problems → SNAT Port Exhaustion** shows ports used per instance. Learn's advice is to stay below 128. There is no SNAT metric to alert or autoscale on.
- The **TCP connections** check separates the TCP limit per worker from SNAT.
- Application Insights (app monitoring) shows failed calls only to the partner's host. The code creates `new HttpClient(` for each request.

**2. Production architectural fix**

1. **Reduce the harm now.** Add more instances (scale out). Each instance brings its own 128 ports. Learn suggests staying under about 100 outgoing connections per instance to each destination.
2. **Reuse connections (the real fix).**
   - Use a typed client from `IHttpClientFactory`, or one long-living `HttpClient` on a `SocketsHttpHandler`.
   - Set `PooledConnectionLifetime`, so DNS changes are still noticed.
   - Set `PooledConnectionIdleTimeout` **below 4 minutes**. Then the pool (the set of kept connections) never reuses a connection that NAT has already closed.
   - A pool of tens of kept-open connections replaces thousands of new ones.
3. **Add NAT Gateway for more ports and a fixed IP.** NAT Gateway is a service that handles outgoing internet traffic for a subnet.
   - Use **regional VNet integration** (connects the app to your VNet) into its own subnet. Learn says a `/26` covers the largest size of one plan.
   - **Send all traffic** through it, with `outboundVnetRouting.allTraffic=true`. The old `vnetRouteAllEnabled` still works.
   - Attach a NAT gateway to that subnet. Choose **StandardV2**, which is zone-redundant (Standard lives in one zone).
   - Each public IP gives 64,512 SNAT ports, with up to 16 IPs.
   - The real limit here is **50,000 connections at the same time per public IP to the same destination**. So choose the number of IPs from the peak number of open connections to the partner.
   - A port closed normally (with FIN) can be used again for the same destination after about 65 seconds, not 4 minutes.
4. **Get the partner's allow list updated first.** Outgoing traffic moves from App Service's shared addresses to the NAT IPs. A public IP prefix (a reserved block of IPs) lets you add capacity without changing the allow list again.
5. **Keep Azure traffic off SNAT.** Learn requires Storage traffic to use private or service endpoints when App Service uses NAT Gateway. Do the same for SQL and Key Vault. Private endpoints have no SNAT limit.
6. **Safety rules.**
   - Alert when the NAT gateway's `SNATConnectionCount` with `ConnectionState` = Failed is above 0.
   - Keep the 4-minute idle timeout.
   - Block a new `HttpClient` per request with an analyser rule (an automatic code check).

```bash
# Default SKU shown; for StandardV2 add its SKU flag and StandardV2 public IPs (shape only — check the current docs)
RG=rg-pay; APP=app-checkout; VNET=vnet-app; SUB=snet-appsvc
az webapp vnet-integration add -g $RG -n $APP --vnet $VNET --subnet $SUB
az resource update -g $RG -n $APP --resource-type "Microsoft.Web/sites" \
  --set properties.outboundVnetRouting.allTraffic=true
az network public-ip prefix create -g $RG -n pfx-pay-egress --length 31   # 2 IPs to allowlist
az network nat gateway create -g $RG -n nat-pay --public-ip-prefixes pfx-pay-egress --idle-timeout 4
az network vnet subnet update -g $RG --vnet-name $VNET -n $SUB --nat-gateway nat-pay
```

```mermaid
flowchart LR
    APP["App Service<br/>route all traffic"] --> SUB["Integration subnet<br/>/26, delegated"]
    SUB --> NAT["NAT Gateway<br/>public IP prefix /31"]
    NAT -->|"up to 50,000 concurrent per IP<br/>to the same endpoint"| PART["Payment partner API<br/>allowlists the prefix"]
    SUB -->|"private endpoint, no SNAT"| SA["Storage Account"]
```

**3. Key trade-offs**

- **Connection pooling** is free and fixes the cause. NAT Gateway without it only moves the limit higher, and you will hit it later.
- **NAT Gateway** adds an hourly charge plus data processing, a subnet to size and an allow-list change. In return, you get your own outgoing IP that you can audit.
- **Azure Firewall instead** checks outgoing traffic and supports rules by host name. It costs more, and you must plan its own SNAT ports. Choose it when security requires outgoing traffic to be inspected.

#### Follow-up question and quick answer

> **Follow-up:** After moving to NAT, a few calls fail with connection resets every morning. Why?
>
> **Quick answer:** Kept connections were unused overnight for longer than the NAT gateway's 4-minute idle timeout. NAT removed them and answered the next packet with a TCP reset. Set `PooledConnectionIdleTimeout` below 4 minutes, or send TCP keepalives. Do not raise the NAT timeout.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Q5. Scale out or move to Premium v4](#sa-m01/h-q5-scale-out-or-move-to-premium-v4)

### Q136. Late-2026 VNet with no outbound path

> **Scenario.** A data team builds a new VNet in late 2026 for a VM scale set. The VMs cannot download packages, reach Windows Update or activate. The same VMs in a 2023 VNet work, and the NSGs block nothing. What changed in Azure? Which explicit internet exit do you pick?

> **The idea:** New VNets now make subnets private by default. Nothing blocks the traffic, but nothing gives it a way out until you choose one.

#### Architectural answer

**1. Root cause / core challenge**

Nothing is blocked, but nothing gives a way out to the internet either. With the networking API released after 31 March 2026, subnets in **new** VNets get `defaultOutboundAccess=false`. They are private subnets.

Existing VNets were not changed. So in the 2023 VNet the setting is `null` (not set), and its VMs still get a hidden outgoing IP that Microsoft owns.

NSGs only filter traffic. They cannot create a path out. Effective routes still show `0.0.0.0/0` to `Internet`, so the network looks healthy.

Learn names what stops working: in a private subnet, activating or updating Windows needs a method for outgoing traffic that you set up yourself. Two details make the signs confusing:

- **Azure Storage in the same region can still be reached** without that method. So input data in blobs loads, while `pip install` and Windows Update time out.
- **Activation must come from an Azure public IP**, according to Learn's article on KMS (Windows activation). Sending the traffic on-premises over ExpressRoute will not fix activation.

Instances in a Flexible scale set (a group of identical VMs) never get default outbound access anyway. [Q32](#sa-m01/h-q32-private-subnet-strands-a-new-scale-set) covers that template trap. This answer is about the choice of internet exit for the whole company.

How to prove it:

- `az network vnet subnet show ... --query defaultOutboundAccess` returns `false` on the new subnet and `null` on the old one.
- On a VM, `Test-NetConnection azkms.core.windows.net -Port 1688` fails, while a connection to the blob address of a storage account in the region works.

**2. Production architectural fix**

1. **Do not change the subnet back to non-private.** That brings back an IP that you do not own and that can change without notice.
2. **Decide with one question: must internet traffic from this spoke be inspected and logged?**
   - **Yes** (usual in a landing zone). Add a UDR that sends `0.0.0.0/0` to the hub Azure Firewall. Allow these:
     - The `WindowsUpdate` FQDN tag (a ready-made list of host names).
     - TCP 1688 to the two documented KMS addresses.
     - The package download sites by full name.

     The firewall leaves Azure from an Azure public IP (its own, or a NAT gateway on its subnet; see Q137), so activation works.
   - **No.** Attach NAT Gateway StandardV2 to the scale set subnet. It needs no route table and is zone-redundant. Each IP gives 64,512 SNAT ports, and partners get fixed IPs.
   - **Do not use load balancer outbound rules.** There is no public load balancer here, and you would have to manage SNAT ports per VM.
   - **Do not use public IPs on each VM.** Attackers could then reach every VM from the internet.
3. **Stop every VM downloading the same files from the internet.** Through a firewall, adding many VMs at once means paying to process the same packages for each one. Build runtimes into an image in Azure Compute Gallery (a store of VM images). Serve packages from a private package feed reached through a private endpoint. Internet traffic then shrinks to OS updates, activation and a few rare cases.
4. **Remove old bypass routes.** Spokes copied from older forced-tunnel designs often have KMS or service-tag routes with next hop `Internet`. Learn says these stop working in a private subnet unless the source also has its own outbound method. Replace them with firewall rules.
5. **Safety rule.** The subnet module cannot be deployed without an internet exit attached. A test after deployment runs `slmgr /ato` (activate), a Windows Update scan and a package download.

```bash
# Hub firewall rules for the batch spoke (shape only — check the current docs)
RCG="-g rg-hub --policy-name fwp-hub --rule-collection-group-name rcg-batch"
az network firewall policy rule-collection-group collection add-filter-collection $RCG \
  --name app-os-updates --collection-priority 200 --action Allow \
  --rule-type ApplicationRule --rule-name windows-update \
  --source-addresses 10.42.0.0/22 --protocols Https=443 --fqdn-tags WindowsUpdate
az network firewall policy rule-collection-group collection add-filter-collection $RCG \
  --name net-kms --collection-priority 210 --action Allow \
  --rule-type NetworkRule --rule-name azure-kms --ip-protocols TCP \
  --source-addresses 10.42.0.0/22 --destination-ports 1688 \
  --destination-addresses 20.118.99.224 40.83.235.53
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| UDR to the hub firewall | Rules by host name, central logs, one policy for outgoing traffic | Per-GB processing on large bursts of downloads, rules to maintain, an extra hop |
| NAT Gateway StandardV2 | Simplest, zone-redundant, many SNAT ports | No filtering by host name. Not offered in a few regions |
| Private feeds and prepared images | Adding VMs is faster and does not need the internet | An image pipeline and a feed to run |

#### Follow-up question and quick answer

> **Follow-up:** Can you keep `0.0.0.0/0` on the firewall but let Windows Update skip it to save cost?
>
> **Quick answer:** Only with routes for exact destination ranges to next hop `Internet`. In a private subnet these also need an outbound method, such as a NAT gateway on the subnet. Windows Update has no small, stable set of documented IPs, so you cannot maintain such an exception. KMS has two documented IPs, so you can. Keep Windows Update on the `WindowsUpdate` FQDN tag or an internal update server.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control) · [Q33. Inventory 300 VMs on default outbound](#sa-m01/h-q33-inventory-300-vms-on-default-outbound)

### Q137. Single firewall IP starves SaaS CRM connections

> **Scenario.** A shop's hub Azure Firewall has one public IP. At peak, about 2% of calls out to an online CRM (customer system) fail to connect. The vendor allows only your listed source IPs. Do you add public IPs to the firewall or attach a NAT Gateway? How do you handle the allow list?

> **The idea:** SNAT ports run out **per destination**. Many calls to one service can exhaust them, even when the firewall has plenty of spare capacity.

#### Architectural answer

**1. Root cause / core challenge**

The firewall has run out of SNAT ports, and the limit is **per destination**. SNAT ports are the port numbers used when the firewall rewrites the source address for outgoing calls. Learn's known-issues page says Azure Firewall gives 2,496 SNAT ports per public IP per backend instance (firewall server).

There are two instances by default. That is 4,992 ports per flow tuple (destination IP, destination port and protocol). Scaling out (up to 20 instances) adds ports, but Learn says you cannot control it directly.

A SaaS CRM usually answers on only a few IPs on port 443. So calls to it from every spoke compete for the same few thousand ports.

An illustrative calculation:

- Peak demand is about 5,100 connections at the same time to one CRM IP.
- The firewall has 4,992 ports.
- (5,100 − 4,992) / 5,100 ≈ 2%.

So about 2% of new connections cannot get a port.

How to prove it:

- The firewall's **SNAT port utilization** metric peaks exactly when the failures happen. Above 95%, the **Firewall health state** metric shows Degraded, with reason SNAT port. Learn says new connections may then fail now and then, while existing ones continue.
- Application rule logs show the CRM as the top destination. Client logs show failures to connect, not 4xx or 5xx responses.
- Check the client too. Opening a new connection for every call, instead of reusing them (pooling), multiplies the demand.

**2. Production architectural fix**

1. **Get the allow list changed first.** With several public IPs, the firewall picks the source IP **at random**, and so does a NAT gateway. Say you add an IP that the vendor has not allowed. Then the 2% becomes a much larger random failure rate. Get written confirmation for the new range, then attach it.
2. **Choose the method:**
   - **Add public IPs.**
     - Cheaper and simpler. Capacity grows in equal steps: 2,496 ports per IP per instance.
     - Learn's known-issues page suggests at least five IPs for firewalls that tend to run out of SNAT ports.
     - Azure Firewall cannot attach a prefix (an IP block) itself. But it can use single public IPs taken from a public IP prefix. The vendor then allows one prefix, not a list.
   - **Attach NAT Gateway StandardV2 to `AzureFirewallSubnet`.** This is the lasting fix.
     - Each IP gives 64,512 ports, given out as needed, and up to 50,000 connections at the same time per IP to the same destination.
     - Outgoing traffic then leaves from the **NAT gateway's** IPs, with no extra UDR and no double NAT.
     - The firewall's own IP still serves DNAT (incoming forwarding) and management.
     - Use StandardV2 with a zone-redundant firewall. A Standard NAT gateway lives in one zone and becomes the single point of failure.
   - My choice is NAT StandardV2 with a small StandardV2 public IP prefix. It removes the limit for every future SaaS destination, not just the CRM. **Exception:** the hub may be a Virtual WAN secured hub. NAT Gateway is not supported there, so add firewall IPs from a prefix.
3. **Switch over safely.** Attaching NAT to the firewall subnet moves **new** connections to the NAT IPs. Learn warns that existing firewall connections might be interrupted, so do it in a quiet time. Keep the old firewall IP on the vendor's allow list until old connections end.
4. **Reduce demand.** Make the CRM clients keep and reuse connections, with retries that wait longer each time (back off).
5. **Safety rule.**
   - Alert on the **SNAT port utilization** metric well before the 95% level (for example 80%, adjusted from past data).
   - Alert on the NAT gateway's SNAT connection count, split by failed connections.
   - Keep a list of your outgoing IPs, with which vendors allow which ranges.

```mermaid
flowchart LR
    SP["Spoke workloads<br/>UDR 0.0.0.0/0 to firewall"]
    subgraph hub["Hub VNet"]
        FW["Azure Firewall"]
        NAT["NAT Gateway StandardV2<br/>on AzureFirewallSubnet"]
    end
    CRM["SaaS CRM<br/>allowlists the NAT prefix"]
    NET["Internet clients"]
    SP --> FW
    FW -->|"outbound SNAT"| NAT
    NAT --> CRM
    NET -->|"inbound DNAT uses<br/>the firewall IP"| FW
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| More firewall IPs | Cheapest, no new resource, works in Virtual WAN | Grows in equal steps. Every IP must be on the allow list |
| NAT StandardV2 on the firewall subnet | 64,512 ports per IP, given out as needed, zone-redundant | NAT hourly and data charges. New outgoing IPs. Not in secured hubs |
| Fix pooling only | Free | Does not help if many connections are really open at once |

#### Follow-up question and quick answer

> **Follow-up:** The vendor will allow only two IPs. Does that rule out the NAT gateway?
>
> **Quick answer:** No. Two NAT IPs give 2 × 64,512 ports, against 2 × 2,496 per firewall instance. They also allow 50,000 connections at the same time per IP to each destination. Attach exactly those two StandardV2 IPs, not a larger prefix. Record this limit, so nobody later adds a third IP that the vendor will reject.

> 🔗 **Go deeper:** [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [Q33. Outbound access and SNAT](#az-interview-tier2/h-q33-how-does-outbound-internet-access-work-in-azure-what-is-snat-port-exhaustion-and-why-use-nat-gateway)

### Q138. NAT idle timeout resets pooled partner connections

> **Scenario.** A telecom billing service keeps open (pooled) connections to a partner API through a NAT Gateway. After a few quiet minutes, the first request on each connection fails with a reset, and retries work. What is silently closing the connections? How do you fix it without turning off pooling?

> **The idea:** A NAT gateway drops a connection that stays silent too long, without telling either side. The app finds out on the next request.

#### Architectural answer

**1. Root cause / core challenge**

The NAT gateway's **TCP idle timeout** is closing them. This is how long a connection may be silent before it is removed. It is 4 minutes by default, and can be set from 4 to 120 minutes.

When a connection sends no packets for that long, the NAT gateway removes it. In Learn's words, it does so **silently**.

Nothing tells either end. So the client and the partner both still think the connection is open. Learn says a TCP RST (reset message) is sent only later. That happens when traffic arrives on a connection that no longer exists, and only the sender gets it. So the order of events is:

1. The connection is silent for more than 4 minutes, and the NAT record expires without any message.
2. The pool (the set of kept-open connections) gives that connection to the next request. The request reaches the NAT gateway, which finds no record and sends a RST back to the client.
3. The client reports "connection reset". The retry opens a new connection, and succeeds.

The pool keeps unused connections longer than the NAT gateway does. So it holds connections that are already dead. On .NET 6 and later, `SocketsHttpHandler.PooledConnectionIdleTimeout` is 1 minute by default, so the default would have prevented this. Look for a setting that overrides it, or a different client library, with a longer idle limit.

How to prove it:

- Capture packets on the VM. Each failure is a request on a connection that was silent for more than 240 seconds. It is answered at once by a RST, with no response from the partner.
- `az network nat gateway show --query idleTimeoutInMinutes` returns 4, and the pool's idle setting in the code is longer.

**2. Production architectural fix**

1. **Make the pool drop connections first.** Set the pool's idle limit **below the shortest idle timer on the path**. That includes the NAT gateway's 4 minutes, and any idle limit on the partner's load balancer. Use 60–90 seconds. This alone stops dead connections being reused.
2. **Keep useful connections alive.** Turn on TCP keepalives (small "still here" packets), with the first one sent well under 4 minutes. Learn says keepalives restart the NAT idle timer. Only one side needs them, and the app does not see them. For HTTP/2 or gRPC, also use the protocol's own keepalive pings.
3. **Make the retry safe, not just lucky.**
   - A billing call that fails with a reset may or may not have reached the partner. In general, the client cannot know.
   - Send an idempotency key (a unique ID, so a repeat is not charged twice) with every charge request.
   - Allow one immediate retry, on a new connection, for resets on reused connections.
   - For all other errors, wait longer before each retry.
4. **Raise the NAT idle timeout only as a last choice.** Learn advises against values above 4 minutes, because unused connections then hold SNAT ports longer. This raises the risk of running out.
5. **Safety rule.** Make the shared HTTP client factory set the idle limit and keepalives, so new services get them automatically. Alert, per destination, on resets on the first request.

```csharp
// Shape only — check the current docs for your .NET version
var handler = new SocketsHttpHandler
{
    PooledConnectionIdleTimeout = TimeSpan.FromSeconds(75),  // under NAT's 4 minutes
    PooledConnectionLifetime    = TimeSpan.FromMinutes(10),  // also picks up DNS changes
    ConnectCallback = async (ctx, ct) =>
    {
        var s = new Socket(SocketType.Stream, ProtocolType.Tcp) { NoDelay = true };
        s.SetSocketOption(SocketOptionLevel.Socket, SocketOptionName.KeepAlive, true);
        s.SetSocketOption(SocketOptionLevel.Tcp, SocketOptionName.TcpKeepAliveTime, 120);
        s.SetSocketOption(SocketOptionLevel.Tcp, SocketOptionName.TcpKeepAliveInterval, 30);
        try { await s.ConnectAsync(ctx.DnsEndPoint, ct); return new NetworkStream(s, true); }
        catch { s.Dispose(); throw; }
    }
};
```

```mermaid
sequenceDiagram
    participant App as Billing service pool
    participant NAT as NAT Gateway
    participant API as Partner API
    App->>NAT: request on connection C1
    NAT->>API: forwarded, flow active
    Note over App,API: 5 minutes with no packets
    Note over NAT: idle timeout, flow dropped silently
    App->>NAT: next request reuses C1
    NAT-->>App: TCP RST, flow unknown
    App->>NAT: retry on new connection C2
    NAT->>API: new flow succeeds
```

**3. Key trade-offs**

- **A shorter pool idle limit** means extra TCP and TLS set-up after quiet times. This costs delay and CPU, not failures.
- **Keepalives** keep SNAT ports in use for connections that are silent but alive. With many destinations, count the ports.
- **A longer NAT idle timeout** is just one setting. But it swaps resets for a risk of running out of SNAT ports, and it hides the client bug.
- **Idempotency keys** need the partner to support them. If the partner does not, keep your own record on your side to stop duplicates.

#### Follow-up question and quick answer

> **Follow-up:** The partner also complains about resets on its side. How does that happen?
>
> **Quick answer:** The same thing happens in the other direction. The partner's server may send something on the expired connection, such as a late response, a server keepalive or a FIN (close message). The NAT gateway answers it with a RST. Keepalives from your side keep the connection alive for both ends.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [NAT Gateway](#azs-networking/h-nat-gateway)

### Q139. Zonal NAT to StandardV2 without breaking allowlists

> **Scenario.** A travel booking platform has a NAT Gateway in zone 1 only. A zone 1 outage stopped outbound traffic for all three zones. 20 airline partners allow only the current public IPs. How do you move to NAT Gateway StandardV2, when you cannot upgrade it in place?

> **The idea:** A zonal NAT gateway lives in one zone. If that zone fails, servers in healthy zones also lose their way out. Plan the address change with partners.

#### Architectural answer

**1. Root cause / core challenge**

A Standard NAT gateway is **zonal** (it lives in one zone, one data centre group). Learn says that if the NAT gateway's zone has an outage, every VM in the attached subnets loses internet access, even VMs in healthy zones. The servers were spread across zones, but their only way out was not.

StandardV2 fixes that. It is zone-redundant (spread across zones) by default. When a zone fails, instances in that zone drop their open connections, and retries go through healthy zones. But Learn rules out the easy way:

- You cannot upgrade Standard to StandardV2, or change a NAT gateway's zone setting after you create it.
- StandardV2 needs **StandardV2 public IPs or prefixes**. You cannot attach existing Standard public IPs. Your own IP ranges (BYOIP) are not supported either.
- A subnet can have only one NAT gateway. So the swap breaks existing connections, and Learn says to plan downtime.
- StandardV2 is not available in Canada East, India South Central, Sweden South or West India. Check the region first.

So the real problem is not the NAT gateway. It is that **20 outside allow lists must learn new IPs before any traffic uses them**.

How to see the current state: list the subnets on the NAT gateway with `az network nat gateway show --query subnets`, and its zone with `--query zones`. Get the IPs each partner has on file from your list of outgoing IPs. If there is no list, use their sign-up records.

**2. Production architectural fix**

1. **Build the new setup next to the old one.** Create a StandardV2 public IP prefix and a StandardV2 NAT gateway, attached to nothing yet. Make the prefix big enough to grow. A /28 gives 16 IPs, so 16 × 64,512 ports. Partners then allow one prefix once. You can add IPs inside it later with no new paperwork.
2. **Send the new range in advance.** Send all 20 partners the prefix. Ask them to allow it **as well as** the current IPs, and track their answers. A partner's change process can take weeks, so this step decides the timeline.
3. **Check each partner before you switch.** Create a small test subnet attached to the StandardV2 gateway. Different subnets in one VNet can use different NAT gateways. Make test calls to every partner from there. Record the result in StandardV2 flow logs, which the Standard SKU does not offer. A partner that fails still blocks the move.
4. **Swap one subnet at a time, in quiet hours.** Change each subnet's NAT link, check it, then continue. Existing connections reset, so the apps must already retry. Keep the Standard gateway and its IPs. To go back, you attach them again. That also breaks connections, but the old IPs are still allowed.
5. **This also protects you in the next outage.** Once partners allow the new prefix, the StandardV2 gateway is also the emergency backup. Before that, moving traffic to new IPs during a zone 1 outage would have broken all 20 partner links.
6. **Remove the old resources.** Wait for a test period. Then ask the partners to remove the old IPs, and delete the Standard resources.
7. **Safety rule.** Use Azure Policy to block new Standard NAT gateways where StandardV2 is offered. Alert on the datapath availability metric (is the traffic path working). Keep a list of outgoing prefixes and which partners use them, with a named owner.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Wait for all 20 confirmations | No partner outage | The single-zone risk stays for weeks |
| Switch when most partners confirm | Resilient sooner | Partners who have not confirmed will break. Do this only with their written agreement |
| Separate Standard NAT gateways, one per zone with its own subnet | No new SKU | Three sets of IPs to allow, and you place VMs in zones by hand. Use only where StandardV2 is not offered |

Price does not matter here: Learn says Standard and StandardV2 cost the same.

#### Follow-up question and quick answer

> **Follow-up:** One airline cannot change its allow list for three months. Do you delay the whole migration?
>
> **Quick answer:** No. Move every other subnet to StandardV2. Put that airline's connection in its own subnet, which keeps the Standard NAT gateway and its old IPs. Record it as a risk that depends on zone 1, with an end date and an owner. Move it when the airline confirms.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q109. Single-region hub becomes a three-region outage](#sa-m03/h-q109-single-region-hub-becomes-a-three-region-outage)

### Q140. NAT StandardV2 policy versus a delegated PostgreSQL subnet

> **Scenario.** Your platform policy requires NAT Gateway StandardV2 on every subnet in a new private-by-default VNet. The PostgreSQL flexible server rollout keeps failing on its delegated subnet, and the team wants a full exemption. What is the conflict? How do you give that subnet explicit internet access safely?

> **The idea:** A **delegated** subnet is handed to an Azure service to manage. Rules written for virtual machine subnets may not apply to it, or may break it.

#### Architectural answer

**1. Root cause / core challenge**

The policy assumes every subnet holds VMs. A delegated subnet is one handed to an Azure service to manage. A subnet delegated to `Microsoft.DBforPostgreSQL/flexibleServers` holds no VMs of yours.

Learn's page on default outbound access says private subnets **do not apply** to delegated or managed subnets that host PaaS services. The service manages their outgoing connections. PostgreSQL's networking page lists what the server really needs:

- port 5432 inside the subnet;
- Azure Storage for WAL archiving (saving the change log for recovery), through a `Microsoft.Storage` service endpoint that the service adds when the first server is created;
- Microsoft Entra ID, if Entra sign-in is used.

It also says that sending all Storage traffic through an NVA is not supported. So "StandardV2 NAT on every subnet" protects nothing here, and it can break the deployment.

It can break in three ways, and the deployment error tells you which one:

1. **`RequestDisallowedByPolicy`.** A `deny` policy blocks the change to the subnet, from your template or from the service's own update.
2. **A SKU or delegation error when you attach NAT.** Until May 2026, Learn listed PostgreSQL flexible server among the delegated subnets that StandardV2 could not attach to. The current page no longer lists it. So check whether your region and API version still refuse it.
3. **An internal server error on the subnet update.** Learn has a known issue. Adding a StandardV2 NAT gateway and turning on a service endpoint in the same operation can fail. A `deployIfNotExists` fix from policy may run at the same time as the service's own endpoint change. That fits this pattern.

Confirm with the Activity Log. Look for subnet writes by the policy's managed identity around the time of the failure.

**2. Production architectural fix**

1. **Refuse the full exemption.** At subscription or resource group level, it also frees every future VM subnet there.
2. **Fix the policy so it understands delegation.**
   - Require NAT only on subnets with no delegation, or with delegations where you really control the outgoing traffic, such as App Service VNet integration.
   - Keep the SKU requirement in a separate rule on `Microsoft.Network/natGateways`. It blocks Standard where StandardV2 is offered.
3. **Give the PostgreSQL subnet controls that fit it.** Use an NSG with outbound rules that allow 5432 inside the subnet, `Storage.<region>` and `AzureActiveDirectory`, then block `Internet`. Do not attach a route table that sends Storage through the firewall.
4. **If the server really needs to reach outside addresses** (for example, logical replication, copying data to an outside server):
   - Send only those address ranges to the hub firewall with a UDR. Leave Storage on the service endpoint.
   - If the policy owner still requires a NAT gateway, attach StandardV2 in a **separate** step after the first server is created.
   - Test it outside production first, because Learn no longer says either way whether this mix works.
5. **If you need an exemption while you rewrite the policy**, make it narrow. Use category `Mitigated` (Learn: the goal is met another way). Cover only the NAT definition's reference ID, at the smallest level the platform allows, with an `expiresOn` date.

The NAT rule below audits or blocks a subnet with no NAT gateway in only two cases. Either it has no delegation, or it has only delegations on a "needs NAT" list. Shape only: check the current aliases. Also add a second rule for subnets written inside a VNet resource.

```json
"if": { "allOf": [
  { "field": "type", "equals": "Microsoft.Network/virtualNetworks/subnets" },
  { "field": "name", "notIn": [ "GatewaySubnet", "AzureBastionSubnet", "RouteServerSubnet" ] },
  { "field": "Microsoft.Network/virtualNetworks/subnets/natGateway.id", "exists": "false" },
  { "count": {
      "field": "Microsoft.Network/virtualNetworks/subnets/delegations[*]",
      "where": { "field": "Microsoft.Network/virtualNetworks/subnets/delegations[*].serviceName",
                 "notIn": "[parameters('delegationsNeedingNat')]" } },
    "equals": 0 } ] },
"then": { "effect": "[parameters('effect')]" }
```

A matching policy uses the same count with `"greater": 0`. It requires the standard NSG rules on the other delegated subnets.

**3. Key trade-offs**

- **A policy that understands delegation** means more definitions to maintain. You also have a list of delegation types to review when new PaaS services appear.
- **The NSG standard rules** depend on service tags and on the service's documented traffic. A new feature can need a new tag, so watch the release notes.
- **Firewall routing for certain ranges** gives inspection without breaking WAL archiving. But you have one more UDR to keep correct.
- **An exemption with an end date** is fast. It is safe only with an owner, an expiry date and a ticket to rewrite the policy.

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks how you prove that this subnet has no uncontrolled internet access without a NAT gateway.
>
> **Quick answer:** Show three things. First, the NSG outbound rules in force, which block `Internet` after the service tags are allowed. Second, VNet flow logs for the subnet with no public destinations except the Storage and Entra ranges. Third, the exemption record with its `Mitigated` category and expiry. This proves the goal of the control is met in another way.

> 🔗 **Go deeper:** [Q24. Initiatives, exclusions and exemptions](#az-interview-tier2/h-q24-what-are-policy-initiatives-exclusions-and-exemptions-and-how-do-you-manage-exceptions) · [Azure Database for PostgreSQL flexible server](#azs-databases/h-azure-database-for-postgresql-flexible-server) · [Bicep: spoke VNet with private subnets, UDR and peering](#az-hub-spoke/h-bicep-spoke-vnet-with-private-subnets-udr-and-peering)

### Q141. SNAT ports shrink as the scale set grows

> **Scenario.** A sports streaming service scales a VM scale set from 10 to 60 servers for a cup final. It uses outbound rules on a Standard Load Balancer. Just as traffic peaks, DRM (copy protection) licence calls start failing. Adding servers makes it worse. Why, and what is the fix?

> **The idea:** A Load Balancer gives each server a fixed share of ports. A bigger pool can mean a smaller share for each server, so scaling out makes it worse.

#### Architectural answer

**1. Root cause / core challenge**

SNAT ports are the port numbers used to rewrite the source address for outgoing calls. A Load Balancer **sets a fixed number aside per instance** (per VM). They are not shared as needed. Each frontend IP (public IP of the load balancer) gives 64,000 ports.

With **default port allocation**, each instance gets a fixed share based on the pool size (the number of VMs). This applies to an outbound rule with `allocatedOutboundPorts` set to 0, or to automatic SNAT from a load-balancing rule. This is Learn's table:

| Pool size | Ports per instance, per frontend IP |
|---|---|
| 1–50 | 1,024 |
| 51–100 | 512 |
| 101–200 | 256 |

At 10 instances, each VM had 1,024 ports. At 60 it has 512. So every instance lost half its ports just as its own load went up.

Every connection open at the same time to the same destination IP and port needs its own SNAT port. The DRM licence service is one address on port 443. So the ports per instance limit how many licence calls can run at once.

The default also stops at 1,024 per instance, however many frontend IPs you add: `MIN(table value × IPs, 1,024)`.

As an illustration, 700 open licence connections per instance fit in 1,024 but not in 512. The total, 60 × 700 = 42,000, is under the 64,000 of one IP. Yet instances fail. Learn says one instance can run out while the load balancer still has unused ports.

There is a second form of this problem. Someone may have set ports by hand using **maximum number of backend instances**, sized for 50. Learn warns that adding VMs can then be blocked, or new VMs get too few ports.

How to prove it:

- **SNAT Connection Count**, split by Connection State: Failed is above zero from the minute the pool passed 50.
- **Allocated SNAT Ports**, split by Backend IPs, falls from 1,024 to 512. **Used SNAT Ports** stays at the limit.

**2. Production architectural fix**

1. **Reduce the harm during the match.**
   - The DRM vendor may not have an allow list of your source IPs. Then attach a NAT Gateway to the subnet. New connections use it, and existing ones are not dropped. It gives out ports as needed: 64,512 per public IP, shared across the subnet.
   - If the vendor *does* have an allow list, keep the existing IP and change to **manual allocation** (you set the number). One IP across 60 instances gives 64,000 / 60 ≈ 1,066. Round down to a multiple of 8: **1,064 ports**. This doubles the room with no new IP.
2. **Fix the app.** Reuse connections: one long-living `HttpClient` with `SocketsHttpHandler`. Use HTTP/2 if the licence service supports it, so many requests share one connection and one port.
3. **Make NAT Gateway the lasting way out.** Use StandardV2 so it survives a zone failure, with a public IP prefix registered with every partner. A /30 gives 4 × 64,512 = 258,048 ports. Then remove the outbound rules and turn off outbound SNAT on the load-balancing rules.
4. **If you must keep outbound rules**, size them for the maximum number of VMs, not today's number. For scale sets, Learn recommends setting ports by maximum number of backend instances. For example, 4 IPs × 64,000 / 100 instances = 2,560 ports each.
5. **Add safety rules.**
   - Alert when Used SNAT Ports goes above 75% of the allocated number, per backend.
   - Load-test at the autoscale maximum before big events.
   - Fail the pipeline on any outbound rule with `allocatedOutboundPorts: 0`.

```bash
# Shape only — check the current docs for flags and StandardV2 support
RG=rg-stream; VNET=vnet-stream; SUBNET=snet-vmss
az network public-ip prefix create -g $RG -n pipp-egress --length 30
az network nat gateway create -g $RG -n ng-stream \
  --public-ip-prefixes pipp-egress --idle-timeout 10
az network vnet subnet update -g $RG --vnet-name $VNET -n $SUBNET \
  --nat-gateway ng-stream
# Stop-gap on the existing allowlisted IP: manual allocation
az network lb outbound-rule update -g $RG --lb-name lb-stream \
  -n ob-all --outbound-ports 1064
```

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Manual ports, same IP | No allow-list change, takes minutes | Still a fixed number per instance, and you must change it at every change in size |
| More frontend IPs | Room grows in equal steps | Every IP must be on the allow list, and you still need manual allocation |
| NAT Gateway | Ports given out as needed, the method Learn recommends | New outgoing IPs to register, and a charge per hour plus per GB |

#### Follow-up question and quick answer

> **Follow-up:** The DRM vendor needs five working days to allow any new IP. What do you do for next week's semi-final?
>
> **Quick answer:** Stay on the allowed IP, with manual allocation sized for the expected peak: 64,000 / 60 is 1,064 per instance. Fix connection reuse, so each instance needs far fewer ports. Register the NAT Gateway prefix now, and switch after the semi-final.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q33. SNAT port exhaustion and NAT Gateway](#az-interview-tier2/h-q33-how-does-outbound-internet-access-work-in-azure-what-is-snat-port-exhaustion-and-why-use-nat-gateway) · [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate)

### Q142. One tenant gets the shared egress IPs blocked

> **Scenario.** A software service shared by many customers sends all their outbound traffic through one NAT Gateway, because a partner bank allows only those IPs. One customer's hacked workload sends abusive traffic. The bank blocks the IPs, and every customer loses the link. How do you design outbound IPs and limit the damage?

> **The idea:** A shared outgoing address works like a shared password. If one customer abuses it and the partner blocks it, everyone loses access.

#### Architectural answer

**1. Root cause / core challenge**

A source IP on an allow list works like a **password**. This one was shared by every customer on the platform, including ones you should not trust. The bank can see only the NAT Gateway's public IPs.

It cannot tell tenant (customer) A from tenant B. So the only thing it can do is block the IPs.

It was worse than that. Any tenant's workload could send *anything* from those IPs. That includes harmful traffic to the bank, or to other sites that feed the IP reputation lists (lists of bad IPs) that the bank also uses.

So this is not a NAT Gateway fault. The design based the bank's trust on a network address that untrusted tenant code also used.

How to find out what happened:

- **Find who sent the traffic.** Use NAT Gateway StandardV2 flow logs, or VNet flow logs on the tenant subnets if you are on Standard. Match private source IPs to tenant workloads from your records.
- **Compare time periods.** Look at destinations and volumes before and after the attack, next to the time of the bank's block notice.
- **Check how far it went.** Confirm whether the harmful traffic went to the bank or elsewhere. That decides what you tell the bank.

**2. Production architectural fix**

1. **Contain it, then restore.**
   - Isolate the tenant's workload: an NSG rule that blocks outgoing traffic, scale it to zero, and keep the evidence.
   - Send the bank an incident report with the root cause and how you contained it.
   - Ask to be unblocked, or agree a new prefix that *only* the service in step 2 will use.
2. **Separate partner traffic from tenant traffic.**
   - Build a **partner integration broker** (a middle service). You own it, and it has its own subnet or spoke, NAT Gateway and public IP prefix. Only those IPs go on the bank's allow list.
   - Tenant workloads never reach the bank directly. They call the broker inside your network.
   - The broker checks who the tenant is, limits usage and request rate per tenant, checks the data format, and logs the tenant ID with every call.
   - Limit the broker subnet's NSG outbound rules to the bank's published address ranges.
3. **Let the bank block one tenant.** Where the bank supports it, the broker uses separate OAuth client credentials or certificates for each tenant. The bank can then stop one tenant without touching the IPs.
4. **Split other tenant traffic into levels.**
   - Standard tenants share a pool behind the hub firewall. Outgoing traffic is blocked by default. Allow by host name with application rules. Set threat intelligence (known bad addresses) to **Alert and Deny**.
   - Regulated or premium tenants get their own subnet with its own NAT Gateway and prefix, sold as "dedicated egress IPs" (your own outgoing IPs).
   - Know the limits. A subnet can have only one NAT Gateway. A gateway holds at most 16 public IPs and cannot cover several VNets. Azure Firewall picks among its public IPs for SNAT, so it cannot give a tenant a fixed IP of its own.
5. **Detect it early.**
   - Record each tenant's normal outgoing traffic: destinations, connection rate and bytes. Alert on new destinations and sudden jumps.
   - Connect the bank's abuse contact to your on-call team. Agree a process: "you tell us, we isolate within N minutes". Then the bank's first action is not a block.
6. **Practise it.** Run a drill where a tenant is reported. Prove that you can isolate it and that the broker's IPs keep working.

**3. Key trade-offs**

- **The broker** adds a hop, a service to run, and something else that can fail. But then a problem affects one tenant, not the whole platform. It is also the only option that controls *what* is sent, not just *from where*.
- **A NAT Gateway per level** adds IP planning, registration with partners and a charge per gateway. Damage to IP reputation stays inside one level, not one tenant.
- **IPs per tenant** give the strongest separation. But they cost a subnet per tenant, and you quickly hit the 16-IP and IP planning limits. Keep them for tenants who pay for them.
- **Sending traffic through a central firewall** gives control at application level (L7) and logs. But every tenant still shares its IPs.

#### Follow-up question and quick answer

> **Follow-up:** Sales wants to promise every large business tenant its own fixed outgoing IP. How many can you offer?
>
> **Quick answer:** Each separate IP set needs its own subnet and NAT Gateway, because a subnet takes one gateway and a gateway cannot cover several VNets. The limit comes from address space, number of subnets and cost, not from NAT Gateway. Offer it as a paid level, with a shared-prefix option for the rest.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Networking: topology, segmentation and egress](#az-cheatsheet/h-networking-topology-segmentation-and-egress)

## UDRs, NVAs and Azure Firewall (Q143–Q150)

A **UDR** is a route you set yourself. An **NVA** is a virtual machine that acts as a network device. These cases send traffic through firewalls on purpose.

### Q143. Half-open sessions behind active-active NVAs

> **Scenario.** A manufacturer runs two active-active firewall appliances (NVAs) from another vendor behind an internal Load Balancer in its hub. About 5% of connections reset at random, mostly long ones. Each NVA's logs show half-open sessions. What is the root cause, and how do you design NVA high availability correctly?

> **The idea:** A stateful firewall must see both directions of a connection. With two active firewalls, the two directions can take different ones.

#### Architectural answer

**1. Root cause / core challenge**

A half-open session is a connection that a firewall saw start but never complete. You see them on *both* NVAs (firewall VMs from another vendor). So each one sees only one direction of some connections. That is **asymmetric routing** (the two directions take different paths) through devices that track each connection (stateful).

Learn says exactly when an internal Load Balancer keeps both directions on the same NVA. You need all of these:

- A **single** internal Standard Load Balancer.
- **One** backend pool.
- **One** frontend IP configuration (one IP that receives the traffic).
- NVAs with one NIC (network card), or one IP configuration per NIC.

Learn says the same path both ways is "not guaranteed in any scenarios that involve two or more load balancer components". Each part chooses an NVA on its own.

These are common ways to drift into that:

- **Two frontends**, for example A for spoke UDRs and B for the GatewaySubnet UDR.
- **NVAs with two NICs**, with an internal load balancer for each NIC.
- **A route straight to NVA 1's IP**, often an old GatewaySubnet route.
- **A public load balancer for incoming traffic**, with no SNAT (source address rewrite) on the NVAs.

On such a path, each direction picks an NVA independently. So about half of those connections are split across the two. As an illustration, if 10% of connections use that path (on-premises to spoke), about 5% break.

Why mostly long-running ones? It depends on the vendor. Many active-active pairs copy session records to each other, or accept incomplete ones. That saves short connections. But copied or half-open records expire after a much shorter idle time than full sessions.

Learn also says the load balancer's TCP idle timeout is not supported for HA-ports rules (one rule for all ports) reached through a UDR. So the NVA's own timers decide, and they close long connections that are idle.

How to prove it:

- Run `az network watcher show-next-hop` from a spoke VM to on-premises. Check the GatewaySubnet route table for on-premises to spoke. The two next-hop IPs are different.
- Take the 5-tuples (IPs, ports and protocol) of reset connections from the NVA logs. The SYN is on NVA 1 and the SYN-ACK is on NVA 2.
- The resets are grouped on one path.

```mermaid
flowchart LR
    OP["On-premises client"] --> GW["GatewaySubnet UDR<br/>to frontend B"]
    GW --> N2["NVA 2<br/>sees SYN only"]
    N2 --> APP["Spoke app"]
    APP -->|"spoke UDR to frontend A"| N1["NVA 1<br/>sees SYN-ACK only"]
    N1 --> OP
```

**2. Production architectural fix**

1. **Make every path use one frontend.**
   - The UDRs on spokes, the GatewaySubnet and hub subnets must all use the same frontend IP of one internal load balancer. It has one HA-ports rule (frontend and backend port 0, protocol All).
   - Remove routes that point straight to an NVA. Create route tables with AVNM, so they cannot drift.
2. **Fix the NIC design.** Move to one internal load balancer, with single-NIC NVAs or one IP configuration per NIC. The vendor may insist on two load balancers. Then set **SNAT on the NVA** for one direction, so replies come back to the same NVA. Learn says SNAT is required when two load balancers are in the path.
3. **North-south traffic** (in from and out to the internet).
   - For incoming traffic through a public load balancer, either use SNAT on the NVA, or use **Gateway Load Balancer** chaining. Gateway Load Balancer keeps the same path without SNAT. But it covers only internet traffic, not east-west (inside your network).
   - For outgoing traffic, put a NAT Gateway on the NVA subnet. Replies then come back to the same NVA.
4. **Health-check the NVA itself.** Check an address that shows the NVA's health. Never check a port that the NVA passes on to a server, because one dead server would mark the NVA as down.
5. **Match the timers.** Set the apps' TCP keepalives shorter than the NVA's idle and session timeouts. Turn on the vendor's session copying, if it is supported.
6. **Do not use session persistence.** Client-IP affinity (same client, same server) changes the choice inside one part. It does not make two parts agree.

```bash
az network lb rule create -g rg-hub --lb-name ilb-nva -n ha-ports \
  --protocol All --frontend-port 0 --backend-port 0 \
  --frontend-ip-name fe-nva --backend-pool-name be-nva \
  --probe-name probe-nva --floating-ip false
```

**3. Key trade-offs**

| Pattern | Same path both ways | Cost |
|---|---|---|
| One internal load balancer, HA ports | Guaranteed within its limits | Limits the NIC design. All routes must point to one IP |
| SNAT on the NVA | Forced | Later systems lose the original source IP |
| Gateway Load Balancer | Guaranteed, no SNAT | Internet traffic only |
| Route Server with ECMP | Needs SNAT | BGP operations. At most 8 BGP peers |

#### Follow-up question and quick answer

> **Follow-up:** Would replacing the two NVAs with Azure Firewall remove this kind of problem?
>
> **Quick answer:** Mostly, yes. The platform handles the firewall's internal scaling and keeps paths matched, so you route to one private IP. But you still must keep your UDRs the same both ways. A spoke that skips the firewall on the way back still breaks. You would also lose the vendor's features and your existing rules, and that is the real decision.

> 🔗 **Go deeper:** [Q35. Azure Firewall SKUs and NVAs](#az-interview-tier2/h-q35-compare-the-azure-firewall-skus-how-do-you-choose-and-how-does-it-compare-with-an-nva) · [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate) · [Q122. Asymmetric return path across two ExpressRoute circuits](#sa-m03/h-q122-asymmetric-return-path-across-two-expressroute-circuits)

### Q144. Peering route bypasses the hub firewall

> **Scenario.** An auditor at an energy company finds that traffic from spokes to shared services in the hub VNet never reaches the hub firewall. Every spoke route table sends 10.0.0.0/8 to it. Why does the other route win? How do you force inspection without breaking the hub?

> **The idea:** The most exact route wins, whatever its source. The route that peering adds can be more exact than your route to the firewall.

#### Architectural answer

**1. Root cause / core challenge**

The reason is **longest prefix match** (the most exact route wins). Peering adds a system route for each address range of the peered VNet, with next hop *Virtual network peering*. Say the hub is 10.0.0.0/16.

In every spoke, that /16 is more exact than the 10.0.0.0/8 UDR, so it wins. The order "UDR, then BGP, then system" only decides between **identical** prefixes.

The reply path is direct too. The hub's shared-services subnet has a peering route for each spoke's /16. So replies never touch the firewall either. Azure Firewall does not use SNAT on traffic to private addresses, so nothing forces the replies through it.

The same trap breaks the obvious fix on the hub side. A 10.0.0.0/8 UDR on the shared-services subnet loses to each spoke's more exact peering route.

How to prove it:

- `az network nic show-effective-route-table` on a spoke VM shows `10.0.0.0/16 VNetPeering Active` next to `10.0.0.0/8 VirtualAppliance`.
- `show-next-hop` to a domain controller (Windows sign-in server) IP returns *VNetPeering*.
- The firewall logs have no entries for shared-services destinations, while VNet flow logs show the traffic.

```mermaid
flowchart LR
    subgraph spoke["Spoke 10.1.0.0/16"]
        VM["App VM"]
    end
    subgraph hub["Hub 10.0.0.0/16"]
        FW["Azure Firewall<br/>10.0.1.4"]
        SS["Shared services<br/>10.0.4.0/24"]
    end
    VM -->|"today: hub /16 peering route beats /8 UDR"| SS
    VM -.->|"fix: UDR 10.0.4.0/24 to firewall"| FW
    FW -.-> SS
```

**2. Production architectural fix**

1. **Write the firewall rules first.** Add network rules from spoke IP Groups (named address lists) to the shared services (AD DS, DNS, monitoring, jump hosts). Then turning inspection on does not cause an outage.
2. **Spoke side: add exact UDRs.** Route each shared-services subnet prefix, such as 10.0.4.0/24, to the firewall's private IP.
   - Do not use one wide 10.0.0.0/16 route. A UDR with the same prefix would override the peering route. But it would also pull Bastion and gateway traffic through the firewall. Bastion sessions would then take different paths each way, because Bastion reaches the VM directly over peering.
   - You cannot add exceptions back, because *Virtual network peering* is not a valid UDR next hop.
3. **Hub side: add return routes.** Give the shared-services subnet a UDR for each spoke prefix, pointing to the firewall. Create them with AVNM routing configurations. Learn allows 400 routes per table by default, and up to 1,000 with AVNM.
4. **Private endpoints in the hub.** Their /32 routes beat a /24. Turn on route-table network policies on the endpoint subnet. Use a UDR no wider than the hub's address space. Also deal with the endpoint's direct replies. That is the fix in [Q113](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall).
5. **Take care with the special subnets.**
   - **GatewaySubnet.** On-premises traffic to shared services may need inspection too. Then add the shared-services prefixes there, pointing to the firewall. Never add 0.0.0.0/0 with a VPN gateway, and never turn off gateway route propagation, or the gateway stops working.
   - **AzureFirewallSubnet.** Leave it alone. It needs direct internet access. Only a 0.0.0.0/0 UDR with next hop *Internet* belongs there, to override a default route learned through BGP.
6. **Make it last.** Move shared services into a **shared-services spoke**. The 10.0.0.0/8 UDR then routes to it through the firewall with no extra work, and the hub holds only network devices.
7. **Add safety rules.** In CI, check every spoke's next hop to each shared-services prefix with `show-next-hop`. Alert when the firewall's hit count for those rules drops to zero.

```bash
# Shape only — check the current docs
FW=10.0.1.4
az network route-table route create -g rg-spoke1 --route-table-name rt-spoke1 \
  -n to-shared-ad --address-prefix 10.0.4.0/24 \
  --next-hop-type VirtualAppliance --next-hop-ip-address $FW
az network route-table route create -g rg-hub --route-table-name rt-shared \
  -n to-spoke1 --address-prefix 10.1.0.0/16 \
  --next-hop-type VirtualAppliance --next-hop-ip-address $FW
az network watcher show-next-hop -g rg-spoke1 --vm vm-app1 \
  --source-ip 10.1.1.4 --dest-ip 10.0.4.10   # expect VirtualAppliance 10.0.1.4
```

**3. Key trade-offs**

- **Exact UDRs:** quick and precise, but you must maintain them as shared services grow. Creating them with AVNM reduces the manual work.
- **A shared-services spoke:** the cleanest, but it means moving domain controllers and DNS. That is a planned project, not a quick fix.
- **Inspecting AD and DNS:** adds delay and firewall processing to protocols that send many messages. Size the rules with care, or sign-ins will fail.
- **Leaving hub traffic uninspected and using NSGs:** cheaper, but it fails the auditor's requirement.

#### Follow-up question and quick answer

> **Follow-up:** After the change, joining machines to the domain from one spoke fails now and then. What do you suspect first?
>
> **Quick answer:** A missing return route. That spoke's /16 may not be in the route table of the shared-services subnet. Then replies go straight back over peering, and the firewall drops the half-seen connection. Check the effective routes on a domain controller NIC. Then confirm the firewall allows every port that AD needs.

> 🔗 **Go deeper:** [How a packet really flows](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [Q34. UDRs and forced tunnelling](#az-interview-tier2/h-q34-what-are-user-defined-routes-and-forced-tunnelling-and-what-do-they-break)

### Q145. TLS inspection and IDPS with pinned partner SDKs

> **Scenario.** A card company must add TLS inspection and attack-pattern detection (IDPS) for outbound traffic from its payment spokes. Azure Firewall Premium can do both, but several partner libraries accept only one fixed certificate. How do you roll out TLS inspection, which traffic do you exempt, and how do you explain that to the auditor?

> **The idea:** **TLS inspection** means the firewall opens encrypted traffic and re-signs it. Clients that accept only one fixed certificate will refuse, so plan exemptions.

#### Architectural answer

**1. Root cause / core challenge**

TLS inspection (opening encrypted traffic to check it) is an approved "man in the middle". The firewall ends the client's encrypted session. It then shows the client a certificate that it creates on the spot, signed by **your intermediate CA** (your own certificate issuer).

It works only for clients that trust that CA and check nothing else. Some traffic cannot be inspected:

- **Pinned SDKs** compare the server's key with a value they carry inside. So they refuse the connection.
- **Mutual TLS** (the client also shows a certificate) is not supported. The firewall cannot hold the client's private key.
- **QUIC (HTTP/3)** cannot be inspected.
- **TLS 1.3 is only partly supported.** The part from client to firewall uses TLS 1.2.
- **Some web categories** (Education, Finance, Government, Health and medicine) are not opened unless you name the URLs.

IDPS (attack detection and blocking) sees unencrypted traffic on all ports, but only the outside of encrypted connections.

There are two side effects. The intermediate CA key becomes extremely valuable, because whoever has it can pretend to be any site to your workloads. And decrypted payment traffic is readable inside the firewall.

**2. Production architectural fix**

1. **List the traffic before you decrypt it.** Take 30 days of the payment spokes' application-rule logs. Mark every full host name (FQDN) as one of: can be inspected, pinned, mutual TLS, or QUIC. Get each SDK vendor to confirm pinning in writing.
2. **Build the certificate setup (PKI).**
   - Issue a separate intermediate CA from the company PKI, not a self-signed one.
   - Learn requires all of these:
     - a single certificate (not the chain);
     - RSA 4096;
     - `KeyUsage` critical with `keyCertSign`;
     - `BasicConstraints` critical with CA TRUE and path length of at least 1;
     - at least one year of validity;
     - a key that can be exported.
   - Import it as a Key Vault certificate (Key Vault creates the matching secret).
   - Give the policy's user-assigned identity (its own Azure account) Get and List on **secrets**.
   - Keep the vault private, with the trusted-services bypass (Azure services may still reach it).
   - Renew two months early, because of a known problem with early expiry. Allow 5 to 10 minutes for the change to reach everywhere.
3. **Share the trust.** Put the root certificate in standard VM images and container base images. Some programming languages keep their own trust lists and need it too: Java `cacerts`, `NODE_EXTRA_CA_CERTS` for Node, and Python's certifi bundle.
4. **Start IDPS in Alert mode.**
   - Set **Private IP ranges** to every internal range, not just RFC 1918, so the rules know which direction traffic goes.
   - Fix false alarms with signature overrides (changes to single attack patterns; Learn allows up to 10,000). Then move to **Alert and Deny**.
5. **Turn on TLS inspection rule by rule, one spoke at a time.**
   - A higher-priority rule collection holds the exceptions with inspection off, as exact FQDNs, never wildcards. A lower-priority collection inspects everything else.
   - Block UDP 443, so clients fall back to TLS over TCP, where inspection works. Test each SDK.
6. **Add other protections around every exception:**
   - the exact partner FQDN on port 443;
   - the partner's published IP ranges, where they exist;
   - threat intelligence in Alert and Deny;
   - IDPS on;
   - security software on the servers (EDR);
   - alerts on unusual outgoing data volume.

```bicep
// Shape only — check the current docs for property names and API version
resource fwp 'Microsoft.Network/firewallPolicies@2024-05-01' = {
  name: 'fwp-payments'
  location: location
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${uami.id}': {} } }
  properties: {
    sku: { tier: 'Premium' }
    transportSecurity: { certificateAuthority: { name: 'pay-tlsi-ca', keyVaultSecretId: caSecretId } }
    intrusionDetection: { mode: 'Alert', configuration: { privateRanges: [ '10.0.0.0/8', '100.64.0.0/10' ] } }
  }
}
// Rule collections: 100 = exempt partner FQDNs (terminateTLS false), 200 = the rest (true)
```

7. **Explain it to the assessor (the card security auditor).**
   - Link the design to PCI DSS v4.0.1's requirement for intrusion detection or prevention at the edge of the cardholder data environment (CDE) and at critical points. In my reading this is 11.5.1; confirm the wording with your QSA.
   - IDPS covers every connection, and decryption applies wherever it is technically possible.
   - Keep an **exception list** (register). Each entry records:
     - the FQDN;
     - the reason, with proof (a vendor statement or a failed test);
     - the owner;
     - the other protections;
     - a risk analysis for this case;
     - a review date.
   - Proof to show: exports of the rules, the register and sample IDPS alerts.

**3. Key trade-offs**

- **Speed and delay.** Inspection and IDPS use capacity. Size from Learn's performance page.
- **Operations.** Certificate work, trust lists in many places, and a certificate change that can break every client at once.
- **Risk in one place.** Treat the CA's Key Vault as one of your most valuable assets, with privileged access only and alerts on access.
- **Exceptions are honest gaps.** With too many, the control is only for show. Keep them few and review them.

#### Follow-up question and quick answer

> **Follow-up:** The assessor asks whether malicious software could send data out through an excluded partner FQDN.
>
> **Quick answer:** In principle, yes. Without decryption, the firewall trusts the SNI (the host name the client states when connecting), and a client can lie about it. Limit the exception to the partner's published IP ranges. Use the firewall's DNS proxy, so clients and firewall get the same addresses. Alert on unusual volume or timing. Record the remaining risk in the register.

> 🔗 **Go deeper:** [Q35. Azure Firewall SKUs and NVAs](#az-interview-tier2/h-q35-compare-the-azure-firewall-skus-how-do-you-choose-and-how-does-it-compare-with-an-nva) · [PCI scope reduction](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch) · [Q79. FQDN egress control for payment pods](#sa-m02/h-q79-fqdn-egress-control-for-payment-pods)

### Q146. Firewall Basic throughput ceiling in production

> **Scenario.** A start-up built its hub with Azure Firewall Basic for a trial, and it is now in production. Nightly data copies take three times longer. Firewall speed stays flat at a few hundred Mbps, and the VMs' CPUs are idle. What did you hit? How do you change SKU with little downtime?

> **The idea:** Each firewall tier has its own speed limit, and Basic doesn't grow automatically. A flat line with idle servers points to that limit.

#### Architectural answer

**1. Root cause / core challenge**

You hit the **limit of the SKU** (the product size), not a slow scale-up. Learn describes Basic as a "fixed scale unit with two virtual machine backend instances". It is meant for about **250 Mbps**, and Learn says clearly that Basic does not autoscale.

Standard autoscales to 30 Gbps and Premium to 100 Gbps. A flat speed line with idle VMs is the sign of a fixed limit on the path.

How to prove it:

- The firewall **Throughput** metric stays near 250 Mbps for the whole copy time, while the **Latency Probe** metric rises.
- The VMs' network speed matches the firewall limit, and VM CPU stays low.
- Run the same copy between two VMs in one spoke, which does not cross the firewall. It runs much faster.

There is a second trap. Basic also lacks DNS proxy, FQDNs in network rules and threat-intelligence *deny* (blocking known bad addresses). And a **Basic policy attaches only to a Basic firewall**. So the policy must move as well as the firewall.

**2. Production architectural fix**

1. **Reduce the harm tonight.** Run the copy jobs at different times, so users' traffic still gets through.
2. **Choose the new SKU by the shape of the traffic, not just the total speed.**
   - Learn's performance page gives one TCP connection up to 1.5 Gbps on Standard and up to 9 Gbps on Premium.
   - It also says a new firewall starts at up to 3 Gbps (Standard) or 18 Gbps (Premium), and adds instances in five to seven minutes.
   - A copy made of a few very large flows may need Premium's higher limit per flow, even if Standard's total is enough.
3. **Know the documented ways to change.** Learn's change-SKU page says:
   - Basic does not support changing SKU in place.
   - **Basic to Standard is not supported.**
   - **Basic to Premium works only through stop/start** (deallocate, then allocate). The page quotes usually 20–30 minutes of downtime for this method.
   - The zero-downtime **Change SKU** feature covers only Standard and Premium. It needs a firewall policy, not classic rules, and **four or fewer instances**.

   The same page's known-issues list also says Basic users "must first migrate to Standard", which disagrees with the rest. Practise outside production and check the current docs.
4. **Prepare the policy first.** Create a **Standard** policy that holds the Basic rule collection groups. Learn's table says a Standard policy works on Standard *or* Premium firewalls.
5. **Do the stop/start in a planned window.** Start it as Premium with the *same* public IP and management IP objects, so partners' allow lists still work. Attach the Standard policy.
6. **If you want, go down to Standard afterwards** with Change SKU, which has no downtime, if you do not need Premium features. Turn on prescaling (keeping extra capacity ready) only after this step, because Change SKU needs four or fewer instances.

```powershell
# Shape only — check the current docs before running
$fw = Get-AzFirewall -Name fw-hub -ResourceGroupName rg-hub
$fw.Deallocate(); Set-AzFirewall -AzureFirewall $fw          # outage starts
$fw = Get-AzFirewall -Name fw-hub -ResourceGroupName rg-hub
$fw.Sku.Tier = "Premium"
$vnet = Get-AzVirtualNetwork -Name vnet-hub -ResourceGroupName rg-hub
$pip  = Get-AzPublicIpAddress -Name pip-fw -ResourceGroupName rg-hub
$mgmt = Get-AzPublicIpAddress -Name pip-fw-mgmt -ResourceGroupName rg-hub
$fw.Allocate($vnet, $pip, $mgmt); Set-AzFirewall -AzureFirewall $fw   # outage ends
```

7. **If the business cannot accept any outage:** you cannot run a second firewall in the same VNet, because Learn allows one per VNet. Build a new hub VNet with a Standard firewall. Peer the spokes to it, and move each spoke's `0.0.0.0/0` UDR one at a time. You can then go back per spoke, but you get new outgoing IPs.
8. **Safety rules.**
   - Alert when speed goes above about 70% of the documented limit of the SKU.
   - Use Azure Policy to block the Basic firewall SKU at the production management group. The alias here is shape only; confirm it with `az provider show`.

**3. Key trade-offs**

| Path | Downtime | Cost or risk |
|---|---|---|
| Stop/start Basic to Premium | Tens of minutes. Keeps the IPs | Premium hourly rate until you go down |
| Then Change SKU to Standard | None (documented) | You lose IDPS and TLS inspection |
| A second hub, move UDRs | Near zero, spoke by spoke | New hub, new peerings, new outgoing IPs, more operations |
| Stay on Basic, slow the copies | None | The business pays in time. The limit stays |

#### Follow-up question and quick answer

> **Follow-up:** After the upgrade, the first nightly copy is still slow for about ten minutes, then gets faster. Why?
>
> **Quick answer:** Standard and Premium start at their default capacity, and add instances in five to seven minutes when load passes the limits. Existing connections stay on the old instances. For a known nightly peak, set a prescaling minimum capacity before that time. Make the copy job open several new connections side by side, not reuse one large one.

> 🔗 **Go deeper:** [Q35. Azure Firewall SKUs vs an NVA](#az-interview-tier2/h-q35-compare-the-azure-firewall-skus-how-do-you-choose-and-how-does-it-compare-with-an-nva) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop)

### Q147. Third-party NVA or Azure Firewall for a bank

> **Scenario.** A bank's security team wants the same firewall vendor in Azure that it runs on-premises, to reuse 4,000 rules and staff skills. The platform team prefers Azure Firewall. Compare high availability, scale, cost and daily running. Which do you recommend, and when would you choose the other?

> **The idea:** Compare more than features: who runs availability, scaling and patching, and whether all those old rules are still needed in Azure.

#### Architectural answer

**1. Root cause / core challenge**

The argument sounds like it is about features. It is really about two other things. First, **who handles high availability (HA), scaling and patching**. Second, **whether 4,000 on-premises rules should exist in Azure at all**.

- **The rules may not be as valuable as they seem.** Rules written for data-centre zones, network interfaces and IP plans do not match spoke VNets and service tags. Many will be hidden behind other rules or unused. Before anyone calls them valuable, get 90 days of hit counts from the on-premises manager.
- **Estimate the size of the translation.**
  - Learn limits network rules to **20,000 unique source-destination combinations** per firewall.
  - The count is protocols × sources × destinations × ⌈ports ÷ 14⌉. (⌈ ⌉ means round up.)
  - As an illustration, take a typical group rule with 10 sources, 10 destinations and 3 TCP ports.
  - It counts 1 × 10 × 10 × 1 = 100.
  - Copy 4,000 such rules directly and you get 400,000, twenty times the limit.

  So a one-to-one copy to Azure Firewall fails. The rules must be redesigned, whichever product you choose.
- **HA works differently.** With an NVA, you build the HA yourself. Learn guarantees the same path both ways through a load balancer only with one internal Standard Load Balancer, one backend pool and one frontend. [Q143](#sa-m03/h-q143-half-open-sessions-behind-active-active-nvas) shows what breaks otherwise. Azure Firewall has HA and zone redundancy (spread across data centres) built in, with no extra charge for zones.

**2. Production architectural fix**

My default is **Azure Firewall Premium** for the bank's hubs, with the rules built again, not copied:

1. **List and cut.** Export the vendor's rules with hit counts. Drop rules with zero hits and rules hidden behind others. Give each remaining rule an owner and note the traffic it serves.
2. **Redesign for Azure.**
   - Put IP lists into IP Groups. Learn allows 600 per policy, with 5,000 entries each.
   - Use service tags and FQDN tags (ready-made lists), and application rules for HTTP/S.
   - Use a parent policy for bank-wide standards and a child policy per hub ([Q150](#sa-m03/h-q150-child-firewall-policy-exposes-an-admin-api)).
   - Count the combinations in CI, so the 20,000 limit is checked before deployment, not after.
3. **Check with real traffic.** Learn's performance page asks you to load-test in an environment like production. Replay peak traffic. Check autoscale (five to seven minutes) or set **prescaling** (2–50 capacity units). Test IDPS in Deny mode. Learn gives up to 22 Gbps in total with TLS inspection and IDPS Deny on.
4. **Run it as code.** Policy lives in Git and is deployed through a pipeline. Logs go to resource-specific tables in Log Analytics, and the security operations team (SOC) reads them in its SIEM.
5. **Keep the skills.** Network engineers keep the vendor platform on-premises. Their skill in designing rules also works in Azure. The HA details are new with either option.

**When I would choose the NVA instead:**

- A **required feature** that Azure Firewall does not have. Compare the vendor's feature with Learn's features-by-SKU page, which lists what each Azure Firewall SKU does. Typical examples are rules based on user identity from on-premises directories, or an inspection engine that the regulator has assessed.
- **One management tool** for both on-premises and Azure is a firm requirement, and the vendor's automation is mature.
- **Constant traffic** is so high that VMs plus licences cost less than per-GB processing (calculate it; see the trade-offs).
- The team can run **appliances 24×7**: patching, licence capacity, session copying, and the routing rules in [Q143](#sa-m03/h-q143-half-open-sessions-behind-active-active-nvas) and [Q144](#sa-m03/h-q144-peering-route-bypasses-the-hub-firewall).

If you do choose the NVA, pick one of these setups:

- one internal load balancer with HA ports;
- Gateway Load Balancer for incoming internet traffic;
- the vendor's supported Virtual WAN hub integration.

A mix also works. Use Azure Firewall for outgoing and internal traffic, and the NVA only for the flows that need its engine.

**3. Key trade-offs**

| Area | Azure Firewall Premium | Third-party NVA |
|---|---|---|
| HA | Built in, zone-redundant | You design it (load balancer, same path both ways, session copying) |
| Scale | Autoscale to 100 Gbps, prescaling | Scale set plus licences. Depends on the vendor |
| Cost model | Hourly plus per GB ([pricing](https://azure.microsoft.com/pricing/details/azure-firewall/)) | VMs, licence, load balancer, staff time |
| Operations | Microsoft patches. Policy as code | You patch, upgrade and fix problems |
| Rules | Redesign needed. Limit of 20,000 combinations | Familiar format, but the network layout is still different |

#### Follow-up question and quick answer

> **Follow-up:** The CISO (security chief) says auditors already accept the vendor's controls on-premises, so Azure Firewall means a new assessment. Does that decide it?
>
> **Quick answer:** No. The auditor checks whether each security goal is met, and the Azure setup is new either way: new HA design, new routing, new logging path. Match each goal to the Azure Firewall feature and its proof (logs, policy as code, Premium IDPS). Choose the NVA only for a goal that Azure Firewall really cannot meet.

> 🔗 **Go deeper:** [Q35. Azure Firewall SKUs vs an NVA](#az-interview-tier2/h-q35-compare-the-azure-firewall-skus-how-do-you-choose-and-how-does-it-compare-with-an-nva) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control)

### Q148. FQDN network rules disagree with client DNS

> **Scenario.** A freight platform uses host names (FQDNs) in Azure Firewall network rules for a carrier API served by a CDN. Some connections fail because the VMs and the firewall get different IPs for the name. What is the root cause? How do you set up DNS so they always agree?

> **The idea:** A network rule matches **IP addresses**, not names. If the firewall and the client get different addresses for one name, some connections fail.

#### Architectural answer

**1. Root cause / core challenge**

A network rule cannot see names. It matches **IP addresses**. The firewall looks up the FQDN (full host name) itself, using Azure DNS or its custom DNS servers. It updates the rule every **15 seconds**. Learn says new IPs are added as they appear, and old ones expire **15 minutes** after DNS stops returning them.

The VMs look up the name on their own, through the VNet's DNS servers and their own caches. A CDN (content delivery network) hands out many server IPs with short TTLs (cache times). The answer differs by DNS server and by time.

Sometimes a VM connects to an IP that is not in the firewall's current list. Then the network rule does not match. With no application rule behind it, the connection reaches the default block. That is why it fails only now and then.

Learn warns about exactly this: if clients do not use the firewall as their DNS proxy, their queries "might be resolved at different times or return different results".

How to prove it:

- `AZFWNetworkRule` logs show blocks on the carrier's port, for IPs that `nslookup` on the VM returns.
- With DNS proxy turned on, `AZFWDnsQuery` has **no** queries from these VMs.
- The spoke VNet's `dhcpOptions.dnsServers` is not the firewall's private IP.

**2. Production architectural fix**

1. **Stop the failures with an application rule.** The carrier API uses HTTPS. Learn advises application rules for HTTP/S and MSSQL. They match on **SNI** (the host name sent when connecting). They can tell two FQDNs on one IP apart, and do not need the client's IP to be in a looked-up list. Add the application rule and confirm it gets hits. Then delete the FQDN from the network rule. Network rules are processed first, and two rules for one destination means two versions of the truth.
2. **Make the firewall the DNS proxy for rules that must stay network rules** (protocols other than HTTP). A DNS proxy takes clients' DNS queries and passes them on.
   - Turn on **DNS proxy** in the firewall policy. Learn requires it for FQDNs in network rules.
   - With a parent policy, the child gets the DNS settings and can override them. If the parent has it off, the child cannot use FQDNs in network rules without its own override.
   - Set the firewall's **custom DNS** to your DNS Private Resolver inbound endpoints, so privatelink zones still work. The proxy only passes client queries upstream. It does not check the Private DNS zones linked to the firewall VNet for them.
   - Learn also says the custom DNS IP must not be in `AzureFirewallSubnet`.
   - Set each spoke VNet's DNS servers to the **firewall private IP**. Restart the VMs. Learn says they keep the old DNS setting until they restart.
3. **Know how caching works.** The proxy caches successful answers for the record's TTL, up to one hour, and "not found" answers for up to 30 minutes. Clients and rules now see the same answer at the same time.
4. **Keep DNS reliable.** The firewall is now part of the DNS path. Give it two upstream DNS servers, such as resolvers in two regions ([Q118](#sa-m03/h-q118-single-region-dns-resolver-takes-down-plants)). The proxy switches between them, but has nothing to fall back on if all are down.
5. **Safety rules.**
   - Keep the number of FQDNs in network rules under Learn's guideline of 1,000 per firewall. Prefer FQDNs that resolve to one IP.
   - Audit spoke VNets whose DNS servers are not the firewall IP.
   - CI rejects HTTP/S FQDNs in network rules.

```mermaid
sequenceDiagram
    participant VM as Spoke VM
    participant FW as Azure Firewall DNS proxy
    participant DPR as DNS Private Resolver
    participant CDN as Carrier API on CDN
    VM->>FW: query api.carrier.example
    FW->>DPR: forward query
    DPR-->>FW: edge IP 203.0.113.10, short TTL
    FW-->>VM: same answer, cached for the TTL
    Note over FW: rule set now includes 203.0.113.10
    VM->>FW: TCP to 203.0.113.10
    FW->>CDN: allowed and SNAT applied
```

```bash
# Shape only — check the current docs
az network firewall policy update -g rg-hub -n fwp-hub \
  --enable-dns-proxy true --dns-servers 10.0.4.4 10.20.4.4
az network vnet update -g rg-spoke07 -n vnet-spoke07 --dns-servers 10.0.1.4
```

**3. Key trade-offs**

- **Application rules** are the right tool for HTTPS and need no DNS change. But they cover only HTTP/S and MSSQL.
- **DNS proxy** makes every spoke depend on the firewall for DNS, and moves all the query load onto it.
- **Fixing the rule to published IP ranges** always behaves the same. But CDNs rarely publish stable ranges.
- Changing VNet DNS needs VM restarts or lease renewals. So roll it out one spoke at a time.

#### Follow-up question and quick answer

> **Follow-up:** After the change, one service still fails every few hours. Its connection pool keeps the looked-up IPs for as long as the process runs. What now?
>
> **Quick answer:** The firewall drops an IP 15 minutes after DNS stops returning it. So a client that keeps the IP longer falls outside the rule. Lower the DNS cache time in the runtime or pool, so it obeys the TTL. And move this traffic to an application rule. It matches on SNI, so the IP the client chose no longer matters.

> 🔗 **Go deeper:** [Fix 2: centralise resolution in the hub](#az-private-endpoints-dns/h-fix-2-centralise-resolution-in-the-hub) · [Azure DNS Private Resolver: inbound, outbound and forwarding rulesets](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets)

### Q149. Hub firewall egress or per-spoke NAT Gateway

> **Scenario.** New subnets are now private by default. A software company must choose the internet exit for 60 spokes that send 40 TB a month, mostly to package mirrors and online APIs. Do you send it through the hub firewall, or give each spoke a NAT Gateway? Compare inspection, cost and the size of damage.

> **The idea:** Both designs give a way out. They differ in cost per gigabyte, how much you can inspect and how far one problem spreads.

#### Architectural answer

**1. Root cause / core challenge**

Azure no longer gives new VNets automatic internet access ([Q136](#sa-m03/h-q136-late-2026-vnet-with-no-outbound-path)). So every spoke needs a way out that you set up. The two options grow in cost in different ways:

- **Central (through the hub):** you pay for every byte **per GB**. Learn's pricing pages show VNet peering billed at both ends, then firewall data processing, then the NAT Gateway on the firewall subnet, if you use one ([Q137](#sa-m03/h-q137-single-firewall-ip-starves-saas-crm-connections)).
- **Per spoke:** you pay for a NAT Gateway **per hour × 60**, plus NAT processing per GB. There is no peering hop and no firewall.

Speed is not the problem. The average speed for 40 TB a month is this:

- 40 TB is 40 × 10¹² bytes. Times 8 gives bits.
- One month is 2,592,000 s.
- 40 × 10¹² × 8 bits ÷ 2,592,000 s ≈ **123 Mbps on average**.

Peaks will be higher, but well within what Standard can autoscale to. So cost and control decide this.

The gap in control is real. Learn describes NAT Gateway as address translation for outgoing traffic only. It blocks incoming traffic that nobody asked for, but it allows *any* outgoing destination. NSGs filter only by IP and service tag.

Package mirrors (copies of code library sites) are a risk in two ways. Bad code can come in through them, and data can leave through them. Only the firewall gives **allow lists by full host name (FQDN)**, threat intelligence and a log of each request.

Measure first. Run VNet flow logs and traffic analytics for two weeks. Split the 40 TB by spoke and by type of destination (mirrors, SaaS APIs, other).

**2. Production architectural fix**

Do the cost maths with letters first. Take the prices for your region from the [firewall](https://azure.microsoft.com/pricing/details/azure-firewall/), [NAT Gateway](https://azure.microsoft.com/pricing/details/azure-nat-gateway/) and [virtual network](https://azure.microsoft.com/pricing/details/virtual-network/) pricing pages.

An illustrative calculation:

- V = 40,000 GB a month.
- H = 730 hours.
- Assume the hub firewall exists anyway for internal (east-west) traffic, and NAT sits on its subnet.

Then:

- **Extra cost of central** = V × (f + 2p + n). Here f is firewall cost per GB, p is peering cost per GB at each end, and n is NAT cost per GB.
- **Cost per spoke** = 60 × H × h + V × n. Here h is NAT cost per hour.
- V × n appears in both, so it cancels out. You compare **40,000 × (f + 2p)** with **43,800 NAT-hours**. Internet bandwidth costs the same both ways.

Then design it in levels:

1. **Default: central.** Use a `0.0.0.0/0` UDR to the hub firewall, deployed through AVNM routing configurations.
   - Application rules allow only the SaaS API FQDNs.
   - NAT Gateway StandardV2 on `AzureFirewallSubnet` gives enough SNAT ports and one IP prefix for partners to allow.
2. **Make the large data smaller. Do not just send it another way.**
   - Put package traffic behind an internal package proxy or cache in shared services.
   - Only the cache goes to the internet, to an allow list of source package sites.
   - Repeated downloads stop going to the internet.
   - Internal downloads still cross peering and the firewall. A private endpoint to the cache skips the firewall, but has its own per-GB charge. Calculate both.
3. **Exceptions: a NAT StandardV2 per spoke.** Use it for spokes with high volume and low risk, such as a build farm, with security approval:
   - NSG outbound rules on service tags or IPs.
   - StandardV2 flow logs sent to the SIEM.
   - Learn's order of priority is a UDR to a virtual appliance first, then NAT Gateway. So that subnet must *not* have the `0.0.0.0/0` UDR. Put it in a separate AVNM network group.
4. **Safety rules.**
   - Azure Policy audits or blocks NAT gateways on spoke subnets that are not tagged as approved exceptions.
   - Alert on subnets that still have default outbound access.
   - Review the exception list every three months against flow-log data.

**How much is affected by one failure (blast radius).**

- **Central:** one shared point of failure and change. The firewall is zone-redundant, but a bad policy change or a shortage of SNAT ports hits all 60 spokes. Reduce this with a staged policy rollout ([Q150](#sa-m03/h-q150-child-firewall-policy-exposes-an-admin-api)) and NAT on the firewall subnet.
- **Per spoke:** faults stay local. But you get 60 sets of outgoing IPs to allow and watch, and a hacked spoke can send data out unseen ([Q142](#sa-m03/h-q142-one-tenant-gets-the-shared-egress-ips-blocked)).

**3. Key trade-offs**

| | Hub firewall egress | Per-spoke NAT StandardV2 |
|---|---|---|
| Inspection | FQDN allow lists, threat intelligence, full logs | Filtering by IP and service tag. Flow logs only |
| Cost driver | Per GB (peering at both ends, firewall, NAT) | Per hour × 60, plus NAT per GB |
| Blast radius | Shared: a policy or SNAT fault hits everyone | Local, but 60 sets of outgoing IPs |
| Partner allow lists | One prefix | 60 prefixes, or a shared design |
| Operations | One policy to manage | 60 resources, NSGs everywhere |

#### Follow-up question and quick answer

> **Follow-up:** Finance sees the firewall's data-processing charge and asks to move all 60 spokes to NAT Gateway. What do you say?
>
> **Quick answer:** Show the comparison with real prices. Then reduce the data before you reduce control. Cache the package mirrors. Move only the spokes with measured high volume and low risk to NAT, with security approval. Moving everything swaps a cost you can see for a way to steal data that you cannot see.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q38. Surprise data-transfer and networking bills](#az-interview-tier2/h-q38-where-do-surprise-data-transfer-and-networking-bills-come-from-and-how-do-you-design-them-out)

### Q150. Child firewall policy exposes an admin API

> **Scenario.** A pensions company lets app teams own child Azure Firewall policies under a platform parent policy. One team's broad allow rule left an internal admin API open to every spoke for three weeks. How do you set up policy levels, rule priority and change review so teams stay independent?

> **The idea:** A parent firewall policy's rules run first, but that doesn't limit what a child can add. You need review and guardrails on child rules.

#### Architectural answer

**1. Root cause / core challenge**

A child policy inherits from the parent. This gives the parent **priority** (its rules run first). It does not **limit** what the child can add. Learn's rule-processing page says:

- Parent rule collection groups always run before the child's, whatever priority numbers the child uses.
- DNAT rules run first, then network rules, then application rules, whichever level they are in.
- Rules are final: the first match decides.

So the parent stops only what it **clearly denies** (blocks). It cannot say "children may allow only their own sources". A child network rule allowed `10.0.0.0/8` to the admin subnet, on any port. It matched before anything else could object.

Two less obvious gaps:

- **A parent application-rule block does not beat a child network-rule allow.** All network rules are checked before any application rule.
- **A firewall takes one policy.** A "team" child policy attached to the shared hub firewall applies to traffic from every spoke. So one team's ownership could affect the whole platform.

What the parent can enforce, from Learn's Firewall Manager page:

- Its rule collections run first.
- A child can only make the threat-intelligence mode stricter.
- A child can only add to the threat-intelligence allow list.
- DNS settings are inherited, but a child can override them.
- NAT rules are not inherited.

How to find what was affected (shape only — check the column names):

```kusto
AZFWNetworkRule
| where TimeGenerated > ago(30d)
| where DestinationIp in ("10.40.8.10","10.40.8.11") and Action == "Allow"
| summarize flows=count(), firstSeen=min(TimeGenerated), lastSeen=max(TimeGenerated)
    by SourceIp, Policy, RuleCollectionGroup, RuleCollection, Rule
```

**2. Production architectural fix**

1. **Contain it.** Add a block for the admin API in the parent now. Learn says changing a rule to deny drops existing sessions, so it works at once. Run the query above and give the list of sources to the incident owner.
2. **Build basic block rules in the parent**, as **network** rule collections, so they run before every child rule:
   - Rule collection group (RCG) `platform-baseline`: first allow admin sources (the privileged-access subnet) to protected destinations. Then block any source to the `ipg-protected-admin` IP Group on all ports.
   - Add blocks for management systems, domain controllers and other most valuable targets. Keep them as IP Groups that the platform owns.
3. **One child per firewall, owned by the platform, with rule collection groups owned by teams.**
   - Each team gets its own reserved range of priority numbers, for example 10,000–10,999, and its own RCG file in Git. Learn allows 90 RCGs per policy (for policies created after July 2022), each up to 2 MB.
   - Teams cannot change the policy in the portal. A pipeline account deploys approved pull requests (PRs).
4. **Review in the PR, by machine first.** CI checks for:
   - sources or destinations wider than the team's own spoke range;
   - `*` ports or the Any protocol;
   - destinations in protected IP Groups;
   - growth in rule combinations towards the limit of 20,000 ([Q147](#sa-m03/h-q147-third-party-nva-or-azure-firewall-for-a-bank)).

   Clean changes need only the team's own approval. Flagged changes also need a network security reviewer, set through CODEOWNERS (a file that names required reviewers). So teams stay independent in the normal case.
5. **Find what review misses.** Turn on **Policy Analytics**. Its single-rule analysis shows what traffic each rule really carries, and its rule analytics points out rules that are rarely used. Policy Advisor, which finds overlapping and hidden rules, is in preview and needs the AI Security add-on. Alert on any allowed connection into `ipg-protected-admin` from outside the admin sources.
6. **Add more protection at the destination.** AVNM security admin rules block the admin port from spokes, and the spoke's NSG rules cannot override them. The admin API itself requires Entra ID sign-in. So one firewall mistake is not a breach by itself.

```mermaid
flowchart TB
    P["Packet arrives"] --> TI["Threat intelligence"]
    TI --> PN["Parent network RCGs<br/>allow admin sources, deny protected IPs"]
    PN --> CN["Child network RCGs<br/>one priority band per team"]
    CN --> PA["Parent application RCGs"]
    PA --> CA["Child application RCGs"]
    CA --> INF["Infrastructure collection"]
    INF --> D["Default deny"]
```

**3. Key trade-offs**

- **Basic blocks in the parent:** strong and early, but every exception must be added to the parent. Teams depend on the platform team only for access to the most valuable systems.
- **PR plus automatic checks:** fast for teams, but only as good as the checks. Policy Analytics catches what they miss.
- **A separate firewall per team** gives real separation, but costs much more and needs more hubs. Keep it for regulated parts.
- **AVNM admin rules** add a second control system to manage.

#### Follow-up question and quick answer

> **Follow-up:** A team says its child policy should be able to override the parent's block for a valid partner connection. How do you handle it?
>
> **Quick answer:** It cannot, by design: parent groups always run first. Add a narrow allow in the parent, above the block. Do it through an exception PR with a time limit, a named owner, an expiry date and Policy Analytics proof of the real traffic. Then the basic blocks remain the only way to the most valuable systems.

> 🔗 **Go deeper:** [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [NSGs and ASGs: segmentation inside the spoke](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke)

> **Module 3 is complete.** The answers continue in [Module 4 answers · Edge Delivery, Load Balancing & API Gateways](#sa-m04).

## Summary

- Routes follow the most exact match, and peering doesn't pass traffic onwards.
- Private endpoints need correct DNS, or callers still reach the public address.
- Know your gateway and route limits, and check both directions of a path.
- Outbound traffic needs a way out that you choose, with enough SNAT ports.
- Stateful firewalls need both directions of a connection.

## Next steps

- [Module 4 answers, edge delivery and gateways](#sa-m04)
- [Index Part 1, Modules 1 to 5](#sa-index-1)
- [Core networking, load balancing and hybrid connectivity](#azs-networking)

## Sources

- [Virtual network peering overview (non-transitive, service chaining, gateway transit, advertised gateway prefixes)](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-peering-overview)
- [Create, change or delete a peering (setting names, Initiated/Connected, non-transitivity)](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-manage-peering)
- [Virtual network traffic routing (system routes, None next hop, route selection, gateway route propagation)](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-udr-overview)
- [Advertised gateway prefixes (summarizedGatewayPrefixes)](https://learn.microsoft.com/en-us/azure/virtual-network/advertised-gateway-prefixes-overview)
- [ExpressRoute FAQ (1,000 advertised IPv4 prefixes, behaviour when exceeded, default route over private peering)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-faqs)
- [Verify ExpressRoute connectivity (Get-AzExpressRouteCircuitRouteTable)](https://learn.microsoft.com/en-us/troubleshoot/azure/expressroute/expressroute-troubleshooting-expressroute-overview)
- [AVNM connectivity configurations (direct connectivity, connected groups, use hub as a gateway, enforce peering)](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-connectivity-configuration)
- [AVNM UDR management](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-user-defined-route)
- [Azure Updates mirror: AVNM UDR management GA (AZ467615)](https://mc.merill.net/message/AZ467615)
- [Azure Updates mirror: new AVNM pricing (AZ480669)](https://mc.merill.net/message/AZ480669)
- [Virtual WAN routing intent and routing policies (prerequisites, limitations, static routes, address limits)](https://learn.microsoft.com/en-us/azure/virtual-wan/how-to-routing-policies)
- [Virtual WAN: securing internet access with routing intent (direct access vs forced tunnel)](https://learn.microsoft.com/en-us/azure/virtual-wan/about-internet-routing)
- [Virtual WAN: connect a VNet to a hub (static routes, propagate static routes, bypass next hop IP)](https://learn.microsoft.com/en-us/azure/virtual-wan/howto-connect-vnet-hub)
- [Virtual WAN FAQ (Basic vs Standard, default route flag, hub address space, branch limits)](https://learn.microsoft.com/en-us/azure/virtual-wan/virtual-wan-faq)
- [Azure subscription and service limits: Virtual WAN, peering and route table limits](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits)
- [Windows activation fails in forced tunnelling scenario](https://learn.microsoft.com/en-us/troubleshoot/azure/virtual-machines/custom-routes-enable-kms-activation)
- [Azure Firewall FAQ (SNAT for private ranges, passive logging on 80/443/1433, one firewall per region, zone redundancy by default)](https://learn.microsoft.com/en-us/azure/firewall/firewall-faq)
- [Azure Firewall Manager policy overview (hierarchical policies, region rules, policy failover)](https://learn.microsoft.com/en-us/azure/firewall-manager/policy-overview)
- [What is Azure Private Link service? (destination-side NAT, visibility, auto-approval, TCP Proxy v2, limitations)](https://learn.microsoft.com/en-us/azure/private-link/private-link-service-overview)
- [About NAT on VPN Gateway (SKUs, cross-premises only, static vs dynamic NAT)](https://learn.microsoft.com/en-us/azure/vpn-gateway/nat-overview)
- [AVNM IP address management (IPAM pools, non-overlapping allocation)](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-ip-address-management)
- [AVNM security admin rules (evaluation before NSGs, Allow vs Always Allow vs Deny, non-application, one configuration per region)](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-security-admins)
- [AVNM network groups with Azure Policy (addToNetworkGroup, Microsoft.Network.Data, regional slicing)](https://learn.microsoft.com/en-us/azure/virtual-network-manager/concept-azure-policy-integration)
- [Design and architect ExpressRoute for resiliency (maximum resiliency, zone-redundant gateways, VPN backup caveat)](https://learn.microsoft.com/en-us/azure/expressroute/design-architecture-for-resiliency)
- [Azure DNS Private Resolver overview (inbound endpoints, same-region VNet, subnet rules, limits, no FastPath)](https://learn.microsoft.com/en-us/azure/dns/dns-private-resolver-overview)
- [Azure Private DNS zone overview (resolution only from linked VNets, custom DNS behaviour, limits)](https://learn.microsoft.com/en-us/azure/dns/private-dns-privatednszone)
- [Private endpoint DNS integration (conditional forwarder to the public zone, queries must originate from a linked VNet)](https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-dns-integration)
- [Use private endpoints for Azure Storage (privatelink CNAME, resolution outside the VNet, zone names)](https://learn.microsoft.com/en-us/azure/storage/common/storage-private-endpoints)
- [Azure Storage firewall rules and network access (IP rules for on-premises, 403 behaviour)](https://learn.microsoft.com/en-us/azure/storage/common/storage-network-security)
- [Fallback to internet for Azure Private DNS zones (resolutionPolicy NxDomainRedirect)](https://learn.microsoft.com/en-us/azure/dns/private-dns-fallback)
- [Private endpoint private DNS zone values (CNAME to privatelink, NXDOMAIN caution, zone names)](https://learn.microsoft.com/en-us/azure/private-link/private-endpoint-dns)
- [Azure Private DNS overview](https://learn.microsoft.com/en-us/azure/dns/private-dns-overview)
- [Private DNS virtual network links](https://learn.microsoft.com/en-us/azure/dns/private-dns-virtual-network-links)
- [CAF: Private Link and DNS integration at scale (central zones, DINE zone groups, deny privatelink zones)](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/private-link-and-dns-integration-at-scale)
- [CAF: Limit cross-tenant private endpoint connections](https://learn.microsoft.com/en-us/azure/cloud-adoption-framework/ready/azure-best-practices/limit-cross-tenant-private-endpoint-connections)
- [Azure SQL Database failover groups overview (listener CNAME, 30-second TTL)](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-sql-db)
- [Configure a failover group (Private Link steps, service endpoints and failover policy)](https://learn.microsoft.com/en-us/azure/azure-sql/database/failover-group-configure-sql-db)
- [Azure SQL connection policy (Redirect vs Proxy, private endpoint ports 1433–65535)](https://learn.microsoft.com/en-us/azure/azure-sql/database/connectivity-connection-policy)
- [Azure SQL connectivity architecture](https://learn.microsoft.com/en-us/azure/azure-sql/database/connectivity-architecture)
- [Manage network policies for private endpoints (RouteTableEnabled, UDR override rule)](https://learn.microsoft.com/en-us/azure/private-link/disable-private-endpoint-network-policy)
- [Azure Firewall scenarios to inspect traffic to a private endpoint (SNAT, application vs network rules)](https://learn.microsoft.com/en-us/azure/private-link/inspect-traffic-with-azure-firewall)
- [Azure Firewall SNAT private IP address ranges (always SNAT 255.255.255.255/32)](https://learn.microsoft.com/en-us/azure/firewall/snat-private-range)
- [Virtual network service endpoint policies](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-service-endpoint-policies-overview)
- [Virtual network service endpoints (on-premises limits, route override, pricing)](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-service-endpoints-overview)
- [Guidance for Private Link in a multitenant solution](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/service/private-link)
- [Multitenancy and Azure Blob Storage](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/service/blob-storage)
- [Use Azure Key Vault in a multitenant solution](https://learn.microsoft.com/en-us/azure/architecture/guide/multitenant/service/key-vault)
- [DNS Private Resolver endpoints and rulesets](https://learn.microsoft.com/en-us/azure/dns/private-resolver-endpoints-rulesets)
- [Reliability in Azure DNS Private Resolver](https://learn.microsoft.com/en-us/azure/reliability/reliability-dns-private-resolver)
- [Tutorial: Set up DNS failover using private resolvers](https://learn.microsoft.com/en-us/azure/dns/tutorial-dns-private-resolver-failover)
- [Forwarders resolution timeouts (Windows Server DNS)](https://learn.microsoft.com/en-us/troubleshoot/windows-server/networking/forwarders-resolution-timeouts)
- [Name resolution for resources in Azure virtual networks](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-networks-name-resolution-for-vms-and-role-instances)
- [Create, change, or delete a virtual network (change DNS servers)](https://learn.microsoft.com/en-us/azure/virtual-network/manage-virtual-network)
- [DNS security policy](https://learn.microsoft.com/en-us/azure/dns/dns-security-policy)
- [About Point-to-Site VPN (Entra ID auth, user and group access)](https://learn.microsoft.com/en-us/azure/vpn-gateway/point-to-site-about)
- [Azure VPN Client optional settings (dnsservers, dnssuffixes, NRPT note, macOS suffix limitation)](https://learn.microsoft.com/en-us/azure/vpn-gateway/azure-vpn-client-optional-configurations)
- [VPN Gateway FAQ (custom DNS on the gateway VNet, regenerate the P2S client package after DNS changes)](https://learn.microsoft.com/en-us/azure/vpn-gateway/vpn-gateway-vpn-faq)
- [About P2S routing (peered VNets, re-download the profile after topology changes)](https://learn.microsoft.com/en-us/azure/vpn-gateway/vpn-gateway-about-point-to-site-routing)
- [ExpressRoute: designing for disaster recovery (path selection order, connection weight default 0, ECMP up to 16 circuits, local preference, 180-second convergence)](https://learn.microsoft.com/en-us/azure/expressroute/designing-for-disaster-recovery-with-expressroute-privatepeering)
- [Optimize ExpressRoute routing (local preference, AS path prepending, weight before AS path)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-optimize-routing)
- [ExpressRoute asymmetric routing (stateful devices, routing and SNAT fixes)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-asymmetric-routing)
- [About ExpressRoute virtual network gateways (SKU throughput, routes learned, private endpoint throughput halved, 1,400-byte packets, SKU upgrades)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-about-virtual-network-gateways)
- [ExpressRoute monitoring data reference (BgpAvailability, routes learned, connection bits per second, gateway CPU)](https://learn.microsoft.com/en-us/azure/expressroute/monitor-expressroute-reference)
- [ExpressRoute FastPath (Private Link limited GA, ExpressRoute Direct only, enrolment, supported services, gateway SKUs)](https://learn.microsoft.com/en-us/azure/expressroute/about-fastpath)
- [Virtual WAN route-maps](https://learn.microsoft.com/en-us/azure/virtual-wan/route-maps-about)
- [Azure Updates mirror: route-maps for Virtual WAN GA (AZ489237)](https://mc.merill.net/message/AZ489237)
- [Optimize AzCopy v10 performance (benchmark, concurrency defaults, job size, one instance per client, cap-mbps)](https://learn.microsoft.com/en-us/azure/storage/common/storage-use-azcopy-optimize)
- [Scalability targets for standard storage accounts (60/25 Gbps ingress)](https://learn.microsoft.com/en-us/azure/storage/common/scalability-targets-standard-account)
- [Azure Data Box overview (120 TB and 525 TB next-gen devices, over 40 TB use case)](https://learn.microsoft.com/en-us/azure/databox/data-box-overview)
- [About ExpressRoute Metro (dual peering locations in one city, same cost as standard, Metro locations, migration)](https://learn.microsoft.com/en-us/azure/expressroute/metro)
- [Designing for high availability with ExpressRoute (active-active, first-mile diversity, BFD cuts detection from about 3 minutes to under a second)](https://learn.microsoft.com/en-us/azure/expressroute/designing-for-high-availability-with-expressroute)
- [Configure BFD over ExpressRoute (BGP keepalive 60 s and hold 180 s, 300 ms BFD, convergence up to a minute, disable echo mode)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-bfd)
- [Evaluate the resiliency of multi-site redundant ExpressRoute circuits (manual failover, identical route tables)](https://learn.microsoft.com/en-us/azure/expressroute/evaluate-circuit-resiliency)
- [Using S2S VPN as a backup for ExpressRoute private peering (ExpressRoute preferred for the same route, more specific routes over VPN, local preference 150, active-passive only, failover under 10 s in lab)](https://learn.microsoft.com/en-us/azure/expressroute/use-s2s-vpn-as-backup-for-expressroute-privatepeering)
- [About ExpressRoute Global Reach (supported countries, Premium for different geopolitical regions)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-global-reach)
- [Configure ExpressRoute Global Reach (/29 link subnet, different peering locations, cross-subscription authorisation)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-howto-set-global-reach)
- [Virtual WAN global transit architecture (Global Reach vs routing-intent transit between ExpressRoute circuits)](https://learn.microsoft.com/en-us/azure/virtual-wan/virtual-wan-global-transit-network-architecture)
- [About VPN Gateway SKUs (30 or 100 S2S tunnels, aggregate and per-tunnel throughput, use Virtual WAN above 100 tunnels)](https://learn.microsoft.com/en-us/azure/vpn-gateway/about-gateway-skus)
- [About VPN devices and IPsec/IKE parameters (bidirectional TCP MSS clamping: 1,360 over internet, 1,250 over ExpressRoute)](https://learn.microsoft.com/en-us/azure/vpn-gateway/vpn-gateway-about-vpn-devices)
- [VPN Gateway monitoring data reference (tunnel, PPS, drop and flow metrics; 250k flow limit; diagnostic log categories)](https://learn.microsoft.com/en-us/azure/vpn-gateway/monitor-vpn-gateway-reference)
- [TCP/IP performance tuning for Azure VMs (MSS 1,350 and tunnel MTU 1,400 for VPN, out-of-order fragments dropped, don't raise VM MTU, PMTUD)](https://learn.microsoft.com/en-us/azure/virtual-network/virtual-network-tcpip-performance-tuning)
- [Design highly available VPN gateway connectivity](https://learn.microsoft.com/en-us/azure/vpn-gateway/vpn-gateway-highlyavailable)
- [Reset a VPN gateway or connection](https://learn.microsoft.com/en-us/azure/vpn-gateway/reset-gateway)
- [Customer-controlled gateway maintenance](https://learn.microsoft.com/en-us/azure/vpn-gateway/customer-controlled-gateway-maintenance)
- [Create and manage a VPN gateway (active-active, second public IP)](https://learn.microsoft.com/en-us/azure/vpn-gateway/tutorial-create-gateway-portal)
- [P2S Entra ID authentication with the Microsoft-registered client](https://learn.microsoft.com/en-us/azure/vpn-gateway/point-to-site-entra-gateway)
- [Migrate from the manually registered to the Microsoft-registered VPN client](https://learn.microsoft.com/en-us/azure/vpn-gateway/point-to-site-entra-gateway-update)
- [Enable MFA for P2S VPN users](https://learn.microsoft.com/en-us/azure/vpn-gateway/openvpn-azure-ad-mfa)
- [About encryption for ExpressRoute (MACsec and IPsec FAQ)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-about-encryption)
- [Configure MACsec on ExpressRoute Direct](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-howto-macsec)
- [Site-to-site VPN over ExpressRoute private peering](https://learn.microsoft.com/en-us/azure/vpn-gateway/site-to-site-vpn-private-peering)
- [Create and modify an ExpressRoute circuit (bandwidth and billing model changes)](https://learn.microsoft.com/en-us/azure/expressroute/expressroute-howto-circuit-portal-resource-manager)
- [ExpressRoute pricing](https://azure.microsoft.com/pricing/details/expressroute/)
- [Troubleshoot intermittent outbound connection errors in App Service](https://learn.microsoft.com/en-us/azure/app-service/troubleshoot-intermittent-outbound-connection-errors)
- [Configure NAT Gateway integration for App Service](https://learn.microsoft.com/en-us/azure/app-service/overview-nat-gateway-integration)
- [Configure App Service virtual network integration routing](https://learn.microsoft.com/en-us/azure/app-service/configure-vnet-integration-routing)
- [Integrate your app with an Azure virtual network](https://learn.microsoft.com/en-us/azure/app-service/overview-vnet-integration)
- [NAT Gateway resource (SKUs, SNAT ports, timers, limits)](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-gateway-resource)
- [NAT Gateway metrics and alerts](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-metrics)
- [HttpClient guidelines for .NET](https://learn.microsoft.com/en-us/dotnet/fundamentals/networking/http/httpclient-guidelines)
- [Default outbound access in Azure (private subnets, Windows activation and updates, delegated subnets)](https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access)
- [What is Azure NAT Gateway? (SKUs, precedence, timers, RST behaviour)](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-overview)
- [Azure NAT Gateway SKUs (StandardV2 limits and limitations)](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-sku)
- [Migrate Azure NAT Gateway from Standard to StandardV2](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-gateway-v2-migrate)
- [Reliability in Azure NAT Gateway (zonal vs zone-redundant, zonal stacks)](https://learn.microsoft.com/en-us/azure/reliability/reliability-nat-gateway)
- [Troubleshoot Azure NAT Gateway connectivity (keepalives, metrics, pooling)](https://learn.microsoft.com/en-us/troubleshoot/azure/nat-gateway/troubleshoot-nat-connectivity)
- [Troubleshoot NAT Gateway with Azure services (Azure Firewall, vWAN)](https://learn.microsoft.com/en-us/troubleshoot/azure/nat-gateway/troubleshoot-nat-and-azure-services)
- [NAT Gateway docs history: delegated-subnet list removed from StandardV2 limitations (commit 6d19ae9, 2026-05-15)](https://github.com/MicrosoftDocs/azure-docs/commit/6d19ae9fd0)
- [Scale SNAT ports with Azure NAT Gateway (Azure Firewall)](https://learn.microsoft.com/en-us/azure/firewall/integrate-with-nat-gateway)
- [Integrate Azure Firewall with NAT Gateway V2](https://learn.microsoft.com/en-us/azure/firewall/integrate-with-nat-gateway-v2)
- [Azure Firewall known issues (SNAT ports per IP per instance, random IP selection)](https://learn.microsoft.com/en-us/troubleshoot/azure/firewall/firewall-known-issues)
- [Azure Firewall best practices for performance (multiple IPs vs NAT gateway)](https://learn.microsoft.com/en-us/azure/firewall/firewall-best-practices)
- [Azure Firewall monitoring data reference (SNAT port utilization, health state)](https://learn.microsoft.com/en-us/azure/firewall/monitor-firewall-reference)
- [Azure Firewall FQDN tags (WindowsUpdate)](https://learn.microsoft.com/en-us/azure/firewall/fqdn-tags)
- [KMS activation with custom routes (azkms endpoints and IPs, Azure public IP requirement)](https://learn.microsoft.com/en-us/troubleshoot/azure/virtual-machines/windows/custom-routes-enable-kms-activation)
- [SocketsHttpHandler.PooledConnectionIdleTimeout (.NET default)](https://learn.microsoft.com/en-us/dotnet/api/system.net.http.socketshttphandler.pooledconnectionidletimeout)
- [PostgreSQL flexible server private access networking (delegated subnet, Storage service endpoint, routing limits)](https://learn.microsoft.com/en-us/azure/postgresql/network/concepts-networking-private)
- [Azure Policy exemption structure (Mitigated and Waiver, expiresOn)](https://learn.microsoft.com/en-us/azure/governance/policy/concepts/exemption-structure)
- [Load Balancer outbound rules](https://learn.microsoft.com/en-us/azure/load-balancer/outbound-rules)
- [SNAT for outbound connections (Load Balancer)](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-outbound-connections)
- [Load Balancer diagnostics and SNAT metrics](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-standard-diagnostics)
- [SNAT with Azure NAT Gateway](https://learn.microsoft.com/en-us/azure/nat-gateway/nat-gateway-snat)
- [Deploy highly available NVAs](https://learn.microsoft.com/en-us/azure/architecture/networking/guide/network-virtual-appliance-high-availability)
- [High availability ports overview](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-ha-ports-overview)
- [Load Balancer health probes](https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-custom-probe-overview)
- [Azure Firewall Premium features](https://learn.microsoft.com/en-us/azure/firewall/premium-features)
- [Azure Firewall Premium certificates](https://learn.microsoft.com/en-us/azure/firewall/premium-certificates)
- [Choose the right Azure Firewall SKU](https://learn.microsoft.com/en-us/azure/firewall/choose-firewall-sku)
- [Azure Firewall features by SKU](https://learn.microsoft.com/en-us/azure/firewall/features-by-sku)
- [What is Azure Firewall (Basic: fixed two instances, 250 Mbps)](https://learn.microsoft.com/en-us/azure/firewall/overview)
- [Azure Firewall performance (per-SKU and single-flow throughput, scale-out timing)](https://learn.microsoft.com/en-us/azure/firewall/firewall-performance)
- [Change Azure Firewall SKU (Basic paths, stop/start, Change SKU limits)](https://learn.microsoft.com/en-us/azure/firewall/change-sku)
- [Azure Firewall prescaling](https://learn.microsoft.com/en-us/azure/firewall/prescaling)
- [Deploy Azure Firewall Basic (management subnet and IP)](https://learn.microsoft.com/en-us/azure/firewall/deploy-firewall-basic-portal-policy)
- [Azure Firewall limits (one per VNet, 20,000 combinations, RCG limits, FQDNs in network rules)](https://learn.microsoft.com/en-us/azure/azure-resource-manager/management/azure-subscription-service-limits#azure-firewall-limits)
- [Azure Firewall DNS settings and DNS proxy](https://learn.microsoft.com/en-us/azure/firewall/dns-settings)
- [FQDN filtering in network rules](https://learn.microsoft.com/en-us/azure/firewall/fqdn-filtering-network-rules)
- [Azure Firewall rule processing logic](https://learn.microsoft.com/en-us/azure/firewall/rule-processing)
- [Azure Firewall Policy Analytics](https://learn.microsoft.com/en-us/azure/firewall/policy-analytics)
- [Azure Firewall pricing](https://azure.microsoft.com/pricing/details/azure-firewall/)
- [Azure NAT Gateway pricing](https://azure.microsoft.com/pricing/details/azure-nat-gateway/)
- [Virtual network pricing (peering)](https://azure.microsoft.com/pricing/details/virtual-network/)
