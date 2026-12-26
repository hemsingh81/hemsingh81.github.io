---
title: Interview bank · Tier 3, AZ-305 architect scenarios
track: Azure Infrastructure
date: 2026-12-02
summary: Eighteen AZ-305 architect scenarios, Q41 to Q58. They start with designing a landing zone from zero and moving a one-subscription estate. They also cover DNS for forty spokes, a failed DR test and a £180K bill. PCI, sovereignty and AI landing zones are included too. Each has model answers, red flags and hard follow-ups.
---

"We need a second region," says the customer. "Can you start on Monday?" It sounds clear. Only in week six, somebody mentions that the data mustn't leave the EU.

After these 18 scenarios, you can hear what's missing in such a sentence, and ask for it on the first day. Then you choose a design, and say what you give up.

## Learning objectives

After reading this page, you'll be able to:

- Design and migrate to a landing zone
- Plan a shared platform that product teams can use safely
- Design hybrid networking, DNS and a secure edge
- Plan and test multi-region recovery
- Meet residency, compliance, cost and AI requirements

## In short

The earlier tiers checked two things:

- **Tier 1:** do you know the building blocks (management groups, VNets, storage redundancy, Bicep basics)?
- **Tier 2:** can you connect them without the classic traps (private endpoint DNS, policy effects, load balancer choice, composite SLAs)?

**Tier 3 checks whether AetherCorp could trust you with its whole Azure estate** (everything it runs in Azure).

A principal architect gets these questions in a final interview. The case studies in the AZ-305 exam look like them too. You get:

- an unclear business need;
- a set of limits;
- three possible Azure answers, and only one is really right *for this situation*.

Every answer uses AetherCorp's journey from one uncontrolled subscription to a large, well-run landing zone. So you see each trade-off in a real company, with real people, a real Leeds datacentre and a real £180K bill.

The 18 questions are grouped into four parts:

| Part | Questions | Theme |
|---|---|---|
| A | Q41–Q45 | Platform foundations: landing zones, migration, Blueprints, IaC at scale, shared vs dedicated |
| B | Q46–Q50 | Connectivity: hybrid with Virtual WAN, DNS at scale, the edge chain, zero public endpoints, IP exhaustion |
| C | Q51–Q54 | Resilience and place: multi-region BCDR, a failed DR test, region selection, sovereignty |
| D | Q55–Q58 | Compliance, cost and new workloads: PCI, regulated identity and network, cost forensics, AI |

Facts that change often (retirement dates, limits, SKUs) have a date or a warning. When an answer says "check the current docs", say the same in the interview. It shows experience, not weakness.

## How AZ-305 scenario answers differ

The three tiers ask different things:

- **Tier 1:** *what* a thing is.
- **Tier 2:** *how* it works and where it breaks.
- **Tier 3:** you get a situation, and they watch **how you decide**.

Sandeep, AetherCorp's CIO, said this after he interviewed three candidates for your job: *"Two of them told me which Azure services they'd use. You told me what we'd stop doing, what it would cost, what could go wrong in month 3, and how we'd know."*

| Lens | Tier 2 answer | Tier 3 / AZ-305 architect answer |
|---|---|---|
| **Starting point** | Goes straight to a service | Says the requirement again in own words. Names the limits (compliance, RTO/RPO, budget, skills, existing systems) and the assumptions. |
| **Options** | One answer | Two or three real options, each with a reason it could be the best |
| **Choice** | "It depends" | "With AetherCorp's numbers, I choose X, because Y. I would switch to Z if this changes." |
| **Pillars** (the five quality areas of Well-Architected) | Mentions security | Goes through the pillars and names the trade-offs between them clearly |
| **Limits** | Assumes there are no limits | Names the hard limits and warns that numbers change ("check current limits") |
| **Path** | Draws the final design | Draws the **migration path**: waves (groups), how to undo, what runs side by side |
| **Operations** | Stops at deployment | Says who runs it and how it is patched, backed up, monitored and audited |
| **People** | Says nothing | Names who decides, who must agree and where the decision is written (an ADR, architecture decision record) |

### The answer shape that works

Most candidates want to begin at step 3. For example, somebody says "we need two regions". First comes a question back: how long may it be down?

```mermaid
flowchart LR
  A["1 · Restate<br/>requirement and constraints"] --> B["2 · Non-negotiables<br/>compliance, RTO, RPO, residency"]
  B --> C["3 · Options<br/>two or three, honestly"]
  C --> D["4 · Recommend<br/>with the reason"]
  D --> E["5 · Pillars<br/>trade-offs named"]
  E --> F["6 · Limits and failure modes"]
  F --> G["7 · Path<br/>waves and rollback"]
  G --> H["8 · Evidence<br/>how we prove it works"]
```

> **AZ-305 exam tip:** the exam's case studies hide the deciding requirement in one sentence. Examples: "must keep admin work to a minimum", "must stay available if a region fails", "data must not leave the EU". Read the list of requirements twice. The wrong answers are usually designs that *work technically* but ignore that one sentence.

> **Aha!** In a live interview, you win with steps 6 to 8. Anyone can draw a hub and spokes. Principals also say what breaks first, how to roll out safely, and which query proves it works.

Each question has two extra parts, followed by the interviewer's follow-ups:

- **What great candidates add:** what turns "hire" into "strong hire".
- **Red flags:** what ends the interview without anyone saying so.

---

## Part A · Platform foundations

An empty page is tempting. But thirty teams wait while you draw. For example, you could spend a month on your own names for things that the standard design has already named.

### Q41. AetherCorp asks you to design an enterprise landing zone from scratch. Walk us through it.

> **The idea:** A landing zone is the prepared ground that applications are built on. Start from the standard design, then adjust it for the company's real limits.

**Short answer:** Do not start from an empty page. Start from the **Azure Landing Zones (ALZ) conceptual architecture** (a standard design) in the Cloud Adoption Framework.

1. Build the management group hierarchy: Platform (Management, Connectivity, Identity, Security), Landing zones (Corp, Online), Sandbox and Decommissioned.
2. Deploy it with the accelerator (ready-made code) based on AVM (Azure Verified Modules), in Bicep or Terraform.
3. Put policy at management group level.
4. Create workload subscriptions through **subscription vending**.
5. Then fit it to AetherCorp's real limits: UK and EU data residency, the Leeds datacentre, 300 engineers.

**Full answer:**

The real question is "do you know the standard design, and can you change it without breaking it?" First name the eight **design areas** of ALZ:

- billing and tenant;
- identity and access;
- resource organisation;
- network topology and connectivity;
- security;
- management;
- governance;
- platform automation and DevOps.

Then say your decision for each, aloud.

The **resource hierarchy** follows the current ALZ design. Microsoft added a **Security management group** in July 2025. It holds Sentinel and security tools in their own subscription. Use it for a new build.

```mermaid
erDiagram
  TENANT ||--|| INTERMEDIATE_ROOT : contains
  INTERMEDIATE_ROOT ||--|{ PLATFORM_MG : contains
  INTERMEDIATE_ROOT ||--|{ LANDING_ZONES_MG : contains
  INTERMEDIATE_ROOT ||--o| SANDBOX_MG : contains
  INTERMEDIATE_ROOT ||--o| DECOMMISSIONED_MG : contains
  PLATFORM_MG ||--|{ PLATFORM_SUBSCRIPTION : "Management Connectivity Identity Security"
  LANDING_ZONES_MG ||--|{ ARCHETYPE_MG : "Corp and Online"
  ARCHETYPE_MG ||--|{ WORKLOAD_SUBSCRIPTION : "one per app per env"
  WORKLOAD_SUBSCRIPTION ||--|{ RESOURCE_GROUP : contains
  POLICY_ASSIGNMENT }o--|| ARCHETYPE_MG : "assigned at"
```

Decisions for AetherCorp, each linked to a limit or need:

