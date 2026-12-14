---
title: Interview bank · Tier 2, private endpoints, policy, load balancing and SLAs
track: Azure Infrastructure
date: 2026-12-02
summary: Twenty-two questions on private endpoints and the split-horizon DNS trap, DNS Private Resolver, Policy effects and remediation, deployment stacks, Front Door vs Application Gateway, composite SLAs, BCDR, NAT and forced tunnelling, ExpressRoute, Virtual WAN, commitment discounts and OIDC pipelines, each with AetherCorp answers and AZ-305 scenario follow-ups.
---

## In short

This is part 2 of the Azure Infrastructure interview bank: **Q19–Q40**. Tier 1 asked "do you know the building blocks?" Tier 2 asks "do you know **where they break**?" Every question here hides a well-known failure: the spoke that still resolves the public IP, the `deployIfNotExists` policy that never fixed anything, Traffic Manager in front of an L7 app, the composite SLA that's lower than any single component, SNAT port exhaustion at 9 a.m., the forced-tunnel route that broke a private endpoint, and the £180K data-transfer bill.

The story is still **AetherCorp**, now in months 3 to 8 of its move from a Wild West subscription to an enterprise landing zone. You're its principal Azure architect.

> **Aha!** A senior answer names the mechanism. A principal answer names the mechanism, **the way it fails**, the fix and the **cost of the fix**. Practise saying all four, in that order.

## How to use this tier

### How answers are scored

| What they score | What it sounds like when you get it right |
|---|---|
| **Precision** | "The Spoke VNet isn't linked to the zone" rather than "DNS is weird with peering". |
| **Mechanism under stress** | You can say what happens at the bad moment: during failover, at peak SNAT usage, when the policy evaluates. |
| **Trade-offs with numbers** | "Two components at an example 99.9% in series give about 99.8%" rather than "it's less reliable". |
| **Failure thinking** | You raise the edge case before the interviewer does. |
| **Code and guardrails** | You can name the Bicep property, the Terraform resource or the Policy effect that makes it stick. |

### The answer framework

