---
title: Interview bank · Tier 3, AZ-305 architect scenarios
track: Azure Infrastructure
date: 2026-12-02
summary: Eighteen AZ-305 architect scenarios, Q41 to Q58, from designing a landing zone from scratch and migrating a single-subscription estate to DNS for forty spokes, a DR test that failed, a £180K bill, PCI, sovereignty and AI landing zones, each with model answers, red flags and hard follow-ups.
---

## In short

Tier 1 checked that you know the building blocks: management groups, VNets, storage redundancy, Bicep basics. Tier 2 checked that you can wire them together without the classic traps: private endpoint DNS, policy effects, load balancer choice, composite SLAs. **Tier 3 checks whether AetherCorp could hand you its whole Azure estate.**

These are the questions a principal architect gets in a final-round interview, and the shape of the case studies in the AZ-305 exam: a fuzzy business requirement, a set of constraints, three plausible Azure answers and one that's actually right *for this situation*. Every answer is anchored in AetherCorp's journey from a single-subscription "Wild West" to an enterprise-scale landing zone, so you can see the trade-offs land on a real organisation with real people, a real Leeds datacentre and a real £180K bill.

The 18 questions are grouped into four parts:

| Part | Questions | Theme |
|---|---|---|
| A | Q41–Q45 | Platform foundations: landing zones, migration, Blueprints, IaC at scale, shared vs dedicated |
| B | Q46–Q50 | Connectivity: hybrid with Virtual WAN, DNS at scale, the edge chain, zero public endpoints, IP exhaustion |
| C | Q51–Q54 | Resilience and place: multi-region BCDR, a failed DR test, region selection, sovereignty |
| D | Q55–Q58 | Compliance, cost and new workloads: PCI, regulated identity and network, cost forensics, AI |

Facts that change often (retirement dates, limits, SKUs) are dated or hedged. When an answer says "check the current docs", say the same in the interview: it's a sign of seniority, not weakness.

## How AZ-305 scenario answers differ

At Tier 1 the interviewer asks *what* a thing is. At Tier 2 they ask *how* it works and where it breaks. At Tier 3 they hand you a situation and watch **how you decide**. Jitendra Kaul, AetherCorp's CIO, put it this way after interviewing three candidates for your role: *"Two of them told me which Azure services they'd use. You told me what we'd stop doing, what it would cost, what could go wrong in month 3, and how we'd know."*

| Lens | Tier 2 answer | Tier 3 / AZ-305 architect answer |
|---|---|---|
| **Starting point** | Jumps to a service | Restates the requirement, names the constraints (compliance, RTO/RPO, budget, skills, existing estate) and the assumptions |
| **Options** | One answer | Two or three real options, each with a reason it could win |
| **Choice** | "It depends" | "At AetherCorp's numbers, I choose X, because Y. I'd switch to Z if this changes." |
| **Pillars** | Mentions security | Walks the Well-Architected pillars and names the trade-off between them explicitly |
| **Limits** | Assumes infinite scale | Names the hard limits and hedges the numbers ("check current limits") |
| **Path** | Draws the end state | Draws the **migration path**: waves, reversibility, what runs in parallel |
| **Operations** | Stops at deployment | Says who runs it, how it's patched, backed up, monitored and audited |
| **People** | Silent | Names who decides, who must agree and where the decision is recorded (an ADR) |

### The answer shape that works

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

> **AZ-305 exam tip:** the exam's case studies hide the deciding requirement in one sentence ("must minimise administrative effort", "must remain available if a region fails", "data must not leave the EU"). Read the requirement list twice. The wrong answers are usually *technically valid* designs that ignore that one sentence.

> **Aha!** In a live interview, steps 6 to 8 are where you win. Anyone can draw a hub and spokes. Saying "here's what breaks first, here's how we roll out without a bad night, and here's the query that proves it's working" is what principals do.

Each question has **What great candidates add** (what moves "hire" to "strong hire") and **Red flags** (what quietly ends the interview), followed by the interviewer's follow-ups.

---

## Part A · Platform foundations

### Q41. AetherCorp asks you to design an enterprise landing zone from scratch. Walk us through it.

**Short answer:** Start from the **Azure Landing Zones (ALZ) conceptual architecture** in the Cloud Adoption Framework, not from a blank page. Build the management-group hierarchy (Platform with Management, Connectivity, Identity and Security; Landing zones with Corp and Online; Sandbox; Decommissioned), deploy it with the **AVM-based accelerator** in Bicep or Terraform, put policy at management-group scope, and create workload subscriptions through **subscription vending**. Then adapt it to AetherCorp's real constraints: UK and EU residency, the Leeds datacentre, 300 engineers.

**Full answer:**

The question is really "do you know the reference, and can you adapt it without breaking it?" Start by naming the eight **design areas** of the ALZ: billing and tenant, identity and access, resource organisation, network topology and connectivity, security, management, governance, and platform automation and DevOps. Then make a decision in each, out loud.

The **resource hierarchy** follows the current ALZ reference. Microsoft added a **Security management group** in July 2025 to hold Sentinel and security tooling in a dedicated subscription; for a new build, adopt it.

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

Decisions for AetherCorp, each tied to a constraint:

