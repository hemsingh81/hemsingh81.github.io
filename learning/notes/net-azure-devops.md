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

**Tushar Jadhav**, who owns Azure DevOps and the Container Apps environments, had spent two years moving services to YAML. Of ParcelPath's 40 services, 31 had YAML pipelines. Nine still deployed through **classic release pipelines**: both App Service apps, `retailer-portal` and `returns-api`, and seven Container Apps services, including `retailer-config-api`. On your first afternoon he turned his laptop round to show you the release list: nine classic definitions, green ticks down every column. "They work, and nobody wants to touch them before peak," he said. It was a reasonable position. It was also the gap.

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

At 17:20 Tushar was scrolling the Container Apps revision list for something else when he saw a production revision created at 16:40 with no matching run in any YAML pipeline and no change record. "Who deployed retailer-config at twenty to five?" he typed into the platform channel. The answer, when it came, was polite and honest: "I used the hotfix lane, like the wiki says."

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

**In plain English:** a pipeline is a written-down route from a commit to a running service. A YAML pipeline writes the route in a file next to the code, and the guards along the route are configured somewhere that file can't reach.

**The everyday analogy:** think of a YAML pipeline as a **recipe card** that a kitchen follows. The card (the YAML) says what to cook and in what order. The kitchen (Azure Pipelines) decides which cook (agent) does each part. The health inspector's rules (checks on protected resources) are pinned to the fridge and the oven, not written on the card, so a cook can't cross them out.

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

#### Worked example: one commit to production

Here's an ordinary Tuesday run of `retailer-config-api` after the January migration, with illustrative timings:

| Time | What happens | What it waits for |
|---|---|---|
| 09:02 | A pull request merges to `main`; the trigger queues a run | Nothing |
| 09:03 to 09:09 | Build stage on a Microsoft-hosted agent: restore, build, test, push the image | Only the registry connection's required template check, which passes in seconds |
| 09:10 to 09:17 | Staging stage: canary deployment to `retailer-config-staging` | Branch control on staging |
| 09:18 | Production stage asks for checks | Two approvers |
| 09:41 | Second approval; freeze function says `allowed`; business hours open; no alerts firing; lock granted | Nothing more |
| 09:42 to 09:58 | Canary at 10%, a 10-minute watch, then promotion | The smoke tests |

Fifty-six minutes, of which twenty-three were people. That ratio is normal and healthy: the machines are quick, and the gate is deliberately human.

> **Boundary check:** the picture shows the route, not the truth. A pipeline governs only the deployments that go through it. Anyone with Contributor on the resource group can still change a Container App from the portal, and the environment's history will never know. Close that door with Azure RBAC (people get Reader in production), not with more YAML.

**Edge cases and exceptions:**

- **Jobs in one stage run in parallel by default.** Two jobs that both migrate the same database will race. Add `dependsOn` between them, or put the work in one job.
- **"All or nothing" applies to the checks, not the work.** A deployment job that fails half-way leaves half its steps done; there's no transaction around a stage. Make every deploy step safe to re-run, so a retried stage converges.
- **Skipped isn't failed.** A production stage whose condition is false shows as skipped, and the run can still be green. Ask the environment's history what shipped, never the run list.

### Compile time and run time

**In plain English:** Azure Pipelines reads your YAML twice. First it decides what the pipeline *is*: which stages, jobs and steps exist. Then, while it runs, it fills in the values. Anything that decides the shape must be known at the first reading.

**The everyday analogy:** a wedding. The invitations are printed weeks before: who's invited, which venue, which courses (compile time). The seating plan is settled on the morning, once you know who turned up (`$[ ]`, run time). The name on each place card is written in at the last moment (`$(x)`). You can't invite a new guest by changing a place card. Where the analogy breaks: a gatecrasher can slip into a wedding, but a stage that wasn't in the compiled plan simply doesn't exist, which is exactly why templates can enforce rules.

Most YAML confusion comes from not knowing *when* something is evaluated. There are three moments:

| Syntax | Evaluated | Typical use |
|---|---|---|
| `${{ parameters.x }}`, `${{ if }}`, `${{ each }}` | **Compile time**, before the run starts, when templates are expanded | Shaping the pipeline: which stages exist, which steps are allowed |
| `$[ variables.x ]`, `$[ dependencies... ]` | **Run time**, when a job or stage is about to start | Conditions and values from earlier jobs |
| `$(x)` | **Run time**, just before a task runs, by text substitution | Passing values to task inputs and scripts |

