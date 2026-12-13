---
title: Chapter 6 · Bicep vs Terraform and platform automation
track: Azure Infrastructure
date: 2026-12-02
summary: How ARM, Bicep and Terraform really work, how to choose between them, and how to run a landing zone as code with modules, environments, drift detection, testing and secretless CI/CD through workload identity federation, with the same spoke module written in both languages.
---

## In short

Every Azure tool, from the portal to Bicep to Terraform, ends in the same place: a **REST call to Azure Resource Manager (ARM)**. The differences are in what happens before that call.

- **Bicep** is a friendly language that compiles to ARM JSON. It has **no state file**: ARM itself is the record of what exists. It gets new Azure features on day zero, and **Deployment Stacks** give it lifecycle management and deny settings.
- **Terraform** keeps its own **state file**, computes a **plan** by comparing desired config, state and reality, then applies it. It covers Azure through the **AzureRM** provider (now **5.x**, GA since 2026-07-28) and the **AzAPI** provider (2.x), and it covers everything else too: GitHub, Entra ID, monitoring tools, other clouds.

Both are **declarative** and both aim to be **idempotent**: run them twice, get the same result. Neither is safe without the platform around it:

- modules with owners;
- one state or stack per layer and environment;
- static analysis and tests;
- drift detection;
- pipelines that authenticate with **workload identity federation (OIDC)** instead of stored secrets;
- human approvals in front of production.

This chapter takes AetherCorp from portal click-ops, a corrupted state file and secrets in pipeline variables to a platform where every change is a pull request.

> 🔗 **Workload deep dive:** the Services track shows IaC from a single app team's point of view in [Infrastructure as code: the recipe, not the meal](#services-deployments/h-infrastructure-as-code-the-recipe-not-the-meal) and [CI/CD: the conveyor belt](#services-deployments/h-ci-cd-the-conveyor-belt). This chapter is the platform view: layers, state, identities and the guardrails around them. The *why* behind treating the platform as a governed product is in [Enterprise Architecture governance](#ea-governance).

## The outage or audit blocker

### Month 5: three bad days in one fortnight

By month 5, AetherCorp has most of the pieces: management groups and policy (Chapters 1 and 2), a hub with Azure Firewall and Private DNS (Chapters 3 and 4), and Front Door with a single WAF (Chapter 5). Ishwar Batra, the cloud platform lead, built most of it in Terraform. Some of it, under pressure, he and others built in the portal. Then three things go wrong in two weeks.

**Day 1: the hotfix that un-fixed itself.** During the Chapter 5 EDI incident, someone added a WAF exclusion **in the portal** to unblock the partner. It worked. Nine days later, Ishwar's pipeline ran a routine change to the same WAF policy. Terraform saw the exclusion as drift, removed it, and the EDI partner's uploads started failing again at 4 p.m. on a Thursday. At 16:04 the partner's operations lead is on the phone to the service desk: "You told us this was fixed. Our files are bouncing again." The engineer who added the exclusion is on leave, and the chat thread that explains it is 900 messages up. Nobody had written the exclusion down anywhere except in a chat thread.

**Day 6: two applies, one state.** Madhuri Sule's pipeline was applying a firewall rule change to the **connectivity** state when the hosted agent lost network for a few seconds. The pipeline retried, but the run hung. Meanwhile an engineer on the network team, unblocking an urgent ExpressRoute change from a laptop, saw "state blob is locked", assumed the lock was stale, ran `terraform force-unlock`, and applied. Both runs wrote the state file. The next `terraform plan` proposed to **destroy and recreate 41 resources**, including the hub firewall policy. Nobody pressed apply, but the hub was effectively frozen for two days while Madhuri and Ishwar rebuilt the state by hand.

**Day 11: the secret that expired on a Friday.** The pipelines authenticated to Azure with a **service principal client secret** stored in an Azure DevOps variable group, copied into GitHub repository secrets in six repos, and pasted into one engineer's local `.env` file. It expired at 6 p.m. on a Friday. Every deployment failed. While rotating it, Akhil Dhar, the security architect, found the old secret printed in plain text in a debug log from a pipeline run three months earlier.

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

*Month 5: changes from three directions, one shared state with no discipline around its lock, and one long-lived secret everywhere.*

Jitendra Kaul, the CIO, has an external audit in month 7. The auditor's first question is already in his inbox: "Show me how a change to production network configuration is requested, reviewed, approved and recorded." Right now the honest answer is "it depends who did it".

You're asked for a design that makes the honest answer "always the same way".

> **Aha!** None of the three incidents is about Bicep vs Terraform. A portal hotfix overwrites itself in either tool. Two people can corrupt a Bicep rollout just as easily by deploying the same template with different parameters. A client secret leaks the same way whatever tool consumes it. **The tool is the smallest decision in this chapter.** The operating model around it is the big one.

> **Mini-challenge:** suppose the WAF policy had been deployed with Bicep instead of Terraform. The portal exclusion is added, and nine days later a routine Bicep deployment of the same WAF policy runs. Does the exclusion survive?

<details><summary>Answer</summary>

No. An incremental deployment leaves *other resources* alone, but for each resource it does declare, ARM sends a `PUT` with the properties in the template. The exclusion lives inside the WAF policy's properties, so the template's version (without the exclusion) replaces it. Same outcome, different tool. Only a process (codify or revert the hotfix by PR) fixes it.

</details>

## How Azure does it under the hood

### Imperative, declarative and idempotent

Three words that interviewers love and people mix up:

- **Imperative** means you give **directions**: "turn left, go 200 metres, turn right". Scripts with `az vm create` and `az network vnet subnet update` are imperative. Run them twice and the second run often fails ("already exists") or does something different.
- **Declarative** means you give an **address**: "be at 10 Park Row". Bicep, ARM JSON and Terraform are declarative. You describe the end state, and the engine works out the steps.
- **Idempotent** means doing it again changes nothing. Pressing the lift button five times still brings one lift. A good declarative deployment is idempotent: if nothing in the code changed and nobody touched the resources, the second run is a no-op.

Declarative is not automatically idempotent. A Bicep file that uses `utcNow()` in a resource name, or a Terraform config that generates a random suffix without storing it, will change something every run. Idempotency is a property you design for.

**A worked example: create a subnet twice.**

| Approach | First run | Second run, nothing changed |
|---|---|---|
| `az network vnet subnet create` in a script | Creates `snet-app` | Fails or quietly updates, depending on the command; the script needs `if exists` checks |
| Bicep, `snet-app` in the VNet's `subnets` array | Creates it | What-if shows no change; ARM's `PUT` is a no-op |
| Terraform, `azurerm_subnet.app` | Plan: 1 to add | Plan: no changes |