| Design area | Decision | Driven by |
|---|---|---|
| Tenant and billing | One Entra tenant, one billing account, enrolment hierarchy mirrors cost centres | One company, Sunanda needs showback by product |
| Resource organisation | Subscriptions **per workload per environment**; management groups by **archetype**, not by environment | Policy differs by exposure (Corp vs Online), not by dev vs prod |
| Network | Hub-and-spoke in UK South and West Europe first; Virtual WAN evaluated when branch count grows (Q46) | Two regions, one datacentre today |
| Identity | Entra ID with PIM, no standing Owner, managed identities everywhere | Month 1's deleted resource group |
| Security | Defender for Cloud by policy, Security MG with Sentinel | Audit-ready platform |
| Management | Central workspaces, Update Manager, backup by policy ([Chapter 9](#az-ops-hybrid)) | Leeds and Azure in one baseline |
| Governance | Policy as code, allowed locations UK and EU, deny public PaaS in Corp | Residency and week 1's public storage account |
| Automation | AVM-based accelerator, deployment stacks, subscription vending | 300 engineers, 30 teams |

The accelerators: the **AVM-based Bicep** and **AVM for Platform Landing Zone in Terraform** are both GA and are the defaults. **ALZ-Bicep (Classic) is deprecated**: it was removed from the accelerator in February 2026 and its repository archives in February 2027. Don't start a new build on it.

Finally, the **path**. Week 1: management groups, policy in *audit* mode, Management and Connectivity subscriptions. Month 1: switch the critical policies (public network access, allowed locations) to *deny* with a published exemption process. Month 2 onwards: vend new subscriptions for new work, migrate the old estate in waves (Q42).

> 🔗 **Workload deep dive:** the *why* behind who sets these rules, and how exceptions are governed, is in the Enterprise Architecture track's [governance chapter](#ea-governance). The hands-on build is in [Chapter 1](#az-hierarchy-alz) and [Chapter 2](#az-governance-policy).

**What great candidates add:**
- They name **subscription vending** as the product the platform team ships: a pull request with a few parameters creates a subscription, its spoke, its budget, its RBAC and its policy archetype.
- They say **policy starts in audit**, with a dated plan to move to deny, because a deny on day one breaks every existing pipeline.
- They keep the **Sandbox** MG disconnected from the corporate network and capped by budget.

**Red flags:**
- Management groups named **Dev, Test and Prod**. It duplicates every policy and fights the archetype model.
- "We'll design our own hierarchy; ALZ is too complex." Fine if justified, but not as an opening move.
- No mention of identity, or "everyone gets Contributor on their subscription and Owner in emergencies".

**Interviewer / AZ-305 scenario follow-up:** *The security team wants separate management groups for production and non-production so they can apply stricter policy to prod. What do you say?*

**Answer:** I'd ask which policies differ. Usually it's a handful: say, SKU restrictions and diagnostic retention. Those can be **parameterised assignments** or targeted with a **resource selector** or tag condition inside the same archetype. Splitting the hierarchy by environment doubles every assignment, makes "move this app to prod" a management-group move, and drifts within months. If there's a genuinely different regulatory scope (a PCI cardholder data environment), *that* earns a child management group (Q55), because it's a different archetype, not a different environment.

**Interviewer / AZ-305 scenario follow-up:** *AetherCorp already has three subscriptions with existing policies. Do you adopt the Security management group or skip it?*

**Answer:** For a greenfield hierarchy, adopt it: it's in the current reference and gives the SOC a clean boundary. For an existing estate, it's optional, and adoption is a move of the Sentinel workspace's subscription under a new MG plus a review of which security policies should be assigned there. Low risk, but schedule it; don't do it during an audit window.

---

### Q42. AetherCorp's whole estate lives in one subscription. How do you migrate it into the new landing zone without an outage?

**Short answer:** Don't try to "convert" the old subscription. **Vend new subscriptions per workload and environment**, then move each workload in **waves**: resource moves where Azure supports them and the dependencies are simple, **redeploy from IaC** where they aren't, and re-IP where the old address space overlaps. Put the old subscription under a "legacy" management group with policies in audit mode, so you see the gaps without breaking anything, and shrink it until it can be decommissioned.

**Full answer:**

Here's what the week-1 subscription looked like: about 600 resources, 40 resource groups, production and dev side by side, one shared VNet with overlapping ranges, and nobody sure who owned half of it. Three migration techniques exist, and a good answer uses all three:

| Technique | When it fits | Watch out for |
|---|---|---|
| **Resource move** to another subscription (same tenant) | Simple, supported resource types: storage accounts, many PaaS services, VMs with their disks and NICs moved together | Not every type supports moves; some need dependent resources moved together; the region doesn't change; some services see brief downtime. Check the move-support table for every type. |
| **Redeploy from IaC and migrate data** | Anything with networking changes, anything that needs re-IP, anything you want rebuilt cleanly | Needs a data migration plan (replication, backup/restore, dual-write) and a cut-over |
| **Leave in place, govern** | Systems due for retirement within months | Put them under audit policies and a decommission date |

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

Five principles keep it outage-free:

1. **Inventory first.** Resource Graph plus tags plus a short interview with each team. Every resource gets an owner or a decommission date. Orphans (unattached disks, idle public IPs) die in wave 0, which also helps Sunanda's bill.
2. **Dependencies decide wave order**, not team politics. Shared things (DNS, identity, the data warehouse) move first or get a bridge.
3. **Network bridge during migration.** Peer the legacy VNet to the new hub so old and new can talk during cut-over. Where CIDRs overlap with Leeds or the new plan, the workload is re-IP'd during its redeploy; there's no way around that.
4. **Cut over with traffic switches, not big bangs.** Front Door origin weights or DNS changes with low TTLs, so rollback is one change.
5. **Policy in audit on legacy, deny on new.** The legacy subscription can't be made compliant overnight. Audit shows the gap; deny would break running systems.

**What great candidates add:**
- They plan the **RBAC and Key Vault references** for moved resources: managed identities may change, role assignments don't follow a moved resource, and Key Vault access must be re-granted.
- They keep **cost history** by tagging and by exporting cost data before moves, so Sunanda's month-on-month trend doesn't break.
- They mention **Azure Resource Mover** for *region* moves, distinct from subscription moves.

**Red flags:**
- "We'll just move the resource groups." Without checking move support, dependencies or network design.
- A single cut-over weekend for everything.
- Leaving prod and dev in the same new subscription "to keep it simple".

**Interviewer / AZ-305 scenario follow-up:** *A VM in the old subscription uses a Basic SKU public IP and a Basic Load Balancer. Can you just move it?*

**Answer:** Not as is, and it shouldn't still exist. Basic Load Balancer and Basic SKU public IPs were **retired on 30 September 2025**, so these are running without support and should have been upgraded already. Upgrade to Standard first (Microsoft publishes upgrade guidance and scripts), then migrate. And because new VNets now default to **private subnets** with no default outbound access (the retirement date moved to 31 March 2026), the redeployed VM needs explicit egress: NAT Gateway, the hub firewall or a load balancer outbound rule.

**Interviewer / AZ-305 scenario follow-up:** *A team refuses to migrate: "it works, don't touch it". What do you do?*

**Answer:** Make the cost of staying visible and the path easy. Their workload stays in the legacy subscription under audit policies with a published decommission date agreed by Jitendra. The platform offers a migration squad and a template. Their non-compliance shows on the same dashboard as everyone else's. In most organisations, a date plus help plus visibility moves people. Forcing it with a deny policy on day one just creates an outage with your name on it.

---

### Q43. AetherCorp's first governance attempt was built on Azure Blueprints. What do you do, and how urgent is it?

**Short answer:** **Very urgent.** Azure Blueprints retires on **31 January 2027**. New assignments and definition edits are already blocked (since 31 October 2026), assignment edits stop on 31 December 2026, and on 31 January 2027 the API goes off and **blueprint locks (deny assignments) are removed**. Migrate artifacts to **Template Specs or Bicep modules**, assignments to **deployment stacks**, locks to stack **deny settings**, and policy and RBAC artifacts to policy as code. Do it before the locks disappear, or production resources lose their protection overnight.

**Full answer:**

The timeline is the first thing to say, because it changes the plan from "nice to have" to "this quarter":

```mermaid
timeline
  title Azure Blueprints retirement, verified dates
  2026-07-31 : No new definitions or versions
  2026-10-31 : No definition edits and no new assignments
  2026-12-31 : No assignment edits
  2027-01-31 : API off and blueprint locks removed
```

Today is early December 2026, so AetherCorp can't create new blueprint assignments and has about four weeks before it can't edit existing ones. Then the map from old to new:

| Blueprint concept | Replacement | Notes |
|---|---|---|
| Blueprint definition (artifacts, versions) | **Template Specs** or Bicep modules in a registry | Versioned, stored in Azure or a registry |
| ARM template artifact | Bicep module (or the same ARM template) | Decompile with `bicep decompile` where useful |
| Policy assignment artifact | **Policy as code** at management-group scope | Same assignment, deployed by the platform pipeline |
| Role assignment artifact | RBAC in IaC | Or in the subscription-vending module |
| Blueprint assignment | **Deployment stack** at subscription or management-group scope | Stacks own the lifecycle of what they deploy |
| Blueprint lock (Read Only / Do Not Delete) | Stack **`denySettings.mode`**: `denyDelete` or `denyWriteAndDelete`, with excluded principals and actions | Settings can apply to child scopes |

Deployment stacks have been GA since May 2024 and are Microsoft's preferred replacement.

The **migration sequence** matters, because a blueprint assignment and a stack must not fight over the same resources:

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

Two subtle points:

1. **Deploy the stack with `actionOnUnmanage` set to detach** at first. If your rebuilt template forgot a resource and the stack is set to delete unmanaged resources, the first update could delete something in production.
2. **Turn on stack deny settings *before* you unassign the blueprint**, so there's no window where production has no lock at all.

**What great candidates add:**
- They know that removing a blueprint assignment **doesn't delete the resources it deployed**; it removes the blueprint's locks.
- They use **excluded principals** for the platform pipeline identity and break-glass accounts, and nothing else.
- They mention that deny settings protect against **control-plane** changes; they don't stop data-plane operations (deleting blobs, for example).

**Red flags:**
- "Blueprints is fine, it's only deprecated." It's on a dated retirement path with locks removed at the end.
- Replacing locks with classic **resource locks** everywhere and calling it done; those can be removed by any Owner.
- Mixing blueprint assignment and stack on the same resources with no plan for who wins.

**Interviewer / AZ-305 scenario follow-up:** *Why not just use Terraform instead of deployment stacks?*

**Answer:** You can, and many teams do. But Terraform state doesn't give you **deny assignments**: anyone with write access can change or delete a resource out of band, and Terraform only notices at the next plan. Stacks give an ARM-enforced lock with exclusions. A common pattern is Terraform for the platform, plus Azure Policy `denyAction` and tight RBAC for protection; or Bicep with stacks where you want the lock built in. The choice is in [Chapter 6](#az-iac); the important thing in this question is that *something* replaces the blueprint locks before 31 January 2027.

**Interviewer / AZ-305 scenario follow-up:** *A stack update with `deleteAll` just removed a production database. How did that happen, and how do you prevent it?*

**Answer:** Someone removed the database from the template (or renamed it), and the stack treated it as unmanaged and deleted it. Prevention: production stacks use **detach** by default, `delete` only with a reviewed change; `what-if` output is shown in the pull request; data resources live in a **separate stack** from compute; and backups with soft delete (Chapter 9) are the last line. Recovery: restore from the database's own point-in-time backup or soft-deleted state, then fix the template.

---

### Q44. Thirty product teams want to deploy their own infrastructure. Design the IaC platform.

**Short answer:** Treat it as a **product**: a module registry (Azure Verified Modules plus thin company wrappers), **subscription vending** for new workloads, reusable **pipeline templates** with plan or what-if in the pull request and approval before apply, **workload identity federation** so pipelines have no secrets, remote state isolated **per team per environment** with locking, and **Azure Policy as the safety net** that catches what the modules miss. The platform team owns the road; the teams drive on it.

**Full answer:**

At 30 teams, the failure modes are predictable: copy-pasted templates that drift, state files that collide (AetherCorp's month 5), secrets in pipelines, and teams who bypass everything with the portal. The design addresses each one:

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
| **Modules** | Azure Verified Modules as the base, wrapped by a small set of company modules ("aether-spoke", "aether-sql") that set secure defaults. Semantic versioning; teams pin versions; deprecation with a 90-day window. |
| **Languages** | Pick a primary language for the platform and support both for teams only if you have the people. AetherCorp's platform is Terraform; two teams with Bicep skills use Bicep modules from the same registry rules. |
| **Identity** | One **user-assigned managed identity or app registration per team per environment**, with **federated credentials** for the pipeline (managed identity as a federated credential has been GA since May 2025). Plan identities read; apply identities write to one subscription. |
| **State** | One state file per team per environment, in a platform-owned storage account with private endpoint, versioning, soft delete and blob-lease locking. Nobody but the pipeline identity has data-plane write access. |
| **Guardrails** | Policy deny for the non-negotiables (public PaaS, locations, SKUs), audit for the rest. Policy catches the portal user; modules make the right thing easy. |
| **Drift** | Nightly plan with no changes expected; drift opens an issue for the team. |
| **Provider versions** | Pin providers. AzureRM 5.0 (GA July 2026) no longer auto-registers resource providers by default and adds opt-in preflight validation during plan. Upgrade through the platform's module release, not 30 times. |

> 🔗 **Workload deep dive:** what a good what-if gate looks like in CI, including an agent that drafts but never applies, is in [Agentic SDLC Ch 7 · The what-if step in CI](#agentic-deploy-sre/h-3-the-what-if-step-in-ci).

**What great candidates add:**
- They measure the platform: **time to a new subscription**, module adoption, drift count, failed deployments by policy. A platform without metrics can't show it's helping.
- They give teams a **paved road and an escape hatch**: raw resources are allowed through AVM, with policy as the boundary, so teams aren't blocked waiting for the platform team to write a wrapper.
- They separate **platform state** (hub, DNS, policy) from team state completely. A team's mistake can't touch the hub.

**Red flags:**
- One giant state file for "all of Azure".
- A shared service principal with a client secret stored in pipeline variables.
- "We'll review every PR from every team in the platform team." That's a queue, not a platform.

**Interviewer / AZ-305 scenario follow-up:** *Two engineers ran apply at the same time and corrupted the state. What failed, and what's the recovery?*

**Answer:** Locking failed or was bypassed: usually someone ran Terraform locally with a different backend config, or forced an unlock. Recovery: restore the previous state version from blob versioning, run a plan to see the real differences, and import or remove resources until the plan is clean. Prevention: only pipelines can write state (RBAC on the storage account's data plane), one pipeline concurrency group per state file, and no local applies against shared environments.

**Interviewer / AZ-305 scenario follow-up:** *A team says the modules are too slow to change and they'll use the portal instead. What's your answer?*

**Answer:** First, fix the bottleneck: publish a contribution model so teams can raise PRs to modules, with an SLA for review. Second, the portal path still meets policy, so it's safe but not reproducible: their next DR test will show them why (Q52). Third, track portal-created resources with Resource Graph (`createdBy` via activity logs) and make it visible. Shaming doesn't work; a faster road does.

---

### Q45. Which platform services should AetherCorp share across teams, and which should each workload get its own copy of?

**Short answer:** Share what is **expensive, hard to run and naturally central** (ExpressRoute, the hub firewall, DNS, Log Analytics, Defender, the module registry). Give each workload its own copy of anything where **blast radius, noisy neighbours, quotas or compliance scope** matter more than the cost saving (Key Vault, databases, AKS clusters for critical workloads, Application Gateway for very different apps). Decide each one with the same five questions, and write it in an ADR.

**Full answer:**

The five questions: **blast radius** (if it breaks, who's down?), **noisy neighbour** (can one tenant starve others?), **limits and quotas** (does sharing hit a ceiling?), **compliance scope** (does sharing pull other systems into an audit?), and **ownership** (who's on call and who pays?).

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
| ExpressRoute and gateways | **Shared** in Connectivity | Expensive, one physical path, run by Madhuri |
| Hub Azure Firewall | **Shared**, with rule collection groups per team | One egress control point; firewall policy hierarchy lets teams own their rules |
| Private DNS zones | **Shared**, centrally | Split-brain DNS (Chapter 4) is what happens when they're not |
| Log Analytics | **Shared**, by region and purpose | Resource-context access isolates teams ([Chapter 9](#az-ops-hybrid)) |
| Key Vault | **Dedicated** per app per environment | Access policies are per vault; one leaked identity shouldn't read every secret; throttling limits are per vault |
| Databases | **Dedicated** per service | Ownership and schema independence |
| AKS | **Shared** for internal tools; **dedicated** for tier-1 customer-facing apps | Upgrades, node pools and noisy neighbours hurt tier 1 most |
| Application Gateway | Shared per environment for similar internal apps; dedicated for the customer portal | Listener and rule limits, WAF tuning per app, change blast radius |
| API Management | Shared per environment with workspaces or products per team (check current features) | Cost and a single developer portal |

**What great candidates add:**
- They mention **chargeback** for shared services: tags and allocation rules so a shared firewall's cost is split fairly ([EA · FinOps](#ea-finops/h-showback-vs-chargeback-and-the-chargeback-wars)).
- They plan for **quota limits** on shared resources (rules, listeners, backend pools, VNet links) and say "check current limits".
- They give **shared services an SLO** and an on-call owner. Shared without ownership is worse than dedicated.

**Red flags:**
- "Share everything to save money" or "dedicate everything for isolation". Both are dogma.
- A shared Key Vault for all apps.
- Not mentioning the PCI or regulated workload as a special case.

**Interviewer / AZ-305 scenario follow-up:** *Twenty teams share one Application Gateway. One team's bad rewrite rule takes it down. What now?*

**Answer:** Short term: roll back the config (it's IaC, so revert the commit). Medium term: split by **blast radius**: one gateway for the customer-facing portal, one per environment for internal apps, and config changes through a pipeline with what-if and a canary listener. Also consider Front Door rules or Application Gateway for Containers for teams that need fast-changing routes, so a single shared L7 device isn't everyone's change bottleneck.

**Interviewer / AZ-305 scenario follow-up:** *Finance wants one Log Analytics workspace per team so each team pays its own bill. Do you agree?*

**Answer:** No, I'd meet the goal another way. Ingestion can be attributed per resource and therefore per team using tags and resource-context data in cost exports, and the shared workspace can use a commitment tier that's cheaper for everyone. Per-team workspaces duplicate shared data and make incident queries slower. If finance needs exact per-team ingestion, I'd show them the `_BilledSize` by resource query before splitting anything.

---

## Part B · Connectivity, DNS and private networking

### Q46. Design hybrid connectivity between Leeds, UK South and West Europe. Would you use ExpressRoute with Virtual WAN?

**Short answer:** For AetherCorp today (one datacentre, two regions, a few dozen spokes), **ExpressRoute into customer-managed hubs** is enough, with a **site-to-site VPN as backup**. Move to **Virtual WAN Standard with secured hubs and routing intent** when the number of regions, branches or spokes makes hand-managed routing the main source of incidents. Either way, use **two ExpressRoute circuits in different peering locations** (or an ExpressRoute Metro circuit) for the resilience the business actually needs.

**Full answer:**

Start with the requirements: Leeds must reach both Azure regions privately, the VPN must stop dropping during backup windows (month 2), traffic between spokes and to the internet must be inspected, and EU workloads must stay reachable if UK South has a bad day.

Two credible designs:

| | Customer-managed hub-and-spoke | Virtual WAN Standard |
|---|---|---|
| **Routing** | You manage UDRs, gateway transit and peering | Microsoft-managed hub router; any-to-any between connected VNets, branches and ExpressRoute |
| **Inspection** | Azure Firewall or NVA in the hub, UDRs on every spoke | **Secured hub** with **routing intent**: Internet and Private policies send traffic to Azure Firewall, a supported NVA or a SaaS security service |
| **Scale point** | Fine for a handful of regions and tens of spokes | Many regions, many branches, SD-WAN partners |
| **Flexibility** | Full control: any NVA, custom routing | Some constraints: routing intent is **incompatible with static routes in the default route table that point to VNet connections**; forced-tunnel internet needs routing intent with a private policy |
| **Ops cost** | More engineering time | More platform cost; less routing toil |

AetherCorp's month-8 design moves to Virtual WAN because the business has just signed two EU manufacturing sites that need SD-WAN, and Madhuri's UDR spreadsheet has become the incident source:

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

- **Circuit diversity.** Two circuits at two peering locations survive a peering-location failure. **ExpressRoute Metro** (GA since October 2024) gives dual edge sites within one metro on one circuit, a cheaper middle ground. A single standard circuit has redundant connections but shares a peering location.
- **FastPath** is GA in all public regions and bypasses the gateway for data-path traffic to VMs; FastPath to private endpoints is limited to ExpressRoute Direct. Check current support before relying on it.
- **Global Reach** connects circuits to each other (for example, Leeds to the new EU sites through Microsoft's backbone), which can replace a private WAN link.
- **Firewall SKU**: Standard for most; **Premium** where TLS inspection or IDPS is required (the regulated workload in Q56).

**What great candidates add:**
- They make **the VPN a real backup**: BGP on both paths, with ExpressRoute preferred by route weight or AS-path, and a quarterly test that actually fails over.
- They note that **inter-region and internet data transfer are billed**, so hub-to-hub traffic and routing everything through one region show up on Sunanda's bill (Q57).
- They avoid Virtual WAN for a two-VNet estate. It's the wrong tool at that size.

**Red flags:**
- "Peering is transitive, so the spokes will talk through the hub." It isn't, without a router or firewall in the hub.
- A single ExpressRoute circuit described as "fully redundant".
- Static routes to VNet connections plus routing intent, which isn't supported.

**Interviewer / AZ-305 scenario follow-up:** *The London peering location goes down. Walk me through what happens to Leeds-to-UK South traffic.*

**Answer:** BGP sessions on circuit 1 drop. Leeds' edge routers withdraw those routes and learn the UK South prefixes via circuit 2 into the West Europe hub, then across the hub-to-hub link. Traffic flows, with extra latency and inter-region data transfer charges. If circuit 2 were also down, the VPN tunnels into the UK South hub take over. The test of the design is that this happened in the last DR drill, not in a diagram.

**Interviewer / AZ-305 scenario follow-up:** *The security team wants all internet egress from Azure to go back through Leeds' proxies. Can Virtual WAN do that?*

**Answer:** Yes, by advertising a default route from on-premises, but in a secured hub that's **forced tunnelling**, which needs **routing intent with a private routing policy**. Before agreeing, I'd challenge it: hair-pinning all egress through Leeds adds latency, makes Leeds a single point of failure for Azure workloads, and costs ExpressRoute bandwidth. Azure Firewall Premium in the hub with TLS inspection and URL filtering usually meets the same control objective.

---

### Q47. AetherCorp has 40 spokes, two regions and the Leeds datacentre. Design DNS so private endpoints resolve correctly everywhere.

**Short answer:** **Centralise** the `privatelink.*` Private DNS zones in the Connectivity subscription, linked to the hub (or a dedicated DNS VNet), never per spoke. Put **Azure DNS Private Resolver** in each hub: an **inbound endpoint** that Leeds' DNS servers conditionally forward `privatelink` zones to, and an **outbound endpoint with a forwarding ruleset** that sends `aethercorp.local` back to Leeds. Spokes use the resolver (or Azure Firewall DNS proxy) as their DNS server. Azure Policy creates each private endpoint's DNS record in the central zone automatically and **denies teams creating their own `privatelink` zones**.

**Full answer:**

Month 3's 9 a.m. outage happened because Lalit's private endpoint record lived in a zone linked to *one* VNet. Peered spokes and Leeds still resolved the public IP. The fix is one authoritative copy of each zone, and one path to it from everywhere.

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

The design, piece by piece:

| Piece | Design | Limit to know (check current limits) |
|---|---|---|
| **Private DNS zones** | One per `privatelink` namespace, in Connectivity, linked to each hub VNet | VNet links per zone are limited; linking to hubs only keeps you far below them |
| **DNS Private Resolver** | One per hub region, inbound and outbound endpoints in dedicated subnets | Endpoint subnets /28 to /24, dedicated; 5 inbound and 5 outbound endpoints per resolver; about 10k queries per second per endpoint |
| **Forwarding rulesets** | Rule `aethercorp.local.` to Leeds domain controllers; ruleset linked to hub VNets (and spokes if they don't use a central DNS server) | 1,000 rules per ruleset, 500 VNet links per ruleset, 6 target DNS servers per rule |
| **Spoke DNS settings** | Custom DNS server = resolver inbound IP or Azure Firewall DNS proxy | Firewall DNS proxy is needed if you use FQDNs in firewall network rules |
| **Record creation** | Policy (DINE) adds a `privateDnsZoneGroup` to every private endpoint, pointing at the central zone | Policy needs a role on the central zones' resource group |
| **Split-brain prevention** | Policy denies creating `privatelink.*` zones outside Connectivity | Without it, a team's local zone silently wins for their VNet |

Hybrid in the other direction matters too. Azure workloads that need `aethercorp.local` resolve via the outbound endpoint and the ruleset, so nobody runs DNS forwarder VMs in Azure any more.

> 🔗 **Workload deep dive:** why DNS behaves this way at all (TTLs, caching, recursion) is in [System Design Ch 1 · DNS, the internet's phone book](#sd-networking/h-dns-the-internet-s-phone-book). The Azure build is in [Chapter 4](#az-private-endpoints-dns).

**What great candidates add:**
- They mention **multi-region**: if each region has its own resolver but the zones are global resources linked to both hubs, a private endpoint in West Europe resolves from UK South too, which is what DR needs (Q52).
- They know the **zone-per-service-namespace** list is long and changes; they deploy it from the ALZ policy library, not by hand.
- They keep **Leeds' conditional forwarders** pointing at *two* inbound endpoints (one per region) for resilience.

**Red flags:**
- Linking every zone to every spoke "to be safe". It works until it doesn't, and it's unmanageable at 40 spokes.
- DNS forwarder VMs in every spoke.
- Leeds forwarding `database.windows.net` (the public zone) instead of the `privatelink` zone, which breaks resolution for every Azure SQL server that *isn't* AetherCorp's.

**Interviewer / AZ-305 scenario follow-up:** *A team's app in a spoke still resolves the public IP of a storage account that has a private endpoint. What do you check, in order?*

**Answer:** First, the spoke's DNS server setting: is it the resolver or firewall, or still Azure default DNS (which would only work if the zone were linked to the spoke)? Second, the record: does the central zone have the A record, or did the DINE policy fail? Third, a rogue zone: does a `privatelink.blob.core.windows.net` zone exist linked to that spoke, without the record? Fourth, client caching: the app or OS may have cached the public answer. `nslookup` from inside the spoke answers the first three in a minute.

**Interviewer / AZ-305 scenario follow-up:** *Why not just use Azure Firewall DNS proxy instead of the resolver?*

**Answer:** You can use it for spokes, and you must if firewall network rules use FQDNs. But Leeds still needs an inbound path that's resilient and doesn't depend on firewall changes, and Azure still needs an outbound path to `aethercorp.local`. A common pattern is spokes pointing at the firewall's DNS proxy, which forwards to the resolver's inbound endpoint; Leeds pointing at the resolver directly.

---

### Q48. Design the edge for AetherCorp's customer portal: Azure Front Door, Application Gateway and AKS. Where does the WAF go, and how do you stop people bypassing Front Door?

**Short answer:** **Front Door Premium** at the global edge with the **WAF** (DRS 2.2 is now GA on Front Door), reaching the origin over **Private Link** so the origin has no public endpoint. Behind it, a regional L7 tier on AKS: **Application Gateway v2** or **Application Gateway for Containers**, or the AKS **Gateway API** ingress. Run **one** WAF in the request path for internet traffic, at Front Door, unless there's a specific reason for a second. Lock the origin with Private Link (preferred) or the `AzureFrontDoor.Backend` service tag plus the `X-Azure-FDID` header check.

**Full answer:**

Month 4's mistake was Traffic Manager in front of an L7 app, then WAF at every layer, so every false positive had to be tuned twice and nobody knew which one blocked a request. The design that replaced it:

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

The choices, with dates that matter:

- **Front Door Standard or Premium, not classic.** Front Door (classic) retires on 31 March 2027 and hasn't accepted new profiles since August 2025. Premium is needed for Private Link origins and managed WAF rule sets.
- **Application Gateway v2 only.** v1 was retired on 28 April 2026; remaining v1 gateways have no SLA or support.
- **Do you even need Application Gateway?** If the only job is TLS and path routing into AKS, Front Door Private Link to an internal load balancer or a Private Link Service in front of the AKS ingress can be enough. Keep Application Gateway when you need regional L7 features (mutual TLS to the origin, regional WAF for internal callers, rewrite rules that must stay in-region). Check current Front Door Private Link origin support for each origin type.
- **Application Gateway for Containers (AGC)** is the Kubernetes-native alternative: GA, Gateway API driven, and its **WAF went GA in November 2025 with DRS 2.1 only**.
- **AKS ingress.** The app routing add-on's managed NGINX stopped receiving patches on **30 November 2026**, following the upstream Ingress-NGINX retirement. The successor on AKS is app routing **Gateway API on Istio** with managed Gateway API CRDs (GA in April 2026). If AetherCorp's clusters still run managed NGINX, that's a migration item now.

**One WAF, deliberately placed.** Front Door's WAF sees every internet request, with geo-filtering, bot protection and rate limits at the edge. A second WAF on Application Gateway adds latency, double tuning and confusing blocks. Add it only when traffic reaches Application Gateway from *somewhere other than Front Door* (internal callers, partners over ExpressRoute) that also needs inspection.

**Stopping bypass:** Private Link origins mean there's no public IP to bypass. Where the origin must stay public, restrict inbound to the `AzureFrontDoor.Backend` service tag **and** check the `X-Azure-FDID` header for your profile's ID; the tag alone allows *anyone's* Front Door.

> 🔗 **Workload deep dive:** the regional L7 tier in depth is in [System Design Ch 2 · Application Gateway v2: regional L7](#sd-load-balancing/h-application-gateway-v2-regional-l7). AetherCorp's full edge story is in [Chapter 5](#az-load-balancing).

**What great candidates add:**
- They chain **health probes** so that Front Door marks a region unhealthy when the *app* is unhealthy, not just when the gateway answers.
- They keep **TLS end-to-end**, with certificates in Key Vault and managed identities on the gateways.
- They mention **DRS 2.2** and the N, N-1, N-2 support policy for WAF rule sets, and plan upgrades.

**Red flags:**
- Traffic Manager in front of Front Door "for extra resilience" (two global DNS-and-proxy layers that fight).
- Public AKS API server and public ingress "because Front Door is in front".
- Allowing the Front Door service tag without the header check.

**Interviewer / AZ-305 scenario follow-up:** *Customers in Germany report intermittent 403s after a WAF rule update. How do you investigate?*

**Answer:** Front Door WAF logs in Log Analytics, filtered by the client region and action Block, grouped by rule ID. Usually one managed rule matches a legitimate pattern (a JSON body or a cookie). Fix with a scoped **exclusion** for that rule and field, deployed through IaC after testing in Detection mode on a staging endpoint. If there were two WAFs, check both, which is the argument for having one.

**Interviewer / AZ-305 scenario follow-up:** *Why not Front Door straight to AKS with no Application Gateway at all?*

**Answer:** That's a valid simplification, and often the right one: Front Door Premium with Private Link to an internal load balancer fronting the Gateway API ingress. You lose regional WAF for non-Front-Door traffic and some Application Gateway features, and you gain one less hop, one less bill and one less thing to patch. I'd choose it unless a requirement says otherwise.

---

### Q49. Jitendra wants "zero public endpoints" for AetherCorp's Corp landing zones. Design it, and tell me what can't be private.

**Short answer:** Every PaaS service uses **private endpoints** with **public network access disabled**, enforced by **deny policy**; ingress only through **Front Door Premium with Private Link** or an internal Application Gateway; egress only through the **hub firewall** or **NAT Gateway**; admin access through **Bastion** with PIM; build agents and runners **inside the VNet**; DNS as in Q47. What stays public by design: **Front Door's edge itself, Microsoft Entra ID, the ARM control plane** and some management endpoints, which are protected by identity rather than network.

**Full answer:**

"Zero public endpoints" is a good north star and a dangerous slogan. The architect's job is to make it precise: **no workload data plane is reachable from the internet, except through one controlled ingress.**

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
| VMs | No public IPs; new VNets default to **private subnets** since the default outbound access retirement (31 March 2026) | Policy deny on public IP association to NICs |
| Egress | UDR 0.0.0.0/0 to the hub firewall, or NAT Gateway for simple cases | Subnet route tables in IaC; policy audit for subnets without a route table |
| Ingress | Front Door Premium Private Link, or internal Application Gateway reached over ExpressRoute | Only the edge subscription may create public IPs |
| Admin | Bastion, PIM-activated roles, no RDP or SSH from the internet | Policy deny on NSG rules allowing 3389 or 22 from any |
| CI/CD | Self-hosted runners or managed agent pools in the VNet; OIDC to Azure | Data-plane deployments (Key Vault secrets, blob uploads, SQL schema) happen from inside |
| Monitoring | Azure Monitor Private Link Scope; Arc Private Link Scope for Leeds | Careful: AMPLS changes DNS for monitoring endpoints across every VNet that uses those zones |

Two technical traps:

1. **Private endpoint routes.** A private endpoint injects a /32 route. To force its traffic through the firewall, set the subnet's `privateEndpointNetworkPolicies` to enable route tables, and use a UDR **at least as broad as the VNet prefix**: a 0.0.0.0/0 route doesn't override the /32.
2. **Key Vault defaults.** With control-plane API version **2026-02-01 or later**, new vaults default to Azure RBAC. Older control-plane API versions retire on 27 February 2027. Pipelines that create vaults with access policies need updating.

> 🔗 **Workload deep dive:** the service-level side, getting each data store off the internet, is in [Services Ch 10 · Step 4: get the data stores off the internet](#services-security/h-step-4-get-the-data-stores-off-the-internet).

**What great candidates add:**
- They say what "zero public" **costs**: private endpoint hourly and data charges, firewall processing, runners to operate, and slower developer onboarding. Then they say why it's still worth it for Corp.
- They separate **Corp** (no public) from **Online** (public ingress via Front Door only) archetypes.
- They plan the **exemption process**: some services or features don't support private endpoints, or need a public endpoint for a Microsoft-managed integration.

**Red flags:**
- "Service endpoints are the same as private endpoints." They aren't: the public endpoint stays, restricted to the subnet.
- Forgetting the pipeline: Microsoft-hosted agents can't reach private data planes.
- Claiming Entra ID or ARM can be made private.

**Interviewer / AZ-305 scenario follow-up:** *A developer's deployment fails with 403 when uploading a blob, but the ARM deployment of the storage account succeeded. Why?*

**Answer:** The ARM call goes to the public control plane, which is fine. The blob upload goes to the storage **data plane**, which now only accepts traffic via the private endpoint. The pipeline agent is outside the VNet. Move that step to a runner inside the VNet, or deploy the content as part of the app's own startup from inside.

**Interviewer / AZ-305 scenario follow-up:** *Does zero public endpoints protect you from data exfiltration?*

**Answer:** Partly. It stops inbound reach, but an attacker inside can still copy data to *their own* storage account over the internet. Add **egress control** (firewall FQDN allow-lists, no 0.0.0.0/0 to the internet without inspection), policy that denies cross-tenant replication on storage, and Defender alerts for unusual data access.

---

### Q50. AetherCorp's AKS spokes have run out of IP addresses, and the ranges overlap with Leeds. Recover without a rebuild weekend.

**Short answer:** Stop the bleeding by **adding non-overlapping address space** to the affected VNets (VNets can take additional prefixes, and peerings must be **synced** afterwards), and move AKS pod IPs off the VNet with **Azure CNI Overlay**, the migration target for **kubenet, which retires on 31 March 2028**. Then fix the root cause with a real **IP address management plan**: a non-overlapping supernet per region agreed with Leeds, allocated by the subscription-vending process. For ranges that truly overlap and can't change, use NAT or Private Link to publish services, never routing.

**Full answer:**

Month 2's crisis came from three habits: every team picked `10.0.0.0/16` "because the portal suggested it", AKS used flat Azure CNI where every pod took a VNet IP, and nobody asked Leeds which ranges it used. Recovery happens in three horizons:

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

- **Add address space.** You can add prefixes to a VNet that is peered. After the change, the peering must be **synced** so the remote side learns the new prefix. New subnets go in the new range. Existing resources stay where they are.
- **Azure CNI Overlay.** Pods get IPs from a private overlay CIDR that isn't part of the VNet, so a 100-node cluster with 30 pods each no longer needs 3,000 VNet IPs, only the node IPs. Azure CNI powered by Cilium is GA and is the AKS Automatic default. Migrating a cluster's network plugin has supported in-place paths for some combinations; check the current docs, and prefer new node pools or a blue-green cluster for tier 1.
- **Private endpoints consume IPs too.** Budget a dedicated subnet for them; dozens per spoke is normal.
- **IP address management.** Agree supernets per region with Leeds (for example, UK South in one /14, West Europe in another, never overlapping on-premises), allocate spoke ranges from the vending process, and record them in one source of truth. Azure Virtual Network Manager has an IPAM capability for this; check its current status.

> **Watch out!** **IP exhaustion and quota exhaustion are different problems** with similar symptoms ("can't scale"). A cluster that won't add nodes might be out of subnet IPs, or out of regional **vCPU quota** for that VM family. Check both before redesigning the network.

**What great candidates add:**
- They size subnets for **upgrades**: AKS surge nodes during upgrades need spare IPs. A subnet that's 95% full blocks upgrades, not just growth.
- They treat overlapping ranges with partners or acquisitions as **permanent**: publish services through **Private Link Service** or NAT, so overlap never needs to be routed.
- They track **IP utilisation as a metric** with an alert at 70%.

**Red flags:**
- "Delete the VNet and recreate it with a bigger range" for a live production VNet.
- Using `100.64.0.0/10` or public ranges in VNets without understanding the routing consequences.
- Forgetting that changing a pod network model changes how network policies and firewall rules see pod traffic.

**Interviewer / AZ-305 scenario follow-up:** *Leeds uses 10.0.0.0/8 for everything and can't change. What address space do you give Azure?*

**Answer:** Something outside it that's also RFC 1918, such as a block from `172.16.0.0/12`, after checking that Leeds and partner networks don't use it. If even that isn't possible, carve from `192.168.0.0/16` for small spokes and use overlay for pods. The real answer is a conversation with Madhuri and the Leeds network team, recorded as an ADR, because this decision outlives everyone in the room.

**Interviewer / AZ-305 scenario follow-up:** *A spoke overlaps with an acquired company's network that must connect next month. Options?*

**Answer:** Re-IP the smaller side if it's cheap. If not, connect via **Private Link Service** for the handful of services they need, or a NAT on the firewall or an NVA, so each side sees the other through translated addresses. Don't try to route overlapping prefixes; it fails in ways that only appear under load.

---

## Part C · Resilience, regions and sovereignty

### Q51. Design multi-region BCDR for AetherCorp's tier-1 logistics portal: RTO 1 hour, RPO 5 minutes.

**Short answer:** **Zones first, regions second.** Run the portal zone-redundant in UK South (the cheapest big win, and inter-zone data transfer has been free since May 2024). For the regional failure, a **warm standby** in a second region: **Front Door** for traffic, **Azure SQL failover groups** for the database, **GZRS storage**, IaC to scale the standby up, and a **tested, automated runbook**. Active-active only if the business pays for it and the data model allows it. Prove the RTO with drills, and publish a composite SLA calculated honestly.

**Full answer:**

Start by turning the numbers into consequences. RTO 1 hour means the failover decision plus execution must fit in 60 minutes, so a human can't spend 40 of them deciding. RPO 5 minutes rules out daily backups as the recovery path for the database, and needs asynchronous replication with a measured lag.

| Tier | UK South (primary) | Second region (warm) | RPO and RTO contribution |
|---|---|---|---|
| Edge | Front Door Premium, global | Same profile, second origin group member | Failover by health probe in seconds to minutes |
| App | AKS across 3 zones | AKS cluster at minimum size, scaled by runbook | Scale-up time is in the RTO |
| Database | Azure SQL Business Critical, zone-redundant | **Failover group** secondary | Async geo-replication; measure lag, which is the real RPO |
| Blobs | **GZRS** | Secondary copy | Async; **geo priority replication** gives block blobs an RPO of 15 minutes or less, which doesn't meet 5 minutes, so critical documents also go via the app's own replication or the database |
| Secrets | Key Vault | Key Vault per region, deployed by IaC | Secrets synced by pipeline, not by hand |
| Messaging | Service Bus Premium | Geo-replication or paired namespace (check current features) | Design for in-flight messages |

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

**Which second region?** The paired region (UK West for UK South) gives sequential platform updates and prioritised recovery, but check that every service and SKU you need is there, and its zone support and capacity. AetherCorp's EU customers make **West Europe** a candidate for the EU portal's standby, which raises residency questions (Q54). Region selection is Q53.

**Composite SLA, honestly.** Using clearly labelled *example* percentages: if Front Door is 99.99%, the AKS tier 99.95%, and SQL 99.99% in a serial chain, the single-region composite is about 99.99 × 99.95 × 99.99, roughly **99.93%**, lower than any single component. With two independent regions behind Front Door, the regional part becomes 1 − (1 − 0.9993)², which is very high on paper, but only if failover actually works and the regions don't share a dependency. Look up the current published SLAs for each service before putting numbers in a contract.

> 🔗 **Workload deep dive:** the DR ladder from backup-restore to active-active, and how to choose, is in [System Design Ch 11 · The DR ladder](#sd-multi-region/h-the-dr-ladder-five-strategies-from-cheap-to-bulletproof). The Azure build with AetherCorp's month-6 outage is in [Chapter 7](#az-bcdr).

**What great candidates add:**
- They ask what **"down" means for the business**: can customers read shipment status but not create shipments? A read-only degraded mode is often cheaper than full active-active.
- They name **shared dependencies** that break region independence: a single Entra app registration is fine (global), but a single ACR, a single Key Vault, or DNS records in one region aren't.
- They put **regional capacity** in the plan: reserve capacity or use capacity reservations for the standby, because in a real regional outage everyone fails over to the same place.

**Red flags:**
- "GRS storage gives us DR." It gives a copy, not a running application.
- An RTO that has never been measured.
- Active-active on a database that can't handle multi-region writes without conflicts.

**Interviewer / AZ-305 scenario follow-up:** *The CFO says the warm standby costs too much. What's the cheapest design that still meets RTO 1 hour?*

**Answer:** **Pilot light**: the database replica and the network running, compute deployed at zero or near zero, and IaC plus pre-built images to scale up. Whether it meets 1 hour depends on measured scale-up time and on regional capacity during a real event, so it needs a drill and probably capacity reservations for the critical node pools. If the drill shows 90 minutes, the business chooses: pay for warm, or accept 90.

**Interviewer / AZ-305 scenario follow-up:** *How do you decide when to fail over? Who presses the button?*

**Answer:** Write the decision rules in advance: for example, "if the primary region's health is red for 15 minutes and Microsoft hasn't given an ETA under 30 minutes, fail over." The on-call incident commander (Payal's rota) has the authority without waking the CIO. Automate everything after the decision. Automatic failover for the database is possible with failover groups, but for a tier-1 app with an RPO, many teams prefer a human decision to avoid flapping on a transient blip.

---

### Q52. AetherCorp's first full DR test failed: the portal came up in the second region but couldn't serve traffic for 4 hours. Run the post-mortem.

**Short answer:** Run it **blameless**, reconstruct the timeline, find **every** contributing cause (not just the first), and turn each into a design fix with an owner and a date. In AetherCorp's test the causes were classic: **private DNS** zones not linked to the secondary region's hub, a **Key Vault** firewall that only allowed the primary's subnets, **vCPU quota** in the second region too low to scale, and a **managed identity** with no role on the secondary database. The real finding: the DR environment had been built once by hand and never redeployed from IaC.

**Full answer:**

The timeline, reconstructed from activity logs and the war-room chat:

| Time | Event | Contributing cause |
|---|---|---|
| 00:00 | Failover started, SQL failover group switched | Worked as designed |
| 00:12 | Pods crash-looping: can't fetch secrets | Key Vault network rules list only UK South subnets |
| 00:55 | Key Vault rule fixed by hand | No IaC for DR Key Vault rules |
| 01:10 | App can't reach SQL: resolves public IP | Private DNS zones linked to UK South hub only |
| 01:50 | Zone links added | DNS design was single-region (Q47) |
| 02:05 | Login failures from app to SQL | Secondary SQL had no role for the app's managed identity |
| 02:40 | Cluster can't scale past 6 nodes | Regional vCPU quota never raised |
| 03:30 | Quota increase approved | Request process took 50 minutes |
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

Every one of those blockers has the same root: **the second region wasn't a deployment of the same code**. It was a copy someone built in month 6 and nobody touched again. The fixes:

1. **Deploy both regions from the same IaC, every release.** Key Vault rules, zone links, RBAC and node pool sizes are parameters of the region, not hand edits.
2. **DNS zones linked to both hubs**, by the platform module.
3. **Role assignments for managed identities** on both databases, in the app's IaC.
4. **Quota raised in advance** and checked by a scheduled job, plus **capacity reservations** for the minimum node count.
5. **A failover runbook that's code**: scale, switch, verify, with each step timed.
6. **Drill every quarter**, alternating a planned failover with an unannounced game day on non-prod.

Report to Jitendra in one page: "RTO target 1 hour, measured 4 hours 5 minutes, five causes, all fixable in six weeks, next drill on this date." Executives forgive a failed test. They don't forgive a failed test that's hidden.

> 🔗 **Workload deep dive:** runbooks, split brain and failback are in [System Design Ch 11 · Failover and failback](#sd-multi-region/h-failover-and-failback-runbooks-split-brain-and-who-presses-the-button).

**What great candidates add:**
- They count **"time to detect a blocker"** separately from "time to fix", because the first is about observability in the secondary region (is the monitoring baseline deployed there too? See [Chapter 9](#az-ops-hybrid)).
- They test **failback**, not just failover. Many teams can get to the second region and then can't get home without data loss.
- They make DR **part of the definition of done** for infrastructure changes: a new dependency isn't done until it's in both regions.

**Red flags:**
- A post-mortem that names a person.
- Stopping at the first cause ("it was DNS").
- "We'll test again next year."

**Interviewer / AZ-305 scenario follow-up:** *How would you catch these problems without running a full DR test?*

**Answer:** Continuous checks: a nightly job that runs a **what-if** for the secondary region and fails on drift; Resource Graph queries that compare RBAC, zone links and Key Vault rules between regions; a synthetic transaction from inside the secondary spoke that resolves DNS, fetches a secret and opens a database connection. These catch about 80% of DR failures cheaply. The drill catches the rest, especially the human ones.

**Interviewer / AZ-305 scenario follow-up:** *Azure Site Recovery is used for the six legacy VMs in the portal. What else would you check in their recovery plan?*

**Answer:** **Boot order** (database before app), **re-IP or same-IP** strategy in the target VNet, DNS updates for their names, scripts in the recovery plan that fix connection strings, and that **test failover** runs into an isolated VNet regularly. ASR replicates the VMs; it doesn't make the application consistent unless the recovery plan does.

---

### Q53. A new product line needs its own Azure footprint. How do you choose the region or regions?

**Short answer:** Filter, then rank. **Filter** by hard constraints: data residency and compliance, **service and SKU availability** (including availability zones and any AI models you need), and **capacity**. **Rank** what's left by latency to users and to Leeds, the DR partner region, price differences, and sustainability. Record it as an ADR, because moving regions later is a migration.

**Full answer:**

Most region choices are made by default ("UK South, because that's where we are") and regretted later when a service, a SKU or a zone isn't there. A principal makes the decision explicit:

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
| **Service availability** | Is every service, SKU and feature available? | A GPU VM family or an AI model deployment type may exist in some regions only |
| **Availability zones** | Does the region have zones, and does each service support zone redundancy there? | Not every region has zones; check each one |
| **DR partner** | Is there a paired region, and is it acceptable? | Some newer regions have no pair; you then choose a DR region yourself and own the replication |
| **Capacity and quota** | Can we get the vCPU and service quota we'll need in a year? | Ask early; some regions are constrained for certain families |
| **Latency** | To users, to Leeds and to dependencies | Logistics users in Germany and the Netherlands: West Europe or Germany West Central |
| **Price** | Same SKU, different price per region | Differences can be significant; compare in the pricing calculator |
| **Data transfer** | Will this region talk constantly to another region? | Inter-region transfer is billed; co-locate chatty dependencies (Q57) |
| **Sustainability** | Does the business report carbon by region? | Use Microsoft's emissions reporting to compare |

**What great candidates add:**
- They pick regions **per workload**, not per company. The finance system and the AI service can sensibly live in different regions.
- They check the **roadmap**: a region getting zones next year, or a service retiring, changes the answer.
- They consider **non-paired DR**: with object replication, SQL failover groups and IaC, you can choose any secondary region that meets residency, not only the pair.

**Red flags:**
- Choosing by price alone.
- Assuming every region has availability zones.
- Putting the app in one region and its database in another "for cost".

**Interviewer / AZ-305 scenario follow-up:** *UK South is capacity-constrained for the VM family you need. What are your options?*

**Answer:** Request quota early and use **on-demand capacity reservations** for what's critical; choose an alternative VM family with similar performance; use a second UK or EU region if residency allows; or design for flexible SKUs (AKS node pools with several sizes, or node auto-provisioning). Then put "capacity" on the risk register so it isn't a surprise during a DR event.

**Interviewer / AZ-305 scenario follow-up:** *The paired region for your chosen primary doesn't offer a service you rely on. Does that rule the region out?*

**Answer:** Not automatically. Pairing gives sequential updates and recovery priority, but your DR region can be any region that meets residency and has the services. You lose some platform-managed geo-replication defaults (GRS goes to the pair), so you replicate at the app or service level instead and test it.

---

### Q54. A German manufacturing customer requires that its data stays in the EU, under EU-controlled keys, with no operator access without approval. Design for it.

**Short answer:** Put the customer's workload in a **dedicated landing zone** under a "sovereign" policy archetype: **allowed locations restricted to EU regions**, EU-paired or explicitly chosen EU DR regions, **customer-managed keys** in **Key Vault Managed HSM** in the EU, **Customer Lockbox** for support access, logs and backups in EU workspaces and vaults, and a review of every **global service** in the path. For stronger requirements, look at Microsoft's sovereign offerings and confidential computing, and check the current docs and contracts: this area changes fast.

**Full answer:**

Translate the requirement into **controls you can evidence**:

| Requirement | Control | Evidence |
|---|---|---|
| Data stays in the EU | Policy **deny** on locations outside EU regions for this archetype; storage redundancy whose secondary is also in the EU | Policy compliance, resource inventory by region |
| Logs and backups stay in the EU | Log Analytics workspace and Recovery Services vaults in EU regions ([Chapter 9](#az-ops-hybrid)) | Workspace and vault locations |
| Keys under customer control | **Customer-managed keys** for storage, SQL and disks, in **Managed HSM** in an EU region; key rotation and revocation runbooks | Key Vault logs, CMK configuration |
| No operator access without approval | **Customer Lockbox** for Microsoft support access | Lockbox request history |
| Data in use protected (if required) | **Confidential computing** (confidential VMs or containers) | Attestation reports |
| No surprise data flows | Review of global services in the path | ADR listing each and its data handling |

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

The hard part is **global services**. Front Door, Microsoft Entra ID, and some management and monitoring features are global or have their own data-handling rules. For each one, document what data it processes, where, and whether that's acceptable. Front Door, for example, terminates TLS at edge locations worldwide unless restricted; for strict cases, a regional Application Gateway as the only ingress may be the right trade-off.

Microsoft also publishes the **EU Data Boundary** commitments and offerings aimed at sovereign requirements (sovereign landing zone guidance and sovereign cloud offerings for specific countries). Their scope, names and availability have been changing, so check the current docs and involve legal before you promise anything in a contract.

> 🔗 **Workload deep dive:** residency as a system design constraint (home regions, routing by user, residency-aware replication) is in [System Design Ch 11 · Data residency and sovereignty](#sd-multi-region/h-data-residency-and-sovereignty).

**What great candidates add:**
- They separate **residency** (where data is stored) from **sovereignty** (who can be compelled to access it, and who controls keys and operations). They're different promises.
- They plan **key revocation** as a real scenario: if the customer revokes the key, the service stops. That needs a runbook and a contract clause.
- They notice that **Leeds isn't in the EU**, so any data flow back to Leeds (reporting, support tools) needs to be checked.

**Red flags:**
- "Azure regions in the EU, done."
- Using platform-managed keys and calling it "customer control".
- Ignoring support access and telemetry.

**Interviewer / AZ-305 scenario follow-up:** *The customer asks for GRS storage for durability. Is that a problem?*

**Answer:** Only if the paired region is outside the allowed area. For most EU regions, the pair is also in the EU, but check the specific pair. If it's a problem, use ZRS in the primary plus **object replication** to a chosen EU region, or keep GRS only where the pair is acceptable. Durability: GZRS and GRS are designed for 16 nines, ZRS for 12, so ZRS plus a backup in a second EU region is usually more than enough.

**Interviewer / AZ-305 scenario follow-up:** *How do you prove to the customer's auditor that nothing ever left the EU?*

**Answer:** Policy compliance history showing the location deny was in force, a Resource Graph inventory by region, diagnostic settings proving logs go only to EU workspaces, Key Vault logs for the CMK, Lockbox history, and the ADR covering global services. Export it monthly as an evidence pack, not on demand during the audit.

---

## Part D · Compliance, cost and new workloads

### Q55. AetherCorp will start taking card payments. Use Azure Policy to make PCI DSS compliance continuous, not an annual scramble.

**Short answer:** First **shrink the scope**: put the cardholder data environment (CDE) in **dedicated subscriptions** under a **PCI child management group**, with its own network segment, so the rest of AetherCorp stays out of scope. Then assign the **PCI DSS v4 regulatory compliance initiative** (check the current built-in name) plus your own **deny** policies for the technical non-negotiables, **DINE** for diagnostics and Defender, **`denyAction`** to stop deletion of critical resources, and **exemptions with expiry dates**. Feed it all into Defender for Cloud's regulatory compliance view and export evidence monthly. Policy covers the technical controls; it doesn't replace the process ones.

**Full answer:**

PCI DSS **v4.0.1** (June 2024) is the current version; v4.0 retired at the end of 2024, and the 51 future-dated requirements became mandatory on **31 March 2025**. So the controls must already be in place, not "planned".

The policy design, by effect:

| Effect | Use in the CDE | Examples |
|---|---|---|
| **deny** | Things that must never exist | Public network access on data services, public IPs on VMs, non-EU/UK locations, TLS below 1.2, storage without secure transfer |
| **denyAction** | Protect against deletion | Block `delete` on diagnostic settings, key vaults and the firewall policy in the CDE |
| **deployIfNotExists** | Things that must always exist | Diagnostic settings to the security workspace, Defender plans, AMA and DCRs, backup |
| **modify** | Fix tags and simple properties | Add `pci-scope: cde` tag, enforce minimum TLS where supported |
| **audit / auditIfNotExists** | Visibility while you fix | Encryption with customer-managed keys, vulnerability findings |
| **manual** | Process controls you attest | Quarterly access reviews, policy documents |

Remember the evaluation order: **disabled, then append and modify, then deny, then audit**, and **auditIfNotExists and deployIfNotExists run after the resource provider succeeds**; `denyAction` is evaluated last.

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

**Scope reduction** is the biggest lever, and it's an architecture decision, not a policy one: tokenise card data at the edge with a payment provider so most of AetherCorp never sees a card number; keep the CDE to the smallest set of services; and segment it with its own spoke and firewall rules that are reviewed like code.

> 🔗 **Workload deep dive:** how policy and exceptions are governed as an organisation, including who approves an exemption, is in the Enterprise Architecture [governance chapter](#ea-governance). The policy mechanics are in [Chapter 2](#az-governance-policy).

**What great candidates add:**
- They say clearly that **a green dashboard isn't PCI compliance**. The initiative maps policies to requirements, but many requirements are about people and process. A Qualified Security Assessor decides.
- They treat **exemptions as first-class**: in IaC, with a reason, an owner and an **expiry date**, reviewed monthly.
- They version policy initiatives and roll them out **audit first, deny second**, with a staged rollout across subscriptions.

**Red flags:**
- Putting the CDE in the same subscription as everything else.
- Citing PCI DSS v3.2.1, which retired in March 2024.
- Exemptions with no expiry.

**Interviewer / AZ-305 scenario follow-up:** *The dashboard says 100% compliant, but the assessor finds an issue. How?*

**Answer:** Several ways. The policy may evaluate a **control-plane** property while the issue is in the **data plane** or the guest OS (a weak cipher in an app config, a local admin account). The resource may sit outside the assigned scope (a CDE dependency in a non-PCI subscription). Or the requirement is a process one. The fix is a coverage map: each requirement, the control that meets it, how it's evidenced, and which ones aren't policy-checkable.

**Interviewer / AZ-305 scenario follow-up:** *A team needs a public endpoint in the CDE for a payment provider callback. What do you do?*

**Answer:** Route it through the approved ingress: Front Door Premium or Application Gateway with WAF, mutual TLS or signed callbacks, IP restrictions to the provider's published ranges, in the CDE's edge subnet. If a direct public endpoint is truly unavoidable, a time-boxed, scoped exemption approved by Akhil, with compensating controls documented. Never a blanket exemption for the subscription.

---

### Q56. Design identity and network for a regulated workload: AetherCorp's new customs-declaration service, which handles government data.

**Short answer:** **Identity:** Microsoft Entra ID with **PIM** for just-in-time roles, **Conditional Access** requiring compliant devices and phishing-resistant MFA for admins, **break-glass accounts** excluded and monitored, **managed identities** for every service and **workload identity federation** for pipelines (no secrets), and **Key Vault with RBAC**. **Network:** a dedicated spoke, private endpoints only, **Azure Firewall Premium** with TLS inspection and IDPS for egress, NSGs and flow logs, admin access through Bastion from privileged access workstations. Prove it with logs in the security workspace.

**Full answer:**

Regulated means three things in practice: **least privilege you can prove**, **network paths you can draw**, and **logs you can hand to an auditor**.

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

- **No standing privilege.** Owner and Contributor on the regulated subscriptions are eligible-only through PIM, with approval and a maximum duration. Reader is the only standing role.
- **Phishing-resistant MFA** (FIDO2 or certificate-based) for every privileged role, enforced by Conditional Access with authentication strengths.
- **Continuous access evaluation** helps revoke sessions quickly on critical events (user disabled, password reset, high risk), but check which resources and conditions it covers.
- **Workload identities:** managed identities for runtime; **federated credentials** for GitHub or Azure DevOps pipelines. Managed identity as a federated identity credential has been GA since May 2025, including cross-tenant use without secrets, which is handy for a supplier tenant.
- **Entitlement reviews:** Entra Permissions Management retired in November 2025; CIEM capabilities now live in **Defender for Cloud**. Use those plus Entra access reviews for quarterly evidence.
- **Key Vault:** RBAC authorisation (the default for new vaults created with control-plane API 2026-02-01 or later), purge protection on, private endpoint only.
- **Databases:** Entra-only authentication, no SQL logins.

**Network decisions:**

- A **dedicated spoke** with its own firewall rule collection group, reviewed by Akhil.
- **Azure Firewall Premium** for egress: TLS inspection and signature-based IDPS (Premium is the SKU with these; Standard isn't enough here). Note that Premium throughput with IDPS and TLS inspection on is lower than headline numbers; check the current performance docs and load-test.
- **No inbound from the internet** except through the approved edge, if the service needs it at all.
- **Flow logs** to the security workspace, retained per the regulator's rules.

The deep identity design is covered in the [Security and Identity track](#sec-story).

**What great candidates add:**
- They design the **break-glass path** and test it: two cloud-only accounts, excluded from Conditional Access, with alerts on every sign-in.
- They separate **who can change the network** from **who can deploy the app**: different PIM roles, different approvers.
- They say how they'd **prove** it: PIM activation logs, Conditional Access sign-in logs, firewall logs, all in Sentinel.

**Red flags:**
- Service principals with client secrets in pipeline variables.
- "Admins use their normal accounts with MFA."
- Firewall Standard for a workload that requires TLS inspection.

**Interviewer / AZ-305 scenario follow-up:** *A supplier's tenant must call one API in this service. How do you grant access without creating guest users with broad rights?*

**Answer:** A multi-tenant app registration or a cross-tenant **federated identity credential**, so the supplier's workload gets a token for exactly one app role on the API. The API checks the role and the tenant ID. No guest users, no shared secrets, and access is revoked by removing one credential.

**Interviewer / AZ-305 scenario follow-up:** *TLS inspection breaks the government API's certificate pinning. What now?*

**Answer:** Exclude that FQDN from TLS inspection in the firewall policy (inspection bypass for the specific destination), keep IDPS and FQDN filtering on, and document the compensating control. Pinned endpoints are a normal reason for a narrow bypass; a broad bypass is not.

---

### Q57. Sunanda shows you a £180K bill line labelled "bandwidth" that nobody predicted. Find the cause and stop it happening again.

**Short answer:** Treat it as forensics: **Cost Management by meter** to see exactly which data-transfer meters spiked, then **resource and tag** to find who, then **flow** evidence (firewall logs, NAT Gateway metrics, VNet flow logs) to find why. The usual causes are **inter-region traffic** (billed), **internet egress** (billed), **data processing** on NAT Gateway, Azure Firewall, private endpoints and Virtual WAN hubs, and **log ingestion** mistaken for bandwidth. Inter-zone traffic is **free since May 2024**, so it's not the culprit. Fix the architecture, then put in **budgets, anomaly alerts and tagging** so the next one is caught in days, not at month-end.

**Full answer:**

Here's the forensic path Sunanda and you followed in month 7:

1. **Cost analysis, grouped by meter subcategory and meter.** The bill line "bandwidth" split into inter-region transfer, internet egress, and data processing meters.
2. **Group by resource.** The inter-region spike traced to the UK South AKS cluster's NAT Gateway and the West Europe SQL server.
3. **Flow evidence.** Firewall and flow logs showed the UK portal's reporting service reading from a **SQL replica in West Europe** every few seconds: someone had pointed the read-only connection string at the "nearest" replica, which wasn't.
4. **Other contributors.** AKS nodes pulled large container images from a public registry through NAT Gateway on every scale-out (internet ingress is generally free, but NAT data processing isn't), and a debug log level in production doubled ingestion.

```mermaid
pie title Illustrative breakdown of the 180K surprise
  "Inter-region SQL reads" : 92
  "NAT Gateway data processing" : 31
  "Firewall data processing" : 22
  "Internet egress from exports" : 19
  "Log ingestion mislabelled as bandwidth" : 16
```

**The fixes, each mapped to a cause:**

| Cause | Fix | Guardrail |
|---|---|---|
| Cross-region reads | Read replica in UK South; connection strings from IaC per region | Alert on inter-region transfer per subscription |
| Image pulls through NAT | **Azure Container Registry** with private endpoint and cached images | Policy: AKS image sources limited to ACR |
| Firewall processing on chatty internal flows | Review which spoke-to-spoke flows need inspection; keep east-west inspection where policy requires it | Monthly review of top talkers |
| Egress from exports | Compress, schedule, or move consumers closer | Budget per product with anomaly alerts |
| Debug logging | DCR transforms and log-level policy ([Chapter 9](#az-ops-hybrid)) | Ingestion alert per workspace |

Then the commitments question: once usage is stable, **reservations** for specific SKUs in specific regions and a **savings plan** for flexible compute. Reservations apply first, then the savings plan, and neither covers licence costs (that's **Azure Hybrid Benefit**, which stacks with both). None of these fixes data transfer, which is why architecture came first.

> 🔗 **Workload deep dive:** how budgets, anomaly alerts and unit economics should work organisationally is in [EA · Budgets, forecasts and anomaly alerts](#ea-finops/h-budgets-forecasts-and-anomaly-alerts). The Azure mechanics are in [Chapter 8](#az-cost).

**What great candidates add:**
- They express cost as a **unit cost**: £ per shipment tracked, not £ per month, so the business sees whether the spike was growth or waste.
- They check **commitments before and after**: a reservation bought for the wrong region becomes a second waste line.
- They publish a **blameless cost incident review** like an outage review.

**Red flags:**
- "Buy reservations" as the first answer to a data-transfer bill.
- Assuming traffic between availability zones is the cause; it's been free since May 2024.
- No guardrail, just a one-off fix.

**Interviewer / AZ-305 scenario follow-up:** *How would you have caught this in the first week instead of at month-end?*

**Answer:** **Cost anomaly alerts** on each subscription, **budgets** with forecast alerts at 80% and 100% per product, and a daily cost export to a dashboard that the platform team looks at. A one-day spike in inter-region transfer would have fired on day 2.

**Interviewer / AZ-305 scenario follow-up:** *A team argues the firewall's data processing is "platform cost" and shouldn't be charged to them. Who's right?*

**Answer:** Both, partly. The firewall's fixed cost is platform overhead, shared by an allocation rule. Variable processing driven by one team's traffic can be attributed by flow logs and charged back, which gives that team a reason to fix chatty designs. Write the rule down before the argument, in the FinOps operating model.

---

### Q58. Design a landing zone for AI workloads at AetherCorp: five teams want to build on Azure OpenAI and other models.

**Short answer:** Don't build a separate "AI cloud". AI apps are ordinary workloads in **Corp or Online landing zones**, plus a small set of **shared AI platform services**: model deployments in a platform-owned AI subscription, fronted by **API Management as an AI gateway** (authentication, per-team token limits, load balancing across deployments and regions, logging), **private endpoints**, managed identities, content safety, and **cost attribution per team**. Region choice is driven by **model availability, quota and data residency**. Check the current docs for model and deployment-type availability: it changes monthly.

**Full answer:**

The five teams would otherwise each create their own AI resource with keys in config, their own quota, no shared guardrails and no cost visibility. The platform answer:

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

Decisions, and why:

| Concern | Decision | Why |
|---|---|---|
| Where apps live | Normal landing zones, normal policy | AI apps are apps; they need the same network, identity and ops baseline |
| Model access | Through the **AI gateway** only; direct access denied by network and RBAC | One place for auth, limits, logging and failover |
| Quota | Platform-owned deployments with per-team token limits at the gateway | Quota is per subscription, region and model; sharing it fairly needs a gateway |
| Resilience | Gateway load-balances across deployments in two regions, with retry on throttling | Throttling is the most common "outage" for AI apps |
| Residency | Deployment types that keep processing in the required geography for regulated data (check current options and their data-processing terms) | Some deployment types route requests globally |
| Network | Private endpoints on AI services and AI Search; egress through the firewall | Zero public endpoints still applies (Q49) |
| Safety | Content filters and prompt-injection defences at the platform, evaluation by the team | The platform sets the floor; the team owns quality |
| Cost | Token usage by team from gateway logs, charged back | AI cost scales with usage, not with resources |
| GPU workloads | Separate node pools or subscriptions with explicit quota | GPU capacity is scarce and needs planning per region |

**Shared or dedicated?** (Q45 again.) Shared deployments for general-purpose models used by many teams; **dedicated** deployments or provisioned throughput for a tier-1 workload that needs predictable latency, or for regulated data with a different residency rule.

> 🔗 **Workload deep dive:** the governance side (risk tiering, the model register, AI as a paved road) is in [EA · The AI platform as a paved road](#ea-data-ai/h-the-ai-platform-as-a-paved-road). The app-level guards and private networking are in [Azure AI Playbook · Network: private by default](#azure-production/h-network-private-by-default).

**What great candidates add:**
- They treat **429 throttling** as an availability problem and design for it: retries with backoff at the gateway, multiple deployments, and priority for interactive over batch.
- They log **prompts and responses carefully**: metadata by default, content only where policy allows, because prompts can contain personal data.
- They keep a **model register**: which team uses which model version, so a model retirement doesn't surprise anyone.

**Red flags:**
- API keys for AI services in app settings.
- "Each team creates its own Azure OpenAI resource" with no gateway and no cost attribution.
- Ignoring where prompts are processed when the data is regulated.

**Interviewer / AZ-305 scenario follow-up:** *A team's batch job is consuming all the tokens and the customer chatbot is throttled. Fix it.*

**Answer:** At the gateway: separate **token limits per team and per product**, and route batch to a different deployment (or a batch-priced option, if available for that model) from interactive traffic. Interactive gets priority and a dedicated or provisioned deployment if it's tier 1. Then add an alert when any team uses more than its share for 15 minutes.

**Interviewer / AZ-305 scenario follow-up:** *A model version you depend on is being retired in 60 days. What does the platform do?*

**Answer:** The model register shows which teams use it. The platform deploys the successor model alongside, the gateway routes a small percentage of each team's traffic to it, and teams run their **evaluation suites** against it. Teams sign off, the gateway shifts traffic, and the old deployment is removed before the retirement date. Without a register and a gateway, this is five teams finding out on the same morning.

---

## Key takeaways

- **Start every answer from the requirement and its non-negotiables**, then give two or three honest options and choose.
- **Landing zones follow the ALZ reference**: archetype management groups, subscription vending, policy at management-group scope, AVM-based accelerators. ALZ-Bicep Classic is deprecated.
- **Blueprints is out of time**: locks disappear on 31 January 2027. Deployment stacks with deny settings are the replacement.
- **DNS is central or it's broken**: one copy of each `privatelink` zone, DNS Private Resolver for hybrid, policy for records.
- **One WAF, one edge, private origins**, and no new Front Door classic, Application Gateway v1 or unpatched NGINX ingress.
- **Zones first, regions second, drills always.** A DR plan that hasn't been run is a hope.
- **Cost forensics follows meters, resources and flows.** Inter-region and egress cost money; inter-zone doesn't.
- **Compliance is scope reduction plus policy plus evidence**, and a green dashboard isn't an audit.
- **AI is a workload with a gateway**, not a separate cloud.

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