Same five beats as [Tier 1](#az-interview-tier1), with more weight on the middle three:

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

The [AZ-305 decision cheat sheet](#az-cheatsheet) has the "if the requirement says X → choose Y" tables for every section here.

> **Try this yourself:** for each question, answer the scenario follow-ups first, before reading the full answer. If you can handle the follow-ups, you own the topic. If you can't, the full answer tells you which mechanism you were missing.

---

## Private connectivity and DNS

### Q19. Private endpoint vs service endpoint: what's the difference, and when would you use each?

**Short answer:** A **service endpoint** keeps the PaaS service on its **public IP**, but sends traffic from your subnet over the Azure backbone and lets the service's firewall allow that **subnet**. A **private endpoint** puts a **NIC with a private IP from your VNet** in front of **one specific resource** (one storage account, one SQL server), reachable over peering, VPN and ExpressRoute, and lets you turn public network access off entirely. Private endpoints are the default for anything sensitive; service endpoints are a cheaper, simpler option for Azure-only traffic.

**Full answer:**

Bhuvan's week-1 storage account was reachable from the internet. The first fix was a firewall rule; the second was a service endpoint; the third, the one that stuck, was a private endpoint with public network access **disabled**. Each step tells you something about the mechanism.

| | Service endpoint | Private endpoint |
|---|---|---|
| Service's IP | Public | Private, from your subnet |
| Scope | All instances of the service type, unless you add service endpoint policies (storage) | One specific resource and sub-resource (for example `blob`) |
| Reachable from on-premises? | No, not through the endpoint | Yes, over VPN or ExpressRoute |
| Reachable from peered VNets? | No, only the enabled subnet | Yes |
| Public access can be turned off? | No; you restrict the public endpoint to your subnets | Yes, `publicNetworkAccess: Disabled` |
| DNS changes | None | Required: a Private DNS zone such as `privatelink.blob.core.windows.net` |
| Data exfiltration protection | Weak (any account of that type, unless policies) | Strong (only that resource) |
| Cost | Free | Per endpoint per hour plus per GB processed; check current pricing |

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

The data exfiltration point is the one principal candidates make. With a service endpoint, a compromised VM can copy data to *any* storage account (including an attacker's), because the endpoint opens a backbone path to the whole service. A private endpoint maps to one resource; to reach the attacker's account, traffic would have to leave through the internet egress path, where your firewall can stop it.

**What great candidates add:**
- Private endpoints **ignore NSGs and UDRs by default**. Set the subnet's `privateEndpointNetworkPolicies` to `NetworkSecurityGroupEnabled`, `RouteTableEnabled` or `Enabled` if you need them.
- Each private endpoint consumes an IP and has a cost per hour and per GB, so a "private endpoint for everything in dev" policy has a FinOps impact.
- Some services offer "trusted Microsoft services" exceptions or resource-instance rules for platform-to-platform access with public access disabled.

**Red flags:**
- "Service endpoints give the service a private IP."
- Adding a private endpoint and leaving public network access enabled "just in case".
- Forgetting DNS entirely (Q20).

**Interviewer / AZ-305 scenario follow-up:** *A requirement says "on-premises applications must access the storage account without traversing the internet, and public access must be disabled". Service endpoint or private endpoint?*

**Answer:** **Private endpoint.** Service endpoints only apply to traffic from enabled Azure subnets and don't extend to on-premises; and they don't let you disable the public endpoint. With a private endpoint, on-premises reaches a private IP over ExpressRoute or VPN, as long as on-premises DNS resolves the name to that IP (Q21).

**Interviewer / AZ-305 scenario follow-up:** *Lalit added a private endpoint to Azure SQL and disabled public access. The app in App Service now fails to connect. What did he forget?*

**Answer:** Two things are likely. App Service runs outside your VNet by default, so it needs **VNet integration** into the spoke for its outbound calls to reach the private IP. And the app's DNS lookups must resolve `<server>.database.windows.net` to the private IP, which means the integrated VNet must use DNS that can see the `privatelink.database.windows.net` zone. Missing either gives you a public lookup, a refused connection, and a 9 a.m. incident.

---

### Q20. How do Private DNS zones make private endpoints work, and what is the split-horizon DNS trap?

**Short answer:** The service's public name (`sttmsdocsprod.blob.core.windows.net`) is a **CNAME** to a `privatelink` name. Public DNS answers that with the public IP; a **Private DNS zone** called `privatelink.blob.core.windows.net`, **linked to the VNet doing the lookup**, answers it with the private endpoint's IP. That's split-horizon DNS. The trap: a Private DNS zone answers only for VNets **linked to it** (or clients that forward to a resolver in a linked VNet). Peering doesn't share zone links, and on-premises DNS doesn't see the zone at all, so those clients silently get the **public** IP.

**Full answer:**

Month 3 is AetherCorp's DNS month. Lalit's private endpoint for Azure SQL worked perfectly from the hub, where Madhuri had linked the Private DNS zone. At 9 a.m. the TMS app in a peered spoke started failing, because it was resolving the server name to the public IP, and public access had just been disabled.

Here's the resolution path that matters:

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

1. **The CNAME chain**: when you create a private endpoint, Azure inserts the `privatelink` CNAME in public DNS. Public resolvers then follow the chain to the service's public IP.
2. **The Private DNS zone**: `privatelink.blob.core.windows.net` holds an A record `sttmsdocsprod → 10.100.9.4`. The private endpoint's **DNS zone group** creates and removes the record for you.
3. **The virtual network link**: a zone only answers queries that reach **Azure-provided DNS (168.63.129.16) from a VNet linked to that zone**. That's the whole trap.

At enterprise scale, the ALZ pattern is: one set of `privatelink.*` zones in the **Connectivity** subscription, linked to the hub (and to whichever VNets resolve through Azure DNS directly), with **DINE policies** that create the DNS zone group records whenever any team creates a private endpoint. App teams never create their own `privatelink` zones; duplicates are how you end up with two zones answering differently in different VNets.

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

> 🔗 **Workload deep dive:** the general DNS model (recursive resolvers, TTLs, CNAME chains) is in [System Design: DNS, the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book). The full AetherCorp story is [Chapter 4](#az-private-endpoints-dns).

**What great candidates add:**
- Always use the **public name** in connection strings, never the `privatelink` name; TLS certificates and the CNAME chain depend on it.
- One `privatelink` zone per service *type*, shared across the estate; never one zone per spoke.
- Clients cache DNS answers. After you fix the zone, a client may keep the old public answer until its TTL expires (or you flush it).

**Red flags:**
- "Private DNS zones are shared across peered VNets."
- Putting the private IP in a hosts file as the fix.
- Creating `privatelink` zones in every landing zone subscription.

**Interviewer / AZ-305 scenario follow-up:** *You linked your privatelink.blob.core.windows.net Private DNS Zone to your Hub VNet, and your Spoke VNet is peered to the Hub—yet VMs in the Spoke VNet are still resolving the Storage Account's public IP address. Why did that happen, and what are the two ways to fix it?*

**Answer:** **Why:** VNet peering connects the **data plane** (packets can flow between the VNets) but shares **nothing about DNS**. The Spoke VMs use Azure-provided DNS (168.63.129.16) *from the Spoke VNet*, and Azure DNS only consults Private DNS zones **linked to the VNet the query comes from**. The zone is linked to the Hub, not to the Spoke, so Azure DNS ignores it, follows the public CNAME chain and returns the storage account's public IP. Peering would happily carry traffic to the private endpoint; the VM just never learns its address.

**The two fixes:**

1. **Link the zone to the Spoke VNet too.** Add a virtual network link from `privatelink.blob.core.windows.net` to the Spoke VNet (registration disabled). Now Azure DNS in the Spoke sees the zone and returns the private IP. At scale, automate it: vending creates the link for every new spoke, or a policy deploys it. It's simple, but you manage N zones × M spokes links, and there are per-zone link limits to watch (check current limits).
2. **Centralise resolution in the Hub.** Set the Spoke VNet's **custom DNS servers** to a resolver in the Hub that *is* linked to the zone, typically the **DNS Private Resolver inbound endpoint** (or Azure Firewall's DNS proxy, which in turn forwards to Azure DNS from the Hub). The Spoke's queries now leave the Spoke, reach the resolver in the Hub over peering, and are answered by Azure DNS **in the Hub's context**, where the zone is linked. One set of links, every spoke covered, and the same path works for on-premises (Q21).

Then one practical step either way: VMs pick up a VNet's DNS server change on DHCP lease renewal or restart, and clients cache old answers for the TTL, so plan a restart or flush. AetherCorp chose option 2 for every Corp spoke, set by the vending pipeline, with option 1 kept only for the hub itself.

**Interviewer / AZ-305 scenario follow-up:** *After you fixed the Spoke, a team in another subscription created their own privatelink.blob.core.windows.net zone and linked it to their VNet. What breaks?*

**Answer:** Their VNet now resolves *every* `*.privatelink.blob.core.windows.net` name through **their** zone, which only contains their records. Any other storage account whose private endpoint is recorded only in the central zone has no record in their zone, so the lookup returns NXDOMAIN rather than falling back to public DNS, and access to shared storage breaks. (Newer zone links offer a fallback-to-internet resolution policy for `privatelink` zones; check the current docs, but don't design around it.) That's why ALZ centralises `privatelink` zones in Connectivity and uses a **deny** policy on creating `privatelink.*` zones in landing zones.

**Interviewer / AZ-305 scenario follow-up:** *How do you make sure every new private endpoint gets its DNS record without app teams doing anything?*

**Answer:** A **deployIfNotExists** policy per service type: when a private endpoint for group ID `blob` is created, it deploys a **private DNS zone group** pointing at the central `privatelink.blob` zone. The policy's managed identity needs Private DNS Zone Contributor on the zone and Network Contributor on the endpoint. Pair it with the deny on rogue zones above. ALZ ships these as a built-in initiative; check the current names.

---

### Q21. What does Azure DNS Private Resolver do, and how do you design hybrid DNS with on-premises?

**Short answer:** DNS Private Resolver is a managed DNS service in your VNet with **inbound endpoints** (an IP that on-premises and spokes can send queries to, answered with Azure's view, including Private DNS zones) and **outbound endpoints** with **forwarding rulesets** (rules that send queries for on-premises domains like `aethercorp.local` to on-premises DNS servers). It replaces DNS forwarder VMs. On-premises DNS gets **conditional forwarders** for the public service zones (for example `blob.core.windows.net`) pointing at the inbound endpoint.

**Full answer:**

Leeds couldn't reach Lalit's SQL private endpoint either. Its DNS servers asked the internet, got the public IP, and the connection crossed... nowhere, because public access was off. Meanwhile, Azure VMs couldn't resolve `erp.aethercorp.local`, which lives on a Leeds DNS server. Madhuri replaced two forwarder VMs (both, it turned out, in the same zone) with a DNS Private Resolver in the hub.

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
| On-premises → Azure private endpoints | Conditional forwarders on Leeds DNS for `database.windows.net`, `blob.core.windows.net` and so on, to the **inbound endpoint** IP. The resolver resolves in the hub's context, where `privatelink.*` zones are linked. |
| Spokes → everything | Spoke custom DNS = inbound endpoint IP (Q20, fix 2). |
| Azure → on-premises names | Outbound endpoint + forwarding ruleset with a rule `aethercorp.local → Leeds DNS IPs`, linked to the hub (and to spokes that use Azure DNS directly). |

Limits worth knowing (from Microsoft's overview; check current limits): up to 5 inbound and 5 outbound endpoints per resolver; 2 rulesets per outbound endpoint; 1,000 rules and 500 VNet links per ruleset; 6 target DNS servers per rule; 15 resolvers per subscription; around 10,000 queries per second per endpoint. Endpoint subnets must be **dedicated** and sized **/28 to /24**.

**What great candidates add:**
- Forward the **public** zone (`blob.core.windows.net`), not `privatelink.blob.core.windows.net`, from on-premises. Clients query the public name; the resolver follows the CNAME into the private zone.
- Don't create a forwarding rule in Azure that sends Azure names to on-premises, which then forwards them back: a resolution loop.
- Resolver endpoints are regional; for DR, deploy a resolver in the secondary region's hub and list both inbound IPs on-premises.

**Red flags:**
- "On-premises DNS servers can query 168.63.129.16 directly." (That address is only reachable from inside Azure.)
- Building forwarder VMs in 2026 without a reason.
- Conditional-forwarding `privatelink.*` zones only.

**Interviewer / AZ-305 scenario follow-up:** *Leeds clients can resolve the SQL server to its private IP, but connections time out. DNS is right. What next?*

**Answer:** DNS is done; it's now **routing and filtering**. Check that the ExpressRoute or VPN advertises the spoke's range (or the PE subnet) to on-premises; that the hub firewall, if it sits in the path, allows Leeds to the PE on 1433; that the PE subnet's network policies and NSG (if enabled) allow it; and that an on-premises firewall isn't blocking outbound 1433. Effective routes on the gateway and firewall logs answer it quickly.

**Interviewer / AZ-305 scenario follow-up:** *Why not just use Azure Firewall's DNS proxy instead of a resolver?*

**Answer:** You can, and many hubs do: spokes point DNS at the firewall, which proxies to Azure DNS and is needed anyway for FQDN-based network rules. But it doesn't do **conditional forwarding to on-premises** by itself in the same way, and it couples DNS availability to the firewall. A common pattern is spokes → firewall DNS proxy → resolver inbound endpoint, so the firewall can log and use DNS while the resolver handles hybrid rules. Choose based on whether you need FQDN network rules on the firewall.

---

## Governance as code

### Q22. Explain the Azure Policy effects and the order they're evaluated in.

**Short answer:** There are **11 effects**: `addToNetworkGroup`, `append`, `audit`, `auditIfNotExists`, `deny`, `denyAction`, `deployIfNotExists`, `disabled`, `manual`, `modify` and `mutate`. During a request, ARM evaluates `disabled` first, then `append` and `modify`, then `deny`, then `audit`, then `manual`, then `auditIfNotExists`, and `denyAction` last. After the resource provider returns success, `auditIfNotExists` and `deployIfNotExists` run their existence checks.

**Full answer:**

In month 1 AetherCorp's "policies" were wiki pages. By month 2 they were Azure Policy assignments, and the first thing Akhil Dhar, the security architect, asked was "which one wins?"

| Effect | What it does | AetherCorp example |
|---|---|---|
| `deny` | Rejects a create or update that matches | Deny storage accounts with `allowBlobPublicAccess: true` |
| `denyAction` | Blocks specific actions (today, delete) on matching resources | Block deletes on resources tagged `protected: true` |
| `audit` | Logs non-compliance, allows the request | Audit VMs without backup during rollout |
| `auditIfNotExists` | Audits if a related resource is missing | Audit VMs without the monitoring agent |
| `deployIfNotExists` | Deploys a related resource if missing (via a managed identity) | Deploy diagnostic settings; deploy PE DNS zone groups |
| `append` | Adds fields to the request | Append a default IP rule (largely superseded by `modify`) |
| `modify` | Adds, replaces or removes tags and some properties (via a managed identity) | Inherit `costCentre` from the resource group |
| `manual` | Compliance is attested by a person | "DR plan reviewed this quarter" |
| `addToNetworkGroup` | Adds VNets to an Azure Virtual Network Manager network group | Dynamic membership of all Corp spokes |
| `mutate` | Changes resources inside Kubernetes clusters, in a resource provider mode; check the docs for scope | Add a required label to AKS pods |
| `disabled` | Turns the definition off for this assignment | Parameterised off in sandbox |

> **Watch out!** You'll see "addToNetworkSecurityGroup" in blog posts and exam dumps. It **doesn't exist**. The real effect is `addToNetworkGroup`, used with AVNM in `Microsoft.Network.Data` mode.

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

The evaluation order explains real behaviour: `modify` runs **before** `deny`, so a policy that adds a required tag can satisfy a deny on missing tags in the same request. And `deny` stops the request at ARM, so the resource provider never sees it.

**What great candidates add:**
- Policy also runs a **compliance scan** on existing resources (on assignment, on a regular cycle, and on demand with `az policy state trigger-scan`), so `audit` results appear for resources created before the policy. New assignments can take a while to take effect; check current timings.
- `deny` doesn't touch existing resources; it only blocks new non-compliant writes. Existing ones show as non-compliant.
- Use **audit first, then deny**, with parameters for the effect so you switch by changing a parameter, not the definition.

**Red flags:**
- "Deny deletes non-compliant resources."
- Not knowing that DINE and modify need a managed identity with roles.
- Naming `addToNetworkSecurityGroup`.

**Interviewer / AZ-305 scenario follow-up:** *You assigned a deny policy for public network access on storage accounts. A week later the compliance dashboard still shows 40 non-compliant accounts. Is the policy broken?*

**Answer:** No. `deny` blocks **new** non-compliant writes; it doesn't change existing resources. The 40 were created before the assignment. Fix them through IaC, or, if a `modify` policy is available for that property, use it with a remediation task. Then the dashboard turns green. Also check exemptions: some may be legitimately exempted.

**Interviewer / AZ-305 scenario follow-up:** *How would you prevent anyone deleting the hub firewall, including subscription Owners, without a resource lock?*

**Answer:** A `denyAction` policy that blocks `delete` on the firewall (matched by type, name or a tag), assigned at the Connectivity management group, or a **deployment stack** with `denyDelete` (Q25). `denyAction` is evaluated last and blocks the action regardless of RBAC role. Owners can still change the policy assignment itself, so pair it with PIM and change control on Policy writes.

---
### Q23. How does deployIfNotExists remediation actually work, and why does it so often "do nothing"?

**Short answer:** A DINE policy checks, **after** a matching resource is created or updated, whether a related resource exists (the `existenceCondition`). If not, ARM runs the policy's embedded template using the **assignment's managed identity**. For resources that already existed before the assignment, nothing happens until you run a **remediation task**. It "does nothing" because of a missing identity role, an existing-resource backlog nobody remediated, or an existence condition that never evaluates to false.

**Full answer:**

In month 2, Ishwar assigned the built-in "deploy diagnostic settings to Log Analytics" policies across the landing zones. Two weeks later, Payal discovered that half the production SQL servers still weren't sending logs. The policy wasn't broken; nobody had remediated the existing estate, and the identity lacked a role on the Log Analytics workspace in the Management subscription.

How it works:

1. **Trigger**: a resource matching the policy rule is created or updated (or the compliance scan evaluates it).
2. **Existence check**: ARM looks for the related resource (for example `Microsoft.Insights/diagnosticSettings` on the SQL server) and evaluates the `existenceCondition`.
3. **Deployment**: if missing, ARM deploys the template in the policy's `deployment` block, **as the assignment's managed identity**, at the resource's scope (or another scope named in the template).
4. **Existing resources**: they're marked non-compliant by the scan. Nothing is deployed until a **remediation task** runs for that assignment.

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

Why DINE "does nothing", in order of frequency:

| Cause | Fix |
|---|---|
| No remediation task for existing resources | Create one, and schedule periodic re-runs |
| Identity missing a role on a **different** scope (a workspace or DNS zone in another subscription) | Assign the role there too; the portal only grants roles at the assignment scope automatically |
| `existenceCondition` too loose (any diagnostic setting counts, even one sending nowhere useful) | Tighten the condition |
| Template fails (wrong API version, a name clash) | Read the remediation task's deployment errors |
| User-assigned identity deleted or replaced | Re-create and re-grant |

**What great candidates add:**
- Use a **user-assigned managed identity** for policy assignments at scale, so role grants survive re-assignment and can be managed in IaC.
- DINE is eventually consistent: there's a delay between resource creation and the follow-up deployment. A pipeline that immediately checks for the diagnostic setting may fail.
- `modify` also needs an identity and remediation tasks, but changes the resource itself rather than deploying a related one.

**Red flags:**
- "DINE fixes existing resources automatically."
- Granting the policy identity Owner at the tenant root to "make it work".
- Never reading remediation task failures.

**Interviewer / AZ-305 scenario follow-up:** *A DINE policy creates the DNS zone group for new private endpoints, but app teams' Terraform keeps removing it on the next apply. Why, and what do you do?*

**Answer:** Terraform sees a property (the zone group) it didn't declare and, depending on the resource model, plans to remove it or shows constant drift. Options: have the app modules **declare** the zone group pointing at the central zone (and keep DINE as a safety net), or use `lifecycle { ignore_changes = [...] }` on the relevant attribute so Terraform leaves policy-managed settings alone. Agree which tool owns which property; two owners for one property is the bug.

**Interviewer / AZ-305 scenario follow-up:** *How do you prove to auditors that DINE policies are actually working?*

**Answer:** Compliance data per assignment (exported to Log Analytics or via Resource Graph), remediation task history with successes and failures, and an alert when compliance for a key initiative drops below a threshold. Plus a test: in a sandbox subscription, create a non-compliant resource on a schedule and assert it gets remediated within the expected window. Evidence beats dashboards.

---

### Q24. What are policy initiatives, exclusions and exemptions, and how do you manage exceptions?

**Short answer:** An **initiative** (policy set definition) groups policies so you assign, parameterise and report on them as one unit, for example "AetherCorp Corp baseline" or a regulatory benchmark. **Exclusions** (`notScopes`) remove a scope from an assignment's evaluation completely. **Exemptions** are separate resources that exempt a scope from an assignment (or specific policies in an initiative), with a category (**Waiver** or **Mitigated**), a reason and an **expiry date**, and they stay visible in compliance reports.

**Full answer:**

By month 3 AetherCorp had 70 individual policy assignments and nobody could say which ones applied where. Ishwar consolidated them into four initiatives assigned at management groups: `Intermediate root baseline`, `Corp baseline`, `Online baseline` and `Sandbox limits`.

| Tool | Use it for | Visible in compliance? |
|---|---|---|
| **Initiative** | Grouping related policies with shared parameters | Yes, as one assignment with per-policy results |
| **Exclusion (`notScopes`)** | Scopes that should never be evaluated (a platform-managed resource group) | No: excluded resources disappear from reports |
| **Exemption: Waiver** | "We accept the risk" (temporary business exception) | Yes, shown as exempt |
| **Exemption: Mitigated** | "The intent is met another way" (a compensating control) | Yes, shown as exempt |

The exception process AetherCorp adopted:

1. The team raises a pull request adding an exemption in the platform repo, with category, justification, owner and **expiry** (default 90 days).
2. Akhil (security) approves Waivers; Ishwar (platform) approves Mitigated.
3. A scheduled query lists exemptions expiring in the next 14 days and notifies owners.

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
- Prefer exemptions to exclusions, because exemptions are **auditable and expire**.
- Initiatives can contain **policy groups** for regulatory mapping, and the built-in regulatory initiatives map controls to policies (useful evidence, not a certification).
- Version custom initiatives in Git and deploy them with IaC, like any code. ALZ ships its policy set this way.

**Red flags:**
- Disabling the whole assignment because one team needs an exception.
- Exemptions with no expiry.
- Exclusions used for everything, so the compliance dashboard looks green and means nothing.

**Interviewer / AZ-305 scenario follow-up:** *A regulator asks for evidence that public network access is denied everywhere except approved exceptions. What do you show?*

**Answer:** The initiative assignment at the landing-zones management group (with the deny effect), its compliance report, and the list of **exemptions** with category, justification, approver and expiry, all exportable via Azure Resource Graph. Plus the Git history of the exemption pull requests. If you'd used exclusions, those scopes wouldn't appear at all, which is exactly what an auditor will question.

**Interviewer / AZ-305 scenario follow-up:** *Should a sandbox subscription get the same initiatives as Corp?*

**Answer:** It should get the **intermediate root** baseline (allowed regions, diagnostics, no public storage) by inheritance, plus a sandbox-specific initiative (budget caps, SKU limits, no peering to the hub). It shouldn't get Corp's network policies, because it isn't connected. That's the management group design from [Tier 1, Q2](#az-interview-tier1) doing its job.

---

### Q25. What are deployment stacks, and why are they the replacement for Azure Blueprints?

**Short answer:** A **deployment stack** is an Azure resource that manages a **group of resources deployed from one template** as a unit. It tracks what it created, can **deny** changes or deletes with `denySettings.mode` (`none`, `denyDelete` or `denyWriteAndDelete`, with excluded principals and actions), and with `actionOnUnmanage` can **detach or delete** resources you remove from the template. GA since May 2024, it's the recommended successor to Blueprints, which switch off on **31 January 2027**.

**Full answer:**

AetherCorp's Wild West estate had one thing done half-right: a consultant had set up Azure Blueprints for the original subscription. In month 1, with Blueprints retiring, Ishwar had to replace them. He used **Template Specs** for versioned, shareable templates where needed, and **deployment stacks** for assignment, lifecycle and locks.

| Blueprints feature | Replacement |
|---|---|
| Artefacts (templates, policies, roles) | Bicep modules, Template Specs, Policy and RBAC as code |
| Versioned definitions | Template Specs or a module registry |
| Assignment to a subscription | A deployment stack at subscription or management-group scope |
| Blueprint locks (deny assignments) | `denySettings` on the stack |
| Tracking what was deployed | The stack's managed resource list |

The retirement timeline (check the FAQ for the current phase): no new definitions from 31 July 2026; no edits to definitions or new assignments from 31 October 2026; no edits to assignments from 31 December 2026; and on **31 January 2027** the API is switched off and remaining blueprint locks are removed.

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

What `actionOnUnmanage` means: if Ishwar removes a zone from `zones`, the stack either **detaches** it (stops managing it, leaves it in Azure) or **deletes** it. Detach is the safe default; delete gives Bicep a Terraform-like "removed from code means removed from Azure" behaviour, which you want for ephemeral environments and fear for DNS.

**What great candidates add:**
- Deny settings create **deny assignments**, which override RBAC, including Owner. Exclude the pipeline identity, or you'll lock yourself out of your own deployments.
- Stacks can be scoped at resource group, subscription or management group.
- A stack isn't a policy: it protects *its* resources; Policy governs *everything* in a scope. You need both.

**Red flags:**
- "Blueprints are fine until 2027, no need to plan."
- `denyWriteAndDelete` with no excluded principals.
- `actionOnUnmanage` set to delete everywhere without a preview step.

**Interviewer / AZ-305 scenario follow-up:** *After you deployed the hub as a stack with denyWriteAndDelete, an emergency firewall rule change by the on-call engineer is blocked. How should this have been designed?*

**Answer:** Firewall **rules** change far more often than the firewall itself. Put the firewall resource in a stack with `denyDelete`, and manage the rule collection groups in a separate stack (or pipeline) with less restrictive deny settings, or exclude specific actions. Then define a break-glass path: an excluded principal that on-call can activate through PIM, with an alert whenever it's used. Protecting the platform shouldn't make incidents unfixable.

**Interviewer / AZ-305 scenario follow-up:** *What happens to resources if you delete the stack itself?*

**Answer:** It depends on the `actionOnUnmanage` setting used for the delete: resources can be detached (left in place, no longer protected) or deleted along with the stack, and the deny assignments are removed. Make the delete behaviour explicit in the command or pipeline, and never let the default surprise you on a production stack.

---

## Load balancing and the edge

### Q26. Front Door vs Application Gateway vs Traffic Manager vs Load Balancer: how do you choose?

**Short answer:** Two questions: **global or regional?** and **HTTP(S) or not?** Global HTTP(S) → **Azure Front Door** (global edge, L7, caching, WAF). Regional HTTP(S) → **Application Gateway** v2 (L7, WAF, private frontends). Global non-HTTP, DNS-based → **Traffic Manager**. Regional L4 (any TCP/UDP) → **Load Balancer** Standard. A cross-region Load Balancer tier also exists for global L4.

**Full answer:**

Month 4: EU customers complained the TMS portal was slow. A well-meaning engineer put **Traffic Manager** in front of the L7 app in UK South and West Europe. It made no difference to latency, because Traffic Manager is **DNS**: it hands the client an IP and steps out of the way. The client still makes a TLS handshake across Europe to the origin, there's no caching, and failover waits for DNS TTLs.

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
| Scope | Global | Regional | Global | Regional (plus cross-region tier) |
| Layer | L7 | L7 | DNS | L4 |
| How clients reach it | DNS answer with a nearby edge PoP (unicast since May 2026) | Regional IP (public or private) | DNS answer, then direct to endpoint | Regional IP |
| TLS termination | At the edge | At the gateway | No (not in path) | No |
| WAF | Yes (Premium for managed rule sets plus bot protection; check SKUs) | Yes (WAF v2) | No | No |
| Caching | Yes | No | No | No |
| Private origins | Private Link origins (Premium) | Private frontend IP; backends in VNets | n/a | Internal load balancer |
| Failover speed | Seconds, via health probes at the edge | Seconds within the region | DNS TTL bound | Seconds within the region |

Retirements to know: **Basic Load Balancer** and **Basic public IP** retired on 30 September 2025; **Application Gateway v1** retired on 28 April 2026; **Front Door (classic)** retires on 31 March 2027 and has accepted no new profiles since August 2025.

AetherCorp's fix: Front Door Premium with origins in UK South and West Europe, latency-based routing, static assets cached at the edge and WAF at the edge. EU latency dropped because TLS terminates in a nearby edge and the edge reuses warm connections to the origin.

> 🔗 **Workload deep dive:** the L4 vs L7 mechanism is in [System Design: L4 vs L7](#sd-load-balancing/h-l4-vs-l7-what-the-balancer-can-see), and the Azure mapping in [which Azure load balancer?](#sd-load-balancing/h-which-azure-load-balancer). AetherCorp's version is [Chapter 5](#az-load-balancing).

**What great candidates add:**
- Traffic Manager still has a place: non-HTTP global failover, or as an outer DNS layer that can point *away* from Front Door in a worst-case scenario. See [Traffic Manager as a fallback layer](#sd-multi-region/h-traffic-manager-as-a-fallback-layer).
- Application Gateway for Containers is the AKS-native L7 option; covered in the [Kubernetes and AKS track](#k8s-story).
- Session affinity, WebSockets and long-lived connections behave differently across these; check per-service support.

**Red flags:**
- Traffic Manager for "global performance" of an HTTP app.
- Application Gateway as a global load balancer.
- New designs on Basic Load Balancer or Front Door (classic).

**Interviewer / AZ-305 scenario follow-up:** *An internal line-of-business HTTP app in one region needs WAF protection and must not be reachable from the internet. Which service?*

**Answer:** **Application Gateway v2 with WAF** and a **private frontend IP** only, in the spoke or hub, reached over ExpressRoute or VPN by staff. Front Door is internet-facing by design. Check the current support for private-only Application Gateway deployments (no public IP) in your region and SKU.

**Interviewer / AZ-305 scenario follow-up:** *A legacy TCP service (not HTTP) must fail over between UK South and West Europe. What do you use?*

**Answer:** **Traffic Manager** with priority routing and TCP health probes, or the **cross-region Load Balancer** if you want a static global anycast IP and the service fits its constraints (check current regional support). Front Door can't help; it only speaks HTTP(S). Note Traffic Manager's failover is bounded by DNS TTLs and client caching.

---

### Q27. When and how do you chain Front Door with Application Gateway, and how do you lock down the origin?

**Short answer:** Chain them when you need **global** routing, caching and edge WAF *and* **regional** L7 features Front Door doesn't give you (private backends in a VNet, path-based routing to many internal services, mutual TLS to backends, or a regulatory need for regional inspection). Lock the origin so only **your** Front Door can reach it: Private Link from Front Door Premium where supported, or the `AzureFrontDoor.Backend` service tag plus checking the `X-Azure-FDID` header for your profile's ID. And **don't run two WAFs with the same rules**.

**Full answer:**

After fixing month 4's Traffic Manager mistake, AetherCorp briefly had the opposite problem: Front Door with WAF in prevention mode, then Application Gateway with WAF in prevention mode, both on default rule sets. Every false positive had two possible sources, latency went up, and the WAF bill doubled.

The chain they kept:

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
| Front Door Premium | Global edge entry, TLS at the edge, caching, global WAF (managed rules, bot protection, rate limits), regional failover |
| Application Gateway v2 | Private, regional L7 routing to many backends, end-to-end TLS, rewrite rules; **no second managed-rule WAF**, or a WAF tuned only for what the edge can't see |

Origin lock-down options, strongest first:

1. **Private Link origin** (Front Door Premium): the origin has no public endpoint at all. Supported origin types include App Service, storage, internal load balancers and Application Gateway; check the current list.
2. **Network + header**: origin NSG or access restrictions allow only the `AzureFrontDoor.Backend` service tag, **and** the app (or Application Gateway rule) checks that `X-Azure-FDID` equals your Front Door profile ID. The service tag alone isn't enough, because every Front Door customer's traffic comes from it.

**What great candidates add:**
- Health probes from Front Door to the origin should hit a real dependency-aware endpoint, but not one so strict that a single slow dependency takes the whole region out of rotation.
- Host header handling: Front Door can forward the original host or the origin's host; mismatches break cookies, redirects and TLS validation.
- The chain adds a hop and cost; if Front Door with Private Link origins to App Service is enough, don't add Application Gateway.

**Red flags:**
- "Front Door's IP ranges are ours, so allowlisting them is enough."
- Double WAF in prevention mode with the same managed rules.
- A public Application Gateway behind Front Door that anyone can hit directly.

**Interviewer / AZ-305 scenario follow-up:** *A pen tester bypassed Front Door by calling the App Service's default hostname directly. What was missing, and what's the fix?*

**Answer:** The origin was still publicly reachable. Fix: either a **Private Link origin** with public network access disabled on the App Service, or access restrictions allowing only the `AzureFrontDoor.Backend` service tag with an `X-Azure-FDID` header check for your profile. Then re-test the default hostname and any SCM endpoint.

**Interviewer / AZ-305 scenario follow-up:** *Why might a regulated customer insist on Application Gateway even though Front Door already has a WAF?*

**Answer:** Some controls require inspection and TLS termination **inside the region and inside your network boundary**, or integration with private-only backends that can't be Front Door origins. In that case, keep Front Door for global entry and DDoS absorption, and run the authoritative WAF policy in one place (agree which), with the other layer limited to rate limiting or custom rules. Document the decision; it's a classic AZ-305 trade-off.

---

### Q28. How do you design WAF on Azure, and what goes wrong with it?

**Short answer:** Pick **one primary WAF layer** per path (Front Door for internet-facing global apps; Application Gateway for regional or private ones), start in **Detection** mode with the current **Default Rule Set**, tune exclusions from logs, then switch to **Prevention**. Add custom rules for rate limiting and geo-filtering, and bot protection where available. What goes wrong: false positives that block real users, double WAFs, and unmanaged rule set versions.

**Full answer:**

The month-4 double-WAF taught AetherCorp three lessons: one authoritative policy per path, tuning is a process, and rule set versions have a support life.

The rollout Akhil ran:

| Week | Step |
|---|---|
| 1 | Front Door WAF policy in **Detection** mode, DRS on, logs to Log Analytics |
| 2–3 | Review matched rules for real traffic; add narrow exclusions (one field, one rule) |
| 4 | Switch to **Prevention** for the public site; keep the API in Detection for one more week |
| 5 | Custom rules: rate limit on login, geo-filter for countries with no customers, block known bad bots |
| Ongoing | Alert on spikes in blocked requests; review exclusions quarterly |

Rule sets: **DRS 2.2** is GA on both Application Gateway (February 2026) and Front Door (March 2026), based on CRS 3.3.4 plus Microsoft Threat Intelligence rules at paranoia level 1 by default. The support policy is now **N, N-1 and N-2**, and Front Door DRS 1.x support for existing policies ends on 26 March 2027 (no new DRS 1.x policies since 1 June 2026). Application Gateway for Containers' WAF supports DRS 2.1 only. Check the ruleset support policy page for current dates.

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

> 🔗 **Workload deep dive:** rate limiting at the edge, from the workload side, is in [System Design: Front Door WAF rate-limit rule](#sd-resilience/h-edge-front-door-waf-rate-limit-rule).

**What great candidates add:**
- WAF doesn't replace secure code; it buys time and blocks known patterns.
- DDoS: Front Door absorbs L3/L4 attacks at the edge; for public IPs in VNets, consider **DDoS Protection** (network or IP protection) based on exposure and cost.
- WAF logs are high volume. Send them to a Log Analytics table with a sensible retention and plan, or they'll appear in the cost review (Q38).

**Red flags:**
- Turning on Prevention on day 1 with no tuning.
- Disabling whole rule groups to fix one false positive.
- Never upgrading the rule set version.

**Interviewer / AZ-305 scenario follow-up:** *After switching to Prevention, a customer's shipment upload fails with a 403. How do you fix it without weakening protection?*

**Answer:** Find the request in WAF logs by tracking reference, identify the **rule ID** and the **matched variable** (perhaps a JSON body field with characters that look like SQL). Add an **exclusion scoped to that field for that rule** (or rule group), not a global disable. If the upload endpoint needs a larger body, adjust body size limits for that path where supported. Re-test, and record the exclusion with a reason.

**Interviewer / AZ-305 scenario follow-up:** *Where should WAF sit for an internal-only API reached over ExpressRoute?*

**Answer:** **Application Gateway WAF v2** with a private frontend, because there's no internet-facing entry point for Front Door to protect. Some organisations skip WAF for internal APIs; a principal answer weighs insider and lateral-movement risk, data sensitivity and compliance, rather than assuming "internal means safe".

---
## Resilience and continuity

### Q29. How do you calculate a composite SLA, and how do you raise it?

**Short answer:** For components **in series** (all must work), **multiply** their availabilities: the result is lower than the weakest link. For **redundant, independent** copies in parallel, availability is `1 − (1 − A) × (1 − B)`. Raise it with redundancy (zones, regions), by removing serial dependencies, and with graceful degradation. Use the published SLAs for the exact SKUs and configuration you deploy; the numbers below are **examples only**.

**Full answer:**

In month 6, Jitendra's sales team had promised a customer "99.99% availability" for the TMS portal. Nobody had done the maths. You did it on the whiteboard with **example** figures (check each service's current SLA for real numbers):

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

`0.9999 × 0.9995 × 0.9999 × 0.9999 ≈ 0.9992`, about **99.92%**, or roughly 7 hours of allowed downtime a year. That's *below* the weakest single component's 99.95%, and well below the 99.99% promised.

Two regions active-active behind Front Door (assuming the regional stacks fail independently):

- Regional stack (App, SQL, Key Vault) ≈ `0.9995 × 0.9999 × 0.9999 ≈ 0.9993`.
- Two in parallel: `1 − (1 − 0.9993)² ≈ 0.9999995`.
- Then in series with Front Door: `0.9999 × 0.9999995 ≈ 0.9999`, about **99.99%**.

| Design (example figures) | Composite | Downtime per year, roughly |
|---|---|---|
| Single region, serial | 99.92% | 7 hours |
| Two regions active-active + Front Door | 99.99% | 53 minutes |
| Same, but SQL as a single shared primary in one region | Limited by that primary path | Hours again |

The last row is the lesson: two regions that both depend on **one** database primary aren't two independent stacks. The parallel formula only applies when the copies fail **independently**.

**What great candidates add:**
- An SLA is a **financial commitment** (service credits), not a prediction. Your SLO should be based on measured reliability, and your design target on business need.
- SLAs often depend on configuration: zone-redundant or multi-instance deployments, a specific tier, two or more instances. Read the conditions.
- Dependencies you don't own count too: identity, DNS, the CI/CD path for hotfixes, third-party APIs.
- The arithmetic, with more worked examples, is in [System Design: composite availability](#sd-numbers/h-composite-availability-chains-and-pairs).

**Red flags:**
- Quoting the highest single SLA as the system's SLA.
- Adding the percentages.
- Treating active-passive with an untested failover as if it were parallel redundancy.

**Interviewer / AZ-305 scenario follow-up:** *The business needs 99.99% for the portal, but the database tier only offers an example 99.99% in one region. Is a single-region design possible?*

**Answer:** Unlikely, because anything in series with the database pulls the composite below 99.99%. Options: a **second region** with geo-replication or a failover group and automated, tested failover; reduce serial dependencies (cache reads, queue writes so the portal degrades rather than fails); or renegotiate the target to what the business really needs and can pay for. A principal candidate also asks whether the 99.99% applies to the whole portal or only to critical journeys.

**Interviewer / AZ-305 scenario follow-up:** *Why might the real availability you measure be lower than the composite SLA you calculated?*

**Answer:** The calculation covers platform failures only. Real downtime also comes from your **own** changes (bad deploys, config errors, expired certificates), from dependencies you left out, from failover that takes longer than assumed, and from partial failures (slow, not down) that the SLA doesn't count. That's why you measure SLOs from the user's side.

---

### Q30. Availability zones vs availability sets: what does each protect against?

**Short answer:** An **availability set** spreads VMs across **fault domains** (separate racks with independent power and network) and **update domains** (groups rebooted at different times for maintenance) **inside one datacentre**. **Availability zones** spread them across **physically separate datacentres** in the region. Zones protect against more, and are the default choice where the region supports them; sets are for regions without zones or legacy constraints.

**Full answer:**

AetherCorp's reporting VMs (Tier 1, Q17) were both in zone 1. Before that, in the Wild West, they'd been in an availability set, which someone had described as "HA". It was, for rack failures and planned maintenance. Not for the cooling incident.

| | Availability set | Availability zones |
|---|---|---|
| Protects against | Rack (fault domain) failure, planned host maintenance | Datacentre (zone) failure, plus rack and maintenance |
| Scope | One datacentre | Several datacentres in one region |
| Latency between instances | Lowest | Low, slightly higher across zones |
| Inter-instance data transfer cost | None | **None**: inter-AZ transfer is free since May 2024 |
| Combine with the other? | No, a VM is in a set or a zone | — |
| Modern alternative | Virtual Machine Scale Sets with **flexible orchestration**, spread across zones (or fault domains in non-zonal regions) | Same |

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

For AetherCorp, every new VM-based tier uses a flexible scale set spread across three zones, behind a zone-redundant Standard Load Balancer, with ZRS disks where a stateful VM needs to be re-attached elsewhere.

**What great candidates add:**
- The number of fault and update domains in a set has limits per region; check current values.
- Zone resilience requires the **whole path** to be zone-resilient (load balancer frontend, NAT, data tier).
- Proximity placement groups trade resilience for latency; they pull VMs close together, which conflicts with spreading.

**Red flags:**
- "An availability set protects against a datacentre outage."
- Putting a VM in both a set and a zone.
- Single-instance VMs for production with "we'll restore from backup" as the HA plan.

**Interviewer / AZ-305 scenario follow-up:** *A region you must use has no availability zones. How do you design for the highest in-region availability?*

**Answer:** Use a scale set with flexible orchestration (or an availability set) to spread across fault domains, at least two instances per tier, and services whose regional SLA doesn't depend on zones. Then accept that a datacentre-level failure is a **regional** event for you, so the DR design (backup, ASR or a second region) carries that risk. State it explicitly to the business.

**Interviewer / AZ-305 scenario follow-up:** *Does spreading across zones affect application design?*

**Answer:** Yes: synchronous replication across zones adds latency, so very chatty protocols may need tuning; leader election and quorum need an odd number of zones or a witness; and any per-zone resource (zonal NAT Gateway, zonal public IP, zonal disk) must be deployed per zone, with routing that doesn't send zone 2's traffic through zone 1's NAT.

---

### Q31. Azure Backup vs Azure Site Recovery: what's the difference, and when do you need both?

**Short answer:** **Azure Backup** keeps **point-in-time copies** to restore from: it protects against deletion, corruption and ransomware, with retention measured in days to years. **Azure Site Recovery (ASR)** **continuously replicates** VMs and servers to another region (or from on-premises to Azure) so you can **fail over** quickly with a low RPO. Backup answers "give me Tuesday's data back"; ASR answers "run the system somewhere else now". Most production VM estates need both.

**Full answer:**

Month 6's regional dependency outage exposed AetherCorp's gap: everything was backed up, but nothing could *run* anywhere else in time. Restoring 60 VMs from backups into UK West would have taken most of a day, and the TMS contract promised four hours.

| | Azure Backup | Azure Site Recovery |
|---|---|---|
| Purpose | Restore data to a point in time | Fail over running workloads to another location |
| Typical RPO | Hours (daily, or hourly with Enhanced policy for VMs) | Minutes (continuous replication) |
| Typical RTO | Hours (restore, then start) | Minutes to an hour (orchestrated failover) |
| Protects against | Deletion, corruption, ransomware, bad changes | Regional or site outage |
| Bad data replicated? | No, older points are kept | Yes, corruption replicates; recovery points help a little |
| Vault | Recovery Services vault or Backup vault | Recovery Services vault |
| Key features | Soft delete, **immutable vaults**, **multi-user authorisation**, cross-region restore on GRS vaults | Recovery plans, **test failover** without impact, failback |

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

AetherCorp's design after month 6, run by Payal:

- **ASR** for the stateful VM tiers in the TMS, replicating UK South → UK West, with recovery plans that start the database VMs first, then the app VMs, then run a script to update DNS records.
- **Azure Backup** for every VM, with Enhanced policy where hourly points are needed, an **immutable** vault and **multi-user authorisation** (so one compromised admin can't disable protection), plus cross-region restore.
- **PaaS-native** protection for PaaS: Azure SQL failover groups and automated backups, storage GZRS with versioning and soft delete. ASR doesn't protect PaaS services.

**What great candidates add:**
- Backup's soft delete and immutability are the **ransomware** answer; replication alone copies the encryption.
- ASR needs capacity in the target region at failover time; for critical tiers, consider capacity reservations.
- Test failover into an isolated VNet is how you prove RTO without an outage. An RTO nobody has tested is a guess.

**Red flags:**
- "We have GRS, so we don't need backups."
- "ASR is our backup."
- Never having run a test failover.

**Interviewer / AZ-305 scenario follow-up:** *Ransomware encrypted the TMS file server, and ASR has already replicated the encrypted files to UK West. How do you recover?*

**Answer:** From **Azure Backup**: restore the VM or files from the last clean recovery point, which soft delete and an immutable vault ensure the attacker couldn't delete. ASR's recovery points cover a short window and may all be contaminated. Then rotate credentials, investigate the entry point, and review why the attacker could reach the file server. This is the scenario that proves you need both.

**Interviewer / AZ-305 scenario follow-up:** *What's the cheapest way to give a non-critical VM workload a regional DR option?*

**Answer:** Azure Backup with a **GRS vault and cross-region restore**. RPO is the last backup that has replicated (hours), and RTO is restore time (hours), but there's no standby cost. If the business accepts that, ASR's ongoing replication and storage costs aren't justified. Match the tool to the RPO and RTO the business signed up to (Q32).

---

### Q32. What are RPO and RTO, and how do they drive the architecture?

**Short answer:** **RPO** (recovery point objective) is how much data you can afford to lose, measured in time. **RTO** (recovery time objective) is how long you can be down. They're **business** decisions, per workload, and they select the DR pattern: backup and restore (hours to days), pilot light, warm standby, or active-active (near zero). Lower RPO and RTO cost more, and they only count if you've **tested** them.

**Full answer:**

Month 6 again. The TMS contract said "RTO 4 hours, RPO 15 minutes". The actual design delivered an RPO of 24 hours (nightly backups) and an untested RTO. Jitendra's question was blunt: "Which is it, the contract or the system?"

You took the workloads through a tiering exercise with the business owners:

| Tier | Example workload | RPO | RTO | Pattern | Azure building blocks |
|---|---|---|---|---|---|
| **Tier 0** | TMS shipment API | ≤ 5 min | ≤ 1 hour | Warm standby or active-active | Front Door, SQL failover group, GZRS, ASR or redeploy from IaC |
| **Tier 1** | Customer portal | ≤ 15 min | ≤ 4 hours | Warm standby | ASR, SQL geo-replication |
| **Tier 2** | Internal reporting | ≤ 24 hours | ≤ 24 hours | Backup and restore | Azure Backup with cross-region restore |
| **Tier 3** | Development and test | Best effort | Days | Rebuild from IaC | Bicep and Terraform |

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

- **RPO is set by replication**: async geo-replication always has some lag; synchronous replication across regions is rarely practical at distance.
- **RTO is mostly people and process**: detection, the decision to fail over, runbooks, DNS or Front Door changes and validation. Automate what you can; drill the rest.
- **Dependencies set the floor**: a Tier 0 app that needs a Tier 2 identity or DNS service has a Tier 2 RTO.

> 🔗 **Workload deep dive:** [System Design: RPO and RTO](#sd-multi-region/h-rpo-and-rto-the-two-numbers-that-design-everything) covers the data-shape choices behind each pattern. AetherCorp's full drill is in [Chapter 7](#az-bcdr).

**What great candidates add:**
- Ask for RPO and RTO **per workload**, not one number for the company.
- Include **failback** in the plan; it's often harder than failover.
- Measure achieved RPO and RTO in each drill and report them alongside the targets.

**Red flags:**
- Mixing up RPO and RTO.
- Choosing active-active for everything.
- An RTO with no drill evidence.

**Interviewer / AZ-305 scenario follow-up:** *A workload needs RPO near zero and RTO under 15 minutes across regions, on Azure SQL. What do you recommend?*

**Answer:** An **auto-failover group** (or active geo-replication with automated failover orchestration) to the secondary region, the app deployed and warm in both regions, **Front Door** routing with health probes, and connection strings using the failover group listener. Be honest that cross-region replication is asynchronous, so "near zero" means seconds, not zero, unless you accept the latency of synchronous designs or redesign writes. Then prove the RTO in a drill.

**Interviewer / AZ-305 scenario follow-up:** *Why might your measured RTO be three times the target in the first DR drill?*

**Answer:** Typical culprits: waiting for someone senior enough to declare DR, a runbook that assumed access the on-call engineer didn't have, DNS TTLs, a hidden dependency still pointing at the primary (a hard-coded endpoint, a secret in a regional Key Vault), quota or capacity in the secondary, and manual validation steps. Fix them, then drill again. The first drill is supposed to fail.

---

## Egress, routing and hybrid connectivity

### Q33. How does outbound internet access work in Azure, what is SNAT port exhaustion, and why use NAT Gateway?

**Short answer:** Outbound connections from private IPs are **source-NATed (SNAT)** to a public IP. Each public IP has a finite number of **SNAT ports**, and every outbound connection to the same destination IP and port uses one. If you run out, new connections fail: **SNAT port exhaustion**. **NAT Gateway** gives a subnet dedicated, on-demand SNAT ports (about 64,000 per public IP, up to 16 IPs; check current limits) and is the recommended explicit egress. Since 31 March 2026, new VNets have **no default outbound access**, so explicit egress is required anyway.

**Full answer:**

At 9 a.m. on Monday in month 7, the TMS integration workers started failing calls to a carrier API: intermittent timeouts, no errors in the app. The workers ran behind a load balancer whose **outbound rules** gave them a small fixed allocation of SNAT ports each. Monday's backlog meant thousands of short-lived connections to one carrier endpoint. Ports ran out.

The egress options:

| Option | SNAT ports | Notes |
|---|---|---|
| Default outbound access | Implicit, shared | Retired for new VNets on 31 March 2026 (private subnets by default); never use it for production |
| Instance public IP | All ports for that VM | Exposes the VM; doesn't scale |
| Load Balancer outbound rules | Pre-allocated per instance | Fine for small, predictable use; exhaustion is common |
| **NAT Gateway** | Dynamic, shared across the subnet | Recommended for most subnets; zonal resource |
| Azure Firewall (via UDR) | Firewall's public IPs | Inspection and FQDN rules; can be combined with NAT Gateway on the firewall subnet for more ports |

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

AetherCorp's fix: workers' egress goes through the hub firewall (for FQDN allow-listing of carrier APIs), and the firewall subnet has a **NAT Gateway** with two public IPs, so SNAT comes from the NAT Gateway's large dynamic pool. And the app team reused HTTP connections (a pooled `HttpClient`) instead of opening a new connection per call, which cut port usage by an order of magnitude.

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
- NAT Gateway (Standard) is **zonal**; for zone resilience, use one per zone with zonal subnets, or check the current status of zone-redundant NAT Gateway SKUs.
- NAT Gateway charges per hour **and per GB processed**. That processing charge was one line in Sunanda's £180K bill (Q38).
- SNAT exhaustion shows up in metrics (SNAT connection count, dropped packets) before users notice, if you alert on them.
- Connection reuse in the app matters as much as ports. The .NET pattern is in [System Design: HttpClient pooling](#sd-networking/h-code-httpclient-connection-pooling-that-respects-dns).

**Red flags:**
- Relying on default outbound access in 2026.
- "Add more VMs" as the fix for SNAT exhaustion (each gets a smaller share of LB outbound ports).
- Not knowing NAT Gateway is zonal.

**Interviewer / AZ-305 scenario follow-up:** *A partner requires a fixed source IP for your calls to their API. What do you design?*

**Answer:** A **NAT Gateway** (or the firewall's public IP) with **static Standard public IPs** or a public IP prefix, associated to the subnet that makes the calls, and give the partner those IPs. Document that adding IPs to the NAT Gateway changes the source pool, so add them to the partner's allow-list *before* attaching them.

**Interviewer / AZ-305 scenario follow-up:** *You've added a NAT Gateway to a subnet that also has a UDR sending 0.0.0.0/0 to the firewall. Which wins?*

**Answer:** The **UDR** decides the next hop: traffic goes to the firewall, and the NAT Gateway on that spoke subnet isn't used for it. That's why AetherCorp attaches the NAT Gateway to the **firewall's** subnet, so the firewall's outbound traffic uses it. Check effective routes to confirm the path.

---

### Q34. What are user-defined routes and forced tunnelling, and what do they break?

**Short answer:** **UDRs** (route tables) override Azure's system routes for a subnet, typically sending `0.0.0.0/0` and spoke-to-spoke prefixes to the hub firewall's private IP (next hop: virtual appliance). **Forced tunnelling** sends internet-bound traffic to on-premises (or to an NVA) instead of straight out. They break things when they send platform or management traffic the wrong way, create **asymmetric routing**, or don't account for private endpoint **/32 routes**.

**Full answer:**

In month 2, the Leeds security team insisted all internet traffic go through the Leeds proxy. Madhuri advertised a default route over ExpressRoute; Azure VMs' internet traffic went to Leeds. Then three things broke: Windows activation, a PaaS service's management traffic and, during the backup window, the VPN tunnel, which couldn't cope with the extra traffic.

How Azure picks a route: **longest prefix match** first; then, for equal prefixes, UDR beats BGP beats system routes.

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
| Spoke workload subnets | `0.0.0.0/0` → firewall; on-premises ranges → firewall; disable BGP route propagation | All egress and hybrid traffic inspected |
| `GatewaySubnet` | Only specific spoke prefixes → firewall (if inspecting hybrid traffic); **never** `0.0.0.0/0` | A default route here breaks the gateway |
| `AzureFirewallSubnet` | `0.0.0.0/0` → Internet (or on-premises for forced tunnelling, with a management NIC) | Firewall egress |
| PE subnet | With `privateEndpointNetworkPolicies` set to `RouteTableEnabled`, a UDR for a prefix as broad as the VNet prefix to steer PE return traffic through the firewall | Otherwise PE traffic bypasses the firewall one way: asymmetric |

The private endpoint trap: each private endpoint injects a **/32 system route**. Longest prefix wins, so your `10.100.0.0/16 → firewall` route doesn't catch it, and **0.0.0.0/0 doesn't override it**. To inspect PE traffic, enable route table support for the PE subnet and use a UDR at least as broad as the VNet prefix (per Microsoft's guidance; check the current docs).

Forced tunnelling for Azure Firewall needs the **management** traffic separated (a management NIC and `AzureFirewallManagementSubnet`), so the firewall can still reach its control plane while data traffic goes to on-premises. With **Virtual WAN**, forced-tunnel internet requires routing intent with a private routing policy.

**What great candidates add:**
- **Asymmetric routing** through a stateful firewall drops sessions: the SYN goes through the firewall, the SYN-ACK bypasses it. Every UDR change should be checked in both directions.
- Disable **gateway route propagation** on spoke route tables, or on-premises BGP routes override your firewall routes.
- Network Watcher's **next hop** and **effective routes** are the first tools to reach for.

**Red flags:**
- A `0.0.0.0/0` UDR on `GatewaySubnet`.
- Assuming a `0.0.0.0/0` UDR inspects private endpoint traffic.
- Forced tunnelling everything through on-premises "for security" without sizing the circuit.

**Interviewer / AZ-305 scenario follow-up:** *After adding a UDR to send spoke traffic to the firewall, connections from on-premises to a spoke VM hang after the handshake. Why?*

**Answer:** **Asymmetric routing.** Inbound from on-premises comes through the gateway directly to the spoke (gateway system routes), but the spoke's return traffic follows the UDR to the firewall, which never saw the SYN and drops the reply. Fix by also routing spoke prefixes on `GatewaySubnet` to the firewall (so both directions go through it), or by excluding on-premises ranges from the spoke UDR. Inspect both directions or neither.

**Interviewer / AZ-305 scenario follow-up:** *Security wants all internet egress inspected on-premises. What's the cost of that design?*

**Answer:** Every byte of Azure internet egress crosses ExpressRoute or VPN twice (to Leeds and out), adding latency, circuit capacity, on-premises proxy capacity and a hard dependency on the hybrid link for internet access. Many organisations instead run **Azure Firewall Premium** (TLS inspection, IDPS, URL filtering) in the hub and send logs to the central SIEM, getting equivalent control without hairpinning. Lay out both and let security choose with the costs visible.

---
### Q35. Compare the Azure Firewall SKUs. How do you choose, and how does it compare with an NVA?

**Short answer:** **Basic** (about 250 Mbps, fixed two instances, threat intelligence in alert mode only) is for small environments. **Standard** (L3–L7 filtering, FQDN and web categories, autoscale up to 30 Gbps) is the default for most hubs. **Premium** adds **TLS inspection**, signature-based **IDPS** (over 67,000 signatures) and **URL filtering**, scaling up to 100 Gbps. Choose Premium when compliance or threat models require inspecting encrypted traffic. Choose a third-party NVA when you need features or operating models Azure Firewall doesn't offer, and accept that you then own its HA.

**Full answer:**

In month 2, AetherCorp's hub had a pair of third-party firewall VMs that Madhuri patched by hand, in one zone, with a load balancer someone had configured once. Akhil wanted IDPS and TLS inspection for the regulated customer workloads. The choice came down to three columns:

| | Basic | Standard | Premium |
|---|---|---|---|
| Throughput (per Microsoft; check current figures) | About 250 Mbps | Autoscale up to 30 Gbps | Up to 100 Gbps |
| Scaling | Fixed 2 instances | Autoscale | Autoscale |
| Network and application rules | Yes | Yes | Yes |
| FQDN filtering and web categories | Limited | Yes | Yes, plus full URL filtering |
| Threat intelligence | Alert only | Alert and deny | Alert and deny |
| TLS inspection | No | No | **Yes** |
| IDPS | No | No | **Signature-based, 67k+ signatures** |
| Typical fit | Small or branch-like environments | Most enterprise hubs | Regulated, high-threat or PCI-like workloads |

> **Watch out!** Premium's throughput with IDPS and TLS inspection fully enabled is lower than its headline number, and published figures vary between pages. Size from Microsoft's current performance page and a load test, not from the brochure.

AetherCorp chose **Premium** in the UK South hub (regulated customers, TLS inspection for outbound to unknown destinations) and **Standard** in the West Europe hub at first, managed through a **Firewall Policy** hierarchy: a parent policy with company-wide rules (threat intel, DNS proxy, deny lists) and child policies per region.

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
| You want a managed, autoscaling, zone-redundant service | You need a vendor feature set (specific SD-WAN integration, advanced proxying) |
| Policy as code in Bicep or Terraform alongside the rest | Your security team runs that vendor everywhere and needs one console |
| Integration with Virtual WAN routing intent and Firewall Manager | You accept owning HA (load balancer sandwich, zones, patching) |

**What great candidates add:**
- TLS inspection needs an intermediate CA certificate in Key Vault, trusted by clients; plan the PKI and the exceptions (banking, health sites, certificate-pinned apps).
- Deploy the firewall across **zones**, and give its subnet enough SNAT capacity (NAT Gateway, Q33).
- Firewall processing is billed per GB; centralising everything through it, including chatty east-west traffic, is a cost decision (Q38).

**Red flags:**
- "NSGs are enough; we don't need a firewall" for an enterprise with hybrid and regulated workloads.
- Premium without enabling or tuning IDPS and TLS inspection.
- An NVA pair in one zone without health-probed load balancing.

**Interviewer / AZ-305 scenario follow-up:** *A requirement says "inspect outbound HTTPS traffic for malicious payloads and block by full URL path". Which SKU?*

**Answer:** **Premium.** Full URL filtering and payload inspection need **TLS inspection**, and detecting malicious payloads needs **IDPS**; both are Premium-only. Standard can filter by FQDN and web category, but can't see inside TLS.

**Interviewer / AZ-305 scenario follow-up:** *Firewall costs are the biggest line in the hub. How would you reduce them without lowering security?*

**Answer:** Review what flows through it: send PaaS traffic via private endpoints within the spoke where inspection isn't required, avoid hairpinning chatty intra-workload traffic, right-size the SKU per hub (Standard where Premium features aren't used), and stop and start non-production firewalls on a schedule where supported. Then measure processed GB by source before and after. Don't remove inspection that a control actually requires.

---

### Q36. VPN Gateway vs ExpressRoute: how do you choose, and how do you make hybrid connectivity resilient?

**Short answer:** **Site-to-site VPN** runs **IPsec over the internet**: quick to set up, encrypted, cheaper, with bandwidth and latency that vary with the internet. **ExpressRoute** is a **private circuit** through a connectivity provider into Microsoft's edge: predictable latency, higher bandwidth and an SLA, but not encrypted by default, and it takes weeks to provision. Production hybrid usually means ExpressRoute with **two circuits or ExpressRoute Metro**, plus a VPN as a backup path.

**Full answer:**

AetherCorp's month-2 crisis included the VPN dropping during the Leeds backup window: a single VPN tunnel carrying production integration traffic *and* nightly backups to Azure, on a busy internet link. Madhuri's design after that:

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
| Resilience pattern | Active-active gateway, two on-premises devices | Two circuits in different peering locations, or **ExpressRoute Metro** (dual edge sites in one metro, GA October 2024), zone-redundant gateway, VPN backup |
| Extras | — | **FastPath** (bypass the gateway for the data path; GA in public regions; for private endpoints only on ExpressRoute Direct, limited GA), **Global Reach** (circuit-to-circuit via Microsoft's backbone, GA) |

Resilience rules AetherCorp follows:

- Both connections of a circuit must be **used and monitored**; a circuit with one link down is a single point of failure that looks green.
- Use **zone-redundant** gateway SKUs.
- A VPN backup only works if routing prefers ExpressRoute normally and falls back cleanly (BGP, with route preferences on both sides), and if the VPN's bandwidth can carry the critical traffic during failover.
- Keep **backup traffic** off the integration path, or size for it.

**What great candidates add:**
- When **not** to use ExpressRoute: a few hundred Mbps of non-critical traffic, a short-lived migration, or branches better served by SD-WAN into Virtual WAN.
- ExpressRoute private peering connects to VNets; Microsoft peering reaches Microsoft public services. Most enterprises need only private peering plus private endpoints.
- FastPath on Metro circuits: status unconfirmed; check current docs.

**Red flags:**
- "ExpressRoute is encrypted because it's private."
- A single circuit, single provider, single on-premises router, called "redundant".
- No idea how long a new circuit takes to provision.

**Interviewer / AZ-305 scenario follow-up:** *The requirement says "hybrid connectivity with predictable latency and at least 1 Gbps, and traffic must be encrypted in transit". What do you recommend?*

**Answer:** **ExpressRoute** for predictable latency and bandwidth, plus **encryption**: MACsec if you're on ExpressRoute Direct, or IPsec site-to-site VPN **over** ExpressRoute private peering (check the throughput limits of the VPN gateway SKU against the 1 Gbps). A plain VPN over the internet fails the latency requirement; plain ExpressRoute fails the encryption requirement.

**Interviewer / AZ-305 scenario follow-up:** *Leeds and a new Frankfurt office each have their own ExpressRoute circuits. They need to talk to each other privately. What's the simplest option?*

**Answer:** **ExpressRoute Global Reach**, which connects the two circuits through Microsoft's backbone, so Leeds and Frankfurt talk without hairpinning through a VNet or the internet. Check availability for both peering locations and the cost. Alternatively, Virtual WAN with both circuits connected to hubs gives transitive branch-to-branch routing.

---

### Q37. What is Virtual WAN, and when would you choose it over a customer-managed hub-and-spoke?

**Short answer:** **Virtual WAN** is a Microsoft-managed networking service whose **hubs** provide transitive routing between VNets, branches (VPN, SD-WAN), users (point-to-site) and ExpressRoute, with optional secured hubs (Azure Firewall or supported NVAs) and **routing intent** to send private and internet traffic through them. Choose it for **many regions, many branches or SD-WAN**, and when you want Microsoft to run the hub routing. For a handful of VNets in one or two regions, a customer-managed hub is simpler and cheaper.

**Full answer:**

By month 8, AetherCorp had two regions, Leeds, a Frankfurt office, 40 warehouses on SD-WAN and plans for a US region. The customer-managed hubs worked, but every new spoke meant UDRs in three places and Madhuri was the only person who understood all of them.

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
| Flexibility | Anything you can build | Constrained by what the hub supports |
| Best for | A few VNets, one or two regions, custom NVAs | Many regions and branches, global transit |

Routing intent constraints worth knowing: it's **incompatible with static routes in the `defaultRouteTable` that point to VNet connections**, and **forced-tunnel internet** requires routing intent with a private routing policy. Check the current routing intent docs before migrating an existing hub with custom routes.

**What great candidates add:**
- Virtual WAN Standard is needed for most enterprise features (VNet-to-VNet transit, ExpressRoute, secured hubs); Basic is VPN-only.
- Migration from hub-and-spoke to Virtual WAN is a project: re-peer spokes to the vWAN hub, move gateways, rebuild routing, test DNS.
- DNS still needs designing: Private DNS zones and the resolver live in a **shared services VNet** connected to the hub, because you can't deploy your own resources inside the vWAN hub.

**Red flags:**
- Virtual WAN for two VNets and no branches.
- Assuming vWAN removes the need for DNS design.
- Not knowing about routing intent.

**Interviewer / AZ-305 scenario follow-up:** *A company has 3 VNets in one region and a single VPN to head office. Should they use Virtual WAN?*

**Answer:** **No.** A small customer-managed hub (or even direct peering with a VPN gateway in one VNet) is cheaper and simpler. Virtual WAN's value is transitive routing at scale, many branches and multi-region; at three VNets you'd pay hub costs and accept constraints for no benefit. Revisit if branches or regions grow.

**Interviewer / AZ-305 scenario follow-up:** *Where does DNS Private Resolver go in a Virtual WAN design?*

**Answer:** In a **shared services spoke** connected to the vWAN hub, because you can't place your own resources inside the managed hub. Spokes use its inbound endpoint as their DNS server, and on-premises forwards to it, the same pattern as Q21. Link the `privatelink.*` zones to the shared services VNet.

---

## Cost and delivery

### Q38. Where do surprise data-transfer and networking bills come from, and how do you design them out?

**Short answer:** The usual sources: **internet egress**, **inter-region transfer** (including geo-replication and cross-region calls), **global VNet peering**, per-GB processing on **NAT Gateway, Azure Firewall and private endpoints**, and log ingestion of high-volume network logs. Inter-zone transfer has been **free since May 2024**. Design them out by keeping chatty components in the same region, not hairpinning traffic through hubs or on-premises, caching at the edge, and putting budgets and anomaly alerts on network meters.

**Full answer:**

Month 7: Sunanda's **£180K** (illustrative) surprise. The investigation, using Cost Management grouped by meter and by resource, found four contributors:

| Source | What happened | Fix |
|---|---|---|
| Inter-region transfer | A nightly analytics job in West Europe read 20 TB a week of shipment data from UK South storage | Moved the job to UK South; replicated only aggregated results to the EU |
| NAT Gateway and firewall processing | Integration workers downloaded large carrier files through firewall and NAT, repeatedly, with no caching | Cached files in storage; used a private endpoint for the storage path |
| Global peering | Two spokes in different regions talked constantly through global peering | Co-located the chatty services |
| Log ingestion | Firewall and flow logs on verbose settings into an analytics-tier workspace | Basic or auxiliary log tiers where suitable (check current plans), shorter retention, sampling |

```mermaid
pie title Illustrative breakdown of the 180K surprise
  "Inter-region transfer" : 45
  "Firewall and NAT processing" : 25
  "Global peering" : 15
  "Log ingestion" : 15
```

What the architect says in an interview:

- **Data gravity**: put compute next to the data it reads most.
- **Topology costs money**: every hub hop through a firewall or NVA is a per-GB charge; inspect what needs inspection.
- **Free things matter**: inter-AZ transfer is free (so zone redundancy doesn't carry a transfer penalty), and inbound data transfer is generally free.
- **Visibility**: budgets per subscription, **anomaly alerts**, and a weekly look at the top network meters. The FinOps operating model is in [EA FinOps](#ea-finops), and AetherCorp's full cost chapter is [Chapter 8](#az-cost).

**What great candidates add:**
- Front Door caching reduces origin egress, and Front Door egress pricing differs from regional egress; check current pricing.
- Private endpoints have per-GB charges too; they're usually worth it, but not free.
- Tag network resources with the workload that drives the traffic, and use cost allocation rules for shared hub costs.

**Red flags:**
- "Data transfer within Azure is free."
- Optimising compute SKUs while ignoring network meters.
- No budget or anomaly alerts on network costs.

**Interviewer / AZ-305 scenario follow-up:** *The EU analytics team says they must run in West Europe for residency. How do you avoid the transfer cost?*

**Answer:** Check what residency actually requires. If it's about EU customer data, then UK shipment data might not need to move at all; replicate only the EU data subset or aggregated, anonymised results. If they must process UK data in the EU, use incremental replication (object replication or change feeds) rather than full re-reads, compress, and schedule it. The cheapest byte is the one you never move.

**Interviewer / AZ-305 scenario follow-up:** *How would you have caught the £180K bill in week 1 instead of month 7?*

**Answer:** Budgets with alerts per subscription, **cost anomaly detection** on each subscription, a dashboard of the top ten meters by week-over-week growth, and an architecture review question for every new data flow: "which region, which path, how many GB?". In month 7 terms: an anomaly alert on the inter-region meter would have fired the first week the analytics job ran.

---

### Q39. Reservations vs savings plans vs Azure Hybrid Benefit: how do you choose?

**Short answer:** A **reservation** commits to a **specific SKU or family in a specific region** for one or three years, for the **deepest discount**. A **savings plan** commits to a **fixed hourly spend** on compute across services and regions, for one or three years, with more flexibility and a smaller discount. **Reservations apply first**, then the savings plan covers eligible usage left over. Neither covers licence costs; **Azure Hybrid Benefit** does that, using existing Windows Server or SQL Server licences with Software Assurance (or subscriptions), and it **stacks** with both.

**Full answer:**

After the month-7 clean-up, Sunanda asked the obvious question: "Now that the waste is gone, how do we pay less for what's left?" The answer was a layered commitment strategy, worked out with Ishwar:

| Workload | Characteristics | Commitment |
|---|---|---|
| Production SQL Managed Instance | Stable size, one region, years ahead | **Reservation** (3-year), plus **Hybrid Benefit** for SQL licences |
| Domain controllers, firewall NVAs, hub VMs | Steady, predictable | **Reservations** for those VM families |
| App Service and Container Apps workloads that move between regions and SKUs | Changing shape | **Savings plan** for compute, sized to the steady baseline |
| Batch and dev | Spiky, can stop | Pay-as-you-go, auto-shutdown, Spot where suitable |

The order of operations matters: **first remove waste** (orphaned disks, oversized SKUs, idle environments), then **commit to the baseline you're sure of**, then review quarterly. Committing before cleaning up locks in waste.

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
- Utilisation is what matters: a 90%-utilised reservation beats a 40%-utilised one with a deeper discount. Monitor utilisation reports.
- Reservations can be scoped (shared, subscription, resource group or management group) and some can be exchanged; check current exchange and refund rules.
- The *why*, including the commitment-risk conversation with finance, is in [EA FinOps: commitment-based discounts](#ea-finops/h-commitment-based-discounts-reservations-and-savings-plans). Don't give anyone personalised financial advice in an interview; talk about the architecture of the decision.

**Red flags:**
- "Buy three-year reservations for everything on day 1."
- Not knowing which applies first.
- Thinking a savings plan covers Windows or SQL licences.

**Interviewer / AZ-305 scenario follow-up:** *A workload will move from VMs to containers within 12 months, but its compute spend will stay about the same. Reservation or savings plan?*

**Answer:** **Savings plan.** It commits to an hourly spend, not a VM SKU, so it keeps applying as the usage shifts to eligible container services (check which services are eligible). A VM reservation would become under-utilised after the migration.

**Interviewer / AZ-305 scenario follow-up:** *AetherCorp has SQL Server Enterprise licences with Software Assurance from Leeds. How do they reduce Azure SQL costs?*

**Answer:** Apply **Azure Hybrid Benefit** to Azure SQL Database (vCore), SQL Managed Instance or SQL Server on VMs, so they pay only the base compute rate, and stack a **reservation** on the compute for the stable production instances. Track licence assignment centrally so they don't use the same licence on-premises and in Azure beyond what the terms allow.

---

### Q40. How do you authenticate IaC pipelines to Azure without secrets?

**Short answer:** **Workload identity federation (OIDC).** You create an Entra app registration or a **user-assigned managed identity**, add a **federated identity credential** that trusts tokens from your CI system (GitHub Actions, Azure DevOps, GitLab, Terraform Cloud) for a specific subject (repository, branch or environment), and the pipeline exchanges its short-lived OIDC token for an Azure access token at run time. No client secret exists to leak or rotate.

**Full answer:**

Month 5's other finding: AetherCorp's pipelines held a service principal **client secret** with Owner on the subscription, stored in four pipeline variable groups, two of which a contractor could read. It expired twice a year, and each time deployments stopped for a day.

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

The federated credential's **subject** is the security boundary. AetherCorp uses GitHub **environments** so only jobs targeting the `prod` environment (which has required reviewers) can get the production identity:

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

For Terraform, the AzureRM provider and the `azurerm` backend support OIDC (for example `use_oidc = true`, or `ARM_USE_OIDC=true` with the client and tenant IDs), so both state access and resource changes run without secrets. Azure DevOps service connections support workload identity federation natively.

**What great candidates add:**
- Separate identities per environment, and least privilege per identity: the dev pipeline identity has no role in prod.
- **Managed identity as a federated identity credential** went GA in May 2025, which helps cross-tenant scenarios without secrets.
- Flexible federated credentials (wildcard claim matching) are still in preview, per the Learn page (updated September 2026); keep production trust on exact-match subjects.
- The workload-side view of keeping secrets out of pipelines is in [Services: no secrets in pipelines](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either). Identity in depth is covered in the [Security and Identity track](#sec-story).

**Red flags:**
- A subject of `repo:org/repo:*` style wildcards for production identities.
- One identity with Owner used by every pipeline.
- "OIDC means the pipeline has no permissions to worry about." (It still has whatever roles you gave the identity.)

**Interviewer / AZ-305 scenario follow-up:** *A pull request from a fork tries to run the deploy workflow. Can it get a production token?*

**Answer:** Not if the subject is bound to the **`prod` environment** with required reviewers and branch protection, because the fork's job gets a token with a different subject (a pull request subject) that doesn't match the federated credential. That's the whole point of binding to environments rather than to the repository broadly. Also restrict which workflows can run on pull requests from forks.

**Interviewer / AZ-305 scenario follow-up:** *The platform pipeline needs to create role assignments when vending subscriptions. How do you give it that power safely?*

**Answer:** Give its identity **Role Based Access Control Administrator** with a **condition** limiting which roles it can assign (and to which principal types), at the landing-zones management group, instead of Owner or User Access Administrator. Bind the federated credential to the platform repo's protected `prod` environment, log every role assignment it makes, and alert on assignments of privileged roles. That's least privilege for the most powerful pipeline you own.

---

## Rapid-fire round

| Question | One-breath answer |
|---|---|
| Does peering share Private DNS zone links? | No. Link the zone to the spoke, or point the spoke's DNS at a resolver in the hub. |
| What do on-premises DNS servers forward for blob private endpoints? | `blob.core.windows.net` to the resolver's inbound endpoint. |
| Do private endpoints obey UDRs by default? | No; set `privateEndpointNetworkPolicies`. |
| Which policy effects need a managed identity? | `deployIfNotExists` and `modify`. |
| Does `deny` fix existing resources? | No. |
| Exclusion or exemption? | Exemption: auditable, categorised, expires. |
| Blueprints final date? | 31 January 2027. |
| Global HTTP entry point? | Front Door. |
| Traffic Manager works at which layer? | DNS. |
| Two serial components at an example 99.9% each? | About 99.8%. |
| Availability set protects against a datacentre failure? | No; zones do. |
| Ransomware recovery: Backup or ASR? | Backup, with soft delete and immutability. |
| Default outbound access for new VNets? | Off since 31 March 2026. |
| Is NAT Gateway (Standard) zone-redundant? | No, it's zonal. |
| Firewall SKU for TLS inspection? | Premium. |
| Is ExpressRoute encrypted by default? | No. |
| Virtual WAN for three VNets? | No. |
| Inter-AZ data transfer cost? | Free since May 2024. |
| Which applies first, reservation or savings plan? | Reservation. |
| Pipeline secrets? | None: workload identity federation. |

## Where to go next

- [Tier 1](#az-interview-tier1) if any rapid-fire answer above surprised you.
- [Tier 3](#az-interview-tier3): full AZ-305 architect scenarios.
- [AZ-305 decision cheat sheet](#az-cheatsheet).
- Chapters: [private endpoints and DNS](#az-private-endpoints-dns), [Policy and stacks](#az-governance-policy), [load balancing](#az-load-balancing), [hub-and-spoke and hybrid](#az-hub-spoke), [BCDR](#az-bcdr), [cost](#az-cost), [operations and Arc](#az-ops-hybrid).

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
