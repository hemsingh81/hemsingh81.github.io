---
title: Chapter 10 · GitOps continuous delivery with Flux and Argo CD
track: Kubernetes and AKS
date: 2026-12-02
summary: How CloudCart ended month-9 configuration drift by moving from push-based kubectl deployments to pull-based GitOps, covering the reconciliation loop, removing cluster-admin credentials from CI, repository structure with Kustomize overlays and Helm values, the AKS Flux v2 extension and the Argo CD extension, image automation, Argo Rollouts canaries with Gateway API traffic splitting, secrets that never sit in Git, multi-cluster delivery with Fleet Manager, and rollback by git revert.
---

You repaired it on Friday. You still remember the keys under your fingers. Now it's Tuesday, the old value is back, and you begin to doubt yourself. After this page, you can build a cluster that remembers better than you do: what should run, who changed it and why, and how to go back in minutes.

## Learning objectives

After reading this page, you'll be able to:

- Explain the difference between push and pull releases.
- Describe how a controller finds and fixes drift.
- Organise a config repository for several environments.
- Release safely with canaries and roll back with Git.
- Choose what should not be managed by GitOps.

## In short

**GitOps** is a way of releasing software with one rule. **The wanted state of the cluster lives in Git, and an agent (program) inside the cluster keeps making the cluster match it.** Nobody changes the cluster directly, neither a person nor a pipeline. They change Git, and the cluster follows.

That one rule changes four things at once:

1. **Direction.** Classic CI/CD (automated build and release) **pushes** changes into the cluster, so the pipeline needs credentials (keys) for the cluster. GitOps **pulls**: the agent in the cluster fetches from Git and a registry. So CI never holds a kubeconfig (the file used to connect to a cluster).
2. **Continuity.** A pipeline applies once and stops. A GitOps controller runs a **reconciliation loop** (compare, then fix) every few minutes. So a manual change, called drift, is found and undone.
3. **Audit.** Every change to production is a reviewed commit, with an author, a diff (the changes) and an approval. "What changed at 14:02?" has an answer: `git log`.
4. **Rollback.** To go back, you **revert a commit** (add a commit that undoes it). The controller does the rest.

On AKS (Azure Kubernetes Service), the two tools are:

- **Flux v2**, offered as the AKS cluster extension (add-on) **`microsoft.flux`**, which is **GA** (generally available). You set it up with `az k8s-configuration flux create`, Bicep or Terraform, and Azure records whether it is compliant.
- **Argo CD**, also offered as an AKS extension. It entered public preview in March 2026. Microsoft has since announced general availability, but the exact GA date is not confirmed here. So **check the current docs** before you depend on its support status.

Other tools work around them:

- **Kustomize** (small changes per environment) and **Helm** (ready-made packages called charts, with settings called values).
- **Image automation**: when a new image arrives in `crcloudcart`, update the tag in Git.
- **Argo Rollouts** or **Flagger**: canaries (release to a small share of users first) with automatic checks. They use Gateway API to split traffic.
- **Azure Kubernetes Fleet Manager**: puts the same settings on many clusters, and upgrades them in stages with **update runs**, which are GA.

