---
title: Module 3 answers · Enterprise Cloud Networking & Hybrid Connectivity (Q101–Q150)
track: Solution Architect Interview Encyclopedia
date: 2026-12-08
summary: Full architectural answers to the Module 3 scenarios on hub-spoke and Virtual WAN, Private Link and DNS, ExpressRoute and VPN, outbound connectivity and SNAT, and UDRs, NVAs and Azure Firewall, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 3 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover hub-spoke topology and Azure Virtual WAN; Private Link, Private Endpoints and split-horizon DNS; ExpressRoute, BGP and VPN Gateway; outbound connectivity, NAT Gateway and SNAT exhaustion; and UDRs, NVAs and Azure Firewall.

**Answers so far: Q101–Q105.** Q106–Q125 follow in the next batch. You can see all the remaining titles in [Index Part 1](#sa-index-1/h-module-3-enterprise-cloud-networking-hybrid-connectivity-q101-q150). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless) and [Module 2 answers](#sa-m02) (AKS and containers).

Product behaviour, settings and limits were checked against Microsoft Learn in December 2026, and the pages relied on are listed under Sources. Anything that could not be confirmed is marked "check the current docs" or "shape only". All companies and numbers in the scenarios are invented.

## How each answer is built

| Part | What you get |
|---|---|
| **Scenario** | The production situation, word for word from the index. |
| **1. Root cause / core challenge** | What is really happening, the hidden limit or coupling, and how to prove it with a metric, log or query. |
| **2. Production architectural fix** | Mitigate first, then the durable fix, then the guardrail, with the exact Azure settings and a short snippet where it helps. |
| **3. Key trade-offs** | What the fix costs and when you would choose differently. |
| **Follow-up** | The bar-raiser's next question, with a 2–3 sentence answer. |

> **Interview tip:** Answer out loud before you read. Spend 30 seconds on the root cause and how you would prove it, two minutes on the fix in order, and 30 seconds on trade-offs. Interviewers notice when you jump to a bigger SKU before naming the real limit.

## Hub-spoke topology and Azure Virtual WAN (Q101–Q109)

### Q101. Deleted spoke peering breaks 30 services

> **Scenario.** A logistics firm's two spokes talked for a year through a direct peering added during an incident. A clean-up script deleted it and 30 services broke, though both spokes still show Connected to the hub. Why doesn't the hub carry this traffic, and how should spoke-to-spoke routing work?

#### Architectural answer

**1. Root cause / core challenge**

A peering links exactly two VNets. Learn is explicit that peerings aren't transitive: if spoke A peers with the hub and the hub peers with spoke B, A has no path to B "through" the hub. Both spokes showing **Connected** only proves that the two hub peerings work. For a year, the incident peering gave A and B a *Virtual network peering* route to each other. The clean-up script deleted the only route between them.

What happens to a packet now depends on spoke A's route table (addresses are illustrative):

- **No route table.** B's 10.2.0.0/16 falls into the default system route `10.0.0.0/8` with next hop **None**, so Azure drops the packet in the source subnet.
- **A `0.0.0.0/0` UDR to the hub firewall.** The packet reaches the firewall, which drops it, because no rule allows A to B and B has no route back.

How to prove it in five minutes:

- Run `az network nic show-effective-route-table` on a VM in spoke A. There is no *VNetPeering* route for B's prefix any more, and the best match is `10.0.0.0/8 None` or the 0/0 UDR.
- Run `az network watcher show-next-hop` from that VM to an IP in B. It returns `None`, or the firewall IP.
- The Activity Log shows the `virtualNetworkPeerings/delete` at the minute the errors started.

The real defect is governance. A production dependency lived on a resource that no IaC owned and no diagram showed.

**2. Production architectural fix**

1. **Restore first.** Recreate the A–B peering on both sides. Creating a peering causes no downtime. Don't redesign during the outage.
2. **Decide what spoke-to-spoke should mean.** It's a policy choice, not a routing accident.
   - **Inspected (the default for most estates).** Give each spoke subnet a route table that sends the spoke summary (`10.0.0.0/8` here) to next hop *Virtual appliance*, the hub Azure Firewall's private IP. The hub's own prefix still wins by longest-prefix match, so hub services stay direct. Allow forwarded traffic on the hub–spoke peerings, and add firewall network rules, using IP Groups per spoke, for the flows the 30 services need. Both directions cross the same stateful firewall, so the path is symmetric.
   - **Trusted, high-volume pairs.** Use an Azure Virtual Network Manager (AVNM) hub-and-spoke configuration with **direct connectivity** for that spoke network group. AVNM builds a *connected group*, and effective routes show next hop *ConnectedGroup*. Control the flows with security admin rules and NSGs. This path bypasses the firewall, so treat it as a deliberate exception.
3. **Generate the UDRs; don't hand-write them.** AVNM routing configurations (UDR management) create and maintain those route tables for every spoke in a network group. A new spoke inherits them when it joins.
4. **Cut over pair by pair.** Add the UDRs and firewall rules, then check that `show-next-hop` returns the firewall IP. Watch the firewall logs, and only then delete the direct peering in a change window.
5. **Guardrails.**
   - Keep a Resource Graph inventory of every peering, and alert on any spoke-to-spoke peering that isn't in IaC.
   - Turn on AVNM **Enforce peering**, so peerings can't be deleted or changed outside AVNM.
   - Make clean-up scripts dry-run first and check 14 days of VNet flow logs for the resource they're about to delete. Any traffic means a human approves.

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
| Keep the direct peering | No extra hop, cheapest | Uninspected and invisible, and it happens again |
| UDRs to the hub firewall | Inspection, logs, one policy point | Firewall data-processing charges, an extra hop, and every new flow now needs a rule |
| AVNM direct connectivity | Scales, centrally governed | Bypasses the firewall; AVNM is billed per managed VNet |
| Virtual WAN | Transit is built in | A platform change; see [Q103](#sa-m03/h-q103-customer-managed-hubs-or-virtual-wan-at-120-spokes) |

#### Follow-up question and quick answer

> **Follow-up:** Security insists on inspection, but one pair moves several terabytes a day and the firewall bill jumps. What do you do?
>
> **Quick answer:** Exempt that pair on purpose. Put it in an AVNM direct-connectivity group, or a peering owned in IaC, with security admin rules and VNet flow logs. Record it as a risk-accepted exception with an owner and a review date, so it never becomes another invisible peering.

> 🔗 **Go deeper:** [Peering is non-transitive, and that's a feature](#az-hub-spoke/h-peering-is-non-transitive-and-that-s-a-feature) · [How a packet really flows](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes) · [Q8. Peering and non-transitivity](#az-interview-tier1/h-q8-how-does-vnet-peering-work-and-what-does-non-transitive-mean-in-practice)

### Q102. Twelfth spoke missing from the on-premises BGP table

> **Scenario.** A UK retail bank's on-premises users reach 11 of 12 spokes over ExpressRoute. The twelfth, peered by a new Terraform module, never appears in the on-premises BGP table, yet its peering shows Connected and its NSGs allow everything. Walk me through your triage and the peering settings you check first.

#### Architectural answer

**1. Root cause / core challenge**

"Connected" means both halves of the peering exist. It says nothing about gateway transit. The hub's ExpressRoute gateway advertises its own address space, plus the address space of every peered VNet whose peering has *use remote gateways* enabled. A new module that leaves `use_remote_gateways` at its default of `false` builds a peering that is Connected and passes hub-to-spoke traffic, yet is never advertised. The NSGs are irrelevant: they filter packets, not BGP.

The two settings must pair up:

- **Hub side** (`allowGatewayTransit`): *Allow gateway or route server in 'hub' to forward traffic to the peered virtual network.*
- **Spoke side** (`useRemoteGateways`): *Enable 'spoke' to use the peered virtual networks' remote gateway or route server.* You can enable it on only one of the spoke's peerings, and not at all if the spoke has its own gateway.

Then rule out the other suspects:

- **The prefix limit.** Azure advertises at most 1,000 IPv4 prefixes on one ExpressRoute connection, transit spokes included. Going over disconnects the whole connection, not one spoke. Eleven working spokes rule this out.
- **Summarisation.** If the hub sets `summarizedGatewayPrefixes`, a spoke inside the summary is suppressed by design. On-premises sees the /16, not the spoke's /22, so someone grepping for the specific prefix wrongly calls it missing.
- **An on-premises prefix filter.** Banks often allow-list prefixes on the edge, and a new range outside the list is dropped at the customer router.

**Triage, from Azure outward:**

1. Run `az network vnet peering show` on both sides. Check `allowGatewayTransit`, `useRemoteGateways` and `peeringSyncLevel`.
2. Read the Microsoft edge routing table with `Get-AzExpressRouteCircuitRouteTable -DevicePath Primary -PeeringType AzurePrivatePeering` (repeat for Secondary). Azure-originated prefixes carry AS path 65515. If the spoke is missing there, the fault is in Azure. If it's there but missing on-premises, it's the provider or your edge filter.

**2. Production architectural fix**

1. **Mitigate.** The hub already allows transit, because 11 spokes work. So set `useRemoteGateways` on spoke 12's peering. There's no downtime. The spoke prefix appears in the edge route table, and the spoke learns on-premises routes with next hop *Virtual network gateway*.
2. **Check the return path.** If spoke 12 has a route table, *Propagate gateway routes* must be on, or a UDR must deliberately send on-premises traffic to the hub firewall. Check the effective routes on a spoke NIC, and run a traceroute from a branch.
3. **Fix the module.** Make transit explicit, and create the hub side first.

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

4. **Guardrails.**
   - **Pipeline smoke test.** After `apply`, query the edge route table and fail the run if the new prefix is absent.
   - **Azure Policy.** Audit hub peerings where `useRemoteGateways` is false. Check the alias first.
   - **IPAM.** Allocate spokes from a supernet already on the on-premises allow-list, and track the 1,000-prefix budget. Turn on summarisation before you reach about 80% of it.
   - **AVNM.** AVNM's **Use hub as a gateway** option sets transit for every spoke in a network group, which removes the per-module foot-gun.

**3. Key trade-offs**

- **Gateway transit makes the hub gateway shared.** One gateway SKU carries all 12 spokes' hybrid traffic. Learn also notes that spoke traffic to the gateway incurs peering charges.
- **Summarising cuts the prefix count but hides specifics.** On-premises can no longer route one spoke differently, and debugging means knowing the summary.
- **Strict edge prefix filters** are sound security, but each new spoke becomes a two-team change unless you pre-agree a supernet.
- **Audit, not deny.** Deny policies on peerings can block break-glass changes; audit plus a pipeline test is the better balance.

#### Follow-up question and quick answer

> **Follow-up:** The prefix now shows on-premises, but users still time out, and only the firewall team sees anything odd. Why?
>
> **Quick answer:** It's almost always asymmetry. The spoke's UDR sends on-premises-bound replies to the hub firewall, but inbound packets arrive straight from the gateway. The stateful firewall sees half a flow and drops it. Route the `GatewaySubnet` to the firewall for spoke prefixes too, or keep both directions off the firewall, and prove it with Network Watcher next hop on each side.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [az CLI: read the effective routes](#az-hub-spoke/h-az-cli-read-the-effective-routes) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

### Q103. Customer-managed hubs or Virtual WAN at 120 spokes

> **Scenario.** A SaaS provider runs customer-managed hubs in 6 regions with 120 spokes, 40 branch offices and a three-person network team that spends most weeks editing route tables. Leadership asks whether to move to Azure Virtual WAN. Which do you pick, what do you give up, and what would change your mind?

#### Architectural answer

**1. Root cause / core challenge**

The team isn't short of skill; it's short of a routing control plane. In customer-managed hubs, you build transit by hand. Each spoke subnet needs UDRs to its regional firewall. Each hub needs routes to the other five hubs' firewalls. The work grows with spokes × hubs × branches, so every new spoke or branch means edits in several places, and each edit is a chance of an outage.

Measure the work before you decide:

```kusto
resources
| where type == "microsoft.network/routetables"
| extend routes = array_length(properties.routes), subnets = array_length(properties.subnets)
| summarize tables = count(), totalRoutes = sum(routes), maxRoutes = max(routes) by location
```

Add routing tickets per week, routing-caused incidents and the monthly cost of gateways, firewalls and NVAs. Then list your **blockers**: hard requirements Virtual WAN can't meet.

**2. Production architectural fix**

Staying as you are isn't an option. There are two credible ones.

- **A. Virtual WAN Standard with secured hubs and routing intent.** Standard is the tier that gives VNet-to-VNet transit and meshed hubs. Set private and internet routing policies so traffic goes to Azure Firewall in each hub. The hubs then route spokes, branches and inter-hub traffic, and inter-hub inspection works when routing intent is on in every hub.
- **B. Keep the hubs and add Azure Virtual Network Manager (AVNM).** Use a hub-and-spoke connectivity configuration with **Use hub as a gateway**. Add UDR management, which Azure Updates announced as GA in November 2024, to generate routes to each hub firewall (up to 1,000 UDRs per route table, compared with 400 by default). Security admin rules and peering enforcement complete the governance. You still design inter-hub routing yourself.

**My pick is A**, if the blocker list is empty. With 6 regions, 40 branches and any-to-any traffic, Virtual WAN removes the toil rather than automating it. The limits fit comfortably:

- **VNet connections.** About 20 spokes per hub (120 ÷ 6). The limit without routing intent is 500 minus the number of hubs, so 494 here. With private routing policies, the cap is 600 VNet address spaces per hub. Alert at 540, the 90% mark Learn warns about.
- **Branches.** 40 branches against a limit of 1,000 VPN connections per hub.
- **Hub capacity.** The default is 2,000 VMs per hub; add routing infrastructure units beyond that.

**What you give up:**

- **The hub is Microsoft's.** You can't place your own VMs or Route Server tricks there. Its address space can't change after creation, and Learn requires /22 for Azure Firewall to scale.
- **Routing intent narrows choices.** You can't keep custom route tables. Only listed NVA vendors, or the listed SaaS firewall, can be the next hop. An SD-WAN NVA and a firewall NVA in the same hub aren't supported together.
- **The default route stays local.** It doesn't cross hubs, so each hub needs its own egress (see [Q105](#sa-m03/h-q105-forced-tunnelling-to-on-premises-through-virtual-wan)).

**How to migrate:**

1. Build the Virtual WAN hub next to the old one in the quietest region, and connect ExpressRoute and the branches.
2. Move spokes in batches. A spoke's VNet connection replaces its old hub peering, so each spoke has a short planned cutover.
3. Handle spokes that sit behind NVAs first (see [Q104](#sa-m03/h-q104-routing-intent-strands-spokes-behind-a-spoke-nva)).
4. Retire the old hub only when its effective routes are empty.

**3. Key trade-offs**

| | Virtual WAN + routing intent | Customer-managed hubs + AVNM |
|---|---|---|
| Team load | Lowest; routes are declared once per hub | Lower than today; you still design inter-hub routing |
| Control | Limited to supported constructs | Full: any NVA, Route Server, custom routing |
| Cost shape | Hourly charge per hub plus routing units, plus a firewall per hub; routing-intent traffic isn't charged hub-router processing | You run the gateways and firewalls; AVNM bills per managed VNet |
| Lock-in and migration | Spoke-by-spoke cutover | Incremental, no re-plumbing |

**What would change my mind:**

- A mandated firewall that isn't on the routing-intent list.
- SD-WAN and a firewall NVA needed in the same hub.
- Heavy BGP customisation.
- A dual-stack IPv6 requirement (check Virtual WAN's current IPv6 support).

Any one of these points to B.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks whether Virtual WAN is cheaper. Is it?
>
> **Quick answer:** Not necessarily on raw meters, because six hubs, their routing units and six firewalls all bill hourly. You're buying back people-time and change risk. Model each region: hub, routing units and data processing, against today's gateways, firewalls and the team's weekly routing hours.

> 🔗 **Go deeper:** [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job) · [Q37. Virtual WAN vs customer-managed hub](#az-interview-tier2/h-q37-what-is-virtual-wan-and-when-would-you-choose-it-over-a-customer-managed-hub-and-spoke) · [Q46. ExpressRoute with Virtual WAN](#az-interview-tier3/h-q46-design-hybrid-connectivity-between-leeds-uk-south-and-west-europe-would-you-use-expressroute-with-virtual-wan)

### Q104. Routing intent strands spokes behind a spoke NVA

> **Scenario.** A telecom operator turns on Virtual WAN routing intent with a private traffic policy so every hub sends east-west traffic through Azure Firewall. Within minutes, eight spokes that relied on static routes to an NVA in a spoke VNet lose connectivity. What is the root cause, and how do you migrate those spokes safely?

#### Architectural answer

**1. Root cause / core challenge**

The eight are **indirect spokes**. They peer with an NVA VNet, not with the hub. The hub reached them through static routes in its `defaultRouteTable` whose next hop was the NVA VNet's **connection**, plus a route on that connection pointing at the NVA's load balancer IP.

Learn lists exactly that construct as unsupported with routing intent. A hub can't enable routing intent while the `defaultRouteTable` has static routes with next hop *Virtual Network Connection*, or while custom route tables exist. The portal greys the option out, and the CLI call fails. So the change removed those routes to pass the prerequisite.

Routing intent then rewrites the `defaultRouteTable`, and the change is irreversible. It installs `_policy_PrivateTraffic` (the RFC 1918 supernets) pointing at the firewall, and removes any static route that exactly matches a supernet. Connections now propagate to the `noneRouteTable`. Nothing tells the hub or the firewall where the indirect spokes' prefixes live, so their traffic dies at the firewall.

How to prove it:

- Run `az network vhub get-effective-routes` against the firewall: the indirect spoke prefixes are missing.
- The Activity Log shows the `hubRouteTables` write just before the outage, and the change record's "before" export shows the deleted routes.

**2. Production architectural fix**

1. **Forward-fix; don't roll back.** Removing routing intent doesn't restore the old tables. Every connection reverts to the default label, and you'd rebuild by hand under pressure. Instead, add the eight spokes' prefixes as **static routes on the NVA VNet's hub connection**, next hop the NVA load balancer IP, with **Propagate static routes** on. Learn says routes defined there "are applied" to the private routing policy's next hop. Traffic then runs firewall → NVA → indirect spoke.
2. **Cover non-RFC 1918 ranges.** Add any non-RFC 1918 indirect ranges to **Private Traffic Prefixes** in every hub with routing intent. They don't propagate between hubs.
3. **Know the side effect.** With static-route propagation, the connection's **Bypass Next Hop IP** setting is ignored and treated as `equals`. Traffic for the NVA VNet's own address space goes straight to the workload after firewall inspection. Only the indirect ranges go through the NVA.
4. **Check the spoke side.** Route tables in the NVA VNet and indirect spokes need *Propagate gateway routes* on. Private Endpoint subnets need the `RouteTableEnabled` network policy to keep paths symmetric.
5. **Choose the long-term shape.**
   - BGP peering from the NVA to the virtual hub router, so the NVA advertises its ranges dynamically.
   - Or, preferably, connect the eight spokes directly to the hub, which ends double inspection. Each spoke counts towards the hub's limit of 600 address spaces.
6. **Roll out the remaining hubs safely.**
   - Export the gateways, connections and route tables first.
   - Run the pre-check below and fix every finding.
   - Rehearse on a staging hub.
   - Change one hub per window, and keep the windows short: inter-hub inspection needs routing intent on all hubs, so traffic stays asymmetric while hubs are mixed.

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

- **Static routes on the connection.** Fast and supported, but each prefix is maintained by hand, and the connection has a single next-hop IP.
- **BGP from the NVA.** Routes stay dynamic, but you take on BGP operations and the hub's limit of 10,000 learned routes.
- **Flattening the spokes.** The cleanest design, with one inspection point, but it means migration work, and the NVA's own functions need a new home.
- **Double inspection** (firewall, then NVA) costs latency and data processing. Time-box it.

#### Follow-up question and quick answer

> **Follow-up:** Could the change team have caught this before production?
>
> **Quick answer:** Yes. The prerequisite failure was the signal: someone deleted routes to make the button work. Make the pre-check a pipeline gate. Diff the effective routes on the firewall before and after in staging, and block any hub where a prefix that was reachable before has no route afterwards.

> 🔗 **Go deeper:** [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job)

### Q105. Forced tunnelling to on-premises through Virtual WAN

> **Scenario.** A public-sector agency must send all internet-bound traffic from Azure back to its on-premises proxy over ExpressRoute. It advertises 0.0.0.0/0 into its Virtual WAN hub, but spokes keep breaking out locally and a regulator's audit is due in three weeks. How do you design forced tunnelling in Virtual WAN correctly?

#### Architectural answer

**1. Root cause / core challenge**

The agency treats Virtual WAN like a VNet gateway, where advertising 0/0 is enough. In a secured Virtual WAN hub, **routing intent** decides internet egress, not BGP. Learn defines two modes:

- **Direct access** (an internet routing policy). Virtual WAN puts a static 0/0 with next hop *Internet* on the firewall. That route has "higher priority than any default route learnt from on-premises", so the firewall inspects the traffic, then sends it out of its own public IP. Spokes look "secured" and still break out locally: exactly the audit finding.
- **Forced tunnel.** This mode needs routing intent with a **private** routing policy and **no** internet policy. Hubs without routing intent, or with an internet policy, can only use direct access.

Two more leaks are common:

- **The default route doesn't cross hubs.** Spokes on a second-region hub with no local ExpressRoute default route never learn the on-premises 0/0.
- **Connections with the flag off.** A spoke connection with *Propagate default route* (*Enable internet security*) set to false keeps its system `0.0.0.0/0 Internet` route. Any explicit egress, such as a NAT gateway or public IP, then leaks (see [Q82](#sa-m02/h-q82-private-subnets-break-a-new-cluster-s-egress) on explicit egress).

How to prove it:

- `az network vhub routing-intent show` reveals an internet policy if one exists.
- The firewall's effective routes show 0/0 with next hop *Internet* (direct access) instead of the ExpressRoute connection.
- Firewall logs show SNAT to its public IP.

**2. Production architectural fix**

1. **Set the mode per hub.** Set the private policy to the hub firewall, remove the internet policy, and add `0.0.0.0/0` to **Additional prefixes** (Private Traffic Prefixes).
2. **Set the connection flags.** Set *Propagate default route* to **true** on every spoke connection. Set it to **false** on the ExpressRoute connection that advertises 0/0. Learn requires this to learn the route correctly and avoid loops.
3. **Advertise exactly 0.0.0.0/0** from on-premises. Advertising 0.0.0.0/1 and 128.0.0.0/1 instead can black-hole the firewall's management traffic.
4. **Give every hub its own source.** Each hub needs a local ExpressRoute connection that learns 0/0.
5. **Decide fail-closed or fail-open.** If on-premises withdraws 0/0, an Azure Firewall with a public IP sends traffic straight to the internet. One with no public IP black-holes it. A regulator usually wants fail-closed, so run the firewall without a public IP and alert when 0/0 is withdrawn. DNAT on the hub firewall isn't supported in this mode anyway.
6. **Set SNAT.** Turn SNAT **off** so the proxy sees the original spoke IPs, which audit attribution needs.
7. **Handle documented exceptions explicitly.**
   - **Windows activation.** It fails when KMS requests arrive from on-premises. Learn's fix is custom routes to the `azkms` endpoints.
   - **Azure PaaS.** Use Private Endpoints, so Azure service traffic doesn't hairpin through the proxy.
   - **Storage known issue.** Traffic from on-premises to a same-region storage account's public IP bypasses the hub firewall, which is one more reason to use Private Endpoints.
   - **Ingress spokes.** Application Gateway may need the default route off; check its routing constraints.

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

- **Latency and capacity.** Every internet call hairpins through ExpressRoute and the proxy, so circuit bandwidth and proxy capacity become your internet capacity.
- **Coupled availability.** With fail-closed, an on-premises outage is also Azure's internet outage. Record it in the risk register.
- **Exceptions weaken "all traffic".** List them for the regulator rather than hiding them.
- **The alternative.** Direct access through Azure Firewall Premium, with TLS inspection and logs streamed to the SIEM, is simpler. Choose it if the regulator accepts "inspected in Azure" as well as "egress on-premises".

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks you to prove no workload can bypass the design, including spokes added next month.
>
> **Quick answer:** Make the evidence continuous:
>
> - Keep routing intent and connection flags in IaC with drift detection.
> - Audit the connection flag with Azure Policy (check the alias), and deny public IPs and NAT gateways in spokes.
> - Run a scheduled job that exports each hub's effective routes.
> - Run a synthetic probe in every spoke that checks its egress IP is the on-premises proxy's.

> 🔗 **Go deeper:** [Forced tunnelling: when the internet must go through Leeds](#az-hub-spoke/h-forced-tunnelling-when-the-internet-must-go-through-leeds) · [Q34. UDRs and forced tunnelling](#az-interview-tier2/h-q34-what-are-user-defined-routes-and-forced-tunnelling-and-what-do-they-break)

> **Coming next:** Q106–Q109 finish this section, then Private Link, Private Endpoints and split-horizon DNS (Q110–Q121).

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
