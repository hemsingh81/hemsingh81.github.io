---
title: Ch 9 · Azure DevOps multi-stage YAML pipelines
track: .NET & Azure
date: 2026-12-12
summary: How ParcelPath closed the old classic release path that let a hotfix reach production with no approval and a stored secret. Covers multi-stage YAML, deployment strategies, extends templates with required template checks, environments, approvals and checks, workload identity federation and the 2027 issuer retirement, Managed DevOps Pools, Key Vault-linked secrets and the limits of masking, .NET caching and test results, Container Apps canaries and App Service slots, and a comparison with GitHub Actions.
---

Many buildings have a small door at the back. Everybody knows it, somebody uses it now and then, and nobody mentions it in a meeting. ParcelPath's way to production has a door like that. After this page, you can build one road from code to production with Azure DevOps YAML pipelines. Its gates stay shut, even when somebody edits the pipeline.

## Learning objectives

After reading this page, you'll be able to:

- Explain stages, jobs, environments and templates
- Choose where to put approvals and checks
- Fix pipeline access so it uses no stored secrets
- Choose the right kind of build agent
- Plan a move from classic releases to YAML

## In short

A **pipeline** (an automatic set of steps) is a promise about how code reaches production. A **classic release pipeline** keeps that promise in a setup that anyone with edit rights can quietly change. A **multi-stage YAML pipeline** keeps the *steps* in Git, where they are reviewed like code.

It keeps the *gates* (checks that can stop a run) on the **resources** the pipeline uses. There, only the owners of those resources can change them. That split is the whole idea of this chapter.

The parts, from code to production:

1. **Stages, jobs and steps.** A YAML pipeline is a list of **stages** (build, test, deploy to staging, deploy to production). Each stage holds **jobs**. A job runs on one agent (a build machine). Each job runs **steps** (scripts and tasks) in order.
2. **Deployment jobs** are jobs that deploy to an **environment**. They record deployment history, and they run a **strategy**: `runOnce`, `rolling` (virtual machines only) or `canary` (a small share first). Each strategy has hooks (points to add steps) for deploying, sending traffic, watching and rolling back.
3. **Templates** let one team own the shape of every pipeline. An **includes** template inserts steps. An **extends** template wraps the whole pipeline. A **required template** check makes Azure Pipelines refuse to use a protected resource unless the pipeline extends the approved template.
4. **Protected resources** (environments, service connections, agent pools, variable groups, secure files and repositories) have **approvals and checks**. The list is: approvals, branch control, business hours, Invoke Azure Function, Invoke REST API, Query Azure Monitor alerts, required template, evaluate artifact and exclusive lock. These are set outside the YAML, so editing the pipeline cannot remove them.
5. **Service connections** (saved sign-ins to another system) with **workload identity federation** let a pipeline swap a short-lived token for Azure access, with no stored secret. The **Azure DevOps issuer** (the system that creates the token) for these connections was deprecated (marked for removal) on 1 July 2026. It **retires on 1 July 2027**. Change to the **Microsoft Entra issuer**.
6. **Agents** run the jobs. There are three kinds:
   - **Microsoft-hosted** (new each time, on the public network, nothing for you to patch);
   - **Managed DevOps Pools** (run by Microsoft, inside your virtual network, with your images, a new agent every time by default);
   - **self-hosted** (yours to patch and secure).
7. **Secrets** that must exist come from **variable groups linked to Key Vault**. Masking (hiding values in logs) is only a best effort, not a protection. It does not hide parts of a value, encoded forms or pieces of structured secrets.

ParcelPath's rule after this chapter: **no person and no pipeline edit can put code in production.** Only one thing can: a run of the approved template, from a protected branch. The run goes through an environment, and the platform team owns its checks.

It uses a federated identity limited to one resource group. Emergency changes use the same path, only faster, never a side door.

