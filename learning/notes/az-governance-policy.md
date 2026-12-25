---
title: Chapter 2 · Governance as code: Azure Policy, RBAC and deployment stacks
track: Azure Infrastructure
date: 2026-12-02
summary: After an Owner deletes a production resource group and the security standards turn out to be wiki pages, AetherCorp turns its rules into code, covering RBAC versus Azure Policy, custom roles and PIM, policy definition anatomy, all eleven effects and their evaluation order, managed-identity remediation, initiatives, exemptions, a policy-as-code pipeline, resource locks and their traps, and the move from retiring Azure Blueprints to Template Specs and deployment stacks with deny settings.
---

It's 16:40 on a Thursday. The kettle is on, the day is over in twenty minutes, and only one small job is left on the list. After this chapter, you can write rules that Azure itself keeps: who may act, and what may exist.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between RBAC and Azure Policy
- Choose the right policy effect for a rule
- Use PIM, locks and deployment stacks to protect resources
- Roll out a new rule safely before enforcing it

## In short

For every change you make, Azure asks **two separate questions**:

1. **RBAC** (role-based access control) asks: *may this identity do this action at this scope (level)?*
2. **Azure Policy** asks: *may the resulting resource exist in this form at this scope, no matter who asked?*

The questions are separate. So an **Owner** passes the first and can still fail the second. For example, an Owner may create a storage account, but a public one is still refused. That is the point. With policy you write rules that even your most powerful people cannot break by accident.

On top of these there are two more tools:

- **Resource locks**: a "do not delete" sticker that Owners can remove.
- **Deny assignments** made by **deployment stacks**: a locked cabinet that only named identities can open.

This chapter turns AetherCorp's governance (its rules) from wiki pages into code. You will learn:

- RBAC: role definitions, assignments at a scope, custom roles, limited delegation, and **Privileged Identity Management (PIM)**, so nobody is Owner all the time;
- the parts of a policy definition, and **all eleven effects**. These include `denyAction`, `modify`, `deployIfNotExists` and the less known `manual`, `mutate` and `addToNetworkGroup`, plus the order Azure checks them in;
- initiatives, assignments, parameters, exemptions, fixing resources with a managed identity, and how long compliance results really take;
- a policy-as-code pipeline with rings (staged rollout);
- resource locks and the problems they cause;
- why **Azure Blueprints** is retiring (final shutdown **31 January 2027**) and how **Template Specs** plus **deployment stacks** replace it;
- tagging policies that really give finance a cost split.

The Enterprise Architecture track's [governance chapter](#ea-governance) explains *why*: who decides, how exceptions are given, and how governance does not slow everyone down. This chapter explains the Azure *how*. It builds directly on the hierarchy from [Chapter 1](#az-hierarchy-alz).

## Words you need

| Word | Simple meaning |
|---|---|
| Control plane | The path for create, change and delete requests |
| RBAC | Roles that say who can do what, and where |
| Principal | The user, group or app identity that gets a role |
| Azure Policy | Rules about what resources may look like |
| Effect | What a policy does when its rule matches |
| Initiative | A group of policies assigned together |
| Exemption | A visible, dated exception to a policy |
| Managed identity | An Azure account for code, with no password to store |
| Remediation | Fixing existing resources that break a rule |
| PIM | A service that gives a powerful role only for a short time |
| Resource lock | A flag that blocks delete or change |
| Deployment stack | A deployment that remembers and protects what it created |
| Drift | When real resources no longer match the code |

## The outage or audit blocker

This story starts before a kettle boils. It ends at 22:50.

### Month 1, Thursday, 16:40: the resource group that vanished

It is 16:40 on a Thursday, twenty minutes before the end of a long day. A support engineer pastes eleven resource group names from a ticket called "Pre-migration tidy-up" into a terminal. He presses Enter and goes to make a cup of tea.

Before the water boils, delivery companies (carriers) across the UK get errors every time they send a delivery event.

The landing-zone tree from Chapter 1 is live and empty. Most of AetherCorp still runs in the old `AetherCorp-Prod` subscription while the move is planned. Whoever created each resource group also named it: `rg-tracking`, `rg-tracking-test`, `rg-tracking2`, `rg-tracking-new`.

The support engineer was asked to delete test resources before the move, to save money. He has **Owner** on the subscription, like 37 others. He runs a short script that deletes the resource groups on a list that someone pasted into a ticket. One line says `rg-tracking`, not `rg-tracking-test`.

```mermaid
sequenceDiagram
  participant Eng as Support engineer
  participant ARM as Azure Resource Manager
  participant RBAC as RBAC check
  participant Lock as Lock check
  participant Pol as Azure Policy
  participant RP as Resource providers
  Eng->>ARM: DELETE resourceGroups/rg-tracking
  ARM->>RBAC: Owner at subscription scope
  RBAC-->>ARM: Allowed, Owner includes every action
  ARM->>Lock: Any locks on rg-tracking or above
  Lock-->>ARM: None
  ARM->>Pol: Any denyAction policy for delete
  Pol-->>ARM: None assigned
  ARM->>RP: Delete App Service plan, Function Apps, Service Bus, Redis
  RP-->>ARM: Deleted
  ARM-->>Eng: 202 Accepted
  Note over Eng,RP: Production carrier tracking down for six hours
```

Every check was open:

- RBAC said yes, because Owner can do anything.
- There were no locks.
- No policy looked at deletes.

The tracking API, which carriers use to send delivery events, stopped at 16:42. Kiran, the operations lead, was paged at 16:47.

The data survived. The SQL database was in a different resource group, and Rahul, the DBA, confirmed within minutes that nothing was lost. But people had built the compute (servers and apps) by hand in the portal over two years.

It took until 22:50 to rebuild the App Service settings, the Service Bus topics and subscriptions, the Redis settings and the managed identity role assignments. Much of this came from reading old screenshots in a Teams channel.

### Friday: the review

The review finds three more problems.

**The rules are wiki pages.** Sanjay, the security architect, has a well-written 23-page "Azure Security Standards" page on the intranet. It says: no public storage, TLS 1.2 minimum, diagnostics on everything, required tags, UK and EU regions only. Nothing enforces it. When you compare the wiki with the real resources, 61% of resources break at least one rule.

**The Blueprint protection is about to end.** Two years ago a consulting company set up an Azure Blueprint called "AetherCorp ISO Baseline". It assigns a few policies and puts a **blueprint lock** on the network resource group. This lock is the one thing that *did* stop deletes that week.

Manoj, the platform lead, has read the retirement notice:

- New Blueprint assignments are blocked since 31 October 2026.
- Edits to assignments stop on 31 December 2026.
- On **31 January 2027** the API switches off and **remaining blueprint locks are removed**.

The only real protection on the hub network will disappear on a fixed date, with no warning.

**Owner is everywhere.** Thirty-eight people have it all the time, because "Contributor can't assign roles, and we kept needing to". (In week 1 it was 41. The three former contractors lost it first.)

Sandeep, the CIO, puts it like this: "I asked for a platform where people can't do what Amit did. Now I'm learning that our *admins* can do anything at all, permanently. And the one control we had is being switched off by Microsoft in a few weeks."

> **Aha!** The engineer who ran the script followed the ticket. The platform let a support role delete production. It gave no warning and kept no code that described what was deleted. "Be more careful" is not the fix. The fix is that the dangerous action is **impossible by default** and the rebuild is **one pipeline run**.

## How Azure does it under the hood

What could have stopped that one wrong line? There are four gates, and each one has other people who can open it.

> [!NOTE]
> RBAC decides who may act. Policy decides what may exist. An Owner can pass the first and still fail the second.

### Four gates on every control-plane request

**In plain English:** when anyone asks Azure to create, change or delete something, four separate checks can say no. Different people can override each one. Knowing which check stops what is most of governance.

You met ARM (Azure Resource Manager) in Chapter 1. Follow one request from left to right, and count the places that can say no:

```mermaid
flowchart LR
  req["Control-plane request<br/>PUT, PATCH, DELETE or POST"]
  rbac["RBAC role assignments<br/>who may perform the action"]
  deny["Deny assignments<br/>from deployment stacks or managed apps"]
  lock["Resource locks<br/>CanNotDelete or ReadOnly"]
  pol["Azure Policy<br/>is the resulting state allowed"]
  rp["Resource provider<br/>does the work"]
  req --> rbac
  rbac --> deny
  deny --> lock
  lock --> pol
  pol --> rp
```

The drawing shows them in a line. But Microsoft does not document the internal order, so do not depend on one. Think of four filters that a request must **all** pass:

| Gate | Question | Who can override it |
|---|---|---|
| **RBAC role assignment** | Does any role of this principal, at this scope or above, include the action? | Anyone who can write role assignments at that scope. |
| **Deny assignment** | Is this principal directly denied this action here? | Only by changing the thing that created it (the deployment stack or managed app). You cannot write deny assignments yourself. Deny wins over allow. |
| **Resource lock** | Is there a `CanNotDelete` or `ReadOnly` lock here or above? | Anyone with `Microsoft.Authorization/locks/*`, which includes **Owner** and User Access Administrator. |
| **Azure Policy** | Does any assigned policy deny this form of resource or this action? | Anyone who can change the assignment, or give an exemption, at the assignment's scope. |

**The everyday analogy:** for most people, a block of flats works well:

- **RBAC** is your **keycard**. It opens doors.
- **Azure Policy** is the **building regulations**. In any flat, you cannot remove a wall that holds up the building.
- A **lock** is a **"do not remove" sticker**. It stops accidents, but the flat's owner can remove it.
- A **deny assignment** from a deployment stack is a **locked cabinet** with a list of named key holders. Even the building owner is not on the list unless someone added them.

But an inspector checks building regulations once. Azure Policy checks every request, at once. A `modify` policy can even change your plans before the check.

#### Worked example: the 16:40 DELETE, replayed against the target design

This is the same `DELETE resourceGroups/rg-tracking`, sent by the same engineer, after Chapter 2's controls are in place:

| Gate | Month 1 | Target design |
|---|---|---|
| RBAC | Permanent Owner: allowed | Contributor for daily work. Contributor *can* delete resource groups, so it is still allowed |
| Deny assignment | None | None: `rg-tracking` belongs to an application, not the platform, so no stack protects it |
| Lock | None | `CanNotDelete` on the stateful resources (those that hold data), created by IaC: **denied** |
| Policy | Nothing about deletes | `denyAction` on resources tagged `protection: critical`, which also blocks deleting the whole resource group: **denied** |

Two gates now say no. Neither depends on the engineer reading the list carefully. Look at the RBAC row. Least privilege alone would not stop this, because a normal Contributor can delete.

> **Boundary check:** the four gates cover the **control plane** only. None of them sees a blob being deleted, a database row being dropped or a message being purged. Those need data-plane RBAC, soft delete and backups. Also, someone can open every gate, so ask who that someone is.

**Edge cases and exceptions:**

- **Deny wins over allow, but only for deny assignments.** A deny assignment beats any role. `NotActions` in a role does not deny anything (see below).

> **Aha!** "Why is Owner blocked by a deny policy?" Owner is an RBAC idea, and Policy does not ask RBAC when it checks the resource. An Owner can still *change the policy assignment* if it is assigned at a scope where they are Owner. So assign guardrails on a **management group**, above the level where application Owners have rights. A subscription Owner cannot edit, delete or exempt an assignment made on the `corp` management group. Exemptions need permission on the assignment itself. Check the current docs for the exact action.

