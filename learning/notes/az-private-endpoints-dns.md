---
title: Chapter 4 · Private endpoints, Private Link and the split-horizon DNS trap
track: Azure Infrastructure
date: 2026-12-02
summary: Why AetherCorp's first private endpoint for Azure SQL broke the app at 9 a.m. while working perfectly, and how private DNS zones, VNet links, DNS Private Resolver, conditional forwarders from Leeds and Azure Policy turn "one name, two answers" into a design instead of an outage.
---

The ticket was written, the change was tested, and at 08:55 Rahul made the last click. At nine o'clock, everything that needs the database stops. After this chapter, you can give an Azure service a private address, and be sure that everybody finds it before you close the public door.

## Learning objectives

After reading this page, you'll be able to:

- Explain what a private endpoint does and how it differs from a service endpoint
- Describe split-horizon DNS: one name, two answers
- Choose where to resolve private names for spokes and on-premises
- Roll out private access in a safe order

## In short

A **private endpoint** gives a PaaS resource a private IP inside your VNet. PaaS means a service that Azure runs, such as Azure SQL, a storage account or Key Vault. That part is easy and always works. What breaks is the **name**.

Clients connect to `aether-sql.database.windows.net`, not to `10.110.4.5`. So the name must turn into the private IP from every place that should use the private path. Everywhere else it must turn into the public IP. This is **split-horizon DNS**: one name, two answers, depending on who asks. (DNS turns names into IP addresses.)

Azure builds it from three pieces:

1. **The `privatelink` CNAME** (an alias from one name to another). When you create a private endpoint, Azure's public DNS starts to answer `aether-sql.database.windows.net` with a CNAME to `aether-sql.privatelink.database.windows.net`.
2. **A Private DNS zone** called `privatelink.database.windows.net`. It holds an A record (name to IP) for `aether-sql` that points to the private IP.
3. **A VNet link** that makes the zone visible to Azure's built-in DNS (`168.63.129.16`) *for queries from that VNet*.

The trap is the third piece. Say a zone is linked to the hub. A spoke that asks Azure DNS from the spoke cannot see it, and peering does not change that. Leeds cannot see it either, because Leeds asks its own DNS servers. There are two designs that fix this:

- **link the zone to every VNet that uses Azure DNS**; or
- **send every query to one central resolver (DNS server) in the hub**. For most companies this is **Azure DNS Private Resolver**.

Leeds then reaches that resolver through conditional forwarders (rules that send some names elsewhere).

Add **Azure Policy** to create the DNS records automatically. Then turning off public network access is no longer the most frightening change on your list.

The Enterprise Architecture track's [governance chapter](#ea-governance) explains *why* services should be private by default. This chapter explains *how*.

## Words you need

| Word | Simple meaning |
|---|---|
| Private endpoint | A private IP in your network that leads to one Azure resource |
| Service endpoint | A setting that lets one subnet use a service's public IP safely |
| Private Link service | Your own service, offered privately to others |
| DNS | The system that turns names into IP addresses |
| Resolve | To find the IP address for a name |
| A record | A DNS entry: name to IP address |
| CNAME | A DNS entry: one name is an alias for another name |
| Private DNS zone | A set of DNS records that only linked VNets can see |
| VNet link | The connection that lets a VNet see a private zone |
| Resolver | A server that answers DNS questions |
| Conditional forwarder | A rule: send questions about these names to that server |
| Zone group | A setting on an endpoint that manages its DNS record |
| NXDOMAIN | The DNS answer "this name does not exist" |
| `/32` route | A route for exactly one IP address |

## The outage or audit blocker

Nobody made a careless step on this Monday morning. Read the times, and ask yourself where you would have stopped.

At 09:00:07 on a Monday, the first red square appears on the warehouse operations dashboard: "RoutePlan API, 5xx" (server errors). By 09:10 there are three. Everyone is about to blame the private endpoint. It is healthy and approved. It has been there, unused, for forty-five minutes.