> **Boundary check:** idempotent doesn't mean harmless. A declarative tool will happily, and repeatedly, converge on a wrong desired state, and some property changes can only be made by deleting and recreating the resource. Read every plan for replacements, not just the count of changes.

**Edge cases and exceptions:**

- **Server-side defaults look like changes.** A provider that fills in a default your code doesn't declare can show a difference on every run. Declare the value explicitly, or the nightly drift report fills with noise.
- **Order inside lists matters to some engines.** Reordering two rules in an array can plan as "change both" even though the meaning is identical. Keep lists sorted, or key them by name.

### ARM: the one front door to the control plane

Every write to Azure goes through ARM, at `management.azure.com`. ARM authenticates you with Entra ID, checks RBAC, evaluates **Azure Policy** (the `deny`, `modify`, `append` and other effects from Chapter 2), and then hands the request to the **resource provider**, such as `Microsoft.Network`. The portal, the `az` CLI, PowerShell, Bicep and Terraform are all clients of the same API.

**In plain English:** however you change Azure, the request ends up at the same desk. Your tool only decides how the request is written.

**The everyday analogy:** one passport office, many ways to apply: online, by post, at a counter. The rules, checks and the record kept are the same whichever way you apply. A faster form doesn't get you a different passport.

A **deployment** is itself an ARM resource. When you submit a template, ARM:

1. validates the template and parameters;
2. works out the dependency graph between resources;
3. calls each resource provider with PUTs in the right order, in parallel where it can;
4. records the deployment, its inputs and outputs in the **deployment history** at that scope.

ARM deployments run in **incremental mode** by default: resources in the template are created or updated, and resources *not* in the template are left alone. **Complete mode** deletes resources in the resource group that aren't in the template. It's powerful, rarely what you want, and Deployment Stacks are the modern replacement for "delete what I no longer declare".

**What-if** asks ARM to predict the changes without making them. It's the Bicep equivalent of `terraform plan`, with one important difference: it's computed by ARM from the live resources, not from a state file. It's very useful, and it can be noisy (properties the provider normalises show up as changes) and incomplete (values that are only known at deploy time can't be predicted). Read it; don't worship it.

> **Boundary check:** incremental mode protects resources you *didn't* declare, not the properties of the ones you did. Every declared resource is set to exactly what the template says, which is how portal hotfixes get erased.

**Edge cases and exceptions:**

- **Deployment names collide.** Two pipelines deploying with the same deployment name at the same scope overwrite each other's history entry and can interfere. Include the run ID in the deployment name.
- **Inline children are authoritative.** Declaring subnets inside a VNet, or rules inside an NSG, means the template owns the whole list. Anything added elsewhere is removed on the next deployment (more in the side-by-side section below).
- **Policy can change your request in flight.** A `modify` policy adds a tag after your template was written, so the deployed resource differs from the code. Expect it, and decide whether the code declares the same tag.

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

*Bicep is a compiler in front of ARM. ARM, Policy and the resource providers do the real work.*

### Bicep: a better pen for ARM

Think of Bicep as **a better pen**. The paper is still ARM. Where the analogy breaks: a pen doesn't check your spelling, and Bicep does: the compiler and linter catch type errors and deprecated API versions before ARM sees anything. Everything Bicep produces is ARM JSON, so anything ARM can deploy, Bicep can describe, usually on the day the resource provider ships it.

What makes Bicep a serious platform tool in 2026:

- **Modules**: any `.bicep` file can be a module, scoped to a resource group, subscription, management group or tenant. Cross-scope modules are how a spoke deployment also creates its peering on the hub side.
- **`.bicepparam` files**: typed parameter files with IntelliSense, one per environment, instead of JSON parameter files.
- **User-defined types**: GA since Bicep v0.21. You can declare `type subnetSpec = { ... }`, export it with `@export()`, import it elsewhere, and get compile-time checking of complex parameters.
- **Registries**: modules published to an Azure Container Registry (`br:` references) or consumed from the public registry (`br/public:`), versioned like packages.
- **Template specs**: versioned ARM templates stored as Azure resources, shareable through RBAC.
- **Deployment Stacks**: GA since May 2024. A stack is a deployment that **remembers the set of resources it manages**. It can:
  - apply **deny settings** (`denySettings.mode` of `none`, `denyDelete` or `denyWriteAndDelete`, with excluded principals and actions, optionally applied to child scopes);
  - **detach or delete** resources you remove from the template (`actionOnUnmanage`).
- **Extensibility**: the feature flag was removed in v0.36, so extensions for non-ARM targets are mainstream. `local-deploy` is still experimental.
- **Linter** built into the compiler, configurable in `bicepconfig.json`.

And the defining property: **Bicep is stateless**. There is no file to lose, lock or corrupt. ARM is the source of truth about what exists. The trade-off is that Bicep can't tell you "this resource used to be in my template and isn't any more" unless you use a Deployment Stack, which is exactly what stacks add.

> **Watch out!** **Azure Blueprints** is retiring in phases, with the API switched off on **2027-01-31**. Since 2026-10-31 you can't edit definitions or create new assignments, and from 2026-12-31 you can't edit assignments. Microsoft's replacement is **Template Specs** for artifacts and versioning plus **Deployment Stacks** for assignment, lifecycle and locks, with stacks the preferred option. If anything in your estate still depends on blueprint locks, those deny assignments disappear when the API goes. Chapter 2 covers the migration.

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

*A Deployment Stack tracks each resource it manages. Deny settings stop out-of-band edits; actionOnUnmanage decides what happens when you stop declaring something.*

**A worked example: the Day 1 hotfix under a stack.** ShipTrack's workload resources sit in `stack-shiptrack-prod` with `denyWriteAndDelete` and the apply identity excluded. During an incident, an engineer tries to add a WAF exclusion in the portal. ARM refuses with a deny-assignment error. The engineer raises an emergency PR instead; it's reviewed in 20 minutes (illustrative) and the pipeline applies it. The fix is now in code, so the next deployment keeps it.

> **Boundary check:** deny settings protect the control plane of the stack's resources. They don't stop data-plane actions (reading blobs, changing secret values), they have documented exceptions for some resource types and operations, and anyone listed as an excluded principal can still change everything. Keep that list to pipeline identities.

**Edge cases and exceptions:**

- **`actionOnUnmanage` set to delete is a loaded tool.** Remove a resource from the template by mistake, perhaps in a bad merge, and the next stack update deletes it. Review what-if for deletions as carefully as a Terraform destroy.
- **Policy remediation meets deny settings.** A `deployIfNotExists` remediation runs under the policy assignment's managed identity, which isn't the excluded pipeline identity. Check whether your deny settings block it, and exclude the remediation identity if they do.
- **Registry tags can be overwritten.** A module published as `1.4.0` to a container registry can be pushed again with the same tag. Lock tags (or use immutable tags) so `1.4.0` always means the same code.

