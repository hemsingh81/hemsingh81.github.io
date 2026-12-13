---
title: Ch 9 · Azure DevOps multi-stage YAML pipelines
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath closed the classic release road that let an unapproved hotfix reach production with a stored secret, using multi-stage YAML, deployment strategies, extends templates with required template checks, environments, approvals and checks, workload identity federation and the 2027 issuer retirement, Managed DevOps Pools, Key Vault-linked secrets and masking limits, .NET caching and test results, Container Apps canaries and App Service slots, and a GitHub Actions comparison.
---

## In short

A **pipeline** is a promise about how code reaches production. A **classic release pipeline** keeps that promise in a definition that anyone with edit rights can quietly change. A **multi-stage YAML pipeline** keeps the *steps* in Git, where they're reviewed like code, and keeps the *gates* on the **resources** the pipeline touches, where only the resource owners can change them. That split is the whole idea of this chapter.

The pieces, from code to production:

1. **Stages, jobs and steps.** A YAML pipeline is a list of **stages** (build, test, deploy to staging, deploy to production). Each stage holds **jobs**, which run on one agent, and each job runs **steps** (scripts and tasks) in order.
2. **Deployment jobs** are jobs that target an **environment**. They record deployment history, and they run a **strategy**: `runOnce`, `rolling` (virtual machines only) or `canary`, each with lifecycle hooks for deploying, routing traffic, watching and rolling back.
3. **Templates** let one team own the shape of every pipeline. An **includes** template pastes steps in. An **extends** template wraps the whole pipeline, and a **required template** check makes Azure Pipelines refuse to use a protected resource unless the pipeline extends the approved template.
4. **Protected resources** (environments, service connections, agent pools, variable groups, secure files and repositories) carry **approvals and checks**: approvals, branch control, business hours, Invoke Azure Function, Invoke REST API, Query Azure Monitor alerts, required template, evaluate artifact and exclusive lock. They live outside the YAML, so editing the pipeline can't remove them.
5. **Service connections** with **workload identity federation** let a pipeline exchange a short-lived token for Azure access, with no stored secret. The **Azure DevOps issuer** for these connections was deprecated on 1 July 2026 and **retires on 1 July 2027**; convert to the **Microsoft Entra issuer**.
6. **Agents** run the jobs: **Microsoft-hosted** (fresh, public, nothing to patch), **Managed DevOps Pools** (Microsoft-run, in your virtual network, your images, a fresh agent every time by default) or **self-hosted** (yours to patch and secure).
7. **Secrets** that must exist come from **variable groups linked to Key Vault**. Masking in logs is a best effort, not a control: it doesn't mask substrings, encodings or pieces of structured secrets.

ParcelPath's rule after this chapter: **no human and no pipeline edit can put code in production. Only a run of the approved template, from a protected branch, through an environment whose checks the platform team owns, with a federated identity scoped to one resource group.** Emergency changes use the same path, faster, never a side door.