### RBAC in one page

**In plain English:** RBAC answers "who can do what, where". A role is a list of allowed actions. An assignment gives that list to a person, group or identity at one level of the tree. Everything below that level gets it too.

**The everyday analogy:** a job description for one department. "Ward nurse, Ward 7" lets you do nurse tasks on Ward 7 and every room in it, but nothing in the pharmacy. In a real hospital, two job descriptions do not combine. In Azure, roles add up. A person in two groups has the actions of both roles at once.

A **role definition** is a list of permissions:

- `Actions`: control-plane operations that are allowed, with wildcards (`Microsoft.Storage/*`).
- `NotActions`: operations **removed** from `Actions` *inside this role*. This is not a deny. If another role gives the same action, the principal has it.
- `DataActions` and `NotDataActions`: the same idea for data-plane operations (read a blob, send a Service Bus message).
- `AssignableScopes`: where you may assign this role.

A **role assignment** links a **principal** (user, group, service principal or managed identity) to a **role definition** at a **scope**. A scope is a management group, subscription, resource group or resource. Assignments **add up** and **pass down**.

The built-in roles you will use most:

| Role | Can do | Can't do |
|---|---|---|
| **Owner** | Everything, including role assignments and removing locks. | Only what deny assignments and policy block. |
| **Contributor** | Create and manage all resources. | Assign roles, or manage locks or policy (its `NotActions` remove most `Microsoft.Authorization` writes). |
| **Reader** | View. | Change anything. |
| **User Access Administrator** | Manage role assignments. | Manage resources. |
| **Role Based Access Control Administrator** | Manage role assignments. You can **limit it with conditions** to certain roles and principal types. | Manage resources. |

The last one removes the need for Owner "because we keep needing to assign roles". Give the team lead **Contributor** plus **Role Based Access Control Administrator**. Add a condition: "may only assign Reader, Storage Blob Data Reader or Key Vault Secrets User, and only to groups or managed identities".

The lead can give their app's managed identities access, but cannot make themselves Owner.

#### Worked example: giving ShipTrack's team lead what they need, and no more

ShipTrack's team lead needs to deploy the app and give its managed identity access to Key Vault and blob storage. Before Chapter 2, the answer was Owner. Now:

1. **Contributor** on the ShipTrack landing-zone subscription, through the team's group.
2. **Role Based Access Control Administrator** on the same subscription. A condition allows only Key Vault Secrets User and Storage Blob Data Reader, and only to managed identities.
3. The lead assigns Key Vault Secrets User to `id-shiptrack-api`: **allowed**.
4. The lead tries to assign Owner to their own account: **denied** by the condition.

The team releases without a ticket, and nobody got the power to make themselves Owner.

**Custom roles** fill the gaps. AetherCorp creates two:

- **Landing Zone Application Owner**: Contributor's actions, without creating public IPs and peering, plus reading the platform's Private DNS Zones.
- **Network Operator**: read everything in the connectivity subscription. Write only route tables, NSGs and firewall policy rule collections.

Custom roles have limits (roughly 5,000 per tenant). There are also restrictions when a role can be assigned on a management group, for example no `DataActions` there. Check the current docs before you design many roles close to these limits.

> **Boundary check:** RBAC says who may act, not what the result may look like. It cannot say "only in UK South" or "never with a public IP". That is policy's job. Also, RBAC controls the control plane: Reader on the subscription gives no access to blob data at all. For example, with Reader, Seema sees that a storage account exists, but she can't open a file in it.

**Edge cases and exceptions:**

- **Keys are a back door to data.** Contributor can list a storage account's keys. A key gives full access to the data, whatever the data-plane roles say. Turn off shared key access where you can. Then data access goes through Entra ID and data-plane roles.

> **Watch out!** `NotActions` is the most misunderstood field in Azure RBAC. Say you give someone a custom role with `NotActions: Microsoft.Network/publicIPAddresses/write`. **And** they are also in a group with Contributor. Then they can create public IPs. To really block an action for everyone, use **Azure Policy** (deny the resource) or a **deny assignment** (through a deployment stack).

### PIM: Owner on request, not on payroll

**In plain English:** people do not hold powerful roles all the time. They are *eligible* for them (allowed to ask). When they need one, they ask, prove who they are and say why. They get it for an hour or two. Then it disappears by itself, and the log records it. For example, Ritu becomes Owner before lunch for one change. After lunch she isn't Owner any more, and she had to do nothing.

**The everyday analogy:** the cupboard for controlled drugs on a hospital ward. Nurses do not carry the key. They sign it out, a second person watches, and a record shows who, when and why. But somebody must bring the cupboard key back. A PIM role ends by itself, so nobody has to remember to return it.

**Privileged Identity Management (PIM)** turns permanent roles into **eligible** ones. When an eligible user needs a role, they activate it:

1. They pass MFA (a second sign-in check).
2. They give a reason (often a ticket number).
3. If set, they wait for approval.
4. They get the role for a limited time, and then it ends.

PIM logs every activation. It also runs **access reviews**, so eligibility does not slowly pile up. It works for Azure resource roles and Entra roles. With **PIM for Groups**, you can give membership of a powerful group only when needed. PIM needs Microsoft Entra ID P2 or Microsoft Entra ID Governance licensing. Check current licensing.

```mermaid
sequenceDiagram
  participant Eng as Support engineer
  participant PIM as Privileged Identity Management
  participant Appr as Approver on the platform team
  participant ARM as Azure Resource Manager
  Eng->>PIM: Activate Owner on sub-tracking-prod for 1 hour, ticket INC-2231
  PIM->>Eng: Require MFA
  Eng-->>PIM: MFA satisfied
  PIM->>Appr: Approval request with justification
  Appr-->>PIM: Approve
  PIM->>ARM: Create time-bound role assignment
  Eng->>ARM: Perform the change
  Note over PIM,ARM: Assignment removed automatically after 1 hour
```

At AetherCorp, the 38 permanent Owners change to:

- **four** eligible platform Owners on a management group;
- eligible Owner on each landing-zone subscription for the two leads of each application team.

For daily work, everyone works as Contributor (or the custom application role). Two **break-glass** (emergency only) accounts hold permanent Global Administrator. They are excluded from normal Conditional Access (sign-in rules), watched by alerts and tested every quarter.