### Terraform: a plan, a state and a lock

Think of Terraform as a **building contractor with a ledger**. You give it the drawings (your `.tf` files). It keeps a ledger (the **state file**) of what it has built and the IDs of every brick. Before any work, it walks the site (refresh), compares drawings, ledger and site, and writes a **plan**: "add 2, change 1, destroy 0". You approve the plan, and it builds exactly that.

Where the analogy breaks: a real contractor would notice if the ledger said "no house here" while a house stood on the site. Terraform trusts its ledger for identity. If state loses a resource, Terraform plans to create a second one, or fails because the name is taken.

Key mechanics:

- **Providers** translate Terraform resources into API calls.
  - **AzureRM** is the curated, hand-written provider. Version **5.0 went GA on 2026-07-28**, so 4.x is now the previous major. 5.x **no longer auto-registers resource providers** by default, adds opt-in **preflight validation during `plan`**, and removes deprecated resources. Pin your major version and read the upgrade guide before moving.
  - **AzAPI** (2.0 announced October 2024) is a thin layer over the ARM REST API. It can manage any resource type and API version, including previews, on the day they ship. Use it for gaps in AzureRM, not as a default.
- **State** maps each resource in your config to a real Azure resource ID, plus attributes. It is the only way Terraform knows that `azurerm_virtual_network.spoke` *is* `/subscriptions/.../vnet-shiptrack-prod`. State can contain **secrets in plain text** (generated passwords, connection strings), so the state store is a crown jewel.
- **The azurerm backend** stores state as a blob in an Azure Storage account and uses a **blob lease** as the lock. While one run holds the lease, others wait or fail. `terraform force-unlock` breaks the lease. It's a sharp tool: correct when the holder is definitely dead, catastrophic when it isn't.
- **Modules** are folders of `.tf` files with inputs and outputs, sourced from a registry, Git or a local path, and versioned.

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

*How AetherCorp's connectivity state got corrupted: the lock did its job until a human broke it while the holder was still alive.*

The recovery was possible only because the storage account had **blob versioning** and **soft delete** turned on. Madhuri restored the pre-incident state version, then used `terraform import` blocks for the resources the laptop run had created, then ran plan until it showed zero changes. Two days of careful work, and it could have been much worse.

**Why the plan proposed destroying 41 resources.** The pipeline wrote its stale copy of state last, so state no longer matched the ExpressRoute changes the laptop had made. Some resources now had attributes in state that differed from reality in ways the provider can only fix by **replacing** the resource (`-/+` in the plan). Others depended on those, so they were replaced too. A plan that suddenly wants to replace dozens of things is almost never a real change. It's a symptom of broken state.

> **Boundary check:** a plan is a prediction from state plus a refresh. It can't see a policy that will deny the change, a quota you're about to hit, or a dependency outside the state. "Plan clean, apply failed" is normal; "plan clean, apply succeeded, and production broke" happens when the change was valid but wrong.

**Edge cases and exceptions:**

- **Renaming in code is a replace.** Change `azurerm_virtual_network.spoke` to `.this` during a refactor and Terraform plans a destroy and a create. Add a `moved` block, and the plan shows a move with no change to Azure.
- **Some attributes force replacement.** Changing a VNet's location or a resource's name can't be done in place. Put `prevent_destroy` on the few resources (hub VNet, firewall, state account) where a replace would be an outage.
- **A crashed run leaves a lock.** The lease is released when the run ends cleanly. After a hard crash, confirm the holder is truly dead (the pipeline run, the agent) before anyone breaks it, and get a second person to agree.

### State vs stateless, honestly compared

**The everyday analogy:** two ways to run a shop's stockroom. One manager keeps a ledger of every item and checks it against the shelves (Terraform). The other just counts the shelves every time (Bicep). The ledger can tell you what's *missing*; it can also be wrong, lost or stolen. Counting shelves can't be wrong about what's there, but it can't tell you what used to be.

| Question | Bicep (ARM is the state) | Terraform (state file) |
|---|---|---|
| What's the source of truth? | Live Azure, via ARM | State file plus live Azure, reconciled on refresh |
| Can I lose it? | No file to lose | Yes, so protect it with versioning, soft delete, RBAC and private access |
| Does it know what I deleted from code? | Only with a **Deployment Stack** | Yes: removing a resource from config plans a destroy |
| Preview of changes | **What-if**, computed by ARM | **Plan**, computed from state and refresh |
| Concurrent runs | ARM serialises per resource; overlapping deployments can still conflict | Blob lease lock per state file |
| Secrets in the record | Deployment history can show parameters unless marked `@secure()` | State can hold secrets in plain text |
| New Azure features | Day zero, from the resource provider's API | AzureRM when the provider adds them; AzAPI on day zero |
| Non-Azure resources | Limited (extensions) | Thousands of providers |

> **Boundary check:** "stateless" doesn't mean "no secrets in the record". Bicep's deployment history keeps parameter values that aren't marked `@secure()`, and outputs are visible to anyone who can read the deployment. Never output a secret from either tool.

### Azure Verified Modules

**Azure Verified Modules (AVM)** is Microsoft's single, supported module library for **both** Bicep and Terraform. Each module follows the same specification: consistent inputs, Well-Architected defaults, diagnostic settings, locks, role assignments and private endpoints as standard parameters, tests, and semantic versions. There are **resource modules** (one resource and its satellites), **pattern modules** (several resources wired together) and **utility modules**.

**The everyday analogy:** a car maker's approved parts catalogue. Every bolt has a part number, a spec and a test certificate, so designers stop machining their own. Where the analogy breaks: the catalogue gives you good parts, not a good car. AVM doesn't know your IP plan, your naming or your firewall.

AVM also underpins the landing-zone accelerators. The **Terraform ALZ accelerator** defaults to *AVM for Platform Landing Zone*, and the **Bicep accelerator** defaults to the AVM-based "Bicep AVM" version, both GA. The older **ALZ-Bicep (Classic)** was removed from the accelerator on 2026-02-16, and its repo archives on **2027-02-16**. If your platform was built from ALZ-Bicep Classic, plan the move now.

The rule AetherCorp adopts: **wrap, don't fork**. Platform modules call AVM modules and add AetherCorp's opinions (naming, tags, the route to the hub firewall). They never copy AVM source into the repo, so upgrades stay a version bump.

**Edge cases and exceptions:**

- **Major versions can change defaults.** An AVM upgrade can change a default (a diagnostic setting, a network access value) and your plan shows changes you didn't write. Read the release notes and the plan before merging a version bump.
- **Telemetry is on by default.** AVM modules include a telemetry setting that is enabled unless you turn it off. Decide once, at the wrapper level, whether you want it.

