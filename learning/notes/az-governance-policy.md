---
title: Chapter 2 · Governance as code: Azure Policy, RBAC and deployment stacks
track: Azure Infrastructure
date: 2026-12-02
summary: After an Owner deletes a production resource group and the security standards turn out to be wiki pages, AetherCorp turns its rules into code, covering RBAC versus Azure Policy, custom roles and PIM, policy definition anatomy, all eleven effects and their evaluation order, managed-identity remediation, initiatives, exemptions, a policy-as-code pipeline, resource locks and their traps, and the move from retiring Azure Blueprints to Template Specs and deployment stacks with deny settings.
---

## In short

Azure has **two independent questions** for every change you make:

1. **RBAC** asks: *is this identity allowed to perform this action at this scope?*
2. **Azure Policy** asks: *is the resulting resource allowed to exist in this shape at this scope, no matter who asked?*

Because they are independent, an **Owner** passes the first question and can still fail the second. That's the whole point: policy is how you write rules that even your most privileged people can't break by accident. Layered on top are **resource locks** (a "do not delete" sticker that Owners can peel off) and **deny assignments** created by **deployment stacks** (a sealed cabinet that only named principals can open).

This chapter turns AetherCorp's governance from wiki pages into code. You'll learn:

- RBAC: role definitions, assignments at scope, custom roles, constrained delegation, and **Privileged Identity Management (PIM)** so nobody holds standing Owner;
- the anatomy of a policy definition, and **all eleven effects**, including `denyAction`, `modify`, `deployIfNotExists` and the lesser-known `manual`, `mutate` and `addToNetworkGroup`, plus the order Azure evaluates them in;
- initiatives, assignments, parameters, exemptions, managed-identity remediation, and how long compliance results really take;
- a policy-as-code pipeline with rings;
- resource locks and the traps they set;
- why **Azure Blueprints** is retiring (final shutdown **31 January 2027**) and how **Template Specs** plus **deployment stacks** replace it;
- tagging policies that actually give finance a cost split.

The *why* of governance (who decides, how exceptions are granted, how you keep it from becoming a bottleneck) is in the Enterprise Architecture track's [governance chapter](#ea-governance). This chapter is the Azure *how*. It builds directly on the hierarchy from [Chapter 1](#az-hierarchy-alz).

## The outage or audit blocker

### Month 1, Thursday, 16:40: the resource group that vanished

The landing-zone hierarchy from Chapter 1 is live and empty. Most of AetherCorp still runs in the old `AetherCorp-Prod` subscription while the migration waves are planned. The resource groups there are named by whoever created them: `rg-tracking`, `rg-tracking-test`, `rg-tracking2`, `rg-tracking-new`.

A support engineer has been asked to clean up test resources ahead of the migration, to save money. He holds **Owner** on the subscription (as do 37 others), and he runs a short script that deletes resource groups matching a list someone pasted into a ticket. One line in the list reads `rg-tracking`, not `rg-tracking-test`.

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

Every gate was open. RBAC said yes, because Owner can do anything. There were no locks. No policy cared about deletes. The tracking API, used by carriers to post delivery events, went dark at 16:42. Payal Bakshi, the operations lead, got paged at 16:47.

The data survived: the SQL database lived in a different resource group, and Lalit Moorthy, the DBA, confirmed within minutes that nothing was lost. But the compute had been built by hand in the portal over two years. Rebuilding the App Service settings, the Service Bus topics and subscriptions, the Redis configuration and the managed identity role assignments took until 22:50, much of it by reading old screenshots in a Teams channel.

### Friday: the review

At the review, three more problems surface.

**The rules are wiki pages.** Akhil Dhar, the security architect, has a well-written 23-page "Azure Security Standards" page on the intranet: no public storage, TLS 1.2 minimum, diagnostics on everything, mandatory tags, UK and EU regions only. None of it is enforced. When you compare the wiki with the estate, 61% of resources break at least one rule.

**The Blueprint is about to stop being a safety net.** Two years ago a consultancy set up an Azure Blueprint called "AetherCorp ISO Baseline". It assigns a few policies and puts a **blueprint lock** on the network resource group, which is the one thing that *did* stop deletes that week. Ishwar Batra, the platform lead, has read the retirement notice. New Blueprint assignments have been blocked since 31 October 2026. Edits to assignments stop on 31 December 2026. On **31 January 2027** the API switches off and **remaining blueprint locks are removed**. The only real protection on the hub network will disappear on a fixed date, silently.

**Owner is everywhere.** Thirty-eight people have it, permanently, because "Contributor can't assign roles, and we kept needing to".

Jitendra Kaul, the CIO, sums it up: "I asked for a platform where people can't do what Bhuvan did. Now I'm learning that our *admins* can do anything at all, permanently, and the one control we had is being switched off by Microsoft in a few weeks."

> **Aha!** The engineer who ran the script followed the ticket. The platform gave a support role the power to delete production, gave no warning, and kept no reusable definition of what was deleted. The fix is not "be more careful". It's making the dangerous action **impossible by default** and the rebuild **one pipeline run**.

## How Azure does it under the hood

### Four gates on every control-plane request

You met ARM in Chapter 1. Here are the four separate mechanisms that can stop a control-plane request, and what each is for.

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

The drawing shows them in a line, but Microsoft doesn't document the internal order and you shouldn't rely on one. Treat them as four filters that **all** have to pass:

