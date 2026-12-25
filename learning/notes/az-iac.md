---
title: Chapter 6 · Bicep vs Terraform and platform automation
track: Azure Infrastructure
date: 2026-12-02
summary: How ARM, Bicep and Terraform really work, how to choose between them, and how to run a landing zone as code with modules, environments, drift detection, testing and secretless CI/CD through workload identity federation, with the same spoke module written in both languages.
---

A partner's files don't come through. Somebody repairs it by hand in the portal, and it's a good repair. One day it's simply gone, and nobody remembers removing it. **Infrastructure as code** means you describe resources in files. After this chapter you can choose between the main tools, run them safely, and find such a change before your customer does.

## Learning objectives

After reading this page, you'll be able to:

- Compare Bicep and Terraform
- Explain state and why you must protect it
- Design a pipeline that deploys without stored secrets
- Find drift and decide what to do about it

## In short

Every Azure tool ends in the same place: a **REST call to Azure Resource Manager (ARM)** (a web request to Azure's management service). This is true for the portal, Bicep and Terraform. They differ in what happens before that call.

- **Bicep** is an easy language that is turned into ARM JSON. It has **no state file** (a saved record of what was created). ARM itself is the record of what exists. It gets new Azure features on the first day. **Deployment Stacks** manage the life of resources and add deny settings (locks).
- **Terraform** keeps its own **state file**. It makes a **plan** by comparing the config you want, the state and the real resources, and then applies it. It manages Azure through the **AzureRM** provider (now **5.x**, GA since 2026-07-28) and the **AzAPI** provider (2.x). It also manages many other things: GitHub, Entra ID, monitoring tools and other clouds.

Both are **declarative** (you describe the result you want). Both aim to be **idempotent**: run them twice, get the same result. Neither one is safe without a platform around it:

- modules with owners;
- one state or stack per layer and environment;
- static analysis (checking code without running it) and tests;
- drift detection (finding changes made outside the code);
- pipelines that sign in with **workload identity federation (OIDC)** (short-lived tokens) instead of stored secrets;
- approval by a person before anything reaches production.

AetherCorp starts with three problems: manual changes in the portal (click-ops), a damaged state file and secrets in pipeline variables. This chapter takes them to a platform where every change is a pull request.

> 🔗 **Workload deep dive:** the Services track shows IaC (infrastructure as code) from the view of one app team. See [Infrastructure as code: the recipe, not the meal](#services-deployments/h-infrastructure-as-code-the-recipe-not-the-meal) and [CI/CD: the conveyor belt](#services-deployments/h-ci-cd-the-conveyor-belt). This chapter is the platform view: layers, state, identities and the guardrails around them. [Enterprise Architecture governance](#ea-governance) explains *why* we treat the platform as a managed product.

## Words you need

| Word | Simple meaning |
|---|---|
| IaC | Infrastructure as code: you create cloud resources from files |
| ARM | Azure Resource Manager, the service that carries out every change |
| Declarative | You describe the result you want, not the steps |
| Idempotent | Running it again changes nothing |
| State file | Terraform's saved record of what it created |
| Plan / what-if | A preview of changes before they happen |
| Drift | Real resources no longer match the code |
| Module | A reusable piece of infrastructure code |
| Deployment Stack | A deployment that remembers which resources it manages |
| Lock / lease | Only one run can change the state at a time |
| Pipeline | An automatic list of build and deploy steps |
| Secret | A password or key that must stay hidden |
| OIDC federation | Azure trusts a short-lived token instead of a stored password |
| Landing zone | A prepared Azure subscription with rules and networking |

## The outage or audit blocker

AetherCorp's new platform is almost finished. Then comes month 5.

### Month 5: three bad days in one fortnight

By month 5, AetherCorp has most of the pieces:

- management groups and policy (Chapters 1 and 2);
- a hub with Azure Firewall and Private DNS (Chapters 3 and 4);
- Front Door with a single WAF (Chapter 5).

Manoj, the cloud platform lead, built most of it in Terraform. Under pressure, he and others built some of it in the portal. Then three things go wrong in two weeks.

**Day 1: the hotfix that was undone.**

- During the Chapter 5 EDI incident, someone added a WAF exclusion **in the portal** to unblock the partner. It worked.
- Nine days later, Manoj's pipeline made a normal change to the same WAF policy.
- Terraform saw the exclusion as drift and removed it.
- The EDI partner's uploads started failing again at 4 p.m. on a Thursday.

At 16:04 the partner's operations lead phones the service desk: "You told us this was fixed. Our files are bouncing again." The engineer who added the exclusion is on leave. The chat thread that explains it is 900 messages back. The exclusion was written down only in that chat thread.

**Day 6: two applies, one state.**

- Ritu's pipeline was applying a firewall rule change to the **connectivity** state. The hosted agent (the build machine) lost its network for a few seconds.
- The pipeline tried again, but the run got stuck.
- Meanwhile, a network engineer had an urgent ExpressRoute change to make from a laptop. They saw "state blob is locked" and thought the lock was old. They ran `terraform force-unlock` and applied.
- Both runs wrote the state file.

The next `terraform plan` wanted to **destroy and recreate 41 resources**, including the hub firewall policy. Nobody pressed apply. But nobody could safely change the hub for two days, while Ritu and Manoj rebuilt the state by hand.

**Day 11: the secret that expired on a Friday.**

- The pipelines signed in to Azure with a **service principal client secret** (a password for an app identity).
- It was stored in an Azure DevOps variable group, copied into GitHub repository secrets in six repos, and pasted into one engineer's local `.env` file.
- It expired at 6 p.m. on a Friday. Every deployment failed.

While replacing it, Sanjay, the security architect, found the old secret in plain text. It was in a debug log from a pipeline run three months earlier.

```mermaid
flowchart LR
  Portal["Portal hotfix<br/>WAF exclusion"] -.->|"never written down"| WAF["Front Door WAF policy"]
  Pipe1["Pipeline run<br/>connectivity layer"] --> State["Terraform state<br/>in a Storage account"]
  Laptop["Laptop apply<br/>after force-unlock"] --> State
  State --> Hub["Hub VNet and Azure Firewall"]
  Secret["Client secret<br/>in 6 repos and a variable group"] --> Pipe1
  Secret --> Laptop
  Pipe2["Pipeline run<br/>edge layer"] -->|"removes the drift"| WAF
  Secret --> Pipe2
  Log["Debug log<br/>secret in plain text"] -.-> Secret
```

*Month 5: changes come from three directions, the shared state lock has no rules, and one long-lived secret is everywhere.*

Sandeep, the CIO, has an external audit in month 7. The auditor's first question is already in his inbox. "Show me how a change to production network configuration is requested, reviewed, approved and recorded." Today the honest answer is "it depends who did it".

You are asked for a design that changes the honest answer to "always the same way".

> **Aha!** None of the three incidents is about Bicep vs Terraform. A portal hotfix gets overwritten by either tool. Two people can break a Bicep rollout just as easily, by deploying one template with different parameters. A client secret leaks the same way with any tool. **The tool is the smallest decision in this chapter.** The way you work around it is the big one.

> **Mini-challenge:** suppose the WAF policy was deployed with Bicep, not Terraform. Someone adds the portal exclusion. Nine days later, a normal Bicep deployment of the same WAF policy runs. Is the exclusion still there?

<details><summary>Answer</summary>

No. An incremental deployment leaves *other resources* alone. But for each resource it declares, ARM sends a `PUT` (a full replace) with the properties in the template. The exclusion is one of the WAF policy's properties. So the template's version, without the exclusion, replaces it. The result is the same with a different tool.

Only a process fixes this: add the hotfix to the code, or undo it, through a PR (pull request).

</details>

## How Azure does it under the hood

Portal, script, Bicep or Terraform: they all end at the same service, Azure Resource Manager. What happens before that is the difference.

### Imperative, declarative and idempotent

Interviewers love these three words, and people often mix them up:

- **Imperative** means you give **directions**: "turn left, go 200 metres, turn right". Scripts with `az vm create` and `az network vnet subnet update` are imperative. If you run them twice, the second run often fails ("already exists") or does something different.
- **Declarative** means you give an **address**: "be at 10 Park Row". Bicep, ARM JSON and Terraform are declarative. You describe the end result, and the engine works out the steps.
- **Idempotent** means doing it again changes nothing. If you press the lift button five times, still only one lift comes. A good declarative deployment is idempotent. If the code did not change and nobody touched the resources, the second run does nothing.

Declarative does not automatically mean idempotent. Some code changes something on every run. Examples are a Bicep file that uses `utcNow()` in a resource name, or a Terraform config that makes a random suffix without saving it. You must design for idempotency.

**A worked example: create a subnet twice.**

| Approach | First run | Second run, nothing changed |
|---|---|---|
| `az network vnet subnet create` in a script | Creates `snet-app` | Fails or updates without telling you, depending on the command; the script needs `if exists` checks |
| Bicep, `snet-app` in the VNet's `subnets` array | Creates it | What-if shows no change; ARM's `PUT` is a no-op |
| Terraform, `azurerm_subnet.app` | Plan: 1 to add | Plan: no changes |

> **Boundary check:** idempotent does not mean harmless. A declarative tool will happily move to a wrong desired state, again and again. For example, the code has 5 firewall rules and you need 6. Every run removes your sixth rule, and no error tells you. Some property changes need the resource to be deleted and created again. In every plan, look for replacements, not only the number of changes.

**Edge cases and exceptions:**

- **Default values set by Azure look like changes.** A provider may fill in a default that your code does not declare. Then every run can show a difference. Declare the value yourself, or the nightly drift report fills with noise.
- **Some engines care about the order in lists.** Say you swap two rules in an array. The plan may say "change both", although the meaning is the same. Keep lists sorted, or key them by name.

### ARM: the one front door to the control plane

Every write to Azure goes through ARM, at `management.azure.com`. ARM then does these steps:

1. It checks who you are with Entra ID.
2. It checks RBAC (your role permissions).
3. It runs **Azure Policy** (the `deny`, `modify`, `append` and other effects from Chapter 2).
4. It passes the request to the **resource provider** (the service that owns the resource type), such as `Microsoft.Network`.

The portal, the `az` CLI, PowerShell, Bicep and Terraform all use this same API.

**In plain English:** however you change Azure, the request reaches the same desk. Your tool only decides how the request is written.

**The everyday analogy:** one passport office with many ways to apply: online, by post or at a counter. The rules, checks and records are the same for all of them. A faster form does not give you a different passport. For example, policy forbids a public IP. Then it is refused from the portal, from Bicep and from Terraform.

A **deployment** is also an ARM resource. When you send a template, ARM:

1. validates the template and parameters;
2. works out the dependency graph between resources;
3. calls each resource provider with PUTs in the right order, in parallel where it can;
4. records the deployment, its inputs and outputs in the **deployment history** at that scope.

ARM deployments use **incremental mode** by default. Resources in the template are created or updated. Resources *not* in the template are left alone.

**Complete mode** deletes resources in the resource group that are not in the template. It is powerful and you rarely want it. Deployment Stacks are the modern way to "delete what I no longer declare".

**What-if** asks ARM to predict the changes without making them. It is Bicep's version of `terraform plan`. One big difference: ARM calculates it from the live resources, not from a state file. It is very useful, but:

- it can be noisy (values that the provider rewrites show as changes);
- it can be incomplete (values known only at deploy time cannot be predicted).

Read it, but do not trust it completely.

> **Boundary check:** incremental mode protects resources you *did not* declare. It does not protect the properties of the ones you did declare. Every declared resource is set to exactly what the template says. This is how portal hotfixes get erased.

**Edge cases and exceptions:**

- **Deployment names can clash.** Two pipelines that use the same deployment name at the same scope overwrite each other's history entry, and can disturb each other. Put the run ID in the deployment name.
- **Child items written inside the parent replace the whole list.** You may declare subnets inside a VNet, or rules inside an NSG. Then the template owns the whole list. Anything added elsewhere is removed at the next deployment (more in the side-by-side section below).
- **Policy can change your request on the way.** A `modify` policy adds a tag after you wrote your template, so the deployed resource differs from the code. Expect this, and decide if your code should declare the same tag.

```mermaid
sequenceDiagram
  participant Eng as Engineer or pipeline
  participant CLI as az CLI with Bicep
  participant ARM as Azure Resource Manager
  participant Pol as Azure Policy
  participant RP as Microsoft.Network
  Eng->>CLI: az deployment group what-if
  CLI->>CLI: bicep build to ARM JSON
  CLI->>ARM: what-if request
  ARM->>RP: read current resources
  ARM-->>Eng: predicted creates, modifies, deletes
  Eng->>CLI: az deployment group create
  CLI->>ARM: PUT deployment
  ARM->>Pol: evaluate deny, modify, append
  Pol-->>ARM: allowed, tags appended
  ARM->>RP: PUT each resource in dependency order
  RP-->>ARM: succeeded
  ARM-->>Eng: outputs and deployment record
```

*Bicep turns your code into ARM JSON. ARM, Policy and the resource providers do the real work.*

### Bicep: a better pen for ARM

Think of Bicep as **a better pen**. The paper is still ARM. But this pen also checks your spelling.

The compiler and linter (a code checker) catch type errors and old API versions before ARM sees anything. Bicep only produces ARM JSON. So Bicep can describe anything ARM can deploy, usually on the day the resource provider releases it.

These things make Bicep a serious platform tool in 2026:

- **Modules** (reusable files): any `.bicep` file can be a module. Its scope can be a resource group, subscription, management group or tenant. With modules that cross scopes, a spoke deployment also creates its peering (network link) on the hub side.
- **`.bicepparam` files**: parameter files with types and editor hints (IntelliSense), one for each environment, instead of JSON parameter files.
- **User-defined types**: GA since Bicep v0.21. You can declare `type subnetSpec = { ... }`, share it with `@export()` and import it elsewhere. Complex parameters are then checked at compile time.
- **Registries**: you can publish modules to an Azure Container Registry (`br:` references), or use them from the public registry (`br/public:`). They have versions, like packages.
- **Template specs**: ARM templates with versions, stored as Azure resources. You share them through RBAC.
- **Deployment Stacks**: GA since May 2024. A stack is a deployment that **remembers which resources it manages**. It can:
  - apply **deny settings** (`denySettings.mode` of `none`, `denyDelete` or `denyWriteAndDelete`). You can exclude some identities and actions, and apply it to child scopes too;
  - **detach or delete** resources that you remove from the template (`actionOnUnmanage`).
- **Extensibility** (extensions for things outside ARM): the feature flag was removed in v0.36, so these extensions are now normal to use. `local-deploy` is still experimental.
- A **linter** built into the compiler. You configure it in `bicepconfig.json`.

The most important point: **Bicep is stateless**. There is no file to lose, lock or damage. ARM is the source of truth about what exists.

The cost: Bicep alone cannot tell you "this resource was in my template before and is not now". You need a Deployment Stack for that, and this is exactly what stacks add.

> **Watch out!** **Azure Blueprints** is retiring in phases.
>
> - The API is switched off on **2027-01-31**.
> - Since 2026-10-31 you cannot edit definitions or create new assignments.
> - From 2026-12-31 you cannot edit assignments.
>
> Microsoft's replacement is **Template Specs** for files and versions, plus **Deployment Stacks** for assignment, lifecycle and locks. Stacks are the preferred option. Does anything in your company still depend on blueprint locks? Those deny assignments disappear when the API goes. Chapter 2 covers the migration.

```mermaid
stateDiagram-v2
  [*] --> Managed: deployed by the stack
  Managed --> Managed: stack update keeps it
  Managed --> Detached: removed from template, actionOnUnmanage detach
  Managed --> Deleted: removed from template, actionOnUnmanage delete
  Detached --> [*]: now an ordinary resource
  Deleted --> [*]
  Managed --> Protected: denySettings denyWriteAndDelete
  Protected --> Managed: change made through the stack
```

*A Deployment Stack tracks each resource that it manages. Deny settings stop changes made outside the stack. actionOnUnmanage decides what happens when you stop declaring something.*

**A worked example: the Day 1 hotfix with a stack.**

1. ShipTrack's workload resources are in `stack-shiptrack-prod` with `denyWriteAndDelete`. The apply identity is excluded.
2. During an incident, an engineer tries to add a WAF exclusion in the portal.
3. ARM refuses with a deny-assignment error.
4. The engineer opens an emergency PR instead. It is reviewed in 20 minutes (illustrative) and the pipeline applies it.

The fix is now in code, so the next deployment keeps it.

> **Boundary check:** deny settings protect the control plane (management actions) of the stack's resources.
>
> - They do not stop data-plane actions (reading blobs, changing secret values).
> - They have documented exceptions for some resource types and operations.
> - Anyone listed as an excluded principal can still change everything. Put only pipeline identities on that list.

**Edge cases and exceptions:**

- **`actionOnUnmanage` set to delete is dangerous.** Maybe a bad merge removes a resource from the template by mistake. The next stack update then deletes it. Check deletions in what-if as carefully as a Terraform destroy.
- **Policy fixes can hit deny settings.** A `deployIfNotExists` remediation (automatic fix) runs as the policy assignment's managed identity. That is not the excluded pipeline identity. Check if your deny settings block it. If they do, exclude the remediation identity.
- **Registry tags can be overwritten.** A module published as `1.4.0` to a container registry can be pushed again with the same tag. Lock the tags (or use immutable tags), so that `1.4.0` always means the same code.

### Terraform: a plan, a state and a lock

Think of Terraform as a **building contractor with a record book**.

- You give it the drawings (your `.tf` files).
- It keeps a record book (the **state file**) of what it has built and the ID of every brick.
- Before any work, it checks the site (refresh). It compares drawings, record book and site.
- It writes a **plan**: "add 2, change 1, destroy 0".
- You approve the plan, and it builds exactly that.

But a real contractor would notice a house on the site even if the book said "no house here". Terraform trusts its book to know which resource is which. If state loses a resource, Terraform plans to create a second one, or fails because the name is taken.

How it works:

- **Providers** (plug-ins) turn Terraform resources into API calls.
  - **AzureRM** is the main provider, written by hand. Version **5.0 went GA on 2026-07-28**, so 4.x is now the older major version. 5.x **no longer registers resource providers by itself**. It adds optional **preflight validation during `plan`** and removes old resources. Pin your major version, and read the upgrade guide before you move.
  - **AzAPI** (2.0 announced October 2024) is a thin layer over the ARM REST API. It can manage any resource type and API version, even previews, on the day they appear. Use it to fill gaps in AzureRM, not as your normal choice.
- **State** links each resource in your config to a real Azure resource ID, plus its attributes. Only state tells Terraform that `azurerm_virtual_network.spoke` *is* `/subscriptions/.../vnet-shiptrack-prod`. State can contain **secrets in plain text** (generated passwords, connection strings). So protect the state store very strongly.
- **The azurerm backend** stores state as a blob (file) in an Azure Storage account. It uses a **blob lease** as the lock. While one run holds the lease, other runs wait or fail. `terraform force-unlock` breaks the lease. It is a dangerous tool. It is correct when the holder is surely dead, and very harmful when it is not.
- **Modules** are folders of `.tf` files with inputs and outputs. They come from a registry, Git or a local path, and have versions.

```mermaid
sequenceDiagram
  participant P as Pipeline apply
  participant B as State blob with lease
  participant L as Laptop apply
  participant AZ as Azure Resource Manager
  P->>B: acquire lease
  B-->>P: lease granted
  P->>AZ: PUT firewall rule collection
  Note over P: agent loses network, run hangs
  L->>B: acquire lease
  B-->>L: locked by pipeline run
  L->>B: force-unlock breaks the lease
  L->>B: read state, version N
  L->>AZ: PUT ExpressRoute connection
  L->>B: write state N plus 1
  P->>AZ: network back, more PUTs succeed
  P->>B: write state from its stale copy of N
  Note over B: laptop changes lost from state, drift everywhere
```

*How AetherCorp's connectivity state got damaged: the lock worked until a person broke it while the holder was still running.*

Recovery was possible only because the storage account had **blob versioning** (old copies kept) and **soft delete** turned on.

1. Ritu restored the state version from before the incident.
2. She used `terraform import` blocks for the resources that the laptop run had created.
3. She ran plan until it showed no changes.

It took two days of careful work, and it could have been much worse.

**Why did the plan want to destroy 41 resources?**

- The pipeline wrote its old copy of state last. So state no longer matched the ExpressRoute changes made from the laptop.
- Some resources now had values in state that differed from reality. The provider could fix these only by **replacing** the resource (`-/+` in the plan).
- Other resources depended on those, so they were replaced too.

A plan that suddenly wants to replace dozens of things is almost never a real change. It is a sign of broken state.

> **Boundary check:** a plan is a prediction from state plus a refresh. It cannot see a policy that will block the change, a quota (limit) you are about to reach, or a dependency outside the state. "Plan clean, apply failed" is normal. "Plan clean, apply succeeded, and production broke" happens when the change was valid but wrong.

**Edge cases and exceptions:**

- **Renaming in code means replace.** Say you rename `azurerm_virtual_network.spoke` to `.this` while tidying code. Terraform plans a destroy and a create. Add a `moved` block, and the plan shows a move with no change in Azure.
- **Some attributes force replacement.** You cannot change a VNet's location or a resource's name in place. Put `prevent_destroy` on the few resources where a replace would cause an outage (hub VNet, firewall, state account).
- **A crashed run leaves a lock.** The lease is released when a run ends normally. After a hard crash, first confirm that the holder is really dead (the pipeline run, the agent). Then get a second person to agree before anyone breaks it.

### State vs stateless, honestly compared

**The everyday analogy:** two ways to run a shop's storeroom. One manager keeps a record book of every item and checks it against the shelves (Terraform). The other just counts the shelves every time (Bicep).

- The book can tell you what is *missing*. It can also be wrong, lost or stolen.
- Counting shelves is never wrong about what is there. It cannot tell you what used to be there. For example, somebody takes the last lamp. The count says "no lamps", and nobody asks why.

| Question | Bicep (ARM is the state) | Terraform (state file) |
|---|---|---|
| What is the source of truth? | Live Azure, via ARM | State file plus live Azure, reconciled on refresh |
| Can I lose it? | No file to lose | Yes, so protect it with versioning, soft delete, RBAC and private access |
| Does it know what I deleted from code? | Only with a **Deployment Stack** | Yes: removing a resource from config plans a destroy |
| Preview of changes | **What-if**, computed by ARM | **Plan**, computed from state and refresh |
| Concurrent runs | ARM handles writes to one resource one at a time; overlapping deployments can still conflict | Blob lease lock for each state file |
| Secrets in the record | Deployment history can show parameters unless marked `@secure()` | State can hold secrets in plain text |
| New Azure features | On day one, from the resource provider's API | AzureRM when the provider adds them; AzAPI on day one |
| Non-Azure resources | Limited (extensions) | Thousands of providers |

> **Boundary check:** "stateless" does not mean "no secrets in the record". Bicep's deployment history keeps parameter values that are not marked `@secure()`. Anyone who can read the deployment can see the outputs. Never output a secret from either tool.

### Azure Verified Modules

**Azure Verified Modules (AVM)** is Microsoft's single, supported module library for **both** Bicep and Terraform. Every module follows the same rules:

- the same style of inputs;
- Well-Architected (Microsoft's good-design guide) defaults;
- diagnostic settings, locks, role assignments and private endpoints as standard parameters;
- tests and semantic versions (version numbers that show the size of a change).

There are **resource modules** (one resource and its close extras), **pattern modules** (several resources joined together) and **utility modules**.

**The everyday analogy:** a car maker's list of approved parts. Every bolt has a part number, a specification and a test certificate, so designers stop making their own. But the list gives you good parts, not a good car. AVM does not know your IP plan, your naming or your firewall.

The landing-zone accelerators (ready-made starter setups) are also built on AVM.

- The **Terraform ALZ accelerator** uses *AVM for Platform Landing Zone* by default.
- The **Bicep accelerator** uses the AVM-based "Bicep AVM" version by default. Both are GA.
- The older **ALZ-Bicep (Classic)** was removed from the accelerator on 2026-02-16. Its repo is archived on **2027-02-16**.

If your platform was built from ALZ-Bicep Classic, plan the move now.

AetherCorp's rule is **wrap, don't fork**. Platform modules call AVM modules and add AetherCorp's own choices (naming, tags, the route to the hub firewall). For example, the wrapper always adds the `costCentre` tag, so no team can forget it. They never copy AVM source code into the repo. So an upgrade is only a version number change.

**Edge cases and exceptions:**

- **Major versions can change defaults.** An AVM upgrade can change a default (a diagnostic setting, a network access value). Your plan then shows changes that you did not write. Read the release notes and the plan before you merge a version change.
- **Telemetry (usage data) is on by default.** AVM modules have a telemetry setting that stays on unless you turn it off. Decide once, in the wrapper module, if you want it.

> **Mini-challenge:** Manoj tidies the spoke module. `azurerm_subnet.app` and `azurerm_subnet.pe` become one `azurerm_subnet.this` with `for_each`. The plan for ShipTrack prod says "2 to add, 2 to destroy". Should he apply it, and what is the fix?

<details><summary>Answer</summary>

No. Destroying a subnet that contains a scale set and private endpoints either fails or, even worse, stops the workload. Nothing about the subnets changed. Only their addresses in the code changed.

The fix:

1. Add `moved` blocks from `azurerm_subnet.app` to `azurerm_subnet.this["snet-app"]`, and from `.pe` to `["snet-pe"]`.
2. Run the plan again.
3. Expect "0 to add, 0 to change, 0 to destroy".

</details>

### Putting it together

```mermaid
mindmap
  root((Platform as code))
    Engines
      ARM and what-if
      Bicep and bicepparam
      Terraform plan and apply
      AzureRM 5 and AzAPI 2
    Lifecycle
      Deployment Stacks
      Terraform state and locks
      Drift detection
      Import and moved blocks
    Reuse
      Azure Verified Modules
      Private module registry
      Template specs
    Quality
      Linters and formatters
      PSRule for Azure
      Checkov
      terraform test
    Delivery
      Workload identity federation
      Environments and approvals
      Plan as an artifact
      Agent-written code, human-applied
```

*Five groups of concerns. The engine is only one of the five.*

## Boundaries and the Well-Architected lens

Both tools can run this platform. Ask what each one gives you, and what you must look after.

> [!CAUTION]
> Terraform state can hold sensitive data. Protect the store like a secret store, with versioning and soft delete.

### When to use Bicep

- Everything you run is in **Azure only**, and the team thinks in Azure resource types. *(Operational Excellence.)*
- You need new resource types and API versions on **day one**, without waiting for a provider release. *(Operational Excellence.)*
- You want **no state to protect**, with lifecycle management and deny protection from **Deployment Stacks**. *(Security, Reliability.)*
- App teams deploy their own resources inside a landing zone and need something easy to learn. *(Operational Excellence.)*
- You are replacing **Blueprints**. Microsoft recommends Template Specs plus Deployment Stacks. *(Security.)*

### When to use Terraform

- You manage **more than Azure** in one workflow: GitHub repos and teams, Entra groups, DNS at another provider, monitoring tools, another cloud. *(Operational Excellence.)*
- The team already has strong **Terraform skills** and a set of modules. *(Operational Excellence.)*
- You want a **plan file** that is exactly what will be applied. People review and approve that file. *(Security, Operational Excellence.)*
- You need good **refactoring tools** (`moved` and `import` blocks) across many resources. *(Operational Excellence.)*

### When NOT to

- **Do not mix both tools in one layer.** If Terraform owns the hub VNet, Bicep must not touch it, and the other way round. Two engines on one resource always cause drift.
- **Do not use complete mode** to clean up resource groups. Use a Deployment Stack, where deletion is clear and can be reviewed.
- **Do not use AzAPI for everything** "because it is always current". You lose AzureRM's validation, defaults and documentation. Use it only for specific gaps.
- **Do not use IaC for data** that changes every hour (Key Vault secret values, blob contents, SQL rows). That belongs to the application or a runbook.
- **Do not move a working Terraform setup to Bicep (or the other way) because it is fashionable.** A migration takes months. It fixes nothing that a better way of working would not fix.
- **Do not keep one giant Terraform state file** for the whole platform. One state means one mistake can damage everything, and everyone waits for one lock.

### Layers, state and environments

**In plain English:** split the platform into parts. Parts change at different speeds and belong to different people. Give each part its own record and its own lock.

**The everyday analogy:** a ship has separate watertight rooms. A hole floods one room, not the whole ship. One giant state file is a ship with no walls inside.

"After Day 6, we need a better lock," says Ritu.

"The lock was good," you say. "But everybody stood in front of the same door. We need more doors, and a **smaller lock** on each."

So AetherCorp splits the platform into **layers**. Each layer has, for each environment:

- its own state file (or stack);
- its own pipeline;
- its own owner;
- its own identity.

| Layer | Contains | Owner | Change rate |
|---|---|---|---|
| **0 · Bootstrap** | State storage, pipeline identities, federated credentials (sign-in trust settings) | Manoj | Rare, emergency access only |
| **1 · Governance** | Management groups, policy definitions and assignments, custom roles | Manoj with Sanjay | Weekly |
| **2 · Connectivity** | Hub VNets, Azure Firewall policy, DNS Private Resolver, Private DNS zones, ExpressRoute | Ritu | Several times a week |
| **3 · Management** | Log Analytics, automation, backup policy (Chapter 9) | Kiran | Weekly |
| **4 · Subscription vending** | New landing-zone subscriptions, spoke VNets, peering, budgets | Manoj | On request |
| **5 · Workloads** | App Service, AKS, SQL inside each landing zone | Each app team | Daily |

Layers 0 to 4 use **Terraform** with AVM. Manoj's team already knows it, and they manage GitHub teams and Entra groups from the same code.

Layer 5 uses **Bicep with Deployment Stacks** for most app teams. They work inside one Azure subscription, want new features on day one and should not need to look after state. A few teams that already knew Terraform well keep it.

The border is the **spoke VNet**. The platform team owns it and publishes its subnet IDs as outputs. Workloads use those IDs and never change the VNet.

**A worked example: Day 6 again.** With the new layout:

- Ritu's firewall change runs against `20-connectivity/uks-firewall`.
- The urgent ExpressRoute change runs against `20-connectivity/uks-hybrid`.

These are the two halves of the old connectivity state. They have different files and different leases. So neither run waits for the other, and nobody is tempted to break a lock. If one run got stuck, only half of one layer in one region would be affected.

> **Boundary check:** small states replace one big problem with many small dependencies. A spoke needs the hub's firewall IP. The vending layer needs the governance layer's management groups. Pass values through published outputs. Do not reach into another layer's state. Remember: changing an output changes every user of it. For example, the firewall gets a new IP. Then every spoke needs a new route.

**Edge cases and exceptions:**

- **Reading another layer's state reads all of it.** Terraform's remote state data source returns the whole state, including secrets. Publish only the few values that others need (to Key Vault, App Configuration or a small output file). Or look resources up with data sources.
- **The bootstrap layer has nowhere to keep its own state** until it creates the place. Create the state storage once with local state. Then move that state into the new account. Then allow only emergency use of this layer.

```mermaid
erDiagram
  LAYER ||--o{ ENVIRONMENT : "deployed per"
  ENVIRONMENT ||--|| STATE_OR_STACK : "has exactly one"
  LAYER ||--|| PIPELINE : "delivered by"
  PIPELINE ||--o{ IDENTITY : "uses, plan and apply"
  IDENTITY ||--o{ ROLE_ASSIGNMENT : "scoped by"
  LAYER }o--o{ MODULE : "calls"
  MODULE }o--|| AVM_MODULE : "wraps"
  LAYER ||--|| OWNER : "owned by"
  LAYER ||--o{ OUTPUT : "publishes"
  OUTPUT }o--o{ LAYER : "consumed by"
```

*One layer, one owner, one pipeline. One state file or stack for each layer and environment. Separate identities for plan and apply.*

### Repository structure

```text
platform-lz/            # Terraform, layers 0 to 4
  modules/
    spoke/              # AVM VNet plus route and NSG rules
    subscription-vending/
  layers/
    10-governance/
      main.tf  variables.tf  backend.tf
      env/ prod.tfvars  nonprod.tfvars
    20-connectivity/
      env/ uks.tfvars  weu.tfvars
    40-vending/
      landing-zones/
        shiptrack-prod.tfvars
        shiptrack-dev.tfvars ...
  tests/
  .github/workflows/
    layer-20-connectivity.yml
    drift-nightly.yml

workload-shiptrack/     # Bicep, layer 5
  infra/
    main.bicep
    modules/
    env/ dev.bicepparam  prod.bicepparam
  bicepconfig.json
  ps-rule.yaml
  azure-pipelines.yml
```

Environments are **parameter files**, not copies of code. If `prod` needs different code from `dev`, add a module input that switches the feature on or off. Do not copy and change the code. The same module version moves from dev to prod. Only its inputs differ.

### Drift: detect, prevent, decide

Drift is any difference between what the code says and what really exists. It comes from four places:

- portal hotfixes;
- other automation (including Azure Policy `modify` and `deployIfNotExists`);
- the platform itself (defaults that a resource provider adds);
- incidents.

**The everyday analogy:** a recipe card and the dish. A customer asks, and the chef adds a little salt during service. Either someone updates the card tomorrow, or the next cook makes it the old way and the customer complains again.

```mermaid
stateDiagram-v2
  [*] --> InSync: apply succeeds, plan shows no changes
  InSync --> Drifted: portal edit, script or policy remediation
  Drifted --> Detected: nightly plan or what-if shows changes
  Detected --> Reverted: change was wrong, apply code again
  Detected --> Codified: change was right, add it to code by PR
  Detected --> Ignored: expected, for example a policy-added tag
  Reverted --> InSync
  Codified --> InSync
  Ignored --> InSync: lifecycle ignore_changes documented
```

*Every drift can end in three ways. A person decides each one, in a pull request.*

"Then we forbid all changes by hand," says Sanjay.

"In the middle of the night, with a partner on the phone?" asks Kiran. "I will make that change. But I'll write it down the next morning."

So AetherCorp adds four controls:

- **Detect.** Every night, a pipeline runs `terraform plan -detailed-exitcode` for every layer and environment (exit code 2 means there are changes). It runs `what-if` for every Bicep workload. Any change it finds creates a work item for the owner of that layer.
- **Prevent.** In production, people get **Reader** access by default. For incidents, they get more rights for a limited time through Privileged Identity Management (PIM). Workload stacks use `denyWriteAndDelete` with the pipeline identity excluded. An Activity Log alert fires when a person writes to a production subscription.
- **Decide.** Every incident hotfix gets a follow-up PR within one working day. Either add it to the code or undo it. With this rule, the Day 1 WAF exclusion would have been in code the next morning.
- **Live with policy.** An Azure Policy `modify` (for example, adding a `costCentre` tag) creates "drift" for Terraform that never goes away. Declare the tag in code too, or add a written `ignore_changes` for that attribute. Never let the nightly drift report become so noisy that people stop reading it.

**Edge cases and exceptions:**

- **`ignore_changes` hides things.** Ignoring a whole block (all tags, all rules) to silence one value added by policy also hides real tampering. Ignore only the exact attribute you expect to change, with a comment that says why.
- **Drift on a Friday night.** A Sev-1 (most serious incident) hotfix at 23:00 is still drift. The add-or-undo rule only works if the on-call engineer can open the PR from their phone. Make the template easy to find.
- **Deleted by hand.** If someone deletes a resource in the portal, Terraform plans to create it again, and Bicep creates it at the next deployment. That may be completely wrong (a VM you retired) or completely right. The nightly report must say "missing", not only "changes".

### Noisy what-if previews and major provider upgrades

**Preview noise and deletion review.** A preview, such as what-if in Bicep or a Terraform plan, shows what a deployment would change. It's only useful if people read it. When a one-line edit shows hundreds of changes, reviewers stop looking, and a real deletion slips past. Noise often comes from defaults that Azure adds later, and from values that can't be worked out before deployment. A tag that stores the current time changes on every run, so remove it. Don't just filter the output by hand. Add a pipeline step that reads the machine-readable result and stops on any delete or replace of important resources, such as databases, private endpoints and DNS. Ask a named person to approve those. To test the gate, remove a resource in a test copy and confirm the pipeline stops.

**Major provider version upgrades.** A provider is the plug-in that lets Terraform talk to a platform. A major version may change defaults, rename settings and remove old resource types. For example, AzureRM 5 no longer registers Azure resource providers (service types) for you by default, so a new subscription can fail at apply time. Upgrading every workspace at once means everything fails at once. Pin the current version first, so nothing moves by surprise. Read the official upgrade guide. Then move in waves:

| Wave | What goes in it | Move on when |
|---|---|---|
| 1 | A few test workspaces, including a brand-new subscription | Plan and apply are clean |
| 2 | Low-risk production | A week without surprises |
| 3 | The rest, in small groups | Each group's plan shows no unexpected change |

A clean plan is the proof. Any delete or replace that nobody expected stops the wave.

### Testing: a pyramid for infrastructure

**In plain English:** test infrastructure code the way you test application code. Run cheap, fast checks on every change. Run slower real deployments less often.

**The everyday analogy:** getting a car ready for the road.

1. Spell-check the manual (lint).
2. Go through the inspection checklist (static analysis).
3. Test the parts on a bench (plan-level tests).
4. Only then drive it on a test track (integration).

Most faults are found cheaply, long before the real road.

| Level | Tool examples | Catches | Runs |
|---|---|---|---|
| Format and lint | `bicep lint`, `terraform fmt`, `terraform validate`, TFLint | Syntax, unused params, deprecated API versions | Every commit, seconds |
| Static analysis | **PSRule for Azure** (Bicep and ARM), **Checkov** (Terraform and Bicep) | Public network access, missing TLS minimums, no diagnostics, Well-Architected rules | Every PR, seconds to a minute |
| Plan-level unit tests | **`terraform test`** with `command = plan` and mock providers; Bicep what-if assertions | Module logic: "subnets have no default outbound access", "CIDR inside allowed range" | Every PR, a minute |
| Policy compliance | What-if or plan reviewed against Azure Policy, or a policy-as-code test harness | "Would this be denied in prod?" | Every PR |
| Integration | Deploy to an ephemeral sandbox subscription, run smoke checks, destroy | Real provider behaviour, RBAC, ordering | Nightly or on module release |

These tools change quickly. `terraform test`, its mocking (fake provider) support, PSRule's rule baselines and Checkov's Bicep coverage have all changed in recent releases. So check the current docs for the exact syntax and coverage before you make them your standard.

> **Boundary check:** a plan-level test with mock providers proves your module's logic, not Azure's behaviour. It cannot see a policy block, a quota, a name that is already taken, or a value known only after apply. The nightly integration run in a sandbox (test) subscription is for those.

> **Try this yourself:**
>
> 1. Take any Bicep file that creates a Storage account with default settings.
> 2. Run PSRule for Azure against it and count the findings.
> 3. Fix them one by one (`publicNetworkAccess`, `minimumTlsVersion`, `allowBlobPublicAccess`, soft delete).
>
> Then nobody can create Amit's week-1 storage account again by accident.

### Secretless CI/CD with workload identity federation

**In plain English:** you do not give the pipeline a password. Instead, Azure trusts GitHub or Azure DevOps to say which job is asking. It gets one short-lived token each time.

The Day 11 fix is to have no secret at all. **Workload identity federation** works like this:

- GitHub or Azure DevOps gives the pipeline a short-lived **OIDC token** (a signed proof of identity).
- Entra ID trusts that issuer for one specific **subject** (for example, "this repo, this environment").
- You set this trust with a **federated identity credential** on an app registration or a **user-assigned managed identity**.

No secret is stored anywhere. So nothing can expire, need replacing or leak.

"Where do I find the new password?" asks a developer.

"There isn't one," says Sanjay. It is his favourite sentence of the month.

**The everyday analogy:** a day visitor's badge. Reception checks who you are each morning and prints a badge that stops working at 6 p.m. The Day 11 client secret was like a master key copied six times and lent out. But the badge is only as good as reception's rule. A rule that says "anyone from this company" lets in more people than you wanted.

```mermaid
sequenceDiagram
  participant GH as GitHub Actions job
  participant OIDC as GitHub OIDC issuer
  participant Entra as Microsoft Entra ID
  participant MI as User-assigned managed identity
  participant ARM as Azure Resource Manager
  GH->>OIDC: request ID token, audience api AzureADTokenExchange
  OIDC-->>GH: signed JWT, subject repo and environment prod
  GH->>Entra: exchange JWT for an access token
  Entra->>MI: find federated credential matching issuer and subject
  MI-->>Entra: match found
  Entra-->>GH: access token for ARM, about an hour
  GH->>ARM: terraform apply with the access token
  ARM-->>GH: RBAC checked against the identity's role assignments
```

*No stored secret. The trust is "this issuer, this subject", and the token lasts from minutes to an hour.*

Design rules:

- **One identity for each layer and environment, split by task.** A **plan** identity has Reader on the scope, plus data access to read state. An **apply** identity has only the write role it needs (often a custom role smaller than Contributor). It works only from the protected environment.
- **Tie the federated credential to the environment, not the branch.** Then the subject matches only jobs that passed the environment's approval rules. A job on a feature branch cannot match a subject like `repo:org/platform-lz:environment:prod`.
- **Managed identities as federated credentials are GA** (May 2025), including use across tenants without secrets. Flexible federated credentials (claim matching with wildcards) are still in **preview** according to the Learn page (updated September 2026). So for production, trust only exact subjects.
- **Azure DevOps** supports workload identity federation on **service connections**. Change the old connections that use secrets, and delete the secrets.
- **Never print tokens**, and keep `ARM_*` environment variables out of debug logs.

> **Boundary check:** federation removes stored secrets, not power. Anyone who can run a job in the `prod` environment can get the apply identity's token. Protect that environment with required reviewers, branch rules and CODEOWNERS (named reviewers) on the workflow files themselves.

**Edge cases and exceptions:**

- **The subject string must match exactly.** Reusable workflows, custom subject claims and Azure DevOps service connections all create different subject formats. Entra may say that no matching federated credential was found. Then compare the token's real subject with the one you registered. It is nearly always a typing mistake or a format change.
- **Pull requests from forks (copies of the repo) get no OIDC token for your environments.** This is good. Check untrusted PRs with steps that need no Azure access.
- **Each identity can have only a limited number of federated credentials** (check the current limit). With one identity per layer, environment and task, you stay far below it.

> 🔗 **Workload deep dive:** [Step 2: no secrets in pipelines or Kubernetes either](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either) in the Services track covers the same idea for applications. The identity model itself is in the [Security and Identity track](#sec-story).

### Approvals and the pipeline shape

```mermaid
flowchart LR
  PR["Pull request"] --> Lint["Lint and format"]
  Lint --> Scan["PSRule and Checkov"]
  Scan --> Test["terraform test or what-if"]
  Test --> Plan["Plan for each environment<br/>posted on the PR"]
  Plan --> Review["CODEOWNERS review"]
  Review --> Merge["Merge to main"]
  Merge --> DevApply["Apply dev<br/>plan identity then apply identity"]
  DevApply --> Gate["Environment approval<br/>layer owner plus one"]
  Gate --> Prod["Apply prod<br/>the reviewed plan file"]
  Prod --> Drift["Nightly drift check"]
```

*Every production change passes two checks by people: a code review on the PR, and an environment approval of the exact plan.*

"I approved the pull request yesterday," says Manoj. "Why must I click again today?"

"Yesterday you read the code," says Sanjay. "Today you read what it will do. Somebody may have changed the network in between."

So in production, the plan that the approver reviewed is the plan that gets applied.

- In Terraform, save the plan file as a pipeline artifact (a saved build output) and apply that file. If the state changed between plan and apply, Terraform refuses the old plan. That is exactly what you want.
- In Bicep, run what-if in the approval stage. Then deploy the same compiled template and parameters.

**The everyday analogy:** a bank vault with two keys held by two people. Code review is the first key. Environment approval of the exact plan is the second. Neither one opens the door alone.

> **Boundary check:** approvals only catch what reviewers really read. A 900-line plan approved in 40 seconds was not reviewed. Keep changes small. Put a summary of replacements and deletions at the top of the plan comment. Require a second approver for any destroy in production.

**Edge cases and exceptions:**

- **The plan file holds secrets.** A saved Terraform plan can contain sensitive values in plain text. Keep plan files only for a short time, allow only the pipeline to read them, and never attach them to a PR.
- **A plan approved on Monday and applied on Wednesday** is refused if the state changed in between. That is correct. Make a new plan and approve again. Do not force it.

> **Mini-challenge:** at 10:00 the approver reviews a plan for the connectivity layer. At 10:30 an emergency hotfix changes the same state. At 11:00 the approver clicks approve on the first run. What happens?

<details><summary>Answer</summary>

The apply fails safely. Terraform sees that the saved plan was made from an older state version and refuses it. The pipeline must make a new plan from the new state. The approver then approves the new plan, which now includes (or clashes with) the hotfix.

This is why the pipeline applies the saved plan file. It does not make a fresh plan at apply time.

</details>

> 🔗 **Workload deep dive:** when an AI coding agent writes the IaC, the same checks apply, plus a few more. The Agentic SDLC track covers this in [Part 1 · Infrastructure as code an agent can write but never apply](#agentic-deploy-sre/h-part-1-infrastructure-as-code-an-agent-can-write-but-never-apply). See also [What good agent-generated Bicep looks like](#agentic-deploy-sre/h-2-what-good-agent-generated-bicep-looks-like) and [The what-if step in CI](#agentic-deploy-sre/h-3-the-what-if-step-in-ci).

### Hard boundaries, quotas and limits

Check the current limits for all of these.

- **ARM template limits** restrict parameters, variables, resources, outputs and the size of the compiled template. Large Bicep files that loop over hundreds of resources can reach them. Split them into modules.
- **Deployment history** at each scope is limited. ARM deletes old entries automatically when you get close to the limit. So do not use deployment history as your audit log. Your pipeline runs and Git history are the audit record.
- **ARM throttling** (limits on request rate) applies per subscription and per principal. A Terraform refresh of thousands of resources in one state can reach it. That is another reason for small states.
- **What-if** cannot predict values that depend on runtime functions or on resources that do not exist yet. It also shows some values that the provider rewrites as changes.
- **Deployment Stacks** have documented limits on some resource types and scopes. Deny settings do not cover every operation. Check the current list before you promise an auditor that "nobody can change this".
- **Terraform state** contains secrets in plain text. The storage account must have private access, Entra-only sign-in (no shared keys), versioning, soft delete and strict RBAC.
- **AzureRM 5.x** does not register resource providers for you. Register what each subscription needs in the vending layer. If not, the first deployment to a new subscription fails.
- **Policy and IaC together:** `deny` policies make deployments fail at ARM (good, that is their purpose). `modify` and `deployIfNotExists` create drift that the IaC tool will try to undo, unless you design for it.

### The Well-Architected lens

| Pillar | IaC decision |
|---|---|
| **Security** | OIDC federation instead of secrets. Separate plan and apply identities. State storage locked down. Deny settings in production |
| **Reliability** | Small states and stacks for each layer. State with versions and soft delete. Tested modules. Reviewed plans |
| **Operational Excellence** | One tool per layer. AVM modules wrapped, not forked. Drift detection with an owner. Every change through a PR |
| **Cost Optimisation** | Short-lived test environments deleted automatically. Tags and budgets required by the vending module |
| **Performance Efficiency** | Pipelines for layers run at the same time. Small plans that refresh quickly |

```mermaid
quadrantChart
  title IaC options for an Azure platform team
  x-axis Azure only --> Multi-provider reach
  y-axis Lags new Azure features --> Day-zero Azure coverage
  quadrant-1 Broad and current
  quadrant-2 Azure-native and current
  quadrant-3 Narrow and lagging
  quadrant-4 Broad but lagging
  Bicep with Stacks: [0.15, 0.92]
  ARM JSON: [0.08, 0.88]
  Terraform AzureRM 5: [0.85, 0.62]
  Terraform AzAPI 2: [0.72, 0.9]
  Pulumi: [0.82, 0.55]
  az CLI scripts: [0.3, 0.7]
  Portal click-ops: [0.05, 0.4]
```

*The two things that matter most when choosing: how many providers you need, and how soon you need new Azure features. Neither one measures discipline, which matters more than both.*

## AZ-305 decision matrix

AZ-305 tests the Azure options (ARM, Bicep, Template Specs, Deployment Stacks, Azure Policy) more than Terraform. But you must know when a non-Microsoft tool fits.

### Choosing the tool and the mechanism

| If the requirement says… | Choose… | Why the alternatives fail |
|---|---|---|
| Azure only, day-zero feature support, no state to manage | **Bicep** | Terraform AzureRM may lag new features; ARM JSON is harder to author |
| Manage Azure plus GitHub, Entra and another cloud from one workflow | **Terraform** | Bicep's reach outside Azure is limited |
| Need a resource or API version that AzureRM does not support yet, inside Terraform | **AzAPI** for that resource only | Waiting stops delivery; mixing Bicep into the same layer causes ownership conflicts |
| Share versioned templates between teams with RBAC, without a registry | **Template Specs** | A Git URL has no Azure RBAC; Blueprints is retiring |
| Assign a set of resources with lifecycle and locks, replacing Blueprints | **Deployment Stacks** with deny settings | Blueprints API is off from 2027-01-31; resource locks alone do not track a set |
| Delete resources from Azure when you delete them from code, with Bicep | **Deployment Stack** with `actionOnUnmanage` delete | Complete mode deletes anything not in the template, including other teams' resources |
| Preview changes before you deploy Bicep | **What-if** | A deployment validation checks only syntax and policy, not what will change |
| Enforce rules on everything, including portal changes | **Azure Policy** | IaC scanning sees only code that goes through the pipeline |
| Pipelines must not store credentials | **Workload identity federation** to a managed identity or app registration | Client secrets and certificates expire and leak |
| Standard, supported modules for both tools | **Azure Verified Modules** | Community modules vary in quality; forks stop getting fixes |
| New landing zone with Microsoft-recommended IaC | **ALZ accelerator** on **AVM** (Terraform or Bicep) | ALZ-Bicep Classic is deprecated and archives 2027-02-16 |

### Choosing the operating model

| If the requirement says… | Choose… | Why the alternatives fail |
|---|---|---|
| Auditor wants every production change reviewed and approved | PR review plus **environment approval** of the exact plan, applied only by the pipeline identity | Approving a PR does not approve what the plan will do in prod |
| Two teams keep blocking each other's Terraform runs | **Split state** by layer and environment | A longer lock timeout only makes the queue longer |
| Portal hotfixes keep getting overwritten | **Drift detection**, Reader by default in prod with PIM, and an add-to-code-or-undo rule | A ban on hotfixes during incidents will break at the first Sev-1 |
| Prevent anyone except the pipeline from changing production resources | **Deployment Stack deny settings** with the pipeline excluded, plus RBAC | Resource locks block the pipeline too |

> **AZ-305 exam tip:**
>
> - A scenario with **Blueprints**: the modern answer is **Template Specs plus Deployment Stacks** (stacks preferred).
> - "Secrets in pipelines" or "credential rotation": the answer is **managed identities** or **workload identity federation**.
> - How to preview infrastructure changes for ARM or Bicep: the answer is **what-if**.

```mermaid
flowchart TB
  Start["New platform or workload"] --> Q1{"Need non-Azure<br/>providers in the same workflow?"}
  Q1 -->|"yes"| TF["Terraform<br/>AzureRM 5 plus AzAPI for gaps"]
  Q1 -->|"no"| Q2{"Team already strong<br/>in one tool?"}
  Q2 -->|"Terraform"| TF
  Q2 -->|"Bicep or neither"| Q3{"Must track and protect<br/>a set of resources?"}
  Q3 -->|"yes"| Stack["Bicep with Deployment Stacks"]
  Q3 -->|"no"| Bicep["Bicep with modules"]
  TF --> AVM["Wrap Azure Verified Modules"]
  Stack --> AVM
  Bicep --> AVM
  AVM --> Ops["Same operating model<br/>OIDC, layers, tests, drift, approvals"]
```

*How to decide: first what it must reach, then team skills, then lifecycle. Every path ends with the same way of working.*

> **Mini-challenge:** A workload team that uses Bicep says: "We removed the old Redis cache from `main.bicep` three months ago. It is still running and costing money." What happened, and what is the smallest change that stops this happening again?

<details><summary>Answer</summary>

ARM deployments are **incremental** by default. So removing a resource from the template does not delete it. Bicep has no state, so it does not notice the removal.

The smallest lasting fix: deploy the workload as a **Deployment Stack** with `actionOnUnmanage` set to delete resources. Do the first run carefully, so the stack takes over the current set. After that, removing a resource from the template deletes it at the next stack update. You can see it happen, through the pipeline.

For the unused cache now: confirm that nothing uses it, then delete it through a change reviewed in a PR. Chapter 8 shows how to find unused resources like this across all subscriptions.

</details>

## Infrastructure as code

All code below shows the **shape only: check the current API version**, the current AVM module versions and the current provider documentation. We write the same **spoke module** twice, so you can compare the two languages on the same requirements:

- a spoke VNet with typed subnet definitions;
- **no default outbound access** on any subnet (new VNets use private subnets by default since 2026-03-31; state it clearly anyway);
- an NSG for each subnet;
- a route table that sends `0.0.0.0/0` (all internet traffic) to the hub Azure Firewall;
- peering in **both** directions, with the hub side in another subscription.

### The spoke module in Bicep

`modules/spoke/types.bicep`, shared types:

```bicep
@export()
@description('One subnet in a spoke')
type subnetSpec = {
  name: string
  addressPrefix: string
  @description('Send 0.0.0.0/0 to the hub firewall')
  routeToFirewall: bool
  delegation: string?
  privateEndpointNetworkPolicies: ('Disabled' | 'Enabled' | 'NetworkSecurityGroupEnabled' | 'RouteTableEnabled')?
}

@export()
type hubSpec = {
  subscriptionId: string
  resourceGroupName: string
  vnetName: string
  firewallPrivateIp: string
}
```

`modules/spoke/main.bicep`, the spoke itself:

```bicep
// Shape only: check the current API version for Microsoft.Network.
import { subnetSpec, hubSpec } from 'types.bicep'

param name string
param location string = resourceGroup().location
param addressSpace string
param subnets subnetSpec[]
param hub hubSpec
param dnsServers string[] = []        // DNS Private Resolver inbound IP from Chapter 4
param tags object = {}

resource rt 'Microsoft.Network/routeTables@2024-05-01' = {
  name: 'rt-${name}'
  location: location
  tags: tags
  properties: {
    disableBgpRoutePropagation: true
    routes: [
      {
        name: 'default-to-hub-firewall'
        properties: {
          addressPrefix: '0.0.0.0/0'
          nextHopType: 'VirtualAppliance'
          nextHopIpAddress: hub.firewallPrivateIp
        }
      }
    ]
  }
}

resource nsgs 'Microsoft.Network/networkSecurityGroups@2024-05-01' = [for s in subnets: {
  name: 'nsg-${name}-${s.name}'
  location: location
  tags: tags
  properties: { securityRules: [] }     // rules come from the workload layer or policy
}]

resource vnet 'Microsoft.Network/virtualNetworks@2024-05-01' = {
  name: 'vnet-${name}'
  location: location
  tags: tags
  properties: {
    addressSpace: { addressPrefixes: [ addressSpace ] }
    dhcpOptions: empty(dnsServers) ? null : { dnsServers: dnsServers }
    subnets: [for (s, i) in subnets: {
      name: s.name
      properties: {
        addressPrefix: s.addressPrefix
        defaultOutboundAccess: false
        networkSecurityGroup: { id: nsgs[i].id }
        routeTable: s.routeToFirewall ? { id: rt.id } : null
        privateEndpointNetworkPolicies: s.?privateEndpointNetworkPolicies ?? 'Disabled'
        delegations: empty(s.?delegation ?? '') ? [] : [
          { name: 'delegation', properties: { serviceName: s.delegation! } }
        ]
      }
    }]
  }
}

resource toHub 'Microsoft.Network/virtualNetworks/virtualNetworkPeerings@2024-05-01' = {
  parent: vnet
  name: 'to-hub'
  properties: {
    remoteVirtualNetwork: {
      id: resourceId(hub.subscriptionId, hub.resourceGroupName, 'Microsoft.Network/virtualNetworks', hub.vnetName)
    }
    allowForwardedTraffic: true
    allowVirtualNetworkAccess: true
    useRemoteGateways: true
  }
}

// Hub side of the peering, deployed into the hub's subscription and resource group
module fromHub 'hub-peering.bicep' = {
  name: 'peer-hub-to-${name}'
  scope: resourceGroup(hub.subscriptionId, hub.resourceGroupName)
  params: {
    hubVnetName: hub.vnetName
    spokeVnetId: vnet.id
    peeringName: 'to-${name}'
  }
}

output vnetId string = vnet.id
output subnetIds object = toObject(vnet.properties.subnets, s => s.name, s => s.id)
```

`env/prod.bicepparam` is one parameter file for each environment. The addresses here are a simple example range for this chapter (spokes in 10.40.0.0/14, firewall at 10.10.0.4). The full design is the IP plan in [Chapter 3](#az-hub-spoke), so use its ranges when you build it for real:

```bicep
using '../modules/spoke/main.bicep'

param name = 'shiptrack-prod-uks'
param addressSpace = '10.40.16.0/22'
param dnsServers = [ '10.10.4.4' ]
param hub = {
  subscriptionId: '00000000-0000-0000-0000-000000000000'
  resourceGroupName: 'rg-hub-uks'
  vnetName: 'vnet-hub-uks'
  firewallPrivateIp: '10.10.0.4'
}
param subnets = [
  { name: 'snet-app', addressPrefix: '10.40.16.0/24', routeToFirewall: true }
  { name: 'snet-pe',  addressPrefix: '10.40.17.0/26', routeToFirewall: true, privateEndpointNetworkPolicies: 'NetworkSecurityGroupEnabled' }
  { name: 'snet-agw', addressPrefix: '10.40.18.0/24', routeToFirewall: false }
]
param tags = { costCentre: 'CC-4410', owner: 'shiptrack', env: 'prod' }
```

Publish it to the private registry, and use AVM instead of raw resources where it fits:

```bicep
// Consumers reference the published module by version, never by path.
module spoke 'br:acraetherplatform.azurecr.io/bicep/modules/spoke:1.4.0' = {
  name: 'spoke'
  params: { /* as above */ }
}

// Inside the module, the VNet itself could come from AVM.
// Check the AVM index for the current module version before pinning.
module vnetAvm 'br/public:avm/res/network/virtual-network:<version>' = {
  name: 'vnet'
  params: {
    name: 'vnet-${name}'
    addressPrefixes: [ addressSpace ]
    // subnets, peerings, diagnosticSettings, lock, roleAssignments ...
  }
}
```

### The same spoke module in Terraform

`modules/spoke/variables.tf`:

```hcl
# Shape only: check the AzureRM 5.x docs for current argument names.
variable "name"          { type = string }
variable "location"      { type = string }
variable "resource_group_name" { type = string }

variable "address_space" {
  type = string
  validation {
    condition     = can(cidrhost(var.address_space, 0)) && can(regex("^10\\.4[0-3]\\.", var.address_space))
    error_message = "Spokes must sit inside the 10.40.0.0/14 landing-zone range from IPAM."
  }
}

variable "subnets" {
  type = list(object({
    name                              = string
    address_prefix                    = string
    route_to_firewall                 = bool
    delegation                        = optional(string)
    private_endpoint_network_policies = optional(string, "Disabled")
  }))
}

variable "hub" {
  type = object({
    vnet_id             = string
    vnet_name           = string
    resource_group_name = string
    firewall_private_ip = string
  })
}

variable "dns_servers" {
  type    = list(string)
  default = []
}

variable "tags" {
  type    = map(string)
  default = {}
}
```

`modules/spoke/main.tf`:

```hcl
terraform {
  required_providers {
    azurerm = {
      source                = "hashicorp/azurerm"
      version               = "~> 5.0"
      configuration_aliases = [azurerm.hub]
    }
  }
}

resource "azurerm_route_table" "this" {
  name                          = "rt-${var.name}"
  location                      = var.location
  resource_group_name           = var.resource_group_name
  bgp_route_propagation_enabled = false
  tags                          = var.tags

  route {
    name                   = "default-to-hub-firewall"
    address_prefix         = "0.0.0.0/0"
    next_hop_type          = "VirtualAppliance"
    next_hop_in_ip_address = var.hub.firewall_private_ip
  }
}

resource "azurerm_virtual_network" "this" {
  name                = "vnet-${var.name}"
  location            = var.location
  resource_group_name = var.resource_group_name
  address_space       = [var.address_space]
  dns_servers         = var.dns_servers
  tags                = var.tags
}

resource "azurerm_network_security_group" "this" {
  for_each            = { for s in var.subnets : s.name => s }
  name                = "nsg-${var.name}-${each.key}"
  location            = var.location
  resource_group_name = var.resource_group_name
  tags                = var.tags
}

resource "azurerm_subnet" "this" {
  for_each                          = { for s in var.subnets : s.name => s }
  name                              = each.key
  resource_group_name               = var.resource_group_name
  virtual_network_name              = azurerm_virtual_network.this.name
  address_prefixes                  = [each.value.address_prefix]
  default_outbound_access_enabled   = false
  private_endpoint_network_policies = each.value.private_endpoint_network_policies

  dynamic "delegation" {
    for_each = each.value.delegation == null ? [] : [each.value.delegation]
    content {
      name = "delegation"
      service_delegation { name = delegation.value }
    }
  }
}

resource "azurerm_subnet_network_security_group_association" "this" {
  for_each                  = azurerm_subnet.this
  subnet_id                 = each.value.id
  network_security_group_id = azurerm_network_security_group.this[each.key].id
}

resource "azurerm_subnet_route_table_association" "this" {
  for_each       = { for s in var.subnets : s.name => s if s.route_to_firewall }
  subnet_id      = azurerm_subnet.this[each.key].id
  route_table_id = azurerm_route_table.this.id
}

resource "azurerm_virtual_network_peering" "to_hub" {
  name                      = "to-hub"
  resource_group_name       = var.resource_group_name
  virtual_network_name      = azurerm_virtual_network.this.name
  remote_virtual_network_id = var.hub.vnet_id
  allow_forwarded_traffic   = true
  use_remote_gateways       = true
}

resource "azurerm_virtual_network_peering" "from_hub" {
  provider                  = azurerm.hub
  name                      = "to-${var.name}"
  resource_group_name       = var.hub.resource_group_name
  virtual_network_name      = var.hub.vnet_name
  remote_virtual_network_id = azurerm_virtual_network.this.id
  allow_forwarded_traffic   = true
  allow_gateway_transit     = true
}

output "vnet_id"    { value = azurerm_virtual_network.this.id }
output "subnet_ids" { value = { for k, s in azurerm_subnet.this : k => s.id } }
```

The layer that calls it, with the backend and both providers signing in with OIDC:

```hcl
terraform {
  required_version = ">= 1.9"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 5.0" }
    azapi   = { source = "Azure/azapi",       version = "~> 2.0" }
  }
  backend "azurerm" {
    resource_group_name  = "rg-tfstate-prod-uks"
    storage_account_name = "sttfstateaethprod"
    container_name       = "tfstate"
    key                  = "40-vending/shiptrack-prod.tfstate"   # one state per layer and environment
    use_azuread_auth     = true                                  # no storage account keys
    use_oidc             = true
  }
}

provider "azurerm" {
  features {}
  subscription_id     = var.landing_zone_subscription_id
  storage_use_azuread = true
  # AzureRM 5.x does not register resource providers by default.
  # Register them in the vending layer; check the 5.x docs for the setting name.
}

provider "azurerm" {
  alias           = "hub"
  features {}
  subscription_id = var.connectivity_subscription_id
}

module "spoke" {
  source  = "git::https://github.com/example-org/platform-lz.git//modules/spoke?ref=spoke-v1.4.0"
  providers = {
    azurerm     = azurerm
    azurerm.hub = azurerm.hub
  }
  name                = "shiptrack-prod-uks"
  location            = "uksouth"
  resource_group_name = azurerm_resource_group.network.name
  address_space       = "10.40.16.0/22"
  dns_servers         = ["10.10.4.4"]
  hub                 = var.hub
  subnets             = var.subnets
  tags                = local.tags
}

# The AVM equivalent for the VNet itself. Check the registry for the current version.
# module "vnet" {
#   source  = "Azure/avm-res-network-virtualnetwork/azurerm"
#   version = "<version>"
#   ...
# }
```

### Side by side: what differs

| Concern | Bicep | Terraform |
|---|---|---|
| Typed complex inputs | User-defined types, `@export()` and `import` | `object()` types with `optional()` and `validation` |
| Cross-subscription peering | Module with `scope: resourceGroup(subId, rg)` | Second provider alias passed to the module |
| Environments | `.bicepparam` file per environment | `.tfvars` file per environment, separate state key |
| Versioned distribution | `br:` private registry or Template Spec | Git tag or private module registry |
| Removing a subnet from code | Incremental mode keeps it, unless the VNet's subnet array owns the list; use a stack for other resources | Plan shows a destroy |
| Preview | `what-if` | `plan` |
| Protecting from changes made outside the code | Deployment Stack deny settings | RBAC, policy and drift detection |

"I took a subnet out of the Bicep file," says Ritu. "Is it gone in Azure now?"

"Where did you write it?" asks Manoj. "Inside the VNet, or as its own resource?"

The answer depends on exactly that. In Bicep, you can declare subnets in two ways:

- **Inside** the VNet's `subnets` array: the array owns the subnet list. A redeploy without a subnet tries to remove it (and fails if something is still attached).
- As **separate child resources**: they are not owned by that array.

Choose one style for each VNet and keep it. If not, two deployments can keep adding and removing subnets.

**Edge cases and exceptions:**

- **Renaming a subnet in the parameter file** means delete and create in both tools. The delete fails while anything is attached. Treat subnet names as permanent, and add new subnets instead.
- **Keyed by name, not by position.** The Terraform module uses `for_each` with the subnet name as the key. So adding one in the middle of the list changes nothing else. A list numbered by position (`count`) would move every subnet after it.

### Tests

A plan-level `terraform test` for the module:

```hcl
# modules/spoke/tests/spoke.tftest.hcl
# Shape only: check the current terraform test and mock provider docs.
mock_provider "azurerm" {}
mock_provider "azurerm" { alias = "hub" }

variables {
  name                = "unit-test"
  location            = "uksouth"
  resource_group_name = "rg-unit"
  address_space       = "10.40.100.0/24"
  hub = {
    vnet_id             = "/subscriptions/00000000-0000-0000-0000-000000000000/resourceGroups/rg-hub/providers/Microsoft.Network/virtualNetworks/vnet-hub"
    vnet_name           = "vnet-hub"
    resource_group_name = "rg-hub"
    firewall_private_ip = "10.10.0.4"
  }
  subnets = [
    { name = "snet-app", address_prefix = "10.40.100.0/26", route_to_firewall = true },
    { name = "snet-pe",  address_prefix = "10.40.100.64/27", route_to_firewall = true }
  ]
}

run "no_subnet_has_default_outbound_access" {
  command = plan
  assert {
    condition     = alltrue([for s in azurerm_subnet.this : s.default_outbound_access_enabled == false])
    error_message = "Every subnet must have default outbound access disabled."
  }
}

run "default_route_points_at_hub_firewall" {
  command = plan
  assert {
    condition     = one(azurerm_route_table.this.route).next_hop_in_ip_address == "10.10.0.4"
    error_message = "0.0.0.0/0 must go to the hub firewall."
  }
}

run "rejects_address_space_outside_ipam_range" {
  command = plan
  variables { address_space = "192.168.0.0/24" }
  expect_failures = [var.address_space]
}
```

PSRule for Azure on the Bicep workload, set up once for each repo:

```yaml
# ps-rule.yaml. Shape only: check the current PSRule for Azure docs.
requires:
  PSRule.Rules.Azure: '>=1.0.0'
include:
  module:
    - PSRule.Rules.Azure
configuration:
  AZURE_BICEP_FILE_EXPANSION: true
  AZURE_PARAMETER_FILE_EXPANSION: true
input:
  pathIgnore:
    - '**'
    - '!infra/env/*.bicepparam'
rule:
  exclude: []          # every exclusion needs a comment and an owner
```

### GitHub Actions: Terraform with OIDC, plan, approval, apply

```yaml
# .github/workflows/layer-40-vending-shiptrack.yml. Shape only.
name: layer-40-vending-shiptrack
on:
  pull_request:
    paths: [ 'layers/40-vending/**', 'modules/spoke/**' ]
  push:
    branches: [ main ]
    paths: [ 'layers/40-vending/**', 'modules/spoke/**' ]

permissions:
  id-token: write        # lets the job request a GitHub OIDC token
  contents: read
  pull-requests: write

concurrency:
  group: tfstate-40-vending-shiptrack-prod   # one run per state, queue the rest
  cancel-in-progress: false

env:
  ARM_USE_OIDC: true
  ARM_TENANT_ID: ${{ vars.AZURE_TENANT_ID }}
  ARM_SUBSCRIPTION_ID: ${{ vars.LZ_SHIPTRACK_PROD_SUB_ID }}
  TF_IN_AUTOMATION: true
  WORKDIR: layers/40-vending

jobs:
  checks:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: hashicorp/setup-terraform@v3
      - run: terraform fmt -check -recursive
      - run: terraform -chdir=modules/spoke init -backend=false && terraform -chdir=modules/spoke test
      - name: Checkov
        run: pipx run checkov -d layers/40-vending --framework terraform --quiet

  plan:
    needs: checks
    runs-on: ubuntu-latest
    environment: prod-plan                   # federated credential subject for the PLAN identity
    env:
      ARM_CLIENT_ID: ${{ vars.ID_VENDING_PLAN_CLIENT_ID }}
    steps:
      - uses: actions/checkout@v4
      - uses: hashicorp/setup-terraform@v3
      - run: terraform -chdir=$WORKDIR init -input=false
      - run: terraform -chdir=$WORKDIR plan -input=false -lock-timeout=10m -var-file=landing-zones/shiptrack-prod.tfvars -out=tfplan
      - run: terraform -chdir=$WORKDIR show -no-color tfplan > plan.txt
      - uses: actions/upload-artifact@v4
        with: { name: tfplan, path: "${{ env.WORKDIR }}/tfplan" }
      # post plan.txt to the PR as a comment (omitted)

  apply:
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    needs: plan
    runs-on: ubuntu-latest
    environment: prod                        # required reviewers, federated credential for the APPLY identity
    env:
      ARM_CLIENT_ID: ${{ vars.ID_VENDING_APPLY_CLIENT_ID }}
    steps:
      - uses: actions/checkout@v4
      - uses: hashicorp/setup-terraform@v3
      - uses: actions/download-artifact@v4
        with: { name: tfplan, path: "${{ env.WORKDIR }}" }
      - run: terraform -chdir=$WORKDIR init -input=false
      - run: terraform -chdir=$WORKDIR apply -input=false -lock-timeout=10m tfplan
```

Three details give most of the safety:

- `concurrency` stops two runs of the same state at the same time. The Day 6 lock-break was trying to get around that problem.
- The plan and apply jobs use **different identities**, chosen by **different environments**.
- The apply job applies **the saved plan file**, not a new plan.

> **Mini-challenge:** a developer suggests adding `environment: prod` to the plan job too, "so we only look after one federated credential". What does that change?

<details><summary>Answer</summary>

The plan job would then get the **apply** identity's token, with write rights, on every pull request. Every PR plan would also wait for the prod environment's reviewers. Reviewers would soon approve without reading. PR code would run with write access to production.

Keep two environments and two identities: `prod-plan` for read-only plans, and `prod` for the reviewed apply.

</details>

### Azure Pipelines: Bicep with what-if and a Deployment Stack

```yaml
# azure-pipelines.yml for workload-shiptrack. Shape only.
trigger:
  branches: { include: [ main ] }
  paths: { include: [ infra/* ] }
pr:
  paths: { include: [ infra/* ] }

variables:
  location: uksouth
  rg: rg-shiptrack-prod-uks

stages:
- stage: Validate
  jobs:
  - job: lint_and_scan
    pool: { vmImage: ubuntu-latest }
    steps:
    - script: az bicep build --file infra/main.bicep --stdout > /dev/null
      displayName: Bicep build and lint
    - task: ps-rule-assert@2          # PSRule for Azure extension; check the current task name
      inputs:
        modules: PSRule.Rules.Azure

- stage: WhatIf
  dependsOn: Validate
  jobs:
  - job: whatif
    pool: { vmImage: ubuntu-latest }
    steps:
    - task: AzureCLI@2
      inputs:
        azureSubscription: sc-shiptrack-prod-plan     # workload identity federation, Reader
        scriptType: bash
        scriptLocation: inlineScript
        inlineScript: |
          az deployment group what-if \
            --resource-group $(rg) \
            --template-file infra/main.bicep \
            --parameters infra/env/prod.bicepparam

- stage: Deploy
  dependsOn: WhatIf
  condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
  jobs:
  - deployment: stack
    environment: shiptrack-prod                        # approvals and checks live here
    pool: { vmImage: ubuntu-latest }
    strategy:
      runOnce:
        deploy:
          steps:
          - checkout: self
          - task: AzureCLI@2
            inputs:
              azureSubscription: sc-shiptrack-prod-apply   # workload identity federation, scoped write role
              scriptType: bash
              scriptLocation: inlineScript
              inlineScript: |
                az stack group create \
                  --name stack-shiptrack-prod \
                  --resource-group $(rg) \
                  --template-file infra/main.bicep \
                  --parameters infra/env/prod.bicepparam \
                  --action-on-unmanage deleteResources \
                  --deny-settings-mode denyWriteAndDelete \
                  --deny-settings-excluded-principals $(applyIdentityObjectId) \
                  --yes
```

> 🔗 **Workload deep dive:** the Agentic SDLC track's [ApexBank variant on Azure Pipelines](#agentic-deploy-sre/h-6-apexbank-s-variant-on-azure-pipelines) shows the same environment-approval pattern with an AI agent doing part of the work.

### az CLI: bootstrapping the federated identities

```bash
# Shape only: check current az CLI syntax.
RG=rg-platform-identity
SUB_LZ=/subscriptions/$LZ_SUB_ID

# 1. One user-assigned managed identity per layer, environment and duty
az identity create -g $RG -n id-vending-shiptrack-prod-plan
az identity create -g $RG -n id-vending-shiptrack-prod-apply

# 2. Trust GitHub only for the matching environment
az identity federated-credential create -g $RG \
  --identity-name id-vending-shiptrack-prod-apply \
  --name gh-platform-lz-env-prod \
  --issuer https://token.actions.githubusercontent.com \
  --subject repo:example-org/platform-lz:environment:prod \
  --audiences api://AzureADTokenExchange

az identity federated-credential create -g $RG \
  --identity-name id-vending-shiptrack-prod-plan \
  --name gh-platform-lz-env-prod-plan \
  --issuer https://token.actions.githubusercontent.com \
  --subject repo:example-org/platform-lz:environment:prod-plan \
  --audiences api://AzureADTokenExchange

# 3. Least-privilege role assignments
PLAN_ID=$(az identity show -g $RG -n id-vending-shiptrack-prod-plan --query principalId -o tsv)
APPLY_ID=$(az identity show -g $RG -n id-vending-shiptrack-prod-apply --query principalId -o tsv)
az role assignment create --assignee-object-id $PLAN_ID  --assignee-principal-type ServicePrincipal \
  --role Reader --scope $SUB_LZ
az role assignment create --assignee-object-id $APPLY_ID --assignee-principal-type ServicePrincipal \
  --role "Network Contributor" --scope $SUB_LZ/resourceGroups/rg-network

# 4. Both identities read state; only apply writes it
STATE_SCOPE=$(az storage account show -n sttfstateaethprod --query id -o tsv)
az role assignment create --assignee-object-id $PLAN_ID  --assignee-principal-type ServicePrincipal \
  --role "Storage Blob Data Reader" --scope $STATE_SCOPE
az role assignment create --assignee-object-id $APPLY_ID --assignee-principal-type ServicePrincipal \
  --role "Storage Blob Data Contributor" --scope $STATE_SCOPE

# 5. Protect the state store itself
az storage account update -n sttfstateaethprod --allow-shared-key-access false --public-network-access Disabled
az storage account blob-service-properties update --account-name sttfstateaethprod \
  --enable-versioning true --enable-delete-retention true --delete-retention-days 30
```

A **plan** identity with only Reader access cannot take the blob lease to lock state. You have two choices:

- allow it to write the lock (and accept that it can then write state);
- run plans with `-lock=false` with a read-only identity, and accept a small risk that state changes during the plan.

AetherCorp gives the plan identity lease rights on the state container through a small custom role. It relies on the apply stage to refuse old plans. Check the current backend docs for the exact permissions that the lock needs.

### AetherCorp's rollout

```mermaid
timeline
  title AetherCorp platform automation, month 5 to month 6
  Month 5 week 2 : State storage locked down, versioning on
                 : Connectivity state rebuilt and split in two
  Month 5 week 3 : OIDC federated identities for every layer
                 : All client secrets deleted
  Month 5 week 4 : Spoke module v1 with terraform test
                 : PSRule and Checkov on every PR
  Month 6 week 1 : Nightly drift report per layer
                 : Reader by default in production with PIM
  Month 6 week 2 : ShipTrack moved to a Bicep Deployment Stack
                 : Audit walkthrough rehearsed with Sandeep
```

*About five weeks from three incidents to an answer that is ready for the audit. The order matters: protect the state and the secrets before you add features.*

### Guardrails checklist

"Thirteen boxes," says Sandeep. "Which one comes first?"

"The state storage and the secrets," you say. "If we lose those, the other boxes can't help us."

- [ ] **One tool for each layer**, one owner for each layer, and a written border (the spoke VNet) between platform and workload code.
- [ ] **One Terraform state or Deployment Stack for each layer and environment.** No single state file for the whole platform.
- [ ] **State storage**: private access, Entra-only sign-in with shared keys off, blob versioning, soft delete, and RBAC only for pipeline identities and two emergency admins.
- [ ] **No `force-unlock`** until you confirm the lock holder is dead and a second person agrees. Pipelines use `concurrency` (GitHub) or exclusive locks on environments (Azure DevOps).
- [ ] **No stored secrets in CI/CD.** Workload identity federation for every pipeline, separate **plan** and **apply** identities, and federated credentials tied to environments.
- [ ] **Only the pipeline applies to production.** It applies the **reviewed plan**, after an **environment approval**.
- [ ] **Static analysis** (PSRule for Azure, Checkov) and **module tests** (`terraform test`, what-if checks) run on every PR.
- [ ] **AVM is wrapped, not forked.** Module versions are fixed and upgraded on purpose.
- [ ] **Provider versions are fixed** to a major version (`~> 5.0` for AzureRM). The vending layer registers resource providers, because AzureRM 5.x does not do it.
- [ ] **Nightly drift detection** for every layer and workload, with an owner. Hotfixes are added to code or undone within one working day.
- [ ] **People have Reader by default in production.** PIM gives more rights during incidents, and an alert fires when a person writes.
- [ ] **No Blueprints and no ALZ-Bicep Classic** in new work. Migration plans have dates before 2027-01-31 and 2027-02-16.
- [ ] **AI-generated IaC** goes through exactly the same checks, and agents never have apply permissions.

## War stories

Two of these stories end with a restore. The third one ends in a meeting room.

> **War story:** *The state file that held the keys.*
>
> - A team stored Terraform state in a storage account that was also a general "ops" file share.
> - Account keys were on, and a SAS token (an access link) was written in a wiki page.
> - The state contained the generated admin password of a database.
> - A contractor with wiki access could read every secret that Terraform had ever generated.
>
> The fix:
>
> - a separate state account for each environment, with shared-key access turned off;
> - Entra-only data access for pipeline identities;
> - secrets moved to Key Vault and referenced, not generated in Terraform;
> - every exposed credential replaced.
>
> Lesson: **the state store is as sensitive as the most sensitive thing that your IaC creates.**

> **War story:** *Complete mode on a Friday.*
>
> - An engineer was told to "make the resource group match the template". They deployed again with `--mode Complete`.
> - The template did not include a Key Vault and a storage account. Another team had added them to the same resource group months earlier.
> - Both were deleted. The Key Vault could be recovered thanks to soft delete and purge protection. The storage account's blobs had to be restored.
>
> The team moved to Deployment Stacks, where removal is clear for each resource. They also stopped sharing resource groups between teams.

> **War story:** *AetherCorp's audit, month 7.* The auditor asked Sandeep's team to show how a firewall rule reached production. Ritu opened the pull request. Everything was linked there:
>
> - the requested change;
> - the Checkov results;
> - the plan output, posted as a comment;
> - two approvals from CODEOWNERS;
> - the environment approval by the layer owner;
> - the apply log from the pipeline identity.
>
> The auditor then asked, "And what if someone does it in the portal?" There had been one portal change that month, during a Sev-2. Kiran showed the nightly drift work item for it, and the follow-up PR that added it to code the next morning. The finding was closed in the meeting.

## Interview corner

"I'd take Terraform," says a candidate. "It's the standard."

"And when would you not take it?" asks the interviewer. That is the real question, so practise the reason and not only the name.

**Q1. What is the difference between declarative and idempotent?**
Declarative means you describe the end result, not the steps. Idempotent means that the same input, applied again, changes nothing more. Bicep and Terraform are declarative and *try* to be idempotent. But a template is not if it uses `utcNow()` in a name or a random value that is not saved. See [Interview bank · Tier 1](#az-interview-tier1).

**Q2. Bicep has no state file. How does it know what to change, and what can it not do without state?**
ARM is the state. Bicep turns into an ARM template, and ARM compares it with the live resources (what-if shows the prediction). Without state, an incremental deployment cannot notice that you *removed* a resource from the template.

**Deployment Stacks** fix this by tracking the set of managed resources. `actionOnUnmanage` detaches or deletes, and deny settings block changes made outside.

**Q3. Two engineers corrupted a Terraform state file. How do you recover, and how do you stop it happening again?**
**Recover:**

1. Use **blob versioning** to restore the last good version.
2. Use `import` blocks and run plan again and again until the plan is empty.

**Prevent:**

- split state by layer and environment;
- allow only one run at a time for each state in the pipeline (`concurrency`);
- allow apply only from the pipeline identity;
- require two people for `force-unlock`.

More scenarios in [Interview bank · Tier 2](#az-interview-tier2).

**Q4. How do you remove secrets from your deployment pipelines?**
Use **workload identity federation**.

- A federated identity credential sits on a user-assigned managed identity or app registration.
- It trusts the CI provider's OIDC issuer for one specific subject, such as one repo's `prod` environment.
- The pipeline swaps its short-lived OIDC token for an Entra access token.

Also use separate plan and apply identities, roles with the fewest rights needed, and environment approvals before the apply identity.

**Q5. A company wants to replace Azure Blueprints. What do you recommend, and by when?**
I recommend **Template Specs** for versioned files and **Deployment Stacks** for assignment, lifecycle and locks. Stacks are preferred. The dates:

- since 2026-10-31, no new assignments (read-only);
- from 2026-12-31, assignments cannot be edited;
- on 2027-01-31, the API is switched off and the remaining blueprint locks are removed.

Plan the migration so that protection does not disappear without anyone noticing. Practice scenarios are in [Interview bank · Tier 3](#az-interview-tier3).

## Check your understanding

1. You remove a Storage account from a Bicep template and deploy again as normal. What happens to the account?

<details><summary>Answer</summary>

Nothing. Incremental mode leaves resources alone if they are not declared. Use a Deployment Stack with `actionOnUnmanage` to delete or detach it.

</details>

2. Someone added a WAF exclusion in the portal. The next pipeline run removed it. Was the pipeline wrong?

<details><summary>Answer</summary>

No. The code did not contain the exclusion, so the pipeline made Azure match the code. The missing step was adding the hotfix to the code with a PR.

</details>

3. After tidying the code, a `terraform plan` shows resources destroyed and created again, although nothing should change in Azure. What do you add?

<details><summary>Answer</summary>

`moved` blocks from the old resource addresses to the new ones. Then plan again until it shows no changes.

</details>

4. Two teams wait on one Terraform lock. Which fix is better: a longer `-lock-timeout`, or splitting the state?

<details><summary>Answer</summary>

Split the state by layer and environment. A longer timeout only makes the queue longer. A mistake can still damage just as much.

</details>

5. A GitHub job on a feature branch tries to use the `prod` apply identity. Why does Entra refuse it?

<details><summary>Answer</summary>

The federated credential trusts only the subject for the `prod` environment. A feature-branch job without that environment shows a different subject, so no credential matches.

</details>

6. Why is the Terraform state storage account treated like a secret store?

<details><summary>Answer</summary>

State can hold secrets in plain text, and it lists every resource that the platform owns. So it needs private access, Entra-only sign-in, versioning, soft delete and strict RBAC.

</details>

## Key takeaways

- **Everything ends at ARM.** Bicep turns into it, Terraform calls it through providers, and the portal is just another client.
- **Bicep is stateless** and gets new features on day one. **Deployment Stacks** add lifecycle and deny settings. With Template Specs, they replace Blueprints.
- **Terraform** gives you plan files, state and many providers. **AzureRM 5.x** is the current major version (it does not register resource providers automatically). **AzAPI 2.x** fills gaps.
- **Azure Verified Modules** work with both tools and are the base of both ALZ accelerators. **ALZ-Bicep Classic archives on 2027-02-16.**
- **Small states limit the damage**: one state or stack for each layer and environment, one owner, one pipeline.
- **Protect the state store** like a secret store. Turn on versioning and soft delete before you need them.
- **No secrets in pipelines**: workload identity federation, separate plan and apply identities, environment approvals.
- **Drift needs a decision**: check every night, then add it to code or undo it with a PR within a day.
- **Test infrastructure** with linters, PSRule, Checkov and `terraform test`. Treat IaC written by an agent exactly like IaC written by a person.
- [Enterprise Architecture governance](#ea-governance) explains *why* platforms are governed, and [FinOps](#ea-finops) covers the cost side. This chapter explains *how*.

Previous: [Chapter 5 · Global and regional load balancing](#az-load-balancing). Next: [Chapter 7 · Availability zones, BCDR and composite SLAs](#az-bcdr). Policy and Deployment Stacks as governance are in [Chapter 2](#az-governance-policy), and the landing-zone accelerators in [Chapter 1](#az-hierarchy-alz).

> 🔗 **Workload deep dive:** for IaC examples at app level, see two pages. In Services, see [Infrastructure as code from day one](#services-monolith/h-infrastructure-as-code-from-day-one). In Messaging, see [Topology as code: Bicep for the namespace, entities, rules and roles](#messaging-service-bus/h-2-topology-as-code-bicep-for-the-namespace-entities-rules-and-roles).

## Sources

- Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Bicep user-defined types: https://learn.microsoft.com/azure/azure-resource-manager/bicep/user-defined-data-types
- Bicep releases: https://github.com/Azure/bicep/releases
- Deployment Stacks: https://learn.microsoft.com/en-us/azure/azure-resource-manager/bicep/deployment-stacks
- Deployment Stacks GA announcement: https://techcommunity.microsoft.com/blog/azuregovernanceandmanagementblog/arm-deployment-stacks-now-ga/4145469
- ARM what-if: https://learn.microsoft.com/azure/azure-resource-manager/templates/deploy-what-if
- Azure Blueprints retirement FAQ: https://learn.microsoft.com/en-us/azure/governance/blueprints/blueprint-retirement-faq
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
- AzureRM 5.0 GA: https://www.hashicorp.com/blog/terraform-azurerm-provider-50-now-generally-available
- AzAPI 2.0 announcement: https://techcommunity.microsoft.com/blog/azuretoolsblog/announcing-azapi-2-0/4275733
- Terraform azurerm backend: https://developer.hashicorp.com/terraform/language/backend/azurerm
- Terraform tests: https://developer.hashicorp.com/terraform/language/tests
- Azure Verified Modules: https://azure.github.io/Azure-Verified-Modules/
- Azure Landing Zones accelerator: https://azure.github.io/Azure-Landing-Zones/accelerator
- ALZ-Bicep (Classic) repository: https://github.com/Azure/ALZ-Bicep
- Workload identity federation: https://learn.microsoft.com/entra/workload-id/workload-identity-federation
- GitHub Actions OIDC with Azure: https://learn.microsoft.com/azure/developer/github/connect-from-azure
- Azure Pipelines workload identity service connections: https://learn.microsoft.com/azure/devops/pipelines/library/connect-to-azure
- PSRule for Azure: https://azure.github.io/PSRule.Rules.Azure/
- Checkov: https://www.checkov.io/
- Cloud Adoption Framework, platform automation and DevOps: https://learn.microsoft.com/azure/cloud-adoption-framework/ready/landing-zone/design-area/platform-automation-devops
- Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
