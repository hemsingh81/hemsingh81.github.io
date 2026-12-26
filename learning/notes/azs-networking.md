---
title: Chapter 2 · Core networking, load balancing and hybrid connectivity
track: Azure Services Field Guide
date: 2026-12-02
summary: Thirteen Azure networking services, from VNets and NAT Gateway to Front Door and ExpressRoute. For each one you get when to use it, a production checklist, an example design and the config to build it.
---

Two machines stand side by side: the same image, the same rules, the same command. One gets its answer in 80 milliseconds. The other one waits for 30 seconds and gets nothing.

After this chapter, you can find out why. You can also plan the addresses, the ways in and the ways out of a network, before anybody builds on it.

## Learning objectives

After reading this page, you'll be able to:

- Plan address ranges, subnets and a way out to the internet.
- Choose a load balancer using two questions.
- Explain what NSGs, Azure Firewall and private endpoints each do.
- Choose between VPN Gateway and ExpressRoute.

## In short

Networking is the part of Azure that is expensive to change later. Suppose you pick a wrong address range, forget a way out, or choose a load balancer at the wrong layer. When real traffic depends on it, fixing it costs a weekend.

This chapter lists the thirteen networking services that HorizonCloud uses. Each one has the same six points.

- **The private network:** Virtual Network and subnets, NSGs and ASGs, NAT Gateway and Azure Bastion. Since **31 March 2026** new subnets are **private by default**, so every subnet that needs the internet needs an explicit way out.
- **Load balancing:** use Load Balancer (layer 4, regional) or Application Gateway (layer 7, regional, with WAF). For global, use Azure Front Door (layer 7, global edge, with WAF) or Traffic Manager (DNS, global).
- **Control and privacy:** Azure Firewall, Private Link and private endpoints, Azure DNS and DNS Private Resolver.
- **Hybrid:** VPN Gateway and ExpressRoute.

The chapter ends with two decision matrices, one for load balancing and one for hybrid connectivity, and a production checklist you can paste into a design review.

> **Aha!** Almost every Azure networking question is really one of three questions. Where does traffic come **in**? Where does it go **out**? And what **name** does it look up? Keep these three in mind, and the thirteen services fall into place.

## Words you need

| Word | Simple meaning |
|---|---|
| VNet | Your own private network in one Azure region |
| Subnet | A smaller part of a VNet |
| Peering | A direct link between two VNets |
| Egress | Traffic that goes out |
| Load balancer | A service that shares traffic between servers |
| Layer 4 / layer 7 | Working with connections / working with web requests |
| DNS | The system that turns names into addresses |
| TLS | The encryption used by HTTPS |
| WAF | Web application firewall: it blocks harmful web requests |
| SNAT port | A port used for one outgoing connection. There is a limit |
| Private endpoint | A private address for an Azure service, inside your network |
| Zone | A separate datacentre group inside one region |
| Hub and spoke | One central VNet, with product VNets connected to it |
| On-premises | In your own building, not in the cloud |

## The business problem

It is month 2 at HorizonCloud. Horizon Shop takes its first orders. Horizon Learn has its first paying customers in Germany and the Netherlands. Horizon Insights is still only a plan on slides.

**Amit** built the first network the way anyone would without a standard. He opened the portal and created a VNet for each product. Each one got the portal's default address range, `10.0.0.0/16`. The Shop VMs got public IPs, so the team could log in with SSH from home. Everything worked, so nobody questioned it.

Tuesday, 11:30. Amit's screen shows `curl: (28) Failed to connect to api.paymentpartner.example port 443 after 30001 ms`. He runs the same command from a VM on the old subnet next to it: `200 OK` in 80 ms.

He posts both in the team chat with one line: "Same image. Same NSG. Different subnet. What?" Nobody answers for twenty minutes, because nobody knows.

Then three things happened in one week.

1. **Tuesday.** Amit made a new subnet for the Shop's payment workers. It was created after **31 March 2026**, so it was private by default. The workers could not reach the payment partner at all. The old subnet next to it still could. It used default outbound access, which new networks no longer get.
2. **Wednesday.** **Ritu** tried to peer (connect) the Shop VNet with the Learn VNet, so that Learn could call the Shop's catalogue API. Peering failed, because both used `10.0.0.0/16`.
3. **Thursday.** **Shweta** ran an external scan. Port 22 was open to the internet on four VMs, and the Learn admin portal was reachable by anyone who guessed its URL.

**Vikram**, the CTO, asked you for one thing. "Give us a network we won't have to rebuild in a year, and tell us which load balancer to use for what."

Your design has a hub in each region and a spoke for each product. One rule is above all others: **nothing gets a public IP unless it is an edge service whose job is to have one.** An edge service is the first thing that internet traffic reaches.

```mermaid
flowchart LR
  subgraph EDGE["Global edge"]
    AFD["Azure Front Door"]
    TM["Traffic Manager"]
  end
  subgraph HUB["Hub VNet UK South"]
    FW["Azure Firewall"]
    BAS["Azure Bastion"]
    VPNG["VPN Gateway"]
    ERG["ExpressRoute gateway"]
    RES["DNS Private Resolver"]
  end
  subgraph SHOP["Shop spoke"]
    AGW["Application Gateway"]
    LB["Load Balancer"]
    PE["Private Endpoint"]
  end
  NAT["NAT Gateway"]
  MK["Milton Keynes fulfilment centre"]
  MAN["Manchester office"]
  AFD --> AGW
  AGW --> LB
  LB --> PE
  SHOP -->|"peering"| HUB
  FW --> NAT
  MK -->|"ExpressRoute primary, VPN backup"| HUB
  MAN -->|"site-to-site VPN"| HUB
```

That is UK South when everything is finished. West Europe is a copy of it. The **Milton Keynes fulfilment centre** is HorizonCloud's one on-premises *site*.

It runs the warehouse management system that Horizon Shop sends orders to. The **Manchester office** is a branch, not a datacentre. It has staff and one file server.

It joins the hub with its own small site-to-site VPN (see Hybrid connectivity below).

Ritu approves an address plan that is short enough to remember:

| Range | Use |
|---|---|
| `10.40.0.0/22` | Hub, UK South (`vnet-horizon-hub-prod-uks`) |
| `10.41.0.0/20` | Shop spoke, UK South |
| `10.42.0.0/20` | Learn spoke, UK South |
| `10.43.0.0/20` | Insights spoke, UK South |
| `10.44.0.0/22` | Horizon Pay spoke, UK South (added in the multi-service scenarios) |
| `10.45.0.0/24` | `vnet-horizon-finance-prod-uks`, the finance reporting VM, peered to the hub |
| `10.45.1.0/24` | `vnet-horizon-integration-prod-uks`, outbound integration for Logic Apps, peered to the hub |
| `10.45.8.0/21` | `vnet-horizon-acq-prod-uks`, the acquired company's rehosted VMs, peered to the hub |
| `10.50.0.0/22` | Hub, West Europe (`vnet-horizon-hub-prod-weu`) |
| `10.51.0.0/20` | Shop spoke, West Europe |
| `10.52.0.0/20` | Learn spoke, West Europe (`vnet-horizon-learn-prod-weu`) |
| `10.53.0.0/20` | Insights spoke, West Europe |
| `10.55.0.0/24` | `vnet-horizon-blog-prod-weu`, the blog's MySQL, peered to the West Europe hub |
| `172.16.0.0/16` | Milton Keynes, never reused in Azure |
| `172.24.0.0/22` | Manchester office, never reused in Azure |

The pattern is:

- UK South uses `10.40` to `10.45`.
- West Europe adds ten (`10.50` to `10.55`).
- Anything that is not a product spoke is a small extra `/24` from the `.45` and `.55` blocks.

Every VNet on this list peers to its regional hub. So no two may use the same addresses.

