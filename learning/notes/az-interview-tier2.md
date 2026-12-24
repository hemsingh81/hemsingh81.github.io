---
title: Interview bank · Tier 2, private endpoints, policy, load balancing and SLAs
track: Azure Infrastructure
date: 2026-12-02
summary: Twenty-two questions with AetherCorp answers and AZ-305 scenario follow-ups. Topics include private endpoints and the split-horizon DNS trap, DNS Private Resolver and Policy effects. There are also deployment stacks, Front Door vs Application Gateway, composite SLAs and BCDR. They also cover NAT and forced tunnelling. Others are ExpressRoute, Virtual WAN, commitment discounts and OIDC pipelines.
---

The sales team promises a customer 99.99%. That leaves about 53 minutes of darkness in a whole year. Three slow restarts of 20 minutes each, and all of it is gone.

After these 22 questions, you can say where a design breaks and what the repair costs. And you can check such a promise before somebody signs it.

## Learning objectives

After reading this page, you'll be able to:

- Explain private endpoints and hybrid DNS
- Describe how policy effects, remediation and exceptions work
- Choose a load balancer and place the firewall rules
- Calculate SLAs and design backup and recovery
- Explain outbound access, hybrid links and cost choices

## In short

This is part 2 of the Azure Infrastructure interview bank: **Q19–Q40**. Tier 1 asked "do you know the building blocks?" Tier 2 asks "do you know **where they break**?" Every question hides a well-known failure:

- the spoke that still gets the public IP from DNS;
- the `deployIfNotExists` policy that never fixed anything;
- Traffic Manager in front of an L7 (web layer) app;
- the composite (combined) SLA that is lower than any single part;
- SNAT port exhaustion at 9 a.m. (no ports left for outbound connections);
- the forced-tunnel route that broke a private endpoint;
- the £180K data-transfer bill.

The story is still **AetherCorp**. It is now in months 3 to 8 of its move from one uncontrolled subscription to an enterprise landing zone. You are its principal Azure architect.

> **Aha!** A senior answer names the mechanism (how it works). A principal answer names four things, in this order: the mechanism, **how it fails**, the fix and the **cost of the fix**. Practise saying all four.

## How to use this tier

### How answers are scored

"DNS is weird with peering," says the candidate.

"DNS isn't weird," says Ritu. "What exactly isn't linked to what?"

Each row below is a way to answer her:

| What they score | What it sounds like when you get it right |
|---|---|
| **Precision** | "The spoke VNet is not linked to the zone", not "DNS is weird with peering". |
| **Mechanism under stress** | You can say what happens at the bad moment: during failover, at peak SNAT use, when the policy is checked. |
| **Trade-offs with numbers** | "Two parts in a row at an example 99.9% give about 99.8%", not "it is less reliable". |
| **Failure thinking** | You raise the rare case before the interviewer does. |
| **Code and guardrails** | You can name the Bicep property, the Terraform resource or the Policy effect that enforces it. |

### The answer framework

