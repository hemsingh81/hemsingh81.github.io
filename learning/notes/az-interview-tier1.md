---
title: Interview bank · Tier 1, hierarchy, networking, storage and IaC basics
track: Azure Infrastructure
date: 2026-12-02
summary: Eighteen basic questions on the Azure resource hierarchy, VNets, NSGs, peering, storage redundancy, Bicep, Terraform state, RBAC, locks, zones and regions. Each has a short answer, a full AetherCorp answer, red flags and AZ-305 scenario follow-ups.
---

There's a torch in the kitchen drawer, for the night when the lights go out. Everybody knows where it is. Its batteries are in the toy car.

After these 18 questions, you can look at a setting in Azure and say what it really protects, and where it stops. Try to answer each one before you read on.

## Learning objectives

After reading this page, you'll be able to:

- Describe the Azure hierarchy and what's inherited
- Plan subscriptions, resource groups and tags
- Explain VNets, subnets, security rules and peering
- Choose storage, disk and redundancy options
- Explain Bicep, Terraform state, RBAC, locks and zones

## In short

This is part 1 of the Azure Infrastructure interview bank: **Q1–Q18, the foundations** (the basics). Almost every cloud architect interview and the AZ-305 exam start with these questions:

- From where do policy and RBAC (role-based access control) inherit?
- Why would you want more than one subscription?
- How do you choose the size of a VNet (virtual network)?
- What does an NSG (network security group) really filter?
- Why is peering (a direct link between two VNets) not transitive? Transitive means traffic can pass through to a third network.
- Which storage redundancy (extra copies) survives a region outage?
- What is Terraform state for?

Every answer uses **AetherCorp**. It makes software for logistics and manufacturing. "TMS" (transport management system) means its main product, ShipTrack. You joined it as principal Azure architect.

At first it had one subscription and no rules:

- In week 1, Amit's storage account was open to the internet.
- By month 2, the VNets had no free IP addresses.
- In month 1, an Owner deleted a production resource group.
- Seema got a bill with a data-transfer line that nobody could explain. In month 7, that line was **£180K** too high.

> **Aha!** Tier 1 questions are not "easy" questions. They are *basic* questions that you must get right. Suppose you say "tags are inherited from the resource group" or "peering is transitive through the hub". The interviewer then trusts all your later answers less.

## How to use this bank

### How answers are scored

At this level, interviewers do not only check that you can repeat a definition.

"Peering connects two networks," says the candidate.

"And the third one behind them?" asks Ritu.

"No. It stops at the second."

"You should say that before I ask."

They listen for five things. Ritu's question is the third row:

| What they score | What it sounds like when you get it right |
|---|---|
| **Scope awareness** | You always say *where* something applies (its scope): management group, subscription, resource group or resource. |
| **Mechanism** | You can explain how it works inside. You know what Azure Resource Manager, the SDN (software-defined networking) layer or the storage stamp (a storage cluster) does. |
| **Boundaries** | You name the limit or the trap before they ask. Examples: peering is not transitive, five IPs are reserved, archive tier data must be rehydrated (brought back) first. |
| **Failure thinking** | You say what breaks, how you would notice it and how you would recover. |
| **Code and guardrails** | You can repeat it with Bicep or Terraform. You enforce it with Policy, not with a wiki page. A guardrail is a rule that stops mistakes. |

### The answer framework

Use the same five steps for almost every question. For example, take a delete lock on a storage account. It stops the control plane, but not somebody who deletes a single file inside. That's steps 2 and 3:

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

