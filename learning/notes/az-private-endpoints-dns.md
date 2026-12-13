---
title: Chapter 4 · Private endpoints, Private Link and the split-horizon DNS trap
track: Azure Infrastructure
date: 2026-12-02
summary: Why AetherCorp's first private endpoint for Azure SQL broke the app at 9 a.m. while working perfectly, and how private DNS zones, VNet links, DNS Private Resolver, conditional forwarders from Leeds and Azure Policy turn "one name, two answers" into a design instead of an outage.
---

## In short

A **private endpoint** gives a PaaS resource, such as Azure SQL, a storage account or Key Vault, a private IP inside your VNet. That part is easy, and it always works. What breaks is the **name**. Clients connect to `aether-sql.database.windows.net`, not to `10.110.4.5`, so the name has to resolve to the private IP from every place that should use the private path, and to the public IP everywhere else. That's **split-horizon DNS**: one name, two answers, depending on who asks.

Azure builds it from three pieces:

1. **The `privatelink` CNAME.** When you create a private endpoint, Azure's public DNS starts answering `aether-sql.database.windows.net` with a CNAME to `aether-sql.privatelink.database.windows.net`.
2. **A Private DNS zone** called `privatelink.database.windows.net`, holding an A record for `aether-sql` that points at the private IP.
3. **A VNet link** that makes that zone visible to Azure-provided DNS (`168.63.129.16`) *for queries coming from that VNet*.

The trap is the third piece. A zone linked to the hub is invisible to a spoke that asks Azure DNS from the spoke, and peering doesn't change that. It's also invisible to Leeds, which asks its own DNS servers. Two designs fix it: **link the zone to every VNet that resolves through Azure DNS**, or **send every query to a central resolver in the hub**, which for most enterprises means **Azure DNS Private Resolver**. Leeds then reaches that resolver through conditional forwarders.

Add **Azure Policy** to create the DNS records automatically, and disabling public network access stops being the scariest change in your backlog.

The *why* of private-by-default sits in the Enterprise Architecture track's [governance chapter](#ea-governance). This chapter is the *how*.

## The outage or audit blocker

At 09:00:07 on a Monday, the first red tile appears on the warehouse operations dashboard: "RoutePlan API, 5xx". By 09:10 there are three. The private endpoint everyone is about to blame is healthy, approved, and has been sitting there, unused, for forty-five minutes.