The [Security and Identity track](#sec-story) covers the deep identity design (Conditional Access, break-glass steps, workload identities). Here you only need to know that **PIM makes "nobody has permanent Owner" realistic**.

#### Worked example: would PIM alone have saved `rg-tracking`?

No, and this surprises people. With PIM, the support engineer works as Contributor, and **Contributor can delete resource groups**. PIM cuts the number of people who can change roles, remove locks or change policy from 38 to a few.

It does nothing about destructive actions that normal roles already include. So the target design uses PIM together with `CanNotDelete` locks and `denyAction`.

> **Boundary check:** PIM limits permanent access. It does not judge what someone does while a role is active. An approver who approves everything at 2 a.m. checks nothing. Keep activation times short, require approval on management groups, and review the activation log.

**Edge cases and exceptions:**

- **Approvers are asleep.** An incident at 3 a.m. needs Owner, and the only approver is on holiday. Name at least two approvers per role. Test the break-glass path every quarter, as AetherCorp does.

> 🔗 **Workload deep dive:** for least privilege on the application side (a managed identity per service, no secrets in pipelines), see the Services track. It covers [managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service) and [guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

### Anatomy of a policy definition

**In plain English:** a policy definition is an "if this, then that" rule about what resources may look like. The "if" looks at the properties of a create or update request. The "then" says what to do on a match: block it, flag it, fix it or ignore it.

**The everyday analogy:** one rule in the building regulations: "if the wall holds up the building, then you may not remove it". It does not care who the builder is, only what the plan says. But an inspector can walk around the house and look. Azure Policy can only read properties that have an **alias** (a policy name for that property). It cannot see a property with no alias.

A policy definition is a JSON document with a rule and an effect. This is AetherCorp's custom version of "no anonymous blob access":

```json
{
  "properties": {
    "displayName": "Storage accounts must not allow anonymous blob access",
    "description": "Denies storage accounts where allowBlobPublicAccess is not false.",
    "mode": "Indexed",
    "metadata": { "category": "Storage", "version": "1.0.0" },
    "parameters": {
      "effect": {
        "type": "String",
        "allowedValues": [ "Audit", "Deny", "Disabled" ],
        "defaultValue": "Deny"
      }
    },
    "policyRule": {
      "if": {
        "allOf": [
          { "field": "type", "equals": "Microsoft.Storage/storageAccounts" },
          { "field": "Microsoft.Storage/storageAccounts/allowBlobPublicAccess", "notEquals": false }
        ]
      },
      "then": { "effect": "[parameters('effect')]" }
    }
  }
}
```

(Azure has a built-in policy that does the same thing. AetherCorp prefers built-ins where they exist. The custom version is here so you can see the parts.)

```mermaid
mindmap
  root((Policy definition))
    Identity
      displayName
      description
      metadata category and version
    Mode
      All
      Indexed
      Resource provider modes
    Parameters
      effect as a parameter
      allowed values
      defaults
    Policy rule
      if conditions
        field with aliases
        value and count
        allOf and anyOf
      then effect
        details for DINE and modify
```

The important parts:

- **`mode`**: decides which things the policy checks.
  - `All` checks resource groups, subscriptions and every resource type.
  - `Indexed` checks only types that support tags and location. Use it for tag and location policies, so you get no false failures on things that cannot have tags.
  - **Resource provider modes** such as `Microsoft.Kubernetes.Data`, `Microsoft.KeyVault.Data` and `Microsoft.Network.Data` check objects inside a service (Kubernetes admission, Key Vault certificates, AVNM network group membership).
- **Aliases** link names like `Microsoft.Storage/storageAccounts/allowBlobPublicAccess` to properties in the ARM request. If a property has no alias, policy cannot see it. `az provider show` or the policy extension in VS Code lists them.
- **Conditions**: `field`, `value`, `count` (for lists such as NSG rules), with `equals`, `in`, `like`, `contains`, `exists` and others. You combine them with `allOf`, `anyOf` and `not`.
- **`effect` as a parameter**: almost every good policy takes its effect as a parameter. Then the same definition can run as `Audit` in the first stage and `Deny` later, with no new definition.

#### Worked example: three requests against the custom definition

| Request | `allowBlobPublicAccess` in the request | Result |
|---|---|---|
| Amit's new module | `false` | The condition does not match: **allowed** |
| An old template copied from the wiki | `true` | It matches: **denied**, with the non-compliance message |
| A Key Vault | Not a storage account | The `type` condition fails, so the rule does not apply |

> **Boundary check:** a definition sees only the ARM request and its aliases. It cannot see data, the network path, or settings that a service adds by default after the request. And a definition does nothing until it is **assigned**.

**Edge cases and exceptions:**

- **A missing property.** If a template leaves out `allowBlobPublicAccess`, the field can count as missing. Then `notEquals: false` matches, and a safe deployment can be denied. Set protected properties clearly in your modules, and test with `what-if`.
- **List properties.** A rule on `securityRules[*]` behaves differently from one that uses `count`. For "no NSG rule may allow port 3389 from the internet", use `count` with a `where` clause. Then one bad rule in a list of twenty is caught.

> **Mini-challenge:** A colleague writes a location policy with `mode: All` and `deny` for anything outside UK South and UK West. The next day, several deployments fail for resources that have no real location. What went wrong?
>
> <details><summary>Answer</summary>
>
> Some resources give their location as `global` (for example Front Door profiles and DNS zones). `mode: All` also checks types where location means little. So the rule denies them all. The built-in allowed-locations policy uses **`Indexed`** mode and skips `global` on purpose, so start from the built-in. Also roll out in `Audit` first. Then false alarms show up in a report, not as failed pipelines.
>
> </details>

### All eleven effects

**In plain English:** an effect is what a policy does when its rule matches. It can block a request, allow it with a note, or change it. It can deploy something beside it, ask a person to confirm it, or stop a delete. When you pick the effect, you pick how strict and how helpful the rule is.

**The everyday analogy:** staff on a building site.

- One inspector rejects the plan (`deny`).
- Another writes it down (`audit`).
- A repair worker adds the missing handrail (`modify`, `deployIfNotExists`).
- The site manager signs a form (`manual`).
- A guard stands by the demolition crane (`denyAction`).

On a site, these people argue. In Azure, the order is fixed (next section).

Microsoft's effect documentation lists **eleven** effects:

| Effect | What it does | Typical AetherCorp use | Needs a managed identity? |
|---|---|---|---|
| `disabled` | Turns the policy off for this assignment. | The "off" value of an effect parameter. | No |
| `append` | Adds fields to the request before it is processed. Older and more limited than `modify`. | Adding a default IP rule to a storage firewall. | No |
| `modify` | Adds, replaces or removes **tags** and some properties on create or update. Can fix existing resources through remediation (a fix run). | Copy `costCentre` from the resource group; force `minimumTlsVersion`. | **Yes**, for remediation |
| `deny` | Rejects the create or update with 403 `RequestDisallowedByPolicy`. | No public IPs in Corp; allowed regions; no public blob access. | No |
| `audit` | Allows the request and marks the resource **non-compliant** (breaking the rule). | The first stage of every new rule. | No |
| `manual` | Lets a person **attest** (confirm by hand) controls that cannot be checked by software. | Legal controls such as "an incident response plan exists". | No |
| `auditIfNotExists` | After the resource is created, checks that a **related** resource exists, and audits if not. | "VMs must have the monitoring agent extension". | No |
| `deployIfNotExists` | After the resource is created, deploys an ARM template if a related resource is missing. Fixes existing resources through remediation. | Diagnostic settings to the central Log Analytics workspace; Private DNS records for private endpoints. | **Yes** |
| `denyAction` | Blocks some **actions** (today, delete) on matching resources, although the resource itself is allowed. | "Nothing tagged `protection: critical` may be deleted". | No |
| `mutate` | Changes objects in resource-provider mode. Used with Kubernetes policies through the Azure Policy add-on. | Rarely used at platform level; check the current docs. | No |
| `addToNetworkGroup` | Adds matching virtual networks to an **Azure Virtual Network Manager** dynamic network group (`Microsoft.Network.Data` mode). | Every spoke tagged `archetype: corp` joins the Corp network group automatically. | No |

#### Worked example: turning wiki rules into effects

Sanjay and Manoj go through the 23-page wiki one rule at a time:

| Wiki rule | Effect | Why that effect |
|---|---|---|
| "No public storage" | `deny` | It must never exist, and the fix is one property |
| "Diagnostics on everything" | `deployIfNotExists` | The platform can add it better than a person |
| "Mandatory tags" | `deny` on resource groups, `modify` on resources | Developers type nothing |
| "Backups on production VMs" | `auditIfNotExists` first | Report before you start deploying backup protection |
| "An incident response plan exists" | `manual` | There is no property to check, so a person confirms it |

> **Boundary check:** an effect only acts when Azure checks the rule. `deny` and `modify` act on requests. The "IfNotExists" effects act after creation. None of them changes existing resources without a remediation task. A strong effect does not make a rule apply to the past.

**Edge cases and exceptions:**

- **Today `denyAction` covers only deletes.** It does not stop someone *changing* a critical resource. Where changes also matter, add stacks or locks.

> **Watch out!** Some blogs and practice tests mention "addToNetworkSecurityGroup". It does not exist. The real effect is **`addToNetworkGroup`**. It is about AVNM network groups, not NSGs.

### The order Azure evaluates effects in

**In plain English:** sometimes several policies apply to one request. Azure does not run them in the order you assigned them. It runs them by type of effect, in a fixed order. Changes happen first, then the checks. So the checks see the changed request.

**The everyday analogy:** a wedding with a dress code. A tailor at the door changes your suit (`modify`) before the doorman checks it (`deny`). The photographer notes anyone who still looks untidy (`audit`). But the tailor may only change what the policy allows, such as tags and a few properties.

When a create or update request arrives, Azure evaluates **effects** in this documented order:

```mermaid
flowchart TB
  start["Create or update request reaches Azure Policy"]
  d0["1. disabled<br/>skip these rules entirely"]
  d1["2. append and modify<br/>change the request payload"]
  d2["3. deny<br/>reject the altered request"]
  d3["4. audit<br/>mark non-compliant, allow"]
  d4["5. manual"]
  d5["6. auditIfNotExists<br/>registered for after success"]
  d6["7. denyAction<br/>evaluated last, only for the named actions"]
  rp["Resource provider returns success"]
  post["auditIfNotExists and deployIfNotExists<br/>check related resources"]
  start --> d0 --> d1 --> d2 --> d3 --> d4 --> d5 --> d6 --> rp --> post
```

Microsoft's documented order is:

1. disabled
2. append and modify
3. deny
4. audit
5. manual
6. auditIfNotExists
7. denyAction last

`auditIfNotExists` and `deployIfNotExists` really do their check **after the resource provider returns success**. The resource must exist before they can look for its related resources.

This has three results that come up in design reviews:

1. **`modify` runs before `deny`.** Say a `modify` policy copies the `costCentre` tag from the resource group, and a `deny` policy requires `costCentre`. The request **passes**, because the tag is already there when `deny` looks. So you can "require a tag" without making every developer type it.
2. **`deny` sees the changed request.** If `modify` sets `minimumTlsVersion` to `TLS1_2`, a `deny` on TLS versions below 1.2 never fires for that request.
3. **`deployIfNotExists` cannot block anything.** It runs after the event. If something *must not exist* without its partner resource, you need `deny`. Or put the partner in the same template.

#### Worked example: one storage account request, step by step

A pipeline creates `stshiptrackdocs` with `minimumTlsVersion: TLS1_0` and no tags. Its resource group has the tag `costCentre: CC-LOG-01`.

1. **`modify`** sets `minimumTlsVersion` to `TLS1_2` and adds `costCentre: CC-LOG-01`.
2. **`deny`** checks the changed request. TLS is 1.2 and the tag is there, so it passes.
3. **`audit`** finds nothing to flag.
4. The resource provider creates the account.
5. **`deployIfNotExists`** sees no diagnostic setting and deploys one.

> **Boundary check:** the order is about effects on one request, not about assignments. You cannot make one assignment "win" over another with the same effect. Effects that run after creation cannot stop anything, because the resource already exists.

**Edge cases and exceptions:**

- **Two `modify` policies disagree.** If two assignments set the same tag to different values, the result is confusing. Give each tag or property one policy that owns it.

> **Mini-challenge:** Rules: `modify` inherits `costCentre` from the resource group, and `deny` requires `costCentre` on every resource. A developer creates a resource in a correctly tagged group, *with* `costCentre: CC-WRONG`. What happens?
>
> <details><summary>Answer</summary>
>
> It depends on the `modify` operation. The built-in "inherit a tag from the resource group **if missing**" adds the tag only when it is missing. So `CC-WRONG` stays, `deny` sees a tag, and the request passes with the wrong cost centre. To force the right value, use an operation that replaces the tag (the built-in "inherit a tag from the resource group", without "if missing"). Or `deny` values that are not on an allowed list. Choose on purpose, because forcing also overrides real exceptions.
>
> </details>

### deployIfNotExists and modify: remediation with a managed identity

**In plain English:** some policies fix things instead of blocking them. To fix things they need permissions. So the assignment gets its own identity, and you give it exactly the roles it needs. New resources are fixed automatically. Existing ones wait for a remediation task.

**The everyday analogy:** a building caretaker who fixes broken handrails. The caretaker needs a key to every floor (role assignments). The caretaker only visits new flats automatically. Older flats need a work order (a remediation task). But a caretaker without a key would tell you. A policy identity without roles just fails silently, unless you set an alert.

`deployIfNotExists` (DINE) and `modify` change resources, so they need an identity. The **policy assignment** gets a **managed identity** (system-assigned or user-assigned). That identity needs **role assignments** with the roles listed in the definition's `roleDefinitionIds`.

```mermaid
sequenceDiagram
  participant Coder as App team pipeline
  participant ARM as Azure Resource Manager
  participant Pol as Azure Policy
  participant MI as Assignment managed identity
  participant LA as Log Analytics workspace
  Coder->>ARM: Create Key Vault kv-tracking-prod
  ARM-->>Coder: Created
  ARM->>Pol: Post-create evaluation of DINE rules
  Pol->>Pol: existenceCondition finds no diagnostic setting to the central workspace
  Pol->>MI: Deploy the template from the policy details
  MI->>ARM: PUT diagnosticSettings on kv-tracking-prod
  ARM-->>MI: Created, MI holds Log Analytics Contributor and Monitoring Contributor
  ARM->>LA: Key Vault audit logs start flowing
  Note over Pol,LA: Existing vaults need a remediation task to get the same fix
```

"The rule has been on since yesterday," says Kiran. "Why does this old Key Vault still send no logs?"

"Because it was there before the rule," says Manoj. "DINE repairs **new or updated** resources by itself. For the **existing** ones, we must start a **remediation task**."

The task deploys the fix to each non-compliant resource with the same identity.

There are two common traps:

- **The portal gives the identity its roles for you. IaC (infrastructure as code) does not.** If you assign a DINE policy in Bicep or Terraform, you must also create the role assignments for the identity. Their scope must cover the target resources *and* anything the template touches, such as the central Log Analytics workspace in the Management subscription. Otherwise every remediation fails with an authorisation error that is easy to miss.
- **Assignment location.** An assignment with a managed identity needs a `location`. It does not limit where the policy applies. It is where the identity's metadata is stored. Pick your main region and always use it.

#### Worked example: Key Vault diagnostics, estate-wide

The diagnostics assignment goes live on a Monday. By Tuesday, compliance shows 212 existing Key Vaults without diagnostics (illustrative). A remediation task is created for all 212:

- 190 succeed within the hour.
- 22 fail with authorisation errors. They are in subscriptions where the role assignment had not spread yet, or the role on the target workspace was missing.
- After you give the role on the workspace in the Management subscription, a second run fixes the rest.

The most important result is a new alert on failed remediation tasks. Without it, nobody would notice the 22 until the auditor came.

> **Boundary check:** DINE adds a related resource after the event, with a delay. It cannot promise that something exists before first use. It cannot fix what its template does not cover. If the app needs diagnostics from its first request, put them in the app's template.

**Edge cases and exceptions:**

- **Two writers, one setting.** If the app's own template also deploys a diagnostic setting with different categories, DINE and the app can overwrite each other. Agree who owns it: the platform for the central copy, the app for its own extra destination.

### Initiatives, assignments, parameters and exemptions

**In plain English:** an initiative groups related policies so you assign and track them as one. An assignment applies a policy or initiative at a scope, with settings for that scope. An exemption says "not here, for now, for this reason", and it stays visible.

**The everyday analogy:** a school rulebook given to every class. An exemption is a signed note from the head teacher. It says which rule, for whom and until when. `notScopes` is like tearing the page out of one class's copy: nobody can see it was there. But a paper note can be forgotten. An exemption with `expiresOn` ends by itself on that day.

```mermaid
erDiagram
  POLICY_DEFINITION }o--o{ INITIATIVE : "grouped into"
  INITIATIVE ||--o{ ASSIGNMENT : "assigned as"
  POLICY_DEFINITION ||--o{ ASSIGNMENT : "or assigned directly"
  ASSIGNMENT ||--o| MANAGED_IDENTITY : "uses for DINE and modify"
  MANAGED_IDENTITY ||--o{ ROLE_ASSIGNMENT : "needs"
  ASSIGNMENT ||--o{ EXEMPTION : "can be waived by"
  ASSIGNMENT ||--o{ REMEDIATION_TASK : "fixed by"
  ASSIGNMENT {
    string scope
    string enforcementMode
    array notScopes
    object parameters
  }
  EXEMPTION {
    string category
    datetime expiresOn
    array policyDefinitionReferenceIds
  }
```

**Initiatives** (policy set definitions) group definitions that belong together, such as "Corp landing zone baseline". Initiative parameters pass down to the member definitions. So one `effect` parameter can change a whole group from `Audit` to `Deny`.

Built-in initiatives include the **Microsoft cloud security benchmark** (Defender for Cloud assigns it by default). There are also legal and standard sets such as ISO 27001 and NIST SP 800-53, which group policies by control with `policyDefinitionGroups`.

**Assignments** apply a definition or initiative at a scope. The important properties:

- `scope` and `notScopes` (leave out a child scope completely);
- `parameters` (the values for this scope, for example `effect: Audit`);
- `enforcementMode`: `Default` enforces. **`DoNotEnforce`** checks and reports compliance **without** denying or auto-deploying. It is the safest way to see what a `deny` *would* do in production;
- `nonComplianceMessages`: the plain sentence a developer sees in the 403 error. For example: "Corp landing zones don't allow public IPs. Use the platform's Application Gateway; see the platform wiki". This saves a support ticket every time;
- `identity` and `location`, for DINE and modify;
- `resourceSelectors` and `overrides`, which roll out an assignment by location or change an effect for some resources. This is how you build rings (stages). Check the current docs for their status and limits.

**Exemptions** are the right way to say "not here". An exemption targets one assignment at a scope (a subscription, resource group or single resource). It can name only some definitions in an initiative. It has a **category** and an **expiry date**:

- `Waiver` means "we accept the risk";
- `Mitigated` means "we handle it another way".

Exempt resources show as **Exempt** in compliance, so auditors can see them. `notScopes` removes the scope from the report silently. AetherCorp's rule: every exemption expires within 90 days, links to a risk record, and has an approver from Sanjay's team.

#### Worked example: the legacy product-image container

An old container of product images still needs anonymous read while it moves behind Front Door:

1. The team creates risk record RSK-114. Sanjay approves a `Waiver` for only the `noPublicBlob` member, ending in 90 days.
2. The team's pipeline deploys the exemption (the Bicep is in the IaC section). Compliance shows **Exempt**, not Compliant, so the auditor sees it.
3. Day 88: the migration finishes and public access is turned off. Day 90: the exemption ends. If the migration was late, the account would show Non-compliant again. That is what we want.

> **Boundary check:** an exemption turns off the check. It does not remove the risk. An exemption on a `deny` lets the risky change through. For example, that image container has its paper in order, and for 90 days it is still public. Choose the category honestly: use `Mitigated` only when another control really handles the risk.

**Edge cases and exceptions:**

- **Exempting the whole initiative.** An exemption without `policyDefinitionReferenceIds` turns off every member, not just one rule. Always name the members.

### Compliance states and how long they take

**In plain English:** blocking happens at once, but the compliance report is made later. New assignments and new resources appear after a delay. The full report updates about once a day.

**The everyday analogy:** a doorman and a register. The doorman stops people at the door at once (`deny`). The register is taken once a day, so it can miss someone who just came in. You can also ask for an extra register (an on-demand scan), but it still takes time.

```mermaid
stateDiagram-v2
  [*] --> NotStarted: assignment created
  NotStarted --> Compliant: first evaluation passes
  NotStarted --> NonCompliant: first evaluation fails
  Compliant --> NonCompliant: resource changed or rule tightened
  NonCompliant --> Remediating: remediation task runs
  Remediating --> Compliant: fix deployed
  Remediating --> NonCompliant: remediation failed
  NonCompliant --> Exempt: exemption granted
  Exempt --> NonCompliant: exemption expires
  Compliant --> [*]: assignment removed
```

Compliance is **eventually consistent** (it becomes correct after a while). A `deny` happens at once, when the request arrives. The **compliance dashboard** catches up later. For example, you repair an account, look at once, and it is still on the red list. That is normal. These are rough figures. Check the current docs, because they change:

- a **new or changed assignment** takes some minutes to start applying. Its first full check of existing resources can take half an hour or more on a large scope;
- a resource you **create or update** gets its compliance state within minutes;
- a **standard evaluation cycle** runs about once every 24 hours for everything;
- you can start an **on-demand scan** (`az policy state trigger-scan`). It runs in the background and can take a while on big subscriptions.

There are other states (`Conflicting`, `Error`, `Unknown` for manual policies, and a protected state for `denyAction`). Check the current docs for the full list.

> **Boundary check:** the compliance percentage counts checked resources. It does not measure risk. 98% compliant can still mean one public storage account with customer data. Read the non-compliant list by how serious each item is, not only the number.

**Edge cases and exceptions:**

- **Not started does not mean non-compliant.** A new assignment can show resources with no state yet. Do not wake anyone until the first check has finished.

> **Watch out!** The most common governance ticket in the first week is: "I assigned the policy and the dashboard still says 0% compliant, so it's broken". Usually the check has not finished. Run a scan, wait, and look at the **activity log** for the assignment before you debug the rule.

### Resource locks and their traps

**In plain English:** a lock is a simple flag on a resource, resource group or subscription that says "do not delete" or "do not change". It stops accidents. It does not stop anyone who has permission to remove the lock.

There are two levels of lock:

- **`CanNotDelete`**: authorised users can read and change the resource, but cannot delete it.
- **`ReadOnly`**: authorised users can read it but cannot change or delete it. It is like giving everyone only Reader on that resource.

Locks pass down from subscription and resource group to everything below. They are cheap and quick, and they would have saved `rg-tracking`. They also cause problems. Then people remove them and forget to put them back:

| Trap | What happens |
|---|---|
| **Owners can remove locks.** | Locks stop accidents, not admins who want to remove them. Owner and User Access Administrator include `Microsoft.Authorization/locks/*`. |
| **`ReadOnly` blocks POST operations that look like reads.** | On a storage account, listing keys is a POST. So apps and tools that use keys can break. In several services, "list" or "connect" operations are POSTs. |
| **`ReadOnly` blocks scaling and settings changes.** | An App Service plan under a `ReadOnly` lock cannot scale automatically or change settings. |
| **`CanNotDelete` on a resource group with VM backups.** | Azure Backup cannot delete old restore points, so backups fail in the end. Microsoft documents this. Kiran's team hit it. |
| **Locks do not protect data.** | A `CanNotDelete` lock on a storage account does not stop deleting blobs. A lock on a SQL server does not stop `DROP TABLE`. Use soft delete, versioning, backups and data-plane RBAC. |
| **IaC that replaces resources fails.** | A Terraform plan that must delete and recreate a locked resource fails halfway. Sometimes it leaves a half-done state. |
| **Locks on a resource group block some child operations** | Creating or deleting things that the platform manages for you (for example, cleaning deployment history) can fail in surprising places. |

#### Worked example: which lock where

| Resource | Lock | Why |
|---|---|---|
| ShipTrack's Azure SQL server | `CanNotDelete` | It holds data. Changes must still work |
| The tracking App Service plan | None | It holds no data, IaC can rebuild it in 20 minutes, and it must autoscale |
| The resource group with VM backups | None | `CanNotDelete` there breaks restore point clean-up |
| Hub firewall and DNS | Not a lock: a stack with `denyWriteAndDelete` | Needs protection that Owners cannot remove |

> **Boundary check:** locks only cover the control plane. Anyone with `Microsoft.Authorization/locks/*` can remove them. A lock is like a seatbelt, not a safe.

**Edge cases and exceptions:**

- **Locks added outside IaC.** A lock added by hand disappears after the next rebuild, and nobody notices. Create locks in the same template as the resource.

AetherCorp agrees on this rule:

- `CanNotDelete` on production resources that hold data, and on the platform's connectivity resources;
- almost never `ReadOnly`;
- IaC creates the locks, so they come back after any rebuild;
- **deployment stack deny settings** for platform resources that need stronger protection than Owners can remove.

### Blueprints: what is retiring and when

**In plain English:** Azure Blueprints put templates, policies, roles and locks into one versioned package that you could assign. Microsoft is switching it off in stages. When it goes, its locks go too. Three tools that you probably already use now do its jobs.

Azure Blueprints combined three things:

- **artifacts** (ARM templates, policy assignments, role assignments, resource groups);
- **versioned definitions** that you could publish and assign;
- **blueprint locks**, which were deny assignments that even Owners could not get past.

It never left preview in its original form. Now it is retiring in stages:

```mermaid
timeline
  title Azure Blueprints retirement
  31 July 2026 : No new blueprint definitions or versions
  31 October 2026 : No edits to definitions : No new assignments
  31 December 2026 : No edits to existing assignments
  31 January 2027 : Blueprints API switched off : Remaining blueprint locks removed
```

Its jobs are split like this:

- **Template Specs** take over **artifacts and versioning**: a versioned Bicep or ARM template stored as an Azure resource. RBAC controls who can read and deploy it.
- **Deployment stacks** take over **assignment, lifecycle and locking**. Microsoft names stacks as the preferred replacement.
- The **policy assignments** and **role assignments** that the blueprint created become normal assignments that you manage in your policy-as-code repo.

```mermaid
flowchart LR
  subgraph old["Azure Blueprint, retiring"]
    bdef["Blueprint definition and versions"]
    bart["Artifacts: templates, policy, roles"]
    block["Blueprint locks"]
  end
  subgraph new["Replacement"]
    ts["Template Specs<br/>versioned templates"]
    pac["Policy as code repo<br/>definitions and assignments"]
    ds["Deployment stack<br/>lifecycle and deny settings"]
  end
  bdef --> ts
  bart --> pac
  bart --> ts
  block --> ds
```

> **Boundary check:** on 31 January 2027 the blueprint **locks** are removed without warning. The resources that the blueprint deployed stay. Its policy and role assignments also stay, and someone must then own them. List them before that date.

"It goes away anyway," says Manoj. "Let's remove it today."

"And who holds my network tomorrow?" asks Ritu.

**Edge cases and exceptions:**

- **The order matters.** Unassigning a blueprint removes its locks at once. Build and check the new stack first (the third war story shows why).

### Deployment stacks: lifecycle plus deny settings

**In plain English:** a deployment stack is a deployment that keeps a list of what it created. It can protect those resources from everyone except named identities. It can also clean up anything that you remove from the template.

**The everyday analogy:** a museum display case with an alarm. Only the named staff can open it, and a card lists every object inside. But the case only protects what is on the card. A resource that someone added by hand, outside the stack, has no protection.

A **deployment stack** remembers what it created. You deploy a template as a stack on a resource group, subscription or management group. The stack keeps a list of its **managed resources**. Stacks are generally available since **May 2024**.

Two settings do the work:

- **`denySettings`** create deny assignments on the managed resources:
  - `mode`: `none`, `denyDelete` (like a lock that Owners cannot remove), or `denyWriteAndDelete` (only the stack can change them);
  - **excluded principals**: identities that are still allowed, usually the platform pipeline's managed identity and a break-glass group;
  - **excluded actions**: some operations to allow, for example reading storage keys;
  - **apply to child scopes**: also deny on resources inside the managed ones.
- **`actionOnUnmanage`**: what happens when you remove a resource from the template and deploy again. **Detach** leaves it running but no longer managed. **Delete** removes it. You can choose per category (resources, resource groups, management groups). Check the current docs for the exact value names.

```mermaid
flowchart TB
  pipe["Platform pipeline<br/>excluded principal"]
  stack["Deployment stack hub-connectivity<br/>denyWriteAndDelete"]
  subgraph conn["Connectivity subscription"]
    vnet["Virtual Network hub"]
    fw["Azure Firewall"]
    dns["Private DNS Zone set"]
    res["DNS Private Resolver"]
  end
  owner["Subscription Owner via PIM"]
  pipe -->|"deploys and updates"| stack
  stack -->|"manages and protects"| conn
  owner -.->|"write or delete denied"| fw
```

That is what the hub network needs. The blueprint lock disappears on 31 January 2027. A stack with `denyWriteAndDelete`, with the pipeline as the excluded principal, gives **stronger** protection than the blueprint did. It also cleans up leftover resources, which the blueprint never did.

#### Worked example: a 2 a.m. firewall change

During an incident, a network engineer uses PIM to become Owner on the connectivity subscription. She tries to add a firewall rule in the portal. The stack's deny assignment refuses, because Owner is not an excluded principal.

The engineer raises an emergency pull request instead. The pipeline is excluded, so it deploys the rule in minutes. The rule is in code, reviewed and repeatable.

If the pipeline is down, the break-glass group, also excluded, is the written last option.

> **Boundary check:** deny settings protect only the resources the stack manages, on the control plane. If you delete the stack or change its deny settings, the protection goes. So control who can manage stacks as carefully as who can be Owner.

**Edge cases and exceptions:**

- **Plan the emergency path before the emergency.** If the pipeline is the only excluded principal, a broken pipeline locks everyone out. Keep a break-glass group excluded, and test it.

> **AZ-305 exam tip:** A question may ask how to "prevent even subscription Owners from modifying the core network, while allowing the deployment pipeline". The modern answer is a **deployment stack with deny settings**, with the pipeline as an excluded principal. Locks fail because Owners can remove them. Blueprints fail because they are retiring. RBAC alone fails because Owner already has every action.

### Tagging policies that give finance a split

**In plain English:** tags only help finance if every resource has them and the values are always spelled the same. Policy does both automatically, so developers do not need to remember.

Seema's cost split needs tags on every resource that costs money. Tags do not inherit (Chapter 1). So AetherCorp uses three built-in patterns:

1. **Require a tag on resource groups** (`deny`). Every resource group must have `costCentre`, `owner` and `environment`. IaC creates resource groups, so this costs developers almost nothing.
2. **Inherit a tag from the resource group if missing** (`modify`, `Indexed` mode). Every resource gets the resource group's `costCentre` automatically. A **remediation task** adds it to existing resources.
3. **Allowed values** (`deny` with a list parameter). `environment` must be `prod`, `nonprod` or `sandbox`. Then cost reports do not split into `Prod`, `PROD` and `production`.

Cost Management also has a **tag inheritance** setting. It applies subscription and resource group tags to **cost data** only. It helps with reports, but it does not put tags on the resources, so policies that check tags do not see them.

AetherCorp uses both. The Enterprise Architecture track's [FinOps chapter](#ea-finops) explains the *why* (showback, unit economics, which tags to require). [Chapter 8](#az-cost) covers the cost architecture.

> **Boundary check:** policy makes tags exist and be consistent, not correct. For example, somebody types `CC-LOG-01` on a manufacturing group. It passes every check, and logistics gets the cost. Owners still need to check their team's cost report every month.

> **Mini-challenge:** A developer's Bicep creates a storage account with no tags, in a resource group tagged `costCentre: CC-LOG-01`. The `corp` MG has a `deny` policy "resources must have `costCentre`" and a `modify` policy "inherit `costCentre` from the resource group". Does the deployment succeed?

<details><summary>Answer</summary>

Yes. Azure evaluates `modify` **before** `deny`. The `modify` policy adds `costCentre: CC-LOG-01` to the request.

Then `deny` checks the changed request and finds the tag. The storage account is created with the tag, and the developer never typed it. (If the resource group had no `costCentre` tag, `modify` would have nothing to copy, and `deny` would block the request. That is why the resource group tag rule comes first.)

</details>

## Boundaries and the Well-Architected lens

Every tool on this page is the wrong tool somewhere. Here is where.

### When to use each control

"Why don't we use `deny` for everything?" asks Sanjay.

"Because a missing tag isn't a danger," says Manoj. "It needs help, not a closed door."

- **Azure Policy `deny`** when a resource form must never exist. Examples: public IPs in Corp, regions outside the UK and EU, public blob access, TLS below 1.2. You get compliance evidence for free.
- **`modify` and DINE** when the platform can fix something better than a person can: tags, diagnostic settings, private endpoint DNS records, Defender plans.
- **`audit`** as the first stage of every new rule. Also keep it for rules that you want to measure but cannot enforce yet.
- **`denyAction`** when a resource is allowed, but nobody may delete it, across a whole scope, chosen by tag or type, without locks.
- **RBAC with PIM** for who can act. Always through groups, always at the lowest scope that works.
- **Locks** as a cheap guard against accidents on resources that hold data, created by IaC.
- **Deployment stacks with deny settings** for platform resources that even Owners must not change outside the pipeline.

### When NOT to

"Then at least the storage rule," says Sanjay. "`deny`, from today."

"Three old apps would stop today," says Amit. "Can we see the list first?"

- **Do not use policy to protect data.** It does not see blob reads, SQL queries or API calls. Use data-plane RBAC, private endpoints and network rules.
- **Do not `deny` on day one** in a brownfield (already running) setup. First run the same assignment with `DoNotEnforce` or `audit`. Read the results, then fix or exempt, *then* enforce. Going straight to `deny` in `AetherCorp-Prod` would break three old apps.
- **Do not use `notScopes` for exceptions** that someone should review. Use exemptions with an expiry date, so they show in compliance.
- **Do not use `ReadOnly` locks** on anything that needs to scale, change keys or be managed by a platform service. The exception is when you tested every operation.
- **Do not use DINE for something that must exist before first use.** It runs after creation, with a delay. Put the partner resource in the same template, or `deny` when it is missing.
- **Do not write a custom policy when a built-in exists.** Microsoft updates built-ins when aliases and APIs change.

### Hard boundaries, quotas and limits

These come from the docs at the time of writing. **Check current limits** before you depend on them.

- **Policy evaluation is not instant** for compliance reports (above). `deny` is instant when the request arrives.
- **The number of assignments and definitions** is limited per scope (hundreds of assignments and a few thousand custom definitions per scope). Initiatives help you stay inside these limits.
- **Policy sees only properties with aliases.** A very new property may have no alias yet.
- **Role assignments per subscription** have a limit (several thousand). If you assign to groups, not single people, you stay far from it.
- **Custom roles** per tenant have a limit. Custom roles that can be assigned on a management group cannot contain `DataActions`.
- **Deny assignments** come only from Azure-managed sources (deployment stacks, managed applications, and Blueprints until they retire). You cannot write one by hand.
- **Deployment stack** deny settings have limits on excluded principals and actions. Check the current docs.
- **Locks** only cover the control plane, and Owners can remove them.
- **Blueprints**: no new assignments since 31 October 2026. No assignment edits after 31 December 2026. API off and locks removed on 31 January 2027.

### The Well-Architected view

| Point | Pillar | Why |
|---|---|---|
| Guardrails on management groups, with effects as parameters | **Security**, **Operational Excellence** | One assignment governs current and future subscriptions. You go from audit to deny with no new definitions. |
| PIM, no permanent Owner | **Security** | Fewer identities, for less time, can do the Thursday 16:40 action. |
| `modify` for tags, DINE for diagnostics | **Operational Excellence**, **Cost Optimization** | The platform does the boring compliance work. Finance gets a cost split. |
| `denyAction` and stacks for critical resources | **Reliability** | Accidental deletes become impossible, not only unlikely. |
| Exemptions with expiry and owner | **Security**, **Operational Excellence** | Exceptions are visible, reviewed and temporary. |
| Policy-as-code with rings | **Operational Excellence**, **Reliability** | A bad rule breaks a test area, not production. |
| Rebuildable from IaC | **Reliability** | Rebuilding `rg-tracking` takes a 20-minute deploy, not six hours of searching old screenshots. |

```mermaid
quadrantChart
  title Governance controls by strength and developer friction
  x-axis Weak prevention --> Strong prevention
  y-axis Low friction --> High friction
  quadrant-1 Strong but costly
  quadrant-2 Avoid
  quadrant-3 Visibility only
  quadrant-4 Sweet spot
  Wiki standards: [0.05, 0.2]
  Audit policy: [0.25, 0.1]
  Resource lock CanNotDelete: [0.5, 0.25]
  Modify and DINE: [0.6, 0.08]
  Deny policy with clear message: [0.8, 0.35]
  Stack denyWriteAndDelete: [0.9, 0.55]
  Manual approval for every change: [0.55, 0.92]
```

> 🔗 **Workload deep dive:** The Agentic SDLC track uses the same policy ideas for AI agents that deploy infrastructure. See [Azure Policy ideas for agent platforms](#agentic-enterprise/h-8-azure-policy-ideas) and [what good agent-generated Bicep looks like](#agentic-deploy-sre/h-2-what-good-agent-generated-bicep-looks-like). For a lighter version for a small team, see [the lean governance checklist](#agentic-small-team/h-the-lean-governance-checklist).

### A small change that starts a big job

Some changes look harmless because the tool that makes them is harmless. A tag is only a label. But if a clean-up job deletes everything with the tag `expires` in the past, then a tag edit is a delete command.

Think of a note on a box in the hall. "To the attic" is only paper, until the removal people come and read it.

So ask one question before a bulk change: **who reads this value, and what do they do with it?** Readers can be a clean-up script, a policy with a remediation task, a scaling rule, a backup rule or a bill report.

Protect yourself on both sides. When you **make the change**:

1. Search for the tag name in scripts, policies and pipelines.
2. Do a dry run: print which resources change, and how many.
3. Change a small group first, and wait until the next run of the readers.

When you **own the job that deletes**:

1. Check more than one fact. The date has passed, and the environment is not production, and nobody has used it lately.
2. Stop above a limit. If a normal run removes two environments, a run that wants fourteen should ask a person.
3. Mark first and delete days later, with a message to the owner.
4. Use resource locks on what must stay, and keep backups that the job can't reach.

An AI agent or an automation with the right to edit tags needs the same care. Rate its actions by what they can cause, not by the name of the tool. "Update tags" belongs behind an approval here.

**The mistake:** you give out the right to edit tags freely, because it isn't the right to delete. In this set-up it is.

## AZ-305 decision matrix

Use this when a question asks you to prevent, ensure or audit something. The action word points to the answer.

**How to read it:** look for the action word.

| Word in the question | Answer |
|---|---|
| "Prevent" | `deny`, `denyAction` or stack deny settings |
| "Ensure" or "automatically" | `modify` or DINE, plus a remediation task if existing resources are mentioned |
| "Report" | audit |
| "Who can" | RBAC or PIM |

### Choosing the control

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Prevent creation of resources outside UK South and UK West" | **Policy `deny`** (allowed locations) on an MG | RBAC cannot say "where". Audit only reports. |
| "Ensure every resource has a cost centre tag, with minimal developer effort" | **`deny`** on resource groups plus **`modify`** to copy to resources | Tags do not inherit. `deny` on every resource annoys developers. |
| "Automatically send diagnostics for all Key Vaults to a central workspace, including existing ones" | **`deployIfNotExists`** with a managed identity, plus a **remediation task** | DINE alone fixes only new and updated resources. `auditIfNotExists` only reports. |
| "Report, but don't block, VMs without backup" | **`auditIfNotExists`** (or audit) | `deny` would block deployments. |
| "Prevent deletion of resources tagged critical across all subscriptions" | A **`denyAction`** policy on an MG | You must add locks one by one, and Owners can remove them. |
| "Prevent even Owners from modifying hub network resources, except the pipeline" | A **deployment stack** with `denyWriteAndDelete` and an excluded principal | Owners can remove locks. Blueprints are retiring. |
| "Attest compliance for controls that can't be checked automatically" | The **`manual`** effect inside a standard's initiative | `audit` cannot check a process. |
| "Spokes tagged Corp must join a network group automatically" | **`addToNetworkGroup`** with AVNM | There is no "addToNetworkSecurityGroup" effect. |

### Choosing the access model

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Admins need Owner occasionally, with approval and an audit trail" | A **PIM eligible** assignment with approval and MFA | Permanent Owner is always on. Manual tickets do not end the access automatically. |
| "Team leads must assign roles to their app identities but not to themselves as Owner" | **Role Based Access Control Administrator** with conditions | User Access Administrator can assign any role, including Owner. |
| "Grant a narrow set of network write permissions" | A **custom role** assigned to a group | Network Contributor gives more than needed. |
| "Block an action for everyone, regardless of other roles" | **Policy** or **stack deny settings** | `NotActions` does not deny when another role gives the action. |
| "One person needs read access to one storage account's blobs" | **Storage Blob Data Reader** on that account, through a group | Reader on the subscription gives control-plane read but no blob data. |

### Rolling out and replacing

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "See the impact of a deny policy in production without breaking anything" | An assignment with **`enforcementMode: DoNotEnforce`** | A test subscription does not have production's real resources. |
| "A team needs a temporary exception for 30 days with risk sign-off" | An **exemption** (`Waiver`) with `expiresOn` | `notScopes` is permanent and does not show in compliance. |
| "Replace an Azure Blueprints assignment" | **Template Specs** for versioned templates, **deployment stacks** for lifecycle and locks, normal policy assignments | Blueprints stop taking assignment edits after 31 December 2026 and switch off on 31 January 2027. |
| "Version and share approved templates with RBAC on who can deploy them" | **Template Specs** | A storage account full of templates has no versions and no deploy RBAC. |

> **AZ-305 exam tip:** Watch for questions that mix "prevent" and "remediate existing". `deny` stops new breaks but leaves old ones. `modify` and DINE fix existing resources **only** through a remediation task. If the question needs both, the answer is usually an **initiative** that contains both effects.

> **Mini-challenge:** Exam-style: "All new and existing virtual machines must send logs to a central workspace. Developers must not be blocked from deploying." Which effect, and what else does the answer need?
>
> <details><summary>Answer</summary>
>
> Use **`deployIfNotExists`**. It needs a managed identity with the roles in the definition's `roleDefinitionIds` (also on the central workspace), plus a **remediation task** for the existing VMs. `deny` would block developers. `auditIfNotExists` only reports. DINE without remediation fixes only new and updated VMs.
>
> </details>

## Infrastructure as code

A rule in a repository has a history, a reviewer and a way back. A rule that somebody clicks in the portal has no reviewer.

> [!TIP]
> Start a new rule in audit mode or DoNotEnforce. Enforce it after you've seen what it would block.

AetherCorp keeps its governance in one repository, `platform-governance`. Manoj's team owns it, and Sanjay must review anything under `policies/`. Below are **shapes** (outlines). Property names and API versions are **shape only — check the current API version** in the Bicep, AzureRM and Azure CLI docs.

### The policy-as-code pipeline

**In plain English:** guardrails are code. So they get pull requests, tests, a canary (small test area) and rings. With a pipeline, "we changed a rule and broke three apps" becomes "we changed a rule and read a report".

```mermaid
flowchart LR
  pr["Pull request<br/>definition or assignment change"]
  val["Validate<br/>lint, unit tests, what-if"]
  can["Deploy to canary MG<br/>test tenant"]
  aud["Production MG<br/>DoNotEnforce or audit"]
  rev["Compliance review<br/>fix or exempt"]
  enf["Switch to Default<br/>or Deny"]
  pr --> val --> can --> aud --> rev --> enf
  rev -->|"too many breaks"| pr
```

1. **Pull request.** Definitions, initiatives, assignments and exemptions are files. Every change is a pull request with a reviewer from the security team.
2. **Validate.** Lint (automatically check) the JSON or Bicep. Run unit tests against sample resource requests. Run `what-if` against the target scope.
3. **Canary.** Deploy to a test management-group tree, ideally in a test tenant. It copies production's shape and has a few typical subscriptions.
4. **Audit in production.** Assign at production scope with `DoNotEnforce`, or with the effect parameter set to `Audit`.
5. **Review.** Look at one week of compliance data. Fix the breaks, or create exemptions with expiry.
6. **Enforce.** In a one-line pull request, change the parameter to `Deny` or the enforcement mode to `Default`.

> **Boundary check:** a pipeline only tests what your canary contains. A rule about a resource type that the canary does not have passes every ring and still surprises production. Keep typical resources in the canary, and keep the audit week in production.

**Edge cases and exceptions:**

- **Manual drift.** Someone edits an assignment in the portal during an incident. The next pipeline run silently undoes it. Make the pipeline report differences before it overwrites them.

Some teams use the open-source **Enterprise Policy as Code (EPAC)** tool. Others use the ALZ policy library through the AVM modules, or plain Bicep or Terraform. The loop above matters more than the tool. Check each project's current docs before you choose one.

### Bicep: a custom definition and an initiative at MG scope

```bicep
// policy-defs.bicep, shape only — check the current API version
targetScope = 'managementGroup'

resource noPublicBlob 'Microsoft.Authorization/policyDefinitions@2023-04-01' = {
  name: 'aether-deny-public-blob'
  properties: {
    displayName: 'Storage accounts must not allow anonymous blob access'
    policyType: 'Custom'
    mode: 'Indexed'
    metadata: { category: 'Storage', version: '1.0.0' }
    parameters: {
      effect: {
        type: 'String'
        allowedValues: [ 'Audit', 'Deny', 'Disabled' ]
        defaultValue: 'Audit'
      }
    }
    policyRule: {
      if: {
        allOf: [
          { field: 'type', equals: 'Microsoft.Storage/storageAccounts' }
          { field: 'Microsoft.Storage/storageAccounts/allowBlobPublicAccess', notEquals: false }
        ]
      }
      then: { effect: '[parameters(\'effect\')]' }
    }
  }
}

resource protectCritical 'Microsoft.Authorization/policyDefinitions@2023-04-01' = {
  name: 'aether-denyaction-critical'
  properties: {
    displayName: 'Resources tagged protection critical cannot be deleted'
    policyType: 'Custom'
    mode: 'Indexed'
    policyRule: {
      if: { field: 'tags[\'protection\']', equals: 'critical' }
      then: {
        effect: 'denyAction'
        details: {
          actionNames: [ 'delete' ]
          cascadeBehaviors: { resourceGroup: 'deny' }   // block RG deletes that would cascade
        }
      }
    }
  }
}

// Built-in definition IDs: look them up, don't hard-code from memory.
param inheritTagDefId string     // "Inherit a tag from the resource group if missing"
param diagKeyVaultDefId string   // a DINE built-in that sends Key Vault logs to Log Analytics

resource corpBaseline 'Microsoft.Authorization/policySetDefinitions@2023-04-01' = {
  name: 'aether-corp-baseline'
  properties: {
    displayName: 'AetherCorp Corp landing zone baseline'
    policyType: 'Custom'
    parameters: {
      effect: { type: 'String', defaultValue: 'Audit' }
      workspaceId: { type: 'String' }
    }
    policyDefinitions: [
      {
        policyDefinitionId: noPublicBlob.id
        policyDefinitionReferenceId: 'noPublicBlob'
        parameters: { effect: { value: '[parameters(\'effect\')]' } }
      }
      {
        policyDefinitionId: protectCritical.id
        policyDefinitionReferenceId: 'protectCritical'
      }
      {
        policyDefinitionId: inheritTagDefId
        policyDefinitionReferenceId: 'inheritCostCentre'
        parameters: { tagName: { value: 'costCentre' } }
      }
      {
        policyDefinitionId: diagKeyVaultDefId
        policyDefinitionReferenceId: 'kvDiagnostics'
        parameters: { logAnalytics: { value: '[parameters(\'workspaceId\')]' } }
      }
    ]
  }
}

output corpBaselineId string = corpBaseline.id
```

### Bicep: the assignment with a managed identity, its roles, and an exemption

```bicep
// policy-assign-corp.bicep, shape only — check the current API version
targetScope = 'managementGroup'

param corpBaselineId string
param workspaceId string
param location string = 'uksouth'
@allowed([ 'Audit', 'Deny' ])
param effect string = 'Audit'

resource assign 'Microsoft.Authorization/policyAssignments@2024-04-01' = {
  name: 'corp-baseline'
  location: location                       // required because of the identity
  identity: { type: 'SystemAssigned' }
  properties: {
    displayName: 'Corp landing zone baseline'
    policyDefinitionId: corpBaselineId
    enforcementMode: 'Default'             // use 'DoNotEnforce' for a dry run
    parameters: {
      effect: { value: effect }
      workspaceId: { value: workspaceId }
    }
    nonComplianceMessages: [
      { message: 'Corp landing zones do not allow this. See the platform guardrails page or ask #platform-help.' }
      { policyDefinitionReferenceId: 'noPublicBlob', message: 'Anonymous blob access is not allowed in Corp. Use SAS via Front Door or a private endpoint.' }
    ]
  }
}

// The roles the DINE and modify members list in roleDefinitionIds.
// IaC must grant these explicitly; the portal does it for you.
var roles = [
  '4d97b98b-1d4f-4787-a291-c67834d212e7' // Network Contributor, for example — use the IDs from your definitions
  '749f88d5-cbae-40b8-bcfc-e573ddc772fa' // Monitoring Contributor
  '92aaf0da-9dab-42b6-94a3-d43ce8d16293' // Log Analytics Contributor
  '4a9ae827-6dc8-4573-8ac7-8239d42aa03f' // Tag Contributor
]

resource miRoles 'Microsoft.Authorization/roleAssignments@2022-04-01' = [for r in roles: {
  name: guid(managementGroup().id, assign.id, r)
  properties: {
    principalId: assign.identity.principalId
    principalType: 'ServicePrincipal'
    roleDefinitionId: tenantResourceId('Microsoft.Authorization/roleDefinitions', r)
  }
}]
```

The central workspace is in the Management subscription, which is **outside** the Corp management group. The identity also needs Log Analytics Contributor on that workspace. A second, small deployment in the Management subscription gives it. People forget this role across scopes more than any other.

The requesting team's pipeline deploys an exemption on the subscription, after approval:

```bicep
// exemption.bicep, shape only — check the current API version
targetScope = 'subscription'
param assignmentId string
param expiresOn string   // e.g. '2027-03-01T00:00:00Z', never more than 90 days out

resource ex 'Microsoft.Authorization/policyExemptions@2022-07-01-preview' = {
  name: 'legacy-images-public-blob'
  properties: {
    policyAssignmentId: assignmentId
    policyDefinitionReferenceIds: [ 'noPublicBlob' ]
    exemptionCategory: 'Waiver'
    expiresOn: expiresOn
    displayName: 'Legacy product image container, migrating to Front Door'
    description: 'Risk record RSK-114, approved by security architecture'
  }
}
```

### Bicep: a custom role

```bicep
// role-network-operator.bicep, shape only — check the current API version
targetScope = 'managementGroup'

resource netOp 'Microsoft.Authorization/roleDefinitions@2022-04-01' = {
  name: guid(managementGroup().id, 'aether-network-operator')
  properties: {
    roleName: 'AetherCorp Network Operator'
    description: 'Manage route tables, NSGs and firewall policy rule collections. Nothing else.'
    type: 'CustomRole'
    permissions: [
      {
        actions: [
          '*/read'
          'Microsoft.Network/routeTables/*'
          'Microsoft.Network/networkSecurityGroups/*'
          'Microsoft.Network/firewallPolicies/ruleCollectionGroups/*'
        ]
        notActions: []
      }
    ]
    assignableScopes: [ managementGroup().id ]
  }
}
```

### Terraform: definition, initiative, assignment with MI remediation

```hcl
# policy.tf, shape only — check the AzureRM provider docs
variable "corp_mg_id"    { type = string }   # /providers/Microsoft.Management/managementGroups/aether-corp
variable "workspace_id"  { type = string }
variable "effect" {
  type    = string
  default = "Audit"
}

resource "azurerm_policy_definition" "no_public_blob" {
  name                = "aether-deny-public-blob"
  policy_type         = "Custom"
  mode                = "Indexed"
  display_name        = "Storage accounts must not allow anonymous blob access"
  management_group_id = var.corp_mg_id
  metadata            = jsonencode({ category = "Storage", version = "1.0.0" })
  parameters = jsonencode({
    effect = { type = "String", allowedValues = ["Audit", "Deny", "Disabled"], defaultValue = "Audit" }
  })
  policy_rule = jsonencode({
    if = { allOf = [
      { field = "type", equals = "Microsoft.Storage/storageAccounts" },
      { field = "Microsoft.Storage/storageAccounts/allowBlobPublicAccess", notEquals = false }
    ] }
    then = { effect = "[parameters('effect')]" }
  })
}

data "azurerm_policy_definition" "inherit_tag" {
  display_name = "Inherit a tag from the resource group if missing"
}

resource "azurerm_policy_set_definition" "corp_baseline" {
  name                = "aether-corp-baseline"
  policy_type         = "Custom"
  display_name        = "AetherCorp Corp landing zone baseline"
  management_group_id = var.corp_mg_id
  parameters = jsonencode({ effect = { type = "String", defaultValue = "Audit" } })

  policy_definition_reference {
    policy_definition_id = azurerm_policy_definition.no_public_blob.id
    reference_id         = "noPublicBlob"
    parameter_values     = jsonencode({ effect = { value = "[parameters('effect')]" } })
  }
  policy_definition_reference {
    policy_definition_id = data.azurerm_policy_definition.inherit_tag.id
    reference_id         = "inheritCostCentre"
    parameter_values     = jsonencode({ tagName = { value = "costCentre" } })
  }
}

resource "azurerm_management_group_policy_assignment" "corp" {
  name                 = "corp-baseline"
  management_group_id  = var.corp_mg_id
  policy_definition_id = azurerm_policy_set_definition.corp_baseline.id
  location             = "uksouth"
  enforce              = true                 # false is the DoNotEnforce dry run
  identity { type = "SystemAssigned" }
  parameters = jsonencode({ effect = { value = var.effect } })
  non_compliance_message {
    content = "Corp landing zones do not allow this. See the platform guardrails page."
  }
}

resource "azurerm_role_assignment" "policy_mi_tag" {
  scope                = var.corp_mg_id
  role_definition_name = "Tag Contributor"
  principal_id         = azurerm_management_group_policy_assignment.corp.identity[0].principal_id
}

resource "azurerm_management_group_policy_remediation" "inherit_tag" {
  name                    = "remediate-inherit-costcentre"
  management_group_id     = var.corp_mg_id
  policy_assignment_id    = azurerm_management_group_policy_assignment.corp.id
  policy_definition_reference_id = "inheritCostCentre"
  depends_on              = [azurerm_role_assignment.policy_mi_tag]
}
```

The `depends_on` matters. A remediation that starts before its identity has the role fails. Entra role assignments can take a few minutes to spread, so real pipelines often add a short wait or retry.

### Azure CLI: the same, plus scans and remediation

```bash
# Shape only — check current az CLI flags
MG=aether-corp

az policy definition create --name aether-deny-public-blob \
  --management-group $MG --mode Indexed \
  --rules ./policies/no-public-blob.rules.json \
  --params ./policies/no-public-blob.params.json

az policy set-definition create --name aether-corp-baseline \
  --management-group $MG --definitions ./initiatives/corp-baseline.json \
  --params ./initiatives/corp-baseline.params.json

# Assign with a system-assigned identity and grant it a role in one step
az policy assignment create --name corp-baseline \
  --scope /providers/Microsoft.Management/managementGroups/$MG \
  --policy-set-definition aether-corp-baseline \
  --mi-system-assigned --location uksouth \
  --identity-scope /providers/Microsoft.Management/managementGroups/$MG \
  --role "Tag Contributor" \
  --enforcement-mode DoNotEnforce \
  --params '{"effect":{"value":"Audit"}}'

# Kick off an evaluation and read the results
az policy state trigger-scan --subscription <sub-id> --no-wait
az policy state summarize --management-group $MG -o table

# Remediate existing resources for one member of the initiative
az policy remediation create --name fix-costcentre \
  --management-group $MG \
  --policy-assignment corp-baseline \
  --definition-reference-id inheritCostCentre

# A time-boxed exemption
az policy exemption create --name legacy-images-public-blob \
  --scope /subscriptions/<sub-id> \
  --policy-assignment /providers/Microsoft.Management/managementGroups/$MG/providers/Microsoft.Authorization/policyAssignments/corp-baseline \
  --policy-definition-reference-ids noPublicBlob \
  --exemption-category Waiver --expires-on 2027-03-01T00:00:00Z
```

### A deployment stack with deny settings for the hub

[Chapter 3](#az-hub-spoke) covers the hub's Bicep. This is how Manoj deploys it as a stack, to replace the blueprint lock before 31 January 2027. Find the line with the excluded principals. They are the only ones who can still change the hub.

```bash
# Shape only — check current az stack flags and values
az stack sub create \
  --name hub-connectivity \
  --location uksouth \
  --template-file ./platform/connectivity/hub.bicep \
  --parameters ./platform/connectivity/hub.uksouth.bicepparam \
  --deny-settings-mode denyWriteAndDelete \
  --deny-settings-excluded-principals <platform-pipeline-mi-object-id> <breakglass-group-object-id> \
  --deny-settings-apply-to-child-scopes \
  --action-on-unmanage detachAll \
  --description "Hub network, firewall and DNS. Change only via platform-connectivity pipeline."

# What does the stack manage?
az stack sub show --name hub-connectivity --query "resources[].id" -o tsv
```

`detachAll` is the safe choice while you migrate: if you remove something from the template, it keeps running. When the team trusts the stack, change to delete for resources. Then leftover resources are cleaned up automatically.

Terraform has no built-in stacks, because Terraform's state already tracks what it manages. If you want **deny settings** on Terraform-managed resources, you have two options. Create a stack through the AzAPI provider around a small template. Or protect critical resources with a `denyAction` policy plus PIM. This is the AzAPI shape:

```hcl
# stack.tf, shape only — check the current API version and AzAPI 2.x docs
resource "azapi_resource" "hub_stack" {
  type      = "Microsoft.Resources/deploymentStacks@2024-03-01"
  name      = "hub-connectivity"
  parent_id = "/subscriptions/${var.connectivity_sub_id}"
  location  = "uksouth"
  body = {
    properties = {
      template         = jsondecode(file("${path.module}/hub.json"))   # compiled from Bicep
      parameters       = { location = { value = "uksouth" } }
      actionOnUnmanage = { resources = "detach", resourceGroups = "detach", managementGroups = "detach" }
      denySettings = {
        mode               = "denyWriteAndDelete"
        excludedPrincipals = [var.pipeline_mi_object_id, var.breakglass_group_id]
        applyToChildScopes = true
      }
    }
  }
}
```

> **Mini-challenge:** A pipeline assigns a DINE initiative with a system-assigned identity, gives the roles, and at once starts a remediation task. The task fails with an authorisation error. The same task succeeds when you run it again ten minutes later. Why, and how do you fix the pipeline?
>
> <details><summary>Answer</summary>
>
> The role assignments had not finished spreading when the remediation started. The `depends_on` in the Terraform example orders the resources, but it cannot wait for the roles to spread. Add a short wait, or retry with growing delays, before the remediation task. Alert when a remediation task fails.
>
> </details>

### Guardrails checklist

- [ ] Every rule on the security wiki has a policy definition (built-in where possible). Or it is clearly marked "process control" with a `manual` policy.
- [ ] Policy definitions take their **effect as a parameter**. New rules start in `Audit` or `DoNotEnforce`.
- [ ] Assignments are on **management groups**, above the subscriptions whose Owners they limit.
- [ ] Every assignment has a useful **non-compliance message**.
- [ ] DINE and modify assignments have a managed identity with **written role assignments**, including ones in other subscriptions (the central workspace).
- [ ] Existing resources are fixed with **remediation tasks**, and failed remediations raise alerts.
- [ ] Exceptions are **exemptions** with category, expiry and a risk record. `notScopes` is only for platform scopes.
- [ ] Tags: `deny` on resource groups, `modify` to copy down, allowed values enforced.
- [ ] Nobody has permanent Owner. Owner is **PIM-eligible** with MFA, a reason and, on a management group, approval.
- [ ] Role assignments go to **groups**. Delegation uses **Role Based Access Control Administrator with conditions**.
- [ ] `CanNotDelete` locks on production resources that hold data, created by IaC. No `ReadOnly` locks without a tested runbook (written steps).
- [ ] `denyAction` protects resources tagged critical from deletion everywhere.
- [ ] Platform resources are deployed as **deployment stacks** with deny settings, with the pipeline as an excluded principal.
- [ ] No Blueprint assignments remain before **31 January 2027**. Stacks have replaced their locks.
- [ ] All governance changes go through the **policy-as-code pipeline** with a canary ring.

## War stories

Three teams had a control in place, and felt safe.

> **War story:** *The DINE that never deployed.* A platform team assigned a "deploy diagnostic settings" initiative in Terraform. For a month the dashboard showed 4,000 non-compliant resources.
>
> The assignment had a system-assigned identity, but nobody gave it any roles. The portal would do that automatically, so the team did not know it was needed. Remediation tasks failed with authorisation errors, and no alert told anyone. When the auditor asked for proof that Key Vault logs were central, there was none.
>
> The fix: role assignments written in the same module, an alert on failed remediation tasks, and a canary test. The test checks that a new Key Vault gets its diagnostic setting within the hour.

> **War story:** *The ReadOnly lock that took down checkout.* A shop company put `ReadOnly` locks on every production resource group after an accidental deletion. Everything looked fine for two weeks.
>
> Then the storage account keys needed rotation, which is a POST, so it was blocked. The App Service plan could not scale up during a sale, and the deployment slot swap failed. Checkout ran on two instances for three hours.
>
> They replaced `ReadOnly` with `CanNotDelete` locks for resources with data, a `denyAction` policy for resources tagged critical, and deployment stacks for the platform.

> **War story:** *The blueprint lock nobody knew about.* During a Blueprints migration, a team unassigned the old blueprint before building the replacement. They thought only the policies mattered.
>
> Unassigning removed the blueprint lock on the resource group of the shared ExpressRoute gateway. Two days later a cost clean-up script deleted the gateway's public IP. The datacentre link was down for an afternoon.
>
> AetherCorp's lesson: **build the deployment stack with deny settings first**, check that it protects the resources, *then* remove the blueprint.

### How AetherCorp got there

"You're taking my Owner role away?" asks a team lead in week 3.

"We're putting it in a drawer," says Sanjay. "Take it when you need it, and write down why. After an hour or two, it goes back by itself."

- **Week 1 of month 1:** `rg-tracking` rebuilt by hand. The next week, Manoj's team writes it as Bicep. A practice rebuild now takes 20 minutes.
- **Week 2:** The 23-page wiki becomes 41 policy definitions, 34 of them built-ins. They are grouped into four initiatives (intermediate root, Corp, Online, Sandbox), all assigned in `Audit`.
- **Week 3:** PIM rolled out. Thirty-eight permanent Owners become four eligible platform Owners and two eligible leads per landing zone. After two weeks, nobody misses permanent Owner.
- **Week 4:** The hub is deployed again as a deployment stack with `denyWriteAndDelete`. **Then** the blueprint assignment is removed, well before 31 December 2026, when edits to Blueprint assignments stop.
- **Month 2:** After remediation tasks, 98% of resources have tags. Seema gets her first cost report per product.
- **Month 3:** Corp and Online initiatives change to `Deny`, after a week with no new breaks in audit. Amit, now on the platform guild (volunteer group), writes the non-compliance messages. He knows exactly what a developer needs to read at that moment.

## Interview corner

Practise the difference between permission and policy. It comes up often.

**Q1. Why can't a subscription Owner create a public IP in a Corp landing zone?**
RBAC and Policy are separate. Owner passes RBAC, but the `deny` policy checks the resource form, no matter who asked. The assignment is on the `corp` management group, so the subscription Owner has no right to change or exempt it. More in the [Tier 2 interview bank](#az-interview-tier2).

**Q2. Name the Azure Policy effects and the order they're evaluated in.**
There are eleven: `addToNetworkGroup`, `append`, `audit`, `auditIfNotExists`, `deny`, `denyAction`, `deployIfNotExists`, `disabled`, `manual`, `modify`, `mutate`.
The documented order is: disabled, then append and modify, then deny, then audit, then manual, then auditIfNotExists, with denyAction last. `auditIfNotExists` and `deployIfNotExists` check after the resource provider succeeds. That is why `modify` can add a tag that a `deny` then requires. See the [Tier 2 interview bank](#az-interview-tier2).

**Q3. You assigned a DINE policy with Terraform and nothing gets fixed. What do you check?**
I check these:

- the assignment has a managed identity and a `location`;
- the identity has the roles in `roleDefinitionIds` at every scope the template touches, including other subscriptions;
- a **remediation task** exists for resources that already existed;
- an evaluation has really run (start a scan).

More in the [Tier 1 interview bank](#az-interview-tier1).

**Q4. Azure Blueprints is retiring. What replaces it, and in what order would you migrate?**
Use Template Specs for versioned artifacts, deployment stacks (preferred) for lifecycle and deny settings, and normal policy and role assignments in a policy-as-code repo. Build and check the stacks' deny settings **before** you remove blueprint assignments, because removing them removes the locks. Finish before 31 December 2026 (no more assignment edits). Certainly finish before the API and remaining locks go on 31 January 2027. Practise scenarios in the [Tier 3 interview bank](#az-interview-tier3).

**Q5. Locks or deployment stack deny settings?**
Locks are cheap, set per scope, and stop accidents. But Owners can remove them, and `ReadOnly` breaks POST operations. Stack deny settings create deny assignments that Owners cannot pass unless they are excluded. They cover only the resources the stack manages, and they add lifecycle management. Use locks for app resources that hold data, stacks for platform resources, and `denyAction` for "do not delete critical things" everywhere.

## Check your understanding

1. A Contributor deletes a production resource group. Which controls in this chapter could stop it?

<details><summary>Answer</summary>

A `CanNotDelete` lock on the resources that hold data. A `denyAction` policy on resources tagged critical, which also blocks deleting the resource group. Or a deployment stack with deny settings for platform resources. RBAC alone does not help, because Contributor can delete.

</details>

2. `modify` adds a tag and `deny` requires it. Which runs first, and why does it matter?

<details><summary>Answer</summary>

`modify` runs before `deny`. So the deny check sees the tag that `modify` added, and the request passes without the developer typing it.

</details>

3. You assign a DINE policy in Bicep, and 400 existing resources stay non-compliant. Name two likely causes.

<details><summary>Answer</summary>

Nobody ran a remediation task. Or the assignment's identity does not have the roles in `roleDefinitionIds` at every scope the template touches. A third cause is a first evaluation that has not finished.

</details>

4. Which would you choose for a 30-day exception with risk sign-off: an exemption or `notScopes`?

<details><summary>Answer</summary>

An exemption with `expiresOn` and a category. `notScopes` is permanent and hides the scope from compliance.

</details>

5. What happens to blueprint locks on 31 January 2027, and what do you build first?

<details><summary>Answer</summary>

They are removed when the API switches off. Build and check a deployment stack with deny settings before you unassign the blueprint.

</details>

6. Why can't a role with `NotActions` on public IP writes stop someone in a Contributor group from creating a public IP?

<details><summary>Answer</summary>

`NotActions` removes actions inside that role only. Roles add up, so Contributor still gives the action. To really deny, you need policy or a deny assignment.

</details>

## Key takeaways

- **RBAC decides who. Policy decides what.** An Owner passes RBAC and can still be denied by policy. That is why guardrails are on management groups.
- `NotActions` removes actions from one role. It does not deny. Only **policy** or **deny assignments** really deny.
- **PIM** makes "no permanent Owner" practical. **Role Based Access Control Administrator with conditions** removes most reasons people asked for Owner.
- There are **eleven** effects. `modify` runs before `deny`. `deployIfNotExists` and `auditIfNotExists` check after the resource is created. `denyAction` is evaluated last. There is no "addToNetworkSecurityGroup".
- DINE and modify need a **managed identity with written roles**, and existing resources need **remediation tasks**.
- Roll out every rule as **audit or DoNotEnforce first**, then enforce. Use **exemptions with expiry**, not `notScopes`.
- Compliance reporting is **eventually consistent**. `deny` is immediate.
- **Locks** stop accidents but not Owners, and `ReadOnly` causes surprising problems.
- **Blueprints** stop taking assignment edits on 31 December 2026 and switch off, removing their locks, on **31 January 2027**. Replace them with **Template Specs and deployment stacks** with deny settings, built *before* you unassign.
- Tags need **policy** to be useful: `deny` on resource groups, `modify` to copy down.

Next: [Chapter 3](#az-hub-spoke) builds the hub network that this chapter just protected. Back to [Chapter 1](#az-hierarchy-alz), the [AetherCorp story](#az-story) or the [AZ-305 cheat sheet](#az-cheatsheet).

## Sources

- Microsoft Learn, Azure Policy overview: https://learn.microsoft.com/azure/governance/policy/overview
- Microsoft Learn, Azure Policy effects and evaluation order: https://learn.microsoft.com/en-us/azure/governance/policy/concepts/effect-basics
- Microsoft Learn, policy definition structure: https://learn.microsoft.com/azure/governance/policy/concepts/definition-structure-basics
- Microsoft Learn, remediate non-compliant resources: https://learn.microsoft.com/azure/governance/policy/how-to/remediate-resources
- Microsoft Learn, policy exemptions: https://learn.microsoft.com/azure/governance/policy/concepts/exemption-structure
- Microsoft Learn, get compliance data and evaluation triggers: https://learn.microsoft.com/azure/governance/policy/how-to/get-compliance-data
- Microsoft Learn, Azure RBAC overview and custom roles: https://learn.microsoft.com/azure/role-based-access-control/overview
- Microsoft Learn, delegate role assignment management with conditions: https://learn.microsoft.com/azure/role-based-access-control/delegate-role-assignments-overview
- Microsoft Learn, Privileged Identity Management: https://learn.microsoft.com/entra/id-governance/privileged-identity-management/
- Microsoft Learn, lock resources: https://learn.microsoft.com/azure/azure-resource-manager/management/lock-resources
- Microsoft Learn, Blueprints retirement FAQ: https://learn.microsoft.com/en-us/azure/governance/blueprints/blueprint-retirement-faq
- Microsoft Learn, deployment stacks: https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks
- Microsoft Tech Community, ARM deployment stacks now GA: https://techcommunity.microsoft.com/blog/azuregovernanceandmanagementblog/arm-deployment-stacks-now-ga/4145469
- Microsoft Learn, Template Specs: https://learn.microsoft.com/azure/azure-resource-manager/bicep/template-specs
- Microsoft Learn, Cloud Adoption Framework governance and landing zones: https://learn.microsoft.com/azure/cloud-adoption-framework/
- Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- Azure Architecture Center: https://learn.microsoft.com/azure/architecture/
- AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
- Terraform AzAPI provider: https://registry.terraform.io/providers/Azure/azapi/latest/docs