Keep the [AZ-305 architecture decision cheat sheet](#az-cheatsheet) open beside this page. It has "If the requirement says X" tables. To read the story behind every answer, start with [the AetherCorp story](#az-story).

> **Try this yourself:** cover the full answer and read only the question. Answer aloud and use a timer. Aim for 30 seconds on the short answer and 3 minutes on the full one. Then answer the scenario follow-ups. A real interview sounds like that.

> **AZ-305 exam tip:** the exam rarely asks "what is X?". It asks "a company needs Y with limit Z; what should you recommend?". Read every question on this page as a requirement. Practise naming the limit that makes the wrong answer impossible.

---

## The resource hierarchy and governance scopes

How far down does it reach? For example, a rule for all landing zones also reaches a subscription that somebody creates next year. A tag on a resource group doesn't even reach the VM inside it.

### Q1. Describe the Azure resource hierarchy. How does inheritance work for RBAC, Policy and tags?

> **The idea:** Azure resources sit in a tree. Access and rules set high in the tree apply to everything below, but tags don't copy down by themselves.

**Short answer:** The order, from top to bottom, is:

Microsoft Entra tenant → root management group → management groups (up to six levels below the root) → subscriptions → resource groups → resources.

**RBAC role assignments and Azure Policy assignments inherit downwards** to every child scope. **Tags do not inherit** by default. You use a Policy with the `modify` effect (it changes a resource) to copy them down.

**Full answer:**

In week 1 at AetherCorp, you drew the hierarchy on the whiteboard for Sandeep, the CIO (head of IT). He asked "why did Amit's storage account go public?". The honest answer was: "There was only one scope, and everyone had Owner on it."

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

You can assign things at four scopes: **management group, subscription, resource group and resource**. Azure Resource Manager (ARM) is the one control plane (management layer) in front of all of them. Requests can come from the portal, the CLI, Bicep or Terraform. The same engine checks permissions and policy for every request.

How inheritance really works:

| Thing | Inherits down? | What that means at AetherCorp |
|---|---|---|
| **RBAC role assignment** | Yes, it adds up | A Reader on the `Corp` management group can read every resource in every Corp subscription. You cannot remove an inherited permission lower down. You can only add more. |
| **Azure Policy assignment** | Yes | You put a `deny` for public storage on the `Landing zones` management group. It applies to every subscription vended (created) under it, also ones created next year. |
| **Deny assignment** | Yes | Deployment stacks create it (and Blueprints, which is being retired). You do not create it by hand. It overrides role assignments. |
| **Resource lock** | Yes | A `CanNotDelete` lock on a resource group protects every resource in it. |
| **Tags** | **No** | A `costCentre` tag on the resource group is *not* on the VM (virtual machine) inside it. Cost reports grouped by resource tag show the VM as untagged. |
| **Budgets** | Scoped, not inherited | A budget on a subscription measures spending in that subscription. |

A strong answer connects inheritance to design:

- Put guardrails as **high** in the tree as they are true.
- Put permissions as **low** as the job allows.

> **Watch out!** People often say "tags are inherited from the resource group". They are not. Use a built-in policy such as "Inherit a tag from the resource group if missing" (effect `modify`). Also run a remediation task (a job that fixes existing resources). Check the current built-in names in the docs.

**What great candidates add:**
- ARM is the control plane, and RBAC and Policy govern the **control plane**. The data plane (the actual data) is different. To read a blob (a file) or query SQL, you need data-plane roles such as Storage Blob Data Reader, or the service's own sign-in.
- There is exactly **one root management group per tenant**. Never put workloads or broad roles directly on it. ALZ (Azure Landing Zone) creates an intermediate (middle) root below it.
- Moving a subscription to another management group changes its inherited policies and roles **at once**. That is why such moves are controlled.

**Red flags:**
- "Tags inherit."
- "You can deny a permission at a lower scope with RBAC." (You cannot with role assignments. RBAC only adds permissions.)
- Giving Owner at the tenant root "for convenience".

**Interviewer / AZ-305 scenario follow-up:** *Finance wants a cost centre tag on every resource. Today, 14,000 resources have no tags. What do you do?*

**Answer:** There are two parts.

For new resources, work at the landing-zone management group:

- Assign a `modify` policy that copies `costCentre` from the resource group (or from the subscription).
- Assign a `deny` policy that requires the tag on resource groups. Start with `audit` (report only).

For the 14,000 existing resources:

- Run a **remediation task** for the `modify` assignment.
- The task uses the assignment's managed identity (an identity that Azure manages for you). It needs Tag Contributor (or Contributor) at that scope.

Then, separately, turn on tag inheritance in Cost Management for cost allocation (deciding who pays). Cost reports then include resource group and subscription tags. This works even for resources that cannot hold tags. To learn *why* you need a tagging standard, read [tagging and cost allocation](#ea-finops/h-tagging-and-cost-allocation-walls-first-sticky-notes-second). This answer is about *how*.

**Interviewer / AZ-305 scenario follow-up:** *A developer has Contributor on a resource group. They still get "403" (access denied) when reading blobs in the portal. Why?*

**Answer:** Contributor is a **control-plane** role. The portal tries to read blobs with the user's Entra identity (the data plane). That needs **Storage Blob Data Reader** or Contributor for blob data.

Some accounts still allow shared keys (one password for the whole account). Then the portal may use the account key instead, and Contributor *can* list that key. This is one reason why AetherCorp blocks shared-key access with a policy. The interviewer is testing control plane versus data plane.

---

### Q2. What are management groups for, and how would you design the management-group tree for an enterprise?

> **The idea:** Management groups let you apply one rule to many subscriptions at once. Shape them around different rules, not the company chart.

**Short answer:** Management groups let you apply Policy, RBAC and budgets to **many subscriptions at once**. Design the tree around **differences in rules, not the company org chart**:

- an intermediate root;
- a Platform branch (Management, Connectivity, Identity, and now Security);
- a Landing zones branch (Corp and Online);
- Sandbox and Decommissioned.

Keep the tree shallow (few levels).

**Full answer:**

In week 2, AetherCorp's first idea was a tree like the org chart: `Logistics`, `Manufacturing`, `Finance`, `HR`. Manoj, the cloud platform lead, asked the right question: "Do Logistics and Manufacturing need *different policies*?" They did not.

Both build internal apps with private connections. Both need the same network rules. Only the *budget owner* is different. You show that with a tag and a subscription, not a management group.

So the tree follows the **Azure Landing Zone (ALZ)** reference design:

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
| Intermediate root | Things true for *everything* | Allowed regions UK South, UK West, West Europe, North Europe. Send diagnostic settings (logs) to Log Analytics. |
| Platform / Connectivity | The hub (central network), firewall, DNS, ExpressRoute (private link to Azure) | Only the network team's pipeline can write here |
| Platform / Security | Sentinel and security tools in their own Security subscription | Added to ALZ as an optional part, announced in July 2025 |
| Landing zones / Corp | Private apps, peered to the hub | Deny public IPs. Deny public network access on PaaS (managed services). |
| Landing zones / Online | Internet-facing apps | Public endpoints only behind Front Door or Application Gateway with WAF (web application firewall) |
| Sandbox | Experiments, no connection to the hub | Budget limits, no peering, automatic expiry |
| Decommissioned | Subscriptions being closed | Deny all new deployments |

The design rules:

- **Use no more than three or four levels in practice.** The platform allows six below the root. Check the current limits.
- Add a branch only where policy or RBAC really differs.
- Never make a management group for a team. Teams change at every reorganisation. Governance (the rules) should not.

> **AZ-305 exam tip:** a question may say "apply a policy to all current *and future* subscriptions". The answer is an assignment on a management group. An assignment on a subscription misses the next subscription.

The Enterprise Architecture track's [governance chapter](#ea-governance) explains the *why*: who decides and how exceptions are approved. [Chapter 1](#az-hierarchy-alz) explains the *how*.

**What great candidates add:**
- The platform branch now has an optional **Security** management group. Existing estates can add it when they are ready.
- **Corp vs Online** is about network exposure (private or public), not business unit.
- The tree is deployed as code with the ALZ accelerators (ready-made templates). The Bicep and Terraform accelerators now both use Azure Verified Modules by default. The older ALZ-Bicep (Classic) is deprecated (no longer recommended).

**Red flags:**
- One management group per department, environment and region. You get a 40-node tree with only three policies.
- Making `prod` and `dev` top-level management groups under the root, then copying every policy into both.
- Assigning policies at the tenant root group.

**Interviewer / AZ-305 scenario follow-up:** *Production and dev need different policies. Should they have separate management groups?*

**Answer:** Usually not. ALZ advises to separate environments by **subscription**, inside the same landing-zone management group. Most guardrails are the same in dev and prod: no public storage, diagnostics on, allowed regions.

Sometimes dev really is different, for example it allows cheaper SKUs (product sizes). Then use policy parameters, or an assignment on the dev subscriptions only. Add a management group only if many policies differ. Even then, expect to regret the duplicate work.

**Interviewer / AZ-305 scenario follow-up:** *A new subscription appears directly under the tenant root, with none of your policies. How did that happen, and how do you stop it?*

**Answer:** New subscriptions go into the **default management group**. This is the tenant root unless you change it.

- In the hierarchy settings, set the default management group to a locked-down one, for example `Sandbox` or a `Quarantine` group.
- Require permission to create management groups.
- Create subscriptions only through a pipeline that puts them in the right group. That is [subscription vending](#az-hierarchy-alz).

---

### Q3. Why is a subscription called a "unit of scale" and a "unit of management"? When do you create a new one?

> **The idea:** A subscription draws a line around money, access and limits. Create a new one when you need a separate line.

**Short answer:** A subscription is three boundaries:

- a **billing boundary**;
- an **access and policy boundary**;
- a **quota boundary** (a limit on how much you can use).

Many limits are per subscription: vCPU quotas, role assignments and some resource counts. So you create one subscription per **workload and environment**. It is the unit you create, budget and scale. Do not push everything into one.

**Full answer:**

AetherCorp's first subscription held production, dev, the data platform, three experiments and Amit's demo. Three things went wrong. A subscription boundary would have stopped them:

1. **Blast radius** (how far damage spreads). An Owner on "the subscription" was also an Owner on production.
2. **Cost.** Seema could not tell which team caused the data-transfer line. Everything was on one invoice line, and many tags were missing.
3. **Quota.** In month 2, a data team load test used all the vCPU quota in the region. The production scale set (a group of VMs) could not add VMs during a customer import.

Azure counts limits against a subscription. So, in the landing-zone model:

| Boundary | What the subscription gives you |
|---|---|
| **Billing** | One invoice section. One budget per subscription. Clear showback (showing each team its cost) without complex tagging. |
| **Identity and access** | RBAC at subscription scope. Owners of dev are not Owners of prod. |
| **Policy** | Gets the guardrails of its management group. Can also have its own. |
| **Quota and limits** | Quotas per subscription and per region for vCPUs, public IPs and more. One heavy team cannot take another team's share. |
| **Network** | Each landing zone gets its own spoke VNet (a network linked to the hub). Its address range comes from IPAM (IP address management). |

AetherCorp's rule is **one subscription per workload per environment**, for example `sub-tms-prod` and `sub-tms-dev`. Manoj's pipeline creates each one. It already has the spoke, budget, diagnostic settings and RBAC groups.

It is called the "unit of scale" for this reason. When you need more capacity or isolation, you create another subscription. You do not struggle with the limits of one.

```bash
# Shape only: subscription vending through an alias, then move under a management group.
az account alias create --name "sub-tms-prod" \
  --billing-scope "/providers/Microsoft.Billing/billingAccounts/<acct>/enrollmentAccounts/<ea>" \
  --display-name "sub-tms-prod" --workload "Production"
az account management-group subscription add --name "mg-corp" --subscription "<new-sub-id>"
```

> **Watch out!** Do not go to the other extreme: one subscription per microservice (small service). Every subscription needs a spoke, role assignments, a budget and a policy compliance view. You must keep all of these tidy. Create subscriptions for workloads, not for every code repository.

**What great candidates add:**
- Specific limits are per subscription, and many can be raised. A strong candidate says "check the current limits page" and does not quote a number from memory.
- Vending (creating subscriptions on request) is a **product**. A pull request gives the workload name, owner, cost centre, environment and IP size. The result is a ready landing zone. [Chapter 1](#az-hierarchy-alz) covers it.
- AzureRM 5.0 no longer registers resource providers automatically. So the vending pipeline should register the providers that the landing zone needs.

**Red flags:**
- "One subscription, separated by resource groups and naming rules."
- Using subscriptions to separate *teams*, not workloads and environments.
- Not mentioning billing or quotas.

**Interviewer / AZ-305 scenario follow-up:** *A team asks for a new subscription for a two-day hackathon (coding event). Do you create one?*

**Answer:** Yes, but in the **Sandbox** management group, with these controls:

- no hub peering;
- a fixed budget, with an action group that alerts at 80% and 100%;
- a policy that limits SKUs;
- an `expiresOn` tag, which a scheduled job uses to cancel it.

Sandboxes are cheap to create and cheap to delete. If the hackathon goes into a Corp subscription, experiments can end up holding production data.

**Interviewer / AZ-305 scenario follow-up:** *Your scale set cannot add VMs. The error says you have hit a quota. What can you do?*

**Answer:**

- **Short term:** ask for a higher quota for that VM family and region. You can raise many vCPU quotas in the Quotas screen or with a support request.
- **Medium term:** check whether another team in the same subscription is using the quota. This is a sign of bad design. Split them.
- **Longer term:** add alerts on quota usage. Think about whether another VM family or region is acceptable.

In an interview, mention quota alerts. It shows that you have done this in real life, not only read about it.

---

"I only wanted to delete a test VM," says an engineer.

"And the group was called shared," says Manoj. "What else was in it?"

"The name didn't say."

"No. It didn't tell us, either. That's what we have to repair."

### Q4. What is a resource group for? What should and shouldn't share a resource group?

> **The idea:** A resource group holds things that live and die together. Group by shared lifecycle, not by resource type.

**Short answer:** A resource group is a **container for lifecycle and access**. Put things together if you deploy, manage and delete them together. The group has a location for its metadata (data about it), but its resources can be in any region.

Do not group by resource type ("all-storage-rg"). Group by part of the workload and lifecycle.

**Full answer:**

In month 1, an Owner at AetherCorp deleted `rg-shared` to clean up a test VM. `rg-shared` also held the production SQL server, the Key Vault and the app's storage account. Anything without an owner had gone into "shared". Because of this incident, Chapter 2 has its guardrails.

To decide what shares a resource group, ask:

| Question | If yes |
|---|---|
| Are they created and deleted together? | Same resource group. |
| Do the same people manage them? | Same resource group (RBAC at RG scope is easy). |
| Does one live longer than the other? | Separate them. Networking and data usually live longer than app compute (the servers). |
| Do several workloads share it? | It belongs to the platform team, in a platform subscription. |

The production subscription of AetherCorp's Transport Management System (TMS) looks like this:

| Resource group | Contents | Lifecycle |
|---|---|---|
| `rg-tms-network-prod` | Spoke VNet, subnets, NSGs, route tables, private endpoints | Changes rarely. The platform pipeline owns it. |
| `rg-tms-data-prod` | Azure SQL, storage accounts | Lives a long time. Has a `CanNotDelete` lock. |
| `rg-tms-app-prod` | App Service plan, web apps, Container Apps | Deployed again often |
| `rg-tms-monitor-prod` | Workload alerts, action groups, workbooks | Changes with the app |

How it works:

- The **location** of a resource group is where its metadata is stored. If that region is down, you might not be able to *manage* the group's resources. This is true even if they work fine elsewhere. Put the group in the same region as its main resources.
- Deleting a resource group deletes **everything in it**, in dependency order. Most resources have no "undo". Some have soft delete (you can restore them for a time).
- You can **move** most resources between resource groups and subscriptions, but not all. A move changes the resource ID. Anything that used the old ID breaks. Check the move-support table before you promise.

**What great candidates add:**
- A resource group is a good **deployment scope** for Bicep (`targetScope = 'resourceGroup'`). It also fits a deployment stack with `denyDelete`.
- Tags on the resource group are not copied down (see Q1).
- Keep data and network apart from compute. Then you can lock the long-lived parts and still deploy apps.

**Red flags:**
- "One resource group per resource type."
- "One resource group per subscription, to keep it simple."
- Not saying that deleting a resource group also deletes everything inside it.

**Interviewer / AZ-305 scenario follow-up:** *How do you stop someone deleting the production data resource group, but still let developers deploy app changes?*

**Answer:** Use layers of protection.

1. **RBAC.** Developers get Contributor (or a custom role) on `rg-tms-app-prod` only. Only the pipeline identity writes to the data group.
2. **Lock or stack.** Put a `CanNotDelete` lock on the data resource group. Better, deploy it as a **deployment stack** with `denySettings.mode` set to `denyDelete`. This creates a deny assignment. Even Owners cannot bypass it, unless they are in the excluded principals (identities).
3. **Recovery.** Turn on soft delete and backup on the data services. Then you can undo a mistake.

Q16 and [Chapter 2](#az-governance-policy) compare locks and stacks.

**Interviewer / AZ-305 scenario follow-up:** *Can a VM in UK West live in a resource group whose location is UK South?*

**Answer:** Yes. The location of the resource group only says where its metadata is stored. It is still good practice to use the same region.

If the metadata region fails, you may not be able to manage (update or scale through ARM) the resources. They may be running fine in UK West. For DR (disaster recovery), put the second region's resources in a resource group in that second region.

---

### Q5. How do you design a tagging strategy, and how do you enforce it?

> **The idea:** A tag is useful only if someone reads it and every resource has it. Policy does the enforcing, because people forget.

**Short answer:**

- Keep a **small** set of required tags that someone really uses: cost centre, owner, environment, workload, data classification.
- Define the allowed values.
- **Enforce them with Azure Policy** (`deny` or `modify`).
- Copy them down from resource groups and subscriptions.
- Turn on tag inheritance in Cost Management.

A tag that nobody reads is just noise.

**Full answer:**

Seema's first question about the bill in week 1 was "whose is it?" Half of AetherCorp's resources had no tags. The other half had `Owner`, `owner`, `OWNER` and `owner-email`, all with different values.

The standard that AetherCorp agreed:

| Tag | Example | Who consumes it | Enforced how |
|---|---|---|---|
| `costCentre` | `CC-4410` | Finance showback | Required on resource groups (`deny`), inherited to resources (`modify`) |
| `workload` | `tms` | Cost and ops dashboards | Set by the vending pipeline on the subscription |
| `environment` | `prod`, `dev`, `test` | Policy parameters, alert routing | Allowed values only |
| `owner` | a team alias, not a person | On-call routing | Required on resource groups |
| `dataClassification` | `confidential` | Security reviews | Required on data resource groups |

AetherCorp enforces it in layers:

1. **Vending** adds `workload`, `costCentre` and `environment` to the subscription.
2. **Policy `deny`** blocks resource groups without the required tags. (A deny on *resources* breaks too many deployments that send no tags. So enforce on the group, then copy down.)
3. **Policy `modify`** copies tags from the resource group or subscription to resources. A remediation task fixes the existing resources.
4. **Cost Management tag inheritance** adds subscription and resource group tags to cost records. This works even for resources that cannot have tags.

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

> **Aha!** Tags are for **reports and automation**, not for security. Anyone with write access can change a tag. Never base access decisions or firewall rules only on tags. Use management groups, subscriptions and RBAC as boundaries.

**What great candidates add:**
- Tag names ignore upper and lower case, but **values do not** (they are case-sensitive). That is why allowed-value lists matter.
- Each resource has a maximum number of tags, and some resource types do not support tags. Check current limits.
- [The EA FinOps chapter](#ea-finops) explains *why* (showback, chargeback, unit economics). FinOps means managing cloud cost as a team. This answer explains *how* to enforce it.

**Red flags:**
- Twenty required tags.
- Enforcing tags with a wiki page and a monthly spreadsheet.
- Putting secrets or personal data in tags. Tags appear in cost exports and activity logs.

**Interviewer / AZ-305 scenario follow-up:** *You added a `deny` policy for missing tags. The next morning, the AKS (Kubernetes service) team's deployments fail. Why?*

**Answer:** Some services create **managed resources for you**, for example the AKS node resource group. Those requests do not carry your tags. A `deny` on all resources blocks them.

The fix:

- Deny at **resource-group** scope.
- Exclude known managed resource groups, or use an exemption (an approved exception).
- Use `modify` to add tags instead of blocking.

Always start a tagging policy as `audit`. Read the compliance results. Then change it to `deny`.

**Interviewer / AZ-305 scenario follow-up:** *Finance wants to charge back shared hub costs, like the firewall, to each workload. Can tags do that?*

**Answer:** Not directly, because the firewall has only one tag value. You split shared costs in one of two ways:

- **cost allocation rules** in Cost Management (by a fixed percentage, or in proportion to each subscription's spending or usage);
- your own model, built from the cost data.

Tags tell you who owns a resource. Allocation rules decide who pays for a shared one.

---

## Networking foundations

An address range looks like a harmless box in a form. For example, the portal has already written `10.0.0.0/16` into it. The trouble starts when two networks want to talk.

### Q6. How do you plan a VNet and its subnets? What CIDR mistakes do you see most often?

> **The idea:** An address range is very hard to change later. Plan for growth and for no overlaps before you create anything.

**Short answer:** Start with an **IP plan for the whole company**:

- one block per region, and one for on-premises, with no overlaps;
- one range per landing zone, big enough to grow;
- subnets sized for the service inside them (some need their own subnet with a minimum size).

Azure reserves **five addresses in every subnet**. The usual mistakes are overlapping with on-premises, tiny VNets that cannot grow, and subnets sized only for today's number of VMs.

**Full answer:**

Month 2 at AetherCorp brought an IP crisis. Ritu, the network engineer, still talks about it. Every team had created `10.0.0.0/16`, because it is the portal default.

Then the Leeds datacentre connected over VPN. Leeds also used `10.0.0.0/16`. You cannot route or peer overlapping ranges.

So half of the systems could not talk to on-premises at all.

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

Rules of thumb you would say aloud:

- **Azure reserves five addresses in every subnet:** the network address, the first three host addresses (the default gateway and Azure DNS mapping) and the broadcast address. A `/29` gives you only three usable addresses.
- **Some subnets have fixed names and minimum sizes:**
  - `GatewaySubnet`: `/27` or larger is recommended;
  - `AzureFirewallSubnet`: `/26`;
  - `AzureBastionSubnet` (secure VM login): `/26` or larger.

  Some services also need their own subnet: DNS Private Resolver endpoints (`/28` to `/24`), App Service VNet integration, Application Gateway and others. Check current minimums, because they change.
- **You can extend the VNet address space later**, also on peered VNets (with a peering sync). It is still easier to give a sensible range at the start.
- **Plan for private endpoints** (private IPs that connect to Azure services). Each one uses an IP. A busy spoke can have dozens.

> **Watch out!** Since 31 March 2026, new VNets use **private subnets** by default. These have no default outbound internet access. A VM in a new subnet cannot reach the internet until you give it a clear way out (egress). Use NAT Gateway, load balancer outbound rules, a public IP or a firewall route. People who learned Azure before then are often surprised.

**What great candidates add:**
- Azure Virtual Network Manager has **IP address management**. It gives out and tracks address pools. A spreadsheet works for 10 spokes but not for 200. Check that it is available now.
- Leaving room for IPv6 later, to run IPv4 and IPv6 together (dual-stack).
- AKS and other container platforms change the maths completely: overlay networking (pods get their own addresses) versus pods taking VNet IPs. The [Kubernetes and AKS track](#k8s-story) covers this.

**Red flags:**
- Every VNet `10.0.0.0/16`.
- Not knowing about the five reserved addresses.
- Making the firewall or gateway subnet only just big enough. Later, an SKU upgrade needs more space.

**Interviewer / AZ-305 scenario follow-up:** *A spoke's application subnet is full. What can you do without downtime?*

**Answer:** You cannot resize a subnet if the change would remove addresses that are in use. But you can usually:

1. **Add address space** to the VNet.
2. **Create a new subnet.**
3. Move new instances there, with a rolling change (a few at a time). A scale set or App Service integration can point to the new subnet.

If the VNet is peered, add the space and sync the peering. Longer term, make the IPAM range bigger for that landing zone. Then the next one starts larger.

**Interviewer / AZ-305 scenario follow-up:** *Why does the Leeds overlap matter if you use Private Link everywhere?*

**Answer:** Because traffic still has to be **routed** (sent to the right place). On-premises clients reach private endpoints at addresses in your spoke range, over ExpressRoute or VPN. If that range overlaps with a range in Leeds, routers send the packets to the wrong place.

Private Link removes public access. You still need a clean address plan with no overlaps.

Sometimes you cannot avoid overlap, for example after buying another company. Then you have two options. Both add complexity:

- NAT (address translation) on the gateway or an NVA (network virtual appliance);
- offering services through a Private Link *service* from a separate address space.

---

"I have three VMs, so a `/29` is enough," says the candidate. "It has eight addresses."

"Azure keeps five of them," says Ritu.

"Exactly three. Perfect!"

"Until Monday, when you need a fourth."

### Q7. What's the difference between an NSG and an ASG? How are NSG rules evaluated?

> **The idea:** An NSG decides which traffic passes. An ASG is only a name for a group of network cards that those rules can use.

**Short answer:**

- A **Network Security Group (NSG)** is a list of allow and deny rules at L3/L4 (IP address and port). It is stateful (it remembers connections). You attach it to a subnet or a NIC (network card).
- An **Application Security Group (ASG)** does not filter anything. It is a **label for a set of NICs**. You use it as the source or destination in NSG rules. So a rule says "web to api on 443", not a list of IP addresses.

Azure checks rules by priority, lowest number first. The first rule that matches wins.

**Full answer:**

Ritu first checked AetherCorp's NSGs. The TMS subnet had 61 rules. Most of them were single IP addresses of VMs that no longer existed. Every time a VM was added, someone had to edit an NSG by hand.

How NSGs work inside:

- The Azure control plane sends the rules to the **virtual switch of the host** (the SDN layer). The host is the physical server that runs your VM.
- The host filters packets before they reach the VM.
- The NSG is **stateful**. If it allows a connection, it also allows the reply automatically.

Order of checks:

| Direction | Order |
|---|---|
| **Inbound** | Subnet NSG first, then NIC NSG. Both must allow. |
| **Outbound** | NIC NSG first, then subnet NSG. Both must allow. |
| **Within one NSG** | Priority 100 to 4096, lowest number first. The first match wins. |
| **Defaults** | Inbound: allow VNet-to-VNet, allow from Azure Load Balancer, deny everything else. Outbound: allow to VNet and internet. You can override defaults but not delete them. |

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

With ASGs, the TMS rules dropped to six. For example:

- allow `asg-web` from the Application Gateway subnet on 443;
- allow `asg-web` to `asg-api` on 443;
- allow `asg-api` to the SQL private endpoint on 1433;
- deny the rest.

New VMs join the ASG when they are created, because the scale set model includes the ASG. The rules do not change.

Rules can also use **service tags**. These are names for groups of Azure IP addresses that Microsoft keeps up to date. Examples: `AzureLoadBalancer`, `Storage.UKSouth`, `AzureFrontDoor.Backend` and `VirtualNetwork`.

**What great candidates add:**
- Limits of ASGs: all NICs in one ASG must be in the **same VNet**. The source and destination ASGs of a rule must also be in the same VNet. Check the current limits.
- NSGs are not a firewall. They do no FQDN (domain name) filtering, no TLS inspection (reading encrypted traffic) and no IDPS (attack detection). Azure Firewall does these (Tier 2, Q35).
- NSG **flow logs** (traffic records), and the newer VNet flow logs, give proof and help with troubleshooting. Check which one is current for new deployments.
- Private endpoints ignore NSGs, unless the subnet setting `privateEndpointNetworkPolicies` turns NSG rules on for them.

**Red flags:**
- "ASGs are like NSGs for applications."
- Thinking that NSG rules run in the order you created them.
- A "deny all" rule at priority 100, with allow rules at 200 and above (they never run).

**Interviewer / AZ-305 scenario follow-up:** *Traffic from the web tier to the API tier is dropped, but both NSGs look right. How do you find the problem?*

**Answer:**

1. Use **IP flow verify** in Network Watcher. It shows which rule matched for a given 5-tuple (source, destination, both ports and protocol).
2. Look at **effective security rules** on the NIC. These are the subnet and NIC rules together.
3. Check **both** NSGs. An allow on the subnet NSG is useless if the NIC NSG denies.
4. Check effective routes. A UDR (user-defined route) may send the traffic to the firewall, and the firewall may drop it.
5. Use flow logs to see what really happened over time.

**Interviewer / AZ-305 scenario follow-up:** *Should you put NSGs on subnets or NICs?*

**Answer:** On subnets, by default. One NSG per subnet is easier to understand and to enforce with Policy. The policy says "every subnet must have an NSG". Make exceptions for subnets that do not support one, such as `GatewaySubnet`.

Use NSGs on NICs only for rare exceptions for one VM. Having both is the most common reason for "the rule looks right but traffic is blocked".

---

### Q8. How does VNet peering work, and what does "non-transitive" mean in practice?

> **The idea:** Peering connects exactly two networks. It doesn't pass traffic on to a third unless something in the middle forwards it.

**Short answer:** Peering connects two VNets over Microsoft's own network. It has low latency (delay) and uses private IPs. It works in one region (local) or across regions (global).

It is **non-transitive**. Say Spoke A peers with the Hub, and the Hub peers with Spoke B. A cannot reach B through the Hub. It works only if something in the Hub **routes** the traffic (Azure Firewall or an NVA, with UDRs), or if you use Virtual WAN.

**Full answer:**

In month 2, AetherCorp's TMS team peered their spoke to the hub. The analytics team did the same. Then TMS called the analytics API and got timeouts. "But we're both connected to the hub!" Peering does not work like a network switch that you plug into.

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
| Allow virtual network access | The two VNets can talk to each other | On, both sides |
| Allow forwarded traffic | Accept traffic that did not start in the peer VNet (for example, traffic sent on by the hub firewall) | On, on the spoke side |
| Allow gateway transit | The hub lets peered VNets use its VPN or ExpressRoute gateway | On, hub side |
| Use remote gateways | The spoke uses the hub's gateway to reach on-premises | On, spoke side |

To connect spoke to spoke, AetherCorp added two things:

- a **route table** on each spoke: `10.100.0.0/16 → next hop: virtual appliance (the firewall's private IP)`;
- firewall network rules that allow TMS to Analytics on 443.

Now traffic goes spoke → hub firewall → spoke. The firewall inspects and logs it.

How it works:

- Peering is **two links**, one created from each side. If only one side exists, its status is `Initiated`, not `Connected`.
- **You cannot peer VNets with overlapping address spaces.**
- You pay for data going in and out over peering. Global peering costs more. Check current prices. This is one item in Seema's £180K bill (see [Chapter 8](#az-cost)).
- Peering does not share **DNS**. Linking a Private DNS zone to the hub does not give it to the spokes. This is the most common Tier 2 trap (Q20).

**What great candidates add:**
- Other ways to get transitive traffic:
  - a hub firewall or NVA with UDRs;
  - **Virtual WAN**, where hubs are transitive by design;
  - Azure Virtual Network Manager **connectivity configurations**: mesh (all connect to all), or hub-and-spoke where spokes in a group connect directly.
- A VPN or ExpressRoute gateway in the hub *does* let spokes reach on-premises, through "use remote gateways". That is gateway transit, not transitive peering in general.
- Each VNet has a maximum number of peerings. Check current limits when you add many spokes.

**Red flags:**
- "The hub connects everything."
- Turning on "use remote gateways" on both sides.
- Not knowing that peering is two separate resources.

**Interviewer / AZ-305 scenario follow-up:** *Direct peering between spokes is cheaper. Why would you still send spoke-to-spoke traffic through the firewall?*

**Answer:** For inspection, logging and segmentation (keeping parts apart).

- Through the firewall, every connection between workloads needs a clear rule. It also appears in firewall logs. Auditors want this for PCI-like (card payment) rules or customer contracts.
- Direct spoke peering (or an AVNM mesh) is faster and cheaper, but nothing inspects the traffic. AVNM is Azure Virtual Network Manager.

AetherCorp sends production spokes through the firewall. It allows a direct mesh only between the environments of one workload. This is a trade-off between security and cost, and you should say so.

**Interviewer / AZ-305 scenario follow-up:** *The peering between the hub and a spoke shows "Disconnected". What happened?*

**Answer:** Usually someone deleted or recreated one side. For example, an IaC (infrastructure as code) run replaced the peering on the hub VNet. Or the other VNet's address space changed and nobody synced the peering.

Delete and recreate the missing side, or sync the peering after address changes. To prevent it, manage both sides in the same pipeline, or with AVNM.

---

## Storage foundations

Three copies sound safe, until you ask where they are. For example, `Standard_LRS` keeps three copies of a shipment document, all in one datacentre.

### Q9. Which storage account types and redundancy options are there, and how do you choose?

> **The idea:** Redundancy means extra copies. Start with the failure you must survive, then choose where the copies need to be.

**Short answer:** Use **general-purpose v2** for almost everything. Use the **Premium** account types (block blob, file shares, page blobs) when you need low and steady latency.

Choose redundancy by the failure you must survive:

- **LRS:** one datacentre;
- **ZRS:** a zone;
- **GRS/RA-GRS:** a region, with delayed (asynchronous) copying;
- **GZRS/RA-GZRS:** a zone *and* a region.

Add read access to the second region (`RA-`) only if your app can really read from it.

**Full answer:**

In week 1, Amit's storage account was `Standard_LRS` with public blob access on. Everyone noticed the public access. The LRS was a second, quieter problem. The account held customer shipment documents, with no copy outside one datacentre.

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

Details that interviewers ask about:

- **Geo-replication (copying to another region) is asynchronous.** So there is an RPO (how much recent data you may lose). Microsoft states a typical delay, but does not guarantee it for standard geo-replication. The **geo priority replication** option offers a block blob RPO of 15 minutes or less. Check that it is available now, and its SLA terms.
- **`RA-` means you can read the second endpoint** (`<account>-secondary.blob.core.windows.net`) at any time, not only after failover. The read SLA for RA-* is 99.99%. But you must write your app to use it.
- **Failover** (switching to the second region) can be started by you, planned or unplanned. After an unplanned failover, the account is LRS in the new main region. It stays so until you turn geo-redundancy on again.
- **Not every combination is supported.** Azure Files does not support RA-GRS or RA-GZRS. The archive tier does not support ZRS, GZRS or RA-GZRS.

AetherCorp's choices:

- Shipment documents moved to a new `Standard_GZRS` account. It has public network access turned off and a private endpoint. Amit helped write the policy that now blocks the old setup.
- Build files (artefacts) went to `Standard_LRS`, because you can build them again.

**What great candidates add:**
- Redundancy is not backup. If a blob is deleted or encrypted, every copy is too. You still need soft delete, versioning, point-in-time restore or immutability (data that cannot be changed). See Tier 2, Q31.
- Data transfer between zones is free since May 2024, so ZRS has no zone-transfer cost. Geo-replication costs more, for capacity and for copying.
- The [System Design storage redundancy summary](#sd-multi-region/h-storage-redundancy-at-a-glance) shows the same table from the workload's view.

**Red flags:**
- "GRS means zero data loss."
- Choosing RA-GRS "for performance" when no app reads the second region.
- Not knowing that LRS means one datacentre, not one region.

**Interviewer / AZ-305 scenario follow-up:** *The requirement says "data must stay available if one datacentre fails, and must stay in the UK South region for residency". Which redundancy?* (Residency means where the data is allowed to be.)

**Answer:** **ZRS**. It survives the loss of a zone (datacentre) and keeps all copies in UK South. GRS or GZRS would copy to UK West.

That is still in the UK, so it might be acceptable. But the requirement names the region, and geo options would break it. Read the limit carefully. It is the whole point of the question.

**Interviewer / AZ-305 scenario follow-up:** *Can you change an LRS account to GZRS later?*

**Answer:** Usually yes. Changing to geo-redundancy is a simple setting change. Changing to zone redundancy is different.

It needs a **conversion**, which you start yourself or ask support to do. It is not instant. Some account types and features do not allow it.

Plan for it to take time. Check the current conversion table, and do not promise "one click".

---

### Q10. Explain blob access tiers and lifecycle management.

> **The idea:** Data you rarely read can be stored more cheaply, but reading it costs more. Lifecycle rules move it for you.

**Short answer:** A blob can be **Hot, Cool, Cold or Archive** (access tiers).

- Each step down makes storage cheaper and access more expensive.
- Cool, Cold and Archive have **minimum retention periods**. If you delete early, you still pay.
- **Archive is offline.** You must rehydrate a blob (bring it back online) before you read it. This can take hours.

Lifecycle management policies move blobs between tiers, or delete them, automatically. They use age or last access time.

**Full answer:**

AetherCorp keeps every proof-of-delivery scan for seven years, for contract and audit reasons. In the early days, all 40 TB was in Hot. That did not cause the £180K bill, but Seema noticed it while checking.

| Tier | Online? | Best for | Minimum retention (check current docs) |
|---|---|---|---|
| **Hot** | Yes | Active data, read often | None |
| **Cool** | Yes | Data used rarely, kept at least a month | 30 days |
| **Cold** | Yes | Data used very rarely, kept at least a quarter (3 months) | 90 days |
| **Archive** | **No**, rehydrate first | Data kept for legal rules, almost never read | 180 days |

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

The lifecycle rule that AetherCorp deployed:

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

Traps to mention:

- **Archive and redundancy:** archive does not support ZRS, GZRS or RA-GZRS. If your account is GZRS, the move to archive will not work as you expect. Keep archive data in an LRS, GRS or RA-GRS account. Check the current support table.
- **Rehydration** has standard and high priority. Standard can take many hours. If the business needs a document "within the hour", do not use Archive.
- **Early deletion:** if you move a blob out of Cool, Cold or Archive too early, you pay as if it had stayed the minimum time.
- **Access tracking** lets rules use the last-access time, not the last-change time. This fits the rule "move it down if nobody has read it".

**What great candidates add:**
- You set a tier on each blob. The account also has a *default* access tier (Hot or Cool).
- Small blobs can cost more in Cool or Archive than in Hot, because of charges per operation and for metadata. Check before you move millions of tiny files.
- [System Design: a lifecycle rule](#sd-data-pipelines/h-a-lifecycle-rule) shows the workload view with an example.

**Red flags:**
- "Archive is just a cheaper hot tier."
- Not mentioning rehydration time or early-deletion charges.
- Moving everything to Archive on day 1.

**Interviewer / AZ-305 scenario follow-up:** *Auditors need any document from the last seven years within four hours. Nobody may change the documents. What do you design?*

**Answer:**

- Keep documents in Hot or Cool for the first year, then in **Cold**, not Archive. Standard rehydration from Archive may not reliably finish within four hours. High priority might, for small files, but it is a risk and a cost. Check current targets.
- Add an **immutability policy** on the container (time-based retention, version-level immutability). Then nobody can change or delete documents for seven years.
- Add soft delete and a `CanNotDelete` lock on the account.

This meets both needs: the data is available, and it is WORM (write once, read many).

**Interviewer / AZ-305 scenario follow-up:** *You started moving data to Cool. Why did the storage bill go up the next month?*

**Answer:** Probably **access and early-deletion costs**.

- An app may still read those blobs often. Cool charges more for reads and transactions, and this can be more than the storage saving.
- Or a process changed or deleted blobs before 30 days.

Check the cost by meter (billing item). Turn on last-access tracking. Choose tiers by how often data is read, not by age.

---

"Archive is the cheapest," says Seema. "Why isn't everything there?"

"Because it's asleep," says the candidate. "Waking it can take many hours."

"And the auditor waits?"

"For four hours. Not longer."

### Q11. What are managed disks, and how do you choose between disk types?

> **The idea:** A managed disk is a virtual hard disk that Azure looks after. The disk and the VM size both limit the speed.

**Short answer:** Managed disks are block storage (virtual hard disks) for VMs. Azure manages them, so you do not manage storage accounts for them.

The types are **Standard HDD**, **Standard SSD**, **Premium SSD**, **Premium SSD v2** and **Ultra Disk**. Choose by three needs:

- IOPS (read and write operations per second);
- throughput (data per second) and latency (delay);
- whether you need a zone-redundant disk.

Remember that the **VM size also limits** disk performance.

**Full answer:**

In month 7, Seema's cost review found two disk problems in AetherCorp's old setup:

- Dozens of **orphaned disks** (disks with no VM). The VMs were deleted, but disks are separate resources and you keep paying.
- A reporting VM with a **Premium SSD**. The small VM size limited its performance anyway.

| Disk type | Typical use | Notes (check current limits and regions) |
|---|---|---|
| **Standard HDD** | Backups, dev, data used rarely | Cheapest. Latency varies. |
| **Standard SSD** | Web servers, light production | Steady latency at low IOPS |
| **Premium SSD** | Production databases and apps | Bigger disk tier gives more performance. Can burst (go faster for a short time). |
| **Premium SSD v2** | Databases that need tuned performance | You set IOPS and throughput apart from size. Some features and regions are limited. |
| **Ultra Disk** | The most demanding databases | Latency under a millisecond. You can change performance. More restrictions. |

How it works:

- **Performance has two limits:** the disk's limit and the **VM size's** limit (uncached and cached disk limits). Say the disk can do 5,000 IOPS, but the VM allows 3,200. You get 3,200.
- **Redundancy:** managed disks are LRS by default. **ZRS disks** exist for Standard SSD and Premium SSD. After a zone failure, you can attach such a disk to a VM in another zone. Check which types and regions support ZRS.
- **Snapshots and images** are separate resources with their own cost. Incremental snapshots (only the changes) are cheaper.
- **Encryption at rest** (of stored data) is on by default with platform keys. To use your own keys (customer-managed), you need a disk encryption set and Key Vault.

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
- Orphaned disks: find unattached disks with an Azure Resource Graph query (a search over all resources) or with Advisor. Add a policy or scheduled job to flag them. AetherCorp's savings paid for a quarter of the firewall.
- Shared disks exist for clustered workloads (several VMs together), with some limits.
- Ephemeral OS disks (temporary, on the host) suit stateless scale sets. Reimaging is faster and there is no disk cost. But nothing survives deallocation (stopping and releasing the VM).

**Red flags:**
- Choosing Premium SSD for everything "because it is production".
- Not knowing that the VM size limits disk performance.
- "Deleting the VM deletes the disk." (Only if you set the delete option.)

**Interviewer / AZ-305 scenario follow-up:** *A SQL Server VM needs 20,000 IOPS on a 512 GB data disk. A Premium SSD of that size cannot give it. What can you do?*

**Answer:** Three options:

- **Premium SSD v2**, where you set IOPS apart from size;
- **Ultra Disk**;
- striping (joining) several Premium SSDs with Storage Spaces.

Then check that the **VM size** supports that many uncached IOPS. If not, the choice is wasted.

Then think again. Could Azure SQL Managed Instance or SQL Database do the job, with no disks to manage? An architect asks this second question.

**Interviewer / AZ-305 scenario follow-up:** *How do you stop orphaned disks from piling up?*

**Answer:**

- In your IaC, set the disk **delete option** to delete it with the VM.
- Every week, run a Resource Graph query for disks with no `managedBy` value.
- Tag disks with an owner.
- Let FinOps review the list.

Some teams add a policy that audits unattached disks. Automatic deletion is risky, because someone may have detached a disk on purpose. So flag first, wait a grace period, then delete.

---

## Infrastructure as code foundations

Somebody changes a setting in the portal at night, and it helps. The code never hears about it. For example, the next pipeline run may put the old value back, politely and without a question.

### Q12. What is Bicep, and how does it relate to ARM templates? Walk through a basic module.

> **The idea:** Bicep is a simpler way to write what Azure Resource Manager deploys. Azure itself keeps the record of what exists.

**Short answer:** Bicep is a **language made only for Azure deployments**. It compiles (converts) to ARM JSON. It deploys through Azure Resource Manager like any template. So it has **no state file**: Azure itself is the record. It gives you:

- modules (reusable parts) and types;
- parameter files (`.bicepparam`);
- loops and conditions;
- support for new resource types and API versions from day one.

**Full answer:**

In month 5, AetherCorp had "click-ops drift". People changed things by clicking in the portal, and nobody could rebuild the TMS spoke from zero. Manoj chose Bicep for platform resources. The team used only Azure and did not want to manage state.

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

A small module with parameters. It creates a spoke storage account with no public access:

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

- **Deployment scopes** (the level you deploy to): `resourceGroup` (default), `subscription`, `managementGroup` and `tenant`. You set it with `targetScope`.
- **Incremental mode** is the default. It creates or updates the resources in the template. It leaves other resources alone. So deploying again does not remove drift (unplanned changes). Deployment stacks with `actionOnUnmanage` solve that (see Tier 2).
- **Modules** compile into nested deployments (deployments inside a deployment). You can get them from a registry. **Azure Verified Modules (AVM)** are the official, tested modules for both Bicep and Terraform.
- **User-defined types** (GA, generally available, since v0.21) give types to complex parameters. `.bicepparam` files replace JSON parameter files.

**What great candidates add:**
- With no state, the state cannot break. But there is also no record of *what Bicep created*. If you remove a resource from the template, it stays in Azure, unless you use a deployment stack.
- Run Bicep's linter and `bicep build` in CI (the automatic build pipeline). They find errors before deployment.
- New Azure features work in Bicep on day one, because Bicep uses the ARM API directly.

**Red flags:**
- "Bicep has a state file like Terraform."
- Using Complete mode on a resource group to "clean up". It deletes everything that is not in the template.
- Writing fixed API versions everywhere without checking the current ones, or never updating them.

**Interviewer / AZ-305 scenario follow-up:** *Someone changed the storage firewall in the portal. Your next Bicep deployment succeeded. Is the drift fixed?*

**Answer:** Only for the properties your template **declares**. Incremental mode sets declared properties back to the template values. So if `publicNetworkAccess` is in the template, it is reset. Properties not in the template stay as they are, for example a network rule added by hand.

- To find drift, run `what-if` (a preview of changes) on a schedule.
- To prevent it, use RBAC (only the pipeline can write) and Policy (deny risky settings).

**Interviewer / AZ-305 scenario follow-up:** *Today, when would you choose an ARM JSON template over Bicep?*

**Answer:** Almost never for writing new code. There are two good reasons:

- A tool or marketplace offer accepts only ARM JSON. Even then, write in Bicep and run `bicep build`.
- You have a large set of existing JSON that you have not converted (decompiled) yet.

Bicep and ARM JSON use the same deployment engine. So you lose no features by writing Bicep.

---
### Q13. What is Terraform state, why does it matter, and how do you store it safely on Azure?

> **The idea:** State is Terraform's memory of what it created. It can hold sensitive details, so protect it and let one run change it at a time.

**Short answer:** State is Terraform's record of **which real resource matches which resource in your code**. It also holds their last known settings. Terraform makes a plan by comparing code, state and reality.

Store state safely:

- in a **remote backend**, an Azure Storage blob container with **blob lease locking** (only one user at a time);
- with versioning and soft delete on;
- with access through Entra ID, not account keys;
- with one state file per component and environment;
- with nobody editing it by hand.

**Full answer:**

In month 5, AetherCorp had the incident that every Terraform team has once. Two engineers ran `terraform apply` on the analytics spoke at the same time from their laptops. Each had a local state file.

The second apply overwrote what the first one had recorded. The next plan then wanted to **recreate** the spoke's subnets. Kiran, the SRE (site reliability) lead, still keeps the screenshot.

What state is for:

- **Mapping**: `azurerm_virtual_network.spoke` in code is `/subscriptions/.../virtualNetworks/vnet-analytics-prod` in Azure.
- **Planning**: Terraform reads the real settings again, compares them with the code and shows the differences.
- **Dependencies and metadata**: what depends on what, so deletes happen in the right order.
- **Performance** at large scale (use with care).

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

The storage account that holds state gets:

- ZRS or GZRS;
- **blob versioning and soft delete**, so you can go back after a broken state;
- a `CanNotDelete` lock;
- a private endpoint, or tight network rules;
- shared-key access turned off;
- Storage Blob Data Contributor for pipeline identities only.

> **Watch out!** State files can hold **secrets** in plain text (generated passwords, connection strings, keys in resource settings). Treat the state container as sensitive data. Keep secrets out of Terraform where you can, with managed identities and Key Vault references.

**What great candidates add:**
- **Split state** to limit damage. Use one state per landing zone and environment, not one for the whole company. A state with 3,000 resources is slow and risky.
- `terraform import` blocks and `moved` blocks let you reorganise code without destroying resources.
- AzureRM **5.0 is GA (July 2026)**. It no longer registers resource providers automatically by default. You can choose preflight checks during `plan`. Old, deprecated resources are removed. If someone says "v4 is current", they are out of date.
- AzAPI is a second provider for brand-new API versions and settings that AzureRM does not support yet.

**Red flags:**
- Local state, saved in Git.
- Running `terraform state rm` and editing the JSON by hand as a normal fix.
- One state file for the whole estate.

**Interviewer / AZ-305 scenario follow-up:** *A pipeline crashed in the middle of an apply. Now every run says the state is locked. What do you do?*

**Answer:**

1. Check that nothing is really running (check the pipeline and the blob's lease status).
2. Release the lock with `terraform force-unlock <lock-id>`, or break the blob lease.
3. Run a **plan** before any apply. The crashed run may have created resources that are not in state. Add them with `import` blocks.

Never force-unlock while another run may still be applying.

**Interviewer / AZ-305 scenario follow-up:** *Why not just use Bicep and have no state at all?*

**Answer:** That is a valid choice. AetherCorp uses Bicep for some platform parts.

Terraform's state gives you:

- an accurate **plan**, including deletions;
- one workflow for many clouds and providers (Entra ID, GitHub, Datadog in the same code);
- many ready-made modules.

Bicep gives you no state to protect, and Azure support from day one. [Chapter 6](#az-iac) has the full comparison. The honest interview answer is "it depends on team skills and scope". Then give the specific reason for your case.

---

### Q14. What does ARM what-if do, and what are its limits?

> **The idea:** What-if previews a deployment before you make it. It's a helpful estimate, not a guarantee.

**Short answer:** `what-if` asks Azure Resource Manager to **predict the changes** of a Bicep or ARM deployment, without making them. The results include create, modify, delete (in Complete mode), no change and ignore. It is like `terraform plan` for Bicep.

Its limits:

- It can be **noisy**: it shows changes that will not really happen.
- It cannot fully predict nested deployments whose values are known only during deployment.
- It does not check everything that Policy will do.

**Full answer:**

In month 5, AetherCorp cleaned up the drift. After that, every Bicep pipeline got a required what-if step. The pipeline posts the result to the pull request. A person approves it before deployment.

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
| `Create` | The resource does not exist and will be created. |
| `Modify` | The resource exists. Some settings will change (they are listed). |
| `Delete` | Only in **Complete** mode or with deployment stacks. The resource exists but is not in the template. |
| `NoChange` | The resource exists and matches. |
| `Ignore` | The resource exists but is not in the template (Incremental mode), or what-if cannot check it. |
| `Deploy` | The resource will be deployed again, but what-if cannot tell if settings change. |

Limits you should mention:

- **Noise:** some resource providers return settings in a different form from what you sent (defaults, read-only fields, upper or lower case). What-if then shows a `Modify` that is harmless. Teams learn which ones to ignore, which is risky. There is less noise than before, but some remains.
- **Runtime values:** a nested module may need a value from `reference()` that is known only during deployment. Then what-if may not be able to work it out.
- **Short-circuit:** there is a limit to how many nested levels what-if checks fully.
- **Policy:** what-if shows changes from the template. It does not simulate every `modify` or `append` from Policy. It also does not promise that a `deny` will not block you.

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
- A pipeline check that **fails** if what-if shows a `Delete` on protected resource types, unless someone adds a label.
- Deployment stacks have their own preview for `actionOnUnmanage`, similar to what-if. Check what the tools support now.
- Terraform has `plan`. It uses state and is usually more exact about deletions.

**Red flags:**
- "What-if guarantees that the deployment will succeed."
- Never having seen a noisy what-if result.
- Running what-if but not reading it ("it's green").

**Interviewer / AZ-305 scenario follow-up:** *What-if shows a Modify on every VNet, but nobody changed them. Do you deploy?*

**Answer:** Not without checking. Read the list of changed settings.

- If it is known noise (a default returned, or a list in a different order), you can accept it. You may set the value in the template, so the difference goes away.
- If it is a real change, find out why. Maybe someone changed the VNets in the portal (drift). Deploying would undo it. That may be right, or it may break something.

Unexplained changes to networking cause outages.

**Interviewer / AZ-305 scenario follow-up:** *With Bicep, how can you see deletions, as `terraform plan` does?*

**Answer:** Two ways:

- Use a **deployment stack** with `actionOnUnmanage` set to delete. Be careful and preview first. This is the modern way, because a stack tracks the resources it manages and can also apply deny settings.
- Use Complete mode at resource group scope, with what-if. Complete mode is rough: it removes everything in the group that is not in the template.

---

"Did you read the what-if?" asks Manoj.

"It's green," says the candidate.

"That's a colour. What did it say?"

## Access and protection

Ask what exactly a lock locks. For example, a storage account can have a `ReadOnly` lock, and somebody with data access can still delete the files inside.

### Q15. Explain Azure RBAC: role definitions, assignments, scopes and the built-in roles you'd use.

> **The idea:** Every access grant answers three questions: who, can do what, and where. Grants add up and pass down the tree.

**Short answer:** An **assignment** has three parts:

- a **security principal** (who): user, group, service principal (app identity) or managed identity;
- a **role definition** (what): a set of allowed actions, and optionally data actions;
- a **scope** (where).

Permissions **add up** and inherit downwards. The main built-in roles are **Owner, Contributor, Reader, User Access Administrator** and **Role Based Access Control Administrator**, plus data roles for each service. Assign roles to **groups**, at the smallest scope that works. Use PIM (Privileged Identity Management) for powerful roles.

**Full answer:**

In the early, uncontrolled subscription, 37 people had Owner. That is how a clean-up in month 1 deleted a production resource group. The person meant no harm. They had the power and a wrong idea.

The parts:

| Piece | Example |
|---|---|
| **Principal** | The Entra group `grp-tms-developers` |
| **Role definition** | Contributor: `actions: *`, `notActions: Microsoft.Authorization/*/Write, .../Delete` (so it cannot change role assignments) |
| **Scope** | `/subscriptions/<tms-dev>/resourceGroups/rg-tms-app-dev` |

AetherCorp's basic setup after month 1:

| Who | Role | Scope |
|---|---|---|
| Platform pipeline identity | Owner (needed to give roles when creating subscriptions), or Contributor + RBAC Administrator with conditions | Landing-zones management group |
| `grp-tms-developers` | Contributor | TMS dev subscription |
| `grp-tms-developers` | Reader | TMS prod subscription |
| `grp-tms-oncall` | Contributor, **eligible through PIM** (switched on when needed) for 8 hours | TMS prod subscription |
| App's managed identity | Storage Blob Data Contributor | The documents storage account only |
| Auditors | Reader | Intermediate root management group |

How it works:

- **Control plane and data plane:** `actions` control management operations in ARM. `dataActions` control access to data (reading blobs, or Key Vault secrets in RBAC mode). Contributor can manage a storage account but cannot read blobs with Entra sign-in.
- **Permissions add up and inherit:** Reader on the management group plus Contributor on a resource group means Contributor in that group.
- **Deny assignments** block actions even if a role allows them. You cannot create them yourself, but deployment stacks create them for you.
- **Conditions** (ABAC, attribute-based access control) can make an assignment narrower. For example, an identity may give only certain roles. The Role Based Access Control Administrator role with a condition is safer than giving pipelines User Access Administrator.
- Key Vault: with control-plane API version 2026-02-01 or later, new vaults use **Azure RBAC** by default, not access policies.

**What great candidates add:**
- **Privileged Identity Management** gives higher access only when needed (just-in-time), with approval and audit. Almost nobody should have Owner all the time.
- **Custom roles** only when built-in roles do not fit. Keep them small and assignable at known scopes.
- Each subscription has a maximum number of role assignments. At large scale, assign to groups. Check current limits.
- The [Security and Identity track](#sec-story) covers identity in more depth (Conditional Access, PIM design, workload identities).

**Red flags:**
- Giving roles to single users when there are many users.
- Giving the deployment pipeline Owner on the tenant root.
- "Contributor cannot delete things." (It can. It just cannot change access.)

**Interviewer / AZ-305 scenario follow-up:** *A team needs to give roles to their own app identities. They must not be able to make themselves Owner. How?*

**Answer:** Give them **Role Based Access Control Administrator** at their scope, with a **condition**. The condition limits which roles they can give, for example only Storage Blob Data Reader and Key Vault Secrets User. It can also limit which types of principal get them.

This is least privilege (only the access needed) for delegation. User Access Administrator would let them give any role, including Owner.

**Interviewer / AZ-305 scenario follow-up:** *Why are managed identities better than service principals with secrets?*

**Answer:** There is no secret to store, change or leak. Azure gives tokens directly to the resource. Several resources can share one user-assigned managed identity, and it stays when you recreate them.

For pipelines outside Azure, use **workload identity federation** (OIDC, a sign-in standard), covered in Tier 2, Q40. The goal is the same: no long-lived passwords or keys.

---

### Q16. What are resource locks, and when would you use CanNotDelete vs ReadOnly? How do they compare with deployment stacks?

> **The idea:** A lock stops delete, or delete and change, even for Owners, until someone removes it. It guards against accidents.

**Short answer:** A lock stops **control-plane** operations at a scope:

- `CanNotDelete` stops delete;
- `ReadOnly` stops delete and update.

It applies to everyone, also Owners, until someone with `Microsoft.Authorization/locks/*` removes it. Use `CanNotDelete` widely on long-lived resources. Use `ReadOnly` rarely, because it blocks things you do not expect to be writes. **Deployment stacks** with deny settings are a more exact option, built into IaC.

**Full answer:**

In month 1, a resource group was deleted. AetherCorp's first quick fix was `CanNotDelete` locks on every production data and network resource group. It took ten minutes and closed the most dangerous gap. Manoj then built the proper guardrails.

| Lock | Blocks | Common surprise |
|---|---|---|
| `CanNotDelete` | Deleting the resource, or anything below the scope | Deleting a resource group with a locked resource fails part way. Clean-up scripts must handle this. |
| `ReadOnly` | Deletes **and** updates (any PUT, PATCH, and some POSTs) | Storage `listKeys` is a POST, so it is blocked. The portal and tools that use keys fail. Scaling an App Service plan fails. Adding a VM to a backup policy can fail. |

How locks work: **ARM** enforces them, so they apply to the **control plane only**. A `ReadOnly` lock on a storage account does not stop someone with data-plane access from deleting blobs. Interviewers want to hear this point.

Locks vs deployment stacks:

| | Resource lock | Deployment stack with deny settings |
|---|---|---|
| Created by | Anyone with lock permissions, often by hand | The IaC deployment itself |
| Detail | Delete, or delete and update | `denyDelete` or `denyWriteAndDelete`, with **excluded principals** (for example the pipeline identity) and **excluded actions** |
| Who it applies to | Everyone, including the pipeline, unless removed | Everyone except excluded principals |
| Lifecycle | Separate from the resources | Part of the stack. `actionOnUnmanage` can detach or delete resources that you removed from the template. |
| Status | Has existed for a long time | GA since May 2024. It is the recommended replacement for Blueprints' locking. |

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
- Azure Blueprints is being retired (closed down). Many estates used it for locks. No new assignments since 31 October 2026. The API switches off on **31 January 2027**, and remaining blueprint locks are then removed. Move to Template Specs (stored templates) plus deployment stacks.
- Child scopes inherit locks from parent scopes.
- Locks do not replace soft delete or backup. They stop accidental deletes through ARM, not data loss in the data plane.

**Red flags:**
- `ReadOnly` locks on everything in production.
- "Locks stop people deleting blobs."
- Not knowing who can remove a lock.

**Interviewer / AZ-305 scenario follow-up:** *You added a ReadOnly lock to a storage account. Now the app team's deploy pipeline fails with a permission error, although they are Contributors. Why?*

**Answer:** The pipeline probably calls `listKeys` to get a connection string, or changes a setting. `listKeys` is a POST, and ARM treats it as a write. `ReadOnly` blocks both, whatever the role is.

Fix the design, not the lock:

- Change the app to Entra ID sign-in with a managed identity (no keys).
- Use `CanNotDelete`, not `ReadOnly`.
- If you really must stop people writing, use a stack's `denyWriteAndDelete` and exclude the pipeline.

**Interviewer / AZ-305 scenario follow-up:** *Your company still has Blueprint assignments with locks. What is your migration plan?*

**Answer:**

1. List the assignments and their artefacts (the parts inside them).
2. Export the artefacts into Bicep. Use Template Specs if you need versions.
3. Recreate the policy and RBAC parts as normal Policy and role assignments on the right management groups.
4. Recreate the locking with **deployment stacks** with deny settings.
5. Unassign the blueprints before the final date. After 31 January 2027 the locks simply disappear.

Check the current phase dates in the retirement FAQ. There is more in [Chapter 2](#az-governance-policy).

---

## Resilience foundations

Two machines sound like a spare. Ask where they stand. For example, two VMs in the same zone lose their cooling together.

### Q17. What are availability zones, and what's the difference between zonal and zone-redundant deployments?

> **The idea:** Zones are separate locations inside one region. You either place a resource in one zone or let Azure spread it across several.

**Short answer:** Availability zones are **separate groups of datacentres inside one region**. Each has its own power, cooling and network.

- A **zonal** resource stays in one zone that you choose, for example a VM in zone 1.
- A **zone-redundant** resource is spread across zones by Azure. Examples: a ZRS storage account, a zone-redundant Standard Load Balancer frontend (entry point), or zone-redundant App Service.

For high availability (staying up) in one region, put zonal instances in different zones, or use zone-redundant services.

**Full answer:**

In month 6, a cooling problem took down one datacentre in a region that AetherCorp used. The TMS front end was fine, because it ran on a zone-redundant App Service plan. The reporting service failed, because both its VMs were in zone 1. This one incident shows the difference between zonal and zone-redundant.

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
| **Zone-redundant** | Azure spreads it | ZRS storage, zone-redundant SQL Database, Load Balancer frontend with zone-redundant IP, Application Gateway v2 across zones |
| **Non-zonal / regional** | Nobody. There is no zone guarantee. | Older SKUs and services without zone support |

How it works:

- **Logical zone numbers belong to each subscription.** Zone "1" in your subscription may be a different physical zone from zone "1" in another. Two subscriptions may need to match (for low delay) or to *not* share a zone. Then check the zone mapping through the API.
- **Delay between zones** is low but not zero. Protocols that send many small messages and wait for each reply will notice it.
- **Data transfer between zones is free** since May 2024, for private and public IPs. So an old reason to keep everything in one zone is gone.
- Not every region has zones. Not every service or SKU supports them. Check current regional support before you promise.

**What great candidates add:**
- Zones protect against a datacentre failure, **not a region failure**. A region failure needs a separate design (Tier 2, Q31 and Q32, and [Chapter 7](#az-bcdr)).
- Zone-redundancy must cover the whole path: front end, compute spread over zones, data *and* outbound traffic (egress). A single zonal NAT Gateway means you depend on one zone.
- The [Services track's zones vs regions section](#services-scale/h-availability-zones-vs-regions) shows the workload view.

**Red flags:**
- "Availability zones are different regions."
- Putting two VMs in the same zone "for HA" (high availability).
- Thinking that zone "1" is the same building in every subscription.

**Interviewer / AZ-305 scenario follow-up:** *Requirement: "the solution must stay available if a datacentre fails, at the lowest cost". Availability set or availability zones?*

**Answer:** **Availability zones.** An availability set spreads VMs across fault domains (racks) and update domains (maintenance groups) **inside one datacentre**. So it does not survive a datacentre failure. Zones do, usually at the same VM cost. Use sets for regions without zones or for old limits. Tier 2, Q30 explains more.

**Interviewer / AZ-305 scenario follow-up:** *Your app is zone-redundant, but one zone failed and you still had an outage. Where do you look?*

**Answer:** Look for a hidden dependency on one zone:

- a zonal NAT Gateway or public IP for outbound traffic;
- a single NVA or jump box (a VM used to reach others);
- a Redis cache or database replica in one zone;
- your own DNS VM in one zone;
- a build agent that the app calls while running.

Draw the request path and the outbound path. Write each part's zone next to it. Chaos experiments (breaking things on purpose) find these before a real incident. Azure Chaos Studio can simulate a zone failure; check what it can do now.

---

### Q18. What are Azure regions and region pairs, and how do they affect your DR design?

> **The idea:** Regions are separate places, and some are paired with another. Pairing decides where geo-copies go, so check it before you design recovery.

**Short answer:** A **region** is a group of datacentres in one geography (area), with fast networks between them. Many regions have a **pair** in the same geography: UK South with UK West, North Europe with West Europe.

Pairs matter for three reasons:

- **GRS storage copies data to the pair.**
- Azure updates paired regions **one at a time**.
- In a large outage, Microsoft recovers one region of each pair first.

Some newer regions **have no pair**, so check first.

**Full answer:**

In week 3, Sandeep asked: "If a region goes down, where do we go?" AetherCorp has UK customers who want their data in the UK. It has EU customers who want it in the EU. So the answer had to respect geography.

| Primary | Pair | AetherCorp use |
|---|---|---|
| UK South | UK West | UK workloads; GZRS replicates to UK West |
| West Europe | North Europe | EU workloads; data stays in the EU |

What pairs give you, and what they do not:

- **Data residency:** both regions of a pair are in the same geography. There are a few old exceptions; check the current list. GRS data stays in that geography.
- **The GRS target is fixed.** You cannot choose where standard GRS copies to. It is the pair. For another second region, use object replication or copying at app level.
- **Updates one after the other:** Azure does not update both regions of a pair at the same time. So one bad update is less likely to hit both.
- **Recovery priority** in a large outage.
- **Capacity is not reserved.** In a real regional disaster, everyone using that pair moves at the same time. If you must have capacity, consider **capacity reservations** (they cost money) or a warm standby (a copy already running). Check current options.
- **Pairs do not fail over for you.** You must design the failover of your app, data and DNS.

UK West is smaller than UK South. It has fewer services and SKUs. At the time of writing it has no availability zones (check the current status).

AetherCorp checked that every service in the TMS design existed in UK West before choosing it for DR. The Application Gateway SKU and two database features had to change.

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
- Choosing a region mixes many things: data residency, delay to users, services available, zones, pair and price. Prices differ between regions.
- A region without a pair is fine for DR if you set up copying yourself. Azure SQL geo-replication and Cosmos DB let you choose any region. But designs that use GRS need a pair.
- [System Design: the DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) covers the DR options for a workload: backup and restore, pilot light, warm standby and active-active.

**Red flags:**
- "Azure fails over to the paired region automatically."
- Choosing a DR region without checking which services and SKUs it has.
- Ignoring data residency when choosing the second region.

**Interviewer / AZ-305 scenario follow-up:** *A new customer needs their data to stay in a region with no pair. How do you give geo-redundancy (a copy in another region)?*

**Answer:** Inside the region, use **zones** (ZRS, zone-redundant databases) for high availability.

For a second copy outside the region but inside the allowed geography, use services where you **choose** the second region:

- Azure SQL active geo-replication or failover groups;
- Cosmos DB multi-region;
- storage **object replication** to an account in an allowed region;
- Azure Site Recovery to a region you choose.

The rules may forbid every other region. Then be honest: you cannot do region-level DR without breaking the rules. Offer zones, plus *backups* outside the region if allowed. Write down the remaining risk, so the business can accept it.

**Interviewer / AZ-305 scenario follow-up:** *Why might you choose not to use the paired region for DR?*

**Answer:** Possible reasons:

- less capacity and fewer services (UK West is smaller);
- delay to users, or cost;
- you want a region with zones;
- shared risk: in a large incident, many customers fail over into the same pair at once.

Then you copy data to your chosen region at app level, not with GRS. You lose two pair benefits: updates one at a time and recovery priority. Say this aloud.

---

## Rapid-fire round

Answer each in one short breath. If you cannot, go back to the question.

"Can Contributor assign roles?" asks Sanjay.

"Well, it depends on..."

"One breath."

"No."

"Thank you."

| Question | One-breath answer |
|---|---|
| Do tags inherit? | No. Use a `modify` policy and Cost Management tag inheritance. |
| How many IPs does Azure reserve per subnet? | Five. |
| Is peering transitive? | No. Send traffic through a hub firewall or NVA, or use Virtual WAN or AVNM. |
| NSG rule order? | Lowest priority number first. The first match wins. |
| What's an ASG? | A named group of NICs used in NSG rules. |
| Does GRS lose data on failover? | It can, because copying is delayed (asynchronous). |
| Which storage tier is offline? | Archive. |
| Where is Bicep's state? | Azure itself. There is no state file. |
| How is Terraform state locked on Azure? | A blob lease on the state blob. |
| Can Contributor assign roles? | No. |
| Do locks protect blobs from deletion? | No. Locks work on the control plane only. |
| Zones vs pairs? | Zones are inside one region. A pair is two regions in one geography. |
| What's the current AzureRM major? | 5.x, GA in July 2026. |
| When do Blueprints switch off? | 31 January 2027. |
| What happened to default outbound access? | New VNets have private subnets by default since 31 March 2026. |

## Where to go next

- [Tier 2](#az-interview-tier2): private endpoints, the split-horizon DNS trap (different answers inside and outside), Policy effects, load balancing, composite (combined) SLAs, NAT, forced tunnelling, ExpressRoute and OIDC pipelines.
- [Tier 3](#az-interview-tier3): AZ-305 whiteboard scenarios.
- [AZ-305 decision cheat sheet](#az-cheatsheet).
- Chapters: [hierarchy and landing zones](#az-hierarchy-alz), [Policy and stacks](#az-governance-policy), [hub-and-spoke](#az-hub-spoke), [IaC](#az-iac), [BCDR](#az-bcdr).

## Summary

- Rules and access pass down the tree, but tags don't.
- Use subscriptions to separate billing, access and limits.
- Plan address space early, and remember that peering isn't transitive.
- Choose redundancy and recovery by the failure you must survive.
- Protect state, grant the smallest access that works and lock long-lived resources.

Now take one thing in your own work that everybody calls safe. Ask what it protects, and where it stops. Then look into the drawer.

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