| Gate | Question | Who can override it |
|---|---|---|
| **RBAC role assignment** | Does any role assigned to this principal, at this scope or above, include the action? | Anyone who can write role assignments at that scope. |
| **Deny assignment** | Is this principal explicitly denied this action here? | Only by changing the thing that created it (the deployment stack, the managed app). You can't author deny assignments directly. Deny wins over allow. |
| **Resource lock** | Is there a `CanNotDelete` or `ReadOnly` lock here or above? | Anyone with `Microsoft.Authorization/locks/*`, which includes **Owner** and User Access Administrator. |
| **Azure Policy** | Does any assigned policy deny this resource shape or this action? | Anyone who can change the assignment, or grant an exemption, at the assignment's scope. |

The analogy that works for most people:

- **RBAC** is your **keycard**. It opens doors.
- **Azure Policy** is the **building regulations**. It doesn't matter whose flat it is, you can't remove a load-bearing wall.
- A **lock** is a **"do not remove" sticker**. It stops accidents, but the flat's owner can peel it off.
- A **deny assignment** from a deployment stack is a **sealed cabinet** with a list of named key-holders. Even the building owner isn't on the list unless someone put them there.

> **Aha!** "Why is Owner blocked by a deny policy?" Because Owner is an RBAC concept and Policy doesn't consult RBAC when it evaluates the resource. Owner can still *change the policy assignment* if it's assigned at a scope where they're Owner. That's why you assign guardrails at **management-group** scope, above where application Owners have rights. A subscription Owner can't edit, delete or exempt an assignment made at the `corp` management group. Exemptions require permission on the assignment itself; check the current docs for the exact action.

### RBAC in one page

A **role definition** is a list of permissions:

- `Actions`: control-plane operations allowed, with wildcards (`Microsoft.Storage/*`).
- `NotActions`: operations **subtracted** from `Actions` *within this role*. This is not a deny. If another role grants the same action, the principal has it.
- `DataActions` and `NotDataActions`: the same idea for data-plane operations (read a blob, send a Service Bus message).
- `AssignableScopes`: where this role may be assigned.

A **role assignment** binds a **principal** (user, group, service principal or managed identity) to a **role definition** at a **scope** (management group, subscription, resource group or resource). Assignments are **additive** and **inherit downwards**.

The built-in roles you'll use most:

| Role | Can do | Can't do |
|---|---|---|
| **Owner** | Everything, including role assignments and removing locks. | Nothing, apart from what deny assignments and policy block. |
| **Contributor** | Create and manage all resources. | Assign roles, manage locks or policy (its `NotActions` exclude most `Microsoft.Authorization` writes). |
| **Reader** | View. | Change anything. |
| **User Access Administrator** | Manage role assignments. | Manage resources. |
| **Role Based Access Control Administrator** | Manage role assignments, and can be **constrained by conditions** to particular roles and principal types. | Manage resources. |

That last one is how you stop needing Owner "because we keep needing to assign roles". Give the team lead **Contributor** plus **Role Based Access Control Administrator** with a condition that says "may only assign Reader, Storage Blob Data Reader or Key Vault Secrets User, and only to groups or managed identities". They can wire up their app's managed identities without being able to make themselves Owner.

**Custom roles** fill the gaps. AetherCorp creates two:

- **Landing Zone Application Owner**: Contributor's actions, minus creating public IPs and peering, plus reading the platform's Private DNS Zones.
- **Network Operator**: read everything in the connectivity subscription; write route tables, NSGs and firewall policy rule collections; nothing else.

Custom roles have their own limits (roughly 5,000 per tenant, some restrictions when assignable at management-group scope, such as no `DataActions` there). Check the current docs before you design a role catalogue around those edges.

> **Watch out!** `NotActions` is the most misunderstood field in Azure RBAC. If you give someone a custom role with `NotActions: Microsoft.Network/publicIPAddresses/write` **and** they're also in a group with Contributor, they can create public IPs. To truly block an action for everyone, use **Azure Policy** (deny the resource) or a **deny assignment** (via a deployment stack).

### PIM: Owner on request, not on payroll

**Privileged Identity Management (PIM)** turns standing roles into **eligible** ones. An eligible user activates the role when they need it: they pass MFA, give a justification (often a ticket number), optionally wait for approval, and get the role for a limited time, after which it expires on its own. Every activation is logged. PIM also runs **access reviews**, so eligibility doesn't quietly pile up. It works for Azure resource roles and for Entra roles, and through **PIM for Groups** you can make membership of a privileged group just-in-time. PIM requires Microsoft Entra ID P2 or Microsoft Entra ID Governance licensing; check current licensing.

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

At AetherCorp, the 38 standing Owners become **four** eligible platform Owners at management-group scope, plus eligible Owner per landing-zone subscription for each application team's two leads. Day to day, everyone works as Contributor (or the custom application role). Two **break-glass** accounts hold permanent Global Administrator, are excluded from normal Conditional Access, are monitored by alerts, and are tested quarterly. The deep identity design (Conditional Access, break-glass procedure, workload identities) belongs in the [Security and Identity track](#sec-story); here you need only to know that **PIM is what makes "nobody has standing Owner" realistic**.

> 🔗 **Workload deep dive:** For the application side of least privilege (managed identities per service, no secrets in pipelines), see the Services track's [managed identity for every service](#services-security/h-step-1-a-managed-identity-for-every-service) and [guardrails at scale with governance](#services-security/h-step-9-guardrails-at-scale-with-governance).

### Anatomy of a policy definition