Use the same five steps as [Tier 1](#az-interview-tier1). Spend more time on the middle three:

```mermaid
flowchart TB
  S["1 · Scope<br/>Which VNet, subscription, region or tier?"]
  M["2 · Mechanism<br/>DNS path, routing, policy evaluation, replication"]
  B["3 · Boundaries<br/>Limits, SKUs and non-obvious defaults"]
  F["4 · Failure modes<br/>What breaks, how you would notice, how to recover"]
  G["5 · Guardrail<br/>IaC, Policy, monitoring and a drill"]
  S --> M --> B --> F --> G
```

### Where this sits

| Part | Questions | Level |
|---|---|---|
| [Tier 1](#az-interview-tier1) | Q1–Q18 | Hierarchy, networking, storage and IaC foundations |
| **Tier 2 (this page)** | Q19–Q40 | Private connectivity, DNS, governance as code, load balancing, resilience, egress, hybrid and cost |
| [Tier 3](#az-interview-tier3) | Q41 onwards | AZ-305 architect scenarios and whiteboard designs |

The [AZ-305 decision cheat sheet](#az-cheatsheet) has "if the requirement says X → choose Y" tables for every section here.

> **Try this yourself:** for each question, answer the scenario follow-ups first, before you read the full answer. If you can't, the full answer shows which mechanism you missed.

---

## Private connectivity and DNS

The private door is there, and it works. For example, an app asks for a storage account by name, and still gets the public address.

### Q19. Private endpoint vs service endpoint: what's the difference, and when would you use each?

> **The idea:** Both protect access to an Azure service. A service endpoint keeps its public address, while a private endpoint gives it a private address inside your network.

**Short answer:**

- A **service endpoint** keeps the PaaS (managed) service on its **public IP**. Traffic from your subnet goes over Microsoft's own network. The service's firewall can then allow that **subnet**.
- A **private endpoint** puts a **NIC with a private IP from your VNet** in front of **one specific resource** (one storage account, one SQL server). You can reach it over peering, VPN and ExpressRoute. You can also turn public network access off completely.

Use private endpoints by default for anything sensitive. Service endpoints are cheaper and simpler, for traffic that stays in Azure.

**Full answer:**

In week 1, anyone on the internet could reach Amit's storage account. AetherCorp fixed it in three steps:

1. a firewall rule;
2. a service endpoint;
3. a private endpoint with public network access **disabled**. This one stayed.

Each step teaches you something about how it works.

| | Service endpoint | Private endpoint |
|---|---|---|
| Service's IP | Public | Private, from your subnet |
| Scope | All instances of that service type, unless you add service endpoint policies (storage) | One specific resource and sub-resource (for example `blob`) |
| Reachable from on-premises? | No, not through the endpoint | Yes, over VPN or ExpressRoute |
| Reachable from peered VNets? | No, only the enabled subnet | Yes |
| Public access can be turned off? | No. You limit the public endpoint to your subnets. | Yes, `publicNetworkAccess: Disabled` |
| DNS changes | None | Required: a Private DNS zone (a private list of names) such as `privatelink.blob.core.windows.net` |
| Protection against data theft (exfiltration) | Weak (any account of that type, unless you add policies) | Strong (only that resource) |
| Cost | Free | A price per endpoint per hour, plus per GB processed. Check current prices. |

```mermaid
flowchart LR
  subgraph SPOKE["TMS spoke VNet"]
    VM["vm-tms-api"]
    PEP["Private Endpoint 10.100.9.4"]
  end
  ST["Storage account sttmsdocsprod"]
  ONP["Leeds datacentre"]
  VM -->|"private IP over the VNet"| PEP
  PEP -->|"Private Link"| ST
  ONP -->|"ExpressRoute to the private IP"| PEP
```

Principal candidates explain the data theft point. Data exfiltration means moving data out without permission.

- With a service endpoint, a hacked VM can copy data to *any* storage account, also the attacker's. The endpoint opens a path to the whole service.
- A private endpoint points to one resource only. To reach the attacker's account, traffic must leave through the internet path. Your firewall can stop it there.

**What great candidates add:**
- Private endpoints **ignore NSGs and UDRs by default**. If you need them, set the subnet's `privateEndpointNetworkPolicies` to `NetworkSecurityGroupEnabled`, `RouteTableEnabled` or `Enabled`.
- Each private endpoint uses an IP and costs money per hour and per GB. So a rule of "private endpoints for everything in dev" affects the cost.
- With public access disabled, some services still let other Azure services in. They use "trusted Microsoft services" exceptions or resource-instance rules.

**Red flags:**
- "Service endpoints give the service a private IP."
- Adding a private endpoint but leaving public network access on "just in case".
- Forgetting DNS completely (Q20).

**Interviewer / AZ-305 scenario follow-up:** *A requirement says "on-premises applications must reach the storage account without using the internet, and public access must be off". Service endpoint or private endpoint?*

**Answer:** **Private endpoint.** Service endpoints work only for traffic from enabled Azure subnets. They do not reach on-premises, and they cannot turn off the public endpoint. With a private endpoint, on-premises reaches a private IP over ExpressRoute or VPN. This needs on-premises DNS to turn the name into that IP (Q21).

**Interviewer / AZ-305 scenario follow-up:** *Rahul added a private endpoint to Azure SQL and turned off public access. Now the app in App Service cannot connect. What did he forget?*

**Answer:** Probably two things.

1. By default, App Service runs outside your VNet. It needs **VNet integration** into the spoke, so its outgoing calls can reach the private IP.
2. The app's DNS lookup must turn `<server>.database.windows.net` into the private IP. So the integrated VNet must use DNS that can see the `privatelink.database.windows.net` zone.

If either is missing, the app gets the public IP, the connection is refused, and you have an incident at 9 a.m.

---

### Q20. How do Private DNS zones make private endpoints work, and what is the split-horizon DNS trap?

> **The idea:** The same name must give a private address inside your network and a public one outside. It only works where the private zone can be seen.

**Short answer:** The service's public name (`sttmsdocsprod.blob.core.windows.net`) is a **CNAME** (an alias) to a `privatelink` name.

- Public DNS answers that name with the public IP.
- A **Private DNS zone** called `privatelink.blob.core.windows.net`, **linked to the VNet that asks**, answers with the private endpoint's IP.

This is split-horizon DNS: the same name gives different answers inside and outside.

The trap: a Private DNS zone answers only for VNets **linked to it** (or clients that forward to a resolver in a linked VNet). Peering does not share zone links. On-premises DNS does not see the zone at all. So those clients get the **public** IP, with no warning.

**Full answer:**

Month 3 is AetherCorp's DNS month. Rahul's private endpoint for Azure SQL worked well from the hub, where Ritu had linked the Private DNS zone. At 9 a.m. the TMS app in a peered spoke started to fail.

It was getting the public IP for the server name, and public access had just been turned off.

This is the lookup path that matters:

```mermaid
sequenceDiagram
  participant VM as VM in Spoke VNet
  participant AZ as Azure DNS 168.63.129.16
  participant PUB as Public DNS for core.windows.net
  participant PDZ as Private DNS Zone privatelink.blob
  VM->>AZ: sttmsdocsprod.blob.core.windows.net
  AZ->>PUB: resolve the public name
  PUB-->>AZ: CNAME sttmsdocsprod.privatelink.blob.core.windows.net
  AZ->>AZ: is a privatelink.blob zone linked to this VNet
  alt zone linked to this VNet
    AZ->>PDZ: look up the A record
    PDZ-->>AZ: 10.100.9.4
    AZ-->>VM: private IP
  else zone not linked to this VNet
    AZ->>PUB: follow the public CNAME chain
    PUB-->>AZ: public IP of the storage front end
    AZ-->>VM: public IP, connection refused
  end
```

The pieces:

1. **The CNAME chain** (one name points to the next): when you create a private endpoint, Azure adds the `privatelink` CNAME in public DNS. Public resolvers follow the chain to the service's public IP.
2. **The Private DNS zone**: `privatelink.blob.core.windows.net` holds an A record (name to IP) `sttmsdocsprod → 10.100.9.4`. The private endpoint's **DNS zone group** creates and removes this record for you.
3. **The virtual network link**: a zone answers only queries that reach **Azure-provided DNS (168.63.129.16) from a VNet linked to that zone**. That is the whole trap.

In a large company, ALZ does this:

- one set of `privatelink.*` zones in the **Connectivity** subscription;
- links to the hub (and to any VNet that asks Azure DNS directly);
- **DINE (`deployIfNotExists`) policies** that create the DNS zone group records when any team creates a private endpoint.

App teams never create their own `privatelink` zones. With duplicate zones, different VNets get different answers.

```bicep
// Shape only — check the current API versions.
resource zone 'Microsoft.Network/privateDnsZones@2020-06-01' existing = {
  name: 'privatelink.blob.${environment().suffixes.storage}'
}

resource spokeLink 'Microsoft.Network/privateDnsZones/virtualNetworkLinks@2020-06-01' = {
  parent: zone
  name: 'link-${spokeVnetName}'
  location: 'global'
  properties: {
    registrationEnabled: false
    virtualNetwork: { id: spokeVnetId }
  }
}
```

> 🔗 **Workload deep dive:** [System Design: DNS, the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book) explains how DNS works in general (recursive resolvers, TTLs, CNAME chains). A TTL is how long an answer is kept. [Chapter 4](#az-private-endpoints-dns) has the full AetherCorp story.

**What great candidates add:**
- Always use the **public name** in connection strings, never the `privatelink` name. TLS certificates and the CNAME chain need it.
- One `privatelink` zone per service *type*, shared by everyone. Never one zone per spoke.
- Clients cache (remember) DNS answers. After you fix the zone, a client may keep the old public answer until its TTL ends, or until you flush (clear) the cache.

**Red flags:**
- "Private DNS zones are shared across peered VNets."
- Putting the private IP in a hosts file as the fix.
- Creating `privatelink` zones in every landing zone subscription.

**Interviewer / AZ-305 scenario follow-up:** *You linked your privatelink.blob.core.windows.net Private DNS Zone to your Hub VNet. Your Spoke VNet is peered to the Hub. But VMs in the Spoke VNet still get the public IP address of the Storage Account. Why, and what are the two ways to fix it?*

**Answer:** **Why:** VNet peering connects the **data plane** (packets can flow between the VNets). It shares **nothing about DNS**.

- The Spoke VMs use Azure-provided DNS (168.63.129.16) *from the Spoke VNet*.
- Azure DNS only checks Private DNS zones **linked to the VNet that asks**.
- The zone is linked to the Hub, not to the Spoke. So Azure DNS ignores it.
- It follows the public CNAME chain and returns the public IP of the storage account.

Peering could carry traffic to the private endpoint. The VM just never learns its address.

**The two fixes:**

1. **Link the zone to the Spoke VNet too.** Add a virtual network link from `privatelink.blob.core.windows.net` to the Spoke VNet (with registration disabled). Now Azure DNS in the Spoke sees the zone and returns the private IP. At large scale, automate it: vending creates the link for each new spoke, or a policy deploys it. It is simple. But you manage N zones × M spokes links, and each zone has a link limit (check current limits).
2. **Do all lookups through the Hub.** Set the Spoke VNet's **custom DNS servers** to a resolver in the Hub that *is* linked to the zone. This is usually the **DNS Private Resolver inbound endpoint**. It can also be Azure Firewall's DNS proxy, which forwards to Azure DNS from the Hub. The Spoke's queries go over peering to the resolver in the Hub. Azure DNS answers them **as the Hub**, where the zone is linked. One set of links covers every spoke. The same path works for on-premises (Q21).

Either way, there is one more step. VMs learn a new VNet DNS server only when the DHCP lease (their network settings) renews, or after a restart. Clients also cache old answers for the TTL. So plan a restart or a cache flush.

AetherCorp chose option 2 for every Corp spoke, set by the vending pipeline. It uses option 1 only for the hub itself.

**Interviewer / AZ-305 scenario follow-up:** *You fixed the Spoke. Then a team in another subscription created their own privatelink.blob.core.windows.net zone and linked it to their VNet. What breaks?*

**Answer:** Their VNet now looks up *every* `*.privatelink.blob.core.windows.net` name in **their** zone. That zone holds only their records.

- Some storage accounts have their private endpoint recorded only in the central zone.
- Their zone has no record for them. So the lookup returns NXDOMAIN ("no such name"). It does not fall back to public DNS.
- Access to shared storage breaks.

Newer zone links can fall back to internet lookup for `privatelink` zones. Check the current docs, but do not build your design on it. That is why ALZ keeps `privatelink` zones in Connectivity, and uses a **deny** policy to stop landing zones creating `privatelink.*` zones.

**Interviewer / AZ-305 scenario follow-up:** *How do you make sure every new private endpoint gets its DNS record, with no work for app teams?*

**Answer:** Use one **deployIfNotExists** policy per service type.

- When someone creates a private endpoint for group ID `blob`, the policy deploys a **private DNS zone group**. It points to the central `privatelink.blob` zone.
- The policy's managed identity needs Private DNS Zone Contributor on the zone, and Network Contributor on the endpoint.
- Add the deny policy on extra zones (above).

ALZ includes these as a built-in initiative (a set of policies). Check the current names.

---

### Q21. What does Azure DNS Private Resolver do, and how do you design hybrid DNS with on-premises?

> **The idea:** On-premises servers and Azure need to ask each other about names. The resolver is the managed meeting point for those questions.

**Short answer:** DNS Private Resolver is a managed DNS service in your VNet. It has two kinds of endpoint:

- **Inbound endpoints:** an IP that on-premises and spokes send queries to. It answers as Azure sees it, including Private DNS zones.
- **Outbound endpoints** with **forwarding rulesets:** rules that send queries for on-premises domains, like `aethercorp.local`, to on-premises DNS servers.

It replaces DNS forwarder VMs. On-premises DNS gets **conditional forwarders** for the public service zones (for example `blob.core.windows.net`), pointing at the inbound endpoint. A conditional forwarder sends queries for one domain to a chosen server.

**Full answer:**

Leeds could not reach Rahul's SQL private endpoint either. The Leeds DNS servers asked the internet and got the public IP. The connection then failed, because public access was off.

Also, Azure VMs could not find `erp.aethercorp.local`, which is on a Leeds DNS server. Ritu replaced two forwarder VMs with a DNS Private Resolver in the hub. The team then saw that both VMs had been in the same zone.

```mermaid
flowchart LR
  subgraph LEEDS["Leeds datacentre"]
    ODNS["On-premises DNS servers"]
    OCL["On-premises clients"]
  end
  subgraph HUB["Hub VNet"]
    IN["DNS Private Resolver inbound endpoint"]
    OUT["DNS Private Resolver outbound endpoint"]
    RS["Forwarding ruleset"]
    PDZ["Private DNS Zone privatelink.database"]
  end
  SPK["Spoke VNets with custom DNS set to the inbound IP"]
  OCL --> ODNS
  ODNS -->|"conditional forwarder for database.windows.net"| IN
  IN --> PDZ
  SPK -->|"queries"| IN
  OUT --> RS
  RS -->|"aethercorp.local"| ODNS
```

The design:

| Flow | How |
|---|---|
| On-premises → Azure private endpoints | Leeds DNS has conditional forwarders for `database.windows.net`, `blob.core.windows.net` and so on. They point to the **inbound endpoint** IP. The resolver answers as the hub, where the `privatelink.*` zones are linked. |
| Spokes → everything | Spoke custom DNS = inbound endpoint IP (Q20, fix 2). |
| Azure → on-premises names | Outbound endpoint + forwarding ruleset with the rule `aethercorp.local → Leeds DNS IPs`. Link it to the hub (and to spokes that use Azure DNS directly). |

Limits worth knowing (from Microsoft's overview; check current limits):

- up to 5 inbound and 5 outbound endpoints per resolver;
- 2 rulesets per outbound endpoint;
- 1,000 rules and 500 VNet links per ruleset;
- 6 target DNS servers per rule;
- 15 resolvers per subscription;
- around 10,000 queries per second per endpoint.

Endpoint subnets must be **dedicated** (used for nothing else) and sized **/28 to /24**.

**What great candidates add:**
- From on-premises, forward the **public** zone (`blob.core.windows.net`), not `privatelink.blob.core.windows.net`. Clients ask for the public name. The resolver follows the CNAME into the private zone.
- Do not create a rule in Azure that sends Azure names to on-premises, if on-premises sends them back. That makes a lookup loop.
- Resolver endpoints belong to one region. For DR, deploy a resolver in the second region's hub and list both inbound IPs on-premises.

**Red flags:**
- "On-premises DNS servers can query 168.63.129.16 directly." (That address works only inside Azure.)
- Building forwarder VMs in 2026 without a reason.
- Conditional forwarding for `privatelink.*` zones only.

**Interviewer / AZ-305 scenario follow-up:** *Leeds clients get the private IP of the SQL server, but connections time out. DNS is right. What next?*

**Answer:** DNS works. Now check **routing and filtering**:

- Does ExpressRoute or VPN advertise (announce) the spoke range, or the private endpoint subnet, to on-premises?
- If the hub firewall is in the path, does it allow Leeds to the private endpoint on 1433?
- Do the subnet's network policies and NSG (if turned on) allow it?
- Is an on-premises firewall blocking outgoing 1433?

Effective routes on the gateway and firewall logs answer this quickly.

**Interviewer / AZ-305 scenario follow-up:** *Why not just use Azure Firewall's DNS proxy, not a resolver?*

**Answer:** You can, and many hubs do. Spokes point DNS at the firewall, which forwards to Azure DNS. You need this proxy anyway for FQDN-based network rules (rules that use domain names).

But the firewall does not do **conditional forwarding to on-premises** in the same way by itself. Also, DNS then depends on the firewall.

A common pattern is spokes → firewall DNS proxy → resolver inbound endpoint. The firewall can log and use DNS. The resolver handles the hybrid rules (between Azure and on-premises). Choose based on whether you need FQDN network rules on the firewall.

---

## Governance as code

A rule that finds a gap hasn't closed it yet. For example, a report shows 200 servers without logs today. Tomorrow it shows 200 again, very exactly.

### Q22. Explain the Azure Policy effects and the order they're evaluated in.

> **The idea:** An effect is what a policy does when it matches. The order matters, because a change can happen before a block is checked.

**Short answer:** There are **11 effects** (what a policy does): `addToNetworkGroup`, `append`, `audit`, `auditIfNotExists`, `deny`, `denyAction`, `deployIfNotExists`, `disabled`, `manual`, `modify` and `mutate`.

During a request, ARM checks them in this order:

1. `disabled`
2. `append` and `modify`
3. `deny`
4. `audit`
5. `manual`
6. `auditIfNotExists`
7. `denyAction` (last)

After the resource provider reports success, `auditIfNotExists` and `deployIfNotExists` check whether a related resource exists.

**Full answer:**

In month 1, AetherCorp's "policies" were wiki pages. By month 2 they were Azure Policy assignments. The first question from Sanjay, the security architect, was "which one wins?"

| Effect | What it does | AetherCorp example |
|---|---|---|
| `deny` | Rejects a matching create or update | Deny storage accounts with `allowBlobPublicAccess: true` |
| `denyAction` | Blocks specific actions (today, delete) on matching resources | Block deletes on resources tagged `protected: true` |
| `audit` | Records that the resource breaks the rule, but allows the request | Audit VMs without backup during rollout |
| `auditIfNotExists` | Audits if a related resource is missing | Audit VMs without the monitoring agent |
| `deployIfNotExists` | Deploys a related resource if it is missing (using a managed identity) | Deploy diagnostic settings; deploy private endpoint DNS zone groups |
| `append` | Adds fields to the request | Append a default IP rule (`modify` has mostly replaced this) |
| `modify` | Adds, replaces or removes tags and some properties (via a managed identity) | Inherit `costCentre` from the resource group |
| `manual` | A person confirms compliance | "DR plan reviewed this quarter" |
| `addToNetworkGroup` | Adds VNets to a network group in Azure Virtual Network Manager | All Corp spokes join automatically |
| `mutate` | Changes resources inside Kubernetes clusters, in a resource provider mode. Check the docs for scope. | Add a required label to AKS pods |
| `disabled` | Turns the definition off for this assignment | Turned off in sandbox by a parameter |

> **Watch out!** You will see "addToNetworkSecurityGroup" in blog posts and exam dumps (copied exam questions). It **does not exist**. The real effect is `addToNetworkGroup`, used with AVNM in `Microsoft.Network.Data` mode.

```mermaid
stateDiagram-v2
  [*] --> Requested: PUT from portal, CLI or IaC
  Requested --> Skipped: disabled
  Requested --> Altered: append or modify
  Altered --> Rejected: deny matches
  Requested --> Rejected: deny matches
  Altered --> Logged: audit matches
  Requested --> Logged: audit matches
  Logged --> Created: provider succeeds
  Created --> Checked: auditIfNotExists or deployIfNotExists
  Checked --> Compliant: related resource found
  Checked --> Remediated: deployIfNotExists deploys it
  Checked --> NonCompliant: auditIfNotExists finds nothing
  Rejected --> [*]
```

The order explains what you see:

- `modify` runs **before** `deny`. So a policy that adds a required tag can satisfy a "deny missing tags" rule in the same request.
- `deny` stops the request at ARM. The resource provider never sees it.

**What great candidates add:**
- Policy also **scans** existing resources: at assignment, on a regular cycle, and when you ask with `az policy state trigger-scan`. So `audit` shows results for resources created before the policy. A new assignment can take a while to work; check current timings.
- `deny` does not change existing resources. It only blocks new writes that break the rule. Old ones show as non-compliant.
- Start with **audit, then deny**. Make the effect a parameter. Then you switch by changing the parameter, not the definition.

**Red flags:**
- "Deny deletes non-compliant resources."
- Not knowing that DINE (`deployIfNotExists`) and `modify` need a managed identity with roles.
- Naming `addToNetworkSecurityGroup`.

**Interviewer / AZ-305 scenario follow-up:** *You assigned a deny policy for public network access on storage accounts. A week later, the compliance dashboard still shows 40 non-compliant accounts. Is the policy broken?*

**Answer:** No. `deny` blocks **new** writes that break the rule. It does not change existing resources. The 40 accounts were created before the assignment.

Fix them through IaC. Or, if a `modify` policy exists for that setting, use it with a remediation task. Then the dashboard turns green. Also check exemptions, because some accounts may be exempt for a good reason.

**Interviewer / AZ-305 scenario follow-up:** *Without a resource lock, how would you stop anyone deleting the hub firewall, including subscription Owners?*

**Answer:** Two choices:

- A `denyAction` policy that blocks `delete` on the firewall (matched by type, name or tag), assigned at the Connectivity management group.
- A **deployment stack** with `denyDelete` (Q25).

`denyAction` is checked last and blocks the action whatever the RBAC role. But Owners can still change the policy assignment itself. So add PIM and change control on who can write policies.

---
### Q23. How does deployIfNotExists remediation actually work, and why does it so often "do nothing"?

> **The idea:** Policy can create a missing setting, but it acts with its own identity. That identity needs permission, and old resources need a fix job.

**Short answer:** A DINE policy works **after** a matching resource is created or updated. It checks whether a related resource exists (the `existenceCondition`). If not, ARM runs the policy's template with the **assignment's managed identity**.

Resources that existed before the assignment get nothing until you run a **remediation task** (a fix job). It "does nothing" for three usual reasons:

- the identity is missing a role;
- nobody ran remediation for old resources;
- the existence condition is never false.

**Full answer:**

In month 2, Manoj assigned the built-in "deploy diagnostic settings to Log Analytics" policies across the landing zones. Two weeks later, Kiran found that half the production SQL servers still sent no logs. The policy was not broken.

Nobody had run remediation on the existing resources. Also, the identity had no role on the Log Analytics workspace in the Management subscription.

How it works:

1. **Trigger**: a resource matching the policy rule is created or updated (or the compliance scan evaluates it).
2. **Existence check**: ARM looks for the related resource (for example `Microsoft.Insights/diagnosticSettings` on the SQL server) and checks the `existenceCondition`.
3. **Deployment**: if it is missing, ARM deploys the template in the policy's `deployment` block. It runs **as the assignment's managed identity**, at the resource's scope (or another scope named in the template).
4. **Existing resources**: the scan marks them as non-compliant. Nothing is deployed until a **remediation task** runs for that assignment.

```bash
# Shape only.
# 1. The assignment has a system- or user-assigned identity.
# 2. Grant it the roles listed in the definition's roleDefinitionIds, at every scope the template writes to.
az role assignment create --assignee-object-id "<assignment-principal-id>" \
  --assignee-principal-type ServicePrincipal \
  --role "Log Analytics Contributor" \
  --scope "/subscriptions/<management-sub>/resourceGroups/rg-logs/providers/Microsoft.OperationalInsights/workspaces/law-platform"
# 3. Remediate what already exists.
az policy remediation create --name "remediate-sql-diag" \
  --policy-assignment "<assignment-id>" \
  --management-group "mg-landing-zones" \
  --resource-discovery-mode ReEvaluateCompliance
```

Why DINE "does nothing", most common cause first:

| Cause | Fix |
|---|---|
| No remediation task for existing resources | Create one, and schedule periodic re-runs |
| Identity has no role on a **different** scope (a workspace or DNS zone in another subscription) | Give the role there too. The portal gives roles automatically only at the assignment scope. |
| `existenceCondition` too loose (any diagnostic setting counts, even one that sends logs nowhere useful) | Make the condition stricter |
| Template fails (wrong API version, a name already used) | Read the deployment errors of the remediation task |
| User-assigned identity deleted or replaced | Create it again and give the roles again |

**What great candidates add:**
- At large scale, use a **user-assigned managed identity** for policy assignments. Its roles survive a new assignment, and you can manage them in IaC.
- DINE is eventually consistent: the follow-up deployment comes after a delay. A pipeline that checks for the diagnostic setting at once may fail.
- `modify` also needs an identity and remediation tasks. It changes the resource itself, not a related one.

**Red flags:**
- "DINE fixes existing resources automatically."
- Granting the policy identity Owner at the tenant root to "make it work".
- Never reading remediation task failures.

**Interviewer / AZ-305 scenario follow-up:** *A DINE policy creates the DNS zone group for new private endpoints. App teams' Terraform removes it on the next apply. Why, and what do you do?*

**Answer:** Terraform sees a setting (the zone group) that its code did not declare. So it plans to remove it, or shows drift every time. This depends on how the resource is modelled.

Options:

- The app modules **declare** the zone group that points to the central zone. Keep DINE as a safety net.
- Use `lifecycle { ignore_changes = [...] }` on that attribute. Then Terraform leaves settings managed by policy alone.

Agree which tool owns which setting. The bug is that one setting has two owners.

**Interviewer / AZ-305 scenario follow-up:** *How do you show auditors that DINE policies really work?*

**Answer:** Show this evidence:

- compliance data for each assignment (sent to Log Analytics, or read with Resource Graph);
- history of remediation tasks, with successes and failures;
- an alert when compliance for an important initiative falls below a limit.

Add a test. In a sandbox subscription, create a non-compliant resource on a schedule. Check that it is fixed within the expected time. Proof is better than dashboards.

---

### Q24. What are policy initiatives, exclusions and exemptions, and how do you manage exceptions?

> **The idea:** Group related rules to manage them as one. When something must be excused, record why and when the excuse ends.

**Short answer:**

- An **initiative** (policy set definition) is a group of policies. You assign, set parameters and report on them as one unit, for example "AetherCorp Corp baseline" or a benchmark for regulations.
- **Exclusions** (`notScopes`) remove a scope from an assignment's checks completely.
- **Exemptions** are separate resources. They excuse a scope from an assignment (or from some policies in an initiative). Each has a category (**Waiver** or **Mitigated**), a reason and an **expiry date**. They still show in compliance reports.

**Full answer:**

By month 3, AetherCorp had 70 separate policy assignments. Nobody could say which applied where. Manoj grouped them into four initiatives, assigned at management groups: `Intermediate root baseline`, `Corp baseline`, `Online baseline` and `Sandbox limits`.

| Tool | Use it for | Visible in compliance? |
|---|---|---|
| **Initiative** | Grouping related policies with shared parameters | Yes, as one assignment with results for each policy |
| **Exclusion (`notScopes`)** | Scopes that should never be checked (a resource group managed by the platform) | No. Excluded resources disappear from reports. |
| **Exemption: Waiver** | "We accept the risk" (a temporary business exception) | Yes, shown as exempt |
| **Exemption: Mitigated** | "We meet the goal another way" (a replacement control) | Yes, shown as exempt |

AetherCorp's process for exceptions:

1. The team opens a pull request that adds an exemption in the platform repository. It gives the category, reason, owner and **expiry** (90 days by default).
2. Sanjay (security) approves Waivers; Manoj (platform) approves Mitigated.
3. A scheduled query lists exemptions that expire in the next 14 days and tells the owners.

```hcl
# Shape only — check the current AzureRM provider docs.
resource "azurerm_resource_group_policy_exemption" "legacy_ftp" {
  name                            = "exempt-legacy-ftp-public-ip"
  resource_group_id               = azurerm_resource_group.legacy.id
  policy_assignment_id            = data.azurerm_management_group_policy_assignment.corp.id
  policy_definition_reference_ids = ["deny-public-ip"]
  exemption_category              = "Waiver"
  expires_on                      = "2027-03-31T00:00:00Z"
  description                     = "Leeds carrier SFTP cutover, change CHG-2231. Owner: integrations team."
}
```

**What great candidates add:**
- Choose exemptions, not exclusions, because exemptions can be **audited and they expire**.
- Initiatives can hold **policy groups** that map to regulations. The built-in regulatory initiatives link controls to policies. This is useful evidence, not a certificate.
- Keep your own initiatives in Git and deploy them with IaC, like any code. ALZ delivers its policy set this way.

**Red flags:**
- Turning off the whole assignment because one team needs an exception.
- Exemptions with no expiry.
- Using exclusions for everything, so the dashboard looks green but means nothing.

**Interviewer / AZ-305 scenario follow-up:** *A regulator wants proof that public network access is denied everywhere, except approved exceptions. What do you show?*

**Answer:**

- the initiative assignment at the landing-zones management group (with the deny effect);
- its compliance report;
- the list of **exemptions** with category, reason, approver and expiry. You can export all of this with Azure Resource Graph.
- the Git history of the exemption pull requests.

If you had used exclusions, those scopes would not appear at all. An auditor will question exactly that.

**Interviewer / AZ-305 scenario follow-up:** *Should a sandbox subscription get the same initiatives as Corp?*

**Answer:** By inheritance, it should get the **intermediate root** baseline (allowed regions, diagnostics, no public storage). It also gets its own sandbox initiative (budget limits, SKU limits, no peering to the hub). It should not get Corp's network policies, because it is not connected. The management group design from [Tier 1, Q2](#az-interview-tier1) does this.

---

"The exemption is only for two weeks," says the candidate.

"Which two weeks?" asks Sanjay.

"The next ones."

"Then write the date. Next year, they'll still be the next ones."

### Q25. What are deployment stacks, and why are they the replacement for Azure Blueprints?

> **The idea:** A deployment stack treats a set of resources as one unit. It knows what it created, so it can protect or remove it.

**Short answer:** A **deployment stack** is an Azure resource. It manages a **group of resources deployed from one template** as one unit.

- It tracks what it created.
- It can **deny** changes or deletes with `denySettings.mode` (`none`, `denyDelete` or `denyWriteAndDelete`, with excluded principals and actions).
- With `actionOnUnmanage`, it can **detach or delete** resources that you remove from the template.

It has been GA since May 2024. It is the recommended replacement for Blueprints, which switch off on **31 January 2027**.

**Full answer:**

AetherCorp's old setup had one thing half right. A consultant had set up Azure Blueprints for the first subscription. In month 1, with Blueprints retiring, Manoj had to replace them. He used:

- **Template Specs** for versioned templates that teams can share, where needed;
- **deployment stacks** for assignment, lifecycle and locks.

| Blueprints feature | Replacement |
|---|---|
| Artefacts (templates, policies, roles) | Bicep modules, Template Specs, Policy and RBAC as code |
| Versioned definitions | Template Specs or a module registry |
| Assignment to a subscription | A deployment stack at subscription or management-group scope |
| Blueprint locks (deny assignments) | `denySettings` on the stack |
| Tracking what was deployed | The stack's managed resource list |

The retirement dates (check the FAQ for the current phase):

- no new definitions from 31 July 2026;
- no edits to definitions and no new assignments from 31 October 2026;
- no edits to assignments from 31 December 2026;
- on **31 January 2027** the API is switched off and remaining blueprint locks are removed.

```bicep
// platform-dns.bicep deployed as a stack. Shape only.
targetScope = 'resourceGroup'
param zones array = [
  'privatelink.blob.core.windows.net'
  'privatelink.database.windows.net'
  'privatelink.vaultcore.azure.net'
]
resource pdz 'Microsoft.Network/privateDnsZones@2020-06-01' = [for z in zones: {
  name: z
  location: 'global'
}]
```

```bash
# Shape only.
az stack group create --name stack-platform-dns \
  --resource-group rg-connectivity-dns \
  --template-file platform-dns.bicep \
  --deny-settings-mode denyWriteAndDelete \
  --deny-settings-excluded-principals "<platform-pipeline-object-id>" \
  --deny-settings-apply-to-child-scopes \
  --action-on-unmanage detachAll
```

What `actionOnUnmanage` means: say Manoj removes a zone from `zones`. The stack then does one of two things:

- **detach** it (stop managing it, but leave it in Azure);
- **delete** it.

Detach is the safe default. Delete means "removed from code means removed from Azure", like Terraform. You want that for temporary environments. You fear it for DNS.

**What great candidates add:**
- Deny settings create **deny assignments**. These override RBAC, also Owner. Exclude the pipeline identity, or you will block your own deployments.
- You can use stacks at resource group, subscription or management group level.
- A stack is not a policy. A stack protects *its own* resources. Policy rules apply to *everything* in a scope. You need both.

**Red flags:**
- "Blueprints are fine until 2027, no need to plan."
- `denyWriteAndDelete` with no excluded principals.
- `actionOnUnmanage` set to delete everywhere, with no preview step.

**Interviewer / AZ-305 scenario follow-up:** *You deployed the hub as a stack with denyWriteAndDelete. Now the on-call engineer is blocked from an urgent firewall rule change. How should you have designed this?*

**Answer:** Firewall **rules** change far more often than the firewall itself. So:

- Put the firewall resource in a stack with `denyDelete`.
- Manage the rule collection groups in a separate stack (or pipeline) with looser deny settings, or exclude certain actions.
- Define a break-glass path (emergency access). On-call can switch on an excluded principal through PIM. Every use sends an alert.

Protecting the platform must not make incidents impossible to fix.

**Interviewer / AZ-305 scenario follow-up:** *What happens to the resources if you delete the stack?*

**Answer:** It depends on the `actionOnUnmanage` setting used for the delete. Resources can be detached (left in place, no longer protected) or deleted with the stack. The deny assignments are removed. State the delete behaviour clearly in the command or pipeline. Never let the default surprise you on a production stack.

---

## Load balancing and the edge

Four services can "spread traffic", so people mix them up. For example, one of them never sees the traffic. It gives out an address and goes home.

### Q26. Front Door vs Application Gateway vs Traffic Manager vs Load Balancer: how do you choose?

> **The idea:** Ask two questions: is the traffic global or regional, and is it web traffic or plain network traffic? Each answer points to a service.

**Short answer:** Ask two questions: **global or regional?** and **HTTP(S) or not?**

- Global HTTP(S) → **Azure Front Door** (global edge, L7, caching, WAF).
- Regional HTTP(S) → **Application Gateway** v2 (L7, WAF, private frontends).
- Global, not HTTP, DNS-based → **Traffic Manager**.
- Regional L4 (any TCP/UDP) → **Load Balancer** Standard.

There is also a cross-region Load Balancer tier for global L4. L7 works on web requests. L4 works on network connections.

**Full answer:**

In month 4, EU customers complained that the TMS portal was slow. An engineer, meaning well, put **Traffic Manager** in front of the L7 app in UK South and West Europe. The delay did not change.

Traffic Manager works with **DNS** only. It gives the client an IP and then takes no further part.

- The client still does a TLS handshake (secure connection setup) across Europe to the origin (your server).
- There is no caching.
- Failover waits for DNS TTLs.

```mermaid
flowchart TB
  Q1{"Global or regional?"}
  Q2{"HTTP or HTTPS?"}
  Q3{"HTTP or HTTPS?"}
  AFD["Azure Front Door"]
  TM["Traffic Manager or cross-region Load Balancer"]
  AGW["Application Gateway v2"]
  LB["Load Balancer Standard"]
  Q1 -->|"global"| Q2
  Q1 -->|"regional"| Q3
  Q2 -->|"yes"| AFD
  Q2 -->|"no"| TM
  Q3 -->|"yes"| AGW
  Q3 -->|"no"| LB
```

| | Front Door | Application Gateway | Traffic Manager | Load Balancer |
|---|---|---|---|---|
| Scope | Global | Regional | Global | Regional (plus a cross-region tier) |
| Layer | L7 | L7 | DNS | L4 |
| How clients reach it | DNS answer points to a nearby edge PoP (entry site); unicast since May 2026 | Regional IP (public or private) | DNS answer, then direct to the endpoint | Regional IP |
| TLS termination (where encryption ends) | At the edge | At the gateway | No (not in the path) | No |
| WAF | Yes (Premium for managed rule sets and bot protection; check SKUs) | Yes (WAF v2) | No | No |
| Caching | Yes | No | No | No |
| Private origins | Private Link origins (Premium) | Private frontend IP; backends in VNets | n/a | Internal load balancer |
| Failover speed | Seconds, using health probes at the edge | Seconds within the region | Limited by DNS TTL | Seconds within the region |

Retirements to know:

- **Basic Load Balancer** and **Basic public IP** retired on 30 September 2025.
- **Application Gateway v1** retired on 28 April 2026.
- **Front Door (classic)** retires on 31 March 2027. It has accepted no new profiles since August 2025.

AetherCorp's fix was Front Door Premium with:

- origins in UK South and West Europe;
- latency-based routing (send users to the fastest region);
- static files cached at the edge;
- WAF at the edge.

Delay for EU users dropped. TLS now ends at a nearby edge, and the edge reuses open (warm) connections to the origin.

> 🔗 **Workload deep dive:** [System Design: L4 vs L7](#sd-load-balancing/h-l4-vs-l7-what-the-balancer-can-see) explains how L4 and L7 differ. [Which Azure load balancer?](#sd-load-balancing/h-which-azure-load-balancer) maps this to Azure. [Chapter 5](#az-load-balancing) has AetherCorp's version.

**What great candidates add:**
- Traffic Manager still has uses: global failover for non-HTTP services. It can also be an outer DNS layer that points *away* from Front Door in a worst case. See [Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer).
- Application Gateway for Containers is the L7 option built for AKS. The [Kubernetes and AKS track](#k8s-story) covers it.
- Session affinity (sticky sessions), WebSockets and long-lived connections behave differently on each service. Check the support for each.

**Red flags:**
- Traffic Manager to make an HTTP app faster around the world.
- Application Gateway as a global load balancer.
- New designs that use Basic Load Balancer or Front Door (classic).

**Interviewer / AZ-305 scenario follow-up:** *An internal business HTTP app in one region needs WAF protection. It must not be reachable from the internet. Which service?*

**Answer:** **Application Gateway v2 with WAF**, with a **private frontend IP** only. Put it in the spoke or hub. Staff reach it over ExpressRoute or VPN. Front Door always faces the internet. Check that private-only Application Gateway (no public IP) is supported in your region and SKU.

**Interviewer / AZ-305 scenario follow-up:** *An old TCP service (not HTTP) must fail over between UK South and West Europe. What do you use?*

**Answer:** Two choices:

- **Traffic Manager** with priority routing and TCP health probes;
- the **cross-region Load Balancer**, if you want one fixed global anycast IP (the same IP served from many places) and the service fits its limits. Check current regional support.

Front Door cannot help, because it only handles HTTP(S). Note that Traffic Manager failover is only as fast as DNS TTLs and client caching allow.

---

"So Traffic Manager makes the portal faster," says the candidate.

"It gives them an address," says Manoj. "Who shortens the long way across Europe?"

"Nobody?"

"Nobody. It's a very good signpost, on the same long road."

### Q27. When and how do you chain Front Door with Application Gateway, and how do you lock down the origin?

> **The idea:** Use two layers only when each does a job the other can't. Then make sure nobody can reach the back layer directly.

**Short answer:** Chain them (one behind the other) when you need two things:

- **global** routing, caching and WAF at the edge;
- **regional** L7 features that Front Door does not give you. Examples: private backends in a VNet, path-based routing to many internal services, mutual TLS to backends, or a rule that requires inspection in the region.

Lock the origin so that only **your** Front Door can reach it. Use Private Link from Front Door Premium where supported. Otherwise use the `AzureFrontDoor.Backend` service tag, plus a check of the `X-Azure-FDID` header for your profile's ID. And **do not run two WAFs with the same rules**.

**Full answer:**

AetherCorp fixed the Traffic Manager mistake of month 4. Then for a short time it had the opposite problem. Front Door had WAF in prevention (blocking) mode, and Application Gateway did too, both with default rule sets.

- Every false positive (a good request blocked) had two possible causes.
- Delay went up.
- The WAF bill doubled.

This is the chain they kept:

```mermaid
flowchart LR
  U["EU and UK customers"]
  AFD["Azure Front Door Premium with WAF"]
  subgraph UKS["UK South spoke"]
    AGW["Application Gateway v2 private frontend"]
    APP1["TMS web"]
    APP2["TMS API"]
  end
  U --> AFD
  AFD -->|"Private Link origin"| AGW
  AGW -->|"path /api"| APP2
  AGW -->|"path /"| APP1
```

| Layer | Job |
|---|---|
| Front Door Premium | Global entry at the edge, TLS at the edge, caching, global WAF (managed rules, bot protection, rate limits), failover between regions |
| Application Gateway v2 | Private L7 routing in one region to many backends, TLS all the way, rewrite rules. **No second WAF with managed rules**, or only a WAF tuned for what the edge cannot see. |

Ways to lock the origin, strongest first:

1. **Private Link origin** (Front Door Premium): the origin has no public endpoint at all. Supported origin types include App Service, storage, internal load balancers and Application Gateway. Check the current list.
2. **Network + header**: the origin's NSG or access restrictions allow only the `AzureFrontDoor.Backend` service tag. **And** the app (or an Application Gateway rule) checks that `X-Azure-FDID` equals your Front Door profile ID. The service tag alone is not enough, because traffic from every Front Door customer comes from it.

**What great candidates add:**
- Front Door health probes should call a real endpoint that checks dependencies (the things the app needs). But do not make it so strict that one slow dependency takes the whole region out of use.
- Host header: Front Door can send the original host name or the origin's host name. A mismatch breaks cookies, redirects and TLS checks.
- The chain adds one more step and more cost. If Front Door with Private Link origins to App Service is enough, do not add Application Gateway.

**Red flags:**
- "Front Door's IP ranges are ours, so allowing only them is enough."
- Two WAFs in prevention mode with the same managed rules.
- A public Application Gateway behind Front Door that anyone can reach directly.

**Interviewer / AZ-305 scenario follow-up:** *A penetration tester (a hired attacker) got past Front Door by calling the App Service's default hostname directly. What was missing, and how do you fix it?*

**Answer:** The origin was still open to the public. Fix it in one of two ways:

- a **Private Link origin**, with public network access turned off on the App Service;
- access restrictions that allow only the `AzureFrontDoor.Backend` service tag, with an `X-Azure-FDID` header check for your profile.

Then test the default hostname and any SCM (deployment site) endpoint again.

**Interviewer / AZ-305 scenario follow-up:** *Front Door already has a WAF. Why might a regulated customer still insist on Application Gateway?*

**Answer:** Some rules require inspection and TLS termination **inside the region and inside your network**. Or the backends are private only and cannot be Front Door origins.

Then keep Front Door for global entry and to absorb DDoS attacks (floods of traffic). Run the main WAF policy in one place, and agree which. Limit the other layer to rate limiting or custom rules. Write down the decision. This is a classic AZ-305 trade-off.

---

### Q28. How do you design WAF on Azure, and what goes wrong with it?

> **The idea:** A web application firewall inspects web requests for attacks. Watch what it would block before you let it block.

**Short answer:** Choose **one main WAF layer** for each path: Front Door for global apps on the internet, Application Gateway for regional or private ones.

1. Start in **Detection** mode (only log) with the current **Default Rule Set**.
2. Use the logs to add exclusions.
3. Switch to **Prevention** (block).

Add custom rules for rate limiting and geo-filtering (by country), and bot protection where available. What goes wrong: real users are blocked, there are two WAFs, or rule set versions are not managed.

**Full answer:**

The double WAF in month 4 taught AetherCorp three lessons:

- use one main policy per path;
- tuning is an ongoing process;
- rule set versions are supported only for a limited time.

Sanjay's rollout plan:

| Week | Step |
|---|---|
| 1 | Front Door WAF policy in **Detection** mode, DRS on, logs to Log Analytics |
| 2–3 | Check which rules matched real traffic. Add small exclusions (one field, one rule). |
| 4 | Switch to **Prevention** for the public site. Keep the API in Detection for one more week. |
| 5 | Custom rules: rate limit on login, geo-filter for countries with no customers, block known bad bots |
| Ongoing | Alert on sudden rises in blocked requests. Review exclusions every quarter. |

Rule sets:

- **DRS 2.2** (Default Rule Set) is GA on Application Gateway (February 2026) and Front Door (March 2026). It is based on CRS 3.3.4 plus Microsoft Threat Intelligence rules, at paranoia level 1 (strictness) by default.
- The support policy is now **N, N-1 and N-2** (the newest version and two before it).
- For existing policies, Front Door DRS 1.x support ends on 26 March 2027. No new DRS 1.x policies since 1 June 2026.
- The WAF of Application Gateway for Containers supports DRS 2.1 only.

Check the ruleset support policy page for current dates.

```bicep
// Front Door WAF policy. Shape only — check the current API version and rule set names.
resource waf 'Microsoft.Network/FrontDoorWebApplicationFirewallPolicies@2024-02-01' = {
  name: 'wafTmsProd'
  location: 'global'
  sku: { name: 'Premium_AzureFrontDoor' }
  properties: {
    policySettings: { enabledState: 'Enabled', mode: 'Detection' }
    managedRules: {
      managedRuleSets: [
        { ruleSetType: 'Microsoft_DefaultRuleSet', ruleSetVersion: '2.2', ruleSetAction: 'Block' }
        { ruleSetType: 'Microsoft_BotManagerRuleSet', ruleSetVersion: '1.1' }
      ]
    }
    customRules: {
      rules: [
        {
          name: 'RateLimitLogin'
          priority: 10
          ruleType: 'RateLimitRule'
          rateLimitDurationInMinutes: 1
          rateLimitThreshold: 100
          matchConditions: [
            { matchVariable: 'RequestUri', operator: 'Contains', matchValue: [ '/login' ] }
          ]
          action: 'Block'
        }
      ]
    }
  }
}
```

> 🔗 **Workload deep dive:** [System Design: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule) shows rate limiting at the edge from the workload side.

**What great candidates add:**
- WAF does not replace secure code. It gives you time and blocks known attack patterns.
- DDoS: Front Door absorbs L3/L4 attacks at the edge. For public IPs in VNets, consider **DDoS Protection** (network or IP protection), based on your risk and cost.
- WAF logs are very large. Send them to a Log Analytics table with a sensible retention period and plan. Otherwise they will appear in the cost review (Q38).

**Red flags:**
- Turning on Prevention on day 1 without tuning.
- Turning off whole rule groups to fix one false positive.
- Never upgrading the rule set version.

**Interviewer / AZ-305 scenario follow-up:** *You switched to Prevention. Now a customer's shipment upload fails with a 403. How do you fix it without weakening protection?*

**Answer:**

1. Find the request in the WAF logs by its tracking reference.
2. Find the **rule ID** and the **matched variable**. Perhaps a JSON field in the body has characters that look like SQL.
3. Add an **exclusion only for that field and that rule** (or rule group), not a global off switch.
4. If the upload needs a larger body, change the body size limit for that path, where supported.
5. Test again, and record the exclusion with a reason.

**Interviewer / AZ-305 scenario follow-up:** *Where should WAF go for an internal-only API reached over ExpressRoute?*

**Answer:** **Application Gateway WAF v2** with a private frontend. There is no public entry point, so Front Door has nothing to protect.

Some companies use no WAF for internal APIs. A principal answer weighs several things: risk from insiders, attackers moving sideways in the network, how sensitive the data is, and compliance. Do not just assume "internal means safe".

---
## Resilience and continuity

A promise takes three seconds to say and one minute to check. For example, two parts in a row that each work 99.9% of the time give only about 99.8%.

### Q29. How do you calculate a composite SLA, and how do you raise it?

> **The idea:** If every part must work, the chances multiply and the total drops. Spare copies work the other way and raise it.

**Short answer:**

- For parts **in series** (all must work), **multiply** their availabilities (the share of time each works). The result is lower than the weakest part.
- For **spare (redundant), independent** copies in parallel, availability is `1 − (1 − A) × (1 − B)`.

Raise it with redundancy (zones, regions), by removing parts that the chain depends on, and with graceful degradation (the app still works partly). Use the published SLAs (service level agreements) for your exact SKUs and setup. The numbers below are **examples only**.

**Full answer:**

In month 6, the sales team had promised a customer "99.99% availability" for the TMS portal. Nobody had done the maths. You did it on the whiteboard with **example** figures (check each service's current SLA for real numbers):

```mermaid
flowchart LR
  AFD["Azure Front Door - example 99.99"]
  APP["App Service - example 99.95"]
  SQL["Azure SQL Database - example 99.99"]
  KV["Key Vault - example 99.99"]
  AFD --> APP
  APP --> SQL
  APP --> KV
```

Series (one region), with example figures:

`0.9999 × 0.9995 × 0.9999 × 0.9999 ≈ 0.9992`

The result is about **99.92%**, or roughly 7 hours of allowed downtime a year. That is *below* the weakest single part (99.95%), and well below the promised 99.99%.

Two regions, both active, behind Front Door (if the two regional stacks fail independently):

- Regional stack (App, SQL, Key Vault) ≈ `0.9995 × 0.9999 × 0.9999 ≈ 0.9993`.
- Two in parallel: `1 − (1 − 0.9993)² ≈ 0.9999995`.
- Then in series with Front Door: `0.9999 × 0.9999995 ≈ 0.9999`, about **99.99%**.

| Design (example figures) | Composite | Downtime per year, roughly |
|---|---|---|
| Single region, serial | 99.92% | 7 hours |
| Two regions active-active + Front Door | 99.99% | 53 minutes |
| Same, but SQL as a single shared primary in one region | Limited by that primary path | Hours again |

The last row is the lesson. Two regions that both depend on **one** database primary are not two independent stacks. The parallel formula works only when the copies fail **independently**.

**What great candidates add:**
- An SLA is a **money promise** (service credits back to you), not a forecast. Base your SLO (your own target) on measured reliability. Base your design target on business need.
- SLAs often depend on setup: zone-redundant or multi-instance deployments, a certain tier, two or more instances. Read the conditions.
- Things you do not own count too: identity, DNS, the CI/CD (build and release) path for urgent fixes, outside APIs.
- [System Design: composite availability](#sd-numbers/h-composite-availability-chains-and-pairs) shows the maths with more worked examples.

**Red flags:**
- Giving the highest single SLA as the SLA of the whole system.
- Adding the percentages.
- Treating active-passive (one running, one waiting) with untested failover as if it were parallel redundancy.

**Interviewer / AZ-305 scenario follow-up:** *The business needs 99.99% for the portal. The database tier offers only an example 99.99% in one region. Can one region work?*

**Answer:** Unlikely. Anything in series with the database pulls the total below 99.99%. Options:

- a **second region** with geo-replication or a failover group, and automatic, tested failover;
- fewer serial dependencies (cache reads, queue writes), so the portal works partly instead of failing;
- agree a new target that the business really needs and can pay for.

A principal candidate also asks: does 99.99% apply to the whole portal, or only to the most important user journeys?

**Interviewer / AZ-305 scenario follow-up:** *Why might the availability you measure be lower than the composite SLA you calculated?*

**Answer:** The calculation covers only platform failures. Real downtime also comes from:

- your **own** changes (bad deploys, config errors, expired certificates);
- dependencies that you left out;
- failover that takes longer than expected;
- partial failures (slow, not down) that the SLA does not count.

That is why you measure SLOs from the user's side.

---

### Q30. Availability zones vs availability sets: what does each protect against?

> **The idea:** Both spread your machines so one failure doesn't take them all. They differ in how far apart the copies are.

**Short answer:**

- An **availability set** spreads VMs across **fault domains** (separate racks with their own power and network). It also uses **update domains** (groups restarted at different times for maintenance). All of this is **inside one datacentre**.
- **Availability zones** spread VMs across **separate datacentres** in the region.

Zones protect against more. Use them by default where the region supports them. Use sets for regions without zones or for old limits.

**Full answer:**

AetherCorp's reporting VMs (Tier 1, Q17) were both in zone 1. Before that, in the uncontrolled setup, they were in an availability set. Someone had called it "HA". It was, for rack failures and planned maintenance. It was not for the cooling incident.

| | Availability set | Availability zones |
|---|---|---|
| Protects against | Rack (fault domain) failure, planned maintenance of the host | Datacentre (zone) failure, plus rack and maintenance |
| Scope | One datacentre | Several datacentres in one region |
| Latency (delay) between instances | Lowest | Low, a little higher across zones |
| Cost of data between instances | None | **None**: data transfer between zones is free since May 2024 |
| Combine with the other? | No, a VM is in a set or in a zone | — |
| Modern option | Virtual Machine Scale Sets with **flexible orchestration**, spread across zones (or fault domains in regions without zones) | Same |

```mermaid
quadrantChart
  title Resilience vs relative cost for VM layouts
  x-axis Lower cost --> Higher cost
  y-axis Lower resilience --> Higher resilience
  quadrant-1 Robust but pricey
  quadrant-2 Best value
  quadrant-3 Fragile
  quadrant-4 Overspend
  Single VM: [0.1, 0.1]
  Availability set: [0.3, 0.35]
  Zone-spread scale set: [0.4, 0.65]
  Two regions warm standby: [0.7, 0.85]
  Two regions active-active: [0.9, 0.95]
```

For AetherCorp, every new tier that uses VMs has:

- a flexible scale set spread across three zones;
- a zone-redundant Standard Load Balancer in front;
- ZRS disks, where a stateful VM (one that keeps data) must be attached again somewhere else.

**What great candidates add:**
- Each region limits the number of fault and update domains in a set. Check current values.
- To survive a zone failure, the **whole path** must survive it (load balancer frontend, NAT, data tier).
- Proximity placement groups keep VMs close together for low delay. This works against spreading, so you lose resilience.

**Red flags:**
- "An availability set protects against a datacentre outage."
- Putting a VM in both a set and a zone.
- Single-instance VMs in production, with "we will restore from backup" as the HA (high availability) plan.

**Interviewer / AZ-305 scenario follow-up:** *You must use a region with no availability zones. How do you get the highest availability inside the region?*

**Answer:**

- Use a flexible scale set (or an availability set) to spread across fault domains.
- Run at least two instances per tier.
- Use services whose regional SLA does not depend on zones.

Then accept this: for you, a datacentre failure is a **regional** event. So the DR design (backup, ASR or a second region) carries that risk. Tell the business clearly. ASR is Azure Site Recovery.

**Interviewer / AZ-305 scenario follow-up:** *Does spreading across zones change how you design the app?*

**Answer:** Yes.

- Copying data synchronously (at once) across zones adds delay. Very chatty protocols may need tuning.
- Leader election and quorum (a majority vote) need an odd number of zones, or a witness (an extra voter).
- Deploy each zonal resource (zonal NAT Gateway, public IP, disk) in every zone. Routing must not send zone 2's traffic through zone 1's NAT.

---

### Q31. Azure Backup vs Azure Site Recovery: what's the difference, and when do you need both?

> **The idea:** One keeps past copies you can restore. The other keeps a running copy ready to take over elsewhere.

**Short answer:**

- **Azure Backup** keeps **copies from points in time** that you can restore. It protects against deletion, broken data and ransomware. It keeps them for days to years.
- **Azure Site Recovery (ASR)** **copies VMs and servers all the time** to another region (or from on-premises to Azure). Then you can **fail over** (switch over) quickly and lose little data.

Backup answers "give me Tuesday's data back". ASR answers "run the system somewhere else now". Most production VM estates need both.

**Full answer:**

In month 6, an outage in one region showed AetherCorp's gap. Everything was backed up, but nothing could *run* anywhere else in time. Restoring 60 VMs from backups into UK West would have taken most of a day. The TMS contract promised four hours.

| | Azure Backup | Azure Site Recovery |
|---|---|---|
| Purpose | Restore data to a point in time | Move running workloads to another location |
| Typical RPO (data you may lose) | Hours (daily, or hourly with the Enhanced policy for VMs) | Minutes (copying all the time) |
| Typical RTO (time to be back) | Hours (restore, then start) | Minutes to an hour (planned, automatic failover) |
| Protects against | Deletion, corruption, ransomware, bad changes | Regional or site outage |
| Is bad data copied too? | No, older points are kept | Yes, broken data is copied. Recovery points help a little. |
| Vault | Recovery Services vault or Backup vault | Recovery Services vault |
| Key features | Soft delete, **immutable vaults**, **multi-user authorisation**, cross-region restore on GRS vaults | Recovery plans, **test failover** with no impact, failback (switching back) |

```mermaid
stateDiagram-v2
  [*] --> Protected: replication healthy
  Protected --> TestFailover: quarterly drill
  TestFailover --> Protected: clean up test
  Protected --> FailedOver: region outage, recovery plan runs
  FailedOver --> Committed: commit after checks
  Committed --> Reprotected: reverse replication
  Reprotected --> FailedBack: planned failback
  FailedBack --> Protected
```

Kiran runs AetherCorp's design since month 6:

- **ASR** for the stateful VM tiers in the TMS, copying UK South → UK West. Recovery plans start the database VMs first, then the app VMs, then run a script that updates DNS records.
- **Azure Backup** for every VM. It uses the Enhanced policy where hourly points are needed. The vault is **immutable** (backups cannot be changed or deleted). **Multi-user authorisation** means one hacked admin cannot turn protection off. Cross-region restore is on.
- **Built-in protection** for PaaS services: Azure SQL failover groups and automatic backups, storage GZRS with versioning and soft delete. ASR does not protect PaaS services.

**What great candidates add:**
- Soft delete and immutability in Backup are the answer to **ransomware**. Replication alone also copies the encrypted files.
- ASR needs free capacity in the target region when you fail over. For important tiers, consider capacity reservations.
- A test failover into a separate VNet proves your RTO without an outage. An RTO that nobody has tested is a guess.

**Red flags:**
- "We have GRS, so we don't need backups."
- "ASR is our backup."
- Never having run a test failover.

**Interviewer / AZ-305 scenario follow-up:** *Ransomware encrypted the TMS file server, and ASR has already copied the encrypted files to UK West. How do you recover?*

**Answer:** Use **Azure Backup**. Restore the VM or files from the last clean recovery point. Soft delete and an immutable vault stop the attacker deleting it. ASR's recovery points cover only a short time and may all be infected.

Then:

1. Change the passwords and keys.
2. Find how the attacker got in.
3. Check why the attacker could reach the file server.

This case proves that you need both tools.

**Interviewer / AZ-305 scenario follow-up:** *What is the cheapest way to give a less important VM workload a regional DR option?*

**Answer:** Azure Backup with a **GRS vault and cross-region restore**. The RPO is the last backup that has been copied (hours). The RTO is the time to restore (hours).

There is no cost for a standby. If the business accepts this, the ongoing replication and storage costs of ASR are not worth it. Choose the tool that fits the agreed RPO and RTO (Q32).

---

"How much data may we lose?" asks the candidate.

"None," says Sandeep.

"And how long may it be down?"

"Not at all."

"Then we need two of everything, always running. Shall I ask again when you've seen the price?"

Sandeep thinks about it. "Ask again."

### Q32. What are RPO and RTO, and how do they drive the architecture?

> **The idea:** RPO is about lost data and RTO is about lost time. The business sets both, and they decide what you build and pay for.

**Short answer:**

- **RPO** (recovery point objective) is how much data you can afford to lose, measured in time.
- **RTO** (recovery time objective) is how long you can be down.

The **business** decides both, for each workload. They choose the DR pattern: backup and restore (hours to days), pilot light (only the core runs), warm standby (a small copy runs), or active-active (near zero). Lower RPO and RTO cost more. They only count if you have **tested** them.

**Full answer:**

Month 6 again. The TMS contract said "RTO 4 hours, RPO 15 minutes". The real design gave an RPO of 24 hours (nightly backups) and an RTO nobody had tested. Sandeep asked directly: "Which is true, the contract or the system?"

You and the business owners sorted the workloads into tiers (levels of importance):

| Tier | Example workload | RPO | RTO | Pattern | Azure building blocks |
|---|---|---|---|---|---|
| **Tier 0** | TMS shipment API | ≤ 5 min | ≤ 1 hour | Warm standby or active-active | Front Door, SQL failover group, GZRS, ASR or redeploy from IaC |
| **Tier 1** | Customer portal | ≤ 15 min | ≤ 4 hours | Warm standby | ASR, SQL geo-replication |
| **Tier 2** | Internal reporting | ≤ 24 hours | ≤ 24 hours | Backup and restore | Azure Backup with cross-region restore |
| **Tier 3** | Development and test | Best effort | Days | Rebuild from IaC | Bicep and Terraform |

The tier numbers are only names, so say what yours mean. In [Chapter 7](#az-bcdr), Tier 0 is the foundation, such as DNS and the hub. There, ShipTrack booking is Tier 1.

```mermaid
timeline
  title A region outage for a Tier 1 workload
  Last good replication : RPO window starts here
  Outage begins : Monitoring alert fires
  Decision to fail over : Incident lead declares DR
  Recovery plan runs : Database then app then DNS
  Service restored : RTO window ends here
```

The architect's points:

- **Replication sets the RPO.** Asynchronous geo-replication always lags a little. Synchronous replication across distant regions is rarely practical.
- **RTO is mostly people and process.** It includes noticing the problem, deciding to fail over, runbooks (written steps), DNS or Front Door changes and checks. Automate what you can, and practise the rest.
- **Dependencies set the minimum.** A Tier 0 app that needs a Tier 2 identity or DNS service has a Tier 2 RTO.

> 🔗 **Workload deep dive:** [System Design: RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) covers the data choices behind each pattern. [Chapter 7](#az-bcdr) has AetherCorp's full drill (practice run).

**What great candidates add:**
- Ask for RPO and RTO **for each workload**, not one number for the company.
- Plan **failback** (going back) too. It is often harder than failover.
- In each drill, measure the real RPO and RTO and report them next to the targets.

**Red flags:**
- Mixing up RPO and RTO.
- Choosing active-active for everything.
- An RTO with no proof from a drill.

**Interviewer / AZ-305 scenario follow-up:** *A workload on Azure SQL needs RPO near zero and RTO under 15 minutes across regions. What do you recommend?*

**Answer:**

- An **auto-failover group** (or active geo-replication with automatic failover) to the second region.
- The app deployed and running (warm) in both regions.
- **Front Door** routing with health probes.
- Connection strings that use the failover group listener (one name that follows the primary).

Be honest: copying between regions is asynchronous. So "near zero" means seconds, not zero. For zero, you must accept the delay of synchronous designs or change how writes work. Then prove the RTO in a drill.

**Interviewer / AZ-305 scenario follow-up:** *In the first DR drill, why might the measured RTO be three times the target?*

**Answer:** The usual causes:

- waiting for someone senior enough to declare a disaster;
- a runbook that expected access the on-call engineer did not have;
- DNS TTLs;
- a hidden dependency that still points to the primary (a fixed endpoint, a secret in a Key Vault in that region);
- quota or capacity in the second region;
- manual checks.

Fix them, then practise again. The first drill is expected to fail.

---

## Egress, routing and hybrid connectivity

The way out gets little attention, until it's closed. For example, thousands of connections share one public address, and at 9 a.m. there's no port left for the next one.

### Q33. How does outbound internet access work in Azure, what is SNAT port exhaustion, and why use NAT Gateway?

> **The idea:** Outgoing connections borrow a limited set of ports on a public IP. If they run out, new connections fail.

**Short answer:** Outgoing connections from private IPs use **SNAT** (source address translation): the private address is swapped for a public IP.

- Each public IP has a limited number of **SNAT ports**.
- Every outgoing connection to the same destination IP and port uses one.
- If they run out, new connections fail. This is **SNAT port exhaustion**.

**NAT Gateway** gives a subnet its own SNAT ports when needed: about 64,000 per public IP, up to 16 IPs (check current limits). It is the recommended way out. Since 31 March 2026, new VNets have **no default outbound access**, so you must set up a way out anyway.

**Full answer:**

At 9 a.m. on a Monday in month 7, the TMS integration workers started to fail calls to a carrier (delivery company) API. Calls timed out now and then, with no errors in the app.

The workers ran behind a load balancer. Its **outbound rules** gave each worker a small, fixed number of SNAT ports. Monday's backlog meant thousands of short connections to one carrier endpoint. The ports ran out.

The ways out (egress options):

| Option | SNAT ports | Notes |
|---|---|---|
| Default outbound access | Automatic and shared | Retired for new VNets on 31 March 2026 (private subnets by default). Never use it in production. |
| Instance public IP | All ports for that VM | Exposes the VM. Does not scale. |
| Load Balancer outbound rules | A fixed share set in advance per instance | Fine for small, steady use. Ports often run out. |
| **NAT Gateway** | Given when needed, shared by the subnet | Recommended for most subnets. It is a zonal resource. |
| Azure Firewall (via UDR) | The firewall's public IPs | Inspection and FQDN rules. You can add NAT Gateway on the firewall subnet for more ports. |

```mermaid
flowchart LR
  subgraph SPK["TMS spoke"]
    W["Integration workers"]
  end
  subgraph HUB["Hub VNet"]
    FW["Azure Firewall"]
    NAT["NAT Gateway with two public IPs"]
  end
  CAR["Carrier API on the internet"]
  W -->|"UDR 0.0.0.0/0 to firewall"| FW
  FW --> NAT
  NAT --> CAR
```

AetherCorp's fix had two parts:

- Workers' outgoing traffic now goes through the hub firewall, which allows only the carrier APIs by FQDN. The firewall subnet has a **NAT Gateway** with two public IPs. So SNAT ports come from the NAT Gateway's large shared pool.
- The app team reused HTTP connections (a pooled `HttpClient`), not a new one for each call. This cut port use by about ten times.

```hcl
# Shape only — check the current AzureRM docs and SKUs.
resource "azurerm_nat_gateway" "hub" {
  name                    = "ng-hub-uks"
  location                = var.location
  resource_group_name     = var.hub_rg
  sku_name                = "Standard"
  idle_timeout_in_minutes = 4
  zones                   = ["1"]
}
resource "azurerm_nat_gateway_public_ip_association" "hub" {
  nat_gateway_id       = azurerm_nat_gateway.hub.id
  public_ip_address_id = azurerm_public_ip.ng_hub_1.id
}
resource "azurerm_subnet_nat_gateway_association" "fw" {
  subnet_id      = azurerm_subnet.firewall.id
  nat_gateway_id = azurerm_nat_gateway.hub.id
}
```

**What great candidates add:**
- NAT Gateway (Standard) is **zonal**. To survive a zone failure, use one per zone with zonal subnets. Or check the current status of zone-redundant NAT Gateway SKUs.
- NAT Gateway charges per hour **and per GB processed**. That GB charge was one line in Seema's £180K bill (Q38).
- SNAT exhaustion shows in metrics (SNAT connection count, dropped packets) before users notice it. Set alerts on them.
- Reusing connections in the app matters as much as ports. [System Design: HttpClient pooling](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns) shows the .NET pattern.

**Red flags:**
- Relying on default outbound access in 2026.
- "Add more VMs" as the fix for SNAT exhaustion (each VM then gets a smaller share of load balancer outbound ports).
- Not knowing NAT Gateway is zonal.

**Interviewer / AZ-305 scenario follow-up:** *A partner requires a fixed source IP for your calls to their API. What do you design?*

**Answer:** Use a **NAT Gateway** (or the firewall's public IP) with **static Standard public IPs** or a public IP prefix (a block of IPs). Attach it to the subnet that makes the calls, and give the partner those IPs.

Write down that adding an IP to the NAT Gateway changes the source addresses. So ask the partner to allow a new IP *before* you attach it.

**Interviewer / AZ-305 scenario follow-up:** *A subnet has a UDR that sends 0.0.0.0/0 to the firewall. You add a NAT Gateway to the same subnet. Which one wins?*

**Answer:** The **UDR** decides the next hop (the next stop for traffic). Traffic goes to the firewall. The NAT Gateway on that spoke subnet is not used for it. So AetherCorp attaches the NAT Gateway to the **firewall's** subnet. Then the firewall's outgoing traffic uses it. Check effective routes to confirm the path.

---

### Q34. What are user-defined routes and forced tunnelling, and what do they break?

> **The idea:** Azure picks routes by itself unless you override them. Sending everything through one place is powerful, but it can break return paths.

**Short answer:**

- **UDRs** (user-defined routes, in route tables) replace Azure's default routes for a subnet. Usually they send `0.0.0.0/0` (everything) and spoke-to-spoke ranges to the hub firewall's private IP (next hop: virtual appliance).
- **Forced tunnelling** sends internet traffic to on-premises (or to an NVA), not straight out.

They break things in three ways:

- platform or management traffic goes the wrong way;
- **asymmetric routing** (the request and reply use different paths);
- they forget the **/32 routes** of private endpoints.

**Full answer:**

In month 2, the Leeds security team said all internet traffic must go through the Leeds proxy. Ritu advertised a default route over ExpressRoute, so Azure VMs sent internet traffic to Leeds. Then three things broke:

- Windows activation;
- the management traffic of a PaaS service;
- the VPN tunnel during the backup window, which could not carry the extra traffic.

How Azure chooses a route:

1. The **longest prefix match** (the most exact range) wins.
2. If prefixes are equal, UDR beats BGP (routes learned from the network), and BGP beats system routes.

```mermaid
flowchart LR
  subgraph SPK["Spoke subnet with route table"]
    VM["vm-tms-api"]
  end
  FW["Azure Firewall in hub"]
  ONP["Leeds via ExpressRoute"]
  NET["Internet"]
  PEP["Private Endpoint 10.100.9.4/32"]
  VM -->|"0.0.0.0/0 to 10.100.0.68"| FW
  VM -->|"10.0.0.0/14 to 10.100.0.68"| FW
  FW --> NET
  FW --> ONP
  VM -->|"system /32 route, bypasses UDR"| PEP
```

AetherCorp's route design:

| Subnet | Routes | Why |
|---|---|---|
| Spoke workload subnets | `0.0.0.0/0` → firewall; on-premises ranges → firewall; turn off BGP route propagation | All outgoing and hybrid traffic is inspected |
| `GatewaySubnet` | Only certain spoke prefixes → firewall (if you inspect hybrid traffic); **never** `0.0.0.0/0` | A default route here breaks the gateway |
| `AzureFirewallSubnet` | `0.0.0.0/0` → Internet (or on-premises for forced tunnelling, with a management NIC) | The firewall's way out |
| PE (private endpoint) subnet | Set `privateEndpointNetworkPolicies` to `RouteTableEnabled`. Add a UDR for a prefix as wide as the VNet prefix, so replies from private endpoints go through the firewall. | Otherwise private endpoint traffic skips the firewall in one direction (asymmetric) |

The private endpoint trap:

- Each private endpoint adds a **/32 system route** (a route to exactly one address).
- The longest prefix wins. So your `10.100.0.0/16 → firewall` route does not catch it, and **0.0.0.0/0 does not override it**.
- To inspect private endpoint traffic, turn on route table support for the PE subnet. Use a UDR at least as wide as the VNet prefix. This follows Microsoft's guidance; check the current docs.

Forced tunnelling for Azure Firewall needs the **management** traffic kept separate, with a management NIC and `AzureFirewallManagementSubnet`. Then the firewall can still reach its control plane while data goes to on-premises. With **Virtual WAN**, forced tunnelling of internet traffic needs routing intent with a private routing policy.

**What great candidates add:**
- **Asymmetric routing** through a stateful firewall drops connections. The first packet (SYN) goes through the firewall, but the reply (SYN-ACK) goes around it. Check every UDR change in both directions.
- Turn off **gateway route propagation** on spoke route tables. Otherwise on-premises BGP routes override your firewall routes.
- First use **next hop** and **effective routes** in Network Watcher.

**Red flags:**
- A `0.0.0.0/0` UDR on `GatewaySubnet`.
- Assuming a `0.0.0.0/0` UDR inspects private endpoint traffic.
- Forcing everything through on-premises "for security" without checking that the circuit is big enough.

**Interviewer / AZ-305 scenario follow-up:** *You add a UDR to send spoke traffic to the firewall. Now connections from on-premises to a spoke VM hang after the handshake (connection setup). Why?*

**Answer:** **Asymmetric routing.**

- Traffic from on-premises comes through the gateway straight to the spoke (gateway system routes).
- The spoke's reply follows the UDR to the firewall.
- The firewall never saw the first packet (SYN), so it drops the reply.

Fix it in one of two ways:

- on `GatewaySubnet`, also send spoke prefixes to the firewall, so both directions go through it;
- or leave on-premises ranges out of the spoke UDR.

Inspect both directions or neither.

**Interviewer / AZ-305 scenario follow-up:** *Security wants all internet traffic from Azure inspected on-premises. What does this design cost?*

**Answer:** Every byte of Azure internet traffic crosses ExpressRoute or VPN twice (to Leeds and then out). This adds:

- delay;
- load on the circuit and on the on-premises proxy;
- a hard dependency: no hybrid link means no internet access.

Many companies instead run **Azure Firewall Premium** in the hub (TLS inspection, IDPS, URL filtering) and send logs to the central SIEM (security log system). This gives the same control without sending traffic there and back (hairpinning). Show both options with their costs, and let security choose.

---
### Q35. Compare the Azure Firewall SKUs. How do you choose, and how does it compare with an NVA?

> **The idea:** Start from the inspection you need. A basic filter, a standard firewall and deep inspection of encrypted traffic are different levels.

**Short answer:**

- **Basic** (about 250 Mbps, two fixed instances, threat intelligence only alerts) is for small environments.
- **Standard** (L3–L7 filtering, FQDN and web categories, autoscale up to 30 Gbps) is the default for most hubs.
- **Premium** adds **TLS inspection**, **IDPS** that matches known attack patterns (over 67,000 signatures) and **URL filtering**. It scales up to 100 Gbps.

Choose Premium when compliance or your threat model (what attacks you fear) needs inspection of encrypted traffic. Choose a third-party NVA when you need features or ways of working that Azure Firewall does not offer. Then you own its HA.

**Full answer:**

In month 2, AetherCorp's hub had two third-party firewall VMs:

- Ritu patched them by hand;
- they were in one zone;
- someone had set up their load balancer once and never again.

Sanjay wanted IDPS and TLS inspection for the regulated customer workloads. The choice had three columns:

| | Basic | Standard | Premium |
|---|---|---|---|
| Throughput (per Microsoft; check current figures) | About 250 Mbps | Autoscale up to 30 Gbps | Up to 100 Gbps |
| Scaling | 2 fixed instances | Autoscale | Autoscale |
| Network and application rules | Yes | Yes | Yes |
| FQDN filtering and web categories | Limited | Yes | Yes, plus full URL filtering |
| Threat intelligence (lists of known bad addresses) | Alert only | Alert and deny | Alert and deny |
| TLS inspection | No | No | **Yes** |
| IDPS | No | No | **Signature-based, 67k+ signatures** |
| Typical fit | Small or branch-like environments | Most enterprise hubs | Regulated, high-threat or PCI-like workloads |

> **Watch out!** With IDPS and TLS inspection fully on, Premium is slower than its top number. Published figures differ between pages. Choose the size from Microsoft's current performance page and a load test, not from marketing material.

AetherCorp chose **Premium** in the UK South hub, because of regulated customers. It inspects TLS for outgoing traffic to unknown places. It chose **Standard** in the West Europe hub at first.

Both are managed with a **Firewall Policy** hierarchy:

- a parent policy with company-wide rules (threat intelligence, DNS proxy, deny lists);
- child policies for each region.

```bicep
// Shape only — check the current API version.
resource parentPolicy 'Microsoft.Network/firewallPolicies@2024-05-01' = {
  name: 'fwp-aethercorp-base'
  location: 'uksouth'
  properties: {
    sku: { tier: 'Premium' }
    threatIntelMode: 'Deny'
    dnsSettings: { enableProxy: true }
    intrusionDetection: { mode: 'Alert' }   // move to Deny after tuning
  }
}
```

Firewall vs NVA:

| Choose Azure Firewall when | Choose an NVA when |
|---|---|
| You want a managed service that scales itself and spreads across zones | You need a vendor's features (a certain SD-WAN link, advanced proxying) |
| You want policy as code in Bicep or Terraform with everything else | Your security team uses that vendor everywhere and needs one console |
| You want to use Virtual WAN routing intent and Firewall Manager | You accept that you own HA (load balancers on both sides, zones, patching) |

**What great candidates add:**
- TLS inspection needs an intermediate CA certificate in Key Vault that clients trust. Plan the PKI (certificate system) and the exceptions (banking and health sites, apps with certificate pinning).
- Deploy the firewall across **zones**. Give its subnet enough SNAT capacity (NAT Gateway, Q33).
- You pay for each GB the firewall processes. Sending everything through it, also heavy traffic inside Azure (east-west), is a cost decision (Q38).

**Red flags:**
- "NSGs are enough; we do not need a firewall", for a company with hybrid and regulated workloads.
- Buying Premium without turning on or tuning IDPS and TLS inspection.
- An NVA pair in one zone, without load balancing that uses health probes.

**Interviewer / AZ-305 scenario follow-up:** *A requirement says "inspect outgoing HTTPS traffic for harmful content and block by the full URL path". Which SKU?*

**Answer:** **Premium.** Full URL filtering and content inspection need **TLS inspection**. Finding harmful content needs **IDPS**. Both are only in Premium. Standard can filter by FQDN and web category, but cannot see inside TLS.

**Interviewer / AZ-305 scenario follow-up:** *The firewall is the biggest cost in the hub. How would you lower it without lowering security?*

**Answer:**

1. Check what goes through it.
2. Where inspection is not needed, reach PaaS through private endpoints inside the spoke.
3. Do not send heavy traffic inside one workload there and back through the firewall.
4. Choose the right SKU for each hub (Standard where Premium features are not used).
5. Stop non-production firewalls on a schedule, where supported.
6. Measure processed GB by source, before and after.

Do not remove inspection that a control really requires.

---

### Q36. VPN Gateway vs ExpressRoute: how do you choose, and how do you make hybrid connectivity resilient?

> **The idea:** A VPN travels over the internet, and ExpressRoute uses a private circuit. Choose by speed and steadiness, then add a second path.

**Short answer:**

- **Site-to-site VPN** runs **IPsec (encryption) over the internet**. It is quick to set up, encrypted and cheaper. Its bandwidth and delay change with the internet.
- **ExpressRoute** is a **private circuit** through a network provider into Microsoft's edge. It has steady delay, more bandwidth and an SLA. It is not encrypted by default, and it takes weeks to set up.

Production hybrid usually means ExpressRoute with **two circuits or ExpressRoute Metro**, plus a VPN as a backup path.

**Full answer:**

In AetherCorp's month-2 crisis, the VPN dropped during the Leeds backup window. One VPN tunnel carried both production integration traffic *and* nightly backups to Azure, over a busy internet link. This was Ritu's design after that:

```mermaid
flowchart LR
  subgraph LEEDS["Leeds datacentre"]
    R1["Edge router 1"]
    R2["Edge router 2"]
  end
  subgraph MSEE["Microsoft edge in London"]
    E1["ExpressRoute Metro edge site A"]
    E2["ExpressRoute Metro edge site B"]
  end
  subgraph HUB["UK South hub"]
    ERGW["ExpressRoute gateway zone-redundant"]
    VPNGW["VPN Gateway active-active backup"]
  end
  R1 --> E1
  R2 --> E2
  E1 --> ERGW
  E2 --> ERGW
  R1 -.->|"IPsec over internet"| VPNGW
  R2 -.->|"IPsec over internet"| VPNGW
```

| | Site-to-site VPN | ExpressRoute |
|---|---|---|
| Path | Internet, IPsec encrypted | Private provider circuit to Microsoft edge |
| Bandwidth | Lower; depends on gateway SKU and internet | Higher, provisioned circuit sizes |
| Latency | Variable | Predictable |
| Encryption | Yes, IPsec | Not by default: add MACsec (ExpressRoute Direct) or IPsec over ExpressRoute |
| Time to provision | Hours | Weeks (provider dependent) |
| Resilience pattern | Active-active gateway, two on-premises devices | Two circuits in different peering locations, or **ExpressRoute Metro** (two edge sites in one city area, GA October 2024), zone-redundant gateway, VPN backup |
| Extras | — | **FastPath** (data skips the gateway; GA in public regions; for private endpoints only on ExpressRoute Direct, limited GA). **Global Reach** (connects circuits through Microsoft's network, GA). |

AetherCorp's rules for resilience:

- **Use and monitor** both links of a circuit. A circuit with one link down is a single point of failure that still looks healthy.
- Use **zone-redundant** gateway SKUs.
- A VPN backup works only if two things are true. Routing prefers ExpressRoute and falls back cleanly (BGP, with route preferences on both sides). And the VPN has enough bandwidth for the critical traffic during failover.
- Keep **backup traffic** off the integration path, or make the path big enough.

**What great candidates add:**
- When **not** to use ExpressRoute: a few hundred Mbps of unimportant traffic, a short migration, or branches better served by SD-WAN (software-managed links) into Virtual WAN.
- ExpressRoute private peering connects to VNets. Microsoft peering reaches Microsoft public services. Most companies need only private peering plus private endpoints.
- FastPath on Metro circuits: status not confirmed. Check current docs.

**Red flags:**
- "ExpressRoute is encrypted because it's private."
- One circuit, one provider, one on-premises router, and calling it "redundant".
- Not knowing how long a new circuit takes to set up.

**Interviewer / AZ-305 scenario follow-up:** *The requirement says "hybrid connectivity with steady delay and at least 1 Gbps, and traffic must be encrypted in transit". What do you recommend?*

**Answer:** **ExpressRoute**, for steady delay and bandwidth, plus **encryption**:

- MACsec if you use ExpressRoute Direct;
- or an IPsec site-to-site VPN **over** ExpressRoute private peering. Check that the VPN gateway SKU can carry 1 Gbps.

A plain VPN over the internet fails the delay requirement. Plain ExpressRoute fails the encryption requirement.

**Interviewer / AZ-305 scenario follow-up:** *Leeds and a new Frankfurt office each have their own ExpressRoute circuit. They need to talk to each other privately. What is the simplest option?*

**Answer:** **ExpressRoute Global Reach.** It connects the two circuits through Microsoft's network. Leeds and Frankfurt then talk without going through a VNet or the internet. Check that both peering locations support it, and check the cost. Another option is Virtual WAN with both circuits connected to hubs. This gives transitive routing between branches.

---

### Q37. What is Virtual WAN, and when would you choose it over a customer-managed hub-and-spoke?

> **The idea:** Virtual WAN lets Microsoft run the hub routing for you. That pays off with many regions and branches.

**Short answer:** **Virtual WAN** is a networking service that Microsoft manages. Its **hubs** route traffic between all of these:

- VNets;
- branches (VPN, SD-WAN);
- users (point-to-site VPN);
- ExpressRoute.

You can add secured hubs (Azure Firewall or supported NVAs) and use **routing intent** to send private and internet traffic through them.

Choose it for **many regions, many branches or SD-WAN**, and when you want Microsoft to run the hub routing. For a few VNets in one or two regions, your own hub is simpler and cheaper.

**Full answer:**

By month 8, AetherCorp had two regions, Leeds, a Frankfurt office, 40 warehouses on SD-WAN and plans for a US region. Their own hubs worked. But every new spoke needed UDRs in three places, and only Ritu understood them all.

```mermaid
flowchart TB
  VWAN["Virtual WAN"]
  subgraph H1["Secured hub UK South"]
    FW1["Azure Firewall"]
  end
  subgraph H2["Secured hub West Europe"]
    FW2["Azure Firewall"]
  end
  S1["UK spokes"]
  S2["EU spokes"]
  LEEDS["Leeds via ExpressRoute"]
  WH["Warehouses via SD-WAN"]
  VWAN --- H1
  VWAN --- H2
  H1 --- S1
  H2 --- S2
  H1 --- LEEDS
  H2 --- WH
```

| | Customer-managed hub | Virtual WAN |
|---|---|---|
| Who runs routing | You (UDRs, BGP on gateways) | Microsoft-managed hub router |
| Transitivity | Via firewall or NVA and UDRs | Built in, hub to hub and branch to branch |
| Branch scale and SD-WAN | Manual | Native integrations with SD-WAN partners |
| Inspection | Firewall with UDRs | **Routing intent**: Internet and Private routing policies to Azure Firewall, a supported NVA or a SaaS security service in the hub |
| Flexibility | Anything you can build | Limited to what the hub supports |
| Best for | A few VNets, one or two regions, custom NVAs | Many regions and branches, global transit |

Limits of routing intent to know:

- It **does not work with static routes in the `defaultRouteTable` that point to VNet connections**.
- **Forced tunnelling of internet traffic** needs routing intent with a private routing policy.

Check the current routing intent docs before you move an existing hub with custom routes.

**What great candidates add:**
- Most enterprise features need Virtual WAN Standard (VNet-to-VNet transit, ExpressRoute, secured hubs). Basic supports VPN only.
- Moving from your own hub-and-spoke to Virtual WAN is a project. You peer spokes to the vWAN hub again, move gateways, rebuild routing and test DNS.
- You still need to design DNS. You cannot deploy your own resources inside the vWAN hub. So Private DNS zones and the resolver go in a **shared services VNet** connected to the hub.

**Red flags:**
- Virtual WAN for two VNets and no branches.
- Thinking that vWAN means you do not need to design DNS.
- Not knowing about routing intent.

**Interviewer / AZ-305 scenario follow-up:** *A company has 3 VNets in one region and one VPN to head office. Should they use Virtual WAN?*

**Answer:** **No.** A small hub of your own is cheaper and simpler. So is direct peering with a VPN gateway in one VNet. Virtual WAN is useful for transitive routing at large scale, many branches and many regions.

With three VNets you would pay hub costs and accept limits for no benefit. Think again if branches or regions grow.

**Interviewer / AZ-305 scenario follow-up:** *Where does DNS Private Resolver go in a Virtual WAN design?*

**Answer:** In a **shared services spoke** connected to the vWAN hub, because you cannot put your own resources inside the managed hub. Spokes use its inbound endpoint as their DNS server. On-premises forwards to it. This is the same pattern as Q21. Link the `privatelink.*` zones to the shared services VNet.

---

"Your own hub worked," says the candidate. "Why did you change it?"

"Because I wanted a holiday," says Ritu. "Every new spoke needed routes in three places. And all three were in my head."

## Cost and delivery

Nobody orders data transfer. It comes on the bill all the same. For example, a nightly job reads 20 TB a week from another region, and every morning it reports success.

### Q38. Where do surprise data-transfer and networking bills come from, and how do you design them out?

> **The idea:** Azure charges for some data movement, and design decides how much moves. Find what talks to what, and how far.

**Short answer:** The usual sources are:

- **internet egress** (data going out);
- **transfer between regions** (including geo-replication and calls across regions);
- **global VNet peering**;
- a price per GB on **NAT Gateway, Azure Firewall and private endpoints**;
- storing very large network logs.

Transfer between zones has been **free since May 2024**. To avoid surprise bills:

- keep services that talk a lot in the same region;
- do not send traffic on detours through hubs or on-premises;
- cache at the edge;
- set budgets and anomaly (unusual spending) alerts on network meters.

**Full answer:**

In month 7, Seema got a **£180K** (illustrative) surprise bill. The team checked Cost Management, grouped by meter and by resource. Here are four of the causes, in a short version with example numbers. [Chapter 8](#az-cost) takes the whole bill apart:

| Source | What happened | Fix |
|---|---|---|
| Transfer between regions | A nightly analytics job in West Europe read 20 TB a week of shipment data from UK South storage | Moved the job to UK South. Copied only summary results to the EU. |
| NAT Gateway and firewall processing | Integration workers downloaded large carrier files again and again through firewall and NAT, with no cache | Cached the files in storage and used a private endpoint for the storage path |
| Global peering | Two spokes in different regions talked all the time over global peering | Moved the chatty services into the same place |
| Log ingestion (data sent into logs) | Firewall and flow logs with very detailed settings went into an analytics-tier workspace | Basic or auxiliary log tiers where they fit (check current plans), shorter retention, sampling (keeping only some) |

```mermaid
pie title Illustrative breakdown of the 180K surprise
  "Inter-region transfer" : 45
  "Firewall and NAT processing" : 25
  "Global peering" : 15
  "Log ingestion" : 15
```

What the architect says in an interview:

- **Data gravity:** put compute next to the data that it reads most.
- **The network design costs money:** every pass through a firewall or NVA in the hub is charged per GB. Inspect only what needs it.
- **Some things are free:** transfer between zones is free, so zone redundancy has no transfer cost. Data coming in is generally free.
- **Visibility:** budgets for each subscription, **anomaly alerts**, and a weekly look at the biggest network meters. [EA FinOps](#ea-finops) explains how teams run this. [Chapter 8](#az-cost) is AetherCorp's full cost story.

**What great candidates add:**
- Front Door caching means less data leaves the origin. Front Door egress prices differ from regional prices; check current pricing.
- Private endpoints also charge per GB. They are usually worth it, but not free.
- Tag network resources with the workload that causes the traffic. Use cost allocation rules to share hub costs.

**Red flags:**
- "Data transfer within Azure is free."
- Saving on compute SKUs while ignoring network meters.
- No budget or anomaly alerts on network costs.

**Interviewer / AZ-305 scenario follow-up:** *The EU analytics team says they must run in West Europe for data residency. How do you avoid the transfer cost?*

**Answer:** First, check what residency really requires. If it is about EU customer data, UK shipment data may not need to move at all. Copy only the EU part, or summarised, anonymised results (with names removed).

If they must process UK data in the EU:

- copy only what changed (object replication or change feeds), not a full read each time;
- compress the data;
- run it on a schedule.

The cheapest data is the data you never move.

**Interviewer / AZ-305 scenario follow-up:** *How could you have found the £180K bill in week 1, not month 7?*

**Answer:**

- budgets with alerts for each subscription;
- **cost anomaly detection** on each subscription;
- a dashboard of the ten biggest meters, by growth week over week;
- an architecture review question for every new data flow: "which region, which path, how many GB?"

For month 7: an anomaly alert on the inter-region meter would have fired in the first week of the analytics job.

---

### Q39. Reservations vs savings plans vs Azure Hybrid Benefit: how do you choose?

> **The idea:** Each option discounts a different kind of promise: a specific machine type, an amount of spend or licences you already own.

**Short answer:**

- A **reservation** is a promise to use a **specific SKU or family in a specific region** for one or three years. It gives the **biggest discount**.
- A **savings plan** is a promise to **spend a fixed amount per hour** on compute, across services and regions, for one or three years. It is more flexible, with a smaller discount.

**Reservations apply first.** The savings plan then covers the eligible use that is left. Neither covers licence costs. **Azure Hybrid Benefit** does that. It uses your existing Windows Server or SQL Server licences with Software Assurance (or subscriptions). It **adds on top of** both.

**Full answer:**

After the month-7 clean-up, Seema asked the obvious question: "The waste is gone. How do we pay less for what is left?" Manoj and you made a plan with layers of commitments:

| Workload | Characteristics | Commitment |
|---|---|---|
| Production SQL Managed Instance | Steady size, one region, needed for years | **Reservation** (3-year), plus **Hybrid Benefit** for SQL licences |
| Domain controllers, firewall NVAs, hub VMs | Steady and easy to predict | **Reservations** for those VM families |
| App Service and Container Apps workloads that move between regions and SKUs | Shape keeps changing | **Savings plan** for compute, sized to the steady minimum |
| Batch and dev | Use goes up and down, can stop | Pay-as-you-go, automatic shutdown, Spot (cheap spare capacity) where suitable |

The order matters:

1. **First remove waste** (orphaned disks, SKUs that are too big, unused environments).
2. **Then commit** to the minimum use that you are sure of.
3. Review every quarter.

If you commit before cleaning up, you pay for the waste for years.

```mermaid
flowchart TB
  U["Hourly eligible compute usage"]
  R["Reservations apply first<br/>specific SKU and region"]
  SP["Savings plan covers the remainder<br/>up to the hourly commitment"]
  PAYG["Anything left is pay-as-you-go"]
  AHB["Hybrid Benefit removes licence cost<br/>stacks with both"]
  U --> R --> SP --> PAYG
  AHB -.-> U
```

**What great candidates add:**
- What matters is how much you use it. A reservation used 90% beats one used 40% with a bigger discount. Watch the utilisation (use) reports.
- A reservation can have a scope (shared, subscription, resource group or management group). Some can be exchanged. Check the current exchange and refund rules.
- [EA FinOps: commitment-based discounts](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans) explains the *why*, with the talk with finance about risk. In an interview, do not give anyone personal financial advice. Talk about how the architecture decision is made.

**Red flags:**
- "Buy three-year reservations for everything on day 1."
- Not knowing which applies first.
- Thinking that a savings plan covers Windows or SQL licences.

**Interviewer / AZ-305 scenario follow-up:** *A workload will move from VMs to containers within 12 months. Its compute spending will stay about the same. Reservation or savings plan?*

**Answer:** **Savings plan.** It commits to spending per hour, not to a VM SKU. So it still applies when use moves to eligible container services (check which services are eligible). A VM reservation would be mostly unused after the move.

**Interviewer / AZ-305 scenario follow-up:** *AetherCorp has SQL Server Enterprise licences with Software Assurance from Leeds. How can they reduce Azure SQL costs?*

**Answer:**

- Use **Azure Hybrid Benefit** for Azure SQL Database (vCore), SQL Managed Instance or SQL Server on VMs. Then they pay only the basic compute rate.
- Add a **reservation** on the compute for the steady production instances.
- Track licences in one place. Do not use the same licence on-premises and in Azure beyond what the terms allow.

---

### Q40. How do you authenticate IaC pipelines to Azure without secrets?

> **The idea:** Instead of storing a password, the pipeline proves who it is with a short-lived token that Azure trusts.

**Short answer:** Use **workload identity federation (OIDC)**. It means Azure trusts a sign-in token from your CI system, so no secret is needed.

1. Create an Entra app registration or a **user-assigned managed identity**.
2. Add a **federated identity credential**. It trusts tokens from your CI system (GitHub Actions, Azure DevOps, GitLab, Terraform Cloud) for one subject (repository, branch or environment).
3. When it runs, the pipeline swaps its short-lived OIDC token for an Azure access token.

There is no client secret to leak or change.

**Full answer:**

Month 5 found one more problem. AetherCorp's pipelines held a service principal **client secret** with Owner on the subscription. It was stored in four pipeline variable groups, and a contractor could read two of them. It expired twice a year. Each time, deployments stopped for a day.

```mermaid
sequenceDiagram
  participant GH as GitHub Actions job
  participant GHO as GitHub OIDC issuer
  participant ENTRA as Microsoft Entra ID
  participant ARM as Azure Resource Manager
  GH->>GHO: request an ID token for audience api://AzureADTokenExchange
  GHO-->>GH: signed token with repo and environment claims
  GH->>ENTRA: exchange token for access token
  ENTRA->>ENTRA: match issuer, subject and audience to the federated credential
  ENTRA-->>GH: short-lived Azure access token
  GH->>ARM: what-if or apply with that token
```

The **subject** of the federated credential is the security boundary. AetherCorp uses GitHub **environments**. So only jobs for the `prod` environment (which needs approval from reviewers) can get the production identity:

```hcl
# Shape only — check the current AzureRM docs.
resource "azurerm_user_assigned_identity" "deploy_prod" {
  name                = "id-deploy-tms-prod"
  location            = var.location
  resource_group_name = var.identity_rg
}

resource "azurerm_federated_identity_credential" "gh_prod" {
  name                = "github-tms-prod"
  resource_group_name = var.identity_rg
  parent_id           = azurerm_user_assigned_identity.deploy_prod.id
  issuer              = "https://token.actions.githubusercontent.com"
  subject             = "repo:aethercorp/tms-infra:environment:prod"
  audience            = ["api://AzureADTokenExchange"]
}
```

```yaml
# GitHub Actions workflow excerpt. Shape only.
permissions:
  id-token: write
  contents: read
jobs:
  deploy:
    environment: prod
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: azure/login@v2
        with:
          client-id: ${{ vars.AZURE_CLIENT_ID }}
          tenant-id: ${{ vars.AZURE_TENANT_ID }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID }}
      - run: az deployment group what-if -g rg-tms-app-prod -f main.bicep -p prod.bicepparam
```

For Terraform, the AzureRM provider and the `azurerm` backend support OIDC (for example `use_oidc = true`, or `ARM_USE_OIDC=true` with the client and tenant IDs). So state access and resource changes both run without secrets. Azure DevOps service connections support workload identity federation too.

**What great candidates add:**
- Use a separate identity for each environment, with least privilege. The dev pipeline identity has no role in prod.
- **Managed identity as a federated identity credential** became GA in May 2025. It helps with access across tenants without secrets.
- Flexible federated credentials (wildcard claim matching, a pattern instead of an exact name) are still in preview, per the Learn page (updated September 2026). Keep production trust on exact subjects.
- [Services: no secrets in pipelines](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either) shows the workload side of keeping secrets out of pipelines. The [Security and Identity track](#sec-story) covers identity in depth.

**Red flags:**
- For production identities, a wildcard subject such as `repo:org/repo:*`.
- One identity with Owner that every pipeline uses.
- "With OIDC, we do not need to worry about the pipeline's permissions." (It still has every role you gave the identity.)

**Interviewer / AZ-305 scenario follow-up:** *A pull request from a fork (a copy of the repository) tries to run the deploy workflow. Can it get a production token?*

**Answer:** No, if the subject is tied to the **`prod` environment**, with required reviewers and branch protection. The fork's job gets a token with a different subject (a pull request subject). It does not match the federated credential.

That is why you tie trust to environments, not to the whole repository. Also limit which workflows can run on pull requests from forks.

**Interviewer / AZ-305 scenario follow-up:** *The platform pipeline must create role assignments when it creates subscriptions. How do you give it that power safely?*

**Answer:**

- Give its identity **Role Based Access Control Administrator** at the landing-zones management group, not Owner or User Access Administrator.
- Add a **condition** that limits which roles it can give, and to which types of principal.
- Tie the federated credential to the protected `prod` environment of the platform repository.
- Log every role assignment it makes.
- Alert when it gives a powerful role.

This is least privilege for your most powerful pipeline.

---

## Rapid-fire round

"Is ExpressRoute encrypted?" asks Ritu.

"Well, it's a private circuit, so..."

"That wasn't my question."

"No. Not by default."

Answer only what was asked:

| Question | One-breath answer |
|---|---|
| Does peering share Private DNS zone links? | No. Link the zone to the spoke, or point the spoke's DNS to a resolver in the hub. |
| What do on-premises DNS servers forward for blob private endpoints? | `blob.core.windows.net`, to the resolver's inbound endpoint. |
| Do private endpoints obey UDRs by default? | No; set `privateEndpointNetworkPolicies`. |
| Which policy effects need a managed identity? | `deployIfNotExists` and `modify`. |
| Does `deny` fix existing resources? | No. |
| Exclusion or exemption? | Exemption. It can be audited, has a category and expires. |
| Blueprints final date? | 31 January 2027. |
| Global HTTP entry point? | Front Door. |
| Traffic Manager works at which layer? | DNS. |
| Two parts in series at an example 99.9% each? | About 99.8%. |
| Availability set protects against a datacentre failure? | No; zones do. |
| Ransomware recovery: Backup or ASR? | Backup, with soft delete and immutability. |
| Default outbound access for new VNets? | Off since 31 March 2026. |
| Is NAT Gateway (Standard) zone-redundant? | No, it is zonal. |
| Firewall SKU for TLS inspection? | Premium. |
| Is ExpressRoute encrypted by default? | No. |
| Virtual WAN for three VNets? | No. |
| Inter-AZ data transfer cost? | Free since May 2024. |
| Which applies first, reservation or savings plan? | Reservation. |
| Pipeline secrets? | None: workload identity federation. |

## Where to go next

- [Tier 1](#az-interview-tier1), if any rapid-fire answer above surprised you.
- [Tier 3](#az-interview-tier3): full AZ-305 architect scenarios.
- [AZ-305 decision cheat sheet](#az-cheatsheet).
- Chapters: [private endpoints and DNS](#az-private-endpoints-dns), [Policy and stacks](#az-governance-policy), [load balancing](#az-load-balancing), [hub-and-spoke and hybrid](#az-hub-spoke), [BCDR](#az-bcdr), [cost](#az-cost), [operations and Arc](#az-ops-hybrid).

## Summary

- Private endpoints need correct DNS from every client location.
- Policy can block, check, change or deploy, and fixes need an identity with roles.
- Choose load balancers by scope and traffic type.
- Set RPO and RTO first, then test the design that meets them.
- Design outbound traffic, hybrid paths and data movement on purpose.

And when somebody wants a number from you, ask for a pen and one quiet minute first.

## Sources

- Azure Private Link and private endpoint DNS: https://learn.microsoft.com/azure/private-link/private-endpoint-dns
- Private endpoint network policies: https://learn.microsoft.com/azure/private-link/disable-private-endpoint-network-policy
- DNS Private Resolver overview and limits: https://learn.microsoft.com/azure/dns/dns-private-resolver-overview
- Azure Policy effects: https://learn.microsoft.com/azure/governance/policy/concepts/effect-basics
- Policy remediation: https://learn.microsoft.com/azure/governance/policy/how-to/remediate-resources
- Policy exemptions: https://learn.microsoft.com/azure/governance/policy/concepts/exemption-structure
- Deployment stacks: https://learn.microsoft.com/azure/azure-resource-manager/bicep/deployment-stacks
- Blueprints retirement FAQ: https://learn.microsoft.com/azure/governance/blueprints/blueprint-retirement-faq
- Load-balancing options: https://learn.microsoft.com/azure/architecture/guide/technology-choices/load-balancing-overview
- Front Door (classic) retirement: https://learn.microsoft.com/azure/frontdoor/classic-retirement-faq
- Application Gateway v1 retirement: https://learn.microsoft.com/azure/application-gateway/v1-retirement
- WAF ruleset support policy: https://learn.microsoft.com/azure/web-application-firewall/ruleset-support-policy
- Storage redundancy: https://learn.microsoft.com/azure/storage/common/storage-redundancy
- Azure Backup and Site Recovery: https://learn.microsoft.com/azure/backup/backup-overview and https://learn.microsoft.com/azure/site-recovery/site-recovery-overview
- Default outbound access and NAT Gateway: https://learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access and https://learn.microsoft.com/azure/nat-gateway/
- Azure Firewall SKUs and performance: https://learn.microsoft.com/azure/firewall/choose-firewall-sku and https://learn.microsoft.com/azure/firewall/firewall-performance
- ExpressRoute FastPath and Metro: https://learn.microsoft.com/azure/expressroute/about-fastpath
- Virtual WAN routing intent: https://learn.microsoft.com/azure/virtual-wan/how-to-routing-policies
- Inter-availability-zone data transfer pricing: https://azure.microsoft.com/pricing/details/data-transfers/
- Savings plans vs reservations: https://learn.microsoft.com/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation
- Workload identity federation: https://learn.microsoft.com/entra/workload-id/workload-identity-federation
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
- Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