**Template expressions** are the security tool. Because they run before anything executes, a template can inspect the steps a pipeline author passed in and refuse or rewrite them. A pipeline author can't use a run-time variable to change the shape, because the shape was fixed before the variable existed. That's why ParcelPath's template takes **typed parameters** (`string` with an allowed list, `boolean`, `stepList`) and never raw strings that end up as pipeline structure.

> **Watch out!** `$(var)` inside a `${{ }}` expression is just text at compile time. And a pipeline variable that's "settable at queue time" can be changed by anyone who can queue a run. Keep anything that decides *where* code goes (environment, service connection, pool) as a template parameter with a fixed list of values, never as a queue-time variable.

#### Worked example: the production stage that never appeared

Before the template, one team's pipeline worked out its target in a script, `echo "##vso[task.setvariable variable=target]prod"`, and then used `${{ if eq(variables.target, 'prod') }}` to add a production stage. The production stage never appeared. At compile time `target` didn't exist yet, so the condition was false and the stage was compiled out before the script ever ran. The team then "fixed" it by making `target` settable at queue time, which meant anyone queuing a run could type `prod`. `service.v1` replaces both with a typed parameter whose allowed values are fixed in the template.

> **Boundary check:** compile-time enforcement covers only what is written in the YAML. It can refuse an `AzureCLI@2` step; it can't see what a permitted `script` does once it runs. Run-time behaviour is fenced by identities and checks, not by template expressions.

**Edge cases and exceptions:**

- **Only some predefined variables exist at compile time.** `Build.SourceBranch` does; many others are empty until run time. When a `${{ if }}` never fires, check the "available in templates" column of the predefined variables docs.
- **Variable groups are run time.** Their values, Key Vault-linked or not, aren't known when templates expand, so never branch the pipeline's shape on them.
- **Type your parameters.** An untyped parameter is a string, and expressions treat a non-empty string as true, so `'false'` can switch a branch on (check the type-casting rules in the expressions docs). A `boolean` parameter behaves as you'd expect.

### Environments and deployment jobs

**In plain English:** an environment is a named place you deploy to. It remembers every deployment, and it carries the guards for that place.

**The everyday analogy:** an operating theatre. It has its own sign-in book and its own rules on the door: scrubbed in, consent signed, the right patient. Whichever surgeon walks up, the door asks the same questions. Where the analogy breaks: a theatre always holds a patient, but an empty Azure Pipelines environment holds nothing, so its history records what pipelines *said* they deployed, not a live inventory of what's running.

An **environment** is a named target, such as `retailer-config-prod` or `tracking-prod`. It can be an empty shell that only records history, or it can hold **resources**: Kubernetes namespaces or virtual machines. For Container Apps and App Service, ParcelPath uses empty environments: the deployment happens through a service connection, and the environment exists to carry **history and checks**.

Each deployment job records which run, which commit and which artefact reached the environment. On Wednesday night, the question "what is in production right now, and which commit is it?" took forty minutes for the classic release. For a YAML service, it was one page.

> **Interview tip:** when someone says "environments are just labels", correct them gently. The environment is the **protected resource** the checks hang on, and the **deployment record** an auditor asks for. A pipeline that deploys from a plain job with no environment has no gate and no history.

> **Boundary check:** environment history is only as complete as the rule that every deployment goes through a deployment job. A change applied with `az containerapp update` from a laptop leaves no trace there. The Azure activity log is the record of what actually changed; the environment is the record of what the pipeline did.

**Edge cases and exceptions:**

- **A typo can create a new environment.** When a YAML pipeline names an environment that doesn't exist, Azure Pipelines can create it on the fly, with no checks (whether it does depends on the user's permissions; check the current docs). `trackng-prod` would be an ungated twin. `service.v1` builds environment names from a fixed list, and the required template check on the service connection still blocks a deployment that didn't come through the template.

### Strategies: runOnce, rolling and canary

**In plain English:** a strategy is the choreography of a deployment: put the new version in, send it some traffic, watch, then commit or undo.

**The everyday analogy:** a restaurant changing its curry recipe. `runOnce` changes it for every table tonight. `rolling` changes it one kitchen station at a time. `canary` serves the new curry to one table in ten, watches faces for ten minutes, then decides. Where the analogy breaks: diners complain out loud, but a canary only "complains" through the signals you chose to watch, so a broken page nobody probes looks perfectly happy.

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