A policy definition is a JSON document with a rule and an effect. Here's AetherCorp's custom version of "no anonymous blob access":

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

(Azure has a built-in policy that does the same thing; AetherCorp prefers built-ins where they exist. The custom version is here so you can see the parts.)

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

The parts that matter:

- **`mode`**: `All` evaluates resource groups, subscriptions and every resource type; `Indexed` evaluates only types that support tags and location, which is what you want for tag and location policies, so you don't get false failures on things that can't carry tags. **Resource provider modes** such as `Microsoft.Kubernetes.Data`, `Microsoft.KeyVault.Data` and `Microsoft.Network.Data` evaluate objects inside a service (Kubernetes admission, Key Vault certificates, AVNM network group membership).
- **Aliases** map friendly paths like `Microsoft.Storage/storageAccounts/allowBlobPublicAccess` to properties in the ARM payload. If a property has no alias, policy can't see it. `az provider show` or the policy extension in VS Code lists them.
- **Conditions**: `field`, `value`, `count` (for arrays like NSG rules), with `equals`, `in`, `like`, `contains`, `exists` and friends, combined with `allOf`, `anyOf` and `not`.
- **`effect` as a parameter**: almost every good policy takes its effect as a parameter, so the same definition can run as `Audit` in the first wave and `Deny` later, without a new definition.

### All eleven effects

Microsoft's effect documentation lists **eleven** effects. Here they are, grouped by what they do.

| Effect | What it does | Typical AetherCorp use | Needs a managed identity? |
|---|---|---|---|
| `disabled` | Turns the policy off for this assignment. | The "off" value of a parameterised effect. | No |
| `append` | Adds fields to the request before it's processed. Older and more limited than `modify`. | Adding a default IP rule to a storage firewall. | No |
| `modify` | Adds, replaces or removes **tags** and certain modifiable properties on create or update. Can fix existing resources through remediation. | Inherit `costCentre` from the resource group; force `minimumTlsVersion`. | **Yes**, for remediation |
| `deny` | Rejects the create or update with 403 `RequestDisallowedByPolicy`. | No public IPs in Corp; allowed regions; no public blob access. | No |
| `audit` | Allows the request and marks the resource **non-compliant**. | Every new rule's first wave. | No |
| `manual` | Lets someone **attest** compliance by hand for controls that can't be checked technically. | Regulatory controls such as "an incident response plan exists". | No |
| `auditIfNotExists` | After the resource is created, checks that a **related** resource exists, and audits if not. | "VMs must have the monitoring agent extension". | No |
| `deployIfNotExists` | After the resource is created, deploys an ARM template if a related resource is missing. Fixes existing resources through remediation. | Diagnostic settings to the central Log Analytics workspace; Private DNS records for private endpoints. | **Yes** |
| `denyAction` | Blocks specific **actions** (today, delete) on matching resources, even though the resource itself is allowed. | "Nothing tagged `protection: critical` may be deleted". | No |
| `mutate` | Mutates objects in resource-provider mode, used with Kubernetes policies through the Azure Policy add-on. | Rarely at platform level; check the current docs. | No |
| `addToNetworkGroup` | Adds matching virtual networks to an **Azure Virtual Network Manager** dynamic network group (`Microsoft.Network.Data` mode). | Every spoke tagged `archetype: corp` joins the Corp network group automatically. | No |

> **Watch out!** You'll see "addToNetworkSecurityGroup" in some blogs and practice tests. It doesn't exist. The real effect is **`addToNetworkGroup`**, and it's about AVNM network groups, not NSGs.

### The order Azure evaluates effects in

When a create or update request arrives, Azure doesn't evaluate assignments in the order you created them. It evaluates **effects** in a documented order:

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

Microsoft's documented order is **disabled, then append and modify, then deny, then audit, then manual, then auditIfNotExists, then denyAction last**. `auditIfNotExists` and `deployIfNotExists` actually do their check **after the resource provider returns success**, because they need the resource to exist before they can look for its related resources.

Three consequences that come up in design reviews:

1. **`modify` runs before `deny`.** If a `modify` policy adds the `costCentre` tag from the resource group and a `deny` policy requires `costCentre`, the request **passes**: the tag is already there by the time `deny` looks. That's how you get "require a tag" without making every developer type it.
2. **`deny` sees the modified request.** If `modify` forces `minimumTlsVersion` to `TLS1_2`, a `deny` on TLS versions below 1.2 never fires for that request.
3. **`deployIfNotExists` can't block anything.** It runs after the fact. If something *must not exist* without its companion, you need `deny` (or design so the companion comes in the same template).

### deployIfNotExists and modify: remediation with a managed identity

`deployIfNotExists` (DINE) and `modify` change resources, so they need an identity to do it. The **policy assignment** gets a **managed identity** (system-assigned or user-assigned), and that identity needs **role assignments** granting the roles listed in the definition's `roleDefinitionIds`.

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

For **new or updated** resources, DINE deploys automatically, shortly after the resource is created. For **existing** resources that were non-compliant before the assignment, nothing happens until you run a **remediation task**. Remediation tasks deploy the fix to each non-compliant resource using the same identity.

Two traps, both common:

- **The portal grants the identity its roles for you; IaC doesn't.** If you assign a DINE policy in Bicep or Terraform, you must also create the role assignments for the assignment's identity, at a scope that covers both the target resources *and* anything the template touches (such as the central Log Analytics workspace in the Management subscription). Otherwise every remediation fails with an authorisation error that's easy to miss.
- **Assignment location.** An assignment with a managed identity needs a `location`. It doesn't restrict where the policy applies; it's where the identity's metadata lives. Pick your primary region and be consistent.

