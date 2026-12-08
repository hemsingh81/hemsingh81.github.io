---
title: Module 3 answers · Enterprise Cloud Networking & Hybrid Connectivity (Q101–Q150)
track: Solution Architect Interview Encyclopedia
date: 2026-12-08
summary: Full architectural answers to the Module 3 scenarios on hub-spoke and Virtual WAN, Private Link and DNS, ExpressRoute and VPN, outbound connectivity and SNAT, and UDRs, NVAs and Azure Firewall, each with the root cause, the production fix, the trade-offs and a bar-raiser follow-up.
---

## In short

This page holds the full answers to Module 3 of the [Solution Architect Interview Encyclopedia](#sa-index-1). The questions cover hub-spoke topology and Azure Virtual WAN; Private Link, Private Endpoints and split-horizon DNS; ExpressRoute, BGP and VPN Gateway; outbound connectivity, NAT Gateway and SNAT exhaustion; and UDRs, NVAs and Azure Firewall.

**Answers so far: Q101–Q125.** Q126–Q145 follow in the next batch. You can see all the remaining titles in [Index Part 1](#sa-index-1/h-module-3-enterprise-cloud-networking-hybrid-connectivity-q101-q150). Earlier modules: [Module 1 answers](#sa-m01) (compute and serverless) and [Module 2 answers](#sa-m02) (AKS and containers).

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
| Private Link | Ships in weeks, works across tenants, no routing change | TCP/UDP and IPv4 only, one service per load balancer frontend, a ~5-minute idle timeout, and the caller's IP is hidden unless you parse Proxy Protocol v2 |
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

> **Coming next:** Q126–Q134 finish this section, then outbound connectivity, NAT Gateway and SNAT exhaustion (Q135–Q142).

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