#### Worked example: ten minutes at ten per cent

At the peak of 9 million tracking lookups an hour (illustrative), 10% for a 10-minute watch sends about **150,000 requests** to the canary (9,000,000 x 0.1 / 6). If the new revision fails one request in a thousand, you'd see around 150 errors: impossible to miss. At 03:00, with perhaps 300,000 lookups an hour (illustrative), the same window sees about 5,000 requests and roughly five errors, which an alert with a threshold of ten never notices. So `smoke.yml` compares the canary's error *rate* with the stable revision's, and quiet-hour deployments get a longer watch.

> **Boundary check:** a canary limits the blast radius of bad *code*, not bad *data*. Both revisions share Azure SQL, Redis and Service Bus. A migration that drops a column, or a message the stable revision can't read, breaks 100% of traffic while the canary dashboard shows 10%. Pair canaries with expand-and-contract migrations and tolerant readers.

**Edge cases and exceptions:**

- **Single revision mode defeats the canary.** The new revision replaces the old as soon as it's ready, and the traffic commands either fail or mean nothing. Assert multiple revision mode in `preDeploy` and fail the job if it's off.
- **Cancelled is not failed.** `on: failure` runs when a hook fails. If someone cancels a run mid-canary, don't assume the rollback ran; check the traffic weights after any cancelled production run (check the current docs for how hooks behave on cancellation).
- **Traffic is lumpy.** A mobile push to millions sends a wave of lookups within a minute. A canary judged on the quiet minute before the wave learns little, so make the watch long enough to include ordinary traffic.

### Templates: includes and extends

**In plain English:** templates are reusable chunks of YAML. One kind you may choose to paste in; the other is a frame your whole pipeline must fit inside.

**The everyday analogy:** an includes template is a recipe you photocopy into your own cookbook: handy, and you can leave it out. An extends template is a franchise kitchen: head office fixes the menu, the ovens and the hygiene steps, and each branch only chooses what goes on the specials board. Where the analogy breaks: a franchisee can quietly use their own supplier, but an extends template rewrites the pipeline at compile time, so a refused step never exists at all.

Templates come in two kinds, and the difference matters for security:

- An **includes** template is pasted in. `- template: templates/dotnet-build-test.yml` drops those steps where the line is. It's reuse, not control: the pipeline author decides whether to include it.
- An **extends** template wraps the whole pipeline. The pipeline file says `extends: template: service.v1.yml@templates` and passes **parameters**. The template decides the stages, the jobs, the pools, the checks it relies on and which user steps are allowed. It's like inheritance: the pipeline can fill in the blanks the template offers, and nothing else.

An extends template can:

- **Iterate** over user-supplied steps with `${{ each }}` and drop or rewrite any it doesn't allow (inline scripts in deploy stages, for example).
- **Inject** steps before and after the user's steps in every job: credential scanning, SBOM generation, test-result publishing.
- **Restrict** logging commands for user steps with `target: commands: restricted` and `settableVariables`, so a step that prints attacker-controlled text can't set variables for later steps.
- **Fix** pools and environments to an allowed list with typed parameters.

Pin the template repository to a **tag** (`ref: refs/tags/v1.4.0`), not a branch, so a change to the template doesn't silently change every pipeline. Upgrades become a pull request per service.

#### Worked example: a step the template refuses

