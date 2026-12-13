---
title: Chapter 1 · Resource hierarchy, management groups and landing zones
track: Azure Infrastructure
date: 2026-12-02
summary: How AetherCorp went from one "Wild West" subscription with a public storage account to an Azure Landing Zone, covering the four-level resource hierarchy and what really inherits, the current ALZ management-group design with the Security management group, subscriptions as the unit of scale, billing and blast radius, subscription vending, the CAF design areas, the AVM-based accelerators and the Classic ALZ-Bicep archive, plus Bicep and Terraform shapes for a hierarchy and a vending module.
---

## In short

Everything you build in Azure hangs off a tree. At the top is a **Microsoft Entra tenant**, the identity boundary. Under it sits a **root management group**, then your own **management groups**, then **subscriptions**, then **resource groups**, then **resources**. Access (RBAC), guardrails (Azure Policy) and resource locks flow **down** that tree. Costs roll **up** it. Get the shape of the tree right in week 1 and governance becomes a matter of putting a rule in the right place once. Get it wrong and you spend years writing exceptions.

An **Azure Landing Zone (ALZ)** is Microsoft's opinionated, tested shape for that tree, plus the platform services that hang off it: a hub network, central logging, identity services and, since July 2025, a dedicated **Security** management group for Sentinel and other security tooling. Application teams get **subscriptions** that are already wired to the network, already logging, already governed, delivered by a pipeline (**subscription vending**) rather than a ticket.

This chapter covers:

- the four-level hierarchy, its scopes, and the surprising list of things that **do not** inherit (tags, for one);
- how the Entra tenant, the billing account (EA or MCA) and the management-group tree relate, because they are three different trees;
- the ALZ reference architecture as it stands today: Platform (Identity, Management, Connectivity, Security), Landing zones (Corp, Online), Sandbox and Decommissioned;
- why the **subscription** is the unit of scale, billing and blast radius;
- subscription vending, the eight CAF design areas, and the AVM-based Bicep and Terraform accelerators that replaced Classic ALZ-Bicep;
- how to scale the same design down to a 40-person company and up to AetherCorp's 300 engineers;
- Bicep and Terraform shapes for a management-group hierarchy and a vending module.

The *why* of governance (decision rights, principles, the operating model) lives in the Enterprise Architecture track's [governance chapter](#ea-governance) and its [FinOps chapter](#ea-finops). This chapter is the *how*: the Azure mechanics that make those decisions enforceable.

## The outage or audit blocker

### Week 1: the storage account with a public front door

You join AetherCorp on a Monday. By Tuesday lunchtime you have the first incident.

It arrives at 12:40 as a forwarded email with the subject line "Publicly readable customer data". The attachment is a screenshot of a browser tab showing a plain XML list of blob names, one PDF per consignment, with customer names in the file names. No password, no token, no sign-in. Anyone with the URL could read them, and the URL had been sitting in a scanner's results for at least a week. You are on day two, you don't yet know where the coffee machine is, and two contract renewals now depend on what you say next.

Bhuvan Kini, one of the application developers, had been building a proof of concept for the logistics team: a small Function App that turns carrier manifests into PDFs. He needed somewhere to drop the files, so he created a storage account in the portal, ticked the box that allowed anonymous blob access because the PDF viewer "wouldn't load otherwise", and moved on. The container held three weeks of real manifests: customer names, delivery addresses and consignment values for two large EU customers.

A security researcher found it through a routine scan of public blob endpoints and emailed AetherCorp's generic support address. Akhil Dhar, the security architect, forwarded the email to you with one line: "How many more of these do we have?"

It is a fair question, and nobody can answer it, because of what you find when you open the portal.

```mermaid
flowchart TB
  subgraph tenant["Entra tenant aethercorp.onmicrosoft.com"]
    subgraph sub["Subscription AetherCorp-Prod"]
      rg1["rg-logistics-api<br/>production"]
      rg2["rg-bhuvan-poc<br/>Storage Account with public blobs"]
      rg3["rg-dw-test<br/>forgotten SQL VM"]
      rg4["rg-network<br/>3 Virtual Networks, overlapping CIDRs"]
      rg5["rg-shared<br/>Key Vault with 140 secrets"]
    end
  end
  owners["38 people with Owner<br/>at subscription scope"] --> sub
  bill["One invoice line<br/>no cost split"] --> sub
```

That is the whole estate. One subscription, called `AetherCorp-Prod`, holding production, development, test, proof-of-concept work and a forgotten SQL Server VM. Thirty-eight people hold **Owner** at subscription scope, because Owner was the only role that "always worked". There are no management groups at all, and no Azure Policy assignments apart from the built-in Microsoft Defender for Cloud defaults.

Sunanda Ghai, the finance controller, joins the afternoon call. She has been trying for six months to split the Azure bill between the logistics product, the manufacturing product and internal IT. She cannot, because everything is in one subscription and fewer than a third of the resources carry a `costCentre` tag. She mentions, almost in passing, that last quarter's bill included a data-transfer line she still cannot explain. (That £180K story gets its own chapter: [Chapter 8](#az-cost).)

Jitendra Kaul, the CIO, has a different worry. AetherCorp's two biggest EU customers have asked for evidence of ISO 27001-aligned cloud controls before contract renewal. "I need to show an auditor that a developer *cannot* do what Bhuvan did," he says. "Not that we've asked them nicely."

> **Aha!** Bhuvan did nothing the platform didn't allow. A storage account that permits anonymous access is a perfectly valid Azure resource. The failure is not a person; it is a tree with no branches, no rules hanging off it, and 38 people holding the keys to all of it.

### Why "just add a policy" doesn't work yet

Akhil's first instinct is to assign the built-in policy that denies anonymous blob access. You stop him, gently. Assign it at subscription scope today and it will also hit the three legacy apps in `rg-logistics-api` that, it turns out, serve public product images from blob storage. With one subscription, every rule is all-or-nothing. You cannot have strict rules for internal systems and different rules for public-facing ones, a relaxed playground for Bhuvan's next proof of concept, and a separate bill for each product.

To have **different rules for different things**, you need **different places to hang the rules**. That is what a resource hierarchy, and a landing zone, gives you. The rest of this chapter is how you design those places.

**The everyday analogy:** it's one light switch for a whole house. Switch it off and the kitchen goes dark mid-dinner; leave it on and nobody upstairs can sleep. The fix isn't a cleverer switch. It's one switch per room.

**A worked example: what Akhil's policy would have done on Tuesday.** Here is the same built-in "deny anonymous blob access" policy, assigned at `AetherCorp-Prod` scope, applied to the estate as it is:

| Resource | What happens | Outcome |
|---|---|---|
| A new public storage account from Bhuvan's next proof of concept | The `PUT` is denied before it reaches the storage provider | Good: prevented |
| `aetherpoc`, the account already leaking | Marked non-compliant in the next scan. Nothing is changed or deleted | Still public until someone fixes it by hand |
| The image accounts behind the three legacy apps in `rg-logistics-api` | Marked non-compliant. The next pipeline run that re-deploys them with public access on is **denied** | The next product-image release fails, probably on a busy day |

> **Boundary check:** a deny policy is a gate on future control-plane writes. It doesn't fix what is already deployed, it doesn't revoke URLs or SAS tokens that are already out in the world, and with one subscription it can't tell the café from the flats upstairs.

> **Mini-challenge:** Akhil suggests a quicker fix: put a `ReadOnly` resource lock on the whole `AetherCorp-Prod` subscription until the hierarchy exists. What does that stop, what does it not stop, and what breaks?

<details><summary>Answer</summary>

It stops control-plane writes and deletes, so nobody can create a new public storage account. It does **not** stop data-plane access: anyone who can already read `aetherpoc` anonymously still can, because the lock never sees blob reads. And it breaks almost everything else: no deployments, no scaling, and some operations that look like reads but are `POST`s (listing storage keys, for example) start failing too. It is a freeze, not a guardrail. The right first moves are to turn off anonymous access on `aetherpoc` by hand today and build the places to hang rules this week.

</details>

> **Watch out!** The real audit blocker is not the public storage account. You can fix that in five minutes. The blocker is that you cannot prove it won't happen again. Auditors ask for **preventive controls with evidence**, which means policy assignments at a scope that covers every subscription, including the ones that don't exist yet.

## How Azure does it under the hood

### The control plane: one front door for every change

**In plain English:** there are two kinds of request in Azure. "Change the thing" (create, configure, delete) goes through one central service that checks the rules. "Use the thing" (read a file, run a query) goes straight to the thing. Governance lives almost entirely on the first path.

Every management operation in Azure, whether you click in the portal, run `az`, deploy Bicep or apply Terraform, ends up as an HTTPS request to **Azure Resource Manager (ARM)** at `management.azure.com`. ARM is the **control plane**. It decides whether you may create, change or delete something, then forwards the request to the right **resource provider** (`Microsoft.Storage`, `Microsoft.Network` and so on), which does the actual work.

Reading a blob, querying a database or calling a Function is a **data-plane** operation. It goes to the resource's own endpoint (`aetherpoc.blob.core.windows.net`), not through ARM. That distinction matters for this whole track:

- **Azure RBAC** has control-plane actions (`Microsoft.Storage/storageAccounts/write`) and, for some services, data-plane `DataActions` (read a blob).
- **Azure Policy** evaluates control-plane requests. It can stop someone *creating* a storage account that allows public access. It does not inspect each blob read. (A few resource-provider modes, such as the Key Vault and Kubernetes modes, reach into data-plane objects. Chapter 2 covers them.)
- **Resource locks** block control-plane writes and deletes only. A `CanNotDelete` lock on a storage account does not stop someone deleting the blobs inside it.