> 🔗 **Deep dive:** this chapter lists the services. The Azure Architecture track teaches the design behind them: hub-and-spoke or Virtual WAN, routing and migration. See its [Hub-and-spoke, Virtual WAN and hybrid](#az-hub-spoke) chapter. For a quick reference, see the [AZ-305 cheat sheet's networking section](#az-cheatsheet/h-networking-topology-segmentation-and-egress).

---

## The private network

An address plan takes one boring afternoon. A missing one can take a weekend, and somebody has to explain that weekend to the customers.

> [!IMPORTANT]
> New subnets are private by default since 31 March 2026. If one needs the internet, set up that path yourself.

### Virtual Network and subnets

#### What it is and the problem it solves

**In plain English:** a VNet is a private network that you set up inside one Azure region. It has your own range of addresses, cut into subnets. Your resources talk to each other there on private IPs.

A **Virtual Network (VNet)** is your own private address space inside an Azure region. You put resources in it, such as VMs, AKS nodes, private endpoints and integrated App Service plans. They get private IP addresses from it and can talk to each other without touching the internet.

**An everyday comparison:** a VNet is an office building that you rent. The owner (Azure) owns the walls and wiring. You choose the room numbers (address ranges), how floors are divided (subnets) and which doors are locked (NSGs and routes).

A **subnet** is one floor. Some floors are kept for special services. Azure Firewall must use a floor called `AzureFirewallSubnet`, Bastion uses `AzureBastionSubnet`, and so on.

One difference: a building cannot grow after people move in, but a VNet can get more address ranges later. What is hard is changing the numbers on a floor that people already use. A subnet's range is almost permanent once resources use it.

A VNet is not a real cable. It is a set of rules that Azure's software network applies on every machine. So you do not buy "bandwidth for a VNet", and you cannot spy on another customer's traffic.

**What changed on 31 March 2026.** For years, a VM with no public IP could still reach the internet through **default outbound access**. This was a shared IP owned by Microsoft that you could not control, allow-list or log.

That was retired for new networks on **31 March 2026**. New VNets now create **private subnets** by default: the subnet setting `defaultOutboundAccess` is `false`. A VM there has no way to the internet until you give it one.

Old VMs and VNets keep working. That is why Amit's old subnet still reached the payment partner and his new one did not.

"Then I'll move the workers to the old subnet," Amit says. "There it works."

"It works through an address that isn't ours," Ritu says. "The payment partner wants to know our address. Which one do you give them?"

Amit closes the portal again.

> **Watch out!** "Private subnet" does not mean "cut off". Traffic inside the VNet, across peerings and to private endpoints still flows. Only the automatic way to the internet is gone. You can set up NAT Gateway, Load Balancer outbound rules, or a public IP on the VM itself. Or you can set up a UDR (your own route) to a firewall or NVA (a network appliance).

#### When to use it and when not

Use a VNet when a workload needs to be reached privately. Examples are VMs, AKS and private endpoints for Azure services. Others are App Service or Functions with VNet integration, Container Apps environments and API Management in internal mode. Also use it for anything that must talk to the Milton Keynes site.

Decision triggers:

- **A new product or environment** gets its own spoke VNet, not a new subnet in another team's spoke. A spoke is the unit of ownership and limits how far a problem spreads. For example, a wrong route in the Learn spoke doesn't stop the Shop's checkout.
- **A new tier inside a product** (web, app, data, private endpoints) gets its own subnet, so you can apply different NSGs and routes.
- **A platform service that demands a dedicated subnet** gets one. These are Application Gateway, Azure Firewall, Bastion, VPN and ExpressRoute gateways (`GatewaySubnet`), and DNS Private Resolver endpoints. Delegated services such as SQL Managed Instance or PostgreSQL flexible server get one too.

When not to:

- **Don't create a VNet just to look private.** Take a Function app that only reads a public SaaS API and writes to a storage account through its private endpoint. It needs VNet integration, not its own VNet.
- **Do not use one giant flat VNet for every product.** You lose clear owners, and one NSG mistake exposes everything.
- **Do not peer everything to everything.** Peering does not pass through (spoke A does not reach spoke B through the hub by itself), and this is on purpose. Traffic between spokes should go through the hub firewall, where you can see and control it.

| Compared with | Choose the VNet when | Choose the other when |
|---|---|---|
| **Virtual WAN** | You want full control of the hub, few regions, and your own firewall and DNS design | You have many regions or branches and want Microsoft to run the hub routing |
| **Service endpoints** | You need a private IP for the PaaS service, reachable from on-premises | You only need to restrict a PaaS service to traffic from one subnet, and on-premises doesn't need it |

**Worked example: splitting the Shop spoke into subnets.** The Shop's `/20` holds 4,096 addresses. The reference architecture below uses them like this:

| Subnet | Size | Addresses | Usable (5 reserved) | What decides the size |
|---|---|---|---|---|
| Application Gateway | `/24` | 256 | 251 | Autoscale instances plus spare room for maintenance |
| App | `/23` | 512 | 507 | VNet-integrated apps and VMs |
| AKS nodes | `/22` | 1,024 | 1,019 | Flat CNI gives every pod a VNet IP |
| Private endpoints | `/24` | 256 | 251 | One IP per endpoint |

That uses half the spoke and leaves half for growth. Check the AKS line. With a flat CNI (every pod gets a VNet address) and 30 pods per node, each node takes 31 addresses: one for itself and 30 for pods.

So a `/22` limits the cluster to about 32 nodes. An upgrade also needs spare room for extra nodes (illustrative; check your CNI mode). An overlay CNI changes this maths completely.

That is why the CNI choice belongs in the address plan.

> **Where this stops:** a VNet lives in one region. Peerings do not pass through: spoke A cannot reach spoke B through the hub unless something in the hub routes it. A VNet gives private addresses, not security. Without NSGs and routes, everything inside can reach everything else. And private by default only removes the automatic way to the internet. It does not stop a resource with its own public IP.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Address space | A `/22` or `/23` spoke from the same IPAM plan, never the portal default | A `/20` spoke per product per region, allocated from a central plan or Azure Virtual Network Manager IPAM; no overlap with on-premises or other clouds |
| Subnet sizing | Small, but leave room | Size for peak plus growth. Azure reserves **5 addresses in every subnet**. AKS with a flat CNI and Application Gateway autoscale both use up addresses fast |
| Outbound | Private subnets plus NAT Gateway or the hub firewall | Private subnets everywhere (`defaultOutboundAccess: false`), egress through the hub firewall and its NAT Gateway |
| Segmentation | One NSG per subnet | One NSG per subnet, ASGs for roles, deny-by-default inbound, VNet flow logs on |
| Routing | System routes | UDR on every spoke subnet sending `0.0.0.0/0` to the firewall; BGP route propagation off where the firewall must see on-premises traffic |
| Peering | Spoke to hub only | Spoke to hub only, with "use remote gateways" on the spoke so it can reach Milton Keynes through the hub |
| DDoS | Infrastructure protection (always on, free) | Consider **DDoS Network Protection** on VNets with public endpoints; check current pricing, as it's billed per protected plan |
| Governance | Tags | Azure Policy denying public IPs on NICs, requiring NSGs on subnets and denying `defaultOutboundAccess: true` |
| Identity and RBAC | Team owns its spoke | Platform team owns VNets, peerings and route tables. Product teams get a custom role that can **join** subnets (`Microsoft.Network/virtualNetworks/subnets/join/action`) but not edit them |
| HA | Nothing to configure | A VNet spans every zone in its region. Zone resilience comes from the resources you place in it, so spread them across zones |
| Cost traps | Idle gateways in dev hubs | **Inter-region peering** and egress are billed. Data between **availability zones has been free since May 2024**, so zone redundancy no longer costs extra for data transfer |

**Special cases and exceptions:**

- **Small subnets lose much space.** Azure keeps 5 addresses in every subnet, so a `/29` has only 3 you can use. A tiny subnet for "just one thing" often cannot take a second copy during maintenance.
- **Adding address space to a peered VNet.** Say you add a range to a hub or spoke. Then the peering has to be synced before the other side sees the new range. Build the sync into the change.
- **A partner uses the same range.** The payment partner or a bought company may use the same private range as one of your spokes. Then a later VPN or peering is blocked. Ask for their ranges before you choose yours. Keep the "never reused" rows of the address plan true.

#### Reference architecture

```mermaid
flowchart TB
  subgraph HUB["vnet-horizon-hub-prod-uks 10.40.0.0/22"]
    FWS["AzureFirewallSubnet /26"]
    BS["AzureBastionSubnet /26"]
    GWS["GatewaySubnet /27"]
    INB["Resolver inbound /28"]
  end
  subgraph SPOKE["Shop spoke 10.41.0.0/20"]
    AGS["Application Gateway subnet /24"]
    APP["App subnet /23, private"]
    AKS["AKS nodes /22, private"]
    PES["Private endpoints /24"]
  end
  VNM["Virtual Network Manager IPAM"]
  SPOKE -->|"peering, use remote gateways"| HUB
  VNM -.->|"allocates ranges"| SPOKE
  VNM -.->|"allocates ranges"| HUB
```

#### Configure it

```bash
# A spoke VNet with a private app subnet. Shape only — check the current CLI for flag names.
az network vnet create \
  --resource-group rg-horizon-shop-prod-uks \
  --name vnet-horizon-shop-prod-uks \
  --address-prefixes 10.41.0.0/20

az network vnet subnet create \
  --resource-group rg-horizon-shop-prod-uks \
  --vnet-name vnet-horizon-shop-prod-uks \
  --name snet-app \
  --address-prefixes 10.41.2.0/23 \
  --default-outbound false \
  --network-security-group nsg-horizon-shop-app-prod-uks \
  --route-table rt-horizon-shop-prod-uks
```

```bicep
// Shape only — check the current API version for Microsoft.Network.
resource vnet 'Microsoft.Network/virtualNetworks@2024-05-01' = {
  name: 'vnet-horizon-shop-prod-uks'
  location: 'uksouth'
  properties: {
    addressSpace: { addressPrefixes: [ '10.41.0.0/20' ] }
    subnets: [
      {
        name: 'snet-app'
        properties: {
          addressPrefix: '10.41.2.0/23'
          defaultOutboundAccess: false        // private subnet, explicit egress only
          networkSecurityGroup: { id: nsgApp.id }
          routeTable: { id: rtSpoke.id }      // 0.0.0.0/0 to the hub firewall
        }
      }
      {
        name: 'snet-pe'
        properties: {
          addressPrefix: '10.41.8.0/24'
          defaultOutboundAccess: false
          privateEndpointNetworkPolicies: 'Enabled'  // let NSGs and UDRs apply to PEs
        }
      }
    ]
  }
}
```

#### Field notes

**War story.** Amit's overlapping `10.0.0.0/16` VNets were empty enough to delete and create again in week 3. In month 6, new addresses would have meant rebuilding AKS clusters and every private endpoint. The address plan is the only networking decision that costs more for every day you delay it.

> **Interview tip:** *"A VM in a subnet created last week can't reach the internet, but an identical VM in an older subnet can. Why?"* New subnets have been private by default since 31 March 2026; give the new one an explicit egress path such as NAT Gateway.

> **Mini-challenge:** The Learn team asks for a `/24` spoke in West Europe "because we only run 12 VMs". Nine months later they move to AKS with a flat CNI and 30 pods per node. What breaks, and what should the address plan have said?
>
> <details><summary>Answer</summary>
>
> The `/24` has 251 usable addresses. Private endpoints and an Application Gateway subnet take their share even before the 12 VMs. The node pool can then hold only a few nodes at 31 addresses each. An upgrade's extra nodes have no room. Scaling stops at a limit that nobody chose.
>
> The plan should size spokes for the platform they will probably run, not the VMs they run today. HorizonCloud gives every product spoke a `/20` from the address plan (Learn's West Europe spoke is `10.52.0.0/20`). It writes the CNI choice next to it, because an overlay CNI would make the `/24` workable.
>
> </details>

> 🔗 **Deep dive:** CIDR planning and IPAM are taught in [Hub-and-spoke: CIDR planning and IPAM](#az-hub-spoke/h-cidr-planning-and-ipam-the-decision-you-can-t-undo). For how AKS spends subnet addresses, read the Kubernetes track's [IP planning inside the hub and spoke](#k8s-networking/h-ip-planning-inside-the-hub-and-spoke).

### NSGs and ASGs

#### What it is and the problem it solves

**In plain English:** an NSG is a list of who may talk to whom, and on which ports. It is checked for every connection at the edge of a subnet or a VM's network card.

A **network security group (NSG)** is a list of allow and deny rules for a subnet or a network interface (network card). Each rule checks the source, destination, port and protocol. Rules are checked in priority order, from 100 (first) to 4096 (last), and the first match wins.

Below your rules are default rules. They allow traffic inside the VNet, allow the Azure load balancer's health checks and block all other traffic coming from the internet.

An NSG is **stateful**. If you allow an inbound request on 443, the reply goes back out without needing an outbound rule.

An **application security group (ASG)** is a label that you put on network cards, such as `asg-shop-web` or `asg-shop-api`. NSG rules can then say "allow `asg-shop-web` to reach `asg-shop-api` on 8443" and do not need IP addresses. When the API grows from three VMs to ten, nobody edits a rule.

**An everyday comparison:** an NSG is a guard on each floor with a printed list. An ASG is a coloured badge. The list says "blue badges may enter the server room", and the guard does not need to know any names.

One difference: a guard notices strange behaviour. An NSG only checks the addresses and ports on the outside of the envelope, never the content. So an allowed port lets an attack through as easily as a normal request.

#### When to use it and when not

Use an NSG on **every subnet** that allows one, as a baseline. Use ASGs whenever a rule is about a **role** rather than a fixed address.

Decision triggers:

- You need **east-west segmentation inside a spoke**: web may call API, API may call data, nothing else.
- You need to **block management ports** (22, 3389) from everywhere except Azure Bastion's subnet.
- You need a **cheap filter on every machine** with no speed limit of its own.

When not to:

- **Don't use NSGs for FQDN filtering or TLS inspection.** NSGs see IPs and ports only. "Allow `api.paymentpartner.example`" is an Azure Firewall application rule.
- **Don't rely on NSGs alone for spoke-to-spoke or internet egress control.** You get no central log of decisions or threat intelligence. That's the firewall's job.
- **Don't put NSGs on `GatewaySubnet`.** Microsoft doesn't support it and it can break the gateway. `AzureFirewallSubnet` doesn't accept an NSG either.

"I'll write the payment partner's name into the NSG," Amit says.

"The NSG can't read names," Shweta says. "It reads numbers: addresses and ports. If you want to say a name, talk to the firewall."

| Compared with | NSG and ASG | Azure Firewall |
|---|---|---|
| Layer | 3 and 4 | 3 to 7 |
| Where it runs | Every host, distributed | A central, scaled service in the hub |
| Names | Service tags and ASGs | FQDNs, FQDN tags, web categories |
| Cost | No charge for the NSG itself | Hourly plus per GB processed |
| Best for | Segmentation inside and between subnets | Egress control, spoke-to-spoke inspection, threat intel |

**Worked example: three connections against the API subnet's NSG.** The NSG has the two rules from the Bicep below, plus the default rules underneath. The first is priority 1000, web to API on 8443. The second is priority 1010, SSH from the Bastion subnet.

| Connection | Rules checked, in order | Result |
|---|---|---|
| Web VM in `asg-shop-web` to the API on 8443 | 1000 matches | **Allowed** |
| SSH from the internet to an API VM on 22 | 1000 and 1010 don't match; the default deny for internet traffic matches | **Denied** |
| A new batch VM in the same spoke, in no ASG, to the API on 8443 | 1000 and 1010 don't match; the default `AllowVnetInBound` rule at 65000 matches | **Allowed** |

The third row surprises people. The default rules allow anything with the `VirtualNetwork` tag. That covers the VNet, peered VNets and on-premises ranges learned through the gateway.

An ASG rule only *adds* a way in. To make it the *only* way in, add a deny rule for `VirtualNetwork` on that port. Give it a priority number lower than the default rules, such as 4090.

> **Where this stops:** NSGs filter by address, port and protocol, and nothing else: no names, no content, no users. They are stateful (they remember connections), so the reply to an allowed request always gets back. They also do not log their decisions on their own. Without VNet flow logs, a blocked packet leaves no record. For example, a supplier says "we can't connect", and you have nothing to look at.

#### Production configuration checklist

| Area | Recommendation |
|---|---|
| Tier and HA | No SKU, no instances, no extra charge. Rules are enforced on every host, so there's nothing to scale or make zone-redundant |
| Scope | One NSG per subnet, associated at subnet level. Avoid NIC-level NSGs unless you have a specific reason; two layers of rules mean twice the debugging |
| Inbound baseline | Explicit deny for 22 and 3389 from `Internet` at a low priority number; allow them only from the `AzureBastionSubnet` range |
| Rule style | Use **service tags** (`AzureLoadBalancer`, `AzureFrontDoor.Backend`, `Storage.UKSouth`) and **ASGs**. Avoid raw IP lists |
| Priority plan | Reserve bands: 100–999 platform rules, 1000–2999 workload rules, 4000–4096 explicit denies. Leave gaps of 10 |
| Private endpoints | Set `privateEndpointNetworkPolicies` on the PE subnet so NSGs apply to private endpoints (the default is `Disabled`) |
| Logging | **VNet flow logs** to a storage account plus Traffic Analytics in Log Analytics. Microsoft is retiring NSG flow logs in favour of VNet flow logs; check the current docs for dates |
| Governance | Azure Policy: require an NSG on every subnet; deny inbound `*` from `Internet` on management ports |
| Cost traps | NSGs are free. Flow logs and Traffic Analytics are not; choose how long to keep the logs |

**Special cases and exceptions:**

- **Two NSGs, both must agree.** Say there is one NSG on the subnet and one on a network card. Incoming traffic must pass the subnet's rules and then the card's. For example, the subnet lets port 8443 in, but the card still says no. That looks like a block with no cause.
- **Removing a rule does not cut open connections.** They can continue after you delete the rule that allowed them. After you close a hole such as port 22, restart the open sessions or the VM connections. Do not just assume they are gone.
- **ASGs stay inside one VNet.** Every NIC in an ASG must be in the same VNet. So a rule can't say "Learn's web tier may call Shop's API" across spokes. That's a firewall rule in the hub.

#### Reference architecture

```mermaid
flowchart LR
  AGW["Application Gateway"]
  subgraph WEB["snet-web, NSG"]
    W1["VM in asg-shop-web"]
  end
  subgraph API["snet-api, NSG"]
    A1["VM in asg-shop-api"]
  end
  subgraph PEN["snet-pe, NSG"]
    PE["Private Endpoint"]
  end
  SQL["Azure SQL Database"]
  BAS["Azure Bastion"]
  AGW -->|"443 allowed from AGW subnet"| W1
  W1 -->|"8443 asg-shop-web to asg-shop-api"| A1
  A1 -->|"1433 asg-shop-api to PE subnet"| PE
  PE --> SQL
  BAS -.->|"22 from AzureBastionSubnet only"| A1
```

#### Configure it

```bash
az network asg create -g rg-horizon-shop-prod-uks -n asg-shop-web
az network asg create -g rg-horizon-shop-prod-uks -n asg-shop-api

az network nsg rule create -g rg-horizon-shop-prod-uks \
  --nsg-name nsg-horizon-shop-api-prod-uks -n allow-web-to-api \
  --priority 1000 --direction Inbound --access Allow --protocol Tcp \
  --source-asgs asg-shop-web --destination-asgs asg-shop-api \
  --destination-port-ranges 8443

az network nsg rule create -g rg-horizon-shop-prod-uks \
  --nsg-name nsg-horizon-shop-api-prod-uks -n deny-mgmt-from-internet \
  --priority 4000 --direction Inbound --access Deny --protocol '*' \
  --source-address-prefixes Internet --destination-port-ranges 22 3389
```

```bicep
// Shape only — check the current API version.
resource nsgApi 'Microsoft.Network/networkSecurityGroups@2024-05-01' = {
  name: 'nsg-horizon-shop-api-prod-uks'
  location: 'uksouth'
  properties: {
    securityRules: [
      {
        name: 'allow-web-to-api'
        properties: {
          priority: 1000
          direction: 'Inbound'
          access: 'Allow'
          protocol: 'Tcp'
          sourceApplicationSecurityGroups: [ { id: asgWeb.id } ]
          destinationApplicationSecurityGroups: [ { id: asgApi.id } ]
          sourcePortRange: '*'
          destinationPortRange: '8443'
        }
      }
      {
        name: 'allow-ssh-from-bastion'
        properties: {
          priority: 1010
          direction: 'Inbound'
          access: 'Allow'
          protocol: 'Tcp'
          sourceAddressPrefix: '10.40.1.0/26'   // AzureBastionSubnet in the hub
          destinationAddressPrefix: '*'
          sourcePortRange: '*'
          destinationPortRange: '22'
        }
      }
    ]
  }
}
```

#### Field notes

**War story.** Shweta's scan found port 22 open on four VMs. The NSGs had a rule that allowed 22 from "the office IP". During a week of working from home, someone changed it to `*` (anyone) "for an hour". Nothing changed it back. The fix changed the design: Bastion for all access, a Policy that blocks management ports from `Internet`, and an ASG rule that only the Bastion subnet can match.

> **Interview tip:** *"An NSG allows 443 inbound. Do you need an outbound rule for the response?"* No. NSGs are stateful, so return traffic for an allowed flow is permitted automatically.

> 🔗 **Deep dive:** rule evaluation and spoke segmentation are covered in [Hub-and-spoke: NSGs and ASGs](#az-hub-spoke/h-nsgs-and-asgs-segmentation-inside-the-spoke). The Zero Trust view, with a segmentation matrix, is in [Zero Trust: NSGs, ASGs and segmentation](#sec-zero-trust/h-nsgs-asgs-and-segmentation).

### NAT Gateway

#### What it is and the problem it solves

**In plain English:** NAT Gateway is the one door that a private subnet uses to reach the internet. All outgoing traffic leaves from a few public addresses that you own, and nothing can come in through it.

**NAT Gateway** gives every VM, scale set VM, AKS node or VNet-integrated app in a subnet one shared way out to the internet, with known addresses. It changes private source addresses into one or more public IPs that you own. This is called **source network address translation (SNAT)**.

**An everyday comparison:** a company phone system. Hundreds of desk phones share a few outside lines. Each outgoing call borrows a place on a line. If all places are busy, the next call gets a busy tone, although the phones are fine. In networking, the places are **SNAT ports**.

One difference: a busy phone system gives a busy tone at once. When SNAT ports run out, the app gets no clear "busy" message. It gets slow connections, timeouts and resets. These look just like a partner API that works badly.

NAT Gateway solves three problems at once:

1. **Private subnets need a way out.** Since 31 March 2026, new subnets have none by default.
2. **Partners want to allow-list your IPs.** NAT Gateway gives you a fixed public IP or a public IP prefix that you control.
3. **SNAT port exhaustion.** It allocates ports dynamically across the whole subnet from a large pool, instead of a small fixed slice per instance.

It's **outbound only**. Nothing on the internet can start a connection to a VM through NAT Gateway.

**SKUs.** **Standard** is zonal: you fix it to one zone, or leave it with no zone. **StandardV2** went **GA in January 2026**. It's **zone-redundant**, costs the same as Standard, and requires **StandardV2 public IPs**.

There's **no in-place upgrade** from Standard; you create a new one and swap. StandardV2 **isn't supported on delegated subnets** for SQL Managed Instance, Azure Container Instances or PostgreSQL flexible server.

#### When to use it and when not

Use NAT Gateway on **every private subnet that needs internet egress** and doesn't send its egress through a firewall. In a hub-and-spoke design, also attach one to `AzureFirewallSubnet`, so the firewall SNATs through NAT Gateway's larger port pool and fixed IPs.

Decision triggers:

- Outgoing connections sometimes fail or time out under load, while CPU is low. This is the usual sign that SNAT ports have run out.
- A third party needs **a short, stable list of your egress IPs**.
- App Service, Functions or Container Apps with VNet integration must call out from **a known IP**.

When not to:

- **Inbound traffic.** Use Load Balancer, Application Gateway or Front Door.
- **You need to inspect or filter egress.** NAT Gateway filters nothing. Send the traffic through Azure Firewall and attach NAT Gateway to the firewall subnet.
- **Traffic to Azure PaaS.** Use private endpoints instead, so the traffic never needs SNAT at all.

| Egress option | SNAT ports | Choose it when |
|---|---|---|
| **NAT Gateway** | Dynamic pool, shared by the subnet | Default choice for private subnets |
| Load Balancer outbound rules | Pre-allocated per backend instance | The workload already sits behind a Standard Load Balancer and the numbers are small and predictable |
| Instance-level public IP | All ports for that one VM | Rare cases, chosen on purpose. It also exposes the VM |
| Azure Firewall through a UDR | The firewall's public IPs, or its NAT Gateway | Egress must be inspected and logged |

> **Where this stops:** NAT Gateway handles only outgoing connections, in one region, for the subnets you attach it to. It does not filter, check or log where traffic goes (the firewall does that). It does not help incoming traffic. It also cannot fix an app that opens a new connection for every request; it only delays the day the ports run out.

#### SNAT port exhaustion: the maths

You may be asked to do this maths on a whiteboard, so learn the steps.

**Rule 1: what a port is for.** Each outgoing connection is identified by five values (the 5-tuple): protocol, source IP, source port, destination IP and destination port. After SNAT, the source IP is your public IP.

So **every connection open at the same time from one public IP to the same destination IP and port needs its own source port.**

**Rule 2: how many ports there are.** Each public IP gives NAT Gateway **64,512 SNAT ports** (ports 1024 to 65535). NAT Gateway accepts **up to 16 public IPs**, or a prefix, so the maximum is 16 × 64,512 = **1,032,192 ports**. Check the current limits page before you design close to this maximum.

**Rule 3: ports are not freed at once.** A port stays busy while the connection is open, and for a short time after it closes. If your app opens a new connection for each request and never reuses them, busy ports pile up.

**Rule 4 (Little's law).** The number of busy ports is about the **number of new connections per second** multiplied by **how long each one keeps its port**.

> ports in use ≈ new connections per second × seconds each port is held

**HorizonCloud's numbers (illustrative).**

- Horizon Shop's storefront, which runs checkout, grows to **6 App Service VMs** at the lunchtime peak.
- At peak, each one makes **3,000 calls a minute** to the payment partner, which is behind **one IP on port 443**.
- The code creates a new `HttpClient` for every call, so every call is a new connection.
- Assume each port is kept for about **120 seconds** from first use to reuse. This is the connection's life plus the wait time. It is an example figure, not a fixed platform value.

| Step | Calculation | Result |
|---|---|---|
| New connections per instance | 3,000 ÷ 60 | 50 per second |
| Ports held per instance | 50 × 120 | 6,000 |
| Ports held across the plan | 6,000 × 6 | 36,000 |
| What App Service gives each instance without NAT Gateway | a small pre-allocated slice, documented as **128 ports**; check the current docs | **exhausted at under 3% of demand** |
| With NAT Gateway and 1 public IP | 64,512 shared ÷ 36,000 | about 1.8× more than needed |
| With NAT Gateway and 2 public IPs | 129,024 ÷ 36,000 | about 3.6× more than needed |
| With connection pooling (say 50 kept-alive connections per instance) | 50 × 6 | **300 ports**, whatever the request rate |

The sizing formula Ritu puts in the standard:

> public IPs needed = ceiling( peak new connections per second × hold seconds × safety factor ÷ 64,512 )

Take 300 new connections a second across the plan, 120 seconds of hold and a safety factor of 2. That's 72,000 ÷ 64,512, rounded up to **2 public IPs**.

"So we add two addresses, and we're finished," Amit says.

"Then we've bought some time," Ritu says. "Look at the last row of the table. How many ports?"

"300. For the same traffic?"

"For the same traffic."

> **Aha!** The last row of the table is the real fix. NAT Gateway gives you more room. **Reusing connections** removes the problem. Do both.

#### Production configuration checklist

| Area | Recommendation |
|---|---|
| SKU | **StandardV2** for new production subnets (zone-redundant), with StandardV2 public IPs. Standard only where StandardV2 isn't supported, such as some delegated subnets; there, deploy one zonal NAT Gateway per zone with zonal resources |
| Public IPs | At least **2 public IPs** or a small **public IP prefix** in production, so you have spare ports and a stable range for partner allow-lists |
| Placement | On every private workload subnet that needs the internet, or on `AzureFirewallSubnet` when egress goes through the firewall |
| App Service and Functions | Regional VNet integration with **outbound internet traffic routed through the VNet** (the "route all" setting), plus NAT Gateway on the integration subnet. Without route all, internet calls bypass the subnet and its NAT Gateway |
| Idle timeout | Default 4 minutes, configurable up to 120. Raise it only if long-lived idle connections are being dropped; higher values hold ports longer |
| Monitoring | Alert on SNAT connection count, dropped packets and the datapath availability metric (names shape only — check the current metrics list) |
| Identity and security | Nothing to authenticate; control who can change the NAT Gateway and its IPs with RBAC (Network Contributor on the hub resource group only) |
| Cost traps | Charged **per hour and per GB processed**. If traffic to Azure PaaS could use a private endpoint, you pay the per-GB charge for nothing. **Ashok** tracks NAT and firewall processing charges as their own line in the FinOps review |

**Special cases and exceptions:**

- **Changing the IPs breaks allow-lists.** A new public IP, or a move from Standard to StandardV2 (which needs new StandardV2 IPs), changes your outgoing addresses. Tell partners first. Or use a prefix (block of addresses) with spares, so the range they allow stays the same.
- **Quiet long connections are cut.** A WebSocket or database connection that is silent longer than the idle timeout is dropped with no message. Send TCP keep-alives more often than the timeout. Do not raise the timeout for everyone.
- **NAT Gateway wins for outgoing traffic.** Once a subnet has a NAT Gateway, outgoing connections use it. This is true even from a VM with its own public IP, or behind a load balancer with outbound rules (check the current precedence docs). Partners who allowed the VM's own IP will see a new one.

#### Reference architecture

```mermaid
flowchart LR
  subgraph SPOKE["Shop spoke"]
    APP["App Service checkout, VNet integrated"]
    INT["Integration subnet, route all on"]
  end
  NAT["NAT Gateway StandardV2"]
  PIP["Public IP prefix, 2 addresses"]
  PAY["Payment partner API on 443"]
  APP --> INT
  INT --> NAT
  NAT --- PIP
  NAT -->|"SNAT from a fixed, allow-listed range"| PAY
```

When egress is inspected, the same NAT Gateway moves to the hub: spoke UDR to Azure Firewall, and NAT Gateway on `AzureFirewallSubnet`.

#### Configure it

```bash
# Shape only — StandardV2 SKU names and flags: check the current CLI docs.
az network public-ip prefix create -g rg-horizon-hub-prod-uks \
  -n ippre-horizon-egress-prod-uks --length 31 --sku StandardV2

az network nat gateway create -g rg-horizon-hub-prod-uks \
  -n ng-horizon-egress-prod-uks --sku StandardV2 \
  --public-ip-prefixes ippre-horizon-egress-prod-uks \
  --idle-timeout 4

# The gateway sits in the hub resource group, so pass its full ID, not its name
az network vnet subnet update -g rg-horizon-shop-prod-uks \
  --vnet-name vnet-horizon-shop-prod-uks -n snet-integration \
  --nat-gateway "$(az network nat gateway show -g rg-horizon-hub-prod-uks -n ng-horizon-egress-prod-uks --query id -o tsv)"

# App Service: send all outbound traffic through the integration subnet.
az webapp config set -g rg-horizon-shop-prod-uks -n app-horizon-storefront-prod-uks \
  --vnet-route-all-enabled true
```

```bicep
// Shape only — check the current API version and the StandardV2 SKU name.
resource natGw 'Microsoft.Network/natGateways@2024-05-01' = {
  name: 'ng-horizon-egress-prod-uks'
  location: 'uksouth'
  sku: { name: 'StandardV2' }
  properties: {
    idleTimeoutInMinutes: 4
    publicIpPrefixes: [ { id: egressPrefix.id } ]
  }
}
```

#### Field notes

**War story.** This is the storefront incident from [Chapter 1](#azs-compute), seen from the network side. In month 3, two weeks after the storefront moved to App Service, checkout started to fail at lunchtime. There were sometimes `SocketException` errors while CPU was at 15%.

The app was connected to the VNet, but **route all** was off and its subnet had no NAT Gateway. So internet calls still used App Service's own small set of SNAT ports. The maths above is the review written after the incident.

The fix had three parts:

- a NAT Gateway on that subnet with 2 public IPs from the prefix;
- route all turned on;
- one `IHttpClientFactory` client instead of a new `HttpClient` for every call. This cut the busy ports to about 300.

> **Interview tip:** *"Your App Service makes thousands of outbound HTTPS calls a minute and fails intermittently with low CPU. What limit did you hit?"* SNAT port exhaustion. Add a NAT Gateway on the VNet integration subnet with route all on. Size its public IPs with the ports formula, and fix connection reuse in the code.

> 🔗 **Deep dive:** egress patterns and the firewall-plus-NAT design are in [Hub-and-spoke: egress, NAT Gateway and SNAT](#az-hub-spoke/h-egress-nat-gateway-snat-and-the-end-of-default-outbound-access) and the interview treatment in [AZ-305 Tier 2, Q33](#az-interview-tier2/h-q33-how-does-outbound-internet-access-work-in-azure-what-is-snat-port-exhaustion-and-why-use-nat-gateway). The code side is the System Design track's [HttpClient pooling that respects DNS](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns).

### Azure Bastion

#### What it is and the problem it solves

**In plain English:** Bastion is the one controlled way for a person to open a remote session on a VM. The VM needs no public IP and no open management port.

**Azure Bastion** is a managed jump host (a safe entry machine). Administrators open an RDP or SSH session to a VM through the Azure portal or their own client, over TLS on port 443. Bastion then connects to the VM on its **private** IP.

The VM needs no public IP, and no NSG needs to open 22 or 3389 to the internet.

**An everyday comparison:** a reception desk with staff. Visitors get no key to the side door. They sign in, show their badge (their Microsoft Entra identity and RBAC role), and someone takes them to the room. Every visit is written in the reception log.

One difference: the log records who went in and when, not what they did there. Unless you use Premium with session recording, Bastion cannot tell an auditor which commands were typed.

It solves the problem from Shweta's Thursday scan directly: four VMs with SSH open to everyone.

**SKUs** (per the current comparison page):

| SKU | What you get | Use it for |
|---|---|---|
| **Developer** | Free, one VM connection at a time, **no VNet peering** support | A single dev VM in the same VNet |
| **Basic** | A dedicated deployment with **2 fixed instances** | A small set of systems with a few admins |
| **Standard** | **Scalable instance count**, plus features such as native client and IP-based connection (check the current comparison page for the exact list) | A hub serving peered spokes |
| **Premium** | Standard plus **session recording** and **private-only deployment** | Regulated access, where sessions must be recorded or Bastion must have no public IP |

You can **upgrade** a SKU but **not downgrade** it, so don't start at Premium "to be safe".

#### When to use it and when not

Use Bastion whenever a person needs a live session on a VM: emergency access, old Windows servers, or finding a bug on a scale set VM.

Decision triggers:

- Any NSG rule that allows 22 or 3389 from `Internet` or a home IP.
- An audit requirement to **record** admin sessions (Premium).
- Admins who need the native `ssh` or `mstsc` client rather than a browser tab (Standard or above).

When not to:

- **AKS nodes.** Use `kubectl` against a private cluster through a self-hosted runner or a jump VM, or `az aks command invoke`. Don't SSH into nodes as a habit.
- **PaaS services.** There's no VM to log in to. Use private endpoints and data-plane RBAC.
- **Routine changes.** If engineers use Bastion every day to change settings, the real fix is infrastructure as code and a pipeline.

| Compared with | Bastion | A jump VM with a public IP | Just-in-time VM access |
|---|---|---|---|
| Public IP on the VM | None | On the jump box | Yes, opened on request |
| Patching | Microsoft | You | You |
| Audit | Entra sign-in plus optional recording | Whatever you build | Defender for Cloud log |

**Worked example: the 02:00 fix.** The nightly report VM's job hangs at 02:00 and the on-call engineer, Amit this week, is paged.

1. He activates his eligible **Virtual Machine Administrator Login** role in PIM for one hour, with MFA and a reason that links the incident.
2. He runs `az network bastion ssh` with Entra authentication. Bastion in the hub connects over the peering to the VM's private IP on 22.
3. He restarts the stuck service. The session is in the Bastion logs in Log Analytics, and his sign-in is in Entra's.
4. At 03:00 the role expires on its own. Nobody has to remember to remove anything, and the VM never had a public IP.

> **Where this stops:** Bastion controls the way to a VM, not what happens on it. An admin with the role can still do anything the role allows. Bastion needs a working operating system and network on the VM. For a VM that will not start, use the serial console. It is also for people, not pipelines. Automation should use run commands or a pipeline agent, not live sessions.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| SKU | Developer for a single VM | **Standard** in each regional hub; **Premium** if sessions must be recorded or Bastion must be private-only |
| Placement | Same VNet as the VM | `AzureBastionSubnet` in the **hub**, at least `/26`, reaching spokes through peering |
| NSGs | Default | NSG on `AzureBastionSubnet` with the rules Microsoft documents; on spoke subnets, allow 22 and 3389 **only** from the Bastion subnet range |
| Identity | Contributor for the dev | Reader on the Bastion resource and the VM, plus **Virtual Machine Administrator Login** or **User Login** for Entra sign-in to the VM. Make the admin role eligible in **PIM** (turned on only when needed), not always active |
| Scaling and HA | Fixed | Set the instance count for peak concurrent sessions; deploy across zones where the region supports it (check current zone support for Bastion) |
| Logging | Off | Diagnostic settings to Log Analytics for session logs; with Premium, session recordings to a storage account with immutability |
| Cost traps | A Standard Bastion left running in every dev VNet | Charged per hour per instance. One shared hub Bastion per region replaces one per spoke |

**Special cases and exceptions:**

- **The Bastion subnet's NSG is strict.** An NSG on `AzureBastionSubnet` must allow the documented incoming and outgoing rules (including management traffic), or setup and sessions fail. Copy the documented rules exactly.
- **Entra sign-in needs the VM extension.** Entra-authenticated SSH or RDP only works if two things are true. The VM has the Entra login extension, and the user holds a VM login role. Without them, the native client falls back to local accounts.
- **Session recordings are proof for auditors.** Premium recordings land in a storage account; if that account allows deletes, the evidence can disappear. Give it an immutability policy and a separate owner.

#### Reference architecture

```mermaid
flowchart LR
  ADM["Admin with Entra ID and PIM"]
  subgraph HUB["Hub VNet"]
    BAS["Azure Bastion Standard"]
  end
  subgraph SPOKE["Shop spoke"]
    VM["Virtual Machine, no public IP"]
  end
  ENTRA["Microsoft Entra ID"]
  LAW["Log Analytics"]
  ADM -->|"443, portal or native client"| BAS
  ADM -.->|"sign-in and role check"| ENTRA
  BAS -->|"22 or 3389 over peering, private IP"| VM
  BAS -.->|"session logs"| LAW
```

#### Configure it

```bash
# Shape only — check the current CLI flags for SKU features.
az network public-ip create -g rg-horizon-hub-prod-uks -n pip-horizon-bastion-prod-uks \
  --sku Standard --zone 1 2 3

az network bastion create -g rg-horizon-hub-prod-uks -n bas-horizon-hub-prod-uks \
  --vnet-name vnet-horizon-hub-prod-uks --public-ip-address pip-horizon-bastion-prod-uks \
  --sku Standard --scale-units 2 --enable-tunneling true

# An admin connects with the native client after PIM activation.
az network bastion ssh -g rg-horizon-hub-prod-uks -n bas-horizon-hub-prod-uks \
  --target-resource-id <vm-resource-id> --auth-type AAD
```

```bicep
// Shape only — check the current API version and property names.
resource bastion 'Microsoft.Network/bastionHosts@2024-05-01' = {
  name: 'bas-horizon-hub-prod-uks'
  location: 'uksouth'
  sku: { name: 'Standard' }
  properties: {
    scaleUnits: 2
    enableTunneling: true          // native client support
    ipConfigurations: [
      {
        name: 'ipconf'
        properties: {
          subnet: { id: '${hubVnet.id}/subnets/AzureBastionSubnet' }
          publicIPAddress: { id: bastionPip.id }
        }
      }
    ]
  }
}
```

#### Field notes

**War story.** Someone created a Developer Bastion in the hub "to try it". Admins could reach hub VMs but not one spoke VM, and they lost an afternoon checking NSGs. Developer does not support VNet peering. The fix was a Standard Bastion, and a note in the standard that SKUs can only go up.

> **Interview tip:** *"Can one Bastion serve VMs in many spokes?"* Yes, from Basic upwards, when the spokes are peered to the hub that hosts it. Developer can't, because it doesn't support peering.

> 🔗 **Deep dive:** where Bastion sits in the hub is covered in [Hub-and-spoke: Bastion](#az-hub-spoke/h-bastion-nobody-needs-a-public-ip-to-log-in). Standing access versus just-in-time access is in [Zero Trust: just-in-time access and PIM](#sec-zero-trust/h-just-in-time-access-and-pim).

---

## Load balancing and the edge

"I asked which load balancer we should use," Vikram says. "One question. Why do I get four answers?"

Azure has four load balancing services. Two questions make them easy to remember. **Where** does it run (one region or worldwide)? **What** does it understand (packets at layer 4, or HTTP at layer 7)?

```mermaid
quadrantChart
  title Azure load balancers by scope and layer
  x-axis Regional --> Global
  y-axis Layer 4 packets --> Layer 7 HTTP
  quadrant-1 Global HTTP edge
  quadrant-2 Regional HTTP proxy
  quadrant-3 Regional packet balancer
  quadrant-4 Global DNS or anycast L4
  Application Gateway: [0.2, 0.8]
  Azure Front Door: [0.85, 0.85]
  Load Balancer: [0.2, 0.2]
  Traffic Manager: [0.8, 0.3]
  Cross-region Load Balancer: [0.7, 0.12]
```

Traffic Manager is low on the layer side, because your traffic never goes through it. It only answers DNS questions.

### Load Balancer

#### What it is and the problem it solves

**In plain English:** Load Balancer shares incoming connections between several identical servers, very fast, without reading the traffic.

**Azure Load Balancer** spreads TCP and UDP connections over a group of VMs in one region. It works at layer 4: it sees IP addresses and ports, not web addresses or cookies. It does not end TLS.

It passes packets through very fast, and picks a server using a hash (a calculation) of the connection's five values.

**An everyday comparison:** a toll gate on a motorway with many booths. Each car is sent to an open booth. Nobody looks in the boot to see what is inside.

One difference: at a toll gate, each car chooses a booth on its own. Load Balancer sends each connection to one server and keeps all its packets there. So one very busy long connection cannot be shared between servers.

It can be a **public** load balancer (with a public IP at the front) or an **internal** one (with a private IP in your VNet). Only the **Standard** SKU is left. **Basic Load Balancer** and **Basic public IPs** were **retired on 30 September 2025**.

Features worth knowing:

- **Zone-redundant frontends.** One frontend IP served from all zones.
- **HA ports** on an internal load balancer: one rule balances every port and protocol. This is how you put a pair of network virtual appliances behind one next-hop IP.
- **Outbound rules.** Explicit SNAT for the backend pool. NAT Gateway is usually better.
- **Health probes** over TCP, HTTP or HTTPS.
- **Gateway Load Balancer** sends a public LB's traffic through third-party appliances, without the apps noticing (check the current docs for supported partners).
- **Cross-region (global) Load Balancer** puts one anycast layer 4 frontend in front of regional public load balancers. Anycast means the same IP in many places. Check the current docs for regions and limits.

#### When to use it and when not

Use Load Balancer for **non-HTTP traffic**, or HTTP traffic where you don't need layer 7 features.

Decision triggers:

- TCP or UDP protocols: SQL Server Always On listeners, MQTT brokers, game servers, SFTP, custom binary protocols.
- **AKS `Service` objects of type `LoadBalancer`**. AKS creates and manages a Standard Load Balancer for you.
- A pair of NVAs that needs one next-hop IP (internal LB with HA ports).
- Behind Application Gateway or Front Door when you still need layer 4 spread across a VM scale set.

When not to:

- **You need path-based routing, TLS termination, cookies, header rewrites or a WAF.** That's Application Gateway or Front Door.
- **You need global failover for HTTP.** That's Front Door.
- **Outbound only.** Use NAT Gateway.

| Compared with | Load Balancer | Application Gateway |
|---|---|---|
| Layer | 4 | 7 |
| TLS | Passes through | Terminates and can re-encrypt |
| WAF | No | Yes, WAF_v2 |
| Latency and throughput | Lowest | Higher, scales with instances |
| Subnet | No dedicated subnet | Dedicated subnet |

**Worked example: losing zone 2 under the MQTT pool.** The pool has one broker in each of three zones, with a TCP probe every 5 seconds.

1. Zone 2 fails. Broker 2 stops answering health checks. After the set number of failures, it is marked down within seconds (check the current defaults).
2. **New** connections hash only to brokers 1 and 3. The frontend IP never changed, because it's zone-redundant.
3. **Existing** connections to broker 2 are dead. With TCP reset on idle enabled, clients find out quickly and reconnect to 1 or 3.
4. Brokers 1 and 3 now do the work of three. If each was sized to run at 50%, they are now at 75%, which is fine. If each was at 70%, they are now over 100%, and the zone failure becomes an outage.

Zone redundancy is about size as much as a setting. "N plus one" means you still cope when one zone's capacity is gone.

> **Where this stops:** Load Balancer knows if a port answers, not if the app works. The exception is an HTTP health check on a real health address. It never ends TLS, never retries a failed request and stays in one region. For several regions, use cross-region Load Balancer or Front Door.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| SKU | Standard (the only SKU left) | Standard, with **zone-redundant** frontends; Standard public IPs |
| Exposure | Internal by default | Internal unless the protocol truly must face the internet; public frontends only for non-HTTP protocols. HTTP goes through Front Door or Application Gateway |
| NSGs | Required | Standard LB is **secure by default**: backends receive nothing until an NSG allows it. Allow the `AzureLoadBalancer` tag for probes |
| Probes | TCP | HTTP or HTTPS probes on a real health endpoint that checks dependencies lightly; probe interval and threshold set to match your failover target |
| Outbound | NAT Gateway on the backend subnet | NAT Gateway. Use outbound rules only if you must, and size ports per instance explicitly |
| Identity | n/a | RBAC: Network Contributor on the LB resource group for the platform team; the AKS cluster identity needs rights on the node resource group's LB |
| HA | Zonal is fine | Zone-redundant frontend, backends spread across 3 zones, cross-region LB or Front Door for multi-region |
| Logging | Metrics | Health probe status, data path availability and SNAT metrics into Azure Monitor alerts |
| Cost traps | Forgotten public LBs with rules but no backends | Charged per rule-hour and per GB processed; consolidate rules where you can |

**Special cases and exceptions:**

- **A server cannot call its own internal load balancer.** A VM in the group may connect to the load balancer's address. It may then be sent back to itself and fail. If servers must call the service, give them another path or a separate front address.
- **A TCP check can be wrong.** A broker whose port is open but whose program is stuck still passes a TCP check. Use an HTTP or HTTPS check on an address that tests if the broker can really accept a message.
- **Uneven spread with few long connections.** Twenty devices with long MQTT connections may put two-thirds on one broker. Traffic spreads well only with many connections. With few clients, expect this and size for it.

#### Reference architecture

```mermaid
flowchart LR
  subgraph SPOKE["Insights spoke"]
    ILB["Load Balancer, internal, zone-redundant"]
    subgraph POOL["Backend pool across zones 1, 2, 3"]
      M1["MQTT broker VM zone 1"]
      M2["MQTT broker VM zone 2"]
      M3["MQTT broker VM zone 3"]
    end
  end
  DEV["Ingest services in other spokes"]
  NAT["NAT Gateway"]
  DEV -->|"TCP 8883 over peering"| ILB
  ILB --> M1
  ILB --> M2
  ILB --> M3
  POOL -.->|"outbound updates"| NAT
```

#### Configure it

```bash
az network lb create -g rg-horizon-insights-prod-uks -n lbi-horizon-mqtt-prod-uks \
  --sku Standard --vnet-name vnet-horizon-insights-prod-uks --subnet snet-brokers \
  --frontend-ip-name fe-mqtt --private-ip-address 10.43.4.10 --backend-pool-name be-mqtt

az network lb probe create -g rg-horizon-insights-prod-uks --lb-name lbi-horizon-mqtt-prod-uks \
  -n hp-mqtt --protocol Tcp --port 8883 --interval 5

az network lb rule create -g rg-horizon-insights-prod-uks --lb-name lbi-horizon-mqtt-prod-uks \
  -n rule-mqtt --protocol Tcp --frontend-port 8883 --backend-port 8883 \
  --frontend-ip-name fe-mqtt --backend-pool-name be-mqtt --probe-name hp-mqtt \
  --idle-timeout 15 --enable-tcp-reset true
```

```bicep
// Shape only — check the current API version.
resource ilb 'Microsoft.Network/loadBalancers@2024-05-01' = {
  name: 'lbi-horizon-mqtt-prod-uks'
  location: 'uksouth'
  sku: { name: 'Standard' }
  properties: {
    frontendIPConfigurations: [
      {
        name: 'fe-mqtt'
        zones: [ '1', '2', '3' ]           // zone-redundant private frontend
        properties: {
          subnet: { id: brokerSubnet.id }
          privateIPAddress: '10.43.4.10'
          privateIPAllocationMethod: 'Static'
        }
      }
    ]
    backendAddressPools: [ { name: 'be-mqtt' } ]
    probes: [ { name: 'hp-mqtt', properties: { protocol: 'Tcp', port: 8883, intervalInSeconds: 5 } } ]
    // loadBalancingRules omitted for brevity: frontend 8883 to backend 8883, TCP reset on
  }
}
```

#### Field notes

**War story.** A new VM was added to the MQTT group and got no traffic. The load balancer rule and health check were fine. The NSG on the broker subnet did not allow the `AzureLoadBalancer` tag. So the health check failed, and the load balancer marked the VM unhealthy. Standard Load Balancer blocks everything by default. This is good, but it surprises people who learned on Basic.

> **Interview tip:** *"Why can't you use Azure Load Balancer to route `/api` and `/images` to different pools?"* It works at layer 4 and never reads the URL. Path routing needs Application Gateway or Front Door.

> 🔗 **Deep dive:** for how the SDN delivers line-rate balancing, and the probe behaviour of all four balancers, see two pages. They are [Load Balancer Standard: the SDN at line rate](#az-load-balancing/h-load-balancer-standard-the-sdn-at-line-rate) and [Health probes: four different doctors](#az-load-balancing/h-health-probes-four-different-doctors). AKS's use of it is in the Kubernetes track's [The internal load balancer](#k8s-networking/h-the-internal-load-balancer).

### Application Gateway, with WAF

#### What it is and the problem it solves

**In plain English:** Application Gateway is a smart guard for web traffic in one region. It decrypts HTTPS, reads each request, blocks the dangerous ones and sends the rest to the right server.

**Application Gateway** is a regional layer 7 reverse proxy (a front server) for HTTP and HTTPS. It ends TLS, reads the request, and sends it to a group of servers based on host name, path, header or query. It can also:

- change headers and web addresses;
- keep a user on the same server with a cookie;
- check client certificates (mutual TLS);
- encrypt again on the way to the server.

With the **WAF_v2** SKU, it adds a **web application firewall** that checks requests against ready-made and custom rules.

**An everyday comparison:** the mail room in a large building. It opens every envelope, reads the department name, checks for anything dangerous and sends it to the right floor. Load Balancer is the lift: fast, but it does not read the post.

One difference: a mail room can hire another worker for the afternoon at once. Application Gateway grows by adding instances, which takes minutes. So the mail room must have enough staff before the morning rush. That is the minimum instance count.

Only **v2** is left. **Application Gateway v1 was retired on 28 April 2026.** Remaining v1 gateways have no SLA or support and Microsoft may stop and delete them.

**WAF in short.**

- A WAF policy holds **managed rule sets** (rules that Microsoft keeps up to date) and **custom rules** (your own).
- The current managed set is **Default Rule Set (DRS) 2.2**, **GA on Application Gateway since February 2026**. It is based on OWASP CRS 3.3.4 plus Microsoft Threat Intelligence rules, at paranoia level 1 (the least strict level) by default.
- DRS uses **anomaly scoring**: each matching rule adds points, and the request is blocked only when the points pass a limit.
- A policy runs in **Detection** mode (only log) or **Prevention** mode (block).
- Microsoft now supports the current rule set and the two before it (N, N-1 and N-2).

#### When to use it and when not

Use Application Gateway as the **regional HTTP entry point** to a VNet: in front of VM scale sets, App Service with private endpoints, internal APIs, or AKS.

Decision triggers:

- A **single-region** web app that needs TLS termination, path routing and a WAF.
- An **internal** web app reached only from the VNet or Milton Keynes. Front Door can't serve a private-only audience.
- Behind Front Door when you need **in-VNet** routing to many private backends, or a second WAF layer for a regulator.
- Mutual TLS with partners at the regional edge.

When not to:

- **Global users or multi-region active-active.** Front Door does global routing, caching and edge WAF in one service.
- **AKS-only routing.** Consider **Application Gateway for Containers (AGC)**, which is driven by Gateway API objects in the cluster. Its WAF went GA in November 2025 but supports **DRS 2.1 only**.
- **Non-HTTP protocols.** Use Load Balancer.
- **Chaining Front Door and Application Gateway with two full WAFs** "for defence in depth" without a reason. You pay twice, tune twice, and check false alarms twice.

| Compared with | Application Gateway | Azure Front Door |
|---|---|---|
| Scope | One region, in your VNet | Global edge, Microsoft's network |
| Private-only apps | Yes, private frontend | No, always internet-facing |
| Caching | No | Yes |
| WAF | WAF_v2 with DRS 2.2 | Premium with DRS 2.2; Standard has custom rules only (check the current tier comparison) |
| Backend reach | Anything routable from its subnet | Public origins, or private origins through Private Link (Premium) |

**Worked example: why the course author's form was blocked.** DRS scores each request. It blocks only when the total reaches the inbound threshold (5 by default; a critical-severity match adds 5).

| Request | Rules matched | Anomaly score | Prevention mode |
|---|---|---|---|
| Normal course description | None | 0 | Allowed |
| Description containing a SQL sample such as `SELECT name FROM users WHERE id = 1` | Two SQL injection rules, both critical | 10 | **Blocked** with a 403 |
| Same description, after an exclusion for those two rules on the `description` field only | None evaluated on that field | 0 | Allowed |
| A real attack in the `title` field | Same SQL injection rules | 10 | Still blocked |

The exception is small, so the attack in the last row is still caught. If you had turned off the whole rule group, it would have passed.

> **Where this stops:** the WAF catches common attack patterns. It does not fix your app's bugs, permission mistakes or misuse of business rules. Application Gateway is in one region and one subnet, so it cannot move users to another region. It also grows only as fast as new instances can start.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| SKU | Standard_v2 with autoscale minimum 0 or 1 | **WAF_v2**, autoscale with a **minimum instance count** sized for normal load so you don't wait for scale-out at peak |
| Subnet | Dedicated, `/26` or more | **Dedicated `/24`**. Autoscale and maintenance need spare addresses, and you can't easily resize a subnet in use |
| Frontends | Public | Public frontend locked to Front Door, or **private frontend only** for internal apps. Check the current docs for the status of private-only deployment (no public IP) |
| TLS | Self-signed | Certificates from **Key Vault** through a **user-assigned managed identity**; TLS policy set to a modern predefined policy with TLS 1.2 minimum; end-to-end TLS to backends |
| WAF | Detection mode | **Prevention** mode with **DRS 2.2** and the bot manager rule set; per-site or per-listener policies; exclusions scoped to one rule and one field, never "disable the rule group" |
| HA | One zone | **Zone-redundant** across 3 zones; backends also zone-spread |
| Logging | Metrics | Access and firewall logs to Log Analytics; alert on unhealthy backend count and on WAF block spikes |
| Cost traps | A WAF_v2 gateway per dev app | Charged per hour plus capacity units. Share one gateway across several sites with multi-site listeners, and don't run two WAFs where one will do |

**Special cases and exceptions:**

- **The host header for App Service.** App Service chooses the app by host name. So if the gateway sends its own host name, you get 404 errors or failed health checks. Change the host name to the server's own, or use a custom domain on both.
- **Certificate rotation isn't instant.** Say a Key Vault certificate is referenced without a version. The gateway gets a renewed certificate at its next regular check, not as soon as it changes (check the current interval). Renew well before expiry.
- **Big uploads and body checks.** The WAF checks request bodies up to a set size. A large video upload is either rejected or partly not checked, depending on settings. Send uploads to a path with its own policy, or straight to Blob Storage with a SAS (short-lived access link) that the app creates.

#### Reference architecture

```mermaid
flowchart LR
  USR["Staff and Milton Keynes users"]
  subgraph SPOKE["Learn spoke"]
    AGW["Application Gateway WAF_v2, private frontend"]
    subgraph POOLS["Backend pools"]
      ADMIN["App Service admin portal via Private Endpoint"]
      API["Azure Kubernetes Service internal ingress"]
    end
  end
  KV["Key Vault"]
  LAW["Log Analytics"]
  USR -->|"HTTPS over ExpressRoute or VPN"| AGW
  AGW -->|"path /admin"| ADMIN
  AGW -->|"path /api"| API
  AGW -.->|"TLS certificate via managed identity"| KV
  AGW -.->|"WAF and access logs"| LAW
```

This fixes Shweta's second finding. The Learn admin portal now has only a private front address. You can reach it from the company network and nowhere else.

#### Configure it

```bash
# WAF policy first, then the gateway. Shape only — check the current CLI for DRS 2.2 flags.
az network application-gateway waf-policy create -g rg-horizon-learn-prod-uks \
  -n wafp-horizon-learn-prod-uks --type Microsoft_DefaultRuleSet --version 2.2

az network application-gateway waf-policy policy-setting update -g rg-horizon-learn-prod-uks \
  --policy-name wafp-horizon-learn-prod-uks --mode Prevention --state Enabled \
  --request-body-check true

az network application-gateway create -g rg-horizon-learn-prod-uks -n agw-horizon-learn-prod-uks \
  --sku WAF_v2 --min-capacity 2 --max-capacity 10 --zones 1 2 3 \
  --vnet-name vnet-horizon-learn-prod-uks --subnet snet-agw \
  --private-ip-address 10.42.0.10 --waf-policy wafp-horizon-learn-prod-uks \
  --priority 100
```

```bicep
// Shape only — the full gateway resource is long. These are the properties that matter.
resource agw 'Microsoft.Network/applicationGateways@2024-05-01' = {
  name: 'agw-horizon-learn-prod-uks'
  location: 'uksouth'
  zones: [ '1', '2', '3' ]
  identity: { type: 'UserAssigned', userAssignedIdentities: { '${agwIdentity.id}': {} } }
  properties: {
    sku: { name: 'WAF_v2', tier: 'WAF_v2' }
    autoscaleConfiguration: { minCapacity: 2, maxCapacity: 10 }
    firewallPolicy: { id: wafPolicy.id }
    sslPolicy: { policyType: 'Predefined', policyName: 'AppGwSslPolicy20220101' }  // TLS 1.2+; check the current list
    sslCertificates: [ { name: 'learn-admin', properties: { keyVaultSecretId: kvCertSecretUri } } ]
    // gatewayIPConfigurations, frontendIPConfigurations (private), listeners,
    // backendAddressPools, backendHttpSettingsCollection, urlPathMaps and routing rules go here.
  }
}
```

#### Field notes

**War story.** The first WAF went straight to Prevention mode. Horizon Learn's video upload form then failed for course authors, because course descriptions with code samples matched SQL injection rules. The team first wanted to turn off the rule group. Instead, they ran a week in Detection mode. They found the two rules and the one field (`description`) involved, and added an exception for only that. The WAF stayed on for everything else.

> **Interview tip:** *"Why would you choose Application Gateway over Front Door for an app?"* Choose it when the app is single-region or must be private-only. Application Gateway can have a private frontend inside your VNet and Front Door can't.

> 🔗 **Deep dive:** v2 internals and WAF tuning are in [Application Gateway v2: the regional reverse proxy](#az-load-balancing/h-application-gateway-v2-the-regional-reverse-proxy) and [WAF rule sets: DRS 2.2 and the anomaly score](#az-load-balancing/h-waf-rule-sets-drs-2-2-and-the-anomaly-score). For AKS ingress with AGC and Gateway API, read [On AKS: Application Gateway for Containers](#k8s-ingress-gateway/h-on-aks-application-gateway-for-containers).

### Azure Front Door, with WAF

#### What it is and the problem it solves

**In plain English:** Front Door puts the entrance to your website in dozens of cities at once. Users connect to the nearest one. It checks and saves what it can, and sends the rest to your servers over Microsoft's own network.

**Azure Front Door** is Microsoft's worldwide layer 7 edge. Your domain name leads, through Front Door's DNS, to a nearby **point of presence (PoP, an edge site)**. Since May 2026, Front Door uses unicast routing.

It picks the PoP from the client's IP address (or its DNS resolver's address, when the client's subnet is not passed on). So a user in Munich connects to a PoP near Munich.

At the PoP, Front Door:

- ends TLS;
- applies the WAF;
- answers from its saved copy (cache) if it can;
- if not, sends the request over Microsoft's network to the healthiest, closest **origin** (your server).

Origins can be in any region, or outside Azure.

**An everyday comparison:** an airline with check-in desks in every city. You check in close to home and pass security there. From then on, you travel on the airline's own network, not across public roads.

One difference: you choose your check-in desk. With Front Door, DNS chooses it for you, from your IP address or your DNS resolver's. A learner whose company resolver is on another continent can be sent to a desk near the resolver, not near the learner.

It solves Horizon Learn's problem. German and Dutch learners connected across the internet to UK South, and every TLS setup took a full trip there and back.

**Tiers:**

- **Standard:** global load balancing, caching, a rules engine, managed certificates and custom WAF rules.
- **Premium:** Standard plus **managed WAF rule sets** (DRS 2.2 GA on Front Door since **17 March 2026**), **bot protection**, and **Private Link origins**. With these, Front Door can reach a private App Service, Application Gateway, storage account or internal load balancer. No public origin endpoint is needed.

**Classic is ending.**

- **Front Door (classic) retires on 31 March 2027**.
- **Azure CDN Standard from Microsoft (classic)** retires on **30 September 2027**.
- You can't create new Front Door (classic) resources since **1 April 2025**. Since **15 August 2025**, neither accepts new domains.
- Microsoft provides a way to move to Standard or Premium.
- For WAF, Front Door **DRS 1.x** takes no new policies since 1 June 2026. Old policies are supported only until **26 March 2027**, so move to DRS 2.x.

#### When to use it and when not

Use Front Door as the **public entrance for every web workload that faces the internet**, in one region or several.

Decision triggers:

- Users in more than one country, or a need for **active-active or active-passive across regions**.
- Static content or video segments that benefit from **caching** at the edge.
- An internet-facing app that needs a WAF, and needs DDoS attacks absorbed **before** traffic reaches your region.
- You want the origin to have **no public endpoint at all** (Premium with Private Link).

When not to:

- **Internal-only apps.** Front Door is always public. Use Application Gateway with a private frontend.
- **Non-HTTP protocols.** Use Load Balancer, or cross-region Load Balancer for global layer 4.
- **A tiny internal tool** where a regional App Service with access restrictions is enough.

| Compared with | Front Door | Traffic Manager |
|---|---|---|
| How it routes | Proxies every request | Answers DNS; clients connect straight to the endpoint |
| Failover speed | Seconds, per request | Limited by DNS TTL and client caching |
| WAF and caching | Yes | No |
| Protocols | HTTP and HTTPS | Anything, because it's only DNS |

**Worked example: one learner in Munich, in the morning.** The timings are illustrative:

1. The learner's browser looks up the Learn domain. Front Door's DNS sees a Munich address and answers with a PoP near Munich.
2. The TLS handshake happens with that PoP, a few milliseconds away, instead of with UK South, tens of milliseconds and several round trips away.
3. The WAF checks the request at the PoP. A scripted login flood is blocked there and never reaches either region.
4. A request for a video segment is a cache hit at the PoP: no trip to the storage account at all.
5. A request to save progress goes over Microsoft's backbone to the West Europe origin, the lowest-latency healthy one, through its Private Link connection.

Only step 5 reaches HorizonCloud's servers. Most of the speed gain and protection come from this.

> **Where this stops:** Front Door always faces the internet and only speaks HTTP and HTTPS. Its cache helps content that is the same for many users, not personal API answers. For example, a course video is the same for every learner, but a shopping basket is not. And it protects your servers only if there is no other way to reach them. A server with an open public address is a side door around the WAF.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | Standard | **Premium** when you need managed WAF rules, bot protection or Private Link origins. That's almost always the case for a commerce site |
| Origin lockdown | Service tag on the origin | **Private Link origins** where supported. Otherwise allow only the `AzureFrontDoor.Backend` service tag **and** check the `X-Azure-FDID` header equals your profile's ID, because the service tag alone lets in every Front Door customer |
| TLS | Managed certificate | Managed certificates, or your own from **Key Vault** through managed identity; HTTPS-only with redirect; minimum TLS 1.2 |
| WAF | Detection | Premium policy in **Prevention** with **DRS 2.2** and the bot manager set; rate-limit custom rules on login and checkout; geo-filter only if the business really is geo-restricted |
| Routing | One origin | Origin groups per region with health probes; priority for active-passive, weights for active-active; session affinity (the same user always goes to the same server) off unless the app really needs it |
| Caching | Off | On for static routes with query-string behaviour set deliberately; never on authenticated API routes |
| Logging | Metrics | Access, health probe and WAF logs to Log Analytics; alert on origin health and WAF blocks |
| Cost traps | Premium for a dev site | Charged base fee per profile plus requests and data transfer out. Health probes from many edge sites add origin load and egress; don't probe too often, and use HEAD |

**Special cases and exceptions:**

- **Far-away resolvers pick far-away PoPs.** If a learner's DNS resolver does not pass on the client's subnet, Front Door picks a PoP near the resolver. Business customers with central resolvers abroad can see more delay than home users. It is their DNS design, but you get the support ticket.
- **A waiting Private Link approval looks like an outage.** A new Private Link origin needs its connection approved on the App Service. Until then, Front Door cannot reach it, and requests fail. Approve it in the same pipeline that creates the origin.
- **Old content after a release.** Saved files stay at the edge until they expire. Put a version in static file names when you build, or clear (purge) the changed paths in the release.
- **Health checks add up.** Each edge site checks each origin. So a short interval becomes many requests a minute to `/healthz`. Keep it light, use HEAD, and do not let it call the database.

#### Reference architecture

```mermaid
flowchart LR
  USR["Learners in UK, DE and NL"]
  AFD["Azure Front Door Premium with WAF DRS 2.2"]
  subgraph UKS["UK South"]
    APPU["App Service Horizon Learn"]
    STU["Storage Account video segments"]
  end
  subgraph WEU["West Europe"]
    APPW["App Service Horizon Learn"]
  end
  USR -->|"HTTPS to a nearby PoP"| AFD
  AFD -->|"Private Link origin, priority 1"| APPU
  AFD -->|"Private Link origin, priority 1"| APPW
  AFD -->|"cached route /video"| STU
```

Both regions are active. Front Door sends each learner to the lowest-latency healthy origin, and the App Services accept traffic only through their Private Link connections from Front Door.

#### Configure it

```bash
# Shape only — check the current CLI for Private Link origin flags.
az afd profile create -g rg-horizon-edge-prod -n afd-horizon-prod --sku Premium_AzureFrontDoor

az afd endpoint create -g rg-horizon-edge-prod --profile-name afd-horizon-prod \
  --endpoint-name learn --enabled-state Enabled

az afd origin-group create -g rg-horizon-edge-prod --profile-name afd-horizon-prod \
  --origin-group-name og-learn --probe-request-type HEAD --probe-protocol Https \
  --probe-path /healthz --probe-interval-in-seconds 60 \
  --sample-size 4 --successful-samples-required 3 --additional-latency-in-milliseconds 50

az afd origin create -g rg-horizon-edge-prod --profile-name afd-horizon-prod \
  --origin-group-name og-learn --origin-name learn-uks \
  --host-name app-horizon-learn-prod-uks.azurewebsites.net --priority 1 --weight 500 \
  --enable-private-link true --private-link-location uksouth \
  --private-link-resource <app-service-resource-id> --private-link-sub-resource-type sites \
  --private-link-request-message "Front Door Learn UKS"
```

```bicep
// Shape only — check the current API version for Microsoft.Cdn and FrontDoorWebApplicationFirewallPolicies.
resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: 'wafhorizonlearnprod'
  location: 'Global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: { enabledState: 'Enabled', mode: 'Prevention' }
    managedRules: {
      managedRuleSets: [
        { ruleSetType: 'Microsoft_DefaultRuleSet', ruleSetVersion: '2.2', ruleSetAction: 'Block' }
        { ruleSetType: 'Microsoft_BotManagerRuleSet', ruleSetVersion: '1.1' }   // check the current version
      ]
    }
  }
}
```

#### Field notes

**War story.** In the first week of Front Door, someone went straight to the App Service's `azurewebsites.net` address and skipped the WAF. The App Service allowed the `AzureFrontDoor.Backend` service tag. That tag covers every Front Door profile in the world, not only HorizonCloud's. The quick fix was a check of the `X-Azure-FDID` header. The proper fix was Premium with Private Link origins and public access turned off on the App Service.

> **Interview tip:** *"Front Door or Traffic Manager for a global HTTPS app?"* Choose Front Door. It fails over per request in seconds and adds a WAF and caching. Traffic Manager is limited by DNS TTL and client caching.

> 🔗 **Deep dive:** for edge routing, split TCP and tiers, see the Azure Architecture track's [Front Door edge section](#az-load-balancing/h-azure-front-door-the-anycast-edge). It was written before Front Door moved from anycast to unicast routing in May 2026. For whether to chain Front Door and Application Gateway, see [Chaining: when Front Door to Application Gateway is right](#az-load-balancing/h-chaining-when-front-door-to-application-gateway-is-right-and-when-it-s-waste). The security view is in [Zero Trust: the edge](#sec-zero-trust/h-the-edge-front-door-waf-drs-2-2-and-ddos-protection).

### Traffic Manager

#### What it is and the problem it solves

**In plain English:** Traffic Manager answers one question, "which address should I connect to?", based on which servers are healthy. After that, it takes no part.

**Traffic Manager** is a worldwide load balancer that works **only through DNS**. When a client looks up `sftp.horizoncloud.example`, Traffic Manager replies with the address of one server. It chooses using a routing method and its health checks. The client then connects **straight to that server**. Traffic Manager never sees the traffic.

**An everyday comparison:** a phone information service. You ask for the nearest open shop, you get a number, and you call it yourself. If that shop closes after you wrote the number down, you keep calling it until you ask again.

"Until you ask again" is the DNS **TTL** (how long an answer is kept), plus any extra keeping by the client's resolver.

One difference: the service only knows if the shop answered the last time it checked. Traffic Manager's checks test a server from the internet, not the path your user really takes. So "healthy" means "Microsoft's checkers can reach it".

Routing methods:

| Method | What it does | Use it for |
|---|---|---|
| **Priority** | Always the first healthy endpoint in order | Active-passive failover |
| **Weighted** | Splits answers by weight | Gradual migration, blue-green |
| **Performance** | The endpoint with lowest latency from the user's resolver | Multi-region active-active |
| **Geographic** | Endpoint by the user's location | Data residency, regional content |
| **Multivalue** | Several healthy IPv4 or IPv6 addresses in one answer | Clients that retry across addresses |
| **Subnet** | Endpoint by the resolver's source IP range | Specific partners or offices |

Profiles can be **nested**, so a geographic profile can point at a performance profile per region.

#### When to use it and when not

Today, Traffic Manager is mainly for **worldwide routing of traffic that Front Door cannot carry**, or of servers that Microsoft does not proxy.

Decision triggers:

- **Non-HTTP protocols** that need regional failover: SFTP, MQTT, SMTP relays, game servers.
- **Hybrid failover** between an Azure endpoint and an on-premises or other-cloud endpoint, where you don't want a proxy in the path.
- You need DNS-level control and the clients behave well with short TTLs.

When not to:

- **HTTP and HTTPS apps.** Use Front Door. Traffic Manager can't offer a WAF, caching, TLS offload or per-request failover.
- **Fast failover is a hard requirement.** Clients and resolvers that ignore TTLs can keep sending traffic to a dead region for minutes.
- **Private-only endpoints.** Traffic Manager's health probes come from the internet, so they can't check an endpoint that has no public reachability. For private multi-region failover, use your own DNS records with a runbook, or an internal design per region.

| Compared with | Traffic Manager | Cross-region Load Balancer |
|---|---|---|
| Mechanism | DNS answer | Anycast layer 4 frontend |
| Failover | TTL-bound | Fast, no DNS change |
| Endpoints | Any public endpoint, Azure or not | Regional Standard public load balancers in Azure |
| Client IP | Preserved, because there's no proxy | Preserved |

**Worked example: the SFTP failover, minute by minute.** The profile below probes every 10 seconds, tolerates 3 failures and hands out answers with a 30-second TTL.

| Time | What happens |
|---|---|
| 00:00 | UK South's SFTP VMs lose their disk and stop answering on port 22 |
| About 00:30 | Three failed probes in a row: UK South is marked degraded, and new DNS answers point at West Europe |
| 00:30 to 01:00 | Resolvers still holding the old answer keep sending suppliers to UK South until their 30 seconds run out |
| After 01:00 | Most suppliers reconnect to West Europe; open SFTP sessions to UK South were already broken and must be retried |
| Minutes later | A few suppliers whose resolvers ignore short TTLs still fail, until their cache expires |

About a minute in the best case, then a long period that you cannot control. That is fine for nightly price files. It would not be fine for checkout.

> **Where this stops:** Traffic Manager can only guide new lookups. It cannot move an open connection, cannot see traffic, and cannot check servers that are not reachable from the internet. Its failover time is your health check settings, plus your TTL, plus the behaviour of resolvers you will never see.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | No tiers; pay per DNS query and health check | Same; fast-interval health checks and Real User Measurements cost extra, so use them deliberately |
| Routing | Priority | Priority for active-passive, Performance for active-active; nested profiles when you combine geography with failover |
| Health checks | HTTP on `/` | HTTPS or TCP on a real health endpoint; tolerated failures and interval tuned for your failover target |
| TTL | Default | Short TTL (for example 30 to 60 seconds) on failover profiles, with the extra query cost understood |
| Endpoints | Azure endpoints | Azure endpoints for Azure public IPs; **external** endpoints for Milton Keynes or another cloud |
| Identity | Contributor | RBAC: **Traffic Manager Contributor** only for the platform team; changing an endpoint is a production change |
| DNS | Use the `trafficmanager.net` name | CNAME your vanity name to the profile in Azure DNS |
| Cost traps | Forgotten profiles with external probes | Low cost overall; the risk is not the bill, but believing failover is fast when it isn't |

**Special cases and exceptions:**

- **Health checks must get in.** They come from Microsoft's checking addresses on the internet. An NSG that only allows suppliers' IPs fails every check, and Traffic Manager marks both regions down. Allow the `AzureTrafficManager` service tag on the check port.
- **All servers down means all servers are returned.** When every server fails its checks, Traffic Manager still replies with them instead of nothing. So a broken check can hide a real outage. Set alerts on server health, not only on user errors.
- **Performance routing measures the resolver.** Like Front Door's PoP choice, it goes by the resolver's location. A supplier who uses a distant public resolver can be sent to the "wrong" region.

#### Reference architecture

```mermaid
flowchart LR
  SUP["Supplier SFTP clients"]
  DNS["Azure DNS, CNAME sftp to profile"]
  TM["Traffic Manager, priority routing"]
  subgraph UKS["UK South, priority 1"]
    LBU["Load Balancer, public"]
    SFU["SFTP VMs"]
  end
  subgraph WEU["West Europe, priority 2"]
    LBW["Load Balancer, public"]
    SFW["SFTP VMs"]
  end
  SUP -->|"1. resolve name"| DNS
  DNS --> TM
  TM -.->|"health probe TCP 22"| LBU
  TM -.->|"health probe TCP 22"| LBW
  SUP -->|"2. connect directly"| LBU
  LBU --> SFU
  LBW --> SFW
```

#### Configure it

```bash
az network traffic-manager profile create -g rg-horizon-edge-prod -n tm-horizon-sftp-prod \
  --routing-method Priority --unique-dns-name horizon-sftp-prod --ttl 30 \
  --protocol TCP --port 22 --interval 10 --timeout 5 --max-failures 3

az network traffic-manager endpoint create -g rg-horizon-edge-prod \
  --profile-name tm-horizon-sftp-prod -n uks --type azureEndpoints \
  --target-resource-id <uks-public-ip-resource-id> --priority 1

az network traffic-manager endpoint create -g rg-horizon-edge-prod \
  --profile-name tm-horizon-sftp-prod -n weu --type azureEndpoints \
  --target-resource-id <weu-public-ip-resource-id> --priority 2
```

```bicep
// Shape only — check the current API version.
resource tm 'Microsoft.Network/trafficmanagerprofiles@2022-04-01' = {
  name: 'tm-horizon-sftp-prod'
  location: 'global'
  properties: {
    trafficRoutingMethod: 'Priority'
    dnsConfig: { relativeName: 'horizon-sftp-prod', ttl: 30 }
    monitorConfig: { protocol: 'TCP', port: 22, intervalInSeconds: 10, timeoutInSeconds: 5, toleratedNumberOfFailures: 3 }
    endpoints: [
      { name: 'uks', type: 'Microsoft.Network/trafficManagerProfiles/azureEndpoints', properties: { targetResourceId: pipUks.id, priority: 1 } }
      { name: 'weu', type: 'Microsoft.Network/trafficManagerProfiles/azureEndpoints', properties: { targetResourceId: pipWeu.id, priority: 2 } }
    ]
  }
}
```

#### Field notes

**War story.** For Horizon Learn's slow European pages, Amit first chose Traffic Manager with Performance routing in front of two App Services. It reduced delay a little. But in every region failure test, some learners stayed stuck on the dead region for several minutes, and there was still no WAF. Front Door replaced it for HTTP. Traffic Manager stayed for the supplier SFTP file feed, where it is the right tool.

> **Interview tip:** *"Why might users still reach a failed region after Traffic Manager has failed over?"* Because it's DNS. Resolvers and clients cache the old answer until the TTL expires, and some hold it longer.

> **Mini-challenge:** An enterprise customer in Munich says Horizon Learn is noticeably slower for their staff than for learners at home, though both are in the same city. Their network team points out that all their DNS queries leave through a central resolver in another country. What is happening, and who needs to fix it?
>
> <details><summary>Answer</summary>
>
> Front Door picks a point of presence from the client's IP address, or from the resolver's IP when the resolver does not pass on the client's subnet. This company's resolver probably does not. So Front Door sees a question from the other country and gives a PoP near the resolver. Every TLS setup and cached file then travels further.
>
> HorizonCloud cannot fix this in Front Door. The fix is in the customer's DNS: a local resolver, or one that sends client subnet information. You can find the cause quickly, though. Compare the PoP that home users and office users reach, and write the explanation in the setup notes for business customers.
>
> </details>

> 🔗 **Deep dive:** the "phone book" model and its common mistakes are in [Traffic Manager: the phone book](#az-load-balancing/h-traffic-manager-the-phone-book). The Rotterdam story of using it in front of an L7 app is in [The quick fix, step 1](#az-load-balancing/h-the-quick-fix-step-1-traffic-manager-in-front-of-an-l7-app).

---

## Control, privacy and name resolution

So far, traffic can get in and out. Now three harder questions follow. Who checks it? How does a database stay off the internet? And who tells everybody the right address?

### Azure Firewall

#### What it is and the problem it solves

**In plain English:** Azure Firewall is the checkpoint in the middle of your network. Traffic that leaves for the internet, or crosses between products, goes through it. It is checked against named rules and logged.

**Azure Firewall** is a managed network firewall in the hub that remembers connections (stateful). Spoke subnets send their traffic to it with a user-defined route (UDR, your own route), and it decides what may pass. It filters at layers 3 to 7:

- **network rules** for IP and port;
- **application rules** based on domain names (FQDN) for HTTP, HTTPS and SQL;
- **DNAT rules** to pass incoming traffic on to a server.

It also blocks known bad addresses (threat intelligence) and logs every allow and deny. Premium also adds TLS inspection (reading encrypted traffic) and IDPS (attack detection).

**An everyday comparison:** the customs hall at an airport. Guards on each floor (NSGs) check badges at each door. Customs is the one place every international passenger must pass. It checks the destination against a list and records everyone who went through.

One difference: the building forces every international passenger through customs. Traffic reaches the firewall only if a route sends it there. A missing route, or a more exact one (such as a private endpoint's `/32`), goes around the customs hall.

Rules are grouped in a **Firewall Policy**, which can inherit from a parent policy. The platform team owns the parent with organisation-wide rules; product teams get child policies.

**SKUs** (from the current comparison page):

| SKU | Throughput and scale | Key features | Use it for |
|---|---|---|---|
| **Basic** | About **250 Mbps**, fixed 2 instances | Threat intelligence in **alert mode only** | Small sites and dev hubs |
| **Standard** | Autoscale up to **30 Gbps** | L3 to L7 rules, FQDN filtering, web categories, threat intel deny, DNS proxy | Most production hubs |
| **Premium** | Up to **100 Gbps** | Standard plus **TLS inspection**, **signature-based IDPS** (over 67,000 signatures) and URL filtering | Regulated workloads, card data, anything where you must see inside TLS |

Premium's throughput with IDPS and TLS inspection turned on is lower than the figure shown above. Check the current performance page before you quote a number.

#### When to use it and when not

Use Azure Firewall as the **central egress and east-west control point** in a hub-and-spoke network.

Decision triggers:

- Egress must be restricted to **named destinations** (`api.paymentpartner.example`, package repositories) and logged.
- Spoke-to-spoke traffic must be inspected and allowed explicitly.
- Traffic to and from Milton Keynes must pass a control point.
- Compliance needs IDPS or TLS inspection (Premium).

When not to:

- **Inbound HTTP.** Use Front Door or Application Gateway with a WAF. Azure Firewall isn't a WAF. Don't use DNAT through the firewall to publish a web server.
- **Segmentation inside one subnet or one spoke.** NSGs and ASGs do that for free at line rate.
- **You must use a vendor NVA**, or you need features Azure Firewall doesn't have. Then run the NVA pair behind an internal Load Balancer with HA ports.

| Compared with | Azure Firewall | Third-party NVA |
|---|---|---|
| Operations | Managed, autoscaling, zone-redundant | You patch, scale and make it HA |
| Policy | Firewall Policy, Azure Policy, IaC native | Vendor console, often separate |
| Features | Strong for most needs | Deeper vendor-specific features |
| Cost model | Per deployment-hour plus per GB | Licence plus VMs plus your time |

**Worked example: one call to the payment partner, through the hub.** A Shop checkout pod calls `api.paymentpartner.example`.

1. The pod's DNS query goes to the firewall's **DNS proxy**, so the firewall and the pod agree on the partner's IP.
2. The spoke's route table sends `0.0.0.0/0` to the firewall's private IP. The connection arrives at the hub.
3. The firewall checks **DNAT**, then **network** rules, then **application** rules. The application rule `payment-partner` matches the FQDN on 443 from `10.41.0.0/20`.
4. The firewall sends the connection out through the **NAT Gateway** on its subnet, from the fixed prefix the partner allow-lists.
5. One structured log line records the source, the FQDN, the rule and the decision.

If a developer adds a call to a new analytics API without a rule, step 3 ends in a deny. The log line names exactly what was missing.

> **Where this stops:** the firewall controls only traffic that is routed to it, in protocols it understands. It is not a WAF for incoming web traffic. Without Premium's TLS inspection, it sees the destination name of HTTPS traffic but not the content. It also adds one step, a cost per GB and one place where a wrong rule stops everything. So rule changes go through a pipeline.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| SKU | Basic, or Standard deallocated out of hours | **Standard** by default; **Premium** for the card-data path or where IDPS and TLS inspection are required |
| Subnet | `AzureFirewallSubnet` `/26` | `AzureFirewallSubnet` `/26`, plus `AzureFirewallManagementSubnet` `/26` if you need **forced tunnelling** to on-premises |
| Zones | One | **Zone-redundant** across 3 zones |
| Egress IPs and SNAT | Firewall public IP | **NAT Gateway on `AzureFirewallSubnet`** for a large port pool and a fixed prefix partners can allow-list |
| Routing | UDR `0.0.0.0/0` to the firewall | UDR on every spoke subnet; spoke-to-spoke prefixes to the firewall; route propagation off where on-premises routes would bypass it |
| Policy | One policy | Parent policy (platform) and child policies (per product), with rule collection groups in priority bands; threat intelligence in **Deny**; DNS proxy on if network rules use FQDNs |
| Identity and security | Contributor | Firewall Policy changes through a pipeline only; Premium TLS inspection uses an intermediate CA certificate from **Key Vault** through managed identity |
| Logging | Metrics | **Resource-specific (structured) logs** to Log Analytics; workbook for top denies; alert on SNAT port utilisation and throughput |
| Cost traps | A Standard firewall running in every dev hub | Charged per deployment-hour and per GB processed. Traffic to Azure PaaS should use private endpoints, not go through the firewall and back to a public endpoint |

**Special cases and exceptions:**

- **One-way routes.** Suppose traffic to Milton Keynes goes through the firewall, but the replies come back another way. An example is routes from the gateway that skip the spoke's route table. The stateful firewall then drops the replies. Where policy requires the firewall, turn off gateway route propagation, and test both directions.
- **Domain names in network rules need the DNS proxy.** A network rule with a domain name is looked up by the firewall. If clients look it up differently, they connect to an IP the rule does not know. Turn on DNS proxy and point the spokes' DNS at it.
- **Private destinations keep their source IP.** By default, the firewall does not change the source address of traffic to private ranges. So the Learn API sees the Shop pod's real address. That is good for logs, but the reply route must also go through the firewall.

#### Reference architecture

```mermaid
flowchart LR
  subgraph SPOKES["Spokes"]
    SHOP["Shop app subnet"]
    LEARN["Learn app subnet"]
  end
  subgraph HUB["Hub VNet"]
    FW["Azure Firewall Standard, zone-redundant"]
    POL["Firewall Policy, parent and child"]
  end
  NAT["NAT Gateway on AzureFirewallSubnet"]
  NET["Allowed FQDNs on the internet"]
  MK["Milton Keynes via ExpressRoute"]
  LAW["Log Analytics"]
  SHOP -->|"UDR 0.0.0.0/0"| FW
  LEARN -->|"UDR 0.0.0.0/0"| FW
  FW --> NAT
  NAT --> NET
  FW <-->|"inspected"| MK
  POL -.-> FW
  FW -.->|"structured logs"| LAW
```

#### Configure it

```bash
# Shape only — check the current CLI for rule-collection flags.
az network firewall policy create -g rg-horizon-hub-prod-uks -n afwp-horizon-parent-prod \
  --sku Standard --threat-intel-mode Deny --enable-dns-proxy true

az network firewall policy rule-collection-group create -g rg-horizon-hub-prod-uks \
  --policy-name afwp-horizon-parent-prod -n rcg-shop --priority 300

az network firewall policy rule-collection-group collection add-filter-collection \
  -g rg-horizon-hub-prod-uks --policy-name afwp-horizon-parent-prod --rcg-name rcg-shop \
  --name allow-payment-partner --collection-priority 310 --action Allow \
  --rule-type ApplicationRule --rule-name payment-partner \
  --source-addresses 10.41.0.0/20 --protocols Https=443 \
  --target-fqdns api.paymentpartner.example

az network firewall create -g rg-horizon-hub-prod-uks -n afw-horizon-hub-prod-uks \
  --sku AZFW_VNet --tier Standard --zones 1 2 3 \
  --firewall-policy afwp-horizon-parent-prod
```

```bicep
// Shape only — check the current API version.
resource fw 'Microsoft.Network/azureFirewalls@2024-05-01' = {
  name: 'afw-horizon-hub-prod-uks'
  location: 'uksouth'
  zones: [ '1', '2', '3' ]
  properties: {
    sku: { name: 'AZFW_VNet', tier: 'Standard' }
    firewallPolicy: { id: fwPolicy.id }
    ipConfigurations: [
      {
        name: 'ipconf'
        properties: {
          subnet: { id: '${hubVnet.id}/subnets/AzureFirewallSubnet' }
          publicIPAddress: { id: fwPip.id }
        }
      }
    ]
  }
}
```

#### Field notes

**War story.** When the hub firewall went live, Horizon Shop's container builds started to fail: AKS nodes could not download base images. The firewall was doing its job. Nobody had listed the registry domain names. The team added application rules for the documented AKS outgoing domains and their container registries. From then on, every new dependency came with a firewall rule in the same pull request.

> **Interview tip:** *"Azure Firewall or NSG for blocking a spoke from reaching `example.com`?"* Azure Firewall, because NSGs filter only IPs and ports and can't match an FQDN.

> **Mini-challenge:** Shweta wants every call from the Shop app subnet to the SQL private endpoint to pass the hub firewall for logging. Ritu already has a UDR sending `0.0.0.0/0` to the firewall on that subnet, but the firewall logs show no SQL traffic at all. Why not, and what changes?
>
> <details><summary>Answer</summary>
>
> The private endpoint adds a `/32` route (a route for one address) for its own IP. The most exact route wins, so `0.0.0.0/0` is never used for that traffic. Two changes are needed:
>
> - Turn on route table rules for the private endpoint subnet (`privateEndpointNetworkPolicies` set to `RouteTableEnabled` or `Enabled`).
> - Add a UDR on the app subnet, with the firewall as the next step. Its range must be at least as large as the VNet's (for example `10.41.0.0/20`).
>
> Then make sure the replies also go through the firewall, or they will be dropped. The usual way is SNAT on the firewall for that traffic.
>
> </details>

> 🔗 **Deep dive:** for the firewall's place in the hub, see [Azure Firewall: the hub's traffic cop](#az-hub-spoke/h-azure-firewall-the-hub-s-traffic-cop). For forced tunnelling, see [Forced tunnelling](#az-hub-spoke/h-forced-tunnelling-when-the-internet-must-go-through-leeds). The security framing is in [Zero Trust: Azure Firewall and egress control](#sec-zero-trust/h-azure-firewall-and-egress-control).

### Private Link and private endpoints

#### What it is and the problem it solves

**In plain English:** a private endpoint gives one Azure service, such as your SQL server, an address inside your own network. Then you can turn off its internet entrance completely.

Azure services such as Azure SQL Database, Storage, Key Vault and App Service have public addresses by default. **Private Link** lets you reach them on a **private IP inside your VNet** instead. What you create is a **private endpoint**. It is a network card in your subnet, with a private IP. It is linked to **one exact resource** and one **sub-resource** (part of it, for example `sqlServer`, `blob` or `vault`).

You can then **turn off public network access** on the service.

**An everyday comparison:** you do not visit the bank's branch in town (public address). The bank puts a private counter inside your office building. Only people already in your building can use it, and it serves only your account.

One difference: everyone in the office knows where the new counter is. Clients do not. They still ask for the bank by its public name, and only DNS can send them to the private counter. Without the right DNS answer, they go to the town branch and find it shut.

Two related parts:

- **Private endpoint:** a consumer reaching a service privately. This is 95% of usage.
- **Private Link service:** you **publish** your own service, sitting behind a Standard internal Load Balancer, so that customers or other tenants can create private endpoints to it. Horizon Insights may use this later to offer a private API to enterprise customers.

**Why DNS is the hard part.**

- Clients still call `sql-horizon-shop-prod-uks.database.windows.net`.
- Azure DNS returns a CNAME (another name) to `...privatelink.database.windows.net`.
- Inside your network, a **private DNS zone** for `privatelink.database.windows.net` must answer with the private IP.

If the zone is not linked, or the client's DNS server cannot see it, the client gets the public IP. With public access off, the connection then fails.

"The database is down," Amit writes.

"The database is fine," Ritu answers. "Your machine is still knocking at the old address."

The next section covers this with DNS.

**Network policies.** By default, NSGs and your own routes do not apply to private endpoints. The subnet setting `privateEndpointNetworkPolicies` can be `Disabled` (the default), `NetworkSecurityGroupEnabled`, `RouteTableEnabled` or `Enabled`. A private endpoint also adds a `/32` route.

To send its traffic through the firewall, your route must be **at least as broad as the VNet range**. A `0.0.0.0/0` route does **not** beat the `/32`.

#### When to use it and when not

Use private endpoints for **every production PaaS data service** that holds customer or company data.

Decision triggers:

- A data service must not be reachable from the internet at all.
- On-premises clients at Milton Keynes must reach the service over ExpressRoute.
- A regulator or customer asks for "no public endpoints".
- Data exfiltration matters: a private endpoint is mapped to **your** resource, so it can't be used to copy data to someone else's storage account.

When not to:

- **Services with no Private Link support.** Check the service's own page.
- **Low-risk dev resources** where the DNS and IP overhead isn't worth it yet. Use service endpoints or IP firewall rules instead.
- **When you only need to restrict a PaaS service to one subnet** and nothing on-premises calls it. **Service endpoints** are simpler and free, though the service keeps its public IP.

| Compared with | Private endpoint | Service endpoint |
|---|---|---|
| Client sees | A private IP in your VNet | The service's public IP over an optimised route |
| On-premises access | Yes, over VPN or ExpressRoute | No |
| Exfiltration protection | Mapped to one resource | Allows the whole service unless you add service endpoint policies |
| DNS work | Private zones required | None |
| Cost | Per endpoint-hour and per GB | Free |

**Worked example: one name, three answers.** Three clients look up `sql-horizon-shop-prod-uks.database.windows.net` after public access is disabled:

| Client | What its resolver can see | Answer | Outcome |
|---|---|---|---|
| Checkout App Service in the Shop spoke | The central `privatelink.database.windows.net` zone, through the hub resolver | CNAME to the privatelink name, then `10.41.8.5` | Connects privately |
| Reporting VM in Milton Keynes, before the fix | Only public DNS | CNAME to the privatelink name, then the public IP | Refused: public access is off |
| Reporting VM in Milton Keynes, after the fix | On-premises DNS forwards the Azure names to the resolver's inbound endpoint, `10.40.3.4` | `10.41.8.5` | Connects over ExpressRoute |

Same server, same name, three different answers. A private endpoint project is mainly a DNS project, with a network card attached.

> **Where this stops:** a private endpoint makes one resource reachable privately. It does not check anyone's identity, does not stop the service's own outgoing calls, and does not cover other parts of the same account. A storage account used for both Blob and Data Lake needs a `blob` endpoint and a `dfs` endpoint.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Tier | n/a; billed per endpoint | One private endpoint per resource and sub-resource, in a **dedicated PE subnet** per spoke |
| Public access | Allowed from the office IP | **Disabled** on the service, after you've proven private resolution and connectivity, not before |
| DNS | Zone linked to the dev VNet | **Central private DNS zones** in the connectivity subscription, linked to the hub; spokes resolve through **DNS Private Resolver**; Azure Policy (`deployIfNotExists`) creates the **zone group** for every new PE |
| Network policies | Default | `privateEndpointNetworkPolicies` set to `Enabled` so NSGs apply; UDRs as broad as the VNet prefix if traffic must pass the firewall |
| Identity | Data-plane keys | A private network does not check who is calling: use **managed identity** and data-plane RBAC as well, and disable local or key auth where the service allows |
| HA | n/a | The PE is as available as the VNet; for multi-region, create PEs in each region's spoke to each region's resource |
| Approval | Automatic | Automatic in the same tenant; **manual approval** for cross-tenant connections, such as a Private Link service you publish |
| Cost traps | A PE per developer | Billed per hour **and** per GB processed in both directions. Ten PEs per resource across environments add up; check for unused ones every month |

**Special cases and exceptions:**

- **Two regions, one record.** A resource with private endpoints in both regions' spokes has one name in one central zone. Each endpoint's zone group writes the same record, so the last one wins. Decide which IP each region should use, and test from both.
- **A name with no record.** Once a VNet is linked to a `privatelink.*` zone, a name in that zone with no record fails to resolve. This is true even for another company's resource that should be public. Check the private zone fallback option in the current docs, or keep such clients on a VNet without the link.
- **Test from every client network.** "It works from my laptop on the VPN" proves only one path. Test from each spoke, from Milton Keynes and from the Manchester office before you turn off public access.

#### Reference architecture

```mermaid
flowchart LR
  subgraph SPOKE["Shop spoke"]
    APP["App Service checkout, VNet integrated"]
    PE1["Private Endpoint sqlServer"]
    PE2["Private Endpoint vault"]
  end
  SQL["Azure SQL Database, public access disabled"]
  KV["Key Vault, public access disabled"]
  ZONE["Private DNS zones privatelink.database and vaultcore"]
  RES["DNS Private Resolver in the hub"]
  APP -->|"resolves via"| RES
  RES --> ZONE
  APP -->|"private IP 10.41.8.x"| PE1
  APP --> PE2
  PE1 --> SQL
  PE2 --> KV
```

#### Configure it

```bash
# Shape only — check the current CLI flags.
az network private-endpoint create -g rg-horizon-shop-prod-uks -n pe-sql-horizon-shop-prod-uks \
  --vnet-name vnet-horizon-shop-prod-uks --subnet snet-pe \
  --private-connection-resource-id <sql-server-resource-id> \
  --group-id sqlServer --connection-name sql-shop

az network private-endpoint dns-zone-group create -g rg-horizon-shop-prod-uks \
  --endpoint-name pe-sql-horizon-shop-prod-uks -n default \
  --private-dns-zone <central-privatelink.database.windows.net-zone-id> --zone-name sql

# Only after resolution and connectivity are proven from every client network:
az sql server update -g rg-horizon-shop-prod-uks -n sql-horizon-shop-prod-uks \
  --enable-public-network false
```

```bicep
// Shape only — check the current API version.
resource pe 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: 'pe-sql-horizon-shop-prod-uks'
  location: 'uksouth'
  properties: {
    subnet: { id: peSubnet.id }
    privateLinkServiceConnections: [
      { name: 'sql-shop', properties: { privateLinkServiceId: sqlServer.id, groupIds: [ 'sqlServer' ] } }
    ]
  }
}

resource zoneGroup 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: pe
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [ { name: 'sql', properties: { privateDnsZoneId: sqlPrivateZoneId } } ]
  }
}
```

#### Field notes

**War story.** Amit did the right thing in the wrong order. He turned off public access on the Shop's SQL server first, then created the private endpoint. The checkout's App Service was fine, because its spoke was linked to the zone. The reporting VM in Milton Keynes was not. Its DNS server still returned the public IP. Month-end reports failed until someone added a conditional forwarder (a DNS forwarding rule) to the resolver's inbound endpoint.

> **Interview tip:** *"You created a private endpoint and disabled public access, and a client now times out. What do you check first?"* DNS: run `nslookup` from that client and confirm the name resolves to the private IP, not the public one.

> 🔗 **Deep dive:** for the parts, the CNAME chain and the order of the steps, see [Anatomy of a private endpoint](#az-private-endpoints-dns/h-anatomy-of-a-private-endpoint). See also [The privatelink CNAME chain](#az-private-endpoints-dns/h-the-privatelink-cname-chain) and [Disabling public network access, the right way round](#az-private-endpoints-dns/h-disabling-public-network-access-the-right-way-round).

### Azure DNS and DNS Private Resolver

#### What it is and the problem it solves

**In plain English:** DNS turns names into addresses. Azure gives you a place for public names, and a place for private names that only your networks can see. It also gives you a managed resolver that connects those private names with the names in your own offices.

Azure has three DNS building blocks, and people mix them up:

1. **Azure DNS public zones.** Authoritative hosting for your public domains, such as `horizoncloud.example`. Records are managed through ARM, RBAC and IaC. **Alias records** point at Azure resources (a public IP, a Traffic Manager profile or a Front Door endpoint) and follow them if their IP changes.
2. **Azure Private DNS zones.** Zones visible only to VNets you **link** them to. Used for `privatelink.*` zones and for internal names such as `internal.horizoncloud.example`. Optional **auto-registration** creates records for VMs in a linked VNet.
3. **Azure DNS Private Resolver.** A managed DNS service inside your VNet that joins the two worlds. Its **inbound endpoint** gives on-premises DNS servers a private IP to forward Azure names to. Its **outbound endpoint**, with **forwarding rulesets**, sends Azure queries for on-premises names (such as `corp.horizoncloud.local`) to Milton Keynes's DNS servers.

Every VNet uses Azure's built-in resolver at **168.63.129.16** by default. It can see private zones linked to that VNet. It can't be reached from on-premises, and it doesn't know about on-premises zones. Before Private Resolver, teams ran a pair of DNS forwarder VMs in the hub to solve this. Private Resolver replaces those VMs.

**An everyday comparison:**

- Azure DNS public zones are the public phone book.
- Private zones are the company staff list, only available in buildings you have linked.
- Private Resolver is the receptionist who can read both lists and also call the Milton Keynes office.

One difference: real staff lists do not disagree with each other. Two private zones with the same name, linked to different VNets, give different answers for the same name, depending on where you ask. This is exactly what hurt Horizon Learn in the field notes below.

**Limits that shape the design** (from the current overview page):

| Limit | Value |
|---|---|
| Inbound and outbound endpoints per resolver | 5 each |
| Forwarding rulesets per outbound endpoint | 2 |
| Rules per ruleset | 1,000 |
| VNet links per ruleset | 500 |
| Target DNS servers per rule | 6 |
| Resolvers per subscription | 15 |
| Throughput per endpoint | about 10,000 queries per second |
| Endpoint subnet size | `/28` to `/24`, **dedicated** to the resolver |

#### When to use it and when not

Use **public zones** for every domain HorizonCloud owns. Use **private zones** for every `privatelink.*` zone and internal name. Use **Private Resolver** as soon as you have **hybrid DNS**: on-premises resolving Azure private names, or Azure resolving on-premises names.

Decision triggers for Private Resolver:

- Milton Keynes must resolve private endpoint names to private IPs.
- AKS pods or App Service must resolve on-premises hostnames.
- You're about to build "two small DNS VMs in the hub". Don't.

When not to:

- **A cloud-only estate with no on-premises DNS** can link private zones to the hub and spokes and use 168.63.129.16 directly.
- **Don't run a resolver per spoke.** One per regional hub, with rulesets linked to spokes, is the pattern.
- **Don't link a `privatelink.*` zone to a VNet that must reach another tenant's resource of the same type through its public endpoint.** Names with no record in your zone will fail to resolve. There is a private-zone fallback-to-internet option. Check the current docs for it before you rely on it.

| Compared with | DNS Private Resolver | DNS forwarder VMs in the hub |
|---|---|---|
| Operations | Managed, no patching | You patch, scale and make it HA |
| Availability | Built into the service (check the current zone support) | Two VMs, an LB and your monitoring |
| Conditional forwarding | Rulesets linked to VNets | Server config per VM |
| Cost | Per endpoint-hour plus rulesets | VM cost plus your time |

**Worked example: a pod looks up the warehouse.** A Shop pod on AKS needs `wms.corp.horizoncloud.local`, which only Milton Keynes's DNS servers know.

1. The pod asks CoreDNS, which forwards anything it doesn't own to the VNet's DNS, 168.63.129.16.
2. The Shop spoke is linked to the forwarding ruleset, which has a rule for `corp.horizoncloud.local`.
3. The query leaves through the resolver's **outbound endpoint** and crosses ExpressRoute to `172.16.10.10`.
4. Milton Keynes answers with the WMS server's address, and the pod connects.

Unlink the ruleset from the spoke and step 2 finds no rule. Azure's resolver tries the public internet and gets `NXDOMAIN`. The order export fails with a name error that looks like a typo.

> **Where this stops:** the resolver answers questions; it does not carry traffic. A correct DNS answer still needs a route, an NSG and a firewall rule before a connection works. For example, the pod knows the address of the warehouse system, and the firewall still says no. Each endpoint also has a query limit (about 10,000 a second). So a very busy setup needs more than one inbound endpoint or more than one resolver.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Public zones | Delegated subdomain such as `dev.horizoncloud.example` | Apex zone in the connectivity subscription, **resource lock** on the zone, alias records for Front Door, DNSSEC if your registrar supports it (check the current Azure DNS support) |
| Private zones | Created per spoke | **Created once, centrally**, linked to the hub (and to spokes where they don't use the hub resolver); Azure Policy fills zone groups |
| Resolver | Optional | One per regional hub; inbound and outbound endpoints in **dedicated `/28`** subnets; the hub and spokes use the resolver's inbound IP as their DNS server, or keep 168.63.129.16 and link rulesets |
| On-premises | n/a | Conditional forwarders at Milton Keynes and at the Manchester office for each service's **public** zone (for example `database.windows.net`, `blob.core.windows.net`) and `internal.horizoncloud.example`, pointing at **both regions'** inbound endpoint IPs. Microsoft's guidance forwards the public zone; forwarding only `privatelink.*` works only if your DNS server follows the CNAME, and not all servers do (check the current docs) |
| Rulesets | n/a | Rule for `corp.horizoncloud.local` to the on-premises DNS servers; ruleset linked to every spoke |
| Identity | Contributor | **Private DNS Zone Contributor** only for the platform team and the policy's managed identity; product teams never edit central zones |
| HA | One region | Resolver in each region; on-premises forwarders list both regions |
| Cost traps | Per-spoke resolvers | Billed per endpoint-hour, per ruleset and per query volume; consolidate in the hub |

**Special cases and exceptions:**

- **Forwarding loops.** Suppose a forwarding rule points to the resolver's own inbound endpoint, in a ruleset linked to the resolver's VNet. Then queries go round in a circle. Rules point outwards, to on-premises servers, never back to the inbound endpoint.
- **A change of a VNet's DNS servers is not instant.** VMs read the new setting on restart or DHCP renewal (when they ask for network settings again). Plan the change and restart, or some VMs keep the old servers for days.
- **A saved "no such name".** If a client asked for a name before its record existed, its resolver may keep the "not found" answer for a while. A new private endpoint can "not exist" for minutes from Milton Keynes. Clear caches during the switch.

#### Reference architecture

```mermaid
flowchart LR
  subgraph ONP["Milton Keynes"]
    ODNS["On-premises DNS servers"]
  end
  subgraph HUB["Hub VNet"]
    IN["DNS Private Resolver inbound 10.40.3.4"]
    OUT["DNS Private Resolver outbound"]
    RS["Forwarding ruleset corp.horizoncloud.local"]
  end
  ZONES["Private DNS zones privatelink and internal"]
  SPOKE["Spoke workloads"]
  AZR["Azure resolver 168.63.129.16"]
  ODNS -->|"conditional forward public zones"| IN
  IN --> AZR
  AZR --> ZONES
  SPOKE -->|"query corp name"| OUT
  OUT --> RS
  RS -->|"forward over ExpressRoute"| ODNS
```

#### Configure it

```bash
# Shape only — check the current CLI extension (dns-resolver) for flag names.
az dns-resolver create -g rg-horizon-hub-prod-uks -n dnspr-horizon-hub-prod-uks \
  --id <hub-vnet-resource-id> --location uksouth

az dns-resolver inbound-endpoint create -g rg-horizon-hub-prod-uks \
  --dns-resolver-name dnspr-horizon-hub-prod-uks -n in-hub --location uksouth \
  --ip-configurations '[{"private-ip-address":"10.40.3.4","private-ip-allocation-method":"Static","id":"<snet-dnsin-id>"}]'

az dns-resolver forwarding-rule create -g rg-horizon-hub-prod-uks \
  --ruleset-name dnsfrs-horizon-prod-uks -n corp \
  --domain-name "corp.horizoncloud.local." \
  --target-dns-servers '[{"ip-address":"172.16.10.10","port":53},{"ip-address":"172.16.10.11","port":53}]'
```

```bicep
// Shape only — check the current API version for Microsoft.Network/dnsResolvers.
resource resolver 'Microsoft.Network/dnsResolvers@2022-07-01' = {
  name: 'dnspr-horizon-hub-prod-uks'
  location: 'uksouth'
  properties: { virtualNetwork: { id: hubVnet.id } }
}

resource inbound 'Microsoft.Network/dnsResolvers/inboundEndpoints@2022-07-01' = {
  parent: resolver
  name: 'in-hub'
  location: 'uksouth'
  properties: {
    ipConfigurations: [ { subnet: { id: dnsInSubnet.id }, privateIpAddress: '10.40.3.4', privateIpAllocationMethod: 'Static' } ]
  }
}

resource sqlZone 'Microsoft.Network/privateDnsZones@2020-06-01' = {
  name: 'privatelink.database.windows.net'
  location: 'global'
}
```

#### Field notes

**War story.** Horizon Learn's West Europe spoke got its own copy of `privatelink.blob.core.windows.net` "to keep things tidy". Now two zones had the same name, and what a client saw depended on its VNet. A storage account with a private endpoint in UK South resolved to its public address from West Europe and failed. The fix was one central zone for each `privatelink.*` name, linked to both hubs. A Policy now blocks creating `privatelink.*` zones anywhere else.

> **Interview tip:** *"Why can't on-premises DNS servers forward straight to 168.63.129.16?"* That address can only be reached from inside an Azure VNet. So on-premises forwards to the Private Resolver's inbound endpoint instead.

> 🔗 **Deep dive:** for resolver design and hybrid DNS, see [Azure DNS Private Resolver: inbound, outbound and forwarding rulesets](#az-private-endpoints-dns/h-azure-dns-private-resolver-inbound-outbound-and-forwarding-rulesets). Also see [Centralised zones, and Azure Policy to fill them](#az-private-endpoints-dns/h-centralised-zones-and-azure-policy-to-fill-them). The interview version is [AZ-305 Tier 2, Q21](#az-interview-tier2/h-q21-what-does-azure-dns-private-resolver-do-and-how-do-you-design-hybrid-dns-with-on-premises).

---

## Hybrid connectivity

Milton Keynes runs the warehouse management system. Every Horizon Shop order ends up there, and stock levels come back. In month 2, the link was a set of public HTTPS calls with an IP allow-list.

By month 4, order numbers were growing, and Shweta asked why order data crossed the internet at all. HorizonCloud needed a private path. There are two services for this, and the right answer was to use both.

### VPN Gateway

#### What it is and the problem it solves

**In plain English:** a VPN Gateway builds an encrypted tunnel across the public internet between Azure and another network. The two then act like one private network.

**VPN Gateway** builds encrypted IPsec tunnels over the internet between an Azure VNet and somewhere else. It does three jobs:

- **Site-to-site (S2S):** a tunnel between the hub and an on-premises VPN device, such as the firewall at Milton Keynes or the branch router at the Manchester office.
- **Point-to-site (P2S):** individual laptops connect to the VNet, using OpenVPN with **Microsoft Entra ID** authentication, IKEv2 or certificates.
- **VNet-to-VNet:** tunnels between VNets, though peering is usually the better answer inside Azure.

**An everyday comparison:** a locked security van on the public motorway. Everyone uses the road, but nobody can see or change what is in the van. You get privacy, not your own road. So speed and delay depend on the internet between the two ends.

One difference: the van crew agree the route once. A tunnel agrees its encryption keys again on a timer. If the two ends have different settings, the van stops at the same time every night, as the field notes show.

It lives in a special subnet called `GatewaySubnet` in the hub. **Route-based** gateways with **BGP** (a way for networks to share routes) are the normal choice. Policy-based VPNs exist for old devices but are limited.

Gateways have generation and size SKUs (the `VpnGw` family), and the **AZ** versions are zone-redundant. Microsoft is moving customers to the AZ SKUs. Check the current SKU page for which non-AZ SKUs are still sold, and for speed and tunnel limits.

Creating or resizing a gateway can take almost an hour, so plan it into a change window.

#### When to use it and when not

Use VPN Gateway for **small to medium hybrid links**, for **backup to ExpressRoute**, and for **remote user access** when you need network-level access rather than app-level access.

Decision triggers:

- A site needs private connectivity **this week**. A VPN needs only an internet connection and a compatible device.
- You don't need much bandwidth, and normal internet latency and jitter (changes in delay) are acceptable.
- You need an **encrypted backup path** for an ExpressRoute circuit.
- Support engineers need to reach private-only tools, such as the Learn admin portal, from home, with Conditional Access on the sign-in.

When not to:

- **Predictable latency, high bandwidth or a contractual SLA on the path.** That's ExpressRoute.
- **Many branches and many regions.** Look at **Virtual WAN**, where Microsoft runs the hub and its VPN gateways at scale.
- **App access for users.** If people only need one web app, publish it privately behind Application Gateway and use a VPN only for the network path. Or consider an identity-aware access service, instead of giving access to the whole network.

| Compared with | VPN Gateway | ExpressRoute |
|---|---|---|
| Path | The public internet, encrypted | A private circuit through a connectivity provider |
| Set-up time | Hours | Weeks, because a provider has to deliver it |
| Encryption | IPsec, always | Not encrypted by default; add MACsec on Direct, or IPsec over the circuit |
| Latency and jitter | Variable | Predictable |
| Typical role | Small sites, backup, remote users | Primary path for a data centre or main office |

**Worked example: patch night at Milton Keynes.** The warehouse's network contractor reboots VPN device A at 02:00 for a firmware update.

| Design | What happens at 02:00 | Who acts |
|---|---|---|
| Active-standby, static routes | Tunnel down; traffic stops until the device returns (or someone edits routes) | The on-call engineer |
| Active-active, BGP, two devices | Tunnel 1's BGP session drops; its routes are withdrawn; traffic continues over tunnel 2 | Nobody |

The stock update becomes a little slower on one tunnel and continues. When device A comes back, BGP learns its routes again, and traffic uses both tunnels again.

> **Where this stops:** a VPN gives encryption over the internet, not a better internet. Delay follows the public path, each tunnel and SKU has a speed limit, and a gateway takes a long time to create or resize. It is the right main link for small sites and the right backup for large ones.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| SKU | The smallest route-based AZ SKU | A **zone-redundant AZ SKU** sized for peak throughput and tunnel count; check the current SKU table |
| Mode | Active-standby | **Active-active** with two public IPs, two tunnels to **two on-premises devices**, and **BGP** so routes fail over without anyone editing a route table |
| Subnet | `GatewaySubnet` `/27` | `GatewaySubnet` `/27` or larger, **no NSG**, and no UDR that sends gateway traffic to an unexpected place |
| Crypto | Defaults | A custom IPsec/IKE policy matching your security standard, agreed with the on-premises device owner |
| P2S | Certificates | OpenVPN with **Entra ID** authentication, Conditional Access requiring a compliant device and MFA, and an address pool that doesn't overlap anything |
| Identity | Contributor | Network Contributor on the hub only; shared keys stored in **Key Vault**, rotated on a schedule |
| Monitoring | Portal | Tunnel ingress and egress, BGP peer status and tunnel-down alerts into Azure Monitor; a Connection Monitor test from a spoke VM to Milton Keynes |
| Cost traps | A large SKU in dev | Billed per gateway-hour by SKU, plus egress. Gateways can't be stopped, so don't leave test gateways running |

**Special cases and exceptions:**

- **Reserved ASNs.** Azure uses 65515 for its own gateways and reserves a few other numbers (check the current list). An on-premises device configured with one of them can't form a BGP session.
- **Fragmentation.** IPsec adds extra bytes, so full-size packets are split or dropped, and some apps freeze on large transfers. Limit TCP MSS (the data size per packet) on the on-premises device. Microsoft recommends a value; check the current docs.
- **Home users cannot find private names.** A laptop on the point-to-site VPN uses its home DNS unless the VPN profile gives it DNS servers. Point the profile at the Private Resolver's inbound endpoint. If not, private endpoints resolve to public IPs from home.
- **The P2S address pool overlaps.** An address pool that overlaps a home router's range, or a spoke, breaks connections for some users and not others. Take it from the IPAM plan like any other range.

#### Reference architecture

```mermaid
flowchart LR
  subgraph ONP["Milton Keynes"]
    FW1["On-premises VPN device A"]
    FW2["On-premises VPN device B"]
  end
  subgraph HUB["Hub VNet UK South"]
    VPN["VPN Gateway, AZ SKU, active-active"]
  end
  USERS["Support engineers on laptops"]
  ENTRA["Microsoft Entra ID"]
  SPOKES["Peered spokes"]
  FW1 <-->|"IPsec tunnel 1, BGP"| VPN
  FW2 <-->|"IPsec tunnel 2, BGP"| VPN
  USERS -->|"P2S OpenVPN"| VPN
  USERS -.->|"sign-in, MFA, compliant device"| ENTRA
  VPN --> SPOKES
```

#### Configure it

```bash
# Shape only — check the current SKU names and flags.
az network vnet-gateway create -g rg-horizon-hub-prod-uks -n vpng-horizon-hub-prod-uks \
  --vnet vnet-horizon-hub-prod-uks --gateway-type Vpn --vpn-type RouteBased \
  --sku VpnGw2AZ --generation Generation2 \
  --public-ip-addresses pip-horizon-vpn1-prod-uks pip-horizon-vpn2-prod-uks \
  --asn 65515 --no-wait

az network local-gateway create -g rg-horizon-hub-prod-uks -n lgw-horizon-mk-a \
  --gateway-ip-address <mk-device-a-public-ip> --asn 65010 --bgp-peering-address 172.16.0.1

az network vpn-connection create -g rg-horizon-hub-prod-uks -n cn-horizon-mk-a \
  --vnet-gateway1 vpng-horizon-hub-prod-uks --local-gateway2 lgw-horizon-mk-a \
  --enable-bgp --shared-key "$(az keyvault secret show --vault-name kv-horizon-hub-prod-uks -n vpn-mk-a --query value -o tsv)"
```

The Manchester office is a second site on the **same gateway**. It gets its own local gateway and connection, so the file server's sync traffic never crosses the public internet. Shape only — check the current flags.

```bash
az network local-gateway create -g rg-horizon-hub-prod-uks -n lgw-horizon-man \
  --gateway-ip-address <manchester-router-public-ip> --local-address-prefixes 172.24.0.0/22
az network vpn-connection create -g rg-horizon-hub-prod-uks -n cn-horizon-man \
  --vnet-gateway1 vpng-horizon-hub-prod-uks --local-gateway2 lgw-horizon-man \
  --shared-key "$(az keyvault secret show --vault-name kv-horizon-hub-prod-uks -n vpn-man --query value -o tsv)"
```

```bicep
// Shape only — check the current API version and SKU names.
resource vpnGw 'Microsoft.Network/virtualNetworkGateways@2024-05-01' = {
  name: 'vpng-horizon-hub-prod-uks'
  location: 'uksouth'
  properties: {
    gatewayType: 'Vpn'
    vpnType: 'RouteBased'
    vpnGatewayGeneration: 'Generation2'
    sku: { name: 'VpnGw2AZ', tier: 'VpnGw2AZ' }
    activeActive: true
    enableBgp: true
    bgpSettings: { asn: 65515 }
    ipConfigurations: [
      { name: 'ipconf1', properties: { subnet: { id: gatewaySubnet.id }, publicIPAddress: { id: vpnPip1.id } } }
      { name: 'ipconf2', properties: { subnet: { id: gatewaySubnet.id }, publicIPAddress: { id: vpnPip2.id } } }
    ]
  }
}
```

#### Field notes

**War story.** The first site-to-site tunnel to Milton Keynes dropped every night at about 02:00. Azure looked healthy. The IKE lifetime (how long keys are valid) on the on-premises device did not match Azure's. The key renewal failed while the nightly stock update was filling the link. A custom IPsec/IKE policy agreed with the warehouse's network contractor, plus active-active with BGP, stopped the nightly calls.

> **Interview tip:** *"Why use BGP on a site-to-site VPN rather than static routes?"* So routes are learned and withdrawn automatically. This makes active-active and VPN-as-ExpressRoute-backup fail over without manual changes.

> 🔗 **Deep dive:** for the trade-offs, see [Hub-and-spoke: Site-to-Site VPN vs ExpressRoute](#az-hub-spoke/h-hybrid-connectivity-site-to-site-vpn-vs-expressroute). A VPN that dropped during a backup window is the opening story of [the hub-and-spoke chapter](#az-hub-spoke/h-tuesday-02-10-the-vpn-that-dropped-during-the-backup-window).

### ExpressRoute

#### What it is and the problem it solves

**In plain English:** ExpressRoute is a private line from your building into Microsoft's network, rented through a telecoms company. Your traffic to Azure never crosses the public internet.

**ExpressRoute** is a private connection between your network and Microsoft's, delivered by a **connectivity provider** at a **peering location** (a Microsoft edge site, for example in London). Traffic doesn't cross the public internet. You get predictable latency, bandwidth from tens of megabits up to 100 Gbps on **ExpressRoute Direct**, and an SLA on the circuit.

**An everyday comparison:** a private railway line from your warehouse straight into the national rail freight yard. It costs more and takes weeks to build, but your trains never wait behind commuter trains.

One difference: a railway line is one track you can see. A circuit is two links through a provider's network that may share a building, a duct or a router that you will never see. "Private" does not mean "separate paths". Ask the provider where the two links really run.

The parts:

- **Circuit:** the logical connection, with two physical links (primary and secondary) for redundancy. You choose a **bandwidth**, a **SKU** and a **billing model** (metered or unlimited data). The SKUs are Local, Standard or Premium. They differ in which regions you can reach and in route limits; check the current docs.
- **Peerings:** **private peering** reaches your VNets. **Microsoft peering** reaches Microsoft public services such as Microsoft 365, where that's approved for your organisation.
- **ExpressRoute gateway:** a virtual network gateway of type ExpressRoute in the hub's `GatewaySubnet`, which connects the circuit to the VNet. Use the zone-redundant SKUs.

Features worth knowing (from the current docs):

- **FastPath** sends traffic from on-premises straight to VMs, bypassing the gateway in the data path. It's **GA in all public regions**. FastPath to **private endpoints and Private Link** is **limited GA, and only on ExpressRoute Direct**.
- **ExpressRoute Metro** went **GA in October 2024**. A Metro circuit uses **two edge sites in one metro area**, so one site failing doesn't take the circuit down. Locations have been expanding; check where it's offered. Whether FastPath works on Metro circuits isn't confirmed, so check the current docs.
- **Global Reach** (GA) links two of your ExpressRoute circuits through Microsoft's backbone, so two on-premises sites can talk through Microsoft's network.
- **Encryption** isn't on by default. ExpressRoute Direct supports **MACsec** on the physical ports; otherwise, run IPsec over private peering.

#### When to use it and when not

Use ExpressRoute when the hybrid link is **business-critical**: a primary data centre, large data movement, latency-sensitive integration, or a regulator who wants a private path.

Decision triggers:

- Sustained bandwidth beyond what a VPN gives you comfortably.
- Predictable latency for protocols that send many small messages, such as the warehouse system's database replication.
- A requirement that data doesn't cross the public internet.
- Migration of large volumes of data or VMs from on-premises.

When not to:

- **Small branches.** VPN or Virtual WAN is cheaper and faster to deliver.
- **"Because it's private, it's secure."** Private is not encrypted. Add MACsec or IPsec if you need encryption on the way, and keep TLS in your apps anyway.
- **One circuit as your only path.** One circuit at one peering location is one point of failure. Plan a second circuit or a VPN backup.

| Resilience pattern | What it protects against | Use it when |
|---|---|---|
| One circuit, VPN backup | Circuit or provider failure, at internet-grade quality | Most mid-sized sites, including Milton Keynes in year 1 |
| **Metro** circuit | Loss of one edge site in the metro | You want site diversity without a second peering location (check availability) |
| Two circuits at **two peering locations** | Loss of a whole peering location or provider | Tier-1 dependencies; Microsoft's "maximum resiliency" pattern |
| Circuits into **both regions' hubs** | Loss of an Azure region | Multi-region active-active with on-premises dependencies |

**Worked example: making both directions agree.** Milton Keynes advertises `172.16.0.0/16` over ExpressRoute and over the VPN backup.

1. **Azure to Milton Keynes.** Azure sees the prefix on both paths and prefers ExpressRoute.
2. **Milton Keynes to Azure.** The warehouse's edge routers see the spoke prefixes on both paths too. Unless they're told otherwise, their own preferences decide, and they might pick the VPN.
3. **The result of a mismatch.** Requests go out over ExpressRoute and replies come back over the VPN. The hub firewall sees half a conversation and drops it.
4. **The fix.** The contractor sets the on-premises routers to prefer ExpressRoute (a higher local preference on those routes, or a longer AS path on the VPN's). Both sides now choose the same path, and the VPN only carries traffic when the circuit's routes disappear.

Then the team proves it the way the reference architecture says: disable the circuit's peering in a maintenance window and watch both directions move.

> **Where this stops:** ExpressRoute gives a private, steady path. It does not give encryption or unlimited speed. The gateway SKU can limit speed before the circuit does. One circuit at one peering location is one point of failure. The circuit also tells you nothing about the health of your own edge routers.

#### Production configuration checklist

| Area | Dev/test | Production |
|---|---|---|
| Circuit | Usually none; dev uses VPN | Bandwidth sized from measured peak plus growth; **Standard** SKU for regions in the same geopolitical area; **Premium** only if you need cross-geography reach or higher route limits; metered vs unlimited chosen from real egress volumes |
| Redundancy | n/a | **Both** BGP sessions (primary and secondary) configured and up; VPN backup or a second circuit; BFD on where your edge supports it |
| Gateway | n/a | **Zone-redundant** ExpressRoute gateway SKU in `GatewaySubnet` (`/27` or larger), sized for throughput and flows; FastPath where VM traffic volume justifies it |
| Routing | n/a | Advertise **summarised** on-premises prefixes; keep under the circuit's route limit; spoke UDRs and route propagation set so on-premises traffic passes the hub firewall where policy requires |
| Encryption | n/a | MACsec on ExpressRoute Direct, or IPsec over private peering, if your security risks require it; use TLS in the application in all cases |
| Identity | n/a | Circuit and gateway in the connectivity subscription; **Network Contributor** for the platform team only; the circuit **authorisation key** treated as a secret in Key Vault |
| Monitoring | n/a | BGP availability, ARP availability and bits in and out per link; **Connection Monitor** tests from spokes to Milton Keynes; alerts on a link going down, not only the whole circuit |
| Cost traps | n/a | Circuit charge plus gateway-hour plus, on metered plans, outbound data. A Premium add-on bought "just in case" costs money every month and gives nothing |

**Special cases and exceptions:**

- **The gateway can limit the circuit.** A 1 Gbps circuit behind a gateway SKU sized for less carries less. Check the gateway's throughput and flow limits against the circuit, and resize the gateway before upgrading bandwidth.
- **Route limits.** Private peering accepts a limited number of advertised prefixes per circuit (higher on Premium; check the current numbers). Advertise summaries; an on-premises change that sends out hundreds of small routes by mistake can push the session over the limit and drop it.
- **Overlap blocks Global Reach.** Linking two sites through Global Reach needs their ranges to be distinct. The address plan's "never reused" rows for Milton Keynes and Manchester are what make it possible later.

#### Reference architecture

```mermaid
flowchart LR
  subgraph ONP["Milton Keynes"]
    EDGE["Customer edge routers A and B"]
    VPNDEV["VPN devices"]
  end
  PROV["Connectivity provider, London peering location"]
  subgraph HUB["Hub VNet UK South"]
    ERGW["ExpressRoute gateway, zone-redundant"]
    VPN["VPN Gateway, active-active"]
    FW["Azure Firewall"]
  end
  SPOKES["Shop, Learn and Insights spokes"]
  EDGE -->|"primary and secondary links, BGP"| PROV
  PROV -->|"private peering"| ERGW
  VPNDEV -.->|"IPsec backup over internet"| VPN
  ERGW --> FW
  VPN --> FW
  FW --> SPOKES
```

When both paths advertise the same prefixes, Azure prefers ExpressRoute routes over VPN routes. Check the current route-selection docs for the exact rules, and test failover by actually disabling the circuit's peering in a maintenance window.

#### Configure it

```bash
# Shape only — the provider name, location and SKUs must match a real offering.
az network express-route create -g rg-horizon-hub-prod-uks -n erc-horizon-mk-prod-uks \
  --bandwidth 1000 --provider "<provider name>" --peering-location "London" \
  --sku-tier Standard --sku-family MeteredData

# After the provider provisions the circuit, configure private peering.
az network express-route peering create -g rg-horizon-hub-prod-uks \
  --circuit-name erc-horizon-mk-prod-uks --peering-type AzurePrivatePeering \
  --peer-asn 65010 --vlan-id 100 \
  --primary-peer-subnet 192.168.255.0/30 --secondary-peer-subnet 192.168.255.4/30

az network vnet-gateway create -g rg-horizon-hub-prod-uks -n ergw-horizon-hub-prod-uks \
  --vnet vnet-horizon-hub-prod-uks --gateway-type ExpressRoute --sku ErGw1AZ \
  --public-ip-addresses pip-horizon-ergw-prod-uks --no-wait
```

```bicep
// Shape only — check the current API version and gateway SKU names.
resource erConn 'Microsoft.Network/connections@2024-05-01' = {
  name: 'cn-horizon-er-mk-prod-uks'
  location: 'uksouth'
  properties: {
    connectionType: 'ExpressRoute'
    virtualNetworkGateway1: { id: erGateway.id, properties: {} }
    peer: { id: erCircuit.id }
    authorizationKey: erAuthKey            // from Key Vault, passed as a secure parameter
    expressRouteGatewayBypass: false       // true turns on FastPath where supported
    routingWeight: 10
  }
}
```

#### Field notes

**War story.** For its first three months, Milton Keynes used one ExpressRoute circuit with only the primary BGP session set up. Nobody noticed, because the main link never failed. Then the provider did planned work on it. Traffic should have moved to the second link and did not, because that link had no BGP session. The VPN backup carried the orders, slowly. The lesson went into the standard: set alerts on each link's BGP state, not only on the circuit.

> **Interview tip:** *"Is ExpressRoute traffic encrypted?"* Not by default: it's private, not encrypted. Use MACsec on ExpressRoute Direct or IPsec over private peering when encryption in transit is required.

> **Mini-challenge:** During the failover test, Ritu disables the circuit's private peering. Azure-to-warehouse traffic moves to the VPN within seconds, but stock updates from Milton Keynes keep failing for ten minutes, until someone restarts the on-premises edge routers' BGP sessions. What was different about the two directions, and what goes in the runbook?
>
> <details><summary>Answer</summary>
>
> Azure removed the ExpressRoute routes as soon as the peering went down, so its side moved at once. The warehouse's routers were still sending traffic to the dead circuit. Their routes were not removed quickly. BGP was waiting for its hold timer. BFD finds a dead link in much less than a second, but it was not turned on at their edge.
>
> The runbook (written steps) gets three lines:
>
> - turn on BFD on both ExpressRoute sessions where the edge supports it;
> - check that the on-premises routes really prefer ExpressRoute and fall back to the VPN;
> - test failover in both directions, with a timer, every quarter.
>
> </details>

> 🔗 **Deep dive:** for failover behaviour, see [VPN as ExpressRoute backup: how the failover really works](#az-hub-spoke/h-vpn-as-expressroute-backup-how-the-failover-really-works). For the Virtual WAN alternative, see [Virtual WAN: when the hub becomes Microsoft's job](#az-hub-spoke/h-virtual-wan-when-the-hub-becomes-microsoft-s-job). For the interview treatment, see [AZ-305 Tier 2, Q36](#az-interview-tier2/h-q36-vpn-gateway-vs-expressroute-how-do-you-choose-and-how-do-you-make-hybrid-connectivity-resilient).

### Why replies return on the wrong ExpressRoute circuit

With two ExpressRoute circuits, traffic can leave your building on one and come back on the other. This is called asymmetric routing. It matters because a firewall remembers the connections it has seen. A reply for a connection it never saw is dropped.

The cause is that each direction is decided by a different side. Your routers choose the path towards Azure. Azure chooses the path back to you. A setting such as BGP local preference stays inside your own network. Azure never sees it. So you can fix one direction perfectly and leave the other to chance. BGP is the protocol that routers use to tell each other which addresses they can reach.

To steer the path from Azure back to you, you have three tools:

1. Advertise a more specific address range on the circuit you prefer. A smaller range wins over a larger one.
2. Set a higher connection weight on the Azure gateway connection for that circuit.
3. Make the other path look longer with AS path prepending. You repeat your own network number in the advertisement.

If all of these are equal, Azure shares traffic across the circuits. Some connections then work and others fail, which looks random.

For illustration, HorizonCloud wants its Leeds circuit first and London second. Leeds sets local preference for the outward direction. London prepends its number for the return direction. Both sides now agree.

To see that it works, compare the route tables on both circuits and run a trace in both directions. Then shut the main circuit in a planned test and bring it back. Check the routes again after every router change, because a restored template can lose one line.

### Closing the way in leaves the way out

Inbound means connections that start outside and come to you. Outbound means connections that your server starts. They're controlled separately.

A house with a locked front door can still post letters. Anyone inside can send what they like.

A server with no public IP address can't be called from the internet. It may still call out, through a NAT gateway, a load balancer, a firewall or Azure's default outbound access. So bad code on it could send data away.

Removing public addresses also doesn't remove long-lived keys. That's a separate risk, with its own fix.

Plan four things:

1. **Way in:** no public IPs. Admins use Bastion or a private network.
2. **Identity:** give servers a managed identity, so no keys or passwords are stored on them.
3. **One way out:** route outbound traffic through a firewall that allows only named targets. Deny the rest.
4. **Azure services:** reach them through private endpoints.

Before you remove anything, list what the servers call today, such as package sources, storage and monitoring. Batch pools and other managed services need certain targets, so check their docs, and test a new node from empty.

This drawing shows the controlled path.

```mermaid
flowchart LR
  VM["Server with no public IP"] --> FW["Firewall with allowed list"]
  FW --> OK["Approved service"]
  FW --> NO["Denied and logged"]
```

To see that it works, call a harmless site that isn't on the list. The call should fail and appear in the logs.

### One shared outgoing address, one shared reputation

Services often leave for the internet through one public IP address. The other side sees only that address. It can't tell your customers apart.

If one flat in a block sends rude letters, the post office may block the whole address. The neighbours did nothing wrong.

The trouble starts when one tenant (customer) misuses a partner's service through your platform. The partner blocks your address, and every tenant loses access. The same tenant may also use up the outgoing ports.

What to do, from cheap to strong:

1. **Limit each tenant** before traffic leaves, so one can't flood the partner.
2. **Log which tenant made which call.** Without this, you can't prove who did it.
3. **Separate the risky ones.** Give trial or unknown tenants their own subnet with its own NAT gateway and public address.
4. **Sell or assign dedicated addresses** to tenants whose work must not stop.
5. **Agree with the partner** that they identify callers by token or key, not only by address. Then they can block one tenant.

For illustration, HorizonCloud keeps paying customers on address A and free trials on address B. A block on B leaves paying customers working.

A second address on the same NAT gateway doesn't separate tenants by itself, because connections can use either one. Separate subnets give the separation.

Plan the reply too: who contacts the partner, how you stop the tenant, and how fast you can move others.

### Which listener wins on a shared gateway

One Application Gateway can serve many sites. A **listener** waits for requests on an address and port. A **routing rule** joins it to a group of back-end servers, called a pool.

A **multi-site** listener takes only the host names you give it. A **basic** listener takes any host name on its address and port.

At a reception desk, one rule says "parcels for Flat 3 go left". Another says "everything else goes right", and if it's read first, Flat 3 gets nothing.

Each rule has a priority number, and a lower number is checked first. So a broad rule with a low number can take requests meant for another site. A new tenant's host name, not yet set up, can also fall into a basic listener and reach somebody else's pool.

Do this:

1. Give specific host names low numbers, such as 100 to 900.
2. Give wildcard and basic listeners high numbers, such as 10000.
3. Point the catch-all at a harmless page that says "site not found", never at a real tenant.
4. Leave gaps between numbers, so you can add rules later.
5. Test every host name after a change, including one that doesn't exist.

The table shows an example.

| Priority | Listener | Pool |
|---|---|---|
| 100 | `shop.example.com` | Shop |
| 200 | `help.example.com` | Help |
| 10000 | Any host name | Not-found page |

The mistake is to create tenant rules by script without a priority plan. Then the order depends on who was added when.

---

## Decision matrix for this chapter

> [!CAUTION]
> Never reuse an address range that overlaps your other networks or your own sites.

The chapter ends with two decision tables. The first answers "which load balancer?", the second "which hybrid link?". The more detailed exam-style versions live in the [AZ-305 cheat sheet's load-balancing section](#az-cheatsheet/h-load-balancing) and [hybrid section](#az-cheatsheet/h-hybrid-connectivity).

### Load-balancing decision matrix

Start with two questions: **is it HTTP?** and **is it global?**

```mermaid
flowchart TD
  Q1{"Is the traffic HTTP or HTTPS?"}
  Q2{"Internet-facing and multi-region or global users?"}
  Q3{"Must it be private-only?"}
  Q4{"Global failover needed?"}
  Q5{"Can clients tolerate DNS TTL failover?"}
  AFD["Azure Front Door Premium"]
  AGW["Application Gateway WAF_v2"]
  AFDAGW["Front Door, plus Application Gateway only if in-VNet routing is needed"]
  LB["Load Balancer"]
  TM["Traffic Manager over regional load balancers"]
  CRLB["Cross-region Load Balancer"]
  Q1 -->|"yes"| Q2
  Q1 -->|"no"| Q4
  Q2 -->|"yes"| AFDAGW
  Q2 -->|"no, one region"| Q3
  Q3 -->|"yes"| AGW
  Q3 -->|"no"| AFD
  Q4 -->|"no"| LB
  Q4 -->|"yes"| Q5
  Q5 -->|"yes"| TM
  Q5 -->|"no"| CRLB
```

In HorizonCloud's standard, a public web app in one region still goes to Front Door, because the edge WAF, cache and a later second region come with it. Application Gateway is the answer when the app must stay private or needs regional routing inside the VNet.

"SFTP?" Vikram asks. "Who still sends files like that?"

"Our suppliers," Ritu says. "Every night, with the new prices. They won't stop because we have a new network."

So that row has its own answer. Find the protocol first, then read on.

| Scenario | Best choice | Runner-up | Why |
|---|---|---|---|
| Public commerce site, UK and EU users | **Front Door Premium** with WAF and Private Link origins | Front Door plus Application Gateway | Global edge with DNS steering to nearby PoPs, edge WAF, caching and private origins in one service |
| Internal admin portal reached from Milton Keynes | **Application Gateway WAF_v2**, private frontend | App Service with private endpoint only | Front Door can't be private; Application Gateway can |
| AKS north-south HTTP in one region | **Application Gateway for Containers** or app routing Gateway API, behind Front Door | Application Gateway WAF_v2 | Gateway API objects drive routing from the cluster; AGC WAF is DRS 2.1 only |
| Single-region API with path routing and mTLS | **Application Gateway WAF_v2** | Front Door Premium | Regional TLS termination and client certificate checks in the VNet |
| Video segments to many countries | **Front Door** with caching | A CDN profile on Front Door | Edge caching cuts origin load and egress |
| MQTT or other TCP in one region | **Load Balancer**, internal or public | None | Layer 4, no proxy, highest throughput |
| NVA pair as a next hop | **Internal Load Balancer with HA ports** | Gateway Load Balancer | One frontend IP for all ports and protocols |
| SFTP in two regions with failover | **Traffic Manager**, priority, over public load balancers | Cross-region Load Balancer | Non-HTTP and DNS failover is acceptable |
| Global TCP or UDP needing fast failover | **Cross-region Load Balancer** | Traffic Manager | Anycast frontend, no DNS TTL wait (check regional availability) |
| Blue-green cut-over between two HTTP stacks | **Front Door** origin weights | Traffic Manager weighted | Per-request control and instant rollback |
| Hybrid failover from Azure to an on-premises HTTP endpoint | **Front Door** with an external origin | Traffic Manager external endpoint | Front Door can use any public origin; Traffic Manager if the protocol isn't HTTP |

### Hybrid-connectivity decision matrix

```mermaid
flowchart TD
  H1{"Business-critical link to a data centre or main office?"}
  H2{"Need encryption on the private path?"}
  H3{"Many branches or regions?"}
  H4{"Individual users, not sites?"}
  ER["ExpressRoute plus VPN backup"]
  ERSEC["ExpressRoute with MACsec on Direct, or IPsec over private peering"]
  VWAN["Virtual WAN with VPN and ExpressRoute"]
  P2S["VPN Gateway point-to-site with Entra ID"]
  S2S["VPN Gateway site-to-site, active-active, BGP"]
  H1 -->|"yes"| H2
  H1 -->|"no"| H3
  H2 -->|"no"| ER
  H2 -->|"yes"| ERSEC
  H3 -->|"yes"| VWAN
  H3 -->|"no"| H4
  H4 -->|"yes"| P2S
  H4 -->|"no"| S2S
```

Ashok stops at the row about a circuit failure. "ExpressRoute and a VPN? That's two lines to one warehouse."

"And if we have only one, and it breaks?" Ritu asks. "Every order ends up in that warehouse."

"Then nobody packs anything." Ashok reads the row to the end. "The cheapest second path. You could have said that first."

| Requirement | Best choice | Runner-up | Why |
|---|---|---|---|
| A new site needs private access this week | **S2S VPN**, active-active with BGP | ExpressRoute later | VPN needs only internet and a compatible device |
| Primary link to the Milton Keynes data centre | **ExpressRoute** private peering | S2S VPN | Predictable latency and bandwidth, no internet path |
| Encryption required on the private link | **ExpressRoute Direct with MACsec**, or IPsec over ExpressRoute | S2S VPN | ExpressRoute alone isn't encrypted |
| Survive a provider or circuit failure | **ExpressRoute plus VPN backup** | Second circuit at another peering location | The cheapest second path; a second circuit is the choice for your most important systems |
| Survive the loss of a whole peering location | **Two circuits at two peering locations** | Metro circuit | Microsoft's maximum-resiliency pattern |
| Two edge sites in one metro, without a second location | **ExpressRoute Metro** | Two standard circuits | Two edge sites in one metro (check availability) |
| Two on-premises sites talk through Microsoft | **Global Reach** | VPN between sites | Uses the circuits you already have |
| Remote engineers reach private tools | **P2S VPN with Entra ID** and Conditional Access | Publish the tool privately behind an identity-aware proxy | Identity-checked network access, no shared keys |
| 30 branches and 3 regions | **Virtual WAN** | Customer-managed hubs | Microsoft runs hub routing and gateways at scale |
| Highest-throughput VM traffic over ExpressRoute | **ExpressRoute with FastPath** | Larger gateway SKU | Bypasses the gateway in the data path; FastPath to private endpoints only on Direct |

### Production checklist

This is the one-page version that Ritu adds to every design review.

"My first network fails in line one," Amit says.

"Most first networks do," Ritu says. "That's why it is line one."

| Service | Must be true in production |
|---|---|
| Virtual Network | Range from the central IPAM plan, no overlaps; private subnets (`defaultOutboundAccess: false`); NSG and route table on every subnet; spoke peered to the hub only |
| NSG and ASG | Subnet-level NSGs; ASGs for roles; no 22 or 3389 from `Internet`; VNet flow logs on |
| NAT Gateway | StandardV2 where supported; 2 or more public IPs or a prefix sized with the ports formula; route all on for App Service integration; SNAT alerts |
| Azure Bastion | Standard or Premium in each hub; Entra sign-in; PIM for admin roles; no public IPs on VMs |
| Load Balancer | Standard, zone-redundant frontend; HTTP or HTTPS health probes; NSG allows `AzureLoadBalancer`; internal by default |
| Application Gateway | WAF_v2, dedicated `/24`, zone-redundant, minimum instances set; Key Vault certificates via managed identity; DRS 2.2 in Prevention |
| Azure Front Door | Premium for commerce; DRS 2.2 in Prevention with bot protection; Private Link origins or service tag plus `X-Azure-FDID`; no classic profiles |
| Traffic Manager | Only for non-HTTP or hybrid DNS failover; short TTL; real health endpoints |
| Azure Firewall | Standard or Premium, zone-redundant; parent and child policies in IaC; threat intel Deny; NAT Gateway on its subnet; structured logs |
| Private endpoints | One per resource and sub-resource; central zones and policy-created zone groups; public access disabled after testing; network policies on |
| Azure DNS and Private Resolver | Central public and private zones with locks; resolver per regional hub; on-premises forwarders to both regions |
| VPN Gateway | Zone-redundant AZ SKU, active-active, BGP; custom IPsec policy; P2S with Entra ID; tunnel alerts |
| ExpressRoute | Both BGP sessions up; VPN or second-circuit backup; zone-redundant gateway; encryption decision recorded; per-link alerts |

> **Mini-challenge:** Horizon Insights will offer enterprise customers a private API. Customers want to reach it from their own Azure tenants. They want no public endpoint and no peering of their VNets to HorizonCloud's. Which service from this chapter do you use? What must sit in front of the API?

<details><summary>Answer</summary>

A **Private Link service**. Put the API behind a Standard **internal Load Balancer** and publish a Private Link service on that load balancer. Let each customer create a **private endpoint** in their own VNet to it, which you approve manually. No peering, no overlapping-address problem, and no public endpoint.

</details>

> **Try this yourself:** In a sandbox subscription, create a VNet with a private subnet and a VM without a public IP. Confirm `curl https://example.com` fails. Add a NAT Gateway to the subnet and try again. Then run `az network nat gateway show` and look at the public IPs it uses. You've just reproduced Amit's Tuesday and its fix.

## Check your understanding

1. A VM in a subnet created last month can't reach the payment partner; an identical VM in an older subnet can. Why, and what's the right fix?

<details><summary>Answer</summary>

New subnets have been private by default since 31 March 2026, so they have no implicit internet egress. Give the subnet an explicit path: a NAT Gateway, or a route through the hub firewall with NAT Gateway on its subnet. Not a public IP on the VM.

</details>

2. An NSG on the API subnet allows web to API on 8443 by ASG. A VM in no ASG, in the same spoke, still reaches the API on 8443. What allowed it?

<details><summary>Answer</summary>

The default `AllowVnetInBound` rule, which allows anything from the `VirtualNetwork` tag. Add an explicit deny from `VirtualNetwork` on that port at a lower priority than the defaults.

</details>

3. Storefront calls fail intermittently at lunchtime with CPU at 15%. What do you calculate, and what are the two fixes?

<details><summary>Answer</summary>

SNAT ports in use: new connections per second times seconds each port is held. Fix connection reuse in the code first, then add NAT Gateway with enough public IPs (64,512 ports each) on the integration subnet, with route all on.

</details>

4. Front Door or Application Gateway for the Learn admin portal, which must only be reachable from the corporate network?

<details><summary>Answer</summary>

Application Gateway WAF_v2 with a private frontend. Front Door is always internet-facing.

</details>

5. You've created a private endpoint for SQL and disabled public access. One client times out. What's the first command you run, and on which machine?

<details><summary>Answer</summary>

`nslookup` of the server's name on the failing client itself. If it returns the public IP, its DNS can't see the private zone; add the forwarder or link.

</details>

6. Milton Keynes needs a private path now, and a business-critical one by next quarter. Which services, in which order?

<details><summary>Answer</summary>

A site-to-site VPN now (active-active, BGP), because it only needs an internet connection. ExpressRoute as the primary path once the provider delivers, with the VPN kept as backup and both directions configured to prefer ExpressRoute.

</details>

## Key takeaways

- **New subnets are private by default since 31 March 2026.** Every subnet that needs the internet needs an explicit path. This can be NAT Gateway, a firewall, or, in rare cases, a public IP.
- **Address planning is the one decision that gets more expensive every day.** Use a central IPAM plan, never the portal default, and never overlap with on-premises.
- **NSGs segment; Azure Firewall controls egress and east-west.** NSGs are free and run on every host, but they can't see names. The firewall sees FQDNs and logs centrally.
- **You can calculate SNAT exhaustion.** Ports in use ≈ new connections per second × hold time. Each public IP gives 64,512 ports. Fix connection reuse first, then size NAT Gateway's IPs.
- **Pick load balancers with two questions: HTTP or not, global or regional.** Use Front Door for public HTTP and Application Gateway for regional or private HTTP. Use Load Balancer for layer 4, and Traffic Manager for DNS-level failover of non-HTTP traffic.
- **Retirements to remember:** Basic Load Balancer and Basic public IPs (30 September 2025) and Application Gateway v1 (28 April 2026). Also Front Door classic (31 March 2027) and CDN Standard from Microsoft classic (30 September 2027).
- **WAF:** DRS 2.2 is GA on Application Gateway and Front Door. Tune in Detection, then run in Prevention with narrow exclusions.
- **Private endpoints are a DNS problem first.** Central `privatelink.*` zones, Private Resolver in each hub, and public access disabled only after resolution works everywhere.
- **Hybrid:** VPN when you need it quickly, for backup and for users; ExpressRoute for the primary path. Private isn't encrypted, and one circuit with one BGP session isn't redundant.

> **Interview tip:** An interviewer may ask you to "design the network". Answer the three questions from the top of this chapter in order: where traffic comes in, where it goes out, and how names resolve. Then name the services for each.

Next, [Chapter 3](#azs-storage) covers storage accounts and managed disks, including how their private endpoints use everything in this chapter. The compute services that sit inside these subnets are in [Chapter 1](#azs-compute), and the full lookup table is in [Which Azure service should I pick?](#azs-chooser).

## Next steps

- [Chapter 3: Storage accounts and managed disks](#azs-storage)
- [Which Azure service should I pick?](#azs-chooser)
- [Interview bank, Tier 2](#azs-interview-tier2)

## Sources

- Default outbound access retirement: https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/default-outbound-access
- Virtual Network overview: https://learn.microsoft.com/azure/virtual-network/virtual-networks-overview
- Network security groups: https://learn.microsoft.com/azure/virtual-network/network-security-groups-overview
- Application security groups: https://learn.microsoft.com/azure/virtual-network/application-security-groups
- VNet flow logs: https://learn.microsoft.com/azure/network-watcher/vnet-flow-logs-overview
- NAT Gateway overview: https://learn.microsoft.com/azure/nat-gateway/nat-overview
- NAT Gateway SKUs, including StandardV2: https://learn.microsoft.com/azure/nat-gateway/nat-sku
- SNAT for outbound connections: https://learn.microsoft.com/azure/load-balancer/load-balancer-outbound-connections
- App Service intermittent outbound connection errors: https://learn.microsoft.com/azure/app-service/troubleshoot-intermittent-outbound-connection-errors
- Azure Bastion SKU comparison: https://learn.microsoft.com/azure/bastion/bastion-sku-comparison
- Load Balancer overview: https://learn.microsoft.com/azure/load-balancer/load-balancer-overview
- Basic Load Balancer retirement: https://learn.microsoft.com/en-us/azure/load-balancer/load-balancer-basic-upgrade-guidance
- Basic public IP retirement: https://learn.microsoft.com/en-us/azure/virtual-network/ip-services/public-ip-basic-upgrade-guidance
- Application Gateway overview: https://learn.microsoft.com/azure/application-gateway/overview
- Application Gateway v1 retirement: https://learn.microsoft.com/azure/application-gateway/v1-retirement
- WAF rule set support policy and DRS 2.2: https://learn.microsoft.com/en-us/azure/web-application-firewall/ruleset-support-policy
- Application Gateway for Containers WAF: https://learn.microsoft.com/azure/application-gateway/for-containers/web-application-firewall
- Azure Front Door overview: https://learn.microsoft.com/azure/frontdoor/front-door-overview
- Front Door (classic) retirement: https://learn.microsoft.com/en-us/azure/frontdoor/classic-retirement-faq
- CDN Standard from Microsoft (classic) retirement: https://learn.microsoft.com/azure/cdn/classic-cdn-retirement-faq
- Traffic Manager routing methods: https://learn.microsoft.com/azure/traffic-manager/traffic-manager-routing-methods
- Azure Firewall SKU choice: https://learn.microsoft.com/azure/firewall/choose-firewall-sku
- Azure Firewall performance: https://learn.microsoft.com/azure/firewall/firewall-performance
- Private Link overview: https://learn.microsoft.com/azure/private-link/private-link-overview
- Private endpoint network policies: https://learn.microsoft.com/en-us/azure/private-link/disable-private-endpoint-network-policy
- Private endpoint DNS configuration: https://learn.microsoft.com/azure/private-link/private-endpoint-dns
- Azure DNS Private Resolver overview: https://learn.microsoft.com/en-us/azure/dns/dns-private-resolver-overview
- VPN Gateway overview: https://learn.microsoft.com/azure/vpn-gateway/vpn-gateway-about-vpngateways
- ExpressRoute overview: https://learn.microsoft.com/azure/expressroute/expressroute-introduction
- ExpressRoute FastPath: https://learn.microsoft.com/en-us/azure/expressroute/about-fastpath
- ExpressRoute Metro GA: https://techcommunity.microsoft.com/blog/azurenetworkingblog/expressroute-metro-is-now-generally-available/4260217
- Inter-availability-zone data transfer pricing: https://azure.microsoft.com/updates/update-on-interavailability-zone-data-transfer-pricing
- Application Gateway routing rules: https://learn.microsoft.com/azure/application-gateway/configuration-request-routing-rules