This is month 3. The hub from [Chapter 3](#az-hub-spoke) is live in UK South: Azure Firewall Premium, Bastion, and an ExpressRoute circuit to Leeds with the VPN as backup. The first two spokes are live too: RoutePlan prod (`10.110.0.0/20`) and WareFlow prod (`10.111.0.0/20`).

Ritu has also created central **Private DNS zones** in the Connectivity subscription, ready for private endpoints. She has linked them to the hub VNet.

Sanjay's audit list still has a red line: *"Azure SQL reachable from the internet. Firewall rule 0.0.0.0 (allow Azure services) in place."* The auditor's first check is three months away.

### Monday, 08:15: Rahul's tidy change

Rahul, the DBA, has prepared well. His change ticket says:

1. Create a private endpoint for `aether-sql` in the RoutePlan spoke's `snet-pe` subnet.
2. Connect it to the central `privatelink.database.windows.net` zone, so the A record is created automatically.
3. Test resolution.
4. Set **public network access** on the server to **Disabled** at 08:55, before the warehouse shift starts at 09:00.

| Time | What happens |
|---|---|
| 08:15 | The endpoint is created and gets `10.110.4.5`. The zone shows a new A record, `aether-sql → 10.110.4.5` |
| 08:30 | Rahul connects through Bastion to the management VM in the hub and runs `nslookup aether-sql.database.windows.net`. It answers `10.110.4.5`. Test passed |
| 08:55 | He changes public access to Disabled |

### Monday, 09:00: everything that talks to SQL stops

At 09:00 the RoutePlan API starts to return errors. The App Service log is full of SQL login failures. The server rejects connections because public network access is disabled.

At 09:04 the order-sync service on the WareFlow scale set fails in the same way. At 09:10 the Leeds ERP's morning matching job, which reads shipment totals from `aether-sql`, fails too. Kiran opens a major incident.

"Did you change something?" asks Kiran.

"Yes, and I tested it," says Rahul. "The endpoint is healthy, the state is **Approved**, and the A record is there. Look, from here it still works."

"From where?" asks Ritu.

### Monday, 09:40: one name, three answers

Ritu runs the same `nslookup` from four places. Three different address lists answer her.

| Where she asks from | Which DNS server answers | What it returns | Why |
|---|---|---|---|
| Hub management VM | Azure DNS `168.63.129.16`, from the hub VNet | `10.110.4.5` | The zone is linked to the hub |
| RoutePlan App Service console | Azure DNS `168.63.129.16`, from the RoutePlan spoke | A public IP | The zone is **not** linked to the RoutePlan spoke |
| WareFlow VM | Leeds domain controllers `172.16.1.10` and `.11` | A public IP | The VNet's custom DNS points to Leeds, which asks the internet |
| Leeds ERP server | Leeds DNS | A public IP | No conditional forwarder to Azure |

The private endpoint was never the problem. Until 08:55 every client reached SQL through its public endpoint. The private endpoint sat unused and invisible. **No name pointed to it**, except on the one VM that Rahul tested from.

**The everyday analogy:** a company phone system that gives callers a different number depending on where they call from. Staff inside the building get the direct number. Outside callers get reception. AetherCorp had set up the direct number, but only the hub's phones had the internal phone list. Everyone else still reached reception, and at 08:55 reception closed.

Every AZ-305 interview asks this question in some form:

> **The scenario:** the Private DNS zone is linked to the hub. The spoke is peered to the hub. Why does a VM in the spoke still resolve the public IP? And what are the two ways to fix it?

The short answer is that **DNS does not follow peering**. Azure DNS answers from the view of the VNet that the query came from, and the spoke is not linked. The rest of this chapter gives the long answer, and both fixes.

> **Mini-challenge:** Rahul's change ticket said "3. Test resolution." Rewrite that one step so that it would have stopped the 08:55 change.

<details><summary>Answer</summary>

"3. From **every client location**, resolve `aether-sql.database.windows.net` and check that it returns `10.110.4.5`. The locations are the RoutePlan App Service console, a WareFlow VM through run-command, the Leeds ERP server and the build agents. If any location returns a public IP, stop: do not disable public access."

The fix is not a better command. It is testing from where the clients are, with a written expected answer and a rule for when to stop.

</details>

```mermaid
timeline
  title Month 3, Monday, the 9 a.m. outage
  08.15 : Private endpoint created, 10.110.4.5 : A record lands in the central zone, linked to the hub only
  08.30 : Rahul tests from the hub management VM : Resolves privately, test passes
  08.55 : Public network access set to Disabled
  09.00 : RoutePlan API fails : WareFlow order sync fails at 09.04
  09.10 : Leeds ERP reconciliation fails
  09.40 : Ritu finds three different answers for one name
  10.05 : Zone linked to the RoutePlan spoke, RoutePlan recovers
  10.40 : 72-hour public access exception for WareFlow and Leeds, signed by Sanjay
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

Follow one name on its way to an address, and always ask the same question: who is asking?

### Three ways to make PaaS private, and why they're not the same thing

**In plain English:** Azure has three ways to reach a platform service privately:

- one locks the public door so only your networks can use it;
- one builds you a private door to one resource;
- one lets you build a private door into your own service for other people.

**The everyday analogy:** a service endpoint is like a staff-only entrance to a public building. You still go to the public building, but only people with your badge get in. A private endpoint is a private corridor from your office straight into one room of that building. A Private Link service is you building that corridor into your own shop, so customers can walk in without using the street.

The names sound alike, so people order the wrong one. For example, somebody turns on a *service* endpoint for the Leeds ERP, and the ERP still can't reach the database.

**Service endpoints** give a PaaS service your subnet's identity.

- You turn on, for example, `Microsoft.Sql` on a subnet. Traffic from that subnet to Azure SQL then takes a better route over Microsoft's network and carries the subnet's identity.
- You add a VNet rule on the SQL server: "allow this subnet".
- The service is still reached on its **public IP**, and the resource still has a public endpoint.
- Service endpoints are free and simple. But they do not work from on-premises, and they do not give the resource a private IP.
- Alone, they do not stop a hacked VM from copying data to *another* storage account (data exfiltration). **Service endpoint policies** for storage limit that.

**Private endpoints** put a **network card with a private IP from your subnet** in front of one resource. The card serves one sub-resource (a part of it), such as `aether-sql`'s `sqlServer` or a storage account's `blob`.

- Traffic to that IP goes straight to that resource over Microsoft's network.
- It works from peered VNets, from on-premises over ExpressRoute or VPN, and from anything that can route to the IP.
- It is tied to one resource, so nobody can use it to reach someone else's storage account.
- You pay per endpoint per hour and per GB of data. Check current pricing.

**Private Link service** works the other way. *You* are the provider.

- You put your own service behind a **Standard Load Balancer**, create a Private Link service on it, and share its alias (public name).
- A consumer, in another VNet or even another Microsoft Entra tenant, creates a private endpoint to your alias.
- Their traffic reaches you through NAT IPs (translated addresses) that you choose. So **overlapping address spaces do not matter**.

AetherCorp uses exactly this in month 6. A large retail customer wants to call the RoutePlan API privately from its own Azure tenant, without peering.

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
| Public endpoint still needed | Yes | No, you can disable it | Not applicable |
| DNS changes needed | None | Yes, this whole chapter | On the consumer side, for your custom name |
| Protection against copying data out | Partial, with service endpoint policies | Strong: tied to one resource | Not applicable |
| Cost | Free | Per hour plus per GB | Per hour plus per GB on the consumer's endpoint |

> **AZ-305 exam tip:**
>
> - "Access from on-premises over ExpressRoute", "must not traverse the public internet" or "disable public access" means **private endpoint**.
> - "Simplest, no extra cost, from Azure VNets only" means **service endpoint**.
> - "Expose our own service to customers in other tenants with overlapping IPs" means **Private Link service**.

**Worked example: AetherCorp's first five decisions**

| Resource | Who reaches it | Choice |
|---|---|---|
| `aether-sql` | RoutePlan, WareFlow, Leeds ERP | Private endpoint: Leeds needs it, and the audit wants public access off |
| WareFlow's log archive storage | One subnet in one spoke, no compliance rule | Service endpoint plus a VNet rule: free and no DNS work |
| Key Vault for RoutePlan | App Service in the spoke, plus build agents | Private endpoint, public access disabled |
| RoutePlan API for the retail customer | Another tenant with overlapping ranges | Private Link service on an internal Standard Load Balancer |
| Public tracking website | The internet | None of these: Front Door, in [Chapter 5](#az-load-balancing) |

> **Boundary check:** a private endpoint makes the **path** private. It does not check who anyone is. Anything that can route to `10.110.4.5` can try to log in. So NSGs and identity still matter. It also works in one direction only: the resource cannot use the endpoint to start connections into your network.

**Edge cases and exceptions:**

- **Turning on a service endpoint changes the source IP.** The service then sees the subnet's private address, not the VM's public one. So an existing IP firewall rule for the VM's public IP stops matching. Add the VNet rule before you turn on the endpoint.
- **Your Private Link service sees NAT addresses.** Your NAT IPs replace the consumers' real IPs. If the RoutePlan API needs the caller's address for logs or rate limits, turn on the TCP proxy protocol option on the Private Link service. The back end must understand it (check the current docs).

### Anatomy of a private endpoint

**In plain English:** a private endpoint is a network card with a private address, plugged into your subnet. Its other end is connected to one Azure resource.

When Rahul created the endpoint, Azure did four things:

1. **Created a NIC** (network card) in `snet-pe`, with a private IP (`10.110.4.5`). Azure can choose the IP, or you can set a fixed one. Fixed IPs make firewall rules and DNS records easier to understand.
2. **Created a connection** from that NIC to the target resource and sub-resource (the **group ID**, here `sqlServer`). Some resources need several endpoints. A storage account needs a separate one for each of `blob`, `file`, `queue`, `table`, `dfs` and `web` that you use. A Data Lake Storage account usually needs both `blob` and `dfs`.
3. **Asked for approval.** If the person creating the endpoint has rights on the target, it is approved automatically. Otherwise the connection stays **Pending** until the resource owner approves it. A customer's endpoint to your Private Link service works the same way.
4. **Added a `/32` route** (a route for one address) for `10.110.4.5` into the VNet and its peered VNets, with next hop type `InterfaceEndpoint`. That route matters later, when we talk about firewalls.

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

None of these four steps change DNS by default. DNS is the fifth step, and you have to ask for it.

**Worked example:** the data team asks for "a private endpoint for the analytics lake". The account is a Data Lake Storage account. Their Spark jobs use the `dfs` endpoint, but their Power BI gateway reads through `blob`.

With only a `dfs` endpoint, the Spark jobs work. The Power BI gateway still resolves `blob` to the public address, and fails as soon as public access is disabled. They need two endpoints, two zone groups and two records, in two different zones.

> **Boundary check:** an endpoint is tied to one resource and one sub-resource. It does not follow the resource if it moves. It does not cover a sub-resource that you did not ask for. It does not replace the resource's own access controls.

**Edge cases and exceptions:**

- **A recreated endpoint gets a new IP.** Say you delete and recreate the endpoint with a dynamic IP. Then any firewall rule or hand-made record with the old IP is out of date. Use fixed IPs, or zone groups and rules based on domain names.
- **Pending looks like an outage.** A connection that waits for approval passes no traffic. It gives no error except a timeout. Check the connection state before you debug DNS.
- **The target is deleted.** The endpoint goes to Disconnected but stays, and so does its record. Delete the endpoint too. Otherwise a later resource with the same name resolves to a dead IP.

### The privatelink CNAME chain

**In plain English:** when a resource gets a private endpoint, Azure adds an extra step to its public name. People outside follow it back to the public address. People inside, with the right private zone, stop at the private address.

**The everyday analogy:** a sign on a shop door: "Now trading at Unit 4, round the back." The public follow it round to the same old cash desk. Staff have a key card that opens a side door that the sign also points to. Everyone reads the same sign. What happens next depends on what you carry.

This is what happens when a laptop on the public internet resolves the name *after* the private endpoint exists. Azure changed the public DNS chain when the endpoint was created: it added a `privatelink` step.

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

Now take the same query from a place that can see a Private DNS zone called `privatelink.database.windows.net`. Azure DNS follows the first CNAME. It notices that here it owns `privatelink.database.windows.net` *privately*. It looks up `aether-sql` in that zone and returns the A record `10.110.4.5`. The chain stops there and never reaches the public gateway name.

> **Aha!** The client always asks for the *public* name. Connection strings, TLS certificates and SDKs all keep using `aether-sql.database.windows.net`. Never put `privatelink` in a connection string. The certificate is not issued for the `privatelink` name. Also, it breaks the split-horizon design for anyone outside.

> **Watch out!** Never create a Private DNS zone called `database.windows.net` or `blob.core.windows.net`. For any linked VNet, that zone would claim *every* SQL server or storage account in the world. Every name that you had not added would return NXDOMAIN ("does not exist"). That includes your partners' resources and Microsoft's own endpoints. Always use the `privatelink.` zone names that Microsoft documents.

#### Edge case: the partner's storage account that vanished

The same trap has a quieter form. AetherCorp's VNets resolve through a hub linked to `privatelink.blob.core.windows.net`.

1. A carrier partner, in its own tenant, adds a private endpoint to **its** storage account.
2. Now the public chain for `carrierdocs.blob.core.windows.net` points (CNAME) to `carrierdocs.privatelink.blob.core.windows.net`.
3. Azure DNS in the hub sees a linked zone with that name. It looks for `carrierdocs`, finds nothing and returns NXDOMAIN.
4. WareFlow's nightly download from the partner breaks, although nothing changed at AetherCorp.

There are two fixes. One is the private DNS zone link's **fallback to internet** setting. It resolves publicly when the private zone has no record (check the current docs for availability). The other is a specific record or forwarding rule for that partner name.

> **Mini-challenge:** Amit asks why AetherCorp cannot simply add a wildcard `*` record to `privatelink.blob.core.windows.net` that points to the public blob gateway. That would fix the partner problem for every account at once. What goes wrong?

<details><summary>Answer</summary>

A wildcard answers for **every** name that has no record of its own. That includes AetherCorp's own accounts whose endpoint records are not created yet, or were deleted by mistake. Those would silently resolve to a public IP and fail once public access is off.

That hides the real fault (a missing zone group). The narrow, documented answer is the link's fallback-to-internet setting, or records for the few partner names you depend on.

</details>

These are the common zones that AetherCorp creates centrally:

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

Some services need several zones. Azure Monitor Private Link Scope uses a whole set of them, with effects across the VNet. Always check the current "Azure private endpoint DNS zone values" page before you create a zone. It is long, and it changes.

> 🔗 **Workload deep dive:** why should apps keep data stores off the internet? The Services track explains in [Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet). For AI workloads, the Azure AI Playbook's [network: private by default](#azure-production/h-network-private-by-default) uses the same pattern for Foundry and Azure OpenAI.

### Private DNS zones, VNet links and 168.63.129.16

**In plain English:** Azure's built-in DNS gives each VNet its own view of private names. A "link" adds a private zone to one VNet's view. Peering two VNets does not join their views.

**The everyday analogy:** every office floor has its own copy of the internal phone list. Linking a zone adds a page to one floor's copy. A corridor between two floors (peering) lets people walk across, but it does not copy the page. But a floor can "borrow" another floor's list. Somebody phones a colleague there and asks them to look it up. A central resolver does exactly that.

Every VNet that uses Azure's built-in DNS sends queries to `168.63.129.16`, the platform's virtual IP. Behind that address is Azure's resolver. It answers **from the view of each VNet**:

1. If a Private DNS zone that matches the name is **linked to the VNet the query came from**, answer from that zone.
2. Otherwise, resolve the name publicly.

A **virtual network link** is the only thing that makes a Private DNS zone visible to a VNet.

- Each link is for one zone and one VNet.
- A link has an optional **auto-registration** flag, which registers VMs' own host names. It is meant for your own VM zones, not for `privatelink` zones.
- A zone can be linked to many VNets, up to a limit per zone in the hundreds or low thousands (check current limits).
- A VNet can be linked to many zones.

"But the spoke is peered with the hub," says Amit. "So it sees the zone in the hub."

"It can reach the hub," says Ritu. "That's a road. The list of names is another thing, and nobody gave it to the spoke."

The key result: **peering shares routes, not DNS**. The App Service in the spoke asks `168.63.129.16` *from the spoke*, and no `privatelink.database.windows.net` zone is linked to the spoke. So Azure DNS resolves publicly and returns the public IP.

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

That is the "why". Now the two fixes, with their costs and benefits.

> **Boundary check:** a link only changes answers for queries that reach `168.63.129.16` **from that VNet**. It does nothing for clients that use custom DNS servers, and nothing for anything outside Azure. Linking is also all or nothing per zone name: you cannot link two zones with the same name to one VNet.

### Fix 1: link the zone to every spoke

This is the quickest fix, and Ritu applies it at 10:05. She adds a VNet link from `privatelink.database.windows.net` to the RoutePlan spoke. Queries from the spoke to `168.63.129.16` now see the zone. After a minute or so, when the App Service's DNS cache (stored answers) expires, RoutePlan resolves `10.110.4.5` and recovers.

It works when:

- the spoke uses **Azure's built-in DNS**, not custom DNS servers;
- you can keep the links complete. Every new spoke needs a link to every `privatelink` zone. With 30 zones and 40 spokes, that is 1,200 links. In time, the link limit per zone limits the design.

It does **nothing** for:

- a spoke with custom DNS servers, like WareFlow, which points to the Leeds domain controllers. Those VMs never ask `168.63.129.16` directly, so a link on their VNet is never used;
- Leeds, which is not a VNet at all.

Ritu finds exactly this at 10:15. She links the zone to the WareFlow spoke too, and nothing changes.

"RoutePlan needed one minute," says Kiran. "Why is WareFlow still red?"

"It never opens our list," says Ritu. "Its VMs ask the Leeds DCs (domain controllers), and the Leeds DCs ask the internet."

> **Boundary check:** Fix 1 is a good emergency fix and a bad way to run things. Each new spoke silently depends on someone remembering every zone. With 30 zones, the forgotten one is always the service that nobody has used yet.

### Fix 2: centralise resolution in the hub

**In plain English:** instead of giving every VNet its own copy of the phone list, you make everyone ask one place that already has it.

**The everyday analogy:** in a hotel, guests do not each get a city guide. They ring the reception desk, which has the only up-to-date one. But if the desk closes, nobody can find anything. That is why AetherCorp runs two.

The lasting fix is to make **every** client in Azure ask a resolver in the hub. Then every query is answered *from the hub's view*, where the zones are linked. There are three ways to put a resolver in the hub:

| Central resolver | How spokes use it | Notes |
|---|---|---|
| **Azure DNS Private Resolver**, inbound endpoint | Spoke VNets' DNS servers set to the inbound endpoint IP, for example `10.100.1.4` | Managed, zone-redundant where supported, no VMs to patch. The usual choice. |
| **Azure Firewall DNS proxy** (the firewall passes DNS queries on) | Spoke DNS set to the firewall's private IP. The firewall forwards to Azure DNS or to custom servers. | Also makes domain-name network rules consistent. The firewall becomes part of your DNS path, so size and monitor it. |
| **DNS server VMs** in the hub, such as domain controllers | Spoke DNS set to the VMs. The VMs forward to `168.63.129.16`. | Works, and is common where DNS with Active Directory already exists. You patch, scale and keep them available yourself. |

All three work for Azure clients, because the query to `168.63.129.16` finally comes *from the hub VNet*, which is linked. AetherCorp chooses **DNS Private Resolver**, with the firewall's DNS proxy forwarding to it, so domain-name rules and clients agree. The reasons:

- no VMs;
- it scales without anyone's help;
- it also solves the Leeds half of the problem, as you will see next.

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

This is how the two fixes compare:

| | Fix 1: link every spoke | Fix 2: central resolver in the hub |
|---|---|---|
| Works for spokes using Azure-provided DNS | Yes | Yes, once spokes point to the resolver |
| Works for spokes with custom DNS | No | Yes. The custom DNS forwards to the resolver, or is replaced by it. |
| Works for on-premises | No | Yes, through conditional forwarders to the inbound endpoint |
| Number of links to manage | Zones times spokes | Zones times hubs |
| Adding a new spoke | Must add a link to every zone | Set the spoke's DNS server to the resolver IP |
| Damage if something is wrong | One spoke | All spokes, so make the resolver highly available and monitored |
| Typical use | Small setups, or an emergency fix | The company standard, and the ALZ reference design |

> **Aha!** Only the resolver's VNet must be linked to the zones. Every other VNet borrows the hub's view by sending its questions there. "Link to the hub" is right, as long as every client asks the hub.

> **Watch out!** When you change a VNet's DNS servers, existing VMs do not notice until they renew their DHCP lease (automatic IP settings) or restart. App Service and other platform services pick up the change in their own time. Plan it as a change with a restart, not as a simple setting.

**Worked example:** on Wednesday, Ritu changes the WareFlow spoke's DNS servers from the Leeds DCs to the firewall's DNS proxy at `10.100.0.4` (illustrative). The 6 scale-set instances are restarted two at a time, so the DHCP change happens with no outage.

On each one, `nslookup aether-sql.database.windows.net` now returns `10.110.4.5`. `dc01.corp.aethercorp.internal` still resolves too, through the forwarding rules to Leeds. One setting changed, and both kinds of name work.

> **Boundary check:** a central resolver puts all the risk in one place. If the firewall's DNS proxy or the resolver is unhealthy, every spoke loses **all** name lookups, not only private names. Watch for DNS query failures at the firewall and the resolver. Deploy them in more than one zone and region.

**Edge cases and exceptions:**

- **App Service VNet integration.** App Service uses the integrated VNet's DNS servers, but only after the app restarts. Some app settings can override them. Check the app's real DNS settings after the change.
- **Turn on the firewall's DNS proxy first.** If spokes point to the firewall before its DNS proxy is on, queries go to an address that drops them.

> **Mini-challenge:** After Fix 2, Amit's team creates a new spoke for a proof of concept. It is peered to the hub, but nobody sets its DNS servers. A private endpoint for a Key Vault is in that spoke, and its A record is in the central `privatelink.vaultcore.azure.net` zone. From a VM in the new spoke, the vault name resolves to the public IP. Why, and what stops this happening again?

<details><summary>Answer</summary>

The new spoke still uses Azure's built-in DNS. So its queries go to `168.63.129.16` *from the new spoke*, where no `privatelink.vaultcore.azure.net` zone is linked.

Fix the spoke: set its DNS servers to the hub DNS address (the firewall's DNS proxy in front of the resolver), and restart the VMs.

Prevent it with a guardrail. The platform pipeline creates spokes with the DNS servers already set. An Azure Policy audits or denies landing-zone VNets where `dhcpOptions.dnsServers` is not the hub DNS address.

It was not Amit's fault. The platform let him miss a step that it should have done for him.

</details>

### Azure DNS Private Resolver: inbound, outbound and forwarding rulesets

**In plain English:** DNS Private Resolver is a managed DNS server in your hub. One side answers questions from spokes and Leeds using Azure's private view. The other side sends questions about Leeds names back to Leeds.

You deploy DNS Private Resolver into a VNet, normally the hub. It has two kinds of endpoint, and they solve opposite problems. Think of an embassy with two doors. Foreigners come in one door to ask about the country (inbound). The embassy sends its own questions abroad through the other (outbound).

**Inbound endpoints** receive DNS queries from outside the VNet's own Azure DNS view. That includes spokes pointed at it, Leeds through conditional forwarders, and anything else that can route to the endpoint's private IP. The inbound endpoint answers as if the query started in the resolver's VNet. For example, the ERP server in Leeds asks for `aether-sql`, and gets the same answer as the management VM in the hub.

First it uses linked Private DNS zones, then public DNS, and then the forwarding rulesets linked to that VNet.

**Outbound endpoints** send queries *out* to DNS servers that you name. **DNS forwarding rulesets** control them. A ruleset is a list of rules.

Each rule links a domain (with a dot at the end, such as `corp.aethercorp.internal.`) to up to six target DNS servers. You **link a ruleset to VNets**. For any linked VNet that uses Azure's built-in DNS, matching queries go out through the outbound endpoint to the targets.

"In and out, at the same desk?" asks Manoj. "Can't one endpoint do both?"

"No," says Ritu. "Inbound is for people who ask us. Outbound is for the questions that we ask Leeds. And each one wants a subnet of its own."

The published limits for a design review (check the current limits page before you depend on them):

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

> **Watch out!** Inbound and outbound endpoints each need their **own subnet**, and nothing else can share it. AetherCorp's hub `/22` reserves `10.100.1.0/28` for inbound and `10.100.1.16/28` for outbound, both in the IP plan from [Chapter 3](#az-hub-spoke). Adding resolver subnets to a full hub later is a painful week.

**Worked example: will one inbound endpoint cope?** With illustrative numbers:

- 400 Azure VMs, each doing 5 uncached lookups a second on average;
- plus Leeds forwarding 800 a second at its busiest;
- gives about 2,800 queries a second.

That is well inside the published figure of about 10,000 per endpoint. The firewall DNS proxy's cache also absorbs most repeated queries. AetherCorp still runs a second resolver in UK West, to survive failures, not for capacity.

> **Boundary check:** the resolver answers and forwards. It is not a full DNS server. You cannot host your own zones on it (use Private DNS zones). Forwarding rules apply only to queries resolved in a VNet linked to the ruleset.

**Edge cases and exceptions:**

- **NSGs on the endpoint subnets.** If you put an NSG on the inbound subnet, it must allow UDP and TCP 53 from Leeds and the firewall. Otherwise forwarded queries time out.
- **Changing inbound IPs.** Leeds forwarders point to an IP. Give the inbound endpoint a fixed address, as this chapter's Bicep does, so a new deployment does not break Leeds.

Together, AetherCorp's hybrid DNS design looks like this:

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

**In plain English:** a conditional forwarder is a rule on Leeds's DNS servers: "send questions about these names to Azure".

**The everyday analogy:** a company post room with a rule: "anything for the Azure office goes in the Azure bag", whatever is inside. The post room does not need to know every person in the Azure office. It only needs the right bag.

Leeds runs its DNS, linked to Active Directory, on its domain controllers. To make Leeds find private endpoints, Ritu's colleague in the Leeds infrastructure team adds **conditional forwarders** on the DCs. Each one says "for this domain, ask `10.100.1.4`". That is the inbound endpoint, which Leeds reaches over ExpressRoute private peering.

The question is *which* domain to forward. Microsoft's DNS guidance says to forward the **public service zone**, such as `database.windows.net`, `blob.core.windows.net` or `vaultcore.azure.net`, not the `privatelink.` zone. The reason:

- The client asks for `aether-sql.database.windows.net`.
- If Leeds forwards only `privatelink.database.windows.net`, the first query goes to the internet. Only the CNAME step comes to Azure.
- That works only if the Leeds DNS server follows the CNAME itself and applies the forwarder to the second name. Many servers do, but you depend on behaviour, not on design.
- If you forward the public zone, the whole chain goes to Azure. Azure resolves it the same way every time: private where you have an endpoint, public where you do not.

Check the current Microsoft table for the forwarder zone for each service.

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

Three details decide success:

1. **The route back.** Leeds must be able to route to `10.110.4.5`, and the ExpressRoute path must allow it. AetherCorp's firewall rules from [Chapter 3](#az-hub-spoke) must let Leeds reach the private endpoint subnet on 1433. "DNS works, but the TCP connection times out" is the typical next ticket.
2. **The forwarder must survive failures.** If the inbound endpoint is unreachable, Leeds cannot resolve *any* forwarded zone, even names of resources with no endpoint. AetherCorp deploys a second resolver in the UK West hub. The Leeds conditional forwarders list both inbound IPs, and Kiran adds "resolver unreachable" to the ExpressRoute failover drill (practice test).
3. **No loops.** Say Leeds forwards a zone back to the hub. Then never link a ruleset to the hub VNet that forwards the same zone (`database.windows.net`, or the wildcard `.`) to Leeds. The query would go back and forth until it times out.

**Worked example:** the Leeds infrastructure team adds the forwarder on Wednesday afternoon. On a domain controller it is one command (shape only; check your Windows Server version):

```powershell
# Forward the public service zone, not the privatelink zone, to both hub inbound endpoints
Add-DnsServerConditionalForwarderZone -Name "database.windows.net" `
  -MasterServers 10.100.1.4, $ukWestInboundIp -ReplicationScope "Forest"
```

Replicating to the forest means every DC in Leeds gets it. So the ERP server gets the same answer from any DC it asks. At 16:20 the ERP server resolves `10.110.4.5`. At 16:25 someone runs the matching job again by hand, and it succeeds over ExpressRoute.

> **Boundary check:** forwarding `database.windows.net` sends **every** Azure SQL lookup from Leeds to Azure, including partners' public servers. That is fine while ExpressRoute and the resolver work. If the resolvers in both hubs fail, Leeds cannot resolve any of them. So there are two inbound endpoints in two regions.

**Edge cases and exceptions:**

- **Partner resources with their own private endpoints** can return NXDOMAIN, as in Azure. The fallback-to-internet setting on the hub's zone link covers Leeds too, because Leeds sees the hub's view.
- **Cached bad answers.** A Leeds DNS server may have stored "not found", or a public answer, before the forwarder existed. It keeps giving it until the cache expires. Clear the server cache after you add forwarders.
- **Forwarders on the wrong servers.** Branch offices with their own DNS, or laptops on a VPN with split DNS, need the same forwarders. Otherwise they resolve publicly.

### Azure to on-premises: the outbound endpoint and rulesets

**In plain English:** this is the other direction. Azure machines ask about Leeds names, and the resolver passes those questions to the Leeds DNS servers.

Azure VMs also need to resolve Leeds names. For example, WareFlow's domain-joined servers must find `dc01.corp.aethercorp.internal`. That is why, before month 3, WareFlow's VNet pointed straight to the Leeds DCs. So every query, including private endpoint names, went to Leeds.

With the resolver it is cleaner. A forwarding ruleset has one rule: `corp.aethercorp.internal.` goes to `172.16.1.10:53` and `172.16.1.11:53`. The ruleset is linked to the hub VNet. Spokes send everything to the hub, through the firewall's DNS proxy and then the inbound endpoint. The hub's Azure DNS view applies the ruleset:

- company names go out through the outbound endpoint to Leeds;
- `privatelink` names come from the linked zones;
- everything else resolves publicly.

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

> **Aha!** You can link a ruleset to the hub only, with spokes pointing at the hub. Or you can link it directly to each spoke that still uses Azure's built-in DNS. The second option is "Fix 1" again, for forwarding rules instead of zones. Pick one model for everything and write it down. Mixed models cause 2 a.m. incidents.

> **Boundary check:** a forwarding rule sends questions, but it cannot make Leeds answer. If the Leeds DCs are down or ExpressRoute is cut, company names fail in Azure too. Some names are needed by Azure workloads during a Leeds outage, such as their own service names. Keep those in zones hosted in Azure, not in `corp.aethercorp.internal`.

> **Mini-challenge:** To "make Leeds names work everywhere", someone adds a ruleset rule for `.` (every name). It points to the Leeds DCs and is linked to the hub. What breaks first?

<details><summary>Answer</summary>

Private endpoint resolution breaks everywhere. Every query from the hub view, including `aether-sql.database.windows.net`, now goes to Leeds. Leeds forwards `database.windows.net` back to the hub's inbound endpoint.

That is a loop, and it times out. Even without the loop, Leeds would answer from the public internet and miss the private zones. Forward only the domains that Leeds owns, such as `corp.aethercorp.internal.`.

</details>

### Centralised zones, and Azure Policy to fill them

**In plain English:** the central zones only help if every endpoint's record goes into them. Policy makes that automatic, and blocks the shortcuts that create extra copies.

**The everyday analogy:** a city's land register. A house only officially exists when it is in the central register. A builder who keeps their own notebook of addresses does not help anyone looking for the house. Policy is the rule that the council registers every new house centrally, whether the builder remembers or not.

Fix 2 only works if every private endpoint's A record goes into the **central** zone, and nowhere else. For example, one Key Vault with its record in a second zone is private for its own team, and public for everybody else. Without guardrails, two things go wrong:

- **Extra zones appear.** In the portal, "integrate with private DNS zone" by default creates a *new* `privatelink.database.windows.net` zone in the workload's resource group. Now there are two zones with the same name. The spoke's zone is linked to nothing useful, and the central one has no record.
- **Old or missing records.** Someone creates an endpoint with DNS integration off, or adds an A record by hand. Later the endpoint is recreated with a new IP, and the hand-made record still points to the old one.

The Azure Landing Zones reference design solves both with policy. AetherCorp uses it, building on [Chapter 2](#az-governance-policy):

1. **Deny** creating Private DNS zones whose names start with `privatelink.` anywhere except the Connectivity subscription.
2. **DeployIfNotExists** (deploy what is missing) on every private endpoint, by service and group ID. If the endpoint has no **private DNS zone group** that points to the central zone, deploy one. A zone group is a child resource of the endpoint. It tells Azure to manage the A record in the named zone: create it with the endpoint and delete it with the endpoint.
3. **Remediation tasks** (fix runs) apply the DINE policy to endpoints that existed before the assignment.

```mermaid
flowchart LR
  DEV["Workload team creates<br/>Private Endpoint in spoke"] --> ARM["Resource Manager<br/>endpoint created"]
  ARM --> POL["Azure Policy<br/>deployIfNotExists"]
  POL -->|"managed identity deploys"| ZG["Private DNS zone group<br/>on the endpoint"]
  ZG -->|"writes A record"| ZONE["Central Private DNS Zone<br/>Connectivity subscription"]
  DENY["Azure Policy deny"] -.->|"blocks privatelink zones in spokes"| DEV
  ZONE -.->|"linked to hub"| HUB["Hub Virtual Network<br/>with DNS Private Resolver"]
```

Two details that both the exam and real life test:

- **DINE runs after the resource provider succeeds.** Azure Policy checks `deployIfNotExists` only after the private endpoint exists, and the deployment then takes some time. So for seconds or minutes, the endpoint has no DNS record. A pipeline that deploys and then tests at once should wait for the zone group. Or it can create the zone group itself in IaC. The policy then finds it compliant and does nothing.
- **The policy's identity needs rights on the zones.** The DINE assignment has a managed identity. It needs a role that can write zone groups on the endpoint and records in the central zones. This is usually **Network Contributor** or **Private DNS Zone Contributor** on the zones' resource group. A missing role assignment is the most common reason why "the policy did nothing".

ALZ ships built-in and custom definitions for this pattern for dozens of services. Check the current ALZ library before you write your own for each service.

**Worked example:** in month 5, the deny policy is not yet assigned to a new subscription.

1. A developer creates a Key Vault endpoint in the portal and leaves "integrate with private DNS zone" on its default.
2. The portal creates a new `privatelink.vaultcore.azure.net` zone in the workload's resource group, links it to the spoke and puts the record there.
3. The DINE policy sees a zone group and is satisfied.
4. Resolution through the hub returns the public IP, because the central zone has no record.

The clean-up:

- delete the extra zone and its link;
- replace the zone group so it points to the central zone;
- assign the deny policy to the new subscription in the vending pipeline.

> **Boundary check:** DINE checks that **a** zone group exists, not that it points to the **right** zone, unless its existence condition says so. Add the zone ID to the existence condition. Or add an audit for zone groups that point outside the Connectivity subscription.

**Edge cases and exceptions:**

- **Endpoints for one resource in two regions.** Both register in one central zone with the same record name, and they overwrite each other. Use one endpoint per resource per DNS scope, as "When NOT to use it" says.
- **Services with several zones.** Some sub-resources need records in more than one zone. You need a DINE per zone name, or a policy that writes several zone settings. Check the ALZ definitions for that service.

### Private endpoint network policies: NSGs and UDRs

**In plain English:** by default, a private endpoint ignores the subnet's firewall rules and route table. A subnet setting turns them on. Then you can control who reaches the endpoint and force traffic through the firewall.

For years, NSGs and UDRs did not apply to private endpoints at all. Now they can, controlled per subnet by the `privateEndpointNetworkPolicies` property:

| Value | Effect |
|---|---|
| `Disabled` (default) | Neither NSGs nor UDRs apply to private endpoints in the subnet |
| `NetworkSecurityGroupEnabled` | NSGs apply. UDR behaviour does not change |
| `RouteTableEnabled` | UDRs can override private endpoint routes. NSGs do not apply |
| `Enabled` | Both apply |

AetherCorp sets `Enabled` on every `snet-pe` subnet. Then the NSG can limit who reaches the SQL endpoint on 1433. For example: only the RoutePlan app subnet, the WareFlow subnet and Leeds through the firewall.

The routing detail catches almost everyone. A private endpoint adds a **`/32` route** for its IP into its VNet and peered VNets. A `/32` is the most exact route possible, so it beats your `0.0.0.0/0` UDR by longest prefix. For example, the route to `10.110.4.5` names one house, and `0.0.0.0/0` names the whole world. The house wins. To force traffic to a private endpoint through the firewall:

1. Turn on the route-table policy on the endpoint's subnet.
2. In the client's route table, add a UDR to the firewall. Its range must be **at least as broad as the endpoint VNet's address range**, for example `10.110.0.0/20`.

**A `0.0.0.0/0` route does not override the `/32`.**

> **Watch out!** When you send private endpoint traffic through Azure Firewall, make the return path match too. Microsoft's guidance is that the firewall should **SNAT** (change the source address of) traffic to private endpoints. Application rules SNAT by default. Network rules to private ranges do not, unless you set it. Check the current docs for the recommended setting before you depend on either.

**The everyday analogy:** the `/32` route is like a car navigator that knows one exact house number. Your "everything goes through the checkpoint" rule (`0.0.0.0/0`) is a vague instruction like "go south". The exact address always wins. To beat it, your rule must be about the whole street (the VNet range). And the street must have agreed to obey local signs (route-table network policies).

**Worked example:** RoutePlan's route table sends `0.0.0.0/0` to the firewall. Traffic to `10.110.4.5` in the same VNet still goes directly, because the `/32` wins. Ritu turns on `RouteTableEnabled` (part of `Enabled`) on `snet-pe`.

She adds `10.110.0.0/20 → firewall` to the client subnets' route table. Now the broader route overrides the endpoint's route. Traffic crosses the firewall, the firewall changes the source address, and the firewall log shows every connection to SQL by source.

> **Boundary check:** sending endpoint traffic through the firewall adds delay, firewall cost and SNAT port use to every database call. Do it when you need inspection or central logs. When you only need to limit sources, an NSG on the endpoint subnet is enough.

**Edge cases and exceptions:**

- **The route covers the client's own subnet too.** A `10.110.0.0/20` route on a subnet inside that range also sends traffic inside the VNet to the firewall. Put route tables only on the subnets that need inspection, and check that the firewall allows that traffic.
- **NSGs need the right source.** After SNAT, the endpoint sees the firewall's address, not the client's. NSG rules on `snet-pe` must allow the firewall subnet.

### Disabling public network access, the right way round

**The everyday analogy:** do not close the old road until the new bridge is open and you have watched the traffic use it. If you close first and build later, villages are cut off.

Rahul did the right things in the wrong order. This is the safe order for every PaaS resource:

1. **DNS first.** Central zones exist and are linked to the hub. Every spoke points to the hub resolver. Leeds forwards the service zone to the inbound endpoint.
2. **Endpoint second**, with a zone group, created by IaC or caught by policy.
3. **Prove it from every client location**: each spoke, Leeds, and any build agents and admin PCs. Use the checks later in this chapter. A passing test from the hub proves nothing about the spokes.
4. **Watch the traffic move.** Many services show connections by source in their logs or metrics. When public connections drop to zero, the private path carries everything.
5. **Then disable public network access** (`publicNetworkAccess: Disabled`). Add an Azure Policy that denies turning it on again, with an exemption process for real exceptions.

A few notes for particular services. Check all of them against current docs:

- **Azure SQL**: with public access disabled, the server's firewall rules, including "allow Azure services", no longer apply.
- **Storage**: `publicNetworkAccess` and `networkAcls.defaultAction` affect each other. "Trusted Microsoft services" exceptions let some Azure services reach the account through the public endpoint, even when everything else is locked. Understand what they cover before you tick them.
- **Key Vault**: the same pattern applies, plus the trusted-services exception.
- **Network Security Perimeter** is a newer way to group PaaS resources inside a logical boundary. It helps with PaaS-to-PaaS traffic that private endpoints do not cover well. Check its current GA status and supported services before you design around it.

**Worked example:** on the second attempt, Rahul watches the SQL audit logs from Monday to Thursday.

| When | What he sees or does |
|---|---|
| Monday | Connections arrive on the public endpoint from three sources |
| Wednesday | Only one source: a build agent in a hosted pool with no VNet |
| Next | He moves that pipeline to his own (self-hosted) agents in the spoke, and waits a day with zero public connections |
| Thursday 08:00 | He disables public access. Nothing breaks, because nothing was still using the road he closed |

> **Boundary check:** disabling public access stops connections to the public endpoint, not every path to the data. You must still review trusted-service exceptions, other private endpoints to the same resource from other VNets, and control-plane actions (export, backup to a storage account).

**Edge cases and exceptions:**

- **Tools that run outside your network.** Examples are a hosted build agent, an online reporting tool and a support engineer's laptop. Each needs a private path or a written exception before the change.
- **An owner turns it back on.** Without a deny policy, a resource owner can turn public access on during an incident and forget it. The deny policy, with an exemption process, makes this visible.

> 🔗 **Workload deep dive:** DNS caching and TTLs (how long an answer is kept) in clients can delay a change like this. Some runtimes keep answers far longer than the record's TTL. The System Design track covers this in [DNS TTL choices](#sd-networking/h-dns-ttl-choices). How resolvers and records work is in [DNS: the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book).

### Network security perimeter: a fence around your PaaS services

A private endpoint controls traffic from your VNet **to** one service. It does not control what that service talks to next. A **network security perimeter** (NSP) does. It's a logical boundary around PaaS resources, the managed services that live outside your VNet, such as Storage and Key Vault.

**An everyday example:** a business park has one fence around several buildings, so staff walk between them freely. Visitors and parcels pass the gate only when they're on the list.

It works like this:

1. You create a perimeter and one or more **profiles** (sets of access rules).
2. You **associate** resources with a profile. Resources inside the same perimeter can reach each other.
3. Public traffic from or to outside needs a rule. Inbound rules name IP ranges, subscriptions or service tags. Outbound rules name host names.
4. Traffic through private endpoints is still allowed without extra rules.

Each association runs in one of two access modes, shown in this table.

| Mode | What it does | When to use it |
|---|---|---|
| Transition (the default, once called Learning) | Records what would happen, so you can see real traffic | First, for long enough to see monthly jobs |
| Enforced | Denies public traffic unless it stays inside the perimeter or matches a rule | After you've read the logs and written the rules |

**Worked example:** AetherCorp puts a Key Vault and a storage account in one perimeter in Transition mode. The access logs show an unknown outbound call from the storage side to a test account. The team removes that job, adds an inbound rule for the office IP range, and only then switches to Enforced.

**When to use it, and when not.** Use it to stop data leaving through a managed service, which NSGs and firewalls never see. Use it with private endpoints, not instead of them. Don't use it for a service that isn't supported yet. Support is added service by service, and some are still in preview, so check the current list.

**The mistake people make:** switching to Enforced on day one. Callers that sign in with a SAS token (a signed link) are rejected inside the perimeter and by subscription rules. Azure Backup also doesn't work with a storage account that is in a perimeter. Test both before you enforce.

### A service tag allows other people's accounts too

A service tag is a named list of Azure IP address ranges. `Storage`, for example, covers the public addresses of the storage service. It doesn't mean "our storage accounts". It includes accounts that belong to any other customer of Azure.

So an outbound rule that allows the `Storage` tag on port 443 opens a way out. Someone on a server can copy data to an account in their own tenant, and the network security group sees an allowed destination. A regional tag such as `Storage.UKSouth` narrows the region, not the owner. Service endpoints add a catch: their routes can send this traffic straight to the service, past your firewall.

**What to do.** Reach your own accounts through private endpoints, and then deny general outbound access to the tag. Send the rest of the traffic through the firewall, and allow exact account host names. Where a service endpoint must stay, add a service endpoint policy, which limits it to the storage accounts you list. Check which services support such policies. Also remember that a private endpoint protects the path to your account. It doesn't block paths to anyone else's.

The drawing shows the difference.

```mermaid
flowchart LR
  VM["Server in spoke"] --> PE["Private endpoint"]
  PE --> OURS["Our storage account"]
  VM --> FW["Firewall: named hosts only"]
  FW -->|"not on the list"| NO["Denied"]
```

**How to see that it works.** From a test server, try to reach a harmless storage account outside your list, in a test tenant that you own. The request should fail, and the deny should appear in your logs. Then confirm that your own account still resolves to a private IP address and still works.

### Limits that bite at scale

Nobody meets these limits in the first month. For example, one resolver endpoint is plenty for 2,800 queries a second, and too small for 12,000. Check the current limits pages before you put a number in a design:

- **Azure DNS query rate.** `168.63.129.16` limits queries per second per VM, to about a thousand. A client that asks constantly and does not cache can hit it. It looks like random DNS timeouts.
- **Resolver throughput.** About 10,000 QPS (queries per second) per inbound or outbound endpoint. A busy company sending everything through one inbound endpoint needs a second endpoint, or caching in the firewall's DNS proxy.
- **Private DNS zone limits.** VNet links per zone, records per zone and zones per subscription all have limits. Fix 1 at large scale hits the link limit long before the others.
- **Private endpoints per VNet** and per subscription have limits too, in the high hundreds to low thousands. Check current limits if you plan an endpoint per microservice.
- **SNAT on the firewall** for private endpoint traffic uses ports like any other SNAT, as covered in [Chapter 3](#az-hub-spoke).
- **ExpressRoute FastPath for private endpoints** is limited GA and only on ExpressRoute Direct. With a standard circuit, private endpoint traffic from Leeds goes through the ExpressRoute gateway. So size the gateway for it.
- **Cross-region endpoints.** A private endpoint can be in a different region from its resource. Traffic between them is charged as transfer between regions. That was one of the charges Seema found in [Chapter 8](#az-cost).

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

Not every service needs a private door. Each one costs money, and each one brings a name that somebody must look after.

> [!IMPORTANT]
> Set up DNS first, then the endpoint. Test from every client location before you turn off public access.

### When to use it

"Then let's give everything a private endpoint," says Sanjay. "One rule, no discussion."

"Also the log archive that one subnet uses?" asks Seema. "I'd pay per hour and per GB for that one. The service endpoint is free."

Use **private endpoints** when:

- a compliance or contract rule says data services must not be reachable from the internet. That was AetherCorp's red line in the audit list;
- on-premises systems need private access to PaaS over ExpressRoute or VPN;
- you need protection against data being copied out, because an endpoint is tied to one resource, not a whole service;
- you want to disable public network access completely and prove it with policy.

Use a **central resolver** (DNS Private Resolver in the hub) when:

- you have more than a few spokes, any custom DNS, or any on-premises clients that need private endpoint names;
- you want new spokes to "just work" with one DNS setting instead of dozens of links.

Use **Private Link service** when:

- you are the provider, and consumers in other VNets or tenants need private access, especially with overlapping addresses.

### When NOT to use it

- **A private endpoint for a resource that is only used from one VNet, with no compliance rule**, when a **service endpoint** would do. Service endpoints are free and need no DNS work. They are a good answer for simple access from one VNet.
- **Fix 1 across a whole company.** Linking every zone to every spoke works in a lab. With dozens of spokes and services it becomes impossible to manage, and hits limits.
- **DNS server VMs that you build only to forward to `168.63.129.16`.** DNS Private Resolver does that job with no VMs. Keep VMs only where DNS with Active Directory already exists and you have a reason.
- **Private endpoints for public websites.** A site that must be public belongs behind Front Door or Application Gateway ([Chapter 5](#az-load-balancing)). Front Door Premium can reach a private origin (back-end server) through Private Link. That is different from making the site itself private.
- **A private endpoint per microservice to the same resource.** One endpoint per resource per DNS scope is the sensible default. Several endpoints for one resource in different VNets, all registering in one central zone, overwrite each other's A record.

### Hard boundaries, quotas and limits

Check current limits before you depend on any number here.

| Boundary | What bites | Pillar |
|---|---|---|
| **DNS doesn't follow peering** | A zone linked to the hub is invisible to spokes that query Azure DNS themselves | Reliability |
| VNet links only affect Azure-provided DNS | Spokes with custom DNS ignore zone links on their own VNet | Reliability |
| One zone name per VNet | You cannot link two zones with the same name to one VNet. So extra `privatelink` zones block central designs | Operational Excellence |
| Policy DINE timing | Zone groups appear after the endpoint is created, so expect a short time with no record | Operational Excellence |
| Policy identity rights | DINE does nothing if its identity cannot write to the central zones | Security |
| Resolver limits | 5 inbound and 5 outbound endpoints per resolver. 2 rulesets per outbound endpoint. 1,000 rules and 500 VNet links per ruleset. 6 targets per rule. About 10k QPS per endpoint | Performance Efficiency |
| Resolver subnets | Used only by the resolver, `/28` to `/24` | Operational Excellence |
| Private endpoint `/32` routes | Beat `0.0.0.0/0`. To override, you need network policies on the endpoint subnet plus a UDR at least as broad as the VNet prefix. | Security |
| Network policies default | `Disabled`: NSGs and UDRs do not apply to endpoints unless you turn them on | Security |
| Azure DNS per-VM QPS | Clients that ask constantly without caching see timeouts | Reliability |
| FastPath for private endpoints | Limited GA, ExpressRoute Direct only | Performance Efficiency |
| DHCP lease | VMs keep old DNS servers until the lease renews or they restart | Operational Excellence |

### Mapping to the Well-Architected pillars

| Pillar | Decision | Why |
|---|---|---|
| **Security** | Private endpoints, public access disabled by policy, NSGs on endpoint subnets | Removes the path from the internet to the data and limits who can reach it |
| **Reliability** | Central resolver in two hubs, Leeds forwarders to both, DNS checks in DR drills | Every data path now depends on DNS |
| **Operational Excellence** | Central zones, DINE zone groups, spokes created with DNS settings | Removes the manual steps that caused the 9 a.m. outage |
| **Cost Optimisation** | One endpoint per resource, same-region endpoints, service endpoints where they are enough | Endpoints cost per hour and per GB, and cross-region ones add transfer costs. See the [architectural cost levers](#ea-finops/h-the-architectural-cost-levers). |
| **Performance Efficiency** | Resolver endpoints sized for QPS, DNS proxy caching, FastPath where available | Every connection starts with a lookup |

"The dot at the top left covers the most and needs the least work," says Kiran. "Why did we start at the bottom?"

"Everybody does," says Ritu. "One zone, one link, one test in the hub. It looks finished."

The positions are illustrative.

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

Look for one word first: on-premises. If it's in the requirement, a service endpoint can't be the answer.

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "On-premises apps must reach Azure SQL privately over ExpressRoute" | A private endpoint, plus conditional forwarders from on-premises DNS to a DNS Private Resolver inbound endpoint | Service endpoints do not work from on-premises. Without forwarders, on-premises gets the public IP. |
| "Restrict access to a storage account to one VNet, minimal cost, no on-premises access" | A service endpoint with a VNet rule, plus service endpoint policies if copying data out matters | Private endpoints add cost and DNS work that are not needed |
| "Expose our SaaS API privately to customers in their own tenants, address spaces may overlap" | A Private Link service behind a Standard Load Balancer | Peering and VPN need ranges that do not overlap, and give wide network access |
| "Spokes peered to the hub must resolve private endpoints, minimal ongoing administration" | DNS Private Resolver in the hub, with the spokes' DNS set to the inbound endpoint or the firewall DNS proxy | Linking every zone to every spoke multiplies links and does not work for custom DNS |
| "Azure VMs must resolve on-premises AD names without custom DNS VMs" | A DNS Private Resolver outbound endpoint with a forwarding ruleset | DNS VMs work but add patching and availability work |
| "Ensure every new private endpoint gets the correct DNS record automatically" | An Azure Policy `deployIfNotExists` that creates zone groups to central zones, plus a deny on `privatelink` zones in spokes | Manual records go out of date. Portal defaults create extra zones. |
| "Inspect traffic from spokes to private endpoints with Azure Firewall" | Network policies on the endpoint subnet, plus UDRs at least as broad as the endpoint VNet prefix, with SNAT on the firewall | A `0.0.0.0/0` UDR does not override the endpoint's `/32` route |
| "Restrict which subnets can reach a private endpoint" | An NSG on the endpoint subnet with `privateEndpointNetworkPolicies` enabled | With the default `Disabled`, NSGs do not apply to endpoints |
| "Disable all internet access to PaaS data services across the estate" | Private endpoints plus a deny policy on `publicNetworkAccess` | Resource owners can change firewall rules on a public endpoint |

> **AZ-305 exam tip:** An answer that says "create a Private DNS zone named `database.windows.net`" is wrong. So is an answer that links the zone only to the VNet with the endpoint, while clients are in other VNets with no central DNS. The right answers use the `privatelink.` zone. They link it where queries start, or send queries to where it is linked.

## Infrastructure as code

Rahul's Monday must not depend on Rahul's memory. So the zones, the endpoints and the rules become code, and policy does the step that somebody forgets.

AetherCorp's platform pipeline deploys the central zones and the resolver into the Connectivity subscription. Workload pipelines deploy private endpoints with zone groups. **Shape only — check the current API version** and argument names before use. [Chapter 6](#az-iac) covers how these modules are versioned and released.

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

> **Watch out!** The workload pipeline's identity needs permission to join the zone group to a zone in *another* subscription. An example is Private DNS Zone Contributor on the zones' resource group, with a scope as narrow as you can. You may not want workload identities to have any rights on the Connectivity subscription. Then leave the zone group out of workload IaC. Let the DINE policy create it with its own identity.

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

The spoke module from [Chapter 3](#az-hub-spoke) then sets `dhcpOptions: { dnsServers: [ hubDnsIp ] }` on every spoke VNet. Here `hubDnsIp` is the address of the firewall's DNS proxy. If you do not use the proxy, it is the inbound endpoint.

### Terraform: the same pieces

AzureRM 5.x is current, GA since 28 July 2026. It does not register resource providers automatically by default. Shape only; check the provider docs.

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

This is the shape of one DINE definition, for Azure SQL. ALZ ships similar ones for many services. Use those before you write each one by hand. Shape only.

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

The role ID shown is the built-in Network Contributor role. Assign the policy on the Landing zones management group. Then give its managed identity rights on the central zones' resource group in the Connectivity subscription. [Chapter 2](#az-governance-policy) explains how assignment and remediation work.

### Diagnostics: nslookup, dig and az CLI

When the next "it can't connect to SQL" ticket arrives, work through it in this order. For example, if the name already gives the private IP, nobody needs to open the DNS zones:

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

These commands answer each question:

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

> **Try this yourself:** In a lab with a hub and one spoke:
>
> 1. Create a storage account with a blob private endpoint.
> 2. Link `privatelink.blob.core.windows.net` to the hub only.
> 3. From a VM in the spoke, run `nslookup` on the account's blob name. Note the public IP.
> 4. Set the spoke's DNS servers to a resolver inbound endpoint in the hub.
> 5. Restart the VM and run it again.
>
> You have now reproduced and fixed AetherCorp's Monday.

> **Mini-challenge:** A teammate edits the Terraform hub link to `registration_enabled = true`, "so our VMs show up in DNS too". What happens when it is applied?

<details><summary>Answer</summary>

A VNet can have auto-registration on for only **one** private DNS zone. With `for_each` over several zones, one link succeeds and the others fail. Worse, the one that succeeds starts writing VM host names into a `privatelink` zone, where they do not belong.

Keep registration off on every `privatelink` link. If you want VM names registered, link the hub to a separate zone of your own with registration on.

</details>

### Guardrails checklist

Tick a box only after you've seen the answer from a spoke *and* from Leeds. An answer from the hub proves nothing about the other places.

- [ ] Central `privatelink.*` zones exist only in the Connectivity subscription, linked to every hub with a resolver. A policy denies `privatelink.*` zones anywhere else.
- [ ] Every spoke VNet's DNS servers point to the hub DNS address (the resolver inbound endpoint or firewall DNS proxy). The vending pipeline sets it, and policy audits it.
- [ ] DNS Private Resolver in each hub region, with its own `/28` subnets for the inbound and outbound endpoints.
- [ ] Leeds conditional forwarders for each service's recommended zone, such as `database.windows.net`, point to inbound endpoints in **two** hubs.
- [ ] A forwarding ruleset sends `corp.aethercorp.internal.` to the Leeds DCs, linked to the hubs, with no loops back to the inbound endpoint.
- [ ] Every private endpoint has a zone group, from IaC or the DINE policy. Remediation tasks cover older endpoints. No hand-made A records.
- [ ] `privateEndpointNetworkPolicies` is `Enabled` on endpoint subnets, with an NSG that allows only the expected sources.
- [ ] UDRs that must catch endpoint traffic are at least as broad as the endpoint VNet's prefix, and the firewall SNATs that traffic.
- [ ] Public network access is disabled only after resolution is proven from every client location. Then a deny policy enforces it.
- [ ] No `privatelink` names in connection strings, and no hosts-file entries.
- [ ] The DR drill and ExpressRoute failover drill check DNS resolution from each spoke and from Leeds.

## War stories

Three times, somebody changed a small thing about a name. Ask each time: who else uses this name?

> **War story:** *The hosts file that outlived the project.* A team could not wait for the network team's DNS change. So it added the private endpoint's IP to the hosts file (local name list) on its application servers "for a week".
>
> Eighteen months later, during a regional failover test, the database's failover group switched to the second region. There its private endpoint had a different IP. Every server with the hosts entry kept connecting to the old IP, and the failover "failed". Nobody on the team remembered the entry.
>
> **Lesson:** a hosts entry is a second, private copy of DNS that nobody watches. You may have to use one in an incident, as AetherCorp nearly did for Leeds. Then set an end date on the incident ticket and remove it before you close the ticket.

> **War story:** *One Private Link Scope, every Application Insights in the company.* A platform team added an Azure Monitor Private Link Scope for one workload. It linked the scope's DNS zones to the hub, which every spoke used for lookups.
>
> Overnight, monitoring data from dozens of other applications stopped arriving. Azure Monitor's addresses now resolved to the private IPs of a scope that did not include those resources, so data was refused.
>
> **Lesson:** some Private Link setups change name resolution for a whole service across the DNS scope, not for one resource. Read the DNS guidance for that service. Check the current docs for the access modes before you link shared zones.

> **War story:** *AetherCorp's 9 a.m., told properly.* The review after the incident found no single person to blame. Rahul did everything on his ticket. The ticket assumed the zone was linked where the clients were, and it was not.
>
> Three things changed afterwards. Every spoke's DNS now goes to the hub. Leeds forwards the service zones to two inbound endpoints. And the "disable public access" runbook (written steps) now starts with "prove resolution from every client location", with the commands from this chapter.
>
> In month 4, Rahul added private endpoints for storage and Key Vault. Nothing broke, and nobody noticed. That is what success looks like for DNS.

## Interview corner

Explain it first to somebody who knows no Azure: one name, two answers. If you need the word "zone", begin again.

**Q1. A private DNS zone is linked to the hub. A spoke is peered to the hub. A VM in the spoke still resolves the public IP of a private endpoint. Why, and what are the two fixes?**
DNS does not follow peering. The VM uses Azure's built-in DNS. `168.63.129.16` answers from the view of the VNet the query came from. The spoke has no link to the `privatelink` zone, so the name resolves publicly.

- Fix 1: link the zone to the spoke, and to every spoke. This only helps VNets that use Azure's built-in DNS.
- Fix 2: point the spoke's DNS at a resolver in the hub. That is the DNS Private Resolver inbound endpoint, the firewall DNS proxy or DNS VMs that forward to Azure DNS. Queries are then answered in the hub's view, where the zone is linked.

Fix 2 also serves custom DNS and on-premises clients, so it is the company standard. More in [Interview bank tier 2](#az-interview-tier2).

**Q2. Service endpoint, private endpoint or Private Link service: how do you choose?**

- A service endpoint keeps the public IP but limits access to your subnets. It is free, needs no DNS work and does not work from on-premises.
- A private endpoint gives one resource a private IP in your VNet. It works from on-premises, lets you disable public access and needs DNS.
- A Private Link service is for providers who offer their own service, behind a Standard Load Balancer, to consumers' private endpoints. Overlapping IPs do not matter.

See [Interview bank tier 1](#az-interview-tier1).

**Q3. How does an on-premises server resolve an Azure SQL private endpoint?**
On-premises DNS has a conditional forwarder for the service's recommended zone, such as `database.windows.net`. It points to a DNS Private Resolver inbound endpoint that is reachable over ExpressRoute or VPN. The endpoint resolves in the hub's view, follows the CNAME into the linked `privatelink.database.windows.net` zone and returns the private IP. Then check routing and NSGs, because "DNS works but TCP fails" is the next most common ticket.

**Q4. How do you make sure 300 engineers get private endpoint DNS right without thinking about it?**

- Central zones in the Connectivity subscription.
- Deny `privatelink` zones elsewhere.
- A `deployIfNotExists` policy that adds a zone group to every new endpoint. Its identity can write to the central zones. Remediation covers old endpoints.
- Spokes created with DNS pointing at the hub.
- After resolution is proven, a deny policy on public network access.

The governance does the remembering. Practise scenarios in [Interview bank tier 3](#az-interview-tier3).

**Q5. You added a `0.0.0.0/0` UDR to the firewall, but traffic to a private endpoint in another spoke bypasses it. Why?**
The endpoint adds a `/32` route, which beats `/0` by longest prefix. Turn on route-table network policies on the endpoint's subnet. Add a UDR to the firewall that is at least as broad as the endpoint VNet's address range. Have the firewall SNAT that traffic so the return path matches.

## Check your understanding

**1. The zone is linked to the hub and the spoke is peered to the hub. Why does a spoke VM using Azure-provided DNS get the public IP?**

<details><summary>Answer</summary>

DNS does not follow peering. `168.63.129.16` answers from the view of the VNet that asks, and the zone is not linked to the spoke. Link it there, or point the spoke at a resolver in the hub.

</details>

**2. Why does linking the zone to the WareFlow spoke not help WareFlow's VMs?**

<details><summary>Answer</summary>

Their DNS servers are the Leeds DCs, so they never ask `168.63.129.16` from that VNet. Links only affect Azure's built-in DNS.

</details>

**3. Which zone should Leeds forward to the hub for Azure SQL, and why?**

<details><summary>Answer</summary>

The public service zone, `database.windows.net`, as Microsoft recommends. Then Azure resolves the whole CNAME chain the same way: private where an endpoint exists, public where it does not.

</details>

**4. You add a `0.0.0.0/0` route to the firewall. Does traffic to a private endpoint in another spoke now pass the firewall?**

<details><summary>Answer</summary>

No. The endpoint's `/32` route wins. Turn on route-table network policies on the endpoint subnet. Add a route at least as broad as the endpoint VNet's prefix, with SNAT on the firewall.

</details>

**5. A partner adds a private endpoint to their storage account, and your VMs now get NXDOMAIN for it. Why?**

<details><summary>Answer</summary>

The public chain now points to the partner's `privatelink` name. Your linked zone has no record for it, and Azure DNS answers from your zone. Use the link's fallback-to-internet setting or a specific record.

</details>

**6. What's the safe order for making Azure SQL private?**

<details><summary>Answer</summary>

1. DNS first.
2. Then the endpoint with a zone group.
3. Then proof from every client location.
4. Then watch public connections drop to zero.
5. Only then disable public access, with a deny policy behind it.

</details>

## Key takeaways

- **A private endpoint is easy. The name is the hard part.** Clients always use the public name, and split-horizon DNS decides which IP they get.
- **DNS doesn't follow peering.** Azure DNS answers from the view of the VNet that asks. A zone linked to the hub is invisible to a spoke asking from the spoke.
- **Two fixes.** Link every zone to every spoke: quick, limited, and it fails for custom DNS. Or resolve centrally in the hub: the company standard, which covers custom DNS and on-premises.
- **DNS Private Resolver is the hub resolver.** Inbound endpoints serve spokes and Leeds. Outbound endpoints with forwarding rulesets serve Leeds names. Know its limits and give it its own subnets.
- **Leeds forwards the service zone,** such as `database.windows.net`, to inbound endpoints in two hubs, over ExpressRoute.
- **Policy remembers so people don't have to:** central zones, deny local `privatelink` zones, DINE zone groups and deny public network access.
- **Endpoint routes are `/32`.** `0.0.0.0/0` does not override them. NSGs and UDRs only apply when network policies are turned on for the subnet.
- **Order matters:** DNS, then the endpoint, then proof from every client location, and only then disable public access.
- **Next:** the private data paths now work. In month 4, EU customers complain about delay, and there is a double WAF. That is [Chapter 5](#az-load-balancing).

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
- Microsoft Learn, What is a network security perimeter?: https://learn.microsoft.com/azure/private-link/network-security-perimeter-concepts