A team adds `- task: AzureCLI@2` to `extraTestSteps` to clean up a test database before its tests. When the run compiles, the `${{ each }}` loop in `service.v1` sees a task name starting with `AzureCLI` and swaps the step for one that prints "Azure tasks are not allowed in extraTestSteps" and exits 1. The build stage fails in its first minute, long before any job holds an Azure credential. The team moves the clean-up into their integration tests against a throwaway database ([Ch 10](#net-testing)), which is where it belonged anyway.

> **Boundary check:** an extends template constrains the *shape* of a pipeline, not the *code* it builds. A malicious unit test can still do anything the build agent can do. That's why build agents hold no Azure identity, and why team steps get restricted logging commands.

**Edge cases and exceptions:**

- **Tags can move.** Pinning `refs/tags/v1.4.0` only helps if nobody can delete and re-create the tag. Restrict who can create, delete or force-push tags in `pipeline-templates`.
- **Matching on task names is a blocklist.** A task the list doesn't name passes, and tasks can also be referenced by their GUID instead of their name. Where the stakes are high, allow only `script` steps and refuse everything else.

### Required templates: making the template mandatory

**In plain English:** a required template check is a rule on a resource that says "only pipelines built from this exact frame may use me".

**The everyday analogy:** a hospital pharmacy that hands out controlled drugs only against the hospital's own printed prescription form. A doctor's handwritten note, however correct, gets nothing. Where the analogy breaks: the pharmacist reads the form, but Azure Pipelines checks the *reference* (repository, ref and path), not the content, so an identical copy of the file fails and a tampered approved file passes.

A template is only a control if pipelines can't avoid it. The **required template** check does that. You add it to a **protected resource**, usually the production **service connection** or the production **environment**, naming the repository, the ref and the template path. When a stage uses that resource, the check passes only if the pipeline **extends** that template. A pipeline that deploys with a hand-written job fails the check, however correct its YAML looks.

> **Watch out!** The required template check applies only when the pipeline uses `extends`. An `includes` of the same file doesn't satisfy it. And if the check names `refs/heads/main` of the template repository, anyone who can push to that branch controls every production deployment. Protect the template repository's branches as tightly as production itself.

> **Mini-challenge:** a team copies the stages of `service.v1.yml` into their own `azure-pipelines.yml`, line for line, and the production stage fails the required template check. They then pull the same file in with `- template: service.v1.yml@templates` under `stages:`, pointing the repository resource at `refs/heads/main`. Why does it still fail, and what has to change?
>
> <details><summary>Answer</summary>
>
> Two reasons. An `includes` of the file never satisfies the check, whatever it contains: only `extends` does. And the check names the tag `refs/tags/v1.4.0`, so a reference to `refs/heads/main` doesn't match even with `extends`. The pipeline must use `extends: template: service.v1.yml@templates` with the repository resource pinned to the tag the check names.
>
> </details>

> **Boundary check:** the required template check proves *which* template ran, not that the template is any good. It moves your risk into the template repository, so review and protect that repository like production.

**Edge cases and exceptions:**

- **Template upgrades need the check to follow.** When `v1.5.0` ships, services that move to it fail the check until it accepts the new ref. Plan each release as two steps: allow the new tag alongside the old one (check the current docs for listing more than one template), migrate services, then remove the old tag.
- **Put the check where the credential is.** A check on the environment alone doesn't stop a hand-written job using the production service connection outside any environment. ParcelPath puts it on the connection and the pool, which are what a deployment can't do without.

### Protected resources: who owns the gate

**In plain English:** a protected resource is anything worth guarding that a pipeline borrows: a place to deploy, a credential, a pool of machines, a bag of secrets. The rules live on the thing, not on whoever borrows it.

**The everyday analogy:** a bank vault keeps its own signing-out book and needs two key holders, whichever teller is asking. Nobody hands a new teller a vault key with their uniform.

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

> **Boundary check:** checks and pipeline permissions protect resources used by YAML pipelines. Classic release pipelines don't honour checks on service connections (check the current docs), which is why ParcelPath took production rights away from the classic releases instead of adding checks to `azure-prod-legacy`.

**Edge cases and exceptions:**

- **Open access is one click away.** Any resource administrator can switch "all pipelines" back on. Alert on that change from the audit stream.
- **Project administrators usually inherit admin rights on resources.** Count them when you list who can change a gate, and keep the group small.

### Approvals and checks, in the order they run

**In plain English:** before a stage may start, every guard on every resource it uses must say yes, and the guards are asked in a fixed order so that people are only bothered when it matters.

**The everyday analogy:** boarding a flight. Passport control first (static checks: may you fly this route at all?), then someone checks your boarding pass (approvals), then the gate waits for boarding time and clear weather (dynamic checks), and finally the jet bridge takes one plane at a time (the lock). Nobody at the gate is asked about a passenger who failed passport control.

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

#### Worked example: Wednesday's push, replayed under the new rules

The developer pushes `hotfix/branding-leak` at 16:18 and the run builds. At the production stage, branch control sees `refs/heads/hotfix/branding-leak`, fails the stage at once, and nobody is paged. The developer opens a pull request to `main`; it merges at 16:55 after review. The new run's approvals arrive at 17:10, but business hours closed at 17:00, so the run waits for the morning, unless an environment administrator bypasses the business hours check under an emergency change, which the checks panel records. Slower than 16:40, and every step has a name against it.

> **Boundary check:** checks guard the moment a stage *starts*. Once the production stage is running, a freeze window that opens or an alert that fires mid-deployment doesn't stop it. Watching during the deployment is the job of `postRouteTraffic`, its smoke tests and its alerts.

**Edge cases and exceptions:**

- **A broken freeze function blocks everything.** If the function is down, every evaluation fails and the stage times out. Failing closed is right, but alert on the function's errors so a hotfix isn't blocked by a silent outage.

### Exclusive lock and lockBehavior

**In plain English:** an exclusive lock lets only one run deploy to a resource at a time, and `lockBehavior` decides what happens to the runs queuing behind it.

**The everyday analogy:** single-track railway lines used a physical token: a driver may enter the section only while holding the one token for it. `sequential` is every train waiting its turn. `runLatest` is the signaller cancelling the older trains because only the newest timetable matters. Where the analogy breaks: a cancelled train strands its passengers, but a cancelled run loses nothing if the latest run contains its commits, which holds for code on `main` and fails for one-off migrations.

Two runs deploying to the same environment at once is how you get half a release. The **exclusive lock** check makes a resource usable by one stage at a time. How the queue behaves is set in YAML with **`lockBehavior`**, on the pipeline or on a stage:

- **`runLatest`** (the default when the lock check exists and you don't say otherwise): only the **latest** run gets the lock; older waiting runs are cancelled. Good for "always deploy the newest commit".
- **`sequential`**: every run gets the lock in turn. Good when each run must deploy, for example one migration per run.

> **War story:** a team at another company set an exclusive lock on production and didn't set `lockBehavior`. During a busy afternoon, three merges queued three runs. `runLatest` cancelled the first two, which was fine for the code, but the first run carried a database migration that the third run's code needed. The third run deployed code against an old schema. **Lesson:** `runLatest` assumes every run contains everything the earlier ones did. If your runs carry one-off migrations, use `sequential` or make migrations idempotent and cumulative ([Ch 4](#net-efcore) covers migration bundles in pipelines).

> **Mini-challenge:** `tracking-prod` has an exclusive lock and no `lockBehavior`. A production deployment takes 25 minutes. Commits A, B and C merge to `main` at 10:00, 10:05 and 10:10, each queuing a run that reaches the lock straight away. Which runs deploy, and does commit B reach production?
>
> <details><summary>Answer</summary>
>
> The default is `runLatest`. Run A takes the lock at 10:00 and deploys until 10:25. Runs B and C wait; when A releases the lock, only the latest, C, gets it, and B is cancelled. Commit B still reaches production at about 10:50, because run C was built from `main` after B merged. That's why `runLatest` is fine for cumulative code and dangerous for runs that carry one-off steps.
>
> </details>

> **Boundary check:** the lock serialises stages that use *this* resource. `tracking-prod` and `retailer-config-prod` don't block each other, and a deployment done outside the pipeline ignores the lock entirely.

**Edge cases and exceptions:**

- **The watch window holds the lock.** A 10-minute `postRouteTraffic` watch with three runs queued under `sequential` is half an hour of waiting. Keep watches proportionate, or use `runLatest` where runs are cumulative.

### Service connections and workload identity federation

**In plain English:** a service connection is the pipeline's badge for Azure. With federation the badge is minted fresh for each run and goes stale quickly, so there's nothing worth stealing in storage.

**The everyday analogy:** a client secret is a copied master key: it opens every door, works for whoever holds it, and nobody notices a missing copy. Federation is a hotel key card: reception (Entra ID) programmes it after checking your booking (the federated credential), and it opens one room (one resource group) for a short stay. Where the analogy breaks: a hotel card lasts days, while a federated token is minted per run, so very long scripts need care (see below).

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

#### Worked example: what a leaked credential buys

| | `azure-prod-legacy` secret in a log | Federated token from `sc-retailer-config-prod` in a log |
|---|---|---|
| Who can use it | Anyone, from anywhere | Anyone, until it expires |
| For how long | Until someone rotates it; it had been valid since 2025 | The access token's lifetime, typically around an hour (check the current docs) |
| What it reaches | Contributor on the whole production subscription | `rg-retailer-config-prod` only |
| Can it mint more? | Yes, it *is* the credential | No: a new token needs a run that passes the connection's checks |

ParcelPath's rules for connections:

- **One connection per service per environment** (`sc-retailer-config-prod`; the registry push uses `sc-acr-wif`), each with its own user-assigned managed identity, so one compromised pipeline can't touch another service.
- **Roles on the resource group**, not the subscription. Contributor on `rg-retailer-config-prod` at most; narrower built-in roles where they fit (check the current built-in roles for App Service and Container Apps).
- **User-assigned managed identities rather than app registrations**, because a platform team can manage them in IaC without Entra application permissions, and because managed identity tokens live longer than an app registration's federated token: Microsoft's troubleshooting guidance suggests a managed identity when long scripts hit "client assertion is not within its valid time range" after about an hour.
- **Grant access to all pipelines: off.** **Required template: on.**

> **Boundary check:** federation removes the stored secret, not the power. Whatever the identity's roles allow, every step in an authorised production job can do, including a compromised script. Scope and checks remain the real controls.

**Edge cases and exceptions:**

- **Role assignments aren't instant.** A brand-new identity's first deployment can fail with an authorisation error while the assignment propagates. Wait and re-run; don't widen the role.
- **One identity behind two connections** means a staging run's token carries production rights. One identity per service per environment, always.
- **Deleting a connection you created manually leaves the identity and its roles behind.** Manage identities and role assignments in IaC so orphans get removed.

> 🔗 **Deep dive:** the same federation from GitHub Actions, with the subject bound to a GitHub environment, is in [6. GitHub Actions: federated credential setup](#sec-managed-identity/h-6-github-actions-federated-credential-setup), and the subject traps are in [Q895. Environment subject breaks GitHub federated credentials](#sa-m18/h-q895-environment-subject-breaks-github-federated-credentials).

### The Azure DevOps issuer retirement: 1 July 2027

**In plain English:** the token a pipeline hands to Entra ID is signed by an issuer. Microsoft is closing the old Azure DevOps issuer, and connections that still trust it stop working on 1 July 2027.

**The everyday analogy:** a country replacing its passport office. Old passports stay valid until a fixed date, with a warning stamp at every border in the final year; renewing early is dull, renewing at the airport on the day is miserable. Where the analogy breaks: the person who sees the warning often can't fix it, because the identity's owner has to add the new trust record.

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

> **Boundary check:** converting the issuer changes how a pipeline proves who it is, not what it may do. A connection with subscription-wide Contributor is just as dangerous on the Entra issuer, so use the conversion visit to scope it down.

**Edge cases and exceptions:**

- **Multitenant app registrations can't move yet.** The Entra issuer doesn't support them (`AADSTS70052`), so plan a single-tenant app or a managed identity instead.
- **Docker registry and extension-created connections are in scope too.** Search every connection type, not just Azure Resource Manager.
- **Identities have a cap on federated credentials** (20 per identity at the time of writing; check the current limit). An identity shared by many connections can hit it mid-conversion: another reason for one identity per connection.

### Agents: Microsoft-hosted, Managed DevOps Pools and self-hosted

**In plain English:** an agent is the computer that actually runs a job. The choice is who owns it, which network it sits in, and whether it's wiped between jobs.

**The everyday analogy:** Microsoft-hosted agents are hire cars: clean every time, fine on public roads, not allowed into your private car park. Managed DevOps Pools are a leased fleet the leasing company services but parks inside your gates. Self-hosted agents are your own car: it goes anywhere, and the servicing and whatever the last passenger left in the footwell are yours.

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

> **Boundary check:** Managed DevOps Pools hands patching to Microsoft, not trust. Jobs from every pipeline that can use the pool share its network position and any pool identity, so a pull-request build on a VNet-injected pool reaches whatever the subnet reaches. Keep PR validation on Microsoft-hosted agents or a separate pool.

**Edge cases and exceptions:**

- **Keeping agent state** for warm caches undoes "fresh every time": one pipeline's leftovers are visible to the next. Enable it only on pools that run one trust level of work.
- **Subnets run out.** A VNet-injected pool needs a delegated subnet with room for its maximum agent count (check the current sizing rules); a full subnet means peak-week deployments queue.

### Secrets: variable groups, Key Vault and the limits of masking

**In plain English:** a pipeline secret is a value the pipeline must hold briefly and never show. Azure Pipelines can fetch it from Key Vault and blank it out of logs, but the blanking is a courtesy, not a lock.

**The everyday analogy:** log masking is a sub-editor with a list of banned words, inking each one out exactly as listed. Write the word backwards, in Morse or split across two lines, and it goes to print.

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

> **Mini-challenge:** a contract-test script runs `echo "${CARRIER_API_KEY:0:4}"` to "check the key loaded", and prints nothing. The developer switches to `./run-contract-tests.sh $(CarrierApiKey)` and it works. Name both problems.
>
> <details><summary>Answer</summary>
>
> First, secret variables aren't put into a script's environment automatically, so `CARRIER_API_KEY` was empty; map it with `env: CARRIER_API_KEY: $(CarrierApiKey)`. Second, the "fix" passes the secret on the command line, where some operating systems record it in process listings and logs. And the original debug line, once it works, prints the first four characters: a substring, which masking never hides. Check that the variable is non-empty instead.
>
> </details>

> **Boundary check:** linking a group to Key Vault changes where a secret is *stored*, not who can *read* it during a run. Any step in a job that loads the group can read every secret in it, so load groups only in the jobs that need them.

**Edge cases and exceptions:**

- **Rotation mid-run.** Values are fetched when the run starts, so a long run keeps the old value. Keep the old secret valid for an overlap window after rotating.

### Caching and test results for .NET

**In plain English:** caching keeps downloaded packages between runs so builds don't fetch the internet every time; publishing test results turns a wall of log text into a list of named, failing tests.

**The everyday analogy:** a restaurant pantry stocked from a written shopping list. If the list (the lock file) hasn't changed, last week's pantry will do; change one line and you restock. Where the analogy breaks: a real pantry can be topped up, but a cache entry is immutable, so a bad entry stays bad until the key changes.

Two things make .NET pipelines fast and honest: caching NuGet packages, and publishing test results so failures show up as tests, not as log text.

**Caching.** The `Cache@2` task saves a folder under a key and restores it on later runs. For NuGet, lock your dependencies (`RestorePackagesWithLockFile` in `Directory.Build.props`, `packages.lock.json` committed), set `NUGET_PACKAGES` to a folder under `$(Pipeline.Workspace)`, and key the cache on a hash of the lock files plus the agent OS. Then restore with `--locked-mode`, so a build fails if the lock file and the project disagree. Pin the SDK in `global.json`; Microsoft's guidance is to disable SDK roll-forward when you use lock files, because implicit dependencies can differ between SDK versions. Caches are **immutable** once written, and they're scoped so that a pull-request build can read the target branch's cache but not write to it.

**Test results.** With the .NET 10 SDK, `dotnet test` can run natively on **Microsoft.Testing.Platform** (MTP) when `global.json` says `"test": { "runner": "Microsoft.Testing.Platform" }`. Then:

- TRX reports come from `--report-trx` (the test projects need the `Microsoft.Testing.Extensions.TrxReport` package), and coverage from `--coverage --coverage-output-format cobertura` (the `Microsoft.Testing.Extensions.CodeCoverage` package).
- Publish with `PublishTestResults@2` (format `VSTest` reads TRX) and `PublishCodeCoverageResults@2`.
- MTP **fails with exit code 8 when a test project runs zero tests**, where VSTest passed silently. That's a feature: an empty test run is a broken test run.
- The `VSTest@3` task doesn't support MTP. ParcelPath calls `dotnet test` from a script and publishes explicitly, so a laptop and an agent behave the same.

Test strategy itself (what to test with `WebApplicationFactory`, Testcontainers and contract tests, and which tests gate which stage) is [Ch 10](#net-testing).

> **Boundary check:** a cache speeds up a correct build; it never makes a build correct. Lock files and `--locked-mode` give reproducibility, and the cache only makes that build faster. If restores from a nearby feed are already quick, the cache's own upload and download can cost more than it saves.

**Edge cases and exceptions:**

- **A version bump without a new lock file fails the restore.** That's the point of locked mode; regenerate `packages.lock.json` in the same pull request.
- **A brand-new test project with no tests fails under MTP** with exit code 8. Use `--ignore-exit-code 8` for that project only while it's being scaffolded, and remove it once tests exist.

### Classic releases in 2026: what is and isn't changing

**In plain English:** classic pipelines still work and have no switch-off date; they're simply where new features stopped arriving.

**The everyday analogy:** a sound old staircase that today's building regulations wouldn't allow. You may keep using it, nobody builds new ones, and it has no handrail.

There's a lot of folklore here, so stick to what Microsoft has said:

- **Classic pipelines are not retired**, and no retirement date has been announced. Existing classic build and release pipelines still run and can still be edited.
- **New organisations** created since 2023 have classic pipeline creation **disabled by default**, and every organisation and project has settings to **disable creation of classic build pipelines and classic release pipelines**.
- **Microsoft recommends YAML**, and new pipeline features land there. Some features don't exist for classic releases at all, for example pipeline caching.
- **Creating new Azure Classic service connections** (the old Azure Service Management type) was discontinued in 2025. That's a different "classic" from classic pipelines; don't confuse them in a migration plan.

So the reason to migrate isn't a deadline. It's that classic releases keep **approvals in the definition**, can't be reviewed as code, can't be forced through a required template, and drift silently, which is exactly what happened on 2 December.

> **Boundary check:** disabling creation stops *new* classic pipelines only. Existing ones still run, can still be edited, and can still hold production rights until you take them away.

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

> **Mini-challenge:** Devika asks for one "release train" pipeline that deploys all 40 services every Thursday, so retailers get a single release note. What do you offer instead?
>
> <details><summary>Answer</summary>
>
> Keep one pipeline per service, each with its own environment history, lock and rollback; one giant pipeline means one service's failed canary holds 39 others hostage. Give Devika the train as a *schedule and a document*: services deploy through their own pipelines as usual, and the Thursday release note is generated from the production environments' deployment histories (commits and linked work items since last Thursday).
>
> </details>

### Azure Pipelines or GitHub Actions?

**In plain English:** both tools can build this chapter's design; the real difference is *where the gates live and who owns them*.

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

**Edge cases and exceptions:**

- **Time zones.** The check runs in UTC. December freezes are easy, because London is on GMT; a summer freeze window written as "09:00" without an offset is an hour out. Store windows as `DateTimeOffset` values with explicit offsets, as `FreezeWindow` does.
- **Fail closed, visibly.** If App Configuration is unreachable, the function throws, the evaluation fails and the run waits. That's safer than "allowed", but alert on the function's failures so nobody mistakes an outage for a freeze.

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

> **Watch out!** Re-running a failed production stage reuses `$(Build.BuildId)`, so the revision suffix `b<BuildId>` already exists, and Container Apps expects revision names to be unique (check the current behaviour). If you allow stage re-runs, add the stage attempt to the suffix, or treat a fix as a new run.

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

> **Boundary check:** swapping back restores the old *code*, not the old *data*. If the new version ran a migration or wrote records in a new shape, the swapped-back version must cope with them, which is why migrations are expand-and-contract ([Ch 4](#net-efcore)).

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

## Check your understanding

1. Why could the fast lane deploy with no approval, when the UAT stage had one?

<details><summary>Answer</summary>

In a classic release, approvals are part of the release definition, per stage. Someone edited the Production stage's approvals off in 2025, and nothing outside the definition could object. In YAML, approvals hang on the environment, where a pipeline edit can't reach them.

</details>

2. A run from `release/2026-12` reaches production at 22:00. Branch control allows `refs/heads/release/*`, approvals are two people, business hours are 08:00 to 17:00. What happens?

<details><summary>Answer</summary>

Branch control passes, so the approvers are notified. Once they approve, the business hours check holds the stage until 08:00, unless an environment administrator bypasses it, which is recorded.

</details>

3. What does a leaked federated access token let an attacker do, compared with a leaked client secret?

<details><summary>Answer</summary>

Act as that one identity, within its role assignments, until the token expires. It can't mint new tokens. A client secret works from anywhere until rotated and is itself the means to mint tokens.

</details>

4. You find a service connection showing the issuer deprecation warning, but you don't own its managed identity. What do you do?

<details><summary>Answer</summary>

Open the connection, copy the issuer and subject identifier Azure DevOps shows, and hand them to the identity's owner to add as a federated credential. Then verify the connection. Never type the subject by hand.

</details>

5. Which would you choose for a job that runs EF Core migration bundles against Azure SQL behind a private endpoint: Microsoft-hosted, Managed DevOps Pools or self-hosted?

<details><summary>Answer</summary>

Managed DevOps Pools injected into the virtual network: it can reach the private endpoint, Microsoft patches it, and it gives a fresh agent by default. Microsoft-hosted can't reach private endpoints; self-hosted adds patching and contamination risk for no gain.

</details>

6. A secret is a JSON document holding three passwords. One password appears in a log. Why wasn't it masked?

<details><summary>Answer</summary>

Masking replaces the exact registered value, here the whole JSON document. A single value inside it is a different string. Store each value as its own secret.

</details>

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
