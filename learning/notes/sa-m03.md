---
title: Module 3 answers · Enterprise Cloud Networking & Hybrid Connectivity (Q101–Q150)
track: Solution Architect Interview Encyclopedia
date: 2026-12-08
summary: Full architectural answers to the Module 3 scenarios on hub-spoke and Virtual WAN, Private Link and DNS, ExpressRoute and VPN, outbound connectivity and SNAT, and UDRs, NVAs and Azure Firewall, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 3 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover hub-spoke topology and Azure Virtual WAN; Private Link, Private Endpoints and split-horizon DNS; ExpressRoute, BGP and VPN Gateway; outbound connectivity, NAT Gateway and SNAT exhaustion; and UDRs, NVAs and Azure Firewall.

**All 50 answers are here: Q101–Q150.** The titles are also listed in [Index Part 1](#sa-index-1/h-module-3-enterprise-cloud-networking-hybrid-connectivity-q101-q150), and the next module continues in [Module 4 answers](#sa-m04). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless) and [Module 2 answers](#sa-m02) (AKS and containers).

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

### Q106. Asymmetric inter-hub inspection across secured hubs

> **Scenario.** An insurer runs secured Virtual WAN hubs in two regions. After a change, cross-region calls between policy and claims services time out at the TCP handshake, while same-region calls work and both firewalls log only half of each flow. What is happening, and how do you make inter-hub inspection symmetric?

#### Architectural answer

**1. Root cause / core challenge**

The fingerprint is asymmetry across two stateful firewalls. Same-region calls cross one firewall both ways, so they work. Cross-region, the SYN and the SYN-ACK take different paths: the firewall that sees the SYN-ACK has no state for it and drops it, and the one that passed the SYN never sees a reply.

Learn is precise about what symmetric looks like. With a private routing policy on **both** hubs, traffic from hub 1's VNets to hub 2's VNets is inspected by **hub 1 and hub 2** firewalls, in both directions. Learn also states that routing intent is the only way to inspect inter-hub traffic in Virtual WAN, and that it must be enabled **on all hubs** "to ensure traffic is routed symmetrically". So the change almost always broke that rule in one of three ways:

- **Routing intent was removed or recreated on one hub.** A rollback, or a Firewall Manager edit that left **Inter-hub** set to Disabled.
- **The private prefixes differ between hubs.** The claims VNets use a non-RFC 1918 range that was added to **Private Traffic Prefixes** on only one hub. Learn warns that these prefixes don't propagate between hubs.
- **A spoke route table overrides the hub**, with *Propagate gateway routes* off or a UDR naming one firewall's IP.

How to prove it:

- Run `az network vhub routing-intent show` on both hubs, and diff the policies and prefixes.
- Read `az network vhub get-effective-routes` for each firewall. The remote region's prefixes should point at the remote hub.
- VNet flow logs on the policy spoke show the SYN leaving and nothing coming back.
- Firewall logs mislead here: Azure Firewall doesn't log SYNs on ports 80, 443 and 1433 until application data flows. Look for flows only one firewall saw:

```kusto
// Shape only — check the current docs. Ranges are illustrative.
AZFWNetworkRule
| where TimeGenerated > ago(1h)
| where SourceIp startswith "10.10." and DestinationIp startswith "10.20."
| summarize fws = dcount(_ResourceId) by SourceIp, DestinationIp, DestinationPort
| where fws < 2
```

**2. Production architectural fix**

1. **Fix forward, hub by hub.** Restore the private routing policy on the hub that lost it. In Firewall Manager, set **Inter-hub** to Enabled. Don't remove routing intent from the healthy hub to "match": that resets every connection to the default label (see [Q104](#sa-m03/h-q104-routing-intent-strands-spokes-behind-a-spoke-nva)).
2. **Make the prefix lists identical.** Put the same Additional prefixes on every hub. If you add non-RFC 1918 ranges, check SNAT: Azure Firewall SNATs destinations outside RFC 1918 and RFC 6598 unless you configure its private ranges.
3. **Write rules for double inspection.** Both firewalls evaluate every cross-region flow, so both need the allow rule. Put cross-region rules in a parent Firewall Policy that the regional child policies inherit (parent and child must share a region, but a policy can serve firewalls anywhere). Otherwise the second outage is a symmetric path that hub 2 denies.
4. **Fix the spoke side.** Turn *Propagate gateway routes* on in spoke route tables, and remove UDRs that name a firewall IP. Set `RouteTableEnabled` on Private Endpoint subnets. Learn documents on-premises-to-Private-Endpoint asymmetry under routing intent without it.
5. **Add guardrails.**
   - Deploy every hub from one IaC module with one shared prefix list, and diff routing intent across hubs before and after each change.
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

- **Double inspection costs money and latency.** Both firewalls charge data processing on cross-region flows, and every flow crosses two firewalls.
- **SNAT at the source firewall** forces replies back through it and hides asymmetry, but the destination loses the caller's IP. A temporary patch only.
- **One parent policy** is simpler, but a bad push reaches every region at once, so stage it.
- **Customer-managed hubs** let you inspect once with your own UDRs. You trade back the routing toil that Virtual WAN removed (see [Q103](#sa-m03/h-q103-customer-managed-hubs-or-virtual-wan-at-120-spokes)).

#### Follow-up question and quick answer

> **Follow-up:** Finance asks you to inspect inter-hub traffic once, not twice. Can you?
>
> **Quick answer:** Not with Virtual WAN routing intent: Learn's flow table shows inter-hub VNet traffic crossing both hubs' firewalls. A broad allow in the parent policy makes the second pass easy to operate, but it is still processed and billed. If the bill matters more, co-locate the chattiest services in one region, or move to customer-managed hubs.

> 🔗 **Go deeper:** [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop)

### Q107. Three overlapping studio VNets in six weeks

> **Scenario.** A gaming company buys three studios whose Azure VNets all use 10.0.0.0/16, overlapping each other and HQ. The board wants shared build pipelines and player-data services connected in six weeks. Do you re-IP, NAT at the edge, or expose services through Private Link, and why?

#### Architectural answer

**1. Root cause / core challenge**

Routing chooses a path by destination prefix. When four networks all claim 10.0.0.0/16, no router can choose. Azure enforces this:

- **Peering** refuses overlapping address spaces.
- **A Virtual WAN hub** has the same problem: it can't choose between identical prefixes.
- **An AVNM mesh** removes the overlapping range from the connected group, so traffic to it is dropped.

So "connect the networks" is impossible without re-IP or translation.

The real question is narrower: **which flows does the board actually need?** "Shared build pipelines and player-data services" means a handful of services, not a full mesh. Prove it before you choose:

- Run VNet flow logs and a dependency map for two weeks.
- List the service endpoints each studio must call, and which side starts each connection.
- Use Resource Graph to count used IPs per studio VNet. A /16 often holds a few hundred NICs, which tells you how big the re-IP job really is.

**2. Production architectural fix**

I'd run **two tracks**: Private Link now, and re-IP as the destination.

1. **Weeks 1–6: publish services, don't join networks.**
   - **HQ's player-data APIs.** Put each API behind an internal Standard Load Balancer and front it with a **Private Link service**. Each studio creates a **private endpoint** inside its own overlapping 10.0.0.0/16. The service does destination-side NAT from a NAT subnet in HQ's VNet, so the overlap doesn't matter. HQ sees the NAT IPs as the source.
   - **Studios in their own tenants.** That's fine. Set the service's visibility to *Restricted by subscription*, and put the studios' subscriptions on the auto-approval list.
   - **HQ's PaaS services.** Studios reach the artefact feed, container registry and storage through their own private endpoints to those services.
2. **Make the pipelines pull.** CI agents in each studio poll the HQ build controller through a private endpoint, so every connection is studio-initiated. That suits Private Link, which only carries connections started by the consumer.
3. **Give every endpoint a stable name.** Create a private DNS zone in each studio, such as `playerdata.hq.internal`, pointing at that studio's endpoint IP. Code uses one name everywhere.
4. **Use NAT only for flows Private Link can't carry.** For example, HQ tooling that must start connections to many studio hosts.
   - VPN Gateway NAT works only on IPsec cross-premises connections, on VpnGw2–5 and the AZ SKUs, and not on VNet-to-VNet.
   - The other choice is an NVA pair doing static 1:1 NAT in a transit VNet.
   - Either way, keep it small, documented and temporary.
5. **Months 2–9: re-IP each studio.** Allocate non-overlapping ranges from **AVNM IPAM** pools, which prevent overlapping CIDRs. Build new VNets in those ranges and move workloads wave by wave. Then connect each one as a normal spoke and retire the Private Link plumbing it no longer needs.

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
| Private Link | Ships in weeks, works across tenants, no routing change | TCP/UDP and IPv4 only, one service per load balancer frontend, a \~5-minute idle timeout, and the caller's IP is hidden unless you parse Proxy Protocol v2 |
| NAT at the edge | Handles flows started from either side | Appliances to run, double-NAT logs, and breaks apps that embed IPs |
| Re-IP | The only clean end state, and it unlocks hub-spoke | Months of migration, and it needs downtime per workload |

Choose a big-bang re-IP only if a studio is small: tens of VMs and no AKS.

#### Follow-up question and quick answer

> **Follow-up:** One studio's build farm needs HQ to start SSH sessions to 300 agents. Private Link can't do that. What now?
>
> **Quick answer:** Re-IP that build farm first. Build a new, small agent VNet from an IPAM pool and peer it to the hub. Peering checks the whole VNet's address space, so a new VNet is cleaner than adding a range to the old one. Leave the rest of the studio on Private Link until its own wave.

> 🔗 **Go deeper:** [CIDR planning and IPAM: the decision you can't undo](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo) · [Friday, 09:40: the overlap with Leeds](#az-hub-spoke/h-friday-09-40-the-overlap-with-leeds) · [Q50. Overlapping AKS spokes](#az-interview-tier3/h-q50-aethercorp-s-aks-spokes-have-run-out-of-ip-addresses-and-the-ranges-overlap-with-leeds-recover-without-a-rebuild-weekend)

### Q108. Guardrails against hub bypass for 25 teams

> **Scenario.** A media streaming company finds 14 spoke VNets with their own public IPs and peerings that bypass the hub firewall, created by product teams moving fast. How do you use Azure Policy and Azure Virtual Network Manager to stop hub bypass without becoming the bottleneck for 25 delivery teams?

#### Architectural answer

**1. Root cause / core challenge**

The teams didn't attack the design; nothing expressed it. They had Network Contributor on their subscriptions, and the "hub contract" lived in a wiki. A public IP is the fastest way to egress, and a direct peering is the fastest way to reach another team. So the platform made the insecure path the easy one. Ticket-driven central control would only push teams further round it.

Measure the drift before you act:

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
- Effective routes on a sample NIC in each spoke. The 0/0 route should point at the firewall, not *Internet*.
- VNet flow logs to find which bypass paths actually carry traffic.

**2. Production architectural fix**

1. **Contain without causing an outage.** Classify each bypass as either *replace with the hub path* or *approved exception*. Delete nothing that carries traffic until its replacement is proven. [Q101](#sa-m03/h-q101-deleted-spoke-peering-breaks-30-services) shows what happens otherwise.
2. **Add Azure Policy guardrails at the Corp landing-zone management group.** Run them in audit for two weeks, then switch to deny.
   - Deny `Microsoft.Network/publicIPAddresses` with *Not allowed resource types*.
   - Deny NICs with public IPs using the built-in definition.
   - Deny peerings whose remote VNet isn't the hub, with a custom definition on the peering's `remoteVirtualNetwork.id`. Confirm the alias with `az provider show --expand resourceTypes/aliases` first.
   - Write a non-compliance message that links to the paved road.
3. **Make AVNM the connectivity engine.**
   - **Network groups fill themselves.** A policy with the `addToNetworkGroup` effect (mode `Microsoft.Network.Data`) adds any VNet tagged `connectivity=corp`.
   - **Hub-and-spoke with Enforce peering.** Peerings then can't be deleted or changed outside AVNM. Turn on *delete existing peerings* only after step 1, because it removes every peering that doesn't match the configuration.
   - **UDR management** writes 0/0 and spoke-range routes to the firewall into every member.
4. **Use security admin rules sparingly.** They're evaluated before NSGs.
   - Use **Deny** for organisation-wide must-haves, such as inbound high-risk ports from the internet.
   - Use **Allow** wherever teams should decide, because Allow hands the decision to their NSGs.
   - Know the limits. They don't apply to subnets holding Azure Firewall, gateways or Bastion. By default, they skip VNets that contain SQL Managed Instance or Databricks. And you can deploy only one security admin configuration per region, so use rule collections.
5. **Don't be the bottleneck.**
   - **Self-service VNets.** Subscription vending creates the VNet from an IPAM pool with the tag, so within minutes it's peered, routed and protected, with no ticket.
   - **Delegated firewall rules.** Teams own a rule collection group in a child Firewall Policy, and the platform owns the parent.
   - **Expiring exceptions.** Exceptions are policy exemptions with an owner and an `expiresOn` date.
6. **Roll out safely.** AVNM deployments are per region and eventually consistent. Policy-driven membership can be sliced with a `location in [...]` condition. Go one region at a time.

**3. Key trade-offs**

| Control | Strength | Cost |
|---|---|---|
| Policy deny | Stops drift at creation time | Breaks legitimate patterns unless exemptions are quick |
| AVNM enforced peering | Topology is declarative and self-healing | AVNM is billed per managed VNet, and changes propagate with a short delay |
| Security admin Deny | Teams can't override it | Easy to over-use; every Deny is a central decision |
| Self-service vending | Removes the reason to bypass | You must build and run the platform product |

#### Follow-up question and quick answer

> **Follow-up:** The live-video ingest team says it genuinely needs a public endpoint, and the firewall hop adds latency. Do you exempt them?
>
> **Quick answer:** Don't exempt them. Give the pattern a home instead. Create an Online landing-zone management group where policy allows ingress through Front Door or Application Gateway with WAF, or a Standard public load balancer with DDoS protection. Egress and east-west traffic still go through the hub. An exemption is for a one-off; a recurring need deserves an architecture.

> 🔗 **Go deeper:** [Initiatives, assignments, parameters and exemptions](#az-governance-policy/h-initiatives-assignments-parameters-and-exemptions) · [Guardrails checklist](#az-hub-spoke/h-guardrails-checklist) · [Q24. Initiatives, exclusions and exemptions](#az-interview-tier2/h-q24-what-are-policy-initiatives-exclusions-and-exemptions-and-how-do-you-manage-exceptions)

### Q109. Single-region hub becomes a three-region outage

> **Scenario.** A global ticketing marketplace runs one hub in a single region holding Azure Firewall, gateways and DNS for workloads in three regions. A regional incident took all three regions offline for 90 minutes. How do you redesign the hub topology, and how much extra cost do you accept for it?

#### Architectural answer

**1. Root cause / core challenge**

The workloads were multi-region, but the network was not. Every region shared fate with the hub region through three dependencies:

- **Egress and east-west traffic.** Spoke UDRs sent 0/0 over global peering to one firewall IP.
- **Hybrid connectivity.** The only ExpressRoute gateway lived in the hub region.
- **DNS.** Every VNet's custom DNS servers pointed at a resolver or firewall DNS proxy in that region.

DNS is the quiet killer: even same-region calls fail when nothing resolves. Azure Firewall's own FAQ says global peering to a central firewall "isn't recommended", for performance reasons, and advises one firewall per region. Resilience is the stronger reason.

Map the hidden cross-region dependencies:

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

Then compare each DNS server and next-hop IP against the hub's address range. Any spoke outside the hub region that points into it is a cross-region dependency.

**2. Production architectural fix**

1. **This week: give DNS a fallback.** Deploy an Azure DNS Private Resolver inbound endpoint in a second region, in a VNet linked to the same private DNS zones. Add its IP as the second DNS server on every VNet. That's cheap, and it removes the widest blast radius first.
2. **Build one hub per region.** Use customer-managed hubs or secured Virtual WAN hubs; the topology choice is [Q103](#sa-m03/h-q103-customer-managed-hubs-or-virtual-wan-at-120-spokes). Each regional hub gets:
   - **Azure Firewall.** New deployments are zone-redundant by default in regions that support zones.
   - **A zone-redundant ExpressRoute gateway**, as Learn recommends.
   - **Its own DNS Private Resolver.** A resolver can only reference a VNet in its own region.

   Spokes peer only to their local hub. Inter-region traffic runs hub to hub.
3. **Make hybrid connectivity maximally resilient.** Connect each regional gateway to two circuits in different peering locations. That is Learn's *maximum resiliency* design. Use BGP preferences so on-premises reaches each region through its local gateway. Learn advises against site-to-site VPN as the backup for bandwidth-heavy or mission-critical traffic.
4. **Keep DNS records global and resolution local.**
   - A private DNS zone is a global resource. Link each `privatelink.*` zone to every regional hub VNet, so every resolver returns the same answers.
   - Each region's spokes use their local inbound endpoint first.
   - On-premises conditional forwarders list inbound endpoints in two regions.
5. **Use one Firewall Policy hierarchy.** A parent policy holds global rules, and regional children add local ones. If the policy's region fails, Learn says the linked firewalls keep running; you just can't edit the policy until it recovers.
6. **Prove it.** Run a game day per region: isolate one hub's test spokes and check that the other two regions keep serving, resolving and reaching on-premises.

**How much extra cost to accept?** Compare the incremental fixed cost with the expected cost of outages. Don't guess at prices.

- **Extra fixed cost** = 2 × (firewall deployment-hours + ExpressRoute gateway + resolver endpoints + Virtual WAN hub fees, if used) per month, plus the extra circuit or connections.
- **Savings** = global peering and inter-region transfer you no longer pay, because traffic stops hairpinning to the hub region. Firewall data processing stays roughly flat, because the same bytes are split across three firewalls.
- **Expected outage cost** = incident frequency × duration × revenue per minute. As an illustration, if one 90-minute incident a year costs more than the extra fixed cost, the case is made. For a marketplace during on-sales, it usually is.

**3. Key trade-offs**

- **Three times the platform to run.** You need IaC per region and policy parity checks.
- **Rule consistency becomes a risk.** The policy hierarchy reduces it, but a bad parent push now reaches every region.
- **Tiering is a valid compromise.** A small region can lean on a neighbour's hub with a documented, tested fallback. Accept that only where its RTO allows it.
- **Routing grows.** Per-region hubs mean more inter-hub routes to own, which is one more argument for Virtual WAN at scale.

#### Follow-up question and quick answer

> **Follow-up:** The CFO offers budget for two regional hubs, not three. Which region goes without?
>
> **Quick answer:** The one with the least revenue at risk and the lowest latency to a neighbour. Its spokes use the neighbour's hub, with routes, DNS and ExpressRoute connections pre-built to the other hub. Test the failover quarterly, and record the accepted RTO in the risk register.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Failure domains: what exactly are you protecting against?](#sd-multi-region/h-failure-domains-what-exactly-are-you-protecting-against) · [Q46. ExpressRoute with Virtual WAN](#az-interview-tier3/h-q46-design-hybrid-connectivity-between-leeds-uk-south-and-west-europe-would-you-use-expressroute-with-virtual-wan)

## Private Link, Private Endpoints and split-horizon DNS (Q110–Q121)

### Q110. On-premises 403s after storage goes private

> **Scenario.** An insurer adds a private endpoint to the storage account that receives 2 TB of nightly claims files and disables public access. Azure VMs upload fine, but on-premises uploaders now fail with 403s because they still resolve the public IP. What is the root cause, and how do you fix resolution end to end?

#### Architectural answer

**1. Root cause / core challenge**

The network path exists; the name doesn't lead to it. Creating the private endpoint changed public DNS:

1. `claimsdrop.blob.core.windows.net` now CNAMEs to `claimsdrop.privatelink.blob.core.windows.net`.
2. Learn says that, resolved from outside the VNet, that name resolves on to the **public** endpoint.
3. Only a VNet linked to the `privatelink.blob.core.windows.net` zone, querying Azure DNS, gets the private endpoint's A record.

Azure VMs use Azure DNS with the zone linked, so they work. On-premises DNS forwards to internet resolvers and gets the public IP, and the storage firewall, with public access disabled, answers 403.

How to prove it:

- Run `nslookup` from an on-premises uploader. It shows the `privatelink` CNAME, then a public A record. The same lookup from an Azure VM returns 10.x.
- Check the storage logs for 403s from public caller IPs:

```kusto
StorageBlobLogs
| where TimeGenerated > ago(1d) and StatusCode == 403
| summarize n = count() by CallerIpAddress, StatusText, OperationName
```

**2. Production architectural fix**

1. **Tonight's 2 TB.** If ExpressRoute already carries the endpoint subnet's prefix, add a hosts-file entry on the few uploader servers that maps the account's FQDN to the private endpoint IP. TLS still works, because the name is unchanged. Remove it once step 3 is live. Re-enabling public access with IP rules undoes the security change; time-box it if you must.
2. **Add a resolver to the hub.** Deploy an Azure DNS Private Resolver with an **inbound endpoint** in a dedicated subnet (/28 to /24, delegated to `Microsoft.Network/dnsResolvers`), and give it a static IP. Link `privatelink.blob.core.windows.net` to the hub VNet. Learn says queries for private endpoints "must originate from the virtual network that is linked to the private DNS zone".
3. **Point on-premises DNS at Azure.** Create a conditional forwarder for **`blob.core.windows.net`**, not the `privatelink` zone; Learn is explicit about this. Point it at the inbound endpoint IPs, one per region if you have two hubs. Storage accounts without private endpoints still resolve to their public IPs through Azure DNS.
4. **Check the data path, not just DNS.**
   - ExpressRoute private peering must advertise the private endpoint subnet's prefix to on-premises.
   - On-premises firewalls must allow TCP 443 to the endpoint IP, and TCP/UDP 53 to the inbound endpoint.
   - Behind Virtual WAN routing intent, set `RouteTableEnabled` on the endpoint subnet for symmetry.
5. **Size the pipe.** 2 TB in an 8-hour window is 2 × 10¹² × 8 ÷ 28,800 s ≈ 0.56 Gbps sustained, now over ExpressRoute rather than the internet. Check circuit and gateway headroom. FastPath for private endpoints is limited GA and only on ExpressRoute Direct, so plan on the gateway staying in the path.
6. **Guardrails.**
   - Create the endpoint and DNS, prove resolution from every client population, and only then disable public access.
   - Run a scheduled on-premises probe that alerts if the name resolves to a public IP.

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

- **Forwarding all of `blob.core.windows.net` to Azure** makes Azure DNS the resolver of record for every blob name on-premises. That's correct, but it adds a dependency on the resolver and on ExpressRoute.
- **Hosts files** are fast but break silently if the endpoint IP changes; a bridge only.
- **The resolver is billed** per endpoint (check the pricing page), but it replaces DNS forwarder VMs you would otherwise patch.
- **The dependency on hybrid connectivity is real.** An ExpressRoute outage now stops uploads instead of degrading them. Pair this with circuit resilience (see [Q109](#sa-m03/h-q109-single-region-hub-becomes-a-three-region-outage)).

#### Follow-up question and quick answer

> **Follow-up:** Another team asks you to forward `privatelink.blob.core.windows.net` on-premises instead, "to keep it narrow". Why not?
>
> **Quick answer:** Clients query the public name, so that query goes to internet DNS. The upstream resolver usually follows the CNAME itself and returns the public answer in one response, so the `privatelink` forwarder may never be consulted; it depends on how your DNS server chases CNAMEs. Learn requires the forwarder on the public zone, so the whole chain is resolved inside Azure, where the private zone is visible.

> 🔗 **Go deeper:** [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Q21. DNS Private Resolver and hybrid DNS](#az-interview-tier2/h-q21-what-does-azure-dns-private-resolver-do-and-how-do-you-design-hybrid-dns-with-on-premises)

### Q111. One hub zone breaks 40 partner storage accounts

> **Scenario.** A retail platform team creates a privatelink.blob.core.windows.net private DNS zone in the hub for one new storage account. The next night, backups to 40 partner-owned storage accounts without private endpoints fail with name-resolution errors. Why did one zone break unrelated accounts, and what are your options?

#### Architectural answer

**1. Root cause / core challenge**

The partner accounts aren't unrelated: they share a namespace with yours. "Without private endpoints" really means without private endpoints *in your network*. Each partner has private endpoints in its own VNets, and Azure publishes that in public DNS. Once an account has a private endpoint connection anywhere, its public name gets a CNAME into the privatelink subdomain:

`partner01.blob.core.windows.net` → `partner01.privatelink.blob.core.windows.net` → public blob front end

Until last night, your resolvers followed that chain to a public IP. Now the hub VNet, where your resolver sends every query to 168.63.129.16, is linked to a private zone with exactly that name. Azure DNS answers from the linked zone, finds no `partner01` record and returns NXDOMAIN. Learn warns about exactly this: a network that uses a private zone for a resource type can resolve public resources only if they have no private endpoint connections.

How to prove it:

- From a backup VM, `nslookup partner01.blob.core.windows.net` shows the privatelink alias and then "Non-existent domain". From a laptop on the internet, the same name resolves to a public IP.
- A partner account with no private endpoint anywhere still resolves. That's your control sample.
- The Activity Log shows the `privateDnsZones/write` and `virtualNetworkLinks/write` on the hub a few hours before the backup window.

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

1. **Mitigate tonight without deleting the zone.** Deleting it breaks the new account and solves nothing. Instead, turn on **Enable fallback to internet** on the hub's virtual network link. That sets `resolutionPolicy` to `NxDomainRedirect`. When the private zone returns NXDOMAIN, Azure's recursive resolver retries the query with the public name and returns the public answer. It's available from API version 2024-06-01, only on zones for Private Link resources, and the only values are `Default` and `NxDomainRedirect`.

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

2. **Re-run the backups.** Check that partner names now resolve to public IPs, and flush any custom forwarder still caching the negative answer.
3. **Choose the long-term option per partner.**
   - **Fallback on every privatelink link (the default).** It scales to any number of partners with no per-partner work.
   - **Private endpoints from your VNet to the partner's account.** The partner approves the connection, backup traffic stays private and the partner can disable public access. Use this for sensitive data. It costs IPs and an exemption from your cross-tenant private endpoint policy (see [Q114](#sa-m03/h-q114-exfiltration-through-the-storage-service-tag)).
   - **Manual A records holding partner public IPs.** Learn advises against this: nothing updates the record when the public IP changes.
   - **Per-FQDN forwarding rules** to a resolver that can't see the zone. They work, but the list is hand-kept and every new partner is another outage.
   - **Unlinking the zone from the hub** would cut every spoke off from your own private endpoints.
4. **Guardrails.**
   - Make `NxDomainRedirect` the default in the platform module that creates privatelink zones.
   - Report any link still set to `Default` with the Resource Graph query Learn publishes for `properties.resolutionPolicy`.
   - Allow privatelink zones only through the platform pipeline (see [Q112](#sa-m03/h-q112-per-spoke-sql-zones-and-stale-failover-answers)).
   - Run a canary that resolves one known private-endpoint-backed external name every few minutes from each region and alerts on NXDOMAIN.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Fallback to internet | One setting, fixes every partner | A missing record for *your own* account now resolves publicly instead of failing loudly |
| Private endpoint to the partner | Private path, partner can close public access | Partner coordination, IPs, a policy exemption |
| Manual public A records | Works today | Silent breakage when the IP changes |
| Forwarding rules per FQDN | Precise | A hand-kept list, so the next partner breaks again |

#### Follow-up question and quick answer

> **Follow-up:** Security worries that fallback hides missing private endpoint records for your own accounts. How do you keep that visible?
>
> **Quick answer:** Disable public network access on your own accounts, so a missing record fails closed with a 403 instead of quietly going public. Then add two checks: a compliance report on the `DeployIfNotExists` zone-group policy, and a canary that requires your own account names to resolve to private IPs.

> 🔗 **Go deeper:** [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) · [Private DNS zones, VNet links and 168.63.129.16](#az-private-endpoints-dns/h-private-dns-zones-vnet-links-and-168-63-129-16)

### Q112. Per-spoke SQL zones and stale failover answers

> **Scenario.** In a bank's landing zone, each spoke team created its own privatelink.database.windows.net zone. Now the same SQL server resolves to different IPs depending on the caller, and on-premises reporting jobs hit a stale address after a failover. How do you centralise private DNS and keep it correct at scale?

#### Architectural answer

**1. Root cause / core challenge**

A private DNS zone answers only for the VNets linked to it. Ten zones with the same name are ten separate truths, and a caller gets whichever one its VNet, or its forwarder's VNet, is linked to:

- Spoke A's zone holds the record its own private endpoint wrote.
- Spoke B made a second private endpoint to the same server, so its zone holds a different IP. Both work, so nobody noticed.
- The hub zone, which on-premises forwarders reach, holds a **hand-made A record** that nothing ties to an endpoint's lifecycle.

Failover exposes this. The listener `<fog-name>.database.windows.net` is a CNAME to the current primary, with a 30-second TTL, repointed after a geo-failover. The chain then runs through the **secondary** server's `privatelink.database.windows.net` record. In the hub zone, someone typed that record by hand months ago, and its private endpoint has since been recreated with a new IP. On-premises jobs follow the chain correctly into a wrong answer.

How to prove it:

- From an on-premises host, run `nslookup` on the listener before and after a test failover, and compare the final A record with the private endpoint's NIC IP.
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

1. **Mitigate.** Correct the secondary server's record in the zone that on-premises reaches, then flush the on-premises DNS caches. Test-fail over in a window and check every reporting host.
2. **One zone per privatelink name.** Host each zone once in the connectivity subscription and link it to the hub VNets that hold your DNS Private Resolver inbound endpoints. Spokes use the resolver as their DNS server, so they need no links of their own.
3. **Let policy write the records.** Assign the ALZ initiative *Configure Azure PaaS services to use private DNS zones* (or the `DeployIfNotExists` definitions it contains). It adds a `privateDnsZoneGroup` to each private endpoint that points at the central zone. Records then follow the endpoint's lifecycle: they're created with it and removed with it. Give the assignment's managed identity **Private DNS Zone Contributor** on the zones' resource group, because the endpoints live in other subscriptions.
4. **Stop new copies.** Add a `Deny` policy on `Microsoft.Network/privateDnsZones` whose name contains `privatelink.`, scoped to the landing-zone management groups. Teams set *Integrate with private DNS zone* to **No**, and policy does the rest.
5. **Migrate spoke by spoke.** Point the spoke's DNS at the resolver inbound IPs. Run a remediation task so existing endpoints get central zone groups. Diff the zones, then delete the spoke zone and any duplicate endpoints to the same server.
6. **Make failover groups first-class.** Follow Learn: create a private endpoint for the primary server and one for the secondary in their own regions, with non-overlapping address spaces, and register both in the **same** zone. Each server name has exactly one record. Reach the other region over your hub-to-hub path.
7. **Fix the on-premises side.** Conditional forwarders for `database.windows.net` should target resolver inbound endpoints, ideally in both regions. Never keep a static on-premises copy of a privatelink zone. Check that on-premises resolvers and long-running clients respect short TTLs: some runtimes cache DNS for longer than 30 seconds by default, so check yours.
8. **Guardrails.** Run a quarterly failover drill with a scripted on-premises `nslookup`, and alert on any privatelink record set not created by a zone group.

**3. Key trade-offs**

- **Central zones with DINE** give one truth and automatic clean-up, at the cost of a platform dependency and a few minutes' remediation lag per new endpoint.
- **Teams lose self-service DNS.** Give them a request path for edge cases.
- **One zone means one answer per name.** Different IPs per region for the same server need per-region DNS views and manual record maintenance. Take that on only if latency demands it.
- **The deny policy** breaks vendor templates that create their own zones. Use time-boxed exemptions.

#### Follow-up question and quick answer

> **Follow-up:** Two subscriptions sit in a different Entra tenant after an acquisition. Can they use your central zones?
>
> **Quick answer:** Not through the zone group policy, which works within your tenant's management groups. Have their spokes use your resolver as their DNS server, so they read your central zones. Then write their records with a pipeline identity that has Private DNS Zone Contributor on the zones, until the tenants are merged.

> 🔗 **Go deeper:** [Centralised zones, and Azure Policy to fill them](#az-private-endpoints-dns/h-centralised-zones-and-azure-policy-to-fill-them) · [Azure Policy: deployIfNotExists for zone groups](#az-private-endpoints-dns/h-azure-policy-deployifnotexists-for-zone-groups) · [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders)

### Q113. Proving SQL private endpoint traffic crosses the firewall

> **Scenario.** A healthcare scheduling SaaS must prove to an auditor that all traffic to its Azure SQL private endpoint passes through the hub firewall. The spoke already has a 0.0.0.0/0 route to the firewall, yet firewall logs show no SQL traffic at all. Why, and exactly what do you change?

#### Architectural answer

**1. Root cause / core challenge**

Longest prefix match. A private endpoint injects a **/32 system route** for its IP into its VNet. In practice you also see it in directly peered VNets such as the hub. A `/32` beats `0.0.0.0/0` every time, so app traffic goes straight to the endpoint and the firewall never sees it. Learn is explicit: a default route won't override private endpoint routes. To override one, a UDR must be **no broader than the address space of the VNet that holds the endpoint**, and private endpoint network policies for route tables must be enabled on the endpoint's subnet. The default is `Disabled`.

There's a second trap once you fix the route. A private endpoint ignores UDRs on its reply. Without SNAT on the firewall, the reply goes straight back to the client, and the firewall sees only half of each flow.

How to prove it:

- `az network nic show-effective-route-table` on an app VM shows a `/32` for the endpoint IP next to the `0.0.0.0/0` UDR.
- `az network watcher show-next-hop` to the endpoint IP doesn't return the firewall.
- The subnet's `privateEndpointNetworkPolicies` is `Disabled`.

**2. Production architectural fix**

1. **Separate the endpoints.** Put private endpoints in their own subnet, for example `10.20.4.0/24`, not in the app subnet. One route then covers every endpoint and you stay well under the 400-routes-per-table limit. A dedicated private endpoint VNet behind the hub is the most scalable version.
2. **Enable network policies** on that subnet with `privateEndpointNetworkPolicies = RouteTableEnabled`, or `Enabled` if you also want NSGs. Use Bicep or PowerShell for this, because the CLI flag can only switch both policies on or off together.
3. **Add a specific route on the app subnet:** `10.20.4.0/24` → *Virtual appliance* → the firewall's private IP. Add the same route on the **GatewaySubnet** route table, so on-premises callers are inspected too.
4. **Keep the flow symmetric.**
   - **Application rule (MSSQL, FQDN).** Azure Firewall always SNATs application rules, which is the option Learn prefers. SQL FQDN filtering works only with the **Proxy** connection policy on port 1433.
   - **Network rule.** If you keep Redirect, use a network rule to the endpoint IP and allow TCP 1433–65535, because Redirect through a private endpoint uses that range. Then set the policy's SNAT private ranges to `255.255.255.255/32` (always SNAT). That setting affects *every* network rule, so check what else changes.
5. **Verify:** `show-next-hop` now returns `VirtualAppliance` and the firewall IP.
6. **Build the auditor's evidence pack.**
   - Route tables and subnet policy, exported from IaC.
   - Firewall logs showing the allowed flows.
   - **Negative evidence:** SQL Auditing `client_ip` and VNet flow logs on the endpoint subnet show *only* AzureFirewallSubnet addresses as sources.

```kusto
// Shape only — check the current docs for resource-specific table columns
AZFWNetworkRule
| where TimeGenerated > ago(30d)
| where DestinationIp == "10.20.4.5" and DestinationPort between (1433 .. 65535)
| summarize flows = count(), first = min(TimeGenerated), last = max(TimeGenerated)
    by SourceIp, Action
| order by flows desc
```

7. **Guardrails.**
   - Use Azure Policy to deny private endpoint subnets whose `privateEndpointNetworkPolicies` is `Disabled`.
   - Generate the routes centrally with AVNM UDR management, as in [Q101](#sa-m03/h-q101-deleted-spoke-peering-breaks-30-services).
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
| Application rule with Proxy | FQDN filtering, automatic SNAT | Proxy adds latency and gateway dependency; Learn recommends Redirect for production |
| Network rule with Redirect and SNAT | Best SQL performance | IP-based rules, a wide port range, and "always SNAT" applies to all network rules |
| SNAT at all | Symmetric flows the firewall can track | SQL sees the firewall IP, so per-client attribution needs firewall logs |
| Inspection at all | Audit evidence, IDPS on Premium | Firewall data-processing charges and an extra hop on every query |

#### Follow-up question and quick answer

> **Follow-up:** Could you meet the requirement with NSGs on the private endpoint and skip the firewall?
>
> **Quick answer:** NSGs (with `NetworkSecurityGroupEnabled`) give you L4 allow and deny, plus flow logs. That proves *who may connect*, not that traffic was *inspected*. If the control says "passes through the firewall", you need the route. Use NSGs as defence in depth on the endpoint subnet alongside it.

> 🔗 **Go deeper:** [Private endpoint network policies: NSGs and UDRs](#az-private-endpoints-dns/h-private-endpoint-network-policies-nsgs-and-udrs) · [How a packet really flows](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop)

### Q114. Exfiltration through the Storage service tag

> **Scenario.** A penetration tester copies 5 GB from a locked-down spoke at a building society to a storage account in an external tenant. NSGs allow outbound only to the Storage service tag, and every internal account uses private endpoints. How did the data leave, and how do you close the path?

#### Architectural answer

**1. Root cause / core challenge**

A service tag is a list of IP prefixes, not a list of *your* accounts. `Storage` covers the front ends of every storage account in Azure, whatever the tenant. The tester created an account in their own tenant, got a SAS for it, and ran `azcopy` to it on 443. The NSG saw an allowed destination. Learn says it plainly: a service tag restricts traffic to Storage regions, but still allows any account in them.

The rule was also pointless. Internal accounts sit behind private endpoints, so that traffic goes to private IPs in the `VirtualNetwork` tag, not to `Storage`. One of two routing facts then let the bytes out:

- **No UDR**, or default outbound, so traffic left directly.
- **A `Microsoft.Storage` service endpoint on the subnet.** Service endpoint routes override UDRs and BGP routes for the service's prefixes, so even a `0.0.0.0/0` to the firewall is bypassed.

How to prove it:

- Effective routes on the VM show Storage prefixes with next hop `VirtualNetworkServiceEndpoint` or `Internet`.
- VNet flow logs or Traffic Analytics show about 5 GB to a Storage IP that isn't one of your private endpoints.
- The firewall logs show nothing, which confirms the bypass.

**2. Production architectural fix**

1. **Contain.** Remove the outbound `Storage` allow rule and deny `Internet` explicitly. First check 14 days of flow logs for legitimate public-storage callers. Typical ones are VM extension downloads, diagnostics or a partner drop.
2. **Make Private Link the only route to Storage.** Workload subnets need only `VirtualNetwork` on 443 to the private endpoint subnet. Remove `Microsoft.Storage` service endpoints from subnets that don't need them, so the `0.0.0.0/0` UDR to the hub firewall applies again.
3. **Allowlist the public storage you genuinely need.**
   - **Service endpoint policies.** Attach a policy listing the exact account resource IDs, or a subscription or resource group. It is an *allow* list, and it applies globally once attached. It needs the Storage service endpoint on the subnet. It doesn't cover managed storage accounts or managed services deployed into the subnet, and it does nothing for on-premises traffic.
   - **Azure Firewall application rules** with exact FQDNs such as `partnerdrop.blob.core.windows.net`, never `*.blob.core.windows.net`. Standard filters on the TLS SNI. Premium with TLS inspection can filter on the full URL.

```bash
# Shape only — check the current docs
az network service-endpoint policy create -g rg-spoke7 -n sep-spoke7 -l uksouth
az network service-endpoint policy-definition create -g rg-spoke7 \
  --policy-name sep-spoke7 -n allow-approved --service Microsoft.Storage \
  --service-resources /subscriptions/<sub>/resourceGroups/rg-data/providers/Microsoft.Storage/storageAccounts/stapproved01
az network vnet subnet update -g rg-spoke7 --vnet-name vnet-spoke7 -n snet-app \
  --service-endpoints Microsoft.Storage --service-endpoint-policy sep-spoke7
```

4. **Close the next path before the tester finds it.** With Storage blocked, an insider with subnet join rights can create a private endpoint in *your* VNet to *their* account, and then approve it in their own tenant. Assign the CAF deny policy that blocks private endpoints whose target is outside the endpoint's subscription, at the top management group, with exemptions. Add its mirror image: deny approval of connections *to* your services from endpoints in other subscriptions.
5. **Guardrails.**
   - Deny NSG rules that allow outbound to `Storage`, `Sql` or `AzureCloud` in workload landing zones, using Azure Policy on `securityRules`.
   - Track SAS and azcopy-style volumes in VNet flow logs: alert on more than an illustrative 500 MB an hour to any Storage IP outside your private endpoint ranges.
   - Repeat the pen test after the change.

**3. Key trade-offs**

| Control | Stops | Doesn't stop | Cost |
|---|---|---|---|
| Private Link only | Any public Storage egress | Rogue cross-tenant private endpoints, unless denied by policy | Endpoints, DNS, IPs |
| Service endpoint policies | Unlisted accounts from that subnet | Non-storage services; on-premises traffic | Free, but brittle for managed services |
| Firewall FQDN rules | Unlisted names, with logs | Abuse of allowed accounts | Firewall processing; Premium for URL filtering |
| Deny policy for cross-tenant private endpoints | Connection-A exfiltration | Exfiltration over other protocols | Portal approvals break; use CLI or ARM |

#### Follow-up question and quick answer

> **Follow-up:** Data scientists insist they need to push datasets to a partner's tenant every week. How do you allow it without reopening the hole?
>
> **Quick answer:** Give that flow its own path: one subnet, or a managed job, with a service endpoint policy or firewall rule naming the partner's single account. Add a private endpoint to the partner's account under a reviewed policy exemption. Log every transfer, and give the exemption an owner and an expiry date.

> 🔗 **Go deeper:** [Three ways to make PaaS private](#az-private-endpoints-dns/h-three-ways-to-make-paas-private-and-why-they-re-not-the-same-thing) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop)

### Q115. Private or service endpoints for 300 resources

> **Scenario.** A manufacturing group must lock down 300 PaaS resources across 50 subscriptions. The network team proposes private endpoints for everything; app teams want service endpoints because they are free and simpler. On-premises plants need access to about a third of them. Which do you choose, resource by resource, and why?

#### Architectural answer

**1. Root cause / core challenge**

The two options solve different problems, so "everything one way" is wrong both ways.

- **A service endpoint** keeps the resource on its **public** endpoint. It changes the caller's source IP to its private VNet address, so the resource can allow that subnet with a VNet rule. DNS still resolves to the public IP. There's no extra charge.
- **A private endpoint** gives the resource a private IP in your VNet. You pay for it hourly and per GB processed (see the Private Link pricing page), and it needs DNS and address space.

Three facts from Learn decide most of the 300:

1. Service endpoints **can't carry on-premises traffic**. The only way to admit the plants would be allowing their public NAT IPs, which defeats the lockdown. That settles the roughly 100 plant-facing resources.
2. For **Azure SQL**, a service endpoint works only within the VNet's region. Microsoft-managed failover can't be enabled on failover groups whose servers use VNet rules.
3. A service endpoint lets a subnet reach **any** instance of that service, including other tenants' instances. Only Storage has an allowlist, through service endpoint policies (see [Q114](#sa-m03/h-q114-exfiltration-through-the-storage-service-tag)).

Also note that a resource using service endpoints can't have **public network access disabled**, because that traffic still arrives at the public endpoint. If the audit control is "public access disabled", only Private Link passes it.

How to classify: export the 300 resources from Resource Graph. Join them to 30 days of flow logs and service logs (source IPs and regions). Add each resource's data classification tag.

**2. Production architectural fix**

1. **Apply one decision rule per resource, in this order.**

| Test | Choice |
|---|---|
| Plants or other on-premises callers (about 100) | Private endpoint |
| Service has no service endpoint support, or offers VNet injection instead | Private endpoint (or injection) |
| Cross-region callers, or SQL failover groups | Private endpoint in each region that needs it |
| Confidential or regulated data, or "public access disabled" required | Private endpoint, public access disabled |
| Azure-only, same region, low sensitivity, high volume (logs, build caches, staging) | Service endpoint, plus a service endpoint policy for Storage |

2. **Don't mix both on one resource.** Once a resource has a private endpoint in the central zone, Azure clients using your resolver resolve to the private IP anyway. The service endpoint just adds a second, unused path to audit.
3. **Build the private endpoint platform once:** central privatelink zones, `DeployIfNotExists` zone groups, a deny on teams' own zones, a `/24` private endpoint subnet per spoke, and conditional forwarders from the plants to resolver inbound endpoints in two regions. See [Q112](#sa-m03/h-q112-per-spoke-sql-zones-and-stale-failover-answers) and [Q111](#sa-m03/h-q111-one-hub-zone-breaks-40-partner-storage-accounts).
4. **Govern the service endpoint tier with policy too.**
   - Require `defaultAction: Deny` with VNet rules.
   - Audit subnets that enable service endpoints without an endpoint policy (Storage).
   - Plan within the limits: a storage account accepts up to 400 VNet rules, and `Microsoft.Storage` covers only same-region accounts unless you use `Microsoft.Storage.Global`.
5. **Roll out in waves.** Do the plant-facing resources first, because they drive the DNS work. Then the regulated ones. Then switch the low-risk tier to service endpoints. Re-test the plants' resolution and the app paths after each wave.
6. **Revisit every year.** *Standard service endpoint*, which adds network security perimeter integration, is in public preview. Check the current docs before you depend on it.

**3. Key trade-offs**

- **Private endpoints everywhere** gives uniform controls and passes any audit. The cost is hourly and per-GB charges on 300 endpoints, about 300 IPs, and DNS as a critical dependency, as Q111 showed.
- **Service endpoints everywhere** is free and simple, but it fails the plants and leaves an exfiltration path for every service except Storage.
- **The hybrid** puts private endpoints on the roughly 100 plant-facing resources and the regulated ones, and service endpoints on the high-volume, low-risk tail. It costs two patterns to teach and govern. It pays off when the service-endpoint tier carries enough data that per-GB processing charges matter.
- **Choose differently** if the plants move to cloud-native ingestion, or the regulator mandates disabled public access everywhere. In either case, use private endpoints for all of them.

#### Follow-up question and quick answer

> **Follow-up:** Finance asks for the cost difference. How do you estimate it without guessing?
>
> **Quick answer:** Count the endpoints per option and take the monthly GB per resource from 30 days of storage, SQL and flow-log metrics. Price both from the Private Link pricing page and the calculator. Present the delta next to the risk each option leaves open, not as a standalone saving.

> 🔗 **Go deeper:** [Three ways to make PaaS private](#az-private-endpoints-dns/h-three-ways-to-make-paas-private-and-why-they-re-not-the-same-thing) · [AZ-305 decision matrix](#az-private-endpoints-dns/h-az-305-decision-matrix) · [Limits that bite at scale](#az-private-endpoints-dns/h-limits-that-bite-at-scale)

### Q116. Per-tenant private endpoints exhaust the subnet

> **Scenario.** A B2B SaaS creates a private endpoint per tenant for each customer's dedicated storage and Key Vault. At 240 tenants, onboarding fails because the private-endpoint subnet has no free IPs, and sales expects 2,000 tenants next year. How do you redesign the isolation model and the address plan?

#### Architectural answer

**1. Root cause / core challenge**

The design confuses network isolation with tenant isolation. The private endpoints sit in *your* VNet and are used only by *your* app tier. They make each tenant's resources private, but they don't stop tenant A's request from reading tenant B's data. Identity and authorisation do that. So the PE count grows with tenants for no security gain.

Do the arithmetic (subnet size is illustrative):

- 240 tenants × 2 PEs (blob and vault) = 480 IPs. A /23 has 512 − 5 reserved = 507 usable. Add a few shared-service PEs and it's full.
- 2,000 tenants × 2 = **4,000 PEs**. Learn caps private endpoints at **1,000 per VNet** and **4,000 across peered VNets**. A bigger subnet doesn't help; the VNet limit hits first.
- Each extra storage sub-resource (dfs, queue, file) is another PE.
- Storage accounts are capped at **250 per region per subscription** by default (1,000 by request). So 2,000 dedicated accounts need several subscriptions anyway.

How to prove it: a Resource Graph count of PEs per VNet, the subnet's free-IP count, and the onboarding pipeline's failed `privateEndpoints/write` in the Activity Log.

**2. Production architectural fix**

1. **Unblock onboarding today.** Add a second address range to the VNet and a new PE subnet for new tenants. This buys weeks, not a year: the 1,000-per-VNet limit still applies.
2. **Split tenants into two tiers.**
   - **Pooled (the default).** Use sharded shared storage accounts with a **container per tenant**. The app tier issues **user delegation SAS** tokens scoped to one container, signed with its managed identity rather than account keys. Where each tenant has its own identity, add ABAC conditions on the container name. Use an **encryption scope per tenant** with a customer-managed key, so one tenant's key can be revoked. Use a **shared vault per stamp**, with tenant-prefixed secret names and every request authorised in the tenant's context. Use envelope encryption so tenant keys don't hit vault throttling. One PE per shared account or vault, so tens of PEs in total, not thousands.
   - **Siloed (a priced premium tier).** A dedicated storage account and vault per tenant, for contracts that require it, including customer-managed keys in the customer's own vault.
3. **Put silos in deployment stamps.** One subscription and one spoke VNet per stamp, with a /22 PE subnet (1,019 usable). Cap each stamp well below the limits, for example 400 siloed tenants (800 PEs) per stamp. That also keeps each subscription under the storage-account quota. Don't mesh-peer the stamps, so the 4,000-across-peered-VNets cap never applies.
4. **Plan the address space as IPAM, not subnets.** Reserve a stamp-sized block (for example a /20 per stamp) from the platform IPAM. A new stamp is then a pipeline run, not a re-IP.
5. **Add the guardrail.** Run the Resource Graph query below daily, and alert at 70% of the 1,000-per-VNet limit and at 80% of the subnet's IPs.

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
| Pooled storage and vaults | Few PEs, cheap, fast onboarding | Weaker blast radius. Containers share the account's performance targets, so a hot tenant needs moving |
| Siloed tier in stamps | Strong isolation, separate keys, easy to explain to auditors | Per-tenant PE hours, more subscriptions, more operations |
| Bigger PE subnet only | Quick | Hits the 1,000-per-VNet limit soon after |
| Tenant-owned vaults (CMK) | Tenant controls revocation | Tenant can break you by changing their network rules |

Choose more silos when regulation demands it, but price it, so sales sells the tier instead of giving it away.

#### Follow-up question and quick answer

> **Follow-up:** A large customer insists their data must never share a storage account with anyone. Does that force you back to PE-per-tenant for everyone?
>
> **Quick answer:** No. That customer buys the siloed tier in a stamp, with a dedicated account, vault and PE. Everyone else stays pooled. The isolation tier is a per-tenant property in the tenant catalogue, and the onboarding pipeline reads it.

> 🔗 **Go deeper:** [Limits that bite at scale](#az-private-endpoints-dns/h-limits-that-bite-at-scale) · [CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo) · [Pattern: Deployment Stamps](#dp-geode-stamps/h-pattern-deployment-stamps)

### Q117. Recovering caller identity behind Private Link service

> **Scenario.** A market-data SaaS exposes its API to 60 enterprise customers through Private Link service. Customers connect fine, but per-customer IP allowlists and rate limits stopped working, because every request now arrives from an IP in your own NAT subnet. How do you recover the caller's identity and redesign the controls?

#### Architectural answer

**1. Root cause / core challenge**

Private Link service performs NAT. Learn is explicit: the NAT IP from your VNet "displays as source IP for all packets received by your service". A PLS can have at most **8 NAT IP configurations**. So 60 customers collapse into a handful of source addresses. Two failures follow:

- **Allowlists.** Every customer now matches the same entry. Either the rule allows everyone, or it blocks everyone.
- **Rate limits.** Limits keyed by IP become one shared bucket. One customer's burst throttles the other 59.

Even the original client IP wouldn't be enough. It's a private address in the *customer's* VNet, and customers reuse the same RFC 1918 ranges. `10.0.0.10` at customer A and `10.0.0.10` at customer B are different callers. Identity has to come from the connection or from authentication, not from the IP alone.

How to prove it: the API logs show `remote_addr` only within the NAT subnet, and the per-IP rate-limit counters show a few keys with huge counts.

**2. Production architectural fix**

1. **Turn on TCP Proxy Protocol v2 on the PLS.** The header carries the original client IP and a custom TLV: type `0xEE` (PP2_TYPE_AZURE), subtype `0x01`, then a 4-byte little-endian **LinkID** of the private endpoint. The same value appears as `linkIdentifier` on the PLS's `privateEndpointConnections`.
2. **Make the receivers ready first.** Learn warns that requests fail if PPv2 is on and the backend doesn't parse it, or the other way round. It also adds the header to **health probes**. And the setting applies to *every* PLS sharing that load balancer or backend pool. So:
   - Deploy a **new backend pool** with a proxy tier (NGINX, HAProxy or Envoy) that requires PPv2 and decodes the TLV.
   - Put it behind a **new frontend IP and a new PLS** with PPv2 on.
   - Customers create a new private endpoint to the new alias and move one by one. Retire the old PLS when it has no connections.
3. **Build the tenant map at approval time.** Use API-based approval, not auto-approval, for external subscriptions. When the approval function verifies the requester, it records `linkIdentifier → tenantId` in the tenant catalogue. An unknown LinkID gets a 403.
4. **Rebuild the controls on (tenant, IP), not IP.**
   - The proxy strips any incoming `X-Tenant-Id` header, then sets its own from the LinkID map and passes the client IP alongside.
   - Allowlists become per-tenant lists evaluated in that tenant's context, which handles overlapping ranges.
   - Rate limits key on tenant plus API client, for example APIM `rate-limit-by-key` with the tenant header as the counter key.
5. **Make authentication primary.** Use mTLS or OAuth client credentials per customer, and check that the token's tenant matches the LinkID's tenant. Treat the network identity as a second factor, not the only one.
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

- **Parallel PLS migration.** Safe and reversible, but every customer has to create a new private endpoint, which takes weeks of coordination. Flipping PPv2 on the existing PLS avoids that, but a mismatch fails every request and probe at once.
- **Proxy tier.** One more hop and component to run, but it's the only place that can read the PROXY header.
- **Application Gateway with Private Link** is the alternative for HTTP APIs. It adds an `X-Azure-PrivateEndpoint-ID` header holding the decimal LinkID, so there's no PPv2 parsing. It doesn't add the header to Layer 4 TCP/TLS proxy traffic, and customers would still need new endpoints.
- **LinkID mapping** needs a lifecycle: remove the entry when you reject or delete a connection, so a stale entry can't grant access.

#### Follow-up question and quick answer

> **Follow-up:** A customer says, "Just allowlist our NAT range like before." Why isn't that safe any more?
>
> **Quick answer:** Their private range almost certainly overlaps another customer's. An IP rule without the tenant context could let customer B's host match customer A's allowlist. Every IP rule is evaluated only after the LinkID has resolved the tenant, and the token must agree.

> 🔗 **Go deeper:** [Rate limiting: the nightclub bouncer](#services-gateways/h-rate-limiting-the-nightclub-bouncer) · [Design tenant isolation and noisy-neighbour protection](#dp-interview-principal/h-q52-trisha-s-promotion-slows-down-every-other-buyer-design-tenant-isolation-and-noisy-neighbour-protection)

### Q118. Single-region DNS resolver takes down plants

> **Scenario.** A manufacturer points its on-premises DNS conditional forwarders at a DNS Private Resolver inbound endpoint in one Azure region. When that region has an incident, plant systems cannot resolve private endpoints in the healthy region either, and production lines stop for 40 minutes. How do you make hybrid resolution survive a region loss?

#### Architectural answer

**1. Root cause / core challenge**

DNS was the only single-region component in an otherwise two-region design. Learn is blunt: DNS Private Resolver "is a single-region service"; if the region is down, so is the resolver. It is zone-redundant automatically, so a zone failure wasn't the risk. The region was.

Private DNS zones are global resources, and the healthy region's private endpoint records were still there. But every on-premises lookup went through one inbound endpoint, so nothing could read them. Three couplings usually hide here:

- **One forwarder target.** The conditional forwarders list only region A's inbound IP.
- **One network path.** Even with a second IP, on-premises may reach region B's hub only through region A's ExpressRoute gateway or hub.
- **Azure-side clients too.** Spokes in region B whose custom DNS points at region A's inbound endpoint fail the same way.

How to prove it: during the incident, `nslookup <pe-name> <regionA-inbound-ip>` timed out from a plant, and the on-premises DNS logs show the forwarder timing out. Afterwards, check that the zones are linked only to region A's hub.

**2. Production architectural fix**

1. **Deploy a resolver in each region.** Put an inbound endpoint (static IP) in each hub, and create both from the same IaC module.
2. **Link every privatelink zone to both hub VNets.** An inbound endpoint only answers zones linked to its own VNet. Make the zone links part of the zone module, so a new zone can't ship with one link.
3. **Give each site its local region first.** The Learn failover tutorial lists both inbound IPs on the conditional forwarder, with each on-premises location preferring its nearest region. Windows tries forwarders in order. It does **not** round-robin.
4. **Size the failover delay.** Windows conditional forwarders default to a 5 s `ForwarderTimeout` and an 8 s `RecursionTimeout`. So the second target is tried at about 5.5 s, and only two targets fit in the window. Plant clients retry on their own schedule (Windows at 1, 2, 4 and 4 s), so most lookups survive, slowly. Don't cut the timeout aggressively. Learn tells you to keep Windows forwarding timeouts above 4 s towards Azure DNS, or privatelink names can resolve to public IPs. Let on-premises DNS caching absorb the gap.
5. **Make the path independent.** Each hub needs its own ExpressRoute gateway connection, ideally from both circuits, so region B is reachable when region A's hub is gone.
6. **Repeat for Azure clients and rulesets.** Set each spoke's custom DNS to its local inbound endpoint first and the other region second. Rulesets are regional and can't link across regions, so deploy a copy of each ruleset in each region from one source.
7. **Prove it with a game day.** Block region A's inbound IP at the on-premises firewall for one plant. Measure lookup latency and success, and record it against the RTO.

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
| Resolver per region | Survives region loss | A second resolver and endpoint billed, plus ruleset copies to keep in sync |
| Default Windows timeouts | Correct privatelink answers | Failover lookups take about 5.5 s |
| Lower forwarder timeout | Faster failover | Risks public answers and SERVFAIL under load |
| On-premises DNS appliances with health checks | Sub-second target switch | Extra product and cost; worth it for plants with tight OT timeouts |

#### Follow-up question and quick answer

> **Follow-up:** Region A comes back, but its private endpoints were rebuilt with new IPs during recovery. What breaks?
>
> **Quick answer:** Nothing in the DNS design, as long as the zone groups own the records. The PE recreation rewrites the A records, and both resolvers read the same global zones. What breaks are caches holding the old IPs, so keep privatelink TTLs modest and flush on-premises caches in the recovery runbook.

> 🔗 **Go deeper:** [On-premises to Azure: conditional forwarders](#az-private-endpoints-dns/h-on-premises-to-azure-conditional-forwarders) · [Q47. DNS for 40 spokes, two regions and Leeds](#az-interview-tier3/h-q47-aethercorp-has-40-spokes-two-regions-and-the-leeds-datacentre-design-dns-so-private-endpoints-resolve-correctly-everywhere)

### Q119. DNS forwarding loop between resolver and on-premises

> **Scenario.** A university forwards its campus domain from a DNS Private Resolver outbound ruleset to on-premises DNS, which forwards privatelink zones back to the resolver. After someone adds a broad forwarding rule, lookups take 3 to 5 seconds and some time out. Walk me through the root cause and the guardrails you add.

#### Architectural answer

**1. Root cause / core challenge**

Two forwarding tables now claim the same names. The ruleset is linked to the hub VNet that holds the inbound endpoint, which was harmless while it held only the campus domain. Learn notes that if a ruleset is linked to the hub, "all DNS traffic sent to the inbound endpoint is processed by the ruleset".

The new broad rule (say `core.windows.net.`, illustrative) points at on-premises. Now follow a query for a name that the hub's linked private zones don't answer directly. That includes the public `blob.core.windows.net` names on-premises forwards to Azure, and any privatelink zone not linked to the hub:

1. On-premises forwards it to the inbound endpoint.
2. The ruleset matches the broad rule by longest suffix and sends the query out of the outbound endpoint to on-premises.
3. On-premises forwards it to the inbound endpoint again.

DNS has no hop count, so each server waits on the next until a forwarder times out. Windows conditional forwarders wait 5 s by default, and clients retry at 1, 2 and 4 s. That's the 3–5 s latency, with SERVFAILs when the 8 s recursion timeout fires.

How to prove it: on-premises DNS debug or analytical logs show the same name arriving from the outbound endpoint's subnet and leaving towards the inbound endpoint IP, over and over. In Azure, DNS security policy query logs on the hub VNet show the same pattern.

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

1. **Mitigate in seconds.** Set the broad rule to **Disabled**; don't delete it. That's instant and reversible. Then flush the on-premises DNS caches.
2. **Unlink the hub.** Don't link a ruleset that forwards to on-premises to the VNet holding the inbound endpoint, unless every rule is a name on-premises owns and never sends back. Learn warns about loops for rules that target the inbound endpoint. The same logic applies to any round trip. Use two rulesets: a **spoke ruleset** linked to spokes, and either no link or a minimal on-premises-only ruleset for the hub.
3. **Write a namespace ownership contract.** Each suffix has one authority. On-premises forwards only Azure-owned names to Azure: privatelink zones, plus the public forwarder zones Learn lists per service. Azure forwards only campus-owned names out. The two lists must never overlap.
4. **Gate it in CI.** Export both lists and fail the pipeline if any enabled rule covers a name on-premises sends back (snippet below). Also flag any wildcard rule: Learn requires its target to resolve public names, and it ignores certain Azure-reserved domains, so its behaviour surprises people.
5. **Add policy and alerts.**
   - Azure Policy denies rules whose `domainName` ends in an Azure service suffix (shape only — check the current docs for the alias).
   - Synthetic lookups from a plant and a spoke alert when p95 latency passes 500 ms (illustrative).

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

- **Separate hub and spoke rulesets.** Removes the loop by design, but leaves two rulesets to keep consistent, which IaC handles.
- **CI overlap gate.** Cheap and catches this class of error, but only if someone keeps the on-premises export current. Automate the export nightly.
- **Wildcard rules** (internet resolution through campus filtering) are legitimate. Keep them in the spoke ruleset only, and point them at resolvers that never forward Azure suffixes back.

#### Follow-up question and quick answer

> **Follow-up:** Why didn't the loop start the moment the hub was linked, months ago?
>
> **Quick answer:** A loop needs both directions to claim the same name. The campus rule covered only names that on-premises answers authoritatively, so queries stopped there. The broad rule created the first overlap with the names on-premises forwards back. That's why the guardrail checks overlap, not individual rules.

> 🔗 **Go deeper:** [Azure to on-premises: the outbound endpoint and rulesets](#az-private-endpoints-dns/h-azure-to-on-premises-the-outbound-endpoint-and-rulesets) · [Diagnostics: nslookup, dig and az CLI](#az-private-endpoints-dns/h-diagnostics-nslookup-dig-and-az-cli)

### Q120. Migrating 70 VNets to DNS Private Resolver

> **Scenario.** A travel company wants to retire four Windows DNS forwarder VMs in its hub and move 70 VNets to DNS Private Resolver. A pilot cutover left half the VMs still querying the old servers for two days. How do you plan the migration without a resolution outage?

#### Architectural answer

**1. Root cause / core challenge**

Changing a VNet's DNS servers changes what Azure DHCP will hand out. It doesn't change what running machines already hold. Learn says VMs and other resources inheriting DNS servers "continue to use their current DNS settings until they're restarted". Its fix is to restart them, or renew the DHCP lease (`ipconfig /renew` on Windows). Azure DHCP leases are long, so nothing self-corrects in hours. The pilot changed the setting and waited.

Three more traps:

- **NIC-level DNS overrides the VNet setting.** Those VMs never move.
- **Platform resources.** Learn names Azure Firewall and Application Gateway as needing a restart. Assume App Service VNet integration and AKS nodes also keep the old servers until they restart or reimage (check the current docs for each).
- **Answers that differ.** If the old forwarders and the new resolver resolve differently (different conditional forwarders or AD zones), a slow, mixed cutover is a correctness problem, not just a tidiness one.

How to prove it: list the NIC overrides and the VNets' current DNS servers with the Resource Graph query below. Then turn on DNS analytical logging on the old VMs and group by source IP to see exactly who is still there.

**2. Production architectural fix**

1. **Build for parity first.**
   - Deploy the resolver with static inbound IPs, and in two regions if you have two (see [Q118](#sa-m03/h-q118-single-region-dns-resolver-takes-down-plants)).
   - Export every conditional forwarder from the Windows servers and recreate each as a ruleset rule.
   - Link the privatelink zones to the resolver VNet. Keep the hub unlinked from any ruleset that forwards to on-premises (see [Q119](#sa-m03/h-q119-dns-forwarding-loop-between-resolver-and-on-premises)).
   - Diff the answers for a few hundred real names from the old logs against both resolvers. Any difference blocks the cutover.
2. **Turn the old VMs into pass-throughs.** Point their forwarders at the inbound endpoint and remove their own conditional forwarders. Stragglers now get identical answers, so the client cutover can be slow without being wrong.
3. **Cut over in waves:** 3, then 10, then the rest, grouped by owning team. For each wave:
   - Set the VNet DNS list to the local inbound endpoint, then the remote one. Order matters; it isn't round-robin.
   - Remove the NIC overrides.
   - Renew leases with Run Command (Windows `ipconfig /renew`; Linux per distribution), or restart in the owners' window.
   - Restart the firewall, gateway, App Service and AKS dependants that Learn and your inventory list.
4. **Exit only on evidence.** A wave is done when the old servers log zero queries from its ranges for 7 days. Then deallocate the VMs, but don't delete them, for 30 days (illustrative).
5. **Keep rollback a one-line change.** The VNet DNS list is an IaC variable. Rollback means reverting it, renewing leases and pointing the pass-throughs back at their saved configuration. Rehearse it on wave 1.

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
| Pass-through phase | Mixed state is safe, so waves can be slow | Four VMs run a few weeks longer |
| Forced lease renewal | Fast, measurable cutover | Run Command access to every VM, and briefly touching production |
| Reboot-only cutover | No agent needed | Takes weeks, and you can't prove completion |
| Distributed model (Azure-provided DNS plus ruleset links) | No custom DNS per VNet | A different migration, still lease-bound, and more links to govern (500 per ruleset) |

#### Follow-up question and quick answer

> **Follow-up:** The old forwarders were also domain controllers. Does that change the plan?
>
> **Quick answer:** Yes. Domain-joined machines need the AD zones and SRV records, so add ruleset rules for the AD domain and its `_msdcs` zone pointing at the DCs. Keep the DCs as DNS servers for AD. Retire only their forwarder role, not the servers.

> 🔗 **Go deeper:** [Fix 2: centralise resolution in the hub](#az-private-endpoints-dns/h-fix-2-centralise-resolution-in-the-hub) · [Q21. DNS Private Resolver and hybrid DNS](#az-interview-tier2/h-q21-what-does-azure-dns-private-resolver-do-and-how-do-you-design-hybrid-dns-with-on-premises)

### Q121. P2S contractors cannot resolve a private Key Vault

> **Scenario.** An audit at a public-sector body finds public network access re-enabled on a production Key Vault, because remote contractors on point-to-site VPN could not resolve its private endpoint. What is the real DNS gap, and how do you give contractors private access without reopening the public endpoint?

#### Architectural answer

**1. Root cause / core challenge**

The tunnel worked; the name didn't. A P2S client uses the DNS servers its VPN profile hands it. The profile carries the VNet's custom DNS servers only if they were set *before* the profile was generated. The VPN Gateway FAQ says to generate and install a new client package whenever the VNet's DNS servers change. A hub that uses Azure-provided DNS gives the profile nothing, so the laptop keeps asking its home router.

Public DNS then does exactly what Learn describes. `kv-prod.vault.azure.net` CNAMEs to `kv-prod.privatelink.vaultcore.azure.net`, and from the internet that chain ends at the vault's **public** IP. With public network access disabled, the vault rejects the call whatever DNS says. Someone "fixed" the 403 by turning public access back on.

The gap is that the private zone `privatelink.vaultcore.azure.net` is answerable only from inside a linked VNet, through 168.63.129.16. Learn is explicit: queries for private endpoints must originate from a VNet linked to the zone. P2S clients aren't in any VNet, so they need a forwarder they can reach through the tunnel.

How to prove it:

- On a contractor laptop, `Resolve-DnsName kv-prod.vault.azure.net` returns a public IP. With Microsoft Entra ID authentication, the Azure VPN Client uses NRPT rules, so check `Get-DnsClientNrptPolicy`, not `ipconfig /all`.
- Key Vault `AuditEvent` logs show `CallerIPAddress` values that are home broadband IPs, not the P2S address pool.
- The Activity Log shows the `Microsoft.KeyVault/vaults/write` that flipped `publicNetworkAccess`.

**2. Production architectural fix**

1. **Give the tunnel a resolver.** Deploy, or reuse, a **DNS Private Resolver** inbound endpoint in the hub, which is linked to `privatelink.vaultcore.azure.net`. Its subnet must be dedicated and sized /28 to /24. P2S clients already get a route to the hub and directly peered spokes. Windows clients need the profile re-downloaded after any peering change.
2. **Push DNS through the profile.** Add `<dnsservers>` to the Azure VPN Client profile XML, pointing at the inbound endpoint, and preferably also at a second inbound endpoint in another region, so one regional incident doesn't take resolution down. Setting the hub VNet's DNS to the resolver and regenerating the package also works, but it changes resolution for everything in the hub, including the gateway, which must still resolve Azure endpoints.
3. **Pilot, prove, then close.** Once a pilot group resolves the private IP and reads a secret over the tunnel, set public network access to **Disabled** again. Don't use the vault firewall with IP rules as a halfway house: contractor home IPs change daily.
4. **Tighten who reaches it.** Use Entra ID authentication on the P2S gateway with Conditional Access and MFA, restrict P2S by user group, and give contractors vault-scoped Key Vault RBAC roles.
5. **Guardrails.** Assign the built-in policy that audits or denies Key Vault public network access (check its current name and effects) at the landing-zone scope. Add an Activity Log alert on vault writes that change `publicNetworkAccess`, and add a synthetic check that resolves the vault name from a P2S test client.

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
| Profile `dnsservers` to the resolver | No change to hub DNS, and fast to roll out | Profiles must be redistributed; macOS doesn't keep DNS suffixes |
| Hub VNet custom DNS, then regenerate the package | One source of truth | Affects the gateway and every hub resource, so test it first |
| Bastion or Azure Virtual Desktop for contractors | Secrets never reach laptops | More cost, and a different working model |

#### Follow-up question and quick answer

> **Follow-up:** With all contractor DNS going to Azure, the security team worries that their personal browsing is now logged in your tenant. What do you do?
>
> **Quick answer:** It's a real data-handling question, so decide it on purpose. If you only want Azure names to go to the resolver, scope resolution with suffix rules on the client side (test the NRPT behaviour first). Otherwise, document the logging in the contractor agreement. Either way, keep the resolver's query logs on the same retention policy as the VPN logs.

> 🔗 **Go deeper:** [Azure DNS Private Resolver: inbound, outbound and forwarding rulesets](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets) · [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round) · [Diagnostics: nslookup, dig and az CLI](#az-private-endpoints-dns/h-diagnostics-nslookup-dig-and-az-cli)

## ExpressRoute, BGP and VPN Gateway (Q122–Q134)

### Q122. Asymmetric return path across two ExpressRoute circuits

> **Scenario.** A European bank has two ExpressRoute circuits at different peering locations. On-premises prefers circuit A, but Azure sends return traffic over circuit B, and the stateful on-premises firewall drops 30% of sessions after a maintenance window. How do you engineer BGP so both directions agree, and how do you prove it?

#### Architectural answer

**1. Root cause / core challenge**

Each direction has its own decision maker. **Local preference** on the bank's iBGP only steers on-premises-to-Azure traffic. Azure never sees it. The Azure-to-on-premises path is chosen by the ExpressRoute gateway, which Learn says prefers, in order of effectiveness:

1. a **more specific prefix**;
2. the higher **connection weight** (default 0) on the connection to each circuit;
3. the **shorter AS path**.

If all three tie, Azure load-balances across up to 16 circuits with ECMP. Then a share of return flows lands on circuit B, reaches a firewall that never saw the SYN, and is dropped. A 30% loss is what partial ECMP across two edge sites looks like.

The likeliest trigger is that the maintenance window removed the tie-breaker. Perhaps router B came back from a template without its AS-path prepend, or someone advertised a more specific prefix on B. Learn separately warns that private-endpoint traffic over ExpressRoute needs each 5-tuple to keep a single next hop (one MSEE), so paths that switch also break those flows.

How to prove it:

- Run `az network vnet-gateway list-learned-routes` on the gateway. An on-premises prefix that shows two equal entries (same AS-path length, same weight) is the smoking gun. Compare it with the pre-change baseline.
- Run `Get-AzExpressRouteCircuitRouteTable` per circuit and per device path, and diff the AS paths received on A and B.
- Split the gateway metric `ErGatewayConnectionBitsOutPerSecond` by `ConnectionName`. In the intended design, egress on circuit B's connection should be near zero.
- The firewall's "no session" drop counters rise at the same minute.

**2. Production architectural fix**

1. **Mitigate from Azure, without waiting for the router change board.** Set the weight on the connection to circuit A to 100, and leave B at 0. Weight beats AS path, so the gateway stops using ECMP at once. Repeat on every gateway linked to both circuits, because weight is set per connection.
2. **Make one policy for both directions.**
   - On-premises: local preference 200 for routes learned on A, and 100 for B.
   - Azure: connection weight A > B.
   - Defence in depth: prepend the on-premises ASN two or three times on B's advertisements, so the intent survives if someone resets a weight.
   - Advertise identical prefix lengths on both circuits, because a more specific prefix overrides everything else.
3. **Keep B as a tested standby.** When A withdraws its routes, B's longer path is the only one left and takes over. Learn notes that convergence can take up to 180 seconds under some failures, even with BFD. Test the failover quarterly, as Learn advises for standby circuits.
4. **Guardrails.**
   - Keep the edge router configuration in Git, with the prepend in the golden template.
   - After any maintenance, a runbook diffs the learned routes against the baseline before the change closes.
   - Alert when circuit B's connection egress exceeds a small steady-state threshold.
   - Use Connection Monitor tests from a spoke to hosts behind each site.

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

- **Active-standby wastes B's bandwidth.** That's the price of a single stateful firewall. Active-active needs firewall state sync across sites, or each region preferring its local circuit (Learn's scenario 1).
- **Connection weight is Azure-only and per connection.** It's quick, but every new gateway has to set it. A prepend works on every gateway automatically, but needs router changes.
- **SNAT at the firewall** also restores symmetry, but it hides source IPs from Azure-side logging.

#### Follow-up question and quick answer

> **Follow-up:** How do you prove symmetry to the auditor, not just to yourself?
>
> **Quick answer:** Show both directions' evidence side by side. Export the gateway's learned routes, showing one best path per prefix with weight 100. Show the on-premises BGP table with local preference 200 on A. Add a month of per-connection egress metrics with B near zero, and a firewall report with no out-of-state drops. Repeat the export after every change window.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

### Q123. De-aggregated prefixes drop the ExpressRoute BGP session

> **Scenario.** During a data-centre network refresh at a parcel carrier, the on-premises team de-aggregates its summaries and advertises several thousand prefixes over ExpressRoute private peering. Minutes later the BGP session drops and every hybrid workload goes dark. What hidden limit did they hit, and what guardrails stop it happening again?

#### Architectural answer

**1. Root cause / core challenge**

ExpressRoute private peering accepts at most **4,000 IPv4 prefixes** from on-premises on a Standard (or Local) circuit, and **10,000** with Premium. The FAQ is blunt about what happens when you exceed it: "BGP sessions disconnect", and they come back only once the count falls below the limit. The same advertisement goes to both the primary and secondary MSEE, so both sessions drop together. Redundancy gives no protection against a policy error that is the same on both links.

There's a second ceiling behind the first. The ExpressRoute gateway learns at most **4,000 routes** on ERGw1Az and **9,500** on larger SKUs. Learn also says ExpressRoute supports up to 11,000 routes in total, across VNet address spaces, on-premises routes and peering. So buying Premium can clear the circuit limit and still overrun a small gateway.

Don't confuse this with [Q102](#sa-m03/h-q102-twelfth-spoke-missing-from-the-on-premises-bgp-table)'s limit. The 1,000-prefix cap is for Azure advertising its routes *to* on-premises.

How to prove it:

- Circuit metric `BgpAvailability`, split by peer, drops to 0 on both peers at the same minute.
- Gateway metric `ExpressRouteGatewayCountOfRoutesLearnedFromPeer` climbs, then collapses.
- On the edge routers, count the advertised routes to each MSEE neighbour. Anything above 4,000 on a Standard circuit is your answer. The router log typically shows the session reset from the Microsoft side.
- Azure Advisor may raise "Max prefix reached for ExpressRoute Gateway".

**2. Production architectural fix**

1. **Restore.** Put the aggregates back, using summary-only aggregation on the edge routers' outbound policy towards Microsoft. Sessions re-establish by themselves once the count is under the limit. If the router has stopped retrying, clear the session.
2. **Filter outbound by allow-list.** Toward the MSEEs, permit only an approved prefix list: the data-centre and campus supernets. Deny everything else, including 0.0.0.0/0 (see Q124). That way a refresh inside the data centre can't change what Azure sees.
3. **Budget the prefixes.** Keep an IPAM-owned budget per circuit. For example, a 1,500 hard cap on a Standard circuit, which leaves headroom for Global Reach and other circuits' routes the gateway also learns. Premium is a capacity decision, not a fix for a bad filter.
4. **Size the gateway to the routes as well as the bandwidth.** If on-premises genuinely needs more than 4,000 routes, ERGw1Az is out.
5. **Alert well before the cliff.**
   - Alert on learned routes above 80% of the budget, on `BgpAvailability` below 100, and on spikes in `ExpressRouteGatewayFrequencyOfRoutesChanged`.
   - Learn also warns not to redistribute Microsoft peering routes into private peering, because those prefixes change monthly.
6. **Gate the change.** Router changes that touch the outbound policy to Microsoft need a pre-change route-count diff in the change record. CI also lints the prefix list.
7. **Protect the other direction too.** Set a maximum-prefix limit on what the edge routers *accept* from Microsoft, as Learn recommends.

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

- **Aggressive summarisation** keeps you far from every limit. But on-premises loses fine-grained steering, and a black-holed component of a summary is harder to spot.
- **Premium** raises the limit to 10,000 and lets the circuit reach VNets outside its geopolitical region. It costs more every month, and it doesn't lift gateway limits.
- **Strict allow-list filters** turn each new on-premises range into a ticket. Pre-agree the supernets so routine growth needs no change.
- **Alert thresholds** set too tightly page people during legitimate migrations. Tie them to the IPAM budget, not to today's count.

#### Follow-up question and quick answer

> **Follow-up:** The network team asks why Azure doesn't just ignore the excess prefixes, like a max-prefix "warning-only" mode.
>
> **Quick answer:** It's Microsoft's control, not yours: the documented behaviour is that the session disconnects. So the protection has to sit on your side. Filter outbound to an allow-list, and alert on the learned-route count. Design as if the limit is a cliff, because it is.

> 🔗 **Go deeper:** [Hard boundaries, quotas and limits](#az-hub-spoke/h-hard-boundaries-quotas-and-limits) · [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute)

### Q124. Default-route leak over ExpressRoute hairpins internet traffic

> **Scenario.** An on-premises router at a retail chain starts advertising 0.0.0.0/0 over ExpressRoute by mistake. All Azure VM internet traffic hairpins through the data centre, the 1 Gbps circuit saturates and calls to SaaS partners time out. Walk me through your triage, and how you stop a default-route leak reaching Azure again.

#### Architectural answer

**1. Root cause / core challenge**

Azure picks routes by longest prefix match first. For an identical prefix, a **UDR beats a BGP route, which beats a system route**. A subnet with no route table of its own has only the system `0.0.0.0/0 → Internet`. When the gateway learns 0/0 over BGP, it installs a route with source *Virtual network gateway*, which outranks the system route. Every subnet that propagates gateway routes now sends all non-VNet traffic to on-premises.

The ExpressRoute FAQ describes advertising 0/0 as a deliberate way to force-tunnel. Done by mistake, it has three side effects:

- Traffic to Azure services' public IPs also goes on-premises, unless service endpoints exist.
- SaaS calls queue behind a 1 Gbps circuit and the data centre's internet edge.
- If the route is later withdrawn, Azure falls back to its system internet route. So even a deliberate design fails open.

**Triage, in order:**

1. **Confirm it in two minutes.** Run `az network nic show-effective-route-table` on an affected VM. You'll see `0.0.0.0/0`, source *VirtualNetworkGateway*, Active, and the default Internet route Invalid.
2. **Find the origin.** Run `az network vnet-gateway list-learned-routes` and filter on `0.0.0.0/0`. The AS path names the on-premises ASN and the neighbour IP names the circuit. `Get-AzExpressRouteCircuitRouteTable` shows which device path received it.
3. **Size the blast radius.**
   - Look at circuit `BitsOutPerSecond` (bits leaving Azure) pinned near 1 Gbps.
   - Run Resource Graph over route tables to list which subnets have propagation disabled or a 0/0 UDR. Those subnets are unaffected.

**2. Production architectural fix**

1. **Mitigate at the source.** On-premises withdraws the route. That's the fastest full fix, and BGP reconverges by itself.
2. **If on-premises is slow, override in Azure.** Attach a route table with `0.0.0.0/0` to the hub firewall to the worst-hit spoke subnets. A UDR wins over BGP for the same prefix.
   - Use next hop *Internet* only where the subnet has explicit egress. New VNets default to private subnets.
   - Never put a 0/0 UDR on the `GatewaySubnet`; Learn says it's unsupported.
   - `AzureFirewallSubnet` must have its own `0.0.0.0/0 → Internet` UDR. The firewall FAQ requires this whenever the subnet learns a default route via BGP.
3. **Make it structural (hub-spoke).** Spoke route tables set **Propagate gateway routes = off**, a 0/0 UDR to the firewall, and on-premises supernets to the firewall too. Spokes never see BGP routes; the firewall subnet still learns on-premises routes.
4. **Make it structural (Virtual WAN).**
   - Set *Propagate default route* to false on spoke connections that must break out locally, so they never learn a 0/0 the hub has learned over ExpressRoute.
   - Use route-maps (GA since April 2025) inbound on the ExpressRoute connection to drop `0.0.0.0/0`. Check the current route-map limitations first.
   - If you *want* forced tunnelling, design it explicitly, as in [Q105](#sa-m03/h-q105-forced-tunnelling-to-on-premises-through-virtual-wan).
5. **Prevent it on-premises.** Each edge router's outbound policy towards the MSEEs is a prefix-list allow-list that explicitly denies 0/0. Never configure default-originate on those sessions. Lint the policy in CI (see Q123).
6. **Detect.** A scheduled job queries each gateway's learned routes and pages the on-call engineer if `0.0.0.0/0` appears where it isn't expected. Alert on circuit utilisation above 80%.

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

- **Disabling propagation** makes spokes immune to BGP leaks of every kind. But each on-premises range then needs a UDR towards the firewall, so you'll want AVNM UDR management.
- **A UDR to the firewall** adds inspection cost and a hop for all internet traffic. A UDR to *Internet* is cheaper but needs explicit egress per subnet.
- **On-premises filters** are the only control that stops the leak everywhere. Azure-side controls protect only the subnets you configured.

#### Follow-up question and quick answer

> **Follow-up:** Security now *wants* forced tunnelling for one regulated spoke. How do you keep the protection for everyone else?
>
> **Quick answer:** Don't advertise 0/0 at all. Give the regulated spoke a UDR to the hub firewall, and have the firewall forward that spoke's internet traffic to on-premises. Use a firewall in forced-tunnelling mode, or more-specific routes on `AzureFirewallSubnet`. The edge filter keeps denying 0/0, so no other subnet can ever learn it.

> 🔗 **Go deeper:** [How a packet really flows: system routes, UDRs and effective routes](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes) · [Forced tunnelling: when the internet must go through Leeds](#az-hub-spoke/h-forced-tunnelling-when-the-internet-must-go-through-leeds)

### Q125. 400 TB transfer stalls below a 10 Gbps circuit

> **Scenario.** A media company moves 400 TB of archive footage over a 10 Gbps ExpressRoute circuit into storage behind a private endpoint, but transfers plateau at a fraction of the circuit and the circuit graph is nowhere near full. Where is the bottleneck, does FastPath help here, and what would you change?

#### Architectural answer

**1. Root cause / core challenge**

A flat line well below 10 Gbps means something upstream of the circuit has a ceiling. There are three usual suspects, in order of likelihood.

1. **The gateway.** Every packet to a private endpoint crosses the ExpressRoute gateway. Learn's estimates are 1,000 Mbps for ERGw1Az, 2,000 for ERGw2Az and 10,000 for ErGw3Az. ErGwScale gives 1,000 Mbps per scale unit. Learn also warns that throughput to private-endpoint resources "might be reduced by half" compared with other targets. So an ERGw2Az can plateau near 1 Gbps on this path.
2. **The client.** A single TCP stream is capped at window size ÷ round-trip time. For example (illustrative), filling 10 Gbps at 20 ms needs a 25 MB window (10 Gbps × 0.02 s = 200 Mbit). AzCopy parallelises, but its default concurrency is 32 on machines with fewer than five CPUs, or 16 × CPUs capped at 300. One under-sized host reading from a slow archive NAS also starves the pipe.
3. **The path.** ExpressRoute gateways support a maximum packet size of 1,400 bytes and don't support fragments. An on-premises firewall or TLS proxy in the path can also cap throughput.

The storage account is unlikely to be the limit. The default GPv2 ingress is 60 Gbps in major regions, and 25 Gbps elsewhere.

How to prove it:

- Gateway metrics: `ExpressRouteGatewayBitsPerSecond` flat at the SKU line, with high `ExpressRouteGatewayCpuUtilization` → the gateway.
- `iperf3` with many streams from on-premises to a test VM in the same VNet, then `azcopy benchmark` against the container. If the VM gets more than the private endpoint, the halving applies.
- If neither saturates, the client is the limit.

**2. Production architectural fix**

1. **Size the gateway for this path.** Move to ErGw3Az, or to ErGwScale with enough units to leave headroom after the private-endpoint halving. Same-family upgrades avoid a rebuild. Learn warns of intermittent private-endpoint connectivity during a SKU upgrade, so pause the jobs first.
2. **Scale out the client.**
   - Use several transfer hosts with one AzCopy instance each, which Learn recommends.
   - Set `AZCOPY_CONCURRENCY_VALUE` from a benchmark, or to `AUTO`.
   - Raise `--block-size-mb` for large files.
   - Keep each job under 10 million files, and set `--log-level ERROR`.
3. **Fix the path.** Clamp the TCP MSS so packets fit within 1,400 bytes. Exempt the transfer from TLS inspection, with an explicit, approved rule.
4. **FastPath: only if you qualify.** FastPath for Private Link is **limited GA**, **ExpressRoute Direct only** (10 or 100 Gbps), and needs enrolment. Learn quotes 4–6 weeks after approval. It's available in listed regions only, and Storage is a supported service. It also needs Ultra Performance, ErGw3Az or ErGwScale with at least 10 units. On a 10 Gbps *provider* circuit, private-endpoint traffic still goes through the gateway, so FastPath doesn't help here.
5. **Do the arithmetic, then consider shipping it.**
   - 400 TB is 3.2 × 10^15 bits. At 8 Gbps effective, that's about 4.6 days. At 1 Gbps, it's about 37 days.
   - A next-generation **Data Box** holds 120 TB or 525 TB usable, so one 525 TB device fits the archive. Learn positions Data Box for transfers over 40 TB.
   - Check its support for storage accounts that deny public access before you choose it.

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
| Bigger gateway | Raises the ceiling for every hybrid flow | Higher hourly cost; scale back down afterwards if you can |
| ExpressRoute Direct with FastPath | Bypasses the gateway; Learn says Private Link charges don't apply on FastPath | Port cost, enrolment lead time, regional limits |
| More AzCopy hosts | Cheap, and fixes the client side | Operational coordination; source NAS read limits |
| Data Box | No impact on the circuit; predictable | Shipping and handling time; a chain-of-custody process |

#### Follow-up question and quick answer

> **Follow-up:** After the gateway upgrade, the transfer saturates the circuit and the point-of-sale replication on the same circuit starts lagging. Now what?
>
> **Quick answer:** Throttle the bulk job, not the business. Cap AzCopy with `--cap-mbps` during trading hours and release it overnight, or mark the transfer traffic down with on-premises QoS. If the window is tight, ship the bulk with Data Box and send only the deltas over the circuit.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint)

### Q126. Surviving a peering-location failure in under 5 minutes

> **Scenario.** A payments processor needs hybrid connectivity that survives a full peering-location failure, with a target of under 5 minutes of disruption. Compare ExpressRoute Metro, two standard circuits in different metros, and one circuit with site-to-site VPN backup. Which failures does each survive, and which do you choose?

#### Architectural answer

**1. Root cause / core challenge**

A standard circuit has two links, but both land in **one peering location**. Learn calls this *standard resiliency*, "not recommended" for mission-critical work, because a fire, power loss or isolation at that site takes both links down. Learn now names three tiers:

- **High resiliency (ExpressRoute Metro).** One circuit whose two links land at two peering locations in the same city, at the same cost as a standard circuit.
- **Maximum resiliency.** Two circuits at two distinct locations, with no single point of failure in Microsoft's path.
- **Standard resiliency.** One site, two links.

The 5-minute budget is mostly a **detection** problem. Microsoft's edge runs BGP keepalive 60 s and hold time 180 s, so without BFD a silent failure takes up to 3 minutes just to notice. BFD (300 ms intervals on the MSEE) cuts detection to under a second. Learn still allows up to a minute for overall convergence between the gateway and the MSEEs. Some failure modes can still take up to 180 seconds even with BFD (see [Q122](#sa-m03/h-q122-asymmetric-return-path-across-two-expressroute-circuits)), so measure it in a failover test rather than trusting the best case. Without BFD, 3 minutes of detection plus a minute of convergence leaves almost nothing for firewalls and applications to re-establish sessions.

How to prove where you stand:

- Check that BFD is up on every CE neighbour. Learn says it's on by default on the Microsoft side for private peerings created after August 2018, but your CEs still need it configured.
- Run Learn's manual failover in a maintenance window and time the outage with Connection Monitor.

**2. Production architectural fix**

Compare what each option survives:

| Failure | Metro | Two circuits, two metros | Circuit + S2S VPN |
|---|---|---|---|
| One link or device | Yes | Yes | Yes |
| One peering location | Yes | Yes | Yes, if the VPN shares no path with the circuit |
| Whole metro (flood, grid) | **No** | Yes | Yes |
| Provider outage | Only with a second provider | Yes, with diverse providers | Yes, with a different ISP |
| Peak bandwidth after failover | Full circuit | Full circuit | VPN Gateway: 10 Gbps aggregate at most, about 2.3 Gbps per tunnel |

Learn's lab failover to VPN took "less than 10" seconds. But Learn says VPN backup is **not recommended** for latency-sensitive, mission-critical or bandwidth-intensive workloads, and it only works active-passive. A payments processor is all three.

My choice: **maximum resiliency built from two Metro circuits in two different metros.** Learn suggests exactly this for maximum resiliency where Metro exists.

1. **Order the circuits** from two providers with physically diverse last miles. Learn warns that terminating both links on one CPE quietly undoes the redundancy.
2. **Turn on BFD** on every CE, and disable BFD echo mode as Learn recommends.
3. **Engineer the routing.** Make both directions prefer the same circuit, as in [Q122](#sa-m03/h-q122-asymmetric-return-path-across-two-expressroute-circuits). Advertise identical prefixes on both circuits; Learn's resiliency check expects identical route tables.
4. **Make the gateways zone-redundant**, and put a second gateway in the DR region.
5. **Prove it every quarter.** Disable peering on one circuit, then the other, and measure end-to-end recovery against the 5-minute target, not just BGP convergence.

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

- **Metro alone** costs the same as standard and covers the commonest site failure, but not a city-wide event.
- **Two circuits** roughly double the circuit and port spend, and add BGP engineering that must be tested.
- **VPN backup** is cheap insurance for a small estate, but for a payments switch "connected" over the internet can still be an outage.
- **BFD** is close to free. Not having it is the commonest way a good topology still misses 5 minutes.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks whether a VPN as a third path is worth adding to the two Metro circuits.
>
> **Quick answer:** Only if the threat model includes both metros or both providers failing together. If you add it, keep it active-passive, advertise the same or less specific prefixes (see [Q128](#sa-m03/h-q128-vpn-backup-steals-traffic-from-healthy-expressroute)), and test it in the quarterly drill. An untested passive path is what Learn says fails alongside the primary.

> 🔗 **Go deeper:** [VPN as ExpressRoute backup: how the failover really works](#az-hub-spoke/h-vpn-as-expressroute-backup-how-the-failover-really-works) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

### Q127. Global Reach or hub-to-hub for DC replication

> **Scenario.** A shipping line has data centres in Rotterdam and Singapore, each with its own ExpressRoute circuit, and today routes DC-to-DC replication through an NVA in an Azure VNet that keeps saturating. Do you use ExpressRoute Global Reach, Virtual WAN hub-to-hub, or keep the carrier MPLS, and why?

#### Architectural answer

**1. Root cause / core challenge**

ExpressRoute isn't a transit service between your own sites. Learn documents Global Reach as the way to link on-premises networks through their circuits, and its Virtual WAN guidance says prefixes from one circuit "aren't advertised to other ExpressRoute circuits unless Global Reach is enabled". Without it, the team built a workaround: a hairpin through an NVA VM.

Every replicated byte takes this path: Rotterdam → circuit A → gateway → NVA → gateway → circuit B → Singapore. That path has three ceilings stacked in series:

- **The gateway.** Every byte crosses the ExpressRoute gateway twice, once in and once out, so it consumes the SKU's throughput twice.
- **The NVA VM.** Its NIC bandwidth cap and CPU, and usually a single instance, because load-balancing an NVA here breaks flow symmetry.
- **Distance.** If the VNet sits in, say, a European region, Singapore traffic travels to Europe and back again. That adds RTT, which throttles every TCP replication stream (see [Q125](#sa-m03/h-q125-400-tb-transfer-stalls-below-a-10-gbps-circuit) for the window ÷ RTT arithmetic).

How to prove it:

- The NVA VM's *Network Out Total* sits flat at its documented bandwidth for its size, with CPU high.
- `ExpressRouteGatewayBitsPerSecond` shows the replication volume counted twice.
- Replication lag tracks the saturated hours.

**2. Production architectural fix**

Compare the options:

- **Global Reach.** It links the two circuits' private peerings, and traffic runs over Microsoft's backbone without touching any VNet or gateway. Both the Netherlands and Singapore are on the supported list. The two circuits sit in different geopolitical regions, so **both must be Premium**. Billing is an add-on per circuit plus egress at the source and ingress at the destination, priced by zone. Throughput is capped by the smaller circuit, and it **shares** that circuit with Azure-bound traffic.
- **Virtual WAN hub-to-hub.** ExpressRoute-to-ExpressRoute transit through hubs needs routing intent with a private policy and a firewall or NVA in **both** hubs. You enable it by support case, and it's **incompatible with Global Reach**. It also changes what the hubs advertise to on-premises: RFC 1918 aggregates are added. This option only makes sense if policy demands inspection of DC-to-DC traffic in Azure, and you'd still be paying for Azure to inspect your own WAN.
- **Carrier MPLS.** Learn positions Global Reach as complementing a provider WAN, not replacing it. If the MPLS contract has a good latency SLA and capacity, it's a legitimate primary or backup path.

My choice: **Global Reach for replication, and retire the NVA hairpin.**

1. **Check the prerequisites.** The circuits must be at different peering locations. Upgrade both to Premium. Reserve a non-overlapping `/29` for the link.
2. **Size for coexistence.** Replication now competes with Rotterdam's and Singapore's Azure traffic on the same circuits. Model the peak, and upgrade the smaller circuit's bandwidth if needed.
3. **Encrypt end to end.** Global Reach isn't encrypted. Use the replication product's TLS, or IPsec between the DC edge routers.
4. **Raise max-prefix limits.** Each site now learns the other's prefixes as well as Azure's. Learn says to set a suitable maximum-prefix limit on-premises (see [Q123](#sa-m03/h-q123-de-aggregated-prefixes-drop-the-expressroute-bgp-session)).
5. **Cut over.** Enable Global Reach, then withdraw the UDRs that steered traffic to the NVA, and decommission it. Keep MPLS as the backup path, with a lower local preference, for one quarter. Then decide on data, not habit.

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
| Global Reach | Shortest backbone path; no NVA, no gateway; same SLA as ExpressRoute | Premium on both circuits; add-on fee and data transfer; shares circuit bandwidth; no Azure inspection |
| Virtual WAN hub-to-hub | Central inspection of DC-to-DC traffic | Support-case enablement; firewalls in both hubs; changed advertisements; can't combine with Global Reach |
| Carrier MPLS | Contracted SLA; independent of Azure | Often the most expensive per Mbps; a separate operations model |
| Keep the NVA | Nothing new to buy | Ceilings in series; gateway capacity eaten twice |

#### Follow-up question and quick answer

> **Follow-up:** Compliance insists DC-to-DC traffic must be inspected. Does that kill Global Reach?
>
> **Quick answer:** Not necessarily. Inspect at the DC edge firewalls, which already see every flow in and out of each site. Only choose Virtual WAN routing-intent transit if the policy specifically requires an Azure-hosted control point, and then accept the support-case enablement and the loss of Global Reach.

> 🔗 **Go deeper:** [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job) · [Q46. Hybrid connectivity with ExpressRoute and Virtual WAN](#az-interview-tier3/h-q46-design-hybrid-connectivity-between-leeds-uk-south-and-west-europe-would-you-use-expressroute-with-virtual-wan)

### Q128. VPN backup steals traffic from healthy ExpressRoute

> **Scenario.** A pharmaceutical distributor uses site-to-site VPN as a backup for ExpressRoute. In normal running, latency to a warehouse system doubles and the VPN tunnels carry 40% of traffic, though ExpressRoute is healthy. What routing rule is overriding the ExpressRoute preference, and how do you fix the advertisements?

#### Architectural answer

**1. Root cause / core challenge**

Learn says that when the same route is advertised over both ExpressRoute and VPN, "Azure will prefer routing over ExpressRoute". The key words are *the same route*. Route selection starts with **longest-prefix match**, and only compares sources for an identical prefix. Learn even gives the trick for steering traffic to the VPN on purpose: advertise more specific routes over it.

So 40% on the VPN means some prefixes are **more specific on the VPN side**. Three common ways this happens:

1. **The on-premises firewall that terminates the VPN advertises its connected subnets.** For example, it advertises the warehouse's `10.20.8.0/22` while the CE routers advertise only `10.20.0.0/16` over ExpressRoute.
2. **The local network gateway's *Address space* still holds prefixes** from before BGP was enabled. The VPN FAQ says these become **static routes on the gateway**, in addition to BGP. A `/24` there beats a `/16` from ExpressRoute.
3. **On-premises has no tie-breaker for Azure-bound traffic.** By default the firewall's local preference is 100 for both paths, so the CE-versus-firewall choice falls to lower BGP tie-breakers. Learn's own example sets local preference 150 on ExpressRoute routes for exactly this reason.

Cause 1 or 2 moves the **Azure-to-on-premises** direction. Cause 3 moves the **on-premises-to-Azure** direction. Either way the latency doubles, because flows now cross the internet and an IPsec hop.

How to prove it:

- Run `az network nic show-effective-route-table` on a VM that talks to the warehouse. The warehouse prefix shows next hop *VirtualNetworkGateway* with the VPN gateway's peer addresses, and a longer mask than the ExpressRoute route.
- Diff the learned routes on the two gateways. Any VPN-learned prefix inside an ExpressRoute aggregate is a suspect. Check routes with origin *Network* (static) as well as *EBgp*.
- On-premises, `show route` for the Azure prefixes shows which next hop is active, and its local preference.
- Split `TunnelEgressBytes` by connection: the 40% sits on the tunnels serving the warehouse.

**2. Production architectural fix**

1. **Mitigate in Azure today.** Remove the stale static prefixes from the local network gateway's address space. With BGP on, Learn says not even the peer `/32` belongs there.
2. **Fix the advertisements on-premises.** Over the VPN, advertise the **same or less specific** prefixes than over ExpressRoute: for example, only the `/16` summary, or exactly the ExpressRoute list. Filter connected-route redistribution on the firewall. The VPN then wins only when ExpressRoute withdraws its routes, which is the whole point of a backup.
3. **Fix the other direction.** Set local preference above 100 (Learn uses 150) on routes learned from the ExpressRoute CEs, on every device that sees both paths.
4. **Keep ExpressRoute paths internally symmetric.** Advertise identical prefixes on both ExpressRoute links, so you don't trade this problem for [Q122](#sa-m03/h-q122-asymmetric-return-path-across-two-expressroute-circuits)'s.
5. **Guardrails.**
   - Run a nightly job that compares the two gateways' learned routes. It alerts if any VPN-learned prefix is more specific than ExpressRoute's covering route, or if any static route appears.
   - Alert when VPN `TunnelAverageBandwidth` exceeds a near-zero baseline while ExpressRoute `BgpAvailability` is 100%.
   - Run a quarterly failover test, so the backup really works. Learn notes that an unmaintained passive path tends to fail alongside the primary.

```bash
# Shape only — check the current docs
az network vnet-gateway list-learned-routes -g rg-hub -n vpngw-hub \
  --query "value[?origin=='Network' || starts_with(network,'10.20.')]" -o table
az network vnet-gateway list-learned-routes -g rg-hub -n ergw-hub \
  --query "value[?starts_with(network,'10.20.')]" -o table
# Then remove the stale prefixes from the local network gateway Address space in IaC
```

**3. Key trade-offs**

- **Summary-only over VPN** keeps the backup simple, but during a failover every subnet funnels through tunnels sized for a fraction of ExpressRoute.
- **Identical prefixes on both** gives precise failover, but on-premises must keep two advertisement lists in sync. Generate both from one source in Git.
- **Deliberate more-specifics over VPN** are valid when a small site truly should use VPN. Document each one as an exception, or the next engineer reads it as a bug.
- In **Virtual WAN**, hub routing preference (ExpressRoute, VPN or AS path) adds another control. Learn also notes that a VPN site can win at the Microsoft edge after a failover unless its AS path is longer.

#### Follow-up question and quick answer

> **Follow-up:** Why not just prepend the AS path on the VPN advertisements?
>
> **Quick answer:** Prepending only breaks ties between prefixes of equal length. Longest-prefix match is decided before AS path is ever considered, so a prepended `/22` still beats an un-prepended `/16`. Fix the prefix lengths first; prepending is defence in depth after that.

> 🔗 **Go deeper:** [VPN as ExpressRoute backup: how the failover really works](#az-hub-spoke/h-vpn-as-expressroute-backup-how-the-failover-really-works) · [How a packet really flows: system routes, UDRs and effective routes](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes)

### Q129. 900 stores outgrow a single VPN Gateway

> **Scenario.** A grocery chain connects 900 stores to Azure over site-to-site VPN into a single VPN Gateway. On the busiest trading weekend, tunnels flap, point-of-sale sync lags by 20 minutes and the gateway's throughput graph shows a flat ceiling. What limits did you hit, and how do you redesign branch connectivity?

#### Architectural answer

**1. Root cause / core challenge**

Start with the arithmetic. Learn caps a VPN Gateway at **30** S2S tunnels on VpnGw1AZ–3AZ, and **100** on VpnGw4AZ/5AZ. Above that, it says to use Virtual WAN. So 900 stores can't each have a tunnel. In practice they reach the gateway through regional concentrators or a carrier aggregation point, so a few dozen tunnels each carry dozens of stores.

That design hits four ceilings at once:

1. **Aggregate throughput per SKU.** The benchmarks run from 650 Mbps (VpnGw1AZ) to 10 Gbps (VpnGw5AZ). The flat line on *Gateway S2S Bandwidth* (`AverageBandwidth`) is that benchmark.
2. **Per-tunnel throughput and PPS.** A tunnel peaks at about 2.3 Gbps with GCMAES256, and much less with AES256/SHA256 (about 500–700 Mbps). Point-of-sale traffic is small packets, so PPS (*Tunnel Peak PPS*) runs out before bandwidth does.
3. **Flows.** Learn's limit is 250k 5-tuple flows per gateway, in each direction. Thousands of tills, payment terminals and scanners add up.
4. **Concentration.** When a fat tunnel saturates, IKE DPD and BGP keepalives queue behind data. The tunnel or BGP session drops and dozens of stores go dark together. That's your "flapping", and the sync backlog grows on every retry. Treat this mechanism as likely and confirm it from the logs.

How to prove it:

- `AverageBandwidth` is pinned at the SKU benchmark. `TunnelPeakPackets` per connection plateaus, and `TunnelIngressPacketDropCount` climbs.
- `InboundFlowsCount` approaches 250k.
- `TunnelDiagnosticLog` disconnects and `RouteDiagnosticLog` BGP events line up with the saturation.

```kusto
// Shape only — check column names in your workspace
AzureDiagnostics
| where Category == "TunnelDiagnosticLog" and OperationName has "Disconnected"
| summarize drops = count() by remoteIP_s, bin(TimeGenerated, 15m)
| order by drops desc
```

**2. Production architectural fix**

1. **Mitigate this weekend.**
   - Move to VpnGw5AZ if you aren't there already. Learn supports most same-family upgrades.
   - Set GCMAES256 IPsec policies on the aggregation tunnels.
   - Split the busiest concentrators across more tunnels.
   - Throttle non-urgent sync (price files, images) at the store until the peak passes.
2. **Redesign on Virtual WAN.** A Standard hub's S2S VPN gateway supports **1,000 connections**, each up to four links of two active-active tunnels. It allows up to 2,000 IPsec tunnels and **20 Gbps** of aggregate VPN throughput per hub. You buy capacity in scale units of 500 Mbps.
   - **Give every store its own connection.** One store's ISP failure stays one store's problem.
   - **Use two hubs.** For example, split the estate by geography, or deploy multiple hubs in one region. 900 stores × 2 tunnels = 1,800 tunnels, which fits one hub but leaves no headroom and one blast radius.
   - **Size the scale units from data.** For example (illustrative), a weekend peak of 4 Mbps × 450 stores = 1.8 Gbps per hub, or 4 scale units. Provision 8 to leave headroom.
3. **Automate onboarding with SD-WAN.** At 900 sites, hand-built IPsec doesn't scale operationally. Virtual WAN CPE partners automate site creation, configuration download and tunnel setup. Use dual ISP links per store, so a single circuit failure never drops a till.
4. **Make point-of-sale sync tolerant.** Store-and-forward with idempotent replay, plus a priority queue that sends transactions before catalogue updates. Network capacity shouldn't be the only thing standing between a busy Saturday and a 20-minute lag.
5. **Guardrails.**
   - Alert at 70% of hub VPN throughput, per-tunnel PPS and flow counts.
   - Load-test the hub before peak trading periods.
   - Keep store sites, links and policies in IaC, so adding store 901 is a pull request.

**3. Key trade-offs**

| Option | Gain | Cost or risk |
|---|---|---|
| Bigger VPN Gateway | Quick, no redesign | Still 100 tunnels and 10 Gbps at most; concentration risk stays |
| Virtual WAN S2S | 1,000 connections per hub, per-store tunnels, managed transit | Hub, scale-unit and connection charges (check the pricing page); a migration project |
| SD-WAN partner integration | Zero-touch onboarding, link steering | Licences and vendor lock-in |
| ExpressRoute for regional hubs | Predictable capacity for aggregation points | Circuit cost; stores still need last-mile resilience |

#### Follow-up question and quick answer

> **Follow-up:** Security wants every store-to-Azure flow inspected by Azure Firewall in the hub. What changes?
>
> **Quick answer:** Turn on routing intent with a private policy, so branch traffic crosses the hub firewall (see [Q104](#sa-m03/h-q104-routing-intent-strands-spokes-behind-a-spoke-nva) for its prerequisites). Size the firewall for the weekend peak as well as the VPN scale units, because it becomes the next flat line.

> 🔗 **Go deeper:** [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job) · [Hard boundaries, quotas and limits](#az-hub-spoke/h-hard-boundaries-quotas-and-limits) · [Q37. Virtual WAN vs a customer-managed hub](#az-interview-tier2/h-q37-what-is-virtual-wan-and-when-would-you-choose-it-over-a-customer-managed-hub-and-spoke)

### Q130. Large transfers hang over site-to-site VPN

> **Scenario.** A factory's IoT gateways reach Azure over site-to-site VPN. Pings and small API calls work, but large telemetry batches and SQL result sets hang mid-transfer, with no errors in the application logs. What is the root cause, and what do you change on each side of the tunnel?

#### Architectural answer

**1. Root cause / core challenge**

The pattern is classic: small packets pass and full-size packets vanish. That's an **MTU black hole**.

IPsec adds a new IP header, ESP header and trailer, an integrity check and, behind NAT, a UDP header: tens of bytes (illustratively about 60–80 with AES-GCM and NAT-T). A 1,500-byte inner packet no longer fits a 1,500-byte path.

The handshake, pings and small API calls fit. The first full-size segment of a big batch or result set doesn't. Then one of three things happens:

- **The device fragments the ESP packet.** The VPN FAQ is explicit: IP fragmentation "is not supported" for ESP packets or anything encapsulated in the tunnel, so Azure drops the pieces. Azure also drops out-of-order fragments at VMs by default.
- **DF is set and the ICMP *Fragmentation Needed* message is blocked** by a firewall. The sender never learns to shrink its packets.
- **TCP retransmits the same oversized segment** until a timeout. The app sees a stalled socket, not an error.

Why doesn't Azure's clamping save you? The Azure VPN Gateway clamps TCP MSS **bidirectionally**: to 1,360 bytes over the internet (1,340 for IPv6), and 1,250 over ExpressRoute. But clamping only works when the path has room for 1,400-byte inner packets plus overhead. Factory uplinks often have a lower MTU: LTE, PPPoE or a provider overlay. And clamping does nothing for UDP or other non-TCP payloads.

How to prove it:

- Ping with DF set and walk the size up: `ping -M do -s 1372 <vm-ip>` (Linux) or `ping -f -l 1372` (Windows). The largest size that works, plus 28, is your real path MTU.
- Capture on both ends. You'll see the SYN carrying an MSS of 1460 or the clamped value, then repeated retransmissions of full-size segments, and no ICMP coming back.
- Metrics: `TunnelIngressPacketDropCount` and `TunnelEgressPacketDropCount` rise in step with large transfers.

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

1. **Factory side first, because that's where the small MTU lives.**
   - On the tunnel interface, set **TCP MSS clamping to 1,350 and the interface MTU to 1,400**. That's Learn's recommendation for Azure.
   - If the uplink's MTU is below 1,500, lower both by the difference. Measure it with the DF ping on the underlay, not on the tunnel.
   - Allow ICMP type 3 code 4 through the factory firewalls, so PMTUD works for anything not clamped.
2. **Azure side.**
   - Leave VM MTUs at the 1,500 default. Learn advises against raising them, so revert any jumbo-frame experiment.
   - Let the gateway's clamping work, which means making sure TCP SYNs really cross the gateway. Asymmetric paths through an NVA can bypass it.
   - Allow *Fragmentation Needed* in NSG and firewall rules for the factory ranges.
3. **Non-TCP payloads.** Cap UDP-based telemetry (for example, CoAP or a custom UDP protocol) at the application, below the measured path MTU minus headers. Or move bulk uploads to HTTPS over TCP, where clamping applies.
4. **Verify** with the DF ping sweep and a 1 GB transfer; drops should fall to near zero.
5. **Guardrails.**
   - Add MTU and MSS settings to the VPN device's golden configuration.
   - Run a synthetic large-payload test after every WAN change.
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

- **A lower MSS** costs a few per cent of goodput through extra headers per byte. That's trivial compared with a hang.
- **Relying on PMTUD alone** is fragile: one firewall that drops ICMP brings the black hole back. Clamp **and** allow ICMP.
- **Raising the underlay MTU** is the cleanest fix, but it depends on the provider and rarely exists on LTE.
- **Fragment-before-encrypt** options on some devices still produce fragments inside the tunnel, which Azure doesn't support, so don't use them as the fix.

#### Follow-up question and quick answer

> **Follow-up:** The same factory later moves to VPN over ExpressRoute private peering. Do the numbers change?
>
> **Quick answer:** Yes. Learn lists the gateway's clamp as 1,250 bytes for VPN over an ExpressRoute gateway, and ExpressRoute gateways take at most 1,400-byte packets with no fragments (see [Q125](#sa-m03/h-q125-400-tb-transfer-stalls-below-a-10-gbps-circuit)). Re-run the DF sweep and lower the device clamp to match.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [VPN Gateway](#azs-networking/h-vpn-gateway)

### Q131. Single on-premises tunnel on an active-active gateway

> **Scenario.** An airline's Azure VPN Gateway is active-active, but the on-premises firewall was configured with only one tunnel. Roughly once a month, crew-scheduling users lose access for about 90 seconds at unpredictable times. What is causing it, and how do you make planned Azure maintenance invisible?

#### Architectural answer

**1. Root cause / core challenge**

Active-active is a contract with two halves. Azure kept its half: each gateway instance has its own public IP and builds its own IPsec tunnel. Learn is explicit that you "still need to configure your on-premises VPN device" to accept or establish **two** tunnels. The firewall built one, to instance 0.

When Azure runs planned maintenance on instance 0, that tunnel drops. Learn says the on-premises device should then withdraw the routes for that tunnel and switch to the other active tunnel. There is no other tunnel, so crew scheduling is dark until instance 0 reboots and IKE re-keys. That is your 90 seconds. Ironically, this half-built design does worse than plain active-standby, where Learn quotes 10 to 15 seconds for a planned failover.

"Unpredictable" has a cause too. The VPN Gateway FAQ says you can't get advance notice of network gateway maintenance, and nothing has pinned it to a window.

How to prove it:

- Line up `GatewayDiagnosticLog` (primary changes and maintenance events) and `TunnelDiagnosticLog` (tunnel disconnects with a reason) with the help-desk tickets.
- Split the **Tunnel Bandwidth** metric (`TunnelAverageBandwidth`) by `Instance`. Only one instance ever carries bytes.
- The firewall config shows one IKE peer and static routes, with no BGP.

**2. Production architectural fix**

1. **Build the second tunnel.** Add a tunnel on the firewall to the gateway's second public IP, with the same pre-shared key and IPsec/IKE policy. On the Azure side, both tunnels belong to the same connection, so Azure needs no change.
2. **Run BGP over both tunnels.** Peer with both of the gateway's BGP peer addresses and advertise the same on-premises prefixes on each. When one tunnel dies, its routes are withdrawn and traffic moves to the survivor. Use ECMP on the firewall if it supports it. Without BGP, failover depends on the vendor's tunnel monitoring and static-route metrics, which is slower and harder to prove.
3. **Go dual-redundant if the firewall is a single box.** Learn's most reliable option is two on-premises devices: two local network gateways, two connections, unique BGP peer IPs, and four tunnels in a full mesh.
4. **Pin maintenance to a window as well.** Create a maintenance configuration with the **Network gateways** scope, in the gateway's region. The window must be at least 5 hours and recur daily, and it can take up to 24 hours to take effect. It doesn't cover host updates or critical security fixes, so it reduces blips; only the second tunnel removes them. If an ExpressRoute gateway coexists, give it a separate window.
5. **Rehearse the failure on purpose.** In a change window, reset one instance at a time and measure the gap with Connection Monitor from the crew-scheduling subnet. Then repeat on the other instance and on each on-premises device.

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

6. **Guardrail.** Alert when `BgpPeerStatus`, split by `Instance`, shows any instance without a peer for 5 minutes. A half-built active-active gateway then pages someone on day one, not after the first outage.

**3. Key trade-offs**

- **Asymmetry.** Learn notes that Azure spreads flows over both tunnels, and on-premises may pick a different one. A stateful firewall cluster must share session state across both tunnels, or sessions drop.
- **BGP** is a new skill for some firewall teams. Static routes avoid it, but failover is then vendor-dependent and slower.
- **Cost** is small: active-active has no extra charge beyond the second public IP.
- **Maintenance windows** cut surprise, not risk.

#### Follow-up question and quick answer

> **Follow-up:** Would switching the gateway back to active-standby have been the quicker fix?
>
> **Quick answer:** It would shrink planned blips to Learn's 10 to 15 seconds, because the standby takes over the single tunnel endpoint. But it leaves the firewall and its one tunnel as single points of failure. Two tunnels with BGP make planned maintenance a non-event, so fix the firewall, not the gateway.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Tuesday, 02:10: the VPN that dropped during the backup window](#az-hub-spoke/h-tuesday-02-10-the-vpn-that-dropped-during-the-backup-window) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

### Q132. Certificate P2S to Entra ID with Conditional Access

> **Scenario.** An education provider runs point-to-site VPN with certificate authentication for 5,000 staff. A contractor's laptop with an exported client certificate is stolen, and revoking access takes a day. How do you redesign remote access with Entra ID, MFA and Conditional Access, and what breaks during the move?

#### Architectural answer

**1. Root cause / core challenge**

With Azure certificate authentication, the gateway checks only that the client certificate chains to an uploaded root. Whoever holds the exported certificate and its private key *is* the user. There's no password, no second factor and no device check. Revocation means adding the certificate's thumbprint to the gateway's revoked list. That's a manual change, and a day of tickets and approvals sat in front of it.

So the defect isn't speed. It's that the credential is a copyable file with no identity behind it. At 5,000 users, every lost laptop repeats the same race.

How to prove it:

- `P2SDiagnosticLog` records connection source information for OpenVPN and IKEv2. Search it for the stolen certificate's subject after the theft.
- The point-to-site configuration shows one root and an empty, or stale, revoked list.

**2. Production architectural fix**

1. **Contain today.** Add the stolen certificate's thumbprint to the revoked list now; that's minutes, not a day. Check whether the laptop also held the root's private key. If it did, rotate the root, because every certificate it signed is suspect.
2. **Check the prerequisites.** Entra ID authentication needs a route-based gateway that isn't the Basic SKU. It works only with the **OpenVPN** tunnel type and the **Azure VPN Client**.
3. **Use the Microsoft-registered audience.** Set the audience to `c632b3df-fb67-4d84-bdcf-b95ad541b5c8`. That needs no app registration in your tenant and no admin consent. The older manually registered audience (`41b23e61-…` in Azure Public) retires on 31 March 2028, so don't start a new design on it. A gateway holds one audience at a time.
4. **Run both methods in parallel.** Learn allows the tunnel types "IKEv2 and OpenVPN" with "Microsoft Entra ID and Azure Certificate". Entra ID then uses OpenVPN, and certificate users keep working while you migrate in rings.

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

5. **Add Conditional Access.** Target the **Azure VPN Client** app with a policy that requires MFA, ideally a phishing-resistant authentication strength. Set **User assignment required** and assign staff and contractor groups separately. Conditional Access needs Entra ID P1 or higher for every user in scope.
6. **Deploy the client.** Push the Azure VPN Client and `azurevpnconfig.xml` through Intune, one ring at a time, and watch `P2SDiagnosticLog` for failures.
7. **Close the old door.** Once the last ring is on Entra ID, remove certificate authentication and the IKEv2 tunnel type, then delete the root. Until then, anyone holding a certificate still bypasses MFA.

The new leaver path is to disable the account and revoke its sessions. The VPN FAQ says the client renews its token roughly every hour, so an established tunnel can outlive the disable by up to that long. Include that in the runbook.

**What breaks:**

- **Native OS clients.** Built-in Windows and macOS VPN clients can't do Entra ID authentication.
- **Windows 10.** Learn supports the Azure VPN Client for Windows only on Windows 11.
- **Linux.** The Azure VPN Client for Linux (Preview) retired on 31 August 2026.
- **Mobile.** Learn lists Entra ID clients for Windows and macOS only, so iPads and phones lose access.
- **Short sign-in frequency.** An aggressive sign-in frequency policy makes tunnels drop and prompt mid-lesson.
- **DNS.** The client applies DNS through NRPT rules; see [Q121](#sa-m03/h-q121-p2s-contractors-cannot-resolve-a-private-key-vault).

**3. Key trade-offs**

| Choice | Gain | Cost |
|---|---|---|
| Entra ID with Conditional Access | MFA, group scoping, revoke-by-identity | OpenVPN and the Azure VPN Client only; P1 licences |
| Keep certificates for the excluded devices | Linux and mobile keep working | A second, weaker door to govern |
| RADIUS with NPS and the Entra MFA extension | Native clients plus MFA | NPS servers to run and patch |

#### Follow-up question and quick answer

> **Follow-up:** 150 Linux engineers and the iPad-based trainers can't use Entra ID authentication. What do you do?
>
> **Quick answer:** Don't leave certificates on the main gateway for them. Give them a separate, small path with short-lived per-user certificates from an enterprise PKI and automated revocation, or RADIUS with MFA. Better still, move their real need (admin access, a training portal) to Bastion or a private web app behind Entra ID.

> 🔗 **Go deeper:** [Conditional Access: the sign-in policy engine](#sec-entra-authz/h-conditional-access-the-sign-in-policy-engine) · [MFA, authentication strengths and phishing-resistant methods](#sec-entra-authz/h-mfa-authentication-strengths-and-phishing-resistant-methods)

### Q133. Encrypting 8 Gbps of cardholder data over ExpressRoute

> **Scenario.** A card-payments company sends cardholder data over ExpressRoute private peering, and its QSA notes the circuit does not encrypt traffic by default. Which encryption option do you choose for 8 Gbps of steady traffic, and what does it cost you in throughput, operations and failover design?

#### Architectural answer

**1. Root cause / core challenge**

The QSA is right: Learn states that ExpressRoute traffic isn't encrypted by default. "Private" means not on the internet. It doesn't mean encrypted, and the frames still cross a provider's network and cross-connects. PCI DSS requirement 4 is framed around open, public networks, so whether a private circuit needs link encryption is the QSA's call. Assume they'll ask for it.

The three options encrypt **different segments**, which is the real decision:

- **MACsec** (layer 2) protects only the physical link between your routers and Microsoft's edge routers. It needs **ExpressRoute Direct**; provider circuits can't use it.
- **IPsec over private peering** (layer 3) runs end to end from your VPN device to an Azure VPN gateway, through the circuit.
- **TLS** (application layer) runs end to end from client to service, on every hop, including inside Azure.

The hidden limit is IPsec throughput. Learn's per-tunnel figure for VpnGw4AZ and VpnGw5AZ is 2.3 Gbps with GCMAES256. For 8 Gbps you need at least four tunnels (8 ÷ 2.3 ≈ 3.5), on a SKU whose aggregate benchmark is 10 Gbps, and that benchmark isn't a guarantee. Lose one instance to maintenance and half the tunnels go with it: roughly 4.6 Gbps left for an 8 Gbps load.

**2. Production architectural fix**

1. **Map the flows first.** Use ExpressRoute Traffic Collector (sampled at 1 in 4,096) and VNet flow logs to list every cardholder flow by port. Most will already be TLS, such as HTTPS APIs and SQL with encryption. The rest is the real problem: file transfers, replication, legacy protocols.
2. **Make TLS the primary control.** Require TLS 1.2 or later on every cardholder flow, use mTLS between services, and audit minimum TLS on PaaS with Azure Policy. TLS scales with the hosts, has no gateway ceiling and is the evidence a QSA can test end to end.
3. **Add MACsec if you're on ExpressRoute Direct.** It runs in hardware with no performance cost on Microsoft's side, and it encrypts everything on the port, including BGP.
   - Keep the CAK and CKN in Key Vault with soft delete on. Don't put that vault behind a private endpoint, or the ExpressRoute management plane can't read it.
   - Use GCM-AES-256. XPN ciphers are only for ports of 40 Gbps and above.
   - Enable **SCI** if your routers are Cisco.
   - Enable one link at a time after moving traffic to the other.
4. **Use IPsec only for the residue.** Tunnel the few non-TLS flows; don't tunnel all 8 Gbps. Turn on gateway private IPs and *Use Azure Private IP Address* on the connection. Advertise **more specific prefixes** for those subnets over the VPN BGP session than over ExpressRoute. Learn warns that if the same prefix is on both, Azure picks ExpressRoute, unencrypted.
5. **Guard against silent downgrade.** Alert on `BgpRoutesLearned` for the VPN connection and check effective routes daily. A withdrawn VPN prefix means traffic falls back to plain ExpressRoute with no error.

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

| Option | Segment covered | Throughput | Operations | Failover |
|---|---|---|---|---|
| MACsec | Your edge to Microsoft's edge | No loss on Microsoft's side | ExpressRoute Direct only; pre-shared keys; a key mismatch drops the link with no fallback | Rotate per link; each link must carry full load |
| IPsec over ExpressRoute | VPN device to VNet | 2.3 Gbps per tunnel; 10 Gbps aggregate benchmark | BGP prefix engineering; size the ExpressRoute gateway too | Half the tunnels go with one instance |
| TLS | End to end | Scales with the hosts | Certificate lifecycle; proving coverage | None at network level |

My choice: TLS everywhere, MACsec where ExpressRoute Direct exists, IPsec only for named exceptions.

#### Follow-up question and quick answer

> **Follow-up:** MACsec key rotation is due. How do you rotate without an outage?
>
> **Quick answer:** You can't make it atomic: Learn supports pre-shared key mode only, and a mismatch drops connectivity with no unencrypted fallback. Drain traffic to link 2, update the key on your router and on link 1 through the API, confirm ARP and BGP, then repeat for link 2. That gives zero downtime, provided each link can carry the full 8 Gbps on its own.

> 🔗 **Go deeper:** [Hybrid connectivity: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute) · [Q125. 400 TB transfer stalls below a 10 Gbps circuit](#sa-m03/h-q125-400-tb-transfer-stalls-below-a-10-gbps-circuit)

### Q134. Replacing an underused ExpressRoute circuit with VPN

> **Scenario.** A SaaS company pays for a 10 Gbps ExpressRoute circuit that runs at 6% utilisation. The CFO wants to replace it with site-to-site VPN to save money. Customers have a 50 ms latency SLA and there is a nightly bulk sync. What do you recommend, and what data would change your answer?

#### Architectural answer

**1. Root cause / core challenge**

The CFO has found a real problem but proposed the wrong fix. 6% of 10 Gbps is 600 Mbps **on average**, and averages hide the two things that matter here: the nightly sync peak and latency variance.

The trade isn't really "ExpressRoute versus VPN". It's "the wrong-sized circuit versus a path with no latency guarantee". The ExpressRoute FAQ promises lower and more consistent latency than internet paths. VPN Gateway's own SKU page says its benchmarks aren't guaranteed "due to Internet traffic conditions". A 50 ms customer SLA on an internet tunnel is a bet on other people's networks.

The sync is the second constraint. Learn's best per-tunnel figure is 2.3 Gbps (VpnGw4AZ and VpnGw5AZ with GCMAES256), and a single flow stays in one tunnel. Illustratively, 5 TB in a 6-hour window is 40,000 Gb ÷ 21,600 s ≈ 1.85 Gbps sustained. One tunnel might carry that. If the sync tool runs a few large flows, it won't.

So the real waste is the circuit **size**, and the fix is to right-size it, not replace it.

**2. Production architectural fix**

1. **Get the data (about two weeks).**
   - Export circuit metrics through diagnostic settings. Use 1-minute `BitsInPerSecond` and `BitsOutPerSecond` for P95, P99 and the peak during the sync window.
   - Learn's column notes say `Total` sums the two MSEEs.
   - Get monthly **egress** GB for the metered-versus-unlimited decision.
   - Run Connection Monitor tests over the circuit and over a trial VPN to the same hosts, and compare P99 latency, not the mean.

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

2. **Right-size by rebuilding; you can't shrink in place.** Learn is explicit: you can increase bandwidth without downtime but not reduce it. A smaller circuit means a new circuit, a migration of connections and the deletion of the old one with the provider. Billing starts when the service key is issued, so time the order to the provider's readiness. Size for the P99 plus the sync peak plus growth headroom, not the average.
3. **Pick the data plan from the egress numbers.** Metered bills outbound data; Unlimited includes it. You can move Metered to Unlimited in place, but not back, so a circuit already on Unlimited can only become Metered through the rebuild. If your Azure region is in the same metro as the peering location, price **ExpressRoute Local**, which includes egress in the circuit price. Do every comparison on the [ExpressRoute pricing page](https://azure.microsoft.com/pricing/details/expressroute/); I won't quote numbers that change.
4. **Use the savings for resilience.** Today's single circuit at one peering location has no protection against a location failure. Add an active-active site-to-site VPN as backup (see [Q131](#sa-m03/h-q131-single-on-premises-tunnel-on-an-active-active-gateway)), or price a second, smaller circuit at another location.
5. **Shape the sync.** Throttle it or spread it across the window so peaks don't set the circuit size.

**3. Key trade-offs**

| Option | Latency predictability | Bulk sync | Main cost driver |
|---|---|---|---|
| Keep 10 Gbps | High | Plenty of headroom | Paying for unused capacity |
| Right-sized circuit plus VPN backup | High | Sized to the measured peak | Overlap months during the rebuild |
| VPN only | Internet-dependent | Per-tunnel and per-flow ceilings | Gateway SKU plus internet egress |

**What would change my answer:**

- If customers' 50 ms traffic never crosses the circuit (it reaches Azure over the internet) and only back-office sync uses it, VPN-only becomes defensible.
- If P99 or the sync peak is close to today's 10 Gbps, keep the size.
- If a regulator requires a private path, VPN is out.

#### Follow-up question and quick answer

> **Follow-up:** The CFO asks why you can't just shrink the circuit next week.
>
> **Quick answer:** Because ExpressRoute doesn't support downgrading bandwidth. It's a new circuit with the provider, a parallel run while connections move, then deprovisioning the old one. Unlimited can't drop to Metered in place either. Plan it as a small migration project with a few weeks of overlap, not a configuration change.

> 🔗 **Go deeper:** [VPN as ExpressRoute backup: how the failover really works](#az-hub-spoke/h-vpn-as-expressroute-backup-how-the-failover-really-works) · [Q36. VPN Gateway vs ExpressRoute](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient)

## Outbound connectivity, NAT Gateway and SNAT exhaustion (Q135–Q142)

### Q135. SNAT exhaustion on App Service payment calls

> **Scenario.** Your App Service makes thousands of outbound HTTPS calls per minute to a payment partner and suddenly starts failing with intermittent `SocketException` errors even though CPU is at 15%. What Azure networking limit did you hit, and how do you configure Azure NAT Gateway to fix it?

#### Architectural answer

**1. Root cause / core challenge**

The app isn't busy; it's **waiting for a port**. Multi-tenant App Service sends internet traffic through shared SNAT on Azure-managed load balancers. Learn sets out the rules:

- Each instance starts with **128** preallocated SNAT ports.
- They're used up by repeated connections to the **same address and port**, which a single payment partner on `:443` is.
- A closed connection's port is reclaimed only after **four minutes**.

Illustratively, at 3,000 calls a minute across 3 instances, with a new connection per call, each instance needs about 1,000 × 4 = 4,000 ports in hold-down, against 128. New connects block until a port frees up, time out, and surface as `SocketException` while CPU idles. The usual trigger is a new `HttpClient` per request, so every call opens a fresh TLS connection.

How to prove it:

- **Diagnose and solve problems → SNAT Port Exhaustion** shows allocation per instance. Learn's guidance is to stay below 128. There's no SNAT metric to alert or autoscale on.
- The **TCP connections** detector separates the per-worker TCP limit from SNAT.
- Application Insights shows dependency failures only to the partner's host, and the code creates `new HttpClient(` per request.

**2. Production architectural fix**

1. **Mitigate now.** Scale out: each instance brings its own 128 ports. Learn suggests staying under about 100 outbound connections per instance per remote endpoint.
2. **Fix connection reuse (the real fix).** Use a typed client from `IHttpClientFactory`, or one long-lived `HttpClient` on a `SocketsHttpHandler`. Set `PooledConnectionLifetime` so DNS changes are still picked up. Set `PooledConnectionIdleTimeout` **below 4 minutes**, so the pool never reuses a connection that NAT has already timed out. A pool of tens of keep-alive connections replaces thousands of handshakes.
3. **Add NAT Gateway for headroom and a stable IP.**
   - **Regional VNet integration** into a dedicated subnet. Learn says a `/26` covers a single plan's maximum scale.
   - **Route all traffic**, using `outboundVnetRouting.allTraffic=true`. The legacy `vnetRouteAllEnabled` still works.
   - Attach a NAT gateway to that subnet. Choose **StandardV2**, which is zone-redundant (Standard is zonal).
   - Each public IP gives 64,512 SNAT ports, up to 16 IPs. What binds here is **50,000 concurrent connections per public IP to the same destination**, so size the IPs by peak concurrency to the partner.
   - A port freed by FIN can be reused for the same destination after about 65 seconds, not 4 minutes.
4. **Get the partner's allowlist done first.** Egress moves from App Service's shared outbound addresses to the NAT IPs. A public IP prefix lets you add capacity without another allowlist change.
5. **Keep Azure traffic off SNAT.** Learn requires Storage traffic to use private or service endpoints when App Service uses NAT Gateway. Do the same for SQL and Key Vault; private endpoints have no SNAT limit.
6. **Guardrails.** Alert when the NAT gateway's `SNATConnectionCount` with `ConnectionState` = Failed is above 0. Keep the 4-minute idle timeout. Ban per-request `HttpClient` with an analyser rule.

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

- **Connection pooling** is free and fixes the cause. NAT Gateway without it only raises the ceiling you'll hit next.
- **NAT Gateway** adds an hourly charge plus data processing, a subnet to size and an allowlist change. In return you get a dedicated, auditable egress IP.
- **Azure Firewall instead** gives you egress inspection and FQDN rules, at higher cost and with its own SNAT ports to plan. Choose it when security requires inspected egress.

#### Follow-up question and quick answer

> **Follow-up:** After the NAT cutover, a few calls fail with connection resets every morning. Why?
>
> **Quick answer:** Pooled connections sat idle overnight for longer than the NAT gateway's 4-minute idle timeout. NAT dropped the flows and answered the next packet with a TCP reset. Set `PooledConnectionIdleTimeout` below 4 minutes, or send TCP keepalives, rather than raising the NAT timeout.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Code: HttpClient connection pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) · [Q5. Scale out or move to Premium v4](#sa-m01/h-q5-scale-out-or-move-to-premium-v4)

### Q136. Late-2026 VNet with no outbound path

> **Scenario.** A batch-analytics team builds a new VNet in late 2026 for a VM scale set. The VMs cannot download packages, reach Windows Update or activate, while identical VMs in a 2023 VNet work and nothing is blocked in the NSGs. What changed in Azure, and which explicit egress option do you pick?

#### Architectural answer

**1. Root cause / core challenge**

Nothing is blocked, but nothing provides egress either. With the networking API released after 31 March 2026, subnets in **new** VNets get `defaultOutboundAccess=false`: they are private subnets. Existing VNets weren't changed, so in the 2023 VNet the property is `null` and its VMs still get an implicit, Microsoft-owned outbound IP. NSGs only filter traffic; they can't create a SNAT path. Effective routes still show `0.0.0.0/0` to `Internet`, so the network looks healthy.

Learn names the casualties: in a private subnet, activating or updating Windows needs an explicit outbound method. Two details make the symptoms confusing:

- **Same-region Azure Storage is still reachable** without explicit egress. Input data staged in blobs loads, while `pip install` and Windows Update time out.
- **Activation must come from an Azure public IP**, according to Learn's KMS article. Sending the traffic on-premises over ExpressRoute won't fix activation.

Flexible scale-set instances never get default outbound access anyway; [Q32](#sa-m01/h-q32-private-subnet-strands-a-new-scale-set) covers that template trap. This answer is about the estate-level egress choice.

How to prove it:

- `az network vnet subnet show ... --query defaultOutboundAccess` returns `false` on the new subnet and `null` on the old one.
- On an instance, `Test-NetConnection azkms.core.windows.net -Port 1688` fails, while a connection to the regional storage account's blob endpoint succeeds.

**2. Production architectural fix**

1. **Don't switch the subnet back to non-private.** It brings back an IP you don't own that can change without notice.
2. **Decide with one question: must internet egress from this spoke be inspected and logged?**
   - **Yes** (usual in a landing zone). Add a UDR that sends `0.0.0.0/0` to the hub Azure Firewall. Allow the `WindowsUpdate` FQDN tag, TCP 1688 to the two documented KMS addresses, and the package repositories by FQDN. The firewall leaves Azure from an Azure public IP (its own, or a NAT gateway on its subnet; see Q137), so activation works.
   - **No.** Attach NAT Gateway StandardV2 to the scale-set subnet. It needs no route table, it's zone-redundant, each IP gives 64,512 SNAT ports, and partners get static IPs.
   - **Not load balancer outbound rules** (no public load balancer here, and you'd manage SNAT ports per instance), and **not instance public IPs** (inbound attack surface on every node).
3. **Stop every node fetching the same bytes from the internet.** Through a firewall, a scale-out burst means paying data processing on the same packages for every instance. Bake runtimes into an Azure Compute Gallery image, and serve packages from a private feed reached through a private endpoint. Internet egress then shrinks to OS updates, activation and the long tail.
4. **Remove the old bypass routes.** Spokes copied from older forced-tunnel designs often carry KMS or service-tag routes with next hop `Internet`. Learn says these break in a private subnet unless the source also has an explicit outbound method. Replace them with firewall rules.
5. **Guardrail.** The subnet module can't be deployed without an egress association, and a post-deployment smoke test runs `slmgr /ato`, a Windows Update scan and a package fetch.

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
| UDR to the hub firewall | FQDN control, central logs, one egress policy | Per-GB processing on bursty downloads, rule upkeep, an extra hop |
| NAT Gateway StandardV2 | Simplest, zone-redundant, large SNAT pool | No FQDN filtering; not offered in a few regions |
| Private feeds and baked images | Faster, internet-independent scale-out | An image pipeline and a feed to run |

#### Follow-up question and quick answer

> **Follow-up:** Can you keep `0.0.0.0/0` on the firewall but let Windows Update bypass it to save cost?
>
> **Quick answer:** Only with destination-prefix routes to next hop `Internet`, which in a private subnet also need an explicit method such as a subnet NAT gateway. Windows Update has no small, stable set of documented IPs, so that carve-out can't be maintained; KMS, with two documented IPs, can. Keep Windows Update on the `WindowsUpdate` FQDN tag or an internal update source.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control) · [Q33. Inventory 300 VMs on default outbound](#sa-m01/h-q33-inventory-300-vms-on-default-outbound)

### Q137. Single firewall IP starves SaaS CRM connections

> **Scenario.** A retailer's hub Azure Firewall has one public IP, and at peak about 2% of outbound calls to a SaaS CRM fail to connect. The vendor allowlists your source IPs. Do you add public IPs to the firewall or attach a NAT Gateway, and how do you handle the allowlist?

#### Architectural answer

**1. Root cause / core challenge**

This is SNAT port exhaustion on the firewall, and it is **per destination**. Learn's known-issues page says Azure Firewall gives 2,496 SNAT ports per public IP per backend instance, with two instances by default. That is 4,992 ports per flow tuple (destination IP, destination port and protocol). Scale-out (up to 20 instances) adds ports, but Learn says you can't directly control it.

A SaaS CRM usually answers on a handful of IPs on port 443, so every spoke's calls to it compete for the same few thousand ports.

Illustrative arithmetic: if peak demand is about 5,100 concurrent flows to one CRM IP and the firewall has 4,992 ports, then (5,100 − 4,992) / 5,100 ≈ 2% of new connections can't get a port. 

How to prove it:

- The firewall's **SNAT port utilization** metric peaks exactly when the failures do. Above 95%, the **Firewall health state** metric shows Degraded with reason SNAT port. Learn says new connections may then fail intermittently while existing ones carry on.
- Application rule logs show the CRM as the top destination, and client logs show connect failures, not 4xx or 5xx responses.
- Check the client too: opening a new connection per call, instead of pooling, multiplies the demand.

**2. Production architectural fix**

1. **Order the allowlist change first.** With several public IPs, the firewall picks the source IP **at random**, and so does a NAT gateway. Add an IP the vendor hasn't allowlisted and the 2% becomes a much larger random failure rate. Get written confirmation for the new range, then attach.
2. **Choose the mechanism:**
   - **Add public IPs.** Cheaper and simpler; capacity grows linearly, 2,496 ports per IP per instance. Learn's known-issues page suggests at least five IPs for firewalls prone to SNAT exhaustion. Azure Firewall can't attach a prefix itself, but it can use individual public IPs taken from a public IP prefix. The vendor then allowlists one prefix, not a list.
   - **Attach NAT Gateway StandardV2 to `AzureFirewallSubnet`.** This is the durable fix. Each IP gives 64,512 ports, allocated dynamically, and up to 50,000 concurrent connections per IP to the same destination. Outbound traffic then leaves from the **NAT gateway's** IPs, with no extra UDR and no double NAT; the firewall's own IP still serves DNAT and management. Use StandardV2 with a zone-redundant firewall: a Standard NAT gateway is zonal and becomes the single point of failure.
   - My choice is NAT StandardV2 with a small StandardV2 public IP prefix. It removes the ceiling for every future SaaS destination, not just the CRM. **Exception:** if the hub is a Virtual WAN secured hub, NAT Gateway isn't supported there, so add firewall IPs from a prefix.
3. **Cut over safely.** Attaching NAT to the firewall subnet moves **new** connections to the NAT IPs. Learn warns that existing firewall connections might be interrupted, so do it in a quiet window. Keep the old firewall IP on the vendor's allowlist until flows drain.
4. **Reduce demand.** Make the CRM clients pool and reuse connections, with retries that back off.
5. **Guardrail.** Alert on the **SNAT port utilization** metric well before the 95% mark (for example 80%, tuned from history) and on the NAT gateway's SNAT connection count, split by failed connections. Keep an egress IP register listing which vendors allowlist which ranges.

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
| More firewall IPs | Cheapest, no new resource, works in Virtual WAN | Linear growth; every IP must be allowlisted |
| NAT StandardV2 on the firewall subnet | 64,512 ports per IP, dynamic, zone-redundant | NAT hourly and data charges; new egress IPs; not in secured hubs |
| Fix pooling only | Free | Doesn't help if real concurrency is high |

#### Follow-up question and quick answer

> **Follow-up:** The vendor will allowlist only two IPs. Does that rule out the NAT gateway?
>
> **Quick answer:** No. Two NAT IPs give 2 × 64,512 ports, against 2 × 2,496 per firewall instance, and 50,000 concurrent connections per IP to each destination. Attach exactly those two StandardV2 IPs, not a larger prefix, and record the constraint, so nobody later adds a third IP that the vendor will reject.

> 🔗 **Go deeper:** [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [Q33. Outbound access and SNAT](#az-interview-tier2/h-q33-how-does-outbound-internet-access-work-in-azure-what-is-snat-port-exhaustion-and-why-use-nat-gateway)

### Q138. NAT idle timeout resets pooled partner connections

> **Scenario.** A telecom billing service holds pooled connections to a partner API through a NAT Gateway. After quiet periods of a few minutes, the first request on each connection fails with a reset and retries succeed. What is silently killing the connections, and how do you fix it without disabling pooling?

#### Architectural answer

**1. Root cause / core challenge**

The NAT gateway's **TCP idle timeout** is killing them. It defaults to 4 minutes and can be set from 4 to 120 minutes. When a flow sees no packets for that long, the NAT gateway **silently drops** it, in Learn's words. Nothing tells either end, so the client and the partner both still believe the socket is open. Learn says a TCP RST is sent only when traffic later arrives on a flow that no longer exists, and only to the sender. So the sequence is:

1. The connection idles for more than 4 minutes, and the NAT flow expires silently.
2. The pool hands that socket to the next request. The request hits the NAT gateway, which finds no flow and sends a RST back to the client.
3. The client reports "connection reset". The retry opens a new connection and flow, and succeeds.

The pool's idle limit is longer than the NAT gateway's, so the pool keeps sockets that are already dead. On .NET 6 and later, `SocketsHttpHandler.PooledConnectionIdleTimeout` defaults to 1 minute, so the default would have avoided this. Look for an explicit override, or a different client stack, with a longer idle limit.

How to prove it:

- In a packet capture on the VM, each failure is a request on a connection that had been silent for more than 240 seconds, answered at once by a RST, with no response from the partner.
- `az network nat gateway show --query idleTimeoutInMinutes` returns 4, and the pool's idle setting in code is longer.

**2. Production architectural fix**

1. **Make the pool forget first.** Set the pool's idle limit **below the smallest idle timer on the path**: the NAT gateway's 4 minutes, and any idle limit on the partner's load balancer. Use 60–90 seconds. This alone stops dead sockets being reused.
2. **Keep useful connections alive.** Turn on TCP keepalives with a first probe well under 4 minutes. Learn says keepalives reset the NAT idle timer, need enabling on only one side, and are invisible to the application. For HTTP/2 or gRPC, use the protocol's own keepalive pings as well.
3. **Make the retry safe, not just lucky.** A billing call that fails on a reset may or may not have reached the partner, and in general the client can't tell. Send an idempotency key with every charge request. Allow one immediate retry, on a new connection, for resets on reused sockets. Keep back-off for everything else.
4. **Raise the NAT idle timeout only as a last resort.** Learn advises against values above 4 minutes, because idle flows then hold SNAT ports longer and add to exhaustion risk.
5. **Guardrail.** Make the shared HTTP client factory set the idle limit and keepalives, so new services inherit them. Alert on reset-on-first-request errors per destination.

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

- **A shorter pool idle limit** costs extra TCP and TLS handshakes after quiet periods: latency and CPU, not failures.
- **Keepalives** keep SNAT ports held for connections that are idle but alive. At high fan-out, count the ports.
- **A longer NAT idle timeout** is one setting, but it trades resets for SNAT exhaustion risk and hides the client bug.
- **Idempotency keys** need partner support. If the partner has none, keep a dedupe ledger on your side.

#### Follow-up question and quick answer

> **Follow-up:** The partner also complains about resets on its side. How?
>
> **Quick answer:** The same mechanism runs in the other direction. If the partner's server sends anything on the expired flow, such as a late response, a server-side keepalive or a FIN, the NAT gateway answers it with a RST. Keepalives from your side keep the flow alive for both ends.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [NAT Gateway](#azs-networking/h-nat-gateway)

### Q139. Zonal NAT to StandardV2 without breaking allowlists

> **Scenario.** A travel-booking platform's zonal NAT Gateway sits in zone 1. A zone 1 outage took outbound traffic down for all three zones, and 20 airline partners allowlist the current public IPs. How do you move to NAT Gateway StandardV2, given there is no in-place upgrade?

#### Architectural answer

**1. Root cause / core challenge**

A Standard NAT gateway is **zonal**. Learn says that if the NAT gateway's zone has an outage, every VM in the attached subnets loses internet connectivity, even VMs in healthy zones. The compute was zone-redundant, but its only egress wasn't.

StandardV2 fixes that: it is zone-redundant by default. During a zone failure, instances in the failed zone drop their active connections, and retries go through healthy zones. But Learn rules out the easy path:

- You can't upgrade Standard to StandardV2, or change a NAT gateway's zone setting after deployment.
- StandardV2 needs **StandardV2 public IPs or prefixes**. Existing Standard public IPs can't be attached. Custom (BYOIP) prefixes aren't supported either.
- A subnet takes only one NAT gateway, so the swap disrupts existing connections, and Learn says to plan downtime.
- StandardV2 isn't available in Canada East, India South Central, Sweden South or West India. Check the region first.

So the real problem is not the NAT gateway. It's that **20 external allowlists must learn new IPs before any traffic uses them**.

How to see the current state: list the subnets attached to the NAT gateway with `az network nat gateway show --query subnets` and its zone with `--query zones`. Pull the IPs each partner has on file from your egress register, or from their onboarding records if no register exists.

**2. Production architectural fix**

1. **Build the target in parallel.** Create a StandardV2 public IP prefix and a StandardV2 NAT gateway, attached to nothing yet. Size the prefix for headroom: a /28 gives 16 IPs, and therefore 16 × 64,512 ports. Partners then allowlist one prefix once, and adding IPs later within it needs no new paperwork.
2. **Pre-share the new range.** Send all 20 partners the prefix, ask them to allowlist it **alongside** the current IPs, and track confirmations. Partner change windows can take weeks, so this is the critical path.
3. **Verify each partner before cutting over.** Create a small canary subnet attached to the StandardV2 gateway. Different subnets in one VNet can use different NAT gateways. Run synthetic calls to every partner from there, and record the result in StandardV2 flow logs, which the Standard SKU doesn't offer. A partner that fails stays a blocker.
4. **Swap subnet by subnet, off-peak.** Update each subnet's NAT association, validate, then continue. Existing connections reset, so the apps' retries must be in place. Keep the Standard gateway and its IPs: rolling back means re-associating them, which is also disruptive, but the old IPs are still allowlisted.
5. **This also fixes the next outage.** Once the partners have allowlisted the new prefix, the StandardV2 gateway is the emergency fallback too. Before that, re-pointing egress during a zone 1 outage would have broken all 20 integrations.
6. **Decommission.** After a soak period, ask the partners to remove the old IPs, then delete the Standard resources.
7. **Guardrail.** Use Azure Policy to deny new Standard NAT gateways where StandardV2 is offered. Alert on the datapath availability metric. Keep an owned register of egress prefixes mapped to partners.

**3. Key trade-offs**

| Choice | Gain | Cost or risk |
|---|---|---|
| Wait for all 20 confirmations | No partner outage | The zonal risk stays open for weeks |
| Cut over when most partners confirm | Faster resilience | The partners who haven't confirmed break: only acceptable with their written agreement |
| Zonal stacks of Standard NAT gateways, one per zone with zonal subnets | No new SKU | Three sets of IPs to allowlist, and manual VM placement per zone. Use only where StandardV2 isn't offered |

Price isn't a factor: Learn states that Standard and StandardV2 cost the same.

#### Follow-up question and quick answer

> **Follow-up:** One airline can't change its allowlist for three months. Do you hold the whole migration?
>
> **Quick answer:** No. Move every other subnet to StandardV2. Isolate that airline's integration on a dedicated subnet that keeps the Standard NAT gateway and its old IPs, and record it as a time-boxed, zone-1-dependent risk with an owner. Migrate it when the airline confirms.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q109. Single-region hub becomes a three-region outage](#sa-m03/h-q109-single-region-hub-becomes-a-three-region-outage)

### Q140. NAT StandardV2 policy versus a delegated PostgreSQL subnet

> **Scenario.** Your platform policy requires NAT Gateway StandardV2 on every subnet in a new private-by-default VNet. The PostgreSQL flexible server rollout keeps failing on its delegated subnet, and the team wants a blanket exemption. What is the conflict, and how do you give that subnet explicit outbound access safely?

#### Architectural answer

**1. Root cause / core challenge**

The policy assumes every subnet hosts VMs. A subnet delegated to `Microsoft.DBforPostgreSQL/flexibleServers` doesn't. Learn's default outbound access page says private subnets **don't apply** to delegated or managed subnets that host PaaS services: the service manages their outbound connectivity. PostgreSQL's networking page lists what the server actually needs:

- port 5432 inside the subnet;
- Azure Storage for WAL archiving, through a `Microsoft.Storage` service endpoint that the service adds when the first server is created;
- Microsoft Entra ID, if Entra authentication is used.

It also says routing all Storage traffic through an NVA isn't supported. So "StandardV2 NAT on every subnet" protects nothing here, and can break the deployment.

It can break in three ways, and the deployment error tells you which:

1. **`RequestDisallowedByPolicy`.** A `deny` assignment blocks the subnet write, either from your template or from the service's own update.
2. **A SKU or delegation rejection from the NAT association.** Until May 2026, Learn listed PostgreSQL flexible server among the delegated subnets that StandardV2 couldn't attach to. The current page no longer lists it, so check whether your region and API version still reject it.
3. **An internal server error on the subnet update.** Learn has a known issue where adding a StandardV2 NAT gateway and enabling a service endpoint in the same operation can fail. A `deployIfNotExists` remediation racing the service's own service-endpoint write fits that pattern.

Confirm with the Activity Log: look for subnet writes by the policy's managed identity around the failure.

**2. Production architectural fix**

1. **Say no to the blanket exemption.** At subscription or resource-group scope it also exempts every future VM subnet there.
2. **Fix the policy so it understands delegation.** Apply the NAT requirement only to subnets with no delegation, or with delegations whose egress really is customer-managed, such as App Service VNet integration. Keep the SKU requirement in a separate rule on `Microsoft.Network/natGateways`, so it denies Standard where StandardV2 is offered.
3. **Give the PostgreSQL subnet controls that fit it.** Use an NSG whose outbound rules allow 5432 within the subnet, `Storage.<region>` and `AzureActiveDirectory`, then deny `Internet`. Allow no route table that sends Storage through the firewall.
4. **If the server really needs to reach external endpoints**, for example logical replication to an external subscriber, route only those prefixes to the hub firewall with a UDR, and leave Storage on the service endpoint. If the policy owner still insists on a NAT gateway, attach StandardV2 in a **separate** operation after the first server is provisioned. Test it in non-production first, because Learn no longer documents this combination either way.
5. **If you need an exemption while the policy is rewritten**, make it narrow. Category `Mitigated` (Learn: the intent is met another way), only the NAT definition's reference ID, the smallest scope the platform allows, and an `expiresOn` date.

The NAT rule below audits or denies a subnet with no NAT gateway only when it has no delegation, or only delegations on a "needs NAT" list. Shape only: check the current aliases, and add a twin rule for subnets defined inline in a VNet resource.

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

A sibling policy uses the same count with `"greater": 0` to require the NSG baseline on the other delegated subnets.

**3. Key trade-offs**

- **A delegation-aware policy** means more definitions to maintain, and a list of delegation types to review when new PaaS services arrive.
- **The NSG baseline** depends on service tags and on the service's documented flows. A new feature can need a new tag, so watch the release notes.
- **Firewall routing for specific prefixes** gives inspection without breaking WAL archiving, but adds a UDR to keep accurate.
- **A time-boxed exemption** is fast, but only safe with an owner, an expiry and a ticket to rewrite the policy.

#### Follow-up question and quick answer

> **Follow-up:** The auditor asks how you prove this subnet has no uncontrolled internet egress without a NAT gateway.
>
> **Quick answer:** Show three things: the effective NSG outbound rules that deny `Internet` after the service-tag allows; VNet flow logs for the subnet with no public destinations other than the Storage and Entra ranges; and the exemption record with its `Mitigated` category and expiry. That proves the control's intent by a different mechanism.

> 🔗 **Go deeper:** [Q24. Initiatives, exclusions and exemptions](#az-interview-tier2/h-q24-what-are-policy-initiatives-exclusions-and-exemptions-and-how-do-you-manage-exceptions) · [Azure Database for PostgreSQL flexible server](#azs-databases/h-azure-database-for-postgresql-flexible-server) · [Bicep: spoke VNet with private subnets, UDR and peering](#az-hub-spoke/h-bicep-spoke-vnet-with-private-subnets-udr-and-peering)

### Q141. SNAT ports shrink as the scale set grows

> **Scenario.** A sports-streaming service scales a VM scale set from 10 to 60 instances for a cup final, behind a Standard Load Balancer with outbound rules. Outbound calls to the DRM licence service start failing just as traffic peaks, and adding instances makes it worse. Why, and what is the fix?

#### Architectural answer

**1. Root cause / core challenge**

Load Balancer SNAT ports are **preallocated per instance**, not shared on demand. Each frontend IP gives 64,000 ports. With **default port allocation** (an outbound rule with `allocatedOutboundPorts` set to 0, or implicit SNAT from a load-balancing rule), Learn's table gives each instance a fixed share by pool size:

| Pool size | Ports per instance, per frontend IP |
|---|---|
| 1–50 | 1,024 |
| 51–100 | 512 |
| 101–200 | 256 |

At 10 instances each VM had 1,024 ports. At 60 it has 512, so every instance lost half its ports just as its own load rose. Every concurrent connection to the same destination IP and port needs its own SNAT port. The DRM licence service is one endpoint on 443, so per-instance ports cap concurrent licence calls. The default also caps at 1,024 per instance however many frontend IPs you add: `MIN(table value × IPs, 1,024)`.

Illustratively, 700 concurrent licence connections per instance fit in 1,024 but not in 512. The total, 60 × 700 = 42,000, is under one IP's 64,000, yet instances fail: Learn notes an instance can be exhausted while the load balancer has unused ports.

There's a second variant. If someone set manual allocation by **maximum number of backend instances** sized for 50, Learn warns that scale-out can be blocked or new VMs get too few ports.

How to prove it:

- **SNAT Connection Count**, split by Connection State: Failed is above zero from the minute the pool crossed 50.
- **Allocated SNAT Ports**, split by Backend IPs, drops from 1,024 to 512. **Used SNAT Ports** sits at the ceiling.

**2. Production architectural fix**

1. **Mitigate during the match.**
   - If the DRM vendor doesn't allowlist your source IPs, attach a NAT Gateway to the subnet. It takes precedence for new connections without dropping existing ones, and allocates ports dynamically: 64,512 per public IP, shared across the subnet.
   - If the vendor *does* allowlist, keep the existing IP and switch to **manual allocation**. One IP across 60 instances gives 64,000 / 60 ≈ 1,066, rounded down to a multiple of 8: **1,064 ports**. That doubles headroom without a new IP.
2. **Fix the application.** Reuse connections: one long-lived `HttpClient` with `SocketsHttpHandler`, and HTTP/2 if the licence service supports it, so many requests share one socket and one port.
3. **Make NAT Gateway the durable egress.** Use StandardV2 for zone redundancy, with a public IP prefix registered with every partner. A /30 gives 4 × 64,512 = 258,048 ports. Then remove the outbound rules and disable outbound SNAT on the load-balancing rules.
4. **If you must stay on outbound rules**, size them for the maximum instance count, not today's count. Learn recommends allocating by maximum number of backend instances for scale sets. For example, 4 IPs × 64,000 / 100 instances = 2,560 ports each.
5. **Add guardrails.**
   - Alert when Used SNAT Ports passes 75% of allocated, per backend.
   - Load-test at the autoscale maximum before major events.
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
| Manual ports, same IP | No allowlist change, minutes to apply | Still static per instance, and it must be resized at every scale change |
| More frontend IPs | Linear headroom | Every IP needs allowlisting, and manual allocation is still required |
| NAT Gateway | Dynamic ports, the method Learn recommends | New egress IPs to register, and a per-hour plus per-GB charge |

#### Follow-up question and quick answer

> **Follow-up:** The DRM vendor needs five working days to allowlist any new IP. What do you do for next week's semi-final?
>
> **Quick answer:** Stay on the allowlisted IP with manual allocation sized for the planned peak: 64,000 / 60 is 1,064 per instance. Fix connection reuse so each instance needs far fewer ports. Register the NAT Gateway prefix now, and cut over after the semi-final.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q33. SNAT port exhaustion and NAT Gateway](#az-interview-tier2/h-q33-how-does-outbound-internet-access-work-in-azure-what-is-snat-port-exhaustion-and-why-use-nat-gateway) · [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate)

### Q142. One tenant gets the shared egress IPs blocked

> **Scenario.** A multi-tenant SaaS sends all tenants' outbound traffic through one NAT Gateway because a partner bank allowlists those IPs. One tenant's compromised workload sends abusive traffic, the bank blocks the IPs, and every tenant loses the integration. How do you design egress identity and blast radius?

#### Architectural answer

**1. Root cause / core challenge**

An allowlisted source IP is a **credential**, and this one was shared across every trust domain on the platform. The bank can only see the NAT Gateway's public IPs. It can't tell tenant A from tenant B, so its only lever is to block the IPs. Worse, any tenant workload could send *anything* from those IPs: abusive traffic to the bank, or to third parties that feed the IP reputation lists the bank also consumes.

So this isn't a NAT Gateway fault. The design put the bank integration's trust on a network identifier that untrusted tenant code also used.

How to reconstruct it:

- **Attribute the traffic.** Use NAT Gateway StandardV2 flow logs, or VNet flow logs on the tenant subnets if you're on Standard. Map private source IPs to tenant workloads from your inventory.
- **Compare windows.** Look at destinations and volumes before and after the compromise, and line them up with the bank's block notice.
- **Check the scope.** Confirm whether the abusive traffic went to the bank or elsewhere. That decides what you tell the bank.

**2. Production architectural fix**

1. **Contain, then restore.**
   - Quarantine the tenant's workload: an NSG deny on outbound, scale it to zero, and preserve evidence.
   - Send the bank an incident report with root cause and containment.
   - Ask for reinstatement, or agree a fresh prefix that will be used *only* by the integration described in step 2.
2. **Separate partner egress from tenant egress.**
   - Build a **partner integration broker**: a service you own, in its own subnet or spoke, with its own NAT Gateway and public IP prefix. Only those IPs go on the bank's allowlist.
   - Tenant workloads never reach the bank directly. They call the broker internally. The broker authenticates the tenant, enforces per-tenant quotas and rate limits, validates the payload schema, and logs tenant ID with every call.
   - Restrict the broker subnet's NSG outbound rules to the bank's published ranges.
3. **Give the bank a per-tenant lever.** Where the bank supports it, use per-tenant OAuth client credentials or certificates on the broker's calls. The bank can then revoke one tenant without touching the IPs.
4. **Tier general tenant egress.**
   - Standard tenants share a pool behind the hub firewall: default-deny egress, FQDN application rules, and threat intelligence in **Alert and Deny**.
   - Regulated or premium tenants get a dedicated subnet with its own NAT Gateway and prefix, sold as "dedicated egress IPs".
   - Know the limits. A subnet takes only one NAT Gateway, and a gateway holds at most 16 public IPs and can't span VNets. Azure Firewall picks among its public IPs for SNAT, so it can't give a tenant a stable IP of its own.
5. **Detect it early.**
   - Keep per-tenant egress baselines: destinations, connection rate and bytes. Alert on new destinations and on spikes.
   - Wire the bank's abuse contact into your on-call rota. Agree a "notify, we isolate within N minutes" process so the bank's first move isn't a block.
6. **Rehearse it.** Run a game day where a tenant is flagged. Prove you can isolate it and that the broker's IPs keep working.

**3. Key trade-offs**

- **The broker** adds a hop, a service to run, and an availability dependency. But it turns a platform-wide blast radius into a one-tenant one, and it's the only option that controls *what* is sent, not just *from where*.
- **Per-tier NAT Gateways** add IP planning, partner registrations and a per-gateway charge. They contain reputation damage to a tier, not a tenant.
- **Per-tenant IPs** give the strongest isolation, but they cost a subnet per tenant and hit the 16-IP and IP-planning limits quickly. Reserve them for tenants who pay for them.
- **Central firewall egress** gives L7 control and logs, but every tenant still shares its IPs.

#### Follow-up question and quick answer

> **Follow-up:** Sales wants to promise every enterprise tenant its own static egress IP. How many can you offer?
>
> **Quick answer:** Each dedicated IP set needs its own subnet and NAT Gateway, because a subnet takes one gateway and a gateway can't span VNets. Capacity is set by address space, subnet count and cost, not by NAT Gateway. Offer it as a priced tier, with a shared-prefix option for the rest.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Networking: topology, segmentation and egress](#az-cheatsheet/h-networking-topology-segmentation-and-egress)

## UDRs, NVAs and Azure Firewall (Q143–Q150)

### Q143. Half-open sessions behind active-active NVAs

> **Scenario.** A manufacturer runs two active-active third-party firewall NVAs behind an internal Load Balancer in its hub. About 5% of connections reset at random, mostly long-running ones, and each NVA's logs show half-open sessions. What is the root cause, and how do you design NVA high availability correctly?

#### Architectural answer

**1. Root cause / core challenge**

Half-open sessions on *both* NVAs mean that each appliance sees only one direction of some flows. That's **asymmetric routing** through stateful devices.

Learn is precise about when an internal Load Balancer keeps flows symmetric. It does so only with a **single** internal Standard Load Balancer, **one** backend pool and **one** frontend IP configuration, with single-NIC NVAs or one IP configuration per NIC. Symmetry is "not guaranteed in any scenarios that involve two or more load balancer components". Each component hashes independently.

Common ways an estate drifts into that:

- **Two frontends**, say A for spoke UDRs and B for the GatewaySubnet UDR.
- **Dual-NIC NVAs** with an internal load balancer per NIC.
- **A route straight to NVA 1's IP**, often a leftover GatewaySubnet route.
- **A public load balancer inbound** with no SNAT on the NVAs.

On a mismatched path, each direction picks an NVA independently, so about half its flows split across the pair. Illustratively, if 10% of flows use that path (on-premises to spoke), about 5% break.

Why mostly long-running ones? It's vendor-specific. Many active-active pairs sync sessions or allow loose state, which rescues short flows. But synced or half-open state ages out on idle timers much shorter than an established session's. Learn also notes that the load balancer's TCP idle timeout isn't supported for HA-ports rules reached through a UDR. So the NVA's own timers decide, and they kill idle long-lived flows.

How to prove it:

- Run `az network watcher show-next-hop` from a spoke VM to on-premises, and check the GatewaySubnet route table for on-premises to spoke. The two next-hop IPs differ.
- Take 5-tuples of reset flows from the NVA logs: the SYN is on NVA 1, the SYN-ACK on NVA 2.
- The resets cluster on one path.

```mermaid
flowchart LR
    OP["On-premises client"] --> GW["GatewaySubnet UDR<br/>to frontend B"]
    GW --> N2["NVA 2<br/>sees SYN only"]
    N2 --> APP["Spoke app"]
    APP -->|"spoke UDR to frontend A"| N1["NVA 1<br/>sees SYN-ACK only"]
    N1 --> OP
```

**2. Production architectural fix**

1. **Make every path hit one frontend.**
   - The UDRs on spokes, the GatewaySubnet and hub subnets must all use the same frontend IP of one internal load balancer, with one HA-ports rule (frontend and backend port 0, protocol All).
   - Remove direct NVA next hops, and generate route tables with AVNM so they can't drift.
2. **Fix the NIC design.** Collapse to one internal load balancer, with single-NIC NVAs or one IP configuration per NIC. If the vendor insists on two load balancers, configure **SNAT on the NVA** for one direction so replies return to the same appliance. Learn lists SNAT as required whenever two load balancers sit in the path.
3. **North-south traffic.**
   - For inbound through a public load balancer, either SNAT on the NVA or use **Gateway Load Balancer** chaining. Gateway Load Balancer guarantees symmetry without SNAT, but it covers only internet-facing flows, not east-west.
   - For outbound, put a NAT Gateway on the NVA subnet. Return traffic then comes back to the same instance.
4. **Probe the appliance itself.** Use an endpoint that reflects NVA health. Never probe a port the NVA proxies onward, because one dead backend would mark the NVA down.
5. **Align the timers.** Set application TCP keepalives shorter than the NVA's idle and session timeouts. Enable the vendor's session synchronisation if it's supported.
6. **Skip session persistence.** Client-IP affinity changes the hash inside one component; it doesn't coordinate two.

```bash
az network lb rule create -g rg-hub --lb-name ilb-nva -n ha-ports \
  --protocol All --frontend-port 0 --backend-port 0 \
  --frontend-ip-name fe-nva --backend-pool-name be-nva \
  --probe-name probe-nva --floating-ip false
```

**3. Key trade-offs**

| Pattern | Symmetry | Cost |
|---|---|---|
| One internal load balancer, HA ports | Guaranteed within its constraints | NIC design limits; routes must all point to one IP |
| SNAT on the NVA | Forced | You lose the original source IP downstream |
| Gateway Load Balancer | Guaranteed, no SNAT | North-south only |
| Route Server with ECMP | Needs SNAT | BGP operations; at most 8 BGP peers |

#### Follow-up question and quick answer

> **Follow-up:** Would replacing the pair with Azure Firewall remove this class of problem?
>
> **Quick answer:** Mostly, yes. The platform handles the firewall's internal scale-out and symmetry, so you route to one private IP. You still own symmetric UDRs, though: a spoke that bypasses it on the return path still breaks. You'd also lose the vendor features and reusable rules, which is the real decision.

> 🔗 **Go deeper:** [Q35. Azure Firewall SKUs and NVAs](#az-interview-tier2/h-q35-compare-the-azure-firewall-skus-how-do-you-choose-and-how-does-it-compare-with-an-nva) · [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate) · [Q122. Asymmetric return path across two ExpressRoute circuits](#sa-m03/h-q122-asymmetric-return-path-across-two-expressroute-circuits)

### Q144. Peering route bypasses the hub firewall

> **Scenario.** An auditor at an energy retailer finds that traffic from spokes to shared services in the hub VNet never reaches the hub firewall, although every spoke route table sends 10.0.0.0/8 to it. Why does the other route win, and how do you force inspection without breaking the hub?

#### Architectural answer

**1. Root cause / core challenge**

**Longest prefix match.** Peering adds a system route for each address range of the peered VNet, with next hop *Virtual network peering*. Say the hub is 10.0.0.0/16. In every spoke, that /16 is more specific than the 10.0.0.0/8 UDR, so it wins. The priority "UDR, then BGP, then system" only breaks ties between **identical** prefixes.

The return path is direct too. The hub's shared-services subnet has a peering route for each spoke's /16, so replies never touch the firewall either. Azure Firewall doesn't SNAT traffic to private destinations, so nothing pulls the replies through it.

The same trap catches the obvious fix on the hub side. A 10.0.0.0/8 UDR on the shared-services subnet loses to each spoke's more specific peering route.

How to prove it:

- `az network nic show-effective-route-table` on a spoke VM shows `10.0.0.0/16 VNetPeering Active` next to `10.0.0.0/8 VirtualAppliance`.
- `show-next-hop` to a domain controller IP returns *VNetPeering*.
- The firewall logs have no hits for shared-services destinations, while VNet flow logs show the flows.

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

1. **Write the firewall rules first.** Add network rules from spoke IP Groups to the shared services (AD DS, DNS, monitoring, jump hosts). Then turning inspection on doesn't cause an outage.
2. **Spoke side: add specific UDRs.** Route each shared-services subnet prefix, such as 10.0.4.0/24, to the firewall's private IP.
   - Don't use a blanket 10.0.0.0/16. A same-prefix UDR would override the peering route, but it would also pull traffic for Bastion and the gateways through the firewall. Bastion sessions would go asymmetric, because Bastion reaches the VM directly over peering.
   - You can't carve exceptions back out, because *Virtual network peering* isn't a valid UDR next hop.
3. **Hub side: add return routes.** Give the shared-services subnet UDRs for each spoke prefix, pointing at the firewall. Generate them with AVNM routing configurations: Learn allows 400 routes per table by default, and up to 1,000 with AVNM.
4. **Private endpoints in the hub.** Their /32 routes beat a /24. Enable route-table network policies on the endpoint subnet, use a UDR no broader than the hub's address space, and handle the endpoint's direct replies. That's [Q113](#sa-m03/h-q113-proving-sql-private-endpoint-traffic-crosses-the-firewall)'s fix.
5. **Take care with the special subnets.**
   - **GatewaySubnet.** If on-premises traffic to shared services must also be inspected, add the shared-services prefixes there pointing at the firewall. Never add 0.0.0.0/0 with a VPN gateway, and never disable gateway route propagation, or the gateway stops working.
   - **AzureFirewallSubnet.** Leave it alone. It needs direct internet access, and only a 0.0.0.0/0 UDR with next hop *Internet* belongs there, to override a BGP-learned default.
6. **Make it durable.** Move shared services into a **shared-services spoke**. The 10.0.0.0/8 UDR then routes to it through the firewall naturally, and the hub holds only network appliances.
7. **Add guardrails.** In CI, check every spoke's next hop to each shared-services prefix with `show-next-hop`. Alert when the firewall's hit count for those rules drops to zero.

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

- **Specific UDRs:** quick and precise, but they need maintaining as shared services grow. AVNM generation reduces the toil.
- **A shared-services spoke:** cleanest, but it means migrating domain controllers and DNS, which is a change programme, not a hotfix.
- **Inspecting AD and DNS:** adds latency and firewall processing to chatty protocols. Size the rules carefully, or you'll get authentication outages.
- **Leaving hub traffic uninspected and using NSGs:** cheaper, but it fails the auditor's control.

#### Follow-up question and quick answer

> **Follow-up:** After the change, domain joins from one spoke fail intermittently. What's your first suspect?
>
> **Quick answer:** A missing return route. If that spoke's /16 isn't in the shared-services subnet's route table, replies go direct over peering and the firewall drops the asymmetric half. Check the effective routes on a domain controller NIC, then confirm the firewall allows every port AD needs.

> 🔗 **Go deeper:** [How a packet really flows](#az-hub-spoke/h-how-a-packet-really-flows-system-routes-udrs-and-effective-routes) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [Q34. UDRs and forced tunnelling](#az-interview-tier2/h-q34-what-are-user-defined-routes-and-forced-tunnelling-and-what-do-they-break)

### Q145. TLS inspection and IDPS with pinned partner SDKs

> **Scenario.** A card issuer must add TLS inspection and signature-based IDPS for outbound traffic from its payment spokes. Azure Firewall Premium can do both, but several partner SDKs pin certificates. How do you roll out TLS inspection, which traffic do you exempt, and how do you justify exemptions to the assessor?

#### Architectural answer

**1. Root cause / core challenge**

TLS inspection is a sanctioned man-in-the-middle: the firewall terminates the client's TLS and presents a certificate minted on the fly from **your intermediate CA**. It works only for clients that trust that CA and check nothing else. Some traffic can't be inspected:

- **Pinned SDKs** compare the server key with a value they carry, so they fail closed.
- **Mutual TLS** isn't supported: the firewall can't hold the client's private key.
- **QUIC (HTTP/3)** can't be inspected.
- **TLS 1.3 is partial.** The client-to-firewall leg is TLS 1.2.
- **Some web categories** (Education, Finance, Government, Health and medicine) aren't TLS-terminated unless you name the URLs.

IDPS sees unencrypted traffic on all ports, but only the outside of encrypted flows.

Two second-order effects: the intermediate CA key becomes a crown jewel (it can impersonate any site to your workloads), and decrypted payment traffic is clear text inside the firewall.

**2. Production architectural fix**

1. **Inventory before you decrypt.** Classify every FQDN in 30 days of the payment spokes' application-rule logs as inspectable, pinned, mutual TLS or QUIC. Get pinning confirmed by each SDK vendor in writing.
2. **Build the PKI.** Issue a dedicated intermediate CA from the corporate PKI, not a self-signed one. Learn requires a single certificate (not the chain), RSA 4096, `KeyUsage` critical with `keyCertSign`, `BasicConstraints` critical with CA TRUE and path length of at least 1, at least a year's validity, and an exportable key.

   Import it as a Key Vault certificate (Key Vault creates the matching secret). Grant the policy's user-assigned identity Get and List on **secrets**, and keep the vault private with the trusted-services bypass. Renew two months early, because of a known early-expiry issue, and allow 5 to 10 minutes for propagation.
3. **Distribute trust.** Put the root in golden VM images and container base images. Language runtimes with their own stores need it too: Java `cacerts`, `NODE_EXTRA_CA_CERTS` for Node, and Python's certifi bundle.
4. **Roll out IDPS in Alert mode first.**
   - Set **Private IP ranges** to every internal range, not just RFC 1918, so signature directions are right.
   - Tune false positives with signature overrides (Learn allows up to 10,000), then move to **Alert and Deny**.
5. **Turn on TLS inspection per rule, one spoke at a time.**
   - A higher-priority collection holds exemptions with inspection off, as exact FQDNs, never wildcards. A lower-priority one inspects the rest.
   - Deny UDP 443, so clients fall back to TCP TLS where inspection works. Test each SDK.
6. **Wrap every exemption in compensating controls:** the exact partner FQDN on 443, published partner IP ranges where available, threat intelligence in Alert and Deny, IDPS on, host EDR and egress-volume alerts.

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

7. **Make the case to the assessor.**
   - Map the design to PCI DSS v4.0.1's requirement for intrusion detection or prevention at the CDE perimeter and critical points (11.5.1 in my reading; confirm the wording with your QSA). IDPS covers every flow, and decryption applies wherever it's technically possible.
   - Keep an **exemption register**. Each entry records the FQDN, the reason with evidence (a vendor statement or a failed test), the owner, the compensating controls, a targeted risk analysis and a review date.
   - Evidence: rule exports, the register and sample IDPS alerts.

**3. Key trade-offs**

- **Throughput and latency.** Inspection and IDPS cost capacity; size from Learn's performance page.
- **Operations.** PKI work, trust-store sprawl, and a rotation that can break every client at once.
- **Risk concentration.** Treat the CA's Key Vault as a top-tier asset, with privileged access and access alerts.
- **Exemptions are honest gaps.** Too many of them, and the control is theatre. Keep them few and reviewed.

#### Follow-up question and quick answer

> **Follow-up:** The assessor asks whether malware could exfiltrate through an exempt partner FQDN.
>
> **Quick answer:** In principle, yes. Without decryption the firewall trusts the SNI, which a client can claim falsely. Narrow the exemption to the partner's published IP ranges, use the firewall's DNS proxy so clients and firewall resolve the same addresses, and alert on volume or timing anomalies. Record the residual risk in the register.

> 🔗 **Go deeper:** [Q35. Azure Firewall SKUs and NVAs](#az-interview-tier2/h-q35-compare-the-azure-firewall-skus-how-do-you-choose-and-how-does-it-compare-with-an-nva) · [PCI scope reduction](#ea-governance/h-pci-scope-reduction-don-t-protect-card-numbers-you-never-touch) · [Q79. FQDN egress control for payment pods](#sa-m02/h-q79-fqdn-egress-control-for-payment-pods)

### Q146. Firewall Basic throughput ceiling in production

> **Scenario.** A start-up's hub was built with Azure Firewall Basic for a proof of concept and is now in production. Nightly data syncs take three times longer, firewall throughput flatlines at a few hundred Mbps and the VMs' CPUs are idle. What did you hit, and how do you change SKU with minimal downtime?

#### Architectural answer

**1. Root cause / core challenge**

You hit a **SKU ceiling**, not a scaling lag. Learn describes Basic as a "fixed scale unit with two virtual machine backend instances", recommended for about **250 Mbps**, and states plainly that Basic doesn't autoscale. Standard autoscales to 30 Gbps and Premium to 100 Gbps. A flat line with idle VMs is the signature of a hard cap in the path.

How to prove it:

- The firewall **Throughput** metric plateaus near 250 Mbps for the whole sync window, while the **Latency Probe** metric rises.
- VM NIC throughput matches the firewall plateau, and VM CPU stays low.
- Run the same copy between two VMs in one spoke, which doesn't cross the firewall. It runs much faster.

There's a second-order trap: Basic also lacks DNS proxy, network-rule FQDNs and threat-intelligence *deny*. And a **Basic policy attaches only to a Basic firewall**. So the policy has to move as well as the firewall.

**2. Production architectural fix**

1. **Mitigate tonight.** Stagger the sync jobs so interactive traffic isn't starved.
2. **Pick the target SKU from flow shape, not just total throughput.** Learn's performance page gives a single TCP connection up to 1.5 Gbps on Standard and up to 9 Gbps on Premium. It also says a fresh deployment starts at up to 3 Gbps (Standard) or 18 Gbps (Premium) and scales out in five to seven minutes. A sync made of a few fat flows may need Premium's per-flow headroom even if Standard's total is enough.
3. **Know the documented paths.** Learn's change-SKU page says:
   - Basic doesn't support an in-place SKU change.
   - **Basic to Standard isn't supported.**
   - **Basic to Premium works only through stop/start** (deallocate, then allocate). The page quotes typically 20–30 minutes of downtime for the stop/start method.
   - The zero-downtime **Change SKU** feature covers only Standard and Premium, needs a firewall policy rather than classic rules, and needs **four or fewer instances**.
   
   The same page's known-issues list also says Basic users "must first migrate to Standard", which contradicts the rest. Rehearse in non-production and check the current docs.
4. **Prepare the policy first.** Create a **Standard** policy holding the Basic rule collection groups. Learn's table says a Standard policy works on Standard *or* Premium firewalls.
5. **Run the stop/start in a window.** Allocate as Premium with the *same* public IP and management IP objects, so partner allowlists still hold. Attach the Standard policy.
6. **Optionally drop to Standard** afterwards with Change SKU, which is zero-downtime, if you don't need Premium features. Turn on prescaling only after this step, because Change SKU needs four or fewer instances.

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

7. **If the business can't take any outage:** you can't run a second firewall in the same VNet, because Learn's limit is one per VNet. Build a new hub VNet with a Standard firewall, peer the spokes to it, and move each spoke's `0.0.0.0/0` UDR one at a time. You get per-spoke rollback, but new egress IPs.
8. **Guardrails.**
   - Alert when throughput passes about 70% of the SKU's documented ceiling.
   - Deny the Basic firewall SKU at the production management group with Azure Policy. The alias is shape only; confirm it with `az provider show`.

**3. Key trade-offs**

| Path | Downtime | Cost or risk |
|---|---|---|
| Stop/start Basic to Premium | Tens of minutes, keeps the IPs | Premium hourly rate until you downgrade |
| Then Change SKU to Standard | None (documented) | Lose IDPS and TLS inspection |
| Parallel hub, UDR cut-over | Near zero, per spoke | New hub, new peerings, new egress IPs, more ops |
| Stay on Basic, throttle syncs | None | Business pays in time; the ceiling stays |

#### Follow-up question and quick answer

> **Follow-up:** After the upgrade, the first nightly sync is still slow for about ten minutes, then speeds up. Why?
>
> **Quick answer:** Standard and Premium start at their out-of-the-box capacity and scale out in five to seven minutes once load passes the thresholds. Existing connections stay on the old instances. For a predictable nightly peak, set prescaling minimum capacity before the window, and make the sync open new connections in parallel instead of reusing one fat flow.

> 🔗 **Go deeper:** [Q35. Azure Firewall SKUs vs an NVA](#az-interview-tier2/h-q35-compare-the-azure-firewall-skus-how-do-you-choose-and-how-does-it-compare-with-an-nva) · [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop)

### Q147. Third-party NVA or Azure Firewall for a bank

> **Scenario.** A bank's security team wants the same third-party firewall vendor in Azure that it runs on-premises, to reuse 4,000 rules and staff skills. The platform team prefers Azure Firewall. Compare HA, scale, cost and operations. Which do you recommend, and under what conditions would you choose the other?

#### Architectural answer

**1. Root cause / core challenge**

The argument looks like features, but it's about two other things: **who carries HA, scale and patching**, and **whether 4,000 on-premises rules should exist in Azure at all**.

- **The rules may not be the asset they seem.** Rules written for data-centre zones, interfaces and IP plans don't map onto spoke VNets and service tags. Many will be shadowed or unused. Pull 90 days of hit counts from the on-premises manager before anyone calls them an asset.
- **Size the translation.** Learn caps network rules at **20,000 unique source-destination combinations** per firewall, computed as protocols × sources × destinations × ⌈ports ÷ 14⌉. Illustratively, a typical object-group rule with 10 sources, 10 destinations and 3 TCP ports counts 1 × 10 × 10 × 1 = 100. A literal port of 4,000 such rules is 400,000, twenty times the cap. So a 1:1 port to Azure Firewall fails, and the rule base has to be redesigned whichever product you pick.
- **The HA models differ.** With an NVA, you build the HA. Learn guarantees load-balancer flow symmetry only with one internal Standard Load Balancer, one backend pool and one frontend; [Q143](#sa-m03/h-q143-half-open-sessions-behind-active-active-nvas) shows what breaks otherwise. Azure Firewall has built-in HA and zone redundancy at no extra charge for zones.

**2. Production architectural fix**

My default is **Azure Firewall Premium** for the bank's hubs, with the rule base rebuilt, not ported:

1. **Inventory and prune.** Export the vendor rule base with hit counts. Drop zero-hit and shadowed rules, and tag each survivor with an owner and the flows it serves.
2. **Redesign for Azure.**
   - Collapse IP objects into IP Groups. Learn allows 600 per policy and 5,000 entries each.
   - Use service tags and FQDN tags, and application rules for HTTP/S.
   - Use a parent policy for bank-wide baselines and a child policy per hub ([Q150](#sa-m03/h-q150-child-firewall-policy-exposes-an-admin-api)).
   - Count the combinations in CI, so the 20,000 cap is checked before deployment, not after.
3. **Validate with real traffic.** Learn's performance page asks you to load-test in a production-like environment. Replay peak flows and check autoscale (five to seven minutes) or set **prescaling** (2–50 capacity units). Test IDPS in Deny mode: Learn gives up to 22 Gbps aggregate with TLS inspection and IDPS Deny on.
4. **Operate as code.** Policy lives in Git and deploys through a pipeline. Logs go to resource-specific tables in Log Analytics, and the SOC consumes them in its SIEM.
5. **Keep the skills.** Network engineers keep the vendor platform on-premises. In Azure, their rule-design skill transfers; the HA mechanics are new under either option.

**When I'd choose the NVA instead:**

- A **mandated capability** Azure Firewall doesn't offer. Check the vendor's feature against Learn's features-by-SKU page, which lists what each Azure Firewall SKU does. Typical examples are identity-based rules tied to on-premises directories or an inspection engine the regulator has assessed.
- **One management plane** across on-premises and Azure is a hard requirement, and the vendor's automation is mature.
- **Sustained throughput** is high enough that VM-plus-licence costs beat per-GB processing (model it; see the trade-offs).
- The team can run **24×7 appliance operations**: patching, licence capacity, session sync, and the routing discipline in [Q143](#sa-m03/h-q143-half-open-sessions-behind-active-active-nvas) and [Q144](#sa-m03/h-q144-peering-route-bypasses-the-hub-firewall).

If you do choose the NVA, deploy it with one internal load balancer and HA-ports, use Gateway Load Balancer for internet inbound, or use the vendor's supported Virtual WAN hub integration. A hybrid also works: Azure Firewall for egress and east-west traffic, the NVA only for the flows that need its engine.

**3. Key trade-offs**

| Dimension | Azure Firewall Premium | Third-party NVA |
|---|---|---|
| HA | Built in, zone-redundant | You design it (load balancer, symmetry, session sync) |
| Scale | Autoscale to 100 Gbps; prescaling | Scale set plus licences; vendor-dependent |
| Cost model | Hourly plus per GB ([pricing](https://azure.microsoft.com/pricing/details/azure-firewall/)) | VMs, licence, load balancer, staff time |
| Operations | Microsoft patches; policy as code | You patch, upgrade and troubleshoot |
| Rules | Redesign needed; 20,000-combination cap | Familiar syntax, but the topology still differs |

#### Follow-up question and quick answer

> **Follow-up:** The CISO says auditors already accept the vendor's controls on-premises, so Azure Firewall means a new assessment. Is that decisive?
>
> **Quick answer:** No. The auditor assesses control objectives, and the Azure deployment is new either way: new HA design, new routing, new logging path. Map each objective to the Azure Firewall feature and its evidence (logs, policy as code, Premium IDPS), and choose the NVA only for an objective Azure Firewall genuinely can't meet.

> 🔗 **Go deeper:** [Q35. Azure Firewall SKUs vs an NVA](#az-interview-tier2/h-q35-compare-the-azure-firewall-skus-how-do-you-choose-and-how-does-it-compare-with-an-nva) · [Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control)

### Q148. FQDN network rules disagree with client DNS

> **Scenario.** A freight platform uses FQDNs in Azure Firewall network rules for a CDN-hosted carrier API. Connections fail intermittently because the VMs and the firewall resolve the name to different IPs. What is the root cause, and how do you configure DNS so the firewall and its clients always agree?

#### Architectural answer

**1. Root cause / core challenge**

A network rule can't see names; it matches **IP addresses**. The firewall resolves the FQDN itself, using Azure DNS or its custom DNS servers, and refreshes the rule every **15 seconds**. Learn says new IPs are added as they appear, and old ones expire **15 minutes** after DNS stops returning them.

The VMs resolve independently, through the VNet's DNS servers and their own caches. A CDN hands out many edge IPs with short TTLs, varying by resolver and time. When a VM connects to an IP that isn't in the firewall's current set, the network rule doesn't match. With no application rule behind it, the connection hits the default deny. Hence "intermittent".

Learn warns about exactly this: if clients don't use the firewall as their DNS proxy, their queries "might be resolved at different times or return different results".

How to prove it:

- `AZFWNetworkRule` logs show denies to the carrier's port, from IPs that `nslookup` on the VM returns.
- With DNS proxy enabled, `AZFWDnsQuery` has **no** queries from these VMs.
- The spoke VNet's `dhcpOptions.dnsServers` isn't the firewall's private IP.

**2. Production architectural fix**

1. **Stop the bleeding with an application rule.** The carrier API is HTTPS. Learn's guidance is to use application rules for HTTP/S and MSSQL. They match on **SNI**, can tell apart two FQDNs on one IP, and don't need the client's IP to be in a resolved set. Add the application rule, confirm hits, then delete the FQDN from the network rule. Network rules are processed first, and two rules for one destination is two sources of truth.
2. **Make the firewall the DNS proxy for rules that must stay network rules** (non-HTTP protocols):
   - Enable **DNS proxy** in the firewall policy; Learn makes it a prerequisite for FQDNs in network rules. If you use a parent policy, the child inherits the DNS settings and can override them. If the parent has it off, the child can't use network-rule FQDNs without a local override.
   - Set the firewall's **custom DNS** to your DNS Private Resolver inbound endpoints, so privatelink zones keep resolving. The proxy just forwards client queries upstream. It doesn't consult Private DNS zones linked to the firewall VNet for them. Learn also says the custom DNS IP mustn't be in `AzureFirewallSubnet`.
   - Set each spoke VNet's DNS servers to the **firewall private IP**. Restart the VMs; Learn says they keep the old DNS setting until they restart.
3. **Know the cache behaviour.** The proxy caches positive answers for the record's TTL, up to one hour, and negative answers up to 30 minutes. Clients and rules now see the same answer at the same time.
4. **Keep DNS resilient.** The firewall is now on the DNS path. Give it two upstreams, such as resolvers in two regions ([Q118](#sa-m03/h-q118-single-region-dns-resolver-takes-down-plants)). The proxy fails over between upstreams, but has no fallback if all are down.
5. **Guardrails.**
   - Keep FQDNs across network rules under Learn's 1,000-per-firewall guidance, and prefer FQDNs that resolve to one IP.
   - Audit spoke VNets whose DNS servers aren't the firewall IP.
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

- **Application rules** are the right tool for HTTPS and need no DNS change, but they cover only HTTP/S and MSSQL.
- **DNS proxy** makes the firewall a DNS dependency for every spoke, and moves query volume onto it.
- **Pinning to published IP ranges** is deterministic, but CDNs rarely publish stable ones.
- Changing VNet DNS needs VM restarts or lease renewals, so roll it out spoke by spoke.

#### Follow-up question and quick answer

> **Follow-up:** After the change, one service still fails every few hours. It turns out its connection pool pins resolved IPs for the life of the process. What now?
>
> **Quick answer:** The firewall drops an IP 15 minutes after DNS stops returning it, so a client that pins it longer falls out of the rule. Lower the runtime or pool DNS cache to respect the TTL, and move the flow to an application rule, where SNI matching makes the client's chosen IP irrelevant to the rule match.

> 🔗 **Go deeper:** [Fix 2: centralise resolution in the hub](#az-private-endpoints-dns/h-fix-2-centralise-resolution-in-the-hub) · [Azure DNS Private Resolver: inbound, outbound and forwarding rulesets](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets)

### Q149. Hub firewall egress or per-spoke NAT Gateway

> **Scenario.** With new subnets private by default, a SaaS company must choose outbound for 60 spokes sending 40 TB a month, mostly to package mirrors and SaaS APIs. Do you centralise egress through the hub firewall or give each spoke a NAT Gateway? Weigh inspection, cost and blast radius.

#### Architectural answer

**1. Root cause / core challenge**

Since default outbound access ended for new VNets ([Q136](#sa-m03/h-q136-late-2026-vnet-with-no-outbound-path)), every spoke needs an explicit path. The two options scale on different axes:

- **Centralised:** every byte pays **per GB**. Learn's pricing pages show VNet peering billed at both ends, then firewall data processing, then the NAT Gateway on the firewall subnet if you use one ([Q137](#sa-m03/h-q137-single-firewall-ip-starves-saas-crm-connections)).
- **Per spoke:** you pay a NAT Gateway **per hour × 60**, plus NAT per-GB processing. There's no peering hop and no firewall.

Throughput isn't the problem. 40 TB a month is 40 × 10¹² × 8 bits ÷ 2,592,000 s ≈ **123 Mbps on average**. Peaks will be higher, but well within Standard's autoscale. Cost and control decide this.

The control gap is real. Learn describes NAT Gateway as outbound-only translation: it blocks unsolicited inbound traffic, but it allows *any* outbound destination. NSGs filter only by IP and service tag. Package mirrors are a supply-chain and exfiltration channel, and only the firewall gives **FQDN allowlists**, threat intelligence and per-request logs.

Measure first. Run VNet flow logs and traffic analytics for two weeks, and split the 40 TB by spoke and by destination class (mirrors, SaaS APIs, other).

**2. Production architectural fix**

Do the cost maths symbolically; take the rates from the [firewall](https://azure.microsoft.com/pricing/details/azure-firewall/), [NAT Gateway](https://azure.microsoft.com/pricing/details/azure-nat-gateway/) and [virtual network](https://azure.microsoft.com/pricing/details/virtual-network/) pricing pages for your region.

Illustrative arithmetic, with V = 40,000 GB a month and H = 730 hours. Assume the hub firewall exists anyway for east-west traffic, and NAT sits on its subnet:

- **Centralised extra** = V × (f + 2p + n), where f is firewall per GB, p is peering per GB at each end, and n is NAT per GB.
- **Per spoke** = 60 × H × h + V × n, where h is NAT per hour.
- The V × n terms cancel, so the decision is **40,000 × (f + 2p)** against **43,800 NAT-hours**. Internet bandwidth is the same either way.

Then design it in tiers:

1. **Default: centralise.** Use a `0.0.0.0/0` UDR to the hub firewall, deployed through AVNM routing configurations.
   - Application rules allowlist the SaaS API FQDNs.
   - NAT Gateway StandardV2 on `AzureFirewallSubnet` provides SNAT scale and one prefix for partners to allowlist.
2. **Shrink the big bytes, don't just reroute them.** Put package traffic behind an internal package proxy or cache in shared services. Only the cache egresses, to an allowlist of upstream registries. Repeat pulls stop touching the internet. Internal pulls still cross peering and the firewall; a private endpoint to the cache avoids the firewall but has its own per-GB meter. Model both.
3. **Exception tier: per-spoke NAT StandardV2.** Use it for high-volume, low-risk spokes, such as a build farm, with security sign-off:
   - NSG outbound rules on service tags or IPs.
   - StandardV2 flow logs into the SIEM.
   - Learn's precedence is UDR to a virtual appliance, then NAT Gateway. So that subnet must *not* carry the `0.0.0.0/0` UDR. Put it in a separate AVNM network group.
4. **Guardrails.**
   - Azure Policy audits or denies NAT gateways on spoke subnets that aren't tagged as approved exceptions.
   - Alert on subnets that still have default outbound access.
   - Review the exception list quarterly against flow-log data.

**Blast radius.**

- **Centralised:** one shared failure and change domain. The firewall is zone-redundant, but a bad policy push or SNAT pressure hits all 60 spokes. Mitigate with staged policy rollout ([Q150](#sa-m03/h-q150-child-firewall-policy-exposes-an-admin-api)) and NAT on the firewall subnet.
- **Per spoke:** faults stay local, but you get 60 egress identities to allowlist and monitor, and a compromised spoke exfiltrates unseen ([Q142](#sa-m03/h-q142-one-tenant-gets-the-shared-egress-ips-blocked)).

**3. Key trade-offs**

| | Hub firewall egress | Per-spoke NAT StandardV2 |
|---|---|---|
| Inspection | FQDN allowlists, threat intelligence, full logs | IP and service-tag filtering; flow logs only |
| Cost driver | Per GB (peering at both ends, firewall, NAT) | Per hour × 60, plus NAT per GB |
| Blast radius | Shared: a policy or SNAT fault hits everyone | Local, but 60 egress identities |
| Partner allowlists | One prefix | 60 prefixes, or a shared design |
| Ops | One policy to govern | 60 resources, NSGs everywhere |

#### Follow-up question and quick answer

> **Follow-up:** Finance sees the firewall's data-processing line and asks to switch all 60 spokes to NAT Gateway. What do you say?
>
> **Quick answer:** Show the symbolic comparison with real rates, then cut bytes before cutting control. Cache the package mirrors, and move only the measured high-volume, low-risk spokes to NAT with security sign-off. Moving everything trades a visible bill for an invisible exfiltration path.

> 🔗 **Go deeper:** [Egress: NAT Gateway, SNAT and the end of default outbound access](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) · [Q38. Surprise data-transfer and networking bills](#az-interview-tier2/h-q38-where-do-surprise-data-transfer-and-networking-bills-come-from-and-how-do-you-design-them-out)

### Q150. Child firewall policy exposes an admin API

> **Scenario.** A pensions provider lets app teams own child Azure Firewall policies under a platform parent. One team's broad allow rule exposed an internal admin API to every spoke for three weeks. How do you structure policy hierarchy, rule-collection priority and change review so teams keep their autonomy?

#### Architectural answer

**1. Root cause / core challenge**

Inheritance gives the parent **precedence**, not **constraint**. Learn's rule-processing page says:

- Parent rule collection groups always run before the child's, whatever the child's priority numbers.
- DNAT rules run first, then network rules, then application rules, regardless of hierarchy.
- Rules are terminating.

So the parent stops only what it **explicitly denies**. It can't say "children may allow only their own sources". A child network rule from `10.0.0.0/8` to the admin subnet, on any port, matched before anything else could object.

Two less obvious gaps:

- **A parent application-rule deny doesn't beat a child network-rule allow.** The network pass finishes before any application rule is evaluated.
- **A firewall takes one policy.** A "team" child policy attached to the shared hub firewall applies to traffic from every spoke, so team ownership leaked into a platform-wide blast radius.

What the parent can enforce, from Learn's Firewall Manager page:

- Its rule collections run first.
- Threat-intelligence mode can only be made stricter by a child.
- The threat-intelligence allowlist can only be appended to.
- DNS settings are inherited, but a child can override them.
- NAT rules aren't inherited.

How to scope the incident (shape only — check the column names):

```kusto
AZFWNetworkRule
| where TimeGenerated > ago(30d)
| where DestinationIp in ("10.40.8.10","10.40.8.11") and Action == "Allow"
| summarize flows=count(), firstSeen=min(TimeGenerated), lastSeen=max(TimeGenerated)
    by SourceIp, Policy, RuleCollectionGroup, RuleCollection, Rule
```

**2. Production architectural fix**

1. **Contain.** Add a parent deny for the admin API now. Learn says changing a rule to deny drops existing sessions, so it takes effect immediately. Run the query above and hand the source list to the incident owner.
2. **Build a deny baseline in the parent**, as **network** rule collections so they precede every child rule:
   - RCG `platform-baseline`: first allow admin sources (privileged-access subnet) to protected destinations, then deny any source to the `ipg-protected-admin` IP Group on all ports.
   - Add denies for management planes, domain controllers and other crown jewels, kept as IP Groups the platform owns.
3. **One child per firewall, owned by the platform, with team-owned RCGs.**
   - Each team gets a reserved priority band, for example 10,000–10,999, and its own RCG file in Git. Learn allows 90 RCGs per policy (post-July 2022 policies), each up to 2 MB.
   - Teams get no portal write access to the policy. A pipeline identity deploys merged PRs.
4. **Review in the PR, by machine first.** CI lints for:
   - sources or destinations wider than the team's own spoke range;
   - `*` ports or the Any protocol;
   - destinations in protected IP Groups;
   - rule-combination growth against the 20,000 cap ([Q147](#sa-m03/h-q147-third-party-nva-or-azure-firewall-for-a-bank)).
   
   Clean changes need only the team's own approval. Flagged ones add a network-security reviewer through CODEOWNERS. That keeps autonomy for the common case.
5. **Detect what review misses.** Enable **Policy Analytics**. Single-rule analysis shows what traffic each rule actually carries, and rule analytics flags low-use rules. Policy Advisor, which flags overlapping and shadowed rules, is preview and needs the AI Security add-on. Alert on any allowed flow into `ipg-protected-admin` from outside the admin sources.
6. **Add defence in depth at the destination.** AVNM security admin rules deny the admin port from spokes, and the spoke's NSG rules can't override them. The admin API itself requires Entra ID authentication, so a firewall slip isn't a breach on its own.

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

- **Parent deny baseline:** strong and early, but every exception must be added to the parent. The platform team becomes a dependency only for crown-jewel access.
- **PR plus lint:** fast for teams, but only as good as the lint rules. Policy Analytics catches what it misses.
- **Separate firewalls per team** give true isolation, at a large cost and with more hubs. Reserve them for regulated segments.
- **AVNM admin rules** add a second control plane to govern.

#### Follow-up question and quick answer

> **Follow-up:** A team argues that its child policy should be able to override the parent's deny for a legitimate partner integration. How do you handle it?
>
> **Quick answer:** It can't, by design: parent groups always run first. Add a narrow allow in the parent, above the deny, through a time-boxed exception PR with a named owner, an expiry date and Policy Analytics evidence of the actual flows. That keeps the deny baseline as the only route to crown jewels.

> 🔗 **Go deeper:** [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop) · [NSGs and ASGs: segmentation inside the spoke](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke)

> **Module 3 is complete.** The answers continue in [Module 4 answers · Edge Delivery, Load Balancing & API Gateways](#sa-m04).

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