Here is what happens when Bhuvan's colleague tries to create another public storage account after you've fixed the hierarchy:

```mermaid
sequenceDiagram
  participant Coder as Developer
  participant Entra as Microsoft Entra ID
  participant ARM as Azure Resource Manager
  participant Pol as Azure Policy engine
  participant RP as Microsoft.Storage provider
  Coder->>Entra: Sign in and get a token for management.azure.com
  Entra-->>Coder: Access token with object ID and groups
  Coder->>ARM: PUT storageAccounts/aetherpoc2 with allowBlobPublicAccess true
  ARM->>ARM: Authorise against role assignments and deny assignments at every scope above
  ARM->>ARM: Check resource locks on the parent scopes
  ARM->>Pol: Evaluate every policy assignment inherited at this scope
  Pol-->>ARM: Deny, effect from the Corp landing zone initiative
  ARM-->>Coder: 403 RequestDisallowedByPolicy with the non-compliance message
  Note over RP: The resource provider never sees the request
```

The order inside ARM (authorisation, locks, policy) is an implementation detail and Microsoft doesn't promise it. What matters is that **every gate looks at every scope above the target**: the resource group, the subscription, and every management group up to the root. That is inheritance.

**The everyday analogy:** a bank branch. Opening a new safe-deposit box, changing who may open it or closing it all go through the manager's desk, where your ID and the bank's rules are checked. But once you hold the key, opening your box doesn't involve the manager at all. ARM is the manager's desk; the blob endpoint is the box. Where the analogy breaks: Azure's "keys" come in several kinds (Entra data roles, account keys, SAS tokens), and the last two skip Entra entirely, which a bank would never allow.

> **Boundary check:** everything in this chapter governs the **front door**. It can stop someone creating or reconfiguring a resource. It can't see who reads a blob with a key they already hold. For the data plane you need data-plane controls: disabling shared-key access where the service supports it, Entra-only authentication, private endpoints, and logging.

**Edge cases and exceptions:**

- **Keys and SAS tokens outlive the fix.** Turning off anonymous access on `aetherpoc` doesn't revoke a SAS URL someone emailed last month. Rotate the account keys (which invalidates account-key SAS tokens), and prefer user-delegation SAS backed by Entra.
- **Some "reads" are writes to ARM.** Listing storage keys is a `POST`, so a `ReadOnly` lock blocks it, and tools that fetch keys behind the scenes break in confusing ways.

### The four levels, and the tree above them

Microsoft describes "four levels of management scope": **management groups, subscriptions, resource groups and resources**. Above them sits the tenant, and beside them sits billing.

**In plain English:** the levels are nested boxes. A rule placed on a box applies to everything inside it, however deep. You choose which box each thing lives in, and that choice decides which rules it gets.

```mermaid
erDiagram
  ENTRA_TENANT ||--|| ROOT_MANAGEMENT_GROUP : "has exactly one"
  ROOT_MANAGEMENT_GROUP ||--o{ MANAGEMENT_GROUP : "parents"
  MANAGEMENT_GROUP ||--o{ MANAGEMENT_GROUP : "nests up to six levels"
  MANAGEMENT_GROUP ||--o{ SUBSCRIPTION : "contains"
  ENTRA_TENANT ||--o{ SUBSCRIPTION : "is trusted by"
  BILLING_ACCOUNT ||--o{ SUBSCRIPTION : "pays for"
  SUBSCRIPTION ||--o{ RESOURCE_GROUP : "contains"
  RESOURCE_GROUP ||--o{ RESOURCE : "contains"
  SUBSCRIPTION {
    string subscriptionId
    string displayName
    string offerType
  }
  RESOURCE_GROUP {
    string name
    string location
  }
```

Read the diagram as a set of rules:

- **A tenant has exactly one root management group.** It is called "Tenant Root Group" in the portal and its ID is the tenant ID. You cannot move or delete it.
- **Management groups nest.** Microsoft documents a depth of up to six levels below the root, not counting the root or the subscription level, and a limit of around 10,000 management groups per tenant. Check the current limits page before you design to the edge of either; you shouldn't get close.
- **Each management group or subscription has exactly one parent.** It is a tree, not a graph. A subscription cannot sit under "Corp" and "Finance" at once.
- **A subscription trusts exactly one tenant** for identity. Move it to another tenant and every role assignment inside it is removed (more on that in the war stories).
- **A subscription has exactly one billing owner**, but the billing tree (Enterprise Agreement or Microsoft Customer Agreement) is a separate structure from the management-group tree. More on that below.
- **A resource group lives in one subscription**, and a resource lives in exactly one resource group. The resource group has a location, but only for its metadata; the resources inside can be in any region.

A useful analogy: the tenant is the **country** (it issues passports, meaning identities). Management groups are **states and counties**: they make laws that apply to everything inside them. Subscriptions are **properties with their own utility bill and their own fence**. Resource groups are **rooms** that you furnish and clear out together. Resources are the **furniture**. Laws pass down from state to county to property. The utility bills add up the other way, but the bill goes to whoever signed the utility contract, which is not necessarily the county.

Where the analogy breaks: a real property can be sold to a neighbouring state with its furniture intact. Move a subscription to another **tenant** and its role assignments are removed, which is more like the new country cancelling every key to the house on arrival.

> **Boundary check:** the tree is strict. One parent each, a documented depth limit, and management-group IDs that can't be renamed (only display names change). Design for the shape you'll want in five years, because moving things later is possible but never free.

**Edge cases and exceptions:**

- **A resource group's region matters more than it looks.** It stores the group's metadata. If that region has an outage, you may be unable to update resources in the group even if they live in a healthy region. Keep each resource group in the same region as its resources.
- **Policy follows the move, not instantly.** After a move, compliance results take a while to re-evaluate. For a short window the dashboards show the old picture, so don't screenshot evidence for an auditor straight after a re-org.

### What inherits, and what doesn't

This table is the one people get wrong in interviews and in production:

**In plain English:** permissions, guardrails and locks are **pushed down** to everything below them. Labels (tags) and spending limits are **not**. Budgets just add up what is underneath them and send emails.

| Thing | Set at | Flows down? | Notes |
|---|---|---|---|
| Azure RBAC role assignment | MG, subscription, RG, resource | **Yes**, additive | You can't "remove" an inherited grant lower down. Only a deny assignment blocks it, and you cannot author those directly (Chapter 2). |
| Azure Policy assignment | MG, subscription, RG | **Yes** | Exclude a child with `notScopes` or an **exemption**, never by deleting the parent assignment. |
| Resource lock | Subscription, RG, resource | **Yes** | A lock on a resource group applies to every resource in it. |
| Deployment stack deny settings | MG, subscription, RG | To managed resources, and optionally child scopes | Chapter 2. |
| Budget | MG, subscription, RG | **No**, it **aggregates** | A budget at MG scope watches the sum of spend underneath. It creates no budgets in children and never stops anything. |
| Tags | Subscription, RG, resource | **No** | A tag on a resource group does **not** appear on its resources. You need a `modify` policy, or Cost Management's tag inheritance setting for cost data only. |
| Diagnostic settings | Resource | **No** | You enforce them with `deployIfNotExists` policies. |
| Microsoft Defender for Cloud plans | Subscription | Per subscription | Usually enforced with policy at MG scope. |

> **Aha!** "Tags inherit" is the single most common wrong answer in AZ-305 practice tests and real architecture reviews. They don't. Sunanda's missing `costCentre` tags are not a discipline problem; nothing in the platform puts them there. Chapter 2 shows the `modify` policy that does.

```mermaid
flowchart TB
  root["Tenant Root Group"]
  alz["Management Group aether<br/>policy: allowed regions UK and EU"]
  lz["Management Group landing-zones<br/>policy: diagnostics to Log Analytics"]
  corp["Management Group corp<br/>policy: deny public IP and public PaaS"]
  sub["Subscription sub-logistics-prod<br/>RBAC: logistics team Contributor"]
  rg["Resource Group rg-manifests<br/>lock: CanNotDelete"]
  sa["Storage Account stmanifestsprod"]
  root --> alz --> lz --> corp --> sub --> rg --> sa
  eff["Effective on the storage account:<br/>all three policies, the RBAC grant and the lock"] -.-> sa
```

Every rule on the path from the root to the resource applies at once. That is why the *shape* of the tree is a governance decision, not a filing preference.

**The everyday analogy:** a hospital. "Wash your hands on entry" is posted at the main door and applies on every ward (policy). A consultant's pass opens every ward below their department (RBAC). But the sign on the door of Ward 7 saying "Cardiology" doesn't stamp "Cardiology" onto every bed and drip stand inside (tags). If finance wants to charge equipment to cardiology, someone has to label the equipment.

**A worked example: Sunanda's missing cost split.** The logistics team tags `rg-manifests` with `costCentre: CC-LOG-01`. At month end, Sunanda filters cost by `costCentre`:

| What she sees | Why |
|---|---|
| The resource group's own tag is there | It was set on the resource group |
| The storage account and the Function App show **untagged** | Tags on a resource group don't flow down |
| After a `modify` policy ("inherit `costCentre` from the resource group") plus a remediation task | Every existing and new resource carries `CC-LOG-01` |
| Alternatively, Cost Management tag inheritance turned on | The **cost data** shows the tag, but the resources themselves still don't carry it |