> 🔗 **Deep dive:** the identity mechanics of federation (issuer, subject, audience, client assertion) are taught once in [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else). Deployment strategies in general (blue-green, canary, feature flags) are in [Zero-downtime deployments](#services-deployments). Infrastructure pipelines with what-if and deployment stacks are in [Azure Pipelines: Bicep with what-if and a Deployment Stack](#az-iac/h-azure-pipelines-bicep-with-what-if-and-a-deployment-stack). This chapter is about the application pipeline that a .NET team owns.

## The hotfix that skipped the queue

### Day one: a freeze that lived in a calendar invite

You arrived on **Tuesday 1 December 2026**, in the run-up to ParcelPath's **peak change freeze**, which starts with peak week on **Tuesday 15 December**. The freeze was announced the way it had been every year: an email from **Shirish Kamble**, a calendar block called "PEAK FREEZE: fixes only, CAB approval", and a pinned message in the engineering channel. In the run-up, the house rule was already "fixes only, each with a change record and two approvers".

Nothing in Azure DevOps knew about any of it.

**Tushar Jadhav**, who owns Azure DevOps and the Container Apps environments, had spent two years moving services to YAML. Of ParcelPath's 40 services, 31 had YAML pipelines. Nine still deployed through **classic release pipelines**: both App Service apps, `retailer-portal` and `returns-api`, and seven Container Apps services, including `retailer-config-api`. "They work, and nobody wants to touch them before peak," he told you on your first afternoon. It was a reasonable position. It was also the gap.

### What ParcelPath was running

The YAML services looked healthy on paper, but each team had copied a pipeline from another team, so 31 pipelines had 31 slightly different shapes. Some deployed through environments with approvals; some from a plain job with no environment at all. The classic estate was older and much more permissive:

- **`retailer-config-api`**, which serves each retailer's branding, returns address and notification settings, deployed to Azure Container Apps through a classic release with three stages: Dev, UAT and Production.
- The release used a service connection called **`azure-prod-legacy`**: an app registration with a **client secret**, holding **Contributor on the whole production subscription**, with "Grant access permission to all pipelines" ticked.
- The same secret had been copied into a variable group called `legacy-deploy`, because a script in another pipeline ran `az login --service-principal` and needed it.
- In March 2025, during an outage, someone had added a **hotfix fast lane**: a continuous-deployment trigger on the Production stage for artefacts from any `hotfix/*` branch, with pre-deployment approvals switched off "for now". The person had since left. The fast lane stayed.

```mermaid
flowchart LR
  subgraph Classic["Classic release: retailer-config-api"]
    CI["Classic build<br/>any branch, no PR needed"]
    Dev["Stage: Dev"]
    UAT["Stage: UAT<br/>approval required"]
    Prod["Stage: Production<br/>approvals off since 2025"]
  end
  Dev2["Developer pushes<br/>hotfix/branding-leak"] --> CI
  CI -->|"main artefacts"| Dev
  Dev --> UAT
  UAT --> Prod
  CI -->|"hotfix/* fast lane,<br/>auto-trigger"| Prod
  Prod -->|"azure-prod-legacy,<br/>client secret, Contributor"| App["Azure Container Apps<br/>retailer-config-api"]
```

*Two roads into production. The UAT road had an approval; the fast lane had none, and the freeze rules existed only in people's calendars.*

### Wednesday 2 December, 16:40: the fast lane

On your second morning, a retailer's tracking page showed **another retailer's logo and returns address**. At 10:21 Sumedha switched the branding feature flag off, which hid the leak but didn't fix it. The cause, a singleton cache that captured a scoped `DbContext`, is the crisis of [Ch 3](#net-aspnetcore). The code fix was one line, and Devika wanted branding back before the evening traffic.

A developer on the retailer integrations team made the one-line change on a branch called `hotfix/branding-leak` and pushed it at 16:18. There was no pull request, because the fast lane didn't need one. The classic build ran, and the fast lane did exactly what it was built to do. At **16:40**, the fix was in production. No one reviewed it. No one approved it. No one was asked.

It worked. That was the frightening part. (The rest of that week is in [the ParcelPath story](#net-story); the one-page pipeline decisions are in the [cheat sheet](#net-cheatsheet).)

```mermaid
timeline
  title Wednesday 2 December, the hotfix that skipped the queue
  section Morning
    09.58 : Scale-out, the branding leak begins
    10.21 : Branding flag off, leak hidden
  section Afternoon
    16.18 : hotfix/branding-leak pushed, no pull request
    16.27 : Classic build succeeds
    16.40 : Fast lane deploys to Production, no approval
    17.05 : Branding flag back on, no wrong logos
  section Evening
    17.20 : Tushar sees a production deployment with no change record
    19.10 : The fast lane and its 2025 history found
    21.30 : Harshad finds the client secret in a variable group
```

*A correct fix, two weeks before the freeze, that no human approved. Next time the same road would carry whatever was pushed to it.*

### Wednesday evening: reconstructing the path

You, Tushar and **Harshad Vyas**, the security engineer, spent the evening reconstructing how the fix had reached production. Four findings made the room quiet.

1. **Nobody could say who had switched off the Production approval.** Azure DevOps **auditing was off**, which is the default. The release definition's own history showed the change in March 2025, by an account that no longer existed.
2. **The secret was everywhere it shouldn't be.** `azure-prod-legacy` held a client secret with Contributor on the production subscription, and the same value sat in a variable group that four pipelines could read. Any of them could have deployed anything anywhere in production.
3. **The freeze was not a control.** No check anywhere knew the dates or the "fixes only" rule. Even on the YAML services, the same push would have been stopped only where an environment happened to have an approval.
4. **It was a near miss, not a success.** ParcelPath's wiki page on hotfixes said "branch from the last release tag". The developer happened to branch from `main`. Had they followed the wiki, the artefact would have been built from the 14 November tag and silently rolled back three weeks of changes, through a road with no gate.

At Thursday's review, **Prachi Naik** asked the question everyone was thinking: "If I'd been asked to ship that fix, I'd have used the fast lane too. It's in the wiki. How were they supposed to know?" She was right. The developer had followed a path the system offered. The fix was to stop offering it.

> **Aha!** In a classic release, the approvals are part of the **pipeline definition**, so anyone who can edit the release can remove them. In YAML, approvals and checks belong to the **resource** (the environment, the service connection), so editing the pipeline can't remove them. That's the difference between a gate and a suggestion.

### The plan: close the road now, migrate in January

**Shirish** wanted every classic release gone before peak. You argued against it, and he agreed after one question: "Is rewriting nine deployment pipelines two weeks before peak a change?" It was, and a risky one. So the plan had two parts.

**By Friday 4 December (no application changes):**

1. Turn on **auditing** and stream it to Log Analytics.
2. **Take production rights away from classic releases**: delete `azure-prod-legacy`, the `legacy-deploy` group and the client secret; classic releases keep Dev and UAT only.
3. **Disable creation of new classic build and release pipelines.**
4. Give every service a production **environment** owned by the platform team, with **approvals, branch control, a freeze check, business hours and an exclusive lock**, and a **workload identity federation** connection on a **user-assigned managed identity**, scoped to one resource group.
5. For the nine classic services, a thin YAML **production-only pipeline** that takes the artefact the classic build produced and deploys it through that environment. Every service now has one road to production.

**January, after peak (the migration):**

6. Publish one **extends template**, `service.v1.yml`, with a **required template** check on every production service connection.
7. Migrate the nine services to full YAML pipelines, two a week, starting with `retailer-config-api`.
8. Move private-network deploy jobs to the **Managed DevOps Pool** `parcelpath-managed-pool` and retire the three long-lived self-hosted agent VMs.

The proper cache fix from Ch 3 went through the new production-only pipeline for `retailer-config-api` under an emergency change: from `main`, through a pull request, with two approvers, in business hours. Nobody had to remember any of those rules; the environment enforced them. That pipeline, grown into the January template, is what this chapter builds.

## How it works under the hood

### A pipeline in one picture

Think of a YAML pipeline as a **recipe card** that a kitchen follows. The card (the YAML) says what to cook and in what order. The kitchen (Azure Pipelines) decides which cook (agent) does each part. The health inspector's rules (checks on protected resources) are pinned to the fridge and the oven, not written on the card, so a cook can't cross them out.

```mermaid
flowchart TB
  subgraph Run["One pipeline run"]
    subgraph S1["Stage: Build"]
      J1["Job: build_and_test<br/>agent: Microsoft-hosted"]
    end
    subgraph S2["Stage: staging"]
      J2["Deployment job<br/>environment: retailer-config-staging"]
    end
    subgraph S3["Stage: Production"]
      J3["Deployment job<br/>environment: retailer-config-prod"]
    end
  end
  Git["Azure Repos, main"] --> S1
  S1 -->|"pipeline artefact"| S2
  S2 --> Gate["Checks on the<br/>production environment"]
  Gate --> S3
  S3 --> Web["Azure Container Apps<br/>retailer-config-api"]
```

*Stages run in order by default; jobs inside a stage run in parallel unless they depend on each other. Every stage that touches a protected resource waits for that resource's checks.*

The key facts:

- A **stage** is the unit of approval. Before a stage starts, Azure Pipelines collects every protected resource the stage uses and runs all their checks. A stage either runs fully or not at all.
- A **job** runs on one agent, so steps in a job share a file system. Jobs pass files through **pipeline artefacts** and values through **output variables**.
- A **step** is a script (`script`, `bash`, `pwsh`) or a **task** (`DotNetCoreCLI@2`, `AzureCLI@2`), a packaged action with versioned inputs.
- A **deployment job** is a special job that targets an **environment**. It records history against that environment, and it doesn't check out source by default: you add `checkout: self` if you need it. The `deploy` hook downloads the pipeline's artefacts automatically.

### Compile time and run time

Most YAML confusion comes from not knowing *when* something is evaluated. There are three moments:

| Syntax | Evaluated | Typical use |
|---|---|---|
| `${{ parameters.x }}`, `${{ if }}`, `${{ each }}` | **Compile time**, before the run starts, when templates are expanded | Shaping the pipeline: which stages exist, which steps are allowed |
| `$[ variables.x ]`, `$[ dependencies... ]` | **Run time**, when a job or stage is about to start | Conditions and values from earlier jobs |
| `$(x)` | **Run time**, just before a task runs, by text substitution | Passing values to task inputs and scripts |

**Template expressions** are the security tool. Because they run before anything executes, a template can inspect the steps a pipeline author passed in and refuse or rewrite them. A pipeline author can't use a run-time variable to change the shape, because the shape was fixed before the variable existed. That's why ParcelPath's template takes **typed parameters** (`string` with an allowed list, `boolean`, `stepList`) and never raw strings that end up as pipeline structure.

> **Watch out!** `$(var)` inside a `${{ }}` expression is just text at compile time. And a pipeline variable that's "settable at queue time" can be changed by anyone who can queue a run. Keep anything that decides *where* code goes (environment, service connection, pool) as a template parameter with a fixed list of values, never as a queue-time variable.

### Environments and deployment jobs

An **environment** is a named target, such as `retailer-config-prod` or `tracking-prod`. It can be an empty shell that only records history, or it can hold **resources**: Kubernetes namespaces or virtual machines. For Container Apps and App Service, ParcelPath uses empty environments: the deployment happens through a service connection, and the environment exists to carry **history and checks**.

Each deployment job records which run, which commit and which artefact reached the environment. On Wednesday night, the question "what is in production right now, and which commit is it?" took forty minutes for the classic release. For a YAML service, it was one page.

> **Interview tip:** when someone says "environments are just labels", correct them gently. The environment is the **protected resource** the checks hang on, and the **deployment record** an auditor asks for. A pipeline that deploys from a plain job with no environment has no gate and no history.

### Strategies: runOnce, rolling and canary

A deployment job runs one **strategy**, and each strategy runs **lifecycle hooks**:

- `preDeploy`: prepare (for example, warm caches or check prerequisites).
- `deploy`: put the new version in place. Artefacts download here automatically.
- `routeTraffic`: send traffic to the new version.
- `postRouteTraffic`: watch it (smoke tests, alerts, error rates).
- `on: failure` and `on: success`: roll back, or promote and clean up.

| Strategy | What it does | Where it really works | ParcelPath use |
|---|---|---|---|
| `runOnce` | Runs every hook once, then success or failure | Any target, including Container Apps and App Service through a service connection | Every service; canary logic written inside the hooks |
| `rolling` | Updates a fixed number or percentage of targets per iteration (`maxParallel`) | **Virtual machine resources only** | Not used (no VMs) |
| `canary` | Runs `preDeploy` once, then repeats `deploy`, `routeTraffic`, `postRouteTraffic` for each value in `increments`, exposing `strategy.increment` and `strategy.action` | Designed around Kubernetes manifests (`KubernetesManifest` with `strategy.action`) | Not used directly; the same idea is built with `runOnce` and Container Apps revisions |

The built-in `canary` strategy is most useful with AKS, where the Kubernetes manifest task understands `deploy`, `promote` and `reject`. For Container Apps and App Service, ParcelPath writes the canary in a `runOnce` job: deploy a new revision with no traffic, route 10% to it in `routeTraffic`, watch in `postRouteTraffic`, then promote in `on: success` or restore in `on: failure`. The hooks give you the structure; the platform's traffic-splitting gives you the mechanism.

```mermaid
flowchart LR
  Pre["preDeploy<br/>pin 100 percent to stable"] --> Dep["deploy<br/>new revision, 0 percent"]
  Dep --> Route["routeTraffic<br/>10 percent to new"]
  Route --> Post["postRouteTraffic<br/>smoke test and alerts, 10 minutes"]
  Post --> Ok{"Healthy?"}
  Ok -->|"yes"| Succ["on success<br/>100 percent to new"]
  Ok -->|"no"| Fail["on failure<br/>100 percent to stable"]
```

*The `runOnce` hooks used as a canary on Azure Container Apps. A failure in any hook runs `on: failure`, which restores the stable revision.*

> 🔗 **Deep dive:** canaries that judge themselves on metrics, and why a canary can be blind to a small segment of traffic, are covered in [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) and [Q943. Canary blind to a 0.4% card scheme](#sa-m19/h-q943-canary-blind-to-a-0-4-card-scheme).

### Templates: includes and extends

Templates come in two kinds, and the difference matters for security:

- An **includes** template is pasted in. `- template: templates/dotnet-build-test.yml` drops those steps where the line is. It's reuse, not control: the pipeline author decides whether to include it.
- An **extends** template wraps the whole pipeline. The pipeline file says `extends: template: service.v1.yml@templates` and passes **parameters**. The template decides the stages, the jobs, the pools, the checks it relies on and which user steps are allowed. It's like inheritance: the pipeline can fill in the blanks the template offers, and nothing else.

An extends template can:

- **Iterate** over user-supplied steps with `${{ each }}` and drop or rewrite any it doesn't allow (inline scripts in deploy stages, for example).
- **Inject** steps before and after the user's steps in every job: credential scanning, SBOM generation, test-result publishing.
- **Restrict** logging commands for user steps with `target: commands: restricted` and `settableVariables`, so a step that prints attacker-controlled text can't set variables for later steps.
- **Fix** pools and environments to an allowed list with typed parameters.

Pin the template repository to a **tag** (`ref: refs/tags/v1.4.0`), not a branch, so a change to the template doesn't silently change every pipeline. Upgrades become a pull request per service.

### Required templates: making the template mandatory

A template is only a control if pipelines can't avoid it. The **required template** check does that. You add it to a **protected resource**, usually the production **service connection** or the production **environment**, naming the repository, the ref and the template path. When a stage uses that resource, the check passes only if the pipeline **extends** that template. A pipeline that deploys with a hand-written job fails the check, however correct its YAML looks.

> **Watch out!** The required template check applies only when the pipeline uses `extends`. An `includes` of the same file doesn't satisfy it. And if the check names `refs/heads/main` of the template repository, anyone who can push to that branch controls every production deployment. Protect the template repository's branches as tightly as production itself.

### Protected resources: who owns the gate

Every gate in Azure Pipelines hangs on a **protected resource**:

| Resource | Example at ParcelPath | Typical checks |
|---|---|---|
| Environment | `retailer-config-prod` | Approvals, branch control, business hours, freeze function, exclusive lock |
| Service connection | `sc-retailer-config-prod` | Required template, branch control |
| Agent pool | `parcelpath-managed-pool` | Required template, branch control |
| Variable group | `retailer-config-prod-kv` | Approvals or branch control, so only production runs can read it |
| Secure file | Signing certificate | Approvals |
| Repository | `pipeline-templates` | Branch control for pipelines that check it out |

Resources also have **pipeline permissions**: which pipelines may use them at all. "Grant access permission to all pipelines" makes the resource usable by every pipeline in the project, including ones created next year. ParcelPath turns it off everywhere and authorises each pipeline explicitly, so the first run of a new pipeline against production waits for a resource administrator to approve its use.

### Approvals and checks, in the order they run

Checks don't run in a random order. Azure Pipelines groups them into five categories and runs them in this sequence, in creation order within each category:

1. **Static checks**: branch control, required template, evaluate artifact.
2. **Pre-check approvals**.
3. **Dynamic checks**: approval, Invoke Azure Function, Invoke REST API, business hours, Query Azure Monitor alerts.
4. **Post-check approvals**.
5. **Exclusive lock**.

```mermaid
sequenceDiagram
  participant P as Pipeline run
  participant S as Static checks
  participant A as Approvals
  participant D as Dynamic checks
  participant L as Exclusive lock
  participant J as Production stage
  P->>S: branch is refs heads main, extends service.v1
  S-->>P: pass, or the stage fails at once
  P->>A: two approvers from release-approvers
  A-->>P: approved, requester excluded
  P->>D: freeze function, business hours, alerts
  D-->>P: re-evaluated until pass or timeout
  P->>L: request the environment lock
  L-->>P: granted to the latest run
  P->>J: start deployment job
```

*Static checks fail fast, so nobody is asked to approve a run from the wrong branch. The lock is last, so a run doesn't hold the environment while it waits for people.*

What each check is for:

- **Approvals.** Named users or groups. One member of a group is enough. You can **stop requesters from approving their own runs**, set **instructions** and a **timeout**, and approvers can **defer** an approval to a later time. The approver list is fixed when checks start.
- **Branch control.** A comma-separated list of allowed branches in full form (`refs/heads/main,refs/heads/release/*`). It can also require that the branch is **protected** (has at least one branch policy) and decide what happens when protection status is unknown. It checks the branch of every repository resource in the run, so a pipeline can't sneak in code from an unprotected repository.
- **Business hours.** The stage waits for a time window. If the stage hasn't started when the window ends (held up by another check), the check is withdrawn and re-evaluated the next day.
- **Invoke Azure Function** and **Invoke REST API.** Your own logic, called with a body you define (pipeline variables included), with a success criterion on the response. Run them synchronously with a "time between evaluations" for simple yes-or-no checks, or asynchronously with a callback for long workflows. ParcelPath's **freeze check** is an Azure Function.
- **Query Azure Monitor alerts.** Passes only if none of the chosen alert rules is firing. Useful before a production stage: don't deploy into an incident.
- **Required template** and **evaluate artifact** (container image policies), both static.
- **Exclusive lock.** One run at a time per resource; see the next section.

Every check has a timeout. If checks haven't all passed by then, the stage is skipped (approvals) or failed (branch control). A **resource administrator can bypass** an approval, business hours, Invoke Azure Function or Invoke REST API check while it's waiting, for example during an emergency; the checks panel records who bypassed it. That's ParcelPath's break-glass, and why "resource administrator" on a production environment is a role for three named people, not a team.

> **Mini-challenge:** a run from `feature/x` reaches the production stage. The environment has branch control (`refs/heads/main`), a two-person approval and business hours. It's 22:00. Which check do people see first, and how long does the run wait?
>
> <details><summary>Answer</summary>
>
> Nobody sees anything. Branch control is a static check and runs first; it fails at once, the stage fails, and no approver is notified. That's the point of the ordering: people are only asked about runs that could legally deploy. If the branch had been `main`, the approvers would be asked next, and after approval the run would wait for business hours to begin the next morning.
>
> </details>

### Exclusive lock and lockBehavior

Two runs deploying to the same environment at once is how you get half a release. The **exclusive lock** check makes a resource usable by one stage at a time. How the queue behaves is set in YAML with **`lockBehavior`**, on the pipeline or on a stage:

- **`runLatest`** (the default when the lock check exists and you don't say otherwise): only the **latest** run gets the lock; older waiting runs are cancelled. Good for "always deploy the newest commit".
- **`sequential`**: every run gets the lock in turn. Good when each run must deploy, for example one migration per run.

> **War story:** a team at another company set an exclusive lock on production and didn't set `lockBehavior`. During a busy afternoon, three merges queued three runs. `runLatest` cancelled the first two, which was fine for the code, but the first run carried a database migration that the third run's code needed. The third run deployed code against an old schema. **Lesson:** `runLatest` assumes every run contains everything the earlier ones did. If your runs carry one-off migrations, use `sequential` or make migrations idempotent and cumulative ([Ch 4](#net-efcore) covers migration bundles in pipelines).

### Service connections and workload identity federation

A **service connection** is how a pipeline proves who it is to Azure. There are three ways it can hold that proof:

1. **A client secret** (or certificate) on an app registration, stored in Azure DevOps. It expires, leaks, gets copied into variable groups and works from anywhere. This was `azure-prod-legacy`.
2. **A managed identity on a self-hosted agent.** The identity belongs to the machine, so every pipeline that can run on that pool inherits it. Convenient and dangerously broad.
3. **Workload identity federation.** Azure DevOps issues a short-lived OIDC token for *this* service connection; Entra ID checks it against a **federated identity credential** on an app registration or a **user-assigned managed identity** and returns an Azure access token. Nothing is stored, nothing expires on a Friday, and a token leaked from a log is useless within minutes. Federation for Azure Resource Manager connections has been GA since February 2024.

```mermaid
sequenceDiagram
  participant T as Pipeline task
  participant ADO as Azure DevOps
  participant E as Microsoft Entra ID
  participant MI as User-assigned managed identity
  participant ARM as Azure Resource Manager
  T->>ADO: request an ID token for sc-retailer-config-prod
  ADO-->>T: short-lived JWT, issuer login.microsoftonline.com
  T->>E: client credentials grant, JWT as client assertion
  E->>MI: find federated credential matching issuer and subject
  E-->>T: Azure access token for the identity
  T->>ARM: deploy to rg-retailer-config-prod only
```

*No secret anywhere. What the pipeline can do is decided by the role assignments on the identity, so scope them to one resource group.*

The service connection is still a **protected resource**, which is what makes federation safe in Azure DevOps: the token is only issued to runs that pass the connection's checks and pipeline permissions. Federation without checks just means "every pipeline that can use the connection gets production access without a secret".

ParcelPath's rules for connections:

- **One connection per service per environment** (`sc-retailer-config-prod`; the registry push uses `sc-acr-wif`), each with its own user-assigned managed identity, so one compromised pipeline can't touch another service.
- **Roles on the resource group**, not the subscription. Contributor on `rg-retailer-config-prod` at most; narrower built-in roles where they fit (check the current built-in roles for App Service and Container Apps).
- **User-assigned managed identities rather than app registrations**, because a platform team can manage them in IaC without Entra application permissions, and because managed identity tokens live longer than an app registration's federated token: Microsoft's troubleshooting guidance suggests a managed identity when long scripts hit "client assertion is not within its valid time range" after about an hour.
- **Grant access to all pipelines: off.** **Required template: on.**

> 🔗 **Deep dive:** the same federation from GitHub Actions, with the subject bound to a GitHub environment, is in [6. GitHub Actions: federated credential setup](#sec-managed-identity/h-6-github-actions-federated-credential-setup), and the subject traps are in [Q895. Environment subject breaks GitHub federated credentials](#sa-m18/h-q895-environment-subject-breaks-github-federated-credentials).

### The Azure DevOps issuer retirement: 1 July 2027

The first federated service connections used a token issuer run by Azure DevOps, with URLs starting `https://vstoken.dev.azure.com`. Microsoft is standardising on the **Microsoft Entra issuer** (URLs starting `https://login.microsoftonline.com/`) for workload identity federation across services. The dates:

- **Since November 2025**, new federated connections use the Entra issuer by default.
- **1 July 2026**: the Azure DevOps issuer was **deprecated**. From July 2026 to June 2027, connections still on it show a warning in pipeline runs and in the service connection list.
- **1 July 2027**: the Azure DevOps issuer **retires**. Connections still on it will fail to authenticate.

What's in scope: any federated service connection using the Azure DevOps issuer in Azure public cloud with a **single-tenant** app registration or a managed identity, including Azure Resource Manager and Docker registry connections and connections created by extensions. Connections to sovereign clouds and connections using **multitenant** app registrations are out of scope for now, and the Entra issuer doesn't support multitenant apps (`AADSTS70052`).

How to convert:

1. **Project settings, Service connections**: flagged connections are listed at the top. Open one and select **Update**. Azure DevOps updates the federated credential on the identity and switches the issuer. Convert in place; don't create a replacement, so pipelines that reference the connection by name don't change.
2. If you can edit the connection but don't own the identity, Azure DevOps shows the **issuer** and **subject identifier** to hand to the identity owner, who adds a federated credential with those exact values. Then you return and verify.
3. For many connections, Microsoft documents a script that finds old-issuer credentials through Microsoft Graph and calls `az devops service-endpoint convert` (app registrations only; check the current docs).

> **Watch out!** Don't hand-write the subject identifier. Copy it from the service connection. Under the old issuer the subject embedded organisation, project and connection names (`sc://org/project/name`), so **renaming any of them broke authentication** with `AADSTS70021`. Microsoft describes the Entra issuer's subject as immutable, which removes that trap, but only if you use the value Azure DevOps generates.

ParcelPath had seven federated connections on the old issuer, created in 2024. Tushar converted them on Thursday 3 December, before the freeze, because conversion changes no pipeline and no application, and the warning was already showing in every run. It's on the checklist for every principal walking into an Azure DevOps estate in 2027: **search for the warning before July**.

### Agents: Microsoft-hosted, Managed DevOps Pools and self-hosted

An **agent** is the machine a job runs on. You have three choices:

| | Microsoft-hosted | Managed DevOps Pools | Self-hosted |
|---|---|---|---|
| Who runs the machines | Microsoft | Microsoft, as an Azure resource you configure | You |
| Network | Public internet; can't reach private endpoints | Can be injected into **your virtual network** | Wherever you put it |
| Freshness | A fresh machine per job, then discarded | **A fresh agent every time by default**; optional state kept up to seven days for cache hits | Usually long-lived; state accumulates |
| Images | Microsoft's images (Windows, Ubuntu, macOS) | Microsoft's images, selected marketplace images, or your own Azure Compute Gallery images | Whatever you install |
| Identity | None of yours | Optional **managed identity on the pool** | Whatever the machine has |
| Long jobs | Limited duration (check the current limits) | Jobs up to two days | Your limits |
| Patching | Microsoft | Microsoft (or your image pipeline, for custom images) | **You** |
| Best for | Builds and tests that need nothing private | Deploy and test jobs that need private endpoints; bigger machines; regional placement | Special hardware or air-gapped needs |

**Managed DevOps Pools** is the evolution of virtual machine scale set agent pools. The agents run in a Microsoft subscription but can be injected into a subnet of yours, so a deploy job can run EF Core migration bundles against Azure SQL Database over a private endpoint, or smoke-test an internal Container Apps ingress, without you patching a single VM. It's billed for the Azure resources it uses plus Azure DevOps parallel jobs; check the current pricing docs before sizing.

```mermaid
flowchart TB
  Q1{"Does the job need<br/>private network access?"}
  Q2{"Special hardware,<br/>air gap or OS?"}
  Q3{"Bigger machines, custom image<br/>or warm caches?"}
  MH["Microsoft-hosted agents"]
  MDP["Managed DevOps Pools<br/>in Virtual Network"]
  SH["Self-hosted agents<br/>patched by you"]
  Q1 -->|"no"| Q3
  Q1 -->|"yes"| Q2
  Q2 -->|"no"| MDP
  Q2 -->|"yes"| SH
  Q3 -->|"no"| MH
  Q3 -->|"yes"| MDP
```

*ParcelPath's rule: Microsoft-hosted for PR validation and CI builds, Managed DevOps Pools for anything that touches the private network, and no self-hosted agents at all.*

Two security points that are easy to miss:

- **A pool's managed identity is available to every job on that pool.** If you give `parcelpath-managed-pool` an identity with rights in production, every pipeline that can use the pool has those rights. Keep deploy permissions on **service connections**, which have checks per stage, and treat the pool as a protected resource with branch control and a required template.
- **Long-lived self-hosted agents are the classic supply-chain weak point**: a malicious package in one build can leave something behind for the next. ParcelPath's three self-hosted VMs had not been patched since spring. Fresh agents make the "Monday" in [Build isolation: the control that would have made Monday boring](#sec-devsecops/h-build-isolation-the-control-that-would-have-made-monday-boring) boring by design. See also [Q935. Shared build agents with Contributor everywhere](#sa-m19/h-q935-shared-build-agents-with-contributor-everywhere).

### Secrets: variable groups, Key Vault and the limits of masking

The best pipeline secret is none: federation for Azure, and managed identities for the application at run time ([Ch 6](#net-azure-sdk-identity)). A few secrets remain, such as a carrier's API key used by a contract-test stage or a signing certificate's password. For those:

- **Variable groups linked to Key Vault.** Only secret **names** are mapped into the group; values are fetched from the vault **when the run starts**, so rotations in the vault reach the next run with no pipeline change. New or deleted secrets in the vault are *not* picked up automatically: you must add them to the group. Only Key Vault **secrets** are supported, not keys or certificates. The service connection needs Get and List on secrets (or **Key Vault Secrets User** on an RBAC vault).
- **The private endpoint trap.** Azure DevOps doesn't support linking variable groups to **RBAC** key vaults reachable only through a **private endpoint**, because Azure DevOps isn't an Azure trusted service. Microsoft's documented workaround is the vault access policy model. ParcelPath's alternative is to keep RBAC and read the few pipeline secrets with the **Azure Key Vault task** from a Managed DevOps Pools agent inside the virtual network, in the one job that needs them.
- **Secrets aren't environment variables by default.** A secret variable isn't decrypted into the environment of scripts automatically. You map it explicitly with `env:`, and you should never pass secrets on the command line, because some operating systems log command lines.
- **Variable groups are protected resources too.** Put an approval or branch control on `retailer-config-prod-kv`, so a pull-request build can't read production secrets.

Masking is the part most teams over-trust. Azure Pipelines replaces known secret values with `***` in logs, as a best effort. It does **not** mask:

- **Substrings.** If `abc123` is the secret, `abc` appears in clear.
- **Parts of structured secrets.** If the secret is a JSON document, the individual values inside it aren't masked. Store each value as its own secret.
- **Transformations.** Base64, URL encoding, reversed or split strings are different strings. A script that base64-encodes a connection string and prints it has leaked it.
- **Values a step creates.** A token you fetch in a script is just text unless you register it with `##vso[task.setvariable variable=x;issecret=true]`.

> **Watch out!** Masking protects against accidents, not against a malicious or careless step. Anyone who can change a step that sees a secret can exfiltrate it. The controls are: fewer secrets, secrets only in the jobs that need them, restricted logging commands for user steps, and checks on the variable group. [Q936. Base64 connection string in 18 months of logs](#sa-m19/h-q936-base64-connection-string-in-18-months-of-logs) is the long version of this lesson.

### Caching and test results for .NET

Two things make .NET pipelines fast and honest: caching NuGet packages, and publishing test results so failures show up as tests, not as log text.

**Caching.** The `Cache@2` task saves a folder under a key and restores it on later runs. For NuGet, lock your dependencies (`RestorePackagesWithLockFile` in `Directory.Build.props`, `packages.lock.json` committed), set `NUGET_PACKAGES` to a folder under `$(Pipeline.Workspace)`, and key the cache on a hash of the lock files plus the agent OS. Then restore with `--locked-mode`, so a build fails if the lock file and the project disagree. Pin the SDK in `global.json`; Microsoft's guidance is to disable SDK roll-forward when you use lock files, because implicit dependencies can differ between SDK versions. Caches are **immutable** once written, and they're scoped so that a pull-request build can read the target branch's cache but not write to it.

**Test results.** With the .NET 10 SDK, `dotnet test` can run natively on **Microsoft.Testing.Platform** (MTP) when `global.json` says `"test": { "runner": "Microsoft.Testing.Platform" }`. Then:

- TRX reports come from `--report-trx` (the test projects need the `Microsoft.Testing.Extensions.TrxReport` package), and coverage from `--coverage --coverage-output-format cobertura` (the `Microsoft.Testing.Extensions.CodeCoverage` package).
- Publish with `PublishTestResults@2` (format `VSTest` reads TRX) and `PublishCodeCoverageResults@2`.
- MTP **fails with exit code 8 when a test project runs zero tests**, where VSTest passed silently. That's a feature: an empty test run is a broken test run.
- The `VSTest@3` task doesn't support MTP. ParcelPath calls `dotnet test` from a script and publishes explicitly, so a laptop and an agent behave the same.

Test strategy itself (what to test with `WebApplicationFactory`, Testcontainers and contract tests, and which tests gate which stage) is [Ch 10](#net-testing).

### Classic releases in 2026: what is and isn't changing

There's a lot of folklore here, so stick to what Microsoft has said:

- **Classic pipelines are not retired**, and no retirement date has been announced. Existing classic build and release pipelines still run and can still be edited.
- **New organisations** created since 2023 have classic pipeline creation **disabled by default**, and every organisation and project has settings to **disable creation of classic build pipelines and classic release pipelines**.
- **Microsoft recommends YAML**, and new pipeline features land there. Some features don't exist for classic releases at all, for example pipeline caching.
- **Creating new Azure Classic service connections** (the old Azure Service Management type) was discontinued in 2025. That's a different "classic" from classic pipelines; don't confuse them in a migration plan.

So the reason to migrate isn't a deadline. It's that classic releases keep **approvals in the definition**, can't be reviewed as code, can't be forced through a required template, and drift silently, which is exactly what happened on 2 December.

## Boundaries, trade-offs and anti-patterns

### When to use it

- **Multi-stage YAML for every service**, build and deploy in one pipeline, so the artefact that was tested is the artefact that ships.
- **An extends template** as soon as more than a handful of teams own pipelines. One shape, versioned by tag, with a required template check on production resources.
- **Environments with checks** for every target that matters (staging and production at least), owned by the platform team, with requesters excluded from approving their own runs.
- **Workload identity federation** on user-assigned managed identities for every Azure connection, one per service per environment.
- **Managed DevOps Pools** for jobs that need private network access or bigger machines.
- **A freeze check** (Invoke Azure Function or REST API) whenever the business has freeze periods. A calendar invite is not a control.
- **Auditing on, streamed** to Log Analytics or a SIEM, because the in-product log keeps only 90 days.

### When NOT to use it

- **Big-bang migrations before a freeze.** Close the classic road first (production rights revoked, secrets deleted, one gated production path), and migrate after peak.
- **The built-in `canary` strategy for Container Apps or App Service.** It's built around Kubernetes manifests. Use `runOnce` hooks and the platform's own traffic splitting.
- **`rolling` for anything but VM resources.** It doesn't apply to PaaS targets.
- **Variable groups as a configuration store.** Application configuration belongs in Azure App Configuration and Key Vault, read at run time with managed identity ([Ch 6](#net-azure-sdk-identity)). Pipelines should pass only build identity and environment names.
- **Approvals as the only control.** People approve what they're shown. Static checks (branch, template) and automated checks (freeze, alerts) do the work that people are bad at.
- **One giant "deploy everything" pipeline** for 40 services. Each service needs its own history, its own lock and its own rollback.

### Hard boundaries and costs

- **Checks are per stage.** A stage waits for all checks on all resources it uses. If you put the build and the production deployment in one stage, the build waits for production approvals. Split stages by gate.
- **Approvers are fixed when checks start.** Changing the approver group doesn't affect runs already waiting.
- **Bypass is a feature, not a bug.** Resource administrators can bypass approvals, business hours and function or REST checks. Keep that role small and watch the audit stream for bypasses.
- **Auditing is off by default**, still marked preview, Entra-backed organisations only, and retained for 90 days. Stream it.
- **Template repositories are production assets.** Whoever can change the required template's ref controls every production deployment.

> **How to choose:** put every service on one extends template pinned by tag; deploy only from deployment jobs that target environments; hang every gate (branch control, required template, approvals with requesters excluded, freeze function, business hours, exclusive lock) on the production environment and service connection, owned by the platform team; give each service one federated user-assigned managed identity per environment, scoped to one resource group; run private-network jobs on Managed DevOps Pools; and let the application, not the pipeline, read its secrets.

### Azure Pipelines or GitHub Actions?

Many .NET shops are asked this every year. The honest answer is that both can implement this chapter's design, and the concepts map closely:

| Concept | Azure Pipelines | GitHub Actions |
|---|---|---|
| Pipeline as code | Multi-stage YAML, stages, jobs, steps | Workflows, jobs, steps (no stage level; jobs with `needs`) |
| Reuse and enforcement | Includes and extends templates; required template check on resources | Reusable workflows and composite actions; required workflows through repository or organisation rulesets |
| Deployment target and history | Environments with deployment jobs | Environments with deployment history |
| Gates | Approvals and checks on resources: approvals, branch control, business hours, Azure Function, REST API, Azure Monitor alerts, exclusive lock | Environment protection rules: required reviewers, wait timer, deployment branches and tags, custom deployment protection rules through GitHub Apps |
| One deployment at a time | Exclusive lock with `lockBehavior` | `concurrency` groups, optionally cancelling in-progress runs |
| Azure identity | Service connection with workload identity federation | `azure/login` with OIDC (`id-token: write`), federated credential bound to repo and environment |
| Private-network runners | Managed DevOps Pools, self-hosted | Larger runners with Azure private networking, self-hosted |
| Secrets | Variable groups (Key Vault-linked), secret variables | Repository, environment and organisation secrets |
| Where gates live | On the resource, owned by its administrators | On the environment, owned by repository administrators |

The structural difference that matters for ParcelPath: in Azure Pipelines, gates attach to **shared resources** (one service connection, many pipelines), which suits a central platform team. In GitHub, gates attach to **environments in each repository**, which suits teams that own their repositories end to end. Neither is more secure by default; both are insecure if the people who can change the gates are the same people who want them gone.

ParcelPath stays on Azure DevOps, where its code, boards and pipelines already live. Starting fresh with code on GitHub, GitHub Actions with environments and OIDC is the natural default. The wider platform comparison is in [Azure DevOps vs GitHub Actions](#azs-observability-devops/h-azure-devops-vs-github-actions), and the GitHub side of supply-chain controls is in [GitHub Advanced Security, its Azure DevOps sibling, and Defender for Cloud](#sec-devsecops/h-github-advanced-security-its-azure-devops-sibling-and-defender-for-cloud).

## Templates, checklists and YAML

### Template 1: the template repository

Tushar's `pipeline-templates` repository has one entry point per pipeline shape, plus the step and job templates it includes. Its branches are protected with two reviewers from the platform team, and services pin a tag.

```text
pipeline-templates/
  service.v1.yml           extends template, entry
  templates/
    dotnet-build-test.yml  cache, build, test
    container-image.yml    az acr build, sc-acr-wif
    deploy-aca.yml         Container Apps canary
    deploy-appservice.yml  slot deploy and swap
    smoke.yml              post-deploy smoke tests
  CHANGELOG.md             one entry per tag
```

### Template 2: the extends template

Shape only — check the current YAML schema for every task input.

```yaml
# service.v1.yml, released as tag v1.4.0
parameters:
- name: serviceName             # tracking-api
  type: string
- name: shortName               # tracking: environments are tracking-staging and tracking-prod
  type: string
- name: hostKind
  type: string
  values: [containerApps, appService]
- name: extraTestSteps          # the only steps a team may add
  type: stepList
  default: []
- name: emergencyChangeId       # read by the freeze check
  type: string
  default: none
- name: prodLockBehavior
  type: string
  default: sequential
  values: [sequential, runLatest]

variables:
  NUGET_PACKAGES: $(Pipeline.Workspace)/.nuget/packages
  EmergencyChangeId: ${{ parameters.emergencyChangeId }}

stages:
- stage: build
  jobs:
  - job: build_and_test
    pool:
      vmImage: ubuntu-latest
    steps:
    - checkout: self
    - template: templates/dotnet-build-test.yml
    # Team steps run with restricted logging commands, and Azure tasks are refused.
    - ${{ each step in parameters.extraTestSteps }}:
      - ${{ if or(startsWith(step.task, 'AzureCLI'), startsWith(step.task, 'AzurePowerShell'), startsWith(step.task, 'AzureKeyVault')) }}:
        - script: echo "Azure tasks are not allowed in extraTestSteps" && exit 1
          displayName: Refused by service.v1
      - ${{ else }}:
        - ${{ each pair in step }}:
            ${{ pair.key }}: ${{ pair.value }}
          target:
            commands: restricted
            settableVariables: []
    - template: templates/container-image.yml     # az acr build -r parcelpathacr through sc-acr-wif
      parameters:
        serviceName: ${{ parameters.serviceName }}

- ${{ each env in split('staging,prod', ',') }}:
  - stage: ${{ env }}
    ${{ if eq(env, 'prod') }}:
      dependsOn: staging
      condition: and(succeeded(), eq(variables['Build.SourceBranch'], 'refs/heads/main'))
      lockBehavior: ${{ parameters.prodLockBehavior }}
    jobs:
    - ${{ if eq(parameters.hostKind, 'containerApps') }}:
      - template: templates/deploy-aca.yml
        parameters:
          serviceName: ${{ parameters.serviceName }}
          shortName: ${{ parameters.shortName }}
          environmentName: ${{ env }}
    - ${{ else }}:
      - template: templates/deploy-appservice.yml
        parameters:
          serviceName: ${{ parameters.serviceName }}
          shortName: ${{ parameters.shortName }}
          environmentName: ${{ env }}
```

The stage condition is a convenience; the **branch control check** on `tracking-prod` is the control, because a condition lives in YAML and a check doesn't.

### Template 3: a service pipeline

This is the whole of `retailer-config-api`'s `azure-pipelines.yml` after the January migration. Everything else is the template's job.

```yaml
trigger:
  branches:
    include: [main]
pr:
  branches:
    include: [main]

parameters:
- name: emergencyChangeId
  displayName: Emergency change id (freeze only)
  type: string
  default: none

resources:
  repositories:
  - repository: templates
    type: git
    name: Platform/pipeline-templates
    ref: refs/tags/v1.4.0

extends:
  template: service.v1.yml@templates
  parameters:
    serviceName: retailer-config-api
    shortName: retailer-config
    hostKind: containerApps
    emergencyChangeId: ${{ parameters.emergencyChangeId }}
    extraTestSteps:
    - script: dotnet test --project tests/RetailerConfig.IsolationTests --report-trx
      displayName: Cross-retailer isolation tests
```

### Template 4: the environment and check matrix

Owned by the platform team; administrators of each production environment are Tushar, Harshad and one on-call lead.

| Resource | Check | Setting | Why |
|---|---|---|---|
| `<short>-prod` environment, such as `tracking-prod` | Branch control | `refs/heads/main,refs/heads/release/*`, require protection, fail if unknown | No production artefacts from feature or hotfix branches |
| | Approvals | `release-approvers` group, 2 approvers, requester can't approve, 24-hour timeout | Four eyes, never your own |
| | Invoke Azure Function | Freeze check, success when `status` is `allowed`, re-evaluate every 5 minutes | The freeze becomes a control |
| | Business hours | Monday to Friday, 08:00 to 17:00, London time | Deploy when people are awake |
| | Query Azure Monitor alerts | Sev 0 and Sev 1 rules for the service | Don't deploy into an incident |
| | Exclusive lock | On; `lockBehavior` from the template | One deployment at a time |
| `sc-<short>-prod` connection | Required template | `service.v1.yml`, tag ref | Only the approved shape gets credentials |
| `parcelpath-managed-pool` pool | Required template, branch control | As above | The pool's network access is privileged too |
| `<short>-prod-kv` variable group | Branch control | `refs/heads/main` | PR builds can't read production secrets |

### Template 5: emergency change during a freeze

1. Open an emergency change record; two approvers from the on-call rota and Shirish approve it.
2. Branch from **`main`** (never from a tag), fix, open a pull request; one reviewer, all PR checks.
3. Queue the pipeline with the `emergencyChangeId` parameter. The freeze check verifies the record.
4. Approvals as normal. Outside business hours, an environment administrator may **bypass the business hours check only**; the checks panel records who.
5. After deploying, attach the run link to the change record. The audit stream keeps the bypass.

There is no other path. If this one is too slow, fix this one.

### Template 6: classic release to YAML, concept by concept

| Classic release | Multi-stage YAML |
|---|---|
| Stages in the release definition | Stages with deployment jobs targeting environments |
| Pre- and post-deployment approvals in the definition | Approvals and checks on the environment |
| Release gates (Azure Monitor, REST, Function) | Checks of the same names |
| Artefact and branch filters | Trigger filters, plus branch control checks |
| Scheduled release triggers | Pipeline schedules, plus the business hours check |
| Task groups | Step and job templates |
| Deployment groups | Environments with virtual machine resources |
| Manual intervention task | `ManualValidation` task in an agentless job |
| Redeploy an older release | Re-run the production stage of an earlier run, or run the pipeline for the earlier commit |

Create the environments and checks first, build the YAML pipeline on the template, run both to staging for a week, switch production, then **disable** (don't delete) the classic release so its history stays readable.

## Azure and code implementation

### 1. A federated service connection on a user-assigned managed identity

Create the service connection in Azure DevOps first as a **draft** (Azure Resource Manager, App registration or Managed identity (manual), Workload identity federation), copy the **issuer** and **subject identifier** it shows, then run:

```bash
RG_ID=rg-pipeline-identities
MI=id-ado-tracking-prod
SCOPE=$(az group show -n rg-tracking-prod --query id -o tsv)

az identity create -g "$RG_ID" -n "$MI"
PRINCIPAL_ID=$(az identity show -g "$RG_ID" -n "$MI" --query principalId -o tsv)

# Values copied from the draft service connection, never typed by hand
az identity federated-credential create \
  --identity-name "$MI" --resource-group "$RG_ID" \
  --name ado-sc-tracking-prod \
  --issuer "$ISSUER_FROM_AZURE_DEVOPS" \
  --subject "$SUBJECT_FROM_AZURE_DEVOPS" \
  --audiences api://AzureADTokenExchange

# One resource group, not the subscription
az role assignment create \
  --assignee-object-id "$PRINCIPAL_ID" --assignee-principal-type ServicePrincipal \
  --role Contributor --scope "$SCOPE"
```

Then finish the draft with **Verify and save**, leave "Grant access permission to all pipelines" unticked, and add the required template check. The bootstrapping pattern in Bicep or Terraform is in [az CLI: bootstrapping the federated identities](#az-iac/h-az-cli-bootstrapping-the-federated-identities).

### 2. The freeze check: an Azure Functions isolated worker on .NET 10

The Invoke Azure Function check posts a body you define, for example `{"Service":"tracking-api","Environment":"tracking-prod","ChangeId":"$(EmergencyChangeId)","RunId":"$(Build.BuildId)"}`, and passes when `eq(root['status'], 'allowed')`. Shape only — check the current Functions worker packages.

```csharp
// Program.cs
using Microsoft.Azure.Functions.Worker.Builder;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using ParcelPath.Platform.Checks;

var builder = FunctionsApplication.CreateBuilder(args);
builder.ConfigureFunctionsWebApplication();
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<IFreezeCalendar, AppConfigurationFreezeCalendar>();
builder.Services.AddSingleton<IChangeRegister, ChangeRegisterClient>();
builder.Build().Run();
```

```csharp
// FreezeCheck.cs
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Azure.Functions.Worker;
using Microsoft.Extensions.Logging;

namespace ParcelPath.Platform.Checks;

public sealed record CheckRequest(string Service, string Environment, string? ChangeId, string RunId);
public sealed record CheckDecision(string Status, string Reason);
public sealed record FreezeWindow(string Name, DateTimeOffset Start, DateTimeOffset End);

public interface IFreezeCalendar
{
    ValueTask<IReadOnlyList<FreezeWindow>> GetWindowsAsync(CancellationToken ct);
}

public interface IChangeRegister
{
    ValueTask<bool> IsApprovedEmergencyChangeAsync(string changeId, string service, CancellationToken ct);
}

public static class FreezeWindowExtensions
{
    extension(FreezeWindow window)   // C# 14 extension members
    {
        public bool Covers(DateTimeOffset instant) => instant >= window.Start && instant < window.End;
    }
}

public sealed class FreezeCheck(
    IFreezeCalendar calendar, IChangeRegister changes, TimeProvider time, ILogger<FreezeCheck> logger)
{
    [Function("freeze-check")]
    public async Task<IActionResult> Run(
        [HttpTrigger(AuthorizationLevel.Function, "post")] HttpRequest request, CancellationToken ct)
    {
        var body = await request.ReadFromJsonAsync<CheckRequest>(ct);
        if (body is null)
            return Decision("denied", "No request body");

        if (!body.Environment.EndsWith("-prod", StringComparison.Ordinal))
            return Decision("allowed", "Not a production environment");

        var now = time.GetUtcNow();
        var freeze = (await calendar.GetWindowsAsync(ct)).FirstOrDefault(w => w.Covers(now));
        if (freeze is null)
            return Decision("allowed", "No freeze in force");

        // An undefined pipeline variable arrives as the literal text $(EmergencyChangeId)
        var changeId = body.ChangeId is null or "none" || body.ChangeId.StartsWith("$(") ? null : body.ChangeId;
        if (changeId is null)
            return Decision("denied", $"{freeze.Name} in force and no emergency change id");

        var approved = await changes.IsApprovedEmergencyChangeAsync(changeId, body.Service, ct);
        logger.LogInformation("Run {RunId} for {Service} under {Freeze}: change {ChangeId} approved {Approved}",
            body.RunId, body.Service, freeze.Name, changeId, approved);

        return approved
            ? Decision("allowed", $"Emergency change {changeId} approved")
            : Decision("denied", $"Emergency change {changeId} is not approved for {body.Service}");
    }

    private static OkObjectResult Decision(string status, string reason) => new(new CheckDecision(status, reason));
}
```

The freeze windows live in Azure App Configuration, which the function reads with its managed identity ([Ch 6](#net-azure-sdk-identity)). A denial is not final while the check keeps re-evaluating, so a run queued at 17:30 on the last day of the freeze proceeds on its own when the window closes, subject to business hours.

### 3. Build, cache and test a .NET 10 solution

`templates/dotnet-build-test.yml`. Shape only — check the current task inputs.

```yaml
steps:
- task: UseDotNet@2
  inputs:
    packageType: sdk
    useGlobalJson: true            # global.json pins the SDK and opts in to Microsoft.Testing.Platform
- task: Cache@2
  displayName: Cache NuGet packages
  inputs:
    key: 'nuget | "$(Agent.OS)" | **/packages.lock.json,!**/bin/**,!**/obj/**'
    restoreKeys: |
      nuget | "$(Agent.OS)"
    path: $(NUGET_PACKAGES)
- script: dotnet restore --locked-mode
  displayName: Restore (lock files enforced)
- script: dotnet build --no-restore -c Release
  displayName: Build
- script: >
    dotnet test --no-build -c Release
    --report-trx --coverage --coverage-output-format cobertura
    --results-directory $(Agent.TempDirectory)/tests
  displayName: Test
- task: PublishTestResults@2
  condition: succeededOrFailed()
  inputs:
    testResultsFormat: VSTest
    testResultsFiles: '**/*.trx'
    searchFolder: $(Agent.TempDirectory)/tests
    failTaskOnMissingResultsFile: true
- task: PublishCodeCoverageResults@2
  condition: succeededOrFailed()
  inputs:
    summaryFileLocation: $(Agent.TempDirectory)/tests/**/*.cobertura.xml
```

`failTaskOnMissingResultsFile` turns "the tests didn't run" into a red build, which complements MTP's exit code 8 for an empty test project. Build the container image once in this stage and deploy that same image to staging and production; [Ch 7](#net-hosting-aot) covers the image itself.

### 4. Container Apps: a canary with revision labels

`templates/deploy-aca.yml`, shown for `tracking-api` (environments `tracking-staging` and `tracking-prod`). Each lifecycle hook runs as its own job, so the hooks share nothing but names: the new revision is always `<app>--b<BuildId>`, the label `stable` always points at production, and `canary` at the candidate. Shape only — check the current `az containerapp` commands.

```yaml
parameters:
- name: serviceName          # tracking-api
  type: string
- name: shortName            # tracking
  type: string
- name: environmentName
  type: string
  values: [staging, prod]

jobs:
- deployment: deploy_${{ parameters.environmentName }}
  pool:
    name: parcelpath-managed-pool        # inside the virtual network, for the internal smoke test
  environment: ${{ parameters.shortName }}-${{ parameters.environmentName }}   # tracking-prod
  variables:
    APP: ${{ parameters.serviceName }}
    RG: rg-${{ parameters.shortName }}-${{ parameters.environmentName }}
    REV: ${{ parameters.serviceName }}--b$(Build.BuildId)
  strategy:
    runOnce:
      deploy:
        steps:
        - task: AzureCLI@2
          inputs:
            azureSubscription: sc-${{ parameters.shortName }}-${{ parameters.environmentName }}
            scriptType: bash
            scriptLocation: inlineScript
            inlineScript: |
              az containerapp ingress traffic set -n $APP -g $RG --label-weight stable=100
              az containerapp update -n $APP -g $RG \
                --image parcelpathacr.azurecr.io/$APP:$(Build.BuildId) \
                --revision-suffix b$(Build.BuildId)
              az containerapp revision label add -n $APP -g $RG --label canary --revision $REV --yes
      routeTraffic:
        steps:
        - task: AzureCLI@2
          inputs:
            azureSubscription: sc-${{ parameters.shortName }}-${{ parameters.environmentName }}
            scriptType: bash
            scriptLocation: inlineScript
            inlineScript: az containerapp ingress traffic set -n $APP -g $RG --label-weight stable=90 canary=10
      postRouteTraffic:
        steps:
        - template: smoke.yml
          parameters:
            label: canary
            watchMinutes: 10
      on:
        success:
          steps:
          - task: AzureCLI@2
            inputs:
              azureSubscription: sc-${{ parameters.shortName }}-${{ parameters.environmentName }}
              scriptType: bash
              scriptLocation: inlineScript
              inlineScript: |
                az containerapp revision label swap -n $APP -g $RG --source canary --target stable
                az containerapp ingress traffic set -n $APP -g $RG --label-weight stable=100 canary=0
        failure:
          steps:
          - task: AzureCLI@2
            inputs:
              azureSubscription: sc-${{ parameters.shortName }}-${{ parameters.environmentName }}
              scriptType: bash
              scriptLocation: inlineScript
              inlineScript: |
                az containerapp ingress traffic set -n $APP -g $RG --label-weight stable=100 canary=0
                az containerapp revision deactivate -n $APP -g $RG --revision $REV
```

The app must run in **multiple revision mode**. At 9 million tracking lookups an hour at peak (illustrative), 10% is still around 900,000 requests an hour, so the canary sees real traffic fast; for low-traffic services, lengthen the watch rather than raising the percentage.

### 5. App Service: deploy to a slot, swap, swap back

`returns-api` stays on App Service on Linux until its move to Container Apps in January (`templates/deploy-appservice.yml`, production values shown). The slot pattern gives it a fast rollback: a swap is reversible by swapping again.

```yaml
strategy:
  runOnce:
    deploy:
      steps:
      - task: AzureWebApp@1
        inputs:
          azureSubscription: sc-returns-prod
          appType: webAppLinux
          appName: returns-api
          deployToSlotOrASE: true
          resourceGroupName: rg-returns-prod
          slotName: staging
          package: $(Pipeline.Workspace)/app/**/*.zip
      - template: smoke.yml
        parameters: { slot: staging, watchMinutes: 0 }
    routeTraffic:
      steps:
      - task: AzureAppServiceManage@0
        inputs:
          azureSubscription: sc-returns-prod
          Action: Swap Slots
          WebAppName: returns-api
          ResourceGroupName: rg-returns-prod
          SourceSlot: staging
    postRouteTraffic:
      steps:
      - template: smoke.yml
        parameters: { slot: production, watchMinutes: 10 }
    on:
      failure:
        steps:
        - task: AzureAppServiceManage@0     # swapping again puts the previous version back
          inputs:
            azureSubscription: sc-returns-prod
            Action: Swap Slots
            WebAppName: returns-api
            ResourceGroupName: rg-returns-prod
            SourceSlot: staging
```

Mark connection strings and feature switches that differ per slot as **deployment slot settings** so they don't travel with the swap, and set `WEBSITE_SWAP_WARMUP_PING_PATH` to the readiness endpoint so the swap waits for a warm app. The `on: failure` swap only runs if a later hook fails; if `deploy` itself fails, production was never touched.

### 6. Close the side doors: organisation and project settings

Check the current settings pages for exact labels.

- **Disable creation of classic build pipelines** and **classic release pipelines**, at organisation and project level.
- **Limit job authorisation scope** to the current project, for release and non-release pipelines, so the build identity can't reach other projects.
- **Protect access to repositories in YAML pipelines**, so a pipeline must be granted each repository it checks out.
- **Limit variables that can be set at queue time**, so only variables marked settable can be overridden when queuing.
- **Log audit events: on**, with an audit stream to Log Analytics; alert on approval changes, check removals, check bypasses and service connection edits.
- **Pipeline permissions** on every production resource: no "all pipelines".

### Production checklist

- [ ] Every service deploys through `service.v1.yml` at a pinned tag; production service connections carry a required template check.
- [ ] Every production environment has branch control, approvals (requester excluded), the freeze function, business hours, an alerts check and an exclusive lock, owned by the platform team.
- [ ] Every Azure connection uses workload identity federation on a user-assigned managed identity, scoped to one resource group, on the **Entra issuer**. No connection shows the deprecation warning, well before 1 July 2027.
- [ ] No client secrets in service connections or variable groups; Key Vault-linked groups hold only the secrets the pipeline itself needs, behind branch control.
- [ ] Private-network jobs run on Managed DevOps Pools; no self-hosted agents; pool identities hold no production rights.
- [ ] Locked NuGet restores with a cache; TRX results published; missing results fail the build.
- [ ] Classic creation disabled; no classic release holds production rights.
- [ ] Auditing on and streamed; bypasses reviewed weekly.

## War stories

> **War story:** *The fast lane.* ParcelPath's own 2 December. A `hotfix/*` auto-trigger with approvals switched off "for now" in 2025 deployed an unreviewed one-line fix for the branding leak at 16:40, in the run-up to the peak freeze, through a connection with subscription-wide Contributor and a stored secret. The fix was right, which is why it nearly went unnoticed; the wiki told people to branch hotfixes from the last release tag, which would have rolled back three weeks of changes through the same open road. **Lesson:** a gate that lives in the thing it guards is not a gate. Put checks on resources, check the branch statically, encode the freeze, and give every pipeline the smallest identity that works.

> **War story:** *The rename that broke every deployment.* A company tidied its Azure DevOps project names on a Friday afternoon. On Monday, every federated deployment failed with `AADSTS70021`, because their old-issuer federated credentials matched subjects that embedded the old project name. Nobody had connected "rename project" with "change Entra credentials". **Lesson:** subjects are identity; copy them, never hand-write them, and convert to the Entra issuer, whose subject Microsoft describes as immutable, before the 1 July 2027 retirement forces you to.

> **War story:** *The pool that could do anything.* A platform team gave its agent pool's managed identity Owner on production "so pipelines don't need connections". A pull-request validation pipeline from an internal contributor ran on the same pool, and a test helper script used the ambient identity to "clean up" a resource group it thought was a test one. **Lesson:** ambient identities on shared agents bypass every per-stage check. Keep deploy rights on service connections with checks, and treat pools as protected resources. The broader pattern is in [Q935. Shared build agents with Contributor everywhere](#sa-m19/h-q935-shared-build-agents-with-contributor-everywhere).

## Interview corner

**Q1. Why move a working classic release pipeline to YAML?**

Not because of a deadline: classic pipelines aren't retired and still run. I'd move because classic keeps approvals and gates inside the release definition, so anyone who can edit the release can remove them, and the change isn't reviewed as code. In YAML, steps are in Git and reviewed; approvals and checks hang on environments and service connections, owned by their administrators, so editing the pipeline can't remove them. Before a freeze I'd revoke classic production rights first and migrate afterwards.

**Q2. Design the production gate for a service during a change freeze.**

On the production environment: branch control for `main` and `release/*` with protection required, which fails fast before anyone is asked; two approvers from a release group with requesters excluded; an Invoke Azure Function freeze check that denies unless an approved emergency change id is passed; business hours; a Query Azure Monitor alerts check so we don't deploy into an incident; and an exclusive lock with `sequential` if runs carry migrations. On the service connection: a required template check. Static checks run first, then approvals, then dynamic checks, then the lock. Break-glass is a bypass by a small set of resource administrators, which the checks panel and the audit stream record.

**Q3. What is workload identity federation in Azure DevOps, and what changes in 2027?**

The service connection has no secret. At run time Azure DevOps issues a short-lived OIDC token for that connection; Entra matches its issuer and subject to a federated credential on an app registration or user-assigned managed identity and returns an Azure token. The original issuer, `vstoken.dev.azure.com`, was deprecated on 1 July 2026 and retires on 1 July 2027; new connections have used the Entra issuer since November 2025. I'd find flagged connections, convert in place with Update, hand the generated issuer and subject to identity owners where automatic conversion can't write the credential, and script the rest.

**Q4. Microsoft-hosted, Managed DevOps Pools or self-hosted?**

Microsoft-hosted for anything that needs nothing private. Managed DevOps Pools when a job needs my virtual network, bigger machines, custom images or warm caches: Microsoft runs it, it defaults to a fresh agent every time, and it injects into my subnet. Self-hosted only for special hardware or air gaps, because I own patching and cross-build contamination. Whatever the pool, I don't give it an identity with production rights; deploy rights stay on service connections with checks.

**Q5. Forty teams, forty pipelines. How do you make them all safe without reviewing each one?**

One extends template, versioned by tag, that owns stages, pools, environments and the deploy jobs, and only accepts typed parameters and a constrained step list for team-specific tests, with restricted logging commands. A required template check on every production service connection and deployment pool, so a pipeline that doesn't extend the template can't get credentials. Branch protection on the template repository as strict as production, classic creation disabled, and auditing streamed. Then I review one template, not forty pipelines.

## Key takeaways

1. **Gates belong on resources, not in pipelines.** Classic releases keep approvals in the definition; YAML keeps checks on environments and service connections, where pipeline edits can't reach them.
2. **Stages are the unit of approval; deployment jobs and environments give you history.** Never deploy from a plain job.
3. **Static checks first.** Branch control and required template fail fast, before anyone is asked to approve.
4. **An extends template plus a required template check** turns forty pipelines into one thing to review. Pin it by tag and protect its repository.
5. **A freeze is a check, not a calendar invite.** An Invoke Azure Function check with an emergency-change path makes it real; bypass is for a few named administrators and is recorded.
6. **No secrets in service connections.** Workload identity federation on user-assigned managed identities, one per service per environment, scoped to a resource group.
7. **Convert old-issuer federated connections to the Entra issuer before 1 July 2027.**
8. **Microsoft-hosted by default, Managed DevOps Pools for private networks, self-hosted almost never**, and no production rights on pool identities.
9. **Masking is best effort.** No substrings, encodings or parts of structured secrets; fewer secrets beats better masking.
10. **For .NET: locked restores with a NuGet cache, Microsoft.Testing.Platform with TRX published, canaries on Container Apps with revision labels, rollback on App Service by swapping back.**

## Sources

- Microsoft Learn: [Deployment jobs](https://learn.microsoft.com/azure/devops/pipelines/process/deployment-jobs), [Create and target environments](https://learn.microsoft.com/azure/devops/pipelines/process/environments) and [Pipeline deployment approvals and checks](https://learn.microsoft.com/azure/devops/pipelines/process/approvals)
- Microsoft Learn: [Templates for security](https://learn.microsoft.com/azure/devops/pipelines/security/templates), [Template usage reference](https://learn.microsoft.com/azure/devops/pipelines/process/templates) and [Protected resources](https://learn.microsoft.com/azure/devops/pipelines/security/resources)
- Microsoft Learn: [Invoke Azure Function and REST API checks](https://learn.microsoft.com/azure/devops/pipelines/process/invoke-checks)
- Microsoft Learn: [Connect to Azure with an Azure Resource Manager service connection](https://learn.microsoft.com/azure/devops/pipelines/library/connect-to-azure), [Set a Resource Manager workload identity service connection](https://learn.microsoft.com/azure/devops/pipelines/release/configure-workload-identity) and [Convert service connections from the Azure DevOps issuer to the Microsoft Entra issuer](https://learn.microsoft.com/azure/devops/pipelines/release/convert-service-connections)
- Azure DevOps Blog: [Retirement of the Azure DevOps issuer in workload identity federation service connections](https://devblogs.microsoft.com/devops/retirement-of-azure-devops-issuer-in-workload-identity-federation-service-connections/) (22 June 2026) and [Workload identity federation for Azure deployments is now generally available](https://devblogs.microsoft.com/devops/workload-identity-federation-for-azure-deployments-is-now-generally-available/) (February 2024)
- Microsoft Learn: [Managed DevOps Pools overview](https://learn.microsoft.com/azure/devops/managed-devops-pools/overview)
- Microsoft Learn: [Set secret variables](https://learn.microsoft.com/azure/devops/pipelines/process/set-secret-variables) and [Link a variable group to secrets in Azure Key Vault](https://learn.microsoft.com/azure/devops/pipelines/library/link-variable-groups-to-key-vaults)
- Microsoft Learn: [Cache NuGet packages](https://learn.microsoft.com/azure/devops/pipelines/artifacts/caching-nuget) and [Migration guide from VSTest to Microsoft.Testing.Platform](https://learn.microsoft.com/dotnet/core/testing/migrating-vstest-microsoft-testing-platform)
- Microsoft Learn: [AzureContainerApps@1 task](https://learn.microsoft.com/azure/devops/pipelines/tasks/reference/azure-container-apps-v1) and [Blue-green deployment in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/blue-green-deployment)
- Microsoft Learn: [Set up staging environments in Azure App Service](https://learn.microsoft.com/azure/app-service/deploy-staging-slots)
- Azure DevOps Blog: [Disable creation of classic pipelines](https://devblogs.microsoft.com/devops/disable-creation-of-classic-pipelines/) (January 2023); Microsoft Learn: [Azure DevOps release notes](https://learn.microsoft.com/azure/devops/release-notes)
- Microsoft Learn: [Access, export and filter Azure DevOps audit logs](https://learn.microsoft.com/azure/devops/organizations/audit/azure-devops-auditing)
- GitHub Docs: [Managing environments for deployment](https://docs.github.com/actions/deployment/targeting-different-environments/managing-environments-for-deployment) and [Configuring OpenID Connect in Azure](https://docs.github.com/actions/deployment/security-hardening-your-deployments/configuring-openid-connect-in-azure)