> 🔗 **Deep dive:** how federation works with identities (issuer, subject, audience, client assertion) is taught once in [Workload identity federation: trust a token from somewhere else](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else). Deployment strategies in general (blue-green, canary, feature flags) are in [Zero-downtime deployments](#services-deployments). Pipelines for infrastructure, with what-if and deployment stacks, are in [Azure Pipelines: Bicep with what-if and a Deployment Stack](#az-iac/h-azure-pipelines-bicep-with-what-if-and-a-deployment-stack). This chapter is about the application pipeline that a .NET team owns.

## Words you need

| Word | Simple meaning |
|---|---|
| Pipeline | Automatic steps that build and deploy code |
| YAML | A simple text format for settings files |
| Stage | A big part of a pipeline, such as build or production |
| Agent | The machine that runs the pipeline steps |
| Environment | A named target that records what was deployed to it |
| Check | A rule that must pass before a stage can start |
| Template | A shared YAML file that many pipelines reuse |
| Service connection | A saved sign-in from Azure DevOps to another system |
| Workload identity federation | Sign-in with a short-lived token, with no stored password |
| Secret | A password or key that must stay private |
| Canary | Give a new version a small share of traffic first |
| Rollback | Go back to the previous version |
| Change freeze | A period when only urgent fixes are allowed |
| Hotfix | An urgent fix to production |

## The hotfix that skipped the queue

This story shows a change that reached production by a side door. A freeze in a calendar invite did not stop it.

### Day one: a freeze that lived in a calendar invite

You arrived on **Tuesday 1 December 2026**, just before ParcelPath's **peak change freeze** (a time when changes are limited). It starts with peak week on **Tuesday 15 December**. The freeze was announced as it is every year: an email from **Vikram** and a calendar entry called "PEAK FREEZE: fixes only, CAB approval".

There was also a pinned message in the engineering channel. (CAB is the change approval board.) In the weeks before, the team rule was already "fixes only, each with a change record and two approvers".

Nothing in Azure DevOps knew about any of it.

**Manoj** owns Azure DevOps and the Container Apps environments. He had spent two years moving services to YAML. Of ParcelPath's 40 services, 31 had YAML pipelines.

Nine still deployed through **classic release pipelines**: both App Service apps (`retailer-portal` and `returns-api`) and seven Container Apps services, including `retailer-config-api`. On your first afternoon he turned his laptop to show you the release list: nine classic definitions, all with green ticks.

"They work, and nobody wants to touch them before peak," he said. That was reasonable. It was also the weak point.

### What ParcelPath was running

The YAML services looked healthy on paper. But each team had copied a pipeline from another team. So 31 pipelines had 31 slightly different shapes. Some deployed through environments with approvals. Some deployed from a plain job with no environment at all. The classic pipelines were older and much less strict:

- **`retailer-config-api`** serves each retailer's brand style, return address and message settings. It was deployed to Azure Container Apps through a classic release with three stages: Dev, UAT (user acceptance testing) and Production.
- The release used a service connection called **`azure-prod-legacy`**. It was an app registration with a **client secret** (a password). It had **Contributor** (full change rights) on the whole production subscription, with "Grant access permission to all pipelines" ticked.
- The same secret had been copied into a variable group (a shared set of values) called `legacy-deploy`. This was because a script in another pipeline ran `az login --service-principal` and needed it.
- In March 2025, during an outage, someone added a **hotfix fast lane**. It was an automatic trigger that deployed to Production from any `hotfix/*` branch, with approvals switched off "for now". That person later left. The fast lane stayed.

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

*Two paths into production. The UAT path had an approval. The fast lane had none, and the freeze rules existed only in people's calendars.*

### Wednesday 2 December, 16:40: the fast lane

On your second morning, a retailer's tracking page showed **another retailer's logo and return address**. At 10:21 Kavita switched off the branding feature flag (an on/off switch in the app). That hid the leak but did not fix it.

The cause was a singleton cache (one shared copy for the whole app) that kept a scoped `DbContext` (an object meant for one request). That problem is the subject of [Ch 3](#net-aspnetcore). The code fix was one line, and Divya wanted branding back before the evening traffic.

A developer on the retailer integrations team made the one-line change on a branch called `hotfix/branding-leak` and pushed it at 16:18. There was no pull request (a request for review), because the fast lane did not need one.

The classic build ran, and the fast lane did exactly what it was built to do. At **16:40**, the fix was in production. No one reviewed it. No one approved it. No one was asked.

At 17:20 Manoj was looking at the Container Apps revision list for another reason. He saw a production revision created at 16:40, with no matching run in any YAML pipeline and no change record. He wrote in the platform channel: "Who deployed retailer-config at twenty to five?" The answer was polite and honest: "I used the hotfix lane, like the wiki says."

It worked. That was the frightening part. (The rest of that week is in [the ParcelPath story](#net-story). The one-page pipeline decisions are in the [cheat sheet](#net-cheatsheet).)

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
    17.20 : Manoj sees a production deployment with no change record
    19.10 : The fast lane and its 2025 history found
    21.30 : Sanjay finds the client secret in a variable group
```

*A correct fix, two weeks before the freeze, that no person approved. Next time the same path would carry whatever was pushed to it.*

### Wednesday evening: reconstructing the path

You, Manoj and **Sanjay**, the security engineer, spent the evening working out how the fix had reached production. Four findings made the room quiet.

1. **Nobody could say who had switched off the Production approval.** Azure DevOps **auditing was off**, which is the default. The release definition's own history showed the change in March 2025, made by an account that no longer existed.
2. **The secret was in places where it should not be.** `azure-prod-legacy` held a client secret with Contributor on the production subscription. The same value was in a variable group that four pipelines could read. Any of them could have deployed anything anywhere in production.
3. **The freeze did not stop anything.** No check anywhere knew the dates or the "fixes only" rule. Even on the YAML services, the same push would have been stopped only where an environment happened to have an approval.
4. **It was a near miss, not a success.** ParcelPath's wiki page about hotfixes said "branch from the last release tag". The developer happened to branch from `main`. If they had followed the wiki, the build would have used the 14 November tag. It would have silently removed three weeks of changes, through a path with no gate.

At Thursday's review, **Neha** asked the question that everyone was thinking. "If I had been asked to ship that fix, I would have used the fast lane too. It's in the wiki. How were they supposed to know?" She was right.

The developer had followed a path that the system offered. The solution was to stop offering it.

> **Aha!** In a classic release, the approvals are part of the **pipeline definition**. So anyone who can edit the release can remove them. In YAML, approvals and checks belong to the **resource** (the environment, the service connection). So editing the pipeline cannot remove them. That is the difference between a real gate and a polite request.

### The plan: close the road now, migrate in January

**Vikram** wanted every classic release removed before peak. You argued against it, and he agreed after one question: "Is rewriting nine deployment pipelines two weeks before peak a change?" It was, and a risky one. So the plan had two parts.

**By Friday 4 December (no application changes):**

1. Turn on **auditing** and send it to Log Analytics.
2. **Remove production rights from classic releases**: delete `azure-prod-legacy`, the `legacy-deploy` group and the client secret. Classic releases keep Dev and UAT only.
3. **Block the creation of new classic build and release pipelines.**
4. Give every service a production **environment** owned by the platform team, with **approvals, branch control, a freeze check, business hours and an exclusive lock**. Add a **workload identity federation** connection on a **user-assigned managed identity** (an Azure identity you create and attach), limited to one resource group.
5. For the nine classic services, add a small YAML **production-only pipeline**. It takes the artefact (build output) that the classic build made and deploys it through that environment. Now every service has one path to production.

**January, after peak (the migration):**

6. Publish one **extends template**, `service.v1.yml`, with a **required template** check on every production service connection.
7. Move the nine services to full YAML pipelines, two a week, starting with `retailer-config-api`.
8. Move deploy jobs that need the private network to the **Managed DevOps Pool** `parcelpath-managed-pool`, and remove the three long-running self-hosted agent VMs.

The proper cache fix from Ch 3 went through the new production-only pipeline for `retailer-config-api` as an emergency change. It came from `main`, through a pull request, with two approvers, in business hours. Nobody had to remember any of those rules, because the environment enforced them.

This chapter builds that pipeline, which later grew into the January template.

## How it works under the hood

You see a pipeline as a whole, then its parts: deployments, templates, checks, connections, agents and secrets.

> [!IMPORTANT]
> Put gates on protected resources, not in the pipeline file. Editing the pipeline can't reach them there.

### A pipeline in one picture

**In plain English:** a pipeline is a written path from a commit to a running service. A YAML pipeline writes the path in a file next to the code. The guards along the path are set up somewhere that the file cannot reach.

**The everyday analogy:** think of a YAML pipeline as a **recipe card** that a kitchen follows. The card (the YAML) says what to cook and in what order. The kitchen (Azure Pipelines) decides which cook (agent) does each part. The food safety rules (checks on protected resources) are fixed on the fridge and the oven, not written on the card. So a cook cannot cross them out.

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

*Stages run in order by default. Jobs inside a stage run at the same time unless one depends on another. Every stage that uses a protected resource waits for that resource's checks.*

The key facts:

- A **stage** is the unit of approval. Before a stage starts, Azure Pipelines collects every protected resource the stage uses and runs all their checks. A stage either runs fully or not at all.
- A **job** runs on one agent, so the steps in a job share the same files. Jobs pass files to each other through **pipeline artefacts**, and values through **output variables**.
- A **step** is a script (`script`, `bash`, `pwsh`) or a **task** (`DotNetCoreCLI@2`, `AzureCLI@2`). A task is a ready-made action with versioned inputs.
- A **deployment job** is a special job that deploys to an **environment**. It records history for that environment. It does not get the source code by default, so add `checkout: self` if you need it. The `deploy` hook downloads the pipeline's artefacts automatically.

#### Worked example: one commit to production

Here is a normal Tuesday run of `retailer-config-api` after the January migration, with illustrative times:

| Time | What happens | What it waits for |
|---|---|---|
| 09:02 | A pull request is merged to `main`. The trigger puts a run in the queue | Nothing |
| 09:03 to 09:09 | Build stage on a Microsoft-hosted agent: restore, build, test, push the image | Only the registry connection's required template check, which passes in seconds |
| 09:10 to 09:17 | Staging stage: canary deployment to `retailer-config-staging` | Branch control on staging |
| 09:18 | Production stage asks for checks | Two approvers |
| 09:41 | Second approval. Freeze function says `allowed`. Business hours are open. No alerts are active. Lock granted | Nothing more |
| 09:42 to 09:58 | Canary at 10%, a 10-minute watch, then promotion (all traffic) | The smoke tests (quick basic tests) |

Fifty-six minutes, and twenty-three of them were people. That balance is normal and healthy. The machines are quick, and the gate is slow on purpose because a human decides.

> **Where this stops:** the picture shows the planned path, not everything that can happen. A pipeline controls only the deployments that go through it. Anyone with Contributor on the resource group can still change a Container App from the portal, and the environment's history will never know. Close that door with Azure RBAC (role-based access: people get Reader in production), not with more YAML.

**Special cases:**

- **Jobs in one stage run at the same time by default.** Two jobs that both migrate the same database will clash. Add `dependsOn` between them, or put the work in one job.
- **"All or nothing" is true for the checks, not for the work.** A deployment job that fails half-way leaves half its steps done. A stage has no transaction around it. Make every deploy step safe to run again, so a repeated stage reaches the right result.
- **Skipped is not failed.** A production stage whose condition is false shows as skipped, and the run can still be green. Check the environment's history to see what shipped, not the list of runs.

### Compile time and run time

**In plain English:** Azure Pipelines reads your YAML twice. First it decides what the pipeline *is*: which stages, jobs and steps exist. Then, while the pipeline runs, it fills in the values. Anything that decides the shape must be known at the first reading.

**The everyday analogy:** a wedding.

- The invitations are printed weeks before: who is invited, which place, which food (compile time).
- The seating plan is decided on the morning, when you know who came (`$[ ]`, run time).
- The name on each place card is written at the last moment (`$(x)`).

You cannot invite a new guest by changing a place card. Where the analogy fails: an uninvited guest can get into a wedding. But a stage that is not in the compiled plan simply does not exist. That is exactly why templates can enforce rules.

Most YAML confusion comes from not knowing *when* something is worked out. There are three moments:

| Syntax | Worked out | Typical use |
|---|---|---|
| `${{ parameters.x }}`, `${{ if }}`, `${{ each }}` | **Compile time**, before the run starts, when templates are expanded | Shaping the pipeline: which stages exist, which steps are allowed |
| `$[ variables.x ]`, `$[ dependencies... ]` | **Run time**, when a job or stage is about to start | Conditions and values from earlier jobs |
| `$(x)` | **Run time**, just before a task runs, by replacing the text | Passing values to task inputs and scripts |

**Template expressions** are the security tool. They run before anything else runs. So a template can check the steps that a pipeline author passed in, and refuse or rewrite them.

A pipeline author cannot use a run-time variable to change the shape, because the shape was fixed before the variable existed. That is why ParcelPath's template takes **typed parameters** (`string` with a list of allowed values, `boolean`, `stepList`).

It never takes raw strings that become part of the pipeline structure.

> **Watch out!** `$(var)` inside a `${{ }}` expression is only text at compile time. Also, a pipeline variable that is "settable at queue time" can be changed by anyone who can start a run. Anything that decides *where* code goes (environment, service connection, pool) should be a template parameter with a fixed list of values. It should never be a queue-time variable.

#### Worked example: the production stage that never appeared

Before the template, one team's pipeline worked out its target in a script, with `echo "##vso[task.setvariable variable=target]prod"`. Then it used `${{ if eq(variables.target, 'prod') }}` to add a production stage. The production stage never appeared.

At compile time `target` did not exist yet. So the condition was false, and the stage was removed before the script ever ran. The team then "fixed" it by making `target` settable at queue time.

That meant anyone starting a run could type `prod`. `service.v1` replaces both with a typed parameter whose allowed values are fixed in the template.

> **Where this stops:** compile-time rules cover only what is written in the YAML. They can refuse an `AzureCLI@2` step. They cannot see what an allowed `script` does once it runs. Identities and checks limit behaviour at run time, not template expressions.

**Special cases:**

- **Only some built-in variables exist at compile time.** `Build.SourceBranch` does. Many others are empty until run time. When a `${{ if }}` never becomes true, check the "available in templates" column in the docs for predefined variables.
- **Variable groups are read at run time.** Their values, linked to Key Vault or not, are not known when templates expand. So never change the pipeline's shape based on them.
- **Give your parameters types.** A parameter with no type is a string, and expressions treat a non-empty string as true. So `'false'` can turn a branch on (check the type rules in the expressions docs). A `boolean` parameter behaves as you expect.

### Environments and deployment jobs

**In plain English:** an environment is a named place that you deploy to. It remembers every deployment, and it holds the guards for that place.

**The everyday analogy:** a hospital operating room. It has its own sign-in book and its own rules on the door: clean clothes on, consent signed, the right patient. Whichever surgeon arrives, the door asks the same questions. Where the analogy fails: an operating room holds a real patient, but an empty Azure Pipelines environment holds nothing. So its history records what pipelines *said* they deployed, not a live list of what is running.

An **environment** is a named target, such as `retailer-config-prod` or `tracking-prod`. It can be empty and only record history. Or it can hold **resources**: Kubernetes namespaces or virtual machines. For Container Apps and App Service, ParcelPath uses empty environments. The deployment goes through a service connection, and the environment exists to hold **history and checks**.

Each deployment job records which run, which commit and which artefact reached the environment. On Wednesday night, the question "what is in production now, and which commit is it?" took forty minutes for the classic release. For a YAML service, it took one page.

> **Interview tip:** when someone says "environments are just labels", correct them politely. The environment is the **protected resource** that holds the checks, and the **deployment record** that an auditor asks for. A pipeline that deploys from a plain job with no environment has no gate and no history.

> **Where this stops:** environment history is only complete if every deployment goes through a deployment job. A change made with `az containerapp update` from a laptop leaves no record there. The Azure activity log records what really changed. The environment records what the pipeline did.

**Special cases:**

- **A typing mistake can create a new environment.** A YAML pipeline may name an environment that does not exist. Then Azure Pipelines can create it automatically, with no checks. (This depends on the user's permissions; check the current docs). `trackng-prod` would be a twin with no gate. `service.v1` builds environment names from a fixed list. The required template check on the service connection still blocks a deployment that did not come through the template.

### Strategies: runOnce, rolling and canary

**In plain English:** a strategy is the set of steps for a deployment. Put the new version in, send it some traffic, watch, then keep it or undo it.

**The everyday analogy:** a restaurant changes its curry recipe. `runOnce` changes it for every table tonight. `rolling` changes it one kitchen station at a time. `canary` gives the new curry to one table in ten, watches their faces for ten minutes, then decides. Where the analogy fails: diners complain out loud. A canary only "complains" through the signals you chose to watch. So a broken page that nobody checks looks perfectly fine.

A deployment job runs one **strategy**, and each strategy runs **lifecycle hooks** (named points where your steps go):

- `preDeploy`: prepare (for example, warm up caches or check requirements).
- `deploy`: put the new version in place. Artefacts download here automatically.
- `routeTraffic`: send traffic to the new version.
- `postRouteTraffic`: watch it (smoke tests, alerts, error rates).
- `on: failure` and `on: success`: roll back, or promote and clean up.

| Strategy | What it does | Where it really works | ParcelPath use |
|---|---|---|---|
| `runOnce` | Runs every hook once, then success or failure | Any target, including Container Apps and App Service through a service connection | Every service. The canary logic is written inside the hooks |
| `rolling` | Updates a fixed number or percentage of targets each round (`maxParallel`) | **Virtual machine resources only** | Not used (no VMs) |
| `canary` | Runs `preDeploy` once, then repeats `deploy`, `routeTraffic`, `postRouteTraffic` for each value in `increments`, and provides `strategy.increment` and `strategy.action` | Designed for Kubernetes manifests (`KubernetesManifest` with `strategy.action`) | Not used directly. The same idea is built with `runOnce` and Container Apps revisions |

"The table has a row called canary, and we say `runOnce`?" Neha asked. "The name is taken," Manoj said. "We do the same thing by hand."

The built-in `canary` strategy is most useful with AKS, where the Kubernetes manifest task understands `deploy`, `promote` and `reject`. For Container Apps and App Service, ParcelPath writes the canary inside a `runOnce` job:

1. deploy a new revision with no traffic;
2. send 10% of traffic to it in `routeTraffic`;
3. watch it in `postRouteTraffic`;
4. then promote it in `on: success`, or restore the old one in `on: failure`.

The hooks give you the structure. The platform's traffic splitting does the actual work.

```mermaid
flowchart LR
  Pre["preDeploy<br/>pin 100 percent to stable"] --> Dep["deploy<br/>new revision, 0 percent"]
  Dep --> Route["routeTraffic<br/>10 percent to new"]
  Route --> Post["postRouteTraffic<br/>smoke test and alerts, 10 minutes"]
  Post --> Ok{"Healthy?"}
  Ok -->|"yes"| Succ["on success<br/>100 percent to new"]
  Ok -->|"no"| Fail["on failure<br/>100 percent to stable"]
```

*The `runOnce` hooks used as a canary on Azure Container Apps. A failure in any hook runs `on: failure`, which restores the stable (old, working) revision.*

> 🔗 **Deep dive:** canaries that judge themselves using measurements, and why a canary can miss a small part of the traffic. These are covered in [Progressive delivery: canaries that judge themselves](#k8s-gitops/h-progressive-delivery-canaries-that-judge-themselves) and [Q943. Canary blind to a 0.4% card scheme](#sa-m19/h-q943-canary-blind-to-a-0-4-card-scheme).

#### Worked example: ten minutes at ten per cent

At the peak of 9 million tracking lookups an hour (illustrative), 10% traffic for 10 minutes is a lot. It sends about **150,000 requests** to the canary (9,000,000 x 0.1 / 6). If the new revision fails one request in a thousand, you would see about 150 errors: you cannot miss them.

At 03:00 there may be 300,000 lookups an hour (illustrative). The same 10 minutes then gives about 5,000 requests and about five errors. An alert that needs ten errors never notices.

So `smoke.yml` compares the canary's error *rate* with the stable revision's rate. Deployments in quiet hours are watched for longer.

> **Why a canary, and not blue-green?** Blue-green also goes back in seconds, but all users see a mistake at once. With 10% of the traffic, nine of ten lookups stay on the old revision. ParcelPath has the numbers for it: 150,000 requests in ten minutes show even a small error rate. **I'd change when** traffic is tiny. With 20 requests an hour, 10% proves nothing. [Duel in detail](#why-monitor/h-slots-rolling-blue-green-or-canary)

> **Where this stops:** a canary limits the damage from bad *code*, not bad *data*. Both revisions share Azure SQL, Redis and Service Bus. A migration that removes a column, or a message that the stable revision cannot read, breaks 100% of traffic while the canary dashboard shows 10%. Use canaries together with expand-and-contract migrations (add the new shape first, remove the old later) and tolerant readers (code that accepts extra or unknown fields).

**Special cases:**

- **Single revision mode defeats the canary.** The new revision replaces the old one as soon as it is ready. The traffic commands then fail or do nothing useful. In `preDeploy`, check for multiple revision mode, and fail the job if it is off.
- **Cancelled is not the same as failed.** `on: failure` runs when a hook fails. If someone cancels a run during a canary, do not assume the rollback ran. Check the traffic split after any cancelled production run (check the current docs for how hooks behave on cancellation).
- **Traffic is uneven.** A phone notification to millions sends a wave of lookups within a minute. A canary judged in the quiet minute before the wave learns little. So watch long enough to include normal traffic.

### Templates: includes and extends

**In plain English:** templates are reusable pieces of YAML. One kind you may choose to insert. The other kind is a frame that your whole pipeline must fit inside.

**The everyday analogy:** an includes template is a recipe that you copy into your own cookbook. It is useful, and you can leave it out. An extends template is a chain restaurant's kitchen. Head office fixes the menu, the ovens and the hygiene steps, and each branch only chooses the daily specials. Where the analogy fails: a branch can secretly use its own supplier. But an extends template rewrites the pipeline at compile time, so a refused step never exists at all.

There are two kinds of template, and the difference matters for security:

- An **includes** template is inserted. `- template: templates/dotnet-build-test.yml` puts those steps where the line is. It gives reuse, not control. The pipeline author decides whether to include it.
- An **extends** template wraps the whole pipeline. The pipeline file says `extends: template: service.v1.yml@templates` and passes **parameters**. The template decides the stages, the jobs, the pools, the checks it depends on and which user steps are allowed. The pipeline can fill in only the gaps that the template offers, and nothing else.

An extends template can:

- **Loop** over the steps that users supply with `${{ each }}`, and remove or rewrite any that it does not allow. (One example is scripts written directly in deploy stages).
- **Add** steps before and after the user's steps in every job: scanning for secrets, creating an SBOM (list of software parts), publishing test results.
- **Limit** logging commands (special output lines that control the pipeline) for user steps, with `target: commands: restricted` and `settableVariables`. Then a step that prints text from an attacker cannot set variables for later steps.
- **Fix** pools and environments to an allowed list with typed parameters.

Fix the template repository to a **tag** (`ref: refs/tags/v1.4.0`), not a branch. Then a change to the template does not silently change every pipeline. An upgrade becomes a pull request for each service.

#### Worked example: a step the template refuses

A team adds `- task: AzureCLI@2` to `extraTestSteps` to clean up a test database before its tests. When the run compiles, the `${{ each }}` loop in `service.v1` sees a task name that starts with `AzureCLI`.

It replaces the step with one that prints "Azure tasks are not allowed in extraTestSteps" and exits with 1. The build stage fails in its first minute, long before any job holds an Azure credential.

The team moves the clean-up into their integration tests, against a temporary database ([Ch 10](#net-testing)). That is where it should have been anyway.

> **Where this stops:** an extends template limits the *shape* of a pipeline, not the *code* that it builds. A harmful unit test can still do anything that the build agent can do. That is why build agents hold no Azure identity, and why team steps get limited logging commands.

**Special cases:**

- **Tags can move.** Fixing to `refs/tags/v1.4.0` helps only if nobody can delete the tag and create it again. Limit who can create, delete or force-push tags in `pipeline-templates`.
- **Matching task names only blocks a list.** A task that the list does not name gets through. A task can also be referred to by its GUID (long ID) instead of its name. Where the risk is high, allow only `script` steps and refuse everything else.

### Rolling out a shared template change safely

A shared template is used by many services, so one bad change can stop them all on the same day. For the teams, the pipeline is production. Treat the template like a library that others depend on.

Give each release a version, shown as a Git tag such as `v1.5.0`. A service names the version it wants, so a new release changes nothing by itself. Then roll it out in rings (groups that get it one after another):

1. The platform team's own services use it first.
2. Two or three friendly teams try it next.
3. The other services get an automatic pull request after about a week. Each team merges it when it suits them.

Before you tag a release, test it. Keep a few sample pipelines in the template repository that use every parameter. Compile them against the new branch. The preview option of the Runs REST API can do this without running a job; check the current docs.

The price is that several versions are in use at once. So give each old version an end date, perhaps three months. A security fix gets a shorter date, and you chase it team by team. Keep a short change note for every version, with what a team must edit.

If a release still breaks someone, don't debug under pressure. Point them back to the last good tag, then find the fault. To see that the system works, check which tag each service uses. Count how many are still on an old one.

### Required templates: making the template mandatory

**In plain English:** a required template check is a rule on a resource that says "only pipelines built from this exact frame may use me".

**The everyday analogy:** a hospital pharmacy that gives out controlled drugs only with the hospital's own printed form. A doctor's handwritten note gets nothing, even if it is correct. Where the analogy fails: the pharmacist reads the form. Azure Pipelines checks only the *reference* (repository, ref and path), not the content. So an identical copy of the file fails, and a changed approved file passes.

A template protects you only if pipelines cannot avoid it. The **required template** check does that. You add it to a **protected resource**, usually the production **service connection** or the production **environment**.

You name the repository, the ref and the template path. When a stage uses that resource, the check passes only if the pipeline **extends** that template. A pipeline that deploys with a hand-written job fails the check, however correct its YAML looks.

> **Watch out!** The required template check works only when the pipeline uses `extends`. An `includes` of the same file does not count. Also, if the check names `refs/heads/main` of the template repository, anyone who can push to that branch controls every production deployment. Protect the template repository's branches as strongly as production itself.

> **Mini-challenge:** a team copies the stages of `service.v1.yml` into their own `azure-pipelines.yml`, line by line, and the production stage fails the required template check. Then they pull in the same file with `- template: service.v1.yml@templates` under `stages:`, and point the repository resource at `refs/heads/main`. Why does it still fail, and what must change?
>
> <details><summary>Answer</summary>
>
> There are two reasons. An `includes` of the file never passes the check, whatever it contains. Only `extends` does. Also, the check names the tag `refs/tags/v1.4.0`, so a reference to `refs/heads/main` does not match, even with `extends`. The pipeline must use `extends: template: service.v1.yml@templates` with the repository resource fixed to the tag that the check names.
>
> </details>

> **Where this stops:** the required template check proves *which* template ran, not that the template is good. It moves your risk into the template repository. So review and protect that repository like production.

**Special cases:**

- **The check must follow template upgrades.** When `v1.5.0` is released, services that move to it fail the check until it accepts the new ref. Plan each release in steps: first allow the new tag together with the old one. (Check the current docs for listing more than one template.) Then move the services, then remove the old tag.
- **Put the check where the credential is.** A hand-written job can use the production service connection outside any environment. A check only on the environment does not stop it. ParcelPath puts the check on the connection and the pool, because a deployment cannot work without them.

### Protected resources: who owns the gate

**In plain English:** a protected resource is anything worth guarding that a pipeline borrows. Examples are a place to deploy, a credential, a group of machines, a set of secrets. The rules live on the thing itself, not on whoever borrows it.

**The everyday analogy:** a bank vault has its own log book and needs two key holders, whichever clerk is asking. Nobody gives a new clerk a vault key together with their uniform.

Every gate in Azure Pipelines is attached to a **protected resource**:

| Resource | Example at ParcelPath | Typical checks |
|---|---|---|
| Environment | `retailer-config-prod` | Approvals, branch control, business hours, freeze function, exclusive lock |
| Service connection | `sc-retailer-config-prod` | Required template, branch control |
| Agent pool | `parcelpath-managed-pool` | Required template, branch control |
| Variable group | `retailer-config-prod-kv` | Approvals or branch control, so only production runs can read it |
| Secure file | Signing certificate | Approvals |
| Repository | `pipeline-templates` | Branch control for pipelines that check it out |

Resources also have **pipeline permissions**: which pipelines may use them at all. "Grant access permission to all pipelines" lets every pipeline in the project use the resource, including pipelines created next year. ParcelPath turns it off everywhere and allows each pipeline one by one.

So the first run of a new pipeline against production waits until a resource administrator approves it.

> **Where this stops:** checks and pipeline permissions protect resources used by YAML pipelines. Classic release pipelines do not follow checks on service connections (check the current docs). That is why ParcelPath removed production rights from the classic releases instead of adding checks to `azure-prod-legacy`.

**Special cases:**

- **Open access is one click away.** Any resource administrator can switch "all pipelines" back on. Set an alert for that change from the audit stream.
- **Project administrators usually also get admin rights on resources.** Include them when you list who can change a gate, and keep the group small.

### Approvals and checks, in the order they run

**In plain English:** before a stage may start, every guard on every resource it uses must say yes. The guards are asked in a fixed order, so people are asked only when it matters.

**The everyday analogy:** boarding a flight. First passport control (static checks: may you take this route at all?). Then someone checks your boarding pass (approvals). Then the gate waits for boarding time and good weather (dynamic checks). Last, the walkway to the plane serves one plane at a time (the lock). Nobody at the gate is asked about a passenger who failed passport control.

Checks do not run in a random order. Azure Pipelines puts them into five groups and runs the groups in this order. Inside each group, they run in the order they were created:

1. **Static checks**: branch control, required template, evaluate artifact.
2. **Approvals before other checks** (pre-check approvals).
3. **Dynamic checks**: approval, Invoke Azure Function, Invoke REST API, business hours, Query Azure Monitor alerts.
4. **Approvals after other checks** (post-check approvals).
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

*Static checks fail fast, so nobody is asked to approve a run from the wrong branch. The lock is last, so a run does not hold the environment while it waits for people.*

What each check is for:

- **Approvals.** Named users or groups. One member of a group is enough. You can **stop people who started a run from approving it**, and add **instructions** and a **timeout**. Approvers can also **defer** (move) an approval to a later time. The list of approvers is fixed when the checks start.
- **Branch control.** A list of allowed branches, separated by commas, in full form (`refs/heads/main,refs/heads/release/*`). It can also require that the branch is **protected** (has at least one branch policy), and decide what happens when protection status is unknown. It checks the branch of every repository resource in the run. So a pipeline cannot bring in code from an unprotected repository unnoticed.
- **Business hours.** The stage waits for a time window. If the stage has not started when the window ends (because another check holds it), the check is withdrawn and checked again the next day.
- **Invoke Azure Function** and **Invoke REST API.** These call your own logic with a body that you define (which may include pipeline variables). You set a rule for what counts as success in the response. For simple yes-or-no checks, run them synchronously with a "time between evaluations". For long workflows, run them asynchronously with a callback (the service calls back when done). ParcelPath's **freeze check** is an Azure Function.
- **Query Azure Monitor alerts.** Passes only if none of the chosen alert rules is active. It is useful before a production stage: do not deploy during an incident.
- **Required template** and **evaluate artifact** (rules for container images), both static.
- **Exclusive lock.** One run at a time for each resource. See the next section.

Every check has a timeout. If the checks have not all passed by then, the stage is skipped (approvals) or failed (branch control). A **resource administrator can skip** an approval, business hours, Invoke Azure Function or Invoke REST API check while it is waiting.

An example is during an emergency. The checks panel records who skipped it. That is ParcelPath's break-glass (emergency override).

It is also why only three named people, not a team, are "resource administrator" on a production environment.

> **Mini-challenge:** a run from `feature/x` reaches the production stage. The environment has branch control (`refs/heads/main`), approval by two people and business hours. It is 22:00. Which check do people see first, and how long does the run wait?
>
> <details><summary>Answer</summary>
>
> Nobody sees anything. Branch control is a static check and runs first. It fails at once, the stage fails, and no approver is told. That is the point of the order: people are asked only about runs that are allowed to deploy. If the branch had been `main`, the approvers would be asked next. After approval, the run would wait for business hours to start the next morning.
>
> </details>

#### Worked example: Wednesday's push, replayed under the new rules

The developer pushes `hotfix/branding-leak` at 16:18 and the run builds.

- At the production stage, branch control sees `refs/heads/hotfix/branding-leak`. It fails the stage at once, and nobody is called.
- The developer opens a pull request to `main`. It is merged at 16:55 after review.
- The approvals for the new run arrive at 17:10. But business hours ended at 17:00, so the run waits until morning.
- Or an environment administrator skips the business hours check under an emergency change, and the checks panel records this.

It is slower than 16:40, and every step has a name next to it.

> **Where this stops:** checks guard the moment a stage *starts*. Once the production stage is running, a freeze that begins or an alert that fires during the deployment does not stop it. Watching during the deployment is the job of `postRouteTraffic`, with its smoke tests and alerts.

**Special cases:**

- **A broken freeze function blocks everything.** If the function is down, every check fails and the stage times out. Blocking when in doubt (failing closed) is correct. But set an alert on the function's errors, so a hotfix is not blocked by a silent outage.

### Exclusive lock and lockBehavior

**In plain English:** an exclusive lock lets only one run deploy to a resource at a time. `lockBehavior` decides what happens to the runs waiting behind it.

**The everyday analogy:** some railway lines with a single track used a token. A driver could enter the section only while holding the one token. `sequential` means every train waits for its turn. `runLatest` means the signal operator cancels the older trains, because only the newest timetable matters. Where the analogy fails: a cancelled train leaves its passengers behind. A cancelled run loses nothing if the latest run contains its commits. That is true for code on `main` and not true for one-time migrations.

Two runs that deploy to the same environment at once can give you half a release. The **exclusive lock** check lets only one stage use a resource at a time. You set how the waiting list behaves in YAML with **`lockBehavior`**, on the pipeline or on a stage:

- **`runLatest`** (the default when the lock check exists and you set nothing): only the **latest** run gets the lock. Older waiting runs are cancelled. Good for "always deploy the newest commit".
- **`sequential`**: every run gets the lock in turn. Good when each run must deploy, for example one migration in each run.

> **War story:** a team at another company set an exclusive lock on production and did not set `lockBehavior`. On a busy afternoon, three merges started three runs. `runLatest` cancelled the first two, which was fine for the code. But the first run carried a database migration that the third run's code needed. The third run deployed code against an old database schema. **Lesson:** `runLatest` assumes that every run contains everything that earlier runs did. If your runs carry one-time migrations, use `sequential`, or make migrations safe to repeat and cumulative (each includes the earlier ones). [Ch 4](#net-efcore) covers migration bundles in pipelines.

> **Mini-challenge:** `tracking-prod` has an exclusive lock and no `lockBehavior`. A production deployment takes 25 minutes. Commits A, B and C are merged to `main` at 10:00, 10:05 and 10:10. Each starts a run that reaches the lock at once. Which runs deploy, and does commit B reach production?
>
> <details><summary>Answer</summary>
>
> The default is `runLatest`. Run A takes the lock at 10:00 and deploys until 10:25. Runs B and C wait. When A releases the lock, only the latest run, C, gets it, and B is cancelled. Commit B still reaches production at about 10:50, because run C was built from `main` after B was merged. That is why `runLatest` is fine for code that adds up, and dangerous for runs that carry one-time steps.
>
> </details>

> **Where this stops:** the lock makes stages that use *this* resource run one at a time. `tracking-prod` and `retailer-config-prod` do not block each other. A deployment done outside the pipeline ignores the lock completely.

**Special cases:**

- **The watch window holds the lock.** A 10-minute `postRouteTraffic` watch with three runs waiting under `sequential` means half an hour of waiting. Keep watch times reasonable, or use `runLatest` where each run includes the earlier changes.

### Service connections and workload identity federation

**In plain English:** a service connection is the pipeline's ID badge for Azure. With federation, a new badge is made for each run and expires quickly. So there is nothing stored that is worth stealing.

**The everyday analogy:** a client secret is like a copied master key. It opens every door, it works for whoever holds it, and nobody notices that a copy is missing. Federation is like a hotel key card. Reception (Entra ID) sets it up after checking your booking (the federated credential). It opens one room (one resource group) for a short stay. Where the analogy fails: a hotel card lasts days. A federated token is made for each run, so very long scripts need care (see below).

A **service connection** is how a pipeline proves who it is to Azure. It can hold that proof in three ways:

1. **A client secret** (or certificate) on an app registration (an identity for an application), stored in Azure DevOps. It expires, leaks, gets copied into variable groups and works from anywhere. This was `azure-prod-legacy`.
2. **A managed identity on a self-hosted agent.** The identity belongs to the machine. So every pipeline that can run on that group of machines (pool) gets it. It is easy and dangerously wide.
3. **Workload identity federation.** Azure DevOps creates a short-lived OIDC token (a signed proof of identity) for *this* service connection. Entra ID checks it against a **federated identity credential** (a trust record) on an app registration or a **user-assigned managed identity**. Then it returns an Azure access token. Nothing is stored, nothing expires on a Friday, and a token that leaks into a log is useless within minutes. Federation for Azure Resource Manager connections has been GA (fully released) since February 2024.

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

*No secret anywhere. The role assignments (permissions) on the identity decide what the pipeline can do, so limit them to one resource group.*

The service connection is still a **protected resource**. That is what makes federation safe in Azure DevOps. A token is given only to runs that pass the connection's checks and pipeline permissions. Federation without checks only means "every pipeline that can use the connection gets production access without a secret".

#### Worked example: what a leaked credential buys

| | `azure-prod-legacy` secret in a log | Federated token from `sc-retailer-config-prod` in a log |
|---|---|---|
| Who can use it | Anyone, from anywhere | Anyone, until it expires |
| For how long | Until someone changes it (rotates). It had been valid since 2025 | The lifetime of the access token, usually about an hour (check the current docs) |
| What it reaches | Contributor on the whole production subscription | `rg-retailer-config-prod` only |
| Can it create more? | Yes, it *is* the credential | No: a new token needs a run that passes the connection's checks |

ParcelPath's rules for connections:

- **One connection for each service in each environment** (`sc-retailer-config-prod`; the registry push uses `sc-acr-wif`). Each has its own user-assigned managed identity. So one broken-into pipeline cannot touch another service.
- **Roles on the resource group**, not the subscription. At most Contributor on `rg-retailer-config-prod`. Use narrower built-in roles where they fit (check the current built-in roles for App Service and Container Apps).
- **User-assigned managed identities rather than app registrations.** A platform team can manage them in IaC without Entra application permissions. Also, managed identity tokens live longer than an app registration's federated token. Microsoft's problem-solving guide suggests a managed identity when long scripts get "client assertion is not within its valid time range" after about an hour.
- **Grant access to all pipelines: off.** **Required template: on.**

> **Where this stops:** federation removes the stored secret, not the power. Every step in an approved production job can do whatever the identity's roles allow, including a harmful script. Limited scope and checks are still the real protection.

**Special cases:**

- **Role assignments take time to work.** The first deployment with a brand-new identity can fail with a permission error while the assignment spreads through Azure. Wait and run again. Do not make the role wider.
- **One identity behind two connections** means the token of a staging run has production rights. Always use one identity for each service in each environment.
- **Deleting a connection that you created by hand leaves the identity and its roles behind.** Manage identities and role assignments in IaC so that leftovers are removed.

> 🔗 **Deep dive:** the same federation from GitHub Actions, with the subject (the name inside the token) tied to a GitHub environment, is in [6. GitHub Actions: federated credential setup](#sec-managed-identity/h-6-github-actions-federated-credential-setup). The subject traps are in [Q895. Environment subject breaks GitHub federated credentials](#sa-m18/h-q895-environment-subject-breaks-github-federated-credentials).

### The Azure DevOps issuer retirement: 1 July 2027

**In plain English:** an issuer signs the token that a pipeline gives to Entra ID. Microsoft is closing the old Azure DevOps issuer. Connections that still trust it stop working on 1 July 2027.

**The everyday analogy:** a country replaces its passport office. Old passports stay valid until a fixed date, and every border gives a warning stamp in the last year. Renewing early is boring. Renewing at the airport on the travel day is very unpleasant. Where the analogy fails: often the person who sees the warning cannot fix it. This is because the owner of the identity must add the new trust record.

The first federated service connections used a token issuer run by Azure DevOps, with URLs that start with `https://vstoken.dev.azure.com`. Microsoft is making the **Microsoft Entra issuer** (URLs that start with `https://login.microsoftonline.com/`) the standard for workload identity federation across services. The dates:

- **Since November 2025**, new federated connections use the Entra issuer by default.
- **1 July 2026**: the Azure DevOps issuer was **deprecated**. From July 2026 to June 2027, connections that still use it show a warning in pipeline runs and in the list of service connections.
- **1 July 2027**: the Azure DevOps issuer **retires**. Connections that still use it will fail to sign in.

What is affected: any federated service connection that uses the Azure DevOps issuer in Azure public cloud. This applies when it has a **single-tenant** app registration (used by one organisation only) or a managed identity.

This includes Azure Resource Manager and Docker registry connections, and connections created by extensions. Connections to sovereign clouds (special national clouds) and connections that use **multitenant** app registrations are not affected for now. The Entra issuer does not support multitenant apps (`AADSTS70052`).

How to change:

1. **Project settings, Service connections**: affected connections are listed at the top. Open one and select **Update**. Azure DevOps updates the federated credential on the identity and changes the issuer. Change the existing connection. Do not create a new one, so pipelines that refer to it by name do not change.
2. If you can edit the connection but do not own the identity, Azure DevOps shows the **issuer** and **subject identifier**. Give them to the owner of the identity, who adds a federated credential with exactly those values. Then you come back and check.
3. For many connections, Microsoft documents a script. It finds old-issuer credentials through Microsoft Graph and calls `az devops service-endpoint convert` (app registrations only; check the current docs).

> **Watch out!** Do not type the subject identifier yourself. Copy it from the service connection. With the old issuer, the subject contained the organisation, project and connection names (`sc://org/project/name`). So **renaming any of them broke sign-in** with `AADSTS70021`. Microsoft says the Entra issuer's subject never changes, which removes that trap, but only if you use the value that Azure DevOps creates.

ParcelPath had seven federated connections on the old issuer, created in 2024. Manoj changed them on Thursday 3 December, before the freeze. The change touches no pipeline and no application, and the warning already showed in every run.

"It was only a warning. Couldn't it wait until spring?" Neha asked. "On 1 July it's not a warning any more," Sanjay said. "Then it's seven connections that can't sign in."

Every principal engineer who joins an Azure DevOps setup in 2027 should have this on the checklist: **search for the warning before July**.

> **Where this stops:** changing the issuer changes how a pipeline proves who it is, not what it may do. A connection with Contributor on a whole subscription is just as dangerous with the Entra issuer. So use this visit to limit its scope.

**Special cases:**

- **Multitenant app registrations cannot move yet.** The Entra issuer does not support them (`AADSTS70052`), so plan a single-tenant app or a managed identity instead.
- **Docker registry connections and connections created by extensions are affected too.** Search every type of connection, not only Azure Resource Manager.
- **Each identity has a limit on federated credentials** (20 for each identity at the time of writing; check the current limit). An identity shared by many connections can reach the limit during the change. That is another reason for one identity for each connection.

### Agents: Microsoft-hosted, Managed DevOps Pools and self-hosted

**In plain English:** an agent is the computer that really runs a job. The choice is about who owns it, which network it is in, and whether it is wiped between jobs.

**The everyday analogy:**

- Microsoft-hosted agents are rental cars: clean every time, fine on public roads, not allowed into your private car park.
- Managed DevOps Pools are leased cars: the leasing company looks after them, but they park inside your gates.
- Self-hosted agents are your own car: it goes anywhere, but the repairs, and whatever the last passenger left behind, are your problem.

An **agent** is the machine that a job runs on. You have three choices:

| | Microsoft-hosted | Managed DevOps Pools | Self-hosted |
|---|---|---|---|
| Who runs the machines | Microsoft | Microsoft, as an Azure resource that you set up | You |
| Network | Public internet. Cannot reach private endpoints (private network addresses) | Can be placed into **your virtual network** | Wherever you put it |
| How clean | A new machine for each job, then thrown away | **A new agent every time by default**. You may keep state for up to seven days to reuse caches | Usually runs for a long time. Old files and settings pile up |
| Images | Microsoft's images (Windows, Ubuntu, macOS) | Microsoft's images, chosen marketplace images, or your own Azure Compute Gallery images | Whatever you install |
| Identity | None of yours | Optional **managed identity on the pool** | Whatever the machine has |
| Long jobs | Limited time (check the current limits) | Jobs up to two days | Your limits |
| Patching (security updates) | Microsoft | Microsoft (or your image pipeline, for custom images) | **You** |
| Best for | Builds and tests that need nothing private | Deploy and test jobs that need private endpoints, bigger machines or a chosen region | Special hardware, or networks with no internet (air-gapped) |

**Managed DevOps Pools** is the newer form of agent pools built on virtual machine scale sets. The agents run in a Microsoft subscription but can be placed into a subnet (a part of your network) of yours.

So a deploy job can run EF Core migration bundles against Azure SQL Database over a private endpoint. It can also quickly test an internal Container Apps address. You do not patch any VM.

You pay for the Azure resources it uses plus Azure DevOps parallel jobs. Check the current price docs before you choose sizes.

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

*ParcelPath's rule: Microsoft-hosted for pull request checks and CI builds, Managed DevOps Pools for anything that touches the private network, and no self-hosted agents at all.*

Two security points that are easy to miss:

- **A pool's managed identity is available to every job on that pool.** Suppose you give `parcelpath-managed-pool` an identity with rights in production. Then every pipeline that can use the pool has those rights. Keep deploy permissions on **service connections**, which have checks for each stage. Treat the pool as a protected resource with branch control and a required template.
- **Long-running self-hosted agents are a well-known weak point in the supply chain.** A harmful package in one build can leave something behind for the next build. ParcelPath's three self-hosted VMs had not been patched since spring. New agents each time make the "Monday" in [Build isolation: the control that would have made Monday boring](#sec-devsecops/h-build-isolation-the-control-that-would-have-made-monday-boring) a normal, safe day by design. See also [Q935. Shared build agents with Contributor everywhere](#sa-m19/h-q935-shared-build-agents-with-contributor-everywhere).

> **Where this stops:** Managed DevOps Pools gives the patching to Microsoft, not the trust. Jobs from every pipeline that can use the pool share its network position and any pool identity. So a pull request build on a pool inside your VNet (virtual network) can reach whatever the subnet reaches. Keep pull request checks on Microsoft-hosted agents or a separate pool.

**Special cases:**

- **Keeping agent state** for faster caches cancels "new every time". The leftovers from one pipeline are visible to the next. Turn it on only for pools that run work with one level of trust.
- **Subnets run out of addresses.** A pool inside a VNet needs a delegated subnet (reserved for this use) with room for its maximum number of agents. (Check the current sizing rules). A full subnet means deployments wait in a queue during peak week.

### Secrets: variable groups, Key Vault and the limits of masking

**In plain English:** a pipeline secret is a value that the pipeline must hold for a short time and never show. Azure Pipelines can get it from Key Vault and hide it in logs. But the hiding is only a courtesy, not a lock.

**The everyday analogy:** log masking is an editor with a list of banned words, who blacks out each one exactly as listed. Write the word backwards, in Morse code or split over two lines, and it gets printed.

The best number of pipeline secrets is zero: use federation for Azure, and managed identities for the application at run time ([Ch 6](#net-azure-sdk-identity)). A few secrets remain, such as a carrier's API key for a contract test stage, or the password of a signing certificate. For those:

- **Variable groups linked to Key Vault.** Only the secret **names** are put into the group. The values are read from the vault **when the run starts**. So a changed value in the vault reaches the next run with no pipeline change. New or deleted secrets in the vault are *not* picked up automatically: you must add them to the group. Only Key Vault **secrets** are supported, not keys or certificates. The service connection needs Get and List rights on secrets (or the **Key Vault Secrets User** role on an RBAC vault).
- **The private endpoint trap.** Azure DevOps does not support linking variable groups to **RBAC** key vaults that can be reached only through a **private endpoint**. This is because Azure DevOps is not an Azure trusted service. Microsoft's documented solution is the older vault access policy model. ParcelPath instead keeps RBAC and reads the few pipeline secrets with the **Azure Key Vault task**. This runs on a Managed DevOps Pools agent inside the virtual network, only in the job that needs them.
- **Secrets are not environment variables by default.** A secret variable is not automatically decrypted into the environment of scripts. You pass it clearly with `env:`. Never pass secrets on the command line, because some operating systems record command lines in logs.
- **Variable groups are protected resources too.** Put an approval or branch control on `retailer-config-prod-kv`, so a pull request build cannot read production secrets.

Most teams trust masking too much. Azure Pipelines replaces known secret values with `***` in logs, as a best effort. It does **not** hide:

- **Parts of a value.** If `abc123` is the secret, `abc` appears in clear text.
- **Parts of structured secrets.** If the secret is a JSON document, the single values inside it are not hidden. Store each value as its own secret.
- **Changed forms.** Base64, URL encoding, reversed or split text are different strings. A script that turns a connection string into base64 and prints it has leaked it.
- **Values that a step creates.** A token that you get in a script is only text unless you register it with `##vso[task.setvariable variable=x;issecret=true]`.

> **Watch out!** Masking protects against accidents, not against a harmful or careless step. Anyone who can change a step that sees a secret can send it outside. The real protections are:
> - fewer secrets;
> - secrets only in the jobs that need them;
> - limited logging commands for user steps;
> - checks on the variable group.
>
> [Q936. Base64 connection string in 18 months of logs](#sa-m19/h-q936-base64-connection-string-in-18-months-of-logs) is the long version of this lesson.

> **Mini-challenge:** a contract test script runs `echo "${CARRIER_API_KEY:0:4}"` to "check the key loaded", and prints nothing. The developer changes to `./run-contract-tests.sh $(CarrierApiKey)` and it works. Name both problems.
>
> <details><summary>Answer</summary>
>
> First, secret variables are not put into a script's environment automatically. So `CARRIER_API_KEY` was empty. Pass it with `env: CARRIER_API_KEY: $(CarrierApiKey)`. Second, the "fix" passes the secret on the command line, where some operating systems record it in process lists and logs. Also, the first debug line, once it works, prints the first four characters. That is a part of the value, which masking never hides. Instead, check that the variable is not empty.
>
> </details>

> **Where this stops:** linking a group to Key Vault changes where a secret is *stored*, not who can *read* it during a run. Any step in a job that loads the group can read every secret in it. So load groups only in the jobs that need them.

**Special cases:**

- **A secret changed in the middle of a run.** Values are read when the run starts, so a long run keeps the old value. After changing a secret, keep the old one valid for a short overlap time.

### Caching and test results for .NET

**In plain English:** caching keeps downloaded packages between runs, so builds do not fetch them from the internet every time. Publishing test results turns a long log into a list of named, failing tests.

**The everyday analogy:** a restaurant food store filled from a written shopping list. If the list (the lock file) has not changed, last week's store is fine. Change one line and you fill it again. Where the analogy fails: you can add food to a real store, but a cache entry can never be changed. So a bad entry stays bad until the key changes.

Two things make .NET pipelines fast and honest: caching NuGet packages, and publishing test results so that failures show as tests, not as log text.

**Caching.** The `Cache@2` task saves a folder under a key and restores it in later runs. For NuGet:

- fix your dependency versions with a lock file (`RestorePackagesWithLockFile` in `Directory.Build.props`, with `packages.lock.json` committed);
- set `NUGET_PACKAGES` to a folder under `$(Pipeline.Workspace)`;
- build the cache key from a hash of the lock files plus the agent's operating system;
- restore with `--locked-mode`, so a build fails if the lock file and the project disagree.

Fix the SDK version in `global.json`. Microsoft advises turning off SDK roll-forward (automatic use of a newer SDK) when you use lock files, because hidden dependencies can differ between SDK versions. A cache can **never be changed** after it is written.

Also, a pull request build can read the target branch's cache but cannot write to it.

**Test results.** With the .NET 10 SDK, `dotnet test` can run directly on **Microsoft.Testing.Platform** (MTP, the newer test runner) when `global.json` says `"test": { "runner": "Microsoft.Testing.Platform" }`. Then:

- TRX reports (test result files) come from `--report-trx` (the test projects need the `Microsoft.Testing.Extensions.TrxReport` package). Coverage (which code the tests ran) comes from `--coverage --coverage-output-format cobertura` (the `Microsoft.Testing.Extensions.CodeCoverage` package).
- Publish with `PublishTestResults@2` (format `VSTest` reads TRX) and `PublishCodeCoverageResults@2`.
- MTP **fails with exit code 8 when a test project runs zero tests**. VSTest passed without saying anything. That is a good thing: a test run with no tests is a broken test run.
- The `VSTest@3` task does not support MTP. ParcelPath calls `dotnet test` from a script and publishes the results itself, so a laptop and an agent behave the same.

The test plan itself (what to test with `WebApplicationFactory`, Testcontainers and contract tests, and which tests block which stage) is in [Ch 10](#net-testing).

> **Where this stops:** a cache makes a correct build faster. It never makes a build correct. Lock files and `--locked-mode` give the same result every time, and the cache only makes that build faster. If restores from a nearby package feed are already quick, uploading and downloading the cache can cost more than it saves.

**Special cases:**

- **A version change without a new lock file makes the restore fail.** That is the purpose of locked mode. Create `packages.lock.json` again in the same pull request.
- **A brand-new test project with no tests fails under MTP** with exit code 8. Use `--ignore-exit-code 8` for that project only while you are setting it up, and remove it when tests exist.

### Classic releases in 2026: what is and isn't changing

**In plain English:** classic pipelines still work and have no switch-off date. They are only the place where new features stopped arriving.

**The everyday analogy:** a strong old staircase that today's building rules would not allow. You may keep using it, nobody builds new ones, and it has no handrail.

There are many wrong beliefs here, so keep to what Microsoft has said:

- **Classic pipelines are not retired**, and no retirement date has been announced. Existing classic build and release pipelines still run and can still be edited.
- **New organisations** created since 2023 have classic pipeline creation **turned off by default**. Every organisation and project has settings to **turn off creation of classic build pipelines and classic release pipelines**.
- **Microsoft recommends YAML**, and new pipeline features arrive there. Some features do not exist for classic releases at all, for example pipeline caching.
- **Creating new Azure Classic service connections** (the old Azure Service Management type) was stopped in 2025. That is a different "classic" from classic pipelines. Do not mix them up in a migration plan.

"So Microsoft doesn't force us?" Vikram asked. "No," Manoj said. "Only the second of December does."

The reason to move is not a deadline. It is that classic releases keep **approvals in the definition**, and cannot be reviewed as code. They also cannot be forced through a required template, and they change without anyone noticing. That is exactly what happened on 2 December.

> **Where this stops:** turning off creation stops only *new* classic pipelines. Existing ones still run, can still be edited, and can still have production rights until you remove them.

## Boundaries, trade-offs and anti-patterns

One road for everybody sounds simple. It costs work, it costs some freedom, and it isn't right for every task.

### When to use it

"My team's pipeline is fine. Why should I change it?" a team lead asked.

"It is fine," Manoj said. "It's also one of 31 different ones. If I find a mistake today, I must repair it 31 times." That's the reason behind most points here:

- **Multi-stage YAML for every service**, with build and deploy in one pipeline, so the artefact that was tested is the artefact that ships.
- **An extends template** as soon as more than a few teams own pipelines. One shape, versioned by tag, with a required template check on production resources.
- **Environments with checks** for every target that matters (at least staging and production), owned by the platform team. People who start a run cannot approve their own run.
- **Workload identity federation** on user-assigned managed identities for every Azure connection, one for each service in each environment.
- **Managed DevOps Pools** for jobs that need private network access or bigger machines.
- **A freeze check** (Invoke Azure Function or REST API) whenever the business has freeze periods. A calendar invite does not stop anything.
- **Auditing on, and streamed** to Log Analytics or a SIEM (a security log system), because the built-in log keeps only 90 days. For example, a gate that somebody switched off in March can't be found there in December.

### When NOT to use it

- **Large migrations all at once before a freeze.** First close the classic path (remove production rights, delete secrets, have one gated path to production). Migrate after peak.
- **The built-in `canary` strategy for Container Apps or App Service.** It is built around Kubernetes manifests. Use `runOnce` hooks and the platform's own traffic splitting.
- **`rolling` for anything except VM resources.** It does not apply to PaaS targets (managed platforms).
- **Variable groups as a settings store.** Application settings belong in Azure App Configuration and Key Vault, read at run time with a managed identity ([Ch 6](#net-azure-sdk-identity)). Pipelines should pass only build IDs and environment names.
- **Approvals as the only protection.** People approve what they are shown. For example, at 16:55 on a Friday, an approver sees "small fix" and a green tick. Static checks (branch, template) and automatic checks (freeze, alerts) do the work that people are bad at.
- **One giant "deploy everything" pipeline** for 40 services. Each service needs its own history, its own lock and its own rollback. For example, a broken label shouldn't hold back a new tracking page.

### Hard boundaries and costs

- **Checks are for each stage.** A stage waits for all checks on all resources that it uses. If you put the build and the production deployment in one stage, the build waits for production approvals. Split stages by gate.
- **Approvers are fixed when checks start.** A change to the approver group does not affect runs that are already waiting.
- **Skipping checks is a feature, not a bug.** Resource administrators can skip approvals, business hours and function or REST checks. Keep that role small and watch the audit stream for skips. For example, three people at ParcelPath have it, and each skip carries a name.
- **Auditing is off by default.** It is still marked preview, works only for organisations connected to Entra, and keeps data for 90 days. Stream it.
- **Template repositories are production assets.** Whoever can change the ref of the required template controls every production deployment.

> **How to choose:**
> - Put every service on one extends template, fixed by tag.
> - Deploy only from deployment jobs that target environments.
> - Put every gate on the production environment and service connection, owned by the platform team. These are branch control, required template, freeze function, business hours and exclusive lock. Add approvals that exclude the person who started the run.
> - Give each service one federated user-assigned managed identity for each environment, limited to one resource group.
> - Run jobs that need the private network on Managed DevOps Pools.
> - Let the application, not the pipeline, read its secrets.

> **Mini-challenge:** Divya asks for one "release train" pipeline that deploys all 40 services every Thursday, so retailers get one release note. What do you offer instead?
>
> <details><summary>Answer</summary>
>
> Keep one pipeline for each service, each with its own environment history, lock and rollback. With one giant pipeline, one service's failed canary blocks the other 39. Give Divya the release train as a *schedule and a document*. Services deploy through their own pipelines as usual. The Thursday release note is created from the deployment histories of the production environments (commits and linked work items since last Thursday).
>
> </details>

### Azure Pipelines or GitHub Actions?

**In plain English:** both tools can build the design in this chapter. The real difference is *where the gates are and who owns them*.

Vikram had read an article. "Would GitHub Actions have stopped the fast lane?"

"Only if somebody had put a gate there," you said. "That's true for both." Read the last row of the table first. It's the one that decides:

| Concept | Azure Pipelines | GitHub Actions |
|---|---|---|
| Pipeline as code | Multi-stage YAML, stages, jobs, steps | Workflows, jobs, steps (no stage level; jobs with `needs`) |
| Reuse and enforcement | Includes and extends templates; required template check on resources | Reusable workflows and composite actions; required workflows through repository or organisation rulesets |
| Deployment target and history | Environments with deployment jobs | Environments with deployment history |
| Gates | Approvals and checks on resources: approvals, branch control, business hours, Azure Function, REST API, Azure Monitor alerts, exclusive lock | Environment protection rules: required reviewers, wait timer, deployment branches and tags, custom deployment protection rules through GitHub Apps |
| One deployment at a time | Exclusive lock with `lockBehavior` | `concurrency` groups, which can cancel runs in progress |
| Azure identity | Service connection with workload identity federation | `azure/login` with OIDC (`id-token: write`), federated credential tied to repo and environment |
| Private-network build machines | Managed DevOps Pools, self-hosted | Larger runners with Azure private networking, self-hosted |
| Secrets | Variable groups (Key Vault-linked), secret variables | Repository, environment and organisation secrets |
| Where gates live | On the resource, owned by its administrators | On the environment, owned by repository administrators |

The structural difference that matters for ParcelPath:

- In Azure Pipelines, gates attach to **shared resources** (one service connection, many pipelines). This suits a central platform team.
- In GitHub, gates attach to **environments in each repository**. This suits teams that own their repositories fully.

Neither is safer by default. Both are unsafe if the people who can change the gates are the same people who want the gates gone. For example, a team wants to ship at 17:30 and also owns the business hours check. Then there's no check at 17:30.

ParcelPath stays on Azure DevOps, where its code, task boards and pipelines already are. For a new start with code on GitHub, GitHub Actions with environments and OIDC is the natural default. The wider comparison of the platforms is in [Azure DevOps vs GitHub Actions](#azs-observability-devops/h-azure-devops-vs-github-actions).

The GitHub side of supply chain protection is in [GitHub Advanced Security, its Azure DevOps sibling, and Defender for Cloud](#sec-devsecops/h-github-advanced-security-its-azure-devops-sibling-and-defender-for-cloud).

## Templates, checklists and YAML

These templates give every service the same safe shape, including a path for urgent changes during a freeze.

### Template 1: the template repository

Manoj's `pipeline-templates` repository has one entry file for each pipeline shape, plus the step and job templates that it includes. Its branches are protected, with two reviewers from the platform team, and services use a fixed tag.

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

This shows only the shape. Check the current YAML schema for every task input.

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

The stage condition is only a convenience. The **branch control check** on `tracking-prod` is the real protection, because a condition lives in YAML and a check does not.

### Template 3: a service pipeline

This is all of `retailer-config-api`'s `azure-pipelines.yml` after the January migration. The template does everything else.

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

The platform team owns this. The administrators of each production environment are Manoj, Sanjay and one on-call lead. Read the "Why" column with 2 December in mind: which row would have stopped the push first?

| Resource | Check | Setting | Why |
|---|---|---|---|
| `<short>-prod` environment, such as `tracking-prod` | Branch control | `refs/heads/main,refs/heads/release/*`, require protection, fail if unknown | No production builds from feature or hotfix branches |
| | Approvals | `release-approvers` group, 2 approvers, the person who started the run cannot approve, 24-hour timeout | Two extra pairs of eyes, never your own |
| | Invoke Azure Function | Freeze check, success when `status` is `allowed`, check again every 5 minutes | The freeze really stops runs |
| | Business hours | Monday to Friday, 08:00 to 17:00, London time | Deploy when people are awake |
| | Query Azure Monitor alerts | Sev 0 and Sev 1 rules (the most serious alerts) for the service | Do not deploy during an incident |
| | Exclusive lock | On. `lockBehavior` comes from the template | One deployment at a time |
| `sc-<short>-prod` connection | Required template | `service.v1.yml`, tag ref | Only the approved shape gets credentials |
| `parcelpath-managed-pool` pool | Required template, branch control | As above | The pool's network access is also a powerful right |
| `<short>-prod-kv` variable group | Branch control | `refs/heads/main` | Pull request builds cannot read production secrets |

### Template 5: emergency change during a freeze

1. Open an emergency change record. Two approvers from the on-call list, and Vikram, approve it.
2. Branch from **`main`** (never from a tag), fix, and open a pull request: one reviewer, all pull request checks.
3. Start the pipeline with the `emergencyChangeId` parameter. The freeze check verifies the record.
4. Approvals as normal. Outside business hours, an environment administrator may **skip the business hours check only**. The checks panel records who did it.
5. After deploying, add the link to the run to the change record. The audit stream keeps the record of the skip.

"And at three in the morning?" Divya asked. "A retailer won't wait for a form."

"The same path, with people who are awake," Manoj said. There is no other path. If this one is too slow, fix this one.

### Template 6: classic release to YAML, concept by concept

| Classic release | Multi-stage YAML |
|---|---|
| Stages in the release definition | Stages with deployment jobs that target environments |
| Approvals before and after deployment, in the definition | Approvals and checks on the environment |
| Release gates (Azure Monitor, REST, Function) | Checks with the same names |
| Artefact and branch filters | Trigger filters, plus branch control checks |
| Scheduled release triggers | Pipeline schedules, plus the business hours check |
| Task groups | Step and job templates |
| Deployment groups | Environments with virtual machine resources |
| Manual intervention task | `ManualValidation` task in a job with no agent |
| Redeploy an older release | Run the production stage of an earlier run again, or run the pipeline for the earlier commit |

The order of work:

1. Create the environments and checks first.
2. Build the YAML pipeline on the template.
3. Run both the old and new to staging for a week.
4. Switch production.
5. Then **disable** (do not delete) the classic release, so its history stays readable.

## Azure and code implementation

Here you set up identity, a freeze check, builds, canaries, slot swaps and project settings.

> [!CAUTION]
> Masking secrets in logs is only a best effort. Keep as few secrets as you can.

### 1. A federated service connection on a user-assigned managed identity

First create the service connection in Azure DevOps as a **draft** (Azure Resource Manager, App registration or Managed identity (manual), Workload identity federation). Copy the **issuer** and **subject identifier** that it shows. Then run:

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

Then finish the draft with **Verify and save**. Leave "Grant access permission to all pipelines" unticked, and add the required template check. The first-time setup in Bicep or Terraform is in [az CLI: bootstrapping the federated identities](#az-iac/h-az-cli-bootstrapping-the-federated-identities).

### 2. The freeze check: an Azure Functions isolated worker on .NET 10

The Invoke Azure Function check sends a body that you define, for example `{"Service":"tracking-api","Environment":"tracking-prod","ChangeId":"$(EmergencyChangeId)","RunId":"$(Build.BuildId)"}`. It passes when `eq(root['status'], 'allowed')`. This shows only the shape, so check the current Functions worker packages.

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

The freeze date ranges are stored in Azure App Configuration. The function reads them with its managed identity ([Ch 6](#net-azure-sdk-identity)). A "no" is not final while the check keeps running again.

So a run that was queued at 17:30 on the last day of the freeze continues by itself when the freeze ends. This happens if business hours allow.

**Special cases:**

- **Time zones.** The check runs in UTC. December freezes are easy, because London is on GMT then. A summer freeze written as "09:00" with no time offset would be an hour wrong. Store the date ranges as `DateTimeOffset` values with clear offsets, as `FreezeWindow` does.
- **Block when in doubt, and make it visible.** If App Configuration cannot be reached, the function throws an error, the check fails and the run waits. That is safer than "allowed". But set an alert on the function's failures, so nobody thinks an outage is a freeze.

### 3. Build, cache and test a .NET 10 solution

`templates/dotnet-build-test.yml`. This shows only the shape, so check the current task inputs.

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

`failTaskOnMissingResultsFile` turns "the tests did not run" into a failed build. This adds to MTP's exit code 8 for an empty test project. Build the container image once in this stage, and deploy that same image to staging and production. [Ch 7](#net-hosting-aot) covers the image itself.

### 4. Container Apps: a canary with revision labels

`templates/deploy-aca.yml`, shown for `tracking-api` (environments `tracking-staging` and `tracking-prod`). Each lifecycle hook runs as its own job, so the hooks share only names. The new revision is always `<app>--b<BuildId>`. The label `stable` always points at production, and `canary` points at the new candidate. This shows only the shape, so check the current `az containerapp` commands.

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

The app must run in **multiple revision mode**. At the peak of 9 million tracking lookups an hour (illustrative), 10% is still about 900,000 requests an hour. So the canary gets real traffic quickly. For services with little traffic, watch for longer instead of raising the percentage.

> **Watch out!** Running a failed production stage again reuses `$(Build.BuildId)`. So the revision suffix `b<BuildId>` already exists, and Container Apps expects each revision name to be used only once (check the current behaviour). If you allow stages to run again, add the attempt number to the suffix, or treat a fix as a new run.

### 5. App Service: deploy to a slot, swap, swap back

`returns-api` stays on App Service on Linux until it moves to Container Apps in January (`templates/deploy-appservice.yml`, production values shown). The slot method gives a fast rollback: you can undo a swap by swapping again.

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

Mark connection strings and feature switches that differ between slots as **deployment slot settings**, so they do not move with the swap. Set `WEBSITE_SWAP_WARMUP_PING_PATH` to the readiness address, so the swap waits for a warm app. The `on: failure` swap runs only if a later hook fails. If `deploy` itself fails, production was never touched.

> **Where this stops:** swapping back restores the old *code*, not the old *data*. If the new version ran a migration or wrote records in a new shape, check the old version. After you swap back, it must be able to read them. That is why migrations are expand-and-contract ([Ch 4](#net-efcore)).

### 6. Close the side doors: organisation and project settings

Check the current settings pages for the exact labels.

- **Turn off creation of classic build pipelines** and **classic release pipelines**, at organisation and project level.
- **Limit job authorisation scope** (what a job may reach) to the current project. Do this for release and non-release pipelines, so the build identity cannot reach other projects.
- **Protect access to repositories in YAML pipelines**, so a pipeline must be given access to each repository that it checks out.
- **Limit variables that can be set at queue time**, so only variables marked as settable can be changed when a run is started.
- **Log audit events: on**, with an audit stream to Log Analytics. Set alerts on changes to approvals, removed checks, skipped checks and edits to service connections.
- **Pipeline permissions** on every production resource: never "all pipelines".

### Production checklist

Sanjay goes through this list as a visitor would. He doesn't ask "is it on?". He tries the door.

- [ ] Every service deploys through `service.v1.yml` at a fixed tag. Production service connections have a required template check.
- [ ] Every production environment has branch control, approvals (not by the person who started the run) and the freeze function. It also has business hours, an alerts check and an exclusive lock. The platform team owns them all.
- [ ] Every Azure connection uses workload identity federation on a user-assigned managed identity, limited to one resource group, on the **Entra issuer**. No connection shows the deprecation warning, well before 1 July 2027.
- [ ] No client secrets in service connections or variable groups. Key Vault-linked groups hold only the secrets that the pipeline itself needs, behind branch control.
- [ ] Jobs that need the private network run on Managed DevOps Pools. No self-hosted agents. Pool identities have no production rights.
- [ ] Locked NuGet restores with a cache. TRX results published. Missing results fail the build.
- [ ] Classic creation turned off. No classic release has production rights.
- [ ] Auditing on and streamed. Skipped checks reviewed every week.

## War stories

These short stories show what goes wrong when the ideas in this chapter are missed. Each one ends with a lesson you can reuse.

> **War story:** *The fast lane.* This was ParcelPath's own 2 December. An automatic `hotfix/*` trigger, with approvals switched off "for now" in 2025, deployed an unreviewed one-line fix for the branding leak at 16:40. It was just before the peak freeze, through a connection with Contributor on the whole subscription and a stored secret. The fix was correct, so it was nearly not noticed. The wiki told people to branch hotfixes from the last release tag. That would have removed three weeks of changes through the same open path. **Lesson:** a gate that lives inside the thing it guards is not a gate. Put checks on resources and check the branch with a static check. Write the freeze into a check, and give every pipeline the smallest identity that works.

> **War story:** *The rename that broke every deployment.* A company tidied its Azure DevOps project names on a Friday afternoon. On Monday, every federated deployment failed with `AADSTS70021`. Their old-issuer federated credentials matched subjects that contained the old project name. Nobody had connected "rename the project" with "change the Entra credentials". **Lesson:** the subject is part of the identity. Copy it, never type it. Change to the Entra issuer, whose subject Microsoft says never changes, before the retirement on 1 July 2027 forces you.

> **War story:** *The pool that could do anything.* A platform team gave their agent pool's managed identity Owner rights on production "so pipelines don't need connections". A pull request check pipeline from an internal contributor ran on the same pool. A test helper script used that automatic identity to "clean up" a resource group that it thought was for tests. **Lesson:** identities that shared agents carry automatically go around every check on each stage. Keep deploy rights on service connections with checks, and treat pools as protected resources. The wider pattern is in [Q935. Shared build agents with Contributor everywhere](#sa-m19/h-q935-shared-build-agents-with-contributor-everywhere).

## Interview corner

Use this section to practise. Each question comes with a model answer, so try your own answer first.

**Q1. Why move a working classic release pipeline to YAML?**

Not because of a deadline. Classic pipelines are not retired and still run. I would move because classic keeps approvals and gates inside the release definition.

So anyone who can edit the release can remove them, and the change is not reviewed as code. In YAML, the steps are in Git and reviewed. Approvals and checks belong to environments and service connections, owned by their administrators, so editing the pipeline cannot remove them.

Before a freeze, I would remove classic production rights first and migrate afterwards.

**Q2. Design the production gate for a service during a change freeze.**

On the production environment:

- branch control for `main` and `release/*` with protection required, which fails fast before anyone is asked;
- two approvers from a release group, not including the person who started the run;
- an Invoke Azure Function freeze check that says no unless an approved emergency change ID is passed;
- business hours;
- a Query Azure Monitor alerts check, so we do not deploy during an incident;
- an exclusive lock, with `sequential` if runs carry migrations.

On the service connection: a required template check. Static checks run first, then approvals, then dynamic checks, then the lock. The emergency override is a skip by a small group of resource administrators. The checks panel and the audit stream record it.

**Q3. What is workload identity federation in Azure DevOps, and what changes in 2027?**

The service connection has no secret. At run time Azure DevOps creates a short-lived OIDC token for that connection. Entra compares its issuer and subject with a federated credential on an app registration or user-assigned managed identity, and returns an Azure token.

The first issuer, `vstoken.dev.azure.com`, was deprecated on 1 July 2026 and retires on 1 July 2027. New connections have used the Entra issuer since November 2025. I would find the flagged connections and change them in place with Update.

Where the tool cannot write the credential, I would give the created issuer and subject to the identity owners. I would use a script for the rest.

**Q4. Microsoft-hosted, Managed DevOps Pools or self-hosted?**

Microsoft-hosted for anything that needs nothing private. Managed DevOps Pools when a job needs my virtual network, bigger machines, custom images or warm caches. Microsoft runs it, it gives a new agent every time by default, and it is placed into my subnet.

Self-hosted only for special hardware or networks with no internet, because then I own the patching and the risk that one build affects the next. Whatever the pool, I do not give it an identity with production rights. Deploy rights stay on service connections with checks.

**Q5. Forty teams, forty pipelines. How do you make them all safe without reviewing each one?**

One extends template, versioned by tag. It owns the stages, pools, environments and deploy jobs. It accepts only typed parameters and a limited list of steps for each team's own tests, with limited logging commands.

A required template check on every production service connection and deployment pool, so a pipeline that does not extend the template cannot get credentials. Branch protection on the template repository as strict as production, classic creation turned off, and auditing streamed. Then I review one template, not forty pipelines.

## Check your understanding

1. Why could the fast lane deploy with no approval, when the UAT stage had one?

<details><summary>Answer</summary>

In a classic release, approvals are part of the release definition, for each stage. Someone switched off the Production stage's approvals in 2025, and nothing outside the definition could stop it. In YAML, approvals belong to the environment, where editing the pipeline cannot reach them.

</details>

2. A run from `release/2026-12` reaches production at 22:00. Branch control allows `refs/heads/release/*`, approvals are two people, business hours are 08:00 to 17:00. What happens?

<details><summary>Answer</summary>

Branch control passes, so the approvers are told. After they approve, the business hours check holds the stage until 08:00. An environment administrator can skip it, and that is recorded.

</details>

3. What does a leaked federated access token let an attacker do, compared with a leaked client secret?

<details><summary>Answer</summary>

They can act as that one identity, within its roles, until the token expires. They cannot create new tokens. A client secret works from anywhere until it is changed, and it can itself create tokens.

</details>

4. You find a service connection showing the issuer deprecation warning, but you don't own its managed identity. What do you do?

<details><summary>Answer</summary>

Open the connection, copy the issuer and subject identifier that Azure DevOps shows. Give them to the owner of the identity to add as a federated credential. Then verify the connection. Never type the subject yourself.

</details>

5. Which would you choose for a job that runs EF Core migration bundles against Azure SQL behind a private endpoint: Microsoft-hosted, Managed DevOps Pools or self-hosted?

<details><summary>Answer</summary>

Managed DevOps Pools placed into the virtual network. It can reach the private endpoint, Microsoft patches it, and it gives a new agent by default. Microsoft-hosted agents cannot reach private endpoints. Self-hosted agents add patching work and contamination risk, with no benefit.

</details>

6. A secret is a JSON document holding three passwords. One password appears in a log. Why wasn't it masked?

<details><summary>Answer</summary>

Masking replaces the exact registered value, which here is the whole JSON document. A single value inside it is a different string. Store each value as its own secret.

</details>

## Key takeaways

1. **Gates belong on resources, not in pipelines.** Classic releases keep approvals in the definition. YAML keeps checks on environments and service connections, where editing the pipeline cannot reach them.
2. **Stages are the unit of approval. Deployment jobs and environments give you history.** Never deploy from a plain job.
3. **Static checks come first.** Branch control and required template fail fast, before anyone is asked to approve.
4. **An extends template plus a required template check** turns forty pipelines into one thing to review. Fix it by tag and protect its repository.
5. **A freeze is a check, not a calendar invite.** An Invoke Azure Function check with an emergency path makes it real. Skipping is only for a few named administrators, and it is recorded.
6. **No secrets in service connections.** Use workload identity federation on user-assigned managed identities, one for each service in each environment, limited to a resource group.
7. **Change old-issuer federated connections to the Entra issuer before 1 July 2027.**
8. **Microsoft-hosted by default, Managed DevOps Pools for private networks, self-hosted almost never.** No production rights on pool identities.
9. **Masking is only a best effort.** It does not hide parts of values, encoded forms or parts of structured secrets. Fewer secrets is better than better masking.
10. **For .NET: locked restores with a NuGet cache, and Microsoft.Testing.Platform with TRX published. Then canaries on Container Apps with revision labels, and rollback on App Service by swapping back.**

## Next steps

- [Ch 10 · Testing and quality gates for .NET services](#net-testing)
- [Ch 7 · Containers, Native AOT and where .NET runs](#net-hosting-aot)

## Sources

- Microsoft Learn: [Deployment jobs](https://learn.microsoft.com/azure/devops/pipelines/process/deployment-jobs), [Create and target environments](https://learn.microsoft.com/azure/devops/pipelines/process/environments) and [Pipeline deployment approvals and checks](https://learn.microsoft.com/azure/devops/pipelines/process/approvals)
- Microsoft Learn: [Templates for security](https://learn.microsoft.com/azure/devops/pipelines/security/templates), [Template usage reference](https://learn.microsoft.com/azure/devops/pipelines/process/templates) and [Protected resources](https://learn.microsoft.com/azure/devops/pipelines/security/resources)
- Microsoft Learn: [Invoke Azure Function and REST API checks](https://learn.microsoft.com/azure/devops/pipelines/process/invoke-checks)
- Microsoft Learn: [Connect to Azure with an Azure Resource Manager service connection](https://learn.microsoft.com/azure/devops/pipelines/library/connect-to-azure). Also [Set a Resource Manager workload identity service connection](https://learn.microsoft.com/azure/devops/pipelines/release/configure-workload-identity). Also [Convert service connections from the Azure DevOps issuer to the Microsoft Entra issuer](https://learn.microsoft.com/azure/devops/pipelines/release/convert-service-connections)
- Azure DevOps Blog: [Retirement of the Azure DevOps issuer in workload identity federation service connections](https://devblogs.microsoft.com/devops/retirement-of-azure-devops-issuer-in-workload-identity-federation-service-connections/) (22 June 2026). Also [Workload identity federation for Azure deployments is now generally available](https://devblogs.microsoft.com/devops/workload-identity-federation-for-azure-deployments-is-now-generally-available/) (February 2024)
- Microsoft Learn: [Managed DevOps Pools overview](https://learn.microsoft.com/azure/devops/managed-devops-pools/overview)
- Microsoft Learn: [Set secret variables](https://learn.microsoft.com/azure/devops/pipelines/process/set-secret-variables) and [Link a variable group to secrets in Azure Key Vault](https://learn.microsoft.com/azure/devops/pipelines/library/link-variable-groups-to-key-vaults)
- Microsoft Learn: [Cache NuGet packages](https://learn.microsoft.com/azure/devops/pipelines/artifacts/caching-nuget) and [Migration guide from VSTest to Microsoft.Testing.Platform](https://learn.microsoft.com/dotnet/core/testing/migrating-vstest-microsoft-testing-platform)
- Microsoft Learn: [AzureContainerApps@1 task](https://learn.microsoft.com/azure/devops/pipelines/tasks/reference/azure-container-apps-v1) and [Blue-green deployment in Azure Container Apps](https://learn.microsoft.com/azure/container-apps/blue-green-deployment)
- Microsoft Learn: [Set up staging environments in Azure App Service](https://learn.microsoft.com/azure/app-service/deploy-staging-slots)
- Azure DevOps Blog: [Disable creation of classic pipelines](https://devblogs.microsoft.com/devops/disable-creation-of-classic-pipelines/) (January 2023); Microsoft Learn: [Azure DevOps release notes](https://learn.microsoft.com/azure/devops/release-notes)
- Microsoft Learn: [Access, export and filter Azure DevOps audit logs](https://learn.microsoft.com/azure/devops/organizations/audit/azure-devops-auditing)
- GitHub Docs: [Managing environments for deployment](https://docs.github.com/actions/deployment/targeting-different-environments/managing-environments-for-deployment) and [Configuring OpenID Connect in Azure](https://docs.github.com/actions/deployment/security-hardening-your-deployments/configuring-openid-connect-in-azure)
- Microsoft Learn: [Pipelines Preview REST API](https://learn.microsoft.com/en-us/rest/api/azure/devops/pipelines/preview/preview?view=azure-devops-rest-7.1)