Chapter 2 shows the `modify` policy in [tagging policies that give finance a split](#az-governance-policy/h-tagging-policies-that-give-finance-a-split).

> **Boundary check:** inheritance is additive and one-way. A child can't remove a parent's grant or policy; it can only be **excluded** from a policy by the assignment's `notScopes` or an exemption. If someone holds Owner at a management group, the only real fix is at that management group.

**Edge cases and exceptions:**

- **Exemptions are powerful and easy to forget.** An exemption carries a category (Waiver or Mitigated) and can carry an expiry date. Always set the expiry, and review exemptions monthly, or "temporary" becomes permanent.
- **A lock on a resource group blocks more than you think.** ARM prunes old deployment history automatically as a group nears its history limit. A `CanNotDelete` lock on the group makes that pruning fail, and deployments eventually start failing too. Check the current docs for the limit and the workaround.
- **Deny assignments aren't something you write.** They come from deployment stacks, managed applications and (until it retires) Blueprints. If an Owner gets "denied" with no policy in sight, look for one of those.

> **Mini-challenge:** The `corp` management group denies public IPs. The logistics team lead is Owner on `sub-logistics-prod`. She tries to create a public IP for a quick test. What happens, and what could she do next that should worry Akhil?

<details><summary>Answer</summary>

The create is denied. Policy applies whatever role you hold, Owner included. What should worry Akhil is the next step: Owner includes the right to create **policy exemptions**, so she could exempt her own subscription from the Corp assignment. That is why Chapter 2 removes standing Owner, puts it behind PIM, and alerts on new exemptions.

</details>

### Three trees: identity, billing and management

People mix up three structures that Azure keeps deliberately separate.

**In plain English:** "who are you?", "who pays?" and "what are you allowed to do?" are answered by three different systems in Azure. Each can change without the others noticing.

```mermaid
flowchart LR
  subgraph identity["Identity tree"]
    t["Microsoft Entra tenant"]
    grp["Groups and users"]
  end
  subgraph billing["Billing tree"]
    ba["Billing account<br/>EA enrollment or MCA"]
    bp["MCA billing profile<br/>or EA department"]
    inv["MCA invoice section<br/>or EA account"]
  end
  subgraph mgmt["Management tree"]
    mg["Management Group"]
    s1["Subscription"]
  end
  t -->|"authenticates"| s1
  inv -->|"pays for"| s1
  mg -->|"governs"| s1
  ba --> bp --> inv
  t --> grp
```

- **The Entra tenant** answers "who are you?". It holds users, groups, service principals and managed identities. Every subscription trusts one tenant.
- **The billing account** answers "who pays?". Under an **Enterprise Agreement (EA)** the shape is enrollment, then departments, then accounts, then subscriptions. Under a **Microsoft Customer Agreement (MCA)** it is billing account, then billing profiles (each gets its own invoice), then invoice sections, then subscriptions. Billing roles (enrollment admin, billing profile owner, invoice section owner) are **not** Azure RBAC roles and don't grant access to resources.
- **The management-group tree** answers "what rules apply?". It is pure Azure RBAC and Policy.

The three can be rearranged independently. You can move a subscription between management groups without touching the invoice. You can move it between invoice sections without touching its policies. Under MCA, one billing account can create subscriptions that trust different tenants. Under EA, transferring subscriptions between enrollments or tenants has its own rules; check the current billing docs before you promise anything.

**The everyday analogy:** your passport (identity), your bank card (billing) and your building's house rules (management). Switch banks and your passport and house rules don't change. Move to another building and you get new house rules but keep your bank card. Where the analogy breaks: changing a subscription's **tenant** isn't like renewing a passport. It wipes every role assignment inside it.

**A worked example: three invoices, one rulebook.** Sunanda wants separate invoices for logistics, manufacturing and internal IT. Akhil wants one set of Corp rules for all three. Under AetherCorp's MCA:

| Need | Tree | Change |
|---|---|---|
| Three invoices | Billing | Three billing profiles, or one profile with three invoice sections if one invoice with sections is enough |
| One Corp rulebook | Management | All internal subscriptions stay under `corp`, whichever invoice they sit on |
| Logistics developers can deploy only to logistics | Identity plus RBAC | An Entra group per team, assigned on that team's subscriptions |

**Edge cases and exceptions:**

- **Billing roles can create subscriptions.** An invoice section owner (or someone with the subscription creator role) can create a subscription without any Azure RBAC at all. It lands under the **default management group**, which is why that setting matters so much (see the war stories).
- **Billing roles don't grant resource access**, and Azure Owner doesn't grant billing access. Finance can see the bill without seeing the data; an engineer can own the resources without seeing the invoice.

> **AZ-305 exam tip:** When a question says "the finance team needs separate invoices per division", the answer is in the **billing** tree (MCA billing profiles or EA departments), not management groups. When it says "the security team needs one policy for all divisions", the answer is in the **management-group** tree. When it says "users from the acquired company must keep their identities", it is about the **tenant** (B2B collaboration, or a deliberate multitenant design).

### Why the subscription is the unit that matters

Management groups organise rules. **Subscriptions do the real separating.** A subscription is the boundary for several things at once:

**In plain English:** if management groups decide the rules, subscriptions are the walls. Separate subscriptions get separate quotas, separate bills, separate keys and separate damage when something goes wrong.

1. **Billing.** It is the smallest unit that always appears as its own invoice line. Tags help inside a subscription, but only if every resource carries them.
2. **Scale and quotas.** Many limits apply per subscription per region: vCPU quotas, public IP counts, and ARM request throttling. A busy batch platform in the same subscription as your APIs can throttle your deployments. Check the current subscription limits page for numbers; they move.
3. **Blast radius.** A compromised Owner, a runaway script or a fat-fingered `az group delete` reaches only as far as the subscription. A noisy neighbour's quota exhaustion doesn't cross into another.
4. **Access.** It is the natural boundary for a team's role assignments. "The logistics team is Contributor on the logistics subscriptions" is easy to read and to audit.
5. **Policy targeting.** You place subscriptions into management groups to choose their rules. A subscription is the smallest thing you can move between rule sets.

> 🔗 **Workload deep dive:** When one workload outgrows a single subscription's quotas, the answer is more subscriptions in the same archetype, one per **deployment stamp**. The Design Patterns track covers the pattern in [geodes, deployment stamps and active-active](#dp-geode-stamps), and the Azure AI Playbook shows the single-workload version in [subscription, resource group and naming](#azure-workbench/h-step-1-subscription-resource-group-and-naming).

This is why the ALZ answer to "how do I separate production from development?" is **different subscriptions**, not different resource groups and usually not different management groups. Production and non-production for the same workload sit under the **same** landing-zone management group, so dev is governed by the same rules as prod. That way a deployment that passes in dev doesn't fail on a policy it never met.

**The everyday analogy:** flats in a block. Each flat has its own electricity meter, its own fuse box and its own front-door key. A tenant who overloads the kettle trips their own fuse, not the building's. The block's fire regulations (management groups) apply to every flat equally. Resource groups are the rooms inside one flat: tidy, but they share the meter and the fuse box.

**A worked example: emptying the Wild West subscription.** Here is where each part of `AetherCorp-Prod` ends up:

| Today, in `AetherCorp-Prod` | Tomorrow | Why |
|---|---|---|
| `rg-logistics-api` (production) | `sub-logistics-prod` under `corp`, plus `sub-logistics-nonprod` beside it | Own quotas and bill; same rules for prod and dev |
| `rg-bhuvan-poc` | A Sandbox subscription with a budget and an expiry | Experiments can't reach the hub |
| `rg-dw-test`, the forgotten SQL VM | Moved to a subscription under `decommissioned` | Nothing deleted until the data owner signs off |
| `rg-network`, three overlapping VNets | Rebuilt as the hub in the Connectivity subscription | Chapter 3 |
| `rg-shared`, one Key Vault with 140 secrets | Split into one vault per workload subscription | A leak of one team's access no longer exposes all 140 |

> **Boundary check:** subscriptions separate, but they don't connect. Every new subscription needs networking, identity, monitoring and a budget wired in, which is why splitting only works once vending makes it cheap. Without vending, 45 subscriptions is 45 snowflakes.

**Edge cases and exceptions:**

- **New subscriptions start with default quotas.** A fresh `sub-logistics-prod` may not have the regional vCPUs the old shared subscription had built up. Request quota increases as part of vending, before the migration weekend.
- **Not everything moves.** Resource moves between subscriptions work for many types but not all, and some must move together. Sometimes "rebuild in the new subscription" is faster than "move".

> **Watch out!** "Separate management groups for prod and non-prod" sounds tidy and is a classic anti-pattern. It encourages different policies, so dev becomes the place where nothing fails and prod becomes the place where everything does. Use the same policies, and use parameter values or `enforcementMode` differences sparingly and deliberately.

### Management groups are for policy, not org charts

Microsoft's guidance is blunt: keep the hierarchy **flat**, usually three or four levels, and create a management group only when a set of subscriptions needs **different policy or access** from its siblings. Don't mirror the org chart. Org charts change every year; policies shouldn't have to move with them. If "Manufacturing" and "Logistics" need identical rules, they belong in the same management group, with different subscriptions, different RBAC and different budgets.

**The everyday analogy:** a town's planning rules are set by zone (residential, commercial, industrial), not by which family lives in each house. When a family moves, the house's rules stay put. When a department moves in the org chart, its subscriptions' policies should stay put too.

> **Boundary check:** the rule is "different policy or access", not "never add a management group". A regulated business unit with different data-residency rules, or a subsidiary with its own platform team that needs delegated rights over a whole branch, can justify one. Ask "what rule is different here?" If the answer is "the name of the manager", add subscriptions.

### The Azure Landing Zone reference architecture

The ALZ management-group hierarchy, as published today, looks like this:

```mermaid
flowchart TB
  root["Tenant Root Group"]
  ir["Management Group aether<br/>intermediate root"]
  plat["Management Group platform"]
  lzs["Management Group landing-zones"]
  sbx["Management Group sandbox"]
  dec["Management Group decommissioned"]
  idn["identity"]
  mgt["management"]
  con["connectivity"]
  sec["security"]
  corp["corp"]
  onl["online"]
  root --> ir
  ir --> plat
  ir --> lzs
  ir --> sbx
  ir --> dec
  plat --> idn
  plat --> mgt
  plat --> con
  plat --> sec
  lzs --> corp
  lzs --> onl
```

Each box has a job.

**The everyday analogy:** an airport. The operator runs the runways, air traffic control and security screening (Platform). Airlines lease gates (landing zones): domestic gates with no passport desk (Corp) and international gates behind border control (Online). There is a training airfield where nobody carries passengers (Sandbox), and a boneyard where retired aircraft wait before scrapping (Decommissioned). Where the analogy breaks: an airline can use both kinds of gate, but a subscription sits in exactly one management group, so a mixed workload has to choose or split.

**Intermediate root (`aether`).** Your company's top management group, directly under the Tenant Root Group. You assign the broadest guardrails here: allowed regions, Defender for Cloud plans, activity logs to the central Log Analytics workspace, and "no classic resources". You never assign to the Tenant Root Group itself if you can avoid it; you want a level you fully own and can recreate. In a test tenant you can also stand up a parallel "canary" intermediate root to try policy changes before production.

**Platform.** Subscriptions run by the central platform team. Ishwar Batra owns these.

- **Identity**: domain controllers for apps that still need Active Directory Domain Services, Microsoft Entra Domain Services if used, and identity-related tooling. Kept separate because the blast radius of a domain controller is the whole company.
- **Management**: the central Log Analytics workspace, Automation, Azure Monitor resources, Azure Update Manager configuration, and often a central Recovery Services vault for platform resources. Chapter 9 ([operations baseline](#az-ops-hybrid)) goes deep.
- **Connectivity**: the hub virtual network (or Virtual WAN hub), Azure Firewall, VPN Gateway, ExpressRoute gateways, DNS Private Resolver and the Private DNS Zones for private endpoints. Madhuri Sule, the network engineer, owns this. Chapters 3 and 4 ([hub-and-spoke](#az-hub-spoke) and [private DNS](#az-private-endpoints-dns)) are all about it.
- **Security**: new in the reference architecture. Microsoft announced the **Security management group** on 15 July 2025 to hold **Microsoft Sentinel and other security tooling** in a dedicated Security subscription, separate from the operational logging in Management. It gives Akhil's team a clean RBAC boundary: security analysts get access to the SIEM without becoming contributors on the platform's operational workspace. Existing estates can adopt it optionally; older ALZ diagrams won't show it.

**Landing zones.** Where application subscriptions live.

- **Corp**: internal workloads that are connected to the hub and **do not** expose public endpoints. Policies here deny public IPs on NICs, require private endpoints for PaaS services, deny public network access on storage, SQL and Key Vault, and wire private endpoint DNS records into the central Private DNS Zones. AetherCorp's ERP integration, data platform and internal APIs go here.
- **Online**: workloads that **are** internet-facing, such as the customer portal and the public carrier-tracking API. They may still peer to the hub for private back ends, but the policy set allows public ingress through approved services (Azure Front Door, Application Gateway with WAF). Chapter 5 ([load balancing](#az-load-balancing)) covers that edge.

**Sandbox.** Subscriptions for experiments, with relaxed policy, **no** connectivity to the hub or to on-premises, tight budgets and a planned expiry. Bhuvan's next proof of concept goes here, and the platform makes it safe rather than relying on him to be careful.

> 🔗 **Workload deep dive:** The Agentic SDLC track builds exactly this kind of isolated, budget-capped playground for AI coding agents: see [an Azure sandbox subscription with budgets](#agentic-story/h-5-an-azure-sandbox-subscription-with-budgets) and the small-team [budget caps with a daily cost alert](#agentic-small-team/h-9-budget-caps-an-azure-budget-and-a-daily-cost-alert).

**Decommissioned.** A holding pen for subscriptions on their way out. Policy here denies creating anything new. Subscriptions sit here during a cooling-off period before cancellation, so nothing is deleted before the data owner has signed off.

> **Aha!** Sandbox and Decommissioned are siblings of Platform and Landing zones, not children. A sandbox inherits only the intermediate-root guardrails (allowed regions, logging), not the Corp rules, which is exactly what makes it a sandbox.

**A worked example: placing AetherCorp's first workloads.**

| Workload | Management group | Deciding question |
|---|---|---|
| ERP integration, data platform | `corp` | Internal only, needs Leeds |
| Customer portal, carrier-tracking API | `online` | Internet-facing through Front Door or Application Gateway |
| Bhuvan's next PDF proof of concept | `sandbox` | No real data, no hub, expires in 60 days (illustrative) |
| The forgotten SQL VM | `decommissioned` | Waiting for the data owner's sign-off |
| Microsoft Sentinel | `security` | Analysts need the SIEM, not the platform |

> **Boundary check:** ALZ is a reference, not a law. The names `corp` and `online` are conventions, and the archetypes are starting points you tune. What you shouldn't change lightly is the shape: policy-driven groups, flat, with Sandbox and Decommissioned outside the landing zones.

**Edge cases and exceptions:**

- **A workload with a public front end and private back end** usually goes to `online` as one unit, with its back ends still on private endpoints. Splitting it into an Online and a Corp subscription also works; carving exceptions into Corp doesn't.
- **Adopting the Security group in an existing estate** may mean relocating a Sentinel-enabled workspace, which has its own constraints. Check the current docs before you plan it as a simple move.

### Archetypes: the policy bundles behind each box

ALZ calls the bundle of policies and role definitions attached to each management group an **archetype**. The Corp archetype is "connected, private-only"; the Online archetype is "connected, public ingress through approved services"; the Sandbox archetype is "isolated, cheap, temporary". When you need a genuinely different rule set (an `pci` management group under Landing zones for card-data workloads, say), you add an archetype and a management group. When you only need different people or a different budget, you add a **subscription**.

**The everyday analogy:** a set menu. The kitchen offers three menus, not a different one for every table. A table with a nut allergy gets a variation of a menu (a parameter), not a new restaurant. 

> **Boundary check:** every archetype is code you maintain forever. Before adding one, try a parameter on an existing assignment or a time-boxed exemption. Fifteen archetypes means management groups have become folders.

```mermaid
mindmap
  root((Cloud Adoption Framework design areas))
    Azure billing and Microsoft Entra tenant
      EA or MCA
      Single tenant by default
    Identity and access management
      RBAC model
      PIM and break-glass
    Resource organisation
      Management groups
      Naming and tagging
    Network topology and connectivity
      Hub and spoke or Virtual WAN
      Private DNS
    Security
      Defender for Cloud
      Sentinel
    Management
      Log Analytics
      Backup and patching
    Governance
      Azure Policy
      Cost Management
    Platform automation and DevOps
      IaC
      Subscription vending
```

### The eight CAF design areas

The Cloud Adoption Framework splits landing-zone decisions into **eight design areas**: Azure billing and Microsoft Entra tenant; identity and access management; resource organisation; network topology and connectivity; security; management; governance; and platform automation and DevOps. They are not a sequence; they are a checklist of decisions you must make on purpose, because Azure will make a default one for you if you don't. AetherCorp's Wild West subscription is what you get when all eight are left on default.

**The everyday analogy:** wedding planning. Venue, guest list, catering, music: decide each on purpose, or the venue's defaults decide for you, and you find out on the day. AetherCorp's "defaults" were one subscription, 38 Owners, no IP plan and no central logs.

You will meet each area in this track:

| Design area | Where in this track |
|---|---|
| Billing and tenant | This chapter, and [Chapter 8](#az-cost) |
| Identity and access | [Chapter 2](#az-governance-policy) for RBAC and PIM; deeper in the [Security and Identity track](#sec-story) |
| Resource organisation | This chapter |
| Network topology | [Chapter 3](#az-hub-spoke), [Chapter 4](#az-private-endpoints-dns), [Chapter 5](#az-load-balancing) |
| Security | [Chapter 2](#az-governance-policy), and the [Security and Identity track](#sec-story) |
| Management | [Chapter 9](#az-ops-hybrid), [Chapter 7](#az-bcdr) |
| Governance | [Chapter 2](#az-governance-policy), [Chapter 8](#az-cost) |
| Platform automation | [Chapter 6](#az-iac), and the vending section below |

### Subscription vending: subscriptions as a product

If subscriptions are the unit of separation, you'll need a lot of them, and you'll need them quickly. **In plain English:** vending means a team asks for a subscription by filling in a short form in Git, and a pipeline builds it fully wired and governed, the same way every time. AetherCorp's first plan calls for about 45. A ticket queue where someone clicks through the portal for each one will either take weeks or skip steps. **Subscription vending** turns a subscription into a product that application teams order and a pipeline delivers.

```mermaid
sequenceDiagram
  participant Team as App team lead
  participant Repo as Platform Git repo
  participant CI as Vending pipeline
  participant Bill as Billing API
  participant MG as Management Group API
  participant Net as Connectivity subscription
  Team->>Repo: Pull request adds logistics-tracking-prod.yaml
  Repo->>CI: Review by Ishwar's team then merge
  CI->>Bill: Create subscription alias under the logistics invoice section
  Bill-->>CI: New subscription ID
  CI->>MG: Place subscription under landing-zones corp
  CI->>Net: Create spoke Virtual Network and peer it to the hub
  CI->>CI: Assign Entra groups, create budget, set tags and Defender plans
  CI-->>Team: Subscription ready with network, RBAC and budget
  Note over Team,CI: Minutes to hours, not weeks
```

A vending request is a small, reviewable file that captures every decision once:

- **workload name and environment** (`logistics-tracking`, `prod`);
- **archetype** (`corp`, `online` or `sandbox`), which decides the management group;
- **billing scope** (the MCA invoice section or EA account), which decides who pays;
- **owner groups** (Entra groups, never individuals) for Contributor and Reader;
- **network**: an address space allocated from the IP plan Madhuri maintains, and whether to peer to the hub;
- **budget** and alert contacts;
- **tags**: `costCentre`, `owner`, `dataClassification`, `environment`.

The pipeline then calls the **subscription alias** API to create the subscription against the billing scope, moves it into the right management group, creates the spoke network and peering, assigns roles, creates the budget and applies tags. Because the management group carries the policies, the new subscription is governed from its first second. There is no window where it is ungoverned.

**The everyday analogy:** a car-hire desk. You choose a class from a short menu and show your licence. The car you get is already insured, fuelled, tracked and registered; you never build one. Where the analogy breaks: hire cars come back on Friday. Subscriptions live for years, so every later change also goes through a pull request, or the fleet drifts.

**A worked example: `logistics-tracking-prod`, start to finish** (timings illustrative). 09:10, the team lead opens a pull request with the request file. 10:30, Ishwar's team approves; Madhuri's IP plan has already reserved the spoke's range. 10:32, the pipeline creates the alias. 10:36, the subscription is under `corp` with policies applying. 10:50, the spoke is peered, groups assigned, budget and tags set. Before lunch the team deploys, and nobody opened a ticket.

**Edge cases and exceptions:**

- **A half-finished run.** If the pipeline dies after creating the alias but before placing it, the subscription sits under the default management group. That's why the default should be a locked-down quarantine group, not the Tenant Root Group.
- **Two requests, one address range.** Two PRs merged minutes apart can claim the same CIDR. Allocate from one source of truth (an IPAM tool or a file that CI checks for overlaps), never by hand in each request.

> **Mini-challenge:** the vending run for `logistics-tracking-prod` fails at peering. An engineer fixes the hub, and while they're at it renames the alias to `sub-logistics-tracking-prd`, then reruns. What does AetherCorp now have?

<details><summary>Answer</summary>

Two subscriptions. The alias name is what makes the create idempotent: rerunning with the **same** alias returns the existing subscription. A new alias name creates a second one, while the first sits half-configured, probably still billed for anything in it. Treat alias names as immutable keys, and have the pipeline report subscriptions that exist without a matching request file.

</details>

```mermaid
stateDiagram-v2
  [*] --> Requested
  Requested --> Approved: platform review of the PR
  Approved --> Provisioning: pipeline runs
  Provisioning --> Active: placed in landing zone MG
  Provisioning --> Failed: billing or quota error
  Failed --> Provisioning: fix and rerun
  Active --> Active: day-2 changes by PR
  Active --> Decommissioning: owner requests retirement
  Decommissioning --> Cancelled: moved to decommissioned MG and cooling-off ends
  Cancelled --> [*]
```

> **Try this yourself:** In a test tenant, set the **default management group** for new subscriptions (Management groups, then hierarchy settings) to a `sandbox` or `quarantine` group, and turn on "require write permissions to create new management groups". Then create a subscription through the portal and watch where it lands. Without that setting, new subscriptions land under the Tenant Root Group and inherit nothing you assigned to your intermediate root.

### The accelerators: AVM-based, and what happened to Classic ALZ-Bicep

You don't write all of this from scratch. Microsoft publishes **ALZ accelerators** that deploy the hierarchy, the archetype policies and the platform subscriptions, plus a bootstrap that creates the Git repo and pipelines for you. The state of play today:

- **Terraform**: the **Azure Verified Modules (AVM) for Platform Landing Zone** are generally available and are the **default** for the Terraform ALZ accelerator.
- **Bicep**: the AVM-based **"Bicep AVM"** platform landing zone is generally available and is the **default** for the Bicep accelerator.
- **ALZ-Bicep (Classic)** is **deprecated**. It was removed from the accelerator on **16 February 2026**, and its GitHub repository **archives on 16 February 2027**. If you deployed with Classic ALZ-Bicep, it keeps running (deployed resources don't disappear), but you'll get no fixes or new policies from that repo, so plan a migration to the AVM-based modules.

**The everyday analogy:** a fitted kitchen from a supplier who has discontinued your range. The cupboards still close and the oven still works, but no new doors or hinges are coming. You can live with it for a while; you can't extend it.

> **Boundary check:** an accelerator deploys the **platform**: hierarchy, archetype policies and platform subscriptions. It doesn't choose your IP plan, your regions or your exemptions, and it doesn't deploy your workloads. Pin the version of the policy library it uses and review each upgrade's diff like any other change, because a new library release can add a deny you didn't plan for.

```mermaid
timeline
  title ALZ tooling milestones
  15 July 2025 : Security management group announced
  2025 to 2026 : AVM platform landing zone modules reach GA for Terraform and Bicep
  16 February 2026 : Classic ALZ-Bicep removed from the accelerator
  16 February 2027 : Classic ALZ-Bicep repository archived
```

> **Watch out!** Older blogs and courses point to "ALZ-Bicep" or the much older `caf-enterprise-scale` Terraform module. Check the dates. For a new build today, start from the accelerator site and the AVM modules, and check the current docs for exact module names and versions; they change faster than this page.

## Boundaries and the Well-Architected lens

### When to use a full landing zone

Reach for the full ALZ hierarchy, with platform subscriptions and vending, when any of these is true:

- **More than a handful of workloads or teams.** Once you pass roughly five application teams, hand-built subscriptions drift apart.
- **Compliance evidence is required.** ISO 27001, SOC 2, the UK and EU regulators AetherCorp's customers answer to, or customer security questionnaires that ask "how do you prevent public storage?". Policy at management-group scope is evidence you can screenshot and export.
- **Hybrid connectivity.** Once there is a VPN or ExpressRoute to a datacentre like Leeds, a central hub and a central IP plan stop being optional.
- **Spend above the level where finance cares.** If Sunanda needs showback per product, subscriptions per product are the cheapest way to give it to her.

### When NOT to use the full thing

- **A single team with one or two apps** doesn't need four platform subscriptions and a Virtual WAN. You can deploy the same management-group hierarchy (it is free) with a **single platform subscription** that holds connectivity, management and identity together. The ALZ accelerators support that option; check the current docs for how it's configured. You keep the shape and grow into it.
- **A proof of concept** belongs in a Sandbox subscription, not a Corp landing zone.
- **Don't create extra tenants** to separate environments. Multiple tenants multiply identity, policy and tooling work. Microsoft's guidance is one tenant unless there is a hard legal, regulatory or sovereignty reason, or a dedicated test tenant for platform changes.
- **Don't add management groups for teams.** Add subscriptions.

```mermaid
quadrantChart
  title Isolation versus operating effort
  x-axis Low isolation --> High isolation
  y-axis Low operating effort --> High operating effort
  quadrant-1 Enterprise ALZ
  quadrant-2 Over-engineered
  quadrant-3 Wild West
  quadrant-4 Small-org ALZ sweet spot
  One subscription for everything: [0.1, 0.15]
  RG per environment in one sub: [0.25, 0.3]
  ALZ with one platform sub: [0.65, 0.35]
  Full ALZ with vending: [0.85, 0.7]
  MGs per team plus extra tenants: [0.6, 0.92]
```

### Hard boundaries and limits

All numbers below are what the docs said when this page was written. **Check the current limits** before you design near any of them.

- **Management-group depth:** six levels below the root, excluding the root and subscription levels. Realistic designs use three or four.
- **One parent each.** No multi-homing of subscriptions.
- **Root management group access:** nobody has it by default. A Global Administrator can **elevate access** to get User Access Administrator at the root. Treat that as a break-glass action, and alert on it.
- **Policy assignment at the Tenant Root Group** affects every subscription, including partner or test subscriptions in the tenant. Prefer the intermediate root.
- **Subscription limits** (resource groups per subscription, role assignments per subscription, regional vCPU quotas, ARM request throttling) are per subscription. They are a big reason to split busy workloads.
- **Cross-tenant moves** remove role assignments, break managed identities and require Key Vault tenant updates. Treat a tenant move as a migration, not a drag-and-drop.
- **Resource moves** between resource groups or subscriptions work for many but not all resource types, and some (for example, certain networking resources with dependencies) must move together. Check the per-type move support table first.
- **Budgets alert; they don't stop spending.** Only credit-based subscriptions have a hard spending limit. Use action groups to trigger automation if you really must shut things down.

> **Mini-challenge:** Sunanda asks for a hard cap: "Sandbox subscriptions must never spend more than their budget." You wire a budget at 100% to an action group that runs automation to stop everything. Why will she still sometimes see spend above the budget?

<details><summary>Answer</summary>

Cost data arrives with a delay (often hours), budget evaluation isn't continuous, and the automation itself takes time. Spend keeps accruing in the gap, and storage keeps costing money even after compute stops. Alert at 80% and act at 90% (illustrative), accept a small overrun, or use a credit-based offer where a real spending limit exists.

</details>

### The Well-Architected view

| Point | Pillar | Why |
|---|---|---|
| Separate subscriptions per workload and environment | **Reliability**, **Security** | Quotas, throttling and mistakes stay inside one blast radius. |
| Policy at the intermediate root, not per subscription | **Security**, **Operational Excellence** | One assignment covers subscriptions that don't exist yet; evidence for auditors. |
| Same policy for dev and prod | **Operational Excellence** | No surprises at release. |
| Subscriptions per product, mandatory tags by policy | **Cost Optimization** | Showback without spreadsheets. |
| Sandbox with budgets and no hub connectivity | **Security**, **Cost Optimization** | Experiments can't reach production or run up a bill. |
| Vending pipeline instead of tickets | **Operational Excellence**, **Performance Efficiency** | Teams get capacity in hours, consistently. |
| Flat hierarchy, archetypes by policy need | **Operational Excellence** | Re-orgs don't force policy rewiring. |
| Dedicated Security MG and subscription | **Security** | SIEM access separated from operational access. |

> 🔗 **Workload deep dive:** For the application-team view of "thirty teams each want their own subscriptions", see the Services track's [principal interview answer on governing subscriptions](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down) and its [least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius) section.

## AZ-305 decision matrix

### Organising subscriptions and scopes

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Apply the same policy to all current **and future** subscriptions" | Policy assignment on a **management group** | Per-subscription assignments miss new subscriptions and drift. |
| "Separate production from development, with the same guardrails" | **Separate subscriptions** under the **same** landing-zone MG | Resource groups share quotas, RBAC at subscription scope and blast radius; separate MGs invite different rules. |
| "Developers must experiment freely without touching corporate networks" | **Sandbox** MG with isolated subscriptions and budgets | A dev resource group inside a Corp subscription is still peered to the hub. |
| "Internet-facing apps need different rules from internal apps" | **Online** and **Corp** landing-zone MGs | One MG forces either "no public endpoints anywhere" or "public endpoints everywhere". |
| "Security team needs Sentinel access without platform Contributor" | **Security** MG and subscription under Platform | Putting Sentinel in the Management subscription mixes SIEM and operational access. |
| "Group resources that share a lifecycle and are deleted together" | **Resource group** | A subscription is too coarse; tags don't control lifecycle. |
| "Retire a workload safely with a cooling-off period" | Move its subscriptions to **Decommissioned** | Deleting straight away loses data before sign-off; leaving it in Corp keeps it writable. |

### Billing, tenant and identity

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Each division gets its own invoice" | **MCA billing profiles** (or **EA departments/accounts**) | Management groups don't produce invoices. |
| "Report cost per project across many subscriptions" | **Mandatory tags** enforced by policy, plus Cost Management views | Subscriptions alone can't split a shared subscription; tags without policy stay patchy. |
| "Alert when a team's monthly spend passes £X" | **Budget** at subscription or MG scope with an action group | Azure Advisor recommends; it doesn't alert on thresholds. |
| "Stop all spend at a hard limit" | Spending limits exist only on credit-based offers; otherwise a **budget plus automation** | A budget by itself only alerts. |
| "Users from an acquired company need access, keeping their identities" | **Entra B2B** collaboration into your tenant, or a cross-tenant design if mandated | Moving their subscriptions into your tenant drops their role assignments. |
| "Strict regulatory separation of identity" | A **separate tenant**, accepting the overhead | Management groups share one identity plane. |

### Rolling out landing zones

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Minimise administrative effort for a small IT team" | ALZ hierarchy with a **single platform subscription**, deployed by the accelerator | Four platform subscriptions and Virtual WAN are overhead with no payoff at that size. |
| "Teams must get compliant subscriptions within a day" | **Subscription vending** pipeline | Tickets and portal clicks are slow and inconsistent. |
| "Start a new landing zone deployment with IaC today" | The **AVM-based** accelerator, Bicep or Terraform | Classic ALZ-Bicep is deprecated and archives on 16 February 2027. |
| "Test policy changes before they hit production" | A **canary** MG hierarchy, ideally in a test tenant | Testing in the production hierarchy means testing on production. |

> **AZ-305 exam tip:** The exam loves "minimise administrative effort" and "least privilege" in the same question. Management-group scope minimises effort; Entra **groups**, not individuals, assigned at the **lowest scope that works** give least privilege. When in doubt, pick the answer that does both.

> **Mini-challenge:** AetherCorp's manufacturing division wants its own management group "so we can manage our own stuff". Their workloads are internal, connected to Leeds, and need exactly the Corp rules. What do you give them instead, and why?

<details><summary>Answer</summary>

Give them **subscriptions** under the existing `corp` management group, with their Entra groups assigned as Contributor on those subscriptions, a budget each, and their own invoice section in the MCA billing tree if finance wants a separate invoice. A new management group would only make sense if they needed **different policy**. Since they need exactly the Corp rules, a separate MG would duplicate assignments and drift over time. "Managing our own stuff" is an RBAC and billing need, not a policy need.

</details>

## Infrastructure as code

The hierarchy and the vending module are the most important code the platform team owns. Below are **shapes**, not drop-in modules. Property names and API versions are **shape only — check the current API version** in the Bicep and AzureRM docs. For a real build, start from the AVM-based accelerators and use these only to understand what they do.

### Bicep: the management-group hierarchy

Management groups are created at **tenant** scope. The deploying identity needs permission at the root (typically granted once, carefully, during bootstrap).

```bicep
// mg-hierarchy.bicep, shape only — check the current API version
targetScope = 'tenant'

@description('Prefix for the intermediate root, e.g. aether')
param prefix string = 'aether'

@description('Tenant root management group ID, which equals the tenant ID')
param tenantRootId string = tenant().tenantId

var children = [
  { name: 'platform',        parent: prefix }
  { name: 'landing-zones',   parent: prefix }
  { name: 'sandbox',         parent: prefix }
  { name: 'decommissioned',  parent: prefix }
  { name: 'identity',        parent: 'platform' }
  { name: 'management',      parent: 'platform' }
  { name: 'connectivity',    parent: 'platform' }
  { name: 'security',        parent: 'platform' }
  { name: 'corp',            parent: 'landing-zones' }
  { name: 'online',          parent: 'landing-zones' }
]

resource root 'Microsoft.Management/managementGroups@2023-04-01' = {
  name: prefix
  properties: {
    displayName: prefix
    details: { parent: { id: '/providers/Microsoft.Management/managementGroups/${tenantRootId}' } }
  }
}

// Level 2 first, then level 3: ARM needs parents to exist.
resource level2 'Microsoft.Management/managementGroups@2023-04-01' = [for c in filter(children, c => c.parent == prefix): {
  name: '${prefix}-${c.name}'
  properties: {
    displayName: c.name
    details: { parent: { id: root.id } }
  }
}]

resource level3 'Microsoft.Management/managementGroups@2023-04-01' = [for c in filter(children, c => c.parent != prefix): {
  name: '${prefix}-${c.name}'
  properties: {
    displayName: c.name
    details: { parent: { id: '/providers/Microsoft.Management/managementGroups/${prefix}-${c.parent}' } }
  }
  dependsOn: [ level2 ]
}]
```

### Bicep: a subscription vending module

The alias resource creates the subscription against a billing scope; a second deployment places it and configures it. In practice you'd use the AVM pattern module for subscription vending; check the AVM index for its current name and inputs.

```bicep
// sub-vend.bicep, shape only — check the current API version
targetScope = 'managementGroup'

param workload string            // e.g. logistics-tracking
@allowed([ 'prod', 'nonprod' ])
param environment string
@allowed([ 'corp', 'online', 'sandbox' ])
param archetype string
param billingScope string        // MCA invoice section or EA account resource ID
param contributorGroupId string  // Entra group object ID, never a user
param monthlyBudgetGbp int
param budgetContacts array
param tags object

var subName = 'sub-${workload}-${environment}'
var targetMg = archetype == 'sandbox' ? 'aether-sandbox' : 'aether-${archetype}'

module alias 'alias.bicep' = {           // alias.bicep has targetScope = 'tenant'
  name: 'alias-${subName}'
  scope: tenant()
  params: {
    aliasName: subName
    displayName: subName
    billingScope: billingScope
    workload: environment == 'prod' ? 'Production' : 'DevTest'
  }
}

// The new subscription ID only exists at run time. Bicep needs resource
// names and module scopes it can work out at the start (error BCP120),
// so hand the ID to a wrapper module as a parameter instead.
module setup 'sub-setup.bicep' = {       // sub-setup.bicep has targetScope = 'tenant'
  name: 'setup-${subName}'
  scope: tenant()
  params: {
    subscriptionId: alias.outputs.subscriptionId
    targetMg: targetMg
    subName: subName
    contributorGroupId: contributorGroupId
    monthlyBudgetGbp: monthlyBudgetGbp
    budgetContacts: budgetContacts
    tags: tags
  }
}
```

The wrapper places the subscription and applies the baseline. Inside it the ID is a parameter, so both uses are allowed (the Azure Verified Modules subscription-vending module uses the same trick):

```bicep
// sub-setup.bicep, shape only — check the current API version
targetScope = 'tenant'
param subscriptionId string
param targetMg string
param subName string
param contributorGroupId string
param monthlyBudgetGbp int
param budgetContacts array
param tags object

resource placement 'Microsoft.Management/managementGroups/subscriptions@2023-04-01' = {
  name: '${targetMg}/${subscriptionId}'
}

module baseline 'sub-baseline.bicep' = {  // targetScope = 'subscription'
  name: 'baseline-${subName}'
  scope: subscription(subscriptionId)
  params: {
    contributorGroupId: contributorGroupId
    monthlyBudgetGbp: monthlyBudgetGbp
    budgetContacts: budgetContacts
    tags: tags
  }
  dependsOn: [ placement ]
}
```

The `alias.bicep` module is short:

```bicep
// alias.bicep, shape only — check the current API version
targetScope = 'tenant'
param aliasName string
param displayName string
param billingScope string
@allowed([ 'Production', 'DevTest' ])
param workload string

resource sub 'Microsoft.Subscription/aliases@2021-10-01' = {
  name: aliasName
  properties: {
    displayName: displayName
    billingScope: billingScope
    workload: workload
  }
}
output subscriptionId string = sub.properties.subscriptionId
```

And `sub-baseline.bicep` assigns the group, sets the budget and tags the subscription:

```bicep
// sub-baseline.bicep, shape only — check the current API version
targetScope = 'subscription'
param contributorGroupId string
param monthlyBudgetGbp int
param budgetContacts array
param tags object
param budgetStart string = '2027-01-01'

var contributorRoleId = 'b24988ac-6180-42a0-ab88-20f7382dd24c' // built-in Contributor

resource ra 'Microsoft.Authorization/roleAssignments@2022-04-01' = {
  name: guid(subscription().id, contributorGroupId, contributorRoleId)
  properties: {
    principalId: contributorGroupId
    principalType: 'Group'
    roleDefinitionId: subscriptionResourceId('Microsoft.Authorization/roleDefinitions', contributorRoleId)
  }
}

resource budget 'Microsoft.Consumption/budgets@2023-05-01' = {
  name: 'monthly'
  properties: {
    category: 'Cost'
    amount: monthlyBudgetGbp
    timeGrain: 'Monthly'
    timePeriod: { startDate: budgetStart }
    notifications: {
      actual80: { enabled: true, operator: 'GreaterThan', threshold: 80, contactEmails: budgetContacts }
      forecast100: { enabled: true, operator: 'GreaterThan', threshold: 100, thresholdType: 'Forecasted', contactEmails: budgetContacts }
    }
  }
}

resource subTags 'Microsoft.Resources/tags@2021-04-01' = {
  name: 'default'
  properties: { tags: tags }
}
```

A `.bicepparam` file per request keeps each vending decision reviewable:

```bicep
// logistics-tracking-prod.bicepparam, shape only
using './sub-vend.bicep'
param workload = 'logistics-tracking'
param environment = 'prod'
param archetype = 'corp'
param billingScope = '/providers/Microsoft.Billing/billingAccounts/<id>/billingProfiles/<id>/invoiceSections/<logistics>'
param contributorGroupId = '<entra-group-object-id>'
param monthlyBudgetGbp = 6000
param budgetContacts = [ 'logistics-leads@aethercorp.example' ]
param tags = { costCentre: 'CC-LOG-01', owner: 'logistics', environment: 'prod', dataClassification: 'confidential' }
```

### Terraform: the same hierarchy

With AzureRM 5.x, remember that **no resource providers are registered automatically by default**. Your vending module must register the providers each new subscription needs (or use the provider's registration settings). Check the AzureRM 5 upgrade guide.

```hcl
# mg-hierarchy.tf, shape only — check the AzureRM provider docs
variable "prefix" {
  type    = string
  default = "aether"
}

data "azurerm_client_config" "current" {}

resource "azurerm_management_group" "root" {
  name                       = var.prefix
  display_name               = var.prefix
  parent_management_group_id = "/providers/Microsoft.Management/managementGroups/${data.azurerm_client_config.current.tenant_id}"
}

locals {
  level2 = ["platform", "landing-zones", "sandbox", "decommissioned"]
  level3 = {
    identity     = "platform"
    management   = "platform"
    connectivity = "platform"
    security     = "platform"
    corp         = "landing-zones"
    online       = "landing-zones"
  }
}

resource "azurerm_management_group" "l2" {
  for_each                   = toset(local.level2)
  name                       = "${var.prefix}-${each.key}"
  display_name               = each.key
  parent_management_group_id = azurerm_management_group.root.id
}

resource "azurerm_management_group" "l3" {
  for_each                   = local.level3
  name                       = "${var.prefix}-${each.key}"
  display_name               = each.key
  parent_management_group_id = azurerm_management_group.l2[each.value].id
}
```

For real deployments, the AVM ALZ pattern module and the ALZ provider library deploy the hierarchy **and** the archetype policies together. Check the accelerator docs for the current module source and version.

### Terraform: a vending module call

```hcl
# vending.tf, shape only — check the AzureRM and lz-vending module docs
variable "requests" {
  type = map(object({
    archetype       = string
    environment     = string
    billing_scope   = string
    contributor_grp = string
    budget_gbp      = number
    tags            = map(string)
  }))
}

resource "azurerm_subscription" "this" {
  for_each          = var.requests
  alias             = "sub-${each.key}"
  subscription_name = "sub-${each.key}"
  billing_scope_id  = each.value.billing_scope
  workload          = each.value.environment == "prod" ? "Production" : "DevTest"
  tags              = each.value.tags
}

resource "azurerm_management_group_subscription_association" "this" {
  for_each            = var.requests
  management_group_id = azurerm_management_group.l3[each.value.archetype].id   # sandbox lives in l2; map it in real code
  subscription_id     = "/subscriptions/${azurerm_subscription.this[each.key].subscription_id}"
}

resource "azurerm_role_assignment" "contrib" {
  for_each             = var.requests
  scope                = "/subscriptions/${azurerm_subscription.this[each.key].subscription_id}"
  role_definition_name = "Contributor"
  principal_id         = each.value.contributor_grp
  principal_type       = "Group"
}

resource "azurerm_consumption_budget_subscription" "monthly" {
  for_each        = var.requests
  name            = "monthly"
  subscription_id = "/subscriptions/${azurerm_subscription.this[each.key].subscription_id}"
  amount          = each.value.budget_gbp
  time_grain      = "Monthly"
  time_period { start_date = "2027-01-01T00:00:00Z" }
  notification {
    operator       = "GreaterThan"
    threshold      = 80
    contact_groups = []
    contact_emails = ["platform-finops@aethercorp.example"]
  }
}
```

Microsoft also publishes a Terraform landing-zone vending module (`lz-vending`) that wraps all of this, including the spoke network and hub peering. Check the Terraform Registry for its current name and inputs before you adopt it.

> **Mini-challenge:** a team submits a request with `archetype = "sandbox"` to the Terraform vending code above. What does `terraform plan` say, and what's the cleanest fix?

<details><summary>Answer</summary>

It fails with an invalid-index error on the management-group association: `sandbox` lives in `azurerm_management_group.l2`, not in `l3`, so `l3["sandbox"]` doesn't exist. The code's own comment warns about it. The clean fix is a single local map from archetype to management-group ID, built from both `l2` and `l3`, and a `validation` block on the variable so a bad archetype fails at input, not halfway through a plan.

</details>

### Azure CLI: the same moves by hand

Useful for learning and for one-off fixes; never the system of record.

```bash
# Shape only — check current az CLI flags
# Create the intermediate root and a child
az account management-group create --name aether --display-name "aether"
az account management-group create --name aether-landing-zones \
  --display-name "landing-zones" --parent aether
az account management-group create --name aether-corp \
  --display-name "corp" --parent aether-landing-zones

# Create a subscription with an alias against an MCA invoice section
az account alias create --name sub-logistics-tracking-prod \
  --display-name sub-logistics-tracking-prod \
  --billing-scope "/providers/Microsoft.Billing/billingAccounts/<id>/billingProfiles/<id>/invoiceSections/<id>" \
  --workload Production

# Move it under corp
az account management-group subscription add --name aether-corp \
  --subscription <subscription-id>

# See the tree you built
az account management-group show --name aether --expand --recurse -o table
```

### Guardrails checklist

- [ ] An **intermediate root** management group exists under the Tenant Root Group, and broad policies are assigned there, not at the root.
- [ ] The **default management group** for new subscriptions is set to Sandbox or a quarantine group, and creating management groups requires explicit permission.
- [ ] The hierarchy is **flat** (three or four levels) and every management group exists because of a **policy difference**.
- [ ] Platform subscriptions exist for **Identity, Management, Connectivity and Security** (or one combined platform subscription for a small org, by design).
- [ ] Corp and Online landing zones have distinct, documented archetypes.
- [ ] **Sandbox** subscriptions have budgets, no hub connectivity and an expiry.
- [ ] **Decommissioned** denies new resources, and there's a written cooling-off period before cancellation.
- [ ] Prod and non-prod for a workload are **separate subscriptions** under the **same** archetype.
- [ ] Subscriptions are created only by the **vending pipeline**, from reviewed request files.
- [ ] Role assignments go to **Entra groups**, at the lowest scope that works; nobody holds standing Owner at MG scope (Chapter 2 adds PIM).
- [ ] Mandatory tags are **enforced and inherited by policy** (Chapter 2), not by hope.
- [ ] Every subscription has a **budget** with forecast alerts.
- [ ] Elevated access at the root is alerted on and reviewed.
- [ ] New builds use the **AVM-based** accelerator; any Classic ALZ-Bicep estate has a migration plan before 16 February 2027.

## War stories

> **War story:** *The subscription that wasn't anywhere.* A retailer had a beautiful management-group hierarchy with strict Corp policies. Six months later a security review found 14 subscriptions with public storage, open RDP and no diagnostics. They had been created by a marketing agency on a partner billing account and associated with the company tenant. They had landed, by default, under the **Tenant Root Group**, where none of the intermediate-root policies applied. Nobody had changed the default management group setting. The fix took ten minutes: set the default to a quarantine management group with a deny-almost-everything archetype, then move the 14 subscriptions through vending properly. The lesson: your hierarchy only governs the subscriptions that are **in** it.

> **War story:** *The org-chart hierarchy.* A manufacturer modelled its management groups on its org chart: Group, then Division, then Business Unit, then Department, then Environment. That's five levels before a single subscription. A year later a re-org merged two divisions. Moving subscriptions between branches changed which policies applied, three teams lost their network policy exemptions mid-quarter, and two production deployments failed on a Friday. They flattened to an ALZ-shaped hierarchy (intermediate root, Platform, Landing zones with Corp and Online, Sandbox, Decommissioned) and moved "division" into tags and billing invoice sections, where it belonged. The next re-org was a spreadsheet change.

> **War story:** *The acquisition move.* After acquiring a smaller logistics firm, a company moved the acquired firm's subscriptions into its own tenant with a "change directory" operation on a Friday evening. Every role assignment inside those subscriptions disappeared, as documented. Managed identities stopped authenticating, Key Vault access policies referenced the old tenant ID, and two apps' Entra app registrations stayed behind in the old tenant. The weekend became a rebuild. The fix next time: inventory identities and role assignments first, script their recreation, move in waves, and decide up front whether a cross-tenant period with B2B access is safer than an immediate move.

### How AetherCorp got there

You don't migrate 300 engineers' worth of resources in a weekend. Here is how the first quarter actually ran.

```mermaid
timeline
  title AetherCorp landing zone, first quarter
  Week 1 : Bhuvan's storage account fixed : Default management group set to quarantine : Intermediate root and ALZ hierarchy deployed empty
  Week 2 : Platform subscriptions vended for management, connectivity, identity and security : Central Log Analytics workspace live
  Week 3 : Vending pipeline live : First Sandbox subscriptions for the proof-of-concept teams
  Month 1 : Corp and Online archetype policies in audit mode : Owner count cut from 38 to 4 with PIM
  Month 2 : First wave of workloads moved from AetherCorp-Prod into landing zones
  Month 3 : Policies switched from audit to deny : AetherCorp-Prod moved to decommissioned
```

The order matters. You build the **empty** hierarchy first, because it costs nothing and governs new subscriptions immediately. You put policies in **audit** first so you can see what would break. Then you move workloads in waves, starting with the ones that have the fewest dependencies, and only then switch to **deny**. Switching to deny doesn't touch what already exists: non-compliant resources stay where they are and only their next change is blocked, so the audit-mode findings list is your clean-up backlog, not something deny will do for you. Bhuvan, incidentally, helped write the Sandbox archetype. Nobody knows better what a developer needs from a sandbox than the developer whose proof of concept caused the incident.

## Interview corner

**Q1. Walk me through the Azure resource hierarchy and what inherits.**
Tenant, then root management group, then management groups (up to six levels), then subscriptions, resource groups and resources. RBAC role assignments, policy assignments and locks inherit downwards. Tags don't inherit; you enforce or copy them with policy. Budgets aggregate spend from below but create nothing in children. More in the [Tier 1 interview bank](#az-interview-tier1).

**Q2. Why does ALZ separate prod and dev by subscription rather than by management group?**
Subscriptions isolate quotas, throttling, RBAC and blast radius. Keeping prod and non-prod under the **same** archetype means both face the same policies, so a deployment that passes in dev won't fail on a policy it never saw. Separate MGs invite different rules and drift. More in the [Tier 2 interview bank](#az-interview-tier2).

**Q3. A 40-person company wants a landing zone. What do you deploy?**
The same ALZ management-group hierarchy (it's free) with a single combined platform subscription, a handful of landing-zone subscriptions vended by a simple pipeline, policies at the intermediate root, and no Virtual WAN unless the network needs it. Grow into separate Identity, Management, Connectivity and Security subscriptions when the team and the risk justify it. Scenario practice is in the [Tier 3 interview bank](#az-interview-tier3).

**Q4. What is the Security management group and why was it added?**
Announced in July 2025, it sits under Platform alongside Identity, Management and Connectivity. It holds a Security subscription for Microsoft Sentinel and other security tooling, which separates SIEM access from operational access to the Management subscription. Existing landing zones can adopt it optionally.

**Q5. How does the billing account relate to the tenant and the management groups?**
Three separate trees. The tenant authenticates, the management-group tree governs, and the billing account (EA enrollment, departments and accounts; or MCA billing profiles and invoice sections) pays. A subscription has one of each relationship, and you can change the MG or invoice section without touching the others. Moving tenants is the disruptive one.

## Check your understanding

1. A tag `costCentre: CC-LOG-01` is set on a resource group. Does the storage account inside carry it?

<details><summary>Answer</summary>

No. Tags don't inherit. Use a `modify` policy to copy it down, or Cost Management tag inheritance if you only need it in cost data.

</details>

2. Finance wants separate invoices per division; security wants one rulebook for all of them. Which trees do you change?

<details><summary>Answer</summary>

Billing (MCA billing profiles or invoice sections) for the invoices. Leave the management-group tree alone; all internal subscriptions stay under `corp`.

</details>

3. What happens to a subscription created by an invoice section owner if nobody changed the default management group?

<details><summary>Answer</summary>

It lands under the Tenant Root Group and misses every policy on the intermediate root. Set the default to a quarantine or sandbox group.

</details>

4. Production and development for the carrier-tracking API: separate resource groups, separate subscriptions, or separate management groups?

<details><summary>Answer</summary>

Separate subscriptions under the **same** management group: isolated quotas, access and blast radius, identical rules.

</details>

5. A `CanNotDelete` lock sits on a storage account. Can someone delete the blobs inside?

<details><summary>Answer</summary>

Yes, if they have data-plane rights. Locks only guard control-plane operations. Protect the data with soft delete, versioning or immutability.

</details>

6. You're starting a new landing zone in Bicep today. Classic ALZ-Bicep or the AVM-based accelerator?

<details><summary>Answer</summary>

The AVM-based accelerator. Classic ALZ-Bicep left the accelerator on 16 February 2026 and its repository archives on 16 February 2027.

</details>

## Key takeaways

- The hierarchy is **tenant → management groups → subscriptions → resource groups → resources**, and every rule on the path to a resource applies at once.
- **RBAC, policy and locks inherit**; **tags don't**; **budgets aggregate** and only alert.
- **Identity, billing and management** are three separate trees. Invoices come from the billing tree; rules come from the management-group tree.
- The **subscription** is the unit of billing, scale, blast radius and policy targeting. Separate prod and dev by subscription, under the same archetype.
- **ALZ today**: intermediate root; Platform with Identity, Management, Connectivity and **Security**; Landing zones with **Corp** and **Online**; **Sandbox**; **Decommissioned**.
- Create management groups for **policy differences**, never for org charts.
- **Subscription vending** makes governed subscriptions a self-service product delivered by a pipeline.
- New builds use the **AVM-based** Bicep or Terraform accelerators. **Classic ALZ-Bicep** left the accelerator on 16 February 2026 and archives on **16 February 2027**.
- Small orgs keep the same hierarchy with fewer platform subscriptions; the shape scales, the cost doesn't.

Next: [Chapter 2](#az-governance-policy) puts the rules on the tree, with Azure Policy, RBAC, PIM and deployment stacks. Return to the [AetherCorp story](#az-story) or the [AZ-305 cheat sheet](#az-cheatsheet) any time.

## Sources

- Microsoft Learn, Cloud Adoption Framework, Azure landing zones: https://learn.microsoft.com/azure/cloud-adoption-framework/ready/landing-zone/
- Microsoft Learn, CAF design areas: https://learn.microsoft.com/azure/cloud-adoption-framework/ready/landing-zone/design-areas
- Microsoft Learn, resource organisation and management groups: https://learn.microsoft.com/azure/governance/management-groups/overview
- Microsoft Learn, subscription vending: https://learn.microsoft.com/azure/cloud-adoption-framework/ready/landing-zone/design-area/subscription-vending
- Microsoft Learn, Azure subscription and service limits: https://learn.microsoft.com/azure/azure-resource-manager/management/azure-subscription-service-limits
- Microsoft Learn, billing accounts (EA and MCA): https://learn.microsoft.com/azure/cost-management-billing/manage/view-all-accounts
- Azure Landing Zones docs and what's new (Security management group, accelerators): https://azure.github.io/Azure-Landing-Zones/ and https://azure.github.io/Azure-Landing-Zones/whats-new/
- Microsoft Tech Community, the Security management group announcement: https://techcommunity.microsoft.com/blog/azuregovernanceandmanagementblog/-/4433287
- Microsoft Tech Community, Bicep AVM for platform landing zone: https://techcommunity.microsoft.com/blog/azuretoolsblog/release-of-bicep-azure-verified-modules-for-platform-landing-zone/4487932
- ALZ-Bicep (Classic) repository and deprecation notice: https://github.com/Azure/ALZ-Bicep
- Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- Azure Architecture Center: https://learn.microsoft.com/azure/architecture/
- AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
- Azure Verified Modules: https://azure.github.io/Azure-Verified-Modules/