### Initiatives, assignments, parameters and exemptions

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

**Initiatives** (policy set definitions) bundle definitions that belong together, such as "Corp landing zone baseline", so you assign and track them as one. Initiative parameters pass down to member definitions, so one `effect` parameter can flip a whole group from `Audit` to `Deny`. Built-in initiatives include the **Microsoft cloud security benchmark** (Defender for Cloud assigns it by default) and regulatory initiatives such as ISO 27001 and NIST SP 800-53, which group policies by control with `policyDefinitionGroups`.

**Assignments** apply a definition or initiative at a scope. The properties that matter:

- `scope` and `notScopes` (exclude a child scope entirely);
- `parameters` (the values for this scope, for example `effect: Audit`);
- `enforcementMode`: `Default` enforces; **`DoNotEnforce`** evaluates and reports compliance **without** denying or auto-deploying. It's the safest way to see what a `deny` *would* do in production;
- `nonComplianceMessages`: the human sentence a developer sees in the 403. "Corp landing zones don't allow public IPs. Use the platform's Application Gateway; see the platform wiki" saves a support ticket every time;
- `identity` and `location`, for DINE and modify;
- `resourceSelectors` and `overrides`, which let you roll an assignment out by location or override an effect for a subset. These are how you build rings (check the current docs for their status and limits).

**Exemptions** are the right way to say "not here". An exemption targets an assignment at a scope (a subscription, a resource group or a single resource), optionally for specific definitions within an initiative, with a **category** (`Waiver` meaning "we accept the risk" or `Mitigated` meaning "we handle it another way") and an **expiry date**. Exemptions show as **Exempt** in compliance, so auditors can see them, unlike `notScopes`, which silently removes the scope from the picture. AetherCorp's rule: every exemption has an expiry no more than 90 days out, a linked risk record, and an approver from Akhil's team.

### Compliance states and how long they take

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

Compliance is **eventually consistent**. A `deny` happens instantly, at request time. The **compliance dashboard** catches up later. Roughly, and check the current docs because these figures shift:

- a **new or changed assignment** takes some minutes to start applying, and its first full evaluation of existing resources can take around half an hour or more on a large scope;
- a resource you **create or update** gets its compliance state within minutes;
- a **standard evaluation cycle** runs about once every 24 hours for everything;
- you can trigger an **on-demand scan** (`az policy state trigger-scan`), which is asynchronous and can take a while on big subscriptions.

Other states exist (`Conflicting`, `Error`, `Unknown` for manual policies, and a protected state for `denyAction`); check the current docs for the full list.

> **Watch out!** "I assigned the policy and the dashboard still says 0% compliant, so it's broken" is the most common governance ticket in the first week. Usually it hasn't finished evaluating. Run a scan, wait, and check the **activity log** for the assignment before you debug the rule.

### Resource locks and their traps

Locks come in two levels:

- **`CanNotDelete`**: authorised users can read and modify the resource, but can't delete it.
- **`ReadOnly`**: authorised users can read but can't modify or delete. It behaves like giving everyone Reader on that resource.

Locks inherit from subscription and resource group to everything below. They're cheap and quick, and they would have saved `rg-tracking`. They also bite, in ways that make people remove them and forget to put them back:

| Trap | What happens |
|---|---|
| **Owners can remove locks.** | Locks stop accidents, not determined admins. Owner and User Access Administrator include `Microsoft.Authorization/locks/*`. |
| **`ReadOnly` blocks POST operations that look like reads.** | On a storage account, listing keys is a POST, so apps and tools that use keys can break. Several services' "list" or "connect" operations are POSTs. |
| **`ReadOnly` blocks scaling and configuration changes.** | An App Service plan under a `ReadOnly` lock can't autoscale or change settings. |
| **`CanNotDelete` on a resource group with VM backups.** | Azure Backup can't clean up old restore point collections, so backups eventually fail. Microsoft documents this. Payal's team hit it. |
| **Locks don't protect data.** | A `CanNotDelete` lock on a storage account doesn't stop deleting blobs; a lock on a SQL server doesn't stop `DROP TABLE`. Use soft delete, versioning, backups and data-plane RBAC. |
| **IaC that replaces resources fails.** | A Terraform plan that needs to destroy and recreate a locked resource fails halfway, sometimes leaving a half-applied state. |
| **Locks on a resource group block some child operations** | Creating or deleting resources that the platform manages for you (deployment history cleanup, for example) can fail in surprising places. |

The rule AetherCorp settles on: `CanNotDelete` on stateful production resources and on the platform's connectivity resources, almost never `ReadOnly`, locks created by IaC (so they come back after any rebuild), and **deployment stack deny settings** for platform resources that need stronger protection than Owners can peel off.

### Blueprints: what is retiring and when

Azure Blueprints bundled three things: **artifacts** (ARM templates, policy assignments, role assignments, resource groups), **versioned definitions** you could publish and assign, and **blueprint locks**, which were deny assignments that even Owners couldn't bypass. It never left preview in its original form, and it's now retiring on a phased timetable:

```mermaid
timeline
  title Azure Blueprints retirement
  31 July 2026 : No new blueprint definitions or versions
  31 October 2026 : No edits to definitions : No new assignments
  31 December 2026 : No edits to existing assignments
  31 January 2027 : Blueprints API switched off : Remaining blueprint locks removed
```

