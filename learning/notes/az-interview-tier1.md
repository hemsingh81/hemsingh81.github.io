---
title: Interview bank · Tier 1, hierarchy, networking, storage and IaC basics
track: Azure Infrastructure
date: 2026-12-02
summary: Eighteen foundation questions on the Azure resource hierarchy, VNets, NSGs, peering, storage redundancy, Bicep, Terraform state, RBAC, locks, zones and regions, each with a short answer, a full AetherCorp answer, red flags and AZ-305 scenario follow-ups.
---

## In short

This is part 1 of the Azure Infrastructure interview bank: **Q1–Q18, the foundations**. These are the questions that open almost every cloud architect loop and the AZ-305 exam: where policy and RBAC inherit from, why you'd want more than one subscription, how to size a VNet, what an NSG really filters, why peering isn't transitive, which storage redundancy survives a region outage, and what Terraform state is for.

Every answer is anchored in **AetherCorp**, the logistics and manufacturing software company you joined as principal Azure architect. It started as a single-subscription "Wild West": Bhuvan's storage account open to the internet in week 1, VNets out of IP addresses by month 2, an Owner deleting a production resource group in month 1, and Sunanda's **£180K** data-transfer surprise. Each question shows how a strong candidate would explain the fix.

> **Aha!** Tier 1 questions aren't "easy" questions. They're *floor* questions. An interviewer who hears you say "tags are inherited from the resource group" or "peering is transitive through the hub" will quietly downgrade every later answer, because they now know your floor has a hole in it.

## How to use this bank

### How answers are scored

At this level, interviewers aren't checking whether you can recite a definition. They're listening for five things:

| What they score | What it sounds like when you get it right |
|---|---|
| **Scope awareness** | You always say *where* something applies: management group, subscription, resource group or resource. |
| **Mechanism** | You can explain what Azure Resource Manager, the SDN layer or the storage stamp actually does underneath. |
| **Boundaries** | You name the limit or the trap before you're asked: non-transitive peering, five reserved IPs, archive tier rehydration. |
| **Failure thinking** | You say what breaks, how you'd notice and how you'd recover. |
| **Code and guardrails** | You'd make it repeatable with Bicep or Terraform and enforce it with Policy, not a wiki page. |

### The answer framework

Use the same five beats for almost every question:

```mermaid
flowchart TB
  S["1 · Scope<br/>Which level of the hierarchy is this about?"]
  M["2 · Mechanism<br/>What the control plane or data plane does"]
  B["3 · Boundaries<br/>Limits, SKUs and traps"]
  F["4 · Failure modes<br/>What breaks and how you would notice"]
  G["5 · Guardrail<br/>Bicep, Terraform, Policy or RBAC that makes it stick"]
  S --> M --> B --> F --> G
```

### The three parts of the bank

