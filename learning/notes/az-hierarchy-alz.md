---
title: Chapter 1 · Resource hierarchy, management groups and landing zones
track: Azure Infrastructure
date: 2026-12-02
summary: How AetherCorp went from one "Wild West" subscription with a public storage account to an Azure Landing Zone, covering the four-level resource hierarchy and what really inherits, the current ALZ management-group design with the Security management group, subscriptions as the unit of scale, billing and blast radius, subscription vending, the CAF design areas, the AVM-based accelerators and the Classic ALZ-Bicep archive, plus Bicep and Terraform shapes for a hierarchy and a vending module.
---

"How many of these do we have?" somebody asks. It's an easy question, and everybody in the room looks at somebody else. After this chapter, you can design one tree for everything that you build in Azure, and you know where in that tree a rule belongs.

## Learning objectives

After reading this page, you'll be able to:

- Name the levels of the Azure hierarchy from tenant to resource
- Explain what is inherited down the tree and what isn't
- Design management groups around policy differences
- Explain what an Azure Landing Zone and subscription vending are

## In short

Everything you build in Azure sits in one tree. From top to bottom it has these levels:

1. A **Microsoft Entra tenant**. This is the identity boundary (where your users live).
2. A **root management group**. A management group is a folder for subscriptions.
3. Your own **management groups**.
4. **Subscriptions** (containers with their own bill and limits).
5. **Resource groups** (folders for related resources).
6. **Resources** (the actual services, such as a database).

Access (RBAC), guardrails (Azure Policy, rules that block or check) and resource locks pass **down** the tree. Costs add **up** the tree. If you design the tree well in week 1, you put each rule in the right place once. If you design it badly, you spend years writing exceptions.

An **Azure Landing Zone (ALZ)** is Microsoft's recommended and tested design for that tree, plus shared platform services. These services are a hub network, central logging and identity services. Since July 2025 there is also a **Security** management group for Sentinel and other security tools.

Application teams get **subscriptions** that are already connected to the network, logging and governed. A pipeline delivers them (**subscription vending**), not a ticket.

This chapter covers:

- the four-level hierarchy (tree), its scopes, and the surprising list of things that **do not** inherit (pass down), such as tags;
- how the Entra tenant, the billing account (EA or MCA) and the management-group tree relate. They are three different trees;
- the ALZ reference design today: Platform (Identity, Management, Connectivity, Security), Landing zones (Corp, Online), Sandbox and Decommissioned;
- why the **subscription** is the unit of scale, billing and blast radius (how far damage can spread);
- subscription vending, the eight CAF design areas, and the AVM-based Bicep and Terraform accelerators that replaced Classic ALZ-Bicep;
- how to use the same design for a 40-person company and for AetherCorp's 300 engineers;
- Bicep and Terraform shapes for a management-group hierarchy and a vending module.