The replacement is a split of Blueprints' jobs:

- **Template Specs** take over the **artifact and versioning** job: a versioned Bicep or ARM template stored as an Azure resource, with RBAC on who can read and deploy it.
- **Deployment stacks** take over the **assignment, lifecycle and locking** job. Microsoft names stacks as the preferred replacement.
- **Policy assignments** and **role assignments** that the blueprint created become ordinary policy and role assignments managed in your policy-as-code repo.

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

### Deployment stacks: lifecycle plus deny settings

A **deployment stack** is a deployment that remembers what it created. You deploy a template as a stack at resource-group, subscription or management-group scope, and the stack keeps a list of its **managed resources**. Stacks have been generally available since **May 2024**.

Two settings do the work:

- **`denySettings`** create deny assignments on the managed resources:
  - `mode`: `none`, `denyDelete` (like a lock that Owners can't remove), or `denyWriteAndDelete` (only the stack can change them);
  - **excluded principals**: the identities still allowed through, typically the platform pipeline's managed identity and a break-glass group;
  - **excluded actions**: specific operations to allow, for example reading storage keys;
  - **apply to child scopes**: extend the deny to resources nested under the managed ones.
- **`actionOnUnmanage`**: what to do when you remove a resource from the template and redeploy. **Detach** leaves it running but unmanaged; **delete** removes it. You can choose per category (resources, resource groups, management groups). Check the current docs for the exact value names.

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

That's what the hub network needs. When the blueprint lock disappears on 31 January 2027, a stack with `denyWriteAndDelete` and the pipeline as the excluded principal gives **stronger** protection than the blueprint did, plus orphan clean-up the blueprint never had.

> **AZ-305 exam tip:** If a question asks how to "prevent even subscription Owners from modifying the core network, while allowing the deployment pipeline", the modern answer is a **deployment stack with deny settings** and the pipeline as an excluded principal. Locks fail because Owners can remove them; Blueprints fail because they're retiring; RBAC alone fails because Owner already has every action.

### Tagging policies that give finance a split

Sunanda's cost split needs tags on every billable resource. Tags don't inherit (Chapter 1), so AetherCorp uses three built-in patterns:

1. **Require a tag on resource groups** (`deny`). Every resource group must have `costCentre`, `owner` and `environment`. Resource groups are created by IaC, so this costs developers almost nothing.
2. **Inherit a tag from the resource group if missing** (`modify`, `Indexed` mode). Every resource picks up the resource group's `costCentre` automatically. A **remediation task** backfills existing resources.
3. **Allowed values** (`deny` with a parameter list). `environment` must be one of `prod`, `nonprod`, `sandbox`, so cost reports don't split across `Prod`, `PROD` and `production`.

Cost Management also has a **tag inheritance** setting that applies subscription and resource-group tags to **cost data** only. It's useful for reporting, but it doesn't put tags on the resources, so policies that check tags won't see them. AetherCorp uses both. The FinOps *why* (showback, unit economics, which tags are worth mandating) is in the Enterprise Architecture track's [FinOps chapter](#ea-finops); the cost architecture is in [Chapter 8](#az-cost).

> **Mini-challenge:** A developer's Bicep creates a storage account with no tags in a resource group tagged `costCentre: CC-LOG-01`. The `corp` MG has a `deny` policy "resources must have `costCentre`" and a `modify` policy "inherit `costCentre` from the resource group". Does the deployment succeed?

<details><summary>Answer</summary>

Yes. `modify` is evaluated **before** `deny`. The `modify` policy adds `costCentre: CC-LOG-01` to the request payload, then `deny` evaluates the modified request and finds the tag present. The storage account is created with the tag, and the developer never had to type it. (If the resource group itself had no `costCentre` tag, `modify` would have nothing to copy and `deny` would block the request, which is why the resource-group tag requirement comes first.)

</details>

## Boundaries and the Well-Architected lens

### When to use each control

- **Azure Policy `deny`** when a resource shape must never exist: public IPs in Corp, regions outside the UK and EU, public blob access, TLS below 1.2. Compliance evidence comes for free.
- **`modify` and DINE** when the platform can fix something better than a person can: tags, diagnostic settings, private endpoint DNS records, Defender plans.
- **`audit`** as the first wave of every new rule, and permanently for rules you want to measure but can't enforce yet.
- **`denyAction`** when a resource is allowed but deleting it must be prevented across a whole scope, by tag or type, without relying on locks.
- **RBAC with PIM** for who can act, always via groups, always at the lowest scope that works.
- **Locks** as a cheap accident-preventer on stateful resources, created by IaC.
- **Deployment stacks with deny settings** for platform resources that even Owners mustn't touch outside the pipeline.

### When NOT to

- **Don't use policy as a firewall for data.** It doesn't see blob reads, SQL queries or API calls. Use data-plane RBAC, private endpoints and network rules.
- **Don't `deny` on day one** in a brownfield estate. Run the same assignment with `DoNotEnforce` or `audit` first, read the results, fix or exempt, *then* enforce. Going straight to `deny` in `AetherCorp-Prod` would have broken three legacy apps.
- **Don't use `notScopes` for exceptions** that someone should review. Use exemptions with expiry, so they appear in compliance.
- **Don't use `ReadOnly` locks** on anything that needs to scale, rotate keys or be managed by a platform service, unless you've tested every operation.
- **Don't use DINE to enforce something that must exist before first use**: it runs after creation, with a delay. Put the companion resource in the same template, or `deny` its absence.
- **Don't write a custom policy when a built-in exists.** Built-ins are maintained by Microsoft as aliases and APIs change.

### Hard boundaries, quotas and limits

These are from the docs at the time of writing. **Check current limits** before relying on them.

- **Policy evaluation is not instant** for compliance reporting (above). `deny` is instant at request time.
- **Assignment and definition counts** are limited per scope (on the order of hundreds of assignments per scope and a few thousand custom definitions per scope). Initiatives exist partly to stay inside these.
- **Policy sees only aliased properties.** A brand-new property may have no alias yet.
- **Role assignments per subscription** are capped (several thousand). Assigning to groups instead of individuals keeps you far away from the cap.
- **Custom roles** per tenant are capped, and custom roles assignable at management-group scope can't contain `DataActions`.
- **Deny assignments** can only come from Azure-managed sources (deployment stacks, managed applications, and Blueprints until they retire). You can't write one by hand.
- **Deployment stack** deny settings have limits on excluded principals and actions; check the current docs.
- **Locks** are control-plane only, and Owners can remove them.
- **Blueprints**: no new assignments since 31 October 2026, no assignment edits after 31 December 2026, API off and locks removed on 31 January 2027.

### The Well-Architected view

| Point | Pillar | Why |
|---|---|---|
| Guardrails assigned at MG scope, effects parameterised | **Security**, **Operational Excellence** | One assignment governs current and future subscriptions; audit-then-deny without new definitions. |
| PIM, no standing Owner | **Security** | Shrinks the window and number of identities that can do the Thursday-16:40 thing. |
| `modify` for tags, DINE for diagnostics | **Operational Excellence**, **Cost Optimization** | The platform does the boring compliance work; finance gets a cost split. |
| `denyAction` and stacks for critical resources | **Reliability** | Accidental deletes become impossible, not just unlikely. |
| Exemptions with expiry and owner | **Security**, **Operational Excellence** | Exceptions are visible, reviewed and temporary. |
| Policy-as-code with rings | **Operational Excellence**, **Reliability** | A bad rule breaks a canary, not production. |
| Rebuildable from IaC | **Reliability** | `rg-tracking` becomes a 20-minute redeploy, not a six-hour archaeology dig. |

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

> 🔗 **Workload deep dive:** The Agentic SDLC track applies the same policy ideas to AI agents that deploy infrastructure: see [Azure Policy ideas for agent platforms](#agentic-enterprise/h-8-azure-policy-ideas) and [what good agent-generated Bicep looks like](#agentic-deploy-sre/h-2-what-good-agent-generated-bicep-looks-like). For a lighter version suited to a small team, see [the lean governance checklist](#agentic-small-team/h-the-lean-governance-checklist).

## AZ-305 decision matrix

### Choosing the control

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Prevent creation of resources outside UK South and UK West" | **Policy `deny`** (allowed locations) at MG scope | RBAC can't express "where"; audit only reports. |
| "Ensure every resource has a cost centre tag, with minimal developer effort" | **`deny`** on resource groups plus **`modify`** to inherit on resources | Tags don't inherit; `deny` on every resource frustrates developers. |
| "Automatically send diagnostics for all Key Vaults to a central workspace, including existing ones" | **`deployIfNotExists`** with a managed identity, plus a **remediation task** | DINE alone fixes only new and updated resources; `auditIfNotExists` only reports. |
| "Report, but don't block, VMs without backup" | **`auditIfNotExists`** (or audit) | `deny` would block deployments. |
| "Prevent deletion of resources tagged critical across all subscriptions" | **`denyAction`** policy at MG scope | Locks must be placed per resource and Owners can remove them. |
| "Prevent even Owners from modifying hub network resources, except the pipeline" | **Deployment stack** with `denyWriteAndDelete` and an excluded principal | Locks are removable by Owners; Blueprints are retiring. |
| "Attest compliance for controls that can't be checked automatically" | **`manual`** effect inside a regulatory initiative | `audit` can't evaluate a process. |
| "Spokes tagged Corp must join a network group automatically" | **`addToNetworkGroup`** with AVNM | There is no "addToNetworkSecurityGroup" effect. |

### Choosing the access model

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "Admins need Owner occasionally, with approval and an audit trail" | **PIM eligible** assignment with approval and MFA | Standing Owner is always on; manual tickets leave no automatic expiry. |
| "Team leads must assign roles to their app identities but not to themselves as Owner" | **Role Based Access Control Administrator** with conditions | User Access Administrator can assign any role, including Owner. |
| "Grant a narrow set of network write permissions" | **Custom role** assigned to a group | Network Contributor is broader than needed. |
| "Block an action for everyone, regardless of other roles" | **Policy** or **stack deny settings** | `NotActions` doesn't deny when another role grants the action. |
| "One person needs read access to one storage account's blobs" | **Storage Blob Data Reader** on that account, via a group | Reader at the subscription gives control-plane read but no blob data. |

### Rolling out and replacing

| If the requirement says… | Choose… | Why the alternative fails |
|---|---|---|
| "See the impact of a deny policy in production without breaking anything" | Assignment with **`enforcementMode: DoNotEnforce`** | A test subscription doesn't have production's real resources. |
| "A team needs a temporary exception for 30 days with risk sign-off" | **Exemption** (`Waiver`) with `expiresOn` | `notScopes` is permanent and hidden from compliance. |
| "Replace an Azure Blueprints assignment" | **Template Specs** for versioned templates, **deployment stacks** for lifecycle and locks, native policy assignments | Blueprints stop accepting assignment edits after 31 December 2026 and switch off on 31 January 2027. |
| "Version and share approved templates with RBAC on who can deploy them" | **Template Specs** | A storage account of templates has no versioning or deploy RBAC. |

> **AZ-305 exam tip:** Watch for questions that mix "prevent" and "remediate existing". `deny` prevents new violations but leaves existing ones alone. `modify` and DINE fix existing resources **only** through a remediation task. If the scenario needs both, the answer is usually an **initiative** that contains both effects.

## Infrastructure as code

AetherCorp's governance lives in one repository, `platform-governance`, owned by Ishwar's team with Akhil as a required reviewer on anything under `policies/`. Below are **shapes**: property names and API versions are **shape only — check the current API version** in the Bicep, AzureRM and Azure CLI docs.

### The policy-as-code pipeline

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

1. **Pull request.** Definitions, initiatives, assignments and exemptions are files. Every change is a PR with a reviewer from the security team.
2. **Validate.** Lint the JSON or Bicep, run unit tests against sample resource payloads, and run `what-if` against the target scope.
3. **Canary.** Deploy to a canary management-group hierarchy (ideally in a test tenant) that mirrors production's shape and has a few representative subscriptions.
4. **Audit in production.** Assign at production scope with `DoNotEnforce` or the effect parameter set to `Audit`.
5. **Review.** A week of compliance data. Fix the violations, or raise exemptions with expiry.
6. **Enforce.** Flip the parameter to `Deny` or the enforcement mode to `Default` in a one-line PR.

Some teams use the open-source **Enterprise Policy as Code (EPAC)** tooling, others the ALZ policy library through the AVM modules, others plain Bicep or Terraform. The tool matters less than the loop above. Check each project's current docs before adopting one.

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

The central workspace lives in the Management subscription, which is **outside** the Corp management group. The identity also needs Log Analytics Contributor on that workspace, so a second, small deployment in the Management subscription grants it. That cross-scope role is the one most often forgotten.

An exemption, deployed at subscription scope by the requesting team's pipeline after approval:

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
variable "effect"        { type = string, default = "Audit" }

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

The `depends_on` matters: a remediation that starts before its identity has the role fails, and Entra role propagation can lag by a few minutes, so real pipelines often add a short wait or retry.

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

The hub's Bicep is covered in [Chapter 3](#az-hub-spoke). Here's how Ishwar deploys it as a stack, replacing the blueprint lock before 31 January 2027.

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

`detachAll` is the safe default while you're migrating: removing something from the template leaves it running. Once the team trusts the stack, switching to delete for resources gives automatic orphan clean-up.

Terraform teams don't have stacks natively, because Terraform's state already tracks what it manages. If you want the **deny settings** on Terraform-managed resources, you can create a stack through the AzAPI provider around a small template, or protect critical resources with a `denyAction` policy plus PIM. Here is the AzAPI shape:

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

### Guardrails checklist

- [ ] Every rule on the security wiki maps to a policy definition (built-in where possible) or is explicitly marked "process control" with a `manual` policy.
- [ ] Policy definitions take their **effect as a parameter**; new rules start in `Audit` or `DoNotEnforce`.
- [ ] Assignments sit at **management-group scope**, above the subscriptions whose Owners they constrain.
- [ ] Every assignment has a useful **non-compliance message**.
- [ ] DINE and modify assignments have a managed identity with **explicit role assignments**, including cross-subscription ones (the central workspace).
- [ ] Existing resources are fixed with **remediation tasks**, and remediation failures are alerted.
- [ ] Exceptions are **exemptions** with category, expiry and a risk record; `notScopes` is reserved for platform scopes.
- [ ] Tags: `deny` on resource groups, `modify` to inherit, allowed values enforced.
- [ ] Nobody holds standing Owner; Owner is **PIM-eligible** with MFA, justification and, for MG scope, approval.
- [ ] Role assignments target **groups**; delegation uses **Role Based Access Control Administrator with conditions**.
- [ ] `CanNotDelete` locks on stateful production resources, created by IaC; no `ReadOnly` locks without a tested runbook.
- [ ] `denyAction` protects resources tagged critical from deletion across the estate.
- [ ] Platform resources are deployed as **deployment stacks** with deny settings and the pipeline as an excluded principal.
- [ ] No Blueprint assignments remain before **31 January 2027**; their locks have been replaced by stacks.
- [ ] All governance changes go through the **policy-as-code pipeline** with a canary ring.

## War stories

> **War story:** *The DINE that never deployed.* A platform team assigned a "deploy diagnostic settings" initiative in Terraform. The compliance dashboard showed 4,000 non-compliant resources for a month. The assignment had a system-assigned identity, but nobody had granted it any roles; the portal would have done it automatically, so the team didn't know it was needed. Remediation tasks failed with authorisation errors that nobody was alerted on. When the auditor asked for evidence that Key Vault logs were centralised, there was none. The fix: explicit role assignments in the same module, an alert on failed remediation tasks, and a canary test that checks a freshly created Key Vault gets its diagnostic setting within the hour.

> **War story:** *The ReadOnly lock that took down checkout.* A retailer put `ReadOnly` locks on every production resource group after an accidental deletion. Everything looked fine for two weeks. Then the storage account keys were due for rotation, which is a POST and was blocked. The App Service plan couldn't autoscale during a sale, and the deployment slot swap failed. Checkout ran on two instances for three hours. They replaced `ReadOnly` with `CanNotDelete` locks for stateful resources, a `denyAction` policy for tagged critical resources, and deployment stacks for the platform.

> **War story:** *The blueprint lock nobody knew about.* During a Blueprints migration, a team unassigned the old blueprint before building its replacement, assuming the policies were all that mattered. The unassignment removed the blueprint lock on the shared ExpressRoute gateway's resource group. Two days later a cost clean-up script deleted the gateway's public IP. The datacentre link went down for an afternoon. The lesson AetherCorp took: **build the deployment stack with deny settings first**, verify it protects the resources, *then* remove the blueprint.

### How AetherCorp got there

- **Week 1 of month 1:** `rg-tracking` rebuilt by hand. Ishwar's team writes it as Bicep the following week, and the rebuild drill now takes 20 minutes.
- **Week 2:** The 23-page wiki becomes 41 policy definitions, 34 of them built-ins, grouped into four initiatives (intermediate root, Corp, Online, Sandbox), all assigned in `Audit`.
- **Week 3:** PIM rolled out. Thirty-eight standing Owners become four eligible platform Owners and two eligible leads per landing zone. Nobody misses standing Owner after the first fortnight.
- **Week 4:** The hub is redeployed as a deployment stack with `denyWriteAndDelete`, **then** the blueprint assignment is removed, comfortably before 31 December 2026, when edits to Blueprint assignments stop.
- **Month 2:** Tags at 98% coverage after remediation tasks; Sunanda gets her first per-product cost report.
- **Month 3:** Corp and Online initiatives switched to `Deny` after a week of zero new violations in audit. Bhuvan, now on the platform guild, writes the non-compliance messages, on the grounds that he knows exactly what a developer needs to read at that moment.

## Interview corner

**Q1. Why can't a subscription Owner create a public IP in a Corp landing zone?**
RBAC and Policy are independent. Owner passes RBAC, but the `deny` policy evaluates the resource shape regardless of who asked. Because the assignment sits at the `corp` management group, the subscription Owner has no rights to change or exempt it. More in the [Tier 2 interview bank](#az-interview-tier2).

**Q2. Name the Azure Policy effects and the order they're evaluated in.**
Eleven: `addToNetworkGroup`, `append`, `audit`, `auditIfNotExists`, `deny`, `denyAction`, `deployIfNotExists`, `disabled`, `manual`, `modify`, `mutate`. Documented order: disabled, then append and modify, then deny, then audit, then manual, then auditIfNotExists, with denyAction last; `auditIfNotExists` and `deployIfNotExists` do their checks after the resource provider succeeds. That's why `modify` can add a tag that a `deny` then requires. See the [Tier 2 interview bank](#az-interview-tier2).

**Q3. You assigned a DINE policy with Terraform and nothing gets fixed. What do you check?**
That the assignment has a managed identity and a `location`; that the identity has the roles in `roleDefinitionIds` at every scope the template touches, including cross-subscription targets; that a **remediation task** exists for pre-existing resources; and that evaluation has actually run (trigger a scan). More in the [Tier 1 interview bank](#az-interview-tier1).

**Q4. Azure Blueprints is retiring. What replaces it, and in what order would you migrate?**
Template Specs for versioned artifacts, deployment stacks (preferred) for lifecycle and deny settings, and native policy and role assignments in a policy-as-code repo. Build and verify the stacks' deny settings **before** removing blueprint assignments, because removing them removes the locks. Finish before 31 December 2026 (no more assignment edits), and certainly before the API and remaining locks go on 31 January 2027. Scenario practice in the [Tier 3 interview bank](#az-interview-tier3).

**Q5. Locks or deployment stack deny settings?**
Locks are cheap, per scope, and stop accidents, but Owners can remove them and `ReadOnly` breaks POST operations. Stack deny settings create deny assignments that Owners can't bypass unless excluded, cover only the resources the stack manages, and come with lifecycle management. Use locks for stateful app resources, stacks for platform resources, and `denyAction` for estate-wide "don't delete the critical stuff".

## Key takeaways

- **RBAC decides who; Policy decides what.** Owner passes RBAC and can still be denied by policy, which is why guardrails live at management-group scope.
- `NotActions` is subtraction, not denial. True denial comes from **policy** or **deny assignments**.
- **PIM** makes "no standing Owner" practical; **Role Based Access Control Administrator with conditions** removes most reasons people asked for Owner.
- There are **eleven** effects. `modify` runs before `deny`; `deployIfNotExists` and `auditIfNotExists` check after the resource is created; `denyAction` is evaluated last. There is no "addToNetworkSecurityGroup".
- DINE and modify need a **managed identity with explicit roles**, and existing resources need **remediation tasks**.
- Roll out every rule as **audit or DoNotEnforce first**, then enforce. Use **exemptions with expiry**, not `notScopes`.
- Compliance reporting is **eventually consistent**; `deny` is immediate.
- **Locks** stop accidents but not Owners, and `ReadOnly` has sharp edges.
- **Blueprints** stop accepting assignment edits on 31 December 2026 and switch off, removing their locks, on **31 January 2027**. Replace them with **Template Specs and deployment stacks** with deny settings, built *before* you unassign.
- Tags need **policy** to be useful: `deny` on resource groups, `modify` to inherit.

Next: [Chapter 3](#az-hub-spoke) builds the hub network this chapter just protected. Back to [Chapter 1](#az-hierarchy-alz), the [AetherCorp story](#az-story) or the [AZ-305 cheat sheet](#az-cheatsheet).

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