> **Mini-challenge:** Ishwar refactors the spoke module: `azurerm_subnet.app` and `azurerm_subnet.pe` become one `azurerm_subnet.this` with `for_each`. The plan for ShipTrack prod says "2 to add, 2 to destroy". Should he apply it, and what's the fix?

<details><summary>Answer</summary>

No. Destroying a subnet with a scale set and private endpoints in it either fails or, worse, takes the workload down. Nothing about the subnets changed; only their addresses in code did. Add `moved` blocks from `azurerm_subnet.app` to `azurerm_subnet.this["snet-app"]` and from `.pe` to `["snet-pe"]`, re-plan, and expect "0 to add, 0 to change, 0 to destroy".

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

*Five families of concerns. The engine is one branch out of five.*

## Boundaries and the Well-Architected lens

### When to use Bicep

- The estate is **Azure only**, and the team thinks in Azure resource types. *(Operational Excellence.)*
- You need **day-zero** support for new resource types and API versions without waiting for a provider release. *(Operational Excellence.)*
- You want **no state to protect**, with lifecycle and deny protection from **Deployment Stacks**. *(Security, Reliability.)*
- App teams deploy their own workload resources inside a landing zone and should get a gentle learning curve. *(Operational Excellence.)*
- You're replacing **Blueprints**: Template Specs plus Deployment Stacks is the Microsoft-recommended path. *(Security.)*

### When to use Terraform

- You manage **more than Azure** from one workflow: GitHub repos and teams, Entra groups, DNS at another provider, monitoring tools, another cloud. *(Operational Excellence.)*
- The team already has deep **Terraform skills** and a module ecosystem. *(Operational Excellence.)*
- You want a **plan file** that's exactly what will be applied, reviewed and approved as an artifact. *(Security, Operational Excellence.)*
- You need first-class **refactoring tools** (`moved` and `import` blocks) across a large estate. *(Operational Excellence.)*

### When NOT to

- **Don't mix both tools in one layer.** If Terraform owns the hub VNet, Bicep must not touch it, and vice versa. Two engines fighting over one resource is drift by design.
- **Don't use complete mode** to clean up resource groups. Use a Deployment Stack, where deletion is explicit and reviewable.
- **Don't use AzAPI for everything** "because it's always current". You lose AzureRM's validation, defaults and documentation. Use it surgically.
- **Don't use IaC for data-plane content** that changes hourly (Key Vault secret values, blob contents, SQL rows). That's application or runbook territory.
- **Don't migrate a working Terraform estate to Bicep (or the reverse) for fashion.** Migrations cost months and fix nothing that the operating model wouldn't fix.
- **Don't make Terraform state one giant file** for the whole platform. A single state is a single blast radius and a single lock that everyone queues on.

### Layers, state and environments

**In plain English:** split the platform into pieces that change at different speeds and belong to different people, and give each piece its own record and its own lock.

**The everyday analogy:** a ship's watertight compartments. A breach floods one compartment, not the whole hull. One giant state file is a ship with no bulkheads.

The fix for the Day 6 incident isn't a better lock. It's **smaller locks**. AetherCorp splits the platform into **layers**, each with its own state file (or stack) per environment, its own pipeline, its own owner and its own identity:

| Layer | Contains | Owner | Change rate |
|---|---|---|---|
| **0 · Bootstrap** | State storage, pipeline identities, federated credentials | Ishwar Batra | Rare, break-glass |
| **1 · Governance** | Management groups, policy definitions and assignments, custom roles | Ishwar Batra with Akhil Dhar | Weekly |
| **2 · Connectivity** | Hub VNets, Azure Firewall policy, DNS Private Resolver, Private DNS zones, ExpressRoute | Madhuri Sule | Several times a week |
| **3 · Management** | Log Analytics, automation, backup policy (Chapter 9) | Payal Bakshi | Weekly |
| **4 · Subscription vending** | New landing-zone subscriptions, spoke VNets, peering, budgets | Ishwar Batra | On request |
| **5 · Workloads** | App Service, AKS, SQL inside each landing zone | Each app team | Daily |