| Design area | Decision | Driven by |
|---|---|---|
| Tenant and billing | One Entra tenant and one billing account. The billing structure follows cost centres. | One company. Seema needs showback by product. |
| Resource organisation | Subscriptions **per workload per environment**. Management groups by **archetype** (type of workload), not by environment. | Policy differs by exposure (Corp or Online), not by dev or prod |
| Network | First, hub-and-spoke in UK South and West Europe. Think about Virtual WAN when the number of branches grows (Q46). | Two regions, one datacentre today |
| Identity | Entra ID with PIM, no permanent Owner, managed identities everywhere | The resource group deleted in month 1 |
| Security | Defender for Cloud turned on by policy, Security management group with Sentinel | A platform that is ready for audits |
| Management | Central workspaces, Update Manager, backup by policy ([Chapter 9](#az-ops-hybrid)) | Leeds and Azure managed in the same way |
| Governance | Policy as code, allowed locations UK and EU, no public PaaS in Corp | Data residency and the public storage account in week 1 |
| Automation | AVM-based accelerator, deployment stacks, subscription vending | 300 engineers, 30 teams |

The accelerators: the **AVM-based Bicep** one and **AVM for Platform Landing Zone in Terraform** are both GA and are the defaults. **ALZ-Bicep (Classic) is deprecated** (no longer recommended). It was removed from the accelerator in February 2026. Its repository is archived in February 2027. Do not start a new build with it.

Last, the **path**:

- **Week 1:** management groups, policy in *audit* mode, Management and Connectivity subscriptions.
- **Month 1:** switch the critical policies (public network access, allowed locations) to *deny*, with a published process for exceptions.
- **Month 2 onwards:** create new subscriptions for new work, and move the old systems in waves (Q42).

> 🔗 **Workload deep dive:** the Enterprise Architecture track's [governance chapter](#ea-governance) explains *why*: who sets these rules and how exceptions are handled. [Chapter 1](#az-hierarchy-alz) and [Chapter 2](#az-governance-policy) show the hands-on build.

**What great candidates add:**
- They say that **subscription vending** is the product the platform team delivers. A pull request with a few values creates a subscription, its spoke, budget, RBAC and policy type.
- They say **policy starts in audit**, with a dated plan to move to deny. A deny on day one breaks every existing pipeline.
- They keep the **Sandbox** management group apart from the company network, with a budget limit.

**Red flags:**
- Management groups named **Dev, Test and Prod**. This copies every policy and works against the archetype model.
- "We will design our own hierarchy; ALZ is too complex." This is fine with good reasons, but not as your first move.
- No mention of identity, or "everyone gets Contributor on their subscription and Owner in emergencies".

**Interviewer / AZ-305 scenario follow-up:** *The security team wants separate management groups for production and non-production, so prod gets stricter policy. What do you say?*

**Answer:** First I ask which policies really differ. Usually only a few, such as SKU limits and log retention. You can handle these inside the same archetype: parameters on assignments, a **resource selector**, or a tag condition.

Splitting the tree by environment has costs:

- every assignment is doubled;
- "move this app to prod" becomes a management group move;
- the two sides drift apart within months.

A truly different set of regulations (a PCI cardholder data environment, where card data lives) *does* deserve a child management group (Q55). That is a different archetype, not a different environment.

**Interviewer / AZ-305 scenario follow-up:** *AetherCorp already has three subscriptions with policies. Do you add the Security management group or skip it?*

**Answer:** For a new (greenfield) hierarchy, add it. It is in the current design and gives the security operations team (SOC) a clear boundary. For an existing setup, it is optional.

To add it, you move the Sentinel workspace's subscription under a new management group. You also review which security policies to assign there. The risk is low, but plan it. Do not do it during an audit.

---

### Q42. AetherCorp's whole estate lives in one subscription. How do you migrate it into the new landing zone without an outage?

> **The idea:** Don't change everything in place. Build the new home beside the old one and move workloads in small groups.

**Short answer:** Do not try to "convert" the old subscription.

1. **Create new subscriptions** for each workload and environment.
2. Move each workload in **waves** (groups). Use a resource move where Azure supports it and dependencies are simple. **Redeploy from IaC** where not. Give new IP addresses where the old ranges overlap.
3. Put the old subscription under a "legacy" (old) management group with policies in audit mode. You see the gaps without breaking anything.
4. Make it smaller until you can close it.

**Full answer:**

In week 1, the subscription looked like this:

- about 600 resources in 40 resource groups;
- production and dev side by side;
- one shared VNet with overlapping ranges;
- nobody sure who owned half of it.

There are three ways to migrate, and a good answer uses all three:

| Technique | When it fits | Watch out for |
|---|---|---|
| **Resource move** to another subscription (same tenant) | Simple, supported resource types: storage accounts, many PaaS services, VMs moved together with their disks and NICs | Not every type can move. Some must move with things they depend on. The region does not change. Some services stop briefly. Check the move-support table for every type. |
| **Redeploy from IaC and move the data** | Anything with network changes or new IPs, or anything you want to rebuild cleanly | Needs a plan to move data (replication, backup and restore, writing to both) and a switch-over |
| **Leave it and control it** | Systems that will be retired within months | Put them under audit policies and set a shutdown date |

```mermaid
gantt
  title AetherCorp single-subscription migration, illustrative
  dateFormat YYYY-MM-DD
  axisFormat %b
  section Foundations
  MG hierarchy and audit policies      :f1, 2026-01-05, 21d
  Hub, DNS, ExpressRoute               :f2, after f1, 35d
  section Wave 1 low risk
  Internal tools redeployed by IaC     :w1, after f2, 28d
  section Wave 2 data stores
  Storage and SQL moved or replicated  :w2, after w1, 42d
  section Wave 3 customer facing
  Logistics portal re-IP and cut-over  :w3, after w2, 35d
  section Close
  Legacy subscription decommissioned   :c1, after w3, 21d
```

Five rules prevent outages:

1. **List everything first.** Use Resource Graph, tags and a short talk with each team. Every resource gets an owner or a delete date. Unused things (unattached disks, idle public IPs) are removed first, in wave 0. This also lowers Seema's bill.
2. **Dependencies decide the order of waves**, not team politics. Shared things (DNS, identity, the data warehouse) move first, or get a temporary bridge.
3. **Connect the old and new networks during migration.** Peer the old VNet to the new hub, so old and new can talk while you switch. Where address ranges overlap with Leeds or the new plan, give the workload new IPs when you redeploy it. There is no other way.
4. **Switch traffic gradually, not all at once.** Use Front Door origin weights (shares of traffic), or DNS changes with short TTLs. Then you can undo with one change.
5. **Audit on old, deny on new.** You cannot make the old subscription compliant overnight. Audit shows the gaps. Deny would break running systems.

**What great candidates add:**
- They plan **RBAC and Key Vault access** for moved resources. Managed identities may change. Role assignments do not move with a resource. You must give Key Vault access again.
- They keep **cost history**. They tag and export cost data before moves, so Seema's month-by-month view does not break.
- They mention **Azure Resource Mover** for moves between *regions*, which is different from moves between subscriptions.

**Red flags:**
- "We'll just move the resource groups." This ignores move support, dependencies and network design.
- One big switch-over weekend for everything.
- Putting prod and dev in the same new subscription "to keep it simple".

**Interviewer / AZ-305 scenario follow-up:** *A VM in the old subscription uses a Basic SKU public IP and a Basic Load Balancer. Can you just move it?*

**Answer:** Not as it is, and it should not exist any more. Basic Load Balancer and Basic SKU public IPs were **retired on 30 September 2025**. So they run without support and should already be upgraded.

1. Upgrade to Standard first. Microsoft publishes guides and scripts.
2. Then migrate.
3. Set up a way out. New VNets now use **private subnets** by default, with no default outbound access (the date moved to 31 March 2026). So the redeployed VM needs NAT Gateway, the hub firewall or a load balancer outbound rule.

**Interviewer / AZ-305 scenario follow-up:** *A team refuses to migrate: "it works, don't touch it". What do you do?*

**Answer:** Make the cost of staying visible, and make moving easy.

- Their workload stays in the old subscription under audit policies.
- Sandeep agrees a shutdown date, and it is published.
- The platform team offers helpers (a migration squad) and a template.
- Their rule breaks show on the same dashboard as everyone else's.

In most companies, a date, help and visibility get people to move. If you force it with a deny policy on day one, you cause an outage, and it is your fault.

---

### Q43. AetherCorp's first governance attempt was built on Azure Blueprints. What do you do, and how urgent is it?

> **The idea:** A service that's being retired can take its protections with it. Move to the replacement before the removal date.

**Short answer:** **Very urgent.** Azure Blueprints retires on **31 January 2027**.

- New assignments and definition edits are already blocked (since 31 October 2026).
- Assignment edits stop on 31 December 2026.
- On 31 January 2027 the API goes off and **blueprint locks (deny assignments) are removed**.

Move:

- artifacts (the parts of a blueprint) to **Template Specs or Bicep modules**;
- assignments to **deployment stacks**;
- locks to stack **deny settings**;
- policy and RBAC parts to policy as code.

Do it before the locks disappear. Otherwise production resources lose their protection overnight.

**Full answer:**

Say the dates first. They change the plan from "nice to have" to "this quarter":

```mermaid
timeline
  title Azure Blueprints retirement, verified dates
  2026-07-31 : No new definitions or versions
  2026-10-31 : No definition edits and no new assignments
  2026-12-31 : No assignment edits
  2027-01-31 : API off and blueprint locks removed
```

Today is early December 2026. So AetherCorp cannot create new blueprint assignments. It has about four weeks before it cannot edit the existing ones. Then map old to new:

| Blueprint concept | Replacement | Notes |
|---|---|---|
| Blueprint definition (artifacts, versions) | **Template Specs** or Bicep modules in a registry | Has versions, stored in Azure or a registry |
| ARM template artifact | Bicep module (or the same ARM template) | Decompile with `bicep decompile` where useful |
| Policy assignment artifact | **Policy as code** at management-group scope | Same assignment, deployed by the platform pipeline |
| Role assignment artifact | RBAC in IaC | Or in the subscription-vending module |
| Blueprint assignment | **Deployment stack** at subscription or management group scope | A stack controls the lifecycle of what it deploys |
| Blueprint lock (Read Only / Do Not Delete) | Stack **`denySettings.mode`**: `denyDelete` or `denyWriteAndDelete`, with excluded principals and actions | Settings can apply to child scopes too |

Deployment stacks have been GA since May 2024. Microsoft prefers them as the replacement.

The **order of the migration** matters. A blueprint assignment and a stack must not fight over the same resources:

```mermaid
stateDiagram-v2
  [*] --> Inventory: export blueprint definitions and assignments
  Inventory --> Rebuild: artifacts as Bicep and policy as code
  Rebuild --> StackDetached: deploy stack with actionOnUnmanage detach
  StackDetached --> Verify: what-if shows no changes to live resources
  Verify --> LocksOn: enable denySettings on the stack
  LocksOn --> Unassign: remove blueprint assignment, resources kept
  Unassign --> Hardened: review excluded principals and child scopes
  Hardened --> [*]
  Verify --> Rebuild: drift found, fix templates
```

Two small but important points:

1. At first, **deploy the stack with `actionOnUnmanage` set to detach**. Your new template may have forgotten a resource. If the stack deletes unmanaged resources, the first update could delete something in production.
2. **Turn on the stack's deny settings *before* you unassign the blueprint.** Then production is never without a lock.

**What great candidates add:**
- They know that removing a blueprint assignment **does not delete the resources that it deployed**. It removes the blueprint's locks.
- They use **excluded principals** only for the platform pipeline identity and break-glass (emergency) accounts.
- They say that deny settings protect against **control-plane** changes only. They do not stop data-plane actions, such as deleting blobs.

**Red flags:**
- "Blueprints is fine, it's only deprecated." It has fixed retirement dates, and the locks are removed at the end.
- Replacing the locks with classic **resource locks** everywhere and saying it is done. Any Owner can remove those.
- Running a blueprint assignment and a stack on the same resources, with no plan for which one wins.

**Interviewer / AZ-305 scenario follow-up:** *Why not just use Terraform, not deployment stacks?*

**Answer:** You can, and many teams do. But Terraform state does not give you **deny assignments**. Anyone with write access can change or delete a resource outside Terraform. Terraform notices only at the next plan. Stacks give a lock that ARM enforces, with exclusions.

Two common choices:

- Terraform for the platform, plus Azure Policy `denyAction` and strict RBAC for protection;
- Bicep with stacks, where you want the lock built in.

[Chapter 6](#az-iac) covers the choice. The main point here: *something* must replace the blueprint locks before 31 January 2027.

**Interviewer / AZ-305 scenario follow-up:** *A stack update with `deleteAll` has just removed a production database. How did that happen, and how do you prevent it?*

**Answer:** Someone removed the database from the template, or renamed it. The stack saw it as unmanaged and deleted it.

To prevent it:

- production stacks use **detach** by default, and `delete` only with a reviewed change;
- the pull request shows the `what-if` output;
- data resources live in a **separate stack** from compute;
- backups with soft delete (Chapter 9) are the last protection.

To recover: restore from the database's own point-in-time backup, or from its soft-deleted state. Then fix the template.

---

### Q44. Thirty product teams want to deploy their own infrastructure. Design the IaC platform.

> **The idea:** Thirty teams can't wait for one team to do everything. Give them ready-made building blocks, and let policy catch mistakes.

**Short answer:** Treat it as a **product** that the platform team offers:

- a module registry (Azure Verified Modules plus thin company wrappers);
- **subscription vending** for new workloads;
- shared **pipeline templates**, with plan or what-if in the pull request and approval before apply;
- **workload identity federation**, so pipelines have no secrets;
- remote state kept apart **per team per environment**, with locking;
- **Azure Policy as the safety net**, to catch what the modules miss.

The platform team builds the road. The teams drive on it.

**Full answer:**

With 30 teams, you can predict the problems:

- copied templates that slowly differ;
- state files that collide (AetherCorp's month 5);
- secrets in pipelines;
- teams that skip everything and use the portal.

The design solves each one:

```mermaid
sequenceDiagram
  participant Eng as Team engineer
  participant PR as Pull request
  participant CI as Pipeline template
  participant ID as Workload identity federation
  participant AZ as Azure Resource Manager
  participant POL as Azure Policy
  Eng->>PR: Change module version or parameters
  PR->>CI: Trigger plan or what-if
  CI->>ID: Exchange OIDC token for Azure token
  ID-->>CI: Short-lived token, plan-only role
  CI->>AZ: Plan or what-if against target subscription
  CI-->>PR: Post diff, cost estimate and policy check
  PR->>CI: Approved by code owner, merge
  CI->>ID: Token for apply identity
  CI->>AZ: Apply or deploy stack
  AZ->>POL: Evaluate deny and audit effects
  POL-->>AZ: Allowed
  AZ-->>CI: Deployment succeeded
```

The building blocks:

| Concern | Design |
|---|---|
| **Modules** | Azure Verified Modules as the base. A few company modules ("aether-spoke", "aether-sql") wrap them and set safe defaults. Semantic versioning (version numbers that show the kind of change). Teams pin versions. Old versions are removed after 90 days' notice. |
| **Languages** | Choose one main language for the platform. Support two for teams only if you have the people. AetherCorp's platform is Terraform. Two teams that know Bicep use Bicep modules with the same registry rules. |
| **Identity** | One **user-assigned managed identity or app registration per team per environment**. It has **federated credentials** for the pipeline (managed identity as a federated credential is GA since May 2025). Identities for plan can only read. Identities for apply can write to one subscription. |
| **State** | One state file per team per environment, in a storage account that the platform owns. It has a private endpoint, versioning, soft delete and blob-lease locking. Only the pipeline identity can write data there. |
| **Guardrails** | Policy deny for the must-have rules (public PaaS, locations, SKUs), audit for the rest. Policy catches portal users. Modules make the right way the easy way. |
| **Drift** | A nightly plan that should show no changes. If there is drift, it opens an issue for the team. |
| **Provider versions** | Fix (pin) provider versions. AzureRM 5.0 (GA July 2026) no longer registers resource providers automatically by default. It adds optional preflight checks during plan. Upgrade once through the platform's module release, not 30 times. |

> 🔗 **Workload deep dive:** [Agentic SDLC Ch 7 · The what-if step in CI](#agentic-deploy-sre/h-3-the-what-if-step-in-ci) shows a good what-if check in CI. It includes an AI agent that writes drafts but never applies them.

**What great candidates add:**
- They measure the platform: **time to get a new subscription**, module use, drift count, deployments blocked by policy. Without numbers, a platform cannot show that it helps.
- They give teams a **paved road and an escape hatch** (an easy standard way, plus a way out). Teams may use raw resources through AVM, with policy as the limit. So teams do not wait for the platform team to write a wrapper.
- They keep **platform state** (hub, DNS, policy) completely apart from team state. A team's mistake cannot touch the hub.

**Red flags:**
- One huge state file for "all of Azure".
- A shared service principal with a client secret stored in pipeline variables.
- "The platform team will review every pull request from every team." That creates a queue, not a platform.

**Interviewer / AZ-305 scenario follow-up:** *Two engineers ran apply at the same time and broke the state. What failed, and how do you recover?*

**Answer:** Locking failed, or someone got around it. Usually someone ran Terraform on a laptop with a different backend setup, or forced an unlock.

To recover:

1. Restore the previous state version from blob versioning.
2. Run a plan to see the real differences.
3. Import or remove resources until the plan is clean.

To prevent it:

- only pipelines can write state (RBAC on the storage account's data plane);
- only one pipeline run at a time for each state file;
- no apply from laptops against shared environments.

**Interviewer / AZ-305 scenario follow-up:** *A team says the modules are too slow to change, so they will use the portal. What is your answer?*

**Answer:**

1. Fix the blockage first. Let teams send pull requests to the modules, and promise a review time.
2. The portal way still follows policy. So it is safe, but you cannot repeat it. Their next DR test will show them why (Q52).
3. Find resources created in the portal with Resource Graph (`createdBy` from activity logs), and make this visible.

Shaming people does not work. A faster way does.

---

"Share everything," says Seema. "It's cheaper."

"Give every team its own," says Amit. "Then nobody breaks mine."

"Which services do you mean?" asks the candidate.

Now both of them look at the list.

### Q45. Which platform services should AetherCorp share across teams, and which should each workload get its own copy of?

> **The idea:** Sharing saves money, but a shared failure hurts everyone. Decide for each service which matters more.

**Short answer:**

- **Share** things that are **expensive, hard to run and naturally central**: ExpressRoute, the hub firewall, DNS, Log Analytics, Defender, the module registry.
- **Give each workload its own** where other risks matter more than the saving: Key Vault, databases, AKS clusters for critical workloads, Application Gateway for very different apps. The risks are blast radius (how far damage spreads), noisy neighbours (one user slows others), quotas and compliance scope.

Decide each one with the same five questions, and write the decision in an ADR.

**Full answer:**

The five questions:

1. **Blast radius:** if it breaks, who is down?
2. **Noisy neighbour:** can one user take everything from the others?
3. **Limits and quotas:** does sharing reach a maximum?
4. **Compliance scope:** does sharing pull other systems into an audit?
5. **Ownership:** who is on call and who pays?

```mermaid
quadrantChart
  title Shared vs dedicated, AetherCorp judgement placements
  x-axis Low isolation need --> High isolation need
  y-axis Low cost to duplicate --> High cost to duplicate
  quadrant-1 Dedicated only when forced
  quadrant-2 Share by default
  quadrant-3 Either, pick the simpler
  quadrant-4 Dedicated by default
  ExpressRoute circuit: [0.15, 0.95]
  Hub Azure Firewall: [0.3, 0.85]
  Private DNS zones: [0.1, 0.4]
  Log Analytics workspace: [0.25, 0.6]
  Shared AKS for internal apps: [0.55, 0.7]
  Application Gateway per app: [0.6, 0.45]
  Key Vault per app per env: [0.85, 0.1]
  Database per service: [0.9, 0.35]
  PCI workload firewall: [0.95, 0.8]
```

AetherCorp's decisions:

| Service | Decision | Why |
|---|---|---|
| ExpressRoute and gateways | **Shared** in Connectivity | Expensive, one physical path, Ritu runs it |
| Hub Azure Firewall | **Shared**, with rule collection groups per team | One point to control outgoing traffic. A firewall policy hierarchy lets teams own their rules. |
| Private DNS zones | **Shared**, centrally | Without this you get split-brain DNS (different answers in different places, Chapter 4) |
| Log Analytics | **Shared**, by region and purpose | Resource-context access keeps teams apart ([Chapter 9](#az-ops-hybrid)) |
| Key Vault | **Own one** per app per environment | Access policies are per vault. One leaked identity should not read every secret. Throttling (request) limits are per vault. |
| Databases | **Own one** per service | Each service owns its data and can change its schema (structure) alone |
| AKS | **Shared** for internal tools. **Own cluster** for tier-1 apps that customers use. | Upgrades, node pools and noisy neighbours hurt tier 1 most |
| Application Gateway | Shared per environment for similar internal apps. Own gateway for the customer portal. | Limits on listeners and rules, WAF tuning per app, damage from changes |
| API Management | Shared per environment with workspaces or products per team (check current features) | Cost and a single developer portal |

**What great candidates add:**
- They mention **chargeback** (billing teams) for shared services. Tags and allocation rules split the cost of a shared firewall fairly ([EA · FinOps](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)).
- They plan for **limits** on shared resources (rules, listeners, backend pools, VNet links) and say "check current limits".
- They give **shared services an SLO** (service level objective, a target) and an on-call owner. A shared service with no owner is worse than separate copies.

**Red flags:**
- "Share everything to save money" or "separate everything for isolation". Both are fixed beliefs, not decisions.
- A shared Key Vault for all apps.
- Not treating the PCI or regulated workload as a special case.

**Interviewer / AZ-305 scenario follow-up:** *Twenty teams share one Application Gateway. One team's bad rewrite rule takes it down. What now?*

**Answer:**

- **Short term:** undo the change. The config is IaC, so revert the commit.
- **Medium term:** split to limit the damage. Use one gateway for the customer portal and one per environment for internal apps. Make config changes through a pipeline with what-if and a canary (test) listener.
- **Also consider** Front Door rules or Application Gateway for Containers for teams whose routes change often. Then one shared L7 device does not slow everyone's changes.

**Interviewer / AZ-305 scenario follow-up:** *Finance wants one Log Analytics workspace per team, so each team pays its own bill. Do you agree?*

**Answer:** No. I would meet the goal another way.

- You can still see each team's ingestion (data sent in). Use tags and resource-context data in cost exports.
- A shared workspace can use a commitment tier, which is cheaper for everyone.
- One workspace per team copies shared data and makes searches during incidents slower.

If finance needs exact ingestion per team, show them the `_BilledSize` by resource query before you split anything.

---

## Part B · Connectivity, DNS and private networking

In this part, the big drawing is often right, and one small address isn't. For example, 40 spokes ask for the same name, and one of them gets a different answer.

### Q46. Design hybrid connectivity between Leeds, UK South and West Europe. Would you use ExpressRoute with Virtual WAN?

> **The idea:** Start with the simplest design that meets today's needs, with resilient links. Name the signs that would make you change it.

**Short answer:** AetherCorp today has one datacentre, two regions and a few dozen spokes. For this, **ExpressRoute into your own hubs** is enough, with a **site-to-site VPN as backup**.

Later, you may have many more regions, branches or spokes. If hand-made routing then causes most incidents, move to **Virtual WAN Standard with secured hubs and routing intent**.

In both cases, use **two ExpressRoute circuits in different peering locations** (or an ExpressRoute Metro circuit). This gives the resilience that the business really needs.

**Full answer:**

Start with the requirements:

- Leeds must reach both Azure regions privately.
- The VPN must stop dropping during backup windows (month 2).
- Traffic between spokes and to the internet must be inspected.
- EU workloads must stay reachable if UK South has a bad day.

There are two good designs:

| | Customer-managed hub-and-spoke | Virtual WAN Standard |
|---|---|---|
| **Routing** | You manage UDRs, gateway transit and peering | Microsoft manages the hub router. All connected VNets, branches and ExpressRoute can reach each other. |
| **Inspection** | Azure Firewall or NVA in the hub, UDRs on every spoke | **Secured hub** with **routing intent**: Internet and Private policies send traffic to Azure Firewall, a supported NVA or a SaaS security service |
| **Size it fits** | Fine for a few regions and tens of spokes | Many regions, many branches, SD-WAN partners |
| **Flexibility** | Full control: any NVA, your own routing | Some limits. Routing intent **does not work with static routes in the default route table that point to VNet connections**. Forced tunnelling of internet traffic needs routing intent with a private policy. |
| **Running cost** | More engineering time | Higher platform cost, less routing work |

AetherCorp's month-8 design moves to Virtual WAN for two reasons. The business has just signed two EU factory sites that need SD-WAN. And Ritu's UDR spreadsheet now causes incidents:

```mermaid
flowchart LR
  subgraph leeds["Leeds datacentre"]
    CE["Edge routers"]
  end
  ER1["ExpressRoute<br/>circuit 1, London"]
  ER2["ExpressRoute<br/>circuit 2, Amsterdam"]
  VPN["VPN Gateway<br/>backup tunnels"]
  subgraph vwan["Virtual WAN Standard"]
    HUB1["Secured hub UK South<br/>Azure Firewall"]
    HUB2["Secured hub West Europe<br/>Azure Firewall"]
  end
  CE --> ER1
  CE --> ER2
  CE --> VPN
  ER1 --> HUB1
  ER2 --> HUB2
  VPN --> HUB1
  HUB1 --- HUB2
  HUB1 --> S1["Spoke VNets UK"]
  HUB2 --> S2["Spoke VNets EU"]
```

Points worth saying:

- **Separate circuits.** Two circuits at two peering locations survive the failure of one location. **ExpressRoute Metro** (GA since October 2024) gives two edge sites in one city area on one circuit. It is a cheaper middle choice. One standard circuit has two connections, but both use the same peering location.
- **FastPath** is GA in all public regions. Data to VMs skips the gateway. FastPath to private endpoints works only with ExpressRoute Direct. Check current support before you depend on it.
- **Global Reach** connects circuits to each other, for example Leeds to the new EU sites through Microsoft's network. It can replace a private WAN link.
- **Firewall SKU:** Standard for most. **Premium** where TLS inspection or IDPS is required (the regulated workload in Q56).

**What great candidates add:**
- They make **the VPN a real backup**. BGP runs on both paths. ExpressRoute is preferred by route weight or AS-path (BGP settings). A test every quarter really fails over.
- They note that **data between regions and to the internet costs money**. So hub-to-hub traffic, and sending everything through one region, appear on Seema's bill (Q57).
- They do not use Virtual WAN for two VNets. It is the wrong tool at that size.

**Red flags:**
- "Peering is transitive, so the spokes will talk through the hub." It is not. You need a router or firewall in the hub.
- One ExpressRoute circuit that someone calls "fully redundant".
- Static routes to VNet connections together with routing intent, which is not supported.

**Interviewer / AZ-305 scenario follow-up:** *The London peering location goes down. What happens to traffic from Leeds to UK South?*

**Answer:**

1. The BGP sessions on circuit 1 drop.
2. The Leeds edge routers remove those routes. They learn the UK South ranges through circuit 2, into the West Europe hub, then over the hub-to-hub link.
3. Traffic flows, with more delay and charges for data between regions.
4. If circuit 2 also failed, the VPN tunnels into the UK South hub take over.

The proof of the design is that this happened in the last DR drill, not just in a diagram.

**Interviewer / AZ-305 scenario follow-up:** *The security team wants all internet traffic from Azure to go back through the Leeds proxies. Can Virtual WAN do that?*

**Answer:** Yes. You advertise a default route from on-premises. In a secured hub this is **forced tunnelling**, which needs **routing intent with a private routing policy**.

Before you agree, question it. Sending all traffic there and back through Leeds:

- adds delay;
- makes Leeds a single point of failure for Azure workloads;
- uses ExpressRoute bandwidth, which costs money.

Azure Firewall Premium in the hub, with TLS inspection and URL filtering, usually meets the same security goal.

---

### Q47. AetherCorp has 40 spokes, two regions and the Leeds datacentre. Design DNS so private endpoints resolve correctly everywhere.

> **The idea:** Keep the private names in one central place and have everyone ask there. Copies in many places drift apart.

**Short answer:**

- **Keep all** `privatelink.*` Private DNS zones **in one place**: the Connectivity subscription, linked to the hub (or a DNS VNet). Never one per spoke.
- Put **Azure DNS Private Resolver** in each hub:
  - an **inbound endpoint**, to which the Leeds DNS servers conditionally forward `privatelink` zones;
  - an **outbound endpoint with a forwarding ruleset**, which sends `aethercorp.local` back to Leeds.
- Spokes use the resolver (or Azure Firewall DNS proxy) as their DNS server.
- Azure Policy creates each private endpoint's DNS record in the central zone. It also **denies teams creating their own `privatelink` zones**.

**Full answer:**

In month 3, the 9 a.m. outage happened for this reason. Rahul's private endpoint record was in a zone linked to *one* VNet. Peered spokes and Leeds still got the public IP. The fix is one true copy of each zone, and one path to it from everywhere.

```mermaid
sequenceDiagram
  participant LeedsApp as Leeds app server
  participant LeedsDNS as Leeds DNS server
  participant In as Private Resolver inbound endpoint
  participant AzDNS as Azure DNS 168.63.129.16
  participant Zone as Private DNS Zone privatelink.database
  LeedsApp->>LeedsDNS: sql-orders.database.windows.net?
  LeedsDNS->>LeedsDNS: Public CNAME to privatelink name
  LeedsDNS->>In: Conditional forward privatelink zone
  In->>AzDNS: Resolve in hub VNet context
  AzDNS->>Zone: Zone linked to hub VNet
  Zone-->>AzDNS: A record 10.20.4.5
  AzDNS-->>In: 10.20.4.5
  In-->>LeedsDNS: 10.20.4.5
  LeedsDNS-->>LeedsApp: 10.20.4.5 over ExpressRoute
```

The design, part by part:

| Piece | Design | Limit to know (check current limits) |
|---|---|---|
| **Private DNS zones** | One per `privatelink` namespace (name family), in Connectivity, linked to each hub VNet | Each zone has a limited number of VNet links. Linking only to hubs keeps you far below it. |
| **DNS Private Resolver** | One per hub region, inbound and outbound endpoints in dedicated subnets | Endpoint subnets /28 to /24, dedicated; 5 inbound and 5 outbound endpoints per resolver; about 10k queries per second per endpoint |
| **Forwarding rulesets** | Rule `aethercorp.local.` to Leeds domain controllers. Ruleset linked to hub VNets (and to spokes, if they do not use a central DNS server). | 1,000 rules per ruleset, 500 VNet links per ruleset, 6 target DNS servers per rule |
| **Spoke DNS settings** | Custom DNS server = resolver inbound IP or Azure Firewall DNS proxy | You need the firewall DNS proxy if firewall network rules use FQDNs |
| **Record creation** | A DINE policy adds a `privateDnsZoneGroup` to every private endpoint, pointing to the central zone | The policy needs a role on the resource group of the central zones |
| **Stopping split-brain** (two different answers) | A policy denies creating `privatelink.*` zones outside Connectivity | Without it, a team's own zone takes over for their VNet, and nobody notices |

The other direction matters too. Azure workloads that need `aethercorp.local` use the outbound endpoint and the ruleset. So nobody runs DNS forwarder VMs in Azure any more.

> 🔗 **Workload deep dive:** [System Design Ch 1 · DNS, the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book) explains why DNS behaves like this (TTLs, caching, recursion). [Chapter 4](#az-private-endpoints-dns) shows the Azure build.

**What great candidates add:**
- They mention **multiple regions**. Each region has its own resolver, but the zones are global resources linked to both hubs. So a private endpoint in West Europe can be found from UK South too. DR needs this (Q52).
- They know that the list of **zone names for each service** is long and changes. They deploy it from the ALZ policy library, not by hand.
- For resilience, they point the **Leeds conditional forwarders** to *two* inbound endpoints (one per region).

**Red flags:**
- Linking every zone to every spoke "to be safe". It works until it fails, and you cannot manage it with 40 spokes.
- DNS forwarder VMs in every spoke.
- Leeds forwards `database.windows.net` (the public zone), not the `privatelink` zone. This breaks lookup for every Azure SQL server that is *not* AetherCorp's.

**Interviewer / AZ-305 scenario follow-up:** *A team's app in a spoke still gets the public IP of a storage account that has a private endpoint. What do you check, in order?*

**Answer:**

1. **The spoke's DNS server setting.** Is it the resolver or firewall, or still Azure default DNS? The default works only if the zone is linked to the spoke.
2. **The record.** Does the central zone have the A record, or did the DINE policy fail?
3. **A rogue (unofficial) zone.** Is there a `privatelink.blob.core.windows.net` zone, linked to that spoke, without the record?
4. **Client cache.** The app or OS may still hold the public answer.

Running `nslookup` inside the spoke answers the first three in a minute.

**Interviewer / AZ-305 scenario follow-up:** *Why not just use Azure Firewall DNS proxy instead of the resolver?*

**Answer:** You can use it for spokes. You must use it if firewall network rules use FQDNs. But:

- Leeds still needs a reliable way in that does not depend on firewall changes;
- Azure still needs a way out to `aethercorp.local`.

A common pattern: spokes point to the firewall's DNS proxy, which forwards to the resolver's inbound endpoint. Leeds points to the resolver directly.

---

"Give my team its own DNS zone," says Rahul. "Then we're faster."

"For how long?" asks Ritu.

"Until something changes."

"And then we repair 40 copies. With one zone, I repair one."

### Q48. Design the edge for AetherCorp's customer portal: Azure Front Door, Application Gateway and AKS. Where does the WAF go, and how do you stop people bypassing Front Door?

> **The idea:** Put one inspection point at the front door. Then make sure the back door only accepts traffic from it.

**Short answer:**

- Put **Front Door Premium** at the global edge with the **WAF** (DRS 2.2 is now GA on Front Door).
- Reach the origin over **Private Link**, so the origin has no public endpoint.
- Behind it, run a regional L7 layer for AKS: **Application Gateway v2**, **Application Gateway for Containers**, or the AKS **Gateway API** ingress (entry point).
- Run **one** WAF for internet traffic, at Front Door, unless there is a clear reason for a second.
- Lock the origin with Private Link (best), or with the `AzureFrontDoor.Backend` service tag plus a check of the `X-Azure-FDID` header.

**Full answer:**

In month 4, the mistake was Traffic Manager in front of an L7 app, then a WAF at every layer. Every false positive had to be fixed twice, and nobody knew which WAF blocked a request. This design replaced it:

```mermaid
flowchart LR
  U["EU and UK customers"] --> FD["Azure Front Door<br/>Premium with WAF"]
  FD -->|"Private Link"| AGW1["Application Gateway<br/>UK South"]
  FD -->|"Private Link"| AGW2["Application Gateway<br/>West Europe"]
  subgraph uks["UK South spoke"]
    AGW1 --> AKS1["AKS cluster<br/>Gateway API ingress"]
  end
  subgraph weu["West Europe spoke"]
    AGW2 --> AKS2["AKS cluster<br/>Gateway API ingress"]
  end
  AKS1 --> PE1["Private Endpoint<br/>Azure SQL"]
  AKS2 --> PE2["Private Endpoint<br/>Azure SQL"]
```

The choices, with important dates:

- **Front Door Standard or Premium, not classic.** Front Door (classic) retires on 31 March 2027. You can't create new ones since 1 April 2025. You need Premium for Private Link origins and managed WAF rule sets.
- **Application Gateway v2 only.** v1 retired on 28 April 2026. Any v1 gateway left has no SLA or support.
- **Do you need Application Gateway at all?** It may only do TLS and path routing into AKS. Then Front Door Private Link to an internal load balancer, or to a Private Link Service in front of the AKS ingress, can be enough. Keep Application Gateway when you need regional L7 features:
  - mutual TLS to the origin;
  - a regional WAF for internal callers;
  - rewrite rules that must stay in the region.

  Check current Front Door Private Link support for each origin type.
- **Application Gateway for Containers (AGC)** is the option built for Kubernetes. It is GA and uses Gateway API. Its **WAF became GA in November 2025, with DRS 2.1 only**.
- **AKS ingress.** The managed NGINX of the app routing add-on stopped getting patches on **30 November 2026**, after the open-source Ingress-NGINX project retired. On AKS, its successor is app routing **Gateway API on Istio**, with managed Gateway API CRDs (GA in April 2026). If AetherCorp's clusters still run managed NGINX, they must migrate now.

**One WAF, placed on purpose.** The Front Door WAF sees every internet request. It has geo-filtering, bot protection and rate limits at the edge. A second WAF on Application Gateway adds delay, double tuning and confusing blocks.

Add it only when some traffic reaches Application Gateway *without going through Front Door* (internal callers, partners over ExpressRoute) and also needs inspection.

**Stopping bypass:** with Private Link origins there is no public IP to go around. If the origin must stay public:

- allow inbound only from the `AzureFrontDoor.Backend` service tag;
- **and** check the `X-Azure-FDID` header for your profile's ID. The tag alone allows *anyone's* Front Door.

> 🔗 **Workload deep dive:** [System Design Ch 2 · Application Gateway v2: regional L7](#sd-load-balancing/h-application-gateway-v2-regional-l7) covers the regional L7 layer in detail. [Chapter 5](#az-load-balancing) has AetherCorp's full edge story.

**What great candidates add:**
- They chain **health probes**. So Front Door marks a region unhealthy when the *app* is unhealthy, not only when the gateway stops answering.
- They keep **TLS all the way** (end-to-end), with certificates in Key Vault and managed identities on the gateways.
- They mention **DRS 2.2** and the N, N-1, N-2 support policy for WAF rule sets, and plan upgrades.

**Red flags:**
- Traffic Manager in front of Front Door "for extra resilience". That gives two global layers that work against each other.
- Public AKS API server and public ingress "because Front Door is in front".
- Allowing the Front Door service tag without the header check.

**Interviewer / AZ-305 scenario follow-up:** *After a WAF rule update, customers in Germany get 403 errors now and then. How do you investigate?*

**Answer:**

1. Open the Front Door WAF logs in Log Analytics.
2. Filter by the client region and the action Block, and group by rule ID. Usually one managed rule matches a normal pattern (a JSON body or a cookie).
3. Add a small **exclusion** for that rule and field.
4. Test it in Detection mode on a staging (test) endpoint, then deploy it through IaC.

If there are two WAFs, you must check both. This is why you should have one.

**Interviewer / AZ-305 scenario follow-up:** *Why not send Front Door straight to AKS, with no Application Gateway?*

**Answer:** That is a valid, simpler design, and often the right one. Front Door Premium uses Private Link to an internal load balancer in front of the Gateway API ingress.

- You lose the regional WAF for traffic that does not come through Front Door, and some Application Gateway features.
- You gain one step less, one bill less and one thing less to patch.

I would choose it unless a requirement says otherwise.

---

### Q49. Sandeep wants "zero public endpoints" for AetherCorp's Corp landing zones. Design it, and tell me what can't be private.

> **The idea:** Private means traffic stays on your network. Some front doors and control services are public by design, so identity must protect them.

**Short answer:**

- Every PaaS service uses **private endpoints**, with **public network access turned off**. A **deny policy** enforces this.
- Traffic comes in only through **Front Door Premium with Private Link**, or an internal Application Gateway.
- Traffic goes out only through the **hub firewall** or **NAT Gateway**.
- Admins use **Bastion** with PIM.
- Build agents and runners run **inside the VNet**.
- DNS works as in Q47.

Some things stay public by design: **the Front Door edge itself, Microsoft Entra ID, the ARM control plane** and some management endpoints. Identity protects them, not the network.

**Full answer:**

"Zero public endpoints" is a good goal and a risky slogan. The architect must make it exact: **no workload data plane can be reached from the internet, except through one controlled entry point.**

```mermaid
flowchart TB
  NET["Internet"] --> FD["Azure Front Door<br/>Premium"]
  FD -->|"Private Link"| APP["App tier in spoke"]
  subgraph spoke["Spoke Virtual Network"]
    APP --> PE1["Private Endpoint<br/>Azure SQL"]
    APP --> PE2["Private Endpoint<br/>Key Vault"]
    APP --> PE3["Private Endpoint<br/>Storage"]
    RUN["Self-hosted runners"]
  end
  APP --> FW["Azure Firewall<br/>egress in hub"]
  RUN --> FW
  ADM["Admins with PIM"] --> BAS["Bastion"]
  BAS --> APP
  ENTRA["Microsoft Entra ID<br/>stays public, identity protected"] --> APP
```

The controls:

| Layer | Control | Enforced by |
|---|---|---|
| PaaS data plane | Private endpoint, `publicNetworkAccess` disabled | Policy **deny** at the Corp management group (with a short exemption list) |
| VMs | No public IPs. New VNets use **private subnets** by default since default outbound access was retired (31 March 2026). | A policy denies attaching a public IP to a NIC |
| Egress (traffic out) | UDR 0.0.0.0/0 to the hub firewall, or NAT Gateway for simple cases | Subnet route tables in IaC. A policy audit finds subnets without a route table. |
| Ingress (traffic in) | Front Door Premium Private Link, or an internal Application Gateway reached over ExpressRoute | Only the edge subscription may create public IPs |
| Admin | Bastion, roles switched on through PIM, no RDP or SSH from the internet | A policy denies NSG rules that allow 3389 or 22 from anywhere |
| CI/CD | Self-hosted runners or managed agent pools in the VNet; OIDC to Azure | Data-plane deployments (Key Vault secrets, blob uploads, SQL schema) happen from inside |
| Monitoring | Azure Monitor Private Link Scope (AMPLS), and Arc Private Link Scope for Leeds | Be careful: AMPLS changes DNS for monitoring endpoints in every VNet that uses those zones |

Two technical traps:

1. **Private endpoint routes.** A private endpoint adds a /32 route. To force its traffic through the firewall, set the subnet's `privateEndpointNetworkPolicies` to turn on route tables. Use a UDR **at least as wide as the VNet prefix**. A 0.0.0.0/0 route does not override the /32.
2. **Key Vault defaults.** With control-plane API version **2026-02-01 or later**, new vaults use Azure RBAC by default. Preview versions of this API retire from 28 February 2027. For the older stable versions Microsoft put the date off until further notice. Still, update pipelines that create vaults with access policies.

> 🔗 **Workload deep dive:** to see the service side of taking each data store off the internet, read one page. It is [Services Ch 10 · Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet).

**What great candidates add:**
- They say what "zero public" **costs**: private endpoint charges per hour and per GB, firewall processing, runners to run, and slower start for new developers. Then they say why it is still worth it for Corp.
- They keep two archetypes apart: **Corp** (nothing public) and **Online** (public entry through Front Door only).
- They plan the **exemption process**. Some services or features do not support private endpoints, or need a public endpoint for a link that Microsoft manages.

**Red flags:**
- "Service endpoints are the same as private endpoints." They are not. With service endpoints, the public endpoint stays and is limited to the subnet.
- Forgetting the pipeline. Agents hosted by Microsoft cannot reach private data planes.
- Claiming Entra ID or ARM can be made private.

**Interviewer / AZ-305 scenario follow-up:** *A developer's deployment fails with 403 when it uploads a blob. But the ARM deployment of the storage account worked. Why?*

**Answer:** The ARM call goes to the public control plane, which is fine. The blob upload goes to the storage **data plane**. That now accepts traffic only through the private endpoint, and the pipeline agent is outside the VNet.

Move that step to a runner inside the VNet. Or let the app upload the content itself when it starts, from inside.

**Interviewer / AZ-305 scenario follow-up:** *Does "zero public endpoints" protect you from data theft (exfiltration)?*

**Answer:** Only partly. It stops people reaching in. But an attacker inside can still copy data to *their own* storage account over the internet. Add these:

- **control of outgoing traffic** (firewall FQDN allow-lists, no 0.0.0.0/0 to the internet without inspection);
- a policy that denies copying storage data to other tenants;
- Defender alerts for unusual data access.

---

"Zero means zero," says Sandeep.

"Then nobody can sign in," says the candidate. "The sign-in service is public, too."

"So what does zero mean?"

"No open door to our data, except the one that we watch."

### Q50. AetherCorp's AKS spokes have run out of IP addresses, and the ranges overlap with Leeds. Recover without a rebuild weekend.

> **The idea:** Fix what's broken first, then the cause. New address space buys time, and a proper IP plan stops it happening again.

**Short answer:**

1. Stop the damage first. **Add address space that does not overlap** to the affected VNets. VNets can take more prefixes, and you must **sync** the peerings afterwards.
2. Move AKS pod IPs off the VNet with **Azure CNI Overlay**. It is also the migration target for **kubenet, which retires on 31 March 2028**.
3. Fix the root cause with a real **IP address management plan**: one large, non-overlapping block (supernet) per region, agreed with Leeds, given out by the subscription vending process.

For ranges that really overlap and cannot change, publish services with NAT or Private Link. Never use routing.

**Full answer:**

The month 2 crisis came from three habits:

- every team chose `10.0.0.0/16` "because the portal suggested it";
- AKS used flat Azure CNI, so every pod took a VNet IP;
- nobody asked Leeds which ranges it used.

Recovery happens in three stages:

```mermaid
timeline
  title IP exhaustion recovery, illustrative
  Day 1 : Add a second address prefix to the full VNets
        : Sync peerings and add new subnets
  Week 2 : New AKS node pools on Azure CNI Overlay
         : Drain and remove old node pools
  Month 2 : IPAM plan with Leeds, regional supernets
          : Subscription vending allocates ranges
  Month 4 : Re-IP overlapping spokes during their next redeploy
```

What each step does:

- **Add address space.** You can add prefixes to a peered VNet. After the change, **sync** the peering so the other side learns the new prefix. New subnets go in the new range. Existing resources stay where they are.
- **Azure CNI Overlay.** Pods get IPs from a private overlay range that is not part of the VNet. So a 100-node cluster with 30 pods per node no longer needs 3,000 VNet IPs, only the node IPs.
  - Azure CNI powered by Cilium is GA and is the default in AKS Automatic.
  - Some combinations can change the network plugin in place; check the current docs.
  - For tier 1, prefer new node pools or a blue-green cluster (a second copy that you switch to).
- **Private endpoints use IPs too.** Plan a separate subnet for them. Dozens per spoke is normal.
- **IP address management.** Agree supernets per region with Leeds (for example, UK South in one /14, West Europe in another, never overlapping on-premises). Give out spoke ranges through vending, and record them in one trusted place. Azure Virtual Network Manager has IPAM for this; check its current status.

> **Watch out!** **Running out of IPs and running out of quota are different problems**, but they look alike ("can't scale"). A cluster that will not add nodes may be out of subnet IPs, or out of **vCPU quota** for that VM family in the region. Check both before you redesign the network.

**What great candidates add:**
- They size subnets for **upgrades**. AKS adds extra (surge) nodes during upgrades, and these need spare IPs. A subnet that is 95% full blocks upgrades, not only growth.
- They treat overlaps with partners or bought companies as **permanent**. They publish services through **Private Link Service** or NAT, so the overlapping ranges never need routing.
- They track **IP use as a metric**, with an alert at 70%.

**Red flags:**
- "Delete the VNet and create it again with a bigger range" for a live production VNet.
- Using `100.64.0.0/10` or public ranges in VNets without understanding what this does to routing.
- Forgetting that a new pod network model changes how network policies and firewall rules see pod traffic.

**Interviewer / AZ-305 scenario follow-up:** *Leeds uses 10.0.0.0/8 for everything and cannot change. Which address space do you give Azure?*

**Answer:**

- A range outside it that is also private (RFC 1918), such as a block from `172.16.0.0/12`. First check that Leeds and partner networks do not use it.
- If even that is not possible, take small spoke ranges from `192.168.0.0/16` and use overlay for pods.

The real answer is a talk with Ritu and the Leeds network team, written down as an ADR. This decision will last longer than the jobs of the people in the room.

**Interviewer / AZ-305 scenario follow-up:** *A spoke overlaps with the network of a company you bought, and they must connect next month. What are the options?*

**Answer:** If it is cheap, give new IPs to the smaller side. If not, connect only the few services they need through **Private Link Service**, or use NAT on the firewall or an NVA. Then each side sees the other through translated addresses.

Do not try to route overlapping ranges. It fails in ways that only show under load.

---

## Part C · Resilience, regions and sovereignty

A clock runs through this part. For example, the target is one hour. If a person needs 30 minutes to decide, half of it is gone before anybody has started.

### Q51. Design multi-region BCDR for AetherCorp's tier-1 logistics portal: RTO 1 hour, RPO 5 minutes.

> **The idea:** Work from the targets: one hour down and five minutes of lost data. Then keep a small copy ready and prove it with drills.

**Short answer:** **Zones first, regions second.**

- Run the portal zone-redundant in UK South. This is the cheapest big win, and data transfer between zones has been free since May 2024.
- For a region failure, keep a **warm standby** (a small running copy) in a second region:
  - **Front Door** for traffic;
  - **Azure SQL failover groups** for the database;
  - **GZRS storage**;
  - IaC to make the standby bigger;
  - a **tested, automated runbook**.

Use active-active only if the business pays for it and the data model allows it. Prove the RTO with drills. Publish an honest composite SLA.

**Full answer:**

Start by working out what the numbers mean.

- RTO 1 hour: deciding to fail over plus doing it must take under 60 minutes. So a person cannot spend 40 minutes deciding.
- RPO 5 minutes: daily backups cannot be the recovery path for the database. You need asynchronous replication, and you must measure its delay.

| Tier | UK South (primary) | Second region (warm) | RPO and RTO contribution |
|---|---|---|---|
| Edge | Front Door Premium, global | Same profile, second origin group member | Failover by health probe in seconds to minutes |
| App | AKS across 3 zones | AKS cluster at minimum size, scaled by runbook | Scale-up time is in the RTO |
| Database | Azure SQL Business Critical, zone-redundant | **Failover group** secondary | Asynchronous geo-replication. Measure the delay (lag); it is the real RPO. |
| Blobs | **GZRS** | Secondary copy | Asynchronous. **Geo priority replication** gives block blobs an RPO of 15 minutes or less. That does not meet 5 minutes. So important documents also use the app's own replication or the database. |
| Secrets | Key Vault | Key Vault per region, deployed by IaC | A pipeline copies secrets, not a person |
| Messaging | Service Bus Premium | Geo-replication or paired namespace (check current features) | Design for messages that are still in progress |

```mermaid
flowchart TB
  FD["Azure Front Door<br/>Premium"] --> P1["UK South<br/>AKS across 3 zones"]
  FD -.->|"standby origin"| P2["Second region<br/>AKS minimum size"]
  P1 --> SQL1["Azure SQL primary<br/>zone-redundant"]
  P2 --> SQL2["Azure SQL secondary<br/>failover group"]
  SQL1 -->|"async geo-replication"| SQL2
  P1 --> ST["Storage GZRS"]
  P2 --> ST
  KV1["Key Vault UK South"] --> P1
  KV2["Key Vault second region"] --> P2
  RB["Runbook and IaC<br/>scale up, fail over, verify"] --> P2
```

**Which second region?** The paired region (UK West for UK South) gives platform updates one at a time and recovery priority. But check that every service and SKU you need is there, and check its zone support and capacity.

Because AetherCorp has EU customers, **West Europe** is an option for the EU portal's standby. This raises residency questions (Q54). Choosing a region is Q53.

**Composite SLA, honestly.** These percentages are only *examples*:

- Front Door 99.99%, AKS tier 99.95%, SQL 99.99%, all in series.
- One region: 99.99 × 99.95 × 99.99, roughly **99.93%**. This is lower than any single part.
- Two independent regions behind Front Door: the regional part becomes 1 − (1 − 0.9993)².

That is very high on paper. It is true only if failover really works and the regions share no dependency. Before you put numbers in a contract, check the current published SLA of each service.

> 🔗 **Workload deep dive:** [System Design Ch 11 · The DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof) covers the options from backup-restore to active-active, and how to choose. [Chapter 7](#az-bcdr) shows the Azure build, with AetherCorp's month-6 outage.

**What great candidates add:**
- They ask what **"down" means for the business**. Maybe customers can read shipment status but not create shipments. A read-only mode with reduced features is often cheaper than full active-active.
- They name **shared dependencies** that stop the regions being independent. One Entra app registration is fine (it is global). One container registry (ACR), one Key Vault, or DNS records in one region are not.
- They include **capacity in the second region** in the plan: capacity reservations for the standby. In a real regional outage, everyone moves to the same place.

**Red flags:**
- "GRS storage gives us DR." It gives a copy, not a running application.
- An RTO that has never been measured.
- Active-active on a database that cannot accept writes in many regions without conflicts.

**Interviewer / AZ-305 scenario follow-up:** *The CFO (head of finance) says the warm standby costs too much. What is the cheapest design that still meets RTO 1 hour?*

**Answer:** **Pilot light.** Only the database copy and the network run. Compute is at zero or near zero. IaC and ready-built images make it bigger when needed.

Whether this meets 1 hour depends on two things: the measured time to scale up, and free capacity in the region during a real event. So you need a drill, and probably capacity reservations for the critical node pools. If the drill shows 90 minutes, the business chooses: pay for warm, or accept 90.

**Interviewer / AZ-305 scenario follow-up:** *How do you decide when to fail over? Who gives the order?*

**Answer:** Write the rules before you need them. For example: "if the primary region's health is red for 15 minutes, and Microsoft has not given an ETA (expected fix time) under 30 minutes, fail over."

The on-call incident commander (on Kiran's rota) has the authority, without waking the CIO. Automate everything after the decision. Failover groups can fail the database over automatically. But for a tier-1 app with an RPO, many teams let a person decide. This avoids switching back and forth because of a short problem.

---

### Q52. AetherCorp's first full DR test failed: the portal came up in the second region but couldn't serve traffic for 4 hours. Run the post-mortem.

> **The idea:** Recovery fails on small things that were never set up in the second region. Look for every cause, not someone to blame.

**Short answer:** Run a **blameless** review (look for causes, not guilty people).

1. Rebuild the timeline.
2. Find **every** cause, not just the first.
3. Turn each one into a design fix with an owner and a date.

In AetherCorp's test, the causes were classic:

- **private DNS** zones were not linked to the hub in the second region;
- a **Key Vault** firewall allowed only the primary region's subnets;
- the **vCPU quota** in the second region was too low to scale;
- a **managed identity** had no role on the second database.

The real finding: someone had built the DR environment once by hand, and nobody ever deployed it again from IaC.

**Full answer:**

The timeline, rebuilt from activity logs and the incident chat:

| Time | Event | Contributing cause |
|---|---|---|
| 00:00 | Failover started, SQL failover group switched | Worked as designed |
| 00:12 | Pods keep crashing and restarting: they cannot get secrets | Key Vault network rules list only UK South subnets |
| 00:55 | Key Vault rule fixed by hand | No IaC for DR Key Vault rules |
| 01:10 | App cannot reach SQL: it gets the public IP | Private DNS zones linked to the UK South hub only |
| 01:50 | Zone links added | DNS design covered one region only (Q47) |
| 02:05 | App logins to SQL fail | The second SQL had no role for the app's managed identity |
| 02:40 | Cluster cannot grow past 6 nodes | Regional vCPU quota was never raised |
| 03:30 | Quota increase approved | The request process took 50 minutes |
| 04:05 | Portal healthy in second region | |

```mermaid
stateDiagram-v2
  [*] --> Primary: normal operation
  Primary --> Declared: incident commander declares DR
  Declared --> DataFailover: SQL failover group switched
  DataFailover --> AppStarting: scale standby AKS
  AppStarting --> Blocked: secrets, DNS, identity or quota fails
  Blocked --> AppStarting: manual fix applied
  AppStarting --> Verifying: smoke tests in second region
  Verifying --> Serving: Front Door shifts traffic
  Serving --> Failback: primary healthy and data resynced
  Failback --> Primary
```

All these blockers have the same root cause: **the second region was not a deployment of the same code**. Someone built a copy in month 6, and nobody touched it again. The fixes:

1. **Deploy both regions from the same IaC, every release.** Key Vault rules, zone links, RBAC and node pool sizes are settings per region, not hand edits.
2. **Link DNS zones to both hubs**, using the platform module.
3. **Give the managed identities roles** on both databases, in the app's IaC.
4. **Raise the quota before you need it**, check it with a scheduled job, and use **capacity reservations** for the minimum node count.
5. **Write the failover runbook as code**: scale, switch, check, and time each step.
6. **Practise every quarter.** Take turns between a planned failover and an unannounced game day (surprise practice) on non-production.

Report to Sandeep on one page: "RTO target 1 hour, measured 4 hours 5 minutes, five causes, all fixable in six weeks, next drill on this date." Leaders forgive a failed test. They do not forgive a failed test that someone hid.

> 🔗 **Workload deep dive:** [System Design Ch 11 · Failover and failback](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button) covers runbooks, split brain (both sides think they are primary) and failback.

**What great candidates add:**
- They count **"time to notice a blocker"** apart from "time to fix it". The first is about monitoring in the second region. Is the monitoring baseline deployed there too? See [Chapter 9](#az-ops-hybrid).
- They test **failback**, not only failover. Many teams can move to the second region but cannot go back without losing data.
- They make DR **part of the definition of done** for infrastructure changes. A new dependency is not done until it is in both regions.

**Red flags:**
- A review that blames a person by name.
- Stopping at the first cause ("it was DNS").
- "We'll test again next year."

**Interviewer / AZ-305 scenario follow-up:** *How would you find these problems without a full DR test?*

**Answer:** Check all the time:

- a nightly job that runs **what-if** for the second region and fails if there is drift;
- Resource Graph queries that compare RBAC, zone links and Key Vault rules between regions;
- a synthetic (test) transaction from inside the second spoke. It looks up DNS, gets a secret and opens a database connection.

These cheaply catch about 80% of DR failures. The drill catches the rest, especially human mistakes.

**Interviewer / AZ-305 scenario follow-up:** *Azure Site Recovery protects the six old VMs in the portal. What else would you check in their recovery plan?*

**Answer:** Check these:

- **boot order** (database before app);
- whether the VMs get **new IPs or keep the same ones** in the target VNet;
- DNS updates for their names;
- scripts in the recovery plan that fix connection strings;
- regular **test failovers** into a separate VNet.

ASR copies the VMs. It does not make the application work correctly unless the recovery plan does that.

---

### Q53. A new product line needs its own Azure footprint. How do you choose the region or regions?

> **The idea:** First remove the regions you can't use because of law, services or capacity. Then rank the ones that are left.

**Short answer:** Filter first, then rank.

1. **Filter** by hard limits: data residency and compliance, **service and SKU availability** (also availability zones and any AI models you need) and **capacity**.
2. **Rank** what is left by delay to users and to Leeds, the DR partner region, price differences and sustainability (carbon impact).

Write the decision in an ADR, because moving regions later is a migration.

**Full answer:**

Most teams choose a region by habit ("UK South, because we are there"). Later they regret it, when a service, a SKU or a zone is missing. A principal makes the decision openly:

```mermaid
flowchart TB
  START["Candidate regions"] --> F1{"Residency and<br/>compliance allowed?"}
  F1 -->|"no"| X1["Excluded"]
  F1 -->|"yes"| F2{"All services, SKUs<br/>and zones available?"}
  F2 -->|"no"| X2["Excluded or wait"]
  F2 -->|"yes"| F3{"Quota and capacity<br/>confirmed?"}
  F3 -->|"no"| X3["Request quota or exclude"]
  F3 -->|"yes"| R["Rank by latency, DR partner,<br/>price and sustainability"]
  R --> ADR["Decision recorded<br/>as an ADR"]
```

The checks in detail:

| Check | Question | AetherCorp example |
|---|---|---|
| **Residency** | Can this data legally live here? | EU customer data: EU regions; UK data: UK or EU per contract |
| **Service availability** | Is every service, SKU and feature there? | A GPU VM family or an AI model deployment type may exist only in some regions |
| **Availability zones** | Does the region have zones, and does each service support zone redundancy there? | Not every region has zones; check each one |
| **DR partner** | Is there a paired region, and is it acceptable? | Some newer regions have no pair. Then you choose a DR region yourself and run the replication. |
| **Capacity and quota** | Can we get the vCPU and service quota we will need in a year? | Ask early. Some regions are short of certain VM families. |
| **Latency** | To users, to Leeds and to dependencies | Logistics users in Germany and the Netherlands: West Europe or Germany West Central |
| **Price** | The same SKU costs different amounts in different regions | The difference can be large. Compare in the pricing calculator. |
| **Data transfer** | Will this region talk all the time to another region? | Data between regions costs money. Keep chatty services together (Q57). |
| **Sustainability** | Does the business report carbon by region? | Use Microsoft's emissions reporting to compare |

**What great candidates add:**
- They choose regions **for each workload**, not for the company. The finance system and the AI service can sensibly be in different regions.
- They check the **roadmap** (future plans). A region getting zones next year, or a service being retired, changes the answer.
- They consider **DR without a pair**. With object replication, SQL failover groups and IaC, you can use any second region that meets residency, not only the pair.

**Red flags:**
- Choosing by price alone.
- Thinking that every region has availability zones.
- Putting the app in one region and its database in another "to save cost".

**Interviewer / AZ-305 scenario follow-up:** *UK South is short of capacity for the VM family you need. What can you do?*

**Answer:**

- Request quota early, and use **on-demand capacity reservations** for critical parts.
- Choose another VM family with similar performance.
- Use a second UK or EU region, if residency allows.
- Design for flexible SKUs: AKS node pools with several sizes, or node auto-provisioning.

Then add "capacity" to the risk register (list of risks), so it is no surprise during a DR event.

**Interviewer / AZ-305 scenario follow-up:** *The paired region of your chosen primary does not have a service you need. Does that rule the region out?*

**Answer:** Not automatically. A pair gives updates one at a time and recovery priority. But your DR region can be any region that meets residency and has the services. You lose some default geo-replication that the platform manages (GRS goes to the pair). So you replicate at app or service level, and you test it.

---

### Q54. A German manufacturing customer requires that its data stays in the EU, under EU-controlled keys, with no operator access without approval. Design for it.

> **The idea:** Residency is about where data is, and control is about who can reach it. You need an answer for both.

**Short answer:**

- Put the customer's workload in its **own landing zone**, under a "sovereign" policy archetype. Sovereign means the customer's country or region keeps control.
- Policy allows **only EU regions**, and DR regions are EU-paired or chosen EU regions.
- Use **customer-managed keys** (keys the customer controls) in **Key Vault Managed HSM** (a dedicated hardware key store) in the EU.
- Use **Customer Lockbox**, so Microsoft support needs approval.
- Keep logs and backups in EU workspaces and vaults.
- Review every **global service** that the data passes through.

For stronger needs, look at Microsoft's sovereign offerings and confidential computing. Check current docs and contracts, because this area changes fast.

**Full answer:**

Turn the requirement into **controls that you can prove**:

| Requirement | Control | Evidence |
|---|---|---|
| Data stays in the EU | Policy **deny** on locations outside EU regions for this archetype; storage redundancy whose secondary is also in the EU | Policy compliance, resource inventory by region |
| Logs and backups stay in the EU | Log Analytics workspace and Recovery Services vaults in EU regions ([Chapter 9](#az-ops-hybrid)) | Workspace and vault locations |
| Keys under customer control | **Customer-managed keys** for storage, SQL and disks, in **Managed HSM** in an EU region. Runbooks for changing and cancelling keys. | Key Vault logs, CMK configuration |
| No operator access without approval | **Customer Lockbox** for Microsoft support access | Lockbox request history |
| Data protected while in use (if required) | **Confidential computing** (confidential VMs or containers) | Attestation reports (proof of a trusted setup) |
| No surprise data flows | Review of global services in the path | An ADR that lists each service and how it handles data |

```mermaid
flowchart TB
  subgraph sov["Sovereign archetype Management Group"]
    POL["Azure Policy<br/>allowed locations EU only"]
    subgraph lz["Customer landing zone"]
      APP["App tier<br/>Germany West Central"]
      DB["Azure SQL<br/>CMK from Managed HSM"]
      HSM["Key Vault Managed HSM<br/>EU region"]
      LAW["Log Analytics<br/>EU workspace"]
      RSV["Recovery Services vault<br/>EU only"]
    end
  end
  FD["Azure Front Door<br/>global edge, reviewed"] --> APP
  APP --> DB
  DB --> HSM
  APP --> LAW
  DB --> RSV
```

The hard part is **global services**. Front Door, Microsoft Entra ID and some management and monitoring features are global, or have their own data rules. For each one, write down what data it processes and where, and whether that is acceptable.

For example, Front Door ends TLS at edge locations around the world, unless you restrict it. For strict cases, a regional Application Gateway as the only entry point may be the right trade-off.

Microsoft also publishes **EU Data Boundary** promises and offerings for sovereign needs (sovereign landing zone guidance and sovereign clouds for some countries). Their scope, names and availability have been changing. Check the current docs, and ask your legal team before you promise anything in a contract.

> 🔗 **Workload deep dive:** [System Design Ch 11 · Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty) treats residency as a design limit. It covers home regions, routing by user, and replication that respects residency.

**What great candidates add:**
- They separate **residency** (where data is stored) from **sovereignty** (who can be forced to give access to it, and who controls keys and operations). These are different promises.
- They plan for **key cancellation (revocation)** as a real case. If the customer cancels the key, the service stops. You need a runbook and a clause in the contract.
- They notice that **Leeds is not in the EU**. So check any data going back to Leeds (reports, support tools).

**Red flags:**
- "Azure regions in the EU, done."
- Using keys that the platform manages and calling it "customer control".
- Ignoring support access and telemetry (usage and health data).

**Interviewer / AZ-305 scenario follow-up:** *The customer asks for GRS storage for durability. Is that a problem?*

**Answer:** Only if the paired region is outside the allowed area. For most EU regions, the pair is also in the EU, but check the exact pair. If it is a problem, use ZRS in the primary plus **object replication** to a chosen EU region. Or use GRS only where the pair is acceptable.

On durability (the chance of not losing data): GZRS and GRS are designed for 16 nines, ZRS for 12. So ZRS plus a backup in a second EU region is usually more than enough.

**Interviewer / AZ-305 scenario follow-up:** *How do you prove to the customer's auditor that nothing ever left the EU?*

**Answer:** Show:

- the policy compliance history, proving the location deny was active;
- a Resource Graph list of resources by region;
- diagnostic settings that prove logs go only to EU workspaces;
- Key Vault logs for the customer-managed key;
- the Lockbox history;
- the ADR about global services.

Export this every month as a pack of proof, not only when the audit asks.

---

"The regions are in the EU, so we're done," says the candidate.

"And who reads the monthly report?" asks Sanjay.

"A colleague in Leeds."

"Then look at the map again."

## Part D · Compliance, cost and new workloads

Here the design is only half of the answer. The other half is who pays for it, and who can prove it. For example, all boxes are green, and the auditor still finds a problem.

### Q55. AetherCorp will start taking card payments. Use Azure Policy to make PCI DSS compliance continuous, not an annual scramble.

> **The idea:** Make the area that handles card data as small as possible. Then let policy check it every day instead of once a year.

**Short answer:**

1. First **make the scope smaller**. Put the cardholder data environment (CDE, where card data lives) in **its own subscriptions**, under a **PCI child management group**, with its own network segment. Then the rest of AetherCorp stays out of scope.
2. Assign the **PCI DSS v4 regulatory compliance initiative** (check the current built-in name).
3. Add your own **deny** policies for the must-have technical rules.
4. Use **DINE** for diagnostics and Defender.
5. Use **`denyAction`** to stop deletion of critical resources.
6. Give **exemptions with expiry dates**.

Send it all to the regulatory compliance view in Defender for Cloud, and export proof every month. Policy covers the technical controls. It does not replace the process controls. PCI DSS is the security standard for card payments.

**Full answer:**

The current version is PCI DSS **v4.0.1** (June 2024). v4.0 retired at the end of 2024. The 51 requirements that were set for a future date became required on **31 March 2025**. So the controls must already exist, not be "planned".

The policy design, by effect:

| Effect | Use in the CDE | Examples |
|---|---|---|
| **deny** | Things that must never exist | Public network access on data services, public IPs on VMs, non-EU/UK locations, TLS below 1.2, storage without secure transfer |
| **denyAction** | Protect against deletion | Block `delete` on diagnostic settings, key vaults and the firewall policy in the CDE |
| **deployIfNotExists** | Things that must always exist | Diagnostic settings to the security workspace, Defender plans, AMA and DCRs, backup |
| **modify** | Fix tags and simple properties | Add `pci-scope: cde` tag, enforce minimum TLS where supported |
| **audit / auditIfNotExists** | See the gaps while you fix them | Encryption with customer-managed keys, vulnerability (security weakness) findings |
| **manual** | Process controls that a person confirms | Access reviews every quarter, policy documents |

Remember the order of checks:

1. **disabled**
2. **append and modify**
3. **deny**
4. **audit**

**auditIfNotExists and deployIfNotExists run after the resource provider reports success.** `denyAction` is checked last.

```mermaid
stateDiagram-v2
  [*] --> Requested: deployment hits ARM
  Requested --> Denied: deny effect matches
  Requested --> Modified: modify adds tag or setting
  Modified --> Created: resource provider succeeds
  Requested --> Created: no deny match
  Created --> Compliant: DINE and AINE checks pass
  Created --> NonCompliant: related resource missing
  NonCompliant --> Compliant: remediation task
  NonCompliant --> Exempted: approved exemption with expiry
  Exempted --> NonCompliant: exemption expires
  Compliant --> NonCompliant: drift detected
  Denied --> [*]
```

**Making the scope smaller** helps the most. It is an architecture decision, not a policy one:

- **Tokenise** card data at the edge with a payment provider (swap the card number for a code). Then most of AetherCorp never sees a card number.
- Keep the CDE to as few services as possible.
- Separate it with its own spoke and firewall rules, reviewed like code.

> 🔗 **Workload deep dive:** the Enterprise Architecture [governance chapter](#ea-governance) explains how a company controls policy and exceptions, also who approves an exemption. [Chapter 2](#az-governance-policy) explains how policy works.

**What great candidates add:**
- They say clearly that **a green dashboard is not PCI compliance**. The initiative links policies to requirements. But many requirements are about people and process. A Qualified Security Assessor (an approved auditor) decides.
- They treat **exemptions as important items**: written in IaC, with a reason, an owner and an **expiry date**, and reviewed every month.
- They give policy initiatives versions and roll them out **audit first, deny second**, one group of subscriptions at a time.

**Red flags:**
- Putting the CDE in the same subscription as everything else.
- Quoting PCI DSS v3.2.1, which retired in March 2024.
- Exemptions with no expiry.

**Interviewer / AZ-305 scenario follow-up:** *The dashboard says 100% compliant, but the auditor finds a problem. How is that possible?*

**Answer:** There are several ways:

- The policy checks a **control-plane** setting, but the problem is elsewhere. It is in the **data plane** or inside the VM's operating system. Examples: a weak cipher in an app config, a local admin account.
- The resource is outside the assigned scope (something the CDE depends on, in a non-PCI subscription).
- The requirement is about a process.

The fix is a coverage map: each requirement, the control that meets it, how you prove it, and which ones policy cannot check.

**Interviewer / AZ-305 scenario follow-up:** *A team needs a public endpoint in the CDE, so a payment provider can call back. What do you do?*

**Answer:** Send the call through the approved entry point:

- Front Door Premium or Application Gateway with WAF, in the CDE's edge subnet;
- mutual TLS or signed callbacks;
- allow only the provider's published IP ranges.

Sometimes a direct public endpoint really cannot be avoided. Then give a narrow exemption with an end date, approved by Sanjay, and write down the extra controls. Never exempt the whole subscription.

---

"The dashboard is green," says the candidate. "So we're compliant."

"Who reviews the access every quarter?" asks the auditor.

"A person."

"And is that person green, too?"

### Q56. Design identity and network for a regulated workload: AetherCorp's new customs-declaration service, which handles government data.

> **The idea:** Check who can get in and where traffic can go. Then keep logs that prove both.

**Short answer:**

**Identity:**

- Microsoft Entra ID with **PIM** for roles only when needed;
- **Conditional Access** that requires compliant devices, and MFA that resists phishing for admins;
- **break-glass accounts** (emergency accounts), excluded and monitored;
- **managed identities** for every service, and **workload identity federation** for pipelines (no secrets);
- **Key Vault with RBAC**.

**Network:**

- a separate spoke, private endpoints only;
- **Azure Firewall Premium** with TLS inspection and IDPS for outgoing traffic;
- NSGs and flow logs;
- admin access through Bastion from privileged access workstations (locked-down admin laptops).

Prove it with logs in the security workspace.

**Full answer:**

In practice, "regulated" means three things:

- **least privilege that you can prove**;
- **network paths that you can draw**;
- **logs that you can give to an auditor**.

```mermaid
flowchart LR
  ADM["Admin on privileged<br/>access workstation"] --> CA["Conditional Access<br/>phishing-resistant MFA"]
  CA --> PIM["PIM role activation<br/>time-bound, approved"]
  PIM --> BAS["Bastion"]
  BAS --> APP["Customs service<br/>dedicated spoke"]
  PIPE["Pipeline"] --> WIF["Workload identity<br/>federation, no secrets"]
  WIF --> APP
  APP --> MI["Managed identity"]
  MI --> KV["Key Vault<br/>RBAC, private endpoint"]
  MI --> SQL["Azure SQL<br/>Entra auth only"]
  APP --> FW["Azure Firewall Premium<br/>TLS inspection, IDPS"]
  FW --> GOV["Government API<br/>allow-listed FQDN"]
```

**Identity decisions:**

- **No permanent privilege.** Owner and Contributor on the regulated subscriptions are only eligible through PIM, with approval and a time limit. Reader is the only permanent role.
- **MFA that resists phishing** (FIDO2 security keys or certificates) for every powerful role. Conditional Access enforces it with authentication strengths.
- **Continuous access evaluation** helps to end sessions quickly after serious events (user disabled, password reset, high risk). Check which resources and conditions it covers.
- **Workload identities:** managed identities while the app runs, and **federated credentials** for GitHub or Azure DevOps pipelines. Managed identity as a federated identity credential has been GA since May 2025. It also works across tenants without secrets, which helps with a supplier's tenant.
- **Access reviews:** Entra Permissions Management retired in November 2025. CIEM features (checking cloud permissions) are now in **Defender for Cloud**. Use those, plus Entra access reviews, for proof every quarter.
- **Key Vault:** RBAC authorisation (the default for new vaults created with control-plane API 2026-02-01 or later), purge protection on (nobody can permanently delete early), private endpoint only.
- **Databases:** Entra sign-in only, no SQL logins (user names and passwords).

**Network decisions:**

- A **separate spoke** with its own firewall rule collection group, reviewed by Sanjay.
- **Azure Firewall Premium** for outgoing traffic: TLS inspection and IDPS that matches known attack patterns. Only Premium has these; Standard is not enough here. With IDPS and TLS inspection on, Premium is slower than its top number. Check the current performance docs and load-test.
- **No traffic in from the internet**, except through the approved edge, if the service needs it at all.
- **Flow logs** to the security workspace, kept as long as the regulator requires.

The [Security and Identity track](#sec-story) covers the identity design in depth.

**What great candidates add:**
- They design the **break-glass path** and test it: two cloud-only accounts, excluded from Conditional Access, with an alert on every sign-in.
- They keep apart **who can change the network** and **who can deploy the app**: different PIM roles and different approvers.
- They say how they would **prove** it: PIM activation logs, Conditional Access sign-in logs and firewall logs, all in Sentinel.

**Red flags:**
- Service principals with client secrets in pipeline variables.
- "Admins use their normal accounts with MFA."
- Firewall Standard for a workload that requires TLS inspection.

**Interviewer / AZ-305 scenario follow-up:** *A supplier's tenant must call one API in this service. How do you give access without guest users with wide rights?*

**Answer:** Use a multi-tenant app registration, or a cross-tenant **federated identity credential**. The supplier's workload gets a token for exactly one app role on the API. The API checks the role and the tenant ID. There are no guest users and no shared secrets. To remove access, remove one credential.

**Interviewer / AZ-305 scenario follow-up:** *TLS inspection breaks the government API, because the client uses certificate pinning (it accepts only one certificate). What now?*

**Answer:** In the firewall policy, exclude only that FQDN from TLS inspection. Keep IDPS and FQDN filtering on, and write down the replacement control. Pinned endpoints are a normal reason for a narrow exception. A wide exception is not.

---

### Q57. Seema shows you a £180K bill line labelled "bandwidth" that nobody predicted. Find the cause and stop it happening again.

> **The idea:** A bill line tells you what was charged, not why. Trace it from the meter to the resource to the traffic.

**Short answer:** Investigate it like a detective:

1. **Cost Management by meter:** see exactly which data transfer meters went up.
2. **Resource and tag:** find who caused it.
3. **Flow evidence** (firewall logs, NAT Gateway metrics, VNet flow logs): find why.

The usual causes are:

- **traffic between regions** (you pay);
- **internet egress** (you pay);
- **data processing** on NAT Gateway, Azure Firewall, private endpoints and Virtual WAN hubs;
- **log ingestion** that someone mistakes for bandwidth.

Traffic between zones is **free since May 2024**, so it is not the cause. Fix the architecture. Then add **budgets, anomaly alerts and tagging**, so next time you find it in days, not at the end of the month.

**Full answer:**

This is how you investigate it with Seema. The causes are a practice version, so you can train on a second bill. [Chapter 8](#az-cost) tells what happened in month 7.

1. **Cost analysis, grouped by meter subcategory and meter.** The "bandwidth" bill line split into inter-region transfer, internet egress and data processing meters.
2. **Group by resource.** The jump in inter-region traffic came from the NAT Gateway of the UK South AKS cluster and the SQL server in West Europe.
3. **Flow evidence.** Firewall and flow logs showed the UK portal's reporting service reading from a **SQL replica in West Europe** every few seconds. Someone had pointed the read-only connection string at the "nearest" replica, which was not the nearest.
4. **Other causes.** AKS nodes downloaded large container images from a public registry through NAT Gateway every time the cluster grew. Data coming in from the internet is generally free, but NAT data processing is not. Also, a debug log level in production doubled the log data.

```mermaid
pie title Illustrative breakdown of the 180K surprise
  "Inter-region SQL reads" : 92
  "NAT Gateway data processing" : 31
  "Firewall data processing" : 22
  "Internet egress from exports" : 19
  "Log ingestion mislabelled as bandwidth" : 16
```

**The fixes, one for each cause:**

| Cause | Fix | Guardrail |
|---|---|---|
| Cross-region reads | Read replica in UK South; connection strings from IaC per region | Alert on inter-region transfer per subscription |
| Image downloads through NAT | **Azure Container Registry** with private endpoint and cached images | Policy: AKS may take images only from ACR |
| Firewall processing on chatty internal traffic | Check which spoke-to-spoke traffic needs inspection. Keep inspection inside Azure (east-west) where policy requires it. | Monthly review of the biggest senders |
| Egress from exports | Compress, schedule, or move the receivers closer | Budget per product with anomaly alerts |
| Debug logging | DCR transforms (data collection rules that filter logs) and a log-level policy ([Chapter 9](#az-ops-hybrid)) | Ingestion alert per workspace |

Then comes the question of commitments. Once use is steady:

- **reservations** for certain SKUs in certain regions;
- a **savings plan** for flexible compute.

Reservations apply first, then the savings plan. Neither covers licence costs; **Azure Hybrid Benefit** does, and it adds on top of both. None of these lowers data transfer cost. That is why architecture came first.

> 🔗 **Workload deep dive:** [EA · Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts) explains how a company should run budgets, anomaly alerts and unit economics. [Chapter 8](#az-cost) shows how it works in Azure.

**What great candidates add:**
- They show cost as a **unit cost**: £ per shipment tracked, not £ per month. Then the business sees whether the jump was growth or waste.
- They check **commitments before and after**. A reservation bought for the wrong region becomes a second waste.
- They publish a **blameless cost incident review**, like an outage review.

**Red flags:**
- "Buy reservations" as the first answer to a data-transfer bill.
- Blaming traffic between availability zones. It has been free since May 2024.
- A one-time fix with no guardrail.

**Interviewer / AZ-305 scenario follow-up:** *How could you have found this in the first week, not at the end of the month?*

**Answer:**

- **Cost anomaly alerts** on each subscription;
- **budgets** per product, with forecast alerts at 80% and 100%;
- a daily cost export to a dashboard that the platform team checks.

A one-day jump in inter-region transfer would have raised an alert on day 2.

**Interviewer / AZ-305 scenario follow-up:** *A team says the firewall's data processing is "platform cost", so they should not pay it. Who is right?*

**Answer:** Both, partly. The fixed firewall cost belongs to the platform and is shared by an allocation rule. The variable processing from one team's traffic can be measured with flow logs and charged back to them.

Then that team has a reason to fix chatty designs. Write the rule in the FinOps operating model (how teams manage cost) before the argument starts.

---

"So what do I write next to the £180K?" asks Seema.

"Three words," says the candidate. "Cause, repair, alarm."

"The alarm first, please. I don't like surprises."

### Q58. Design a landing zone for AI workloads at AetherCorp: five teams want to build on Azure OpenAI and other models.

> **The idea:** Many teams using the same models need one controlled entrance. There you can check identity, limit use and see cost.

**Short answer:** Do not build a separate "AI cloud". AI apps are normal workloads in **Corp or Online landing zones**. Add a small set of **shared AI platform services**:

- model deployments in an AI subscription that the platform owns;
- **API Management as an AI gateway** in front (sign-in, token limits per team, load balancing across deployments and regions, logging);
- **private endpoints** and managed identities;
- content safety;
- **cost shown per team**.

A token is a small piece of text that the model reads or writes. Choose the region by **model availability, quota and data residency**. Check the current docs for which models and deployment types are available. It changes every month.

**Full answer:**

Without a platform, the five teams would each create their own AI resource. They would have keys in config files, their own quota, no shared guardrails and no view of cost. The platform answer:

```mermaid
flowchart LR
  subgraph lz["Team landing zones"]
    A1["Team app 1"]
    A2["Team app 2"]
  end
  subgraph aip["AI platform subscription"]
    APIM["API Management<br/>AI gateway"]
    M1["Model deployment<br/>UK South"]
    M2["Model deployment<br/>EU region"]
    CS["Content safety"]
    SRCH["AI Search<br/>per team index"]
  end
  A1 -->|"managed identity"| APIM
  A2 -->|"managed identity"| APIM
  APIM --> M1
  APIM --> M2
  APIM --> CS
  A1 --> SRCH
  APIM --> LAW["Log Analytics<br/>token usage by team"]
```

The decisions, and why:

| Concern | Decision | Why |
|---|---|---|
| Where apps live | Normal landing zones, normal policy | AI apps are apps. They need the same network, identity and operations setup. |
| Model access | Only through the **AI gateway**. Network and RBAC block direct access. | One place for sign-in, limits, logging and failover |
| Quota | The platform owns the deployments, with token limits per team at the gateway | Quota is per subscription, region and model. Sharing it fairly needs a gateway. |
| Resilience | The gateway spreads load across deployments in two regions, and retries when throttled (too many requests) | Throttling is the most common "outage" for AI apps |
| Residency | Deployment types that keep processing in the required geography for regulated data (check current options and their data processing terms) | Some deployment types send requests around the world |
| Network | Private endpoints on AI services and AI Search. Outgoing traffic goes through the firewall. | The "zero public endpoints" rule still applies (Q49) |
| Safety | The platform provides content filters and defences against prompt injection (tricking the model with text). The team tests quality. | The platform sets the minimum. The team owns quality. |
| Cost | Token use per team from gateway logs, charged to the team | AI cost grows with use, not with the number of resources |
| GPU workloads | Separate node pools or subscriptions with their own quota | GPUs are scarce and need planning for each region |

**Shared or own?** (Q45 again.) Use shared deployments for general models that many teams use. Use **own** deployments, or provisioned throughput (reserved capacity), for a tier-1 workload that needs steady delay. Do the same for regulated data with a different residency rule.

> 🔗 **Workload deep dive:** [EA · The AI platform as a paved road](#ea-data-ai/h-the-ai-platform-as-a-paved-road) covers governance: risk levels, the model register and the standard easy path. [Azure AI Playbook · Network: private by default](#azure-production/h-network-private-by-default) covers the app-level protections and private networking.

**What great candidates add:**
- They treat **429 throttling** (the "too many requests" error) as an availability problem and design for it. The gateway retries with longer waits, there are several deployments, and live users come before batch jobs.
- They log **prompts and answers carefully**: only details about each call by default, and the text only where policy allows. Prompts can contain personal data.
- They keep a **model register**: which team uses which model version. Then retiring a model does not surprise anyone.

**Red flags:**
- API keys for AI services in app settings.
- "Each team creates its own Azure OpenAI resource" with no gateway and no cost attribution.
- Not asking where prompts are processed when the data is regulated.

**Interviewer / AZ-305 scenario follow-up:** *A team's batch job uses all the tokens, and the customer chatbot is throttled. Fix it.*

**Answer:** At the gateway:

- set separate **token limits per team and per product**;
- send batch traffic to a different deployment from live traffic (or a cheaper batch option, if the model has one);
- give live traffic priority, with its own or a provisioned deployment if it is tier 1;
- alert when any team uses more than its share for 15 minutes.

**Interviewer / AZ-305 scenario follow-up:** *A model version that you need will be retired in 60 days. What does the platform do?*

**Answer:**

1. The model register shows which teams use it.
2. The platform deploys the new model next to the old one.
3. The gateway sends a small part of each team's traffic to the new model.
4. Teams run their **evaluation suites** (quality tests) against it.
5. Teams approve, and the gateway moves all traffic.
6. The old deployment is removed before the retirement date.

Without a register and a gateway, five teams find out on the same morning.

---

## Key takeaways

- **Start every answer from the requirement and the must-haves.** Then give two or three honest options and choose one.
- **Landing zones follow the ALZ design:** archetype management groups, subscription vending, policy at management group level, AVM-based accelerators. ALZ-Bicep Classic is deprecated.
- **Blueprints is running out of time:** the locks disappear on 31 January 2027. Deployment stacks with deny settings replace them.
- **DNS must be central, or it breaks:** one copy of each `privatelink` zone, DNS Private Resolver for hybrid, policy to create records.
- **One WAF, one edge, private origins.** No new Front Door classic, Application Gateway v1 or unpatched NGINX ingress.
- **Zones first, regions second, and always practise.** A DR plan that nobody has run is only a hope.
- **To investigate cost, follow meters, resources and data flows.** Traffic between regions and egress cost money; traffic between zones does not.
- **Compliance means a smaller scope, plus policy, plus proof.** A green dashboard is not an audit.
- **AI is a workload with a gateway**, not a separate cloud.

And before all of them, one small question: what has nobody told me yet?

## Sources

- Microsoft Learn, Cloud Adoption Framework: https://learn.microsoft.com/azure/cloud-adoption-framework/
- Microsoft Learn, Azure Landing Zones: https://learn.microsoft.com/azure/cloud-adoption-framework/ready/landing-zone/
- Azure Landing Zones documentation and accelerator: https://azure.github.io/Azure-Landing-Zones/
- Microsoft Learn, Azure Well-Architected Framework: https://learn.microsoft.com/azure/well-architected/
- Microsoft Learn, Azure Architecture Center: https://learn.microsoft.com/azure/architecture/
- Microsoft Learn, AZ-305 study guide: https://learn.microsoft.com/credentials/certifications/resources/study-guides/az-305
- Microsoft Learn, Azure Blueprints retirement FAQ: https://learn.microsoft.com/azure/governance/blueprints/blueprint-retirement-faq
- Microsoft Learn, Deployment stacks: https://learn.microsoft.com/azure/azure-resource-manager/bicep/deployment-stacks
- Microsoft Learn, Azure Policy effects: https://learn.microsoft.com/azure/governance/policy/concepts/effect-basics
- Microsoft Learn, DNS Private Resolver overview: https://learn.microsoft.com/azure/dns/dns-private-resolver-overview
- Microsoft Learn, Virtual WAN routing intent and policies: https://learn.microsoft.com/azure/virtual-wan/how-to-routing-policies
- Microsoft Learn, ExpressRoute FastPath: https://learn.microsoft.com/azure/expressroute/about-fastpath
- Microsoft Learn, Azure Firewall SKU comparison: https://learn.microsoft.com/azure/firewall/choose-firewall-sku
- Microsoft Learn, Front Door (classic) retirement FAQ: https://learn.microsoft.com/azure/frontdoor/classic-retirement-faq
- Microsoft Learn, Application Gateway v1 retirement: https://learn.microsoft.com/azure/application-gateway/v1-retirement
- Microsoft Learn, WAF rule set support policy: https://learn.microsoft.com/azure/web-application-firewall/ruleset-support-policy
- Microsoft Learn, AKS application routing with Gateway API: https://learn.microsoft.com/azure/aks/app-routing-gateway-api
- Microsoft Learn, Default outbound access: https://learn.microsoft.com/azure/virtual-network/ip-services/default-outbound-access
- Microsoft Learn, Storage redundancy: https://learn.microsoft.com/azure/storage/common/storage-redundancy
- Microsoft Learn, Savings plans vs reservations: https://learn.microsoft.com/azure/cost-management-billing/savings-plan/decide-between-savings-plan-reservation
- Azure data transfer pricing: https://azure.microsoft.com/pricing/details/data-transfers/
- Microsoft Learn, Key Vault access control default: https://learn.microsoft.com/azure/key-vault/general/access-control-default
- PCI Security Standards Council, PCI DSS v4.0.1: https://blog.pcisecuritystandards.org/just-published-pci-dss-v4-0-1
- Bicep documentation: https://learn.microsoft.com/azure/azure-resource-manager/bicep/
- Terraform AzureRM provider: https://registry.terraform.io/providers/hashicorp/azurerm/latest/docs