The Enterprise Architecture track explains *why* we govern (who decides, principles, how the team works). See its [governance chapter](#ea-governance) and [FinOps chapter](#ea-finops). This chapter explains *how*: the Azure features that enforce those decisions.

## Words you need

| Word | Simple meaning |
|---|---|
| Tenant | Your organisation's own area in Microsoft Entra ID, with its users |
| Management group | A folder that holds subscriptions so rules can apply to all of them |
| Subscription | A container with its own bill, limits and access |
| Resource group | A folder for resources that live and die together |
| Scope | The level where you attach a rule or role |
| RBAC | Role-based access control: who can do what |
| Azure Policy | Rules that check or block resources |
| Inherit | A child level gets the rule from its parent |
| Blast radius | How much can be damaged by one mistake or attack |
| Landing zone | A prepared, governed subscription for an application |
| Vending | A pipeline that creates ready subscriptions on request |
| Tag | A label (name and value) on a resource |
| ARM | Azure Resource Manager, the service that handles all create and change requests |

## The outage or audit blocker

You can close one open container in five minutes. The question after it needs the rest of this chapter.

### Week 1: the storage account with a public front door

On your first Monday, a security researcher's email told AetherCorp about an open container. You know that morning from [the first page of the track](#az-story/h-week-1-the-monday-the-internet-found-us). By 9:30 the container was private.

Now it is Tuesday, 12:40. It is your second day, and you still do not know where the coffee machine is. Sanjay, the security architect, sends you the researcher's email again. This time he has added one line: "How many more of these do we have?"

You look once more at the one that you know. Eight months ago, Amit, one of the application developers, ran a pilot (a small trial) with a partner. The partner had to download an export, and their tool could not use SAS tokens (temporary access keys).

So he created the storage account `aetherprodexports` in the portal and allowed anonymous (no sign-in) blob access, for an afternoon. Then the pilot was cancelled, and the container was forgotten.

It held about 3,000 CSV files: shipment lists with delivery addresses, contact names and phone numbers. There was no password, no token and no sign-in. Anyone could list the files and read them. Two contract renewals now depend on what you say next.

So Sanjay's question is a fair one. Nobody can answer it, because of what you find when you open the portal. Count how many different things share one box:

```mermaid
flowchart TB
  subgraph tenant["Entra tenant aethercorp.onmicrosoft.com"]
    subgraph sub["Subscription AetherCorp-Prod"]
      rg1["rg-logistics-api<br/>production"]
      rg2["rg-amit-pilot<br/>Storage Account, public until Monday"]
      rg3["rg-dw-test<br/>forgotten SQL VM"]
      rg4["rg-network<br/>3 Virtual Networks, overlapping CIDRs"]
      rg5["rg-shared<br/>Key Vault with 140 secrets"]
    end
  end
  owners["41 people with Owner<br/>at subscription scope"] --> sub
  bill["One invoice line<br/>no cost split"] --> sub
```

These are five of about 140 resource groups. All of them, with around 2,400 resources, sit in one subscription, called `AetherCorp-Prod`. It holds production, development, test, small trials and a forgotten SQL Server VM.

Forty-one people have **Owner** (full control) on the whole subscription, because Owner was the only role that "always worked". Three of them are former contractors, and they lose it first. There are no management groups. The only Azure Policy assignments are the built-in Microsoft Defender for Cloud defaults.

Seema, the finance controller, joins the afternoon call. For six months she has tried to split the Azure bill between the logistics product, the manufacturing product and internal IT. She cannot do it.

Everything is in one subscription, and fewer than a third of the resources have a `costCentre` tag. She also says that last quarter's bill had a data-transfer line that she still cannot explain. (In month 7 the problem comes back, much bigger. [Chapter 8](#az-cost) tells that story.)

Sandeep, the CIO, has a different worry. AetherCorp's two biggest EU customers want proof of ISO 27001-aligned cloud controls (matching that security standard) before they renew. "I need to show an auditor that a developer *cannot* do what Amit did," he says. "Not that we've asked them nicely."

> **Aha!** Amit did nothing that the platform blocked. A storage account that allows anonymous access is a valid Azure resource. The failure is not one person. The tree has no branches and no rules on it, and 41 people have the keys to all of it.

### Why "just add a policy" doesn't work yet

Sanjay first wants to assign the built-in policy that denies anonymous blob access. You stop him, gently. Suppose you assign it to the whole subscription today. It also hits the three old apps in `rg-logistics-api`. It turns out that they serve public product images from blob storage.

With one subscription, every rule applies to everything or nothing. You cannot have:

- strict rules for internal systems and different rules for public systems;
- a relaxed test area for Amit's next proof of concept;
- a separate bill for each product.

To have **different rules for different things**, you need **different places to put the rules**. A resource hierarchy and a landing zone give you those places. The rest of this chapter shows how to design them.

**The everyday analogy:** imagine one light switch for a whole house. If you switch it off, the kitchen goes dark during dinner. If you leave it on, nobody upstairs can sleep. A better switch does not fix this. One switch per room does.

**A worked example: what Sanjay's policy would have done on Tuesday.** This is the same built-in "deny anonymous blob access" policy. It is assigned on `AetherCorp-Prod` and applied to what exists today:

| Resource | What happens | Outcome |
|---|---|---|
| A new public storage account from Amit's next proof of concept | The `PUT` (create request) is denied before it reaches the storage provider | Good: prevented |
| `aetherprodexports`, if nobody had closed it on Monday | The next scan marks it non-compliant (breaking the rule). Nothing is changed or deleted | It stays public until someone fixes it by hand |
| The image accounts behind the three old apps in `rg-logistics-api` | They are marked non-compliant. The next pipeline run that deploys them again with public access on is **denied** | The next product-image release fails, probably on a busy day |

> **Boundary check:** a deny policy only checks future changes made through the control plane (the management side). It does not fix what is already deployed. It does not cancel URLs or SAS tokens (signed access links) that people already have. And with one subscription, it cannot treat one app differently from another.

> **Mini-challenge:** Sanjay suggests a quicker fix. Put a `ReadOnly` resource lock on the whole `AetherCorp-Prod` subscription until the hierarchy exists. What does that stop? What does it not stop? What breaks?

<details><summary>Answer</summary>

It stops control-plane writes and deletes. So nobody can create a new public storage account.

It does **not** stop data-plane (actual data) access. If a second forgotten container is public, anyone can still read it, because the lock never sees blob reads.

It also breaks almost everything else. There are no deployments and no scaling. Some operations that look like reads are really `POST`s, such as listing storage keys, and they fail too.

It is a freeze, not a guardrail. Close an open container by hand at once, like the one on Monday. Then build the places for rules this week.

</details>

> **Watch out!** The real audit problem is not the public storage account. You can fix that in five minutes. The problem is that you cannot prove it will not happen again. Auditors ask for **preventive controls with evidence**. That means policy assignments at a scope that covers every subscription, including ones that do not exist yet.

## How Azure does it under the hood

A rule needs a place. So first you look at the places, and then at what passes down from one to the next.

### The control plane: one front door for every change

**In plain English:** Azure has two kinds of request.

- "Change the thing" (create, configure, delete). It goes through one central service that checks the rules.
- "Use the thing" (read a file, run a query). It goes straight to the thing.

Almost all governance happens on the first path.

Every management action in Azure ends as an HTTPS request to **Azure Resource Manager (ARM)** at `management.azure.com`. This is true in the portal, with `az`, with Bicep or with Terraform. ARM is the **control plane**.

It decides whether you may create, change or delete something. Then it sends the request to the right **resource provider** (the service that does the work, such as `Microsoft.Storage` or `Microsoft.Network`).

Reading a blob, querying a database or calling a Function is a **data-plane** action. It goes to the resource's own address (`aetherprodexports.blob.core.windows.net`), not through ARM. This difference matters for the whole track:

- **Azure RBAC** has control-plane actions (`Microsoft.Storage/storageAccounts/write`). For some services it also has data-plane `DataActions` (read a blob).
- **Azure Policy** checks control-plane requests. It can stop someone *creating* a storage account that allows public access. It does not check each blob read. (A few resource-provider modes, such as the Key Vault and Kubernetes modes, can check data-plane objects. Chapter 2 covers them.)
- **Resource locks** block only control-plane writes and deletes. A `CanNotDelete` lock on a storage account does not stop someone deleting the blobs inside it.

You have now fixed the hierarchy. Amit's colleague tries to create another public storage account. This is what happens:

```mermaid
sequenceDiagram
  participant Coder as Developer
  participant Entra as Microsoft Entra ID
  participant ARM as Azure Resource Manager
  participant Pol as Azure Policy engine
  participant RP as Microsoft.Storage provider
  Coder->>Entra: Sign in and get a token for management.azure.com
  Entra-->>Coder: Access token with object ID and groups
  Coder->>ARM: PUT storageAccounts/aetherexports2 with allowBlobPublicAccess true
  ARM->>ARM: Authorise against role assignments and deny assignments at every scope above
  ARM->>ARM: Check resource locks on the parent scopes
  ARM->>Pol: Evaluate every policy assignment inherited at this scope
  Pol-->>ARM: Deny, effect from the Corp landing zone initiative
  ARM-->>Coder: 403 RequestDisallowedByPolicy with the non-compliance message
  Note over RP: The resource provider never sees the request
```

Microsoft does not promise the order of checks inside ARM (authorisation, locks, policy). The important point is that **every check looks at every scope above the target**. That means the resource group, the subscription, and every management group up to the root. This is inheritance.

**The everyday analogy:** a bank branch. To open a new safe-deposit box, change who may open it, or close it, you go to the manager's desk. There the bank checks your ID and its rules. But once you have the key, you open your box without the manager. ARM is the manager's desk. The blob address is the box.

But your box at the bank has one kind of key, and Azure has several: Entra data roles, account keys and SAS tokens. The last two skip Entra completely. A bank would never allow that.

> **Boundary check:** everything in this chapter controls the **front door**. It can stop someone creating or changing a resource. It cannot see who reads a blob with a key they already have. For data you need data-plane controls: turn off shared-key access where the service allows it, use Entra-only sign-in, use private endpoints, and log access.

**Edge cases and exceptions:**

- **Keys and SAS tokens still work after the fix.** Turning off anonymous access on `aetherprodexports` does not cancel a SAS URL that someone emailed last month. Rotate (replace) the account keys, which cancels account-key SAS tokens. Prefer user-delegation SAS, which is backed by Entra.
- **Some "reads" are writes to ARM.** Listing storage keys is a `POST`, so a `ReadOnly` lock blocks it. Tools that fetch keys in the background then break in confusing ways.

### The four levels, and the tree above them

Microsoft describes "four levels of management scope": **management groups, subscriptions, resource groups and resources**. The tenant sits above them. Billing sits beside them.

**In plain English:** the levels are boxes inside boxes. A rule on a box applies to everything inside it, at any depth. You choose which box each thing goes in. That choice decides which rules it gets.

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

- **A tenant has exactly one root management group.** The portal calls it "Tenant Root Group". Its ID is the tenant ID. You cannot move or delete it.
- **Management groups can contain other management groups.** Microsoft documents up to six levels below the root, not counting the root or the subscription level. The limit is around 10,000 management groups per tenant. Check the current limits page before you design close to either limit. You should not get close.
- **Each management group or subscription has exactly one parent.** It is a tree, not a network. A subscription cannot be under "Corp" and "Finance" at the same time.
- **A subscription trusts exactly one tenant** for identity. If you move it to another tenant, every role assignment inside it is removed (see the war stories).
- **A subscription has exactly one billing owner.** The billing tree (Enterprise Agreement or Microsoft Customer Agreement) is separate from the management-group tree. More on that below.
- **A resource group lives in one subscription.** A resource lives in exactly one resource group. The resource group has a location, but only for its metadata (data about the group). The resources inside can be in any region.

Think of it like this:

- The tenant is the **country**. It issues passports (identities).
- Management groups are **states and counties**. They make laws for everything inside them.
- Subscriptions are **properties** with their own utility bill and fence.
- Resource groups are **rooms** that you furnish and empty together.
- Resources are the **furniture**.

Laws pass down from state to county to property. The bills add up the other way. But each bill goes to whoever signed the utility contract, which may not be the county.

You can sell a real property to a neighbour and keep its furniture. But if you move a subscription to another **tenant**, its role assignments are removed. That is like the new country cancelling every key to the house on arrival.

> **Boundary check:** the tree is strict. Each item has one parent. The depth has a documented limit. You cannot rename management-group IDs (only display names change). Design the shape you will want in five years. You can move things later, but it always costs something.

**Edge cases and exceptions:**

- **A resource group's region matters more than it seems.** It stores the group's metadata. If that region has an outage, you may not be able to update resources in the group, even in a healthy region. Keep each resource group in the same region as its resources.
- **After a move, policy results are not instant.** Compliance results take a while to update. For a short time the dashboards show the old picture. So do not take screenshots for an auditor just after a reorganisation.

### What inherits, and what doesn't

People often get this table wrong, in interviews and in production.

**In plain English:** permissions, guardrails and locks are **passed down** to everything below them. Tags (labels) and spending limits are **not**. Budgets only add up what is below them and send emails.

| Thing | Set at | Flows down? | Notes |
|---|---|---|---|
| Azure RBAC role assignment | MG (management group), subscription, RG (resource group), resource | **Yes**, and grants add up | You cannot remove an inherited grant lower down. Only a deny assignment blocks it, and you cannot write those directly (Chapter 2). |
| Azure Policy assignment | MG, subscription, RG | **Yes** | Leave out a child with `notScopes` or an **exemption**. Never delete the parent assignment for this. |
| Resource lock | Subscription, RG, resource | **Yes** | A lock on a resource group applies to every resource in it. |
| Deployment stack deny settings | MG, subscription, RG | To managed resources, and optionally child scopes | Chapter 2. |
| Budget | MG, subscription, RG | **No**, it **adds up** spend | A budget on an MG watches the total spend below it. It creates no budgets in children and never stops anything. |
| Tags | Subscription, RG, resource | **No** | A tag on a resource group does **not** appear on its resources. You need a `modify` policy. Cost Management's tag inheritance setting works for cost data only. |
| Diagnostic settings | Resource | **No** | You enforce them with `deployIfNotExists` policies. |
| Microsoft Defender for Cloud plans | Subscription | Set per subscription | Usually enforced with policy on an MG. |

> **Aha!** "Tags inherit" is the most common wrong answer in AZ-305 practice tests and real design reviews. Tags do not inherit. Seema's missing `costCentre` tags are not a people problem. Nothing in the platform adds them. Chapter 2 shows the `modify` policy that does.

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

Every rule on the path from the root to the resource applies at the same time. So the *shape* of the tree is a governance decision. It is not just a way of filing things.

**The everyday analogy:** a hospital.

- "Wash your hands on entry" is on the main door and applies on every ward (policy).
- A consultant's pass opens every ward in their department (RBAC).
- The sign "Cardiology" on the door of Ward 7 does not put "Cardiology" on every bed inside (tags). If finance wants to charge equipment to cardiology, someone must label the equipment.

**A worked example: Seema's missing cost split.** The logistics team tags `rg-manifests` with `costCentre: CC-LOG-01`. At month end, Seema filters cost by `costCentre`:

| What she sees | Why |
|---|---|
| The resource group's own tag is there | It was set on the resource group |
| The storage account and the Function App show **untagged** | Tags on a resource group do not pass down |
| After a `modify` policy ("inherit `costCentre` from the resource group") plus a remediation (fix) task | Every existing and new resource has `CC-LOG-01` |
| Or, with Cost Management tag inheritance turned on | The **cost data** shows the tag, but the resources still do not have it |

Chapter 2 shows the `modify` policy in [tagging policies that give finance a split](#az-governance-policy/h-tagging-policies-that-give-finance-a-split).

> **Boundary check:** inheritance only adds, and only goes down. A child cannot remove a parent's grant or policy. It can only be **excluded** from a policy, by the assignment's `notScopes` or an exemption. If someone has Owner on a management group, you can only really fix it on that management group.

**Edge cases and exceptions:**

- **Exemptions are powerful and easy to forget.** An exemption has a category (Waiver or Mitigated) and can have an expiry date. Always set the expiry. Review exemptions every month, or "temporary" becomes permanent.
- **A lock on a resource group blocks more than you think.** ARM deletes old deployment history automatically when a group gets close to its history limit. A `CanNotDelete` lock on the group stops that clean-up. In time, deployments fail too. Check the current docs for the limit and the workaround.
- **You do not write deny assignments yourself.** They come from deployment stacks, managed applications and (until it retires) Blueprints. If an Owner is "denied" and you see no policy, look for one of those.

> **Mini-challenge:** The `corp` management group denies public IPs. The logistics team lead is Owner on `sub-logistics-prod`. She tries to create a public IP for a quick test. What happens? What could she do next that should worry Sanjay?

<details><summary>Answer</summary>

The create is denied. Policy applies to every role, including Owner. The next step should worry Sanjay.

Owner includes the right to create **policy exemptions**. So she could exempt her own subscription from the Corp assignment. That is why Chapter 2 removes permanent Owner, puts it behind PIM (on only when needed), and alerts on new exemptions.

</details>

### Three trees: identity, billing and management

People often mix up three structures that Azure keeps separate on purpose.

**In plain English:** three different systems answer three questions. "Who are you?", "Who pays?" and "What are you allowed to do?". Each can change without the others noticing. For example, another department starts to pay for a subscription, and not one rule in it changes.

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

- **The Entra tenant** answers "who are you?". It holds users, groups, service principals (app accounts) and managed identities. Every subscription trusts one tenant.
- **The billing account** answers "who pays?".
  - With an **Enterprise Agreement (EA)**: enrollment, then departments, then accounts, then subscriptions.
  - With a **Microsoft Customer Agreement (MCA)**: billing account, then billing profiles (each gets its own invoice), then invoice sections, then subscriptions.
  - Billing roles (enrollment admin, billing profile owner, invoice section owner) are **not** Azure RBAC roles. They give no access to resources.
- **The management-group tree** answers "what rules apply?". It uses only Azure RBAC and Policy.

You can rearrange each of the three on its own. You can move a subscription between management groups and the invoice does not change. You can move it between invoice sections and its policies do not change.

With MCA, one billing account can create subscriptions that trust different tenants. With EA, moving subscriptions between enrollments or tenants has its own rules. Check the current billing docs before you promise anything.

**The everyday analogy:** your passport (identity), your bank card (billing) and your building's house rules (management). If you change banks, your passport and house rules stay. If you move to another building, you get new house rules but keep your bank card. But changing a subscription's **tenant** is not like renewing a passport. It deletes every role assignment inside it.

**A worked example: three invoices, one rulebook.** Seema wants separate invoices for logistics, manufacturing and internal IT. Sanjay wants one set of Corp rules for all three. With AetherCorp's MCA:

| Need | Tree | Change |
|---|---|---|
| Three invoices | Billing | Three billing profiles. Or one profile with three invoice sections, if one invoice with sections is enough |
| One Corp rulebook | Management | All internal subscriptions stay under `corp`, on any invoice |
| Logistics developers can deploy only to logistics | Identity plus RBAC | An Entra group for each team, assigned on that team's subscriptions |

**Edge cases and exceptions:**

- **Billing roles can create subscriptions.** An invoice section owner (or someone with the subscription creator role) can create a subscription with no Azure RBAC at all. It goes under the **default management group**. That is why that setting matters so much (see the war stories).
- **Billing roles give no access to resources**, and Azure Owner gives no billing access. Finance can see the bill but not the data. An engineer can own the resources but not see the invoice.

> **AZ-305 exam tip:** Find the right tree from the words.
>
> - "The finance team needs separate invoices per division": the **billing** tree (MCA billing profiles or EA departments), not management groups.
> - "The security team needs one policy for all divisions": the **management-group** tree.
> - "Users from the acquired company must keep their identities": the **tenant** (B2B collaboration, meaning guest access, or a planned multi-tenant design).

### Why the subscription is the unit that matters

Management groups organise rules. **Subscriptions do the real separating.** A subscription is the boundary for several things at once:

**In plain English:** management groups decide the rules, and subscriptions are the walls. Separate subscriptions get separate quotas (limits), bills, keys and damage when something goes wrong.

1. **Billing.** It is the smallest unit that always has its own invoice line. Tags help inside a subscription, but only if every resource has them.
2. **Scale and quotas.** Many limits apply per subscription per region: vCPU quotas, public IP counts, and ARM request throttling (slowing down too many requests). A busy batch platform in the same subscription as your APIs can slow your deployments. Check the current subscription limits page for numbers, because they change.
3. **Blast radius.** A stolen Owner account, a script out of control or a mistaken `az group delete` only reaches the edge of the subscription. For example, a clean-up script that runs wild in a sandbox never meets the logistics API. If one team uses up its quota, other subscriptions are not affected.
4. **Access.** It is the natural boundary for a team's roles. "The logistics team is Contributor on the logistics subscriptions" is easy to read and to audit.
5. **Policy targeting.** You put subscriptions into management groups to choose their rules. A subscription is the smallest thing you can move between sets of rules.

> 🔗 **Workload deep dive:** Sometimes one workload needs more than one subscription's quotas. Then add more subscriptions of the same type, one per **deployment stamp** (a full copy of the app). The Design Patterns track covers this in [geodes, deployment stamps and active-active](#dp-geode-stamps). The Azure AI Playbook shows the single-workload version in [subscription, resource group and naming](#azure-workbench/h-step-1-subscription-resource-group-and-naming).

So how do you separate production from development in ALZ? Use **different subscriptions**. Do not just use different resource groups, and usually not different management groups.

Production and non-production for one workload sit under the **same** landing-zone management group. So dev has the same rules as prod. Then a deployment that passes in dev does not fail on a policy it never saw.

**The everyday analogy:** flats in a block. Each flat has its own electricity meter, fuse box and front-door key. A tenant who overloads the kettle trips only their own fuse. The block's fire rules (management groups) apply to every flat equally. Resource groups are the rooms inside one flat. They are tidy, but they share the meter and the fuse box.

**A worked example: emptying the one big subscription.** This is where each part of `AetherCorp-Prod` goes:

| Today, in `AetherCorp-Prod` | Tomorrow | Why |
|---|---|---|
| `rg-logistics-api` (production) | `sub-logistics-prod` under `corp`, plus `sub-logistics-nonprod` next to it | Own quotas and bill. Same rules for prod and dev |
| `rg-amit-pilot` | A Sandbox subscription with a budget and an end date | Experiments cannot reach the hub |
| `rg-dw-test`, the forgotten SQL VM | Moved to a subscription under `decommissioned` | Nothing is deleted until the data owner agrees |
| `rg-network`, three overlapping VNets | Built again as the hub in the Connectivity subscription | Chapter 3 |
| `rg-shared`, one Key Vault with 140 secrets | Split into one vault per workload subscription | If one team's access leaks, it no longer exposes all 140 |

> **Boundary check:** subscriptions separate things, but they do not connect them. Every new subscription needs networking, identity, monitoring and a budget set up. So splitting only works when vending makes it cheap. Without vending, 45 subscriptions means 45 different hand-made setups.

**Edge cases and exceptions:**

- **New subscriptions start with default quotas.** A new `sub-logistics-prod` may not have as many regional vCPUs as the old shared subscription. Ask for quota increases as part of vending, before the migration weekend.
- **Not everything can move.** Many resource types can move between subscriptions, but not all. Some must move together. Sometimes it is faster to build again in the new subscription than to move.

> **Watch out!** "Separate management groups for prod and non-prod" sounds tidy. It is a classic anti-pattern (a common bad design). It leads to different policies. Then nothing fails in dev and everything fails in prod. Use the same policies. Use different parameter values or `enforcementMode` only rarely, and on purpose.

### Management groups are for policy, not org charts

Microsoft's advice is clear. Keep the tree **flat**, usually three or four levels. Create a management group only when some subscriptions need **different policy or access** from the others at the same level.

Do not copy the company chart. Company charts change every year, and policies should not have to move with them. For example, logistics can get a new director in March. Its storage must stay private in March and in April. If "Manufacturing" and "Logistics" need the same rules, put them in the same management group. Give them different subscriptions, RBAC and budgets.

**The everyday analogy:** a town sets building rules by zone (homes, shops, factories), not by which family lives in each house. When a family moves, the house keeps its rules. When a department moves in the company chart, its subscriptions should keep their policies too.

> **Boundary check:** the rule is "different policy or access". It is not "never add a management group". These can justify one:
>
> - a regulated business unit with different data-location rules;
> - a subsidiary (child company) whose own platform team needs rights over a whole branch.
>
> Ask "what rule is different here?" If the answer is "the name of the manager", add subscriptions instead.

### The Azure Landing Zone reference architecture

Microsoft publishes this ALZ management-group tree today. Look for the box where Amit's next trial belongs:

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

**The everyday analogy:** an airport.

- The airport operator runs the runways, air traffic control and security checks (Platform).
- Airlines rent gates (landing zones). Domestic gates have no passport desk (Corp). International gates are behind border control (Online).
- There is a training airfield with no passengers (Sandbox).
- There is a yard where old aircraft wait before they are scrapped (Decommissioned).

An airline can use both kinds of gate. But a subscription sits in exactly one management group, so a mixed workload must choose one or split.

**Intermediate root (`aether`).** This is your company's top management group, directly under the Tenant Root Group. You assign the widest guardrails here: allowed regions, Defender for Cloud plans, activity logs to the central Log Analytics workspace, and "no classic resources".

Avoid assigning to the Tenant Root Group itself. You want a level that you fully own and can create again. In a test tenant you can also create a second "canary" (test) intermediate root to try policy changes before production.

**Platform.** The central platform team runs these subscriptions. Manoj owns them.

- **Identity**: domain controllers for apps that still need Active Directory Domain Services, Microsoft Entra Domain Services if used, and identity tools. It is separate because a problem with a domain controller affects the whole company.
- **Management**: the central Log Analytics workspace, Automation, Azure Monitor resources and Azure Update Manager settings. Often also a central Recovery Services vault for platform resources. Chapter 9 ([operations baseline](#az-ops-hybrid)) explains it fully.
- **Connectivity**: the hub virtual network (or Virtual WAN hub), Azure Firewall, VPN Gateway and ExpressRoute gateways. Also the DNS Private Resolver and the Private DNS Zones for private endpoints. Ritu, the network engineer, owns this. Chapters 3 and 4 ([hub-and-spoke](#az-hub-spoke) and [private DNS](#az-private-endpoints-dns)) are all about it.
- **Security**: new in the reference design. On **15 July 2025** Microsoft announced the **Security management group**. It holds **Microsoft Sentinel and other security tools** in its own Security subscription, apart from the operational logs in Management. It gives Sanjay's team a clean access boundary. Security analysts can use the SIEM (security log analysis tool) without becoming contributors on the platform's operations workspace. Existing setups can add it if they want. Older ALZ diagrams do not show it.

**Landing zones.** This is where application subscriptions live.

- **Corp**: internal workloads that connect to the hub and have **no** public endpoints. Policies here:
  - deny public IPs on NICs (network cards);
  - require private endpoints for PaaS services;
  - deny public network access on storage, SQL and Key Vault;
  - add private endpoint DNS records to the central Private DNS Zones.

  AetherCorp's ERP integration, data platform and internal APIs go here.
- **Online**: workloads that **do** face the internet, such as the customer portal and the public carrier-tracking API. They may still peer to the hub to reach private back ends. The policies allow public traffic in through approved services (Azure Front Door, Application Gateway with WAF). Chapter 5 ([load balancing](#az-load-balancing)) covers that edge.

**Sandbox.** Subscriptions for experiments. They have relaxed policy, **no** connection to the hub or on-premises, small budgets and a planned end date. Amit's next proof of concept goes here. The platform makes it safe, so you do not depend on him being careful.

> 🔗 **Workload deep dive:** The Agentic SDLC track builds this kind of separate, budget-limited test area for AI coding agents. See [an Azure sandbox subscription with budgets](#agentic-story/h-5-an-azure-sandbox-subscription-with-budgets) and, for small teams, [budget caps with a daily cost alert](#agentic-small-team/h-9-budget-caps-an-azure-budget-and-a-daily-cost-alert).

**Decommissioned.** A waiting area for subscriptions that are being closed. Policy here denies creating anything new. Subscriptions wait here for a cooling-off period before cancellation. So nothing is deleted before the data owner agrees.

> **Aha!** Sandbox and Decommissioned sit beside Platform and Landing zones, not under them. A sandbox only inherits the intermediate-root guardrails (allowed regions, logging), not the Corp rules. That is what makes it a sandbox.

**A worked example: placing AetherCorp's first workloads.**

| Workload | Management group | Deciding question |
|---|---|---|
| ERP integration, data platform | `corp` | Internal only, needs Leeds |
| Customer portal, carrier-tracking API | `online` | Open to the internet through Front Door or Application Gateway |
| Amit's next proof of concept | `sandbox` | No real data, no hub, ends in 60 days (illustrative) |
| The forgotten SQL VM | `decommissioned` | Waiting for the data owner to agree |
| Microsoft Sentinel | `security` | Analysts need the SIEM, not the platform |

> **Boundary check:** ALZ is a reference, not a law. The names `corp` and `online` are only customs, and the types are starting points that you adjust. Do not change the shape without good reason: policy-based groups, flat, with Sandbox and Decommissioned outside the landing zones.

**Edge cases and exceptions:**

- **A workload with a public front end and a private back end** usually goes to `online` as one unit. Its back ends still use private endpoints. You can also split it into an Online and a Corp subscription. Do not make exceptions inside Corp.
- **Adding the Security group to an existing setup** may mean moving a workspace with Sentinel enabled. That has its own limits. Check the current docs before you plan it as a simple move.

### Archetypes: the policy bundles behind each box

ALZ calls the set of policies and role definitions on each management group an **archetype** (a type of landing zone).

- Corp is "connected, private only".
- Online is "connected, public traffic in through approved services".
- Sandbox is "separate, cheap, temporary".

Sometimes you really need a different set of rules, such as a `pci` management group under Landing zones for card-data workloads. Then you add an archetype and a management group. When you only need different people or a different budget, add a **subscription**. For example, a second logistics team with its own budget still follows the Corp rules.

**The everyday analogy:** a set menu. The kitchen offers three menus, not a new one for every table. A table with a nut allergy gets a small change to a menu (a parameter), not a new restaurant.

> **Boundary check:** you must maintain every archetype's code for ever. Before you add one, try a parameter on an existing assignment, or an exemption with an end date. With fifteen archetypes, management groups have become just folders.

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

The Cloud Adoption Framework (CAF) splits landing-zone decisions into **eight design areas**:

- Azure billing and Microsoft Entra tenant;
- identity and access management;
- resource organisation;
- network topology and connectivity;
- security;
- management;
- governance;
- platform automation and DevOps.

"Which one is step one?" asks Manoj.

"None of them," you say. "It's a checklist. We decide each one on purpose, or a default decides for us."

AetherCorp's one big subscription is what you get when all eight stay on default. For example, nobody ever decided to have so many Owners. It happened one request at a time.

**The everyday analogy:** wedding planning. Decide the venue, guest list, food and music on purpose. If you do not, the venue's defaults decide, and you find out on the day. AetherCorp's "defaults" were one subscription, 41 Owners, no IP plan and no central logs.

You will meet each area in this track:

| Design area | Where in this track |
|---|---|
| Billing and tenant | This chapter, and [Chapter 8](#az-cost) |
| Identity and access | [Chapter 2](#az-governance-policy) for RBAC and PIM. More in the [Security and Identity track](#sec-story) |
| Resource organisation | This chapter |
| Network topology | [Chapter 3](#az-hub-spoke), [Chapter 4](#az-private-endpoints-dns), [Chapter 5](#az-load-balancing) |
| Security | [Chapter 2](#az-governance-policy), and the [Security and Identity track](#sec-story) |
| Management | [Chapter 9](#az-ops-hybrid), [Chapter 7](#az-bcdr) |
| Governance | [Chapter 2](#az-governance-policy), [Chapter 8](#az-cost) |
| Platform automation | [Chapter 6](#az-iac), and the vending section below |

### Subscription vending: subscriptions as a product

Subscriptions separate things, so you will need many, and quickly. **In plain English:** with vending, a team fills in a short form in Git. A pipeline then builds the subscription, fully connected and governed, the same way every time.

AetherCorp's first plan needs about 45. If someone clicks through the portal for each ticket, it takes weeks or steps get skipped. **Subscription vending** makes a subscription a product that application teams order and a pipeline delivers.

```mermaid
sequenceDiagram
  participant Team as App team lead
  participant Repo as Platform Git repo
  participant CI as Vending pipeline
  participant Bill as Billing API
  participant MG as Management Group API
  participant Net as Connectivity subscription
  Team->>Repo: Pull request adds logistics-tracking-prod.yaml
  Repo->>CI: Review by Manoj's team then merge
  CI->>Bill: Create subscription alias under the logistics invoice section
  Bill-->>CI: New subscription ID
  CI->>MG: Place subscription under landing-zones corp
  CI->>Net: Create spoke Virtual Network and peer it to the hub
  CI->>CI: Assign Entra groups, create budget, set tags and Defender plans
  CI-->>Team: Subscription ready with network, RBAC and budget
  Note over Team,CI: Minutes to hours, not weeks
```

A vending request is a small file that people can review. It records every decision once:

- **workload name and environment** (`logistics-tracking`, `prod`);
- **archetype** (`corp`, `online` or `sandbox`), which decides the management group;
- **billing scope** (the MCA invoice section or EA account), which decides who pays;
- **owner groups** (Entra groups, never single people) for Contributor and Reader;
- **network**: an address range from Ritu's IP plan, and whether to peer to the hub;
- **budget** and who gets alerts;
- **tags**: `costCentre`, `owner`, `dataClassification`, `environment`.

Then the pipeline does this:

1. Calls the **subscription alias** API to create the subscription under the billing scope.
2. Moves it into the right management group.
3. Creates the spoke network and peering.
4. Assigns roles, creates the budget and adds tags.

The management group has the policies, so the new subscription is governed from its first second. It is never ungoverned.

**The everyday analogy:** a car-hire desk. You pick a class from a short menu and show your licence. The car is already insured, fuelled, tracked and registered. You never build one. But hire cars come back on Friday, and subscriptions live for years. So every later change also goes through a pull request. Otherwise the setups slowly become different.

**A worked example: `logistics-tracking-prod`, start to finish** (times illustrative).

| Time | What happens |
|---|---|
| 09:10 | The team lead opens a pull request with the request file |
| 10:30 | Manoj's team approves. Ritu's IP plan has already reserved the spoke's range |
| 10:32 | The pipeline creates the alias |
| 10:36 | The subscription is under `corp` and policies apply |
| 10:50 | The spoke is peered, groups are assigned, budget and tags are set |

Before lunch the team deploys. Nobody opened a ticket.

**Edge cases and exceptions:**

- **A run that stops halfway.** The pipeline may fail after it creates the alias but before it places the subscription. Then the subscription sits under the default management group. So the default should be a locked-down quarantine group, not the Tenant Root Group.
- **Two requests, one address range.** Two pull requests merged minutes apart can take the same CIDR (address range). Allocate addresses from one source (an IP address management tool, or a file that CI checks for overlaps). Never type them by hand in each request.

> **Mini-challenge:** the vending run for `logistics-tracking-prod` fails at peering. An engineer fixes the hub. Then they also rename the alias to `sub-logistics-tracking-prd` and run it again. What does AetherCorp have now?

<details><summary>Answer</summary>

Two subscriptions. The alias name makes the create idempotent (safe to repeat). If you run it again with the **same** alias, you get the existing subscription back.

A new alias name creates a second subscription. The first one stays half set up, and you probably still pay for anything in it. Never change alias names.

Make the pipeline report subscriptions that have no matching request file.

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

> **Try this yourself:** In a test tenant:
>
> 1. Open Management groups, then hierarchy settings.
> 2. Set the **default management group** for new subscriptions to a `sandbox` or `quarantine` group.
> 3. Turn on "require write permissions to create new management groups".
> 4. Create a subscription in the portal and see where it goes.
>
> Without that setting, new subscriptions go under the Tenant Root Group. They get nothing that you assigned to your intermediate root.

### The accelerators: AVM-based, and what happened to Classic ALZ-Bicep

"Do we have to write all of this ourselves?" asks Amit.

"No," says Manoj. "Only the part that nobody else can know. For example, which addresses Leeds already uses."

Microsoft publishes **ALZ accelerators** (ready-made code). They deploy the tree, the archetype policies and the platform subscriptions. A bootstrap (first setup step) also creates the Git repo and pipelines for you. Today:

- **Terraform**: the **Azure Verified Modules (AVM) for Platform Landing Zone** are generally available. They are the **default** for the Terraform ALZ accelerator.
- **Bicep**: the AVM-based **"Bicep AVM"** platform landing zone is generally available. It is the **default** for the Bicep accelerator.
- **ALZ-Bicep (Classic)** is **deprecated** (no longer recommended). It was removed from the accelerator on **16 February 2026**. Its GitHub repository **archives on 16 February 2027**. Resources you deployed with it keep running. But that repo gives no more fixes or new policies, so plan to move to the AVM-based modules.

**The everyday analogy:** a fitted kitchen whose supplier has stopped making your range. The cupboards still close and the oven still works. But no new doors or hinges will come. You can live with it for a while, but you cannot extend it.

> **Boundary check:** an accelerator deploys the **platform**: tree, archetype policies and platform subscriptions. It does not choose your IP plan, regions or exemptions. It does not deploy your workloads. Fix (pin) the version of its policy library. Review the differences in each upgrade like any other change. A new library version can add a deny that you did not plan for.

```mermaid
timeline
  title ALZ tooling milestones
  15 July 2025 : Security management group announced
  2025 to 2026 : AVM platform landing zone modules reach GA for Terraform and Bicep
  16 February 2026 : Classic ALZ-Bicep removed from the accelerator
  16 February 2027 : Classic ALZ-Bicep repository archived
```

> **Watch out!** Older blogs and courses mention "ALZ-Bicep" or the much older `caf-enterprise-scale` Terraform module. Check the dates. For a new build today, start from the accelerator site and the AVM modules. Check the current docs for exact module names and versions. They change faster than this page.

### Plan regional vCPU quota across many teams

A quota is the most you're allowed to create. For virtual machines, Azure counts vCPUs per subscription, per region and per VM family. Capacity is different: it's whether the hardware is really there. A higher quota doesn't promise it.

Trouble starts when each team sets its own autoscale maximum as a safety margin. Each number looks sensible alone. Added together, they can be far above what the region allows. On the busiest day, servers go to whoever scales first. A reporting job might take the room that checkout needed.

**Add up the promises.** This example uses numbers for illustration.

| Workload | Planned peak vCPUs | Autoscale maximum | Priority |
|---|---|---|---|
| Booking | 200 | 320 | 1 |
| Tracking | 150 | 300 | 2 |
| Reports | 100 | 400 | 3 |

The planned peak is 450, but the maximums total 1,020. With a quota of 600, the plan fits and the worst case doesn't.

**What to do.** Give one owner the job of sharing the limit. Ask each team for its planned peak, and check the total against quota before the busy season. Ask for increases early, because they aren't always granted at once. Give important services their own subscription or a protected share, and lower the maximums of jobs that can wait. For hardware that must be there, look at on-demand capacity reservations.

**How to see that it works.** Show used vCPUs against quota on one dashboard for each subscription and region. Alert well before the limit, for example at 80%. Run a load test in which several teams scale at the same time, and check that the most important one still gets its servers.

### Your first day in an empty subscription

A new subscription lets you create almost anything, anywhere, at any price. So spend an hour on a few rules before the first resource.

Before you furnish a new flat, you check the lease and find the fuse box. You don't start by hanging pictures.

Ask first:

- Who will use this, and what data will it keep?
- Where are the users, and do rules limit where data may be stored?
- Who pays, and who answers when it breaks?

Then do these, in order:

1. **Secure access.** Turn on multi-factor sign-in. Give people roles through groups, with no more rights than they need.
2. **Pick one region** near the users that passes your data rules.
3. **Set a budget with an email alert.** It only tells you. It doesn't stop anything or cap the bill.
4. **Make separate resource groups** for test and production. A resource group is a folder for resources that live and end together.
5. **Agree simple names and tags.** At least tag the owner and the environment.

This example shows the idea for a small school website, with invented names: `rg-schoolweb-test` and `rg-schoolweb-prod`, each tagged `owner` and `env`.

For a small site, this is enough. A large company adds management groups and policies, as in a landing zone. Don't build all of that for one website.

The mistake is to click the website into being first. Its region, names and access then stay by accident.

### Teams that share a platform also share limits

Many things are limited per tenant, subscription or region, not per application. Examples are sign-in requests, management calls, vCPU quota and some network limits. Everyone on the platform draws from the same pool.

Flats in one building share the water pipe. Each family's shower is fine alone, until all of them run at seven in the morning.

So add up the peaks together:

1. List the shared parts: the identity tenant, subscriptions, the API gateway, the network exit and the logging workspace.
2. For each, write the limit that applies. Check the current limit in the docs.
3. Ask each team for its busiest moment. Note which moments fall together, such as salary day or a holiday sale.
4. Add the demand at those moments and leave spare room.
5. Split what can be split, for example with separate subscriptions for busy workloads. A new subscription doesn't remove tenant-wide limits.

For illustration, three brands each need 400 sign-ins a second on salary day. Each looks safe alone, but the platform must carry 1,200.

Failures are shared too. One brand's faulty retry loop can use up a limit for all. So make clients wait longer after each refusal, and alert per brand, so you can see who is using what.

The mistake is to test each application alone. The test passes, and the shared part fails on the first day that all peaks meet.


## Boundaries and the Well-Architected lens

A big design has a price too: somebody must look after it. So how much of it do you need?

> [!IMPORTANT]
> Access, policy and locks pass down the tree. Tags don't. You must enforce or copy them.

### When to use a full landing zone

Use the full ALZ tree, with platform subscriptions and vending, when any of these is true:

- **More than a few workloads or teams.** After about five application teams, hand-made subscriptions slowly become different from each other.
- **You must show compliance evidence.** For example ISO 27001, SOC 2, or the UK and EU regulators that AetherCorp's customers answer to. Or customer security forms that ask "how do you prevent public storage?". Policy on a management group is evidence you can screenshot and export.
- **Hybrid connectivity.** Once you have a VPN or ExpressRoute to a datacentre like Leeds, you need a central hub and a central IP plan.
- **Spend is high enough that finance cares.** If Seema needs showback (cost per team) per product, a subscription per product is the cheapest way.

### When NOT to use the full thing

"So every company needs all this?" asks Rahul.

"Every company can have the tree. The tree is free," you say. "But four platform subscriptions for one team with one app? They would look after the platform, and never the app."

- **One team with one or two apps** does not need four platform subscriptions and a Virtual WAN. You can deploy the same management-group tree (it is free) with **one platform subscription** for connectivity, management and identity together. The ALZ accelerators support this option. Check the current docs for how to set it. You keep the shape and grow into it.
- **A proof of concept** belongs in a Sandbox subscription, not a Corp landing zone.
- **Do not create extra tenants** to separate environments. Many tenants mean more identity, policy and tool work. Microsoft advises one tenant unless there is a strong legal, regulatory or data-sovereignty (which country controls the data) reason. A separate test tenant for platform changes is also fine.
- **Do not add management groups for teams.** Add subscriptions.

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

All numbers below come from the docs when this page was written. **Check the current limits** before you design close to any of them.

- **Management-group depth:** six levels below the root, not counting the root and subscription levels. Real designs use three or four.
- **One parent each.** A subscription cannot have two parents.
- **Root management group access:** nobody has it by default. A Global Administrator can **elevate access** to get User Access Administrator at the root. Treat this as break-glass (emergency only), and alert on it.
- **A policy assignment on the Tenant Root Group** affects every subscription, including partner or test subscriptions in the tenant. Prefer the intermediate root.
- **Subscription limits** apply to each subscription: resource groups, role assignments, regional vCPU quotas and ARM request throttling. They are a strong reason to split busy workloads.
- **Moving to another tenant** removes role assignments, breaks managed identities and needs Key Vault tenant updates. Treat it as a migration project, not a simple move.
- **Resource moves** between resource groups or subscriptions work for many types, not all. Some must move together, for example some network resources that depend on each other. Check the table of move support per type first.
- **Budgets only alert. They do not stop spending.** Only credit-based subscriptions have a hard spending limit. If you really must shut things down, use action groups to start automation.

> **Mini-challenge:** Seema asks for a hard cap: "Sandbox subscriptions must never spend more than their budget." You set a budget at 100% that triggers an action group. That group runs automation to stop everything. Why will she still sometimes see spend above the budget?

<details><summary>Answer</summary>

Cost data arrives late (often hours). Budgets are not checked all the time. The automation also takes time. Spend continues during the gap, and storage still costs money after compute stops. Alert at 80% and act at 90% (illustrative), and accept a small overspend. Or use a credit-based offer, where a real spending limit exists.

</details>

### The Well-Architected view

A pillar is one of the main quality areas of the Well-Architected Framework.

| Point | Pillar | Why |
|---|---|---|
| Separate subscriptions per workload and environment | **Reliability**, **Security** | Quotas, throttling and mistakes stay inside one blast radius. |
| Policy on the intermediate root, not on each subscription | **Security**, **Operational Excellence** | One assignment covers subscriptions that do not exist yet. Auditors get evidence. |
| Same policy for dev and prod | **Operational Excellence** | No surprises at release. |
| Subscriptions per product, required tags by policy | **Cost Optimization** | Showback without spreadsheets. |
| Sandbox with budgets and no hub connection | **Security**, **Cost Optimization** | Experiments cannot reach production or create a big bill. |
| Vending pipeline instead of tickets | **Operational Excellence**, **Performance Efficiency** | Teams get what they need in hours, the same way each time. |
| Flat tree, archetypes based on policy need | **Operational Excellence** | Company reorganisations do not force policy changes. |
| Its own Security MG and subscription | **Security** | SIEM access is separate from operations access. |

> 🔗 **Workload deep dive:** "Thirty teams each want their own subscriptions." For the application team's view of this, see two parts of the Services track. They are the [principal interview answer on governing subscriptions](#services-interview-principal/h-q54-thirty-teams-each-want-their-own-azure-subscriptions-how-do-you-govern-that-without-slowing-them-down) and [least privilege and blast radius](#services-security/h-least-privilege-and-blast-radius).

## AZ-305 decision matrix

Use these tables when an exam question or design review asks "which one?". Read the requirement first, then find the matching row.

### Organising subscriptions and scopes

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Apply the same policy to all current **and future** subscriptions" | A policy assignment on a **management group** | Assignments on each subscription miss new ones, and they drift apart. |
| "Separate production from development, with the same guardrails" | **Separate subscriptions** under the **same** landing-zone MG | Resource groups share quotas, subscription-level access and blast radius. Separate MGs lead to different rules. |
| "Developers must experiment freely without touching company networks" | **Sandbox** MG with separate subscriptions and budgets | A dev resource group inside a Corp subscription is still peered to the hub. |
| "Internet-facing apps need different rules from internal apps" | **Online** and **Corp** landing-zone MGs | With one MG you must choose "no public endpoints anywhere" or "public endpoints everywhere". |
| "Security team needs Sentinel access without platform Contributor" | **Security** MG and subscription under Platform | If Sentinel is in the Management subscription, SIEM and operations access are mixed. |
| "Group resources that live together and are deleted together" | **Resource group** | A subscription is too big for this. Tags do not control lifecycle. |
| "Close a workload safely with a cooling-off period" | Move its subscriptions to **Decommissioned** | Deleting at once loses data before anyone agrees. Leaving it in Corp keeps it open to changes. |

### Billing, tenant and identity

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Each division gets its own invoice" | **MCA billing profiles** (or **EA departments/accounts**) | Management groups do not create invoices. |
| "Report cost per project across many subscriptions" | **Required tags** enforced by policy, plus Cost Management views | Subscriptions alone cannot split a shared subscription. Without policy, tags stay incomplete. |
| "Alert when a team's monthly spend passes £X" | A **budget** on a subscription or MG, with an action group | Azure Advisor gives advice. It does not alert at a set amount. |
| "Stop all spend at a hard limit" | Spending limits exist only on credit-based offers. Otherwise a **budget plus automation** | A budget alone only alerts. |
| "Users from a company you bought need access, and keep their identities" | **Entra B2B** collaboration (guest access) into your tenant, or a cross-tenant design if required | Moving their subscriptions into your tenant deletes their role assignments. |
| "Strict legal separation of identity" | A **separate tenant**, and accept the extra work | All management groups share one identity system. |

### Rolling out landing zones

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Minimise administrative effort for a small IT team" | ALZ tree with **one platform subscription**, deployed by the accelerator | At that size, four platform subscriptions and Virtual WAN add work with no benefit. |
| "Teams must get compliant subscriptions within a day" | A **subscription vending** pipeline | Tickets and portal clicks are slow and not consistent. |
| "Start a new landing zone deployment with IaC today" | The **AVM-based** accelerator, Bicep or Terraform | Classic ALZ-Bicep is deprecated and archives on 16 February 2027. |
| "Test policy changes before they reach production" | A **canary** (test) MG tree, ideally in a test tenant | Testing in the production tree means testing on production. |

> **AZ-305 exam tip:** The exam often puts "minimise administrative effort" and "least privilege" in one question. A management-group scope reduces effort. Entra **groups** (not single people), assigned at the **lowest scope that works**, give least privilege. If you are not sure, pick the answer that does both.

> **Mini-challenge:** AetherCorp's manufacturing division wants its own management group "so we can manage our own stuff". Their workloads are internal, connected to Leeds, and need exactly the Corp rules. What do you give them instead, and why?

<details><summary>Answer</summary>

Give them **subscriptions** under the existing `corp` management group. Assign their Entra groups as Contributor on those subscriptions, with a budget each. If finance wants a separate invoice, give them their own invoice section in the MCA billing tree.

A new management group only makes sense if they need **different policy**. They need exactly the Corp rules, so a separate MG would copy the assignments and drift over time. "Managing our own stuff" is a need for access and billing, not for policy.

</details>

## Infrastructure as code

The tree and the vending module are the most important code the platform team owns. Below are **shapes** (outlines), not ready-to-use modules. Property names and API versions are **shape only — check the current API version** in the Bicep and AzureRM docs.

For a real build, start from the AVM-based accelerators. Use these examples only to understand what the accelerators do.

### Bicep: the management-group hierarchy

Management groups are created at **tenant** scope. The identity that deploys needs permission at the root. You usually grant this once, carefully, during first setup.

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

The alias resource creates the subscription under a billing scope. A second deployment places it and sets it up. In practice you would use the AVM pattern module for subscription vending. Check the AVM index for its current name and inputs.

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

The wrapper places the subscription and applies the baseline (standard setup). Inside it the ID is a parameter, so both uses are allowed. (The Azure Verified Modules subscription-vending module uses the same trick.)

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

A `.bicepparam` file for each request keeps each vending decision easy to review:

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

With AzureRM 5.x, remember that **no resource providers are registered automatically by default**. Your vending module must register the providers that each new subscription needs, or use the provider's registration settings. Check the AzureRM 5 upgrade guide.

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

For real deployments, the AVM ALZ pattern module and the ALZ provider library deploy the tree **and** the archetype policies together. Check the accelerator docs for the current module source and version.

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

Microsoft also publishes a Terraform landing-zone vending module (`lz-vending`). It does all of this, including the spoke network and hub peering. Check the Terraform Registry for its current name and inputs before you use it.

> **Mini-challenge:** a team sends a request with `archetype = "sandbox"` to the Terraform vending code above. What does `terraform plan` say, and what is the cleanest fix?

<details><summary>Answer</summary>

It fails with an invalid-index error on the management-group association. `sandbox` is in `azurerm_management_group.l2`, not in `l3`, so `l3["sandbox"]` does not exist. The code's own comment warns about this.

The clean fix has two parts. First, one local map from archetype to management-group ID, built from both `l2` and `l3`. Second, a `validation` block on the variable.

Then a bad archetype fails at input, not halfway through a plan.

</details>

### Azure CLI: the same moves by hand

This is useful for learning and for one-time fixes. Never use it as the main record of your setup.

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

"How many of these can we tick today?" asks Sandeep in week 1.

"None," says Manoj. "But last week, we didn't even have the questions."

- [ ] An **intermediate root** management group exists under the Tenant Root Group. Broad policies are assigned there, not at the root.
- [ ] The **default management group** for new subscriptions is Sandbox or a quarantine group. Creating management groups needs explicit permission.
- [ ] The tree is **flat** (three or four levels). Every management group exists because of a **policy difference**.
- [ ] Platform subscriptions exist for **Identity, Management, Connectivity and Security** (or, by design, one combined platform subscription for a small organisation).
- [ ] Corp and Online landing zones have separate, written archetypes.
- [ ] **Sandbox** subscriptions have budgets, no hub connection and an end date.
- [ ] **Decommissioned** denies new resources. There is a written cooling-off period before cancellation.
- [ ] Prod and non-prod for a workload are **separate subscriptions** under the **same** archetype.
- [ ] Only the **vending pipeline** creates subscriptions, from reviewed request files.
- [ ] Roles go to **Entra groups**, at the lowest scope that works. Nobody has permanent Owner on an MG (Chapter 2 adds PIM).
- [ ] Policy **enforces and copies down** the required tags (Chapter 2). You do not rely on hope.
- [ ] Every subscription has a **budget** with forecast alerts.
- [ ] Elevated access at the root raises an alert and is reviewed.
- [ ] New builds use the **AVM-based** accelerator. Any Classic ALZ-Bicep setup has a migration plan before 16 February 2027.


## War stories

Three careful companies, and three surprises. None of them had a bad engineer.


> **War story:** *The subscription that wasn't anywhere.* A shop company had a very good management-group tree with strict Corp policies. Six months later, a security review found 14 subscriptions with public storage, open RDP and no diagnostics.
>
> A marketing agency had created them on a partner billing account and linked them to the company tenant. By default they went under the **Tenant Root Group**, where no intermediate-root policy applied. Nobody had changed the default management group setting.
>
> The fix took ten minutes. Set the default to a quarantine management group that denies almost everything. Then move the 14 subscriptions through vending properly. The lesson: your tree only governs the subscriptions that are **in** it.


> **War story:** *The org-chart hierarchy.* A manufacturer built its management groups like its company chart: Group, then Division, then Business Unit, then Department, then Environment. That is five levels before one subscription.
>
> A year later, a reorganisation merged two divisions. Moving subscriptions between branches changed which policies applied. Three teams lost their network policy exemptions in the middle of the quarter. Two production deployments failed on a Friday.
>
> They changed to an ALZ-style tree (intermediate root, Platform, Landing zones with Corp and Online, Sandbox, Decommissioned). "Division" moved into tags and billing invoice sections, where it belonged. The next reorganisation was only a spreadsheet change.


> **War story:** *The acquisition move.* A company bought a smaller logistics firm. On a Friday evening it moved the firm's subscriptions into its own tenant with a "change directory" operation.
>
> Every role assignment in those subscriptions disappeared, as the docs say. Managed identities stopped signing in. Key Vault access policies still pointed to the old tenant ID. Two apps' Entra app registrations stayed in the old tenant. The team spent the weekend rebuilding.
>
> Next time: list identities and role assignments first, script how to create them again, and move in waves. Also decide early whether a period with both tenants and B2B access is safer than moving at once.


### How AetherCorp got there


"Can we do it in one weekend?" asks Sandeep.

"Move the resources of 300 engineers?" you say. "No. Give me one quarter, and they can work the whole time."

This is how that quarter really went. Follow the word "audit" from month 1 to month 3.

```mermaid
timeline
  title AetherCorp landing zone, first quarter
  Week 1 : Amit's storage account fixed : Default management group set to quarantine : Intermediate root and ALZ hierarchy deployed empty
  Week 2 : Platform subscriptions vended for management, connectivity, identity and security : Central Log Analytics workspace live
  Week 3 : Vending pipeline live : First Sandbox subscriptions for the proof-of-concept teams
  Month 1 : Corp and Online archetype policies in audit mode : Owner count cut from 38 to 4 with PIM
  Month 2 : First wave of workloads moved from AetherCorp-Prod into landing zones
  Month 3 : Policies switched from audit to deny : AetherCorp-Prod moved to decommissioned
```

The order matters:

1. Build the **empty** tree first. It costs nothing and governs new subscriptions at once.
2. Put policies in **audit** mode first, so you can see what would break.
3. Move workloads in waves. Start with those that have the fewest dependencies.
4. Only then switch to **deny**.

Switching to deny does not change what already exists. Non-compliant resources stay, and only their next change is blocked. So the list of audit findings is your clean-up list. Deny will not clean it up for you.

Amit also helped write the Sandbox archetype. Nobody knows better what a developer needs from a sandbox than the developer whose trial caused the incident.

## Interview corner

Practise explaining the hierarchy out loud. Try each question yourself before reading the answer.

**Q1. Walk me through the Azure resource hierarchy and what inherits.**
The order is: tenant, root management group, management groups (up to six levels), subscriptions, resource groups and resources. RBAC role assignments, policy assignments and locks pass down. Tags do not; you enforce or copy them with policy. Budgets add up spend from below but create nothing in children. More in the [Tier 1 interview bank](#az-interview-tier1).

**Q2. Why does ALZ separate prod and dev by subscription rather than by management group?**
Subscriptions keep quotas, throttling, RBAC and blast radius separate. Prod and non-prod stay under the **same** archetype, so both have the same policies. A deployment that passes in dev will not fail on a policy it never saw. Separate MGs lead to different rules and drift. More in the [Tier 2 interview bank](#az-interview-tier2).

**Q3. A 40-person company wants a landing zone. What do you deploy?**
The same ALZ management-group tree (it is free) with:

- one combined platform subscription;
- a few landing-zone subscriptions, created by a simple vending pipeline;
- policies on the intermediate root;
- no Virtual WAN unless the network needs it.

Split into separate Identity, Management, Connectivity and Security subscriptions when the team size and the risk justify it. Practise scenarios in the [Tier 3 interview bank](#az-interview-tier3).

**Q4. What is the Security management group and why was it added?**
It was announced in July 2025. It sits under Platform, beside Identity, Management and Connectivity. It holds a Security subscription for Microsoft Sentinel and other security tools. This separates SIEM access from operations access to the Management subscription. Existing landing zones can add it if they want.

**Q5. How does the billing account relate to the tenant and the management groups?**
They are three separate trees. The tenant signs people in. The management-group tree governs. The billing account pays (EA enrollment, departments and accounts, or MCA billing profiles and invoice sections). A subscription has one link to each. You can change the MG or invoice section without touching the others. Moving tenants is the change that causes disruption.

## Check your understanding

1. A tag `costCentre: CC-LOG-01` is set on a resource group. Does the storage account inside have it?

<details><summary>Answer</summary>

No. Tags do not inherit. Use a `modify` policy to copy it down. If you only need it in cost data, use Cost Management tag inheritance.

</details>

2. Finance wants separate invoices per division. Security wants one rulebook for all of them. Which trees do you change?

<details><summary>Answer</summary>

Change billing (MCA billing profiles or invoice sections) for the invoices. Do not change the management-group tree. All internal subscriptions stay under `corp`.

</details>

3. An invoice section owner creates a subscription. Nobody changed the default management group. What happens to the subscription?

<details><summary>Answer</summary>

It goes under the Tenant Root Group and misses every policy on the intermediate root. Set the default to a quarantine or sandbox group.

</details>

4. Production and development for the carrier-tracking API: separate resource groups, separate subscriptions, or separate management groups?

<details><summary>Answer</summary>

Separate subscriptions under the **same** management group. Quotas, access and blast radius are separate, and the rules are the same.

</details>

5. A storage account has a `CanNotDelete` lock. Can someone delete the blobs inside?

<details><summary>Answer</summary>

Yes, if they have data-plane rights. Locks only protect control-plane actions. Protect the data with soft delete, versioning or immutability (cannot be changed).

</details>

6. You are starting a new landing zone in Bicep today. Classic ALZ-Bicep or the AVM-based accelerator?

<details><summary>Answer</summary>

The AVM-based accelerator. Classic ALZ-Bicep left the accelerator on 16 February 2026. Its repository archives on 16 February 2027.

</details>

## Key takeaways

- The tree is **tenant → management groups → subscriptions → resource groups → resources**. Every rule on the path to a resource applies at once.
- **RBAC, policy and locks inherit**. **Tags do not**. **Budgets add up** spend and only alert.
- **Identity, billing and management** are three separate trees. Invoices come from the billing tree. Rules come from the management-group tree.
- The **subscription** is the unit of billing, scale, blast radius and policy targeting. Separate prod and dev by subscription, under the same archetype.
- **ALZ today**: intermediate root. Platform with Identity, Management, Connectivity and **Security**. Landing zones with **Corp** and **Online**. **Sandbox**. **Decommissioned**.
- Create management groups for **policy differences**, never to copy company charts.
- **Subscription vending** makes governed subscriptions a self-service product that a pipeline delivers.
- New builds use the **AVM-based** Bicep or Terraform accelerators. **Classic ALZ-Bicep** left the accelerator on 16 February 2026 and archives on **16 February 2027**.
- Small organisations keep the same tree with fewer platform subscriptions. The shape grows with you, but the cost stays small.

Next: [Chapter 2](#az-governance-policy) puts the rules on the tree, with Azure Policy, RBAC, PIM and deployment stacks. You can return to the [AetherCorp story](#az-story) or the [AZ-305 cheat sheet](#az-cheatsheet) at any time.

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