> 🔗 **Deep dive:** [the Services deployments chapter](#services-deployments) teaches release strategies (rolling, blue-green, canary, feature flags and DORA metrics). See especially [Strategy 4: Canary releases and traffic splitting](#services-deployments/h-strategy-4-canary-releases-and-traffic-splitting). Infrastructure-as-code pipelines with OIDC are in [Secretless CI/CD with workload identity federation](#az-iac/h-secretless-ci-cd-with-workload-identity-federation). Drift for Azure resources (not Kubernetes objects) is in [Drift: detect, prevent, decide](#az-iac/h-drift-detect-prevent-decide). This chapter is about what happens *inside* the cluster.

## Words you need

| Word | Simple meaning |
|---|---|
| Desired state | How you want the cluster to look |
| Drift | The cluster no longer matches Git |
| Reconcile | Compare the wanted state with the real one, and fix the difference |
| Manifest | A YAML file that describes a Kubernetes object |
| Apply | Send a manifest to the cluster |
| Prune | Delete objects that are no longer in Git |
| Controller | A program in the cluster that keeps checking and fixing |
| Overlay | A small set of changes on top of shared base files |
| Pull request | A request to merge a change, so others can review it first |
| Registry | A store for container images |
| Digest | A unique fingerprint of one exact image |
| Canary | A new version that gets only a small share of traffic first |
| CRD | A definition that adds a new object type to Kubernetes |
| Break-glass | Emergency access, used only when really needed |

## The cluster crisis

At the end of this story, somebody asks a very small question about production. Before you read the answer, guess how long your own team would need for it.

### Month 9, Tuesday 12:15: the timeout that came back

It is month 9, four days after the second flash sale (short, sudden sale). The autoscaling fixes from [Chapter 9](#k8s-autoscaling) worked. But during the sale, people did what people do in an emergency: they fixed things by hand.

At 19:20 that Friday, **Kiran**, the on-call lead, changed the payment provider timeout in `checkout-api`'s ConfigMap (a settings object) from 3 to 8 seconds, with `kubectl edit`. It stopped a wave of false payment failures. Everyone agreed it was the right choice. Nobody wrote it down in Git, because the weekend was so busy.

On Tuesday at 10:40, the checkout squad merges a change about something else. Their GitHub Actions workflow runs as always: build the image, push it to `crcloudcart`, then `kubectl apply -f deploy/checkout/`, using a kubeconfig stored as a repository secret.

The folder in Git still says **3 seconds**. The apply puts it back, with no warning.

At 12:15, lunchtime traffic arrives. Payment failures rise to 4%. It takes Kiran an hour to see that her own fix was undone, because no log says "ConfigMap reverted". The pipeline log only says `configmap/checkout-api configured`, as it does every day.

At 13:10 she finally runs `kubectl get configmap checkout-api -n checkout -o yaml` and stares at one line: `PAYMENT_TIMEOUT_SECONDS: "3"`. "I changed this on Friday," she says to nobody in particular. "Didn't I?" She had. The cluster just had no record of who changed what, or why.

> **Mini-challenge:** imagine that on that Friday, Flux was already syncing `checkout-api` from Git every five minutes. What would have happened to Kiran's 19:20 `kubectl edit`, and what should she have done instead?
>
> <details><summary>Answer</summary>
>
> Flux would have set the timeout back to 3 seconds within five minutes. The false payment failures would have returned that same evening, very visibly, not four days later.
>
> The right move is a one-line pull request, merged fast, with a webhook (a call that says "sync now") to skip the wait. If even that is too slow: run `flux suspend` on that one `Kustomization`, make the hand fix, then commit it and run `flux resume`.
>
> </details>

### Thursday 21:30: the laptop apply

On Thursday evening, **Amit**, a backend developer on the basket service, is looking for a bug that appears only in production. Since the month 7 pen test (a planned attack to find weak points, [Chapter 8](#k8s-security)), developers no longer have cluster-admin (full control).

But the basket squad kept **namespace edit** rights (rights to change objects in their own section) "temporarily, for the sale". Amit applies a manifest from his feature branch to try a debug setting.

His branch was created in month 7. Its Deployment still has the old resource requests, 1 vCPU and 2 GiB, from before the VPA resizing in Chapter 9. It also has `replicas: 4`, which fights the HPA (the autoscaler) every time he applies.

By morning, NAP has added five nodes to fit the oversized basket pods. Nobody notices for two days.

Amit did exactly what the access rules allowed. The system let a laptop act as a release tool.

### The following Monday: "what is actually running?"

**Ritu**, the platform lead, asks a simple question at the weekly review: **"For each service in production, does the cluster match Git?"**

Nobody can answer. So she writes a script that runs `kubectl diff` for every folder in every repository. The result:

- **41** objects in production are different from what Git says.
- Staging and production differ in **63** places where they should not (image tags, minimum replicas, feature flags, probe timings).
- Three Helm releases were upgraded by hand with `helm upgrade`, and their values exist only on someone's laptop.
- One CronJob (a scheduled job) in `platform` exists in the cluster and in no repository at all.

```mermaid
pie showData
  title Sources of the 41 drifted objects, illustrative
  "Hand edits during the flash sale" : 14
  "Applies from laptops and branches" : 9
  "Pipelines applying part of a folder" : 8
  "Manual helm upgrade with local values" : 6
  "Unknown origin" : 4
```

Then **Sanjay**, the security engineer, adds a finding that turns a clean-up into a project. The month 7 pen test report still has one open item. **The CI of every service repository holds a kubeconfig with cluster-admin**, stored as a GitHub secret.

Anyone who can push a workflow change to any branch of any of those 30 repositories can print it out. GitHub hides secrets in logs, but `base64` (a simple encoding) gets around that. One leaked token gives away the whole cluster.

```mermaid
timeline
  title Month 9, the drift fortnight
  section Week 1
    Flash sale Friday : Hand edits to ConfigMaps and PDBs, none committed
    Tuesday : CI apply reverts the payment timeout : 4 percent payment failures at lunch
    Thursday : Laptop apply restores month-7 requests : NAP adds five nodes
  section Week 2
    Monday : kubectl diff finds 41 drifted objects
    Monday afternoon : Open pen-test item, cluster-admin kubeconfig in 30 repositories
    Wednesday : Decision, GitOps with Flux v2, Kustomize and Argo Rollouts
```

### The decision

**Vikram** is the CTO. At Wednesday's architecture review, he says it in one sentence. "If it isn't in Git, it doesn't exist, and nothing outside the cluster can write to it."

You present the plan:

1. **Pull, do not push.** Install the **Flux v2 extension** on every cluster. Flux pulls from one **platform config repository**. CI pipelines lose their kubeconfigs completely.
2. **One structure.** Keep **infra** (cluster add-ons, CRDs, namespaces, policies) apart from **apps** (the 30 services). Use **Kustomize overlays** for staging and production, and **Helm** only where a chart already exists.
3. **Automatic image updates** that write to Git. So a new image is a commit, not a `kubectl set image`.
4. **Canaries with automatic checks**, using **Argo Rollouts** and the Gateway API routes from [Chapter 5](#k8s-ingress-gateway).
5. **No secrets in Git**, only references to Key Vault (Azure's store for secrets).
6. **Break-glass, not edit rights.** People get read-only access. Emergency write access is limited in time and logged. Anything changed in an emergency must be committed within the hour, or Flux undoes it.

Kiran asks the question that everyone has in mind: "So next sale, when I need to change a timeout at 19:20, I open a pull request?" Yes. And the platform team makes that take under three minutes, from start to finish. The end of the chapter shows how.

## Under the hood

Kiran's lost fix and Amit's old branch have one thing in common: something outside the cluster could write into it. So we start there.

**Drift** means the cluster no longer matches what is in Git.

### Push versus pull: the courier and the butler

Picture two ways to keep a large house stocked.

- **Push** is a delivery courier. The courier has a **master key**. When you order something, the courier lets themselves in and puts it on a shelf. If someone in the house moves it, the courier never knows. And anyone who copies the courier's key can walk in.
- **Pull** is a butler (a house servant) who lives in the house. A shopping list is pinned on the board outside (Git). Every few minutes, the butler reads the list and checks the shelves. He gets what is missing, removes what is not on the list, and puts back anything that was moved. Nobody outside needs a key. To change what is in the house, you change the list.

```mermaid
flowchart LR
  subgraph push["Push: CloudCart in month 8"]
    DEV1["Developer merges"] --> CI1["GitHub Actions<br/>holds cluster-admin kubeconfig"]
    CI1 --> ACR1["Azure Container Registry"]
    CI1 -->|"kubectl apply over the API server"| AKS1["Azure Kubernetes Service"]
    LAP["Laptop kubectl"] -->|"also writes"| AKS1
  end
  subgraph pull["Pull: CloudCart from month 9"]
    DEV2["Developer merges"] --> CI2["GitHub Actions<br/>no cluster credentials"]
    CI2 --> ACR2["Azure Container Registry"]
    CI2 -->|"pull request bumps tag"| GIT["Config repository"]
    FLUX["Flux controllers<br/>inside the cluster"] -->|"outbound fetch"| GIT
    FLUX -->|"outbound pull"| ACR2
    FLUX -->|"apply in-cluster"| AKS2["Azure Kubernetes Service"]
  end
```

*With push, keys go **out** of the cluster to many places. With pull, the only thing with write access lives **inside** the cluster, and all its connections go outwards.*

**In plain English:** with push, something outside the cluster signs in and makes changes. With pull, a program inside the cluster reads a list in Git and makes the changes itself. So nothing outside ever needs the keys.

Be careful with one habit of the butler: Flux also *removes* things that are not on the list (pruning). So a wrong list can empty a room.

#### Worked example: Kiran's timeout, both ways

| Step | Push (month 8) | Pull (month 9 onwards) |
|---|---|---|
| Friday 19:20 hand edit | Stays, with no notice | Undone at the next sync, with an event and an alert |
| Who learns about the drift | Nobody, until Tuesday's apply | The on-call channel, within minutes |
| The real fix | A `kubectl edit` that nobody remembers | A pull request with Kiran's name and a reason |
| Tuesday's unrelated merge | Applies the old folder again, undoing the fix | Changes only what the merge changed. The timeout is already 8 in Git |

> **Boundary check:** pull does not make bad changes safer. It makes *every* change go through the same door. A wrong value merged to `main` reaches production just as surely as a right one. Reviews, canaries and fast reverts still protect you.

**Special cases and exceptions:**

- **Steps outside Kubernetes.** A database migration or a Front Door rule change does not fit a pull loop. Keep those in pipelines. Make them finish before the Git change that depends on them.
- **"Did it deploy?"** Push pipelines know when they have finished. With pull, pipelines must read the status back. Connect commit statuses from the notification-controller from day one. If not, people will start running `kubectl` again just to check.

CloudCart valued two extra benefits of the pull model:

- **Private clusters are easy.** Flux needs outgoing HTTPS to Git and to ACR (Azure Container Registry). Nothing needs incoming access to the API server. So the API server can stay private, and CI runners do not need a network route to it.
- **One source can feed many clusters.** Twenty clusters that pull one repository take the same effort as one.

Push still has real benefits. It is simpler to understand, the pipeline knows when a release has finished, and it works for things that are not Kubernetes. GitOps handles the second point with **status and notifications** (below). It leaves Azure resources to the infrastructure-as-code pipelines in the Azure Infrastructure track.

### The reconciliation loop

Kubernetes is already built on control loops. The Deployment controller compares the wanted number of replicas with the running pods and fixes the difference ([Chapter 2](#k8s-control-plane) explains this controller pattern). GitOps adds **one more loop on top**. Its "desired state" is a Git commit, not an object in etcd (the cluster's database).

**In plain English:** every few minutes, Flux reads Git, works out how the cluster should look, applies the difference, and reports whether everything started up healthy. Then it does it again, even if nothing changed.

**An everyday example:** a gardener with a planting plan. Each morning she walks the garden with the plan in her hand. She plants what is missing, pulls up what is not on the plan, and straightens anything a visitor moved.

If you want a new rose, you change the plan, not the garden. And she only straightens the plants on her plan. A garden statue that the plan never mentions is left alone.

In the same way, Flux ignores fields it never set.

Flux v2 is a set of separate controllers. Each has one job:

| Controller | Watches | Does |
|---|---|---|
| **source-controller** | `GitRepository`, `OCIRepository`, `HelmRepository`, `Bucket` | Fetches the source at fixed times. It checks it (it can check commit or file signatures), and stores it as one compressed package (artefact) with its version, such as `main@sha1:4f2a…` |
| **kustomize-controller** | `Kustomization` (Flux's object, not the Kustomize file) | Runs a Kustomize build on a path in the package, decrypts SOPS (encrypted file) secrets if set up, applies the result with **server-side apply**, prunes what was removed, and runs health checks |
| **helm-controller** | `HelmRelease` | Builds a chart with values and does install, upgrade, test or rollback. It can also detect drift |
| **notification-controller** | `Provider`, `Alert`, `Receiver` | Sends events to Teams, Slack or a commit status. It receives webhooks that start a sync at once |
| **image-reflector-controller** and **image-automation-controller** | `ImageRepository`, `ImagePolicy`, `ImageUpdateAutomation` | Check a registry for new tags, pick the newest one that matches a policy, and commit the new tag back to Git |

```mermaid
sequenceDiagram
  participant G as Config repository
  participant SC as source-controller
  participant KC as kustomize-controller
  participant A as kube-apiserver
  participant NC as notification-controller
  loop every 1 minute
    SC->>G: fetch main, compare revision
    G-->>SC: new commit 9c1e
    SC->>SC: verify, package artefact
  end
  SC-->>KC: artefact revision changed
  KC->>KC: kustomize build apps overlays production
  KC->>A: server-side apply dry run, compute diff
  KC->>A: server-side apply changed objects, field manager kustomize-controller
  KC->>A: delete objects in old inventory but not in new
  KC->>A: wait for health checks, Deployments rolled out
  KC->>A: set Kustomization Ready True, revision 9c1e
  KC->>NC: event, reconciliation succeeded
  Note over KC,A: every interval, even with no new commit, apply again to undo drift
```

Four parts of that loop matter in real use.

**Server-side apply and field ownership.** With server-side apply, the API server records which **field manager** owns each field. Flux owns the fields it sets.

- If a person changes one of *those* fields with `kubectl edit`, the next sync sets it back.
- That is what would have happened to Kiran's timeout change: undone within minutes and visibly, not silently four days later.
- Fields that Flux never set are left alone (for example `status`, or `replicas` if Git does not include it).

> **Aha!** This is why **a Deployment managed by an HPA or KEDA must not set `replicas` in Git**. If it does, Flux and the HPA take turns overwriting each other at every sync. Leave `replicas` out of the manifest (or set it only when the object is first created), and let the autoscaler own it. Amit's laptop apply was a small version of this fight.

**The inventory and pruning.** After each apply, the kustomize-controller records the list of objects it manages (the **inventory**) in the `Kustomization`'s status. Next time, anything in the old list but not in the new build is **deleted** if `prune: true`. Delete a file from Git, and the object leaves the cluster.

This is also why pruning is dangerous. Move a folder to the wrong path, and Flux will delete everything that was in it. Protect important objects with the annotation `kustomize.toolkit.fluxcd.io/prune: disabled`. Keep CRDs and namespaces in a separate `Kustomization`, and check its pruning carefully.

**Health and dependencies.** With `wait: true`, a `Kustomization` is not `Ready` until everything it applied is healthy (Deployments rolled out, Jobs complete). With `dependsOn`, the `apps` layer waits until the `infra` layer is `Ready`. So a HelmRelease never arrives before the CRD it needs.

**Status as the release signal.** In push CI, "deployed" means "the pipeline finished". In GitOps, "deployed" means "the `Kustomization` reports `Ready=True` at version `9c1e`". The notification-controller turns that into a commit status on GitHub, so the pull request shows a green "deployed to production" tick. If it fails, it sends a Teams message.

```mermaid
stateDiagram-v2
  [*] --> Fetching
  Fetching --> Building: new revision or interval elapsed
  Fetching --> SourceFailed: Git or registry unreachable
  SourceFailed --> Fetching: retry interval
  Building --> Applying: kustomize build succeeded
  Building --> ReadyFalse: build error, last good revision stays applied
  Applying --> HealthChecking: server-side apply and prune done
  Applying --> ReadyFalse: apply rejected by admission or validation
  HealthChecking --> ReadyTrue: all resources healthy within timeout
  HealthChecking --> ReadyFalse: health check timeout
  ReadyTrue --> Fetching: next interval
  ReadyFalse --> Fetching: retry interval
  ReadyTrue --> Suspended: flux suspend during break-glass
  Suspended --> Fetching: flux resume
```

*A failed build or apply never removes what is running. The cluster stays on the last good version, and the `Kustomization` reports `Ready=False` with the reason.*

The **suspend** (pause) state is the planned emergency exit. In a real emergency, the on-call engineer can suspend one `Kustomization`, change the cluster by hand, and resume after committing the fix. Suspending is itself an event that raises an alert, so it cannot be forgotten.

#### Worked example: Thursday's laptop apply, replayed under Flux

Amit applies his month 7 branch to `basket` at 21:30. (In month 9 he would need break-glass, but imagine the old edit rights were still there.)

| Field he changed | Owned by | What happens next |
|---|---|---|
| Requests back to 1 vCPU and 2 GiB | Flux (set in the base) | Set back to `300m` and `512Mi` at the next sync, within 5 minutes |
| `replicas: 4` | The HPA (Git leaves it out) | Flux ignores it. The HPA resets it at its next check |
| A debug flag in the ConfigMap | Flux | Undone, with a drift event that names the object |

NAP never adds five nodes, because the oversized requests last minutes, not days.

> **Boundary check:** the sync fixes drift in objects that Flux manages, at its interval. It cannot see objects outside its inventory (the forgotten CronJob in `platform` stays until someone adds or deletes it). And it cannot undo what a change *did* while it was live.

**Special cases and exceptions:**

- **Immutable (unchangeable) fields.** A change to a Deployment's `selector` or a Job's template fails to apply, and the `Kustomization` shows `Ready=False`. `spec.force: true` lets Flux delete and recreate such objects. Use it for single objects and with care, because recreating means downtime.
- **Git is down.** Fetching fails, the cluster stays on the last good version, and nothing is removed. For example, if Git is away for an hour at lunchtime, the shop goes on selling, only without new releases. Raise an alert when the source is old, not only when an apply fails.
- **Admission says no.** If Azure Policy or Pod Security rejects an object, the whole apply reports the error. Run the same policies in CI, so a pull request fails before Flux does.

> **Mini-challenge:** the base for `catalog-api` sets `replicas: 6`, and an HPA scales it between 6 and 40. It is 12:00 and the HPA wants 30. With a 5-minute interval, what happens to the replica count over the next 15 minutes?
>
> <details><summary>Answer</summary>
>
> A sawtooth (up and down again and again). The HPA scales to 30. Flux sets 6 at the next sync. The HPA scales back up, and so on every five minutes, with pods created and killed each time. That is this chapter's "Flux versus the HPA" war story. Delete the `replicas` line from Git.
>
> </details>

### Removing cluster-admin from CI

The most important security result of GitOps is what **disappears**: the cluster credentials in 30 repositories. Here is what changed at CloudCart, one layer at a time.

1. **CI only builds and publishes.** GitHub Actions signs in to Azure with **OIDC workload identity federation** (no stored secret. [Workload identity federation](#sec-managed-identity/h-workload-identity-federation-trust-a-token-from-somewhere-else) explains how). Its identity has `AcrPush` (the right to upload images) on `crcloudcart` and nothing else. It builds, scans, signs ([Signing and verifying images](#sec-devsecops/h-signing-and-verifying-images)) and pushes the image.
2. **The tag goes to Git, not to the cluster.** CI opens a pull request on the config repository to change the tag, or Flux image automation commits it. Either way, the change is a reviewed commit.
3. **The cluster has no local accounts.** AKS uses Microsoft Entra ID sign-in with **Azure RBAC for Kubernetes** (rights given through Azure roles). `--disable-local-accounts` removes the fixed admin kubeconfig. There is no certificate to leak.
4. **People read, they do not write.** Developers get the built-in **Azure Kubernetes Service RBAC Reader** role on their namespaces. Platform engineers get **Writer** only through a group that is approved, short-lived and given when needed (break-glass). Every action is in the audit log.
5. **Flux itself is limited too.** By default the kustomize-controller has wide rights inside the cluster. CloudCart reduces them. The `infra` layer runs with the controller's own identity. But every app team's `Kustomization` sets `serviceAccountName` to a service account that can only change its own namespace. A bad commit in `basket` cannot create a ClusterRole.

```mermaid
flowchart TB
  subgraph ci["CI, per service repository"]
    GH["GitHub Actions job"] -->|"OIDC token exchange"| ENTRA["Microsoft Entra ID"]
    GH -->|"AcrPush only"| ACR["Azure Container Registry<br/>crcloudcart"]
    GH -->|"pull request"| CFG["Config repository<br/>platform-config"]
  end
  subgraph cluster["aks-cloudcart-prod-uks"]
    FLUX["Flux controllers"] -->|"impersonate"| SA["Namespace service account<br/>basket-reconciler"]
    SA -->|"edit in basket only"| NS["Namespace basket"]
  end
  FLUX -->|"read"| CFG
  FLUX -->|"AcrPull via kubelet identity"| ACR
  HUM["Developers"] -->|"RBAC Reader via Entra"| cluster
```

After the change, Sanjay's open pen test item is closed. Before, "30 pipelines, 40 engineers and anyone who read a kubeconfig" could write to the production cluster. Now only **the Flux controllers and one break-glass group** can.

**In plain English:** before, thirty pipelines held a key that could change anything in the cluster. Now the only thing that changes the cluster lives inside it. Everyone else can only suggest changes in Git.

**An everyday example:** a hotel stops giving master keys to every delivery company. Deliveries now go to the front desk (Git). Only the housekeeper who lives in the building (Flux) has keys, and only for her own floors.

But whoever can change the front desk's delivery list can still get anything carried upstairs. So the repository needs as much care as the keys did.

> **Boundary check:** GitOps does not remove power. It moves it. The most valuable things are now the `main` branch of `platform-config`, the rights of the Flux controllers and the break-glass group. A hacked `infra` sync account is cluster-admin with another name.

**Special cases and exceptions:**

- **AcrPush is a release right in staging.** With image automation on, anyone who can push a matching tag to `crcloudcart` can change what staging runs. That is why signature checking at admission matters, not only checking in the pipeline.
- **Break-glass that never ends.** A short-lived group with no expiry alert slowly becomes permanent access. Alert on every use and review them weekly.

> **Mini-challenge:** an attacker gets push access to the workflow files of one service repository. In month 8 that leaked a cluster-admin kubeconfig. What can they do in month 9?
>
> <details><summary>Answer</summary>
>
> They can get an image built and pushed with `AcrPush`, and open a pull request to `platform-config`. They cannot merge it without the CODEOWNERS (required reviewers) approval, and they cannot touch the cluster directly. The real gap is image automation in staging: a tag that matches the policy would release itself, unless admission refuses unsigned images. Production stays behind the review step.
>
> </details>

> **Interview tip:** when an interviewer asks "why GitOps?", do not start with "Git is the source of truth". Every pipeline claims that. Start with **the direction of credentials**: no system outside the cluster can write to it. Then drift correction, then audit. This order shows that you think like a platform owner.

> **Watch out!** Moving credentials *out* of CI puts the power into the **config repository**. Whoever can merge to `main` of `platform-config` can change production. Protect it like production:
>
> - required reviews;
> - CODEOWNERS for each folder (`apps/basket/` owned by the basket squad, `infra/` by the platform team);
> - signed commits, if you check them;
> - branch protection that even admins cannot skip without it being seen.

### Repository structure: apps, infra and environments

The shape of the repository decides whether GitOps works. CloudCart chose **one config repository** (`platform-config`), separate from the 30 service repositories. Service code and its Dockerfile stay with the service.

*How it runs in each environment* lives in the config repository. So a config change never starts a rebuild, and a new image never changes production by itself.

**An everyday example:** a recipe book for a group of restaurants. Each dish has one main recipe (the base). Each branch keeps a short card of local changes, such as "less chilli in Leeds" or "bigger portions in Manchester" (the overlays).

If a branch's card is longer than the recipe, it is not a small change any more. It is a different dish.

```text
platform-config/
|-- clusters/
|   |-- aks-cloudcart-stg-uks/   # what this cluster runs
|   |   |-- infra.yaml   # Flux Kustomization:
|   |   |                #   infra/overlays/staging
|   |   `-- apps.yaml    # Flux Kustomization:
|   |                    #   apps/overlays/staging,
|   |                    #   dependsOn infra
|   `-- aks-cloudcart-prod-uks/
|       |-- infra.yaml
|       `-- apps.yaml
|-- infra/
|   |-- base/        # CRDs, namespaces, PriorityClasses,
|   |                # KEDA TriggerAuthentications,
|   |                # Gateway, cert-manager,
|   |                # Argo Rollouts, network policies
|   `-- overlays/
|       |-- staging/
|       `-- production/
`-- apps/
    |-- base/
    |   |-- basket-api/    # Deployment, Service,
    |   |                  # HTTPRoute, PDB, HPA,
    |   |                  # ServiceAccount
    |   |-- catalog-api/
    |   |-- checkout-api/  # Rollout instead of Deployment
    |   `-- order-worker/  # Deployment plus ScaledObject
    `-- overlays/
        |-- staging/     # image tags, replicas floor,
        |                # smaller limits, staging hosts
        `-- production/  # image tags, production hosts,
                         # PDBs, priority classes
```

The two layers need different care:

- **infra** belongs to the platform team. It changes weekly. It installs things that apps depend on (most of all CRDs). It is synced **first**. A person checks its pruning, because deleting a CRD deletes every object of that kind.
- **apps** belongs to the service squads through CODEOWNERS. It changes many times a day. It is synced **after** infra, using `dependsOn`.

```mermaid
flowchart TB
  subgraph repo["platform-config repository"]
    CL["clusters/aks-cloudcart-prod-uks"]
    IB["infra/base"]
    IO["infra/overlays/production"]
    AB["apps/base"]
    AO["apps/overlays/production"]
  end
  subgraph flux["Flux in aks-cloudcart-prod-uks"]
    KI["Kustomization infra<br/>prune reviewed, wait true"]
    KA["Kustomization apps<br/>dependsOn infra"]
  end
  CL --> KI
  CL --> KA
  KI --> IO
  IO --> IB
  KA --> AO
  AO --> AB
```

#### Kustomize overlays: one base, small differences

**Kustomize** is built into `kubectl` and needs no templating language. You write normal YAML once in a **base**. Then each **overlay** lists the base and applies **patches** (small changes): change the image tag, add a label, raise a limit.

An overlay should be *short*. If the staging and production overlays are each 400 lines, you do not have a base. You have two copies.

CloudCart's rules for overlays:

- Image tags are set with Kustomize's `images:` field in the overlay, never by editing the base.
- Values that differ per environment (host names, Key Vault names, client IDs) go in a small patch or a generated ConfigMap, never in copied manifests.
- You must be able to **review the difference between staging and production at a glance**: `diff apps/overlays/staging apps/overlays/production` should fit on one screen. For example, a payment timeout of 8 seconds in one and 3 in the other is one line, and even a tired person sees it. The month 9 audit found 63 unplanned differences. They came from copies, not from patches.

#### Helm charts with values

Some things come as Helm charts: cert-manager, Argo Rollouts, a supplier's agent. Rewriting them as plain YAML is wasted work. Flux's **HelmRelease** installs a chart from a `HelmRepository` or, better, from an **OCI** chart (a chart stored in a container registry) in `crcloudcart`, with values kept in Git.

The helm-controller owns the release. Nobody runs `helm upgrade` by hand again.

Two settings fix the "values on someone's laptop" problem from the audit:

- `valuesFrom` a ConfigMap generated for each overlay, so each environment's values are visible in Git;
- **drift detection** on the HelmRelease. A manual `helm upgrade` or `kubectl edit` on an object from a chart is then found and fixed, like any other drift.

CloudCart's own services stay as Kustomize. A chart for one service, used by one team, is a template system that nobody needs. **A simple rule: use Helm for things you take from others, and Kustomize for things you own.**

#### Worked example: the timeout, the right way

Kiran's 8-second payment timeout becomes one line in one patch, `apps/overlays/production/checkout/config-patch.yaml`. The pull request diff is three lines long. CODEOWNERS asks the checkout squad to approve, and the merge message says why. Staging keeps 3 seconds until someone decides otherwise. A `diff` of the two overlays shows this difference, and it is there on purpose.

> **Boundary check:** one config repository works for tens of services and a few clusters. With hundreds of teams, there are many merge clashes and too much review work. Then people move to one repository per team or per area, each with its own Flux source. The structure is a choice, not a law.

**Special cases and exceptions:**

- **Shared files are risky places.** `clusters/` and anything under `infra/` affect everyone. Give them stricter CODEOWNERS and a second reviewer, as CloudCart did after the rename war story.
- **Generated ConfigMaps change their own names.** Kustomize's `configMapGenerator` adds a short code made from the content (a hash) to the name. So a change restarts the pods that use it. That is usually what you want. But a ConfigMap that something outside the overlay refers to will stop working.

### The AKS Flux v2 extension

On AKS you can install Flux yourself with the Flux CLI (command-line tool), or let Azure manage it as a **cluster extension**. The extension type is **`microsoft.flux`** and it is GA. Microsoft installs and upgrades the Flux controllers, plus two of its own parts that connect Flux to Azure Resource Manager (Azure's management layer).

The setup you create becomes an Azure resource of type `Microsoft.KubernetesConfiguration/fluxConfigurations`. This means:

- you can create it with `az`, **Bicep** or **Terraform**, like any other Azure resource;
- its **compliance state** (is each `Kustomization` in sync?) is visible in the Azure portal and through Azure Resource Graph (a search over your Azure resources);
- **Azure Policy** can require every cluster in a subscription to have a certain GitOps setup. So a new cluster is already pointed at the right repository when it arrives ([the Azure Policy chapter](#az-governance-policy) covers deploy-if-not-exists).

One command connects a cluster to the repository:

```bash
az k8s-configuration flux create \
  --resource-group rg-cloudcart-prod-uks \
  --cluster-name aks-cloudcart-prod-uks \
  --cluster-type managedClusters \
  --name platform-config \
  --namespace flux-system \
  --scope cluster \
  --url https://github.com/cloudcart/platform-config \
  --branch main \
  --kustomization name=infra path=./infra/overlays/production prune=true \
  --kustomization name=apps path=./apps/overlays/production prune=true dependsOn=["infra"]
```

If the extension is not installed yet, the command installs it. Check the current CLI reference for the exact `dependsOn` syntax in your shell, and for ways to sign in to the repository. CloudCart's repository is private.

The source uses a read-only GitHub App or deploy key, stored as a Kubernetes Secret that the platform's setup creates. It never uses a personal token. Newer Flux versions can also sign in to Azure DevOps repositories and to ACR with **workload identity** (`provider: azure`), which removes that last secret.

Check the current Flux and extension docs for the versions that support it.

> **Aha!** The extension gives you two places to look when something is wrong:
>
> - Azure (the `fluxConfigurations` resource and its compliance state);
> - Kubernetes (`flux get kustomizations -A`, `kubectl describe kustomization`).
>
> Both show the same facts from two sides. Use Azure for "which of my 20 clusters are out of sync?". Use Kubernetes for "why is this one stuck?".

**In plain English:** the extension is Flux, installed and kept up to date by Azure. Each cluster's GitOps setup appears as an Azure resource. You can create it, report on it and enforce it like any other.

> **Boundary check:** Microsoft manages the Flux *controllers*. It does not manage your repository, your manifests or your sync failures. The extension's Flux version can be behind the newest Flux releases. So check the extension's release notes before you depend on a brand new Flux feature.

**Special cases and exceptions:**

- **Two Fluxes in one cluster.** A cluster may already be set up with the Flux CLI. If you install the extension on it, two sets of controllers fight over the same CRDs. Remove one first.
- **APIs that upgrade by themselves.** With `autoUpgradeMinorVersion: true`, a minor upgrade can mark as outdated (deprecate) a Flux API version that your manifests still use. Watch the warnings and move your manifests forward in your own time.

### The Argo CD extension

**Argo CD** is the other popular GitOps controller, and many teams prefer it. It uses the same pull-and-sync loop, with different strengths:

- a good **web UI** (screen) that shows every application as a tree of live objects, with differences and sync status;
- **Applications** and **ApplicationSets** (which create one Application per cluster, per folder or per pull request);
- **sync waves and hooks** to control the order inside one application;
- **AppProjects** that limit which repositories, clusters and namespaces each team may release to;
- `selfHeal` and `prune` options on automatic sync. They do the same as Flux's drift correction and pruning.

On AKS and Arc-enabled clusters (clusters outside Azure connected to it), Microsoft also offers Argo CD as a **cluster extension**. It entered **public preview in March 2026**, and Microsoft has published a general availability announcement.

But the exact GA date is not confirmed in our checked facts. So **check the current docs** for its support status, extension type name and supported settings before you make it your standard.

How CloudCart chose:

| Question | Flux v2 (`microsoft.flux`) | Argo CD |
|---|---|---|
| Azure-managed extension | Yes, GA, long-standing | Yes; check current docs for GA status |
| UI | None built in (Azure portal shows compliance) | Rich UI, very attractive to app teams |
| Model | Many small CRDs that you combine | Applications and ApplicationSets |
| Multi-tenancy | Impersonation per `Kustomization` | AppProjects plus single sign-on (SSO) roles |
| Helm | `HelmRelease`, real Helm releases | Turns charts into manifests, no Helm release history |
| Image automation | Built-in controllers | Separate Argo CD Image Updater |
| Progressive delivery partner | Flagger (same family) or Argo Rollouts | Argo Rollouts |

```mermaid
quadrantChart
  title Delivery models for CloudCart
  x-axis Little drift control --> Strong drift control
  y-axis Hard to operate --> Easy to operate
  quadrant-1 Strong and easy
  quadrant-2 Easy but drifts
  quadrant-3 Weak and hard
  quadrant-4 Strong but heavy
  kubectl from laptops: [0.05, 0.75]
  Push CI with kubeconfig: [0.25, 0.65]
  Self-installed Flux: [0.85, 0.4]
  Flux AKS extension: [0.85, 0.7]
  Argo CD extension with UI: [0.8, 0.78]
  Argo CD plus Rollouts: [0.88, 0.55]
```

CloudCart chose **Flux** for the sync layer, for three reasons: it was GA as an extension, it is managed through Azure, and its `HelmRelease` keeps real Helm history. It chose **Argo Rollouts** for canaries, because the squads already knew it and its Gateway API support fitted Chapter 5.

Mixing them is common and supported: Flux applies the `Rollout` object, and the Rollouts controller runs the canary.

> **Interview tip:** "Flux or Argo CD?" has no wrong answer. Interviewers want to hear that you know what decides it. Who runs it, and do teams want a UI? How are teams kept apart, and how are Helm releases tracked? Is a managed extension available and supported on your platform?

> **Boundary check:** Argo CD's UI is useful, and it is also a place to attack. Anyone who can press "Sync" or edit settings in the UI is changing production without a pull request. So limit it with AppProjects and SSO roles, or make it read-only for most people.

### Image automation: the tag lives in Git

If the cluster only changes when Git changes, then a new image must create a **commit**. There are two ways:

1. **CI opens the pull request.** After it pushes `checkout-api:2026.12.4`, the service's workflow edits `apps/overlays/staging/kustomization.yaml` in `platform-config` and opens a PR (pull request). Staging PRs merge by themselves after checks. Production PRs need approval from the squad. This is simple and clear.
2. **Flux image automation.** An `ImageRepository` checks `crcloudcart` for tags. An `ImagePolicy` picks the newest tag that matches a rule (a version number range, or a pattern with a date). An `ImageUpdateAutomation` changes the marked line in Git and commits, to `main` or to a branch that opens a PR.

```mermaid
flowchart LR
  CI["CI pushes signed image<br/>checkout-api 2026.12.4"] --> ACR["Azure Container Registry"]
  IR["ImageRepository<br/>scans every 5 min"] -->|"list tags"| ACR
  IR --> IP["ImagePolicy<br/>newest 2026.x.y"]
  IP --> IUA["ImageUpdateAutomation<br/>edits marked lines"]
  IUA -->|"commit to staging branch"| GIT["platform-config"]
  GIT --> KZ["Kustomization apps<br/>reconciles staging"]
  KZ --> STG["aks-cloudcart-stg-uks"]
```

CloudCart uses image automation **for staging only**. To move a version to production, a pull request copies the staging tag into the production overlay, and the squad approves it. So a person decides between "it built" and "customers see it". The production history is also a clean list of releases.

Be careful about two things. Use **unique tags that never change** (date plus build number, or version numbers), never `latest`. If not, Git cannot say what is running. Also check **signatures at admission**. Then a tag that somehow points to an unsigned image is refused by the cluster, not only by the pipeline.

**An everyday example:** a library's catalogue. A new book on the shelf is not "in the library" until the catalogue lists it. Image automation is the librarian who adds new books to the staging catalogue automatically.

The production catalogue changes only when a person signs for it. But the librarian trusts the label on the book. If a tag is moved to a different image, the catalogue still reads the same. So tags must never change.

**Special cases and exceptions:**

- **Pre-release tags.** A version range such as `>=2026.0.0` normally skips pre-releases like `2026.12.4-hotfix1`. So a hotfix (urgent fix) tag built by hand will not release itself (check the current Flux docs for the exact rule). Keep this in mind when you name tags.
- **The bot and people both push to `main`.** The automation's push can fail when two pushes happen at once. It tries again at the next interval. If staging updates seem slow, check the `ImageUpdateAutomation` status before you blame ACR.

### Progressive delivery: canaries that judge themselves

A rolling update replaces pods a few at a time. But it only checks **readiness**: "does the pod answer its health check?" It never asks "is the error rate worse than before?" A bad release that passes the checks reaches 100% of users in minutes.

**Progressive delivery** (releasing step by step, with checks) adds the missing question.

**Argo Rollouts** replaces a `Deployment` with a `Rollout` object (same pod template) and adds a **strategy**. This is a list of canary steps. Each step sets a share of traffic (weight), pauses, or runs an **analysis** (check).

An `AnalysisTemplate` asks a metrics system (usually Prometheus) for numbers. It decides pass or fail from a condition. One example is "5xx rate (server errors) below 1% and p99 below 400 ms". (p99 means 99 out of 100 requests are faster than this.)

Chapter 5 already gave `checkout-api` two Services and an `HTTPRoute` (a routing rule) with weights, as shown in [Canary weights in HTTPRoute](#k8s-ingress-gateway/h-canary-weights-in-httproute). Rollouts changes those weights automatically through its **Gateway API traffic-router plugin**. At each step, it edits the `backendRefs` weights on the `HTTPRoute`.

The Gateway (app routing on Istio, or AGC) splits the traffic. **Flagger**, from the Flux family, does the same job with its own `Canary` object and built-in Gateway API support. Either works.

```mermaid
sequenceDiagram
  participant F as Flux kustomize-controller
  participant R as Argo Rollouts controller
  participant H as HTTPRoute checkout-api
  participant G as Gateway gw-public
  participant P as Prometheus metrics
  F->>R: Rollout spec changed, new image 2026.12.4
  R->>R: create canary ReplicaSet, scale to match 5 percent
  R->>H: set weights stable 95, canary 5
  H-->>G: Gateway reprograms the route
  R->>P: run AnalysisTemplate every minute for 10 minutes
  P-->>R: 5xx 0.2 percent, p99 310 ms, pass
  R->>H: set weights 75 and 25
  R->>P: analysis again
  P-->>R: 5xx 3.8 percent, fail
  R->>H: set weights stable 100, canary 0
  R->>R: abort, scale canary down, status Degraded
  Note over F,R: Git still says 2026.12.4, so a git revert makes desired equal running
```

**In plain English:** a canary sends a small share of real users to the new version. It measures whether the new version behaves as well as the old one, and only then sends more. If the numbers turn bad, traffic goes back to the old version automatically.

**An everyday example:** a restaurant tries a new menu. One table in twenty gets it for one evening. If those guests send food back, the kitchen returns to the old menu before the big crowd arrives.

But guests complain out loud, and software doesn't. You only learn what your metrics measure.

So a version that returns fast, polite, *wrong* answers passes a 5xx check.

#### Worked example: is 5% enough to judge?

These numbers are illustrative.

- At lunchtime `checkout-api` serves about 2,000 requests a minute. So a 5% canary gets about 100 a minute, and 1,000 over the 10-minute check.
- A 1% limit then means about 10 errors in that time. That is enough to tell a real problem from bad luck.
- `loyalty-api` gets 20 requests a minute, so its canary gets one request a minute. A single timeout then looks like 100% errors.

That is why CloudCart started with two services.

The real cost of progressive delivery is not the YAML. It is the **metrics**. A check is only as good as its signal. You need:

- labels on request metrics that show the version (so canary and stable pods can be told apart);
- enough traffic at 5% for the numbers to mean something;
- limits that the squad really believes.

Metrics, SLOs (service level targets) and alerts are covered in the [Observability and SRE track](#sre-story). In the first month, CloudCart used checks only on `checkout-api` and `basket-api`. These two had enough traffic to judge at 5%.

> **Watch out!** Canaries test **code**, not **data**. Both versions use the same database. So a change to the database structure (schema) must work with the old version too, before the canary starts (expand, migrate, contract). See [the database section of the Services deployments chapter](#services-deployments/h-the-database-where-zero-downtime-goes-to-die).

> **Boundary check:** a canary judges only what it measures, and only during the time it measures. Slow memory leaks, jobs that run at midnight and bugs that hit only 0.1% of baskets will pass a 10-minute 5xx check. For example, a pod that needs six hours to fill its memory looks perfectly healthy after ten minutes. A canary makes the damage from clear failures smaller. It does not prove that a release is correct.

**Special cases and exceptions:**

- **Users who see both versions.** A user can reach the stable version on one request and the canary on the next. If the versions disagree about a cookie or the shape of a reply, that user's page breaks. Keep both versions compatible, or route by a request header so a user stays on one.
- **No data is not good data.** The canary may get no traffic (because a route weight was not applied). Then the query returns nothing or `NaN` (not a number). Argo Rollouts treats that as an error or failure and, after its limit, stops the release. This is the safe result. Check the limits in the template.

> **Mini-challenge:** the canary of `checkout-api:2026.12.4` stops at the 25% step. Git still says `2026.12.4`. Amit suggests running `kubectl argo rollouts promote` "to get past it". What happens, and what should the on-call do?
>
> <details><summary>Answer</summary>
>
> Promoting skips the failing check and sends the bad version to 100% of users, without any review in Git. The on-call should leave the stopped rollout on the stable version. Then revert the promotion commit in `platform-config`, and let Flux apply it. Then the wanted and running states agree on `2026.12.3`.
>
> </details>

### A fair canary needs a fresh baseline

A canary is a small share of traffic sent to a new version before everyone gets it. A tool compares it with the old version. The comparison is only fair if the two sides differ in nothing but the code.

Comparing with the running production pods breaks that rule. Those pods are old, so their caches are warm and their memory has grown. They may also run on different VM sizes. A new pod on faster hardware can hide a slower build.

So start a **baseline** with the canary: the old version, started at the same time, with the same size, node pool and traffic share. Then compare canary with baseline.

The second trap is the measure. Response time moves late. If a pod has spare CPU, a build that uses much more CPU for each request can still answer quickly. The cost appears at peak, when the autoscaler adds more pods. So also judge CPU time and memory for each request.

For illustration, the CloudCart basket service uses 10 ms of CPU for a request. The canary uses 12 ms. Latency looks the same, but the same traffic now needs about 20% more CPU.

What to set up:

1. A baseline and a canary with equal pod counts.
2. Limits for errors, latency and CPU for each request.
3. A run long enough to collect many measurements, over real traffic patterns.
4. An automatic stop when a limit is passed, and "not enough data" treated as not passed.

To test your judge, release a build with a small deliberate slowdown. It should fail. Also run two copies of the same version against each other. That should pass.

### Secrets in GitOps

"Everything in Git" has one exception that everyone meets in week one: **secrets**. [Chapter 6](#k8s-secrets-config) already moved CloudCart from base64 Secrets in Git to Key Vault. (base64 only rewrites text. It does not hide it.) GitOps has to respect that. The options:

```mermaid
mindmap
  root((Secrets with GitOps))
    References in Git
      Key Vault CSI SecretProviderClass
      External Secrets Operator ExternalSecret
      Workload identity, no secret at all
    Encrypted in Git
      SOPS with an Azure Key Vault key
      Sealed Secrets with a cluster key
    Never
      Plain Secret manifests
      base64 treated as encryption
      Secrets in Helm values files
```

CloudCart's choices, best first:

1. **No secret at all.** Workload identity to Service Bus, SQL, Storage and Key Vault ([the managed identity chapter](#sec-managed-identity)). Git holds a client ID, which is not a secret.
2. **A reference in Git, the value in Key Vault.** A `SecretProviderClass` (Key Vault CSI driver, with rotation, meaning regular replacement) is in Git. The secret never is. This covers the payment provider's API key.
3. **Encrypted in Git, only if there is no other way.** Files encrypted with SOPS are decrypted by the kustomize-controller, using a key in Key Vault. The controller signs in with workload identity. This is useful for first-setup values in `infra`. It works, but every encrypted secret is still a secret with no plan for replacing it. So CloudCart keeps fewer than five.

Sanjay has a simple test for the whole list. "Imagine that our config repository is public tomorrow, by mistake," he says. "Which secrets must we change?"

Amit thinks for a long time. "None?"

"Then we've done it right."

**An everyday example:** a recipe says "a pinch of saffron from the locked cupboard". Anyone can read the recipe, but only the cook with the key can follow it. A plain Secret in Git is a recipe with the saffron taped to the page.

**Special cases and exceptions:**

- **Losing the SOPS key.** If the Key Vault key that encrypts SOPS files is deleted, or access to it is removed, Flux cannot decrypt. Then the `infra` layer stops applying. Turn on soft delete and purge protection (which stop permanent deletion) for that vault, and alert on decryption failures.
- **Git history remembers.** Deleting a leaked secret in a new commit leaves it in history. Change the secret first. Rewriting history only tidies up. It does not fix the leak.

### Multi-cluster delivery with Fleet Manager

By month 9, CloudCart has four clusters: staging and production in UK South, a production cluster in West Europe for EU customers, and a small tools cluster. You can point each one at a different path in `platform-config` (that is what the `clusters/` folder is for). But two jobs get harder with every new cluster:

- releasing **the same thing everywhere, in a safe order**;
- **upgrading Kubernetes** without upgrading everything at once.

**Azure Kubernetes Fleet Manager** (one place to manage many clusters) helps with both:

- **Update runs** are **GA**. You define an **update strategy** with **stages** (for example: staging, then tools, then UK South production, then West Europe production), with waits between stages. Fleet upgrades the Kubernetes version or node images one stage at a time. A setting for the most failures allowed in a run is in preview (check the current docs).
- **Resource placement** is **GA (2026-07-28, v1 APIs)**. On the Fleet **hub** (the central cluster), a `ClusterResourcePlacement` selects namespaces or cluster-wide objects. It places them on member clusters chosen by labels, by a fixed list, or by a number. Arc-enabled member clusters are GA too (2026-06-02).

```mermaid
flowchart TB
  GIT["platform-config"] --> HUBFLUX["Flux on the Fleet hub"]
  subgraph fleet["Azure Kubernetes Fleet Manager"]
    HUBFLUX --> CRP["ClusterResourcePlacement<br/>namespace platform-shared"]
    UR["Update run<br/>stages and wait times"]
  end
  CRP --> STG["aks-cloudcart-stg-uks"]
  CRP --> PRODUK["aks-cloudcart-prod-uks"]
  CRP --> PRODEU["aks-cloudcart-prod-weu"]
  UR -->|"stage 1"| STG
  UR -->|"stage 2"| PRODUK
  UR -->|"stage 3"| PRODEU
```

How CloudCart divides the work:

- **Flux on each member cluster** still releases that cluster's apps from its own path. Squads see one way of working.
- **Fleet resource placement** sends out the few things that must be **the same everywhere** from one hub that Flux manages. This is the `platform-shared` namespace with network policies, PriorityClasses and the headroom deployment.
- **Fleet update runs** upgrade Kubernetes and node images in stages. So the West Europe cluster upgrades only after UK South has run well for a week.

"Can't we do both, to be safe?" asks Amit. "Fleet sends the network policy, and our own Flux keeps a copy."

"Then one policy has two bosses," says Ritu. "What happens on the day when they disagree?"

So an object is placed by Fleet *or* synced by a member's Flux, never both. For example, the headroom deployment comes from Fleet, so no member's path in Git may hold a second one.

**An everyday example:** a restaurant chain. Head office sends the same food safety poster to every branch (resource placement), and plans kitchen repairs one branch at a time (update runs). Each branch still writes its own specials board (member Flux).

But a poster is put up once, and placement keeps checking. So a branch that tears it down gets another one.

> **Boundary check:** Fleet places objects and puts upgrades in order. It is not a release check for app changes. A bad network policy placed with `PickAll` reaches every cluster that serves customers as fast as Fleet can deliver it. So test it in staging through the same placement first.

**Special case: an update run is only as safe as its waits.** A one-day wait between UK South and West Europe catches failures that show within a day. A bug that appears only under a Monday peak needs a longer wait, or a health check in the stage.

### Rollback by git revert

With GitOps, rollback is not a special action. It is a normal change: **revert the commit**, merge, and the controller brings back the old state.

```mermaid
sequenceDiagram
  participant I as Kiran, on call
  participant GH as GitHub platform-config
  participant RC as Flux Receiver webhook
  participant KC as kustomize-controller
  participant R as Argo Rollouts
  I->>GH: git revert of promotion commit 7d3a, PR with on-call approval
  GH->>RC: push event on main
  RC->>KC: reconcile now, skip the interval
  KC->>KC: build apps overlays production at the revert commit
  KC->>R: apply Rollout with image 2026.12.3
  R->>R: 2026.12.3 matches the stable ReplicaSet, fast rollback, no canary steps
  KC->>GH: commit status, deployed at revert revision
  Note over I,GH: about 2 minutes from merge to stable, with a full audit trail
```

"Two minutes after the merge," Kiran reads. "But who approves it for me at 19:20?"

"You do," says Ritu. "For a revert, there's a ready-made pull request template, and the on-call may approve it."

And a webhook **Receiver** removes the wait for the next interval. That is the three-minute path that Kiran asked for.

Here is what `git revert` does **not** undo. CloudCart's runbook (written steps) lists them:

- **Database migrations.** Reverting the code does not undo changes to the database structure. That is why, during a release, migrations only add things.
- **Pruned objects that hold data.** If the bad commit deleted a PersistentVolumeClaim (a request for disk storage) and Flux pruned it, reverting creates an *empty* claim. Keep `prune: disabled` on anything that holds data.
- **Effects outside the system.** Messages sent, e-mails delivered and payments taken stay done.
- **Anything outside Git.** If a manual change caused the incident, revert cannot see it. That is the drift that GitOps exists to prevent.

And one habit to stop: **do not use `kubectl rollout undo` or `helm rollback` in a GitOps cluster.** They change the cluster without changing Git. So the next sync moves *forward* to the bad version again.

The only proper exception is Argo Rollouts' own automatic stop during a canary. That is why the revert commit comes after it.

**An everyday example:** a shared online document with version history. You do not fix a bad edit by changing your printed copy. You restore the earlier version, and everyone sees the change. `kubectl rollout undo` is like writing on the printed copy.

> **Mini-challenge:** at 12:20 a bad `basket-api` release (a plain Deployment, not a Rollout) is live. Kiran runs `kubectl rollout undo deployment/basket-api -n basket`. The errors stop. The `Kustomization` interval is 5 minutes. What happens by 12:30?
>
> <details><summary>Answer</summary>
>
> At the next sync, Flux sees that the image differs from Git and applies the bad tag again. So the errors return within five minutes. The undo gave only a few minutes of relief, not safety. Revert the promotion commit (or suspend the `basket` `Kustomization` with break-glass access while the revert is reviewed).
>
> </details>

### Rebuilding a lost cluster from Git, timed

If everything about a cluster is written down as code, losing it is painful but not a mystery. Treat the cluster as something you can replace.

**An everyday example:** a kitchen with written recipes and a supplier list can reopen in a new building. A fire drill shows how long that really takes.

Sort what the cluster needs into four places:

| Thing | Where it must live |
|---|---|
| Cluster, node pools, identities, network | Infrastructure code |
| Kubernetes objects | The Git config repository |
| Images | A registry that is copied to another region |
| Data and secrets | Services outside the cluster, with their own recovery |

The rebuild then has a fixed order. Create the cluster from infrastructure code. Connect Flux. Flux installs CRDs and shared tools first, then the apps, using `dependsOn`. Restore data where needed. Test checkout, then move traffic.

Watch for things that only exist in the old cluster: a secret typed by hand, or a certificate that was never stored. Also check what changes with a new cluster. For example, a new OIDC issuer address means federated credentials for workload identity must be updated.

**Prove the number.** Run the rebuild in a spare subscription or environment. Start a clock, follow only the written steps, and note each place where a person had to improvise. For illustration, the plan says one hour, and the first drill takes four. Fix the gaps and run it again. Quote the measured time, with its date.

**The mistake people make:** timing only until pods are running. The business asks when a customer can pay, so stop the clock at a successful test order.

## Boundaries, trade-offs and anti-patterns

A loop that puts everything back is wonderful, until it puts back something that you changed on purpose. So decide early what belongs in it.

**Think of it like this:** a shared recipe book works if everyone cooks from it. Private notes in one kitchen soon break it.

> [!IMPORTANT]
> Treat the config repository like production. Anyone who can change it can change the cluster.

### When to use it

- **Any cluster that more than one person changes.** Drift starts with the second engineer.
- **Regulated or audited environments**, where one command must answer "who changed production, when, and who approved it?".
- **Private clusters**, where nothing outside should reach the API server.
- **Many clusters** that should run the same platform parts, with Fleet Manager for placement and upgrades in stages.
- **Services with enough traffic to judge a canary**, for progressive delivery on top.

### When NOT to use it

"My test cluster lives until five o'clock," says Amit. "Does it need a butler too?"

"No," says Ritu. "Only a house where people stay."

- **Azure resources.** Key Vaults, SQL databases and VNets (private networks) belong to Bicep or Terraform pipelines ([the IaC chapter](#az-iac)). You can manage Azure resources with controllers inside the cluster, but it hides Azure changes behind Kubernetes and ties their lifecycles together.
- **Short experiments.** A test cluster that you will throw away after one afternoon does not need a sync loop.
- **Secrets as values.** Git holds references, not secrets.
- **One-time operations.** Draining a node, restarting a pod or saving a copy of memory (heap dump) are actions, not desired state. They stay as logged `kubectl` commands under break-glass.
- **Progressive delivery for services with little traffic.** With 5% of 20 requests a minute, the check only measures noise. Use a plain rolling update with good health checks.

### Hard boundaries and costs

- **The config repository becomes production.** Its branch protection, CODEOWNERS and reviewer list are now your system for controlling changes.
- **Syncing has a delay.** The interval (or a webhook), then the apply, then the health checks. For example, with a 5-minute interval and no webhook, a merge at 12:00 may sit there until almost 12:05. Include this when you plan "time to production".
- **Pruning is dangerous.** A wrong path or a deleted folder deletes live objects. Turn off pruning on objects that hold data, and on CRDs.
- **Order is your job.** CRDs before custom resources, namespaces before apps. Use `dependsOn` and layers, or the first install fails. For example, a `Rollout` for `checkout-api` can't be created before the cluster knows what a `Rollout` is.
- **Two owners of one field means a fight.** Leave `replicas` to the autoscaler. Never let Fleet placement and a member's Flux both manage one object.
- **Emergencies need a fast route.** Without a quick way to revert and a written way to suspend, people will go around GitOps under pressure, and drift returns.
- **Check the Argo CD extension's support status** in the current docs before you make it your standard.

## AKS vs Azure Container Apps lens

Azure Container Apps (ACA) has **no GitOps controller to install inside the environment**, because there is no cluster API to sync against. It releases by **pushing through Azure Resource Manager**. A pipeline, `az containerapp update` or Bicep creates a new **revision** (version of the app).

You then set **traffic weights** (shares) between revisions, for blue-green or canary.

| Concern | AKS with GitOps | Azure Container Apps |
|---|---|---|
| Desired state | Git, synced all the time inside the cluster | ARM resource, set by your pipeline or IaC |
| Drift correction | Automatic at every interval | Run IaC again, or detect with what-if (a preview of changes) and Azure Policy |
| CI credentials | None for the cluster | A narrow Azure role on the container app, using OIDC |
| Canary | Argo Rollouts or Flagger with automatic checks | Revision traffic weights. Checking is your pipeline's job |
| Rollback | `git revert` | Move traffic back to the previous revision |
| Multi-environment | Kustomize overlays | Separate apps or environments, IaC with parameters |

On ACA you lose the **constant** correction and the automatic canary check. You gain far less that can drift: no add-ons, CRDs or node pools. Think of a flat with services and a strict list of contents: there are fewer things to move, but nobody walks round each morning to put them back.

The revision model is covered in [Azure Container Apps: the serviced apartment](#services-compute/h-3-azure-container-apps-the-serviced-apartment). The full platform choice is in [Chapter 11](#k8s-aks-vs-aca).

> **Mini-challenge:** imagine Divya's loyalty squad moves to ACA after the month 10 debate. During an incident, someone changes an environment variable in the portal. With no GitOps loop, how does CloudCart find and fix the drift?
>
> <details><summary>Answer</summary>
>
> Running the Bicep deployment again puts the written value back. A scheduled what-if in the pipeline reports the difference before that. Azure Policy can audit some settings. This is checking on a timetable, not fixing every five minutes. So the "commit within the hour" rule matters even more there.
>
> </details>

## Production YAML and commands

These files lock down the cluster, connect Flux, set up releases and show what to do in an emergency.

### 1. Lock the cluster down, then connect Flux

```bash
RG=rg-cloudcart-prod-uks
AKS=aks-cloudcart-prod-uks
AKS_ID=$(az aks show -g $RG -n $AKS --query id -o tsv)

# Entra ID auth with Azure RBAC for Kubernetes, and no static admin kubeconfig.
az aks update -g $RG -n $AKS --enable-aad --enable-azure-rbac --disable-local-accounts

# Developers read their namespace; nobody outside break-glass writes.
az role assignment create --assignee "$BASKET_SQUAD_GROUP_ID" \
  --role "Azure Kubernetes Service RBAC Reader" --scope "$AKS_ID/namespaces/basket"

# Install the Flux extension and the configuration (installs the extension if missing).
az k8s-configuration flux create -g $RG -c $AKS -t managedClusters \
  -n platform-config --namespace flux-system --scope cluster \
  -u https://github.com/cloudcart/platform-config --branch main \
  --kustomization name=infra path=./infra/overlays/production prune=true \
  --kustomization name=apps path=./apps/overlays/production prune=true dependsOn=["infra"]

# Compliance from Azure, detail from Kubernetes.
az k8s-configuration flux show -g $RG -c $AKS -t managedClusters -n platform-config --query complianceState
flux get kustomizations -A
flux get helmreleases -A
```

This is the same setup in Bicep, so every new cluster is already connected (shape only: check the current API version and property names):

```bicep
resource aks 'Microsoft.ContainerService/managedClusters@2025-01-01' existing = {
  name: 'aks-cloudcart-prod-uks'
}

resource flux 'Microsoft.KubernetesConfiguration/extensions@2023-05-01' = {
  name: 'flux'
  scope: aks
  properties: {
    extensionType: 'microsoft.flux'
    autoUpgradeMinorVersion: true
  }
}

resource platformConfig 'Microsoft.KubernetesConfiguration/fluxConfigurations@2023-05-01' = {
  name: 'platform-config'
  scope: aks
  dependsOn: [ flux ]
  properties: {
    scope: 'cluster'
    namespace: 'flux-system'
    sourceKind: 'GitRepository'
    gitRepository: {
      url: 'https://github.com/cloudcart/platform-config'
      repositoryRef: { branch: 'main' }
      syncIntervalInSeconds: 60
    }
    kustomizations: {
      infra: { path: './infra/overlays/production', prune: true, syncIntervalInSeconds: 300 }
      apps: { path: './apps/overlays/production', prune: true, dependsOn: [ 'infra' ] }
    }
  }
}
```

### 2. A tenant-scoped Kustomization with SOPS decryption and a webhook

```yaml
apiVersion: kustomize.toolkit.fluxcd.io/v1
kind: Kustomization
metadata:
  name: basket
  namespace: flux-system
spec:
  interval: 5m                         # re-apply every 5 minutes, even with no new commit
  retryInterval: 1m
  timeout: 5m
  sourceRef:
    kind: GitRepository
    name: platform-config
  path: ./apps/overlays/production/basket
  prune: true
  wait: true                           # Ready only when everything applied is healthy
  targetNamespace: basket
  serviceAccountName: basket-reconciler  # impersonation: can edit namespace basket only
  dependsOn:
    - name: infra
  decryption:
    provider: sops                     # SOPS key in Key Vault; controller uses workload identity
---
apiVersion: notification.toolkit.fluxcd.io/v1
kind: Receiver
metadata:
  name: github-platform-config
  namespace: flux-system
spec:
  type: github
  events: ["push"]
  secretRef:
    name: github-webhook-token         # webhook HMAC token, created by the platform bootstrap
  resources:
    - kind: GitRepository
      name: platform-config
```

### 3. Kustomize base and production overlay for `basket-api`

```yaml
# apps/base/basket-api/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: basket-api
spec:
  # no replicas field: the HPA owns the count
  selector:
    matchLabels: { app: basket-api }
  template:
    metadata:
      labels:
        app: basket-api
        azure.workload.identity/use: "true"
    spec:
      serviceAccountName: basket-api
      terminationGracePeriodSeconds: 45
      securityContext:
        runAsNonRoot: true
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: basket-api
          image: crcloudcart.azurecr.io/basket/basket-api   # tag set by the overlay
          ports:
            - { name: http, containerPort: 8080 }
          resources:
            requests: { cpu: 300m, memory: 512Mi }
            limits: { memory: 768Mi }
          startupProbe:
            httpGet: { path: /healthz/startup, port: http }
            periodSeconds: 2
            failureThreshold: 30
          readinessProbe:
            httpGet: { path: /healthz/ready, port: http }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /healthz/live, port: http }
            periodSeconds: 10
          lifecycle:
            preStop:
              sleep: { seconds: 10 }     # let the Gateway stop sending before shutdown
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
---
# apps/overlays/production/basket/kustomization.yaml
apiVersion: kustomize.config.k8s.io/v1beta1
kind: Kustomization
resources:
  - ../../../base/basket-api
images:
  - name: crcloudcart.azurecr.io/basket/basket-api
    newTag: "2026.12.7"                 # promoted from staging by pull request
patches:
  - target: { kind: HorizontalPodAutoscaler, name: basket-api }
    patch: |
      - op: replace
        path: /spec/minReplicas
        value: 6
  - target: { kind: ServiceAccount, name: basket-api }
    patch: |
      - op: add
        path: /metadata/annotations/azure.workload.identity~1client-id
        value: "<client-id-of-id-basket-api-prod>"
```

### 4. HelmRelease for Argo Rollouts, with drift detection

```yaml
apiVersion: source.toolkit.fluxcd.io/v1
kind: HelmRepository
metadata:
  name: argo
  namespace: flux-system
spec:
  interval: 1h
  url: https://argoproj.github.io/argo-helm
---
apiVersion: helm.toolkit.fluxcd.io/v2
kind: HelmRelease
metadata:
  name: argo-rollouts
  namespace: argo-rollouts
spec:
  interval: 30m
  chart:
    spec:
      chart: argo-rollouts
      version: "2.x"                    # pin an exact version in production; check the chart's releases
      sourceRef: { kind: HelmRepository, name: argo, namespace: flux-system }
  install:
    crds: Create
  upgrade:
    crds: CreateReplace
    remediation: { retries: 2 }
  driftDetection:
    mode: enabled                       # manual edits to chart-managed objects are corrected
  valuesFrom:
    - kind: ConfigMap
      name: argo-rollouts-values        # generated per overlay, visible in Git
```

### 5. Image automation for staging (shape only: check the current Flux image API versions)

```yaml
apiVersion: image.toolkit.fluxcd.io/v1beta2
kind: ImageRepository
metadata:
  name: checkout-api
  namespace: flux-system
spec:
  image: crcloudcart.azurecr.io/checkout/checkout-api
  interval: 5m
  provider: azure                       # ACR auth through the cluster's identity
---
apiVersion: image.toolkit.fluxcd.io/v1beta2
kind: ImagePolicy
metadata:
  name: checkout-api
  namespace: flux-system
spec:
  imageRepositoryRef: { name: checkout-api }
  policy:
    semver: { range: ">=2026.0.0" }
---
apiVersion: image.toolkit.fluxcd.io/v1beta2
kind: ImageUpdateAutomation
metadata:
  name: staging-images
  namespace: flux-system
spec:
  interval: 5m
  sourceRef: { kind: GitRepository, name: platform-config }
  git:
    checkout: { ref: { branch: main } }
    commit:
      author: { name: flux-image-bot, email: flux@cloudcart.example }
      messageTemplate: "staging: update images"
    push: { branch: main }
  update:
    path: ./apps/overlays/staging
    strategy: Setters                   # edits lines marked with an imagepolicy setter comment
```

### 6. `checkout-api` as a Rollout with Gateway API traffic and analysis

```yaml
# Shape only: check the Argo Rollouts Gateway API plugin docs for current fields and plugin version.
apiVersion: argoproj.io/v1alpha1
kind: Rollout
metadata:
  name: checkout-api
  namespace: checkout
spec:
  revisionHistoryLimit: 5
  selector:
    matchLabels: { app: checkout-api }
  template:
    metadata:
      labels:
        app: checkout-api
        azure.workload.identity/use: "true"
    spec:
      serviceAccountName: checkout-api
      terminationGracePeriodSeconds: 45
      securityContext:
        runAsNonRoot: true
        seccompProfile: { type: RuntimeDefault }
      containers:
        - name: checkout-api
          image: crcloudcart.azurecr.io/checkout/checkout-api:2026.12.4
          ports:
            - { name: http, containerPort: 8080 }
          resources:
            requests: { cpu: 400m, memory: 640Mi }
            limits: { memory: 1Gi }
          startupProbe:
            httpGet: { path: /healthz/startup, port: http }
            periodSeconds: 2
            failureThreshold: 30
          readinessProbe:
            httpGet: { path: /healthz/ready, port: http }
            periodSeconds: 5
          livenessProbe:
            httpGet: { path: /healthz/live, port: http }
            periodSeconds: 10
          lifecycle:
            preStop:
              sleep: { seconds: 10 }
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: ["ALL"] }
  strategy:
    canary:
      stableService: checkout-api-stable
      canaryService: checkout-api-canary
      trafficRouting:
        plugins:
          argoproj-labs/gatewayAPI:
            httpRoute: checkout-api       # the Chapter 5 route on gw-public
            namespace: checkout
      steps:
        - setWeight: 5
        - analysis: { templates: [ { templateName: checkout-health } ] }
        - setWeight: 25
        - analysis: { templates: [ { templateName: checkout-health } ] }
        - setWeight: 50
        - pause: { duration: 10m }
---
apiVersion: argoproj.io/v1alpha1
kind: AnalysisTemplate
metadata:
  name: checkout-health
  namespace: checkout
spec:
  metrics:
    - name: error-rate
      interval: 1m
      count: 10
      failureLimit: 1
      successCondition: result[0] < 0.01      # under 1% 5xx on the canary
      provider:
        prometheus:
          address: http://prometheus.monitoring:9090   # or your managed Prometheus query endpoint, with auth
          query: |
            sum(rate(http_server_request_duration_seconds_count{service="checkout-api-canary",http_response_status_code=~"5.."}[2m]))
            /
            sum(rate(http_server_request_duration_seconds_count{service="checkout-api-canary"}[2m]))
---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: checkout-api
  namespace: checkout
spec:
  scaleTargetRef: { apiVersion: argoproj.io/v1alpha1, kind: Rollout, name: checkout-api }
  minReplicas: 6
  maxReplicas: 90
  metrics:
    - type: Resource
      resource: { name: cpu, target: { type: Utilization, averageUtilization: 65 } }
```

The Rollouts controller loads the Gateway API plugin from its ConfigMap. Fix the plugin version and its checksum (a fingerprint of the file). It is a program that the controller downloads and runs ([the supply chain chapter](#sec-devsecops) explains why this matters).

### 7. Fleet Manager: placement and a staged upgrade

```yaml
apiVersion: placement.kubernetes-fleet.io/v1
kind: ClusterResourcePlacement
metadata:
  name: platform-shared
spec:
  resourceSelectors:
    - group: ""
      version: v1
      kind: Namespace
      name: platform-shared            # network policies, PriorityClasses, headroom
  policy:
    placementType: PickAll
    affinity:
      clusterAffinity:
        requiredDuringSchedulingIgnoredDuringExecution:
          clusterSelectorTerms:
            - labelSelector:
                matchLabels: { cloudcart.io/tier: customer-facing }
  strategy:
    type: RollingUpdate
```

```bash
# Shape only: check the current az fleet reference for flags.
az fleet member create -g rg-cloudcart-fleet -f fleet-cloudcart -n prod-uks \
  --member-cluster-id "$AKS_ID" --update-group prod-uks

az fleet updatestrategy create -g rg-cloudcart-fleet -f fleet-cloudcart -n staged \
  --stages stages.json                   # staging, then tools, then prod-uks, then prod-weu, with waits

az fleet updaterun create -g rg-cloudcart-fleet -f fleet-cloudcart -n upgrade-1-37 \
  --upgrade-type Full --kubernetes-version 1.37.3 --node-image-selection Latest \
  --update-strategy-name staged
az fleet updaterun start -g rg-cloudcart-fleet -f fleet-cloudcart -n upgrade-1-37
```

### 8. Break-glass and rollback commands

```bash
# Emergency: pause reconciliation for one tenant only (alerts fire on suspend).
flux suspend kustomization basket -n flux-system
# ... fix by hand under the break-glass role, commit the same change to Git ...
flux resume kustomization basket -n flux-system

# Rollback: revert the promotion commit, then force an immediate reconcile.
git revert 7d3a --no-edit && git push origin HEAD:revert-7d3a   # PR, on-call approval, merge
flux reconcile kustomization apps -n flux-system --with-source

# Canary status.
kubectl argo rollouts get rollout checkout-api -n checkout --watch
```

### Production checklist

"Why do we practise the revert every month?" asks Amit. "It's one command."

"Walking down the stairs is easy too," says Kiran. "We still practise the fire alarm."

- [ ] No CI pipeline holds a kubeconfig. Local accounts are disabled. People are read-only unless they use break-glass.
- [ ] `platform-config` has branch protection, CODEOWNERS for each folder and required reviews.
- [ ] Infra and apps are separate `Kustomization`s, and apps `dependsOn` infra.
- [ ] Every team's `Kustomization` acts as a service account limited to its namespace.
- [ ] Pruning disabled on CRDs, namespaces and anything holding data.
- [ ] No `replicas` in Git for autoscaled workloads.
- [ ] Staging and production overlays are short patches over one base.
- [ ] HelmReleases have drift detection and pinned chart versions.
- [ ] Immutable image tags; production promotion is a reviewed pull request.
- [ ] Canary analysis only where traffic is high enough to judge.
- [ ] The repository contains no secret values: references or SOPS only.
- [ ] Notifications post deploy status to the pull request and failures to Teams.
- [ ] Revert-to-stable rehearsed monthly, with a measured time to stable.
- [ ] Fleet placement and member Flux never manage the same object.

## War stories

In each of these stories, Flux did exactly what it was told. Look for the person who didn't know what they had told it.

> [!WARNING]
> Pruning deletes things that disappear from Git. Check a renamed path carefully before you merge.

> **War story:** *The rename that deleted a namespace.* A platform engineer renamed `apps/overlays/prod` to `apps/overlays/production`. They changed the path in the same commit, but in the wrong cluster file. For production, Flux built an empty path, saw that everything in its inventory was missing, and pruned it all. Pods disappeared in 40 seconds. The fix was quick (revert), but the lesson stayed. CloudCart now protects namespaces with `prune: disabled`, and needs a second reviewer for any change under `clusters/`.

> **War story:** *Flux versus the HPA.* After the migration, `catalog-api` moved between 6 and 40 replicas every five minutes. The base manifest still had `replicas: 6`. Each sync set 6, the HPA set 40, and pods were created and killed every time. Removing one line from Git ended it. The same fight happens with requests managed by VPA, if Git and the VPA both set them.

> **War story:** *The suspension nobody resumed.* During an incident, someone suspended the `apps` Kustomization in staging and went home. For three weeks staging ignored every merge, and the squads tested against old code. Now, if a Kustomization stays suspended for more than four hours, the on-call lead is paged.

## Interview corner

The first question asks what GitOps adds to a good pipeline. Think about credentials and drift.

**Q1. What problem does GitOps solve that a good CI/CD pipeline does not?** Two things: the direction of credentials, and drift. Push pipelines need write access to the cluster and apply only once, so manual changes stay and nobody sees them.

With pull, a controller inside the cluster is the only writer. It syncs all the time, and every change is a reviewed commit. More in [Tier 2](#k8s-interview-tier2).

**Q2. Explain Flux's reconciliation loop.** The source-controller fetches and packages a Git version. The kustomize-controller builds the path and applies it with server-side apply. It deletes objects that are no longer in the new inventory. Then it waits for health, and sets `Ready` with the version.

It repeats at every interval, even with no new commit, so drift is undone.

**Q3. How do you roll back in a GitOps cluster, and what will it not undo?** Revert the commit and let the controller apply it, with a webhook to skip the wait. It will not undo changes to the database structure or data on deleted disks. It will not undo effects outside the system.

`kubectl rollout undo` and `helm rollback` are bad practice here, because the next sync moves forward again.

**Q4. How do canaries work with Gateway API?** Argo Rollouts (or Flagger) creates a canary ReplicaSet. It changes the HTTPRoute's `backendRefs` weights step by step, and checks metrics between the steps. If a check fails, it sets the canary weight to 0 and stops. Then you revert Git, so the desired state matches.

**Q5. You have 20 AKS clusters. How do you release to them and upgrade them?** Flux on each cluster, from one repository with a path per cluster. Fleet Manager resource placement for the platform parts that must be identical. Fleet update runs with stages and waits for Kubernetes and node image upgrades. See [Tier 3](#k8s-interview-tier3).

## Check your understanding

1. **Recall:** in a pull-based model, which component holds write access to the cluster, and where does it run?

<details><summary>Answer</summary>

The GitOps controller (Flux's kustomize-controller and helm-controller, or Argo CD). It runs inside the cluster. Its connections to Git and ACR go outwards.

</details>

2. **What happens if** someone runs `kubectl edit` on a field that Flux set, and on a field Git never mentions?

<details><summary>Answer</summary>

The field that Flux owns is set back at the next sync. The other field is left alone, because Flux manages only the fields it applied.

</details>

3. **What happens if** a commit moves an overlay folder and the cluster file points at an empty path, with `prune: true`?

<details><summary>Answer</summary>

Flux builds nothing, sees that its whole inventory is missing, and deletes it. Protect namespaces and objects that hold data with `prune: disabled`, and review changes under `clusters/` twice.

</details>

4. **Which would you choose** for a service at 20 requests a minute: an Argo Rollouts canary with analysis, or a rolling update with good probes?

<details><summary>Answer</summary>

The rolling update. At 5% the canary gets about one request a minute, so its check measures only noise.

</details>

5. **Which would you choose** to roll back a bad production release: `helm rollback`, `kubectl rollout undo` or `git revert`?

<details><summary>Answer</summary>

`git revert` of the promotion commit, with a webhook to sync at once. The other two change the cluster without changing Git, so the next sync moves forward again.

</details>

## Key takeaways

1. **GitOps is about who can write to the cluster.** Only the controller inside the cluster. Nothing outside.
2. **The loop never stops.** Constant syncing turns drift from a mystery into a visible event.
3. **The config repository is production.** Protect it like production.
4. **Infra before apps, one base plus short overlays, Helm for things you take from others.**
5. **Give each field one owner.** No `replicas` in Git for autoscaled apps.
6. **Image tags reach the cluster through Git.** Automate staging, review production.
7. **Canaries need metrics you trust**, and they never protect your database structure.
8. **Rollback is `git revert`.** Practise it, and keep a fast route for on-call.
9. **The Flux extension is GA. Check the Argo CD extension's status** before you make it standard.

## Next steps

- [Chapter 11 · AKS versus Azure Container Apps](#k8s-aks-vs-aca)
- [Interview bank · Tier 2, including GitOps](#k8s-interview-tier2)

## Sources

- Flux: [Documentation](https://fluxcd.io/flux/), [Kustomization API](https://fluxcd.io/flux/components/kustomize/kustomizations/), [HelmRelease API](https://fluxcd.io/flux/components/helm/helmreleases/), [Image automation](https://fluxcd.io/flux/guides/image-update/) and [Multi-tenancy](https://fluxcd.io/flux/installation/configuration/multitenancy/)
- Microsoft Learn: [GitOps Flux v2 concepts](https://learn.microsoft.com/azure/azure-arc/kubernetes/conceptual-gitops-flux2) and [Tutorial: deploy applications using GitOps with Flux v2](https://learn.microsoft.com/azure/azure-arc/kubernetes/tutorial-use-gitops-flux2)
- Microsoft Learn: [Tutorial: GitOps with Argo CD](https://learn.microsoft.com/azure/azure-arc/kubernetes/tutorial-use-gitops-argocd) and Tech Community: [Argo CD extension public preview](https://techcommunity.microsoft.com/t5/azure-arc-blog/announcing-public-preview-of-argo-cd-extension-on-aks-and-azure/ba-p/4504497)
- Argo: [Argo CD documentation](https://argo-cd.readthedocs.io/), [Argo Rollouts documentation](https://argo-rollouts.readthedocs.io/) and the [Gateway API traffic router plugin](https://github.com/argoproj-labs/rollouts-plugin-trafficrouter-gatewayapi)
- Flagger: [Documentation](https://docs.flagger.app/)
- Gateway API: [Documentation](https://gateway-api.sigs.k8s.io/) and Kubernetes blog: [Gateway API v1.5](https://kubernetes.io/blog/2026/04/21/gateway-api-v1-5/)
- Kustomize: [kubectl kustomize documentation](https://kubectl.docs.kubernetes.io/references/kustomize/)
- Kubernetes docs: [Server-side apply](https://kubernetes.io/docs/reference/using-api/server-side-apply/)
- Microsoft Learn: [Azure Kubernetes Fleet Manager update orchestration](https://learn.microsoft.com/azure/kubernetes-fleet/update-orchestration) and [resource placement](https://learn.microsoft.com/azure/kubernetes-fleet/concepts-resource-propagation); notices [AZ567931](https://mc.merill.net/message/AZ567931) and [AZ562904](https://mc.merill.net/message/AZ562904)
- Microsoft Learn: [Use Microsoft Entra ID and Azure RBAC for Kubernetes authorisation](https://learn.microsoft.com/azure/aks/manage-azure-rbac) and [Disable local accounts](https://learn.microsoft.com/azure/aks/manage-local-accounts-managed-azure-ad)
- SOPS: [Documentation](https://getsops.io/docs/)
- OpenGitOps: [GitOps principles](https://opengitops.dev/)
- AKS engineering blog: [blog.aks.azure.com](https://blog.aks.azure.com/)