Month 3. The hub from [Chapter 3](#az-hub-spoke) is live in UK South: Azure Firewall Premium, Bastion, an ExpressRoute circuit to Leeds with the VPN as backup, and the first two spokes, RoutePlan prod (`10.110.0.0/20`) and WareFlow prod (`10.111.0.0/20`). Madhuri Sule has also created a set of central **Private DNS zones** in the Connectivity subscription, ready for private endpoints, and linked them to the hub VNet.

Akhil Dhar's audit tracker still has a red line on it: *"Azure SQL reachable from the internet. Firewall rule 0.0.0.0 (allow Azure services) in place."* The auditor's pre-assessment is three months away.

### Monday, 08:15: Lalit's tidy change

Lalit Moorthy, the DBA, has done his homework. His change ticket reads:

1. Create a private endpoint for `aether-sql` in the RoutePlan spoke's `snet-pe` subnet.
2. Integrate it with the central `privatelink.database.windows.net` zone, so the A record is created automatically.
3. Test resolution.
4. Set **public network access** on the server to **Disabled** at 08:55, before the warehouse shift starts at 09:00.

At 08:15 the endpoint is created and gets `10.110.4.5`. The zone shows a new A record, `aether-sql → 10.110.4.5`. At 08:30 Lalit connects through Bastion to the management VM in the hub and runs `nslookup aether-sql.database.windows.net`. It answers `10.110.4.5`. Test passed. At 08:55 he flips public access to Disabled.

### Monday, 09:00: everything that talks to SQL stops

At 09:00 the RoutePlan API starts returning errors. The App Service log is full of SQL login failures: the server is rejecting connections because public network access is disabled. At 09:04 the WareFlow scale set's order-sync service fails the same way. At 09:10 the Leeds ERP's morning reconciliation job, which reads shipment totals from `aether-sql`, fails too. Payal Bakshi opens a major incident.

Lalit is confused, and he's right to be. The private endpoint is healthy. The connection state says **Approved**. The A record is there. His own test passed.

### Monday, 09:40: one name, three answers

Madhuri runs the same `nslookup` from three places.

| Where she asks from | Which DNS server answers | What it returns | Why |
|---|---|---|---|
| Hub management VM | Azure DNS `168.63.129.16`, from the hub VNet | `10.110.4.5` | The zone is linked to the hub |
| RoutePlan App Service console | Azure DNS `168.63.129.16`, from the RoutePlan spoke | A public IP | The zone is **not** linked to the RoutePlan spoke |
| WareFlow VM | Leeds domain controllers `172.16.1.10` and `.11` | A public IP | Custom DNS points at Leeds, which asks the internet |
| Leeds ERP server | Leeds DNS | A public IP | No conditional forwarder to Azure |

The private endpoint was never the problem. Until 08:55 every client had been reaching SQL over its public endpoint. The private endpoint sat there unused, invisible, because **nothing resolved to it** except the one VM Lalit tested from.

**The everyday analogy:** a company switchboard that gives callers a different number depending on where they ring from. Staff calling from inside the building get the direct extension; outside callers get reception. AetherCorp had installed the direct extension, but only the hub's phones had the internal directory. Everyone else was still put through to reception, and at 08:55 reception closed.

This is the question you'll be asked in every AZ-305 interview, in one form or another:

> **The scenario:** the Private DNS zone is linked to the hub. The spoke is peered to the hub. Why does a VM in the spoke still resolve the public IP? And what are the two ways to fix it?

The short answer is that **DNS doesn't follow peering**. Azure DNS answers from the point of view of the VNet the query came from, and the spoke isn't linked. The rest of this chapter is the long answer, and both fixes.

> **Mini-challenge:** Lalit's change ticket said "3. Test resolution." Rewrite that one step so it would have stopped the 08:55 change.

<details><summary>Answer</summary>

"3. From **every client location** (the RoutePlan App Service console, a WareFlow VM through run-command, the Leeds ERP server, the build agents), resolve `aether-sql.database.windows.net` and confirm it returns `10.110.4.5`. If any location returns a public IP, stop: do not disable public access." The fix isn't a better command; it's testing from where the clients are, with a written expected answer and a stop condition.

</details>

```mermaid
timeline
  title Month 3, Monday, the 9 a.m. outage
  08.15 : Private endpoint created, 10.110.4.5 : A record lands in the central zone, linked to the hub only
  08.30 : Lalit tests from the hub management VM : Resolves privately, test passes
  08.55 : Public network access set to Disabled
  09.00 : RoutePlan API fails : WareFlow order sync fails at 09.04
  09.10 : Leeds ERP reconciliation fails
  09.40 : Madhuri finds three different answers for one name
  10.05 : Zone linked to the RoutePlan spoke, RoutePlan recovers
  10.40 : 48-hour public access exception for WareFlow and Leeds, signed by Akhil
  Wednesday : DNS Private Resolver live, Leeds forwarders added
  Thursday 08.00 : Public access disabled again, nothing breaks
```

```mermaid
flowchart LR
  subgraph leeds["Leeds datacentre"]
    ERP["ERP server"]
    LDNS["Leeds DNS<br/>domain controllers"]
  end
  subgraph hub["Hub Virtual Network 10.100.0.0/22"]
    MGMT["Management VM<br/>resolves private"]
  end
  ZONE["Private DNS Zone<br/>privatelink.database.windows.net<br/>linked to hub only"]
  subgraph rp["Spoke RoutePlan prod 10.110.0.0/20"]
    APP["App Service<br/>VNet integration"]
    PE["Private Endpoint<br/>10.110.4.5"]
  end
  subgraph wf["Spoke WareFlow prod 10.111.0.0/20"]
    VMSS["Scale set<br/>DNS set to Leeds"]
  end
  SQL["Azure SQL aether-sql<br/>public access disabled"]
  ZONE -.->|"visible"| MGMT
  APP -.->|"resolves public IP, denied"| SQL
  VMSS -.->|"asks Leeds, resolves public IP"| LDNS
  ERP -.->|"resolves public IP, denied"| SQL
  PE --> SQL
```

## How Azure does it under the hood

### Three ways to make PaaS private, and why they're not the same thing

**In plain English:** Azure has three ways to reach a platform service privately. One locks the public door to your networks only, one builds you a private door to a single resource, and one lets you build a private door into your own service for other people.

**The everyday analogy:** a service endpoint is a staff-only entrance to a public building: you still walk up to the public building, but only people with your badge get in. A private endpoint is a private corridor from your office straight into one specific room of that building. A Private Link service is you building that corridor into your own shop, so your customers can walk in without using the street.

Before you fix DNS, be clear about which tool you're using. Azure has three features with "private" or "endpoint" in the name, and they solve different problems.

**Service endpoints** extend a subnet's identity to a PaaS service. You enable, say, `Microsoft.Sql` on a subnet, and traffic from that subnet to Azure SQL takes an optimised route over the Microsoft backbone, arriving with the subnet's identity. You then add a VNet rule on the SQL server: "allow this subnet". The service is still reached on its **public IP**, and the resource still has a public endpoint. Service endpoints are free and simple. But they don't work from on-premises, they don't give the resource a private IP, and on their own they don't stop a compromised VM exfiltrating data to *another* storage account. **Service endpoint policies** for storage narrow that down.

**Private endpoints** put a **network interface with a private IP from your subnet** in front of one specific resource and one sub-resource, such as `aether-sql`'s `sqlServer` or a storage account's `blob`. Traffic to that IP goes straight to that resource over the backbone. It works from peered VNets, from on-premises over ExpressRoute or VPN, and from anything that can route to the IP. It's mapped to one resource, so it can't be used to reach someone else's storage account. You pay per endpoint per hour and per GB processed. Check current pricing.

**Private Link service** is the other direction. *You* are the provider. You put your own service behind a **Standard Load Balancer**, create a Private Link service on it, and share its alias. A consumer, in another VNet or even another Microsoft Entra tenant, creates a private endpoint to your alias. Their traffic reaches you through NAT IPs that you choose, so **overlapping address spaces don't matter**. That's exactly what AetherCorp uses in month 6, when a large retail customer wants to call the RoutePlan API privately from its own Azure tenant without peering.

```mermaid
flowchart TB
  subgraph se["Service endpoint"]
    S1["Subnet with Microsoft.Sql enabled"] -->|"backbone, to public IP"| S2["Azure SQL public endpoint<br/>VNet rule allows subnet"]
  end
  subgraph pe["Private endpoint"]
    P1["Client in any routed network"] -->|"private IP 10.110.4.5"| P2["Private Endpoint NIC"]
    P2 --> P3["One Azure SQL server<br/>public access can be off"]
  end
  subgraph pls["Private Link service"]
    C1["Customer tenant<br/>Private Endpoint"] -->|"NAT IPs, overlap is fine"| C2["AetherCorp Private Link service"]
    C2 --> C3["Load Balancer<br/>RoutePlan API"]
  end
```

| | Service endpoint | Private endpoint | Private Link service |
|---|---|---|---|
| Who creates it | Consumer, per subnet | Consumer, per resource | Provider, per service |
| Destination IP | Service's public IP | Private IP in your subnet | Private IP in consumer's subnet |
| Reachable from on-premises | No | Yes, over ExpressRoute or VPN | Yes, from the consumer's network |
| Public endpoint still needed | Yes | No, it can be disabled | Not applicable |
| DNS changes needed | None | Yes, this whole chapter | Consumer side, for your custom name |
| Data-exfiltration protection | Partial, with service endpoint policies | Strong: mapped to one resource | Not applicable |
| Cost | Free | Per hour plus per GB | Per hour plus per GB on the consumer's endpoint |

> **AZ-305 exam tip:** "Access from on-premises over ExpressRoute", "must not traverse the public internet" or "disable public access" means **private endpoint**. "Simplest, no extra cost, from Azure VNets only" means **service endpoint**. "Expose our own service to customers in other tenants with overlapping IPs" means **Private Link service**.

**Worked example: AetherCorp's first five decisions**

| Resource | Who reaches it | Choice |
|---|---|---|
| `aether-sql` | RoutePlan, WareFlow, Leeds ERP | Private endpoint: Leeds needs it, and the audit wants public access off |
| WareFlow's log archive storage | One subnet in one spoke, no compliance driver | Service endpoint plus a VNet rule: free and no DNS work |
| Key Vault for RoutePlan | App Service in the spoke, plus build agents | Private endpoint, public access disabled |
| RoutePlan API for the retail customer | Another tenant with overlapping ranges | Private Link service on an internal Standard Load Balancer |
| Public tracking website | The internet | None of these: Front Door, in [Chapter 5](#az-load-balancing) |

> **Boundary check:** a private endpoint makes the **path** private; it doesn't authenticate anyone. Anything that can route to `10.110.4.5` can try to log in, which is why the NSG and identity still matter. And it's one-way: the resource can't use the endpoint to start connections into your network.

**Edge cases and exceptions:**

- **Turning on a service endpoint changes the source IP.** The service starts seeing the subnet's private address instead of the VM's public one, so an existing IP firewall rule that allowed the VM's public IP stops matching. Add the VNet rule before enabling the endpoint.
- **Your Private Link service sees NAT addresses.** Consumers' real IPs are replaced by your NAT IPs. If the RoutePlan API needs the caller's address for logging or rate limits, enable the TCP proxy protocol option on the Private Link service and make the backend understand it (check the current docs).

### Anatomy of a private endpoint

**In plain English:** a private endpoint is a network card with a private address, plugged into your subnet, whose other end is wired to one Azure resource.

When Lalit created the endpoint, Azure did four things:

1. **Created a NIC** in `snet-pe`, with a private IP (`10.110.4.5`). You can let Azure choose the IP or set a static one. Static IPs make firewall rules and DNS records easier to reason about.
2. **Created a connection** from that NIC to the target resource and sub-resource (the **group ID**, here `sqlServer`). Some resources need several endpoints: a storage account needs a separate one for each of `blob`, `file`, `queue`, `table`, `dfs` and `web` that you use. A Data Lake Storage account typically needs both `blob` and `dfs`.
3. **Asked for approval.** If the person creating the endpoint has rights on the target, it's auto-approved. Otherwise the connection waits as **Pending** until the resource owner approves it. That's how a customer's endpoint to your Private Link service works too.
4. **Injected a `/32` route** for `10.110.4.5` into the VNet and its peered VNets, with next hop type `InterfaceEndpoint`. That host route matters later, when we talk about firewalls.

```mermaid
stateDiagram-v2
  state "Pending approval" as Pending
  state "Approved, traffic flows" as Approved
  state "Rejected" as Rejected
  state "Disconnected, resource gone" as Disconnected
  [*] --> Pending: creator lacks rights on the target
  [*] --> Approved: creator has rights, auto-approved
  Pending --> Approved: resource owner approves
  Pending --> Rejected: resource owner rejects
  Approved --> Rejected: owner revokes later
  Approved --> Disconnected: target resource deleted
  Rejected --> [*]
  Disconnected --> [*]: delete the endpoint
```

None of those four steps touch DNS by default. DNS is the fifth step, and you have to ask for it.

**Worked example:** the data team asks for "a private endpoint for the analytics lake". The account is a Data Lake Storage account. Their Spark jobs use the `dfs` endpoint, but their Power BI gateway reads through `blob`. With only a `dfs` endpoint, the Spark jobs work and the gateway resolves `blob` publicly, which fails the moment public access is disabled. They need two endpoints, two zone groups and two records, in two different zones.

> **Boundary check:** an endpoint is bound to one resource and one sub-resource. It won't follow the resource if it moves, it won't cover a sub-resource you didn't ask for, and it doesn't replace the resource's own access controls.

**Edge cases and exceptions:**

- **Recreated endpoints get new IPs.** If the endpoint is deleted and recreated with a dynamic IP, any firewall rule or hand-made record pinned to the old IP goes stale. Use static IPs, or zone groups and FQDN-based rules.
- **Pending looks like an outage.** A connection waiting for approval passes no traffic and gives no error beyond a timeout. Check the connection state before debugging DNS.
- **The target is deleted.** The endpoint goes Disconnected but stays, and so does its record. Delete the endpoint too, or a later resource with the same name resolves to a dead IP.

### The privatelink CNAME chain

**In plain English:** when a resource gets a private endpoint, Azure adds a detour into its public name. Outsiders follow the detour back to the public address; insiders with the right private zone stop at the private one.

**The everyday analogy:** a forwarding sign on a shop door: "Now trading at Unit 4, round the back." Members of the public follow it round to the same old till. Staff carry a key card that opens a side door the sign also points to. Everyone reads the same sign; what happens next depends on what you carry.

Here's what happens when a laptop on the public internet resolves the name *after* the private endpoint exists. Azure changed the public DNS chain the moment the endpoint was created: it inserted a `privatelink` hop.

```mermaid
sequenceDiagram
  participant L as Laptop on the internet
  participant R as Public recursive resolver
  participant AZ as Azure public DNS
  L->>R: aether-sql.database.windows.net
  R->>AZ: aether-sql.database.windows.net
  AZ-->>R: CNAME aether-sql.privatelink.database.windows.net
  R->>AZ: aether-sql.privatelink.database.windows.net
  AZ-->>R: CNAME to a regional SQL gateway name
  R->>AZ: regional gateway name
  AZ-->>R: A record, public IP
  R-->>L: public IP
  Note over L,AZ: The public zone never holds the private IP. Outsiders still get the public answer.
```

Now the same query from somewhere that can see a Private DNS zone called `privatelink.database.windows.net`. Azure DNS follows the first CNAME, notices that it is authoritative *privately* for `privatelink.database.windows.net` in this context, looks up `aether-sql` there, and returns the A record `10.110.4.5`. The chain stops there and never reaches the public gateway name.

> **Aha!** The client always asks for the *public* name. Connection strings, TLS certificates and SDKs all keep using `aether-sql.database.windows.net`. You never put `privatelink` in a connection string. The certificate isn't issued for the `privatelink` name, and doing so breaks the split-horizon design for anyone outside.

> **Watch out!** Never create a Private DNS zone called `database.windows.net` or `blob.core.windows.net`. That zone would claim *every* SQL server or storage account in the world for any VNet linked to it, and every name you haven't added would return NXDOMAIN. That includes your partners' resources and Microsoft's own endpoints. Always use the `privatelink.` zone names that Microsoft documents.

#### Edge case: the partner's storage account that vanished

The same trap has a quieter cousin. AetherCorp's VNets resolve through a hub linked to `privatelink.blob.core.windows.net`. A carrier partner, in its own tenant, adds a private endpoint to **its** storage account. Now the public chain for `carrierdocs.blob.core.windows.net` CNAMEs to `carrierdocs.privatelink.blob.core.windows.net`. Azure DNS in the hub sees a linked zone with that name, looks for `carrierdocs` in it, finds nothing and returns NXDOMAIN. WareFlow's nightly download from the partner breaks, though nothing changed on AetherCorp's side. The fixes: the private DNS zone link's **fallback to internet** setting, which resolves publicly when the private zone has no record (check the current docs for availability), or a specific record or forwarding rule for that partner name.

> **Mini-challenge:** Bhuvan asks why AetherCorp can't simply add a wildcard `*` record to `privatelink.blob.core.windows.net` pointing at the public blob gateway, to fix the partner problem for every account at once. What goes wrong?

<details><summary>Answer</summary>

A wildcard answers for **every** name without its own record, including AetherCorp's own accounts whose endpoint records haven't been created yet, or were deleted by mistake. Those would silently resolve to a public IP and fail once public access is off, hiding the real fault (a missing zone group). The scoped, documented answer is the link's fallback-to-internet behaviour, or explicit records for the few partner names you depend on.

</details>

The common zones AetherCorp creates centrally:

| Service and sub-resource | Private DNS zone |
|---|---|
| Azure SQL Database, `sqlServer` | `privatelink.database.windows.net` |
| Storage, `blob` | `privatelink.blob.core.windows.net` |
| Storage, `file` | `privatelink.file.core.windows.net` |
| Storage, `dfs` (Data Lake) | `privatelink.dfs.core.windows.net` |
| Key Vault, `vault` | `privatelink.vaultcore.azure.net` |
| App Service and Functions, `sites` | `privatelink.azurewebsites.net` |
| Container Registry, `registry` | `privatelink.azurecr.io`, plus regional data endpoints |
| Service Bus and Event Hubs, `namespace` | `privatelink.servicebus.windows.net` |
| Azure OpenAI and Foundry | `privatelink.openai.azure.com`, `privatelink.cognitiveservices.azure.com` and `privatelink.services.ai.azure.com` |
| AKS private cluster API server | `privatelink.<region>.azmk8s.io` (`<region>` is a placeholder) |

Some services need several zones, and Azure Monitor Private Link Scope touches a whole set of them with effects across the VNet. Always check the current "Azure private endpoint DNS zone values" page before you create a zone. It's long, and it changes.

> 🔗 **Workload deep dive:** the application-side reasons for getting data stores off the internet are in the Services track's [Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet). For AI workloads, the Azure AI Playbook's [network: private by default](#azure-production/h-network-private-by-default) applies the same pattern to Foundry and Azure OpenAI.

### Private DNS zones, VNet links and 168.63.129.16

**In plain English:** Azure's built-in DNS gives each VNet its own view of private names. A "link" adds a private zone to one VNet's view. Peering two VNets doesn't merge their views.

**The everyday analogy:** every office floor has its own copy of the internal phone directory. Linking a zone adds a page to one floor's copy. A corridor between two floors (peering) lets people walk across, but doesn't photocopy the page. Where the analogy breaks: a floor can "borrow" another's directory by phoning someone on that floor and asking them to look it up, which is exactly what a central resolver does.

Every VNet that uses Azure-provided DNS sends queries to `168.63.129.16`, the platform's virtual IP. Behind that address is Azure's recursive resolver, and it answers from a **per-VNet point of view**:

1. If a Private DNS zone that matches the name is **linked to the VNet the query came from**, answer from that zone.
2. Otherwise, resolve the name publicly.

A **virtual network link** is the only thing that makes a Private DNS zone visible to a VNet. Links are per zone, per VNet. They have an optional **auto-registration** flag, which registers VMs' own hostnames and is meant for your own VM zones, not for `privatelink` zones. A zone can be linked to many VNets, up to a per-zone limit in the hundreds or low thousands (check current limits). A VNet can be linked to many zones.

The crucial consequence: **peering shares routes, not DNS**. The RoutePlan spoke is peered to the hub, so it can *route* to `10.110.4.5`. But when the App Service in the spoke asks `168.63.129.16`, the question is asked *from the spoke*, and no `privatelink.database.windows.net` zone is linked to the spoke. So Azure DNS resolves publicly and returns the public IP.

```mermaid
sequenceDiagram
  participant APP as App Service in RoutePlan spoke
  participant AZDNS as Azure DNS 168.63.129.16
  participant ZONE as Private DNS Zone linked to hub only
  participant PUB as Azure public DNS
  APP->>AZDNS: aether-sql.database.windows.net, asked from the spoke
  AZDNS->>PUB: no matching zone linked to this VNet, resolve publicly
  PUB-->>AZDNS: CNAME privatelink name, then public IP
  AZDNS-->>APP: public IP
  APP->>APP: connects to public endpoint, denied
  Note over AZDNS,ZONE: The zone exists and holds 10.110.4.5, but it is never consulted for this VNet
```

That's the "why". Now the two fixes, with their trade-offs.

> **Boundary check:** a link only changes answers for queries that reach `168.63.129.16` **from that VNet**. It does nothing for clients using custom DNS servers, and nothing for anything outside Azure. Linking is also all or nothing per zone name: you can't link two zones with the same name to one VNet.

### Fix 1: link the zone to every spoke

The quickest fix, and the one Madhuri applies at 10:05, is to add a VNet link from `privatelink.database.windows.net` to the RoutePlan spoke. Queries from the spoke to `168.63.129.16` now see the zone. Within a minute or so, and once the App Service's DNS cache expires, RoutePlan resolves `10.110.4.5` and recovers.

It works when:

- the spoke uses **Azure-provided DNS**, not custom DNS servers;
- you have a way to keep the links complete, because every new spoke needs a link to every `privatelink` zone. With 30 zones and 40 spokes, that's 1,200 links, and the per-zone link limit eventually becomes a design constraint.

It does **nothing** for:

- a spoke whose DNS servers are custom, like WareFlow pointing at the Leeds domain controllers. Those VMs never ask `168.63.129.16` directly, so a link on their VNet is never consulted;
- Leeds, which isn't a VNet at all.

That's exactly what Madhuri finds at 10:15. She links the zone to the WareFlow spoke too, and nothing changes. WareFlow's VMs ask the Leeds DCs, and the Leeds DCs ask the internet.

> **Boundary check:** Fix 1 is a good emergency fix and a poor operating model. Each new spoke silently depends on someone remembering every zone, and with 30 zones the forgotten one is always the service nobody has used yet.

### Fix 2: centralise resolution in the hub

**In plain English:** instead of giving every VNet its own copy of the directory, you make everyone ask one place that already has it.

**The everyday analogy:** a hotel where guests don't each get a city guide; they ring the concierge, who has the only up-to-date one. Where the analogy breaks: if the concierge desk closes, nobody can find anything, which is why AetherCorp runs two.

The durable fix is to make **every** client in Azure ask a resolver that lives in the hub, so every query is answered *from the hub's point of view*, where the zones are linked. There are three ways to put a resolver in the hub:

| Central resolver | How spokes use it | Notes |
|---|---|---|
| **Azure DNS Private Resolver**, inbound endpoint | Spoke VNets' DNS servers set to the inbound endpoint IP, for example `10.100.1.4` | Managed, zone-redundant where supported, no VMs to patch. The default choice. |
| **Azure Firewall DNS proxy** | Spoke DNS set to the firewall's private IP. The firewall forwards to Azure DNS or to custom servers. | Also makes FQDN network rules consistent. The firewall becomes part of your DNS path, so size and monitor it. |
| **DNS server VMs** in the hub, such as domain controllers | Spoke DNS set to the VMs. The VMs forward to `168.63.129.16`. | Works, and is common where AD-integrated DNS already exists. You patch, scale and make them highly available yourself. |

Any of the three works for Azure clients, because the query to `168.63.129.16` finally comes *from the hub VNet*, which is linked. AetherCorp chooses **DNS Private Resolver**, with the firewall's DNS proxy forwarding to it, so FQDN rules and clients agree. Its reasons: no VMs, it scales without anyone's help, and it also solves the Leeds half of the problem, as you'll see next.

```mermaid
sequenceDiagram
  participant VM as WareFlow VM in spoke
  participant IN as DNS Private Resolver inbound endpoint 10.100.1.4
  participant AZDNS as Azure DNS 168.63.129.16 in hub context
  participant ZONE as Private DNS Zone linked to hub
  VM->>IN: aether-sql.database.windows.net
  IN->>AZDNS: query arrives from the hub VNet
  AZDNS->>AZDNS: public chain gives CNAME aether-sql.privatelink.database.windows.net
  AZDNS->>ZONE: privatelink zone is linked to the hub
  ZONE-->>AZDNS: A 10.110.4.5
  AZDNS-->>IN: 10.110.4.5
  IN-->>VM: 10.110.4.5
  VM->>VM: connects privately through the peering
  Note over VM,IN: At AetherCorp the firewall DNS proxy sits between the VM and the resolver, omitted here
```

How the two fixes compare:

| | Fix 1: link every spoke | Fix 2: central resolver in the hub |
|---|---|---|
| Works for spokes using Azure-provided DNS | Yes | Yes, once spokes point at the resolver |
| Works for spokes with custom DNS | No | Yes. The custom DNS forwards to the resolver, or is replaced by it. |
| Works for on-premises | No | Yes, through conditional forwarders to the inbound endpoint |
| Number of links to manage | Zones times spokes | Zones times hubs |
| New spoke onboarding | Must add a link to every zone | Set the spoke's DNS server to the resolver IP |
| Blast radius of a mistake | One spoke | All spokes, so make the resolver highly available and monitored |
| Typical use | Small estates, or an emergency fix | Enterprise standard, and the ALZ reference design |

> **Aha!** The resolver's VNet is the only VNet that must be linked to the zones. Every other VNet borrows the hub's point of view by sending its questions there. "Link to the hub" is right, as long as every client asks the hub.

> **Watch out!** After you change a VNet's DNS servers, existing VMs don't notice until they renew their DHCP lease or reboot. App Service and other platform services pick up the change on their own schedule. Plan the switch as a change with a restart, not as a setting.

**Worked example:** on the Wednesday, Madhuri switches the WareFlow spoke's DNS servers from the Leeds DCs to the firewall's DNS proxy at `10.100.0.4` (illustrative). The 6 scale-set instances are rolled two at a time, so the DHCP change lands without an outage. On each, `nslookup aether-sql.database.windows.net` now returns `10.110.4.5`, and `dc01.corp.aethercorp.internal` still resolves, through the forwarding ruleset to Leeds. One setting changed; both kinds of name work.

> **Boundary check:** central resolution concentrates risk. If the firewall's DNS proxy or the resolver is unhealthy, every spoke loses **all** name resolution, not just private names. Monitor DNS query failures at the firewall and the resolver, and deploy them in more than one zone and region.

**Edge cases and exceptions:**

- **App Service VNet integration.** App Service uses the integrated VNet's DNS servers, but only once the app restarts, and some settings can override them. Check the app's effective DNS settings after the change.
- **The firewall's DNS proxy must be on first.** Pointing spokes at the firewall before its DNS proxy is enabled sends queries to an address that drops them.

> **Mini-challenge:** After Fix 2, Bhuvan Kini's team creates a new spoke for a proof of concept. It's peered to the hub, but nobody sets its DNS servers. A private endpoint for a Key Vault lives in that spoke, and its A record is in the central `privatelink.vaultcore.azure.net` zone. From a VM in the new spoke, the vault name resolves to the public IP. Why, and what stops this happening again?

<details><summary>Answer</summary>

The new spoke still uses Azure-provided DNS, so its queries go to `168.63.129.16` *from the new spoke*, where no `privatelink.vaultcore.azure.net` zone is linked. Fix the spoke by setting its DNS servers to the hub DNS address, the firewall's DNS proxy in front of the resolver, and restarting the VMs. Prevent it with a guardrail: spokes are vended by the platform pipeline with the DNS servers set, and an Azure Policy audits or denies VNets in landing zones whose `dhcpOptions.dnsServers` isn't the hub DNS address. It wasn't Bhuvan's fault. The platform let him skip a step it should have done for him.

</details>

### Azure DNS Private Resolver: inbound, outbound and forwarding rulesets

**In plain English:** DNS Private Resolver is a managed DNS server in your hub. One side answers questions from spokes and Leeds using Azure's private view; the other side sends questions about Leeds names back to Leeds.

DNS Private Resolver is a managed service that you deploy into a VNet, normally the hub. It has two kinds of endpoint, and they solve opposite problems. Think of it as an embassy with two doors: one where foreigners come in to ask questions about the country (inbound), and one where the embassy sends its own questions abroad (outbound).

**Inbound endpoints** receive DNS queries from outside the VNet's Azure DNS context. That includes spokes pointed at it, Leeds through conditional forwarders, and anything else that can route to the endpoint's private IP. The inbound endpoint answers as if the query originated in the resolver's VNet: linked Private DNS zones first, then public DNS, and then the forwarding rulesets linked to that VNet.

**Outbound endpoints** send queries *out* to DNS servers you name. They're driven by **DNS forwarding rulesets**. A ruleset is a list of rules, each mapping a domain (with a trailing dot, such as `corp.aethercorp.internal.`) to up to six target DNS servers. You **link a ruleset to VNets**. Any VNet linked to the ruleset that uses Azure-provided DNS has matching queries forwarded through the outbound endpoint to the targets.

The published limits, which are worth knowing for design reviews (check the current limits page before relying on them):

| Limit | Value |
|---|---|
| Inbound endpoints per resolver | 5 |
| Outbound endpoints per resolver | 5 |
| Forwarding rulesets per outbound endpoint | 2 |
| Rules per ruleset | 1,000 |
| VNet links per ruleset | 500 |
| Target DNS servers per rule | 6 |
| Resolvers per subscription | 15 |
| Queries per second per endpoint | About 10,000 |
| Endpoint subnet size | Between `/28` and `/24`, **dedicated** to the resolver |

> **Watch out!** Inbound and outbound endpoints each need their **own dedicated subnet**, and nothing else can share it. AetherCorp's hub `/22` reserves `10.100.1.0/28` for inbound and `10.100.1.16/28` for outbound, both in the IP plan from [Chapter 3](#az-hub-spoke). Retrofitting resolver subnets into a full hub is a painful week.

**Worked example: will one inbound endpoint cope?** With illustrative numbers: 400 Azure VMs averaging 5 uncached lookups a second each, plus Leeds forwarding 800 a second at its busiest, gives about 2,800 queries a second. That's well within the published figure of about 10,000 per endpoint, before counting the firewall DNS proxy's cache, which absorbs most repeats. AetherCorp still runs a second resolver in UK West, for resilience rather than capacity.

> **Boundary check:** the resolver answers and forwards; it isn't a full DNS server. You can't host your own zones on it (use Private DNS zones), and forwarding rules apply only to queries resolved in a VNet linked to the ruleset.

**Edge cases and exceptions:**

- **NSGs on the endpoint subnets.** If you put an NSG on the inbound subnet, it must allow UDP and TCP 53 from Leeds and the firewall, or forwarded queries time out.
- **Dynamic inbound IPs.** Leeds forwarders point at an IP. Make the inbound endpoint's address static, as this chapter's Bicep does, so a redeploy doesn't break Leeds.

Put together, AetherCorp's hybrid DNS design looks like this:

```mermaid
flowchart LR
  subgraph leeds["Leeds datacentre"]
    DC["Domain controllers<br/>corp.aethercorp.internal"]
  end
  subgraph conn["Connectivity subscription"]
    subgraph hub["Hub Virtual Network"]
      IN["DNS Private Resolver<br/>inbound 10.100.1.4"]
      OUT["DNS Private Resolver<br/>outbound endpoint"]
      FW["Azure Firewall<br/>DNS proxy"]
    end
    ZONES["Private DNS Zone set<br/>privatelink zones, linked to hub"]
    RS["Forwarding ruleset<br/>corp.aethercorp.internal to Leeds"]
  end
  SPOKE["Spoke Virtual Networks<br/>DNS server is the firewall"]
  SPOKE -->|"all queries"| FW
  FW -->|"forwards"| IN
  IN -.->|"hub context"| ZONES
  DC -->|"conditional forwarders over ExpressRoute"| IN
  RS -.->|"linked to hub"| OUT
  OUT -->|"corp names"| DC
```

### On-premises to Azure: conditional forwarders

**In plain English:** a conditional forwarder is a rule on Leeds's DNS servers: "questions about these names, send to Azure".

**The everyday analogy:** a company post room with a rule: "anything addressed to the Azure office goes in the Azure bag", regardless of what's inside. The post room doesn't need to know every person in the Azure office; it just needs the right bag.

Leeds runs Active Directory-integrated DNS on its domain controllers. To make Leeds resolve private endpoints, Madhuri's counterpart in the Leeds infrastructure team adds **conditional forwarders** on the DCs. Each one says "for this domain, ask `10.100.1.4`", the inbound endpoint, which Leeds reaches over ExpressRoute private peering.

The question is *which* domain to forward. Microsoft's DNS integration guidance recommends forwarding the **public service zone**, such as `database.windows.net`, `blob.core.windows.net` or `vaultcore.azure.net`, rather than the `privatelink.` zone. Here's why. The client asks for `aether-sql.database.windows.net`. If Leeds forwards only `privatelink.database.windows.net`, the first query goes to the internet and only the CNAME hop comes to Azure. That works only if the Leeds DNS server chases the CNAME itself and applies the forwarder to the second name. Many servers do, but it's behaviour you're relying on rather than design. Forwarding the public zone sends the whole chain to Azure, which resolves it consistently: private where you have an endpoint, public where you don't. Check the current Microsoft table for each service's recommended forwarder zone.

```mermaid
sequenceDiagram
  participant ERP as Leeds ERP server
  participant DC as Leeds domain controller
  participant IN as Resolver inbound endpoint 10.100.1.4
  participant AZDNS as Azure DNS in hub context
  participant ZONE as privatelink.database.windows.net
  ERP->>DC: aether-sql.database.windows.net
  DC->>DC: conditional forwarder matches database.windows.net
  DC->>IN: forward over ExpressRoute private peering
  IN->>AZDNS: resolve from the hub VNet
  AZDNS->>ZONE: follow CNAME into the linked privatelink zone
  ZONE-->>AZDNS: A 10.110.4.5
  AZDNS-->>IN: 10.110.4.5
  IN-->>DC: 10.110.4.5
  DC-->>ERP: 10.110.4.5
  ERP->>ERP: connects to 10.110.4.5 over ExpressRoute
```

Three details make or break it:

1. **The route back.** Leeds must be able to route to `10.110.4.5`, and the ExpressRoute path must permit it. AetherCorp's firewall rules from [Chapter 3](#az-hub-spoke) must allow Leeds to reach the private endpoint subnet on 1433. DNS working while the TCP connect times out is the classic "next" ticket.
2. **Resilience of the forwarder.** If the inbound endpoint is unreachable, Leeds can't resolve *any* forwarded zone, including names for resources without endpoints. AetherCorp's design deploys a second resolver in the UK West hub. Leeds conditional forwarders list both inbound IPs, and Payal adds "resolver unreachable" to the ExpressRoute failover drill.
3. **No loops.** Never link a ruleset that forwards `database.windows.net`, or a wildcard `.`, to Leeds into the hub VNet when Leeds forwards that same zone back to the hub. The query will bounce between them until it times out.

**Worked example:** the Leeds infrastructure team adds the forwarder on Wednesday afternoon. On a domain controller it's one command (shape only; check your Windows Server version):

```powershell
# Forward the public service zone, not the privatelink zone, to both hub inbound endpoints
Add-DnsServerConditionalForwarderZone -Name "database.windows.net" `
  -MasterServers 10.100.1.4, $ukWestInboundIp -ReplicationScope "Forest"
```

Replicating to the forest means every DC in Leeds gets it, so the ERP server's answer doesn't depend on which DC it happens to ask. At 16:20 the ERP server resolves `10.110.4.5`; at 16:25 the reconciliation job, re-run by hand, succeeds over ExpressRoute.

> **Boundary check:** forwarding `database.windows.net` sends **every** Azure SQL lookup from Leeds to Azure, including public servers belonging to partners. That's fine while ExpressRoute and the resolver are up, and an outage of both hubs' resolvers stops Leeds resolving any of them. That's the reason for two inbound endpoints in two regions.

**Edge cases and exceptions:**

- **Partner resources with their own private endpoints** can come back NXDOMAIN, just as in Azure; the fallback-to-internet setting on the hub's zone link covers Leeds too, because Leeds sees the hub's view.
- **Negative caching.** A Leeds DNS server that cached "not found" or a public answer before the forwarder existed keeps serving it until the cache expires. Clear the server cache after adding forwarders.
- **Forwarders on the wrong servers.** Branch offices that use their own DNS, or laptops on a VPN with split DNS, need the same forwarders or they resolve publicly.

### Azure to on-premises: the outbound endpoint and rulesets

**In plain English:** this is the reverse direction: Azure machines asking about Leeds names, and the resolver passing those questions to the Leeds DNS servers.

The other half is Azure VMs resolving Leeds names, such as WareFlow's domain-joined servers finding `dc01.corp.aethercorp.internal`. Before month 3, that's why WareFlow's VNet pointed straight at the Leeds DCs. Every query, including the private endpoint names, went to Leeds.

With the resolver, it's cleaner. A forwarding ruleset contains one rule, `corp.aethercorp.internal.` to `172.16.1.10:53` and `172.16.1.11:53`. The ruleset is linked to the hub VNet. Spokes send everything to the hub, through the firewall's DNS proxy and then the inbound endpoint. The hub's Azure DNS context applies the ruleset: corp names go out through the outbound endpoint to Leeds, `privatelink` names come from the linked zones, and everything else resolves publicly.

```mermaid
sequenceDiagram
  participant VM as WareFlow VM
  participant FW as Azure Firewall DNS proxy
  participant IN as Resolver inbound endpoint
  participant RS as Ruleset linked to hub
  participant OUT as Resolver outbound endpoint
  participant DC as Leeds domain controller
  VM->>FW: dc01.corp.aethercorp.internal
  FW->>IN: forward
  IN->>RS: hub context, rule matches corp.aethercorp.internal
  RS->>OUT: send via outbound endpoint
  OUT->>DC: query over ExpressRoute
  DC-->>OUT: A 172.16.1.10
  OUT-->>IN: answer
  IN-->>FW: answer
  FW-->>VM: 172.16.1.10
```

> **Aha!** You can link a ruleset either to the hub only, with spokes pointing at the hub, or directly to each spoke that still uses Azure-provided DNS. The second option is "Fix 1" again, for forwarding rules instead of zones. Pick one model per estate and write it down. Mixed models are where 2 a.m. incidents come from.

> **Boundary check:** a forwarding rule sends questions; it can't make Leeds answer. If the Leeds DCs are down or ExpressRoute is cut, corp names fail in Azure too. Keep anything Azure workloads need during a Leeds outage (for example, their own service names) in Azure-hosted zones, not in `corp.aethercorp.internal`.

> **Mini-challenge:** To "make Leeds names work everywhere", someone adds a ruleset rule for `.` (every name) pointing at the Leeds DCs, linked to the hub. What breaks first?

<details><summary>Answer</summary>

Private endpoint resolution, everywhere. Every query from the hub context, including `aether-sql.database.windows.net`, is now sent to Leeds, which forwards `database.windows.net` back to the hub's inbound endpoint: a loop that times out. Even without the loop, Leeds would answer from the public internet and miss the private zones. Forward only the domains Leeds owns, such as `corp.aethercorp.internal.`.

</details>

### Centralised zones, and Azure Policy to fill them

**In plain English:** the central zones are only useful if every endpoint's record ends up in them. Policy makes that automatic and blocks the shortcuts that create stray copies.

**The everyday analogy:** a city's land registry. A house only legally exists once it's in the central register; a builder who keeps their own notebook of addresses helps nobody looking for the house. Policy is the rule that every new house is registered centrally, by the council, whether or not the builder remembers.

Fix 2 only works if every private endpoint's A record lands in the **central** zone, and nowhere else. Two things go wrong without guardrails:

- **Zone sprawl.** The portal's "integrate with private DNS zone" option defaults to creating a *new* `privatelink.database.windows.net` zone in the workload's resource group. Now there are two zones with the same name. The spoke-local one is linked nowhere useful, and the central one has no record.
- **Stale or missing records.** Someone creates an endpoint with DNS integration off, or adds an A record by hand. The endpoint is later recreated with a new IP, and the hand-made record still points at the old one.

The Azure Landing Zones reference design solves both with policy, and AetherCorp adopts it from [Chapter 2](#az-governance-policy):

1. **Deny** the creation of Private DNS zones whose names start with `privatelink.` anywhere except the Connectivity subscription.
2. **DeployIfNotExists** on every private endpoint, by service and group ID. If the endpoint has no **private DNS zone group** pointing at the central zone, deploy one. A zone group is a child resource of the endpoint that tells Azure to manage the A record in the named zone: create it with the endpoint and delete it with the endpoint.
3. **Remediation tasks** to apply the DINE policy to endpoints that existed before the assignment.

```mermaid
flowchart LR
  DEV["Workload team creates<br/>Private Endpoint in spoke"] --> ARM["Resource Manager<br/>endpoint created"]
  ARM --> POL["Azure Policy<br/>deployIfNotExists"]
  POL -->|"managed identity deploys"| ZG["Private DNS zone group<br/>on the endpoint"]
  ZG -->|"writes A record"| ZONE["Central Private DNS Zone<br/>Connectivity subscription"]
  DENY["Azure Policy deny"] -.->|"blocks privatelink zones in spokes"| DEV
  ZONE -.->|"linked to hub"| HUB["Hub Virtual Network<br/>with DNS Private Resolver"]
```

Two subtleties the exam and real life both test:

- **DINE runs after the resource provider succeeds.** Azure Policy evaluates `deployIfNotExists` only after the private endpoint has been created, and the deployment then takes its own time. There's a window, usually seconds to minutes, when the endpoint exists without a DNS record. Deploy-then-immediately-test pipelines should wait for the zone group, or create the zone group explicitly in IaC. The policy then finds it compliant and does nothing.
- **The policy's identity needs rights on the zones.** The DINE assignment's managed identity must hold a role that can write zone groups on the endpoint and records in the central zones, typically **Network Contributor** or **Private DNS Zone Contributor** on the zones' resource group. A missing role assignment is the most common reason "the policy did nothing".

ALZ ships built-in and custom definitions for this pattern across dozens of services. Check the current ALZ library rather than writing your own for each service.

**Worked example:** in month 5, before the deny policy is assigned to a newly vended subscription, a developer creates a Key Vault endpoint in the portal and leaves "integrate with private DNS zone" on its default. The portal creates a new `privatelink.vaultcore.azure.net` zone in the workload's resource group, links it to the spoke and puts the record there. The DINE policy sees a zone group and is satisfied. Resolution through the hub returns the public IP, because the central zone has no record. The cleanup: delete the stray zone and its link, replace the zone group so it points at the central zone, and assign the deny policy to the new subscription in the vending pipeline.

> **Boundary check:** DINE checks that **a** zone group exists, not that it points at the **right** zone, unless its existence condition says so. Add the zone ID to the existence condition, or pair the DINE with an audit for zone groups pointing outside the Connectivity subscription.

**Edge cases and exceptions:**

- **Endpoints for the same resource in two regions.** Both register in one central zone with the same record name and overwrite each other. Use one endpoint per resource per DNS scope, as "When NOT to use it" says.
- **Services with several zones.** Some sub-resources need records in more than one zone. A DINE per zone name, or a policy that writes several zone configs, is needed; check the ALZ definitions for that service.

### Private endpoint network policies: NSGs and UDRs

**In plain English:** by default, a private endpoint ignores the subnet's firewall rules and route table. A subnet setting switches them on, so you can control who reaches the endpoint and force traffic through the firewall.

For years, NSGs and UDRs didn't apply to private endpoints at all. Now they can, controlled per subnet by the `privateEndpointNetworkPolicies` property:

| Value | Effect |
|---|---|
| `Disabled` (default) | Neither NSGs nor UDRs apply to private endpoints in the subnet |
| `NetworkSecurityGroupEnabled` | NSGs apply; UDR behaviour unchanged |
| `RouteTableEnabled` | UDRs can override private endpoint routes; NSGs don't apply |
| `Enabled` | Both apply |

AetherCorp sets `Enabled` on every `snet-pe` subnet, so the NSG can restrict who reaches the SQL endpoint on 1433, for example only the RoutePlan app subnet, the WareFlow subnet and Leeds through the firewall.

The routing subtlety catches almost everyone. A private endpoint injects a **`/32` route** for its IP into its VNet and peered VNets. A `/32` is the most specific route possible, so it beats your `0.0.0.0/0` UDR on longest-prefix match. To force traffic to a private endpoint through the firewall, enable the route-table policy on the endpoint's subnet and add a UDR whose prefix is **at least as broad as the endpoint VNet's address prefix**, for example `10.110.0.0/20` to the firewall, in the client's route table. **A `0.0.0.0/0` route does not override the `/32`.**

> **Watch out!** When you route private endpoint traffic through Azure Firewall, make the return path symmetric too. Microsoft's guidance is to have the firewall **SNAT** traffic destined for private endpoints. Application rules SNAT by default; network rules to private ranges don't, unless you configure it. Check the current docs for the recommended setting before you rely on either.

**The everyday analogy:** the `/32` route is a satnav that knows one exact house number. Your "everything goes via the checkpoint" rule (`0.0.0.0/0`) is a vague instruction like "head south". The satnav's exact address always wins. To beat it, your rule has to be about that whole street (the VNet prefix), and the street must have agreed to obey local signs (route-table network policies).

**Worked example:** RoutePlan's route table sends `0.0.0.0/0` to the firewall. Traffic to `10.110.4.5` in the same VNet still goes direct, because the `/32` wins. Madhuri enables `RouteTableEnabled` (as part of `Enabled`) on `snet-pe` and adds `10.110.0.0/20 → firewall` to the client subnets' route table. Now the endpoint's route is overridden by the broader route, traffic crosses the firewall, the firewall SNATs it, and the firewall log shows every connection to SQL by source.

> **Boundary check:** forcing endpoint traffic through the firewall adds latency, firewall cost and SNAT port use to every database call. Do it when you need inspection or central logging; an NSG on the endpoint subnet is enough when you only need to restrict sources.

**Edge cases and exceptions:**

- **The route covers the client's own subnet too.** A `10.110.0.0/20` route on a subnet inside that range also sends intra-VNet traffic to the firewall. Scope route tables to the subnets that should be inspected, and check the firewall allows that traffic.
- **NSGs need the right source.** After SNAT, the endpoint sees the firewall's address, not the client's. NSG rules on `snet-pe` must allow the firewall subnet.

### Disabling public network access, the right way round

**The everyday analogy:** you don't close the old road until the new bridge is open and you've watched the traffic actually use it. Closing first and building later is how villages get cut off.

Lalit did the right thing in the wrong order. The safe sequence for every PaaS resource is:

1. **DNS first.** Central zones exist and are linked to the hub. Every spoke points at the hub resolver. Leeds forwards the service zone to the inbound endpoint.
2. **Endpoint second**, with a zone group, created by IaC or caught by policy.
3. **Prove it from every client location**, meaning each spoke, Leeds, and any build agents and admin workstations. Use the diagnostics later in this chapter. A green test from the hub proves nothing about the spokes.
4. **Watch traffic shift.** Many services show connections by source in their logs or metrics. When public connections drop to zero, the private path is carrying everything.
5. **Then disable public network access** (`publicNetworkAccess: Disabled`), and add an Azure Policy that denies re-enabling it, with an exemption process for real exceptions.

A few service-specific notes, all worth checking against current docs:

- **Azure SQL**: with public access disabled, the server's firewall rules, including "allow Azure services", no longer apply.
- **Storage**: `publicNetworkAccess` and `networkAcls.defaultAction` interact. "Trusted Microsoft services" exceptions let some Azure services reach the account through the public endpoint even when it's otherwise locked down. Understand what they cover before you tick them.
- **Key Vault**: the same pattern applies, plus the trusted-services exception.
- **Network Security Perimeter** is a newer way to group PaaS resources behind a logical boundary, for PaaS-to-PaaS traffic that private endpoints don't cover well. Check its current GA status and supported services before designing around it.

**Worked example:** on the second attempt, Lalit watches the SQL audit logs for a week before Thursday. On Monday they show connections arriving from the public endpoint from three sources; by Wednesday, from one: a build agent in a hosted pool with no VNet. He moves that pipeline to the self-hosted agents in the spoke, waits a day of zero public connections, and disables public access at 08:00 Thursday. Nothing breaks, because nothing was still using the road he closed.

> **Boundary check:** disabling public access stops connections to the public endpoint, not every path to the data. Trusted-service exceptions, other private endpoints to the same resource from other VNets, and control-plane operations (export, backup to a storage account) still need their own review.

**Edge cases and exceptions:**

- **Tools that run outside your network.** Hosted build agents, a SaaS reporting tool, a support engineer's laptop: each needs a private path or a documented exception before the switch.
- **Re-enabled by a well-meaning owner.** Without a deny policy, a resource owner can flip public access back on during an incident and forget it. The deny policy, with an exemption process, makes that visible.

> 🔗 **Workload deep dive:** how DNS caching and TTLs in clients delay a change like this, and why some runtimes cache answers far longer than the record's TTL, is in the System Design track's [DNS TTL choices](#sd-networking/h-dns-ttl-choices). The general mechanics of resolvers and records are in [DNS: the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book).

### Limits that bite at scale

None of these numbers should go into a design without checking the current limits pages, but you should know they exist:

- **Azure DNS query rate.** `168.63.129.16` enforces a per-VM queries-per-second limit, in the order of a thousand. A chatty client without caching can hit it, and the symptom looks like random DNS timeouts.
- **Resolver throughput.** About 10,000 QPS per inbound or outbound endpoint. A busy estate funnelled through one inbound endpoint needs a second endpoint, or caching in the firewall's DNS proxy.
- **Private DNS zone limits.** VNet links per zone, records per zone and zones per subscription are all capped. Fix 1 at scale runs into the link limit long before the others.
- **Private endpoints per VNet** and per subscription are capped too, in the high hundreds to low thousands. Check current limits if you plan an endpoint per microservice.
- **SNAT on the firewall** for private endpoint traffic consumes ports like any other SNAT, as covered in [Chapter 3](#az-hub-spoke).
- **ExpressRoute FastPath for private endpoints** is limited GA and only on ExpressRoute Direct. With a standard circuit, private endpoint traffic from Leeds goes through the ExpressRoute gateway, so size the gateway for it.
- **Cross-region endpoints.** A private endpoint can sit in a different region from its resource, and traffic between them is billed as inter-region data transfer. That was one of the line items Sunanda Ghai found in [Chapter 8](#az-cost).

### The concept map

```mermaid
mindmap
  root((Private endpoint DNS))
    Choose the tool
      Service endpoint
      Private endpoint
      Private Link service
    Endpoint anatomy
      NIC with private IP
      Group ID per sub-resource
      Approval workflow
      Slash 32 route
    The name
      privatelink CNAME
      Private DNS zone
      VNet link per VNet
      Never the public zone name
    The trap
      DNS ignores peering
      Custom DNS skips links
      On-premises asks the internet
    Fixes
      Link every spoke
      Central resolver in hub
      Conditional forwarders
      Forwarding rulesets
    Guardrails
      Deny spoke privatelink zones
      DINE zone groups
      Deny public network access
      NSG and UDR on PE subnets
```

## Boundaries and the Well-Architected lens

### When to use it

Use **private endpoints** when:

- a compliance or contractual requirement says data services must not be reachable from the internet. That was AetherCorp's red line in the audit tracker;
- on-premises systems need private access to PaaS over ExpressRoute or VPN;
- you need protection against data exfiltration, because an endpoint maps to one resource, not a whole service;
- you want to disable public network access entirely and prove it with policy.

Use a **central resolver**, meaning DNS Private Resolver in the hub, when:

- you have more than a handful of spokes, any custom DNS, or any on-premises clients that need private endpoint names;
- you want new spokes to "just work" with one DNS setting instead of dozens of links.

Use **Private Link service** when:

- you're the provider and consumers in other VNets or tenants need private access, especially with overlapping address spaces.

### When NOT to use it

- **A private endpoint for a resource only ever reached from one VNet, with no compliance driver**, where a **service endpoint** would do. Service endpoints are free and need no DNS work. They're a valid answer for simple VNet-only access.
- **Fix 1 at enterprise scale.** Linking every zone to every spoke works in a lab and becomes unmanageable, and limit-bound, with dozens of spokes and services.
- **DNS server VMs that you build just to forward to `168.63.129.16`.** DNS Private Resolver does that job with no VMs. Keep VMs only where AD-integrated DNS already lives and you have a reason.
- **Private endpoints for public websites.** A site that must be public belongs behind Front Door or Application Gateway ([Chapter 5](#az-load-balancing)). Front Door Premium can reach a private origin through Private Link, which is a different pattern from making the site itself private.
- **A private endpoint per microservice to the same resource.** One endpoint per resource per DNS scope is the sane default. Several endpoints for the same resource in different VNets, all registering in one central zone, will overwrite each other's A record.

### Hard boundaries, quotas and limits

Check current limits before relying on any number here.

| Boundary | What bites | Pillar |
|---|---|---|
| **DNS doesn't follow peering** | A zone linked to the hub is invisible to spokes that query Azure DNS themselves | Reliability |
| VNet links only affect Azure-provided DNS | Spokes with custom DNS ignore zone links on their own VNet | Reliability |
| One zone name per VNet | You can't link two zones with the same name to one VNet, so duplicate `privatelink` zones block central designs | Operational Excellence |
| Policy DINE timing | Zone groups appear after the endpoint is created, so expect a short window with no record | Operational Excellence |
| Policy identity rights | DINE does nothing if its identity can't write to the central zones | Security |
| Resolver limits | 5 inbound and 5 outbound endpoints per resolver, 2 rulesets per outbound endpoint, 1,000 rules and 500 VNet links per ruleset, 6 targets per rule, about 10k QPS per endpoint | Performance Efficiency |
| Resolver subnets | Dedicated, `/28` to `/24` | Operational Excellence |
| Private endpoint `/32` routes | Beat `0.0.0.0/0`. Override needs network policies on the endpoint subnet plus a UDR at least as broad as the VNet prefix. | Security |
| Network policies default | `Disabled`: NSGs and UDRs don't apply to endpoints unless you enable them | Security |
| Azure DNS per-VM QPS | Chatty clients without caching see timeouts | Reliability |
| FastPath for private endpoints | Limited GA, ExpressRoute Direct only | Performance Efficiency |
| DHCP lease | VMs keep old DNS servers until lease renewal or reboot | Operational Excellence |

### Mapping to the Well-Architected pillars

| Pillar | Decision | Why |
|---|---|---|
| **Security** | Private endpoints, public access disabled by policy, NSGs on endpoint subnets | Removes the internet-facing data plane and narrows who can reach it |
| **Reliability** | Central resolver in two hubs, Leeds forwarders to both, DNS checks in DR drills | DNS is now a dependency of every data path |
| **Operational Excellence** | Central zones, DINE zone groups, spokes vended with DNS settings | Removes the manual steps that caused the 9 a.m. outage |
| **Cost Optimisation** | One endpoint per resource, same-region endpoints, service endpoints where they're enough | Endpoints are billed per hour and per GB, and cross-region ones add transfer costs. See the [architectural cost levers](#ea-finops/h-the-architectural-cost-levers). |
| **Performance Efficiency** | Resolver endpoints sized for QPS, DNS proxy caching, FastPath where available | Every connection starts with a lookup |

The main DNS designs, on one chart. Positions are illustrative.

```mermaid
quadrantChart
  title Private endpoint DNS designs, illustrative
  x-axis Low operational effort --> High operational effort
  y-axis Partial coverage --> Full coverage
  quadrant-1 Complete but heavy
  quadrant-2 The sweet spot
  quadrant-3 Quick and fragile
  quadrant-4 Avoid
  Hosts file entries: [0.30, 0.10]
  Zone linked to hub only: [0.10, 0.20]
  Link every zone to every spoke: [0.70, 0.45]
  Hub DNS server VMs: [0.78, 0.85]
  Firewall DNS proxy to Azure DNS: [0.40, 0.65]
  DNS Private Resolver central: [0.25, 0.92]
```

## AZ-305 decision matrix

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "On-premises apps must reach Azure SQL privately over ExpressRoute" | Private endpoint, plus conditional forwarders from on-premises DNS to a DNS Private Resolver inbound endpoint | Service endpoints don't work from on-premises. Without forwarders, on-premises resolves the public IP. |
| "Restrict access to a storage account to one VNet, minimal cost, no on-premises access" | Service endpoint with a VNet rule, plus service endpoint policies if exfiltration matters | Private endpoints add cost and DNS work the requirement doesn't need |
| "Expose our SaaS API privately to customers in their own tenants, address spaces may overlap" | Private Link service behind a Standard Load Balancer | Peering and VPN need non-overlapping ranges and give broad network access |
| "Spokes peered to the hub must resolve private endpoints, minimal ongoing administration" | DNS Private Resolver in the hub, with spokes' DNS set to the inbound endpoint or the firewall DNS proxy | Linking every zone to every spoke multiplies links and doesn't work for custom DNS |
| "Azure VMs must resolve on-premises AD names without custom DNS VMs" | DNS Private Resolver outbound endpoint with a forwarding ruleset | DNS VMs work but add patching and availability work |
| "Ensure every new private endpoint gets the correct DNS record automatically" | Azure Policy `deployIfNotExists` creating private DNS zone groups to central zones, plus a deny on spoke-local `privatelink` zones | Manual records go stale. Portal defaults create duplicate zones. |
| "Inspect traffic from spokes to private endpoints with Azure Firewall" | Network policies on the endpoint subnet, plus UDRs at least as broad as the endpoint VNet prefix, with SNAT on the firewall | A `0.0.0.0/0` UDR doesn't override the endpoint's `/32` route |
| "Restrict which subnets can reach a private endpoint" | NSG on the endpoint subnet with `privateEndpointNetworkPolicies` enabled | With the default `Disabled`, NSGs don't apply to endpoints |
| "Disable all internet access to PaaS data services across the estate" | Private endpoints plus a deny policy on `publicNetworkAccess` | Firewall rules on the public endpoint can be changed by resource owners |

> **AZ-305 exam tip:** If an answer option says "create a Private DNS zone named `database.windows.net`", it's wrong. If an option links the zone only to the VNet that holds the endpoint while clients are in other VNets with no central DNS, it's wrong too. The right answers use the `privatelink.` zone and either link it where queries originate or send queries to where it's linked.

## Infrastructure as code

The modules below are what AetherCorp's platform pipeline deploys: central zones and the resolver into the Connectivity subscription, and private endpoints with zone groups from workload pipelines. **Shape only — check the current API version** and argument names before use. [Chapter 6](#az-iac) covers how these modules are versioned and shipped.

### Bicep: central zones linked to the hub

```bicep
// dns-zones.bicep: deployed once per hub into the Connectivity subscription
// shape only, check the current API version
param hubVnetId string
param zoneNames array = [
  'privatelink.database.windows.net'
  'privatelink.blob.core.windows.net'
  'privatelink.file.core.windows.net'
  'privatelink.dfs.core.windows.net'
  'privatelink.vaultcore.azure.net'
  'privatelink.azurewebsites.net'
  'privatelink.servicebus.windows.net'
]

resource zones 'Microsoft.Network/privateDnsZones@2024-06-01' = [for z in zoneNames: {
  name: z
  location: 'global'
}]

resource hubLinks 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2024-06-01' = [for (z, i) in zoneNames: {
  parent: zones[i]
  name: 'link-hub'
  location: 'global'
  properties: {
    virtualNetwork: { id: hubVnetId }
    registrationEnabled: false
  }
}]

output zoneIds array = [for (z, i) in zoneNames: { name: z, id: zones[i].id }]
```

### Bicep: private endpoint with a zone group

```bicep
// pe.bicep: called by workload pipelines, shape only
param name string
param targetResourceId string          // e.g. the aether-sql server id
param groupId string                   // sqlServer, blob, vault, ...
param subnetId string                  // snet-pe in the spoke
param privateDnsZoneId string          // central zone in Connectivity
param staticIp string = ''
param location string = resourceGroup().location

resource pe 'Microsoft.Network/privateEndpoints@2024-05-01' = {
  name: name
  location: location
  properties: {
    subnet: { id: subnetId }
    customNetworkInterfaceName: 'nic-${name}'
    privateLinkServiceConnections: [
      {
        name: name
        properties: {
          privateLinkServiceId: targetResourceId
          groupIds: [ groupId ]
        }
      }
    ]
    ipConfigurations: empty(staticIp) ? [] : [
      {
        name: 'ipconfig'
        properties: {
          groupId: groupId
          memberName: groupId
          privateIPAddress: staticIp
        }
      }
    ]
  }
}

// The zone group makes Azure own the A record's lifecycle
resource zoneGroup 'Microsoft.Network/privateEndpoints/privateDnsZoneGroups@2024-05-01' = {
  parent: pe
  name: 'default'
  properties: {
    privateDnsZoneConfigs: [
      {
        name: replace(last(split(privateDnsZoneId, '/')), '.', '-')
        properties: { privateDnsZoneId: privateDnsZoneId }
      }
    ]
  }
}

// Read the IP from the endpoint's NIC: customDnsConfigs can be empty
// once a private DNS zone group is attached.
output privateIp string = reference(pe.properties.networkInterfaces[0].id, '2023-11-01').ipConfigurations[0].properties.privateIPAddress
```

> **Watch out!** The workload pipeline's identity needs permission to join the zone group to a zone in *another* subscription, for example Private DNS Zone Contributor on the zones' resource group, scoped as narrowly as you can. If you'd rather workload identities had no rights on the Connectivity subscription, leave the zone group out of workload IaC and let the DINE policy create it with its own identity.

### Bicep: DNS Private Resolver with a forwarding ruleset

```bicep
// resolver.bicep: hub, Connectivity subscription, shape only
param hubVnetId string
param inboundSubnetId string           // 10.100.1.0/28, dedicated
param outboundSubnetId string          // 10.100.1.16/28, dedicated
param inboundIp string = '10.100.1.4'
param location string = resourceGroup().location
param onPremDnsServers array = [ '172.16.1.10', '172.16.1.11' ]

resource resolver 'Microsoft.Network/dnsResolvers@2022-07-01' = {
  name: 'dnspr-hub-${location}'
  location: location
  properties: { virtualNetwork: { id: hubVnetId } }
}

resource inbound 'Microsoft.Network/dnsResolvers/inboundEndpoints@2022-07-01' = {
  parent: resolver
  name: 'in-01'
  location: location
  properties: {
    ipConfigurations: [
      {
        subnet: { id: inboundSubnetId }
        privateIpAllocationMethod: 'Static'
        privateIpAddress: inboundIp
      }
    ]
  }
}

resource outbound 'Microsoft.Network/dnsResolvers/outboundEndpoints@2022-07-01' = {
  parent: resolver
  name: 'out-01'
  location: location
  properties: { subnet: { id: outboundSubnetId } }
}

resource ruleset 'Microsoft.Network/dnsForwardingRulesets@2022-07-01' = {
  name: 'dnsfrs-hub-${location}'
  location: location
  properties: { dnsResolverOutboundEndpoints: [ { id: outbound.id } ] }
}

resource corpRule 'Microsoft.Network/dnsForwardingRulesets/forwardingRules@2022-07-01' = {
  parent: ruleset
  name: 'corp-aethercorp-internal'
  properties: {
    domainName: 'corp.aethercorp.internal.'      // trailing dot required
    forwardingRuleState: 'Enabled'
    targetDnsServers: [for ip in onPremDnsServers: { ipAddress: ip, port: 53 }]
  }
}

resource rulesetHubLink 'Microsoft.Network/dnsForwardingRulesets/virtualNetworkLinks@2022-07-01' = {
  parent: ruleset
  name: 'link-hub'
  properties: { virtualNetwork: { id: hubVnetId } }
}

output inboundIp string = inbound.properties.ipConfigurations[0].privateIpAddress
```

The spoke module from [Chapter 3](#az-hub-spoke) then sets `dhcpOptions: { dnsServers: [ hubDnsIp ] }` on every spoke VNet, where `hubDnsIp` is the firewall's DNS proxy address, or the inbound endpoint if you don't use the proxy.

### Terraform: the same pieces

AzureRM 5.x is current, GA since 28 July 2026, and doesn't auto-register resource providers by default. Shape only; check the provider docs.

```hcl
# connectivity/dns.tf: shape only
variable "zone_names" {
  type = list(string)
  default = [
    "privatelink.database.windows.net",
    "privatelink.blob.core.windows.net",
    "privatelink.vaultcore.azure.net",
  ]
}

resource "azurerm_private_dns_zone" "pl" {
  for_each            = toset(var.zone_names)
  name                = each.value
  resource_group_name = azurerm_resource_group.dns.name
}

resource "azurerm_private_dns_zone_virtual_network_link" "hub" {
  for_each              = azurerm_private_dns_zone.pl
  name                  = "link-hub"
  resource_group_name   = azurerm_resource_group.dns.name
  private_dns_zone_name = each.value.name
  virtual_network_id    = azurerm_virtual_network.hub.id
  registration_enabled  = false
}

resource "azurerm_private_dns_resolver" "hub" {
  name                = "dnspr-hub-${var.location}"
  resource_group_name = azurerm_resource_group.conn.name
  location            = var.location
  virtual_network_id  = azurerm_virtual_network.hub.id
}

resource "azurerm_private_dns_resolver_inbound_endpoint" "in" {
  name                    = "in-01"
  private_dns_resolver_id = azurerm_private_dns_resolver.hub.id
  location                = var.location
  ip_configurations {
    subnet_id                    = azurerm_subnet.dns_inbound.id
    private_ip_allocation_method = "Static"
    private_ip_address           = "10.100.1.4"
  }
}

resource "azurerm_private_dns_resolver_outbound_endpoint" "out" {
  name                    = "out-01"
  private_dns_resolver_id = azurerm_private_dns_resolver.hub.id
  location                = var.location
  subnet_id               = azurerm_subnet.dns_outbound.id
}

resource "azurerm_private_dns_resolver_dns_forwarding_ruleset" "hub" {
  name                                       = "dnsfrs-hub-${var.location}"
  resource_group_name                        = azurerm_resource_group.conn.name
  location                                   = var.location
  private_dns_resolver_outbound_endpoint_ids = [azurerm_private_dns_resolver_outbound_endpoint.out.id]
}

resource "azurerm_private_dns_resolver_forwarding_rule" "corp" {
  name                      = "corp-aethercorp-internal"
  dns_forwarding_ruleset_id = azurerm_private_dns_resolver_dns_forwarding_ruleset.hub.id
  domain_name               = "corp.aethercorp.internal."
  enabled                   = true
  dynamic "target_dns_servers" {
    for_each = ["172.16.1.10", "172.16.1.11"]
    content {
      ip_address = target_dns_servers.value
      port       = 53
    }
  }
}

resource "azurerm_private_dns_resolver_virtual_network_link" "hub" {
  name                      = "link-hub"
  dns_forwarding_ruleset_id = azurerm_private_dns_resolver_dns_forwarding_ruleset.hub.id
  virtual_network_id        = azurerm_virtual_network.hub.id
}
```

```hcl
# modules/private-endpoint/main.tf: called by workload pipelines, shape only
variable "name"                 { type = string }
variable "location"             { type = string }
variable "resource_group_name"  { type = string }
variable "subnet_id"            { type = string }
variable "target_resource_id"   { type = string }
variable "subresource"          { type = string }   # "sqlServer", "blob", "vault"
variable "private_dns_zone_id"  { type = string }   # central zone, Connectivity subscription

resource "azurerm_private_endpoint" "this" {
  name                          = var.name
  location                      = var.location
  resource_group_name           = var.resource_group_name
  subnet_id                     = var.subnet_id
  custom_network_interface_name = "nic-${var.name}"

  private_service_connection {
    name                           = var.name
    private_connection_resource_id = var.target_resource_id
    subresource_names              = [var.subresource]
    is_manual_connection           = false
  }

  private_dns_zone_group {
    name                 = "default"
    private_dns_zone_ids = [var.private_dns_zone_id]
  }
}

output "private_ip" {
  value = azurerm_private_endpoint.this.private_service_connection[0].private_ip_address
}
```

### Azure Policy: deployIfNotExists for zone groups

This is the shape of one DINE definition, for Azure SQL. ALZ ships equivalents for many services, so prefer those over hand-writing each one. Shape only.

```json
{
  "mode": "Indexed",
  "parameters": {
    "privateDnsZoneId": { "type": "String" }
  },
  "policyRule": {
    "if": {
      "allOf": [
        { "field": "type", "equals": "Microsoft.Network/privateEndpoints" },
        {
          "count": {
            "field": "Microsoft.Network/privateEndpoints/privateLinkServiceConnections[*].groupIds[*]",
            "where": {
              "field": "Microsoft.Network/privateEndpoints/privateLinkServiceConnections[*].groupIds[*]",
              "equals": "sqlServer"
            }
          },
          "greaterOrEquals": 1
        }
      ]
    },
    "then": {
      "effect": "deployIfNotExists",
      "details": {
        "type": "Microsoft.Network/privateEndpoints/privateDnsZoneGroups",
        "roleDefinitionIds": [
          "/providers/Microsoft.Authorization/roleDefinitions/4d97b98b-1d4f-4787-a291-c67834d212e7"
        ],
        "deployment": {
          "properties": {
            "mode": "incremental",
            "parameters": {
              "privateDnsZoneId": { "value": "[parameters('privateDnsZoneId')]" },
              "privateEndpointName": { "value": "[field('name')]" },
              "location": { "value": "[field('location')]" }
            },
            "template": {
              "$schema": "https://schema.management.azure.com/schemas/2019-04-01/deploymentTemplate.json#",
              "contentVersion": "1.0.0.0",
              "parameters": {
                "privateDnsZoneId": { "type": "string" },
                "privateEndpointName": { "type": "string" },
                "location": { "type": "string" }
              },
              "resources": [
                {
                  "type": "Microsoft.Network/privateEndpoints/privateDnsZoneGroups",
                  "apiVersion": "2024-05-01",
                  "name": "[concat(parameters('privateEndpointName'), '/deployedByPolicy')]",
                  "location": "[parameters('location')]",
                  "properties": {
                    "privateDnsZoneConfigs": [
                      { "name": "sql", "properties": { "privateDnsZoneId": "[parameters('privateDnsZoneId')]" } }
                    ]
                  }
                }
              ]
            }
          }
        }
      }
    }
  }
}
```

The role ID shown is the built-in Network Contributor role. Assign the policy at the Landing zones management group, then give its managed identity rights on the central zones' resource group in the Connectivity subscription. Policy assignment and remediation mechanics are in [Chapter 2](#az-governance-policy).

### Diagnostics: nslookup, dig and az CLI

When the next "it can't connect to SQL" ticket arrives, work through it in this order:

```mermaid
flowchart TD
  A["Client cannot reach the PaaS resource"] --> B{"Name resolves to the private IP<br/>from this client?"}
  B -->|"no, public IP"| C{"Which DNS server<br/>did the client ask?"}
  C -->|"Azure-provided"| D["Link the zone to this VNet<br/>or point the VNet at the hub resolver"]
  C -->|"custom or on-premises"| E["Add a forwarder for the service zone<br/>to the resolver inbound endpoint"]
  B -->|"yes"| F{"TCP connect to the port works?"}
  F -->|"no"| G["Check NSG on the PE subnet,<br/>firewall rules and UDRs"]
  F -->|"yes"| H{"Login or TLS fails?"}
  H -->|"yes"| I["Check identity and that the client<br/>uses the public name, not privatelink"]
  H -->|"no"| J["Check endpoint approval state<br/>and public access settings"]
```

And the commands that answer each question:

```bash
# 1. What does this client resolve? Run inside the VM without logging on to it.
az vm run-command invoke \
  --resource-group rg-wareflow-prod --name vm-wf-01 \
  --command-id RunShellScript \
  --scripts "cat /etc/resolv.conf; nslookup aether-sql.database.windows.net; dig +short aether-sql.database.windows.net"
# Windows: Resolve-DnsName aether-sql.database.windows.net | Format-Table Name,Type,IPAddress,NameHost

# 2. Is the endpoint approved, and what IP did it get?
az network private-endpoint show \
  --resource-group rg-routeplan-prod --name pe-aether-sql \
  --query "{state:privateLinkServiceConnections[0].privateLinkServiceConnectionState.status, nic:networkInterfaces[0].id}"
# The IP lives on the endpoint's NIC (customDnsConfigs can be empty with a zone group):
az network nic show --ids <nic-id-from-above> \
  --query "ipConfigurations[0].privateIPAddress" --output tsv

# 3. Does it have a zone group, and which zone does it point to?
az network private-endpoint dns-zone-group list \
  --resource-group rg-routeplan-prod --endpoint-name pe-aether-sql --output table

# 4. Is the A record in the central zone, with the right IP?
az network private-dns record-set a show \
  --resource-group rg-dns-zones --zone-name privatelink.database.windows.net \
  --name aether-sql --query "aRecords[].ipv4Address"

# 5. Which VNets is the zone linked to?
az network private-dns link vnet list \
  --resource-group rg-dns-zones --zone-name privatelink.database.windows.net \
  --query "[].{vnet:virtualNetwork.id, state:virtualNetworkLinkState}" --output table

# 6. Which DNS servers does the client's VNet hand out? An empty list means Azure-provided DNS.
az network vnet show \
  --resource-group rg-wareflow-prod --name vnet-wareflow-prod \
  --query "dhcpOptions.dnsServers"

# 7. Resolver endpoints and forwarding rules
az network dns-resolver inbound-endpoint list \
  --resource-group rg-connectivity-uks --dns-resolver-name dnspr-hub-uksouth \
  --query "[].ipConfigurations[0].privateIpAddress"
az network dns-resolver forwarding-rule list \
  --resource-group rg-connectivity-uks --ruleset-name dnsfrs-hub-uksouth --output table

# 8. Only when every client location resolves privately: disable public access.
# Check the current CLI reference for the exact flag on your service and CLI version.
az sql server update --resource-group rg-routeplan-prod --name aether-sql --enable-public-network false
```

> **Try this yourself:** In a lab with a hub and one spoke, create a storage account with a blob private endpoint and link `privatelink.blob.core.windows.net` to the hub only. From a VM in the spoke, run `nslookup` on the account's blob name and note the public IP. Then set the spoke's DNS servers to a resolver inbound endpoint in the hub, restart the VM, and run it again. You've just reproduced and fixed AetherCorp's Monday.

> **Mini-challenge:** A teammate edits the Terraform hub link to `registration_enabled = true`, "so our VMs show up in DNS too". What happens when it's applied?

<details><summary>Answer</summary>

A VNet can have auto-registration enabled for only **one** private DNS zone, so with `for_each` over several zones, one link succeeds and the rest fail. Worse, the one that succeeds starts writing VM hostnames into a `privatelink` zone, where they don't belong. Keep registration off on every `privatelink` link, and if you want VM names registered, link the hub to a separate zone of your own with registration on.

</details>

### Guardrails checklist

- [ ] Central `privatelink.*` zones exist only in the Connectivity subscription, linked to every hub that hosts a resolver. A policy denies `privatelink.*` zones anywhere else.
- [ ] Every spoke VNet's DNS servers point at the hub DNS address, the resolver inbound endpoint or the firewall DNS proxy, set by the vending pipeline and audited by policy.
- [ ] DNS Private Resolver in each hub region, with dedicated `/28` subnets for the inbound and outbound endpoints.
- [ ] Leeds conditional forwarders for each service's recommended zone, such as `database.windows.net`, target the inbound endpoints in **two** hubs.
- [ ] A forwarding ruleset sends `corp.aethercorp.internal.` to the Leeds DCs, linked to the hubs, with no loops back to the inbound endpoint.
- [ ] Every private endpoint has a zone group, from IaC or the DINE policy. Remediation tasks cover older endpoints. No hand-made A records.
- [ ] `privateEndpointNetworkPolicies` set to `Enabled` on endpoint subnets, with an NSG allowing only the expected sources.
- [ ] UDRs that must capture endpoint traffic are at least as broad as the endpoint VNet's prefix, and the firewall SNATs that traffic.
- [ ] Public network access is disabled only after resolution is proven from every client location, then enforced with a deny policy.
- [ ] No `privatelink` names in connection strings, and no hosts-file entries.
- [ ] DNS resolution from each spoke and from Leeds is part of the DR drill and the ExpressRoute failover drill.

## War stories

> **War story:** *The hosts file that outlived the project.* A team couldn't wait for the network team's DNS change, so it added the private endpoint's IP to the hosts file on its application servers "for a week". Eighteen months later, during a regional failover test, the database's failover group switched to the secondary region, where its private endpoint had a different IP. Every server with the hosts entry kept connecting to the old IP and the failover "failed". Nobody on the team remembered the entry existed. **Lesson:** a hosts entry is a fork of DNS that nobody monitors. If you must use one in an incident, as AetherCorp nearly did for Leeds, put an expiry on the incident ticket and remove it before closing.

> **War story:** *One Private Link Scope, every Application Insights in the company.* A platform team added an Azure Monitor Private Link Scope for one workload and linked its DNS zones to the hub, where every spoke resolved. Overnight, telemetry from dozens of unrelated applications stopped arriving. Azure Monitor's endpoints were now resolving to the private IPs of a scope that didn't include those resources, and ingestion was refused. **Lesson:** some Private Link integrations change name resolution for a whole service across the DNS scope, not just for one resource. Read the service-specific DNS guidance and check the current docs for the access modes before linking shared zones.

> **War story:** *AetherCorp's 9 a.m., told properly.* The post-incident review found no single villain. Lalit did everything his ticket said. The ticket was written for a world where the zone was linked where the clients were, and it wasn't. Three things changed afterwards. Every spoke's DNS now goes to the hub. Leeds forwards the service zones to two inbound endpoints. And the "disable public access" runbook now opens with "prove resolution from every client location", with the commands from this chapter. When Lalit added private endpoints for storage and Key Vault in month 4, nothing broke, and nobody noticed. That's what success looks like for DNS.

## Interview corner

**Q1. A private DNS zone is linked to the hub. A spoke is peered to the hub. A VM in the spoke still resolves the public IP of a private endpoint. Why, and what are the two fixes?**
DNS doesn't follow peering. The VM uses Azure-provided DNS, and `168.63.129.16` answers from the point of view of the VNet the query came from. The spoke has no link to the `privatelink` zone, so the name resolves publicly. Fix 1: link the zone to the spoke, and to every spoke, which only helps VNets using Azure-provided DNS. Fix 2: point the spoke's DNS at a resolver in the hub, such as the DNS Private Resolver inbound endpoint, the firewall DNS proxy or DNS VMs that forward to Azure DNS. Queries are then answered in the hub's context, where the zone is linked. Fix 2 also serves custom DNS and on-premises clients, so it's the enterprise standard. More in [Interview bank tier 2](#az-interview-tier2).

**Q2. Service endpoint, private endpoint or Private Link service: how do you choose?**
A service endpoint keeps the public IP but restricts access to your subnets. It's free, needs no DNS work and doesn't work from on-premises. A private endpoint gives one resource a private IP in your VNet, works from on-premises, lets you disable public access and needs DNS. A Private Link service is for providers exposing their own service, behind a Standard Load Balancer, to consumers' private endpoints, and overlapping IPs don't matter. See [Interview bank tier 1](#az-interview-tier1).

**Q3. How does an on-premises server resolve an Azure SQL private endpoint?**
On-premises DNS has a conditional forwarder for the service's recommended zone, such as `database.windows.net`, pointing at a DNS Private Resolver inbound endpoint reachable over ExpressRoute or VPN. The inbound endpoint resolves in the hub's context, follows the CNAME into the linked `privatelink.database.windows.net` zone and returns the private IP. Then check routing and NSGs, because DNS working while TCP fails is the next most common ticket.

**Q4. How do you make sure 300 engineers get private endpoint DNS right without thinking about it?**
Central zones in the Connectivity subscription. Deny `privatelink` zones elsewhere. A `deployIfNotExists` policy that adds a private DNS zone group to every new endpoint, with an identity that can write to the central zones, and remediation for old ones. Spokes vended with DNS pointing at the hub. Then a deny policy on public network access once resolution is proven. That's governance doing the remembering. Scenario practice is in [Interview bank tier 3](#az-interview-tier3).

**Q5. You added a `0.0.0.0/0` UDR to the firewall, but traffic to a private endpoint in another spoke bypasses it. Why?**
The endpoint injects a `/32` route, which beats `/0` on longest-prefix match. Enable route-table network policies on the endpoint's subnet and add a UDR at least as broad as the endpoint VNet's address prefix pointing at the firewall. Have the firewall SNAT that traffic so the return path is symmetric.

## Check your understanding

**1. The zone is linked to the hub and the spoke is peered to the hub. Why does a spoke VM using Azure-provided DNS get the public IP?**

<details><summary>Answer</summary>

DNS doesn't follow peering. `168.63.129.16` answers from the querying VNet's view, and the zone isn't linked to the spoke. Link it there, or point the spoke at a resolver in the hub.

</details>

**2. Why does linking the zone to the WareFlow spoke not help WareFlow's VMs?**

<details><summary>Answer</summary>

Their DNS servers are the Leeds DCs, so they never ask `168.63.129.16` from that VNet. Links only affect Azure-provided DNS.

</details>

**3. Which zone should Leeds forward to the hub for Azure SQL, and why?**

<details><summary>Answer</summary>

The public service zone, `database.windows.net`, as Microsoft recommends, so the whole CNAME chain is resolved by Azure consistently: private where an endpoint exists, public where it doesn't.

</details>

**4. You add a `0.0.0.0/0` route to the firewall. Does traffic to a private endpoint in another spoke now pass the firewall?**

<details><summary>Answer</summary>

No. The endpoint's `/32` route wins. Enable route-table network policies on the endpoint subnet and add a route at least as broad as the endpoint VNet's prefix, with SNAT on the firewall.

</details>

**5. A partner adds a private endpoint to their storage account, and your VMs now get NXDOMAIN for it. Why?**

<details><summary>Answer</summary>

The public chain now points at the partner's `privatelink` name, your linked zone has no record for it, and Azure DNS answers from your zone. Use the link's fallback-to-internet setting or a specific record.

</details>

**6. What's the safe order for making Azure SQL private?**

<details><summary>Answer</summary>

DNS first, then the endpoint with a zone group, then proof from every client location, then watch public connections fall to zero, and only then disable public access with a deny policy behind it.

</details>

## Key takeaways

- **A private endpoint is easy. The name is the hard part.** Clients always use the public name, and split-horizon DNS decides which IP they get.
- **DNS doesn't follow peering.** Azure DNS answers from the querying VNet's point of view. A zone linked to the hub is invisible to a spoke asking from the spoke.
- **Two fixes:** link every zone to every spoke, which is quick, limited and fails for custom DNS, or centralise resolution in the hub, which is the enterprise standard and covers custom DNS and on-premises.
- **DNS Private Resolver is the hub resolver.** Inbound endpoints for spokes and Leeds, and outbound endpoints with forwarding rulesets for Leeds names. Know its limits and give it dedicated subnets.
- **Leeds forwards the service zone,** such as `database.windows.net`, to inbound endpoints in two hubs, over ExpressRoute.
- **Policy remembers so people don't have to:** central zones, deny local `privatelink` zones, DINE zone groups and deny public network access.
- **Endpoint routes are `/32`.** `0.0.0.0/0` doesn't override them, and NSGs and UDRs only apply when network policies are enabled on the subnet.
- **Order matters:** DNS, then the endpoint, then proof from every client location, and only then disable public access.
- **Next:** with private data paths settled, month 4 brings EU customers complaining about latency and a double WAF. That's [Chapter 5](#az-load-balancing).

## Sources

- Microsoft Learn, What is a private endpoint?: https://learn.microsoft.com/azure/private-link/private-endpoint-overview
- Microsoft Learn, Azure private endpoint DNS integration: https://learn.microsoft.com/azure/private-link/private-endpoint-dns-integration
- Microsoft Learn, Azure private endpoint private DNS zone values: https://learn.microsoft.com/azure/private-link/private-endpoint-dns
- Microsoft Learn, Manage network policies for private endpoints: https://learn.microsoft.com/azure/private-link/disable-private-endpoint-network-policy
- Microsoft Learn, What is Azure Private Link service?: https://learn.microsoft.com/azure/private-link/private-link-service-overview
- Microsoft Learn, Virtual network service endpoints: https://learn.microsoft.com/azure/virtual-network/virtual-network-service-endpoints-overview
- Microsoft Learn, What is Azure DNS Private Resolver?: https://learn.microsoft.com/azure/dns/dns-private-resolver-overview
- Microsoft Learn, Azure Private DNS overview and virtual network links: https://learn.microsoft.com/azure/dns/private-dns-overview
- Microsoft Learn, What is IP address 168.63.129.16?: https://learn.microsoft.com/azure/virtual-network/what-is-ip-address-168-63-129-16
- Microsoft Learn, Azure Firewall DNS settings and DNS proxy: https://learn.microsoft.com/azure/firewall/dns-settings
- Microsoft Learn, Cloud Adoption Framework, Private Link and DNS integration at scale: https://learn.microsoft.com/azure/cloud-adoption-framework/ready/azure-best-practices/private-link-and-dns-integration-at-scale
- Microsoft Learn, Azure Architecture Center, Private Link and DNS in hub-and-spoke: https://learn.microsoft.com/azure/architecture/networking/guide/private-link-hub-spoke-network
- Microsoft Learn, Azure Policy effects: https://learn.microsoft.com/azure/governance/policy/concepts/effect-basics
- Microsoft Learn, ExpressRoute FastPath: https://learn.microsoft.com/azure/expressroute/about-fastpath
- Microsoft Learn, Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- Microsoft Learn, AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Azure Landing Zones documentation: https://azure.github.io/Azure-Landing-Zones/
- Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