Layers 0 to 4 are **Terraform** with AVM (Ishwar's team already knows it, and they also manage GitHub teams and Entra groups from the same code). Layer 5 is **Bicep with Deployment Stacks** for most app teams, because they live inside one Azure subscription, want day-zero features and shouldn't have to look after state. A few teams that were already strong in Terraform keep it. The boundary is the **spoke VNet**: platform owns it and publishes its subnet IDs as outputs; workloads consume them and never modify the VNet.

**A worked example: Day 6, replayed.** With the new layout, Madhuri's firewall change runs against `20-connectivity/uks-firewall` and the urgent ExpressRoute change against `20-connectivity/uks-hybrid`, the two halves of the old connectivity state. Different files, different leases: neither waits for the other, and nobody is tempted to break a lock. If one run did hang, the blast radius would be one half of one layer in one region.

> **Boundary check:** smaller states trade one big problem for many small dependencies. A spoke needs the hub's firewall IP; the vending layer needs the governance layer's management groups. Pass values through published outputs, not by reaching into each other's state, and accept that a change to an output is a change to every consumer.

**Edge cases and exceptions:**

- **Reading another layer's state reads all of it.** Terraform's remote state data source returns the whole state, secrets included. Publish the few values consumers need (to a Key Vault, App Configuration or a small outputs file) or look resources up with data sources.
- **The bootstrap layer has no home for its own state** until it creates one. Create the state storage with local state once, then migrate that state into the account it just built, and lock the layer down to break-glass use.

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

*One layer, one owner, one pipeline. One state file or stack per layer per environment. Identities split by plan and apply.*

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

Environments are **parameter files**, not copies of code. If `prod` needs different code from `dev`, that's a feature flag in a module input, not a fork. The same module version moves from dev to prod; only its inputs differ.

### Drift: detect, prevent, decide

Drift is any difference between what the code says and what exists. It arrives from four directions: portal hotfixes, other automation (including Azure Policy `modify` and `deployIfNotExists`), the platform itself (defaults added by a resource provider), and incidents.

**The everyday analogy:** a recipe card and the dish. The chef adds a pinch of salt during service because a customer asked. Either the card gets updated tomorrow, or the next cook makes it the old way and the customer complains again.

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

*Every drift has three possible endings, and all three are decisions made by a person, in a pull request.*

The controls AetherCorp puts in place:

- **Detect.** A nightly pipeline runs `terraform plan -detailed-exitcode` for every layer and environment (exit code 2 means changes) and `what-if` for every Bicep workload. Any non-empty result opens a work item for the layer owner.
- **Prevent.** In production, humans get **Reader** by default, with time-bound elevation through Privileged Identity Management for incidents. Workload stacks use `denyWriteAndDelete` with the pipeline identity excluded. An Activity Log alert fires on write operations by user principals in production subscriptions.
- **Decide.** Every incident hotfix gets a follow-up PR within one working day: either codify it or revert it. The Day 1 WAF exclusion would have been codified the next morning.
- **Live with policy.** Azure Policy `modify` (for example, adding a `costCentre` tag) creates permanent "drift" from Terraform's view. Either declare the tag in code too, or add a documented `ignore_changes` for that attribute. Never let the nightly drift report become noise that people stop reading.

**Edge cases and exceptions:**

- **`ignore_changes` is a blindfold.** Ignoring a whole block (all tags, all rules) to silence one policy-added value also hides real tampering. Ignore the narrowest attribute that's actually expected, with a comment saying why.
- **Drift on a Friday night.** A Sev-1 hotfix at 23:00 is still drift. The codify-or-revert rule only works if the on-call engineer can open the PR from their phone; make the template easy to find.
- **Deleted by hand.** If someone deletes a resource in the portal, Terraform plans to recreate it and Bicep recreates it on the next deployment. Recreation may be exactly wrong (a decommissioned VM) or exactly right; the nightly report must say "missing", not just "changes".

### Testing: a pyramid for infrastructure

**In plain English:** check infrastructure code the way you check application code: cheap, fast checks on every change, and slower real deployments less often.

**The everyday analogy:** getting a car road-ready. Spell-check the manual (lint), run the inspection checklist (static analysis), test the components on a bench (plan-level tests), and only then take it for a drive on a test track (integration). Most faults are caught cheaply, long before the road.

| Level | Tool examples | Catches | Runs |
|---|---|---|---|
| Format and lint | `bicep lint`, `terraform fmt`, `terraform validate`, TFLint | Syntax, unused params, deprecated API versions | Every commit, seconds |
| Static analysis | **PSRule for Azure** (Bicep and ARM), **Checkov** (Terraform and Bicep) | Public network access, missing TLS minimums, no diagnostics, Well-Architected rules | Every PR, seconds to a minute |
| Plan-level unit tests | **`terraform test`** with `command = plan` and mock providers; Bicep what-if assertions | Module logic: "subnets have no default outbound access", "CIDR inside allowed range" | Every PR, a minute |
| Policy compliance | What-if or plan reviewed against Azure Policy, or a policy-as-code test harness | "Would this be denied in prod?" | Every PR |
| Integration | Deploy to an ephemeral sandbox subscription, run smoke checks, destroy | Real provider behaviour, RBAC, ordering | Nightly or on module release |

Tool features move quickly. `terraform test`, its mocking support, PSRule's rule baselines and Checkov's Bicep coverage have all changed in recent releases, so check the current docs for exact syntax and coverage before you standardise.

> **Boundary check:** a plan-level test with mock providers proves your module's logic, not Azure's behaviour. It can't see a policy denial, a quota, a name already taken, or a value only known after apply. That's what the nightly integration run in a sandbox subscription is for.

> **Try this yourself:** Take any Bicep file that creates a Storage account with default settings and run PSRule for Azure against it. Count the findings. Then fix them one by one (`publicNetworkAccess`, `minimumTlsVersion`, `allowBlobPublicAccess`, soft delete) and watch Bhuvan Kini's week-1 storage account become impossible to recreate by accident.

### Secretless CI/CD with workload identity federation

**In plain English:** instead of giving the pipeline a password, Azure trusts GitHub or Azure DevOps to vouch for which job is asking, one short-lived token at a time.

The Day 11 fix is to stop having a secret at all. **Workload identity federation** lets a pipeline prove who it is with a short-lived **OIDC token** issued by GitHub or Azure DevOps. Entra ID trusts that issuer for a specific **subject** (for example, "this repo, this environment") through a **federated identity credential** on an app registration or a **user-assigned managed identity**. No secret is stored anywhere, and there's nothing to expire, rotate or leak.

**The everyday analogy:** a day visitor's badge. Reception checks who you are each morning and prints a badge that stops working at 6 p.m. Compare a master key copied six times and lent out, which is what the Day 11 client secret was. Where the analogy breaks: the badge is only as good as reception's rule. A badge rule that says "anyone from this company" lets in more people than you meant.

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

*No stored secret. The trust is "this issuer, this subject", and the token lives for minutes to an hour.*

The design rules:

- **One identity per layer per environment, split by duty.** A **plan** identity has Reader on the scope plus data access to read state. An **apply** identity has the write role it needs (often a custom role narrower than Contributor) and is only usable from the protected environment.
- **Bind the federated credential to the environment, not the branch**, so the subject only matches jobs that passed the environment's approval rules. A subject like `repo:org/platform-lz:environment:prod` can't be satisfied by a feature-branch job.
- **Managed identities as federated credentials are GA** (May 2025), including cross-tenant use without secrets. Flexible federated credentials (wildcard claim matching) are still in **preview** per the Learn page (updated September 2026), so keep production trust on exact-match subjects.
- **Azure DevOps** supports workload identity federation on **service connections**. Convert existing secret-based connections and delete the secrets.
- **Never print tokens**, and keep `ARM_*` environment variables out of debug logs.

> **Boundary check:** federation removes stored secrets, not privilege. Anyone who can run a job in the `prod` environment can get the apply identity's token. Protect that environment with required reviewers, branch rules and CODEOWNERS on the workflow files themselves.

**Edge cases and exceptions:**

- **The subject string has to match exactly.** Reusable workflows, customised subject claims and Azure DevOps service connections all produce different subject formats. When Entra says no matching federated credential was found, compare the token's real subject with the one you registered; it's nearly always a typo or a format change.
- **Pull requests from forks get no OIDC token for your environments.** That's a feature. Run untrusted PRs through checks that need no Azure access.
- **Identities have a cap on federated credentials.** Each identity supports a limited number (check the current limit). One identity per layer, environment and duty keeps you well clear of it.

> 🔗 **Workload deep dive:** [Step 2: no secrets in pipelines or Kubernetes either](#services-security/h-step-2-no-secrets-in-pipelines-or-kubernetes-either) in the Services track covers the application side of the same principle. The identity model itself is covered in the [Security and Identity track](#sec-story).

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

*Every production change passes two human gates: code review on the PR and an environment approval on the exact plan.*

For production, the plan that the approver reviewed is the plan that's applied. In Terraform, save the plan file as a pipeline artifact and apply that file. If the state changed between plan and apply, Terraform refuses the stale plan, which is exactly what you want. In Bicep, run what-if in the approval stage and deploy the same compiled template and parameters.

**The everyday analogy:** a bank vault with two keys held by two people. Code review is the first key, environment approval of the exact plan is the second, and neither alone opens the door.

> **Boundary check:** approvals catch what reviewers read. A 900-line plan approved in 40 seconds is a rubber stamp. Keep changes small, post a summary of replacements and deletions at the top of the plan comment, and require a second approver for any destroy in production.

**Edge cases and exceptions:**

- **The plan file holds secrets.** A saved Terraform plan can contain sensitive values in plain text. Keep plan artifacts short-lived, restricted to the pipeline, and never attach them to a PR.
- **A plan approved on Monday applied on Wednesday** will be refused if the state changed in between. That's correct; re-plan and re-approve rather than forcing it.

> **Mini-challenge:** at 10:00 the approver reviews a plan for the connectivity layer. At 10:30 an emergency hotfix goes through the same state. At 11:00 the approver clicks approve on the original run. What happens?

<details><summary>Answer</summary>

The apply fails safely. Terraform sees that the saved plan was made against an older state version and refuses it as stale. The pipeline must re-plan against the new state, and the approver approves the new plan, which now includes (or conflicts with) the hotfix. This is exactly why the pipeline applies the saved plan file rather than running a fresh plan at apply time.

</details>

> 🔗 **Workload deep dive:** when an AI coding agent writes the IaC, the same gates apply, plus a few more. The Agentic SDLC track covers it in [Part 1 · Infrastructure as code an agent can write but never apply](#agentic-deploy-sre/h-part-1-infrastructure-as-code-an-agent-can-write-but-never-apply), [What good agent-generated Bicep looks like](#agentic-deploy-sre/h-2-what-good-agent-generated-bicep-looks-like) and [The what-if step in CI](#agentic-deploy-sre/h-3-the-what-if-step-in-ci).

### Hard boundaries, quotas and limits

Check current limits for all of these.

- **ARM template limits** cap parameters, variables, resources, outputs and the compiled template size. Large Bicep files that loop over hundreds of resources can hit them; split into modules.
- **Deployment history** per scope is capped, and ARM automatically deletes old entries as you approach the limit. Don't rely on deployment history as your audit log; your pipeline runs and Git history are the audit trail.
- **ARM throttling** applies per subscription and per principal. A Terraform refresh over thousands of resources in one state can trip it; another reason for small states.
- **What-if** can't predict values that depend on runtime functions or on resources that don't exist yet, and it reports some provider-normalised properties as changes.
- **Deployment Stacks** have documented limitations on certain resource types and scopes, and deny settings don't apply to every operation. Check the current list before promising "nobody can change this" to an auditor.
- **Terraform state** contains secrets in plain text; the storage account must have private access, Entra-only auth (no shared keys), versioning, soft delete and tight RBAC.
- **AzureRM 5.x** doesn't register resource providers for you. Register what each subscription needs in the vending layer, or the first deployment to a new subscription fails.
- **Policy and IaC interplay**: `deny` policies fail deployments at ARM (good, that's the point); `modify` and `deployIfNotExists` create drift that the IaC tool will try to undo unless you design for it.

### The Well-Architected lens

| Pillar | IaC decision |
|---|---|
| **Security** | OIDC federation instead of secrets; split plan and apply identities; state storage locked down; deny settings in production |
| **Reliability** | Small states and stacks per layer; versioned and soft-deleted state; tested modules; reviewed plans |
| **Operational Excellence** | One tool per layer; AVM modules wrapped, not forked; drift detection with an owner; every change through a PR |
| **Cost Optimisation** | Ephemeral test environments destroyed automatically; tags and budgets enforced in the vending module |
| **Performance Efficiency** | Parallel pipelines per layer; small plans that refresh quickly |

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

*The axes that matter most for choosing: how many providers you need, and how soon you need new Azure features. Neither axis measures discipline, which matters more than both.*

## AZ-305 decision matrix

AZ-305 tests the Azure-native options (ARM, Bicep, Template Specs, Deployment Stacks, Azure Policy) more than Terraform, but expects you to know when a third-party tool fits.

### Choosing the tool and the mechanism

| If the requirement says… | Choose… | Why the alternatives fail |
|---|---|---|
| Azure only, day-zero feature support, no state to manage | **Bicep** | Terraform AzureRM may lag new features; ARM JSON is harder to author |
| Manage Azure plus GitHub, Entra and another cloud from one workflow | **Terraform** | Bicep's reach outside Azure is limited |
| Need a resource or API version AzureRM doesn't support yet, inside Terraform | **AzAPI** for that resource only | Waiting blocks delivery; mixing Bicep into the same layer causes ownership conflicts |
| Share versioned templates across teams with RBAC, no registry | **Template Specs** | A Git URL has no Azure RBAC; Blueprints is retiring |
| Assign a set of resources with lifecycle and locks, replacing Blueprints | **Deployment Stacks** with deny settings | Blueprints API is off from 2027-01-31; resource locks alone don't track a set |
| Remove resources from Azure when they're removed from code, Bicep | **Deployment Stack** with `actionOnUnmanage` delete | Complete mode deletes anything not in the template, including other teams' resources |
| Preview changes before deploying Bicep | **What-if** | A deployment validation only checks syntax and policy, not the change set |
| Enforce rules on everything, including portal changes | **Azure Policy** | IaC scanning only sees code that goes through the pipeline |
| Pipelines must not store credentials | **Workload identity federation** to a managed identity or app registration | Client secrets and certificates expire and leak |
| Standardised, supported modules for both tools | **Azure Verified Modules** | Community modules vary; forks stop receiving fixes |
| New landing zone with Microsoft-recommended IaC | **ALZ accelerator** on **AVM** (Terraform or Bicep) | ALZ-Bicep Classic is deprecated and archives 2027-02-16 |

### Choosing the operating model

| If the requirement says… | Choose… | Why the alternatives fail |
|---|---|---|
| Auditor wants every production change reviewed and approved | PR review plus **environment approval** on the exact plan, apply by pipeline identity only | Approving a PR doesn't approve what the plan will do in prod |
| Two teams keep blocking each other's Terraform runs | **Split state** by layer and environment | A bigger lock timeout just makes the queue longer |
| Portal hotfixes keep getting overwritten | **Drift detection**, Reader-by-default in prod with PIM, and a codify-or-revert rule | Banning hotfixes during incidents doesn't survive the first Sev-1 |
| Prevent anyone except the pipeline from changing production resources | **Deployment Stack deny settings** with the pipeline excluded, plus RBAC | Resource locks block the pipeline too |

> **AZ-305 exam tip:** When a scenario mentions **Blueprints**, the modern answer is **Template Specs plus Deployment Stacks** (stacks preferred). When it mentions "secrets in pipelines" or "credential rotation", the answer is **managed identities** or **workload identity federation**. When it asks how to preview infrastructure changes for ARM or Bicep, the answer is **what-if**.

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

*The decision framework: reach first, skills second, lifecycle third. Every path ends at the same operating model.*

> **Mini-challenge:** A workload team using Bicep says: "We removed the old Redis cache from `main.bicep` three months ago, but it's still running and costing money." What happened, and what's the smallest change that stops it happening again?

<details><summary>Answer</summary>

ARM deployments are **incremental** by default, so removing a resource from the template doesn't delete it; Bicep has no state to notice the removal. The smallest durable fix is to deploy the workload as a **Deployment Stack** with `actionOnUnmanage` set to delete resources (after a careful first run so the stack adopts the current set). From then on, removing a resource from the template deletes it on the next stack update, visibly, through the pipeline. For the orphaned cache right now: confirm nothing uses it, then delete it through a PR-reviewed change. Chapter 8 covers finding orphans like this across the estate.

</details>

## Infrastructure as code

Everything below is **shape only: check the current API version**, the current AVM module versions and the current provider documentation. The goal is the same **spoke module** written twice, so you can compare the languages on identical requirements:

- a spoke VNet with typed subnet definitions;
- **no default outbound access** on any subnet (new VNets default to private subnets since 2026-03-31; make it explicit);
- an NSG per subnet;
- a route table sending `0.0.0.0/0` to the hub Azure Firewall;
- peering in **both** directions, with the hub side in a different subscription.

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

`env/prod.bicepparam`, one parameter file per environment. The addresses here are a simplified example range for this chapter (spokes in 10.40.0.0/14, firewall at 10.10.0.4); [Chapter 3](#az-hub-spoke)'s IP plan is the full design, so swap in its ranges when you build it for real:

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

Publishing it to the private registry, and consuming AVM instead of raw resources where it fits:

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

The layer that calls it, with the backend and both providers authenticated by OIDC:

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
| Removing a subnet from code | Incremental mode leaves it unless the VNet's subnet array is authoritative; use a stack for other resources | Plan shows a destroy |
| Preview | `what-if` | `plan` |
| Protecting from out-of-band edits | Deployment Stack deny settings | RBAC, policy and drift detection |

One subtle row deserves a word. In Bicep, subnets declared **inside** the VNet's `subnets` array are authoritative for that VNet: a redeploy without a subnet will try to remove it (and fail if something is still attached). Subnets declared as **separate child resources** are not. Pick one style per VNet and stick to it, or you'll get subnet flapping between two deployments.

**Edge cases and exceptions:**

- **Renaming a subnet in the parameter file** is a delete and a create in both tools, and the delete fails while anything is attached. Treat subnet names as permanent; add new subnets instead.
- **Keyed by name, not by position.** The Terraform module keys subnets by name with `for_each`, so inserting one in the middle of the list changes nothing else. A list indexed by position (`count`) would shift every subnet after it.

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

PSRule for Azure on the Bicep workload, configured once per repo:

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

Three details carry most of the safety:

- `concurrency` stops two runs of the same state overlapping, which is what the Day 6 lock-break was working around;
- the plan and apply jobs use **different identities**, selected by **different environments**;
- the apply job applies **the saved plan file**, not a fresh plan.

> **Mini-challenge:** a developer suggests putting `environment: prod` on the plan job too, "so we only maintain one federated credential". What does that change?

<details><summary>Answer</summary>

The plan job would then get the **apply** identity's token, with write rights, on every pull request, and every PR plan would wait for the prod environment's reviewers. Reviewers would soon approve without reading, and PR code would run with write access to production. Keep two environments and two identities: `prod-plan` for read-only plans, `prod` for the reviewed apply.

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

> 🔗 **Workload deep dive:** the Agentic SDLC track's [ApexBank variant on Azure Pipelines](#agentic-deploy-sre/h-6-apexbank-s-variant-on-azure-pipelines) shows the same environment-approval pattern with an agent in the loop.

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

A **plan** identity with only Reader access can't take the blob lease to lock state. Either give it permission to write the lock (and accept that it can write state), or run plans with `-lock=false` only on a read-only identity and accept a small risk of planning against a changing state. AetherCorp gives the plan identity lease rights on the state container through a narrow custom role and relies on the apply stage to refuse stale plans. Check the current backend docs for the exact permissions the lock needs.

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
                 : Audit walkthrough rehearsed with Jitendra
```

*Six weeks from three incidents to an audit-ready answer. The order matters: secure the state and the secrets before adding features.*

### Guardrails checklist

- [ ] **One tool per layer**, one owner per layer, and a written boundary (the spoke VNet) between platform and workload code.
- [ ] **One Terraform state or Deployment Stack per layer per environment.** No platform-wide state file.
- [ ] **State storage**: private access, Entra-only auth with shared keys off, blob versioning, soft delete, and RBAC limited to pipeline identities and two break-glass admins.
- [ ] **No `force-unlock` without** confirming the lock holder is dead and a second person agreeing. Pipelines use `concurrency` (GitHub) or exclusive locks on environments (Azure DevOps).
- [ ] **No stored secrets in CI/CD.** Workload identity federation for every pipeline, separate **plan** and **apply** identities, federated credentials bound to environments.
- [ ] **Production applies only from the pipeline**, of the **reviewed plan**, after an **environment approval**.
- [ ] **Static analysis** (PSRule for Azure, Checkov) and **module tests** (`terraform test`, what-if checks) run on every PR.
- [ ] **AVM wrapped, not forked**, with module versions pinned and upgraded deliberately.
- [ ] **Provider versions pinned** to a major (`~> 5.0` for AzureRM). Resource providers registered in the vending layer because AzureRM 5.x doesn't auto-register them.
- [ ] **Nightly drift detection** for every layer and workload, with an owner and a codify-or-revert rule for hotfixes within one working day.
- [ ] **Reader by default in production** for humans, with PIM elevation for incidents and an alert on human write operations.
- [ ] **No Blueprints, no ALZ-Bicep Classic** in new work; migration plans dated before 2027-01-31 and 2027-02-16.
- [ ] **AI-generated IaC** goes through exactly the same gates, and agents never hold apply permissions.

## War stories

> **War story:** *The state file that held the keys.* A team stored Terraform state in a storage account that also served as a general-purpose "ops" share, with account keys enabled and a SAS token in a wiki page. The state included the generated admin password for a database. A contractor with access to the wiki could read every secret Terraform had ever generated. The fix: a dedicated state account per environment, shared-key access disabled, Entra-only data access for pipeline identities, secrets moved to Key Vault and referenced rather than generated in Terraform, and every exposed credential rotated. Lesson: **the state store is as sensitive as the most sensitive thing your IaC creates.**

> **War story:** *Complete mode on a Friday.* An engineer was told to "make the resource group match the template". They redeployed with `--mode Complete`. The template didn't include a Key Vault and a storage account another team had added to the same resource group months earlier. Both were deleted; the Key Vault was recoverable thanks to soft delete and purge protection, the storage account's blobs needed a restore. The team moved to Deployment Stacks, where removal is explicit per resource, and stopped sharing resource groups between teams.

> **War story:** *AetherCorp's audit, month 7.* The auditor asked Jitendra Kaul's team to show how a firewall rule reached production. Madhuri Sule opened the pull request: the requested change, the Checkov results, the plan output posted as a comment, two approvals from CODEOWNERS, the environment approval by the layer owner, and the apply log from the pipeline identity, all linked. The auditor then asked, "And what if someone does it in the portal?" Payal Bakshi showed the nightly drift work item from the one portal change during a Sev-2 that month, and the follow-up PR that codified it the next morning. The finding was closed in the meeting.

## Interview corner

**Q1. What's the difference between declarative and idempotent?**
Declarative describes the desired end state rather than the steps. Idempotent means applying the same input again produces no further change. Bicep and Terraform are declarative and *aim* to be idempotent, but a template that uses `utcNow()` in a name or an unstored random value isn't. See [Interview bank · Tier 1](#az-interview-tier1).

**Q2. Bicep has no state file. How does it know what to change, and what can't it do without state?**
ARM is the state: Bicep compiles to an ARM template, and ARM compares it with the live resources (what-if shows the prediction). Without state, an incremental deployment can't notice that you *removed* a resource from the template. **Deployment Stacks** fix that by tracking the managed set, with `actionOnUnmanage` to detach or delete and deny settings to block out-of-band changes.

**Q3. Two engineers corrupted a Terraform state file. How do you recover, and how do you stop it happening again?**
Recover from **blob versioning** (restore the last good version), then reconcile with `import` blocks and repeated plans until the plan is empty. Prevent it by splitting state per layer and environment, serialising runs per state in the pipeline (`concurrency`), allowing applies only from the pipeline identity, and treating `force-unlock` as a two-person action. More scenarios in [Interview bank · Tier 2](#az-interview-tier2).

**Q4. How do you remove secrets from your deployment pipelines?**
Use **workload identity federation**: a federated identity credential on a user-assigned managed identity or app registration trusts the CI provider's OIDC issuer for a specific subject, such as one repo's `prod` environment. The pipeline exchanges its short-lived OIDC token for an Entra access token. Separate plan and apply identities, least-privilege roles, and environment approvals in front of the apply identity.

**Q5. A company wants to replace Azure Blueprints. What do you recommend, and by when?**
**Template Specs** for versioned artifacts and **Deployment Stacks** for assignment, lifecycle and locks, with stacks preferred. Blueprints has been read-only for new assignments since 2026-10-31, assignments can't be edited from 2026-12-31, and the API is switched off on 2027-01-31, when remaining blueprint locks are removed. Plan the migration so protection doesn't silently vanish. Scenario practice is in [Interview bank · Tier 3](#az-interview-tier3).

## Check your understanding

1. You remove a Storage account from a Bicep template and redeploy normally. What happens to the account?

<details><summary>Answer</summary>

Nothing. Incremental mode leaves undeclared resources alone. Use a Deployment Stack with `actionOnUnmanage` to delete or detach it.

</details>

2. Someone added a WAF exclusion in the portal. The next pipeline run removed it. Was the pipeline wrong?

<details><summary>Answer</summary>

No. The code didn't contain the exclusion, so the pipeline converged on the code. The missing step was codifying the hotfix by PR.

</details>

3. A `terraform plan` after a refactor shows resources being destroyed and recreated, but nothing changed in Azure terms. What do you add?

<details><summary>Answer</summary>

`moved` blocks from the old resource addresses to the new ones, then re-plan until it shows no changes.

</details>

4. Which is the better fix for two teams queuing on one Terraform lock: a longer `-lock-timeout`, or splitting the state?

<details><summary>Answer</summary>

Splitting the state by layer and environment. A longer timeout only makes the queue longer and the blast radius stays the same.

</details>

5. A GitHub job on a feature branch tries to use the `prod` apply identity. Why does Entra refuse it?

<details><summary>Answer</summary>

The federated credential trusts the subject for the `prod` environment only. A feature-branch job without that environment presents a different subject, so no credential matches.

</details>

6. Why is the Terraform state storage account treated like a secret store?

<details><summary>Answer</summary>

State can hold secrets in plain text, and it maps every resource the platform owns. It needs private access, Entra-only auth, versioning, soft delete and tight RBAC.

</details>

## Key takeaways

- **Everything is ARM in the end.** Bicep compiles to it; Terraform calls it through providers; the portal is just another client.
- **Bicep is stateless** and day-zero; **Deployment Stacks** add lifecycle and deny settings and are the Blueprints successor alongside Template Specs.
- **Terraform** brings plan files, state and multi-provider reach. **AzureRM 5.x** is the current major (no automatic resource-provider registration); **AzAPI 2.x** fills gaps.
- **Azure Verified Modules** serve both tools and underpin both ALZ accelerators. **ALZ-Bicep Classic archives on 2027-02-16.**
- **Small states, small blast radius**: one state or stack per layer per environment, one owner, one pipeline.
- **Protect the state store** like a secret store; turn on versioning and soft delete before you need them.
- **No secrets in pipelines**: workload identity federation, split plan and apply identities, environment approvals.
- **Drift is a decision**: detect nightly, then codify or revert by PR within a day.
- **Test infrastructure** with linters, PSRule, Checkov and `terraform test`, and treat agent-written IaC exactly like human-written IaC.
- The *why* of governed platforms is in [Enterprise Architecture governance](#ea-governance) and the cost side in [FinOps](#ea-finops); this chapter is the *how*.

Previous: [Chapter 5 · Global and regional load balancing](#az-load-balancing). Next: [Chapter 7 · Availability zones, BCDR and composite SLAs](#az-bcdr). Policy and Deployment Stacks as governance are in [Chapter 2](#az-governance-policy), and the landing-zone accelerators in [Chapter 1](#az-hierarchy-alz).

> 🔗 **Workload deep dive:** for app-level IaC examples, see [Infrastructure as code from day one](#services-monolith/h-infrastructure-as-code-from-day-one) in Services and [Topology as code: Bicep for the namespace, entities, rules and roles](#messaging-service-bus/h-2-topology-as-code-bicep-for-the-namespace-entities-rules-and-roles) in Messaging.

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