| Part | Questions | Level |
|---|---|---|
| **Tier 1 (this page)** | Q1–Q18 | Hierarchy, networking, storage and IaC foundations |
| [Tier 2](#az-interview-tier2) | Q19–Q40 | Private endpoints, DNS, Policy, load balancing, SLAs, egress, hybrid and cost |
| [Tier 3](#az-interview-tier3) | Q41 onwards | AZ-305 architect scenarios and whiteboard designs |

Keep the [AZ-305 architecture decision cheat sheet](#az-cheatsheet) open beside this page. Every "If the requirement says X" table there maps to at least one question here. For the story behind every answer, start with [the AetherCorp story](#az-story).

> **Try this yourself:** cover the full answer, read only the question, and answer out loud with a timer. Aim for 30 seconds on the short answer and 3 minutes on the full one. Then answer the scenario follow-ups. That's what the real interview sounds like.

> **AZ-305 exam tip:** the exam rarely asks "what is X?". It asks "a company needs Y with constraint Z; what should you recommend?". Read every question on this page as a requirement, and practise naming the constraint that rules out the wrong answer.

---

## The resource hierarchy and governance scopes

### Q1. Describe the Azure resource hierarchy. How does inheritance work for RBAC, Policy and tags?

**Short answer:** Microsoft Entra tenant → root management group → management groups (up to six levels below the root) → subscriptions → resource groups → resources. **RBAC role assignments and Azure Policy assignments inherit downwards** to every child scope. **Tags do not inherit** by default; you use a Policy with the `modify` effect to copy them down.

**Full answer:**

In week 1 at AetherCorp you drew the hierarchy on the whiteboard for Jitendra Kaul, the CIO, because the honest answer to "why did Bhuvan's storage account go public?" was "because there was only one scope, and everyone had Owner on it."

```mermaid
erDiagram
  TENANT ||--|| ROOT_MG : "has one"
  ROOT_MG ||--o{ MANAGEMENT_GROUP : contains
  MANAGEMENT_GROUP ||--o{ MANAGEMENT_GROUP : "nests up to six levels"
  MANAGEMENT_GROUP ||--o{ SUBSCRIPTION : contains
  SUBSCRIPTION ||--o{ RESOURCE_GROUP : contains
  RESOURCE_GROUP ||--o{ RESOURCE : contains
  TENANT {
    string tenantId
    string primaryDomain
  }
  SUBSCRIPTION {
    string subscriptionId
    string billingOwner
  }
  RESOURCE_GROUP {
    string location
    string tags
  }
  RESOURCE {
    string resourceId
    string tags
  }
```

The four scopes you can assign things at are **management group, subscription, resource group and resource**. Azure Resource Manager (ARM) is the single control plane in front of all of them, so every request, whether from the portal, the CLI, Bicep or Terraform, is authorised and policy-checked by the same engine.

How inheritance actually works:

| Thing | Inherits down? | What that means at AetherCorp |
|---|---|---|
| **RBAC role assignment** | Yes, additive | A Reader on the `Corp` management group can read every resource in every Corp subscription. You can't remove an inherited permission lower down; you can only add more. |
| **Azure Policy assignment** | Yes | A `deny` for public storage on the `Landing zones` management group applies to every subscription vended under it, including ones created next year. |
| **Deny assignment** | Yes | Created by deployment stacks (and by the retiring Blueprints), not by hand. It overrides role assignments. |
| **Resource lock** | Yes | A `CanNotDelete` on a resource group protects every resource in it. |
| **Tags** | **No** | A `costCentre` tag on the resource group is *not* on the VM inside it. Cost reports grouped by resource tag show it as untagged. |
| **Budgets** | Scoped, not inherited | A budget on a subscription measures spend in that subscription. |

The answer that impresses is the one that connects inheritance to design: put guardrails as **high** in the tree as they're true, and put permissions as **low** as the job allows.

> **Watch out!** People often say "tags are inherited from the resource group". They aren't. Use a built-in policy such as "Inherit a tag from the resource group if missing" (effect `modify`), plus a remediation task for existing resources. Check the current built-in names in the docs.

**What great candidates add:**
- That ARM is the control plane, and that RBAC and Policy govern the **control plane**. Data-plane access (reading a blob, querying SQL) needs data-plane roles such as Storage Blob Data Reader, or the service's own auth.
- That there's exactly **one root management group per tenant**, and you should never assign workloads or broad roles directly at it. ALZ creates an intermediate root beneath it.
- That moving a subscription between management groups changes its inherited policies and roles **instantly**, which is why vending moves are governed.

**Red flags:**
- "Tags inherit."
- "You can deny a permission at a lower scope with RBAC." (You can't with role assignments; RBAC is additive.)
- Assigning Owner at the tenant root "for convenience".

**Interviewer / AZ-305 scenario follow-up:** *Finance wants every resource tagged with a cost centre, and the existing estate has 14,000 untagged resources. What do you do?*

**Answer:** Two parts. Going forward, assign a `modify` policy at the landing-zone management group that inherits `costCentre` from the resource group (or from the subscription), and a `deny` (or `audit` first) policy that requires the tag on resource groups. For the 14,000 existing resources, run a **remediation task** for the `modify` assignment; it uses the assignment's managed identity, which needs Tag Contributor (or Contributor) at that scope. Then, separately, point Cost Management at tag inheritance for cost allocation, so cost reports pick up resource group and subscription tags even for resources that can't hold tags. The *why* behind a tagging standard sits in [tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second); this is the *how*.

**Interviewer / AZ-305 scenario follow-up:** *A developer has Contributor on a resource group but still gets "403" reading blobs in the portal. Why?*

**Answer:** Contributor is a **control-plane** role. The portal tries to read blobs with the signed-in user's Entra identity (data plane), which needs **Storage Blob Data Reader** or Contributor. If the account still allows shared keys, the portal may fall back to the account key, which Contributor *can* list, and that fallback is one reason AetherCorp disables shared-key access by policy. Control plane vs data plane is the distinction they're testing.

---

### Q2. What are management groups for, and how would you design the management-group tree for an enterprise?

**Short answer:** Management groups let you apply Policy, RBAC and budgets to **many subscriptions at once**. Design the tree around **governance differences, not the org chart**: an intermediate root, a Platform branch (Management, Connectivity, Identity, and now Security), a Landing zones branch (Corp and Online), plus Sandbox and Decommissioned. Keep it shallow.

**Full answer:**

AetherCorp's first instinct, in week 2, was a tree that mirrored the org chart: `Logistics`, `Manufacturing`, `Finance`, `HR`. Ishwar Batra, the cloud platform lead, asked the right question: "Do Logistics and Manufacturing need *different policies*?" They didn't. Both build internal, privately connected apps; both need the same network rules. What they differ on is *budget owner*, which is a tag and a subscription, not a management group.

So the tree follows the **Azure Landing Zone (ALZ)** reference:

```mermaid
flowchart TB
  ROOT["Tenant root group"]
  IR["AetherCorp intermediate root"]
  PLAT["Platform"]
  MGMT["Management"]
  CONN["Connectivity"]
  IDN["Identity"]
  SEC["Security"]
  LZ["Landing zones"]
  CORP["Corp - private, hub-connected"]
  ONL["Online - internet-facing"]
  SBX["Sandbox"]
  DEC["Decommissioned"]
  ROOT --> IR
  IR --> PLAT
  IR --> LZ
  IR --> SBX
  IR --> DEC
  PLAT --> MGMT
  PLAT --> CONN
  PLAT --> IDN
  PLAT --> SEC
  LZ --> CORP
  LZ --> ONL
```

What goes where:

| Management group | What's different about it | Example AetherCorp policy |
|---|---|---|
| Intermediate root | Things true for *everything* | Allowed regions UK South, UK West, West Europe, North Europe; diagnostic settings to Log Analytics |
| Platform / Connectivity | The hub, firewall, DNS, ExpressRoute | Only the network team's pipeline can write here |
| Platform / Security | Sentinel and security tooling in a dedicated Security subscription | Announced in July 2025 as an optional addition to ALZ |
| Landing zones / Corp | Private apps, peered to the hub | Deny public IPs, deny public network access on PaaS |
| Landing zones / Online | Internet-facing apps | Public endpoints allowed only behind Front Door or Application Gateway with WAF |
| Sandbox | Experiments, no hub connectivity | Budget caps, no peering, auto-expiry |
| Decommissioned | Subscriptions being closed | Deny all new deployments |

The design rules: **no more than three or four levels in practice** (the platform allows six below the root; check the current limits), branch only where policy or RBAC truly differs, and never let a management group stand for a team. Teams change every reorganisation; governance shouldn't.

> **AZ-305 exam tip:** when a question says "apply a policy to all current *and future* subscriptions", the answer is a management group assignment. A subscription-level assignment misses the next subscription.

The *why* of governance (who decides, how exceptions are approved) is in the Enterprise Architecture track's [governance chapter](#ea-governance). The *how* is in [Chapter 1](#az-hierarchy-alz).

**What great candidates add:**
- That the platform branch now includes an optional **Security** management group, and existing estates can adopt it when they're ready.
- That **Corp vs Online** is about network exposure, not business unit.
- That the tree is deployed as code with the ALZ accelerators. Both the Bicep and Terraform accelerators now default to Azure Verified Modules, and the older ALZ-Bicep (Classic) is deprecated.

**Red flags:**
- A management group per department, per environment and per region (a 40-node tree with three policies).
- Putting `prod` and `dev` as top-level management groups under the root, then copying every policy into both.
- Assigning policies at the tenant root group.

**Interviewer / AZ-305 scenario follow-up:** *Production and dev need different policies. Should they be separate management groups?*

**Answer:** Usually not. ALZ's guidance is to separate environments by **subscription** inside the same landing-zone management group, because most guardrails (no public storage, diagnostics on, allowed regions) are the same in dev and prod. Where dev genuinely differs, say it allows cheaper SKUs, use policy parameters or an assignment scoped to the dev subscriptions. Only add a management group if a large set of policies differs, and even then expect to regret the duplication.

**Interviewer / AZ-305 scenario follow-up:** *A new subscription appears directly under the tenant root, with none of your policies. How did that happen and how do you prevent it?*

**Answer:** New subscriptions land in the **default management group**, which is the tenant root unless you change it. Set the hierarchy setting for the default management group to a locked-down one (for example `Sandbox` or a `Quarantine` group), and require authorisation to create management groups. Then vend subscriptions only through a pipeline that places them in the right group. That's [subscription vending](#az-hierarchy-alz).

---

### Q3. Why is a subscription called a "unit of scale" and a "unit of management"? When do you create a new one?

**Short answer:** A subscription is a **billing boundary**, an **access and policy boundary**, and a **quota boundary**. Many limits (vCPU quotas, role assignments, certain resource counts) are per subscription. So you create subscriptions per **workload and environment**, as the unit you vend, budget and scale, rather than squeezing everything into one.

**Full answer:**

AetherCorp's original subscription held production, dev, the data platform, three experiments and Bhuvan's demo. Three things went wrong that a subscription boundary would have prevented:

1. **Blast radius.** An Owner on "the subscription" was an Owner on production.
2. **Cost.** Sunanda Ghai couldn't tell which team generated the £180K transfer bill, because everything shared one invoice line and tagging was patchy.
3. **Quota.** In month 2 a data team load test used up the regional vCPU quota, and the production scale set couldn't scale out during a customer import.

A subscription is what Azure counts against. So, in the landing-zone model:

| Boundary | What the subscription gives you |
|---|---|
| **Billing** | One invoice section; a budget per subscription; clean showback with no tag gymnastics. |
| **Identity and access** | RBAC at subscription scope; Owners of dev aren't Owners of prod. |
| **Policy** | Inherits its management group's guardrails; can carry its own. |
| **Quota and limits** | Per-subscription, per-region quotas for vCPUs, public IPs and more. One noisy team can't starve another. |
| **Network** | Each landing zone gets its own spoke VNet and address range from IPAM. |

The rule AetherCorp adopted: **one subscription per workload per environment** (for example `sub-tms-prod`, `sub-tms-dev`), vended by Ishwar's pipeline with the spoke, budget, diagnostic settings and RBAC groups already in place. It's the "unit of scale" because when you need more capacity or isolation, you vend another subscription rather than fight limits in one.

```bash
# Shape only: subscription vending through an alias, then move under a management group.
az account alias create --name "sub-tms-prod" \
  --billing-scope "/providers/Microsoft.Billing/billingAccounts/<acct>/enrollmentAccounts/<ea>" \
  --display-name "sub-tms-prod" --workload "Production"
az account management-group subscription add --name "mg-corp" --subscription "<new-sub-id>"
```

> **Watch out!** Don't swing to the opposite extreme of a subscription per microservice. Every subscription is a spoke, a set of role assignments, a budget and a policy compliance view to keep tidy. Vend for workloads, not for every repository.

**What great candidates add:**
- Specific limits are per subscription (and many are adjustable); they'd say "check the current limits page" rather than quote a number from memory.
- That vending is a **product**: a pull request with the workload name, owner, cost centre, environment and IP size produces a ready landing zone. It's covered in [Chapter 1](#az-hierarchy-alz).
- That AzureRM 5.0 no longer auto-registers resource providers, so a vending pipeline should register the providers the landing zone needs explicitly.

**Red flags:**
- "One subscription, separated by resource groups and naming conventions."
- Using subscriptions to separate *teams* rather than workloads and environments.
- No mention of billing or quotas.

**Interviewer / AZ-305 scenario follow-up:** *A team asks for a new subscription for a two-day hackathon. Do you vend one?*

**Answer:** Yes, but into the **Sandbox** management group: no hub peering, a hard budget with an action group that alerts at 80% and 100%, a policy that limits SKUs, and an `expiresOn` tag that a scheduled job uses to cancel it. Sandboxes are cheap to create and cheap to destroy. Letting the hackathon land in a Corp subscription is how experiments end up holding production data.

**Interviewer / AZ-305 scenario follow-up:** *Your scale set can't scale out and the error says you've hit a quota. What are your options?*

**Answer:** Short term, request a quota increase for that VM family and region (many vCPU quotas are adjustable through the Quotas experience or a support request). Medium term, check whether another team in the same subscription is consuming it, which is a design smell, and split them. Longer term, monitor quota usage with alerts, and consider whether a different VM family or region is acceptable. In an interview, mentioning quota alerts is what separates "I've done this" from "I've read about it".

---

### Q4. What is a resource group for? What should and shouldn't share a resource group?

**Short answer:** A resource group is a **lifecycle and access container**: things that are deployed, managed and deleted together belong together. The resource group has a location for its metadata, but its resources can be in any region. Don't group by resource type ("all-storage-rg"); group by workload component and lifecycle.

**Full answer:**

In month 1, an Owner at AetherCorp deleted `rg-shared` to clean up a test VM. `rg-shared` also held the production SQL server, the Key Vault and the app's storage account, because "shared" had become the place for anything nobody owned. That incident is why Chapter 2's guardrails exist.

The questions to ask when deciding what shares a resource group:

| Question | If yes |
|---|---|
| Are they created and deleted together? | Same resource group. |
| Do the same people manage them? | Same resource group (RBAC at RG scope is easy). |
| Does one outlive the other? | Separate them. Networking and data usually outlive app compute. |
| Is it shared by several workloads? | It belongs to the platform, in a platform subscription. |

AetherCorp's Transport Management System (TMS) production subscription ended up like this:

| Resource group | Contents | Lifecycle |
|---|---|---|
| `rg-tms-network-prod` | Spoke VNet, subnets, NSGs, route tables, private endpoints | Changes rarely; owned by the platform pipeline |
| `rg-tms-data-prod` | Azure SQL, storage accounts | Long-lived; `CanNotDelete` lock |
| `rg-tms-app-prod` | App Service plan, web apps, Container Apps | Redeployed often |
| `rg-tms-monitor-prod` | Workload alerts, action groups, workbooks | Changes with the app |

Mechanics worth knowing:

- The resource group's **location** is where its metadata lives. If that region is unavailable, you might not be able to *manage* resources in the group, even if they're healthy elsewhere. Put the resource group in the same region as its primary resources.
- Deleting a resource group deletes **everything in it**, in dependency order. There's no "undo" for most resources, though some have soft delete.
- Most resources can be **moved** between resource groups and subscriptions, but not all, and a move changes the resource ID, which breaks anything that referenced the old ID. Check the move-support table before promising.

**What great candidates add:**
- Resource groups are a good **deployment scope** for Bicep (`targetScope = 'resourceGroup'`) and a natural scope for a deployment stack with `denyDelete`.
- Tags on the resource group don't flow down (see Q1).
- Separating data and network from compute is what lets you lock the long-lived pieces without blocking app deploys.

**Red flags:**
- "One resource group per resource type."
- "One resource group per subscription, to keep it simple."
- Not mentioning that a resource group delete is a cascading delete.

**Interviewer / AZ-305 scenario follow-up:** *How do you stop someone deleting the production data resource group, while still letting developers deploy app changes?*

**Answer:** Layered. First, RBAC: developers get Contributor (or a custom role) on `rg-tms-app-prod` only, and the data group is written only by the pipeline identity. Second, a `CanNotDelete` lock on the data resource group, or better, deploy it as a **deployment stack** with `denySettings.mode` set to `denyDelete`, which creates a deny assignment that even Owners can't bypass unless they're in the excluded principals. Third, soft delete and backup on the data services themselves, so a mistake is recoverable. Locks and stacks are compared in Q16 and in [Chapter 2](#az-governance-policy).

**Interviewer / AZ-305 scenario follow-up:** *Can a VM in UK West live in a resource group whose location is UK South?*

**Answer:** Yes. The resource group's location only says where its metadata is stored. It's still good practice to keep them aligned, because a regional outage in the metadata region can stop you managing (updating, scaling through ARM) the resources even though they're running fine in UK West. For DR, the secondary region's resources should sit in a resource group located in the secondary region.

---

### Q5. How do you design a tagging strategy, and how do you enforce it?

**Short answer:** Keep a **small** set of mandatory tags that someone actually consumes (cost centre, owner, environment, workload, data classification), define allowed values, **enforce with Azure Policy** (`deny` or `modify`), inherit from resource groups and subscriptions, and turn on tag inheritance in Cost Management. A tag nobody reads is clutter.

**Full answer:**

Sunanda's first question about the £180K bill was "whose is it?" Half of AetherCorp's resources had no tags, and the other half had `Owner`, `owner`, `OWNER` and `owner-email`, all with different values.

The standard AetherCorp agreed on:

| Tag | Example | Who consumes it | Enforced how |
|---|---|---|---|
| `costCentre` | `CC-4410` | Finance showback | Required on resource groups (`deny`), inherited to resources (`modify`) |
| `workload` | `tms` | Cost and ops dashboards | Set by the vending pipeline on the subscription |
| `environment` | `prod`, `dev`, `test` | Policy parameters, alert routing | Allowed values only |
| `owner` | a team alias, not a person | On-call routing | Required on resource groups |
| `dataClassification` | `confidential` | Security reviews | Required on data resource groups |

Enforcement is layered:

1. **Vending** stamps the subscription with `workload`, `costCentre` and `environment`.
2. **Policy `deny`** on resource groups without the required tags. (Deny on *resources* breaks too many deployments that don't pass tags; enforce at the group, then copy down.)
3. **Policy `modify`** to inherit tags from the resource group or subscription onto resources, with a remediation task for the existing estate.
4. **Cost Management tag inheritance**, so cost records show subscription and resource-group tags even for resources that can't be tagged.

```bicep
// Shape only — check the current API version and built-in definition ID.
targetScope = 'managementGroup'

param tagName string = 'costCentre'

resource inheritTag 'Microsoft.Authorization/policyAssignments@2024-04-01' = {
  name: 'inherit-${tagName}'
  location: 'uksouth'
  identity: { type: 'SystemAssigned' }   // modify needs an identity for remediation
  properties: {
    displayName: 'Inherit ${tagName} from the resource group'
    policyDefinitionId: '/providers/Microsoft.Authorization/policyDefinitions/<inherit-tag-from-rg-id>'
    parameters: { tagName: { value: tagName } }
  }
}
```

> **Aha!** Tags are for **reporting and automation**, not for security. Anyone with write access can change a tag. Never base access decisions or firewall rules on tags alone; use management groups, subscriptions and RBAC for boundaries.

**What great candidates add:**
- Tag names are case-insensitive but **values are case-sensitive**, which is why allowed-value lists matter.
- There's a per-resource limit on the number of tags, and not every resource type supports tags. Check current limits.
- The FinOps *why* (showback, chargeback, unit economics) lives in [the EA FinOps chapter](#ea-finops); this is the enforcement *how*.

**Red flags:**
- Twenty mandatory tags.
- Enforcing with a wiki page and a monthly spreadsheet.
- Putting secrets or personal data in tags (they show up in cost exports and activity logs).

**Interviewer / AZ-305 scenario follow-up:** *You've added a `deny` policy for missing tags, and the next morning the AKS team's deployments fail. Why?*

**Answer:** Some services create **managed resources on your behalf** (for example AKS's node resource group, or resources created by a platform service) and those requests don't carry your tags. A blanket `deny` on resources breaks them. The fix is to deny at **resource-group** scope, exclude known managed resource groups (or use an exemption), and use `modify` to add tags rather than block. Always roll a tagging policy out as `audit` first, read the compliance results, then switch to `deny`.

**Interviewer / AZ-305 scenario follow-up:** *Finance wants to charge back shared hub costs, like the firewall, to each workload. Can tags do that?*

**Answer:** Not directly; the firewall has one tag value. You allocate shared costs with **cost allocation rules** in Cost Management (split by a fixed percentage, or proportional to each subscription's spend or usage), or with your own model downstream. Tags tell you who owns a resource; allocation rules decide who pays for a shared one.

---

## Networking foundations

### Q6. How do you plan a VNet and its subnets? What CIDR mistakes do you see most often?

**Short answer:** Start from an **enterprise IP plan**: a non-overlapping block per region (and one for on-premises), a range per landing zone sized for growth, and subnets sized for the service that lives there (some need dedicated subnets with minimum sizes). Azure reserves **five addresses in every subnet**. The classic mistakes are overlapping with on-premises, tiny VNets that can't grow, and subnets sized for today's VM count.

**Full answer:**

Month 2 at AetherCorp was the IP crisis Madhuri Sule, the network engineer, still talks about. Every team had created `10.0.0.0/16`, because it's the portal default. When the Leeds datacentre connected over VPN, it turned out Leeds used `10.0.0.0/16` too. You can't route or peer overlapping ranges, so half the estate couldn't talk to on-premises at all.

The fixed plan:

| Block | Use |
|---|---|
| `10.0.0.0/14` | Leeds and on-premises (reserved, never used in Azure) |
| `10.100.0.0/16` | UK South: hub and landing zones |
| `10.101.0.0/16` | UK West: DR hub and landing zones |
| `10.110.0.0/16` | West Europe |
| `/22` or `/23` per spoke | Allocated by IPAM at vending time |

```mermaid
flowchart LR
  subgraph HUB["Hub VNet 10.100.0.0/22"]
    GW["GatewaySubnet 10.100.0.0/27"]
    FW["AzureFirewallSubnet 10.100.0.64/26"]
    BAS["AzureBastionSubnet 10.100.1.0/26"]
    DNSIN["Resolver inbound 10.100.2.0/28"]
  end
  subgraph SPOKE["TMS spoke VNet 10.100.8.0/22"]
    APP["snet-app 10.100.8.0/24"]
    PE["snet-pe 10.100.9.0/26"]
    INT["snet-appsvc-integration 10.100.10.0/26"]
  end
  HUB --- SPOKE
```

The rules of thumb you'd say out loud:

- **Five addresses per subnet are reserved** by Azure: the network address, the first three host addresses (the default gateway and Azure DNS mapping) and the broadcast address. A `/29` gives you three usable addresses.
- **Some subnets have fixed names and minimum sizes.** `GatewaySubnet` (recommend `/27` or larger), `AzureFirewallSubnet` (`/26`), `AzureBastionSubnet` (`/26` or larger), plus dedicated subnets for DNS Private Resolver endpoints (`/28` to `/24`), App Service VNet integration, Application Gateway and others. Check current minimums; they change.
- **VNet address space can be extended** later, including on peered VNets (with a peering sync), but it's still easier to allocate a sensible range up front.
- **Plan for private endpoints.** Each one consumes an IP; a busy spoke can have dozens.

> **Watch out!** Since 31 March 2026, new VNets default to **private subnets** with no default outbound internet access. A VM in a new subnet can't reach the internet until you give it explicit egress: NAT Gateway, load balancer outbound rules, a public IP or a firewall route. That surprises people who learned Azure before then.

**What great candidates add:**
- Azure Virtual Network Manager has an **IP address management** capability to allocate and track pools; a spreadsheet works for 10 spokes but not for 200. Check its current availability.
- Leaving room for IPv6 dual-stack later.
- That AKS and other container platforms change the maths entirely (overlay networking vs pods taking VNet IPs), covered in the [Kubernetes and AKS track](#k8s-story).

**Red flags:**
- Every VNet `10.0.0.0/16`.
- No awareness of the five reserved addresses.
- Sizing the firewall or gateway subnet "to fit" and discovering the SKU upgrade needs more.

**Interviewer / AZ-305 scenario follow-up:** *A spoke's application subnet is full. What are your options without downtime?*

**Answer:** You can't resize a subnet that has resources in use if the change would remove addresses in use, but you can usually **add address space** to the VNet and **create a new subnet**, then move new instances there (a scale set or App Service integration can be pointed at the new subnet with a rolling change). If the VNet is peered, add the space and sync the peering. Longer term, fix the IPAM allocation size for that landing zone so the next one starts bigger.

**Interviewer / AZ-305 scenario follow-up:** *Why does the Leeds overlap matter if you're using Private Link everywhere?*

**Answer:** Because traffic still has to be **routed**. On-premises clients reach private endpoints at addresses in your spoke range, over ExpressRoute or VPN. If that range overlaps with something in Leeds, routers send the packets to the wrong place. Private Link removes public exposure; it doesn't remove the need for a clean, non-overlapping address plan. Options when overlap is unavoidable (an acquisition, say) are NAT on the gateway or NVA, or exposing services through Private Link *service* from a separate address space, both of which add complexity.

---
### Q7. What's the difference between an NSG and an ASG? How are NSG rules evaluated?

**Short answer:** A **Network Security Group (NSG)** is a stateful L3/L4 allow/deny rule list you attach to a subnet or a NIC. An **Application Security Group (ASG)** isn't a filter at all; it's a **label for a set of NICs** that you use as the source or destination inside NSG rules, so rules say "web to api on 443" instead of listing IP addresses. Rules are evaluated by priority (lowest number first), and the first match wins.

**Full answer:**

When Madhuri first audited AetherCorp's NSGs, the TMS subnet had 61 rules, most of them single IP addresses for VMs that no longer existed. Every scale-out event meant someone editing an NSG by hand.

How NSGs work underneath: the rules are pushed by the Azure control plane to the **host's virtual switch** (the SDN layer) on every physical server running your VM. Filtering happens on the host, before packets reach the VM, and the NSG is **stateful**, so return traffic for an allowed flow is allowed automatically.

Evaluation order:

| Direction | Order |
|---|---|
| **Inbound** | Subnet NSG first, then NIC NSG. Both must allow. |
| **Outbound** | NIC NSG first, then subnet NSG. Both must allow. |
| **Within one NSG** | Priority 100 to 4096, lowest number first; first match wins. |
| **Defaults** | Allow VNet-to-VNet, allow from Azure Load Balancer, deny all other inbound; allow outbound to VNet and internet. You can override but not delete defaults. |

```mermaid
flowchart LR
  subgraph SNWEB["snet-web with NSG"]
    W1["vm-web-01 in asg-web"]
    W2["vm-web-02 in asg-web"]
  end
  subgraph SNAPI["snet-api with NSG"]
    A1["vm-api-01 in asg-api"]
    A2["vm-api-02 in asg-api"]
  end
  DB["Private Endpoint for Azure SQL"]
  W1 -->|"allow asg-web to asg-api on 443"| A1
  W2 -->|"allow asg-web to asg-api on 443"| A2
  A1 -->|"allow asg-api to SQL on 1433"| DB
```

With ASGs, the TMS rules collapsed to six: allow `asg-web` from the Application Gateway subnet on 443, allow `asg-web` to `asg-api` on 443, allow `asg-api` to the SQL private endpoint on 1433, and deny the rest. New VMs join the ASG when they're created (the scale set model includes the ASG), and the rules don't change.

Also useful in rules: **service tags** such as `AzureLoadBalancer`, `Storage.UKSouth`, `AzureFrontDoor.Backend` and `VirtualNetwork`, which Microsoft maintains.

**What great candidates add:**
- ASG constraints: all NICs in an ASG must be in the **same VNet**, and an NSG rule's source and destination ASGs must be in the same VNet too. Check the current constraints.
- NSGs are not a firewall: no FQDN filtering, no TLS inspection, no IDPS. That's Azure Firewall (Tier 2, Q35).
- NSG **flow logs** (and their VNet flow log successor) for evidence and troubleshooting; check which is current for new deployments.
- Private endpoints ignore NSGs unless the subnet's `privateEndpointNetworkPolicies` setting enables them.

**Red flags:**
- "ASGs are like NSGs for applications."
- Thinking NSG rules are evaluated in the order they were created.
- A "deny all" rule at priority 100 followed by allow rules at 200 and above.

**Interviewer / AZ-305 scenario follow-up:** *Traffic from the web tier to the API tier is being dropped and both NSGs look right. How do you troubleshoot?*

**Answer:** Use Network Watcher's **IP flow verify** (which rule matched for a given 5-tuple) and **effective security rules** on the NIC (the combined subnet and NIC rules). Check you remembered **both** NSGs: an allow on the subnet NSG is useless if the NIC NSG denies. Then check effective routes: if a UDR sends the traffic to the firewall, the firewall might be the one dropping it. Flow logs confirm what actually happened over time.

**Interviewer / AZ-305 scenario follow-up:** *Should you put NSGs on subnets or NICs?*

**Answer:** Subnets, as the default. One NSG per subnet is easier to reason about and to enforce with Policy ("every subnet must have an NSG", with exceptions for subnets that don't support one, such as `GatewaySubnet`). NIC-level NSGs are for rare per-VM exceptions, and having both at once is the most common cause of "the rule looks right but traffic's blocked".

---

### Q8. How does VNet peering work, and what does "non-transitive" mean in practice?

**Short answer:** Peering connects two VNets over the Microsoft backbone with low latency and private IPs, in the same region (local) or across regions (global). It's **non-transitive**: if Spoke A peers with the Hub and the Hub peers with Spoke B, A can't reach B through the Hub unless something in the Hub **routes** the traffic (Azure Firewall or an NVA, with UDRs) or you use Virtual WAN.

**Full answer:**

In month 2 AetherCorp's TMS team peered their spoke to the hub, and the analytics team did the same. TMS then tried to call the analytics API and got timeouts. "But we're both connected to the hub!" Peering doesn't work like a switch you plug into.

```mermaid
flowchart LR
  A["TMS spoke 10.100.8.0/22"]
  H["Hub VNet with Azure Firewall"]
  B["Analytics spoke 10.100.12.0/22"]
  ONP["Leeds datacentre via ExpressRoute"]
  A ---|"peering"| H
  H ---|"peering"| B
  H ---|"gateway transit"| ONP
  A -.->|"no direct path unless the hub routes it"| B
```

What each peering setting does:

| Setting | Meaning | Typical hub-and-spoke value |
|---|---|---|
| Allow virtual network access | The two VNets can talk at all | On, both sides |
| Allow forwarded traffic | Accept traffic that didn't originate in the peer VNet (for example forwarded by the hub firewall) | On, on the spoke side |
| Allow gateway transit | The hub lets peers use its VPN or ExpressRoute gateway | On, hub side |
| Use remote gateways | The spoke uses the hub's gateway for on-premises routes | On, spoke side |

To make spoke-to-spoke work, AetherCorp added a **route table** on each spoke with `10.100.0.0/16 → next hop: virtual appliance (the firewall's private IP)`, and firewall network rules allowing TMS to Analytics on 443. Now the path is spoke → hub firewall → spoke, inspected and logged.

Key mechanics:

- Peering is **two links**, one created from each side. If only one side exists, it shows as `Initiated`, not `Connected`.
- **Overlapping address spaces can't be peered.**
- Traffic over peering is billed for ingress and egress (and at higher rates for global peering). Check current pricing; it's one of the line items in Sunanda's £180K bill (see [Chapter 8](#az-cost)).
- Peering doesn't share **DNS**: a Private DNS zone linked to the hub isn't automatically used by spokes. That's the single most common Tier 2 trap (Q20).

**What great candidates add:**
- The alternatives for transitivity: hub firewall or NVA with UDRs, **Virtual WAN** (hubs are transitive by design), or Azure Virtual Network Manager **connectivity configurations** (mesh or hub-and-spoke with direct connectivity between spokes in a group).
- That a VPN or ExpressRoute gateway in the hub *does* give spokes on-premises reach through "use remote gateways", but that's gateway transit, not general transitivity.
- Peering has a per-VNet limit; check current limits when the spoke count grows.

**Red flags:**
- "The hub connects everything."
- Turning on "use remote gateways" on both sides.
- Not knowing that peering is two separate resources.

**Interviewer / AZ-305 scenario follow-up:** *Why would you deliberately route spoke-to-spoke traffic through the firewall when direct peering between spokes is cheaper?*

**Answer:** Inspection, logging and segmentation. Through the firewall, every flow between workloads is subject to an explicit rule and appears in firewall logs, which auditors want for PCI-like or customer-contract requirements. Direct spoke peering (or AVNM mesh) is faster and cheaper but bypasses inspection. AetherCorp routes production spokes through the firewall and allows a direct mesh only inside a single workload's own environments. It's a trade-off between security and cost, and you should say so.

**Interviewer / AZ-305 scenario follow-up:** *The peering between the hub and a spoke shows "Disconnected". What happened?*

**Answer:** Typically one side was deleted or recreated, for example by an IaC run that replaced the hub VNet's peering, or the remote VNet's address space changed and the peering wasn't synced. Delete and recreate the missing side (or run a peering sync after address-space changes). Managing both sides in the same pipeline, or with AVNM, prevents it.

---

## Storage foundations

### Q9. Which storage account types and redundancy options are there, and how do you choose?

**Short answer:** Use **general-purpose v2** for almost everything; use the **Premium** account types (block blob, file shares, page blobs) when you need low, consistent latency. Choose redundancy by the failure you must survive: **LRS** (one datacentre), **ZRS** (a zone), **GRS/RA-GRS** (a region, asynchronously), **GZRS/RA-GZRS** (a zone *and* a region). Add read access to the secondary (`RA-`) only if your app can actually read from it.

**Full answer:**

Bhuvan's week-1 storage account was `Standard_LRS` with public blob access on. The public access was the headline; the LRS was the quiet second problem, because it held customer shipment documents with no copy outside one datacentre.

| Redundancy | Copies | Survives | Durability (per Microsoft, check current docs) |
|---|---|---|---|
| **LRS** | 3 in one datacentre | Disk and rack failures | 11 nines |
| **ZRS** | Across 3 or more zones in the region | A zone failure | 12 nines |
| **GRS / RA-GRS** | LRS in primary + async LRS in the paired region | A region failure (with possible data loss) | 16 nines |
| **GZRS / RA-GZRS** | ZRS in primary + async LRS in secondary | A zone *and* a region failure | 16 nines |

```mermaid
flowchart LR
  subgraph PRI["UK South - primary"]
    Z1["Zone 1 copy"]
    Z2["Zone 2 copy"]
    Z3["Zone 3 copy"]
  end
  subgraph SEC["UK West - secondary"]
    L1["Three LRS copies"]
  end
  APP["TMS app"]
  APP -->|"synchronous write"| Z1
  Z1 --- Z2
  Z2 --- Z3
  Z1 -.->|"asynchronous geo-replication"| L1
```

The mechanics interviewers probe:

- **Geo-replication is asynchronous.** There's an RPO. Microsoft states a typical lag but doesn't guarantee one for standard geo-replication; the **geo priority replication** option offers a block blob RPO of 15 minutes or less. Check its current availability and SLA terms.
- **`RA-` means you can read the secondary endpoint** (`<account>-secondary.blob.core.windows.net`) any time, not only after failover. The read SLA for RA-* is 99.99%, but your app has to be written to use it.
- **Failover** to the secondary can be customer-managed (planned or unplanned). After an unplanned failover the account becomes LRS in the new primary until you re-enable geo-redundancy.
- **Not every combination is supported.** Azure Files doesn't support RA-GRS or RA-GZRS. The archive tier doesn't support ZRS, GZRS or RA-GZRS.

For AetherCorp: shipment documents went to `Standard_GZRS` in a new account with public network access disabled and a private endpoint (Bhuvan helped write the policy that now blocks the old pattern). Build artefacts went to `Standard_LRS`, because they can be rebuilt.

**What great candidates add:**
- Redundancy is not backup. Every copy of a deleted or encrypted blob is also deleted or encrypted. You still need soft delete, versioning, point-in-time restore or immutability (Tier 2, Q31).
- Inter-zone data transfer is free since May 2024, so ZRS doesn't carry a zone-transfer penalty; geo-replication costs more for capacity and replication.
- The [System Design storage redundancy summary](#sd-multi-region/h-storage-redundancy-at-a-glance) gives the workload view of the same table.

**Red flags:**
- "GRS means zero data loss."
- Choosing RA-GRS "for performance" without an app that reads the secondary.
- Not knowing that LRS is one datacentre, not one region.

**Interviewer / AZ-305 scenario follow-up:** *The requirement says "data must remain available if a single datacentre fails, and must stay in the UK South region for residency". Which redundancy?*

**Answer:** **ZRS**. It survives a zone (datacentre) failure and keeps all copies in UK South. GRS or GZRS would replicate to UK West; that's still the UK, so it might be acceptable, but the requirement said the region, and geo options would breach it. Read the constraint carefully; it's the whole question.

**Interviewer / AZ-305 scenario follow-up:** *Can you change an LRS account to GZRS later?*

**Answer:** Usually yes. Changing to geo-redundancy is a configuration change; moving to zone redundancy uses a **conversion** (customer-initiated or a support-driven migration) rather than an instant switch, and some account types and features restrict it. Plan for it taking time, check the current conversion matrix, and don't promise "a click".

---

### Q10. Explain blob access tiers and lifecycle management.

**Short answer:** Blobs can be **Hot, Cool, Cold or Archive**. Each step down cuts storage cost and raises access cost, with **minimum retention periods** (and early-deletion charges) for Cool, Cold and Archive. **Archive is offline**: you must rehydrate a blob, which can take hours, before you read it. Lifecycle management policies move blobs between tiers (or delete them) automatically based on age or last access.

**Full answer:**

AetherCorp keeps every proof-of-delivery scan for seven years for contract and audit reasons. In the Wild West days, all 40 TB sat in Hot. That wasn't the £180K problem, but Sunanda found it while looking.

| Tier | Online? | Best for | Minimum retention (check current docs) |
|---|---|---|---|
| **Hot** | Yes | Active data, read often | None |
| **Cool** | Yes | Infrequent access, kept at least a month | 30 days |
| **Cold** | Yes | Rare access, kept at least a quarter | 90 days |
| **Archive** | **No**, rehydrate first | Compliance retention, almost never read | 180 days |

```mermaid
stateDiagram-v2
  [*] --> Hot: upload proof of delivery
  Hot --> Cool: 30 days since last modified
  Cool --> Cold: 90 days
  Cold --> Archive: 365 days
  Archive --> Rehydrating: audit request
  Rehydrating --> Hot: hours later
  Archive --> [*]: delete after 7 years
```

The lifecycle rule AetherCorp deployed:

```bicep
// Shape only — check the current API version.
resource lifecycle 'Microsoft.Storage/storageAccounts/managementPolicies@2023-05-01' = {
  name: 'default'
  parent: podStorage
  properties: {
    policy: {
      rules: [
        {
          name: 'pod-scans'
          enabled: true
          type: 'Lifecycle'
          definition: {
            filters: { blobTypes: [ 'blockBlob' ], prefixMatch: [ 'scans/' ] }
            actions: {
              baseBlob: {
                tierToCool:    { daysAfterModificationGreaterThan: 30 }
                tierToCold:    { daysAfterModificationGreaterThan: 90 }
                tierToArchive: { daysAfterModificationGreaterThan: 365 }
                delete:        { daysAfterModificationGreaterThan: 2555 }
              }
            }
          }
        }
      ]
    }
  }
}
```

Traps worth naming:

- **Archive and redundancy:** archive doesn't support ZRS, GZRS or RA-GZRS. If your account is GZRS, the lifecycle move to archive won't do what you think; you'd need an LRS, GRS or RA-GRS account for the archive data. Check the current matrix.
- **Rehydration** has standard and high priority; standard can take many hours. If the business needs a document "within the hour", Archive is the wrong tier for it.
- **Early deletion**: moving a blob out of Cool, Cold or Archive before the minimum period is billed as if it had stayed.
- **Access tracking** lets rules use last-access time instead of last-modified time, which suits "move it down if nobody's read it".

**What great candidates add:**
- Tiering is per blob; the account has a *default* access tier (Hot or Cool).
- Small blobs can cost more in Cool or Archive than in Hot, because of per-operation and metadata overheads. Check before tiering millions of tiny files.
- The workload view, with a lifecycle example, is in [System Design: a lifecycle rule](#sd-data-pipelines/h-a-lifecycle-rule).

**Red flags:**
- "Archive is just a cheaper hot tier."
- No mention of rehydration time or early-deletion charges.
- Tiering everything to Archive on day 1.

**Interviewer / AZ-305 scenario follow-up:** *Auditors need any document from the last seven years within four hours, and documents must not be modifiable. What do you design?*

**Answer:** Hot or Cool for the first year, then **Cold** rather than Archive, because standard rehydration from Archive may not meet four hours reliably (high-priority rehydration might, for small objects, but it's a risk and a cost; check current targets). Add an **immutability policy** (time-based retention, version-level immutability) on the container so documents can't be changed or deleted for seven years, plus soft delete and a `CanNotDelete` lock on the account. That covers both availability and the WORM requirement.

**Interviewer / AZ-305 scenario follow-up:** *Why did the storage bill go up the month after you introduced Cool tiering?*

**Answer:** Probably **access and early-deletion costs**. If an app still reads those blobs frequently, Cool's higher read and transaction charges outweigh the storage saving. Or a process rewrote or deleted blobs before 30 days. Check the cost breakdown by meter, turn on last-access tracking, and tier by access rather than age.

---

### Q11. What are managed disks, and how do you choose between disk types?

**Short answer:** Managed disks are block storage for VMs that Azure manages for you (no storage accounts to juggle). Types range from **Standard HDD** to **Standard SSD**, **Premium SSD**, **Premium SSD v2** and **Ultra Disk**. Choose by IOPS, throughput and latency needs, and by whether you need zone-redundant disks. Remember that the **VM size also caps** disk performance.

**Full answer:**

AetherCorp's Wild West estate had two disk problems that turned up in Sunanda's cost review in month 7: dozens of **orphaned disks** left behind when VMs were deleted (disks are separate resources and keep billing), and a reporting VM with a **Premium SSD** whose performance was capped by a small VM size anyway.

| Disk type | Typical use | Notes (check current limits and regions) |
|---|---|---|
| **Standard HDD** | Backups, dev, infrequent access | Cheapest; variable latency |
| **Standard SSD** | Web servers, light production | Consistent latency at low IOPS |
| **Premium SSD** | Production databases and apps | Performance scales with disk size tier; supports bursting |
| **Premium SSD v2** | Databases needing tuned performance | IOPS and throughput set independently of size; some feature and region limits |
| **Ultra Disk** | Top-tier transactional databases | Sub-millisecond latency; adjustable performance; more restrictions |

The mechanics:

- **Performance has two ceilings:** the disk's limits and the **VM size's** uncached and cached disk limits. A Premium SSD capable of 5,000 IOPS on a VM allowed 3,200 IOPS gives you 3,200.
- **Redundancy:** managed disks are LRS by default; **ZRS disks** exist for Standard SSD and Premium SSD, so a disk can be attached to a VM in another zone after a zone failure. Check which types and regions support ZRS.
- **Snapshots and images** are separate resources with their own cost; incremental snapshots are cheaper.
- **Encryption** at rest is on by default with platform keys; customer-managed keys use a disk encryption set and Key Vault.

```hcl
# Shape only — check the current AzureRM provider docs.
resource "azurerm_managed_disk" "sql_data" {
  name                 = "disk-sql-data-01"
  location             = var.location
  resource_group_name  = var.data_rg
  storage_account_type = "PremiumV2_LRS"
  create_option        = "Empty"
  disk_size_gb         = 512
  disk_iops_read_write = 6000
  disk_mbps_read_write = 250
  zone                 = "1"
  tags                 = local.tags
}
```

**What great candidates add:**
- Orphaned disks: an Azure Resource Graph query (or Advisor) to find unattached disks, plus a policy or scheduled job to flag them. AetherCorp found enough to fund a quarter of the firewall.
- Shared disks for clustered workloads exist, with constraints.
- Ephemeral OS disks for stateless scale sets: faster reimage, no disk cost, but nothing survives deallocation.

**Red flags:**
- Picking Premium SSD for everything "because production".
- Not knowing the VM size limits disk performance.
- "Deleting the VM deletes the disk." (Only if you set the delete option.)

**Interviewer / AZ-305 scenario follow-up:** *A SQL Server VM needs 20,000 IOPS on a 512 GB data disk. Premium SSD at that size can't deliver it. What are your options?*

**Answer:** **Premium SSD v2** (set IOPS independently of size), **Ultra Disk**, or stripe several Premium SSDs with Storage Spaces. Then check the **VM size** supports that many uncached IOPS, or the choice is wasted. And step back: would Azure SQL Managed Instance or SQL Database meet the need without managing disks at all? An architect asks that second question.

**Interviewer / AZ-305 scenario follow-up:** *How do you stop orphaned disks accumulating?*

**Answer:** Set the disk **delete option** to delete with the VM in your IaC, run a weekly Resource Graph query for disks with no `managedBy` value, tag disks with an owner, and have FinOps review the list. Some teams add a policy that audits unattached disks. Deleting automatically is risky (a detached disk can be intentional), so flag first, then delete after a grace period.

---

## Infrastructure as code foundations

### Q12. What is Bicep, and how does it relate to ARM templates? Walk through a basic module.

**Short answer:** Bicep is a **domain-specific language that compiles to ARM JSON**. It deploys through Azure Resource Manager like any template, so it has **no state file**: Azure itself is the state. It gives you modules, types, parameter files (`.bicepparam`), loops, conditions and day-zero support for new resource types and API versions.

**Full answer:**

In month 5 AetherCorp had "click-ops drift": the portal was the source of truth, and nobody could rebuild the TMS spoke from scratch. Ishwar chose Bicep for platform resources because the team was Azure-only and wanted no state to manage.

```mermaid
flowchart LR
  SRC["main.bicep and modules"]
  PAR["prod.bicepparam"]
  BLD["bicep build to ARM JSON"]
  WIF["what-if preview"]
  ARM["Azure Resource Manager"]
  RP["Resource providers"]
  SRC --> BLD
  PAR --> BLD
  BLD --> WIF
  WIF --> ARM
  ARM --> RP
```

A minimal parameterised module for a spoke storage account with no public access:

```bicep
// modules/storage.bicep — shape only; check the current API version.
@description('Storage account name, 3 to 24 lower-case letters and digits.')
@minLength(3)
@maxLength(24)
param name string
param location string = resourceGroup().location
@allowed([ 'Standard_LRS', 'Standard_ZRS', 'Standard_GZRS' ])
param skuName string = 'Standard_ZRS'
param tags object

resource sa 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: name
  location: location
  sku: { name: skuName }
  kind: 'StorageV2'
  tags: tags
  properties: {
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false
    minimumTlsVersion: 'TLS1_2'
    publicNetworkAccess: 'Disabled'
  }
}

output id string = sa.id
```

```bicep
// main.bicep
param env string
module docs 'modules/storage.bicep' = {
  name: 'docs-${env}'
  params: {
    name: 'sttmsdocs${env}'
    skuName: env == 'prod' ? 'Standard_GZRS' : 'Standard_LRS'
    tags: { workload: 'tms', environment: env, costCentre: 'CC-4410' }
  }
}
```

```bicep
// prod.bicepparam
using './main.bicep'
param env = 'prod'
```

```bash
az deployment group what-if -g rg-tms-data-prod -f main.bicep -p prod.bicepparam
az deployment group create  -g rg-tms-data-prod -f main.bicep -p prod.bicepparam
```

What to say about how it works:

- **Deployment scopes**: `resourceGroup` (default), `subscription`, `managementGroup` and `tenant`, set with `targetScope`.
- **Incremental mode** is the default: resources in the template are created or updated; resources not in the template are left alone. (That's also why drift isn't removed by redeploying; deployment stacks with `actionOnUnmanage` address that, see Tier 2.)
- **Modules** compile into nested deployments; you can consume them from a registry, and **Azure Verified Modules (AVM)** are the official, tested module library for both Bicep and Terraform.
- **User-defined types** (GA since v0.21) let you type complex parameters; `.bicepparam` files replace JSON parameter files.

**What great candidates add:**
- No state means no state corruption, but also no record of *what Bicep created*. Deleting a resource from the template doesn't delete it from Azure, unless you use a deployment stack.
- Bicep's linter and `bicep build` in CI catch errors before deploy.
- New Azure features are available in Bicep on day one, because it uses the ARM API directly.

**Red flags:**
- "Bicep has a state file like Terraform."
- Using Complete mode on a resource group to "clean up" without understanding it deletes everything not in the template.
- Hard-coding API versions everywhere without checking what's current, or never updating them.

**Interviewer / AZ-305 scenario follow-up:** *Someone changed the storage firewall in the portal. Your next Bicep deployment ran green. Is the drift fixed?*

**Answer:** Only for the properties your template **declares**. Incremental mode sets declared properties back to the template values, so if `publicNetworkAccess` is in the template it's reset. Properties the template doesn't mention (a network rule added by hand, say) stay as they are. Detect drift with `what-if` on a schedule, and prevent it with RBAC (only the pipeline can write) and Policy (deny the risky settings).

**Interviewer / AZ-305 scenario follow-up:** *When would you choose an ARM JSON template over Bicep today?*

**Answer:** Almost never for authoring. Valid reasons are a tool or marketplace offer that only accepts ARM JSON (you'd still author in Bicep and run `bicep build`), or an existing large JSON estate you haven't decompiled yet. Bicep and ARM JSON are the same deployment engine, so there's no capability you'd lose by authoring in Bicep.

---
### Q13. What is Terraform state, why does it matter, and how do you store it safely on Azure?

**Short answer:** State is Terraform's record of **which real resources map to which resources in your code**, plus their last known attributes. Terraform plans by comparing code, state and reality. Store it in a **remote backend** (an Azure Storage blob container with **blob lease locking**), with versioning and soft delete on, access through Entra ID rather than account keys, one state file per component and environment, and nobody editing it by hand.

**Full answer:**

Month 5 at AetherCorp had the incident every Terraform team has once. Two engineers ran `terraform apply` on the analytics spoke at the same time from their laptops, each with a local state file. The second apply overwrote the first's view of the world, and the next plan wanted to **recreate** the spoke's subnets. Payal Bakshi, the SRE lead, still keeps the screenshot.

What state is for:

- **Mapping**: `azurerm_virtual_network.spoke` in code is `/subscriptions/.../virtualNetworks/vnet-analytics-prod` in Azure.
- **Planning**: Terraform refreshes real attributes, compares them with code, and produces a diff.
- **Dependencies and metadata**: what depends on what, for ordered deletes.
- **Performance** at scale (with care).

The fix was a remote backend with locking:

```mermaid
sequenceDiagram
  participant E1 as Engineer pipeline run A
  participant E2 as Engineer pipeline run B
  participant SA as Storage blob tfstate
  E1->>SA: acquire blob lease
  SA-->>E1: lease granted
  E2->>SA: acquire blob lease
  SA-->>E2: conflict, state is locked
  E1->>SA: read state, plan, apply, write state
  E1->>SA: release lease
  E2->>SA: retry and acquire lease
  SA-->>E2: lease granted with the new state
```

```hcl
# backend.tf — shape only; check the current azurerm backend docs.
terraform {
  required_providers {
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "~> 5.0"
    }
  }
  backend "azurerm" {
    resource_group_name  = "rg-platform-tfstate"
    storage_account_name = "stplattfstateuks"
    container_name       = "tfstate"
    key                  = "landing-zones/tms/prod.tfstate"
    use_azuread_auth     = true   # Entra ID data-plane auth, no account keys
    use_oidc             = true   # federated credentials from the pipeline
  }
}

provider "azurerm" {
  features {}
  # AzureRM 5.x no longer auto-registers resource providers by default.
  # Register what the landing zone needs in the vending pipeline.
}
```

The state storage account itself gets: ZRS or GZRS, **blob versioning and soft delete** (so a corrupted state can be rolled back), a `CanNotDelete` lock, private endpoint or tightly scoped network rules, shared-key access disabled, and Storage Blob Data Contributor granted only to pipeline identities.

> **Watch out!** State files can contain **secrets** in plain text (generated passwords, connection strings, keys in resource attributes). Treat the state container as sensitive data, and keep secrets out of Terraform where you can by using managed identities and Key Vault references.

**What great candidates add:**
- **Split state** by blast radius: one state per landing zone and environment, not one state for the company. A 3,000-resource state is slow and dangerous.
- `terraform import` blocks and `moved` blocks to refactor without destroying resources.
- AzureRM **5.0 is GA (July 2026)**: no automatic resource provider registration by default, opt-in preflight validation during `plan`, and deprecated resources removed. Anyone quoting "v4 is current" is behind.
- AzAPI as the companion provider for brand-new API versions and properties AzureRM doesn't yet support.

**Red flags:**
- Local state, committed to Git.
- `terraform state rm` and hand-editing JSON as a routine fix.
- One state file for the whole estate.

**Interviewer / AZ-305 scenario follow-up:** *A pipeline crashed mid-apply and now every run says the state is locked. What do you do?*

**Answer:** First, confirm nothing is actually running (check the pipeline and the blob's lease status). Then release the lock with `terraform force-unlock <lock-id>`, or break the blob lease. Then run a **plan** before any apply: the crashed run may have created resources that aren't in state, which you'd bring in with `import` blocks. Never force-unlock while another run might still be applying.

**Interviewer / AZ-305 scenario follow-up:** *Why not just use Bicep and avoid state entirely?*

**Answer:** It's a legitimate choice, and AetherCorp uses Bicep for some platform pieces. Terraform's state buys you an accurate **plan** including deletions, a multi-cloud and multi-provider workflow (Entra ID, GitHub, Datadog in the same codebase), and a large module ecosystem. Bicep buys you no state to protect and day-zero Azure support. The full comparison is in [Chapter 6](#az-iac); the honest interview answer is "it depends on team skills and scope", followed by the specific reason for your context.

---

### Q14. What does ARM what-if do, and what are its limits?

**Short answer:** `what-if` asks Azure Resource Manager to **predict the changes** a Bicep or ARM deployment would make (create, modify, delete in Complete mode, no change, ignore) without making them. It's the Bicep equivalent of `terraform plan`. Its limits: it can be **noisy** (reporting changes that won't really happen), it can't fully predict nested deployments whose values are only known at deploy time, and it doesn't evaluate everything Policy will do.

**Full answer:**

After the month-5 drift clean-up, every AetherCorp Bicep pipeline got a mandatory what-if stage: the pipeline posts the result to the pull request, and a human approves before deploy.

```bash
# Shape only.
az deployment group what-if \
  --resource-group rg-tms-network-prod \
  --template-file main.bicep \
  --parameters prod.bicepparam \
  --result-format FullResourcePayloads \
  --exclude-change-types NoChange Ignore
```

What the change types mean:

| Change type | Meaning |
|---|---|
| `Create` | Resource doesn't exist and will be created. |
| `Modify` | Resource exists; properties will change (listed). |
| `Delete` | Only in **Complete** mode or with deployment stacks: resource exists but isn't in the template. |
| `NoChange` | Resource exists and matches. |
| `Ignore` | Resource exists but isn't in the template (Incremental mode), or is out of what-if's reach. |
| `Deploy` | Resource will be redeployed but what-if can't tell whether properties change. |

The limits you should name:

- **Noise**: some resource providers return properties differently from how they were sent (defaults, read-only fields, casing), so what-if shows a `Modify` that's harmless. Teams learn which ones to ignore, which is risky; the noise has been reduced over the years but not eliminated.
- **Runtime values**: if a nested module's parameter depends on a `reference()` that's only known during deployment, what-if may not be able to evaluate it.
- **Short-circuit**: what-if has limits on how many nested levels it evaluates fully.
- **Policy**: what-if shows template changes; it doesn't simulate every `modify` or `append` that Policy would apply, nor guarantee a `deny` won't block you.

```mermaid
sequenceDiagram
  participant PR as Pull request
  participant PL as Pipeline
  participant ARM as Azure Resource Manager
  participant RV as Reviewer
  PR->>PL: change to main.bicep
  PL->>ARM: what-if with prod parameters
  ARM-->>PL: predicted Create, Modify and Delete list
  PL-->>PR: post summary as a comment
  RV->>PR: approve after reading the deletes
  PL->>ARM: deployment create
```

**What great candidates add:**
- A pipeline gate that **fails** if what-if shows any `Delete` on protected resource types unless a label is applied.
- Deployment stacks have their own what-if-like preview behaviour for `actionOnUnmanage`; check current tooling support.
- Terraform's equivalent is `plan`, which is state-driven and generally more precise about deletions.

**Red flags:**
- "What-if guarantees the deployment will succeed."
- Never having seen a noisy what-if.
- Running what-if but not reviewing it ("it's green").

**Interviewer / AZ-305 scenario follow-up:** *What-if shows a Modify on every VNet in the estate, but nobody changed them. Do you deploy?*

**Answer:** Not blind. Read the property diff. If it's a known noisy property (a default being returned, an ordering change in an array), you can accept it, and maybe set the property explicitly in the template so the diff disappears. If it's a real change, find out why: perhaps someone changed the VNets in the portal (drift), and deploying would revert it, which might be right or might break something. Unexplained diffs on networking are where outages come from.

**Interviewer / AZ-305 scenario follow-up:** *How do you get the equivalent of `terraform plan` showing deletions for Bicep?*

**Answer:** Use a **deployment stack** with `actionOnUnmanage` set to delete (carefully, and preview first), or use Complete mode at resource-group scope with what-if. Stacks are the modern answer because they track managed resources and can also apply deny settings. Complete mode is blunt: everything in the group not in the template goes.

---

## Access and protection

### Q15. Explain Azure RBAC: role definitions, assignments, scopes and the built-in roles you'd use.

**Short answer:** An **assignment** = a **security principal** (user, group, service principal, managed identity) + a **role definition** (a set of allowed actions, optionally data actions) + a **scope**. Permissions are **additive** and inherit down. The core built-ins are **Owner, Contributor, Reader, User Access Administrator** and **Role Based Access Control Administrator**, plus service-specific data roles. Assign to **groups**, at the narrowest scope that works, and use PIM for anything privileged.

**Full answer:**

In the Wild West subscription, 37 people had Owner. That's how a month-1 cleanup deleted a production resource group: the person wasn't malicious, they just had the power and a wrong assumption.

The model:

| Piece | Example |
|---|---|
| **Principal** | The Entra group `grp-tms-developers` |
| **Role definition** | Contributor: `actions: *`, `notActions: Microsoft.Authorization/*/Write, .../Delete` (so no role assignment changes) |
| **Scope** | `/subscriptions/<tms-dev>/resourceGroups/rg-tms-app-dev` |

AetherCorp's baseline after month 1:

| Who | Role | Scope |
|---|---|---|
| Platform pipeline identity | Owner (needed to assign roles during vending) or Contributor + RBAC Administrator with conditions | Landing-zones management group |
| `grp-tms-developers` | Contributor | TMS dev subscription |
| `grp-tms-developers` | Reader | TMS prod subscription |
| `grp-tms-oncall` | Contributor, **eligible through PIM** for 8 hours | TMS prod subscription |
| App's managed identity | Storage Blob Data Contributor | The documents storage account only |
| Auditors | Reader | Intermediate root management group |

Things to say about the mechanism:

- **Control plane vs data plane**: `actions` govern ARM operations; `dataActions` govern data access (reading blobs, Key Vault secrets in RBAC mode). Contributor can manage a storage account but can't read blobs with Entra auth.
- **Additive and inherited**: a Reader at the management group plus Contributor at a resource group equals Contributor in that group.
- **Deny assignments** block actions even if a role allows them; you can't create them directly, but deployment stacks create them for you.
- **Conditions** (ABAC) can narrow assignments, for example letting an identity assign only specific roles (the Role Based Access Control Administrator role with a condition is the safer alternative to giving pipelines User Access Administrator).
- Key Vault: with control-plane API version 2026-02-01 or later, new vaults default to **Azure RBAC** rather than access policies.

**What great candidates add:**
- **Privileged Identity Management** for just-in-time elevation, with approval and audit; standing Owner should be near zero.
- **Custom roles** only when built-ins don't fit, kept minimal and assignable at known scopes.
- There's a limit on role assignments per subscription; at scale, assign to groups. Check current limits.
- Identity depth (Conditional Access, PIM design, workload identities) is covered in the [Security and Identity track](#sec-story).

**Red flags:**
- Assigning roles to individual users at scale.
- Giving the deployment pipeline Owner on the tenant root.
- "Contributor can't delete things." (It can; it just can't change access.)

**Interviewer / AZ-305 scenario follow-up:** *A team needs to create role assignments for their own app identities, but you don't want them to be able to give themselves Owner. How?*

**Answer:** Assign **Role Based Access Control Administrator** at their scope with a **condition** restricting which role definitions they can assign (for example only Storage Blob Data Reader and Key Vault Secrets User) and, optionally, to which principal types. That's least privilege for delegation; User Access Administrator would let them assign anything, including Owner.

**Interviewer / AZ-305 scenario follow-up:** *Why prefer managed identities over service principals with secrets?*

**Answer:** No secret to store, rotate or leak: Azure issues tokens to the resource itself. A user-assigned managed identity can be shared by several resources and survives their recreation. For pipelines outside Azure, the equivalent is **workload identity federation** (OIDC), covered in Tier 2, Q40. The goal in both cases is the same: no long-lived credentials.

---

### Q16. What are resource locks, and when would you use CanNotDelete vs ReadOnly? How do they compare with deployment stacks?

**Short answer:** A lock stops **control-plane** delete (`CanNotDelete`) or delete and update (`ReadOnly`) operations at a scope, for everyone including Owners, until someone with `Microsoft.Authorization/locks/*` removes it. Use `CanNotDelete` widely on long-lived resources. Use `ReadOnly` rarely, because it blocks operations you don't think of as writes. **Deployment stacks** with deny settings are the more precise, IaC-native alternative.

**Full answer:**

After month 1's deleted resource group, AetherCorp's first quick fix was `CanNotDelete` locks on every production data and network resource group. It took ten minutes and closed the most dangerous hole while Ishwar built the proper guardrails.

| Lock | Blocks | Common surprise |
|---|---|---|
| `CanNotDelete` | Deleting the resource or anything beneath the scope | Deleting a resource group with a locked resource fails partway; cleanup scripts need to handle it |
| `ReadOnly` | Deletes **and** updates (any PUT, PATCH, and some POSTs) | Storage `listKeys` is a POST and is blocked, so the portal and tools that use keys fail; scaling an App Service plan fails; adding a VM to a backup policy can fail |

How locks work: they're enforced by **ARM**, so they apply to the **control plane only**. A `ReadOnly` lock on a storage account doesn't stop someone with data-plane access deleting blobs. That's the point interviewers are fishing for.

Locks vs deployment stacks:

| | Resource lock | Deployment stack with deny settings |
|---|---|---|
| Created by | Anyone with lock permissions, often by hand | The IaC deployment itself |
| Granularity | Delete, or delete and update | `denyDelete` or `denyWriteAndDelete`, with **excluded principals** (for example the pipeline identity) and **excluded actions** |
| Who it applies to | Everyone, including the pipeline, unless removed | Everyone except excluded principals |
| Lifecycle | Separate from the resources | Tied to the stack; `actionOnUnmanage` can detach or delete resources removed from the template |
| Status | Long-standing | GA since May 2024, and the recommended replacement for Blueprints' locking |

```bicep
// Shape only.
resource dataLock 'Microsoft.Authorization/locks@2020-05-01' = {
  name: 'lock-no-delete'
  properties: {
    level: 'CanNotDelete'
    notes: 'Production data. Raise a change to remove.'
  }
}
```

```bash
# Shape only: deploy the data resource group as a stack that denies deletes,
# except for the platform pipeline identity.
az stack group create --name stack-tms-data-prod \
  --resource-group rg-tms-data-prod \
  --template-file data.bicep --parameters prod.bicepparam \
  --deny-settings-mode denyDelete \
  --deny-settings-excluded-principals "<pipeline-object-id>" \
  --action-on-unmanage detachAll
```

**What great candidates add:**
- Azure Blueprints, which many estates used for locks, is being retired: no new assignments since 31 October 2026, and the API switches off on **31 January 2027**, when remaining blueprint locks are removed. The migration path is Template Specs plus deployment stacks.
- Locks are inherited from parent scopes.
- Locks don't replace soft delete or backup: they stop accidental deletes through ARM, not data loss in the data plane.

**Red flags:**
- `ReadOnly` locks on everything in production.
- "Locks stop people deleting blobs."
- Not knowing who can remove a lock.

**Interviewer / AZ-305 scenario follow-up:** *After you added a ReadOnly lock to a storage account, the app team's deploy pipeline fails with an authorisation error even though they're Contributors. Why?*

**Answer:** The pipeline probably calls `listKeys` (a POST that ARM treats as a write) to get a connection string, or updates a property, and `ReadOnly` blocks both, regardless of role. Fix the design rather than the lock: switch the app to Entra ID auth with a managed identity (no keys), and use `CanNotDelete` instead of `ReadOnly`. Use a stack's `denyWriteAndDelete` with the pipeline excluded if you really need to block writes from humans.

**Interviewer / AZ-305 scenario follow-up:** *Your organisation still has Blueprint assignments with locks. What's your migration plan?*

**Answer:** Inventory the assignments and their artefacts. Export the artefacts into Bicep (Template Specs for versioned artefacts if you need them). Recreate the policy and RBAC parts as normal Policy and role assignments at the right management groups. Recreate the locking intent as **deployment stacks** with deny settings. Then unassign the blueprints before the final date, because after 31 January 2027 the locks simply disappear. Check the current phase dates in the retirement FAQ. More in [Chapter 2](#az-governance-policy).

---

## Resilience foundations

### Q17. What are availability zones, and what's the difference between zonal and zone-redundant deployments?

**Short answer:** Availability zones are **physically separate groups of datacentres within a region**, each with independent power, cooling and networking. A **zonal** resource is pinned to one zone you choose (for example a VM in zone 1); a **zone-redundant** resource is spread across zones by the platform (for example a ZRS storage account, a zone-redundant Standard Load Balancer frontend, or zone-redundant App Service). For high availability within a region, spread zonal instances across zones or use zone-redundant services.

**Full answer:**

In month 6, a cooling problem took out one datacentre in a region AetherCorp used. The TMS front end was fine, because it ran on a zone-redundant App Service plan. The reporting service wasn't, because its two VMs were both in zone 1. That's the zonal vs zone-redundant lesson in one incident.

```mermaid
flowchart TB
  LB["Load Balancer Standard - zone-redundant frontend"]
  subgraph REGION["UK South region"]
    subgraph Z1["Zone 1"]
      V1["vm-report-01"]
    end
    subgraph Z2["Zone 2"]
      V2["vm-report-02"]
    end
    subgraph Z3["Zone 3"]
      V3["vm-report-03"]
    end
    SQL["Azure SQL zone-redundant"]
  end
  LB --> V1
  LB --> V2
  LB --> V3
  V1 --> SQL
  V2 --> SQL
  V3 --> SQL
```

| Term | Who picks the zone | Example |
|---|---|---|
| **Zonal** | You | VM, managed disk, NAT Gateway (Standard), public IP pinned to zone 2 |
| **Zone-redundant** | The platform spreads it | ZRS storage, zone-redundant SQL Database, Load Balancer frontend with zone-redundant IP, Application Gateway v2 across zones |
| **Non-zonal / regional** | Neither; no zone guarantee | Older SKUs and services without zone support |

What to say about the mechanics:

- **Logical zones are per subscription.** Zone "1" in your subscription isn't necessarily the same physical zone as zone "1" in another subscription. If two subscriptions must align (for latency or to *avoid* sharing a zone), check the zone mapping through the API.
- **Inter-zone latency** is low but not zero; chatty synchronous protocols notice it.
- **Inter-zone data transfer is free** since May 2024, for both private and public IPs. That removed an old reason to keep everything in one zone.
- Not every region has zones, and not every service or SKU supports them. Check current regional support before you promise.

**What great candidates add:**
- Zones protect against datacentre failure, **not region failure**. That's a separate design (Tier 2, Q31 and Q32, and [Chapter 7](#az-bcdr)).
- Zone-redundancy has to be end to end: zone-redundant front end, zone-spread compute, zone-redundant data *and* zone-resilient egress (a single zonal NAT Gateway is a single-zone dependency).
- The [Services track's zones vs regions section](#services-scale/h-availability-zones-vs-regions) is the workload-level view.

**Red flags:**
- "Availability zones are different regions."
- Deploying two VMs "for HA" in the same zone.
- Assuming zone "1" means the same building across subscriptions.

**Interviewer / AZ-305 scenario follow-up:** *Requirement: "the solution must remain available if a datacentre fails, with the lowest cost". Availability set or availability zones?*

**Answer:** **Availability zones.** An availability set spreads VMs across fault and update domains (racks and maintenance groups) **within one datacentre**, so it doesn't survive a datacentre failure. Zones do, usually for the same VM cost. Sets are for regions without zones or for legacy constraints. Tier 2, Q30 goes deeper.

**Interviewer / AZ-305 scenario follow-up:** *Your app is zone-redundant, but a single zone failure still caused an outage. Where would you look?*

**Answer:** For a hidden zonal dependency: a zonal NAT Gateway or public IP for egress, a single-instance NVA or jump box, a zonal Redis or database replica, a self-hosted DNS VM in one zone, or a build agent the app calls at runtime. Draw the request path and the egress path, and label every component's zone. Chaos experiments (Azure Chaos Studio can simulate zone-down scenarios; check current capabilities) find these before an incident does.

---

### Q18. What are Azure regions and region pairs, and how do they affect your DR design?

**Short answer:** A **region** is a set of datacentres in a geography with low-latency networking between them. Many regions are **paired** with another in the same geography (UK South with UK West, North Europe with West Europe). Pairs matter because **GRS storage replicates to the pair**, platform updates are rolled out to paired regions **one at a time**, and Microsoft prioritises recovering one region in each pair in a broad outage. Some newer regions **have no pair**, so check before you assume.

**Full answer:**

Jitendra asked in week 3: "If a region goes down, where do we go?" AetherCorp has UK customers who want UK data residency and EU customers who want EU residency, so the answer had to respect geography.

| Primary | Pair | AetherCorp use |
|---|---|---|
| UK South | UK West | UK workloads; GZRS replicates to UK West |
| West Europe | North Europe | EU workloads; data stays in the EU |

What pairs give you, and what they don't:

- **Data residency**: pairs are in the same geography (with a few historical exceptions; check the current list). GRS data stays in that geography.
- **GRS target is fixed**: you can't choose where standard GRS replicates; it's the pair. If you need a different secondary, use object replication or app-level replication.
- **Sequential updates**: planned platform updates aren't rolled out to both regions of a pair at the same time, reducing the chance a bad update takes out both.
- **Recovery priority** in a broad outage.
- **Capacity isn't reserved.** In a real regional disaster, everyone who uses that pair fails over at once. If the DR region's capacity matters, consider **capacity reservations** (a cost) or a warm standby that's already running. Check current offerings.
- **Pairs don't fail over for you.** Your app, data and DNS failover are your design.

UK West is smaller than UK South, with fewer services and SKUs and, at the time of writing, no availability zones (check current status). AetherCorp had to check that every service in the TMS design existed in UK West before choosing it as the DR region, and the Application Gateway SKU and two database features needed adjusting.

```mermaid
flowchart LR
  subgraph UK["United Kingdom geography"]
    UKS["UK South - primary with zones"]
    UKW["UK West - paired secondary"]
  end
  subgraph EU["Europe geography"]
    WEU["West Europe - EU primary"]
    NEU["North Europe - paired secondary"]
  end
  UKS -.->|"GZRS async replication"| UKW
  WEU -.->|"GZRS async replication"| NEU
  AFD["Azure Front Door"]
  AFD --> UKS
  AFD --> WEU
```

**What great candidates add:**
- Choosing a region is a mix of residency, latency to users, service availability, zones, pair and price. Prices differ by region.
- Non-paired regions are fine for DR if you design replication yourself (Azure SQL geo-replication and Cosmos DB let you pick any region), but GRS-based designs need a pair.
- The workload-level DR ladder (backup and restore, pilot light, warm standby, active-active) is in [System Design: the DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof).

**Red flags:**
- "Azure fails over to the paired region automatically."
- Choosing a DR region without checking service and SKU availability there.
- Ignoring data residency when picking a secondary.

**Interviewer / AZ-305 scenario follow-up:** *A new customer requires data to stay in a region that has no pair. How do you provide geo-redundancy?*

**Answer:** Within the region, use **zones** (ZRS, zone-redundant databases) for high availability. For a second copy outside the region but within the required geography, use services that let you **choose** the secondary: Azure SQL active geo-replication or failover groups, Cosmos DB multi-region, storage **object replication** to an account in an allowed region, or Azure Site Recovery to a chosen region. If residency forbids any other region, the honest answer is that region-level DR isn't possible without breaching it; offer zones plus off-region *backups* where allowed, and document the residual risk for the business to accept.

**Interviewer / AZ-305 scenario follow-up:** *Why might you deliberately not use the paired region as your DR region?*

**Answer:** Capacity and service availability (UK West is smaller), latency to users, cost, or wanting a region with zones. And correlated risk: in a large incident, many customers fail over into the same pair at once. You'd use app-level replication to your chosen region instead of GRS. The trade-off is losing the pair's sequential-update and recovery-priority benefits, so you should say that out loud.

---

## Rapid-fire round

Answer each in one breath. If you can't, go back to the question.

| Question | One-breath answer |
|---|---|
| Do tags inherit? | No. Use a `modify` policy and Cost Management tag inheritance. |
| How many IPs does Azure reserve per subnet? | Five. |
| Is peering transitive? | No. Route through a hub firewall or NVA, or use Virtual WAN or AVNM. |
| NSG rule order? | Lowest priority number first; first match wins. |
| What's an ASG? | A named group of NICs used in NSG rules. |
| Does GRS lose data on failover? | It can; replication is asynchronous. |
| Which storage tier is offline? | Archive. |
| Where's Bicep's state? | Azure itself; there's no state file. |
| How is Terraform state locked on Azure? | A blob lease on the state blob. |
| Can Contributor assign roles? | No. |
| Do locks protect blobs from deletion? | No; locks are control plane only. |
| Zones vs pairs? | Zones are inside a region; pairs are two regions in a geography. |
| What's the current AzureRM major? | 5.x, GA in July 2026. |
| When do Blueprints switch off? | 31 January 2027. |
| What happened to default outbound access? | New VNets have private subnets by default since 31 March 2026. |

## Where to go next

- [Tier 2](#az-interview-tier2): private endpoints, the split-horizon DNS trap, Policy effects, load balancing, composite SLAs, NAT, forced tunnelling, ExpressRoute and OIDC pipelines.
- [Tier 3](#az-interview-tier3): AZ-305 whiteboard scenarios.
- [AZ-305 decision cheat sheet](#az-cheatsheet).
- Chapters: [hierarchy and landing zones](#az-hierarchy-alz), [Policy and stacks](#az-governance-policy), [hub-and-spoke](#az-hub-spoke), [IaC](#az-iac), [BCDR](#az-bcdr).

## Sources

- Microsoft Learn, Cloud Adoption Framework and Azure Landing Zones: https://learn.microsoft.com/azure/cloud-adoption-framework/ready/landing-zone/
- Azure Landing Zones accelerators and what's new: https://azure.github.io/Azure-Landing-Zones/
- Management groups: https://learn.microsoft.com/azure/governance/management-groups/overview
- Azure RBAC: https://learn.microsoft.com/azure/role-based-access-control/overview
- Resource locks: https://learn.microsoft.com/azure/azure-resource-manager/management/lock-resources
- Deployment stacks: https://learn.microsoft.com/azure/azure-resource-manager/bicep/deployment-stacks
- Blueprints retirement FAQ: https://learn.microsoft.com/azure/governance/blueprints/blueprint-retirement-faq
- Virtual network planning and default outbound access: https://learn.microsoft.com/azure/virtual-network/ and https://learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access
- Storage redundancy: https://learn.microsoft.com/azure/storage/common/storage-redundancy
- Blob access tiers: https://learn.microsoft.com/azure/storage/blobs/access-tiers-overview
- Managed disks: https://learn.microsoft.com/azure/virtual-machines/disks-types
- Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs and the AzureRM 5.0 announcement: https://www.hashicorp.com/blog/terraform-azurerm-provider-50-now-generally-available
- Availability zones and region pairs: https://learn.microsoft.com/azure/reliability/
- Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
